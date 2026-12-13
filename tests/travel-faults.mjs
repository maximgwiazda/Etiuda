/* CATALOGS TRAVELLING WITH THE ACCOUNT: two candidate faults, each a leg asserting the right behaviour beside a green control
 * on the same setup. shell/main.js is evaluated whole under stub electron as tests/desk-store-shell.mjs does, its network a
 * stand-in (the token address, a sign-in lab's licence service, OneDrive's App Folder and the relay in memory); nothing real is
 * reached, no socket is opened, and every profile is a scratch folder in the system's temp. The page's half is
 * src/modules/signin.js, imported.
 *
 *   tf2   after B signs in where A worked, B's catalog history lists, opens and puts back nothing of A's
 *   tf2c  THE CONTROL: before B, A's own history lists, opens and may put back the same version
 *   tf2r  A signed back in after B lists and opens A's own earlier versions
 *   tf2m  history kept before the per-account folders goes once to the account recorded as last, which lists it
 *   tf2n  with no account recorded as last, the first account seated is given it
 *   tf2o  what a signed-out desk keeps after that is loose: the signed-out desk lists it
 *   tf2s  A, signed out, saves a version; A signs in: A's history lists it
 *   tf2t  A, signed out, saves a version; B signs in: B's history lists none of it
 *   tf2u  the same, B signs out, a signed-out read follows, B signs in again: still none of A's versions
 *   tf4   A back after B: A's own edit made while the relay was unreached stays A's, or the set-aside is said on screen
 *   tf4c  THE CONTROL: A signed out and back with nobody between keeps the same edit on the desk
 *   tf4s  THE CONTROL for the page: a sync line the shell hands is put on screen by the same function
 *
 *   node tests/travel-faults.mjs     exit code is the number of failed checks, capped at 63
 *
 * Each fault's mend is proved here beside its control. */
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
/* The relay's channels poll, so no socket leaves this process; and node's own fetch reaches nothing. */
globalThis.WebSocket = undefined;
globalThis.fetch = () => Promise.reject(new TypeError("fetch failed"));
const MAIN = shellText(ROOT);
const EXPECTED = 12;
const WORK = fs.mkdtempSync(path.join(os.tmpdir(), "travel-faults-"));

let asserted = 0, failed = 0;
function check(ok, line) {
  asserted++;
  if (ok) console.log("  ok   " + line);
  else { failed++; console.log("  FAIL " + line); }
}
const brief = o => JSON.stringify(o);
const safe = async fn => { try { return await fn(); } catch (e) { return { ok: false, detail: "threw " + (e && e.stack ? e.stack.split("\n").slice(0, 3).join(" / ") : e) }; } };
const tick = ms => new Promise(a => setTimeout(a, ms || 0));

const C = nodeRequire(path.join(ROOT, "relay", "core.cjs"));
const S = nodeRequire(path.join(ROOT, "relay", "test", "stand-ins.cjs"));
const K = nodeRequire(path.join(ROOT, "relay", "test", "grant-kit.cjs"));
const WORKER = await import(pathToFileURL(path.join(ROOT, "relay", "worker.mjs")).href);
const W = WORKER.routeWith(K.ROOTS, env => env.NOW());

const DAY = 24 * 60 * 60 * 1000;
const CODE = "ABCDEFGHJKMNPQRS", MARK = "6d".repeat(32), SEED = "5".repeat(64), TID = "aaaabbbb-0000-1111-2222-ccccddddeeee", SUB = "sub-of-the-person";
const MS_CLIENT = "00001111-aaaa-2222-bbbb-333344445555";
const STAGING = "https://etiuda.dev/licence-staging/v1/";
const SPKI = Buffer.from("302a300506032b6570032100", "hex");
const rawPub = k => k.export({ type: "spki", format: "der" }).subarray(SPKI.length).toString("hex");
const signWith = (key, bytes) => crypto.sign(null, bytes, key).toString("hex");
const verifyWith = (pub, bytes, sig) => { try { return crypto.verify(null, bytes, crypto.createPublicKey({ key: Buffer.concat([SPKI, Buffer.from(pub, "hex")]), format: "der", type: "spki" }), Buffer.from(String(sig), "hex")); } catch { return false; } };
const b64url = o => Buffer.from(JSON.stringify(o)).toString("base64url");
const jwt = c => b64url({ alg: "none" }) + "." + b64url(c) + ".x";
const canon = v => (v === null || typeof v !== "object" ? JSON.stringify(v) : Array.isArray(v) ? "[" + v.map(canon).join(",") + "]"
  : "{" + Object.keys(v).filter(k => v[k] !== undefined).sort().map(k => JSON.stringify(k) + ":" + canon(v[k])).join(",") + "}");
/* The lab's root and service key, this run's own, as tests/desk-store-shell.mjs makes them. */
const LAB_ROOT = crypto.generateKeyPairSync("ed25519"), LAB_SERVICE = crypto.generateKeyPairSync("ed25519");
function seatCert(desk, now) {
  const via = { kind: "etiuda-delegation", format: 1, key: { id: "svc-test", pub: rawPub(LAB_SERVICE.publicKey) }, may: ["licence"], from: now - DAY, until: now + 100 * DAY,
    sig: { alg: "ed25519", keyId: "root-test", value: "" } };
  via.sig.value = signWith(LAB_ROOT.privateKey, Buffer.from("etiuda-delegation\n" + canon(Object.assign({}, via, { sig: { alg: "ed25519", keyId: "root-test" } })), "utf8"));
  const c = { kind: "etiuda-seat-certificate", format: 1, licence: "1".repeat(32), desk, person: "2".repeat(64), mark: "5e".repeat(32), issued: now, until: now + 20 * DAY, via,
    sig: { alg: "Ed25519", keyId: "svc-test", value: "" } };
  c.sig.value = signWith(LAB_SERVICE.privateKey, Buffer.from("etiuda-seat-certificate\n" + [c.format, c.licence, c.desk, c.person, c.mark, c.issued, c.until, c.sig.keyId].join("\n"), "utf8"));
  return c;
}
function storeGrantOf(lead, now) {
  const g = { kind: "etiuda-store-grant", format: 1, lead, mark: MARK, issued: now, until: now + 30 * DAY, paid: true,
    via: K.delegationFor(now, { fields: { may: ["licence", "relay-grant"] } }), sig: { alg: "ed25519", keyId: K.DELEGATE.id, value: "" } };
  g.sig.value = signWith(K.DELEGATE.privateKey, C.grantBytes(g));
  return g;
}
function storeCertOf(desk, now) {
  const c = { kind: "etiuda-store-certificate", format: 1, desk, mark: MARK, issued: now, until: now + DAY, via: K.delegationFor(now, { fields: { may: ["licence"] } }),
    sig: { alg: "Ed25519", keyId: K.DELEGATE.id, value: "" } };
  c.sig.value = signWith(K.DELEGATE.privateKey, C.storeCertBytes(c));
  return c;
}

/* ---- the world the shell's network meets: Microsoft's token address, the lab's service, the App Folder and the relay ---- */
function worldOf() {
  const R = S.relayEnv({ roots: K.ROOTS });
  R.clock.now = Date.now();
  const w = { R, access: "stand-in-folder-token-" + crypto.randomBytes(12).toString("hex"), service: [], relay: [], other: [], file: null, relayDown: false };
  const json = (status, o) => new Response(Buffer.from(JSON.stringify(o)), { status, headers: { "content-type": "application/json" } });
  const GRAPH = "https://graph.microsoft.com/v1.0/me/drive/special/approot", FILE = GRAPH + ":/etiuda-store.json:/content";
  w.fetch = async (url, init) => {
    const u = String(url), method = String(init && init.method || "GET"), headers = (init && init.headers) || {};
    const raw = init && init.body !== undefined && init.body !== null ? Buffer.from(init.body) : null, body = raw ? raw.toString("utf8") : "";
    if (u === "https://login.microsoftonline.com/common/oauth2/v2.0/token") {
      const now = Date.now();
      return json(200, { token_type: "Bearer", id_token: jwt({ iss: "https://login.microsoftonline.com/" + TID + "/v2.0", tid: TID, aud: MS_CLIENT, sub: SUB, preferred_username: "person@example.test", exp: Math.floor(now / 1000) + 3600 }),
        refresh_token: "rt-next", access_token: w.access, expires_in: 3600 });
    }
    if (u === STAGING + "signin/desk") {
      w.service.push(body);
      const b = JSON.parse(body);
      return json(200, { ok: true, code: CODE, certificate: seatCert(b.desk, Date.now()), doors: [], storeOffer: true });
    }
    if (u === STAGING + "signout/desk") return json(200, { ok: true });
    if (u === STAGING + "store/grant") {
      w.service.push(body);
      const b = JSON.parse(body), lines = ["etiuda-licence-store-grant", b.desk, b.rt, b.lead, b.t].concat(b.company ? ["company"] : [], b.replace ? ["replace"] : []);
      if (!verifyWith(b.desk, Buffer.from(lines.join("\n"), "utf8"), b.sig)) return json(400, { ok: false, reason: "signature" });
      R.clock.now = Date.now();
      return json(200, { ok: true, grant: storeGrantOf(b.lead, R.clock.now), store: storeCertOf(b.desk, R.clock.now) });
    }
    if (u.startsWith("https://etiuda.dev/relay/v1/")) {
      w.relay.push(method + " " + u);
      if (w.relayDown) return json(503, { error: "unavailable" });
      R.clock.now = Date.now();
      const res = await W.fetch(new Request("https://relay.test/relay/v1/" + u.slice("https://etiuda.dev/relay/v1/".length), { method, headers, body: raw && raw.length ? raw : undefined, duplex: "half" }), R.env);
      return new Response(Buffer.from(await res.arrayBuffer()), { status: res.status, headers: res.headers });
    }
    if (u.startsWith("https://graph.microsoft.com/v1.0/me/photo")) return json(404, { error: { code: "ImageNotFound" } });
    if (u.startsWith(GRAPH)) {
      if (headers.authorization !== "Bearer " + w.access) return json(401, { error: { code: "InvalidAuthenticationToken" } });
      if (method === "GET" && u === GRAPH) return json(200, { id: "approot" });
      if (method === "GET" && u === FILE) return w.file === null ? json(404, { error: { code: "itemNotFound" } }) : new Response(Buffer.from(w.file), { status: 200 });
      if (method === "PUT" && u.startsWith(FILE)) {
        if (/conflictBehavior=fail$/.test(u) && w.file !== null) return json(409, { error: { code: "nameAlreadyExists" } });
        const was = w.file;
        w.file = body;
        return json(was === null ? 201 : 200, { id: "f" });
      }
      return json(400, { error: { code: "invalidRequest" } });
    }
    w.other.push(method + " " + u);
    throw new TypeError("fetch failed");
  };
  return w;
}

/* ---- the shell, evaluated whole, as tests/desk-store-shell.mjs boots it ---- */
const TAIL_NAMES = ["storeView", "storeSyncFolder", "storeState", "signinRenewNow", "signinState", "signinOutNow", "storeTurn", "branchIdentity", "storeSyncLocal", "patchDesk"];
const TAIL_STATE = ["storeNow", "storeFlight", "storeSyncing", "storeAsideSay", "storeSyncTimer"];
const TAIL = "\n__test.T = {" + TAIL_NAMES.map(n => n + ": typeof " + n + " === \"undefined\" ? undefined : " + n).join(", ")
  + ", get: () => ({" + TAIL_STATE.map(n => n + ": typeof " + n + " === \"undefined\" ? undefined : " + n).join(", ") + "}) };";
const xorSeal = s => Buffer.from(Buffer.from(String(s), "utf8").map(b => b ^ 0x5a)).toString("base64");
function boot(src, world, prep) {
  const UD = fs.mkdtempSync(path.join(WORK, "ud-"));
  if (prep) prep(UD);
  const said = [], ipc = { on: {}, handle: {} };
  const quiet = { log: s => said.push(String(s)), error: s => said.push(String(s)), warn: () => {}, info: () => {}, debug: () => {} };
  const noop = () => {};
  const inert = new Proxy(function () {}, { get: () => inert, set: () => true, apply: () => undefined, construct: () => inert });
  const safeStorage = {
    isEncryptionAvailable: () => true, getSelectedStorageBackend: () => "gnome_libsecret",
    encryptString: s => Buffer.from(Buffer.from(String(s), "utf8").map(b => b ^ 0x5a)),
    decryptString: b => Buffer.from(Buffer.from(b).map(x => x ^ 0x5a)).toString("utf8"),
  };
  const electron = {
    app: { getPath: () => UD, setPath: noop, requestSingleInstanceLock: () => true, quit: noop, on: noop, getVersion: () => "0.0.0", getLocale: () => "en",
      getPreferredSystemLanguages: () => ["en"], whenReady: () => new Promise(noop), commandLine: { appendSwitch: noop, hasSwitch: () => false },
      getLoginItemSettings: () => ({ openAtLogin: false, args: [], launchItems: [] }), setLoginItemSettings: noop, setAppUserModelId: noop,
      setJumpList: () => ({ result: "ok" }), getJumpListSettings: () => ({ minItems: 0 }) },
    ipcMain: { on: (ch, fn) => { ipc.on[ch] = fn; }, handle: (ch, fn) => { ipc.handle[ch] = fn; } }, BrowserWindow: Object.assign(function () { return inert; }, { fromWebContents: () => inert, getAllWindows: () => [] }),
    Menu: { setApplicationMenu: noop, buildFromTemplate: t => ({ items: t, popup() {} }) }, dialog: inert, protocol: inert, session: inert, screen: inert,
    shell: inert, systemPreferences: inert, nativeTheme: { themeSource: "system" }, Notification: Object.assign(function () { return inert; }, { isSupported: () => false }),
    Tray: function () { return inert; }, nativeImage: { createFromPath: p => ({ path: p, isEmpty: () => false }) }, safeStorage,
    net: { fetch: (u, init) => world.fetch(u, init) },
  };
  fs.writeFileSync(path.join(UD, "signin.json"), JSON.stringify({ format: 2, held: { provider: "microsoft", refresh: xorSeal("rt-held"), sub: xorSeal(SUB),
    seed: SEED, code: CODE, cert: null, at: 1, checked: 1, reached: true, said: "", ask: false, storeOffer: true } }));
  const lab = path.join(WORK, path.basename(UD) + "-lab.json");
  fs.writeFileSync(lab, JSON.stringify({ service: STAGING, clientIds: { microsoft: MS_CLIENT }, root: rawPub(LAB_ROOT.publicKey) }));
  const was = process.env.ETIUDA_SIGNIN_LAB;
  process.env.ETIUDA_SIGNIN_LAB = lab;
  const holder = {};
  try {
    new Function("require", "__dirname", "__filename", "module", "exports", "console", "__test", shellMain(src + TAIL))(
      shellRequire(n => (n === "electron" ? electron : nodeRequire(n)), path.join(ROOT, "shell"), src, { console: quiet }),
      path.join(ROOT, "shell"), path.join(ROOT, "shell", "main.js"), { exports: {} }, {}, quiet, holder);
  } finally { if (was === undefined) delete process.env.ETIUDA_SIGNIN_LAB; else process.env.ETIUDA_SIGNIN_LAB = was; }
  const ev = { sender: { id: 1, once: noop }, senderFrame: { parent: null, url: "file:///desk/engine/etiuda.html" } };
  const ask = (ch, ...a) => (ipc.handle[ch] ? Promise.resolve(ipc.handle[ch](ev, ...a)) : Promise.resolve(undefined));
  return { T: holder.T, UD, said, ipc, ask, ev };
}
/* A seated with sync on: the quiet renewal, then the look that makes A's store and starts its sync. */
async function seatedA(src) {
  const world = worldOf(), shell = boot(src, world), T = shell.T;
  T.branchIdentity(true);
  const renewed = await T.signinRenewNow();
  if (T.get().storeFlight) await T.get().storeFlight;
  const sy = T.get().storeSyncing;
  if (sy && sy.channel()) await sy.channel().idle();
  const dir = T.storeSyncFolder();
  fs.mkdirSync(dir, { recursive: true });
  return { world, shell, T, dir, renewed, look: T.get().storeNow, heldA: T.signinState().held, aFile: world.file };
}
/* Another account on the same profile, as tests/desk-store-shell.mjs seatAnother puts it. */
function seatB(T, w, heldA, extra) {
  T.signinState().held = Object.assign({}, heldA, { sub: xorSeal("sub-of-another-person"), refresh: xorSeal("rt-of-another-person") }, extra || {});
  w.file = null;
}
async function lookNow(T) {
  await T.storeTurn();
  if (T.get().storeFlight) await T.get().storeFlight;
  const sy = T.get().storeSyncing;
  if (sy && sy.channel()) await sy.channel().idle();
}
function stopAll(T) {
  const sy = T && T.get().storeSyncing;
  if (sy) { try { sy.stop(); } catch { /* stopped */ } }
  if (T && T.get().storeSyncTimer) clearTimeout(T.get().storeSyncTimer);
}
const catalogText = (id, word) => JSON.stringify({ format: 2, kind: "etiuda-catalog", id: id, rev: 1, date: "2026-01-01",
  langs: [{ code: "en", label: "EN" }], tags: [{ id: "t-op", kind: "shelf", label: { en: "Openers" } }],
  cards: [{ id: "c-a", shelf: "t-op", bodyShape: "plain", title: { en: word }, body: { en: word + " body." } }] }, null, 1) + "\n";
const sha = s => crypto.createHash("sha256").update(Buffer.from(s, "utf8")).digest("hex");
const asideHolds = (UD, name) => { const root = path.join(UD, "Previous account"); try { return fs.readdirSync(root).filter(d => fs.existsSync(path.join(root, d, name))); } catch { return []; } };

/* ---- E2: the history after another account ---- */
async function historyScene(src) {
  const a = await seatedA(src), { T, dir, world } = a, ask = a.shell.ask;
  /* A saves a catalog of A's own into the catalog folder, through Export's own two calls. */
  const FILE = path.join(dir, "a-plan.ec"), text = catalogText("a-plan", "A's own words");
  process.env.ETIUDA_TEST_SAVE_AS = dir;
  let saved;
  try {
    await ask("etiuda:choose-catalog-save", "Export", "a-plan.ec", "Etiuda catalog");
    saved = await ask("etiuda:write-catalog-save", text, null);
  } finally { delete process.env.ETIUDA_TEST_SAVE_AS; }
  const row = rows => (rows || []).find(r => r.sha === sha(text) && r.path === path.resolve(FILE)) || null;
  const listA = row(await ask("etiuda:history-list")), openA = await ask("etiuda:history-read", sha(text), path.resolve(FILE));
  const control = { saved: !!saved && saved.ok === true, listed: !!listA, mine: !!listA && listA.mine, opens: !!openA && String(openA.text || "").indexOf("A's own words") >= 0 };
  /* A signs out; B signs in on the same profile and its first look sets A's content aside by itself. */
  T.signinOutNow();
  seatB(T, world, a.heldA);
  await lookNow(T);
  const setAside = T.get().storeAsideSay === "start", gone = !fs.existsSync(FILE), aside = asideHolds(a.shell.UD, "a-plan.ec").length;
  const listB = row(await ask("etiuda:history-list")), openB = await ask("etiuda:history-read", sha(text), path.resolve(FILE));
  const putB = await ask("etiuda:history-put", sha(text), path.resolve(FILE));
  const back = fs.existsSync(FILE) && fs.readFileSync(FILE, "utf8") === text;
  let carried = false;
  try { const local = T.storeSyncLocal(); carried = !!local && JSON.stringify(Object.keys(local.files || local)).indexOf("a-plan.ec") >= 0; } catch { carried = false; }
  /* B signs out and A signs back in: A's own earlier versions are still A's, listed and opened. */
  T.signinOutNow();
  T.signinState().held = a.heldA;
  world.file = a.aFile;
  await lookNow(T);
  const listA2 = row(await ask("etiuda:history-list")), openA2 = await ask("etiuda:history-read", sha(text), path.resolve(FILE));
  const returned = { listed: !!listA2, opens: !!openA2 && String(openA2.text || "").indexOf("A's own words") >= 0 };
  const subject = { setAside, aGoneFromFolder: gone, inAsideFolder: aside, listedToB: !!listB, offeredToB: !!listB && listB.put === true, mineToB: !!listB && listB.mine === true,
    opensForB: !!openB && String(openB.text || "").indexOf("A's own words") >= 0, putBackForB: !!putB && putB.ok === true, fileBackInFolder: back, inBsSyncLocal: carried };
  stopAll(T);
  return {
    control: { ok: control.saved && control.listed && control.mine && control.opens, detail: brief(control) },
    subject: { ok: setAside && gone && aside === 1 && !subject.listedToB && !subject.opensForB && !subject.putBackForB && !back, detail: brief(subject) },
    returned: { ok: returned.listed && returned.opens, detail: brief(returned) },
  };
}

/* History kept before it was kept per account sat loose in catalog-history. A first start gives it once to the account recorded as last,
   else to the first account seated, as it was made before any account. */
const whoKey = sub => crypto.createHash("sha256").update("etiuda-store-who\nmicrosoft\n" + sub, "utf8").digest("hex").slice(0, 32);
async function looseScene(src, known) {
  const a = await seatedA(src), ask = a.shell.ask;
  const text = catalogText("old-plan", "Words from before the folders");
  process.env.ETIUDA_TEST_SAVE_AS = a.dir;
  try {
    await ask("etiuda:choose-catalog-save", "Export", "old-plan.ec", "Etiuda catalog");
    await ask("etiuda:write-catalog-save", text, null);
  } finally { delete process.env.ETIUDA_TEST_SAVE_AS; }
  stopAll(a.T);
  const who = whoKey(SUB), kept = path.join(a.shell.UD, "catalog-history", who), storeFile = path.join(a.shell.UD, "store.json");
  const files = fs.existsSync(kept) ? fs.readdirSync(kept) : [];
  const second = boot(src, worldOf(), UD => {
    const loose = path.join(UD, "catalog-history");
    fs.mkdirSync(loose, { recursive: true });
    for (const n of files) fs.copyFileSync(path.join(kept, n), path.join(loose, n));
    if (known) fs.copyFileSync(storeFile, path.join(UD, "store.json"));
  });
  second.T.branchIdentity(true);
  const list = await second.ask("etiuda:history-list");
  const listed = (list || []).some(r => r.sha === sha(text));
  const base = path.join(second.UD, "catalog-history"), own = path.join(base, who);
  const got = { files: files.length, indexLoose: fs.existsSync(path.join(base, "index.json")), blobsLoose: fs.readdirSync(base).filter(n => /\.gz$/.test(n)).length,
    indexOwn: fs.existsSync(path.join(own, "index.json")), blobsOwn: fs.existsSync(own) ? fs.readdirSync(own).filter(n => /\.gz$/.test(n)).length : 0, listed };
  stopAll(second.T);
  return got;
}

/* After the scoped move, a signed-out desk keeps a version: it is loose while nobody is seated, and goes into the folder of the account
   recorded as last when that account signs in, and into no other's. `next` is the account that signs in after. */
async function signedOutScene(src, next) {
  const a = await seatedA(src), { T, dir, world } = a, ask = a.shell.ask;
  const save = async (name, word) => {
    const text = catalogText(name, word);
    process.env.ETIUDA_TEST_SAVE_AS = dir;
    try { await ask("etiuda:choose-catalog-save", "Export", name + ".ec", "Etiuda catalog"); await ask("etiuda:write-catalog-save", text, null); }
    finally { delete process.env.ETIUDA_TEST_SAVE_AS; }
    return sha(text);
  };
  const own = await save("own-plan", "Kept by the account");
  const ownBefore = ((await ask("etiuda:history-list")) || []).some(r => r.sha === own);
  T.signinOutNow();
  const loose = await save("loose-plan", "Kept signed out");
  const base = path.join(a.shell.UD, "catalog-history");
  const looseIndex = fs.existsSync(path.join(base, "index.json"));
  const listedSignedOut = ((await ask("etiuda:history-list")) || []).some(r => r.sha === loose);
  if (next === "B" || next === "BB") seatB(T, world, a.heldA);
  else { T.signinState().held = a.heldA; world.file = a.aFile; }
  await lookNow(T);
  let listedAfter = ((await ask("etiuda:history-list")) || []).some(r => r.sha === loose);
  if (next === "BB") {
    /* B signs out, the signed-out desk reads, and B signs in again: B becoming last must not make A's loose versions B's. */
    const heldB = T.signinState().held;
    T.signinOutNow();
    await ask("etiuda:history-list");
    T.signinState().held = heldB;
    await lookNow(T);
    listedAfter = listedAfter || ((await ask("etiuda:history-list")) || []).some(r => r.sha === loose);
  }
  stopAll(T);
  return { ownBefore, looseIndex, listedSignedOut, listedAfter, looseLeft: fs.existsSync(path.join(base, "index.json")) };
}

/* ---- E4: A's own unsent edit, A back after B ---- */
/* A edits while the relay is unreached (a catalog of A's own in the synced folder, its upload refused), then signs out. With `b`, B is
   seated between, with no seat, and the page reads the sync row once, as it does on any tell; B signs out. A signs back in, the relay
   reached again. Answers where A's edit is and what the shell hands the page. */
async function returnScene(src, b) {
  const a = await seatedA(src), { T, dir, world } = a;
  const FILE = path.join(dir, "draft.ec"), text = catalogText("draft", "Unsent by A");
  const calls = world.relay.length;
  world.relayDown = true;
  fs.writeFileSync(FILE, text);
  const sy = T.get().storeSyncing;
  if (sy) { try { sy.merge(); } catch { /* merge refused */ } const c = sy.channel(); if (c) { c.kick(); await c.idle(); } }
  const relayRefused = world.relay.length - calls;
  T.signinOutNow();
  let bRow = null;
  if (b) {
    seatB(T, world, a.heldA, { cert: null });
    bRow = T.storeView();
    await lookNow(T);
    bRow = { line: bRow.line || "", lastIsB: T.storeState().last !== (T.storeState().who || "") };
    T.signinOutNow();
  }
  world.relayDown = false;
  T.signinState().held = a.heldA;
  world.file = a.aFile;
  await lookNow(T);
  const row = T.storeView();
  const got = { relayTried: relayRefused > 0, b: bRow, draftInFolder: fs.existsSync(FILE) && fs.readFileSync(FILE, "utf8") === text,
    draftAside: asideHolds(a.shell.UD, "draft.ec").length, rowShown: row.shown === true, rowAside: row.aside || "", look: T.get().storeNow ? T.get().storeNow.state : null };
  stopAll(T);
  return { got, row };
}
/* The page's half: what signin.js syncSay puts on screen for a row the shell handed, under a document stand-in that keeps what is
   appended to the body and a host that keeps the page's "said". */
let PAGE = null;
async function pageSays(row) {
  if (!PAGE) {
    (await import(pathToFileURL(path.join(ROOT, "src", "modules", "storage.js")).href)).lsSet("eUiLang", "en");
    PAGE = await import(pathToFileURL(path.join(ROOT, "src", "modules", "signin.js")).href);
  }
  const shown = [], told = { said: 0 };
  const el = tag => {
    const kids = [];
    const node = { tagName: tag, id: "", className: "", textContent: "", isConnected: false, setAttribute() {}, remove() {}, appendChild: k => { kids.push(k); return k; },
      get text() { return [node.textContent].concat(kids.map(k => k.text || k.textContent || "")).join(" ").trim(); } };
    return node;
  };
  const btn = { getClientRects: () => [{}], isConnected: true };
  const hadDoc = "document" in globalThis, prevDoc = globalThis.document, hadWin = "window" in globalThis, prevWin = globalThis.window;
  globalThis.document = { querySelector: q => (q === "#signinBtn" ? btn : null), getElementById: () => null, createElement: el,
    body: { appendChild: n => { shown.push(n.text); return n; } } };
  globalThis.window = { E_HOST: { storeSaid: () => { told.said++; } } };
  try { PAGE.syncSay(PAGE.syncRead(row)); }
  finally {
    if (hadDoc) globalThis.document = prevDoc; else delete globalThis.document;
    if (hadWin) globalThis.window = prevWin; else delete globalThis.window;
  }
  return { shown, said: told.said };
}

try {
  const h = await safe(() => historyScene(MAIN));
  const hc = h.control || h, hs = h.subject || h;
  check(hc.ok === true, "tf2c THE CONTROL: A's own catalog, saved into the catalog folder, is in A's history, listed as A's own and opened (" + String(hc.detail).slice(0, 400) + ")");
  check(hs.ok === true, "tf2 B signed in where A worked, A's catalog set aside: B's history lists none of A's versions, opens none and puts none back (" + String(hs.detail).slice(0, 600) + ")");

  const ret = h.returned || h;
  check(ret.ok === true, "tf2r A signed back in after B: A's own earlier versions are listed and open (" + String(ret.detail).slice(0, 400) + ")");
  const mv = await safe(() => looseScene(MAIN, true));
  check(mv.files > 0 && !mv.indexLoose && mv.blobsLoose === 0 && mv.indexOwn && mv.blobsOwn === mv.files - 1 && mv.listed === true,
    "tf2m history kept before the folders went once to the account recorded as last, and that account lists it (" + brief(mv).slice(0, 400) + ")");
  const nl = await safe(() => looseScene(MAIN, false));
  check(nl.files > 0 && !nl.indexLoose && nl.blobsLoose === 0 && nl.indexOwn && nl.blobsOwn === nl.files - 1 && nl.listed === true,
    "tf2n with no account recorded as last, the first account seated is given it, and lists it (" + brief(nl).slice(0, 400) + ")");
  const lo = await safe(() => signedOutScene(MAIN, "A"));
  check(lo.ownBefore === true && lo.looseIndex === true && lo.listedSignedOut === true,
    "tf2o history kept signed out after the move is loose, and the signed-out desk lists it (" + brief(lo).slice(0, 400) + ")");
  check(lo.listedAfter === true && lo.looseLeft === false,
    "tf2s A, signed out, saved a version and signs in: A's history lists it (" + brief(lo).slice(0, 400) + ")");
  const lbb = await safe(() => signedOutScene(MAIN, "BB"));
  check(lbb.listedSignedOut === true && lbb.listedAfter === false && lbb.looseLeft === true,
    "tf2u A, signed out, saved a version; B signs in, out and in again: B's history lists none of it (" + brief(lbb).slice(0, 400) + ")");
  const lb = await safe(() => signedOutScene(MAIN, "B"));
  check(lb.listedSignedOut === true && lb.listedAfter === false && lb.looseLeft === true,
    "tf2t A, signed out, saved a version and B signs in: B's history lists none of it, and it stays loose (" + brief(lb).slice(0, 400) + ")");

  const same = await safe(() => returnScene(MAIN, false));
  const sg = same.got || {};
  check(!!same.got && sg.relayTried && sg.draftInFolder && sg.draftAside === 0 && sg.look === "on",
    "tf4c THE CONTROL: A's edit made while the relay was unreached stays on the desk when A signs out and back with nobody between (" + brief(same.got || same.detail).slice(0, 400) + ")");

  const back = await safe(() => returnScene(MAIN, true));
  const bg = back.got || {};
  let page = { shown: [], said: 0 }, pageAside = { shown: [], said: 0 };
  if (back.row) {
    page = await pageSays(back.row);
    pageAside = await pageSays(Object.assign({}, back.row, { say: "" }));
  }
  const saidOnScreen = bg.rowAside === "start" && pageAside.shown.length > 0;
  check(!!back.got && bg.relayTried && (bg.draftInFolder || saidOnScreen),
    "tf4 A back after B: A's own unsent edit stays A's, or its set-aside is said on screen (" + brief(Object.assign({}, bg, { pageShowsForRow: page.shown, pageShowsForAsideAlone: pageAside.shown, pageToldShellSaid: pageAside.said })).slice(0, 700) + ")");

  const on = await pageSays({ shown: true, line: "on", on: true, say: "on" });
  check(on.shown.length === 1 && /follow you/.test(on.shown[0]) && on.said === 1,
    "tf4s THE CONTROL for the page: the same function puts a line the shell hands it on screen, and tells the shell it was said (" + brief(on) + ")");
} catch (e) {
  check(false, "the file threw: " + (e && e.stack ? e.stack.split("\n").slice(0, 3).join(" / ") : e));
}

try { fs.rmSync(WORK, { recursive: true, force: true }); } catch { /* a temp folder */ }
console.log("#counts checks=" + asserted + " skipped=0 failed=" + failed + " expected=" + EXPECTED);
if (asserted < EXPECTED) {
  console.log("SUITE DID NOT COMPLETE: " + asserted + " of " + EXPECTED + " checks ran");
  process.exit(78);
}
console.log(failed ? "  RESULT: FAIL " + failed + " of " + asserted : "  RESULT: ok " + asserted + " check(s)");
process.exit(Math.min(failed, 63));
