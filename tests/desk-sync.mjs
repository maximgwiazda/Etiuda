/* A PERSON'S STORE, THE SYNC: what follows between the person's computers and how it merges (shell/sync/sync.cjs), through the
 * relay channel (shell/relay/channel.cjs) over the relay itself in memory (relay/worker.mjs on relay/test/stand-ins.cjs), with
 * stand-ins for OneDrive's App Folder and the licence service; no leg calls a real provider. node tests/desk-sync.mjs
 * C7, C8 with its sets by member, C10's outbox half and the replace race's adoption, each guard named by a plant in a copy that turns its leg red, and no
 * product file written. Node builtins only, no window. */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import { createRequire } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const require = createRequire(import.meta.url);
const { rowStand } = require("./store-keys-stand.cjs"); /* the person's row at the licence service, every computer's the same */
const WORK = fs.mkdtempSync(path.join(os.tmpdir(), "desk-sync-"));
const EXPECTED = 115;
const PLANTS_OFF = process.env.ETIUDA_PLANTS === "off";

let asserted = 0, failed = 0, skipped = 0;
function check(ok, line) {
  asserted++;
  if (ok) console.log("  ok   " + line);
  else { failed++; console.log("  FAIL " + line); }
}
function skip(line) { skipped++; console.log("  SKIP  " + line); }

const MIN = 60 * 1000, HOUR = 60 * MIN, DAY = 24 * HOUR;
const T0 = Date.UTC(2026, 10, 16, 9);
const MARK = "6d".repeat(32);
const SPKI = Buffer.from("302a300506032b6570032100", "hex"), PKCS8 = Buffer.from("302e020100300506032b657004220420", "hex");
const sha = s => crypto.createHash("sha256").update(s).digest("hex");
const brief = o => JSON.stringify(o);
const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
const SAMPLE = JSON.stringify({ kind: "etiuda-catalog", format: 2, id: "sample", sample: true, cards: [] });
const safe = async fn => { try { return await fn(); } catch (e) { return { ok: false, detail: "threw " + (e && e.stack ? e.stack.split("\n").slice(0, 3).join(" | ") : e) }; } };

let ST = null, SY = null, CH = null, C = null, S = null, K = null, W = null;
function keyPair() {
  const p = crypto.generateKeyPairSync("ed25519");
  const pub = p.publicKey.export({ type: "spki", format: "der" }).subarray(SPKI.length).toString("hex");
  const id = "k-" + sha(Buffer.from(pub, "hex")).slice(0, 16);
  return { id, pub, privateKey: p.privateKey, desk: id };
}
const sKey = seed => crypto.createPrivateKey({ key: Buffer.concat([PKCS8, Buffer.from(seed, "hex")]), format: "der", type: "pkcs8" });
const signWith = (privateKey, bytes) => crypto.sign(null, bytes, privateKey).toString("hex");

/* ---- the licence service, standing in: grants and one-day store certificates as it signs them; a replace ends the person's other stores ---- */
const via = at => K.delegationFor(at, { fields: { may: ["licence", "relay-grant"] } });
function serviceStandIn(R, sent) {
  const kept = new Set();
  sent.notices = [];
  /* The service's store-end for one store, posted to the relay as it posts it. */
  sent.end = async old => {
    const now = R.clock.now, n = { kind: "etiuda-service-notice", format: 1, what: "store-end", rt: old, mark: MARK, issued: now, via: via(now), sig: { alg: "ed25519", keyId: K.DELEGATE.id, value: "" } };
    n.sig.value = signWith(K.DELEGATE.privateKey, C.noticeBytes(n));
    const r = await relayCall(R, [], "POST", "/t/" + old + "/notice", { notice: n });
    sent.notices.push(old + " " + r.status);
    kept.delete(old);
  };
  return async (rt, sPub, extra) => {
    sent.push(JSON.stringify({ rt, sPub, extra }));
    if (sent.down) return { why: "unreached" };
    const now = R.clock.now;
    if (extra && extra.replace === true) for (const old of [...kept].filter(x => x !== rt)) await sent.end(old);
    /* `sent.seat` {lost, trialEnds | paidUntil}: the service's own rule (store/grant), no grant once the seat is gone, the grant ending at the
       trial's or the paid licence's end and at most the relay's longest span on, paid where it is no trial. */
    const seat = sent.seat, trial = !!seat && seat.trialEnds != null;
    if (seat && (now >= seat.lost || now >= (trial ? seat.trialEnds : seat.paidUntil))) return { why: "signin" };
    kept.add(rt);
    const g = { kind: "etiuda-store-grant", format: 1, lead: sPub, mark: MARK, issued: now,
      until: seat ? Math.min(trial ? seat.trialEnds : seat.paidUntil, now + C.GRANT_MAX_MS) : now + 30 * DAY, paid: seat ? !trial : true, via: via(now),
      sig: { alg: "ed25519", keyId: K.DELEGATE.id, value: "" } };
    g.sig.value = signWith(K.DELEGATE.privateKey, C.grantBytes(g));
    return { grant: g, cert: deskPub => {
      const c = { kind: "etiuda-store-certificate", format: 1, desk: deskPub, mark: MARK, issued: now, until: now + DAY, via: K.delegationFor(now, { fields: { may: ["licence"] } }),
        sig: { alg: "Ed25519", keyId: K.DELEGATE.id, value: "" } };
      c.sig.value = signWith(K.DELEGATE.privateKey, C.storeCertBytes(c));
      return c;
    } };
  };
}
/* ---- the relay: the real one in memory; every body and blob it is sent is kept, to be read ---- */
async function relayCall(R, sent, method, p, json, token) {
  const body = json === undefined ? undefined : JSON.stringify(json);
  if (body) sent.push(body);
  const res = await W.fetch(new Request("https://relay.test/relay/v1" + p, { method, headers: Object.assign({ "content-type": "application/json" },
    token ? { authorization: "Bearer " + token } : {}), body, duplex: "half" }), R.env);
  return { status: res.status, json: await res.json().catch(() => null) };
}
function relayIo(R, sent, me) {
  return {
    async create(keys, grant) {
      const sPub = ST.pubOf(keys.s), t = R.clock.now;
      const r = await relayCall(R, sent, "POST", "/teams", { rt: keys.rt, lead: { keyId: sPub, pub: sPub }, t, grant, sig: signWith(sKey(keys.s), C.create2Bytes(keys.rt, sPub, t, grant)) });
      return r.status === 200 ? { ok: true } : { ok: false, why: r.json && r.json.error };
    },
    async renew(keys, grant) {
      const r = await relayCall(R, sent, "POST", "/t/" + keys.rt + "/grant", { grant });
      return r.status === 200 ? { ok: true } : { ok: false, why: r.json && r.json.error };
    },
    async devices(keys, cert) {
      const t = R.clock.now, list = keys.devices.map(d => ({ id: d.id, pub: d.pub, desk: d.desk }));
      const r = await relayCall(R, sent, "POST", "/t/" + keys.rt + "/devices", { keys: list, rev: keys.rev, t, sig: signWith(sKey(keys.s), C.devicesBytes(keys.rt, keys.rev, t, list)),
        seat: cert, by: { pub: me.pub, sig: signWith(me.privateKey, C.storeDevicesBytes(keys.rt, keys.rev, t, list)) } });
      return r.status === 200 ? { ok: true } : { ok: false, why: r.json && r.json.error };
    },
    /* The relay's own list: this computer enrols itself, signed by S and by its own key, and leaves by itself (shell/main.js storeRelayEnrol, storeRelayLeave). */
    async enrol(keys, cert, on) {
      const t = R.clock.now, key = { id: me.id, pub: me.pub, desk: me.desk }, bytes = C.enrolBytes(keys.rt, t, key, on === true);
      const r = await relayCall(R, sent, "POST", "/t/" + keys.rt + "/enrol", Object.assign({ key, t, sig: signWith(sKey(keys.s), bytes), mine: signWith(me.privateKey, bytes), seat: cert },
        on === true ? { on: true } : {}));
      return r.status === 200 ? { ok: true, rev: r.json.rev, keys: r.json.keys } : { ok: false, why: r.json && r.json.error };
    },
    async leave(keys) {
      const t = R.clock.now;
      const r = await relayCall(R, sent, "POST", "/t/" + keys.rt + "/leave", { key: me.id, pub: me.pub, t, sig: signWith(me.privateKey, C.leaveBytes(keys.rt, t, me.id)) });
      return r.status === 200 ? { ok: true } : { ok: false, why: r.json && r.json.error };
    },
  };
}
/* The channel's transport over the relay in memory; every upload's bytes are kept, to be read. */
function transport(R, sent, down) {
  return async (method, url, headers, body) => {
    if (down.on) throw new Error("the relay does not answer");
    if (body) sent.push(Buffer.from(body).toString("latin1"));
    /* Each blob this computer sends or fetches, by id, for a leg to read (C13). */
    const bid = /\/b\/([0-9a-f]{32})$/.exec(url);
    if (bid && Array.isArray(down.log)) down.log.push(method + " " + bid[1]);
    const res = await W.fetch(new Request(url, { method, headers, body: body || undefined, duplex: "half" }), R.env);
    const bytes = Buffer.from(await res.arrayBuffer());
    return { status: res.status, header: n => res.headers.get(n), bytes };
  };
}

/* A computer of the person: its key, its sealed copy, its desk (keys and catalog files), its sync state and its mirror. */
function computer(world, label) {
  const me = keyPair(), sealed = { keys: null }, desk = { keys: {}, files: {} }, kept = [], down = { on: false };
  const dir = path.join(WORK, world.name + "-" + label);
  let syncState = null, sync = null, heldNow = [];
  const asides = [];
  const lookIo = () => ({ keeper: ST.keeper({ kind: "own", ask: world.f.ask }), local: () => sealed.keys,
    keep: k => { sealed.keys = JSON.parse(JSON.stringify(k)); }, grant: async (rt, sPub, ...rest) => {
      const g = await world.service(rt, sPub, ...rest);
      return g.why ? g : { grant: g.grant, store: g.cert(me.pub) };
    }, relay: relayIo(world.R, world.relaySent, me), me: { id: me.id, pub: me.pub, desk: me.desk, privateKey: me.privateKey }, url: "https://relay.test/relay/v1", rand: n => crypto.randomBytes(n) });
  function make() {
    sync = SY.createStoreSync({
      me: { id: me.id, pub: me.pub, privateKey: me.privateKey }, mirrorRoot: dir,
      channel: opts => CH.createChannel(Object.assign(opts, { request: transport(world.R, world.uploads, down), clock: () => world.R.clock.now, watch: false, pollMs: 1e9, say: l => { if (process.env.SYNC_SAY) console.log("   say " + label + ": " + l); } })),
      io: m => CH.diskIO(m), load: () => syncState, save: s => { syncState = JSON.parse(JSON.stringify(s)); },
      /* A desk on a team's folder holds every catalog file back, as the shell's storeSyncLocal does. */
      local: () => { heldNow = []; if (desk.team) { heldNow.push("f:"); return SY.localItems(desk.keys, {}, heldNow); } return SY.localItems(desk.keys, desk.files, heldNow); }, held: () => heldNow,
      /* The catalog files that are the shipped sample byte for byte, as the shell judges them (shell/main.js isTheSample). */
      pristine: () => Object.keys(desk.files).filter(n => desk.files[n] === SAMPLE).map(n => "f:" + n),
      /* What the desk refuses to take (desk.refuse) is answered as not put in place, as the shell answers a failed write or patch. */
      copyOf: k => (desk.lost ? null : kept.filter(c => c.item === k.item && c.by === k.by && c.t === k.t).pop() || null),
      apply: (patch, copies) => {
        const failed = [];
        for (const item of Object.keys(patch)) {
          if (desk.refuse && desk.refuse.has(item)) { failed.push(item); continue; }
          const at = item.slice(2), box = item.startsWith("k:") ? desk.keys : desk.files;
          if (patch[item] === null) delete box[at]; else box[at] = patch[item];
        }
        for (const c of copies) { if (desk.refuse && desk.refuse.has(c.item)) failed.push(c.item); else kept.push(c); }
        return failed;
      },
      pubOf: ST.pubOf, canonBytes: CH.signedBytes, now: () => world.R.clock.now,
      /* When each item was last saved here (desk.savedAt), as the shell hands its save times; none where the leg sets none. */
      saved: item => (desk.savedAt ? desk.savedAt[item] : undefined),
      aside: s => { asides.push(JSON.parse(JSON.stringify(s))); return true; },
    });
  }
  make();
  const self = {
    label, me, desk, kept, down, dir, sealed, world, asides,
    /* `ended`: the look as the shell hands it where the person ended the last store (store.json's ended). */
    look: async ended => { const l = await ST.storeLook(lookIo()); sync.turn(ended === true && l.state === "on" ? Object.assign({}, l, { ended: true }) : l); return l; },
    edit: () => sync.merge(),
    cycle: async () => { const c = sync.channel(); if (!c) return; c.kick(); await c.idle(); },
    sync: () => sync,
    stopAll: () => sync.stop(),
    /* The desk's sync begun again empty, as the shell's answers leave it: Start from my account moves the store folder aside, mirror
       and all (aside), It is mine writes an empty state over the same mirror. */
    fresh: aside => { sync.stop(); syncState = null; if (aside) fs.renameSync(dir, dir + "-aside-" + Date.now()); make(); },
    /* Etiuda quit and opened again: the same sync state and mirror, a new channel. */
    restart: () => { sync.stop(); make(); },
  };
  return self;
}
function worldOf(name) {
  const R = S.relayEnv({ roots: K.ROOTS });
  R.clock.now = T0;
  const w = { name, R, f: rowStand(), relaySent: [], serviceSent: [], uploads: [] };
  w.service = serviceStandIn(R, w.serviceSent);
  return w;
}
/* Rounds of cycles and merges until nothing moves, the way the shell runs them: each merge writes the computer's place, each cycle sends and takes. */
async function settle(...cs) {
  for (let i = 0; i < 4; i++) for (const c of cs) { cs[0].world.R.clock.now += 1000; c.edit(); await c.cycle(); c.edit(); }
}
async function twoOn(name) {
  const w = worldOf(name), a = computer(w, "a"), b = computer(w, "b");
  const la = await a.look(), lb = await b.look();
  if (la.state !== "on" || lb.state !== "on") throw new Error("the store did not come on: " + la.state + "/" + lb.state);
  await a.look(); /* a takes the list b's enrolment wrote, so it judges b's blobs */
  return { w, a, b };
}

async function main() {
  try {
    ST = require(path.join(ROOT, "shell", "sync", "store.cjs"));
    SY = require(path.join(ROOT, "shell", "sync", "sync.cjs"));
    CH = require(path.join(ROOT, "shell", "relay", "channel.cjs"));
    C = require(path.join(ROOT, "relay", "core.cjs"));
    S = require(path.join(ROOT, "relay", "test", "stand-ins.cjs"));
    K = require(path.join(ROOT, "relay", "test", "grant-kit.cjs"));
    const WORKER = await import(pathToFileURL(path.join(ROOT, "relay", "worker.mjs")).href);
    W = WORKER.routeWith(K.ROOTS, env => env.NOW());
  } catch (e) { check(false, "0a the modules load - " + e.message); return; }

  /* S1: what one computer changes reaches the other through the relay, sealed: a setting, an edit over a catalog and a catalog file. */
  async function followsScene() {
    const { w, a, b } = await twoOn("s1");
    a.desk.keys.eUiLang = "pl";
    a.desk.keys["e3f9a1~Pack"] = JSON.stringify({ stars: { c1: 1 } });
    a.desk.files["Harbour notes.ec"] = JSON.stringify({ kind: "etiuda-catalog", format: 2, id: "harbour", cards: [] });
    await settle(a, b);
    const plainSent = w.uploads.filter(t => t.indexOf("Harbour notes") >= 0 || t.indexOf("stars") >= 0).length;
    const ok = b.desk.keys.eUiLang === "pl" && b.desk.keys["e3f9a1~Pack"] === a.desk.keys["e3f9a1~Pack"] && b.desk.files["Harbour notes.ec"] === a.desk.files["Harbour notes.ec"]
      && plainSent === 0 && w.uploads.length > 0;
    return { ok, detail: brief({ lang: b.desk.keys.eUiLang || null, pack: !!b.desk.keys["e3f9a1~Pack"], file: !!b.desk.files["Harbour notes.ec"], uploads: w.uploads.length, plainSent }) };
  }
  /* C7: a desk holding a team key, a team mirror's file, a sign-in token and its identity key beside what follows: none of them reaches
     the computer's place in the store, what the relay is sent, or the folder's key file. */
  async function staysScene() {
    const { w, a, b } = await twoOn("c7");
    const secrets = { team: crypto.randomBytes(32).toString("hex"), token: "rt." + crypto.randomBytes(24).toString("base64url"), ident: crypto.randomBytes(32).toString("hex"),
      mirror: "mirrored-" + crypto.randomBytes(12).toString("hex") };
    Object.assign(a.desk.keys, { eUiLang: "en", eTheme: "dark", eTeamKeys: JSON.stringify({ t1: secrets.team }), eSigninRefresh: secrets.token, eBranch: JSON.stringify({ sign: { priv: secrets.ident } }),
      eCatalogFolder: "C:/Users/someone/Documents/Etiuda", e3f9a1Stats: "{}", "e3f9a1~SharedFile": secrets.mirror, eIntentsAside: '{"x":1}', "e3f9a1~IntentsAside": '{"x":1}' });
    a.desk.files["relay-mirror.json"] = JSON.stringify({ team: secrets.team });
    a.desk.files["Own.ec"] = JSON.stringify({ kind: "etiuda-catalog", format: 2, id: "own" });
    await settle(a, b);
    const place = [];
    const walk = d => { for (const n of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, n.name); if (n.isDirectory()) walk(p); else place.push(fs.readFileSync(p, "utf8")); } };
    walk(path.join(a.dir));
    const hay = place.concat(w.uploads, w.relaySent, w.serviceSent, [w.f.text || ""]).join("\n");
    const leaks = Object.keys(secrets).filter(k => hay.indexOf(secrets[k]) >= 0);
    const followed = b.desk.keys.eTheme === "dark" && b.desk.files["Own.ec"] === a.desk.files["Own.ec"];
    const strays = Object.keys(b.desk.keys).filter(k => ["eTeamKeys", "eSigninRefresh", "eBranch", "eCatalogFolder", "e3f9a1Stats", "e3f9a1~SharedFile", "eIntentsAside", "e3f9a1~IntentsAside"].indexOf(k) >= 0)
      .concat(Object.keys(b.desk.files).filter(n => n === "relay-mirror.json"));
    return { ok: leaks.length === 0 && followed && strays.length === 0, detail: brief({ leaks, followed, strays, placeFiles: place.length }) };
  }
  /* C8: two computers offline edit the same item: the later write is in place on both and the earlier kept aside on both, nothing lost;
     an item only one changed takes that change; a setting takes the later write; a version chosen with resolve, handed only the value,
     is put in place and stands on both, the versions kept let go. */
  async function bothScene() {
    const { w, a, b } = await twoOn("c8");
    const L = "e3f9a1~Pack", F = "Quay.ec";
    a.desk.keys[L] = JSON.stringify({ edits: { c1: "first" } });
    a.desk.files[F] = "{\"v\":1}";
    a.desk.keys.eTheme = "light";
    await settle(a, b);
    const shared = b.desk.keys[L] === a.desk.keys[L] && b.desk.files[F] === a.desk.files[F];
    a.down.on = true; b.down.on = true;
    w.R.clock.now += MIN;
    a.desk.keys[L] = JSON.stringify({ edits: { c1: "from a" } });
    a.desk.files[F] = "{\"v\":\"a\"}";
    a.desk.keys["e77~CatOrder"] = "[\"x\"]";
    a.desk.keys.eTheme = "dark";
    a.edit();
    w.R.clock.now += MIN;
    b.desk.keys[L] = JSON.stringify({ edits: { c1: "from b" } });
    b.desk.files[F] = "{\"v\":\"b\"}";
    b.desk.keys.eTheme = "system";
    b.edit();
    a.down.on = false; b.down.on = false;
    await settle(a, b);
    /* The card both changed is the one field of the layer both changed: its two versions, the one in place and the one kept. */
    const C1 = "k:" + L + "#edits/c1";
    const here = (c, item) => (item === C1 ? JSON.stringify(JSON.parse(c.desk.keys[L]).edits.c1) : c.desk.files[item.slice(2)]);
    const versions = (c, item) => [here(c, item)].concat(c.kept.filter(k => k.item === item).map(k => k.value)).sort();
    const want = { [C1]: [JSON.stringify("from a"), JSON.stringify("from b")].sort(), ["f:" + F]: ["{\"v\":\"a\"}", "{\"v\":\"b\"}"] };
    const kept = Object.keys(want).every(item => JSON.stringify(versions(a, item)) === JSON.stringify(want[item]) && JSON.stringify(versions(b, item)) === JSON.stringify(want[item]));
    const newerInPlace = a.desk.keys[L].indexOf("from b") > 0 && b.desk.keys[L].indexOf("from b") > 0 && a.desk.files[F] === "{\"v\":\"b\"}" && b.desk.files[F] === "{\"v\":\"b\"}";
    const oneSide = b.desk.keys["e77~CatOrder"] === "[\"x\"]" && !a.kept.concat(b.kept).some(k => k.item === "k:e77~CatOrder");
    const later = a.desk.keys.eTheme === "system" && b.desk.keys.eTheme === "system" && !a.kept.concat(b.kept).some(k => k.item === "k:eTheme");
    /* The earlier versions chosen on b, where the later is in place, by the value alone: put in place there, they reach a, and the versions
       kept on both are let go. */
    w.R.clock.now += MIN;
    b.sync().resolve(C1, JSON.stringify("from a"));
    b.sync().resolve("f:" + F, "{\"v\":\"a\"}");
    await settle(a, b);
    const chosen = JSON.parse(a.desk.keys[L]).edits.c1 === "from a" && JSON.parse(b.desk.keys[L]).edits.c1 === "from a" && a.desk.files[F] === "{\"v\":\"a\"}" && b.desk.files[F] === "{\"v\":\"a\"}"
      && !a.sync().state().kept.length && !b.sync().state().kept.length;
    const ok = shared && kept && newerInPlace && oneSide && later && chosen;
    return { ok, detail: brief({ shared, kept, newerInPlace, oneSide, later, chosen, a: [here(a, C1), a.desk.files[F]], b: [here(b, C1), b.desk.files[F]], keptA: a.kept.length, keptB: b.kept.length }) };
  }
  /* C8k: the version a conflict kept is taken by its record, the one it replaces kept in its place, so it can be taken back. */
  async function conflictOn(name) {
    const { w, a, b } = await twoOn(name);
    const C1 = "k:e3f9a1~Pack#edits/c1", L = "e3f9a1~Pack";
    a.desk.keys[L] = JSON.stringify({ edits: { c1: "first" } });
    await settle(a, b);
    a.down.on = true; b.down.on = true;
    w.R.clock.now += MIN;
    a.desk.keys[L] = JSON.stringify({ edits: { c1: "older" } });
    a.edit();
    w.R.clock.now += MIN;
    b.desk.keys[L] = JSON.stringify({ edits: { c1: "newer" } });
    b.edit();
    a.down.on = false; b.down.on = false;
    await settle(a, b);
    const here = c => JSON.parse(c.desk.keys[L]).edits.c1;
    const rows = () => a.sync().versions().map(v => [v.item === C1, JSON.parse(v.value), v.newer === true]);
    const press = async v => { w.R.clock.now += MIN; const took = !!v && a.sync().other(v.item, v.by, v.t); await settle(a, b); return took; };
    return { w, a, b, L, here, rows, press };
  }
  async function takeScene() {
    const { a, b, here, rows, press } = await conflictOn("c8k");
    const start = { a: here(a), b: here(b), rows: rows() };
    const first = a.sync().versions()[0], took = await press(first);
    const taken = { took, a: here(a), b: here(b), rows: rows() };
    const again = await press(a.sync().versions()[0]);
    const back = { again, a: here(a), b: here(b), rows: rows() };
    const want = (x, y) => JSON.stringify([x, y]);
    const ok = want(start.a, start.b) === want("newer", "newer") && JSON.stringify(start.rows) === '[[true,"older",false]]'
      && taken.took && want(taken.a, taken.b) === want("older", "older") && JSON.stringify(taken.rows) === '[[true,"newer",true]]'
      && back.again && want(back.a, back.b) === want("newer", "newer") && JSON.stringify(back.rows) === '[[true,"older",false]]';
    return { ok, detail: brief({ start, taken, back }) };
  }
  /* A copy gone offers nothing; a reply written again since the notice keeps the new words, whatever is pressed. */
  async function staleScene() {
    const { w, a, b, L, here, rows, press } = await conflictOn("c8l");
    const v = a.sync().versions()[0];
    a.desk.lost = true;
    const gone = { rows: rows().length, took: await press(v), a: here(a) };
    a.desk.lost = false;
    w.R.clock.now += MIN;
    a.desk.keys[L] = JSON.stringify({ edits: { c1: "written since" } });
    const late = { took: await press(v), a: here(a), b: here(b), rows: rows().length };
    const ok = !!v && gone.rows === 0 && !gone.took && gone.a === "newer" && !late.took && late.a === "written since" && late.b === "written since" && late.rows === 0;
    return { ok, detail: brief({ gone, late }) };
  }
  /* A reply and a whole catalog file, each changed on both computers offline. */
  async function twoKept(name) {
    const scene = await conflictOn(name), { w, a, b, L } = scene, F = "team.ec";
    a.desk.files[F] = "{\"v\":\"first\"}";
    await settle(a, b);
    a.down.on = true; b.down.on = true;
    w.R.clock.now += MIN;
    a.desk.files[F] = "{\"v\":\"older\"}";
    a.edit();
    w.R.clock.now += MIN;
    b.desk.files[F] = "{\"v\":\"newer\"}";
    b.edit();
    a.down.on = false; b.down.on = false;
    await settle(a, b);
    const all = a.sync().versions();
    return Object.assign(scene, { F, card: all.find(v => v.item === "k:" + L + "#edits/c1"), file: all.find(v => v.item === "f:" + F) });
  }
  /* A version that gave way to one since written over, on either computer, is offered no more and its press is refused. */
  async function overtakenScene() {
    const { w, a, b, L, F, here, card, file } = await twoKept("c8m");
    w.R.clock.now += MIN;
    b.desk.keys[L] = JSON.stringify({ edits: { c1: "newest" } });
    b.desk.files[F] = "{\"v\":\"newest\"}";
    b.edit();
    await settle(a, b);
    const offered = a.sync().versions().length;
    w.R.clock.now += MIN;
    const took = [card, file].map(v => !!v && a.sync().other(v.item, v.by, v.t));
    await settle(a, b);
    const at = [here(a), here(b), a.desk.files[F], b.desk.files[F]];
    const ok = !!card && !!file && offered === 0 && !took[0] && !took[1] && JSON.stringify(at) === JSON.stringify(["newest", "newest", "{\"v\":\"newest\"}", "{\"v\":\"newest\"}"]);
    return { ok, detail: brief({ offered, took, at }) };
  }
  /* The notice closed marks what it drew and no other: none for an empty list, the drawn item alone for one. */
  async function noticeSeenScene() {
    const { a, card, file } = await twoKept("c8s");
    a.sync().opened([]);
    const none = a.sync().versions().length;
    a.sync().opened([{ item: card.item, by: card.by, t: card.t }]);
    const rest = a.sync().versions().map(v => v.item);
    const ok = none === 2 && JSON.stringify(rest) === JSON.stringify([file.item]);
    return { ok, detail: brief({ none, rest }) };
  }
  /* Three computers change one reply offline, so one of them keeps two versions: a press offers the next and drops none, and closing marks
     only the one drawn. */
  async function threeScene() {
    const { w, a, b } = await twoOn("c8t"), c = computer(w, "c"), all = [a, b, c];
    const lc = await c.look();
    if (lc.state !== "on") throw new Error("the third computer did not come on: " + lc.state);
    await a.look(); await b.look();
    const L = "e3f9a1~Pack", C1 = "k:" + L + "#edits/c1";
    const put = (x, text) => { x.desk.keys[L] = JSON.stringify({ edits: { c1: text } }); x.edit(); };
    put(a, "from a");
    await settle(...all);
    for (const x of all) x.down.on = true;
    for (const x of all) { w.R.clock.now += MIN; put(x, x.label === "a" ? "a2" : "from " + x.label); }
    for (const x of all) x.down.on = false;
    await settle(...all);
    const x = all.find(q => q.sync().state().kept.filter(k => k.item === C1).length === 2);
    if (!x) return { ok: false, detail: brief({ kept: all.map(q => q.sync().state().kept.length) }) };
    const offer = () => x.sync().versions().filter(v => v.item === C1).map(v => [JSON.parse(v.value), v.newer === true, v.older === true]);
    const inUse = () => all.map(q => JSON.parse(q.desk.keys[L]).edits.c1);
    const steps = [[inUse(), offer()]];
    for (let i = 0; i < 3; i++) {
      w.R.clock.now += MIN;
      const v = x.sync().versions().find(q => q.item === C1);
      const took = !!v && x.sync().other(v.item, v.by, v.t);
      await settle(...all);
      steps.push([inUse(), offer(), took]);
    }
    const drawn = x.sync().versions().find(q => q.item === C1);
    x.sync().opened([drawn]);
    const after = offer();
    const same = v => [v, v, v];
    const want = [[same("from c"), [["from b", false, false]]], [same("from b"), [["a2", false, true]], true], [same("a2"), [["from c", true, true]], true],
      [same("from c"), [["from b", false, false]], true]];
    const ok = JSON.stringify(steps) === JSON.stringify(want) && JSON.stringify(after) === '[["a2",false,false]]';
    return { ok, detail: brief({ on: x.label, steps, after }) };
  }
  /* A version chosen on another computer stands over an edit made meanwhile here: this computer's list says the older one is in use, chosen
     elsewhere. */
  async function elsewhereScene() {
    const { w, a, b, L, here } = await conflictOn("c8u");
    b.down.on = true;
    w.R.clock.now += MIN;
    b.desk.keys[L] = JSON.stringify({ edits: { c1: "newest" } });
    b.edit();
    w.R.clock.now += MIN;
    const v = a.sync().versions()[0], took = !!v && a.sync().other(v.item, v.by, v.t);
    b.down.on = false;
    await settle(a, b);
    const of = c => c.sync().versions().map(q => [JSON.parse(q.value), q.older === true, q.elsewhere === true]);
    const got = { took, at: [here(a), here(b)], a: of(a), b: of(b) };
    const ok = JSON.stringify(got) === JSON.stringify({ took: true, at: ["older", "older"], a: [["newest", true, false]], b: [["newest", true, true]] });
    return { ok, detail: brief(got) };
  }
  /* A newer edit arrives after a press: it is offered as the newer one, and put in use it is not called the older one. */
  async function onwayScene() {
    const { w, a, b, L, here } = await conflictOn("c8v");
    b.down.on = true;
    w.R.clock.now += MIN;
    b.desk.keys[L] = JSON.stringify({ edits: { c1: "onway" } });
    b.edit();
    const offered = () => a.sync().versions()[0];
    const press = () => { w.R.clock.now += MIN; const v = offered(); return !!v && a.sync().other(v.item, v.by, v.t); };
    const took = [press()];
    b.down.on = false;
    await settle(a, b);
    const v = offered(), before = v && [JSON.parse(v.value), v.newer === true, v.older === true];
    took.push(press());
    await settle(a, b);
    const older = c => c.sync().versions().filter(q => q.older === true).length;
    const got = { took, before, at: [here(a), here(b)], older: [older(a), older(b)] };
    const ok = JSON.stringify(got) === JSON.stringify({ took: [true, true], before: ["onway", true, true], at: ["onway", "onway"], older: [0, 0] });
    return { ok, detail: brief(got) };
  }
  /* A layer of one computer changed by `f` and recorded. */
  const layerPut = (c, L, f) => { const p = c.desk.keys[L] ? JSON.parse(c.desk.keys[L]) : {}; f(p); c.desk.keys[L] = JSON.stringify(p); c.edit(); };
  const layerOn = (c, L) => JSON.parse(c.desk.keys[L]);
  /* Both computers offline: `first` on one, then `later` on the other. */
  async function apart(w, a, b, first, later) {
    a.down.on = true; b.down.on = true;
    w.R.clock.now += MIN;
    first();
    w.R.clock.now += MIN;
    later();
    a.down.on = false; b.down.on = false;
    await settle(a, b);
  }
  async function strandScene() {
    const { w, a, b } = await twoOn("c8w"), L = "e3f9a1~Pack";
    layerPut(a, L, p => { p.customCats = { uc_1: "Shelf", keep: "Keep" }; });
    await settle(a, b);
    await apart(w, a, b, () => layerPut(a, L, p => { delete p.customCats.uc_1; }),
      () => layerPut(b, L, p => { p.customCats.uc_1 = "Renamed"; p.custom = [{ id: "r1", c: "uc_1", t: "reply" }]; }));
    w.R.clock.now += MIN;
    const v = a.sync().versions().find(x => x.removed), took = !!v && a.sync().other(v.item, v.by, v.t);
    await settle(a, b);
    const got = { offered: !!v, took, a: layerOn(a, L).customCats.uc_1, b: layerOn(b, L).customCats.uc_1 };
    const ok = got.offered && !got.took && got.a === "Renamed" && got.b === "Renamed";
    return { ok, detail: brief(got) };
  }
  async function wholeScene() {
    const { w, a, b } = await twoOn("c8z"), L = "e3f9a1~Pack";
    layerPut(a, L, p => { p.customCats = { uc_2: "Bench" }; p.catColors = { uc_2: 3 }; p.catIcons = { uc_2: "star" }; });
    await settle(a, b);
    await apart(w, a, b, () => layerPut(b, L, p => { p.customCats.uc_2 = "Counter"; }),
      () => layerPut(a, L, p => { delete p.customCats.uc_2; delete p.catColors.uc_2; delete p.catIcons.uc_2; }));
    const of = c => { const p = layerOn(c, L); return [(p.customCats || {}).uc_2, (p.catColors || {}).uc_2, (p.catIcons || {}).uc_2]; };
    const gone = [of(a), of(b)];
    w.R.clock.now += MIN;
    const v = b.sync().versions()[0], took = !!v && b.sync().other(v.item, v.by, v.t);
    await settle(a, b);
    const got = { gone, took, a: of(a), b: of(b) };
    const ok = got.took && JSON.stringify(got.a) === '["Counter",3,"star"]' && JSON.stringify(got.b) === '["Counter",3,"star"]' && JSON.stringify(got.gone) === "[[null,null,null],[null,null,null]]";
    return { ok, detail: brief(got) };
  }
  /* C8f: two computers offline change different cards of one catalog's layer, and one adds a card of its own: every change stands on both,
     the layer whole, and no version is kept, since no card was changed on both. */
  async function fieldsScene() {
    const { w, a, b } = await twoOn("c8f");
    const L = "e3f9a1~Pack";
    a.desk.keys[L] = JSON.stringify({ overrides: { c1: { t: "one" }, c2: { t: "two" } }, cardOrder: ["c1", "c2"], hidden: [] });
    await settle(a, b);
    a.down.on = true; b.down.on = true;
    w.R.clock.now += MIN;
    a.desk.keys[L] = JSON.stringify({ overrides: { c1: { t: "one, from a" }, c2: { t: "two" } }, cardOrder: ["c1", "c2"], hidden: [] });
    a.edit();
    w.R.clock.now += MIN;
    b.desk.keys[L] = JSON.stringify({ overrides: { c1: { t: "one" }, c2: { t: "two, from b" }, c3: { t: "b's own" } }, cardOrder: ["c1", "c2"], hidden: ["c9"] });
    b.edit();
    a.down.on = false; b.down.on = false;
    await settle(a, b);
    const want = { overrides: { c1: { t: "one, from a" }, c2: { t: "two, from b" }, c3: { t: "b's own" } }, cardOrder: ["c1", "c2"], hidden: ["c9"] };
    const norm = t => { try { const j = JSON.parse(t); return JSON.stringify(Object.keys(j).sort().reduce((o, k) => (o[k] = j[k], o), {})); } catch { return null; } };
    const same = norm(a.desk.keys[L]) === norm(JSON.stringify(want)) && norm(b.desk.keys[L]) === norm(JSON.stringify(want));
    const none = a.kept.length === 0 && b.kept.length === 0;
    return { ok: same && none, detail: brief({ same, none, a: a.desk.keys[L], keptA: a.kept.length, keptB: b.kept.length }) };
  }
  /* Hidden cards and own cards are sets, merged by member: a different card hidden or added on each computer is two changes that both
     stand, and only the same card changed both ways is a conflict. */
  const L8 = "e3f9a1~Pack";
  const packOf = c => { try { return JSON.parse(c.desk.keys[L8]); } catch { return {}; } };
  const setOf = list => JSON.stringify((Array.isArray(list) ? list : []).map(x => (typeof x === "string" ? x : JSON.stringify(x))).sort());
  const repack = (c, fn) => { const p = packOf(c); fn(p); c.desk.keys[L8] = JSON.stringify(p); c.edit(); };
  async function hiddenScene() {
    const { w, a, b } = await twoOn("c8h");
    a.desk.keys[L8] = JSON.stringify({ overrides: { c1: { t: "one" } }, cardOrder: ["c1", "c2", "c3"], hidden: ["c0"] });
    await settle(a, b);
    a.down.on = true; b.down.on = true;
    w.R.clock.now += MIN;
    repack(a, p => p.hidden.push("c1"));
    w.R.clock.now += MIN;
    repack(b, p => p.hidden.push("c2"));
    a.down.on = false; b.down.on = false;
    await settle(a, b);
    const both = setOf(packOf(a).hidden) === setOf(["c0", "c1", "c2"]) && setOf(packOf(b).hidden) === setOf(["c0", "c1", "c2"]);
    const none = a.kept.length === 0 && b.kept.length === 0;
    /* Shown again on one computer: the removal is recorded for that card, so it is shown again on the other too. */
    w.R.clock.now += MIN;
    repack(a, p => { p.hidden = p.hidden.filter(id => id !== "c1"); });
    await settle(a, b);
    const shown = setOf(packOf(a).hidden) === setOf(["c0", "c2"]) && setOf(packOf(b).hidden) === setOf(["c0", "c2"]) && a.kept.length + b.kept.length === 0;
    const kept = packOf(b).overrides && packOf(b).overrides.c1 && packOf(b).overrides.c1.t === "one" && JSON.stringify(packOf(b).cardOrder) === JSON.stringify(["c1", "c2", "c3"]);
    return { ok: both && none && shown && kept, detail: brief({ both, none, shown, kept, a: packOf(a).hidden, b: packOf(b).hidden, keptA: a.kept.length, keptB: b.kept.length }) };
  }
  async function ownScene() {
    const { w, a, b } = await twoOn("c8o");
    const card = (id, t) => ({ id, c: "k1", t: { en: t } });
    a.desk.keys[L8] = JSON.stringify({ custom: [card("u:base", "base")], cardOrder: ["c1"], hidden: [] });
    await settle(a, b);
    a.down.on = true; b.down.on = true;
    w.R.clock.now += MIN;
    repack(a, p => p.custom.push(card("u:aa", "made on a")));
    w.R.clock.now += MIN;
    repack(b, p => p.custom.push(card("u:bb", "made on b")));
    a.down.on = false; b.down.on = false;
    await settle(a, b);
    const want = setOf([card("u:base", "base"), card("u:aa", "made on a"), card("u:bb", "made on b")]);
    const both = setOf(packOf(a).custom) === want && setOf(packOf(b).custom) === want;
    const none = a.kept.length === 0 && b.kept.length === 0;
    /* Deleted on one computer: gone on the other, the rest untouched. */
    w.R.clock.now += MIN;
    repack(b, p => { p.custom = p.custom.filter(m => m.id !== "u:aa"); });
    await settle(a, b);
    const gone = setOf(packOf(a).custom) === setOf([card("u:base", "base"), card("u:bb", "made on b")]) && setOf(packOf(b).custom) === setOf(packOf(a).custom) && a.kept.length + b.kept.length === 0;
    return { ok: both && none && gone, detail: brief({ both, none, gone, a: (packOf(a).custom || []).map(m => m.id), b: (packOf(b).custom || []).map(m => m.id), keptA: a.kept.length, keptB: b.kept.length }) };
  }
  /* The same card shown again on one computer and hidden later on the other, beside a different card hidden on each: that card alone is a
     conflict. The later hide is in place on both, and the earlier showing again is kept aside on both as a removal, the value null; a
     version chosen with resolve stands on both. */
  async function sameScene(chooser) {
    const { w, a, b } = await twoOn("c8x");
    a.desk.keys[L8] = JSON.stringify({ cardOrder: ["c5", "c6", "c7"], hidden: ["c0"] });
    await settle(a, b);
    a.down.on = true; b.down.on = true;
    w.R.clock.now += MIN;
    repack(b, p => p.hidden.push("c5"));
    w.R.clock.now += MIN;
    repack(b, p => { p.hidden = p.hidden.filter(id => id !== "c5"); });
    repack(b, p => p.hidden.push("c7"));
    w.R.clock.now += MIN;
    repack(a, p => p.hidden.push("c5"));
    repack(a, p => p.hidden.push("c6"));
    a.down.on = false; b.down.on = false;
    await settle(a, b);
    const own = setOf(packOf(a).hidden) === setOf(["c0", "c5", "c6", "c7"]) && setOf(packOf(b).hidden) === setOf(["c0", "c5", "c6", "c7"]);
    const all = a.kept.concat(b.kept);
    /* The one conflict kept on both computers: the earlier showing again, b's own on b and taken from b on a, as a removal. */
    const one = all.length === 2 && b.kept.length === 1 && b.kept[0].item.indexOf("c5") >= 0 && b.kept[0].value === null
      && a.kept.length === 1 && a.kept[0].item === b.kept[0].item && a.kept[0].value === null
      && b.sync().state().kept.length === 1 && a.sync().state().kept.length === 1;
    /* Chosen on either computer, by the value alone: the showing again kept aside on b, or the hide in place on a. */
    let chosen = false;
    if (one) {
      w.R.clock.now += MIN;
      const at = chooser === "a" ? a : b, want = chooser === "a" ? ["c0", "c5", "c6", "c7"] : ["c0", "c6", "c7"];
      at.sync().resolve(at.kept[0].item, chooser === "a" ? JSON.stringify("c5") : null);
      await settle(a, b);
      chosen = setOf(packOf(a).hidden) === setOf(want) && setOf(packOf(b).hidden) === setOf(want)
        && a.sync().state().kept.length === 0 && b.sync().state().kept.length === 0 && a.kept.length + b.kept.length === 2;
    }
    return { ok: own && one && chosen, detail: brief({ own, one, chosen, a: packOf(a).hidden, b: packOf(b).hidden, kept: all.map(k => k.item.slice(-12) + "=" + k.value) }) };
  }
  /* C10, the outbox: a's store certificate lapses (two days offline, then the service unreached while online): its edits wait in its own
     place, nothing is sent; at the next look that is on, sync resumes by itself, sends what waited and takes what came. */
  async function outboxScene() {
    const { w, a, b } = await twoOn("c10");
    a.desk.keys.eUiLang = "en";
    a.desk.keys["e3f9a1~Pack"] = JSON.stringify({ edits: { c9: "before" } });
    await settle(a, b);
    /* Changed just before the lapse is met, not yet merged: it waits as anything made while paused does. */
    a.desk.keys["e3f9a1~Pack"] = JSON.stringify({ edits: { c9: "at the lapse" } });
    w.R.clock.now += 2 * DAY;
    w.serviceSent.down = true;
    const paused = await a.look();
    const stopped = !a.sync().running();
    a.desk.files["Paused.ec"] = "{\"made\":\"offline\"}";
    a.edit();
    const sentWhilePaused = w.uploads.length;
    await a.cycle();
    const quiet = w.uploads.length === sentWhilePaused;
    w.serviceSent.down = false;
    const bl = await b.look();
    b.desk.keys.eTheme = "dark";
    b.edit(); await b.cycle();
    const back = await a.look();
    await settle(a, b);
    const ok = paused.state === "paused" && stopped && quiet && bl.state === "on" && back.state === "on" && a.sync().running()
      && b.desk.keys["e3f9a1~Pack"] === JSON.stringify({ edits: { c9: "at the lapse" } }) && b.desk.files["Paused.ec"] === "{\"made\":\"offline\"}" && a.desk.keys.eTheme === "dark";
    return { ok, detail: brief({ paused: paused.state, stopped, quiet, back: back.state, atLapse: b.desk.keys["e3f9a1~Pack"] === JSON.stringify({ edits: { c9: "at the lapse" } }), sent: b.desk.files["Paused.ec"] === "{\"made\":\"offline\"}", took: a.desk.keys.eTheme || null }) };
  }
  /* A computer that joins while another is open and syncing (c, already on beside a): a fetches the joiner's files at once and drops them,
     its roster not naming the joiner yet. At a's next look the roster names it, and those files are listed again and taken, a catalog and a
     setting alike, with nothing fetched again that a already took (c's, one of them sent after the joiner's). Open: a keeps its channel; reopened: Etiuda quit and opened before
     that look, a new channel over the same mirror. */
  async function lateJoinScene(reopened) {
    const { w, a, b: c } = await twoOn("c13" + (reopened ? "r" : "o"));
    c.desk.keys.eTheme = "dark";
    c.desk.files["Theirs.ec"] = "{\"made\":\"on c\"}";
    await settle(a, c);
    const tookC = a.desk.keys.eTheme === "dark" && a.desk.files["Theirs.ec"] === "{\"made\":\"on c\"}";
    w.R.clock.now += HOUR;
    const b = computer(w, "late");
    b.desk.files["Mine.ec"] = "{\"made\":\"on b\"}";
    b.desk.keys.eMotionOff = "1";
    b.down.log = [];
    const lb = await b.look();
    await settle(b);
    c.desk.keys.eTheme = "light";
    c.edit(); await c.cycle();
    await settle(a);
    const tookLater = a.desk.keys.eTheme === "light";
    const dropped = !has(a.desk.files, "Mine.ec") && !has(a.desk.keys, "eMotionOff");
    if (reopened) a.restart();
    a.down.log = [];
    await a.look();
    await settle(a);
    const sentByB = new Set(b.down.log.filter(x => x.startsWith("PUT ")).map(x => x.slice(4)));
    const fetched = a.down.log.filter(x => x.startsWith("GET ")).map(x => x.slice(4));
    const onlyB = fetched.length > 0 && fetched.every(id => sentByB.has(id));
    const took = a.desk.files["Mine.ec"] === "{\"made\":\"on b\"}" && a.desk.keys.eMotionOff === "1";
    const ok = tookC && tookLater && lb.state === "on" && dropped && took && onlyB;
    return { ok, detail: brief({ tookC, tookLater, b: lb.state, dropped, took, fetched: fetched.length, onlyB }) };
  }
  /* Two computers' first looks at once over a person with no row: the service takes one's keys and answers the other that a row stands, which
     adopts it; one store, its one replacement the maker's own making at the relay, none ended, and what each computer held reaches the other. */
  async function raceScene() {
    const w = worldOf("race"), a = computer(w, "a"), b = computer(w, "b");
    a.desk.keys["e3f9a1~Pack"] = JSON.stringify({ edits: { c1: "a's" } });
    b.desk.files["Late.ec"] = "{\"made\":\"on b\"}";
    const [la, lb] = await Promise.all([a.look(), b.look()]);
    const creates = w.f.sent.filter(x => JSON.parse(x).act === "create").length, replaces = w.serviceSent.filter(x => { const j = JSON.parse(x); return j.extra && j.extra.replace === true; }).length;
    w.R.clock.now += MIN;
    await a.look(); await b.look();
    await settle(a, b);
    const one = la.state === "on" && lb.state === "on" && la.keys.rt === lb.keys.rt && la.keys.k === lb.keys.k;
    const ok = one && creates === 2 && replaces === 1 && w.serviceSent.notices.length === 0 && b.desk.keys["e3f9a1~Pack"] === a.desk.keys["e3f9a1~Pack"] && a.desk.files["Late.ec"] === "{\"made\":\"on b\"}";
    return { ok, detail: brief({ a: la.state, b: lb.state, one, creates, replaces, ended: w.serviceSent.notices.length, edit: b.desk.keys["e3f9a1~Pack"] === a.desk.keys["e3f9a1~Pack"], file: a.desk.files["Late.ec"] }) };
  }

  /* C11, the person's seat goes: the store made at T0, its computer looking once a day as the shell does at each renewal, the seat gone
     at L, sixty days on, past the relay's longest grant span; then a day at a time, the store's alarm rung as the runtime rings it. Answers
     what the person meets: whether the store still worked the day before L, the last look's state after L, the instant of a sweep the
     relay's row tells (none: the service alone ends a store), and the day the store was found emptied, 200 days asked. */
  const L_AT = 60;
  async function seatScene(name, seat) {
    const w = worldOf(name), a = computer(w, "a");
    const L = T0 + L_AT * DAY;
    w.serviceSent.seat = Object.assign({ lost: Infinity }, seat(L));
    const first = await a.look();
    if (first.state !== "on") throw new Error("the store did not come on: " + first.state);
    const rt = first.keys.rt;
    a.desk.keys.eTheme = "dark";
    await settle(a);
    const teamAt = () => { const s = w.R.stores.get(rt); return s ? s.get("team") : null; };
    let before = null;
    for (let d = 1; w.R.clock.now + DAY < L; d++) {
      w.R.clock.now = T0 + d * DAY;
      await a.look();
      await w.R.ring(rt);
      if (w.R.clock.now + DAY >= L) before = C.lapseOf(teamAt(), w.R.clock.now).state;
    }
    w.R.clock.now = L;
    const after = await a.look();
    const row = teamAt(), swept = row ? C.lapseOf(row, L).swept : null;
    let emptied = null;
    for (let d = 1; d <= 200 && emptied === null; d++) {
      w.R.clock.now = L + d * DAY;
      await a.look();
      await w.R.ring(rt);
      if (!teamAt()) emptied = d;
    }
    return { before, after: after.state, running: a.sync().running(), swept, emptied };
  }
  const SEATS = {
    C11t: L => ({ trialEnds: L }),
    C11u: L => ({ trialEnds: L + 40 * DAY, lost: L }),
    C11p: L => ({ paidUntil: L }),
    C11f: L => ({ paidUntil: L + 365 * DAY, lost: L }),
  };
  const seatLeg = id => async () => {
    const r = await seatScene(id.toLowerCase(), SEATS[id]);
    const ok = r.before === "working" && r.after !== "on" && !r.running && r.swept === null && r.emptied === null;
    return { ok, detail: brief(r) };
  };

  /* C12, a store the service ended, made again: two computers on one store, both away when it is ended (`away`, the seat held
     again by the time they look), or the seat lost, the store ended, and a seat bought again (`regained`). At the next look a fresh store stands in the
     folder, the first computer back made it, the second adopts it, and an edit made on each while away reaches the other. */
  async function remakeScene(name, way) {
    const w = worldOf(name), a = computer(w, "a"), b = computer(w, "b");
    const L = T0 + 10 * DAY;
    w.serviceSent.seat = way === "away" ? { lost: Infinity, paidUntil: T0 + 400 * DAY } : { lost: Infinity, trialEnds: L };
    if ((await a.look()).state !== "on" || (await b.look()).state !== "on") throw new Error("the store did not come on");
    await a.look();
    a.desk.keys.eTheme = "dark";
    await settle(a, b);
    const rt = a.sealed.keys.rt, row = () => (w.R.stores.get(rt) ? w.R.stores.get(rt).get("team") : null);
    for (let d = 1; w.R.clock.now + DAY < L; d++) { w.R.clock.now = T0 + d * DAY; await a.look(); await b.look(); await w.R.ring(rt); }
    /* Away: no look at all; regained: looks go on, refused once the trial is over. The service ends the store on the 90th day. */
    let endedOn = null;
    for (let d = 0; d <= 120 && endedOn === null; d++) {
      w.R.clock.now = L + d * DAY;
      if (way === "regained") { await a.look(); await b.look(); }
      await w.R.ring(rt);
      if (d === 90) await w.serviceSent.end(rt);
      if (!row()) endedOn = d;
    }
    a.desk.keys.eUiLang = "pl";
    b.desk.files["Away.ec"] = "{\"made\":\"while away\"}";
    if (way === "regained") w.serviceSent.seat = { lost: Infinity, paidUntil: w.R.clock.now + 400 * DAY };
    w.R.clock.now += DAY;
    const la = await a.look(), lb = await b.look();
    await a.look();
    await settle(a, b);
    const fresh = !!la.keys && la.keys.rt !== rt && !!lb.keys && lb.keys.rt === la.keys.rt && la.made === true && lb.made !== true;
    const reached = b.desk.keys.eUiLang === "pl" && a.desk.files["Away.ec"] === "{\"made\":\"while away\"}" && b.desk.keys.eTheme === "dark";
    const ok = endedOn === 90 && la.state === "on" && lb.state === "on" && fresh && reached && !row();
    return { ok, detail: brief({ endedOn, a: la.state, b: lb.state, fresh, aMade: la.made, reached, oldGone: !row() }) };
  }

  /* E2: a store ended by Off everywhere, then adopted again. This computer's Clear, made while it stood ended, is worded as this computer's only, so
     the old ledger is set aside, dated and kept, and the new store starts as a joining one: the other computer keeps its cards. The control makes no Clear. */
  async function endedAdoptScene(clear) {
    const { w, a, b } = await twoOn(clear === false ? "e2c" : "e2");
    const L = "e3f9a1~Pack", ids = c => { try { return (JSON.parse(c.desk.keys[L] || "{}").custom || []).map(x => x.id).sort().join(); } catch { return "?"; } };
    a.desk.keys[L] = JSON.stringify({ custom: [{ id: "u1", t: "Card u1" }, { id: "u2", t: "Card u2" }] });
    await settle(a, b);
    const bHad = ids(b), oldRt = a.sealed.keys.rt;
    a.stopAll(); b.stopAll();
    a.sealed.keys = null; b.sealed.keys = null; w.f.text = null;
    const ledgerKept = Object.keys(a.sync().state().ledger).length > 0;
    if (clear !== false) delete a.desk.keys[L];
    const la = await a.look(true), lb = await b.look(true);
    await a.look(true);
    await settle(a, b);
    const newRt = la.keys ? la.keys.rt : "";
    const heldAside = a.asides.length === 1 && Object.keys(a.asides[0].ledger).length > 0 && a.asides[0].rt === oldRt;
    const ok = bHad === "u1,u2" && ledgerKept && la.state === "on" && lb.state === "on" && !!newRt && newRt !== oldRt && ids(b) === "u1,u2" && heldAside;
    return { ok, detail: brief({ bHad, ledgerKept, newStore: !!newRt && newRt !== oldRt, a: ids(a), b: ids(b), asides: a.asides.length, heldAside }) };
  }
  /* E3: after Off everywhere, a edits a card while the store stands ended; b turns On first and makes the new store, and a adopts it after.
     The edit is a's own change since its last merge, so it stands on both. The control hands no ended flag, the ledger carried. `stamp`: the
     edit carries its save time, earlier than b's adoption, so b's card, unchanged since its last merge, must not stand over it by time. */
  async function editWhileEndedScene(ended, stamp) {
    const { w, a, b } = await twoOn((ended ? "e3" : "e3c") + (stamp ? "s" : ""));
    const L = "e3f9a1~Pack", EDIT = "Card u1 edited while ended";
    const text = c => { try { const x = (JSON.parse(c.desk.keys[L] || "{}").custom || []).find(x => x.id === "u1"); return x ? x.t : "-"; } catch { return "?"; } };
    a.desk.keys[L] = JSON.stringify({ custom: [{ id: "u1", t: "Card u1" }] });
    await settle(a, b);
    const bHad = text(b);
    a.stopAll(); b.stopAll();
    a.sealed.keys = null; b.sealed.keys = null; w.f.text = null;
    w.R.clock.now += 3600e3;
    a.desk.keys[L] = JSON.stringify({ custom: [{ id: "u1", t: EDIT }] });
    if (stamp) { const at = w.R.clock.now; a.desk.savedAt = {}; for (const i of Object.keys(SY.localItems(a.desk.keys, {}, []))) a.desk.savedAt[i] = at; }
    w.R.clock.now += 3600e3;
    const lb = await b.look(ended), la = await a.look(ended);
    await b.look(ended);
    await settle(a, b); await settle(b, a);
    const keptOnA = a.kept.filter(k => k.item.indexOf("u1") >= 0).length;
    /* The edit stands as a's own write, stamped when made: one taken as held before is stamped 0 and meets b's card in a tie by desk id. */
    const entries = Object.keys(a.sync().state().ledger).filter(i => i.indexOf("u1") >= 0).map(i => a.sync().state().ledger[i]);
    const ownWrite = entries.length > 0 && entries.every(e => e.by === a.me.id && e.t > 0);
    const ok = bHad === "Card u1" && lb.state === "on" && la.state === "on" && text(a) === EDIT && text(b) === EDIT && a.asides.length === (ended ? 1 : 0) && ownWrite;
    return { ok, detail: brief({ bHad, bMade: lb.made, aMade: la.made, a: text(a), b: text(b), keptOnA, asides: a.asides.length, ownWrite }) };
  }
  /* E4: after Off everywhere, b deletes card u2 and makes the new store, a adopting it after. `after`: b deletes it once it has turned On,
     before its first merge reached the relay: the person's removal under the new store, so u2 is gone from both. `ended`: b deletes it
     while the store stands ended: that removal stays on b alone, and u2 comes back from a once sync is on again. */
  async function deleteWhileEndedScene(when) {
    const { w, a, b } = await twoOn("e4" + when);
    const L = "e3f9a1~Pack", ids = c => { try { return (JSON.parse(c.desk.keys[L] || "{}").custom || []).map(x => x.id).sort().join(); } catch { return "?"; } };
    a.desk.keys[L] = JSON.stringify({ custom: [{ id: "u1", t: "Card u1" }, { id: "u2", t: "Card u2" }] });
    await settle(a, b);
    const bHad = ids(b);
    a.stopAll(); b.stopAll();
    a.sealed.keys = null; b.sealed.keys = null; w.f.text = null;
    w.R.clock.now += 3600e3;
    const del = () => { b.desk.keys[L] = JSON.stringify({ custom: [{ id: "u1", t: "Card u1" }] }); };
    if (when === "ended") del();
    const lb = await b.look(true);
    if (when === "after") { w.R.clock.now += 60e3; del(); }
    w.R.clock.now += 3600e3;
    const la = await a.look(true);
    await b.look(false);
    await settle(a, b); await settle(b, a);
    const want = when === "after" ? "u1" : "u1,u2";
    const ok = bHad === "u1,u2" && lb.state === "on" && la.state === "on" && lb.made === true && ids(b) === want && ids(a) === want;
    return { ok, detail: brief({ when, bHad, bMade: lb.made, a: ids(a), b: ids(b), keptA: a.kept.length, keptB: b.kept.length }) };
  }

  /* G5a: a catalog file and an edit another computer made that this one could not put in place (a write that failed, a patch refused)
     are not taken as taken: nothing is recorded as removed, the other computer keeps both, and they arrive once the desk takes them. */
  async function unappliedScene() {
    const { w, a, b } = await twoOn("g5a");
    const L = "e3f9a1~Pack";
    b.desk.files["New.ec"] = "{\"v\":1}";
    b.desk.keys[L] = JSON.stringify({ edits: { c1: "from b" } });
    a.desk.refuse = new Set(["f:New.ec", "k:" + L]);
    await settle(a, b);
    const missed = !a.desk.files["New.ec"] && !a.desk.keys[L];
    a.desk.refuse = null;
    await settle(a, b);
    const ok = missed && b.desk.files["New.ec"] === "{\"v\":1}" && a.desk.files["New.ec"] === "{\"v\":1}" && !!b.desk.keys[L] && a.desk.keys[L] === b.desk.keys[L]
      && a.kept.length === 0 && b.kept.length === 0;
    return { ok, detail: brief({ missedWhileRefused: missed, bKeepsFile: !!b.desk.files["New.ec"], aGotFile: !!a.desk.files["New.ec"], bKeepsEdit: !!b.desk.keys[L], aGotEdit: a.desk.keys[L] === b.desk.keys[L], keptA: a.kept.length, keptB: b.kept.length }) };
  }
  /* G5b: a catalog file grown past the cap, and a layer value past its own, on the computer that has them: left out of what it syncs, never
     recorded as removed, so the other computer keeps its copy and its layer. */
  async function oversizeScene() {
    const { w, a, b } = await twoOn("g5b");
    const L = "e3f9a1~Pack";
    a.desk.files["Big.ec"] = "{\"v\":1}";
    a.desk.keys[L] = JSON.stringify({ edits: { c1: "small" } });
    await settle(a, b);
    const shared = b.desk.files["Big.ec"] === "{\"v\":1}" && b.desk.keys[L] === a.desk.keys[L];
    a.desk.files["Big.ec"] = "{\"v\":\"" + "x".repeat(SY.CATALOG_MAX) + "\"}";
    a.desk.keys[L] = JSON.stringify({ edits: { c1: "y".repeat(8 * 1024 * 1024) } });
    await settle(a, b);
    const ok = shared && b.desk.files["Big.ec"] === "{\"v\":1}" && !!b.desk.keys[L] && JSON.parse(b.desk.keys[L]).edits.c1 === "small" && a.desk.files["Big.ec"].length > SY.CATALOG_MAX
      && b.kept.length === 0;
    return { ok, detail: brief({ shared, bKeepsFile: b.desk.files["Big.ec"] === "{\"v\":1}", bKeepsLayer: !!b.desk.keys[L], keptB: b.kept.length }) };
  }

  /* H1: what a computer holds back keeps its place in the store: a catalog it synced, held once its folder is a team's, and an edit whose
     layer then grows past its cap, the second computer away throughout. Its place keeps the catalog's bytes and its sync file the edit's
     value, so a computer that joins after takes both from this place alone, and nothing is kept aside. */
  async function heldPlaceScene() {
    const { w, a, b } = await twoOn("h1");
    const L = "e3f9a1~Pack", F = "Own.ec", text = JSON.stringify({ kind: "etiuda-catalog", format: 2, id: "own", cards: [] });
    b.down.on = true;
    a.desk.files[F] = text;
    a.desk.keys[L] = JSON.stringify({ edits: { c1: "small" } });
    await settle(a);
    a.desk.team = true;
    a.desk.keys[L] = JSON.stringify({ edits: { c1: "small" }, notes: { c2: "y".repeat(8 * 1024 * 1024) } });
    await settle(a);
    const blob = fs.existsSync(path.join(a.dir, a.sync().state().rt, SY.fileRel(a.me.id, "f:" + F)));
    w.R.clock.now += HOUR;
    const c = computer(w, "c");
    const lc = await c.look();
    await a.look();
    await settle(a, c); await settle(a, c);
    const onC = c.desk.files[F] === text, editC = !!c.desk.keys[L] && (() => { try { return JSON.parse(c.desk.keys[L]).edits.c1 === "small"; } catch { return false; } })();
    const ok = lc.state === "on" && blob && onC && editC && a.kept.length + c.kept.length === 0;
    return { ok, detail: brief({ c: lc.state, blob, onC, editC, kept: [a.kept.length, c.kept.length] }) };
  }

  /* G5d: a synced catalog file named for a Windows reserved device (CON.ec, NUL.ec, COM1.ec, LPT9.ec, case-insensitively or with
     extra dot segments) is refused by CATALOG_RE and follows, while ordinary catalog names stay accepted. */
  async function deviceNameScene() {
    const bad = ["CON.ec", "con.ec", "PRN.ec", "AUX.ec", "NUL.ec", "COM1.ec", "com9.ec", "LPT1.ec", "lpt9.ec", "CON.backup.ec", "NUL .ec"];
    const fine = ["contact.ec", "console.ec", "COM0.ec", "COM10.ec", "LPT0.ec", "my-con.ec", "null.ec"];
    const badHit = bad.filter(n => SY.CATALOG_RE.test(n) || SY.follows("f:" + n));
    const fineMiss = fine.filter(n => !SY.CATALOG_RE.test(n) || !SY.follows("f:" + n));
    const doc = { kind: SY.SYNC_KIND, format: 1, by: "k-0123456789abcdef", items: {} };
    for (const n of bad) doc.items["f:" + n] = { h: SY.sha("1"), by: "k-0123456789abcdef", t: 1, seen: {}, v: "1" };
    const read = SY.syncRead(JSON.stringify(doc), "k-0123456789abcdef");
    const ok = badHit.length === 0 && fineMiss.length === 0 && !!read && Object.keys(read.items).length === 0;
    return { ok, detail: brief({ badHit, fineMiss, readItems: read ? Object.keys(read.items).length : null }) };
  }

  /* G5p: a field or map key named __proto__ (or constructor) from another computer's sync file: not an item that follows, and put back
     into a layer it touches nothing beyond that layer; the main process's Object.prototype is never written. */
  async function protoScene() {
    const bad = ["k:e3f9a1~Pack#__proto__/polluted", "k:e3f9a1~Pack#edits/__proto__", "k:e3f9a1~Pack#constructor/polluted", "k:e3f9a1~Pack#hidden[]__proto__"];
    const fine = ["k:e3f9a1~Pack#edits/c1", "k:e3f9a1~Pack#hidden[]c__proto__d", "k:e3f9a1~Pack#prototypes"].filter(i => !SY.follows(i));
    const followed = bad.filter(i => SY.follows(i));
    const doc = { kind: SY.SYNC_KIND, format: 1, by: "k-0123456789abcdef", items: {} };
    for (const i of bad) doc.items[i] = { h: SY.sha("1"), by: "k-0123456789abcdef", t: 1, seen: {}, v: "1" };
    const read = SY.syncRead(JSON.stringify(doc), "k-0123456789abcdef");
    let text = null;
    try { text = SY.layerText({ "k:e3f9a1~Pack#__proto__/polluted": "1", "k:e3f9a1~Pack#edits/c1": "\"kept\"" }, "e3f9a1~Pack"); } catch { text = "threw"; }
    const polluted = ({}).polluted !== undefined;
    delete Object.prototype.polluted;
    const ok = followed.length === 0 && fine.length === 0 && !!read && Object.keys(read.items).length === 0 && !polluted && typeof text === "string" && text.indexOf("kept") >= 0;
    return { ok, detail: brief({ followed, refusedFine: fine, readItems: read ? Object.keys(read.items).length : null, polluted, layer: text }) };
  }

  /* G5k: the same card changed on both computers offline, round after round, b's change the later each round: each round's earlier
     version is kept aside, and one its own writer has since overtaken is let go, so each computer keeps a's last round alone, not one
     per round. */
  async function keptGrowthScene() {
    const { w, a, b } = await twoOn("g5k");
    const L = "e3f9a1~Pack", C1 = "k:" + L + "#edits/c1";
    a.desk.keys[L] = JSON.stringify({ edits: { c1: "start" } });
    await settle(a, b);
    for (let round = 1; round <= 3; round++) {
      a.down.on = true; b.down.on = true;
      w.R.clock.now += MIN;
      a.desk.keys[L] = JSON.stringify({ edits: { c1: "a" + round } });
      a.edit();
      w.R.clock.now += MIN;
      b.desk.keys[L] = JSON.stringify({ edits: { c1: "b" + round } });
      b.edit();
      a.down.on = false; b.down.on = false;
      await settle(a, b);
    }
    const keptA = a.sync().state().kept.filter(k => k.item === C1), keptB = b.sync().state().kept.filter(k => k.item === C1);
    const last = sha(JSON.stringify("a3"));
    const ok = keptA.length === 1 && keptB.length === 1 && keptA[0].by === a.me.id && keptB[0].by === a.me.id && keptA[0].h === last && keptB[0].h === last;
    return { ok, detail: brief({ keptA: keptA.length, keptB: keptB.length }) };
  }
  /* G5i: another computer's sync file past ITEMS_MAX items is refused whole, never read as its first ITEMS_MAX with the rest dropped. */
  async function itemsCapScene() {
    const by = "k-0123456789abcdef", items = {};
    for (let i = 0; i <= 65536; i++) items["k:e" + i.toString(36) + "~Pack#edits/c"] = { h: null, by, t: 1, seen: {} };
    const over = SY.syncRead(JSON.stringify({ kind: SY.SYNC_KIND, format: 1, by, items }), by);
    delete items[Object.keys(items)[0]];
    const at = SY.syncRead(JSON.stringify({ kind: SY.SYNC_KIND, format: 1, by, items }), by);
    const ok = over === null && !!at && Object.keys(at.items).length === 65536;
    return { ok, detail: brief({ overRead: over === null ? "refused" : Object.keys(over.items).length, atCap: at ? Object.keys(at.items).length : null }) };
  }

  /* J1: a second computer joins a store that holds content, an hour after the first set its settings and deleted its sample, holding
     what it had before its first sign-in: its settings give way to the store's, its untouched sample is removed as the store says
     rather than bringing the deleted one back, its own card and catalog stand on both, a setting only it holds reaches the store, and
     no version is kept, since nothing was changed on two computers. */
  async function joinScene() {
    const w = worldOf("j1"), a = computer(w, "a");
    a.desk.files["sample-catalog.ec"] = SAMPLE;
    if ((await a.look()).state !== "on") throw new Error("the store did not come on");
    await settle(a);
    a.desk.keys.eTheme = "dark";
    a.desk.keys.eUiLang = "pl";
    delete a.desk.files["sample-catalog.ec"];
    await settle(a);
    w.R.clock.now += HOUR;
    const b = computer(w, "b");
    Object.assign(b.desk.keys, { eTheme: "light", eUiLang: "en", eMotionOff: "1", [L8]: JSON.stringify({ custom: [{ id: "u:mine", c: "k1", t: { en: "made before sign-in" } }] }) });
    b.desk.files["sample-catalog.ec"] = SAMPLE;
    b.desk.files["Mine.ec"] = "{\"made\":\"before sign-in\"}";
    const lb = await b.look();
    await a.look();
    await settle(a, b);
    const store = a.desk.keys.eTheme === "dark" && b.desk.keys.eTheme === "dark" && a.desk.keys.eUiLang === "pl" && b.desk.keys.eUiLang === "pl";
    const sample = !has(a.desk.files, "sample-catalog.ec") && !has(b.desk.files, "sample-catalog.ec");
    const own = a.desk.files["Mine.ec"] === "{\"made\":\"before sign-in\"}" && b.desk.files["Mine.ec"] === a.desk.files["Mine.ec"]
      && (packOf(a).custom || []).some(m => m.id === "u:mine") && (packOf(b).custom || []).some(m => m.id === "u:mine");
    const onlyHere = a.desk.keys.eMotionOff === "1" && b.desk.keys.eMotionOff === "1";
    const none = a.kept.length + b.kept.length === 0 && a.sync().state().kept.length + b.sync().state().kept.length === 0;
    return { ok: lb.state === "on" && store && sample && own && onlyHere && none,
      detail: brief({ b: lb.state, theme: [a.desk.keys.eTheme, b.desk.keys.eTheme], lang: [a.desk.keys.eUiLang, b.desk.keys.eUiLang], sample: [has(a.desk.files, "sample-catalog.ec"), has(b.desk.files, "sample-catalog.ec")],
        own, onlyHere, kept: [a.sync().state().kept.length, b.sync().state().kept.length] }) };
  }

  /* C2b: a catalog written on a reaches b; a then leaves the store (This computer), and c joins: the catalog's entry on b still names a
     as its writer, and its bytes are under b's place alone, so c takes them from there, by their hash. */
  async function leftWriterScene() {
    const { w, a, b } = await twoOn("c2b");
    const X = JSON.stringify({ kind: "etiuda-catalog", format: 2, id: "work", cards: [] });
    a.desk.files["Work.ec"] = X;
    await settle(a, b);
    const onB = b.desk.files["Work.ec"] === X && !!b.sync().state().ledger["f:Work.ec"] && b.sync().state().ledger["f:Work.ec"].by === a.me.id;
    const la = await a.look();
    const left = await ST.storeLeave({ keys: a.sealed.keys, relay: relayIo(w.R, w.relaySent, a.me) });
    a.stopAll();
    const c = computer(w, "c");
    const lc = await c.look();
    await b.look();
    await settle(b, c);
    /* The relay's list, which is the store's (before it was, the folder's file's). */
    const listed = la.keys && w.R.stores.get(la.keys.rt) ? w.R.stores.get(la.keys.rt).list("dev:").map(([k]) => k.slice(4)) : [];
    const ok = onB && left.ok === true && lc.state === "on" && listed.indexOf(a.me.id) < 0 && c.desk.files["Work.ec"] === X && c.kept.length === 0;
    return { ok, detail: brief({ onB, left: left.ok, c: lc.state, aListed: listed.indexOf(a.me.id) >= 0, onC: c.desk.files["Work.ec"] === X, keptC: c.kept.length }) };
  }

  /* S6: one version stands where two computers wrote the same bytes, the winner's own `seen` lower than what the other's entry shows; a
     later edit here is then made over both, so the next merge keeps no copy and calls nothing a conflict. Once with another computer's
     entry the one taken (the review's own sequence), once with this computer's own entry the one that stands. */
  async function seenScene() {
    const A = "k-" + "a".repeat(16), B = "k-" + "b".repeat(16), Cc = "k-" + "c".repeat(16), item = "k:e3f9a1~Pack#notes/c1";
    const v3 = JSON.stringify("v3"), v4 = JSON.stringify("v4"), h3 = SY.sha(v3), dark = { h: SY.sha("dark"), by: A, t: 1, seen: {} };
    const eC = { h: h3, by: Cc, t: 100, seen: { [B]: 200 }, v: v3 };
    const round = (ledger, theirs, now1, now2) => {
      const r1 = SY.mergeOnce({ me: A, now: now1, state: { ledger, kept: [] }, local: Object.assign({ "k:eTheme": "dark" }, ledger[item] ? { [item]: v3 } : {}), theirs });
      const r2 = SY.mergeOnce({ me: A, now: now2, state: r1.state, local: { "k:eTheme": "dark", [item]: v4 }, theirs });
      return { seenC: (r1.state.ledger[item] || { seen: {} }).seen[Cc], copies: r2.copies.length, kept: r2.state.kept.length, stands: !!r2.state.ledger[item] && r2.state.ledger[item].h === SY.sha(v4) };
    };
    const taken = round({ "k:eTheme": dark }, [{ by: B, items: { [item]: { h: h3, by: B, t: 300, seen: { [Cc]: 50 }, v: v3 } } }, { by: Cc, items: { [item]: eC } }], 50, 80);
    const own = round({ "k:eTheme": dark, [item]: { h: h3, by: A, t: 300, seen: { [Cc]: 50 } } }, [{ by: Cc, items: { [item]: { h: h3, by: Cc, t: 100, seen: {}, v: v3 } } }], 350, 400);
    const good = x => x.seenC === 100 && x.copies === 0 && x.kept === 0 && x.stands;
    return { ok: good(taken) && good(own), detail: brief({ taken, own }) };
  }

  /* SA: the same value written on two computers, each merging the other's first entry before either sends again (a setting, a card starred,
     a catalog removed): each stands made over the other, and every merge after, on both computers, runs, keeps the value, keeps nothing
     and moves nothing. mergeOnce alone. */
  async function sameValueScene() {
    const A = "k-" + "a".repeat(16), B = "k-" + "b".repeat(16);
    const placed = (r, me) => SY.syncRead(r.own[SY.syncRel(me)], me);
    const one = (item, local, files) => {
      const fileOf = (by, it, h) => (files && files[it] && SY.sha(files[it]) === h ? files[it] : null);
      const a0 = SY.mergeOnce({ me: A, now: 100, state: { ledger: {}, kept: [] }, local, theirs: [] });
      const b0 = SY.mergeOnce({ me: B, now: 200, state: { ledger: {}, kept: [] }, local, theirs: [] });
      const a1 = SY.mergeOnce({ me: A, now: 300, state: a0.state, local, theirs: [placed(b0, B)], fileOf });
      const b1 = SY.mergeOnce({ me: B, now: 300, state: b0.state, local, theirs: [placed(a0, A)], fileOf });
      const out = { ran: true, moved: 0, copies: 0, kept: 0, stands: true };
      try {
        let sa = a1, sb = b1;
        for (let i = 0; i < 3; i++) {
          const na = SY.mergeOnce({ me: A, now: 400 + i, state: sa.state, local, theirs: [placed(sb, B)], fileOf });
          const nb = SY.mergeOnce({ me: B, now: 400 + i, state: sb.state, local, theirs: [placed(sa, A)], fileOf });
          out.moved += Object.keys(na.patch).length + Object.keys(nb.patch).length;
          out.copies += na.copies.length + nb.copies.length;
          sa = na; sb = nb;
        }
        out.kept = sa.state.kept.length + sb.state.kept.length;
        const h = has(local, item) ? SY.sha(local[item]) : null;
        out.stands = !!sa.state.ledger[item] && sa.state.ledger[item].h === h && !!sb.state.ledger[item] && sb.state.ledger[item].h === h;
      } catch (e) { out.ran = String(e && e.message || e).slice(0, 80); }
      return out;
    };
    const setting = one("k:eTheme", { "k:eTheme": "dark" });
    const star = one("k:e3f9a1~Pack#favourites[]c1", { "k:e3f9a1~Pack#favourites[]c1": JSON.stringify("c1") });
    const good = x => x.ran === true && x.moved === 0 && x.copies === 0 && x.kept === 0 && x.stands;
    return { ok: good(setting) && good(star), detail: brief({ setting, star }) };
  }

  const seat = c => { const s = c.sync(); if (typeof s.seated === "function") s.seated(); };
  /* J5: a second computer joins while the first, which made the store, has sent nothing yet (offline since its look): the joiner still
     joins, so its own setting and its untouched sample give way to the first computer's setting and its removal of the sample once those
     arrive, nothing kept. Each computer's account seated (sync.cjs seated, as main.js storeMine calls it) before its look. */
  async function joinEarlyScene() {
    const F = "sample-catalog.ec";
    const w = worldOf("j5"), a = computer(w, "a");
    a.desk.files[F] = SAMPLE; a.desk.keys.eTheme = "light";
    seat(a);
    a.down.on = true;
    if ((await a.look()).state !== "on") throw new Error("the store did not come on");
    w.R.clock.now += MIN;
    a.desk.keys.eTheme = "dark"; delete a.desk.files[F];
    a.edit();
    w.R.clock.now += HOUR;
    const b = computer(w, "b");
    b.desk.files[F] = SAMPLE; b.desk.keys.eTheme = "blue";
    seat(b);
    const lb = await b.look();
    await a.look();
    await settle(b);
    a.down.on = false;
    await settle(a, b); await settle(a, b);
    const held = { a: a.desk.keys.eTheme, b: b.desk.keys.eTheme, sampleA: has(a.desk.files, F), sampleB: has(b.desk.files, F), kept: a.kept.length + b.kept.length, join: b.sync().state().join };
    const ok = lb.state === "on" && held.a === "dark" && held.b === "dark" && !held.sampleA && !held.sampleB && held.kept === 0;
    return { ok, detail: brief(held) };
  }
  /* J6: a joining computer's changes made after its account was seated and before its first cycle reaches the store are its own writes:
     a setting changed then stands over the store's on both computers, and the shipped sample it removed then stays removed on both, the
     first computer's copy kept there, where what it held when seated gives way. */
  async function joinSinceScene() {
    const F = "sample-catalog.ec";
    const w = worldOf("j6"), a = computer(w, "a");
    a.desk.files[F] = SAMPLE; a.desk.keys.eUiLang = "de"; a.desk.keys.eTheme = "light";
    seat(a);
    if ((await a.look()).state !== "on") throw new Error("the store did not come on");
    await settle(a);
    w.R.clock.now += HOUR;
    const b = computer(w, "b");
    b.desk.files[F] = SAMPLE; b.desk.keys.eUiLang = "en"; b.desk.keys.eTheme = "dark";
    seat(b);
    w.R.clock.now += MIN;
    b.desk.keys.eUiLang = "pl"; delete b.desk.files[F];
    b.down.on = true;
    const lb = await b.look();
    await a.look();
    b.down.on = false;
    await settle(a, b); await settle(a, b);
    const held = { a: a.desk.keys.eUiLang, b: b.desk.keys.eUiLang, themeB: b.desk.keys.eTheme, sampleA: has(a.desk.files, F), sampleB: has(b.desk.files, F) };
    const ok = lb.state === "on" && held.a === "pl" && held.b === "pl" && held.themeB === "light" && !held.sampleA && !held.sampleB;
    return { ok, detail: brief(held) };
  }

  /* U1: a computer joining a store whose first merge's desk write is refused for one item (the setting the store holds): the merge has not
     finished, so the next one judges as it would have. The joiner is still joining, its setting held before it joined gives way, and the
     first computer's later setting stands on both once the desk takes it; what the refused merge did put in place stands too. */
  async function joinRefusedScene() {
    const w = worldOf("u1"), a = computer(w, "a");
    a.desk.keys.eUiLang = "de"; a.desk.keys.eTheme = "dark";
    seat(a);
    if ((await a.look()).state !== "on") throw new Error("the store did not come on");
    await settle(a);
    w.R.clock.now += HOUR;
    const b = computer(w, "b");
    b.desk.keys.eUiLang = "en"; b.desk.keys.eTheme = "light";
    seat(b);
    b.desk.refuse = new Set(["k:eTheme"]);
    const lb = await b.look();
    await a.look();
    await settle(a, b);
    const whileRefused = { a: a.desk.keys.eTheme, b: b.desk.keys.eTheme, langB: b.desk.keys.eUiLang };
    b.desk.refuse = null;
    w.R.clock.now += MIN;
    await settle(a, b); await settle(a, b);
    const held = { whileRefused, a: a.desk.keys.eTheme, b: b.desk.keys.eTheme, langA: a.desk.keys.eUiLang, langB: b.desk.keys.eUiLang, kept: a.kept.length + b.kept.length };
    /* The same on a joiner whose catalog folder was a team's when it joined: what it held back then still counts as held before it
       joined once the folder is its own again, so its older catalog gives way to the first computer's. */
    const w2 = worldOf("u1t"), c = computer(w2, "c"), F = "Harbour.ec";
    c.desk.keys.eTheme = "dark"; c.desk.keys.eUiLang = "de"; c.desk.files[F] = "{\"v\":\"c\"}";
    seat(c);
    if ((await c.look()).state !== "on") throw new Error("the store did not come on");
    await settle(c);
    w2.R.clock.now += HOUR;
    const d = computer(w2, "d");
    d.desk.keys.eTheme = "light"; d.desk.keys.eUiLang = "en"; d.desk.files[F] = "{\"v\":\"d\"}"; d.desk.team = true;
    seat(d);
    d.desk.refuse = new Set(["k:eTheme"]);
    await d.look();
    await c.look();
    await settle(c, d);
    d.desk.refuse = null;
    w2.R.clock.now += MIN;
    await settle(c, d);
    d.desk.team = false;
    w2.R.clock.now += MIN;
    await settle(c, d); await settle(c, d);
    const team = { themeD: d.desk.keys.eTheme, fileC: c.desk.files[F], fileD: d.desk.files[F] };
    const ok = lb.state === "on" && whileRefused.a === "dark" && whileRefused.b === "light" && whileRefused.langB === "de"
      && held.a === "dark" && held.b === "dark" && held.langA === "de" && held.langB === "de"
      && team.themeD === "dark" && team.fileC === "{\"v\":\"c\"}" && team.fileD === "{\"v\":\"c\"}";
    return { ok, detail: brief(Object.assign(held, { team })) };
  }

  /* K15: a version kept here (A's earlier catalog) is let go only once the version overtaking it is here: A's later write whose sync file
     came before its bytes leaves the kept entry standing and takes nothing; once the bytes come, it is taken and the kept one let go. The
     same where both changed it again, the overtaking side's bytes missing. mergeOnce alone. */
  async function keptArrivedScene() {
    const A = "k-" + "a".repeat(16), B = "k-" + "b".repeat(16), item = "f:Cat.ec";
    const v1 = "{\"v\":1}", v2 = "{\"v\":2}", v3 = "{\"v\":3}", v4 = "{\"v\":4}";
    const k1 = { item, by: A, t: 100, h: SY.sha(v1) }, mineE = { h: SY.sha(v2), by: B, t: 200, seen: {} };
    const run = (theirsE, local, files) => SY.mergeOnce({ me: B, now: 500, state: { ledger: { [item]: mineE }, kept: [k1] }, local, theirs: [{ by: A, items: { [item]: theirsE } }],
      fileOf: (by, it, h) => (files[h] || null) });
    const over = { h: SY.sha(v3), by: A, t: 300, seen: { [B]: 200 } };
    const early = run(over, { [item]: v2 }, {}), late = run(over, { [item]: v2 }, { [SY.sha(v3)]: v3 });
    const both = { h: SY.sha(v3), by: A, t: 300, seen: {} };
    const mine2 = { [item]: v4 };
    const r2 = SY.mergeOnce({ me: B, now: 500, state: { ledger: { [item]: { h: SY.sha(v4), by: B, t: 400, seen: {} } }, kept: [k1] }, local: mine2, theirs: [{ by: A, items: { [item]: both } }], fileOf: () => null });
    const held = { earlyKept: early.state.kept.length, earlyPatch: Object.keys(early.patch).length, lateKept: late.state.kept.length, latePatch: late.patch[item] === v3, conflictKept: r2.state.kept.some(k => k.by === A && k.t === 100) };
    const ok = held.earlyKept === 1 && held.earlyPatch === 0 && held.lateKept === 0 && held.latePatch && held.conflictKept;
    return { ok, detail: brief(held) };
  }

  /* R1: a removal made on A meets a new file of the same name made later on B, whose desk never held the file when B took the
     removal: B's later act stands on both, and the removal is kept as a version (the value null) on both, so each says a conflict, as a
     removal met by an edit does. Where B held the file when the removal came (moved aside there) and the person made it again, the new
     file is made over the removal, nothing kept. mergeOnce alone. */
  async function unseenRemovalScene() {
    const A = "k-" + "a".repeat(16), B = "k-" + "b".repeat(16), C = "k-" + "c".repeat(16), item = "f:Harbour.ec";
    const old = "{\"old\":1}", made = "{\"made\":1}", theme = { h: SY.sha("dark"), by: B, t: 50, seen: {} };
    const rA = { h: null, by: A, t: 200, seen: { [C]: 100 } };
    const run = (held) => {
      const local0 = Object.assign({ "k:eTheme": "dark" }, held ? { [item]: old } : {});
      const ledger0 = Object.assign({ "k:eTheme": theme }, held ? { [item]: { h: SY.sha(old), by: C, t: 100, seen: {} } } : {});
      const r1 = SY.mergeOnce({ me: B, now: 300, state: { ledger: ledger0, kept: [] }, local: local0, theirs: [{ by: A, items: { [item]: rA } }], fileOf: () => null });
      const r2 = SY.mergeOnce({ me: B, now: 400, state: r1.state, local: { "k:eTheme": "dark", [item]: made }, theirs: [{ by: A, items: { [item]: rA } }], fileOf: () => null });
      const eB = r2.state.ledger[item];
      const r3 = SY.mergeOnce({ me: A, now: 500, state: { ledger: { [item]: rA }, kept: [] }, local: {}, theirs: [{ by: B, items: { [item]: eB } }],
        fileOf: (by, it, h) => (h === SY.sha(made) ? made : null) });
      return { took: r1.patch[item] === null, standsB: !!eB && eB.h === SY.sha(made), keptB: r2.copies.filter(c => c.item === item && c.value === null).length,
        standsA: r3.patch[item] === made, keptA: r3.copies.filter(c => c.item === item && c.value === null && c.by === A).length };
    };
    const never = run(false), knew = run(true);
    const ok = never.took && never.standsB && never.keptB === 1 && never.standsA && never.keptA === 1
      && knew.took && knew.standsB && knew.keptB === 0 && knew.standsA && knew.keptA === 0;
    return { ok, detail: brief({ never, knew }) };
  }

  /* O1: a computer alone on its account's store, its sync begun again empty (Start from my account, the store folder set aside and the
     desk's synced keys and catalogs cleared; It is mine, an empty state over the same mirror and the desk as it was): it takes its own
     earlier place back in, so the desk holds the setting, the edit and the catalog the store held, the store's place holds them still,
     and a computer joining after receives them. Its later edits stand and travel as before. */
  async function ownPlaceScene() {
    const out = {};
    for (const how of ["start", "mine"]) {
      const w = worldOf("o1" + how), a = computer(w, "a");
      const L = "e3f9a1~Pack", F = "Own.ec", text = JSON.stringify({ kind: "etiuda-catalog", format: 2, id: "own", cards: [] });
      a.desk.keys.eTheme = "dark"; a.desk.keys[L] = JSON.stringify({ edits: { c1: "mine" } }); a.desk.files[F] = text;
      if ((await a.look()).state !== "on") throw new Error("the store did not come on");
      await settle(a);
      w.R.clock.now += HOUR;
      if (how === "start") { a.desk.keys = {}; a.desk.files = {}; }
      a.fresh(how === "start");
      await a.look();
      await settle(a); await settle(a);
      const back = a.desk.keys.eTheme === "dark" && !!a.desk.keys[L] && JSON.parse(a.desk.keys[L]).edits.c1 === "mine" && a.desk.files[F] === text;
      w.R.clock.now += MIN;
      a.desk.keys.eUiLang = "pl";
      await settle(a);
      w.R.clock.now += HOUR;
      const b = computer(w, "b");
      await b.look(); await a.look();
      await settle(a, b); await settle(a, b);
      const joined = b.desk.keys.eTheme === "dark" && !!b.desk.keys[L] && JSON.parse(b.desk.keys[L]).edits.c1 === "mine" && b.desk.files[F] === text && b.desk.keys.eUiLang === "pl";
      out[how] = { back, joined, kept: a.kept.length + b.kept.length, pending: a.sync().state().ownTake === true };
    }
    const ok = Object.values(out).every(x => x.back && x.joined && x.kept === 0 && !x.pending);
    return { ok, detail: brief(out) };
  }

  /* J3: the store holds no entry for the shipped sample (the first computer had none when it synced); a second computer joins with its
     sample untouched: through every merge after the first, it is never recorded as that computer's write, so the first never gets it,
     and nothing is kept. Edited there, it is the person's own and reaches the first. */
  async function joinSampleScene() {
    const w = worldOf("j3"), a = computer(w, "a");
    a.desk.keys.eTheme = "dark";
    if ((await a.look()).state !== "on") throw new Error("the store did not come on");
    await settle(a);
    w.R.clock.now += HOUR;
    const b = computer(w, "b");
    b.desk.files["sample-catalog.ec"] = SAMPLE;
    const lb = await b.look();
    await a.look();
    await settle(a, b);
    await settle(a, b);
    const quiet = !has(a.desk.files, "sample-catalog.ec") && b.desk.files["sample-catalog.ec"] === SAMPLE && !b.sync().state().ledger["f:sample-catalog.ec"]
      && a.kept.length + b.kept.length === 0 && b.desk.keys.eTheme === "dark";
    const edited = SAMPLE.replace("\"cards\":[]", "\"cards\":[],\"note\":\"mine\"");
    w.R.clock.now += MIN;
    b.desk.files["sample-catalog.ec"] = edited;
    await settle(a, b);
    const own = a.desk.files["sample-catalog.ec"] === edited && a.kept.length + b.kept.length === 0;
    return { ok: lb.state === "on" && quiet && own, detail: brief({ b: lb.state, onA: has(a.desk.files, "sample-catalog.ec"), entryOnB: !!b.sync().state().ledger["f:sample-catalog.ec"], kept: [a.kept.length, b.kept.length], quiet, own }) };
  }
  /* J4: a joining computer removes the shipped sample it joined with untouched. Where the first computer holds an entry for it (it synced
     the sample untouched, recording it, as the store's first computer does) and the joiner has not yet put that entry in place (its write
     refused): the removal is the person's own, made over the first computer's entry, so the first computer's copy goes too, the sample
     does not come back to the joiner, and nothing is kept. Where no computer holds an entry: nothing is sent and nothing comes back. */
  async function joinRemoveScene() {
    const F = "sample-catalog.ec", item = "f:" + F;
    const w = worldOf("j4"), a = computer(w, "a");
    a.desk.files[F] = SAMPLE;
    a.desk.keys.eTheme = "dark";
    if ((await a.look()).state !== "on") throw new Error("the store did not come on");
    await settle(a);
    const aEntry = !!a.sync().state().ledger[item] && a.sync().state().ledger[item].by === a.me.id;
    w.R.clock.now += HOUR;
    const b = computer(w, "b");
    b.desk.files[F] = SAMPLE;
    b.desk.refuse = new Set([item]);
    const lb = await b.look();
    await a.look();
    await settle(a, b);
    const waiting = (b.sync().state().untouched || []).indexOf(item) >= 0 && !b.sync().state().ledger[item];
    b.desk.refuse = null;
    w.R.clock.now += MIN;
    delete b.desk.files[F];
    await settle(a, b);
    await settle(a, b);
    const e = b.sync().state().ledger[item];
    const held = { aEntry, waiting, onA: has(a.desk.files, F), backOnB: has(b.desk.files, F), removalByB: !!e && e.h === null && e.by === b.me.id, kept: a.kept.length + b.kept.length };
    const w2 = worldOf("j4n"), c = computer(w2, "c");
    c.desk.keys.eTheme = "dark";
    if ((await c.look()).state !== "on") throw new Error("the store did not come on");
    await settle(c);
    w2.R.clock.now += HOUR;
    const d = computer(w2, "d");
    d.desk.files[F] = SAMPLE;
    await d.look();
    await c.look();
    await settle(c, d);
    w2.R.clock.now += MIN;
    delete d.desk.files[F];
    await settle(c, d);
    await settle(c, d);
    const none = { onC: has(c.desk.files, F), backOnD: has(d.desk.files, F), entryOnD: !!d.sync().state().ledger[item], entryOnC: !!c.sync().state().ledger[item], kept: c.kept.length + d.kept.length };
    const ok = lb.state === "on" && held.aEntry && held.waiting && !held.onA && !held.backOnB && held.removalByB && held.kept === 0
      && !none.onC && !none.backOnD && !none.entryOnD && !none.entryOnC && none.kept === 0;
    return { ok, detail: brief({ held, none }) };
  }

  /* B2: the page's copy of the desk (createDeskBridge). A write naming a tell before the one that took items behind it answers those items'
     entries before the take, and the next write nothing; a write naming that tell answers nothing; a key cleared whole is dropped from a write
     behind it; a key the page may hold but the desk lacks, under a clear of every key that follows, is dropped from a write behind it, and
     kept from a write after it; a load holds every tell before it. */
  async function bridgeScene() {
    const b = SY.createDeskBridge(), X = { h: "a".repeat(64), by: "k-" + "1".repeat(16), t: 5, seen: {} };
    const n1 = b.tell({ ePack: "{}" }, { ePack: { "k:ePack#overrides/c1": X, "k:ePack#overrides/c2": null } });
    const behind = b.write(1, ["ePack"], { ePack: n1 - 1 }), again = b.write(1, ["ePack"], { ePack: n1 - 1 });
    const n2 = b.tell({ ePack: "{}" }, { ePack: { "k:ePack#overrides/c1": X } });
    const taken = b.write(1, ["ePack"], { ePack: n2 });
    const n3 = b.tell({ ePack: null });
    const whole = b.write(1, ["ePack", "eTheme"], { ePack: n3 - 1, eTheme: n3 - 1 });
    const n4 = b.tell({}, null, k => k === "eLinksAside");
    const every = b.write(1, ["eLinksAside"], { eLinksAside: n4 - 1 }), after = b.write(1, ["eLinksAside"], { eLinksAside: n4 });
    b.tell({ eTheme: "dark" }, { eTheme: { "k:eTheme": X } });
    b.load(2);
    const loaded = b.write(2, ["eTheme"], {});
    const ok = JSON.stringify(behind.rewind) === JSON.stringify({ "k:ePack#overrides/c1": X, "k:ePack#overrides/c2": null }) && !behind.dropped.length
      && !Object.keys(again.rewind).length && !Object.keys(taken.rewind).length && whole.dropped.join() === "ePack" && every.dropped.join() === "eLinksAside"
      && !after.dropped.length && !Object.keys(loaded.rewind).length;
    return { ok, detail: brief({ behind, again, taken, whole, every, after, loaded }) };
  }

  const results = {};
  const LEGS = [
    ["O1", ownPlaceScene, "a computer alone on its account's store, its sync begun again empty (the store folder set aside, or an empty state over the mirror): it takes its own earlier place back in, the desk and the store keep everything, a computer joining after receives it, and its later edits travel"],
    ["R1", unseenRemovalScene, "a removal met by a new file of the same name made later on a computer whose desk never held it when it took the removal: the new file stands on both and the removal is kept as a version on both, a conflict; where that desk held the file, the new one is made over the removal, nothing kept"],
    ["U1", joinRefusedScene, "a joining computer whose first merge's desk write is refused for the store's setting is still joining at the next merge: its setting held before it joined gives way, the first computer's later setting stands on both once taken, and what the refused merge put in place stands"],
    ["K15", keptArrivedScene, "a kept version is let go only once the version overtaking it is here: its sync file before its bytes leaves the kept entry and takes nothing, its bytes come and it is taken and the kept let go; the same in a conflict"],
    ["J5", joinEarlyScene, "a second computer joining before the first, which made the store, has sent anything still joins: its setting and untouched sample give way to the first's setting and removal of the sample once they arrive, nothing kept"],
    ["J6", joinSinceScene, "a joining computer's setting changed and sample removed after its account was seated, before its first cycle, are its own: the setting stands on both and the sample stays removed on both, while what it held when seated gives way"],
    ["H1", heldPlaceScene, "a catalog held back once the folder is a team's, and an edit whose layer grew past its cap, keep their bytes in this computer's place: a computer joining after takes both from it alone, nothing kept aside"],
    ["SA", sameValueScene, "the same value written on two computers, each merging the other's first entry before either sends again: every merge after runs on both, the value stands, nothing kept or moved, for a setting and for a card starred"],
    ["B2", bridgeScene, "the page's copy of the desk: a write from a copy behind a tell answers what that tell took, once; one after it nothing; a key cleared whole, or held under a clear of every key, is dropped from a write behind it and kept from one after; a load holds every tell before it"],
    ["J3", joinSampleScene, "the shipped sample untouched on a computer joining a store that holds no entry for it is never recorded as that computer's write at any merge, so the other computer never gets it and nothing is kept; edited, it is the person's own and reaches the other"],
    ["J4", joinRemoveScene, "a joining computer removing the sample it joined with untouched: where the first computer holds an entry the removal travels over it, the first computer's copy goes and the sample does not return, nothing kept; where none does, nothing is sent and nothing returns"],
    ["S6", seenScene, "where one version stands over two computers' writes, each computer's seen time is the latest over every entry merged, so a later edit here is made over both: no copy kept and no conflict, with another's entry taken or this computer's own standing"],
    ["C2b", leftWriterScene, "a catalog whose writer has left the store reaches a computer that joins after, from the place of a listed computer holding it under the same hash"],
    ["J1", joinScene, "a second computer joining a store that holds content takes the store's settings, removes its untouched sample where the store removed it, keeps its own card and catalog on both, and offers a setting only it holds, with no version kept"],
    ["G5k", keptGrowthScene, "the same card changed on both computers offline three rounds running: each keeps the earlier writer's last round alone, the overtaken ones let go"],
    ["G5i", itemsCapScene, "another computer's sync file past ITEMS_MAX items is refused whole, not read with its tail dropped; one at the cap is read whole"],
    ["G5p", protoScene, "a layer field or map key named __proto__ or constructor from another computer is no item that follows, and put back into a layer never writes Object.prototype"],
    ["G5d", deviceNameScene, "a catalog file named for a Windows reserved device (CON.ec, NUL.ec, COM1-9.ec, LPT1-9.ec) is refused by CATALOG_RE, follows and syncRead while ordinary names stay accepted"],
    ["G5a", unappliedScene, "a catalog file and an edit this computer could not put in place are not taken as taken: nothing recorded removed, the other computer keeps both, and they arrive once taken"],
    ["G5b", oversizeScene, "a catalog file and a layer value grown past their caps are left out, never recorded as removed: the other computer keeps its copy and its layer"],
    ["S1", followsScene, "a setting, an edit over a catalog and a catalog file changed on one computer reach the other through the relay, nothing of them in the clear"],
    ["C7", staysScene, "a team key, a team mirror's file, a sign-in token and the desk's identity key on the desk reach neither the computer's place, nor the relay, nor the folder's file"],
    ["C8", bothScene, "the same edit and catalog changed on two computers offline: the later write in place on both and the earlier kept aside on both; one side's change and a setting's later write merge without a copy; a version chosen by its value alone is put in place and stands on both"],
    ["C8k", takeScene, "the version kept of a reply is taken by its record and stands on both computers, and the one it replaced is kept in its place, so a second press takes it back"],
    ["C8l", staleScene, "a kept version whose copy is gone is not offered, and one whose reply was written again since leaves the new words"],
    ["C8m", overtakenScene, "a kept version whose reply or catalog file was changed again on another computer is offered no more, and a press on it writes nothing over the newer change"],
    ["C8s", noticeSeenScene, "closing the notice marks as seen what it drew and nothing else"],
    ["C8t", threeScene, "where one reply has two kept versions, a press offers the next and drops none, the older version said to be in use, and closing marks only the one drawn"],
    ["C8u", elsewhereScene, "a version chosen on another computer is said here to be the older one in use, chosen elsewhere"],
    ["C8v", onwayScene, "an edit arriving after a press is offered as the newer one, and put in use it is not said to be the older"],
    ["C8w", strandScene, "a category's removal is not put in use while a reply stands in that category"],
    ["C8z", wholeScene, "a press that brings a category back brings its name, colour and icon together"],
    ["C8f", fieldsScene, "different cards of one catalog changed on two computers offline, and a card added on one: every change stands on both and no version is kept"],
    ["C8h", hiddenScene, "a different card hidden on each computer offline: both end hidden on both with no version kept, and a card shown again on one is shown again on both"],
    ["C8o", ownScene, "an own card added on each computer offline: both kept on both with no version kept, and one deleted on one is gone from both"],
    ["C8x", () => sameScene("b"), "the same card shown again on one computer and hidden later on the other, beside a different card hidden on each: that card is the one conflict, the later hide in place on both and the earlier showing again kept on both as a removal; the showing again chosen on the computer that made it stands on both"],
    ["C8y", () => sameScene("a"), "the same conflict chosen on the computer that hid the card, for the hide in place: it stands on both and nothing waits"],
    ["C10o", outboxScene, "a lapsed store certificate pauses sync and sends nothing; edits wait in the outbox and at the next look that is on are sent, and what came is taken"],
    ["C11t", seatLeg("C11t"), "a trial that ends, its store renewed at each look: working the day before, sync stops at the seat's end, and the relay keeps the store, 200 days on and no sweep told"],
    ["C11u", seatLeg("C11u"), "a trial seat freed 40 days before the trial would end: sync stops, and the relay keeps the store, 200 days on and no sweep told"],
    ["C11p", seatLeg("C11p"), "a paid licence that ends: sync stops, and the relay keeps the store, 200 days on and no sweep told"],
    ["C11f", seatLeg("C11f"), "a paid seat freed with the licence running: sync stops, and the relay keeps the store, 200 days on and no sweep told"],
    ["C12a", () => remakeScene("c12a", "away"), "a store the service ended while both computers were away: the first back makes a fresh store, the second adopts it, and what each made while away reaches the other"],
    ["C12r", () => remakeScene("c12r", "regained"), "a seat bought again after the store was ended: a fresh store is made and adopted, and what each computer made meanwhile reaches the other"],
    ["C13o", () => lateJoinScene(false), "a computer that joins while another is open and syncing: the open one drops the joiner's files at first, its roster not naming it, and at its next look takes them, a catalog and a setting, fetching again nothing it already took"],
    ["C13r", () => lateJoinScene(true), "the same with Etiuda quit and opened again on the open computer before its next look: the joiner's files are taken at that look"],
    ["E2", endedAdoptScene, "a Clear made while the store stood ended (Off everywhere), then a new store adopted: the old ledger is set aside, dated and kept, and the other computer keeps its cards"],
    ["E2c", () => endedAdoptScene(false), "the same with no Clear: the other computer keeps its cards"],
    ["E3", () => editWhileEndedScene(true), "a card edited while the store stood ended, the other computer making the new store first: the edit stands on both"],
    ["E3c", () => editWhileEndedScene(false), "the same handed no ended flag, the ledger carried: the edit stands on both"],
    ["E3s", () => editWhileEndedScene(true, true), "the same with the edit's save time, earlier than the other computer's adoption: the edit stands on both"],
    ["E4a", () => deleteWhileEndedScene("after"), "after Off everywhere, a card deleted on the computer that makes the new store, after it turned On and before its first merge reached the relay: gone from both"],
    ["E4e", () => deleteWhileEndedScene("ended"), "a card deleted while the store stood ended, on the computer that makes the new store: the deletion stays on that computer, and the card comes back to it from the other once sync is on"],
    ["C1a", raceScene, "two computers' first looks at once over a person with no row: both ask to make it, one is taken, the other adopts it; one store, made once and none ended, each one's own work reaches the other"],
  ];
  for (const [id, scene, line] of LEGS) {
    const r = await safe(scene);
    results[id] = r;
    check(r.ok === true, id + " " + line + ": " + r.detail);
  }

  /* ---- the plants: each guard lifted, or a fault put in, in a copy of shell/sync/sync.cjs turns its leg red ---- */
  const PRODUCT = path.join(ROOT, "shell", "sync", "sync.cjs");
  let copies = 0;
  async function planted(change, fn) {
    const digest = sha(fs.readFileSync(PRODUCT)), kept = SY;
    let turned = false, detail = "plant line absent";
    try {
      const text = fs.readFileSync(PRODUCT, "utf8");
      const next = change(text);
      if (next !== null && next !== text) {
        const dir = path.join(WORK, "p" + (++copies));
        fs.mkdirSync(dir, { recursive: true });
        fs.writeFileSync(path.join(dir, "sync.cjs"), next);
        SY = require(path.join(dir, "sync.cjs"));
        const r = await safe(fn);
        turned = r.ok !== true;
        detail = turned ? "the leg turned red" : "the leg still held";
      }
    } catch (e) { detail = e && e.message ? e.message : String(e); }
    finally { SY = kept; }
    return { turned, back: sha(fs.readFileSync(PRODUCT)) === digest, detail };
  }
  const lift = tag => text => { const lines = text.split(/\n/), at = lines.findIndex(l => l.indexOf("/* plant:" + tag + " */") >= 0); if (at < 0) return null; lines.splice(at, 1); return lines.join("\n"); };
  const swap = (from, to) => text => (text.split(from).length === 2 ? text.split(from).join(to) : null);
  const scenes = Object.fromEntries(LEGS.map(([id, scene]) => [id, scene]));
  const PLANTS = [
    ["own place skipped", "O1", lift("own-taken"), "a fresh state takes nothing from this computer's own earlier place, so its first write empties it in the store"],
    ["own place written over", "O1", swap(" ? syncRead(String(look(io, syncRel(o.me.id)) || \"\"), o.me.id) : null;", " ? null : null;"), "a fresh state never reads its own place, so the store's copy of it is written over"],
    ["removal never held taken as seen", "R1", lift("unseen-taken"), "a removal taken where the desk held nothing is read as seen, so the new file is made over it and no computer keeps it"],
    ["new file made over the removal", "R1", swap("was.by === me || unseen.has(item) ? Object.assign", "was.by === me ? Object.assign"), "the new file made over a removal its desk never held, so no computer keeps it"],
    ["refused first merge taken as finished", "U1", lift("first-unfinished"), "a first merge whose desk refused an item is taken as finished, so the next merge stamps the joiner's held setting now and it overrides the other computer's later one"],
    ["joining knowledge dropped", "U1", swap('for (const k of ["join", "before", "beforeHeld", "at", "ended"]) if (prev[k] !== undefined) rest[k] = prev[k];', "/* dropped */"), "what the refused first merge knew of joining dropped, so the next merge stamps the joiner's held setting now"],
    ["untouched removal judged as a join removal", "J4", swap(" && untouched.indexOf(item) < 0) {", ") {"), "after a first merge not finished, the person's removal of a sample the refused merge found untouched is made over no entry, so it meets the first computer's as a conflict instead of travelling"],
    ["kept let go in a conflict", "K15", swap("settled(item, null, top.filter(e => (mine && same(e, mine) ? ownOf(e, item) : valueOf(e, item)) !== undefined)); /* plant:kept-overtaken */", "settled(item, null, top); /* plant:kept-overtaken */"), "a kept version let go in a conflict for one whose bytes have not come"],
    ["kept let go early", "K15", swap("      if (mine && same(win, mine)) {\n        settled(item, win);", "      settled(item, win);\n      if (mine && same(win, mine)) {"), "a kept version let go for one whose bytes have not come, so it is kept nowhere"],
    ["join by the store's files", "J5", swap("(st.join === true || Object.keys(own).length > 0 || (st.join === undefined && ", "((st.join === true || st.join === undefined) && ("), "joining read from another computer's sync file alone, so a computer joining before the first has sent takes itself for the first"],
    ["since seated unread", "J6", swap("const held0 = item => !before || ", "const held0 = item => true || "), "every item read as held before joining, so a change made after sign-in gives way"],
    ["removed since unrecorded", "J6", lift("join-removed"), "a removal made after sign-in, before the first merge, recorded nowhere, so the store's copy comes back"],
    ["held unplaced", "H1", swap("const place = placeOf(o.me.id, state.ledger, Object.assign(heldPlaced(io, held), r.after)); /* plant:held-placed */", "const place = r.own; /* plant:held-placed */"), "this computer's place written from what it holds alone, so a held catalog's bytes are removed and a held edit's value dropped"],
    ["same over each other", "SA", swap("let top = all.filter(a => !all.some(b => b !== a && !same(a, b) && over(b, a) && !over(a, b))); /* plant:top-mutual */", "let top = all.filter(a => !all.some(b => b !== a && !same(a, b) && over(b, a))); /* plant:top-mutual */"), "two entries each made over the other both set aside, so the merge finds no version standing and throws"],
    ["stale write whole", "B2", swap("const late = l.filter(x => x.n > at); /* plant:desk-stale */", "const late = []; /* plant:desk-stale */"), "a write from a copy behind a tell taken as the person's, so what the sync took is read as removed"],
    ["whole clear written back", "B2", swap("if (late.some(x => x.pre === null)) { dropped.push(k); continue; } /* plant:desk-whole */", "/* plant:desk-whole */"), "a key cleared whole written back from a copy behind the clear"],
    ["every clear written back", "B2", lift("desk-every"), "a key the page held behind a clear of every key written back under the next account"],
    ["join older", "J1", swap(" : !held0(item) ? at : joining || st.ended === true ? 0 : ", " : !held0(item) ? at : joining || st.ended === true ? at : "), "what a joining computer held before is stamped now, so its settings outrank the store's"],
    ["join sample", "J1", lift("join-pristine"), "an untouched sample on a joining computer taken as its own, so the one deleted elsewhere comes back as a conflict"],
    ["bytes by the writer alone", "C2b", swap("for (const id of new Set([by, ...ids, o.me.id])) {", "for (const id of new Set([by])) {"), "a catalog's bytes read only under the computer that wrote it, so once it has left the store they never arrive"],
    ["taken seen by the winner", "S6", swap("seen: maxSeen(unionSeen(...all.filter(e => !same(e, win) && e.by !== win.by)), win.seen) }; /* plant:seen-max */", "seen: Object.assign(unionSeen(...all.filter(e => !same(e, win) && e.by !== win.by)), win.seen) }; /* plant:seen-max */"), "the entry taken carries the winner's own lower seen times over the others', so a later edit here meets one it was made over as a conflict"],
    ["own seen by its own", "S6", swap("{ seen: unionSeen(...top) }); /* plant:seen-max-mine */", "{ seen: Object.assign(unionSeen(...top), mine.seen) }); /* plant:seen-max-mine */"), "this computer's standing entry keeps its own lower seen times over the others', so its next edit meets one it was made over as a conflict"],
    ["untouched recorded later", "J3", lift("untouched-skip"), "the untouched sample skipped only at the joining merge, so the next records it as this computer's write and the other computer gets it"],
    ["untouched removal unrecorded", "J4", lift("untouched-removal"), "the person's removal of an untouched sample recorded nowhere, so the first computer's entry puts it straight back"],
    ["one item added", "C7", swap("return SETTINGS.indexOf(s.slice(2)) >= 0 || LAYER_RE.test(s.slice(2)); /* plant:follows */", "return SETTINGS.indexOf(s.slice(2)) >= 0 || LAYER_RE.test(s.slice(2)) || s === \"k:eTeamKeys\"; /* plant:follows */"), "a team's keys follow"],
    ["later stands", "C8", swap("const stay = top.reduce(", "const stay = mine && top.some(e => same(e, mine)) ? mine : top.reduce("), "each computer keeps its own in place, so where its own was the earlier the newer change is not in use"],
    ["own unkept", "C8", swap(" ? ownOf(e, item) : valueOf(e, item); /* plant:keep-own */", " ? undefined : valueOf(e, item); /* plant:keep-own */"), "a computer's own earlier version not kept aside where the later one replaces it"],
    ["choice unapplied", "C8", swap("const failed = o.apply(key ? { [\"k:\" + key]: layerText(after, key) } : { [item]: value }, replaced ? [replaced] : []); /* plant:choose-applied */", "const failed = []; /* plant:choose-applied */"), "a choice recorded without its value put in place, so the version that stood is read as a newer change"],
    ["last-write-wins", "C8", swap("if (isSetting(item)) top = [", "if (true) top = ["), "a conflict is settled by the later write, the earlier version lost"],
    ["keep-both", "C8", lift("keep-both"), "the other side of a conflict is not kept"],
    ["whole keys", "C8f", swap("const parts = LAYER_RE.test(k) ? fieldsOf(v) : null; /* plant:fields */", "const parts = null; /* plant:fields */"), "a layer merged as one item, so two cards changed on two computers are a conflict"],
    ["hidden whole", "C8h", swap("const SET_IDS = [\"hidden\", ", "const SET_IDS = ["), "hidden cards merged as one list, so a different card hidden on each computer is a conflict"],
    ["removal unrecorded", "C8h", swap("if (was ? was.h === h : h === null) continue; /* plant:recorded */", "if (was ? was.h === h || (h === null && item.indexOf(\"[]\") > 0) : h === null) continue; /* plant:recorded */"), "a card shown again is not recorded for that card, so the other computer keeps it hidden"],
    ["own whole", "C8o", swap("const SET_OWN = [\"custom\", \"intentCustom\"];", "const SET_OWN = [\"intentCustom\"];"), "own cards merged as one list, so a card added on each computer is a conflict"],
    ["removal unkept", "C8x", swap("if (same(e, stay) || kept.some(", "if (same(e, stay) || e.h === null || kept.some("), "a removal kept as no version, so the earlier showing again is lost on both computers"],
    ["member by later write", "C8x", swap("if (isSetting(item)) top = [", "if (isSetting(item) || item.indexOf(\"[]\") > 0) top = ["), "the same card hidden and shown again settled by the later write with nothing kept, the earlier version lost"],
    ["outbox emptied", "C10o", swap("if (old) old.stop().catch(() => {}); /* plant:outbox-kept */", "if (old) { old.stop().catch(() => {}); const l = o.local() || {}; for (const i of Object.keys(state.ledger)) if (has(l, i)) state.ledger[i] = Object.assign({}, state.ledger[i], { h: sha(l[i]) }); } /* plant:outbox-kept */"), "the outbox emptied at the lapse: what waited is taken as sent"],
    ["resume", "C10o", lift("resume"), "sync does not start again at the next look that is on"],
    ["store relist off", "C13o", lift("store-relist"), "the store's channel never lists again, so the joiner's files dropped before the roster named it never arrive"],
    ["adopt", "C1a", lift("adopt"), "the store adopted is not where this computer's place is written, so its edits stay in the ended store"],
    ["ended ledger carried", "E2", lift("ended-fresh"), "the ended store's ledger carried into the new store, so a Clear made meanwhile is published there and empties the other computer"],
    ["held before read now", "E3", swap("{ before: ledgerHashes(state.ledger, now.before), ended: true }", "{ ended: true }"), "what the desk holds at the adoption taken as held before, so an edit made while ended gives way to the other computer's older card"],
    ["removed while ended held before", "E2", swap("ledgerHashes(state.ledger, now.before)", "ledgerHashes(state.ledger, state.ledger)"), "an item removed while the store stood ended taken as held before, so the Clear is recorded as a removal at the first merge and empties the other computer"],
    ["removed while ended held before", "E4e", swap("ledgerHashes(state.ledger, now.before)", "ledgerHashes(state.ledger, state.ledger)"), "a card deleted while ended taken as held before, so the deletion travels into the new store"],
    ["removal after On skipped", "E4a", swap("if (!was && first && before && h === null", "if (!was && first && before && st.ended !== true && h === null"), "a removal made after On, before the first merge, not recorded after an ended store, so the card comes back with no copy"],
    ["held before stamped by time", "E3s", swap(" : joining || st.ended === true ? 0 : ", " : joining ? 0 : "), "an item unchanged since the last merge, on the computer that made the new store, stamped at its adoption, so it stands over an edit saved earlier"],
    ["unapplied", "G5a", swap("r = unapplied(state, r, o.apply(r.patch, r.copies), local, o.me.id); /* plant:unapplied */", "o.apply(r.patch, r.copies); /* plant:unapplied */"), "what the desk could not put in place is taken as taken, and the next merge removes it on the other computer"],
    ["held-kept", "G5b", lift("held-kept"), "an item left out for its size is recorded as removed"],
    ["held-value", "G5b", lift("held-value"), "a layer value past its cap is synced whole"],
    ["kept-overtaken", "G5k", lift("kept-overtaken"), "every round of a renewed conflict kept, none let go"],
    ["items-cap", "G5i", lift("items-cap"), "a file past the cap read with its tail dropped"],
    ["follows-proto", "G5p", swap(" && !PROTO_PART.test(s.slice(at)); /* plant:follows-proto */", "; /* plant:follows-proto */"), "a field named __proto__ follows"],
    ["catalog-device", "G5d", swap("const CATALOG_RE = /^(?!(?:CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9]) *(?:\\.|$))[^\\\\/:*?\"<>|\\u0000-\\u001f]{1,120}\\.ec$/i;", "const CATALOG_RE = /^[^\\\\/:*?\"<>|\\u0000-\\u001f]{1,120}\\.ec$/i;"), "a Windows reserved device name passes CATALOG_RE"],
    ["layer-own", "G5p", text => { const x = swap("const pre = \"k:\" + key + \"#\", out = Object.create(null);", "const pre = \"k:\" + key + \"#\", out = {};")(text);
      return x && swap("if (!plain(out[f]) || !has(out, f)) out[f] = Object.create(null);", "if (!plain(out[f])) out[f] = {};")(x); }, "a layer put back on ordinary objects, so a __proto__ field writes Object.prototype"],
  ];
  /* The store's own guards, each lifted in a copy of store.cjs. */
  const STORE_PLANTS = [
    ["store-renew", "C11t", "the renewal lifted: the store lapses 45 days after it was made, the seat still held"],
    ["store-remake", "C12a", "no fresh store where the service ended the old one: both computers stay on a store that is gone"],
    ["store-remake", "C12r", "no fresh store after a seat bought again: the computers stay on the ended store"],
  ];
  for (const [tag, id, what] of STORE_PLANTS) {
    const line = "p " + id + " " + tag + " lifted in a copy of shell/sync/store.cjs turns " + id + " red (" + what + "), and the product file is never written";
    if (PLANTS_OFF) { skip(line); continue; }
    const STORE = path.join(ROOT, "shell", "sync", "store.cjs"), digest = sha(fs.readFileSync(STORE)), was = ST;
    let turned = false, detail = "plant line absent";
    try {
      const next = lift(tag)(fs.readFileSync(STORE, "utf8"));
      if (next !== null) {
        const dir = path.join(WORK, "p-" + tag + "-" + id);
        fs.mkdirSync(dir, { recursive: true });
        fs.writeFileSync(path.join(dir, "store.cjs"), next);
        ST = require(path.join(dir, "store.cjs"));
        const r = await safe(scenes[id]);
        turned = r.ok !== true;
        detail = turned ? "the leg turned red: " + r.detail : "the leg still held";
      }
    } catch (e) { detail = e && e.message ? e.message : String(e); }
    finally { ST = was; }
    check(results[id] && results[id].ok === true && turned && sha(fs.readFileSync(STORE)) === digest, line + ": " + detail);
  }
  /* The relay channel's relist (shell/relay/channel.cjs RELIST), each guard lifted in a copy beside a stand-in for its blob module. */
  const CHANNEL = path.join(ROOT, "shell", "relay", "channel.cjs");
  const CHANNEL_PLANTS = [
    ["stranger unmarked", "C13o", lift("relist-stranger"), "a file dropped for a writer no roster names leaves no mark, so nothing is listed again"],
    ["roster unread", "C13r", swap("if (relistOn && Number.isSafeInteger(st.stranger) && desks.some(", "if (false && Number.isSafeInteger(st.stranger) && desks.some("), "a roster naming a new computer owes no relist, so its dropped files never arrive"],
    ["no rewind", "C13o", lift("relist-rewind"), "the relist owed never moves the place in the list back"],
    ["known fetched again", "C13o", lift("relist-known"), "the relist fetches again what this computer already took"],
  ];
  for (const [name, id, change, what] of CHANNEL_PLANTS) {
    const line = "p " + id + " " + name + " in a copy of shell/relay/channel.cjs turns " + id + " red (" + what + "), and the product file is never written";
    if (PLANTS_OFF) { skip(line); continue; }
    const digest = sha(fs.readFileSync(CHANNEL)), was = CH;
    let turned = false, detail = "plant line absent";
    try {
      const next = change(fs.readFileSync(CHANNEL, "utf8"));
      if (next !== null) {
        const dir = path.join(WORK, "pc" + (++copies));
        fs.mkdirSync(dir, { recursive: true });
        fs.writeFileSync(path.join(dir, "channel.cjs"), next);
        fs.writeFileSync(path.join(dir, "blob.cjs"), "module.exports = require(" + JSON.stringify(path.join(ROOT, "shell", "relay", "blob.cjs")) + ");\n");
        CH = require(path.join(dir, "channel.cjs"));
        const r = await safe(scenes[id]);
        turned = r.ok !== true;
        detail = turned ? "the leg turned red: " + r.detail : "the leg still held";
      }
    } catch (e) { detail = e && e.message ? e.message : String(e); }
    finally { CH = was; }
    check(results[id] && results[id].ok === true && turned && sha(fs.readFileSync(CHANNEL)) === digest, line + ": " + detail);
  }
  for (const [name, id, change, what] of PLANTS) {
    const line = "p " + id + " " + name + " in a copy of shell/sync/sync.cjs turns " + id + " red (" + what + "), and the product file is never written";
    if (PLANTS_OFF) { skip(line); continue; }
    const base = results[id] && results[id].ok === true;
    const p = await planted(change, scenes[id]);
    check(base && p.turned && p.back, line + ": " + p.detail + ", sha " + (p.back ? "unchanged" : "CHANGED"));
  }
}

try { await main(); }
catch (e) { check(false, "harness: " + (e && e.stack ? e.stack : e)); }
try { fs.rmSync(WORK, { recursive: true, force: true }); } catch { /* a temp folder */ }
console.log("#counts checks=" + asserted + " skipped=" + skipped + " failed=" + failed + " expected=" + EXPECTED);
if (asserted + skipped < EXPECTED) {
  console.log("SUITE DID NOT COMPLETE: " + (asserted + skipped) + " of " + EXPECTED + " checks ran");
  process.exit(78);
}
console.log(failed ? "  RESULT: FAIL " + failed + " of " + asserted : "  RESULT: ok " + asserted + " check(s)");
process.exit(Math.min(failed, 63));
