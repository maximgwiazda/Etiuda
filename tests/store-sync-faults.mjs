/* FOUR FAULTS IN THE PERSON'S STORE AND THEIR MENDS, node only: each leg states the right behaviour, red while its fault stood and
 * green with the mend. No window, no provider, no relay: shell/sync/sync.cjs's merge driven directly over its
 * entries, and shell/main.js evaluated whole under a stub electron, as tests/desk-store-shell.mjs does, with the reg stand in front of
 * the registry; every file it writes is under a temporary folder.
 *
 *   node tests/store-sync-faults.mjs
 *
 *   sf1  a catalog folder changed on one computer, its old folder intact: the other computer's catalog files stay in its folder
 *   sf1o the same, the new folder holding an older copy of a synced catalog: the other computer's newer one is not replaced unkept,
 *        and the older copy is kept as a version where it was found
 *   D1   sf1o with the older copy still half written at the first merge after the change (held, f3): once whole it is judged as
 *        sf1o judges it, B's newer version standing or kept on both computers; D1-control the same copy whole at that merge
 *   sf2  an untouched sample removed on a joining computer before any other held it, then a file of that name made later and
 *        edited on the first computer: that file stands, or is kept as a version, on the computer that made it
 *   sf3  two versions kept aside in one merge for two items, written by one computer at one time (both removed): each is kept
 *   sf4  the key file of a Microsoft store read where OneDrive answers its content with a redirect to a download address, as
 *        Microsoft documents it: the file is read, and the folder's token goes nowhere but Microsoft Graph
 *   sf4t the same: the request to the download address carries no header of Graph's, the token above all
 *   sf4o a redirect to any other address (a look-alike host, another host, plain http, another port, a download host's name with no
 *        dot before it or more after it) is refused, nothing sent there; each plant names the addresses it lets through
 *   sf4w Graph answering the key file's write with a redirect: refused, nothing sent there, the token to Graph alone
 *   sf4f the shell's fetch through Electron's request (shell/proxy-net.cjs fetchThrough), asked for a manual redirect, answers the 302
 *        with its Location, as fetch's own manual mode does, and follows nothing
 *
 * On the npm test chain. sf4o is a guard, green before the mend as after, since nothing was followed then. Each mend's deciding
 * line carries a plant, put in another form in a copy of shell/main.js's text, shell/sync/sync.cjs or shell/proxy-net.cjs, which
 * turns its leg red; skipped under ETIUDA_PLANTS=off. */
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
const SYNC_FILE = path.join(ROOT, "shell", "sync", "sync.cjs");
let SY = nodeRequire(SYNC_FILE);
const PROXY_FILE = path.join(ROOT, "shell", "proxy-net.cjs");
let PN = nodeRequire(PROXY_FILE);
const ST = nodeRequire(path.join(ROOT, "shell", "sync", "store.cjs"));
const WORK = fs.mkdtempSync(path.join(os.tmpdir(), "store-sync-faults-"));
const PLANTS_OFF = process.env.ETIUDA_PLANTS === "off";
const EXPECTED = 26;

let asserted = 0, failed = 0, skipped = 0;
function check(ok, line) {
  asserted++;
  if (ok) console.log("  ok   " + line);
  else { failed++; console.log("  FAIL " + line); }
}
function skip(line) { skipped++; console.log("  skip " + line); }
const brief = o => JSON.stringify(o);
const safe = async fn => { try { return await fn(); } catch (e) { return { ok: false, detail: "threw " + (e && e.stack ? e.stack.split("\n").slice(0, 3).join(" / ") : e) }; } };
const sha = s => crypto.createHash("sha256").update(Buffer.from(String(s), "utf8")).digest("hex");
const A = "k-" + "a".repeat(16), B = "k-" + "b".repeat(16);

/* ---- the shell, evaluated whole under a stub electron; `world` answers its network ---- */
const TAIL_NAMES = ["storeSyncLocal", "storeSyncApply", "storeSyncFolder", "patchDesk", "rememberFolder", "storeAsk", "storeSyncMovedTaken"];
const TAIL = "\n__test.T = {" + TAIL_NAMES.map(n => n + ": typeof " + n + " === \"undefined\" ? undefined : " + n).join(", ")
  + ", held: () => storeSyncHeld, moved: () => (typeof storeSyncMoved === \"undefined\" ? [] : storeSyncMoved) };";
function boot(world, src = MAIN) {
  const UD = fs.mkdtempSync(path.join(WORK, "ud-"));
  const noop = () => {};
  const quiet = { log: noop, error: noop, warn: noop, info: noop, debug: noop };
  const inert = new Proxy(function () {}, { get: () => inert, set: () => true, apply: () => undefined, construct: () => inert });
  const electron = {
    app: { getPath: () => UD, setPath: noop, requestSingleInstanceLock: () => true, quit: noop, on: noop, getVersion: () => "0.0.0", getLocale: () => "en",
      getPreferredSystemLanguages: () => ["en"], whenReady: () => new Promise(noop), commandLine: { appendSwitch: noop, hasSwitch: () => false },
      getLoginItemSettings: () => ({ openAtLogin: false, args: [], launchItems: [] }), setLoginItemSettings: noop, setAppUserModelId: noop,
      setJumpList: () => ({ result: "ok" }), getJumpListSettings: () => ({ minItems: 0 }) },
    ipcMain: { on: noop, handle: noop }, BrowserWindow: Object.assign(function () { return inert; }, { fromWebContents: () => inert, getAllWindows: () => [] }),
    Menu: { setApplicationMenu: noop, buildFromTemplate: t => ({ items: t, popup() {} }) }, dialog: inert, protocol: inert, session: inert, screen: inert,
    shell: inert, systemPreferences: inert, nativeTheme: { themeSource: "system" }, Notification: Object.assign(function () { return inert; }, { isSupported: () => false }),
    Tray: function () { return inert; }, nativeImage: { createFromPath: p => ({ path: p, isEmpty: () => false }) },
    safeStorage: { isEncryptionAvailable: () => true, getSelectedStorageBackend: () => "gnome_libsecret", encryptString: s => Buffer.from(String(s)), decryptString: b => Buffer.from(b).toString("utf8") },
    net: { fetch: (u, init) => (world ? world(u, init) : Promise.reject(new TypeError("fetch failed"))) },
  };
  const holder = {};
  new Function("require", "__dirname", "__filename", "module", "exports", "console", "__test", "setTimeout", "clearTimeout", shellMain(src + TAIL))(
    shellRequire(n => (n === "electron" ? electron : nodeRequire(n)), path.join(ROOT, "shell"), src, { console: quiet }),
    path.join(ROOT, "shell"), path.join(ROOT, "shell", "main.js"), { exports: {} }, {}, quiet, holder, setTimeout, clearTimeout);
  return { T: holder.T, UD };
}
/* Another computer's sync file as mergeOnce reads it: its ledger, with each key's value from what it holds. */
const fileFrom = (by, r) => SY.syncRead(r.own[SY.syncRel(by)], by);

/* sf1: A and B each hold the person's catalog Harbour.ec, taken from A. A's folder setting moves to a new, empty folder through the
   shell's own picker door; the old folder and its file stay as they were. B merges A's place: Harbour.ec stays on B. */
async function folderScene(src) {
  const { T } = boot(null, src);
  const one = path.join(WORK, "folder-one"), two = path.join(WORK, "folder-two"), TEXT = JSON.stringify({ kind: "etiuda-catalog", format: 2, id: "harbour", cards: [] });
  fs.mkdirSync(one, { recursive: true }); fs.mkdirSync(two, { recursive: true });
  fs.writeFileSync(path.join(one, "Harbour.ec"), TEXT);
  const pick = dir => { T.rememberFolder(1, dir); return T.patchDesk(JSON.stringify({ eCatalogFolder: dir }), { from: 1, took: "{}" }); };
  const set1 = pick(one), local1 = T.storeSyncLocal(), at1 = T.storeSyncFolder();
  const a1 = SY.mergeOnce({ me: A, now: 100, state: { ledger: {}, kept: [] }, local: local1, held: T.held(), theirs: [] });
  const files = { [A]: { "f:Harbour.ec": TEXT } }, fileOf = (by, item) => (files[by] || {})[item];
  const b1 = SY.mergeOnce({ me: B, now: 200, state: { ledger: {}, kept: [] }, local: {}, theirs: [fileFrom(A, a1)], fileOf });
  const set2 = pick(two), local2 = T.storeSyncLocal(), at2 = T.storeSyncFolder(), held2 = T.held().slice();
  const a2 = SY.mergeOnce({ me: A, now: 300, state: a1.state, local: local2, held: held2, theirs: [fileFrom(B, b1)], fileOf });
  const b2 = SY.mergeOnce({ me: B, now: 400, state: b1.state, local: { "f:Harbour.ec": TEXT }, theirs: [fileFrom(A, a2)], fileOf });
  const oldIntact = fs.readFileSync(path.join(one, "Harbour.ec"), "utf8") === TEXT;
  const took = b1.patch["f:Harbour.ec"] === TEXT, removedOnB = b2.patch["f:Harbour.ec"] === null;
  const ok = set1 === true && set2 === true && at1 === one && at2 === two && took && oldIntact && !removedOnB;
  return { ok, detail: brief({ set1, set2, folderMoved: at1 === one && at2 === two, bTookIt: took, oldFolderIntact: oldIntact,
    aLedger: a2.state.ledger["f:Harbour.ec"] && a2.state.ledger["f:Harbour.ec"].h === null ? "removed by A" : "held", heldOnA: held2,
    onB: removedOnB ? "removed from B's folder" : "stays" }) };
}

/* sf2: C made the store; D joins with the shipped sample untouched and no computer holds an entry for it, so D's removal of it waits
   (state.gone). Later C makes its own catalog under that name and edits it. That later file stands on C, or C keeps it as a version. */
/* sf1o (sf1's sibling): A and B hold Harbour.ec; B's later edit (v2) taken on A, in folder one. A's folder setting moves, by the shell's
   picker door, to folder two, which holds an older copy (v1). On B, v2 stands or is kept; on A, v1 is kept as a version. */
async function olderScene(src) {
  const { T } = boot(null, src), Aid = A, Bid = B, F = "f:Harbour.ec";
  const one = path.join(WORK, "older-one-" + (++scenes)), two = path.join(WORK, "older-two-" + scenes);
  const V = n => JSON.stringify({ kind: "etiuda-catalog", format: 2, id: "harbour", cards: [{ id: "c1", t: "version " + n }] });
  fs.mkdirSync(one, { recursive: true }); fs.mkdirSync(two, { recursive: true });
  fs.writeFileSync(path.join(one, "Harbour.ec"), V(1)); fs.writeFileSync(path.join(two, "Harbour.ec"), V(1));
  const pick = dir => { T.rememberFolder(1, dir); return T.patchDesk(JSON.stringify({ eCatalogFolder: dir }), { from: 1, took: "{}" }); };
  const merge = (now, state, theirs, fileOf) => { const local = T.storeSyncLocal(); return SY.mergeOnce({ me: Aid, now, state, local, held: T.held(), moved: T.moved(), theirs, fileOf }); };
  pick(one);
  const a1 = merge(100, { ledger: {}, kept: [] }, []);
  const files = { [Aid]: { [F]: V(1) }, [Bid]: { [F]: V(2) } }, fileOf = (by, item) => (files[by] || {})[item];
  const b1 = SY.mergeOnce({ me: Bid, now: 200, state: { ledger: {}, kept: [] }, local: {}, theirs: [fileFrom(Aid, a1)], fileOf });
  const b2 = SY.mergeOnce({ me: Bid, now: 300, state: b1.state, local: { [F]: V(2) }, theirs: [fileFrom(Aid, a1)], fileOf });
  const a2 = merge(400, a1.state, [fileFrom(Bid, b2)], fileOf);
  T.storeSyncApply(a2.patch, a2.copies);
  const aHasV2 = fs.readFileSync(path.join(one, "Harbour.ec"), "utf8") === V(2);
  pick(two);
  const a3 = merge(500, a2.state, [fileFrom(Bid, b2)], fileOf);
  files[Aid][F] = V(1);
  const b3 = SY.mergeOnce({ me: Bid, now: 600, state: b2.state, local: { [F]: V(2) }, theirs: [fileFrom(Aid, a3)], fileOf });
  const onB = b3.patch[F] === V(1) ? "v1 put over v2" : b3.patch[F] === undefined ? "v2 stands" : String(b3.patch[F]);
  const keptOnB = b3.copies.some(c => c.item === F && c.value === V(2)), keptOnA = a3.copies.some(c => c.item === F && c.value === V(1));
  const ok = aHasV2 && (onB === "v2 stands" || keptOnB) && keptOnA;
  return { ok, detail: brief({ aTookV2: aHasV2, onB, keptOnB, keptOnA, aEntry: a3.state.ledger[F] && a3.state.ledger[F].by === Aid ? "A's own write" : "B's" }) };
}
let scenes = 0;

/* D1 (sf1o meeting f3): as sf1o, but folder two's older copy (v1) is still half written at the first merge after the pick (a copy of the
   folder finishing, a cloud folder filling in), so that merge holds it; each merge then lets go of the desk's moved list, as the store's
   sync does (createStoreSync merge, merged). Once whole, v1 is judged as sf1o judges it: B's v2 stands or is kept on B, and on A it is put
   in place or kept. The control: the same copy whole at that merge. */
async function movedHeldScene(src, half) {
  const { T } = boot(null, src), F = "f:Harbour.ec";
  const one = path.join(WORK, "held-one-" + (++scenes)), two = path.join(WORK, "held-two-" + scenes);
  const V = n => JSON.stringify({ kind: "etiuda-catalog", format: 2, id: "harbour", cards: [{ id: "c1", t: "version " + n + " " + "x".repeat(300) }] });
  fs.mkdirSync(one, { recursive: true }); fs.mkdirSync(two, { recursive: true });
  fs.writeFileSync(path.join(one, "Harbour.ec"), V(1));
  fs.writeFileSync(path.join(two, "Harbour.ec"), half ? V(1).slice(0, V(1).length >> 1) : V(1));
  const pick = dir => { T.rememberFolder(1, dir); return T.patchDesk(JSON.stringify({ eCatalogFolder: dir }), { from: 1, took: "{}" }); };
  const merge = (now, state, theirs, fileOf) => {
    const local = T.storeSyncLocal(), moved = T.moved().slice();
    const r = SY.mergeOnce({ me: A, now, state, local, held: T.held(), moved, theirs, fileOf });
    T.storeSyncApply(r.patch, r.copies);
    if (moved.length) T.storeSyncMovedTaken(moved);
    return r;
  };
  pick(one);
  const a1 = merge(100, { ledger: {}, kept: [] }, []);
  const files = { [A]: { [F]: V(1) }, [B]: { [F]: V(2) } }, fileOf = (by, item) => (files[by] || {})[item];
  const b1 = SY.mergeOnce({ me: B, now: 200, state: { ledger: {}, kept: [] }, local: {}, theirs: [fileFrom(A, a1)], fileOf });
  const b2 = SY.mergeOnce({ me: B, now: 300, state: b1.state, local: { [F]: V(2) }, theirs: [fileFrom(A, a1)], fileOf });
  const a2 = merge(400, a1.state, [fileFrom(B, b2)], fileOf);
  const aTook = fs.readFileSync(path.join(one, "Harbour.ec"), "utf8") === V(2);
  const picked = pick(two) === true && T.storeSyncFolder() === two;
  const a3 = merge(500, a2.state, [fileFrom(B, b2)], fileOf);
  const heldFirst = T.held().indexOf(F) >= 0;
  if (half) fs.writeFileSync(path.join(two, "Harbour.ec"), V(1));
  const a4 = merge(600, a3.state, [fileFrom(B, b2)], fileOf);
  const b3 = SY.mergeOnce({ me: B, now: 700, state: b2.state, local: { [F]: V(2) }, theirs: [fileFrom(A, a4)], fileOf });
  const onB = b3.patch[F] === V(1) ? "v1 put over v2" : b3.patch[F] === undefined ? "v2 stands" : String(b3.patch[F]).slice(0, 30);
  const keptOnB = b3.copies.some(c => c.item === F && c.value === V(2));
  const onA = fs.readFileSync(path.join(two, "Harbour.ec"), "utf8") === V(2) ? "v2" : "v1";
  const keptOnA = a3.copies.concat(a4.copies).some(c => c.item === F && c.value === V(2));
  const ok = aTook && picked && heldFirst === half && (onB === "v2 stands" || keptOnB) && (onA === "v2" || keptOnA);
  return { ok, detail: brief({ aTookV2: aTook, picked, heldFirst, onB, keptOnB, onA, keptOnA, aEntry: a4.state.ledger[F] && a4.state.ledger[F].by === A ? "A's own write" : "B's" }) };
}

async function goneScene() {
  const C = A, D = B, F = "f:Sample.ec";
  const SAMPLE = JSON.stringify({ kind: "etiuda-catalog", format: 2, id: "sample", sample: true, cards: [] });
  const MINE = JSON.stringify({ kind: "etiuda-catalog", format: 2, id: "sample", cards: [{ id: "c1", t: "the person's own card" }] });
  const files = { [C]: {} }, fileOf = (by, item) => (files[by] || {})[item];
  const c1 = SY.mergeOnce({ me: C, now: 50, state: { ledger: {}, kept: [] }, local: { "k:eTheme": "light" }, theirs: [] });
  const d1 = SY.mergeOnce({ me: D, now: 100, state: { ledger: {}, kept: [], join: true }, local: { [F]: SAMPLE, "k:eTheme": "dark" }, pristine: [F], theirs: [fileFrom(C, c1)], fileOf });
  const d2 = SY.mergeOnce({ me: D, now: 200, state: d1.state, local: { "k:eTheme": "light" }, pristine: [], theirs: [fileFrom(C, c1)], fileOf });
  const waiting = (d2.state.gone || []).indexOf(F) >= 0;
  files[C][F] = MINE;
  const c2 = SY.mergeOnce({ me: C, now: 300, state: c1.state, local: { "k:eTheme": "light", [F]: MINE }, theirs: [fileFrom(D, d2)], fileOf });
  const d3 = SY.mergeOnce({ me: D, now: 400, state: d2.state, local: { "k:eTheme": "light" }, pristine: [], theirs: [fileFrom(C, c2)], fileOf });
  const c3 = SY.mergeOnce({ me: C, now: 500, state: c2.state, local: { "k:eTheme": "light", [F]: MINE }, theirs: [fileFrom(D, d3)], fileOf });
  const removedOnC = c3.patch[F] === null, keptOnC = c3.copies.some(k => k.item === F && k.value === MINE);
  const ok = waiting && !(removedOnC && !keptOnC);
  return { ok, detail: brief({ removalWaiting: waiting, dEntry: d3.state.ledger[F] ? (d3.state.ledger[F].h === null ? "removal over C's file" : "C's file") : "none",
    onC: removedOnC ? "removed" : "stands", keptOnC }) };
}

/* sf3: A and B both hold two catalogs. A removes both while offline, in one merge; B edits both later. On A each removal gives way
   and is kept aside as a version: two kept, so two records under store/kept. */
async function keptScene(src) {
  const { T, UD } = boot(null, src);
  const X = "f:One.ec", Y = "f:Two.ec", V = n => JSON.stringify({ kind: "etiuda-catalog", format: 2, id: n, cards: [] }), V2 = n => JSON.stringify({ kind: "etiuda-catalog", format: 2, id: n, cards: [{ id: "c1" }] });
  const files = { [A]: { [X]: V("one"), [Y]: V("two") }, [B]: { [X]: V2("one"), [Y]: V2("two") } }, fileOf = (by, item) => (files[by] || {})[item];
  const a1 = SY.mergeOnce({ me: A, now: 10, state: { ledger: {}, kept: [] }, local: { [X]: V("one"), [Y]: V("two") }, theirs: [] });
  const b1 = SY.mergeOnce({ me: B, now: 20, state: { ledger: {}, kept: [] }, local: {}, theirs: [fileFrom(A, a1)], fileOf });
  const a2 = SY.mergeOnce({ me: A, now: 100, state: a1.state, local: {}, theirs: [fileFrom(B, b1)], fileOf });
  const b2 = SY.mergeOnce({ me: B, now: 200, state: b1.state, local: { [X]: V2("one"), [Y]: V2("two") }, theirs: [], fileOf });
  const a3 = SY.mergeOnce({ me: A, now: 300, state: a2.state, local: {}, theirs: [fileFrom(B, b2)], fileOf });
  const failedApply = T.storeSyncApply({}, a3.copies);
  const dir = path.join(UD, "store", "kept");
  const records = fs.existsSync(dir) ? fs.readdirSync(dir).map(n => { try { return JSON.parse(fs.readFileSync(path.join(dir, n), "utf8")).item; } catch { return "?"; } }).sort() : [];
  const ok = a3.copies.length === 2 && Array.isArray(failedApply) && !failedApply.length && records.join() === [X, Y].sort().join();
  return { ok, detail: brief({ copies: a3.copies.map(c => c.item + " " + c.by.slice(0, 4) + " t" + c.t + " " + (c.h ? "bytes" : "removed")), keptInState: a3.state.kept.length, records }) };
}

/* sf4: OneDrive answers a file's content with 302 Found to a pre-authenticated download address. The stand-in keeps fetch's own
   redirect modes: "error" throws, "manual" hands the 302 back, "follow" goes on, the headers carried. `to` is where the 302 points. */
const DOWNLOAD = "https://public.dm.files.1drv.com/y4m-stand-in/" + ST.KEY_FILE;
async function redirectAt(src, to) {
  const GRAPH = ST.GRAPH, FILE = GRAPH + ":/" + ST.KEY_FILE + ":/content";
  const KEYS = JSON.stringify({ kind: "stand-in key file" }), TOKEN = "folder-access-token", sent = [], asked = [];
  const json = (status, o) => new Response(JSON.stringify(o), { status, headers: { "content-type": "application/json" } });
  const answer = u => {
    if (u === GRAPH) return json(200, { id: "approot" });
    if (u === FILE) return new Response(null, { status: 302, headers: { location: to } });
    if (u === to) return new Response(KEYS, { status: 200 });
    return json(404, {});
  };
  const world = async (u, init) => {
    const headers = new Headers((init && init.headers) || {});
    const note = at => { sent.push(at.replace(/\?.*$/, "") + (headers.get("authorization") ? " with token" : "")); asked.push({ at, headers: [...headers.keys()] }); };
    note(u);
    let r = answer(u);
    const mode = (init && init.redirect) || "follow";
    if (r.status >= 300 && r.status < 400 && r.headers.get("location")) {
      if (mode === "error") throw new TypeError("fetch failed: redirect mode is error");
      if (mode === "follow") { const at = r.headers.get("location"); note(at); r = answer(at); }
    }
    return r;
  };
  const { T } = boot(world, src);
  const folder = ST.folderFor("microsoft", { ask: T.storeAsk, token: () => TOKEN });
  const read = await folder.read();
  return { read, sent, asked, KEYS, tokenAway: sent.some(x => !x.startsWith(GRAPH) && /with token$/.test(x)) };
}
async function redirectScene(src) {
  const { read, sent, KEYS, tokenAway } = await redirectAt(src, DOWNLOAD);
  const ok = read.ok === true && read.text === KEYS && !tokenAway;
  return { ok, detail: brief({ read, sent, tokenAway }) };
}
async function bareScene(src) {
  const { read, asked } = await redirectAt(src, DOWNLOAD);
  const there = asked.filter(a => a.at === DOWNLOAD);
  const ok = read.ok === true && there.length === 1 && there[0].headers.length === 0;
  return { ok, detail: brief({ read: read.ok, toDownload: there }) };
}
/* The addresses sf4o refuses, by name, so a plant can say which of them it lets through. */
const AWAY = {
  lookalike: "https://public.dm.files.1drv.com.example.net/", other: "https://example.net/", http: "http://public.dm.files.1drv.com/",
  port: "https://public.dm.files.1drv.com:8443/", nodotSp: "https://evil-sharepoint.com/", nodot1drv: "https://xfiles.1drv.com/",
  tail1drv: "https://files.1drv.com.example/", tailSp: "https://sharepoint.com.evil.test/",
};
async function elsewhereScene(src) {
  const out = {}, followed = [];
  for (const name of Object.keys(AWAY)) {
    const to = AWAY[name] + ST.KEY_FILE, { read, asked } = await redirectAt(src, to);
    out[name] = { read: read.ok ? "read" : read.why, sentThere: asked.filter(a => a.at === to).length };
    if (out[name].read === "read" || out[name].sentThere) followed.push(name);
  }
  return { ok: !followed.length, followed, detail: brief(out) };
}
/* sf4w: Graph answering the key file's write (PUT, and the create's PUT) with a redirect, to a download host or elsewhere: the write
   is refused, nothing is sent there, and the token goes to Graph alone. */
async function writeScene(src) {
  const GRAPH = ST.GRAPH, FILE = GRAPH + ":/" + ST.KEY_FILE + ":/content", out = {};
  for (const to of ["https://public.dm.files.1drv.com/up/" + ST.KEY_FILE, "https://example.net/up/" + ST.KEY_FILE]) {
    const sent = [];
    const world = async (u, init) => {
      const headers = new Headers((init && init.headers) || {}), method = (init && init.method) || "GET";
      sent.push({ at: u, method, token: !!headers.get("authorization") });
      if (u === GRAPH) return new Response(JSON.stringify({ id: "approot" }), { status: 200 });
      if (u.split("?")[0] === FILE && method === "PUT") {
        const r = new Response(null, { status: 307, headers: { location: to } });
        if (((init && init.redirect) || "follow") === "error") throw new TypeError("fetch failed: redirect mode is error");
        return r;
      }
      if (u === to) return new Response(JSON.stringify({ id: "taken in" }), { status: 201 });
      return new Response("{}", { status: 404 });
    };
    const { T } = boot(world, src);
    const folder = ST.folderFor("microsoft", { ask: T.storeAsk, token: () => "folder-access-token" });
    const write = await folder.write("{}"), create = await folder.create("{}");
    out[to] = { write: write.ok ? "written" : write.why, create: create.ok ? "written" : create.why,
      sentThere: sent.filter(x => x.at.split("?")[0] === to).length, tokenAway: sent.some(x => x.token && !x.at.startsWith(GRAPH)) };
  }
  const ok = Object.values(out).every(o => o.write !== "written" && o.create !== "written" && o.sentThere === 0 && !o.tokenAway);
  return { ok, detail: brief(out) };
}
/* sf4f: Electron's net.request as fetchThrough uses it, for one redirect: the `redirect` event with the address resolved, and the
   request cancelled where the listener returns without followRedirect (electron.d.ts, ClientRequest's redirect). */
async function manualScene(src, proxyNet = PN) {
  const { EventEmitter } = nodeRequire("node:events");
  const made = [];
  const electronNet = {
    request(opts) {
      const r = new EventEmitter(), rec = { opts, followed: false, aborted: false };
      made.push(rec);
      r.setHeader = () => {}; r.write = () => {}; r.abort = () => { rec.aborted = true; };
      r.followRedirect = () => { rec.followed = true; };
      r.end = () => setImmediate(() => {
        r.emit("redirect", 302, "GET", DOWNLOAD, { location: [DOWNLOAD], "content-length": ["0"] });
        if (!rec.followed) r.emit("error", new Error("Redirect was cancelled"));
      });
      return r;
    },
  };
  const got = await proxyNet.fetchThrough(electronNet, ST.GRAPH + ":/" + ST.KEY_FILE + ":/content", { method: "GET", redirect: "manual" }, undefined)
    .then(res => ({ status: res.status, location: res.headers.get("location") }), e => ({ error: String(e && e.message) }));
  const ok = got.status === 302 && got.location === DOWNLOAD && made.length === 1 && !made[0].followed && made[0].opts.redirect === "manual";
  return { ok, detail: brief({ got, requests: made.length, followed: made.length ? made[0].followed : null }) };
}

const LEGS = [
  ["sf1", folderScene, "a catalog folder changed on one computer, its old folder intact: the other computer's catalog stays in its folder"],
  ["sf1o", olderScene, "a folder setting moved to a folder holding an older copy of a synced catalog: the other computer's newer one stands or is kept there, and the older copy is kept as a version here"],
  ["D1", src => movedHeldScene(src, true), "sf1o with the older copy half written at the first merge after the change: once whole, B's newer version stands or is kept on both computers"],
  ["D1-control", src => movedHeldScene(src, false), "control: the same older copy whole at that merge"],
  ["sf2", goneScene, "an untouched sample's removal waiting on a joining computer meets a file of that name made and edited later elsewhere: that file stands, or is kept, where it was made"],
  ["sf3", keptScene, "two versions given way in one merge, by one computer at one time (both removed): each is kept under store/kept"],
  ["sf4", redirectScene, "OneDrive answering the key file's content with a redirect to its download address, as Microsoft documents it: the file is read, the token sent to Graph alone"],
  ["sf4t", bareScene, "the same: the one request to the download address carries no header of Graph's, the token above all"],
  ["sf4o", elsewhereScene, "a redirect to a look-alike host, another host, plain http, another port, a host ending in a download host's name with no dot before it, or one with more after it, is refused, and nothing is sent there"],
  ["sf4w", writeScene, "Graph answering the key file's write or create with a redirect, to a download host or elsewhere: the write is refused, nothing is sent there, the token to Graph alone"],
  ["sf4f", manualScene, "fetchThrough over Electron's request, asked for a manual redirect, answers the 302 with its Location and follows nothing"],
];
/* ---- the plants: [leg, the file it is put in, its change, what it does]; a change answers null where its line is not found ---- */
const lift = tag => text => { const lines = text.split("\n"), at = lines.findIndex(l => l.indexOf("/* plant:" + tag + " */") >= 0); if (at < 0) return null; lines.splice(at, 1); return lines.join("\n"); };
const swap = (from, to) => text => (text.split(from).length === 2 ? text.split(from).join(to) : null);
const PLANTS = [
  ["sf1", "main", lift("sync-folder-away"), "a changed folder's catalogs are not carried into the held list, so they read as removed"],
  ["sf1", "main", lift("sync-folder-held"), "the catalogs left in an earlier folder are not held"],
  ["sf1o", "sync", swap("if (was && h !== null && moved.has(item)) { /* plant:moved-joins */", "if (false) { /* plant:moved-joins */"), "a file found in a folder changed to merged as an edit made now"],
  ["sf1o", "main", lift("sync-folder-moved"), "the files a changed folder holds are not named moved"],
  ["D1", "sync", swap(" : heldBy(held, i))); /* plant:moved-held-waits */", " : false)); /* plant:moved-held-waits */"), "a moved file held at the first merge is let go unjudged, so once whole it reads as this computer's own edit"],
  ["sf2", "sync", swap("older = there.filter(e => e.t < at); /* plant:gone-older */", "older = there; /* plant:gone-older */"), "a waiting removal made over every entry that comes, a later one included"],
  ["sf2", "sync", lift("gone-at-kept"), "a waiting removal keeps no time of its own, so it takes the time of the merge that meets the later file"],
  ["sf3", "main", swap("const itemTag = crypto.createHash(\"sha256\").update(Buffer.from(String(c.item), \"utf8\")).digest(\"hex\").slice(0, 16); /* plant:kept-item-name */", "const itemTag = \"item\"; /* plant:kept-item-name */"), "a kept version named without its item, so two removals at one time share one name"],
  ["sf4", "main", swap("redirect: \"manual\" }); /* plant:store-redirect-manual */", "redirect: \"error\" }); /* plant:store-redirect-manual */"), "the folder's requests refuse every redirect, so OneDrive's content is never read"],
  ["sf4t", "main", swap("res = await ask(to, { method: \"GET\", headers: {}, redirect: \"error\" }); /* plant:store-download-bare */", "res = await ask(to, { method: \"GET\", headers: headers, redirect: \"error\" }); /* plant:store-download-bare */"), "the download address asked with Graph's headers, the token among them"],
  ["sf4o", "main", swap("STORE_DOWNLOAD_HOST.test(u.hostname); /* plant:store-download-host */", "/(?:files\\.1drv\\.com|sharepoint\\.com)/.test(u.hostname); /* plant:store-download-host */"), "a host followed where it only contains a download host's name", ["lookalike", "tail1drv", "tailSp", "nodotSp", "nodot1drv"]],
  ["sf4o", "main", swap("STORE_DOWNLOAD_HOST.test(u.hostname); /* plant:store-download-host */", "/(?:files\\.1drv\\.com|sharepoint\\.com)$/.test(u.hostname); /* plant:store-download-host */"), "a host followed where it ends in a download host's name with no dot before it", ["nodotSp", "nodot1drv"]],
  ["sf4o", "main", swap("return u.protocol === \"https:\" && u.port === \"\" && ", "return "), "a download host followed over plain http or at another port", ["http", "port"]],
  ["sf4w", "main", swap("if (String(method) !== \"GET\" || String(url)", "if (String(url)"), "a redirected write followed as a GET to a download host"],
  ["sf4f", "proxy", swap("if (req.redirect === \"manual\") r.on(\"redirect\", ", "if (false) r.on(\"redirect\", "), "a manual redirect left to Electron, which cancels the request, so the 302 never arrives"],
];
let copies = 0;
const PRODUCTS = { main: path.join(ROOT, "shell", "main.js"), sync: SYNC_FILE, proxy: PROXY_FILE };
const NAMES = { main: "shell/main.js", sync: "shell/sync/sync.cjs", proxy: "shell/proxy-net.cjs" };
async function planted(file, change, scene) {
  const product = PRODUCTS[file], digest = sha(fs.readFileSync(product, "utf8")), keptSY = SY, keptPN = PN;
  let turned = false, detail = "plant line absent", followed = [];
  try {
    const next = change(file === "main" ? MAIN : fs.readFileSync(product, "utf8"));
    if (next !== null) {
      let src = MAIN;
      if (file === "main") src = next;
      else {
        const dir = path.join(WORK, "p" + (++copies)), at = path.join(dir, path.basename(product));
        fs.mkdirSync(dir, { recursive: true });
        fs.writeFileSync(at, next);
        if (file === "sync") SY = nodeRequire(at); else PN = nodeRequire(at);
      }
      const r = await safe(() => scene(src, PN));
      turned = r.ok !== true;
      followed = Array.isArray(r.followed) ? r.followed : [];
      detail = turned ? "the leg turned red" + (followed.length ? ", following " + followed.join(", ") : "") : "the leg still held: " + r.detail;
    }
  } catch (e) { detail = e && e.message ? e.message : String(e); }
  finally { SY = keptSY; PN = keptPN; }
  return { turned, followed, back: sha(fs.readFileSync(product, "utf8")) === digest, detail };
}

try {
  const results = {}, scenes = {};
  for (const [id, scene, line] of LEGS) {
    const r = await safe(() => scene(MAIN));
    results[id] = r; scenes[id] = scene;
    check(r.ok === true, id + " " + line + ": " + r.detail);
  }
  for (const [id, file, change, what, bites] of PLANTS) {
    const line = "p " + id + " in a copy of " + NAMES[file] + " turns " + id + " red (" + what + "), and the product file is never written";
    if (PLANTS_OFF) { skip(line); continue; }
    const base = results[id] && results[id].ok === true;
    const p = await planted(file, change, scenes[id]);
    /* Where a plant names the addresses it must let through, each of them is followed under it, so every case is shown to bite. */
    const bit = !bites || bites.every(n => p.followed.indexOf(n) >= 0);
    check(base && p.turned && bit && p.back, line + (bites ? " (following " + bites.join(", ") + ")" : "") + ": " + p.detail + ", sha " + (p.back ? "unchanged" : "CHANGED"));
  }
} catch (e) { check(false, "harness: " + (e && e.stack ? e.stack : e)); }
try { fs.rmSync(WORK, { recursive: true, force: true }); } catch { /* the temporary folder stays */ }
console.log("#counts checks=" + asserted + " skipped=" + skipped + " failed=" + failed + " expected=" + EXPECTED);
if (asserted + skipped !== EXPECTED) { failed++; console.log("  FAIL ran " + (asserted + skipped) + " check(s), expected " + EXPECTED); }
console.log(failed ? "  RESULT: FAIL " + failed + " of " + asserted : "  RESULT: ok " + asserted + " check(s)");
process.exit(failed ? Math.min(failed, 63) : 0);
