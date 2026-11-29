/* What the desk says about a catalog's signature, and the two shell doors a page may knock on,
 * driven in bare node: src/modules/catalog-trust.js over the real shell/preload.js over the real
 * handlers of shell/main.js, electron stubbed, the catalog folder and its ring in a temp folder.
 * Board 605 specified a failed signature as a warning; tests/catalog-sig.js proves the verifier,
 * and this file proves that a catalog read by the desk is the one handed to it.
 *
 *   node tests/catalog-trust.mjs       exit code is the number of failed checks, capped at 63
 */
process.removeAllListeners("warning");
process.on("warning", () => {});

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import { createRequire } from "node:module";
import { pathToFileURL, fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const MOD = n => pathToFileURL(path.join(ROOT, "src", "modules", n)).href;
const nodeRequire = createRequire(import.meta.url);
/* reg.exe stood in before the shell loads, so no read reaches this machine's registry (tests/reg-stand.cjs): machine policy is
   none, the proxy keys are missing. Without it the shell's guard refuses the read and the policy reader says it could not read. */
nodeRequire("./reg-stand.cjs").regStand(nodeRequire("node:child_process"), { policy: null });
/* The floor: every leg below runs, or the file says it did not complete. */
const EXPECTED = 28;

let asserted = 0, failed = 0;
function check(ok, line) {
  asserted++;
  if (ok) console.log("  ok   " + line);
  else { failed++; console.log("  FAIL " + line); }
}

/* ---- the desk: userData, and a catalog folder the desk key names ------------------------- */
const LAB = fs.mkdtempSync(path.join(os.tmpdir(), "etiuda-catalog-trust-"));
const UD = path.join(LAB, "userdata"), CF = path.join(LAB, "catalogs");
fs.mkdirSync(UD); fs.mkdirSync(CF);
const DESK = path.join(UD, "desk.json");
fs.writeFileSync(DESK, JSON.stringify({ kind: "etiuda-desk", schema: 1, keys: { eCatalogFolder: CF, eUiLang: "en" } }), "utf8");
const RING = path.join(CF, "etiuda-ring.json");

const said = [];
const quiet = { log: s => said.push(String(s)), error: s => said.push("ERR " + String(s)), warn: () => {} };
const noop = () => {};
const inert = new Proxy(function () {}, { get: () => inert, set: () => true, apply: () => undefined });
/* A folder the shell's picker returned. Empty until a leg arms it, so a save of any other path is refused. */
let dialogPick = "";
const dialogApi = new Proxy(inert, {
  get: (t, prop) => {
    if (prop === "showOpenDialog") return async () => (dialogPick
      ? { canceled: false, filePaths: [dialogPick] } : { canceled: true, filePaths: [] });
    if (prop === "showSaveDialog") return async () => ({ canceled: true, filePath: "" });
    const v = t[prop];
    return typeof v === "function" ? v.bind(t) : v;
  },
});
const opened = [];
const onHandlers = {}, invokeHandlers = {};
const electron = {
  app: { getPath: () => UD, setPath: noop, requestSingleInstanceLock: () => false, quit: noop, on: noop, getVersion: () => "0.0.0",
         whenReady: () => new Promise(noop), commandLine: { appendSwitch: noop } },
  ipcMain: { on: (ch, fn) => { onHandlers[ch] = fn; }, handle: (ch, fn) => { invokeHandlers[ch] = fn; } },
  shell: { openPath: async p => { opened.push(p); return ""; } },
  BrowserWindow: inert, Menu: inert, dialog: dialogApi, net: inert, protocol: inert, session: inert,
  screen: inert, systemPreferences: inert, nativeTheme: { themeSource: "system" },
};
const fakeRequire = n => (n === "electron" ? electron : nodeRequire(n));
const shellSrc = f => fs.readFileSync(path.join(ROOT, "shell", f), "utf8");
process.env.XDG_CURRENT_DESKTOP = "GNOME"; /* so the shell's Linux keyring switch (tests/shell-office.mjs 14) stays out, on any machine */
const shellApi = new Function("require", "__dirname", "__filename", "module", "exports", "console",
  shellSrc("main.js") + "\nreturn { setDown: d => { folderDown = d; } };")(
  fakeRequire, path.join(ROOT, "shell"), path.join(ROOT, "shell", "main.js"), { exports: {} }, {}, quiet);

const ENGINE_FRAME = { parent: null, url: "file:///C:/lab/engine/etiuda.html" };
const eventFor = frame => ({ sender: { id: 1, once: noop }, senderFrame: frame, returnValue: undefined });
const ipcRenderer = {
  sendSync: (ch, ...args) => {
    if (ch === "etiuda:catalog") return null;
    if (ch === "etiuda:host") return { platform: "win32", backdrop: null, deskFile: DESK, home: UD };
    const e = eventFor(ENGINE_FRAME);
    onHandlers[ch](e, ...args);
    return e.returnValue;
  },
  send: (ch, ...args) => { if (onHandlers[ch]) onHandlers[ch](eventFor(ENGINE_FRAME), ...args); },
  invoke: (ch, ...args) =>
    new Promise(r => setImmediate(() => r(invokeHandlers[ch] ? invokeHandlers[ch](eventFor(ENGINE_FRAME), ...args) : undefined))),
  on: noop,
};
globalThis.window = { addEventListener: noop, removeEventListener: noop };
globalThis.document = { visibilityState: "visible", addEventListener: noop, removeEventListener: noop };
const contextBridge = { exposeInMainWorld: (k, v) => { window[k] = v; }, executeInMainWorld: noop };
new Function("require", shellSrc("preload.js"))(n => (n === "electron" ? { contextBridge, ipcRenderer } : nodeRequire(n)));

/* ---- a catalog, and the signing the authoring program does ------------------------------- */
const pubHex = k => k.export({ type: "spki", format: "der" }).subarray(-32).toString("hex");
const pair = crypto.generateKeyPairSync("ed25519"), stranger = crypto.generateKeyPairSync("ed25519");
const KEY_ID = "trust-harness";

try {
  const V2 = await import(MOD("catalog-v2.js"));
  const CAT = await import(MOD("catalog.js"));
  const TR = await import(MOD("catalog-trust.js"));
  const ST = await import(MOD("storage.js"));
  const fixture = JSON.parse(fs.readFileSync(path.join(ROOT, "shell", "sample-catalog.ec"), "utf8"));
  const sign = (doc, key, keyId) => {
    const out = JSON.parse(JSON.stringify(doc));
    delete out.hash;
    out.sig = { alg: V2.V2_SIG_ALG, keyId: keyId || KEY_ID };
    out.sig.value = crypto.sign(null, Buffer.from(V2.v2SignedBytes(out)), key).toString("hex");
    return out;
  };
  const ringFile = () => fs.writeFileSync(RING, JSON.stringify({ format: V2.V2_RING_FORMAT, kind: V2.V2_RING_KIND,
    keys: [{ catalog: fixture.id, keyId: KEY_ID, alg: V2.V2_SIG_ALG, public: pubHex(pair.publicKey) }] }), "utf8");
  /* THE ROUTE A FILE TAKES: its text through the engine's one reader, then the state of what came out. */
  const stateOf = text => TR.catalogTrust(CAT.parseCatalogFile(text));
  const signed = sign(fixture, pair.privateKey);

  ringFile();
  const valid = await stateOf(JSON.stringify(signed));
  check(valid === V2.V2_SIG_VALID,
    "1a a catalog signed by the key the ring beside it lists for it reads valid, through parseCatalogFile and the host's ring: " + valid);

  const bent = JSON.parse(JSON.stringify(signed));
  bent.name = bent.name + " again";
  const invalid = await stateOf(JSON.stringify(bent));
  check(invalid === V2.V2_SIG_INVALID, "1b the same file changed after it was signed reads invalid: " + invalid);

  const bare = JSON.parse(JSON.stringify(signed));
  delete bare.sig;
  const none = await stateOf(JSON.stringify(bare));
  check(none === V2.V2_SIG_NONE, "1c the same file with no signature reads none: " + none);

  const foreign = await stateOf(JSON.stringify(sign(fixture, stranger.privateKey, "someone-else")));
  check(foreign === V2.V2_SIG_UNKNOWN, "1d the same file signed by a key the ring does not list reads unknown: " + foreign);

  let wrapped = "";
  try { wrapped = await stateOf("window.E_CATALOG = " + JSON.stringify(signed) + ";"); } catch (e) { wrapped = String(e && e.message); }
  check(/^not a catalog/.test(wrapped), "1e the script container is read by no route, so a signed catalog behind it is refused as not a catalog (moved from: the script container carries the same signature): " + wrapped.slice(0, 40));

  fs.unlinkSync(RING);
  const ringless = await stateOf(JSON.stringify(signed));
  check(ringless === V2.V2_SIG_UNKNOWN,
    "1f with the ring taken away the valid file reads unknown, so 1a read the ring and not a key of its own: " + ringless);

  fs.writeFileSync(RING, " ".repeat(70000), "utf8");
  const big = await invokeHandlers["etiuda:catalog-ring"](eventFor(ENGINE_FRAME));
  const stray = (ringFile(), await invokeHandlers["etiuda:catalog-ring"](eventFor({ parent: null, url: "https://example.com/etiuda.html" })));
  const mine = await invokeHandlers["etiuda:catalog-ring"](eventFor(ENGINE_FRAME));
  check(big === "" && stray === "" && JSON.parse(mine).kind === V2.V2_RING_KIND,
    "1g the shell hands the ring to the engine only, and not a file larger than any ring: "
    + big.length + " and " + stray.length + " character(s), against " + mine.length + " for the engine");

  /* THE BOOT'S ROUTE, where the host's file is refused by the engine and the next one is handed in
     its place: the signature is read off the document that loaded. */
  const host0 = window.E_HOST;
  const edited = JSON.parse(JSON.stringify(signed));
  edited.cards[0].shelf = "t-nowhere";
  Object.assign(window, { E_CATALOG: edited });
  window.E_HOST = Object.assign({}, host0, { catalogFile: "edited.ec",
    catalogRefused: n => (n === "edited.ec" ? { json: JSON.stringify(signed), file: "signed.ec", in: CF, mtime: 1 } : null) });
  const booted = CAT.eCatalog();
  const bootState = booted ? await TR.catalogTrust(booted) : "no catalog";
  const handed = CAT.eCatalogHanded();
  window.E_HOST = host0;
  delete window.E_CATALOG;
  check(bootState === V2.V2_SIG_VALID && !!handed && handed.file === "signed.ec"
    && CAT.eCatalogRefusedNames().join() === "edited.ec",
    "1h the boot's catalog, refused and handed the next edition, reads that edition's signature: "
    + JSON.stringify(bootState) + ", handed " + (handed && handed.file));

  /* ---- what the desk keeps, and what it says ------------------------------------------------ */
  const kept = CAT.parseCatalogFile(JSON.stringify(signed));
  await TR.catalogTrust(kept);
  TR.recordCatalogTrust(kept);
  const heldValid = TR.heldCatalogTrust();
  TR.recordCatalogTrust(V2.catalogFromV2(JSON.parse(JSON.stringify(signed))));
  const heldNone = TR.heldCatalogTrust();
  check(heldValid === V2.V2_SIG_VALID && heldNone === "",
    "2a an activation records the state of the catalog it stores, and a catalog with no file behind it clears it: "
    + JSON.stringify(heldValid) + " then " + JSON.stringify(heldNone));

  const keyAt = (s, id) => {
    const h = TR.trustKeyHtml(s, id), at = n => { const m = new RegExp(" " + n + "=\"([^\"]*)\"").exec(h); return m ? m[1] : null; };
    return [/class="ec-key on"/.test(h), at("aria-label"), at("title"), at("data-tip")];
  };
  const keys = [keyAt(V2.V2_SIG_VALID), keyAt(V2.V2_SIG_VALID, "87ad0879ac3e9ff6"), keyAt(V2.V2_SIG_VALID, "harness-key"),
    keyAt(V2.V2_SIG_NONE), keyAt(V2.V2_SIG_INVALID), keyAt(V2.V2_SIG_UNKNOWN)];
  check(JSON.stringify(keys) === JSON.stringify([[true, "Signed", "Signed", null],
      [true, "Signed", null, "This file is signed with the key 87ad 0879 ac3e 9ff6."], [true, "Signed", "Signed", null],
      [false, "Unsigned", "Unsigned", null],
      [false, "Signed", null, "This file has changed since it was signed."],
      [false, "Signed", null, "This file is signed with a key this computer does not know."]])
    && TR.trustKeyHtml("") === '<span class="ec-key" aria-hidden="true"></span>',
    "2b the Library's row wears its signature as a key, gold only where it holds and named Signed or Unsigned,"
    + " with anything more in its bubble rather than its tooltip, a valid key named only by a print, never by a key id,"
    + " and an empty slot while nothing is known: " + JSON.stringify(keys));

  ST.nsSet("CatalogTrust", V2.V2_SIG_VALID);
  const downgrade = TR.trustOfferLine(V2.V2_SIG_NONE, true), fresh = TR.trustOfferLine(V2.V2_SIG_NONE, false);
  ST.nsSet("CatalogTrust", V2.V2_SIG_NONE);
  const stillNone = TR.trustOfferLine(V2.V2_SIG_NONE, true);
  check(/is signed, and this edition is not/.test(downgrade) && fresh === "" && stillNone === ""
    && /changed since/.test(TR.trustOfferLine(V2.V2_SIG_INVALID, false))
    && TR.trustOfferLine(V2.V2_SIG_VALID, true) === "",
    "2c the offer says unsigned only where an edition would undo the signature the desk holds, and always says invalid");

  ST.lsSet("eUiLang", "pl");
  const pl = [TR.trustKeyHtml(V2.V2_SIG_INVALID), TR.trustOfferLine(V2.V2_SIG_UNKNOWN, false), TR.trustKeyHtml(V2.V2_SIG_NONE)];
  ST.lsSet("eUiLang", "en");
  check(/aria-label="Podpisany" tabindex="0" data-tip="Ten plik zmienił się od czasu podpisania\."/.test(pl[0])
    && /^Ten plik podpisano kluczem/.test(pl[1]) && /aria-label="Niepodpisany" title="Niepodpisany"/.test(pl[2]),
    "2f a desk that reads Polish is told in Polish, on both surfaces");

  /* THE KEY'S SIGN (G1): the print of the public that verified a file is printed as the desks compare it, its hex in fours,
     and its bubble wears Studio's disc; a desk's key in a colleague's tip wears the desk's; a sentence without the key stays text. */
  const TJ = await import(MOD("team-join.js"));
  const studioKey = TR.trustKeyHtml(V2.V2_SIG_VALID, "87ad0879ac3e9ff6"), at2 = n => { const m = new RegExp(" " + n + "=\"([^\"]*)\"").exec(studioKey); return m ? m[1] : null; };
  const tipS = TJ.keyTipHtml(at2("data-tip"), at2("data-tip-key"), at2("data-tip-kind"));
  const tipD = TJ.keyTipHtml("Signed by Ola's desk, key 3f9a 0c71 b2e4 d856. Only that desk can change this file.", "3f9a0c71b2e4d856", "desk");
  check(at2("data-tip") === "This file is signed with the key 87ad 0879 ac3e 9ff6." && at2("data-tip-key") === "87ad0879ac3e9ff6"
    && at2("data-tip-kind") === "studio" && /^This file is signed with the key <span class="e-ksig"><span class="e-kdisc" role="img"/.test(tipS)
    && /<span>87ad 0879 ac3e 9ff6<\/span><\/span>\.$/.test(tipS) && /^Signed by Ola&#39;s desk, key <span class="e-ksig"><span class="e-kdisc desk"/.test(tipD)
    && TJ.keyTipHtml("This file has changed since it was signed.", "87ad0879ac3e9ff6", "studio") === null
    && !/data-tip-key/.test(TR.trustKeyHtml(V2.V2_SIG_VALID, "harness-key")),
    "2g a key's print is printed in fours and its bubble wears Studio's disc, a desk's key in a colleague's bubble wears"
    + " the desk's, and a sentence that holds no key stays text: " + JSON.stringify(tipS.slice(0, 60)));

  /* A host that never answers must not hold a load: the wait ends and the catalog loads unrecorded. */
  const host = window.E_HOST;
  window.E_HOST = Object.assign({}, host, { catalogRing: () => new Promise(noop) });
  const t0 = Date.now();
  const hung = await TR.whenTrusted(CAT.parseCatalogFile(JSON.stringify(signed)));
  const waited = Date.now() - t0;
  window.E_HOST = host;
  check(hung === "" && waited >= 1500 && waited < 5000,
    "2d a ring that never arrives ends the wait unanswered rather than holding the load: "
    + JSON.stringify(hung) + " after " + waited + " ms");

  /* The ring may arrive after the catalog: the Library reads it again once, where the file this
     load was handed is the catalog in use. */
  ST.nsSet("CatalogTrust", V2.V2_SIG_UNKNOWN);
  let repainted = 0;
  const heldCopy = CAT.parseCatalogFile(JSON.stringify(signed));
  TR.recheckHeldTrust(CAT.parseCatalogFile(JSON.stringify(signed)), heldCopy, () => repainted++);
  /* The recheck answers through the host's async calls: wait for the repaint (5 s at most), then 200 ms more for a second one. */
  for (let i = 0; i < 100 && repainted === 0; i++) await new Promise(r => setTimeout(r, 50));
  await new Promise(r => setTimeout(r, 200));
  check(TR.heldCatalogTrust() === V2.V2_SIG_VALID && repainted === 1,
    "2e a ring placed after the catalog was loaded is read at the Library's next paint: "
    + TR.heldCatalogTrust() + ", repainted " + repainted + " time(s)");

  /* ---- the folder the Library opens --------------------------------------------------------- */
  const open = invokeHandlers["etiuda:open-catalog-folder"];
  const plant = path.join(LAB, "not-a-folder.cmd");
  fs.writeFileSync(plant, "rem planted\r\n", "utf8");
  /* The page may store a folder only after this shell's picker returned it. The picker here is a
     stand-in, so a .cmd it "returns" is still a file and must not be handed to openPath. */
  const pickThenSave = async (folder) => {
    dialogPick = folder;
    const got = await invokeHandlers["etiuda:pick-catalog-folder"](eventFor(ENGINE_FRAME), "Library");
    dialogPick = "";
    onHandlers["etiuda:desk-save"](eventFor(ENGINE_FRAME), JSON.stringify({ eCatalogFolder: got }));
    return got;
  };
  await pickThenSave(plant);
  const onFile = await open(eventFor(ENGINE_FRAME));
  check(!!onFile && onFile.ok === false && onFile.why === "not-a-folder" && opened.length === 0,
    "3a a catalog folder setting that names a file is not handed to openPath, which would launch it: answered "
    + JSON.stringify(onFile) + ", " + opened.length + " path(s) opened");
  await pickThenSave(CF);
  const onDir = await open(eventFor(ENGINE_FRAME));
  check(onDir === true && opened.length === 1 && opened[0] === CF,
    "3A THE CONTROL: the same door with a folder opens that folder, so 3a is the file and not a door that opens nothing");
  const fromPage = await open(eventFor({ parent: null, url: "https://example.com/etiuda.html" }));
  check(fromPage === false && opened.length === 1, "3b and it opens nothing for a document that is not the engine");

  const errs = said.filter(l => /^ERR /.test(l) && !/is not a folder|larger than any ring/.test(l));
  check(!errs.length, "5a main logged no error beyond the refusals it was asked for"
    + (errs.length ? ": " + errs.length + ", first " + errs[0] : ""));

  /* 15w7: the folder link, through the page, says why the shell did not open it. */
  const cls = () => {
    const s = new Set();
    return { contains: c => s.has(c), add: (...c) => c.forEach(x => s.add(x)),
      remove: (...c) => c.forEach(x => s.delete(x)),
      toggle: (c, on) => { const next = on === undefined ? !s.has(c) : !!on; if (next) s.add(c); else s.delete(c); return next; } };
  };
  const toastEl = { classList: cls(), textContent: "", innerHTML: "", style: {},
    getBoundingClientRect: () => ({ left: 0, right: 0, top: 0, bottom: 0, width: 0, height: 0 }) };
  globalThis.innerHeight = 800;
  globalThis.getComputedStyle = () => ({ borderLeftWidth: "0", paddingLeft: "0", borderRightWidth: "0", paddingRight: "0",
    fontStyle: "normal", fontWeight: "400", fontSize: "14px", fontFamily: "sans-serif", letterSpacing: "normal" });
  document.getElementById = id => (id === "toast" ? toastEl : null);
  document.querySelector = sel => (sel === "#toast" ? toastEl : null);
  const H = await import(MOD("host.js"));
  const link = {};
  H.wireFolderLink(link);
  const shown = async () => {
    toastEl.innerHTML = "";
    toastEl.textContent = "";
    await Promise.resolve(link.onclick && link.onclick());
    return String(toastEl.innerHTML || toastEl.textContent || "");
  };
  const atOpen = opened.length;
  /* A toast that arrives while one is showing waits out the dismiss tier before its words land.
     Still motion writes them in this turn, which is the path this leg reads. */
  ST.lsSet("eMotionOff", "1");
  shellApi.setDown(CF);
  const downEn = await shown();
  shellApi.setDown("");
  ST.lsSet("eUiLang", "pl");
  shellApi.setDown(CF);
  const downPl = await shown();
  shellApi.setDown("");
  ST.lsSet("eUiLang", "en");
  await pickThenSave(plant);
  const fileEn = await shown();
  await pickThenSave(CF);
  const realOpen = electron.shell.openPath;
  electron.shell.openPath = async p => { opened.push(p); return "denied"; };
  const refusedEn = await shown();
  electron.shell.openPath = realOpen;
  check(downEn.indexOf("does not answer from this computer just now") >= 0 && downPl.indexOf("nie odpowiada teraz") >= 0
      && fileEn.indexOf("names a file") >= 0 && refusedEn.indexOf("did not open") >= 0
      && opened.length === atOpen + 1,
    "15w7 opening the team's folder says why it did not, in the desk's language, and a refusal from the file manager is its own line: "
    + "down " + (downEn.indexOf("does not answer from this computer just now") >= 0) + ", polish " + (downPl.indexOf("nie odpowiada teraz") >= 0)
    + ", file " + (fileEn.indexOf("names a file") >= 0) + ", refused " + (refusedEn.indexOf("did not open") >= 0)
    + ", opened " + opened.length);

  {
    const mainPath = path.join(ROOT, "shell", "main.js");
    const before = fs.readFileSync(mainPath);
    const lines = before.toString("utf8").split(/\n/);
    const at = lines.findIndex(l => l.indexOf("plant:open-folder-why") >= 0);
    let turned = false, detail = "plant line absent";
    if (at >= 0) {
      lines[at] = "    return false; /* plant:open-folder-why */";
      const planted = new Function("require", "__dirname", "__filename", "module", "exports", "console",
        lines.join("\n") + "\nreturn { setDown: d => { folderDown = d; } };")(
        fakeRequire, path.join(ROOT, "shell"), path.join(ROOT, "shell", "main.js"), { exports: {} }, {}, quiet);
      planted.setDown(CF);
      const again = await shown();
      planted.setDown("");
      turned = again.indexOf("does not answer from this computer just now") < 0;
      detail = turned ? "the line was gone" : "the line was still said";
    }
    const same = fs.readFileSync(mainPath).equals(before);
    check(turned && same, "15wa lifting plant:open-folder-why turns 15w7 red (the folder link says nothing): "
      + detail + ", sha " + (same ? "restored" : "differs"));
  }
  /* r16i (Grok's review 16, finding 7): a pinned lead's signature written in upper-case hex is the same bytes, and reads valid on a
     desk that trusts that lead, as in lower case. r16j: the page's form test back to lower case only, in a scratch copy of src/. */
  {
    const leadsWas = window.E_HOST.catalogLeads;
    window.E_HOST.catalogLeads = async () => [{ keyId: KEY_ID, public: pubHex(pair.publicKey) }];
    const upper = sign(fixture, pair.privateKey);
    upper.sig.value = upper.sig.value.toUpperCase();
    try {
      const lower = await stateOf(JSON.stringify(signed)), up = await stateOf(JSON.stringify(upper));
      check(lower === V2.V2_SIG_VALID && up === V2.V2_SIG_VALID,
        "r16i on a desk that trusts the lead, the lead's signature in upper-case hex reads valid, as in lower case: " + up + ", lower " + lower);
      if (process.env.ETIUDA_PLANTS === "off") { asserted++; console.log("  SKIP  r16j lifting plant:page-hex-case (ETIUDA_PLANTS=off)"); }
      else {
        let got = "plant line absent";
        const scratch = fs.mkdtempSync(path.join(os.tmpdir(), "etiuda-catalog-trust-plant-"));
        try {
          fs.cpSync(path.join(ROOT, "src", "modules"), scratch, { recursive: true });
          const at = path.join(scratch, "catalog-trust.js"), from = "/^[0-9a-fA-F]{128}$/";
          const lines = fs.readFileSync(at, "utf8").split("\n"), i = lines.findIndex(l => l.indexOf("plant:page-hex-case") >= 0);
          if (i >= 0 && lines[i].split(from).length === 2) {
            lines[i] = lines[i].replace(from, () => "/^[0-9a-f]{128}$/");
            fs.writeFileSync(at, lines.join("\n"));
            const PT = await import(pathToFileURL(at).href);
            const PC = await import(pathToFileURL(path.join(scratch, "catalog.js")).href);
            got = await PT.catalogTrust(PC.parseCatalogFile(JSON.stringify(upper)));
          }
        } catch (e) { got = "threw " + String(e && e.message || e).slice(0, 120); }
        finally { fs.rmSync(scratch, { recursive: true, force: true }); }
        check(got === V2.V2_SIG_INVALID || got === V2.V2_SIG_UNKNOWN, "r16j rewriting plant:page-hex-case to lower case only reads the upper-case signature as not the lead's (FAIL r16i): " + got);
      }
    } finally { window.E_HOST.catalogLeads = leadsWas; }
  }

  /* Two teams on one desk, this folder's team file gone: only the lead pinned for this folder verifies here. A second shell
     with its own handlers, so the plant does not replace the handlers the legs above already hold. */
  /* MOVED, P3 (no copy of a held team's folder is read): st1a and st1b put the two signed files in the desk's folder-mirror/<team>/,
     which the shell read in place of the share (heldLocalCopy, gone). The subject is the setting folder's, so the files sit in CF, the
     folder the setting names, and the held team is the one at that folder. Same ids, same EXPECTED. Old sentence of the fixture: "the
     two catalogs are the held team's local copy under folder-mirror/<team>/"; new: they are in the catalog folder the desk setting names. */
  {
    const deskWas = fs.readFileSync(DESK, "utf8");
    const pubA = pubHex(pair.publicKey), pubB = pubHex(stranger.publicKey);
    const teamA = "t-" + crypto.randomBytes(8).toString("hex");
    const teamB = "t-" + crypto.randomBytes(8).toString("hex");
    const otherFolder = path.join(LAB, "other-team");
    fs.mkdirSync(otherFolder, { recursive: true });
    const byA = sign(fixture, pair.privateKey);
    const byB = sign(fixture, stranger.privateKey, "other-lead");
    fs.writeFileSync(path.join(CF, "own-lead.ec"), JSON.stringify(byA), "utf8");
    fs.writeFileSync(path.join(CF, "other-lead.ec"), JSON.stringify(byB), "utf8");
    fs.writeFileSync(DESK, JSON.stringify({
      kind: "etiuda-desk", schema: 1,
      keys: { eCatalogFolder: CF, eUiLang: "en" },
      teamPins: { [teamA]: { keyId: KEY_ID, public: pubA }, [teamB]: { keyId: "other-lead", public: pubB } },
      teamShown: { [teamA]: { folder: CF }, [teamB]: { folder: otherFolder } }
    }), "utf8");
    const asideShell = (marker, edit) => {
      const lines = fs.readFileSync(path.join(ROOT, "shell", "main.js"), "utf8").split("\n");
      const at = lines.findIndex(l => l.indexOf("plant:" + marker) >= 0);
      if (at < 0) return null;
      const next = edit(lines[at]);
      if (next == null || next === lines[at]) return null;
      lines[at] = next;
      const on = {}, invoke = {};
      const electronAside = {
        app: { getPath: () => UD, setPath: noop, requestSingleInstanceLock: () => false, quit: noop, on: noop, getVersion: () => "0.0.0",
               whenReady: () => new Promise(noop), commandLine: { appendSwitch: noop } },
        ipcMain: { on: (ch, fn) => { on[ch] = fn; }, handle: (ch, fn) => { invoke[ch] = fn; } },
        shell: { openPath: async () => "" },
        BrowserWindow: inert, Menu: inert, dialog: dialogApi, net: inert, protocol: inert, session: inert,
        screen: inert, systemPreferences: inert, nativeTheme: { themeSource: "system" },
      };
      new Function("require", "__dirname", "__filename", "module", "exports", "console", lines.join("\n"))(
        n => (n === "electron" ? electronAside : nodeRequire(n)), path.join(ROOT, "shell"), path.join(ROOT, "shell", "main.js"), { exports: {} }, {}, quiet);
      return { on, invoke };
    };
    const ask = (handlers, ch, ...args) => handlers[ch](eventFor(ENGINE_FRAME), ...args);
    try {
      onHandlers["etiuda:desk"](eventFor(ENGINE_FRAME));
      const leads = await ask(invokeHandlers, "etiuda:catalog-leads");
      const pubs = (Array.isArray(leads) ? leads : []).map(l => l && l.public);
      const onlyOwn = pubs.length === 1 && pubs[0] === pubA;
      const stateB = await stateOf(JSON.stringify(byB)), stateA = await stateOf(JSON.stringify(byA));
      const readB = await ask(invokeHandlers, "etiuda:catalog-read", "other-lead.ec", null, false, true);
      const readA = await ask(invokeHandlers, "etiuda:catalog-read", "own-lead.ec", null, false, true);
      const refused = !!readB && readB.text === "" && readB.why == null;
      const handed = !!readA && typeof readA.text === "string" && readA.text.length > 0;
      check(onlyOwn && stateB !== V2.V2_SIG_VALID && stateA === V2.V2_SIG_VALID && refused && handed,
        "st1a with this folder's team file gone, only its own lead verifies: the page does not call the other team's signature valid,"
        + " and an unasked read hands that file back empty while this team's file is handed back: leads " + pubs.length
        + ", other " + stateB + ", own " + stateA + ", refused " + refused + ", handed " + handed);
      if (process.env.ETIUDA_PLANTS === "off") { asserted++; console.log("  SKIP  st1b lifting plant:folder-publics-here (ETIUDA_PLANTS=off)"); }
      else {
        const aside = asideShell("folder-publics-here", () => "  void here; /* plant:folder-publics-here */");
        let got = "plant line absent";
        const leadsWas2 = window.E_HOST.catalogLeads;
        try {
          if (aside) {
            aside.on["etiuda:desk"](eventFor(ENGINE_FRAME));
            window.E_HOST.catalogLeads = () => aside.invoke["etiuda:catalog-leads"](eventFor(ENGINE_FRAME));
            got = await stateOf(JSON.stringify(byB));
          }
        } finally { window.E_HOST.catalogLeads = leadsWas2; }
        check(got === V2.V2_SIG_VALID, "st1b lifting plant:folder-publics-here lets the other team's lead read valid on the page (FAIL st1a): " + got);
      }

    } finally { fs.writeFileSync(DESK, deskWas, "utf8"); }
  }

  /* MOVED, P4 (no folder is read as a team): st2a and st2b ran on a folder team, its team file and head in the desk's folder-mirror, and the
     row read the head off that folder. A held folder team's row now shows no head (its row says folderHeld), so the rule they guard, that an
     unsigned file at a higher rev never moves the head, is a relay team's: its head is read from the relay mirror and judged by headView
     against deskEditionRev over that mirror. Same ids, same EXPECTED: the scene is a desk that follows one team over the relay, offline
     (every fetch fails), its team file, signed head and the unsigned higher rev in userData/relay/<rt>/, the row read through the desk's own
     shell (the pattern of tests/relay-channel.mjs relayHeadRow). Old sentences: st2a "an unsigned catalog at a higher rev in this folder leaves
     the lead's head on the team row"; st2b "lifting plant:head-unsigned-rev lets that unsigned rev blank the head (FAIL st2a)". */
  {
    const pubA = pubHex(pair.publicKey);
    const Ch = nodeRequire(path.join(ROOT, "shell", "relay", "channel.cjs"));
    const teamR = "t-" + crypto.randomBytes(8).toString("hex"), rtR = crypto.randomBytes(16).toString("hex");
    const channelR = { kind: "relay", rt: rtR, url: "https://relay.test/relay/v1" };
    const teamDoc = sign({
      format: 1, kind: "etiuda-team", id: teamR, catalogs: [fixture.id],
      lead: { keyId: KEY_ID, public: pubA }, sealed: false, epoch: 1, rev: 1, channel: channelR, roster: []
    }, pair.privateKey, KEY_ID);
    const head = {
      v: 1, team: teamR, epoch: 1, rev: 1, t: Date.now(),
      editions: [{ catalog: fixture.id, rev: 3, edition: "North lamps", published: "2026-02-03" }],
      sig: { alg: "Ed25519", keyId: KEY_ID }
    };
    head.sig.value = crypto.sign(null, Buffer.concat([Buffer.from(Ch.HEAD_PREFIX), Ch.signedBytes(head)]), pair.privateKey).toString("hex");
    const high = JSON.parse(JSON.stringify(fixture));
    delete high.sig;
    delete high.hash;
    high.rev = 100;
    /* The relay desk's row for the team: a fresh desk per read, so a planted shell reads the same record. `marker` and `edit` plant one line. */
    const relayRowN = { n: 0 };
    const relayHeadRow = async (marker, edit) => {
      const ud = path.join(LAB, "relay-desk-" + (++relayRowN.n)), mir = path.join(ud, "relay", rtR);
      fs.mkdirSync(mir, { recursive: true });
      fs.writeFileSync(path.join(mir, "etiuda-team.json"), JSON.stringify(teamDoc), "utf8");
      fs.writeFileSync(path.join(mir, "etiuda-head.json"), JSON.stringify(head), "utf8");
      fs.writeFileSync(path.join(mir, "high-rev.ec"), JSON.stringify(high), "utf8");
      fs.writeFileSync(path.join(ud, "desk.json"), JSON.stringify({
        kind: "etiuda-desk", schema: 1, keys: { eCatalogFolder: path.join(ud, "share"), eUiLang: "en" },
        teamPins: { [teamR]: { keyId: KEY_ID, public: pubA } }, teamPinFrom: { [teamR]: "invite" }, teamChannel: { [teamR]: channelR },
        teamShown: { [teamR]: { folder: mir, relay: "relay.test" } }
      }), "utf8");
      fs.mkdirSync(path.join(ud, "share"), { recursive: true });
      let src = fs.readFileSync(path.join(ROOT, "shell", "main.js"), "utf8");
      if (marker) {
        const lines = src.split("\n");
        const at = lines.findIndex(l => l.indexOf("plant:" + marker) >= 0);
        const next = at < 0 ? null : edit(lines[at]);
        if (next == null || next === lines[at]) return "plant line absent";
        lines[at] = next;
        src = lines.join("\n");
      }
      const on = {}, invoke = {};
      const safeStorage = {
        isEncryptionAvailable: () => true,
        encryptString: x => Buffer.from(Buffer.from(String(x), "utf8").map(b => b ^ 0x5a)),
        decryptString: b => Buffer.from(Buffer.from(b).map(x => x ^ 0x5a)).toString("utf8"),
      };
      const electronR = {
        app: { getPath: () => ud, setPath: noop, requestSingleInstanceLock: () => false, quit: noop, on: noop, getVersion: () => "0.0.0",
               whenReady: () => new Promise(noop), commandLine: { appendSwitch: noop } },
        ipcMain: { on: (ch, fn) => { on[ch] = fn; }, handle: (ch, fn) => { invoke[ch] = fn; } },
        shell: { openPath: async () => "" },
        BrowserWindow: inert, Menu: inert, dialog: dialogApi, protocol: inert, screen: inert, systemPreferences: inert,
        net: { fetch: () => Promise.reject(new Error("offline")) },
        session: { defaultSession: new Proxy({ resolveProxy: () => Promise.resolve("DIRECT") }, { get: (t, k) => (k in t ? t[k] : inert) }) },
        nativeTheme: { themeSource: "system" }, safeStorage, powerMonitor: inert,
      };
      const api = new Function("require", "__dirname", "__filename", "module", "exports", "console",
        src + "\nreturn { relayRun };")(
        n => (n === "electron" ? electronR : nodeRequire(n)), path.join(ROOT, "shell"), path.join(ROOT, "shell", "main.js"), { exports: {} }, {}, quiet);
      /* A relay address is known to a harness start (knownRelayAddress), so the desk reads the channel its record names. */
      const offscreenWas = process.env.ETIUDA_TEST_OFFSCREEN;
      process.env.ETIUDA_TEST_OFFSCREEN = "1";
      await invoke["etiuda:branch-identity"](eventFor(ENGINE_FRAME), true);
      const run = api.relayRun();
      try {
        const v = await invoke["etiuda:team-join"](eventFor(ENGINE_FRAME), "leads");
        const row = ((v && v.leads) || []).filter(r => r && r.team === teamR)[0] || null;
        return row && row.head ? row.head.edition : "nothing";
      } finally {
        if (run) await run.stop();
        if (offscreenWas === undefined) delete process.env.ETIUDA_TEST_OFFSCREEN; else process.env.ETIUDA_TEST_OFFSCREEN = offscreenWas;
      }
    };
    const kept = await relayHeadRow();
    check(kept === "North lamps",
      "st2a an unsigned catalog at a higher rev in the relay mirror leaves the lead's head on the relay team row: " + kept);
    if (process.env.ETIUDA_PLANTS === "off") { asserted++; console.log("  SKIP  st2b lifting plant:head-unsigned-rev (ETIUDA_PLANTS=off)"); }
    else {
      const shown = await relayHeadRow("head-unsigned-rev", line => {
        const opened = line.replace("facts.genuine && ", "");
        return opened === line ? null : opened;
      });
      check(shown === "nothing", "st2b lifting plant:head-unsigned-rev lets that unsigned rev blank the head (FAIL st2a): " + shown);
    }
  }
} catch (e) {
  failed++;
  console.log("  FAIL " + String(e && e.stack || e).split("\n").slice(0, 3).join(" | "));
} finally {
  try { fs.rmSync(LAB, { recursive: true, force: true }); } catch { /* reported below */ }
  check(!fs.existsSync(LAB), "4a the temp folder is gone");
}

console.log("#counts checks=" + asserted + " failed=" + failed + " expected=" + EXPECTED);
if (asserted < EXPECTED) {
  console.log("SUITE DID NOT COMPLETE: " + asserted + " of " + EXPECTED + " checks ran");
  process.exit(78);
}
console.log(failed ? "  RESULT: FAIL " + failed + " of " + asserted : "  RESULT: ok " + asserted + " check(s)");
process.exit(Math.min(failed, 63));
