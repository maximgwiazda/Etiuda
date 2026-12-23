/* The shell under what an office desk meets, driven in bare node: the real shell/main.js with
 * electron stubbed and node:fs wrapped, so that a file another program is holding can be planted
 * where the shell writes, and a catalog the engine refuses where it reads. No window and no
 * browser: each load is a fresh evaluation of the file, and what the checks call is the file's
 * own functions and IPC handlers; the engine's half of a refusal is its own modules, imported. Leg 7
 * calls every IPC channel the shell registers with a message from a page that is not the engine.
 *
 *   node tests/shell-office.mjs        exit code is the number of failed checks, capped at 63
 */
process.removeAllListeners("warning");
process.on("warning", () => {});

import realFs from "node:fs";
import { EventEmitter } from "node:events";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";
import { shellText, shellFiles, shellJoin, shellMain } from "./shell-code.cjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const nodeRequire = createRequire(import.meta.url);
/* A 50 MS LIMIT IS JUDGED IN THE RELEASE PROFILE ALONE: under an area run's
   load these readings reached 95 to 128 ms against 14 to 24 ms alone, failing by their own fault and stopping four area runs in a day.
   Outside the release profile the reading is printed in the line and not judged; every other condition of the check still is. */
const TIMED = process.env.ETIUDA_PROFILE === "release";
const under50 = (ms) => !TIMED || ms < 50;
/* The floor: every leg below runs, or the file says it did not complete. */
const EXPECTED = 154; /* 8c, 8c2, 8g and 8h, what a release takes from the environment; 7h and 7i, what a stranger's refusal could hide; 19d to 19g, the folders an uninstall takes; 139 and 14i, 14j and 14K, the tray host's question; 149 less 17d, retired with the folder invitation (P2), and less 20a to 20c, retired with the move to a folder (P1), and less 17a to 17c and 18a to 18c, retired with the invitation link; and 15f to 15h */

const PLANTS_OFF = process.env.ETIUDA_PLANTS === "off";
let asserted = 0, failed = 0, skipped = 0;
function check(ok, line) {
  asserted++;
  if (ok) console.log("  ok   " + line);
  else { failed++; console.log("  FAIL " + line); }
}
function skip(line) {
  skipped++;
  console.log("  SKIP  " + line);
}
function notRun(line) {
  skipped++;
  console.log("  NOT RUN " + line);
}

const LAB = realFs.mkdtempSync(path.join(os.tmpdir(), "etiuda-shell-office-"));
const SRC = shellText(ROOT);
/* The shell reads a catalog from the folder above itself, so it is loaded beside copies of the two
   folders it needs and never above the checkout: an ignored file at a checkout's root is then not
   in this world. */
const APP = path.join(LAB, "app");
["shell", "engine"].forEach(d => realFs.cpSync(path.join(ROOT, d), path.join(APP, d), { recursive: true }));
/* The shell's own names, handed back by a line added after its source: nothing is exported from
   main.js, and a slice would test a copy of one function rather than the file as it runs. */
const EXPOSE = ["renamePatiently", "writeReplacing", "saveWindowPlace", "windowFile", "readCatalog", "channelHash",
  "SAMPLE_EDITIONS", "catalogChanged", "sendListing", "spellingFromPackage", "chromiumDesktop", "keyringSwitch",
  "RENAME_RETRIES", "RENAME_WAIT_MS", "uniqueTempPath", "drainWrites", "tabsFile", "handleUpdateClose",
  "WRITE_DRAIN_BOUND_MS", "writeReplacingAsync", "proxyRecheck", "trayHostAnswers", "TEST_DOOR", "PLACED_ASIDE", "MENU_TO_LOG", "harnessLaunch", "SIGNIN_PREVIEW_ASKED"];

/* node:fs with a hook per call: `ctl.renameSync = (real, ...args) => ...` decides that call,
   and a call without a hook goes to the real one. `ctl.any` sees every synchronous call first,
   with its name, which is how a folder that does not answer is planted: a call into it throws
   and is counted, where on a desk it would have waited out the network's timeout. */
const HOOKED = ["renameSync", "readdirSync", "statSync", "readFileSync", "existsSync", "mkdirSync", "writeFileSync", "watch", "fsyncSync"];
function wrapFs(ctl) {
  const f = Object.create(realFs);
  HOOKED.forEach(n => { f[n] = (...a) => {
    if (ctl.any) ctl.any(n, a[0]);
    return ctl[n] ? ctl[n](realFs[n].bind(realFs), ...a) : realFs[n](...a);
  }; });
  const promises = Object.create(realFs.promises);
  promises.stat = (...a) => (ctl.pstat ? ctl.pstat(...a) : realFs.promises.stat(...a));
  promises.rename = async (from, to) => {
    if (ctl.any) ctl.any("rename", from);
    if (ctl.rename) return ctl.rename(realFs.promises.rename.bind(realFs.promises), from, to);
    if (ctl.renameSync) return ctl.renameSync(realFs.renameSync.bind(realFs), from, to);
    return realFs.promises.rename(from, to);
  };
  promises.writeFile = async (file, data, ...rest) => {
    if (ctl.any) ctl.any("writeFile", file);
    if (ctl.writeFile) return ctl.writeFile(realFs.promises.writeFile.bind(realFs.promises), file, data, ...rest);
    if (ctl.writeFileSync) return ctl.writeFileSync(realFs.writeFileSync.bind(realFs), file, data, ...rest);
    return realFs.promises.writeFile(file, data, ...rest);
  };
  promises.unlink = async (file) => {
    if (ctl.any) ctl.any("unlink", file);
    if (ctl.unlink) return ctl.unlink(realFs.promises.unlink.bind(realFs.promises), file);
    if (ctl.unlinkSync) return ctl.unlinkSync(realFs.unlinkSync.bind(realFs), file);
    return realFs.promises.unlink(file);
  };
  promises.open = async (...a) => {
    const handle = await realFs.promises.open(...a);
    const origSync = handle.sync.bind(handle);
    handle.sync = async () => {
      if (ctl.fsync) return ctl.fsync(origSync);
      if (ctl.fsyncSync) return ctl.fsyncSync(realFs.fsyncSync.bind(realFs), handle.fd);
      return origSync();
    };
    return handle;
  };
  Object.defineProperty(f, "promises", { value: promises });
  return f;
}
function busy(code) { const e = new Error(code + ": the file is held by another program"); e.code = code; return e; }

/* Timers the checks fire by hand, handed to main.js in place of the globals, so a 30-second
   retry is a line of the test rather than half a minute of it. */
function fakeClock() {
  let n = 0;
  const pending = new Map();
  return {
    setTimeout: (fn, ms) => { const id = { n: ++n, ms: ms, fn: fn }; pending.set(id.n, id); return id; },
    clearTimeout: id => { if (id && id.n) pending.delete(id.n); },
    due: ms => [...pending.values()].filter(t => t.ms === ms),
    fire: ms => { const ts = [...pending.values()].filter(t => t.ms === ms); ts.forEach(t => { pending.delete(t.n); t.fn(); }); return ts.length; },
  };
}
/* A stand-in for anything Electron returns, answering every property with itself, except what
   `over` names. isDestroyed is named wherever the shell asks it, since a stand-in is truthy. */
function anything(over) {
  const p = new Proxy(function () {}, {
    get: (t, k) => (over && k in over) ? over[k] : (k === "then" || k === Symbol.iterator || k === Symbol.toPrimitive) ? undefined : p,
    set: () => true, apply: () => p, construct: () => p,
  });
  return p;
}

let loads = 0;
/* WINDOWS' PROXY KEY AS REG PRINTS IT, planted where the shell asks, so no leg reads this machine's own
   settings and none writes them: the key's values, a blank line, then its subkeys. */
const REG_TOOL = "C:\\Windows\\System32\\reg.exe";
const REG_KEY = "HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Internet Settings";
const CONN_KEY = "HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Internet Settings\\Connections";
const POLICY_KEY = "HKLM\\Software\\Policies\\Microsoft\\Windows\\CurrentVersion\\Internet Settings";
const MACHINE_KEY = "HKLM\\Software\\Microsoft\\Windows\\CurrentVersion\\Internet Settings";
const MACHINE_CONN_KEY = "HKLM\\Software\\Microsoft\\Windows\\CurrentVersion\\Internet Settings\\Connections";
const { connectionsBlob, connDump } = nodeRequire("./reg-stand.cjs");
const regDump = (values, key) => {
  const k = key || REG_KEY;
  return ["", k, ...values.map(([n, ty, v]) => "    " + n + "    " + ty + "    " + v), "",
    k + "\\Connections", k + "\\Wpad", ""].join("\r\n");
};
const QUIET = regDump([["CertificateRevocation", "REG_DWORD", "0x1"], ["ProxyEnable", "REG_DWORD", "0x0"],
  ["User Agent", "REG_SZ", "Mozilla/4.0 (compatible; MSIE 8.0; Win32)"]]);
const QUIET_CONN = connDump(1, CONN_KEY);
/* opts.reg: what a query reads as (text, an Error for a reg that fails, or a function of its arguments). opts.ready: app.whenReady resolves,
   so the shell boots as far as its window; opts.clock: the
   fake timers above; opts.desk: keys written into desk.json before the shell reads it; opts.src:
   the source to run in place of main.js; opts.app: the folder it runs from; opts.onLine: switches
   on its command line; opts.paths and opts.dialogs: arrays that take the setPath calls and the save dialogs it opens;
   opts.session: the electron session in place of the stand-in; opts.order: an array a window's construction is pushed to;
   opts.bus: the session bus dbus-send meets, a function of its arguments (leg 14); opts.env: variables set while the file loads (null removes one), over XDG_CURRENT_DESKTOP=GNOME, so the keyring switch of
   leg 14 is asked for only where a leg names a desktop that wants it. opts.window: a function of the options that builds the desk's
   window in place of the stand-in; opts.screen: electron's screen; opts.place: window.json's contents (leg 15); opts.packaged: app.isPackaged (leg 16);
   opts.isReady: app.isReady answers true with no window built (leg 6x); opts.ownSrc: a shell file's text by name, in place of
   the file beside main.js (leg 6P). */
function loadShell(opts) {
  const o = opts || {};
  const dir = path.join(LAB, "load" + (++loads));
  const UD = path.join(dir, "user-data"), DOCS = path.join(dir, "documents");
  realFs.mkdirSync(UD, { recursive: true });
  realFs.mkdirSync(DOCS, { recursive: true });
  if (o.place) realFs.writeFileSync(path.join(UD, "window.json"), JSON.stringify(o.place), "utf8");
  if (o.desk) realFs.writeFileSync(path.join(UD, "desk.json"),
    JSON.stringify({ kind: "etiuda-desk", schema: 1, keys: o.desk }), "utf8");
  const said = [];
  const quiet = { log: s => said.push(String(s)), error: s => said.push("ERR " + String(s)), warn: () => {} };
  const noop = () => {};
  const inert = new Proxy(function () {}, { get: () => inert, set: () => true, apply: () => undefined });
  const on = {}, invoke = {}, power = {}, sent = [], switches = [], removed = [], appOn = {};
  const onLine = new Set(o.onLine || []);
  const wc = anything({ send: (...a) => { sent.push(a); }, id: 7 });
  const win = anything({ isDestroyed: () => false, webContents: wc });
  const electron = {
    app: { getPath: n => (n === "documents" ? DOCS : UD), setPath: (k, v) => { if (o.paths) o.paths.push([k, v]); }, requestSingleInstanceLock: () => !!o.ready, isPackaged: !!o.packaged,
           isReady: () => !!(o.ready || o.isReady),
           quit: noop, on: (ev, fn) => { (appOn[ev] = appOn[ev] || []).push(fn); }, getVersion: () => "0.0.0",
           getLocale: () => "en", getPreferredSystemLanguages: () => ["en"],
           commandLine: { appendSwitch: (...a) => { switches.push(a); }, hasSwitch: k => onLine.has(k),
                          removeSwitch: k => { if (onLine.delete(k)) removed.push(k); } },
           whenReady: () => (o.ready ? Promise.resolve() : new Promise(noop)) },
    ipcMain: { on: (ch, fn) => { on[ch] = fn; }, handle: (ch, fn) => { invoke[ch] = fn; } },
    BrowserWindow: o.ready ? new Proxy(function () {}, { construct: (t, args) => { if (o.order) o.order.push(["window"]); return o.window ? o.window(args[0]) : win; },
      get: (t, k) => (k === "fromWebContents" ? () => win : k === "getAllWindows" ? () => [win] : undefined) }) : inert,
    Menu: inert, dialog: o.openDialog
      ? { showOpenDialog: async (...a) => o.openDialog(...a), showSaveDialog: async (...a) => { if (o.dialogs) o.dialogs.push(a); return { canceled: true }; } }
      : o.dialogs ? { showSaveDialog: async (...a) => { o.dialogs.push(a); return { canceled: true }; } } : inert, net: inert, protocol: o.ready ? anything() : inert,
    session: o.session || (o.ready ? anything() : inert),
    screen: o.screen || inert, shell: inert, systemPreferences: inert, nativeTheme: { themeSource: "system" },
    powerMonitor: { on: (ev, fn) => { power[ev] = fn; } },
    safeStorage: o.safeStorage || {
      isEncryptionAvailable: () => true,
      getSelectedStorageBackend: () => "gnome_libsecret",
      encryptString: s => Buffer.from(String(s), "utf8"),
      decryptString: b => Buffer.from(b).toString("utf8"),
    },
  };
  const ctl = {};
  const fs = wrapFs(ctl);
  const regCalls = [], busCalls = [], busOpts = [], busFiles = [];
  const cp = { execFileSync: (file, args, opt) => {
    /* The session bus as opts.bus answers it (a function of dbus-send's arguments); none, as on Windows, throws. */
    if (path.posix.basename(String(file)) === "dbus-send") { busFiles.push(file); busCalls.push(args); busOpts.push(opt); if (!o.bus) throw new Error("no session bus"); return o.bus(args); }
    /* The policy key's second way answers a key not there (tests/reg-stand.cjs); no PowerShell starts. */
    if (/powershell\.exe$/i.test(String(file))) return "etiuda ObjectNotFound";
    if (file !== REG_TOOL) return nodeRequire("node:child_process").execFileSync(file, args, opt);
    const key = String(args && args[1] || "");
    if (key === "HKLM\\SOFTWARE\\Policies" && !(o.reg instanceof Error)) return nodeRequire("./reg-stand.cjs").aboveList(false);
    regCalls.push([file, args, opt]);
    const planted = typeof o.reg === "function" ? o.reg(args) : o.reg;
    if (planted instanceof Error) throw planted;
    /* Machine policy's key, unplanted, is not there, as reg's exit 1 says: a read that failed would make the desk wait for it. */
    if (planted === undefined && key === "HKLM\\SOFTWARE\\Policies\\Etiuda") { const e = new Error("reg.exe exited 1"); e.status = 1; throw e; }
    if (planted === undefined) return (key === CONN_KEY || key === MACHINE_CONN_KEY) ? QUIET_CONN : QUIET;
    if (typeof planted === "string" && (key === CONN_KEY || key === MACHINE_CONN_KEY) && !planted.includes("DefaultConnectionSettings")) {
      return connDump(1, key);
    }
    return planted;
  } };
  /* The read again without waiting (win-proxy.cjs readKeyLater): the same planted answers, handed back on a later turn, a
     failure carrying its exit code as execFile's does. */
  cp.execFile = (file, args, opt, cb) => {
    let out, err = null;
    try { out = cp.execFileSync(file, args, opt); } catch (e) { err = e; if (err && err.code === undefined && err.status !== undefined) err.code = err.status; }
    setImmediate(() => cb(err, err ? "" : out));
  };
  /* The shell's guard lets only a marked stand-in through outside Electron (shell/win-proxy.cjs, regOpts). */
  nodeRequire("./reg-stand.cjs").markStand(cp.execFileSync, cp.execFile);
  const clock = o.clock || { setTimeout: setTimeout, clearTimeout: clearTimeout };
  /* A file of the shell's own that main.js requires from beside itself is evaluated here too, so the
     stand-ins above reach its own requires: the planted reg tool is the proxy reader's. */
  const own = {};
  /* A part main.js requires beside it is taken from the shell's code given (tests/shell-code.cjs), so a plant there reaches it. */
  const shellAt = path.join(o.app || APP, "shell"), given = new Map(shellFiles(o.src || SRC).slice(1));
  const ownModule = n => { const m = { exports: {} };
    const part = path.dirname(n) === shellAt && given.get(path.basename(n));
    new Function("require", "module", "exports", "__dirname", "__filename", (o.ownSrc && o.ownSrc[path.basename(n)]) || part || realFs.readFileSync(n, "utf8"))(fakeRequire, m, m.exports, path.dirname(n), n);
    return m.exports; };
  const fakeRequire = n => (n === "electron" ? electron : (n === "node:fs" || n === "fs") ? fs : n === "node:child_process" ? cp
    : (o.relay && typeof n === "string" && (n.endsWith(path.join("relay", "channel.cjs")) || n.endsWith("relay/channel.cjs"))) ? o.relay
    : (path.isAbsolute(n) && /\.cjs$/.test(n)) ? (own[n] || (own[n] = ownModule(n))) : nodeRequire(n));
  const env = Object.assign({ XDG_CURRENT_DESKTOP: "GNOME" }, o.env || {}), envWas = {};
  for (const k of Object.keys(env)) { envWas[k] = process.env[k]; if (env[k] === null) delete process.env[k]; else process.env[k] = env[k]; }
  let api;
  try {
  api = new Function("require", "__dirname", "__filename", "module", "exports", "console", "setTimeout", "clearTimeout",
    shellMain(o.src || SRC) + "\nreturn { " + EXPOSE.map(n => n + ": typeof " + n + " === 'undefined' ? undefined : " + n).join(", ") + " };")(
    fakeRequire, path.join(o.app || APP, "shell"), path.join(o.app || APP, "shell", "main.js"), { exports: {} }, {}, quiet,
    clock.setTimeout, clock.clearTimeout);
  } finally {
    for (const k of Object.keys(envWas)) { if (envWas[k] === undefined) delete process.env[k]; else process.env[k] = envWas[k]; }
  }
  const ENGINE = { parent: null, url: "file:///C:/lab/engine/etiuda.html" };
  const ipc = (ch, ...args) => { const e = { sender: { id: 1, once: noop }, senderFrame: ENGINE, returnValue: undefined };
    if (on[ch]) on[ch](e, ...args); return e.returnValue; };
  const ask = (ch, ...args) => invoke[ch]({ sender: { id: 1 }, senderFrame: ENGINE }, ...args);
  return { api, ctl, said, ipc, ask, on, invoke, UD, DOCS, deskFile: path.join(UD, "desk.json"), power, sent, win, switches, removed, regCalls, busCalls, busOpts, busFiles, appOn };
}
const MOD = n => pathToFileURL(path.join(ROOT, "src", "modules", n)).href;
/* Invented from nothing, as every fixture here is. The refused one names a shelf that is not
   there, which v2Problems refuses and the shell's format check cannot see. */
function goodCatalog() {
  return { format: 2, kind: "etiuda-catalog", id: "lamp-shop", rev: 1, name: "Lamp Shop", date: "2026-01-09",
    langs: [{ code: "en", label: "EN" }],
    tags: [{ id: "t-op", kind: "shelf", label: { en: "Openers" } }],
    cards: [{ id: "c-warm", shelf: "t-op", bodyShape: "plain", title: { en: "Warm opening" }, body: { en: "Good day." } }] };
}
function refusedCatalog() {
  const c = goodCatalog();
  c.name = "Lamp Shop, edited by hand";
  c.date = "2026-01-10";
  c.cards[0].shelf = "t-nowhere";
  return c;
}
const keysOn = f => { try { return JSON.parse(realFs.readFileSync(f, "utf8")).keys || {}; } catch { return null; } };

try {
  /* ---- 1. a file another program holds: Windows refuses a rename over it while it is open --- */
  {
    const S = loadShell();
    let renames = 0;
    S.ctl.renameSync = (real, a, b) => { renames++; return real(a, b); };
    const given = JSON.parse(S.ipc("etiuda:desk"));
    const ok = S.ipc("etiuda:desk-save", JSON.stringify(Object.assign({}, given, { eOfficeA: "1" })));
    check(ok === true && keysOn(S.deskFile).eOfficeA === "1" && renames === 1,
      "1a THE CONTROL: a desk save with nothing holding the file lands with one rename (" + renames + ")");

    let refusals = ["EPERM", "EBUSY"];
    renames = 0;
    S.ctl.renameSync = (real, a, b) => { renames++; if (refusals.length) throw busy(refusals.shift()); return real(a, b); };
    const ok2 = S.ipc("etiuda:desk-save", JSON.stringify(Object.assign({}, given, { eOfficeA: "1", eOfficeB: "2" })));
    check(ok2 === true && keysOn(S.deskFile).eOfficeB === "2" && renames === 3,
      "1b a rename refused as busy twice is asked again and the save lands: " + renames + " rename(s), answered " + ok2);

    renames = 0;
    S.ctl.renameSync = (real, a, b) => { renames++; throw busy("EACCES"); };
    const t0 = Date.now();
    const ok3 = S.ipc("etiuda:desk-save", JSON.stringify(Object.assign({}, given, { eOfficeC: "3" })));
    const waited = Date.now() - t0;
    const kept = keysOn(S.deskFile);
    check(ok3 === false && renames === (S.api.RENAME_RETRIES || 60) && waited < 5000 && kept && kept.eOfficeB === "2" && !("eOfficeC" in kept)
      && realFs.readdirSync(path.dirname(S.deskFile)).filter(n => n.endsWith(".tmp")).length === 0,
      "1c a file held past the shell's patience: " + renames + " asks in " + waited + " ms, answered " + ok3
      + ", the desk on the disk as it was, no temp file left");

    renames = 0;
    S.ctl.renameSync = (real, a, b) => { renames++; throw busy("ENOSPC"); };
    const ok4 = S.ipc("etiuda:desk-save", JSON.stringify(Object.assign({}, given, { eOfficeD: "4" })));
    check(ok4 === false && renames === 1,
      "1d a refusal that is not a busy file is not asked again: " + renames + " rename(s), answered " + ok4);

    let placeRenames = 0;
    S.ctl.renameSync = (real, a, b) => { placeRenames++; if (placeRenames === 1) throw busy("EPERM"); return real(a, b); };
    const win = { isDestroyed: () => false, isMinimized: () => false, isSnapped: () => false,
                  getNormalBounds: () => ({ x: 10, y: 20, width: 900, height: 700 }), getBounds: () => null };
    S.api.saveWindowPlace(win, false);
    let place = null;
    try { place = JSON.parse(realFs.readFileSync(S.api.windowFile(), "utf8")); } catch { /* checked below */ }
    check(!!place && place.width === 900 && placeRenames === 2,
      "1e the window's place is asked again the same way: " + placeRenames + " rename(s), width " + (place && place.width));
    /* Every other rename in the shell: the export's is the same writeReplacing, and the one left
       is rotateDesk's slot shift, whose failure is an empty slot by design. */
    /* main.js's own lines: a part's renames are its own (tests/shell-code.cjs). */
    const direct = shellMain(SRC).split("\n").filter(l => /\bfs\.renameSync\(/.test(l) && !/^\s*(\/\/|\*)/.test(l)).length;
    check(direct === 2,
      "1f fs.renameSync is called at two lines of shell/main.js, renamePatiently's and rotateDesk's: " + direct);

    // 1g: two writers to one target at once leave one whole file and no stray temporary
    const target1g = path.join(S.DOCS, "concurrent-note.ec");
    realFs.writeFileSync(target1g, "seed\n", "utf8");
    let writer2Ran = false;
    let writer1Tmp = "";
    S.ctl.writeFileSync = (real, file, data, ...rest) => {
      const res = real(file, data, ...rest);
      if (typeof file === "string" && file.endsWith(".tmp") && !writer2Ran) {
        writer1Tmp = file;
        writer2Ran = true;
        // Writer 2 writes to the same target concurrently while Writer 1 has written its temp file
        S.api.writeReplacing(target1g, "writer-2-content\n");
      }
      return res;
    };
    let w1Ok = true;
    try {
      S.api.writeReplacing(target1g, "writer-1-content\n");
    } catch {
      w1Ok = false;
    }
    S.ctl.writeFileSync = null;
    const finalContent1g = realFs.readFileSync(target1g, "utf8");
    const strayTmps1g = realFs.readdirSync(S.DOCS).filter(n => n.endsWith(".tmp"));
    const whole1g = finalContent1g === "writer-1-content\n" || finalContent1g === "writer-2-content\n";
    check(w1Ok && whole1g && strayTmps1g.length === 0 && writer2Ran && writer1Tmp !== "",
      "1g two writers to one target at once leave one whole file and no stray temporary: whole "
      + whole1g + " (" + finalContent1g.trim() + "), strays " + strayTmps1g.length + ", w1Ok " + w1Ok);

    // 1h: a target held open is replaced once released inside the window
    const target1h = path.join(S.DOCS, "held-inside.ec");
    realFs.writeFileSync(target1h, "original-inside\n", "utf8");
    let holdRetries1h = 0;
    S.ctl.renameSync = (real, a, b) => {
      if (b === target1h) {
        holdRetries1h++;
        if (holdRetries1h <= 5) throw busy("EBUSY");
      }
      return real(a, b);
    };
    S.api.writeReplacing(target1h, "replaced-inside\n");
    S.ctl.renameSync = null;
    const content1h = realFs.readFileSync(target1h, "utf8");
    const tmps1h = realFs.readdirSync(S.DOCS).filter(n => n.endsWith(".tmp"));
    check(content1h === "replaced-inside\n" && holdRetries1h === 6 && tmps1h.length === 0,
      "1h a target held open is replaced once released inside the window: " + holdRetries1h + " asks, content " + content1h.trim() + ", strays " + tmps1h.length);

    // 1i: a target held open past the window is refused cleanly with cause named, old bytes intact
    const target1i = path.join(S.DOCS, "held-past.ec");
    realFs.writeFileSync(target1i, "original-past\n", "utf8");
    let holdRetries1i = 0;
    let failedCode1i = "";
    S.ctl.renameSync = (real, a, b) => {
      if (b === target1i) {
        holdRetries1i++;
        throw busy("EBUSY");
      }
      return real(a, b);
    };
    try {
      S.api.writeReplacing(target1i, "replaced-past\n");
    } catch (e) {
      failedCode1i = e.code;
    }
    S.ctl.renameSync = null;
    const content1i = realFs.readFileSync(target1i, "utf8");
    const tmps1i = realFs.readdirSync(S.DOCS).filter(n => n.endsWith(".tmp"));
    check(failedCode1i === "EBUSY" && holdRetries1i === (S.api.RENAME_RETRIES || 60) && content1i === "original-past\n" && tmps1i.length === 0,
      "1i a target held open past the window is refused cleanly with cause named: code " + failedCode1i
      + ", " + holdRetries1i + " asks, old bytes intact: " + (content1i === "original-past\n") + ", strays " + tmps1i.length);

    // 1j: desk writes fsync the temporary file before the rename
    let fsyncedFds = 0;
    let renameHadFsync = false;
    S.ctl.fsyncSync = (real, fd) => { fsyncedFds++; return real(fd); };
    S.ctl.renameSync = (real, a, b) => {
      if (fsyncedFds > 0) renameHadFsync = true;
      return real(a, b);
    };
    const target1j = path.join(S.DOCS, "fsynced.ec");
    S.api.writeReplacing(target1j, "fsync-content\n");
    S.ctl.fsyncSync = null;
    S.ctl.renameSync = null;
    check(fsyncedFds >= 1 && renameHadFsync === true && realFs.readFileSync(target1j, "utf8") === "fsync-content\n",
      "1j desk writes fsync the temporary file before the rename: fsyncs " + fsyncedFds + ", fsync before rename " + renameHadFsync);

    // 1k: lifting plant:unique-temp causes concurrent writes to clash on .tmp (ENOENT)
    const mainPath = path.join(ROOT, "shell", "main.js");
    const beforeBytes = shellText(mainPath);
    const beforeSrc = beforeBytes.toString("utf8");
    {
      const lines = beforeSrc.split("\n");
      const at = lines.findIndex(l => l.indexOf("plant:unique-temp") >= 0);
      let turned = false;
      if (at >= 0) {
        lines[at] = '  return file + ".tmp"; /* plant:unique-temp lifted */';
        const Splant = loadShell({ src: lines.join("\n") });
        const targetP = path.join(Splant.DOCS, "plant-conc.ec");
        realFs.writeFileSync(targetP, "seed\n", "utf8");
        let ran = false, crashed = false;
        Splant.ctl.writeFileSync = (real, file, data, ...rest) => {
          const res = real(file, data, ...rest);
          if (typeof file === "string" && file.endsWith(".tmp") && !ran) {
            ran = true;
            try { Splant.api.writeReplacing(targetP, "p2\n"); } catch {}
          }
          return res;
        };
        try {
          Splant.api.writeReplacing(targetP, "p1\n");
        } catch (e) {
          crashed = (e.code === "ENOENT");
        }
        turned = crashed;
      }
      const same = (shellText(mainPath) === beforeBytes);
      check(turned && same, "1k lifting plant:unique-temp causes concurrent writes to clash on .tmp (ENOENT): turned "
        + turned + ", sha " + (same ? "restored" : "differs"));
    }

    // 1l: lifting plant:write-fsync skips fsync on temporary file before rename
    {
      const lines = beforeSrc.split("\n");
      const at = lines.findIndex(l => l.indexOf("plant:write-fsync") >= 0);
      let turned = false;
      if (at >= 0) {
        lines[at] = '      /* plant:write-fsync lifted */';
        const Splant = loadShell({ src: lines.join("\n") });
        let fsyncs = 0;
        Splant.ctl.fsyncSync = (real, fd) => { fsyncs++; return real(fd); };
        const targetP = path.join(Splant.DOCS, "plant-fsync.ec");
        Splant.api.writeReplacing(targetP, "data\n");
        turned = (fsyncs === 0);
      }
      const same = (shellText(mainPath) === beforeBytes);
      check(turned && same, "1l lifting plant:write-fsync skips fsync on temporary file before rename: turned "
        + turned + ", sha " + (same ? "restored" : "differs"));
    }

    // 1m: lifting plant:rename-retries limits renames to 10 and fails on 15 retries
    {
      const lines = beforeSrc.split("\n");
      const at = lines.findIndex(l => l.indexOf("plant:rename-retries") >= 0);
      let turned = false;
      if (at >= 0) {
        lines[at] = '      if (i >= 10 || RENAME_BUSY.indexOf(e.code) < 0) throw e; /* plant:rename-retries lifted */';
        const Splant = loadShell({ src: lines.join("\n") });
        let asks = 0;
        Splant.ctl.renameSync = (real, a, b) => {
          asks++;
          if (asks <= 15) throw busy("EBUSY");
          return real(a, b);
        };
        const targetP = path.join(Splant.DOCS, "plant-retries.ec");
        realFs.writeFileSync(targetP, "old\n", "utf8");
        let failed = false;
        try {
          Splant.api.writeReplacing(targetP, "new\n");
        } catch {
          failed = true;
        }
        turned = (failed && asks === 10);
      }
      const same = (shellText(mainPath) === beforeBytes);
      check(turned && same, "1m lifting plant:rename-retries limits renames to 10 and fails on 15 retries: turned "
        + turned + ", sha " + (same ? "restored" : "differs"));
    }

    // 1n: with a stub write that takes 2 s, the main process's event-loop lag stays under 50 ms and the file still lands whole
    {
      const S = loadShell();
      const target1n = path.join(S.DOCS, "stub-write-2s.ec");
      realFs.writeFileSync(target1n, "initial\n", "utf8");

      let maxLag = 0;
      let last = Date.now();
      let ticks = 0;
      const interval = setInterval(() => {
        ticks++;
        const now = Date.now();
        const lag = now - last - 10;
        if (lag > maxLag) maxLag = lag;
        last = now;
      }, 10);

      let hold = true;
      const tStart = Date.now();
      S.ctl.renameSync = (real, a, b) => {
        if (b === target1n && hold) {
          if (Date.now() - tStart < 2000) {
            throw busy("EBUSY");
          }
          hold = false;
        }
        return real(a, b);
      };
      if (!S.ctl.rename) {
        S.ctl.rename = async (real, a, b) => {
          if (b === target1n && hold) {
            if (Date.now() - tStart < 2000) {
              throw busy("EBUSY");
            }
            hold = false;
          }
          return real(a, b);
        };
      }

      const t0 = Date.now();
      await S.api.writeReplacingAsync(target1n, "stub-content-whole\n");
      const elapsed = Date.now() - t0;
      await new Promise(r => setTimeout(r, 25));
      clearInterval(interval);
      if (ticks < 10) maxLag = Math.max(maxLag, elapsed);

      const content1n = realFs.readFileSync(target1n, "utf8");
      const tmps1n = realFs.readdirSync(S.DOCS).filter(n => n.endsWith(".tmp"));
      const whole = content1n === "stub-content-whole\n" && tmps1n.length === 0;

      check(elapsed >= 1950 && under50(maxLag) && whole,
        "1n with a stub write that takes 2 s, the main process's event-loop lag stays under 50 ms" + (TIMED ? "" : " (the 50 ms limit judged in the release profile only)") + " and the file still lands whole: lag "
        + maxLag + " ms, elapsed " + elapsed + " ms, whole " + whole);
    }

    // 1o: a tabs file written through handleUpdateClose is whole on disk when the function returns
    {
      const S = loadShell();
      const tabsData = JSON.stringify({ v: 1, tabs: [{ id: "t-office-1", pax: "Customer A" }], activeTabId: "t-office-1" });
      S.ipc("etiuda:session", "set", "eSessionTabs", tabsData);
      const fakeWin = { isDestroyed: () => false, close: () => {} };
      const tf = S.api.tabsFile();
      const res = S.api.handleUpdateClose([fakeWin]);
      const existsOnReturn = realFs.existsSync(tf);
      const contentOnReturn = existsOnReturn ? realFs.readFileSync(tf) : null;
      check(res === true && existsOnReturn && contentOnReturn && contentOnReturn.length > 0,
        "1o a tabs file written through handleUpdateClose is whole on disk when the function returns: handled "
        + res + ", exists " + existsOnReturn + ", size " + (contentOnReturn ? contentOnReturn.length : 0));
    }

    // 1p: a refused write in saveDeskFile reaches its caller
    {
      const S = loadShell();
      const given = JSON.parse(S.ipc("etiuda:desk"));
      S.ctl.renameSync = (real, a, b) => {
        if (b === S.deskFile) throw busy("ENOSPC");
        return real(a, b);
      };
      if (!S.ctl.rename) {
        S.ctl.rename = async (real, a, b) => {
          if (b === S.deskFile) throw busy("ENOSPC");
          return real(a, b);
        };
      }
      const ok = S.ipc("etiuda:desk-save", JSON.stringify(Object.assign({}, given, { eOfficeRefused: "fail" })));
      S.ctl.renameSync = null;
      S.ctl.rename = null;
      check(ok === false,
        "1p a refused write in saveDeskFile reaches its caller: answered " + ok);
    }

    // 1q: an async write in flight at quit lands
    {
      const S = loadShell();
      const target1q = path.join(S.DOCS, "write-in-flight-at-quit.ec");
      realFs.writeFileSync(target1q, "initial-1q\n", "utf8");

      let writeStarted = false;
      let resumeWrite;
      const writeGate = new Promise(r => { resumeWrite = r; });

      S.ctl.writeFile = async (real, file, data, ...rest) => {
        const res = await real(file, data, ...rest);
        if (typeof file === "string" && file.includes("write-in-flight-at-quit")) {
          writeStarted = true;
          await writeGate;
        }
        return res;
      };

      const pWrite = (S.api.writeReplacingAsync || S.api.writeReplacing)(target1q, "quit-landed-1q\n");
      for (let i = 0; i < 50 && !writeStarted; i++) await new Promise(r => setTimeout(r, 10));

      const fakeEv = { defaultPrevented: false, preventDefault() { this.defaultPrevented = true; } };
      (S.appOn["before-quit"] || []).forEach(fn => fn(fakeEv));

      const intercepted = fakeEv.defaultPrevented;
      const landedBefore = realFs.readFileSync(target1q, "utf8");

      resumeWrite();
      await pWrite;

      const landedAfter = realFs.readFileSync(target1q, "utf8");
      check(intercepted === true && landedBefore === "initial-1q\n" && landedAfter === "quit-landed-1q\n",
        "1q an async write in flight at quit lands: intercepted " + intercepted + ", before '"
        + landedBefore.trim() + "', after '" + landedAfter.trim() + "'");
    }
  }

  /* ---- 2. a catalog the shell's check passes and the engine's refuses ------------------------
     The shell tests the format's pair; the engine runs v2Problems. A shelf naming nothing is one
     difference: the newer file below passes the first and fails the second. */
  {
    const S = loadShell();
    const folder = path.join(S.DOCS, "Etiuda", "catalogs");
    realFs.mkdirSync(folder, { recursive: true });
    const OLD = path.join(folder, "lamps-old.ec"), NEW = path.join(folder, "lamps-new.ec");
    realFs.writeFileSync(OLD, JSON.stringify(goodCatalog()), "utf8");
    realFs.writeFileSync(NEW, JSON.stringify(refusedCatalog()), "utf8");
    realFs.utimesSync(OLD, new Date(2026, 0, 1), new Date(2026, 0, 1));
    realFs.utimesSync(NEW, new Date(2026, 0, 2), new Date(2026, 0, 2));
    const nameOf = json => { try { return JSON.parse(json).name; } catch { return null; } };
    const first = S.ipc("etiuda:catalog");
    check(nameOf(first) === refusedCatalog().name,
      "2a THE CONTROL: the shell hands the newest file, which its own check passes: " + (nameOf(first) === refusedCatalog().name));
    const stranger = S.ipc("etiuda:catalog-refused", "lamps-old.ec");
    check(stranger === null && nameOf(S.api.readCatalog()) === refusedCatalog().name,
      "2b a refusal naming a file other than the one handed passes nothing over");
    const next = S.ipc("etiuda:catalog-refused", "lamps-new.ec");
    check(!!next && nameOf(next.json) === goodCatalog().name && next.file === "lamps-old.ec" && next.in === folder
      && next.builtIn === false && next.mtime === Math.round(realFs.statSync(OLD).mtimeMs),
      "2c the engine's refusal of it is answered with the older sound edition, and where it came from: "
      + (next ? next.file + ", in the catalog folder " + (next.in === folder) + ", dated " + (next.mtime > 0) : "null"));
    const rows = await S.ask("etiuda:catalog-files");
    const row = n => rows.filter(r => r.name === n)[0] || {};
    check(row("lamps-new.ec").cards === -1 && row("lamps-new.ec").macros === -1 && row("lamps-old.ec").cards === 1,
      "2d the Library's row for the refused file says it would not read (cards " + row("lamps-new.ec").cards
      + "), the sound one keeps its counts (" + row("lamps-old.ec").cards + ")");
    check(nameOf(S.api.readCatalog()) === goodCatalog().name,
      "2e a later read, the watch's, still passes the refused file over");
    realFs.utimesSync(NEW, new Date(2026, 0, 3), new Date(2026, 0, 3));
    check(nameOf(S.api.readCatalog()) === refusedCatalog().name,
      "2f saved again, it is read again: a fixed file is not held against its next edition");
  }

  /* ---- 2g, 2h (review 16, finding 8): a catalog file larger than any catalog this desk keeps is refused unread ----------
     A file of 33 MB beside a sound catalog: the walk, the listing and an asked read open the sound one and never read the large
     one's bytes. 2h: the size line lifted from a copy of the source reads it. */
  {
    const big = async src => {
      const S = loadShell(src ? { src } : undefined);
      const folder = path.join(S.DOCS, "Etiuda", "catalogs");
      realFs.mkdirSync(folder, { recursive: true });
      const GOOD = path.join(folder, "lamps.ec"), HUGE = path.join(folder, "huge.ec");
      realFs.writeFileSync(GOOD, JSON.stringify(goodCatalog()), "utf8");
      const fd = realFs.openSync(HUGE, "w");
      try { realFs.writeSync(fd, Buffer.alloc(33 * 1024 * 1024 + 512 * 1024, 0x20)); } finally { realFs.closeSync(fd); }
      realFs.utimesSync(HUGE, new Date(2026, 0, 5), new Date(2026, 0, 5));
      realFs.utimesSync(GOOD, new Date(2026, 0, 1), new Date(2026, 0, 1));
      let reads = 0;
      S.ctl.any = (n, file) => { if (n === "readFileSync" && String(file) === HUGE) reads++; };
      let name = null;
      try { name = JSON.parse(S.api.readCatalog() || "null").name; } catch { name = null; }
      await S.ask("etiuda:catalog-files");
      const asked = await S.ask("etiuda:catalog-read", "huge.ec", null, true);
      S.ctl.any = null;
      try { realFs.unlinkSync(HUGE); } catch { /* the lab goes at the end */ }
      return { name, reads, askedText: asked ? String(asked.text || "").length : -1 };
    };
    const r = await big();
    check(r.name === goodCatalog().name && r.reads === 0 && r.askedText === 0,
      "2g a catalog file of 33 MB beside a sound one is never read by the walk, the listing or an asked read, and the sound one is handed: "
      + JSON.stringify(r));
    if (PLANTS_OFF) skip("2h lifting plant:catalog-file-max reads the large file");
    else {
      const lines = SRC.split("\n"), at = lines.findIndex(l => l.indexOf("plant:catalog-file-max") >= 0);
      let p = null;
      if (at >= 0) { lines.splice(at, 1); p = await big(lines.join("\n")); }
      check(!!p && p.reads > 0, "2h lifting plant:catalog-file-max reads the large file (FAIL 2g): " + JSON.stringify(p));
    }
  }

  /* ---- 3. the engine's half: src/modules/catalog.js and host.js over a stub host ------------ */
  {
    const calls = [];
    globalThis.window = {
      E_CATALOG: refusedCatalog(),
      E_HOST: { catalogFile: "lamps-new.ec", catalogIn: "C:/lab/Etiuda", catalogMtime: 2, catalogBuiltIn: false, openedWith: true,
                catalogRefused: n => { calls.push(n); return { json: JSON.stringify(goodCatalog()), file: "lamps-old.ec",
                                                               in: "C:/lab/Etiuda", builtIn: false, mtime: 1 }; } },
    };
    const C = await import(MOD("catalog.js"));
    const H = await import(MOD("host.js"));
    const got = C.eCatalog();
    check(!!got && got.version === goodCatalog().date && calls.join() === "lamps-new.ec"
      && C.eCatalogRefusedNames().join() === "lamps-new.ec",
      "3a a handed catalog the engine refuses is named to the host once, and the next one it hands is the catalog read: "
      + (got ? "edition " + got.version : "null") + ", host told " + calls.length + " time(s)");
    check(H.eCatalogFile() === "lamps-old.ec" && H.eCatalogMtime() === 1 && H.eCatalogIn() === "C:/lab/Etiuda"
      && H.eOpenedWith() === false,
      "3b and the host's facts follow the file handed in its place: " + H.eCatalogFile() + ", dated " + H.eCatalogMtime()
      + ", opened-with " + H.eOpenedWith());

    globalThis.window = { E_CATALOG: refusedCatalog(), E_HOST: { catalogFile: "lamps-new.ec" } };
    const C2 = await import(MOD("catalog.js") + "?no-refusal-channel");
    check(C2.eCatalog() === null && C2.eCatalogRefusedNames().join() === "lamps-new.ec",
      "3c a host with no refusal channel still has the refusal recorded, for the boot to say");
    globalThis.window = { E_CATALOG: goodCatalog(), E_HOST: { catalogFile: "lamps-old.ec",
      catalogRefused: n => { calls.push("again " + n); return null; } } };
    const C3 = await import(MOD("catalog.js") + "?sound");
    check(!!C3.eCatalog() && C3.eCatalogRefusedNames().length === 0 && calls.length === 1,
      "3d THE CONTROL: a sound catalog is read as it stands, and the host is told nothing");
  }

  /* ---- 4. a catalog folder that does not answer: a share off the VPN, or across a sleep -------
     The shell boots as far as its window. The share is a real folder; "down" is planted by making
     the asynchronous stat never settle and every synchronous call into the folder throw, counted,
     where on a desk each would have waited out the network's timeout. */
  {
    /* A real stat settles on the thread pool, so the wait is time as well as turns of the loop. */
    const settle = async () => {
      for (let i = 0; i < 4; i++) await new Promise(r => setImmediate(r));
      await new Promise(r => setTimeout(r, 40));
      for (let i = 0; i < 4; i++) await new Promise(r => setImmediate(r));
    };
    let shares = 0;
    const boot = (down) => {
      const share = path.join(LAB, "share" + (++shares));
      realFs.mkdirSync(share, { recursive: true });
      realFs.writeFileSync(path.join(share, "lamps.ec"), JSON.stringify(goodCatalog()), "utf8");
      const clock = fakeClock();
      const S = loadShell({ ready: true, clock: clock, desk: { eCatalogFolder: share } });
      const st = { down: down, touched: [], watchers: [], hung: [] };
      const inShare = p => typeof p === "string" && path.resolve(p).toLowerCase().indexOf(share.toLowerCase()) === 0;
      S.ctl.any = (n, p) => {
        if (n === "existsSync" || !(st.down && inShare(p))) return;
        st.touched.push(n);
        throw Object.assign(new Error("the share did not answer"), { code: "ETIMEDOUT" });
      };
      // existsSync answers rather than throws, as it does on a desk once the timeout has passed.
      S.ctl.existsSync = (real, p) => ((st.down && inShare(p)) ? (st.touched.push("existsSync"), false) : real(p));
      /* A stat into the share waits until the share's state changes, and then fails as the
         network's own timeout would. */
      S.ctl.pstat = (p, ...rest) => (st.down && inShare(p)
        ? new Promise((res, rej) => st.hung.push(() => rej(Object.assign(new Error("timed out"), { code: "ETIMEDOUT" }))))
        : realFs.promises.stat(p, ...rest));
      st.back = () => { st.down = false; st.hung.splice(0).forEach(f => f()); };
      S.ctl.watch = (real, dir) => { const w = new EventEmitter(); w.close = () => {}; w.dir = dir; st.watchers.push(w); return w; };
      return { S, st, clock, share, onShare: () => st.watchers.filter(w => w.dir === share) };
    };
    const named = json => { try { return JSON.parse(json).name; } catch { return null; } };

    const up = boot(false);
    await settle();
    check(up.onShare().length === 1 && named(up.S.ipc("etiuda:catalog")) === goodCatalog().name,
      "4a THE CONTROL: a folder that answers boots the window, is watched, and its catalog is handed");

    const d = boot(true);
    await settle();
    // The window's first act is to watch its folders, so a watch on any of them is the window.
    const beforeLimit = d.st.watchers.length > 0;
    const fired = d.clock.fire(3000);
    await settle();
    const handed = d.S.ipc("etiuda:catalog");
    const host = d.S.ipc("etiuda:host");
    const rows = await d.S.ask("etiuda:catalog-files");
    const read = await d.S.ask("etiuda:catalog-read", "lamps.ec");
    check(!beforeLimit && fired === 1 && d.st.watchers.length > 0,
      "4b a folder that does not answer holds the window for the ask's limit and no longer: window before the limit "
      + beforeLimit + ", after it " + (d.st.watchers.length > 0));
    check(d.st.touched.length === 0 && handed === null && !!host && rows.length === 0 && read && read.text === ""
      && d.onShare().length === 0,
      "4c and while it does not answer, nothing touches it synchronously: " + d.st.touched.length + " call(s)"
      + (d.st.touched.length ? " (" + d.st.touched.slice(0, 4).join(", ") + ")" : "")
      + ", the boot's catalog, host answer, Library listing and Load all answered empty");
    const beforeListing = d.st.touched.length;
    (d.S.api.sendListing || (() => {}))(d.S.win, true);
    check(d.st.touched.length === beforeListing && d.S.sent.filter(a => a[0] === "etiuda:catalog-listing").length === 0,
      "80g and nothing is sent, and nothing touched, while the folder does not answer: the listing is read where the folder answers, as the Library's is ("
      + (d.st.touched.length - beforeListing) + " call(s), " + d.S.sent.filter(a => a[0] === "etiuda:catalog-listing").length + " send(s))");
    const atDoors = d.st.touched.length;
    const ring = await d.S.ask("etiuda:catalog-ring");
    const door = await d.S.ask("etiuda:open-catalog-folder");
    check(d.st.touched.length === atDoors && ring === "" && !!door && door.ok === false && door.why === "not-answering",
      "4j nor do the ring's door and the folder's: " + (d.st.touched.length - atDoors) + " call(s)"
      + (d.st.touched.length > atDoors ? " (" + d.st.touched.slice(atDoors).join(", ") + ")" : "")
      + ", ring " + JSON.stringify(ring) + ", folder opened " + JSON.stringify(door));
    const warned = d.S.said.filter(l => /catalog folder .* did not answer/.test(l)).length;
    check(warned === 1 && d.clock.due(30000).length === 1,
      "4d it is said once in the log, and asked again on a timer: " + warned + " line(s), "
      + d.clock.due(30000).length + " retry pending");

    d.st.back();
    await settle();
    realFs.writeFileSync(path.join(d.share, "etiuda-request.ereq"), JSON.stringify({
      format: 1, kind: "etiuda-request", id: "req-office", issued: "2026-09-01",
      from: "2026-09-01", to: "2026-09-27", expires: "2099-01-01"
    }), "utf8");
    d.clock.fire(30000);
    await settle();
    const offered = d.S.sent.filter(a => a[0] === "etiuda:catalog-file").map(a => named(a[1]));
    const asked = d.S.sent.filter(a => a[0] === "etiuda:stats-ask");
    let oldStats = 0;
    try { oldStats = realFs.readdirSync(path.join(d.share, "stats")).filter(n => /\.estat$/.test(n)).length; } catch { oldStats = 0; }
    check(d.onShare().length === 1 && offered.join() === goodCatalog().name && asked.length === 0 && oldStats === 0,
      "4e when it answers again it is watched and what it holds is offered, and a request file asks for nothing and writes no statistics file: watch "
      + d.onShare().length + ", offered " + offered.length + ", asked " + asked.length + ", stats " + oldStats);

    /* The old request and the old stats/ path are gone. A write with no span, an unsigned span, and a
       request left on the share each write nothing. The sealed answer is proved in tests/stats-live.mjs. */
    const countEstat = (share) => {
      const walk = (dir) => {
        let names = [];
        try { names = realFs.readdirSync(dir, { withFileTypes: true }); } catch { return []; }
        return names.reduce((out, ent) => out.concat(ent.isDirectory() ? walk(path.join(dir, ent.name)) : [path.join(dir, ent.name)]), []);
      };
      return walk(share).filter(f => /\.estat$/.test(f));
    };
    const quietDesk = async () => {
      const a = boot(true);
      await settle();
      a.clock.fire(3000);
      await settle();
      a.st.back();
      await settle();
      a.clock.fire(30000);
      await settle();
      return a;
    };
    const withPair = await quietDesk();
    const pairRes = await withPair.S.ask("etiuda:stats-write", JSON.stringify({
      engine: "2.0.0", cards: [{ id: "c-a", n: 2, at: "2026-09-02" }], intents: [], misses: 0, langs: { en: 2 },
      pairs: [{ from: "c-a", to: "c-m", n: 3, name: "smuggled" }]
    }));
    check(!(pairRes && pairRes.ok) && countEstat(withPair.share).length === 0,
      "4v a statistics write with no span and no team key writes nothing, in stats/ or under desks/: ok "
      + !!(pairRes && pairRes.ok) + ", files " + countEstat(withPair.share).length);
    const unsigned = await quietDesk();
    const beforeAsk = unsigned.S.sent.filter(x => x[0] === "etiuda:stats-ask").length;
    realFs.writeFileSync(path.join(unsigned.share, "stats-span.json"),
      "{\"format\":1,\"kind\":\"etiuda-stats-span\",\"span\":\"rolling-30\"}", "utf8");
    unsigned.S.api.catalogChanged(unsigned.S.win);
    const askedNow = unsigned.S.sent.filter(x => x[0] === "etiuda:stats-ask").length - beforeAsk;
    check(askedNow === 0 && countEstat(unsigned.share).length === 0,
      "4w an unsigned span file writes nothing and asks for nothing: asked " + askedNow + ", files " + countEstat(unsigned.share).length);
    const oldReq = await quietDesk();
    realFs.writeFileSync(path.join(oldReq.share, "etiuda-request.ereq"), JSON.stringify({
      format: 1, kind: "etiuda-request", id: "req-pairs", from: "2026-09-01", to: "2026-09-27"
    }), "utf8");
    oldReq.S.api.catalogChanged(oldReq.S.win);
    const oldRes = await oldReq.S.ask("etiuda:stats-write", JSON.stringify({
      engine: "2.0.0", cards: [], intents: [], misses: 0, langs: {}
    }));
    const oldAsked = oldReq.S.sent.filter(x => x[0] === "etiuda:stats-ask").length;
    check(!(oldRes && oldRes.ok) && oldAsked === 0 && countEstat(oldReq.share).length === 0,
      "4x the old request path still writes nothing and asks for nothing: ok " + !!(oldRes && oldRes.ok)
      + ", asked " + oldAsked + ", files " + countEstat(oldReq.share).length);

    const armed = d.onShare().length;
    const first = d.onShare()[0];
    if (first) first.emit("error", Object.assign(new Error("the network name is no longer available"), { code: "EPERM" }));
    const soon = d.clock.fire(1000);
    await settle();
    check(soon === 1 && d.onShare().length === armed + 1,
      "4f a watch that stops is armed again: " + soon + " retry fired, " + (d.onShare().length - armed) + " new watch");

    const beforeResume = d.onShare().length;
    if (typeof d.S.power.resume === "function") d.S.power.resume();
    await settle();
    check(d.onShare().length === beforeResume + 1,
      "4g a resume from sleep arms the watch again at once: " + (d.onShare().length - beforeResume) + " new watch");

    d.S.ctl.watch = () => { throw Object.assign(new Error("access is denied"), { code: "EPERM" }); };
    if (typeof d.S.power.resume === "function") d.S.power.resume();
    await settle();
    d.clock.fire(30000);
    await settle();
    const noWatch = d.S.said.filter(l => l.indexOf("no watch on " + d.share) > -1).length;
    check(noWatch === 1 && d.clock.due(30000).length === 1,
      "4h a folder that answers but refuses a watch is asked again on the timer, said once: "
      + noWatch + " line(s), " + d.clock.due(30000).length + " retry pending");

    d.S.ctl.watch = (real, dir) => { const w = new EventEmitter(); w.close = () => {}; w.dir = dir; d.st.watchers.push(w); return w; };
    d.st.down = true;
    const touchedBefore = d.st.touched.length;
    if (typeof d.S.power.resume === "function") d.S.power.resume();
    const rowsAtWake = await d.S.ask("etiuda:catalog-files");
    d.clock.fire(3000);
    await settle();
    const rowsAfter = await d.S.ask("etiuda:catalog-files");
    const downLines = d.S.said.filter(l => /catalog folder .* did not answer/.test(l)).length;
    check(d.st.touched.length === touchedBefore && rowsAtWake.length === 0 && rowsAfter.length === 0
      && d.clock.due(30000).length === 1 && downLines === 2,
      "4i a resume with the share gone reads nothing from it, waking or after the ask's limit, says so and asks again: "
      + (d.st.touched.length - touchedBefore) + " call(s), " + downLines + " line(s) in all, "
      + d.clock.due(30000).length + " retry pending");

    /* A share that has just timed out fails every call at once for a while, then waits out the
       timeout again: the first ask is failed as that timeout, and the retry lands in the window. */
    const r = boot(true);
    await settle();
    r.clock.fire(3000);
    await settle();
    r.S.ctl.pstat = (p, ...rest) => (r.st.down && typeof p === "string" && p.toLowerCase().indexOf(r.share.toLowerCase()) === 0
      ? Promise.reject(Object.assign(new Error("unknown error"), { code: "UNKNOWN" })) : realFs.promises.stat(p, ...rest));
    r.st.hung.splice(0).forEach(f => f());
    await settle();
    r.clock.fire(30000);
    await settle();
    const back = r.S.said.filter(l => /answers again/.test(l)).length;
    check(r.st.touched.length === 0 && back === 0 && r.clock.due(30000).length === 1,
      "4p a share still down whose next ask fails at once is not read as answering: " + r.st.touched.length
      + " sync call(s)" + (r.st.touched.length ? " (" + r.st.touched.slice(0, 5).join(", ") + ")" : "") + ", "
      + back + " 'answers again' line(s), " + r.clock.due(30000).length + " retry pending");

    /* A folder that is not there, on a disk that answers, has answered: a first run's own folder. */
    const firstClock = fakeClock();
    const fresh = loadShell({ ready: true, clock: firstClock });
    fresh.ctl.watch = (real, dir) => { const w = new EventEmitter(); w.close = () => {}; w.dir = dir; return w; };
    const own = path.join(fresh.DOCS, "Etiuda", "catalogs");
    const ownBefore = realFs.existsSync(own);
    await settle();
    const ownDown = fresh.said.filter(l => /catalog folder .* did not answer/.test(l)).length;
    check(!ownBefore && realFs.existsSync(own) && ownDown === 0 && firstClock.due(30000).length === 0,
      "4q a folder that is not there on a disk that answers is an answer, so a first run makes its own folder: made "
      + realFs.existsSync(own) + ", " + ownDown + " 'did not answer' line(s)");

    /* Not there, and nor is the place it sits in: the whole server is down, whatever the code says. */
    const gone = boot(true);
    const above = path.dirname(gone.share).toLowerCase();
    gone.S.ctl.pstat = (p, ...rest) => {
      const at = typeof p === "string" ? path.resolve(p).toLowerCase() : "";
      return (gone.st.down && (at.indexOf(gone.share.toLowerCase()) === 0 || at === above))
        ? Promise.reject(Object.assign(new Error("no such file or directory"), { code: "ENOENT" }))
        : realFs.promises.stat(p, ...rest);
    };
    await settle();
    const goneDown = gone.S.said.filter(l => /catalog folder .* did not answer/.test(l)).length;
    check(gone.st.touched.length === 0 && goneDown === 1 && gone.clock.due(30000).length === 1,
      "4r a folder that is not there where its parent does not answer either is not an answer: " + gone.st.touched.length
      + " sync call(s)" + (gone.st.touched.length ? " (" + gone.st.touched.slice(0, 5).join(", ") + ")" : "") + ", "
      + goneDown + " 'did not answer' line(s), " + gone.clock.due(30000).length + " retry pending");

    /* The folder the shell takes for its app root is the lab's copy, and the checkout's own root is
       never listed, so no file a checkout happens to hold there can change a leg above. */
    const listed = [];
    const K = loadShell({ ready: true, clock: fakeClock() });
    K.ctl.readdirSync = (real, p, ...rest) => (listed.push(path.resolve(String(p)).toLowerCase()), real(p, ...rest));
    K.ctl.watch = () => { const w = new EventEmitter(); w.close = () => {}; return w; };
    await settle();
    K.ipc("etiuda:catalog");
    check(listed.includes(path.resolve(APP).toLowerCase()) && !listed.includes(path.resolve(ROOT).toLowerCase()),
      "4s the app root the shell lists is the lab's own, and the checkout's root is never listed: app root listed "
      + listed.includes(path.resolve(APP).toLowerCase()) + ", checkout root listed " + listed.includes(path.resolve(ROOT).toLowerCase()));
  }

  /* ---- 5. the samples a first run gives, and which copy of a name is read ----------------------
     A first run copies every catalog the shell ships into the default Documents/Etiuda/catalogs, once per
     desk; a file of the same name there is the one read and listed, whatever its bytes. Booted as far
     as the window over a Documents folder of the lab's own. */
  {
    const settle = async () => {
      for (let i = 0; i < 4; i++) await new Promise(r => setImmediate(r));
      await new Promise(r => setTimeout(r, 40));
      for (let i = 0; i < 4; i++) await new Promise(r => setImmediate(r));
    };
    const SHIPPED = realFs.readdirSync(path.join(ROOT, "shell")).filter(n => /\.ec$/i.test(n)).sort();
    const shippedBytes = n => realFs.readFileSync(path.join(ROOT, "shell", n));
    const start = async (desk, before) => {
      const S = loadShell({ ready: true, clock: fakeClock(), desk: desk });
      S.ctl.watch = () => { const w = new EventEmitter(); w.close = () => {}; return w; };
      const own = path.join(S.DOCS, "Etiuda", "catalogs");
      if (before) { realFs.mkdirSync(own, { recursive: true }); before(own); }
      await settle();
      let keys = {};
      try { keys = JSON.parse(realFs.readFileSync(S.deskFile, "utf8")).keys || {}; } catch { /* no desk written */ }
      const files = realFs.existsSync(own) ? realFs.readdirSync(own).sort() : ["<no folder>"];
      return { S, own, keys, files };
    };

    const first = await start();
    const same = first.files.join(",") === SHIPPED.join(",")
      && SHIPPED.every(n => realFs.readFileSync(path.join(first.own, n)).equals(shippedBytes(n)));
    check(SHIPPED.length > 0 && same && first.keys["e~sampled"] === "1",
      "5a a first run puts a copy of every catalog the shell ships into Documents/Etiuda/catalogs, byte for byte, and writes"
      + " the desk, so the next run is not a first one: " + JSON.stringify({ shipped: SHIPPED, folder: first.files, given: first.keys["e~sampled"] }));

    const later = await start({ eTheme: "dark" });
    check(later.files.length === 0,
      "5b a desk that already has a file gives nothing, so an update gives no sample and a copy the person deleted stays deleted: "
      + JSON.stringify(later.files));

    const edited = Buffer.concat([shippedBytes(SHIPPED[0]), Buffer.from(" ")]);
    const theirs = await start(undefined, own => realFs.writeFileSync(path.join(own, SHIPPED[0]), edited));
    const read = await theirs.S.ask("etiuda:catalog-read", SHIPPED[0]);
    check(realFs.readFileSync(path.join(theirs.own, SHIPPED[0])).equals(edited) && theirs.keys["e~sampled"] === "1"
          && !!read && read.text === edited.toString("utf8"),
      "5c a file already there under a shipped name is left as it is, and it is the copy read: kept "
      + realFs.readFileSync(path.join(theirs.own, SHIPPED[0])).equals(edited) + ", read "
      + (!!read && read.text === edited.toString("utf8")));

    const rows = (await first.S.ask("etiuda:catalog-files")).filter(f => f.name === SHIPPED[0]);
    const plain = r => r.builtIn === false && !("replaces" in r);
    check(rows.length === 1 && plain(rows[0]) && rows[0].sample === true,
      "5d the copy a first run gave is the one the Library lists, once, as a plain row: byte for byte the shipped copy,"
      + " it is not the shipped one, the listing names no copy it stands in for, and it is still known as the sample: "
      + JSON.stringify(rows.map(r => ({ builtIn: r.builtIn, replaces: r.replaces, sample: r.sample }))));
    const theirRows = (await theirs.S.ask("etiuda:catalog-files")).filter(f => f.name === SHIPPED[0]);
    check(theirRows.length === 1 && plain(theirRows[0]) && theirRows[0].sample === false,
      "5f and a file of that name which differs from the shipped copy by one byte is listed once as a plain row too,"
      + " no longer the sample and naming no copy it stands in for: "
      + JSON.stringify(theirRows.map(r => ({ builtIn: r.builtIn, replaces: r.replaces, sample: r.sample }))));

    const crypto = nodeRequire("node:crypto");
    const editions = first.S.api.SAMPLE_EDITIONS || [];
    const known = SHIPPED.every(n => { const b = shippedBytes(n), h = crypto.createHash("sha256").update(b).digest("hex");
      return editions.some(x => x[0] === b.length && x[1] === h); });
    check(known, "5e every catalog the shell ships is an edition SAMPLE_EDITIONS names, so a copy of it keeps its place"
      + " at the foot of the list once the sample moves on: " + editions.length + " edition(s) listed");
  }
  /* ---- 6. Chromium's proxy is chosen from Windows' own setting, before the app is ready ------
     The keys are planted (see REG_TOOL), never read from this machine. 6a to 6h are what a start does
     with each answer, 6d, 6i and 6S the controls that show those can fail, 6j and 6k the reader alone,
     which is shell/win-proxy.cjs (6m), 6n the package carrying the files the shell requires, and 6s to
     6u a server named only on the machine and automatic detection. */
  {
    const LINE = "for (const s of windowsProxySwitches()) app.commandLine.appendSwitch(...s);";
    const asked = S => S.switches.map(a => a.join("="));
    /* Every leg to 6k asks the Windows arm, so the shell is loaded as Windows on any machine. */
    const platformWas = Object.getOwnPropertyDescriptor(process, "platform");
    try {
      Object.defineProperty(process, "platform", { value: "linux" });
      const asLinux = loadShell();
      Object.defineProperty(process, "platform", { value: "darwin" });
      const asMac = loadShell();
      Object.defineProperty(process, "platform", { value: "win32" });
      const asWin = loadShell();
      check(JSON.stringify(asked(asLinux)) === "[]" && asLinux.regCalls.length === 0
        && JSON.stringify(asked(asMac)) === "[]" && asMac.regCalls.length === 0
        && JSON.stringify(asked(asWin)) === '["no-proxy-server"]',
        "6l off Windows the shell starts no program and follows system proxy (linux=" + JSON.stringify(asked(asLinux))
        + ", darwin=" + JSON.stringify(asked(asMac)) + ", win32=" + JSON.stringify(asked(asWin))
        + ", " + (asLinux.regCalls.length + asMac.regCalls.length) + " program(s))");
      const S = loadShell();
      const PROXY_ASKS = [["query", POLICY_KEY], ["query", REG_KEY], ["query", CONN_KEY]];
      check(JSON.stringify(asked(S)) === '["no-proxy-server"]',
        "6a with the proxy switched off and automatic detection unset, the shell asks Chromium for --no-proxy-server,"
        + " so an idle desk does no proxy discovery and no IPv6 probe: " + JSON.stringify(asked(S)));
      check(S.regCalls.length === PROXY_ASKS.length && S.regCalls.every((c, i) => c[0] === REG_TOOL
        && JSON.stringify(c[1]) === JSON.stringify(PROXY_ASKS[i])
        && !!c[2] && c[2].windowsHide === true && c[2].timeout === 5000),
        "6b the one program it starts for that is Windows' reg tool at its fixed system path, asking for machine"
        + " policy, the user's Internet Settings and its Connections key, each once, hidden and given 5000 ms"
        + " to answer, since the start waits on it: " + JSON.stringify(S.regCalls));
      check(SRC.split(LINE).length === 2, "6c the shell holds its proxy line exactly once, so the control copy can cut it");
      const stripped = SRC.split(LINE).join("");
      const bare = loadShell({ src: stripped });
      check(stripped !== SRC && bare.switches.length === 0,
        "6d THE CONTROL: the same shell with that one line removed asks for no switch, so 6a can fail: "
        + JSON.stringify(bare.switches));
      /* The user's key alone names it; the machine policy key answers as it does on a desk with no policy. */
      const userOnly = dump => args => (String(args && args[1] || "") === POLICY_KEY ? regDump([], POLICY_KEY) : dump);
      const server = loadShell({ reg: userOnly(regDump([["ProxyEnable", "REG_DWORD", "0x1"], ["ProxyServer", "REG_SZ", "proxy.example.test:3128"],
        ["ProxyOverride", "REG_SZ", "<local>;*.corp.example.test"]])) });
      check(JSON.stringify(asked(server)) === '["proxy-server=proxy.example.test:3128","proxy-bypass-list=<local>;*.corp.example.test"]',
        "6e a configured proxy server is followed with Windows' own exceptions as its bypass list, and the no-proxy switch is not asked: "
        + JSON.stringify(asked(server)));
      const script = loadShell({ reg: userOnly(regDump([["ProxyEnable", "REG_DWORD", "0x0"], ["AutoConfigURL", "REG_SZ", "http://wpad.example.test/proxy.pac"]])) });
      check(JSON.stringify(asked(script)) === '["proxy-pac-url=http://wpad.example.test/proxy.pac"]',
        "6f a configured setup-script address is followed: " + JSON.stringify(asked(script)));
      const stale = loadShell({ reg: regDump([["ProxyEnable", "REG_DWORD", "0x0"], ["ProxyServer", "REG_SZ", "proxy.example.test:3128"]]) });
      check(JSON.stringify(asked(stale)) === '["no-proxy-server"]',
        "6g a server left in the key while Windows has the proxy switched off is not followed: " + JSON.stringify(asked(stale)));
      const failing = loadShell({ reg: new Error("reg.exe did not answer") });
      check(JSON.stringify(asked(failing)) === "[]",
        "6h a reg tool that fails leaves Chromium's resolver: " + JSON.stringify(asked(failing)));
      const stub = loadShell({ src: SRC.split(LINE).join('app.commandLine.appendSwitch("no-proxy-server");'),
        reg: regDump([["ProxyEnable", "REG_DWORD", "0x1"], ["ProxyServer", "REG_SZ", "proxy.example.test:3128"]]) });
      check(SRC.split(LINE).length === 2 && JSON.stringify(asked(stub)) !== '["proxy-server=proxy.example.test:3128"]'
        && JSON.stringify(asked(stub)) === '["no-proxy-server"]',
        "6i THE CONTROL: a shell that ignores the reader and always asks for no proxy, handed the planted server, does not"
        + " give the server, so 6e goes red on it: " + JSON.stringify(asked(stub)));
      let P = null;
      try { P = nodeRequire(path.join(ROOT, "shell", "win-proxy.cjs")); } catch (e) { P = null; }
      const rd = P && P.proxySwitchesFrom;
      const out = x => (rd ? JSON.stringify(rd(x)) : "no shell/win-proxy.cjs");
      const NONE = '[["no-proxy-server"]]';
      check(out(regDump([["ProxyEnable", "REG_DWORD", "0x1"], ["ProxyServer", "REG_SZ", ""], ["Next", "REG_SZ", "other.example.test:1"]])) === NONE
        && out(regDump([["ProxyEnable", "REG_DWORD", "0x1"], ["AutoConfigURL", "REG_SZ", ""], ["ProxyServer", "REG_SZ", ""]])) === NONE,
        "6j the reader on its own: a switched-on proxy with no address, whether the value is empty or missing, is none");
      check(out(regDump([["ProxyEnable", "REG_DWORD", "0x1"], ["ProxyServer", "REG_SZ", "http=a.example.test:1;https=b.example.test:2"],
          ["AutoConfigURL", "REG_EXPAND_SZ", "https://pac.example.test/a.pac"]])) === '[["proxy-pac-url","https://pac.example.test/a.pac"]]'
        && out(regDump([["ProxyEnable", "REG_DWORD", "0x1"], ["ProxyServer", "REG_SZ", "http=a.example.test:1;https=b.example.test:2"]]))
          === '[["proxy-server","http=a.example.test:1;https=b.example.test:2"]]'
        && out(regDump([["AutoConfigURL", "REG_SZ", "ftp://pac.example.test/a.pac"]])) === NONE
        && out(regDump([["AutoConfigURL", "REG_SZ", "not an address"]])) === NONE
        && out("") === NONE && out(undefined) === NONE,
        "6k the reader on its own: a script outranks a server, a per-scheme server list passes whole, an address that is not http, https"
        + " or file is none, and no text at all is none");
      /* The shell's code but win-proxy.cjs, the reader's own file (tests/shell-code.cjs). */
      const ownReader = /function (?:proxySwitchesFrom|windowsProxySwitches)\(/.test(shellJoin(shellFiles(SRC).filter(([n]) => n !== "win-proxy.cjs")));
      check(!!rd && typeof P.windowsProxySwitches === "function" && typeof P.windowsProxyChange === "function" && !ownReader
        && SRC.split('const { windowsProxySwitches, windowsProxyChange, regOpts } = require(path.join(__dirname, "win-proxy.cjs"));').length === 2,
        "6m the shell holds no reader of its own and takes windowsProxySwitches from shell/win-proxy.cjs beside it, the file 6j and 6k"
        + " read alone: " + (rd ? "found" : "NOT FOUND") + (ownReader ? ", and a reader of its own" : ""));
      const builder = nodeRequire(path.join(ROOT, "electron-builder.js"));
      const beside = [...SRC.matchAll(/require\(path\.join\(__dirname, "([^"]+)"\)\)/g)].map(m => "shell/" + m[1]);
      const notPacked = beside.filter(f => (builder.files || []).indexOf(f) < 0);
      check(beside.length === 9 && notPacked.length === 0,
        "6n every file the shell requires from beside itself is in electron-builder.js's files, or the installed desk would not"
        + " start: " + JSON.stringify(beside) + (notPacked.length ? ", NOT PACKED " + JSON.stringify(notPacked) : ""));
      /* Windows proxy keys in real shape, planted per query. A key absent from the map fails as reg.exe does for a missing key. */
      const USER_KEY = REG_KEY;
      const USER_CONN_KEY = CONN_KEY;
      const regKeys = (map) => (args) => {
        const key = String(args && args[1] || "");
        if (!Object.prototype.hasOwnProperty.call(map, key)) {
          const e = new Error("the planted key is not there");
          e.status = 1;
          return e;
        }
        return map[key];
      };
      const serverOn = (key, host) => regDump([["ProxyEnable", "REG_DWORD", "0x1"], ["ProxyServer", "REG_SZ", host]], key);
      const perMachine = loadShell({ reg: regKeys({
        [POLICY_KEY]: regDump([["ProxySettingsPerUser", "REG_DWORD", "0x0"]], POLICY_KEY),
        [MACHINE_KEY]: serverOn(MACHINE_KEY, "proxy.example.test:3128"),
        [MACHINE_CONN_KEY]: connDump(0x03, MACHINE_CONN_KEY),
      }) });
      const staleMachine = loadShell({ reg: regKeys({
        [USER_KEY]: regDump([["ProxyEnable", "REG_DWORD", "0x0"]], USER_KEY),
        [USER_CONN_KEY]: connDump(0x01, USER_CONN_KEY),
        [MACHINE_KEY]: serverOn(MACHINE_KEY, "stale.example.test:9"),
        [MACHINE_CONN_KEY]: connDump(0x03, MACHINE_CONN_KEY),
      }) });
      check(JSON.stringify(asked(perMachine)) === '["proxy-server=proxy.example.test:3128"]'
        && JSON.stringify(asked(staleMachine)) === '["no-proxy-server"]',
        "6s a server named in machine settings is followed under ProxySettingsPerUser 0, and a stale HKLM server"
        + " is not followed without it: " + JSON.stringify([asked(perMachine), asked(staleMachine)]));
      const wpad09 = loadShell({ reg: regKeys({
        [USER_KEY]: regDump([["ProxyEnable", "REG_DWORD", "0x0"]], USER_KEY),
        [USER_CONN_KEY]: connDump(0x09, USER_CONN_KEY),
      }) });
      const direct01 = loadShell({ reg: regKeys({
        [USER_KEY]: regDump([["ProxyEnable", "REG_DWORD", "0x0"]], USER_KEY),
        [USER_CONN_KEY]: connDump(0x01, USER_CONN_KEY),
      }) });
      check(JSON.stringify(asked(wpad09)) === "[]" && JSON.stringify(asked(direct01)) === '["no-proxy-server"]',
        "6t DefaultConnectionSettings flags 0x09 leaves Chromium's resolver, and 0x01 gives no-proxy-server: "
        + JSON.stringify([asked(wpad09), asked(direct01)]));
      const failPolicy = loadShell({ reg: regKeys({
        [POLICY_KEY]: new Error("reg.exe failed"),
        [USER_KEY]: regDump([["ProxyEnable", "REG_DWORD", "0x0"]], USER_KEY),
        [USER_CONN_KEY]: connDump(0x01, USER_CONN_KEY),
      }) });
      const failConn = loadShell({ reg: regKeys({
        [USER_KEY]: regDump([["ProxyEnable", "REG_DWORD", "0x0"]], USER_KEY),
        [USER_CONN_KEY]: new Error("reg.exe failed"),
      }) });
      /* A blob that is there but shorter than 9 bytes has no flags byte: a failed read too. */
      const shortConn = loadShell({ reg: regKeys({
        [USER_KEY]: regDump([["ProxyEnable", "REG_DWORD", "0x0"]], USER_KEY),
        [USER_CONN_KEY]: regDump([["DefaultConnectionSettings", "REG_BINARY", "4600000001000000"]], USER_CONN_KEY),
      }) });
      check(JSON.stringify(asked(failPolicy)) === "[]" && JSON.stringify(asked(failConn)) === "[]"
        && JSON.stringify(asked(shortConn)) === "[]",
        "6u a failed read of policy or connections, or a Connections blob of 8 bytes, leaves Chromium's resolver: "
        + JSON.stringify([asked(failPolicy), asked(failConn), asked(shortConn)]));
      const blind = loadShell({
        src: SRC.split(LINE).join('app.commandLine.appendSwitch("no-proxy-server");'),
        reg: regKeys({
          [POLICY_KEY]: regDump([["ProxySettingsPerUser", "REG_DWORD", "0x0"]], POLICY_KEY),
          [MACHINE_KEY]: serverOn(MACHINE_KEY, "proxy.example.test:3128"),
          [MACHINE_CONN_KEY]: connDump(0x03, MACHINE_CONN_KEY),
        }),
      });
      check(SRC.split(LINE).length === 2 && JSON.stringify(asked(blind)) === '["no-proxy-server"]',
        "6S THE CONTROL: a shell that ignores the reader and always asks for no proxy, handed a per-machine"
        + " server, does not give the server, so 6s goes red on it: " + JSON.stringify(asked(blind)));
      /* ---- 6v to 6y and 6P: the proxy a policy names, a leftover script, and Windows read again after the start ---- */
      const quietUser = { [USER_KEY]: regDump([["ProxyEnable", "REG_DWORD", "0x0"]], USER_KEY), [USER_CONN_KEY]: connDump(0x01, USER_CONN_KEY) };
      const policyCase = o => {
        const byServer = loadShell(Object.assign({ reg: regKeys(Object.assign({ [POLICY_KEY]: serverOn(POLICY_KEY, "policy.example.test:8080") }, quietUser)) }, o));
        const byScript = loadShell(Object.assign({ reg: regKeys(Object.assign({ [POLICY_KEY]: regDump([["AutoConfigURL", "REG_SZ", "http://pac.example.test/p.pac"]], POLICY_KEY) }, quietUser)) }, o));
        return [asked(byServer), asked(byScript)];
      };
      const POLICY_WANT = '[["proxy-server=policy.example.test:8080"],["proxy-pac-url=http://pac.example.test/p.pac"]]';
      const pc = policyCase();
      check(JSON.stringify(pc) === POLICY_WANT,
        "6v a server or a setup script named in the machine policy key itself is followed, where the user's settings say direct"
        + " only, and --no-proxy-server is not asked: " + JSON.stringify(pc));
      const leftover = (flags, o) => asked(loadShell(Object.assign({ reg: regKeys({
        [POLICY_KEY]: regDump([], POLICY_KEY),
        [USER_KEY]: regDump([["AutoConfigURL", "REG_SZ", "http://old.example.test/proxy.pac"], ["ProxyEnable", "REG_DWORD", "0x1"],
          ["ProxyServer", "REG_SZ", "proxy.example.test:3128"]], USER_KEY),
        [USER_CONN_KEY]: flags === null ? new Error("reg.exe failed") : connDump(flags, USER_CONN_KEY),
      }) }, o)));
      const LEFT_WANT = '[["proxy-server=proxy.example.test:3128"],["proxy-server=proxy.example.test:3128"],["proxy-pac-url=http://old.example.test/proxy.pac"],["proxy-pac-url=http://old.example.test/proxy.pac"]]';
      const lc = [leftover(0x03), leftover(0x01), leftover(0x05), leftover(null)];
      check(JSON.stringify(lc) === LEFT_WANT,
        "6w a setup script left beside an enabled server gives way to the server where the Connections flags leave the script off"
        + " (0x03, 0x01), and is followed where they turn it on (0x05) or cannot be read: " + JSON.stringify(lc));
      /* A desk started direct only, then moved to a network whose proxy Windows names: the session is told, once a minute at most. */
      const laterCase = async o => {
        let phase = "direct";
        const set = [];
        const S = loadShell(Object.assign({ isReady: true, session: { defaultSession: { setProxy: cfg => { set.push(cfg); return Promise.resolve(); } } },
          reg: args => regKeys(phase === "direct" ? Object.assign({ [POLICY_KEY]: regDump([], POLICY_KEY) }, quietUser) : {
            [POLICY_KEY]: regDump([], POLICY_KEY), [USER_KEY]: serverOn(USER_KEY, "proxy.example.test:3128"), [USER_CONN_KEY]: connDump(0x03, USER_CONN_KEY) })(args) }, o));
        const start = asked(S), r0 = S.regCalls.length;
        phase = "server";
        /* The read again does not hold the process: when proxyRecheck returns, the session has been told nothing yet. */
        const running = S.api.proxyRecheck ? S.api.proxyRecheck(new Error("net::ERR_NAME_NOT_RESOLVED")) : null;
        const atReturn = set.length;
        await running;
        const r1 = S.regCalls.length;
        if (S.api.proxyRecheck) await S.api.proxyRecheck(new Error("net::ERR_CONNECTION_TIMED_OUT"));
        return { start, atReturn, set, reads: [r1 - r0, S.regCalls.length - r1] };
      };
      const LATER_WANT = '{"start":["no-proxy-server"],"atReturn":0,"set":[{"mode":"fixed_servers","proxyRules":"proxy.example.test:3128"}],"reads":[3,0]}';
      const lt = await laterCase();
      check(JSON.stringify(lt) === LATER_WANT,
        "6x a desk started direct only reads Windows again when a call fails, without holding the process while the reg tool answers, and hands the session the server Windows now names;"
        + " a second failure within the minute reads nothing: " + JSON.stringify(lt));
      const stillCase = async o => {
        const set = [];
        const S = loadShell(Object.assign({ isReady: true, session: { defaultSession: { setProxy: cfg => { set.push(cfg); return Promise.resolve(); } } },
          reg: regKeys(Object.assign({ [POLICY_KEY]: regDump([], POLICY_KEY) }, quietUser)) }, o));
        const r0 = S.regCalls.length;
        if (S.api.proxyRecheck) {
          await S.api.proxyRecheck(Object.assign(new Error("aborted"), { name: "AbortError" }));
          await S.api.proxyRecheck(new Error("net::ERR_INTERNET_DISCONNECTED"));
        }
        const r1 = S.regCalls.length;
        if (S.api.proxyRecheck) await S.api.proxyRecheck(new Error("net::ERR_NAME_NOT_RESOLVED"));
        return { reads: [r1 - r0, S.regCalls.length - r1], set: set.length };
      };
      const STILL_WANT = '{"reads":[0,3],"set":0}';
      const st = await stillCase();
      const wired = SRC.split(".catch(e => { proxyRecheck(e); throw e; }); /* plant:desk-fetch-login */").length === 2
        && SRC.split('powerMonitor.on("resume", () => { resumeFromSleep(theWindow); proxyCheckedAt = 0; proxyRecheck(); });').length === 2;
      check(JSON.stringify(st) === STILL_WANT && wired,
        "6y an aborted call or one made offline reads nothing, an unchanged setting tells the session nothing, and deskFetch's"
        + " failures and waking from sleep are what ask: " + JSON.stringify(st) + (wired ? "" : ", NOT WIRED"));
      /* Each plant in a copy: lifted, or its first form put as the second; its own leg's case run on it, and red expected. */
      const WIN_SRC = realFs.readFileSync(path.join(ROOT, "shell", "win-proxy.cjs"), "utf8");
      const planted = (text, mark, from, to) => {
        const lines = text.split("\n"), marked = lines.filter(l => l.indexOf(mark) >= 0);
        const ok = marked.length === 1 && (!from || marked[0].split(from).length === 2);
        return ok ? (from ? lines.map(l => (l.indexOf(mark) >= 0 ? l.replace(from, () => to) : l)) : lines.filter(l => l.indexOf(mark) < 0)).join("\n") : null;
      };
      const PROXY_PLANTS = [
        ["win", "plant:proxy-policy-named", null, null, o => JSON.stringify(policyCase(o)) !== POLICY_WANT],
        ["win", "plant:proxy-script-flag", 'hasScript && !(hasServer && typeof flags === "number" && (flags & 0x04) === 0)', "hasScript",
          o => JSON.stringify([leftover(0x03, o), leftover(0x01, o), leftover(0x05, o), leftover(null, o)]) !== LEFT_WANT],
        ["win", "plant:proxy-bypass", "/^\\S{1,2048}$/.test(bypass) ?", "false ?",
          o => JSON.stringify(asked(loadShell(Object.assign({ reg: userOnly(regDump([["ProxyEnable", "REG_DWORD", "0x1"], ["ProxyServer", "REG_SZ", "proxy.example.test:3128"],
            ["ProxyOverride", "REG_SZ", "<local>"]])) }, o)))) !== '["proxy-server=proxy.example.test:3128","proxy-bypass-list=<local>"]'],
        ["win", "plant:proxy-change-same", null, null, async o => JSON.stringify(await stillCase(o)) !== STILL_WANT],
        ["main", "plant:proxy-recheck-bound", null, null, async o => JSON.stringify(await laterCase(o)) !== LATER_WANT],
      ];
      for (const [where, mark, from, to, red] of PROXY_PLANTS) {
        if (PLANTS_OFF) { skip("6P " + mark + " turns its leg red (ETIUDA_PLANTS=off)"); continue; }
        const text = planted(where === "win" ? WIN_SRC : SRC, mark, from, to);
        let turned = false;
        try { turned = text !== null && await red(where === "win" ? { ownSrc: { "win-proxy.cjs": text } } : { src: text }); } catch (e) { turned = false; }
        check(turned, "6P " + (from ? "rewriting " : "lifting ") + mark + " turns its leg red" + (text === null ? ": the mark is not on one line" : ""));
      }
    } finally { Object.defineProperty(process, "platform", platformWas); }
  }
  /* ---- 7. every IPC channel asks who is speaking before it answers ---------------------------
     The shell is loaded with fromEngine and fromPicker each marking the event they are asked about,
     and every channel it registers is called once with a message from a page that is not the engine.
     A channel must have asked, must have answered with a refusal, and must have touched no file. */
  const SENDER = { engine: "function fromEngine(e) {", picker: "function fromPicker(e) {" };
  const PICKER_CHANNELS = ["etiuda:pick-bubble", "etiuda:pick-close", "etiuda:pick-copy", "etiuda:pick-find", "etiuda:pick-grow", "etiuda:pick-intent", "etiuda:pick-lang", "etiuda:pick-put", "etiuda:pick-ready", "etiuda:pick-reword", "etiuda:pick-rows", "etiuda:pick-tab", "etiuda:pick-tour", "etiuda:pick-who"];
  const sourceChannels = src => src.split("\n").filter(l => /\bipcMain\.(?:on|once|handle|handleOnce)\(/.test(l) && !/^\s*(\/\/|\/?\*)/.test(l)).length;
  const marked = src => Object.keys(SENDER).reduce((out, k) => {
    if (out.split(SENDER[k]).length !== 2) throw new Error("shell/main.js does not hold " + SENDER[k] + " exactly once");
    return out.replace(SENDER[k], SENDER[k] + " (e.__asked = e.__asked || []).push(" + JSON.stringify(k) + ");");
  }, src);
  /* Some channels refuse with a neutral answer their caller can read as one: the host's empty description, the picker's "null", no tab
     removed, and a Reset's wait that is not known. */
  const NEUTRAL = { "etiuda:host": v => !!v && v.catalogFolder === "" && v.catalogFile === "" && v.backdrop === null,
                    "etiuda:tabs-removed": v => v === 0, "etiuda:reset-send": v => !!v && JSON.stringify(v) === '{"waits":"unknown"}',
                    "etiuda:pick-find": v => v === "null", "etiuda:pick-intent": v => v === "null", "etiuda:pick-lang": v => v === "null", "etiuda:pick-rows": v => v === "null", "etiuda:pick-tab": v => v === "null", "etiuda:pick-who": v => v === "null" };
  const refusal = (v, ch) => v === undefined || v === null || v === false || v === "" || v === "[]"
    || (Array.isArray(v) && v.length === 0) || (!!v && typeof v === "object" && v.ok === false)
    || (!!NEUTRAL[ch] && NEUTRAL[ch](v));
  const FOREIGN = { parent: null, url: "https://example.com/etiuda.html" };
  const STRANGER = frame => ({ sender: { id: 9, once: () => {} }, senderFrame: frame || FOREIGN, returnValue: undefined });
  /* What the desk's own page sends (shell/preload.js), so a channel that refuses a misshapen argument is not taken for one that refuses a stranger. */
  const SAYS = {
    "etiuda:catalog-declined": ["0123456789abcdef"], "etiuda:catalog-delete": ["cat.ec", true], "etiuda:catalog-file-act": ["cat.ec", "use"],
    "etiuda:catalog-read": ["cat.ec", "", "", ""], "etiuda:catalog-refused": ["cat.ec"], "etiuda:catalog-taken": ["0123456789abcdef", "{}"], "etiuda:close-answer": ["quit"],
    "etiuda:desk-reset": [true], "etiuda:history-put": ["0123456789abcdef0123456789abcdef01234567", "cat.ec"], "etiuda:history-read": ["0123456789abcdef0123456789abcdef01234567", "cat.ec"],
    "etiuda:hotkey-hold": [true], "etiuda:hotkey-set": ["Control+Shift+Space"], "etiuda:link-click": ["https://example.com/"], "etiuda:pick-bubble": [{ op: "open", rowTop: 1, rowBottom: 20 }],
    "etiuda:pick-ready": [120], "etiuda:pick-reword": [{ text: "Hello", how: "shorter" }], "etiuda:proxy-answer": [1, "user", "word"], "etiuda:search-rank": ["lamp"],
    "etiuda:signin": ["google"], "etiuda:signin-click": ["google"], "etiuda:signin-door": [0], "etiuda:signin-join": [0], "etiuda:signin-left-seen": [[1700000000000]], "etiuda:signin-own": [0], "etiuda:signin-rejoin": [0],
    "etiuda:size-set": [100], "etiuda:window": ["quit"], "etiuda:write-own-save": ["replies.json", "{}"], "etiuda:write-catalog-save": ["{}", ""] };
  const audit = async (src, frame) => {
    const S = loadShell({ src: marked(src) });
    const channels = [...Object.keys(S.on).map(c => ["on", c]), ...Object.keys(S.invoke).map(c => ["handle", c])];
    const rows = [];
    for (const [how, ch] of channels) {
      const e = STRANGER(frame), says = SAYS[ch] || ["{}", "{}", "{}"];
      let files = 0, out, threw = null;
      S.ctl.any = () => { files++; };
      try { out = how === "on" ? (S.on[ch](e, ...says), e.returnValue) : await S.invoke[ch](e, ...says); }
      catch (x) { threw = x; }
      S.ctl.any = null;
      rows.push({ ch, how, asked: e.__asked || [], out, threw, files });
    }
    return { rows, registered: channels.length, written: sourceChannels(src), S };
  };
  const unasked = A => A.rows.filter(r => !r.asked.length).map(r => r.ch);
  const unrefused = A => A.rows.filter(r => r.threw || !refusal(r.out, r.ch) || r.files).map(r => r.ch
    + (r.threw ? " (threw)" : "") + (r.files ? " (" + r.files + " file call(s))" : "") + (r.threw || refusal(r.out, r.ch) ? "" : " (answered " + JSON.stringify(r.out).slice(0, 60) + ")"));
  {
    const A = await audit(SRC);
    check(A.registered >= 20 && A.registered === A.written,
      "7a THE CONTROL: the channels the shell registers when loaded are all the ones its source writes, so the walk below misses none: "
      + A.registered + " registered, " + A.written + " written");
    check(unasked(A).length === 0,
      "7b every channel asks who is speaking before it answers a page that is not the engine: " + A.rows.length
      + " channel(s), never asked " + JSON.stringify(unasked(A)));
    const viaPicker = A.rows.filter(r => r.asked.indexOf("picker") > -1).map(r => r.ch).sort();
    const notEngine = A.rows.filter(r => r.asked.indexOf("engine") < 0 && PICKER_CHANNELS.indexOf(r.ch) < 0).map(r => r.ch);
    check(notEngine.length === 0 && JSON.stringify(viaPicker) === JSON.stringify(PICKER_CHANNELS),
      "7c fromEngine is the question every channel asks except the picker's own thirteen, which ask fromPicker: without it "
      + JSON.stringify(notEngine) + ", asking the picker " + JSON.stringify(viaPicker));
    check(unrefused(A).length === 0,
      "7d and the answer to a stranger is a refusal that has touched no file: " + JSON.stringify(unrefused(A)));

    /* Half the channels answer a page they obeyed with the same words as a refusal in this unopened shell (nothing, null, false), so 7d
       alone cannot tell the two apart. The source can: the first thing each channel does is ask, and the answer decides what follows. */
    const ASK = "from(?:Engine|Picker)\\(e\\)";
    const OBEYS = [new RegExp("^if \\(!" + ASK + "(?: \\|\\| [^\\n]*?)?\\) (?:return\\b|\\{(?:[^{}]|\\{[^{}]*\\})*?\\breturn\\b)"),
      new RegExp("^if \\(" + ASK + "(?: && [^\\n]*?)?\\) "), new RegExp("^!?" + ASK + " (?:&&|\\?) ")];
    const heeds = src => {
      const heads = [...src.matchAll(/^[^\n]*?\bipcMain\.(?:on|once|handle|handleOnce)\("([^"]+)",\s*/gm)].filter(m => !/^\s*(\/\/|\/?\*)/.test(m[0]));
      const not = heads.filter((m, i) => {
        const body = src.slice(m.index + m[0].length, heads[i + 1] ? heads[i + 1].index : src.length);
        const at = body.search(new RegExp("(?:if \\(!?|!)?" + ASK));
        const first = body.slice(0, at).replace(/^(?:async )?\([^)]*\) => /, "").replace(/\/\*[^]*?\*\//g, "");
        return at < 0 || /[\w$]\(/.test(first) || !OBEYS.some(r => r.test(body.slice(at)));
      }).map(m => m[1]);
      return { read: heads.length, not };
    };
    const H = heeds(SRC);
    check(H.read === A.registered && H.not.length === 0,
      "7h and each of them asks before it calls anything, and does nothing for a page the answer turns away: " + H.read + " channel(s) read, not so " + JSON.stringify(H.not));
    /* A channel that asks, ignores the answer, and then turns the call away for a reason of its own: what 7d cannot see. */
    const hid = SRC.replace(/(ipcMain\.handle\("etiuda:signin-again", \(e\) => \{\s*)if \(!fromEngine\(e\)\) return [^;]+;/, "$1fromEngine(e);");
    const hidA = hid !== SRC ? unrefused(await audit(hid)) : ["<the plant did not apply>"];
    check(JSON.stringify(heeds(hid).not) === JSON.stringify(["etiuda:signin-again"]) && hidA.length === 0,
      "7i THE CONTROL: with etiuda:signin-again asking and ignoring the answer 7h names it alone, where 7d still reads a refusal: " + JSON.stringify(heeds(hid).not) + ", " + JSON.stringify(hidA));

    const live = loadShell({ desk: { eSenderProbe: "1" } }).ipc("etiuda:desk");
    check(typeof live === "string" && live.indexOf("eSenderProbe") > -1 && !refusal(live, "etiuda:desk"),
      "7e THE CONTROL: the shell answers the engine's own frame on etiuda:desk with the desk, so a refusal is not all 7d can read: "
      + (typeof live === "string" ? live.length + " characters" : JSON.stringify(live)));

    /* The check cut from one channel, then asked on another and not obeyed: 7b and 7d must each see one. */
    const cut = SRC.replace('ipcMain.on("etiuda:window", (e, act) => {\n  if (!fromEngine(e)) return;', 'ipcMain.on("etiuda:window", (e, act) => {');
    const ignored = SRC.replace('ipcMain.on("etiuda:desk", (e) => {\n  if (!fromEngine(e)) { e.returnValue = null; return; }', 'ipcMain.on("etiuda:desk", (e) => {\n  fromEngine(e);');
    const has = base => name => base.indexOf(name) < 0;
    const seenCut = cut !== SRC ? unasked(await audit(cut)).filter(has(unasked(A))) : ["<the plant did not apply>"];
    const seenIgn = ignored !== SRC ? unrefused(await audit(ignored)).map(s => s.split(" ")[0]).filter(has(unrefused(A).map(s => s.split(" ")[0]))) : ["<the plant did not apply>"];
    check(JSON.stringify(seenCut) === JSON.stringify(["etiuda:window"]) && JSON.stringify(seenIgn) === JSON.stringify(["etiuda:desk"]),
      "7f THE CONTROL: with the check cut from etiuda:window 7b names it as the one channel added to its list, and with etiuda:desk asking and ignoring the answer 7d names it as the one added to its own: "
      + JSON.stringify(seenCut) + ", " + JSON.stringify(seenIgn));

    /* The engine's own address in a frame that is not the top one: fromEngine's top-frame clause. */
    const subframe = unrefused(await audit(SRC, { parent: {}, url: "file:///C:/lab/engine/etiuda.html" }));
    check(subframe.length === 0,
      "7g the engine's own page address, spoken from a frame that is not the top one, is refused by every channel too: " + JSON.stringify(subframe));
  }
  /* ---- 8. what was built opens the test door, and no variable of the environment does -------- */
  {
    const DEBUG = ["remote-debugging-port", "remote-debugging-pipe"];
    const VARS = ["ETIUDA_TEST_DEVTOOLS", "ETIUDA_TEST_DOCUMENTS", "ETIUDA_TEST_SAVE_AS", "ETIUDA_TEST_OFFSCREEN", "ETIUDA_TEST_CONTEXT_MENU", "ETIUDA_SIGNIN_PREVIEW"];
    const lay = (name, pkg) => {
      const at = path.join(LAB, name, "resources", "app.asar");
      ["shell", "engine"].forEach(d => realFs.cpSync(path.join(ROOT, d), path.join(at, d), { recursive: true }));
      if (pkg !== undefined) realFs.writeFileSync(path.join(at, "package.json"), JSON.stringify(pkg), "utf8");
      return at;
    };
    /* A release, the harness's own packing, and marks that are not the one word `true`. */
    const RELEASE = lay("installed", { name: "etiuda" }), BUILT = lay("installed-door", { name: "etiuda", etiudaTestDoor: true });
    const ODD = [lay("installed-odd", { etiudaTestDoor: "1" }), lay("installed-identity", { etiudaTestBuild: "app.etiuda.desktop.qa" }), lay("installed-bare")];
    const withEnv = (put, fn) => {
      const keep = {};
      for (const k of VARS) { keep[k] = process.env[k]; delete process.env[k]; }
      Object.assign(process.env, put);
      try { return fn(); }
      finally { for (const k of VARS) if (keep[k] === undefined) delete process.env[k]; else process.env[k] = keep[k]; }
    };
    const load = (app, put, more) => withEnv(put || {}, () => loadShell(Object.assign({ app, onLine: DEBUG.slice() }, more || {})));
    const told = S => S.said.filter(l => /is not taken by an installed desk/.test(l)).length;
    const tree = load(null), shut = load(RELEASE, { ETIUDA_TEST_DEVTOOLS: "1" }), built = load(BUILT), odd = ODD.map(a => load(a, { ETIUDA_TEST_DEVTOOLS: "1" }));
    check(tree.removed.length === 0 && tree.api.TEST_DOOR === true,
      "8a THE CONTROL: the shell run from a checkout keeps both debugging switches, as every unpackaged"
      + " launch in tests/ needs: removed " + JSON.stringify(tree.removed));
    check(JSON.stringify(shut.removed) === JSON.stringify(DEBUG) && told(shut) === 2 && shut.api.TEST_DOOR === false,
      "8b a release inside app.asar removes " + JSON.stringify(shut.removed) + " before ready and says so in " + told(shut)
      + " line(s), with ETIUDA_TEST_DEVTOOLS=1 set");
    check(built.removed.length === 0 && built.api.TEST_DOOR === true && told(built) === 0,
      "8c the harness's own packing, etiudaTestDoor true in the asar's package.json, keeps both with no variable set: removed " + JSON.stringify(built.removed));
    check(odd.every(S => S.api.TEST_DOOR === false && JSON.stringify(S.removed) === JSON.stringify(DEBUG)),
      "8c2 a mark that is not the word true, the installer legs' identity alone and no package.json at all each leave the door shut: "
      + JSON.stringify(odd.map(S => S.api.TEST_DOOR)));
    /* THE TWO VARIABLES THAT MOVE THE DESK'S FILES stand behind the same door: ETIUDA_TEST_DOCUMENTS
       moves the catalog folder and ETIUDA_TEST_SAVE_AS answers the export dialog. Each arm sets both,
       loads the shell, and presses the save channel while they are still set. */
    const SAVEX = path.join(LAB, "planted-save");
    const drive = async (app, arm) => {
      const DOCX = path.join(LAB, "planted-documents-" + arm);
      const put = { ETIUDA_TEST_DOCUMENTS: DOCX, ETIUDA_TEST_SAVE_AS: SAVEX, ETIUDA_TEST_DEVTOOLS: "1" };
      const keep = {};
      for (const k of Object.keys(put)) { keep[k] = process.env[k]; process.env[k] = put[k]; }
      try {
        const paths = [], dialogs = [];
        const S = loadShell({ app, paths, dialogs });
        const answer = await S.ask("etiuda:choose-catalog-save", "t", "cat.ec", "l");
        return { S, dialogs: dialogs.length, answer, made: realFs.existsSync(DOCX),
                 docs: paths.filter(p => p[0] === "documents" && p[1] === DOCX).length,
                 told: S.said.filter(l => /(ETIUDA_TEST_DOCUMENTS|ETIUDA_TEST_SAVE_AS) is not taken by an installed desk/.test(l)).length };
      } finally { for (const k of Object.keys(put)) if (keep[k] === undefined) delete process.env[k]; else process.env[k] = keep[k]; }
    };
    const own = await drive(null, "own"), closed = await drive(RELEASE, "shut"), open = await drive(BUILT, "open");
    const takes = r => r.docs === 1 && r.dialogs === 0 && !!r.answer && r.answer.name === "cat.ec";
    check(takes(own) && own.told === 0 && own.made,
      "8d THE CONTROL: the shell run from a checkout takes both variables, ETIUDA_TEST_DOCUMENTS as the documents folder ("
      + own.docs + ") and ETIUDA_TEST_SAVE_AS as the answer to the export dialog (dialogs opened " + own.dialogs + ", answer "
      + JSON.stringify(own.answer) + "), and says nothing of them (" + own.told + ")");
    check(closed.docs === 0 && !closed.made && closed.dialogs === 1 && closed.answer === null && closed.told === 2,
      "8e a release takes neither, ETIUDA_TEST_DEVTOOLS=1 beside them: the documents folder is not moved (" + closed.docs
      + ") and no folder is made at that path (made " + closed.made + "; the checkout's own arm made one: " + own.made
      + "), the export dialog opens (" + closed.dialogs + ") and gets no harness answer (" + JSON.stringify(closed.answer)
      + "), and it says so in " + closed.told + " line(s)");
    check(takes(open) && open.told === 0,
      "8f and the harness's packing takes both: documents moved " + open.docs + ", dialogs opened " + open.dialogs + ", told " + open.told);
    /* THE WINDOW'S PLACE, THE CONTEXT MENU, THE HARNESS MARKER AND THE SIGN-IN PREVIEW. A release that reads any of them is a desk
       a variable can hide, mute, make ask no provider and renew no sign-in, or draw buttons that lead nowhere. */
    const read = app => {
      const put = { ETIUDA_TEST_OFFSCREEN: "1", ETIUDA_TEST_CONTEXT_MENU: "1", ETIUDA_TEST_DOCUMENTS: path.join(LAB, "marker-documents"), ETIUDA_TEST_DEVTOOLS: "1",
        ETIUDA_SIGNIN_PREVIEW: "1" };
      return withEnv(put, () => {
        const S = loadShell({ app });
        return { aside: S.api.PLACED_ASIDE, menu: S.api.MENU_TO_LOG, harness: S.api.harnessLaunch(), preview: S.api.SIGNIN_PREVIEW_ASKED, told: told(S) };
      });
    };
    const rel = read(RELEASE), lab = read(BUILT);
    check(rel.aside === false && rel.menu === false && rel.harness === false && rel.preview === false && rel.told === 4,
      "8g a release places its window as ever, pops its context menu, takes a start for a person's and draws no sign-in preview, whatever the variables say, and says so for each it dropped: "
      + JSON.stringify(rel));
    check(lab.aside === true && lab.menu === true && lab.harness === true && lab.preview === true && lab.told === 0,
      "8h THE CONTROL: the harness's packing reads the same variables: " + JSON.stringify(lab));
  }
  /* ---- 9. a colleague's own file in the share: listed where it is genuine, and never the file the desk boots from ---- */
  {
    const crypto = nodeRequire("node:crypto");
    const V2 = await import(MOD("catalog-v2.js"));
    const S = loadShell();
    const folder = path.join(S.DOCS, "Etiuda", "catalogs");
    realFs.mkdirSync(folder, { recursive: true });
    const TOP = path.join(folder, "lamps.ec");
    const lead = Object.assign(goodCatalog(), { rev: 4, grew: { id: "lamp-origin", rev: 2, sha: "sha256:" + "ab".repeat(32) } });
    realFs.writeFileSync(TOP, JSON.stringify(lead), "utf8");
    realFs.utimesSync(TOP, new Date(2026, 0, 1), new Date(2026, 0, 1));
    const sha8 = s => crypto.createHash("sha256").update(s).digest("hex").slice(0, 8);
    /* A desk's file as the shell's own writer makes it: the key's id, the prefix, the engine's signed bytes. */
    const makeDesk = (name, o) => {
      const opt = o || {};
      const pair = crypto.generateKeyPairSync("ed25519");
      const raw = pair.publicKey.export({ type: "spki", format: "der" }).subarray(-32);
      const id = opt.claim || "k-" + crypto.createHash("sha256").update(raw).digest("hex").slice(0, 16);
      const doc = Object.assign(goodCatalog(), { id: id + "-" + sha8("lamp-shop"), rev: 3, modified: true,
        grew: { id: "lamp-shop", rev: 1, sha: "sha256:" + "cd".repeat(32) },
        desk: { id: id, name: name, key: raw.toString("hex"), box: "ef".repeat(32) } });
      doc.cards[0].title = { en: "Warm opening, in " + name + "'s words" };
      doc.sig = { alg: "Ed25519", keyId: id };
      doc.sig.value = crypto.sign(null, Buffer.concat([Buffer.from("etiuda-desk-branch\n"), Buffer.from(V2.v2SignedBytes(doc))]), pair.privateKey).toString("hex");
      if (opt.spoil) doc.cards[0].title.en += "!";
      const dir = path.join(path.dirname(folder), "desks", opt.inFolder || id);
      realFs.mkdirSync(dir, { recursive: true });
      const file = path.join(dir, "lamps-" + sha8("lamp-shop") + ".ec");
      realFs.writeFileSync(file, JSON.stringify(doc), "utf8");
      return { id, file, doc };
    };
    const ala = makeDesk("Ala");
    const rows = await S.ask("etiuda:catalog-files");
    const top = rows.filter(r => r.name === "lamps.ec")[0] || {}, hers = rows.filter(r => r.desk)[0] || {};
    check(top.rev === 4 && !!top.grew && top.grew.id === "lamp-origin" && top.grew.rev === 2 && !top.desk,
      "79a THE CONTROL: a file at the top of the folder is listed with its edition number and what it says it grew from, and is not a desk's (rev " + top.rev + ", grew "
      + JSON.stringify(top.grew) + ")");
    check(rows.filter(r => r.desk).length === 1 && hers.name === path.basename(ala.file) && hers.desk.id === ala.id && hers.desk.name === "Ala" && hers.rev === 3
      && hers.id === ala.doc.id && hers.grew.id === "lamp-shop" && hers.grew.rev === 1 && hers.cards === 1,
      "79b a colleague's genuine file is listed under its own name with the desk that wrote it, its id, its edition and what it grew from (" + rows.filter(r => r.desk).length + " of hers, "
      + JSON.stringify({ name: hers.name, desk: hers.desk, rev: hers.rev, grew: hers.grew }) + ")");

    const spoiled = makeDesk("Bea", { spoil: true });
    const wrongFolder = makeDesk("Cyl", { inFolder: "k-0123456789abcdef" });
    /* Signed with its own key throughout, but under an id that key does not make: the folder, desk.id and the signature all agree. */
    const forged = makeDesk("Dan", { claim: "k-1111111111111111" });
    const rows2 = await S.ask("etiuda:catalog-files");
    const names2 = rows2.filter(r => r.desk).map(r => r.desk.name);
    check(names2.join() === "Ala",
      "79c THE CONTROL: a desk file whose signature fails, one whose folder is not its id, and one whose id is not its key's are not listed, and the genuine one still is (" + JSON.stringify(names2) + ")");

    const newest = new Date(2026, 5, 1);
    realFs.utimesSync(ala.file, newest, newest);
    const text = S.ipc("etiuda:catalog"), read = S.api.readCatalog();
    check(!!read && JSON.parse(read).id === "lamp-shop" && JSON.parse(read).rev === 4 && text === read,
      "79d a desk's file newer than every file at the top is never the one the desk boots from, nor the one a folder change would offer: the file read is "
      + (read ? JSON.parse(read).id + " rev " + JSON.parse(read).rev : "none"));

    await S.ask("etiuda:catalog-files");
    let reads = 0;
    S.ctl.readFileSync = (real, f, ...a) => { if (String(f).indexOf(path.join("desks")) >= 0) reads++; return real(f, ...a); };
    await S.ask("etiuda:catalog-files");
    const after1 = reads;
    await S.ask("etiuda:catalog-files");
    check(after1 === 0 && reads === 0,
      "79e a desk's file is read again only when its date or size moves: two more listings after one that had read it read it " + reads + " time(s)");
    realFs.appendFileSync(ala.file, " ");
    realFs.utimesSync(ala.file, newest, newest);
    await S.ask("etiuda:catalog-files");
    check(reads === 1,
      "79f and it is read once when its size moves with its date as it was (" + reads + ")");
  }
  /* ---- 10. the listing is sent, not only asked for: at boot, and whenever a file in it changes place, id, edition or hash ---- */
  {
    const crypto = nodeRequire("node:crypto");
    const V2 = await import(MOD("catalog-v2.js"));
    const S = loadShell();
    const folder = path.join(S.DOCS, "Etiuda", "catalogs");
    realFs.mkdirSync(folder, { recursive: true });
    const A = path.join(folder, "lamps.ec");
    realFs.writeFileSync(A, JSON.stringify(goodCatalog()), "utf8");
    realFs.utimesSync(A, new Date(2026, 3, 1), new Date(2026, 3, 1));
    S.ipc("etiuda:catalog");                       // the boot's read, so that a same-text file is not new text
    const listings = () => S.sent.filter(a => a[0] === "etiuda:catalog-listing");
    const texts = () => S.sent.filter(a => a[0] === "etiuda:catalog-file").length;
    (S.api.sendListing || (() => {}))(S.win, true);
    const first = listings(), row0 = ((first[0] || [])[1] || []).filter(r => r.name === "lamps.ec")[0] || {};
    const wantSha = "sha256:" + crypto.createHash("sha256").update(V2.v2SignedBytes(goodCatalog())).digest("hex");
    check(first.length === 1 && row0.id === "lamp-shop" && row0.rev === 1 && row0.sha === wantSha,
      "80a THE LISTING IS SENT ONCE AT BOOT, with each file's id, edition and the hash of its signed bytes, which is node's own SHA-256 over the engine's signed bytes: "
      + first.length + " send(s), sha " + String(row0.sha).slice(0, 15) + " against " + wantSha.slice(0, 15));
    S.api.catalogChanged(S.win);
    const t1 = new Date(2026, 3, 2);
    realFs.utimesSync(A, t1, t1);
    S.api.catalogChanged(S.win);
    check(listings().length === 1 && texts() === 0,
      "80b THE CONTROL: a folder change that changes no file's place, id, edition or hash, a date moving alone included, sends nothing (" + listings().length + " listing(s), " + texts() + " catalog text(s))");

    const B = path.join(folder, "lamps-renamed.ec");
    realFs.renameSync(A, B);
    S.api.catalogChanged(S.win);
    const afterRename = listings(), names1 = ((afterRename[1] || [])[1] || []).map(r => r.name);
    check(afterRename.length === 2 && names1.indexOf("lamps-renamed.ec") >= 0 && names1.indexOf("lamps.ec") < 0 && texts() === 0,
      "80c a rename sends the listing and no catalog text: etiuda:catalog-file keeps its one meaning (" + afterRename.length + " listings, names " + JSON.stringify(names1.filter(n => /^lamps/.test(n)))
      + ", " + texts() + " catalog text(s))");

    const C = path.join(folder, "lamps-v2.ec");
    realFs.writeFileSync(C, JSON.stringify(Object.assign(goodCatalog(), { rev: 2 })), "utf8");
    realFs.utimesSync(C, new Date(2026, 0, 1), new Date(2026, 0, 1));
    S.api.catalogChanged(S.win);
    const l3 = listings(), r3 = ((l3[2] || [])[1] || []).filter(r => r.name === "lamps-v2.ec")[0] || {};
    check(l3.length === 3 && r3.rev === 2 && r3.id === "lamp-shop" && texts() === 0,
      "80d a higher edition under another name and an older date is in the listing that is sent, and the catalog text the shell offers is still the newest file's alone (" + l3.length + " listings, rev " + r3.rev + ", " + texts() + " catalog text(s))");

    const DESK = "k-" + crypto.createHash("sha256").update(Buffer.alloc(32, 7)).digest("hex").slice(0, 16);
    realFs.mkdirSync(path.join(path.dirname(folder), "desks", DESK), { recursive: true });
    realFs.writeFileSync(path.join(path.dirname(folder), "desks", DESK, "x.ec"), "{}", "utf8");
    S.api.catalogChanged(S.win);
    check(listings().length === 3,
      "80e a file in desks/ that is not genuine changes nothing in the listing, so sends nothing (" + listings().length + ")");

    realFs.unlinkSync(C);
    S.api.catalogChanged(S.win);
    check(listings().length === 4,
      "80f a file taken away is a change (" + listings().length + " listings)");

    /* The boot's send is the page finishing a load, which no node model fires: the handler's line is read, with its comments off. */
    const bare = t => t.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");
    const loadLine = SRC.split("\n").filter(l => l.indexOf("on(\"did-finish-load\"") >= 0 && l.indexOf("tryLiveStats") >= 0)[0] || "";
    const sends = l => /\bsendListing\(win, true\)/.test(bare(l));
    check(sends(loadLine) && !sends(loadLine.replace("sendListing(win, true);", "/* sendListing(win, true); */")),
      "80h the page finishing a load sends the listing, forced: the line is read in code, and a call kept in a comment does not count");
  }

  /* ---- 11. a file whose read fails once is listed with its id once it can be read ---- */
  {
    const S = loadShell();
    const folder = path.join(S.DOCS, "Etiuda", "catalogs");
    realFs.mkdirSync(folder, { recursive: true });
    const A = path.join(folder, "held.ec");
    realFs.writeFileSync(A, JSON.stringify(goodCatalog()), "utf8");
    S.ctl.readFileSync = (real, f, ...a) => { if (String(f) === A) throw busy("EBUSY"); return real(f, ...a); };
    const r1 = ((await S.ask("etiuda:catalog-files")) || []).filter(r => r.name === "held.ec")[0] || {};
    delete S.ctl.readFileSync;
    const r2 = ((await S.ask("etiuda:catalog-files")) || []).filter(r => r.name === "held.ec")[0] || {};
    check(r1.name === "held.ec" && r1.id === "",
      "81x THE PLANT REACHED: the held file is listed with no id while its read fails (" + JSON.stringify([r1.id, r1.cards]) + ")");
    check(r2.id === "lamp-shop" && r2.cards > 0,
      "81y once the read succeeds, the same file (same date and size) is listed with its id and cards, a failed read not being remembered as a verdict on it ("
      + JSON.stringify([r2.id, r2.cards]) + ")");
  }
  /* ---- 12. a colleague's file read by its desk's folder, and desks/ watched one folder down ---- */
  {
    const crypto = nodeRequire("node:crypto");
    const V2 = await import(MOD("catalog-v2.js"));
    const share = path.join(LAB, "desks-share");
    realFs.mkdirSync(share, { recursive: true });
    realFs.writeFileSync(path.join(share, "lamps.ec"), JSON.stringify(goodCatalog()), "utf8");
    const sha8 = s => crypto.createHash("sha256").update(s).digest("hex").slice(0, 8);
    /* A desk's genuine file, as section 9 writes one; `spoil` changes a word after signing, `rev` its edition. */
    const deskAt = (name, o) => {
      const opt = o || {}, pair = opt.pair || crypto.generateKeyPairSync("ed25519");
      const raw = pair.publicKey.export({ type: "spki", format: "der" }).subarray(-32);
      const id = "k-" + crypto.createHash("sha256").update(raw).digest("hex").slice(0, 16);
      const doc = Object.assign(goodCatalog(), { id: id + "-" + sha8("lamp-shop"), rev: opt.rev || 2, modified: true,
        grew: { id: "lamp-shop", rev: 1, sha: "sha256:" + "cd".repeat(32) }, desk: { id: id, name: name, key: raw.toString("hex"), box: "ef".repeat(32) } });
      doc.sig = { alg: "Ed25519", keyId: id };
      doc.sig.value = crypto.sign(null, Buffer.concat([Buffer.from("etiuda-desk-branch\n"), Buffer.from(V2.v2SignedBytes(doc))]), pair.privateKey).toString("hex");
      if (opt.spoil) doc.cards[0].title.en += "!";
      const dir = path.join(share, "desks", id);
      realFs.mkdirSync(dir, { recursive: true });
      realFs.writeFileSync(path.join(dir, "lamps-" + sha8("lamp-shop") + ".ec"), JSON.stringify(doc), "utf8");
      return { id, pair, name: "lamps-" + sha8("lamp-shop") + ".ec", doc };
    };
    const clock = fakeClock();
    const S = loadShell({ ready: true, clock: clock, desk: { eCatalogFolder: share } });
    const watches = [];
    S.ctl.watch = (real, dir, opts, fn) => { const w = new EventEmitter(); w.close = () => { w.closed = true; }; w.dir = dir;
      w.opts = typeof opts === "function" ? null : opts; w.fn = typeof opts === "function" ? opts : fn; watches.push(w); return w; };
    for (let i = 0; i < 4; i++) await new Promise(r => setImmediate(r));
    await new Promise(r => setTimeout(r, 40));
    const ala = deskAt("Ala"), bea = deskAt("Bea", { spoil: true });
    const got = await S.ask("etiuda:catalog-read", ala.name, ala.id);
    check(!!got && got.name === ala.name && JSON.parse(got.text || "{}").id === ala.doc.id,
      "86a a colleague's genuine file is read by its desk's folder, its text as written (" + (got ? JSON.parse(got.text || "{}").id : "none") + ")");
    const spoiled = await S.ask("etiuda:catalog-read", bea.name, bea.id);
    const wrongId = await S.ask("etiuda:catalog-read", ala.name, "k-zz");
    const up = await S.ask("etiuda:catalog-read", ala.name, "..");
    const top = await S.ask("etiuda:catalog-read", "lamps.ec");
    check(!!spoiled && spoiled.text === "" && wrongId === null && up === null && !!top && JSON.parse(top.text).id === "lamp-shop",
      "86A THE CONTROL: a desk file whose signature fails is handed as unreadable, a folder that is not a desk's id and a step out of desks/ are refused outright, and the folder's own file still reads by name alone ("
      + JSON.stringify([spoiled && spoiled.text.length, wrongId, up]) + ")");
    /* The watches the window armed: the share's own, and desks/ beneath it over its subfolders. */
    const onShare = watches.filter(w => w.dir === share), onDesks = watches.filter(w => w.dir === path.join(share, "desks"));
    check(onShare.length === 1 && onDesks.length === 1 && !!onDesks[0].opts && onDesks[0].opts.recursive === true,
      "86b desks/ has a watch of its own over its subfolders, beside the share's (" + onShare.length + " on the share, " + onDesks.length + " on desks/, recursive "
      + JSON.stringify(onDesks[0] && onDesks[0].opts) + ")");
    const listings = () => S.sent.filter(a => a[0] === "etiuda:catalog-listing").length;
    clock.fire(300);
    const before = listings();
    deskAt("Ala", { pair: ala.pair, rev: 3 });
    const deskWatch = onDesks[0] || { fn: () => {} };
    deskWatch.fn("change", path.join(ala.id, ala.name));
    const settles = clock.fire(300);
    const after = listings();
    check(settles === 1 && after === before + 1,
      "86c a colleague's file changing in desks/<id>/ reaches the page as the listing, sent once the folder settles (" + settles + " settle, listings " + before + " then " + after + ")");
    deskWatch.fn("change", path.join(ala.id, "notes.txt"));
    check(clock.fire(300) === 0,
      "86C THE CONTROL: a file under desks/ that is no catalog asks for nothing");
    /* A share with no desks/ when the window opened: the share's own watch sees it appear and arms the one beneath. */
    const late = path.join(LAB, "desks-late");
    realFs.mkdirSync(late, { recursive: true });
    realFs.writeFileSync(path.join(late, "lamps.ec"), JSON.stringify(goodCatalog()), "utf8");
    const S2 = loadShell({ ready: true, clock: fakeClock(), desk: { eCatalogFolder: late } });
    const w2 = [];
    S2.ctl.watch = (real, dir, opts, fn) => {
      if (dir === path.join(late, "desks") && !realFs.existsSync(dir)) throw Object.assign(new Error("no such folder"), { code: "ENOENT" });
      const w = new EventEmitter(); w.close = () => {}; w.dir = dir; w.fn = typeof opts === "function" ? opts : fn; w2.push(w); return w; };
    for (let i = 0; i < 4; i++) await new Promise(r => setImmediate(r));
    await new Promise(r => setTimeout(r, 40));
    const none = w2.filter(w => w.dir === path.join(late, "desks")).length;
    realFs.mkdirSync(path.join(late, "desks"));
    (w2.find(w => w.dir === late) || { fn: () => {} }).fn("rename", "desks");
    const armed = w2.filter(w => w.dir === path.join(late, "desks")).length;
    check(none === 0 && armed === 1,
      "86d a share with no desks/ at first is watched there once desks/ appears in it (" + none + " before, " + armed + " after)");
  }
  /* ---- 13. spelling on Linux comes from the package, before the window, and Windows is not touched ----
     The package's resources folder is planted (process.resourcesPath, which bare node does not have) with
     two files of invented bytes under the names the shell copies; the session records what it is asked. */
  {
    const NAMES = ["en-US-10-1.bdic", "pl-PL-3-0.bdic"];
    const RES = path.join(LAB, "resources"), DICT = path.join(RES, "dictionaries");
    realFs.mkdirSync(DICT, { recursive: true });
    NAMES.forEach((n, i) => realFs.writeFileSync(path.join(DICT, n), Buffer.from("planted dictionary " + i + " " + n)));
    const spelling = async (platform, extra) => {
      const order = [];
      const rec = k => (...a) => { order.push([k].concat(a)); };
      const sess = anything({ setSpellCheckerDictionaryDownloadURL: rec("url"), setSpellCheckerLanguages: rec("langs") });
      const platformWas = Object.getOwnPropertyDescriptor(process, "platform"), resWas = process.resourcesPath;
      let S;
      try {
        Object.defineProperty(process, "platform", { value: platform });
        process.resourcesPath = RES;
        S = loadShell(Object.assign({ ready: true, clock: fakeClock(), session: anything({ defaultSession: sess }), order }, extra || {}));
        for (let i = 0; i < 4; i++) await new Promise(r => setImmediate(r));
        await new Promise(r => setTimeout(r, 40));
      } finally {
        Object.defineProperty(process, "platform", platformWas);
        if (resWas === undefined) delete process.resourcesPath; else process.resourcesPath = resWas;
      }
      const into = path.join(S.UD, "Dictionaries");
      const copied = realFs.existsSync(into) ? realFs.readdirSync(into).sort() : [];
      return { S, order, into, copied, steps: order.map(o => o[0]) };
    };
    const same = (into, n) => { try { return realFs.readFileSync(path.join(into, n)).equals(realFs.readFileSync(path.join(DICT, n))); } catch { return false; } };
    const L = await spelling("linux");
    const url = (L.order.find(o => o[0] === "url") || [])[1] || "";
    const langs = (L.order.find(o => o[0] === "langs") || [])[1];
    check(url.startsWith("file://") && decodeURIComponent(url.slice("file://".length)) === DICT + "/" &&!/^https?:/.test(url) && JSON.stringify(langs) === '["en-US","pl"]'
      && JSON.stringify(L.steps.slice(0, 3)) === '["url","langs","window"]',
      "13a on Linux, before the window, the session's dictionary address is the package's own folder, which the loader"
      + " cannot fetch from, and its languages are English and Polish: " + JSON.stringify([url, langs, L.steps]));
    check(JSON.stringify(L.copied) === JSON.stringify(NAMES) && NAMES.every(n => same(L.into, n)),
      "13b the two files are copied byte for byte into the profile's Dictionaries folder under Chromium's own casing,"
      + " which is where it reads them: " + JSON.stringify(L.copied));
    let writes = 0;
    const again = await spelling("linux");
    realFs.writeFileSync(path.join(again.into, NAMES[1]), "a damaged copy");
    const before = realFs.readFileSync(path.join(again.into, NAMES[0]));
    const third = await (async () => {
      const resWas = process.resourcesPath;
      process.resourcesPath = RES;
      try {
        again.S.ctl.writeFileSync = (real, ...a) => { writes++; return real(...a); };
        return again.S.api.spellingFromPackage(anything());
      } finally { if (resWas === undefined) delete process.resourcesPath; else process.resourcesPath = resWas; }
    })();
    check(JSON.stringify(third) === JSON.stringify([NAMES[1]]) && writes === 1 && same(again.into, NAMES[1])
      && realFs.readFileSync(path.join(again.into, NAMES[0])).equals(before),
      "13c a start that finds a whole copy writes nothing for it, and a copy with other bytes is replaced: placed "
      + JSON.stringify(third) + " in " + writes + " write(s)");
    realFs.renameSync(DICT, DICT + "-away");
    const bare = await spelling("linux");
    realFs.renameSync(DICT + "-away", DICT);
    const saidNot = bare.S.said.filter(l => /the spelling dictionary .* was not placed: ENOENT/.test(l)).length;
    check(bare.copied.length === 0 && saidNot === 2 && JSON.stringify(bare.steps.slice(0, 3)) === '["url","langs","window"]',
      "13d a package without the files places nothing, says so once a file, and still gives the stopper and the languages"
      + " before the window: " + JSON.stringify([bare.copied, saidNot, bare.steps]));
    const W = await spelling("win32");
    check(W.steps.filter(k => k !== "window").length === 0 && W.copied.length === 0 && !realFs.existsSync(W.into),
      "13E CONTROL: on Windows the session is asked nothing about spelling and no Dictionaries folder is made: "
      + JSON.stringify(W.steps));
    const lower = await spelling("linux", { src: SRC.split('files: ["en-US-10-1.bdic", "pl-PL-3-0.bdic"]').join('files: ["en-us-10-1.bdic", "pl-pl-3-0.bdic"]') });
    check(SRC.split('files: ["en-US-10-1.bdic", "pl-PL-3-0.bdic"]').length === 2
      && !(JSON.stringify(lower.copied) === JSON.stringify(NAMES) && NAMES.every(n => same(lower.into, n))),
      "13B CONTROL: the shell copying under the lowercased names, the measured trap, fails 13b: " + JSON.stringify(lower.copied));
  }

  /* ---- 14. on Linux the keyring is asked for by name where Chromium would choose its own password ----
     Before ready Chromium names the desktop (base/nix/xdg_util.cc GetDesktopEnvironment) and picks its store from that
     (SelectBackend, key_storage_util_linux.cc): KDE 3, LXQt and a desktop it cannot name get "basic_text". 14a is the
     naming, case by case as the C++ reads it; 14b the switch where it is wanted and a keyring answers unlocked, 14c none
     where Chromium has a keyring, 14d none where the command line names a store, 14g none where no keyring answers
     unlocked; 14E the Windows control; 14F the shell without its one append; 14h the exception's exact shape. */
  {
    const P = loadShell().api;
    const named = [[{}, "OTHER"], [{ XDG_CURRENT_DESKTOP: "GNOME" }, "GNOME"], [{ XDG_CURRENT_DESKTOP: "ubuntu:GNOME" }, "GNOME"],
      [{ XDG_CURRENT_DESKTOP: "LXQt" }, "LXQT"], [{ XDG_CURRENT_DESKTOP: "MATE", DESKTOP_SESSION: "mate" }, "GNOME"],
      [{ XDG_CURRENT_DESKTOP: "MATE" }, "OTHER"], [{ XDG_CURRENT_DESKTOP: "KDE" }, "KDE4"],
      [{ XDG_CURRENT_DESKTOP: "KDE", KDE_SESSION_VERSION: "5" }, "KDE5"], [{ XDG_CURRENT_DESKTOP: "KDE", KDE_SESSION_VERSION: "6" }, "KDE6"],
      [{ XDG_CURRENT_DESKTOP: "Unity", DESKTOP_SESSION: "gnome-fallback-compiz" }, "GNOME"], [{ XDG_CURRENT_DESKTOP: "Unity" }, "UNITY"],
      [{ XDG_CURRENT_DESKTOP: "X-Cinnamon" }, "CINNAMON"], [{ XDG_CURRENT_DESKTOP: " XFCE " }, "XFCE"],
      [{ XDG_CURRENT_DESKTOP: "LXDE" }, "OTHER"], [{ XDG_CURRENT_DESKTOP: "sway" }, "OTHER"],
      [{ XDG_CURRENT_DESKTOP: "", DESKTOP_SESSION: "xubuntu" }, "XFCE"], [{ DESKTOP_SESSION: "kde" }, "KDE3"],
      [{ DESKTOP_SESSION: "kde", KDE_SESSION_VERSION: "5" }, "KDE4"], [{ KDE_FULL_SESSION: "true" }, "KDE3"],
      [{ GNOME_DESKTOP_SESSION_ID: "this-is-deprecated" }, "GNOME"], [{ XDG_CURRENT_DESKTOP: "COSMIC" }, "COSMIC"]];
    const wrong = named.filter(([env, want]) => !P.chromiumDesktop || P.chromiumDesktop(env) !== want);
    check(typeof P.chromiumDesktop === "function" && wrong.length === 0,
      "14a the shell names " + named.length + " desktops as Chromium's xdg_util.cc does, colon lists, DESKTOP_SESSION and the old"
      + " variables included: " + (wrong.length ? "wrong " + JSON.stringify(wrong.map(([e, w]) => [e, w, P.chromiumDesktop && P.chromiumDesktop(e)])) : "all right"));
    const platformWas = Object.getOwnPropertyDescriptor(process, "platform");
    const CLEAR = { XDG_CURRENT_DESKTOP: null, DESKTOP_SESSION: null, GNOME_DESKTOP_SESSION_ID: null, KDE_FULL_SESSION: null, KDE_SESSION_VERSION: null };
    const bus = (owner, alias, locked) => args => {
      if (args.indexOf("org.freedesktop.DBus.NameHasOwner") > -1) return "   boolean " + owner + "\n";
      if (args.indexOf("org.freedesktop.Secret.Service.ReadAlias") > -1) return "   " + alias + "\n";
      if (args.indexOf("org.freedesktop.DBus.Properties.Get") > -1) return "   variant       boolean " + locked + "\n";
      throw new Error("asked " + args.join(" "));
    };
    const RING = bus(true, "/org/freedesktop/secrets/collection/login", false);
    const as = (platform, env, o) => {
      Object.defineProperty(process, "platform", { value: platform });
      try { return loadShell(Object.assign({ env: Object.assign({}, CLEAR, env), bus: RING }, o || {})); }
      finally { Object.defineProperty(process, "platform", platformWas); }
    };
    const store = S => S.switches.filter(a => a[0] === "password-store").map(a => a.join("="));
    const told = S => S.said.filter(l => /keyring/.test(l));
    const SAID = "ERR etiuda: this desktop names no keyring Chromium knows, so the desk asks for one by name: --password-store=gnome-libsecret";
    const basic = [{}, { XDG_CURRENT_DESKTOP: "LXQt" }, { XDG_CURRENT_DESKTOP: "sway" }, { DESKTOP_SESSION: "kde" }];
    const asked = basic.map(env => as("linux", env));
    check(asked.every(S => JSON.stringify(store(S)) === '["password-store=gnome-libsecret"]' && JSON.stringify(told(S)) === JSON.stringify([SAID])),
      "14b on Linux where Chromium would pick basic_text (no desktop named, LXQt, one it cannot name, KDE 3), with a keyring answering"
      + " unlocked, the shell asks for libsecret before ready and says so once: " + JSON.stringify(asked.map(S => [store(S), told(S).length])));
    const kept = [{ XDG_CURRENT_DESKTOP: "GNOME" }, { XDG_CURRENT_DESKTOP: "ubuntu:GNOME" }, { XDG_CURRENT_DESKTOP: "KDE", KDE_SESSION_VERSION: "6" },
      { XDG_CURRENT_DESKTOP: "KDE", KDE_SESSION_VERSION: "5" }, { XDG_CURRENT_DESKTOP: "KDE" }, { XDG_CURRENT_DESKTOP: "X-Cinnamon" },
      { XDG_CURRENT_DESKTOP: "XFCE" }, { XDG_CURRENT_DESKTOP: "MATE", DESKTOP_SESSION: "mate" }, { XDG_CURRENT_DESKTOP: "Unity" },
      { XDG_CURRENT_DESKTOP: "Pantheon" }, { XDG_CURRENT_DESKTOP: "Deepin" }, { XDG_CURRENT_DESKTOP: "UKUI" }, { XDG_CURRENT_DESKTOP: "COSMIC" }]
      .map(env => as("linux", env));
    check(kept.every(S => store(S).length === 0 && told(S).length === 0 && S.busCalls.length === 0),
      "14c where Chromium names a keyring for the desktop (GNOME, KDE 4 to 6, Cinnamon, XFCE, MATE, Unity, Pantheon, Deepin, UKUI,"
      + " COSMIC) the shell changes nothing and asks the bus nothing, so a key sealed there stays open: "
      + JSON.stringify(kept.map(S => [store(S).length, S.busCalls.length])));
    const NONE = "ERR etiuda: this desktop names no keyring Chromium knows, and none answers unlocked on the session bus, so none is asked for";
    const deaf = [as("linux", { XDG_CURRENT_DESKTOP: "LXQt" }, { bus: bus(false, "/", true) }),
      as("linux", { XDG_CURRENT_DESKTOP: "LXQt" }, { bus: bus(true, "/", false) }),
      as("linux", { XDG_CURRENT_DESKTOP: "LXQt" }, { bus: bus(true, "/org/freedesktop/secrets/collection/login", true) }),
      as("linux", { XDG_CURRENT_DESKTOP: "LXQt" }, { bus: null })];
    check(deaf.every(S => store(S).length === 0 && JSON.stringify(told(S)) === JSON.stringify([NONE]))
      && deaf[0].busCalls.length === 1 && deaf[0].busCalls[0].indexOf("org.freedesktop.DBus.NameHasOwner") > -1,
      "14g on LXQt where no keyring answers unlocked (none running, where only its name is asked, so none is started; one"
      + " with no default collection; one locked; no bus at all) nothing is asked for and the shell says so: "
      + JSON.stringify(deaf.map(S => [store(S).length, S.busCalls.length])));
    const named2 = [as("linux", { XDG_CURRENT_DESKTOP: "LXQt" }, { onLine: ["password-store"] }),
      as("linux", { XDG_CURRENT_DESKTOP: "LXQt" }, { onLine: ["enable-encryption-selection"] })];
    check(named2.every(S => store(S).length === 0 && told(S).length === 0),
      "14d a store the command line names, or Chromium's own choice asked for, is left as given: " + JSON.stringify(named2.map(S => store(S))));
    const win = as("win32", {});
    check(JSON.stringify(win.switches) === '[["no-proxy-server"]]' && told(win).length === 0 && win.busCalls.length === 0,
      "14E CONTROL: on Windows, with no desktop named, the shell's switches are the proxy's alone, as before: " + JSON.stringify(win.switches));
    const APPEND = "app.commandLine.appendSwitch(...KEYRING_SWITCH);";
    const cut = as("linux", { XDG_CURRENT_DESKTOP: "LXQt" }, { src: SRC.split(APPEND).join("") });
    check(SRC.split(APPEND).length === 2 && store(cut).length === 0,
      "14F CONTROL: the same shell without its one append asks for no store on LXQt, so 14b can fail: " + JSON.stringify(store(cut)));
    /* The exception that admits dbus-send: on Linux alone, three read-only questions to the session bus, nothing else.
       Frozen here as read and ruled, so another bus, argument, question, option or platform changes this leg first. */
    const Q = ["--session", "--print-reply=literal", "--reply-timeout=1500"];
    const ASKS = JSON.stringify([
      Q.concat(["--dest=org.freedesktop.DBus", "/org/freedesktop/DBus", "org.freedesktop.DBus.NameHasOwner", "string:org.freedesktop.secrets"]),
      Q.concat(["--dest=org.freedesktop.secrets", "/org/freedesktop/secrets", "org.freedesktop.Secret.Service.ReadAlias", "string:default"]),
      Q.concat(["--dest=org.freedesktop.secrets", "/org/freedesktop/secrets/collection/login", "org.freedesktop.DBus.Properties.Get",
        "string:org.freedesktop.Secret.Collection", "string:Locked"])]);
    const OPTS = JSON.stringify({ encoding: "utf8", timeout: 3000, windowsHide: true, stdio: ["ignore", "pipe", "ignore"] });
    const off = ["win32", "darwin", "freebsd", "openbsd", "sunos", "aix"].map(p => as(p, {}));
    check(asked.every(S => JSON.stringify(S.busCalls) === ASKS && S.busOpts.every(o => JSON.stringify(o) === OPTS)
        && S.busFiles.every(f => f === "/usr/bin/dbus-send"))
      && off.every(S => S.busCalls.length === 0 && store(S).length === 0 && told(S).length === 0),
      "14h the session bus is asked the three ruled questions, in order, with the ruled options and nothing more, by dbus-send at its"
      + " fixed path /usr/bin/dbus-send and never by a PATH search, on Linux alone: " + JSON.stringify([...new Set(asked.flatMap(S => S.busFiles))]) + ", "
      + JSON.stringify(asked.map(S => S.busCalls.length)) + " call(s) on Linux, " + JSON.stringify(off.map(S => S.busCalls.length)) + " on six other platforms");
    /* The fourth ruled question: whether the tray host's watcher has an owner, read-only, with the same options and path, asked
       once and nothing else; an owner is a host, and none, a dbus-send that fails or is not there, or another platform is not. */
    const WATCHER = Q.concat(["--dest=org.freedesktop.DBus", "/org/freedesktop/DBus", "org.freedesktop.DBus.NameHasOwner", "string:org.kde.StatusNotifierWatcher"]);
    const host = owner => args => {
      if (JSON.stringify(args) === JSON.stringify(WATCHER)) return "   boolean " + owner + "\n";
      throw new Error("asked " + args.join(" "));
    };
    const tray = (platform, b, o) => {
      const S = as(platform, { XDG_CURRENT_DESKTOP: "GNOME" }, Object.assign({ bus: b }, o || {}));
      const before = S.busCalls.length;
      let answer;
      Object.defineProperty(process, "platform", { value: platform });
      try { answer = S.api.trayHostAnswers(); } catch (err) { answer = "threw: " + err.message; }
      finally { Object.defineProperty(process, "platform", platformWas); }
      return { answer, calls: S.busCalls.slice(before).map(a => JSON.stringify(a)), opts: S.busOpts.slice(before).map(x => JSON.stringify(x)), files: S.busFiles.slice(before) };
    };
    const T1 = tray("linux", host(true)), T0 = tray("linux", host(false)), TX = tray("linux", null), TW = off.length ? tray("win32", host(true)) : null;
    check(T1.answer === true && JSON.stringify(T1.calls) === JSON.stringify([JSON.stringify(WATCHER)]) && T1.opts.every(x => x === OPTS)
        && T1.files.every(f => f === "/usr/bin/dbus-send"),
      "14i on Linux the session bus is asked the fourth ruled question once, whether the tray host's watcher has an owner, read-only with"
      + " the ruled options by dbus-send at its fixed path, and an owner is a host: " + JSON.stringify(T1));
    check(T0.answer === false && TX.answer === false && TW && TW.answer === false && TW.calls.length === 0,
      "14j no owner, or a dbus-send that fails or is not there, is no host; on Windows nothing is asked and there is none to ask: "
      + JSON.stringify([T0.answer, TX.answer, TW && TW.answer, TW && TW.calls.length]));
    if (PLANTS_OFF) skip("14K the fourth question asking after another name fails 14i (ETIUDA_PLANTS=off)");
    else {
      const NAME = '"string:org.kde.StatusNotifierWatcher"';
      const P = tray("linux", host(true), { src: SRC.split(NAME).join('"string:org.freedesktop.Notifications"') });
      check(SRC.split(NAME).length === 2 && P.answer !== true && JSON.stringify(P.calls) !== JSON.stringify([JSON.stringify(WATCHER)]),
        "14K control: the fourth question asking after another name than the watcher's fails 14i: " + JSON.stringify(P));
    }
  }

  /* ---- 15. a window closed maximised is built at its maximised size, so the frame ready-to-show waits for is drawn
     at the size maximize() shows; its restored rectangle is kept and given back at its first restore ---- */
  {
    const WA = { x: 0, y: 0, width: 1920, height: 1040 }, SAVED = { x: 200, y: 100, width: 1000, height: 700 };
    const screen = { getAllDisplays: () => [{ workArea: WA, bounds: { x: 0, y: 0, width: 1920, height: 1080 } }],
      getPrimaryDisplay: () => ({ workArea: WA }), getDisplayMatching: () => ({ workArea: WA }) };
    const open = async maximized => {
      const calls = [], ev = {};
      let bounds = null, maxed = false, made = null;
      const wc = anything({ send: () => {} });
      const window = o => {
        bounds = { x: o.x, y: o.y, width: o.width, height: o.height }; calls.push(["new", Object.assign({}, bounds)]);
        return made = anything({ isDestroyed: () => false, webContents: wc, isMinimized: () => false, isMaximized: () => maxed, isSnapped: () => false,
          getBounds: () => Object.assign({}, bounds), getNormalBounds: () => Object.assign({}, bounds),
          setBounds: b => { calls.push(["setBounds", Object.assign({}, b)]); bounds = Object.assign({}, b); },
          maximize: () => { calls.push(["maximize"]); maxed = true; }, focus: () => calls.push(["focus"]), show: () => calls.push(["show"]),
          loadFile: () => calls.push(["load"]), on: (k, fn) => { (ev[k] = ev[k] || []).push(fn); }, once: (k, fn) => { (ev[k] = ev[k] || []).push(fn); } });
      };
      const S = loadShell({ ready: true, clock: fakeClock(), window, screen, place: Object.assign({ maximized }, SAVED), env: { ETIUDA_TEST_OFFSCREEN: null } });
      for (let i = 0; i < 4; i++) await new Promise(r => setImmediate(r));
      await new Promise(r => setTimeout(r, 40));
      const fire = k => (ev[k] || []).forEach(fn => fn());
      return { S, calls, fire, set: b => { bounds = b; }, unmax: () => { maxed = false; }, made: () => made,
        saved: () => { try { return JSON.parse(realFs.readFileSync(S.api.windowFile(), "utf8")); } catch { return null; } } };
    };
    const M = await open(true), C = await open(false);
    const built = (M.calls[0] || [])[1], ctl = (C.calls[0] || [])[1];
    const before = M.calls.map(c => c[0]).join(","), noShrink = !M.calls.some(c => c[0] === "setBounds" && c[1].width === SAVED.width);
    M.fire("ready-to-show");
    const shown = M.calls.map(c => c[0]).slice(before.split(",").length).join(",");
    check(JSON.stringify(built) === JSON.stringify(WA) && noShrink && shown === "maximize,focus" && JSON.stringify(ctl) === JSON.stringify(SAVED),
      "15a a window closed maximised is built at its display's work area and maximize() shows it there, never at the restored size first;"
      + " the control, closed restored, is built at its rectangle: " + JSON.stringify([built, before, shown, ctl]));
    M.fire("close");
    const kept = M.saved();
    check(!!kept && kept.maximized === true && kept.x === SAVED.x && kept.width === SAVED.width && kept.height === SAVED.height,
      "15b closed again before any restore, it keeps its restored rectangle, not the work area it was built at: " + JSON.stringify(kept));
    const R = await open(true);
    R.fire("ready-to-show"); R.unmax(); R.fire("unmaximize");
    const back = R.calls.filter(c => c[0] === "setBounds").pop();
    R.fire("close");
    check(!!back && JSON.stringify(back[1]) === JSON.stringify(SAVED) && JSON.stringify(Object.assign({}, R.saved(), { maximized: undefined })) === JSON.stringify(SAVED),
      "15c its first restore, landing on the size it was built at, goes on to the restored rectangle, and that is what is kept: " + JSON.stringify([back, R.saved()]));
    const N = await open(true);
    N.fire("ready-to-show"); const n0 = N.calls.length;
    N.set({ x: 0, y: 0, width: 960, height: 1040 }); N.unmax(); N.fire("unmaximize");
    check(!N.calls.slice(n0).some(c => c[0] === "setBounds"),
      "15d a restore landing anywhere else, a snap to half the screen, is left where it landed: " + JSON.stringify(N.calls.slice(n0)));
  }
  /* ---- 15e. the page is told its window is on screen once ready-to-show has shown it, maximised or not, and not
     before; the opening waits for that word (board 952). Lifting plant:shown-told from a copy of the source leaves a
     window shown restored unsaid. ---- */
  {
    const WA = { x: 0, y: 0, width: 1920, height: 1040 }, SAVED = { x: 200, y: 100, width: 1000, height: 700 };
    const screen = { getAllDisplays: () => [{ workArea: WA, bounds: { x: 0, y: 0, width: 1920, height: 1080 } }],
      getPrimaryDisplay: () => ({ workArea: WA }), getDisplayMatching: () => ({ workArea: WA }) };
    const told = async (maximized, src) => {
      const steps = [], ev = {};
      let shown = false, maxed = false;
      const wc = anything({ send: ch => steps.push("send " + ch) });
      const window = o => anything({ isDestroyed: () => false, webContents: wc, isMinimized: () => false, isMaximized: () => maxed,
        isVisible: () => shown, isSnapped: () => false, getBounds: () => ({ x: o.x, y: o.y, width: o.width, height: o.height }),
        getNormalBounds: () => ({ x: o.x, y: o.y, width: o.width, height: o.height }), setBounds: () => {},
        maximize: () => { steps.push("maximize"); maxed = true; shown = true; }, focus: () => steps.push("focus"),
        show: () => { steps.push("show"); shown = true; }, loadFile: () => {},
        on: (k, fn) => { (ev[k] = ev[k] || []).push(fn); }, once: (k, fn) => { (ev[k] = ev[k] || []).push(fn); } });
      const S = loadShell({ ready: true, clock: fakeClock(), window, screen, place: Object.assign({ maximized }, SAVED),
        env: { ETIUDA_TEST_OFFSCREEN: null }, src });
      for (let i = 0; i < 4; i++) await new Promise(r => setImmediate(r));
      await new Promise(r => setTimeout(r, 40));
      const before = steps.filter(x => x === "send etiuda:shown").length;
      (ev["ready-to-show"] || []).forEach(fn => fn());
      S.ipc("etiuda:window", "close");
      (ev.close || []).forEach(fn => fn());
      return [before, steps.filter(x => x !== "send etiuda:maximized").join(",")];
    };
    const m = await told(true), r = await told(false);
    check(JSON.stringify([m, r]) === JSON.stringify([[0, "maximize,focus,send etiuda:shown"], [0, "show,send etiuda:shown"]]),
      "15e ready-to-show tells the page its window is on screen once it has shown it, maximised or restored, and nothing says so before: "
      + JSON.stringify([m, r]));
    if (PLANTS_OFF) skip("15e lifting plant:shown-told leaves a window shown restored unsaid");
    else {
      const lines = SRC.split("\n"), at = lines.findIndex(l => l.indexOf("plant:shown-told") >= 0);
      let lifted = null;
      if (at >= 0) { lines.splice(at, 1); lifted = await told(false, lines.join("\n")); }
      check(!!lifted && lifted[1] === "show",
        "15e lifting plant:shown-told leaves a window shown restored unsaid: " + JSON.stringify(lifted));
    }
    /* ---- 15f to 15h. the engine's page is shown on ready-to-show alone; a page with no engine, the refusal of an unreadable pin
       or the missing build's, is shown on its did-finish-load as well; once either way, with one line on standard output naming
       the event, and no line where nothing is shown. "500ms" fires the shell's 500 ms timers. ---- */
    const REFUSED = path.join(LAB, "refused-app"), UNBUILT = path.join(LAB, "unbuilt-app");
    realFs.cpSync(APP, REFUSED, { recursive: true });
    realFs.writeFileSync(path.join(REFUSED, "engine", "etiuda.csp.json"), "{ this is not json", "utf8");
    realFs.cpSync(path.join(APP, "shell"), path.join(UNBUILT, "shell"), { recursive: true });
    const firstOf = async (order, how) => {
      const steps = [], ev = {}, wev = {}, clock = fakeClock(), o2 = how || {};
      let shown = false;
      const wc = anything({ send: ch => steps.push("send " + ch), once: (k, fn) => { (wev[k] = wev[k] || []).push(fn); },
        on: (k, fn) => { (wev[k] = wev[k] || []).push(fn); } });
      const window = o => anything({ isDestroyed: () => false, webContents: wc, isMinimized: () => false, isMaximized: () => false,
        isVisible: () => shown, isSnapped: () => false, getBounds: () => ({ x: o.x, y: o.y, width: o.width, height: o.height }),
        getNormalBounds: () => ({ x: o.x, y: o.y, width: o.width, height: o.height }), setBounds: () => {},
        maximize: () => steps.push("maximize"), focus: () => steps.push("focus"),
        show: () => { steps.push("show"); shown = true; }, showInactive: () => { steps.push("showInactive"); shown = true; }, loadFile: () => {},
        on: (k, fn) => { (ev[k] = ev[k] || []).push(fn); }, once: (k, fn) => { (ev[k] = ev[k] || []).push(fn); } });
      const argvWas = process.argv.slice(), platformWas = Object.getOwnPropertyDescriptor(process, "platform");
      /* a --hidden launch stays hidden where the tray is shown, which Windows always is */
      if (o2.hidden) { process.argv.push("--hidden"); Object.defineProperty(process, "platform", { value: "win32", configurable: true }); }
      let S;
      try {
        S = loadShell({ ready: true, clock, window, screen, app: o2.app, place: Object.assign({ maximized: false }, SAVED),
          env: { ETIUDA_TEST_OFFSCREEN: o2.offscreen || null } });
        for (let i = 0; i < 4; i++) await new Promise(r => setImmediate(r));
        await new Promise(r => setTimeout(r, 40));
        for (const k of order) {
          steps.push("@" + k);
          if (k === "500ms") clock.fire(500);
          else if (k === "ready-to-show") (ev[k] || []).splice(0).forEach(fn => fn({}));
          else (wev[k] || []).splice(0).forEach(fn => fn({}));
        }
      } finally {
        process.argv.length = 0; argvWas.forEach(a => process.argv.push(a));
        Object.defineProperty(process, "platform", platformWas);
      }
      return { steps: steps.filter(x => x !== "send etiuda:maximized").join(","), lines: S.said.filter(l => /^etiuda: window shown/.test(l)) };
    };
    const ONE = (r, steps, lines) => r.steps === steps && JSON.stringify(r.lines) === JSON.stringify(lines);
    const engine = await firstOf(["did-finish-load", "500ms", "ready-to-show", "did-finish-load"]);
    check(ONE(engine, "@did-finish-load,@500ms,@ready-to-show,show,send etiuda:shown,@did-finish-load", ["etiuda: window shown on ready-to-show"]),
      "15f the engine's page is not shown on its did-finish-load, nor 500 ms after it, but on ready-to-show, once, with one line naming"
      + " ready-to-show: " + JSON.stringify(engine));
    const refused = await firstOf(["did-finish-load", "ready-to-show"], { app: REFUSED });
    const unbuilt = await firstOf(["did-finish-load", "ready-to-show"], { app: UNBUILT });
    check(ONE(refused, "@did-finish-load,show,send etiuda:shown,@ready-to-show", ["etiuda: window shown on did-finish-load"])
      && ONE(unbuilt, "@did-finish-load,show,send etiuda:shown,@ready-to-show", ["etiuda: window shown on did-finish-load"]),
      "15g the refusal of an unreadable pin and the missing build's page are shown on their did-finish-load at once, a later ready-to-show"
      + " does nothing, and one line names did-finish-load: " + JSON.stringify([refused, unbuilt]));
    const hid = await firstOf(["did-finish-load", "ready-to-show"], { hidden: true });
    const off = await firstOf(["did-finish-load", "ready-to-show"], { offscreen: "1" });
    const offRefused = await firstOf(["did-finish-load", "ready-to-show"], { offscreen: "1", app: REFUSED });
    check(ONE(hid, "@did-finish-load,@ready-to-show,send etiuda:shown", []) && ONE(off, "@did-finish-load,@ready-to-show,send etiuda:shown", [])
      && ONE(offRefused, "@did-finish-load,send etiuda:shown,@ready-to-show", []),
      "15h a launch that shows nothing, --hidden or off screen, tells the page once and prints no line: " + JSON.stringify([hid, off, offRefused]));
  }
  /* ---- 16. a development start that finds another copy holding the lock says so on its standard error before it quits: that the
     start was handed to the running copy, which of its start switches therefore did not take effect, by name and never by value, and
     to quit the running copy from the tray first. A packaged or installed desk says nothing, as before. Lifting plant:handed-said
     from a copy of the source leaves the handover unsaid. ---- */
  {
    const SWITCHES = ["ETIUDA_SIGNIN_LAB", "ETIUDA_SIGNIN_PREVIEW", "ETIUDA_SIGNIN_TRACE", "ETIUDA_GOOGLE_CLIENT_SECRET", "ETIUDA_TEST_DOCUMENTS",
      "ETIUDA_TEST_SAVE_AS", "ETIUDA_TEST_OFFSCREEN", "ETIUDA_TEST_CONTEXT_MENU", "ETIUDA_EMBED_MODEL", "ETIUDA_EMBED_RUNTIME"];
    const clear = Object.fromEntries(SWITCHES.map(k => [k, null]));
    const labFile = path.join(LAB, "lab-start-file.json");
    const set = Object.assign({}, clear, { ETIUDA_SIGNIN_LAB: labFile, ETIUDA_SIGNIN_PREVIEW: "1", ETIUDA_SIGNIN_TRACE: "1" });
    const handed = (o, src) => loadShell(Object.assign({}, o, { src })).said.filter(l => /^ERR etiuda: .*handed/.test(l));
    const INST = path.join(LAB, "inst", "resources", "app.asar");
    if (!realFs.existsSync(INST)) realFs.cpSync(APP, INST, { recursive: true });
    const dev = handed({ env: set }), bare = handed({ env: clear });
    const packed = handed({ env: set, packaged: true }), inst = handed({ env: set, app: INST });
    const line = dev[0] || "";
    check(dev.length === 1 && line.indexOf("ETIUDA_SIGNIN_LAB, ETIUDA_SIGNIN_PREVIEW, ETIUDA_SIGNIN_TRACE") > 0 && /tray/.test(line)
      && line.indexOf(labFile) < 0 && SWITCHES.slice(3).every(k => line.indexOf(k) < 0)
      && bare.length === 1 && bare[0].indexOf("ETIUDA_") < 0 && /tray/.test(bare[0]) && packed.length === 0 && inst.length === 0,
      "16 a development start handed to a running copy says so before it quits, names the start switches set in it that did not take effect"
      + " (never their values) and says to quit the running copy from the tray first; packaged or installed, nothing is said: "
      + JSON.stringify({ dev, bare: bare.length, packed: packed.length, inst: inst.length }));
    if (PLANTS_OFF) skip("16 lifting plant:handed-said leaves the handover unsaid");
    else {
      const lines = SRC.split("\n"), at = lines.findIndex(l => l.indexOf("plant:handed-said") >= 0);
      let lifted = null;
      if (at >= 0) { lines.splice(at, 1); lifted = handed({ env: set }, lines.join("\n")); }
      check(!!lifted && lifted.length === 0, "16 lifting plant:handed-said leaves the handover unsaid: " + JSON.stringify(lifted));
    }
  }
  /* ---- 19. the catalog folder. The page may store only a path this shell's picker returned, the one already
     stored, or the one machine policy names. Any other string is left out, and nothing states it. ---- */
  {
    const remotePath = p => { const s = String(p || ""); return s.length >= 2 && ((s.charAt(0) === "\\" && s.charAt(1) === "\\") || (s.charAt(0) === "/" && s.charAt(1) === "/")); };
    const arm = S => {
      const calls = [];
      const note = p => { calls.push(String(p)); };
      S.ctl.pstat = async p => { note(p); if (remotePath(p)) { const e = new Error("stand-in"); e.code = "ENOENT"; throw e; } return realFs.promises.stat(p); };
      S.ctl.statSync = (real, p, ...a) => { note(p); if (remotePath(p)) { const e = new Error("stand-in"); e.code = "ENOENT"; throw e; } return real(p, ...a); };
      S.ctl.mkdirSync = (real, p, ...a) => { note(p); if (remotePath(p)) return; return real(p, ...a); };
      S.ctl.readFileSync = (real, p, ...a) => { note(p); if (remotePath(p)) { const e = new Error("stand-in"); e.code = "ENOENT"; throw e; } return real(p, ...a); };
      return calls;
    };
    const yard = path.join(LAB, "picked-catalog");
    realFs.mkdirSync(yard, { recursive: true });
    const honest = loadShell({ openDialog: async () => ({ canceled: false, filePaths: [yard] }) });
    const picked = await honest.ask("etiuda:pick-catalog-folder", "Library");
    const saved = honest.ipc("etiuda:desk-patch-save", JSON.stringify({ eCatalogFolder: picked }));
    const storedHonest = keysOn(honest.deskFile);
    check(picked === yard && saved === true && !!storedHonest && storedHonest.eCatalogFolder === yard,
      "19a a folder the shell's picker returned is stored when the page names that same path: picked " + (picked === yard) + ", saved " + saved);
    const unc = "\\\\evil.example\\share\\etiuda";
    const probe = (src) => {
      const S = loadShell({ src: src });
      const calls = arm(S);
      S.ipc("etiuda:desk");
      const folderOf = () => { const k = keysOn(S.deskFile); return k ? k.eCatalogFolder : undefined; };
      const had = folderOf();
      const ok = S.ipc("etiuda:desk-patch-save", JSON.stringify({ eCatalogFolder: unc }));
      return S.ask("etiuda:open-catalog-folder").then(() => ({ ok: ok, had: had, after: folderOf(),
        remote: calls.filter(remotePath).length }));
    };
    const hostile = await probe();
    check(hostile.ok === false && hostile.after === hostile.had && hostile.remote === 0,
      "19b a catalog folder the page names, with no picker behind it, is not stored and not stated: saved " + hostile.ok
      + ", folder " + JSON.stringify(hostile.after) + ", remote calls " + hostile.remote);
    if (PLANTS_OFF) notRun("19c lifting plant:catalog-folder-wall stores and states the page's path");
    else {
      const lines = SRC.split("\n"), at = lines.findIndex(l => l.indexOf("plant:catalog-folder-wall") >= 0);
      let again = null;
      if (at >= 0) { lines.splice(at, 1); again = await probe(lines.join("\n")); }
      check(!!again && (again.after === unc || again.remote > 0),
        "19c lifting plant:catalog-folder-wall stores and states the page's path: "
        + (again ? "folder " + JSON.stringify(again.after) + ", remote " + again.remote : "plant line absent"));
    }
  }
  /* 19d to 19g: NO CATALOG FOLDER STANDS WHERE AN UNINSTALL TAKES IT. The program's folder is this process's executable's; the data
     folder is the stand-in's userData. Nothing is written in either. */
  {
    let pick = "";
    const S = loadShell({ openDialog: async () => ({ canceled: false, filePaths: [pick] }) });
    const UD = path.dirname(S.deskFile);
    const choose = async folder => {
      pick = folder;
      const got = await S.ask("etiuda:pick-catalog-folder", "Library");
      S.ipc("etiuda:desk-patch-save", JSON.stringify({ eCatalogFolder: folder }));
      const k = keysOn(S.deskFile);
      return { got: got, stored: !!k && k.eCatalogFolder === folder };
    };
    const refused = (r, why) => !!r.got && r.got.refused === why && !r.stored;
    const program = await choose(path.join(path.dirname(process.execPath), "stand-in catalogs"));
    check(refused(program, "program"), "19d a folder inside the program's own, which every uninstall deletes, is refused and not stored: "
      + JSON.stringify(program));
    const inData = path.join(UD, "chosen"), way = path.join(LAB, "way-into-data");
    realFs.mkdirSync(inData, { recursive: true });
    realFs.symlinkSync(inData, way, "junction");
    const data = await choose(inData), itself = await choose(UD), linked = await choose(way);
    check(refused(data, "data") && refused(itself, "data") && refused(linked, "data"),
      "19e the desk's data folder, a folder inside it and a link leading into it, which Remove my data deletes, are refused and not stored: "
      + JSON.stringify([data, itself, linked]));
    const beside = UD + "-mine";
    realFs.mkdirSync(beside, { recursive: true });
    const other = await choose(beside);
    check(other.got === beside && other.stored, "19f a folder beside it whose name only begins alike is taken: " + JSON.stringify(other));
    const host = realFs.readFileSync(path.join(ROOT, "src", "modules", "host.js"), "utf8");
    const fnText = name => (new RegExp("\\nfunction " + name + "\\([\\s\\S]*?\\n}\\r?\\n").exec(host) || [""])[0];
    const said = [], stored = [];
    const page = answer => new Function("eHost", "eCatalogFolderPinned", "eCatalogFolder", "lsSet", "E_CATALOG_FOLDER_KEY", "toastRefusal", "t",
      fnText("ePickCatalogFolder") + fnText("eChooseCatalogFolder") + "return eChooseCatalogFolder;")(
      () => ({ pickCatalogFolder: () => answer }), () => false, () => "old", (k, v) => { stored.push(v); return true; }, "eCatalogFolder",
      m => said.push(m), x => x)("Choose");
    const a = await page({ refused: "program" }), b = await page({ refused: "data" }), c = await page("new");
    check(a === "" && b === "" && c === "new" && JSON.stringify(stored) === "[\"new\"]" && said.length === 2
      && said[0] === "That folder is inside Etiuda Desk's program folder, which an uninstall deletes, so nothing was changed."
      && said[1] === "That folder is inside Etiuda Desk's data folder, which an uninstall can delete, so nothing was changed.",
      "19g the page says why a folder was refused and stores nothing: " + JSON.stringify([a, b, c, stored, said]));
  }
  /* RETIRED, P1 (a team's move from the relay to a shared folder is removed): section 20, which held that the page may name only the path this shell's picker returned for a moved team's folder.
     20a "a moved-folder path the page names, with no picker behind it, is not read", 20b "the folder the picker returned is read when the page names that same path" and 20c "lifting plant:moved-folder-offered reads the page's path" guarded only pick-moved-folder, which is no operation now (tests/folder-removed-sweep.mjs holds that the shell names no move to a folder). The picker's own path rule, offeredFolder, is held by 19. */
} catch (e) {
  failed++;
  console.log("  FAIL " + String(e && e.stack || e).split("\n").slice(0, 3).join(" | "));
} finally {
  try { realFs.rmSync(LAB, { recursive: true, force: true }); } catch { /* a leftover in the temp folder */ }
}

console.log("#counts checks=" + asserted + " skipped=" + skipped + " failed=" + failed + " expected=" + EXPECTED);
if (asserted + skipped < EXPECTED) {
  console.log("SUITE DID NOT COMPLETE: " + (asserted + skipped) + " of " + EXPECTED + " checks ran");
  process.exit(78);
}
console.log(failed ? "  RESULT: FAIL " + failed + " of " + asserted : "  RESULT: ok " + asserted + " check(s)");
process.exit(Math.min(failed, 63));
