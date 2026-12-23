/* A CATALOG OF A TEAM WRITTEN BY SOMEBODY ELSE THAN ITS LEADER, over the relay's own code and the channel's: what the permission lets the
 * author do, and every way a stranger, a former author, a former leader or an author with another catalog is refused.
 * node tests/relay-authors.mjs. Node builtins only, no window, no network. */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const B = require("../shell/relay/blob.cjs"), CH = require("../shell/relay/channel.cjs");
const C = require("../relay/core.cjs"), K = require("../relay/test/grant-kit.cjs"), S = require("../relay/test/stand-ins.cjs");
const W = (await import("../relay/worker.mjs")).routeWith(K.ROOTS, env => env.NOW());
let asserted = 0, failed = 0;
function check(ok, line, got) {
  asserted++;
  if (ok) console.log("  ok   " + line);
  else { failed++; console.log("  FAIL " + line + (got === undefined ? "" : " (" + JSON.stringify(got) + ")")); }
}

/* ---- the lab: one relay in memory, a team with its leader and one desk, and an author who leads elsewhere on the same licence ---- */
const DAY = 24 * 60 * 60 * 1000, T0 = Date.UTC(2026, 10, 16, 9), CATALOG = "c-harbour-lamps", FILE = "harbour-lamps.ec";
const WORK = fs.mkdtempSync(path.join(os.tmpdir(), "relay-authors-"));
const hex = n => crypto.randomBytes(n).toString("hex");
const sha = v => crypto.createHash("sha256").update(v).digest("hex");
const tail = k => k.export({ type: "spki", format: "der" }).subarray(-32).toString("hex");
function keyPair(branch) {
  const s = crypto.generateKeyPairSync("ed25519"), x = crypto.generateKeyPairSync("x25519"), pub = tail(s.publicKey);
  return { keyId: (branch ? "k-" : "studio-") + sha(Buffer.from(pub, "hex")).slice(0, 16), pub, privateKey: s.privateKey, box: tail(x.publicKey), boxKey: x.privateKey };
}
const signHex = (key, bytes) => crypto.sign(null, bytes, key.privateKey).toString("hex");
const agree = (own, peer) => crypto.diffieHellman({ privateKey: own, publicKey: crypto.createPublicKey({ key: Buffer.concat([Buffer.from("302a300506032b656e032100", "hex"), Buffer.from(peer, "hex")]), format: "der", type: "spki" }) });
const said = r => (r && r.json && r.json.error) || (r && r.status);
async function call(w, method, p, o) {
  const x = o || {}, headers = Object.assign({}, x.headers);
  if (x.token) headers.authorization = "Bearer " + x.token;
  if (x.meta) headers["etiuda-blob"] = Buffer.from(JSON.stringify(x.meta), "utf8").toString("base64url");
  const init = { method, headers };
  if (method !== "GET") { init.body = x.bytes || JSON.stringify(x.json || {}); init.duplex = "half"; }
  const res = await W.fetch(new Request("https://relay.test/relay/v1" + p, init), w.R.env), bytes = Buffer.from(await res.arrayBuffer());
  let json = null;
  try { json = JSON.parse(bytes.toString("utf8")); } catch { json = null; }
  return { status: res.status, json, bytes };
}
const certOf = (w, key, o) => K.certFor(key.pub, (o && o.licence) || w.licence, (o && o.issued) || w.R.clock.now, (o && o.span) || DAY, { lead: !(o && o.lead === false) });
async function team(o) {
  const w = Object.assign({ R: S.relayEnv({ roots: K.ROOTS }), rt: hex(16), id: "t-" + hex(8), licence: hex(16), lead: keyPair(), author: keyPair(), desk: Object.assign(keyPair(true), {}),
    keys: { 1: crypto.randomBytes(32), 2: crypto.randomBytes(32) }, counter: 0, rev: 0, last: {} }, o || {});
  w.desk.place = w.desk.keyId;
  w.R.clock.now = T0;
  const grant = K.grantFor(w.lead.pub, T0, { fields: { issued: T0, licence: w.licence } });
  const made = await call(w, "POST", "/teams", { json: K.createBody(w.rt, { keyId: w.lead.keyId, pub: w.lead.pub }, T0, b => signHex(w.lead, b), { grant }) });
  const keys = [{ id: w.desk.keyId, pub: w.desk.pub, desk: w.desk.place }];
  const on = await call(w, "POST", "/t/" + w.rt + "/devices", { json: { keys, rev: 1, t: T0, seat: certOf(w, w.lead), sig: signHex(w.lead, C.devicesBytes(w.rt, 1, T0, keys)) } });
  if (made.status !== 200 || on.status !== 200) throw new Error("the team was not made: " + said(made) + " " + said(on));
  await teamFile(w, 1);
  return w;
}
function permission(w, o) {
  const x = o || {}, a = x.author || w.author, epoch = x.epoch || 1;
  const by = Object.assign({ kind: B.AUTHOR_KIND, format: 1, id: x.id || hex(16), team: w.id, rt: w.rt, slot: B.authorSlot(w.rt, x.catalog || CATALOG),
    author: { keyId: a.keyId, public: a.pub, box: a.box }, lead: w.lead.pub, box: B.authorBox(w.keys[epoch], w.rt, epoch).public, epoch, t: w.R.clock.now }, x.fields || {});
  by.sig = signHex(x.signer || w.lead, B.authorBytes(by));
  return by;
}
async function post(w, authors, o) {
  const x = o || {}, t = x.t || ++w.R.clock.now, lead = x.lead || w.lead, body = { authors, t, sig: signHex(x.signer || w.lead, C.authorsBytes(w.rt, t, authors)) };
  if (x.seat !== null) body.seat = certOf(w, lead);
  return call(w, "POST", "/t/" + w.rt + "/authors", { json: body });
}
async function hello(w, key, o) {
  const x = o || {}, n = (await call(w, "POST", "/t/" + w.rt + "/hello")).json.challenge;
  const body = { challenge: n, key: key.keyId, pub: key.pub, sig: signHex(key, C.helloBytes(w.rt, n, key.keyId)) };
  if (x.seat !== null) body.seat = certOf(w, key, x);
  return call(w, "POST", "/t/" + w.rt + "/session", { json: body });
}
function signedCatalog(key, o) {
  const x = o || {}, doc = { kind: "etiuda-catalog", format: 2, id: x.catalog || CATALOG, rev: x.rev || 1, cards: [{ id: "a", text: x.text || "Harbour lamps ship on Monday." }], sig: { alg: "Ed25519", keyId: key.keyId } };
  doc.sig.value = signHex(key, CH.signedBytes(doc));
  return doc;
}
/* One upload, sealed as the author's Studio seals it: `o` overrides what a leg gets wrong. */
async function put(w, key, token, by, o) {
  const x = o || {}, epoch = x.epoch || 1;
  const seal = x.key || B.authorSealKey(agree(w.author.boxKey, by.box), { rt: w.rt, slot: by.slot, public: w.author.pub, authorBox: w.author.box, box: by.box, epoch: by.epoch });
  const blob = B.seal({ relayTeamId: w.rt, epoch, teamKey: seal, writer: { keyId: key.keyId, privateKey: (x.signer || key).privateKey }, path: x.path || FILE,
    body: x.del ? "" : x.body || JSON.stringify(signedCatalog(w.author, { rev: x.rev })), counter: x.counter || w.R.clock.now + (++w.counter), kind: x.del ? "delete" : "file", supersedes: x.supersedes || null, id: null });
  const meta = { v: 1, id: blob.id, supersedes: blob.supersedes, epoch, writer: key.keyId, counter: blob.counter, del: !!x.del, sig: blob.signature, nonce: blob.nonce, place: x.place || "author:" + by.slot, rev: x.rev || 1 };
  const r = await call(w, "PUT", "/t/" + w.rt + "/b/" + blob.id, { token, meta, bytes: blob.ciphertext });
  return Object.assign(r, { id: blob.id });
}
async function putRoot(w, token, rel, body, o) {
  const x = o || {}, epoch = x.epoch || 1;
  const blob = B.seal({ relayTeamId: w.rt, epoch, teamKey: w.keys[epoch], writer: { keyId: w.lead.keyId, privateKey: w.lead.privateKey }, path: rel, body, counter: w.R.clock.now + (++w.counter), kind: "file", supersedes: x.supersedes || null, id: null });
  const meta = { v: 1, id: blob.id, supersedes: blob.supersedes, epoch, writer: w.lead.keyId, counter: blob.counter, del: false, sig: blob.signature, nonce: blob.nonce, place: "root" };
  return Object.assign(await call(w, "PUT", "/t/" + w.rt + "/b/" + blob.id, { token, meta, bytes: blob.ciphertext }), { id: blob.id });
}
function teamDoc(w, epoch, authors) {
  const doc = { kind: "etiuda-team", format: 1, id: w.id, epoch, rev: ++w.rev, sealed: true, lead: { keyId: w.lead.keyId, public: w.lead.pub, box: w.lead.box }, catalogs: [CATALOG],
    channel: { kind: "relay", rt: w.rt, url: "https://relay.test/relay/v1" }, roster: [{ desk: { id: w.desk.keyId, key: w.desk.pub, box: w.desk.box } }], sig: { alg: "Ed25519", keyId: w.lead.keyId } };
  if (authors) doc.authors = authors;
  doc.sig.value = signHex(w.lead, CH.signedBytes(doc));
  return doc;
}
async function teamFile(w, epoch, authors) {
  const s = await hello(w, w.lead), r = await putRoot(w, s.json.session, CH.TEAM_NAME, JSON.stringify(teamDoc(w, epoch, authors)), { epoch, supersedes: w.teamBlob });
  if (r.status !== 200) throw new Error("the team file was not taken: " + said(r));
  w.teamBlob = r.id;
  return r;
}
async function notice(w, fields, o) {
  const now = w.R.clock.now, n = Object.assign({ kind: C.NOTICE_KIND, format: 1, rt: w.rt, issued: now, via: K.delegationFor(now) }, fields);
  n.sig = { alg: "ed25519", keyId: K.DELEGATE.id, value: "" };
  n.sig.value = signHex((o && o.signer) || K.DELEGATE, C.noticeBytes(n));
  return call(w, "POST", "/t/" + w.rt + "/notice", { json: { notice: n } });
}
function handover(w, heir) {
  const t = ++w.R.clock.now, to = { keyId: heir.keyId, pub: heir.pub };
  return call(w, "POST", "/t/" + w.rt + "/lead", { json: { to, t, seat: certOf(w, w.lead), sig: signHex(w.lead, C.leadBytes(w.rt, to.keyId, to.pub, t)), grant: K.grantFor(heir.pub, t, { fields: { licence: w.licence } }) } });
}
const list = async (w, key) => call(w, "GET", "/t/" + w.rt + "/since/0", { token: (await hello(w, key)).json.session });
/* The channel of one computer of the team over that relay, its own keys those of `epochs`. */
let mirrors = 0;
function channel(w, who, place, epochs) {
  const mirror = path.join(WORK, "m" + (++mirrors)), says = [];
  const keyFor = e => (epochs.indexOf(e) >= 0 ? w.keys[e] : null), top = () => Math.max(...epochs);
  fs.mkdirSync(mirror, { recursive: true });
  const ch = CH.createChannel({ rt: w.rt, url: "https://relay.test/relay/v1", mirror, stateFile: mirror + ".json", watch: false, pollMs: 1e9, clock: () => w.R.clock.now, say: l => says.push(l),
    pin: () => ({ teamId: w.id, rt: w.rt, lead: { keyId: w.lead.keyId, public: w.lead.pub } }), me: () => ({ keyId: who.keyId, public: who.pub, privateKey: who.privateKey, place, box: who.box }),
    agree: peer => agree(who.boxKey, peer), keyFor, sealEpoch: top, seat: () => certOf(w, who), sealEdition: text => "sealed:" + top() + ":" + text,
    request: async (method, url, headers, body) => {
      const res = await W.fetch(new Request(url, { method, headers, body: method === "GET" ? undefined : body, duplex: "half" }), w.R.env);
      return { status: res.status, header: n => res.headers.get(n), bytes: Buffer.from(await res.arrayBuffer()) };
    } });
  const file = n => { try { return fs.readFileSync(path.join(mirror, n), "utf8"); } catch { return null; } };
  return { ch, mirror, says, epochs, file, look: async () => { w.R.clock.now += 1000; ch.start(); ch.kick(); await ch.idle(); }, stop: () => ch.stop() };
}

console.log("\n1. what the permission lets the author do");
{
  const w = await team();
  const by = permission(w), r = await post(w, [{ by, over: null }]);
  check(r.status === 200 && r.json.authors.length === 1 && r.json.authors[0].rev === 0, "the leader's list is taken", said(r));
  const s = await hello(w, w.author);
  check(s.status === 200 && s.json.authors.length === 1 && s.json.authors[0].by.id === by.id && s.json.authors[0].cur === null, "the author's hello opens a session and tells it its own slot", said(s));
  const one = await put(w, w.author, s.json.session, by, { rev: 3 });
  check(one.status === 200, "the author's revision is taken", said(one));
  const two = await put(w, w.author, s.json.session, by, { rev: 4, supersedes: one.id });
  check(two.status === 200, "the next revision takes the place of the last", said(two));
  const seenBy = await list(w, w.desk);
  check(seenBy.status === 200 && seenBy.json.filter(e => e.meta.writer === w.author.keyId).length === 1 && seenBy.json.some(e => e.meta.id === two.id), "a desk is listed the newest alone", said(seenBy));

  console.log("\n2. the author reads nothing");
  for (const [what, p] of [["the list", "since/0"], ["the team file", "b/" + w.teamBlob], ["a file of its own", "b/" + two.id]]) {
    const g = await call(w, "GET", "/t/" + w.rt + "/" + p, { token: s.json.session });
    check(g.status === 403, "the author's session is refused " + what, said(g));
  }
  const sock = await call(w, "GET", "/t/" + w.rt + "/socket", { token: s.json.session, headers: { upgrade: "websocket" } });
  check(sock.status === 403, "and the socket", said(sock));
  check(!/roster|desks|wrap/.test(JSON.stringify(s.json)), "its hello's answer names nobody of the team");

  console.log("\n3. one file, and nothing else");
  const at = { rev: 9, supersedes: two.id };
  for (const [line, o, want] of [
    ["the team's own place", { place: "root" }, "outside-place"],
    ["a desk's place", { place: "desk:" + w.desk.place }, "outside-place"],
    ["another catalog's slot", { place: "author:" + B.authorSlot(w.rt, "c-another") }, "author-ended"],
    ["a deletion", { del: true }, "outside-place"],
    ["a revision over one it did not see", { supersedes: one.id }, "superseded"],
    ["a revision naming none it replaces", { supersedes: null }, "superseded"],
    ["the same number again", { rev: 4 }, "replay-rev"],
    ["a lower number", { rev: 2 }, "replay-rev"],
    ["an epoch the team is not at", { epoch: 2 }, "epoch"],
    ["the team file's blob replaced", { supersedes: w.teamBlob }, "superseded"],
  ]) {
    const x = await put(w, w.author, s.json.session, by, Object.assign({}, at, o));
    check(x.status !== 200 && said(x) === want, "refused: " + line, said(x));
  }
  const forged = await put(w, w.author, s.json.session, by, Object.assign({ signer: keyPair() }, at));
  check(said(forged) === "bad-signature", "refused: a file another key signed", said(forged));
  const byLead = await put(w, w.lead, (await hello(w, w.lead)).json.session, by, at);
  check(said(byLead) === "outside-place", "the leader's own key does not write in the author's name", said(byLead));
  const byDesk = await put(w, w.desk, (await hello(w, w.desk)).json.session, by, at);
  check(said(byDesk) === "outside-place", "nor does a desk's", said(byDesk));

  console.log("\n4. the leader's own sealing of it again keeps the slot");
  const lead = (await hello(w, w.lead)).json.session;
  const again = await putRoot(w, lead, "harbour-lamps.ec", "{}", { supersedes: two.id });
  check(again.status === 200, "the leader's file takes the author's place", said(again));
  const seen = await hello(w, w.author);
  check(seen.json.authors[0].cur === again.id && seen.json.authors[0].last === two.id && seen.json.authors[0].rev === 4, "the author is told the blob now in the slot, its own last one and that number", seen.json.authors);
  const next = await put(w, w.author, seen.json.session, by, { rev: 5, supersedes: again.id });
  check(next.status === 200, "and its next revision takes that one's place", said(next));
}

console.log("\n5. who may open a permission");
{
  const w = await team(), by = permission(w);
  const cases = [
    ["a stranger's key signed it", () => [{ by: permission(w, { signer: keyPair() }), over: null }]],
    ["it names another team's relay", () => [{ by: permission(w, { fields: { rt: hex(16) } }), over: null }]],
    ["it names the leader's own key as the author", () => [{ by: permission(w, { author: w.lead }), over: null }]],
    ["it names a desk of the team as the author", () => [{ by: permission(w, { author: w.desk }), over: null }]],
    ["one word of it was changed after it was signed", () => [{ by: Object.assign({}, by, { slot: B.authorSlot(w.rt, "c-another") }), over: null }]],
    ["two name one slot", () => [{ by, over: null }, { by: permission(w, { author: keyPair() }), over: null }]],
  ];
  for (const [line, rows] of cases) { const r = await post(w, rows()); check(said(r) === "bad-signature", "refused where " + line, said(r)); }
  const other = await post(w, [{ by, over: null }], { signer: keyPair() });
  check(said(other) === "bad-signature", "refused where another key signed the list", said(other));
  const seatless = await post(w, [{ by, over: null }], { seat: null });
  check(said(seatless) === "seat-lapsed", "refused where the leader has no place on the licence", said(seatless));
  const t = w.R.clock.now;
  check((await post(w, [{ by, over: null }], { t })).status === 200 && said(await post(w, [], { t })) === "replay-rev", "a list no newer than the last is refused");
  for (const [line, who, o] of [
    ["a stranger's hello", keyPair(), {}],
    ["the author with no certificate", w.author, { seat: null }],
    ["the author on another licence", w.author, { licence: hex(16) }],
    ["the author holding no team leader's place", w.author, { lead: false }],
    ["the author on a certificate that has run out", w.author, { issued: w.R.clock.now - 3 * DAY, span: DAY }],
  ]) { const s = await hello(w, who, o); check(s.status === 403, "refused: " + line, said(s)); }
  const thief = Object.assign(keyPair(), { keyId: w.author.keyId });
  const st = await hello(w, thief);
  check(said(st) === "bad-signature", "refused: another key under the author's name", said(st));
}

console.log("\n6. every end holds at the very next write, on a session already open");
async function begun(o) {
  const w = await team(o), by = permission(w);
  await post(w, [{ by, over: null }]);
  const s = (await hello(w, w.author)).json.session, one = await put(w, w.author, s, by, { rev: 1 });
  if (one.status !== 200) throw new Error("the first revision was not taken: " + said(one));
  return { w, by, s, first: one.id, next: () => put(w, w.author, s, by, { rev: 2, supersedes: one.id }) };
}
{
  const a = await begun();
  await post(a.w, []);
  const x = await a.next(), h = await hello(a.w, a.w.author);
  check(x.status !== 200 && h.status === 403, "the leader stopped it", [said(x), said(h)]);

  const b = await begun(), heir = Object.assign(keyPair(), {});
  const moved = await handover(b.w, heir);
  const y = await b.next(), hb = await hello(b.w, b.w.author);
  check(moved.status === 200 && y.status !== 200 && hb.status === 403, "the team has a new leader", [said(moved), said(y), said(hb)]);
  const stale = await post(b.w, [{ by: b.by, over: null }], { signer: heir, lead: heir });
  check(said(stale) === "bad-signature", "the old leader's permission in the new leader's list opens nothing", said(stale));
  const late = await post(b.w, [{ by: b.by, over: null }], {});
  check(late.status === 403, "and the old leader's own list is refused", said(late));
  /* The same leader under a new signing key: what they signed before opens nothing, and signed again under its own id it goes on. */
  b.w.lead = heir;
  const early = await post(b.w, []), anew = permission(b.w, { id: b.by.id }), standing = await post(b.w, [{ by: anew, over: b.first }]);
  check(early.status === 200 && standing.status === 200 && !standing.json.ended.length && standing.json.authors.length === 1 && standing.json.authors[0].cur === b.first && standing.json.authors[0].rev === 1,
    "a leader who replaced their own key signs the same permission again, and its slot keeps its file and number", standing.json);
  const sb = (await hello(b.w, b.w.author)).json, low = await put(b.w, b.w.author, sb.session, anew, { rev: 1, supersedes: b.first }), on = await put(b.w, b.w.author, sb.session, anew, { rev: 2, supersedes: b.first });
  check(said(low) === "replay-rev" && on.status === 200, "the author's next revision is taken and no earlier one", [said(low), said(on)]);
  const n = await begun(), next = keyPair();
  await handover(n.w, next); await notice(n.w, { what: "author-end", id: n.by.id });
  n.w.lead = next;
  const shut = await post(n.w, [{ by: permission(n.w, { id: n.by.id }), over: null }]);
  check(shut.status === 200 && shut.json.ended.join() === n.by.id && !shut.json.authors.length, "and one the licence service ended meanwhile stays ended", shut.json);

  const c = await begun();
  const told = await notice(c.w, { what: "freed", keys: [{ key: c.w.author.pub, at: c.w.R.clock.now }] });
  const z = await c.next();
  check(told.status === 200 && z.status !== 200, "the author's key was replaced, or its place taken", [said(told), said(z)]);
  c.w.R.clock.now += 1000;
  const back = await post(c.w, [{ by: c.by, over: null }]);
  check(back.status === 200 && back.json.ended.indexOf(c.by.id) >= 0 && back.json.authors.length === 0, "and the same permission posted again stays ended", back.json);

  const d = await begun(), e = await begun();
  const off = await notice(d.w, { what: "author-end", id: d.by.id }), miss = await notice(e.w, { what: "author-end", id: hex(16) });
  const v = await d.next(), kept = await e.next();
  check(off.status === 200 && v.status !== 200, "the licence service ended it", [said(off), said(v)]);
  check(miss.status === 200 && kept.status === 200, "a word that ends another offer's ends nothing here", [said(miss), said(kept)]);
  const fake = await notice(e.w, { what: "author-end", id: e.by.id }, { signer: keyPair() });
  check(fake.status !== 200, "a word no service key signed is refused", said(fake));

  const f = await begun();
  f.w.R.clock.now += 2 * DAY;
  const u = await f.next();
  check(u.status !== 200, "the author's certificate ran out", said(u));

  const g = await begun();
  await teamFile(g.w, 2);
  const q = await g.next();
  check(said(q) === "epoch", "the team's key moved and the leader has not signed it again", said(q));
  g.w.R.clock.now += 1000;
  const by2 = permission(g.w, { epoch: 2, id: g.by.id });
  await post(g.w, [{ by: by2, over: null }]);
  const s2 = await hello(g.w, g.w.author), r2 = await put(g.w, g.w.author, s2.json.session, by2, { rev: 2, epoch: 2, supersedes: s2.json.authors[0].cur });
  check(r2.status === 200, "and goes on once the leader has", said(r2));
}
console.log("\n7. what a computer of the team takes, over the channel's own code");
/* A team whose team file carries the permission, its leader's computer and a desk's over the relay, and the author's session open. */
async function live(o) {
  const w = await team(), by = permission(w, o && o.by);
  const rows = o && o.rows ? o.rows(w, by) : [{ catalog: CATALOG, file: FILE, by }];
  await teamFile(w, 1, rows);
  await post(w, [{ by: o && o.by && o.by.signer ? permission(w) : by, over: null }]);
  const h = await hello(w, w.author);
  return { w, by: h.json.authors[0].by, rows, s: h.json.session };
}
{
  const { w, by, s } = await live(), desk = channel(w, w.desk, "desk:" + w.desk.place, [1]);
  const one = await put(w, w.author, s, by, { rev: 1 });
  await desk.look();
  check(one.status === 200 && /^sealed:1:/.test(desk.file(FILE) || "") && JSON.parse(desk.file(FILE).slice(9)).rev === 1, "the author's revision reaches the desk, kept as the team's editions are", [said(one), desk.says]);
  let cur = one.id, rev = 1;
  const kept = desk.file(FILE), teamWas = desk.file(CH.TEAM_NAME);
  for (const [line, x] of [
    ["another catalog's text", { body: JSON.stringify(signedCatalog(w.author, { catalog: "c-another", rev: 9 })) }],
    ["the catalog under a stranger's signature", { body: JSON.stringify(signedCatalog(keyPair(), { rev: 9 })) }],
    ["the catalog changed after it was signed", { body: JSON.stringify(Object.assign(signedCatalog(w.author, { rev: 9 }), { cards: [] })) }],
    ["text that is no catalog", { body: "{" }],
    ["a team file", { path: CH.TEAM_NAME, body: JSON.stringify(teamDoc(w, 1)) }],
    ["the revision list the leader signs", { path: "etiuda-head.json", body: "{}" }],
    ["another file's name", { path: "other.ec" }],
    ["a desk's folder", { path: "desks/" + w.desk.place + "/" + FILE }],
    ["a file sealed under a key of the author's own making", { key: crypto.randomBytes(32) }],
  ]) {
    const r = await put(w, w.author, s, by, Object.assign({ rev: ++rev, supersedes: cur }, x));
    await desk.look();
    if (r.status === 200) cur = r.id;
    check(r.status === 200 && desk.file(FILE) === kept && desk.file(CH.TEAM_NAME) === teamWas && desk.file("other.ec") === null, "past the relay, the desk leaves out " + line, said(r));
  }
  const good = await put(w, w.author, s, by, { rev: ++rev, supersedes: cur });
  await desk.look();
  check(good.status === 200 && JSON.parse(desk.file(FILE).slice(9)).rev === rev, "and takes the next whole one");
  /* The relay in league with a former author: its row stands, the team file names nobody. */
  await teamFile(w, 1);
  const after = await put(w, w.author, s, by, { rev: ++rev, supersedes: good.id });
  const was = desk.file(FILE);
  await desk.look();
  check(after.status === 200 && desk.file(FILE) === was, "with the permission out of the team file, a relay that still let the author write gets nothing onto the desk", said(after));
  desk.stop();
}
for (const [line, o] of [
  ["a stranger signed the permission in it", { by: { signer: keyPair() } }],
  ["it names another catalog than the permission", { rows: (w, by) => [{ catalog: "c-another", file: FILE, by }] }],
  ["it puts the author at the team file's name", { rows: (w, by) => [{ catalog: CATALOG, file: CH.TEAM_NAME, by }] }],
]) {
  const { w, by, s } = await live(o), desk = channel(w, w.desk, "desk:" + w.desk.place, [1]);
  const r = await put(w, w.author, s, by, { rev: 1 });
  await desk.look();
  check(r.status === 200 && desk.file(FILE) === null && desk.file(CH.TEAM_NAME) !== null, "a team file where " + line + " opens nothing", [said(r), desk.says]);
  desk.stop();
}
{
  const w = await team(), by = permission(w), heir = keyPair(), doc = teamDoc(w, 1, [{ catalog: CATALOG, file: FILE, by }]);
  check(B.authorsOf(doc, w.rt).length === 1 && B.authorsOf(Object.assign({}, doc, { lead: { keyId: heir.keyId, public: heir.pub } }), w.rt).length === 0, "a former leader's permission left in a new leader's file is nobody's");
}

console.log("\n8. a new key, someone who joins later, and the last good revision put back");
{
  const { w, by, s, rows } = await live(), lead = channel(w, w.lead, "root", [1]), old = channel(w, w.desk, "desk:" + w.desk.place, [1]);
  const one = await put(w, w.author, s, by, { rev: 1 }), two = await put(w, w.author, s, by, { rev: 2, supersedes: one.id });
  await lead.look(); await lead.look();
  const slot = async () => (await hello(w, w.author)).json.authors[0];
  check(two.status === 200 && JSON.parse(lead.file(FILE).slice(9)).rev === 2 && (await slot()).cur === two.id, "the leader's own computer takes it and sends nothing back", lead.says);
  /* What the leader's Studio does as it takes somebody off: a new key, the permission signed again for its box, the edition sealed again. */
  w.R.clock.now += 1000;
  const by2 = permission(w, { epoch: 2, id: by.id });
  lead.epochs.push(2);
  fs.writeFileSync(path.join(lead.mirror, CH.TEAM_NAME), JSON.stringify(teamDoc(w, 2, [Object.assign({}, rows[0], { by: by2 })])));
  fs.writeFileSync(path.join(lead.mirror, FILE), lead.file(FILE).replace(/^sealed:1:/, "sealed:2:"));
  await lead.look();
  await post(w, [{ by: by2, over: null }]);
  const at = await slot();
  check(at.cur !== two.id && at.rev === 2 && at.by.epoch === 2, "the leader's sealing under the new key takes the slot", [at, lead.says]);
  const joiner = channel(w, w.desk, "desk:" + w.desk.place, [2]);
  await joiner.look();
  check(/^sealed:2:/.test(joiner.file(FILE) || "") && JSON.parse(joiner.file(FILE).slice(9)).rev === 2, "a computer that holds the new key alone opens the present revision", joiner.says);
  const h = await hello(w, w.author), three = await put(w, w.author, h.json.session, by2, { rev: 3, epoch: 2, supersedes: at.cur });
  await joiner.look(); await old.look();
  check(three.status === 200 && JSON.parse(joiner.file(FILE).slice(9)).rev === 3, "and the author's next one", [said(three), joiner.says]);
  check(B.authorTeamKey(w.keys[1], w.rt, 2, { slot: by2.slot, public: w.author.pub, box: w.author.box }).equals(B.authorTeamKey(w.keys[2], w.rt, 2, { slot: by2.slot, public: w.author.pub, box: w.author.box })) === false
    && JSON.parse((old.file(FILE) || "sealed:1:{}").slice(9)).rev !== 3, "a computer holding the old key alone does not open it");
  await lead.look();
  /* Stop: the leader's own edition of revision 2, lower than the author's 3, and the permission out of the team file. */
  const back = JSON.stringify(signedCatalog(w.lead, { rev: 2 }));
  fs.writeFileSync(path.join(lead.mirror, FILE), "sealed:2:" + back);
  fs.writeFileSync(path.join(lead.mirror, CH.TEAM_NAME), JSON.stringify(teamDoc(w, 2)));
  await lead.look();
  await post(w, []);
  await joiner.look();
  check(joiner.file(FILE) === "sealed:2:" + back, "the revision put back, signed by the leader, reaches the desks over the higher one", [lead.says, joiner.says]);
  const x = await put(w, w.author, h.json.session, by2, { rev: 4, epoch: 2, supersedes: three.id });
  check(x.status !== 200 && (await hello(w, w.author)).status === 403, "and the author writes nothing more", said(x));
  for (const c of [lead, old, joiner]) c.stop();
}
console.log("\n9. what the author sent last and the leader's computer had not taken");
/* The leader's computer with revision 1, the author then at 2 and 3 while it is away. */
async function away() {
  const { w, by, s, rows } = await live(), lead = channel(w, w.lead, "root", [1]), one = await put(w, w.author, s, by, { rev: 1 });
  await lead.look(); await lead.look();
  const two = await put(w, w.author, s, by, { rev: 2, supersedes: one.id }), three = await put(w, w.author, s, by, { rev: 3, supersedes: two.id });
  if (three.status !== 200 || !lead.file(FILE)) throw new Error("the author's revisions were not taken: " + said(three));
  return { w, by, s, rows, lead, three };
}
{
  const { w, lead } = await away(), back = JSON.stringify(signedCatalog(w.lead, { rev: 1 }));
  fs.writeFileSync(path.join(lead.mirror, FILE), "sealed:1:" + back);
  fs.writeFileSync(path.join(lead.mirror, CH.TEAM_NAME), JSON.stringify(teamDoc(w, 1)));
  await lead.look(); await post(w, []); await lead.look();
  const desk = channel(w, w.desk, "desk:" + w.desk.place, [1]);
  await desk.look();
  check(desk.file(FILE) === "sealed:1:" + back && lead.file(FILE) === "sealed:1:" + back, "stopped then, the revision put back takes that one's place and reaches the desks", [lead.says, desk.says]);
  lead.stop(); desk.stop();
}
{
  const { w, by, rows, lead, three } = await away(), by2 = permission(w, { epoch: 2, id: by.id });
  lead.epochs.push(2);
  fs.writeFileSync(path.join(lead.mirror, CH.TEAM_NAME), JSON.stringify(teamDoc(w, 2, [Object.assign({}, rows[0], { by: by2 })])));
  fs.writeFileSync(path.join(lead.mirror, FILE), lead.file(FILE).replace(/^sealed:1:/, "sealed:2:"));
  await lead.look(); await post(w, [{ by: by2, over: null }]); await lead.look();
  const at = (await hello(w, w.author)).json.authors[0], joiner = channel(w, w.desk, "desk:" + w.desk.place, [2]);
  await joiner.look();
  check(at.cur !== three.id && at.rev === 3 && JSON.parse((joiner.file(FILE) || "sealed:2:{}").slice(9)).rev === 3, "taken after the team's key moved, it is sent again under the new one, so who joins later opens it", [at, lead.says, joiner.says]);
  lead.stop(); joiner.stop();
}
console.log("\n10. a revision number far above the last");
{
  const { w, by, s } = await live(), most = 10000, desk = channel(w, w.desk, "desk:" + w.desk.place, [1]);
  const one = await put(w, w.author, s, by, { rev: 1 });
  await desk.look();
  const far = await put(w, w.author, s, by, { rev: most + 2, supersedes: one.id }), top = await put(w, w.author, s, by, { rev: Number.MAX_SAFE_INTEGER, supersedes: one.id });
  const near = await put(w, w.author, s, by, { rev: most + 1, supersedes: one.id }), next = await put(w, w.author, s, by, { rev: 2 * most + 1, supersedes: near.id });
  check(said(far) === "replay-rev" && said(top) === "replay-rev" && near.status === 200 && next.status === 200, "the server takes no revision more than 10,000 above the author's last, so the leader keeps numbers above it", [said(far), said(top), said(near), said(next)]);
  await desk.look();
  const revOn = c => JSON.parse((c.file(FILE) || "sealed:1:{}").slice(9)).rev;
  check(revOn(desk) === 2 * most + 1, "a desk that was away takes the revision the server took, however many it missed", desk.says);
  const late = channel(w, w.desk, "desk:" + w.desk.place, [1]);
  await late.look();
  check(revOn(late) === 2 * most + 1, "and so does a new desk, which took none before it", late.says);
  const other = await put(w, w.author, s, by, { rev: 2 * most + 2, supersedes: next.id, body: JSON.stringify(signedCatalog(w.author, { rev: Number.MAX_SAFE_INTEGER - most + 1 })) });
  await desk.look();
  const fresh = channel(w, w.desk, "desk:" + w.desk.place, [1]);
  await fresh.look();
  check(other.status === 200 && revOn(desk) === 2 * most + 1 && revOn(fresh) === undefined, "no desk takes a catalog whose sealed number, which the server cannot read, leaves the leader fewer than 10,000 above it", [said(other), desk.says, fresh.says]);
  desk.stop(); late.stop(); fresh.stop();
}
console.log("\n11. what the leader passes on to the author");
{
  const TEXT = "sealed-to-the-author", ct = v => Buffer.from(v || TEXT).toString("base64url"), idOf = () => hex(16);
  const pass = (w, items, take, o) => {
    const x = o || {}, t = x.t || ++w.R.clock.now, takes = take || [], own = i => signHex(x.itemSigner || w.lead, C.passedItemBytes(w.rt, i.offer, i.id, sha(i.ct))), put = items.map(i => ({ id: i.id, offer: i.offer, ct: i.ct || ct() })).map(i => Object.assign(i, { sig: own(i) }));
    const sig = signHex(x.signer || w.lead, C.passedBytes(w.rt, t, put.map(i => ({ id: i.id, offer: i.offer, sha: sha(i.ct) })), takes));
    return call(w, "POST", "/t/" + w.rt + "/passed", { json: Object.assign({ put: x.swap ? put.map(i => (i => Object.assign(i, { sig: own(i) }))(Object.assign({}, i, { ct: ct("another text") }))) : put, take: takes, t, sig }, x.seat === null ? {} : { seat: certOf(w, x.lead || w.lead) }) });
  };
  const item = (w, token, body) => call(w, "POST", "/t/" + w.rt + "/passed/item", { token, json: body });
  const YES = ct("sealed yes"), NO = ct("sealed no!");
  const says = (w, by, id, word, o) => ({ id, said: word, sig: signHex((o && o.signer) || w.author, C.passedAnswerBytes(w.rt, by.id, id, sha((o && o.ct) || ct()), word)) });

  const { w, by } = await live(), one = idOf(), two = idOf();
  const sent = await pass(w, [{ id: one, offer: by.id }, { id: two, offer: by.id }]), again = await pass(w, [{ id: one, offer: by.id }]), lastT = w.R.clock.now;
  check(sent.status === 200 && sent.json.passed.length === 2 && sent.json.passed.every(p => p.said === null) && again.status === 200 && again.json.passed.length === 2, "the leader passes two on, and the same one sent again changes nothing", [said(sent), said(again)]);
  const h = await hello(w, w.author), token = h.json.session, read = await item(w, token, { id: one });
  check(h.json.passed.length === 2 && !JSON.stringify(h.json.passed).includes(ct()) && read.status === 200 && read.json.ct === ct(), "the author is told of them without the text, and reads one", [h.json.passed, said(read)]);
  check(h.json.passed.every(p => p.sha === sha(ct())), "and with each its text's hash, so one passed on anew under its number is known for another text", h.json.passed);
  const signedBy = (key, bytes, sig) => crypto.verify(null, bytes, crypto.createPublicKey({ key: Buffer.concat([Buffer.from("302a300506032b6570032100", "hex"), Buffer.from(key.pub, "hex")]), format: "der", type: "spki" }), Buffer.from(String(sig), "hex"));
  check(signedBy(w.lead, C.passedItemBytes(w.rt, by.id, one, sha(read.json.ct)), read.json.by), "with it comes the leader's own signature of that text, under that permission and number", read.json);
  const unsigned = await pass(w, [{ id: idOf(), offer: by.id }], [], { itemSigner: w.author });
  check(said(unsigned) === "bad-signature", "and an item the leader did not sign itself is not taken, though the call is theirs", said(unsigned));
  const three = idOf(), both = await pass(w, [{ id: three, offer: by.id }], [three]);
  check(said(both) === "bad-signature" && !(await hello(w, w.author)).json.passed.some(p => p.id === three), "one number put and taken back in one call is refused", said(both));
  const list1 = await call(w, "GET", "/t/" + w.rt + "/since/0", { token });
  check(list1.status === 403, "and still reads nothing else of the team");

  const desk = await hello(w, w.desk), leadOwn = await hello(w, w.lead), wrong = {
    "a desk's session": await item(w, desk.json.session, { id: one }), "the leader's session": await item(w, leadOwn.json.session, { id: one }), "no session": await item(w, null, { id: one }) };
  check(Object.values(wrong).every(r => r.status >= 400), "nobody else reads one: " + Object.keys(wrong).join(", "), Object.values(wrong).map(said));
  const second = keyPair(), OTHER_CATALOG = "c-other-lamps", by2 = permission(w, { author: second, catalog: OTHER_CATALOG });
  await post(w, [{ by, over: null }, { by: by2, over: null }]);
  const h2 = await hello(w, second);
  check(h2.status === 200 && h2.json.passed.length === 0 && said(await item(w, h2.json.session, { id: one })) === "missing" && said(await item(w, h2.json.session, says(w, by, one, YES, { signer: second }))) === "missing",
    "the author of another catalog of the team is told of none, reads none and answers none", h2.json);

  const no1 = { "signed by somebody else": await pass(w, [{ id: idOf(), offer: by.id }], [], { signer: w.author }), "a text swapped on the way": await pass(w, [{ id: idOf(), offer: by.id }], [], { swap: true }),
    "a call sent again": await pass(w, [{ id: idOf(), offer: by.id }], [], { t: lastT }), "a permission nobody gave": await pass(w, [{ id: idOf(), offer: hex(16) }]), "a text too large": await pass(w, [{ id: idOf(), offer: by.id, ct: ct("x".repeat(C.ADDRESSED_BYTES + 3)) }]),
    "no certificate of the leader's seat": await pass(w, [{ id: idOf(), offer: by.id }], [], { seat: null }) };
  check(JSON.stringify(Object.values(no1).map(said)) === JSON.stringify(["bad-signature", "bad-signature", "replay-rev", "author-ended", "blob-size", "seat-lapsed"]), "none is taken: " + Object.keys(no1).join(", "), Object.values(no1).map(said));

  const forged = await item(w, token, says(w, by, one, YES, { signer: w.lead })), word = await item(w, token, Object.assign(says(w, by, one, YES), { said: NO })), old = await item(w, token, says(w, by, one, YES, { ct: ct("the text before") })), yes = await item(w, token, says(w, by, one, YES)), twice = await item(w, token, says(w, by, one, YES)), turned = await item(w, token, says(w, by, one, NO)), long = await item(w, token, says(w, by, two, "a".repeat(C.PASSED_SAID + 1)));
  check(said(old) === "bad-signature", "an answer to another text under that number does not fit this one", said(old));
  check(said(forged) === "bad-signature" && said(word) === "bad-signature" && yes.status === 200 && twice.status === 200 && said(turned) === "superseded" && said(long) === "bad-signature", "an answer is the author's own signed word, sealed and short, once", [forged, word, yes, twice, turned, long].map(said));
  const heard = (await pass(w, [])).json.passed.find(p => p.id === one), kept = JSON.stringify([...w.R.stores.values()].map(s => s.list("")));
  check(heard.said === YES && signedBy(w.author, C.passedAnswerBytes(w.rt, by.id, one, sha(ct()), YES), heard.sig), "the leader hears it, under the author's signature", heard);
  check(!!heard.sha && signedBy(w.lead, C.passedItemBytes(w.rt, heard.offer, heard.id, heard.sha), heard.by || "00") && signedBy(w.author, C.passedAnswerBytes(w.rt, heard.offer, heard.id, heard.sha, heard.said), heard.sig),
    "and another of the leader's computers proves it from the row alone: their own signature the hash, the hash the answer", heard);
  check((kept.match(new RegExp(ct(), "g")) || []).length === 1 && said(await item(w, token, { id: one })) === "missing", "the answered text is erased at once, and the one still waiting is not", (kept.match(new RegExp(ct(), "g")) || []).length);
  await pass(w, [], [two]);
  check(!JSON.stringify([...w.R.stores.values()].map(s => s.list(""))).includes(ct()) && (await hello(w, w.author)).json.passed.length === 0, "one taken back is gone, text and all");

  const many = Array.from({ length: C.ADDRESSED_MAX }, () => ({ id: idOf(), offer: by.id, ct: ct("s") })), full = await pass(w, many), over = await pass(w, [{ id: idOf(), offer: by.id }]), other = await pass(w, [{ id: idOf(), offer: by2.id }]);
  check(full.status === 200 && said(over) === "recipient-full" && other.status === 200, "at most " + C.ADDRESSED_MAX + " wait for one author of a catalog, and another author's are apart", [full, over, other].map(said));

  {
    const x = await team(), authorsOf = Array.from({ length: Math.ceil(C.PASSED_ROWS / C.ADDRESSED_MAX) + 1 }, (_, i) => permission(x, { author: keyPair(), catalog: "c-many-" + i }));
    await post(x, authorsOf.map(b => ({ by: b, over: null })));
    const ids = [];
    for (const b of authorsOf.slice(0, -1)) { const put = Array.from({ length: C.ADDRESSED_MAX }, () => ({ id: idOf(), offer: b.id, ct: ct("s") })); ids.push(put[0].id); const r = await pass(x, put); if (r.status !== 200) throw new Error("the rows were not taken: " + said(r)); }
    const last = authorsOf[authorsOf.length - 1], past = await pass(x, [{ id: idOf(), offer: last.id }]), swapped = await pass(x, [{ id: idOf(), offer: last.id }], [ids[0]]);
    check(said(past) === "passed-full" && swapped.status === 200, "a team at its " + C.PASSED_ROWS + " passes one more on where the same call takes one back", [past, swapped].map(said));
  }
  {
    /* Answers nobody has read yet, as rows of the store: the team passes on past them until their own bound. */
    const x = await live(), st = [...x.w.R.stores.values()].find(s => s.get("author:" + x.by.slot)), row = () => { const id = idOf(); st.put("pass:" + id, { id, offer: hex(16), sha: sha(ct()), by: "0".repeat(128), at: x.w.R.clock.now, size: 0, said: YES, sig: "0".repeat(128), saidAt: x.w.R.clock.now }); };
    for (let i = 0; i < C.PASSED_ROWS; i++) row();
    const beside = await pass(x.w, [{ id: idOf(), offer: x.by.id }]);
    for (let i = C.PASSED_ROWS; i < C.PASSED_KEPT; i++) row();
    const past = await pass(x.w, [{ id: idOf(), offer: x.by.id }]), reads = await pass(x.w, []);
    check(beside.status === 200 && said(past) === "passed-full" && reads.status === 200, "answers kept take no place from what waits, and are bounded by themselves", [beside, past, reads].map(said));
  }
  {
    /* The team goes on under a new licence: the author's session, open since before, holds a seat on the old one, which counts for nothing here. */
    const x = await live(), id = idOf(); await pass(x.w, [{ id, offer: x.by.id }]);
    const open = (await hello(x.w, x.w.author)).json.session, before = await item(x.w, open, { id }), licence = hex(16), t = x.w.R.clock.now += 1000;
    const moved = await call(x.w, "POST", "/t/" + x.w.rt + "/grant", { json: { grant: K.grantFor(x.w.lead.pub, t, { fields: { issued: t, licence } }) } });
    const reads = await item(x.w, open, { id }), answers = await item(x.w, open, says(x.w, x.by, id, YES));
    x.w.licence = licence;
    const anew = (await hello(x.w, x.w.author)).json;
    check(before.status === 200 && moved.status === 200 && said(reads) === "seat-lapsed" && said(answers) === "seat-lapsed", "an author whose seat on the team's licence ended neither reads one nor answers it", [before, moved, reads, answers].map(said));
    check(anew.passed.length === 1 && (await item(x.w, anew.session, { id })).json.ct === ct(), "and with a seat on the new one finds it as it was", anew);
  }
  const texts = x => (JSON.stringify([...x.R.stores.values()].map(s => s.list("passct:"))).match(new RegExp(ct(), "g")) || []).length;
  const ends = {
    "the service ends the offer": x => notice(x.w, { what: "author-end", id: x.by.id }),
    "the leader stops it": x => post(x.w, []),
    "the author's seat is freed": x => notice(x.w, { what: "freed", keys: [{ key: x.w.author.pub, at: x.w.R.clock.now }] }),
    "the team is handed over": x => handover(x.w, keyPair()),
  };
  const left = {};
  for (const [name, end] of Object.entries(ends)) {
    const x = await live(); await pass(x.w, [{ id: idOf(), offer: x.by.id }]);
    const was = texts(x.w), r = await end(x);
    if (was !== 1 || r.status !== 200 || texts(x.w) !== 0) left[name] = [was, said(r), texts(x.w)];
  }
  /* Answered and not yet read by the leader: the answer outlives all that ends what waits, a taking back that met it on the way, and goes at its own end. */
  const lost = {};
  for (const [name, end] of Object.entries(Object.assign({ "the leader takes it back": (x, id) => pass(x.w, [], [id]) }, ends))) {
    const x = await live(), id = idOf(), waits = idOf(); await pass(x.w, [{ id, offer: x.by.id }, { id: waits, offer: x.by.id }]);
    const gave = await item(x.w, (await hello(x.w, x.w.author)).json.session, says(x.w, x.by, id, YES)), r = await end(x, id);
    const kept = () => [...x.w.R.stores.values()].flatMap(s => s.list("pass:")).map(([, m]) => m), at = kept().find(m => m.id === id) || {};
    x.w.R.clock.now += C.KEEP_MS - 1000; await x.w.R.ring(x.w.rt); const late = kept().length; x.w.R.clock.now += 2000; await x.w.R.ring(x.w.rt);
    if (gave.status !== 200 || r.status !== 200 || at.said !== YES || !at.sig || !at.by || at.sha !== sha(ct()) || (name !== "the leader takes it back" && late !== 1) || kept().length) lost[name] = [said(gave), said(r), at, late, kept().length];
  }
  check(!Object.keys(lost).length, "an answer given stays for the leader to its own end, whether " + ["the leader takes it back"].concat(Object.keys(ends)).join(", "), lost);
  check(!Object.keys(left).length, "the text goes at once when " + Object.keys(ends).join(", "), left);
  {
    const x = await live(), id = idOf(); await pass(x.w, [{ id, offer: x.by.id }]);
    x.w.R.clock.now += 1000; await teamFile(x.w, 2);
    await post(x.w, [{ by: permission(x.w, { epoch: 2, id: x.by.id }), over: null }]);
    const h3 = await hello(x.w, x.w.author);
    check(h3.json.passed.length === 1 && (await item(x.w, h3.json.session, { id })).json.ct === ct(), "a new team key keeps it: the permission is the same one, signed again");
    /* Thirty days on with nobody of the team calling: the object's own alarm, rung as the runtime rings it. */
    const from = x.w.R.clock.now, due = from + C.KEEP_MS;
    while (x.w.R.clock.now < due - DAY) { x.w.R.clock.now += DAY; await x.w.R.ring(x.w.rt); }
    const before = texts(x.w);
    x.w.R.clock.now = due; await x.w.R.ring(x.w.rt);
    check(before === 1 && texts(x.w) === 0, "and one nobody answered goes at thirty days, though the team is silent", [before, texts(x.w)]);
    const z = await live(); z.w.R.alarms.clear();
    const ends = (await pass(z.w, [{ id: idOf(), offer: z.by.id }])).json.passed[0].until;
    check(z.w.R.alarms.get(z.w.rt) === ends, "passing one on sets that alarm itself, whatever else had set it or not", [z.w.R.alarms.get(z.w.rt), ends]);
    const y = await live(); await pass(y.w, [{ id: idOf(), offer: y.by.id }]); y.w.R.alarms.clear(); y.w.R.clock.now += C.KEEP_MS + 1000; await list(y.w, y.w.desk);
    check(texts(y.w) === 0, "and at the team's next look, should the alarm have been missed", texts(y.w));
  }
}
console.log("\n" + (failed ? "relay-authors: " + failed + " of " + asserted + " assertions FAILED" : "relay-authors: all " + asserted + " assertions passed"));
fs.rmSync(WORK, { recursive: true, force: true });
process.exit(failed ? 1 : 0);
