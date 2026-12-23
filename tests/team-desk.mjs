/* The desk opens a sealed catalog, driven in bare node: the real shell/main.js under stubbed electron, several desks
 * sharing one catalog folder, each with its own desk.json and a stand-in for safeStorage, and the engine's own reader
 * and signature check over what the shell hands the page. Board 834, step 12, slice 4.
 *
 *     node tests/team-desk.mjs        exit code is the number of failed checks, capped at 63
 *
 * THE TEAM FILE IS WHOLE, NOT TRUSTED. It verifies under the lead key it names itself, so a desk pins the lead's key
 * where the ring lists it or at its first admission, and a file under any other key opens nothing after that.
 *
 * THE ORACLE FOR AN OPENED CATALOG IS ITS UNSEALED TWIN. The envelope binds a team and an epoch and not which catalog it
 * carries, so within one team and epoch one sealed file can stand in for another, or an older edition for a newer one.
 * What holds is that each is then judged exactly as the same catalog unsealed: the same parse, the same signature
 * state, the same listing. With no envelope in the folder, a file is handed to the page byte for byte as read.
 *
 * The shell runs from a copy of shell/ in a temp folder, so the folder above it holds no catalog of the checkout's.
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
/* Every reg call answers from a stand-in, never from this machine's registry (tests/reg-stand.cjs): until 2026-10-13
   this leg passed only because no machine policy and no proxy were set on the machine that ran it. Before the shell loads. */
const regStand = nodeRequire("./reg-stand.cjs").regStand(nodeRequire("node:child_process"));
/* The floor: every leg below runs, or the file says it did not complete. */
const PLANTS_OFF = process.env.ETIUDA_PLANTS === "off";
const EXPECTED = 105 - 12 - 7 - 15 - 1 - 6 - 2 + 2 - 1 + 1 + 1; /* 12 retired with the folder team (RETIRED_TWO_TEAMS_ONE_FOLDER), 7 with the conflict sibling of the team file, 16 with a folder team's head, ring and wait and the row's fork (each marked RETIRED); then the six fork and syncer plants (14br to 14bu, 14bv and 14bx; 14bv moved to relay-channel 939h3) and the two sibling plants (14cc, 14cj) retired, and 14by and 14cd moved back as page checks over a stand-in host, and 962s5t7 (its plant line is gone) retired */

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
/* RETIRED checks of the folder channel removed (ids 14ae to 14ai, 14aw to 14ba, 14bb, 14bd to 14bf, 14bh to 14bn, 14bp, 14bq, 14ca, 14cb,
   14cf to 14ci and 962s5t6, and the lifts 14br to 14bu, 14bx, 14cc and 14cj), the folder channel being gone. */

const LAB = fs.mkdtempSync(path.join(os.tmpdir(), "etiuda-team-desk-"));
dropLabWhenGreen(LAB, "team-desk");
const APP = path.join(LAB, "app");
fs.cpSync(path.join(ROOT, "shell"), path.join(APP, "shell"), { recursive: true });
if (process.env.ETIUDA_SHELL_MAIN) fs.copyFileSync(process.env.ETIUDA_SHELL_MAIN, path.join(APP, "shell", "main.js"));
const SRC = shellText(APP);
const EXPOSE = ["sealCatalog", "openSealed", "wrapTeamKey", "readCatalog", "catalogChanged", "isCatalogName", "readRing", "folderAnswers", "catalogFolder"];
const noop = () => {};
const inert = new Proxy(function () {}, { get: () => inert, set: () => true, apply: () => undefined });
const ENGINE_FRAME = { parent: null, url: "file:///C:/lab/engine/etiuda.html" };
const eventFor = () => ({ sender: { id: 1, once: noop }, senderFrame: ENGINE_FRAME, returnValue: undefined });

import { relayizeDesk, carryDesks, relayMirrorOf, relayChannelOf } from "./relay-mirror-desk.mjs";
import { shellText, shellMain, shellRequire } from "./shell-code.cjs";
import { dropLabWhenGreen } from "./lab-owner.mjs";
const allDesks = [];
const knownTeamKeys = new Map();
const deskProgs = new Map();
let rootLead = null, LEAD_PIN = null;

/* Every desk that pins a team is put on the team's relay mirror (tests/relay-mirror-desk.mjs): the folder a leg calls the share stands
   for the relay's copy of the team, and carrying it to a desk's mirror, and the desk's own files back, is the stand-in's (it was the folder
   syncer, with the desk's folder-mirror). */
function syncFolder(dir) {
  carryDesks(allDesks, dir);
}

/* One desk: its own user-data folder and desk.json naming the catalog folder, the shell evaluated afresh over it. The
   safeStorage stand-in is reversible and shows nothing of what it holds. While `flaky.down` is "seal" it seals nothing,
   and while it is "all" it opens nothing either, throwing as Electron's does. */
function loadDesk(ud, flaky, plant) {
  const relay = relayizeDesk(ud);
  const said = [], on = {}, invoke = {};
  const quiet = { log: s => said.push(String(s)), error: s => said.push("ERR " + String(s)), warn: noop };
  const down = () => (flaky && flaky.down) || "";
  const safeStorage = {
    isEncryptionAvailable: () => !down(),
    encryptString: s => { if (down()) throw new Error("unavailable"); return Buffer.from(Buffer.from(String(s), "utf8").map(b => b ^ 0x5a)); },
    decryptString: b => { if (down() === "all") throw new Error("unavailable"); return Buffer.from(Buffer.from(b).map(x => x ^ 0x5a)).toString("utf8"); },
  };
  const electron = {
    app: { getPath: () => ud, setPath: noop, requestSingleInstanceLock: () => false, quit: noop, on: noop, getVersion: () => "0.0.0",
           whenReady: () => new Promise(noop), commandLine: { appendSwitch: noop } },
    ipcMain: { on: (ch, fn) => { on[ch] = fn; }, handle: (ch, fn) => { invoke[ch] = fn; } },
    BrowserWindow: inert, Menu: inert, dialog: inert, net: inert, protocol: inert, session: inert, shell: inert,
    screen: inert, systemPreferences: inert, nativeTheme: { themeSource: "system" }, safeStorage,
  };
  process.env.XDG_CURRENT_DESKTOP = "GNOME"; /* so the shell's Linux keyring switch (tests/shell-office.mjs 14) stays out, on any machine */
  const api = new Function("require", "__dirname", "__filename", "module", "exports", "console",
    shellMain(((plant && plant.src) || SRC) + "\nreturn { " + EXPOSE.join(", ") + ", teamOf: pin => { const v = editionTeam.get(String(pin || '')); return v === undefined ? null : String(v); } };"))(shellRequire(n => (n === "electron" ? electron : nodeRequire(n)), path.join(APP, "shell"), ((plant && plant.src) || SRC), { console: quiet }),
    path.join(APP, "shell"), path.join(APP, "shell", "main.js"), { exports: {} }, {}, quiet);
  const ask = async (ch, ...args) => {
    const res = await Promise.resolve(invoke[ch](eventFor(), ...args));
    if (ch === "etiuda:branch-write") syncFolder(relay && relay.store);
    return res;
  };
  const ipc = (ch, ...args) => {
    const e = eventFor();
    on[ch](e, ...args);
    if (ch === "etiuda:desk") syncFolder(relay && relay.store);
    return e.returnValue;
  };
  const envelope = () => JSON.parse(fs.readFileSync(path.join(ud, "desk.json"), "utf8"));
  const close = () => {
    const idx = allDesks.indexOf(deskObj);
    if (idx >= 0) allDesks.splice(idx, 1);
    for (const k of Array.from(deskProgs.keys())) {
      if (k.startsWith(ud + ":")) deskProgs.delete(k);
    }
  };
  const deskObj = { api, ask, ipc, on, invoke, said, ud, envelope, close, relay };
  allDesks.push(deskObj);
  return deskObj;
}
/* `team` named: the desk pins its lead under that team (`lead` as given, else LEAD) as a desk joined by invitation does. */
function newDesk(name, folder, flaky, plant, team, lead) {
  const ud = path.join(LAB, name);
  fs.mkdirSync(ud, { recursive: true });
  const pin = lead || LEAD_PIN;
  fs.writeFileSync(path.join(ud, "desk.json"),
    JSON.stringify(Object.assign({ kind: "etiuda-desk", schema: 1, keys: { eCatalogFolder: folder, eUiLang: "en" } },
      team ? { teamPins: { [team]: { keyId: pin.keyId, public: pin.public } } } : {})), "utf8");
  const d = loadDesk(ud, flaky, plant);
  syncFolder(folder);
  return d;
}
const folder = name => { const f = path.join(LAB, name); fs.mkdirSync(f, { recursive: true }); return f; };
const walk = dir => fs.readdirSync(dir, { withFileTypes: true })
  .reduce((out, e) => out.concat(e.isDirectory() ? walk(path.join(dir, e.name)) : [path.join(dir, e.name)]), []);

try {
  const SHARE = folder("share");
  /* The lead and the team first: a desk on a relay team pins its lead from the start, by its invitation. */
  const pubHex = k => k.export({ type: "spki", format: "der" }).subarray(-32).toString("hex");
  const lead = crypto.generateKeyPairSync("ed25519"), forger = crypto.generateKeyPairSync("ed25519");
  const LEAD = { keyId: "lamp-lead", public: pubHex(lead.publicKey) };
  rootLead = LEAD;
  LEAD_PIN = LEAD;
  const TEAM = "t-" + crypto.randomBytes(8).toString("hex");
  const D1 = newDesk("one", SHARE, null, null, TEAM);

  /* ---- the page: the engine's own modules over the real preload, answered by the first desk's shell ------------- */
  const ipcRenderer = {
    sendSync: (ch, ...args) => {
      if (ch === "etiuda:catalog") return null;
      if (ch === "etiuda:host") return { platform: "win32", backdrop: null, deskFile: path.join(D1.ud, "desk.json"), home: D1.ud };
      return D1.ipc(ch, ...args);
    },
    send: (ch, ...args) => { if (D1.on[ch]) D1.ipc(ch, ...args); },
    invoke: (ch, ...args) => new Promise(r => setImmediate(() => r(D1.invoke[ch] ? D1.invoke[ch](eventFor(), ...args) : undefined))),
    on: noop,
  };
  globalThis.window = { addEventListener: noop, removeEventListener: noop };
  globalThis.document = { visibilityState: "visible", addEventListener: noop, removeEventListener: noop };
  const contextBridge = { exposeInMainWorld: (k, v) => { window[k] = v; }, executeInMainWorld: noop };
  new Function("require", fs.readFileSync(path.join(ROOT, "shell", "preload.js"), "utf8"))(
    n => (n === "electron" ? { contextBridge, ipcRenderer } : nodeRequire(n)));
  const V2 = await import(MOD("catalog-v2.js"));
  const CAT = await import(MOD("catalog.js"));
  const TR = await import(MOD("catalog-trust.js"));

  /* ---- the lead, the ring, and catalogs invented from nothing -------------------------------------------------- */
  const sign = (doc, key, keyId) => {
    const out = JSON.parse(JSON.stringify(doc));
    delete out.sig;
    out.sig = { alg: "Ed25519", keyId: keyId };
    out.sig.value = crypto.sign(null, Buffer.from(V2.v2SignedBytes(out)), key).toString("hex");
    return out;
  };
  const catalog = (id, rev, name, date) => sign({ format: 2, kind: "etiuda-catalog", id: id, rev: rev, name: name, date: date,
    langs: [{ code: "en", label: "EN" }],
    tags: [{ id: "t-op", kind: "shelf", label: { en: "Openers" } }],
    cards: [{ id: "c-warm", shelf: "t-op", bodyShape: "plain", title: { en: "Warm opening" }, body: { en: "Good day, " + name + "." } },
            { id: "c-thanks", shelf: "t-op", bodyShape: "plain", title: { en: "Thanks" }, body: { en: "Thank you for waiting." } }] },
    lead.privateKey, LEAD.keyId);
  const text = doc => JSON.stringify(doc, null, 1) + "\n";
  const A1 = text(catalog("lamp-shop", 1, "Lamp Shop", "2026-02-01")), A2 = text(catalog("lamp-shop", 2, "Lamp Shop", "2026-02-02"));
  const A3 = text(catalog("lamp-shop", 3, "Lamp Shop", "2026-02-03")), B1 = text(catalog("tea-room", 1, "Tea Room", "2026-02-01"));
  /* Edition 2 told apart by its epoch, so a read of the mirror says which envelope it opened: the mirror keeps the edition
     before while a newer one waits for its key. */
  const A2At = epoch => text(catalog("lamp-shop", 2, "Lamp Shop", "2026-03-" + String(10 + epoch)));
  let clock = Date.now();
  const put = (dir, name, t) => {
    clock += 1000;
    const p = path.join(dir, name);
    fs.writeFileSync(p, t, "utf8");
    try { fs.utimesSync(p, clock / 1000, clock / 1000); } catch {}
    syncFolder(dir);
  };
  const ring = { format: 1, kind: "etiuda-ring", keys: ["lamp-shop", "tea-room"].map(c => ({ catalog: c, keyId: LEAD.keyId, alg: "Ed25519", public: LEAD.public })) };
  put(SHARE, "etiuda-ring.json", JSON.stringify(ring));

  const K1 = crypto.randomBytes(32), K2 = crypto.randomBytes(32), K3 = crypto.randomBytes(32), KF = crypto.randomBytes(32);
  const seal = (key, epoch, t, team) => {
    if (key) knownTeamKeys.set((team || TEAM) + ":" + epoch, key);
    return JSON.stringify(D1.api.sealCatalog(key, team || TEAM, epoch, t));
  };
  const entry = (who, key, epoch, team) => {
    if (key) knownTeamKeys.set((team || TEAM) + ":" + epoch, key);
    return { desk: { id: who.id, key: who.key, box: who.box },
      wrap: D1.api.wrapTeamKey(key, who.box, team || TEAM, epoch, who.id) };
  };
  const teamFile = (o) => sign(Object.assign({ format: 1, kind: "etiuda-team", id: o.team || TEAM, catalogs: o.catalogs || ["lamp-shop", "tea-room"],
    lead: { keyId: o.keyId || LEAD.keyId, public: o.public || LEAD.public }, sealed: true, exportsSealed: o.exportsSealed === true,
    epoch: o.epoch, roster: o.roster }, o.handover ? { handover: o.handover } : {}, o.ring ? { ring: o.ring } : {}, o.rev !== undefined ? { rev: o.rev } : {}, { channel: o.channel || relayChannelOf(o.team || TEAM) }), o.signer || lead.privateKey, o.keyId || LEAD.keyId);
  const epochs = (D, team) => Object.keys(((D.envelope().teamKeys || {})[team || TEAM]) || {}).sort().join();
  const read = async (D, name) => ((await D.ask("etiuda:catalog-read", name)) || {}).text;
  const row = async (D, name) => ((await D.ask("etiuda:catalog-files")) || []).find(r => r.name === name) || null;
  const facts = r => r ? JSON.stringify([r.cards, r.edition, r.macros, r.intents, r.cats, r.id, r.rev, r.grew, r.sha]) : "no row";
  /* What the page makes of a text: the engine's one reader, then the signature state against the ring beside it. */
  const judged = async t => {
    let c;
    try { c = CAT.parseCatalogFile(t); } catch (e) { return "refused"; }
    return JSON.stringify([c, CAT.catalogDocOf(c), await TR.catalogTrust(c)]);
  };

  /* ---- 14a, the control: nothing sealed, nothing changes ------------------------------------------------------ */
  const PLAIN = folder("plain"), D0 = newDesk("zero", PLAIN);
  fs.writeFileSync(path.join(PLAIN, "etiuda-ring.json"), JSON.stringify(ring), "utf8");
  put(PLAIN, "twin-a2.ec", A2);
  const plainRead = await read(D0, "twin-a2.ec"), plainBoot = D0.api.readCatalog(), plainRow = facts(await row(D0, "twin-a2.ec"));
  put(PLAIN, "etiuda-team.json", JSON.stringify(teamFile({ epoch: 1, roster: [] })));
  const teamRead = await read(D0, "twin-a2.ec"), teamBoot = D0.api.readCatalog(), teamRow = facts(await row(D0, "twin-a2.ec"));
  check(plainRead === A2 && plainBoot === A2.trim() && teamRead === A2 && teamBoot === A2.trim() && teamRow === plainRow
    && !("teamKeys" in D0.envelope()),
    "14a THE CONTROL: an unsealed catalog is handed to the page byte for byte, read by name and at boot, with and without a"
    + " team file beside it, and its listing row is the same (" + A2.length + " bytes, row " + (teamRow === plainRow ? "equal" : "differs") + ")");

  /* ---- before the desk is admitted --------------------------------------------------------------------------- */
  const me1 = await D1.ask("etiuda:branch-identity", true);
  const D2 = newDesk("two", SHARE, null, null, TEAM), me2 = await D2.ask("etiuda:branch-identity", true);
  const D5 = newDesk("five", SHARE, null, null, TEAM), me5 = await D5.ask("etiuda:branch-identity", true);
  const envA2 = seal(K1, 1, A2);
  put(SHARE, "lamps.ec", envA2);
  const before = await read(D1, "lamps.ec");
  const beforeRow = await row(D1, "lamps.ec");
  check(before === envA2 && await judged(before) === "refused" && D1.api.readCatalog() === null && beforeRow && beforeRow.cards === -1,
    "14b with no team file, a sealed catalog is handed as the envelope it is, which the page's reader refuses; boot finds no"
    + " catalog and the listing row reads " + (beforeRow ? beforeRow.cards : "nothing") + " cards");

  /* ---- the first admission: the lead's team file wraps the team key for desks one and five ------------------- */
  put(SHARE, "etiuda-team.json", JSON.stringify(teamFile({ epoch: 1, roster: [entry(me1, K1, 1), entry(me5, K1, 1)] })));
  const opened = await read(D1, "lamps.ec");
  const twinA2 = await judged(A2);
  check(opened === A2.trim() && await judged(opened) === twinA2 && twinA2 !== "refused" && JSON.parse(twinA2)[2] === V2.V2_SIG_VALID,
    "14c admitted, the desk opens the envelope and hands the page the catalog inside, judged exactly as its unsealed twin:"
    + " the same parse and the same signature state (" + (twinA2 === "refused" ? "refused" : JSON.parse(twinA2)[2]) + ")");
  const env1 = D1.envelope();
  check(JSON.stringify(env1.teamPins) === JSON.stringify({ [TEAM]: LEAD }) && epochs(D1) === "1",
    "14d the desk pins the lead's key for the team and keeps the epoch's key in its envelope: pins "
    + Object.keys(env1.teamPins || {}).length + ", epochs kept " + epochs(D1));
  const rowA2 = facts(await row(D1, "lamps.ec")), rowTwin = facts(await row(D0, "twin-a2.ec"));
  check(rowA2 === rowTwin && D1.api.readCatalog() === A2.trim(),
    "14e the listing reads the envelope as its twin (cards, edition, counts, id, edition number, grew, hash), the row no longer"
    + " remembered as unreadable, and boot is handed the catalog inside: " + rowA2);

  /* ---- the S2 read's two cases, through the reader ----------------------------------------------------------- */
  put(SHARE, "lamps.ec", seal(K1, 1, B1));
  const swapped = await read(D1, "lamps.ec"), twinB1 = await judged(B1);
  check(swapped === B1.trim() && await judged(swapped) === twinB1 && JSON.parse(twinB1)[0].id === "tea-room",
    "14f another catalog's envelope under this catalog's name is judged as that other catalog unsealed: id "
    + (twinB1 === "refused" ? "refused" : JSON.parse(twinB1)[0].id) + ", the same parse and signature state as its twin");
  /* The share's older copy never rolls the mirror back (the syncer's rev floor), so the reader's case is planted in the mirror. */
  put(SHARE, "lamps.ec", seal(K1, 1, A1));
  fs.writeFileSync(path.join(relayMirrorOf(D1.ud, TEAM), "lamps.ec"), seal(K1, 1, A1), "utf8");
  const older = await read(D1, "lamps.ec"), twinA1 = await judged(A1);
  check(older === A1.trim() && await judged(older) === twinA1 && JSON.parse(twinA1)[0].rev === 1
    && facts(await row(D1, "lamps.ec")) !== rowA2,
    "14g an older edition's envelope in place of the newer is judged as that older edition unsealed: edition number "
    + (twinA1 === "refused" ? "refused" : JSON.parse(twinA1)[0].rev) + ", the same parse and signature state as its twin");
  put(SHARE, "lamps.ec", envA2);

  check((await read(D5, "lamps.ec")) === A2.trim(), "14y desk five, on the same roster, opens the same envelope with its own wrap");

  /* ---- outside the team ---------------------------------------------------------------------------------------- */
  const strange = await read(D2, "lamps.ec");
  const env2 = D2.envelope();
  /* 14h, moved. It said: a desk the roster does not carry opens nothing: it is handed the envelope, keeps no key, and pins no lead, though the
     ring lists that key, since a ring pins nothing (review 14). Its lead is pinned by its invitation now, so the pin is the invitation's and
     stays so; it says: opens nothing, keeps no key, and its pin is the lead its invitation named and no other. */
  check(strange === envA2 && !("teamKeys" in env2) && JSON.stringify(env2.teamPins) === JSON.stringify({ [TEAM]: LEAD }),
    "14h a desk the roster does not carry opens nothing: it is handed the envelope, keeps no key, and its pin stays the lead its invitation"
    + " named, whatever the ring lists (" + (strange === envA2 ? "envelope" : "opened") + ")");

  /* ---- a team file under another key, after the pin: a forger names the team, the lead's keyId and desk one ---- */
  const forged = teamFile({ epoch: 2, public: pubHex(forger.publicKey), signer: forger.privateKey, roster: [entry(me1, KF, 2)] });
  put(SHARE, "etiuda-team.json", JSON.stringify(forged));
  const envF = seal(KF, 2, A3);
  put(SHARE, "forged.ec", envF);
  const viaForger = await read(D1, "forged.ec");
  const env1f = D1.envelope();
  check((viaForger === envF || viaForger === "") && epochs(D1) === "1" && JSON.stringify(env1f.teamPins) === JSON.stringify({ [TEAM]: LEAD })
    && D1.said.filter(l => /signed by a key other than the lead's/.test(l)).length === 1,
    "14i THE CONTROL: a team file signed by a key other than the pinned one opens nothing: its envelope is handed as it is,"
    + " no key is kept from it, the pin stands, and the log says so once");
  check(await read(D1, "lamps.ec") === A2.trim(),
    "14j and the key the desk kept before it still opens the team's own edition");

  /* ---- a new epoch: the lead removes desk five ------------------------------------------------------------------ */
  put(SHARE, "etiuda-team.json", JSON.stringify(teamFile({ epoch: 2, roster: [entry(me1, K2, 2)] })));
  put(SHARE, "lamps-3.ec", seal(K2, 2, A3));
  const newer = await read(D1, "lamps-3.ec"), still = await read(D1, "lamps.ec");
  check(newer === A3.trim() && still === A2.trim() && epochs(D1) === "1,2",
    "14k after a new epoch the desk opens the edition sealed under it and still opens the one sealed before, from the key it"
    + " kept: epochs kept " + epochs(D1));
  const fiveOld = await read(D5, "lamps.ec"), fiveNew = await read(D5, "lamps-3.ec");
  check(fiveOld === A2.trim() && JSON.parse(fiveNew).kind === "etiuda-sealed",
    "14l a desk removed at the new epoch opens what was sealed while it was on the roster and not what is sealed after: "
    + (fiveOld === A2.trim() ? "old opens" : "old shut") + ", " + (fiveNew === A3.trim() ? "new opens" : "new shut"));

  /* ---- what is kept, and where -------------------------------------------------------------------------------- */
  const D1b = loadDesk(D1.ud);
  put(SHARE, "etiuda-team.json", JSON.stringify(forged));
  const rL3 = await read(D1b, "lamps-3.ec");
  const rL = await read(D1b, "lamps.ec");
  const rF = await read(D1b, "forged.ec");
  check(rL3 === A3.trim() && rL === A2.trim() && (rF === envF || rF === ""),
    "14m a fresh run of the shell reads the pin and both keys back from desk.json: both editions open, and the file under"
    + " the other key still opens nothing");
  const spellings = k => [k.toString("hex"), k.toString("hex").toUpperCase(), k.toString("base64"), k.toString("base64url"),
    JSON.stringify(Array.from(k))];
  const files = walk(LAB).filter(f => f.indexOf(path.join(LAB, "app")) !== 0);
  const found = (k, list) => list.reduce((n, f) => {
    const b = fs.readFileSync(f), s = b.toString("utf8").replace(/\s+/g, "");
    return n + spellings(k).filter(x => s.indexOf(x.replace(/\s+/g, "")) >= 0).length + (b.indexOf(k) >= 0 ? 1 : 0);
  }, 0);
  const probe = path.join(LAB, "probe.txt");
  fs.writeFileSync(probe, "x" + K1.toString("base64url") + "x");
  const control = found(K1, [probe]);
  fs.unlinkSync(probe);
  check(found(K1, files) === 0 && found(K2, files) === 0 && control === 1,
    "14n neither team key is in any file the desks or the folder hold, in six spellings over " + files.length
    + " files, and the scan finds a key planted in one (" + control + ")");

  /* ---- first admission where no ring speaks, and a file that admits nobody ----------------------------------- */
  const TEAM3 = "t-" + crypto.randomBytes(8).toString("hex");
  const LONE = folder("lone"), D3 = newDesk("three", LONE, null, null, TEAM3), me3 = await D3.ask("etiuda:branch-identity", true);
  put(LONE, "lone.ec", seal(K1, 1, A2, TEAM3));
  put(LONE, "etiuda-team.json", JSON.stringify(teamFile({ team: TEAM3, epoch: 1, roster: [] })));
  const unpinned = await read(D3, "lone.ec");
  /* 14o, moved. It said: where no ring lists the lead, a team file that does not admit this desk is trusted for nothing: no pin, no key.
     A desk's lead is pinned by its invitation now, so the pin is there from the start and unchanged; it says: a team file that does not
     admit this desk gives it nothing: no key, the pin the invitation made as it was. */
  check(JSON.parse(unpinned).kind === "etiuda-sealed" && JSON.stringify(D3.envelope().teamPins) === JSON.stringify({ [TEAM3]: LEAD }) && !("teamKeys" in D3.envelope()),
    "14o a team file that does not admit this desk gives it nothing: no key, and the lead its invitation pinned stays the pin");
  put(LONE, "etiuda-team.json", JSON.stringify(teamFile({ team: TEAM3, epoch: 1, roster: [entry(me3, K1, 1, TEAM3)] })));
  check(await read(D3, "lone.ec") === A2.trim() && JSON.stringify(D3.envelope().teamPins) === JSON.stringify({ [TEAM3]: LEAD }),
    "14p the first file that admits this desk gives it the key and opens the catalog, under the lead its invitation pinned (was: pins its lead where no ring lists it)");
  const altered = JSON.parse(JSON.stringify(teamFile({ team: TEAM3, epoch: 2, roster: [entry(me3, K2, 2, TEAM3)] })));
  altered.exportsSealed = true;
  put(LONE, "etiuda-team.json", JSON.stringify(altered));
  put(LONE, "lone-2.ec", seal(K2, 2, A3, TEAM3));
  const rLone2 = await read(D3, "lone-2.ec");
  check((!rLone2 || JSON.parse(rLone2).kind === "etiuda-sealed") && epochs(D3, TEAM3) === "1"
    && D3.said.some(l => /not a team file whole/.test(l)),
    "14q a team file changed after it was signed is not whole and opens nothing, under the pinned lead's own keyId");

  const RINGED = folder("ringed"), D8 = newDesk("eight", RINGED, null, null, TEAM3);
  await D8.ask("etiuda:branch-identity", true);
  fs.writeFileSync(path.join(RINGED, "etiuda-ring.json"), JSON.stringify(ring), "utf8");
  put(RINGED, "etiuda-team.json", JSON.stringify(teamFile({ team: TEAM3, epoch: 1, roster: [], public: pubHex(forger.publicKey), signer: forger.privateKey })));
  put(RINGED, "lone.ec", seal(K1, 1, A2, TEAM3));
  const rLone8 = await read(D8, "lone.ec");
  /* 14z, moved. It said: a ring that lists the lead's key for the team's catalogs vouches for that key only: a file whose lead is another key
     gets no pin from it (no pin at all). The pin is the invitation's now: a file whose lead is another key opens nothing and changes no pin. */
  check((!rLone8 || JSON.parse(rLone8).kind === "etiuda-sealed") && JSON.stringify(D8.envelope().teamPins) === JSON.stringify({ [TEAM3]: LEAD }),
    "14z a file whose lead is another key than the one this desk's invitation pinned opens nothing and changes no pin");

  /* ---- an admission arriving while the desk runs --------------------------------------------------------------- */
  const LATE = folder("late"), D6 = newDesk("six", LATE, null, null, TEAM3), me6 = await D6.ask("etiuda:branch-identity", true);
  put(LATE, "late.ec", seal(K1, 1, A2, TEAM3));
  const sent = [];
  const win = { isDestroyed: () => false, webContents: { send: (...a) => sent.push(a) } };
  D6.api.catalogChanged(win);
  const quietBefore = sent.filter(a => a[0] === "etiuda:catalog-file").length;
  put(LATE, "etiuda-team.json", JSON.stringify(teamFile({ team: TEAM3, epoch: 1, roster: [entry(me6, K1, 1, TEAM3)] })));
  D6.api.catalogChanged(win);
  const offered = sent.filter(a => a[0] === "etiuda:catalog-file");
  check(D6.api.isCatalogName("etiuda-team.json") && !D6.api.isCatalogName("etiuda-team.json.tmp") && quietBefore === 0
    && offered.length === 1 && offered[0][1] === A2.trim() && offered[0][2] === "late.ec",
    "14r the team file is watched with the catalogs, and an admission arriving while the desk runs offers the catalog it"
    + " opens: " + quietBefore + " offer before, " + offered.length + " after, of " + (offered[0] ? offered[0][2] : "nothing"));

  /* ---- the shapes a desk refuses before it opens anything ------------------------------------------------------ */
  const nested = JSON.stringify(D1.api.sealCatalog(K1, TEAM, 1, envA2));
  put(SHARE, "nested.ec", nested);
  const rNested = await read(D1, "nested.ec");
  check(rNested === nested || rNested === "",
    "14s an envelope sealed inside another is handed as it is, never opened twice into a catalog");
  const later = Object.assign(JSON.parse(envA2), { epoch: 3 });
  put(SHARE, "epoch-3.ec", JSON.stringify(later));
  const rLater = await read(D1, "epoch-3.ec");
  check((!rLater || JSON.parse(rLater).epoch === 3),
    "14t an envelope naming an epoch the desk holds no key for opens nothing");
  const ownLine = path.join(D1.ud, "desk.json");
  const deskJson = fs.readFileSync(ownLine, "utf8");
  check(!/"teamKeys":\{[^}]*[0-9a-f]{64}/.test(deskJson) && /"teamKeys":\{"t-[0-9a-f]{16}":\{"1":"[A-Za-z0-9+/=]+","2":"[A-Za-z0-9+/=]+"\}\}/.test(deskJson),
    "14u the desk envelope holds each epoch's key sealed, under its team and epoch, and no 64-character hex beside them");

  /* ---- the controls' own controls --------------------------------------------------------------------------- */
  const logged = [D0, D1, D2, D3, D5, D6].reduce((all, D) => all.concat(D.said), []).join("\n");
  check(logged.length > 0 && [K1, K2, KF].every(k => spellings(k).every(x => logged.indexOf(x) < 0)),
    "14v no shell's log holds a team key in any spelling, over " + logged.split("\n").length + " logged lines");
  const D7 = newDesk("seven", SHARE, null, null, TEAM);
  check(JSON.parse(await read(D7, "lamps.ec")).kind === "etiuda-sealed" && !("branch" in D7.envelope()),
    "14w a desk with no identity of its own is on no roster: it opens nothing and makes no key pair to find out");
  const leadOff = teamFile({ epoch: 1, roster: [entry(me1, K1, 1)] });
  delete leadOff.sig;
  put(SHARE, "etiuda-team.json", JSON.stringify(leadOff));
  const D1c = loadDesk(D1.ud);
  check(await read(D1c, "lamps.ec") === A2.trim() && JSON.stringify(D1c.envelope().teamPins) === JSON.stringify({ [TEAM]: LEAD }),
    "14x an unsigned team file takes nothing away: the kept key opens what it opened and the pin stands");

  /* ---- the desk's own file: what the page writes after an edit, grown from the catalog it was handed ----------- */
  const OWN = folder("own"), D9 = newDesk("nine", OWN, null, null, TEAM), me9 = await D9.ask("etiuda:branch-identity", true);
  const D12 = newDesk("twelve", OWN, null, null, TEAM), me12 = await D12.ask("etiuda:branch-identity", true);
  const D13 = newDesk("thirteen", OWN, null, null, TEAM);
  await D13.ask("etiuda:branch-identity", true);
  fs.writeFileSync(path.join(OWN, "etiuda-ring.json"), JSON.stringify(ring), "utf8");
  put(OWN, "etiuda-team.json", JSON.stringify(teamFile({ epoch: 1, roster: [entry(me9, K1, 1), entry(me12, K1, 1)] })));
  put(OWN, "lamps.ec", seal(K1, 1, A2));
  put(OWN, "tea.ec", B1);
  /* The page's branchCatalog over a handed text: the desk's id ending in eight hex of the grown-from id, and grew. */
  const grownFrom = (handed, who, name) => {
    const doc = JSON.parse(handed), from = { id: doc.id, rev: doc.rev };
    const hex8 = crypto.createHash("sha256").update(String(from.id)).digest("hex").slice(0, 8);
    delete doc.sig;
    doc.id = who.id + "-" + hex8;
    doc.rev = 1;
    // The edition's pin as the engine's pinned() makes it: the signed bytes of the catalog handed.
    doc.grew = { id: from.id, rev: from.rev, sha: "sha256:" + crypto.createHash("sha256").update(Buffer.from(V2.v2SignedBytes(JSON.parse(handed)))).digest("hex") };
    doc.desk = { id: who.id, key: who.key, box: who.box };
    return { stem: name + "-" + hex8, text: JSON.stringify(doc), file: path.join(OWN, "desks", who.id, name + "-" + hex8 + ".ec") };
  };
  const holding = needle => walk(OWN).filter(f => fs.readFileSync(f, "utf8").indexOf(needle) >= 0).length;
  const lamps = grownFrom(await read(D9, "lamps.ec"), me9, "lamps");
  const lampsId = JSON.parse(lamps.text).id;
  const landed = () => (fs.existsSync(lamps.file) ? JSON.parse(fs.readFileSync(lamps.file, "utf8")) : {});
  const ownRow = async D => ((await D.ask("etiuda:catalog-files")) || []).find(r => !!r.desk && r.desk.id === me9.id && r.id === lampsId) || null;
  const said = r => JSON.stringify(r);
  const sealedW = await D9.ask("etiuda:branch-write", lamps.stem, lamps.text);
  const env9 = landed(), inner9 = env9.kind === "etiuda-sealed" ? D1.api.openSealed(K1, env9) : null;
  const signed9 = inner9 ? JSON.parse(inner9) : {};
  const again = await D9.ask("etiuda:branch-write", lamps.stem, lamps.text);
  const edited = JSON.stringify(Object.assign(JSON.parse(lamps.text), { name: "Lamp Shop, edited" }));
  const freshDesk = loadDesk(D9.ud);
  const freshW = await freshDesk.ask("etiuda:branch-write", lamps.stem, edited);
  freshDesk.close();
  const env9b = landed(), inTeam = await ownRow(D12), outside = await ownRow(D13);
  check(JSON.parse(lamps.text).grew.id === "lamp-shop" && said(sealedW) === said({ ok: true, rev: 1 })
    && env9.team === TEAM && env9.epoch === 1 && inner9 === JSON.stringify(Object.assign(JSON.parse(lamps.text),
      { rev: 1, hash: signed9.hash, sig: signed9.sig }), null, 1) + "\n"
    && said(again) === said({ ok: true, unchanged: true, rev: 1 }) && said(freshW) === said({ ok: true, rev: 2 })
    && env9b.kind === "etiuda-sealed" && env9b.epoch === 1 && holding("Good day, Lamp Shop.") === 0
    && outside === null && !!inTeam && inTeam.rev === 2 && inTeam.grew.id === "lamp-shop",
    "14aa the desk's own file of a catalog it opened from an envelope lands as an envelope under the team's key, the signed file"
    + " inside it, also from a fresh run of the shell that has not opened the catalog; a desk without the key cannot open it and"
    + " does not list it, a desk on the roster lists it as genuine: " + said(sealedW) + ", " + said(again) + ", " + said(freshW)
    + ", the catalog's text in " + holding("Good day, Lamp Shop.") + " file(s) of the share, listed by the outsider "
    + (outside ? "yes" : "no") + ", by the member " + (inTeam ? "yes" : "no"));
  const teaHanded = await read(D9, "tea.ec"), tea = grownFrom(teaHanded, me9, "tea");
  const teaW = await D9.ask("etiuda:branch-write", tea.stem, tea.text);
  const teaOut = fs.existsSync(tea.file) ? fs.readFileSync(tea.file, "utf8") : "";
  const teaBack = teaOut ? JSON.parse(teaOut) : {};
  check(teaHanded === B1 && JSON.stringify(teaW) === JSON.stringify({ ok: true, rev: 1 })
    && teaOut === JSON.stringify(Object.assign(JSON.parse(tea.text), { rev: 1, hash: teaBack.hash, sig: teaBack.sig }), null, 1) + "\n",
    "14AA THE CONTROL: on the same admitted desk, its own file of an unsealed catalog is written as the page sent it, with"
    + " the edition, hash and signature the shell adds: " + JSON.stringify(teaW) + ", " + teaOut.length + " bytes");

  /* ---- a new epoch removes desk twelve: the desk's next write stands under the newest key it keeps --------------- */
  const lamps12 = grownFrom(await read(D12, "lamps.ec"), me12, "lamps");
  const file12 = path.join(OWN, "desks", me12.id, path.basename(lamps12.file));
  put(OWN, "etiuda-team.json", JSON.stringify(teamFile({ epoch: 2, roster: [entry(me9, K2, 2)] })));
  const resealed = await D9.ask("etiuda:branch-write", lamps.stem, edited);
  const env9c = landed(), mine = await ownRow(D9), removed = await ownRow(D12);
  check(said(resealed) === said({ ok: true, rev: 3 }) && env9c.kind === "etiuda-sealed" && env9c.epoch === 2
    && D1.api.openSealed(K1, env9c) === null && D1.api.openSealed(K2, env9c) !== null && !!mine && mine.rev === 3 && removed === null,
    "14ac after a new epoch the same file, written again, is sealed under the newest key the desk keeps: " + said(resealed)
    + ", epoch " + env9c.epoch + "; the writer lists it " + (mine ? "yes" : "no") + ", the desk removed at the epoch "
    + (removed ? "yes" : "no"));

  /* ---- the desk removed at that epoch writes nothing, in this run or a fresh one, until the lead lets it in again -- */
  {
    const d12b = loadDesk(D12.ud);
    const out12 = [await D12.ask("etiuda:branch-write", lamps12.stem, lamps12.text),
      await d12b.ask("etiuda:branch-write", lamps12.stem, lamps12.text)];
    d12b.close();
    const none12 = !fs.existsSync(file12);
    put(OWN, "etiuda-team.json", JSON.stringify(teamFile({ epoch: 3, roster: [entry(me12, K3, 3)] })));
    const back12 = await D12.ask("etiuda:branch-write", lamps12.stem, lamps12.text);
    const env12 = fs.existsSync(file12) ? JSON.parse(fs.readFileSync(file12, "utf8")) : {};
    put(OWN, "etiuda-team.json", JSON.stringify(teamFile({ epoch: 2, roster: [entry(me9, K2, 2)] })));
    check(out12.every(r => said(r) === said({ ok: false, held: true })) && none12 && said(back12) === said({ ok: true, rev: 1 })
      && env12.kind === "etiuda-sealed" && env12.epoch === 3 && D1.api.openSealed(K3, env12) !== null
      && D1.api.openSealed(K1, env12) === null && holding("Good day, Lamp Shop.") === 0,
      "14aj a desk the team file leaves off its roster at an epoch newer than any key it keeps holds its own file, in the run"
      + " that opened the catalog and in a fresh one, and writes nothing the old epoch's key opens: " + out12.map(said).join(", ")
      + ", a file on the share " + (none12 ? "no" : "yes") + "; let in again at epoch 3, it writes " + said(back12)
      + " sealed under epoch " + env12.epoch);
  }

  /* ---- Export: what the page made from a catalog that came sealed leaves this desk sealed, and nothing else changes - */
  {
    const SAVED = folder("saved");
    process.env.ETIUDA_TEST_SAVE_AS = SAVED;
    const made = text(catalog("lamp-export", 1, "Lamp Shop", "2026-02-04"));
    const lampFrom = { id: "lamp-shop", sha: JSON.parse(lamps.text).grew.sha }, teaFrom = { id: "tea-room", sha: "sha256:" + "0".repeat(64) };
    const exportAs = async (D, name, from, bytes) => {
      await D.ask("etiuda:choose-catalog-save", "Export", name, "Catalogs");
      const r = await D.ask("etiuda:write-catalog-save", bytes === undefined ? made : bytes, from);
      // The file's text read again from the disk is a saved file's answer alone, and these checks read the file themselves.
      if (r) delete r.back;
      const at = path.join(SAVED, name);
      return { r: r, text: fs.existsSync(at) ? fs.readFileSync(at, "utf8") : null };
    };
    const inSaved = needle => walk(SAVED).filter(f => fs.readFileSync(f, "utf8").indexOf(needle) >= 0).length;
    /* The lead's word on exports, as Studio writes it for every team it makes: sealed. 14ar turns it to false. */
    put(OWN, "etiuda-team.json", JSON.stringify(teamFile({ epoch: 2, roster: [entry(me9, K2, 2)], exportsSealed: true })));
    const sealedOut = await exportAs(D9, "Lamp Shop.ec", lampFrom), env = sealedOut.text ? JSON.parse(sealedOut.text) : {};
    const byMember = env.kind === "etiuda-sealed" ? (await (async () => { put(OWN, "lamp-copy.ec", sealedOut.text);
      const d578 = loadDesk(D9.ud);
      const t = await read(d578, "lamp-copy.ec"); d578.close(); fs.unlinkSync(path.join(OWN, "lamp-copy.ec")); return t; })()) : "";
    check(said(sealedOut.r) === said({ name: "Lamp Shop.ec", ok: true, sealed: true }) && env.team === TEAM && env.epoch === 2
      && D1.api.openSealed(K2, env) === made && byMember === made.trim() && inSaved("Good day, Lamp Shop.") === 0,
      "14ao an export the page made from a catalog that came sealed is written sealed for that team under the newest key the"
      + " desk keeps, the page's text inside it byte for byte, and a member opens it: " + said(sealedOut.r) + ", epoch " + env.epoch
      + ", the catalog's text in " + inSaved("Good day, Lamp Shop.") + " file(s) of the save folder");
    /* Export made from what grew from the sealed catalog: never in the clear. Sealed for the team, or refused and nothing written. */
    const notPlain = (p, bytes) => (said(p.r) === said({ name: p.r.name, ok: false, sealed: true }) && p.text === null)
      || (said(p.r) === said({ name: p.r.name, ok: true, sealed: true }) && !!p.text && p.text !== (bytes || made)
        && (() => { try { const e = JSON.parse(p.text); return e.kind === "etiuda-sealed" && e.team === TEAM && D1.api.openSealed(K2, e) === (bytes || made); } catch { return false; } })());
    const sealedFor = (p, bytes) => said(p.r) === said({ name: p.r.name, ok: true, sealed: true }) && notPlain(p, bytes);
    const refusedNone = p => said(p.r) === said({ name: p.r.name, ok: false, sealed: true }) && p.text === null;
    const how = p => (p.text === null ? "no file" : p.text.indexOf("etiuda-sealed") >= 0 ? "sealed" : "in the clear");
    const pinA1 = "sha256:" + crypto.createHash("sha256").update(Buffer.from(V2.v2SignedBytes(JSON.parse(A1)))).digest("hex");
    const oldOut = await exportAs(D9, "Old edition.ec", { id: "lamp-shop", sha: pinA1 });
    check(notPlain(oldOut), "14ew an export made from an older edition of the sealed catalog is sealed or refused, never in the clear: "
      + said(oldOut.r) + ", " + (oldOut.text === made ? "in the clear" : oldOut.text === null ? "no file" : "sealed"));
    const branchPin = ((await ownRow(D9)) || {}).sha || "";
    const branchOut = await exportAs(D9, "Own file.ec", { id: lampsId, sha: branchPin });
    check(/^sha256:[0-9a-f]{64}$/.test(branchPin) && sealedFor(branchOut),
      "14ex an export made from the desk's own file, grown from the catalog it opened from an envelope, is sealed for that"
      + " team: " + said(branchOut.r) + ", " + (branchOut.text === made ? "in the clear" : branchOut.text === null ? "no file" : "sealed"));
    const d9fresh = loadDesk(D9.ud);
    const freshOut = await exportAs(d9fresh, "Own file fresh.ec", { id: lampsId, sha: branchPin });
    d9fresh.close();
    check(notPlain(freshOut), "14ey in a fresh run of the shell that has not opened the catalog, the same export is sealed or"
      + " refused, never in the clear: " + said(freshOut.r) + ", " + (freshOut.text === made ? "in the clear" : freshOut.text === null ? "no file" : "sealed"));
    /* A copy of the desk's own file, as the page's branchCatalog makes it from that file: a chain of two hops. */
    const hexOf = s => crypto.createHash("sha256").update(String(s)).digest("hex").slice(0, 8);
    const copyDoc = Object.assign(JSON.parse(lamps.text), { id: me9.id + "-" + hexOf(lampsId), name: "Lamp Shop, copied",
      grew: { id: lampsId, rev: 3, sha: branchPin, root: "lamp-shop" } });
    const copyStem = "lampcopy-" + hexOf(lampsId);
    const copyW = await D9.ask("etiuda:branch-write", copyStem, JSON.stringify(copyDoc));
    const copyFile = path.join(OWN, "desks", me9.id, copyStem + ".ec");
    const copyEnv = fs.existsSync(copyFile) ? JSON.parse(fs.readFileSync(copyFile, "utf8")) : {};
    const copyInner = copyEnv.kind === "etiuda-sealed" ? D1.api.openSealed(K2, copyEnv) : null;
    const copyOut = await exportAs(D9, "Copy.ec", { id: copyDoc.id, sha: "sha256:" + "1".repeat(64) });
    const copyGone = await D9.ask("etiuda:branch-write", copyStem, "");
    check(said(copyW) === said({ ok: true, rev: 1 }) && copyEnv.team === TEAM && copyEnv.epoch === 2 && !!copyInner
      && JSON.parse(copyInner).id === copyDoc.id && sealedFor(copyOut) && !!copyGone && copyGone.ok === true && !fs.existsSync(copyFile),
      "14ez a copy of the desk's own sealed file, a copy of a copy of the team's sealed catalog, is written sealed for that team,"
      + " not held, and an export made from it is sealed for that team: the write " + said(copyW) + ", the file "
      + (copyEnv.kind || "none") + ", the export " + said(copyOut.r) + ", " + how(copyOut));
    /* The text's own word first. An old edition of the desk's own file, grown from an edition this desk never opened, is judged
       by its own grew.sha, which no seal can be placed for; the newest edition recorded, grown from one it opened, would seal. */
    const pinA1Old = "sha256:" + crypto.createHash("sha256").update(Buffer.from(V2.v2SignedBytes(JSON.parse(A1)))).digest("hex");
    const oldBranch = text(Object.assign(JSON.parse(lamps.text), { name: "Lamp Shop, old", grew: { id: "lamp-shop", rev: 1, sha: pinA1Old } }));
    const newBranch = text(Object.assign(JSON.parse(lamps.text), { name: "Lamp Shop, newer" }));
    const oldBranchOut = await exportAs(D9, "Own old.ec", { id: lampsId, sha: branchPin }, oldBranch);
    const newBranchOut = await exportAs(D9, "Own newer.ec", { id: lampsId, sha: branchPin }, newBranch);
    check(refusedNone(oldBranchOut) && sealedFor(newBranchOut, newBranch),
      "14et an old edition's export is judged by its own grew.sha, not the newest this desk recorded: grown from an edition it"
      + " cannot place, refused, " + said(oldBranchOut.r) + " " + how(oldBranchOut) + "; grown from the one it opened, sealed, "
      + said(newBranchOut.r) + " " + how(newBranchOut));
    /* A copy this desk never recorded, whose text names the team-opened catalog as its parent or as the root it states. */
    const unseen = text(sign(Object.assign(catalog("lamp-unseen", 1, "Unseen Room", "2026-02-07"), { grew: { id: "lamp-shop", rev: 2, sha: lampFrom.sha } }), lead.privateKey, LEAD.keyId));
    const rooted = text(sign(Object.assign(catalog("lamp-rooted", 1, "Rooted Room", "2026-02-08"),
      { grew: { id: "lamp-nowhere", rev: 1, sha: "sha256:" + "4".repeat(64), root: "lamp-shop" } }), lead.privateKey, LEAD.keyId));
    const unseenOut = [await exportAs(D9, "Unseen.ec", { id: "lamp-unseen", sha: "sha256:" + "5".repeat(64) }, unseen),
      await exportAs(D9, "Unseen loose.ec", null, unseen)];
    const rootedOut = await exportAs(D9, "Rooted.ec", { id: "lamp-rooted", sha: "sha256:" + "6".repeat(64) }, rooted);
    check(unseenOut.every(p => sealedFor(p, unseen)) && notPlain(rootedOut, rooted) && rootedOut.text !== rooted,
      "14ev a copy whose chain this desk never recorded, its text naming the team-opened catalog as its parent, is sealed for"
      + " that team, from a named catalog or none: " + unseenOut.map(p => said(p.r) + " " + how(p)).join(", ")
      + "; naming it only as the root it states, sealed or refused: " + said(rootedOut.r) + " " + how(rootedOut));
    /* Two plain hops from the sealed catalog, each read by this desk: the chain's first catalog decides the seal. */
    const pinOfDoc = d => "sha256:" + crypto.createHash("sha256").update(Buffer.from(V2.v2SignedBytes(d))).digest("hex");
    const midDoc = sign(Object.assign(catalog("lamp-mid", 1, "Mid Room", "2026-02-05"), { grew: { id: "lamp-shop", rev: 2, sha: lampFrom.sha } }), lead.privateKey, LEAD.keyId);
    const farDoc = sign(Object.assign(catalog("lamp-far", 1, "Far Room", "2026-02-06"), { grew: { id: "lamp-mid", rev: 1, sha: pinOfDoc(midDoc) } }), lead.privateKey, LEAD.keyId);
    put(OWN, "lamp-mid.ec", text(midDoc));
    put(OWN, "lamp-far.ec", text(farDoc));
    const hopsRead = [await read(D9, "lamp-mid.ec"), await read(D9, "lamp-far.ec"),
      ((await D9.ask("etiuda:catalog-read", "lamp-mid.ec", null, true)) || {}).text, ((await D9.ask("etiuda:catalog-read", "lamp-far.ec", null, true)) || {}).text];
    const farOut = await exportAs(D9, "Far.ec", { id: "lamp-far", sha: pinOfDoc(farDoc) });
    fs.unlinkSync(path.join(OWN, "lamp-mid.ec"));
    fs.unlinkSync(path.join(OWN, "lamp-far.ec"));
    syncFolder(OWN);
    check(hopsRead.every(t => !!t) && sealedFor(farOut),
      "14eu an export made from a catalog two plain hops from the sealed catalog, the chain read by this desk, is sealed for"
      + " that team: read " + hopsRead.map(t => (t ? "yes" : "no")).join(", ") + ", " + said(farOut.r) + ", "
      + (farOut.text === made ? "in the clear" : farOut.text === null ? "no file" : "sealed"));
    /* The page's export takes a new id each time; 14ao's text, read back sealed above, is now a catalog this desk opened. */
    const fresh = text(catalog("lamp-fresh", 1, "Lamp Shop", "2026-02-09"));
    const openedBytes = await exportAs(D9, "Opened bytes.ec", teaFrom);
    check(D9.envelope().teamOpened.indexOf("lamp-export") >= 0 && notPlain(openedBytes),
      "14eq bytes that are themselves a catalog this desk opened from an envelope are sealed or refused, whatever catalog the page"
      + " says it made them from: " + said(openedBytes.r) + " " + how(openedBytes));
    const localOut = [await exportAs(D9, "Tea own.ec", { id: JSON.parse(tea.text).id, sha: "sha256:" + "2".repeat(64) }, fresh),
      await exportAs(D9, "Mine.ec", { id: "made-here", sha: "sha256:" + "3".repeat(64) }, fresh)];
    check(localOut.every(p => said(p.r) === said({ name: p.r.name, ok: true }) && p.text === fresh),
      "14EX THE CONTROL: an export made from the desk's own file of an unsealed catalog, or from a catalog with no team behind"
      + " it, is written as the page sent it: " + localOut.map(p => said(p.r) + " " + (p.text === fresh ? "byte for byte" : "changed")).join(", "));
    const plain = [await exportAs(D9, "Tea.ec", teaFrom, fresh), await exportAs(D9, "Loose.ec", null, fresh), await exportAs(D13, "Outside.ec", lampFrom, fresh)];
    check(plain.every(p => said(p.r) === said({ name: p.r.name, ok: true }) && p.text === fresh),
      "14AO THE CONTROL: an export made from an unsealed catalog, from no catalog, or on a desk that never opened an envelope is"
      + " written as the page sent it: " + plain.map(p => said(p.r) + " " + (p.text === fresh ? "byte for byte" : "changed")).join(", "));
    put(OWN, "etiuda-team.json", JSON.stringify(teamFile({ epoch: 2, roster: [entry(me9, K2, 2)], catalogs: ["tea-room"] })));
    const refused = await exportAs(D9, "Refused.ec", lampFrom);
    put(OWN, "etiuda-team.json", JSON.stringify(teamFile({ epoch: 2, roster: [entry(me9, K2, 2)] })));
    check(said(refused.r) === said({ name: "Refused.ec", ok: false, sealed: true }) && refused.text === null
      && !fs.readdirSync(SAVED).some(n => /^Refused/.test(n)),
      "14ap where the desk cannot seal for the team, here the folder's team file no longer listing the catalog, the export is"
      + " refused and nothing is written: " + said(refused.r) + ", a file " + (refused.text === null ? "no" : "yes"));
    /* THE PLAIN ARM (Studio's Desks screen, "A desk's export"): the team file the desk trusts says exportsSealed false. */
    const plainArm = await exportAs(D9, "Let out.ec", lampFrom);
    check(said(plainArm.r) === said({ name: "Let out.ec", ok: true }) && plainArm.text === made,
      "14ar where the team's file at the folder, whole under the pinned lead and listing the catalog, says exportsSealed false,"
      + " an export made from that team's sealed catalog is written as the page sent it: " + said(plainArm.r) + ", "
      + (plainArm.text === made ? "byte for byte" : "changed"));
    const bent = JSON.parse(JSON.stringify(teamFile({ epoch: 2, roster: [entry(me9, K2, 2)], exportsSealed: true })));
    bent.exportsSealed = false;
    put(OWN, "etiuda-team.json", JSON.stringify(teamFile({ epoch: 2, roster: [entry(me9, K2, 2)], exportsSealed: true })));
    put(OWN, "etiuda-team.json", JSON.stringify(bent));
    const bentOut = await exportAs(D9, "Bent.ec", lampFrom);
    put(OWN, "etiuda-team.json", JSON.stringify(teamFile({ epoch: 3, roster: [], exportsSealed: false })));
    const leftOut = await exportAs(D9, "Left.ec", lampFrom);
    put(OWN, "etiuda-team.json", JSON.stringify(teamFile({ epoch: 3, roster: [entry(me9, K3, 3)] })));
    /* The bent file never reaches the mirror, so the export follows the last genuine file, which says sealed. */
    const bentSealed = !!bentOut.text && bentOut.text !== made && (() => { try { return JSON.parse(bentOut.text).kind === "etiuda-sealed"; } catch { return false; } })();
    check(((said(bentOut.r) === said({ name: "Bent.ec", ok: false, sealed: true }) && bentOut.text === null)
        || (said(bentOut.r) === said({ name: "Bent.ec", ok: true, sealed: true }) && bentSealed))
      && said(leftOut.r) === said({ name: "Left.ec", ok: false, sealed: true }) && leftOut.text === null
      && !fs.readdirSync(SAVED).some(n => /^Left/.test(n)),
      "14aR THE CONTROL: exportsSealed false in a team file changed after signing, or from a team that has left this desk off"
      + " its roster at a newer epoch, lets nothing out: " + said(bentOut.r) + ", " + said(leftOut.r));
    /* The page's half: host.js hands the host the catalog the export was made from, and the host's sealed answer back. */
    const H = await import(MOD("host.js"));
    const realWrite = D1.invoke["etiuda:write-catalog-save"], got = [];
    D1.invoke["etiuda:write-catalog-save"] = (e, t, from) => { got.push(from); return { name: "Page.ec", ok: true, sealed: from !== null, back: t }; };
    const viaPage = [await H.eSaveCatalogFile("Export", "Page.ec", "Catalogs", () => made, { id: "lamp-shop", sha: lampFrom.sha, extra: 1 }),
      await H.eSaveCatalogFile("Export", "Page.ec", "Catalogs", () => made)];
    D1.invoke["etiuda:write-catalog-save"] = realWrite;
    check(said(got) === said([{ id: "lamp-shop", sha: lampFrom.sha }, null])
      && said(viaPage) === said([{ name: "Page.ec", ok: true, sealed: true, back: made }, { name: "Page.ec", ok: true, sealed: false, back: made }]),
      "14aq the page's save hands the host the catalog an export was made from, as {id, sha} and nothing else, or null, and"
      + " reads back whether the host sealed it: " + said(got) + ", " + said(viaPage));

    /* The same inner text, sealed for a second team, read in this run. The pin's team is the shell's own map. */
    {
      const QUAY = folder("quay"), BERTH = folder("berth");
      const Q = newDesk("quaydesk", QUAY, null, null, TEAM);
      const meQ = await Q.ask("etiuda:branch-identity", true);
      fs.writeFileSync(path.join(QUAY, "etiuda-ring.json"), JSON.stringify(ring), "utf8");
      fs.writeFileSync(path.join(BERTH, "etiuda-ring.json"), JSON.stringify(ring), "utf8");
      const TB = "t-" + crypto.randomBytes(8).toString("hex"), KB = crypto.randomBytes(32);
      put(QUAY, "etiuda-team.json", JSON.stringify(teamFile({ epoch: 1, roster: [entry(meQ, K1, 1)], exportsSealed: true })));
      put(QUAY, "lamps.ec", seal(K1, 1, A2));
      const openedQ = await read(Q, "lamps.ec");
      const pinQ = (await row(Q, "lamps.ec") || {}).sha || "";
      const SAVEQ = folder("quay-save");
      const prevSave = process.env.ETIUDA_TEST_SAVE_AS;
      process.env.ETIUDA_TEST_SAVE_AS = SAVEQ;
      const body = "Good day, Quay board.";
      const madeQ = text(catalog("lamp-export", 4, "Quay board", "2026-10-04"));
      const exportQ = async (name, from) => {
        await Q.ask("etiuda:choose-catalog-save", "Export", name, "Catalogs");
        const r = await Q.ask("etiuda:write-catalog-save", madeQ, from);
        const at = path.join(SAVEQ, name);
        return { r: r, text: fs.existsSync(at) ? fs.readFileSync(at, "utf8") : null };
      };
      const fromQ = { id: "lamp-shop", sha: pinQ };
      const beforeQ = await exportQ("Before.ec", fromQ);
      let beforeEnv = {};
      try { beforeEnv = JSON.parse(beforeQ.text) || {}; } catch { beforeEnv = {}; }
      const beforeOpen = beforeEnv.kind === "etiuda-sealed" ? D1.api.openSealed(K1, beforeEnv) : null;
      check(openedQ === A2.trim() && Q.api.teamOf(pinQ) === TEAM && beforeEnv.team === TEAM && beforeEnv.epoch === 1
        && beforeOpen === madeQ && (beforeQ.text || "").indexOf(body) < 0,
        "14as THE CONTROL: before a second team's envelope, the export is sealed for the first team and the pin's team is"
        + " that team: " + said(beforeQ.r) + ", team " + beforeEnv.team + ", pin " + Q.api.teamOf(pinQ));
      put(BERTH, "etiuda-team.json", JSON.stringify(teamFile({ team: TB, epoch: 1, roster: [entry(meQ, KB, 1, TB)], exportsSealed: true })));
      put(BERTH, "lamps.ec", seal(KB, 1, A2, TB));
      const pointQ = dir => {
        const e = Q.envelope();
        e.keys = Object.assign({}, e.keys, { eCatalogFolder: dir });
        fs.writeFileSync(path.join(Q.ud, "desk.json"), JSON.stringify(e), "utf8");
        Q.ipc("etiuda:desk");
      };
      pointQ(BERTH);
      const readB = await read(Q, "lamps.ec");
      const pinAfter = Q.api.teamOf(pinQ);
      pointQ(QUAY);
      const afterQ = await exportQ("After.ec", fromQ);
      let afterEnv = {};
      try { afterEnv = JSON.parse(afterQ.text) || {}; } catch { afterEnv = {}; }
      const afterOpen = afterEnv.kind === "etiuda-sealed" ? D1.api.openSealed(K1, afterEnv) : null;
      const byB = afterEnv.kind === "etiuda-sealed" ? D1.api.openSealed(KB, afterEnv) : null;
      check(readB === A2.trim() && pinAfter === TEAM && afterEnv.team === TEAM && afterOpen === madeQ && byB === null,
        "14at after a second team's envelope of the same inner text, the pin's team stays the first team and the export"
        + " is still sealed for it: pin " + JSON.stringify(pinAfter) + ", " + said(afterQ.r) + ", team " + afterEnv.team
        + ", the second team's key opens it " + (byB ? "yes" : "no"));
      check(!!afterQ.text && afterQ.text !== madeQ && afterQ.text.indexOf(body) < 0 && afterEnv.kind === "etiuda-sealed",
        "14au an export after that second envelope is not the catalog in the clear: the body "
        + (afterQ.text && afterQ.text.indexOf(body) >= 0 ? "is in the file" : "is not in the file"));
      put(QUAY, "etiuda-team.json", JSON.stringify(teamFile({ epoch: 1, roster: [entry(meQ, K1, 1)], catalogs: ["tea-room"], exportsSealed: true })));
      const refusedQ = await exportQ("Uncovered.ec", fromQ);
      const refusedSaid = Q.said.some(s => s.indexOf("cannot seal") >= 0);
      put(QUAY, "etiuda-team.json", JSON.stringify(teamFile({ epoch: 1, roster: [entry(meQ, K1, 1)], exportsSealed: true })));
      const stillQ = await exportQ("Still.ec", fromQ);
      let stillEnv = {};
      try { stillEnv = JSON.parse(stillQ.text) || {}; } catch { stillEnv = {}; }
      process.env.ETIUDA_TEST_SAVE_AS = prevSave;
      check(said(refusedQ.r) === said({ name: "Uncovered.ec", ok: false, sealed: true }) && refusedQ.text === null && refusedSaid
        && stillEnv.kind === "etiuda-sealed" && stillEnv.team === TEAM,
        "14av a catalog the team file does not list is refused, and the catalog the first team covers still exports sealed:"
        + " " + said(refusedQ.r) + ", then " + said(stillQ.r) + ", team " + stillEnv.team);
    }
  }

  /* ---- the folder's team file no longer lists the catalog: no team covers it where the file is written ---------- */
  put(OWN, "etiuda-team.json", JSON.stringify(teamFile({ epoch: 3, roster: [entry(me9, K3, 3)], catalogs: ["tea-room"] })));
  const d824 = loadDesk(D9.ud);
  const unsure = await d824.ask("etiuda:branch-write", lamps.stem,
    JSON.stringify(Object.assign(JSON.parse(lamps.text), { name: "Lamp Shop, edited twice" })));
  d824.close();
  check(D9.envelope().teamOpened.indexOf("lamp-shop") >= 0 && said(unsure) === said({ ok: false, held: true })
    && !fs.existsSync(lamps.file) && holding("Good day, Lamp Shop.") === 0 && holding("edited twice") === 0,
    "14ad where the team file at the folder written to does not list the catalog, the desk holds its file and writes nothing"
    + " in the clear, and its copy is gone since 14ap's team file stopped listing the catalog: " + said(unsure) + ", the share's file "
    + (fs.existsSync(lamps.file) ? "still there, epoch " + landed().epoch : "gone"));
  put(OWN, "etiuda-team.json", JSON.stringify(teamFile({ epoch: 3, roster: [entry(me9, K3, 3)] })));

  /* ---- the lead hands the team to a new key: a statement signed by the pinned key, in the team file ---------------
     The statement's bytes are made here from the engine's own v2SignedBytes behind the handover prefix, not by the shell. */
  {
    const TR = "t-" + crypto.randomBytes(8).toString("hex");
    const ROT = folder("rotate"), R = newDesk("rotate", ROT, null, null, TR), meR = await R.ask("etiuda:branch-identity", true);
    const KR = [0, 1, 2, 3, 4, 5].map(() => crypto.randomBytes(32));
    const keys = [lead, 2, 3, 4, 5].map(k => (k === lead ? lead : crypto.generateKeyPairSync("ed25519")));
    const L = keys.map((k, i) => ({ keyId: "lead-" + i, public: pubHex(k.publicKey) }));
    L[0] = LEAD;
    const handover = (from, i, to, o) => {
      const s = { format: 1, kind: "etiuda-team-handover", team: (o && o.team) || TR, from: L[from], to: L[to], sig: { alg: "Ed25519", keyId: L[from].keyId } };
      s.sig.value = crypto.sign(null, Buffer.concat([Buffer.from("etiuda-team-handover\n", "utf8"), Buffer.from(V2.v2SignedBytes(s))]),
        keys[i].privateKey).toString("hex");
      return s;
    };
    const ledBy = (i, epoch, ho) => JSON.stringify(teamFile({ team: TR, catalogs: ["lamp-shop"], keyId: L[i].keyId, public: L[i].public,
      signer: keys[i].privateKey, epoch: epoch, roster: [entry(meR, KR[epoch], epoch, TR)], handover: ho }));
    const pinOf = D => JSON.stringify((D.envelope().teamPins || {})[TR] || null);
    const opens = async epoch => { put(ROT, "lamps.ec", seal(KR[epoch], epoch, A2At(epoch), TR)); return (await read(R, "lamps.ec")) === A2At(epoch).trim(); };
    put(ROT, "etiuda-team.json", ledBy(0, 1));
    const first = await opens(1) && pinOf(R) === JSON.stringify(LEAD);

    put(ROT, "etiuda-team.json", ledBy(1, 2, [handover(0, 0, 1)]));
    const moved = await opens(2), pin1 = pinOf(R), fresh1 = pinOf(loadDesk(R.ud));
    check(first && moved && pin1 === JSON.stringify(L[1]) && fresh1 === pin1 && epochs(R, TR) === "1,2"
      && R.said.some(l => l.indexOf("hands team " + TR) >= 0),
      "14ak a team file under a new key, carrying a handover the pinned lead's key signed naming that key, moves the pin to it:"
      + " the new epoch's envelope opens " + (moved ? "yes" : "no") + ", the pin is the new key " + (pin1 === JSON.stringify(L[1]) ? "yes" : "no")
      + " and stays so in a fresh run, epochs kept " + epochs(R, TR));

    put(ROT, "etiuda-team.json", ledBy(0, 3));
    check(!(await opens(3)) && pinOf(R) === JSON.stringify(L[1]) && epochs(R, TR) === "1,2",
      "14al after the handover, a file under the old lead's key is refused like any other key: epoch 3 kept "
      + (epochs(R, TR).indexOf("3") >= 0 ? "yes" : "no") + ", the pin still the new key");

    const tampered = handover(1, 1, 2);
    tampered.to = L[3];
    const refused = [
      ["no handover", ledBy(2, 3)],
      ["signed by the new key itself", ledBy(2, 3, [handover(1, 2, 2)])],
      ["another team's handover", ledBy(2, 3, [handover(1, 1, 2, { team: TEAM })])],
      ["a handover to a key other than the file's lead", ledBy(2, 3, [handover(1, 1, 3)])],
      ["a handover changed after signing", ledBy(3, 3, [tampered])],
      ["a handover from a key this desk never pinned", ledBy(2, 3, [handover(0, 0, 2)])],
      /* The genuine handover to key 2, under a lead that keeps key 2's label over key 3's public half and signs with
         key 3: refused only where the chain's end is compared by its public half as well as its label. */
      ["a lead with the handed-to key's label over another key", JSON.stringify(teamFile({ team: TR, catalogs: ["lamp-shop"],
        keyId: L[2].keyId, public: L[3].public, signer: keys[3].privateKey, epoch: 3, roster: [entry(meR, KR[3], 3, TR)],
        handover: [handover(1, 1, 2)] }))],
    ];
    const kept = [];
    for (const [why, file] of refused) {
      put(ROT, "etiuda-team.json", file);
      kept.push(why + ": " + ((await opens(3)) || pinOf(R) !== JSON.stringify(L[1]) || epochs(R, TR) !== "1,2" ? "taken" : "refused"));
    }
    check(kept.every(s => /refused$/.test(s)),
      "14am a team file under another key whose handover is missing, self-signed, another team's, to another key, altered,"
      + " from a key the desk does not trust, or to a lead wearing the new key's label over another key moves nothing and keeps nothing: " + kept.join("; "));

    put(ROT, "etiuda-team.json", ledBy(4, 4, [handover(2, 2, 3), handover(3, 3, 4), handover(1, 1, 2)]));
    const chained = await opens(4);
    check(chained && pinOf(R) === JSON.stringify(L[4]) && epochs(R, TR) === "1,2,4",
      "14an a desk that missed a handover follows the chain from the key it pinned, in any order in the file, to the file's"
      + " lead: opens " + (chained ? "yes" : "no") + ", the pin the last key " + (pinOf(R) === JSON.stringify(L[4]) ? "yes" : "no")
      + ", epochs kept " + epochs(R, TR));
  }

  /* ---- a lead key in two hands: a desk never follows a stolen key into a fork, and says when it sees one ------------
     A genuine handover from a key that had already handed the team on, or two genuine successors of the pinned key in one
     look, proves that key is in someone else's hands. The legs run whole on the product, and the one plant (14ce) on a copy of
     src/modules/team-join.js with its guarding line removed; the product file is never written. */
  {
    const FORK_LATER = "Updates for this team are paused because its signature cannot be trusted. Notify the team leader.";
    const FORK_TWO = "Updates for this team are paused. Notify the team leader.";
    let forkN = 0;
    /* A folder team led by key 0, a desk admitted to it under that key, and keys 1 to 3. */
    async function forkWorld(plant) {
      const n = "fork-" + (++forkN);
      /* The team and its first lead are made first: a desk on a relay team pins its lead from the start, by its invitation. */
      const T = "t-" + crypto.randomBytes(8).toString("hex"), KT = [0, 1, 2, 3, 4].map(() => crypto.randomBytes(32));
      const keys = [0, 1, 2, 3].map(() => crypto.generateKeyPairSync("ed25519")), stranger = crypto.generateKeyPairSync("ed25519");
      const L = keys.map((k, i) => ({ keyId: n + "-lead-" + i, public: pubHex(k.publicKey) }));
      const FD = folder(n), D = newDesk(n, FD, null, plant, T, L[0]), me = await D.ask("etiuda:branch-identity", true);
      const step = (from, to, signer) => {
        const s = { format: 1, kind: "etiuda-team-handover", team: T, from: L[from], to: L[to], sig: { alg: "Ed25519", keyId: L[from].keyId } };
        s.sig.value = crypto.sign(null, Buffer.concat([Buffer.from("etiuda-team-handover\n", "utf8"), Buffer.from(V2.v2SignedBytes(s))]),
          (signer || keys[from]).privateKey).toString("hex");
        return s;
      };
      const w = { n, FD, D, me, T, KT, L, plant,
        step: (from, to) => step(from, to),
        forged: (from, to) => step(from, to, stranger),
        led: (i, epoch, ho) => JSON.stringify(teamFile({ team: T, catalogs: ["lamp-shop"], keyId: L[i].keyId, public: L[i].public,
          signer: keys[i].privateKey, epoch: epoch, roster: [entry(me, KT[epoch], epoch, T)], handover: ho })) };
      w.pin = () => (((w.D.envelope().teamPins || {})[T]) || {}).public;
      w.opens = async epoch => { put(FD, "lamps.ec", seal(KT[epoch], epoch, A2At(epoch), T)); return (await read(w.D, "lamps.ec")) === A2At(epoch).trim(); };
      w.row = async () => ((((await w.D.ask("etiuda:team-join", "leads")) || {}).leads) || []).find(l => l.team === T) || null;
      w.said = s => w.D.said.filter(l => l.indexOf(s) >= 0).length;
      put(FD, "etiuda-team.json", w.led(0, 1));
      w.admitted = await w.opens(1) && w.pin() === L[0].public;
      return w;
    }
    /* A forged second successor: key 0's step to key 2 signed by a stranger, after the handover and beside it. */
    const fa = await forkWorld(null);
    put(fa.FD, "etiuda-team.json", fa.led(1, 2, [fa.step(0, 1)]));
    const faFollowed = await fa.opens(2);
    put(fa.FD, "etiuda-team.json", fa.led(2, 3, [fa.forged(0, 2)]));
    const faOpens = await fa.opens(3), faRow = await fa.row();
    /* 14bo, moved. It also said: and beside the genuine file in one sync (a conflict sibling) the desk follows key 1 and says nothing. No sibling is a
       team file now, so that half is gone with the siblings; the half after the handover stays. */
    check(faFollowed && !faOpens && fa.pin() === fa.L[1].public && fa.said(FORK_LATER) + fa.said(FORK_TWO) === 0 && !!faRow && !faRow.fork,
      "14bo a second successor whose step key 0 did not sign shows no fork: after the handover its file is refused as before and"
      + " nothing is said (epoch 3 opens " + faOpens + ", row fork " + !!(faRow && faRow.fork) + ")");

    /* The page's fork notice, over a stand-in host that answers every ask with the team's row as the shell gives it: the fork with its own key,
       `seen` once "fork-seen" arrives for that team. A relay team's row has its fork from the relay channel; the shell's half (the fork reaching
       the row, and the agent's dismissal marked seen and kept) is tests/relay-channel.mjs 939h2's. These checks (14by, 14cd, 14ce) were
       driven by a folder team's fork through the shell; the page's half is what they hold now. A DOM as much as a lasting notice touches,
       as tests/relay-channel.mjs 978 draws it. */
    async function forkPageScene(TJ) {
      const nodes = new Map();
      const mk = tag => ({ tag, id: "", className: "", textContent: "", type: "", children: [], attrs: {}, style: {}, parent: null, onclick: null,
        classList: { add() {}, remove() {}, contains: () => false, toggle() {} },
        setAttribute(k, v) { this.attrs[k] = String(v); },
        appendChild(c) { c.parent = this; this.children.push(c); if (c.id) nodes.set(c.id, c); return c; },
        remove() { if (this.parent) this.parent.children = this.parent.children.filter(x => x !== this); if (this.id && nodes.get(this.id) === this) nodes.delete(this.id); this.parent = null; },
        get firstChild() { return this.children[0] || null; },
        /* What the revision's bubble asks of an element besides: markup kept as text, and its one button by index. */
        get isConnected() { return !!this.parent; }, acts: {}, html: "",
        set innerHTML(v) { this.html = String(v); }, get innerHTML() { return this.html; },
        querySelector(sel) { const m = /data-rv-act="(\d+)"/.exec(sel); return m ? (this.acts[m[1]] = this.acts[m[1]] || { onclick: null, focus() {} }) : null; },
        querySelectorAll: () => [], getAttribute(k) { return k in this.attrs ? this.attrs[k] : null; }, addEventListener() {}, contains: () => false });
      /* The bubble's title and line, its buttons left out. */
      const said = e => e.html.replace(/<div class="tour-actions">.*$/, "").replace(/<[^>]+>/g, "").replace(/&#39;/g, "'").replace(/&amp;/g, "&");
      const pause = ms => new Promise(r => setTimeout(r, ms));
      const was = { document: globalThis.document, host: window.E_HOST, add: globalThis.addEventListener, remove: globalThis.removeEventListener };
      const LATER_EN = "Updates are pausedThe team's signature cannot be trusted. Notify the team leader.";
      const TWO_PL = "Aktualizacje są wstrzymaneNależy powiadomić lidera zespołu.";
      const T = "t-" + crypto.randomBytes(4).toString("hex");
      const keyN = n => crypto.createHash("sha256").update("fork " + n).digest("hex");
      const asked = [];
      let fork = { kind: "later", key: keyN(1), seen: false }, took = null;
      const view = () => ({ leads: [Object.assign({ team: T, print: "0123456789abcdef", admitted: true, seen: true, lead: "Ada Quay", folder: "", relay: "relay.test" },
        fork ? { fork: Object.assign({}, fork) } : {})] });
      const out = { LATER_EN, TWO_PL, asked, firstShown: "", seenFirst: null, downAfter: null, stays: null, secondShown: "", secondKind: "", pl: "", keysDiffer: keyN(1) !== keyN(3) };
      try {
        globalThis.document = { body: mk("body"), documentElement: mk("html"), createElement: mk,
          createTextNode: s => ({ textContent: String(s), children: [] }), getElementById: id => nodes.get(id) || null,
          querySelector: () => null, querySelectorAll: () => [], addEventListener() {}, removeEventListener() {} };
        globalThis.addEventListener = () => {};
        globalThis.removeEventListener = () => {};
        window.E_HOST = { teamJoin: (...a) => { asked.push(a.slice(0, 2)); if (a[0] === "fork-seen" && a[1] === T && fork) fork.seen = true; return Promise.resolve(view()); },
          onTeamJoin: fn => { took = fn; } };
        const HK = await import(MOD("hooks.js"));
        HK.hooks.render = () => {};
        const ST = await import(MOD("storage.js")), page = TJ || await import(MOD("team-join.js"));
        /* The one bubble at the catalog's name, at a gap, with nothing moving. */
        const REV = await import(MOD("revision.js"));
        REV.wireRevision({ atGap: () => true });
        const notice = () => { const n = nodes.get("eRevNews"); return n ? said(n) : ""; };
        ST.lsSet("eMotionOff", "1");
        ST.lsSet("eUiLang", "en");
        page.wireTeamJoin();
        await pause(30);
        out.firstShown = notice() === LATER_EN ? "shown" : notice();
        const open = nodes.get("eRevNews");
        if (open && open.acts[0] && open.acts[0].onclick) open.acts[0].onclick();
        await pause(30);
        out.seenFirst = fork.seen;
        out.downAfter = !nodes.get("eRevNews");
        took(view());
        await pause(30);
        out.stays = !nodes.get("eRevNews");
        fork = { kind: "later", key: keyN(3), seen: false };
        took(view());
        await pause(30);
        out.secondShown = notice();
        out.secondKind = fork.kind;
        fork = { kind: "two", key: keyN(2), seen: false };
        ST.lsSet("eUiLang", "pl");
        took(view());
        await pause(30);
        out.pl = notice();
        ST.lsSet("eUiLang", "en");
      } finally {
        globalThis.document = was.document;
        window.E_HOST = was.host;
        globalThis.addEventListener = was.add;
        globalThis.removeEventListener = was.remove;
      }
      return out;
    }
    {
      const d = await forkPageScene(null);
      /* MOVED, P4 (the row's fork was raised through the shell by a folder's own reading of a team file, which no folder has): the page's half stays, over a stand-in host.
         Said before: "the page shows the fork on the team's lasting notice in the copywriter's words, here one after the other in English and two at once in
         Polish, and a dismissal reaches the shell", through a folder team's shell. */
      check(d.firstShown === "shown" && d.pl === d.TWO_PL && d.asked.some(a => a[0] === "fork-seen" && a[1] !== undefined) && d.seenFirst === true,
        "14by the page shows the fork in the bubble at the catalog's name, one fork in English and another in Polish, and closing it reaches the shell"
        + " as fork-seen for the team: English " + JSON.stringify(d.firstShown) + ", Polish " + JSON.stringify(d.pl) + ", asked fork-seen "
        + d.asked.filter(a => a[0] === "fork-seen").length + ", seen " + d.seenFirst);
      /* MOVED likewise. Said before: "a dismissed fork stays dismissed, and a second fork with a different key is said", with the second file landing after a restart. */
      check(d.firstShown === "shown" && d.seenFirst === true && d.downAfter === true && d.stays === true && d.keysDiffer && d.secondShown === d.LATER_EN,
        "14cd a dismissed fork stays dismissed on the page, and a second fork of the same kind with a different key is said: first " + d.firstShown
        + ", seen " + d.seenFirst + ", down " + d.downAfter + ", down at the next view " + d.stays + ", second kind " + d.secondKind
        + ", second " + JSON.stringify(d.secondShown));
    }


    /* The page, for a desk left behind (the test architect's E1 on the lead box): the team's row as the shell gives it
       (tests/relay-channel.mjs 939l drives the shell's half), shown in English, taken down by a view without it, shown again
       in Polish, and dismissed: "stranded-seen" with the team goes to the shell and the notice stays down. The host is a
       stand-in that answers every ask with that view, the row turning seen once "stranded-seen" arrives. */
    {
      const nodes = new Map();
      const mk = tag => ({ tag, id: "", className: "", textContent: "", type: "", children: [], attrs: {}, style: {}, parent: null, onclick: null,
        classList: { add() {}, remove() {}, contains: () => false, toggle() {} },
        setAttribute(k, v) { this.attrs[k] = String(v); },
        appendChild(c) { c.parent = this; this.children.push(c); if (c.id) nodes.set(c.id, c); return c; },
        remove() { if (this.parent) this.parent.children = this.parent.children.filter(x => x !== this); if (this.id && nodes.get(this.id) === this) nodes.delete(this.id); this.parent = null; },
        get firstChild() { return this.children[0] || null; } });
      const textOf = e => (e.textContent || "") + (e.children || []).map(textOf).join("");
      const pause = ms => new Promise(r => setTimeout(r, ms));
      const was = { document: globalThis.document, host: window.E_HOST, add: globalThis.addEventListener, remove: globalThis.removeEventListener };
      const T = "t-" + crypto.randomBytes(4).toString("hex");
      const asked = [];
      let state = "left", took = null;
      const view = () => ({ leads: [Object.assign({ team: T, print: "0123456789abcdef", admitted: true, seen: true, lead: "Ada Quay", folder: "", relay: "relay.test" },
        state === "gone" ? {} : { stranded: { seen: state === "seen" } })] });
      const shown = { en: "", gone: null, pl: "", hidden: null, stays: null };
      try {
        globalThis.document = { body: mk("body"), documentElement: mk("html"), createElement: mk,
          createTextNode: s => ({ textContent: String(s), children: [] }), getElementById: id => nodes.get(id) || null,
          querySelector: () => null, querySelectorAll: () => [], addEventListener() {}, removeEventListener() {} };
        globalThis.addEventListener = () => {};
        globalThis.removeEventListener = () => {};
        window.E_HOST = { teamJoin: (...a) => { asked.push(a.slice(0, 2)); if (a[0] === "stranded-seen" && a[1] === T) state = "seen"; return Promise.resolve(view()); },
          onTeamJoin: fn => { took = fn; } };
        const HK = await import(MOD("hooks.js"));
        HK.hooks.render = () => {};
        const ST = await import(MOD("storage.js")), TJ = await import(MOD("team-join.js"));
        const notice = () => { const n = nodes.get("eTeamStranded"); return n && n.children[0] ? textOf(n.children[0]) : ""; };
        ST.lsSet("eUiLang", "en");
        let signIns = 0;
        TJ.wireTeamJoin({ holds: () => false, whenOpen: fn => fn(), again: () => { signIns++; } });
        await pause(30);
        shown.en = notice();
        state = "gone";
        took(view());
        shown.gone = !nodes.get("eTeamStranded");
        state = "left";
        ST.lsSet("eUiLang", "pl");
        took(view());
        shown.pl = notice();
        /* Its first button is the account's sign-in again; the notice stands at the next view while the desk is still left behind. */
        const first = (function find(e) { if (e.tag === "button") return e; for (const c of e.children || []) { const b = find(c); if (b) return b; } return null; })(nodes.get("eTeamStranded"));
        shown.again = first ? textOf(first) : "";
        if (first) first.onclick();
        shown.signIns = signIns;
        took(view());
        ST.lsSet("eUiLang", "en");
        const buttons = [];
        (function walk(e) { if (e.tag === "button") buttons.push(e); for (const c of e.children || []) walk(c); })(nodes.get("eTeamStranded") || { children: [] });
        if (buttons.length) buttons[buttons.length - 1].onclick();
        await pause(30);
        shown.hidden = !nodes.get("eTeamStranded");
        took(view());
        shown.stays = !nodes.get("eTeamStranded");
      } finally {
        globalThis.document = was.document;
        window.E_HOST = was.host;
        globalThis.addEventListener = was.add;
        globalThis.removeEventListener = was.remove;
      }
      const STRANDED_EN = "The team's keys were replaced while this computer was away, so it can no longer open the team's catalog. Sign in again in the browser to get the new ones. The team leader needs to do nothing. Until then it shows the last revision it received.";
      const STRANDED_PL = "Klucze zespołu zostały wymienione, gdy ten komputer był nieobecny, więc nie może on już otworzyć katalogu zespołu. Aby otrzymać nowe, należy zalogować się ponownie w przeglądarce. Lider zespołu nie musi nic robić. Do tego czasu pokazuje ostatnią otrzymaną wersję.";
      const seenAsks = asked.filter(a => a[0] === "stranded-seen");
      check(shown.en === STRANDED_EN && shown.gone === true && shown.pl === STRANDED_PL && seenAsks.length === 1 && seenAsks[0][1] === T
        && shown.again === "Zaloguj się ponownie" && shown.signIns === 1 && state === "seen" && shown.hidden === true && shown.stays === true,
        "14bz the page shows a desk left behind on the team's lasting notice in the copywriter's words, in English and in Polish, its button opens the account's sign-in, a view"
        + " without it takes it down, and its dismissal sends stranded-seen for the team and keeps it down: English " + JSON.stringify(shown.en)
        + ", without it " + (shown.gone ? "down" : "still up") + ", Polish " + JSON.stringify(shown.pl) + ", asked stranded-seen "
        + seenAsks.length + (seenAsks[0] ? " for " + (seenAsks[0][1] === T ? "the team" : JSON.stringify(seenAsks[0][1])) : "")
        + ", dismissed " + (shown.hidden ? "down" : "still up") + ", after the next view " + (shown.stays ? "down" : "up again"));
    }

    /* The page, for a team whose file is in a newer form than this version reads: the row as the shell gives it
       (tests/relay-blob.mjs 13b drives the reader), shown once with the update button where a release is offered. */
    {
      const nodes = new Map();
      const mk = tag => ({ tag, id: "", className: "", textContent: "", type: "", children: [], attrs: {}, style: {}, parent: null, onclick: null,
        classList: { add() {}, remove() {}, contains: () => false, toggle() {} },
        setAttribute(k, v) { this.attrs[k] = String(v); },
        appendChild(c) { c.parent = this; this.children.push(c); if (c.id) nodes.set(c.id, c); return c; },
        remove() { if (this.parent) this.parent.children = this.parent.children.filter(x => x !== this); if (this.id && nodes.get(this.id) === this) nodes.delete(this.id); this.parent = null; },
        get firstChild() { return this.children[0] || null; } });
      const textOf = e => (e.textContent || "") + (e.children || []).map(textOf).join("");
      const buttonsOf = (e, out = []) => { if (!e) return out; if (e.tag === "button") out.push(e); for (const c of e.children || []) buttonsOf(c, out); return out; };
      const pause = ms => new Promise(r => setTimeout(r, ms));
      const was = { document: globalThis.document, host: window.E_HOST, add: globalThis.addEventListener, remove: globalThis.removeEventListener };
      const T = "t-" + crypto.randomBytes(4).toString("hex");
      const asked = [];
      let state = "newer", took = null, offered = null, opened = 0;
      const view = () => ({ leads: [Object.assign({ team: T, print: "0123456789abcdef", admitted: true, seen: true, lead: "Ada Quay", folder: "", relay: "relay.test" },
        state === "gone" ? {} : { newer: { seen: state === "seen" } })] });
      const got = {};
      try {
        const body = mk("body");
        globalThis.document = { body, documentElement: mk("html"), createElement: mk,
          createTextNode: s => ({ textContent: String(s), children: [] }), getElementById: id => nodes.get(id) || null,
          querySelector: () => null, querySelectorAll: () => [], addEventListener() {}, removeEventListener() {} };
        globalThis.addEventListener = () => {};
        globalThis.removeEventListener = () => {};
        window.E_HOST = { teamJoin: (...a) => { asked.push(a.slice(0, 2)); if (a[0] === "newer-seen" && a[1] === T) state = "seen"; return Promise.resolve(view()); },
          onTeamJoin: fn => { took = fn; }, updateState: () => ({ offer: "", look: "" }), onUpdate: fn => { offered = fn; }, openUpdatePage: () => { opened++; } };
        const HK = await import(MOD("hooks.js"));
        HK.hooks.render = () => {};
        const ST = await import(MOD("storage.js")), TJ = await import(MOD("team-join.js")), UO = await import(MOD("update-offer.js"));
        const all = () => body.children.filter(c => c.id === "eTeamNewer");
        const notice = () => (all()[0] ? textOf(all()[0].children[0]) : "");
        const labels = () => buttonsOf(all()[0]).map(textOf);
        ST.lsSet("eUiLang", "en");
        UO.wireUpdateOffer();
        TJ.wireTeamJoin({ holds: () => false, whenOpen: fn => fn(), again: () => {} });
        await pause(30);
        got.en = notice();
        got.bare = labels().join("|");
        took(view());
        got.once = all().length;
        /* The version note is read after the notice is up: the button comes with its address. */
        if (offered) offered({ offer: "9.9.9", look: "read" });
        got.offered = all().length + ":" + labels().join("|");
        state = "gone";
        took(view());
        got.gone = all().length;
        state = "newer";
        ST.lsSet("eUiLang", "pl");
        took(view());
        got.pl = notice();
        const see = buttonsOf(all()[0])[0];
        got.open = see ? see.attrs["data-e-open"] : "";
        if (see) see.onclick();
        await pause(30);
        took(view());
        state = "newer";
        took(view());
        got.after = all().length;
      } finally {
        globalThis.document = was.document;
        window.E_HOST = was.host;
        globalThis.addEventListener = was.add;
        globalThis.removeEventListener = was.remove;
      }
      const EN = "This team's changes need a newer version of Etiuda Desk. They will arrive after the update.";
      const PL = "Zmiany w tym zespole wymagają nowszej wersji Etiudy Desk. Dotrą po aktualizacji.";
      const seen = asked.filter(a => a[0] === "newer-seen");
      check(got.en === EN && got.pl === PL && got.bare === "Close" && got.once === 1 && got.offered === "1:See what's new|Close" && got.gone === 0
        && got.open === "update" && opened === 1 && seen.length === 1 && seen[0][1] === T && got.after === 0,
        "14ca a team whose changes need a newer version is told once, in English and in Polish, without a button until a release is offered,"
        + " then with the one that opens its page, and not again once it was pressed: " + JSON.stringify(got) + ", opened " + opened
        + ", newer-seen " + seen.length);
    }

    /* A newer team file that also hands the team to a new leader (shell/relay/channel.cjs, over the shell's copy). */
    {
      const C = nodeRequire(path.join(APP, "shell", "relay", "channel.cjs")), B = nodeRequire(path.join(APP, "shell", "relay", "blob.cjs"));
      const keys = keyId => {
        const p = crypto.generateKeyPairSync("ed25519");
        return { keyId, public: p.publicKey.export({ type: "spki", format: "der" }).subarray(12).toString("hex"), privateKey: p.privateKey };
      };
      const was = keys("lead-one"), next = keys("lead-two"), K = crypto.randomBytes(32), rt = crypto.randomBytes(16).toString("hex");
      const team = "t-" + crypto.randomBytes(4).toString("hex"), dir = fs.mkdtempSync(path.join(LAB, "handed-newer-"));
      const named = k => ({ keyId: k.keyId, public: k.public });
      const signed = (doc, key, prefix) => {
        doc.sig = { alg: "Ed25519", keyId: key.keyId };
        doc.sig.value = crypto.sign(null, Buffer.concat([Buffer.from(prefix, "utf8"), B.signedBytes(doc)]), key.privateKey).toString("hex");
        return doc;
      };
      const teamFile = (format, rev, lead, more) => JSON.stringify(signed(Object.assign({ format, kind: "etiuda-team", id: team, epoch: 1, rev,
        lead: named(lead), channel: { kind: "relay", rt, url: "https://relay.test" }, roster: [] }, more || {}), lead, ""));
      const step = by => signed({ format: 1, kind: B.HANDOVER_KIND, team, from: named(was), to: named(next) }, by, B.HANDOVER_PREFIX);
      let told = 0;
      const said = [];
      const prog = C.createProgram({ io: C.diskIO(dir), pin: { teamId: team, rt, lead: named(was) }, say: l => said.push(l), onNewer: () => { told++; } });
      const give = (writer, body, counter, seq) => {
        const b = B.seal({ relayTeamId: rt, epoch: 1, teamKey: K, writer, path: "etiuda-team.json", body, counter });
        prog.applyBatch([{ seq, ct: b.ciphertext, meta: { v: 1, size: b.ciphertext.length, id: b.id, epoch: 1, supersedes: null, writer: writer.keyId,
          counter, nonce: b.nonce, sig: b.signature, place: "root", del: false } }], { keyFor: () => K });
      };
      const held = () => JSON.parse(fs.readFileSync(path.join(dir, "etiuda-team.json"), "utf8")).rev;
      give(was, teamFile(1, 1, was), 1, 1);
      /* A statement the old leader did not sign proves nothing. */
      give(next, teamFile(2, 2, next, { handover: [step(next)] }), 1, 2);
      const silent = told === 0 && prog.newer() === null;
      give(next, teamFile(2, 3, next, { handover: [step(was)] }), 2, 3);
      const pinned = prog.pinned().lead.keyId;
      check(silent && told === 1 && !!prog.newer() && pinned === was.keyId && held() === 1,
        "14cb a team file of a later version that hands the team to a new leader is told and left out, the pin and the file held staying;"
        + " without a genuine handover nothing is told: silent " + silent + ", told " + told + ", pinned " + pinned + ", held rev " + held());
    }

    /* A copy of a page module with one plant line taken out, its imports pointed back at the tree. */
    async function plantedPage(file, tag) {
      const at = path.join(ROOT, "src", "modules", file), before = fs.readFileSync(at);
      const lines = before.toString("utf8").split(/\n/);
      const i = lines.findIndex(l => l.indexOf("plant:" + tag) >= 0);
      if (i < 0) return { mod: null, same: fs.readFileSync(at).equals(before), detail: "plant line absent" };
      lines.splice(i, 1);
      const dir = fs.mkdtempSync(path.join(LAB, "plant-" + tag + "-"));
      const modulesUrl = pathToFileURL(path.join(ROOT, "src", "modules")).href;
      fs.writeFileSync(path.join(dir, file), lines.join("\n").replace(/from "\.\//g, 'from "' + modulesUrl + "/"), "utf8");
      const mod = await import(pathToFileURL(path.join(dir, file)).href);
      return { mod, same: fs.readFileSync(at).equals(before), detail: "loaded" };
    }
    if (PLANTS_OFF) skip("14ce lifting plant:fork-note-key in a scratch copy of src/modules/team-join.js leaves the second fork unsaid");
    else {
      const planted = await plantedPage("team-join.js", "fork-note-key");
      let stayed = false;
      if (planted.mod) {
        const d = await forkPageScene(planted.mod);
        stayed = d.firstShown === "shown" && d.seenFirst === true && d.downAfter && d.secondShown !== d.LATER_EN;
      }
      check(!!planted.mod && planted.same && stayed,
        "14ce lifting plant:fork-note-key in a scratch copy of src/modules/team-join.js leaves the second fork unsaid, and the product file is never written: "
        + planted.detail + ", sha " + (planted.same ? "restored" : "differs") + ", second stayed down " + stayed);
    }
  }

  /* ---- a keep that fails: safeStorage away for one read, the team file unchanged after it ----------------------- */
  const FLAKY = folder("flaky"), flaky10 = { down: "" }, flaky11 = { down: "" };
  const D10 = newDesk("ten", FLAKY, flaky10, null, TEAM), D11 = newDesk("eleven", FLAKY, flaky11, null, TEAM);
  const me10 = await D10.ask("etiuda:branch-identity", true), me11 = await D11.ask("etiuda:branch-identity", true);
  put(FLAKY, "etiuda-team.json", JSON.stringify(teamFile({ epoch: 1, roster: [entry(me10, K1, 1), entry(me11, K1, 1)] })));
  put(FLAKY, "lamps.ec", seal(K1, 1, A2));
  const shut = t => JSON.parse(t).kind === "etiuda-sealed";
  const retried = [];
  for (const [D, f, how] of [[D10, flaky10, "all"], [D11, flaky11, "seal"]]) {
    f.down = how;
    const away = await read(D, "lamps.ec");
    f.down = "";
    const back = await read(D, "lamps.ec");
    retried.push({ ok: shut(away) && back === A2.trim() && epochs(D) === "1",
      said: how + ": " + (shut(away) ? "shut" : "opened") + " while away, " + (back === A2.trim() ? "opened" : "still shut") + " once back" });
  }
  check(retried.every(r => r.ok),
    "14ab a team key that could not be kept is tried again at the next read, the team file unchanged, whether safeStorage"
    + " could open nothing or seal nothing: " + retried.map(r => r.said).join("; "));

  /* ---- Board 945 item 6: the head and the ring in a folder team's file -------------------------------------- */
  const F6 = folder("folder-f6"), DF6 = newDesk("desk-f6", F6);
  const meF6 = await DF6.ask("etiuda:branch-identity", true);
  const T6 = "t-" + crypto.randomBytes(8).toString("hex");
  const K6 = crypto.randomBytes(32);
  const embeddedRing = { format: 1, kind: "etiuda-ring", keys: [{ catalog: "lamp-shop", keyId: LEAD.keyId, alg: "Ed25519", public: LEAD.public }] };
  const looseRing = { format: 1, kind: "etiuda-ring", keys: [{ catalog: "tea-room", keyId: LEAD.keyId, alg: "Ed25519", public: LEAD.public }] };

  // The team file at epoch 1, with a ring in it: the step before 14bc.
  put(F6, "etiuda-team.json", JSON.stringify(teamFile({ team: T6, epoch: 1, roster: [entry(meF6, K6, 1, T6)], ring: embeddedRing })));
  put(F6, "lamps.ec", seal(K6, 1, A2, T6));
  await read(DF6, "lamps.ec");

  // 14bc: folder team file without embedded ring falls back to loose etiuda-ring.json
  const K6_2 = crypto.randomBytes(32);
  put(F6, "etiuda-ring.json", JSON.stringify(looseRing));
  put(F6, "etiuda-team.json", JSON.stringify(teamFile({ team: T6, epoch: 2, roster: [entry(meF6, K6_2, 2, T6)] })));
  put(F6, "lamps.ec", seal(K6_2, 2, A2, T6));
  await read(DF6, "lamps.ec");
  const ringFallback = await DF6.ask("etiuda:catalog-ring");
  check(ringFallback === JSON.stringify(looseRing),
    "14bc a folder team file without an embedded ring falls back to loose etiuda-ring.json: "
    + (ringFallback === JSON.stringify(looseRing) ? "loose" : "missed"));

  const keyMiss = D => D.said.some(l => l.indexOf("holds no key") >= 0);
  const joinNow = D => D.invoke["etiuda:team-join"](eventFor(), "state");
  const quietWin = () => ({ isDestroyed: () => false, webContents: { send: () => {} } });

  /* ---- a desk the new epoch's team file has already left off is refused at once, as before -------------------- */
  {
    const GONE = folder("gone"), DG = newDesk("gone", GONE, null, null, TEAM), meG = await DG.ask("etiuda:branch-identity", true);
    fs.writeFileSync(path.join(GONE, "etiuda-ring.json"), JSON.stringify(ring), "utf8");
    const winG = quietWin();
    put(GONE, "etiuda-team.json", JSON.stringify(teamFile({ epoch: 1, roster: [entry(meG, K1, 1)] })));
    put(GONE, "old.ec", seal(K1, 1, A2));
    put(GONE, "lamps.ec", seal(K1, 1, A2));
    DG.api.catalogChanged(winG);
    DG.said.length = 0;
    put(GONE, "etiuda-team.json", JSON.stringify(teamFile({ epoch: 2, roster: [] })));
    put(GONE, "lamps.ec", seal(K2, 2, A3));
    DG.api.catalogChanged(winG);
    const view = joinNow(DG);
    const oldOpens = await read(DG, "old.ec");
    const neu = await read(DG, "lamps.ec");
    let neuEpoch = 0, neuKind = "";
    try { const d = JSON.parse(neu); neuKind = d.kind; neuEpoch = d.epoch; } catch { neuKind = "not json"; }
    check(!!(view && view.sealed && view.sealed.file === "lamps.ec" && view.sealed.team === TEAM) && keyMiss(DG)
      && oldOpens === A2.trim() && neuKind === "etiuda-sealed" && neuEpoch === 2,
      "14bg a desk the team file has removed at the new epoch is told at once, and still opens what was sealed while it"
      + " was on the roster: sealed " + (view && view.sealed ? view.sealed.file : "nothing")
      + ", the words " + (keyMiss(DG) ? "said" : "absent") + ", the older edition "
      + (oldOpens === A2.trim() ? "opens" : "shut") + ", the new one " + neuKind + " at epoch " + neuEpoch);
  }

  /* ---- a flag can be made where the desk's file would reach a lead: branchReach asks the write's own gate and seal step ----
     The cases are driven on one team desk: each takes the catalog, asks the channel, then writes the file the page would send,
     and the two must agree. The plants lift a line of the gate in a scratch copy of main.js: the answer follows the gate. */
  {
    const FLG = folder("flag");
    let DF = newDesk("flag", FLG, null, null, TEAM);
    const meF = await DF.ask("etiuda:branch-identity", true);
    const TX2 = "t-" + crypto.randomBytes(8).toString("hex"), KX2 = crypto.randomBytes(32);
    const listing = ["lamp-shop", "tea-room", "kiln-hall"];
    fs.writeFileSync(path.join(FLG, "etiuda-ring.json"), JSON.stringify({ format: 1, kind: "etiuda-ring",
      keys: ["lamp-shop", "tea-room", "kiln-hall", "mug-bar", "jar-store"].map(c => ({ catalog: c, keyId: LEAD.keyId, alg: "Ed25519", public: LEAD.public })) }), "utf8");
    const teamA = () => put(FLG, "etiuda-team.json", JSON.stringify(teamFile({ epoch: 1, roster: [entry(meF, K1, 1)], catalogs: listing })));
    teamA();
    const sha8 = id => crypto.createHash("sha256").update(String(id)).digest("hex").slice(0, 8);
    const pinOf = t => "sha256:" + crypto.createHash("sha256").update(Buffer.from(V2.v2SignedBytes(JSON.parse(t)))).digest("hex");
    const made = (id, name) => text(catalog(id, 1, name, "2026-02-01"));
    const LAMP = made("lamp-shop", "Lamp Shop"), TEA = made("tea-room", "Tea Room"), KILN = made("kiln-hall", "Kiln Hall");
    const MUG = made("mug-bar", "Mug Bar"), JAR = made("jar-store", "Jar Store");
    /* A copy a colleague made: unsigned, under an id of its own, growing from the edition `sha` names. */
    const copyOf = (id, from, sha) => { const d = JSON.parse(from); delete d.sig; d.id = id; d.rev = 1; d.grew = { id: JSON.parse(from).id, rev: 1, sha: sha }; return JSON.stringify(d); };
    /* The desk's file of a catalog as the page builds it (branchCatalog), and where the write puts it. */
    const grow = handed => {
      const from = JSON.parse(handed), doc = JSON.parse(handed);
      delete doc.sig;
      doc.id = meF.id + "-" + sha8(from.id);
      doc.rev = 1;
      doc.grew = { id: from.id, rev: from.rev, sha: pinOf(handed) };
      if (from.grew && from.grew.id) doc.grew.root = String(from.grew.root || from.grew.id);
      doc.desk = { id: meF.id, key: meF.key, box: meF.box };
      const stem = "mine-" + sha8(from.id);
      return { stem: stem, text: JSON.stringify(doc), file: path.join(FLG, "desks", meF.id, stem + ".ec") };
    };
    const take = (D, handed) => D.ipc("etiuda:catalog-taken", pinOf(handed), handed);
    const ownFiles = () => (fs.existsSync(path.join(FLG, "desks", meF.id)) ? fs.readdirSync(path.join(FLG, "desks", meF.id)) : []).filter(n => !/^in-use/.test(n));
    /* Take the catalog, ask the channel, write the file: what each said, and what landed. */
    const flagCase = async (D, handed) => {
      take(D, handed);
      const g = grow(handed), reach = D.ipc("etiuda:branch-reach");
      const w = await D.ask("etiuda:branch-write", g.stem, g.text);
      const raw = fs.existsSync(g.file) ? JSON.parse(fs.readFileSync(g.file, "utf8")) : null;
      const inner = raw && raw.kind === "etiuda-sealed" ? JSON.parse(D1.api.openSealed(K1, raw) || "null") : null;
      return { reach: reach, w: w, raw: raw, inner: inner, g: g };
    };
    const agreed = r => r.reach === true ? !!r.w.ok && !r.w.held && !!r.raw : !r.raw && (!!r.w.held || r.w.withheld === true);
    const shown = r => "answer " + r.reach + ", write " + said(r.w) + ", file " + (r.raw ? (r.raw.kind === "etiuda-sealed" ? "sealed, team " + (r.raw.team === TEAM ? "A" : "other") + " epoch " + r.raw.epoch : "plain") : "none");

    /* the team lists the catalog itself: the file is the edition's own copy, plain where the edition was never sealed */
    put(FLG, "tea.ec", TEA);
    const teaHanded = await read(DF, "tea.ec");
    const rTea = await flagCase(DF, teaHanded);
    check(teaHanded === TEA && rTea.reach === true && agreed(rTea) && rTea.raw.kind === "etiuda-catalog" && rTea.raw.grew.id === "tea-room",
      "14fa a team's own listed catalog: the channel says yes, and the file lands plain, as the gate and the seal step answer: " + shown(rTea));

    /* a copy under an id of its own, listed by the first hop of its chain, which a lead signed */
    const copy = copyOf("tea-copy", TEA, pinOf(TEA));
    const rCopy = await flagCase(DF, copy);
    check(rCopy.reach === true && agreed(rCopy) && rCopy.raw.kind === "etiuda-catalog" && rCopy.raw.grew.id === "tea-copy" && rCopy.raw.grew.root === "tea-room",
      "14fb a copy whose chain's first hop the lead signed: yes, and the file lands: " + shown(rCopy));

    /* asking writes no record of the file it would have written, and no file */
    const copy2 = copyOf("tea-copy-two", TEA, pinOf(TEA));
    take(DF, copy2);
    const deskBytes = fs.readFileSync(path.join(DF.ud, "desk.json")), filesBefore = ownFiles().join();
    const asked2 = DF.ipc("etiuda:branch-reach");
    check(asked2 === true && Buffer.compare(deskBytes, fs.readFileSync(path.join(DF.ud, "desk.json"))) === 0 && ownFiles().join() === filesBefore,
      "14fc asking leaves the desk's record and the share as they were: the answer " + asked2 + ", the desk's file "
      + (Buffer.compare(deskBytes, fs.readFileSync(path.join(DF.ud, "desk.json"))) === 0 ? "unchanged" : "changed") + ", own files "
      + (ownFiles().join() === filesBefore ? "the same" : "changed"));

    /* a catalog the agent marked private, the team not listing it: nothing leaves */
    put(FLG, "mug.ec", MUG);
    await DF.ask("etiuda:team-join", "private", "mug-bar", "on");
    const rMug = await flagCase(DF, await read(DF, "mug.ec"));
    check(rMug.reach === false && agreed(rMug) && rMug.w.withheld === true,
      "14fd a private catalog: no, and the write withholds the file: " + shown(rMug));

    /* a catalog the team does not list: held at this desk, nothing leaves (the lead's box is not in this fixture) */
    put(FLG, "jar.ec", JAR);
    const rJar = await flagCase(DF, await read(DF, "jar.ec"));
    check(rJar.reach === false && agreed(rJar) && rJar.w.held === true,
      "14fe a catalog the team does not list: no, and the write holds the file: " + shown(rJar));

    /* a catalog opened from the team's envelope: the file is sealed under the team's key, as the seal step answers */
    put(FLG, "lamps.ec", seal(K1, 1, LAMP));
    const rLamp = await flagCase(DF, await read(DF, "lamps.ec"));
    check(rLamp.reach === true && agreed(rLamp) && rLamp.raw.kind === "etiuda-sealed" && rLamp.raw.team === TEAM && rLamp.raw.epoch === 1
      && !!rLamp.inner && rLamp.inner.grew.id === "lamp-shop",
      "14ff a listed catalog opened from the team's envelope: yes, and the file lands sealed under the team's key: " + shown(rLamp));

    /* a listed catalog opened from the team's envelope where the team's file has moved to an epoch this desk holds no key for:
       the write has no seal for it and holds, so the channel says no; the team's file back at its epoch, it says yes again */
    const beforeEpoch = await flagCase(DF, await read(DF, "lamps.ec"));
    fs.unlinkSync(beforeEpoch.g.file);
    put(FLG, "etiuda-team.json", JSON.stringify(teamFile({ epoch: 2, roster: [entry(meF, K1, 1)], catalogs: listing })));
    const rStale = await flagCase(DF, await read(DF, "lamps.ec"));
    check(beforeEpoch.reach === true && agreed(beforeEpoch) && rStale.reach === false && agreed(rStale) && rStale.w.held === true,
      "14fg a listed catalog opened from the team's envelope, with no seal to be had: no, and the write holds the file: with the key "
      + shown(beforeEpoch) + "; without " + shown(rStale));
    teamA();

    /* The plants: a line of the gate lifted from a copy of main.js, the same cases on it. */
    const liftMain = tag => {
      const lines = SRC.split("\n"), at = lines.findIndex(l => l.indexOf("plant:" + tag + " ") >= 0);
      if (at < 0) return null;
      lines.splice(at, 1);
      return { src: lines.join("\n") };
    };
    const planted = async (tag, handed) => {
      const plant = liftMain(tag);
      if (!plant) return null;
      const P = loadDesk(DF.ud, null, plant);
      try { return await flagCase(P, handed); } finally { P.close(); }
    };
    if (PLANTS_OFF) skip("NOT RUN 14fh lifting plant:s5-first-hop in a scratch copy of shell/main.js: the channel follows the gate");
    else {
      const forged = copyOf("tea-forged", TEA, "sha256:" + "ab".repeat(32));
      const real = await flagCase(DF, forged);
      const lifted = await planted("s5-first-hop", forged);
      check(!!lifted && real.reach === false && agreed(real) && lifted.reach === true && agreed(lifted),
        "14fh lifting plant:s5-first-hop lists a copy whose first hop no lead signed, and the channel follows: the shell as built says "
        + shown(real) + "; with the line lifted " + (lifted ? shown(lifted) : "the plant line is absent"));
    }
    if (PLANTS_OFF) skip("NOT RUN 14fi lifting plant:s0b-chain-listed in a scratch copy of shell/main.js: the channel follows the gate");
    else {
      fs.unlinkSync(rTea.g.file);
      const lifted = await planted("s0b-chain-listed", teaHanded);
      check(!!lifted && lifted.reach === false && agreed(lifted),
        "14fi lifting plant:s0b-chain-listed lists no catalog, and the channel follows: the team's own listed catalog, which 14fa wrote, now gives "
        + (lifted ? shown(lifted) : "the plant line is absent"));
    }
  }
} catch (e) {
  check(false, "harness: " + (e && e.stack ? e.stack : e));
}

check(regStand.held(), "rs1 every reg call was answered by the stand-in, the policy key's at least once and no stray key of the machine's hive (Windows; the proxy keys are answered as missing), none off it (" + regStand.said() + ")");
console.log("#counts checks=" + asserted + " skipped=" + skipped + " failed=" + failed + " expected=" + EXPECTED);
if (asserted + skipped < EXPECTED) {
  console.log("SUITE DID NOT COMPLETE: " + (asserted + skipped) + " of " + EXPECTED + " checks ran");
  process.exit(78);
}
console.log(failed ? "  RESULT: FAIL " + failed + " of " + asserted : "  RESULT: ok " + asserted + " check(s)");
/* CAPPED AT 63, as every driver here: an exit code is read modulo 256. */
process.exit(Math.min(failed, 63));
