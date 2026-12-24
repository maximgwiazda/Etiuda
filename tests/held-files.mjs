/* A FILE ANOTHER PROGRAM HOLDS FOR A MOMENT (a virus scanner, a backup) IS NEITHER DAMAGED NOR ABSENT: its read is refused with EBUSY,
 * EPERM or EACCES. Every store the Desk reads whole and later writes whole is held here in turn, and what it holds must be there after.
 *   node tests/held-files.mjs [channel start stores sync reset tabs history plants], or plants <mark>...      exit code is the number of failed checks, capped at 63
 * The hold is a stand-in on node:fs that throws the code for named files; one leg takes a real exclusive handle, on Windows. shell/main.js
 * is evaluated whole under a stub electron, as tests/desk-store-faults.mjs does. Node builtins only, no window, one scratch folder. */
process.removeAllListeners("warning");
process.on("warning", () => {});

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { shellText, shellMain, shellRequire } from "./shell-code.cjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const nodeRequire = createRequire(import.meta.url);
nodeRequire("./reg-stand.cjs").regStand(nodeRequire("node:child_process"), { policy: null });
const WORK = fs.mkdtempSync(path.join(os.tmpdir(), "held-files-"));
const CHANNEL = nodeRequire(path.join(ROOT, "shell", "relay", "channel.cjs"));
const LEGS = process.argv.slice(2);
const wanted = name => !LEGS.length || LEGS.includes(name);

let asserted = 0, failed = 0, reds = null;
function check(ok, line) {
  if (reds) { if (!ok) reds.push(line); return; } /* a planted leg's own word, judged by plantLegs */
  asserted++;
  if (ok) console.log("  ok   " + line);
  else { failed++; console.log("  FAIL " + line); }
}
const brief = o => JSON.stringify(o);
let folders = 0;
const scratch = name => { const d = path.join(WORK, name + "-" + (++folders)); fs.mkdirSync(d, { recursive: true }); return d; };
const bytesOf = f => { try { return REAL.readFileSync(f, "utf8"); } catch (e) { return "(" + e.code + ")"; } };
/* The files kept aside beside `file` and what each holds; a folder kept aside reads as its code. */
const asideOf = file => { const ext = path.extname(file), stem = path.basename(file, ext) + ".unread-";
  return fs.readdirSync(path.dirname(file)).filter(n => n.startsWith(stem) && n.endsWith(ext)).map(n => bytesOf(path.join(path.dirname(file), n))); };

/* THE HOLD: hold(file, code, times) refuses that many reads of the file, for good where none is said; let it go with release(). `reads`
   counts what was asked while it was held. `ops` what is refused, where it is not a read: a program that shares reading alone refuses a delete
   and a rename, of the file and onto it. */
const READS = ["readFileSync", "copyFileSync"], REAL = Object.fromEntries(READS.concat("unlinkSync", "renameSync").map(k => [k, fs[k]]));
const cjsFs = nodeRequire("node:fs");
const holds = new Map();
const refusal = (op, f) => {
  const h = typeof f === "string" && fs.existsSync(f) ? holds.get(path.resolve(f)) : null;
  if (!h || h.left <= 0 || !h.ops.includes(op)) return null;
  h.left--; h.reads++;
  return Object.assign(new Error(h.code + ": resource busy or locked, open '" + f + "'"), { code: h.code, syscall: "open", path: f });
};
for (const k of Object.keys(REAL)) cjsFs[k] = (f, ...a) => { const e = refusal(k, f) || (k === "renameSync" && refusal(k, a[0])); if (e) throw e; return REAL[k](f, ...a); };
function hold(file, code = "EBUSY", times = Infinity, ops = READS) { const h = { code, left: times, reads: 0, ops }; holds.set(path.resolve(file), h); return h; }
const release = () => holds.clear();

/* ---- the relay channel's record and its mirror ---- */
function channelLeg() {
  const RT = "0123456789abcdef0123456789abcdef", lead = { keyId: "k-aaaaaaaaaaaaaaaa", public: "a".repeat(64) };
  const open = (dir, more) => CHANNEL.createChannel(Object.assign({ rt: RT, url: "https://relay.test/relay/v1", mirror: path.join(dir, RT), stateFile: path.join(dir, RT + ".json"),
    pin: () => ({ teamId: "team-1", rt: RT, lead }), me: () => null, watch: false, request: async () => { throw new Error("not reached"); } }, more));
  const seeded = () => {
    const dir = scratch("channel");
    fs.mkdirSync(path.join(dir, RT, "catalogs"), { recursive: true });
    open(dir).program.setSeq(41);
    return dir;
  };
  for (const code of ["EBUSY", "EPERM", "EACCES"]) {
    const dir = seeded(), file = path.join(dir, RT + ".json"), was = bytesOf(file);
    hold(file, code);
    let err = null;
    try { open(dir).program.setSeq(3); } catch (e) { err = e; }
    release();
    check(!!err && err.code === code && err.held === true && bytesOf(file) === was, "a channel's record held (" + code + ") opens no channel and is not written over: "
      + brief({ threw: err && err.code, whole: bytesOf(file) === was }));
    check(open(dir).program.state().seq === 41, "let go, the record opens the channel where it stood (" + code + ")");
  }
  for (const what of ["EIO", "a folder"]) {
    const dir = seeded(), file = path.join(dir, RT + ".json"), was = bytesOf(file);
    if (what === "EIO") hold(file, what); else { fs.unlinkSync(file); fs.mkdirSync(file); }
    let seq = null;
    try { seq = open(dir).program.state().seq; } catch (e) { seq = e.code; }
    release();
    check(seq === 0 && asideOf(file).join() === (what === "EIO" ? was : "(EISDIR)"), "a channel's record that never reads (" + what + ") is kept aside and the channel starts afresh: " + brief({ seq, kept: asideOf(file).length }));
  }
  /* A shortage of the computer's and a fault that passes move nothing. */
  for (const code of ["EMFILE", "ENFILE", "ENOMEM"]) {
    const dir = seeded(), file = path.join(dir, RT + ".json"), was = bytesOf(file);
    hold(file, code);
    let err = null;
    try { open(dir).program.setSeq(3); } catch (e) { err = e; }
    release();
    check(!!err && err.held === true && bytesOf(file) === was && !asideOf(file).length, "a channel's record the computer is too short to read (" + code + ") waits and is not moved: " + brief({ threw: err && err.code, aside: asideOf(file).length }));
  }
  { const dir = seeded(), file = path.join(dir, RT + ".json");
    hold(file, "EIO", 12);
    const seq = open(dir).program.state().seq;
    release();
    check(seq === 41 && !asideOf(file).length, "a channel's record that fails for a moment is not moved: " + brief({ seq, aside: asideOf(file).length })); }
  const dir = seeded(), file = path.join(dir, RT + ".json");
  hold(file, "EBUSY", 3);
  const seq = open(dir).program.state().seq;
  release();
  check(seq === 41, "a record held for a moment is read at the next try: " + seq);
  fs.writeFileSync(file, "{\"kind\":");
  check(open(dir).program.state().seq === 0, "a damaged record starts afresh, as before");
  fs.unlinkSync(file);
  check(open(dir).program.state().seq === 0, "no record starts afresh, as before");

  /* A list without this file's blob takes the file off the mirror, unless it was changed here. */
  const edited = seeded(), rel = "catalogs/a.ec", at = path.join(edited, RT, "catalogs", "a.ec");
  const doc = JSON.parse(bytesOf(path.join(edited, RT + ".json")));
  doc.applied = { [CHANNEL.pathKey(rel)]: { writer: lead.keyId, epoch: 1, counter: 1, id: "b".repeat(32), at: 1, sha: crypto.createHash("sha256").update("as it came").digest("hex"), del: false } };
  fs.writeFileSync(path.join(edited, RT + ".json"), JSON.stringify(doc));
  fs.writeFileSync(at, "changed here");
  const ch = open(edited), known = Object.keys(ch.program.state().applied).length;
  hold(at);
  const dropped = ch.program.reconcile([{ seq: 41, meta: { id: "c".repeat(32) } }]);
  release();
  check(known === 1 && dropped.length === 0 && bytesOf(at) === "changed here", "a file changed here and held stays on the mirror when the list no longer names it: " + brief({ known, dropped, now: bytesOf(at) }));

  /* What the team file says is not known while it is held: not in step, and behind. */
  const team = path.join(edited, RT, CHANNEL.TEAM_NAME);
  fs.writeFileSync(team, "{}");
  hold(team);
  let threw = null;
  try { ch.program.teamEpoch(); } catch (e) { threw = e; }
  const step = ch.program.teamInStep(), behind = ch.program.teamBehind();
  release();
  check(!!threw && threw.held === true && step === false && behind === true && ch.program.teamEpoch() === 0 && ch.program.teamBehind() === false,
    "a team file held gives no key number, is not in step, and holds what the lead sends: " + brief({ threw: threw && threw.code, step, behind }));
  const io = CHANNEL.diskIO(path.join(edited, RT));
  hold(at);
  let looked = null;
  try { io.look(rel); } catch (e) { looked = e; }
  const read = io.read(rel);
  release();
  hold(at, "EIO");
  let other = "";
  try { other = io.look(rel); } catch (e) { other = e.code; }
  release();
  check(other === null && bytesOf(at) === "changed here", "a mirror's file that fails to read otherwise is a damaged one and stays where it is: " + brief({ other }));
  check(!!looked && looked.held === true && read === null && String(io.look(rel)) === "changed here" && io.look("catalogs/none.ec") === null,
    "a mirror's look says a file is held where its read says nothing: " + brief({ looked: looked && looked.code, read }));
}

/* ---- the shell, evaluated whole under a stub electron ---- */
let MAIN = shellText(ROOT), resetFile = path.join(ROOT, "shell", "desk-reset.cjs");
const TAIL = "\ncreateWindow = () => { __test.opened++; };\n__test.T = { patchDesk, readDesk, branchIdentity, deskTurnFor, deskSetPut, signinState, signinSave, storeState, storeSave,"
  + " keys: () => deskKeys, owner: () => deskOwner, pub: () => (deskBranch ? deskBranch.sign.pub : \"\"), refused: () => deskRefused, openedWith: () => openedWith, forgetSignin: () => { signinPinStamp = \"other\"; } };";
function boot(ud, o) {
  const noop = () => {}, opt = o || {}, on = {}, ipc = {}, asked = [], quits = [];
  const inert = new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => "" : k === "then" ? undefined : inert), set: () => true, apply: () => undefined, construct: () => inert });
  const BrowserWindow = Object.assign(function (options) {
    if (opt.undrawn) throw new Error("no window");
    const at = {}, web = {}, w = { options, gone: false, shown: false, webContents: { on: (n, f) => { web[n] = f; }, setWindowOpenHandler: noop },
      on: (n, f) => { at[n] = f; }, once: (n, f) => { at[n] = f; }, isDestroyed: () => w.gone, show: () => { w.shown = true; }, showInactive: noop, focus: noop, loadFile: f => { w.page = REAL.readFileSync(f, "utf8"); },
      close: () => { if (w.gone) return; w.gone = true; if (at.closed) at.closed(); if (on["window-all-closed"]) on["window-all-closed"](); },
      choose: i => web["will-navigate"]({ preventDefault: noop }, "file:///x.html?answer-" + i) };
    asked.push(w);
    return w;
  }, { fromWebContents: () => inert, getAllWindows: () => asked.filter(w => !w.gone) });
  const electron = {
    app: { getPath: n => (n === "documents" ? path.join(ud, "docs") : ud), setPath: noop, requestSingleInstanceLock: () => true, quit: () => { quits.push(1); if (on["before-quit"]) on["before-quit"]({ preventDefault: noop }); },
      on: (n, f) => { on[n] = f; }, getVersion: () => "0.0.0", getLocale: () => opt.locale || "en", getPreferredSystemLanguages: () => ["en"], isReady: () => false,
      whenReady: () => (opt.start ? Promise.resolve() : new Promise(noop)), commandLine: { appendSwitch: noop, hasSwitch: () => false },
      getLoginItemSettings: () => ({ openAtLogin: false, args: [], launchItems: [] }), setLoginItemSettings: noop, setAppUserModelId: noop, setJumpList: () => ({ result: "ok" }), getJumpListSettings: () => ({ minItems: 0 }) },
    ipcMain: { on: (n, f) => { ipc[n] = f; }, handle: (n, f) => { ipc[n] = f; } }, BrowserWindow, powerMonitor: inert, globalShortcut: inert,
    Menu: { setApplicationMenu: noop, buildFromTemplate: t => ({ items: t, popup() {} }) }, dialog: opt.dialog || inert, protocol: inert, session: inert, screen: inert,
    shell: inert, systemPreferences: inert, nativeTheme: { themeSource: "system" }, Notification: Object.assign(function () { return inert; }, { isSupported: () => false }),
    Tray: function () { return inert; }, nativeImage: { createFromPath: p => ({ path: p, isEmpty: () => false }) },
    safeStorage: { isEncryptionAvailable: () => true, getSelectedStorageBackend: () => "gnome_libsecret", encryptString: s => Buffer.from(Buffer.from(String(s), "utf8").map(b => b ^ 0x5a)), decryptString: b => Buffer.from(Buffer.from(b).map(x => x ^ 0x5a)).toString("utf8") },
    net: { fetch: () => Promise.reject(new TypeError("fetch failed")) },
  };
  const said = [], quiet = { log: s => said.push(String(s)), error: s => said.push(String(s)), warn: noop, info: noop, debug: noop }, holder = { opened: 0 };
  if (opt.before) opt.before();
  const main = (opt.main || MAIN).replace("START_QUIET_MS = 4000", "START_QUIET_MS = " + (opt.quiet || 300));
  new Function("require", "__dirname", "__filename", "module", "exports", "console", "__test", "setTimeout", "clearTimeout", shellMain(main + TAIL + (opt.tail || "")))(
    shellRequire(n => (n === "electron" ? electron : nodeRequire(n)), path.join(ROOT, "shell"), main, { console: quiet }),
    path.join(ROOT, "shell"), path.join(ROOT, "shell", "main.js"), { exports: {} }, {}, quiet, holder, setTimeout, clearTimeout);
  const ask = (n, ...a) => { const e = { sender: { id: 7, once: noop }, senderFrame: { parent: null, url: "file:///x/engine/etiuda.html" } }; const r = ipc[n](e, ...a); return e.returnValue === undefined ? r : e.returnValue; };
  return { T: holder.T, X: holder, said, asked, quits, on, ask, opened: () => holder.opened };
}
const rest = ms => new Promise(r => setTimeout(r, ms));
async function until(test, ms = reds ? 1000 : 6000) { for (const end = Date.now() + ms; Date.now() < end;) { if (test()) return true; await rest(20); } return test(); }
const TEAM = "team-" + "a".repeat(16), PUB = "c".repeat(64), WHO_A = "a".repeat(32), WHO_B = "b".repeat(32);
/* A desk whose last work is newer than its backup: a card, and the floors a team file and a catalog are judged by. */
function deskSeeded() {
  const ud = scratch("desk"), S = boot(ud);
  S.T.readDesk();
  S.ask("etiuda:desk");
  S.T.patchDesk(JSON.stringify({ ePack: "older" }));
  S.T.branchIdentity(true);
  const file = path.join(ud, "desk.json"), old = bytesOf(file);
  fs.writeFileSync(path.join(ud, "desk.bak1.json"), old);
  const doc = JSON.parse(old);
  doc.keys.ePack = "newer";
  doc.catalogRevs = { "cat-one": { [PUB]: 9 } };
  fs.writeFileSync(file, JSON.stringify(doc));
  return { ud, file, was: bytesOf(file), revs: f => { try { return JSON.parse(bytesOf(f)).catalogRevs["cat-one"][PUB]; } catch { return null; } } };
}

async function startLeg() {
  /* Nothing held: the window opens in the turn it always did, and desk.json is read no more often than it was. */
  { const d = deskSeeded(), t = Date.now(), S = boot(d.ud, { start: true });
    await until(() => S.opened());
    check(S.opened() === 1 && S.T.keys().ePack === "newer" && S.asked.length === 0 && Date.now() - t < 3000, "a start with nothing held opens at once: " + brief({ ms: Date.now() - t })); }
  /* A file that never reads is a damaged one: the desk opens without it, the file kept aside and said. */
  for (const what of ["EIO", "a folder"]) {
    const d = deskSeeded();
    if (what === "EIO") hold(d.file, what); else { fs.unlinkSync(d.file); fs.mkdirSync(d.file); }
    const S = boot(d.ud, { start: true });
    await until(() => S.opened(), reds ? 1000 : 5000);
    release();
    const said = S.T.refused(), kept = said.length ? said[0].kept : "";
    check(S.opened() === 1 && S.asked.length === 0 && !!S.T.keys() && S.T.keys().ePack === "older" && said.length === 1 && /desk\.unread-/.test(kept) && bytesOf(kept) === (what === "EIO" ? d.was : "(EISDIR)"),
      "a desk file that never reads (" + what + ") is kept aside and said, and the backup opens: " + brief({ opened: S.opened(), asked: S.asked.length, pack: S.T.keys() && S.T.keys().ePack, said: said.length }));
    S.on["before-quit"] && S.on["before-quit"]({ preventDefault() {} });
  }
  for (const name of ["store.json", "signin.json"]) {
    const d = deskSeeded(), at = path.join(d.ud, name);
    fs.rmSync(at, { force: true });
    fs.mkdirSync(at);
    const S = boot(d.ud, { start: true });
    await until(() => S.opened(), reds ? 1000 : 5000);
    check(S.opened() === 1 && S.asked.length === 0 && S.T.keys().ePack === "newer" && asideOf(at).join() === "(EISDIR)", "a folder in the place of " + name + " is kept aside and the desk opens: " + brief({ opened: S.opened(), asked: S.asked.length, kept: asideOf(at).length }));
    S.on["before-quit"] && S.on["before-quit"]({ preventDefault() {} });
  }
  /* Where it cannot be kept aside either, the window asks and names it. */
  for (const what of ["EIO", "a folder"]) {
    const d = deskSeeded();
    if (what !== "EIO") { fs.unlinkSync(d.file); fs.mkdirSync(d.file); }
    hold(d.file, "EIO", Infinity, what === "EIO" ? READS.concat("renameSync") : ["renameSync"]);
    const S = boot(d.ud, { start: true });
    await until(() => S.asked.length > 0 && !!S.asked[0].page);
    const page = S.asked.length ? S.asked[0].page : "";
    if (S.asked[0]) S.asked[0].choose(1);
    await until(() => S.quits.length, 1000);
    release();
    check(S.opened() === 0 && page.includes(d.file.replace(/&/g, "&amp;")), "a desk file that neither reads nor moves (" + what + ") is named in the window: " + brief({ opened: S.opened(), asked: S.asked.length }));
  }
  /* A shortage of the computer's and a fault that passes move nothing. */
  for (const code of ["EMFILE", "ENFILE", "ENOMEM"]) {
    const d = deskSeeded();
    hold(d.file, code);
    const S = boot(d.ud, { start: true });
    await rest(2600);
    const stood = S.opened() === 0 && bytesOf(d.file) === d.was && !asideOf(d.file).length;
    release();
    await until(() => S.opened());
    check(stood && S.opened() === 1 && !!S.T.keys() && S.T.keys().ePack === "newer", "a desk the computer is too short to read (" + code + ") waits and is not moved: " + brief({ stood, opened: S.opened() }));
  }
  for (const during of [false, true]) {
    const d = deskSeeded();
    if (during) hold(d.file); else hold(d.file, "EIO", 12);
    const S = boot(d.ud, { start: true });
    if (during) { await rest(700); hold(d.file, "EIO", 1); }
    await until(() => S.opened());
    release();
    check(S.opened() === 1 && !!S.T.keys() && S.T.keys().ePack === "newer" && !asideOf(d.file).length, "a desk file that fails for a moment" + (during ? " while the start waits" : "") + " is not moved: " + brief({ opened: S.opened(), aside: asideOf(d.file).length }));
  }
  /* Held for a moment. */
  for (const code of ["EBUSY", "EPERM", "EACCES"]) {
    const d = deskSeeded();
    hold(d.file, code);
    const S = boot(d.ud, { start: true });
    await rest(700);
    const waited = S.opened() === 0 && bytesOf(d.file) === d.was && !S.said.some(l => /desk\.bak1\.json/.test(l));
    release();
    await until(() => S.opened());
    const kept = S.opened() === 1 && !!S.T.keys() && S.T.keys().ePack === "newer";
    S.T.patchDesk(JSON.stringify({ eSize: "2" }));
    const now = JSON.parse(bytesOf(d.file));
    check(waited && kept && now.keys.ePack === "newer" && d.revs(d.file) === 9 && S.T.refused().length === 0,
      "a desk held at the start (" + code + ") waits, opens on the file itself and keeps its work and its floors: " + brief({ waited, opened: S.opened(), pack: now.keys.ePack, floor: d.revs(d.file) }));
  }
  /* It stays held: a window says so, in the system's language, and goes by itself once the file reads. */
  { const d = deskSeeded();
    hold(d.file);
    const S = boot(d.ud, { start: true, locale: "pl" });
    await until(() => S.asked.length > 0);
    const page = S.asked.length ? S.asked[0].page : "", o = S.asked.length ? S.asked[0].options : {};
    await rest(600);
    const waits = S.asked.length === 1 && !S.asked[0].gone && S.opened() === 0 && S.T.keys() === undefined && bytesOf(d.file) === d.was;
    const given = path.join(d.ud, "given.ec");
    fs.writeFileSync(given, "{}");
    S.on["second-instance"]({}, ["etiuda", given]);
    release();
    await until(() => S.opened());
    check(waits && /nie mogła odczytać/.test(page) && /Spróbuj ponownie/.test(page) && /Zamknij Etiudę Desk/.test(page) && page.includes(d.file.replace(/&/g, "&amp;")) && !("parent" in o) && S.opened() === 1 && S.asked[0].gone && S.quits.length === 0
      && S.T.keys().ePack === "newer" && S.T.openedWith() === given, "a desk that stays held is said and named in a window of its own, which goes once the file reads and quits nothing: " + brief({ waits, asked: S.asked.length, opened: S.opened(), quits: S.quits.length })); }
  /* Try again asks at once and the window comes back while it is held; Close ends the desk with every file as it was. */
  { const d = deskSeeded();
    hold(d.file);
    const S = boot(d.ud, { start: true });
    await until(() => S.asked.length > 0);
    if (S.asked[0]) S.asked[0].choose(0);
    const again = await until(() => S.asked.length === 2);
    const names = fs.readdirSync(d.ud).sort().join();
    if (S.asked[1]) S.asked[1].choose(1);
    await until(() => S.quits.length);
    await rest(400);
    release();
    await rest(400);
    check(again && S.quits.length >= 1 && S.opened() === 0 && bytesOf(d.file) === d.was && fs.readdirSync(d.ud).sort().join() === names, "Try again asks again, and Close leaves every file as it was: "
      + brief({ again, quits: S.quits.length, opened: S.opened(), whole: bytesOf(d.file) === d.was })); }
  /* No window can be drawn: the system's box asks, once, and Close there ends the desk; where no box opens either the desk closes. */
  for (const refuses of [false, true]) {
    const d = deskSeeded(), boxes = [];
    hold(d.file);
    const S = boot(d.ud, { start: true, undrawn: true, dialog: { showMessageBox: o => { if (refuses) throw new Error("no box"); return new Promise(r => boxes.push({ o, r })); } } });
    await until(() => boxes.length > 0 || S.quits.length > 0, 2000);
    await rest(700);
    const once = boxes.length, o = once ? boxes[0].o : {}, quiet = S.quits.length;
    if (once) boxes[0].r({ response: 1 });
    await until(() => S.quits.length > 0, 1000);
    release();
    check((refuses ? once === 0 && quiet === 1 : once === 1 && quiet === 0 && /could not read its saved file/.test(o.message) && o.detail === d.file && o.buttons.length === 2) && S.quits.length === 1 && S.opened() === 0 && bytesOf(d.file) === d.was,
      (refuses ? "where no box opens either, the desk closes" : "where no window can be drawn the system's box says it, once, and names the file") + ": " + brief({ once, quits: S.quits.length }));
  }
  /* A damaged desk opens on its backup as before; one whose newest backup is held waits for that backup. */
  { const d = deskSeeded();
    fs.writeFileSync(d.file, "{\"keys\": {\"eP");
    const S = boot(d.ud, { start: true });
    await until(() => S.opened());
    check(S.opened() === 1 && S.T.keys().ePack === "older" && S.T.refused().length === 1, "a damaged desk opens on its backup and is kept aside, as before: " + brief({ pack: S.T.keys() && S.T.keys().ePack, kept: S.T.refused().length })); }
  { const d = deskSeeded();
    fs.writeFileSync(path.join(d.ud, "desk.bak2.json"), bytesOf(path.join(d.ud, "desk.bak1.json")).replace("older", "oldest"));
    fs.writeFileSync(d.file, "{\"keys\": {\"eP");
    hold(path.join(d.ud, "desk.bak1.json"));
    const S = boot(d.ud, { start: true });
    await rest(500);
    const waits = S.opened() === 0;
    release();
    await until(() => S.opened());
    check(waits && S.T.keys().ePack === "older", "a damaged desk whose newest backup is held waits for it and never opens an older one: " + brief({ waits, pack: S.T.keys() && S.T.keys().ePack })); }
  /* The sign-in and the store's state are the start's too. */
  for (const name of ["signin.json", "store.json"]) {
    const d = deskSeeded(), at = path.join(d.ud, name);
    if (name === "store.json") { const M = boot(d.ud); M.T.readDesk(); M.T.storeState().off = true; M.T.storeState().last = WHO_A; M.T.storeSave(); } else fs.writeFileSync(at, "{\"format\":1}");
    const was = bytesOf(at);
    hold(at);
    const S = boot(d.ud, { start: true });
    await rest(500);
    const waits = S.opened() === 0 && bytesOf(at) === was;
    release();
    await until(() => S.opened());
    check(waits && S.opened() === 1 && (name !== "store.json" || (S.T.storeState().off === true && S.T.storeState().last === WHO_A)), name + " held at the start is waited for as the desk is: " + brief({ waits, opened: S.opened() }));
  }
  /* The page loads again while the desk is held: it is handed the desk this run last read or wrote. */
  { const d = deskSeeded(), S = boot(d.ud);
    S.ask("etiuda:desk");
    S.T.patchDesk(JSON.stringify({ ePack: "typed since" }));
    hold(d.file);
    const got = JSON.parse(S.ask("etiuda:desk"));
    S.T.patchDesk(JSON.stringify({ eSize: "3" }));
    release();
    const now = JSON.parse(bytesOf(d.file)).keys;
    check(got.ePack === "typed since" && now.ePack === "typed since" && now.eSize === "3" && d.revs(d.file) === 9, "a page loading while the desk is held is handed the desk as last written, and the next save keeps it: " + brief({ got: got.ePack, now: now.ePack })); }
  { const d = deskSeeded(), S = boot(d.ud);
    hold(d.file);
    const got = S.ask("etiuda:desk");
    release();
    let parsed = true;
    try { JSON.parse(got); } catch { parsed = false; }
    check(!parsed && bytesOf(d.file) === d.was, "a page asking before any read of a held desk is answered as unread, never as an empty desk: " + brief({ got })); }
  /* An account changing places while the desk just written is held: the key and set that came in stay in. */
  { const d = deskSeeded(), S = boot(d.ud);
    S.ask("etiuda:desk");
    const turn = S.T.deskTurnFor(WHO_B, WHO_A);
    hold(d.file);
    let err = "";
    try { S.T.deskSetPut(turn); } catch (e) { err = e.code || e.message; }
    release();
    const doc = JSON.parse(bytesOf(d.file));
    S.T.branchIdentity(true);
    const after = JSON.parse(bytesOf(d.file));
    check(err === "" && doc.owner === WHO_B && S.T.owner() === WHO_B && S.T.pub() === turn.key && after.branch.sign.pub === turn.key && after.keys.ePack === "newer",
      "an account's set put on the desk stays when the file just written is held, and no other key is made over it: " + brief({ err, owner: S.T.owner() === WHO_B, key: after.branch && after.branch.sign.pub === turn.key })); }
  /* signin.json read again in the run (machine policy answered otherwise) while it is held: what the run last wrote stands. */
  for (const code of ["EBUSY", "EIO"]) {
    const d = deskSeeded(), S = boot(d.ud), at = path.join(d.ud, "signin.json");
    S.ask("etiuda:desk");
    S.T.signinState().out = S.T.pub();
    S.T.signinSave();
    const was = bytesOf(at), out = JSON.parse(was).out;
    hold(at, code);
    S.T.forgetSignin();
    const st = S.T.signinState();
    release();
    check(!!out && st.out === out, "a sign-in read again while it is held (" + code + ") is the one last written: " + brief({ out: !!out, kept: st.out === out })); }
  /* Windows' own exclusive handle, not the stand-in. */
  if (process.platform === "win32") {
    const d = deskSeeded(), script = "$f=[IO.File]::Open($env:HELD_FILE,'Open','ReadWrite','None');[Console]::Out.WriteLine('held');[Console]::In.ReadLine()|Out-Null;$f.Close()";
    const p = spawn("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", script], { env: Object.assign({}, process.env, { HELD_FILE: d.file }), stdio: ["pipe", "pipe", "ignore"], windowsHide: true });
    await new Promise((ok, no) => { p.stdout.once("data", ok); p.once("exit", () => no(new Error("the file could not be held"))); });
    let code = "";
    try { REAL.readFileSync(d.file); } catch (e) { code = e.code; }
    const S = boot(d.ud, { start: true });
    await rest(900);
    const waits = S.opened() === 0;
    p.stdin.write("\n"); p.stdin.end();
    await new Promise(r => p.once("close", r));
    await until(() => S.opened());
    check(code === "EBUSY" && waits && S.T.keys().ePack === "newer" && bytesOf(d.file) !== "", "a real exclusive handle on desk.json is waited out: " + brief({ code, waits, pack: S.T.keys() && S.T.keys().ePack }));
  }
}

/* ---- the person's store: what this computer synced, and what waits ---- */
async function syncLeg() {
  const RT = "a1b2c3d4e5f60718", OTHER = "k-" + "d".repeat(16);
  const keysOf = S => { const me = S.T.branchIdentity(true); return { rt: RT, s: "1".repeat(64), k: "2".repeat(64), url: "https://relay.test", rev: 1, devices: [{ id: me.id, pub: me.key, desk: me.id }, { id: OTHER, pub: "3".repeat(64), desk: OTHER }] }; };
  const stand = c => Object.assign({}, CHANNEL, { createChannel: opts => { c.onHere = opts.onHere; if (c.held) throw Object.assign(new Error("held"), { code: "EBUSY", held: true }); c.made++; return { program: { loadTeamFile() {}, state: () => ({ sent: {} }) }, start() { c.started = (c.started || 0) + 1; }, kick() {}, stop: async () => {}, idle: async () => {} }; } });
  const more = "\n__test.T.syncOf = r => { relayLayer = r; return storeSyncOf(); }; __test.T.syncing = () => storeSyncing; __test.T.local = () => storeSyncLocal(); __test.T.turnBy = (r, look) => { relayLayer = r; storeNow = { state: look.state }; storeSyncTurn(look, false); };"
    + "\n__test.T.asides = w => storeAsides(w); __test.T.folder = () => storeSyncFolder(); __test.T.bring = w => storeBringBack(w);";
  const soon = MAIN.replace("const HELD_AGAIN_MS = 5000;", "const HELD_AGAIN_MS = 100;");
  const shell = (ud, o) => { const S = boot(ud, Object.assign({ tail: more }, o)), c = { made: 0 }; S.ask("etiuda:desk"); S.T.branchIdentity(true); fs.mkdirSync(S.T.folder(), { recursive: true }); return Object.assign(S, { c, layer: stand(c), look: { state: "on", made: true, store: { cert: true }, keys: keysOf(S) } }); };
  /* A computer that has synced a card, its ledger naming it. */
  const synced = () => {
    const ud = scratch("sync"), S = shell(ud);
    S.T.patchDesk(JSON.stringify({ ePack: JSON.stringify({ custom: [{ id: "u1", t: "One" }] }) }));
    const sync = S.T.syncOf(S.layer);
    sync.turn(S.look); S.c.onHere();
    return { ud, S, at: path.join(ud, "store", "sync.json"), own: path.join(ud, "store", "mirror", RT, "desks", S.T.branchIdentity(true).id, "sync.json") };
  };
  { const a = synced(), was = bytesOf(a.at), names = Object.keys(JSON.parse(was).ledger).length, S = shell(a.ud);
    hold(a.at);
    const none = S.T.syncOf(S.layer);
    if (none) none.turn(S.look);
    release();
    const whole = bytesOf(a.at) === was, back = S.T.syncOf(S.layer);
    check(names > 0 && none === null && whole && Object.keys(back.state().ledger).length === names, "a sync state held makes no sync and is not written over, and is read at the next ask: " + brief({ names, none: none === null, whole })); }
  { const a = synced(), S = shell(a.ud);
    hold(a.at);
    let err = "";
    try { S.T.turnBy(S.layer, S.look); } catch (e) { err = e.code || e.message; }
    release();
    S.c.held = true;
    try { S.T.turnBy(S.layer, S.look); } catch (e) { err = err || e.code || e.message; }
    check(err === "" && S.c.made === 0 && S.said.filter(l => /held by another program/.test(l)).length === 2, "a look that finds the sync's state or its channel's record held waits and turns it later: " + brief({ err, made: S.c.made })); }
  /* This computer's own place held at the run's first turn: the channel starts all the same, and the place is written once it can be. */
  for (const ops of [READS, READS.concat("renameSync")]) {
    const a = synced(), S = shell(a.ud, { main: soon, tail: more + "\nstoreWho = () => \"" + WHO_A + "\"; storeHeld = () => false;" });
    S.T.patchDesk(JSON.stringify({ ePack: JSON.stringify({ custom: [{ id: "u1", t: "One" }, { id: "u2", t: "Two" }] }) }));
    hold(a.own, "EPERM", Infinity, ops);
    let err = "";
    try { S.T.turnBy(S.layer, S.look); } catch (e) { err = e.code || e.message; }
    const started = S.c.started || 0;
    release();
    const placed = await until(() => bytesOf(a.own).includes("Two"), 1500);
    check(err === "" && started === 1 && placed, "a sync whose own place is held at its first turn starts, and places what is here once it can (" + ops.length + "): " + brief({ err, started, placed })); }
  /* A set-aside stopped by a held file is made soon after, not at the next look an hour on. */
  { const ud = scratch("sync"), S = shell(ud, { main: soon, tail: more + "\n__test.T.seatOther = w => { storeWho = () => w; storeMine = () => true; storeTurn = () => storeStartNow(); const s = storeState(); s.who = s.last = \"" + WHO_A + "\"; storeSave(); return storeStartNow(); };" });
    S.T.patchDesk(JSON.stringify({ ePack: "theirs" }));
    hold(path.join(ud, "desk.json"));
    const first = await S.T.seatOther(WHO_B), was = S.T.storeState().who;
    release();
    const then = await until(() => S.T.storeState().who === WHO_B, 2500);
    check(first === false && was === WHO_A && then && !S.T.keys().ePack, "a set-aside refused by a held file is asked again by itself: " + brief({ first, was: was === WHO_A, then })); }
  /* The other computer's file held: nothing merges, so nothing is judged as missing. */
  { const a = synced(), sync = a.S.T.syncing(), other = path.join(a.ud, "store", "mirror", RT, "desks", OTHER, "sync.json");
    fs.mkdirSync(path.dirname(other), { recursive: true });
    fs.writeFileSync(other, "{}");
    hold(other);
    const merged = sync.merge(), unsent = sync.unsent(), carried = sync.carried(RT);
    release();
    check(merged === null && unsent === null && carried === false && sync.merge() !== null, "another computer's file held stops the merge, and nothing is said to be sent or carried: " + brief({ merged, unsent, carried })); }
  /* The folder last read: its record held is no first look, after which every catalog that stayed behind reads as removed. */
  { const ud = scratch("sync"), S = shell(ud), at = path.join(ud, "store", "folder.json");
    fs.mkdirSync(path.dirname(at), { recursive: true });
    fs.writeFileSync(at, JSON.stringify({ folder: path.join(ud, "elsewhere"), names: ["a.ec"], away: ["b.ec"] }));
    const was = bytesOf(at);
    hold(at);
    const local = S.T.local();
    release();
    const whole = bytesOf(at) === was;
    S.T.local();
    const away = JSON.parse(bytesOf(at)).away;
    check(local === null && whole && away.join() === "a.ec,b.ec", "the record of the catalog folder held lets nothing merge, and what stayed in the earlier folder is still held back: " + brief({ local, whole, away })); }
  /* A set-aside folder whose owner's name is held may be this account's. */
  { const ud = scratch("sync"), S = shell(ud), dir = path.join(ud, "Previous account", "2026-01-02 03.04"), at = path.join(dir, "owner.json");
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(at, JSON.stringify({ format: 1, kind: "etiuda-set-aside", who: WHO_A, at: 5, files: true }));
    S.T.storeState().who = WHO_A;
    hold(at);
    const list = S.T.asides(WHO_A), local = S.T.local(), back = S.T.bring(WHO_A);
    release();
    check(list.length === 0 && list.held === true && local === null && back === false && S.T.asides(WHO_A).length === 1, "a set-aside folder whose owner is held is not passed over: no merge, and its return is not called done: " + brief({ held: list.held, local, back })); }
}

/* ---- the conversations open on the desk ---- */
async function tabsLeg() {
  const more = "\n__test.T.write = (w, f) => writeSavedTabs(w || null, f || tabsFile()); __test.T.pages = () => sessionHeld.clear(); __test.T.aside = (d, o) => storeTabsAside(d, o); __test.T.taken = (d, o) => storeTabsTaken(d, o); __test.T.sweep = () => storeTabsSweep();"
    + "\n__test.T.back = id => storeTabsBack(id); __test.T.whose = w => { tabsWho = w; }; __test.T.pend = () => pendingSavedTabs; __test.T.who = () => tabsWho; __test.T.forget = () => storeTabsForget();";
  const talk = (id, pax) => JSON.stringify({ v: 1, tabs: [{ id, pax }], activeTabId: id });
  const said = text => { try { return JSON.parse(text).tabs.map(t => t.pax).sort().join(); } catch { return ""; } };
  const saved = (ud, id, pax) => { const S = boot(ud, { tail: more }); S.ask("etiuda:desk"); S.ask("etiuda:session", "set", "eSessionTabs", talk(id, pax)); return S.T.write() === true; };
  const open = ud => { const S = boot(ud, { tail: more }); S.ask("etiuda:desk"); return S; };
  const inFile = ud => { const S = open(ud); return said(S.ask("etiuda:session", "get", "eSessionTabs")); };
  /* Held at the start: the desk waits for them as for its own file. */
  { const ud = scratch("tabs"), at = path.join(ud, "tabs.json");
    const wrote = saved(ud, "t1", "earlier");
    hold(at);
    const S = boot(ud, { start: true, quiet: 5000, tail: more });
    await rest(500);
    const waits = S.opened() === 0;
    release();
    await until(() => S.opened());
    const got = said(S.ask("etiuda:session", "get", "eSessionTabs"));
    check(wrote && waits && got === "earlier", "saved conversations held at the start are waited for and come back: " + brief({ waits, got })); }
  /* Held for good, they and their note keep nothing shut: the desk opens, and its page is handed them once they read. */
  { const ud = scratch("tabs"), at = path.join(ud, "tabs.json"), note = path.join(ud, "tabs-at.json");
    saved(ud, "t1", "earlier");
    fs.writeFileSync(note, JSON.stringify({ format: 1, at: Date.now(), removed: 1 }));
    hold(at); hold(note);
    const S = boot(ud, { start: true, tail: more });
    const opened = await until(() => S.opened() === 1, 3000);
    S.ask("etiuda:session", "get", "eSessionTabs");
    release();
    S.T.back(7);
    const got = said(S.ask("etiuda:session", "get", "eSessionTabs"));
    check(opened && S.asked.length === 0 && got === "earlier", "saved conversations held for good do not keep the desk shut: " + brief({ opened, asked: S.asked.length, got })); }
  /* Held as the page asks: a quit writes nothing over them, and once they read the quit keeps both, the same id or not. */
  { const ud = scratch("tabs"), at = path.join(ud, "tabs.json");
    saved(ud, "t1", "earlier");
    const was = fs.readFileSync(at), S = open(ud);
    hold(at);
    const none = S.ask("etiuda:session", "get", "eSessionTabs");
    S.ask("etiuda:session", "set", "eSessionTabs", talk("t1", "since"));
    const refused = S.T.write(), whole = REAL.readFileSync(at).equals(was);
    release();
    const wrote = S.T.write(), again = S.T.write(), got = inFile(ud);
    check(none === null && refused === false && whole && wrote === true && again === true && got === "earlier,since", "conversations held as the page loads are not written over by a quit, which keeps them with those opened since: " + brief({ refused, whole, wrote, got })); }
  /* With nothing opened since, the quit's empty answer does not remove them. */
  { const ud = scratch("tabs"), at = path.join(ud, "tabs.json");
    saved(ud, "t1", "earlier");
    const S = open(ud);
    hold(at);
    S.ask("etiuda:session", "get", "eSessionTabs");
    const refused = S.T.write();
    release();
    check(refused === false && inFile(ud) === "earlier", "a quit with nothing open never answers that nothing is saved while the file is held: " + brief({ refused })); }
  /* The page's next load is handed them, beside what it holds. */
  { const ud = scratch("tabs"), at = path.join(ud, "tabs.json");
    saved(ud, "t1", "earlier");
    const S = open(ud);
    hold(at);
    S.ask("etiuda:session", "get", "eSessionTabs");
    S.ask("etiuda:session", "set", "eSessionTabs", talk("t2", "since"));
    release();
    S.T.back(7);
    const got = said(S.ask("etiuda:session", "get", "eSessionTabs"));
    check(got === "earlier,since" && !fs.existsSync(at) && S.T.pend() === "", "the next load of the page is handed them beside what is open: " + brief({ got })); }
  /* Another account signs in while they are held: the set-aside waits, so they reach nobody else and are not lost. */
  { const ud = scratch("tabs"), at = path.join(ud, "tabs.json"), dir = path.join(ud, "Previous account", "2026-01-02 03.04");
    saved(ud, "t1", "earlier");
    fs.mkdirSync(dir, { recursive: true });
    const S = open(ud);
    S.T.whose(WHO_A);
    hold(at);
    let stopped = false;
    try { S.T.aside(dir, WHO_A); } catch { stopped = true; }
    release();
    const there = fs.existsSync(at);
    S.T.aside(dir, WHO_A); S.T.taken(dir, WHO_A);
    check(stopped && there && fs.existsSync(path.join(dir, "tabs.json")) && !fs.existsSync(at), "a set-aside waits for conversations another program holds: " + brief({ stopped, there })); }
  /* Read but not removed, by a program that shares reading alone: after a switch of account nobody else's page is handed them, at a restart
     either, and they go once they can. */
  { const ud = scratch("tabs"), at = path.join(ud, "tabs.json"), dir = path.join(ud, "Previous account", "2026-01-02 03.04"), soon = { main: MAIN.replace("const HELD_AGAIN_MS = 5000;", "const HELD_AGAIN_MS = 100;"), tail: more };
    saved(ud, "t1", "earlier");
    fs.mkdirSync(dir, { recursive: true });
    const S = open(ud);
    S.T.whose(WHO_A);
    hold(at, "EPERM", Infinity, ["unlinkSync", "renameSync"]);
    const own = said(S.ask("etiuda:session", "get", "eSessionTabs"));
    S.T.aside(dir, WHO_A); S.T.taken(dir, WHO_A);
    const stuck = fs.existsSync(at), copy = fs.existsSync(path.join(dir, "tabs.json")), N = boot(ud, soon);
    N.ask("etiuda:desk");
    const other = said(N.ask("etiuda:session", "get", "eSessionTabs"));
    release();
    const gone = await until(() => !fs.existsSync(at), 1500);
    N.ask("etiuda:session", "set", "eSessionTabs", talk("t2", "other"));
    const wrote = N.T.write(), theirs = inFile(ud);
    check(own === "earlier" && stuck && copy && other === "" && gone && wrote === true && theirs === "other", "conversations read and not removed reach nobody else's page after a switch, go once they can, and a later quit keeps its own: " + brief({ own, stuck, copy, other, gone, wrote, theirs })); }
  { const ud = scratch("tabs"), at = path.join(ud, "tabs.json");
    saved(ud, "t1", "earlier");
    const S = boot(ud, { main: MAIN.replace("const HELD_AGAIN_MS = 5000;", "const HELD_AGAIN_MS = 100;"), tail: more });
    S.ask("etiuda:desk");
    hold(at, "EPERM", Infinity, ["unlinkSync"]);
    S.ask("etiuda:session", "get", "eSessionTabs");
    release();
    const gone = await until(() => !fs.existsSync(at) && !fs.existsSync(path.join(ud, "tabs-spent")), 1500);
    check(gone, "conversations read and not removed go by themselves once they can, and their mark with them: " + brief({ gone })); }
  /* The same desk's quit writes over them, and what it wrote is the next start's. */
  { const ud = scratch("tabs"), at = path.join(ud, "tabs.json");
    saved(ud, "t1", "earlier");
    const S = open(ud);
    hold(at, "EPERM", Infinity, ["unlinkSync"]);
    S.ask("etiuda:session", "get", "eSessionTabs");
    S.ask("etiuda:session", "set", "eSessionTabs", talk("t1", "since"));
    const wrote = S.T.write(), got = inFile(ud);
    release();
    check(wrote === true && got === "since", "a quit keeps what is open over conversations read and not removed: " + brief({ wrote, got })); }
  /* The owner back, their copy refusing to go: its note stands until it has gone. */
  { const ud = scratch("tabs"), at = path.join(ud, "tabs.json"), note = path.join(ud, "tabs-at.json");
    saved(ud, "t1", "earlier");
    fs.writeFileSync(note, JSON.stringify({ format: 1, who: WHO_A, at: Date.now() }));
    const S = open(ud);
    hold(at, "EPERM", Infinity, ["unlinkSync"]);
    S.T.forget();
    const stands = fs.existsSync(note);
    release();
    S.T.forget();
    check(stands && !fs.existsSync(note) && !fs.existsSync(at), "the note saying whose copy it is goes only once the copy has: " + brief({ stands })); }
  /* That copy refuses, then goes by itself while its owner works: its note goes with it, and a switch straight after sets aside what is open. */
  { const ud = scratch("tabs"), at = path.join(ud, "tabs.json"), note = path.join(ud, "tabs-at.json"), dir = path.join(ud, "Previous account", "2026-01-02 03.04"), two = scratch("tabs");
    saved(ud, "t1", "earlier");
    fs.writeFileSync(note, JSON.stringify({ format: 1, who: WHO_A, at: Date.now() }));
    fs.mkdirSync(dir, { recursive: true });
    const S = boot(ud, { main: MAIN.replace("const HELD_AGAIN_MS = 5000;", "const HELD_AGAIN_MS = 100;"), tail: more });
    S.ask("etiuda:desk"); S.T.whose(WHO_A);
    hold(at, "EPERM", Infinity, ["unlinkSync"]);
    S.T.forget();
    release();
    const gone = await until(() => !fs.existsSync(at), 1500), noted = fs.existsSync(note);
    S.ask("etiuda:session", "set", "eSessionTabs", JSON.stringify(Object.assign(JSON.parse(talk("t2", "open")), { typing: { editors: [], facts: { one: "typed" } } })));
    S.T.aside(dir, WHO_A); S.T.taken(dir, WHO_A);
    const copy = path.join(dir, "tabs.json");
    if (fs.existsSync(copy)) fs.copyFileSync(copy, path.join(two, "tabs.json"));
    const got = open(two).ask("etiuda:session", "get", "eSessionTabs");
    check(gone && !noted && said(got) === "open" && /typed/.test(String(got)), "a copy that went late takes its note with it, and a switch straight after sets aside what is open: " + brief({ gone, noted, got: said(got) })); }
  /* A new account seated while the set-aside is still owed: what the page holds stays the earlier one's. */
  { const ud = scratch("tabs"), S = boot(ud, { tail: more + "\n__test.T.seated = (w, h) => { signinWorksNow = () => true; storeWho = () => w; storeHeld = () => h; };" });
    S.ask("etiuda:desk"); S.ask("etiuda:session", "set", "eSessionTabs", talk("t1", "theirs"));
    S.T.whose(WHO_A); S.T.seated(WHO_B, true); S.T.back(7);
    const owed = S.T.who();
    S.T.seated(WHO_B, false); S.T.back(7);
    check(owed === WHO_A && S.T.who() === WHO_B, "the page's conversations stay the earlier account's until its set-aside is made: " + brief({ owed: owed === WHO_A, then: S.T.who() === WHO_B })); }
  /* Typing kept by an earlier run and held as the page loads is read again, kept with what is typed since, and given to the page's next load. */
  { const ud = scratch("tabs"), at = path.join(ud, "typing.json"), typed = o => JSON.stringify({ v: 1, tabs: [], activeTabId: null, typing: { editors: [], facts: o } });
    const S = boot(ud, { main: MAIN.replace("const HELD_AGAIN_MS = 5000;", "const HELD_AGAIN_MS = 100;"), tail: more + "\n__test.T.seated = w => { signinWorksNow = () => true; storeWho = () => w; };"
      + " __test.T.keep = o => writeReplacing(typingAt(TYPING_FILE), safeStorage.encryptString(JSON.stringify({ v: 1, who: tabsWho, typing: { editors: [], facts: o } })));"
      + " __test.T.typing = () => JSON.parse(safeStorage.decryptString(fs.readFileSync(typingAt(TYPING_FILE)))).typing.facts; __test.T.typingBack = id => typingBack(id); __test.T.typingWrite = () => typingWrite();" });
    S.ask("etiuda:desk"); S.T.seated(WHO_A); S.T.whose(WHO_A); S.T.keep({ one: "earlier" });
    hold(at);
    S.ask("etiuda:session", "get", "eSessionTabs"); S.T.typingBack(7);
    S.ask("etiuda:session", "set", "eSessionTabs", typed({ two: "since" })); S.T.typingWrite();
    release();
    const whole = brief(S.T.typing()) === brief({ one: "earlier" });
    const joined = await until(() => { S.T.typingWrite(); return Object.keys(S.T.typing()).sort().join() === "one,two"; }, 1500);
    S.ask("etiuda:session", "set", "eSessionTabs", typed({ two: "later" })); S.T.typingWrite();
    const kept = S.T.typing(), page = JSON.parse(S.ask("etiuda:session", "get", "eSessionTabs")).typing.facts;
    check(whole && joined && kept.one === "earlier" && kept.two === "later" && page.one === "earlier" && page.two === "later", "typing held as the page loads is kept with what is typed since, once it reads: " + brief({ whole, joined, kept, page })); }
  /* The note saying whose they are and since when. */
  { const ud = scratch("tabs"), dir = path.join(ud, "Previous account", "2026-01-02 03.04"), note = path.join(dir, "tabs-at.json"), at = Date.now() - 5 * 24 * 60 * 60 * 1000;
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, "tabs.json"), "sealed");
    fs.writeFileSync(note, JSON.stringify({ format: 1, at, who: WHO_A }));
    const was = bytesOf(note), S = open(ud);
    hold(note);
    S.T.sweep();
    release();
    check(bytesOf(note) === was, "a note held is not written anew, so the thirty days and the owner stand: " + brief({ whole: bytesOf(note) === was })); }
}

/* ---- earlier versions, and what a move carries ---- */
function historyLeg() {
  const more = "\n__test.T.keep = (f, t) => historyKeep(f, t, false); __test.T.dir = () => historyDir(); __test.T.versions = () => historyRead().versions; __test.T.view = () => historyView(); __test.T.find = (s, f) => historyFind(s, f);"
    + "\n__test.T.mark = b => historyMarkRead(b); __test.T.owe = v => { moveOwed = v; }; __test.T.owed = () => moveOwed; __test.T.tryOwed = () => tryMoveOwed(); __test.T.put = (n, t) => answerKeepPut(n, t); __test.T.answer = n => answerKeepFile(n);"
    + "\n__test.T.here = team => { relayWorks = () => ({ team, rt: \"0123456789abcdef\" }); folderAnswers = () => true; moveAnswerOwed = t => { __test.sent = t; return { ok: true }; }; };"
    + "\n__test.T.settle = (t, rt) => { teamMove = t; teamChannel[t.from] = { kind: \"relay\", rt }; leadPolicyNow = () => ({}); moveArrived = () => true; keepTeamCatalogs = () => true; pinTrusted = () => ({}); forgetLead = x => { __test.left = x; };"
    + " catalogFolderChanged = () => {}; sendJoin = () => {}; return moveSettle(t.move.team); }; __test.T.mirror = rt => relayMirrorOf(rt); __test.T.carried = t => moveCarried(t);";
  const desk = ud => { const S = boot(ud, { tail: more }); S.ask("etiuda:desk"); S.T.branchIdentity(true); return S; };
  const file = path.join(scratch("lab"), "a.ec");
  { const ud = scratch("history"), A = desk(ud), e = A.T.keep(file, "first"), at = path.join(A.T.dir(), "index.json"), was = bytesOf(at), S = desk(ud);
    hold(at);
    const kept = S.T.keep(file, "second"), found = S.T.find(e.sha, file);
    release();
    const whole = bytesOf(at) === was;
    S.T.keep(file, "third");
    check(!!e && kept === null && found === null && whole && S.T.versions().map(v => v.size).join() === "5,5", "a history index held keeps nothing over it, and is read at the next version: " + brief({ kept, whole, versions: S.T.versions().length })); }
  { const ud = scratch("history"), A = desk(ud), e = A.T.keep(file, "first"), dir = A.T.dir(), blob = path.join(dir, e.sha + ".gz"), S = desk(ud);
    fs.writeFileSync(path.join(dir, "index.json"), "{\"ver");
    hold(blob);
    S.T.keep(file, "second");
    release();
    const there = fs.existsSync(blob);
    S.T.keep(file, "third");
    check(there && fs.existsSync(blob) && S.T.versions().some(v => v.sha === e.sha), "a kept copy held as a damaged index is made again is neither left out nor swept away: " + brief({ there, listed: S.T.versions().some(v => v.sha === e.sha) })); }
  { const ud = scratch("history"), A = desk(ud), e = A.T.keep(file, "first"), at = path.join(A.T.dir(), "index.json"), was = bytesOf(at), S = desk(ud);
    hold(at, "EMFILE");
    const none = S.T.keep(file, "second");
    release();
    check(none === null && bytesOf(at) === was && !asideOf(at).length, "a history index the computer is too short to read is not made again: " + brief({ kept: !!none, aside: asideOf(at).length }));
    hold(at, "EIO");
    const kept = S.T.keep(file, "second");
    release();
    check(!!kept && asideOf(at).join() === was && S.T.versions().length === 2, "a history index that never reads is kept aside and made again, and the save is kept: " + brief({ kept: !!kept, aside: asideOf(at).length })); }
  for (const moves of [true, false]) {
    const ud = scratch("history"), A = desk(ud), e = A.T.keep(file, "first"), dir = A.T.dir(), blob = path.join(dir, e.sha + ".gz"), S = desk(ud), index = path.join(dir, "index.json");
    fs.writeFileSync(index, "{\"ver");
    hold(blob, "EIO", Infinity, moves ? READS : READS.concat("renameSync"));
    let kept = null;
    try { kept = S.T.keep(file, "second"); } catch (x) { kept = null; }
    const there = fs.existsSync(blob);
    desk(ud).T.keep(file, "third"); /* another run sweeps once */
    release();
    check(!!kept && there && fs.existsSync(blob), "a kept copy that never reads holds no save and is not swept, in this run or the next: " + brief({ kept: !!kept, there, later: fs.existsSync(blob) }));
  }
  { const ud = scratch("history"), S = desk(ud), base = path.join(ud, "marks"), at = path.join(base, "scoped.json");
    fs.mkdirSync(base, { recursive: true });
    fs.writeFileSync(at, JSON.stringify({ format: 1, loose: WHO_A }));
    hold(at);
    let threw = false;
    try { S.T.mark(base); } catch (e) { threw = e.held === true; }
    release();
    const m = S.T.mark(base);
    check(threw && !!m && m.loose === WHO_A, "whose the loose versions are is asked again after a hold: " + brief({ threw, loose: m && m.loose === WHO_A })); }
  /* An answer a move owes stays owed while its text is held. */
  { const ud = scratch("history"), S = desk(ud), sha = "e".repeat(64);
    S.T.put("owed-" + sha, "the answer");
    S.T.owe([{ to: TEAM, kind: "answer", stem: "catalog-answer", sha }]);
    S.T.here(TEAM);
    hold(S.T.answer("owed-" + sha));
    S.T.tryOwed();
    const still = S.T.owed().length;
    release();
    S.T.tryOwed();
    check(still === 1 && S.X.sent === "the answer" && S.T.owed().length === 0, "an answer owed to the team moved to stays owed while its text is held: " + brief({ still, sent: S.X.sent })); }
  /* The team left stays, with its keys, while a working copy made there is held. */
  { const ud = scratch("history"), S = desk(ud), RT = "0123456789abcdef", me = S.T.branchIdentity(true).id, dir = path.join(S.T.mirror(RT), "desks", me), at = path.join(dir, "mine-0a1b2c3d.ec");
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(at, JSON.stringify({ kind: "etiuda-catalog", id: me + "-0a1b2c3d", desk: { id: me } }));
    const t = { from: TEAM, move: { team: "team-" + "b".repeat(16), lead: PUB, rt: RT } };
    hold(at);
    const settled = S.T.settle(t, RT), left = S.X.left;
    release();
    const carried = S.T.carried(t).length;
    check(settled === false && left === undefined && carried === 1 && S.T.settle(t, RT) === true && S.X.left === TEAM, "a move does not leave a team while a copy made there is held: " + brief({ settled, left, carried })); }
}

/* ---- the desk's small stores ---- */
async function storesLeg() {
  const more = "\n__test.T.window = () => readWindowMeta(); __test.T.patchWindow = o => patchWindowMeta(o); __test.T.windowAt = () => windowFile();"
    + "\n__test.T.leaveAdd = x => resetLeaveAdd(x); __test.T.leaves = () => resetLeaveRead(); __test.T.leaveAt = () => resetLeaveFile();"
    + "\n__test.T.boxKept = s => statsBoxKept(s); __test.T.named = () => statsNamedLast(); __test.T.teamFile = n => deskTeamFile(n);"
    + "\n__test.T.look = () => lookForNote(() => null); __test.T.note = (n, order) => { readNote = b => ({ note: JSON.parse(Buffer.from(b).toString(\"utf8\")) }); fetchNote = async () => Buffer.from(JSON.stringify(n)); keepNote = (a, b) => { __test.weighed = b; return \"taken\"; };"
    + " engineVersion = () => \"1.0.0\"; engineBuilt = () => \"2026-01-01\"; }; __test.T.noteAt = () => path.join(app.getPath(\"userData\"), NOTE_FILE);";
  const desk = ud => { const S = boot(ud, { tail: more }); S.ask("etiuda:desk"); S.T.branchIdentity(true); return S; };
  { const ud = scratch("stores"), S = desk(ud), at = S.T.windowAt(), T = desk(ud);
    S.T.patchWindow({ size: 125, trayNotes: false });
    const was = bytesOf(at);
    hold(at);
    T.T.patchWindow({ trayBubble: false });
    const whole = bytesOf(at) === was;
    S.T.patchWindow({ trayBubble: false });
    const read = S.T.window();
    release();
    const now = JSON.parse(bytesOf(at));
    check(whole && read.size === 125 && now.size === 125 && now.trayNotes === false && now.trayBubble === false, "the window's file held keeps its other settings, and one never read is not written: " + brief({ whole, now })); }
  { const ud = scratch("stores"), S = desk(ud), T = desk(ud), at = S.T.leaveAt(), one = { desk: "a".repeat(64), priv: "p1", out: true, store: "" }, two = { desk: "b".repeat(64), priv: "p2", out: true, store: "" };
    S.T.leaveAdd(one);
    const was = bytesOf(at);
    hold(at);
    let threw = false;
    try { T.T.leaveAdd(two); } catch { threw = true; }
    const whole = bytesOf(at) === was;
    S.T.leaveAdd(two);
    release();
    check(threw && whole && T.T.leaves().map(x => x.priv).join() === "p1,p2", "a sign out still owed is not written over while its file is held: " + brief({ threw, whole, owed: T.T.leaves().length })); }
  { const ud = scratch("stores"), S = desk(ud), seal = S.T.teamFile("stats-seal.json"), named = S.T.teamFile("stats-named.json");
    fs.writeFileSync(seal, JSON.stringify({ team: TEAM, keyId: "k1", box: "b1" }));
    fs.writeFileSync(named, JSON.stringify({ ids: ["cat-one", "cat-two"] }));
    hold(seal); hold(named);
    const held = S.T.boxKept({ team: TEAM, keyId: "k1", box: "b1" });
    let threw = false;
    try { S.T.named(); } catch { threw = true; }
    release();
    check(held === true && threw && S.T.boxKept({ team: TEAM, keyId: "k1", box: "b1" }) === false && S.T.boxKept({ team: TEAM, keyId: "k2", box: "b1" }) === true && S.T.named().join() === "cat-one,cat-two",
      "what statistics were sealed to and named is asked again after a hold, and nothing is sealed meanwhile: " + brief({ held, named: S.T.named() })); }
  { const ud = scratch("stores"), S = desk(ud), T = desk(ud), at = S.T.windowAt(), leave = S.T.leaveAt(), named = S.T.teamFile("stats-named.json");
    S.T.patchWindow({ size: 125 });
    S.T.leaveAdd({ desk: "a".repeat(64), priv: "p1", out: true, store: "" });
    fs.writeFileSync(named, JSON.stringify({ ids: ["cat-one"] }));
    const was = [at, leave, named].map(bytesOf);
    for (const f of [at, leave, named]) hold(f, "EIO");
    let threw = 0;
    T.T.patchWindow({ trayBubble: false }); /* says nothing, and writes nothing */
    try { T.T.leaveAdd({ desk: "b".repeat(64), priv: "p2", out: true, store: "" }); } catch { threw++; }
    try { T.T.named(); } catch { threw++; }
    release();
    const kept = [at, leave, named].map((f, i) => asideOf(f).join() === was[i]);
    check(kept.join() === "true,true,true", "a store that never reads is kept aside before anything is written in its place: " + brief({ threw, kept })); }
  { const ud = scratch("stores"), S = desk(ud), note = { version: "9.0.0", released: "2026-12-01", serial: 5 };
    S.T.note(note);
    const at = S.T.noteAt();
    fs.writeFileSync(at, JSON.stringify(Object.assign({}, note, { serial: 9 })));
    const was = bytesOf(at);
    hold(at);
    const look = await S.T.look(), whole = bytesOf(at) === was;
    release();
    await S.T.look();
    check(look === "failed" && whole && S.X.weighed && S.X.weighed.serial === 9, "a version note held is not replaced by one it was not weighed against: " + brief({ look, whole, weighed: S.X.weighed && S.X.weighed.serial })); }
}

/* ---- a Reset finished at the start ---- */
async function resetLeg() {
  const M = nodeRequire(resetFile), MARK = M.MARKER_NAME;
  /* A desk of `now`'s, with a Reset staged by `who` and one card kept in its file. */
  const staged = (who, now) => {
    const ud = scratch("reset"), folder = scratch("catalogs"), o = { userData: ud, holdsLock: true, defaultCatalog: folder, defaultDeskRoot: folder, ownerOf: () => "" };
    fs.mkdirSync(folder, { recursive: true });
    fs.writeFileSync(path.join(folder, "mine.ec"), "a catalog");
    fs.writeFileSync(path.join(ud, "desk.json"), JSON.stringify({ kind: "etiuda-desk", keys: { eCatalogFolder: path.join(ud, "chosen") } }));
    fs.writeFileSync(path.join(ud, "store.json"), JSON.stringify({ format: 1, who: now, last: now }));
    const r = M.stageReset(Object.assign({ who }, o));
    return { ud, o, ok: r.ok, desk: path.join(ud, "desk.json"), store: path.join(ud, "store.json"), mark: path.join(ud, MARK), mine: path.join(folder, "mine.ec") };
  };
  const said = (r, name) => !!r && r.ok === false && r.changed === false && r.notice === true && Array.isArray(r.paths) && r.paths.join() === name;
  { const d = staged(WHO_A, WHO_B);
    hold(d.store);
    const r = M.honourPendingReset(d.o);
    release();
    const whole = fs.existsSync(d.desk) && fs.existsSync(d.store) && fs.existsSync(d.mark), then = M.honourPendingReset(d.o);
    check(d.ok && said(r, "store.json") && whole && then.changed === false && fs.existsSync(d.desk), "a Reset does not run while the file naming whose desk it is is held, and another account's desk stays: " + brief({ r, whole })); }
  { const d = staged(WHO_A, WHO_A);
    fs.writeFileSync(path.join(d.ud, "desk.bak1.json"), JSON.stringify({ kind: "etiuda-desk", keys: {} }));
    hold(d.desk);
    const r = M.honourPendingReset(d.o);
    release();
    /* What the person makes after that start, and two starts later. */
    const since = path.join(d.ud, "typing.json");
    fs.writeFileSync(since, "since");
    const next = M.honourPendingReset(d.o), later = M.honourPendingReset(d.o);
    const whole = fs.existsSync(d.desk) && fs.existsSync(d.mine) && fs.existsSync(since), again = M.retryPendingReset(d.o), then = M.honourPendingReset(d.o);
    check(said(r, "desk.json") && r.unread === true && said(next, "desk.json") && next.unread === true && said(later, "desk.json") && whole,
      "a Reset that met a held file waits at every start after it, and takes nothing made since: " + brief({ r, next, whole }));
    check(again.ok === true && then.ok === true && !fs.existsSync(d.desk) && !fs.existsSync(since) && !fs.existsSync(d.mark) && fs.existsSync(d.mine),
      "Try again runs it at the next start, once: " + brief({ again: again.ok, then: then.ok })); }
  { const d = staged(WHO_A, WHO_A);
    fs.writeFileSync(path.join(d.ud, "desk.bak1.json"), JSON.stringify({ kind: "etiuda-desk", keys: {} }));
    hold(d.desk, "EIO");
    const r = M.honourPendingReset(d.o);
    release();
    check(r.ok === true && !fs.existsSync(d.desk) && !fs.existsSync(d.mark), "a Reset is a way out of a desk file that never reads: " + brief({ r })); }
  { const d = staged(WHO_A, WHO_A);
    hold(d.desk, "EMFILE");
    const r = M.honourPendingReset(d.o);
    release();
    check(said(r, "desk.json") && fs.existsSync(d.desk) && !asideOf(d.desk).length, "a Reset waits where the computer is too short to read: " + brief({ r })); }
  { const d = staged(WHO_A, WHO_A);
    hold(d.desk, "EIO", Infinity, READS.concat("renameSync"));
    const r = M.honourPendingReset(d.o);
    release();
    check(said(r, "desk.json") && fs.existsSync(d.desk), "a Reset waits where the file neither reads nor moves: " + brief({ r })); }
  /* A later pass of a Reset that has taken part keeps what it still owes. */
  { const d = staged(WHO_A, WHO_A), stuck = path.join(d.ud, "stuck.txt"), doc = JSON.parse(bytesOf(d.mark));
    fs.writeFileSync(stuck, "x");
    fs.writeFileSync(d.mark, JSON.stringify(Object.assign(doc, { owed: [stuck], blocked: stuck, held: false })));
    hold(d.desk);
    const r = M.honourPendingReset(d.o);
    release();
    const kept = JSON.parse(bytesOf(d.mark)), next = M.honourPendingReset(d.o);
    M.retryPendingReset(d.o);
    const then = M.honourPendingReset(d.o);
    check(said(r, "desk.json") && kept.held === true && kept.nonce === doc.nonce && kept.who === WHO_A && kept.owed.join() === stuck && said(next, "desk.json") && then.ok === true && !fs.existsSync(stuck) && fs.existsSync(d.desk),
      "a Reset that has taken part and meets a held file keeps what it owes and waits: " + brief({ r, next: next.paths, then: then.ok })); }
  /* A folder set aside whose owner cannot be read is neither left behind nor taken: the pass waits, and nothing is staged. */
  { const d = staged(WHO_A, WHO_A), aside = path.join(d.ud, "Previous account", "2026-01-01 1200"), o = Object.assign({ who: WHO_A }, d.o, { ownerOf: () => WHO_A }), owner = path.join(aside, "owner.json");
    const heldOwner = Object.assign({}, o, { ownerOf: () => { throw Object.assign(new Error("EBUSY"), { code: "EBUSY", held: true, path: owner }); } });
    fs.mkdirSync(aside, { recursive: true });
    fs.writeFileSync(path.join(aside, "desk.json"), "{}");
    const r = M.honourPendingReset(heldOwner), was = bytesOf(d.mark), fresh = M.stageReset(heldOwner), same = bytesOf(d.mark) === was;
    check(said(r, "owner.json") && fs.existsSync(d.desk) && fresh.ok === false && fresh.reason === "held" && String(fresh.paths) === "owner.json" && same, "a set-aside folder whose owner is held stops the pass and the staging: " + brief({ r, fresh, same }));
    M.retryPendingReset(o);
    check(M.honourPendingReset(o).ok === true && !fs.existsSync(aside), "let go and tried again, the person's own set-aside goes with the rest"); }
  { const d = staged(WHO_A, WHO_A), scope = path.join(d.ud, "catalog-history", "scoped.json");
    fs.mkdirSync(path.join(d.ud, "catalog-history", "loose"), { recursive: true });
    fs.writeFileSync(scope, JSON.stringify({ loose: WHO_A }));
    hold(scope);
    const r = M.honourPendingReset(d.o);
    release();
    check(said(r, "scoped.json") && fs.existsSync(d.desk) && fs.existsSync(scope), "a history whose owner is held stops the pass: " + brief({ r })); }
  { const d = staged(WHO_A, WHO_A);
    hold(d.mark);
    const r = M.honourPendingReset(d.o), again = M.retryPendingReset(d.o), stop = M.stopPendingReset(d.o);
    release();
    const stands = fs.existsSync(d.mark);
    check(said(r, MARK) && again.reason === "held" && again.notice === true && stop.ok === false && stop.reason === "held" && stands, "a Reset's own marker held is neither dropped nor said to be stopped: " + brief({ r, again: again.reason, stop: stop.reason, stands }));
    const done = M.stopPendingReset(d.o);
    check(done.ok === true && !fs.existsSync(d.mark) && fs.existsSync(d.desk), "let go, stopping it removes it and nothing else"); }
  /* The marker itself held at the start takes the word that it waits as soon as it reads. */
  { const d = staged(WHO_A, WHO_A), S = boot(d.ud, { main: MAIN.replace("const HELD_AGAIN_MS = 5000;", "const HELD_AGAIN_MS = 100;"), before: () => hold(d.mark) });
    release();
    const marked = await until(() => { try { return JSON.parse(bytesOf(d.mark)).held === true; } catch { return false; } }, 2000);
    const next = M.honourPendingReset(d.o);
    check(!!S && next.notice === true && fs.existsSync(d.desk), "a Reset whose marker was held at the start waits at the next one too: " + brief({ marked, next: next.paths })); }
  /* What the Reset still owes the services is not known while its file is held: nothing is sent, nothing staged. */
  { const ud = scratch("reset"), S = boot(ud, { tail: "\n__test.T.seat = () => { signinState().held = { provider: \"x\" }; }; __test.T.leaveAt = () => resetLeaveFile();" });
    S.ask("etiuda:desk"); S.T.branchIdentity(true);
    fs.writeFileSync(S.T.leaveAt(), "{}");
    hold(S.T.leaveAt());
    let r = null;
    S.T.seat();
    try { r = await S.ask("etiuda:desk-reset", true); } catch (e) { r = { threw: e.message }; }
    release();
    check(!!r && r.ok === false && r.reason === "held" && String(r.paths) === path.basename(S.T.leaveAt()) && !fs.existsSync(path.join(ud, MARK)) && fs.existsSync(path.join(ud, "desk.json")), "a Reset pressed while what an earlier one owes is held stages nothing, and names the file: " + brief({ r })); }
  /* A Reset stopped by the person while its marker is held is stopped once it reads. */
  { const d = staged(WHO_A, WHO_A), src = MAIN.replace("const HELD_AGAIN_MS = 5000;", "const HELD_AGAIN_MS = 100;");
    const S = boot(d.ud, { main: src, tail: "\n__test.T.stop = () => (typeof resetStop === \"function\" ? resetStop() : { ok: true });", before: () => hold(d.mark) });
    const first = S.T.stop();
    release();
    await until(() => !fs.existsSync(d.mark), 2000);
    check(src !== MAIN && first.ok === false && !fs.existsSync(d.mark), "a Reset stopped while its marker is held goes once the marker reads: " + brief({ first })); }
}

/* ---- the plants: a deciding line undone in a copy of its file, under which its leg must name the red; none under ETIUDA_PLANTS=off ---- */
async function plantLegs() {
  const legs = { start: startLeg, tabs: tabsLeg, reset: resetLeg }, main = MAIN, file = resetFile, reset = fs.readFileSync(file, "utf8");
  const stray = () => {}; /* a planted start may throw where the leg does not hear it; its missing window is the red */
  process.on("unhandledRejection", stray);
  const PLANTS = [
    ["start-held-waits", "start", "if (e && e.held) return e;", "", "a desk held at the start (EBUSY) waits"],
    ["tabs-held", "tabs", "if (e.held) { if (file === tabsFile()) tabsUnread = true; return null; }", "", "conversations held as the page loads are not written over"],
    ["tabs-spent", "tabs", "tabsSpentHere || fs.existsSync(tabsSpentAt())", "false", "conversations read and not removed reach nobody else's page"],
    ["tabs-spent-kept", "tabs", "fs.writeFileSync(tabsSpentAt(), \"\")", "void 0", "conversations read and not removed reach nobody else's page"],
    ["tabs-spent-again", "tabs", "if (tabsSpent()) tabsSpend();", "", "conversations read and not removed reach nobody else's page"],
    ["tabs-spend-read", "tabs", "if (!keep && file === tabsFile()) tabsSpend();", "if (!keep && file === tabsFile()) { try { fs.unlinkSync(file); } catch (e) {} }", "conversations read and not removed go by themselves"],
    ["tabs-unmark", "tabs", "if (file === tabsFile() && tabsSpent() && !tabsUnmark()) return false;", "", "a quit keeps what is open over conversations read and not removed"],
    ["tabs-note-stays", "tabs", "if (!tabsSpend()) return;", "tabsSpend();", "the note saying whose copy it is goes only once"],
    ["reset-mark-again", "reset", "if (resetNotice && ", "if (false && ", "a Reset whose marker was held at the start waits"],
    ["reset-leave-first", "reset", "try { resetLeaveRead(); }", "try { }", "a Reset pressed while what an earlier one owes is held"],
    ["reset-pass-held", "reset", "if (e.held) return heldPass(user, doc, e); throw e;", "facts = facts || { setting: \"\", ids: [], place: null };", "a Reset does not run while the file naming whose desk"],
    ["reset-owner-held", "reset", "if (e.held) throw e; return \"\";", "return \"\";", "a set-aside folder whose owner is held stops the pass"],
    ["reset-held-waits", "reset", "doc.held === true || (owes && doc.held !== false)", "owes && doc.held !== false", "a Reset that met a held file waits at every start"],
    ["reset-held-kept", "reset", "!!doc && writeMarker(user, Object.assign({}, doc, { held: true, unread: file }))", "!!doc", "a Reset that met a held file waits at every start"],
  ];
  for (const [mark, leg, from, to, red] of PLANTS.filter(p => LEGS.length < 2 || LEGS.includes(p[0]))) {
    const inMain = !reset.includes("/* plant:" + mark + " */"), src = inMain ? main : reset;
    const lines = src.split("\n"), at = lines.findIndex(l => l.includes("/* plant:" + mark + " */")), ready = at >= 0 && lines[at].split(from).length === 2;
    if (ready) {
      lines[at] = lines[at].replace(from, () => to);
      if (inMain) MAIN = lines.join("\n");
      else { resetFile = path.join(scratch("plant"), "desk-reset.cjs"); fs.writeFileSync(resetFile, lines.join("\n").replace("path.join(__dirname, \"sync\", \"sync.cjs\")", () => brief(path.join(ROOT, "shell", "sync", "sync.cjs")))); }
      reds = [];
      try { await legs[leg](); } catch (e) { reds.push("threw " + (e && e.message)); }
      release();
    }
    const got = reds || [];
    reds = null; MAIN = main; resetFile = file;
    check(ready && got.some(l => l.startsWith(red)), "plant " + mark + " turns its leg red: " + (ready ? brief(got.map(l => l.slice(0, 60))) : "its line was not found"));
  }
  process.removeListener("unhandledRejection", stray);
}

if (wanted("channel")) channelLeg();
if (wanted("reset")) await resetLeg();
if (wanted("stores")) await storesLeg();
if (wanted("history")) historyLeg();
if (wanted("tabs")) await tabsLeg();
if (wanted("sync")) await syncLeg();
if (wanted("start")) await startLeg();
if (wanted("plants") && process.env.ETIUDA_PLANTS !== "off") await plantLegs();

try { fs.rmSync(WORK, { recursive: true, force: true }); } catch { /* the system clears it */ }
console.log("\n" + asserted + " asserted, " + failed + " failed");
console.log(failed ? "HELD FILES: " + failed + " FAILED" : "HELD FILES: ALL PASSED");
process.exit(Math.min(failed, 63));
