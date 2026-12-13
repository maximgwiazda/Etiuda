/* A PROBE OF CANDIDATE FAULTS IN THE PERSON'S STORE, node only: each leg states the right behaviour, so it is red while its fault
 * stands and turns green with the mend. No window, no provider, no relay: shell/sync/sync.cjs's merge driven directly over its
 * entries, and shell/main.js evaluated whole under a stub electron, as tests/desk-store-shell.mjs does, with the reg stand in front of
 * the registry; every file it writes is under a temporary folder.
 *
 *   node tests/store-sync-faults.mjs
 *
 *   sf1  a catalog folder changed on one computer, its old folder intact: the other computer's catalog files stay in its folder
 *   sf2  an untouched sample removed on a joining computer before any other held it, then a file of that name made later and
 *        edited on the first computer: that file stands, or is kept as a version, on the computer that made it
 *   sf3  two versions kept aside in one merge for two items, written by one computer at one time (both removed): each is kept
 *   sf4  the key file of a Microsoft store read where OneDrive answers its content with a redirect to a download address, as
 *        Microsoft documents it: the file is read, and the folder's token goes nowhere but Microsoft Graph
 *
 * Red while the faults stand, so a helper in tests/chain-split.mjs and on no chain; a leg joins the chain with its fix. Each mend's
 * deciding line carries a plant, put in another form in a copy of shell/main.js's text or of shell/sync/sync.cjs, which turns its leg
 * red; skipped under ETIUDA_PLANTS=off. */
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
const ST = nodeRequire(path.join(ROOT, "shell", "sync", "store.cjs"));
const WORK = fs.mkdtempSync(path.join(os.tmpdir(), "store-sync-faults-"));
const PLANTS_OFF = process.env.ETIUDA_PLANTS === "off";
const EXPECTED = 9;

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
const TAIL_NAMES = ["storeSyncLocal", "storeSyncApply", "storeSyncFolder", "patchDesk", "rememberFolder", "storeAsk"];
const TAIL = "\n__test.T = {" + TAIL_NAMES.map(n => n + ": typeof " + n + " === \"undefined\" ? undefined : " + n).join(", ")
  + ", held: () => storeSyncHeld };";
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
   redirect modes: "error" throws, "manual" hands the 302 back, "follow" goes on, the headers carried. */
async function redirectScene(src) {
  const GRAPH = ST.GRAPH, FILE = GRAPH + ":/" + ST.KEY_FILE + ":/content", DOWNLOAD = "https://public.dm.files.1drv.com/y4m-stand-in/" + ST.KEY_FILE;
  const KEYS = JSON.stringify({ kind: "stand-in key file" }), TOKEN = "folder-access-token", sent = [];
  const json = (status, o) => new Response(JSON.stringify(o), { status, headers: { "content-type": "application/json" } });
  const answer = (u, h) => {
    if (u === GRAPH) return json(200, { id: "approot" });
    if (u === FILE) return new Response(null, { status: 302, headers: { location: DOWNLOAD } });
    if (u === DOWNLOAD) return new Response(KEYS, { status: 200 });
    return json(404, {});
  };
  const world = async (u, init) => {
    const headers = new Headers((init && init.headers) || {});
    sent.push(u.replace(/\?.*$/, "") + (headers.get("authorization") ? " with token" : ""));
    let r = answer(u, headers);
    const mode = (init && init.redirect) || "follow";
    if (r.status >= 300 && r.status < 400 && r.headers.get("location")) {
      if (mode === "error") throw new TypeError("fetch failed: redirect mode is error");
      if (mode === "follow") { const to = r.headers.get("location"); sent.push(to + (headers.get("authorization") ? " with token" : "")); r = answer(to, headers); }
    }
    return r;
  };
  const { T } = boot(world, src);
  const folder = ST.folderFor("microsoft", { ask: T.storeAsk, token: () => TOKEN });
  const read = await folder.read();
  const tokenAway = sent.some(s => s.startsWith(DOWNLOAD) && /with token$/.test(s));
  const ok = read.ok === true && read.text === KEYS && !tokenAway;
  return { ok, detail: brief({ read, sent, tokenAway }) };
}

const LEGS = [
  ["sf1", folderScene, "a catalog folder changed on one computer, its old folder intact: the other computer's catalog stays in its folder"],
  ["sf2", goneScene, "an untouched sample's removal waiting on a joining computer meets a file of that name made and edited later elsewhere: that file stands, or is kept, where it was made"],
  ["sf3", keptScene, "two versions given way in one merge, by one computer at one time (both removed): each is kept under store/kept"],
  ["sf4", redirectScene, "OneDrive answering the key file's content with a redirect to its download address, as Microsoft documents it: the file is read, the token sent to Graph alone"],
];
/* ---- the plants: [leg, the file it is put in, its change, what it does]; a change answers null where its line is not found ---- */
const lift = tag => text => { const lines = text.split("\n"), at = lines.findIndex(l => l.indexOf("/* plant:" + tag + " */") >= 0); if (at < 0) return null; lines.splice(at, 1); return lines.join("\n"); };
const swap = (from, to) => text => (text.split(from).length === 2 ? text.split(from).join(to) : null);
const PLANTS = [
  ["sf1", "main", lift("sync-folder-away"), "a changed folder's catalogs are not carried into the held list, so they read as removed"],
  ["sf1", "main", lift("sync-folder-held"), "the catalogs left in an earlier folder are not held"],
  ["sf2", "sync", swap("older = there.filter(e => e.t < at); /* plant:gone-older */", "older = there; /* plant:gone-older */"), "a waiting removal made over every entry that comes, a later one included"],
  ["sf2", "sync", lift("gone-at-kept"), "a waiting removal keeps no time of its own, so it takes the time of the merge that meets the later file"],
  ["sf3", "main", swap("const itemTag = crypto.createHash(\"sha256\").update(Buffer.from(String(c.item), \"utf8\")).digest(\"hex\").slice(0, 16); /* plant:kept-item-name */", "const itemTag = \"item\"; /* plant:kept-item-name */"), "a kept version named without its item, so two removals at one time share one name"],
];
let copies = 0;
async function planted(file, change, scene) {
  const product = file === "sync" ? SYNC_FILE : path.join(ROOT, "shell", "main.js"), digest = sha(fs.readFileSync(product, "utf8")), kept = SY;
  let turned = false, detail = "plant line absent";
  try {
    const next = change(file === "sync" ? fs.readFileSync(SYNC_FILE, "utf8") : MAIN);
    if (next !== null) {
      let src = MAIN;
      if (file === "sync") {
        const dir = path.join(WORK, "p" + (++copies));
        fs.mkdirSync(dir, { recursive: true });
        fs.writeFileSync(path.join(dir, "sync.cjs"), next);
        SY = nodeRequire(path.join(dir, "sync.cjs"));
      } else src = next;
      const r = await safe(() => scene(src));
      turned = r.ok !== true;
      detail = turned ? "the leg turned red" : "the leg still held: " + r.detail;
    }
  } catch (e) { detail = e && e.message ? e.message : String(e); }
  finally { SY = kept; }
  return { turned, back: sha(fs.readFileSync(product, "utf8")) === digest, detail };
}

try {
  const results = {}, scenes = {};
  for (const [id, scene, line] of LEGS) {
    const r = await safe(() => scene(MAIN));
    results[id] = r; scenes[id] = scene;
    check(r.ok === true, id + " " + line + ": " + r.detail);
  }
  for (const [id, file, change, what] of PLANTS) {
    const line = "p " + id + " in a copy of " + (file === "sync" ? "shell/sync/sync.cjs" : "shell/main.js") + " turns " + id + " red (" + what + "), and the product file is never written";
    if (PLANTS_OFF) { skip(line); continue; }
    const base = results[id] && results[id].ok === true;
    const p = await planted(file, change, scenes[id]);
    check(base && p.turned && p.back, line + ": " + p.detail + ", sha " + (p.back ? "unchanged" : "CHANGED"));
  }
} catch (e) { check(false, "harness: " + (e && e.stack ? e.stack : e)); }
try { fs.rmSync(WORK, { recursive: true, force: true }); } catch { /* the temporary folder stays */ }
console.log("#counts checks=" + asserted + " skipped=" + skipped + " failed=" + failed + " expected=" + EXPECTED);
if (asserted + skipped !== EXPECTED) { failed++; console.log("  FAIL ran " + (asserted + skipped) + " check(s), expected " + EXPECTED); }
console.log(failed ? "  RESULT: FAIL " + failed + " of " + asserted : "  RESULT: ok " + asserted + " check(s)");
process.exit(failed ? Math.min(failed, 63) : 0);
