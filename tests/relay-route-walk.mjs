/* EVERY RELAY ROUTE A PERSON'S STORE USES, WALKED: the shell's relayRequest, relayConnect and store relay calls sliced from shell/main.js,
 * under store.cjs, sync.cjs and channel.cjs, over relay/worker.mjs in memory, every request, answer and frame recorded; no canary in any
 * byte, each body, answer and stored row to its fields, blobs sealed, nothing sent where signinDoorAddressOk refuses; each plant red.
 *     node tests/relay-route-walk.mjs              the walk, its checks and the plants
 *     node tests/relay-route-walk.mjs --shapes     the walk once, printing every route's fields and every stored row's
 * Node builtins only, no window, nothing past loopback; one scratch folder, made and removed. */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import { createRequire } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";
import { shellText, fileOf } from "./shell-code.cjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const require = createRequire(import.meta.url);
const WORK = fs.mkdtempSync(path.join(os.tmpdir(), "relay-route-walk-"));
const PLANTS_OFF = process.env.ETIUDA_PLANTS === "off";
const SHAPES = process.argv.includes("--shapes");
const CHECKS = ["routes", "canary", "bodies", "answers", "sealed", "rows", "paths", "untrusted", "phases"];
const PLANTS_N = 6;
const EXPECTED = CHECKS.length + PLANTS_N;

let asserted = 0, failed = 0, skipped = 0;
function check(ok, line) {
  asserted++;
  if (ok) console.log("  ok   " + line);
  else { failed++; console.log("  FAIL " + line); }
}
function skip(line) { skipped++; console.log("  SKIP  " + line); }

const MIN = 60e3, DAY = 24 * 60 * MIN;
const T0 = Date.UTC(2026, 10, 16, 9);
const MARK = "6d".repeat(32);
const STORE_URL = "https://etiuda.dev/relay/v1";
const SPKI = Buffer.from("302a300506032b6570032100", "hex");
const sha = s => crypto.createHash("sha256").update(s).digest("hex");
const clone = o => (o === null || o === undefined ? o : JSON.parse(JSON.stringify(o)));
const keysOf = o => Object.keys(o || {}).sort().join(",");
const plain = o => !!o && typeof o === "object" && !Array.isArray(o);
const only = (o, allowed, need) => plain(o) && Object.keys(o).every(k => allowed.indexOf(k) >= 0) && (need || []).every(k => Object.prototype.hasOwnProperty.call(o, k));
const MAIN_FILE = path.join(ROOT, "shell", "main.js"), CHANNEL_FILE = path.join(ROOT, "shell", "relay", "channel.cjs"), BLOB_FILE = path.join(ROOT, "shell", "relay", "blob.cjs");

/* ---- the canaries: what a desk holds that must never leave it readable; invented, each with a label the output names in its place ---- */
const CANARY = {
  catalogText: "Brackwater ferry apology for the late lanterns",
  settingValue: "Quillon of the harbour desk",
  catalogName: "Brackwater lantern notices.ec",
  email: "wren.ashdown@harbour.invalid",
  sub: "Zq7XbP2mLw9sTc4VnR8yKd1HfG6jAe3U",
  displayName: "Wren Ashdown-Pellow",
  folderToken: "EwCFolder.9xJm2Qv7Lr4Ns8Tb1Wc6Yd3Ze5Ga0Hk",
  machinePath: "Q:\\Lanterns\\wharf-desk\\catalogs",
  hostName: "WHARF-LANTERN-07",
};
/* The machine's own, read at run time: the scratch folder the mirrors sit in, and this host's and user's names where long enough to mean something. */
function runtimeCanaries() {
  const out = { workPath: WORK };
  try { if (os.hostname().length >= 6) out.thisHost = os.hostname(); } catch { /* none */ }
  try { if (os.userInfo().username.length >= 6) out.thisUser = os.userInfo().username; } catch { /* none */ }
  return out;
}

let ST = null, SY = null, CH0 = null, BL = null, C = null, S = null, K = null, W = null, TEAM = null;
function keyPair() {
  const p = crypto.generateKeyPairSync("ed25519");
  const pub = p.publicKey.export({ type: "spki", format: "der" }).subarray(SPKI.length).toString("hex");
  const id = "k-" + sha(Buffer.from(pub, "hex")).slice(0, 16);
  return { id, pub, privateKey: p.privateKey };
}
const PKCS8 = Buffer.from("302e020100300506032b657004220420", "hex");
const sKey = seed => crypto.createPrivateKey({ key: Buffer.concat([PKCS8, Buffer.from(seed, "hex")]), format: "der", type: "pkcs8" });
const signWith = (privateKey, bytes) => crypto.sign(null, bytes, privateKey).toString("hex");

/* ---- the shell's own relay calls, sliced from shell/main.js (a copy's text where a plant changes it) and run over the stand-ins handed ---- */
const SLICED = ["canonJson", "teamChannelOf", "signinDoorAddressOk", "relayRequest", "relayConnect", "relaySocket", "storeLeadSign", "storeCreateBytes",
  "storeRelayAt", "storeRelayPost", "storeRelayCreate", "storeRelayRenew", "storeRelayEnrol", "storeRelayWhole", "storeRelayLeave"];
const CONSTS = ["STORE_PKCS8", "DOOR_RELAYS"];
function sliceMain(whole) {
  const parts = [];
  for (const name of CONSTS) {
    const head = new RegExp("\\nconst " + name + " = [^\\n]*\\n");
    const m = head.exec(fileOf(whole, t => head.test(t), "const " + name));
    if (!m) throw new Error("shell/main.js names no const " + name);
    parts.push(m[0].slice(1));
  }
  for (const name of SLICED) {
    const src = fileOf(whole, t => t.indexOf("\nfunction " + name + "(") >= 0 || t.indexOf("\nasync function " + name + "(") >= 0, "function " + name);
    let at = src.indexOf("\nfunction " + name + "(");
    if (at < 0) at = src.indexOf("\nasync function " + name + "(");
    const end = at < 0 ? -1 : src.indexOf("\n}\n", at);
    if (end < 0) throw new Error("shell/main.js names no function " + name);
    parts.push(src.slice(at + 1, end + 2));
  }
  return parts.join("\n");
}
const STANDS = ["fetch", "net", "deskFetch", "WebSocket", "session", "proxyNet", "crypto", "Buffer", "StoreLib", "signinSign", "SIGNIN_DESK_PACKED", "Date", "storeAccess", "signinState"];
function shellOf(text, stands) {
  const fn = new Function(...STANDS, text + "\nreturn { signinDoorAddressOk, relayRequest, relayConnect, storeRelayAt, storeRelayCreate, storeRelayRenew, storeRelayEnrol, storeRelayWhole, storeRelayLeave };");
  return fn(...STANDS.map(n => stands[n]));
}

/* ---- the world: the relay in memory, the licence service and each person's folder standing in, and the record of every byte ---- */
function worldOf(variant) {
  const R = S.relayEnv({ roots: K.ROOTS });
  R.clock.now = T0;
  const w = { R, variant, traffic: [], foreign: [], phase: "start", phases: {}, grants: new Set(), certs: new Set(), folderTexts: [], desks: [], pings: [], rows: new Map(), root: path.join(WORK, "w" + crypto.randomBytes(4).toString("hex"), "Lantern Wharf desk") };
  fs.mkdirSync(w.root, { recursive: true });
  return w;
}
const via = (at, may) => K.delegationFor(at, { fields: { may } });
/* The licence service: the store's grant and one-day store certificates, as tests/desk-sync.mjs stands it in; a store ended by its notice. */
async function service(w, rt, sPub) {
  const now = w.R.clock.now;
  const g = { kind: "etiuda-store-grant", format: 1, lead: sPub, mark: MARK, issued: now, until: now + 30 * DAY, paid: true, via: via(now, ["licence", "relay-grant"]),
    sig: { alg: "ed25519", keyId: K.DELEGATE.id, value: "" } };
  g.sig.value = signWith(K.DELEGATE.privateKey, C.grantBytes(g));
  w.grants.add(C.canon(g));
  return { grant: g, cert: deskPub => {
    const c = { kind: "etiuda-store-certificate", format: 1, desk: deskPub, mark: MARK, issued: now, until: now + DAY, via: via(now, ["licence"]), sig: { alg: "Ed25519", keyId: K.DELEGATE.id, value: "" } };
    c.sig.value = signWith(K.DELEGATE.privateKey, C.storeCertBytes(c));
    w.certs.add(C.canon(c));
    return c;
  } };
}
/* The service's own calls to the relay (a store ended, the fillers of the cap) are the harness's, never recorded as the desk's. */
async function harnessCall(w, method, p, json) {
  const res = await W.fetch(new Request(STORE_URL + p, { method, headers: { "content-type": "application/json" }, body: json === undefined ? undefined : JSON.stringify(json), duplex: "half" }), w.R.env);
  return { status: res.status, json: await res.json().catch(() => null) };
}
async function serviceEnds(w, rt) {
  const now = w.R.clock.now;
  const n = { kind: "etiuda-service-notice", format: 1, what: "store-end", rt, mark: MARK, issued: now, via: via(now, ["licence", "relay-grant"]), sig: { alg: "ed25519", keyId: K.DELEGATE.id, value: "" } };
  n.sig.value = signWith(K.DELEGATE.privateKey, C.noticeBytes(n));
  return harnessCall(w, "POST", "/t/" + rt + "/notice", { notice: n });
}
/* OneDrive's App Folder, as tests/desk-sync.mjs stands it in; every text written is kept, so each store's K and S become canaries. */
function folderOf(w) {
  const f = { text: null };
  f.ask = async (method, url, headers, body) => {
    const json = (status, o) => ({ status, bytes: Buffer.from(JSON.stringify(o)) });
    if (!/^Bearer \S+$/.test(String(headers && headers.authorization))) return json(401, { error: { code: "InvalidAuthenticationToken" } });
    if (method === "GET" && url === ST.GRAPH) return json(200, { id: "approot" });
    const file = ST.GRAPH + ":/" + ST.KEY_FILE + ":/content";
    if (method === "GET" && url === file) return f.text === null ? json(404, { error: { code: "itemNotFound" } }) : { status: 200, bytes: Buffer.from(f.text) };
    if (method === "PUT" && url.startsWith(file)) {
      if (/conflictBehavior=fail$/.test(url) && f.text !== null) return json(409, { error: { code: "nameAlreadyExists" } });
      const was = f.text;
      f.text = Buffer.from(body).toString("utf8");
      w.folderTexts.push(f.text);
      return json(was === null ? 201 : 200, { id: "f" });
    }
    return json(400, { error: { code: "invalidRequest" } });
  };
  return f;
}

/* ---- the record: the fetch and the WebSocket the shell's slice is handed, the relay reached in memory and every byte kept ---- */
const routeOf = (method, pathname) => TEAM.routeOf(method, pathname) || null;
function recorder(w, label) {
  async function fetchRec(url, init, socket) {
    const u = new URL(String(url)), method = (init && init.method) || "GET";
    const headers = {};
    for (const [k, v] of Object.entries((init && init.headers) || {})) headers[k.toLowerCase()] = String(v);
    const body = init && init.body ? Buffer.from(init.body) : null;
    const hit = u.host === "etiuda.dev" ? routeOf(method, u.pathname) : null;
    const req = { kind: "req", desk: label, phase: w.phase, method, url: String(url), headers, body, route: hit ? hit.what : "", rt: hit ? hit.rt : "",
      init: Object.keys(init || {}).sort(), credentials: init && init.credentials, socket: !!socket };
    w.traffic.push(req);
    if (u.host !== "etiuda.dev") { w.foreign.push(req); throw new TypeError("fetch failed"); }
    const send = Object.assign({}, headers, socket ? { upgrade: "websocket" } : {});
    const res = await W.fetch(new Request(String(url), { method, headers: send, body: body || undefined, duplex: "half" }), w.R.env);
    const bytes = Buffer.from(await res.arrayBuffer()), rh = {};
    res.headers.forEach((v, k) => { rh[k] = v; });
    w.traffic.push({ kind: "res", desk: label, phase: w.phase, req, status: res.status, headers: rh, body: bytes, route: req.route });
    return new Response(res.status === 200 && !bytes.length && socket ? null : bytes, { status: res.status, headers: res.headers });
  }
  /* The runtime's socket: its upgrade asked of the relay's socket route, the stand-in hub's socket hooked so each frame both ways is kept. */
  class WebSocket {
    constructor(url, opts) {
      this.readyState = 0;
      this.url = String(url);
      const rt = (/\/t\/([0-9a-f]{32})\/socket$/.exec(this.url) || [])[1];
      fetchRec(this.url.replace(/^wss:/, "https:"), { method: "GET", headers: Object.assign({}, opts && opts.headers) }, true).then(res => {
        const id = res.status === 200 ? res.headers.get("x-stand-in-socket") : null;
        const ws = id ? w.R.socket(rt, id) : null;
        if (!ws) { this.readyState = 3; setImmediate(() => this.onclose && this.onclose()); return; }
        this.ws = ws; this.rt = rt;
        const send = ws.send, close = ws.close;
        ws.send = m => { send.call(ws, m); w.traffic.push({ kind: "frame-in", desk: label, phase: w.phase, body: Buffer.from(String(m)), route: "socket" }); setImmediate(() => this.onmessage && this.onmessage({ data: String(m) })); };
        ws.close = (code, why) => {
          if (ws.closed) return;
          close.call(ws, code, why);
          w.traffic.push({ kind: "frame-in", desk: label, phase: w.phase, body: Buffer.from(JSON.stringify({ close: code, reason: String(why || "") })), route: "socket", close: true });
          this.readyState = 3;
          setImmediate(() => this.onclose && this.onclose());
        };
        this.readyState = 1;
        setImmediate(() => this.onopen && this.onopen());
      }, () => { this.readyState = 3; setImmediate(() => this.onclose && this.onclose()); });
    }
    send(t) {
      w.traffic.push({ kind: "frame-out", desk: label, phase: w.phase, body: Buffer.from(String(t)), route: "socket" });
      if (this.ws && !this.ws.closed) w.R.object(this.rt).webSocketMessage(this.ws, String(t));
    }
    close() { if (this.ws && !this.ws.closed) this.ws.close(1000, ""); }
  }
  return { fetch: fetchRec, WebSocket };
}

/* ---- a computer of the person: its key, its desk (canaries in keys that follow and keys that never do), its slice of the shell, its sync ---- */
function deskOf(w, label, folder) {
  const me = keyPair(), rec = recorder(w, label);
  const stands = {
    fetch: rec.fetch, net: undefined, deskFetch: rec.fetch, WebSocket: rec.WebSocket, session: undefined, proxyNet: undefined, crypto, Buffer,
    StoreLib: () => ST, signinSign: bytes => signWith(me.privateKey, bytes), SIGNIN_DESK_PACKED: true, Date: { now: () => w.R.clock.now },
    storeAccess: { token: CANARY.folderToken, who: "microsoft:" + CANARY.sub },
    signinState: () => ({ held: { provider: "microsoft", email: CANARY.email, sub: CANARY.sub, name: CANARY.displayName } }),
  };
  const shell = shellOf(w.variant.mainText, stands);
  const shellMe = { id: me.id, key: me.pub };
  const desk = {
    keys: {
      eAgent: CANARY.settingValue, eTheme: "dark", eUiLang: "en",
      "e3f9a1~Pack": JSON.stringify({ overrides: { c1: { t: CANARY.catalogText } }, notes: { c2: CANARY.displayName + " " + CANARY.email } }),
      eSigninHeld: JSON.stringify({ email: CANARY.email, sub: CANARY.sub, name: CANARY.displayName }),
      eCatalogFolder: CANARY.machinePath, eHostSeen: CANARY.hostName, eFolderAccess: CANARY.folderToken,
    },
    files: { [CANARY.catalogName]: JSON.stringify({ kind: "etiuda-catalog", format: 2, id: "lanterns", cards: [{ id: "c1", t: { en: CANARY.catalogText + " " + CANARY.hostName } }] }) },
  };
  const CH = w.variant.CH;
  const st = { made: "", removed: "", listed: "", away: { rt: "", word: "" } }, sealed = { keys: null };
  const dir = path.join(w.root, label);
  let syncState = null, heldNow = [], removedTold = 0;
  const sync = SY.createStoreSync({
    me: { id: me.id, pub: me.pub, privateKey: me.privateKey }, mirrorRoot: dir,
    channel: opts => CH.createChannel(Object.assign(opts, { request: shell.relayRequest, connect: shell.relayConnect, clock: () => w.R.clock.now, watch: false, pollMs: 1e9,
      onRemoved: () => { removedTold++; st.away = { rt: sync.state().rt, word: "left" }; }, say: l => { if (process.env.WALK_SAY) console.log("   say " + label + ": " + l); } })),
    io: m => CH.diskIO(m), load: () => syncState, save: s => { syncState = clone(s); },
    local: () => { heldNow = []; return SY.localItems(desk.keys, desk.files, heldNow); }, held: () => heldNow, pristine: () => [],
    /* The note of a place still owed and the word that it is whole, as the shell hands them (storeAwayNow, storeAway, storeRelayWhole). */
    away: rt => (st.away.rt === rt ? st.away.word : ""), awayKept: (rt, word) => { st.away = { rt, word }; }, whole: k => shell.storeRelayWhole(k, shellMe),
    apply: (patch, copies) => { for (const item of Object.keys(patch)) { const at = item.slice(2), box = item.startsWith("k:") ? desk.keys : desk.files; if (patch[item] === null) delete box[at]; else box[at] = patch[item]; } return []; },
    pubOf: ST.pubOf, canonBytes: CH.signedBytes, now: () => w.R.clock.now,
  });
  const self = {
    label, me, desk, shell, sync, sealed, st, removed: () => removedTold,
    /* One look as storeLookRun makes it, and its answer kept and handed to the sync as storeSettle does. */
    async look(fresh) {
      const io = { folder: ST.folderFor("microsoft", { ask: folder.ask, token: () => CANARY.folderToken }), local: () => sealed.keys, keep: k => { sealed.keys = clone(k); },
        grant: async (rt, sPub) => { const g = await service(w, rt, sPub); return { grant: g.grant, store: g.cert(me.pub) }; },
        relay: { create: (k, g) => shell.storeRelayCreate(k, g), renew: (k, g) => shell.storeRelayRenew(k, g), enrol: (k, cert, on) => shell.storeRelayEnrol(k, cert, shellMe, on) },
        me: { id: me.id, pub: me.pub, desk: me.id }, url: STORE_URL, rand: n => crypto.randomBytes(n), fresh: fresh === true, made: st.made, removed: st.removed, listed: st.listed };
      const look = await ST.storeLook(io);
      st.made = (look.state === "paused" || look.state === "unavailable") && look.made === true && look.keys ? look.keys.rt : look.state === "on" ? "" : st.made;
      st.removed = look.state === "paused" && typeof look.removed === "string" ? look.removed : look.state === "on" ? "" : st.removed;
      if (look.state === "on" && typeof look.listed === "string") st.listed = look.listed;
      sync.turn(look);
      self.last = look;
      return look;
    },
    async cycle() { const ch = sync.channel(); if (!ch) return; ch.kick(); await ch.idle(); },
    async leave() { const keys = sealed.keys; await self.stop(); return ST.storeLeave({ keys, relay: { leave: k => shell.storeRelayLeave(k, shellMe) } }); },
    async stop() { const ch = sync.channel(); sync.stop(); if (ch) await ch.idle(); },
  };
  w.desks.push(self);
  return self;
}
const turnOff = async () => { for (let i = 0; i < 5; i++) await new Promise(r => setImmediate(r)); };
async function settle(w, ...cs) {
  for (let i = 0; i < 4; i++) for (const c of cs) { w.R.clock.now += 1000; c.sync.merge(); await c.cycle(); c.sync.merge(); await turnOff(); }
}
/* The ping timer each live socket keeps (channel.cjs PING_MS), fired once as its interval would. */
function firePings(w) { for (const p of w.pings) if (!p.cleared) { try { p.fn(); } catch { /* the close says it */ } } }
const sentBy = (w, label) => w.traffic.filter(t => t.desk === label && (t.kind === "req" || t.kind === "frame-out")).length;

/* ---- THE WALK ---- */
async function walk(variant) {
  const w = worldOf(variant);
  const realSet = global.setInterval, realClear = global.clearInterval;
  global.setInterval = (fn, ms, ...rest) => { const h = realSet(fn, ms, ...rest); if (ms === 30e3) w.pings.push({ fn, h }); return h; };
  global.clearInterval = h => { for (const p of w.pings) if (p.h === h) p.cleared = true; return realClear(h); };
  try {
    const home = folderOf(w);
    const a = deskOf(w, "a", home), b = deskOf(w, "b", home), c = deskOf(w, "c", home);
    const P = w.phases;
    /* A look: the first computer makes the store; the second joins it; the first takes the list again; edits, both ways, a ping each. */
    w.phase = "look";
    P.lookA = (await a.look()).state;
    P.lookB = (await b.look()).state;
    await a.look();
    await settle(w, a, b);
    a.desk.keys.eAgent = CANARY.settingValue + " at noon";
    b.desk.files["Second " + CANARY.catalogName] = JSON.stringify({ kind: "etiuda-catalog", format: 2, id: "second", cards: [{ id: "c9", t: { en: CANARY.catalogText } }] });
    await settle(w, a, b);
    firePings(w);
    await turnOff();
    P.followed = a.desk.files["Second " + CANARY.catalogName] !== undefined && b.desk.keys.eAgent === CANARY.settingValue + " at noon";
    /* On: the person turns sync on here on the second computer, which enrols saying so. */
    snap(w);
    w.phase = "on";
    P.onB = (await b.look(true)).state;
    /* The cap: two days on, the first computer looks; 62 more computers enrol (the harness, as other computers of the person would); a
       third computer turned on takes the 65th place, and the one longest without use, the second, is taken off. */
    snap(w);
    w.phase = "cap";
    w.R.clock.now += 2 * DAY + MIN;
    await a.look();
    const keys = ST.keyRead(home.text);
    for (let i = 0; i < 62; i++) {
      const f = keyPair(), t = w.R.clock.now, key = { id: f.id, pub: f.pub, desk: f.id }, bytes = ST.enrolBytes(keys.rt, t, key, false);
      const g = await service(w, keys.rt, ST.pubOf(keys.s));
      await harnessCall(w, "POST", "/t/" + keys.rt + "/enrol", { key, t, sig: signWith(sKey(keys.s), bytes), mine: signWith(f.privateKey, bytes), seat: g.cert(f.pub) });
    }
    P.lookC = (await c.look(true)).state;
    await settle(w, a, c);
    await b.cycle();
    await turnOff();
    P.capB = (await b.look()).why || "";
    const bBefore = sentBy(w, "b");
    P.capBAgain = (await b.look()).why || "";
    P.capQuiet = sentBy(w, "b") === bBefore;
    /* This computer off: the third computer leaves by itself. */
    snap(w);
    w.phase = "off-here";
    const left = await c.leave();
    P.left = left.ok === true && !w.R.stores.get(keys.rt).get("dev:" + c.me.id);
    /* Turn off everywhere, from the first computer: the service ends the store (its notice) and the folder holds the ended mark. The next
       look turns off and asks the relay nothing; the person's On makes a new store over the mark, and the first computer fills it. */
    w.phase = "everywhere";
    await a.stop();
    snap(w);
    P.noticed = (await serviceEnds(w, keys.rt)).status === 200;
    home.text = ST.endedText(keys.rt);
    const aBefore = sentBy(w, "a");
    P.ended = (await a.look()).state;
    P.endedQuiet = sentBy(w, "a") === aBefore;
    P.anew = (await a.look(true)).state;
    P.anewRt = a.last && a.last.keys && a.last.keys.rt !== keys.rt;
    a.desk.keys.eAgent = CANARY.settingValue + " again";
    await settle(w, a);
    /* A sign-out: the sync stops; then time passes, the pings' timers and a cycle are asked, and nothing at all is sent. */
    snap(w);
    w.phase = "sign-out";
    await a.stop();
    const aOut = sentBy(w, "a");
    w.R.clock.now += 10 * MIN;
    firePings(w);
    await a.cycle();
    await turnOff();
    P.outQuiet = sentBy(w, "a") === aOut;
    /* A key file naming a relay this build does not trust: the look asks it nothing, and nor do the store's calls asked of it directly. */
    w.phase = "untrusted";
    const ADDRS = ["https://relay.example.test/relay/v1", "https://etiuda.dev.example.net/relay/v1", "https://etiuda.dev/relay-staging/v1", "https://etiuda.dev/relay/v2"];
    P.untrustedStates = [];
    for (const url of ADDRS) {
      const own = folderOf(w), d = deskOf(w, "d" + P.untrustedStates.length, own);
      const k = ST.freshKeys(n => crypto.randomBytes(n), url);
      own.text = ST.keyText(k);
      w.folderTexts.push(own.text);
      P.untrustedStates.push((await d.look()).state);
      const g = await service(w, k.rt, ST.pubOf(k.s));
      await d.shell.storeRelayCreate(k, g.grant);
      await d.shell.storeRelayRenew(k, g.grant);
      await d.shell.storeRelayEnrol(k, g.cert(d.me.pub), { id: d.me.id, key: d.me.pub }, true);
      await d.shell.storeRelayLeave(k, { id: d.me.id, key: d.me.pub });
    }
    P.untrustedSent = w.traffic.filter(t => t.kind === "req" && /^d\d$/.test(t.desk)).length;
    for (const d of w.desks) await d.stop();
    await turnOff();
    snap(w);
  } finally {
    global.setInterval = realSet;
    global.clearInterval = realClear;
  }
  return w;
}

/* ---- the reading: every check over what the walk recorded ---- */
function formsOf(label, bytes) {
  const out = [{ label, how: "plain", bytes }];
  out.push({ label, how: "hex", text: bytes.toString("hex") }, { label, how: "HEX", text: bytes.toString("hex").toUpperCase() });
  const u16 = Buffer.from(bytes.toString("utf8"), "utf16le");
  out.push({ label, how: "utf-16le", bytes: u16 }, { label, how: "utf-16be", bytes: Buffer.from(u16).swap16() });
  if (bytes.length >= 8) for (let k = 0; k < 3; k++) {
    const enc = Buffer.concat([Buffer.alloc(k), bytes]), from = Math.ceil((8 * k) / 6), to = Math.floor((8 * (k + bytes.length)) / 6);
    out.push({ label, how: "base64", text: enc.toString("base64").slice(from, to) }, { label, how: "base64url", text: enc.toString("base64url").slice(from, to) });
  }
  const s = bytes.toString("utf8"), esc = JSON.stringify(s).slice(1, -1);
  if (esc !== s) out.push({ label, how: "json", bytes: Buffer.from(esc) });
  if (encodeURIComponent(s) !== s) out.push({ label, how: "url", bytes: Buffer.from(encodeURIComponent(s)) });
  return out;
}
function canaryForms(w) {
  const forms = [];
  const all = Object.assign({}, CANARY, runtimeCanaries());
  for (const [label, v] of Object.entries(all)) {
    forms.push(...formsOf(label, Buffer.from(v, "utf8")));
    if (label === "machinePath" || label === "workPath") forms.push(...formsOf(label, Buffer.from(v.replace(/\\/g, "/"), "utf8")));
  }
  /* Each store's K and S, as the folder holds them (hex) and as their bytes. */
  const seen = new Set();
  for (const text of w.folderTexts) {
    const k = ST.keyRead(text);
    if (!k) continue;
    for (const [label, hex] of [["K", k.k], ["S", k.s]]) {
      if (seen.has(hex)) continue;
      seen.add(hex);
      forms.push(...formsOf(label, Buffer.from(hex, "utf8")), ...formsOf(label + " bytes", Buffer.from(hex, "hex")));
    }
  }
  return forms;
}
/* Every byte a record holds, as one buffer: its address, its header lines, its body. */
function bytesOfRecord(t) {
  const head = t.kind === "req" ? t.method + " " + t.url + "\n" : t.kind === "res" ? String(t.status) + "\n" : "";
  const hl = Object.entries(t.headers || {}).map(([k, v]) => k + ": " + v + "\n").join("");
  return Buffer.concat([Buffer.from(head + hl, "utf8"), t.body || Buffer.alloc(0)]);
}
function findCanary(forms, hay) {
  const text = hay.toString("latin1");
  for (const f of forms) {
    if (f.bytes ? f.bytes.length && hay.indexOf(f.bytes) >= 0 : f.text.length >= 8 && text.indexOf(f.text) >= 0) return f.label + " (" + f.how + ")";
  }
  return "";
}
function entropy(buf) {
  const n = new Array(256).fill(0);
  for (const x of buf) n[x]++;
  let h = 0, chi = 0;
  const e = buf.length / 256;
  for (const c of n) { if (c) h -= (c / buf.length) * Math.log2(c / buf.length); chi += ((c - e) * (c - e)) / e; }
  return { h, chi };
}
const PLAIN_MARKS = ["\"kind\"", "etiuda", "desks/", "sync.json", ".ec\"", "\"items\""];
/* A sealed blob's bytes: a size step of the frame (4096 doubling) and the 16-byte tag, no plaintext mark, and random to the eye of a
   byte count (entropy above 7.8 bits a byte, chi-square of 256 bins under 400). */
function sealedWhy(bytes) {
  const step = bytes.length - 16;
  if (step < 4096 || (step & (step - 1)) !== 0) return "length " + bytes.length + " is no sealed size";
  const mark = PLAIN_MARKS.find(m => bytes.indexOf(Buffer.from(m)) >= 0);
  if (mark) return "carries " + JSON.stringify(mark);
  const { h, chi } = entropy(bytes);
  if (h < 7.8 || chi > 400) return "not random: entropy " + h.toFixed(3) + ", chi-square " + chi.toFixed(0);
  return "";
}
const jsonOf = buf => { try { return JSON.parse(Buffer.from(buf || []).toString("utf8")); } catch { return undefined; } };
const metaOf = h => { try { return JSON.parse(Buffer.from(String(h), "base64url").toString("utf8")); } catch { return null; } };
const LAPSE = ["state", "until", "readOnly", "swept"];
const META_OUT = ["v", "id", "supersedes", "epoch", "writer", "counter", "del", "sig", "nonce", "place", "channel", "pub"];
const META_IN = ["v", "id", "supersedes", "epoch", "writer", "counter", "del", "size", "sig", "nonce", "pub", "place", "box"];
const HEX = n => new RegExp("^[0-9a-f]{" + n + "}$");
/* THE ROUTES' FIELDS: each body the desk sends, by route, exactly; a grant or a certificate is the one the service issued, byte for byte. */
function bodyWhy(w, t) {
  const j = t.body ? jsonOf(t.body) : undefined, issuedGrant = g => w.grants.has(C.canon(g)), issuedCert = c => w.certs.has(C.canon(c));
  switch (t.route) {
    case "teams": return only(j, ["rt", "lead", "t", "grant", "sig"], ["rt", "lead", "t", "grant", "sig"]) && only(j.lead, ["keyId", "pub"], ["keyId", "pub"]) && issuedGrant(j.grant) ? "" : "create " + keysOf(j);
    case "grant": return only(j, ["grant"], ["grant"]) && issuedGrant(j.grant) ? "" : "renew " + keysOf(j);
    case "enrol": return only(j, ["key", "t", "sig", "mine", "seat", "on"], ["key", "t", "sig", "mine", "seat"]) && only(j.key, ["id", "pub", "desk"], ["id", "pub", "desk"])
      && (j.on === undefined || j.on === true) && issuedCert(j.seat) ? "" : "enrol " + keysOf(j) + (j && j.seat && !issuedCert(j.seat) ? ", a certificate not as issued: " + keysOf(j.seat) : "");
    case "leave": return only(j, ["key", "pub", "t", "sig", "rev"], ["key", "pub", "t", "sig"]) ? "" : "leave " + keysOf(j);
    case "whole": return only(j, ["key", "pub", "t", "sig"], ["key", "pub", "t", "sig"]) ? "" : "whole " + keysOf(j);
    case "hello": return plain(j) && !Object.keys(j).length ? "" : "hello " + keysOf(j);
    case "session": return only(j, ["challenge", "key", "pub", "sig", "seat", "withdraw"], ["challenge", "key", "pub", "sig"]) && (j.seat === undefined || issuedCert(j.seat))
      && (j.withdraw === undefined || j.withdraw === true) ? "" : "session " + keysOf(j);
    case "b": if (t.method === "GET") return t.body && t.body.length ? "a blob GET with a body" : "";
      { const m = metaOf(t.headers["etiuda-blob"]);
        if (!only(m, META_OUT, ["v", "id", "epoch", "writer", "counter", "del", "sig", "nonce", "place"]) || !C.parseMeta(t.headers["etiuda-blob"])) return "blob meta " + keysOf(m);
        return m.id === t.url.slice(-32) ? "" : "blob meta names another id"; }
    case "since": case "socket": return t.body && t.body.length ? t.route + " with a body" : "";
    default: return "a route the walk does not judge: " + t.route;
  }
}
function answerWhy(t) {
  const j = jsonOf(t.body);
  if (t.status !== 200) return t.route === "b" && t.req.method === "GET" && t.status === 404 && !t.body.length ? "" : only(j, ["error", "said", "floor"], ["error"]) ? "" : t.route + " refusal " + keysOf(j);
  switch (t.route) {
    case "teams": return only(j, ["rt"], ["rt"]) ? "" : "create " + keysOf(j);
    case "grant": return only(j, ["ok", "lapse"], ["ok"]) && (j.lapse === undefined || only(j.lapse, LAPSE)) ? "" : "renew " + keysOf(j);
    case "enrol": return only(j, ["ok", "rev", "keys"], ["ok", "rev", "keys"]) && Array.isArray(j.keys) && j.keys.every(k => only(k, ["id", "pub", "desk", "t", "sig", "on", "back"], ["id", "pub", "desk"])) ? "" : "enrol " + keysOf(j);
    case "leave": return only(j, ["ok"], ["ok"]) ? "" : "leave " + keysOf(j);
    case "whole": return only(j, ["ok", "rev"], ["ok", "rev"]) ? "" : "whole " + keysOf(j);
    case "hello": return only(j, ["challenge", "until"], ["challenge", "until"]) ? "" : "hello " + keysOf(j);
    case "session": return only(j, ["session", "until", "lapse", "invite", "made", "door"], ["session", "until"]) && (j.lapse === undefined || only(j.lapse, LAPSE)) ? "" : "session " + keysOf(j);
    case "since": { const lh = t.headers["etiuda-lapse"];
      if (lh && !only(metaOf(lh), LAPSE)) return "since lapse " + keysOf(metaOf(lh));
      return Array.isArray(j) && j.every(x => only(x, ["seq", "meta"], ["seq", "meta"]) && only(x.meta, META_IN)) ? "" : "since items"; }
    case "b": if (t.req.method === "PUT") return only(j, ["seq", "id"], ["seq", "id"]) ? "" : "put answer " + keysOf(j);
      return only(metaOf(t.headers["etiuda-blob"]), META_IN) ? "" : "blob meta " + keysOf(metaOf(t.headers["etiuda-blob"]));
    case "socket": return t.body.length ? "socket answer with a body" : "";
    default: return "a route the walk does not judge: " + t.route;
  }
}
const OUT_HEADERS = { "content-type": /^application\/(json|octet-stream)$/, authorization: /^Bearer [0-9a-f]{16,128}$/, "etiuda-blob": /^[A-Za-z0-9_-]+$/ };
const IN_HEADERS = ["content-type", "cache-control", "etiuda-lapse", "etiuda-blob", "x-stand-in-socket"];
const PATH_RE = /^\/relay\/v1\/(?:teams|t\/[0-9a-f]{32}\/(?:enrol|leave|whole|grant|hello|session|socket|since\/\d{1,16}|b\/[0-9a-f]{32}))$/;
/* THE STORED ROWS, by kind: what the relay keeps of a person's store, field by field (an object's fields; a scalar's type), read from
   relay/core.cjs's writes; a kind not named here fails. `secret` is the relay's own, under which it keeps the person's mark as a keyed hash. */
const ROWS = {
  "team": ["rt", "lead", "epoch", "until", "paid", "paidUntil", "made", "secret", "store", "storeAt", "ended"],
  "dev:": ["pub", "desk", "t", "sig", "on", "at", "back"], "gone:": ["pub", "desk", "t", "sig", "on", "at", "back", "ord", "cap", "by"],
  "ses:": ["key", "inv", "bound", "until", "seat", "withdraw", "removed"], "chu:": ["at", "inv", "key", "door"],
  "blob:": ["seq", "id", "supersedes", "epoch", "writer", "counter", "del", "size", "sig", "nonce", "place", "pub", "box", "obj", "at"],
  "tomb:": ["writer", "why", "until"], "held:": ["seq", "id", "supersedes", "epoch", "writer", "counter", "del", "size", "sig", "nonce", "place", "pub", "box", "obj", "at", "heldUntil", "heldLeft"],
  "lead": ["leadKey", "rts"],
  "day:": "day", "day0": "day", "seq:": "id", "grantKey": "hex", "swept": "swept", "rate:": "times", "counters": "counts", "kx:": "mark", "put:": "number", "orphan:": "number",
  "blobs": "number", "bytes": "number", "listrev": "number", "devrev": "number", "seq": "number", "ord": "number", "sweptAt": "number",
};
const kindOf = key => Object.keys(ROWS).find(p => (p.endsWith(":") ? key.startsWith(p) : key === p));
function rowWhy(key, value) {
  const kind = kindOf(key);
  if (kind === undefined) return "a row of no known kind, " + key.replace(/[0-9a-f]{16,}/g, "<hex>");
  const rule = ROWS[kind];
  const fine = Array.isArray(rule) ? plain(value) && Object.keys(value).every(k => rule.indexOf(k) >= 0) && (kind !== "team" || only(value.lead, ["keyId", "pub"]))
    : rule === "number" ? Number.isFinite(value) : rule === "day" ? typeof value === "string" && /^[0-9-]{1,16}$/.test(value)
    : rule === "id" ? typeof value === "string" && HEX(32).test(value) : rule === "hex" ? typeof value === "string" && /^[0-9a-f]{0,128}$/.test(value)
    : rule === "times" ? Array.isArray(value) && value.every(Number.isFinite) : rule === "swept" ? value === "ended" || (typeof value === "string" && HEX(64).test(value)) : rule === "mark" ? ["del", "to", "tomb", "held"].indexOf(value) >= 0
    : plain(value) && Object.entries(value).every(([k, v]) => /^c\nk-[0-9a-f]{16}\n\d+$/.test(k) && Number.isFinite(v));
  return fine ? "" : kind + " holds " + (plain(value) ? keysOf(value) : typeof value);
}
/* Every row the relay holds now, kept at each phase's end, so a store swept later is still read. */
function snap(w) {
  for (const [name, store] of w.R.stores) for (const [k, v] of store.dump()) w.rows.set(name.replace(/^lead:.*/, "lead:") + " " + k + " " + v, { name, k, v });
}

function assess(w) {
  const out = {};
  const reqs = w.traffic.filter(t => t.kind === "req"), ress = w.traffic.filter(t => t.kind === "res"), frames = w.traffic.filter(t => t.kind.startsWith("frame"));
  const P = w.phases;
  /* routes: the desk asks exactly the routes a person's store uses, and nothing outside the relay's own table. */
  const seen = new Set(reqs.filter(t => t.route).map(t => t.route + (t.route === "b" ? " " + t.method : "")));
  const want = ["teams", "grant", "enrol", "leave", "whole", "hello", "session", "socket", "since", "b GET", "b PUT"];
  const stray = reqs.filter(t => !t.route).map(t => t.method + " " + t.url);
  out.routes = { ok: want.every(r => seen.has(r)) && [...seen].every(r => want.indexOf(r) >= 0) && !stray.length,
    detail: "asked " + [...seen].sort().join(", ") + (stray.length ? "; outside the table " + stray.length : "") + "; not asked " + want.filter(r => !seen.has(r)).join(", ") };
  /* canary: no canary in any byte of any request, answer or frame, in any of its encodings. */
  const forms = canaryForms(w), hits = [];
  for (const t of w.traffic) { const hit = findCanary(forms, bytesOfRecord(t)); if (hit) hits.push(t.kind + " " + (t.route || t.url || "") + " (" + t.desk + ", " + t.phase + "): " + hit); }
  out.canary = { ok: !hits.length, detail: w.traffic.length + " records read against " + new Set(forms.map(f => f.label)).size + " canaries in " + forms.length + " forms" + (hits.length ? "; " + hits.length + " hit(s), the first " + hits[0] : "") };
  /* bodies: each request's body to its route's fields, and the fetch's own options. */
  const bad = [];
  for (const t of reqs) {
    const why = t.route ? bodyWhy(w, t) : "";
    if (why) bad.push(why);
    if (t.init.join(",") !== "body,cache,credentials,headers,method,redirect" && !t.socket) bad.push("fetch options " + t.init.join(","));
    if (!t.socket && t.credentials !== "omit") bad.push("credentials " + t.credentials);
  }
  for (const f of frames.filter(x => x.kind === "frame-out")) { const j = jsonOf(f.body); if (!only(j, ["type"], ["type"]) || j.type !== "ping") bad.push("a frame sent " + keysOf(j)); }
  out.bodies = { ok: !bad.length, detail: reqs.length + " requests and " + frames.filter(x => x.kind === "frame-out").length + " frames sent" + (bad.length ? "; " + bad.length + " off their route's fields, the first: " + bad[0] : "") };
  /* answers: each answer to its route's fields, and each frame received. */
  const badIn = [];
  for (const t of ress) { const why = answerWhy(t); if (why) badIn.push(why); for (const h of Object.keys(t.headers)) if (IN_HEADERS.indexOf(h) < 0) badIn.push("answer header " + h); }
  for (const f of frames.filter(x => x.kind === "frame-in")) {
    const j = jsonOf(f.body);
    const fine = f.close ? only(j, ["close", "reason"]) && (j.reason === "" || Object.keys(BL.REASONS).concat(Object.values(BL.REASONS)).indexOf(j.reason) >= 0) : only(j, ["type", "seq", "id", "size"], ["type"]) && (j.type === "pong" || (j.type === "new" && HEX(32).test(j.id)));
    if (!fine) badIn.push("a frame received " + keysOf(j));
  }
  out.answers = { ok: !badIn.length, detail: ress.length + " answers and " + frames.filter(x => x.kind === "frame-in").length + " frames received" + (badIn.length ? "; the first off its fields: " + badIn[0] : "") };
  /* sealed: every blob body sent and received, and every object in the relay's bucket. */
  const blobs = reqs.filter(t => t.route === "b" && t.method === "PUT").map(t => ["PUT", t.body]).concat(ress.filter(t => t.route === "b" && t.req.method === "GET" && t.status === 200).map(t => ["GET", t.body]))
    .concat([...w.R.bucket.objects.values()].map(b => ["bucket", b]));
  const unsealed = blobs.map(([k, b]) => [k, sealedWhy(b)]).filter(x => x[1]);
  out.sealed = { ok: blobs.length > 0 && !unsealed.length, detail: blobs.length + " blob bodies (PUT, GET and the bucket's)" + (unsealed.length ? "; " + unsealed.length + " not sealed, the first (" + unsealed[0][0] + "): " + unsealed[0][1] : "") };
  /* rows: each row the relay keeps for the store, to its prefix's fields, and none holding a canary. */
  const rowBad = [], kinds = new Set();
  for (const { name, k, v } of w.rows.values()) {
    const key = name.startsWith("lead:") ? "lead" : k;
    kinds.add(kindOf(key) || "?");
    const why = rowWhy(key, JSON.parse(v));
    if (why) rowBad.push(why);
    const hit = findCanary(forms, Buffer.from(k + " " + v, "utf8"));
    if (hit) rowBad.push((kindOf(key) || "?") + " holds " + hit);
  }
  const rows = w.rows.size;
  out.rows = { ok: rows > 0 && !rowBad.length, detail: rows + " distinct rows over the phases, of kinds " + [...kinds].sort().join(" ") + (rowBad.length ? "; the first off its fields: " + rowBad[0] : "") };
  /* paths: an id in each segment, no query; headers the desk sets, and only those, carrying nothing of who it is. */
  const pathBad = [];
  for (const t of reqs) {
    const u = new URL(t.url);
    if (u.host === "etiuda.dev" && (!PATH_RE.test(u.pathname) || u.search || u.hash)) pathBad.push("path " + u.pathname.replace(/[0-9a-f]{32}/g, "<id>"));
    for (const [h, v] of Object.entries(t.headers)) if (!OUT_HEADERS[h] || !OUT_HEADERS[h].test(v)) pathBad.push("header " + h);
  }
  out.paths = { ok: !pathBad.length, detail: reqs.length + " requests" + (pathBad.length ? "; the first off: " + pathBad[0] : "; headers set: " + [...new Set(reqs.flatMap(t => Object.keys(t.headers)))].sort().join(", ")) };
  /* untrusted: nothing to a host or address signinDoorAddressOk refuses, in the whole walk. */
  const judge = w.desks[0].shell.signinDoorAddressOk;
  const off = reqs.filter(t => { const m = /^(https:\/\/[^/]+\/[^/]+\/v1)\/(?:teams|t\/([0-9a-f]{32}))/.exec(t.url); return !m || !judge({ rt: m[2] || "0".repeat(32), url: m[1] }, true); });
  out.untrusted = { ok: !off.length && !w.foreign.length && P.untrustedSent === 0,
    detail: "the four untrusted key files' looks answered " + (P.untrustedStates || []).join(",") + "; their requests " + P.untrustedSent + "; any off the trusted list " + off.length + (off.length ? ", the first to " + new URL(off[0].url).host : "") };
  /* phases: the walk reached each moment it claims to read. */
  const ph = { lookA: P.lookA === "on", lookB: P.lookB === "on", followed: P.followed === true, onB: P.onB === "on", lookC: P.lookC === "on", capB: P.capB === "capped", capQuiet: P.capQuiet === true,
    left: P.left === true, noticed: P.noticed === true, ended: P.ended === "ended", endedQuiet: P.endedQuiet === true, anew: P.anew === "on" && P.anewRt === true, outQuiet: P.outQuiet === true,
    onSent: reqs.some(t => t.route === "enrol" && t.phase === "on" && (jsonOf(t.body) || {}).on === true), pinged: frames.some(f => f.kind === "frame-out"), announced: frames.some(f => f.kind === "frame-in" && /"new"/.test(f.body.toString())) };
  const missed = Object.keys(ph).filter(k => !ph[k]);
  out.phases = { ok: !missed.length, detail: missed.length ? "not reached: " + missed.map(k => k + "=" + JSON.stringify(P[k] !== undefined ? P[k] : false)).join(", ") : "look, a second computer, edits, On, the cap (the second taken off, its next look asking nothing), This computer off, Turn off everywhere (the look after it asking nothing) and On again, a sign-out (nothing sent after), pings and announcements" };
  return out;
}
function printShapes(w) {
  const shapes = new Map();
  for (const t of w.traffic) {
    const j = jsonOf(t.body), key = t.kind + " " + (t.route || "?") + (t.req ? " " + t.req.method + " " + t.status : t.method ? " " + t.method : "");
    const s = (Array.isArray(j) ? "[" + (j[0] ? keysOf(j[0]) : "") + "]" : plain(j) ? "{" + keysOf(j) + "}" : t.body && t.body.length ? t.body.length + " bytes" : "-") + " headers " + Object.keys(t.headers || {}).sort().join(",");
    if (!shapes.has(key)) shapes.set(key, new Set());
    shapes.get(key).add(s);
  }
  for (const [k, v] of [...shapes].sort()) for (const s of v) console.log("    " + k + ": " + s);
  const rows = new Map();
  for (const [name, store] of w.R.stores) for (const [k, v] of store.dump()) { const p = name.startsWith("lead:") ? "lead:/" + k : k.replace(/:.*/, ":"); if (!rows.has(p)) rows.set(p, new Set()); const j = JSON.parse(v); rows.get(p).add(plain(j) ? keysOf(j) : typeof j); }
  for (const [k, v] of [...rows].sort()) console.log("    row " + k + " " + [...v].join(" | "));
}

/* ---- THE PLANTS: each guard lifted in a copy (shell/main.js's text as sliced, or channel.cjs and blob.cjs written to the scratch folder),
   the check it names red, and the product files never written ---- */
const swapIn = (text, from, to) => (text.split(from).length === 2 ? text.split(from).join(to) : null);
const PLANTS = [
  ["canary", "K in the enrol body", "main", "mine, seat: cert }", "mine, seat: cert, k: keys.k }"],
  ["canary", "the folder token in a header", "main", "relayRequest(\"POST\", url, { \"content-type\": \"application/json\" }", "relayRequest(\"POST\", url, { \"content-type\": \"application/json\", \"x-folder\": String(storeAccess.token) }"],
  ["sealed", "a blob PUT unsealed", "blob", "const ciphertext = Buffer.concat([cipher.update(frame({ kind: kind, path: o.path, body: body })), cipher.final(), cipher.getAuthTag()]);",
    "const ciphertext = Buffer.concat([frame({ kind: kind, path: o.path, body: body }), Buffer.alloc(TAG_BYTES)]);"],
  ["bodies", "an extra name field in the enrol body", "main", "mine, seat: cert }", "mine, seat: cert, name: \"desk\" }"],
  ["canary", "the email in the certificate sent", "main", "mine, seat: cert }", "mine, seat: Object.assign({}, cert, { email: signinState().held.email }) }"],
  ["untrusted", "a request to an untrusted relay address", "main", "return signinDoorAddressOk({ rt: keys.rt, url: keys.url }, SIGNIN_DESK_PACKED) ?", "return true ?"],
];
async function plants(product) {
  const bytesOf = f => (f === MAIN_FILE ? shellText(MAIN_FILE) : fs.readFileSync(f));
  const digests = [MAIN_FILE, CHANNEL_FILE, BLOB_FILE].map(f => sha(bytesOf(f)));
  let n = 0;
  for (const [id, what, where, from, to] of PLANTS) {
    const line = "plant: " + what + " turns (" + id + ") red, and no product file is written";
    if (PLANTS_OFF) { skip(line); continue; }
    let red = false, detail = "";
    try {
      const variant = { mainText: product.mainText, CH: product.CH };
      if (where === "main") {
        const next = swapIn(product.mainSource, from, to);
        if (next === null) throw new Error("the plant's line is not in shell/main.js once");
        variant.mainText = sliceMain(next);
      } else {
        const next = swapIn(fs.readFileSync(BLOB_FILE, "utf8"), from, to);
        if (next === null) throw new Error("the plant's line is not in shell/relay/blob.cjs once");
        const dir = path.join(WORK, "plant-" + (++n));
        fs.mkdirSync(dir, { recursive: true });
        fs.copyFileSync(CHANNEL_FILE, path.join(dir, "channel.cjs"));
        fs.writeFileSync(path.join(dir, "blob.cjs"), next);
        variant.CH = require(path.join(dir, "channel.cjs"));
      }
      const r = assess(await walk(variant))[id];
      red = !r.ok;
      detail = r.detail;
    } catch (e) { detail = "threw " + (e && e.stack ? e.stack.split("\n").slice(0, 2).join(" | ") : e); }
    const same = [MAIN_FILE, CHANNEL_FILE, BLOB_FILE].every((f, i) => sha(bytesOf(f)) === digests[i]);
    check(red && same, line + ": " + detail.slice(0, 400));
  }
}

async function main() {
  let product = null;
  try {
    ST = require(path.join(ROOT, "shell", "sync", "store.cjs"));
    SY = require(path.join(ROOT, "shell", "sync", "sync.cjs"));
    CH0 = require(CHANNEL_FILE);
    BL = require(BLOB_FILE);
    C = require(path.join(ROOT, "relay", "core.cjs"));
    TEAM = require(path.join(ROOT, "relay", "team.cjs"));
    S = require(path.join(ROOT, "relay", "test", "stand-ins.cjs"));
    K = require(path.join(ROOT, "relay", "test", "grant-kit.cjs"));
    W = (await import(pathToFileURL(path.join(ROOT, "relay", "worker.mjs")).href)).routeWith(K.ROOTS, env => env.NOW());
    const mainSource = shellText(MAIN_FILE);
    product = { mainSource, mainText: sliceMain(mainSource), CH: CH0 };
  } catch (e) { check(false, "harness: the modules and the shell's slice load - " + (e && e.message)); return; }
  const t0 = Date.now();
  let w = null;
  try { w = await walk(product); } catch (e) { check(false, "harness: the walk - " + (e && e.stack ? e.stack.split("\n").slice(0, 4).join(" | ") : e)); return; }
  if (SHAPES) { printShapes(w); return; }
  const r = assess(w);
  const NAMES = {
    routes: "every route a person's store uses is walked, and the desk asks no other",
    canary: "no canary (a catalog's text and file name, a setting, the account's email, sub and name, the folder token, each store's K and S, a machine path, the host and user) in any byte sent or answered, plain, hex, UTF-16, base64 or escaped",
    bodies: "each body sent holds exactly its route's fields, a grant and a certificate as the service issued them, and every frame sent is a ping",
    answers: "each answer and frame received holds only its route's fields",
    sealed: "every blob sent, received and kept is sealed: its size step and tag, no plaintext mark, random bytes",
    rows: "every row the relay keeps holds only its kind's fields and no canary",
    paths: "every path is ids, with no query, and the desk sets no header but content-type, its session and a blob's meta",
    untrusted: "nothing is sent to an address signinDoorAddressOk refuses, a key file naming one included",
    phases: "the walk reached every moment it reads",
  };
  for (const id of CHECKS) check(r[id].ok, "(" + id + ") " + NAMES[id] + ": " + r[id].detail);
  console.log("  the walk in " + (Date.now() - t0) + " ms, " + w.traffic.length + " records");
  await plants(product);
}

try { await main(); }
catch (e) { check(false, "harness: " + (e && e.stack ? e.stack : e)); }
try { fs.rmSync(WORK, { recursive: true, force: true }); } catch { /* a temp folder */ }
console.log("#counts checks=" + asserted + " skipped=" + skipped + " failed=" + failed + (SHAPES ? "" : " expected=" + EXPECTED));
if (!SHAPES && asserted + skipped < EXPECTED) {
  console.log("SUITE DID NOT COMPLETE: " + (asserted + skipped) + " of " + EXPECTED + " checks ran");
  process.exit(78);
}
console.log(failed ? "  RESULT: FAIL " + failed + " of " + asserted : "  RESULT: ok " + asserted + " check(s)");
process.exit(Math.min(failed, 63));
