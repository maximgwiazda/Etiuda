/* A PERSON'S STORE AT THE RELAY: the store grant, the store certificate and the service's notice. node tests/relay-store.mjs
 * Over relay/worker.mjs on relay/test/stand-ins.cjs, as relay-unit runs it. C11: a key enrolled with the store's lead key S, holding
 * no current store certificate for the person's code, opens no session and reads no blob. Each guard lifted in a copy turns its named
 * leg red, and no product file is written. Node builtins only, no window. */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import { createRequire } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const require = createRequire(import.meta.url);
const WORK = fs.mkdtempSync(path.join(os.tmpdir(), "relay-store-plants-"));
/* The floor: every leg below runs, or the file says it did not complete. */
const EXPECTED = 88;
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
const SPKI = Buffer.from("302a300506032b6570032100", "hex");
const hex = n => crypto.randomBytes(n).toString("hex");
const sha = s => crypto.createHash("sha256").update(s).digest("hex");
/* The person's mark the service signs where it once named their code (its keyed hash of the code), and another person's; and a code, which no store document may carry. */
const MARK = sha("store-mark\nA"), OTHER = sha("store-mark\nB"), CODE = "ABCDEFGHJKMNPQRS";
const b64url = s => Buffer.from(s, "utf8").toString("base64url");
function keyPair(branch) {
  const p = crypto.generateKeyPairSync("ed25519");
  const pub = p.publicKey.export({ type: "spki", format: "der" }).subarray(SPKI.length).toString("hex");
  return { keyId: branch ? "k-" + sha(Buffer.from(pub, "hex")).slice(0, 16) : pub, pub, privateKey: p.privateKey };
}
const signHex = (key, bytes) => crypto.sign(null, bytes, key.privateKey).toString("hex");

let B = null, C = null, S = null, K = null, W = null, TEAM_COPY = null;

async function call(R, method, p, o) {
  const opts = o || {};
  const headers = {};
  if (opts.token) headers.authorization = "Bearer " + opts.token;
  if (opts.meta) headers["etiuda-blob"] = b64url(JSON.stringify(opts.meta));
  const init = { method, headers };
  const body = opts.json !== undefined ? JSON.stringify(opts.json) : opts.body;
  if (body !== undefined && method !== "GET") { init.body = body; init.duplex = "half"; }
  const res = await W.fetch(new Request("https://relay.test" + p, init), R.env);
  const bytes = Buffer.from(await res.arrayBuffer());
  let json = null;
  try { json = JSON.parse(bytes.toString("utf8")); } catch { json = null; }
  return { status: res.status, json };
}
const said = r => (r && r.json && r.json.error) || (r && r.status);
const refused = (r, reason) => !!r && r.status === 403 && !!r.json && r.json.error === reason && r.json.said === B.REASONS[reason];
const opened = r => !!r && r.status === 200 && !!r.json && /^[0-9a-f]{64}$/.test(String(r.json.session));
const brief = o => JSON.stringify(o);
const safe = async fn => { try { return await fn(); } catch (e) { return { ok: false, detail: "threw " + (e && e.message ? e.message : e) }; } };

/* The service's delegation: it may sign licences (so certificates) and relay grants (so grants and notices), as the licence service's does. */
const viaAt = (at, may, key) => K.delegationFor(at, { fields: Object.assign({ may: may || ["licence", "relay-grant"] }, key ? { key: { id: key.id, pub: key.pub } } : {}) });
function storeGrant(leadPub, mark, at, o) {
  const opts = o || {};
  const signer = opts.signer || K.DELEGATE;
  const g = Object.assign({ kind: "etiuda-store-grant", format: 1, lead: leadPub, mark, issued: at, until: at + 30 * DAY, paid: true,
    via: opts.via || viaAt(at, null, opts.signer) }, opts.fields || {});
  for (const k of opts.omit || []) delete g[k];
  g.sig = { alg: "ed25519", keyId: signer.id, value: "" };
  g.sig.value = signHex(opts.forger || signer, opts.bytes ? opts.bytes(g) : C.grantBytes(g));
  return g;
}
function storeCert(deskPub, mark, issued, span, o) {
  const opts = o || {};
  const signer = opts.signer || K.DELEGATE;
  const c = Object.assign({ kind: "etiuda-store-certificate", format: 1, desk: deskPub, mark, issued, until: issued + span,
    via: opts.via || viaAt(issued, ["licence"], opts.signer) }, opts.fields || {});
  c.sig = { alg: "Ed25519", keyId: signer.id, value: "" };
  c.sig.value = signHex(opts.forger || signer, C.storeCertBytes(c));
  return c;
}
function noticeOf(rt, mark, issued, o) {
  const opts = o || {};
  const signer = opts.signer || K.DELEGATE;
  const n = Object.assign({ kind: "etiuda-service-notice", format: 1, what: "store-end", rt, mark, issued,
    via: opts.via || viaAt(issued, null, opts.signer) }, opts.fields || {});
  n.sig = { alg: "ed25519", keyId: signer.id, value: "" };
  n.sig.value = signHex(opts.forger || signer, C.noticeBytes(n));
  return n;
}
function serviceKey() {
  const k = keyPair(false);
  return { id: "svc-" + k.pub.slice(0, 12), pub: k.pub, privateKey: k.privateKey };
}
function revokedText(keys) {
  const doc = { kind: "etiuda-revocations", format: 1, serial: 1, keys: keys.slice().sort(), sig: { alg: "ed25519", keyId: K.ROOT.id, value: "" } };
  doc.sig.value = crypto.sign(null, C.revocationBytes(doc), K.ROOT.privateKey).toString("hex");
  return JSON.stringify(doc);
}

const envOf = () => S.relayEnv(Object.assign({ roots: K.ROOTS }, TEAM_COPY ? { team: TEAM_COPY } : {}));
const createAs = (R, rt, lead, grant) => call(R, "POST", "/relay/v1/teams", { json: K.createBody(rt, lead, R.clock.now, b => signHex(lead, b), { grant }) });
/* The list signed by the lead; on a store also by one of the person's computers (desk a unless `o.by`) with its store certificate
   (a current one for the person unless `o.seat`; `o.bare` sends neither, `o.signer` signs in `o.by`'s place). */
function devicesOf(w, keys, o) {
  const opts = o || {}, rev = w.rev + 1, t = w.R.clock.now;
  const json = { keys, rev, t, sig: signHex(w.lead, C.devicesBytes(w.rt, rev, t, keys)) };
  if (w.mark && !opts.bare) {
    const by = opts.by || w.desks.a;
    json.seat = opts.seat !== undefined ? opts.seat : storeCert(by.pub, w.mark, t, DAY);
    json.by = { pub: by.pub, sig: signHex(opts.signer || by, C.storeDevicesBytes(w.rt, rev, t, keys)) };
  }
  return call(w.R, "POST", "/relay/v1/t/" + w.rt + "/devices", { json })
    .then(r => { if (r.status === 200) w.rev = rev; return r; });
}
const listOf = (w, names) => names.map(n => ({ id: w.desks[n].keyId, pub: w.desks[n].pub, desk: w.desks[n].place }));
/* A computer enrols itself (the enrol route): S and its own key sign the same bytes, and it carries its store certificate. `o.on` the
   person's own act of turning sync on; `o.lead`, `o.signer` and `o.seat` stand in for S, the computer's signature and its certificate. */
function enrolOf(w, name, o) {
  const opts = o || {}, d = w.desks[name], t = opts.t !== undefined ? opts.t : w.R.clock.now;
  const key = { id: d.keyId, pub: d.pub, desk: d.place }, on = opts.on === true;
  const bytes = C.enrolBytes(w.rt, t, key, on);
  const json = Object.assign({ key, t, sig: signHex(opts.lead || w.lead, bytes), mine: signHex(opts.signer || d, bytes),
    seat: opts.seat !== undefined ? opts.seat : storeCert(d.pub, w.mark, w.R.clock.now, DAY) }, on ? { on: true } : {});
  return call(w.R, "POST", "/relay/v1/t/" + w.rt + "/enrol", { json });
}
/* A computer leaves by itself (the leave route), signed by its own key (`o.signer` in its place); `o.rev` the list revision it decided on,
   signed and sent, `o.sentRev` another sent in its place. */
function leaveOf(w, name, o) {
  const opts = o || {}, d = w.desks[name], t = opts.t !== undefined ? opts.t : w.R.clock.now;
  return call(w.R, "POST", "/relay/v1/t/" + w.rt + "/leave", { json: Object.assign({ key: d.keyId, pub: d.pub, t, sig: signHex(opts.signer || d, C.leaveBytes(w.rt, t, d.keyId, opts.rev)) },
    opts.rev === undefined && opts.sentRev === undefined ? {} : { rev: opts.sentRev !== undefined ? opts.sentRev : opts.rev }) });
}
/* A computer says the relay holds its whole place (the whole route), signed by its own key (`o.signer` in its place). */
function wholeOf(w, name, o) {
  const opts = o || {}, d = w.desks[name], t = opts.t !== undefined ? opts.t : w.R.clock.now;
  const bytes = opts.bytes || Buffer.from("etiuda-relay-store-whole\n" + w.rt + "\n" + t + "\n" + d.keyId, "utf8");
  return call(w.R, "POST", "/relay/v1/t/" + w.rt + "/whole", { json: { key: d.keyId, pub: d.pub, t, sig: signHex(opts.signer || d, bytes) } });
}
const newDesk = (w, name) => { w.desks[name] = Object.assign(keyPair(true), { place: "k-" + hex(8) }); return w.desks[name]; };
const enrolledIds = w => w.R.stores.get(w.rt).list("dev:").map(([k]) => k.slice(4));
/* A person's store: S its lead, made by a store grant for `code`, with desks a and b each enrolled by its own list (an older desk's way,
   which enrols the poster) and each holding a store certificate. */
async function storeTeam(o) {
  const opts = o || {};
  const R = envOf();
  R.clock.now = opts.at || T0;
  const w = { R, rt: hex(16), lead: keyPair(false), rev: 0, desks: {}, mark: opts.mark || MARK, teamKey: crypto.randomBytes(32) };
  w.made = await createAs(R, w.rt, w.lead, storeGrant(w.lead.pub, w.mark, R.clock.now, { fields: opts.grant }));
  for (const n of ["a", "b"]) w.desks[n] = Object.assign(keyPair(true), { place: "k-" + hex(8) });
  w.enrolled = await devicesOf(w, listOf(w, ["a", "b"]));
  const second = await devicesOf(w, listOf(w, ["a", "b"]), { by: w.desks.b });
  if (w.made.status !== 200 || w.enrolled.status !== 200 || second.status !== 200) throw new Error("the store was not made: " + said(w.made) + " " + said(w.enrolled) + " " + said(second));
  for (const n of ["a", "b"]) w.desks[n].cert = storeCert(w.desks[n].pub, w.mark, R.clock.now, DAY);
  return w;
}
/* An ordinary team of a lead, made by a relay grant, with desk a enrolled. */
async function ordinaryTeam() {
  const R = envOf();
  R.clock.now = T0;
  const w = { R, rt: hex(16), lead: keyPair(false), rev: 0, desks: { a: Object.assign(keyPair(true), { place: "k-" + hex(8) }) } };
  w.made = await createAs(R, w.rt, w.lead, K.delegatedGrantFor(w.lead.pub, R.clock.now, { via: viaAt(R.clock.now) }));
  w.enrolled = await devicesOf(w, listOf(w, ["a"]));
  if (w.made.status !== 200 || w.enrolled.status !== 200) throw new Error("the team was not made: " + said(w.made) + " " + said(w.enrolled));
  return w;
}
async function hello(w, key, seat, extra) {
  const ch = await call(w.R, "POST", "/relay/v1/t/" + w.rt + "/hello", { json: {} });
  const n = ch.json && ch.json.challenge;
  const body = Object.assign({ challenge: n, key: key.keyId, pub: key.pub, sig: signHex(key, C.helloBytes(w.rt, n, key.keyId)) }, extra || {});
  if (seat !== undefined) body.seat = seat;
  return call(w.R, "POST", "/relay/v1/t/" + w.rt + "/session", { json: body });
}
async function upload(w, name, token) {
  const d = w.desks[name];
  const blob = B.seal({ relayTeamId: w.rt, epoch: 1, teamKey: w.teamKey, writer: { keyId: d.keyId, privateKey: d.privateKey }, path: "settings.json",
    body: "sealed settings", counter: 1, place: "desk:" + d.place, kind: "file" });
  const meta = { v: 1, id: blob.id, supersedes: blob.supersedes, epoch: blob.epoch, writer: blob.writerKeyId, counter: blob.counter, del: blob.deletion,
    sig: blob.signature, nonce: blob.nonce, place: blob.place };
  const r = await call(w.R, "PUT", "/relay/v1/t/" + w.rt + "/b/" + blob.id, { token, meta, body: blob.ciphertext });
  return { r, id: blob.id };
}
const objectsOf = w => [...w.R.bucket.objects.keys()].filter(k => k.startsWith(w.rt + "/"));
const rowsOf = w => (w.R.stores.get(w.rt) ? w.R.stores.get(w.rt).dump() : []);
const postNotice = (w, n, rt) => call(w.R, "POST", "/relay/v1/t/" + (rt || w.rt) + "/notice", { json: { notice: n } });

async function main() {
  try {
    B = require(path.join(ROOT, "shell", "relay", "blob.cjs"));
    C = require(path.join(ROOT, "relay", "core.cjs"));
    S = require(path.join(ROOT, "relay", "test", "stand-ins.cjs"));
    K = require(path.join(ROOT, "relay", "test", "grant-kit.cjs"));
    const WORKER = await import(pathToFileURL(path.join(ROOT, "relay", "worker.mjs")).href);
    W = WORKER.routeWith(K.ROOTS, env => env.NOW());
  } catch (e) { check(false, "0a the relay's modules load - " + e.message); return; }
  check(C.STORE_CERT_SPAN_MS === DAY && C.STORE_GRANT_KIND === "etiuda-store-grant" && C.NOTICE_KIND === "etiuda-service-notice",
    "0b a store certificate runs at most one day, and the store grant and the notice are kinds of their own");

  /* ---- the scenes. Each answers { ok, detail }. ---- */

  /* A store made by a store grant: desk a, with a current store certificate for the person's code, opens a session, uploads, lists and reads. */
  async function opensScene() {
    const w = await storeTeam();
    const s = await hello(w, w.desks.a, w.desks.a.cert);
    const up = opened(s) ? await upload(w, "a", s.json.session) : { r: { status: 0 } };
    const list = opened(s) ? await call(w.R, "GET", "/relay/v1/t/" + w.rt + "/since/0", { token: s.json.session }) : { status: 0 };
    const got = up.r.status === 200 ? await call(w.R, "GET", "/relay/v1/t/" + w.rt + "/b/" + up.id, { token: s.json.session }) : { status: 0 };
    const ok = opened(s) && up.r.status === 200 && list.status === 200 && got.status === 200;
    return { ok, detail: brief({ session: said(s), upload: up.r.status, since: list.status, blob: got.status }) };
  }
  /* C11: a key X named on a list signed with S (as anyone reading the folder's file could sign one) is not enrolled by it. Enrolled by its
     own certificate, it opens no session with no certificate, with a current one for another person's code, or with desk a's; and with
     no session it reads no blob. Desk a still opens. */
  async function enrolledByFileScene() {
    const w = await storeTeam();
    const sa = await hello(w, w.desks.a, w.desks.a.cert);
    const up = opened(sa) ? await upload(w, "a", sa.json.session) : { id: hex(16), r: { status: 0 } };
    w.desks.x = Object.assign(keyPair(true), { place: "k-" + hex(8) });
    const listed = await devicesOf(w, listOf(w, ["a", "b", "x"]));
    const byList = enrolledIds(w).indexOf(w.desks.x.keyId) > -1;
    const enrol = await enrolOf(w, "x");
    const x = w.desks.x, now = w.R.clock.now;
    const none = await hello(w, x);
    const otherCode = await hello(w, x, storeCert(x.pub, OTHER, now, DAY));
    const aCert = await hello(w, x, w.desks.a.cert);
    const blob = await call(w.R, "GET", "/relay/v1/t/" + w.rt + "/b/" + up.id, {});
    const list = await call(w.R, "GET", "/relay/v1/t/" + w.rt + "/since/0", {});
    const again = await hello(w, w.desks.a, w.desks.a.cert);
    const ok = up.r.status === 200 && listed.status === 200 && !byList && enrol.status === 200 && refused(none, "seat-lapsed") && refused(otherCode, "seat-lapsed") && refused(aCert, "seat-lapsed")
      && blob.status !== 200 && list.status !== 200 && opened(again);
    return { ok, detail: brief({ listed: listed.status, enrolledByList: byList, enrolled: enrol.status, noCertificate: said(none), otherPerson: said(otherCode), anotherDesks: said(aCert),
      blobWithoutSession: blob.status, listWithoutSession: list.status, deskA: said(again) }) };
  }
  /* The store's lead key S opens no session, with or without a certificate for its own key. */
  async function leadScene() {
    const w = await storeTeam();
    const bare = await hello(w, w.lead);
    const withCert = await hello(w, w.lead, storeCert(w.lead.pub, w.mark, w.R.clock.now, DAY));
    return { ok: refused(bare, "not-enrolled") && refused(withCert, "not-enrolled"), detail: brief({ bare: said(bare), withCertificate: said(withCert) }) };
  }
  /* A store certificate that is not current, of another kind, spanning more than a day, carrying the person's code, forged, under a
     delegation that may not sign licences, or signed by a revoked service key, is each refused seat-lapsed; a fresh one opens. */
  async function certScene() {
    const w = await storeTeam(), a = w.desks.a, now = w.R.clock.now;
    const tries = {};
    tries.kind = await hello(w, a, storeCert(a.pub, w.mark, now, DAY, { fields: { kind: "etiuda-seat-certificate" } }));
    tries.span = await hello(w, a, storeCert(a.pub, w.mark, now, DAY + MIN));
    tries.code = await hello(w, a, storeCert(a.pub, w.mark, now, DAY, { fields: { code: CODE } }));
    const stranger = keyPair(false);
    tries.forged = await hello(w, a, storeCert(a.pub, w.mark, now, DAY, { forger: stranger }));
    tries.mayNot = await hello(w, a, storeCert(a.pub, w.mark, now, DAY, { via: viaAt(now, ["relay-grant"]) }));
    const svc = serviceKey();
    w.R.env.REVOKED = revokedText([svc.pub]);
    tries.revoked = await hello(w, a, storeCert(a.pub, w.mark, now, DAY, { signer: svc }));
    delete w.R.env.REVOKED;
    const old = a.cert;
    w.R.clock.now = old.until;
    tries.lapsed = await hello(w, a, old);
    const fresh = await hello(w, a, storeCert(a.pub, w.mark, w.R.clock.now, DAY));
    const ok = Object.values(tries).every(r => refused(r, "seat-lapsed")) && opened(fresh);
    const out = {};
    for (const [k, r] of Object.entries(tries)) out[k] = said(r);
    out.fresh = said(fresh);
    return { ok, detail: brief(out) };
  }
  /* A store takes no invitation and opens no door: both routes, signed by S, are refused not-enrolled. */
  async function noDoorScene() {
    const w = await storeTeam(), t = w.R.clock.now;
    const inv = await call(w.R, "POST", "/relay/v1/t/" + w.rt + "/invites", { json: { add: [], drop: [], t, sig: signHex(w.lead, C.invitesBytes(w.rt, t, [], [])) } });
    const refs = [hex(16)];
    const door = await call(w.R, "POST", "/relay/v1/t/" + w.rt + "/door", { json: { refs, t, sig: signHex(w.lead, C.doorBytes(w.rt, t, refs)) } });
    return { ok: refused(inv, "not-enrolled") && refused(door, "not-enrolled"), detail: brief({ invites: said(inv), door: said(door) }) };
  }
  /* A store's computer list signed by S alone (as anyone holding the folder's file could) is refused; so is one whose computer holds
     no current store certificate for the person, holds another person's, a lapsed one, or did not sign it; the person's own takes. */
  async function listScene() {
    const w = await storeTeam(), now = w.R.clock.now, x = keyPair(true);
    x.place = "k-" + hex(8);
    w.desks.x = x;
    const keys = listOf(w, ["a", "b", "x"]), tries = {};
    tries.bare = await devicesOf(w, keys, { bare: true });
    tries.noCert = await devicesOf(w, keys, { seat: null });
    tries.otherPerson = await devicesOf(w, keys, { seat: storeCert(w.desks.a.pub, OTHER, now, DAY) });
    tries.notSigned = await devicesOf(w, keys, { signer: x });
    tries.lapsed = await devicesOf(w, keys, { seat: storeCert(w.desks.a.pub, w.mark, now - DAY, DAY) });
    const good = await devicesOf(w, keys);
    const ok = Object.values(tries).every(r => refused(r, "seat-lapsed")) && good.status === 200;
    const out = {};
    for (const [k, r] of Object.entries(tries)) out[k] = said(r);
    out.good = good.status;
    return { ok, detail: brief(out) };
  }
  /* the review of the relay, finding 2: a computer another took off the store signs no list while its certificate's day runs, so it
     neither enrols itself again nor takes the rest off; one that left by itself enrols itself again, as turning sync back on does. */
  /* An older desk's whole list takes only its poster's entry: a's list leaving b out takes b off nothing. b, taken off by another
     computer under an older relay (its gone row naming a), signs no list: neither putting itself back nor taking a off. One that left by
     itself puts itself back. */
  async function removedSignerScene() {
    const w = await storeTeam(), a = w.desks.a, b = w.desks.b, rows = () => w.R.stores.get(w.rt);
    const off = await devicesOf(w, listOf(w, ["a"]));
    const stays = !!rows().get("dev:" + b.keyId) && !rows().get("gone:" + b.keyId);
    rows().put("gone:" + b.keyId, { pub: b.pub, desk: b.place, at: w.R.clock.now, ord: 1, by: a.pub });
    rows().del("dev:" + b.keyId);
    w.R.clock.now += MIN;
    const evict = await devicesOf(w, listOf(w, ["b"]), { by: b });
    const rejoin = await devicesOf(w, listOf(w, ["a", "b"]), { by: b });
    const held = !!rows().get("gone:" + b.keyId) && !!rows().get("dev:" + a.keyId) && !rows().get("dev:" + b.keyId);
    const plainEnrol = await enrolOf(w, "b");
    w.R.clock.now += 1000;
    const onEnrol = await enrolOf(w, "b", { on: true });
    const v = await storeTeam(), vb = v.desks.b;
    v.R.clock.now += 1000;
    const left = await devicesOf(v, listOf(v, ["a"]), { by: vb });
    const gone = !v.R.stores.get(v.rt).get("dev:" + vb.keyId);
    v.R.clock.now += MIN;
    const back = await devicesOf(v, listOf(v, ["a", "b"]), { by: vb });
    const ok = off.status === 200 && stays && refused(evict, "seat-lapsed") && refused(rejoin, "seat-lapsed") && held && refused(plainEnrol, "taken-off") && onEnrol.status === 200 && left.status === 200 && gone && back.status === 200
      && !!v.R.stores.get(v.rt).get("dev:" + vb.keyId);
    return { ok, detail: brief({ listWithoutB: said(off), bStays: stays, evicts: said(evict), putsItselfBack: said(rejoin), held, enrolsItself: said(plainEnrol), turnedOn: said(onEnrol), leftItself: said(left), wentOff: gone, cameBack: said(back) }) };
  }
  /* The enrol route: a computer enrols itself, signed by S (the folder's) and by its own key under its store certificate, and is
     answered with the store's list, each entry carrying S's signature over its own enrolment, which verifies. Refused: S's signature
     missing or another's, the computer's own signature missing or another key's, no certificate, another person's, another computer's
     certificate, and a stale time. Nothing refused enrols anyone. */
  async function enrolScene() {
    const w = await storeTeam(), x = newDesk(w, "x"), now = w.R.clock.now, tries = {};
    tries.noS = await enrolOf(w, "x", { lead: keyPair(false) });
    tries.notMine = await enrolOf(w, "x", { signer: w.desks.a });
    tries.noCert = await enrolOf(w, "x", { seat: null });
    tries.otherPerson = await enrolOf(w, "x", { seat: storeCert(x.pub, OTHER, now, DAY) });
    tries.othersCert = await enrolOf(w, "x", { seat: w.desks.a.cert });
    tries.stale = await enrolOf(w, "x", { t: now - 10 * MIN });
    const before = enrolledIds(w).indexOf(x.keyId) < 0;
    const good = await enrolOf(w, "x");
    const keys = good.json && Array.isArray(good.json.keys) ? good.json.keys : [];
    const entry = keys.find(k => k.id === x.keyId);
    const sPub = w.lead.pub, verifies = !!entry && crypto.verify(null, C.enrolBytes(w.rt, entry.t, { id: entry.id, pub: entry.pub, desk: entry.desk }, entry.on === true),
      crypto.createPublicKey({ key: Buffer.concat([SPKI, Buffer.from(sPub, "hex")]), format: "der", type: "spki" }), Buffer.from(String(entry.sig), "hex"));
    const s = await hello(w, x, storeCert(x.pub, w.mark, w.R.clock.now, DAY));
    const refusedAll = refused(tries.noS, "bad-signature") && refused(tries.notMine, "bad-signature") && refused(tries.noCert, "seat-lapsed")
      && refused(tries.otherPerson, "seat-lapsed") && refused(tries.othersCert, "seat-lapsed") && !!tries.stale.json && tries.stale.json.error === "nonce-stale";
    const ok = refusedAll && before && good.status === 200 && keys.length === 3 && verifies && Number.isSafeInteger(good.json.rev) && opened(s);
    const out = {};
    for (const [k, r] of Object.entries(tries)) out[k] = said(r);
    return { ok, detail: brief(Object.assign(out, { notBefore: before, good: said(good), listed: keys.length, sVerifies: verifies, rev: good.json && good.json.rev, session: said(s) })) };
  }
  /* B2, the cap: a and b live and oldest, 62 computers enrolled after them and never seen again, then z: one never seen goes, the oldest
     of them by enrolment (a tie on the day goes to the older enrolment), a and b stay; a computer with no seen row counts as seen on the
     first day the relay wrote one, so it goes first. A computer dropped at the cap is told so (capped, its own word, apart from taken-off),
     refused at its hello as removed, and refused at its enrol until the person turns sync on there (on), when it comes back and the next
     least recently seen goes; that one is told capped in turn, so two computers past 64 never drop each other at every look. */
  async function capScene() {
    const w = await storeTeam(), a = w.desks.a, b = w.desks.b, rows = () => w.R.stores.get(w.rt);
    w.R.clock.now = T0 + DAY;
    const dead = [];
    for (let i = 0; i < 62; i++) { newDesk(w, "d" + i); dead.push("d" + i); const r = await enrolOf(w, "d" + i); if (r.status !== 200) throw new Error("d" + i + " " + said(r)); w.R.clock.now += 1000; }
    const full = enrolledIds(w).length;
    rows().del("day:" + w.desks.d40.keyId);
    for (let d = 2; d <= 3; d++) {
      w.R.clock.now = T0 + d * DAY;
      for (const n of ["a", "b"]) { w.desks[n].cert = storeCert(w.desks[n].pub, w.mark, w.R.clock.now, DAY); await hello(w, w.desks[n], w.desks[n].cert); }
    }
    newDesk(w, "z");
    const z = await enrolOf(w, "z");
    const firstGone = dead.filter(n => !rows().get("dev:" + w.desks[n].keyId));
    newDesk(w, "y");
    const y = await enrolOf(w, "y");
    const secondGone = dead.filter(n => !rows().get("dev:" + w.desks[n].keyId));
    const capRow = rows().get("gone:" + w.desks.d40.keyId) || {};
    const d40hello = await hello(w, w.desks.d40, storeCert(w.desks.d40.pub, w.mark, w.R.clock.now, DAY));
    const d40enrol = await enrolOf(w, "d40");
    w.R.clock.now += 1000;
    const d40on = await enrolOf(w, "d40", { on: true });
    const thirdGone = dead.filter(n => !rows().get("dev:" + w.desks[n].keyId) && n !== "d40");
    const next = thirdGone.filter(n => n !== "d0")[0] || "";
    w.R.clock.now += 1000;
    const nextEnrol = next ? await enrolOf(w, next) : { status: 0 };
    const live = ["a", "b", "z", "y", "d40"].every(n => !!rows().get("dev:" + w.desks[n].keyId));
    const sa = await hello(w, a, a.cert), sb = await hello(w, b, b.cert);
    const ok = full === 64 && z.status === 200 && firstGone.join() === "d40" && y.status === 200 && secondGone.join() === "d0,d40" && capRow.cap === true && capRow.by === undefined
      && refused(d40hello, "removed") && refused(d40enrol, "capped") && d40on.status === 200 && thirdGone.join() === "d0,d1" && next === "d1" && refused(nextEnrol, "capped")
      && live && enrolledIds(w).length === 64 && opened(sa) && opened(sb);
    return { ok, detail: brief({ full, z: said(z), firstGone, y: said(y), secondGone, capMarked: capRow.cap === true, byNone: capRow.by === undefined, d40hello: said(d40hello),
      d40enrol: said(d40enrol), d40on: said(d40on), thirdGone, nextEnrol: said(nextEnrol), live, listed: enrolledIds(w).length, a: said(sa), b: said(sb) }) };
  }
  /* The seen row: a computer's day (the UTC date) kept under day:, never under seen: (an invitation's replay), written at its hello only
     when the day changes: two hellos on one day write it once, a hello the next day writes it again. */
  async function seenScene() {
    const w = await storeTeam(), a = w.desks.a, st = w.R.stores.get(w.rt);
    const put = st.put, writes = [];
    st.put = (k, v) => { if (/^(day|seen):/.test(k)) writes.push(k.split(":")[0] + "=" + JSON.stringify(v)); return put.call(st, k, v); };
    try {
      w.R.clock.now = T0 + DAY;
      a.cert = storeCert(a.pub, w.mark, w.R.clock.now, DAY);
      const s1 = await hello(w, a, a.cert);
      w.R.clock.now += HOUR;
      const s2 = await hello(w, a, a.cert);
      const sameDay = writes.length;
      w.R.clock.now = T0 + 2 * DAY;
      a.cert = storeCert(a.pub, w.mark, w.R.clock.now, DAY);
      const s3 = await hello(w, a, a.cert);
      const day = st.get("day:" + a.keyId);
      const ok = opened(s1) && opened(s2) && opened(s3) && sameDay === 1 && writes.length === 2 && writes.every(x => x.startsWith("day=")) && day === new Date(T0 + 2 * DAY).toISOString().slice(0, 10);
      return { ok, detail: brief({ s1: said(s1), s2: said(s2), s3: said(s3), sameDay, writes, day }) };
    } finally { st.put = put; }
  }
  /* The leave route: a computer leaves by itself, signed by its own key; a leave signed by another key is refused and takes nobody off; a
     leave older than the computer's enrolment changes nothing; one not enrolled is answered done. Left, it is refused at its hello as
     removed, and enrols itself again with no act of the person's (it left by its own word). */
  async function leaveScene() {
    const w = await storeTeam(), a = w.desks.a, b = w.desks.b, rows = () => w.R.stores.get(w.rt);
    w.R.clock.now += MIN;
    const forged = await leaveOf(w, "b", { signer: a });
    const forgedHeld = !!rows().get("dev:" + b.keyId);
    const left = await leaveOf(w, "b");
    const gone = rows().get("gone:" + b.keyId) || {}, offNow = !rows().get("dev:" + b.keyId);
    const s = await hello(w, b, storeCert(b.pub, w.mark, w.R.clock.now, DAY));
    const twice = await leaveOf(w, "b");
    const before = await enrolOf(w, "b", { t: w.R.clock.now - 1000 });
    w.R.clock.now += MIN;
    const back = await enrolOf(w, "b");
    const stale = await leaveOf(w, "b", { t: w.R.clock.now - 30 * 1000 });
    const staleHeld = !!rows().get("dev:" + b.keyId);
    const ok = refused(forged, "bad-signature") && forgedHeld && left.status === 200 && offNow && gone.by === b.pub && refused(s, "removed") && twice.status === 200 && !!before.json && before.json.error === "nonce-stale"
      && back.status === 200 && !!stale.json && stale.json.error === "nonce-stale" && staleHeld && !!rows().get("dev:" + a.keyId);
    return { ok, detail: brief({ forged: said(forged), forgedHeld, left: said(left), goneBySelf: gone.by === b.pub, hello: said(s), twice: said(twice), enrolBeforeLeave: said(before), back: said(back), stale: said(stale), staleHeld }) };
  }
  /* A leave that names the list revision it was decided on is taken only while that list stands. Two computers decide on one revision: the
     first leaves, the second is refused list-moved with the present revision and stays listed with its files, and leaves once it has read
     the list again. The first, asked again, is answered done. A revision the signature does not cover, or one out of shape, is refused and
     takes nobody off; a leave naming none is taken as before. */
  async function leaveRevScene() {
    const w = await storeTeam(), a = w.desks.a, b = w.desks.b, st = () => w.R.stores.get(w.rt), on = d => !!st().get("dev:" + d.keyId);
    const sb = await hello(w, b, b.cert), up = await upload(w, "b", sb.json && sb.json.session);
    w.R.clock.now += MIN;
    for (const n of ["a", "b"]) await enrolOf(w, n);
    w.R.clock.now += MIN;
    const rev = (await enrolOf(w, "a")).json.rev, revB = (await enrolOf(w, "b")).json.rev;
    const shifted = await leaveOf(w, "a", { rev: rev - 1, sentRev: rev }), shaped = await leaveOf(w, "a", { rev: -1 }), unsigned = await leaveOf(w, "a", { sentRev: rev }), held = on(a);
    const first = await leaveOf(w, "a", { rev }), second = await leaveOf(w, "b", { rev: revB }), bStays = on(b) && objectsOf(w).length === 1;
    const twice = await leaveOf(w, "a", { rev });
    const reread = (await enrolOf(w, "b")).json, third = await leaveOf(w, "b", { rev: reread.rev });
    w.R.clock.now += MIN;
    const back = await enrolOf(w, "b"), bare = await leaveOf(w, "b");
    const moved = second.status === 409 && !!second.json && second.json.error === "list-moved" && second.json.rev === rev + 1 && second.json.said === B.REASONS["list-moved"] && /^The account's list of synced computers /.test(second.json.said);
    const ok = up.r.status === 200 && rev === revB && [shifted, shaped, unsigned].every(r => refused(r, "bad-signature")) && held && first.status === 200 && moved && bStays && twice.status === 200
      && reread.rev === rev + 1 && third.status === 200 && back.status === 200 && bare.status === 200 && !on(b);
    return { ok, detail: brief({ rev, shifted: said(shifted), shaped: said(shaped), unsigned: said(unsigned), held, first: said(first), second: said(second), told: second.json && second.json.rev, bStays,
      twice: said(twice), reread: reread.rev, third: said(third), bare: said(bare) }) };
  }
  /* A computer newly on the list, new to the store or put back after it was taken off, is marked back in the list every computer reads, until
     it says by its own key that the relay holds its whole place. The mark stands through its later enrolments, setting and clearing it each move the list, and a leave
     decided on the list before is refused. Another key's word, one over a leave's bytes, one signed before the return, and one from a
     computer not listed clear nothing; a repeat is done and moves nothing. One an older desk's own list puts there is marked too. */
  async function backScene() {
    const w = await storeTeam(), a = w.desks.a, b = w.desks.b, later = () => { w.R.clock.now += MIN; };
    const read = async () => { later(); const j = (await enrolOf(w, "a")).json; return { rev: j.rev, back: j.keys.filter(k => k.back === true).map(k => k.id).join() }; };
    later();
    await enrolOf(w, "b");
    newDesk(w, "n");
    await enrolOf(w, "n");
    const first = await read(), everyone = ["a", "b", "n"].map(n => w.desks[n].keyId).sort().join(), firstAll = first.back.split(",").sort().join() === everyone;
    for (const n of ["a", "b", "n"]) await wholeOf(w, n);
    const start = await read();
    await leaveOf(w, "b");
    const off = await read(), notListed = await wholeOf(w, "b");
    later();
    const early = w.R.clock.now;
    later();
    const answer = await enrolOf(w, "b"), own = (answer.json.keys.find(k => k.id === b.keyId) || {}).back;
    const marked = await read(), decided = marked.rev;
    later();
    await enrolOf(w, "b");
    const through = await read();
    const t = w.R.clock.now, forged = await wholeOf(w, "b", { signer: a }), asLeave = await wholeOf(w, "b", { t, bytes: C.leaveBytes(w.rt, t, b.keyId) }), before = await wholeOf(w, "b", { t: early });
    const still = await read();
    const whole = await wholeOf(w, "b"), clear = await read(), twice = await wholeOf(w, "b"), after = await read(), late = await leaveOf(w, "a", { rev: decided });
    await leaveOf(w, "b");
    later();
    await devicesOf(w, listOf(w, ["a", "b"]), { by: b });
    const older = await read();
    const ok = firstAll && start.back === "" && start.rev === first.rev + 3 && off.back === "" && refused(notListed, "removed") && own === true && marked.back === b.keyId && marked.rev === off.rev + 1 && through.back === b.keyId
      && refused(forged, "bad-signature") && refused(asLeave, "bad-signature") && said(before) === "nonce-stale" && still.back === b.keyId && still.rev === decided
      && whole.status === 200 && whole.json.rev === decided + 1 && clear.back === "" && clear.rev === decided + 1 && twice.status === 200 && after.rev === decided + 1 && said(late) === "list-moved" && older.back === b.keyId;
    return { ok, detail: brief({ firstAll, start: start.back, notListed: said(notListed), own, revs: [off.rev, marked.rev, still.rev, clear.rev, after.rev], through: through.back === b.keyId, forged: said(forged), asLeave: said(asLeave),
      before: said(before), whole: said(whole), cleared: clear.back === "", twice: said(twice), late: said(late), olderWayMarked: older.back === b.keyId }) };
  }
  /* An older desk's whole list adds nobody but its poster: a list naming x, posted by a, does not enrol x; and leaving itself out takes the
     poster off alone. Each is answered ok, so the older desk keeps its copy. */
  async function oldListScene() {
    const w = await storeTeam(), x = newDesk(w, "x"), rows = () => w.R.stores.get(w.rt);
    const withX = await devicesOf(w, listOf(w, ["a", "b", "x"]));
    const xIn = !!rows().get("dev:" + x.keyId);
    w.R.clock.now += MIN;
    const withoutA = await devicesOf(w, listOf(w, ["b"]));
    const revBefore = rows().get("listrev") || 0, unsigned = !rows().get("dev:" + w.desks.b.keyId).sig;
    w.R.clock.now += 1000;
    const bEnrol = await enrolOf(w, "b");
    const bEntry = (bEnrol.json && bEnrol.json.keys || []).find(k => k.id === w.desks.b.keyId) || {};
    const ok = withX.status === 200 && !xIn && withoutA.status === 200 && unsigned && bEnrol.status === 200 && /^[0-9a-f]{128}$/.test(String(bEntry.sig)) && bEnrol.json.rev > revBefore && !rows().get("dev:" + w.desks.a.keyId) && !!rows().get("dev:" + w.desks.b.keyId);
    return { ok, detail: brief({ withX: said(withX), xEnrolled: xIn, withoutA: said(withoutA), aOff: !rows().get("dev:" + w.desks.a.keyId), bOn: !!rows().get("dev:" + w.desks.b.keyId), bSignedAfterEnrol: !!bEntry.sig, revMoved: !!bEnrol.json && bEnrol.json.rev > revBefore }) };
  }
  /* The same finding: a list's `from` is covered by the computer's signature, so S alone, lifting a computer's signature onto a list that
     names the newest team file possible, is refused, and the person's next list is taken; a `from` the computer signed is taken. */
  async function listFromScene() {
    const w = await storeTeam(), a = w.desks.a, keys = listOf(w, ["a", "b"]);
    const rev = w.rev + 1, t = w.R.clock.now, top = { epoch: Number.MAX_SAFE_INTEGER, rev: Number.MAX_SAFE_INTEGER };
    const by = { pub: a.pub, sig: signHex(a, C.storeDevicesBytes(w.rt, rev, t, keys)) }, seat = storeCert(a.pub, w.mark, t, DAY);
    const lifted = await call(w.R, "POST", "/relay/v1/t/" + w.rt + "/devices",
      { json: { keys, rev, t, from: top, sig: signHex(w.lead, C.devicesBytes(w.rt, rev, t, keys, top)), seat, by } });
    w.rev = rev;
    const next = await devicesOf(w, keys);
    const rev2 = w.rev + 1, from = { epoch: 1, rev: 1 };
    const signed = await call(w.R, "POST", "/relay/v1/t/" + w.rt + "/devices", { json: { keys, rev: rev2, t, from,
      sig: signHex(w.lead, C.devicesBytes(w.rt, rev2, t, keys, from)), seat, by: { pub: a.pub, sig: signHex(a, C.storeDevicesBytes(w.rt, rev2, t, keys, from)) } } });
    const ok = refused(lifted, "seat-lapsed") && next.status === 200 && signed.status === 200;
    return { ok, detail: brief({ liftedOntoTop: said(lifted), nextList: said(next), signedFrom: said(signed) }) };
  }
  /* The second house on review 1: a store certificate has no run-out grace, so a store session ends at its certificate's
     end, not 30 minutes after the hello. */
  async function storeEndScene() {
    const w = await storeTeam(), a = w.desks.a, made = w.R.clock.now;
    a.cert = storeCert(a.pub, w.mark, made, HOUR);
    w.R.clock.now = made + HOUR - 10 * MIN;
    const s = await hello(w, a, a.cert);
    const token = s.json && s.json.session;
    const before = await call(w.R, "GET", "/relay/v1/t/" + w.rt + "/since/0", { token });
    w.R.clock.now = made + HOUR + MIN;
    const after = await call(w.R, "GET", "/relay/v1/t/" + w.rt + "/since/0", { token });
    const ok = opened(s) && s.json.until <= made + HOUR && before.status === 200 && after.status === 401 && !!after.json && after.json.error === "no-hello";
    return { ok, detail: brief({ session: said(s), untilPastCert: s.json ? s.json.until - (made + HOUR) : null, before: said(before), minuteAfterCert: said(after) }) };
  }
  /* A store stays a store and a team a team: a relay grant renews no store and moves no store's lead; a store grant renews no team; a
     repeat create of the store under a store grant for another person is refused, and for its own person taken. */
  async function stickyScene() {
    const w = await storeTeam(), now = w.R.clock.now;
    const relayRenew = await call(w.R, "POST", "/relay/v1/t/" + w.rt + "/grant", { json: { grant: K.delegatedGrantFor(w.lead.pub, now, { via: viaAt(now), fields: { until: now + 40 * DAY } }) } });
    const to = keyPair(false);
    const leadBody = { to: { keyId: to.keyId, pub: to.pub }, t: now, sig: signHex(w.lead, C.leadBytes(w.rt, to.keyId, to.pub, now)),
      grant: K.delegatedGrantFor(to.pub, now, { via: viaAt(now) }) };
    const relayLead = await call(w.R, "POST", "/relay/v1/t/" + w.rt + "/lead", { json: leadBody });
    const otherCreate = await createAs(w.R, w.rt, w.lead, storeGrant(w.lead.pub, OTHER, now, { fields: { until: now + 40 * DAY } }));
    const otherRenew = await call(w.R, "POST", "/relay/v1/t/" + w.rt + "/grant", { json: { grant: storeGrant(w.lead.pub, OTHER, now, { fields: { until: now + 41 * DAY } }) } });
    const ownCreate = await createAs(w.R, w.rt, w.lead, storeGrant(w.lead.pub, w.mark, now, { fields: { until: now + 42 * DAY } }));
    const o = await ordinaryTeam();
    const storeOnTeam = await call(o.R, "POST", "/relay/v1/t/" + o.rt + "/grant", { json: { grant: storeGrant(o.lead.pub, MARK, now, { fields: { until: now + 40 * DAY } }) } });
    const ok = refused(relayRenew, "bad-grant") && refused(relayLead, "bad-grant") && refused(otherCreate, "bad-grant") && refused(otherRenew, "bad-grant")
      && ownCreate.status === 200 && refused(storeOnTeam, "bad-grant");
    return { ok, detail: brief({ relayGrantRenewsStore: said(relayRenew), relayGrantMovesLead: said(relayLead), otherPersonCreate: said(otherCreate),
      otherPersonRenew: said(otherRenew), ownPersonCreate: ownCreate.status, storeGrantRenewsTeam: said(storeOnTeam) }) };
  }
  /* A store grant out of shape is refused at the create: no mark, a mark not of its shape, the person's code in its place or beside it,
     seats beside it, or signed over the relay grant's label. */
  async function grantShapeScene() {
    const R = envOf();
    R.clock.now = T0;
    const now = T0, tries = {};
    const lead = () => keyPair(false);
    let l = lead();
    tries.noMark = await createAs(R, hex(16), l, storeGrant(l.pub, MARK, now, { omit: ["mark"] }));
    l = lead();
    tries.badMark = await createAs(R, hex(16), l, storeGrant(l.pub, "abc", now));
    l = lead();
    tries.codeForMark = await createAs(R, hex(16), l, storeGrant(l.pub, MARK, now, { omit: ["mark"], fields: { code: CODE } }));
    l = lead();
    tries.codeBeside = await createAs(R, hex(16), l, storeGrant(l.pub, MARK, now, { fields: { code: CODE } }));
    l = lead();
    tries.seats = await createAs(R, hex(16), l, storeGrant(l.pub, MARK, now, { fields: { seats: { licence: hex(16), live: now } } }));
    l = lead();
    tries.label = await createAs(R, hex(16), l, storeGrant(l.pub, MARK, now, { bytes: g => Buffer.from("etiuda-relay-grant\n" + C.canon(Object.assign({}, g, { sig: { alg: g.sig.alg, keyId: g.sig.keyId } })), "utf8") }));
    l = lead();
    const good = await createAs(R, hex(16), l, storeGrant(l.pub, MARK, now));
    const ok = Object.values(tries).every(r => refused(r, "bad-grant")) && good.status === 200;
    const out = {};
    for (const [k, r] of Object.entries(tries)) out[k] = said(r);
    out.good = good.status;
    return { ok, detail: brief(out) };
  }
  /* The service's store-end: answered ok, every object of the store deleted before the answer, the storage left holding only the
     "ended" mark (and the instant of its sweep, where the relay keeps one), the hello and a held session refused, and a create of the same id under S and a good store grant refused. */
  async function endScene() {
    const w = await storeTeam();
    const s = await hello(w, w.desks.a, w.desks.a.cert);
    const up = opened(s) ? await upload(w, "a", s.json.session) : { r: { status: 0 } };
    const before = objectsOf(w).length;
    const end = await postNotice(w, noticeOf(w.rt, w.mark, w.R.clock.now));
    const after = objectsOf(w).length, rows = rowsOf(w).map(([k, v]) => k + "=" + (typeof v === "string" && v.startsWith("\"") ? JSON.parse(v) : v));
    const held = await call(w.R, "GET", "/relay/v1/t/" + w.rt + "/since/0", { token: s.json && s.json.session });
    const ch = await call(w.R, "POST", "/relay/v1/t/" + w.rt + "/hello", { json: {} });
    const again = await createAs(w.R, w.rt, w.lead, storeGrant(w.lead.pub, w.mark, w.R.clock.now));
    const twice = await postNotice(w, noticeOf(w.rt, w.mark, w.R.clock.now));
    const ok = up.r.status === 200 && before >= 1 && end.status === 200 && end.json.ok === true && end.json.what === "store-end" && after === 0
      && rows.filter(r => !r.startsWith("sweptAt=")).join() === "swept=ended" && held.status !== 200 && refused(ch, "not-enrolled") && refused(again, "swept-other-lead") && refused(twice, "not-enrolled");
    return { ok, detail: brief({ upload: up.r.status, objectsBefore: before, end: said(end), objectsAfter: after, rows, heldSession: held.status,
      hello: said(ch), createAgain: said(again), secondNotice: said(twice) }) };
  }
  /* The second house on review 1: a store the service ended is never made again, a year on and past the alarm that
     forgets another swept mark included. */
  async function endKeptScene() {
    const w = await storeTeam();
    const end = await postNotice(w, noticeOf(w.rt, w.mark, w.R.clock.now));
    w.R.clock.now += C.SWEPT_KEEP_MS + DAY;
    await w.R.ring(w.rt);
    const mark = w.R.stores.get(w.rt) ? w.R.stores.get(w.rt).get("swept") : undefined;
    const again = await createAs(w.R, w.rt, w.lead, storeGrant(w.lead.pub, w.mark, w.R.clock.now));
    const other = keyPair(false), stranger = await createAs(w.R, w.rt, other, storeGrant(other.pub, OTHER, w.R.clock.now));
    const ok = end.status === 200 && mark === "ended" && refused(again, "swept-other-lead") && refused(stranger, "swept-other-lead");
    return { ok, detail: brief({ end: said(end), markAYearOn: mark === undefined ? "gone" : mark, sameLead: said(again), anotherLead: said(stranger) }) };
  }
  /* A notice the relay must not take, each refused bad-grant and leaving the store whole (its row, its object, desk a's session): of
     another kind, a kind it does not know, for another id, stale, issued before the store was made (the relay's clock stepped back),
     under a delegation that may not grant, forged, from a revoked key, for another person, a freed notice, a team-end; and a good notice for a lead's
     own team. */
  async function noticeRefusedScene() {
    const w = await storeTeam(), made = w.R.clock.now, tries = {};
    w.R.clock.now = made + HOUR;
    const now = w.R.clock.now;
    const s = await hello(w, w.desks.a, w.desks.a.cert);
    await upload(w, "a", s.json && s.json.session);
    tries.kind = await postNotice(w, noticeOf(w.rt, w.mark, now, { fields: { kind: "etiuda-other-notice" } }));
    tries.what = await postNotice(w, noticeOf(w.rt, w.mark, now, { fields: { what: "store-wipe" } }));
    tries.rt = await postNotice(w, noticeOf(hex(16), w.mark, now));
    tries.stale = await postNotice(w, noticeOf(w.rt, w.mark, now - 10 * MIN));
    tries.mayNot = await postNotice(w, noticeOf(w.rt, w.mark, now, { via: viaAt(now, ["licence"]) }));
    tries.forged = await postNotice(w, noticeOf(w.rt, w.mark, now, { forger: keyPair(false) }));
    const svc = serviceKey();
    w.R.env.REVOKED = revokedText([svc.pub]);
    tries.revoked = await postNotice(w, noticeOf(w.rt, w.mark, now, { signer: svc }));
    delete w.R.env.REVOKED;
    tries.person = await postNotice(w, noticeOf(w.rt, OTHER, now));
    tries.code = await postNotice(w, noticeOf(w.rt, w.mark, now, { fields: { code: CODE } }));
    /* A freed notice names keys of a relay team; a person's store ends only by its store-end. */
    const freed = { kind: "etiuda-service-notice", format: 1, what: "freed", rt: w.rt, keys: [{ key: w.desks.a.pub, at: now }], issued: now, via: viaAt(now), sig: { alg: "ed25519", keyId: K.DELEGATE.id, value: "" } };
    freed.sig.value = signHex(K.DELEGATE, C.noticeBytes(freed));
    tries.freed = await postNotice(w, freed);
    /* A team-end ends a relay team; a person's store ends only by its store-end. */
    const teamEnd = { kind: "etiuda-service-notice", format: 1, what: "team-end", rt: w.rt, issued: now, via: viaAt(now), sig: { alg: "ed25519", keyId: K.DELEGATE.id, value: "" } };
    teamEnd.sig.value = signHex(K.DELEGATE, C.noticeBytes(teamEnd));
    tries.teamEnd = await postNotice(w, teamEnd);
    w.R.clock.now = made - 2 * MIN;
    tries.beforeStore = await postNotice(w, noticeOf(w.rt, w.mark, made - 6 * MIN));
    w.R.clock.now = now;
    const o = await ordinaryTeam();
    tries.team = await postNotice(o, noticeOf(o.rt, MARK, o.R.clock.now));
    const whole = !!rowsOf(w).find(([k]) => k === "team") && objectsOf(w).length >= 1 && !!rowsOf(o).find(([k]) => k === "team");
    const still = await hello(w, w.desks.a, w.desks.a.cert);
    const ok = Object.values(tries).every(r => refused(r, "bad-grant")) && whole && opened(still);
    const out = {};
    for (const [k, r] of Object.entries(tries)) out[k] = said(r);
    Object.assign(out, { whole, deskA: said(still) });
    return { ok, detail: brief(out) };
  }

  /* ---- the legs ---- */
  const results = {};
  const leg = async (id, scene, line) => {
    const r = await safe(scene);
    results[id] = r;
    check(r.ok === true, id + " " + line + ": " + r.detail);
    return r;
  };
  /* st5: a store is never swept by the clock. A store holding a blob, its grant's end passed and 400 days gone with its alarm rung each day as
     the runtime rings it, keeps its row and its object, is told lapsed with no instant of a sweep, and refuses a read; a grant then taken gives
     it back, the blob read again. `paid` the kind of its last grant; `old` a row as it stood while the relay counted a sweep from the last
     grant's issue, its alarm still set for that instant. */
  async function keptScene(paid, old) {
    const w = await storeTeam({ grant: { paid } }), st = () => w.R.stores.get(w.rt);
    const s = await hello(w, w.desks.a, w.desks.a.cert), up = await upload(w, "a", s.json && s.json.session), objects = objectsOf(w).join();
    if (old) {
      st().put("team", Object.assign({}, st().get("team"), { storeIssued: T0, storePaid: paid }));
      w.R.alarms.set(w.rt, T0 + 90 * DAY);
    }
    let rung = 0;
    for (let d = 1; d <= 400; d++) { w.R.clock.now = T0 + d * DAY; if (await w.R.ring(w.rt)) rung++; }
    const row = st().get("team"), l = row ? C.lapseOf(row, w.R.clock.now) : {}, kept = !!row && objectsOf(w).join() === objects && objects.length > 0;
    const certNow = () => storeCert(w.desks.a.pub, w.mark, w.R.clock.now, DAY);
    const shut = await hello(w, w.desks.a, certNow());
    const shutRead = await call(w.R, "GET", "/relay/v1/t/" + w.rt + "/b/" + up.id, { token: shut.json && shut.json.session });
    const renewed = await call(w.R, "POST", "/relay/v1/t/" + w.rt + "/grant", { json: { grant: storeGrant(w.lead.pub, w.mark, w.R.clock.now) } });
    const lapse = (renewed.json && renewed.json.lapse) || {}, again = await hello(w, w.desks.a, certNow());
    const read = await call(w.R, "GET", "/relay/v1/t/" + w.rt + "/b/" + up.id, { token: again.json && again.json.session });
    const counted = st().get("team") ? Object.keys(st().get("team")).filter(k => k === "storeIssued" || k === "storePaid") : ["no row"];
    const ok = up.r.status === 200 && kept && l.state === "lapsed" && l.swept === null && shutRead.status !== 200 && renewed.status === 200 && lapse.state === "working" && lapse.swept === null
      && opened(again) && read.status === 200 && !counted.length && rung >= 1;
    return { ok, detail: brief({ upload: up.r.status, rung, kept, state: l.state, swept: l.swept, readLapsed: shutRead.status, renewed: said(renewed), lapse: lapse.state, readAgain: read.status, counted }) };
  }
  const LEGS = [
    ["st1a", opensScene, "a store made by a store grant: a desk with a current store certificate for the person's code opens a session, uploads, lists and reads"],
    /* C11, before a list enrolled only its poster: "a key enrolled with the folder's S, holding no current store certificate for the person's code (none, another person's, another desk's), opens no session and reads no blob; the person's desk still opens" */
    ["C11", enrolledByFileScene, "a key named on a list signed with the folder's S is not enrolled by it; enrolled by its own certificate, then holding no current store certificate for the person's code (none, another person's, another desk's), opens no session and reads no blob; the person's desk still opens"],
    ["st2b", leadScene, "the store's lead key S opens no session, with or without a certificate"],
    ["st2c", certScene, "a store certificate lapsed, of another kind, over a day, carrying the person's code, forged, under a delegation that may not sign licences, or from a revoked service key, is refused seat-lapsed; a fresh one opens"],
    ["st2d", noDoorScene, "a store takes no invitation and opens no door"],
    ["st2e", listScene, "a store's computer list signed by S alone, or by a computer without a current store certificate for the person, or not signed by that computer, is refused; the person's own takes"],
    /* st2f, before the relay took only a list's poster: "a computer another took off the store signs no list in its certificate's day, neither putting itself back nor taking the rest off; one that left by itself puts itself back" */
    ["st2f", removedSignerScene, "an older desk's list leaving b out takes b off nothing; a computer another took off under an older relay signs no list, neither putting itself back nor taking the rest off, and enrols itself again only on the person's on; one that left by itself puts itself back"],
    ["st2g", listFromScene, "a list's from is covered by the computer's signature: S lifting that signature onto a list naming the newest file possible is refused and the next list is taken"],
    ["st6a", enrolScene, "a computer enrols itself, signed by S and by its own key under its store certificate, and is answered with the list, each entry carrying S's signature over its enrolment; S's or its own signature missing, no certificate, another person's or another computer's, or a stale time, is refused and enrols nobody"],
    ["st6b", capScene, "B2, the cap of 64: a and b live and oldest, 62 never seen again, then z: a never-seen one goes (no seen row first, then the older enrolment), a and b stay; a computer dropped is told capped, refused at its hello and its enrol until the person turns sync on there, and the one that drops then is told capped in turn"],
    ["st6c", seenScene, "a computer's seen day is kept under day:, never seen:, written at its hello only when the day changes"],
    ["st6d", leaveScene, "a computer leaves by itself, signed by its own key; another key's leave is refused, a leave older than its enrolment changes nothing, one not enrolled is done; left, it is removed at its hello, an enrolment signed before its leave changes nothing, and it enrols itself again"],
    ["st6f", leaveRevScene, "two leaves decided on one list revision: the first is taken, the second is refused list-moved with the present revision, stays listed with its files, and leaves once it has read the list again; a repeat of a leave taken is done, a revision unsigned or out of shape is refused, and a leave naming none is taken"],
    ["st6g", backScene, "a computer newly on the list, new to the store or put back, is marked back in the list every computer reads, through its later enrolments, until its own key says the relay holds its whole place; another key's word, a leave's bytes, one signed before the return and one from a computer not listed clear nothing; setting and clearing each move the list, and a repeat moves nothing"],
    ["st6e", oldListScene, "an older desk's whole list adds nobody but its poster, and leaving itself out takes the poster alone off; each answered ok; the poster enrolling itself afterwards gains S's entry signature and moves the list"],
    ["st2h", storeEndScene, "a store session ends at its store certificate's end, and its bearer a minute later is no-hello"],
    ["st3a", stickyScene, "a store stays a store and a team a team, and a store's person never changes"],
    ["st3b", grantShapeScene, "a store grant without its mark, with a mark out of shape, carrying the person's code in its place or beside it, with seats, or signed over the relay grant's label is refused at the create"],
    ["st4a", endScene, "the service's store-end deletes every object before it answers, leaves only the ended mark, and the id is never made again"],
    ["st4c", endKeptScene, "a store the service ended keeps its ended mark a year on and past the alarm, and its id is made again by neither its lead nor another"],
    ["st4b", noticeRefusedScene, "a notice of another kind, an unknown kind, another id, stale, older than the store, under a delegation that may not grant, forged, revoked, for another person, carrying the person's code, a freed notice, a team-end, or for a lead's team, is refused and the store stays whole"],
    ["st5t", () => keptScene(false), "a trial's store 400 days on, its alarm rung daily: kept whole, lapsed with no sweep told, and read again once a grant is taken"],
    ["st5p", () => keptScene(true), "a paid person's store 400 days on, its alarm rung daily: kept whole, lapsed with no sweep told, and read again once a grant is taken"],
    ["st5o", () => keptScene(true, true), "a store whose row and alarm were set while the relay counted a sweep: its alarm rings, it is kept whole, and the next grant drops what was counted from"],
  ];
  for (const [id, scene, line] of LEGS) await leg(id, scene, line);

  /* ---- the plants: each guard lifted in a copy turns its named leg red, and the product file is never written ---- */
  const forwardTo = file => "module.exports = require(" + JSON.stringify(file) + ");\n";
  let copies = 0;
  function copyOf(files) {
    const dir = path.join(WORK, "p" + (++copies));
    for (const [rel, text] of Object.entries(files)) {
      fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true });
      fs.writeFileSync(path.join(dir, rel), text);
    }
    return dir;
  }
  const PRODUCT = { core: path.join(ROOT, "relay", "core.cjs"), team: path.join(ROOT, "relay", "team.cjs"), blob: path.join(ROOT, "shell", "relay", "blob.cjs") };
  const ADOPTED = ["createCore", "judgeCreate", "grantWhy", "grantOk", "judgeLead", "certWhy", "storeCertWhy", "noticeWhy", "grantBytes"];
  async function lifted(file, tag, fn) {
    const digest = sha(fs.readFileSync(PRODUCT[file])), kept = {};
    for (const k of ADOPTED) kept[k] = C[k];
    let turned = false, detail = "plant line absent";
    try {
      const lines = fs.readFileSync(PRODUCT[file], "utf8").split(/\n/);
      const at = lines.findIndex(l => l.indexOf("/* plant:" + tag + " */") >= 0);
      if (at >= 0) {
        lines.splice(at, 1);
        if (file === "core") {
          const dir = copyOf({ "relay/core.cjs": lines.join("\n"), "shell/relay/blob.cjs": forwardTo(PRODUCT.blob) });
          const fresh = require(path.join(dir, "relay", "core.cjs"));
          for (const k of ADOPTED) C[k] = fresh[k];
        } else {
          const dir = copyOf({ "relay/team.cjs": lines.join("\n"), "relay/core.cjs": forwardTo(PRODUCT.core), "shell/relay/blob.cjs": forwardTo(PRODUCT.blob) });
          TEAM_COPY = require(path.join(dir, "relay", "team.cjs"));
        }
        const r = await safe(fn);
        turned = r.ok !== true;
        detail = turned ? "the check lifted" : "the check still held";
      }
    } catch (e) { detail = e && e.stack ? e.stack.split("\n")[0] : String(e); }
    finally { for (const k of ADOPTED) C[k] = kept[k]; TEAM_COPY = null; }
    return { turned, back: sha(fs.readFileSync(PRODUCT[file])) === digest, detail };
  }
  const scenes = Object.fromEntries(LEGS.map(([id, scene]) => [id, scene]));
  const PLANTS = [
    ["core", "store-session", "C11", "a store's desk session asks no store certificate"],
    ["core", "store-cert", "C11", "a store certificate is not judged"],
    ["core", "store-code", "C11", "a certificate for another person's mark opens the store"],
    ["core", "store-cert-desk", "C11", "another desk's certificate opens"],
    ["core", "store-lead-hello", "st2b", "S opens a session"],
    ["core", "store-cert-kind", "st2c", "a certificate of another kind opens"],
    ["core", "store-cert-span", "st2c", "a certificate over a day opens"],
    ["core", "store-cert-ended", "st2c", "a lapsed certificate opens"],
    ["core", "store-cert-sig", "st2c", "a forged certificate opens"],
    ["core", "store-cert-revoked", "st2c", "a revoked key's certificate opens"],
    ["core", "store-no-invites", "st2d", "a store takes invitations"],
    ["core", "store-no-door", "st2d", "a store opens a door"],
    ["core", "store-devices", "st2e", "S alone writes a store's computer list"],
    ["core", "store-devices-sig", "st2e", "the certificate's computer need not sign the list"],
    ["core", "store-devices-removed", "st2f", "a computer another took off signs the list"],
    ["core", "store-own-entry", "st6e", "an older desk's whole list replaces the store's list"],
    ["core", "store-own-leave", "st6e", "an older desk's list leaving itself out takes it off nothing"],
    ["core", "enrol-lead-sig", "st6a", "a computer enrols without S's signature"],
    ["core", "enrol-own-sig", "st6a", "a computer enrols without its own signature"],
    ["core", "enrol-seat", "st6a", "a computer enrols without its store certificate"],
    ["core", "enrol-refresh", "st6e", "an enrolled computer enrolling again keeps a row with no entry signature"],
    ["core", "store-cap", "st6b", "a 65th computer drops nobody"],
    ["core", "enrol-capped", "st6b", "a computer the cap dropped enrols again at its next look"],
    ["core", "enrol-taken-off", "st2f", "a computer another took off enrols again at its next look"],
    ["core", "store-seen", "st6c", "a hello marks no day"],
    ["core", "leave-sig", "st6d", "another key's leave takes a computer off"],
    ["core", "leave-rev", "st6f", "a leave decided on a list that has moved since is taken"],
    ["core", "store-back", "st6g", "a computer newly on the list counts as whole before it says so"],
    ["core", "whole-sig", "st6g", "another key's word clears the mark"],
    ["core", "whole-after-enrol", "st6g", "a word signed before the return clears the mark"],
    ["core", "whole-moves", "st6g", "clearing the mark leaves the list's revision where it was"],
    ["core", "leave-after-enrol", "st6d", "a leave signed before the enrolment takes the computer off"],
    ["core", "enrol-after-leave", "st6d", "an enrolment signed before the leave puts the computer back"],
    ["core", "store-devices-from", "st2g", "a list's from rides outside the computer's signature"],
    ["core", "session-store-end", "st2h", "a store session runs its 30 minutes past its certificate"],
    ["core", "store-kind-fits", "st3a", "a grant of the other kind fits"],
    ["core", "store-code-fits", "st3a", "a store grant for another person fits"],
    ["core", "store-create-fits", "st3a", "a repeat create asks no fit"],
    ["core", "store-renew-fits", "st3a", "a renewal asks no fit"],
    ["core", "store-lead-fits", "st3a", "a lead move asks no fit"],
    ["core", "store-grant-code", "st3b", "a store grant's mark is not shaped"],
    ["core", "notice-sweeps", "st4a", "an ended store is not swept"],
    ["core", "notice-ended-mark", "st4a", "an ended store's id keeps S's mark, so S makes it again"],
    ["core", "store-ended-create", "st4a", "an ended id is made again"],
    ["team", "notice-sweep-now", "st4a", "the notice answers before the store is gone"],
    ["team", "ended-kept", "st4c", "the alarm forgets an ended store's mark after a year, so its id is made again"],
    ["core", "notice-judged", "st4b", "a notice is not judged"],
    ["core", "notice-kind", "st4b", "a notice of another kind is taken"],
    ["core", "notice-what", "st4b", "an unknown kind of notice is taken"],
    ["core", "notice-rt", "st4b", "a notice for another id is taken"],
    ["core", "notice-fresh", "st4b", "a stale notice is taken"],
    ["core", "notice-via", "st4b", "a delegation that may not grant signs a notice"],
    ["core", "notice-sig", "st4b", "a forged notice is taken"],
    ["core", "notice-revoked", "st4b", "a revoked key's notice is taken"],
    ["core", "notice-code", "st4b", "a notice for another person ends the store, or one ends a lead's team"],
    ["core", "notice-after-store", "st4b", "a notice older than the store ends it"],
    ["core", "notice-freed-store", "st4b", "a freed notice is taken by a person's store"],
    ["core", "team-end-store", "st4b", "a team-end is taken by a person's store"],
    ["core", "store-schedule", "st5p", "a store swept by the team rule, 90 days after its last grant's end"],
  ];
  for (const [file, tag, id, what] of PLANTS) {
    const line = "p " + id + " lifting plant:" + tag + " in a copy of relay/" + file + ".cjs turns " + id + " red (" + what + "), and the product file is never written";
    if (PLANTS_OFF) { skip(line); continue; }
    const base = results[id] && results[id].ok === true;
    const p = await lifted(file, tag, scenes[id]);
    check(base && p.turned && p.back, line + ": " + p.detail + ", sha " + (p.back ? "unchanged" : "CHANGED"));
  }
  check(PLANTS.length + LEGS.length + 5 === EXPECTED, "0c the floor counts every leg and plant: " + (PLANTS.length + LEGS.length + 5) + " of " + EXPECTED);
  /* The ordinary team's paths: a desk without a certificate is refused seat-lapsed, and one holding a current certificate opens and renews. */
  const oNo = await safe(async () => {
    const w = await ordinaryTeam();
    const s = await hello(w, w.desks.a);
    return { ok: refused(s, "seat-lapsed"), detail: brief({ session: said(s) }) };
  });
  check(oNo.ok === true, "o1a an ordinary team made by a relay grant refuses a desk's session with no certificate seat-lapsed: " + oNo.detail);
  const o = await safe(async () => {
    const w = await ordinaryTeam();
    const s = await hello(w, w.desks.a, K.certFor(w.desks.a.pub, hex(16), T0, C.CERT_SPAN_MS));
    const r = await call(w.R, "POST", "/relay/v1/t/" + w.rt + "/grant", { json: { grant: K.delegatedGrantFor(w.lead.pub, T0, { via: viaAt(T0), fields: { until: T0 + 40 * DAY } }) } });
    return { ok: opened(s) && r.status === 200, detail: brief({ session: said(s), renew: r.status }) };
  });
  check(o.ok === true, "o1b an ordinary team made by a relay grant opens a desk's session with a current certificate and renews: " + o.detail);
  const lead = await safe(async () => {
    const w = await ordinaryTeam();
    const s = await hello(w, w.lead);
    return { ok: opened(s), detail: said(s) };
  });
  check(lead.ok === true, "o2 an ordinary team's lead still opens its own session: " + lead.detail);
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
