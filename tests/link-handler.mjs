/* The etiuda: handler, driven in bare node: the real shell/main.js under stubbed electron.
 * Slice 3, the handler. No window is opened.
 *
 *     node tests/link-handler.mjs        exit code is the number of failed checks, capped at 63
 *
 * Only an argument of the exact form etiuda:join#<base64url> whose document names a relay reaches
 * the confirm. The full URL, a double-wrapped form, more than 8192 characters and a folder
 * document are said and refused, with no I/O and the token unspent. An etiuda: argument is never
 * read as a file. A plant deletes the one line that holds each guard and the file is put back by
 * its sha256. The plant runs in a scratch copy of the tree, so a kill leaves the checkout as it was.
 *
 * A relay invitation is judged by what it is: pasted as etiuda-join:<payload> or as https://etiuda.dev/join#<payload>, or opened by
 * the link, it shows the link's confirm, asks no check code and joins on yes; a folder invitation keeps its code (3hp). The paste box
 * reads the https form as the same invitation, and no other https address (3hr).
 * The person's Cancel on a link confirm lets the link go in the shell (3hq).
 * A relay invitation whose lead key is not the one its key id names is refused before anything is pinned or spent (3hs), and a
 * second link handed over before the first window loaded is offered after the first is answered (3ht).
 */
process.removeAllListeners("warning");
process.on("warning", () => {});

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import { createRequire } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";
import { shellText, shellMain, shellRequire, shellWrite, fileOf } from "./shell-code.cjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
if (process.env.ETIUDA_PLANTS_COPY !== "1") {
  const { runInPlantsCopy } = await import("./plants-tree.mjs");
  process.exit(await runInPlantsCopy(ROOT, fileURLToPath(import.meta.url), "link-handler"));
}
const nodeRequire = createRequire(import.meta.url);
const regStand = nodeRequire("./reg-stand.cjs").regStand(nodeRequire("node:child_process"), { policy: null });

const EXPECTED = 41; /* 34 less 3hc, retired with the folder invitation (P2), and eight for one team at a time (ot1 to ot5, ot6a, ot6b, ot7) */
/* The refusal points to what works, a new link or an invitation to the account's address; it said before "The invitation can be
   pasted in Etiuda instead." / "Zaproszenie można zamiast tego wkleić w Etiudzie.", and nothing on the desk reads a pasted one. */
const LINK_FORM = "Etiuda cannot read this link, so nothing was opened or sent. The team leader can send a new link, or an invitation to this account's email address.";
const LINK_FORM_PL = "Etiuda nie potrafi odczytać tego odnośnika, więc niczego nie otwarto ani nie wysłano. Lider zespołu może wysłać nowy odnośnik albo zaproszenie na adres e-mail tego konta.";
const LINK_NO_TEAM = "This invitation names no team this desk can join, so nothing was sent. Ask your team leader for a new one.";
const LINK_NO_TEAM_PL = "To zaproszenie nie wskazuje zespołu, do którego to stanowisko mogłoby dołączyć, więc niczego nie wysłano. Nowe wystawi lider zespołu.";
const LINK_LONG = "This invitation is longer than Etiuda opens, so it was not opened. Ask your team leader for a new one.";
const LINK_LONG_PL = "To zaproszenie jest dłuższe, niż Etiuda może otworzyć, więc go nie otwarto. Nowe wystawi lider zespołu.";
const LINK_KEY = "This invitation link does not match its team leader: it may be damaged or altered, or the team may have a new team leader since it was sent. Nothing was used or sent. A new link from the team leader, or an invitation to this account's email address, works.";
const LINK_KEY_PL = "Ten link z zaproszeniem nie zgadza się z liderem zespołu: mógł zostać uszkodzony albo zmieniony, albo zespół ma już innego lidera zespołu niż w chwili wysłania. Niczego nie użyto ani nie wysłano. Zadziała nowy link od lidera zespołu albo zaproszenie na adres e-mail tego konta.";
const WIN_LOG = "Windows did not make this desk the program that opens an etiuda: link";
const HOST = "relay.example";
const RELAY_URL = "https://" + HOST + "/v1";
const LEAD = "Nia Pell";

let asserted = 0, failed = 0;
function check(ok, line) {
  asserted++;
  if (ok) console.log("  ok   " + line);
  else { failed++; console.log("  FAIL " + line); }
}

const LAB = fs.mkdtempSync(path.join(os.tmpdir(), "etiuda-link-handler-"));
const APP = path.join(LAB, "app");
fs.cpSync(path.join(ROOT, "shell"), path.join(APP, "shell"), { recursive: true });
fs.mkdirSync(path.join(LAB, "documents"), { recursive: true });
process.env.ETIUDA_TEST_DOCUMENTS = path.join(LAB, "documents");
process.env.XDG_CURRENT_DESKTOP = "GNOME";
const MAIN = path.join(ROOT, "shell", "main.js");
/* MAIN is read and written as the shell's code, main.js and the parts it requires (tests/shell-code.cjs). */
const readCode = (file) => (file === MAIN ? Buffer.from(shellText(MAIN)) : fs.readFileSync(file));
const writeCode = (file, bytes) => (file === MAIN ? shellWrite(MAIN, Buffer.from(bytes).toString("utf8")) : fs.writeFileSync(file, bytes));
const pristine = readCode(MAIN);
const pristineSha = crypto.createHash("sha256").update(pristine).digest("hex");

const noop = () => {};
const ENGINE_FRAME = { parent: null, url: "file:///C:/lab/engine/etiuda.html" };
const inert = new Proxy(function () {}, { get: () => inert, set: () => true, apply: () => undefined });
const TAIL = "\nreturn { linkFromArg: typeof linkFromArg === \"function\" ? linkFromArg : null,"
  + " acceptLink: typeof acceptLink === \"function\" ? acceptLink : null,"
  + " linkArgFrom: typeof linkArgFrom === \"function\" ? linkArgFrom : null,"
  + " ecFromArgv: ecFromArgv, handPendingLink: typeof handPendingLink === \"function\" ? handPendingLink : null,"
  + " handHeldLink: typeof handHeldLink === \"function\" ? handHeldLink : null,"
  + " heldView: typeof heldLinkView !== \"undefined\" ? () => heldLinkView : () => null,"
  + " heldText: typeof heldLinkText !== \"undefined\" ? () => heldLinkText : () => null,"
  + " inviteCode: typeof inviteCode === \"function\" ? inviteCode : null,"
  + " bindWindow: w => { theWindow = w; } };";

let loadN = 0;
function loadShell(opts) {
  const o = opts || {};
  const ud = path.join(LAB, "desk-" + (loadN++));
  const cat = path.join(ud, "catalogs");
  fs.mkdirSync(cat, { recursive: true });
  const deskObj = { kind: "etiuda-desk", schema: 1, keys: { eCatalogFolder: cat, eUiLang: "en" } };
  if (o.pins) deskObj.teamPins = o.pins;
  if (o.deskExtra) Object.assign(deskObj, o.deskExtra);
  if (o.deskExtra) Object.assign(deskObj, o.deskExtra);
  const desk = JSON.stringify(deskObj);
  fs.writeFileSync(path.join(ud, "desk.json"), desk, "utf8");
  const said = [], ons = {}, registered = [], sent = [], invoke = {};
  let netHits = 0, windows = 0;
  const win = {
    isDestroyed: () => false, isMinimized: () => false, restore: noop, focus: noop,
    webContents: { send: (ch, ...a) => sent.push([ch].concat(a)), once: noop, on: noop },
  };
  const BrowserWindow = new Proxy(function () {}, {
    get: () => inert, set: () => true, apply: () => undefined,
    construct: () => { windows++; return inert; },
  });
  const electron = {
    app: {
      getPath: () => ud, setPath: noop, requestSingleInstanceLock: () => o.lock === true, quit: noop,
      on: (ev, fn) => { (ons[ev] = ons[ev] || []).push(fn); }, getVersion: () => "0.0.0",
      whenReady: () => new Promise(noop), commandLine: { appendSwitch: noop, hasSwitch: () => false, removeSwitch: noop },
      isPackaged: o.packaged === true,
      setAsDefaultProtocolClient: o.register ? (...args) => { registered.push(args); return o.register(); } : undefined,
    },
    ipcMain: { on: noop, handle: (ch, fn) => { invoke[ch] = fn; } },
    BrowserWindow: BrowserWindow, Menu: inert, dialog: inert, protocol: inert, session: inert, shell: inert,
    screen: inert, systemPreferences: inert, nativeTheme: { themeSource: "system" },
    safeStorage: {
      isEncryptionAvailable: () => true,
      encryptString: s => Buffer.from(Buffer.from(String(s), "utf8").map(b => b ^ 0x5a)),
      decryptString: b => Buffer.from(Buffer.from(b).map(x => x ^ 0x5a)).toString("utf8"),
    },
    net: { request: () => { netHits++; return inert; },
      fetch: () => { netHits++; return Promise.reject(new Error("no network in the link-handler leg")); } },
  };
  const quiet = {
    log: s => said.push(String(s)), error: s => said.push("ERR " + String(s)), warn: s => said.push("WARN " + String(s)),
    info: s => said.push("INFO " + String(s)), debug: s => said.push("DEBUG " + String(s)),
  };
  const src = typeof o.src === "string" ? o.src : shellText(MAIN);
  const api = new Function("require", "__dirname", "__filename", "module", "exports", "console", shellMain(src + TAIL))(
    shellRequire(n => (n === "electron" ? electron : nodeRequire(n)), path.join(APP, "shell"), src, { console: quiet }),
    path.join(APP, "shell"), path.join(APP, "shell", "main.js"), { exports: {} }, {}, quiet);
  /* The page's side of the channel the shell answers on: an event from the engine's own frame, as fromEngine reads it. */
  const ask = (ch, ...args) => Promise.resolve(invoke[ch]({ sender: { id: 1, once: noop }, senderFrame: ENGINE_FRAME }, ...args));
  return { api, said, ons, registered, sent, win, ud, desk, netHits: () => netHits, windows: () => windows,
    ask, join: (op, file, name, check) => ask("etiuda:team-join", op, file, name, check) };
}

const FS_IO = ["statSync", "lstatSync", "readFileSync", "writeFileSync", "appendFileSync", "mkdirSync", "mkdtempSync",
  "openSync", "readdirSync", "unlinkSync", "rmdirSync", "rmSync", "copyFileSync", "watch", "existsSync", "realpathSync",
  "readFile", "writeFile"];
function regCalls() {
  const c = regStand.calls;
  return c.export + c.query + c.other + c.machine + c.proxy + c.user + c.reached;
}
function ioDuring(fn) {
  const fsMod = nodeRequire("node:fs");
  const saved = {};
  let hits = 0;
  for (const n of FS_IO) {
    if (typeof fsMod[n] !== "function") continue;
    saved[n] = fsMod[n];
    fsMod[n] = function () { hits++; return saved[n].apply(this, arguments); };
  }
  const reg0 = regCalls();
  let result = null, err = null;
  try { result = fn(); }
  catch (e) { err = e; }
  finally { for (const n of Object.keys(saved)) fsMod[n] = saved[n]; }
  return { hits, reg: regCalls() - reg0, result, err };
}
function hasBoth(lines, en, pl) {
  return lines.some(l => l.indexOf(en) >= 0 && l.indexOf(pl) >= 0);
}
function withArgv(argv, fn) {
  const prev = process.argv;
  process.argv = argv;
  try { return fn(); }
  finally { process.argv = prev; }
}
/* No harness marker of the shell's own (shell/main.js harnessLaunch) but the ones a leg sets itself. */
function bare(fn) {
  return withEnv("ETIUDA_TEST_OFFSCREEN", undefined, () => withEnv("ETIUDA_TEST_DEVTOOLS", undefined,
    () => withEnv("ETIUDA_TEST_DOCUMENTS", undefined, fn)));
}
function withEnv(name, value, fn) {
  const had = Object.prototype.hasOwnProperty.call(process.env, name);
  const prev = process.env[name];
  if (value === undefined) delete process.env[name];
  else process.env[name] = value;
  try { return fn(); }
  finally { if (had) process.env[name] = prev; else delete process.env[name]; }
}
function lift(tag, fn, file, replacement) {
  const target = file || MAIN;
  const beforeBytes = readCode(target);
  const digest = crypto.createHash("sha256").update(beforeBytes).digest("hex");
  let turned = false, detail = "plant line absent";
  try {
    const lines = beforeBytes.toString("utf8").split(/\n/);
    const at = lines.findIndex(l => l.indexOf(tag) >= 0);
    if (at >= 0) {
      if (typeof replacement === "string") lines.splice(at, 1, replacement);
      else lines.splice(at, 1);
      writeCode(target, lines.join("\n"));
      turned = fn(readCode(target).toString("utf8")) === true;
      detail = turned ? "the check lifted" : "the check still held";
    }
  } catch (e) {
    detail = e && e.message ? e.message : String(e);
  } finally {
    writeCode(target, beforeBytes);
  }
  const back = crypto.createHash("sha256").update(readCode(target)).digest("hex") === digest;
  return { turned, back, detail };
}
async function liftAsync(tag, fn, file, replacement) {
  const target = file || MAIN;
  const beforeBytes = readCode(target);
  const digest = crypto.createHash("sha256").update(beforeBytes).digest("hex");
  let turned = false, detail = "plant line absent";
  try {
    const lines = beforeBytes.toString("utf8").split(/\n/);
    const at = lines.findIndex(l => l.indexOf(tag) >= 0);
    if (at >= 0) {
      if (typeof replacement === "string") lines.splice(at, 1, replacement);
      else lines.splice(at, 1);
      writeCode(target, lines.join("\n"));
      turned = (await fn(readCode(target).toString("utf8"))) === true;
      detail = turned ? "the check lifted" : "the check still held";
    }
  } catch (e) {
    detail = e && e.message ? e.message : String(e);
  } finally {
    writeCode(target, beforeBytes);
  }
  const back = crypto.createHash("sha256").update(readCode(target)).digest("hex") === digest;
  return { turned, back, detail };
}

const hex = n => crypto.randomBytes(n).toString("hex");
/* A relay team's lead key id is the one Studio makes of its public half, as the relay requires of it (relay/core.cjs leadKeyMatches). */
const studioIdOf = pub => "studio-" + crypto.createHash("sha256").update(Buffer.from(pub, "hex")).digest("hex").slice(0, 16);
function relayDoc() {
  const pub = hex(32);
  return {
    team: "t-" + hex(8), secret: hex(16),
    lead: { keyId: studioIdOf(pub), public: pub, name: LEAD },
    relay: { rt: hex(16), url: RELAY_URL, token: hex(32), inv: hex(16) },
  };
}
function pack(doc) { return Buffer.from(JSON.stringify(doc)).toString("base64url"); }

try {
  const doc = relayDoc();
  const token = doc.relay.token;
  const b64 = pack(doc);
  const exactArg = "etiuda:join#" + b64;
  const fullUrl = "https://etiuda.dev/join#" + b64;
  const doubleArg = "etiuda:join#etiuda:join#" + b64;
  const folder = process.platform === "win32" ? "C:\\LampShare\\team" : "/lamp-share/team";
  const folderDoc = relayDoc();
  delete folderDoc.relay;
  folderDoc.folder = folder;
  const folderArg = "etiuda:join#" + pack(folderDoc);
  const longArg = "etiuda:join#" + "A".repeat(8193 - "etiuda:join#".length);
  const edgeArg = "etiuda:join#" + "A".repeat(8192 - "etiuda:join#".length);
  const lamp = path.join(LAB, "lamp.ec");
  fs.writeFileSync(lamp, "lamp\n", "utf8");

  let api = null, said = [], ud = "", deskBefore = "", loadError = "";
  try {
    const L = loadShell({ lock: false });
    api = L.api; said = L.said; ud = L.ud; deskBefore = fs.readFileSync(path.join(ud, "desk.json"), "utf8");
  } catch (e) {
    loadError = e && e.stack ? e.stack.split("\n")[0] : String(e);
    console.log("  LOAD " + loadError);
  }
  const deskNow = () => { try { return fs.readFileSync(path.join(ud, "desk.json"), "utf8"); } catch { return ""; } };
  function refused(arg) {
    const snap = said.length;
    const run = ioDuring(() => (api && api.acceptLink ? api.acceptLink(arg) : null));
    return { run, lines: said.slice(snap) };
  }

  const classified = ioDuring(() => (api && api.linkFromArg ? api.linkFromArg(exactArg) : null));
  const opened = api && api.acceptLink ? api.acceptLink(exactArg) : null;
  const mirror = ud ? path.join(ud, "relay", doc.relay.rt) : "";
  check(classified.hits === 0 && classified.reg === 0 && !classified.err
    && classified.result && classified.result.text === "etiuda-join:" + b64
    && classified.result.parsed && classified.result.parsed.relay && classified.result.parsed.relay.url === RELAY_URL
    && opened && opened.confirm === true && opened.text === "etiuda-join:" + b64
    && opened.offer && opened.offer.lead === LEAD && opened.offer.relay === HOST
    && deskNow() === deskBefore && deskNow().indexOf(token) < 0 && !(mirror && fs.existsSync(mirror))
    && said.join("\n").indexOf(token) < 0,
    "3h1 only etiuda:join# and a relay invitation reaches the confirm, the token unspent, the read doing no I/O ("
    + classified.hits + " fs, " + classified.reg + " reg)" + (loadError ? " load: " + loadError : ""));

  const full = refused(fullUrl);
  check(full.run.hits === 0 && full.run.reg === 0 && !full.run.err && full.run.result && full.run.result.confirm !== true
    && full.run.result.refused === LINK_FORM && hasBoth(full.lines, LINK_FORM, LINK_FORM_PL) && deskNow() === deskBefore,
    "3h2 the full URL is refused and said, with no I/O and the token unspent (" + full.run.hits + " fs, " + full.run.reg + " reg)");

  const wrapped = refused(doubleArg);
  check(wrapped.run.hits === 0 && wrapped.run.reg === 0 && !wrapped.run.err && wrapped.run.result && wrapped.run.result.confirm !== true
    && wrapped.run.result.refused === LINK_FORM && hasBoth(wrapped.lines, LINK_FORM, LINK_FORM_PL) && deskNow() === deskBefore,
    "3h3 a double-wrapped form is refused and said, with no I/O and the token unspent (" + wrapped.run.hits + " fs, " + wrapped.run.reg + " reg)");

  const over = refused(longArg);
  const edge = refused(edgeArg);
  check(longArg.length === 8193 && edgeArg.length === 8192
    && over.run.hits === 0 && over.run.reg === 0 && !over.run.err && over.run.result && over.run.result.confirm !== true
    && over.run.result.refused === LINK_LONG && hasBoth(over.lines, LINK_LONG, LINK_LONG_PL)
    && edge.run.hits === 0 && edge.run.reg === 0 && edge.run.result && edge.run.result.confirm !== true
    && edge.run.result.refused !== LINK_LONG && deskNow() === deskBefore,
    "3h4 8193 characters are refused as too long and 8192 is not that refusal, with no I/O (" + over.run.hits + " fs, " + over.run.reg + " reg)");

  const folded = refused(folderArg);
  check(folded.run.hits === 0 && folded.run.reg === 0 && !folded.run.err && folded.run.result && folded.run.result.confirm !== true
    && folded.run.result.refused === LINK_FORM && hasBoth(folded.lines, LINK_FORM, LINK_FORM_PL) && deskNow() === deskBefore,
    "3h5 a folder document is refused as no invitation, with the form sentence (P2: was the folder sentence, \"A folder invitation is pasted in Etiuda, not opened from a link.\", gone with the paste), with no I/O and the token unspent ("
    + folded.run.hits + " fs, " + folded.run.reg + " reg)");

  let etiudaStats = 0;
  const fsMod = nodeRequire("node:fs");
  const origStat = fsMod.statSync;
  fsMod.statSync = function (p) {
    if (String(p).slice(0, 7).toLowerCase() === "etiuda:") etiudaStats++;
    return origStat.apply(this, arguments);
  };
  let resolved = "";
  try { resolved = api && api.ecFromArgv ? api.ecFromArgv(["Etiuda.exe", "etiuda:not-a-file.ec", "ETIUDA:also.ec", lamp]) : ""; }
  finally { fsMod.statSync = origStat; }
  const plain = api && api.linkFromArg ? api.linkFromArg(lamp) : "missing";
  check(etiudaStats === 0 && resolved === path.resolve(lamp) && plain === null,
    "3h6 an etiuda: argument is never read as a file (" + etiudaStats + " stat(s)), and a real catalog still resolves");

  let secondError = "";
  let handler = null, sent = [], said2 = [], ud2 = "", desk2 = "";
  try {
    const S = loadShell({ lock: true, register: () => true });
    handler = (S.ons["second-instance"] || [])[0] || null;
    sent = S.sent; said2 = S.said; ud2 = S.ud; desk2 = S.desk;
    S.api.bindWindow(S.win);
  } catch (e) { secondError = e && e.message ? e.message : String(e); }
  const snap2 = said2.length;
  const secondNo = ioDuring(() => (handler ? handler({}, ["Etiuda.exe", fullUrl]) : null));
  const saidNoLines = said2.slice(snap2);
  const beforeSent = sent.length;
  if (handler) handler({}, ["Etiuda.exe", exactArg]);
  const offered = sent.slice(beforeSent).filter(m => m[0] === "etiuda:team-join" && m[1] && m[1].offer && m[1].offer.relay === HOST && m[1].offer.lead === LEAD);
  const desk2Now = () => { try { return fs.readFileSync(path.join(ud2, "desk.json"), "utf8"); } catch { return ""; } };
  check(!!handler && secondNo.hits === 0 && secondNo.reg === 0 && hasBoth(saidNoLines, LINK_FORM, LINK_FORM_PL)
    && offered.length === 1 && desk2Now() === desk2 && desk2Now().indexOf(token) < 0 && !secondError,
    "3h7 a second launch hands the link to the running desk and a refused one is said with no I/O ("
    + secondNo.hits + " fs, " + offered.length + " confirm(s))" + (secondError ? " " + secondError : ""));

  function regLine(L) {
    const n = L.registered.length;
    const scheme = n && L.registered[0] ? String(L.registered[0][0]) : "";
    const argc = n && L.registered[0] ? L.registered[0].length : 0;
    const saidNo = L.said.some(l => l.indexOf(WIN_LOG) >= 0);
    return n + ":" + scheme + ":" + argc + ":" + saidNo;
  }
  let packedNo = "", packedYes = "", loose = "", harness = "", regError = "";
  try {
    const no = bare(() => loadShell({ lock: true, packaged: true, register: () => false }));
    const yes = bare(() => loadShell({ lock: true, packaged: true, register: () => true }));
    const dev = bare(() => loadShell({ lock: true, packaged: false, register: () => true }));
    const lab = loadShell({ lock: true, packaged: true, register: () => true });
    packedNo = regLine(no);
    packedYes = regLine(yes);
    loose = regLine(dev);
    harness = regLine(lab);
  } catch (e) { regError = e && e.message ? e.message : String(e); }
  const quiet = "0::0:false";
  const winOk = process.platform === "win32"
    ? packedNo === "1:etiuda:1:true" && packedYes === "1:etiuda:1:false" && loose === quiet && harness === quiet
    : packedNo === quiet && packedYes === quiet && loose === quiet && harness === quiet;
  /* Any harness launch carries --user-data-dir (the door refuses one without), and that alone keeps the scheme. */
  let udd = "", uddError = "";
  try { udd = regLine(bare(() => withArgv(process.argv.concat(["--user-data-dir=" + path.join(LAB, "udd")]), () => loadShell({ lock: true, packaged: true, register: () => true })))); }
  catch (e) { uddError = e && e.message ? e.message : String(e); }
  check(udd === "0::0:false" && !uddError && (process.platform !== "win32" || packedYes === "1:etiuda:1:false"),
    "3h8u a packaged start carrying --user-data-dir, no test variable set, asks for no scheme where the bare packaged start asks once ("
    + udd + " / " + packedYes + ")" + (uddError ? " " + uddError : ""));
  check(winOk && !regError, "3h8 a packaged start asks once to open etiuda:, an unpackaged start does not, and a packaged start under the harness does not ("
    + process.platform + ", " + packedNo + " / " + packedYes + " / " + loose + " / " + harness + ")"
    + (regError ? " " + regError : ""));

  /* The installer legs' build (tools/test-identity.cjs) marks its package.json and must take no scheme of the desk's;
     3h8's packaged start, unmarked, is the control that asks once. */
  let marked = "", markError = "";
  const markFile = path.join(APP, "package.json");
  try {
    fs.mkdirSync(APP, { recursive: true });
    fs.writeFileSync(markFile, JSON.stringify({ name: "etiuda-qa", etiudaTestBuild: "app.etiuda.desktop.qa" }));
    marked = regLine(withEnv("ETIUDA_TEST_DOCUMENTS", undefined, () => loadShell({ lock: true, packaged: true, register: () => true })));
  } catch (e) { markError = e && e.message ? e.message : String(e); }
  finally { fs.rmSync(markFile, { force: true }); }
  check(marked === quiet && !markError && !fs.existsSync(markFile) && (process.platform !== "win32" || packedYes === "1:etiuda:1:false"),
    "3h8t a packaged start of the test build, its package.json marked, asks for no scheme where the unmarked one asks once ("
    + marked + " / " + packedYes + ")" + (markError ? " " + markError : ""));

  const packPlant = lift("plant:link-pack", src => {
    const dev = bare(() => loadShell({ lock: true, packaged: false, register: () => true, src: src }));
    return process.platform === "win32" && dev.registered.length === 1;
  });
  const packLine = packPlant.detail !== "plant line absent";
  check(packPlant.back && (process.platform === "win32" ? packPlant.turned : packLine),
    "3he lifting plant:link-pack lets an unpackaged start register etiuda:, and the file is put back: "
    + packPlant.detail + ", sha " + (packPlant.back ? "restored" : "differs"));

  function formRefused(arg) {
    const r = refused(arg);
    return !!(r.run && r.run.result && r.run.result.confirm !== true && r.run.result.refused === LINK_FORM
      && hasBoth(r.lines, LINK_FORM, LINK_FORM_PL) && r.run.hits === 0 && r.run.reg === 0);
  }
  let padded = "", slashed = "";
  for (let i = 0; i < 40 && (padded.indexOf("+") < 0 || slashed.indexOf("/") < 0); i++) {
    const plusDoc = relayDoc(); plusDoc.lead.name = "Nia " + "~".repeat(12);
    const slashDoc = relayDoc(); slashDoc.lead.name = "Nia " + "?".repeat(12);
    const pb = Buffer.from(JSON.stringify(plusDoc)).toString("base64");
    const sb = Buffer.from(JSON.stringify(slashDoc)).toString("base64");
    if (padded.indexOf("+") < 0 && pb.indexOf("+") >= 0) padded = pb;
    if (slashed.indexOf("/") < 0 && sb.indexOf("/") >= 0) slashed = sb;
  }
  const equals = Buffer.from(JSON.stringify(doc)).toString("base64");
  const newlineArg = exactArg + "\n";
  const badAlphabet = formRefused("etiuda:join#" + padded) && padded.indexOf("+") >= 0
    && formRefused("etiuda:join#" + slashed) && slashed.indexOf("/") >= 0
    && formRefused("etiuda:join#" + equals) && equals.indexOf("=") >= 0
    && formRefused(newlineArg);
  const b64Plant = lift("plant:link-b64", src => {
    const L = loadShell({ lock: false, src: src });
    const a = L.api.acceptLink("etiuda:join#" + equals);
    const n = L.api.acceptLink(newlineArg);
    return !!(a && a.confirm === true && a.offer && a.offer.relay === HOST && n && n.confirm === true && n.offer && n.offer.relay === HOST);
  });
  check(badAlphabet && b64Plant.turned && b64Plant.back,
    "3hf a payload with +, / or = padding, or a trailing newline, is refused, and lifting plant:link-b64 lets it through: "
    + (padded.indexOf("+") >= 0) + "/" + (slashed.indexOf("/") >= 0) + "/" + (equals.indexOf("=") >= 0) + ", "
    + b64Plant.detail + ", sha " + (b64Plant.back ? "restored" : "differs"));

  const pasteArg = "etiuda-join:" + b64;
  const pasted = refused(pasteArg);
  const pasteOk = formRefused(pasteArg) && pasted.run.hits === 0;
  const pastePlant = lift("plant:link-paste", src => {
    const L = loadShell({ lock: false, src: src });
    const snap = L.said.length;
    const a = L.api.acceptLink(pasteArg);
    return (!a || a.confirm !== true) && !hasBoth(L.said.slice(snap), LINK_FORM, LINK_FORM_PL);
  });
  check(pasteOk && pastePlant.turned && pastePlant.back,
    "3hg an etiuda-join: argument is refused and said, and lifting plant:link-paste drops that refusal: "
    + pastePlant.detail + ", sha " + (pastePlant.back ? "restored" : "differs"));

  const otherPub = "ab".repeat(32);
  const pinned = loadShell({ lock: false, pins: { [doc.team]: { keyId: "other-quay", public: otherPub } } });
  const pinSnap = pinned.sent.length;
  const pinAns = pinned.api.acceptLink(exactArg);
  const pinOffers = pinned.sent.slice(pinSnap).filter(m => m[1] && m[1].offer);
  const pinOk = doc.lead.public !== otherPub && pinAns && pinAns.confirm !== true && pinOffers.length === 0;
  const offerPlant = lift("plant:link-offer", src => {
    const L = loadShell({ lock: false, pins: { [doc.team]: { keyId: "other-quay", public: otherPub } }, src: src });
    const a = L.api.acceptLink(exactArg);
    return !!(a && a.confirm === true);
  });
  check(pinOk && offerPlant.turned && offerPlant.back,
    "3hh a link readInvite refuses gives no confirm and sends no offer, and lifting plant:link-offer confirms: "
    + (pinAns && pinAns.refused) + ", offers " + pinOffers.length + ", " + offerPlant.detail
    + ", sha " + (offerPlant.back ? "restored" : "differs"));

  const early = withArgv(["Etiuda.exe", fullUrl], () => loadShell({ lock: true, packaged: true }));
  const earlyOffers = early.sent.filter(m => m[1] && m[1].offer);
  const earlyOk = early.windows() === 0 && earlyOffers.length === 0 && hasBoth(early.said, LINK_FORM, LINK_FORM_PL);
  const earlyPlant = lift("plant:link-early", src => {
    const L = withArgv(["Etiuda.exe", fullUrl], () => loadShell({ lock: true, packaged: true, src: src }));
    return L.windows() === 0 && !hasBoth(L.said, LINK_FORM, LINK_FORM_PL);
  });
  check(earlyOk && earlyPlant.turned && earlyPlant.back,
    "3hi a refused link in argv is said before any window exists, and lifting plant:link-early says nothing: windows "
    + early.windows() + ", " + earlyPlant.detail + ", sha " + (earlyPlant.back ? "restored" : "differs"));

  const heldLoad = withArgv(["Etiuda.exe", exactArg], () => loadShell({ lock: true, packaged: true }));
  heldLoad.api.bindWindow(heldLoad.win);
  const beforeHold = heldLoad.sent.length;
  const netHold = heldLoad.netHits();
  heldLoad.api.handHeldLink(heldLoad.win);
  const heldOffers = heldLoad.sent.slice(beforeHold).filter(m => m[0] === "etiuda:team-join" && m[1] && m[1].offer && m[1].offer.relay === HOST && m[1].offer.lead === LEAD);
  const holdOk = beforeHold === 0 && heldOffers.length === 1 && heldLoad.netHits() === netHold && heldLoad.windows() === 0;
  const holdPlant = lift("plant:link-hold", src => {
    const L = withArgv(["Etiuda.exe", exactArg], () => loadShell({ lock: true, packaged: true, src: src }));
    L.api.bindWindow(L.win);
    const n = L.sent.length;
    L.api.handHeldLink(L.win);
    return L.sent.slice(n).filter(m => m[1] && m[1].offer).length === 0;
  });
  check(holdOk && holdPlant.turned && holdPlant.back,
    "3hj a good link in argv calls nothing until the load handler, then sends one offer, and lifting plant:link-hold sends none: sent before "
    + beforeHold + ", after " + heldOffers.length + ", " + holdPlant.detail + ", sha " + (holdPlant.back ? "restored" : "differs"));

  function createRegisters(src) {
    src = fileOf(src, "function createWindow(");
    const at = src.indexOf("function createWindow(");
    const end = src.indexOf("function routeTabChord(");
    if (at < 0 || end < at) return false;
    return src.slice(at, end).indexOf('on("did-finish-load", () => { handHeldLink(win); })') >= 0;
  }
  const registeredNow = createRegisters(shellText(MAIN));
  const loadPlant = lift("plant:link-load", src => !createRegisters(src));
  check(registeredNow && loadPlant.turned && loadPlant.back,
    "3hk createWindow registers the load handler that hands the held link, and lifting plant:link-load drops it: "
    + loadPlant.detail + ", sha " + (loadPlant.back ? "restored" : "differs"));

  const quietSecond = loadShell({ lock: true, packaged: true });
  const secondHandler = (quietSecond.ons["second-instance"] || [])[0] || null;
  if (secondHandler) secondHandler({}, ["Etiuda.exe", exactArg]);
  const midOffers = quietSecond.sent.filter(m => m[1] && m[1].offer);
  quietSecond.api.bindWindow(quietSecond.win);
  quietSecond.api.handHeldLink(quietSecond.win);
  const lateOffers = quietSecond.sent.filter(m => m[0] === "etiuda:team-join" && m[1] && m[1].offer && m[1].offer.lead === LEAD && m[1].offer.relay === HOST);
  const pendingOk = !!secondHandler && midOffers.length === 0 && lateOffers.length === 1;
  const pendingPlant = lift("plant:link-pending", src => {
    const L = loadShell({ lock: true, packaged: true, src: src });
    const h = (L.ons["second-instance"] || [])[0];
    if (h) h({}, ["Etiuda.exe", exactArg]);
    L.api.bindWindow(L.win);
    L.api.handHeldLink(L.win);
    return L.sent.filter(m => m[1] && m[1].offer).length === 0;
  });
  check(pendingOk && pendingPlant.turned && pendingPlant.back,
    "3hl a second-instance link with no window is sent once the page loads, and lifting plant:link-pending sends none: mid "
    + midOffers.length + ", later " + lateOffers.length + ", " + pendingPlant.detail + ", sha " + (pendingPlant.back ? "restored" : "differs"));

  const PROTOCOLS = [{ name: "Etiuda", schemes: ["etiuda"] }];
  function protocolsMatch() {
    const file = path.join(ROOT, "electron-builder.js");
    const key = nodeRequire.resolve(file);
    delete nodeRequire.cache[key];
    let cfg = null;
    try { cfg = nodeRequire(file); }
    catch (e) { return false; }
    return JSON.stringify(cfg && cfg.protocols) === JSON.stringify(PROTOCOLS);
  }
  const protocolsNow = protocolsMatch();
  const protocolsPlant = lift("plant:link-protocols", () => {
    const file = path.join(ROOT, "electron-builder.js");
    const key = nodeRequire.resolve(file);
    delete nodeRequire.cache[key];
    let cfg = null;
    try { cfg = nodeRequire(file); }
    catch (e) { return false; }
    return JSON.stringify(cfg && cfg.protocols) !== JSON.stringify(PROTOCOLS);
  }, path.join(ROOT, "electron-builder.js"));
  check(protocolsNow && protocolsPlant.turned && protocolsPlant.back,
    "3h9 electron-builder.js protocols deep-compare to [{name:\"Etiuda\", schemes:[\"etiuda\"]}], and lifting plant:link-protocols drops the compare: "
    + protocolsPlant.detail + ", sha " + (protocolsPlant.back ? "restored" : "differs"));

  /* The first day's F6: the Windows installer registers etiuda: at install, the three values
     app.setAsDefaultProtocolClient("etiuda") writes at the desk's first start, where the install mode writes (SHELL_CONTEXT, HKLM
     for all users and HKCU for one), and takes the key away at uninstall, from there and from HKCU, while it still opens this desk;
     no line of it names HKLM outright. Read from the NSIS script, as makensis takes it. */
  const NSH = path.join(ROOT, "shell", "installer.nsh");
  const OPEN_CMD = "`\"$INSTDIR\\${APP_EXECUTABLE_FILENAME}\" \"%1\"`";
  const LINK_WRITES = ["WriteRegStr SHELL_CONTEXT \"Software\\Classes\\etiuda\" \"\" \"URL:etiuda\"",
    "WriteRegStr SHELL_CONTEXT \"Software\\Classes\\etiuda\" \"URL Protocol\" \"\"",
    "WriteRegStr SHELL_CONTEXT \"Software\\Classes\\etiuda\\shell\\open\\command\" \"\" " + OPEN_CMD];
  function linkInNsh(src, mainSrc) {
    const body = name => (new RegExp("!macro " + name + "\\r?\\n([\\s\\S]*?)!macroend").exec(src) || [])[1] || "";
    const bare = l => l.trim().replace(/\s+[#;][^"'`]*$/, "");
    const regLines = s => s.split(/\r?\n/).map(bare).filter(l => /^(Write|Delete|Read)Reg/.test(l));
    const ins = body("customInstall"), un = body("customUnInstall");
    const deskOnly = (s, macro) => Array.from(s.matchAll(new RegExp("!ifmacrodef " + macro + "\\r?\\n([\\s\\S]*?)!endif", "g")), m => m[1]).join("\n");
    const wrote = regLines(deskOnly(ins, "registerFileAssociations")).filter(l => /\\etiuda/.test(l));
    const unBody = deskOnly(un, "unregisterFileAssociations").split(/\r?\n/).map(bare);
    const takes = hive => {
      const read = unBody.indexOf("ReadRegStr $0 " + hive + " \"Software\\Classes\\etiuda\\shell\\open\\command\" \"\"");
      const when = unBody.indexOf("${If} $0 == " + OPEN_CMD, read);
      const del = unBody.indexOf("DeleteRegKey " + hive + " \"Software\\Classes\\etiuda\"", when);
      const end = unBody.indexOf("${EndIf}", when);
      return read >= 0 && when > read && del > when && end > del;
    };
    const everyLink = regLines(src).filter(l => /Classes\\etiuda(\\|")/.test(l));
    return {
      install: JSON.stringify(wrote) === JSON.stringify(LINK_WRITES),
      uninstall: takes("SHELL_CONTEXT") && takes("HKCU"),
      hkcu: everyLink.length >= 7 && everyLink.every(l => /^\w+ (\$\d+ )?(HKCU|SHELL_CONTEXT) "/.test(l)),
      sameAsDesk: /app\.setAsDefaultProtocolClient\("etiuda"\)/.test(mainSrc),
    };
  }
  const nshNow = linkInNsh(fs.readFileSync(NSH, "utf8"), shellText(MAIN));
  check(nshNow.install && nshNow.uninstall && nshNow.hkcu && nshNow.sameAsDesk,
    "987p the desk's installer writes etiuda: where the install mode writes, the three values registerEtiudaLink's call writes, and takes the"
    + " key at uninstall from there and from HKCU only while it opens this desk, no line of it naming HKLM, in the desk's build alone: " + JSON.stringify(nshNow));
  const nshPlants = ["plant:f6-link-name", "plant:f6-link-flag", "plant:f6-link-open", "plant:f6-link-gone"].map(tag => {
    const r = lift(tag, src => { const v = linkInNsh(src, shellText(MAIN)); return !(v.install && v.uninstall); }, NSH);
    return tag + " " + (r.turned ? "turned" : r.detail) + (r.back ? "" : ", sha differs");
  });
  check(nshPlants.every(p => / turned$/.test(p)),
    "987q lifting any of the installer's link lines, plant:f6-link-name, -flag, -open or -gone, turns 987p red, and the script is put back: "
    + nshPlants.join("; "));

  const legsFile = path.join(ROOT, "tools", "ci-legs.mjs");
  const legLine = '{ id: "link-handler", args: ["tests/link-handler.mjs"], where: "linux-ok" }';
  function linkLegNamed(src) {
    const at = src.indexOf('{ id: "team-join"');
    const next = src.indexOf('{ id: "desk-ipc"');
    return at >= 0 && next > at && src.slice(at, next).indexOf(legLine) >= 0;
  }
  const legsNow = linkLegNamed(fs.readFileSync(legsFile, "utf8"));
  const legsPlant = lift("plant:link-leg", src => !linkLegNamed(src), legsFile);
  check(legsNow && legsPlant.turned && legsPlant.back,
    "3hm tools/ci-legs.mjs names link-handler beside team-join, and lifting plant:link-leg drops it: "
    + (legsNow ? "named" : "unnamed") + ", " + legsPlant.detail + ", sha " + (legsPlant.back ? "restored" : "differs"));

  const formPlant = lift("plant:link-form", src => {
    const L = loadShell({ lock: false, src });
    const a = L.api.acceptLink(fullUrl), b = L.api.acceptLink(doubleArg);
    return !!(a && a.confirm === true && a.offer && a.offer.relay === HOST && b && b.confirm === true && b.offer && b.offer.relay === HOST);
  });
  check(formPlant.turned && formPlant.back, "3ha lifting plant:link-form lets the full URL and the double-wrapped form reach the confirm, and the file is put back: "
    + formPlant.detail + ", sha " + (formPlant.back ? "restored" : "differs"));

  const capPlant = lift("plant:link-cap", src => {
    const L = loadShell({ lock: false, src });
    const run = ioDuring(() => L.api.acceptLink(longArg));
    const lines = L.said;
    return run.hits === 0 && run.reg === 0 && !(run.result && run.result.confirm) && !hasBoth(lines, LINK_LONG, LINK_LONG_PL);
  });
  check(capPlant.turned && capPlant.back, "3hb lifting plant:link-cap drops the length sentence and still does not confirm, and the file is put back: "
    + capPlant.detail + ", sha " + (capPlant.back ? "restored" : "differs"));

  /* RETIRED, P2: 3hc, "lifting plant:link-folder lets a folder document reach the confirm"; the branch and its sentence left the shell with the paste, and a folder document reads as null (fjg4 holds it). */

  const filePlant = lift("plant:link-file", src => {
    let n = 0;
    const live = nodeRequire("node:fs");
    const orig = live.statSync;
    live.statSync = function (p) {
      if (String(p).slice(0, 7).toLowerCase() === "etiuda:") n++;
      return orig.apply(this, arguments);
    };
    try {
      const L = loadShell({ lock: false, src });
      L.api.ecFromArgv(["Etiuda.exe", "etiuda:not-a-file.ec"]);
      return n >= 1;
    } finally { live.statSync = orig; }
  });
  check(filePlant.turned && filePlant.back, "3hd lifting plant:link-file reads an etiuda: argument as a file, and the file is put back: "
    + filePlant.detail + ", sha " + (filePlant.back ? "restored" : "differs"));

  /* A readable invitation that names no team this desk can be offered (here a team whose lead's key is pinned to another)
     is its own refusal: its own two sentences on the console and to the page, nothing sent, the link held before it let go.
     Pasting is not offered for it, because a pasted invitation fails the same way. */
  const otherArg = "etiuda:join#" + pack(relayDoc());
  function noTeamRun(src) {
    const L = loadShell({ lock: false, pins: { [doc.team]: { keyId: "other-quay", public: otherPub } }, src: src });
    L.api.bindWindow(L.win);
    const first = L.api.acceptLink(otherArg);
    const heldBefore = L.api.heldText();
    const said0 = L.said.length, sent0 = L.sent.length, net0 = L.netHits();
    const ans = L.api.acceptLink(exactArg);
    const lines = L.said.slice(said0);
    const sentNow = L.sent.slice(sent0);
    const views = sentNow.filter(m => m[0] === "etiuda:team-join");
    const refusal = views.length === 1 && views[0][1] && views[0][1].linkRefusal ? views[0][1] : null;
    const held = L.api.heldView();
    const mirror = path.join(L.ud, "relay", doc.relay.rt);
    const ok = !!(first && first.confirm === true && heldBefore === first.text
      && ans && ans.confirm !== true && ans.refused === LINK_NO_TEAM && ans.said === LINK_NO_TEAM
      && hasBoth(lines, LINK_NO_TEAM, LINK_NO_TEAM_PL) && !lines.some(l => l.indexOf(LINK_FORM) >= 0)
      && refusal && refusal.linkRefusal.en === LINK_NO_TEAM && refusal.linkRefusal.pl === LINK_NO_TEAM_PL
      && sentNow.length === 1 && L.api.heldText() === "" && held && held.linkRefusal && held.linkRefusal.en === LINK_NO_TEAM
      && L.netHits() === net0 && fs.readFileSync(path.join(L.ud, "desk.json"), "utf8") === L.desk && !fs.existsSync(mirror)
      && JSON.stringify([lines, sentNow]).indexOf(doc.relay.token) < 0);
    return { ok, refusal, answer: ans && ans.refused, sent: sentNow.length, held: heldBefore !== "" };
  }
  const noTeamNow = noTeamRun(undefined);
  let noPageOk = false, noPageNote = "page not reached";

  let pageOk = false, pageNote = "", pagePlant = { turned: false, back: false, detail: "not run" };
  try {
    globalThis.window = { addEventListener: noop, removeEventListener: noop };
    globalThis.document = {
      addEventListener: noop, removeEventListener: noop,
      getElementById: () => null, querySelector: () => null, querySelectorAll: () => [],
      body: { appendChild: noop, classList: { contains: () => false, add: noop, remove: noop } },
    };
    const pageOps = [];
    let pageTook = null;
    const cleanOffer = { sealed: null, join: null, leads: [], offer: { lead: LEAD, team: doc.team, relay: HOST, link: true } };
    window.E_HOST = {
      onTeamJoin: fn => { pageTook = fn; },
      teamJoin: (op, file) => {
        pageOps.push([op, String(file || "")]);
        if (op === "held") return Promise.resolve(cleanOffer);
        return Promise.resolve({ sealed: null, join: null, leads: [] });
      },
    };
    const mod = n => pathToFileURL(path.join(ROOT, "src", "modules", n)).href;
    const HK = await import(mod("hooks.js"));
    HK.hooks.render = noop;
    const TJ = await import(mod("team-join.js"));
    const ST = await import(mod("storage.js"));
    TJ.wireTeamJoin();
    await new Promise(r => setTimeout(r, 40));
    const html = TJ.teamJoinEmptyHtml();
    const yesBtn = (/<button[^>]*data-join="invite"[^>]*>/.exec(html) || [""])[0];
    /* Moved: it asked the confirm to show the team's id (doc.team), and the relay host (the confirm names a team by its name and never by its id, and no host). */
    const shown = html.indexOf(LEAD) >= 0 && html.indexOf(doc.team) < 0 && html.indexOf(HOST) < 0
      && !/data-join-check/.test(html) && yesBtn !== "" && !/ disabled/.test(yesBtn)
      && html.indexOf(token) < 0 && html.indexOf("etiuda-join:") < 0 && html.indexOf(b64) < 0;
    const askedHeld = pageOps.some(c => c[0] === "held");
    const beforeYes = pageOps.filter(c => c[0] === "link" || c[0] === "invite").length;
    const inviteBtn = { hasAttribute: a => a === "data-join", getAttribute: a => (a === "data-join" ? "invite" : null) };
    TJ.wireTeamJoinEmpty({ querySelectorAll: () => [inviteBtn] });
    await Promise.resolve(inviteBtn.onclick && inviteBtn.onclick());
    await new Promise(r => setTimeout(r, 20));
    const yesCall = pageOps.filter(c => c[0] === "link");
    const yesOk = beforeYes === 0 && yesCall.length === 1 && yesCall[0][1] === "";
    ST.lsSet("eUiLang", "en");
    if (pageTook) pageTook({ linkRefusal: { en: LINK_FORM, pl: LINK_FORM_PL } });
    const refusedEn = TJ.teamJoinEmptyHtml();
    ST.lsSet("eUiLang", "pl");
    const refusedPl = TJ.teamJoinEmptyHtml();
    ST.lsSet("eUiLang", "en");
    /* The card is html, so the sentence is found as the page escapes it (an apostrophe as &#39;). */
    const asHtml = x => x.replace(/'/g, "&#39;");
    const saidOk = refusedEn.indexOf(asHtml(LINK_FORM)) >= 0 && refusedPl.indexOf(LINK_FORM_PL) >= 0 && refusedPl.indexOf(asHtml(LINK_FORM)) < 0;
    const saidNote = saidOk ? "" : " (en " + (refusedEn.indexOf(asHtml(LINK_FORM)) >= 0) + ", pl " + (refusedPl.indexOf(LINK_FORM_PL) >= 0)
      + ", lang " + ST.lsGet("eUiLang") + ")";
    if (pageTook && noTeamNow.refusal) {
      pageTook(noTeamNow.refusal);
      ST.lsSet("eUiLang", "en");
      const noEn = TJ.teamJoinEmptyHtml();
      ST.lsSet("eUiLang", "pl");
      const noPl = TJ.teamJoinEmptyHtml();
      ST.lsSet("eUiLang", "en");
      noPageOk = noEn.indexOf(LINK_NO_TEAM) >= 0 && noPl.indexOf(LINK_NO_TEAM_PL) >= 0 && noPl.indexOf(LINK_NO_TEAM) < 0
        && noEn.indexOf(LINK_FORM) < 0 && !/data-join-paste/.test(noEn + noPl);
      noPageNote = "en " + (noEn.indexOf(LINK_NO_TEAM) >= 0) + ", pl " + (noPl.indexOf(LINK_NO_TEAM_PL) >= 0)
        + ", no paste box " + !/data-join-paste/.test(noEn + noPl);
    } else noPageNote = "the shell sent no refusal to the page";
    const desk = loadShell({ lock: false });
    desk.api.bindWindow(desk.win);
    const ans = desk.api.acceptLink(exactArg);
    const sentOffer = desk.sent.filter(m => m[0] === "etiuda:team-join" && m[1] && m[1].offer);
    const held = desk.api.heldView ? desk.api.heldView() : null;
    const payload = JSON.stringify(sentOffer) + JSON.stringify(held);
    const after = fs.readFileSync(path.join(desk.ud, "desk.json"), "utf8");
    const mirror = path.join(desk.ud, "relay", doc.relay.rt);
    const offer = sentOffer.length === 1 ? sentOffer[0][1].offer : null;
    const clean = !!(ans && ans.confirm === true && offer && offer.lead === LEAD && offer.team === doc.team
      && offer.relay === HOST && offer.link === true && !Object.prototype.hasOwnProperty.call(offer, "code")
      && held && held.offer && held.offer.link === true
      && payload.indexOf(token) < 0 && payload.indexOf(b64) < 0 && payload.indexOf("etiuda-join:") < 0
      && after === desk.desk && !fs.existsSync(mirror));
    pageOk = shown && askedHeld && yesOk && saidOk && clean;
    pageNote = "shown " + shown + ", held-ask " + askedHeld + ", yes " + yesCall.length + " before " + beforeYes
      + ", said " + saidOk + saidNote + ", clean " + clean;
    const pageFile = path.join(ROOT, "src", "modules", "team-join.js");
    pagePlant = await liftAsync("plant:link-page", async () => {
      const TJ2 = await import(mod("team-join.js") + "?plant=" + Date.now());
      window.E_HOST = {
        onTeamJoin: noop,
        teamJoin: (op) => (op === "held" ? Promise.resolve(cleanOffer) : Promise.resolve({ sealed: null, join: null, leads: [] })),
      };
      TJ2.wireTeamJoin();
      await new Promise(r => setTimeout(r, 40));
      const h = TJ2.teamJoinEmptyHtml();
      return h.indexOf(LEAD) < 0 && h.indexOf("Join this team?") < 0;
    }, pageFile);
  } catch (e) {
    pageNote = e && e.stack ? e.stack.split("\n")[0] : String(e);
  }
  check(pageOk && pagePlant.turned && pagePlant.back,
    "3hn the page shows the link's confirm and its refusal, and yes names the held link without the secret: "
    + pageNote + ", " + pagePlant.detail + ", sha " + (pagePlant.back ? "restored" : "differs"));

  const noTeamPlant = lift("plant:link-offer", src => !noTeamRun(src).ok, MAIN,
    "  if (!view || !view.offer) return { refused: LINK_FORM, said: LINK_FORM };");
  check(noTeamNow.ok && noPageOk && noTeamPlant.turned && noTeamPlant.back,
    "3ho a readable invitation that names no team this desk can join is said in its own two sentences to the console and the page, nothing sent and the held link let go, "
    + "and putting back the old answer at plant:link-offer is heard: answer " + JSON.stringify(noTeamNow.answer) + ", page " + noPageNote
    + ", " + noTeamPlant.detail + ", sha " + (noTeamPlant.back ? "restored" : "differs"));

  /* One relay invitation, three roads in: pasted as etiuda-join:<payload>, pasted as https://etiuda.dev/join#<payload>, and opened
     by the link. It is judged by what it is and not by how it arrived: each shows the link's confirm (the lead, the team and the
     relay's host), asks no check code, sends nothing before yes and joins on yes. The page is the page's own module, a fresh copy
     for each run and wired to the shell through the real IPC: every call it makes reaches the shell's team-join handler and is
     written down, and a view the shell hands the window reaches the page's own onTeamJoin. A folder invitation keeps its code
     whatever it came by: the page asks it, and the shell refuses check on a wrong one and on none. Each question gets a desk of its
     own, so no answer rides on another's. The relay roads were red on 727539b (a pasted relay invitation was asked a code nobody
     could read out); the folder refusal was already there, and its plant shows it. */
  const pastedText = "etiuda-join:" + b64;
  const httpsText = "https://etiuda.dev/join#" + b64;
  const rightCode = api && api.inviteCode ? api.inviteCode(doc.secret, doc.lead.public) : "";
  const wrongCode = /^[0-9]{5}$/.test(rightCode) ? String((Number(rightCode) + 1) % 100000).padStart(5, "0") : "x";
  /* What the shell answered and what the desk now holds: a join is the team named in the desk's own file under this relay, and its mirror made. */
  function takenOf(L, ans) {
    let env = null;
    try { env = JSON.parse(fs.readFileSync(path.join(L.ud, "desk.json"), "utf8")); } catch (e) { env = null; }
    const kept = env && env.teamJoin ? env.teamJoin : null;
    return {
      refused: ans && typeof ans.refused === "string" ? ans.refused : "",
      kept: !!(kept && kept.team === doc.team && kept.invite && kept.invite.relay && kept.invite.relay.rt === doc.relay.rt),
      mirror: fs.existsSync(path.join(L.ud, "relay", doc.relay.rt)),
    };
  }
  const refusedCheck = r => r.refused === "check" && !r.kept && !r.mirror;
  const joinedClean = r => r.refused === "" && r.kept && r.mirror;
  const sayTaken = r => (r.refused ? "refused " + r.refused : r.kept && r.mirror ? "joined" : "nothing") + (r.kept && r.refused ? " (kept)" : "");
  /* A folder invitation naming a real folder of this lab, so a join that is let through is seen to be one. */
  const share = path.join(LAB, "share");
  fs.mkdirSync(share, { recursive: true });
  const shareDoc = relayDoc();
  delete shareDoc.relay;
  shareDoc.folder = share;
  const shareB64 = pack(shareDoc);
  const sharePasted = "etiuda-join:" + shareB64;
  const shareRight = api && api.inviteCode ? api.inviteCode(shareDoc.secret, shareDoc.lead.public) : "";
  const shareWrong = /^[0-9]{5}$/.test(shareRight) ? String((Number(shareRight) + 1) % 100000).padStart(5, "0") : "x";
  function takenFolder(L, ans) {
    let env = null;
    try { env = JSON.parse(fs.readFileSync(path.join(L.ud, "desk.json"), "utf8")); } catch (e) { env = null; }
    const kept = env && env.teamJoin ? env.teamJoin : null;
    return {
      refused: ans && typeof ans.refused === "string" ? ans.refused : "",
      kept: !!(kept && kept.team === shareDoc.team && kept.invite && kept.invite.folder === share),
      mirror: false,
    };
  }
  const joinedFolder = r => r.refused === "" && r.kept;
  const sayFolder = r => (r.refused ? "refused " + r.refused : r.kept ? "joined" : "nothing") + (r.kept && r.refused ? " (kept)" : "");

  const settle = () => new Promise(r => setTimeout(r, 25));
  const pageMod = n => pathToFileURL(path.join(ROOT, "src", "modules", n)).href;
  let pageCopies = 0;
  /* One road from the person's side. `how` is "paste" (the text typed in the paste box, then Continue) or "link" (the link already
     held by the shell and handed to the window). Answers the page's copy, its buttons as the page wires them, the calls it made,
     the confirm it painted and whether the shell had written or sent anything before yes. */
  async function pageRoad(L, how, text) {
    if (!globalThis.window) globalThis.window = { addEventListener: noop, removeEventListener: noop };
    if (!globalThis.document) globalThis.document = {
      addEventListener: noop, removeEventListener: noop,
      getElementById: () => null, querySelector: () => null, querySelectorAll: () => [],
      body: { appendChild: noop, classList: { contains: () => false, add: noop, remove: noop } },
    };
    const HK = await import(pageMod("hooks.js"));
    HK.hooks.render = noop;
    const calls = [];
    let took = null, pushed = null;
    window.E_HOST = {
      onTeamJoin: fn => { took = fn; },
      teamJoin: async (op, file, name, check) => {
        const ans = await L.join(op, file, name, check);
        calls.push({ op: op, file: String(file || ""), check: String(check || ""), ans: ans });
        return ans;
      },
    };
    const TJ = await import(pageMod("team-join.js") + "?road=" + (pageCopies++) + "-" + Date.now());
    const net0 = L.netHits();
    TJ.wireTeamJoin();
    await settle();
    const rootOf = els => ({ querySelectorAll: () => els });
    const press = async act => {
      const b = { hasAttribute: a => a === "data-join", getAttribute: a => (a === "data-join" ? act : null) };
      TJ.wireTeamJoinEmpty(rootOf([b]));
      if (b.onclick) await b.onclick();
      await settle();
    };
    const type = typed => {
      const c = { hasAttribute: a => a === "data-join-check", value: typed };
      TJ.wireTeamJoinEmpty(rootOf([c]));
      c.oninput();
    };
    if (how === "link") {
      L.api.acceptLink(text);
      pushed = L.sent.filter(m => m[0] === "etiuda:team-join").pop() || null;
      if (pushed && took) await took(pushed[1]);
      await settle();
    } else {
      TJ.openJoinPaste();
      const box = { hasAttribute: a => a === "data-join-paste", value: text };
      TJ.wireTeamJoinEmpty(rootOf([box]));
      box.oninput();
      await press("read");
    }
    const html = TJ.teamJoinEmptyHtml();
    const readCall = calls.filter(c => c.op === "read")[0] || null;
    const offerSeen = how === "link" ? (pushed && pushed[1] ? pushed[1].offer : null) : (readCall && readCall.ans ? readCall.ans.offer : null);
    const deskText = () => fs.readFileSync(path.join(L.ud, "desk.json"), "utf8");
    const quiet = !calls.some(c => c.op === "invite" || c.op === "link") && deskText() === L.desk
      && !fs.existsSync(path.join(L.ud, "relay", doc.relay.rt)) && L.netHits() === net0;
    return { TJ, press, type, calls, html, offerSeen, quiet,
      yesTag: (/<button[^>]*data-join="invite"[^>]*>/.exec(html) || [""])[0] };
  }
  /* A relay invitation by one road, to its yes. */
  async function relayRoad(src, how, text) {
    const L = loadShell({ lock: false, src: src });
    L.api.bindWindow(L.win);
    const r = await pageRoad(L, how, text);
    const html = r.html;
    /* Moved: it read "{LEAD} invites this desk to join the team through {HOST}.", "Team: <id>" and "Relay: {HOST}". The confirm now
       says who invites this account and through which host, and never the team's id. */
    const shown = html.indexOf(LEAD + " invites this account.") >= 0 && html.indexOf(HOST) < 0
      && html.indexOf(doc.team) < 0 && html.indexOf("Team: ") < 0 && html.indexOf("Relay: ") < 0
      && !/data-join-check/.test(html) && html.indexOf("Folder:") < 0 && html.indexOf("check code") < 0
      && r.yesTag !== "" && !/ disabled/.test(r.yesTag)
      && html.indexOf(token) < 0 && html.indexOf("etiuda-join:") < 0 && html.indexOf(b64) < 0;
    const o = r.offerSeen;
    const clean = !!(o && o.relay === HOST && o.lead === LEAD && o.team === doc.team
      && !Object.prototype.hasOwnProperty.call(o, "code") && !Object.prototype.hasOwnProperty.call(o, "folder"));
    await r.press("invite");
    const yes = r.calls.filter(c => c.op === "invite" || c.op === "link");
    const one = yes.length === 1 ? yes[0] : null;
    const sent = how === "link" ? !!one && one.op === "link" && one.file === "" && one.check === ""
      : !!one && one.op === "invite" && one.file === text && one.check === "";
    return { shown, clean, quiet: r.quiet, sent, taken: takenOf(L, one ? one.ans : null), ops: r.calls.map(c => c.op).join(","),
      letGo: r.TJ.inviteHeld().mode === "" };
  }
  const roadOk = r => r.shown && r.clean && r.quiet && r.sent && joinedClean(r.taken) && r.letGo;
  const sayRoad = r => (r.shown ? "confirm" : "no relay confirm") + (r.clean ? "" : ", offer carries a code or folder") + (r.quiet ? "" : ", not quiet")
    + (r.sent ? "" : ", yes not as wired") + ", " + sayTaken(r.taken) + (r.letGo ? "" : ", page holds it") + " [" + r.ops + "]";
  /* A folder invitation pasted: the page still asks the code (yes disabled until it matches), and the shell refuses check on
     none and on a wrong one, whatever the page sent. */
  async function folderRoad(src) {
    const L = loadShell({ lock: false, src: src });
    L.api.bindWindow(L.win);
    const r = await pageRoad(L, "paste", sharePasted);
    const asks = () => {
      const h = r.TJ.teamJoinEmptyHtml();
      const tag = (/<button[^>]*data-join="invite"[^>]*>/.exec(h) || [""])[0];
      return { box: /data-join-check/.test(h), disabled: / disabled/.test(tag), folder: h.indexOf("Folder: " + share) >= 0 };
    };
    const none = asks();
    r.type(shareWrong);
    const wrong = asks();
    r.type(shareRight);
    const right = asks();
    await r.press("invite");
    const yes = r.calls.filter(c => c.op === "invite");
    const page = none.box && none.disabled && none.folder && wrong.box && wrong.disabled && right.box && !right.disabled
      && yes.length === 1 && yes[0].check === shareRight;
    return { page, taken: takenFolder(L, yes.length ? yes[0].ans : null) };
  }
  async function folderIpc(src, typed) {
    const L = loadShell({ lock: false, src: src });
    L.api.bindWindow(L.win);
    return takenFolder(L, await L.join("invite", sharePasted, "Ola", typed));
  }
  /* P2: 3hp held three roads in (pasted as etiuda-join:, pasted as https://etiuda.dev/join#, opened by the link) and "a folder invitation keeps its code", with plant:folder-code
     and plant:paste-relay lifted to turn the folder and paste scenes. There is no paste box and no folder invitation now; the link road is the one road and plant:relay-offer the one plant. */
  const roadsNow = { link: await relayRoad(undefined, "link", exactArg) };
  const codeOk = roadOk(roadsNow.link);
  let offerLifted = "";
  const relayOfferPlant = await liftAsync("plant:relay-offer", async src => {
    const r = await relayRoad(src, "link", exactArg);
    offerLifted = sayRoad(r);
    return !r.clean;
  }, MAIN);
  check(codeOk && relayOfferPlant.turned && relayOfferPlant.back,
    "3hp a relay invitation opened by the link shows the link's confirm with no code box, sends nothing before yes and joins on yes, through the real IPC and the page's own invite act (P2: the pasted roads and the folder invitation's code are retired); link " + sayRoad(roadsNow.link)
    + "; taking out readInvite's clean relay offer at plant:relay-offer: " + relayOfferPlant.detail + " (" + offerLifted + "), sha " + (relayOfferPlant.back ? "restored" : "differs"));

  /* The person's Cancel on a link confirm. The shell lets the link go: the `held` answer then names no offer, the held text is empty,
     and a later `link` op is refused with nothing sent (no relay call, nothing to the page, the desk's file untouched, no mirror). */
  async function cancelRun(src) {
    const L = loadShell({ lock: false, src: src });
    L.api.bindWindow(L.win);
    const first = L.api.acceptLink(exactArg);
    const before = await L.join("held");
    const confirmed = !!(first && first.confirm === true && before && before.offer && before.offer.lead === LEAD
      && before.offer.relay === HOST && before.offer.team === doc.team && L.api.heldText() === first.text);
    const net0 = L.netHits(), sent0 = L.sent.length;
    const no = await L.join("link-no");
    const textAfter = L.api.heldText(), viewAfter = L.api.heldView();
    const after = await L.join("held");
    const yes = await L.join("link", "", "Ola");
    const taken = takenOf(L, yes);
    const viewGone = !!(no && !no.offer && viewAfter === null && after && !after.offer && !after.linkRefusal);
    const textGone = textAfter === "";
    const nothing = yes && yes.refused === "unread" && !taken.kept && !taken.mirror && L.netHits() === net0
      && L.sent.length === sent0 && fs.readFileSync(path.join(L.ud, "desk.json"), "utf8") === L.desk;
    const red = [confirmed ? "" : "no confirm to cancel", viewGone ? "" : "the held answer still names the offer",
      textGone ? "" : "the link's text stays held",
      nothing ? "" : "a later yes is not refused with nothing sent (" + sayTaken(taken) + ")"].filter(Boolean).join("; ");
    return { ok: confirmed && viewGone && textGone && !!nothing, red };
  }
  const cancelNow = await cancelRun(undefined);
  let redNo = "", redDecline = "";
  const noPlant = await liftAsync("plant:link-no", async src => { const r = await cancelRun(src); redNo = r.red; return !r.ok; }, MAIN,
    '  : op === "held" ? heldLinkAnswer() : op === "link" ? takeHeldLink(name) : joinView()));');
  const declinePlant = await liftAsync("plant:link-decline", async src => { const r = await cancelRun(src); redDecline = r.red; return !r.ok; }, MAIN);
  check(cancelNow.ok && noPlant.turned && noPlant.back && declinePlant.turned && declinePlant.back,
    "3hq the person's Cancel on a link confirm lets the link go in the shell, the held answer then names no offer and a link op is refused with nothing sent, "
    + "and taking out the link-no op at plant:link-no or declineHeldLink's heldLinkText = \"\" at plant:link-decline each undoes that: now "
    + (cancelNow.ok ? "held and let go" : cancelNow.red) + "; link-no out: " + noPlant.detail + " (" + redNo + "), sha " + (noPlant.back ? "restored" : "differs")
    + "; decline out: " + declinePlant.detail + " (" + redDecline + "), sha " + (declinePlant.back ? "restored" : "differs"));

  /* E3. The paste box reads https://etiuda.dev/join#<payload>, that host and that path and a base64url fragment, as the same
     invitation as etiuda-join:<payload> (what Studio's relay invitation link is); any other https address is not an invitation and is
     said as today's unreadable paste is. The cap is the pasted text's own 8192, as the other form's. Red on 727539b, where the https
     form was unreadable. The link handler's own refusal of the full URL stays 3h2. */
  const httpsOf = payload => "https://etiuda.dev/join#" + payload;
  /* A valid relay invitation padded with a field the reader ignores until its https form is `len` characters long. */
  function httpsOfLength(len) {
    const padded = relayDoc();
    for (let k = 0; k < 9000; k++) {
      padded.pad = "p".repeat(k);
      const payload = pack(padded);
      if (httpsOf(payload).length === len) return { url: httpsOf(payload), payload };
      if (httpsOf(payload).length > len) return null;
    }
    return null;
  }
  const capIn = httpsOfLength(8192), capOut = httpsOfLength(8194);
  const notInvitations = [
    ["another host", "https://etiuda.example/join#" + b64], ["a sub-domain", "https://www.etiuda.dev/join#" + b64],
    ["another path", "https://etiuda.dev/invite#" + b64], ["a deeper path", "https://etiuda.dev/join/#" + b64],
    ["a query", "https://etiuda.dev/join?x=1#" + b64], ["a port", "https://etiuda.dev:8443/join#" + b64],
    ["a user", "https://nia@etiuda.dev/join#" + b64], ["http", "http://etiuda.dev/join#" + b64],
    ["a padded fragment", httpsOf(b64 + "=")], ["a wrapped fragment", httpsOf(pastedText)], ["no fragment", "https://etiuda.dev/join"],
    ["an empty fragment", "https://etiuda.dev/join#"],
  ];
  async function pasteReads(src) {
    const L = loadShell({ lock: false, src: src });
    const read = text => L.join("read", text);
    const plainRelay = await read(pastedText), httpsRelay = await read(httpsText);
    const plainFolder = await read(sharePasted), httpsFolder = await read(httpsOf(shareB64));
    const same = !plainRelay.refused && !!plainRelay.offer && plainRelay.offer.relay === HOST && JSON.stringify(httpsRelay) === JSON.stringify(plainRelay)
      && plainFolder.refused === "unread" && !plainFolder.offer && httpsFolder.refused === "unread" && !httpsFolder.offer; /* P2: a folder invitation is no invitation, in either form */
    const spaced = await read("  \n" + httpsText + "\n ");
    const trimmed = !spaced.refused && JSON.stringify(spaced) === JSON.stringify(plainRelay);
    const wrong = [];
    for (const [name, text] of notInvitations) {
      const a = await read(text);
      if (!(a && a.refused === "unread" && !a.offer)) wrong.push(name);
    }
    const inA = capIn ? await read(capIn.url) : null, outA = capOut ? await read(capOut.url) : null;
    const outPlain = capOut ? await read("etiuda-join:" + capOut.payload) : null;
    const cap = !!(capIn && capOut && capIn.url.length === 8192 && capOut.url.length === 8194 && inA && !inA.refused && inA.offer
      && outA && outA.refused === "unread" && !outA.offer && outPlain && !outPlain.refused && outPlain.offer);
    return { same, trimmed, wrong, others: wrong.length === 0, cap };
  }
  const readsNow = await pasteReads(undefined);
  const httpsLift = await liftAsync("plant:paste-https", async src => !(await pasteReads(src)).same, MAIN);
  let hostLifted = "", capLifted = "";
  const hostLoose = await liftAsync("plant:paste-https", async src => {
    const r = await pasteReads(src);
    hostLifted = r.wrong.join(", ") || "none let in";
    return !r.others;
  }, MAIN, '  if (raw.length <= 8192 && /^https:\\/\\/[^#]*#[A-Za-z0-9_-]+$/.test(raw)) raw = "etiuda-join:" + raw.slice(raw.indexOf("#") + 1);');
  const capLoose = await liftAsync("plant:paste-https", async src => {
    const r = await pasteReads(src);
    capLifted = r.cap ? "the cap held" : "8194 read";
    return !r.cap;
  }, MAIN, '  if (raw.slice(0, page.length) === page && /^[A-Za-z0-9_-]+$/.test(raw.slice(page.length))) raw = "etiuda-join:" + raw.slice(page.length);');
  check(readsNow.same && readsNow.trimmed && readsNow.others && readsNow.cap
    && httpsLift.turned && httpsLift.back && hostLoose.turned && hostLoose.back && capLoose.turned && capLoose.back,
    "3hr https://etiuda.dev/join#<payload> pasted reads as the same invitation as etiuda-join:<payload> (a relay one; a folder one is unread in either form, P2: it was offered, trimmed as the other is, "
    + "8192 characters read and 8194 not), and an https address on another host or path, with a query, a port, a user, a padded or wrapped fragment, or http, is unreadable: "
    + "same " + readsNow.same + ", trimmed " + readsNow.trimmed + ", let in " + (readsNow.wrong.join(", ") || "none") + ", cap " + readsNow.cap
    + "; lifting the https line at plant:paste-https: " + httpsLift.detail + ", sha " + (httpsLift.back ? "restored" : "differs")
    + "; loosening its host and path there: " + hostLoose.detail + " (" + hostLifted + "), sha " + (hostLoose.back ? "restored" : "differs")
    + "; lifting its cap there: " + capLoose.detail + " (" + capLifted + "), sha " + (capLoose.back ? "restored" : "differs"));

  /* A crafted link: the genuine invitation with only its lead's public key replaced, the key id, the team, the relay, the token and
     the secret left as they were. Its link is refused in its own two sentences before any confirm, the same text pasted is refused at
     read and at yes, and nothing is pinned or written; the genuine link then shows its confirm and joins on yes, pinned under its own
     lead (3hs). */
  const crafted = JSON.parse(JSON.stringify(doc));
  crafted.lead.public = hex(32);
  const craftedArg = "etiuda:join#" + pack(crafted), craftedText = "etiuda-join:" + pack(crafted);
  async function craftedRun(src) {
    const L = loadShell({ lock: false, src: src });
    L.api.bindWindow(L.win);
    const said0 = L.said.length, sent0 = L.sent.length;
    const got = L.api.acceptLink(craftedArg);
    const lines = L.said.slice(said0);
    const views = L.sent.slice(sent0).filter(m => m[0] === "etiuda:team-join");
    const v = views.length === 1 && views[0][1] ? views[0][1] : null;
    const linkRefused = !!(got && got.confirm !== true && got.refused === LINK_KEY && hasBoth(lines, LINK_KEY, LINK_KEY_PL)
      && v && v.linkRefusal && v.linkRefusal.en === LINK_KEY && v.linkRefusal.pl === LINK_KEY_PL && !v.offer && L.api.heldText() === "");
    const read = await L.join("read", craftedText);
    const pasted = await L.join("invite", craftedText, "Ola", "");
    const pastedTaken = takenOf(L, pasted);
    const pasteRefused = !!(read && !read.offer && read.refused) && !!pastedTaken.refused && !pastedTaken.kept && !pastedTaken.mirror;
    const untouched = fs.readFileSync(path.join(L.ud, "desk.json"), "utf8") === L.desk;
    const first = L.api.acceptLink(exactArg);
    const taken = takenOf(L, await L.join("link", "", "Ola"));
    let env = null;
    try { env = JSON.parse(fs.readFileSync(path.join(L.ud, "desk.json"), "utf8")); } catch (e) { env = null; }
    const pin = env && env.teamPins ? env.teamPins[doc.team] : null;
    const genuine = !!(first && first.confirm === true) && joinedClean(taken) && !!pin
      && pin.keyId === doc.lead.keyId && pin.public === doc.lead.public;
    const said = got ? (got.confirm === true ? "confirm" : String(got.refused || "nothing")) : "nothing";
    return { ok: linkRefused && pasteRefused && untouched && genuine,
      note: "link " + (linkRefused ? "refused in its sentences" : said.slice(0, 60)) + ", read "
        + (read ? (read.refused || (read.offer ? "offered" : "nothing")) : "nothing") + ", pasted yes " + sayTaken(pastedTaken)
        + ", desk " + (untouched ? "untouched" : "written") + ", genuine " + sayTaken(taken)
        + (pin ? (pin.public === doc.lead.public ? " under its lead" : " under another key") : " with no pin") };
  }
  const craftedNow = await craftedRun(undefined);
  const keyNotes = [];
  let keyTurned = true;
  for (const tag of ["plant:link-key", "plant:read-key", "plant:take-key"]) {
    let note = "";
    const p = await liftAsync(tag, async src => { const r = await craftedRun(src); note = r.note; return !r.ok; }, MAIN);
    keyTurned = keyTurned && p.turned && p.back;
    keyNotes.push(tag + " " + p.detail + (note ? " (" + note + ")" : "") + ", sha " + (p.back ? "restored" : "differs"));
  }
  check(craftedNow.ok && keyTurned,
    "3hs a link whose lead key is not the one its key id names is refused in its own sentences, EN and PL, before any confirm, the same text "
    + "pasted is refused at read and at yes, nothing pinned or written, and the genuine invitation then joins under its own lead: " + craftedNow.note
    + "; lifting " + keyNotes.join("; "));

  /* Two links at a cold start: the desk started by link A, and link B handed over twice by second launches before the window loaded.
     A is offered at load and B waits; B is offered once, when A is answered by Cancel or by a yes, so neither is dropped (3ht). */
  const docB = relayDoc();
  const argB = "etiuda:join#" + pack(docB), textB = "etiuda-join:" + pack(docB);
  async function queueRun(src, answer) {
    const L = withArgv(["Etiuda.exe", exactArg], () => loadShell({ lock: true, packaged: true, src: src }));
    const h = (L.ons["second-instance"] || [])[0] || null;
    if (h) { h({}, ["Etiuda.exe", argB]); h({}, ["Etiuda.exe", argB]); }
    const offers = () => L.sent.filter(m => m[0] === "etiuda:team-join" && m[1] && m[1].offer).map(m => m[1].offer.team);
    const early = offers().length;
    L.api.bindWindow(L.win);
    L.api.handHeldLink(L.win);
    const atLoad = offers();
    const ans = answer === "yes" ? await L.join("link", "", "Ola") : await L.join("link-no");
    await settle();
    const after = offers();
    const joined = answer !== "yes" || joinedClean(takenOf(L, ans));
    const ok = !!h && early === 0 && atLoad.length === 1 && atLoad[0] === doc.team && joined
      && after.length === 2 && after[1] === docB.team && L.api.heldText() === textB;
    const name = t => (t === doc.team ? "A" : t === docB.team ? "B" : "?");
    return { ok, note: answer + ": at load [" + atLoad.map(name).join(",") + "], after [" + after.map(name).join(",") + "]"
      + (joined ? "" : ", A not joined") + (L.api.heldText() === textB ? ", B held" : ", B not held") };
  }
  const queueNo = await queueRun(undefined, "no"), queueYes = await queueRun(undefined, "yes");
  const queueNotes = [];
  let queueTurned = true;
  for (const [tag, line] of [["plant:link-queue", "  if (link) acceptLink(link);"], ["plant:link-next-no"], ["plant:link-next-yes"]]) {
    let note = "";
    const p = await liftAsync(tag, async src => {
      const a = await queueRun(src, "no"), b = await queueRun(src, "yes");
      note = a.note + "; " + b.note;
      return !(a.ok && b.ok);
    }, MAIN, line);
    queueTurned = queueTurned && p.turned && p.back;
    queueNotes.push(tag + " " + p.detail + (note ? " (" + note + ")" : "") + ", sha " + (p.back ? "restored" : "differs"));
  }
  check(queueNo.ok && queueYes.ok && queueTurned,
    "3ht a second link handed over before the first window loaded waits behind the start's link and is offered once, when that one is "
    + "answered by Cancel or by a yes: " + queueNo.note + "; " + queueYes.note + "; lifting " + queueNotes.join("; "));

  /* ONE TEAM AT A TIME. A desk holds one team, and an invitation opened on a desk that is on another team asks to leave that team
     first, naming it. The yes that does not say so (op link) is refused, the yes that does (op link-leave) leaves the old team as
     Leave this team does and then takes the new one, and Cancel changes nothing. Each scene is a desk of its own over the real
     shell, read back through the desk's file and the shell's answers. Red on the base: the plain yes joined the new team beside
     the old (ot2), the offer named nothing (ot1) and no op link-leave existed (ot3). */
  const OLD_LEAD = "Ada Quay";
  const docOld = relayDoc(), docNew = relayDoc();
  const argOld = "etiuda:join#" + pack(docOld), argNew = "etiuda:join#" + pack(docNew);
  const oldPin = { keyId: docOld.lead.keyId, public: docOld.lead.public };
  const teamName = t => (t === docOld.team ? "old" : t === docNew.team ? "new" : "?");
  function deskOnOld(src) {
    const L = loadShell({ lock: false, src: src, pins: { [docOld.team]: oldPin }, deskExtra: {
      teamPinFrom: { [docOld.team]: "invite" }, teamShown: { [docOld.team]: { lead: OLD_LEAD, relay: HOST } },
      teamKeys: { [docOld.team]: { "1": "c2VhbGVk" } } } });
    L.api.bindWindow(L.win);
    return L;
  }
  const envOf = L => { try { return JSON.parse(fs.readFileSync(path.join(L.ud, "desk.json"), "utf8")); } catch (e) { return {}; } };
  const holdsOf = L => {
    const e = envOf(L);
    return { teams: Object.keys(e.teamPins || {}).map(teamName).sort().join(","),
      join: e.teamJoin ? teamName(e.teamJoin.team) : "", left: Object.keys(e.teamLeft || {}).map(teamName).sort().join(","),
      keys: Object.keys(e.teamKeys || {}).length, mirror: fs.existsSync(path.join(L.ud, "relay", docNew.relay.rt)) };
  };
  const joinFilesIn = dir => { let n = 0; const walk = d => { let es = []; try { es = fs.readdirSync(d, { withFileTypes: true }); } catch (e) { es = []; } es.forEach(x => { if (x.isDirectory()) walk(path.join(d, x.name)); else if (x.name === "join.json") n++; }); }; walk(dir); return n; };
  const unchanged = L => fs.readFileSync(path.join(L.ud, "desk.json"), "utf8") === L.desk;
  async function oneRun(src, answer) {
    const L = deskOnOld(src);
    const got = L.api.acceptLink(argNew);
    const offer = got && got.offer ? got.offer : null;
    const quietRead = unchanged(L) && !holdsOf(L).mirror;
    const ans = answer === "no" ? await L.join("link-no") : await L.join(answer === "leave" ? "link-leave" : "link", "", "Ola");
    await settle();
    return { offer, ans, quietRead, holds: holdsOf(L), same: unchanged(L), held: L.api.heldText() !== "" };
  }
  const refusedWas = r => (r.ans && r.ans.refused) || "";
  const offerOk = r => !!(r.offer && r.offer.onTeam && r.offer.onTeam.lead === OLD_LEAD && r.offer.lead === LEAD && r.offer.team === docNew.team && r.quietRead);
  const plainOk = r => refusedWas(r) === "on-team" && r.same && r.holds.teams === "old" && r.holds.join === "" && !r.holds.mirror && r.held;
  const leaveOk = r => refusedWas(r) === "" && r.holds.teams === "new" && r.holds.join === "new" && r.holds.left === "old" && r.holds.keys === 0
    && r.holds.mirror && !r.held;
  const noOk = r => r.same && r.holds.teams === "old" && r.holds.join === "" && !r.holds.mirror && !r.held;
  const sayOne = r => "offer " + (r.offer ? (r.offer.onTeam ? "names " + JSON.stringify(r.offer.onTeam.lead) : "names no team") : "none") + ", answer "
    + (refusedWas(r) || "taken") + ", holds [" + r.holds.teams + "] join " + (r.holds.join || "none") + " left " + (r.holds.left || "none")
    + (r.same ? ", desk untouched" : "") + (r.held ? ", link held" : "");
  /* The controls: a desk with no team joins as it did, leaving nothing; a desk on the very team the link names is not asked to leave it. */
  async function controlRun(src) {
    const A = loadShell({ lock: false, src: src });
    A.api.bindWindow(A.win);
    const gotA = A.api.acceptLink(argNew);
    const ansA = await A.join("link", "", "Ola");
    const B = loadShell({ lock: false, src: src, pins: { [docNew.team]: { keyId: docNew.lead.keyId, public: docNew.lead.public } } });
    B.api.bindWindow(B.win);
    const gotB = B.api.acceptLink(argNew);
    const ansB = await B.join("link", "", "Ola");
    await settle();
    const hA = holdsOf(A);
    return { ok: !!(gotA && gotA.offer && !gotA.offer.onTeam) && !(ansA && ansA.refused) && hA.teams === "new" && hA.join === "new" && hA.left === ""
      && !!(gotB && gotB.offer && !gotB.offer.onTeam) && refusedWas({ ans: ansB }) !== "on-team",
      note: "no team: " + (gotA && gotA.offer ? (gotA.offer.onTeam ? "asked to leave" : "no ask") : "no offer") + ", " + ((ansA && ansA.refused) || "joined") + " [" + hA.teams + "] left "
        + (hA.left || "none") + "; same team: " + (gotB && gotB.offer ? (gotB.offer.onTeam ? "asked to leave" : "no ask") : "no offer") + ", " + (refusedWas({ ans: ansB }) || "taken") };
  }
  const one = { offer: await oneRun(undefined, "plain"), plain: await oneRun(undefined, "plain"), leave: await oneRun(undefined, "leave"), no: await oneRun(undefined, "no") };
  const ctl = await controlRun(undefined);
  check(offerOk(one.offer) && ctl.ok,
    "ot1 an invitation opened on a desk that is on another team offers to leave that team, naming it, and writes nothing at the read; a desk with no team and one on the very team the link names are not asked: "
    + sayOne(one.offer) + "; " + ctl.note);
  check(plainOk(one.plain),
    "ot2 a yes that does not say it leaves the old team is refused, and the desk stays on that team alone with nothing written (red on the base: it joined the new team beside the old): " + sayOne(one.plain));
  check(leaveOk(one.leave),
    "ot3 the yes that says so leaves the old team as Leave this team does (pin, keys and shown lead gone, the leave remembered) and then takes the new one, the link let go: " + sayOne(one.leave));
  check(noOk(one.no),
    "ot4 Cancel on that offer changes nothing: the desk stays on the old team alone and the link is let go: " + sayOne(one.no));
  const onePlants = [];
  let onePlantsTurned = true;
  for (const [tag, scene, bad] of [["plant:one-team-offer", "offer", r => !offerOk(r)], ["plant:one-team-refuse", "plain", r => !plainOk(r)],
    ["plant:one-team-leave", "leave", r => !leaveOk(r)]]) {
    let note = "";
    const p = await liftAsync(tag, async src => { const r = await oneRun(src, scene === "offer" ? "plain" : scene); note = sayOne(r); return bad(r); }, MAIN);
    onePlantsTurned = onePlantsTurned && p.turned && p.back;
    onePlants.push(tag + " " + p.detail + (note ? " (" + note + ")" : "") + ", sha " + (p.back ? "restored" : "differs"));
  }
  check(onePlantsTurned, "ot5 lifting each of plant:one-team-offer, plant:one-team-refuse and plant:one-team-leave, alone, turns its scene red: " + onePlants.join("; "));
  /* A request to the old team that the relay has accepted is withdrawn by the leave, and the join record carries that withdrawal, which a new join would
     replace. So a desk in that state is refused before anything is touched, still on its old team: the request accepted and not yet withdrawn ("accepted"),
     or already being withdrawn ("withdrawing"). The leave is not made and the person is told in a sentence. */
  async function waitRun(src, how) {
    const L = loadShell({ lock: false, src: src });
    L.api.bindWindow(L.win);
    L.api.acceptLink(argOld);
    await L.join("link", "", "Ola");
    const state = { tokenUsedIds: { [docOld.relay.inv]: true }, invitedIds: { [docOld.relay.inv]: true } };
    fs.writeFileSync(path.join(L.ud, "relay", docOld.relay.rt) + ".json", JSON.stringify(state), "utf8");
    if (how === "withdrawing") await L.join("cancel");
    const deskBefore = fs.readFileSync(path.join(L.ud, "desk.json"), "utf8");
    L.api.acceptLink(argNew);
    const ans = await L.join("link-leave", "", "Ola");
    await settle();
    const h = holdsOf(L), e = envOf(L), kept = e.teamJoin && teamName(e.teamJoin.team);
    const asked = joinFilesIn(path.join(L.ud, "relay", docNew.relay.rt));
    const withdrawing = !!(e.teamJoin && e.teamJoin.invite && e.teamJoin.invite.relay && e.teamJoin.invite.relay.withdrawing === true);
    const same = fs.readFileSync(path.join(L.ud, "desk.json"), "utf8") === deskBefore;
    const said = how === "withdrawing" ? "leaving" : "asking";
    return { ok: refusedWas({ ans }) === said && h.teams === "old" && h.left === "" && asked === 0 && kept === "old" && withdrawing === (how === "withdrawing") && same,
      note: how + ": " + (refusedWas({ ans }) || "taken") + ", holds [" + h.teams + "] left " + (h.left || "none") + ", request kept for " + (kept || "none") + (withdrawing ? " withdrawing" : "")
        + (asked ? ", a request written for the new team" : "") + (same ? ", desk untouched" : ", desk written") };
  }
  /* Told apart by case, since only one of them ends by itself: a request being withdrawn is refused "leaving" and the relay takes it back; a request accepted and waiting on its
     lead is refused "asking", which only the person's Cancel or Leave, or the lead's admission, ends. Each has its plant: one-team-wait and one-team-asking. */
  const waited = { accepted: await waitRun(undefined, "accepted"), withdrawing: await waitRun(undefined, "withdrawing") };
  for (const [id, how, tag, line] of [["ot6a", "accepted", "plant:one-team-asking", "an accepted request waiting on its lead is refused asking"],
    ["ot6b", "withdrawing", "plant:one-team-wait", "a request being withdrawn is refused leaving"]]) {
    let lifted = "";
    const p = await liftAsync(tag, async src => { const r = await waitRun(src, how); lifted = r.note; return !r.ok; }, MAIN);
    check(waited[how].ok && p.turned && p.back,
      id + " " + line + " before the leave, the desk staying on its old team with nothing written (MOVED from ot6, which held both under one word): " + waited[how].note + "; lifting " + tag + " " + p.detail + " (" + lifted + "), sha " + (p.back ? "restored" : "differs"));
  }
  /* Nothing after the leave waits, for a desk with no stranded lead: from the checks that decide the yes to the join there is no await, so no policy answer or other press can
     turn the decision between the leave and the join, and the desk is never left on no team by a refusal. The await belongs to the stranded join alone. */
  const awaitFree = whole => {
    const text = fileOf(whole, "async function takeInvite");
    const from = text.indexOf("held.forEach(t => forgetLead(t));"), to = text.indexOf("return takeRelayInvite(parsed, name, me, ask);");
    if (from < 0 || to < from) return false;
    const tail = text.slice(from, to), strandedAt = tail.indexOf("if (stranded) {");
    const awaits = [];
    for (let i = tail.indexOf("await "); i >= 0; i = tail.indexOf("await ", i + 1)) awaits.push(i);
    return strandedAt >= 0 && awaits.length > 0 && awaits.every(i => i > strandedAt) && text.slice(text.indexOf("async function takeInvite"), from).indexOf("await ") < 0;
  };
  const srcNow = shellText(MAIN);
  const mutated = srcNow.replace("held.forEach(t => forgetLead(t));", "held.forEach(t => forgetLead(t)); await 0;");
  check(awaitFree(srcNow) && !awaitFree(mutated) && mutated !== srcNow,
    "ot7 a yes that leaves another team has no await between its decisions and the join, the await after the leave belonging to the stranded join alone, and the check sees one put between: "
    + awaitFree(srcNow) + ", with one added " + awaitFree(mutated));

  check(regStand.held(), "3h0 every reg call was answered by the stand-in (" + regStand.said() + ")");
} finally {
  if (crypto.createHash("sha256").update(readCode(MAIN)).digest("hex") !== pristineSha) writeCode(MAIN, pristine);
}

const code = asserted === EXPECTED ? Math.min(failed, 63) : 78;
console.log("link-handler: asserted " + asserted + " failed " + failed + " exit " + code);
process.exit(code);
