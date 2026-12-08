/* The relay, relay/worker.mjs and its team object, driven in memory over relay/test/stand-ins.cjs with no Workers
 * runtime: each endpoint's success and each of its refusals, word for word as relay/test/target-contract.md writes
 * them; sessions expiring; a withdrawn key losing its session at once; a superseded blob dropped; a deletion record
 * kept 30 days and then refused; every limit; a commit judged again after the R2 write; a chain that keeps one blob;
 * nothing kept that names a path, a body or a team; a team's grant lapsing, renewed and swept; and the harness, relay/test/attacks.mjs,
 * through relay-product.
 *
 *     node tests/relay-unit.mjs        exit code is the number of failed checks, capped at 63; 78 where it did not complete
 */
import fs from "node:fs";
import { spawnSync } from "node:child_process";
import crypto from "node:crypto";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const require = createRequire(import.meta.url);
/* Where the plants make their copies of relay files (see "the plants" in main): outside the repository, so no product file is ever written. */
const WORK = fs.mkdtempSync(path.join(os.tmpdir(), "relay-unit-plants-"));
/* The floor: every leg below runs, or the file says it did not complete. */
const EXPECTED = 674; /* a4xk and its plant: + 2; a4g2's plant retired, its hold now two lines deep (doorLive and doorHeld): - 1; the withdrawn burst: + 1 (a4g7); fold 128: 648 + 3 (relay admission) + 2 (the join link key) + 3 (door person challenge cap) + 3 (the door request id); + 6 (door slots: unsent, one person, one address, an office, a late burst, the lead told) + 7 plants */

/* The sha256 of every file under relay/ and shell/relay/, by path: the plants edit copies, so the run ends with these as it began. */
function productShas() {
  const out = {};
  const walk = dir => {
    for (const e of fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true })) {
      const rel = path.join(dir, e.name);
      if (e.isDirectory()) walk(rel);
      else out[rel.split(path.sep).join("/")] = crypto.createHash("sha256").update(fs.readFileSync(path.join(ROOT, rel))).digest("hex");
    }
  };
  walk("relay");
  walk(path.join("shell", "relay"));
  return out;
}
const PRODUCT_AT_START = productShas();

/* The plants of 1168 are skipped where ETIUDA_PLANTS is off, and a skipped leg counts toward the floor. */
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

const SPKI = Buffer.from("302a300506032b6570032100", "hex");
const MIN = 60 * 1000, DAY = 24 * 60 * MIN;
const hex = n => crypto.randomBytes(n).toString("hex");
const sha = s => crypto.createHash("sha256").update(s).digest("hex");
const b64url = s => Buffer.from(s, "utf8").toString("base64url");
function keyPair(branch) {
  const p = crypto.generateKeyPairSync("ed25519");
  const pub = p.publicKey.export({ type: "spki", format: "der" }).subarray(SPKI.length).toString("hex");
  const keyId = branch ? "k-" + sha(Buffer.from(pub, "hex")).slice(0, 16) : pub;
  return { keyId, pub, privateKey: p.privateKey };
}
const signHex = (key, bytes) => crypto.sign(null, bytes, key.privateKey).toString("hex");

let W = null, C = null, B = null, S = null, K = null, WORKER = null;

function metaOf(blob, extra) {
  return Object.assign({ v: 1, id: blob.id, supersedes: blob.supersedes, epoch: blob.epoch, writer: blob.writerKeyId,
    counter: blob.counter, del: blob.deletion, sig: blob.signature, nonce: blob.nonce, place: blob.place }, extra || {});
}

async function call(R, method, p, o) {
  const opts = o || {};
  const headers = {};
  if (opts.token) headers.authorization = "Bearer " + opts.token;
  if (opts.meta) headers["etiuda-blob"] = typeof opts.meta === "string" ? opts.meta : b64url(JSON.stringify(opts.meta));
  if (opts.upgrade !== false && /\/socket$/.test(p)) headers.upgrade = "websocket";
  if (opts.length != null) headers["content-length"] = String(opts.length);
  if (opts.from) headers["cf-connecting-ip"] = opts.from;
  const body = opts.json !== undefined ? JSON.stringify(opts.json) : opts.body;
  const init = { method, headers };
  if (body !== undefined && method !== "GET") { init.body = body; init.duplex = "half"; }
  /* `opts.worker` and `opts.env` stand in for the default Worker and the relay's env: a leg that lifts a line of the Worker, or counts
     the object lookups, passes its own. */
  const res = await (opts.worker || W).fetch(new Request((opts.scheme || "https") + "://relay.test" + p, init), opts.env || R.env);
  const bytes = Buffer.from(await res.arrayBuffer());
  let json = null;
  try { json = JSON.parse(bytes.toString("utf8")); } catch { json = null; }
  const mh = res.headers.get("etiuda-blob"), lh = res.headers.get("etiuda-lapse");
  let meta = null, lapse = null;
  try { meta = mh ? JSON.parse(Buffer.from(mh, "base64url").toString("utf8")) : null; } catch { meta = null; }
  try { lapse = lh ? JSON.parse(Buffer.from(lh, "base64url").toString("utf8")) : null; } catch { lapse = null; }
  return { status: res.status, json, bytes, meta, lapse, socket: res.headers.get("x-stand-in-socket") };
}

const refused = (r, reason) => !!r && r.status >= 400 && r.status < 500 && !!r.json && r.json.error === reason
  && r.json.said === B.REASONS[reason]
  && (Object.keys(r.json).sort().join() === "error,said"
    || (reason === "replay-counter" && typeof r.json.floor === "number" && Object.keys(r.json).sort().join() === "error,floor,said")
    || (reason === "withdrawn" && Array.isArray(r.json.desks) && Object.keys(r.json).sort().join() === "desks,error,said"))
  && !r.meta && !r.socket;

/* The relay's env with the test root its team objects accept a grant under, and a create's body carrying a grant of that root. */
const relayEnv = o => S.relayEnv(Object.assign({ roots: K.ROOTS }, o || {}));
const createBody = (rt, lead, t, o) => K.createBody(rt, lead, t, bytes => signHex(lead, bytes), o);

/* A team with its lead, and two desks enrolled, each by its branch id, the one spelling a desk takes. */
async function world(opts) {
  const R = (opts && opts.R) || relayEnv(opts);
  const w = { R, rt: hex(16), lead: keyPair(false), desk: keyPair(true), other: keyPair(true), rev: 0, devs: [] };
  w.deskId = "k-" + hex(8);
  w.otherId = "k-" + hex(8);
  const made = await create(w, w.lead, R.clock.now);
  if (made.status !== 200) throw new Error("the team was not made: " + JSON.stringify(made.json));
  w.devs = [{ id: w.desk.keyId, pub: w.desk.pub, desk: w.deskId }, { id: w.other.keyId, pub: w.other.pub, desk: w.otherId }];
  const enrolled = await devices(w, w.devs);
  if (enrolled.status !== 200) throw new Error("the desks were not enrolled: " + JSON.stringify(enrolled.json));
  return w;
}
function create(w, lead, t, extra) {
  return call(w.R, "POST", "/relay/v1/teams", { json: createBody(w.rt, lead, t, { extra }) });
}
function devices(w, keys, o) {
  const opts = o || {};
  const rev = opts.rev != null ? opts.rev : w.rev + 1;
  const t = opts.t != null ? opts.t : w.R.clock.now;
  const signer = opts.signer || w.lead;
  const sig = signHex(signer, C.devicesBytes(w.rt, rev, t, keys));
  return call(w.R, "POST", "/relay/v1/t/" + w.rt + "/devices", { json: { keys, rev, t, sig } }).then(r => {
    if (r.status === 200) w.rev = rev;
    return r;
  });
}
function invites(w, add, drop, o) {
  const opts = o || {};
  const t = opts.t != null ? opts.t : w.R.clock.now;
  const sig = signHex(opts.signer || w.lead, C.invitesBytes(w.rt, t, add, drop, undefined, opts.dropDoor));
  const json = { add, drop, t, sig };
  if (opts.dropDoor !== undefined) json.dropDoor = opts.dropDoor;
  return call(w.R, "POST", "/relay/v1/t/" + w.rt + "/invites", { json });
}
async function challenge(w, rt) {
  const r = await call(w.R, "POST", "/relay/v1/t/" + (rt || w.rt) + "/hello", { json: {} });
  return r.status === 200 ? r.json.challenge : null;
}
const seatOf = (w, pub) => K.certFor(pub, hex(16), Math.max(1, w && w.R && w.R.clock ? w.R.clock.now : 0), C.CERT_SPAN_MS);
async function helloAs(w, key, o) {
  const opts = o || {};
  const rt = opts.rt || w.rt;
  const nonce = opts.nonce || await challenge(w, rt);
  const sig = opts.sig !== undefined ? opts.sig : signHex(opts.signer || key, C.helloBytes(opts.signedRt || rt, nonce, key.keyId));
  const body = { challenge: nonce, key: key.keyId, sig };
  if (!opts.omitPub) body.pub = opts.pub || key.pub;
  if (opts.seat !== undefined) { if (opts.seat !== null) body.seat = opts.seat; }
  else if (!opts.omitPub && !(w.lead && key.keyId === w.lead.keyId)) body.seat = seatOf(w, body.pub);
  return call(w.R, "POST", "/relay/v1/t/" + rt + "/session", { json: body });
}
async function tokenHello(w, inv, token, nonce, key, o) {
  const opts = o || {};
  const n = nonce || await challenge(w);
  const who = key || keyPair(true);
  const body = { challenge: n, invite: token, inv, key: who.keyId, pub: who.pub,
    sig: signHex(who, C.helloBytes(w.rt, n, who.keyId)),
    seat: opts.seat !== undefined ? opts.seat : seatOf(w, who.pub) };
  if (body.seat === null) delete body.seat;
  if (opts.lead !== undefined) body.lead = opts.lead;
  return call(w.R, "POST", "/relay/v1/t/" + w.rt + "/session", { json: body });
}
async function sessionOf(w, key) {
  const r = await helloAs(w, key);
  if (r.status !== 200) throw new Error("no session: " + JSON.stringify(r.json));
  return r.json.session;
}
function sealAs(w, writer, p, counter, extra) {
  const place = writer === w.lead ? "root" : writer === w.other ? "desk:" + w.otherId : "desk:" + w.deskId;
  return B.seal(Object.assign({ relayTeamId: w.rt, epoch: 1, teamKey: w.teamKey || (w.teamKey = crypto.randomBytes(32)),
    writer: { keyId: writer.keyId, privateKey: writer.privateKey }, path: p, body: "body " + counter, counter, place, kind: "file" },
    extra || {}));
}
function put(w, token, blob, o) {
  const opts = o || {};
  return call(w.R, "PUT", "/relay/v1/t/" + w.rt + "/b/" + (opts.pathId || blob.id),
    { token, meta: opts.meta || metaOf(blob, opts.extra), body: opts.body || blob.ciphertext, length: opts.length });
}
const since = (w, token, n) => call(w.R, "GET", "/relay/v1/t/" + w.rt + "/since/" + (n || 0), { token });
const getBlob = (w, token, id) => call(w.R, "GET", "/relay/v1/t/" + w.rt + "/b/" + id, { token });
const socket = (w, token, o) => call(w.R, "GET", "/relay/v1/t/" + w.rt + "/socket", Object.assign({ token }, o || {}));
const dumpText = w => JSON.stringify(w.R.stores.get(w.rt).dump());
/* An upload whose object the bucket writes and whose request then dies with its object, before any catch can run: the write
   never answers and the object restarts. Answers the object's name, or null where the upload was answered before its write. */
async function diedAfterWrite(w, token, blob) {
  const bucket = w.R.bucket, real = bucket.put;
  let landed = null;
  const wrote = new Promise(r => { landed = r; });
  bucket.put = async (key, value) => { bucket.objects.set(key, Buffer.from(value)); landed(key); return new Promise(() => {}); };
  const answered = put(w, token, blob).then(() => null, () => null);
  const obj = await Promise.race([wrote, answered]);
  bucket.put = real;
  w.R.restart();
  return obj;
}
const sessionRemoved = (w, keyId) => w.R.stores.get(w.rt).list("ses:").some(([, s]) => !!(s && s.removed === true && s.key === keyId));
/* How many times the signature primitive runs during one call. Restored before the next check. */
async function withVerifyCount(fn) {
  const real = crypto.verify;
  let n = 0;
  crypto.verify = function () { n += 1; return real.apply(this, arguments); };
  try {
    const r = await fn();
    return { n, r };
  } finally { crypto.verify = real; }
}
const sent = (w, id) => { const ws = w.R.hubs.get(w.rt).byId(id); return ws ? ws.sent.map(m => JSON.parse(m)) : null; };
const wsOf = (w, id) => { for (const hub of w.R.hubs.values()) { const f = hub.open.concat([]).find(s => s.id === id); if (f) return f; } return null; };

async function main() {
  try {
    B = require(path.join(ROOT, "shell", "relay", "blob.cjs"));
    C = require(path.join(ROOT, "relay", "core.cjs"));
    S = require(path.join(ROOT, "relay", "test", "stand-ins.cjs"));
    K = require(path.join(ROOT, "relay", "test", "grant-kit.cjs"));
    WORKER = await import(pathToFileURL(path.join(ROOT, "relay", "worker.mjs")).href);
    W = WORKER.routeWith(K.ROOTS, env => env.NOW());
  } catch (e) { check(false, "0a the relay's modules load - " + e.message); return; }

  /* ---- 979: the Worker answers under the one prefix its configuration names, and under nothing else ---- */
  {
    const rt = hex(16), lead = keyPair(false), body = createBody(rt, lead, 0);
    const made = r => r.status === 200 && !!r.json && r.json.rt === rt;
    const gone = r => r.status === 404 && refused(r, "missing");
    const down = r => r.status === 503 && !!r.json && r.json.error === "unavailable" && r.json.said === "The relay could not answer that."
      && Object.keys(r.json).sort().join() === "error,said";
    async function both(envPrefix) {
      const R = relayEnv();
      if (envPrefix !== undefined) R.env.API_PREFIX = envPrefix;
      const prod = await call(R, "POST", "/relay/v1/teams", { json: body });
      const asked = R.asked.length;
      const staging = await call(R, "POST", "/relay-staging/v1/teams", { json: body });
      return { prod, staging, asked, after: R.asked.length };
    }
    const staged = await both("/relay-staging/v1/");
    check(gone(staged.prod) && staged.asked === 0 && made(staged.staging),
      "979i with API_PREFIX /relay-staging/v1/ a teams POST on that path is made, and one on /relay/v1/ is missing and wakes no object: "
      + staged.prod.status + " " + staged.staging.status + " asked " + staged.asked);
    const plain = await both(undefined);
    check(made(plain.prod) && gone(plain.staging) && plain.after === plain.asked,
      "979j with no API_PREFIX a teams POST on /relay/v1/ is made, and one on /relay-staging/v1/ is missing: "
      + plain.prod.status + " " + plain.staging.status);
    const badValues = ["relay-staging/v1/", "/relay-staging/v1", "/relay/../v1/"];
    const badDetail = [];
    let badOk = true;
    for (const bad of badValues) {
      const row = await both(bad);
      const ok = down(row.prod) && down(row.staging) && row.after === 0;
      if (!ok) badOk = false;
      badDetail.push(bad + " " + row.prod.status + "/" + row.staging.status + " asked " + row.after);
    }
    check(badOk, "979k a prefix with no leading slash, no trailing slash, or a .. is unavailable on both paths and wakes no object: " + badDetail.join("; "));
    const toml = fs.readFileSync(path.join(ROOT, "relay", "wrangler.toml"), "utf8");
    const marker = "\n[env.staging]\n";
    const at = toml.indexOf(marker);
    const top = at < 0 ? toml : toml.slice(0, at);
    const staging = at < 0 ? "" : toml.slice(at + marker.length);
    const has = (text, re) => re.test(text);
    const liveRoute = /pattern = "etiuda\.dev\/relay\/v1\/\*"/;
    const stagingRoute = /pattern = "etiuda\.dev\/relay-staging\/v1\/\*"/;
    check(at >= 0 && toml.indexOf(marker, at + marker.length) < 0 && !/\[env\.production/.test(toml)
      && has(top, /^name = "etiuda-relay-staging"$/m) && has(top, liveRoute) && !has(top, stagingRoute) && !/^API_PREFIX = /m.test(top)
      && has(top, /^bucket_name = "etiuda-relay-staging"$/m) && has(top, /^jurisdiction = "eu"$/m)
      && has(top, /\[\[durable_objects\.bindings\]\]/) && has(top, /^class_name = "RelayTeam"$/m)
      && has(top, /\[\[migrations\]\]/) && has(top, /new_sqlite_classes = \["RelayTeam"\]/)
      && has(staging, /^name = "etiuda-relay-next"$/m) && has(staging, stagingRoute) && !has(staging, liveRoute)
      && has(staging, /^API_PREFIX = "\/relay-staging\/v1\/"$/m)
      && has(staging, /^bucket_name = "etiuda-relay-next"$/m) && has(staging, /^jurisdiction = "eu"$/m)
      && has(staging, /\[\[env\.staging\.durable_objects\.bindings\]\]/) && has(staging, /^class_name = "RelayTeam"$/m)
      && has(staging, /\[\[env\.staging\.migrations\]\]/) && has(staging, /new_sqlite_classes = \["RelayTeam"\]/)
      && has(staging, /wrangler deploy --env staging/) && has(staging, /chief of staff/)
      && !/REVOKED/.test(top) && has(staging, /^# REVOKED, the root-signed list of revoked service keys: the chief of staff sets it at deploy\.$/m)
      && !/^REVOKED\s*=/m.test(toml),
      "979l the top of relay/wrangler.toml is the live Worker etiuda-relay-staging, its route etiuda.dev/relay/v1/*, its eu bucket and Durable Object, with no API_PREFIX, and [env.staging] names etiuda-relay-next, the route etiuda.dev/relay-staging/v1/*, the prefix, the eu bucket etiuda-relay-next and its Durable Object, and says it is deployed only by wrangler deploy --env staging, by a chief of staff, and REVOKED is named only as a comment the chief of staff sets at deploy, with no value");
    /* Workers Logs on staging alone (Claude alpha, 2026-11-15): staging keeps the relay's own console lines, the migration's count among
       them, with no per-request invocation record; the live block keeps its logs off, a production and privacy question. Each table
       is read with comments stripped, and an inline observability, logs or traces key anywhere counts against it. */
    const sameT = (a, b) => JSON.stringify(a) === JSON.stringify(b);
    const tablesOf = text => {
      const out = new Map([["", []]]);
      let cur = "";
      for (const raw of text.split(/\r?\n/)) {
        const line = raw.replace(/#.*$/, "").trim();
        if (!line) continue;
        const h = /^\[\[?([^\]]+)\]\]?$/.exec(line);
        if (h) { cur = h[1].trim(); if (!out.has(cur)) out.set(cur, []); continue; }
        out.get(cur).push(line.replace(/\s+/g, " "));
      }
      return out;
    };
    const logsHeld = text => {
      const t = tablesOf(text);
      const obs = [...t.keys()].filter(k => /(^|\.)(observability|logs|traces)(\.|$)/.test(k)).sort();
      const inline = [...t.values()].some(lines => lines.some(l => /^(observability|logs|traces)\b/.test(l)));
      return sameT(obs, ["env.staging.observability", "env.staging.observability.logs", "observability"]) && !inline
        && sameT(t.get("observability"), ["enabled = false"]) && sameT(t.get("env.staging.observability"), ["enabled = true"])
        && sameT(t.get("env.staging.observability.logs"), ["invocation_logs = false"]);
    };
    const logsControl = !logsHeld(toml + "\n[observability.logs]\nenabled = true\n") && !logsHeld(toml.replace("invocation_logs = false", "invocation_logs = true"))
      && !logsHeld(toml + "\n[env.staging.observability.traces]\nenabled = true\n");
    check(logsHeld(toml) && logsControl,
      "979m relay/wrangler.toml keeps the live Worker's logs off ([observability] enabled = false and nothing else, no logs table) and turns"
      + " Workers Logs on for env.staging alone, its one setting enabled = true with invocation_logs = false; the leg refuses a logs table on"
      + " the live block, invocation records on staging, and traces on staging");
  }

  /* ---- 1: the bytes and the routes ---- */
  {
    const rt = hex(16), n = hex(16);
    const hello = C.helloBytes(rt, n, "k-abc").toString("utf8");
    const made = C.createBytes(rt, "lead-1", 5).toString("utf8");
    const devs = C.devicesBytes(rt, 3, 7, [{ pub: "b", id: "a", desk: "c" }]).toString("utf8");
    const invs = C.invitesBytes(rt, 9, [{ id: "x", hash: "y" }], ["z"]).toString("utf8");
    const labels = ["etiuda-relay-create\n", "etiuda-relay-devices\n", "etiuda-relay-invites\n", "etiuda-relay-hello\n",
      B.UPLOAD_PREFIX, "etiuda-relay-head\n", "etiuda-desk-branch\n"];
    const prefixFree = labels.every((a, i) => labels.every((b, j) => i === j || !b.startsWith(a)));
    check(hello === "etiuda-relay-hello\n" + rt + "\n" + n + "\nk-abc\n" && made === "etiuda-relay-create\n" + rt + "\nlead-1\n5"
      && devs === "etiuda-relay-devices\n" + rt + "\n3\n7\n" + '[{"desk":"c","id":"a","pub":"b"}]'
      && invs === "etiuda-relay-invites\n" + rt + "\n9\n" + '{"add":[{"hash":"y","id":"x"}],"drop":["z"]}' && prefixFree,
    "1a the hello is the contract's four lines, create, devices and invites the protocol's, the JSON canonical, and no label a prefix of another or of the upload, head or desk-file prefix");
    const w = await world();
    const routes = await Promise.all([
      call(w.R, "GET", "/relay/v1/t/" + w.rt + "/nowhere"), call(w.R, "GET", "/relay/v2/teams"),
      call(w.R, "GET", "/relay/v1/t/" + w.rt + "/since/0?x=1"), call(w.R, "GET", "/relay/v1/t/" + w.rt + "/since/0", { scheme: "http" }),
      call(w.R, "GET", "/relay/v1/t/" + w.rt + "/hello"), call(w.R, "DELETE", "/relay/v1/t/" + w.rt + "/b/" + hex(16)),
      call(w.R, "GET", "/relay/v1/teams")]);
    check(routes.every(r => r.status === 404 && refused(r, "missing")),
      "1b an unknown path, another version, a query, plain http and a wrong method are each missing: " + routes.map(r => r.status).join(","));
    check(w.R.asked.length > 0 && w.R.asked.every(j => j === "eu"), "1c every team object is asked of the EU jurisdiction: " + JSON.stringify([...new Set(w.R.asked)]));
  }

  /* ---- 2: create ---- */
  {
    const w = await world();
    const text = dumpText(w);
    const team = w.R.stores.get(w.rt).get("team");
    check(!!team && team.rt === w.rt && team.lead.keyId === w.lead.keyId && team.lead.pub === w.lead.pub
      && Object.keys(team).sort().join() === "epoch,lead,made,paid,rt,secret,until" && /^[0-9a-f]{16}$/.test(team.made),
      "2a a lead makes its team, and the object keeps its id, the lead's key, the epoch floor, the grant's until and paid, the copy's stamp and the team's secret");
    const v = { R: relayEnv(), rt: hex(16), lead: keyPair(false) };
    const marker = "TeamName" + hex(4);
    const named = await create(v, v.lead, 0, { name: marker, teamId: marker });
    check(named.status === 200 && named.json.rt === v.rt && dumpText(v).indexOf(marker) < 0 && text.indexOf("TeamName") < 0,
      "2b a name or a team id sent beside the create is never kept");
    const x = { R: relayEnv(), rt: hex(16), lead: keyPair(false) };
    const forged = await call(x.R, "POST", "/relay/v1/teams", { json: K.createBody(x.rt, x.lead, 0, bytes => signHex(keyPair(false), bytes)) });
    check(refused(forged, "bad-signature") && (x.R.stores.get(x.rt) || S.memoryStore()).get("team") === undefined,
      "2c a create signed by another key is refused, and nothing is kept");
    const late = await create(x, x.lead, -5 * MIN - 1), early = await create(x, x.lead, 5 * MIN + 1);
    check(refused(late, "nonce-stale") && refused(early, "nonce-stale"), "2d a create more than 5 minutes off the relay's clock either way is refused");
    const thief = keyPair(false);
    const taken = await create(w, thief, w.R.clock.now);
    const still = await devices(w, w.devs.slice(0, 1));
    const thiefCall = await devices(w, [], { signer: thief, rev: 50 });
    check(refused(taken, "not-enrolled") && still.status === 200 && refused(thiefCall, "bad-signature"),
      "2e another lead's create of a team already made is refused, and the first lead still holds it");
    const again = await create(w, w.lead, w.R.clock.now);
    const kept = w.R.stores.get(w.rt).get("dev:" + w.desk.keyId);
    check(again.status === 200 && !!kept, "2f the same create sent again answers as before and leaves the team as it was");
    const shapes = await Promise.all([
      call(x.R, "POST", "/relay/v1/teams", { json: { rt: "short", lead: { keyId: x.lead.keyId, pub: x.lead.pub }, t: 0, sig: "00" } }),
      call(x.R, "POST", "/relay/v1/teams", { body: "{not json" }),
      call(x.R, "POST", "/relay/v1/teams", { json: { rt: x.rt, lead: { keyId: x.lead.keyId, pub: "zz" }, t: 0, sig: "00" } })]);
    check(shapes.every(r => refused(r, "bad-signature")), "2g a create that is not well formed is refused as a signature that does not hold");
    const huge = await call(x.R, "POST", "/relay/v1/teams", { json: { rt: x.rt, pad: "x".repeat(300 * 1024) } });
    const hugeDevs = await call(w.R, "POST", "/relay/v1/t/" + w.rt + "/devices", { json: { keys: [], pad: "x".repeat(300 * 1024) } });
    check(refused(huge, "blob-size") && refused(hugeDevs, "blob-size"), "2h a request body over 256 KB is refused as larger than the relay accepts");
  }

  /* ---- 3: devices ---- */
  {
    const w = await world();
    const a = await helloAs(w, w.desk), b = await helloAs(w, w.other);
    check(a.status === 200 && b.status === 200 && w.rev === 1, "3a the lead enrols two desks, one by its branch id and one by its public key, and each then makes a hello");
    const bySelf = await devices(w, w.devs, { signer: w.desk });
    check(refused(bySelf, "bad-signature"), "3b an enrolled set signed by a desk is refused");
    const stale = await devices(w, w.devs, { t: w.R.clock.now - 5 * MIN - 1 });
    check(refused(stale, "nonce-stale"), "3c an enrolled set more than 5 minutes old is refused");
    const same = await devices(w, w.devs, { rev: 1 }), lower = await devices(w, w.devs, { rev: 0 });
    check(refused(same, "replay-rev") && refused(lower, "replay-rev"), "3d an enrolled set at or below the last rev is refused");
    const odd = keyPair(false);
    const bad = await Promise.all([
      devices(w, [{ id: "k-" + hex(8), pub: odd.pub, desk: "k-" + hex(8) }]),
      devices(w, [{ id: w.lead.keyId, pub: w.lead.pub, desk: "k-" + hex(8) }]),
      devices(w, [w.devs[0], w.devs[0]]),
      devices(w, [{ id: odd.keyId, pub: odd.pub, desk: "Desk One" }])]);
    check(bad.every(r => refused(r, "bad-signature")) && w.rev === 1,
      "3e a key whose id is neither its public key nor its branch id, the lead's own key, a key twice or a desk id out of shape is refused");
    const many = [];
    for (let i = 0; i < 1001; i++) { const k = keyPair(true); many.push({ id: k.keyId, pub: k.pub, desk: "k-" + i.toString(16).padStart(6, "0") }); }
    const full = await devices(w, many);
    check(refused(full, "team-size") && w.rev === 1, "3f more than 1000 enrolled keys are refused");
    const devStale = await withVerifyCount(() => call(w.R, "POST", "/relay/v1/t/" + w.rt + "/devices", { json: {
      keys: w.devs, rev: w.rev + 1, t: w.R.clock.now - 5 * MIN - 1, sig: "ab".repeat(64) } }));
    check(refused(devStale.r, "nonce-stale") && devStale.n === 0,
      "934h a devices call more than 5 minutes old, signed with garbage, is refused nonce-stale and the signature is not checked: "
      + (devStale.r.json && devStale.r.json.error) + ", verify " + devStale.n);
    const unsignedRev = await call(w.R, "POST", "/relay/v1/t/" + w.rt + "/devices", { json: {
      keys: w.devs, rev: w.rev, t: w.R.clock.now, sig: "ab".repeat(64) } });
    check(refused(unsignedRev, "bad-signature"),
      "936c a devices call at the stored rev, signed with garbage, is a bad signature: "
      + (unsignedRev.json && unsignedRev.json.error));

    const lead = await sessionOf(w, w.lead), deskS = a.json.session, otherS = b.json.session;
    const up = await put(w, lead, sealAs(w, w.lead, "guide.ec", 1));
    const sub = await socket(w, deskS);
    const subOther = await socket(w, otherS);
    const ws = wsOf(w, sub.socket);
    const gone = await devices(w, w.devs.slice(1));
    const reads = await Promise.all([since(w, deskS), getBlob(w, deskS, up.json.id), socket(w, deskS),
      put(w, deskS, sealAs(w, w.desk, "desks/" + w.deskId + "/join.json", 1))]);
    const again = await helloAs(w, w.desk);
    const otherStill = await since(w, otherS);
    check(gone.status === 200 && reads.every(r => refused(r, "removed")) && refused(again, "removed") && otherStill.status === 200,
      "3g a withdrawn key's open session answers removed at once for the list, a blob, the socket and an upload, its new hello is removed, and the other desk is still served");
    check(!!ws && !!ws.closed && ws.closed.code === 4403 && !wsOf(w, sub.socket) && !!wsOf(w, subOther.socket),
      "3h a withdrawn key's socket is closed at once, and the other desk's stays open");
    const nobody = { R: w.R, rt: hex(16), lead: w.lead, rev: 0 };
    const noTeam = await Promise.all([devices(nobody, w.devs), invites(nobody, [{ id: hex(16), hash: sha(hex(32)) }], []),
      helloAs(nobody, w.lead, { nonce: hex(16) })]);
    check(noTeam.every(r => refused(r, "not-enrolled")), "3j an enrolled set, invitations or a session for a team never made is refused");
    const back = await devices(w, w.devs);
    const fresh = await helloAs(w, w.desk);
    const old = await since(w, deskS);
    check(back.status === 200 && fresh.status === 200 && refused(old, "no-hello") && !sessionRemoved(w, w.desk.keyId),
      "3i a key enrolled again opens a new session, and the session it held when withdrawn does not stay");
  }

  /* ---- 4: invites ---- */
  {
    const w = await world();
    const token = hex(32), id = hex(16);
    const added = await invites(w, [{ id, hash: sha(token) }], []);
    const opened = await tokenHello(w, id, token);
    check(added.status === 200 && opened.status === 200 && /^[0-9a-f]{64}$/.test(opened.json.session) && dumpText(w).indexOf(token) < 0,
      "4a the lead adds an invitation by its token's sha256, the token opens a session, and the token itself is kept nowhere");
    const forged = await invites(w, [{ id: hex(16), hash: sha(hex(32)) }], [], { signer: w.desk });
    check(refused(forged, "bad-signature"), "4b invitations signed by a desk are refused");
    const stale = await invites(w, [{ id: hex(16), hash: sha(hex(32)) }], [], { t: w.R.clock.now - 5 * MIN - 1 });
    check(refused(stale, "nonce-stale"), "4c invitations more than 5 minutes old are refused");
    const invStale = await withVerifyCount(() => call(w.R, "POST", "/relay/v1/t/" + w.rt + "/invites", { json: {
      add: [{ id: hex(16), hash: sha(hex(32)) }], drop: [], t: w.R.clock.now - 5 * MIN - 1, sig: "ab".repeat(64) } }));
    check(refused(invStale.r, "nonce-stale") && invStale.n === 0,
      "934i an invitations call more than 5 minutes old, signed with garbage, is refused nonce-stale and the signature is not checked: "
      + (invStale.r.json && invStale.r.json.error) + ", verify " + invStale.n);
    const unsignedW = await world();
    const addUnsigned = [{ id: hex(16), hash: sha(hex(32)) }];
    const tUnsigned = unsignedW.R.clock.now;
    const storedUnsigned = await invites(unsignedW, addUnsigned, [], { t: tUnsigned });
    const replayUnsigned = await call(unsignedW.R, "POST", "/relay/v1/t/" + unsignedW.rt + "/invites", { json: {
      add: addUnsigned, drop: [], t: tUnsigned, sig: "ab".repeat(64) } });
    check(storedUnsigned.status === 200 && refused(replayUnsigned, "bad-signature"),
      "936e an invitations call already stored, sent again with a garbage signature, is a bad signature: "
      + (replayUnsigned.json && replayUnsigned.json.error));
    const add2 = [{ id: hex(16), hash: sha(hex(32)) }];
    const first = await invites(w, add2, []);
    const replayed = await invites(w, add2, []);
    const sameMs = await invites(w, [{ id: hex(16), hash: sha(hex(32)) }], []);
    check(first.status === 200 && refused(replayed, "replay-counter") && sameMs.status === 200,
      "4d the same invitations call sent twice is refused the second time, and another call in the same millisecond is taken");
    w.R.clock.now += 6 * MIN;
    const late = await call(w.R, "POST", "/relay/v1/t/" + w.rt + "/invites", { json: { add: add2, drop: [], t: 0,
      sig: signHex(w.lead, C.invitesBytes(w.rt, 0, add2, [])) } });
    check(refused(late, "nonce-stale"), "4e that call replayed once its 5 minutes have passed is still refused");
    const lots = [];
    for (let i = 0; i < 198; i++) lots.push({ id: hex(16), hash: sha(hex(32)) });
    const to200 = await invites(w, lots, []);
    const over = await invites(w, [{ id: hex(16), hash: sha(hex(32)) }], []);
    check(to200.status === 200 && refused(over, "team-size"), "4f two hundred live invitations are kept and the next is refused");
    const t2 = hex(32), id2 = hex(16);
    await invites(w, [{ id: id2, hash: sha(t2) }], lots.slice(0, 1).map(x => x.id));
    const s2 = await tokenHello(w, id2, t2);
    const sub = await socket(w, s2.json.session);
    const dropped = await invites(w, [], [id2]);
    const after = await since(w, s2.json.session);
    const reopen = await tokenHello(w, id2, t2);
    check(dropped.status === 200 && refused(sub, "not-enrolled") && refused(after, "no-hello") && refused(reopen, "token-spent"),
      "4g a dropped invitation's session ends, no socket opened before admission, and its token opens nothing, refused as spent since it was used (F9)");
    const shapes = await Promise.all([invites(w, [{ id: hex(16), hash: "abc" }], []), invites(w, [{ id: "x", hash: sha("a") }], []),
      invites(w, [], ["nothex"])]);
    check(shapes.every(r => refused(r, "bad-signature")), "4h an invitation or a drop out of shape is refused");
  }

  /* ---- 934 sockets, a paged prune and spent markers kept out of the scans ---- */
  {
    const w = await world();
    const deskS = await sessionOf(w, w.desk);
    const first = await socket(w, deskS);
    const ws1 = wsOf(w, first.socket);
    const second = await socket(w, deskS);
    const ws2 = wsOf(w, second.socket);
    check(!!ws1 && !!ws1.closed && ws1.closed.code === 4400 && ws1.closed.reason === "replaced" && !!ws2 && !ws2.closed,
      "934l a second socket on one session closes the first, reason replaced: "
      + (ws1 && ws1.closed ? ws1.closed.code + " " + ws1.closed.reason : "open"));
    const live = await socket(w, await sessionOf(w, w.other));
    const big = wsOf(w, live.socket);
    await w.R.object(w.rt).webSocketMessage(big, "x".repeat(257));
    check(!!big && !!big.closed && big.closed.code === 4400 && big.sent.length === 0,
      "934m a frame of 257 bytes closes the socket before it is parsed: " + (big && big.closed && big.closed.code) + ", sent " + (big && big.sent.length));
    const who = await sessionOf(w, w.lead);
    const sub = await socket(w, who);
    const heldWs = wsOf(w, sub.socket);
    w.R.clock.now = C.SESSION_MS + 1;
    const rang = await w.R.ring(w.rt);
    check(rang === true && !!heldWs && !!heldWs.closed && heldWs.closed.code === 4401,
      "934n the alarm closes a socket whose session has ended: rang " + rang + ", code " + (heldWs && heldWs.closed && heldWs.closed.code));
    const box = w.R.stores.get(w.rt);
    const future = String(10 * DAY).padStart(16, "0");
    for (let i = 0; i < 10000; i++) box.put("kx:" + future + ":" + i.toString(16).padStart(32, "0"), "tomb");
    let kxRows = 0;
    const realList = box.list.bind(box);
    box.list = (prefix, opts) => {
      const rows = realList(prefix, opts);
      if (prefix === "kx:") kxRows += rows.length;
      return rows;
    };
    await since(w, await sessionOf(w, w.lead));
    check(kxRows === 256, "934o prune over 10000 future kx rows reads one page: " + kxRows);
    const m = await world();
    const mb = m.R.stores.get(m.rt);
    for (let i = 0; i < 1000; i++) mb.put("inv:" + i.toString(16).padStart(32, "0"), { spent: true });
    await since(m, await sessionOf(m, m.lead));
    let markerRows = 0;
    const bare = v => !!(v && v.spent === true && v.spentAt === undefined && v.hash === undefined);
    const real2 = mb.list.bind(mb), realGet = mb.get.bind(mb);
    mb.list = (prefix, opts) => {
      const rows = real2(prefix, opts);
      if (prefix === "inv:" || prefix === "sp:") markerRows += rows.filter(([, v]) => bare(v)).length;
      return rows;
    };
    mb.get = k => {
      const v = realGet(k);
      if (typeof k === "string" && k.indexOf("sp:") === 0 && bare(v)) markerRows += 1;
      return v;
    };
    await invites(m, [{ id: hex(16), hash: sha(hex(32)) }], []);
    await call(m.R, "GET", "/relay/v1/t/" + m.rt + "/states", { token: await sessionOf(m, m.lead) });
    await helloAs(m, keyPair(true));
    check(markerRows === 0, "934q invites, states and a key hello read none of a thousand spent markers: " + markerRows);
  }

  /* ---- 5: challenges ---- */
  {
    const w = await world();
    w.R.clock.now = 1000;
    const bare = w.R.stores.get(w.rt).get("team");
    delete bare.secret;
    w.R.stores.get(w.rt).put("team", bare);
    const r = await call(w.R, "POST", "/relay/v1/t/" + w.rt + "/hello", { json: {} });
    const secret = (w.R.stores.get(w.rt).get("team") || {}).secret;
    const second = await call(w.R, "POST", "/relay/v1/t/" + w.rt + "/hello", { json: {} });
    check(r.status === 200 && /^[0-9a-f]{32}$/.test(r.json.challenge) && r.json.until === 1000 + 5 * MIN
      && Object.keys(r.json).sort().join() === "challenge,until" && w.R.stores.get(w.rt).list("ch:").length === 0
      && /^[0-9a-f]{64}$/.test(secret) && (w.R.stores.get(w.rt).get("team") || {}).secret === secret && second.status === 200,
      "5a a challenge is 32 hex characters, living 5 minutes, not kept as a ch: row, and a team with no secret is given one once");
    const nobody = hex(16);
    const none = await call(w.R, "POST", "/relay/v1/t/" + nobody + "/hello", { json: {} });
    const keptNothing = !w.R.stores.get(nobody) || w.R.stores.get(nobody).dump().length === 0;
    check(refused(none, "not-enrolled") && keptNothing, "5b a challenge for a team never made is refused, and nothing is kept for it");
    const firstNonce = await challenge(w);
    for (let i = 0; i < 1000; i++) await challenge(w);
    const opened = await helloAs(w, w.desk, { nonce: firstNonce });
    const box = w.R.stores.get(w.rt);
    box.put("ch:" + "ab".repeat(16), { at: 1, n: 1 });
    await since(w, opened.json && opened.json.session);
    check(opened.status === 200 && box.list("ch:").length === 0,
      "5c the stored challenge cap is gone: a stranger's thousand challenge requests leave the first challenge able to open a session, and a left-over ch: row is dropped at the next prune: "
      + opened.status + " " + (opened.json && opened.json.error));
    const n = await challenge(w);
    const flipped = n.slice(0, -1) + (n.endsWith("0") ? "1" : "0");
    const forged = await helloAs(w, w.desk, { nonce: flipped });
    const honest = await helloAs(w, w.desk, { nonce: n });
    check(refused(forged, "hello-replay") && honest.status === 200,
      "5d a challenge whose mac does not hold is refused, and the challenge itself still opens: " + (forged.json && forged.json.error));
  }

  /* ---- 6: a session by key ---- */
  {
    const w = await world();
    w.R.clock.now = 7000;
    const s = await helloAs(w, w.desk);
    check(s.status === 200 && /^[0-9a-f]{64}$/.test(s.json.session) && s.json.until === 7000 + 30 * MIN
      && dumpText(w).indexOf(s.json.session) < 0 && !!w.R.stores.get(w.rt).get("ses:" + sha(s.json.session)),
      "6a a desk's signed hello opens a session of 30 minutes, kept by its sha256 alone");
    const unknown = await helloAs(w, w.desk, { nonce: hex(16) });
    const n = await challenge(w);
    const once = await helloAs(w, w.desk, { nonce: n }), twice = await helloAs(w, w.desk, { nonce: n });
    check(refused(unknown, "hello-replay") && once.status === 200 && refused(twice, "hello-replay"),
      "6b a challenge the relay never issued, or one already used, is refused");
    const n5 = await challenge(w);
    w.R.clock.now += 5 * MIN;
    const at5 = await helloAs(w, w.desk, { nonce: n5 });
    const n6 = await challenge(w);
    w.R.clock.now += 5 * MIN + 1;
    const past = await helloAs(w, w.desk, { nonce: n6 });
    check(at5.status === 200 && refused(past, "nonce-stale"), "6c a challenge opens a session at 5 minutes and is refused one millisecond later");
    const stranger = keyPair(true);
    const notOn = await helloAs(w, stranger);
    check(refused(notOn, "not-enrolled"), "6d a hello by a key never enrolled is refused");
    const n7 = await challenge(w);
    const forged = await helloAs(w, w.desk, { nonce: n7, signer: w.other });
    const honest = await helloAs(w, w.desk, { nonce: n7 });
    check(refused(forged, "bad-signature") && honest.status === 200, "6e a forged hello is refused and leaves its challenge to the honest one");
    const named = await helloAs(w, w.desk, { signer: stranger, pub: stranger.pub });
    check(refused(named, "bad-signature"), "6f a public key the caller names is not the key that judges the hello");
    const elsewhere = await helloAs(w, w.desk, { signedRt: hex(16) });
    check(refused(elsewhere, "bad-signature"), "6g a hello signed for another team is refused");
    const lead = await helloAs(w, w.lead), leadForged = await helloAs(w, w.lead, { signer: w.desk });
    check(lead.status === 200 && refused(leadForged, "bad-signature"), "6h the lead's own hello opens a session, and one naming the lead's key signed by another is refused");
    await devices(w, w.devs.slice(1));
    const outs = await Promise.all([helloAs(w, w.desk, { sig: "" }), helloAs(w, w.desk, { signer: w.other }),
      helloAs(w, w.desk, { sig: "00".repeat(64) }), helloAs(w, w.desk, { signer: w.other, pub: w.other.pub })]);
    const genuine = await helloAs(w, w.desk);
    check(outs.every(r => refused(r, "bad-signature")) && refused(genuine, "removed"),
      "6i a removed key's hello unsigned, forged, zeroed or under a named key is a bad signature, and only a genuine one says removed");
    const v = await world();
    const firstS = await sessionOf(v, v.other);
    /* One key keeps at most 16 live sessions, so 64 more desks of 16 each fill the team's 1024. */
    const many = [];
    for (let i = 0; i < 64; i++) many.push(keyPair(true));
    await devices(v, v.devs.concat(many.map(k => ({ id: k.keyId, pub: k.pub, desk: "k-" + hex(8) }))));
    for (let i = 0; i < 1024; i++) {
      /* Spent challenges are capped at 256 while they are inside their five minutes. Step past that life every 256 hellos so those rows drop, and every session, which lasts 30 minutes, stays. */
      if (i % 256 === 255) v.R.clock.now += C.CHALLENGE_MS + 1;
      else v.R.clock.now += 1;
      await sessionOf(v, many[i % 64]);
    }
    const liveS = v.R.stores.get(v.rt).list("ses:").length;
    const evicted = await since(v, firstS);
    check(liveS === 1024 && refused(evicted, "no-hello"), "6j past 1024 live sessions the one nearest its end is let go: " + liveS + " kept");
    const knownBad = await helloAs(w, w.desk, { sig: "ab".repeat(64) });
    const unknownKey = keyPair(true);
    const unknownBad = await helloAs(w, unknownKey, { sig: "ab".repeat(64) });
    check(refused(knownBad, "bad-signature") && refused(unknownBad, "bad-signature") && knownBad.json.said === unknownBad.json.said,
      "6k a known key and an unknown key, each with a signature that does not hold, are answered alike: "
      + (knownBad.json && knownBad.json.error) + ", " + (unknownBad.json && unknownBad.json.error));
    const otherPub = keyPair(false);
    const mismatched = await helloAs(w, w.desk, { pub: otherPub.pub });
    const bare = await helloAs(w, w.desk, { omitPub: true });
    check(refused(mismatched, "bad-signature") && refused(bare, "bad-signature"),
      "6l a public half that is not the key's, and a hello with no public half, are each a bad signature: "
      + (mismatched.json && mismatched.json.error) + ", " + (bare.json && bare.json.error));
    const own = await helloAs(w, unknownKey);
    check(refused(own, "not-enrolled"), "6m an unknown key whose signature holds is not enrolled: " + (own.json && own.json.error));
    await devices(w, w.devs.slice(1));
    const goneOk = await helloAs(w, w.desk);
    check(refused(goneOk, "removed"), "6n a removed key whose signature holds is removed: " + (goneOk.json && goneOk.json.error));
  }

  /* ---- 7: a session by invitation ---- */
  {
    const w = await world();
    const token = hex(32), id = hex(16);
    await invites(w, [{ id, hash: sha(token) }], []);
    const first = await tokenHello(w, id, token), second = await tokenHello(w, id, token);
    check(first.status === 200 && refused(second, "token-spent"), "7a an invitation's token opens one session and is then spent");
    const t2 = hex(32), id2 = hex(16);
    await invites(w, [{ id: id2, hash: sha(t2) }], []);
    const wrong = await tokenHello(w, id2, hex(32)), hashed = await tokenHello(w, id2, sha(t2));
    const right = await tokenHello(w, id2, t2);
    check(refused(wrong, "not-enrolled") && refused(hashed, "not-enrolled") && right.status === 200,
      "7b a wrong token, or the stored hash presented as the token, is refused, and the right token still opens");
    const t3 = hex(32), id3 = hex(16);
    await invites(w, [{ id: id3, hash: sha(t3) }], []);
    const attacker = keyPair(true);
    let twentieth = null;
    for (let i = 1; i <= 20; i++) twentieth = await tokenHello(w, id3, "wrong-" + i, null, attacker);
    const locked = await tokenHello(w, id3, "wrong-21", null, attacker);
    const otherKey = await tokenHello(w, id3, t3);
    check(refused(twentieth, "not-enrolled") && refused(locked, "token-tries") && otherKey.status === 200,
      "7c twenty wrong tokens from one key are still a wrong token, the twenty-first locks that key only, and another key's right token still binds: "
      + (twentieth.json && twentieth.json.error) + ", " + (locked.json && locked.json.error) + ", other " + otherKey.status);
    const stray = await tokenHello(w, hex(16), t3);
    check(refused(stray, "not-enrolled"), "7d an invitation the relay does not hold opens nothing");
    const tTry = hex(32), idTry = hex(16), whoTry = keyPair(true);
    await invites(w, [{ id: idTry, hash: sha(tTry) }], []);
    const nonceTry = await challenge(w);
    const wrongTry = await tokenHello(w, idTry, "nope", nonceTry, whoTry);
    const reused = await tokenHello(w, idTry, tTry, nonceTry, whoTry);
    check(refused(wrongTry, "not-enrolled") && refused(reused, "hello-replay"),
      "7g a wrong token spends its challenge, so the same challenge cannot then bind: "
      + (wrongTry.json && wrongTry.json.error) + ", " + (reused.json && reused.json.error));
    const tMany = hex(32), idMany = hex(16);
    await invites(w, [{ id: idMany, hash: sha(tMany) }], []);
    for (let i = 0; i < 65; i++) await tokenHello(w, idMany, "nope-" + i);
    const manyRows = w.R.stores.get(w.rt).list("tf:" + idMany + ":").length;
    w.R.clock.now += C.CHALLENGE_MS + 1;
    await tokenHello(w, idMany, "nope-after");
    const afterRows = w.R.stores.get(w.rt).list("tf:" + idMany + ":").length;
    const sixtySixth = await tokenHello(w, idMany, tMany);
    const droppedMany = await invites(w, [], [idMany]);
    const leftMany = w.R.stores.get(w.rt).list("tf:" + idMany + ":").length;
    check(manyRows === 64 && afterRows === 64 && sixtySixth.status === 200 && droppedMany.status === 200 && leftMany === 0,
      "7h sixty-five keys' wrong tries leave 64 rows, one more after those spent challenges have expired still leaves 64, the next key's right token still binds, and dropping the invitation leaves no try row: "
      + manyRows + " then " + afterRows + ", bind " + sixtySixth.status + ", left " + leftMany);
    const capW = await world();
    const shares = [];
    for (let n = 0; n < 4; n++) shares.push({ id: hex(16), hash: sha(hex(32)) });
    await invites(capW, shares, []);
    const nonceCap = await challenge(capW);
    let lastCap = await tokenHello(capW, shares[0].id, "nope-0", nonceCap);
    for (let n = 0; n < 4; n++) {
      for (let i = n === 0 ? 1 : 0; i < 64; i++) lastCap = await tokenHello(capW, shares[n].id, "nope-" + n + "-" + i);
    }
    const boxCap = capW.R.stores.get(capW.rt);
    const atCap = boxCap.list("chu:").length;
    const over = { id: hex(16), hash: sha(hex(32)) };
    await invites(capW, [over], []);
    const overCap = await tokenHello(capW, over.id, "nope-over");
    const heldCap = boxCap.list("chu:").length;
    const stillCap = await tokenHello(capW, shares[0].id, "nope-0", nonceCap);
    const keptCap = boxCap.get("chu:" + nonceCap) !== undefined;
    capW.R.clock.now += C.CHALLENGE_MS + 1;
    const laterCap = await tokenHello(capW, over.id, "nope-later");
    const laterRows = boxCap.list("chu:").length;
    check(refused(lastCap, "not-enrolled") && atCap === 256 && refused(overCap, "rate") && heldCap === 256
      && refused(stillCap, "hello-replay") && keptCap
      && refused(laterCap, "not-enrolled") && laterRows === 1,
      "936a four invitations' wrong tries, and no list, keep spent challenges at 256, the next invitation's hello is rate, and the first spent challenge is still held; past five minutes the next wrong try is the only row: "
      + atCap + " then " + heldCap + ", last " + (lastCap.json && lastCap.json.error) + ", over " + (overCap.json && overCap.json.error)
      + ", replay " + (stillCap.json && stillCap.json.error) + ", later " + laterRows + " " + (laterCap.json && laterCap.json.error));
    const shareW = await world();
    const shareToken = hex(32), shareId = hex(16);
    await invites(shareW, [{ id: shareId, hash: sha(shareToken) }], []);
    const shareNonce = await challenge(shareW);
    const shareBox = shareW.R.stores.get(shareW.rt);
    const legacyNonce = "ab".repeat(16), junkNonce = "cd".repeat(16), legacyAt = shareW.R.clock.now;
    shareBox.put("chu:" + legacyNonce, legacyAt);
    shareBox.put("chu:" + junkNonce, "stale");
    const tagged = () => shareBox.list("chu:").filter(([, row]) => row && row.inv === shareId);
    let shareSpent = 0, shareRate = 0, shareMax = 0;
    const firstShare = await tokenHello(shareW, shareId, "nope-0", shareNonce);
    if (refused(firstShare, "not-enrolled")) shareSpent++;
    else if (refused(firstShare, "rate")) shareRate++;
    shareMax = tagged().length;
    for (let i = 1; i < 256; i++) {
      const answer = await tokenHello(shareW, shareId, "nope-" + i);
      if (refused(answer, "not-enrolled")) shareSpent++;
      else if (refused(answer, "rate")) shareRate++;
      const n = tagged().length;
      if (n > shareMax) shareMax = n;
    }
    const shareRows = tagged();
    const shareReplay = await tokenHello(shareW, shareId, "nope-0", shareNonce);
    const shareKept = shareBox.get("chu:" + shareNonce);
    const shareHello = await helloAs(shareW, shareW.desk);
    const shareKeptAfter = shareBox.get("chu:" + shareNonce) !== undefined;
    const shareOtherId = hex(16);
    await invites(shareW, [{ id: shareOtherId, hash: sha(hex(32)) }], []);
    const shareOther = await tokenHello(shareW, shareOtherId, "nope-other");
    const shareBound = await tokenHello(shareW, shareId, shareToken);
    const shareTotal = shareBox.list("chu:").length;
    check(C.CHALLENGE_SHARE === 64 && shareSpent === 64 && shareRate === 192 && shareMax === 64
      && shareRows.length === 64 && shareRows.every(([, row]) => typeof row.at === "number" && row.inv === shareId)
      && refused(shareReplay, "hello-replay") && !!shareKept && shareKept.inv === shareId
      && shareHello.status === 200 && /^[0-9a-f]{64}$/.test(shareHello.json && shareHello.json.session)
      && shareKeptAfter && refused(shareOther, "not-enrolled") && shareBound.status === 200
      && shareBox.get("chu:" + legacyNonce) === legacyAt && shareBox.get("chu:" + junkNonce) === undefined
      && shareTotal <= 256,
      "936i 256 wrong tries on one invitation keep 64 spent challenges tagged with it, the rest are rate, and an enrolled key's hello is still issued: "
      + shareSpent + " spent, " + shareRate + " rate, max " + shareMax + ", hello " + shareHello.status
      + ", other " + (shareOther.json && shareOther.json.error) + ", bind " + shareBound.status
      + ", replay " + (shareReplay.json && shareReplay.json.error) + ", rows " + shareTotal);
    const scan = await world();
    const scanBox = scan.R.stores.get(scan.rt);
    for (let i = 0; i < 1000; i++) scanBox.put("inv:" + hex(16), { spent: true, spentAt: 1, key: hex(32), pub: hex(32), hash: hex(32) });
    let scanLists = 0;
    const scanList = scanBox.list.bind(scanBox);
    scanBox.list = (prefix, opts) => { if (prefix === "inv:") scanLists++; return scanList(prefix, opts); };
    const scanHello = await helloAs(scan, keyPair(true));
    check(refused(scanHello, "not-enrolled") && scanLists === 0,
      "7i a key hello beside a thousand invitations reads none of them: lists " + scanLists + ", " + (scanHello.json && scanHello.json.error));
    const indexed = await world();
    const indexedWho = keyPair(true), indexedId = hex(16);
    indexed.R.stores.get(indexed.rt).put("inv:" + indexedId, { hash: hex(32), fails: 0, spent: true, uploaded: false, at: 1,
      spentAt: indexed.R.clock.now, ord: 5, key: indexedWho.keyId, pub: indexedWho.pub });
    const indexedBefore = await helloAs(indexed, indexedWho);
    await since(indexed, await sessionOf(indexed, indexed.lead));
    const indexedAfter = await helloAs(indexed, indexedWho);
    check(refused(indexedBefore, "not-enrolled") && indexedAfter.status === 200 && indexedAfter.json && indexedAfter.json.invite === true,
      "7p a binding kept before the index existed is not resumed until the next prune, and then it is: "
      + (indexedBefore.json && indexedBefore.json.error) + ", after " + indexedAfter.status);
    const boundW = await world();
    const whoOld = keyPair(true), whoNew = keyPair(true);
    const tokenOld = hex(32), idOld = hex(16), tokenKeep = hex(32), idKeep = hex(16), tokenNew = hex(32), idNew = hex(16);
    await invites(boundW, [{ id: idOld, hash: sha(tokenOld) }, { id: idKeep, hash: sha(tokenKeep) }], []);
    const helloOld = await tokenHello(boundW, idOld, tokenOld, null, whoOld);
    const helloKeep = await tokenHello(boundW, idKeep, tokenKeep, null, whoNew);
    const boxBound = boundW.R.stores.get(boundW.rt);
    const spentOld = (boxBound.get("inv:" + idOld) || {}).spentAt;
    boundW.R.clock.now = spentOld + C.KEEP_MS;
    await invites(boundW, [{ id: idNew, hash: sha(tokenNew) }], []);
    const helloNew = await tokenHello(boundW, idNew, tokenNew, null, whoNew);
    boundW.R.clock.now += 1;
    const prunedBound = await since(boundW, await sessionOf(boundW, boundW.lead));
    const oldBk = boxBound.get("bk:" + whoOld.keyId), newBk = boxBound.get("bk:" + whoNew.keyId);
    check(helloOld.status === 200 && helloKeep.status === 200 && helloNew.status === 200 && prunedBound.status === 200
      && boxBound.get("inv:" + idOld) === undefined && JSON.stringify(boxBound.get("sp:" + idOld)) === "{\"spent\":true}"
      && oldBk === undefined && boxBound.get("inv:" + idKeep) === undefined
      && boxBound.get("inv:" + idNew) !== undefined && newBk === idNew,
      "936g a pruned invitation takes its bk row with it, and a newer binding of a key whose older invitation is pruned in the same pass stays: "
      + "old " + (oldBk === undefined ? "gone" : oldBk) + ", newer " + newBk);

    /* F9 of the slice 1 review: a spent invitation stays spent past the 30-day keep, whether the lead sends its id again or
       not, and the relay keeps of it only that it was spent. The test architect's f9 reproduction is 7e, its control 7E. */
    const t5 = hex(32), id5 = hex(16);
    await invites(w, [{ id: id5, hash: sha(t5) }], []);
    const used = await tokenHello(w, id5, t5);
    w.R.clock.now += 1000;
    const again = await invites(w, [{ id: id5, hash: sha(t5) }], []);
    const early = await tokenHello(w, id5, t5);
    check(used.status === 200 && again.status === 200 && refused(early, "token-spent"),
      "7E f9-control: before the keep is over a spent invitation's token is refused as spent, the lead sending its id again included");
    w.R.clock.now += C.KEEP_MS + 1;
    const pruned = await since(w, await sessionOf(w, w.lead));
    const late = await tokenHello(w, id5, t5);
    w.R.clock.now += 1000;
    const revive = await invites(w, [{ id: id5, hash: sha(t5) }], []);
    const after = await tokenHello(w, id5, t5);
    const kept = w.R.stores.get(w.rt).get("sp:" + id5);
    check(pruned.status === 200 && refused(late, "token-spent") && revive.status === 200 && refused(after, "token-spent")
      && w.R.stores.get(w.rt).get("inv:" + id5) === undefined && JSON.stringify(kept) === "{\"spent\":true}",
      "7e f9: past the 30-day keep, its prune run, a spent invitation's token is still refused as spent, the lead sending its id again makes"
      + " it live in no way, and the relay keeps of it only that it was spent: " + (late.json && late.json.error) + ", then "
      + (after.json && after.json.error || "a session") + ", kept " + JSON.stringify(kept));
    const t6 = hex(32), id6 = hex(16), t7 = hex(32), id7 = hex(16);
    await invites(w, [{ id: id6, hash: sha(t6) }, { id: id7, hash: sha(t7) }], []);
    const used6 = await tokenHello(w, id6, t6);
    w.R.clock.now += 1000;
    await invites(w, [], [id6, id7]);
    w.R.clock.now += 1000;
    const back = await invites(w, [{ id: id6, hash: sha(t6) }, { id: id7, hash: sha(t7) }], []);
    const spent6 = await tokenHello(w, id6, t6), fresh7 = await tokenHello(w, id7, t7);
    check(used6.status === 200 && back.status === 200 && refused(spent6, "token-spent") && fresh7.status === 200
      && w.R.stores.get(w.rt).get("inv:" + id6) === undefined && JSON.stringify(w.R.stores.get(w.rt).get("sp:" + id6)) === "{\"spent\":true}",
      "7f a spent invitation the lead drops and then sends again stays spent, kept as only that it was spent, while one dropped unused may"
      + " be sent again and opens: " + (spent6.json && spent6.json.error || "a session") + ", the unused " + fresh7.status);
  }

  /* ---- 8: reads are gated, and a session ends ---- */
  {
    const w = await world();
    const lead = await sessionOf(w, w.lead);
    const up = await put(w, lead, sealAs(w, w.lead, "guide.ec", 1));
    const bare = await Promise.all([since(w, null), getBlob(w, null, up.json.id), socket(w, null),
      since(w, hex(32)), getBlob(w, hex(32), up.json.id), socket(w, hex(32))]);
    check(bare.every(r => r.status === 401 && refused(r, "no-hello")),
      "8a with no session, or a session the relay never issued, the list, a blob and the socket each serve nothing");
    const v = await world();
    const vs = await sessionOf(v, v.desk);
    const cross = await Promise.all([since(w, vs), getBlob(w, vs, up.json.id), socket(w, vs)]);
    check(cross.every(r => refused(r, "no-hello")), "8b a session of another team serves nothing here");
    const desk = await sessionOf(w, w.desk);
    w.R.clock.now += 30 * MIN;
    const at30 = await since(w, desk);
    w.R.clock.now += 1;
    const ended = await Promise.all([since(w, desk), getBlob(w, desk, up.json.id), socket(w, desk),
      put(w, desk, sealAs(w, w.desk, "desks/" + w.deskId + "/a.ec", 1))]);
    check(at30.status === 200 && ended.every(r => refused(r, "no-hello")),
      "8c a session serves at 30 minutes and nothing one millisecond later: the list, a blob, the socket and an upload");

    const x = await world();
    const xs = await sessionOf(x, x.lead);
    const b1 = sealAs(x, x.lead, "a.ec", 1), b2 = sealAs(x, x.lead, "b.ec", 2), b3 = sealAs(x, x.lead, "c.ec", 3, { supersedes: b1.id });
    const u1 = await put(x, xs, b1), u2 = await put(x, xs, b2), u3 = await put(x, xs, b3);
    const all = await since(x, xs), tail = await since(x, xs, u2.json.seq), none = await since(x, xs, u3.json.seq);
    const fields = "counter,del,epoch,id,nonce,sig,size,supersedes,v,writer";
    check(u1.status === 200 && u3.status === 200 && Array.isArray(all.json) && all.json.length === 2
      && all.json[0].meta.id === b2.id && all.json[1].meta.id === b3.id && all.json[0].seq < all.json[1].seq
      && all.json.every(e => Object.keys(e).sort().join() === "meta,seq" && Object.keys(e.meta).sort().join() === fields)
      && tail.json.length === 1 && tail.json[0].meta.id === b3.id && none.json.length === 0,
      "8d the list is oldest first after the seq asked, each entry its seq and the served fields alone, a superseded blob left out");
    const g = await getBlob(x, xs, b2.id);
    const miss = await getBlob(x, xs, hex(16));
    check(g.status === 200 && g.bytes.equals(b2.ciphertext) && !!g.meta && g.meta.sig === b2.signature && g.meta.nonce === b2.nonce
      && g.meta.counter === 2 && g.meta.writer === x.lead.keyId && g.meta.size === b2.ciphertext.length && g.meta.supersedes === null
      && refused(miss, "missing"), "8e a blob is served byte for byte with its metadata, and an id the relay does not hold is missing");

    const y = await world();
    let ys = await sessionOf(y, y.lead);
    let okAll = true;
    for (let i = 1; i <= 1001; i++) {
      if (i % 60 === 0) { y.R.clock.now += MIN + 1; ys = await sessionOf(y, y.lead); }
      const r = await put(y, ys, sealAs(y, y.lead, "n" + i + ".ec", i));
      if (r.status !== 200) { okAll = false; break; }
    }
    const page = await since(y, ys), rest = await since(y, ys, 1000);
    check(okAll && page.json.length === 1000 && page.json[999].seq === 1000 && rest.json.length === 1 && rest.json[0].seq === 1001,
      "8f the list answers at most 1000 entries, and the next page begins after the last: " + (page.json ? page.json.length : "none"));
  }

  /* ---- 9: an upload ---- */
  {
    const w = await world();
    const lead = await sessionOf(w, w.lead), desk = await sessionOf(w, w.desk), other = await sessionOf(w, w.other);
    const subDesk = await socket(w, desk), subOther = await socket(w, other), subLead = await socket(w, lead);
    const blob = sealAs(w, w.desk, "desks/" + w.deskId + "/in-use.ec", 1);
    const up = await put(w, desk, blob);
    const rec = w.R.stores.get(w.rt).get("blob:" + blob.id);
    check(up.status === 200 && up.json.id === blob.id && up.json.seq === 1 && Object.keys(up.json).sort().join() === "id,seq"
      && !!rec && w.R.bucket.objects.get(rec.obj).equals(blob.ciphertext),
      "9a a desk's upload in its place is kept, the ciphertext in the bucket byte for byte, and answered with its seq and id");
    const toOther = sent(w, subOther.socket), toLead = sent(w, subLead.socket), toSelf = sent(w, subDesk.socket);
    check(toOther.length === 1 && JSON.stringify(toOther[0]) === JSON.stringify({ type: "new", seq: 1, id: blob.id, size: 4112 })
      && toLead.length === 1 && toSelf.length === 0, "9b every other session's socket hears the seq, the id and the size alone, and the writer's own hears nothing");
    const noSession = await put(w, null, sealAs(w, w.desk, "desks/" + w.deskId + "/a.ec", 2));
    const notYours = await put(w, other, sealAs(w, w.desk, "desks/" + w.deskId + "/a.ec", 2));
    check(refused(noSession, "no-hello") && refused(notYours, "no-hello"), "9c an upload with no session, or under another key's session, is refused");
    const deskRoot = await put(w, desk, sealAs(w, w.desk, "guide.ec", 2, { place: "root" }));
    const leadDesk = await put(w, lead, sealAs(w, w.lead, "x.ec", 1, { place: "desk:" + w.deskId }));
    const deskOther = await put(w, desk, sealAs(w, w.desk, "x.ec", 2, { place: "desk:" + w.otherId }));
    check(refused(deskRoot, "outside-place") && refused(leadDesk, "outside-place") && refused(deskOther, "outside-place"),
      "9d a place the writer is not enrolled for is refused: a desk at the root, the lead at a desk, a desk at another's");
    const b2 = sealAs(w, w.desk, "desks/" + w.deskId + "/b.ec", 2);
    const shapes = await Promise.all([put(w, desk, b2, { meta: "!!" }), put(w, desk, b2, { meta: b64url("[1]") }),
      put(w, desk, b2, { meta: metaOf(b2, { v: 2 }) }), put(w, desk, b2, { pathId: hex(16) }),
      put(w, desk, b2, { meta: metaOf(b2, { counter: "2" }) }), put(w, desk, b2, { meta: metaOf(b2, { supersedes: b2.id }) })]);
    check(shapes.every(r => refused(r, "bad-signature")), "9e metadata that will not parse, another version, an id apart from the path, a counter as text or a blob superseding itself is refused");
    const broken = Object.assign({}, b2, { signature: b2.signature.slice(0, -1) + (b2.signature.endsWith("a") ? "b" : "a") });
    const movedId = metaOf(b2, { id: hex(16) });
    const moved = await Promise.all([put(w, desk, broken), put(w, desk, b2, { meta: movedId, pathId: movedId.id }),
      put(w, desk, b2, { meta: metaOf(b2, { epoch: 2 }) }), put(w, desk, b2, { meta: metaOf(b2, { counter: 9 }) }),
      put(w, desk, b2, { meta: metaOf(b2, { supersedes: hex(16) }) })]);
    check(moved.every(r => refused(r, "bad-signature")),
      "9f a broken signature, or the id, epoch, counter or supersedes moved off what was signed, is refused");
    const forged = sealAs(w, w.lead, "guide.ec", 100);
    forged.signature = forged.signature.slice(0, -1) + (forged.signature.endsWith("0") ? "1" : "0");
    const f = await put(w, lead, forged), real = await put(w, lead, sealAs(w, w.lead, "guide.ec", 1));
    check(refused(f, "bad-signature") && real.status === 200, "9g a forged upload at counter 100 leaves the floor where it was, so the lead's counter 1 is then taken");
    const equal = await put(w, desk, sealAs(w, w.desk, "desks/" + w.deskId + "/c.ec", 1)), lower = await put(w, lead, sealAs(w, w.lead, "x.ec", 1));
    const otherFirst = await put(w, other, sealAs(w, w.other, "desks/" + w.otherId + "/a.ec", 1));
    check(refused(equal, "replay-counter") && equal.json.floor === 1 && refused(lower, "replay-counter") && lower.json.floor === 1 && otherFirst.status === 200,
      "9h a counter at or below its writer's last is refused, and the floor is the writer's own");
    const reused = await put(w, desk, sealAs(w, w.desk, "desks/" + w.deskId + "/c.ec", 5, { id: blob.id }));
    check(refused(reused, "replay-counter") && reused.json.floor === undefined, "9i an id the team already holds is refused, whatever the counter");
    const leadBlob = sealAs(w, w.lead, "notes.ec", 2);
    await put(w, lead, leadBlob);
    const theirs = await put(w, desk, sealAs(w, w.desk, "desks/" + w.deskId + "/d.ec", 6, { supersedes: leadBlob.id }));
    const ownNext = await put(w, desk, sealAs(w, w.desk, "desks/" + w.deskId + "/in-use.ec", 7, { supersedes: blob.id }));
    const tombReused = await put(w, desk, sealAs(w, w.desk, "desks/" + w.deskId + "/c.ec", 10, { id: blob.id }));
    check(refused(tombReused, "replay-counter") && tombReused.json.floor === undefined, "9i-tomb a tomb id is refused replay-counter with no floor, whatever the counter");
    const deskBlob = sealAs(w, w.other, "desks/" + w.otherId + "/b.ec", 2);
    await put(w, other, deskBlob);
    const leadOver = await put(w, lead, sealAs(w, w.lead, "y.ec", 3, { supersedes: deskBlob.id }));
    const theirsBuried = await put(w, desk, sealAs(w, w.desk, "desks/" + w.deskId + "/e.ec", 8, { supersedes: deskBlob.id }));
    check(refused(theirs, "outside-place") && ownNext.status === 200 && leadOver.status === 200 && refused(theirsBuried, "outside-place"),
      "9j a desk may supersede only its own chain, and the lead any; another writer's superseded id is still not the desk's");
    const e2 = await put(w, lead, sealAs(w, w.lead, "team.json", 1, { epoch: 2 }));
    const behind = await put(w, other, sealAs(w, w.other, "desks/" + w.otherId + "/c.ec", 3));
    const atTwo = await put(w, other, sealAs(w, w.other, "desks/" + w.otherId + "/c.ec", 1, { epoch: 2 }));
    check(e2.status === 200 && refused(behind, "epoch") && atTwo.status === 200,
      "9k once the lead uploads at epoch 2 an upload at epoch 1 is refused, and a new epoch's counter starts again at 1");

    const sizer = sealAs(w, w.lead, "s.ec", 99);
    const t = await world({ limits: { teamMax: 2 * sizer.ciphertext.length } });
    const ts = await sessionOf(t, t.lead);
    const t1 = sealAs(t, t.lead, "a.ec", 1);
    const okA = await put(t, ts, t1), okB = await put(t, ts, sealAs(t, t.lead, "b.ec", 2));
    const full = await put(t, ts, sealAs(t, t.lead, "c.ec", 3));
    const freed = await put(t, ts, sealAs(t, t.lead, "c.ec", 4, { supersedes: t1.id }));
    check(okA.status === 200 && okB.status === 200 && refused(full, "team-size") && freed.status === 200,
      "9l the team's bytes past its cap are refused, and a superseded blob gives its bytes back");
    const r = await world();
    const rs = await sessionOf(r, r.lead);
    let sixty = true;
    for (let i = 1; i <= 60; i++) if ((await put(r, rs, sealAs(r, r.lead, "g.ec", i))).status !== 200) sixty = false;
    const hot = await put(r, rs, sealAs(r, r.lead, "g.ec", 61));
    const deskOk = await put(r, await sessionOf(r, r.desk), sealAs(r, r.desk, "desks/" + r.deskId + "/a.ec", 1));
    r.R.clock.now += MIN + 1;
    const cool = await put(r, rs, sealAs(r, r.lead, "g.ec", 62));
    check(sixty && refused(hot, "rate") && deskOk.status === 200 && cool.status === 200,
      "9m sixty uploads a minute are taken, the next is refused, another writer is not held by it, and the window slides");

    let pulled = 0;
    const lie = new ReadableStream({ pull(c) { pulled++; c.enqueue(new Uint8Array(16)); c.close(); } }, { highWaterMark: 0 });
    const declared = await put(w, desk, sealAs(w, w.desk, "desks/" + w.deskId + "/big.ec", 20), { body: lie, length: B.BLOB_MAX + 1 });
    check(refused(declared, "blob-size") && declared.status === 413 && pulled === 0, "9n a body declared over 50 MB is refused unread");
    let streamed = 0;
    const piece = Buffer.alloc(1024 * 1024, 7);
    const flood = new ReadableStream({ pull(c) { if (streamed >= 60 * 1024 * 1024) { c.close(); return; } streamed += piece.length; c.enqueue(new Uint8Array(piece)); } },
      { highWaterMark: 0 });
    const big = await put(w, desk, sealAs(w, w.desk, "desks/" + w.deskId + "/big.ec", 21), { body: flood });
    check(refused(big, "blob-size") && streamed <= B.BLOB_MAX + 4 * piece.length,
      "9o a body streamed past 50 MB with no length declared is refused, read no further than the cap: " + (streamed >> 20) + " MB read");
  }

  /* F7, the relay's half. A desk's upload at an epoch the team has not reached is refused. The lead's own upload is
     what raises the stored epoch, and a desk at that epoch is still taken. */
  {
    const w = await world();
    const lead = await sessionOf(w, w.lead);
    const raised = await put(w, lead, sealAs(w, w.lead, "guide.ec", 1));
    const team = w.R.stores.get(w.rt).get("team");
    check(raised.status === 200 && !!team && team.epoch === 1,
      "9p f7-setup a lead upload at epoch 1 is kept and the stored team epoch is " + (team ? team.epoch : "none"));
    const desk = await sessionOf(w, w.desk);
    const high = await put(w, desk, sealAs(w, w.desk, "desks/" + w.deskId + "/branch.ec", 1, { epoch: 999999 }));
    const atOne = await put(w, desk, sealAs(w, w.desk, "desks/" + w.deskId + "/kept.ec", 1));
    check(refused(high, "epoch") && atOne.status === 200,
      "9q f7 a desk upload at an epoch the team has not reached is refused, and one at the team's epoch is kept: high "
      + (high.status === 200 ? "accepted" : (high.json && high.json.error)) + ", at the team's epoch " + atOne.status);
  }

  /* ---- 10: the one invitation upload ---- */
  {
    const w = await world();
    const token = hex(32), id = hex(16), joiner = keyPair(true), newDesk = "k-" + hex(8);
    await invites(w, [{ id, hash: sha(token) }], []);
    const s = (await tokenHello(w, id, token, null, joiner)).json.session;
    const sealJoin = (who, counter, extra) => B.seal(Object.assign({ relayTeamId: w.rt, epoch: 1, teamKey: crypto.randomBytes(32),
      writer: { keyId: who.keyId, privateKey: who.privateKey }, path: "desks/" + newDesk + "/join.json", body: "ask", counter,
      place: "desk:" + newDesk, kind: "file" }, extra || {}));
    const tooBig = await put(w, s, sealJoin(joiner, 1, { body: "x".repeat(70 * 1024) }), { extra: { pub: joiner.pub } });
    const rootJoin = await put(w, s, sealJoin(joiner, 1, { place: "root" }), { extra: { pub: joiner.pub } });
    const taken = await put(w, s, sealJoin(joiner, 1, { place: "desk:" + w.deskId }), { extra: { pub: joiner.pub } });
    const enrolledVia = await put(w, s, B.seal({ relayTeamId: w.rt, epoch: 1, teamKey: crypto.randomBytes(32),
      writer: { keyId: w.desk.keyId, privateKey: w.desk.privateKey }, path: "desks/" + w.deskId + "/x.json", body: "x", counter: 1,
      place: "desk:" + w.deskId, kind: "file" }), { extra: { pub: w.desk.pub } });
    const liar = keyPair(false);
    const mismatch = await put(w, s, sealJoin({ keyId: joiner.keyId, privateKey: liar.privateKey }, 1), { extra: { pub: liar.pub } });
    const join = sealJoin(joiner, 1);
    const ok = await put(w, s, join, { extra: { pub: joiner.pub } });
    const second = await put(w, s, sealJoin(joiner, 2), { extra: { pub: joiner.pub } });
    check(ok.status === 200 && refused(second, "token-spent"), "10a an invitation's session makes one upload, by a writer not enrolled at a desk place nobody holds, and no second");
    check(refused(tooBig, "blob-size") && refused(rootJoin, "outside-place") && refused(taken, "outside-place"),
      "10b an invitation's upload over 64 KB, at the root or at an enrolled desk's place is refused");
    check(refused(enrolledVia, "no-hello") && refused(mismatch, "bad-signature"),
      "10c an enrolled key uploads only under its own hello, and a writer whose id does not come from its public key is refused");
    const lead = await sessionOf(w, w.lead);
    const read = await getBlob(w, lead, join.id);
    check(read.status === 200 && read.meta.pub === joiner.pub && read.meta.writer === joiner.keyId, "10d the lead reads the join file with the public key it was signed under");
    const t2 = hex(32), id2 = hex(16);
    await invites(w, [{ id: id2, hash: sha(t2) }], []);
    const s2 = (await tokenHello(w, id2, t2, null, w.desk)).json.session;
    await devices(w, w.devs.slice(1));
    const removedVia = await put(w, s2, B.seal({ relayTeamId: w.rt, epoch: 1, teamKey: crypto.randomBytes(32),
      writer: { keyId: w.desk.keyId, privateKey: w.desk.privateKey }, path: "desks/k-new/x.json", body: "x", counter: 3,
      place: "desk:k-" + hex(8), kind: "file" }), { extra: { pub: w.desk.pub } });
    check(refused(removedVia, "removed"), "10e a withdrawn key cannot come back through an invitation's session");

    /* N4: the token's one session binds the desk's key where the hello names it and is signed by it. Until the one upload, that
       key's own hello opens the invitation's session again, the session before it let go; the token stays spent. */
    const t3 = hex(32), id3 = hex(16), asker = keyPair(true), askDesk = "k-" + hex(8);
    await invites(w, [{ id: id3, hash: sha(t3) }], []);
    const n3 = await challenge(w);
    const bound = await call(w.R, "POST", "/relay/v1/t/" + w.rt + "/session", { json: { challenge: n3, invite: t3, inv: id3,
      key: asker.keyId, pub: asker.pub, sig: signHex(asker, C.helloBytes(w.rt, n3, asker.keyId)), seat: seatOf(w, asker.pub) } });
    const tokenAgain = await tokenHello(w, id3, t3);
    const resumed = await helloAs(w, asker);
    const strangerKey = await helloAs(w, keyPair(true));
    const firstGone = await since(w, bound.json && bound.json.session);
    check(bound.status === 200 && bound.json.invite === true && refused(tokenAgain, "token-spent") && resumed.status === 200
      && resumed.json.invite === true && refused(strangerKey, "not-enrolled") && refused(firstGone, "no-hello"),
      "10f a token hello signed by the desk's key binds it: that key's own hello opens the invitation's session again, marked as the"
      + " invitation's, and lets the one before it go, while the token stays spent and another key opens nothing: "
      + (resumed.json && resumed.json.error || "resumed") + ", the token " + (tokenAgain.json && tokenAgain.json.error));
    const sealAsk = (who, counter) => B.seal({ relayTeamId: w.rt, epoch: 1, teamKey: crypto.randomBytes(32),
      writer: { keyId: who.keyId, privateKey: who.privateKey }, path: "desks/" + askDesk + "/join.json", body: "ask", counter,
      place: "desk:" + askDesk, kind: "file" });
    const usurper = keyPair(true);
    const rs = resumed.json && resumed.json.session;
    const byUsurper = await put(w, rs, sealAsk(usurper, 1), { extra: { pub: usurper.pub } });
    const askBlob = sealAsk(asker, 1);
    const askUp = await put(w, rs, askBlob, { extra: { pub: asker.pub } });
    const askSecond = await put(w, rs, sealAsk(asker, 2), { extra: { pub: asker.pub } });
    const afterUp = await helloAs(w, asker);
    const afterToken = afterUp.json && afterUp.json.session;
    const listed = await since(w, afterToken);
    const fetched = await getBlob(w, afterToken, askBlob.id);
    const heard = await socket(w, afterToken);
    const answer = B.seal({ relayTeamId: w.rt, epoch: 1, teamKey: crypto.randomBytes(32),
      writer: { keyId: w.lead.keyId, privateKey: w.lead.privateKey }, path: "join-answer.json", body: "joined", counter: 1,
      place: null, kind: "file", id: id3 });
    answer.place = "answer:" + id3;
    const posted = await put(w, lead, answer);
    const opened = await getBlob(w, afterToken, id3);
    const leadSees = await getBlob(w, lead, id3);
    const leadList = await since(w, lead);
    const onList = leadList.status === 200 && Array.isArray(leadList.json) && leadList.json.some(e => e.meta && e.meta.id === id3);
    check(refused(byUsurper, "no-hello") && askUp.status === 200 && refused(askSecond, "token-spent")
      && afterUp.status === 200 && afterUp.json.invite === true
      && refused(listed, "not-enrolled") && refused(fetched, "not-enrolled") && refused(heard, "not-enrolled")
      && posted.status === 200 && opened.status === 200 && opened.meta && opened.meta.place === "answer:" + id3
      && refused(leadSees, "missing") && leadList.status === 200 && !onList,
      "10g the session a bound key opens again makes the invitation's one upload, by that key alone, and once it is made that key"
      + " reads only the answer and a second upload is refused: another writer " + (byUsurper.json && byUsurper.json.error) + ", a second upload "
      + (askSecond.json && askSecond.json.error) + ", the key's hello after " + afterUp.status + ", the list " + listed.status
      + ", the join fetch " + fetched.status + ", the answer " + (opened.status) + (opened.json && opened.json.error ? " " + opened.json.error : ""));
    const t4 = hex(32), id4 = hex(16), unsigned = keyPair(true);
    await invites(w, [{ id: id4, hash: sha(t4) }], []);
    const n4 = await challenge(w);
    const loose = await call(w.R, "POST", "/relay/v1/t/" + w.rt + "/session", { json: { challenge: n4, invite: t4, inv: id4,
      key: unsigned.keyId, pub: unsigned.pub, sig: signHex(keyPair(true), C.helloBytes(w.rt, n4, unsigned.keyId)), seat: seatOf(w, unsigned.pub) } });
    const looseKey = await helloAs(w, unsigned);
    const held4 = w.R.stores.get(w.rt).get("inv:" + id4) || {};
    const n4b = await challenge(w);
    const later = await call(w.R, "POST", "/relay/v1/t/" + w.rt + "/session", { json: { challenge: n4b, invite: t4, inv: id4,
      key: unsigned.keyId, pub: unsigned.pub, sig: signHex(unsigned, C.helloBytes(w.rt, n4b, unsigned.keyId)), seat: seatOf(w, unsigned.pub) } });
    check(refused(loose, "bad-signature") && refused(looseKey, "not-enrolled") && held4.spent !== true && !("key" in held4)
      && later.status === 200 && later.json.invite === true,
      "10h a token hello naming a key it is not signed by is refused and spends nothing, and a later hello signed by that key opens");

    /* The resume's own signature (C1 of the test architect's read of cf90c15): a hello naming a bound key, signed by another
       key or by none, opens nothing and lets no session go, so the desk's resumed session still lists. Were the resume to stop
       verifying its hello under the bound key, anyone who knew that key's id would open the invitation's session and knock the
       desk's out, and 10i goes red. */
    const t5 = hex(32), id5 = hex(16), binder = keyPair(true);
    await invites(w, [{ id: id5, hash: sha(t5) }], []);
    const n5 = await challenge(w);
    const bind5 = await call(w.R, "POST", "/relay/v1/t/" + w.rt + "/session", { json: { challenge: n5, invite: t5, inv: id5,
      key: binder.keyId, pub: binder.pub, sig: signHex(binder, C.helloBytes(w.rt, n5, binder.keyId)), seat: seatOf(w, binder.pub) } });
    const own = await helloAs(w, binder);
    const forged = await helloAs(w, binder, { signer: keyPair(true) });
    const bare = await call(w.R, "POST", "/relay/v1/t/" + w.rt + "/session", { json: { challenge: await challenge(w), key: binder.keyId } });
    const stillAlive = await getBlob(w, own.json && own.json.session, id5);
    check(bind5.status === 200 && own.status === 200 && own.json.invite === true && refused(forged, "bad-signature")
      && refused(bare, "bad-signature") && refused(stillAlive, "missing"),
      "10i a hello naming a bound key, signed by another key or by none, opens nothing and lets no session go: the forged one "
      + (forged.json && forged.json.error || "OPENED A SESSION") + ", the unsigned one " + (bare.json && bare.json.error || "OPENED A SESSION")
      + ", the desk's resumed session then checking its own answer " + stillAlive.status);
  }

  /* A bound key's resume ends when the invitation's 30-day keep does, whether or not a list has pruned the record by then (C2
     of the test architect's read of cf90c15): two keys bound at the same moment; one resumes a minute inside the keep, the
     other a minute past it with no list between; the session opened inside the keep then tries the one upload past the keep,
     before a list prunes the record and after. */
  {
    const w = await world();
    async function bindTo(who) {
      const token = hex(32), id = hex(16);
      await invites(w, [{ id, hash: sha(token) }], []);
      const n = await challenge(w);
      const r = await call(w.R, "POST", "/relay/v1/t/" + w.rt + "/session", { json: { challenge: n, invite: token, inv: id,
        key: who.keyId, pub: who.pub, sig: signHex(who, C.helloBytes(w.rt, n, who.keyId)), seat: seatOf(w, who.pub) } });
      return { id, ok: r.status === 200 && r.json.invite === true };
    }
    const early = keyPair(true), late = keyPair(true), earlyDesk = "k-" + hex(8);
    const a = await bindTo(early), b = await bindTo(late);
    w.R.clock.now += C.KEEP_MS - MIN;
    const inside = await helloAs(w, early);
    w.R.clock.now += 2 * MIN;
    const past = await helloAs(w, late);
    const ask = counter => B.seal({ relayTeamId: w.rt, epoch: 1, teamKey: crypto.randomBytes(32),
      writer: { keyId: early.keyId, privateKey: early.privateKey }, path: "desks/" + earlyDesk + "/join.json", body: "ask", counter,
      place: "desk:" + earlyDesk, kind: "file" });
    const s = inside.json && inside.json.session;
    const unpruned = await put(w, s, ask(1), { extra: { pub: early.pub } });
    const listed = await since(w, await sessionOf(w, w.lead));
    const kept = w.R.stores.get(w.rt).get("sp:" + a.id);
    const pruned = await put(w, s, ask(2), { extra: { pub: early.pub } });
    const said = r => (r.json && r.json.error) || String(r.status);
    check(a.ok && b.ok && inside.status === 200 && inside.json.invite === true && refused(past, "not-enrolled")
      && refused(unpruned, "token-spent") && listed.status === 200 && w.R.stores.get(w.rt).get("inv:" + a.id) === undefined && JSON.stringify(kept) === "{\"spent\":true}"
      && refused(pruned, "token-spent"),
      "10j a bound key's resume ends when the invitation's 30-day keep does, a list between or not: a minute inside the keep "
      + said(inside) + ", a minute past it with no list between " + said(past) + "; the session opened inside the keep uploads past"
      + " it " + said(unpruned) + " before a list and " + said(pruned) + " after the list kept " + JSON.stringify(kept));
  }

  /* ---- 11: chains and deletions ---- */
  {
    const w = await world();
    const lead = await sessionOf(w, w.lead), desk = await sessionOf(w, w.desk);
    const first = sealAs(w, w.lead, "guide.ec", 1);
    await put(w, lead, first);
    const objFirst = w.R.stores.get(w.rt).get("blob:" + first.id).obj;
    const bytesBefore = w.R.stores.get(w.rt).get("bytes");
    const next = await put(w, lead, sealAs(w, w.lead, "guide.ec", 2, { supersedes: first.id }));
    const old = await getBlob(w, desk, first.id), list = await since(w, desk);
    check(next.status === 200 && refused(old, "superseded") && !w.R.bucket.objects.has(objFirst) && w.R.stores.get(w.rt).get("bytes") === bytesBefore
      && list.json.length === 1 && list.json[0].meta.supersedes === first.id,
      "11a a superseded blob leaves the bucket, gives back its bytes, drops off the list and answers superseded");
    w.R.clock.now += 30 * DAY;
    const keptTomb = await getBlob(w, await sessionOf(w, w.desk), first.id);
    w.R.clock.now += 1;
    const ds = await sessionOf(w, w.desk);
    await put(w, ds, sealAs(w, w.desk, "desks/" + w.deskId + "/tick.ec", 1));
    const goneTomb = await getBlob(w, ds, first.id);
    check(refused(keptTomb, "superseded") && refused(goneTomb, "missing"), "11b a superseded id answers superseded for 30 days, and missing after");

    const x = await world();
    const xl = await sessionOf(x, x.lead);
    const del = sealAs(x, x.lead, "notes.ec", 1, { kind: "delete" });
    const up = await put(x, xl, del);
    const obj = x.R.stores.get(x.rt).get("blob:" + del.id).obj;
    const listed = await since(x, xl);
    x.R.clock.now += 30 * DAY;
    const s30 = await sessionOf(x, x.lead);
    const at30 = await getBlob(x, s30, del.id);
    x.R.clock.now += 1;
    const s31 = await sessionOf(x, x.lead);
    const after = await getBlob(x, s31, del.id), afterList = await since(x, s31);
    check(up.status === 200 && listed.json.length === 1 && listed.json[0].meta.del === true && at30.status === 200 && at30.meta.del === true
      && refused(after, "expired") && afterList.json.length === 0,
      "11c a deletion record is listed and served for 30 days, and refused as expired one millisecond later");
    await put(x, s31, sealAs(x, x.lead, "tick.ec", 2));
    const still = await getBlob(x, s31, del.id);
    check(!x.R.bucket.objects.has(obj) && refused(still, "expired"), "11d an expired deletion record's object leaves the bucket, and its id still answers expired");
    x.R.clock.now += 30 * DAY + 1;
    const s61 = await sessionOf(x, x.lead);
    await put(x, s61, sealAs(x, x.lead, "tick.ec", 3));
    const finally_ = await getBlob(x, s61, del.id);
    check(refused(finally_, "missing"), "11e a further 30 days on, the deletion record's id is missing");
  }

  /* ---- 12: the commit is judged again after the bucket's write ---- */
  {
    const w = await world();
    const desk = await sessionOf(w, w.desk);
    const p = "desks/" + w.deskId + "/in-use.ec";
    const one = sealAs(w, w.desk, p, 3), two = sealAs(w, w.desk, p, 3, { body: "other" });
    const gate = w.R.bucket.hold();
    const firstP = put(w, desk, one);
    await gate.parked;
    const second = await put(w, desk, two);
    gate.release();
    const first = await firstP;
    const objs = [...w.R.bucket.objects.keys()].filter(k => k.indexOf("/" + one.id + "/") > -1);
    check(second.status === 200 && refused(first, "replay-counter") && objs.length === 0 && !w.R.stores.get(w.rt).get("blob:" + one.id),
      "12a of two uploads at one counter, the one that commits first stands, and the other is refused and its object deleted");
    const gate2 = w.R.bucket.hold();
    const heldP = put(w, desk, sealAs(w, w.desk, p, 9));
    await gate2.parked;
    await devices(w, w.devs.slice(1));
    gate2.release();
    const held = await heldP;
    const left = [...w.R.bucket.objects.keys()].length;
    check(refused(held, "removed") && left === 1, "12b a key withdrawn while its upload sits in the bucket is refused at the commit, and the object deleted");
    const v = await world();
    const vl = await sessionOf(v, v.lead);
    const b = sealAs(v, v.lead, "guide.ec", 1);
    v.R.bucket.failPuts(1);
    const fault = await put(v, vl, b);
    const retry = await put(v, vl, b);
    check(fault.status === 500 && !!fault.json && fault.json.error === "fault" && retry.status === 200,
      "12c a bucket that refuses the write leaves nothing kept and no floor raised, so the same blob then goes up");

    /* A supersedes naming an id already superseded would fork the chain: refused as superseded, in turn and in a race. */
    const u = await world();
    const ul = await sessionOf(u, u.lead), ud = await sessionOf(u, u.desk);
    const live = ids => ids.filter(id => !!u.R.stores.get(u.rt).get("blob:" + id)).length;
    const dp = "desks/" + u.deskId + "/in-use.ec";
    const x1 = sealAs(u, u.desk, dp, 1);
    await put(u, ud, x1);
    const s2 = sealAs(u, u.desk, dp, 2, { supersedes: x1.id }), s3 = sealAs(u, u.desk, dp, 3, { supersedes: x1.id });
    const a2 = await put(u, ud, s2), a3 = await put(u, ud, s3);
    const x2 = sealAs(u, u.desk, dp, 4);
    await put(u, ud, x2);
    const d5 = sealAs(u, u.desk, dp, 5, { supersedes: x2.id }), l1 = sealAs(u, u.lead, "guide.ec", 1, { supersedes: x2.id });
    const b5 = await put(u, ud, d5), b1 = await put(u, ul, l1);
    check(a2.status === 200 && refused(a3, "superseded") && live([s2.id, s3.id]) === 1
      && b5.status === 200 && refused(b1, "superseded") && live([d5.id, l1.id]) === 1,
      "12d an upload superseding an id already superseded is refused as superseded, one writer's two in turn and a desk's then"
      + " the lead's, so a chain keeps one blob");
    const x3 = sealAs(u, u.desk, dp, 6);
    await put(u, ud, x3);
    const gate3 = u.R.bucket.hold();
    const d7 = sealAs(u, u.desk, dp, 7, { supersedes: x3.id });
    const d7P = put(u, ud, d7);
    await gate3.parked;
    const l2 = sealAs(u, u.lead, "guide.ec", 2, { supersedes: x3.id });
    const c2 = await put(u, ul, l2);
    gate3.release();
    const c7 = await d7P;
    const d7objs = [...u.R.bucket.objects.keys()].filter(k => k.indexOf("/" + d7.id + "/") > -1);
    check(c2.status === 200 && refused(c7, "superseded") && d7objs.length === 0 && live([d7.id, l2.id]) === 1,
      "12e a desk's upload parked at the bucket while the lead supersedes the same id is refused at the commit as superseded,"
      + " and its object deleted");
  }

  /* ---- 13: what the relay keeps and says ---- */
  {
    const w = await world();
    const lead = await sessionOf(w, w.lead);
    const mp = "PathMark/" + hex(6), mb = "BodyMark" + hex(6);
    const blob = sealAs(w, w.lead, mp, 1, { body: mb });
    const up = await put(w, lead, blob, { extra: { path: mp, body: mb, name: mb, teamId: mb } });
    const text = dumpText(w);
    check(up.status === 200 && text.indexOf(mp) < 0 && text.indexOf(mb) < 0 && text.indexOf("PathMark") < 0,
      "13a a path, a body or a name sent beside an upload's metadata is never kept");
    const strip = s => s.replace(/\/\*[\s\S]*?\*\//g, " ").replace(/(^|[^:"'])\/\/.*$/gm, "$1");
    const FORBIDDEN = /\bconsole\b|createDecipheriv|\bopenBlob\b|\bunframe\b|\bdecrypt/;
    /* The one line the relay writes: the wake that renamed the old relay's raw-keyed rows, its counts alone (r1q holds what it says).
       That call is taken out of team.cjs by its exact text, once, and it must stand there exactly once, so no second call rides it. */
    const MIGRATION_LOG = '(typeof deps.log === "function" ? deps.log : console.log)(line)';
    const srcs = ["core.cjs", "team.cjs", "worker.mjs"].map(f => strip(fs.readFileSync(path.join(ROOT, "relay", f), "utf8")));
    const allowedOnce = srcs[1].split(MIGRATION_LOG).length === 2;
    srcs[1] = srcs[1].replace(MIGRATION_LOG, " ");
    const control = FORBIDDEN.test(strip("const x = 1;\nconsole.log(x);")) && !FORBIDDEN.test(strip("/* console.log */ const y = 2;"))
      && FORBIDDEN.test(("a" + MIGRATION_LOG + "b" + MIGRATION_LOG).replace(MIGRATION_LOG, " "));
    check(srcs.every(s => !FORBIDDEN.test(s)) && allowedOnce && control,
      "13b the relay's sources log nothing but the migration's one line of counts, and open no blob, by a scan with comments stripped that"
      + " finds a planted call, a second copy of that line, and not a commented one");
  }

  /* ---- 14: sockets ---- */
  {
    const w = await world();
    const desk = await sessionOf(w, w.desk), lead = await sessionOf(w, w.lead);
    const sub = await socket(w, desk);
    const ws = wsOf(w, sub.socket);
    const obj = w.R.object(w.rt);
    await obj.webSocketMessage(ws, JSON.stringify({ type: "ping" }));
    check(ws.sent.length === 1 && ws.sent[0] === JSON.stringify({ type: "pong" }), "14a a ping on the socket is answered with a pong");
    const noUpgrade = await socket(w, desk, { upgrade: false });
    check(refused(noUpgrade, "missing"), "14b a socket asked without the websocket upgrade is missing");
    w.R.clock.now += 30 * MIN + 1;
    const fresh = await sessionOf(w, w.lead);
    await put(w, fresh, sealAs(w, w.lead, "guide.ec", 1));
    check(ws.sent.length === 1 && !!ws.closed && ws.closed.code === 4401 && !!lead,
      "14c a socket whose session has ended hears no announcement and is closed at the next");
  }

  /* ---- 15: a restarted object ---- */
  {
    const w = await world();
    const lead = await sessionOf(w, w.lead);
    await put(w, lead, sealAs(w, w.lead, "guide.ec", 2));
    const token = hex(32), id = hex(16);
    await invites(w, [{ id, hash: sha(token) }], []);
    await tokenHello(w, id, token);
    w.R.restart();
    const replay = await put(w, lead, sealAs(w, w.lead, "guide.ec", 2));
    const next = await put(w, lead, sealAs(w, w.lead, "guide.ec", 3));
    const oldRev = await devices(w, w.devs, { rev: w.rev });
    const spent = await tokenHello(w, id, token);
    check(refused(replay, "replay-counter") && next.status === 200 && refused(oldRev, "replay-rev") && refused(spent, "token-spent"),
      "15a after a restart the counter and rev floors and a spent invitation hold, and the session still serves until its time");
  }

  /* ---- a reserved device name is not enrolled. writerOf would refuse it, so the relay refuses it too. ---- */
  {
    const w = await world();
    const rev = w.rev;
    const conKey = keyPair(true), nulKey = keyPair(true), ordinaryKey = keyPair(true);
    const ordinaryId = "k-" + hex(8);
    const con = await devices(w, [{ id: conKey.keyId, pub: conKey.pub, desk: "con" }]);
    const nul = await devices(w, [{ id: nulKey.keyId, pub: nulKey.pub, desk: "nul" }]);
    const ok = await devices(w, w.devs.concat([{ id: ordinaryKey.keyId, pub: ordinaryKey.pub, desk: ordinaryId }]));
    const store = w.R.stores.get(w.rt);
    const got = store.get("dev:" + ordinaryKey.keyId);
    check(refused(con, "bad-signature") && refused(nul, "bad-signature") && store.get("dev:" + conKey.keyId) === undefined
      && store.get("dev:" + nulKey.keyId) === undefined && ok.status === 200 && w.rev === rev + 1
      && !!got && got.desk === ordinaryId,
      "3k a desk id of con or nul is refused, the rev unchanged by either, and an ordinary desk id still enrols: con "
      + (con.json && con.json.error) + ", nul " + (nul.json && nul.json.error) + ", rev " + w.rev);
  }

  /* A key removed earlier uploads one join through an invitation registered after the removal, and nothing else.
     An invitation registered before the removal still refuses that upload. */
  async function boundHello(w, who, id, token) {
    const n = await challenge(w);
    return call(w.R, "POST", "/relay/v1/t/" + w.rt + "/session", { json: { challenge: n, invite: token, inv: id,
      key: who.keyId, pub: who.pub, sig: signHex(who, C.helloBytes(w.rt, n, who.keyId)), seat: seatOf(w, who.pub) } });
  }
  function sealJoin(w, who, counter, place) {
    return B.seal({ relayTeamId: w.rt, epoch: 1, teamKey: crypto.randomBytes(32),
      writer: { keyId: who.keyId, privateKey: who.privateKey }, path: "desks/" + place.slice(5) + "/join.json",
      body: "ask " + counter, counter, place, kind: "file" });
  }
  async function removedThen(after) {
    const w = await world();
    const token = hex(32), id = hex(16);
    if (!after) {
      await invites(w, [{ id, hash: sha(token) }], []);
      const hello = await boundHello(w, w.desk, id, token);
      await devices(w, w.devs.slice(1));
      return { w, hello, id };
    }
    await devices(w, w.devs.slice(1));
    w.R.clock.now += 1;
    await invites(w, [{ id, hash: sha(token) }], []);
    const hello = await boundHello(w, w.desk, id, token);
    return { w, hello, id };
  }
  /* ---- the plants (the test architect's condition H1, board 935): no plant writes a product file. A plant edits a COPY of the file in
     a folder of its own under os.tmpdir() and loads the copy, so a run killed half way leaves the engine's tree as it found it. The
     copy sits beside modules that forward to the live relay modules it requires (the core, the team module, the blob module), so the
     legs run over the real ones with only the one file edited. A plant's `back` is that the product file's sha256 is the same after
     the leg as before it: the file was never touched. ---- */
  const PRODUCT = { core: path.join(ROOT, "relay", "core.cjs"), team: path.join(ROOT, "relay", "team.cjs"),
    worker: path.join(ROOT, "relay", "worker.mjs"), blob: path.join(ROOT, "shell", "relay", "blob.cjs") };
  const forwardTo = file => "module.exports = require(" + JSON.stringify(file) + ");\n";
  let copies = 0;
  /* A new folder under WORK holding the files given as { "relay/core.cjs": text, ... }: answers the folder. */
  function copyOf(files) {
    const dir = path.join(WORK, "p" + (++copies));
    for (const [rel, text] of Object.entries(files)) {
      fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true });
      fs.writeFileSync(path.join(dir, rel), text);
    }
    return dir;
  }
  const lineLifted = tag => text => {
    const lines = text.split(/\n/);
    const at = lines.findIndex(l => l.indexOf(tag) >= 0);
    if (at < 0) return null;
    lines.splice(at, 1);
    return lines.join("\n");
  };
  const swapped = (from, to) => t => (t.split(from).length === 2 ? t.split(from).join(to) : null);
  /* What a copy of relay/core.cjs hands the live exports object, which the team's module and the Worker keep: the object's
     factory and the three functions the Worker and the grant legs call, so a line lifted from any of them is lifted for all. */
  const ADOPTED = ["createCore", "judgeCreate", "grantWhy", "grantOk", "grantBytes", "delegationBytes", "revocationBytes", "revokedKeysOf", "acceptRevocations", "create2Bytes", "ROOT_PUB", "lapseOf", "migrateDeskIds"];
  const adopt = (live, fresh) => { for (const k of ADOPTED) live[k] = fresh[k]; };
  /* The text of relay/core.cjs the live exports stand for: the product's, or while a plant is on, that plant's edit, so a plant run
     inside another lifts a line of the edited text and both stay lifted. `edit` maps that text to the edited text, or to null where
     what it means to change is absent. */
  let coreNow = null;
  async function plantCore(edit, fn, absent) {
    const digest = sha(fs.readFileSync(PRODUCT.core)), outer = coreNow, kept = {};
    for (const k of ADOPTED) kept[k] = C[k];
    let turned = false, detail = absent;
    try {
      const edited = edit(outer !== null ? outer : fs.readFileSync(PRODUCT.core, "utf8"));
      if (edited !== null) {
        const dir = copyOf({ "relay/core.cjs": edited, "shell/relay/blob.cjs": forwardTo(PRODUCT.blob) });
        adopt(C, require(path.join(dir, "relay", "core.cjs")));
        coreNow = edited;
        turned = await fn();
        detail = turned ? "the check lifted" : "the check still held";
      }
    } catch (e) {
      detail = e && e.stack ? e.stack : String(e);
    } finally {
      adopt(C, kept);
      coreNow = outer;
    }
    return { turned, back: sha(fs.readFileSync(PRODUCT.core)) === digest, detail };
  }
  /* A text swapped in place of the one place `from` stands, for a guard that is part of a line; and the line carrying a plant tag lifted. */
  const swapCore = (from, to, fn) => plantCore(swapped(from, to), fn, "swap text absent");
  const liftCore = (tag, fn) => plantCore(lineLifted(tag), fn, "plant line absent");
  /* The stored challenge cap is rewritten: a mac, a window, a spent mark and a drop of leftover ch: rows. Each plant is its own leg. */
  {
    const macLift = await liftCore("plant:challenge-mac", async () => {
      const p = await world();
      const issued = await challenge(p);
      const bad = issued.slice(0, -1) + (issued.endsWith("0") ? "1" : "0");
      const got = await helloAs(p, p.desk, { nonce: bad });
      return got.status === 200;
    });
    check(macLift.turned && macLift.back, "5e lifting plant:challenge-mac lets a challenge with a bad mac open a session, and the product file is never written: "
      + macLift.detail + ", sha " + (macLift.back ? "restored" : "differs"));
    const useLift = await liftCore("plant:challenge-use", async () => {
      const p = await world();
      const issued = await challenge(p);
      const a = await helloAs(p, p.desk, { nonce: issued });
      const b = await helloAs(p, p.desk, { nonce: issued });
      return a.status === 200 && b.status === 200;
    });
    check(useLift.turned && useLift.back, "5f lifting plant:challenge-use lets one challenge open two sessions, and the product file is never written: "
      + useLift.detail + ", sha " + (useLift.back ? "restored" : "differs"));
    const windowLift = await liftCore("plant:challenge-window", async () => {
      const p = await world();
      p.R.clock.now = 10000;
      const issued = await challenge(p);
      p.R.clock.now += 5 * MIN + 1;
      const got = await helloAs(p, p.desk, { nonce: issued });
      return got.status === 200;
    });
    check(windowLift.turned && windowLift.back, "5g lifting plant:challenge-window lets a challenge older than 5 minutes open a session, and the product file is never written: "
      + windowLift.detail + ", sha " + (windowLift.back ? "restored" : "differs"));
    const usedLift = await liftCore("plant:challenge-used", async () => {
      const p = await world();
      const issued = await challenge(p);
      const a = await helloAs(p, p.desk, { nonce: issued });
      const b = await helloAs(p, p.desk, { nonce: issued });
      return a.status === 200 && b.status === 200;
    });
    check(usedLift.turned && usedLift.back, "5h lifting plant:challenge-used lets a spent challenge open a second session, and the product file is never written: "
      + usedLift.detail + ", sha " + (usedLift.back ? "restored" : "differs"));
    const dropLift = await liftCore("plant:challenge-drop", async () => {
      const p = await world();
      const opened = await helloAs(p, p.desk);
      const box = p.R.stores.get(p.rt);
      box.put("ch:" + "cd".repeat(16), { at: 1, n: 1 });
      await since(p, opened.json && opened.json.session);
      return box.list("ch:").length === 1;
    });
    check(dropLift.turned && dropLift.back, "5i lifting plant:challenge-drop leaves a ch: row after the next prune, and the product file is never written: "
      + dropLift.detail + ", sha " + (dropLift.back ? "restored" : "differs"));
  }
  {
    const shapeLift = await liftCore("plant:hello-shape", async () => {
      const p = await world();
      const got = await helloAs(p, p.desk, { sig: "ab".repeat(64) });
      return got.status === 200;
    });
    check(shapeLift.turned && shapeLift.back, "6o lifting plant:hello-shape lets a hello with a bad signature open a session, and the product file is never written: "
      + shapeLift.detail + ", sha " + (shapeLift.back ? "restored" : "differs"));
    const keyLift = await liftCore("plant:token-key", async () => {
      const p = await world();
      const token = hex(32), id = hex(16), who = keyPair(true);
      await invites(p, [{ id, hash: sha(token) }], []);
      for (let i = 1; i <= 20; i++) await tokenHello(p, id, "wrong-" + i, null, who);
      const right = await tokenHello(p, id, token, null, who);
      return right.status === 200;
    });
    check(keyLift.turned && keyLift.back, "7j lifting plant:token-key lets a key past its twenty wrong tokens bind with the right one, and the product file is never written: "
      + keyLift.detail + ", sha " + (keyLift.back ? "restored" : "differs"));
    const capLift = await liftCore("plant:try-cap", async () => {
      const p = await world();
      const token = hex(32), id = hex(16);
      await invites(p, [{ id, hash: sha(token) }], []);
      for (let i = 0; i < 64; i++) await tokenHello(p, id, "nope-" + i);
      p.R.clock.now += C.CHALLENGE_MS + 1;
      await tokenHello(p, id, "nope-64");
      return p.R.stores.get(p.rt).list("tf:" + id + ":").length === 65;
    });
    check(capLift.turned && capLift.back, "7k lifting plant:try-cap keeps a sixty-fifth key's wrong try once the spent challenges have expired, and the product file is never written: "
      + capLift.detail + ", sha " + (capLift.back ? "restored" : "differs"));
    const spendTry = await liftCore("plant:try-spend", async () => {
      const p = await world();
      const token = hex(32), id = hex(16), who = keyPair(true);
      await invites(p, [{ id, hash: sha(token) }], []);
      const nonce = await challenge(p);
      await tokenHello(p, id, "nope", nonce, who);
      const again = await tokenHello(p, id, token, nonce, who);
      return again.status === 200;
    });
    check(spendTry.turned && spendTry.back, "7l lifting plant:try-spend lets a wrong token's challenge bind on the retry, and the product file is never written: "
      + spendTry.detail + ", sha " + (spendTry.back ? "restored" : "differs"));
    const challengeCap = await liftCore("plant:challenge-cap", async () => {
      const p = await world();
      const ids = [];
      for (let n = 0; n < 4; n++) {
        const id = hex(16);
        ids.push(id);
        await invites(p, [{ id, hash: sha(hex(32)) }], []);
      }
      for (let n = 0; n < 4; n++) for (let i = 0; i < 64; i++) await tokenHello(p, ids[n], "nope-" + n + "-" + i);
      const overId = hex(16);
      await invites(p, [{ id: overId, hash: sha(hex(32)) }], []);
      const last = await tokenHello(p, overId, "nope-over");
      return p.R.stores.get(p.rt).list("chu:").length > 256 || !refused(last, "rate");
    });
    check(challengeCap.turned && challengeCap.back, "936b lifting plant:challenge-cap lets a fifth invitation's wrong try keep a 257th spent challenge, and the product file is never written: "
      + challengeCap.detail + ", sha " + (challengeCap.back ? "restored" : "differs"));
    const shareLift = await liftCore("plant:challenge-share", async () => {
      const p = await world();
      const id = hex(16);
      await invites(p, [{ id, hash: sha(hex(32)) }], []);
      for (let i = 0; i < 256; i++) await tokenHello(p, id, "nope-" + i);
      const hello = await helloAs(p, p.desk);
      return hello.status !== 200;
    });
    check(shareLift.turned && shareLift.back, "936j lifting plant:challenge-share lets one invitation's wrong tries fill the spent challenges, so an enrolled key's hello is refused, and the product file is never written: "
      + shareLift.detail + ", sha " + (shareLift.back ? "restored" : "differs"));
    const devFreshLift = await liftCore("plant:devices-fresh", async () => {
      const w = await world();
      const got = await withVerifyCount(() => call(w.R, "POST", "/relay/v1/t/" + w.rt + "/devices", { json: {
        keys: w.devs, rev: w.rev + 1, t: w.R.clock.now - 5 * MIN - 1, sig: "ab".repeat(64) } }));
      return !refused(got.r, "nonce-stale") && got.n > 0;
    });
    check(devFreshLift.turned && devFreshLift.back, "934j lifting plant:devices-fresh checks that garbage signature, and the product file is never written: "
      + devFreshLift.detail + ", sha " + (devFreshLift.back ? "restored" : "differs"));
    const invFreshLift = await liftCore("plant:invites-fresh", async () => {
      const w = await world();
      const got = await withVerifyCount(() => call(w.R, "POST", "/relay/v1/t/" + w.rt + "/invites", { json: {
        add: [{ id: hex(16), hash: sha(hex(32)) }], drop: [], t: w.R.clock.now - 5 * MIN - 1, sig: "ab".repeat(64) } }));
      return !refused(got.r, "nonce-stale") && got.n > 0;
    });
    check(invFreshLift.turned && invFreshLift.back, "934k lifting plant:invites-fresh checks that garbage signature, and the product file is never written: "
      + invFreshLift.detail + ", sha " + (invFreshLift.back ? "restored" : "differs"));
    const devUnsigned = await liftCore("plant:devices-unsigned", async () => {
      const w = await world();
      const got = await call(w.R, "POST", "/relay/v1/t/" + w.rt + "/devices", { json: {
        keys: w.devs, rev: w.rev, t: w.R.clock.now, sig: "ab".repeat(64) } });
      return !refused(got, "bad-signature");
    });
    check(devUnsigned.turned && devUnsigned.back, "936d lifting plant:devices-unsigned tells an unsigned devices call the stored rev, and the product file is never written: "
      + devUnsigned.detail + ", sha " + (devUnsigned.back ? "restored" : "differs"));
    const invUnsigned = await liftCore("plant:invites-unsigned", async () => {
      const w = await world();
      const add = [{ id: hex(16), hash: sha(hex(32)) }];
      const t = w.R.clock.now;
      const first = await invites(w, add, [], { t });
      const again = await call(w.R, "POST", "/relay/v1/t/" + w.rt + "/invites", { json: {
        add, drop: [], t, sig: "ab".repeat(64) } });
      return first.status === 200 && !refused(again, "bad-signature");
    });
    check(invUnsigned.turned && invUnsigned.back, "936f lifting plant:invites-unsigned tells an unsigned repeat that the body was stored, and the product file is never written: "
      + invUnsigned.detail + ", sha " + (invUnsigned.back ? "restored" : "differs"));
    const bindingDrop = await liftCore("plant:binding-drop", async () => {
      const p = await world();
      const who = keyPair(true);
      const token = hex(32), id = hex(16);
      await invites(p, [{ id, hash: sha(token) }], []);
      const hello = await tokenHello(p, id, token, null, who);
      p.R.clock.now += C.KEEP_MS + 1;
      await since(p, await sessionOf(p, p.lead));
      return hello.status === 200 && p.R.stores.get(p.rt).get("bk:" + who.keyId) !== undefined;
    });
    check(bindingDrop.turned && bindingDrop.back, "936h lifting plant:binding-drop leaves a bk row after its invitation is pruned, and the product file is never written: "
      + bindingDrop.detail + ", sha " + (bindingDrop.back ? "restored" : "differs"));
    const pageLift = await liftCore("plant:kx-page", async () => {
      const p = await world();
      const pb = p.R.stores.get(p.rt);
      const future = String(10 * DAY).padStart(16, "0");
      for (let i = 0; i < 10000; i++) pb.put("kx:" + future + ":" + i.toString(16).padStart(32, "0"), "tomb");
      let n = 0;
      const real = pb.list.bind(pb);
      pb.list = (prefix, opts) => {
        const rows = real(prefix, opts);
        if (prefix === "kx:") n += rows.length;
        return rows;
      };
      await since(p, await sessionOf(p, p.lead));
      return n === 10000;
    });
    check(pageLift.turned && pageLift.back, "934p lifting plant:kx-page reads every future kx row, and the product file is never written: "
      + pageLift.detail + ", sha " + (pageLift.back ? "restored" : "differs"));
    const markLift = await liftCore("plant:spent-mark", async () => {
      const p = await world();
      const token = hex(32), id = hex(16);
      await invites(p, [{ id, hash: sha(token) }], []);
      await tokenHello(p, id, token);
      p.R.clock.now += C.KEEP_MS + 1;
      await since(p, await sessionOf(p, p.lead));
      const late = await tokenHello(p, id, token);
      return !refused(late, "token-spent");
    });
    check(markLift.turned && markLift.back, "934r lifting plant:spent-mark lets a pruned token hello answer as anything but spent, and the product file is never written: "
      + markLift.detail + ", sha " + (markLift.back ? "restored" : "differs"));
  }
  /* A re-enrol deletes the session marked removed. Lifting that line leaves the old bearer removed, and the row standing. */
  {
    const readd = await liftCore("plant:readd-session", async () => {
      const w = await world();
      const a = await helloAs(w, w.desk);
      const deskS = a.json.session;
      await devices(w, w.devs.slice(1));
      const back = await devices(w, w.devs);
      const old = await since(w, deskS);
      return back.status === 200 && refused(old, "removed") && sessionRemoved(w, w.desk.keyId);
    });
    check(readd.turned && readd.back,
      "3s lifting plant:readd-session leaves the withdrawn session standing as removed (FAIL 3i a key enrolled again opens a new session, and the session it held when withdrawn does not stay: the old bearer still answers removed): "
      + readd.detail + ", sha " + (readd.back ? "restored" : "differs"));
  }
  /* E4: once the relay has accepted an invitation's request, the desk that asked withdraws it with a deletion of that request on the
     invitation's session. The lead no longer reads it, a yes on its way does not enrol the key, and a request sent again asks anew. */
  {
    const inviteRow = (w, id) => w.R.stores.get(w.rt).get("inv:" + id) || {};
    const deletionOf = (w, who, place, supersedes, counter, signer) => {
      const b = B.seal({ relayTeamId: w.rt, epoch: 1, teamKey: crypto.randomBytes(32), writer: { keyId: who.keyId, privateKey: (signer || who).privateKey },
        path: "desks/" + place.slice(5) + "/join.json", body: "", counter, place, kind: "delete", supersedes });
      return b;
    };
    const answerOf = (w, id, counter) => {
      const b = B.seal({ relayTeamId: w.rt, epoch: 1, teamKey: crypto.randomBytes(32), writer: { keyId: w.lead.keyId, privateKey: w.lead.privateKey },
        path: "join-answer.json", body: "{}", counter, kind: "file", id });
      b.place = "answer:" + id;
      return b;
    };
    /* A desk asks by invitation and its request is up: the relay has accepted it. */
    async function asked(w) {
      const token = hex(32), id = hex(16), who = keyPair(true), place = "desk:k-" + hex(8);
      w.R.clock.now += 1;
      await invites(w, [{ id, hash: sha(token) }], []);
      const hello = await boundHello(w, who, id, token);
      const s = hello.json && hello.json.session;
      const ask = sealJoin(w, who, 1, place);
      const up = await put(w, s, ask, { extra: { pub: who.pub } });
      return { id, who, place, s, ask, ok: hello.status === 200 && up.status === 200 };
    }
    /* Withdraw, then the lead's yes on its way: the key in a new set, and the answer joined. */
    async function withdrawnYes() {
      const w = await world();
      const a = await asked(w);
      const lead = await sessionOf(w, w.lead);
      const gone = await put(w, a.s, deletionOf(w, a.who, a.place, a.ask.id, 2));
      const old = await getBlob(w, lead, a.ask.id);
      const listed = await since(w, lead);
      const del = (listed.json || []).filter(e => e.meta && e.meta.writer === a.who.keyId && e.meta.del === true).length;
      const yes = await devices(w, w.devs.concat([{ id: a.who.keyId, pub: a.who.pub, desk: a.place.slice(5) }]));
      const answered = await put(w, lead, answerOf(w, a.id, 9));
      const row = inviteRow(w, a.id);
      const enrolled = w.R.stores.get(w.rt).get("dev:" + a.who.keyId) !== undefined;
      const again = await helloAs(w, a.who);
      return { w, a, ok: a.ok, gone: gone.status, old: old.status, del, yes: yes.json && yes.json.error || yes.status,
        answered: answered.json && answered.json.error || answered.status, withdrawn: row.withdrawn === true, uploaded: row.uploaded === true,
        enrolled, invite: !!(again.json && again.json.invite === true) };
    }
    const withdrawnOk = g => g.ok && g.gone === 200 && g.old === 410 && g.del === 1 && g.yes === "withdrawn" && g.answered === "withdrawn"
      && g.withdrawn && !g.uploaded && !g.enrolled && g.invite;
    const told = g => JSON.stringify(Object.assign({}, g, { w: undefined, a: undefined }));
    const g = await withdrawnYes();
    check(withdrawnOk(g), "995a a desk withdraws the request the relay has accepted: the lead no longer reads it and is listed its deletion, and the lead's yes on its way"
      + " neither enrols the key nor takes the answer joined: " + told(g));
    /* Ask again: the same key sends its request anew on the same invitation's session, and the lead's yes then enrols it. */
    async function askedAgain() {
      const r = await withdrawnYes();
      const { w, a } = r;
      const lead = await sessionOf(w, w.lead);
      const s = (await helloAs(w, a.who)).json.session;
      const prior = (w.R.stores.get(w.rt).list("blob:").map(([, m]) => m).find(m => m.writer === a.who.keyId && m.del) || {}).id;
      const anew = B.seal({ relayTeamId: w.rt, epoch: 1, teamKey: crypto.randomBytes(32), writer: { keyId: a.who.keyId, privateKey: a.who.privateKey },
        path: "desks/" + a.place.slice(5) + "/join.json", body: "ask 3", counter: 3, place: a.place, kind: "file", supersedes: prior });
      const re = await put(w, s, anew, { extra: { pub: a.who.pub } });
      const listed = (await since(w, lead)).json || [];
      const seen = listed.some(e => e.meta && e.meta.id === anew.id && e.meta.del === false && e.meta.pub === a.who.pub);
      const row = inviteRow(w, a.id);
      const yes = await devices(w, w.devs.concat([{ id: a.who.keyId, pub: a.who.pub, desk: a.place.slice(5) }]));
      const after = await helloAs(w, a.who);
      const device = after.status === 200 && after.json.invite !== true;
      const reads = device ? (await since(w, after.json.session)).status : 0;
      return { first: withdrawnOk(r), re: re.status, seen, withdrawn: row.withdrawn === true, uploaded: row.uploaded === true, yes: yes.status, device, reads };
    }
    const againOk = b => b.first && b.re === 200 && b.seen && !b.withdrawn && b.uploaded && b.yes === 200 && b.device && b.reads === 200;
    const b = await askedAgain();
    check(againOk(b), "995b after a withdrawal the desk asks again on the same invitation: the lead reads the request anew, and its yes enrols the key with no new invitation: "
      + JSON.stringify(b));
    /* A withdrawal not from the desk that asked: an enrolled desk on its own session, another invitation's desk on its own, a call with the
       team's id and no session, and a deletion on the asking desk's session signed by another key. Each is refused and the request stays. */
    async function forged() {
      const w = await world();
      const a = await asked(w), x = await asked(w);
      const deskS = await sessionOf(w, w.desk);
      const byDesk = await put(w, deskS, deletionOf(w, w.desk, "desk:" + w.deskId, a.ask.id, 5));
      const byOther = await put(w, x.s, deletionOf(w, x.who, x.place, a.ask.id, 5));
      const byNobody = await put(w, null, deletionOf(w, a.who, a.place, a.ask.id, 5));
      const bySigner = await put(w, a.s, deletionOf(w, a.who, a.place, a.ask.id, 6, x.who));
      const lead = await sessionOf(w, w.lead);
      const still = await getBlob(w, lead, a.ask.id);
      const row = inviteRow(w, a.id);
      return { ok: a.ok && x.ok, desk: byDesk.json && byDesk.json.error, other: byOther.json && byOther.json.error, nobody: byNobody.status,
        signer: bySigner.json && bySigner.json.error, still: still.status, withdrawn: row.withdrawn === true };
    }
    const forgedOk = f => f.ok && f.desk === "outside-place" && f.other === "outside-place" && f.nobody === 401 && f.signer === "bad-signature"
      && f.still === 200 && !f.withdrawn;
    const f = await forged();
    check(forgedOk(f), "995c a withdrawal from an enrolled desk, from another invitation's desk, with no session, or signed by another key is refused, and the request stays: "
      + JSON.stringify(f));
    const devLift = await liftCore("plant:e4-devices", async () => !withdrawnOk(await withdrawnYes()));
    check(devLift.turned && devLift.back, "995d lifting plant:e4-devices lets the lead's yes on its way enrol a key whose request was withdrawn (FAIL 995a: the yes enrols the key): "
      + devLift.detail + ", sha " + (devLift.back ? "restored" : "differs"));
    const againLift = await liftCore("plant:e4-ask-again", async () => { const x = await askedAgain(); return x.first && x.re === 200 && !againOk(x); });
    check(againLift.turned && againLift.back, "995e lifting plant:e4-ask-again leaves the request withdrawn after it is sent anew, so the lead's yes is refused (FAIL 995b: the yes does not enrol): "
      + againLift.detail + ", sha " + (againLift.back ? "restored" : "differs"));
    const chainLift = await liftCore("plant:put-chain", async () => { const x = await forged(); return x.ok && x.still !== 200; });
    check(chainLift.turned && chainLift.back, "995f lifting plant:put-chain lets an enrolled desk's deletion take the request away (FAIL 995c: the request is no longer served): "
      + chainLift.detail + ", sha " + (chainLift.back ? "restored" : "differs"));
    /* E5: one key, two invitations. The desk withdraws its request on the first, then takes a new link: a token hello and a request
       on the second. That request is the key's current one, so the lead's yes enrols it; and before the yes, the key's own hello
       resumes the second invitation's session, so the desk reads the answer the lead wrote to the request it answers. The first
       invitation's id sorts before the second's, so a hello that took the first row in the store's order would land on the first. */
    async function secondLink() {
      const w = await world();
      const who = keyPair(true), place = "desk:k-" + hex(8);
      const id1 = "00" + hex(15), id2 = "ff" + hex(15), tok1 = hex(32), tok2 = hex(32);
      w.R.clock.now += 1;
      await invites(w, [{ id: id1, hash: sha(tok1) }], []);
      const s1 = (await boundHello(w, who, id1, tok1)).json.session;
      const ask1 = sealJoin(w, who, 1, place);
      const up1 = await put(w, s1, ask1, { extra: { pub: who.pub } });
      const del = deletionOf(w, who, place, ask1.id, 2);
      const gone = await put(w, s1, del);
      w.R.clock.now += 1;
      await invites(w, [{ id: id2, hash: sha(tok2) }], []);
      w.R.clock.now += 1;
      const hello2 = await boundHello(w, who, id2, tok2);
      const ask2 = B.seal({ relayTeamId: w.rt, epoch: 1, teamKey: crypto.randomBytes(32), writer: { keyId: who.keyId, privateKey: who.privateKey },
        path: "desks/" + place.slice(5) + "/join.json", body: "ask 3", counter: 3, place, kind: "file", supersedes: del.id });
      const up2 = await put(w, hello2.json && hello2.json.session, ask2, { extra: { pub: who.pub } });
      const lead = await sessionOf(w, w.lead);
      const answered = await put(w, lead, answerOf(w, id2, 9));
      const resumed = await helloAs(w, who);
      const read = await getBlob(w, resumed.json && resumed.json.session, id2);
      const yes = await devices(w, w.devs.concat([{ id: who.keyId, pub: who.pub, desk: place.slice(5) }]));
      const after = await helloAs(w, who);
      return { up1: up1.status, gone: gone.status, up2: up2.status, answered: answered.status, read: read.status,
        yes: yes.json && yes.json.error || yes.status, device: after.status === 200 && after.json.invite !== true,
        first: !!inviteRow(w, id1).withdrawn };
    }
    const secondOk = x => x.up1 === 200 && x.gone === 200 && x.up2 === 200 && x.answered === 200 && x.read === 200 && x.yes === 200 && x.device && !x.first;
    const second = await secondLink();
    check(secondOk(second), "995o a desk that withdrew its request on one invitation asks on a new one: that request ends the withdrawal, the key's hello resumes the new"
      + " invitation's session and reads the lead's answer to it, and the lead's yes enrols the key: " + JSON.stringify(second));
    const clearLift = await liftCore("plant:e5-clear", async () => { const x = await secondLink(); return x.up2 === 200 && x.yes === "withdrawn"; });
    check(clearLift.turned && clearLift.back, "995p lifting plant:e5-clear leaves the first invitation's withdrawal standing, so the lead's yes on the second is refused (FAIL 995o: yes withdrawn): "
      + clearLift.detail + ", sha " + (clearLift.back ? "restored" : "differs"));
    const newestLift = await liftCore("plant:e5-newest", async () => { const x = await secondLink(); return x.up2 === 200 && x.answered === 200 && x.read !== 200; });
    check(newestLift.turned && newestLift.back, "995q lifting plant:e5-newest resumes the first invitation's session, which is not served the answer to the second (FAIL 995o: read not 200): "
      + newestLift.detail + ", sha " + (newestLift.back ? "restored" : "differs"));
    /* G2: the lead moves the team to epoch 2 after the request, and the desk's withdrawal, sealed at the request's epoch 1, is taken. */
    async function movedWithdraw() {
      const w = await world();
      const a = await asked(w);
      const lead = await sessionOf(w, w.lead);
      const move = await put(w, lead, sealAs(w, w.lead, "etiuda-team.json", 7, { epoch: 2 }));
      const team = w.R.stores.get(w.rt).get("team") || {};
      const gone = await put(w, a.s, deletionOf(w, a.who, a.place, a.ask.id, 8));
      const old = await getBlob(w, lead, a.ask.id);
      const yes = await devices(w, w.devs.concat([{ id: a.who.keyId, pub: a.who.pub, desk: a.place.slice(5) }]));
      return { ok: a.ok, move: move.status, epoch: team.epoch, gone: gone.json && gone.json.error || gone.status, old: old.status,
        withdrawn: inviteRow(w, a.id).withdrawn === true, yes: yes.json && yes.json.error || yes.status };
    }
    const movedOk = x => x.ok && x.move === 200 && x.epoch === 2 && x.gone === 200 && x.old === 410 && x.withdrawn && x.yes === "withdrawn";
    const mv = await movedWithdraw();
    check(movedOk(mv), "995w after the lead moves the team to a new epoch, the desk's withdrawal sealed at the request's epoch is taken, the request is no longer"
      + " served, and the lead's yes is refused: " + JSON.stringify(mv));
    const epochLift = await liftCore("plant:g2-withdraw-epoch", async () => { const x = await movedWithdraw(); return x.ok && x.epoch === 2 && x.gone === "epoch" && x.old === 200; });
    check(epochLift.turned && epochLift.back, "995x lifting plant:g2-withdraw-epoch refuses that withdrawal as epoch, and the request stays (FAIL 995w: gone epoch): "
      + epochLift.detail + ", sha " + (epochLift.back ? "restored" : "differs"));
    /* A session stands on the service key of the grant in force. Once that key is revoked, the withdrawal's session is refused
       before its own checks, and a yes enrols nothing. The request stays, because the deletion was not taken. */
    async function revokedWithdraw() {
      const R = relayEnv();
      R.clock.now = 1700000000000;
      const w = { R, rt: hex(16), lead: keyPair(false), desk: keyPair(true), other: keyPair(true), rev: 0, devs: [] };
      w.deskId = "k-" + hex(8);
      w.otherId = "k-" + hex(8);
      const made = await call(R, "POST", "/relay/v1/teams", { json: createBody(w.rt, w.lead, R.clock.now,
        { grant: K.delegatedGrantFor(w.lead.pub, R.clock.now) }) });
      w.devs = [{ id: w.desk.keyId, pub: w.desk.pub, desk: w.deskId }, { id: w.other.keyId, pub: w.other.pub, desk: w.otherId }];
      const enrolled = made.status === 200 ? await devices(w, w.devs) : { status: 0 };
      const a = made.status === 200 && enrolled.status === 200 ? await asked(w) : { ok: false };
      const doc = { kind: "etiuda-revocations", format: 1, serial: 1, keys: [K.DELEGATE.pub],
        sig: { alg: "ed25519", keyId: K.ROOT.id, value: "" } };
      doc.sig.value = crypto.sign(null, Buffer.from("etiuda-revocations\n1\n" + K.DELEGATE.pub, "utf8"), K.ROOT.privateKey).toString("hex");
      R.env.REVOKED = JSON.stringify(doc);
      const gone = a.ok ? await put(w, a.s, deletionOf(w, a.who, a.place, a.ask.id, 2)) : { status: 0, json: null };
      const yes = a.ok ? await devices(w, w.devs.concat([{ id: a.who.keyId, pub: a.who.pub, desk: a.place.slice(5) }])) : { status: 0, json: null };
      const st = R.stores.get(w.rt);
      const still = st && st.get("blob:" + a.ask.id);
      const row = a.ok ? inviteRow(w, a.id) : {};
      return { made: made.status, enrolled: enrolled.status, ok: a.ok === true, grantKey: st && st.get("grantKey") === K.DELEGATE.pub,
        gone: gone.json && gone.json.error || gone.status, yes: yes.json && yes.json.error || yes.status,
        still: !!still && still.del !== true, withdrawn: row.withdrawn === true,
        joined: st && st.get("dev:" + (a.who && a.who.keyId)) !== undefined };
    }
    const revokedOk = x => x.made === 200 && x.enrolled === 200 && x.ok && x.grantKey && x.gone === "revoked" && x.yes === "revoked"
      && x.still && !x.withdrawn && !x.joined;
    const rv = await revokedWithdraw();
    check(revokedOk(rv), "995y a withdrawal on a team whose service key is revoked is refused revoked, the request stays, and a yes enrols nothing: "
      + JSON.stringify(rv));
    /* A sweep keeps the lead's public key and nothing of the request. The same lead making the team again starts a new copy,
       and the withdrawal of the request the sweep removed is not taken on it. */
    async function sweptWithdraw() {
      const w = await world();
      const a = await asked(w);
      w.R.clock.now = 120 * DAY;
      const rang = await w.R.ring(w.rt);
      const st = w.R.stores.get(w.rt);
      const marked = !!st && st.dump().length === 2 && st.get("swept") === w.lead.pub && Number.isSafeInteger(st.get("sweptAt")) && st.get("team") === undefined;
      const whileSwept = await put(w, a.s, deletionOf(w, a.who, a.place, a.ask.id, 2));
      const again = await create(w, w.lead, w.R.clock.now);
      const after = await put(w, a.s, deletionOf(w, a.who, a.place, a.ask.id, 3));
      const team = st.get("team") || {};
      const withdrawn = st.list("inv:").some(([, v]) => v && v.withdrawn === true);
      return { ok: a.ok, rang, marked, whileSwept: whileSwept.json && whileSwept.json.error || whileSwept.status,
        again: again.status, after: after.json && after.json.error || after.status,
        epoch: team.epoch, swept: st.get("swept"), withdrawn };
    }
    const sweptOk = x => x.ok && x.rang === true && x.marked && x.whileSwept === "not-enrolled"
      && x.again === 200 && x.after === "no-hello" && x.epoch === 0 && x.swept === undefined && !x.withdrawn;
    const sw = await sweptWithdraw();
    check(sweptOk(sw), "995z a withdrawal after a sweep is not-enrolled, and after that lead makes the team again it is no-hello and the team carries no withdrawal: "
      + JSON.stringify(sw));
    /* A withdrawal lets its desk go, so a lapse never holds it: once the team is read-only the deletion is taken, the lead reads the
       request as superseded, and after a renewal the lead's yes enrols nothing. The session is opened while the team still works. */
    async function lapsedWithdraw() {
      const w = await world();
      w.R.clock.now = 60 * DAY - MIN;
      const a = await asked(w);
      const opened = w.R.clock.now;
      w.R.clock.now = 60 * DAY;
      const gone = a.ok ? await put(w, a.s, deletionOf(w, a.who, a.place, a.ask.id, 2)) : { status: 0, json: null };
      const st = w.R.stores.get(w.rt);
      const still = a.ok && st.get("blob:" + a.ask.id);
      const row = a.ok ? inviteRow(w, a.id) : {};
      const team = st.get("team") || {};
      const state = C.lapseOf(team, w.R.clock.now).state;
      const old = a.ok ? (await getBlob(w, await sessionOf(w, w.lead), a.ask.id)).status : 0;
      const renewed = (await call(w.R, "POST", "/relay/v1/t/" + w.rt + "/grant", { json: { grant: K.grantFor(w.lead.pub, w.R.clock.now) } })).status;
      const yes = a.ok ? await devices(w, w.devs.concat([{ id: a.who.keyId, pub: a.who.pub, desk: a.place.slice(5) }])) : { status: 0, json: null };
      return { ok: a.ok, opened, gone: gone.json && gone.json.error || gone.status,
        still: !!still && still.del !== true, withdrawn: row.withdrawn === true, state, old, renewed, yes: yes.json && yes.json.error || yes.status };
    }
    const lapsedOk = x => x.ok && x.opened < 60 * DAY && x.state === "read-only" && x.gone === 200 && !x.still && x.withdrawn && x.old === 410
      && x.renewed === 200 && x.yes === "withdrawn";
    const lw = await lapsedWithdraw();
    check(lapsedOk(lw), "996a a withdrawal once the team is read-only is taken: the lead reads the request as superseded, the invitation reads withdrawn,"
      + " and after a renewal the lead's yes is refused withdrawn: " + JSON.stringify(lw));
    const roLift = await liftCore("plant:let-go-withdraw", async () => !lapsedOk(await lapsedWithdraw()));
    check(lapsedOk(lw) && roLift.turned && roLift.back, "996i lifting plant:let-go-withdraw refuses a read-only team's withdrawal team-lapsed (FAIL 996a: the request"
      + " stays): " + roLift.detail + ", sha " + (roLift.back ? "restored" : "differs"));
  }
  /* R's env with every object lookup the Worker makes counted: gets.n is the number of teams.get calls. */
  function counted(R) {
    const gets = { n: 0 };
    const env = Object.assign({}, R.env, { TEAMS: { jurisdiction(j) {
      const s = R.env.TEAMS.jurisdiction(j);
      if (!s) return s;
      const out = { idFromName: n => s.idFromName(n), get: id => { gets.n++; return s.get(id); } };
      if (typeof s.acceptRevocations === "function") out.acceptRevocations = text => s.acceptRevocations(text);
      return out;
    } } });
    return { env, gets };
  }
  /* A request through a Worker, with the object lookups it made counted. */
  async function countedCall(worker, R, method, p, o) {
    const c = counted(R);
    const r = await call(R, method, p, Object.assign({}, o, { worker, env: c.env }));
    return { r, gets: c.gets.n };
  }
  const viaWorker = (worker, R, body) => countedCall(worker, R, "POST", "/relay/v1/teams", { json: body });
  /* As plantCore for relay/worker.mjs: the edited copy is imported from its own folder, beside modules that forward to the live team
     and core modules, and `fn` is handed that module, so the Worker the legs hold is untouched. `edit` maps the file's text to the
     edited text, or to null where what it means to change is absent; `lineLifted(tag)` is the edit that lifts the line carrying a
     plant tag. */
  async function editWorker(edit, fn) {
    const digest = sha(fs.readFileSync(PRODUCT.worker));
    let turned = false, detail = "plant line absent";
    try {
      const edited = edit(fs.readFileSync(PRODUCT.worker, "utf8"));
      if (edited !== null) {
        const dir = copyOf({ "relay/worker.mjs": edited, "relay/team.cjs": forwardTo(PRODUCT.team), "relay/core.cjs": forwardTo(PRODUCT.core) });
        const mod = await import(pathToFileURL(path.join(dir, "relay", "worker.mjs")).href);
        turned = await fn(mod);
        detail = turned ? "the check lifted" : "the check still held";
      }
    } catch (e) {
      detail = e && e.stack ? e.stack : String(e);
    }
    return { turned, back: sha(fs.readFileSync(PRODUCT.worker)) === digest, detail };
  }
  /* A text of team.cjs swapped in a copy, the legs run over the copy, the product file never written. */
  async function swapTeam(from, to, fn) {
    const digest = sha(fs.readFileSync(PRODUCT.team));
    let turned = false, detail = "swap text absent";
    try {
      const text = fs.readFileSync(PRODUCT.team, "utf8");
      if (text.split(from).length === 2) {
        const dir = copyOf({ "relay/team.cjs": text.split(from).join(to), "relay/core.cjs": forwardTo(PRODUCT.core),
          "shell/relay/blob.cjs": forwardTo(PRODUCT.blob) });
        turned = await fn(require(path.join(dir, "relay", "team.cjs")));
        detail = turned ? "the checks lifted" : "a check still held";
      }
    } catch (e) {
      detail = e && e.stack ? e.stack : String(e);
    }
    return { turned, back: sha(fs.readFileSync(PRODUCT.team)) === digest, detail };
  }
  {
    const x = await removedThen(true);
    const session = x.hello.json && x.hello.json.session;
    const resumed = await helloAs(x.w, x.w.desk);
    const quiet = await since(x.w, resumed.json && resumed.json.session);
    const blob = sealJoin(x.w, x.w.desk, 1, "desk:" + x.w.deskId);
    const rs = resumed.json && resumed.json.session;
    const up = await put(x.w, rs, blob, { extra: { pub: x.w.desk.pub } });
    const fetched = await getBlob(x.w, rs, blob.id);
    const sock = await socket(x.w, rs);
    const second = await put(x.w, rs, sealJoin(x.w, x.w.desk, 2, "desk:" + x.w.deskId), { extra: { pub: x.w.desk.pub } });
    /* Since board 922 the key's hello after the upload reopens the invitation's session, for the lead's answer alone: it is no
       key session, and it reads nothing of the team. */
    const later = await helloAs(x.w, x.w.desk);
    const laterSession = later.json && later.json.session;
    const laterList = laterSession ? await since(x.w, laterSession) : null;
    const said = r => (r && r.json && r.json.error) || (r && r.status);
    check(x.hello.status === 200 && x.hello.json.invite === true && resumed.status === 200 && resumed.json.invite === true
      && up.status === 200 && refused(quiet, "removed") && refused(fetched, "removed") && refused(sock, "removed")
      && refused(second, "token-spent") && later.status === 200 && later.json.invite === true && refused(laterList, "removed"),
      "962a a key removed earlier uploads one join through an invitation registered after its removal, and neither reads, nor uploads"
      + " again, nor opens a key session after: token " + said(x.hello) + ", resume " + said(resumed) + ", upload " + said(up)
      + ", list " + said(quiet) + ", fetch " + said(fetched) + ", socket " + said(sock) + ", second " + said(second)
      + ", key after " + said(later) + (later.json && later.json.invite === true ? " (the invitation's session)" : "") + ", its list " + said(laterList) + ", first session " + (session ? "open" : "none"));
    /* A quiet session hears removed for a deletion past its keep, never expired: whether a blob it knew has expired is not
       its to learn (the test architect's hold of 934, 2026-11-10). */
    {
      const qs = laterSession || rs;
      const leadS = await sessionOf(x.w, x.w.lead);
      const del = sealAs(x.w, x.w.lead, "gone.ec", 50, { kind: "delete" });
      const upDel = await put(x.w, leadS, del);
      const store = x.w.R.stores.get(x.w.rt);
      const row = store.get("blob:" + del.id);
      if (row) { row.at = x.w.R.clock.now - C.KEEP_MS - 1; store.put("blob:" + del.id, row); }
      const qHeard = await getBlob(x.w, qs, del.id);
      const leadHeard = await getBlob(x.w, leadS, del.id);
      check(upDel.status === 200 && !!row && refused(qHeard, "removed") && refused(leadHeard, "expired"),
        "934x a quiet session asking for a deletion past its keep hears removed, not expired, while the lead is told expired: "
        + said(qHeard) + ", lead " + said(leadHeard) + ", upload " + said(upDel));
    }
    const early = await removedThen(false);
    const earlyBlob = sealJoin(early.w, early.w.desk, 1, "desk:" + early.w.deskId);
    const earlyUp = await put(early.w, early.hello.json && early.hello.json.session, earlyBlob, { extra: { pub: early.w.desk.pub } });
    check(early.hello.status === 200 && refused(earlyUp, "removed"),
      "962b the same key presenting an invitation registered before its removal is refused: upload " + said(earlyUp));
    /* Two guards stand on this upload since 962m: the removal marks the bound session removed, and the upload's own check
       refuses an invitation registered before the removal. Either alone holds, so both are lifted here. */
    const planted = await liftCore("plant:invite-removed", async () => {
      const inner = await liftCore("plant:withdraw-invite-sessions", async () => {
        const y = await removedThen(false);
        const place = "desk:k-" + hex(8);
        const yBlob = sealJoin(y.w, y.w.desk, 1, place);
        const yUp = await put(y.w, y.hello.json && y.hello.json.session, yBlob, { extra: { pub: y.w.desk.pub } });
        return y.hello.status === 200 && yUp.status === 200;
      });
      return inner.turned && inner.back;
    });
    check(planted.turned && planted.back, "962c lifting plant:invite-removed with plant:withdraw-invite-sessions accepts that earlier invitation's upload, and the product file is never written: "
      + planted.detail + ", sha " + (planted.back ? "unchanged" : "CHANGED"));
    const quietPlant = await liftCore("plant:rejoin-quiet", async () => {
      const y = await removedThen(true);
      const listed = await since(y.w, y.hello.json && y.hello.json.session);
      return y.hello.status === 200 && !refused(listed, "removed");
    });
    check(quietPlant.turned && quietPlant.back, "962d lifting plant:rejoin-quiet drops the removed refusal on that session, and the product file is never written: "
      + quietPlant.detail + ", sha " + (quietPlant.back ? "unchanged" : "CHANGED"));

    /* A key removed after an invitation was registered, the token not yet used: its bound token hello is answered
       removed and spends nothing (edit 2 of the read of ae3b1c5). */
    const unusedFirst = async () => {
      const y = await world();
      const token = hex(32), id = hex(16);
      await invites(y, [{ id, hash: sha(token) }], []);
      y.R.clock.now += 1;
      await devices(y, y.devs.slice(1));
      const hello = await boundHello(y, y.desk, id, token);
      const inv = y.R.stores.get(y.rt).get("inv:" + id);
      return { hello, spent: !!(inv && inv.spent) };
    };
    const unused = await unusedFirst();
    check(refused(unused.hello, "removed") && !unused.spent,
      "962e a removed key's bound token hello on an invitation registered before the removal is answered removed, the token unspent: "
      + said(unused.hello) + ", spent " + unused.spent);
    const unusedPlant = await liftCore("plant:token-removed", async () => {
      const y = await unusedFirst();
      return y.hello.status === 200 || y.spent;
    });
    check(unusedPlant.turned && unusedPlant.back, "962f lifting plant:token-removed opens that hello or spends its token, and the product file is never written: "
      + unusedPlant.detail + ", sha " + (unusedPlant.back ? "unchanged" : "CHANGED"));

    /* A token hello naming the lead key the desk pinned from its invitation: another key, or one not of that shape, is lead-other
       and spends nothing; the team's own lead key opens the session and spends the token; a hello naming none is judged as before. */
    const leadFirst = async () => {
      const y = await world();
      const token = hex(32), id = hex(16);
      await invites(y, [{ id, hash: sha(token) }], []);
      const other = await tokenHello(y, id, token, null, null, { lead: keyPair(false).pub });
      const shape = await tokenHello(y, id, token, null, null, { lead: "ab" });
      const kept = y.R.stores.get(y.rt).get("inv:" + id);
      const right = await tokenHello(y, id, token, null, null, { lead: y.lead.pub });
      const after = y.R.stores.get(y.rt).get("inv:" + id);
      const token2 = hex(32), id2 = hex(16);
      await invites(y, [{ id: id2, hash: sha(token2) }], []);
      const none = await tokenHello(y, id2, token2);
      return { other, shape, unspent: !!kept && !kept.spent, right, spent: !!(after && after.spent), none };
    };
    const lf = await leadFirst();
    check(refused(lf.other, "lead-other") && refused(lf.shape, "lead-other") && lf.unspent && lf.right.status === 200 && lf.spent
      && lf.none.status === 200,
      "jlk1 a token hello naming a lead key that is not the team's lead, or not a key at all, is lead-other and spends nothing; the lead's own key "
      + "opens the session and spends it; a hello naming none opens as before: " + said(lf.other) + ", " + said(lf.shape) + ", unspent " + lf.unspent
      + ", lead's key " + lf.right.status + ", spent " + lf.spent + ", none " + lf.none.status);
    const leadPlant = await liftCore("plant:token-lead", async () => {
      const y = await leadFirst();
      return y.other.status === 200 || !y.unspent;
    });
    check(leadPlant.turned && leadPlant.back, "jlk2 lifting plant:token-lead opens the hello naming another lead key and spends its token, and the product file is never written: "
      + leadPlant.detail + ", sha " + (leadPlant.back ? "unchanged" : "CHANGED"));

    /* A key removed while holding a bound, unuploaded invitation registered before the removal: its key hello is answered
       removed, never the invitation's session again (edit 3). */
    const heldFirst = async () => {
      const y = await removedThen(false);
      return helloAs(y.w, y.w.desk);
    };
    const heldHello = await heldFirst();
    check(refused(heldHello, "removed"),
      "962g a removed key holding a bound invitation registered before its removal is answered removed on a key hello: " + said(heldHello));
    const heldPlant = await swapCore("registeredAfter(held.inv, gone) && ", "", async () => {
      const r = await heldFirst();
      return r.status === 200 && !!r.json && r.json.invite === true;
    });
    check(heldPlant.turned && heldPlant.back, "962h dropping registeredAfter from the removed key's resume reopens that invitation's session, and the product file is never written: "
      + heldPlant.detail + ", sha " + (heldPlant.back ? "unchanged" : "CHANGED"));

    /* ONE SPELLING FOR A DESK (Argon's review 1 finding 1, and the two Grok reviews of its mend): a desk naming itself any way but its
       branch id is refused at every entry, so no row or session inside holds another spelling. The door's is a4n; an invitation's
       upload is held to the key its hello bound (invite-bound). */
    const rawOf = k => ({ keyId: k.pub, pub: k.pub, privateKey: k.privateKey });
    const spelling = {
      /* The lead's list naming a desk by its raw half is refused whole, and nothing moves. */
      async devices() {
        const y = await world(), p = keyPair(true), rev = y.rev;
        const r = await devices(y, y.devs.concat([{ id: p.pub, pub: p.pub, desk: "k-" + hex(8) }]));
        const st = y.R.stores.get(y.rt);
        return { ok: refused(r, "bad-signature") && y.rev === rev && st.get("dev:" + p.pub) === undefined && st.get("dev:" + p.keyId) === undefined,
          detail: JSON.stringify({ list: said(r), rev: [rev, y.rev] }) };
      },
      /* A token hello by the raw half, from a key enrolled and from the same key once removed, is refused and spends nothing. */
      async token() {
        const y = await world(), token = hex(32), id = hex(16);
        await invites(y, [{ id, hash: sha(token) }], []);
        const enrolled = await boundHello(y, rawOf(y.desk), id, token);
        y.R.clock.now += 1;
        await devices(y, y.devs.slice(1));
        const removed = await boundHello(y, rawOf(y.desk), id, token);
        const inv = y.R.stores.get(y.rt).get("inv:" + id);
        return { ok: refused(enrolled, "bad-signature") && refused(removed, "bad-signature") && !(inv && inv.spent),
          detail: JSON.stringify({ enrolled: said(enrolled), removed: said(removed), spent: !!(inv && inv.spent) }) };
      },
      /* A key hello by the raw half is answered as a key on no list, enrolled or removed, and opens nothing even where a row under the
         raw half stands (as a relay before this rule could have kept one); the branch id still opens. */
      async hello() {
        const y = await world();
        const enrolled = await helloAs(y, rawOf(y.desk));
        y.R.stores.get(y.rt).put("dev:" + y.other.pub, { pub: y.other.pub, desk: y.otherId });
        const rowRaw = await helloAs(y, rawOf(y.other));
        await devices(y, y.devs.slice(1));
        const removed = await helloAs(y, rawOf(y.desk));
        const own = await helloAs(y, y.other);
        return { ok: refused(enrolled, "not-enrolled") && refused(rowRaw, "not-enrolled") && refused(removed, "not-enrolled") && own.status === 200,
          detail: JSON.stringify({ enrolled: said(enrolled), rawRow: said(rowRaw), removed: said(removed), ownSpelling: said(own) }) };
      },
    };
    for (const [id, name, line] of [["r2a", "devices", "a lead's list naming a desk by its raw public half is refused whole, and nothing moves"],
      ["r2b", "token", "a token hello by a desk's raw public half, enrolled or removed, is refused and spends no token"],
      ["r2c", "hello", "a key hello by a desk's raw public half is refused as a key on no list, enrolled, removed or with a raw row standing, and the branch id still opens"]]) {
      const r = await spelling[name]();
      check(r.ok, id + " " + line + ": " + r.detail);
    }
    /* A signed list is taken whole or not at all (the test architect's ruling): one malformed entry, a desk named by its raw half,
       enrols nobody, the well-named desk beside it included, and the rev does not move. */
    async function wholeListScene() {
      const y = await world(), good = keyPair(true), bad = keyPair(true), rev = y.rev;
      const r = await devices(y, y.devs.concat([{ id: good.keyId, pub: good.pub, desk: "k-" + hex(8) }, { id: bad.pub, pub: bad.pub, desk: "k-" + hex(8) }]));
      const st = y.R.stores.get(y.rt);
      return { ok: refused(r, "bad-signature") && y.rev === rev && st.get("dev:" + good.keyId) === undefined && st.get("dev:" + bad.pub) === undefined
        && st.get("dev:" + bad.keyId) === undefined, detail: JSON.stringify({ list: said(r), rev: [rev, y.rev], goodEnrolled: st.get("dev:" + good.keyId) !== undefined }) };
    }
    const wholeList = await wholeListScene();
    check(wholeList.ok, "r2g a list with one malformed entry enrols nobody, the well-named desk beside it included, and the rev does not move: " + wholeList.detail);
    if (PLANTS_OFF) skip("r2h lifting plant:devices-shape takes the malformed list (r2g red)");
    else {
      const wl = await liftCore("plant:devices-shape", async () => !(await wholeListScene()).ok);
      check(wl.turned && wl.back, "r2h lifting plant:devices-shape takes the malformed list (r2g red), and the product file is never written: " + wl.detail.split("\n")[0] + ", sha " + (wl.back ? "unchanged" : "CHANGED"));
    }
    for (const [id, tag, name] of [["r2d", "desk-id-devices", "devices"], ["r2e", "desk-id-token", "token"], ["r2f", "desk-id-hello", "hello"]]) {
      const line = id + " lifting plant:" + tag + " lets the raw half in at that entry (its leg red)";
      if (PLANTS_OFF) { skip(line); continue; }
      const p = await liftCore("plant:" + tag, async () => !(await spelling[name]()).ok);
      check(p.turned && p.back, line + ", and the product file is never written: " + p.detail.split("\n")[0] + ", sha " + (p.back ? "unchanged" : "CHANGED"));
    }

    /* The two moments are ordered by the relay's own counter, not its clock (edit 4): a clock stepping back between a
       registration and a removal changes neither answer. */
    const stepBack = async before => {
      const y = await world();
      const token = hex(32), id = hex(16);
      if (before) {
        await invites(y, [{ id, hash: sha(token) }], []);
        y.R.clock.now -= MIN;
        await devices(y, y.devs.slice(1));
      } else {
        await devices(y, y.devs.slice(1));
        y.R.clock.now -= MIN;
        await invites(y, [{ id, hash: sha(token) }], []);
      }
      const hello = await boundHello(y, y.desk, id, token);
      const s = hello.json && hello.json.session;
      const up = s ? await put(y, s, sealJoin(y, y.desk, 1, "desk:" + y.deskId), { extra: { pub: y.desk.pub } }) : null;
      const inv = y.R.stores.get(y.rt).get("inv:" + id);
      return { hello, up, spent: !!(inv && inv.spent) };
    };
    const early2 = await stepBack(true);
    check(refused(early2.hello, "removed") && !early2.spent,
      "962i with the relay's clock stepped back a minute between an invitation and a removal, the removed key's token hello is answered removed, the token unspent: "
      + said(early2.hello) + ", spent " + early2.spent);
    const late2 = await stepBack(false);
    check(late2.hello.status === 200 && late2.hello.json.invite === true && !!late2.up && late2.up.status === 200,
      "962j with the clock stepped back a minute between a removal and a later invitation, that invitation opens and takes the one join: hello "
      + said(late2.hello) + ", upload " + said(late2.up));
    const clockPlant = await swapCore("Number.isSafeInteger(inv.ord) && Number.isSafeInteger(gone.ord) && inv.ord > gone.ord",
      "Number.isSafeInteger(inv.at) && Number.isSafeInteger(gone.at) && inv.at > gone.at", async () => {
        const r = await stepBack(true);
        return r.hello.status === 200 || r.spent;
      });
    check(clockPlant.turned && clockPlant.back, "962k ordering by the clock again opens that earlier invitation to the removed key, and the product file is never written: "
      + clockPlant.detail + ", sha " + (clockPlant.back ? "unchanged" : "CHANGED"));
    const gonePlant = await liftCore("plant:order-gone", async () => {
      const r = await stepBack(false);
      return refused(r.hello, "removed");
    });
    check(gonePlant.turned && gonePlant.back, "962l lifting plant:order-gone leaves a later invitation unordered after the removal, so it is refused, and the product file is never written: "
      + gonePlant.detail + ", sha " + (gonePlant.back ? "unchanged" : "CHANGED"));

    /* A desk enrolled as D binds an invitation's session, and the lead then withdraws D: that session reads nothing more,
       since, a blob and the socket each refused removed, as D's own hello is (Claude alpha's edit to 918, 2026-10-20). */
    const boundThenGone = async () => {
      const y = await world();
      const token = hex(32), id = hex(16);
      await invites(y, [{ id, hash: sha(token) }], []);
      const hello = await boundHello(y, y.desk, id, token);
      const s = hello.json && hello.json.session;
      const before = await since(y, s);
      await devices(y, y.devs.slice(1));
      return { hello, before, list: await since(y, s), fetched: await getBlob(y, s, hex(16)), sock: await socket(y, s),
        again: await helloAs(y, y.desk) };
    };
    const cut = await boundThenGone();
    check(cut.hello.status === 200 && cut.before.status === 200 && refused(cut.list, "removed") && refused(cut.fetched, "removed")
      && refused(cut.sock, "removed") && refused(cut.again, "removed"),
      "962m an invitation's session bound to a key the lead then withdraws reads nothing: list " + said(cut.list) + ", fetch "
      + said(cut.fetched) + ", socket " + said(cut.sock) + ", the key's own hello " + said(cut.again) + " (before the removal, list "
      + said(cut.before) + ")");
    const cutPlant = await liftCore("plant:withdraw-invite-sessions", async () => {
      const r = await boundThenGone();
      return !refused(r.list, "removed");
    });
    check(cutPlant.turned && cutPlant.back, "962n lifting plant:withdraw-invite-sessions drops the removed refusal on that session, and the product file is never written: "
      + cutPlant.detail + ", sha " + (cutPlant.back ? "unchanged" : "CHANGED"));
  }

  /* ---- 963: the code that runs on Cloudflare: sqlStore over real SQLite, RelayTeam's constructor, hibernating sockets ----
     Board 934 (5). relay/test/stand-ins.cjs runs teamObject over a memory store; here RelayTeam (relay/team.cjs) is built over
     relay/test/do-ctx.cjs, whose ctx.storage.sql is node:sqlite, so sqlStore's own SQL, its bounds and limit, runs as written.
     The store under test is the one RelayTeam's constructor hands the core, taken as it passes. */
  {
    const X = require(path.join(ROOT, "relay", "test", "do-ctx.cjs"));
    const TEAM_SRC = path.join(ROOT, "relay", "team.cjs");
    const CORE_SRC = path.join(ROOT, "relay", "core.cjs");
    const FFFF = String.fromCharCode(0xffff);
    const pad16 = n => String(n).padStart(16, "0");
    const idN = n => n.toString(16).padStart(32, "0");
    const keysOf = rows => rows.map(([k]) => k);
    const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
    const T0 = require(TEAM_SRC);

    /* RelayTeam over a ctx, and the store it gave the core: createCore is wrapped on every copy of the core module the
       team module might hold, for the length of the constructor. The wrapper also hands the core the test root (`roots`, the one
       seam a leg has: RelayTeam's constructor passes none, so a team made in production is made under the vendor's root alone). */
    function raise(T, ctx, env) {
      const cores = [...new Set([C, require(CORE_SRC)])], reals = cores.map(c => c.createCore);
      let store = null;
      cores.forEach((c, i) => { c.createCore = deps => { store = deps.store; return reals[i](Object.assign({}, deps, { roots: K.ROOTS })); }; });
      try {
        const team = new T.RelayTeam(ctx, env);
        if (!store) throw new Error("the store RelayTeam built was not seen");
        return { team, store, ctx };
      } finally { cores.forEach((c, i) => { c.createCore = reals[i]; }); }
    }
    const sqlStoreOf = T => raise(T, X.doCtx(), { BLOBS: S.memoryBucket() }).store;

    /* The Worker's env with each team's object a RelayTeam over a ctx of its own, as the namespace makes them. */
    function sqlRelay(T) {
      const env = { BLOBS: S.memoryBucket(), NOW: () => Date.now() }, teams = new Map(), clock = { now: Date.now() };
      /* The kept list, off to the side of any team's table, so it is not a fetch. A create's count is the lead object and then the team. */
      const revokedStore = S.memoryStore();
      const scoped = {
        idFromName(name) { return { name: String(name) }; },
        get(id) {
          return { fetch: request => {
            if (!teams.has(id.name)) teams.set(id.name, raise(T, X.doCtx(), env));
            return teams.get(id.name).team.fetch(request);
          } };
        },
        acceptRevocations(text) { return C.acceptRevocations(text, K.ROOTS, revokedStore); },
      };
      env.TEAMS = { jurisdiction(j) { return j === "eu" ? scoped : null; } };
      return { env, clock, teams, bucket: env.BLOBS };
    }
    const memoryRelay = () => { const R = relayEnv(); R.clock.now = Date.now(); return R; };

    /* ---- the store's own legs, run over the memory store and over sqlStore ---- */
    function listProbe(store) {
      for (const k of ["ab:1", "ab:2", "ab:3", "ab:", "ab", "ab9", "ab;", "aa:9", "ac:0", "a"]) store.put(k, { k, n: k.length });
      const out = {};
      out.prefix = keysOf(store.list("ab:"));
      out.wide = keysOf(store.list("ab"));
      out.value = store.list("ab:").map(([, v]) => v)[1];
      out.after = [keysOf(store.list("ab:", { after: "ab:2" })), keysOf(store.list("ab:", { after: "ab:3" })), keysOf(store.list("ab:", { after: "ab:0" }))];
      out.limit = [keysOf(store.list("ab:", { limit: 2 })), keysOf(store.list("ab:", { after: "ab:1", limit: 1 })), keysOf(store.list("ab:", { limit: 10 }))];
      for (let i = 1; i <= 25; i++) store.put("seq:" + pad16(i), idN(i));
      let after = "seq:" + pad16(0);
      const pages = [];
      for (let n = 0; n < 10; n++) {
        const page = store.list("seq:", { after, limit: 7 });
        if (!page.length) break;
        pages.push(page.map(([, v]) => v));
        after = page[page.length - 1][0];
      }
      out.walk = { sizes: pages.map(p => p.length), flat: [].concat(...pages) };
      return out;
    }
    const WANT = {
      prefix: ["ab:1", "ab:2", "ab:3"], wide: ["ab9", "ab:", "ab:1", "ab:2", "ab:3", "ab;"], value: { k: "ab:2", n: 4 },
      after: [["ab:3"], [], ["ab:1", "ab:2", "ab:3"]],
      limit: [["ab:1", "ab:2"], ["ab:2"], ["ab:1", "ab:2", "ab:3"]],
      walk: { sizes: [7, 7, 7, 4], flat: Array.from({ length: 25 }, (_, i) => idN(i + 1)) },
    };
    function kvProbe(store) {
      store.put("k1", { a: 1 });
      store.put("k1", { a: 2, s: "caf\u00e9 \"quoted\"" });
      const out = { over: store.get("k1"), absent: store.get("nope") === undefined };
      store.put("k2", [1, 2]);
      store.del("k2");
      store.del("never");
      out.deleted = store.get("k2") === undefined;
      out.keys = keysOf(store.list("k"));
      return out;
    }
    const WANT_KV = { over: { a: 2, s: "caf\u00e9 \"quoted\"" }, absent: true, deleted: true, keys: ["k1"] };
    function atomicProbe(store) {
      const out = {};
      out.value = store.atomic(() => { store.put("t1", 1); return "done"; });
      try { store.atomic(() => { store.put("t2", 1); store.put("t1", 99); throw new Error("stop"); }); out.threw = false; }
      catch (e) { out.threw = e.message; }
      out.t1 = store.get("t1");
      out.t2 = store.get("t2") === undefined;
      return out;
    }
    const WANT_ATOMIC = { value: "done", threw: "stop", t1: 1, t2: true };

    const memList = listProbe(S.memoryStore()), memKv = kvProbe(S.memoryStore()), memAtomic = atomicProbe(S.memoryStore());
    const sqlList = T => listProbe(sqlStoreOf(T)), sqlKv = T => kvProbe(sqlStoreOf(T)), sqlAtomic = T => atomicProbe(sqlStoreOf(T));

    const sl = sqlList(T0);
    const okA = (m, s) => same(m.prefix, WANT.prefix) && same(s.prefix, WANT.prefix) && same(m.wide, WANT.wide) && same(s.wide, WANT.wide)
      && same(m.value, WANT.value) && same(s.value, WANT.value);
    const okB = (m, s) => same(m.after, WANT.after) && same(s.after, WANT.after);
    const okC = (m, s) => same(m.limit, WANT.limit) && same(s.limit, WANT.limit);
    const okD = (m, s) => same(m.walk, WANT.walk) && same(s.walk, WANT.walk);
    check(okA(memList, sl),
      "963a list over sqlStore on real SQLite bounds its keys by the prefix as the memory store does: a key just outside it, below or above,"
      + " the prefix itself and a longer neighbour are not returned: " + JSON.stringify(sl.prefix) + ", wider prefix " + JSON.stringify(sl.wide));
    check(okB(memList, sl),
      "963b list's after resumes strictly after the key given, over sqlStore as over memory: after the middle key, after the last, and before the first: "
      + JSON.stringify(sl.after));
    check(okC(memList, sl),
      "963c list's limit cuts at the count, alone and with an after, over sqlStore as over memory: " + JSON.stringify(sl.limit));
    check(okD(memList, sl),
      "963d paging seq keys by after and a limit of 7 over sqlStore reads 25 rows as pages of " + sl.walk.sizes.join("+")
      + ", missing none, repeating none, in order, as the memory store does");
    const sk = sqlKv(T0);
    check(same(memKv, WANT_KV) && same(sk, WANT_KV),
      "963e sqlStore's put overwrites a key and keeps its JSON exactly, an absent key reads undefined and a deleted one is gone, as in memory: "
      + JSON.stringify(sk));
    const sa = sqlAtomic(T0);
    check(same(memAtomic, WANT_ATOMIC) && same(sa, WANT_ATOMIC),
      "963f sqlStore's atomic returns its function's value, and when the function throws it rolls every write back and rethrows, as in memory: "
      + JSON.stringify(sa));

    /* ---- the core's paths that read through list, over RelayTeam on real SQLite and over the memory object ---- */
    async function trace(w) {
      const out = {}, tail = r => r.json && r.json.error ? r.json.error : r.status;
      const ids = [4, 2, 5, 1, 3].map(idN), toks = {};
      for (const id of ids) toks[id] = hex(32);
      const added = await invites(w, ids.map(id => ({ id, hash: sha(toks[id]) })), []);
      const h2 = await tokenHello(w, idN(2), toks[idN(2)]), h4 = await tokenHello(w, idN(4), toks[idN(4)]);
      const lead = await sessionOf(w, w.lead), deskS = await sessionOf(w, w.desk);
      const states = async () => (await call(w.R, "GET", "/relay/v1/t/" + w.rt + "/states", { token: lead })).json.states;
      const last = id => id.slice(-1);
      const before = await states();
      out.added = [added.status, h2.status, h4.status];
      out.states = before.map(s => last(s.id) + ":" + s.state);
      out.usedAt = before.filter(s => s.state === "used").map(s => typeof s.usedAt);
      const dropped = await invites(w, [], [idN(1), idN(2)]);
      out.dropped = [dropped.status, dropped.json.dropped.map(last), dropped.json.used.map(last)];
      const wrap = token => call(w.R, "GET", "/relay/v1/t/" + w.rt + "/wrap", { token });
      out.wraps = [tail(await wrap(h2.json.session)), tail(await wrap(h4.json.session))];
      out.states2 = (await states()).map(s => last(s.id) + ":" + s.state);
      const read = await since(w, deskS, 0);
      const gone = await devices(w, w.devs.slice(1));
      out.desk = [read.status, gone.status, tail(await since(w, deskS, 0))];
      for (let i = 1; i <= 3; i++) await put(w, lead, sealAs(w, w.lead, "guide" + i + ".ec", i));
      out.since = [];
      for (const n of [0, 1, 3]) out.since.push((await since(w, lead, n)).json.map(x => x.seq));
      return out;
    }
    const WANT_TRACE = {
      added: [200, 200, 200], states: ["1:unused", "2:used", "3:unused", "4:used", "5:unused"], usedAt: ["number", "number"],
      dropped: [200, ["1", "2"], ["2"]], wraps: ["no-hello", "not-enrolled"], states2: ["3:unused", "4:used", "5:unused"],
      desk: [200, 200, "removed"], since: [[1, 2, 3], [2, 3], []],
    };
    async function pruneProbe(w, store, at) {
      const A = idN(0xa), B = idN(0xb), Cc = idN(0xc), D = idN(0xd), E = idN(0xe);
      const tomb = (id, t) => { store.put("kx:" + pad16(t) + ":" + id, "tomb"); store.put("tomb:" + id, { writer: "k-x", why: "superseded", until: t }); };
      tomb(Cc, at + 24 * 60 * 60 * 1000);
      tomb(A, at - 5000);
      tomb(B, at - 9000);
      const spent = (id, when) => store.put("inv:" + id, { hash: sha(id), fails: 0, spent: true, spentAt: when, uploaded: false, at: when, key: "k-x" });
      spent(D, at - C.KEEP_MS - 1000);
      spent(E, at - 1000);
      store.put("orphan:objects/x", 1);
      const lead = await sessionOf(w, w.lead);
      const r = await since(w, lead, 0);
      return { status: r.status, kx: store.list("kx:").map(([k]) => k.slice(20)), tombs: [A, B, Cc].map(id => store.get("tomb:" + id) !== undefined),
        spentOld: store.get("sp:" + D), spentNew: (store.get("inv:" + E) || {}).hash === sha(E), orphan: store.get("orphan:objects/x") === undefined,
        team: store.get("team") !== undefined };
    }
    const wantPrune = { status: 200, kx: [idN(0xc)], tombs: [false, false, true], spentOld: { spent: true }, spentNew: true, orphan: true, team: true };
    const traceSql = async T => trace(await world({ R: sqlRelay(T) }));
    const pruneSql = async T => { const R = sqlRelay(T), w = await world({ R }); return pruneProbe(w, R.teams.get(w.rt).store, Date.now()); };
    const traceMem = await trace(await world({ R: memoryRelay() }));
    const traceReal = await traceSql(T0);
    check(same(traceMem, WANT_TRACE) && same(traceReal, WANT_TRACE),
      "963g the invitation scans, the states, a withdrawal's sweep of sessions and since read through list over RelayTeam on real SQLite as over memory,"
      + " in key order: " + JSON.stringify(traceReal));
    const wm = await world({ R: memoryRelay() });
    const pm = await pruneProbe(wm, wm.R.stores.get(wm.rt), wm.R.clock.now), ps = await pruneSql(T0);
    check(same(pm, wantPrune) && same(ps, wantPrune),
      "963h prune, reading deletion records, spent invitations and orphans through list, drops the expired and keeps the rest and the team over RelayTeam on"
      + " real SQLite as over memory: " + JSON.stringify(ps));

    /* A since page across more rows than one: seeded to 1002 rows through the store, then one real upload as the 1003rd. */
    async function sincePages(T) {
      const R = sqlRelay(T), w = await world({ R }), store = R.teams.get(w.rt).store;
      store.atomic(() => {
        for (let i = 1; i <= 1002; i++) {
          const id = idN(0x100 + i);
          store.put("blob:" + id, { id, supersedes: null, epoch: 1, writer: w.lead.keyId, counter: i, del: false, size: 10, sig: "00", nonce: "00", seq: i, at: Date.now(), obj: "o/" + id });
          store.put("seq:" + pad16(i), id);
        }
        store.put("seq", 1002);
      });
      const lead = await sessionOf(w, w.lead);
      const first = (await since(w, lead, 0)).json.map(x => x.seq);
      const second = (await since(w, lead, 1000)).json.map(x => x.seq);
      const up = await put(w, lead, sealAs(w, w.lead, "guide.ec", 1));
      const third = (await since(w, lead, 1000)).json.map(x => x.seq);
      const walk = [];
      for (let after = 0, n = 0; n < 6; n++) {
        const page = (await since(w, lead, after)).json.map(x => x.seq);
        if (!page.length) break;
        walk.push(...page);
        after = page[page.length - 1];
      }
      return { first: [first.length, first[0], first[first.length - 1]], second, up: up.status, third,
        walk: [walk.length, walk.every((s, i) => s === i + 1)] };
    }
    const WANT_PAGES = { first: [1000, 1, 1000], second: [1001, 1002], up: 200, third: [1001, 1002, 1003], walk: [1003, true] };
    const pagesReal = await sincePages(T0);
    check(same(pagesReal, WANT_PAGES),
      "963i a since page over RelayTeam on real SQLite holds 1000 rows and the next resumes after the last, over 1003 rows, missing none: "
      + JSON.stringify(pagesReal));

    /* The constructor: a create and a since answered through fetch, and the same storage woken by a second construction. */
    const ask = async (team, method, p, o) => {
      const opts = o || {};
      const res = await team.fetch(new Request("https://relay.test" + p, { method, headers: opts.token ? { authorization: "Bearer " + opts.token } : {},
        body: opts.json !== undefined ? JSON.stringify(opts.json) : undefined }));
      return { status: res.status, json: JSON.parse(await res.text()) };
    };
    async function bareTeam(T) {
      const ctx = X.doCtx(), env = { BLOBS: S.memoryBucket() }, { team } = raise(T, ctx, env);
      const rt = hex(16), lead = keyPair(false), t = Date.now(), base = "/relay/v1/t/" + rt;
      const made = await ask(team, "POST", "/relay/v1/teams", { json: createBody(rt, lead, t) });
      const n = (await ask(team, "POST", base + "/hello", { json: {} })).json.challenge;
      const ses = await ask(team, "POST", base + "/session", { json: { challenge: n, key: lead.keyId, pub: lead.pub, sig: signHex(lead, C.helloBytes(rt, n, lead.keyId)) } });
      const token = ses.json.session;
      const none = await ask(team, "GET", base + "/since/0"), list = await ask(team, "GET", base + "/since/0", { token });
      const woken = raise(T, ctx, env).team;
      const again = await ask(woken, "GET", base + "/since/0", { token });
      const row = ctx.db.prepare("SELECT v FROM kv WHERE k = 'team'").all();
      return { made: [made.status, made.json.rt === rt], session: ses.status, none: [none.status, none.json.error], list: [list.status, list.json],
        again: [again.status, again.json], rows: row.length, lead: row.length === 1 && JSON.parse(row[0].v).lead.keyId === lead.keyId,
        tables: ctx.db.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all().map(r => r.name) };
    }
    const WANT_BARE = { made: [200, true], session: 200, none: [401, "no-hello"], list: [200, []], again: [200, []], rows: 1, lead: true, tables: ["kv"] };
    const bare = await bareTeam(T0);
    check(same(bare, WANT_BARE),
      "963j new RelayTeam(ctx, env) over real SQLite answers a create and a since through fetch, keeps the team in its kv table, and a second"
      + " construction over the same storage answers the same session: " + JSON.stringify(bare));

    /* Hibernating: the socket accepted onto the ctx with its attachment kept, announced to, and woken by a later construction. */
    async function hibernated(T) {
      const realResponse = globalThis.Response, hadPair = "WebSocketPair" in globalThis;
      const out = await X.withWorkersGlobals(async () => {
        const R = sqlRelay(T), w = await world({ R });
        const lead = await sessionOf(w, w.lead), desk = await sessionOf(w, w.desk), held = R.teams.get(w.rt), ctx = held.ctx;
        const res = await held.team.fetch(new Request("https://relay.test/relay/v1/t/" + w.rt + "/socket", { headers: { authorization: "Bearer " + lead, upgrade: "websocket" } }));
        const server = ctx.accepted[0];
        const made = { status: res.status, client: !!res.webSocket && res.webSocket.role === "client", accepted: ctx.accepted.length };
        made.attachment = server ? server.deserializeAttachment() : null;
        held.team = raise(T, ctx, R.env).team;
        if (server) {
          await held.team.webSocketMessage(server, JSON.stringify({ type: "ping" }));
          const up = await put(w, desk, sealAs(w, w.desk, "guide.ec", 1));
          made.upload = up.status;
          made.heard = server.sent.map(m => JSON.parse(m)).map(m => m.type === "new" ? [m.type, m.seq] : [m.type]);
          held.team.webSocketClose(server);
          made.closed = server.closed ? server.closed.code : null;
          made.listed = ctx.getWebSockets().length;
        }
        made.want = { ses: sha(lead), key: w.lead.keyId, inv: null };
        return made;
      });
      out.restored = globalThis.Response === realResponse && ("WebSocketPair" in globalThis) === hadPair;
      return out;
    }
    const sockOk = r => r.status === 101 && r.client && r.accepted === 1 && same(r.attachment, r.want) && same(r.heard, [["pong"], ["new", 1]])
      && r.upload === 200 && r.closed === 1000 && r.listed === 0 && r.restored;
    const hib = await hibernated(T0);
    check(sockOk(hib) && typeof WebSocketPair === "undefined",
      "963k a socket opened on RelayTeam is accepted through hibernating as a 101 with its client end, its attachment kept as the session's hash, key"
      + " and invitation, a construction woken over the same ctx answers its ping, an upload is announced to it, and its close ends its listing;"
      + " the globals stood in for are put back: " + JSON.stringify(hib));

    /* ---- plants: a guarded text of team.cjs swapped in a copy, the legs run over the copy, the product file never written ---- */
    async function swapTeam(from, to, fn) {
      const digest = sha(fs.readFileSync(TEAM_SRC));
      let turned = false, detail = "swap text absent";
      try {
        const text = fs.readFileSync(TEAM_SRC, "utf8");
        if (text.split(from).length === 2) {
          const dir = copyOf({ "relay/team.cjs": text.split(from).join(to), "relay/core.cjs": forwardTo(CORE_SRC),
            "shell/relay/blob.cjs": forwardTo(PRODUCT.blob) });
          turned = await fn(require(path.join(dir, "relay", "team.cjs")));
          detail = turned ? "the checks lifted" : "a check still held";
        }
      } catch (e) {
        detail = e && e.stack ? e.stack : String(e);
      }
      return { turned, back: sha(fs.readFileSync(TEAM_SRC)) === digest, detail };
    }
    const safe = async f => { try { return await f(); } catch { return null; } };
    const back = p => p.turned && p.back;
    const how = p => p.detail + ", sha " + (p.back ? "unchanged" : "CHANGED");

    const pBound = await swapTeam("prefix + \"" + FFFF + "\"", "\"" + FFFF + "\"", async T => !okA(memList, sqlList(T)) && !same(await safe(() => pruneSql(T)), wantPrune)
      && !same(await safe(() => traceSql(T)), WANT_TRACE));
    check(back(pBound),
      "963l lifting the prefix from list's upper bound turns 963a, 963g and 963h red, and the product file is never written: " + how(pBound));
    const pAfter = await swapTeam("opts && opts.after ? opts.after : prefix", "prefix", async T => {
      const l = sqlList(T);
      return !okB(memList, l) && !okD(memList, l) && !same(await safe(() => traceSql(T)), WANT_TRACE)
        && !same(await safe(() => sincePages(T)), WANT_PAGES);
    });
    check(back(pAfter),
      "963m lifting list's after turns 963b, 963d, 963g and 963i red, and the product file is never written: " + how(pAfter));
    const pLimit = await swapTeam("opts && opts.limit ? opts.limit : -1", "-1", async T => !okC(memList, sqlList(T)) && !same(await safe(() => sincePages(T)), WANT_PAGES));
    check(back(pLimit),
      "963n lifting list's limit turns 963c and 963i red, and the product file is never written: " + how(pLimit));
    const pPut = await swapTeam("DO UPDATE SET v = excluded.v", "DO NOTHING", async T => !same(sqlKv(T), WANT_KV));
    check(back(pPut),
      "963o lifting put's overwrite turns 963e red, and the product file is never written: " + how(pPut));
    const pAtomic = await swapTeam("atomic(fn) { make(); return storage.transactionSync(fn); }", "atomic(fn) { return fn(); }", async T => !same(sqlAtomic(T), WANT_ATOMIC));
    check(back(pAtomic),
      "963p lifting atomic's transaction turns 963f red, and the product file is never written: " + how(pAtomic));
    const pAttach = await swapTeam("pair[1].serializeAttachment(attachment);", "/* lifted */", async T => { const r = await safe(() => hibernated(T)); return !r || !sockOk(r); });
    check(back(pAttach),
      "963q lifting the attachment a hibernating socket keeps turns 963k red, and the product file is never written: " + how(pAttach));
    const pAccept = await swapTeam("ctx.acceptWebSocket(pair[1]);", "/* lifted */", async T => { const r = await safe(() => hibernated(T)); return !r || !sockOk(r); });
    check(back(pAccept),
      "963r lifting the accept onto the ctx turns 963k red, and the product file is never written: " + how(pAccept));

    /* ---- 968: a team never made costs the relay nothing, and no body is awaited before the team is known (board 934, the test
       architect's conditions 2 and 3), over RelayTeam on real SQLite through the Worker ---- */
    const delay = ms => new Promise(r => setTimeout(r, ms));
    const tablesOf = ctx => ctx.db.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all().map(r => r.name);
    const rowsOf = ctx => (tablesOf(ctx).indexOf("kv") > -1 ? ctx.db.prepare("SELECT k FROM kv").all().map(r => r.k) : []);
    const workerOver = mod => mod.routeWith(K.ROOTS, env => env.NOW());

    /* Every route a stranger can name, each with GET and POST (and the blob route's PUT), for an id nobody made. */
    function strangerCalls(rt) {
      const id = hex(16), tok = hex(32), p = "/relay/v1/t/" + rt;
      const meta = { v: 1, id, supersedes: null, epoch: 1, writer: "k-" + hex(8), counter: 1, del: false, sig: hex(64), nonce: hex(12), place: "root" };
      const out = [];
      for (const route of ["hello", "session", "grant", "devices", "invites", "socket", "wrap", "states", "since/0", "b/" + id]) {
        out.push(["GET", p + "/" + route, { token: tok }], ["POST", p + "/" + route, { token: tok, json: {} }]);
      }
      out.push(["PUT", p + "/b/" + id, { token: tok, meta, body: Buffer.alloc(8) }], ["GET", p + "/since/0", {}]);
      return out;
    }
    const neverMade = async T => {
      const R = sqlRelay(T), rt = hex(16), seen = [];
      for (const [method, p, o] of strangerCalls(rt)) { const w = await countedCall(W, R, method, p, o); seen.push(w.r.status); }
      const woken = [...R.teams.values()];
      return { calls: seen.length, bad: seen.filter(s => s < 400 || s >= 500).length, woke: woken.length, tables: [].concat(...woken.map(t => tablesOf(t.ctx))),
        rows: [].concat(...woken.map(t => rowsOf(t.ctx))) };
    };
    const nm = await neverMade(T0);
    const baseNever = nm.calls === 22 && nm.bad === 0 && nm.woke === 1 && nm.tables.length === 0 && nm.rows.length === 0;
    check(baseNever,
      "968a every route a stranger can name, by GET and by POST, for a team id never made is answered 4xx and leaves the object with no kv table and no row: "
      + JSON.stringify(nm));

    /* The table is made by the create, and the rows with it; a read before it leaves none. */
    const created = async T => {
      const R = sqlRelay(T), rt = hex(16), lead = keyPair(false), p = "/relay/v1/t/" + rt;
      await countedCall(W, R, "POST", p + "/hello", { json: {} });
      const held = R.teams.get(rt), before = [tablesOf(held.ctx), rowsOf(held.ctx)];
      const made = await viaWorker(W, R, createBody(rt, lead, Date.now()));
      const after = [tablesOf(held.ctx), rowsOf(held.ctx)];
      const again = await countedCall(W, R, "POST", p + "/hello", { json: {} });
      return { before, made: [made.r.status, made.gets], after, again: again.r.status };
    };
    const WANT_CREATED = { before: [[], []], made: [200, 2], after: [["kv"], ["team"]], again: 200 };
    const cr = await created(T0);
    check(same(cr, WANT_CREATED),
      "968b a read before the create leaves no table, the create makes the kv table and the team row through two object fetches, the lead's and the team's, and the team then answers: " + JSON.stringify(cr));

    /* The store itself: a table that is not there reads as empty and is not made by a read or a delete; the first write makes it. */
    const lazyStore = T => {
      const { store, ctx } = raise(T, X.doCtx(), { BLOBS: S.memoryBucket() });
      const out = {};
      out.get = store.get("team") === undefined;
      out.list = [store.list("ses:").length, store.list("ses:", { after: "ses:5", limit: 3 }).length];
      store.del("team");
      out.untouched = tablesOf(ctx);
      store.put("k1", { a: 1 });
      out.written = [tablesOf(ctx), store.get("k1"), keysOf(store.list("k"))];
      return out;
    };
    const WANT_LAZY = { get: true, list: [0, 0], untouched: [], written: [["kv"], { a: 1 }, ["k1"]] };
    const lz = lazyStore(T0);
    check(same(lz, WANT_LAZY),
      "968c over real SQLite a store with no table reads a key as absent and a list as empty, a delete does nothing, none of them makes the table, and the first put does: "
      + JSON.stringify(lz));

    /* The Worker answers missing for any path or method outside the routes, and wakes no object to do it. */
    function outsideCalls(rt) {
      const p = "/relay/v1/t/" + rt, id = hex(16), methods = ["GET", "POST", "PUT", "DELETE", "PATCH", "OPTIONS", "HEAD"], out = [];
      const answers = { hello: ["POST"], session: ["POST"], devices: ["POST"], invites: ["POST"], socket: ["GET"], wrap: ["GET"], states: ["GET"],
        "since/0": ["GET"], ["b/" + id]: ["GET", "PUT"] };
      for (const [route, ok] of Object.entries(answers)) for (const m of methods) if (ok.indexOf(m) < 0) out.push([m, p + "/" + route]);
      for (const m of methods) {
        if (m !== "POST") out.push([m, "/relay/v1/teams"]);
        out.push([m, p + "/nowhere"], [m, p + "/"], [m, p], [m, p + "/hello/extra"], [m, p + "/since/x"], [m, p + "/b/" + id.slice(1)],
          [m, "/relay/v1/t/" + rt.slice(1) + "/hello"], [m, "/relay/v1/t/" + rt.toUpperCase() + "/hello"], [m, "/relay/v1/teams/"],
          [m, "/relay/v1/teams/x"], [m, "/relay/v2/t/" + rt + "/hello"]);
      }
      return out;
    }
    const outside = async (T, worker) => {
      const R = sqlRelay(T), madeRt = "ab" + hex(15), lead = keyPair(false);
      await viaWorker(W, R, createBody(madeRt, lead, Date.now()));
      let wrong = 0, fetched = 0, total = 0;
      for (const rt of [madeRt, "cd" + hex(15)]) {
        for (const [method, p] of outsideCalls(rt)) {
          const w = await countedCall(worker, R, method, p, {});
          total++;
          if (!refused(w.r, "missing")) wrong++;
          fetched += w.gets;
        }
      }
      return { total, wrong, fetched };
    };
    const out0 = await outside(T0, W);
    const baseOutside = out0.total > 100 && out0.wrong === 0 && out0.fetched === 0;
    check(baseOutside,
      "968d a path or a method outside the relay's routes, for a team made and one never made, is answered missing by the Worker with no object fetched: "
      + out0.total + " requests, " + out0.wrong + " not missing, " + out0.fetched + " object fetches");

    /* The Worker reads each POST body to its cap before it wakes the object: a body that never ends costs no object. */
    const stall = () => {
      let ctl;
      const reads = { n: 0 };
      const stream = new ReadableStream({ start(c) { ctl = c; }, pull() { reads.n++; } }, { highWaterMark: 0 });
      return { stream, reads, end() { try { ctl.error(new Error("the client went away")); } catch { /* closed already */ } } };
    };
    const bodyFirst = async (T, worker) => {
      const R = sqlRelay(T), rt = hex(16), lead = keyPair(false), out = {};
      await viaWorker(W, R, createBody(rt, lead, Date.now()));
      for (const route of ["hello", "session", "devices", "invites"]) {
        const c = counted(R), s = stall();
        let settled = false;
        const pending = call(R, "POST", "/relay/v1/t/" + rt + "/" + route, { body: s.stream, worker, env: c.env }).then(r => { settled = true; return r; }, () => { settled = true; return null; });
        await delay(150);
        const during = [c.gets.n, settled];
        s.end();
        const after = await Promise.race([pending, delay(30000).then(() => "hung")]);
        const big = await countedCall(worker, R, "POST", "/relay/v1/t/" + rt + "/" + route, { body: Buffer.alloc(300 * 1024) });
        out[route] = { during, after: after === "hung" ? "hung" : (after ? after.status : "reset"), gets: c.gets.n, big: [refused(big.r, "blob-size"), big.gets] };
      }
      const fine = await countedCall(worker, R, "POST", "/relay/v1/t/" + rt + "/hello", { json: {} });
      out.fine = [fine.r.status, fine.gets];
      return out;
    };
    const WANT_FIRST = { during: [0, false], after: 500, gets: 0, big: [true, 0] };
    const bodyHolds = r => ["hello", "session", "devices", "invites"].every(k => same(r[k], WANT_FIRST)) && same(r.fine, [200, 1]);
    const bf = await bodyFirst(T0, W);
    const baseBody = bodyHolds(bf);
    check(baseBody,
      "968e a POST body that never ends, to hello, session, devices or invites of a team that exists, is awaited by the Worker with no object fetched, and ends without waking one;"
      + " a body over the cap is refused blob-size with none; a short body reaches the object once: " + JSON.stringify(bf));

    /* The object checks the team before it reads a body: a stalled body for a team never made is never touched. */
    const objectFirst = async (T, made) => {
      const out = {};
      for (const route of ["session", "devices", "invites"]) {
        const env = { BLOBS: S.memoryBucket() }, { team } = raise(T, X.doCtx(), env), rt = hex(16);
        if (made) await ask(team, "POST", "/relay/v1/teams", { json: createBody(rt, keyPair(false), Date.now()) });
        const s = stall();
        let answer = "pending";
        const done = team.fetch(new Request("https://relay.test/relay/v1/t/" + rt + "/" + route, { method: "POST", body: s.stream, duplex: "half" }))
          .then(async res => { answer = [res.status, JSON.parse(await res.text()).error]; }, () => { answer = "threw"; });
        await Promise.race([done, delay(300)]);
        const early = answer, reads = s.reads.n;
        s.end();
        await Promise.race([done, delay(30000)]);
        out[route] = [early, reads > 0];
      }
      return out;
    };
    const ofNever = await objectFirst(T0, false);
    const ofMade = await objectFirst(T0, true);
    const baseFirst = ["session", "devices", "invites"].every(k => same(ofNever[k], [[403, "not-enrolled"], false]));
    const controlFirst = ["session", "devices", "invites"].every(k => ofMade[k][0] === "pending" && ofMade[k][1] === true);
    check(baseFirst && controlFirst,
      "968f the object answers not-enrolled to a session, devices or invites call for a team never made without touching its body, where for a team that exists it waits on the body: "
      + JSON.stringify(ofNever) + " against " + JSON.stringify(ofMade));

    /* RelayTeam's constructor passes no roots, so a create under the test root is refused by the object and leaves it with no table. */
    const bareRefused = async T => {
      const env = { BLOBS: S.memoryBucket() }, ctx = X.doCtx(), rt = hex(16), lead = keyPair(false);
      const team = new T.RelayTeam(ctx, env);
      const r = await ask(team, "POST", "/relay/v1/teams", { json: createBody(rt, lead, Date.now()) });
      return { status: r.status, error: r.json.error, tables: tablesOf(ctx) };
    };
    const br = await bareRefused(T0);
    const baseBare = same(br, { status: 403, error: "bad-grant", tables: [] });
    check(baseBare,
      "968g RelayTeam as the namespace builds it (no roots handed) trusts the vendor's root alone: a create under the test root is refused bad-grant and leaves no table: " + JSON.stringify(br));

    /* ---- plants for 968 ---- */
    const pCtor = await swapTeam("let made = false;", "let made = (sql.exec(MAKE), true);", async T => {
      const r = await safe(() => neverMade(T)), l = await safe(() => lazyStore(T));
      return !r || r.tables.length > 0 || !l || l.untouched.length > 0;
    });
    check(baseNever && same(lz, WANT_LAZY) && back(pCtor),
      "968h making the table in the constructor again (the old line) turns 968a and 968c red, and the product file is never written: " + how(pCtor));
    const pGet = await swapTeam("if (!has()) return undefined;", "", async T => !same(await safe(() => neverMade(T)), nm) && !same(await safe(() => lazyStore(T)), WANT_LAZY));
    check(baseNever && back(pGet),
      "968i lifting the missing-table answer from get turns 968a and 968c red, and the product file is never written: " + how(pGet));
    const pList = await swapTeam("if (!has()) return [];", "", async T => !same(await safe(() => lazyStore(T)), WANT_LAZY));
    check(same(lz, WANT_LAZY) && back(pList),
      "968j lifting the missing-table answer from list turns 968c red, and the product file is never written: " + how(pList));
    const pDel = await swapTeam("if (!has()) return;", "", async T => !same(await safe(() => lazyStore(T)), WANT_LAZY));
    check(same(lz, WANT_LAZY) && back(pDel),
      "968k lifting the missing-table answer from del turns 968c red, and the product file is never written: " + how(pDel));
    const pMake = await swapTeam("sql.exec(MAKE); made = true;", "made = true;", async T => !same(await safe(() => created(T)), WANT_CREATED) && !same(await safe(() => lazyStore(T)), WANT_LAZY));
    check(same(cr, WANT_CREATED) && same(lz, WANT_LAZY) && back(pMake),
      "968l never making the table turns 968b and 968c red, and the product file is never written: " + how(pMake));
    const pRoute = await editWorker(swapped("if (!hit) return team.missing(); /* plant:worker-route */", ""), async mod => {
      const r = await safe(() => outside(T0, workerOver(mod)));
      return !r || r.wrong > 0 || r.fetched > 0;
    });
    check(baseOutside && pRoute.turned && pRoute.back,
      "968m lifting the Worker's route check lets paths and methods outside the routes past it, and the product file is never written: " + pRoute.detail + ", sha " + (pRoute.back ? "unchanged" : "CHANGED"));
    const pBody = await editWorker(swapped("if (request.method === \"POST\") { /* plant:worker-body */", "if (false) {"), async mod => {
      const r = await safe(() => bodyFirst(T0, workerOver(mod)));
      return !r || !bodyHolds(r);
    });
    check(baseBody && pBody.turned && pBody.back,
      "968n leaving a POST body unread in the Worker wakes the object while the body is still arriving, and the product file is never written: " + pBody.detail + ", sha " + (pBody.back ? "unchanged" : "CHANGED"));
    const pFirst = await swapTeam("if (what !== \"teams\" && !c.hasTeam(rt)) return refusedFor(\"not-enrolled\"); /* plant:team-first */", "", async T => {
      const r = await safe(() => objectFirst(T, false));
      return !r || !["session", "devices", "invites"].every(k => same(r[k], [[403, "not-enrolled"], false]));
    });
    check(baseFirst && back(pFirst),
      "968o lifting the object's team check before it reads turns 968f red, and the product file is never written: " + how(pFirst));
    const pRoots = await swapTeam("clock: () => Date.now(), sockets: hibernating(ctx), teams: env && env.TEAMS ? env.TEAMS : null }", "clock: () => Date.now(), sockets: hibernating(ctx), teams: env && env.TEAMS ? env.TEAMS : null, roots: [\"" + K.ROOT.pub + "\"] }", async T => !same(await safe(() => bareRefused(T)), { status: 403, error: "bad-grant", tables: [] }));
    check(baseBare && back(pRoots),
      "968p handing RelayTeam's object the test root turns 968g red, and the product file is never written: " + how(pRoots));
  }

  /* ---- 970: the lines of slice 3 that no leg saw (the test architect's removal sweep, board 935): the wrap an invitation carries and
     a re-seal sets, the shape of what the lead's call asks, the end of an invitation, the states, the read gate, an answer-only
     session's tombstones, the answers it is served and a guard that stands behind another. Each leg says what the relay does; deleting the line a
     leg guards, in a copy of relay/core.cjs, turns that leg red. ---- */
  {
    const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
    const goodWrap = () => ({ epoch: 1, ct: hex(24) });
    /* The lead's invitations call with `wraps` covered by its signature, as the program signs it; `wraps` left out when undefined. */
    function invitesW(w, add, drop, wraps, o) {
      const opts = o || {};
      const t = opts.t != null ? opts.t : w.R.clock.now;
      const json = { add, drop, t, sig: signHex(opts.signer || w.lead, C.invitesBytes(w.rt, t, add, drop, wraps)) };
      if (wraps !== undefined) json.wraps = wraps;
      return call(w.R, "POST", "/relay/v1/t/" + w.rt + "/invites", { json });
    }
    const statesOf = (w, token) => call(w.R, "GET", "/relay/v1/t/" + w.rt + "/states", { token });
    const wrapOf = (w, token) => call(w.R, "GET", "/relay/v1/t/" + w.rt + "/wrap", { token });
    const rowOf = (w, id) => w.R.stores.get(w.rt).get("inv:" + id);
    const markOf = (w, id) => w.R.stores.get(w.rt).get("sp:" + id);
    const heldCount = w => w.R.stores.get(w.rt).list("inv:").length;
    /* An invitation added with a wrap and opened by a desk's key that it binds: its session is the bound one. */
    async function opened(w, wrap, extra) {
      const id = hex(16), token = hex(32), who = keyPair(true);
      const added = await invitesW(w, [Object.assign({ id, hash: sha(token), wrap }, extra || {})], []);
      const hello = await boundHello(w, who, id, token);
      return { id, token, who, session: hello.json && hello.json.session, ok: added.status === 200 && hello.status === 200 };
    }
    /* A session as a joiner's key leaves it once its one upload is made: its hello again opens the invitation's session for the lead's
       answer alone. */
    async function answerOnly(w) {
      const o = await opened(w, goodWrap());
      const place = "desk:k-" + hex(8);
      const resumed = await helloAs(w, o.who);
      const up = await put(w, resumed.json && resumed.json.session, sealJoin(w, o.who, 1, place), { extra: { pub: o.who.pub } });
      const after = await helloAs(w, o.who);
      return { id: o.id, who: o.who, token: after.json && after.json.session, ok: o.ok && resumed.status === 200 && up.status === 200 && after.status === 200 };
    }

    /* The wrap an invitation is added with is a plain object with a whole epoch of 1 or more and a text ct, or the add is refused as a
       signature that does not hold and nothing is stored; of a good one the relay keeps the epoch and the ct and nothing else. */
    {
      const w = await world();
      const addOf = wrap => [{ id: hex(16), hash: sha(hex(32)), wrap }];
      const bad = [null, "text", 7, [], [goodWrap()], { epoch: 0, ct: "aa" }, { epoch: -1, ct: "aa" }, { epoch: 1.5, ct: "aa" }, { epoch: "1", ct: "aa" },
        { epoch: 1 }, { epoch: 1, ct: 5 }, { epoch: 1, ct: "" }, { ct: "aa" }];
      const answers = [];
      for (const wrap of bad) answers.push(await invitesW(w, addOf(wrap), []));
      const sent = { epoch: 1, ct: hex(24), key: hex(32), note: "extra" };
      const row = addOf(sent), ok = await invitesW(w, row, []);
      const kept = rowOf(w, row[0].id);
      check(answers.every(r => refused(r, "bad-signature")) && answers.length === 13 && ok.status === 200 && heldCount(w) === 1
        && eq(kept && kept.wrap, { epoch: sent.epoch, ct: sent.ct }),
      "970a an invitation added with a wrap that is not an object with a whole epoch of 1 or more and a text ct (null, text, a number, a list, a zero or"
        + " negative or fractional or text epoch, no ct, a number or empty ct) is refused as a signature that does not hold and keeps nothing, and of a good wrap only its"
        + " epoch and ct are kept: " + answers.map(r => r.status).join(",") + ", kept " + JSON.stringify(kept && kept.wrap));
    }

    /* What a call's rows must be, signed or not: an add is an object with a 32-hex id, a 64-hex hash and an until that is left out
       or a whole number. */
    {
      const w = await world();
      const row = o => Object.assign({ id: hex(16), hash: sha(hex(32)) }, o);
      const bad = [[null], [0], ["x"], [[]], [{}], [{ id: hex(16) }], [{ hash: sha("a") }], [row({ until: 1.5 })], [row({ until: "soon" })], [row({ until: null })],
        [row({ until: 2 ** 53 })], [row({ until: true })]];
      const answers = [];
      for (const add of bad) answers.push(await invitesW(w, add, []));
      const withUntil = row({ until: w.R.clock.now + 10 * MIN }), plain = row();
      const ok = await invitesW(w, [withUntil, plain], []);
      check(answers.every(r => refused(r, "bad-signature")) && answers.length === 12 && ok.status === 200 && heldCount(w) === 2
        && rowOf(w, withUntil.id).until === withUntil.until && rowOf(w, plain.id).until === undefined,
      "970b an add that is no object, has no id or no hash, or carries an until that is not a whole number (a fraction, text, null, past the safe integers,"
        + " true) is refused as a signature that does not hold and keeps nothing, and an until that is a whole number or left out is kept as sent: " + answers.map(r => r.status).join(","));
    }

    /* The re-seals a call carries are a list of rows, each with a 32-hex id and a wrap that takeWrap takes. */
    {
      const w = await world();
      const bad = [null, false, 0, "text", 7, {}, { id: hex(16) }];
      const badRows = [[null], [0], [[]], ["x"], [{}], [{ id: "nothex", wrap: goodWrap() }], [{ id: hex(16) }], [{ id: hex(16), wrap: null }],
        [{ id: hex(16), wrap: { epoch: 0, ct: "aa" } }]];
      const answers = [];
      for (const wraps of bad.concat(badRows)) answers.push(await invitesW(w, [], [], wraps));
      const none = await invitesW(w, [], [], []), omitted = await invitesW(w, [], [], undefined, { t: w.R.clock.now + 1 });
      check(answers.every(r => refused(r, "bad-signature")) && answers.length === 16 && none.status === 200 && omitted.status === 200,
      "970c a re-seal list that is no list (null, false, zero, text, a number, an object) or has a row that is no object, has no 32-hex id, or whose wrap is not a wrap,"
        + " each signed as sent, is refused as a signature that does not hold, and an empty list or none is taken: " + answers.map(r => r.status).join(","));
    }

    /* An id added and dropped in the one call is dropped and kept by nobody, and the invitation added beside it is kept. */
    {
      const w = await world();
      const x = { id: hex(16), hash: sha(hex(32)) }, y = { id: hex(16), hash: sha(hex(32)) };
      const both = await invitesW(w, [x, y], [x.id]);
      check(both.status === 200 && rowOf(w, x.id) === undefined && !!rowOf(w, y.id) && heldCount(w) === 1 && eq(both.json.dropped, [x.id]),
      "970d an invitation added and dropped in the same call is dropped and kept by nobody, and the invitation added beside it is kept: "
        + both.status + ", kept " + heldCount(w));
    }

    /* The bytes the lead signs for an invitations call carry its re-seals (the protocol's bytes), and a signature made over the call
       without them does not cover them: the call is refused and the stored wrap is unchanged. */
    {
      const w = await world();
      const bytes = C.invitesBytes(w.rt, 9, [{ id: "x", hash: "y" }], ["z"], [{ id: "w1", wrap: { epoch: 1, ct: "c1" } }]).toString("utf8");
      const first = goodWrap(), o = await opened(w, first);
      const t = w.R.clock.now, swap = goodWrap(), rows = [{ id: o.id, wrap: swap }];
      const bare = await call(w.R, "POST", "/relay/v1/t/" + w.rt + "/invites", { json: { add: [], drop: [], wraps: rows, t,
        sig: signHex(w.lead, C.invitesBytes(w.rt, t, [], [])) } });
      const unchanged = eq(rowOf(w, o.id).wrap, first);
      const covered = await invitesW(w, [], [], rows, { t: t + 1 });
      check(bytes === "etiuda-relay-invites\n" + w.rt + "\n9\n" + "{\"add\":[{\"hash\":\"y\",\"id\":\"x\"}],\"drop\":[\"z\"],\"wraps\":[{\"id\":\"w1\",\"wrap\":{\"ct\":\"c1\",\"epoch\":1}}]}"
        && o.ok && refused(bare, "bad-signature") && unchanged && covered.status === 200 && eq(rowOf(w, o.id).wrap, swap),
      "970e the bytes of an invitations call carry its re-seals in canonical JSON after the add and the drop, and a re-seal call signed over the add and the drop alone is refused"
        + " as a signature that does not hold and changes no wrap, where the same call signed over its re-seals is taken: " + bare.status + ", then " + covered.status);
    }

    /* A re-seal: the new wrap replaces the old of an invitation opened and not yet admitted, and an admitted one, one the relay keeps
       only as spent, an id it does not hold and an id dropped in the same call are left as they were; a wrap the relay refuses changes nothing. */
    {
      const w = await world();
      const c = await opened(w, goodWrap());
      w.R.clock.now += C.KEEP_MS + 1;
      await since(w, await sessionOf(w, w.lead));
      const prunedAtFirst = JSON.stringify(markOf(w, c.id));
      const a = await opened(w, goodWrap()), b = await opened(w, goodWrap());
      const joined = await put(w, b.session, sealJoin(w, b.who, 1, "desk:k-" + hex(8)), { extra: { pub: b.who.pub } });
      const d = await opened(w, goodWrap());
      const e = hex(16), eToken = hex(32);
      await invitesW(w, [{ id: e, hash: sha(eToken), wrap: goodWrap() }], []);
      const fresh = goodWrap(), later = goodWrap(), unknown = hex(16);
      const re = await invitesW(w, [], [d.id, e], [{ id: a.id, wrap: fresh }, { id: b.id, wrap: fresh }, { id: c.id, wrap: fresh }, { id: unknown, wrap: fresh },
        { id: d.id, wrap: later }, { id: e, wrap: later }]);
      const rowA = rowOf(w, a.id), rowB = rowOf(w, b.id), served = await wrapOf(w, a.session);
      check(prunedAtFirst === "{\"spent\":true}" && a.ok && b.ok && d.ok && joined.status === 200 && re.status === 200 && eq(rowA.wrap, fresh) && !("oldWrap" in rowA)
        && rowB.uploaded === true && rowB.wrap === undefined && rowOf(w, c.id) === undefined && JSON.stringify(markOf(w, c.id)) === "{\"spent\":true}" && rowOf(w, unknown) === undefined
        && rowOf(w, d.id) === undefined && JSON.stringify(markOf(w, d.id)) === "{\"spent\":true}" && rowOf(w, e) === undefined && refused(served, "not-enrolled"),
      "970f a re-seal replaces the wrap of an invitation opened and not yet admitted (while /wrap is refused before admission), and leaves as it was an admitted invitation (no wrap),"
        + " one kept only as spent, an id the relay does not hold, and ids dropped in the same call: " + re.status + ", opened " + JSON.stringify(rowA && rowA.wrap)
        + ", admitted " + JSON.stringify(rowB && rowB.wrap) + ", spent " + JSON.stringify(markOf(w, c.id)));
      const big = { epoch: 1, ct: "ab".repeat(600) };
      const refusedBig = await invitesW(w, [], [], [{ id: a.id, wrap: big }]);
      const refusedShape = await invitesW(w, [], [], [{ id: a.id, wrap: { epoch: 0, ct: "aa" } }]);
      const refusedLater = await invitesW(w, [], [], [{ id: a.id, wrap: later }, { id: a.id, wrap: null }]);
      check(refused(refusedBig, "blob-size") && refused(refusedShape, "bad-signature") && refused(refusedLater, "bad-signature") && eq(rowOf(w, a.id).wrap, fresh),
      "970g a re-seal with a wrap over 1024 bytes, one that is no wrap, or a good one beside one that is no wrap is refused whole and the stored wrap is unchanged: "
        + refusedBig.status + "," + refusedShape.status + "," + refusedLater.status);
    }

    /* A wrap over the cap is refused on its size before the relay writes any canonical JSON (board 934 (10)). A copy of the core counts
       its canon calls: an unsigned re-seal with a wrap one byte over, and one whose extra key nests deeper than canon's recursion can go,
       are each refused blob-size with no call made, and a signed re-seal under the same copy makes some, which is the counter's teeth. */
    {
      const overhead = Buffer.byteLength(C.canon({ ct: "", epoch: 1 }), "utf8");
      const junkSig = "00".repeat(64), DEPTH = 100000;
      const deepBody = (t, id) => "{\"add\":[],\"drop\":[],\"t\":" + t + ",\"sig\":\"" + junkSig + "\",\"wraps\":[{\"id\":\"" + id
        + "\",\"wrap\":{\"ct\":\"aa\",\"epoch\":1,\"x\":" + "[".repeat(DEPTH) + "]".repeat(DEPTH) + "}}]}";
      const seen = {};
      /* The world is made inside the copy, because a team's object keeps the core it was made with. */
      const spy = await swapCore("function canon(v) {", "function canon(v) { globalThis.__relayCanonCalls = (globalThis.__relayCanonCalls || 0) + 1;", async () => {
        const w = await world();
        const o = await opened(w, goodWrap());
        const route = "/relay/v1/t/" + w.rt + "/invites", t = w.R.clock.now;
        globalThis.__relayCanonCalls = 0;
        seen.over = await call(w.R, "POST", route, { json: { add: [], drop: [], t, sig: junkSig, wraps: [{ id: o.id, wrap: { epoch: 1, ct: "a".repeat(1025 - overhead) } }] } });
        seen.overCalls = globalThis.__relayCanonCalls;
        globalThis.__relayCanonCalls = 0;
        seen.deep = await call(w.R, "POST", route, { body: deepBody(t, o.id) });
        seen.deepCalls = globalThis.__relayCanonCalls;
        globalThis.__relayCanonCalls = 0;
        seen.signedWrap = goodWrap();
        seen.signed = await invitesW(w, [], [], [{ id: o.id, wrap: seen.signedWrap }]);
        seen.signedCalls = globalThis.__relayCanonCalls;
        seen.kept = o.ok && eq(rowOf(w, o.id).wrap, seen.signedWrap);
        return true;
      });
      delete globalThis.__relayCanonCalls;
      check(spy.turned && spy.back && refused(seen.over, "blob-size") && seen.overCalls === 0 && refused(seen.deep, "blob-size") && seen.deepCalls === 0
        && seen.signed && seen.signed.status === 200 && seen.signedCalls > 0 && seen.kept,
      "934y an unsigned re-seal with a wrap one byte over 1024, or with an extra key nested " + DEPTH + " deep, is refused blob-size before any canonical JSON is"
        + " written (canon calls " + seen.overCalls + " and " + seen.deepCalls + "), where a signed re-seal under the same counting copy makes " + seen.signedCalls + ": "
        + (seen.over && seen.over.status) + " " + (seen.over && seen.over.json && seen.over.json.error) + ", " + (seen.deep && seen.deep.status) + " "
        + (seen.deep && seen.deep.json && seen.deep.json.error) + ", " + (spy.turned ? "counted on a copy" : spy.detail.split("\n")[0]) + ", product sha " + (spy.back ? "unchanged" : "CHANGED"));
    }

    /* Board 986: no unsigned input makes the relay answer 500 or write canonical JSON before it is refused. Each row the signature's canonical
       JSON walks (a devices key, an invitation added, a re-seal) is refused bad-signature on a property it does not name. If a row's shape
       check lets an extra property through again, its leg goes red: an unsigned call carrying one nested past canon's recursion answers 500,
       one 200 KB wide is canonicalised before the signature fails, and the same row signed is taken. The row as the program sends it, signed,
       under the same counting copy, makes canon calls, which is the counter's teeth. */
    {
      const junkSig = "00".repeat(64), DEPTH = 100000, WIDE = 200000;
      const deepX = "[".repeat(DEPTH) + "]".repeat(DEPTH), wideX = JSON.stringify("a".repeat(WIDE));
      const counted = async f => { globalThis.__relayCanonCalls = 0; const r = await f(); return { r, n: globalThis.__relayCanonCalls }; };
      const said = x => (x && x.r ? x.r.status + " " + ((x.r.json && x.r.json.error) || "") + " canon " + x.n : String(x && x.status));
      const seen = {};
      const spy = await swapCore("function canon(v) {", "function canon(v) { globalThis.__relayCanonCalls = (globalThis.__relayCanonCalls || 0) + 1;", async () => {
        const w = await world();
        const route = name => "/relay/v1/t/" + w.rt + "/" + name;
        const t = w.R.clock.now;
        /* A key row as the program sends it, with one property more, written as text so a value deeper than JSON.stringify can go rides in it. */
        const keyText = x => JSON.stringify(w.devs[0]).slice(0, -1) + ",\"x\":" + x + "}";
        const devBody = x => "{\"keys\":[" + keyText(x) + "," + JSON.stringify(w.devs[1]) + "],\"rev\":" + (w.rev + 1) + ",\"t\":" + t + ",\"sig\":\"" + junkSig + "\"}";
        seen.devDeep = await counted(() => call(w.R, "POST", route("devices"), { body: devBody(deepX) }));
        seen.devWide = await counted(() => call(w.R, "POST", route("devices"), { body: devBody(wideX) }));
        const revBefore = w.R.stores.get(w.rt).get("devrev");
        seen.devSigned = await devices(w, [Object.assign({}, w.devs[0], { x: 1 }), w.devs[1]]);
        seen.devKept = w.R.stores.get(w.rt).get("devrev") === revBefore;
        seen.devOk = await counted(() => devices(w, w.devs));
        const addBody = x => "{\"add\":[{\"id\":\"" + hex(16) + "\",\"hash\":\"" + sha(hex(32)) + "\",\"x\":" + x + "}],\"drop\":[],\"t\":" + t + ",\"sig\":\"" + junkSig + "\"}";
        seen.addDeep = await counted(() => call(w.R, "POST", route("invites"), { body: addBody(deepX) }));
        seen.addWide = await counted(() => call(w.R, "POST", route("invites"), { body: addBody(wideX) }));
        const extraId = hex(16), okId = hex(16);
        seen.addSigned = await invitesW(w, [{ id: extraId, hash: sha(hex(32)), x: 1 }], []);
        seen.addKept = rowOf(w, extraId) === undefined;
        seen.addOk = await counted(() => invitesW(w, [{ id: okId, hash: sha(hex(32)), until: t + DAY, wrap: goodWrap() }], [], undefined, { t: t + 1 }));
        seen.addTaken = !!rowOf(w, okId);
        const o = await opened(w, goodWrap()), before = o.ok ? rowOf(w, o.id).wrap : null;
        const wrapBody = x => "{\"add\":[],\"drop\":[],\"t\":" + t + ",\"sig\":\"" + junkSig + "\",\"wraps\":[{\"id\":\"" + o.id
          + "\",\"wrap\":{\"ct\":\"aa\",\"epoch\":1},\"x\":" + x + "}]}";
        seen.wrapDeep = await counted(() => call(w.R, "POST", route("invites"), { body: wrapBody(deepX) }));
        seen.wrapWide = await counted(() => call(w.R, "POST", route("invites"), { body: wrapBody(wideX) }));
        seen.wrapSigned = await invitesW(w, [], [], [{ id: o.id, wrap: goodWrap(), x: 1 }], { t: t + 2 });
        seen.wrapKept = o.ok && eq(rowOf(w, o.id).wrap, before);
        const fresh = goodWrap();
        seen.wrapOk = await counted(() => invitesW(w, [], [], [{ id: o.id, wrap: fresh }], { t: t + 3 }));
        seen.wrapTaken = o.ok && eq(rowOf(w, o.id).wrap, fresh);
        return true;
      });
      delete globalThis.__relayCanonCalls;
      const quiet = x => !!x && refused(x.r, "bad-signature") && x.n === 0;
      const how = spy.turned ? "counted on a copy" : spy.detail.split("\n")[0];
      const shaSaid = ", product sha " + (spy.back ? "unchanged" : "CHANGED");
      check(spy.turned && spy.back && quiet(seen.devDeep) && quiet(seen.devWide) && refused(seen.devSigned, "bad-signature") && seen.devKept
        && seen.devOk && seen.devOk.r.status === 200 && seen.devOk.n > 0,
      "986a an unsigned devices call whose key row carries a property it does not name, nested " + DEPTH + " deep or " + WIDE + " characters wide, is refused"
        + " bad-signature with no canonical JSON written, and the same row signed is refused and changes nothing, where the row as the program sends it is taken: "
        + [seen.devDeep, seen.devWide].map(said).join(", ") + ", signed " + said(seen.devSigned) + ", program's " + said(seen.devOk) + ", " + how + shaSaid);
      check(spy.turned && spy.back && quiet(seen.addDeep) && quiet(seen.addWide) && refused(seen.addSigned, "bad-signature") && seen.addKept
        && seen.addOk && seen.addOk.r.status === 200 && seen.addOk.n > 0 && seen.addTaken,
      "986b an unsigned invitations call whose added invitation carries a property it does not name, nested " + DEPTH + " deep or " + WIDE + " characters wide,"
        + " is refused bad-signature with no canonical JSON written, and the same row signed is refused and stores nothing, where an invitation as the program"
        + " sends it (id, hash, until and wrap) is taken: " + [seen.addDeep, seen.addWide].map(said).join(", ") + ", signed " + said(seen.addSigned)
        + ", program's " + said(seen.addOk) + ", " + how + shaSaid);
      check(spy.turned && spy.back && quiet(seen.wrapDeep) && quiet(seen.wrapWide) && refused(seen.wrapSigned, "bad-signature") && seen.wrapKept
        && seen.wrapOk && seen.wrapOk.r.status === 200 && seen.wrapOk.n > 0 && seen.wrapTaken,
      "986c an unsigned re-seal whose row carries a property beside its id and wrap, nested " + DEPTH + " deep or " + WIDE + " characters wide, is refused"
        + " bad-signature with no canonical JSON written, and the same row signed is refused and keeps the stored wrap, where a re-seal as the program sends it"
        + " is taken: " + [seen.wrapDeep, seen.wrapWide].map(said).join(", ") + ", signed " + said(seen.wrapSigned) + ", program's " + said(seen.wrapOk) + ", " + how + shaSaid);
    }

    /* A wrap at the cap's edge is judged exactly as before: each of these, ASCII, two-byte, four-byte, escaped, a lone surrogate, extra keys
       and nested ones, sized from 1018 to 1030 canonical bytes, is taken where its canonical JSON is at most 1024 bytes and refused blob-size
       where it is over, and a taken one is kept as its epoch and ct alone. */
    {
      const w = await world();
      const o = await opened(w, goodWrap());
      const bytesOf = v => Buffer.byteLength(C.canon(v), "utf8");
      const ch = n => String.fromCharCode(n);
      const pieces = ["\u00e9", "\u{1F600}", "\"", "\\", ch(10), ch(1), ch(0xd800), "a"];
      /* A seeded draw (mulberry32), so every run judges the same wraps and a misjudged size can be found again. */
      let seed = 934;
      const rnd = n => {
        seed = (seed + 0x6d2b79f5) >>> 0;
        let z = Math.imul(seed ^ (seed >>> 15), 1 | seed);
        z = (z + Math.imul(z ^ (z >>> 7), 61 | z)) ^ z;
        return Math.floor((((z ^ (z >>> 14)) >>> 0) / 4294967296) * n);
      };
      const word = () => Array.from({ length: 1 + rnd(6) }, () => pieces[rnd(pieces.length)]).join("");
      const value = depth => {
        const k = rnd(depth > 2 ? 4 : 6);
        if (k === 0) return word();
        if (k === 1) return rnd(2) ? rnd(100000) : -rnd(1000) / 8;
        if (k === 2) return rnd(2) === 0 ? null : rnd(2) === 1;
        if (k === 3) return word();
        if (k === 4) return Array.from({ length: rnd(4) }, () => value(depth + 1));
        const out = {};
        for (let i = rnd(4); i > 0; i--) out[word()] = value(depth + 1);
        return out;
      };
      const cases = [];
      for (let i = 0; i < 48; i++) {
        const wrap = { epoch: 1 + rnd(9), ct: i % 3 === 0 ? "" : word() };
        if (i % 4 !== 0) for (let j = rnd(3) + 1; j > 0; j--) wrap["x" + j + word()] = value(0);
        const target = 1018 + (i % 13);
        const short = target - bytesOf(wrap);
        if (short < 1) continue;
        wrap.ct = "a".repeat(short) + wrap.ct;
        cases.push(wrap);
      }
      const misjudged = [];
      let taken = 0, over = 0;
      for (const wrap of cases) {
        w.R.clock.now += 1;
        const r = await invitesW(w, [], [], [{ id: o.id, wrap }]);
        const fits = bytesOf(wrap) <= 1024;
        const right = fits ? r.status === 200 && eq(rowOf(w, o.id).wrap, { epoch: wrap.epoch, ct: wrap.ct }) : refused(r, "blob-size");
        if (fits) taken++; else over++;
        if (!right) misjudged.push(bytesOf(wrap) + ":" + r.status);
      }
      check(cases.length >= 40 && taken >= 10 && over >= 10 && misjudged.length === 0,
      "934z a wrap at the cap's edge is taken where its canonical JSON is at most 1024 bytes and refused blob-size where it is over, as before, kept as its epoch and"
        + " ct alone: " + cases.length + " wraps, " + taken + " taken, " + over + " over, misjudged " + (misjudged.join(" ") || "none"));
    }

    /* The end of an invitation: after its until a token hello is refused invite-ended, the token stays unspent, and the wrap is gone;
       an invitation already used keeps the wrap its key was served. */
    {
      const w = await world();
      const id = hex(16), token = hex(32), wrap = goodWrap(), until = w.R.clock.now + 10 * MIN;
      const added = await invitesW(w, [{ id, hash: sha(token), until, wrap }], []);
      const usedWrap = goodWrap();
      const used = await opened(w, usedWrap, { until });
      const held = rowOf(w, id);
      w.R.clock.now = until + 1;
      const late = await tokenHello(w, id, token), again = await tokenHello(w, id, token);
      const gone = rowOf(w, id), kept = rowOf(w, used.id), served = await wrapOf(w, used.session);
      check(added.status === 200 && used.ok && eq(held.wrap, wrap) && refused(late, "invite-ended") && refused(again, "invite-ended") && !!gone
        && gone.wrap === undefined && gone.spent === false && gone.hash === sha(token) && gone.fails === 0
        && eq(kept.wrap, usedWrap) && refused(served, "not-enrolled"),
      "970h a token hello after the invitation's until is refused invite-ended, twice, spends nothing and counts no try, and deletes the wrap, while an invitation used"
        + " before its end keeps its stored wrap and refuses /wrap before admission: " + (late.json && late.json.error) + ", wrap left " + JSON.stringify(gone && gone.wrap));
    }

    /* The states are the lead's alone and say what each invitation is: unused, used (with the time of the hello, null where the relay
       keeps only that it was spent) or asked (the upload made, the time of the hello kept). */
    {
      const w = await world();
      const never = hex(16);
      const noTeam = await call(w.R, "GET", "/relay/v1/t/" + never + "/states", { token: hex(32) });
      const p = await opened(w, goodWrap());
      w.R.clock.now += C.KEEP_MS + 1;
      const lead = await sessionOf(w, w.lead);
      await since(w, lead);
      const u = hex(16);
      await invitesW(w, [{ id: u, hash: sha(hex(32)) }], []);
      w.R.clock.now += 1000;
      const o = await opened(w, goodWrap());
      const openedAt = w.R.clock.now;
      w.R.clock.now += 1000;
      const q = await opened(w, goodWrap());
      const q0 = w.R.clock.now;
      w.R.clock.now += 1000;
      const asked = await put(w, q.session, sealJoin(w, q.who, 1, "desk:k-" + hex(8)), { extra: { pub: q.who.pub } });
      const states = await statesOf(w, lead);
      const byId = id => (states.json && states.json.states || []).find(s => s.id === id);
      const bare = await call(w.R, "GET", "/relay/v1/t/" + w.rt + "/states", {});
      const outs = [bare, await statesOf(w, hex(32)), await statesOf(w, "short")];
      const nonLead = [await statesOf(w, await sessionOf(w, w.desk)), await statesOf(w, o.session)];
      check(refused(noTeam, "not-enrolled") && outs.every(r => refused(r, "no-hello")) && nonLead.every(r => refused(r, "not-enrolled"))
        && states.status === 200 && Array.isArray(states.json.states) && states.json.states.length === 3 && asked.status === 200 && p.ok
        && byId(p.id) === undefined && eq(byId(u), { id: u, state: "unused", usedAt: null })
        && eq(byId(o.id), { id: o.id, state: "used", usedAt: openedAt }) && eq(byId(q.id), { id: q.id, state: "asked", usedAt: q0 }),
      "970i the states are told to the lead alone (a team never made, no session, a session never issued and a desk's or an invitation's are each refused) and give each"
        + " invitation as unused, used with the time of its hello, or asked with the time of the hello kept after the upload, and a pruned spent id is not in the list: "
        + JSON.stringify(states.json && states.json.states));
    }

    /* The read gate, asked of the core itself: no session says no-hello, a desk's or the lead's gives nothing back (null), and an uploaded
       invitation's session, while its key is not enrolled, is not enrolled. */
    {
      const w = await world();
      const core = C.createCore({ store: w.R.stores.get(w.rt), clock: () => w.R.clock.now, roots: K.ROOTS });
      const lead = await sessionOf(w, w.lead), desk = await sessionOf(w, w.desk), only = await answerOnly(w);
      const said = r => (r && r.ok === false ? r.reason : r);
      check(only.ok && said(core.readGate("nothex")) === "no-hello" && said(core.readGate(hex(32))) === "no-hello"
        && core.readGate(lead) === null && core.readGate(desk) === null && said(core.readGate(only.token)) === "not-enrolled",
      "970j the read gate says no-hello to a token that is no session, null to the lead's and a desk's, and not-enrolled to the session an uploaded invitation's key opens: "
        + [core.readGate("nothex"), core.readGate(lead), core.readGate(only.token)].map(r => r === null ? "null" : r && r.reason).join(","));
    }

    /* An uploaded invitation's session, while its key is not enrolled, reads nothing of the team: a blob that stands is not enrolled, an id
       the relay holds as a tombstone is told for what it is, and an id it knows nothing of is missing. */
    {
      const w = await world();
      const only = await answerOnly(w);
      const lead = await sessionOf(w, w.lead);
      const b1 = sealAs(w, w.lead, "a.ec", 1), b2 = sealAs(w, w.lead, "b.ec", 2, { supersedes: b1.id });
      await put(w, lead, b1);
      await put(w, lead, b2);
      const tomb = await getBlob(w, only.token, b1.id), standing = await getBlob(w, only.token, b2.id), unknown = await getBlob(w, only.token, hex(16));
      check(only.ok && refused(tomb, "not-enrolled") && refused(standing, "not-enrolled") && refused(unknown, "not-enrolled"),
      "970k an uploaded invitation's session is told the same refusal for a superseded id, a blob that stands and an id the relay never held: "
        + [tomb, standing, unknown].map(r => r.json && r.json.error).join(","));
      const sameLift = await liftCore("plant:answer-same", async () => {
        const y = await world();
        const yOnly = await answerOnly(y);
        const yLead = await sessionOf(y, y.lead);
        const y1 = sealAs(y, y.lead, "a.ec", 1), y2 = sealAs(y, y.lead, "b.ec", 2, { supersedes: y1.id });
        await put(y, yLead, y1);
        await put(y, yLead, y2);
        const a = await getBlob(y, yOnly.token, y1.id), b = await getBlob(y, yOnly.token, y2.id), c = await getBlob(y, yOnly.token, hex(16));
        const errs = [a, b, c].map(r => r.json && r.json.error);
        return errs[0] !== "not-enrolled" || errs[1] !== "not-enrolled" || errs[2] !== "not-enrolled";
      });
      check(sameLift.turned && sameLift.back, "970l lifting plant:answer-same lets that session tell those three ids apart, and the product file is never written: "
        + sameLift.detail + ", sha " + (sameLift.back ? "restored" : "differs"));
    }

    /* The lead's answer is served to the session of the invitation it answers once that invitation's upload is made, and to no other session:
       not to another uploaded invitation's, not to the same invitation's session before its upload, and a blob that only sits at an invitation
       place under the same id is no answer, but is listed and fetched as any blob. */
    {
      const w = await world();
      const one = await answerOnly(w), two = await answerOnly(w), before = await opened(w, goodWrap());
      const lead = await sessionOf(w, w.lead);
      const answerFor = (id, counter) => {
        const a = B.seal({ relayTeamId: w.rt, epoch: 1, teamKey: crypto.randomBytes(32), writer: { keyId: w.lead.keyId, privateKey: w.lead.privateKey },
          path: "join-answer.json", body: "joined", counter, place: null, kind: "file", id });
        a.place = "answer:" + id;
        return a;
      };
      const lid = hex(16);
      const look = B.seal({ relayTeamId: w.rt, epoch: 1, teamKey: crypto.randomBytes(32), writer: { keyId: w.lead.keyId, privateKey: w.lead.privateKey },
        path: "k.ec", body: "plain", counter: 3, place: null, kind: "file", id: lid });
      look.place = "invite:" + lid;
      const posts = [await put(w, lead, answerFor(one.id, 1)), await put(w, lead, answerFor(before.id, 2)), await put(w, lead, look)];
      const own = await getBlob(w, one.token, one.id), other = await getBlob(w, two.token, one.id), early = await getBlob(w, before.session, before.id);
      const listed = await since(w, lead), seen = await getBlob(w, lead, lid);
      const ids = (listed.json || []).map(e => e.meta && e.meta.id);
      check(one.ok && two.ok && before.ok && posts.every(p => p.status === 200) && own.status === 200 && !!own.meta && own.meta.place === "answer:" + one.id
        && refused(other, "not-enrolled") && early.status === 200 && !!early.meta && early.meta.place === "answer:" + before.id && ids.indexOf(one.id) < 0 && ids.indexOf(before.id) < 0 && ids.indexOf(lid) > -1
        && seen.status === 200 && seen.meta.place === "invite:" + lid,
      "970l an answer is served only to the session of the invitation it answers (before or after upload) and to no other, an answer is on no list, and a blob at an invitation place under the same id is listed and fetched: own " + own.status
        + ", another's " + (other.json && other.json.error) + ", before the upload " + early.status + ", the lookalike " + seen.status);
    }

    /* A deletion past its keep is still a blob until a list prunes it. The invitation's session must not be told that it expired. */
    {
      const w = await world();
      const only = await answerOnly(w);
      const lead = await sessionOf(w, w.lead);
      const del = sealAs(w, w.lead, "old.ec", 1, { kind: "delete" });
      const up = await put(w, lead, del);
      const store = w.R.stores.get(w.rt);
      const row = store.get("blob:" + del.id);
      row.at = w.R.clock.now - C.KEEP_MS - 1;
      store.put("blob:" + del.id, row);
      const heard = await getBlob(w, only.token, del.id);
      const leadHeard = await getBlob(w, lead, del.id);
      check(only.ok && up.status === 200 && row.del === true && refused(heard, "not-enrolled") && refused(leadHeard, "expired"),
        "934w an uploaded invitation's session is told not-enrolled for a deletion past its keep that no list has pruned, and the lead is still told it has expired: "
        + (heard.json && heard.json.error) + ", lead " + (leadHeard.json && leadHeard.json.error));
    }

    /* A guard that stands behind another, shown with the one in front lifted in a copy of the core: the session of a dropped invitation, were the
       drop to leave it standing (plant:drop-sessions lifted), is told not-enrolled by the wrap route and not served what the invitation's record
       no longer says. */
    {
      const droppedWrap = async () => {
        const y = await world(), o = await opened(y, goodWrap());
        const dropped = await invitesW(y, [], [o.id]);
        const got = await wrapOf(y, o.session);
        return { ok: o.ok && dropped.status === 200, got };
      };
      const front = await droppedWrap();
      const lifted = await liftCore("plant:drop-sessions", async () => {
        const r = await droppedWrap();
        return r.ok && refused(r.got, "not-enrolled");
      });
      check(front.ok && refused(front.got, "no-hello") && lifted.turned && lifted.back,
      "970m with the drop's end of the invitation's sessions lifted, the session of a dropped invitation is told not-enrolled by the wrap route, and the product file is never written: "
        + lifted.detail + ", sha " + (lifted.back ? "unchanged" : "CHANGED"));
    }

    /* An invitation's socket is shut once that invitation's upload is made: announced to for no later upload. */
    {
      const teamRelay = T => {
        const clock = { now: 0 };
        const stores = new Map(), hubs = new Map(), live = new Map();
        const bucket = S.memoryBucket();
        function objectFor(name) {
          if (live.has(name)) return live.get(name);
          if (!stores.has(name)) stores.set(name, S.memoryStore());
          const hub = S.socketHub();
          hubs.set(name, hub);
          const obj = (T || require(PRODUCT.team)).teamObject({ store: stores.get(name), r2: bucket, clock: () => clock.now, sockets: hub, roots: K.ROOTS });
          live.set(name, obj);
          return obj;
        }
        const scoped = {
          idFromName(name) { return { name: String(name) }; },
          get(id) { return { fetch: request => objectFor(id.name).fetch(request) }; },
        };
        const env = {
          TEAMS: { jurisdiction(j) { return j === "eu" ? scoped : null; } },
          BLOBS: bucket,
          NOW: () => clock.now,
        };
        return { env, clock, bucket, stores, hubs, object: objectFor };
      };
      const probe = async () => {
        const R = teamRelay();
        const w = await world({ R });
        const o = await opened(w, goodWrap());
        const sub = await socket(w, o.session);
        const up = await put(w, o.session, sealJoin(w, o.who, 1, "desk:k-" + hex(8)), { extra: { pub: o.who.pub } });
        const subAfter = await socket(w, o.session);
        return { ok: o.ok && up.status === 200, sub, subAfter };
      };
      const front = await probe();
      check(front.ok && refused(front.sub, "not-enrolled") && refused(front.subAfter, "not-enrolled"),
      "970n an unenrolled invitation session opens no socket before or after its upload: before " + (front.sub.json && front.sub.json.error)
        + ", after " + (front.subAfter.json && front.subAfter.json.error));
    }
  }

  /* ---- 17: a team is made only under a grant, judged in the Worker before any object wakes (board 935, slice G1) ---- */
  {
    const T0 = 1800000000000, SKEW = C.CALL_SKEW_MS, HOUR = K.HOUR, GD = K.DAY, SPAN = 45 * GD;
    const stray = () => { const k = keyPair(false); return { id: "stray-1", pub: k.pub, privateKey: k.privateKey }; };
    const ctxOf = () => ({ rt: hex(16), lead: keyPair(false), now: T0 });
    const bodyFor = (ctx, o) => K.createBody(ctx.rt, ctx.lead, ctx.now, bytes => signHex(ctx.lead, bytes), o);
    const fresh = () => { const R = relayEnv(); R.clock.now = T0; return R; };
    const teamOf = (R, rt) => { const st = R.stores.get(rt); return st ? st.get("team") : undefined; };
    /* The same body handed straight to the team's object, as the Worker would after judging it. */
    async function viaObject(R, rt, body) {
      const res = await R.object(rt).fetch(new Request("https://relay.test/relay/v1/teams", { method: "POST", body: JSON.stringify(body) }));
      let json = null;
      try { json = await res.json(); } catch { json = null; }
      return { status: res.status, json, meta: null, socket: null };
    }

    /* Each way a create can fail its grant, as the probes that must be refused (with the reason the relay answers and, where the
       grant itself is at fault, the short word of C.grantWhy) and the probes at the edge that must be made. A scene is true while
       the relay holds all of them: the Worker answers each refusal with no object fetched and nothing stored, the object answers
       the same body the same way and keeps nothing, and each edge probe reaches the object once and keeps the grant's until and paid. */
    const gf = (fields, o) => ctx => K.grantFor(ctx.lead.pub, ctx.now, Object.assign({ fields }, o || {}));
    const via = (viaOpts, o) => ctx => K.grantFor(ctx.lead.pub, ctx.now, Object.assign({ signer: K.DELEGATE,
      via: K.delegationFor(ctx.now, viaOpts) }, o || {}));
    const grantProbe = (short, make) => ctx => { const grant = make(ctx); return { grant, short, reason: "bad-grant", body: bodyFor(ctx, { grant }) }; };
    const ROWS = [
      { tag: "create-grant", say: "a create with no grant",
        bad: [ctx => ({ grant: undefined, short: "shape", reason: "bad-grant", body: bodyFor(ctx, { grant: null }) })] },
      { tag: "create-grant", say: "a create in today's bytes, the old label and no grant",
        bad: [ctx => ({ grant: undefined, short: "shape", reason: "bad-grant", body: { rt: ctx.rt, lead: { keyId: ctx.lead.keyId, pub: ctx.lead.pub },
          t: ctx.now, sig: signHex(ctx.lead, C.createBytes(ctx.rt, ctx.lead.keyId, ctx.now)) } })] },
      { tag: "grant-lead", say: "a grant that names another key",
        bad: [grantProbe("lead", ctx => K.grantFor(keyPair(false).pub, ctx.now))] },
      { tag: "grant-ended", say: "a grant that has ended (until before or at the relay's now)", edge: "a grant that ends a moment on",
        bad: [grantProbe("ended", gf({ issued: T0 - 10 * GD, until: T0 - 1 })), grantProbe("ended", gf({ until: T0 }))],
        good: [gf({ until: T0 + 1 })] },
      { tag: "grant-future", say: "a grant issued in the future (past the skew)", edge: "a grant issued at the skew",
        bad: [grantProbe("future", gf({ issued: T0 + SKEW + 1, until: T0 + SKEW + 1 + GD }))],
        good: [gf({ issued: T0 + SKEW, until: T0 + SKEW + GD })] },
      { tag: "grant-span", say: "a grant longer than 45 days, signed by the root or by a delegated key, or ending as it begins", edge: "a grant of exactly 45 days",
        bad: [grantProbe("span", gf({ issued: T0 - HOUR, until: T0 - HOUR + SPAN + 1 })),
          grantProbe("span", ctx => K.delegatedGrantFor(ctx.lead.pub, ctx.now, { fields: { issued: T0 - HOUR, until: T0 - HOUR + SPAN + 1 } })),
          grantProbe("span", gf({ issued: T0 - HOUR, until: T0 - HOUR }))],
        good: [gf({ issued: T0 - HOUR, until: T0 - HOUR + SPAN })] },
      { tag: "grant-sig", say: "a grant signed by a key the root did not certify, by the delegated key with no delegation, or changed after it was signed",
        bad: [grantProbe("signature", ctx => K.grantFor(ctx.lead.pub, ctx.now, { signer: stray() })),
          grantProbe("signature", ctx => K.grantFor(ctx.lead.pub, ctx.now, { signer: K.DELEGATE })),
          grantProbe("signature", ctx => { const g = K.grantFor(ctx.lead.pub, ctx.now); g.paid = !g.paid; return g; })] },
      { tag: "via-sig", say: "a delegation the root did not sign, or one the delegated key signed for itself",
        bad: [grantProbe("via-signature", via({ signer: stray() })), grantProbe("via-signature", via({ signer: K.DELEGATE }))] },
      { tag: "grant-may", say: "a delegation whose may lacks relay-grant",
        bad: [grantProbe("via-may", via({ fields: { may: ["licence-issue"] } }))] },
      { tag: "grant-window", say: "a grant outside its delegation's window", edge: "a grant that fills the window exactly",
        bad: [grantProbe("via-window", via({ fields: { until: T0 + 20 * GD } })), grantProbe("via-window", via({ fields: { from: T0 } }))],
        good: [via({ fields: { from: T0 - HOUR, until: T0 + 30 * GD } })] },
      { tag: "via-kind", say: "a delegation of another kind",
        bad: [grantProbe("via-kind", via({ fields: { kind: "etiuda-licence" } }))] },
      { tag: "grant-kind", say: "a licence-shaped document presented as a grant, otherwise made as one",
        bad: [grantProbe("kind", gf({ kind: "etiuda-licence" }))] },
      { tag: "grant-fields", say: "a grant carrying a field it does not allow",
        bad: [grantProbe("fields", gf({ note: "extra" }))] },
      { tag: "grant-format", say: "a grant of another format",
        bad: [grantProbe("shape", gf({ format: 2 }))] },
      { tag: "grant-paid", say: "a grant whose paid is neither true nor false, or is left out",
        bad: [grantProbe("shape", gf({ paid: "yes" })), grantProbe("shape", ctx => K.grantFor(ctx.lead.pub, ctx.now, { omit: ["paid"] }))] },
      { tag: "create-sig", say: "a grant lifted from another create, the lead's signature covering another grant's hash",
        bad: [ctx => { const grant = K.grantFor(ctx.lead.pub, ctx.now), other = K.grantFor(ctx.lead.pub, ctx.now, { fields: { paid: false } });
          return { grant, short: null, reason: "bad-signature", body: bodyFor(ctx, { grant, signedGrant: other }) }; }] },
      { tag: "create-sig", say: "a create signed in today's bytes beside a good grant",
        bad: [ctx => { const grant = K.grantFor(ctx.lead.pub, ctx.now);
          return { grant, short: null, reason: "bad-signature", body: bodyFor(ctx, { grant, bytes: C.createBytes(ctx.rt, ctx.lead.keyId, ctx.now) }) }; }] },
    ];
    async function scene(row, worker) {
      for (const make of row.bad || []) {
        const ctx = ctxOf(), p = make(ctx);
        if (p.short !== undefined && C.grantWhy(p.grant, ctx.lead.pub, ctx.now, K.ROOTS) !== p.short) return false;
        const R = fresh(), w = await viaWorker(worker, R, p.body);
        if (!refused(w.r, p.reason) || w.gets !== 0 || R.stores.has(ctx.rt)) return false;
        const R2 = fresh(), o = await viaObject(R2, ctx.rt, p.body);
        if (!refused(o, p.reason) || teamOf(R2, ctx.rt) !== undefined) return false;
      }
      for (const make of row.good || []) {
        const ctx = ctxOf(), grant = make(ctx), R = fresh();
        const w = await viaWorker(worker, R, bodyFor(ctx, { grant })), kept = teamOf(R, ctx.rt);
        if (w.r.status !== 200 || w.gets !== 2 || !kept || kept.until !== grant.until || kept.paid !== grant.paid) return false;
      }
      return true;
    }

    /* ---- 964: the root, the shared vector, and a team made under a grant ---- */
    const ROOT_LITERAL = "f78558260ad75c094052f936326a63bffb1a581ac8b91d898ae1fd01b61127ee";
    const rootHolds = () => C.ROOT_PUB === ROOT_LITERAL && /^[0-9a-f]{64}$/.test(C.ROOT_PUB) && C.ROOT_PUB !== K.ROOT.pub && K.ROOTS.indexOf(C.ROOT_PUB) < 0;
    const baseA = rootHolds();
    check(baseA,
      "964a the vendor's root is the constant ROOT_PUB of relay/core.cjs, the value the design names, and not the test root a leg builds the relay with");

    /* A core built with no roots trusts the constant alone: a create under the test root is refused as a grant that does not hold. */
    const noRoots = () => {
      const ctx = ctxOf(), store = S.memoryStore();
      const r = C.createCore({ store, clock: () => T0 }).create(ctx.rt, bodyFor(ctx, {}));
      return r.ok === false && r.reason === "bad-grant" && store.get("team") === undefined;
    };
    const baseB = noRoots();
    check(baseB,
      "964b a team object built with no roots trusts ROOT_PUB alone, so a create under the test root is refused bad-grant and keeps nothing");

    /* The default export is the Worker over the constant: given a create under the test root, at the real time, it refuses it for its signature. */
    const defaultRefuses = async worker => {
      const now = Date.now(), ctx = { rt: hex(16), lead: keyPair(false), now }, R = relayEnv();
      R.clock.now = now;
      const body = bodyFor(ctx, {});
      const w = await viaWorker(worker, R, body);
      return C.grantWhy(body.grant, ctx.lead.pub, now, [C.ROOT_PUB]) === "signature" && refused(w.r, "bad-grant") && w.gets === 0 && !R.stores.has(ctx.rt);
    };
    const baseC = await defaultRefuses(WORKER.default);
    check(baseC,
      "964c the Worker as deployed (its default export) takes the constant root and no other: a create under the test root is refused bad-grant with no object fetched");

    /* The shared vector (relay/test/grant-vector.json): the bytes each signer signed, built by hand when it was made, against the functions here. */
    const V = JSON.parse(fs.readFileSync(path.join(ROOT, "relay", "test", "grant-vector.json"), "utf8"));
    const pubKey = pub => crypto.createPublicKey({ key: Buffer.concat([SPKI, Buffer.from(pub, "hex")]), format: "der", type: "spki" });
    const verifies = (pub, bytesHex, sig) => crypto.verify(null, Buffer.from(bytesHex, "hex"), pubKey(pub), Buffer.from(sig, "hex"));
    const vectorHolds = () => {
      const g = V.grants, c = V.create, text = hexs => Buffer.from(hexs, "hex").toString("utf8");
      return /TEST KEYS ONLY/.test(V.note) && text(g.root.bytes).startsWith("etiuda-relay-grant\n") && text(V.delegation.bytes).startsWith("etiuda-delegation\n")
        && text(c.bytes).startsWith("etiuda-relay-create-2\n" + c.rt + "\n" + c.keyId + "\n" + c.t + "\n")
        && C.grantBytes(g.root.grant).toString("hex") === g.root.bytes && C.grantBytes(g.delegated.grant).toString("hex") === g.delegated.bytes
        && C.delegationBytes(V.delegation.doc).toString("hex") === V.delegation.bytes
        && C.create2Bytes(c.rt, c.keyId, c.t, g[c.grant].grant).toString("hex") === c.bytes
        && verifies(V.root.pub, g.root.bytes, g.root.sig) && verifies(V.delegate.pub, g.delegated.bytes, g.delegated.sig)
        && verifies(V.root.pub, V.delegation.bytes, V.delegation.sig) && verifies(V.lead.pub, c.bytes, c.sig)
        && g.root.grant.sig.value === g.root.sig && g.delegated.grant.sig.value === g.delegated.sig && V.delegation.doc.sig.value === V.delegation.sig
        && C.grantOk(g.root.grant, V.lead.pub, V.now, [V.root.pub]) && C.grantOk(g.delegated.grant, V.lead.pub, V.now, [V.root.pub])
        && !C.grantOk(g.root.grant, V.lead.pub, V.now) && !C.grantOk(g.delegated.grant, V.lead.pub, V.now, [V.delegate.pub])
        && !C.grantOk(g.root.grant, V.lead.pub, g.root.grant.until, [V.root.pub]) && !C.grantOk(g.root.grant, K.ROOT.pub, V.now, [V.root.pub]);
    };
    const baseD = vectorHolds();
    check(baseD,
      "964d the shared vector holds: the grant, delegation and create bytes equal what its maker built by hand, each signature verifies, and grantOk takes both grants"
      + " under the vector's root and neither under the vendor's, nor at their end, nor for another lead");

    /* A team made under a grant keeps the grant's until and paid, and nothing else of it. */
    const madeUnder = async make => {
      const ctx = ctxOf(), grant = make(ctx), R = fresh(), w = await viaWorker(W, R, bodyFor(ctx, { grant })), kept = teamOf(R, ctx.rt);
      const dump = JSON.stringify(R.stores.get(ctx.rt).dump());
      const leaks = [grant.sig.value, grant.kind].concat(grant.via ? [grant.via.sig.value] : []).filter(s => dump.indexOf(s) > -1).length;
      return { w, kept, grant, ctx, leaks };
    };
    const keptFor = x => x.w.r.status === 200 && x.w.gets === 2 && !!x.kept && Object.keys(x.kept).sort().join() === "epoch,lead,made,paid,rt,secret,until"
      && x.kept.until === x.grant.until && x.kept.paid === x.grant.paid && x.kept.lead.keyId === x.ctx.lead.keyId && x.leaks === 0;
    const byRoot = await madeUnder(gf({ paid: true })), byDelegate = await madeUnder(ctx => K.delegatedGrantFor(ctx.lead.pub, ctx.now, { fields: { paid: false } }));
    check(keptFor(byRoot) && byRoot.kept.paid === true,
      "964e a create under a grant signed by the root makes the team through the Worker with two object fetches, the lead's and the team's, and the team keeps the grant's until and paid and nothing else of it");
    check(keptFor(byDelegate) && byDelegate.kept.paid === false,
      "964f a create under a grant signed by a delegated key, with the root's delegation inside it, makes the team the same way, keeping that grant's paid: false");
    /* The same lead creating again keeps the later until, and the paid of the grant that gave it; a trial's over a running paid end is refused. */
    const repeatHolds = async () => {
      const ctx = ctxOf(), R = fresh();
      const g = (days, paid) => K.grantFor(ctx.lead.pub, ctx.now, { fields: { until: ctx.now + days * GD, paid } });
      const make = async grant => { const w = await viaWorker(W, R, bodyFor(ctx, { grant })); return w.r.status === 200 ? teamOf(R, ctx.rt) : null; };
      const g1 = g(20, false), g2 = g(40, false), g3 = g(10, true), g4 = g(40, true), g5 = g(50, false);
      const a = await make(g1), b = await make(g2), c = await make(g3), d = await make(g4), e = await make(g5), after = teamOf(R, ctx.rt);
      return !!a && !!b && !!c && !!d && a.until === g1.until && a.paid === false && b.until === g2.until && b.paid === false
        && c.until === g2.until && c.paid === false && d.until === g2.until && d.paid === true
        && e === null && !!after && after.until === g2.until && after.paid === true;
    };
    const baseG = await repeatHolds();
    check(baseG,
      "964g a repeat create by the same lead keeps the later until with the paid of the grant that gave it: an earlier grant changes neither, an equal one makes paid true if either says so,"
      + " and a later trial's over the running paid end is refused, the team unchanged");

    /* ---- 965: each way a create fails its grant is refused in the Worker before any object, and again by the object ---- */
    const letter = i => String.fromCharCode(97 + i);
    const sceneOk = [];
    for (let i = 0; i < ROWS.length; i++) {
      sceneOk[i] = await scene(ROWS[i], W);
      check(sceneOk[i],
        "965" + letter(i) + " " + ROWS[i].say + " is refused by the Worker with no object fetched and nothing stored, and by the object with nothing kept"
        + (ROWS[i].edge ? "; " + ROWS[i].edge + " is made, reaching the lead's object and the team's, and keeping the grant's until and paid" : ""));
    }
    /* ---- 966: the line each one guards, lifted in turn, lets the same probes through, and the product file is never written ---- */
    for (let i = 0; i < ROWS.length; i++) {
      const p = await liftCore("plant:" + ROWS[i].tag, async () => !(await scene(ROWS[i], W)));
      check(sceneOk[i] && p.turned && p.back, "966" + letter(i) + " lifting plant:" + ROWS[i].tag + " lets " + ROWS[i].say.split(",")[0] + " through, and the product file is never written: "
        + p.detail + ", sha " + (p.back ? "unchanged" : "CHANGED"));
    }

    /* ---- 967: the remaining plants ---- */
    const rootDecl = 'const ROOT_PUB = "' + ROOT_LITERAL + '";', testDecl = 'const ROOT_PUB = "' + K.ROOT.pub + '";';
    const rootPlant = await swapCore(rootDecl, testDecl, async () => !noRoots());
    check(baseB && rootPlant.turned && rootPlant.back, "967a changing ROOT_PUB to the test root lets a team object built with no roots take its grant, and the product file is never written: "
      + rootPlant.detail + ", sha " + (rootPlant.back ? "unchanged" : "CHANGED"));
    const rootRead = await swapCore(rootDecl, testDecl, async () => !rootHolds());
    check(baseA && rootRead.turned && rootRead.back, "967b changing ROOT_PUB makes 964a read another value, and the product file is never written: "
      + rootRead.detail + ", sha " + (rootRead.back ? "unchanged" : "CHANGED"));
    const workerRoot = await editWorker(swapped("export default routeWith([core.ROOT_PUB]);", 'export default routeWith(["' + K.ROOT.pub + '"]);'),
      async mod => !(await defaultRefuses(mod.default)));
    check(baseC && workerRoot.turned && workerRoot.back, "967c giving the default Worker the test root takes the test root's create to the object, and the product file is never written: "
      + workerRoot.detail + ", sha " + (workerRoot.back ? "unchanged" : "CHANGED"));
    const labelPlant = await swapCore('return Buffer.from(GRANT_KIND + "\\n" + canon(unsigned(grant)), "utf8");',
      'return Buffer.from(canon(unsigned(grant)), "utf8");', async () => !vectorHolds());
    check(baseD && labelPlant.turned && labelPlant.back, "967d dropping the grant's domain label from its signed bytes fails the vector, and the product file is never written: "
      + labelPlant.detail + ", sha " + (labelPlant.back ? "unchanged" : "CHANGED"));
    const delegLabel = await swapCore('return Buffer.from(DELEGATION_KIND + "\\n" + canon(unsigned(d)), "utf8");',
      'return Buffer.from(canon(unsigned(d)), "utf8");', async () => !vectorHolds());
    check(baseD && delegLabel.turned && delegLabel.back, "967e dropping the delegation's domain label from its signed bytes fails the vector, and the product file is never written: "
      + delegLabel.detail + ", sha " + (delegLabel.back ? "unchanged" : "CHANGED"));
    const createLabel = await swapCore('"etiuda-relay-create-2\\n" + rt', '"etiuda-relay-create\\n" + rt', async () => !vectorHolds());
    check(baseD && createLabel.turned && createLabel.back, "967f the create-2 label turned back to today's fails the vector, and the product file is never written: "
      + createLabel.detail + ", sha " + (createLabel.back ? "unchanged" : "CHANGED"));
    const untilPlant = await liftCore("plant:until-later", async () => !(await repeatHolds()));
    check(baseG && untilPlant.turned && untilPlant.back, "967g lifting plant:until-later lets an earlier grant's repeat create lower the team's until, and the product file is never written: "
      + untilPlant.detail + ", sha " + (untilPlant.back ? "unchanged" : "CHANGED"));
    const keptPlant = await swapCore("epoch: team ? team.epoch : 0, until, paid, made }", "epoch: team ? team.epoch : 0, made }",
      async () => !keptFor(await madeUnder(gf({ paid: true }))));
    check(keptFor(byRoot) && keptPlant.turned && keptPlant.back, "967h leaving until and paid out of the team row fails the kept-grant leg, and the product file is never written: "
      + keptPlant.detail + ", sha " + (keptPlant.back ? "unchanged" : "CHANGED"));
    /* With the Worker's own line lifted a refused create wakes the object, which refuses it itself: the Worker's line is what spares the object. */
    const endedVia = async worker => {
      const ctx = ctxOf(), R = fresh(), grant = K.grantFor(ctx.lead.pub, ctx.now, { fields: { until: ctx.now - 1 } });
      const w = await viaWorker(worker, R, bodyFor(ctx, { grant }));
      return { gets: w.gets, refusedBad: refused(w.r, "bad-grant"), kept: teamOf(R, ctx.rt) };
    };
    const baseI = await endedVia(W);
    const workerPlant = await editWorker(lineLifted("plant:worker-grant"), async mod => {
      const w = await endedVia(mod.routeWith(K.ROOTS, env => env.NOW()));
      return w.gets === 3 && w.refusedBad && w.kept === undefined;
    });
    check(baseI.gets === 0 && baseI.refusedBad && baseI.kept === undefined && workerPlant.turned && workerPlant.back, "967i lifting plant:worker-grant makes a refused create reserve a place, wake its team object and release the place, and the product file is never written: "
      + workerPlant.detail + ", sha " + (workerPlant.back ? "unchanged" : "CHANGED"));

    /* ---- 971: a team's lead is a key under an id that comes from it, and no desk is that key (the test architect's K1, board 935) ---- */
    const branchOf = pub => "k-" + sha(Buffer.from(pub, "hex")).slice(0, 16);
    /* The key pair `kp` under its public key as its id, or under its branch id. */
    const asForm = (kp, form) => ({ keyId: form === "branch" ? branchOf(kp.pub) : kp.pub, pub: kp.pub, privateKey: kp.privateKey });
    const otherForm = form => (form === "branch" ? "pub" : "branch");
    /* A create whose lead carries another valid key id than its own, signed by the lead's key over a good grant, so that the id is all that is wrong. */
    const wrongIds = () => [{ say: "another desk's branch id", id: "k-" + hex(8) }, { say: "another key's public key", id: keyPair(false).pub },
      { say: "another key's branch id", id: keyPair(true).keyId }, { say: "a plain label", id: "test-lead-1" }];
    async function wrongIdScene(worker) {
      const kp = keyPair(false);
      for (const probe of wrongIds()) {
        const lead = { keyId: probe.id, pub: kp.pub, privateKey: kp.privateKey };
        const ctx = { rt: hex(16), lead, now: T0 }, body = bodyFor(ctx, {});
        const faultOnlyId = C.grantWhy(body.grant, lead.pub, T0, K.ROOTS) === null
          && verifies(lead.pub, C.create2Bytes(ctx.rt, lead.keyId, ctx.now, body.grant).toString("hex"), body.sig) && !C.keyMatches(lead.keyId, lead.pub);
        const R = fresh(), w = await viaWorker(worker, R, body);
        if (!faultOnlyId || !refused(w.r, "bad-signature") || w.gets !== 0 || R.stores.has(ctx.rt)) return false;
        const R2 = fresh(), o = await viaObject(R2, ctx.rt, body);
        if (!refused(o, "bad-signature") || teamOf(R2, ctx.rt) !== undefined) return false;
      }
      return true;
    }
    const idA = await wrongIdScene(W);
    check(idA,
      "971a a create whose lead key id is neither the lead's public key nor its branch id, another valid id, is refused bad-signature by the Worker with no object fetched and"
      + " nothing stored, and by the object with nothing kept, though the grant is good and the lead signed it");
    const bothForms = async () => {
      for (const form of ["pub", "branch"]) {
        const lead = asForm(keyPair(false), form), ctx = { rt: hex(16), lead, now: T0 }, R = fresh();
        const w = await viaWorker(W, R, bodyFor(ctx, {})), kept = teamOf(R, ctx.rt);
        if (w.r.status !== 200 || w.gets !== 2 || !kept || kept.lead.keyId !== lead.keyId || kept.lead.pub !== lead.pub) return false;
      }
      return true;
    };
    const idB = await bothForms();
    check(idB, "971b a create whose lead key id is the lead's public key, or its branch id, is made, reaching the lead's object and the team's, and keeping that id");

    /* The shared vector's create names its lead's key by an id that comes from it, and the relay judges that create whole. */
    const vectorKeyId = vec => {
      const c = vec.create, g = vec.grants[c.grant].grant;
      return c.keyId === vec.lead.keyId && C.keyMatches(vec.lead.keyId, vec.lead.pub)
        && C.judgeCreate(c.rt, { rt: c.rt, lead: { keyId: vec.lead.keyId, pub: vec.lead.pub }, t: c.t, grant: g, sig: c.sig }, vec.now, [vec.root.pub]).ok === true;
    };
    const idC = vectorKeyId(V);
    check(idC, "971c the shared vector's lead key id comes from its public key, and the relay takes the vector's create whole: its grant, its id and its signature");

    /* A desk key whose public key is the lead's, under the id form the lead did not take, is refused by the devices call. */
    const leadWorld = async form => {
      const R = relayEnv(), w = { R, rt: hex(16), lead: asForm(keyPair(false), form), rev: 0, devs: [] };
      const made = await create(w, w.lead, R.clock.now);
      if (made.status !== 200) throw new Error("the team was not made: " + JSON.stringify(made.json));
      return w;
    };
    async function leadDeskScene() {
      for (const form of ["pub", "branch"]) {
        const w = await leadWorld(form), as = asForm(w.lead, otherForm(form));
        const probe = await devices(w, [{ id: as.keyId, pub: as.pub, desk: "k-" + hex(8) }]);
        const own = await devices(w, [{ id: w.lead.keyId, pub: w.lead.pub, desk: "k-" + hex(8) }]);
        const st = w.R.stores.get(w.rt);
        if (as.keyId === w.lead.keyId || !refused(probe, "bad-signature") || !refused(own, "bad-signature") || w.rev !== 0
          || st.get("dev:" + as.keyId) !== undefined || st.list("dev:").length !== 0) return false;
        const desk = keyPair(true), ok = await devices(w, [{ id: desk.keyId, pub: desk.pub, desk: "k-" + hex(8) }]);
        if (ok.status !== 200 || w.rev !== 1 || st.get("dev:" + desk.keyId) === undefined) return false;
      }
      return true;
    }
    const idD = await leadDeskScene();
    check(idD, "971d a devices call enrolling the lead's public key under the id form the lead did not take, its branch id or its public key, is refused bad-signature, like the lead's own id, and nothing"
      + " is kept; an ordinary desk key is still enrolled");

    /* The same key through an invitation: its token hello binds it, and its one upload is refused. */
    async function leadInviteScene() {
      for (const form of ["pub", "branch"]) {
        const w = await leadWorld(form), as = asForm(w.lead, otherForm(form));
        const token = hex(32), id = hex(16), place = "desk:k-" + hex(8);
        await invites(w, [{ id, hash: sha(token) }], []);
        const hello = await tokenHello(w, id, token, null, as);
        /* The raw form is no desk at all: its token hello is refused before anything binds (one spelling for a desk). */
        if (otherForm(form) === "pub") { if (!refused(hello, "bad-signature")) return false; continue; }
        const sealFor = (who, p) => B.seal({ relayTeamId: w.rt, epoch: 1, teamKey: crypto.randomBytes(32),
          writer: { keyId: who.keyId, privateKey: who.privateKey }, path: "desks/" + p.slice(5) + "/join.json", body: "ask", counter: 1, place: p, kind: "file" });
        const up = hello.status === 200 ? await put(w, hello.json.session, sealFor(as, place), { extra: { pub: as.pub } }) : null;
        if (hello.status !== 200 || !refused(up, "no-hello")) return false;
        const t2 = hex(32), id2 = hex(16), who = keyPair(true), place2 = "desk:k-" + hex(8);
        await invites(w, [{ id: id2, hash: sha(t2) }], []);
        const h2 = await tokenHello(w, id2, t2, null, who);
        const up2 = h2.status === 200 ? await put(w, h2.json.session, sealFor(who, place2), { extra: { pub: who.pub } }) : null;
        if (!up2 || up2.status !== 200) return false;
      }
      return true;
    }
    const idE = await leadInviteScene();
    check(idE, "971e an invitation's one upload by the lead's public key under the id form the lead did not take, its branch id or its public key, is refused no-hello, like the lead's own id;"
      + " another key's invitation still uploads");

    /* ---- 972: the line each one guards, lifted in a copy, and the old vector id put back ---- */
    const pCreate = await liftCore("plant:create-keyid", async () => !(await wrongIdScene(W)));
    check(idA && idB && pCreate.turned && pCreate.back, "972a lifting plant:create-keyid lets a create under a key id that is not the lead's through, and the product file is never written: "
      + pCreate.detail + ", sha " + (pCreate.back ? "unchanged" : "CHANGED"));
    const oldVec = JSON.parse(JSON.stringify(V));
    oldVec.lead.keyId = "test-lead-1";
    oldVec.create.keyId = "test-lead-1";
    check(idC && !vectorKeyId(oldVec), "972b the vector read with its old label \"test-lead-1\" as the lead's id fails 971c, in a copy of its text; the file is never written");
    const pDevices = await liftCore("plant:devices-lead-pub", async () => !(await leadDeskScene()));
    check(idD && pDevices.turned && pDevices.back, "972c lifting plant:devices-lead-pub lets the lead's public key be enrolled as a desk under its other id form, and the product file is never written: "
      + pDevices.detail + ", sha " + (pDevices.back ? "unchanged" : "CHANGED"));
    const pInvite = await liftCore("plant:invite-lead-pub", async () => !(await leadInviteScene()));
    check(idE && pInvite.turned && pInvite.back, "972d lifting plant:invite-lead-pub lets the lead's public key upload through an invitation under its other id form, and the product file is never written: "
      + pInvite.detail + ", sha " + (pInvite.back ? "unchanged" : "CHANGED"));
    /* Etiuda Studio names its lead's key "studio-" and the first 16 hex of the sha256 of the pub: the create takes that form too, of the lead's own pub alone. */
    const studioOf = pub => "studio-" + sha(Buffer.from(pub, "hex")).slice(0, 16);
    async function studioScene() {
      const kp = keyPair(false), lead = { keyId: studioOf(kp.pub), pub: kp.pub, privateKey: kp.privateKey };
      const ctx = { rt: hex(16), lead, now: T0 }, body = bodyFor(ctx, {});
      const R = fresh(), w = await viaWorker(W, R, body), kept = teamOf(R, ctx.rt);
      if (w.r.status !== 200 || w.gets !== 2 || !kept || kept.lead.keyId !== lead.keyId || kept.lead.pub !== lead.pub) return false;
      const R2 = fresh(), o = await viaObject(R2, ctx.rt, body), kept2 = teamOf(R2, ctx.rt);
      if (o.status !== 200 || !kept2 || kept2.lead.keyId !== lead.keyId) return false;
      const liar = { keyId: studioOf(keyPair(false).pub), pub: kp.pub, privateKey: kp.privateKey }, ctx2 = { rt: hex(16), lead: liar, now: T0 }, bad = bodyFor(ctx2, {});
      const R3 = fresh(), w3 = await viaWorker(W, R3, bad);
      if (!refused(w3.r, "bad-signature") || w3.gets !== 0 || R3.stores.has(ctx2.rt)) return false;
      const R4 = fresh(), o4 = await viaObject(R4, ctx2.rt, bad);
      return refused(o4, "bad-signature") && teamOf(R4, ctx2.rt) === undefined;
    }
    const idS = await studioScene();
    check(idS, "972e a create whose lead key id is \"studio-\" and 16 hex of the sha256 of its pub is made through the Worker with two object fetches, the lead's and the team's, and by the object, keeping that id; one whose studio id is of another pub is refused bad-signature, with no object fetched and nothing kept");
    const pStudio = await liftCore("plant:lead-studio-id", async () => !(await studioScene()));
    check(idS && pStudio.turned && pStudio.back, "972f lifting plant:lead-studio-id refuses the studio form of the lead's own pub, and the product file is never written: "
      + pStudio.detail + ", sha " + (pStudio.back ? "unchanged" : "CHANGED"));

    /* ---- 973: a create's freshness is judged in the Worker too, so a replayed create wakes no object (the test architect's F1, board 935) ---- */
    /* A create whose t is `t`, over a grant that is good at the relay's now: the stale or far-ahead t is all that is wrong. */
    const bodyAt = (ctx, t) => K.createBody(ctx.rt, ctx.lead, t, bytes => signHex(ctx.lead, bytes), { now: T0 });
    async function staleScene(worker, ts) {
      for (const t of ts) {
        const ctx = ctxOf(), body = bodyAt(ctx, t);
        if (C.grantWhy(body.grant, ctx.lead.pub, T0, K.ROOTS) !== null) return false;
        const R = fresh(), w = await viaWorker(worker, R, body);
        if (!refused(w.r, "nonce-stale") || w.gets !== 0 || R.stores.has(ctx.rt)) return false;
        const R2 = fresh(), o = await viaObject(R2, ctx.rt, body);
        if (!refused(o, "nonce-stale") || teamOf(R2, ctx.rt) !== undefined) return false;
      }
      return true;
    }
    /* Each of those, through a Worker with its freshness line lifted, wakes the object once, which refuses it itself and keeps nothing. */
    async function wakesObject(worker, ts) {
      for (const t of ts) {
        const ctx = ctxOf(), R = fresh(), w = await viaWorker(worker, R, bodyAt(ctx, t));
        if (w.gets !== 3 || !refused(w.r, "nonce-stale") || teamOf(R, ctx.rt) !== undefined) return false;
      }
      return true;
    }
    const lateTs = [T0 - SKEW - 1, T0 - 10 * GD], aheadTs = [T0 + SKEW + 1, T0 + 10 * GD];
    const staleA = await staleScene(W, lateTs);
    check(staleA,
      "973a a create whose t is more than the skew behind the relay's clock is refused nonce-stale by the Worker with no object fetched and nothing stored, and by the object with nothing kept, over a good grant");
    const staleB = await staleScene(W, aheadTs);
    check(staleB,
      "973b a create whose t is more than the skew ahead of the relay's clock is refused nonce-stale by the Worker with no object fetched and nothing stored, and by the object with nothing kept, over a good grant");
    const edgeScene = async () => {
      for (const t of [T0 - SKEW, T0, T0 + SKEW]) {
        const ctx = ctxOf(), R = fresh(), w = await viaWorker(W, R, bodyAt(ctx, t)), kept = teamOf(R, ctx.rt);
        if (w.r.status !== 200 || w.gets !== 2 || !kept || kept.lead.keyId !== ctx.lead.keyId) return false;
      }
      return true;
    };
    const staleC = await edgeScene();
    check(staleC,
      "973c a create whose t is exactly the skew behind, at, or exactly the skew ahead of the relay's clock is made through the Worker with two object fetches, the lead's and the team's");
    const wFresh = await editWorker(lineLifted("plant:worker-fresh"), async mod => {
      const w = mod.routeWith(K.ROOTS, env => env.NOW());
      return (await wakesObject(w, lateTs)) && (await wakesObject(w, aheadTs));
    });
    check(staleA && staleB && staleC && wFresh.turned && wFresh.back, "973d lifting plant:worker-fresh makes a stale or far-ahead create reserve a place, wake its team object and release the place, and the product file is never written: "
      + wFresh.detail + ", sha " + (wFresh.back ? "unchanged" : "CHANGED"));

    /* ---- 974: a repeat create whose grant ends as the team's does keeps the paid of either (the test architect's F3, board 935) ---- */
    /* The same lead makes a team under a grant that is `firstPaid` and then again under one of the same until that is `secondPaid`; what the team holds after each. */
    /* `second` null where the repeat create was refused, `refusal` its reason and `after` what the team then holds. */
    async function sameUntil(firstPaid, secondPaid) {
      const ctx = ctxOf(), R = fresh(), until = ctx.now + 20 * GD;
      const g = paid => K.grantFor(ctx.lead.pub, ctx.now, { fields: { until, paid } });
      let refusal = null;
      const make = async grant => {
        const w = await viaWorker(W, R, bodyFor(ctx, { grant })), t = w.r.status === 200 ? teamOf(R, ctx.rt) : null;
        if (!t) refusal = w.r.json && w.r.json.error;
        return t && { paid: t.paid, until: t.until };
      };
      const a = await make(g(firstPaid)), b = await make(g(secondPaid)), t = teamOf(R, ctx.rt);
      return a ? { first: a, second: b, refusal, after: t && { paid: t.paid, until: t.until }, until } : null;
    }
    const trialThenPaid = async () => { const r = await sameUntil(false, true); return !!r && !!r.second && r.first.paid === false && r.second.paid === true && r.second.until === r.until; };
    const paidThenTrial = async () => { const r = await sameUntil(true, false);
      return !!r && r.first.paid === true && r.second === null && r.refusal === "trial-over-paid" && !!r.after && r.after.paid === true && r.after.until === r.until; };
    const equalSame = async () => {
      const u = await sameUntil(false, false), p = await sameUntil(true, true);
      return !!u && !!p && !!u.second && !!p.second && u.first.paid === false && u.second.paid === false && p.first.paid === true && p.second.paid === true;
    };
    const eqA = await trialThenPaid();
    check(eqA, "974a a team made under a trial grant (paid false) and then by a repeat create of the same lead under a paid grant of the same until ends paid true, with that until");
    const eqB = await paidThenTrial();
    check(eqB, "974b a team made under a paid grant and then by a repeat create of the same lead under an unpaid grant of the same until refuses it trial-over-paid and stays paid true, with that until");
    const eqC = await equalSame();
    check(eqC, "974c two grants of one until that are both unpaid leave the team unpaid, and two that are both paid leave it paid");
    const eqPlant = await liftCore("plant:until-equal-paid", async () => !(await trialThenPaid()));
    check(eqA && eqB && eqC && eqPlant.turned && eqPlant.back, "974d lifting plant:until-equal-paid leaves a trial team unpaid under a paid grant of the same until, and the product file is never written: "
      + eqPlant.detail + ", sha " + (eqPlant.back ? "unchanged" : "CHANGED"));
    const eqKeep = await liftCore("plant:create-trial-paid", async () => !(await paidThenTrial()));
    check(eqA && eqB && eqC && eqKeep.turned && eqKeep.back, "974e lifting plant:create-trial-paid lets a repeat create take an unpaid grant over a running paid team, and the product file is never written: "
      + eqKeep.detail + ", sha " + (eqKeep.back ? "unchanged" : "CHANGED"));

    /* ---- 975: a delegation runs one year, 366 days, and no longer (the test architect's F2, board 935; Maxim's word of 2026-10-20 11:51) ---- */
    /* The number is written out here again, so the leg does not lean on the constant it checks. */
    const YEAR_MS = 366 * 86400000, FROM = T0 - HOUR;
    const spanRow = (tag, say, until, good) => ({ tag, say, [good ? "good" : "bad"]: [good
      ? via({ fields: { from: FROM, until } })
      : grantProbe("via-span", via({ fields: { from: FROM, until } }))] });
    const yearRow = spanRow("via-span", "a delegation of exactly 366 days", FROM + YEAR_MS, true);
    const overRows = [spanRow("via-span", "a delegation of 366 days and a millisecond", FROM + YEAR_MS + 1, false),
      spanRow("via-span", "a delegation of two years", FROM + 2 * YEAR_MS, false)];
    const spanHolds = async () => (await scene(yearRow, W)) && (await scene(overRows[0], W)) && (await scene(overRows[1], W));
    const yearGrant = ctx => via({ fields: { from: FROM, until: FROM + YEAR_MS } })(ctx);
    const overGrant = ctx => via({ fields: { from: FROM, until: FROM + YEAR_MS + 1 } })(ctx);
    const yearOk = () => { const ctx = ctxOf(); return C.grantOk(yearGrant(ctx), ctx.lead.pub, T0, K.ROOTS); };
    const overNo = () => { const ctx = ctxOf(), g = overGrant(ctx); return !C.grantOk(g, ctx.lead.pub, T0, K.ROOTS) && C.grantWhy(g, ctx.lead.pub, T0, K.ROOTS) === "via-span"; };
    const spanB = C.DELEGATION_MAX_MS === YEAR_MS && yearOk() && (await scene(yearRow, W));
    check(spanB, "975a the delegation's longest span is DELEGATION_MAX_MS of 366 days in milliseconds, exported, and a grant via a delegation of exactly 366 days is taken by grantOk"
      + " and made through the Worker with two object fetches, the lead's and the team's, keeping the grant's until and paid");
    const spanC = overNo() && (await scene(overRows[0], W)) && (await scene(overRows[1], W));
    check(spanC, "975b a grant via a delegation of 366 days and a millisecond, or of two years, is refused by grantOk as via-span, by the Worker with no object fetched and nothing stored,"
      + " and by the object with nothing kept");
    const vectorSpan = V.delegation.doc.until - V.delegation.doc.from;
    const spanD = vectorSpan > 0 && vectorSpan <= YEAR_MS && vectorHolds();
    check(spanD, "975c the shared vector's delegation runs " + Math.round(vectorSpan / 86400000) + " days, no more than one year, and the vector still holds: grantOk takes both its grants");
    const spanPlant = await liftCore("plant:via-span", async () => !(await spanHolds()));
    check(spanB && spanC && spanPlant.turned && spanPlant.back, "975d lifting plant:via-span lets a delegation of 366 days and a millisecond carry a grant, and the product file is never written: "
      + spanPlant.detail + ", sha " + (spanPlant.back ? "unchanged" : "CHANGED"));
  }

  /* ---- 976: an upload is read only to the cap its session is granted (the test architect's K2) ---- */
  {
    /* A body that counts the bytes pulled from it: `n` is what the relay took of `bytes`, a chunk at a time. */
    const CHUNK = 16 * 1024;
    const counting = bytes => {
      const c = { n: 0 };
      c.stream = new ReadableStream({ pull(ctl) {
        if (c.n >= bytes.length) { ctl.close(); return; }
        const piece = new Uint8Array(bytes.subarray(c.n, c.n + CHUNK));
        c.n += piece.length;
        ctl.enqueue(piece);
      } }, { highWaterMark: 0 });
      return c;
    };
    /* The Worker's env with each team's object made by team.cjs, the product's or a plant's copy `T`. */
    const teamRelay = T => {
      const clock = { now: 0 };
      const stores = new Map(), hubs = new Map(), live = new Map();
      const bucket = S.memoryBucket();
      function objectFor(name) {
        if (live.has(name)) return live.get(name);
        if (!stores.has(name)) stores.set(name, S.memoryStore());
        const hub = S.socketHub();
        hubs.set(name, hub);
        const obj = (T || require(PRODUCT.team)).teamObject({ store: stores.get(name), r2: bucket, clock: () => clock.now, sockets: hub, roots: K.ROOTS });
        live.set(name, obj);
        return obj;
      }
      const scoped = {
        idFromName(name) { return { name: String(name) }; },
        get(id) { return { fetch: request => objectFor(id.name).fetch(request) }; },
      };
      const env = { TEAMS: { jurisdiction(j) { return j === "eu" ? scoped : null; } }, BLOBS: bucket, NOW: () => clock.now };
      return { env, clock, bucket, stores, hubs, object: objectFor };
    };
    const flood = Buffer.alloc(4 * 1024 * 1024, 7);
    const scene = async T => {
      const w = await world({ R: teamRelay(T) });
      const token = hex(32), id = hex(16), joiner = keyPair(true), newDesk = "k-" + hex(8);
      await invites(w, [{ id, hash: sha(token) }], []);
      const s = (await tokenHello(w, id, token, null, joiner)).json.session;
      const sealJoin = (counter, extra) => B.seal(Object.assign({ relayTeamId: w.rt, epoch: 1, teamKey: crypto.randomBytes(32),
        writer: { keyId: joiner.keyId, privateKey: joiner.privateKey }, path: "desks/" + newDesk + "/join.json", body: "ask", counter,
        place: "desk:" + newDesk, kind: "file" }, extra || {}));
      const over = counting(flood);
      const refusedOver = await put(w, s, sealJoin(1), { extra: { pub: joiner.pub }, body: over.stream });
      const within = await put(w, s, sealJoin(1), { extra: { pub: joiner.pub } });
      const lead = await sessionOf(w, w.lead);
      const big = sealAs(w, w.lead, "guide.ec", 1, { body: "x".repeat(70 * 1024) });
      const leadBody = counting(big.ciphertext);
      const leadPut = await put(w, lead, big, { body: leadBody.stream });
      return { refusedOver, pulled: over.n, within, leadPut, leadPulled: leadBody.n, leadSize: big.ciphertext.length };
    };
    const cap = C.INVITE_UPLOAD_MAX;
    const live = await scene();
    const kept = live.pulled <= cap + CHUNK;
    check(refused(live.refusedOver, "blob-size") && kept,
      "976a an invitation's PUT over INVITE_UPLOAD_MAX of " + cap + " is refused blob-size, read no further than the cap and one chunk of " + CHUNK + ": " + live.pulled + " of " + flood.length + " bytes pulled");
    check(live.within.status === 200 && live.leadPut.status === 200 && live.leadSize > cap && live.leadSize < B.BLOB_MAX && live.leadPulled === live.leadSize,
      "976b the same session's PUT within the cap is accepted, and a lead's PUT of " + live.leadSize + " bytes, between INVITE_UPLOAD_MAX and BLOB_MAX, is accepted and read whole: "
      + live.within.status + ", " + live.leadPut.status + ", " + live.leadPulled + " bytes pulled");
    const planted = await swapTeam("readCapped(request, a.max)", "readCapped(request, B.BLOB_MAX)", async T => {
      const r = await scene(T);
      return refused(r.refusedOver, "blob-size") && r.pulled > cap + CHUNK && r.within.status === 200 && r.leadPut.status === 200;
    });
    check(kept && planted.turned && planted.back,
      "976c putting B.BLOB_MAX back as the read cap, in a copy, turns the count of 976a red: the invitation's PUT is still refused but the whole body is pulled, and the product file is never written: "
      + planted.detail + ", sha " + (planted.back ? "unchanged" : "CHANGED"));
  }

  /* ---- 977: a team's grant lapses (board 935, slice G2, with the test architect's read of the plan): a paid team works to 30 days
     past its grant's until, reads to 90 and is then swept by its alarm; a trial's team stops at its until and is swept 30 days on; a
     renewal gives a team its working state again; the lapse is told on a session's reply and on since, never on hello; and every
     object in the bucket has a row from before its put, so the sweep misses none ---- */
  {
    const X = require(path.join(ROOT, "relay", "test", "do-ctx.cjs"));
    const T0L = 1800000000000, END = 30 * DAY, HOUR = K.HOUR;
    /* The numbers written out again, so the legs do not lean on the constants they check. */
    const WORK = 30 * DAY, READ = 90 * DAY, TRIAL = 30 * DAY;
    const sameJ = (a, b) => JSON.stringify(a) === JSON.stringify(b);
    const tail = r => (r && r.status === 200 ? 200 : r && r.json && r.json.error ? r.json.error : r ? r.status : null);
    const told = (until, paid, state) => ({ state, until, readOnly: paid ? until + WORK : null, swept: until + (paid ? READ : TRIAL) });
    const at = (w, offset) => { w.R.clock.now = w.until + offset; };
    const inBucket = w => [...w.R.bucket.objects.keys()].filter(k => k.startsWith(w.rt + "/"));
    const helloKeys = async w => { const h = await call(w.R, "POST", "/relay/v1/t/" + w.rt + "/hello", { json: {} }); return h.status === 200 ? Object.keys(h.json).sort().join() : tail(h); };
    const renewWith = (w, body, worker) => countedCall(worker || W, w.R, "POST", "/relay/v1/t/" + w.rt + "/grant", { json: body });
    const grantNow = (w, o) => K.grantFor(w.lead.pub, w.R.clock.now, o);
    const statesOf = (w, token) => call(w.R, "GET", "/relay/v1/t/" + w.rt + "/states", { token });
    const wrapOf = (w, token) => call(w.R, "GET", "/relay/v1/t/" + w.rt + "/wrap", { token });
    const closedBy = ws => (ws && ws.closed ? [ws.closed.code, ws.closed.reason === B.REASONS["team-lapsed"]] : null);
    /* A scene that throws has not held. */
    const held = async f => { try { return await f(); } catch (e) { return { failed: String(e && e.message) }; } };

    /* A team made at T0L under a grant ending END later, paid or a trial, through the Worker, with its two desks, a blob of the
       lead's and two unused invitations (the first carrying a wrap); the alarm as the create left it is kept. `o.T` is a copy of
       relay/team.cjs to run in place of the product's, `o.R` a relay a leg brings. */
    async function lapseWorld(paid, o) {
      const opts = o || {};
      const R = opts.R || relayEnv(opts.T ? { team: opts.T } : {});
      R.clock.now = T0L;
      const w = { R, rt: hex(16), lead: keyPair(false), desk: keyPair(true), other: keyPair(true), rev: 0, devs: [], until: T0L + END };
      w.deskId = "k-" + hex(8);
      w.otherId = "k-" + hex(8);
      const body = K.createBody(w.rt, w.lead, T0L, bytes => signHex(w.lead, bytes), { grantOpts: { fields: { paid, until: w.until } } });
      const made = await call(R, "POST", "/relay/v1/teams", { json: body });
      if (made.status !== 200) throw new Error("the team was not made: " + JSON.stringify(made.json));
      w.armedAtCreate = R.alarms ? R.alarms.get(w.rt) : undefined;
      w.devs = [{ id: w.desk.keyId, pub: w.desk.pub, desk: w.deskId }, { id: w.other.keyId, pub: w.other.pub, desk: w.otherId }];
      if ((await devices(w, w.devs)).status !== 200) throw new Error("the desks were not enrolled");
      w.blob = sealAs(w, w.lead, "guide.ec", 1);
      if ((await put(w, await sessionOf(w, w.lead), w.blob)).status !== 200) throw new Error("the lead's blob was not taken");
      w.inv = { id: hex(16), token: hex(32) };
      w.inv2 = { id: hex(16), token: hex(32) };
      const added = await invites(w, [{ id: w.inv.id, hash: sha(w.inv.token), wrap: { epoch: 1, ct: "sealed" } }, { id: w.inv2.id, hash: sha(w.inv2.token) }], []);
      if (added.status !== 200) throw new Error("the invitations were not added");
      return w;
    }

    /* What each route answers at the relay's now: hello, fresh sessions of the lead and a desk and what they are told, since and
       its header, a fetch, a socket, the states, and the four writes, the token hello of the invitation `inv` among them. */
    async function routesNow(w, inv) {
      const out = { hello: await helloKeys(w) };
      const ls = await helloAs(w, w.lead), ds = await helloAs(w, w.desk);
      out.sessions = [tail(ls), tail(ds)];
      out.told = [ls.json && ls.json.lapse, ds.json && ds.json.lapse];
      const lead = ls.json && ls.json.session, desk = ds.json && ds.json.session;
      const list = await since(w, desk);
      out.since = tail(list);
      out.header = list.lapse;
      out.fetch = tail(await getBlob(w, desk, w.blob.id));
      out.socket = tail(await socket(w, desk));
      out.states = tail(await statesOf(w, lead));
      w.counter = (w.counter || 0) + 1;
      out.upload = tail(await put(w, desk, sealAs(w, w.desk, "desks/" + w.deskId + "/n" + w.counter + ".ec", w.counter)));
      out.devices = tail(await devices(w, w.devs));
      out.invites = tail(await invites(w, [{ id: hex(16), hash: sha(hex(32)) }], []));
      out.token = tail(await tokenHello(w, inv.id, inv.token, null, keyPair(true)));
      out.spent = !!(w.R.stores.get(w.rt).get("inv:" + inv.id) || {}).spent;
      return out;
    }
    const wantRoutes = (t, working) => ({ hello: "challenge,until", sessions: [200, 200], told: [t, t], since: 200, header: t, fetch: 200, socket: 200,
      states: 200, upload: working ? 200 : "team-lapsed", devices: working ? 200 : "team-lapsed", invites: working ? 200 : "team-lapsed",
      token: working ? 200 : "team-lapsed", spent: working });

    /* A paid team: working at end+29 d, read-only at end+31 d, still read-only at end+89 d, and swept by its alarm at end+91 d. */
    async function paidScene(T) {
      const w = await lapseWorld(true, { T });
      at(w, 29 * DAY);
      const working = await routesNow(w, w.inv);
      at(w, 31 * DAY);
      const reading = await routesNow(w, w.inv2);
      at(w, 89 * DAY);
      const ro = told(w.until, true, "read-only");
      const late = [await helloKeys(w), ((await helloAs(w, w.desk)).json || {}).lapse, await w.R.ring(w.rt)];
      const sock = wsOf(w, (await socket(w, await sessionOf(w, w.desk))).socket);
      at(w, 91 * DAY);
      const rang = await w.R.ring(w.rt);
      const goneStore = w.R.stores.get(w.rt);
      const gone = { rang, bucket: inBucket(w).length, store: goneStore.dump().length, mark: goneStore.get("swept") === w.lead.pub,
        alarm: w.R.alarms.get(w.rt) === w.R.clock.now + C.SWEPT_KEEP_MS, hello: await helloKeys(w),
        socket: closedBy(sock) };
      return {
        a: sameJ(working, wantRoutes(told(w.until, true, "working"), true)),
        b: sameJ(reading, wantRoutes(ro, false)),
        c: w.armedAtCreate === w.until + READ && sameJ(late, ["challenge,until", ro, true])
          && sameJ(gone, { rang: true, bucket: 0, store: 2, mark: true, alarm: true, hello: "not-enrolled", socket: [4400, true] }),
        detail: JSON.stringify({ working, reading, late, gone, armed: w.armedAtCreate === w.until + READ }),
      };
    }

    /* A paid team read-only at end+31 d, renewed by a later grant: working again, every write taken, the alarm moved. */
    async function restoreScene(T) {
      const w = await lapseWorld(true, { T });
      at(w, 31 * DAY);
      const g = grantNow(w);
      const rn = await renewWith(w, { grant: g });
      const ds = await helloAs(w, w.desk), desk = ds.json && ds.json.session;
      const after = [tail(await put(w, desk, sealAs(w, w.desk, "desks/" + w.deskId + "/again.ec", 1))), tail(await devices(w, w.devs)),
        tail(await invites(w, [{ id: hex(16), hash: sha(hex(32)) }], [])), tail(await tokenHello(w, w.inv.id, w.inv.token, null, keyPair(true)))];
      const kept = w.R.stores.get(w.rt).get("team");
      const ok = rn.r.status === 200 && rn.gets === 1 && sameJ(rn.r.json, { ok: true, lapse: told(g.until, true, "working") })
        && sameJ(ds.json && ds.json.lapse, told(g.until, true, "working")) && sameJ(after, [200, 200, 200, 200])
        && w.R.alarms.get(w.rt) === g.until + READ && kept.until === g.until && kept.paid === true;
      return { ok, detail: JSON.stringify({ renewal: [rn.r.status, rn.gets], after, alarm: w.R.alarms.get(w.rt) === g.until + READ }) };
    }

    /* A trial's team: at its until every route but hello and renewal refuses, sessions held from before included, its sockets are
       closed, and its alarm moves to the sweep; a paid grant then restores it; another trial's team is swept 30 days on. */
    async function trialScene(T) {
      const w = await lapseWorld(false, { T });
      at(w, -2 * MIN);
      const L = await sessionOf(w, w.lead), D = await sessionOf(w, w.desk);
      const J = (await tokenHello(w, w.inv.id, w.inv.token, null, keyPair(true))).json.session;
      const openedDesk = await socket(w, D);
      const ws1 = wsOf(w, openedDesk.socket);
      const openedLead = await socket(w, L);
      const ws2 = wsOf(w, openedLead.socket);
      const out = { before: [tail(await since(w, D)), tail(await wrapOf(w, J)), tail(await statesOf(w, L))] };
      at(w, 0);
      out.hello = await helloKeys(w);
      out.sessions = [tail(await helloAs(w, w.lead)), tail(await helloAs(w, w.desk))];
      out.reads = [tail(await since(w, D)), tail(await getBlob(w, D, w.blob.id)), tail(await socket(w, D)), tail(await statesOf(w, L)), tail(await wrapOf(w, J))];
      out.writes = [tail(await put(w, D, sealAs(w, w.desk, "desks/" + w.deskId + "/late.ec", 1))), tail(await devices(w, w.devs)),
        tail(await invites(w, [{ id: hex(16), hash: sha(hex(32)) }], [])), tail(await tokenHello(w, w.inv2.id, w.inv2.token, null, keyPair(true)))];
      await w.R.object(w.rt).webSocketMessage(ws1, JSON.stringify({ type: "ping" }));
      out.ping = closedBy(ws1);
      out.open = !!ws2 && !ws2.closed;
      out.rang = await w.R.ring(w.rt);
      out.rung = closedBy(ws2);
      out.next = w.R.alarms.get(w.rt) === w.until + TRIAL;
      const lapsed = Array(5).fill("team-lapsed");
      const e = w.armedAtCreate === w.until && sameJ(out, { before: [200, "not-enrolled", 200], hello: "challenge,until", sessions: ["team-lapsed", "team-lapsed"],
        reads: lapsed, writes: lapsed.slice(1), ping: [4400, true], open: true, rang: true, rung: [4400, true], next: true });

      at(w, 10 * DAY);
      const g = grantNow(w, { fields: { paid: true } });
      const rn = await renewWith(w, { grant: g });
      const ds = await helloAs(w, w.desk);
      const up = tail(await put(w, ds.json && ds.json.session, sealAs(w, w.desk, "desks/" + w.deskId + "/back.ec", 2)));
      const f = rn.r.status === 200 && sameJ(rn.r.json, { ok: true, lapse: told(g.until, true, "working") }) && ds.status === 200
        && sameJ(ds.json.lapse, told(g.until, true, "working")) && up === 200 && w.R.alarms.get(w.rt) === g.until + READ;

      const v = await lapseWorld(false, { T });
      at(v, 0);
      const r0 = await v.R.ring(v.rt);
      at(v, TRIAL - 1);
      const early = [await v.R.ring(v.rt), await helloKeys(v), inBucket(v).length > 0];
      at(v, TRIAL);
      const late = [await v.R.ring(v.rt), inBucket(v).length, v.R.stores.get(v.rt).dump().length, v.R.alarms.get(v.rt) === v.R.clock.now + C.SWEPT_KEEP_MS, await helloKeys(v)];
      const g2 = r0 && sameJ(early, [false, "challenge,until", true]) && sameJ(late, [true, 0, 2, true, "not-enrolled"]);
      return { e, f, g: g2, detail: JSON.stringify({ out, renewal: [rn.r.status, ds.status, up], early, late }) };
    }

    /* Renewals that must not move a team: a grant that does not hold refused by the Worker with no object fetched; a good grant of
       another lead's refused by the object; an earlier grant answered and changing nothing; a team never made not enrolled. */
    async function renewScene(worker, T) {
      const w = await lapseWorld(true, { T });
      at(w, -29 * DAY);
      const now = w.R.clock.now, st = () => w.R.stores.get(w.rt).get("team");
      const strayKey = keyPair(false), stray = { id: "stray-1", pub: strayKey.pub, privateKey: strayKey.privateKey };
      const bad = [{}, { grant: "grant" }, { grant: grantNow(w, { fields: { issued: now - 10 * DAY, until: now - 1 } }) },
        { grant: grantNow(w, { signer: stray }) }, { grant: grantNow(w, { fields: { kind: "etiuda-licence" } }) }];
      const seen = [];
      for (const body of bad) { const x = await renewWith(w, body, worker); seen.push({ refused: refused(x.r, "bad-grant"), gets: x.gets, until: st().until }); }
      const o = await renewWith(w, { grant: K.grantFor(keyPair(false).pub, now) }, worker);
      const e = await renewWith(w, { grant: grantNow(w, { fields: { until: now + DAY } }) }, worker);
      const nrt = hex(16);
      const n = await countedCall(worker, w.R, "POST", "/relay/v1/t/" + nrt + "/grant", { json: { grant: K.grantFor(keyPair(false).pub, now) } });
      return {
        zero: seen.every(s => s.refused && s.gets === 0 && s.until === w.until),
        objectSays: seen.every(s => s.refused && s.until === w.until),
        other: refused(o.r, "bad-grant") && o.gets === 1 && st().until === w.until && st().paid === true,
        earlier: e.r.status === 200 && st().until === w.until && st().paid === true && sameJ(e.r.json, { ok: true, lapse: told(w.until, true, "working") }),
        never: refused(n.r, "not-enrolled") && n.gets === 1 && w.R.stores.get(nrt).dump().length === 0,
        detail: JSON.stringify({ seen, other: [o.r.status, o.gets], earlier: [e.r.status, st().until === w.until], never: [n.r.status, n.gets] }),
      };
    }

    /* Hello says nothing of the lapse, and a call that has not shown who it is hears its own refusal, not the lapse. */
    async function silentScene() {
      const w = await lapseWorld(true);
      at(w, 31 * DAY);
      const a = [await helloKeys(w), tail(await devices(w, w.devs, { signer: keyPair(false), rev: 99 })), tail(await tokenHello(w, w.inv.id, hex(32)))];
      const v = await lapseWorld(false);
      at(v, 0);
      const b = [await helloKeys(v), tail(await helloAs(v, v.lead, { sig: "00".repeat(64) }))];
      return { ok: sameJ(a, ["challenge,until", "bad-signature", "not-enrolled"]) && sameJ(b, ["challenge,until", "bad-signature"]), detail: JSON.stringify({ a, b }) };
    }

    /* An object written by a request that died with its object before its commit has its row from before the put, and the sweep
       deletes it; a sweep whose delete fails keeps that object's row alone and rings again an hour on. */
    async function recordScene(T) {
      const w = await lapseWorld(true, { T });
      const st = w.R.stores.get(w.rt), lead = await sessionOf(w, w.lead);
      const b = sealAs(w, w.lead, "notes.ec", 2);
      const lostObj = await diedAfterWrite(w, lead, b);
      const rowed = !!lostObj && w.R.bucket.objects.has(lostObj) && st.get("put:" + lostObj) !== undefined;
      const named = new Set(st.list("blob:").map(([, m]) => m.obj).concat(st.list("put:").map(([k]) => k.slice(4)), st.list("orphan:").map(([k]) => k.slice(7))));
      const every = inBucket(w).length === 2 && inBucket(w).every(k => named.has(k));
      at(w, 91 * DAY);
      const rang = await w.R.ring(w.rt);
      const a = rowed && every && rang && inBucket(w).length === 0;

      const v = await lapseWorld(true, { T });
      at(v, 91 * DAY);
      v.R.bucket.failDeletes(1);
      const r1 = await v.R.ring(v.rt);
      const left = inBucket(v), keys = v.R.stores.get(v.rt).dump().map(([k]) => k);
      const retry = v.R.alarms.get(v.rt) === v.R.clock.now + HOUR;
      v.R.clock.now += HOUR;
      const r2 = await v.R.ring(v.rt);
      const marked = v.R.stores.get(v.rt).get("swept") === v.lead.pub;
      const afterSweep = v.R.stores.get(v.rt);
      const missed = r1 && left.length === 1 && sameJ(keys, ["orphan:" + left[0], "swept", "sweptAt"]) && marked && retry && r2 && inBucket(v).length === 0
        && afterSweep.dump().length === 2 && afterSweep.get("swept") === v.lead.pub && v.R.alarms.get(v.rt) === afterSweep.get("sweptAt") + C.SWEPT_KEEP_MS
        && afterSweep.get("sweptAt") === v.R.clock.now - HOUR;
      return { a, b: missed, detail: JSON.stringify({ lost: !!lostObj, rowed, every, rang, left: inBucket(w).length, r1, kept: keys.length, retry, r2 }) };
    }

    /* A team gone by the clock whose alarm has not rung is swept by the next request, and the same lead may make it afresh. */
    async function lazyScene(T) {
      const w = await lapseWorld(true, { T });
      at(w, 91 * DAY);
      const hello = await helloKeys(w), st = w.R.stores.get(w.rt);
      const emptied = [st.dump().length, inBucket(w).length];
      const body = K.createBody(w.rt, w.lead, w.R.clock.now, bytes => signHex(w.lead, bytes));
      const made = await call(w.R, "POST", "/relay/v1/teams", { json: body });
      const team = st.get("team");
      return { ok: hello === "not-enrolled" && sameJ(emptied, [2, 0]) && made.status === 200 && !!team && team.epoch === 0 && team.until === body.grant.until
        && st.list("dev:").length === 0 && st.list("blob:").length === 0, detail: JSON.stringify({ hello, emptied, made: made.status }) };
    }

    /* A team with no alarm, as one made before the alarm existed, gets one at its next session. */
    async function armScene(T) {
      const w = await lapseWorld(true, { T });
      w.R.alarms.delete(w.rt);
      const s = await helloAs(w, w.desk);
      return s.status === 200 && w.R.alarms.get(w.rt) === w.until + READ;
    }

    /* RelayTeam over real SQLite: the create sets the object's alarm, and the alarm at the sweep leaves no table and no object. The
       core is handed the test root and a set clock as it is made. */
    async function sqlScene(T) {
      const Tm = T || require(PRODUCT.team), ctx = X.doCtx(), clk = { now: T0L };
      const env = { BLOBS: S.memoryBucket(), NOW: () => clk.now };
      const real = C.createCore;
      let team;
      C.createCore = deps => real(Object.assign({}, deps, { roots: K.ROOTS, clock: () => clk.now }));
      try { team = new Tm.RelayTeam(ctx, env); } finally { C.createCore = real; }
      const scoped = { idFromName: n => ({ name: String(n) }), get: () => ({ fetch: r => team.fetch(r) }) };
      env.TEAMS = { jurisdiction: j => (j === "eu" ? scoped : null) };
      const w = await lapseWorld(true, { R: { env, clock: clk, bucket: env.BLOBS } });
      const tables = () => ctx.db.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all().map(r => r.name);
      const keys = () => { try { return ctx.db.prepare("SELECT k FROM kv ORDER BY k").all().map(r => r.k); } catch (e) { return [String(e && e.message)]; } };
      const out = { armed: (await ctx.storage.getAlarm()) === w.until + READ, before: tables(), objects: [...env.BLOBS.objects.keys()].length > 0 };
      clk.now = w.until + 91 * DAY;
      await team.alarm();
      Object.assign(out, { after: tables(), keys: keys(), left: [...env.BLOBS.objects.keys()].length, alarm: (await ctx.storage.getAlarm()) === clk.now + C.SWEPT_KEEP_MS });
      return out;
    }
    const WANT_SQL = { armed: true, before: ["kv"], objects: true, after: ["kv"], keys: ["swept", "sweptAt"], left: 0, alarm: true };

    /* Each state's edges, in milliseconds. A core that has no lapseOf does not hold them. */
    const edgesHold = () => {
      if (typeof C.lapseOf !== "function") return false;
      const u = T0L, L = (paid, t) => C.lapseOf({ until: u, paid }, t).state;
      return L(true, u + WORK - 1) === "working" && L(true, u + WORK) === "read-only" && L(true, u + READ - 1) === "read-only" && L(true, u + READ) === "gone"
        && L(false, u - 1) === "working" && L(false, u) === "lapsed" && L(false, u + TRIAL - 1) === "lapsed" && L(false, u + TRIAL) === "gone"
        && sameJ(C.lapseOf({ paid: true }, u), { state: "lapsed", until: null, readOnly: null, swept: null })
        && C.WORK_AFTER_MS === WORK && C.READ_AFTER_MS === READ && C.TRIAL_KEEP_MS === TRIAL;
    };

    /* A paid team presented a trial's grant ending 5 days after its own: refused trial-over-paid while the paid end is still to come, the
       row unchanged; a day past it, the trial's later until is kept and told, and the paid schedule still stands, working to the paid end
       and 30 days, read-only to 90, swept then (E2 of the test architect's verdict). */
    async function paidThenTrialScene(T) {
      const w = await lapseWorld(true, { T });
      at(w, -29 * DAY);
      const rowBefore = JSON.stringify(w.R.stores.get(w.rt).get("team"));
      const early = await renewWith(w, { grant: grantNow(w, { fields: { paid: false, until: w.until + 5 * DAY } }) });
      const earlyRefused = refused(early.r, "trial-over-paid") && JSON.stringify(w.R.stores.get(w.rt).get("team")) === rowBefore;
      at(w, DAY);
      const g = grantNow(w, { fields: { paid: false, until: w.until + 5 * DAY } });
      const rn = await renewWith(w, { grant: g });
      const row = w.R.stores.get(w.rt).get("team");
      const want = state => ({ state, until: w.until + 5 * DAY, readOnly: w.until + WORK, swept: w.until + READ });
      const out = { earlyRefused, renewal: [rn.r.status, rn.r.json && rn.r.json.lapse], row: [row.until, row.paid, row.paidUntil], alarm: w.R.alarms.get(w.rt) };
      const stand = async (offset, counter) => {
        at(w, offset);
        const s = await helloAs(w, w.desk), token = s.json && s.json.session;
        const r = [tail(s), s.json && s.json.lapse && s.json.lapse.state];
        if (counter) r.push(tail(await put(w, token, sealAs(w, w.desk, "desks/" + w.deskId + "/c" + counter + ".ec", counter))));
        return r;
      };
      out.at29 = await stand(29 * DAY, 1);
      out.at31 = await stand(31 * DAY, 2);
      out.at89 = await stand(89 * DAY, 0);
      at(w, 91 * DAY);
      out.rang = await w.R.ring(w.rt);
      out.gone = [inBucket(w).length, w.R.stores.get(w.rt).dump().length];
      const ok = sameJ(out, { earlyRefused: true, renewal: [200, want("working")], row: [w.until + 5 * DAY, false, w.until], alarm: w.until + READ, at29: [200, "working", 200],
        at31: [200, "read-only", "team-lapsed"], at89: [200, "read-only"], rang: true, gone: [0, 2] });
      return { ok, detail: JSON.stringify(out) };
    }

    /* A read-only team's lead takes a departed desk off: a set that only removes is taken and the key loses its session; one that
       adds a key, moves a kept key to another desk, or replaces a key is refused team-lapsed (E1 of the test architect's verdict). */
    async function withdrawScene(T) {
      const w = await lapseWorld(true, { T });
      at(w, 31 * DAY);
      const os = await sessionOf(w, w.other), fresh = keyPair(true);
      const asked = [
        await devices(w, w.devs.concat([{ id: fresh.keyId, pub: fresh.pub, desk: "k-" + hex(8) }])),
        await devices(w, [Object.assign({}, w.devs[0], { desk: "k-" + hex(8) })]),
        await devices(w, [{ id: fresh.keyId, pub: fresh.pub, desk: w.devs[1].desk }]),
        await devices(w, [w.devs[0]]),
      ].map(tail);
      const st = w.R.stores.get(w.rt);
      const kept = [st.get("dev:" + w.other.keyId) === undefined, !!st.get("dev:" + w.desk.keyId), st.get("dev:" + fresh.keyId) === undefined];
      const after = [tail(await since(w, os)), tail(await helloAs(w, w.other)), tail(await since(w, await sessionOf(w, w.desk)))];
      const ok = sameJ(asked, ["team-lapsed", "team-lapsed", "team-lapsed", 200]) && sameJ(kept, [true, true, true]) && sameJ(after, ["removed", "removed", 200]);
      return { ok, detail: JSON.stringify({ asked, kept, after }) };
    }

    /* A read-only team's lead cancels an invitation: a drop of one the relay holds, with nothing added and no wrap replaced, is taken
       and that row is gone. A call that adds, replaces a wrap, or drops nothing held is refused team-lapsed. A drop once a trial has
       lapsed is taken too. */
    async function cancelScene(T) {
      const w = await lapseWorld(true, { T });
      at(w, 31 * DAY);
      const st = w.R.stores.get(w.rt);
      const wrapBefore = JSON.stringify((st.get("inv:" + w.inv.id) || {}).wrap);
      const added = { id: hex(16), hash: sha(hex(32)) };
      const beside = { id: hex(16), hash: sha(hex(32)) };
      const resealWrap = { epoch: 2, ct: "aa" };
      const t0 = w.R.clock.now;
      const reseal = await call(w.R, "POST", "/relay/v1/t/" + w.rt + "/invites", { json: {
        add: [], drop: [], wraps: [{ id: w.inv.id, wrap: resealWrap }], t: t0,
        sig: signHex(w.lead, C.invitesBytes(w.rt, t0, [], [], [{ id: w.inv.id, wrap: resealWrap }])),
      } });
      const wrapHeld = JSON.stringify((st.get("inv:" + w.inv.id) || {}).wrap) === wrapBefore;
      const addOnly = await invites(w, [added], []);
      const both = await invites(w, [beside], [w.inv2.id]);
      const unknown = await invites(w, [], [hex(16)]);
      const empty = await invites(w, [], []);
      const dropped = await invites(w, [], [w.inv.id]);
      const v = await lapseWorld(false, { T });
      at(v, 0);
      const trialDrop = await invites(v, [], [v.inv.id]);
      const asked = [reseal, addOnly, both, unknown, empty, dropped, trialDrop].map(tail);
      const kept = [
        wrapHeld,
        st.get("inv:" + added.id) === undefined,
        !!st.get("inv:" + w.inv2.id),
        st.get("inv:" + beside.id) === undefined,
        st.get("inv:" + w.inv.id) === undefined,
        !!v.R.stores.get(v.rt).get("inv:" + v.inv.id),
      ];
      const ok = sameJ(asked, ["team-lapsed", "team-lapsed", "team-lapsed", "team-lapsed", "team-lapsed", 200, 200])
        && sameJ(kept, [true, true, true, true, true, false]);
      return { ok, detail: JSON.stringify({ asked, kept }) };
    }

    /* A lapse never gates an act that takes access away or lets a person go. A lapsed trial's lead takes a desk off: a set that adds a
       key is refused team-lapsed, one that only removes is taken, the key's row goes, its session held from before is refused removed,
       and once the team is renewed the key's hello is refused removed while the kept desk reads. */
    async function letGoDevicesScene(T) {
      const w = await lapseWorld(false, { T });
      at(w, -2 * MIN);
      const os = await sessionOf(w, w.other);
      at(w, 0);
      const fresh = keyPair(true);
      const asked = [tail(await devices(w, w.devs.concat([{ id: fresh.keyId, pub: fresh.pub, desk: "k-" + hex(8) }]))), tail(await devices(w, [w.devs[0]]))];
      const st = w.R.stores.get(w.rt);
      const rows = [st.get("dev:" + w.other.keyId) === undefined, !!st.get("gone:" + w.other.keyId), !!st.get("dev:" + w.desk.keyId), st.get("dev:" + fresh.keyId) === undefined];
      const held1 = tail(await since(w, os));
      at(w, 10 * DAY);
      const rn = await renewWith(w, { grant: grantNow(w, { fields: { paid: true } }) });
      const after = [tail(await helloAs(w, w.other)), tail(await since(w, await sessionOf(w, w.desk)))];
      const ok = sameJ(asked, ["team-lapsed", 200]) && sameJ(rows, [true, true, true, true]) && held1 === "removed" && rn.r.status === 200
        && sameJ(after, ["removed", 200]);
      return { ok, detail: JSON.stringify({ asked, rows, held: held1, renewal: rn.r.status, after }) };
    }

    /* A lapsed trial's lead withdraws its invitations: a call that adds, alone or beside a drop, is refused team-lapsed; a drop-only call
       is taken, both rows go, the session the used invitation held is gone, and once the team is renewed the used token is refused spent
       and the unused one is not enrolled. */
    async function letGoInvitesScene(T) {
      const w = await lapseWorld(false, { T });
      at(w, -2 * MIN);
      const J = ((await tokenHello(w, w.inv.id, w.inv.token, null, keyPair(true))).json || {}).session;
      at(w, 0);
      const asked = [tail(await invites(w, [{ id: hex(16), hash: sha(hex(32)) }], [])), tail(await invites(w, [{ id: hex(16), hash: sha(hex(32)) }], [w.inv2.id])),
        tail(await invites(w, [], [w.inv.id, w.inv2.id]))];
      const st = w.R.stores.get(w.rt);
      const rows = [st.get("inv:" + w.inv.id) === undefined, st.get("inv:" + w.inv2.id) === undefined, st.get("sp:" + w.inv.id) !== undefined,
        !st.list("ses:").some(([, s]) => s && s.inv === w.inv.id)];
      const wrapped = tail(await wrapOf(w, J));
      at(w, 10 * DAY);
      const rn = await renewWith(w, { grant: grantNow(w, { fields: { paid: true } }) });
      const after = [tail(await tokenHello(w, w.inv.id, w.inv.token, null, keyPair(true))), tail(await tokenHello(w, w.inv2.id, w.inv2.token, null, keyPair(true)))];
      const ok = !!J && sameJ(asked, ["team-lapsed", "team-lapsed", 200]) && sameJ(rows, [true, true, true, true]) && wrapped === "no-hello" && rn.r.status === 200
        && sameJ(after, ["token-spent", "not-enrolled"]);
      return { ok, detail: JSON.stringify({ asked, rows, wrapped, renewal: rn.r.status, after }) };
    }

    /* A lapsed trial's desk takes back the request it sent while the trial worked: a fresh hello opens its invitation's session, which
       reads nothing (since answers it not-enrolled, a fetch and the wrap team-lapsed) and takes the withdrawal; the invitation reads withdrawn and
       the request is gone, the next hello is refused team-lapsed, and once the team is renewed the lead's yes is refused withdrawn. */
    async function letGoWithdrawScene(T) {
      const w = await lapseWorld(false, { T });
      at(w, -2 * DAY);
      const token = hex(32), id = hex(16), who = keyPair(true), place = "desk:k-" + hex(8);
      const listed = tail(await invites(w, [{ id, hash: sha(token) }], []));
      const hello = await boundHello(w, who, id, token);
      const ask = sealJoin(w, who, 1, place);
      const up = tail(await put(w, hello.json && hello.json.session, ask, { extra: { pub: who.pub } }));
      at(w, DAY);
      const s = await helloAs(w, who), S = s.json && s.json.session;
      const reads = [tail(await since(w, S)), tail(await getBlob(w, S, id)), tail(await wrapOf(w, S))];
      const del = B.seal({ relayTeamId: w.rt, epoch: 1, teamKey: crypto.randomBytes(32), writer: { keyId: who.keyId, privateKey: who.privateKey },
        path: "desks/" + place.slice(5) + "/join.json", body: "", counter: 2, place, kind: "delete", supersedes: ask.id });
      const gone = tail(await put(w, S, del));
      const st = w.R.stores.get(w.rt), row = st.get("inv:" + id) || {};
      const rows = [row.withdrawn === true, row.uploaded === false, st.get("blob:" + ask.id) === undefined];
      const again = tail(await helloAs(w, who));
      at(w, 10 * DAY);
      const rn = await renewWith(w, { grant: grantNow(w, { fields: { paid: true } }) });
      const yes = tail(await devices(w, w.devs.concat([{ id: who.keyId, pub: who.pub, desk: place.slice(5) }])));
      const ok = listed === 200 && up === 200 && tail(s) === 200 && sameJ(reads, ["not-enrolled", "team-lapsed", "team-lapsed"]) && gone === 200
        && sameJ(rows, [true, true, true]) && again === "team-lapsed" && rn.r.status === 200 && yes === "withdrawn";
      return { ok, detail: JSON.stringify({ listed, up, session: tail(s), reads, gone, rows, again, renewal: rn.r.status, yes }) };
    }

    /* Board 987: a desk taken off leaves its blobs to the lead for REMOVED_KEEP_MS of time the team can read, so no rule about a lapse costs
       the lead a removed desk's uploads it could have read had the team paid on time. The desk uploads at the until less 4 days and is taken
       off at `off` from the until; with `prune`, a desk takes its request back at the until and 9 days, an upload whose commit prunes while
       the team is lapsed; at `back` the team is renewed, handed to a new lead or made again by its lead (`how`). Answers what the lead then
       sees of the blob just after, a minute before the `left` of its keep runs out, and a minute after. */
    async function heldLapseScene(o) {
      const w = await lapseWorld(false);
      at(w, -4 * DAY);
      const f = sealAs(w, w.desk, "desks/" + w.deskId + "/kept.ec", 1);
      const steps = [tail(await put(w, await sessionOf(w, w.desk), f))];
      let ask = null, who = null, place = null;
      if (o.prune) {
        at(w, -2 * DAY);
        const token = hex(32), id = hex(16);
        who = keyPair(true);
        place = "desk:k-" + hex(8);
        steps.push(tail(await invites(w, [{ id, hash: sha(token) }], [])));
        const hello = await boundHello(w, who, id, token);
        ask = sealJoin(w, who, 1, place);
        steps.push(tail(await put(w, hello.json && hello.json.session, ask, { extra: { pub: who.pub } })));
      }
      at(w, o.off);
      steps.push(tail(await devices(w, [w.devs[1]])));
      const st = w.R.stores.get(w.rt), obj = (st.get("held:" + f.id) || {}).obj;
      if (o.prune) {
        at(w, 9 * DAY);
        const s = await helloAs(w, who);
        const del = B.seal({ relayTeamId: w.rt, epoch: 1, teamKey: crypto.randomBytes(32), writer: { keyId: who.keyId, privateKey: who.privateKey },
          path: "desks/" + place.slice(5) + "/join.json", body: "", counter: 2, place, kind: "delete", supersedes: ask.id });
        steps.push(tail(await put(w, s.json && s.json.session, del)));
        steps.push(!!st.get("held:" + f.id) && w.R.bucket.objects.has(obj));
      }
      at(w, o.back);
      const backAt = w.R.clock.now;
      let reader = w.lead, reopened = null;
      if (o.how === "renew") reopened = (await renewWith(w, { grant: grantNow(w, { fields: { paid: true } }) })).r.status;
      else if (o.how === "lead") {
        const next = keyPair(false), to = { keyId: next.keyId, pub: next.pub };
        reopened = (await call(w.R, "POST", "/relay/v1/t/" + w.rt + "/lead", { json: { to, t: backAt,
          sig: signHex(w.lead, C.leadBytes(w.rt, to.keyId, to.pub, backAt)), grant: K.grantFor(next.pub, backAt) } })).status;
        reader = next;
      } else reopened = (await create(w, w.lead, backAt)).status;
      const look = async () => {
        const s = await sessionOf(w, reader), list = await since(w, s);
        return [Array.isArray(list.json) && list.json.some(e => e.meta.id === f.id), tail(await getBlob(w, s, f.id))];
      };
      const after = await look();
      w.R.clock.now = backAt + o.left - MIN;
      const before = await look();
      w.R.clock.now = backAt + o.left + MIN;
      const past = await look();
      const gone = !!obj && !w.R.bucket.objects.has(obj) && st.get("held:" + f.id) === undefined;
      const ok = steps.every(x => x === 200 || x === true) && reopened === 200 && sameJ(after, [true, 200]) && sameJ(before, [true, 200])
        && sameJ(past, [false, "missing"]) && gone;
      return { ok, detail: JSON.stringify({ how: o.how, steps, reopened, after, before, past, gone }) };
    }

    const paid = await held(() => paidScene());
    check(paid.a === true, "977a a paid team at its grant's end and 29 days is working: hello answers its challenge alone, the lead's and a desk's sessions are each told"
      + " { state: working, until, readOnly: until + 30 d, swept: until + 90 d }, since carries the same in its etiuda-lapse header, and fetch, socket, states,"
      + " upload, devices, invites and an invitation's token hello are answered: " + (paid.detail || paid.failed));
    check(paid.b === true, "977b at the end and 31 days it is read-only: hello, sessions told read-only, since, fetch, socket and states are answered, and an upload,"
      + " devices, invites and a token hello are refused team-lapsed, the token left unspent");
    check(paid.c === true, "977c the create set its alarm to the end and 90 days; at 89 days it is still read-only, and the alarm a socket brought forward rings without sweeping; at 91 days it rings,"
      + " deletes every object of the team, keeps the lead's public key and nothing else, sets its alarm SWEPT_KEEP_MS on for that mark alone and closes its sockets, and hello is answered not-enrolled");
    const restored = await held(() => restoreScene());
    check(restored.ok === true, "977d a renewal while read-only, a later grant for the team's lead, is answered with the team working under the new until, and an upload,"
      + " devices, invites and a token hello are then taken, the alarm moved to the new end and 90 days: " + (restored.detail || restored.failed));
    const trial = await held(() => trialScene());
    check(trial.e === true, "977e a trial's team at its until answers hello alone: new sessions, and since, fetch, socket, states and wrap under sessions held from before,"
      + " and every write are refused team-lapsed; a ping closes its socket, the alarm set at the create to the until rings and closes the rest, and is set to"
      + " the until and 30 days: " + (trial.detail || trial.failed));
    check(trial.f === true, "977f a paid grant presented to that trial's team 10 days after its until restores it: the renewal and the next session say working under"
      + " the new until, and an upload is taken");
    check(trial.g === true, "977g another trial's team, its alarm rung at the until, still answers hello a millisecond before the until and 30 days and is swept at that"
      + " instant: no object, the lead's public key alone, its alarm SWEPT_KEEP_MS on, hello not-enrolled");
    const renewal = await held(() => renewScene(W));
    check(renewal.zero === true && renewal.other === true && renewal.earlier === true && renewal.never === true,
      "977h a renewal with no grant, a grant that is not one, one that has ended, one a stray key signed or a licence is refused bad-grant by the Worker with no"
      + " object fetched; a good grant of another lead reaches the object once and is refused bad-grant there; an earlier grant is answered and moves nothing;"
      + " a renewal of a team never made is not-enrolled and leaves its storage empty: " + (renewal.detail || renewal.failed));
    const silent = await held(() => silentScene());
    check(silent.ok === true, "977i hello is answered with its challenge alone at a read-only team and at a lapsed trial's, and a devices call another key signed, a"
      + " wrong token and a forged hello hear their own refusals, not the lapse: " + (silent.detail || silent.failed));
    const recorded = await held(() => recordScene());
    check(recorded.a === true, "977j an object the bucket wrote for a request that died with its object before its commit has a put row from before its put, every"
      + " object of the team is named by a row, and the sweep deletes the lost one with the rest: " + (recorded.detail || recorded.failed));
    check(recorded.b === true, "977k a sweep whose delete of one object fails keeps that object's orphan row and the lead's public key, rings again an hour on, and then leaves no object,"
      + " the lead's public key alone and its alarm SWEPT_KEEP_MS on");
    const lazy = await held(() => lazyScene());
    check(lazy.ok === true, "977l a team gone by the clock whose alarm has not rung is swept by the next request, which hello answers not-enrolled, and its lead then"
      + " makes it afresh with no desk and no blob: " + (lazy.detail || lazy.failed));
    const armed = await held(() => armScene());
    check(armed === true, "977m a team with no alarm, as one made before the alarm, has it set to its end and 90 days at its next session");
    const sql = await held(() => sqlScene());
    check(sameJ(sql, WANT_SQL), "977n RelayTeam over real SQLite: the create sets the object's alarm to the end and 90 days, and the alarm past it leaves the kv table holding the lead's public key alone, no"
      + " object and the alarm SWEPT_KEEP_MS on: " + JSON.stringify(sql));
    const edges = edgesHold();
    const paidTrial = await held(() => paidThenTrialScene());
    const withdraw = await held(() => withdrawScene());
    check(edges, "977o the edges: paid working to the end and 30 days less a millisecond, read-only from that instant to the end and 90 days, a trial working to"
      + " its until and swept 30 days on; a team row with no until reads lapsed and is never swept; the three spans exported");
    check(paidTrial.ok === true, "977p a paid team with until T presented a trial's grant to T + 5 d refuses it trial-over-paid at T - 29 d, the row unchanged, and at"
      + " T + 1 d keeps T as its paid end beside the new until: it is told"
      + " { working, until: T + 5 d, readOnly: T + 30 d, swept: T + 90 d }, works and takes an upload at T + 29 d, reads and refuses an upload at T + 31 d, reads at"
      + " T + 89 d, and at T + 91 d its alarm has swept it: " + (paidTrial.detail || paidTrial.failed));
    check(withdraw.ok === true, "977q a read-only team's lead takes a desk off with a devices call that only removes it: the call is taken, the key is gone and its"
      + " session refused removed, the other desk still reads; a call that adds a key, moves a kept key to another desk or replaces a key is refused team-lapsed: "
      + (withdraw.detail || withdraw.failed));
    const cancel = await held(() => cancelScene());
    check(cancel.ok === true, "977r a read-only team's lead cancels an invitation with a drop-only call: the call is taken and that invitation's row is gone,"
      + " the other invitation stays; a call that adds, replaces a wrap, drops an id the relay does not hold or drops nothing is refused team-lapsed,"
      + " and a drop once a trial has lapsed is taken too: " + (cancel.detail || cancel.failed));
    const goDevices = await held(() => letGoDevicesScene());
    check(goDevices.ok === true, "977s a lapsed trial's lead takes a desk off with a devices call that only removes it: the call is taken, the key's row is gone and"
      + " its session held from before refused removed; a call that adds a key is refused team-lapsed; once renewed, the removed key's hello is refused removed"
      + " and the kept desk reads: " + (goDevices.detail || goDevices.failed));
    const goInvites = await held(() => letGoInvitesScene());
    check(goInvites.ok === true, "977t a lapsed trial's lead withdraws its invitations with a drop-only call: the call is taken, both rows are gone and the used"
      + " invitation's session with them; a call that adds an invitation, alone or beside a drop, is refused team-lapsed; once renewed, the used token is refused"
      + " spent and the unused one not enrolled: " + (goInvites.detail || goInvites.failed));
    const goWithdraw = await held(() => letGoWithdrawScene());
    check(goWithdraw.ok === true, "977u a lapsed trial's desk takes its request back: a fresh hello opens the asked invitation's session, which reads nothing and"
      + " takes the withdrawal; the request is gone, the next hello is refused team-lapsed, and once renewed the lead's yes is refused withdrawn: "
      + (goWithdraw.detail || goWithdraw.failed));
    const heldOff = await held(() => heldLapseScene({ how: "renew", off: DAY, back: 10 * DAY, left: 7 * DAY }));
    check(heldOff.ok === true, "987a a lapsed trial's lead takes a desk off and renews 9 days later: the lead lists and fetches the removed desk's upload after the"
      + " renewal, still at 7 days less a minute from it, and at 7 days and a minute it is deleted with its object (if the keep counts from the removal,"
      + " the first list after the renewal deletes it unread): " + (heldOff.detail || heldOff.failed));
    const heldRun = await held(() => heldLapseScene({ how: "renew", off: -3 * DAY, back: 20 * DAY, left: 4 * DAY }));
    check(heldRun.ok === true, "987b a desk taken off 3 days before a trial's until, renewed 20 days after it: the 4 days of the keep the lapse took are given"
      + " back from the renewal, so the lead lists and fetches the upload after it and at 4 days less a minute, and at 4 days and a minute it is deleted"
      + " (if the keep counts through the lapse, it is deleted unread; if the lapse restarts it whole, it is still there): " + (heldRun.detail || heldRun.failed));
    const heldPrune = await held(() => heldLapseScene({ how: "renew", prune: true, off: DAY, back: 12 * DAY, left: 7 * DAY }));
    check(heldPrune.ok === true, "987c a lapsed trial's lead takes a desk off, and 8 days later a desk's withdrawal of its request, the one upload a lapse"
      + " takes, prunes while reads are refused: the removed desk's upload and its object stay, and after a renewal the lead has its 7 days of it (if a"
      + " prune releases a keep that ran out while reads were refused, it is gone before the renewal): " + (heldPrune.detail || heldPrune.failed));
    const heldMove = await held(() => heldLapseScene({ how: "lead", off: DAY, back: 10 * DAY, left: 7 * DAY }));
    const heldMade = await held(() => heldLapseScene({ how: "create", off: DAY, back: 10 * DAY, left: 7 * DAY }));
    check(heldMove.ok === true && heldMade.ok === true, "987d a lapsed trial reopened 9 days after a removal by a handover to a new lead, or by its lead making"
      + " the team again under a new grant, gives the new lead, or the lead, the removed desk's upload for 7 days from that moment (if only a renewal"
      + " restarts the keep, the first list after the others deletes it unread): " + (heldMove.detail || heldMove.failed) + " " + (heldMade.detail || heldMade.failed));

    /* ---- 978: each line of the lapse lifted in a copy turns its leg red, and no product file is written ---- */
    const how2 = p => p.detail.split("\n")[0] + ", sha " + (p.back ? "unchanged" : "CHANGED");
    async function editTeam(edit, fn) {
      const digest = sha(fs.readFileSync(PRODUCT.team));
      let turned = false, detail = "plant line absent";
      try {
        const edited = edit(fs.readFileSync(PRODUCT.team, "utf8"));
        if (edited !== null) {
          const dir = copyOf({ "relay/team.cjs": edited, "relay/core.cjs": forwardTo(PRODUCT.core), "shell/relay/blob.cjs": forwardTo(PRODUCT.blob) });
          turned = await fn(require(path.join(dir, "relay", "team.cjs")));
          detail = turned ? "the check lifted" : "the check still held";
        }
      } catch (e) { detail = e && e.stack ? e.stack : String(e); }
      return { turned, back: sha(fs.readFileSync(PRODUCT.team)) === digest, detail };
    }
    const red = (s, k) => !s || s[k] !== true;
    /* Each plant counts only where the leg it turns red is green on the product. */
    const base = { "977a": paid.a === true, "977b": paid.b === true, "977c": paid.c === true, "977d": restored.ok === true, "977e": trial.e === true,
      "977h": renewal.zero === true && renewal.other === true && renewal.earlier === true, "977j": recorded.a === true, "977l": lazy.ok === true,
      "977m": armed === true, "977n": sameJ(sql, WANT_SQL), "977o": edges === true, "977p": paidTrial.ok === true, "977q": withdraw.ok === true, "977r": cancel.ok === true };
    const CORE_LIFTS = [
      ["lapse-trial", "977e", "a trial's team keeps working past its until", async () => red(await held(() => trialScene()), "e")],
      ["lapse-working", "977a", "a working team refuses", async () => red(await held(() => paidScene()), "a")],
      ["lapse-read", "977b", "a read-only team refuses its reads", async () => red(await held(() => paidScene()), "b")],
      ["lapse-upload", "977b", "a read-only team takes an upload", async () => red(await held(() => paidScene()), "b")],
      ["lapse-devices", "977b", "a read-only team takes a devices call", async () => red(await held(() => paidScene()), "b")],
      ["lapse-invites", "977b", "a read-only team takes an invites call", async () => red(await held(() => paidScene()), "b")],
      ["lapse-token", "977b", "a read-only team spends a token", async () => red(await held(() => paidScene()), "b")],
      ["lapse-session", "977e", "a lapsed trial issues a session", async () => red(await held(() => trialScene()), "e")],
      ["lapse-since", "977e", "a lapsed trial lists", async () => red(await held(() => trialScene()), "e")],
      ["lapse-blob", "977e", "a lapsed trial serves a blob", async () => red(await held(() => trialScene()), "e")],
      ["lapse-socket", "977e", "a lapsed trial opens a socket", async () => red(await held(() => trialScene()), "e")],
      ["lapse-wrap", "977e", "a lapsed trial serves a wrap", async () => red(await held(() => trialScene()), "e")],
      ["lapse-states", "977e", "a lapsed trial tells the states", async () => red(await held(() => trialScene()), "e")],
      ["renew-grant", "977h", "another lead's grant renews the team", async () => red(await held(() => renewScene(W)), "other")],
      ["until-later", "977h", "an earlier grant's renewal lowers the team's until", async () => red(await held(() => renewScene(W)), "earlier")],
    ];
    let n = 0;
    const label = () => { const k = n++; return (978 + Math.floor(k / 26)) + String.fromCharCode(97 + k % 26); };
    for (const [tag, leg, say, turns] of CORE_LIFTS) {
      const p = await liftCore("plant:" + tag, turns);
      check(base[leg] && p.turned && p.back, label() + " lifting plant:" + tag + " turns " + leg + " red (" + say + "), and the product file is never written: " + how2(p));
    }
    const edgePlant = await swapCore('now < p + WORK_AFTER_MS ? "working"', 'now <= p + WORK_AFTER_MS ? "working"', async () => !edgesHold());
    check(edges && edgePlant.turned && edgePlant.back, label() + " counting the end and 30 days itself as working turns 977o red, and the product file is never written: " + how2(edgePlant));
    const TEAM_LIFTS = [
      ["arm-create", "977c", "the create sets no alarm", async T => red(await held(() => paidScene(T)), "c")],
      ["arm-renew", "977d", "a renewal leaves the alarm where it was", async T => red(await held(() => restoreScene(T)), "ok")],
      ["arm-session", "977m", "a team with no alarm stays without one", async T => (await held(() => armScene(T))) !== true],
      ["sweep-lazy", "977l", "a team gone by the clock still answers until its alarm rings", async T => red(await held(() => lazyScene(T)), "ok")],
      ["sweep-delete", "977c", "the sweep leaves the team's objects in the bucket", async T => red(await held(() => paidScene(T)), "c")],
      ["sweep-wipe", "977c", "the sweep leaves the team's storage", async T => red(await held(() => paidScene(T)), "c")],
      ["r2-record", "977j", "an object lost before its commit has no row and outlives the sweep", async T => red(await held(() => recordScene(T)), "a")],
      ["lapse-close", "977e", "the alarm at a trial's until leaves its sockets open", async T => red(await held(() => trialScene(T)), "e")],
      ["lapse-ping", "977e", "a ping on a lapsed trial's socket is answered", async T => red(await held(() => trialScene(T)), "e")],
    ];
    for (const [tag, leg, say, turns] of TEAM_LIFTS) {
      const p = await editTeam(lineLifted("plant:" + tag), turns);
      check(base[leg] && p.turned && p.back, label() + " lifting plant:" + tag + " turns " + leg + " red (" + say + "), and the product file is never written: " + how2(p));
    }
    const TEAM_SWAPS = [
      ['Object.assign({ "etiuda-lapse": lapse }, HEADERS)', "HEADERS", "977a", "since carries no lapse", async T => red(await held(() => paidScene(T)), "a")],
      ["{ session: r.session, until: r.until, lapse: r.lapse }", "{ session: r.session, until: r.until }", "977a", "a key session is not told the lapse",
        async T => red(await held(() => paidScene(T)), "a")],
      ['sql.exec("DROP TABLE kv");', "", "977n", "the sweep leaves the kv table", async T => !sameJ(await held(() => sqlScene(T)), WANT_SQL)],
    ];
    for (const [from, to, leg, say, turns] of TEAM_SWAPS) {
      const p = await editTeam(swapped(from, to), turns);
      check(base[leg] && p.turned && p.back, label() + " in a copy of relay/team.cjs, " + say + ", which turns " + leg + " red, and the product file is never written: " + how2(p));
    }
    const workerRenew = await editWorker(lineLifted("plant:worker-renew"), async mod => {
      const r = await held(() => renewScene(mod.routeWith(K.ROOTS, env => env.NOW())));
      return r.zero === false && r.objectSays === true;
    });
    check(renewal.zero === true && workerRenew.turned && workerRenew.back, label() + " lifting plant:worker-renew makes a renewal whose grant does not hold wake"
      + " its object once, which refuses it itself, and the product file is never written: " + how2(workerRenew));
    const devicesSig = 'if (!verified(team.lead.pub, devicesBytes(rt, b.rev, b.t, b.keys, from), b.sig)) return no("bad-signature"); /* plant:devices-sig */ /* plant:devices-unsigned */';
    const earlyGate = await swapCore(devicesSig, "if (lapseGate(true)) return lapseGate(true); " + devicesSig, async () => {
      const r = await held(() => silentScene());
      return r.ok === false && typeof r.detail === "string" && r.detail.indexOf("team-lapsed") > -1;
    });
    check(silent.ok === true && earlyGate.turned && earlyGate.back, label() + " asking the lapse before a devices call's signature tells a key that signed nothing"
      + " that the team has lapsed, which turns 977i red, and the product file is never written: " + how2(earlyGate));
    const E_LIFTS = [
      ["paid-kept", "977p", "a trial's grant takes the paid end with it", async () => red(await held(() => paidThenTrialScene()), "ok")],
      ["lapse-withdraw", "977q", "a read-only team refuses a call that only removes a key", async () => red(await held(() => withdrawScene()), "ok")],
      ["lapse-drop-invites", "977r", "a read-only team refuses a call that only drops an invitation", async () => red(await held(() => cancelScene()), "ok")],
    ];
    for (const [tag, leg, say, turns] of E_LIFTS) {
      const p = await liftCore("plant:" + tag, turns);
      check(base[leg] && p.turned && p.back, label() + " lifting plant:" + tag + " turns " + leg + " red (" + say + "), and the product file is never written: " + how2(p));
    }
    const bestOf = await swapCore("state: RANK[paid] >= RANK[trial] ? paid : trial,", "state: trial,", async () => red(await held(() => paidThenTrialScene()), "ok"));
    check(base["977p"] && bestOf.turned && bestOf.back, label() + " standing a team by the latest grant's schedule alone cuts the paid team off at T + 5 d, which turns 977p"
      + " red, and the product file is never written: " + how2(bestOf));
    const sameKey = await swapCore("held.get(k.id).pub === k.pub && held.get(k.id).desk === k.desk", "true", async () => red(await held(() => withdrawScene()), "ok"));
    check(base["977q"] && sameKey.turned && sameKey.back, label() + " judging a removal by key ids alone lets a read-only team's call move a kept key to another desk,"
      + " which turns 977q red, and the product file is never written: " + how2(sameKey));
    const openAdd = await swapCore("if (add.length !== 0 || wraps.length !== 0) return false;", "if (false) return false;", async () => red(await held(() => cancelScene()), "ok"));
    check(base["977r"] && openAdd.turned && openAdd.back, label() + " treating every invitations call as a drop lets a read-only team add an invitation beside a drop,"
      + " which turns 977r red, and the product file is never written: " + how2(openAdd));
    const goSession = await liftCore("plant:let-go-session", async () => red(await held(() => letGoWithdrawScene()), "ok"));
    check(goWithdraw.ok === true && goSession.turned && goSession.back, "977v lifting plant:let-go-session refuses a lapsed trial's asked invitation its session,"
      + " so its desk cannot take its request back, which turns 977u red, and the product file is never written: " + how2(goSession));
    const goPut = await liftCore("plant:let-go-withdraw", async () => red(await held(() => letGoWithdrawScene()), "ok"));
    check(goWithdraw.ok === true && goPut.turned && goPut.back, "977w lifting plant:let-go-withdraw refuses a lapsed trial's withdrawal team-lapsed, which turns"
      + " 977u red, and the product file is never written: " + how2(goPut));
    const oneLift = await editTeam(lineLifted("plant:socket-one"), async T => {
      const p = await world({ team: T });
      const s = await sessionOf(p, p.desk);
      const a = await socket(p, s), b = await socket(p, s);
      const first = wsOf(p, a.socket);
      return !!first && !first.closed && !!wsOf(p, b.socket);
    });
    check(oneLift.turned && oneLift.back, "934s lifting plant:socket-one leaves both sockets of one session open, and the product file is never written: " + how2(oneLift));
    const frameLift = await editTeam(lineLifted("plant:frame-cap"), async T => {
      const p = await world({ team: T });
      const opened = await socket(p, await sessionOf(p, p.desk));
      const ws = wsOf(p, opened.socket);
      await p.R.object(p.rt).webSocketMessage(ws, "x".repeat(257));
      return !!ws && !ws.closed;
    });
    check(frameLift.turned && frameLift.back, "934t lifting plant:frame-cap leaves a 257-byte frame's socket open, and the product file is never written: " + how2(frameLift));
    const endLift = await editTeam(lineLifted("plant:socket-ended"), async T => {
      const p = await world({ team: T });
      const opened = await socket(p, await sessionOf(p, p.desk));
      const ws = wsOf(p, opened.socket);
      p.R.clock.now = C.SESSION_MS + 1;
      await p.R.ring(p.rt);
      return !!ws && !ws.closed;
    });
    check(endLift.turned && endLift.back, "934u lifting plant:socket-ended leaves a socket open after its session has ended, and the product file is never written: " + how2(endLift));
  }

  /* ---- 980: a swept id is kept for its own lead, and a revoked service key's grant is refused ---- */
  {
    const T0S = 1700000000000;
    const REVOKED_SAID = "That grant was signed by a revoked key, so the relay did not take it.";
    const SWEPT_SAID = "This team id is kept for its own team leader, so a create under another key is not taken.";
    function revDoc(keys, signer, serial) {
      const who = signer || K.ROOT;
      const doc = { kind: "etiuda-revocations", format: 1, serial: serial === undefined ? 1 : serial, keys: keys.slice().sort(),
        sig: { alg: "ed25519", keyId: who.id, value: "" } };
      doc.sig.value = crypto.sign(null, Buffer.from("etiuda-revocations\n" + doc.serial + "\n" + doc.keys.join(","), "utf8"), who.privateKey).toString("hex");
      return doc;
    }
    const revText = (keys, signer, serial) => JSON.stringify(revDoc(keys, signer, serial));
    /* The kept list, where the stand-in holds one. Absent on a relay that keeps nothing, so the leg fails its check instead of throwing. */
    function keptRow(R) {
      const store = R && R.revoked;
      return store && typeof store.get === "function" ? store.get("revoked") : undefined;
    }
    function rootNoted(R) {
      return call(R, "POST", "/relay/v1/teams", { json: createBody(hex(16), keyPair(false), R.clock.now) });
    }
    function hold(R, keys, serial) {
      R.env.REVOKED = revText(keys, null, serial);
      return rootNoted(R);
    }
    function delegateCreate(R) {
      const lead = keyPair(false);
      return call(R, "POST", "/relay/v1/teams", { json: createBody(hex(16), lead, R.clock.now, { grant: K.delegatedGrantFor(lead.pub, T0S) }) });
    }
    const markOnly = (st, pub) => {
      if (!st) return false;
      const dump = st.dump();
      return dump.length === 2 && dump[0][0] === "swept" && dump[0][1] === JSON.stringify(pub) && dump[1][0] === "sweptAt" && st.get("swept") === pub && st.get("team") === undefined;
    };
    async function sweptOf() {
      const R = relayEnv();
      R.clock.now = T0S;
      const rt = hex(16), lead = keyPair(false), until = T0S + DAY;
      const made = await call(R, "POST", "/relay/v1/teams", { json: createBody(rt, lead, T0S, { grantOpts: { fields: { paid: false, until } } }) });
      R.clock.now = until + 30 * DAY;
      const rang = await R.ring(rt);
      return { R, rt, lead, made, rang, st: R.stores.get(rt) };
    }
    async function objectGrant(R, rt, grant) {
      const res = await R.object(rt).fetch(new Request("https://relay.test/relay/v1/t/" + rt + "/grant", {
        method: "POST", body: JSON.stringify({ grant }), duplex: "half" }));
      let json = null;
      try { json = await res.json(); } catch { json = null; }
      return { status: res.status, json, meta: null, socket: null };
    }

    const eLead = keyPair(false), eGrant = K.delegatedGrantFor(eLead.pub, T0S);
    async function sceneA() {
      const row = await sweptOf();
      const mark = row.st && row.st.get("swept");
      const heldMark = markOnly(row.st, row.lead.pub);
      const again = await call(row.R, "POST", "/relay/v1/teams", { json: createBody(row.rt, row.lead, row.R.clock.now) });
      const teamA = row.st && row.st.get("team");
      const ok = row.made.status === 200 && row.rang === true && heldMark && again.status === 200 && !!teamA && teamA.epoch === 0
        && teamA.lead.pub === row.lead.pub && row.st.get("swept") === undefined && B.REASONS["swept-other-lead"] === SWEPT_SAID;
      const line = "980a a swept team re-created by its own lead key is accepted, and the mark is that key until the create takes it: made " + row.made.status
        + ", rang " + row.rang + ", mark " + JSON.stringify(mark) + ", again " + again.status
        + ", epoch " + (teamA && teamA.epoch) + ", swept after " + JSON.stringify(row.st && row.st.get("swept"));
      return { ok, line };
    }
    async function sceneB() {
      const row = await sweptOf();
      const other = keyPair(false);
      const hit = await countedCall(W, row.R, "POST", "/relay/v1/teams", { json: createBody(row.rt, other, row.R.clock.now) });
      const bad = await countedCall(W, row.R, "POST", "/relay/v1/teams", { json: createBody(row.rt, other, row.R.clock.now, { grant: null }) });
      const ok = refused(hit.r, "swept-other-lead") && hit.r.json.said === SWEPT_SAID && hit.gets === 3 && markOnly(row.st, row.lead.pub)
        && refused(bad.r, "bad-grant") && bad.gets === 0;
      const line = "980b a swept team re-created by another key with a valid grant is refused swept-other-lead, and a grant that does not hold is still bad-grant: "
        + hit.r.status + " " + (hit.r.json && hit.r.json.error) + " gets " + hit.gets + ", mark " + (markOnly(row.st, row.lead.pub) ? "kept" : "lost")
        + ", bad " + bad.r.status + " " + (bad.r.json && bad.r.json.error) + " gets " + bad.gets;
      return { ok, line };
    }
    async function sceneC() {
      const cR = relayEnv();
      cR.clock.now = T0S;
      const cRt = hex(16), cLead = keyPair(false);
      const cMade = await countedCall(W, cR, "POST", "/relay/v1/teams", { json: createBody(cRt, cLead, T0S) });
      const cSt = cR.stores.get(cRt), cTeam = cSt && cSt.get("team");
      const cBadRt = hex(16);
      const cBad = await countedCall(W, cR, "POST", "/relay/v1/teams", { json: createBody(cBadRt, keyPair(false), T0S, { grant: null }) });
      const ok = cR.stores.has(cRt) === true && cMade.r.status === 200 && cMade.gets === 2 && !!cTeam && cTeam.epoch === 0
        && cSt.get("swept") === undefined && Object.keys(cTeam).sort().join() === "epoch,lead,made,paid,rt,secret,until"
        && /^[0-9a-f]{16}$/.test(cTeam.made)
        && refused(cBad.r, "bad-grant") && cBad.gets === 0 && (cR.stores.get(cBadRt) ? cR.stores.get(cBadRt).dump().length : 0) === 0;
      const line = "980c an id never made is judged as today: a valid grant is taken and keeps no mark, and a create with no grant is bad-grant with no object woken: "
        + cMade.r.status + " gets " + cMade.gets + ", swept " + JSON.stringify(cSt && cSt.get("swept"))
        + ", row " + (cTeam ? Object.keys(cTeam).sort().join() : "none")
        + ", bad " + cBad.r.status + " " + (cBad.r.json && cBad.r.json.error) + " gets " + cBad.gets;
      return { ok, line };
    }
    async function sceneD() {
      const row = await sweptOf();
      const dDump = row.st ? row.st.dump() : [];
      const ok = row.made.status === 200 && row.rang === true && markOnly(row.st, row.lead.pub) && row.R.bucket.objects.size === 0
        && dDump.length === 2 && typeof row.st.get("swept") === "string" && row.st.get("sweptAt") === row.R.clock.now;
      const line = "980d after a sweep the mark is the lead's public key and nothing else: rang " + row.rang + ", dump "
        + JSON.stringify(dDump.map(([k, v]) => [k, v])) + ", bucket " + row.R.bucket.objects.size;
      return { ok, line };
    }
    async function sceneE(worker) {
      const use = worker || W;
      const eR = relayEnv();
      eR.clock.now = T0S;
      eR.env.REVOKED = revText([K.DELEGATE.pub]);
      const eRt = hex(16);
      const eCreated = await countedCall(use, eR, "POST", "/relay/v1/teams", { json: createBody(eRt, eLead, T0S, { grant: eGrant }) });
      const e2 = relayEnv();
      e2.clock.now = T0S;
      const eLead2 = keyPair(false), eRt2 = hex(16), eW = { R: e2, rt: eRt2, lead: eLead2 };
      const eMade = await call(e2, "POST", "/relay/v1/teams", { json: createBody(eRt2, eLead2, T0S, { grant: K.delegatedGrantFor(eLead2.pub, T0S) }) });
      const eCh = eMade.status === 200 ? await call(e2, "POST", "/relay/v1/t/" + eRt2 + "/hello", { json: {} }) : { status: 0, json: null };
      const eSess = eCh.json && eCh.json.challenge ? await helloAs(eW, eLead2, { nonce: eCh.json.challenge }) : { status: 0, json: null };
      const eTok = eSess.json && eSess.json.session;
      const eSince = eTok ? await since(eW, eTok) : { status: 0, json: null };
      const eCh2 = eMade.status === 200 ? await call(e2, "POST", "/relay/v1/t/" + eRt2 + "/hello", { json: {} }) : { status: 0, json: null };
      e2.env.REVOKED = revText([K.DELEGATE.pub]);
      const eHello = await call(e2, "POST", "/relay/v1/t/" + eRt2 + "/hello", { json: {} });
      const eSess2 = eCh2.json && eCh2.json.challenge ? await helloAs(eW, eLead2, { nonce: eCh2.json.challenge }) : { status: 0, json: null };
      const eSince2 = eTok ? await since(eW, eTok) : { status: 0, json: null };
      const eRenew = await countedCall(use, e2, "POST", "/relay/v1/t/" + eRt2 + "/grant", { json: { grant: K.delegatedGrantFor(eLead2.pub, T0S, { fields: { until: T0S + 10 * DAY } }) } });
      const eObj = eMade.status === 200 ? await objectGrant(e2, eRt2, K.delegatedGrantFor(eLead2.pub, T0S, { fields: { until: T0S + 12 * DAY } })) : { status: 0, json: null };
      const ok = refused(eCreated.r, "revoked") && eCreated.r.json.said === REVOKED_SAID && eCreated.gets === 0
        && (eR.stores.get(eRt) ? eR.stores.get(eRt).dump().length : 0) === 0
        && eMade.status === 200 && eSess.status === 200 && eSince.status === 200
        && refused(eHello, "revoked") && refused(eSess2, "revoked") && refused(eSince2, "revoked")
        && refused(eRenew.r, "revoked") && eRenew.gets === 0 && refused(eObj, "revoked")
        && B.REASONS.revoked === REVOKED_SAID;
      const line = "980e a grant from a revoked service key is refused at create, at renewal and at hello and session: "
        + JSON.stringify({ create: [eCreated.r.status, eCreated.r.json && eCreated.r.json.error, eCreated.gets], made: eMade.status,
          session: eSess.status, since: eSince.status, hello: [eHello.status, eHello.json && eHello.json.error],
          sessionAfter: [eSess2.status, eSess2.json && eSess2.json.error], sinceAfter: [eSince2.status, eSince2.json && eSince2.json.error],
          renew: [eRenew.r.status, eRenew.r.json && eRenew.r.json.error, eRenew.gets], object: [eObj.status, eObj.json && eObj.json.error] });
      return { ok, line };
    }
    async function sceneF() {
      const accepted = relayEnv();
      accepted.clock.now = T0S;
      const same = hex(16);
      const created = await countedCall(W, accepted, "POST", "/relay/v1/teams", { json: createBody(same, eLead, T0S, { grant: eGrant }) });
      const hello = created.r.status === 200 ? await call(accepted, "POST", "/relay/v1/t/" + same + "/hello", { json: {} }) : { status: 0, json: null };
      const renewal = await countedCall(W, accepted, "POST", "/relay/v1/t/" + same + "/grant", { json: { grant: K.delegatedGrantFor(eLead.pub, T0S, { fields: { until: T0S + 20 * DAY } }) } });
      const ok = accepted.env.REVOKED === undefined && created.r.status === 200 && created.gets === 2 && hello.status === 200 && !!hello.json && !!hello.json.challenge
        && renewal.r.status === 200 && renewal.gets === 1;
      const line = "980f the same delegated grant with no list set is accepted at create, hello and renewal: create " + created.r.status + " gets " + created.gets
        + ", hello " + hello.status + ", renew " + renewal.r.status + " " + (renewal.r.json && renewal.r.json.error) + " gets " + renewal.gets;
      return { ok, line };
    }
    async function sceneG() {
      const gDoc = revDoc([K.DELEGATE.pub]);
      gDoc.sig.value = (gDoc.sig.value[0] === "a" ? "b" : "a") + gDoc.sig.value.slice(1);
      const gR = relayEnv();
      gR.clock.now = T0S;
      gR.env.REVOKED = JSON.stringify(gDoc);
      const gLead = keyPair(false), gRt = hex(16);
      const gMade = await call(gR, "POST", "/relay/v1/teams", { json: createBody(gRt, gLead, T0S, { grant: K.delegatedGrantFor(gLead.pub, T0S) }) });
      const gHello = gMade.status === 200 ? await call(gR, "POST", "/relay/v1/t/" + gRt + "/hello", { json: {} }) : { status: 0, json: null };
      const gText = JSON.stringify(gMade.json) + JSON.stringify(gHello.json);
      const ok = gMade.status === 200 && gHello.status === 200 && !!gHello.json && !!gHello.json.challenge
        && gText.indexOf(gDoc.sig.value) < 0 && gText.indexOf("revoked") < 0 && gText.indexOf(REVOKED_SAID) < 0;
      const line = "980g a list with a bad signature is ignored, and the relay says nothing of it: create " + gMade.status + " " + (gMade.json && gMade.json.error)
        + ", hello " + gHello.status + " " + (gHello.json && gHello.json.error);
      return { ok, line };
    }
    async function sceneH() {
      const hR = relayEnv();
      hR.clock.now = T0S;
      hR.env.REVOKED = revText([K.ROOT.pub, K.DELEGATE.pub]);
      const hLead = keyPair(false), hRt = hex(16);
      const hMade = await countedCall(W, hR, "POST", "/relay/v1/teams", { json: createBody(hRt, hLead, T0S) });
      const hSt = hR.stores.get(hRt);
      const hHello = hMade.r.status === 200 ? await call(hR, "POST", "/relay/v1/t/" + hRt + "/hello", { json: {} }) : { status: 0, json: null };
      const hOther = hex(16), hLead2 = keyPair(false);
      const hDel = await countedCall(W, hR, "POST", "/relay/v1/teams", { json: createBody(hOther, hLead2, T0S, { grant: K.delegatedGrantFor(hLead2.pub, T0S) }) });
      const ok = hMade.r.status === 200 && hMade.gets === 2 && hSt && hSt.get("grantKey") === undefined && hHello.status === 200
        && refused(hDel.r, "revoked") && hDel.gets === 0;
      const line = "980h a root-signed grant is accepted while the list is set, and a delegated grant beside it is refused: create " + hMade.r.status
        + " gets " + hMade.gets + ", grantKey " + JSON.stringify(hSt && hSt.get("grantKey")) + ", hello " + hHello.status
        + ", delegated " + hDel.r.status + " " + (hDel.r.json && hDel.r.json.error) + " gets " + hDel.gets;
      return { ok, line };
    }
    /* A lower serial that still names every kept key, so only the serial line keeps it out. */
    async function sceneLower() {
      const R = relayEnv();
      R.clock.now = T0S;
      const held = await hold(R, [K.DELEGATE.pub], 2);
      R.env.REVOKED = revText([K.DELEGATE.pub, hex(32)], null, 1);
      const noted = await rootNoted(R);
      const row = keptRow(R);
      const again = await delegateCreate(R);
      const ok = held.status === 200 && noted.status === 200 && noted.json && noted.json.listIgnored === "older" && noted.json.keptSerial === 2
        && !!row && row.serial === 2 && row.keys.length === 1 && row.keys[0] === K.DELEGATE.pub && refused(again, "revoked");
      const line = "982a a root-signed list with a lower serial is ignored and the kept list stays: noted " + noted.status
        + " " + (noted.json && noted.json.listIgnored) + " serial " + (noted.json && noted.json.keptSerial)
        + ", kept " + (row && row.serial) + ", delegated " + again.status + " " + (again.json && again.json.error);
      return { ok, line };
    }
    /* A higher serial that leaves a kept key out. */
    async function sceneFewer() {
      const R = relayEnv();
      R.clock.now = T0S;
      const other = hex(32);
      const held = await hold(R, [K.DELEGATE.pub, other], 2);
      R.env.REVOKED = revText([other], null, 3);
      const noted = await rootNoted(R);
      const row = keptRow(R);
      const again = await delegateCreate(R);
      const ok = held.status === 200 && refused(again, "revoked") && noted.json && noted.json.listIgnored === "fewer" && noted.json.keptSerial === 2
        && !!row && row.serial === 2 && row.keys.length === 2;
      const line = "982b a root-signed list that drops a kept key is ignored and that key stays revoked: noted " + (noted.json && noted.json.listIgnored)
        + " serial " + (noted.json && noted.json.keptSerial) + ", kept " + (row && row.serial) + "/" + (row && row.keys && row.keys.length)
        + ", delegated " + again.status + " " + (again.json && again.json.error);
      return { ok, line };
    }
    /* An empty list is a smaller set: it names none of the kept keys. */
    async function sceneEmpty() {
      const R = relayEnv();
      R.clock.now = T0S;
      const held = await hold(R, [K.DELEGATE.pub], 2);
      R.env.REVOKED = revText([], null, 4);
      const noted = await rootNoted(R);
      const row = keptRow(R);
      const again = await delegateCreate(R);
      const ok = held.status === 200 && refused(again, "revoked") && noted.json && noted.json.listIgnored === "fewer" && noted.json.keptSerial === 2
        && !!row && row.serial === 2 && row.keys.length === 1 && row.keys[0] === K.DELEGATE.pub;
      const line = "982c a root-signed empty list is ignored and the kept key stays revoked: noted " + (noted.json && noted.json.listIgnored)
        + " serial " + (noted.json && noted.json.keptSerial) + ", kept " + (row && row.serial) + "/" + (row && row.keys && row.keys.length)
        + ", delegated " + again.status + " " + (again.json && again.json.error);
      return { ok, line };
    }
    /* A list that fails to verify after a good one. The signature is not printed. */
    async function sceneBad() {
      const R = relayEnv();
      R.clock.now = T0S;
      const held = await hold(R, [K.DELEGATE.pub], 2);
      const bad = revDoc([hex(32)], null, 5);
      bad.sig.value = (bad.sig.value[0] === "a" ? "b" : "a") + bad.sig.value.slice(1);
      R.env.REVOKED = JSON.stringify(bad);
      const noted = await rootNoted(R);
      const row = keptRow(R);
      const again = await delegateCreate(R);
      const text = JSON.stringify(noted.json);
      const ok = held.status === 200 && noted.json && noted.json.listIgnored === "unsigned" && noted.json.keptSerial === 2
        && !!row && row.serial === 2 && text.indexOf(bad.sig.value) < 0 && refused(again, "revoked");
      const line = "982d a list that does not verify after a good one is ignored and the kept list stays: noted " + (noted.json && noted.json.listIgnored)
        + " serial " + (noted.json && noted.json.keptSerial) + ", kept " + (row && row.serial)
        + ", delegated " + again.status + " " + (again.json && again.json.error);
      return { ok, line };
    }
    /* The sweep's clear and its mark. A throw on the mark's put, between the two calls. */
    async function sceneGap() {
      const R = relayEnv();
      R.clock.now = T0S;
      const rt = hex(16), lead = keyPair(false), until = T0S + DAY;
      const made = await call(R, "POST", "/relay/v1/teams", { json: createBody(rt, lead, T0S, { grantOpts: { fields: { paid: false, until } } }) });
      const st = R.stores.get(rt);
      const realPut = st.put, realClear = st.clear;
      let armed = false, threw = false;
      st.clear = function () { armed = true; return realClear.call(st); };
      st.put = function (k, v) { if (armed && k === "swept") throw new Error("between"); return realPut.call(st, k, v); };
      R.clock.now = until + 30 * DAY;
      try { await R.ring(rt); } catch (e) { threw = !!(e && String(e.message).indexOf("between") >= 0); }
      const held = st.get("team");
      const keptTeam = !!(held && held.lead.pub === lead.pub);
      st.put = realPut;
      st.clear = realClear;
      const other = keyPair(false);
      const again = await call(R, "POST", "/relay/v1/teams", { json: createBody(rt, other, R.clock.now) });
      const ok = made.status === 200 && threw && keptTeam && again.status !== 200;
      const line = "982e a throw between the sweep's clear and its mark leaves the team, so another key's create is not taken: threw " + threw
        + ", kept " + keptTeam + ", again " + again.status + " " + (again.json && again.json.error);
      return { ok, line };
    }
    async function sceneDevices() {
      const R = relayEnv();
      R.clock.now = T0S;
      const rt = hex(16), lead = keyPair(false);
      const made = await call(R, "POST", "/relay/v1/teams", { json: createBody(rt, lead, T0S, { grant: K.delegatedGrantFor(lead.pub, T0S) }) });
      R.env.REVOKED = revText([K.DELEGATE.pub]);
      const w = { R, rt, lead, rev: 0 };
      const desk = keyPair(true);
      const posted = await devices(w, [{ id: desk.keyId, pub: desk.pub, desk: "k-" + hex(8) }]);
      const st = R.stores.get(rt);
      const rows = st ? st.list("dev:") : [];
      const ok = made.status === 200 && refused(posted, "revoked") && rows.length === 0;
      const line = "982f a devices call under a revoked service key is refused and enrols nothing: " + posted.status + " " + (posted.json && posted.json.error)
        + ", rows " + rows.length;
      return { ok, line };
    }
    async function sceneInvites() {
      const R = relayEnv();
      R.clock.now = T0S;
      const rt = hex(16), lead = keyPair(false);
      const made = await call(R, "POST", "/relay/v1/teams", { json: createBody(rt, lead, T0S, { grant: K.delegatedGrantFor(lead.pub, T0S) }) });
      R.env.REVOKED = revText([K.DELEGATE.pub]);
      const w = { R, rt, lead, rev: 0 };
      const id = hex(16);
      const posted = await invites(w, [{ id, hash: sha(hex(32)) }], []);
      const st = R.stores.get(rt);
      const row = st ? st.get("inv:" + id) : undefined;
      const ok = made.status === 200 && refused(posted, "revoked") && row === undefined;
      const line = "982g an invites call under a revoked service key is refused and keeps no invitation: " + posted.status + " " + (posted.json && posted.json.error)
        + ", kept " + (row !== undefined);
      return { ok, line };
    }
    async function broken(base, plant, id, say) {
      let line = "";
      const p = await plant(async scene => {
        const r = await scene();
        line = r.line;
        return r.ok === false;
      });
      check(base && p.turned && p.back, id + " " + say + ", and the product file is never written: " + line + "; " + p.detail);
    }

    const a = await sceneA();
    check(a.ok, a.line);
    const b = await sceneB();
    check(b.ok, b.line);
    const c = await sceneC();
    check(c.ok, c.line);
    const d = await sceneD();
    check(d.ok, d.line);
    const e = await sceneE();
    check(e.ok, e.line);
    const f = await sceneF();
    check(f.ok, f.line);
    const g = await sceneG();
    check(g.ok, g.line);
    const h = await sceneH();
    check(h.ok, h.line);
    const lower = await sceneLower();
    check(lower.ok, lower.line);
    const fewer = await sceneFewer();
    check(fewer.ok, fewer.line);
    const empty = await sceneEmpty();
    check(empty.ok, empty.line);
    const bad = await sceneBad();
    check(bad.ok, bad.line);
    const gap = await sceneGap();
    check(gap.ok, gap.line);
    const devs = await sceneDevices();
    check(devs.ok, devs.line);
    const inv = await sceneInvites();
    check(inv.ok, inv.line);

    /* A socket message wakes the object with no request, so it has no carried header. The stub's acceptRevocations answers a
       promise. The parent's read is what still refuses the key. The suite's list is signed by the test root, and that read names
       the vendor's, so this leg lends the export the test root for the call, the same seam a create uses. */
    async function sceneWake(T) {
      const X = require(path.join(ROOT, "relay", "test", "do-ctx.cjs"));
      const teamMod = T || require(PRODUCT.team);
      const CORE_SRC = path.join(ROOT, "relay", "core.cjs");
      const realKeys = C.revokedKeysOf;
      C.revokedKeysOf = text => realKeys(text, K.ROOTS);
      const say = "982o a hibernated socket's message on a team whose grant's service key is revoked is refused, and the stub answers a promise: ";
      try {
        return await X.withWorkersGlobals(async () => {
          const env = { BLOBS: S.memoryBucket(), NOW: () => Date.now() }, teams = new Map();
          const revokedStore = S.memoryStore();
          function raise(ctx) {
            const cores = [...new Set([C, require(CORE_SRC)])], reals = cores.map(c => c.createCore);
            cores.forEach((c, i) => { c.createCore = deps => reals[i](Object.assign({}, deps, { roots: K.ROOTS })); });
            try { return new teamMod.RelayTeam(ctx, env); }
            finally { cores.forEach((c, i) => { c.createCore = reals[i]; }); }
          }
          function hold(name) {
            if (!teams.has(name)) teams.set(name, { ctx: X.doCtx(), team: null });
            return teams.get(name);
          }
          const scoped = {
            idFromName(name) { return { name: String(name) }; },
            get(id) {
              return {
                fetch(request) {
                  const held = hold(id.name);
                  if (!held.team) held.team = raise(held.ctx);
                  return Promise.resolve(held.team.fetch(request));
                },
                alarm() { const held = hold(id.name); return Promise.resolve(held.team ? held.team.alarm() : undefined); },
                webSocketMessage(ws, message) { const held = hold(id.name); return Promise.resolve(held.team ? held.team.webSocketMessage(ws, message) : undefined); },
                webSocketClose(ws) { const held = hold(id.name); return Promise.resolve(held.team ? held.team.webSocketClose(ws) : undefined); },
                acceptRevocations(text) { return Promise.resolve().then(() => C.acceptRevocations(text, K.ROOTS, revokedStore)); },
              };
            },
            acceptRevocations(text) { return C.acceptRevocations(text, K.ROOTS, revokedStore); },
          };
          env.TEAMS = { jurisdiction(j) { return j === "eu" ? scoped : null; } };
          const R = { env, clock: { now: Date.now() } };
          const rt = hex(16), lead = keyPair(false), now = R.clock.now;
          const made = await call(R, "POST", "/relay/v1/teams", { json: createBody(rt, lead, now, { grant: K.delegatedGrantFor(lead.pub, now) }) });
          const w = { R, rt, lead };
          const ses = made.status === 200 ? await helloAs(w, lead) : { status: 0, json: null };
          const token = ses.json && ses.json.session;
          const held = teams.get(rt);
          const opened = token && held ? await held.team.fetch(new Request("https://relay.test/relay/v1/t/" + rt + "/socket",
            { headers: { authorization: "Bearer " + token, upgrade: "websocket" } })) : null;
          const server = held && held.ctx.accepted[0];
          env.REVOKED = revText([K.DELEGATE.pub]);
          const probe = scoped.get({ name: "list" }).acceptRevocations(undefined);
          const asyncStub = !!probe && typeof probe.then === "function" && !Array.isArray(probe.keys);
          const woken = held ? raise(held.ctx) : null;
          if (server && woken) woken.webSocketMessage(server, JSON.stringify({ type: "ping" }));
          const closed = server && server.closed;
          const ok = made.status === 200 && !!token && opened && opened.status === 101 && asyncStub && !!closed
            && closed.code === 4400 && closed.reason === REVOKED_SAID && server.sent.length === 0;
          const line = say + "made " + made.status + ", session " + (token ? "yes" : ses.status) + ", open " + (opened && opened.status)
            + ", stub " + (asyncStub ? "promise" : "sync") + ", closed " + (closed ? closed.code + " " + closed.reason : "open")
            + ", sent " + (server ? server.sent.length : "none");
          return { ok, line };
        });
      } catch (e) {
        return { ok: false, line: say + (e && e.stack ? e.stack : e) };
      } finally { C.revokedKeysOf = realKeys; }
    }
    async function sceneWakeKept(T) {
      const X = require(path.join(ROOT, "relay", "test", "do-ctx.cjs"));
      const teamMod = T || require(PRODUCT.team);
      const CORE_SRC = path.join(ROOT, "relay", "core.cjs");
      const realKeys = C.revokedKeysOf;
      C.revokedKeysOf = text => realKeys(text, K.ROOTS);
      const say = "982q a hibernated socket's message is judged by the kept revocation list the object last heard, not the shorter text in env.REVOKED: ";
      try {
        return await X.withWorkersGlobals(async () => {
          const env = { BLOBS: S.memoryBucket(), NOW: () => Date.now() }, teams = new Map();
          const revokedStore = S.memoryStore();
          function raise(ctx) {
            const cores = [...new Set([C, require(CORE_SRC)])], reals = cores.map(c => c.createCore);
            cores.forEach((c, i) => { c.createCore = deps => reals[i](Object.assign({}, deps, { roots: K.ROOTS })); });
            try { return new teamMod.RelayTeam(ctx, env); }
            finally { cores.forEach((c, i) => { c.createCore = reals[i]; }); }
          }
          function hold(name) {
            if (!teams.has(name)) teams.set(name, { ctx: X.doCtx(), team: null });
            return teams.get(name);
          }
          const scoped = {
            idFromName(name) { return { name: String(name) }; },
            get(id) {
              return {
                fetch(request) {
                  const held = hold(id.name);
                  if (!held.team) held.team = raise(held.ctx);
                  return Promise.resolve(held.team.fetch(request));
                },
                alarm() { const held = hold(id.name); return Promise.resolve(held.team ? held.team.alarm() : undefined); },
                webSocketMessage(ws, message) { const held = hold(id.name); return Promise.resolve(held.team ? held.team.webSocketMessage(ws, message) : undefined); },
                webSocketClose(ws) { const held = hold(id.name); return Promise.resolve(held.team ? held.team.webSocketClose(ws) : undefined); },
                acceptRevocations(text) { return Promise.resolve().then(() => C.acceptRevocations(text, K.ROOTS, revokedStore)); },
              };
            },
            acceptRevocations(text) { return C.acceptRevocations(text, K.ROOTS, revokedStore); },
          };
          env.TEAMS = { jurisdiction(j) { return j === "eu" ? scoped : null; } };
          const R = { env, clock: { now: Date.now() } };
          const rt = hex(16), lead = keyPair(false), now = R.clock.now;
          const made = await call(R, "POST", "/relay/v1/teams", { json: createBody(rt, lead, now, { grant: K.delegatedGrantFor(lead.pub, now) }) });
          const w = { R, rt, lead };
          const ses = made.status === 200 ? await helloAs(w, lead) : { status: 0, json: null };
          const token = ses.json && ses.json.session;
          const held = teams.get(rt);
          const opened = token && held ? await held.team.fetch(new Request("https://relay.test/relay/v1/t/" + rt + "/socket",
            { headers: { authorization: "Bearer " + token, upgrade: "websocket" } })) : null;
          const server = held && held.ctx.accepted[0];
          /* The service key revoked, a request through the Worker carries the kept list to this object; then a later text drops the key,
             which the kept list refuses (fewer), so env.REVOKED alone no longer names it. The object hibernates and the socket pings. */
          env.REVOKED = revText([K.DELEGATE.pub], undefined, 1);
          const cut = token ? await call(R, "GET", "/relay/v1/t/" + rt + "/since/0", { token }) : { status: 0, json: null };
          env.REVOKED = revText([], undefined, 2);
          const woken = held ? raise(held.ctx) : null;
          if (server && woken) woken.webSocketMessage(server, JSON.stringify({ type: "ping" }));
          const closed = server && server.closed;
          const ok = made.status === 200 && !!token && opened && opened.status === 101 && cut.status === 403 && !!closed
            && closed.code === 4400 && closed.reason === REVOKED_SAID && server.sent.length === 0;
          const line = say + "made " + made.status + ", session " + (token ? "yes" : ses.status) + ", open " + (opened && opened.status)
            + ", read after the revocation " + (cut.json && cut.json.error || cut.status) + ", closed " + (closed ? closed.code + " " + closed.reason : "open")
            + ", sent " + (server ? server.sent.length : "none");
          return { ok, line };
        });
      } catch (e) {
        return { ok: false, line: say + (e && e.stack ? e.stack : e) };
      } finally { C.revokedKeysOf = realKeys; }
    }
    const wake = await sceneWake();
    check(wake.ok, wake.line);
    const wakeKept = await sceneWakeKept();
    check(wakeKept.ok, wakeKept.line);

    await broken(a.ok, run => swapCore("swept !== lead.pub", "true", () => run(sceneA)),
      "980i", "swapping the swept lead's key for true refuses that lead too, which turns 980a red");
    await broken(b.ok, run => liftCore("plant:swept-other", () => run(sceneB)),
      "980j", "lifting plant:swept-other lets another key take the swept id, which turns 980b red");
    await broken(c.ok, run => swapCore("marked &&", "!team &&", () => run(sceneC)),
      "980k", "refusing every id that has no team as swept-other-lead turns 980c red");
    await broken(d.ok, run => liftCore("plant:swept-mark", () => run(sceneD)),
      "980l", "lifting plant:swept-mark leaves a sweep with no mark, which turns 980d red");
    await broken(e.ok, run => liftCore("plant:revoked-grant", () => run(sceneE)),
      "980m", "lifting plant:revoked-grant accepts a revoked service key's grant, which turns 980e red");
    await broken(e.ok, run => liftCore("plant:revoked-hold", () => run(sceneE)),
      "980n", "lifting plant:revoked-hold lets hello and session stand on a revoked key, which turns 980e red");
    await broken(e.ok, run => editWorker(lineLifted("plant:worker-revoked"), async mod => run(() => sceneE(mod.routeWith(K.ROOTS, env => env.NOW())))),
      "980o", "lifting plant:worker-revoked answers a revoked renewal as bad-grant, which turns 980e red");
    await broken(e.ok, run => liftCore("plant:create-revoked", () => run(sceneE)),
      "980p", "lifting plant:create-revoked answers a revoked create as bad-grant, which turns 980e red");
    await broken(e.ok, run => liftCore("plant:renew-revoked", () => run(sceneE)),
      "980q", "lifting plant:renew-revoked answers the object's revoked renewal as bad-grant, which turns 980e red");
    await broken(f.ok, run => liftCore("plant:revoked-unset", () => run(sceneF)),
      "980r", "lifting plant:revoked-unset throws where no list is set, which turns 980f red");
    await broken(g.ok, run => liftCore("plant:revoked-list", () => run(sceneG)),
      "980s", "lifting plant:revoked-list honours a list whose signature does not hold, which turns 980g red");
    await broken(h.ok, run => liftCore("plant:revoked-root", () => run(sceneH)),
      "980t", "lifting plant:revoked-root refuses a grant the root itself signed, which turns 980h red");
    await broken(lower.ok, run => liftCore("plant:revoked-serial", () => run(sceneLower)),
      "982h", "lifting plant:revoked-serial accepts a lower serial that still names every kept key, which turns 982a red");
    await broken(fewer.ok, run => liftCore("plant:revoked-fewer", () => run(sceneFewer)),
      "982i", "lifting plant:revoked-fewer accepts a list that drops a kept key, which turns 982b red");
    await broken(empty.ok, run => liftCore("plant:revoked-fewer", () => run(sceneEmpty)),
      "982j", "lifting plant:revoked-fewer accepts an empty list, which turns 982c red");
    await broken(bad.ok, run => liftCore("plant:revoked-list", () => run(sceneBad)),
      "982k", "lifting plant:revoked-list honours a list that does not verify, which turns 982d red");
    await broken(gap.ok, run => swapCore("store.atomic(() => { store.clear(); finish(); }); /* plant:swept-atomic */", "store.clear(); finish(); /* plant:swept-atomic */", () => run(sceneGap)),
      "982l", "taking the sweep's clear and its mark out of the one atomic step lets another key take the id, which turns 982e red");
    await broken(devs.ok, run => liftCore("plant:revoked-devices", () => run(sceneDevices)),
      "982m", "lifting plant:revoked-devices accepts a devices call under a revoked key, which turns 982f red");
    await broken(inv.ok, run => liftCore("plant:revoked-invites", () => run(sceneInvites)),
      "982n", "lifting plant:revoked-invites accepts an invites call under a revoked key, which turns 982g red");
    await broken(wake.ok, run => swapTeam(
      "return core.revokedKeysOf(env && env.REVOKED, [core.ROOT_PUB]); /* plant:revoked-wake */",
      "return undefined; /* plant:revoked-wake */",
      T => run(() => sceneWake(T))),
      "982p", "lifting plant:revoked-wake leaves a hibernated socket open on a revoked key, which turns 982o red");
    if (PLANTS_OFF) skip("982r forgetting the kept list a request carried, which turns 982q red");
    else await broken(wakeKept.ok, run => swapTeam(
      "kept = keptStored(); /* plant:kept-stored */",
      "kept = null; /* plant:kept-stored */",
      T => run(() => sceneWakeKept(T))),
      "982r", "forgetting the kept list a request carried leaves a hibernated socket open on a key only that list names, which turns 982q red");
  }

  /* ---- 983: the list object is asked through fetch, the only call a plain-class stub allows ---- */
  {
    const T0S = 1700000000000;
    const TEAM = require(path.join(ROOT, "relay", "team.cjs"));
    function revDoc(keys, signer, serial) {
      const who = signer || K.ROOT;
      const doc = { kind: "etiuda-revocations", format: 1, serial: serial === undefined ? 1 : serial, keys: keys.slice().sort(),
        sig: { alg: "ed25519", keyId: who.id, value: "" } };
      doc.sig.value = crypto.sign(null, Buffer.from("etiuda-revocations\n" + doc.serial + "\n" + doc.keys.join(","), "utf8"), who.privateKey).toString("hex");
      return doc;
    }
    const revText = (keys, signer, serial) => JSON.stringify(revDoc(keys, signer, serial));
    /* The runtime namespace has no acceptRevocations. This drops the stand-in's, so the Worker takes the fetch path. */
    function dropListMethod(R) {
      const inner = R.env.TEAMS;
      R.env.TEAMS = { jurisdiction(j) {
        const s = inner.jurisdiction(j);
        if (!s) return s;
        return { idFromName: name => s.idFromName(name), get: id => s.get(id) };
      } };
      return R;
    }
    function isMissing(status, json) {
      return status === 404 && !!json && json.error === "missing" && json.said === B.REASONS.missing
        && Object.keys(json).sort().join() === "error,said";
    }
    async function readRaw(res) {
      const text = Buffer.from(await res.arrayBuffer()).toString("utf8");
      let json = null;
      try { json = JSON.parse(text); } catch { json = null; }
      return { status: res.status, json };
    }
    async function sceneUnset(worker) {
      const R = dropListMethod(relayEnv());
      R.clock.now = T0S;
      const r = await call(R, "POST", "/relay/v1/teams", { json: {}, worker });
      const row = R.revoked.get("revoked");
      const ok = refused(r, "bad-signature") && R.revokedFetches.n === 1 && row === undefined && R.stores.has("revoked") === false;
      const line = "983a a request with no list set is refused bad-signature through fetch: " + r.status + " "
        + (r.json && r.json.error) + ", fetches " + R.revokedFetches.n + ", kept " + (row ? "row" : "none");
      return { ok, line };
    }
    async function sceneList(worker) {
      const R = dropListMethod(relayEnv());
      R.clock.now = T0S;
      R.env.REVOKED = revText([K.DELEGATE.pub], null, 2);
      const firstLead = keyPair(false), firstRt = hex(16);
      const first = await call(R, "POST", "/relay/v1/teams", { json: createBody(firstRt, firstLead, T0S), worker });
      R.env.REVOKED = revText([K.DELEGATE.pub, hex(32)], null, 1);
      const secondLead = keyPair(false), secondRt = hex(16);
      const second = await call(R, "POST", "/relay/v1/teams", { json: createBody(secondRt, secondLead, T0S), worker });
      const row = R.revoked.get("revoked");
      const badLead = keyPair(false), badRt = hex(16);
      const bad = await call(R, "POST", "/relay/v1/teams", {
        json: createBody(badRt, badLead, T0S, { grant: K.delegatedGrantFor(badLead.pub, T0S) }), worker });
      const badStore = R.stores.get(badRt);
      const ok = first.status === 200 && first.json && first.json.rt === firstRt && first.json.listIgnored === undefined
        && second.status === 200 && second.json && second.json.listIgnored === "older" && second.json.keptSerial === 2
        && !!row && row.serial === 2 && row.keys.length === 1 && row.keys[0] === K.DELEGATE.pub
        && refused(bad, "revoked") && (badStore ? badStore.dump().length : 0) === 0
        && R.revokedFetches.n === 2 && R.stores.has("revoked") === false; /* one ask per REVOKED text: the third create reuses the second's */
      const line = "983b a revoked key's grant is refused through fetch, and an older list is kept: first " + first.status
        + " " + (first.json && first.json.listIgnored) + ", second " + (second.json && second.json.listIgnored)
        + " serial " + (second.json && second.json.keptSerial) + ", kept " + (row && row.serial)
        + ", delegated " + bad.status + " " + (bad.json && bad.json.error) + ", fetches " + R.revokedFetches.n;
      return { ok, line };
    }
    async function askObject(T, marked, body) {
      try {
        const X = require(path.join(ROOT, "relay", "test", "do-ctx.cjs"));
        const obj = new T.RelayTeam(X.doCtx(), { BLOBS: S.memoryBucket() });
        const headers = {};
        if (marked) headers[T.REVOKED_MARK] = "1";
        const init = { method: "POST", headers };
        if (body !== undefined) { init.body = body; init.duplex = "half"; }
        return readRaw(await obj.fetch(new Request("https://relay.test" + T.REVOKED_PATH, init)));
      } catch (e) {
        return { status: 0, json: { error: e && e.message ? e.message : "throw" } };
      }
    }
    async function sceneDoor(worker) {
      const R = relayEnv();
      R.clock.now = T0S;
      const list = revText([K.DELEGATE.pub]);
      const use = worker || W;
      const askedBefore = R.asked.length;
      const client = await readRaw(await use.fetch(new Request("https://relay.test" + TEAM.REVOKED_PATH, {
        method: "POST", headers: { [TEAM.REVOKED_MARK]: "1" }, body: list, duplex: "half" }), R.env));
      const askedClient = R.asked.length - askedBefore;
      const row = R.revoked.get("revoked");
      const lead = keyPair(false), rt = hex(16);
      const made = await call(R, "POST", "/relay/v1/teams", {
        json: createBody(rt, lead, T0S, { grant: K.delegatedGrantFor(lead.pub, T0S) }), worker });
      const staged = relayEnv();
      staged.clock.now = T0S;
      staged.env.API_PREFIX = "/relay-staging/v1/";
      const stagedRes = await readRaw(await use.fetch(new Request("https://relay.test" + TEAM.REVOKED_PATH, {
        method: "POST", headers: { [TEAM.REVOKED_MARK]: "1" }, body: list, duplex: "half" }), staged.env));
      const D = relayEnv();
      const scoped = D.env.TEAMS.jurisdiction("eu");
      const stub = scoped.get(scoped.idFromName("revoked"));
      const plain = await readRaw(await stub.fetch(new Request("https://relay.test" + TEAM.REVOKED_PATH, {
        method: "POST", body: list, duplex: "half" })));
      const rowPlain = D.revoked.get("revoked");
      const marked = await readRaw(await stub.fetch(new Request("https://relay.test" + TEAM.REVOKED_PATH, {
        method: "POST", headers: { [TEAM.REVOKED_MARK]: "1" }, body: list, duplex: "half" })));
      const rowMarked = D.revoked.get("revoked");
      const objPlain = await askObject(TEAM, false, list);
      const objMark = await askObject(TEAM, true);
      const objOk = isMissing(objPlain.status, objPlain.json) && objMark.status === 200 && objMark.json
        && Array.isArray(objMark.json.keys) && objMark.json.keys.length === 0 && objMark.json.serial === null && objMark.json.ignored === null;
      const ok = isMissing(client.status, client.json) && askedClient === 0 && row === undefined && R.revokedFetches.n === 0
        && made.status === 200 && isMissing(stagedRes.status, stagedRes.json) && staged.asked.length === 0
        && isMissing(plain.status, plain.json) && rowPlain === undefined
        && marked.status === 200 && marked.json && marked.json.keys && marked.json.keys[0] === K.DELEGATE.pub && marked.json.serial === 1
        && !!rowMarked && rowMarked.serial === 1 && D.revokedFetches.n === 1 && D.stores.has("revoked") === false
        && objOk;
      const line = "983d a client request to the list path is missing, and the object answers only with the mark: client "
        + client.status + " " + (client.json && client.json.error) + " asked " + askedClient
        + ", delegated " + made.status + " " + (made.json && made.json.error)
        + ", staged " + stagedRes.status + " asked " + staged.asked.length
        + ", direct " + plain.status + "/" + marked.status + " fetches " + D.revokedFetches.n
        + ", object " + objPlain.status + "/" + objMark.status + " " + (objMark.json && (objMark.json.error || (objMark.json.keys && objMark.json.keys.length)));
      return { ok, line, objPlain, objMark };
    }

    const unset = await sceneUnset();
    check(unset.ok, unset.line);
    const listed = await sceneList();
    check(listed.ok, listed.line);
    const shapedR = relayEnv();
    const shapedScope = shapedR.env.TEAMS.jurisdiction("eu");
    const shapedStub = shapedScope.get(shapedScope.idFromName("probe"));
    const shapedNames = Object.getOwnPropertyNames(shapedStub);
    let shapedThrew = false;
    try { await shapedStub.acceptRevocations("x"); } catch (e) { shapedThrew = e instanceof TypeError; }
    const onlyFetch = shapedNames.length === 1 && shapedNames[0] === "fetch" && typeof shapedStub.fetch === "function";
    let rpcLine = "";
    const rpc = await editWorker(swapped(
      "const res = await stub.fetch(internalRevokedRequest(text)); /* plant:revoked-fetch */",
      "const res = await stub.acceptRevocations(text); /* plant:revoked-fetch */"), async mod => {
      const r = await sceneUnset(mod.routeWith(K.ROOTS, env => env.NOW()));
      rpcLine = r.line;
      return r.ok === false;
    });
    check(unset.ok && onlyFetch && shapedThrew && rpc.turned && rpc.back,
      "983c the stand-in's stub exposes fetch alone, and a planted acceptRevocations call faults the unset request: names "
      + shapedNames.join(",") + " threw " + shapedThrew + ", " + rpcLine + "; " + rpc.detail + (rpc.back ? "" : " sha CHANGED"));
    const door = await sceneDoor();
    check(door.ok, door.line);

    let liftUnsetLine = "";
    const liftUnset = await editWorker(lineLifted("plant:revoked-fetch"), async mod => {
      const r = await sceneUnset(mod.routeWith(K.ROOTS, env => env.NOW()));
      liftUnsetLine = r.line;
      return r.ok === false;
    });
    check(unset.ok && liftUnset.turned && liftUnset.back,
      "983e lifting plant:revoked-fetch faults the unset request, and the product file is never written: " + liftUnsetLine + "; " + liftUnset.detail);
    let liftListLine = "";
    const liftList = await editWorker(lineLifted("plant:revoked-fetch"), async mod => {
      const r = await sceneList(mod.routeWith(K.ROOTS, env => env.NOW()));
      liftListLine = r.line;
      return r.ok === false;
    });
    check(listed.ok && liftList.turned && liftList.back,
      "983f lifting plant:revoked-fetch lets the fetch path miss, which turns 983b red, and the product file is never written: " + liftListLine + "; " + liftList.detail);
    let doorLine = "";
    const doorPlant = await editWorker(swapped(
      "if (url.pathname === team.REVOKED_PATH) return team.missing(); /* plant:revoked-door */",
      "if (url.pathname === team.REVOKED_PATH) return new Response(\"{}\", { status: 200, headers: { \"content-type\": \"application/json\" } }); /* plant:revoked-door */"),
    async mod => {
      const r = await sceneDoor(mod.routeWith(K.ROOTS, env => env.NOW()));
      doorLine = r.line;
      return r.ok === false;
    });
    check(door.ok && doorPlant.turned && doorPlant.back,
      "983g swapping the list path's refusal for a 200 answers the client, which turns 983d red, and the product file is never written: " + doorLine + "; " + doorPlant.detail);
    let objectLine = "";
    const objectPlant = await swapTeam(
      "if (revokedPathname(request) && !revokedMarked(request)) return missing(); /* plant:revoked-object */",
      "if (false) return missing(); /* plant:revoked-object */",
      async T => {
        const opened = await askObject(T, false, revText([K.DELEGATE.pub]));
        objectLine = "object " + opened.status + " " + (opened.json && (opened.json.error || "answered"));
        return !isMissing(opened.status, opened.json);
      });
    check(door.ok && objectPlant.turned && objectPlant.back,
      "983h dropping the object's mark check answers an unmarked fetch, which turns 983d red, and the product file is never written: " + objectLine + "; " + objectPlant.detail);

    async function sceneRevokedPathsOnly(worker) {
      const R = dropListMethod(relayEnv());
      R.clock.now = T0S;
      const rt = hex(16), lead = keyPair(false);
      const created = await call(R, "POST", "/relay/v1/teams", { json: createBody(rt, lead, T0S), worker });
      const fetchesAfterCreate = R.revokedFetches.n;
      const hello = await call(R, "POST", "/relay/v1/t/" + rt + "/hello", { json: {}, worker });
      const fetchesAfterHello = R.revokedFetches.n;
      const ok = created.status === 200 && hello.status === 200 && fetchesAfterCreate === 1 && fetchesAfterHello === 1;
      const line = "983i route asks the list object once per REVOKED text, not before every request: create "
        + created.status + " fetches " + fetchesAfterCreate + ", hello " + hello.status + " fetches " + fetchesAfterHello;
      return { ok, line, fetchesDiff: fetchesAfterHello - fetchesAfterCreate };
    }
    const pathsOnly = await sceneRevokedPathsOnly();
    check(pathsOnly.ok, pathsOnly.line);

    let pathsLiftLine = "";
    const pathsLift = await editWorker(swapped(
      "if (held && held.text === text) return held.decided; /* plant:revoked-held */",
      "/* plant:revoked-held */"), async mod => {
      const r = await sceneRevokedPathsOnly(mod.routeWith(K.ROOTS, env => env.NOW()));
      pathsLiftLine = r.line;
      return r.ok === false;
    });
    check(pathsOnly.ok && pathsLift.turned && pathsLift.back,
      "983j lifting plant:revoked-held asks the list object before every request, which turns 983i red, and the product file is never written: "
      + pathsLiftLine + "; " + pathsLift.detail);

    /* The test architect's E1 on relay-small-engine: a list text that names fewer keys is ignored and the kept key stays revoked,
       and a team object woken cold reads the text alone, so every route a grant stands on must carry the kept list. */
    async function sceneKeptEveryRoute(worker) {
      const R = dropListMethod(relayEnv({ wakeReadsText: true }));
      R.clock.now = T0S;
      const rt = hex(16), lead = keyPair(false);
      const made = await call(R, "POST", "/relay/v1/teams", { json: createBody(rt, lead, T0S, { grant: K.delegatedGrantFor(lead.pub, T0S) }), worker });
      R.env.REVOKED = revText([K.DELEGATE.pub], null, 2);
      const held = await call(R, "POST", "/relay/v1/teams", { json: createBody(hex(16), keyPair(false), R.clock.now), worker });
      R.env.REVOKED = revText([], null, 4);
      R.restart();
      const hello = await call(R, "POST", "/relay/v1/t/" + rt + "/hello", { json: {}, worker });
      const ok = made.status === 200 && held.status === 200 && refused(hello, "revoked");
      const line = "983m a hello on a team whose grant's service key only the kept list names, to an object woken cold after a list"
        + " that names fewer keys, is refused as revoked: made " + made.status + ", held " + held.status + ", hello " + hello.status
        + " " + (hello.json && hello.json.error);
      return { ok, line };
    }
    const keptEvery = await sceneKeptEveryRoute();
    check(keptEvery.ok, keptEvery.line);
    let keptLiftLine = "";
    const keptLift = await editWorker(swapped(
      "    headers.set(\"etiuda-kept\", JSON.stringify(Array.isArray(keys) ? keys : [])); /* plant:kept-every-route */",
      "    /* plant:kept-every-route */"), async mod => {
      const r = await sceneKeptEveryRoute(mod.routeWith(K.ROOTS, env => env.NOW()));
      keptLiftLine = r.line;
      return r.ok === false;
    });
    check(keptEvery.ok && keptLift.turned && keptLift.back,
      "983n lifting plant:kept-every-route sends no kept list, so the object woken cold reads the text alone, which turns 983m red, and the product file is never written: "
      + keptLiftLine + "; " + keptLift.detail);

    function checkRenewMade(coreMod) {
      const store = S.memoryStore();
      const rt = hex(16), lead = keyPair(false);
      store.put("team", { rt, lead: { keyId: lead.keyId, pub: lead.pub }, epoch: 0, until: T0S + 1000, paid: T0S + 1000 });
      const core = (coreMod || C).createCore({ store, clock: () => T0S, roots: K.ROOTS });
      const res = core.renew(rt, { grant: K.grantFor(lead.pub, T0S, { fields: { until: T0S + 10 * DAY } }) });
      const team = store.get("team");
      const stamped = typeof team.made === "string" && /^[0-9a-f]{16}$/.test(team.made);
      const ok = res.ok === true && stamped;
      const line = "983k renew stamps made on a team that has none: ok " + res.ok + ", stamped " + (team && team.made);
      return { ok, line, made: team && team.made };
    }
    const renewMade = checkRenewMade();
    check(renewMade.ok, renewMade.line);

    let renewLiftLine = "";
    const renewLift = await swapCore(
      "const made = needsMade ? random(8) : team.made; /* plant:renew-made */",
      "const made = team.made; /* plant:renew-made */",
      async () => {
        const r = checkRenewMade();
        renewLiftLine = r.line;
        return r.ok === false;
      });
    check(renewMade.ok && renewLift.turned && renewLift.back,
      "983l lifting plant:renew-made leaves a team with no made property unstamped on renew, which turns 983k red, and the product file is never written: "
      + renewLiftLine + "; " + renewLift.detail);
  }

  /* ---- 934: the smallest ciphertext and the live-blob cap (board 934 (7)) ---- */
  {
    const BLOB_MIN = B.PAD_FLOOR + B.TAG_BYTES;
    function census(w) {
      const st = w.R.stores.get(w.rt);
      const rows = st.list("blob:").length;
      return { rows, n: st.get("blobs"), ok: st.get("blobs") === rows };
    }
    /* A ciphertext of `len` bytes signed over its own associated data, so the signature would hold and only the size can refuse it. */
    function signedCt(w, writer, len, extra) {
      const o = extra || {};
      const id = o.id || hex(16);
      const counter = o.counter;
      const supersedes = o.supersedes == null ? null : o.supersedes;
      const epoch = o.epoch || 1;
      const place = o.place || (writer === w.lead ? "root" : "desk:" + w.deskId);
      const fields = { relayTeamId: w.rt, epoch, id, supersedes, writerKeyId: writer.keyId, counter };
      const ciphertext = Buffer.alloc(len, 9);
      const signature = B.signUpload(writer.privateKey, B.aadOf(fields), ciphertext);
      return { id, epoch, supersedes, writerKeyId: writer.keyId, counter, deletion: false, signature, nonce: hex(12), ciphertext, place };
    }
    function seedBlobs(w, n, writer) {
      const st = w.R.stores.get(w.rt);
      const ids = [];
      for (let i = 0; i < n; i++) {
        const id = hex(16);
        ids.push(id);
        st.put("blob:" + id, { id, supersedes: null, epoch: 1, writer: writer.keyId, counter: 1, del: false,
          size: 0, sig: hex(64), nonce: hex(12), seq: 1, at: w.R.clock.now, obj: w.rt + "/" + id + "/seed" });
      }
      return ids;
    }
    const w = await world();
    const lead = await sessionOf(w, w.lead);
    const short = await put(w, lead, signedCt(w, w.lead, BLOB_MIN - 1, { counter: 1 }));
    const exact = sealAs(w, w.lead, "floor.ec", 1);
    const taken = await put(w, lead, exact);
    const said = r => (r.json && r.json.error) || String(r.status);
    check(BLOB_MIN === 4112 && C.BLOB_MIN === 4112 && C.BLOBS_MAX === 4096 && refused(short, "blob-size") && short.status === 413
      && taken.status === 200 && exact.ciphertext.length >= 4112 && census(w).ok && census(w).rows === 1,
      "934a a ciphertext of 4111 bytes is refused blob-size before it can be kept, and one of 4112 is taken: "
      + said(short) + " " + short.status + ", taken " + taken.status + " len " + exact.ciphertext.length
      + ", rows " + census(w).rows + " count " + census(w).n);

    const cap = await world();
    const desk = await sessionOf(cap, cap.desk);
    const ids = seedBlobs(cap, 4096, cap.desk);
    const before = census(cap);
    const extra = await put(cap, desk, sealAs(cap, cap.desk, "desks/" + cap.deskId + "/over.ec", 1));
    const unwritten = census(cap);
    await since(cap, desk);
    const migrated = census(cap);
    const over = await put(cap, desk, sealAs(cap, cap.desk, "desks/" + cap.deskId + "/next.ec", 2, { supersedes: ids[0] }));
    const held = census(cap);
    const del = await put(cap, desk, sealAs(cap, cap.desk, "desks/" + cap.deskId + "/gone.ec", 3, { supersedes: ids[1], kind: "delete" }));
    const afterDel = census(cap);
    cap.R.clock.now += C.KEEP_MS + 1;
    const later = await sessionOf(cap, cap.desk);
    await since(cap, later);
    const freed = census(cap);
    const again = await put(cap, later, sealAs(cap, cap.desk, "desks/" + cap.deskId + "/room.ec", 4));
    const filled = census(cap);
    check(before.n === undefined && before.rows === 4096 && refused(extra, "team-size") && unwritten.n === undefined && unwritten.rows === 4096
      && migrated.ok && migrated.rows === 4096 && over.status === 200 && held.ok && held.rows === 4096
      && del.status === 200 && afterDel.ok && afterDel.rows === 4096
      && freed.ok && freed.rows === 4095 && again.status === 200 && filled.ok && filled.rows === 4096,
      "934b the 4097th live blob is refused team-size, a supersede at the cap is taken, and the expiry of a deletion record frees one: "
      + "extra " + said(extra) + ", supersede " + over.status + ", deletion " + del.status
      + ", after expiry " + freed.rows + ", next " + again.status + " " + said(again) + ", rows " + filled.rows);

    const life = await world();
    const ls = await sessionOf(life, life.lead);
    const steps = [];
    const note = (name, ok) => { if (!ok) steps.push(name); };
    const first = sealAs(life, life.lead, "a.ec", 1);
    const up = await put(life, ls, first);
    note("upload", up.status === 200 && census(life).ok && census(life).rows === 1);
    const next = sealAs(life, life.lead, "a.ec", 2, { supersedes: first.id });
    const sup = await put(life, ls, next);
    note("supersede", sup.status === 200 && census(life).ok && census(life).rows === 1);
    const gone = await put(life, ls, sealAs(life, life.lead, "a.ec", 3, { supersedes: next.id, kind: "delete" }));
    note("deletion", gone.status === 200 && census(life).ok && census(life).rows === 1);
    life.R.clock.now += C.KEEP_MS + 1;
    const ls2 = await sessionOf(life, life.lead);
    await since(life, ls2);
    note("expiry", census(life).ok && census(life).rows === 0);
    const token = hex(32), inv = hex(16), who = keyPair(true), place = "desk:k-" + hex(8);
    life.R.clock.now += 1;
    const added = await invites(life, [{ id: inv, hash: sha(token) }], []);
    const hello = await boundHello(life, who, inv, token);
    const ask = sealJoin(life, who, 1, place);
    const asked = await put(life, hello.json && hello.json.session, ask, { extra: { pub: who.pub } });
    const answer = B.seal({ relayTeamId: life.rt, epoch: 1, teamKey: crypto.randomBytes(32),
      writer: { keyId: life.lead.keyId, privateKey: life.lead.privateKey }, path: "join-answer.json", body: "{}", counter: 4, kind: "file", id: inv });
    answer.place = "answer:" + inv;
    const posted = await put(life, ls2, answer);
    const beforeWithdraw = census(life);
    await devices(life, life.devs.slice(1));
    const removed = census(life);
    note("removal", removed.ok && removed.rows === beforeWithdraw.rows && removed.rows === 2 && asked.status === 200 && posted.status === 200);
    const withdrawal = B.seal({ relayTeamId: life.rt, epoch: 1, teamKey: crypto.randomBytes(32),
      writer: { keyId: who.keyId, privateKey: who.privateKey }, path: "desks/" + place.slice(5) + "/join.json", body: "",
      counter: 2, place, kind: "delete", supersedes: ask.id });
    const withdrew = await put(life, hello.json && hello.json.session, withdrawal);
    const afterWithdraw = census(life);
    note("withdrawal", withdrew.status === 200 && afterWithdraw.ok && afterWithdraw.rows === beforeWithdraw.rows - 1);
    life.R.clock.now += 100 * DAY;
    const rang = await life.R.ring(life.rt);
    const left = life.R.stores.get(life.rt);
    const sweptRows = left.list("blob:").length;
    note("sweep", rang === true && sweptRows === 0 && left.get("blobs") === undefined && added.status === 200 && hello.status === 200);
    check(steps.length === 0, "934c the live count equals the blob rows after an upload, a supersede, a deletion, its expiry, a removal, a withdrawal and a sweep: "
      + (steps.length ? steps.join(", ") : "each held") + "; withdrawal " + withdrew.status + " " + said(withdrew));

    const minLift = await liftCore("plant:blob-min", async () => {
      const p = await world();
      const s = await sessionOf(p, p.lead);
      const r = await put(p, s, signedCt(p, p.lead, BLOB_MIN - 1, { counter: 1 }));
      return r.status === 200;
    });
    check(minLift.turned && minLift.back, "934d lifting plant:blob-min keeps a signed ciphertext of 4111 bytes, and the product file is never written: "
      + minLift.detail + ", sha " + (minLift.back ? "restored" : "differs"));
    const capLift = await liftCore("plant:blob-cap", async () => {
      const p = await world();
      const s = await sessionOf(p, p.desk);
      seedBlobs(p, 4096, p.desk);
      const r = await put(p, s, sealAs(p, p.desk, "desks/" + p.deskId + "/over.ec", 1));
      return r.status === 200;
    });
    check(capLift.turned && capLift.back, "934e lifting plant:blob-cap keeps a 4097th live blob, and the product file is never written: "
      + capLift.detail + ", sha " + (capLift.back ? "restored" : "differs"));
    const recountLift = await liftCore("plant:blob-recount", async () => {
      const p = await world();
      const s = await sessionOf(p, p.lead);
      await put(p, s, sealAs(p, p.lead, "a.ec", 1));
      const st = p.R.stores.get(p.rt);
      st.put("blobs", 7);
      await since(p, s);
      return st.get("blobs") !== st.list("blob:").length;
    });
    check(recountLift.turned && recountLift.back, "934f lifting plant:blob-recount leaves a drifted live count after prune, and the product file is never written: "
      + recountLift.detail + ", sha " + (recountLift.back ? "restored" : "differs"));
    const noteLift = await liftCore("plant:blob-note", async () => {
      const p = await world();
      const s = await sessionOf(p, p.lead);
      const st = p.R.stores.get(p.rt);
      const core = C.createCore({ store: st, clock: () => p.R.clock.now, roots: K.ROOTS });
      const one = sealAs(p, p.lead, "a.ec", 1);
      const two = sealAs(p, p.lead, "b.ec", 2);
      core.commit(p.rt, s, metaOf(one), one.id, one.ciphertext, "obj-1");
      core.commit(p.rt, s, metaOf(two), two.id, two.ciphertext, "obj-2");
      const rows = st.list("blob:").length;
      return rows === 2 && st.get("blobs") !== rows;
    });
    check(noteLift.turned && noteLift.back, "934g lifting plant:blob-note leaves the live count behind the rows when prune has not run, and the product file is never written: "
      + noteLift.detail + ", sha " + (noteLift.back ? "restored" : "differs"));
    const floorLift = await liftCore("plant:put-counter-floor", async () => {
      const p = await world();
      const s = await sessionOf(p, p.lead);
      await put(p, s, sealAs(p, p.lead, "a.ec", 5));
      const replay = await put(p, s, sealAs(p, p.lead, "b.ec", 1));
      return replay.json && replay.json.error === "replay-counter" && replay.json.floor === undefined;
    });
    check(floorLift.turned && floorLift.back, "934v lifting plant:put-counter-floor omits the floor from a counter replay refusal: "
      + floorLift.detail + ", sha " + (floorLift.back ? "restored" : "differs"));
  }

  /* ---- 935: one lead key holds at most 25 live teams (board 935 (7)). The count is this run's, recorded as Claudius's. ---- */
  {
    const CAP = 25;
    const SAID = "This signing key already holds as many teams as the relay allows.";
    const T0L = 1800000000000;
    const teamSrc = require(path.join(ROOT, "relay", "team.cjs"));
    function envAt(teamMod) {
      const R = relayEnv(teamMod ? { team: teamMod } : {});
      R.clock.now = T0L;
      return R;
    }
    function leadList(R, lead) {
      const st = R.stores.get("lead:" + lead.keyId);
      if (!st) return null;
      const row = st.get("lead");
      return row && Array.isArray(row.rts) ? row.rts.slice() : null;
    }
    async function namesCall(worker, R, body) {
      const names = [];
      const env = Object.assign({}, R.env, { TEAMS: { jurisdiction(j) {
        const s = R.env.TEAMS.jurisdiction(j);
        if (!s) return s;
        const out = {
          idFromName: n => s.idFromName(n),
          get: id => { names.push(String(id && id.name)); return s.get(id); },
        };
        if (typeof s.acceptRevocations === "function") out.acceptRevocations = text => s.acceptRevocations(text);
        return out;
      } } });
      const r = await call(R, "POST", "/relay/v1/teams", { json: body, worker: worker || W, env });
      return { r, names };
    }
    async function fill(R, lead, n, now, opts) {
      const rts = [];
      for (let i = 0; i < n; i++) {
        const rt = hex(16);
        const r = await call(R, "POST", "/relay/v1/teams", { json: createBody(rt, lead, now, opts) });
        if (r.status !== 200) return { ok: false, rts, status: r.status, error: r.json && r.json.error };
        rts.push(rt);
      }
      return { ok: true, rts };
    }
    async function capScene(teamMod) {
      const R = envAt(teamMod), lead = keyPair(false), now = R.clock.now;
      const made = await fill(R, lead, CAP, now);
      const rt = hex(16);
      const over = await namesCall(W, R, createBody(rt, lead, now));
      const names = over.names;
      return {
        madeOk: made.ok, status: over.r.status, refused: refused(over.r, "team-count"),
        said: over.r.json && over.r.json.said, names,
        teamFetches: names.filter(n => n === rt).length,
        leadOnly: names.length === 1 && names[0] === "lead:" + lead.keyId,
        stored: R.stores.has(rt),
      };
    }
    async function repeatScene(teamMod) {
      const R = envAt(teamMod), lead = keyPair(false), now = R.clock.now;
      const made = await fill(R, lead, CAP, now);
      if (!made.ok) return { madeOk: false, status: 0, copies: -1, length: -1, again: { status: 0, json: null } };
      const again = await call(R, "POST", "/relay/v1/teams", { json: createBody(made.rts[0], lead, now) });
      const list = leadList(R, lead);
      const copies = list ? list.filter(x => x === made.rts[0]).length : -1;
      return { madeOk: true, status: again.status, copies, length: list ? list.length : -1, again };
    }
    async function sweepScene(teamMod) {
      const R = envAt(teamMod), lead = keyPair(false), now = R.clock.now, until = now + DAY;
      const made = await fill(R, lead, CAP, now, { grantOpts: { fields: { paid: false, until } } });
      if (!made.ok) return { madeOk: false, rang: false, gone: false, length: -1, again: 0 };
      R.clock.now = until + 30 * DAY;
      const swept = made.rts[0];
      const rang = await R.ring(swept);
      const afterSweep = leadList(R, lead);
      const gone = !!(afterSweep && afterSweep.indexOf(swept) < 0);
      const freshRt = hex(16);
      const again = await call(R, "POST", "/relay/v1/teams", { json: createBody(freshRt, lead, R.clock.now) });
      return { madeOk: true, rang, gone, length: afterSweep ? afterSweep.length : -1, again: again.status };
    }
    async function freedScene(worker, teamMod) {
      const R = envAt(teamMod), owner = keyPair(false), now = R.clock.now, until = now + DAY;
      const sweptRt = hex(16);
      const owned = await call(R, "POST", "/relay/v1/teams", { json: createBody(sweptRt, owner, now, { grantOpts: { fields: { paid: false, until } } }) });
      R.clock.now = until + 30 * DAY;
      const rang = await R.ring(sweptRt);
      const lead = keyPair(false);
      const made = await fill(R, lead, CAP - 1, R.clock.now);
      const hit = await countedCall(worker || W, R, "POST", "/relay/v1/teams", { json: createBody(sweptRt, lead, R.clock.now) });
      const list = leadList(R, lead);
      const listed = list ? list.indexOf(sweptRt) >= 0 : null;
      const freshRt = hex(16);
      const again = await call(R, "POST", "/relay/v1/teams", { json: createBody(freshRt, lead, R.clock.now) });
      const st = R.stores.get(sweptRt);
      const marked = !!(st && st.get("team") === undefined && st.get("swept") === owner.pub);
      return {
        owned: owned.status, rang, madeOk: made.ok, hit, listed, marked,
        length: list ? list.length : -1, again: again.status,
      };
    }
    async function reapScene(teamMod) {
      const R = envAt(teamMod), lead = keyPair(false), now = R.clock.now;
      const made = await fill(R, lead, CAP, now);
      if (!made.ok) return { madeOk: false, beforeHas: false, status: 0, deadGone: false, added: false, again: { status: 0, json: null } };
      const dead = made.rts[0];
      R.stores.get(dead).del("team");
      const before = leadList(R, lead);
      const rt = hex(16);
      const again = await call(R, "POST", "/relay/v1/teams", { json: createBody(rt, lead, now) });
      const after = leadList(R, lead);
      return {
        madeOk: true, beforeHas: !!(before && before.indexOf(dead) >= 0 && before.length === CAP),
        status: again.status, deadGone: !!(after && after.indexOf(dead) < 0),
        added: !!(after && after.indexOf(rt) >= 0), again,
      };
    }
    async function editTeam(edit, fn) {
      const digest = sha(fs.readFileSync(PRODUCT.team));
      let turned = false, detail = "plant line absent";
      try {
        const edited = edit(fs.readFileSync(PRODUCT.team, "utf8"));
        if (edited !== null) {
          const dir = copyOf({ "relay/team.cjs": edited, "relay/core.cjs": forwardTo(PRODUCT.core), "shell/relay/blob.cjs": forwardTo(PRODUCT.blob) });
          turned = await fn(require(path.join(dir, "relay", "team.cjs")));
          detail = turned ? "the check lifted" : "the check still held";
        }
      } catch (e) { detail = e && e.stack ? e.stack : String(e); }
      return { turned, back: sha(fs.readFileSync(PRODUCT.team)) === digest, detail };
    }
    const how = p => p.detail.split("\n")[0] + ", sha " + (p.back ? "unchanged" : "CHANGED");
    const cap = await capScene();
    check(teamSrc.TEAMS_PER_LEAD === CAP && B.REASONS["team-count"] === SAID && cap.madeOk && cap.status === 403 && cap.refused
      && cap.leadOnly && cap.teamFetches === 0 && cap.stored === false,
      "935a the 26th distinct team of one lead is refused team-count, 403, and the new team object is not fetched (the one get is the lead object): "
      + JSON.stringify({ status: cap.status, said: cap.said, names: cap.names, stored: cap.stored, made: cap.madeOk }));
    const rep = await repeatScene();
    check(rep.madeOk && rep.status === 200 && rep.copies === 1 && rep.length === CAP,
      "935b a repeat create of a team the lead already holds is taken at the bound, and the lead's list keeps that id once: "
      + JSON.stringify({ status: rep.status, copies: rep.copies, length: rep.length }));
    const sw = await sweepScene();
    check(sw.madeOk && sw.rang === true && sw.gone === true && sw.length === CAP - 1 && sw.again === 200,
      "935c a swept team leaves the lead's list before the next create, and that create is taken: "
      + JSON.stringify({ rang: sw.rang, gone: sw.gone, length: sw.length, again: sw.again }));
    const freed = await freedScene();
    check(freed.owned === 200 && freed.rang === true && freed.madeOk && refused(freed.hit.r, "swept-other-lead") && freed.hit.gets === 3
      && freed.listed === false && freed.length === CAP - 1 && freed.marked && freed.again === 200,
      "935d a create the team object then refuses, at the bound, is dropped from the lead's list before the next create, which is taken: "
      + JSON.stringify({ hit: freed.hit.r.status, error: freed.hit.r.json && freed.hit.r.json.error, gets: freed.hit.gets,
        listed: freed.listed, length: freed.length, again: freed.again, marked: freed.marked }));
    const reap = await reapScene();
    check(reap.madeOk && reap.beforeHas && reap.status === 200 && reap.deadGone && reap.added,
      "935e a lead row of 25 that still names a team the object no longer holds is reclaimed by the next new create: "
      + JSON.stringify({ before: reap.beforeHas, status: reap.status, deadGone: reap.deadGone, added: reap.added }));
    const capLift = await editTeam(lineLifted("plant:team-count"), async T => {
      const r = await capScene(T);
      return r.status === 200 && r.stored === true;
    });
    check(cap.status === 403 && capLift.turned && capLift.back, "935f lifting plant:team-count lets the 26th team be made, and the product file is never written: " + how(capLift));
    const repLift = await editTeam(lineLifted("plant:lead-repeat"), async T => {
      const r = await repeatScene(T);
      return refused(r.again, "team-count");
    });
    check(rep.status === 200 && repLift.turned && repLift.back, "935g lifting plant:lead-repeat refuses a repeat create at the bound as team-count, and the product file is never written: " + how(repLift));
    const reapLift = await editTeam(lineLifted("plant:lead-reap"), async T => {
      const r = await reapScene(T);
      return refused(r.again, "team-count") && r.deadGone === false;
    });
    check(reap.status === 200 && reapLift.turned && reapLift.back, "935h lifting plant:lead-reap leaves a dead team in the count and refuses the next new create, and the product file is never written: " + how(reapLift));
    const freeLift = await editWorker(lineLifted("plant:lead-free"), async mod => {
      const r = await freedScene(mod.routeWith(K.ROOTS, env => env.NOW()));
      return r.listed === true;
    });
    check(freed.listed === false && freeLift.turned && freeLift.back, "935i lifting plant:lead-free leaves a refused create's id on the lead's list, and the product file is never written: " + how(freeLift));
    const dropLift = await editTeam(lineLifted("plant:lead-drop"), async T => {
      const r = await sweepScene(T);
      return r.rang === true && r.gone === false && r.length === CAP;
    });
    check(sw.gone === true && dropLift.turned && dropLift.back, "935j lifting plant:lead-drop leaves a swept team on the lead's list, and the product file is never written: " + how(dropLift));
  }

  /* ---- 15b: key handover route POST /relay/v1/t/<rt>/lead (issue 931 (7)) ---- */
  {
    const T0L = 1800000000000;
    const teamSrc = require(path.join(ROOT, "relay", "team.cjs"));
    const CAP = teamSrc.TEAMS_PER_LEAD || 25;
    const how = p => p.detail.split("\n")[0] + ", sha " + (p.back ? "unchanged" : "CHANGED");
    async function editTeam(edit, fn) {
      const digest = sha(fs.readFileSync(PRODUCT.team));
      let turned = false, detail = "plant line absent";
      try {
        const edited = edit(fs.readFileSync(PRODUCT.team, "utf8"));
        if (edited !== null) {
          const dir = copyOf({ "relay/team.cjs": edited, "relay/core.cjs": forwardTo(PRODUCT.core), "shell/relay/blob.cjs": forwardTo(PRODUCT.blob) });
          turned = await fn(require(path.join(dir, "relay", "team.cjs")));
          detail = turned ? "the check lifted" : "the check still held";
        }
      } catch (e) { detail = e && e.stack ? e.stack : String(e); }
      return { turned, back: sha(fs.readFileSync(PRODUCT.team)) === digest, detail };
    }
    function envAt(teamMod) {
      const R = relayEnv(teamMod ? { team: teamMod } : {});
      R.clock.now = T0L;
      return R;
    }
    /* A lead object whose list went empty holds no row: its list is empty. */
    function leadList(R, lead) {
      const st = R.stores.get("lead:" + lead.keyId);
      if (!st) return null;
      const row = st.get("lead");
      return row && Array.isArray(row.rts) ? row.rts.slice() : row === undefined ? [] : null;
    }
    async function fill(R, lead, n, now, opts) {
      const rts = [];
      for (let i = 0; i < n; i++) {
        const rt = hex(16);
        const r = await call(R, "POST", "/relay/v1/teams", { json: createBody(rt, lead, now, opts) });
        if (r.status !== 200) return { ok: false, rts, status: r.status, error: r.json && r.json.error };
        rts.push(rt);
      }
      return { ok: true, rts };
    }
    function leadMoveBody(rt, oldLead, newLead, t, opts) {
      const o = opts || {};
      const to = o.to || { keyId: newLead.keyId, pub: newLead.pub };
      const grant = o.grant !== undefined ? o.grant : K.grantFor(to.pub, t, o.grantOpts);
      const time = o.t !== undefined ? o.t : t;
      const signer = o.signer || oldLead;
      const bytes = Buffer.from("etiuda-relay-lead\n" + rt + "\n" + to.keyId + "\n" + to.pub + "\n" + time, "utf8");
      const sig = o.sig !== undefined ? o.sig : signHex(signer, bytes);
      const body = { to, t: time, sig };
      if (grant !== undefined) body.grant = grant;
      return body;
    }
    const moveLead = (w, newLead, opts) => {
      const now = (opts && opts.t) != null ? opts.t : w.R.clock.now;
      return call(w.R, "POST", "/relay/v1/t/" + w.rt + "/lead", { json: leadMoveBody(w.rt, w.lead, newLead, now, opts) });
    };

    const answer = r => (r.json && r.json.error) || r.status;
    async function repeatFreeScene(worker) {
      const R = envAt(), lead = keyPair(false), now = R.clock.now;
      const made = await fill(R, lead, CAP, now);
      if (!made.ok) return { ok: false, detail: "fill " + made.status };
      const rt = made.rts[0];
      const moved = await call(R, "POST", "/relay/v1/t/" + rt + "/lead", { json: leadMoveBody(rt, lead, lead, now, { sig: "0".repeat(128) }), worker });
      const list = leadList(R, lead);
      const over = await call(R, "POST", "/relay/v1/teams", { json: createBody(hex(16), lead, now), worker });
      const kept = !!list && list.indexOf(rt) >= 0 && list.length === CAP;
      return { ok: refused(moved, "bad-signature") && kept && refused(over, "team-count"),
        detail: JSON.stringify({ moved: answer(moved), kept, length: list ? list.length : -1, over: answer(over) }) };
    }
    const repeatFree = await repeatFreeScene();
    check(repeatFree.ok, "r1f a refused handover to the team's own lead keeps that team on the lead's list, and the lead's next new team is"
      + " still refused team-count at the bound: " + repeatFree.detail);
    const addedLift = await editWorker(lineLifted("plant:lead-added-move"), async mod => !(await repeatFreeScene(mod.routeWith(K.ROOTS, env => env.NOW()))).ok);
    check(repeatFree.ok && addedLift.turned && addedLift.back, "r1g lifting plant:lead-added-move gives the live team's place back on that refusal"
      + " (r1f red), and the product file is never written: " + how(addedLift));

    /* A handover to a desk's key, enrolled or removed, is refused whatever form the lead's id takes (raw, k- or studio-): the
       desk is looked up by its one id, the branch id of the public half the handover names. */
    async function deskLeadScene() {
      const studioOf = k => ({ keyId: "studio-" + sha(Buffer.from(k.pub, "hex")).slice(0, 16), pub: k.pub, privateKey: k.privateKey });
      const rawK = k => ({ keyId: k.pub, pub: k.pub, privateKey: k.privateKey });
      const a = await world(), asRaw = await moveLead(a, rawK(a.desk));
      const b = await world(), asStudio = await moveLead(b, studioOf(b.desk));
      const c = await world();
      await devices(c, c.devs.slice(0, 1));
      const removedAsRaw = await moveLead(c, rawK(c.other));
      const lead = (a.R.stores.get(a.rt).get("team") || {}).lead || {};
      const ok = refused(asRaw, "not-enrolled") && refused(asStudio, "not-enrolled") && refused(removedAsRaw, "not-enrolled") && lead.keyId === a.lead.keyId;
      return { ok, detail: JSON.stringify({ enrolledToRaw: answer(asRaw), enrolledToStudio: answer(asStudio), removedToRaw: answer(removedAsRaw) }) };
    }
    const deskLead = await deskLeadScene();
    check(deskLead.ok, "r1n a handover to a desk's key, enrolled or removed, is refused not-enrolled under the lead's raw or studio- id form: "
      + deskLead.detail);
    if (PLANTS_OFF) skip("r1o lifting plant:lead-desk-refusal takes those handovers (r1n red)");
    else {
      const deskLeadLift = await liftCore("plant:lead-desk-refusal", async () => !(await deskLeadScene()).ok);
      check(deskLead.ok && deskLeadLift.turned && deskLeadLift.back, "r1o lifting plant:lead-desk-refusal takes those handovers (r1n red), and the product file is never written: "
        + how(deskLeadLift));
    }

    /* THE OLD RELAY'S ROWS (findings 1 to 3 of the fourth Grok review of Part A, 3cc09cb5). 77a902d9 stored a desk's rows under
       whichever spelling its call sent, the raw public half among them. The store here holds what that relay wrote under raw halves,
       in the shapes of its own lines: an enrolled desk's dev: row (devices 672), a removed desk's gone: row over an invitation the lead
       registered before the removal (669), a bound desk's binding and the invitation its token hello spent (byToken 988, indexBinding
       931), a session held by a raw half (issue 1184), a desk enrolled under its branch id whose removal that relay kept under the raw
       half, and a 64-hex row whose record names another key. Then the object wakes again, as after a deploy. */
    async function oldRowsScene(opts) {
      const w = await world(opts);
      const st = w.R.stores.get(w.rt), now = w.R.clock.now;
      const x = keyPair(true), y = keyPair(true), z = keyPair(true), q = keyPair(true);
      const yToken = hex(32), yInv = hex(16), zToken = hex(32), zInv = hex(16), xToken = hex(32), stray = hex(32);
      const desks = ["k-" + hex(8), "k-" + hex(8), "k-" + hex(8), "k-" + hex(8), "k-" + hex(8)];
      await invites(w, [{ id: yInv, hash: sha(yToken) }, { id: zInv, hash: sha(zToken) }], []);
      const ord = (st.get("ord") || 0) + 1;
      st.put("ord", ord);
      st.put("dev:" + x.pub, { pub: x.pub, desk: desks[0] });
      st.put("gone:" + y.pub, { pub: y.pub, desk: desks[1], at: now, ord });
      st.put("inv:" + zInv, Object.assign({}, st.get("inv:" + zInv), { spent: true, spentAt: now, key: z.pub, pub: z.pub }));
      st.put("bk:" + z.pub, zInv);
      st.put("ses:" + sha(xToken), { key: x.pub, inv: null, until: now + C.SESSION_MS });
      st.put("dev:" + q.keyId, { pub: q.pub, desk: desks[2] });
      st.put("gone:" + q.pub, { pub: q.pub, desk: desks[3], at: now, ord });
      st.put("dev:" + stray, { pub: keyPair(true).pub, desk: desks[4] });
      w.R.restart();
      const xHello = await helloAs(w, x), zHello = await helloAs(w, z), qHello = await helloAs(w, q);
      const yDoor = await tokenHello(w, yInv, yToken, null, y);
      const ySpent = (st.get("inv:" + yInv) || {}).spent === true;
      const oldSession = await since(w, xToken);
      const toY = await moveLead(w, y), toX = await moveLead(w, x);
      const keys = st.dump().map(([k]) => k);
      const rawLeft = [x, y, z, q].filter(k => keys.some(key => key.indexOf(k.pub) >= 0)).length;
      const strayKept = st.get("dev:" + stray) !== undefined;
      const ok = xHello.status === 200 && !!xHello.json.session && zHello.status === 200 && zHello.json.invite === true
        && refused(qHello, "removed") && refused(yDoor, "removed") && !ySpent && oldSession.status !== 200
        && refused(toY, "not-enrolled") && refused(toX, "not-enrolled") && rawLeft === 0 && strayKept;
      const secrets = [w.rt, yToken, yInv, zToken, zInv, xToken, sha(xToken), stray].concat(desks);
      for (const k of [x, y, z, q]) secrets.push(k.pub, k.keyId);
      return { ok, w, secrets, detail: JSON.stringify({ enrolledHello: answer(xHello), boundHello: answer(zHello),
        removedOverEnrolled: answer(qHello), removedToken: answer(yDoor), tokenSpent: ySpent, rawSession: answer(oldSession),
        toRemoved: answer(toY), toEnrolled: answer(toX), rawRowsLeft: rawLeft, strayKept }) };
    }
    const oldRows = await oldRowsScene();
    check(oldRows.ok, "r1p a store the old relay wrote under raw halves, woken again: a handover to its enrolled or removed desk is refused, its"
      + " removed desk's token is answered removed and left unspent, its enrolled and bound desks' branch-id hellos pass, a removal beats an"
      + " enrolment of the same key, its raw session is gone, no row stays under a raw half, and a row whose record names another key"
      + " stays where it is: " + oldRows.detail);
    /* The one line the wake writes: once, with the counts alone; nothing on a second wake or where nothing was renamed. */
    async function migrationLogScene(teamMod) {
      const lines = [], log = line => lines.push(String(line));
      const opts = teamMod ? { team: teamMod, log } : { log };
      const seeded = await oldRowsScene(opts);
      const first = lines.slice();
      seeded.w.R.restart();
      await challenge(seeded.w);
      const afterSecond = lines.length;
      const plainLines = [], plainWorld = await world(Object.assign({}, opts, { log: line => plainLines.push(String(line)) }));
      plainWorld.R.restart();
      await helloAs(plainWorld, plainWorld.desk);
      const line = first[0] || "";
      const leaked = seeded.secrets.filter(sx => line.indexOf(sx) >= 0 || line.indexOf(sx.slice(0, 8)) >= 0).length;
      const hexRun = /[0-9a-f]{8,}/.test(line);
      const WANT = "relay one-spelling migration: renamed 5 (dev 1, gone 2, bk 1, inv 1, dd 0, tf 0); dropped 2 (dev 1, ses 1, door 0); conflicts 1; sessions ended 0";
      return { ok: first.length === 1 && line === WANT && afterSecond === 1 && plainLines.length === 0 && leaked === 0 && !hexRun,
        line, detail: JSON.stringify({ first: first.length, line, afterSecondWake: afterSecond, nothingToRename: plainLines.length,
          seededFound: leaked, hexRun }) };
    }
    const migLog = await migrationLogScene();
    check(migLog.ok, "r1q the wake that renames logs one line, the counts by family and none of the seeded keys, ids or tokens (each searched"
      + " for, whole and by its first 8 characters); a second wake and a store with nothing to rename log nothing: " + migLog.detail);
    if (PLANTS_OFF) skip("r1r lifting plant:desk-id-migrate leaves the raw rows (r1p red) and logs nothing (r1q red)");
    else {
      const migLift = await editTeam(lineLifted("plant:desk-id-migrate"), async T => !(await oldRowsScene({ team: T })).ok && !(await migrationLogScene(T)).ok);
      check(oldRows.ok && migLog.ok && migLift.turned && migLift.back, "r1r lifting plant:desk-id-migrate leaves the raw rows (r1p red) and logs"
        + " nothing (r1q red), and the product file is never written: " + how(migLift));
    }

    /* An invitation's upload is judged on its writer's spelling before any row is read under that writer (finding 4): a writer whose
       id does not come from the public half the upload brings is refused bad-signature with no dev: or gone: row looked up. */
    async function inviteOrderScene() {
      const w = await world();
      const token = hex(32), id = hex(16), joiner = keyPair(true), liar = keyPair(true), place = "desk:k-" + hex(8);
      await invites(w, [{ id, hash: sha(token) }], []);
      const s = (await tokenHello(w, id, token, null, joiner)).json.session;
      const blob = B.seal({ relayTeamId: w.rt, epoch: 1, teamKey: crypto.randomBytes(32), writer: { keyId: joiner.keyId, privateKey: joiner.privateKey },
        path: "desks/" + place.slice(5) + "/join.json", body: "ask", counter: 1, place, kind: "file" });
      const st = w.R.stores.get(w.rt), real = st.get, read = [];
      st.get = k => { read.push(k); return real.call(st, k); };
      let r = null;
      try { r = await put(w, s, blob, { extra: { pub: liar.pub } }); } finally { st.get = real; }
      /* From admitInvite's own read of the invitation on: quietSession reads the session's bound key's gone: row before, keyed by
         the session's hello, not by the upload. */
      const from = read.lastIndexOf("inv:" + id);
      const rowsRead = read.slice(from + 1).filter(k => k === "dev:" + joiner.keyId || k === "gone:" + joiner.keyId).map(k => k.split(":")[0]);
      return { ok: refused(r, "bad-signature") && rowsRead.length === 0, detail: JSON.stringify({ answer: answer(r), rowsRead }) };
    }
    const inviteOrder = await inviteOrderScene();
    check(inviteOrder.ok, "r1s an invitation's upload whose writer does not come from its public half is refused bad-signature before its judgement reads"
      + " any dev: or gone: row under that writer: " + inviteOrder.detail);
    if (PLANTS_OFF) skip("r1t lifting plant:rows-after-key reads those rows first (r1s red)");
    else {
      const orderLift = await liftCore("plant:rows-after-key", async () => !(await inviteOrderScene()).ok);
      check(inviteOrder.ok && orderLift.turned && orderLift.back, "r1t lifting plant:rows-after-key reads those rows first (r1s red), and the product"
        + " file is never written: " + how(orderLift));
    }

    /* Two reserves at the bound, interleaved (finding 5): each asks every listed team whether it still holds, through a stand-in that
       answers after a delay, while the other asks too. Each rt a reserve took is on the list after both, or the second is refused. */
    async function leadRaceScene(teamMod) {
      const T = teamMod || teamSrc;
      const store = S.memoryStore(), lead = keyPair(false), listed = [];
      for (let i = 0; i < CAP; i++) listed.push(hex(16));
      const dead = listed[0];
      store.put("lead", { rts: listed.slice(), leadKey: lead.keyId });
      const ns = { idFromName: n => n, get: id => ({ fetch: async () => {
        await new Promise(r => setTimeout(r, 2));
        return new Response(JSON.stringify({ held: id !== dead }), { status: 200 });
      } }) };
      const obj = T.teamObject({ store, clock: () => T0L, teams: () => ns, sockets: S.socketHub(), r2: S.memoryBucket(), revoked: () => [] });
      const ask = rt => obj.fetch(T.leadRequest({ op: "reserve", rt, lead: lead.keyId }))
        .then(async r => { const text = await r.text(); let json = null; try { json = JSON.parse(text); } catch { json = null; } return { status: r.status, json }; });
      const a = hex(16), b = hex(16);
      const [ra, rb] = await Promise.all([ask(a), ask(b)]);
      const after = ((store.get("lead") || {}).rts || []).slice();
      const took = r => r.status === 200 && !!r.json && r.json.ok === true;
      const counted = rt => after.indexOf(rt) >= 0;
      const ok = (took(ra) || took(rb)) && (!took(ra) || counted(a)) && (!took(rb) || counted(b)) && after.length <= CAP && !counted(dead);
      return { ok, detail: JSON.stringify({ first: took(ra) ? "taken" : answer(ra), second: took(rb) ? "taken" : answer(rb),
        firstCounted: counted(a), secondCounted: counted(b), length: after.length }) };
    }
    const leadRace = await leadRaceScene();
    check(leadRace.ok, "r1u two reserves interleaved at the bound, each asking the listed teams through a delayed stand-in: every rt a reserve"
      + " took is on the lead's list after both, and the list stays within the bound: " + leadRace.detail);
    if (PLANTS_OFF) skip("r1v lifting plant:lead-reread loses the first reserve's rt (r1u red)");
    else {
      const raceLift = await editTeam(lineLifted("plant:lead-reread"), async T => !(await leadRaceScene(T)).ok);
      check(leadRace.ok && raceLift.turned && raceLift.back, "r1v lifting plant:lead-reread loses the first reserve's rt (r1u red), and the product"
        + " file is never written: " + how(raceLift));
    }

    /* THE FIFTH GROK REVIEW OF PART A (9d49440f), findings 1 to 4, as Claude alpha decided them.
       1: the older relay's devices() left gone: on the spelling a list dropped and dev: on the one it added, one desk under both. The
       removal wins at the rename, and the desk's live session ends in the same step: a session the older relay issued under the
       branch id is marked removed and its socket closed. */
    async function conflictScene(opts) {
      const w = await world(opts);
      const st = w.R.stores.get(w.rt), now = w.R.clock.now;
      const token = await sessionOf(w, w.desk);
      const ord = (st.get("ord") || 0) + 1;
      st.put("ord", ord);
      st.put("gone:" + w.desk.pub, { pub: w.desk.pub, desk: w.deskId, at: now, ord });
      /* The stand-in's restart closes every socket, where the runtime keeps a hibernated one across a wake; so the socket is opened
         on the woken object while its step is planted to fail (the wake, then the socket's own request), and the next request commits. */
      const real = st.get;
      let fails = 2;
      st.get = k => { if (k === "mig:desk-id" && fails > 0) { fails -= 1; throw new Error("planted"); } return real.call(st, k); };
      w.R.restart();
      let sock = null;
      try { sock = await socket(w, token); } finally { st.get = real; }
      const ws = sock && sock.socket ? wsOf(w, sock.socket) : null;
      const read = await since(w, token);
      const closed = !!ws && !!ws.closed && ws.closed.code !== 1012;
      const again = await helloAs(w, w.desk);
      const marked = st.list("ses:").some(([k, s]) => k === "ses:" + sha(token) && s && s.removed === true);
      return { ok: read.status !== 200 && refused(again, "removed") && marked && closed && st.get("dev:" + w.desk.keyId) === undefined,
        detail: JSON.stringify({ read: answer(read), socketClosed: ws && ws.closed, hello: answer(again), marked }) };
    }
    const conflict = await conflictScene();
    check(conflict.ok, "r2i a desk the older relay kept enrolled under one spelling and removed under the other is removed at the rename, and"
      + " the session it held under its branch id reads nothing more, marked removed, its socket closed: " + conflict.detail);
    if (PLANTS_OFF) skip("r2j lifting plant:migrate-ends leaves that session reading (r2i red)");
    else {
      const endsLift = await liftCore("plant:migrate-ends", async () => !(await conflictScene()).ok);
      check(conflict.ok && endsLift.turned && endsLift.back, "r2j lifting plant:migrate-ends leaves that session reading (r2i red), and the"
        + " product file is never written: " + how(endsLift));
    }

    /* 2: a door request the older relay opened under the branch id while the desk's removal sat under its raw half (its door read
       gone: under the branch id alone). The rename drops it, with its binding and its session: the door lets no removed key back. */
    async function doorRawScene(opts) {
      const w = await world(opts);
      const st = w.R.stores.get(w.rt), now = w.R.clock.now, y = keyPair(true), inv = hex(16), token = hex(32);
      const ord = (st.get("ord") || 0) + 1;
      st.put("gone:" + y.pub, { pub: y.pub, desk: "k-" + hex(8), at: now, ord });
      st.put("ord", ord + 1);
      st.put("inv:" + inv, { door: true, spent: true, spentAt: now, uploaded: false, fails: 0, key: y.keyId, pub: y.pub, box: hex(32),
        person: hex(32), at: now, ord: ord + 1 });
      st.put("bk:" + y.keyId, inv);
      st.put("ses:" + sha(token), { key: null, inv, bound: y.keyId, until: now + C.SESSION_MS });
      w.R.restart();
      const hello = await helloAs(w, y);
      const left = st.get("inv:" + inv) !== undefined || st.get("bk:" + y.keyId) !== undefined || st.get("ses:" + sha(token)) !== undefined;
      return { ok: refused(hello, "removed") && !left, detail: JSON.stringify({ hello: answer(hello), rowsLeft: left }) };
    }
    const doorRaw = await doorRawScene();
    check(doorRaw.ok, "r2k a door request opened while the desk's removal sat under its raw half is dropped at the rename, its binding and"
      + " session with it, and the desk's branch-id hello is answered removed, not resumed: " + doorRaw.detail);
    if (PLANTS_OFF) skip("r2l lifting plant:migrate-door resumes that door request (r2k red)");
    else {
      const doorLift = await liftCore("plant:migrate-door", async () => !(await doorRawScene()).ok);
      check(doorRaw.ok && doorLift.turned && doorLift.back, "r2l lifting plant:migrate-door resumes that door request (r2k red), and the product"
        + " file is never written: " + how(doorLift));
    }

    /* 3: a step that throws is not swallowed. Planted: the step's first read throws on the first wake and on two requests after it.
       One line says it failed, once across all three; the requests answered meanwhile see the rows unrenamed (the removal under the raw
       half is invisible: not-enrolled); the next request's try commits before it is routed, and the desk is answered removed. */
    async function retryScene(teamMod) {
      const lines = [], log = line => lines.push(String(line));
      const w = await world(teamMod ? { team: teamMod, log } : { log });
      const st = w.R.stores.get(w.rt), now = w.R.clock.now, z = keyPair(true);
      const ord = (st.get("ord") || 0) + 1;
      st.put("ord", ord);
      st.put("gone:" + z.pub, { pub: z.pub, desk: "k-" + hex(8), at: now, ord });
      const real = st.get;
      let fails = 3;
      st.get = k => { if (k === "mig:desk-id" && fails > 0) { fails -= 1; throw new Error("planted"); } return real.call(st, k); };
      w.R.restart();
      let during = null, after = null;
      try {
        during = await helloAs(w, z);
        after = await helloAs(w, z);
      } finally { st.get = real; }
      const failed = lines.filter(l => /failed/.test(l)).length, counted = lines.filter(l => /renamed/.test(l)).length;
      const leaked = lines.some(l => /[0-9a-f]{8,}/.test(l) || l.indexOf(z.keyId) >= 0);
      return { ok: fails === 0 && refused(during, "not-enrolled") && refused(after, "removed") && failed === 1 && counted === 1 && !leaked,
        lines, detail: JSON.stringify({ planted: 3 - fails, during: answer(during), after: answer(after), failedLines: failed, countLines: counted, lines }) };
    }
    const retried = await retryScene();
    check(retried.ok, "r2m a migration step that throws on the first wake and on two requests after it writes one line saying it failed,"
      + " with no key, the requests meanwhile see the raw removal invisible, and the next request's try commits before it is routed: the"
      + " desk is answered removed: " + retried.detail);
    if (PLANTS_OFF) skip("r2n lifting plant:migrate-retry leaves the warm object unrenamed (r2m red)");
    else {
      const retryLift = await editTeam(lineLifted("plant:migrate-retry"), async T => !(await retryScene(T)).ok);
      check(retried.ok && retryLift.turned && retryLift.back, "r2n lifting plant:migrate-retry leaves the warm object unrenamed (r2m red), and"
        + " the product file is never written: " + how(retryLift));
    }

    /* 4 (board 1003): a listed id asked dead, then reserved again while the asks run (a retried create) and holding by the write, is
       not dropped: the lead's count is not left one short, and the new reserve at the bound is refused. */
    async function reaffirmScene(teamMod) {
      const T = teamMod || teamSrc;
      const store = S.memoryStore(), lead = keyPair(false), listed = [];
      for (let i = 0; i < CAP; i++) listed.push(hex(16));
      const back = listed[0], live = { back: false };
      store.put("lead", { rts: listed.slice(), leadKey: lead.keyId });
      const ns = { idFromName: n => n, get: id => ({ fetch: async () => {
        const held = id !== back || live.back;
        await new Promise(r => setTimeout(r, 2));
        return new Response(JSON.stringify({ held }), { status: 200 });
      } }) };
      const obj = T.teamObject({ store, clock: () => T0L, teams: () => ns, sockets: S.socketHub(), r2: S.memoryBucket(), revoked: () => [] });
      const ask = rt => obj.fetch(T.leadRequest({ op: "reserve", rt, lead: lead.keyId }))
        .then(async r => { const text = await r.text(); let json = null; try { json = JSON.parse(text); } catch { json = null; } return { status: r.status, json }; });
      const fresh = hex(16);
      const pending = ask(fresh);
      await new Promise(r => setTimeout(r, 8));
      const repeat = await ask(back);
      live.back = true;
      const r = await pending;
      const after = ((store.get("lead") || {}).rts || []).slice();
      const ok = repeat.status === 200 && repeat.json && repeat.json.added === false && after.indexOf(back) >= 0 && refused(r, "team-count")
        && after.indexOf(fresh) < 0 && after.length === CAP;
      return { ok, detail: JSON.stringify({ repeat: repeat.json, fresh: r.status === 200 ? "taken" : answer(r), backListed: after.indexOf(back) >= 0, length: after.length }) };
    }
    const reaffirmed = await reaffirmScene();
    check(reaffirmed.ok, "r2o a listed team asked dead and reserved again while the asks ran stays on the lead's list, and the new reserve at"
      + " the bound is refused team-count: " + reaffirmed.detail);
    if (PLANTS_OFF) skip("r2p lifting plant:lead-reaffirm drops that team (r2o red)");
    else {
      const reaffirmLift = await editTeam(lineLifted("plant:lead-reaffirm"), async T => !(await reaffirmScene(T)).ok);
      check(reaffirmed.ok && reaffirmLift.turned && reaffirmLift.back, "r2p lifting plant:lead-reaffirm drops that team (r2o red), and the product"
        + " file is never written: " + how(reaffirmLift));
    }

    /* The ledger's earlier window (the test architect's Grok read of db7889a9, finding 2): a retried create's repeat reserve returns
       BEFORE a later reserve's asks begin, and its create has not run yet, so that reserve finds the id dead. An id reaffirmed in this
       wake is kept whatever its ask answered: the create then writes a team that is on the list. */
    async function earlyRepeatScene(teamMod) {
      const T = teamMod || teamSrc;
      const store = S.memoryStore(), lead = keyPair(false), listed = [];
      for (let i = 0; i < CAP; i++) listed.push(hex(16));
      const back = listed[0], live = { back: false };
      store.put("lead", { rts: listed.slice(), leadKey: lead.keyId });
      const ns = { idFromName: n => n, get: id => ({ fetch: async () => {
        const held = id !== back || live.back;
        await new Promise(r => setTimeout(r, 1));
        return new Response(JSON.stringify({ held }), { status: 200 });
      } }) };
      const obj = T.teamObject({ store, clock: () => T0L, teams: () => ns, sockets: S.socketHub(), r2: S.memoryBucket(), revoked: () => [] });
      const ask = rt => obj.fetch(T.leadRequest({ op: "reserve", rt, lead: lead.keyId }))
        .then(async r => { const text = await r.text(); let json = null; try { json = JSON.parse(text); } catch { json = null; } return { status: r.status, json }; });
      const repeat = await ask(back);
      const r = await ask(hex(16));
      live.back = true;
      const after = ((store.get("lead") || {}).rts || []).slice();
      const ok = repeat.status === 200 && !!repeat.json && repeat.json.added === false && after.indexOf(back) >= 0 && refused(r, "team-count")
        && after.length === CAP;
      return { ok, detail: JSON.stringify({ repeat: repeat.json, later: r.status === 200 ? "taken" : answer(r), backListed: after.indexOf(back) >= 0, length: after.length }) };
    }
    const earlyRepeat = await earlyRepeatScene();
    check(earlyRepeat.ok, "r2q a repeat reserve that returned before a later reserve's asks began keeps its id listed though the asks find it"
      + " dead (its create not yet run), and the later reserve is refused team-count: " + earlyRepeat.detail);
    if (PLANTS_OFF) skip("r2r lifting plant:lead-reaffirm drops that id (r2q red)");
    else {
      const earlyLift = await editTeam(lineLifted("plant:lead-reaffirm"), async T => !(await earlyRepeatScene(T)).ok);
      check(earlyRepeat.ok && earlyLift.turned && earlyLift.back, "r2r lifting plant:lead-reaffirm drops that id (r2q red), and the product file is"
        + " never written: " + how(earlyLift));
    }

    /* Defence in depth (the same read): an invitation's session whose bound key the rename leaves removed is marked removed, as devices()
       marks one on a withdrawal, where its invitation was registered before the removal; one registered after keeps its one upload. */
    async function boundEndsScene(opts) {
      const w = await world(opts);
      const st = w.R.stores.get(w.rt), now = w.R.clock.now, y = keyPair(true);
      const before = hex(16), afterInv = hex(16), tBefore = hex(32), tAfter = hex(32);
      const ord = (st.get("ord") || 0) + 1;
      st.put("inv:" + before, { hash: sha(hex(32)), fails: 0, spent: true, spentAt: now, uploaded: false, at: now, ord, key: y.keyId, pub: y.pub });
      st.put("gone:" + y.pub, { pub: y.pub, desk: "k-" + hex(8), at: now, ord: ord + 1 });
      st.put("inv:" + afterInv, { hash: sha(hex(32)), fails: 0, spent: true, spentAt: now, uploaded: false, at: now, ord: ord + 2, key: y.keyId, pub: y.pub });
      st.put("ord", ord + 2);
      st.put("ses:" + sha(tBefore), { key: null, inv: before, bound: y.keyId, until: now + C.SESSION_MS });
      st.put("ses:" + sha(tAfter), { key: null, inv: afterInv, bound: y.keyId, until: now + C.SESSION_MS });
      w.R.restart();
      await challenge(w);
      const markedBefore = (st.get("ses:" + sha(tBefore)) || {}).removed === true;
      const markedAfter = (st.get("ses:" + sha(tAfter)) || {}).removed === true;
      return { ok: markedBefore && !markedAfter, detail: JSON.stringify({ registeredBefore: markedBefore, registeredAfter: markedAfter }) };
    }
    const boundEnds = await boundEndsScene();
    check(boundEnds.ok, "r2s at the rename, an invitation's session bound to a desk it leaves removed is marked removed where the invitation"
      + " was registered before the removal, and left where it was registered after: " + boundEnds.detail);
    if (PLANTS_OFF) skip("r2t lifting plant:migrate-ends-bound leaves that session unmarked (r2s red)");
    else {
      const boundLift = await liftCore("plant:migrate-ends-bound", async () => !(await boundEndsScene()).ok);
      check(boundEnds.ok && boundLift.turned && boundLift.back, "r2t lifting plant:migrate-ends-bound leaves that session unmarked (r2s red), and"
        + " the product file is never written: " + how(boundLift));
    }

    // 933a: move signed by old lead is taken, new key hello opens lead session
    const w = await world();
    const newLead = keyPair(false);
    const moved = await moveLead(w, newLead);
    const newHello = await helloAs(w, newLead);
    check(moved.status === 200 && moved.json && moved.json.ok === true && moved.json.lead === newLead.keyId
      && moved.json.lapse && newHello.status === 200 && newHello.json && newHello.json.session,
      "933a a move signed by the old lead is taken, and the new key's hello opens a lead session: "
      + JSON.stringify({ status: moved.status, lead: moved.json && moved.json.lead, hello: newHello.status }));

    // 933b: new lead's devices, invites and uploads are taken
    const devDeskId = "k-" + hex(8);
    const newDevs = [{ id: w.desk.keyId, pub: w.desk.pub, desk: devDeskId }];
    const devRes = await devices(w, newDevs, { signer: newLead });
    const invRes = await invites(w, [{ id: hex(16), hash: hex(32) }], [], { signer: newLead });
    const newSes = newHello.json && newHello.json.session;
    const blob1 = B.seal({ relayTeamId: w.rt, epoch: 1, teamKey: w.teamKey || (w.teamKey = crypto.randomBytes(32)),
      writer: { keyId: newLead.keyId, privateKey: newLead.privateKey }, path: "lead-new.txt", body: "new lead blob", counter: 1, place: "root", kind: "file" });
    const upRes = newSes ? await put(w, newSes, blob1, { extra: { pub: newLead.pub } }) : { status: 0 };
    check(devRes.status === 200 && invRes.status === 200 && upRes.status === 200,
      "933b the new lead's devices, invites and uploads are taken: devices " + devRes.status + ", invites " + invRes.status + ", upload " + upRes.status);

    // 933c: old key's hello, devices, invites, uploads refused, old sessions deleted, sockets closed handed-over
    const wOld = await world();
    const oldSesRes = await helloAs(wOld, wOld.lead);
    const oldSes = oldSesRes.json && oldSesRes.json.session;
    const subOld = oldSes ? await socket(wOld, oldSes) : null;
    const wsOld = subOld ? wsOf(wOld, subOld.socket) : null;
    const newLead2 = keyPair(false);
    const moved2 = await moveLead(wOld, newLead2);
    const oldHello = await helloAs(wOld, wOld.lead);
    const oldDevRes = await devices(wOld, wOld.devs, { signer: wOld.lead });
    const oldInvRes = await invites(wOld, [{ id: hex(16), hash: hex(32) }], [], { signer: wOld.lead });
    const oldBlob = B.seal({ relayTeamId: wOld.rt, epoch: 1, teamKey: wOld.teamKey || (wOld.teamKey = crypto.randomBytes(32)),
      writer: { keyId: wOld.lead.keyId, privateKey: wOld.lead.privateKey }, path: "lead-old.txt", body: "old lead blob", counter: 1, place: "root", kind: "file" });
    const oldUpRes = oldSes ? await put(wOld, oldSes, oldBlob, { extra: { pub: wOld.lead.pub } }) : { status: 0 };
    const oldSesList = oldSes ? await since(wOld, oldSes) : { status: 0 };
    const sockClosed = wsOld && wsOld.closed;
    check(moved2.status === 200 && refused(oldHello, "not-enrolled") && refused(oldDevRes, "bad-signature")
      && refused(oldInvRes, "bad-signature") && (refused(oldUpRes, "removed") || refused(oldUpRes, "no-hello"))
      && refused(oldSesList, "no-hello") && !!sockClosed && sockClosed.code === 4403 && sockClosed.reason === "handed-over",
      "933c the old key's hello, devices, invites, uploads are refused, sessions deleted and socket closed handed-over: hello "
      + (oldHello.json && oldHello.json.error) + ", closed " + (sockClosed ? sockClosed.code + " " + sockClosed.reason : "open"));

    // 933d: move signed by anyone else, replayed, stale, same key, enrolled/removed desk, bad grant or on a gone team is refused
    const wBad = await world();
    const stranger = keyPair(false);
    const newKey = keyPair(false);
    const badSig = await moveLead(wBad, newKey, { signer: stranger });
    const staleT = await moveLead(wBad, newKey, { t: wBad.R.clock.now - 10 * MIN });
    const sameKey = await moveLead(wBad, wBad.lead);
    const enrolledDesk = await moveLead(wBad, wBad.desk);
    // remove desk
    wBad.rev++;
    await devices(wBad, [{ id: wBad.other.keyId, pub: wBad.other.pub, desk: wBad.otherId }]);
    const removedDesk = await moveLead(wBad, wBad.desk);
    const noGrant = await moveLead(wBad, newKey, { grant: null });
    const otherGrant = await moveLead(wBad, newKey, { grant: K.grantFor(stranger.pub, wBad.R.clock.now) });
    // gone team
    const wGone = await world();
    wGone.R.clock.now = 120 * DAY;
    await wGone.R.ring(wGone.rt);
    const onGone = await moveLead(wGone, newKey);
    // valid move then replayed
    // 933o: an unsigned move learns nothing of the team's rows (the test architect's C1 on e700ebb4): one naming an enrolled
    // desk, and one replaying an old t after a move, are both bad-signature, not not-enrolled or replay-rev.
    const unsignedDesk = await moveLead(wBad, wBad.other, { signer: stranger });
    const movedGood = await moveLead(wBad, newKey);
    /* A replay is the current lead's own signature at a t no later than the last move: since C1 the old lead's is bad-signature. */
    const replayed = await moveLead(wBad, stranger, { signer: newKey, t: wBad.R.clock.now });
    const unsignedReplay = await moveLead(wBad, keyPair(false), { signer: stranger, t: wBad.R.clock.now - 1 });
    check(refused(unsignedDesk, "bad-signature") && refused(unsignedReplay, "bad-signature"),
      "933o an unsigned move naming an enrolled desk, and an unsigned replay at an old t, are both bad-signature: desk "
      + unsignedDesk.status + " " + JSON.stringify(unsignedDesk.json || null) + ", replay " + unsignedReplay.status + " "
      + JSON.stringify(unsignedReplay.json || null));
    check(refused(badSig, "bad-signature") && refused(staleT, "nonce-stale") && refused(sameKey, "bad-signature")
      && refused(enrolledDesk, "not-enrolled") && refused(removedDesk, "not-enrolled") && refused(noGrant, "bad-grant")
      && refused(otherGrant, "bad-grant") && refused(onGone, "not-enrolled") && movedGood.status === 200
      && (refused(replayed, "nonce-stale") || refused(replayed, "replay-rev") || refused(replayed, "replay-counter")),
      "933d a move signed by anyone else, replayed, stale, same key, enrolled/removed desk, bad grant or on a gone team is refused: "
      + JSON.stringify({ badSig: badSig.status, staleT: staleT.status, sameKey: sameKey.status, enrolledDesk: enrolledDesk.status,
          removedDesk: removedDesk.status, noGrant: noGrant.status, otherGrant: otherGrant.status, onGone: onGone.status, replayed: replayed.status }));

    // 933e: team's lapse dates are the same after the move
    const wLapse = await world();
    const stBefore = wLapse.R.stores.get(wLapse.rt);
    const teamBefore = stBefore.get("team");
    const lapseBefore = C.lapseOf(teamBefore, wLapse.R.clock.now);
    const newL = keyPair(false);
    const movedL = await moveLead(wLapse, newL);
    const teamAfter = stBefore.get("team");
    const lapseAfter = C.lapseOf(teamAfter, wLapse.R.clock.now);
    check(movedL.status === 200 && lapseBefore.state === lapseAfter.state && lapseBefore.until === lapseAfter.until
      && lapseBefore.readOnly === lapseAfter.readOnly && lapseBefore.swept === lapseAfter.swept,
      "933e the team's lapse dates are the same after the move: before " + JSON.stringify(lapseBefore) + ", after " + JSON.stringify(lapseAfter));

    // 933f: in worker, a refused move counts zero object requests
    const RCount = relayEnv();
    const rtCount = hex(16);
    const leadCount = keyPair(false);
    await call(RCount, "POST", "/relay/v1/teams", { json: createBody(rtCount, leadCount, RCount.clock.now) });
    const newLeadC = keyPair(false);
    const badMoveBody = leadMoveBody(rtCount, leadCount, newLeadC, RCount.clock.now - 10 * MIN);
    const countedBad = await countedCall(W, RCount, "POST", "/relay/v1/t/" + rtCount + "/lead", { json: badMoveBody });
    check(refused(countedBad.r, "nonce-stale") && countedBad.gets === 0,
      "933f in worker, a refused move counts zero object requests: status " + countedBad.r.status + ", gets " + countedBad.gets);

    // 933g: new key at its bound is refused team-count, and old key's place is freed only on success
    const RBound = relayEnv();
    const oldLeadB = keyPair(false);
    const rtB = hex(16);
    await call(RBound, "POST", "/relay/v1/teams", { json: createBody(rtB, oldLeadB, RBound.clock.now) });
    const fullLead = keyPair(false);
    const fillRes = await fill(RBound, fullLead, CAP, RBound.clock.now);
    const moveFull = await call(RBound, "POST", "/relay/v1/t/" + rtB + "/lead", { json: leadMoveBody(rtB, oldLeadB, fullLead, RBound.clock.now) });
    const oldListBefore = leadList(RBound, oldLeadB);
    const fullListBefore = leadList(RBound, fullLead);
    const availLead = keyPair(false);
    await fill(RBound, availLead, CAP - 1, RBound.clock.now);
    const moveAvail = await call(RBound, "POST", "/relay/v1/t/" + rtB + "/lead", { json: leadMoveBody(rtB, oldLeadB, availLead, RBound.clock.now) });
    const oldListAfter = leadList(RBound, oldLeadB);
    const availListAfter = leadList(RBound, availLead);
    check(fillRes.ok && refused(moveFull, "team-count") && oldListBefore.indexOf(rtB) >= 0 && fullListBefore.indexOf(rtB) < 0
      && moveAvail.status === 200 && oldListAfter.indexOf(rtB) < 0 && availListAfter.indexOf(rtB) >= 0,
      "933g the new key at its bound is refused team-count, and the old key's place is freed only on success: full "
      + moveFull.status + ", avail " + moveAvail.status);

    // 933h: K1 leg: after the move, the relay refuses an upload or head signed by the old key
    const wK1 = await world();
    const oldKey = wK1.lead;
    const newK1 = keyPair(false);
    const mvK1 = await moveLead(wK1, newK1);
    const oldH = await helloAs(wK1, oldKey);
    const blobK1 = B.seal({ relayTeamId: wK1.rt, epoch: 1, teamKey: wK1.teamKey || (wK1.teamKey = crypto.randomBytes(32)),
      writer: { keyId: oldKey.keyId, privateKey: oldKey.privateKey }, path: "lead-k1.txt", body: "old key blob", counter: 1, place: "root", kind: "file" });
    const fakeSes = hex(32);
    const upK1 = await put(wK1, fakeSes, blobK1, { extra: { pub: oldKey.pub } });
    check(mvK1.status === 200 && refused(oldH, "not-enrolled") && (refused(upK1, "no-hello") || refused(upK1, "removed")),
      "933h after the move, the relay refuses an upload or head signed by the old key: hello "
      + (oldH.json && oldH.json.error) + ", upload " + (upK1.json && upK1.json.error));

    // 933i: K3 leg: a release that fails after a move frees its place at the old lead's next bound check
    const RK3 = relayEnv();
    const oldK3 = keyPair(false);
    const fillK3 = await fill(RK3, oldK3, CAP, RK3.clock.now);
    const handedRt = fillK3.rts[0];
    const newK3 = keyPair(false);
    const mvK3 = await call(RK3, "POST", "/relay/v1/t/" + handedRt + "/lead", { json: leadMoveBody(handedRt, oldK3, newK3, RK3.clock.now) });
    const oldRow = RK3.stores.get("lead:" + oldK3.keyId).get("lead");
    if (oldRow && oldRow.rts.indexOf(handedRt) < 0) {
      oldRow.rts.push(handedRt);
      RK3.stores.get("lead:" + oldK3.keyId).put("lead", oldRow);
    }
    const newRtK3 = hex(16);
    const nextCreate = await call(RK3, "POST", "/relay/v1/teams", { json: createBody(newRtK3, oldK3, RK3.clock.now) });
    const oldListK3After = leadList(RK3, oldK3);
    check(mvK3.status === 200 && nextCreate.status === 200 && oldListK3After.indexOf(handedRt) < 0 && oldListK3After.indexOf(newRtK3) >= 0,
      "933i a release that fails after a move frees its place at the old lead's next bound check: move "
      + mvK3.status + ", create " + nextCreate.status + ", dead team reaped " + (oldListK3After.indexOf(handedRt) < 0));

    // 933j: plant:lead-move-sig
    const sigLift = await liftCore("plant:lead-move-sig", async () => {
      const wSig = await world();
      const nL = keyPair(false);
      const bad = await moveLead(wSig, nL, { signer: keyPair(false) });
      return bad.status === 200;
    });
    check(sigLift.turned && sigLift.back, "933j lifting plant:lead-move-sig takes a move signed by another key: " + how(sigLift));

    // 933k: plant:lead-desk-refusal
    const deskLift = await liftCore("plant:lead-desk-refusal", async () => {
      const wDsk = await world();
      const deskMove = await moveLead(wDsk, wDsk.desk);
      return deskMove.status === 200;
    });
    check(deskLift.turned && deskLift.back, "933k lifting plant:lead-desk-refusal takes an enrolled desk as the new lead: " + how(deskLift));

    // 933l: plant:worker-lead-bound
    const boundLift = await editWorker(lineLifted("plant:worker-lead-bound"), async mod => {
      const RBnd = relayEnv();
      const lead1 = keyPair(false);
      const rt1 = hex(16);
      await call(RBnd, "POST", "/relay/v1/teams", { json: createBody(rt1, lead1, RBnd.clock.now) });
      const fullL = keyPair(false);
      await fill(RBnd, fullL, CAP, RBnd.clock.now);
      const mv = await countedCall(mod.routeWith(K.ROOTS, env => env.NOW()), RBnd, "POST", "/relay/v1/t/" + rt1 + "/lead",
        { json: leadMoveBody(rt1, lead1, fullL, RBnd.clock.now) });
      return mv.gets > 1 || mv.r.status === 200;
    });
    check(boundLift.turned && boundLift.back, "933l lifting plant:worker-lead-bound wakes the team object for a full lead: " + how(boundLift));

    // 933m: plant:lead-sessions-drop
    const sesDropLift = await liftCore("plant:lead-sessions-drop", async () => {
      const wSes = await world();
      const sRes = await helloAs(wSes, wSes.lead);
      const sToken = sRes.json && sRes.json.session;
      const nL = keyPair(false);
      await moveLead(wSes, nL);
      const still = await since(wSes, sToken);
      return still.status === 200;
    });
    check(sesDropLift.turned && sesDropLift.back, "933m lifting plant:lead-sessions-drop leaves old lead sessions active: " + how(sesDropLift));

    // 933n: plant:held-lead
    const heldLift = await editTeam(lineLifted("plant:held-lead"), async T => {
      const RHld = envAt(T);
      const oldL = keyPair(false);
      const f = await fill(RHld, oldL, CAP, RHld.clock.now);
      const hRt = f.rts[0];
      const nL = keyPair(false);
      await call(RHld, "POST", "/relay/v1/t/" + hRt + "/lead", { json: leadMoveBody(hRt, oldL, nL, RHld.clock.now) });
      const row = RHld.stores.get("lead:" + oldL.keyId).get("lead");
      if (row && row.rts.indexOf(hRt) < 0) { row.rts.push(hRt); RHld.stores.get("lead:" + oldL.keyId).put("lead", row); }
      const nextC = await call(RHld, "POST", "/relay/v1/teams", { json: createBody(hex(16), oldL, RHld.clock.now) });
      return refused(nextC, "team-count");
    });
    check(heldLift.turned && heldLift.back, "933n lifting plant:held-lead prevents dead team reaping on lead bound: " + how(heldLift));

    // 933p: after a genuine K1 to K2 move, a genuine K1-signed move to K3 is refused and the team's lead stays K2
    // (board 931 (7), the test architect's condition 1 of 2026-11-01). The refusal is the move's signature judged under the
    // lead the team has now, so it holds with no line of its own: plant:lead-move-sig is the guard, proved here as 933j proves it.
    const forkMove = async () => {
      const wFk = await world();
      const k2 = keyPair(false), k3 = keyPair(false);
      const toK2 = await moveLead(wFk, k2);
      /* Later than the first move, so only the signer can refuse it; wFk.lead is K1, the key that signs by default. */
      const toK3 = await moveLead(wFk, k3, { t: wFk.R.clock.now + 1000 });
      const lead = wFk.R.stores.get(wFk.rt).get("team").lead;
      return { toK2, toK3, k2, k3, lead };
    };
    const fk = await forkMove();
    check(fk.toK2.status === 200 && refused(fk.toK3, "bad-signature") && fk.lead.keyId === fk.k2.keyId && fk.lead.pub === fk.k2.pub,
      "933p after a genuine K1 to K2 move, a genuine K1-signed move to K3 is refused bad-signature and the team's lead stays K2: K1 to K2 "
      + fk.toK2.status + ", K1 to K3 " + fk.toK3.status + " " + JSON.stringify(fk.toK3.json || null) + ", lead K2 " + (fk.lead.keyId === fk.k2.keyId));
    const forkLift = await liftCore("plant:lead-move-sig", async () => {
      const f = await forkMove();
      return f.toK3.status === 200;
    });
    check(forkLift.turned && forkLift.back, "933q lifting plant:lead-move-sig takes a K1-signed move to K3 after K1 handed to K2: " + how(forkLift));
  }

  /* ---- 1101: the relay core's part of Argon's relay review of 2026-11-01: a devices list read from an older team file (1), an
     older grant and a repeat create (7), and a refused move (3 (2)) ---- */
  {
    const T0R = 1800000000000;
    const how = p => p.detail.split("\n")[0] + ", sha " + (p.back ? "unchanged" : "CHANGED");
    const stOf = w => w.R.stores.get(w.rt);
    const dumpOf = w => JSON.stringify(stOf(w).dump());
    const said = r => (r && r.json && r.json.error) || (r && r.status);
    const guard = async f => { try { return await f(); } catch (e) { return { failed: String(e && e.stack || e) }; } };
    const revokedText = keys => {
      const doc = { kind: "etiuda-revocations", format: 1, serial: 1, keys: keys.slice().sort(), sig: { alg: "ed25519", keyId: K.ROOT.id, value: "" } };
      doc.sig.value = crypto.sign(null, Buffer.from("etiuda-revocations\n" + doc.serial + "\n" + doc.keys.join(","), "utf8"), K.ROOT.privateKey).toString("hex");
      return JSON.stringify(doc);
    };
    /* A devices call naming the team file the list was read from, or none where `from` is undefined. */
    function devicesFrom(w, keys, from, o) {
      const opts = o || {};
      const rev = opts.rev != null ? opts.rev : w.rev + 1, t = w.R.clock.now;
      const body = { keys, rev, t, sig: signHex(w.lead, C.devicesBytes(w.rt, rev, t, keys, from)) };
      if (from !== undefined) body.from = from;
      return call(w.R, "POST", "/relay/v1/t/" + w.rt + "/devices", { json: body }).then(r => { if (r.status === 200) w.rev = rev; return r; });
    }
    /* Two computers of one lead: A reads team file epoch 2 rev 5 and enrols both desks; B, not caught up, reads epoch 1 (or epoch 2
       rev 4) where only `desk` is on, and posts at a rev of its own clock, far above A's. */
    async function behindScene() {
      const R = relayEnv();
      R.clock.now = T0R;
      const w = await world({ R });
      const otherSes = await sessionOf(w, w.other);
      const a1 = await devicesFrom(w, w.devs, { epoch: 2, rev: 5 });
      const roster = () => JSON.stringify([stOf(w).list("dev:"), stOf(w).list("gone:"), stOf(w).get("devrev")]);
      const before = roster();
      const onlyDesk = [w.devs[0]];
      const clockRev = T0R + 1;
      const b1 = await devicesFrom(w, onlyDesk, { epoch: 1, rev: 9 }, { rev: clockRev });
      const b2 = await devicesFrom(w, onlyDesk, { epoch: 2, rev: 4 }, { rev: clockRev + 1 });
      const afterVersioned = roster();
      const b3 = await devicesFrom(w, onlyDesk, undefined, { rev: clockRev + 2 });
      const afterBare = roster();
      const reads = await since(w, otherSes), standing = !sessionRemoved(w, w.other.keyId);
      const a2 = await devicesFrom(w, w.devs, { epoch: 2, rev: 5 });
      const a3 = await devicesFrom(w, onlyDesk, { epoch: 2, rev: 6 });
      const cut = stOf(w).get("dev:" + w.other.keyId) === undefined && stOf(w).get("gone:" + w.other.keyId) !== undefined;
      return {
        behind: a1.status === 200 && refused(b1, "replay-rev") && refused(b2, "replay-rev") && afterVersioned === before,
        bare: refused(b3, "replay-rev") && afterBare === before && reads.status === 200 && standing,
        current: a2.status === 200 && a3.status === 200 && cut,
        detail: JSON.stringify({ a1: said(a1), b1: said(b1), b2: said(b2), b3: said(b3), whole: [afterVersioned === before, afterBare === before],
          reads: said(reads), a2: said(a2), a3: said(a3), cut }),
      };
    }
    /* A paid team on a root grant to T0R + 30 d. An older grant under another key, the grant in force again, and a later grant. */
    async function grantScene() {
      const R = relayEnv();
      R.clock.now = T0R;
      const w = await world({ R });
      const st = stOf(w);
      const before = dumpOf(w);
      const older = await call(R, "POST", "/relay/v1/t/" + w.rt + "/grant", { json: { grant: K.delegatedGrantFor(w.lead.pub, T0R, { fields: { until: T0R + 10 * DAY } }) } });
      const afterOlder = dumpOf(w), keyAfterOlder = st.get("grantKey");
      const again = await call(R, "POST", "/relay/v1/t/" + w.rt + "/grant", { json: { grant: K.grantFor(w.lead.pub, T0R) } });
      const afterAgain = dumpOf(w);
      const later = await call(R, "POST", "/relay/v1/t/" + w.rt + "/grant", { json: { grant: K.delegatedGrantFor(w.lead.pub, T0R, { fields: { until: T0R + 40 * DAY } }) } });
      return {
        older: refused(older, "bad-grant") && afterOlder === before && keyAfterOlder === undefined,
        again: again.status === 200 && afterAgain === before,
        later: later.status === 200 && st.get("team").until === T0R + 40 * DAY && st.get("grantKey") === K.DELEGATE.pub,
        detail: JSON.stringify({ older: said(older), olderSame: afterOlder === before, grantKey: keyAfterOlder === K.DELEGATE.pub ? "delegate" : "root",
          again: said(again), againSame: afterAgain === before, later: said(later) }),
      };
    }
    /* A team on a delegated grant whose key is then revoked takes a root grant that ends earlier, and answers hello again. */
    async function rescueScene() {
      const R = relayEnv();
      R.clock.now = T0R;
      const rt = hex(16), lead = keyPair(false);
      const made = await call(R, "POST", "/relay/v1/teams", { json: createBody(rt, lead, T0R, { grant: K.delegatedGrantFor(lead.pub, T0R) }) });
      R.env.REVOKED = revokedText([K.DELEGATE.pub]);
      const shut = await call(R, "POST", "/relay/v1/t/" + rt + "/hello", { json: {} });
      const renewed = await call(R, "POST", "/relay/v1/t/" + rt + "/grant", { json: { grant: K.grantFor(lead.pub, T0R, { fields: { until: T0R + 20 * DAY } }) } });
      const open = await call(R, "POST", "/relay/v1/t/" + rt + "/hello", { json: {} });
      return { ok: made.status === 200 && refused(shut, "revoked") && renewed.status === 200 && open.status === 200 && R.stores.get(rt).get("grantKey") === undefined,
        detail: JSON.stringify({ made: said(made), shut: said(shut), renewed: said(renewed), open: said(open) }) };
    }
    /* A team handed to a new lead, holding the new lead's team file, made again by the new lead: once under the grant in force, once
       under an older grant of another key. */
    async function repeatScene() {
      const R = relayEnv();
      R.clock.now = T0R;
      const w = await world({ R });
      const next = keyPair(false), t = T0R;
      const bytes = Buffer.from("etiuda-relay-lead\n" + w.rt + "\n" + next.keyId + "\n" + next.pub + "\n" + t, "utf8");
      const moved = await call(R, "POST", "/relay/v1/t/" + w.rt + "/lead", { json: { to: { keyId: next.keyId, pub: next.pub }, t, sig: signHex(w.lead, bytes), grant: K.grantFor(next.pub, t) } });
      w.lead = next;
      const tf = sealAs(w, next, "etiuda-team.json", 1);
      const up = await put(w, await sessionOf(w, next), tf, { extra: { channel: { kind: "relay" } } });
      const st = stOf(w);
      const held = () => JSON.stringify([st.get("team").handoverT, st.get("grantKey")]);
      const before = held();
      const same = await create(w, next, T0R);
      const afterSame = held();
      const older = await call(R, "POST", "/relay/v1/teams", { json: createBody(w.rt, next, T0R, { grant: K.delegatedGrantFor(next.pub, T0R, { fields: { until: T0R + 10 * DAY } }) }) });
      const afterOlder = held();
      return {
        ok: moved.status === 200 && up.status === 200 && st.get("team").handoverT === t
          && same.status === 200 && afterSame === before && older.status === 200 && afterOlder === before,
        detail: JSON.stringify({ handover: said(moved), teamFile: said(up), same: said(same), older: said(older), before, afterSame, afterOlder }),
      };
    }

    const behind = await guard(behindScene);
    check(behind.behind === true && behind.bare === true && behind.current === true, "1101a two computers of one lead: the one not caught up posts a devices"
      + " list read from an older team file (an earlier epoch, or an earlier rev of the same epoch) at a rev of its own clock, and is refused replay-rev; so is"
      + " a list naming no team file once one was named; the roster, the rev and the other desk's session stay whole, and the current list is still taken: "
      + (behind.detail || behind.failed));
    const grants = await guard(grantScene);
    check(grants.older === true && grants.again === true && grants.later === true, "1101b an older grant under another key is refused bad-grant and changes"
      + " nothing, its grant key among it; the grant in force posted again is answered and changes nothing; a later grant still moves the"
      + " team on, its key with it: " + (grants.detail || grants.failed));
    const rescue = await guard(rescueScene);
    check(rescue.ok === true, "1101c a team whose grant key is revoked takes a root grant that ends sooner, and hello is answered again: " + (rescue.detail || rescue.failed));
    const repeat = await guard(repeatScene);
    check(repeat.ok === true, "1101d a repeat create by the lead a handover named keeps the handover's time under the grant in"
      + " force and under an older grant of another key, which leaves the grant key as it was: " + (repeat.detail || repeat.failed));

    const LIFTS = [
      ["a", "devices-behind", "1101a", "a list read from an older team file is taken", async () => (await guard(behindScene)).behind !== true],
      ["b", "devices-unversioned", "1101a", "a list naming no team file is taken once one was named", async () => (await guard(behindScene)).bare !== true],
      ["c", "devices-from-kept", "1101a", "the team file a list was read from is not kept", async () => (await guard(behindScene)).behind !== true],
      ["d", "renew-older", "1101b", "an older grant under another key is taken", async () => (await guard(grantScene)).older !== true],
      ["f", "create-row", "1101d", "a repeat create drops the handover's time", async () => (await guard(repeatScene)).ok !== true],
      ["h", "create-older", "1101d", "a repeat create takes an older grant's key", async () => (await guard(repeatScene)).ok !== true],
    ];
    const base = { "1101a": behind.behind === true && behind.bare === true && behind.current === true,
      "1101b": grants.older === true && grants.again === true && grants.later === true, "1101d": repeat.ok === true };
    for (const [letter, tag, leg, say, turns] of LIFTS) {
      const p = await liftCore("plant:" + tag, turns);
      check(base[leg] && p.turned && p.back, "1102" + letter + " lifting plant:" + tag + " turns " + leg + " red (" + say
        + "), and the product file is never written: " + how(p));
    }
  }

  /* ---- 1160 and 1161: the relay core's second part of Argon's relay review of 2026-11-01: an ended invitation's id and one noisy
     key fill nothing the team shares (6), and a desk taken off gives back its blobs (4) ---- */
  {
    const T0R = 1800000000000, SMALL = 4112;
    const how = p => p.detail.split("\n")[0] + ", sha " + (p.back ? "unchanged" : "CHANGED");
    const stOf = w => w.R.stores.get(w.rt);
    const said = r => (r && r.json && r.json.error) || (r && r.status);
    const guard = async f => { try { return await f(); } catch (e) { return { failed: String(e && e.stack || e) }; } };
    /* Five invitations past their end, each sent 64 wrong tokens: four of them would once have filled the 256 spent challenges. */
    async function endedScene() {
      const R = relayEnv();
      R.clock.now = T0R;
      const w = await world({ R });
      const ids = [];
      for (let n = 0; n < 5; n++) ids.push(hex(16));
      const added = await invites(w, ids.map(id => ({ id, hash: sha(hex(32)), until: T0R + 10 * MIN })), []);
      R.clock.now = T0R + 11 * MIN;
      const answers = {};
      for (const id of ids) for (let i = 0; i < 64; i++) { const a = said(await tokenHello(w, id, "nope-" + i)); answers[a] = (answers[a] || 0) + 1; }
      const spent = stOf(w).list("chu:").length, tries = stOf(w).list("tf:").length;
      const lead = await helloAs(w, w.lead), desk = await helloAs(w, w.desk);
      return {
        ok: added.status === 200 && answers["invite-ended"] === 320 && spent === 0 && tries === 0 && lead.status === 200 && desk.status === 200,
        detail: JSON.stringify({ added: said(added), answers, spent, tries, lead: said(lead), desk: said(desk) }),
      };
    }
    /* The lead and the other desk hold a session each; the noisy desk then asks 300 hellos in each of five windows of five minutes. */
    async function noisyScene() {
      const R = relayEnv();
      R.clock.now = T0R;
      const w = await world({ R });
      const leadSes = await sessionOf(w, w.lead), otherSes = await sessionOf(w, w.other);
      const perWindow = [];
      let fresh = null, last = null;
      for (let win = 0; win < 5; win++) {
        let ok = 0;
        for (let i = 0; i < 300; i++) { const r = await helloAs(w, w.desk); if (r.status === 200) { ok++; last = r.json.session; } }
        perWindow.push(ok);
        if (win === 0) fresh = await helloAs(w, w.lead);
        R.clock.now += C.CHALLENGE_MS + 1;
      }
      const live = stOf(w).list("ses:").filter(([, s]) => s && s.key === w.desk.keyId && !s.inv).length;
      const leadReads = await since(w, leadSes), otherReads = await since(w, otherSes), deskReads = await since(w, last);
      return {
        share: perWindow.every(n => n === C.CHALLENGE_SHARE) && fresh.status === 200,
        sessions: C.SESSION_SHARE === 16 && live === 16 && leadReads.status === 200 && otherReads.status === 200 && deskReads.status === 200,
        detail: JSON.stringify({ perWindow, fresh: said(fresh), live, lead: said(leadReads), other: said(otherReads), desk: said(deskReads) }),
      };
    }
    /* A team capped at four small blobs: the desk holds three, the other desk one, and the lead's upload is refused team-size until
       the desk is taken off. The desk put back sends its file again over the id it held. */
    async function freedScene() {
      const w = await world({ limits: { teamMax: 4 * SMALL } });
      const deskSes = await sessionOf(w, w.desk), otherSes = await sessionOf(w, w.other), leadSes = await sessionOf(w, w.lead);
      const mine = [1, 2, 3].map(n => sealAs(w, w.desk, "desks/" + w.deskId + "/f" + n + ".ec", n));
      const ups = [];
      for (const b of mine) ups.push(said(await put(w, deskSes, b)));
      const theirs = sealAs(w, w.other, "desks/" + w.otherId + "/g.ec", 1);
      ups.push(said(await put(w, otherSes, theirs)));
      const full = await put(w, leadSes, sealAs(w, w.lead, "a.ec", 1));
      const objs = mine.map(b => (stOf(w).get("blob:" + b.id) || {}).obj);
      const off = await devices(w, [w.devs[1]]);
      const st = stOf(w);
      const rows = st.list("blob:").filter(([, m]) => m.writer === w.desk.keyId).length;
      const counts = [st.get("bytes"), st.get("blobs")];
      const room = await put(w, leadSes, sealAs(w, w.lead, "a.ec", 2));
      const back = await devices(w, w.devs);
      const again = await put(w, await sessionOf(w, w.desk), sealAs(w, w.desk, "desks/" + w.deskId + "/f1.ec", 4, { supersedes: mine[0].id }));
      return {
        freed: ups.every(u => u === 200) && refused(full, "team-size") && off.status === 200 && rows === 0 && counts[0] === SMALL && counts[1] === 1
          && objs.every(o => typeof o === "string") && room.status === 200,
        readded: back.status === 200 && again.status === 200,
        detail: JSON.stringify({ ups, full: said(full), off: said(off), rows, counts, room: said(room), back: said(back), again: said(again) }),
      };
    }

    const ended = await guard(endedScene);
    check(ended.ok === true, "1160a five invitations past their end, sent 64 wrong tokens each, are refused invite-ended every time, spend no challenge and"
      + " count no try, and the lead's and a desk's hellos are still issued: " + (ended.detail || ended.failed));
    const noisy = await guard(noisyScene);
    check(noisy.share === true && noisy.sessions === true, "1160b one desk asking 300 hellos in each of five windows of five minutes is issued 64 a window,"
      + " the lead's hello in the first window is issued, the desk keeps its 16 newest sessions, and the lead's, the other desk's and its own newest still"
      + " read: " + (noisy.detail || noisy.failed));
    const freed = await guard(freedScene);
    check(freed.freed === true, "1161a a desk taken off gives back its share at once: its three blobs leave the live rows, the team's bytes and count drop"
      + " to the other desk's one blob, and the lead's upload refused team-size before is taken: " + (freed.detail || freed.failed));
    check(freed.readded === true, "1161b the desk put back sends its file again over the id it held before the removal, and it is taken, since no tombstone"
      + " was kept: " + (freed.detail || freed.failed));

    const LIFTS = [
      ["ended-first", "1160a", "an ended invitation's wrong token spends a challenge and counts a try", async () => (await guard(endedScene)).ok !== true],
      ["challenge-key-share", "1160b", "one desk's hellos fill the spent challenges and the lead's hello is refused", async () => (await guard(noisyScene)).share !== true],
      ["session-share", "1160b", "one desk keeps every session it opens", async () => (await guard(noisyScene)).sessions !== true],
      ["devices-free", "1161a", "a desk taken off keeps its blobs, and the lead's upload stays refused", async () => (await guard(freedScene)).freed !== true],
    ];
    const base = { "1160a": ended.ok === true, "1160b": noisy.share === true && noisy.sessions === true, "1161a": freed.freed === true };
    let n = 0;
    for (const [tag, leg, say, turns] of LIFTS) {
      const p = await liftCore("plant:" + tag, turns);
      check(base[leg] && p.turned && p.back, "1160" + String.fromCharCode(99 + n++) + " lifting plant:" + tag + " turns " + leg + " red (" + say
        + "), and the product file is never written: " + how(p));
    }
  }

  /* ---- 1163: a desk taken off leaves its blobs to the lead for REMOVED_KEEP_MS, counted toward nothing, and they are deleted at
     the first list or upload after it (the test architect's question on relay finding 4) ---- */
  {
    const T0R = 1800000000000, GRACE = 7 * DAY;
    const how = p => p.detail.split("\n")[0] + ", sha " + (p.back ? "unchanged" : "CHANGED");
    const stOf = w => w.R.stores.get(w.rt);
    const said = r => (r && r.json && r.json.error) || (r && r.status);
    const guard = async f => { try { return await f(); } catch (e) { return { failed: String(e && e.stack || e) }; } };
    const idsOf = r => (Array.isArray(r && r.json) ? r.json.map(e => e.meta.id) : []);
    const same = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);
    const inBucket = (w, objs) => objs.map(o => typeof o === "string" && w.R.bucket.objects.has(o));
    /* The desk writes two files and a newer copy of the first, the other desk one file; at T0R the desk is taken off. */
    async function heldWorld() {
      const R = relayEnv();
      R.clock.now = T0R;
      const w = await world({ R });
      const deskSes = await sessionOf(w, w.desk), otherSes = await sessionOf(w, w.other);
      const f1 = sealAs(w, w.desk, "desks/" + w.deskId + "/f1.ec", 1), f2 = sealAs(w, w.desk, "desks/" + w.deskId + "/f2.ec", 2);
      const f1b = sealAs(w, w.desk, "desks/" + w.deskId + "/f1.ec", 3, { supersedes: f1.id });
      const theirs = sealAs(w, w.other, "desks/" + w.otherId + "/g.ec", 1);
      const ups = [];
      for (const [s, b] of [[deskSes, f1], [deskSes, f2], [deskSes, f1b], [otherSes, theirs]]) ups.push(said(await put(w, s, b)));
      const objs = [f2, f1b].map(b => (stOf(w).get("blob:" + b.id) || {}).obj);
      const off = await devices(w, [w.devs[1]]);
      if (!ups.every(u => u === 200) || off.status !== 200) throw new Error("the scene was not set: " + JSON.stringify({ ups, off: said(off) }));
      return { w, f1, f2, f1b, theirs, objs };
    }
    async function leadScene() {
      const h = await heldWorld(), w = h.w;
      w.R.clock.now = T0R + GRACE - MIN;
      const leadSes = await sessionOf(w, w.lead);
      const listed = idsOf(await since(w, leadSes)), paged = idsOf(await since(w, leadSes, 2));
      const got = await getBlob(w, leadSes, h.f1b.id);
      const bytesOk = got.status === 200 && Buffer.from(got.bytes).equals(Buffer.from(h.f1b.ciphertext)) && !!got.meta && got.meta.writer === w.desk.keyId;
      const counts = [stOf(w).get("bytes"), stOf(w).get("blobs")], kept = inBucket(w, h.objs);
      return {
        ok: C.REMOVED_KEEP_MS === GRACE && same(listed, [h.f2.id, h.f1b.id, h.theirs.id]) && same(paged, [h.f1b.id, h.theirs.id]) && bytesOk
          && counts[0] === h.theirs.ciphertext.length && counts[1] === 1 && kept.every(Boolean),
        detail: JSON.stringify({ grace: C.REMOVED_KEEP_MS, listed: listed.length, paged: paged.length, got: said(got), bytesOk, counts, kept }),
      };
    }
    async function otherScene() {
      const h = await heldWorld(), w = h.w;
      w.R.clock.now = T0R + GRACE - MIN;
      const otherSes = await sessionOf(w, w.other);
      const listed = idsOf(await since(w, otherSes)), got = await getBlob(w, otherSes, h.f1b.id);
      return { ok: same(listed, [h.theirs.id]) && refused(got, "missing"), detail: JSON.stringify({ listed: listed.length, got: said(got) }) };
    }
    /* A list inside the grace, then past it a fetch, and the first list or upload. */
    async function pastScene(via) {
      const h = await heldWorld(), w = h.w;
      w.R.clock.now = T0R + GRACE - MIN;
      await since(w, await sessionOf(w, w.lead));
      const keptIn = inBucket(w, h.objs);
      w.R.clock.now = T0R + GRACE + 1;
      const leadSes = await sessionOf(w, w.lead);
      const early = await getBlob(w, leadSes, h.f1b.id), keptOver = inBucket(w, h.objs);
      const moved = via === "list" ? await since(w, leadSes)
        : await put(w, await sessionOf(w, w.other), sealAs(w, w.other, "desks/" + w.otherId + "/h.ec", 2));
      const gone = inBucket(w, h.objs).every(x => !x), rows = stOf(w).list("held:").length;
      const listed = idsOf(await since(w, leadSes)), got = await getBlob(w, leadSes, h.f1b.id);
      return {
        ok: keptIn.every(Boolean) && refused(early, "missing") && keptOver.every(Boolean) && moved.status === 200 && gone && rows === 0
          && listed.indexOf(h.f2.id) < 0 && listed.indexOf(h.f1b.id) < 0 && listed.indexOf(h.theirs.id) > -1 && refused(got, "missing"),
        detail: JSON.stringify({ via, keptIn, early: said(early), keptOver, moved: said(moved), gone, rows, listed: listed.length, got: said(got) }),
      };
    }
    async function pastBoth() {
      const a = await pastScene("list"), b = await pastScene("upload");
      return { ok: a.ok === true && b.ok === true, detail: a.detail + " " + b.detail };
    }
    /* The desk put back inside the grace sends a newer copy of its newest file over the held id. */
    async function readdScene() {
      const h = await heldWorld(), w = h.w;
      w.R.clock.now = T0R + DAY;
      const back = await devices(w, w.devs);
      const again = sealAs(w, w.desk, "desks/" + w.deskId + "/f1.ec", 4, { supersedes: h.f1b.id });
      const up = await put(w, await sessionOf(w, w.desk), again);
      const leadSes = await sessionOf(w, w.lead);
      const listed = idsOf(await since(w, leadSes)), old = await getBlob(w, leadSes, h.f1b.id), oldGone = inBucket(w, [h.objs[1]])[0] === false;
      return {
        ok: back.status === 200 && up.status === 200 && same(listed, [h.f2.id, h.theirs.id, again.id]) && refused(old, "missing") && oldGone,
        detail: JSON.stringify({ back: said(back), up: said(up), listed: listed.length, old: said(old), oldGone }),
      };
    }
    /* Inside the grace the other desk sends a file over the removed desk's held id. */
    async function ownerScene() {
      const h = await heldWorld(), w = h.w;
      w.R.clock.now = T0R + DAY;
      const over = await put(w, await sessionOf(w, w.other), sealAs(w, w.other, "desks/" + w.otherId + "/f1.ec", 2, { supersedes: h.f1b.id }));
      const listed = idsOf(await since(w, await sessionOf(w, w.lead)));
      return { ok: refused(over, "outside-place") && listed.indexOf(h.f1b.id) > -1, detail: JSON.stringify({ over: said(over), listed: listed.length }) };
    }

    const lead = await guard(leadScene);
    check(lead.ok === true, "1163a inside the grace of 7 days the lead lists the removed desk's blobs beside the other desk's, in seq order and from a"
      + " later seq too, and fetches its newest with its bytes, while the team's bytes and count hold the other desk's blob alone and the objects stay: "
      + (lead.detail || lead.failed));
    const other = await guard(otherScene);
    check(other.ok === true, "1163b inside the grace the other desk lists its own blob alone, and its fetch of the removed desk's newest is missing: "
      + (other.detail || other.failed));
    const past = await guard(pastBoth);
    check(past.ok === true, "1163c the removed desk's objects outlast a list inside the grace; past it the lead's fetch is missing at once, and the first"
      + " list, or the first upload, deletes the objects and the held rows, after which the list does not name them: " + (past.detail || past.failed));
    const readd = await guard(readdScene);
    check(readd.ok === true, "1163d the desk put back inside the grace sends a newer copy over its held newest file, the lead then lists the new one and"
      + " not the held one, and the held object is deleted: " + (readd.detail || readd.failed));
    const owner = await guard(ownerScene);
    check(owner.ok === true, "1163e inside the grace the other desk's upload over the removed desk's held file is refused outside-place, and the held"
      + " file stays listed to the lead: " + (owner.detail || owner.failed));

    const LIFTS = [
      ["removed-grace", "1163a", "a desk taken off has its blobs deleted at once", leadScene],
      ["held-lead-only", "1163b", "the other desk lists and fetches the removed desk's blobs", otherScene],
      ["held-expiry", "1163c", "the removed desk's objects outlive the grace", pastBoth],
      ["held-supersede", "1163d", "the held file stays beside the newer copy that supersedes it", readdScene],
      ["held-owner", "1163e", "the other desk supersedes the removed desk's held file", ownerScene],
    ];
    const base = { "1163a": lead.ok === true, "1163b": other.ok === true, "1163c": past.ok === true, "1163d": readd.ok === true, "1163e": owner.ok === true };
    let n = 0;
    for (const [tag, leg, say, scene] of LIFTS) {
      const p = await liftCore("plant:" + tag, async () => (await guard(scene)).ok !== true);
      check(base[leg] && p.turned && p.back, "1163" + String.fromCharCode(102 + n++) + " lifting plant:" + tag + " turns " + leg + " red (" + say
        + "), and the product file is never written: " + how(p));
    }
  }

  /* ---- rv3 and rv7: the relay core's part of Argon's relay review of 2026-11-16, its findings 3 and 7 as the test architect
     reproduced them. rv3: nothing a removed desk sends through an invitation lets go of what the hold keeps for the lead. rv7: an
     invitation holds at most one live row of its own at a time, a new request burying that invitation's earlier withdrawal. ---- */
  {
    const T0V = 1800000000000;
    const stOf = w => w.R.stores.get(w.rt);
    const said = r => (r && r.json && r.json.error) || (r && r.status);
    const guard = async f => { try { return await f(); } catch (e) { return { failed: String(e && e.stack || e) }; } };
    const how = p => p.detail.split("\n")[0] + ", sha " + (p.back ? "unchanged" : "CHANGED");
    const idsOf = r => (Array.isArray(r && r.json) ? r.json.map(e => e.meta.id) : []);
    const askAs = (w, who, place, counter, supersedes) => B.seal({ relayTeamId: w.rt, epoch: 1, teamKey: crypto.randomBytes(32),
      writer: { keyId: who.keyId, privateKey: who.privateKey }, path: "desks/" + place.slice(5) + "/join.json", body: "ask " + counter,
      counter, place, kind: "file", supersedes: supersedes || null });
    const takeBack = (w, who, place, counter, supersedes) => B.seal({ relayTeamId: w.rt, epoch: 1, teamKey: crypto.randomBytes(32),
      writer: { keyId: who.keyId, privateKey: who.privateKey }, path: "desks/" + place.slice(5) + "/join.json", body: "", counter, place,
      kind: "delete", supersedes });
    /* The desk writes two files and is taken off; a minute on the lead registers an invitation and the desk's key takes it. */
    async function removedInvited() {
      const R = relayEnv();
      R.clock.now = T0V;
      const w = await world({ R });
      const deskSes = await sessionOf(w, w.desk), place = "desk:" + w.deskId;
      const f1 = sealAs(w, w.desk, "desks/" + w.deskId + "/f1.ec", 1), f2 = sealAs(w, w.desk, "desks/" + w.deskId + "/f2.ec", 2);
      const ups = [said(await put(w, deskSes, f1)), said(await put(w, deskSes, f2))];
      const objs = [f1, f2].map(b => (stOf(w).get("blob:" + b.id) || {}).obj);
      R.clock.now += MIN;
      const off = await devices(w, [w.devs[1]]);
      R.clock.now += MIN;
      const token = hex(32), id = hex(16);
      const inv = await invites(w, [{ id, hash: sha(token) }], []);
      const hello = await boundHello(w, w.desk, id, token);
      const s = hello.json && hello.json.session;
      if (!ups.every(u => u === 200) || off.status !== 200 || inv.status !== 200 || !s)
        throw new Error("the scene was not set: " + JSON.stringify({ ups, off: said(off), inv: said(inv), hello: said(hello) }));
      return { w, s, place, f1, f2, objs, id };
    }
    /* What the lead holds of the two files: listed, fetched with their bytes, their held rows and objects. */
    async function leadHolds(h) {
      const leadSes = await sessionOf(h.w, h.w.lead);
      const listed = idsOf(await since(h.w, leadSes));
      const got = [];
      for (const b of [h.f1, h.f2]) {
        const g = await getBlob(h.w, leadSes, b.id);
        got.push(g.status === 200 && Buffer.from(g.bytes).equals(Buffer.from(b.ciphertext)) ? "bytes" : said(g));
      }
      const rows = [h.f1, h.f2].map(b => stOf(h.w).get("held:" + b.id) !== undefined);
      const objs = h.objs.map(o => h.w.R.bucket.objects.has(o));
      const all = [h.f1, h.f2].every(b => listed.indexOf(b.id) > -1) && got.every(x => x === "bytes") && rows.every(Boolean) && objs.every(Boolean);
      return { all, listed: [h.f1, h.f2].map(b => listed.indexOf(b.id) > -1), got, rows, objs };
    }
    /* The route the test architect reproduced: a request naming the first held file, its withdrawal, a request naming the second. */
    async function heldScene() {
      const h = await removedInvited(), w = h.w;
      const j1 = askAs(w, w.desk, h.place, 10, h.f1.id);
      const a1 = said(await put(w, h.s, j1, { extra: { pub: w.desk.pub } }));
      w.R.clock.now += 2000;
      const w1 = said(await put(w, h.s, takeBack(w, w.desk, h.place, 11, j1.id)));
      w.R.clock.now += 2000;
      const j2 = askAs(w, w.desk, h.place, 12, h.f2.id);
      const a2 = said(await put(w, h.s, j2, { extra: { pub: w.desk.pub } }));
      const kept = await leadHolds(h);
      return { ok: a1 === 200 && w1 === 200 && a2 === 200 && kept.all, detail: JSON.stringify({ answers: [a1, w1, a2], kept }) };
    }
    /* An honest round on the same invitation names no held file: a request, its withdrawal, a request naming that withdrawal. */
    async function honestScene() {
      const h = await removedInvited(), w = h.w;
      const r1 = askAs(w, w.desk, h.place, 10, null);
      const a1 = said(await put(w, h.s, r1, { extra: { pub: w.desk.pub } }));
      w.R.clock.now += 2000;
      const d1 = takeBack(w, w.desk, h.place, 11, r1.id);
      const b1 = said(await put(w, h.s, d1));
      w.R.clock.now += 2000;
      const r2 = askAs(w, w.desk, h.place, 12, d1.id);
      const a2 = said(await put(w, h.s, r2, { extra: { pub: w.desk.pub } }));
      const leadSes = await sessionOf(w, w.lead);
      const listed = idsOf(await since(w, leadSes));
      const row = stOf(w).get("inv:" + h.id) || {};
      const kept = await leadHolds(h);
      return { ok: a1 === 200 && b1 === 200 && a2 === 200 && listed.indexOf(r2.id) > -1 && row.uploaded === true && kept.all,
        detail: JSON.stringify({ answers: [a1, b1, a2], listed: listed.indexOf(r2.id) > -1, uploaded: row.uploaded === true, kept: kept.all }) };
    }

    const held = await guard(heldScene);
    check(held.ok === true, "rv3a a removed desk's requests through an invitation registered after its removal, naming its held files (and the withdrawal"
      + " between them), are answered as before, and the lead still lists and fetches both held files with their bytes, their rows and objects"
      + " kept: " + (held.detail || held.failed));
    /* The one route left beside the supersedes: an upload through that invitation under the held file's own id. */
    async function sameIdScene() {
      const h = await removedInvited(), w = h.w;
      const again = B.seal({ relayTeamId: w.rt, epoch: 1, teamKey: crypto.randomBytes(32), writer: { keyId: w.desk.keyId, privateKey: w.desk.privateKey },
        path: "desks/" + w.deskId + "/join.json", body: "ask 10", counter: 10, place: h.place, kind: "file", id: h.f1.id });
      const up = await put(w, h.s, again, { extra: { pub: w.desk.pub } });
      const kept = await leadHolds(h);
      return { ok: again.id === h.f1.id && refused(up, "replay-counter") && kept.all, detail: JSON.stringify({ sameId: again.id === h.f1.id, up: said(up), kept: kept.all }) };
    }
    const sameId = await guard(sameIdScene);
    check(sameId.ok === true, "rv3d an upload through that invitation under a held file's own id is refused replay-counter, and the lead still lists and"
      + " fetches both held files: " + (sameId.detail || sameId.failed));
    const honest = await guard(honestScene);
    check(honest.ok === true, "rv3b on that invitation the removed desk's honest round (a request, its withdrawal, a request naming that withdrawal) is"
      + " answered as before, the lead lists the second request, and both held files stay the lead's: " + (honest.detail || honest.failed));

    /* One invitation's key asks and takes back, round after round, each request naming nothing, as only a modified client sends. */
    const ROUNDS = 40;
    async function roundsScene(final) {
      const R = relayEnv();
      R.clock.now = T0V;
      const w = await world({ R });
      const who = keyPair(true), place = "desk:k-" + hex(8), token = hex(32), id = hex(16);
      R.clock.now += 1;
      await invites(w, [{ id, hash: sha(token) }], []);
      const hello = await boundHello(w, who, id, token);
      const s = hello.json && hello.json.session;
      if (!s) throw new Error("no invitation session: " + said(hello));
      const mine = () => stOf(w).list("blob:").filter(([, m]) => m.writer === who.keyId).map(([, m]) => m);
      const before = stOf(w).list("blob:").length;
      let c = 0, answers = new Set(), lastW = null, firstW = null;
      for (let i = 0; i < ROUNDS; i++) {
        const r = askAs(w, who, place, ++c, null);
        answers.add(said(await put(w, s, r, { extra: { pub: who.pub } })));
        R.clock.now += 2000;
        const d = takeBack(w, who, place, ++c, r.id);
        answers.add(said(await put(w, s, d)));
        R.clock.now += 2000;
        if (!firstW) firstW = d.id;
        lastW = d.id;
      }
      let tail = null;
      if (final) {
        const r = askAs(w, who, place, ++c, null);
        answers.add(said(await put(w, s, r, { extra: { pub: who.pub } })));
        tail = r.id;
      }
      const live = mine();
      const leadSes = await sessionOf(w, w.lead);
      const listed = (await since(w, leadSes)).json || [];
      const theirs = listed.filter(e => e.meta && e.meta.writer === who.keyId).map(e => e.meta.id);
      const early = await getBlob(w, leadSes, firstW);
      return { w, who, live: live.length, liveIds: live.map(m => m.id), dels: live.filter(m => m.del).length, added: stOf(w).list("blob:").length - before, counted: stOf(w).get("blobs") === stOf(w).list("blob:").length,
        answers: [...answers], lastW, firstW, tail, theirs, early: said(early) };
    }
    async function roundsOk() {
      const a = await roundsScene(false), b = await roundsScene(true);
      const ok = a.answers.length === 1 && a.answers[0] === 200 && a.live === 1 && a.dels === 1 && a.liveIds[0] === a.lastW && a.added === 1 && a.counted
        && b.answers.length === 1 && b.answers[0] === 200 && b.live === 1 && b.dels === 0 && b.liveIds[0] === b.tail && b.added === 1 && b.counted;
      return { ok, a, b, detail: JSON.stringify({ rounds: ROUNDS, afterRounds: { answers: a.answers, live: a.live, deletions: a.dels, added: a.added, counted: a.counted },
        afterAnotherRequest: { answers: b.answers, live: b.live, deletions: b.dels, added: b.added, counted: b.counted } }) };
    }
    const rounds = await guard(roundsOk);
    check(rounds.ok === true, "rv7a " + ROUNDS + " rounds of a request naming nothing and its withdrawal on one invitation, each answered as before, leave"
      + " that invitation one live row (the last withdrawal), and one more request leaves it one (that request), the team's blob count up by"
      + " one each time: " + (rounds.detail || rounds.failed));
    /* What the lead reads: the same as after an honest client's request naming the withdrawal, which the relay has always buried. */
    async function leadReads() {
      const r = rounds.ok === true ? rounds : await roundsOk();
      const b = r.b;
      const ok = b.theirs.length === 1 && b.theirs[0] === b.tail && b.early === "superseded";
      return { ok, detail: JSON.stringify({ listed: b.theirs.length, isTheRequest: b.theirs[0] === b.tail, earlierWithdrawal: b.early }) };
    }
    const reads = await guard(leadReads);
    check(reads.ok === true, "rv7b after those rounds and a request the lead lists that invitation's request alone, and a fetch of a withdrawal it never"
      + " listed answers superseded, as after an honest request naming its withdrawal: " + (reads.detail || reads.failed));

    const LIFTS = [
      ["rv3c", "invite-held", "rv3a", "a request through an invitation lets go of the removed desk's held file it names", heldScene],
      ["rv7c", "e7-bury-withdrawal", "rv7a", "each withdrawal stays live beside the next request", roundsOk],
    ];
    const base = { rv3a: held.ok === true, rv7a: rounds.ok === true };
    for (const [at, tag, leg, say, scene] of LIFTS) {
      const p = await liftCore("plant:" + tag, async () => (await guard(scene)).ok !== true);
      check(base[leg] && p.turned && p.back, at + " lifting plant:" + tag + " turns " + leg + " red (" + say
        + "), and the product file is never written: " + how(p));
    }
    const heldId = await swapCore(' || store.get("held:" + m.id) !== undefined', "", async () => (await guard(sameIdScene)).ok !== true);
    check(sameId.ok === true && heldId.turned && heldId.back, "rv3e taking the held row out of the upload's id check turns rv3d red (the upload under the"
      + " held id is taken and the lead is served it in place of the held file), and the product file is never written: " + how(heldId));
  }

  /* ---- 1153: the previous release's requests, kept frozen in relay/test/previous/, cut off at the seat rule (the version policy's
     point 2, re-seated for the seat certificate rule). Every step before the hello and every later non-session/lead step answers as
     recorded (with the declared raw-key exemption at step 3 of 2026-11-01-59713def.json); recorded desk/invite hellos are refused
     403 seat-lapsed with nothing stored; and session-needing steps do not run. ---- */
  {
    const DIR = path.join(ROOT, "relay", "test", "previous");
    const PREV = await import(pathToFileURL(path.join(DIR, "replay.mjs")).href);
    const files = fs.readdirSync(DIR).filter(f => /^[0-9]{4}-[0-9]{2}-[0-9]{2}-[0-9a-f]{8}(-[a-z]+)?\.json$/.test(f)).sort();
    /* THE ONE DECLARED EXEMPTION: 59713def's recorder enrolled one desk by its raw public half at step 3 (before the first hello),
       which this relay refuses, and the list is taken whole or not at all, so that team has no desk from there. Every step before
       it answers as recorded; step 3 is refused bad-signature; 2026-11-01-59713def-branch.json covers the enrolled-desk steps. */
    const EXEMPT = { "2026-11-01-59713def.json": { at: 3, status: 403, error: "bad-signature", from: 4,
      why: "the raw-key enrol refused at step 3, so no desk is on the team after it; 2026-11-01-59713def-branch.json covers these steps" } };
    const fixtures = files.map(f => JSON.parse(fs.readFileSync(path.join(DIR, f), "utf8")));
    const freshEnv = () => S.relayEnv({ roots: K.ROOTS });
    const snapStores = R => JSON.stringify([...R.stores.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1)).map(([k, st]) => [k, st.dump()]));
    const isSessionStep = st => !!(st.req && st.req.headers && typeof st.req.headers.authorization === "string" && /\$session\d+\$/.test(st.req.headers.authorization));
    const isHelloStep = st => !!(st.req && st.req.method === "POST" && /\/session$/.test(st.req.path));
    const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
    const sameLeadHello = (got, want) => {
      if (!got || !want || got.status !== 200 || want.status !== 200) return false;
      if (!got.json || !want.json || typeof got.json.session !== "string" || !/^\$session\d+\$$/.test(got.json.session)) return false;
      const g = Object.assign({}, got, { json: Object.assign({}, got.json, { session: want.json.session }) });
      return same(g, want);
    };
    const WANT_CUTOFF = { error: "seat-lapsed", said: B.REASONS["seat-lapsed"] };
    async function replayCutoff(fx, file) {
      const R = freshEnv(), ph = PREV.placeholders(), seen = new Map();
      const leadIds = new Set([fx.keys && fx.keys.lead && fx.keys.lead.keyId, fx.keys && fx.keys.next && fx.keys.next.keyId].filter(Boolean));
      const firstHello = fx.steps.findIndex(st => isHelloStep(st) && st.res && st.res.status === 200 && st.req.body && st.req.body.json && !leadIds.has(st.req.body.json.key));
      const ex = EXEMPT[file];
      const differ = [], refused = [], refusedDiffer = [], notRun = [], beforeMatched = [], afterMatched = [];
      let exemptAtOk = !ex, exemptAfterCount = 0;
      for (let i = 0; i < fx.steps.length; i++) {
        const step = fx.steps[i];
        if (isSessionStep(step)) { notRun.push(i); continue; }
        R.clock.now = step.at;
        const req = ph.into(step.req);
        if (step.sign) req.body.json[step.sign.field] = PREV.signText(fx.keys[step.sign.key].seed, ph.into(step.sign.text));
        const storeBefore = snapStores(R);
        let res;
        try { res = await PREV.send(W, R, req); } catch (e) { differ.push({ step: i, what: step.what, got: "threw " + e.message }); continue; }
        const storeAfter = snapStores(R);
        ph.bindFrom(res);
        const got = ph.out(res);
        const said = {};
        for (const [id, msgs] of Object.entries(PREV.socketsSaid(R, seen))) said[ph.out(id)] = ph.out(msgs);
        const exemptAt = ex && i === ex.at;
        const exemptFrom = ex && i >= ex.from;
        const cutOffHello = isHelloStep(step) && step.res && step.res.status === 200 && step.req.body && step.req.body.json && !leadIds.has(step.req.body.json.key);
        if (exemptAt) {
          exemptAtOk = got.status === ex.status && !!got.json && got.json.error === ex.error && same(said, {});
          if (!exemptAtOk) differ.push({ step: i, what: step.what, got: got.status });
          continue;
        }
        if (cutOffHello && (!exemptFrom || (got.json && got.json.error === "seat-lapsed"))) {
          const okCut = got.status === 403 && same(got.json, WANT_CUTOFF) && got.meta === null && got.lapse === null && got.socket === null && same(said, {}) && storeBefore === storeAfter;
          if (okCut) refused.push(i);
          else { refusedDiffer.push(i); differ.push({ step: i, what: step.what, got: got.status + " " + JSON.stringify(got.json) }); }
          continue;
        }
        if (exemptFrom) { exemptAfterCount++; continue; }
        const leadHello = isHelloStep(step) && step.res && step.res.status === 200 && step.req.body && step.req.body.json && leadIds.has(step.req.body.json.key);
        const okAnswer = (leadHello ? sameLeadHello(got, step.res) : same(got, step.res)) && same(said, step.sent || {});
        if (!okAnswer) differ.push({ step: i, what: step.what, want: step.res, got });
        else if (i < firstHello) beforeMatched.push(i);
        else afterMatched.push(i);
      }
      return {
        ok: differ.length === 0 && refusedDiffer.length === 0 && exemptAtOk && refused.length >= 1 && notRun.length === fx.steps.filter(isSessionStep).length,
        steps: fx.steps.length, firstHello, beforeMatched, afterMatched, refused, refusedDiffer, notRun,
        exemptAtOk, exemptAfterCount, differ,
      };
    }
    const results = [];
    for (let i = 0; i < fixtures.length; i++) results.push(await replayCutoff(fixtures[i], files[i]));
    const asked = new Set();
    for (const fx of fixtures) for (const st of fx.steps) {
      const hit = /^\/relay\/v1\//.test(st.req.path) ? require(path.join(ROOT, "relay", "team.cjs")).routeOf(st.req.method, st.req.path) : null;
      if (hit) asked.add(hit.what + " " + st.req.method);
    }
    const table = ["teams POST", "devices POST", "invites POST", "hello POST", "session POST", "grant POST", "lead POST", "socket GET", "wrap GET",
      "states GET", "since GET", "b GET", "b PUT"];
    const unasked = table.filter(r => !asked.has(r));
    const steps = results.reduce((n, r) => n + r.steps, 0);
    const allOk = results.every(r => r.ok);
    const perFx = results.map((r, i) => files[i] + ": before-hello " + r.beforeMatched.length
      + (EXEMPT[files[i]] ? " (+exempt step " + EXEMPT[files[i]].at + " 403 bad-signature, " + r.exemptAfterCount + " exempt after)" : "")
      + " as recorded, later non-session/lead " + r.afterMatched.length + " as recorded, hellos " + JSON.stringify(r.refused)
      + " refused 403 " + JSON.stringify(WANT_CUTOFF) + " with R.stores dump unchanged, " + r.notRun.length + " session steps not run"
      + (r.differ.length ? ", differ: " + r.differ.slice(0, 3).map(d => "step " + d.step + " (" + d.what + ")").join("; ") : ""));
    check(files.length >= 2 && steps >= 100 && allOk && unasked.length === 0,
      "1153a the previous release's requests, " + steps + " steps over " + files.length + " frozen fixture(s) (" + files.join(", ") + "), answer as recorded before the hello"
      + " (with the declared raw-key exemption at step 3 of 2026-11-01-59713def.json), refuse recorded desk/invite hellos with 403 seat-lapsed and nothing stored"
      + " (R.stores dump identical before/after), answer later non-session/lead steps as recorded, and run no session-needing steps: " + perFx.join("; ")
      + (unasked.length ? ", never asked: " + unasked.join(", ") : ""));
    /* The control: the replay sees a change. With plant:seat-ordinary lifted from a copy of the core, a desk hello with no certificate
       opens instead of refusing seat-lapsed and turns 1153a red; one recorded answer altered before the hello is found at its step alone. */
    const how = p => p.detail.split("\n")[0] + ", sha " + (p.back ? "unchanged" : "CHANGED");
    const controlIdx = files.indexOf("2026-11-01-59713def-branch.json") >= 0 ? files.indexOf("2026-11-01-59713def-branch.json") : 0;
    const control = fixtures[controlIdx], controlFile = files[controlIdx];
    let liftedRedAt = [];
    const lifted = await liftCore("/* plant:seat-ordinary */", async () => {
      const r = await replayCutoff(control, controlFile);
      liftedRedAt = r.refusedDiffer;
      return !r.ok && r.refusedDiffer.length > 0;
    });
    const altered = JSON.parse(JSON.stringify(control || { steps: [] }));
    const firstHelloCtrl = results[controlIdx] ? results[controlIdx].firstHello : 0;
    const at = altered.steps.findIndex((st, i) => i < firstHelloCtrl && st.res && st.res.status === 409);
    if (at >= 0) altered.steps[at].res.status = 404;
    const seen = at >= 0 ? (await replayCutoff(altered, controlFile)).differ.map(d => d.step) : [];
    check(lifted.turned && lifted.back && at >= 0 && seen.length === 1 && seen[0] === at,
      "1153b the replay sees a change: lifting plant:seat-ordinary lets desk hellos open and turns 1153a red at steps " + JSON.stringify(liftedRedAt)
      + ", and one recorded answer altered before the hello is found at its step alone, and the product file is never written: " + how(lifted)
      + ", altered step " + at + " found at " + JSON.stringify(seen));
  }

  /* ---- 1168: an upload reserves its room before the bucket's write, and a fault gives it back and leaves no object (relay triage
     item 8) ---- */
  {
    const SMALL = 4112;
    const objsOf = (w, id) => [...w.R.bucket.objects.keys()].filter(k => k.indexOf(w.rt + "/" + id + "/") === 0);
    const rowsOf = w => { const st = w.R.stores.get(w.rt); return { put: st.list("put:").length, orphan: st.list("orphan:").length }; };
    const sameJ = (a, b) => JSON.stringify(a) === JSON.stringify(b);
    const said = r => (r && r.status === 200 ? 200 : r && r.json && r.json.error ? r.json.error : r ? r.status : null);
    const guarded = async f => { try { return await f(); } catch (e) { return { failed: String(e && e.message) }; } };
    /* Two uploads of the lead's, the first parked at the bucket while the second is judged. Answers the session, both answers, and
       how many objects the second wrote. */
    async function race(w, a, b) {
      const ls = await sessionOf(w, w.lead);
      const gate = w.R.bucket.hold();
      const firstP = put(w, ls, a);
      await gate.parked;
      const second = await put(w, ls, b);
      const wrote = objsOf(w, b.id).length;
      gate.release();
      const first = await firstP;
      return { ls, first, second, wrote };
    }
    /* A team capped at one small blob: the first is taken, the second refused team-size with nothing written, and the room stays
       exact: the bytes are the first's, and the lead's next file over it is taken. */
    async function sizeScene(T) {
      const w = await world({ limits: { teamMax: SMALL }, team: T });
      const a = sealAs(w, w.lead, "a.ec", 1), b = sealAs(w, w.lead, "b.ec", 2);
      const r = await race(w, a, b);
      const bytes = w.R.stores.get(w.rt).get("bytes");
      const next = await put(w, r.ls, sealAs(w, w.lead, "a.ec", 3, { supersedes: a.id }));
      const ok = a.ciphertext.length === SMALL && r.first.status === 200 && refused(r.second, "team-size") && r.wrote === 0 && bytes === SMALL
        && next.status === 200 && w.R.stores.get(w.rt).get("bytes") === SMALL && sameJ(rowsOf(w), { put: 0, orphan: 0 });
      return { ok, detail: JSON.stringify({ first: said(r.first), second: said(r.second), wrote: r.wrote, bytes, next: said(next), rows: rowsOf(w) }) };
    }
    /* A writer with 59 uploads in the minute: the sixtieth in flight is taken, and another beside it refused rate with nothing written. */
    async function rateScene() {
      const w = await world();
      const ls = await sessionOf(w, w.lead);
      let taken = true;
      for (let i = 1; i <= 59; i++) if ((await put(w, ls, sealAs(w, w.lead, "g.ec", i))).status !== 200) taken = false;
      const r = await race(w, sealAs(w, w.lead, "g.ec", 60), sealAs(w, w.lead, "g.ec", 61));
      const stamps = w.R.stores.get(w.rt).get("rate:" + w.lead.keyId);
      const ok = taken && r.first.status === 200 && refused(r.second, "rate") && r.wrote === 0 && Array.isArray(stamps) && stamps.length === 60;
      return { ok, detail: JSON.stringify({ taken, first: said(r.first), second: said(r.second), wrote: r.wrote, stamps: Array.isArray(stamps) ? stamps.length : null }) };
    }
    /* A team one blob short of the count: its count row stands for the blobs, as a team that holds them has it. */
    async function countScene() {
      const w = await world();
      w.R.stores.get(w.rt).put("blobs", C.BLOBS_MAX - 1);
      const r = await race(w, sealAs(w, w.lead, "a.ec", 1), sealAs(w, w.lead, "b.ec", 2));
      const ok = r.first.status === 200 && refused(r.second, "team-size") && r.wrote === 0;
      return { ok, detail: JSON.stringify({ first: said(r.first), second: said(r.second), wrote: r.wrote }) };
    }
    /* On a team capped at one small blob, a write that faults (`how` sets the bucket's fault) answers fault and leaves no object and no
       row, and the same blob then goes up, so the fault held none of the room. */
    async function faultScene(how, T) {
      const w = await world({ limits: { teamMax: SMALL }, team: T });
      const ls = await sessionOf(w, w.lead);
      const b = sealAs(w, w.lead, "a.ec", 1);
      how(w.R.bucket);
      const fault = await put(w, ls, b);
      const left = objsOf(w, b.id).length, rows = rowsOf(w);
      const again = await put(w, ls, b);
      const ok = fault.status === 500 && !!fault.json && fault.json.error === "fault" && left === 0 && sameJ(rows, { put: 0, orphan: 0 })
        && again.status === 200 && objsOf(w, b.id).length === 1;
      return { ok, detail: JSON.stringify({ fault: fault.status, left, rows, again: said(again) }) };
    }
    /* A request that died with its object after the bucket's write: the next prune, a list's, deletes its object and its row, long
       before any sweep, and the same blob then goes up. */
    async function deadScene() {
      const w = await world();
      const ls = await sessionOf(w, w.lead);
      const b = sealAs(w, w.lead, "a.ec", 1);
      const lost = await diedAfterWrite(w, ls, b);
      const before = !!lost && w.R.bucket.objects.has(lost) && rowsOf(w).put === 1;
      const listed = await since(w, ls);
      const gone = !!lost && !w.R.bucket.objects.has(lost) && sameJ(rowsOf(w), { put: 0, orphan: 0 });
      const again = await put(w, ls, b);
      const ok = before && listed.status === 200 && gone && again.status === 200;
      return { ok, detail: JSON.stringify({ before, listed: listed.status, gone, again: said(again) }) };
    }
    /* An upload whose object the bucket has written, its answer not yet back, while a list prunes keeps its object: it is taken, a
       later list prunes again, and it is served. */
    async function flightScene() {
      const w = await world();
      const ls = await sessionOf(w, w.lead);
      const b = sealAs(w, w.lead, "a.ec", 1);
      const bucket = w.R.bucket, real = bucket.put;
      let release = null, landed = null;
      const gate = new Promise(r => { release = r; }), wrote = new Promise(r => { landed = r; });
      bucket.put = async (key, value) => { bucket.objects.set(key, Buffer.from(value)); landed(); await gate; return { key }; };
      const upP = put(w, ls, b);
      await wrote;
      bucket.put = real;
      const mid = await since(w, ls);
      release();
      const up = await upP;
      const after = await since(w, ls);
      const got = await getBlob(w, ls, b.id);
      const ok = mid.status === 200 && up.status === 200 && after.status === 200 && got.status === 200 && objsOf(w, b.id).length === 1;
      return { ok, detail: JSON.stringify({ mid: mid.status, up: said(up), after: after.status, got: said(got), objs: objsOf(w, b.id).length }) };
    }
    const lose = bucket => bucket.losePuts(1), refuse = bucket => bucket.failPuts(1);
    const sized = await guarded(() => sizeScene());
    check(sized.ok === true, "1168a of two uploads that together pass the team's room, the second judged while the first is at the bucket is refused team-size"
      + " before anything is written, the first is taken, the bytes are exactly the first's and the lead's next file over it is taken: " + (sized.detail || sized.failed));
    const rated = await guarded(() => rateScene());
    check(rated.ok === true, "1168b of two uploads beside a writer's 59 in the minute, the second judged while the first is at the bucket is refused rate before"
      + " anything is written, and the first is the sixtieth stamp: " + (rated.detail || rated.failed));
    const counted = await guarded(() => countScene());
    check(counted.ok === true, "1168c of two uploads that together pass the team's blob count, the second judged while the first is at the bucket is refused"
      + " team-size before anything is written, and the first is taken: " + (counted.detail || counted.failed));
    const refusedWrite = await guarded(() => faultScene(refuse));
    check(refusedWrite.ok === true, "1168d a write the bucket refuses answers fault and leaves no object, no put row and no orphan row, and on a team with room for"
      + " one blob the same blob then goes up, so the fault held none of the room: " + (refusedWrite.detail || refusedWrite.failed));
    const lostWrite = await guarded(() => faultScene(lose));
    check(lostWrite.ok === true, "1168e a write the bucket kept whose answer is lost answers fault, its object is deleted and no row stays, and the same blob then"
      + " goes up on a team with room for one: " + (lostWrite.detail || lostWrite.failed));
    const dead = await guarded(() => deadScene());
    check(dead.ok === true, "1168f the object of a request that died with its object after the bucket's write is deleted with its row at the next list's prune,"
      + " not left for the sweep, and the same blob then goes up: " + (dead.detail || dead.failed));
    const flight = await guarded(() => flightScene());
    check(flight.ok === true, "1168g an upload whose object the bucket has written, its answer not yet back, while a list prunes keeps its object: it is taken, a later list prunes again, and it is served: "
      + (flight.detail || flight.failed));

    /* Each guard lifted in a copy turns its leg red, and no product file is written. Skipped where ETIUDA_PLANTS is off. */
    async function editTeamCopy(edit, fn) {
      const digest = sha(fs.readFileSync(PRODUCT.team));
      let turned = false, detail = "plant line absent";
      try {
        const edited = edit(fs.readFileSync(PRODUCT.team, "utf8"));
        if (edited !== null) {
          const dir = copyOf({ "relay/team.cjs": edited, "relay/core.cjs": forwardTo(PRODUCT.core), "shell/relay/blob.cjs": forwardTo(PRODUCT.blob) });
          turned = await fn(require(path.join(dir, "relay", "team.cjs")));
          detail = turned ? "the check lifted" : "the check still held";
        }
      } catch (e) { detail = e && e.stack ? e.stack : String(e); }
      return { turned, back: sha(fs.readFileSync(PRODUCT.team)) === digest, detail };
    }
    const base = { "1168a": sized.ok === true, "1168b": rated.ok === true, "1168c": counted.ok === true, "1168d": refusedWrite.ok === true,
      "1168e": lostWrite.ok === true, "1168f": dead.ok === true, "1168g": flight.ok === true };
    const redOf = s => !s || s.ok !== true;
    const PLANTS = [
      ["core", "reserve-hold", "1168a", async () => redOf(await guarded(() => sizeScene())),
        "1168h lifting plant:reserve-hold turns 1168a red (an upload judged is held against nothing)"],
      ["core", "reserve-bytes", "1168a", async () => redOf(await guarded(() => sizeScene())),
        "1168i lifting plant:reserve-bytes turns 1168a red (the bytes in flight count toward nothing)"],
      ["core", "reserve-rate", "1168b", async () => redOf(await guarded(() => rateScene())),
        "1168j lifting plant:reserve-rate turns 1168b red (the stamps in flight count toward nothing)"],
      ["core", "reserve-count", "1168c", async () => redOf(await guarded(() => countScene())),
        "1168k lifting plant:reserve-count turns 1168c red (the blobs in flight count toward nothing)"],
      ["core", "put-reap", "1168f", async () => redOf(await guarded(() => deadScene())),
        "1168l lifting plant:put-reap turns 1168f red (a dead request's put row waits for the sweep)"],
      ["core", "put-in-flight", "1168g", async () => redOf(await guarded(() => flightScene())),
        "1168m lifting plant:put-in-flight turns 1168g red (a prune takes the object of an upload still at the bucket)"],
      ["team", "put-fault-release", "1168d", async T => redOf(await guarded(() => faultScene(refuse, T))),
        "1168n lifting plant:put-fault-release turns 1168d red (a fault keeps its reservation)"],
      ["team", "put-fault-drop", "1168e", async T => redOf(await guarded(() => faultScene(lose, T))),
        "1168o lifting plant:put-fault-drop turns 1168e red (a fault leaves its object)"],
      ["team", "put-release", "1168a", async T => redOf(await guarded(() => sizeScene(T))),
        "1168p lifting plant:put-release turns 1168a red (a committed upload keeps its reservation)"],
    ];
    /* Each plant's id opens its own line. */
    for (const [where, tag, leg, turns, said] of PLANTS) {
      const line = said + ", and the product file is never written";
      if (PLANTS_OFF) { skip(line); continue; }
      const p = where === "core" ? await liftCore("plant:" + tag, turns) : await editTeamCopy(lineLifted("plant:" + tag), turns);
      check(base[leg] && p.turned && p.back, line + ": " + p.detail.split("\n")[0] + ", sha " + (p.back ? "unchanged" : "CHANGED"));
    }
  }

  /* ---- a4: the standing door (board 980, A4). A desk carrying a seat certificate for a licence the lead registered asks to join
     with no invitation; the relay judges the certificate, keeps the request as a bound invitation's, and cannot read it. ---- */
  {
    const CH = require(path.join(ROOT, "shell", "relay", "channel.cjs"));
    const T0 = Date.UTC(2026, 10, 12, 12);
    const X_SPKI = Buffer.from("302a300506032b656e032100", "hex");
    const said = r => (r && r.json && r.json.error) || (r && r.status);
    const boxPair = () => {
      const p = crypto.generateKeyPairSync("x25519");
      return { pub: p.publicKey.export({ type: "spki", format: "der" }).subarray(X_SPKI.length).toString("hex"), privateKey: p.privateKey };
    };
    const agree = (mine, theirPub) => crypto.diffieHellman({ privateKey: mine.privateKey,
      publicKey: crypto.createPublicKey({ key: Buffer.concat([X_SPKI, Buffer.from(theirPub, "hex")]), format: "der", type: "spki" }) });
    const signBy = (key, bytes) => crypto.sign(null, bytes, key.privateKey).toString("hex");
    /* A certificate as the licence service signs one: under the test root's delegation, which may sign "licence". */
    function certFor(deskPub, ref, now, o) {
      const opts = o || {};
      const c = Object.assign({ kind: "etiuda-seat-certificate", format: 1, licence: ref, desk: deskPub, person: opts.person || hex(32),
        code: "ABCDEFGHJKMNPQRS", issued: now - K.HOUR, until: now + 20 * K.DAY,
        via: opts.via || K.delegationFor(now, { fields: { may: ["licence"] } }) }, opts.fields || {});
      c.sig = { alg: "Ed25519", keyId: opts.keyId || K.DELEGATE.id, value: "" };
      c.sig.value = signBy(opts.signer || K.DELEGATE, C.certBytes(c));
      return c;
    }
    async function doorWorld(o) {
      const R = relayEnv();
      R.clock.now = T0;
      const w = await world({ R });
      w.ref = hex(16);
      if (!(o && o.closed)) w.opened = await doorSet(w, [w.ref]);
      return w;
    }
    function doorSet(w, refs, o) {
      const opts = o || {};
      const t = opts.t != null ? opts.t : w.R.clock.now;
      return call(w.R, "POST", "/relay/v1/t/" + w.rt + "/door", { json: { refs, t, sig: signHex(opts.signer || w.lead, C.doorBytes(w.rt, t, refs)) } });
    }
    async function doorHello(w, key, cert, o) {
      const opts = o || {};
      const n = opts.nonce || await challenge(w);
      const box = opts.box || hex(32);
      const bytes = opts.plain ? C.helloBytes(w.rt, n, key.keyId) : C.doorHelloBytes(w.rt, n, key.keyId, box);
      return call(w.R, "POST", "/relay/v1/t/" + w.rt + "/session", { json: { challenge: n, door: cert, key: key.keyId, pub: key.pub, box,
        sig: signHex(opts.signer || key, bytes) }, from: opts.from });
    }
    const doorRows = w => w.R.stores.get(w.rt).list("inv:").filter(([, v]) => v && v.door === true);
    /* A scene that throws, on a tree without the door, is that leg red and the run goes on. */
    const safe = async fn => { try { return await fn(); } catch (e) { return { ok: false, detail: "threw " + (e && e.message ? e.message : e) }; } };
    const deskOf = w => "k-" + hex(8);

    /* The slot takes a certified desk of the registered licence: a session marked as an invitation's naming its request's id, a
       request bound to the key, and nothing of the certificate kept but a keyed hash of the person. */
    async function takesScene() {
      const w = await doorWorld();
      const k = keyPair(true), cert = certFor(k.pub, w.ref, w.R.clock.now);
      const r = await doorHello(w, k, cert);
      const rows = doorRows(w), row = rows.length === 1 ? rows[0][1] : {};
      const text = dumpText(w);
      const ok = w.opened.status === 200 && w.opened.json.ok === true && r.status === 200 && r.json.invite === true
        && /^[0-9a-f]{32}$/.test(String(r.json.door)) && rows.length === 1 && rows[0][0] === "inv:" + r.json.door && row.key === k.keyId
        && row.spent === true && row.hash === undefined && row.wrap === undefined && text.indexOf(cert.person) < 0 && text.indexOf(cert.code) < 0
        && text.indexOf(cert.sig.value) < 0 && C.doorHelloBytes(w.rt, "n", k.keyId, "b").equals(CH.doorHelloBytes(w.rt, "n", k.keyId, "b"));
      return { ok, detail: JSON.stringify({ opened: said(w.opened), hello: said(r), door: r.json && r.json.door, rows: rows.length }) };
    }
    const taken = await safe(takesScene);
    check(taken.ok, "a4a a desk whose certificate names the licence the lead registered, for its own key, is let in at the door: a session"
      + " marked as an invitation's that names its request's id, the request bound to the key, and nothing of the certificate kept"
      + " but a keyed hash of the person: " + taken.detail);

    /* Every certificate that should not open the door is refused alike, the challenge spent, and nothing is kept. */
    async function refusesScene() {
      const w = await doorWorld();
      const k = keyPair(true), now = w.R.clock.now, other = keyPair(false);
      const cases = {
        forged: certFor(k.pub, w.ref, now, { signer: { privateKey: other.privateKey } }),
        expired: certFor(k.pub, w.ref, now, { fields: { issued: now - 9 * K.DAY, until: now - K.HOUR } }),
        elsewhere: certFor(k.pub, hex(16), now),
        otherKey: certFor(keyPair(true).pub, w.ref, now),
        notLicence: certFor(k.pub, w.ref, now, { via: K.delegationFor(now) }),
        rootless: certFor(k.pub, w.ref, now, { via: K.delegationFor(now, { fields: { may: ["licence"] }, signer: { id: K.ROOT.id, privateKey: other.privateKey } }) }),
        tooLong: certFor(k.pub, w.ref, now, { fields: { until: now - K.HOUR + 31 * K.DAY } }),
        ahead: certFor(k.pub, w.ref, now, { fields: { issued: now + 6 * MIN, until: now + 10 * K.DAY } }),
        huge: certFor(k.pub, w.ref, now, { via: K.delegationFor(now, { fields: { may: ["licence", "x".repeat(5000)] } }) }),
      };
      const got = {};
      for (const [name, cert] of Object.entries(cases)) got[name] = await doorHello(w, k, cert);
      const ordinary = await doorHello(w, k, certFor(k.pub, w.ref, now), { plain: true });
      const alike = Object.values(got).every(r => refused(r, "not-enrolled"));
      const spent = w.R.stores.get(w.rt).list("chu:").filter(([, v]) => v && v.door === true).length;
      const ok = alike && refused(ordinary, "bad-signature") && doorRows(w).length === 0 && spent === Object.keys(cases).length;
      return { ok, detail: JSON.stringify(Object.assign({}, ...Object.entries(got).map(([n, r]) => ({ [n]: said(r) })), { ordinary: said(ordinary), spent })) };
    }
    const refusesAll = await safe(refusesScene);
    check(refusesAll.ok, "a4b a forged certificate, an expired one, another licence's, one for another key, one whose delegation may not"
      + " sign licences or is not the root's, one running past 30 days, one issued ahead of the clock and one past the size cap are each"
      + " refused not-enrolled, alike, the challenge spent and nothing kept; an ordinary hello's signature opens no door: " + refusesAll.detail);

    /* A team whose lead registered no licence, or closed its door, takes no certificate at all. */
    async function closedScene() {
      const w = await doorWorld({ closed: true });
      const k = keyPair(true);
      const none = await doorHello(w, k, certFor(k.pub, w.ref, w.R.clock.now));
      const opened = await doorSet(w, [w.ref]);
      w.R.clock.now += 1;
      const shut = await doorSet(w, []);
      const after = await doorHello(w, k, certFor(k.pub, w.ref, w.R.clock.now));
      const ok = refused(none, "not-enrolled") && opened.status === 200 && shut.status === 200 && refused(after, "not-enrolled") && doorRows(w).length === 0;
      return { ok, detail: JSON.stringify({ none: said(none), opened: said(opened), shut: said(shut), after: said(after) }) };
    }
    const closed = await safe(closedScene);
    check(closed.ok, "a4c a team whose lead registered no licence refuses a good certificate not-enrolled, and so does one whose lead closed"
      + " its door with an empty list: " + closed.detail);

    /* The lead's registration: signed by the lead, fresh, later than the last, at most DOOR_REFS_MAX references. */
    async function registerScene() {
      const w = await doorWorld();
      const now = w.R.clock.now;
      const forged = await doorSet(w, [hex(16)], { signer: w.desk, t: now + 1 });
      const older = await doorSet(w, [hex(16)], { t: now });
      const stale = await doorSet(w, [hex(16)], { t: now - 6 * MIN });
      const many = await doorSet(w, Array.from({ length: C.DOOR_REFS_MAX + 1 }, () => hex(16)), { t: now + 2 });
      const twice = await doorSet(w, [w.ref, w.ref], { t: now + 3 });
      const held = w.R.stores.get(w.rt).get("door");
      const ok = refused(forged, "bad-signature") && refused(older, "replay-rev") && refused(stale, "nonce-stale") && refused(many, "team-size")
        && refused(twice, "bad-signature") && !!held && JSON.stringify(held.refs) === JSON.stringify([w.ref]);
      return { ok, detail: JSON.stringify({ forged: said(forged), older: said(older), stale: said(stale), many: said(many), twice: said(twice) }) };
    }
    const register = await safe(registerScene);
    check(register.ok, "a4d the door's licences are set only by the lead's signature, fresh and later than the last, at most "
      + C.DOOR_REFS_MAX + " and none twice; a desk's signature, a replay, a stale call and a list past the cap change nothing: " + register.detail);

    /* The slot's own bounds: three requests a person, sixteen new ones an hour, sixty-four held from keys not enrolled. */
    async function personScene() {
      const w = await doorWorld();
      const person = hex(32), got = [];
      for (let i = 0; i < C.DOOR_PER_PERSON + 1; i++) {
        const k = keyPair(true);
        got.push(await doorHello(w, k, certFor(k.pub, w.ref, w.R.clock.now, { person })));
      }
      const k = keyPair(true), another = await doorHello(w, k, certFor(k.pub, w.ref, w.R.clock.now));
      const ok = got.slice(0, C.DOOR_PER_PERSON).every(r => r.status === 200) && refused(got[C.DOOR_PER_PERSON], "door-full") && another.status === 200;
      return { ok, detail: got.map(said).join(",") + " another " + said(another) };
    }
    async function rateScene() {
      const w = await doorWorld();
      const got = [];
      for (let i = 0; i < C.DOOR_RATE_MAX + 1; i++) {
        const k = keyPair(true);
        got.push(await doorHello(w, k, certFor(k.pub, w.ref, w.R.clock.now)));
      }
      w.R.clock.now += C.DOOR_RATE_MS;
      const k = keyPair(true), later = await doorHello(w, k, certFor(k.pub, w.ref, w.R.clock.now));
      const ok = got.slice(0, C.DOOR_RATE_MAX).every(r => r.status === 200) && refused(got[C.DOOR_RATE_MAX], "door-full") && later.status === 200;
      return { ok, detail: "the " + (C.DOOR_RATE_MAX + 1) + "th " + said(got[C.DOOR_RATE_MAX]) + ", an hour on " + said(later) };
    }
    /* The cap holds requests sent up, which the lead is served: sixty-four over four hours fill it and the next knock is refused. */
    async function liveScene() {
      const w = await doorWorld();
      let taken = 0;
      for (let i = 0; i < C.DOOR_LIVE_MAX; i++) {
        if (i > 0 && i % C.DOOR_RATE_MAX === 0) w.R.clock.now += C.DOOR_RATE_MS;
        if ((await upAtDoor(w)).ok) taken++;
      }
      w.R.clock.now += C.DOOR_RATE_MS;
      const k = keyPair(true), last = await doorHello(w, k, certFor(k.pub, w.ref, w.R.clock.now));
      const ok = taken === C.DOOR_LIVE_MAX && refused(last, "door-full");
      return { ok, detail: "sent up " + taken + ", then " + said(last) };
    }
    /* Knocks that never send their request up hold no slot past the door's rate window from the knock: sixty-four certified keys
       knocking over four hours, none sending, leave the next person's knock taken once the window has passed. */
    async function unsentSlotsScene() {
      const w = await doorWorld();
      let taken = 0;
      for (let i = 0; i < C.DOOR_LIVE_MAX; i++) {
        if (i > 0 && i % C.DOOR_RATE_MAX === 0) w.R.clock.now += C.DOOR_RATE_MS;
        const k = keyPair(true);
        if ((await doorHello(w, k, certFor(k.pub, w.ref, w.R.clock.now))).status === 200) taken++;
      }
      w.R.clock.now += C.DOOR_RATE_MS;
      const k = keyPair(true), next = await doorHello(w, k, certFor(k.pub, w.ref, w.R.clock.now));
      const ok = taken === C.DOOR_LIVE_MAX && next.status === 200;
      return { ok, detail: "knocked " + taken + ", none sent up, the next " + said(next) };
    }
    /* One person cannot fill the door through freshly certified keys: knocking from three new keys each hour for eight hours and
       sending nothing, then sending every request up late on the session each key's knock resumes, has three taken and the rest
       refused door-full, as a fresh knock past the person's three would be; another person still knocks. */
    /* A knock that sends nothing yet, and its request sent later on the session the same key's knock resumes. */
    async function knockOnly(w, person, from) {
      const k = keyPair(true), deskBox = boxPair(), leadBox = boxPair();
      const r = await doorHello(w, k, certFor(k.pub, w.ref, w.R.clock.now, person ? { person } : undefined), { box: deskBox.pub, from });
      return { k, deskBox, leadBox, place: deskOf(w), person, from, ok: r.status === 200 };
    }
    async function sendLate(w, a) {
      const again = await doorHello(w, a.k, certFor(a.k.pub, w.ref, w.R.clock.now, a.person ? { person: a.person } : undefined), { box: a.deskBox.pub, from: a.from });
      if (again.status !== 200) return again;
      const sealKey = CH.doorSealKey(agree(a.deskBox, a.leadBox.pub), { rt: w.rt, leadKeyId: w.lead.keyId, leadBox: a.leadBox.pub, deskKeyId: a.k.keyId, deskBox: a.deskBox.pub });
      const ask = B.seal({ relayTeamId: w.rt, epoch: 1, teamKey: sealKey, writer: { keyId: a.k.keyId, privateKey: a.k.privateKey },
        path: "desks/" + a.place + "/join.json", body: JSON.stringify({ marker: "Late" + hex(4) }), counter: 1, place: "desk:" + a.place, kind: "file" });
      return put(w, again.json.session, ask, { extra: { pub: a.k.pub } });
    }
    async function personKeysScene() {
      const w = await doorWorld();
      const person = hex(32), knocks = [];
      for (let h = 0; h < 8; h++) {
        for (let i = 0; i < C.DOOR_PER_PERSON; i++) {
          const k = keyPair(true), deskBox = boxPair(), leadBox = boxPair();
          const r = await doorHello(w, k, certFor(k.pub, w.ref, w.R.clock.now, { person }), { box: deskBox.pub });
          if (r.status === 200) knocks.push({ k, deskBox, leadBox, place: deskOf(w) });
        }
        w.R.clock.now += C.DOOR_RATE_MS + 1;
      }
      const sent = [];
      for (const a of knocks) {
        const again = await doorHello(w, a.k, certFor(a.k.pub, w.ref, w.R.clock.now, { person }), { box: a.deskBox.pub });
        const sealKey = CH.doorSealKey(agree(a.deskBox, a.leadBox.pub), { rt: w.rt, leadKeyId: w.lead.keyId, leadBox: a.leadBox.pub, deskKeyId: a.k.keyId, deskBox: a.deskBox.pub });
        const ask = B.seal({ relayTeamId: w.rt, epoch: 1, teamKey: sealKey, writer: { keyId: a.k.keyId, privateKey: a.k.privateKey },
          path: "desks/" + a.place + "/join.json", body: JSON.stringify({ marker: "Late" + hex(4) }), counter: 1, place: "desk:" + a.place, kind: "file" });
        sent.push(again.status === 200 ? await put(w, again.json.session, ask, { extra: { pub: a.k.pub } }) : again);
      }
      const k = keyPair(true), other = await doorHello(w, k, certFor(k.pub, w.ref, w.R.clock.now));
      const taken = sent.filter(r => r.status === 200).length;
      const ok = knocks.length === 8 * C.DOOR_PER_PERSON && taken === C.DOOR_PER_PERSON
        && sent.filter(r => r.status !== 200).every(r => refused(r, "door-full")) && other.status === 200;
      return { ok, detail: JSON.stringify({ knocked: knocks.length, sentUp: taken, refused: sent.filter(r => refused(r, "door-full")).length, other: said(other) }) };
    }
    /* One address holds at most DOOR_PER_ADDRESS unsent requests: people knocking from two IPv6 addresses of one /64 and sending
       nothing have that many taken and the next refused door-full, while another address is taken; once those requests are sent up,
       which the lead is served, the address knocks again. */
    async function addressScene() {
      const w = await doorWorld();
      const here = ["2001:db8:1:2::a", "2001:DB8:1:2:ffff::1"], knocked = [];
      let taken = 0;
      for (let i = 0; i < C.DOOR_PER_ADDRESS; i++) {
        const a = await knockOnly(w, undefined, here[i % 2]);
        if (a.ok) { taken++; knocked.push(a); }
      }
      const k = keyPair(true), over = await doorHello(w, k, certFor(k.pub, w.ref, w.R.clock.now), { from: here[0] });
      const k2 = keyPair(true), other = await doorHello(w, k2, certFor(k2.pub, w.ref, w.R.clock.now), { from: "198.51.100.9" });
      let sent = 0;
      for (const a of knocked) if ((await sendLate(w, a)).status === 200) sent++;
      const k3 = keyPair(true), again = await doorHello(w, k3, certFor(k3.pub, w.ref, w.R.clock.now), { from: here[1] });
      const ok = taken === C.DOOR_PER_ADDRESS && refused(over, "door-full") && other.status === 200 && sent === C.DOOR_PER_ADDRESS && again.status === 200;
      return { ok, detail: JSON.stringify({ taken, over: said(over), other: said(other), sent, again: said(again) }) };
    }
    /* An office behind one address can all wait: forty colleagues knocking from one address over three hours, each sending its request
       up, are all held at the door, inside the door's sixty-four and three a person. */
    async function officeScene() {
      const w = await doorWorld();
      let waiting = 0;
      for (let i = 0; i < 40; i++) {
        if (i > 0 && i % C.DOOR_RATE_MAX === 0) w.R.clock.now += C.DOOR_RATE_MS;
        if ((await upAtDoor(w, undefined, "203.0.113.20")).ok) waiting++;
      }
      const held = doorRows(w).filter(([, v]) => v.uploaded === true).length;
      const ok = waiting === 40 && held === 40;
      return { ok, detail: JSON.stringify({ waiting, held }) };
    }
    /* Unsent requests cannot be kept and sent in a burst: forty-eight people knocking over three hours and sending nothing, then all
       sending late in one hour, have DOOR_RATE_MAX taken and the rest refused door-full, each late send counted as a knock. */
    async function lateBurstScene() {
      const w = await doorWorld();
      const kept = [];
      for (let h = 0; h < 3; h++) {
        for (let i = 0; i < C.DOOR_RATE_MAX; i++) { const a = await knockOnly(w); if (a.ok) kept.push(a); }
        w.R.clock.now += C.DOOR_RATE_MS;
      }
      const sent = [];
      for (const a of kept) sent.push(await sendLate(w, a));
      const taken = sent.filter(r => r.status === 200).length, rated = sent.filter(r => refused(r, "door-full")).length;
      const ok = kept.length === 3 * C.DOOR_RATE_MAX && taken === C.DOOR_RATE_MAX && rated === kept.length - C.DOOR_RATE_MAX;
      return { ok, detail: JSON.stringify({ kept: kept.length, taken, rated }) };
    }
    async function tryScene() {
      const w = await doorWorld();
      const k = keyPair(true), bad = certFor(k.pub, hex(16), w.R.clock.now), got = [];
      for (let i = 0; i < C.DOOR_TRY_SHARE + 1; i++) got.push(await doorHello(w, k, bad));
      const desk = await helloAs(w, w.desk);
      const ok = got.slice(0, C.DOOR_TRY_SHARE).every(r => refused(r, "not-enrolled")) && refused(got[C.DOOR_TRY_SHARE], "rate") && desk.status === 200;
      return { ok, detail: "the " + (C.DOOR_TRY_SHARE + 1) + "th refused hello " + said(got[C.DOOR_TRY_SHARE]) + ", an enrolled desk's hello " + said(desk) };
    }
    const person = await safe(personScene), rated = await safe(rateScene), live = await safe(liveScene), tries = await safe(tryScene);
    check(person.ok, "a4e a person holds at most " + C.DOOR_PER_PERSON + " requests at the door, the next refused door-full, and another"
      + " person still asks: " + person.detail);
    check(rated.ok, "a4f a team takes at most " + C.DOOR_RATE_MAX + " new door requests in an hour, the next refused door-full, and one an hour"
      + " later is taken: " + rated.detail);
    check(live.ok, "a4g a team holds at most " + C.DOOR_LIVE_MAX + " door requests from keys it has not enrolled, the next refused"
      + " door-full: " + live.detail);
    const unsentSlots = await safe(unsentSlotsScene), personKeys = await safe(personKeysScene), oneAddress = await safe(addressScene);
    const office = await safe(officeScene), lateBurst = await safe(lateBurstScene);
    check(unsentSlots.ok, "a4g2 " + C.DOOR_LIVE_MAX + " knocks over four hours that never send their request up hold no slot past the door's"
      + " rate window, so the next person's knock is taken: " + unsentSlots.detail);
    check(personKeys.ok, "a4g3 one person knocking from fresh keys hour after hour and sending every request up late has " + C.DOOR_PER_PERSON
      + " taken and the rest refused door-full, and another person still knocks: " + personKeys.detail);
    check(oneAddress.ok, "a4g4 one address, IPv6 counted by its /64, holds at most " + C.DOOR_PER_ADDRESS + " unsent requests, the next refused"
      + " door-full while another address is taken, and knocks again once those are sent up: " + oneAddress.detail);
    check(office.ok, "a4g5 forty colleagues behind one address knock and send, and all forty wait at the door: " + office.detail);
    check(lateBurst.ok, "a4g6 unsent requests kept over three hours and sent late in one hour have " + C.DOOR_RATE_MAX + " taken and the rest"
      + " refused door-full: " + lateBurst.detail);
    check(tries.ok, "a4h refused door hellos hold at most " + C.DOOR_TRY_SHARE + " of the team's challenges, the next refused rate, while"
      + " an enrolled desk still opens its session: " + tries.detail);

    /* The request: sealed to the lead's box, read by nobody else, the session reading the answer alone, the lead's yes enrolling it. */
    async function requestScene() {
      const w = await doorWorld();
      const lead = await sessionOf(w, w.lead);
      const teamFile = sealAs(w, w.lead, "etiuda-team.json", 1, { epoch: 2 });
      const upLead = await put(w, lead, teamFile);
      const leadBox = boxPair(), deskBox = boxPair(), k = keyPair(true), place = deskOf(w);
      const hello = await doorHello(w, k, certFor(k.pub, w.ref, w.R.clock.now), { box: deskBox.pub });
      const s = hello.json && hello.json.session, id = hello.json && hello.json.door;
      const listed = await since(w, s), fetched = await getBlob(w, s, teamFile.id), heard = await socket(w, s);
      const f = { rt: w.rt, leadKeyId: w.lead.keyId, leadBox: leadBox.pub, deskKeyId: k.keyId, deskBox: deskBox.pub };
      const sealKey = CH.doorSealKey(agree(deskBox, leadBox.pub), f);
      const marker = "JoinRequest" + hex(6);
      const ask = B.seal({ relayTeamId: w.rt, epoch: 1, teamKey: sealKey, writer: { keyId: k.keyId, privateKey: k.privateKey },
        path: "desks/" + place + "/join.json", body: JSON.stringify({ marker }), counter: 1, place: "desk:" + place, kind: "file" });
      const up = await put(w, s, ask, { extra: { pub: k.pub, box: hex(32) } });
      const second = await put(w, s, B.seal({ relayTeamId: w.rt, epoch: 1, teamKey: sealKey, writer: { keyId: k.keyId, privateKey: k.privateKey },
        path: "desks/" + place + "/join.json", body: "again", counter: 2, place: "desk:" + place, kind: "file" }), { extra: { pub: k.pub } });
      const seen = await getBlob(w, lead, ask.id);
      const m = seen.meta || {};
      const leadKey = CH.doorSealKey(agree(leadBox, String(m.box)), Object.assign({}, f, { deskBox: String(m.box) }));
      let opened = null;
      try {
        const ct = seen.bytes, d = crypto.createDecipheriv("aes-256-gcm", leadKey, Buffer.from(m.nonce, "hex"), { authTagLength: B.TAG_BYTES });
        d.setAAD(B.aadOf({ relayTeamId: w.rt, epoch: m.epoch, id: m.id, supersedes: m.supersedes, writerKeyId: m.writer, counter: m.counter }));
        d.setAuthTag(ct.subarray(ct.length - B.TAG_BYTES));
        opened = B.unframe(Buffer.concat([d.update(ct.subarray(0, ct.length - B.TAG_BYTES)), d.final()]));
      } catch { opened = null; }
      const swapped = CH.doorSealKey(agree(leadBox, boxPair().pub), Object.assign({}, f, { deskBox: boxPair().pub }));
      const objects = [...w.R.bucket.objects.values()].map(b => b.toString("latin1")).join("");
      const blind = dumpText(w).indexOf(marker) < 0 && objects.indexOf(marker) < 0;
      const answer = B.seal({ relayTeamId: w.rt, epoch: 2, teamKey: crypto.randomBytes(32), writer: { keyId: w.lead.keyId, privateKey: w.lead.privateKey },
        path: "join-answer.json", body: "joined", counter: 2, place: null, kind: "file", id });
      answer.place = "answer:" + id;
      const posted = await put(w, lead, answer);
      const again = await helloAs(w, k);
      const read = await getBlob(w, again.json && again.json.session, id);
      const yes = await devices(w, w.devs.concat([{ id: k.keyId, pub: k.pub, desk: place }]));
      const own = await helloAs(w, k);
      const ok = upLead.status === 200 && hello.status === 200 && refused(listed, "not-enrolled") && refused(fetched, "not-enrolled")
        && refused(heard, "not-enrolled") && up.status === 200 && refused(second, "token-spent") && seen.status === 200 && m.box === deskBox.pub
        && m.pub === k.pub && !!opened && opened.path === "desks/" + place + "/join.json" && JSON.parse(opened.body).marker === marker
        && !!swapped && !swapped.equals(sealKey) && blind && posted.status === 200 && again.status === 200 && again.json.door === id
        && read.status === 200 && read.meta.place === "answer:" + id && yes.status === 200 && own.status === 200 && own.json.invite === undefined;
      return { ok, detail: JSON.stringify({ lead: said(upLead), hello: said(hello), listed: said(listed), fetched: said(fetched), up: said(up),
        second: said(second), box: m.box === deskBox.pub, opened: !!opened, blind, answer: said(read), yes: said(yes), own: own.json && own.json.invite }) };
    }
    const request = await safe(requestScene);
    check(request.ok, "a4i the door's request is sealed to the lead's box: before and after its one upload the session reads nothing of the"
      + " team, the request goes at epoch 1 on a team at epoch 2, a second is token-spent, the lead reads the desk's box beside it and"
      + " opens it, a box swapped on the way makes another key, the relay's rows and bucket never hold its text, the desk reads the lead's"
      + " answer by the id its session named, and the lead's yes makes it a device: " + request.detail);

    /* A removed desk stays removed: its key is refused at the door whatever its certificate, and its request's sessions end. */
    async function removedScene() {
      const w = await doorWorld();
      const k = keyPair(true), place = deskOf(w);
      const hello = await doorHello(w, k, certFor(k.pub, w.ref, w.R.clock.now));
      await devices(w, w.devs.concat([{ id: k.keyId, pub: k.pub, desk: place }]));
      const off = await devices(w, w.devs);
      const back = await doorHello(w, k, certFor(k.pub, w.ref, w.R.clock.now));
      const stillDoor = await since(w, hello.json && hello.json.session);
      const ok = hello.status === 200 && off.status === 200 && refused(back, "removed") && stillDoor.status >= 400;
      return { ok, detail: JSON.stringify({ hello: said(hello), off: said(off), back: said(back), old: said(stillDoor) }) };
    }
    const removed = await safe(removedScene);
    check(removed.ok, "a4j a desk the lead took off is refused removed at the door with a good certificate, and its old door session reads"
      + " nothing: only an invitation registered after the removal takes that key again: " + removed.detail);

    /* The test architect's F1 (record 3a3ac7a27): removals and devices are kept by the k- id, so a removed desk naming itself by its
       raw public half must not pass by its removal and open a request. Nor does any desk knock by that form. */
    async function rawIdScene() {
      const w = await doorWorld();
      const k = keyPair(true), place = deskOf(w);
      const hello = await doorHello(w, k, certFor(k.pub, w.ref, w.R.clock.now));
      await devices(w, w.devs.concat([{ id: k.keyId, pub: k.pub, desk: place }]));
      const off = await devices(w, w.devs);
      const before = doorRows(w).length;
      const back = await doorHello(w, { keyId: k.pub, pub: k.pub, privateKey: k.privateKey }, certFor(k.pub, w.ref, w.R.clock.now));
      const f = keyPair(true), other = await doorHello(w, { keyId: f.pub, pub: f.pub, privateKey: f.privateKey }, certFor(f.pub, w.ref, w.R.clock.now));
      const ok = hello.status === 200 && off.status === 200 && back.status !== 200 && other.status !== 200 && doorRows(w).length === before;
      return { ok, detail: JSON.stringify({ hello: said(hello), off: said(off), back: said(back), other: said(other), rows: [before, doorRows(w).length] }) };
    }
    const rawId = await safe(rawIdScene);
    check(rawId.ok, "a4n a desk knocks at the door by its k- id alone: the removed desk naming itself by its raw public half is refused and"
      + " opens no request, and so is any desk by that form: " + rawId.detail);

    /* The test architect's F2: a request the lead drops leaves no spent marker, and its key and person stay held against the door
       for the door's rate window from the drop (his re-tune: not the 30-day keep), so a drop frees neither to knock again at once;
       past the window nothing of it stays and the person's desk is taken again, as one the lead admitted after the drop would be. */
    async function dropScene() {
      const w = await doorWorld();
      const person = hex(32), store = w.R.stores.get(w.rt), k1 = keyPair(true);
      const first = await doorHello(w, k1, certFor(k1.pub, w.ref, w.R.clock.now, { person }));
      const id = first.json && first.json.door;
      w.R.clock.now += 1000;
      const dropped = await invites(w, [], [id]);
      const marker = store.get("sp:" + id);
      const again = await doorHello(w, k1, certFor(k1.pub, w.ref, w.R.clock.now, { person }));
      const got = [];
      for (let i = 0; i < 4; i++) { const k = keyPair(true); got.push(await doorHello(w, k, certFor(k.pub, w.ref, w.R.clock.now, { person }))); }
      const held = got.slice(0, C.DOOR_PER_PERSON - 1).every(r => r.status === 200) && got.slice(C.DOOR_PER_PERSON - 1).every(r => refused(r, "door-full"));
      const inside = first.status === 200 && dropped.status === 200 && marker === undefined && refused(again, "not-enrolled") && held;
      w.R.clock.now += C.DOOR_RATE_MS + 1;
      await since(w, await sessionOf(w, w.lead));
      const left = store.list("dd:").length;
      const later = await doorHello(w, k1, certFor(k1.pub, w.ref, w.R.clock.now, { person }));
      const after = left === 0 && later.status === 200;
      return { ok: inside && after, inside, after, detail: JSON.stringify({ first: said(first), drop: said(dropped), marker: marker !== undefined,
        again: said(again), after: got.map(said), left, later: said(later) }) };
    }
    const drops = await safe(dropScene);
    check(drops.inside === true, "a4o a door request the lead drops leaves no spent marker, its key is answered as a stranger's, and its"
      + " person still counts it, so of four knocks after the drop " + (C.DOOR_PER_PERSON - 1) + " are taken and the rest refused door-full: "
      + drops.detail);
    check(drops.after === true, "a4q once the door's rate window has passed since the drop, nothing of the dropped request stays and the"
      + " dropped person's desk is taken again, so a person the lead admits after the drop waits an hour at most: " + drops.detail);

    /* Invitations stand as they were beside the door, and the lead's states name invitations alone. */
    async function invitesScene() {
      const w = await doorWorld();
      const t = hex(32), inv = hex(16);
      const added = await invites(w, [{ id: inv, hash: sha(t) }], []);
      const k = keyPair(true);
      const door = await doorHello(w, k, certFor(k.pub, w.ref, w.R.clock.now));
      const token = await tokenHello(w, inv, t);
      const states = await call(w.R, "GET", "/relay/v1/t/" + w.rt + "/states", { token: await sessionOf(w, w.lead) });
      const rows = states.json && Array.isArray(states.json.states) ? states.json.states : [];
      const ok = added.status === 200 && door.status === 200 && token.status === 200 && token.json.invite === true && token.json.door === undefined
        && rows.length === 1 && rows[0].id === inv && rows[0].state === "used";
      return { ok, detail: JSON.stringify({ door: said(door), token: said(token), states: rows.map(r => r.id === inv ? "inv " + r.state : "other") }) };
    }
    const invs = await safe(invitesScene);
    check(invs.ok, "a4k beside an open door an invitation's token hello is answered as before, with no door id, and the lead's states name"
      + " the invitation alone: " + invs.detail);

    /* Every door request the cap counts is one the lead is told, apart from the invitations' states: one sent up as asked, one not yet
       sent as used, each with its knock's time. The lead drops the unsent one by that id as it drops a sent one, its key and person
       held; past the rate window an unsent request is no longer told, as it no longer counts, and the sent one still is. */
    async function doorListScene() {
      const w = await doorWorld();
      const store = w.R.stores.get(w.rt), inv = hex(16);
      await invites(w, [{ id: inv, hash: sha(hex(32)) }], []);
      const a = await upAtDoor(w);
      const k1 = keyPair(true), k2 = keyPair(true);
      const u1 = await doorHello(w, k1, certFor(k1.pub, w.ref, w.R.clock.now));
      const u2 = await doorHello(w, k2, certFor(k2.pub, w.ref, w.R.clock.now));
      const id1 = u1.json && u1.json.door, id2 = u2.json && u2.json.door;
      const told = async () => {
        const r = await call(w.R, "GET", "/relay/v1/t/" + w.rt + "/states", { token: await sessionOf(w, w.lead) });
        return { states: r.json && Array.isArray(r.json.states) ? r.json.states : [], doors: r.json && Array.isArray(r.json.doors) ? r.json.doors : null };
      };
      const first = await told();
      const byId = id => (first.doors || []).find(d => d.id === id) || {};
      const listed = !!first.doors && first.doors.length === 3 && byId(a.id).state === "asked" && byId(id1).state === "used" && byId(id2).state === "used"
        && Number.isSafeInteger(byId(id1).usedAt) && first.states.length === 1 && first.states[0].id === inv;
      w.R.clock.now += 1000;
      const drop = await invites(w, [], [], { dropDoor: [id1] });
      const dropped = drop.status === 200 && !store.get("inv:" + id1) && !!store.get("dd:" + id1) && store.get("dd:" + id1).key === k1.keyId;
      w.R.clock.now += C.DOOR_RATE_MS;
      const later = await told();
      const after = !!later.doors && later.doors.length === 1 && later.doors[0].id === a.id && later.doors[0].state === "asked";
      const ok = a.ok && u1.status === 200 && u2.status === 200 && listed && dropped && after;
      return { ok, detail: JSON.stringify({ listed, first: first.doors && first.doors.map(d => d.state), dropped, after, later: later.doors && later.doors.map(d => d.state) }) };
    }
    const doorList = await safe(doorListScene);
    check(doorList.ok, "a4k2 the lead's states tell, apart from the invitations, each door request the cap counts, sent up or not yet, with"
      + " its time; the lead drops an unsent one by that id as a sent one, its key held; past the rate window an unsent request is told no"
      + " more and a sent one still is: " + doorList.detail);

    /* A lapsed team lets no one in at the door; a lead handover closes it until the new lead names its licences. */
    async function lapseScene() {
      const w = await doorWorld();
      w.R.clock.now = T0 + 61 * K.DAY;
      const k = keyPair(true);
      const r = await doorHello(w, k, certFor(k.pub, w.ref, w.R.clock.now));
      const reopen = await doorSet(w, [w.ref]);
      const shut = await doorSet(w, [], { t: w.R.clock.now + 1 });
      const ok = refused(r, "team-lapsed") && refused(reopen, "team-lapsed") && shut.status === 200;
      return { ok, detail: JSON.stringify({ hello: said(r), reopen: said(reopen), shut: said(shut) }) };
    }
    async function handoverScene() {
      const w = await doorWorld();
      const at = w.R.clock.now, next = keyPair(false), to = { keyId: next.keyId, pub: next.pub };
      const moved = await call(w.R, "POST", "/relay/v1/t/" + w.rt + "/lead", { json: { to, t: at,
        sig: signHex(w.lead, C.leadBytes(w.rt, to.keyId, to.pub, at)), grant: K.grantFor(next.pub, at) } });
      const k = keyPair(true);
      const r = await doorHello(w, k, certFor(k.pub, w.ref, w.R.clock.now));
      const ok = moved.status === 200 && refused(r, "not-enrolled");
      return { ok, detail: JSON.stringify({ moved: said(moved), hello: said(r) }) };
    }
    const lapsed = await safe(lapseScene), handed = await safe(handoverScene);
    check(lapsed.ok, "a4l a read-only team refuses a door hello and a door opened team-lapsed, and still lets its lead close the door: " + lapsed.detail);
    check(handed.ok, "a4m a lead handover closes the door the old key opened, so a good certificate is not-enrolled until the new lead names"
      + " its licences: " + handed.detail);

    /* A DOOR REQUEST TAKEN BACK (decision 33; the second branch of the review of the desk's sign-in). The desk's request is up, and
       its desk withdraws it with a deletion of that request on the session its key's hello resumes, sealed under the door's key. */
    async function upAtDoor(w, person, from) {
      const leadBox = boxPair(), deskBox = boxPair(), k = keyPair(true), place = deskOf(w);
      const hello = await doorHello(w, k, certFor(k.pub, w.ref, w.R.clock.now, person ? { person } : undefined), { box: deskBox.pub, from });
      const s = hello.json && hello.json.session, id = hello.json && hello.json.door;
      const f = { rt: w.rt, leadKeyId: w.lead.keyId, leadBox: leadBox.pub, deskKeyId: k.keyId, deskBox: deskBox.pub };
      const sealKey = CH.doorSealKey(agree(deskBox, leadBox.pub), f);
      const ask = B.seal({ relayTeamId: w.rt, epoch: 1, teamKey: sealKey, writer: { keyId: k.keyId, privateKey: k.privateKey },
        path: "desks/" + place + "/join.json", body: JSON.stringify({ marker: "DoorAsk" + hex(6) }), counter: 1, place: "desk:" + place, kind: "file" });
      const up = await put(w, s, ask, { extra: { pub: k.pub } });
      return { k, place, id, ask, sealKey, leadBox, deskBox, f, hello, ok: hello.status === 200 && up.status === 200 };
    }
    async function withdrawAtDoor(w, a) {
      const again = await helloAs(w, a.k);
      const del = B.seal({ relayTeamId: w.rt, epoch: 1, teamKey: a.sealKey, writer: { keyId: a.k.keyId, privateKey: a.k.privateKey },
        path: "desks/" + a.place + "/join.json", body: "", counter: 2, place: "desk:" + a.place, kind: "delete", supersedes: a.ask.id });
      const r = await put(w, again.json && again.json.session, del);
      return { status: r.status, why: said(r), del };
    }
    /* The lead that fetched the request is served the box beside its deletion and makes the very key it was sealed under, so it can
       apply it; a lead catching up from scratch is listed no live request; the request's blob is gone; the lead's yes, as an answer
       or a device, is refused withdrawn. */
    async function withdrawSeenScene() {
      const w = await doorWorld();
      const lead = await sessionOf(w, w.lead);
      const a = await upAtDoor(w);
      const fetched = await getBlob(w, lead, a.ask.id);
      const wd = await withdrawAtDoor(w, a);
      const listed = await since(w, lead);
      const entries = Array.isArray(listed.json) ? listed.json : [];
      const dm = (entries.find(e => e.meta && e.meta.id === wd.del.id) || {}).meta || {};
      const leadKey = /^[0-9a-f]{64}$/.test(String(dm.box)) ? CH.doorSealKey(agree(a.leadBox, String(dm.box)), Object.assign({}, a.f, { deskBox: String(dm.box) })) : null;
      const live = entries.filter(e => e.meta && e.meta.id === a.ask.id && e.meta.del !== true).length;
      const old = await getBlob(w, lead, a.ask.id);
      const answer = B.seal({ relayTeamId: w.rt, epoch: 1, teamKey: crypto.randomBytes(32), writer: { keyId: w.lead.keyId, privateKey: w.lead.privateKey },
        path: "join-answer.json", body: "joined", counter: 9, place: null, kind: "file", id: a.id });
      answer.place = "answer:" + a.id;
      const yes = await put(w, lead, answer);
      const dev = await devices(w, w.devs.concat([{ id: a.k.keyId, pub: a.k.pub, desk: a.place }]));
      const ok = a.ok && fetched.status === 200 && wd.status === 200 && dm.del === true && dm.box === a.deskBox.pub && !!leadKey && leadKey.equals(a.sealKey)
        && live === 0 && old.status === 410 && refused(yes, "withdrawn") && refused(dev, "withdrawn");
      return { ok, detail: JSON.stringify({ up: a.ok, fetched: said(fetched), withdrawn: wd.why, box: dm.box === a.deskBox.pub, key: !!leadKey && leadKey.equals(a.sealKey),
        live, old: said(old), yes: said(yes), device: said(dev) }) };
    }
    /* What withdrawing costs a person: nothing at the person's three; three requests up and taken back from three of the person's
       desks leave the next desk taken at once, and the same desk asks again on its own request. The knock still counts against the
       door's hourly rate, so one who keeps knocking and taking back is refused door-full past it. Three left asking hold the person past
       the window, for the keep. */
    async function withdrawCostScene() {
      const w = await doorWorld();
      const person = hex(32), asks = [];
      for (let i = 0; i < C.DOOR_PER_PERSON; i++) asks.push(await upAtDoor(w, person));
      w.R.clock.now += MIN;
      const taken = [];
      for (const a of asks) taken.push((await withdrawAtDoor(w, a)).status);
      const k4 = keyPair(true), next = await doorHello(w, k4, certFor(k4.pub, w.ref, w.R.clock.now, { person }));
      const same = await doorHello(w, asks[0].k, certFor(asks[0].k.pub, w.ref, w.R.clock.now, { person }));
      /* Knock, send up and take back, over and over, inside the hour: the door's hourly rate refuses the knock past it. */
      let knocks = C.DOOR_PER_PERSON + 1, last = next;
      while (last.status === 200 && knocks < C.DOOR_RATE_MAX + 4) {
        const a = await upAtDoor(w, person);
        knocks++;
        if (!a.ok) { last = { status: 0, json: { error: "knock " + knocks + " refused" } }; break; }
        await withdrawAtDoor(w, a);
      }
      const k9 = keyPair(true), rated = await doorHello(w, k9, certFor(k9.pub, w.ref, w.R.clock.now, { person }));
      const w2 = await doorWorld(), held = hex(32);
      const stay = [];
      for (let i = 0; i < C.DOOR_PER_PERSON; i++) stay.push((await upAtDoor(w2, held)).ok);
      w2.R.clock.now += C.DOOR_RATE_MS + MIN;
      const k6 = keyPair(true), still = await doorHello(w2, k6, certFor(k6.pub, w2.ref, w2.R.clock.now, { person: held }));
      const ok = asks.every(a => a.ok) && taken.every(x => x === 200) && next.status === 200 && same.status === 200 && same.json.door === asks[0].id
        && knocks === C.DOOR_RATE_MAX + 1 && refused(rated, "door-full") && stay.every(Boolean) && refused(still, "door-full");
      return { ok, detail: JSON.stringify({ taken, next: said(next), same: said(same), takenInTheHour: knocks - 1, then: said(rated), stillAsking: said(still) }) };
    }
    /* A request a desk never sent up costs its person the door's rate window from its knock, as a dropped one; a person who knocks
       from three desks and sends nothing is held for that window and taken past it. The team's own bound on held requests is a4g's. */
    async function unsentCostScene() {
      const w = await doorWorld();
      const person = hex(32), got = [];
      for (let i = 0; i < C.DOOR_PER_PERSON; i++) { const k = keyPair(true); got.push(await doorHello(w, k, certFor(k.pub, w.ref, w.R.clock.now, { person }))); }
      const k4 = keyPair(true), inside = await doorHello(w, k4, certFor(k4.pub, w.ref, w.R.clock.now, { person }));
      w.R.clock.now += C.DOOR_RATE_MS + 1;
      const k5 = keyPair(true), past = await doorHello(w, k5, certFor(k5.pub, w.ref, w.R.clock.now, { person }));
      const ok = got.every(r => r.status === 200) && refused(inside, "door-full") && past.status === 200;
      return { ok, detail: JSON.stringify({ got: got.map(said), inside: said(inside), past: said(past) }) };
    }
    /* The team's cap of held requests takes no withdrawn one: sixty-four requests up and taken back, over four hours, leave the door
       open to the next, while the hourly rate still refuses the seventeenth knock in an hour. */
    async function withdrawnCapScene() {
      const w = await doorWorld();
      let up = 0, back = 0;
      for (let i = 0; i < C.DOOR_LIVE_MAX; i++) {
        if (i > 0 && i % C.DOOR_RATE_MAX === 0) w.R.clock.now += C.DOOR_RATE_MS;
        const a = await upAtDoor(w);
        if (a.ok) up++;
        if (a.ok && (await withdrawAtDoor(w, a)).status === 200) back++;
      }
      w.R.clock.now += C.DOOR_RATE_MS;
      const got = [];
      for (let i = 0; i < C.DOOR_RATE_MAX + 1; i++) { const k = keyPair(true); got.push(await doorHello(w, k, certFor(k.pub, w.ref, w.R.clock.now))); }
      const ok = up === C.DOOR_LIVE_MAX && back === C.DOOR_LIVE_MAX && got.slice(0, C.DOOR_RATE_MAX).every(r => r.status === 200) && refused(got[C.DOOR_RATE_MAX], "door-full");
      return { ok, detail: JSON.stringify({ up, back, first: said(got[0]), takenInTheHour: got.filter(r => r.status === 200).length, then: said(got[C.DOOR_RATE_MAX]) }) };
    }
    /* Withdrawn requests cannot be kept and sent again in a burst: forty-eight requests sent up and taken back over three hours, then
       all sent again in one hour, have DOOR_RATE_MAX taken and the rest refused door-full, each counted as a knock. */
    async function withdrawnBurstScene() {
      const w = await doorWorld();
      const kept = [];
      for (let h = 0; h < 3; h++) {
        for (let i = 0; i < C.DOOR_RATE_MAX; i++) {
          const a = await upAtDoor(w);
          if (!a.ok) continue;
          const wd = await withdrawAtDoor(w, a);
          if (wd.status === 200) kept.push(Object.assign(a, { del: wd.del }));
        }
        w.R.clock.now += C.DOOR_RATE_MS;
      }
      const sent = [];
      for (const a of kept) {
        const again = await helloAs(w, a.k);
        const anew = B.seal({ relayTeamId: w.rt, epoch: 1, teamKey: a.sealKey, writer: { keyId: a.k.keyId, privateKey: a.k.privateKey },
          path: "desks/" + a.place + "/join.json", body: JSON.stringify({ marker: "AskAgain" + hex(4) }), counter: 3, place: "desk:" + a.place,
          kind: "file", supersedes: a.del.id });
        sent.push(again.status === 200 ? await put(w, again.json.session, anew, { extra: { pub: a.k.pub } }) : again);
      }
      const taken = sent.filter(r => r.status === 200).length, rated = sent.filter(r => refused(r, "door-full")).length;
      const ok = kept.length === 3 * C.DOOR_RATE_MAX && taken === C.DOOR_RATE_MAX && rated === kept.length - C.DOOR_RATE_MAX;
      return { ok, detail: JSON.stringify({ kept: kept.length, taken, rated }) };
    }
    /* One door person with four bound keys (withdrawn requests included) cannot exhaust CHALLENGES_MAX across the team: at most
       CHALLENGE_SHARE sessions issue to that person per window, and the lead, an enrolled desk and another person still open. */
    async function personChallengeCapScene() {
      const w = await doorWorld();
      const person = hex(32), asks = [];
      for (let i = 0; i < C.DOOR_PER_PERSON + 1; i++) {
        const a = await upAtDoor(w, person);
        if (!a.ok) return { ok: false, detail: "setup upload " + i + " failed" };
        const wd = await withdrawAtDoor(w, a);
        if (wd.status !== 200) return { ok: false, detail: "setup withdraw " + i + " failed: " + wd.why };
        asks.push(a);
      }
      w.R.clock.now += C.CHALLENGE_MS + 1;
      let issued = 0, rated = 0, other = 0;
      for (const a of asks) {
        const cert = certFor(a.k.pub, w.ref, w.R.clock.now, { person });
        for (let i = 0; i < C.CHALLENGE_SHARE; i++) {
          const r = await helloAs(w, a.k, { seat: cert });
          if (r.status === 200) issued++;
          else if (r.status === 429 && refused(r, "rate")) rated++;
          else other++;
        }
      }
      const lead = await helloAs(w, w.lead);
      const desk = await helloAs(w, w.desk);
      const stranger = keyPair(true);
      const otherPerson = await doorHello(w, stranger, certFor(stranger.pub, w.ref, w.R.clock.now));
      w.R.clock.now += C.CHALLENGE_MS + 1;
      const after = await helloAs(w, asks[0].k, { seat: certFor(asks[0].k.pub, w.ref, w.R.clock.now, { person }) });
      const ok = issued === C.CHALLENGE_SHARE && rated === 3 * C.CHALLENGE_SHARE && other === 0
        && lead.status === 200 && desk.status === 200 && otherPerson.status === 200 && after.status === 200;
      return { ok, detail: JSON.stringify({ issued, rated, other, lead: said(lead), desk: said(desk), otherPerson: said(otherPerson), after: said(after) }) };
    }
    /* Four non-withdrawn door keys (three unsent past the rate window plus a fourth) resumed via byDoor also share one person cap,
       while an honest Ask again after a withdrawal still opens a session, uploads anew, and enrols. */
    async function personDoorPathsScene() {
      const w = await doorWorld();
      const person = hex(32), keys = [];
      for (let i = 0; i < C.DOOR_PER_PERSON; i++) {
        const k = keyPair(true);
        const r = await doorHello(w, k, certFor(k.pub, w.ref, w.R.clock.now, { person }));
        if (r.status !== 200) return { ok: false, detail: "unsent knock " + i + " failed: " + said(r) };
        keys.push(k);
      }
      w.R.clock.now += C.DOOR_RATE_MS + 1;
      const k4 = keyPair(true);
      const r4 = await doorHello(w, k4, certFor(k4.pub, w.ref, w.R.clock.now, { person }));
      if (r4.status !== 200) return { ok: false, detail: "fourth knock failed: " + said(r4) };
      keys.push(k4);
      let issued = 1, rated = 0, other = 0;
      for (const k of keys) {
        const cert = certFor(k.pub, w.ref, w.R.clock.now, { person });
        for (let i = 0; i < C.CHALLENGE_SHARE; i++) {
          const r = await doorHello(w, k, cert);
          if (r.status === 200) issued++;
          else if (r.status === 429 && refused(r, "rate")) rated++;
          else other++;
        }
      }
      const lead = await helloAs(w, w.lead);
      const w2 = await doorWorld(), p2 = hex(32), a = await upAtDoor(w2, p2);
      const wd = await withdrawAtDoor(w2, a);
      const again = await helloAs(w2, a.k, { seat: certFor(a.k.pub, w2.ref, w2.R.clock.now, { person: p2 }) });
      const anew = B.seal({ relayTeamId: w2.rt, epoch: 1, teamKey: a.sealKey, writer: { keyId: a.k.keyId, privateKey: a.k.privateKey },
        path: "desks/" + a.place + "/join.json", body: JSON.stringify({ marker: "AskAgain" }), counter: 3, place: "desk:" + a.place,
        kind: "file", supersedes: wd.del.id });
      const reUp = await put(w2, again.json && again.json.session, anew, { extra: { pub: a.k.pub } });
      const yes = await devices(w2, w2.devs.concat([{ id: a.k.keyId, pub: a.k.pub, desk: a.place }]));
      const ok = issued === C.CHALLENGE_SHARE && rated === keys.length * C.CHALLENGE_SHARE - (C.CHALLENGE_SHARE - 1) && other === 0
        && lead.status === 200 && a.ok && wd.status === 200 && again.status === 200 && again.json && again.json.invite === true
        && reUp.status === 200 && yes.status === 200;
      return { ok, detail: JSON.stringify({ issued, rated, other, lead: said(lead), wd: wd.status, again: said(again), reUp: said(reUp), yes: said(yes) }) };
    }
    /* One person's three enrolled desks and a fourth key at the door share one person's share of the team's challenges: their hellos and
       resumes inside one window spend at most CHALLENGE_SHARE between them, and another person's knock, another desk and the lead still open. */
    async function personKeysCapScene() {
      const w = await doorWorld();
      const person = hex(32), keys = [keyPair(true), keyPair(true), keyPair(true)];
      const enrolled = await devices(w, w.devs.concat(keys.map(k => ({ id: k.keyId, pub: k.pub, desk: deskOf(w) }))));
      if (enrolled.status !== 200) return { ok: false, detail: "enrol failed: " + said(enrolled) };
      const k4 = keyPair(true);
      const knock = await doorHello(w, k4, certFor(k4.pub, w.ref, w.R.clock.now, { person }));
      if (knock.status !== 200) return { ok: false, detail: "knock failed: " + said(knock) };
      let issued = 1, rated = 0, other = 0;
      const tally = r => { if (r.status === 200) issued++; else if (r.status === 429 && refused(r, "rate")) rated++; else other++; };
      for (const k of keys) {
        const cert = certFor(k.pub, w.ref, w.R.clock.now, { person });
        for (let i = 0; i < C.CHALLENGE_SHARE; i++) tally(await helloAs(w, k, { seat: cert }));
      }
      const c4 = certFor(k4.pub, w.ref, w.R.clock.now, { person });
      for (let i = 0; i < C.CHALLENGE_SHARE; i++) tally(await doorHello(w, k4, c4));
      const stranger = keyPair(true);
      const otherPerson = await doorHello(w, stranger, certFor(stranger.pub, w.ref, w.R.clock.now));
      const desk = await helloAs(w, w.desk);
      const lead = await helloAs(w, w.lead);
      const rows = w.R.stores.get(w.rt).list("chu:").length;
      const ok = issued === C.CHALLENGE_SHARE && other === 0 && rows === C.CHALLENGE_SHARE + 3
        && otherPerson.status === 200 && desk.status === 200 && lead.status === 200;
      return { ok, detail: JSON.stringify({ issued, rated, other, rows, otherPerson: said(otherPerson), desk: said(desk), lead: said(lead) }) };
    }
    const capBack = await safe(withdrawnCapScene), withdrawnBurst = await safe(withdrawnBurstScene);
    check(capBack.ok, "a4u a team whose " + C.DOOR_LIVE_MAX + " door requests were all taken back still takes the next, and the door's hourly"
      + " rate still refuses the " + (C.DOOR_RATE_MAX + 1) + "th knock in an hour: " + capBack.detail);
    const personCap = await safe(personChallengeCapScene), personPaths = await safe(personDoorPathsScene);
    const personKeysCap = await safe(personKeysCapScene);
    check(personKeysCap.ok, "a4xk one person's three enrolled desks and a fourth key at the door, 64 hellos each inside 5 minutes, spend at most "
      + C.CHALLENGE_SHARE + " challenges between them, and another person's knock, another desk and the lead still open: " + personKeysCap.detail);
    check(personCap.ok, "a4x four bound keys of one door person (withdrawn included), resumed 64 times each inside 5 minutes, spend at most "
      + C.CHALLENGE_SHARE + " challenges and leave the lead, a desk and another person opening sessions: " + personCap.detail);
    check(personPaths.ok, "a4y four non-withdrawn door keys resumed via byDoor share the same per-person cap while Ask again after withdrawal"
      + " still opens, uploads anew, and enrols: " + personPaths.detail);

    /* The lead alone is served the id the relay named a door request by, beside its box, in the list and on a fetch, so a drop names the
       request the relay holds and not an id the desk wrote. The relay cannot tell one door request from another, only a door request from
       the rest: a dropDoor naming an invitation's id or an id it does not hold takes nothing, and one naming a held request's served id
       takes that request and no other, holding its key and person against the door. Which request an id belongs to is the lead's. */
    async function doorIdScene() {
      const w = await doorWorld();
      const lead = await sessionOf(w, w.lead), store = w.R.stores.get(w.rt);
      const a = await upAtDoor(w), b = await upAtDoor(w), inv = hex(16);
      await invites(w, [{ id: inv, hash: sha(hex(32)) }], []);
      const listed = await since(w, lead), entries = Array.isArray(listed.json) ? listed.json : [];
      const metaOf = r => (entries.find(e => e.meta && e.meta.id === r.ask.id) || {}).meta || {};
      const fetched = await getBlob(w, lead, a.ask.id);
      const peer = await since(w, await sessionOf(w, w.desk));
      const peerSees = (Array.isArray(peer.json) ? peer.json : []).filter(e => e.meta && e.meta.door !== undefined).length;
      const peerFetch = await getBlob(w, await sessionOf(w, w.desk), a.ask.id);
      const named = a.id === metaOf(a).door && b.id === metaOf(b).door && fetched.meta && fetched.meta.door === a.id && a.id !== b.id;
      const wrong = await invites(w, [], [], { dropDoor: [inv, hex(16)] });
      const kept = !!store.get("inv:" + inv) && !!store.get("inv:" + a.id) && !!store.get("inv:" + b.id) && store.list("dd:").length === 0;
      /* b's served id drops b: the relay does not know that it is not the desk's own request that names it. a stands. */
      const other = await invites(w, [], [], { dropDoor: [metaOf(b).door] });
      const ddB = store.get("dd:" + b.id);
      const onlyB = other.status === 200 && !store.get("inv:" + b.id) && !!ddB && ddB.key === b.k.keyId && !!store.get("inv:" + a.id) && !!store.get("inv:" + inv)
        && !store.get("dd:" + a.id);
      const right = await invites(w, [], [], { dropDoor: [metaOf(a).door] });
      const dd = store.get("dd:" + a.id);
      const ok = a.ok && b.ok && listed.status === 200 && named && peerSees === 0 && (!peerFetch.meta || peerFetch.meta.door === undefined)
        && wrong.status === 200 && kept && onlyB && right.status === 200 && !store.get("inv:" + a.id) && !!dd && dd.key === a.k.keyId
        && !!store.get("inv:" + inv);
      return { ok, detail: JSON.stringify({ named, peerSees, wrong: said(wrong), kept, other: said(other), onlyB, right: said(right), dropped: !store.get("inv:" + a.id),
        held: !!dd, invitation: !!store.get("inv:" + inv) }) };
    }
    const idBack = await safe(doorIdScene);
    check(idBack.ok, "a4z the lead is served the id the relay named a door request by and no desk is; a dropDoor naming an invitation's id or an id"
      + " not held drops nothing; one naming a held request's served id drops that request and no other, and holds its key and person: " + idBack.detail);
    const seenBack = await safe(withdrawSeenScene), costBack = await safe(withdrawCostScene), unsent = await safe(unsentCostScene);
    check(seenBack.ok, "a4r a door request its desk takes back: the lead that fetched it is served the desk's box beside the deletion and"
      + " makes the key the request was sealed under, a lead catching up is listed no live request, its blob is gone, and the lead's yes as"
      + " an answer or a device is refused withdrawn: " + seenBack.detail);
    check(costBack.ok, "a4s a request taken back costs its person nothing at the three: after three, the next desk is taken at once and the"
      + " same desk asks again on its own request; each knock still counts against the door's hourly rate, so knocking and taking back"
      + " is refused door-full past " + C.DOOR_RATE_MAX + " in the hour; three left asking still hold the person past the window: " + costBack.detail);
    check(unsent.ok, "a4t a request never sent up holds its person for the door's rate window from the knock: inside it the fourth desk is"
      + " refused door-full, past it taken: " + unsent.detail);
    check(withdrawnBurst.ok, "a4g7 requests sent up and taken back over three hours, then all sent again in one hour, have " + C.DOOR_RATE_MAX
      + " taken and the rest refused door-full: " + withdrawnBurst.detail);

    /* Each guard lifted in a copy of relay/core.cjs turns its leg red, and the product file is never written. */
    const DOOR_PLANTS = [
      ["door-bind", async () => { const w = await doorWorld(); const k = keyPair(true);
        return (await doorHello(w, k, certFor(k.pub, w.ref, w.R.clock.now), { plain: true })).status === 200; }, "a4b (an ordinary hello's signature opens the door)"],
      ["door-cert", async () => !(await refusesScene()).ok, "a4b (a bad certificate opens the door)"],
      ["cert-desk", async () => !(await refusesScene()).ok, "a4b (a certificate for another key opens the door)"],
      ["cert-licence", async () => !(await refusesScene()).ok, "a4b (another licence's certificate opens the door)"],
      ["cert-ended", async () => !(await refusesScene()).ok, "a4b (an expired certificate opens the door)"],
      ["cert-sig", async () => !(await refusesScene()).ok, "a4b (a forged certificate opens the door)"],
      ["cert-may", async () => !(await refusesScene()).ok, "a4b (a delegation that may not sign licences serves)"],
      ["cert-root", async () => !(await refusesScene()).ok, "a4b (a delegation the root did not sign serves)"],
      ["cert-span", async () => !(await refusesScene()).ok, "a4b (a certificate running past 30 days serves)"],
      ["cert-future", async () => !(await refusesScene()).ok, "a4b (a certificate issued ahead of the clock serves)"],
      ["cert-size", async () => !(await refusesScene()).ok, "a4b (a certificate past the size cap is walked and serves)"],
      ["door-lead-sig", async () => !(await registerScene()).ok, "a4d (a desk sets the door's licences)"],
      ["door-replay", async () => !(await registerScene()).ok, "a4d (an older registration replaces a later one)"],
      ["door-refs-cap", async () => !(await registerScene()).ok, "a4d (a list past the cap is taken)"],
      ["door-person", async () => !(await personScene()).ok, "a4e (one person fills the door)"],
      ["door-rate", async () => !(await rateScene()).ok, "a4f (the door takes requests without an hourly bound)"],
      ["door-live", async () => !(await liveScene()).ok, "a4g (the door holds requests without a cap)"],
      ["door-try-share", async () => !(await tryScene()).ok, "a4h (refused door hellos fill the team's challenges)"],
      ["door-answer-only", async () => !(await requestScene()).ok, "a4i (a door session lists the team before its upload)"],
      ["door-removed", async () => !(await removedScene()).ok, "a4j (a removed key comes back by the door)"],
      ["door-states", async () => !(await invitesScene()).ok, "a4k (door requests are told as invitations in the states)"],
      ["door-lapse", async () => !(await lapseScene()).ok, "a4l (a read-only team takes a door request)"],
      ["door-lapse-open", async () => !(await lapseScene()).ok, "a4l (a read-only team opens its door)"],
      ["door-handover", async () => !(await handoverScene()).ok, "a4m (the old lead's door stands after a handover)"],
      ["door-key-form", async () => !(await rawIdScene()).ok, "a4n (a removed desk knocks by its raw public half)"],
      ["door-drop-kept", async () => !(await dropScene()).ok, "a4o (a dropped door request frees its key and person)"],
      ["door-drop-key", async () => !(await dropScene()).ok, "a4o (a dropped door request's key knocks again at once)"],
      ["door-drop-person", async () => !(await dropScene()).ok, "a4o (a person's dropped request makes room at the door)"],
      ["door-drop-prune", async () => !(await dropScene()).ok, "a4q (a dropped request is held past its window)"],
      ["door-drop-window", async () => !(await dropScene()).ok, "a4o (a dropped request is held for no time at all)"],
      ["door-id-kept", async () => !(await doorIdScene()).ok, "a4z (a door request is served to the lead with no id of its own)"],
      ["door-id-served", async () => !(await doorIdScene()).ok, "a4z (the lead is served no door request's id)"],
      ["door-withdraw-box", async () => !(await withdrawSeenScene()).ok, "a4r (a lead holding a door request cannot open its deletion)"],
      ["door-unsent-live", async () => !(await unsentCostScene()).ok, "a4t (a request never sent up holds its person for the keep)"],
      ["door-late-upload", async () => !(await personKeysScene()).ok, "a4g3 (one person gathers slots by sending late requests up)"],
      ["door-address", async () => !(await addressScene()).ok, "a4g4 (one address fills the door)"],
      ["door-address-unsent", async () => !(await officeScene()).ok, "a4g5 (an office behind one address cannot all wait)"],
      ["door-late-rate", async () => !(await lateBurstScene()).ok, "a4g6 (unsent requests are sent in a burst past the hourly rate)"],
      ["door-late-stamp", async () => !(await lateBurstScene()).ok, "a4g6 (a late send is not counted as a knock)"],
      ["door-listed", async () => !(await doorListScene()).ok, "a4k2 (the lead is not told the door requests the cap counts)"],
      ["door-own", async () => !(await personScene()).ok, "a4e (no request counts against its person)"],
      ["door-withdrawn-live", async () => !(await withdrawnCapScene()).ok, "a4u (withdrawn requests jam the team's door)"],
      ["door-withdrawn-live", async () => !(await withdrawCostScene()).ok, "a4s (a request taken back still holds its person)"],
      ["challenge-person-share", async () => !(await personChallengeCapScene()).ok, "a4x (one door person with four bound keys fills the team's challenges)"],
      ["challenge-key-person", async () => !(await personKeysCapScene()).ok, "a4xk (one person's enrolled desks and door key fill the team's challenges)"],
    ];
    const base = taken.ok && refusesAll.ok && closed.ok && register.ok && person.ok && rated.ok && live.ok && tries.ok && request.ok && removed.ok
      && unsentSlots.ok && personKeys.ok && oneAddress.ok && office.ok && lateBurst.ok && doorList.ok && invs.ok && lapsed.ok && handed.ok && rawId.ok && drops.ok && idBack.ok && seenBack.ok && costBack.ok && unsent.ok && capBack.ok && personCap.ok && personKeysCap.ok;
    for (const [tag, turns, what] of DOOR_PLANTS) {
      const line = "a4p lifting plant:" + tag + " turns " + what + " red, and the product file is never written";
      if (PLANTS_OFF) { skip(line); continue; }
      const p = await liftCore("plant:" + tag, turns);
      check(base && p.turned && p.back, line + ": " + p.detail.split("\n")[0] + ", sha " + (p.back ? "unchanged" : "CHANGED"));
    }

    /* WHILE THE MIGRATION HAS NOT COMMITTED, NO NEW DESK IS LET IN (Claude alpha, on the hole named in addendum 7). The step is planted
       to throw while a switch is on, so every request's retry throws again. Meanwhile a door knock by a desk removed under its raw half,
       and a token hello on an invitation the lead registered before that removal, answer the relay's temporary 503 and spend nothing;
       an enrolled desk's read and the lead's upload still answer. Once the switch is off the next request's retry commits: the removed
       desk's knock answers removed, its token is refused removed and left unspent, and a desk not removed is let in at the door. */
    async function shutScene() {
      const lines = [];
      const R = relayEnv({ log: line => lines.push(String(line)) });
      R.clock.now = T0;
      const w = await world({ R });
      w.ref = hex(16);
      await doorSet(w, [w.ref]);
      const st = w.R.stores.get(w.rt), now = w.R.clock.now, y = keyPair(true), fresh = keyPair(true);
      const token = hex(32), inv = hex(16);
      await invites(w, [{ id: inv, hash: sha(token) }], []);
      const ord = (st.get("ord") || 0) + 1;
      st.put("ord", ord);
      st.put("gone:" + y.pub, { pub: y.pub, desk: "k-" + hex(8), at: now, ord });
      const deskS = await sessionOf(w, w.desk), leadS = await sessionOf(w, w.lead);
      const real = st.get, failing = { on: true };
      st.get = k => { if (k === "mig:desk-id" && failing.on) throw new Error("planted"); return real.call(st, k); };
      w.R.restart();
      const out = {};
      try {
        out.knock = await doorHello(w, y, certFor(y.pub, w.ref, now));
        out.token = await tokenHello(w, inv, token, null, y);
        out.read = await since(w, deskS);
        out.lead = await put(w, leadS, sealAs(w, w.lead, "guide.ec", 1));
        out.spentDuring = (st.get("inv:" + inv) || {}).spent === true;
        out.doorRowsDuring = doorRows(w).length;
      } finally { failing.on = false; }
      out.knockAfter = await doorHello(w, y, certFor(y.pub, w.ref, now));
      out.tokenAfter = await tokenHello(w, inv, token, null, y);
      out.spentAfter = (st.get("inv:" + inv) || {}).spent === true;
      out.freshAfter = await doorHello(w, fresh, certFor(fresh.pub, w.ref, now));
      st.get = real;
      const later = r => r.status === 503 && !!r.json && r.json.error === "unavailable";
      const failed = lines.filter(l => /failed/.test(l)).length;
      const ok = later(out.knock) && later(out.token) && !out.spentDuring && out.doorRowsDuring === 0 && out.read.status === 200
        && out.lead.status === 200 && refused(out.knockAfter, "removed") && refused(out.tokenAfter, "removed") && !out.spentAfter
        && out.freshAfter.status === 200 && out.freshAfter.json.invite === true && failed === 1;
      return { ok, detail: JSON.stringify({ knock: said(out.knock), token: said(out.token), spentDuring: out.spentDuring, read: out.read.status,
        lead: said(out.lead), knockAfter: said(out.knockAfter), tokenAfter: said(out.tokenAfter), spentAfter: out.spentAfter,
        freshAfter: said(out.freshAfter), failedLines: failed }) };
    }
    const shut = await safe(shutScene);
    check(shut.ok, "a4v while the migration's step keeps failing, a door knock by a desk removed under its raw half and a token hello on an"
      + " invitation registered before the removal answer the relay's temporary 503 and spend nothing, while an enrolled desk's read and the"
      + " lead's upload answer; once the step commits, that knock and token answer removed, unspent, and a desk not removed is let in: "
      + shut.detail);
    if (PLANTS_OFF) skip("a4w lifting plant:entries-shut lets the removed desk in while the step fails (a4v red)");
    else {
      const shutLift = await liftCore("plant:entries-shut", async () => !(await safe(shutScene)).ok);
      check(shut.ok && shutLift.turned && shutLift.back, "a4w lifting plant:entries-shut lets the removed desk in while the step fails (a4v red),"
        + " and the product file is never written: " + shutLift.detail.split("\n")[0] + ", sha " + (shutLift.back ? "unchanged" : "CHANGED"));
    }
  }

  /* ---- 16: the harness through this relay, on the routine chain ---- */
  {
    /* Slice 2 on the real channel, the same list as relay-channel 943a. Empty once each attack is green. */
    const SLICE2_OPEN = [];
    const r = spawnSync(process.execPath, [path.join("relay", "test", "attacks.mjs")], { cwd: ROOT, encoding: "utf8",
      env: Object.assign({}, process.env, { RELAY_TARGET: path.join("relay", "test", "targets", "relay-product.cjs") }), timeout: 300000 });
    const lines = (r.stdout || "").split(/\r?\n/);
    const m = /^#counts ok=(\d+) fail=(\d+)$/m.exec(r.stdout || "");
    const ok = m ? Number(m[1]) : -1, bad = m ? Number(m[2]) : -1;
    const failIds = lines.filter(l => l.startsWith("FAIL ")).map(l => l.slice(5).split(" ")[0]);
    const okIds = lines.filter(l => l.startsWith("ok ")).map(l => l.slice(3).split(" ")[0]);
    const want = SLICE2_OPEN.slice().sort();
    const got = failIds.slice().sort();
    const same = got.length === want.length && got.every((id, i) => id === want[i]);
    const listedOk = okIds.filter(id => SLICE2_OPEN.indexOf(id) !== -1);
    const complete = !!m && ok === okIds.length && bad === failIds.length && r.status === bad && listedOk.length === 0;
    const missing = want.filter(id => got.indexOf(id) === -1);
    const extra = got.filter(id => SLICE2_OPEN.indexOf(id) === -1);
    check(same && complete, "16a the harness through relay-product, relay/test/attacks.mjs: " + ok + " ok, " + bad
      + " failed, exit " + r.status
      + (same && SLICE2_OPEN.length ? ", open " + SLICE2_OPEN.join(" ") : "")
      + (missing.length ? ", missing " + missing.join(" ") : "")
      + (extra.length ? ", extra " + extra.join(" ") : "")
      + (listedOk.length ? ", listed-but-ok " + listedOk.join(" ") : ""));
  }

  /* ---- 1013: what the relay keeps of a person has an end (section 13 of the licence design; decision 50). A desk taken off is
     forgotten thirty days on, unless an invitation from before its removal is still open; a swept team's mark goes a year on; a
     lead's list goes with its last team, or thirty days after its last change once no team it names still holds. The spans here
     are written out, not read from the modules, so a module that shortens one is caught. ---- */
  {
    const H = 60 * MIN, KEEP30 = 30 * DAY, YEAR = 365 * DAY, TEAM13 = require(PRODUCT.team);
    const tail13 = r => (r && r.status === 200 ? 200 : r && r.json && r.json.error ? r.json.error : r ? r.status : null);
    const sameJ = (a, b) => JSON.stringify(a) === JSON.stringify(b);
    const envOf = T => (T ? { team: T } : undefined);
    async function goneScene(T, o) {
      const w = await world(envOf(T)), opts = o || {}, t0 = w.R.clock.now;
      const inv = { id: hex(16), token: hex(32) };
      if (opts.open) await invites(w, [{ id: inv.id, hash: sha(inv.token) }], []);
      const off = await devices(w, w.devs.slice(0, 1));
      const st = w.R.stores.get(w.rt), row = st.get("gone:" + w.other.keyId);
      const out = { off: off.status, fields: row ? Object.keys(row).sort().join() : "", armed: w.R.alarms.get(w.rt) === t0 + KEEP30 };
      w.R.clock.now = t0 + KEEP30 - H;
      out.early = [await w.R.ring(w.rt), !!st.get("gone:" + w.other.keyId)];
      w.R.clock.now = t0 + KEEP30 + H;
      out.late = [await w.R.ring(w.rt), !!st.get("gone:" + w.other.keyId)];
      if (opts.open) {
        out.token = tail13(await tokenHello(w, inv.id, inv.token, null, w.other));
        await invites(w, [], [inv.id], { t: w.R.clock.now });
        w.R.clock.now += DAY + H;
        out.dropped = [await w.R.ring(w.rt), !!st.get("gone:" + w.other.keyId)];
      }
      out.hello = tail13(await helloAs(w, w.other));
      out.kept = tail13(await since(w, await sessionOf(w, w.desk)));
      return out;
    }
    const goneOk = g => !!g && g.off === 200 && g.fields === "at,desk,ord,pub" && g.armed && sameJ(g.early, [false, true]) && sameJ(g.late, [true, false])
      && g.hello === "not-enrolled" && g.kept === 200;
    const openOk = g => !!g && g.off === 200 && sameJ(g.late, [true, true]) && g.token === "removed" && sameJ(g.dropped, [true, false]);
    const r1 = await goneScene(), r1b = await goneScene(null, { open: true });
    check(goneOk(r1) && C.GONE_KEEP_MS === KEEP30,
      "1013a a desk taken off keeps at the relay its key, its desk id, the instant and the order alone, no name or label; the team's alarm is"
      + " brought to thirty days on, and the row stands an hour before and is gone an hour after, the desk then a stranger and the kept desk"
      + " still reading: " + JSON.stringify(r1));
    check(openOk(r1b),
      "1013b while an invitation registered before the removal is still open, the row stays and still refuses that desk the invitation; once"
      + " the invitation is withdrawn the row goes at the next day's alarm: " + JSON.stringify(r1b));

    async function sweptScene(T) {
      const R = relayEnv(envOf(T)), rt = hex(16), lead = keyPair(false), t0 = R.clock.now, until = t0 + DAY;
      const made = await call(R, "POST", "/relay/v1/teams", { json: createBody(rt, lead, t0, { grantOpts: { fields: { paid: false, until } } }) });
      R.clock.now = until + 30 * DAY;
      const swept = R.clock.now, rang = await R.ring(rt), st = R.stores.get(rt);
      const out = { made: made.status, rang, mark: st.get("swept") === lead.pub, armed: R.alarms.get(rt) === swept + YEAR };
      /* An alarm ringing early, a retry or a stale one, leaves the mark and sets the alarm to its end again. */
      R.alarms.set(rt, R.clock.now);
      out.stale = [await R.ring(rt), st.get("swept") === lead.pub, R.alarms.get(rt) === swept + YEAR];
      R.clock.now = swept + YEAR - H;
      const other = keyPair(false);
      out.early = [await R.ring(rt), st.get("swept") === lead.pub, tail13(await call(R, "POST", "/relay/v1/teams", { json: createBody(rt, other, R.clock.now) }))];
      R.clock.now = swept + YEAR + H;
      out.late = [await R.ring(rt), st.dump().length, R.alarms.has(rt)];
      out.taken = tail13(await call(R, "POST", "/relay/v1/teams", { json: createBody(rt, other, R.clock.now) }));
      return out;
    }
    const sweptOk = s => !!s && s.made === 200 && s.rang === true && s.mark && s.armed && sameJ(s.stale, [true, true, true]) && sameJ(s.early, [false, true, "swept-other-lead"])
      && sameJ(s.late, [true, 0, false]) && s.taken === 200;
    const r2 = await sweptScene();
    check(sweptOk(r2) && C.SWEPT_KEEP_MS === YEAR,
      "1013c a swept team's mark, its lead's public key, keeps the id from another key for a year less an hour, its alarm set to that year and an"
      + " alarm ringing early leaving it,"
      + " and is gone an hour after it, nothing left and no alarm, the id then free: " + JSON.stringify(r2));

    async function leadScene(T) {
      const R = relayEnv(envOf(T)), lead = keyPair(false), t0 = R.clock.now, name = "lead:" + lead.keyId;
      const one = hex(16), until = t0 + DAY;
      await call(R, "POST", "/relay/v1/teams", { json: createBody(one, lead, t0, { grantOpts: { fields: { paid: false, until } } }) });
      const listed = (R.stores.get(name).get("lead") || {}).rts;
      R.clock.now = until + 30 * DAY;
      await R.ring(one);
      const out = { listed: sameJ(listed, [one]), emptied: R.stores.get(name).get("lead") === undefined && !R.alarms.has(name) };
      /* A release that never came: the team's row taken away under the list, which still names it. */
      const t1 = R.clock.now, missed = hex(16), live = hex(16), lead2 = keyPair(false), name2 = "lead:" + lead2.keyId;
      await call(R, "POST", "/relay/v1/teams", { json: createBody(missed, lead2, t1) });
      R.stores.get(missed).del("team");
      out.armed = R.alarms.get(name2) === t1 + KEEP30;
      R.clock.now = t1 + KEEP30 - H;
      out.early = [await R.ring(name2), sameJ((R.stores.get(name2).get("lead") || {}).rts, [missed])];
      R.clock.now = t1 + KEEP30 + H;
      out.late = [await R.ring(name2), R.stores.get(name2).get("lead") === undefined];
      /* A list naming a team that still holds stays, asked again thirty days on. */
      const t2 = R.clock.now;
      await call(R, "POST", "/relay/v1/teams", { json: createBody(live, lead2, t2, { grantOpts: { fields: { until: t2 + 40 * DAY } } }) });
      R.clock.now = t2 + KEEP30 + H;
      out.kept = [await R.ring(name2), sameJ((R.stores.get(name2).get("lead") || {}).rts, [live]), R.alarms.get(name2) === R.clock.now + KEEP30];
      return out;
    }
    const leadOk = l => !!l && l.listed && l.emptied && l.armed && sameJ(l.early, [false, true]) && sameJ(l.late, [true, true]) && sameJ(l.kept, [true, true, true]);
    const r3 = await leadScene();
    check(leadOk(r3) && TEAM13.LEAD_KEEP_MS === KEEP30,
      "1013d a lead's list goes, with its alarm, at the release that empties it; one a missed release left stands thirty days less an hour"
      + " after its last change and is gone an hour after, no team it names holding; one naming a team that holds stays, asked again thirty"
      + " days on: " + JSON.stringify(r3));

    /* A lead's alarm asking its teams while a reserve writes the list (finding 5's race, in the alarm that reaps): the list the alarm
       keeps is what stands after its asks, less the ids it found dead, so a reserve taken while it asked stays counted. */
    async function alarmRaceScene(T) {
      const M = T || TEAM13;
      const store = S.memoryStore(), lead = keyPair(false), listed = [hex(16), hex(16), hex(16)], dead = listed[0], fresh = hex(16);
      store.put("lead", { rts: listed.slice(), leadKey: lead.keyId });
      const set = { at: null };
      const alarm = { async set(t) { set.at = t; }, async get() { return set.at; }, async clear() { set.at = null; } };
      const ns = { idFromName: n => n, get: id => ({ fetch: async () => {
        await new Promise(r => setTimeout(r, 2));
        return new Response(JSON.stringify({ held: id !== dead }), { status: 200 });
      } }) };
      const obj = M.teamObject({ store, clock: () => 1800000000000, teams: () => ns, sockets: S.socketHub(), r2: S.memoryBucket(), revoked: () => [], alarm });
      const ring = obj.alarm();
      const took = await obj.fetch(M.leadRequest({ op: "reserve", rt: fresh, lead: lead.keyId }));
      await ring;
      const after = (store.get("lead") || {}).rts || [];
      return { took: took.status, kept: after.indexOf(fresh) >= 0, reaped: after.indexOf(dead) < 0, length: after.length };
    }
    const alarmRaceOk = a => !!a && a.took === 200 && a.kept && a.reaped && a.length === 3;
    const race = await alarmRaceScene();
    check(alarmRaceOk(race), "1013p a reserve taken while the lead's alarm asks its teams stays on the list the alarm keeps, and the dead id the"
      + " alarm found still goes: " + JSON.stringify(race));

    /* Finding 4 of the fifth Grok review, in the alarm: a listed team the alarm asked dead, reserved again while it asked and holding
       by the write, stays on the list. */
    async function alarmReaffirmScene(T) {
      const M = T || TEAM13;
      const store = S.memoryStore(), lead = keyPair(false), listed = [hex(16), hex(16), hex(16)], back = listed[0], live = { back: false };
      store.put("lead", { rts: listed.slice(), leadKey: lead.keyId });
      const set = { at: null };
      const alarm = { async set(t) { set.at = t; }, async get() { return set.at; }, async clear() { set.at = null; } };
      const ns = { idFromName: n => n, get: id => ({ fetch: async () => {
        const held = id !== back || live.back;
        await new Promise(r => setTimeout(r, 2));
        return new Response(JSON.stringify({ held }), { status: 200 });
      } }) };
      const obj = M.teamObject({ store, clock: () => 1800000000000, teams: () => ns, sockets: S.socketHub(), r2: S.memoryBucket(), revoked: () => [], alarm });
      const ring = obj.alarm();
      await new Promise(r => setTimeout(r, 4));
      const again = await obj.fetch(M.leadRequest({ op: "reserve", rt: back, lead: lead.keyId }));
      live.back = true;
      await ring;
      const after = (store.get("lead") || {}).rts || [];
      return { again: again.status, kept: after.indexOf(back) >= 0, length: after.length };
    }
    const alarmReaffirmOk = a => !!a && a.again === 200 && a.kept && a.length === 3;
    /* The earlier window in the alarm: a repeat reserve returns before the alarm's asks begin, its create not yet run, so the alarm
       finds the id dead; an id reaffirmed in this wake stays on the list the alarm keeps. */
    async function alarmEarlyScene(T) {
      const M = T || TEAM13;
      const store = S.memoryStore(), lead = keyPair(false), listed = [hex(16), hex(16), hex(16)], back = listed[0], live = { back: false };
      store.put("lead", { rts: listed.slice(), leadKey: lead.keyId });
      const set = { at: null };
      const alarm = { async set(t) { set.at = t; }, async get() { return set.at; }, async clear() { set.at = null; } };
      const ns = { idFromName: n => n, get: id => ({ fetch: async () => {
        const held = id !== back || live.back;
        await new Promise(r => setTimeout(r, 1));
        return new Response(JSON.stringify({ held }), { status: 200 });
      } }) };
      const obj = M.teamObject({ store, clock: () => 1800000000000, teams: () => ns, sockets: S.socketHub(), r2: S.memoryBucket(), revoked: () => [], alarm });
      const again = await obj.fetch(M.leadRequest({ op: "reserve", rt: back, lead: lead.keyId }));
      await obj.alarm();
      live.back = true;
      const after = (store.get("lead") || {}).rts || [];
      return { again: again.status, kept: after.indexOf(back) >= 0, length: after.length };
    }
    const alarmEarlyOk = a => !!a && a.again === 200 && a.kept && a.length === 3;
    const alarmEarly = await alarmEarlyScene();
    check(alarmEarlyOk(alarmEarly), "1013t a repeat reserve that returned before the lead's alarm asked keeps its id on the list the alarm"
      + " keeps, though the alarm finds it dead (its create not yet run): " + JSON.stringify(alarmEarly));
    const alarmBack = await alarmReaffirmScene();
    check(alarmReaffirmOk(alarmBack), "1013r a listed team the lead's alarm asked dead, reserved again while it asked and holding by the write,"
      + " stays on the list the alarm keeps: " + JSON.stringify(alarmBack));

    /* Each guard planted out in a copy turns its leg red; the product files are never written. */
    const teamCopy = async (edit, fn) => {
      const digest = sha(fs.readFileSync(PRODUCT.team));
      let turned = false, detail = "plant line absent";
      try {
        const edited = edit(fs.readFileSync(PRODUCT.team, "utf8"));
        if (edited !== null) {
          const dir = copyOf({ "relay/team.cjs": edited, "relay/core.cjs": forwardTo(PRODUCT.core), "shell/relay/blob.cjs": forwardTo(PRODUCT.blob) });
          turned = await fn(require(path.join(dir, "relay", "team.cjs")));
          detail = turned ? "the check lifted" : "the check still held";
        }
      } catch (e) { detail = e && e.stack ? e.stack : String(e); }
      return { turned, back: sha(fs.readFileSync(PRODUCT.team)) === digest, detail };
    };
    const safe = async f => { try { return await f(); } catch (e) { return null; } };
    const said = p => p.detail + ", sha " + (p.back ? "restored" : "differs");
    const CORE_13 = [
      ["1013e", liftCore("plant:gone-keep", async () => !goneOk(await safe(() => goneScene()))), "lifting plant:gone-keep keeps a desk taken off for ever", "1013a"],
      ["1013f", swapCore("const GONE_KEEP_MS = KEEP_MS;", "const GONE_KEEP_MS = KEEP_MS - 2 * 24 * 60 * 60 * 1000;", async () => !goneOk(await safe(() => goneScene()))),
        "forgetting a desk taken off two days early", "1013a"],
      ["1013g", liftCore("plant:gone-open-invite", async () => !openOk(await safe(() => goneScene(null, { open: true })))),
        "lifting plant:gone-open-invite forgets the desk while an invitation from before its removal is open", "1013b"],
    ];
    for (const [id, pending, say, leg] of CORE_13) {
      const p = await pending;
      check(p.turned && p.back, id + " " + say + ", which turns " + leg + " red, and the product file is never written: " + said(p));
    }
    const TEAM_13 = [
      ["1013h", lineLifted("plant:gone-forget"), async T => !goneOk(await safe(() => goneScene(T))), "lifting plant:gone-forget leaves a desk taken off at its alarm", "1013a"],
      ["1013i", lineLifted("plant:arm-gone"), async T => !goneOk(await safe(() => goneScene(T))), "lifting plant:arm-gone sets no alarm for a desk taken off", "1013a"],
      ["1013j", lineLifted("plant:swept-forget"), async T => !sweptOk(await safe(() => sweptScene(T))), "lifting plant:swept-forget keeps a swept mark for ever", "1013c"],
      ["1013k", swapped("markEnd !== null ? alarm.set(markEnd)", "markEnd !== null ? alarm.clear()"), async T => !sweptOk(await safe(() => sweptScene(T))),
        "a sweep that clears its alarm leaves the mark with no end", "1013c"],
      ["1013l", swapped("Number.isSafeInteger(at) ? at + core.SWEPT_KEEP_MS : null", "Number.isSafeInteger(at) ? at + core.SWEPT_KEEP_MS - 2 * 24 * 60 * 60 * 1000 : null"),
        async T => !sweptOk(await safe(() => sweptScene(T))), "a mark forgotten two days early lets another key take the id within the year", "1013c"],
      ["1013o", swapped("if (markEnd !== null && deps.clock() >= markEnd)", "if (markEnd !== null)"), async T => !sweptOk(await safe(() => sweptScene(T))),
        "an alarm ringing before the mark's end takes the mark", "1013c"],
      ["1013m", lineLifted("plant:lead-empty"), async T => !leadOk(await safe(() => leadScene(T))), "lifting plant:lead-empty keeps an emptied list", "1013d"],
      ["1013n", lineLifted("plant:lead-alarm-reap"), async T => !leadOk(await safe(() => leadScene(T))), "lifting plant:lead-alarm-reap keeps a list its alarm found dead", "1013d"],
      ["1013q", lineLifted("plant:lead-alarm-reread"), async T => !alarmRaceOk(await safe(() => alarmRaceScene(T))),
        "lifting plant:lead-alarm-reread loses a reserve taken while the alarm asked", "1013p"],
      ["1013s", lineLifted("plant:lead-reaffirm"), async T => !alarmReaffirmOk(await safe(() => alarmReaffirmScene(T))),
        "lifting plant:lead-reaffirm drops a team the alarm asked dead and that was reserved again", "1013r"],
      ["1013u", lineLifted("plant:lead-reaffirm"), async T => !alarmEarlyOk(await safe(() => alarmEarlyScene(T))),
        "lifting plant:lead-reaffirm drops a team reaffirmed before the alarm asked", "1013t"],
    ];
    for (const [id, edit, turns, say, leg] of TEAM_13) {
      const p = await teamCopy(edit, turns);
      check(p.turned && p.back, id + " in a copy of relay/team.cjs, " + say + ", which turns " + leg + " red, and the product file is never written: " + said(p));
    }

    /* THE WIRE IS UNCHANGED (section 13: the relay's half changes no message format): every route, method, refusal and its status and
       words, and every signed byte form, read from the product files, digest to what they were before this half was built (engine
       origin/main 3bf859bd). A change to any is a change of the wire, a two-tree item, and moves this digest in its own commit. */
    const teamText = fs.readFileSync(PRODUCT.team, "utf8"), coreText = fs.readFileSync(PRODUCT.core, "utf8");
    const between = (text, from, to) => { const a = text.indexOf(from), b = a < 0 ? -1 : text.indexOf(to, a); return a < 0 || b < 0 ? "ABSENT " + from : text.slice(a, b + to.length); };
    const forms = [...coreText.matchAll(/^function \w*Bytes\([\s\S]*?^}$/gm)].map(m => m[0]).concat(coreText.split("\n").filter(l => /^const \w*Bytes = /.test(l))).join("\n");
    const wire = [between(teamText, "const STATUS = {", "};"), between(teamText, "const CLOSE = {", "};"), between(teamText, "const ROUTE_TAIL = ", ";"),
      between(teamText, "const METHODS = {", "};"), JSON.stringify(B.REASONS), forms, between(coreText, "const CERT_MARKS = [", "];"),
      between(coreText, "const NOTICE_FIELDS = {", "};"), between(coreText, "function freedShaped(", "\n}\n"), between(coreText, "const MOVE_FIELDS = [", "];")].join("\n");
    /* Where this half met the relay seats (integration, Held for decision 49), the digest is the relay seats branch's wire: its seats grant
       and its status; this half changes neither. A person's store moved it: the notice route, and the store grant, store certificate,
       notice and store computer list byte forms. A seat certificate's signed marks moved it: the "desk-only" and "member" lines, signed
       from CERT_MARKS, whose rows the digest reads beside the byte forms. The addressed place (board 1013, piece 2) added one refusal, recipient-full (403): its reason word and its STATUS row.
       A token hello naming a lead key not the team's added one more, lead-other (403): its reason word and its STATUS row. Its words then
       became the copywriter's, true after a lead handover too. A person's store listing its computers itself moved it: the enrol and leave routes, their byte
       forms, and two refusals, taken-off and capped (403), each with its reason word and its STATUS row. The words of three refusals, invite-ended, swept-other-lead and lead-other,
       name the team leader, and moved it again. Adding optional dropDoor to invitesBytes moved it for separate door-request drops.
       lead-other's words took the shell's LINK_KEY and moved it again; the deployed relay sends the new words from its next deploy.
       A lead seat's certificate mark, the "lead" line signed from CERT_MARKS, moved it again: the service signs it before this relay runs.
       A door full for the moment took its own refusal, door-full (429), apart from the rate a turned-away desk also meets.
       A trial's grant over a running paid end added one refusal, trial-over-paid (403): its reason word and its STATUS row.
       The service's freed notice moved it: noticeWhy, which the digest reads after noticeBytes, takes the freed kind's keys.
       The notice kinds' fields and the freed list's shape, which the byte forms' pattern stops short of, joined the digest and moved it.
       The move of the members moved it: the team-end notice's fields, and the move door's fields, bytes and judgement (moveWhy, read after
       moveBytes). */
    const WIRE_SHA = "4a22cdce02db24e571378c46db2117b4698e696f7ffc119d500df0ef1bcc3db3";
    check(sha(wire) === WIRE_SHA && forms.length > 200,
      "1013w the relay's wire is as it was: its routes, methods, refusals and their words, socket closes and signed byte forms digest to "
      + WIRE_SHA.slice(0, 12) + ": " + sha(wire).slice(0, 12));
  }

  /* ---- pg1: "fewer than a full page means there is no more", true of every page since serves (the test architect's criterion,
     2026-11-16). A row since leaves out, the lead's answer to a join request above all, is read past, so a page holds a full
     page of items or every item left; the lead's held rows keep their order; and one request reads a stated number of rows at
     most. The page is a few items here (limits.sinceMax), 1,000 in pg1b. ---- */
  {
    const said = r => (r && r.json && r.json.error) || (r && r.status);
    const listOf = r => (Array.isArray(r && r.json) ? r.json : []);
    const guard = async f => { try { return await f(); } catch (e) { return { failed: String(e && e.stack || e) }; } };
    const how = p => p.detail.split("\n")[0] + ", sha " + (p.back ? "unchanged" : "CHANGED");
    const answerOf = (w, counter) => {
      const id = hex(16);
      const b = B.seal({ relayTeamId: w.rt, epoch: 1, teamKey: w.teamKey || (w.teamKey = crypto.randomBytes(32)),
        writer: { keyId: w.lead.keyId, privateKey: w.lead.privateKey }, path: "join-answer.json", body: "{}", counter, kind: "file", id });
      b.place = "answer:" + id;
      return b;
    };
    /* The list read as the client built before this change reads it, each page from the last seq the one before listed until a
       page shorter than `page`; or read on to an empty page. Each row as [seq, id] in the order served. */
    async function readList(w, token, page, toEmpty) {
      const out = [];
      let after = 0, asked = 0;
      for (let i = 0; i < 400; i++) {
        const l = listOf(await since(w, token, after));
        asked++;
        for (const e of l) out.push([e.seq, e.meta.id]);
        if (toEmpty ? l.length === 0 : l.length < page) break;
        after = l[l.length - 1].seq;
      }
      return { out, asked };
    }
    /* The test architect's scene in small: the lead's answer first, then nine root files, at a page of four. */
    async function answerScene() {
      const w = await world({ limits: { sinceMax: 4 } });
      const lead = await sessionOf(w, w.lead);
      const ups = [said(await put(w, lead, answerOf(w, 1)))];
      const files = [];
      for (let n = 2; n <= 10; n++) { const b = sealAs(w, w.lead, "f" + n + ".ec", n); files.push(b.id); ups.push(said(await put(w, lead, b))); }
      if (!ups.every(u => u === 200)) throw new Error("the scene was not set: " + JSON.stringify(ups));
      const present = await readList(w, lead, 4, false);
      const first = listOf(await since(w, lead, 0)).length;
      const got = present.out.map(x => x[1]);
      return { ok: first === 4 && got.length === files.length && files.every(id => got.indexOf(id) >= 0),
        detail: "first page " + first + " item(s), the present reading lists " + got.length + " of " + files.length + " files in " + present.asked + " request(s)" };
    }
    /* The ordinary page: no limits, the answer and 1,001 root rows put into the store as commit leaves them. */
    async function ordinaryScene() {
      const w = await world();
      const lead = await sessionOf(w, w.lead), st = w.R.stores.get(w.rt), now = w.R.clock.now;
      const pad = n => String(n).padStart(16, "0");
      let seq = st.get("seq") || 0;
      const row = (id, extra) => {
        seq++;
        st.put("blob:" + id, Object.assign({ id, supersedes: null, epoch: 1, writer: w.lead.keyId, counter: seq, del: false, size: 4096,
          sig: "ab".repeat(64), nonce: "cd".repeat(12), seq, at: now, obj: w.rt + "/" + id }, extra || {}));
        st.put("seq:" + pad(seq), id);
      };
      const aid = hex(16);
      row(aid, { place: "answer:" + aid });
      for (let n = 0; n < 1001; n++) row(hex(16));
      st.put("seq", seq);
      const one = listOf(await since(w, lead, 0));
      const two = one.length ? listOf(await since(w, lead, one[one.length - 1].seq)) : [];
      const three = two.length ? listOf(await since(w, lead, two[two.length - 1].seq)) : [];
      return { ok: C.SINCE_MAX === 1000 && one.length === 1000 && two.length === 1 && three.length === 0,
        detail: "SINCE_MAX " + C.SINCE_MAX + ", pages of " + [one.length, two.length, three.length].join(", ") + " item(s)" };
    }
    /* The lead's list with a removed desk's held rows between its own and an answer row, at a page of three, read to an empty page. */
    async function heldScene() {
      const w = await world({ limits: { sinceMax: 3 } });
      const lead = await sessionOf(w, w.lead), desk = await sessionOf(w, w.desk), other = await sessionOf(w, w.other);
      const ups = [said(await put(w, lead, answerOf(w, 1)))];
      ups.push(said(await put(w, desk, sealAs(w, w.desk, "desks/" + w.deskId + "/f1.ec", 1))));
      ups.push(said(await put(w, lead, sealAs(w, w.lead, "a.ec", 2))));
      ups.push(said(await put(w, desk, sealAs(w, w.desk, "desks/" + w.deskId + "/f2.ec", 2))));
      ups.push(said(await put(w, lead, sealAs(w, w.lead, "b.ec", 3))));
      ups.push(said(await put(w, other, sealAs(w, w.other, "desks/" + w.otherId + "/g.ec", 1))));
      ups.push(said(await put(w, lead, sealAs(w, w.lead, "c.ec", 4))));
      const off = await devices(w, [w.devs[1]]);
      if (!ups.every(u => u === 200) || off.status !== 200) throw new Error("the scene was not set: " + JSON.stringify({ ups, off: said(off) }));
      const read = await readList(w, lead, 3, true);
      return { read, held: w.R.stores.get(w.rt).list("held:").map(([, h]) => h.seq).sort((a, b) => a - b) };
    }
    /* Eight answers in a run, then two root files, at a page of three and at most five rows read for one request. */
    async function boundScene() {
      const w = await world({ limits: { sinceMax: 3, sinceRows: 5 } });
      const lead = await sessionOf(w, w.lead);
      const ups = [];
      for (let n = 1; n <= 8; n++) ups.push(said(await put(w, lead, answerOf(w, n))));
      for (let n = 9; n <= 10; n++) ups.push(said(await put(w, lead, sealAs(w, w.lead, "f" + n + ".ec", n))));
      if (!ups.every(u => u === 200)) throw new Error("the scene was not set: " + JSON.stringify(ups));
      const st = w.R.stores.get(w.rt), list = st.list;
      let rows = 0, page = [];
      st.list = (prefix, opts) => { const r = list.call(st, prefix, opts); if (prefix === "seq:") rows += r.length; return r; };
      try { page = listOf(await since(w, lead, 0)); } finally { st.list = list; }
      return { ok: rows <= 5 && page.length === 0 && C.SINCE_ROWS_MAX >= C.BLOBS_MAX + C.SINCE_MAX, rows,
        detail: "one request read " + rows + " row(s) and served " + page.length + " item(s); SINCE_ROWS_MAX " + C.SINCE_ROWS_MAX
          + " against BLOBS_MAX " + C.BLOBS_MAX + " and SINCE_MAX " + C.SINCE_MAX };
    }

    const ans = await guard(answerScene);
    check(ans.ok === true, "pg1a a team that admitted a desk, its answer row at the head of its sequence: the first page at four holds four items,"
      + " and the client built before this change, which ends at a short page, lists every file: " + (ans.detail || ans.failed));
    const ord = await guard(ordinaryScene);
    check(ord.ok === true, "pg1b an ordinary relay, no limits, an answer row and 1,001 root rows: pages of 1,000 and 1, then none: " + (ord.detail || ord.failed));
    const held = await guard(heldScene);
    const fillOff = await liftCore("plant:since-fill", async () => {
      const h = await heldScene();
      return JSON.stringify(h.read.out.map(x => x[0])) === JSON.stringify(held.read && held.read.out.map(x => x[0]));
    });
    const seqsOf = h => h.read.out.map(x => x[0]);
    const heldOk = !!held.read && held.held.length === 2 && JSON.stringify(seqsOf(held)) === JSON.stringify(seqsOf(held).slice().sort((a, b) => a - b))
      && new Set(held.read.out.map(x => x[1])).size === held.read.out.length && held.held.every(s => held.read.out.some(x => x[0] === s));
    check(heldOk && fillOff.turned && fillOff.back, "pg1c the lead's list, a removed desk's two held rows among its own and an answer row, at a page of three:"
      + " served once each in seq order, the same rows in the same order as since served them before it filled its pages (the fill lifted): "
      + (held.read ? "seqs " + seqsOf(held).join(",") + ", held at " + held.held.join(",") + ", " : held.failed + ", ") + how(fillOff));
    const bound = await guard(boundScene);
    check(bound.ok === true, "pg1d eight answer rows in a run at a page of three and a bound of five rows: one request reads no more than five, and the"
      + " bound stands above what a team can hold: " + (bound.detail || bound.failed));
    const LIFTS = [
      ["since-fill", "pg1a", "the first page holds three and the present reading stops there", async () => (await guard(answerScene)).ok !== true],
      ["since-fill", "pg1b", "the ordinary first page holds 999", async () => (await guard(ordinaryScene)).ok !== true],
      ["since-rows", "pg1d", "one request reads every row", async () => { const b = await guard(boundScene); return b.rows > 5; }],
    ];
    const base = { pg1a: ans.ok === true, pg1b: ord.ok === true, pg1d: bound.ok === true };
    let n = 0;
    for (const [tag, leg, say, turns] of LIFTS) {
      const p = await liftCore("plant:" + tag, turns);
      check(base[leg] && p.turned && p.back, "pg1" + String.fromCharCode(101 + n++) + " lifting plant:" + tag + " turns " + leg + " red (" + say
        + "), and the product file is never written: " + how(p));
    }
  }

  /* ---- 1013b: an addressed place, to:<desk id> (board 1013, piece 2) ---- */
  {
    const how = p => p.detail.split("\n")[0] + ", sha " + (p.back ? "unchanged" : "CHANGED");
    const CAP = C.ADDRESSED_MAX || 50, MAXB = 64 * 1024;
    const listed = (r, id) => r.status === 200 && Array.isArray(r.json) && r.json.some(e => e.meta && e.meta.id === id);
    const put2 = (w, tok, who, to, counter, extra) => {
      const b = sealAs(w, who, "desks/x/note.json", counter, extra);
      b.place = to;
      return put(w, tok, b).then(r => ({ r, b }));
    };
    async function toScene(opts) {
      const w = await world(opts);
      const third = keyPair(true), cId = "k-" + hex(8);
      const dev3 = await devices(w, w.devs.concat([{ id: third.keyId, pub: third.pub, desk: cId }]));
      const sA = await sessionOf(w, w.desk), sB = await sessionOf(w, w.other), sC = await sessionOf(w, third), sL = await sessionOf(w, w.lead);
      const toB = "to:" + w.otherId, toC = "to:" + cId;
      const out = { dev3: dev3.status };
      const sent = await put2(w, sA, w.desk, toB, 1);
      out.sent = sent.r.status;
      out.listB = listed(await since(w, sB), sent.b.id);
      out.listC = listed(await since(w, sC), sent.b.id);
      out.listL = listed(await since(w, sL), sent.b.id);
      out.listA = listed(await since(w, sA), sent.b.id);
      const rB = await getBlob(w, sB, sent.b.id);
      out.readB = rB.status === 200 && !!rB.meta && rB.meta.place === toB;
      out.readC = await getBlob(w, sC, sent.b.id);
      out.readL = await getBlob(w, sL, sent.b.id);
      out.readA = await getBlob(w, sA, sent.b.id);
      /* over 64 KB, a recipient that is not on the team, one that is the writer itself, and the lead writing there */
      out.big = (await put2(w, sA, w.desk, toB, 2, { body: "x".repeat(MAXB + 1000) })).r;
      out.stranger = (await put2(w, sA, w.desk, "to:k-" + hex(8), 3)).r;
      out.self = (await put2(w, sA, w.desk, "to:" + w.deskId, 4)).r;
      const leadB = sealAs(w, w.lead, "x.json", 1); leadB.place = toB;
      out.lead = await put(w, sL, leadB);
      /* a writer holding no seat opens no session */
      out.seatless = await helloAs(w, w.desk, { seat: null });
      /* a non-addressee cannot remove it; the addressee can */
      const cDel = sealAs(w, third, "x.json", 1, { kind: "delete", supersedes: sent.b.id }); cDel.place = toB;
      out.delC = await put(w, sC, cDel);
      const bDel = sealAs(w, w.other, "x.json", 1, { kind: "delete", supersedes: sent.b.id }); bDel.place = toB;
      out.delB = await put(w, sB, bDel);
      const after = await since(w, sB);
      out.goneB = !listed(after, sent.b.id);
      out.tombC = listed(await since(w, sC), bDel.id) || listed(await since(w, sL), bDel.id);
      const ra = await getBlob(w, sB, sent.b.id); out.readAfter = ra.status !== 200; out.raS = ra.status;
      /* the cap: A and B send half each to C, the next is refused, and room comes back when C removes one */
      let ca = 10, cb = 10, ok = 0, first = null;
      for (let i = 0; i < CAP; i++) {
        const r = i % 2 ? await put2(w, sA, w.desk, toC, ca++) : await put2(w, sB, w.other, toC, cb++);
        if (r.r.status === 200) { ok++; if (!first) first = r.b; }
      }
      out.filled = ok;
      out.full = (await put2(w, sA, w.desk, toC, ca++)).r;
      const free = first ? sealAs(w, third, "x.json", 2, { kind: "delete", supersedes: first.id }) : null;
      if (free) { free.place = toC; out.freed = (await put(w, sC, free)).status; }
      out.again = (await put2(w, sA, w.desk, toC, ca++)).r.status;
      return out;
    }
    const sc = await toScene();
    const goodSc = o => o.dev3 === 200 && o.sent === 200 && o.listB && !o.listC && !o.listL && !o.listA && o.readB;
    check(goodSc(sc) && refused(sc.readC, "missing") && refused(sc.readL, "missing") && refused(sc.readA, "missing"),
      "1013ba a member's blob at to:B is listed to B's session alone and served to B alone: the lead, a third member and the writer are told missing and see nothing in their lists: "
      + JSON.stringify({ sent: sc.sent, listB: sc.listB, listC: sc.listC, listL: sc.listL, listA: sc.listA, readB: sc.readB, readC: sc.readC && sc.readC.status, readL: sc.readL && sc.readL.status }));
    check(refused(sc.big, "blob-size") && refused(sc.stranger, "not-enrolled") && refused(sc.self, "outside-place") && refused(sc.lead, "outside-place"),
      "1013bb a blob over 64 KB is refused blob-size, one to a desk not on the team not-enrolled, one to the writer itself and one from the lead outside-place: "
      + JSON.stringify([sc.big, sc.stranger, sc.self, sc.lead].map(r => r.json && r.json.error)));
    check(sc.filled === CAP && refused(sc.full, "recipient-full") && sc.freed === 200 && sc.again === 200 && C.ADDRESSED_MAX === 50
      && B.REASONS["recipient-full"] === "That desk already has as many items waiting as the relay holds.",
    "1013bc a desk with " + CAP + " items waiting is refused the next, recipient-full, and room comes back when it removes one: " + JSON.stringify({ filled: sc.filled, full: sc.full && sc.full.json, freed: sc.freed, again: sc.again }));
    check(refused(sc.seatless, "seat-lapsed"), "1013bd a writer holding no seat opens no session, so writes nothing: " + (sc.seatless.json && sc.seatless.json.error));
    check(refused(sc.delC, "outside-place") && sc.delB.status === 200 && sc.goneB && !sc.tombC && sc.readAfter,
      "1013be the addressee removes an item once read, nobody else can, and the removal is listed to the addressee alone: " + JSON.stringify({ delC: sc.delC.json && sc.delC.json.error, delB: sc.delB, goneB: sc.goneB, tombC: sc.tombC, raS: sc.raS }));
    let sealed = false, sealedPlace = null;
    const k0 = keyPair(true);
    try {
      sealedPlace = B.seal({ relayTeamId: hex(16), epoch: 1, teamKey: crypto.randomBytes(32), writer: { keyId: k0.keyId, privateKey: k0.privateKey },
        path: "x.json", body: "b", counter: 1, place: "to:k-" + hex(8), kind: "file" }).place;
      sealed = true;
    } catch { sealed = false; }
    check(sealed && /^to:k-/.test(sealedPlace) && !!B.TO_PLACE_RE && B.TO_PLACE_RE.test("to:k-abcdef12") && !B.TO_PLACE_RE.test("to:") && !B.TO_PLACE_RE.test("desk:k-abcdef12"),
      "1013bf the desk's sealer takes a place of to:<desk id> and the place pattern names no other: " + sealedPlace);
    {
      const LIFTS = [
        ["to-since", "the list shows it to every session", async () => { const o = await toScene(); return o.listC === true || o.listL === true; }],
        ["to-blob", "any member reads it", async () => { const o = await toScene(); return o.readC.status === 200 || o.readL.status === 200; }],
        ["to-recipient", "a desk not on the team is written to", async () => { const o = await toScene(); return o.stranger.status === 200; }],
        ["to-cap", "the desk is never full", async () => { const o = await toScene(); return o.full.status === 200; }],
        ["to-size", "the 64 KB limit is the team's", async () => { const o = await toScene(); return o.big.status === 200; }],
      ];
      let n = 0;
      for (const [tag, say, turns] of LIFTS) {
        if (PLANTS_OFF) { skip("1013bg" + String.fromCharCode(97 + n++) + " lifting plant:" + tag + " turns the 1013b legs red"); continue; }
        const p = await liftCore("plant:" + tag, turns);
        check(goodSc(sc) && p.turned && p.back, "1013bg" + String.fromCharCode(97 + n++) + " lifting plant:" + tag + " turns the 1013b legs red (" + say + "), and the product file is never written: " + how(p));
      }
    }
    /* ---- 1013bh: an addressed item the desk never takes goes after thirty days, its slot with it (board 1013, N1 of the test architect) ---- */
    async function keepScene() {
      const w = await world();
      const third = keyPair(true), cId = "k-" + hex(8);
      const dev3 = await devices(w, w.devs.concat([{ id: third.keyId, pub: third.pub, desk: cId }]));
      let sA = await sessionOf(w, w.desk), sB = await sessionOf(w, w.other), sL = await sessionOf(w, w.lead);
      const toB = "to:" + w.otherId, toC = "to:" + cId;
      const out = { dev3: dev3.status };
      const one = await put2(w, sA, w.desk, toB, 1);
      let ca = 10, cb = 10;
      for (let i = 0; i < CAP; i++) { if (i % 2) await put2(w, sA, w.desk, toC, ca++); else await put2(w, sB, w.other, toC, cb++); }
      out.fullBefore = (await put2(w, sA, w.desk, toC, ca++)).r;
      const store = () => w.R.stores.get(w.rt);
      out.rowBefore = store().get("blob:" + one.b.id) !== undefined;
      w.R.clock.now += C.KEEP_MS - MIN;
      sA = await sessionOf(w, w.desk); sB = await sessionOf(w, w.other); sL = await sessionOf(w, w.lead);
      out.listedInside = listed(await since(w, sB), one.b.id);
      out.fullInside = (await put2(w, sA, w.desk, toC, ca++)).r;
      w.R.clock.now += 2 * MIN;
      sA = await sessionOf(w, w.desk); sB = await sessionOf(w, w.other); sL = await sessionOf(w, w.lead);
      out.readPast = await getBlob(w, sB, one.b.id);
      out.freed = (await put2(w, sA, w.desk, toC, ca++)).r;
      out.listedPast = listed(await since(w, sB), one.b.id);
      await since(w, sL);
      out.rowAfter = store().get("blob:" + one.b.id) !== undefined;
      out.tombAfter = store().get("tomb:" + one.b.id) !== undefined;
      return out;
    }
    const kp = await keepScene();
    check(kp.dev3 === 200 && kp.rowBefore && refused(kp.fullBefore, "recipient-full") && kp.listedInside === true && refused(kp.fullInside, "recipient-full")
      && refused(kp.readPast, "expired") && kp.listedPast === false && kp.freed.status === 200,
      "1013bh an item addressed to a desk, never taken, is served and held against the desk's " + CAP + " slots up to thirty days, and past them is told expired, left out of its list, and its slot is free again: "
      + JSON.stringify({ fullBefore: kp.fullBefore.json, listedInside: kp.listedInside, fullInside: kp.fullInside.json, readPast: kp.readPast.json, listedPast: kp.listedPast, freed: kp.freed.status }));
    check(kp.rowAfter === false && kp.tombAfter === true,
      "1013bi the same item is taken out of the relay's store at the first list or upload after thirty days, its id kept as an expired tombstone: "
      + JSON.stringify({ rowAfter: kp.rowAfter, tombAfter: kp.tombAfter }));
    {
      const LIFTS = [
        ["to-keep", "bh", "the item is served and holds its slot for ever", async () => { const o = await keepScene(); return o.listedPast === true || o.freed.status !== 200; }],
        ["to-keep-row", "bi", "the item is never taken out of the store", async () => { const o = await keepScene(); return o.rowAfter === true; }],
      ];
      for (const [tag, leg, say, turns] of LIFTS) {
        if (PLANTS_OFF) { skip("1013bj" + leg + " lifting plant:" + tag + " turns 1013" + leg + " red"); continue; }
        const p = await liftCore("plant:" + tag, turns);
        check(kp.rowAfter === false && p.turned && p.back, "1013bj" + leg + " lifting plant:" + tag + " turns 1013" + leg + " red (" + say + "), and the product file is never written: " + how(p));
      }
    }
    /* ---- 1013bk: an item addressed to a desk still on the team outlives its writer's removal for its addressee, to the removal's grace
       (the relay-admission review's class B); the lead still never reads it ---- */
    async function heldToScene() {
      const w = await world();
      const sA = await sessionOf(w, w.desk);
      const toB = "to:" + w.otherId;
      const sent = await put2(w, sA, w.desk, toB, 1);
      const out = { sent: sent.r.status };
      out.dropped = (await devices(w, [w.devs[1]])).status;
      let sB = await sessionOf(w, w.other);
      const sL = await sessionOf(w, w.lead);
      out.listB = listed(await since(w, sB), sent.b.id);
      const rB = await getBlob(w, sB, sent.b.id);
      out.readB = rB.status === 200 && !!rB.meta && rB.meta.place === toB;
      out.listL = listed(await since(w, sL), sent.b.id);
      out.readL = await getBlob(w, sL, sent.b.id);
      w.R.clock.now += C.REMOVED_KEEP_MS + MIN;
      sB = await sessionOf(w, w.other);
      out.listPast = listed(await since(w, sB), sent.b.id);
      out.readPast = (await getBlob(w, sB, sent.b.id)).status;
      return out;
    }
    const hk = await heldToScene();
    const goodHk = o => o.sent === 200 && o.dropped === 200 && o.listB === true && o.readB === true && o.listL === false && refused(o.readL, "missing")
      && o.listPast === false && o.readPast !== 200;
    check(goodHk(hk), "1013bk an item addressed to a desk still on the team, its writer then removed, is listed to and served to that desk until the removal's grace ends,"
      + " the lead told missing and seeing nothing, and past the grace neither listed nor served: "
      + JSON.stringify({ sent: hk.sent, dropped: hk.dropped, listB: hk.listB, readB: hk.readB, listL: hk.listL, readL: hk.readL && hk.readL.status, listPast: hk.listPast, readPast: hk.readPast }));
    {
      const LIFTS = [
        ["held-to-since", "the addressee's list leaves the held item out", async () => (await heldToScene()).listB !== true],
        ["held-to-blob", "the addressee is told the held item is missing", async () => (await heldToScene()).readB !== true],
      ];
      let n = 0;
      for (const [tag, say, turns] of LIFTS) {
        const id = "1013bl" + String.fromCharCode(97 + n++);
        if (PLANTS_OFF) { skip(id + " lifting plant:" + tag + " turns 1013bk red"); continue; }
        const p = await liftCore("plant:" + tag, turns);
        check(goodHk(hk) && p.turned && p.back, id + " lifting plant:" + tag + " turns 1013bk red (" + say + "), and the product file is never written: " + how(p));
      }
    }
  }

  /* ---- 969: no plant wrote a product file (the test architect's condition H1, board 935) ---- */
  {
    const now = productShas(), paths = Object.keys(PRODUCT_AT_START);
    const changed = paths.filter(p => now[p] !== PRODUCT_AT_START[p]).concat(Object.keys(now).filter(p => !(p in PRODUCT_AT_START)));
    /* Outside the repository: a relative path that climbs out of it, or, where the scratch folder is on another drive, no relative
       path at all (path.relative then answers the absolute one; a hosted machine's checkout and temp folder are on two drives). */
    const rel = path.relative(ROOT, WORK);
    const outside = path.isAbsolute(rel) || rel.split(path.sep)[0] === "..";
    check(paths.length > 10 && changed.length === 0 && copies > 0 && outside,
      "969a no plant wrote a product file: all " + paths.length + " files under relay/ and shell/relay/ have the sha256 they had before the first leg,"
      + " after " + copies + " copies made for the plants under " + (outside ? "a folder outside the repository" : "THE REPOSITORY") + (changed.length ? ", changed: " + changed.join(" ") : ""));
  }
}

try { await main(); }
catch (e) { check(false, "harness: " + (e && e.stack ? e.stack : e)); }
/* The plants' copies were made under WORK alone, and the run takes them away. */
try { fs.rmSync(WORK, { recursive: true, force: true }); } catch { /* a temp folder */ }
console.log("#counts checks=" + asserted + " skipped=" + skipped + " failed=" + failed + " expected=" + EXPECTED);
if (asserted + skipped < EXPECTED) {
  console.log("SUITE DID NOT COMPLETE: " + (asserted + skipped) + " of " + EXPECTED + " checks ran");
  process.exit(78);
}
console.log(failed ? "  RESULT: FAIL " + failed + " of " + asserted : "  RESULT: ok " + asserted + " check(s)");
/* CAPPED AT 63, as every driver here: an exit code is read modulo 256. */
process.exit(Math.min(failed, 63));
