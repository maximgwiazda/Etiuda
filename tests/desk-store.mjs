/* A PERSON'S STORE: its keys' life in the licence service's row (shell/sync/store.cjs). node tests/desk-store.mjs
 * Over a stand-in for the licence service, its store/keys row and its store grant, and the relay itself in memory
 * (relay/worker.mjs on relay/test/stand-ins.cjs); no leg calls a real service. Each guard named by a plant in a copy that turns its leg red, and no product file written. Node builtins only, no window. */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import { createRequire } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const require = createRequire(import.meta.url);
const WORK = fs.mkdtempSync(path.join(os.tmpdir(), "desk-store-plants-"));
const EXPECTED = 74;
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
const safe = async fn => { try { return await fn(); } catch (e) { return { ok: false, detail: "threw " + (e && e.message ? e.message : e) }; } };

let ST = null, C = null, S = null, K = null, W = null, B = null;
function keyPair() {
  const p = crypto.generateKeyPairSync("ed25519");
  const pub = p.publicKey.export({ type: "spki", format: "der" }).subarray(SPKI.length).toString("hex");
  return { id: "k-" + sha(Buffer.from(pub, "hex")).slice(0, 16), pub, privateKey: p.privateKey, desk: "k-" + pub.slice(0, 16) };
}
const sKey = seed => crypto.createPrivateKey({ key: Buffer.concat([PKCS8, Buffer.from(seed, "hex")]), format: "der", type: "pkcs8" });
const signWith = (privateKey, bytes) => crypto.sign(null, bytes, privateKey).toString("hex");

/* ---- store/keys, as its contract states it: one row a kind, the keys handed only to a computer whose sign-in is fresh ---- */
function rowStandIn() {
  const st = { rows: {}, offline: false, status: 0, reason: "", calls: [], bodies: [], torn: false };
  st.row = kind => st.rows[kind || "own"] || null;
  /* `fresh()` is the asking computer's own sign-in in the browser. */
  st.askAs = fresh => async body => {
    st.calls.push(body.act + ":" + body.kind); st.bodies.push(JSON.stringify(body));
    if (st.offline) throw new TypeError("fetch failed");
    const json = (status, o) => ({ status, bytes: Buffer.from(JSON.stringify(o)) }), no = (status, reason) => json(status, { ok: false, reason });
    if (st.status) return no(st.status, st.reason || "unavailable");
    if (st.torn) return no(503, "unavailable");
    const r = st.rows[body.kind], said = x => ({ ok: true, rev: x ? x.rev : 0, rt: x ? x.rt : null, ended: !!x && x.ended });
    if (body.act === "read") return json(200, Object.assign(said(r), !r || r.ended ? {} : fresh() ? { keys: r.keys } : { sealed: true }));
    if (body.act === "create") { if (r && !r.ended) return no(409, "taken"); }
    else { if (!fresh()) return no(403, "fresh"); if (!r || body.base !== r.rev) return no(409, "moved"); }
    st.rows[body.kind] = body.act === "end" ? { rev: r.rev + 1, rt: r.rt, ended: true, keys: null } : { rev: (r ? r.rev : 0) + 1, rt: body.keys.rt, ended: false, keys: JSON.parse(JSON.stringify(body.keys)) };
    if (st.lose) { st.lose = false; throw new TypeError("the answer was lost"); }
    return json(200, said(st.rows[body.kind]));
  };
  return st;
}

/* ---- the licence service, standing in: store grants and certificates signed by the test delegate, as the service signs them ---- */
const via = at => K.delegationFor(at, { fields: { may: ["licence", "relay-grant"] } });
/* As the service does: a grant that says it replaces ends the person's other stores, by the notice posted to the relay. */
function serviceStandIn(R, sent) {
  const kept = new Set();
  sent.notices = [];
  return async (rt, sPub, extra) => {
    sent.push(JSON.stringify({ rt, sPub, extra }));
    if (sent.down) return { why: "unreached" };
    if (sent.ended && sent.ended.has(rt)) return { why: "ended" };
    if (sent.refuse) return { why: sent.refuse };
    const now = R.clock.now;
    if (extra && extra.replace === true) for (const old of [...kept].filter(x => x !== rt)) {
      const n = { kind: "etiuda-service-notice", format: 1, what: "store-end", rt: old, mark: MARK, issued: now, via: via(now), sig: { alg: "ed25519", keyId: K.DELEGATE.id, value: "" } };
      n.sig.value = signWith(K.DELEGATE.privateKey, C.noticeBytes(n));
      const r = await relayCall(R, [], "POST", "/t/" + old + "/notice", { notice: n });
      sent.notices.push(old + " " + r.status);
      kept.delete(old);
    }
    kept.add(rt);
    const g = { kind: "etiuda-store-grant", format: 1, lead: sPub, mark: MARK, issued: now, until: now + 30 * DAY, paid: true, via: via(now),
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
/* ---- the relay: the real one in memory; what the desk sends it is kept, to be read ---- */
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
    async devices(keys, cert) {
      const t = R.clock.now, list = keys.devices.map(d => ({ id: d.id, pub: d.pub, desk: d.desk }));
      const r = await relayCall(R, sent, "POST", "/t/" + keys.rt + "/devices", { keys: list, rev: keys.rev, t, sig: signWith(sKey(keys.s), C.devicesBytes(keys.rt, keys.rev, t, list)),
        seat: cert, by: { pub: me.pub, sig: signWith(me.privateKey, C.storeDevicesBytes(keys.rt, keys.rev, t, list)) } });
      return r.status === 200 ? { ok: true } : { ok: false, why: r.json && r.json.error };
    },
    /* The relay's own list: this computer enrols itself, signed by S and by its own key, `on` where the person turned sync on here. */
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
async function opens(R, rt, me, cert) {
  const ch = await relayCall(R, [], "POST", "/t/" + rt + "/hello", {});
  const n = ch.json && ch.json.challenge;
  if (!n) return "hello " + ch.status;
  const s = await relayCall(R, [], "POST", "/t/" + rt + "/session", { challenge: n, key: me.id, pub: me.pub, sig: signWith(me.privateKey, C.helloBytes(rt, n, me.id)), seat: cert });
  return s.status === 200 ? "open" : "session " + (s.json && s.json.error);
}
/* A computer of the person: its own key at the relay and its own sealed copy, over one row, service and relay. */
function computer(world, label, o) {
  const me = keyPair(), sealed = { keys: null }, said = [], none = !!o && o.sealsNothing === true;
  const keeper = kind => ST.keeper({ kind: kind || "own", ask: world.f.askAs(() => self.signedIn) });
  const io = () => ({ keeper: keeper(), local: () => (none ? null : sealed.keys), keep: k => { if (!none) sealed.keys = JSON.parse(JSON.stringify(k)); }, grant: async (rt, sPub, ...rest) => {
    const g = await world.service(rt, sPub, ...rest);
    return g.why ? g : { grant: g.grant, store: g.cert(me.pub) };
  }, relay: relayIo(world.R, world.relaySent, me), me, url: "https://relay.test/relay/v1", rand: n => crypto.randomBytes(n), ask: () => said.push("asked"), say: () => said.push("said") });
  /* `lost` kept from a paused answer until a look is on, as the shell keeps it; `removed` (the store and why this computer was taken
     off) kept until a look is on, which only the person's own on brings. */
  const self = { label, me, sealed, said, keeper, signedIn: true, lost: "", removed: "", listed: "", look: async more => {
    const l = await ST.storeLook(Object.assign(io(), { lost: self.lost, removed: self.removed, listed: self.listed }, more));
    self.lost = l.state === "paused" && typeof l.lost === "string" ? l.lost : l.state === "on" ? "" : self.lost;
    self.removed = l.state === "paused" && typeof l.removed === "string" ? l.removed : l.state === "on" ? "" : self.removed;
    if (l.state === "on" && typeof l.listed === "string") self.listed = l.listed;
    return l;
  } };
  return self;
}
/* The relay's list of a store, as its rows hold it: the ids enrolled. */
const listedAt = (w, rt) => (w.R.stores.get(rt) ? w.R.stores.get(rt).list("dev:").map(([k]) => k.slice(4)) : []);
const dayMs = (w, d) => { w.R.clock.now = T0 + d * DAY; };
function worldOf() {
  const R = S.relayEnv({ roots: K.ROOTS });
  R.clock.now = T0;
  const w = { R, f: rowStandIn(), relaySent: [], serviceSent: [] };
  w.service = serviceStandIn(R, w.serviceSent);
  return w;
}

async function main() {
  try {
    ST = require(path.join(ROOT, "shell", "sync", "store.cjs"));
    B = require(path.join(ROOT, "shell", "relay", "blob.cjs"));
    C = require(path.join(ROOT, "relay", "core.cjs"));
    S = require(path.join(ROOT, "relay", "test", "stand-ins.cjs"));
    K = require(path.join(ROOT, "relay", "test", "grant-kit.cjs"));
    const WORKER = await import(pathToFileURL(path.join(ROOT, "relay", "worker.mjs")).href);
    W = WORKER.routeWith(K.ROOTS, env => env.NOW());
  } catch (e) { check(false, "0a the modules load - " + e.message); return; }

  /* C1: the first computer finds no row and makes the store (the row, the store at the relay, itself enrolled), and a second computer of the
     same person, signed in in its browser, is handed the keys and syncs at its first look; neither shows nor asks anything. */
  async function firstAndSecondScene() {
    const w = worldOf(), a = computer(w, "a"), b = computer(w, "b");
    const la = await a.look();
    const fileAfterA = w.f.row() && w.f.row().keys;
    const openA = la.state === "on" ? await opens(w.R, la.keys.rt, a.me, la.store) : "off";
    const lb = await b.look();
    const openB = lb.state === "on" ? await opens(w.R, lb.keys.rt, b.me, lb.store) : "off";
    const file = w.f.row() && w.f.row().keys;
    const ok = la.state === "on" && la.made === true && !!fileAfterA && openA === "open" && lb.state === "on" && lb.made === false && lb.keys.rt === la.keys.rt
      && openB === "open" && !!file && listedAt(w, la.keys.rt).length === 2 && a.said.length === 0 && b.said.length === 0;
    return { ok, detail: brief({ a: la.state, made: la.made, openA, b: lb.state, sameStore: lb.keys && la.keys && lb.keys.rt === la.keys.rt, openB, enrolled: la.keys ? listedAt(w, la.keys.rt).length : 0, said: a.said.concat(b.said) }) };
  }
  /* C1r: two of the person's computers, neither holding keys, look at the same instant: one row is made and both end on it, the relay holds
     one store, one grant says it replaces, and nothing is ended; also where the one that lost is not signed in afresh, which is kept to
     "browser" and never to a store of its own, the keys it made for nothing not kept as its own, and joins once it signs in. */
  async function raceScene(stale) {
    const w = worldOf(), a = computer(w, "a"), b = computer(w, "b");
    if (stale) b.signedIn = false;
    const [la, lb0] = await Promise.all([a.look(), b.look()]), dropped = b.sealed.keys === null;
    b.signedIn = true;
    /* The one that lost may meet the store before its maker has made it at the relay: it waits (paused) and joins at its next look. */
    const lb = lb0.state === "on" ? lb0 : await b.look();
    const teams = [...w.R.stores.values()].filter(st => st.get("team")).length;
    const replaces = w.serviceSent.filter(t => { const j = JSON.parse(t); return j.extra && j.extra.replace === true; }).length;
    const openA = la.state === "on" ? await opens(w.R, la.keys.rt, a.me, la.store) : "off", openB = lb.state === "on" ? await opens(w.R, lb.keys.rt, b.me, lb.store) : "off";
    const ok = (!stale || (lb0.state === "paused" && lb0.why === "browser" && dropped)) && la.state === "on" && lb.state === "on" && la.keys.rt === lb.keys.rt && w.f.row().rev === 1 && teams === 1 && replaces === 1 && w.serviceSent.notices.length === 0
      && openA === "open" && openB === "open" && (lb0.state === "on" || lb0.state === "paused");
    return { ok, detail: brief({ a: la.state, bFirst: lb0.state + "/" + (lb0.why || ""), dropped, b: lb.state, oneStore: !!la.keys && !!lb.keys && la.keys.rt === lb.keys.rt, teams, replaces, ended: w.serviceSent.notices, openA, openB }) };
  }
  /* C1m: b meets a's row before a has made its store at the relay, whose renewal then answers that it holds no such store: b asks to make that
     same store and adopts it, never one of its own in its place. */
  async function makingScene() {
    const w = worldOf(), a = computer(w, "a"), b = computer(w, "b"), ra = relayIo(w.R, w.relaySent, a.me), rb = relayIo(w.R, w.relaySent, b.me);
    let lb = null;
    const la = await a.look({ relay: Object.assign({}, ra, { create: async (keys, grant) => {
      lb = await b.look({ relay: Object.assign({}, rb, { renew: async k => ({ ok: !!w.R.stores.get(k.rt), why: "not-enrolled" }) }) });
      return ra.create(keys, grant);
    } }) });
    const teams = [...w.R.stores.values()].filter(st => st.get("team")).length;
    const ok = la.state === "on" && !!lb && lb.state === "on" && lb.made === false && la.keys.rt === lb.keys.rt && w.f.row().rt === la.keys.rt && w.f.row().rev === 1 && teams === 1 && w.serviceSent.notices.length === 0;
    return { ok, detail: brief({ a: la.state, b: lb && lb.state, sameStore: !!lb && !!lb.keys && !!la.keys && lb.keys.rt === la.keys.rt, rev: w.f.row().rev, teams, ended: w.serviceSent.notices.length }) };
  }
  /* C2: K and S go to store/keys and this computer's sealing alone: neither the store grant nor the relay was sent either. */
  async function keysStayScene() {
    const w = worldOf(), a = computer(w, "a"), b = computer(w, "b");
    const la = await a.look(), lb = await b.look();
    const k = la.keys && la.keys.k, s = la.keys && la.keys.s;
    const leaks = w.serviceSent.concat(w.relaySent).filter(t => (k && t.indexOf(k) >= 0) || (s && t.indexOf(s) >= 0));
    const sealedHas = a.sealed.keys && a.sealed.keys.k === k && b.sealed.keys && b.sealed.keys.s === s;
    const ok = la.state === "on" && lb.state === "on" && !!k && !!s && leaks.length === 0 && sealedHas && w.serviceSent.length >= 2 && w.relaySent.length >= 3;
    return { ok, detail: brief({ serviceBodies: w.serviceSent.length, relayBodies: w.relaySent.length, leaks: leaks.length, sealedHas }) };
  }
  /* K1: KEPT BACK IS NOT "NO ROW": a computer whose sign-in is older than the hour and that holds no keys stops at "browser", makes nothing and
     is never tried again by itself; one holding that row's keys goes on with its own; one holding another store's keys stops too, at "replaced". A sign-in
     brings the keys to each. The same for a row the service cannot open ("unavailable") or cannot name: nothing is made. */
  async function sealedScene() {
    const w = worldOf(), a = computer(w, "a"), b = computer(w, "b"), c = computer(w, "c");
    const la = await a.look(), rt = la.keys.rt;
    for (const x of [a, b, c]) x.signedIn = false;
    c.sealed.keys = Object.assign(ST.freshKeys(n => crypto.randomBytes(n), "https://relay.test/relay/v1"), { kind: "own" });
    const la2 = await a.look(), lb = await b.look(), lc = await c.look(), writes = () => w.f.calls.filter(x => !/^read/.test(x)).length;
    const still = w.f.row().rt === rt && w.f.row().rev === 1 && writes() === 1 && b.sealed.keys === null, row = ST.storeRow({ provider: "microsoft", pol: { on: true }, look: lb, until: 0, now: T0 });
    b.signedIn = true; c.signedIn = true;
    const lb2 = await b.look(), lc2 = await c.look();
    w.f.torn = true;
    const d = computer(w, "d"), torn = await d.look();
    w.f.torn = false;
    const odd = [];
    for (const answer of [{ ok: true, rev: 3, rt, ended: false, keys: { k: "x" } }, { ok: true, rev: 0, rt: "", ended: false, sealed: true }, { ok: true, rev: 2, rt: "", ended: false }]) {
      const made = [], k = ST.keeper({ kind: "own", ask: async body => { if (body.act !== "read") made.push(body.act); return { status: 200, bytes: Buffer.from(JSON.stringify(answer)) }; } });
      const l = await d.look({ keeper: k });
      odd.push(l.state + "/" + l.why + "/" + made.length);
    }
    const ok = la2.state === "on" && la2.keys.rt === rt && lb.state === "paused" && lb.why === "browser" && lc.state === "paused" && lc.why === "replaced" && still && ST.lookAgainIn(lb, 0) === 0 && row.line === "refused" && row.why === "browser"
      && lb2.state === "on" && lb2.keys.rt === rt && lc2.state === "on" && lc2.keys.rt === rt && torn.state === "paused" && torn.why === "unreached" && d.sealed.keys === null && odd.every(x => x === "paused/browser/0");
    return { ok, detail: brief({ own: la2.state, none: lb.state + "/" + lb.why, others: lc.state + "/" + lc.why, still, row: row.line + "/" + row.why, after: [lb2.state, lc2.state], torn: torn.state + "/" + torn.why, odd }) };
  }
  /* K2: KEYS FROM BEFORE, sealed with no kind named: the first computer that looks makes the row from its own, the same store, without a
     sign-in; a second holding the same keys goes on with them. Keys of one kind never become another kind's row. */
  async function beforeScene() {
    const w = worldOf(), a = computer(w, "a"), b = computer(w, "b");
    const la = await a.look(), old = ST.keyRead(JSON.stringify({ kind: "etiuda-store-key", format: 1, k: la.keys.k, s: la.keys.s, rt: la.keys.rt, url: la.keys.url }));
    w.f.rows = {};
    a.sealed.keys = JSON.parse(JSON.stringify(old)); b.sealed.keys = JSON.parse(JSON.stringify(old));
    a.signedIn = b.signedIn = false;
    const la2 = await a.look(), row = w.f.row(), lb = await b.look();
    const tagged = a.sealed.keys.kind, lc = await a.look({ keeper: a.keeper("company") }), company = w.f.row("company");
    const ok = old && !old.kind && la2.state === "on" && la2.made === false && !!row && row.rt === la.keys.rt && row.keys.k === la.keys.k && lb.state === "on" && lb.keys.rt === la.keys.rt && row.rev === 1
      && tagged === "own" && lc.state === "on" && !!company && company.rt !== row.rt && w.f.row().rt === la.keys.rt;
    return { ok, detail: brief({ a: la2.state, sameRow: !!row && row.rt === la.keys.rt, b: lb.state, rev: row && row.rev, tagged, company: lc.state, apart: !!company && company.rt !== row.rt }) };
  }
  /* K3: A LEADER'S COPY is never ended or replaced from here: turned on over an ended row it answers ended; a store the relay holds no more,
     or one the service says ended, is paused "gone" with the row as it was; and no grant of it says it replaces, the one that made it included. */
  async function leadScene() {
    const w = worldOf(), a = computer(w, "a"), of = more => Object.assign({ keeper: a.keeper("lead") }, more);
    const la = await a.look(of()), rt = la.keys && la.keys.rt, says = () => w.serviceSent.map(t => JSON.parse(t).extra.replace === true).filter(Boolean).length;
    w.serviceSent.ended = new Set([rt]);
    const gone = await a.look(of()), row = JSON.stringify(w.f.row("lead"));
    w.serviceSent.ended = null;
    const relay = relayIo(w.R, w.relaySent, a.me), swept = await a.look(of({ relay: Object.assign({}, relay, { renew: async () => ({ ok: false, why: "not-enrolled" }) }) }));
    const same = JSON.stringify(w.f.row("lead")) === row, writes = w.f.calls.filter(x => x === "replace:lead" || x === "end:lead").length;
    w.f.rows.lead.ended = true;
    const ended = await a.look(of({ fresh: true }));
    const ok = la.state === "on" && la.made === true && says() === 0 && gone.state === "paused" && gone.why === "gone" && swept.state === "paused" && swept.why === "gone" && same && writes === 0 && ended.state === "ended" && w.f.row("lead").rt === rt;
    return { ok, detail: brief({ first: la.state, replaces: says(), gone: gone.state + "/" + gone.why, swept: swept.state + "/" + swept.why, same, writes, ended: ended.state }) };
  }
  /* K4: ON OVER AN ENDED ROW, or a store ended under this computer, replaces it, which needs a fresh sign-in: with none it stops at "browser",
     this computer's copy and the row as they were; signed in, the new store is made. */
  async function replaceAsksScene() {
    const w = worldOf(), a = computer(w, "a"), la = await a.look(), was = JSON.stringify(a.sealed.keys);
    w.serviceSent.ended = new Set([la.keys.rt]);
    a.signedIn = false;
    const l1 = await a.look(), kept = JSON.stringify(a.sealed.keys) === was && w.f.row().rt === la.keys.rt;
    a.signedIn = true;
    const l2 = await a.look();
    const ok = l1.state === "paused" && l1.why === "browser" && !l1.made && kept && l2.state === "on" && l2.made === true && l2.keys.rt !== la.keys.rt && w.f.row().rt === l2.keys.rt;
    return { ok, detail: brief({ stale: l1.state + "/" + l1.why, kept, fresh: l2.state }) };
  }
  /* C3: the service not reached, down, throttled or refusing store/keys: the look pauses with the reason, throws nothing and makes nothing;
     the passing ones are tried again. What the desk says of itself it says once (here its keyring, the one reason left). */
  async function unreachedScene() {
    const out = {};
    let all = true;
    for (const [name, set, why] of [["offline", f => { f.offline = true; }, "unreached"], ["503", f => { f.status = 503; }, "unreached"], ["429", f => { f.status = 429; f.reason = "slow-down"; }, "unreached"],
      ["signin", f => { f.status = 403; f.reason = "signin"; }, "signin"], ["store", f => { f.status = 403; f.reason = "store"; }, "store"], ["stale", f => { f.status = 403; f.reason = "stale"; }, "stale"], ["400", f => { f.status = 400; f.reason = "malformed"; }, "refused"]]) {
      const w = worldOf(), a = computer(w, "a");
      set(w.f);
      const l = await a.look();
      out[name] = l.state + "/" + l.why;
      all = all && l.state === "paused" && l.why === why && a.sealed.keys === null && (ST.lookAgainIn(l, 0) > 0) === (why === "unreached");
    }
    let kept = "";
    const said = [];
    for (const why of ["keyring", "keyring"]) { const r = ST.sayOnce(kept, { state: "unavailable", why }); kept = r.kept; if (r.say) said.push(r.say); }
    const on = ST.sayOnce(kept, { state: "on" }), again = ST.sayOnce(on.kept, { state: "unavailable", why: "keyring" });
    return { ok: all && said.join() === "keyring" && on.say === null && again.say === "keyring", detail: brief({ looks: out, said }) };
  }
  /* M1: a store made while the licence service was out (its grant unreached): the look that finds the service back still says it
     replaces and makes it at the relay, where this computer names the store it made (io.made); without that the store stays unmade. */
  async function madeOutageScene() {
    const w = worldOf(), a = computer(w, "a");
    w.serviceSent.down = true;
    const l1 = await a.look();
    w.serviceSent.down = false;
    const l2 = await a.look({ made: l1.keys ? l1.keys.rt : "" });
    const last = w.serviceSent.length ? JSON.parse(w.serviceSent[w.serviceSent.length - 1]) : {};
    const team = l2.keys ? !!(w.R.stores.get(l2.keys.rt) && w.R.stores.get(l2.keys.rt).get("team")) : false;
    const ok = l1.state === "paused" && l1.why === "unreached" && l1.made === true && l2.state === "on" && l2.keys.rt === l1.keys.rt && team
      && last.extra && last.extra.replace === true;
    return { ok, detail: brief({ first: l1.state + "/" + l1.why, firstMade: l1.made, second: l2.state + "/" + (l2.why || ""), sameStore: !!l2.keys && !!l1.keys && l2.keys.rt === l1.keys.rt, team, replace: !!(last.extra && last.extra.replace) }) };
  }
  /* C4: the row gone while a computer holds K and S: its next look makes it again, the same store; with no computer holding them, the next
     sign-in makes a new store, and the service is asked a grant for it (the service ends the old one). */
  async function deletedScene() {
    const w = worldOf(), a = computer(w, "a");
    const la = await a.look();
    w.f.rows = {};
    const back = await a.look();
    const rewritten = w.f.row() && w.f.row().keys;
    w.f.rows = {};
    const c = computer(w, "c");
    const lc = await c.look();
    const fresh = w.f.row() && w.f.row().keys;
    const askedNew = w.serviceSent.some(t => fresh && JSON.parse(t).rt === fresh.rt);
    const ok = la.state === "on" && back.state === "on" && !!rewritten && rewritten.rt === la.keys.rt && rewritten.k === la.keys.k
      && lc.state === "on" && lc.made === true && !!fresh && fresh.rt !== la.keys.rt && askedNew;
    return { ok, detail: brief({ rewrittenSame: !!rewritten && rewritten.rt === (la.keys && la.keys.rt), newStore: !!fresh && fresh.rt !== (la.keys && la.keys.rt), askedNew }) };
  }
  /* C6: on a managed computer with PersonalStore unset, sync is off and held; set "on" or "company" it is on and held; "off" off; on an
     unmanaged computer it is on from sign-in unless the person turned it off. */
  async function policyScene() {
    const p = (m, v, off) => JSON.stringify(ST.storePolicy(m, v, off));
    const got = { managedUnset: p(true, undefined), managedOn: p(true, "on"), managedCompany: p(true, "Company"), off: p(false, "off"), plain: p(false), personOff: p(false, undefined, true) };
    const ok = got.managedUnset === '{"on":false,"company":false,"held":true}' && got.managedOn === '{"on":true,"company":false,"held":true}'
      && got.managedCompany === '{"on":true,"company":true,"held":true}' && got.off === '{"on":false,"company":false,"held":true}'
      && got.plain === '{"on":true,"company":false,"held":false}' && got.personOff === '{"on":false,"company":false,"held":false}';
    return { ok, detail: brief(got) };
  }
  /* C10's line: a lapsed store certificate says nothing before three days, then "Paused since" its lapse; nothing beside a sign-in
     refusal, and nothing once a new certificate is held. */
  async function pausedScene() {
    const cert = { until: T0 };
    const early = ST.pausedLine(cert, T0 + 3 * DAY - MIN), late = ST.pausedLine(cert, T0 + 3 * DAY), refused = ST.pausedLine(cert, T0 + 4 * DAY, true);
    const resumed = ST.pausedLine({ until: T0 + 5 * DAY }, T0 + 4 * DAY);
    const ok = early === null && !!late && late.since === T0 && refused === null && resumed === null;
    return { ok, detail: brief({ early, late, refused, resumed }) };
  }

  /* E1: turned off everywhere, the row ended: a computer still holding K and S reads it, answers ended and writes nothing back; one the
     person turned on there since (fresh) makes a new store over it. A new computer, holding neither, is turned off by the row as well, though the
     service would take its create. */
  async function endedScene() {
    const w = worldOf(), a = computer(w, "a"), b = computer(w, "b"), c = computer(w, "c");
    const la = await a.look(), lb = await b.look(), end = await a.keeper().end(w.f.row().rev);
    const mark = JSON.stringify(w.f.row()), lb2 = await b.look(), lc = await c.look(), kept = JSON.stringify(w.f.row());
    const la2 = await a.look({ fresh: true }), fresh = w.f.row().keys;
    const ok = la.state === "on" && lb.state === "on" && end.ok === true && lb2.state === "ended" && lc.state === "ended" && !lc.keys && kept === mark
      && la2.state === "on" && la2.made === true && !!fresh && fresh.rt !== la.keys.rt && fresh.rt === la2.keys.rt;
    return { ok, detail: brief({ end, b: lb2.state, newOne: lc.state, markKept: kept === mark, fresh: la2.state, made: la2.made, newStore: !!fresh && !!la.keys && fresh.rt !== la.keys.rt }) };
  }

  /* RK1: the keys replaced elsewhere, the row naming another store than the one this computer's keys open, held back for want of a sign-in in the
     browser: it waits for that sign-in, its keys kept and nothing written, and is not turned off; the sign-in brings the new keys. */
  async function replacedScene() {
    const w = worldOf(), a = computer(w, "a"), b = computer(w, "b");
    const la = await a.look(), lb = await b.look();
    const next = Object.assign({}, w.f.row().keys, { k: crypto.randomBytes(32).toString("hex"), s: crypto.randomBytes(32).toString("hex"), rt: crypto.randomBytes(16).toString("hex") });
    const put = await a.keeper().replace(next, w.f.row().rev), mark = JSON.stringify(w.f.row());
    b.signedIn = false;
    const held = await b.look(), same = JSON.stringify(w.f.row()) === mark, line = ST.storeRow({ provider: "microsoft", pol: { on: true, held: false }, look: held, until: T0 + DAY, now: T0, conflicts: 0 });
    b.signedIn = true;
    const after = await b.look({ relay: Object.assign({}, relayIo(w.R, w.relaySent, b.me), { renew: async k => ({ ok: !!w.R.stores.get(k.rt), why: "not-enrolled" }) }) });
    const ok = la.state === "on" && lb.state === "on" && put.ok === true && held.state === "paused" && held.why === "replaced" && same && line.line === "refused" && line.why === "replaced" && line.on === true
      && after.state === "on" && after.keys.rt === next.rt;
    return { ok, detail: brief({ put: put.ok, held: held.state + "/" + held.why, same, line: line.line + "/" + line.why, after: after.state + "/" + (after.why || ""), newStore: !!after.keys && after.keys.rt === next.rt }) };
  }

  /* L1: this computer leaves by its own signed call to the relay alone, the row neither read nor written: refused, it is not done; taken,
     or a store the relay no longer has, it is. */
  async function leaveScene() {
    const me = { id: "k-me", pub: "a".repeat(64) };
    const keys = { k: "1".repeat(64), s: "2".repeat(64), rt: "3".repeat(32), url: "https://etiuda.dev/relay/v1" };
    const touched = [];
    const keeper = Object.fromEntries(["read", "create", "replace", "end"].map(n => [n, async () => { touched.push(n); return { ok: true }; }]));
    const asked = [];
    let answer = { ok: false, why: "relay" };
    const io = () => ({ keeper, keys, me, relay: { leave: async k => { asked.push(k.rt); return answer; } } });
    const refusedLeave = await ST.storeLeave(io());
    answer = { ok: true };
    const up = await ST.storeLeave(io());
    answer = { ok: false, why: "not-enrolled" };
    const gone = await ST.storeLeave(io());
    const ok = refusedLeave.ok === false && refusedLeave.why === "relay" && up.ok === true && gone.ok === true && asked.length === 3 && asked.every(rt => rt === keys.rt) && touched.length === 0;
    return { ok, detail: brief({ refusedLeave, up, gone, asked: asked.length, rowTouched: touched }) };
  }

  /* G2: a store the service ended (e.g. a company store after a freed seat) answers why "ended" to store/grant: storeLook remakes the
     store once, writing fresh keys to the row and enrolling on the new store, and pauses without looping if the remake also answers ended. */
  async function grantEndedScene() {
    const w = worldOf(), a = computer(w, "a");
    const first = await a.look();
    const oldRt = first.keys && first.keys.rt;
    w.serviceSent.ended = new Set([oldRt]);
    const remade = await a.look();
    const newRt = remade.keys && remade.keys.rt;
    const inRow = w.f.row().keys;
    const live = newRt ? await opens(w.R, newRt, a.me, remade.store) : "";
    w.serviceSent.ended = new Set([newRt]);
    w.serviceSent.refuse = "ended";
    const bounded = await a.look();
    const ok = first.state === "on" && !!oldRt && remade.state === "on" && remade.made === true && !!newRt && newRt !== oldRt
      && !!inRow && inRow.rt === newRt && live === "open" && bounded.state === "paused" && bounded.why === "ended";
    return { ok, detail: brief({ first: first.state, remade: remade.state + "/" + remade.made, sameRt: newRt === oldRt, live, bounded: bounded.state + "/" + bounded.why }) };
  }

  /* G1: the row's keys replaced by another store's, well formed, and the service refusing that store as another person's: this
     computer's sealed copy is still its own store, kept only once the service grants a store (and on a grant, the row's). */
  async function grantRefusedScene() {
    const w = worldOf(), a = computer(w, "a");
    const la = await a.look();
    const mine = a.sealed.keys ? JSON.parse(JSON.stringify(a.sealed.keys)) : null;
    const other = ST.freshKeys(n => crypto.randomBytes(n), "https://relay.test/relay/v1");
    w.f.rows.own = { rev: 2, rt: other.rt, ended: false, keys: other };
    w.serviceSent.refuse = "store";
    const refused = await a.look();
    const kept = a.sealed.keys;
    w.serviceSent.refuse = "";
    const granted = await a.look();
    const after = a.sealed.keys, inRow = w.f.row().keys;
    const ok = la.state === "on" && !!mine && refused.state === "paused" && refused.why === "store" && !!kept && kept.rt === mine.rt && kept.k === mine.k && kept.s === mine.s
      && !!after && !!inRow && after.rt === inRow.rt && after.rt !== mine.rt;
    return { ok, detail: brief({ first: la.state, refused: refused.state + "/" + refused.why, keptOwn: !!kept && !!mine && kept.rt === mine.rt && kept.k === mine.k, granted: granted.state, keptFolders: !!after && !!inRow && after.rt === inRow.rt }) };
  }

  /* W6: a second computer's enrolment at the relay failing, by a refusal, the process ending there or the relay's answer lost: the next look
     enrols it and opens a session, and a third computer enrols after it; the failed look never says on. */
  /* E6: two computers enrol after one read of the row: each enrols itself at the relay, so neither takes the other off; both say on and
     open, and the first computer's roster names all three at its next look. */
  async function enrolRaceScene() {
    const w = worldOf(), a = computer(w, "a"), b = computer(w, "b"), c = computer(w, "c");
    const la = await a.look();
    const real = c.keeper(), stale = await real.read();
    let first = true;
    const once = { keeper: Object.assign({}, real, { read: async () => { if (first) { first = false; return stale; } return real.read(); } }) };
    w.R.clock.now += 1000;
    const lb = await b.look();
    w.R.clock.now += 1000;
    const lc = await c.look(once);
    const openB = lb.state === "on" ? await opens(w.R, lb.keys.rt, b.me, lb.store) : "off";
    const openC = lc.state === "on" ? await opens(w.R, lc.keys.rt, c.me, lc.store) : "off";
    const listed = la.keys ? listedAt(w, la.keys.rt) : [];
    /* The first computer's roster names the others only at its next look: until then their blobs are not its to take. */
    const before = (la.keys && la.keys.devices || []).length;
    w.R.clock.now += 1000;
    const la2 = await a.look(), after = (la2.keys && la2.keys.devices || []).length;
    const ok = la.state === "on" && lb.state === "on" && !first && lc.state === "on" && openB === "open" && openC === "open" && listed.length === 3 && before === 1 && la2.state === "on" && after === 3;
    return { ok, detail: brief({ b: lb.state + "/" + (lb.why || ""), c: lc.state + "/" + (lc.why || ""), openB, openC, listed: listed.length, aRosterFirst: before, aRosterNext: after }) };
  }
  /* E8: sync turned on over the ended row: the new keys written and the answer lost. The look still names the store it wrote as made, and its
     keys are sealed here, so the next look, its sign-in no longer fresh, asks the service to grant that same store as a replacement and
     makes it at the relay. */
  async function madeUnreadScene() {
    const w = worldOf(), a = computer(w, "a");
    const la = await a.look();
    await a.keeper().end(w.f.row().rev);
    w.f.lose = true;
    w.R.clock.now += 1000;
    const l1 = await a.look({ fresh: true }), rt1 = w.f.row().rt, named = l1.made === true && !!l1.keys && l1.keys.rt === rt1 ? rt1 : "";
    const sentBefore = w.serviceSent.length;
    a.signedIn = false;
    w.R.clock.now += 1000;
    const l2 = await a.look({ made: named });
    const asks = w.serviceSent.slice(sentBefore).map(s => JSON.parse(s)), first = asks[0] || {};
    const open = l2.state === "on" ? await opens(w.R, l2.keys.rt, a.me, l2.store) : "off";
    const ok = !!rt1 && rt1 !== la.keys.rt && l1.state === "paused" && !!named && first.rt === rt1 && !!first.extra && first.extra.replace === true
      && l2.state === "on" && l2.keys.rt === rt1 && open === "open";
    return { ok, detail: brief({ l1: l1.state + "/" + (l1.why || ""), named: !!named, replace: !!(first.extra && first.extra.replace), l2: l2.state, same: !!l2.keys && l2.keys.rt === rt1, open }) };
  }
  async function enrolFaultScene() {
    const out = {};
    let all = true;
    for (const [name, how] of [["relay refused", "refuse"], ["relay ended", "die"], ["relay answer lost", "lost"]]) {
      const w = worldOf(), a = computer(w, "a"), b = computer(w, "b"), c = computer(w, "c");
      const la = await a.look();
      let armed = true;
      const relay = relayIo(w.R, w.relaySent, b.me);
      const fault = async real => {
        if (!armed) return real();
        armed = false;
        if (how === "die") throw new Error("the process ended here");
        if (how === "lost") await real();
        return { ok: false, why: "relay" };
      };
      const faulty = { relay: Object.assign({}, relay, { enrol: (k, cert, on) => fault(() => relay.enrol(k, cert, on)) }) };
      let first = "";
      w.R.clock.now += 1000;
      try { const l = await b.look(faulty); first = l.state + "/" + (l.why || ""); } catch { first = "ended"; }
      w.R.clock.now += 1000;
      const lb = await b.look();
      w.R.clock.now += 1000;
      const lc = await c.look();
      const listed = la.keys ? listedAt(w, la.keys.rt) : [];
      const openB = lb.state === "on" ? await opens(w.R, lb.keys.rt, b.me, lb.store) : "off", openC = lc.state === "on" ? await opens(w.R, lc.keys.rt, c.me, lc.store) : "off";
      all = all && la.state === "on" && !armed && first !== "on/" && lb.state === "on" && openB === "open" && lc.state === "on" && openC === "open" && listed.length === 3;
      out[name] = first + " > b " + lb.state + "/" + (lb.why || "") + " " + openB + ", c " + lc.state + "/" + (lc.why || "") + " " + openC + ", listed " + listed.length;
    }
    return { ok: all, detail: brief(out) };
  }

  /* R7: a look that failed for a passing reason (the licence service unreached, the relay not answering or its rate)
     is tried again by itself at growing gaps, seven times in a little over two hours, then not; any other answer, on, ended or a refusal,
     never. Read from storeLook's own answers where the stand-ins give them. */
  async function againScene() {
    const gaps = [];
    for (let i = 0; i <= 8; i++) gaps.push(ST.lookAgainIn({ state: "paused", why: "unreached" }, i));
    const grows = gaps.slice(0, 7).every((g, i) => g > 0 && (i === 0 || g > gaps[i - 1])) && gaps[7] === 0 && gaps[8] === 0;
    const total = gaps.reduce((s, g) => s + g, 0);
    const passing = [["unavailable", "offline"], ["paused", "unreached"], ["paused", "relay"], ["paused", "rate"]].filter(([state, why]) => !(ST.lookAgainIn({ state, why }, 0) > 0));
    const never = [["on", ""], ["ended", ""], ["paused", "signin"], ["paused", "store"], ["paused", "seat-lapsed"], ["paused", "bad-signature"], ["unavailable", "consent"],
      ["paused", "browser"], ["paused", "gone"], ["paused", "refused"], ["unavailable", "keyring"], ["unavailable", ""]].filter(([state, why]) => ST.lookAgainIn({ state, why }, 0) !== 0);
    const looks = {};
    { const w = worldOf(), a = computer(w, "a"); w.f.offline = true; looks.offline = await a.look(); }
    { const w = worldOf(), a = computer(w, "a"); w.serviceSent.down = true; looks.unreached = await a.look(); }
    { const w = worldOf(), a = computer(w, "a"); w.serviceSent.refuse = "store"; looks.refused = await a.look(); }
    { const w = worldOf(), a = computer(w, "a"); looks.on = await a.look(); }
    const fromLooks = ST.lookAgainIn(looks.offline, 0) > 0 && ST.lookAgainIn(looks.unreached, 0) > 0 && ST.lookAgainIn(looks.refused, 0) === 0 && ST.lookAgainIn(looks.on, 0) === 0;
    const ok = grows && total > 2 * HOUR && total < 3 * HOUR && !passing.length && !never.length && fromLooks;
    return { ok, detail: brief({ gaps, total, passingNotTried: passing, triedAnyway: never, looks: Object.keys(looks).map(k => k + " " + looks[k].state + "/" + (looks[k].why || "")) }) };
  }

  /* ---- THE RELAY'S LIST: each computer enrols only itself at the relay, which alone applies the cap; the row holds no list ---- */
  /* A store of `n` computers, each enrolled by its first look on day 0, a second apart; `o` as computer() takes it. */
  async function fleetOf(n, o) {
    const w = worldOf(), all = [];
    for (let i = 0; i < n; i++) {
      const c = computer(w, "c" + i, o), l = await c.look();
      if (l.state !== "on") throw new Error("c" + i + " " + l.state + "/" + (l.why || ""));
      all.push(c);
      w.R.clock.now += 1000;
    }
    return { w, all };
  }
  /* Each of `cs` seen on day `d`: a look, and a session opened on its certificate. */
  async function seenOn(w, cs, d) {
    dayMs(w, d);
    for (const c of cs) { const l = await c.look(); if (l.state === "on") await opens(w.R, l.keys.rt, c.me, l.store); w.R.clock.now += 1000; }
  }
  const openOf = async (w, c, l) => (l && l.state === "on" ? opens(w.R, l.keys.rt, c.me, l.store) : "off");
  const ids = l => (l && l.keys && Array.isArray(l.keys.devices) ? l.keys.devices.map(d => d.id) : []);
  /* RL1: the first and second computers: the row holds the keys and no list; each look's roster is the relay's list, signed
     entry by entry by S, the second's naming both and the first's at its next look too; both open. */
  async function relayListScene() {
    const w = worldOf(), a = computer(w, "a"), b = computer(w, "b");
    const la = await a.look();
    w.R.clock.now += 1000;
    const lb = await b.look();
    w.R.clock.now += 1000;
    const la2 = await a.look();
    const raw = w.f.row().keys, rt = lb.keys ? lb.keys.rt : "";
    const listed = listedAt(w, rt).sort().join(), both = [a.me.id, b.me.id].sort().join();
    const openA = await openOf(w, a, la2), openB = await openOf(w, b, lb);
    /* The file holds no list and no rev (RLo). */
    const ok = la.state === "on" && lb.state === "on" && la2.state === "on" && !("devices" in raw) && !("rev" in raw) && ids(la).join() === a.me.id
      && ids(lb).sort().join() === both && ids(la2).sort().join() === both && listed === both && openA === "open" && openB === "open";
    return { ok, detail: brief({ a: la.state, b: lb.state, fileFields: Object.keys(raw), aFirst: ids(la).length, bRoster: ids(lb).length, aNext: ids(la2).length, listed: listedAt(w, rt).length, openA, openB }) };
  }
  /* RLo: what a look sends store/keys is the keys and the store's address and nothing else (no list, no rev, no kind inside); what this
     computer seals for itself names the kind beside them, and no list in it is taken. */
  async function olderReaderScene() {
    const w = worldOf(), a = computer(w, "a");
    const la = await a.look(), sent = JSON.parse(w.f.bodies.find(b => /"act":"create"/.test(b)));
    const text = ST.keyText(a.sealed.keys), theirs = ST.keyRead(JSON.stringify(Object.assign(JSON.parse(text), { devices: [{ id: "k-" + "0".repeat(16), pub: "a".repeat(64), desk: "q" }], rev: 7 })));
    const plain = Object.keys(sent.keys).sort().join() === "k,rt,s,url" && Object.keys(JSON.parse(text)).sort().join() === "format,k,kind,of,rt,s,url";
    const ok = la.state === "on" && plain && !!theirs && theirs.rt === la.keys.rt && theirs.kind === "own" && !("devices" in theirs) && !("rev" in theirs);
    return { ok, detail: brief({ a: la.state, plain, sent: Object.keys(sent.keys), listTaken: !!theirs && "devices" in theirs }) };
  }
  /* RL2 and RL3, the test architect's V1 and V2 on the relay's list: 64 computers, a seen last on day 0 and the rest on day 1; z, the
     65th, joins on day 2. V1: z's enrolment taken by the relay and its answer lost, then a looks, then z again: a, the least recently
     seen, is the one the cap drops. V2: b seen again on day 2, then a looks inside z's look, between its grant and its enrolment, and so
     is seen then too: the one dropped is the least recently seen of the rest (the oldest enrolled of day 1). Either way the computer
     dropped is told capped and asks nothing at its next look; a live computer is never the one dropped: b (and in V2 a) stays on and
     opens; z is on and opens; the relay lists 64. `o.sealsNothing` for a computer whose system seals nothing (Linux with no keyring),
     every computer so here. */
  async function capWindowScene(v2, o) {
    const { w, all } = await fleetOf(64, o);
    const a = all[0], b = all[1];
    await seenOn(w, all.slice(1), 1);
    if (v2) await seenOn(w, [b], 2);
    dayMs(w, 2);
    w.R.clock.now += HOUR;
    const z = computer(w, "z", o), relay = relayIo(w.R, w.relaySent, z.me);
    /* The computer the cap is to drop: a in V1; in V2 the oldest enrolled of those last seen on day 1. */
    const victim = v2 ? all[2] : a;
    let aIn = null;
    const fault = v2 ? { relay: Object.assign({}, relay, { enrol: async (k, c, on) => { aIn = await a.look(); w.R.clock.now += 1000; return relay.enrol(k, c, on); } }) }
      : { relay: Object.assign({}, relay, { enrol: async (k, c, on) => { await relay.enrol(k, c, on); return { ok: false, why: "relay" }; } }) };
    const z1 = await z.look(fault);
    w.R.clock.now += 1000;
    const v1 = await victim.look();
    w.R.clock.now += 1000;
    const z2 = await z.look();
    dayMs(w, 3);
    const sent = w.relaySent.length;
    const v2look = await victim.look();
    const asked = w.relaySent.length - sent;
    const b2 = await b.look(), z3 = await z.look(), a3 = v2 ? await a.look() : null;
    const rt = b2.keys ? b2.keys.rt : "", listed = listedAt(w, rt);
    const openB = await openOf(w, b, b2), openZ = await openOf(w, z, z3), openA = v2 ? await openOf(w, a, a3) : "";
    const ok = (v2 ? aIn && aIn.state === "on" && z1.state === "on" && a3.state === "on" && openA === "open" && listed.indexOf(a.me.id) > -1 : z1.state !== "on")
      && v1.state === "paused" && v1.why === "capped" && v2look.state === "paused" && v2look.why === "capped"
      && asked === 0 && b2.state === "on" && openB === "open" && z2.state === "on" && z3.state === "on" && openZ === "open" && listed.length === 64
      && listed.indexOf(b.me.id) > -1 && listed.indexOf(z.me.id) > -1 && listed.indexOf(victim.me.id) < 0;
    return { ok, detail: brief({ aInside: aIn ? aIn.state : null, z1: z1.state + "/" + (z1.why || ""), dropped: victim.label, look1: v1.state + "/" + (v1.why || ""), z2: z2.state,
      look2: v2look.state + "/" + (v2look.why || ""), askedAtLook2: asked, b: b2.state + "/" + (b2.why || ""), openB, z: z3.state, openZ, a: a3 ? a3.state : "", openA,
      listed: listed.length, droppedListed: listed.indexOf(victim.me.id) > -1 }) };
  }
  /* RL4 to RL6, the test architect's four-computer case on the relay's list: a and b on; c joins; d's look reads the row from before
     c's look; then (j) e joins, (l) b leaves by itself, or (u) e's enrolment is refused and e never looks again, d looking once more. c
     stays on and opens a day and two days later, and the relay lists it. */
  async function fourScene(variant) {
    const w = worldOf(), [a, b, c, d, e] = ["a", "b", "c", "d", "e"].map(n => computer(w, n));
    await a.look(); w.R.clock.now += 1000;
    await b.look(); w.R.clock.now += 1000;
    const real = d.keeper(), before = await real.read();
    const lc = await c.look(); w.R.clock.now += 1000;
    let first = true;
    const stale = { keeper: Object.assign({}, real, { read: async () => { if (first) { first = false; return before; } return real.read(); } }) };
    const ld = await d.look(stale); w.R.clock.now += 1000;
    let third = "";
    if (variant === "j") third = (await e.look()).state;
    if (variant === "l") third = JSON.stringify(await ST.storeLeave({ keys: b.sealed.keys, me: b.me, relay: relayIo(w.R, w.relaySent, b.me) }));
    if (variant === "u") {
      const relay = relayIo(w.R, w.relaySent, e.me);
      third = (await e.look({ relay: Object.assign({}, relay, { enrol: async () => ({ ok: false, why: "relay" }) }) })).state;
      w.R.clock.now += 1000;
      await d.look();
    }
    dayMs(w, 1);
    const c1 = await c.look(), open1 = await openOf(w, c, c1);
    dayMs(w, 2);
    const c2 = await c.look(), open2 = await openOf(w, c, c2);
    const rt = c2.keys ? c2.keys.rt : "", listed = listedAt(w, rt);
    const has = x => listed.indexOf(x.me.id) > -1;
    const tail = variant === "j" ? has(e) : variant === "l" ? !has(b) : !has(e);
    const ok = lc.state === "on" && ld.state === "on" && c1.state === "on" && open1 === "open" && c2.state === "on" && open2 === "open" && has(c) && has(a) && has(d) && tail;
    return { ok, detail: brief({ c: lc.state, d: ld.state, third, cDay1: c1.state + "/" + (c1.why || ""), open1, cDay2: c2.state + "/" + (c2.why || ""), open2, cListed: has(c), tail }) };
  }
  /* RL8, B2: a and b live and oldest, 62 computers enrolled after them and never seen again, then z and y join: each takes the place of
     the oldest never seen, a and b stay on and open, and so do z and y. */
  async function deadKeysScene() {
    const { w, all } = await fleetOf(64);
    const a = all[0], b = all[1];
    for (let d = 1; d <= 3; d++) await seenOn(w, [a, b], d);
    const z = computer(w, "z"), y = computer(w, "y");
    const lz = await z.look(); w.R.clock.now += 1000;
    const ly = await y.look(); w.R.clock.now += 1000;
    const la = await a.look(), lb = await b.look();
    const rt = la.keys ? la.keys.rt : "", listed = listedAt(w, rt);
    const gone = all.filter(c => listed.indexOf(c.me.id) < 0).map(c => c.label);
    const opened = [await openOf(w, a, la), await openOf(w, b, lb), await openOf(w, z, lz), await openOf(w, y, ly)];
    const ok = lz.state === "on" && ly.state === "on" && la.state === "on" && lb.state === "on" && listed.length === 64 && gone.join() === "c2,c3" && opened.every(x => x === "open");
    return { ok, detail: brief({ z: lz.state, y: ly.state, a: la.state, b: lb.state, listed: listed.length, gone, opened }) };
  }
  /* RL9: This computer leaves by itself: one call to the relay signed by its own key, the row not written; refused, it is not
     done; done, the relay lists it no more and its hello is removed, while the other computer stays; leaving again, or a store the relay
     no longer has, is done. */
  async function leaveSelfScene() {
    const w = worldOf(), a = computer(w, "a"), b = computer(w, "b");
    await a.look(); w.R.clock.now += 1000;
    const lb = await b.look(); w.R.clock.now += 1000;
    const file = JSON.stringify(w.f.row()), relay = relayIo(w.R, w.relaySent, b.me);
    const refusedLeave = await ST.storeLeave({ keys: b.sealed.keys, me: b.me, relay: Object.assign({}, relay, { leave: async () => ({ ok: false, why: "relay" }) }) });
    const done = await ST.storeLeave({ keys: b.sealed.keys, me: b.me, relay });
    const listed = listedAt(w, lb.keys.rt);
    const helloB = await opens(w.R, lb.keys.rt, b.me, lb.store);
    const again = await ST.storeLeave({ keys: b.sealed.keys, me: b.me, relay });
    const elsewhere = await ST.storeLeave({ keys: Object.assign({}, b.sealed.keys, { rt: "9".repeat(32) }), me: b.me, relay });
    const la = await a.look(), openA = await openOf(w, a, la);
    const ok = refusedLeave.ok === false && done.ok === true && listed.indexOf(b.me.id) < 0 && listed.indexOf(a.me.id) > -1 && helloB === "session removed" && again.ok === true
      && elsewhere.ok === true && JSON.stringify(w.f.row()) === file && la.state === "on" && openA === "open";
    return { ok, detail: brief({ refusedLeave, done, bListed: listed.indexOf(b.me.id) > -1, helloB, again, elsewhere, rowUntouched: JSON.stringify(w.f.row()) === file, a: la.state, openA }) };
  }
  /* RLa: a computer told it was taken off (here by another computer, as an older relay recorded it): its look pauses with that reason,
     its sealed copy kept, and its next look asks neither the service nor the relay; turned on here (fresh), it enrols again and opens. */
  async function removedScene() {
    const w = worldOf(), a = computer(w, "a"), b = computer(w, "b");
    const la = await a.look(); w.R.clock.now += 1000;
    await b.look(); w.R.clock.now += 1000;
    const rows = w.R.stores.get(la.keys.rt);
    rows.put("gone:" + a.me.id, { pub: a.me.pub, desk: a.me.desk, at: w.R.clock.now, ord: 1, by: b.me.pub });
    rows.del("dev:" + a.me.id);
    const l1 = await a.look();
    const kept = !!a.sealed.keys && a.sealed.keys.rt === la.keys.rt;
    const sent = w.relaySent.length, asked = w.serviceSent.length;
    const l2 = await a.look();
    const quiet = w.relaySent.length === sent && w.serviceSent.length === asked;
    w.R.clock.now += 1000;
    const l3 = await a.look({ fresh: true });
    const openA = await openOf(w, a, l3);
    const ok = l1.state === "paused" && l1.why === "taken-off" && l1.removed === ST.storeTag(la.keys.rt) + ":taken-off" && kept && l2.state === "paused" && l2.why === "taken-off" && quiet
      && l3.state === "on" && openA === "open" && listedAt(w, la.keys.rt).indexOf(a.me.id) > -1;
    return { ok, detail: brief({ l1: l1.state + "/" + (l1.why || ""), removed: l1.removed === ST.storeTag(la.keys.rt) + ":taken-off", kept, l2: l2.state + "/" + (l2.why || ""), quiet, l3: l3.state + "/" + (l3.why || ""), openA }) };
  }
  /* RLb: a key the relay adds by itself (no enrolment S signed, or one signed by another key) is on no computer's roster; and were it on
     one, a blob it sealed without K does not open, while the same blob from a listed computer sealed under K does. */
  async function relayAddedScene() {
    const w = worldOf(), a = computer(w, "a"), b = computer(w, "b"), x = keyPair(), y = keyPair();
    const la = await a.look(); w.R.clock.now += 1000;
    await b.look(); w.R.clock.now += 1000;
    const rows = w.R.stores.get(la.keys.rt), rt = la.keys.rt;
    rows.put("dev:" + x.id, { pub: x.pub, desk: x.desk, at: w.R.clock.now });
    const forged = C.enrolBytes(rt, w.R.clock.now, { id: y.id, pub: y.pub, desk: y.desk }, false);
    rows.put("dev:" + y.id, { pub: y.pub, desk: y.desk, t: w.R.clock.now, sig: signWith(y.privateKey, forged), at: w.R.clock.now });
    const la2 = await a.look();
    const roster = ids(la2);
    const K2 = Buffer.from(la2.keys.k, "hex");
    const trust = { lead: { keyId: ST.pubOf(la2.keys.s), public: ST.pubOf(la2.keys.s) }, desks: [x, b.me].map(k => ({ keyId: k.id, deskId: k.desk, public: k.pub })) };
    const sealBy = (k, key) => B.seal({ relayTeamId: rt, epoch: 1, teamKey: key, writer: { keyId: k.id, privateKey: k.privateKey }, path: "desks/" + k.desk + "/sync.json", body: "{}", counter: 1, place: "desk:" + k.desk });
    const fromX = B.openBlob({ blob: sealBy(x, crypto.randomBytes(32)), relayTeamId: rt, trust, epoch: 1, teamKey: K2, counters: {} });
    const fromB = B.openBlob({ blob: sealBy(b.me, K2), relayTeamId: rt, trust, epoch: 1, teamKey: K2, counters: {} });
    const ok = la2.state === "on" && roster.indexOf(x.id) < 0 && roster.indexOf(y.id) < 0 && roster.indexOf(a.me.id) > -1 && roster.indexOf(b.me.id) > -1
      && fromX.ok === false && fromX.reason === "bad-signature" && fromB.ok === true;
    return { ok, detail: brief({ a: la2.state, roster: roster.length, unsignedIn: roster.indexOf(x.id) > -1, otherSignedIn: roster.indexOf(y.id) > -1, fromX: fromX.ok ? "opened" : fromX.reason, fromB: fromB.ok ? "opened" : fromB.reason }) };
  }
  /* RLc: an older desk's whole list (b's, naming only itself) takes nobody off: a and c stay listed, on and open, and b stays listed. */
  async function oldDeskScene() {
    const w = worldOf(), a = computer(w, "a"), b = computer(w, "b"), c = computer(w, "c");
    await a.look(); w.R.clock.now += 1000;
    const lb = await b.look(); w.R.clock.now += 1000;
    await c.look(); w.R.clock.now += 1000;
    const k = Object.assign({}, b.sealed.keys, { devices: [{ id: b.me.id, pub: b.me.pub, desk: b.me.desk }], rev: 99 });
    const posted = await relayIo(w.R, w.relaySent, b.me).devices(k, lb.store);
    const la = await a.look(), lc = await c.look();
    const listed = listedAt(w, lb.keys.rt);
    const openA = await openOf(w, a, la), openC = await openOf(w, c, lc);
    const ok = posted.ok === true && la.state === "on" && lc.state === "on" && openA === "open" && openC === "open" && [a, b, c].every(x => listed.indexOf(x.me.id) > -1);
    return { ok, detail: brief({ posted, a: la.state, c: lc.state, openA, openC, listed: listed.length }) };
  }
  /* RLe: what the page is told of a removal: the row's line "removed", why "cap" or "other", the switch shown off (the person's own On is
     the way back); said once, as an unavailable reason is; never tried again by itself. */
  async function removedRowScene() {
    const pol = ST.storePolicy(false, undefined, false), row = why => ST.storeRow({ provider: "microsoft", pol, look: { state: "paused", why }, until: T0 + DAY, now: T0 });
    const cap = row("capped"), other = row("taken-off");
    let kept = "";
    const said = [];
    for (const why of ["capped", "capped", "taken-off"]) { const r = ST.sayOnce(kept, { state: "paused", why }); kept = r.kept; if (r.say) said.push(r.say); }
    const again = ST.lookAgainIn({ state: "paused", why: "capped" }, 0);
    const ok = cap.line === "removed" && cap.why === "cap" && cap.on === false && other.line === "removed" && other.why === "other" && other.on === false
      && said.join() === "capped,taken-off" && again === 0;
    return { ok, detail: brief({ cap: cap.line + "/" + cap.why + "/" + cap.on, other: other.line + "/" + other.why + "/" + other.on, said, again }) };
  }
  /* RLf: a computer taken off whose sync a policy holds on: the policy stands for the person's On, so its next look enrols it again (with
     on) and it opens, though nobody pressed On; a computer whose policy holds nothing stays off. */
  async function heldOnScene() {
    const w = worldOf(), a = computer(w, "a"), b = computer(w, "b");
    const la = await a.look(); w.R.clock.now += 1000;
    await b.look(); w.R.clock.now += 1000;
    const rows = w.R.stores.get(la.keys.rt);
    rows.put("gone:" + a.me.id, { pub: a.me.pub, desk: a.me.desk, at: w.R.clock.now, ord: 1, cap: true });
    rows.del("dev:" + a.me.id);
    const l1 = await a.look();
    w.R.clock.now += 1000;
    const l2 = await a.look({ heldOn: true });
    const openA = await openOf(w, a, l2);
    const ok = l1.state === "paused" && l1.why === "capped" && l2.state === "on" && openA === "open" && listedAt(w, la.keys.rt).indexOf(a.me.id) > -1 && a.removed === "";
    return { ok, detail: brief({ l1: l1.state + "/" + (l1.why || ""), held: l2.state + "/" + (l2.why || ""), openA, removedKept: a.removed }) };
  }
  /* RLg: a list behind the last this computer took of the store (a relay answering an older revision) is not taken: paused as the relay
     not answering; the same revision or a later one is. */
  async function behindScene() {
    const w = worldOf(), a = computer(w, "a"), b = computer(w, "b");
    await a.look(); w.R.clock.now += 1000;
    await b.look(); w.R.clock.now += 1000;
    const la = await a.look(), last = Number(String(a.listed).split(":")[1]);
    const relay = relayIo(w.R, w.relaySent, a.me), back = by => ({ relay: Object.assign({}, relay, { enrol: async (k, c, on) => { const r = await relay.enrol(k, c, on); return r.ok ? Object.assign({}, r, { rev: r.rev - by }) : r; } }) });
    w.R.clock.now += 1000;
    const older = await a.look(back(1));
    w.R.clock.now += 1000;
    const same = await a.look();
    const ok = la.state === "on" && last > 0 && older.state === "paused" && older.why === "relay" && same.state === "on" && Number(String(a.listed).split(":")[1]) >= last;
    return { ok, detail: brief({ last, older: older.state + "/" + (older.why || ""), same: same.state }) };
  }
  /* RLh: a list that does not name this computer as S signed its enrolment (the relay leaving it out, or its entry's signature not S's) is
     not taken: paused as the relay not answering. */
  async function notListedScene() {
    const w = worldOf(), a = computer(w, "a"), b = computer(w, "b");
    await a.look(); w.R.clock.now += 1000;
    await b.look(); w.R.clock.now += 1000;
    const relay = relayIo(w.R, w.relaySent, a.me);
    const drop = { relay: Object.assign({}, relay, { enrol: async (k, c, on) => { const r = await relay.enrol(k, c, on); return r.ok ? Object.assign({}, r, { keys: r.keys.filter(e => e.id !== a.me.id) }) : r; } }) };
    const forge = { relay: Object.assign({}, relay, { enrol: async (k, c, on) => { const r = await relay.enrol(k, c, on); return r.ok ? Object.assign({}, r, { keys: r.keys.map(e => (e.id === a.me.id ? Object.assign({}, e, { sig: "0".repeat(128) }) : e)) }) : r; } }) };
    const left = await a.look(drop); w.R.clock.now += 1000;
    const forged = await a.look(forge); w.R.clock.now += 1000;
    const plainLook = await a.look();
    const ok = left.state === "paused" && left.why === "relay" && forged.state === "paused" && forged.why === "relay" && plainLook.state === "on";
    return { ok, detail: brief({ leftOut: left.state + "/" + (left.why || ""), forged: forged.state + "/" + (forged.why || ""), then: plainLook.state }) };
  }
  /* RLd: the byte forms this computer signs are the relay's own (relay/core.cjs enrolBytes and leaveBytes). */
  async function bytesScene() {
    const key = { id: "k-0123456789abcdef", pub: "a".repeat(64), desk: "k-fedcba9876543210" }, rt = "3".repeat(32), t = T0;
    const same = (p, q) => Buffer.isBuffer(p) && Buffer.isBuffer(q) && p.equals(q);
    const ok = same(ST.enrolBytes(rt, t, key, false), C.enrolBytes(rt, t, key, false)) && same(ST.enrolBytes(rt, t, key, true), C.enrolBytes(rt, t, key, true))
      && same(ST.leaveBytes(rt, t, key.id), C.leaveBytes(rt, t, key.id)) && !same(ST.enrolBytes(rt, t, key, true), ST.enrolBytes(rt, t, key, false));
    const of = more => ST.keysBytes(Object.assign({ from: "desk", key: "a".repeat(64), kind: "own", act: "read", t: T0 }, more)).toString("utf8"), keys = { k: "1".repeat(64), s: "2".repeat(64), rt, url: "https://relay.test/relay/v1" };
    const head = act => ["etiuda-licence-store-keys", "desk", "a".repeat(64), "own", act, T0].join("\n");
    const row = of() === head("read") && of({ act: "end", base: 4 }) === head("end") + "\nbase:4" && of({ act: "replace", base: 4, keys }) === head("replace") + "\nkeys:" + [keys.k, keys.s, rt, keys.url].join("\n") + "\nbase:4"
      && of({ act: "create", keys }) === head("create") + "\nkeys:" + [keys.k, keys.s, rt, keys.url].join("\n");
    return { ok: ok && row, detail: brief({ enrol: typeof ST.enrolBytes, leave: typeof ST.leaveBytes, row }) };
  }

  const results = {};
  const LEGS = [
    ["RLo", olderReaderScene, "what a look sends store/keys is the keys and the store's address and nothing else; this computer's own sealed copy names its kind beside them, and no list in it is taken"],
    ["RL1", relayListScene, "the row holds the keys and no list; each look's roster is the relay's list, S-signed entry by entry, naming both computers once both have looked; both open"],
    ["RL2", () => capWindowScene(false), "V1: 64 computers, a least recently seen; z the 65th, its enrolment's answer lost, then a looks, then z: a is told capped and asks nothing at its next look, b and z stay on and open, the relay lists 64"],
    ["RL3", () => capWindowScene(true), "V2: b seen again, then a looks inside z's look, between its grant and its enrolment, and is seen then: the least recently seen of the rest is dropped, told capped, asking nothing at its next look; a, b and z on and open, the relay lists 64"],
    ["RL4", () => fourScene("j"), "Z1j: a and b on, c joins, d's look reads the row from before c's, e joins: c on and open a day and two days later, listed"],
    ["RL5", () => fourScene("l"), "Z1l: the same with b leaving by itself in e's place: c on and open, b listed no more"],
    ["RL6", () => fourScene("u"), "Z1u: the same with e's enrolment refused and e never looking again, d looking once more: c on and open, listed"],
    ["RL7", async () => { const v1 = await capWindowScene(false, { sealsNothing: true }), v2 = await capWindowScene(true, { sealsNothing: true }); return { ok: v1.ok && v2.ok, detail: "V1 " + v1.detail + " V2 " + v2.detail }; },
      "V1 and V2 where no computer seals anything (Linux with no keyring): the same ends, the least recently seen capped, every live computer on and open"],
    ["RL8", deadKeysScene, "B2: a and b live and oldest, 62 never seen again, then z and y: each takes the oldest never-seen one's place; a, b, z and y on and open"],
    ["RL9", leaveSelfScene, "This computer leaves by itself: one call signed by its own key and the row not written; refused, not done; done, it is listed no more and its hello removed, the other staying; again, or another store, done"],
    ["RLa", removedScene, "a computer taken off pauses with its reason, keeps its sealed copy, and asks nothing at its next look; turned on here, it enrols again and opens"],
    ["RLb", relayAddedScene, "a key the relay adds by itself, unsigned or signed by another key, is on no roster; were it on one, its blob sealed without K does not open, while a listed computer's under K does"],
    ["RLc", oldDeskScene, "an older desk's whole list naming only itself takes nobody off: the others stay listed, on and open"],
    ["RLd", bytesScene, "the enrolment and leave byte forms this computer signs are the relay's own"],
    ["RLe", removedRowScene, "a removal shows as the row's removed line, its cause cap or other, the switch off; said once; never tried again by itself"],
    ["RLf", heldOnScene, "a computer taken off whose sync a policy holds on enrols again at its next look and opens, the policy standing for the person's On"],
    ["RLg", behindScene, "a relay list behind the last this computer took is not taken (paused, as the relay not answering); the same or a later one is"],
    ["RLh", notListedScene, "a relay list not naming this computer as S signed it, left out or with a forged entry, is not taken (paused, as the relay not answering)"],
    ["R7", againScene, "a look that failed for a passing reason is tried again at growing gaps, seven times in a little over two hours, then not; on, ended or a refusal never"],
    ["E8", madeUnreadScene, "sync turned on over the ended row, the new keys written and the answer lost: the store written is named as made and its keys sealed here, and the next look, with no fresh sign-in, grants it as a replacement and makes it, on that store"],
    ["E6", enrolRaceScene, "two computers enrolling after one read of the row: each enrols itself at the relay, both say on and open, and the relay lists all three; the first computer's roster names them at its next look, silent for one look interval"],
    ["W6", enrolFaultScene, "a second computer's enrolment at the relay failing (refused, the process ended there, or the relay's answer lost): the next look enrols it and it opens a session, and a third computer enrols after it"],
    ["G1", grantRefusedScene, "another store's keys in the row, refused by the service as another person's, leaves this computer's sealed copy its own; granted, the row's store is kept"],
    ["G2", grantEndedScene, "a store ended by the service (why \"ended\") is remade once by storeLook onto a fresh store that opens, and pauses without looping if the remake is also refused ended"],
    ["L1", leaveScene, "This computer leaves by its own call to the relay alone, the row neither read nor written: refused, not done; taken, or a store the relay no longer has, done"],
    ["C1", firstAndSecondScene, "the first computer finds no row and makes the store, and a second computer of the person, signed in in its browser, is handed the keys and opens a session at its first look; neither shows nor asks anything"],
    ["C1r", () => raceScene(false), "two computers with no keys making a store at once end on one row and one store, one replace asked, nothing ended"],
    ["C1rg", () => raceScene(true), "the same where the one that lost holds no fresh sign-in: it stops at browser, makes no store of its own, and joins once signed in"],
    ["K1", sealedScene, "the keys kept back, a row the service cannot open or one in no shape known are never taken for no row: nothing is made, the computer's own copy of that same store serves, and a sign-in brings the keys"],
    ["K2", beforeScene, "keys from before become the row as they are, with no sign-in, and a second computer holding them goes on; keys of one kind never become another kind's row"],
    ["K3", leadScene, "a leader's copy is never ended, replaced or said to replace from here: ended it answers ended, gone it is paused as gone, the row as it was"],
    ["K4", replaceAsksScene, "a store gone under a live row is replaced only with a fresh sign-in: without one it stops at browser, the row and this computer's copy as they were"],
    ["C1m", makingScene, "a computer that meets the row before its maker has made the store at the relay makes that same store and adopts it: one store, one row, none ended"],
    ["C2", keysStayScene, "K and S reach store/keys and each computer's own sealing alone: no store grant and nothing sent to the relay holds either"],
    ["C3", unreachedScene, "store/keys unreached, down, throttled or refusing pauses the look with its reason, makes nothing and throws nothing, only the passing ones tried again; what the desk says of itself is said once"],
    ["M1", madeOutageScene, "a store made while the licence service was out is still granted as a replacement and made at the relay at the next look, its maker naming it"],
    ["C4", deletedScene, "the row gone while a computer holds K and S is made again, the same store; with none holding them the next sign-in makes a new store and asks the service for it"],
    ["C6", policyScene, "a managed computer with PersonalStore unset does not sync; on or company it does, held; elsewhere sync is on unless the person turned it off"],
    ["RK1", replacedScene, "the keys replaced elsewhere and held back here: the row waits for a sign-in in the browser, said as replaced keys, never as turned off, and the sign-in brings the new store"],
    ["E1", endedScene, "turned off everywhere: a computer holding K and S reads the row ended, answers ended and writes nothing back; turned on there since, a new store is made over it"],
    ["C10", pausedScene, "a lapsed store certificate says nothing before three days, then Paused since its lapse; nothing beside a sign-in refusal or once renewed"],
  ];
  for (const [id, scene, line] of LEGS) {
    const r = await safe(scene);
    results[id] = r;
    check(r.ok === true, id + " " + line + ": " + r.detail);
  }

  /* ---- the plants: each guard lifted, or a fault put in, in a copy of shell/sync/store.cjs turns its leg red ---- */
  const PRODUCT = path.join(ROOT, "shell", "sync", "store.cjs");
  let copies = 0;
  async function planted(change, fn) {
    const digest = sha(fs.readFileSync(PRODUCT)), kept = ST;
    let turned = false, detail = "plant line absent";
    try {
      const text = fs.readFileSync(PRODUCT, "utf8");
      const next = change(text);
      if (next !== null && next !== text) {
        const dir = path.join(WORK, "p" + (++copies));
        fs.mkdirSync(dir, { recursive: true });
        fs.writeFileSync(path.join(dir, "store.cjs"), next);
        ST = require(path.join(dir, "store.cjs"));
        const r = await safe(fn);
        turned = r.ok !== true;
        detail = turned ? "the leg turned red" : "the leg still held";
      }
    } catch (e) { detail = e && e.message ? e.message : String(e); }
    finally { ST = kept; }
    return { turned, back: sha(fs.readFileSync(PRODUCT)) === digest, detail };
  }
  const lift = tag => text => { const lines = text.split(/\n/), at = lines.findIndex(l => l.indexOf("/* plant:" + tag + " */") >= 0); if (at < 0) return null; lines.splice(at, 1); return lines.join("\n"); };
  const swap = (from, to) => text => (text.split(from).length === 2 ? text.split(from).join(to) : null);
  const scenes = Object.fromEntries(LEGS.map(([id, scene]) => [id, scene]));
  const PLANTS = [
    ["filler fields", "RLo", swap("const keysOnly = k => ({ k: k.k, s: k.s, rt: k.rt, url: k.url });", "const keysOnly = k => ({ k: k.k, s: k.s, rt: k.rt, url: k.url, devices: [] });"), "an empty list nothing reads sent with the keys"],
    ["every answer again", "R7", swap("  if (!look || (look.state !== \"unavailable\" && look.state !== \"paused\") || PASSING.indexOf(String(look.why)) < 0) return 0; /* plant:again-passing */", "  if (!look) return 0; /* plant:again-passing */"), "a look that is on, or refused, tried again"],
    ["no bound", "R7", swap("tries < LOOK_AGAIN_MS.length ? LOOK_AGAIN_MS[tries] : 0; /* plant:again-bound */", "true ? LOOK_AGAIN_MS[Math.min(tries, LOOK_AGAIN_MS.length - 1)] : 0; /* plant:again-bound */"), "tried again for ever, every hour"],
    ["seal after grant", "G1", swap("  const sPub = pubOf(keys.s);\n", "  io.keep(keys);\n  const sPub = pubOf(keys.s);\n"), "the row's keys sealed before the service has granted their store"],
    ["made", "C1", lift("made"), "the first computer makes the row but not the store at the relay"],
    ["a copy to the service", "C2", swap("{ replace: made && !lead });", "{ replace: made && !lead, s: keys.s });"), "S rides beside the grant's request"],
    ["sealed-is-a-row", "K1", swap("sealed: !ended && !mine && (!!rt || a.j.sealed === true || a.j.rev > 0) }; /* plant:sealed-is-a-row */", "sealed: false }; /* plant:sealed-is-a-row */"), "keys kept back with no row named read as no row, so a store is asked for"],
    ["store-first-made", "C1m", lift("store-first-made"), "a store about to be made by another computer taken for one the relay dropped, and replaced"],
    ["own-copy-same-row", "K1", swap("const held = !!local && local.rt === row.rt,", "const held = !!local,"), "this computer's copy of another store taken for the row's"],
    ["local-kind", "K2", lift("local-kind"), "the person's own keys made the organisation's row"],
    ["row-from-own", "K2", swap("const mine = local || Object", "const mine = Object"), "keys from before left aside, so a new store is made"],
    ["lead-never-replaced", "K3", lift("lead-never-replaced"), "a leader's store the relay holds no more is replaced by a new one"],
    ["lead-ends-none", "K3", swap("{ replace: made && !lead });", "{ replace: made });"), "a leader's grant ends the store the row names"],
    ["replace-asks", "K4", swap("return { why: \"browser\" }; /* plant:replace-asks */", "return { why: \"unreached\" }; /* plant:replace-asks */"), "a replace refused for its sign-in read as the service not answering, and tried again by itself"],
    ["keys before the row", "E8", swap("    if (made && !gone) io.keep(mine);\n", ""), "new keys asked for before they are sealed here, so an answer lost loses them"],
    ["say-once", "C3", lift("say-once"), "a reason is said at every look"],
    ["made-named", "M1", lift("made-named"), "the store this computer made is forgotten at the next look"],
    ["policy-managed", "C6", lift("policy-managed"), "a managed computer with the policy unset syncs"],
    ["pause-days", "C10", lift("pause-days"), "the paused line shows at the first lapse"],
    ["ended-off", "E1", lift("ended-off"), "the ended row is read as no row, so the computer does not turn off"],
    ["leave-self", "RL9", swap("d = await io.relay.leave(io.keys); /* plant:leave-self */", "d = { ok: true }; /* plant:leave-self */"), "the relay is never asked, so the computer stays listed"],
    ["store-removed", "RLa", lift("store-removed"), "a computer taken off asks the relay again at its next look"],
    ["store-removed", "RL2", lift("store-removed"), "a computer the cap dropped asks the relay again at its next look"],
    ["enrol-on", "RLa", lift("enrol-on"), "the person's own on is not carried, so a computer taken off never comes back"],
    ["roster-signed", "RLb", lift("roster-signed"), "an entry the relay made up, or one S never signed, joins the roster"],
    ["keep-granted", "G1", lift("keep-granted"), "the row's keys are never sealed here once granted"],
    ["store-remake-ended", "G2", lift("store-remake-ended"), "a store refused ended by the service is never remade"],
    ["say-removed", "RLe", lift("say-removed"), "a removal is never said"],
    ["row-removed", "RLe", lift("row-removed"), "a removal shows as a refusal tried again, the switch on"],
    ["held-on", "RLf", lift("held-on"), "a policy holding sync on never stands for the person's On, so the computer stays off for good"],
    ["roster-behind", "RLg", lift("roster-behind"), "a list behind the last taken is taken"],
    ["roster-mine", "RLh", lift("roster-mine"), "a list not naming this computer is taken as on"],
    ["refused taken as on", "RLa", swap("  if (!e || !e.ok) {", "  if (false) {"), "a refused enrolment counted as on, so the reason a computer was taken off is never said"],
  ];
  for (const [name, id, change, what] of PLANTS) {
    const line = "p " + id + " " + name + " in a copy of shell/sync/store.cjs turns " + id + " red (" + what + "), and the product file is never written";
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
