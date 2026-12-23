/* THE SEATS OF A TEAM, AT THE RELAY AND THE DESK: the strict arm of a team whose licence follows Entra (decision 49, option (b)), and
 * the ordinary arm, a current certificate of any licence for every other team's desks and every invitation. node tests/relay-seats.mjs
 * Over relay/worker.mjs on relay/test/stand-ins.cjs, as relay-unit runs it, and shell/relay/channel.cjs over that relay: each timeline
 * leg at the window W of seven days and of one day, the ruling still open; each guard lifted or planted in a copy turns its named leg red,
 * and no product file is written. Node builtins only, no window. */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import { createRequire } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";
import { shellText, fileOf } from "./shell-code.cjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const require = createRequire(import.meta.url);
const WORK = fs.mkdtempSync(path.join(os.tmpdir(), "relay-seats-plants-"));
/* The floor: every leg below runs, or the file says it did not complete. */
const EXPECTED = 388; /* a lead removed, refused past the span: + 11 legs (s36f to s36p) + 10 plants; the member mark went: - 5 legs, - 4 plants; a desk holding a certificate naming the code, refused and renewed to the mark: + 1 leg (d4b); sign out everywhere, live: + 1 leg (d34a) + 4 plants; the press of Ask again went with its path: - 1 plant; a lost withdrawal settled on every certificate and asked again: + 1 leg (d32b) + 4 plants; 352 less the plant rows whose line went with the invitation by token, plus invite-freed at s30g;  a team ended read by the desk's channel: + 1 leg (d15c) + 1 plant; a move's knock from the desk's channel: + 1 leg (d15b) + 1 plant; the team-end notice and a move's knocks: + 4 legs (s37c to s37f) + 7 plants; the move door and the team-end notice's fields: + 2 legs (s37a, s37b) + 7 plants; the service's freed notice: + 5 legs (s36a to s36e) + 10 plants; a release toward the lead's trial: + 1 (s32u) + 1 plant; an unsent request's brief hold: + 1 (its plant); the team's unsent requests capped: + 2 (s31d and its plant); the door's own licence past the hourly rate: + 2 (s31c and its plant)+ the heirFreedAny plant; + s35e and its plant (a lead not freed moves to its own new key); + s35d and its plant (a release stands in for no heir's proof); + 3 legs (the lead seat's mark at a handover, a desk seat's certificate is no lead's, the heir is another person) + 9 plants; a trial's grant over a running paid end: + 1 (s32t) + 6 plants */
const PLANTS_OFF = process.env.ETIUDA_PLANTS === "off";
/* ETIUDA_PLANT_ONLY, a comma list of plant tags or planted names: only those plants run, every other is skipped, so one plant is proved
   alone without the whole sweep. */
const PLANT_ONLY = (process.env.ETIUDA_PLANT_ONLY || "").split(",").map(s => s.trim()).filter(Boolean);
const plantSkipped = tag => PLANTS_OFF || (PLANT_ONLY.length > 0 && PLANT_ONLY.indexOf(typeof tag === "object" ? tag.name : tag) < 0);

let asserted = 0, failed = 0, skipped = 0;
function check(ok, line) {
  asserted++;
  if (ok) console.log("  ok   " + line);
  else { failed++; console.log("  FAIL " + line); }
}
function skip(line) { skipped++; console.log("  SKIP  " + line); }

const MIN = 60 * 1000, HOUR = 60 * MIN, DAY = 24 * HOUR;
/* The keep of a request at the relay (relay/core.cjs KEEP_MS). */
const KEEP_MS = 30 * DAY;
/* The certificate span on an Entra licence: seven days until it is ruled, and one day beside it, so the ruling is one line. */
const WINDOWS = [["W=7d", 7 * DAY], ["W=1d", DAY]];
const T0 = Date.UTC(2026, 10, 16, 9);
const SPKI = Buffer.from("302a300506032b6570032100", "hex");
const hex = n => crypto.randomBytes(n).toString("hex");
const sha = s => crypto.createHash("sha256").update(s).digest("hex");
function keyPair(branch) {
  const p = crypto.generateKeyPairSync("ed25519");
  const pub = p.publicKey.export({ type: "spki", format: "der" }).subarray(SPKI.length).toString("hex");
  return { keyId: branch ? "k-" + sha(Buffer.from(pub, "hex")).slice(0, 16) : pub, pub, privateKey: p.privateKey };
}
const signHex = (key, bytes) => crypto.sign(null, bytes, key.privateKey).toString("hex");
/* A seat certificate in the shape before the mark: the person's code in the mark's place, signed over that layout. Older relays take only
   this shape. A relay refusing it beside a service still issuing it sends every desk into one renewal that comes back with the code, then
   an hour's wait on the throttle, Studio alike; so the two deploy together, the service first and the relay within one minute. */
function codeShaped(c) {
  const code = "ABCDEFGHJKMNPQRS", o = Object.assign({}, c, { code });
  delete o.mark;
  o.sig = Object.assign({}, c.sig, { value: signHex(K.DELEGATE, C.certBytes(Object.assign({}, c, { mark: code }))) });
  return o;
}

let B = null, C = null, S = null, K = null, W = null;
/* A copy of relay/team.cjs a plant runs the team's objects over, or null for the product's. */
let TEAM_COPY = null;

async function call(R, method, p, o) {
  const opts = o || {};
  const headers = {};
  if (opts.token) headers.authorization = "Bearer " + opts.token;
  if (opts.from) headers["cf-connecting-ip"] = opts.from;
  const init = { method, headers };
  if (opts.json !== undefined && method !== "GET") { init.body = JSON.stringify(opts.json); init.duplex = "half"; }
  const res = await W.fetch(new Request("https://relay.test" + p, init), R.env);
  const bytes = Buffer.from(await res.arrayBuffer());
  let json = null;
  try { json = JSON.parse(bytes.toString("utf8")); } catch { json = null; }
  return { status: res.status, json, lapse: res.headers.get("etiuda-lapse") };
}
const said = r => (r && r.json && r.json.error) || (r && r.status);
const refused = (r, reason) => !!r && r.status === 403 && !!r.json && r.json.error === reason && r.json.said === B.REASONS[reason]
  && Object.keys(r.json).sort().join() === "error,said";
const opened = r => !!r && r.status === 200 && !!r.json && /^[0-9a-f]{64}$/.test(String(r.json.session));

/* A grant around `at`: issued then, running 30 days, paid, its seats where given. */
function grantAt(leadPub, at, seats, o) {
  const fields = Object.assign({ issued: at, until: at + 30 * DAY }, seats === undefined ? {} : { seats }, (o && o.fields) || {});
  return K.grantFor(leadPub, at, Object.assign({}, o || {}, { fields }));
}
/* A certificate as the licence service signs one (the kit's certFor). */
const certFor = (deskPub, licence, issued, span, o) => K.certFor(deskPub, licence, issued, span, o);
/* A service key of the test's own, delegated by the test root, so a list can revoke it and leave K.DELEGATE standing. */
function serviceKey() {
  const k = keyPair(false);
  return { id: "svc-" + k.pub.slice(0, 12), pub: k.pub, privateKey: k.privateKey };
}
function revokedText(keys) {
  const sorted = keys.slice().sort();
  const doc = { kind: "etiuda-revocations", format: 1, serial: 1, keys: sorted, sig: { alg: "ed25519", keyId: K.ROOT.id, value: "" } };
  doc.sig.value = crypto.sign(null, C.revocationBytes(doc), K.ROOT.privateKey).toString("hex");
  return JSON.stringify(doc);
}

/* A team: its lead, and desks enrolled, by name. `seats` the first grant's seats, or none for an ordinary team. */
async function team(o) {
  const opts = o || {};
  const R = S.relayEnv(Object.assign({ roots: K.ROOTS }, TEAM_COPY ? { team: TEAM_COPY } : {}));
  R.clock.now = opts.at || T0;
  const w = { R, rt: hex(16), lead: keyPair(false), rev: 0, desks: {}, licence: opts.licence || hex(16) };
  const seats = opts.seats === undefined ? undefined : opts.seats === true ? { licence: w.licence, live: R.clock.now } : opts.seats;
  const fields = Object.assign({}, opts.paid === false ? { paid: false } : {}, opts.until ? { until: opts.until } : {});
  const grant = grantAt(w.lead.pub, R.clock.now, seats, Object.keys(fields).length ? { fields } : undefined);
  w.firstGrant = grant;
  w.made = await call(R, "POST", "/relay/v1/teams", { json: K.createBody(w.rt, w.lead, R.clock.now, b => signHex(w.lead, b), { grant }) });
  const names = opts.desks || ["a", "b", "c"];
  for (const n of names) w.desks[n] = Object.assign(keyPair(true), { place: "k-" + hex(8) });
  w.enrolled = names.length ? await devicesOf(w, names) : { status: 200 };
  if (w.made.status !== 200 || w.enrolled.status !== 200) throw new Error("the team was not made: " + said(w.made) + " " + said(w.enrolled));
  return w;
}
/* The lead's own certificate as its Studio holds it after its last proof: issued now, of the licence the team holds, or none where it
   holds none. Each helper below carries it, as Studio does on every call that changes the team. */
function leadSeatOf(w) {
  const st = w.R.stores.get(w.rt), seats = st && st.get("seats"), tl = st && st.get("teamLicence");
  const lic = seats && seats.licence ? seats.licence : tl && tl.licence ? tl.licence : null;
  return lic ? certFor(w.lead.pub, lic, w.R.clock.now, DAY, { lead: true }) : undefined;
}
const withLeadSeat = (w, body) => { const seat = leadSeatOf(w); return seat ? Object.assign(body, { seat }) : body; };
function devicesOf(w, names) {
  const keys = names.map(n => ({ id: w.desks[n].keyId, pub: w.desks[n].pub, desk: w.desks[n].place }));
  const rev = w.rev + 1, t = w.R.clock.now;
  return call(w.R, "POST", "/relay/v1/t/" + w.rt + "/devices", { json: withLeadSeat(w, { keys, rev, t, sig: signHex(w.lead, C.devicesBytes(w.rt, rev, t, keys)) }) })
    .then(r => { if (r.status === 200) w.rev = rev; return r; });
}
/* A desk's session: a challenge, then the key's hello, carrying `seat` where given and the fields of `more` (a withdrawal asked). */
async function session(w, key, seat, more) {
  const ch = await call(w.R, "POST", "/relay/v1/t/" + w.rt + "/hello", { json: {} });
  const n = ch.json && ch.json.challenge;
  const body = Object.assign({ challenge: n, key: key.keyId, pub: key.pub, sig: signHex(key, C.helloBytes(w.rt, n, key.keyId)) }, more || {});
  if (seat !== undefined) body.seat = seat;
  return call(w.R, "POST", "/relay/v1/t/" + w.rt + "/session", { json: body });
}
const renew = (w, grant) => call(w.R, "POST", "/relay/v1/t/" + w.rt + "/grant", { json: { grant } });
/* A desk "proving": the licence service gives it a certificate issued now, running `span`. */
function prove(w, name, span) {
  const d = w.desks[name];
  d.cert = certFor(d.pub, w.licence, w.R.clock.now, span);
  return d.cert;
}
const sessionAs = (w, name) => session(w, w.desks[name], w.desks[name].cert);
const storeOf = w => w.R.stores.get(w.rt);
/* A scene that throws is that leg red, and the run goes on. */
const safe = async fn => { try { return await fn(); } catch (e) { return { ok: false, detail: "threw " + (e && e.message ? e.message : e) }; } };
const brief = o => JSON.stringify(o);

async function main() {
  try {
    B = require(path.join(ROOT, "shell", "relay", "blob.cjs"));
    C = require(path.join(ROOT, "relay", "core.cjs"));
    S = require(path.join(ROOT, "relay", "test", "stand-ins.cjs"));
    K = require(path.join(ROOT, "relay", "test", "grant-kit.cjs"));
    const WORKER = await import(pathToFileURL(path.join(ROOT, "relay", "worker.mjs")).href);
    W = WORKER.routeWith(K.ROOTS, env => env.NOW());
  } catch (e) { check(false, "0a the relay's modules load - " + e.message); return; }
  const M = C.SEAT_MARGIN_MS;
  check(M === HOUR && Number.isSafeInteger(C.CERT_SPAN_MS) && WINDOWS.every(([, w]) => w <= C.CERT_SPAN_MS),
    "0b the margin M is one hour, named once as SEAT_MARGIN_MS, and each window this file runs fits a certificate's span: M " + M / MIN + " min");

  /* ---- the scenes. Each answers { ok, detail }. ---- */

  /* O2 and the lead: a current certificate of the grant's licence opens a desk's session and its reads; the lead's with none is refused. */
  async function opensScene(span) {
    const w = await team({ seats: true });
    const c = prove(w, "a", span);
    const s = await sessionAs(w, "a");
    const read = opened(s) ? await call(w.R, "GET", "/relay/v1/t/" + w.rt + "/since/0", { token: s.json.session }) : { status: 0 };
    const lead = await session(w, w.lead);
    const seen = storeOf(w).get("seatSeen");
    const ok = opened(s) && read.status === 200 && refused(lead, "seat-lapsed") && !!seen && seen.issued === c.issued && seen.licence === w.licence;
    return { ok, detail: brief({ desk: said(s), since: read.status, leadWithoutCertificate: said(lead), seen: !!seen }) };
  }
  /* O5: a desk sending no certificate is refused on an Entra team and on an ordinary team; on an ordinary team one sending a current
     certificate opens, and nothing of seats is stored. */
  async function noCertScene() {
    const w = await team({ seats: true });
    const none = await session(w, w.desks.a);
    const o = await team({});
    const plainS = await session(o, o.desks.a);
    const withS = await session(o, o.desks.b, certFor(o.desks.b.pub, o.licence, o.R.clock.now, 7 * DAY));
    const keys = storeOf(o).dump().map(([k]) => k);
    const ok = refused(none, "seat-lapsed") && refused(plainS, "seat-lapsed") && opened(withS) && !keys.some(k => /^(seat|pr:)/.test(k));
    return { ok, detail: brief({ entraNone: said(none), ordinaryNone: said(plainS), ordinaryWithCert: said(withS), seatRows: keys.filter(k => /^(seat|pr:)/.test(k)) }) };
  }
  /* O6: a certificate that is not this team's current seat is refused, each alike. */
  async function wrongCertScene() {
    const w = await team({ seats: true });
    const svc = serviceKey(), now = w.R.clock.now, a = w.desks.a, other = keyPair(true);
    const viaSvc = K.delegationFor(now, { fields: { may: ["licence"], key: { id: svc.id, pub: svc.pub } } });
    w.R.env.REVOKED = revokedText([svc.pub]);
    const cases = {
      otherLicence: certFor(a.pub, hex(16), now, 7 * DAY),
      otherDesk: certFor(other.pub, w.licence, now, 7 * DAY),
      forged: certFor(a.pub, w.licence, now, 7 * DAY, { forger: { privateKey: other.privateKey } }),
      revokedKey: certFor(a.pub, w.licence, now, 7 * DAY, { signer: svc, via: viaSvc }),
      notLicence: certFor(a.pub, w.licence, now, 7 * DAY, { via: K.delegationFor(now) }),
      pastSpan: certFor(a.pub, w.licence, now, 31 * DAY),
      ahead: certFor(a.pub, w.licence, now + 6 * MIN, 7 * DAY),
      notACert: { kind: "etiuda-seat-certificate" },
      text: "seat",
    };
    const got = {};
    for (const [n, c] of Object.entries(cases)) got[n] = await session(w, a, c);
    const good = await session(w, a, certFor(a.pub, w.licence, now, 7 * DAY));
    const ok = Object.values(got).every(r => refused(r, "seat-lapsed")) && opened(good);
    return { ok, detail: brief(Object.assign({}, ...Object.entries(got).map(([n, r]) => ({ [n]: said(r) })), { good: said(good) })) };
  }
  /* O3, the licence service down for everyone: no grant and no certificate after T0; every desk's certificate runs out and every
     desk still opens, at the margin and days past it. */
  async function serviceDownScene(span) {
    const w = await team({ seats: true });
    for (const n of ["a", "b", "c"]) prove(w, n, span);
    for (const n of ["a", "b", "c"]) await sessionAs(w, n);
    const at = [span + M + MIN, span + 3 * DAY, span + 9 * DAY];
    const rows = [];
    for (const dt of at) { w.R.clock.now = T0 + dt; for (const n of ["a", "b", "c"]) rows.push(await sessionAs(w, n)); }
    return { ok: rows.every(opened), detail: brief({ sessions: rows.length, opened: rows.filter(opened).length }) };
  }
  /* The outage, Microsoft down for everyone: the service answers and the lead's Studio renews the grant twice a day, but no proof
     succeeds, so each grant's live stays where proofs stopped; nobody is cut. */
  async function microsoftDownScene(span) {
    const w = await team({ seats: true });
    for (const n of ["a", "b", "c"]) prove(w, n, span);
    const stopped = w.R.clock.now, rows = [], renewals = [];
    for (let t = 12 * HOUR; t <= span + 3 * DAY; t += 12 * HOUR) {
      w.R.clock.now = T0 + t;
      renewals.push((await renew(w, grantAt(w.lead.pub, w.R.clock.now, { licence: w.licence, live: stopped }))).status);
      if (t > span + M) for (const n of ["a", "b", "c"]) rows.push(await sessionAs(w, n));
    }
    const ok = renewals.every(s => s === 200) && rows.length > 0 && rows.every(opened);
    return { ok, detail: brief({ renewals: renewals.length, sessions: rows.length, opened: rows.filter(opened).length }) };
  }
  /* O4, removal seen through colleagues: a is removed at once and never proves again; b and c prove daily. a opens until a colleague's
     certificate issued at least M past a's end has been taken at a session, and is refused from then; b and c are never refused. */
  async function removedByColleagueScene(span) {
    const w = await team({ seats: true });
    for (const n of ["a", "b", "c"]) prove(w, n, span);
    const aEnd = w.desks.a.cert.until, colleagues = [];
    let beforeMargin = null, afterMargin = null;
    for (let t = DAY; t < span; t += DAY) {
      w.R.clock.now = T0 + t;
      for (const n of ["b", "c"]) { prove(w, n, span); colleagues.push(await sessionAs(w, n)); }
    }
    w.R.clock.now = aEnd + M - MIN;
    prove(w, "b", span);
    colleagues.push(await sessionAs(w, "b"));
    beforeMargin = await sessionAs(w, "a");
    w.R.clock.now = aEnd + M;
    prove(w, "c", span);
    colleagues.push(await sessionAs(w, "c"));
    afterMargin = await sessionAs(w, "a");
    w.R.clock.now += 30 * MIN;
    const later = await sessionAs(w, "a");
    const ok = opened(beforeMargin) && refused(afterMargin, "seat-lapsed") && refused(later, "seat-lapsed") && colleagues.every(opened);
    return { ok, detail: brief({ beforeMargin: said(beforeMargin), atMargin: said(afterMargin), later: said(later), colleaguesOpened: colleagues.filter(opened).length + "/" + colleagues.length }) };
  }
  /* O4, removal seen through the grant: a team whose colleagues have not met the relay since, and whose lead's Studio renews the grant
     with the licence's live; a is refused once that live is M past a's end, and not before. */
  async function removedByGrantScene(span) {
    const w = await team({ seats: true });
    prove(w, "a", span);
    const aEnd = w.desks.a.cert.until;
    w.R.clock.now = aEnd + 2 * HOUR;
    const r1 = await renew(w, grantAt(w.lead.pub, w.R.clock.now, { licence: w.licence, live: aEnd + M - MIN }));
    const before = await sessionAs(w, "a");
    w.R.clock.now += MIN;
    const r2 = await renew(w, grantAt(w.lead.pub, w.R.clock.now, { licence: w.licence, live: aEnd + M }));
    const after = await sessionAs(w, "a");
    const ok = r1.status === 200 && r2.status === 200 && opened(before) && refused(after, "seat-lapsed");
    return { ok, detail: brief({ liveBelowMargin: said(before), liveAtMargin: said(after) }) };
  }
  /* One person's renewal failing (a password reset, a Conditional Access rule) while colleagues' succeed: the relay sees what it sees
     of a removal, so a is refused after its end and the margin; and the moment a's desk holds a new certificate it opens again. */
  async function oneFailsScene(span) {
    const w = await team({ seats: true });
    for (const n of ["a", "b"]) prove(w, n, span);
    w.R.clock.now = w.desks.a.cert.until + M;
    prove(w, "b", span);
    const b = await sessionAs(w, "b");
    const stuck = await sessionAs(w, "a");
    w.R.clock.now += 5 * MIN;
    prove(w, "a", span);
    const back = await sessionAs(w, "a");
    const ok = opened(b) && refused(stuck, "seat-lapsed") && opened(back);
    return { ok, detail: brief({ colleague: said(b), failing: said(stuck), signedInAgain: said(back) }) };
  }
  /* (2) A team of one desk. Its own renewal is the only proof it could show, so with the lead's Studio closed nothing advances the
     evidence and the desk keeps opening (nobody but the lead publishes, so it receives nothing new meanwhile); with the lead's Studio
     running, its grants carry the licence's live and the removed desk is refused within the margin. */
  async function teamOfOneScene(span) {
    const closed = await team({ seats: true, desks: ["a"] });
    prove(closed, "a", span);
    const closedRows = [];
    for (const dt of [span + M + MIN, span + 2 * DAY, span + 6 * DAY]) { closed.R.clock.now = T0 + dt; closedRows.push(await sessionAs(closed, "a")); }
    const running = await team({ seats: true, desks: ["a"] });
    prove(running, "a", span);
    const end = running.desks.a.cert.until;
    let cutAt = null;
    for (let t = 12 * HOUR; t <= span + 2 * DAY; t += 12 * HOUR) {
      running.R.clock.now = T0 + t;
      await renew(running, grantAt(running.lead.pub, running.R.clock.now, { licence: running.licence, live: running.R.clock.now - 10 * MIN }));
      if (cutAt === null && refused(await sessionAs(running, "a"), "seat-lapsed")) cutAt = running.R.clock.now;
    }
    const ok = closedRows.every(opened) && cutAt !== null && cutAt > end && cutAt - end <= 12 * HOUR + M;
    return { ok, detail: brief({ studioClosedOpened: closedRows.filter(opened).length + "/" + closedRows.length,
      studioRunningCutHoursAfterEnd: cutAt === null ? null : (cutAt - end) / HOUR }) };
  }
  /* (2) A team whose lead's Studio is closed for a week: no grant at all for eight days. b and c prove daily and are never refused; a,
     removed at T0, is refused once a colleague's newer certificate has been taken past a's end and the margin. */
  async function studioClosedScene(span) {
    const w = await team({ seats: true });
    for (const n of ["a", "b", "c"]) prove(w, n, span);
    const aEnd = w.desks.a.cert.until, colleagues = [];
    let cutAt = null;
    for (let t = 2 * HOUR; t <= 8 * DAY; t += 2 * HOUR) {
      w.R.clock.now = T0 + t;
      if (t % DAY === 2 * HOUR) for (const n of ["b", "c"]) prove(w, n, span);
      for (const n of ["b", "c"]) colleagues.push(await sessionAs(w, n));
      if (cutAt === null && refused(await sessionAs(w, "a"), "seat-lapsed")) cutAt = w.R.clock.now;
    }
    const ok = colleagues.every(opened) && cutAt !== null && cutAt >= aEnd + M && cutAt - aEnd <= DAY + M;
    return { ok, detail: brief({ colleaguesOpened: colleagues.filter(opened).length + "/" + colleagues.length,
      removedCutHoursAfterEnd: cutAt === null ? null : (cutAt - aEnd) / HOUR }) };
  }
  /* (2) A company whose own Entra breaks every renewal on the same day: nobody proves, so no certificate is issued and the lead's
     grants carry a live that stands still; three days past every end, nobody is cut. When it is fixed and one person proves, the
     others' run-out certificates are refused until each desk renews (the desk renews before its session), and then they open. */
  async function companyBrokenScene(span) {
    const w = await team({ seats: true });
    for (const n of ["a", "b", "c"]) prove(w, n, span);
    const broke = w.R.clock.now + HOUR, during = [];
    for (let t = 12 * HOUR; t <= span + 3 * DAY; t += 12 * HOUR) {
      w.R.clock.now = T0 + t;
      await renew(w, grantAt(w.lead.pub, w.R.clock.now, { licence: w.licence, live: broke }));
      if (t > span + M) for (const n of ["a", "b", "c"]) during.push(await sessionAs(w, n));
    }
    w.R.clock.now += HOUR;
    prove(w, "a", span);
    const first = await sessionAs(w, "a");
    const waiting = await sessionAs(w, "b");
    prove(w, "b", span);
    const renewed = await sessionAs(w, "b");
    const ok = during.length > 0 && during.every(opened) && opened(first) && refused(waiting, "seat-lapsed") && opened(renewed);
    return { ok, detail: brief({ duringOpened: during.filter(opened).length + "/" + during.length, firstFixed: said(first),
      othersBeforeRenewing: said(waiting), othersAfterRenewing: said(renewed) }) };
  }
  /* O7, the order: a grant carrying seats is refused "fields" by the relay before the seats change, so the service may send one only
     once the relay that reads it is deployed; this relay takes it. "The relay before the change" is a fixture: relay/core.cjs of
     engine abc58e9f, captured once, its sha256 held here. It was read from main's ref until main itself carried the change (engine
     fold 103), and a "before" read from a moving ref stopped being one. */
  const BEFORE = { file: path.join(ROOT, "tests", "fixtures", "relay-core-before-seats.cjs.txt"), from: "abc58e9f",
    sha256: "9e943d577670cf710a108553c937449f14801ac1c86ac8070ca41a925ffd7078" };
  function coreBefore(fixture) {
    const fx = fixture || BEFORE;
    let text; try { text = fs.readFileSync(fx.file, "utf8").replace(/\r\n/g, "\n"); } catch (e) { return null; }
    return sha(text) === fx.sha256 ? text : null;
  }
  /* THE RELAY BEFORE THE ORDINARY ARM (piece C-2): relay/core.cjs of engine main 158d1826, the blob 2e0bd6bd, captured once, so O1, the
     rollback and d8a ask the relay that is out there, never a moving ref. */
  const BEFORE_RULE = { file: path.join(ROOT, "tests", "fixtures", "relay-core-before-seat-rule.cjs.txt"), from: "158d1826",
    sha256: "924c56625a633afe0f8e58c48b6d0098559d4c66f159b933319bfadc574d7e36" };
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
  function coreFrom(text) {
    const dir = copyOf({ "relay/core.cjs": text, "shell/relay/blob.cjs": forwardTo(PRODUCT.blob) });
    return require(path.join(dir, "relay", "core.cjs"));
  }
  async function orderScene() {
    const text = coreBefore();
    if (text === null) return { ok: false, detail: "the fixture is not the bytes captured from " + BEFORE.from + " (" + path.basename(BEFORE.file) + ")" };
    const old = coreFrom(text), lead = keyPair(false);
    if (!Array.isArray(old.GRANT_FIELDS) && old.GRANT_FIELDS !== undefined) return { ok: false, detail: "the earlier core is not readable" };
    const g = grantAt(lead.pub, T0, { licence: hex(16), live: T0 });
    const plainG = grantAt(lead.pub, T0);
    const before = old.grantWhy(g, lead.pub, T0, K.ROOTS), beforePlain = old.grantWhy(plainG, lead.pub, T0, K.ROOTS);
    const now = C.grantWhy(g, lead.pub, T0, K.ROOTS);
    const beforeNamesSeats = /"seats"/.test(text.split("GRANT_FIELDS")[1] || "");
    return { ok: !beforeNamesSeats && before === "fields" && beforePlain === null && now === null,
      detail: brief({ earlierWithSeats: before, earlierWithout: beforePlain, thisRelay: now, earlierNamesSeats: beforeNamesSeats }) };
  }
  /* O8, night decision 6 on an Entra team: what takes access away never waits on a seat. The lead removes a desk whose seat has lapsed,
     and that desk is then told removed; on a read-only team the lead still removes a desk; and a desk whose door request is up takes it
     back after its certificate ran out past the evidence. */
  async function letGoScene(span) {
    const w = await team({ seats: true });
    for (const n of ["a", "b"]) prove(w, n, span);
    w.R.clock.now = w.desks.a.cert.until + M;
    prove(w, "b", span);
    await sessionAs(w, "b");
    const lapsedSeat = await sessionAs(w, "a");
    const removedA = await devicesOf(w, ["b", "c"]);
    const toldRemoved = await sessionAs(w, "a");
    const ro = await team({ seats: true, paid: false });
    ro.R.clock.now = T0 + 31 * DAY;
    const lapse = await session(ro, ro.lead, certFor(ro.lead.pub, ro.licence, T0, span, { lead: true }));
    const roRemoved = await devicesOf(ro, ["a"]);
    /* A door request up, then taken back after its certificate ran out with evidence past it. */
    const dw = await team({ seats: true, desks: ["b"] });
    dw.door = await call(dw.R, "POST", "/relay/v1/t/" + dw.rt + "/door", { json: withLeadSeat(dw, { refs: [dw.licence], t: dw.R.clock.now,
      sig: signHex(dw.lead, C.doorBytes(dw.rt, dw.R.clock.now, [dw.licence])) }) });
    const k = keyPair(true), box = hex(32), knockCert = certFor(k.pub, dw.licence, dw.R.clock.now, span);
    const ch = await call(dw.R, "POST", "/relay/v1/t/" + dw.rt + "/hello", { json: {} });
    const knock = await call(dw.R, "POST", "/relay/v1/t/" + dw.rt + "/session", { json: { challenge: ch.json.challenge, door: knockCert,
      key: k.keyId, pub: k.pub, box, sig: signHex(k, C.doorHelloBytes(dw.rt, ch.json.challenge, k.keyId, box)) } });
    const place = "k-" + hex(8), sealKey = crypto.randomBytes(32);
    const ask = B.seal({ relayTeamId: dw.rt, epoch: 1, teamKey: sealKey, writer: { keyId: k.keyId, privateKey: k.privateKey },
      path: "desks/" + place + "/join.json", body: JSON.stringify({ ask: 1 }), counter: 1, place: "desk:" + place, kind: "file" });
    const up = await putBlob(dw, knock.json && knock.json.session, ask, { pub: k.pub });
    dw.R.clock.now = knockCert.until + M + HOUR;
    prove(dw, "b", span);
    await sessionAs(dw, "b");
    const again = await session(dw, k, knockCert, { withdraw: true });
    const del = B.seal({ relayTeamId: dw.rt, epoch: 1, teamKey: sealKey, writer: { keyId: k.keyId, privateKey: k.privateKey },
      path: "desks/" + place + "/join.json", body: "", counter: 2, place: "desk:" + place, kind: "delete", supersedes: ask.id });
    const taken = await putBlob(dw, again.json && again.json.session, del);
    const ok = refused(lapsedSeat, "seat-lapsed") && removedA.status === 200 && refused(toldRemoved, "removed")
      && refused(lapse, "team-lapsed") && roRemoved.status === 200 && dw.door.status === 200 && knock.status === 200 && up.status === 200
      && opened(again) && taken.status === 200;
    return { ok, detail: brief({ seatLapsed: said(lapsedSeat), leadRemoves: said(removedA), thenTold: said(toldRemoved),
      lapsedTeam: said(lapse), lapsedRemoves: said(roRemoved), doorUp: said(up), withdrawSession: said(again), withdrawn: said(taken) }) };
  }
  function putBlob(w, token, blob, extra) {
    const meta = Object.assign({ v: 1, id: blob.id, supersedes: blob.supersedes, epoch: blob.epoch, writer: blob.writerKeyId,
      counter: blob.counter, del: blob.deletion, sig: blob.signature, nonce: blob.nonce, place: blob.place }, extra || {});
    const headers = { authorization: "Bearer " + token, "etiuda-blob": Buffer.from(JSON.stringify(meta), "utf8").toString("base64url") };
    return W.fetch(new Request("https://relay.test/relay/v1/t/" + w.rt + "/b/" + blob.id, { method: "PUT", headers, body: blob.ciphertext, duplex: "half" }), w.R.env)
      .then(async res => { const t = Buffer.from(await res.arrayBuffer()).toString("utf8"); let json = null; try { json = JSON.parse(t); } catch { json = null; } return { status: res.status, json }; });
  }
  /* A grant's seats out of shape is refused at a create and at a renewal, before any team takes it. */
  async function shapeScene() {
    const lead = keyPair(false), at = T0;
    const bad = {
      liveAfterIssue: { licence: hex(16), live: at + 1 },
      liveNegative: { licence: hex(16), live: -1 },
      liveNotInteger: { licence: hex(16), live: at + 0.5 },
      licenceShort: { licence: hex(8), live: at },
      licenceUpper: { licence: hex(16).toUpperCase(), live: at },
      extraField: { licence: hex(16), live: at, people: [] },
      missingLive: { licence: hex(16) },
      notObject: "seats",
      list: [hex(16), at],
    };
    const got = {};
    for (const [n, seats] of Object.entries(bad)) {
      const g = grantAt(lead.pub, at, seats);
      got[n] = C.grantWhy(g, lead.pub, at, K.ROOTS);
    }
    const R = S.relayEnv({ roots: K.ROOTS });
    R.clock.now = at;
    const rt = hex(16);
    const create = await call(R, "POST", "/relay/v1/teams", { json: K.createBody(rt, lead, at, b => signHex(lead, b), { grant: grantAt(lead.pub, at, bad.liveAfterIssue) }) });
    const w = await team({});
    const ren = await renew(w, grantAt(w.lead.pub, w.R.clock.now, bad.extraField));
    const good = C.grantWhy(grantAt(lead.pub, at, { licence: hex(16), live: at }), lead.pub, at, K.ROOTS);
    const zero = C.grantWhy(grantAt(lead.pub, at, { licence: hex(16), live: 0 }), lead.pub, at, K.ROOTS);
    const ok = Object.values(got).every(x => x === "shape") && create.status === 403 && said(create) === "bad-grant"
      && said(ren) === "bad-grant" && good === null && zero === null && !storeOf(w).get("seats");
    return { ok, detail: brief(Object.assign({}, got, { create: said(create), renew: said(ren), good, liveZero: zero })) };
  }
  /* Which grant makes a team an Entra team: the newest issued. An ordinary team renewed with seats asks for certificates; a later grant
     without seats makes it ordinary; an earlier-issued grant without seats changes nothing; a handover with seats makes it Entra. */
  /* The first grant an ordinary team was made with, as its lead's Studio still holds it. */
  const ordinaryFirst = w => w.firstGrant;
  /* A desk's current certificate of a licence no team here names: an ordinary team takes it, a gated one refuses it, so it tells the two
     arms apart where a desk holding none is refused by both. */
  const elsewhere = (w, k) => certFor(k.pub, hex(16), w.R.clock.now, 7 * DAY);
  async function keptScene() {
    const w = await team({});
    const before = await session(w, w.desks.a, certFor(w.desks.a.pub, hex(16), w.R.clock.now, 7 * DAY));
    w.R.clock.now += HOUR;
    const toEntra = await renew(w, grantAt(w.lead.pub, w.R.clock.now, { licence: w.licence, live: w.R.clock.now }));
    const asks = await session(w, w.desks.a, elsewhere(w, w.desks.a));
    const stale = await renew(w, grantAt(w.lead.pub, w.R.clock.now - 30 * MIN, undefined, { fields: { until: w.R.clock.now + 31 * DAY } }));
    const stillAsks = await session(w, w.desks.a, elsewhere(w, w.desks.a));
    /* An earlier-issued grant carrying another licence's seats does not take the team's place either. */
    const otherLic = hex(16);
    const staleSeats = await renew(w, grantAt(w.lead.pub, w.R.clock.now - 20 * MIN, { licence: otherLic, live: w.R.clock.now - 20 * MIN }, { fields: { until: w.R.clock.now + 31 * DAY + HOUR } }));
    const ownLic = await session(w, w.desks.a, certFor(w.desks.a.pub, w.licence, w.R.clock.now, 7 * DAY));
    const staleLic = await session(w, w.desks.a, certFor(w.desks.a.pub, otherLic, w.R.clock.now, 7 * DAY));
    w.R.clock.now += HOUR;
    const toPlain = await renew(w, grantAt(w.lead.pub, w.R.clock.now, undefined, { fields: { until: w.R.clock.now + 32 * DAY } }));
    const plainAgain = await session(w, w.desks.a, elsewhere(w, w.desks.a));
    /* The grant the team was made with, replayed after it was gated. */
    const replay = await renew(w, ordinaryFirst(w));
    const stillGated = await session(w, w.desks.a, elsewhere(w, w.desks.a));
    const h = await team({});
    const next = keyPair(false), to = { keyId: next.keyId, pub: next.pub }, t = h.R.clock.now;
    const moved = await call(h.R, "POST", "/relay/v1/t/" + h.rt + "/lead", { json: { to, t, sig: signHex(h.lead, C.leadBytes(h.rt, to.keyId, to.pub, t)),
      grant: grantAt(next.pub, t, { licence: h.licence, live: t }) } });
    const handed = await session(h, h.desks.a, elsewhere(h, h.desks.a));
    const ok = opened(before) && toEntra.status === 200 && refused(asks, "seat-lapsed") && stale.status === 200 && refused(stillAsks, "seat-lapsed")
      && staleSeats.status === 200 && opened(ownLic) && refused(staleLic, "seat-lapsed") && toPlain.status === 200 && refused(plainAgain, "seat-lapsed") && !!storeOf(w).get("seats") && replay.status === 200 && refused(stillGated, "seat-lapsed") && moved.status === 200 && refused(handed, "seat-lapsed");
    return { ok, detail: brief({ ordinary: said(before), renewedWithSeats: said(asks), earlierWithout: said(stale) + "/" + said(stillAsks),
      earlierOtherLicence: said(ownLic) + "/" + said(staleLic), laterWithout: said(toPlain) + "/" + said(plainAgain), replayedFirst: said(replay) + "/" + said(stillGated), handoverWithSeats: said(moved) + "/" + said(handed) }) };
  }
  /* An enrolled desk knocking at the door is a desk session: a current certificate of another of the door's licences than the seats'
     is refused seat-lapsed, one of the seats' licence opens. */
  async function doorKnockScene() {
    const w = await team({ seats: true });
    const other = hex(16), t = w.R.clock.now;
    const door = await call(w.R, "POST", "/relay/v1/t/" + w.rt + "/door", { json: withLeadSeat(w, { refs: [w.licence, other], t, sig: signHex(w.lead, C.doorBytes(w.rt, t, [w.licence, other])) }) });
    const knock = async c => {
      const a = w.desks.a, box = hex(32), ch = await call(w.R, "POST", "/relay/v1/t/" + w.rt + "/hello", { json: {} });
      return call(w.R, "POST", "/relay/v1/t/" + w.rt + "/session", { json: { challenge: ch.json.challenge, door: c, key: a.keyId, pub: a.pub, box,
        sig: signHex(a, C.doorHelloBytes(w.rt, ch.json.challenge, a.keyId, box)) } });
    };
    const wrong = await knock(certFor(w.desks.a.pub, other, t, 7 * DAY));
    const right = await knock(certFor(w.desks.a.pub, w.licence, t, 7 * DAY));
    const ok = door.status === 200 && refused(wrong, "seat-lapsed") && opened(right) && right.json.invite === undefined;
    return { ok, detail: brief({ door: said(door), otherLicence: said(wrong), seatsLicence: said(right) }) };
  }
  /* O1: an ordinary team's whole sequence (create, enrol, hello, session, upload, list, fetch, renewal, a desk taken off, a handover),
     its desks holding certificates of another licence on this relay and none on the relay before this change, gives the same answers
     and the same rows, the relay's own random values set aside and a session row's seat beside it; nothing of seats is kept; and the
     relay before this change, given the store this one left, still reads on the desk's session and opens a desk holding none. */
  async function ordinarySequence(core, certs) {
    const kept = {};
    const ADOPT = ["createCore", "judgeCreate", "grantWhy", "grantOk", "judgeLead"];
    if (core) for (const k of ADOPT) { kept[k] = C[k]; C[k] = core[k]; }
    try {
      const R = S.relayEnv({ roots: K.ROOTS });
      R.clock.now = T0;
      const keys = ordinarySequence.keys || (ordinarySequence.keys = { lead: keyPair(false), a: keyPair(true), b: keyPair(true), next: keyPair(false), rt: hex(16), pa: "k-" + hex(8), pb: "k-" + hex(8), teamKey: crypto.randomBytes(32),
        licence: hex(16), person: hex(32) });
      const w = { R, rt: keys.rt, lead: keys.lead, rev: 0, desks: { a: Object.assign({}, keys.a, { place: keys.pa }), b: Object.assign({}, keys.b, { place: keys.pb }) } };
      const steps = [];
      const note = (name, r) => steps.push(name + " " + r.status + " " + JSON.stringify(r.json, (k, v) => (typeof v === "string" ? v.replace(/[0-9a-f]{16,}/g, "#") : v)));
      const g0 = ordinarySequence.g0 || (ordinarySequence.g0 = grantAt(keys.lead.pub, T0));
      note("create", await call(R, "POST", "/relay/v1/teams", { json: K.createBody(w.rt, w.lead, T0, b => signHex(w.lead, b), { grant: g0 }) }));
      note("devices", await devicesOf(w, ["a", "b"]));
      const certOf = n => (certs ? certFor(keys[n].pub, keys.licence, T0, 7 * DAY, { person: keys.person }) : undefined);
      const s = await session(w, w.desks.a, certOf("a"));
      note("session", s);
      const blob = ordinarySequence.blob || (ordinarySequence.blob = B.seal({ relayTeamId: w.rt, epoch: 1, teamKey: keys.teamKey,
        writer: { keyId: keys.a.keyId, privateKey: keys.a.privateKey }, path: "a.ec", body: "body", counter: 1, place: "desk:" + keys.pa, kind: "file" }));
      note("put", await putBlob(w, s.json.session, blob));
      note("since", await call(R, "GET", "/relay/v1/t/" + w.rt + "/since/0", { token: s.json.session }));
      note("blob", await call(R, "GET", "/relay/v1/t/" + w.rt + "/b/" + blob.id, { token: s.json.session }));
      R.clock.now += DAY;
      const g1 = ordinarySequence.g1 || (ordinarySequence.g1 = grantAt(keys.lead.pub, T0 + DAY));
      note("renew", await renew(w, g1));
      note("lead-session", await session(w, w.lead));
      note("remove", await devicesOf(w, ["b"]));
      note("removed", await session(w, w.desks.a, certOf("a")));
      const t = R.clock.now, to = { keyId: keys.next.keyId, pub: keys.next.pub };
      const g2 = ordinarySequence.g2 || (ordinarySequence.g2 = grantAt(keys.next.pub, t));
      note("handover", await call(R, "POST", "/relay/v1/t/" + w.rt + "/lead", { json: { to, t, sig: signHex(w.lead, C.leadBytes(w.rt, to.keyId, to.pub, t)), grant: g2 } }));
      const after = await session(w, w.desks.b, certOf("b"));
      note("after", after);
      const st = storeOf(w), raw = st.dump().map(([k, v]) => [k, JSON.parse(v)]);
      /* Every desk's session row carries the seat its hello's certificate gave, and the lead's none; a challenge row names the person that
         certificate names, so both are set aside before the rows are compared. */
      const seatsOk = !certs || raw.filter(([k]) => /^ses:/.test(k)).every(([, v]) => (v.key === keys.lead.keyId || v.key === keys.next.keyId
        ? v.seat === undefined : !!v.seat && v.seat.licence === keys.licence && v.seat.until === T0 + 7 * DAY));
      const rows = raw.map(([k, v]) => k.replace(/[0-9a-f]{16,}/g, "#") + "=" + JSON.stringify(/^ses:/.test(k) ? Object.assign({}, v, { seat: undefined }) : /^chu:/.test(k) ? Object.assign({}, v, { person: undefined }) : v,
        (kk, vv) => (typeof vv === "string" ? vv.replace(/[0-9a-f]{16,}/g, "#") : vv))).sort();
      return { steps, rows, seatsOk, R, w, sessions: { a: s.json && s.json.session, b: after.json && after.json.session } };
    } finally { if (core) for (const k of Object.keys(kept)) C[k] = kept[k]; }
  }
  async function ordinaryScene() {
    const text = coreBefore(BEFORE_RULE);
    if (text === null) return { ok: false, detail: "the fixture is not the bytes captured from " + BEFORE_RULE.from };
    const oldCore = coreFrom(text);
    const before = await ordinarySequence(oldCore, false);
    const after = await ordinarySequence(null, true);
    const same = before.steps.join("\n") === after.steps.join("\n") && before.rows.join("\n") === after.rows.join("\n");
    const firstDiff = before.steps.find((s, i) => s !== after.steps[i]) || before.rows.find((s, i) => s !== after.rows[i]) || null;
    const seatRows = after.rows.filter(r => /^(seat|pr:)/.test(r)).length;
    /* The rollback: the relay before this change over this relay's store and bucket, a fresh object, as a redeploy of the old build. */
    const ADOPT = ["createCore", "judgeCreate", "grantWhy", "grantOk", "judgeLead"], kept = {};
    let back = null;
    for (const k of ADOPT) { kept[k] = C[k]; C[k] = oldCore[k]; }
    try {
      const R2 = S.relayEnv({ roots: K.ROOTS });
      R2.clock.now = after.R.clock.now + MIN;
      R2.stores.set(after.w.rt, storeOf(after.w));
      for (const [k, v] of after.R.bucket.objects) R2.bucket.objects.set(k, v);
      const w2 = Object.assign({}, after.w, { R: R2 });
      const list = await call(R2, "GET", "/relay/v1/t/" + w2.rt + "/since/0", { token: after.sessions.b });
      const bare = await session(w2, w2.desks.b);
      back = { list: list.status, bareHello: said(bare), opens: list.status === 200 && opened(bare) };
    } finally { for (const k of ADOPT) C[k] = kept[k]; }
    return { ok: same && before.steps.length === 12 && after.seatsOk && seatRows === 0 && !!back && back.opens,
      detail: brief({ steps: after.steps.length, rows: after.rows.length, firstDiff, seatsKept: after.seatsOk, seatRows, rollback: back }) };
  }

  /* ---- the legs ---- */
  const results = {};
  const leg = async (id, scene, line) => {
    const r = await safe(scene);
    results[id] = r;
    if (r.skip) { skip(id + " " + line + ": " + r.detail); return r; }
    check(r.ok === true, id + " " + line + ": " + r.detail);
    return r;
  };
  await leg("s1a", () => opensScene(7 * DAY), "a desk with a current certificate of the grant's licence opens a session and reads on an Entra team, its issue kept as evidence; the lead's session with none is refused");
  await leg("s2a", noCertScene, "O5 a desk sending no certificate is refused seat-lapsed on an Entra team; on an ordinary team a desk sending one is answered and stored exactly as one sending none, and nothing of seats is stored");
  await leg("s3a", wrongCertScene, "O6 a certificate of another licence, of another desk's key, forged, signed by a revoked service key, under a delegation that may not sign licences, past 30 days, issued ahead of the clock, or no certificate at all, is each refused seat-lapsed, and the desk's own opens");
  for (const [name, span] of WINDOWS) {
    await leg("s4 " + name, () => serviceDownScene(span), "O3 the licence service down for everyone: every certificate runs out, no grant comes, and every desk still opens at the margin and three and nine days past it");
    await leg("s5 " + name, () => microsoftDownScene(span), "the outage of Microsoft for everyone: the lead's Studio renews the grant twice a day with a live that stands still, and every desk still opens three days past its end");
    await leg("s6 " + name, () => removedByColleagueScene(span), "O4 a removed person's desk opens until a colleague's certificate issued M past its end is taken, a minute before that it opens, from then it is refused seat-lapsed, and the colleagues are never refused");
    await leg("s7 " + name, () => removedByGrantScene(span), "O4 a removed person's desk is refused once a renewed grant's live is M past its end, and opens while it is a minute short");
    await leg("s8 " + name, () => oneFailsScene(span), "one person's renewal failing while a colleague's succeeds: refused seat-lapsed past its end and the margin, and open again the moment its desk holds a new certificate");
    await leg("s9 " + name, () => teamOfOneScene(span), "case (2) a team of one desk: with the lead's Studio closed nothing advances the evidence and the desk keeps opening; with it running, a removed desk is cut within the grant's twelve hours and the margin after its end");
    await leg("s10 " + name, () => studioClosedScene(span), "case (2) a team whose lead's Studio is closed for eight days: colleagues proving daily are never refused, and the removed desk is cut within a day and the margin of its end by their evidence alone");
    await leg("s11 " + name, () => companyBrokenScene(span), "case (2) a company whose own Entra breaks every renewal on one day: nobody is cut three days past every end; once one person proves, the others' run-out certificates are refused until each desk renews, and then open");
    await leg("s13 " + name, () => letGoScene(span), "O8 night decision 6: the lead removes a desk whose seat lapsed and it is then told removed, a lapsed team's lead still removes a desk, and a door request is taken back after its certificate ran out past the evidence");
  }
  await leg("s12a", orderScene, "O7 the order: a grant carrying seats is refused fields by the relay before this change (engine abc58e9f's core, a fixture) and taken by this one, and the earlier relay takes the same grant without seats");
  await leg("s14a", shapeScene, "a grant's seats out of shape (live after the issue, negative or fractional, a licence not 32 lowercase hex, an extra or missing field, not an object) is refused shape, and at a create or a renewal bad-grant, before any team keeps it");
  await leg("s15a", keptScene, "a team once gated stays gated: an ordinary team renewed with seats asks for certificates, and a grant without seats, issued earlier, issued later (the removed lead's trial) or the team's first replayed, leaves it gated; an earlier-issued grant of another licence changes nothing; a handover with seats gates a team");
  /* The grant's live never falls while the licence stays: a removed desk cut by one grant's live stays cut when a newer grant names an
     earlier live (the service reads live from the seats it still holds, and a freed seat's proof drops out). */
  async function liveKeptScene() {
    const w = await team({ seats: true });
    prove(w, "a", DAY);
    const aEnd = w.desks.a.cert.until;
    w.R.clock.now = aEnd + 2 * HOUR;
    await renew(w, grantAt(w.lead.pub, w.R.clock.now, { licence: w.licence, live: aEnd + M }));
    const cut = await sessionAs(w, "a");
    w.R.clock.now += HOUR;
    const lower = await renew(w, grantAt(w.lead.pub, w.R.clock.now, { licence: w.licence, live: T0 }));
    const still = await sessionAs(w, "a");
    const kept = storeOf(w).get("seats");
    const ok = refused(cut, "seat-lapsed") && lower.status === 200 && refused(still, "seat-lapsed") && !!kept && kept.live === aEnd + M;
    return { ok, detail: brief({ cut: said(cut), newerGrantEarlierLive: said(lower), still: said(still), keptLiveHoursAfterEnd: kept ? (kept.live - aEnd) / HOUR : null }) };
  }
  await leg("s15b", liveKeptScene, "a grant's live never falls while the licence stays: a desk cut by one grant stays cut when a newer grant names an earlier live");
  /* The service's signed release lifts the gate: for the gated licence and issued after it, the team is ordinary again (a desk's current
     certificate of any licence opens it, and the lead asks none);
     a release of another licence, one issued before the gate, and one on a team never gated change nothing and store nothing. */
  async function releaseScene() {
    const w = await team({ seats: true });
    const t1 = w.R.clock.now + HOUR;
    w.R.clock.now = t1;
    const other = await renew(w, grantAt(w.lead.pub, t1, { licence: hex(16), release: true }));
    const otherAsks = await session(w, w.desks.a);
    const older = await renew(w, grantAt(w.lead.pub, T0 - HOUR, { licence: w.licence, release: true }, { fields: { until: t1 + 31 * DAY } }));
    const olderAsks = await session(w, w.desks.a);
    const release = await renew(w, grantAt(w.lead.pub, t1, { licence: w.licence, release: true }, { fields: { until: t1 + 32 * DAY } }));
    const free = await session(w, w.desks.a, certFor(w.desks.a.pub, hex(16), t1, 7 * DAY));
    const freeLead = await session(w, w.lead);
    const o = await team({});
    const oRelease = await renew(o, grantAt(o.lead.pub, o.R.clock.now + MIN, { licence: o.licence, release: true }));
    const shapes = ["release false", "release with live"].map((_, i) => C.grantWhy(grantAt(w.lead.pub, T0, i ? { licence: w.licence, release: true, live: T0 } : { licence: w.licence, release: false }), w.lead.pub, T0, K.ROOTS));
    const ok = other.status === 200 && refused(otherAsks, "seat-lapsed") && older.status === 200 && refused(olderAsks, "seat-lapsed")
      && release.status === 200 && opened(free) && opened(freeLead) && !storeOf(w).get("seats") && !storeOf(w).get("seatSeen")
      && oRelease.status === 200 && !storeOf(o).dump().some(([k]) => /^seat/.test(k)) && shapes.every(s => s === "shape");
    return { ok, detail: brief({ otherLicence: said(otherAsks), issuedBefore: said(olderAsks), released: said(free) + "/" + said(freeLead), ordinaryTeam: said(oRelease), shapes }) };
  }
  await leg("s15c", releaseScene, "only the service's signed release lifts the gate, for the gated licence and issued after it, the team then ordinary (any licence opens a desk, the lead asks none); a release of another licence or issued before the gate changes nothing, nor one on a team never gated, and a release of any other shape is refused");
  /* The release is kept as a mark, so the seats grant it released, posted again, gates nothing;
     a seats grant issued after the release gates the team again. */
  async function releaseReplayScene() {
    const w = await team({ seats: true }), t1 = T0 + HOUR, t3 = T0 + 3 * HOUR;
    w.R.clock.now = t1;
    const release = await renew(w, grantAt(w.lead.pub, t1, { licence: w.licence, release: true }, { fields: { until: t1 + 31 * DAY } }));
    w.R.clock.now = t1 + HOUR;
    const replay = await renew(w, w.firstGrant);
    const free = await session(w, w.desks.a, certFor(w.desks.a.pub, hex(16), w.R.clock.now, 7 * DAY));
    const kept = storeOf(w).get("seats");
    w.R.clock.now = t3;
    const later = await renew(w, grantAt(w.lead.pub, t3, { licence: w.licence, live: t3 }, { fields: { until: t3 + 32 * DAY } }));
    const gated = await session(w, w.desks.b);
    const ok = release.status === 200 && opened(free) && !kept && later.status === 200 && refused(gated, "seat-lapsed");
    return { ok, detail: brief({ release: said(release), replayed: said(replay), afterReplay: said(free), seatsKept: !!kept, later: said(later), afterLater: said(gated) }) };
  }
  await leg("s15d", releaseReplayScene, "a seats grant issued before the team's release, posted again after it, gates nothing, and one issued after the release gates the team again");
  await leg("s16a", doorKnockScene, "an enrolled desk knocking at the door with a current certificate of another of the door's licences than the seats' is refused seat-lapsed, and of the seats' licence opens as a desk");
  /* A STUDIO IS JUDGED AS A DESK IS, BY ITS PERSON: on an Entra team the lead's own Studio and a
     Studio following it as a teammate each present the certificate of their person's lead seat, named for that Studio's own key. */
  async function studioLeadScene(span) {
    const w = await team({ seats: true });
    const t = w.R.clock.now, other = keyPair(false);
    const none = await session(w, w.lead);
    const own = await session(w, w.lead, certFor(w.lead.pub, w.licence, t, span, { lead: true }));
    const otherKey = await session(w, w.lead, certFor(other.pub, w.licence, t, span, { lead: true }));
    /* The author loses the role at once and never proves again; colleagues do. Past its end and M the lead's session is refused, and so
       is every call that changes the team on its run-out certificate (the team still working): a desk taken off, a door request dropped,
       the door closed, the team handed over. Once its person proves again, each goes. */
    const lic = w.licence, ownCert = certFor(w.lead.pub, lic, t, span, { lead: true });
    const held = await inviteOn(w), inv = held.inv;
    w.R.clock.now = t + span + M;
    prove(w, "b", span);
    await sessionAs(w, "b");
    const former = await session(w, w.lead, ownCert);
    const takeAways = async seat => {
      const t2 = w.R.clock.now, keys = ["b", "c"].map(n => ({ id: w.desks[n].keyId, pub: w.desks[n].pub, desk: w.desks[n].place })), rev = w.rev + 1;
      const removed = await call(w.R, "POST", "/relay/v1/t/" + w.rt + "/devices", { json: { keys, rev, t: t2, seat, sig: signHex(w.lead, C.devicesBytes(w.rt, rev, t2, keys)) } });
      if (removed.status === 200) w.rev = rev;
      const dropped = await call(w.R, "POST", "/relay/v1/t/" + w.rt + "/invites", { json: { add: [], drop: [], dropDoor: [inv], t: t2, seat, sig: signHex(w.lead, C.invitesBytes(w.rt, t2, [], [], [inv])) } });
      const closed = await call(w.R, "POST", "/relay/v1/t/" + w.rt + "/door", { json: { refs: [], t: t2, seat, sig: signHex(w.lead, C.doorBytes(w.rt, t2, [])) } });
      const next = keyPair(false), to = { keyId: next.keyId, pub: next.pub };
      const handed = await call(w.R, "POST", "/relay/v1/t/" + w.rt + "/lead", { json: { to, t: t2, seat, sig: signHex(w.lead, C.leadBytes(w.rt, to.keyId, to.pub, t2)),
        grant: grantAt(next.pub, t2, { licence: lic, live: t2 }) } });
      return { removed, dropped, closed, handed, next };
    };
    const ran = await takeAways(ownCert);
    w.R.clock.now += MIN;
    const back = await takeAways(certFor(w.lead.pub, lic, w.R.clock.now, span, { lead: true }));
    const newLead = await session(w, back.next, certFor(back.next.pub, lic, w.R.clock.now, span, { lead: true }));
    const four = r => ({ removes: said(r.removed), drops: said(r.dropped), closesDoor: said(r.closed), handsOver: said(r.handed) });
    const ok = refused(none, "seat-lapsed") && opened(own) && refused(otherKey, "seat-lapsed") && !!inv && refused(former, "seat-lapsed")
      && ["removed", "dropped", "closed", "handed"].every(k => refused(ran[k], "seat-lapsed")) && ["removed", "dropped", "closed", "handed"].every(k => back[k].status === 200)
      && opened(newLead);
    return { ok, detail: brief({ none: said(none), ownSeat: said(own), anotherKeysSeat: said(otherKey), formerAuthor: said(former), runOut: four(ran), provedAgain: four(back),
      newLead: said(newLead) }) };
  }
  for (const [name, span] of WINDOWS) {
    await leg("s19a " + name, () => studioLeadScene(span), "a lead's own Studio on an Entra team opens with its person's lead-seat certificate for its own key, none or another key's is refused, a former author is refused past its end and M, and on its run-out certificate a desk taken off, an invitation dropped, the door closed and the team handed over are each refused seat-lapsed on a working team, and each goes once its person proves again");
  }
  /* A POOLED DESK'S GRACE: its certificate runs a day, signed "pooled". A colleague proved past
     its end and the margin, and then the service went quiet for everyone: the pooled desk is refused while that evidence is fresh, opens
     once it is SEAT_QUIET_MS old, and keeps opening to POOLED_GRACE_MS past its end, then is refused; an ordinary desk in the same state
     has no grace. */
  async function pooledOutageScene() {
    const w = await team({ seats: true });
    const a = w.desks.a, b = w.desks.b;
    a.cert = certFor(a.pub, w.licence, T0, DAY, { fields: { pooled: true } });
    b.cert = certFor(b.pub, w.licence, T0, DAY);
    const end = T0 + DAY, last = end + 2 * HOUR;
    w.R.clock.now = last;
    prove(w, "c", DAY);
    const colleague = await sessionAs(w, "c");
    w.R.clock.now = last + HOUR;
    /* Only the ordinary desk is tried while the evidence is fresh: a pooled desk refused then keeps that refusal (s21d). */
    const fresh = [await sessionAs(w, "b")];
    w.R.clock.now = last + C.SEAT_QUIET_MS + MIN;
    const quiet = [await sessionAs(w, "a"), await sessionAs(w, "b")];
    w.R.clock.now = end + C.POOLED_GRACE_MS - MIN;
    const late = await sessionAs(w, "a");
    w.R.clock.now = end + C.POOLED_GRACE_MS;
    const past = await sessionAs(w, "a");
    const ok = C.POOLED_GRACE_MS === 72 * HOUR && opened(colleague) && refused(fresh[0], "seat-lapsed")
      && opened(quiet[0]) && refused(quiet[1], "seat-lapsed") && opened(late) && refused(past, "seat-lapsed");
    return { ok, detail: brief({ evidenceFresh: fresh.map(said), serviceQuiet: quiet.map(said), graceLastMinute: said(late), graceOver: said(past) }) };
  }
  /* A pooled desk taken over while the service works (its person signed in on another pooled machine, which took the place): colleagues
     prove every two hours, so the evidence is never quiet, and the desk is refused from its end and the margin, all through the grace. */
  async function pooledTakenScene() {
    const w = await team({ seats: true });
    const a = w.desks.a;
    a.cert = certFor(a.pub, w.licence, T0, DAY, { fields: { pooled: true } });
    const end = T0 + DAY, rows = [];
    for (let t2 = T0 + 2 * HOUR; t2 <= end + C.POOLED_GRACE_MS; t2 += 2 * HOUR) {
      w.R.clock.now = t2;
      prove(w, "c", DAY);
      await sessionAs(w, "c");
      if (t2 >= end + SEAT_M() ) rows.push(await sessionAs(w, "a"));
    }
    const ok = rows.length > 30 && rows.every(r => refused(r, "seat-lapsed"));
    return { ok, detail: brief({ sessionsAfterEnd: rows.length, refused: rows.filter(r => refused(r, "seat-lapsed")).length }) };
  }
  const SEAT_M = () => C.SEAT_MARGIN_MS;
  /* A removed pooled desk refused by day, then a quiet night of seven hours, nobody on the team proving. A
     refusal sticks: that certificate is never honoured by the grace again; the desk's next certificate, from a later logon, opens. */
  async function pooledNightScene() {
    const w = await team({ seats: true });
    const a = w.desks.a;
    a.cert = certFor(a.pub, w.licence, T0, DAY, { fields: { pooled: true } });
    const end = T0 + DAY;
    let day = null, last = 0;
    for (let t2 = T0 + 2 * HOUR; t2 <= end + 10 * HOUR; t2 += 2 * HOUR) {
      w.R.clock.now = last = t2;
      prove(w, "c", DAY);
      await sessionAs(w, "c");
      if (t2 >= end + SEAT_M()) day = await sessionAs(w, "a");
    }
    w.R.clock.now = last + 7 * HOUR;
    const night = await sessionAs(w, "a");
    w.R.clock.now += HOUR;
    const nightLater = await sessionAs(w, "a");
    const kept = storeOf(w).list("pr:").length;
    a.cert = certFor(a.pub, w.licence, w.R.clock.now, DAY, { fields: { pooled: true } });
    const nextLogon = await sessionAs(w, "a");
    /* Past the grace's end the kept refusal goes at the next prune (a colleague's list). */
    w.R.clock.now = end + C.POOLED_GRACE_MS + MIN;
    prove(w, "c", DAY);
    const cs = await sessionAs(w, "c");
    await call(w.R, "GET", "/relay/v1/t/" + w.rt + "/since/0", { token: cs.json && cs.json.session });
    const left = storeOf(w).list("pr:").length;
    const ok = refused(day, "seat-lapsed") && refused(night, "seat-lapsed") && refused(nightLater, "seat-lapsed") && kept === 1 && opened(nextLogon) && left === 0;
    return { ok, detail: brief({ byDay: said(day), quietNight7h: said(night), quietNight8h: said(nightLater), kept, nextLogon: said(nextLogon), keptAfterGrace: left }) };
  }
  /* The pooled mark is signed: a certificate carrying it that its signature does not cover is refused, current or run out, and a signed
     pooled certificate is taken at the door as any is. */
  async function pooledSignedScene() {
    const w = await team({ seats: true });
    const a = w.desks.a, now = w.R.clock.now;
    const forged = certFor(a.pub, w.licence, now, DAY);
    forged.pooled = true;
    const forgedNow = await session(w, a, forged);
    const k = keyPair(true), box = hex(32);
    const door = await call(w.R, "POST", "/relay/v1/t/" + w.rt + "/door", { json: withLeadSeat(w, { refs: [w.licence], t: now, sig: signHex(w.lead, C.doorBytes(w.rt, now, [w.licence])) }) });
    const ch = await call(w.R, "POST", "/relay/v1/t/" + w.rt + "/hello", { json: {} });
    const knock = await call(w.R, "POST", "/relay/v1/t/" + w.rt + "/session", { json: { challenge: ch.json.challenge, door: certFor(k.pub, w.licence, now, DAY, { fields: { pooled: true } }),
      key: k.keyId, pub: k.pub, box, sig: signHex(k, C.doorHelloBytes(w.rt, ch.json.challenge, k.keyId, box)) } });
    const signed = await session(w, a, certFor(a.pub, w.licence, now, DAY, { fields: { pooled: true } }));
    const other = certFor(a.pub, w.licence, now, DAY, { fields: { pooled: "yes" } });
    const odd = await session(w, a, other);
    const ok = refused(forgedNow, "seat-lapsed") && door.status === 200 && knock.status === 200 && opened(signed) && refused(odd, "seat-lapsed");
    return { ok, detail: brief({ forgedMark: said(forgedNow), doorKnock: said(knock), signed: said(signed), markNotTrue: said(odd) }) };
  }
  await leg("s21a", pooledOutageScene, "a pooled desk first tried after its service went quiet, a colleague having proved past its end, opens once that evidence is SEAT_QUIET_MS old and to POOLED_GRACE_MS (72 hours) past its end, then is refused; an ordinary desk in the same state has no grace, fresh or quiet");
  await leg("s21b", pooledTakenScene, "a pooled desk taken over while the service works, colleagues proving every two hours, is refused from its end and the margin all through the grace");
  /* (d), A FREED POOLED DESK NAMED IN THE GRANT: the lead's renewal carries the keys of the pooled desks the
     service freed, and the relay refuses each outright whatever its certificate or the grace, until a later grant no longer names it.
     And (a)'s measured limit: a removed pooled desk first tried only at night, never refused while the evidence was
     fresh, is honoured to its end and the grace under (a) alone, as expected; where the grant names it, it is refused outright. */
  async function freedScene() {
    const w = await team({ seats: true });
    const a = w.desks.a;
    a.cert = certFor(a.pub, w.licence, T0, DAY, { fields: { pooled: true } });
    const before = await sessionAs(w, "a");
    w.R.clock.now = T0 + HOUR;
    const named = await renew(w, grantAt(w.lead.pub, w.R.clock.now, { licence: w.licence, live: w.R.clock.now, freed: [{ key: a.pub, at: w.R.clock.now }] }));
    const current = await sessionAs(w, "a");
    w.R.clock.now = T0 + 2 * HOUR;
    const unnamed = await renew(w, grantAt(w.lead.pub, w.R.clock.now, { licence: w.licence, live: w.R.clock.now }));
    const back = await sessionAs(w, "a");
    const kept = storeOf(w).get("seats");
    const ok = opened(before) && named.status === 200 && refused(current, "seat-lapsed") && unnamed.status === 200 && opened(back) && kept && kept.freed === undefined;
    return { ok, detail: brief({ before: said(before), namedCurrentCert: said(current), noLongerNamed: said(back) }) };
  }
  async function nightOnlyScene() {
    const run = async (freed) => {
      const w = await team({ seats: true });
      const a = w.desks.a;
      a.cert = certFor(a.pub, w.licence, T0, DAY, { fields: { pooled: true } });
      const end = T0 + DAY, last = end + 2 * HOUR;
      w.R.clock.now = last;
      prove(w, "c", DAY);
      await sessionAs(w, "c");
      await renew(w, grantAt(w.lead.pub, last, Object.assign({ licence: w.licence, live: last }, freed ? { freed: [{ key: a.pub, at: T0 + HOUR }] } : {})));
      w.R.clock.now = last + C.SEAT_QUIET_MS + MIN;
      const night = await sessionAs(w, "a");
      w.R.clock.now = end + C.POOLED_GRACE_MS - MIN;
      const late = await sessionAs(w, "a");
      w.R.clock.now = end + C.POOLED_GRACE_MS;
      const over = await sessionAs(w, "a");
      return { night, late, over };
    };
    const alone = await run(false), withD = await run(true);
    const ok = opened(alone.night) && opened(alone.late) && refused(alone.over, "seat-lapsed")
      && refused(withD.night, "seat-lapsed") && refused(withD.late, "seat-lapsed") && refused(withD.over, "seat-lapsed");
    return { ok, detail: brief({ underAAlone: [said(alone.night), said(alone.late), said(alone.over)], namedByD: [said(withD.night), said(withD.late), said(withD.over)] }) };
  }
  /* A grant's freed list out of shape is refused at the grant. */
  async function freedShapeScene() {
    const lead = keyPair(false), at = T0, k = keyPair(false).pub, e = key => ({ key, at: T0 - HOUR });
    const bad = { empty: [], notList: e(k), bareKey: [k], notHex: [e("zz")], noAt: [{ key: k }], atAfterIssue: [{ key: k, at: T0 + 1 }],
      extra: [Object.assign(e(k), { x: 1 })], twice: [e(k), { key: k, at: T0 - 2 * HOUR }], tooMany: Array.from({ length: C.FREED_MAX + 1 }, () => e(hex(32))) };
    const got = Object.fromEntries(Object.entries(bad).map(([n, freed]) => [n, C.grantWhy(grantAt(lead.pub, at, { licence: hex(16), live: at, freed }), lead.pub, at, K.ROOTS)]));
    const good = C.grantWhy(grantAt(lead.pub, at, { licence: hex(16), live: at, freed: [e(k)] }), lead.pub, at, K.ROOTS);
    const full = C.grantWhy(grantAt(lead.pub, at, { licence: hex(16), live: at, freed: Array.from({ length: C.FREED_MAX }, () => e(hex(32))) }), lead.pub, at, K.ROOTS);
    return { ok: Object.values(got).every(x => x === "shape") && good === null && full === null && C.FREED_MAX === 1000, detail: brief(Object.assign({}, got, { good, full, max: C.FREED_MAX })) };
  }
  /* Of (d): the name holds against a certificate issued before the freeing, never after it, so a desk its
     person comes back to opens under a grant still naming it. */
  async function freedSinceScene() {
    const w = await team({ seats: true });
    const a = w.desks.a, T = T0 + 2 * HOUR;
    w.R.clock.now = T;
    await renew(w, grantAt(w.lead.pub, T, { licence: w.licence, live: T, freed: [{ key: a.pub, at: T }] }));
    w.R.clock.now = T + 2 * HOUR;
    a.cert = certFor(a.pub, w.licence, T - HOUR, DAY, { fields: { pooled: true } });
    const before = await sessionAs(w, "a");
    a.cert = certFor(a.pub, w.licence, T + HOUR, DAY, { fields: { pooled: true } });
    const after = await sessionAs(w, "a");
    const ok = refused(before, "seat-lapsed") && opened(after) && JSON.stringify(storeOf(w).get("seats").freed.map(f => f.at)) === JSON.stringify([T]);
    return { ok, detail: brief({ issuedHourBefore: said(before), issuedHourAfter: said(after) }) };
  }
  await leg("s22d", freedSinceScene, "a desk named as freed at T: a certificate on its key issued at T - 1 h is refused, and one issued at T + 1 h opens under the grant still naming it");
  /* A pooled desk the grant newly names as freed loses the sessions it holds
     and their sockets at once, as a removed desk does, and a colleague's stay; a renewal naming it again at the same instant leaves the
     session its person came back to with a certificate issued since. */
  async function freedSessionScene() {
    const w = await team({ seats: true }), a = w.desks.a, T = T0 + 5 * MIN;
    a.cert = certFor(a.pub, w.licence, T0, DAY, { fields: { pooled: true } });
    prove(w, "c", DAY);
    const sa = await sessionAs(w, "a"), sc = await sessionAs(w, "c");
    const token = opened(sa) ? sa.json.session : "";
    const up = await W.fetch(new Request("https://relay.test/relay/v1/t/" + w.rt + "/socket", { method: "GET", headers: { authorization: "Bearer " + token, upgrade: "websocket" } }), w.R.env);
    const sockId = up.headers.get("x-stand-in-socket");
    const ws = [...w.R.hubs.values()].map(h => h.open.find(x => x.id === sockId)).find(Boolean) || null;
    w.R.clock.now = T;
    const named = await renew(w, grantAt(w.lead.pub, T, { licence: w.licence, live: T, freed: [{ key: a.pub, at: T }] }));
    const listA = await call(w.R, "GET", "/relay/v1/t/" + w.rt + "/since/0", { token });
    const listC = await call(w.R, "GET", "/relay/v1/t/" + w.rt + "/since/0", { token: opened(sc) ? sc.json.session : "" });
    w.R.clock.now = T + 5 * MIN;
    a.cert = certFor(a.pub, w.licence, w.R.clock.now, DAY, { fields: { pooled: true } });
    const sb = await sessionAs(w, "a");
    w.R.clock.now = T + 10 * MIN;
    const again = await renew(w, grantAt(w.lead.pub, w.R.clock.now, { licence: w.licence, live: w.R.clock.now, freed: [{ key: a.pub, at: T }] }, { fields: { until: T + 31 * DAY } }));
    const listB = await call(w.R, "GET", "/relay/v1/t/" + w.rt + "/since/0", { token: opened(sb) ? sb.json.session : "" });
    const shut = !!ws && !!ws.closed && ws.closed.code === 4401;
    const ok = opened(sa) && opened(sc) && named.status === 200 && listA.status === 401 && !!listA.json && listA.json.error === "no-hello"
      && shut && listC.status === 200 && opened(sb) && again.status === 200 && listB.status === 200;
    return { ok, detail: brief({ named: said(named), freedList: said(listA), socket: ws ? ws.closed : "none", colleague: said(listC), cameBack: said(sb), renamed: said(again), cameBackList: said(listB) }) };
  }
  await leg("s22e", freedSessionScene, "a pooled desk newly named as freed loses its session and its socket at once, a colleague's stays, and a renewal naming it again at the same instant leaves the session its person came back to");
  /* A live bearer is judged again at each use by what its hello's certificate said, so a
     run-out the team's evidence now passes by the margin, or a pooled grace the service ends by proving again, stops that bearer as it
     stops a new hello. */
  const listWith = (w, r) => call(w.R, "GET", "/relay/v1/t/" + w.rt + "/since/0", { token: opened(r) ? r.json.session : "" });
  async function liveRunOutScene() {
    const w = await team({ seats: true }), a = w.desks.a;
    a.cert = certFor(a.pub, w.licence, T0, HOUR);
    w.R.clock.now = T0 + 2 * HOUR;
    const sa = await sessionAs(w, "a");
    const before = await listWith(w, sa);
    w.R.clock.now += 5 * MIN;
    prove(w, "c", DAY);
    const sc = await sessionAs(w, "c");
    const after = await listWith(w, sa);
    const ok = opened(sa) && before.status === 200 && opened(sc) && refused(after, "seat-lapsed");
    return { ok, detail: brief({ runOutOpened: said(sa), listedBefore: said(before), colleague: said(sc), listedAfterEvidence: said(after) }) };
  }
  await leg("s23a", liveRunOutScene, "a desk's session opened on a run-out certificate before the margin is refused seat-lapsed on its next use once a colleague proves past the margin");
  async function liveGraceScene() {
    const w = await team({ seats: true }), a = w.desks.a, end = T0 + DAY;
    a.cert = certFor(a.pub, w.licence, T0, DAY, { fields: { pooled: true } });
    w.R.clock.now = end + 2 * HOUR;
    prove(w, "c", DAY);
    await sessionAs(w, "c");
    w.R.clock.now = end + 2 * HOUR + C.SEAT_QUIET_MS + MIN;
    const sa = await sessionAs(w, "a");
    const before = await listWith(w, sa);
    w.R.clock.now += 5 * MIN;
    prove(w, "c", DAY);
    const sc = await sessionAs(w, "c");
    const after = await listWith(w, sa);
    const ok = opened(sa) && before.status === 200 && opened(sc) && refused(after, "seat-lapsed");
    return { ok, detail: brief({ graceOpened: said(sa), listedBefore: said(before), serviceProves: said(sc), listedAfter: said(after) }) };
  }
  await leg("s23b", liveGraceScene, "a pooled desk's session opened in its quiet grace is refused seat-lapsed on its next use once the service proves anyone again");
  /* The same review, finding 2: a pooled desk's certificate runs a day, at most, as the licence service signs it; any other seat's, 30. */
  async function pooledSpanScene() {
    const k = keyPair(false), lic = hex(16);
    const why = (span, pooled) => C.certWhy(certFor(k.pub, lic, T0, span, pooled ? { fields: { pooled: true } } : {}), k.pub, [lic], T0 + MIN, K.ROOTS);
    const w = await team({ seats: true }), a = w.desks.a;
    a.cert = certFor(a.pub, w.licence, T0, 2 * DAY, { fields: { pooled: true } });
    const s = await sessionAs(w, "a");
    const got = { pooledDay: why(DAY, true), pooledDayAndMinute: why(DAY + MIN, true), ordinary30: why(30 * DAY, false) };
    const ok = got.pooledDay === null && got.pooledDayAndMinute === "span" && got.ordinary30 === null && refused(s, "seat-lapsed");
    return { ok, detail: brief(Object.assign(got, { twoDayPooledSession: said(s) })) };
  }
  await leg("s21e", pooledSpanScene, "a pooled certificate over a day is refused as span, and a desk's session on a two-day one is seat-lapsed; a day is taken, and an ordinary certificate's 30 days");
  await leg("s22a", freedScene, "(d) a pooled desk the grant names as freed is refused outright, its certificate current, and opens again once a later grant no longer names it");
  await leg("s22b", nightOnlyScene, "(a)'s measured limit: a removed pooled desk first tried only at night, never refused while the evidence was fresh, is honoured to its end plus 72 hours under (a) alone, as expected; with (d), the grant naming it, it is refused outright, at night, late in the grace and after");
  await leg("s22c", freedShapeScene, "a grant's freed list out of shape (empty, not a list, not keys, a key twice, a bare key, an entry without its instant, one freed after the grant's issue, one with another field, past FREED_MAX, a thousand) is refused shape, and a good one and a full one taken");
  await leg("s21d", pooledNightScene, "a removed pooled desk refused by day stays refused through a quiet night of seven hours and more, its certificate never honoured by the grace again (one refusal kept, by key and end), its next certificate from a later logon opens, and the kept refusal goes at the first prune past the grace's end");
  await leg("s21c", pooledSignedScene, "the pooled mark is signed: one its signature does not cover, or not true, is refused, and a signed pooled certificate opens and knocks at the door");
  /* The door still refuses an ended certificate of a stranger: only a desk session leaves the end to seatGate. */
  async function doorEndedScene() {
    const w = await team({ seats: true });
    const t = w.R.clock.now;
    const door = await call(w.R, "POST", "/relay/v1/t/" + w.rt + "/door", { json: withLeadSeat(w, { refs: [w.licence], t, sig: signHex(w.lead, C.doorBytes(w.rt, t, [w.licence])) }) });
    const knock = async c => {
      const k = keyPair(true), box = hex(32), ch = await call(w.R, "POST", "/relay/v1/t/" + w.rt + "/hello", { json: {} });
      return call(w.R, "POST", "/relay/v1/t/" + w.rt + "/session", { json: { challenge: ch.json.challenge, door: c(k), key: k.keyId, pub: k.pub, box,
        sig: signHex(k, C.doorHelloBytes(w.rt, ch.json.challenge, k.keyId, box)) } });
    };
    const ended = await knock(k => certFor(k.pub, w.licence, t - 2 * DAY, DAY));
    const current = await knock(k => certFor(k.pub, w.licence, t, DAY));
    return { ok: door.status === 200 && said(ended) === "not-enrolled" && current.status === 200 && current.json.invite === true, detail: brief({ ended: said(ended), current: said(current) }) };
  }
  await leg("s18a", doorEndedScene, "a stranger's ended certificate is still refused at the door not-enrolled, and a current one knocks");
  await leg("s17a", ordinaryScene, "O1 an ordinary team's whole sequence (create, enrol, session, upload, list, fetch, renewal, lead session, a desk taken off, a handover), its desks holding certificates of another licence here and none on the relay before this change (engine 158d1826's core, a fixture), gives the same answers and rows but for each desk session's seat and the person its certificate names on a challenge row, keeps nothing of seats, and that relay given this one's store still reads and opens a desk holding none");

  /* ---- THE ORDINARY ARM (piece C-2): every session for a desk's key opens only on a current certificate the service signed for that
     key, of any licence, and ends no later than it. ---- */
  /* A challenge (or the one given), then a hello by `key` carrying `extra` (a seat, an invitation's token); the challenge rides on the answer. */
  async function helloWith(w, key, extra, challenge) {
    const n = challenge || (await call(w.R, "POST", "/relay/v1/t/" + w.rt + "/hello", { json: {} })).json.challenge;
    const body = Object.assign({ challenge: n, key: key.keyId, pub: key.pub, sig: signHex(key, C.helloBytes(w.rt, n, key.keyId)) }, extra || {});
    return Object.assign(await call(w.R, "POST", "/relay/v1/t/" + w.rt + "/session", { json: body }), { challenge: n });
  }
  async function knockWith(w, key, cert, from) {
    const box = key.box || (key.box = hex(32)), ch = await call(w.R, "POST", "/relay/v1/t/" + w.rt + "/hello", { json: {} });
    return call(w.R, "POST", "/relay/v1/t/" + w.rt + "/session", { json: { challenge: ch.json.challenge, door: cert, key: key.keyId, pub: key.pub, box,
      sig: signHex(key, C.doorHelloBytes(w.rt, ch.json.challenge, key.keyId, box)) }, from });
  }
  const doorOf = (w, refs) => setDoor(w, refs);
  const rowOf = (w, r) => (opened(r) ? storeOf(w).get("ses:" + sha(r.json.session)) : null);
  const seatRowsOf = w => storeOf(w).dump().map(([k]) => k).filter(k => /^(seat|pr:)/.test(k));
  /* Each certificate the ordinary arm must refuse, one by one, and the desk's own current one opening. */
  async function ordinaryRefusedScene() {
    const w = await team({});
    const svc = serviceKey(), now = w.R.clock.now, a = w.desks.a, other = keyPair(true), lic = hex(16);
    const viaSvc = K.delegationFor(now, { fields: { may: ["licence"], key: { id: svc.id, pub: svc.pub } } });
    w.R.env.REVOKED = revokedText([svc.pub]);
    const after = (c, o) => Object.assign(c, o);
    const cases = {
      none: undefined,
      ended: certFor(a.pub, lic, now - 8 * DAY, 7 * DAY),
      atItsEnd: certFor(a.pub, lic, now - 7 * DAY, 7 * DAY),
      endedPooled: certFor(a.pub, lic, now - DAY - HOUR, DAY, { pooled: true }),
      otherDesk: certFor(other.pub, lic, now, 7 * DAY),
      forged: certFor(a.pub, lic, now, 7 * DAY, { forger: { privateKey: other.privateKey } }),
      notLicence: certFor(a.pub, lic, now, 7 * DAY, { via: K.delegationFor(now) }),
      pastSpan: certFor(a.pub, lic, now, 31 * DAY),
      pooledPastDay: certFor(a.pub, lic, now, DAY + MIN, { pooled: true }),
      ahead: certFor(a.pub, lic, now + 6 * MIN, 7 * DAY),
      revokedKey: certFor(a.pub, lic, now, 7 * DAY, { signer: svc, via: viaSvc }),
      deskOnlyUnsigned: after(certFor(a.pub, lic, now, 7 * DAY), { deskOnly: true }),
      pooledUnsigned: after(certFor(a.pub, lic, now, DAY), { pooled: true }),
      deskOnlyNotTrue: certFor(a.pub, lic, now, 7 * DAY, { fields: { deskOnly: "yes" } }),
      deskOnlyFalse: certFor(a.pub, lic, now, 7 * DAY, { fields: { deskOnly: false } }),
      pooledNotTrue: certFor(a.pub, lic, now, DAY, { fields: { pooled: 1 } }),
      notACert: { kind: "etiuda-seat-certificate" },
      text: "seat",
    };
    const got = {};
    for (const [n, c] of Object.entries(cases)) got[n] = await session(w, a, c);
    const good = await session(w, a, certFor(a.pub, lic, now, 7 * DAY));
    const ok = Object.values(got).every(r => refused(r, "seat-lapsed")) && opened(good);
    return { ok, detail: brief(Object.assign({}, ...Object.entries(got).map(([n, r]) => ({ [n]: said(r) })), { good: said(good) })) };
  }
  /* Any licence opens, a desk-only certificate (the desk's own trial) and a pooled one among them, and both marks at once in the service's
     order; a session row keeps the seat and nothing of seats is stored. */
  async function anyLicenceScene() {
    const w = await team({ desks: ["a", "b", "c", "d"] }), now = w.R.clock.now, d = w.desks;
    const certs = { a: certFor(d.a.pub, hex(16), now, 7 * DAY), b: certFor(d.b.pub, hex(16), now, 14 * DAY, { deskOnly: true }),
      c: certFor(d.c.pub, hex(16), now, DAY, { pooled: true }), d: certFor(d.d.pub, hex(16), now, DAY, { pooled: true, deskOnly: true }) };
    const got = {};
    for (const n of Object.keys(certs)) got[n] = await session(w, d[n], certs[n]);
    const read = await call(w.R, "GET", "/relay/v1/t/" + w.rt + "/since/0", { token: opened(got.a) ? got.a.json.session : "" });
    const kept = Object.keys(certs).every(n => { const row = rowOf(w, got[n]); return !!row && !!row.seat && row.seat.licence === certs[n].licence && row.seat.until === certs[n].until && row.seat.pub === d[n].pub; });
    const ok = Object.values(got).every(opened) && read.status === 200 && kept && seatRowsOf(w).length === 0;
    return { ok, detail: brief({ anyLicence: said(got.a), deskOnly: said(got.b), pooled: said(got.c), pooledDeskOnly: said(got.d), since: read.status, seatKept: kept, seatRows: seatRowsOf(w) }) };
  }
  /* The door is untouched: on an ordinary team a stranger's certificate of a licence the door does not name, or a desk-only one of a
     licence it names, still knocks not-enrolled, a current one of its licence still asks; an empty or missing list is still "door"; and an
     enrolled desk knocking is judged by the ordinary arm. */
  async function doorUntouchedScene() {
    const w = await team({}), now = w.R.clock.now, L = w.licence;
    const door = await doorOf(w, [L]);
    const s1 = keyPair(true), s2 = keyPair(true), s3 = keyPair(true);
    const otherLicence = await knockWith(w, s1, certFor(s1.pub, hex(16), now, 7 * DAY));
    const deskOnly = await knockWith(w, s2, certFor(s2.pub, L, now, 7 * DAY, { deskOnly: true }));
    const asks = await knockWith(w, s3, certFor(s3.pub, L, now, 7 * DAY));
    const c = certFor(s3.pub, L, now, 7 * DAY);
    const lists = [[], undefined, null].map(refs => C.certWhy(c, s3.pub, refs, now, K.ROOTS, []));
    const enrolled = await knockWith(w, w.desks.a, certFor(w.desks.a.pub, L, now, 7 * DAY));
    const ok = door.status === 200 && said(otherLicence) === "not-enrolled" && said(deskOnly) === "not-enrolled" && asks.status === 200 && asks.json.invite === true
      && lists.every(x => x === "door") && opened(enrolled) && enrolled.json.invite === undefined && !!(rowOf(w, enrolled) || {}).seat;
    return { ok, detail: brief({ door: said(door), otherLicence: said(otherLicence), deskOnly: said(deskOnly), asks: said(asks), emptyLists: lists, enrolledKnock: said(enrolled) }) };
  }
  /* Mid-session: a session ends at its certificate's end, one answer from that instant (no-hello, so the desk says hello again at once and
     is asked there); a longer certificate leaves the thirty minutes, and the lead's session holds none; and a session the strict arm opened
     on a run-out certificate, the team then released, is ended by the ordinary arm at its next use. */
  async function midSessionScene() {
    const w = await team({}), a = w.desks.a, b = w.desks.b, now = w.R.clock.now;
    a.cert = certFor(a.pub, hex(16), now - 7 * DAY + 10 * MIN, 7 * DAY);
    const s = await sessionAs(w, "a");
    const end = a.cert.until, at = {};
    for (const [n, t] of [["minuteBefore", end - MIN], ["lastMs", end - 1], ["atEnd", end], ["after", end + 1]]) { w.R.clock.now = t; at[n] = said(await listWith(w, s)); }
    const again = await sessionAs(w, "a");
    w.R.clock.now = now;
    const long = await session(w, b, certFor(b.pub, hex(16), now, 7 * DAY));
    const lead = await session(w, w.lead);
    const st = await team({ seats: true }), sa = st.desks.a;
    sa.cert = certFor(sa.pub, st.licence, T0, HOUR);
    st.R.clock.now = T0 + 2 * HOUR;
    const strictS = await sessionAs(st, "a");
    const strictBefore = await listWith(st, strictS);
    st.R.clock.now += MIN;
    const release = await renew(st, grantAt(st.lead.pub, st.R.clock.now, { licence: st.licence, release: true }, { fields: { until: st.R.clock.now + 31 * DAY } }));
    const released = await listWith(st, strictS);
    const ok = opened(s) && s.json.until === end && at.minuteBefore === 200 && at.lastMs === 200 && at.atEnd === "no-hello" && at.after === "no-hello"
      && refused(again, "seat-lapsed") && opened(long) && long.json.until === now + C.SESSION_MS && opened(lead) && lead.json.until === now + C.SESSION_MS
      && !(rowOf(w, lead) || {}).seat && opened(strictS) && strictBefore.status === 200 && release.status === 200 && said(released) === "no-hello";
    return { ok, detail: brief({ cappedAtEnd: opened(s) && s.json.until === end, lists: at, helloAtEnd: said(again), longUntilIsThirtyMin: opened(long) && long.json.until === now + C.SESSION_MS,
      leadUntil: opened(lead) && lead.json.until === now + C.SESSION_MS, strictRunOut: said(strictS), released: said(released) }) };
  }
  /* No hello issues a session for a desk's key without a seat: the enrolled hello, the enrolled knock, a joiner's first knock, the resume of
     its bound request, the door's request and its resume, on an ordinary team and an Entra one, each keep the seat of the certificate the
     hello carried and end no later than it; only the lead's on an ordinary team keeps none. */
  async function sessionSeatScene() {
    const rows = {};
    for (const [kind, o] of [["ordinary", {}], ["entra", { seats: true }]]) {
      const w = await team(Object.assign({ desks: ["a", "b", "c"] }, o)), now = w.R.clock.now, L = w.licence, got = {};
      const cert = (k, lic) => certFor(k.pub, lic || (kind === "entra" ? L : hex(16)), now, 7 * DAY);
      const checked = (name, r, c, k) => { const row = rowOf(w, r); got[name] = !!row && !!row.seat && row.seat.pub === k.pub && row.seat.until === c.until && row.until <= c.until ? "seat" : said(r) + (row ? " none" : ""); };
      let c = cert(w.desks.a);
      checked("hello", await session(w, w.desks.a, c), c, w.desks.a);
      await doorOf(w, [L]);
      c = cert(w.desks.b, L);
      checked("knock", await knockWith(w, w.desks.b, c), c, w.desks.b);
      const j = joiner(w, "j");
      c = cert(j);
      checked("joinKnock", await knockAs(w, j, c), c, j);
      w.R.clock.now += 40 * MIN;
      c = certFor(j.pub, kind === "entra" ? L : hex(16), w.R.clock.now, 7 * DAY);
      checked("resume", await helloWith(w, j, { seat: c }), c, j);
      const k = keyPair(true);
      await doorOf(w, [L]);
      c = certFor(k.pub, L, w.R.clock.now, 7 * DAY);
      checked("doorRequest", await knockWith(w, k, c), c, k);
      checked("doorResume", await knockWith(w, k, c), c, k);
      const lead = await session(w, w.lead, kind === "entra" ? certFor(w.lead.pub, L, w.R.clock.now, 7 * DAY, { lead: true }) : undefined);
      got.lead = opened(lead) ? (rowOf(w, lead).seat ? "seat" : "none") : said(lead);
      rows[kind] = got;
    }
    const want = n => (n === "lead" ? null : "seat");
    const ok = Object.entries(rows.ordinary).every(([n, v]) => v === (want(n) || "none")) && Object.entries(rows.entra).every(([n, v]) => v === "seat");
    return { ok, detail: brief(rows) };
  }
  /* The lead's key on an ordinary team is not asked, and its session runs its thirty minutes; on an Entra team it is (s1a). */
  async function leadOrdinaryScene() {
    const w = await team({}), st = await team({ seats: true });
    const none = await session(w, w.lead), strictNone = await session(st, st.lead);
    const strictOther = await session(st, st.lead, certFor(st.lead.pub, hex(16), st.R.clock.now, DAY, { lead: true }));
    const ok = opened(none) && !(rowOf(w, none) || {}).seat && refused(strictNone, "seat-lapsed") && refused(strictOther, "seat-lapsed");
    return { ok, detail: brief({ ordinaryLeadNone: said(none), entraLeadNone: said(strictNone), entraLeadOtherLicence: said(strictOther) }) };
  }
  /* The door stage: a knock on a run-out certificate is refused not-enrolled, as every refused certificate is, takes no request and spends its
     challenge; a current certificate on a fresh challenge opens the request's session; both resumes ask the seat again; on an Entra team a
     certificate of another licence than the team's is refused, and a key with none is not enrolled. */
  async function inviteStageScene() {
    const w = await team({}), j = joiner(w, "j"), now = w.R.clock.now;
    const ranOut = await knockAs(w, j, certFor(j.pub, w.licence, now - 8 * DAY, 7 * DAY));
    const rows0 = storeOf(w).list("inv:").length, spentChallenge = storeOf(w).get("chu:" + ranOut.challenge) !== undefined;
    const good = certFor(j.pub, w.licence, now, 7 * DAY);
    const sameChallenge = await knockAs(w, j, good, ranOut.challenge);
    const fresh = await knockAs(w, j, good);
    const took = opened(fresh) && fresh.json.invite === true && !!fresh.json.door && storeOf(w).list("inv:").length === 1;
    w.R.clock.now += 40 * MIN;
    const resumeNone = await helloWith(w, j, {});
    const resumeGood = await helloWith(w, j, { seat: good });
    const st = await team({ seats: true }), sj = joiner(st, "j"), sk = joiner(st, "k");
    const strictOther = await knockAs(st, sj, certFor(sj.pub, hex(16), st.R.clock.now, 7 * DAY));
    const strictNone = await helloWith(st, sk, {});
    const strictTeam = await knockAs(st, sk, certFor(sk.pub, st.licence, st.R.clock.now, 7 * DAY));
    const ok = refused(ranOut, "not-enrolled") && rows0 === 0 && spentChallenge && said(sameChallenge) === "hello-replay" && took
      && refused(resumeNone, "seat-lapsed") && opened(resumeGood) && resumeGood.json.invite === true
      && refused(strictOther, "not-enrolled") && refused(strictNone, "not-enrolled") && opened(strictTeam);
    return { ok, detail: brief({ took, resumeInvite: resumeGood.json && resumeGood.json.invite, ranOut: said(ranOut), requestsAfterRefusal: rows0, challengeSpent: spentChallenge, sameChallenge: said(sameChallenge), fresh: said(fresh),
      resumeNone: said(resumeNone), resumeGood: said(resumeGood), entraOtherLicence: said(strictOther), entraNone: said(strictNone), entraTeamLicence: said(strictTeam) }) };
  }
  /* Lapse first: a lapsed ordinary team's desk is told team-lapsed whatever its seat, and so is the lead; a read-only team still opens
     sessions, so its desk then meets the seat. */
  async function lapseFirstScene() {
    const w = await team({ paid: false }), a = w.desks.a;
    w.R.clock.now = w.firstGrant.until + MIN;
    const unseated = await session(w, a), seated = await session(w, a, certFor(a.pub, hex(16), w.R.clock.now, 7 * DAY)), lead = await session(w, w.lead);
    const ro = await team({});
    ro.R.clock.now = ro.firstGrant.until + 31 * DAY;
    const roNone = await session(ro, ro.desks.a), roSeat = await session(ro, ro.desks.a, certFor(ro.desks.a.pub, hex(16), ro.R.clock.now, 7 * DAY));
    const ok = refused(unseated, "team-lapsed") && refused(seated, "team-lapsed") && refused(lead, "team-lapsed") && refused(roNone, "seat-lapsed") && opened(roSeat);
    return { ok, detail: brief({ lapsedUnseated: said(unseated), lapsedSeated: said(seated), lapsedLead: said(lead), readOnlyNone: said(roNone), readOnlySeated: said(roSeat) }) };
  }
  /* A person's store: its session is judged by its store certificate alone; a seat certificate does not open it, and a store session,
     carrying no seat, is never refused for that. */
  async function storeScene() {
    const R = S.relayEnv(Object.assign({ roots: K.ROOTS }, TEAM_COPY ? { team: TEAM_COPY } : {}));
    R.clock.now = T0;
    const mark = "6d".repeat(32), lead = keyPair(false), rt = hex(16), a = Object.assign(keyPair(true), { place: "k-" + hex(8) });
    const g = { kind: "etiuda-store-grant", format: 1, lead: lead.pub, mark, issued: T0, until: T0 + 30 * DAY, paid: true,
      via: K.delegationFor(T0, { fields: { may: ["licence", "relay-grant"] } }) };
    g.sig = { alg: "ed25519", keyId: K.DELEGATE.id, value: "" };
    g.sig.value = signHex(K.DELEGATE, C.grantBytes(g));
    const storeCert = (pub, issued, span) => {
      const c = { kind: "etiuda-store-certificate", format: 1, desk: pub, mark, issued, until: issued + span, via: K.delegationFor(issued, { fields: { may: ["licence"] } }) };
      c.sig = { alg: "Ed25519", keyId: K.DELEGATE.id, value: "" };
      c.sig.value = signHex(K.DELEGATE, C.storeCertBytes(c));
      return c;
    };
    const made = await call(R, "POST", "/relay/v1/teams", { json: K.createBody(rt, lead, T0, b => signHex(lead, b), { grant: g }) });
    const keys = [{ id: a.keyId, pub: a.pub, desk: a.place }], aCert = storeCert(a.pub, T0, DAY);
    const enrolled = await call(R, "POST", "/relay/v1/t/" + rt + "/devices", { json: { keys, rev: 1, t: T0, sig: signHex(lead, C.devicesBytes(rt, 1, T0, keys)),
      seat: aCert, by: { pub: a.pub, sig: signHex(a, C.storeDevicesBytes(rt, 1, T0, keys)) } } });
    const w = { R, rt, lead };
    const own = await session(w, a, aCert);
    const seatCert = await session(w, a, certFor(a.pub, hex(16), T0, 7 * DAY));
    const none = await session(w, a);
    R.clock.now = T0 + 20 * MIN;
    const later = await listWith(w, own);
    const ok = made.status === 200 && enrolled.status === 200 && opened(own) && own.json.until === T0 + C.SESSION_MS && !(rowOf(w, own) || {}).seat
      && refused(seatCert, "seat-lapsed") && refused(none, "seat-lapsed") && later.status === 200;
    return { ok, detail: brief({ made: said(made), enrolled: said(enrolled), storeCert: said(own), seatCert: said(seatCert), none: said(none), twentyMinutesOn: said(later) }) };
  }
  await leg("s24a", ordinaryRefusedScene, "the ordinary arm: on a team with no seats a desk with no certificate, an ended one (at its end too, a pooled one included), another desk's, a forged one, one under a delegation that may not sign licences, past its span (30 days, a pooled one a day), issued ahead, signed by a revoked key, a desk-only or pooled mark its signature does not cover, a mark that is not true, or no certificate at all, is each refused seat-lapsed, and its own current one opens");
  await leg("s24b", anyLicenceScene, "on a team with no seats a current certificate of any licence opens, a desk-only one (the desk's own trial), a pooled one and one with both marks among them; each session row keeps its seat, and nothing of seats is stored");
  await leg("s24c", doorUntouchedScene, "the door is untouched: on an ordinary team a stranger's certificate of a licence the door does not name, or a desk-only one of a licence it names, knocks not-enrolled, a current one of its licence asks, an empty or missing list is still door, and an enrolled desk's knock opens on the ordinary arm");
  await leg("s24d", midSessionScene, "mid-session: a desk's session ends at its certificate's end (its until that end, a list a millisecond before it read, at it and after it no-hello, a hello then seat-lapsed); a longer certificate leaves the thirty minutes, the lead's session keeps none; a session the strict arm opened on a run-out certificate is ended no-hello once the team is released");
  await leg("s24e", sessionSeatScene, "no hello issues a session for a desk's key without a seat: the enrolled hello and knock, a joiner's first knock and its resume, the door's request and resume, on an ordinary and an Entra team, each keep the certificate's seat and end no later than it; the lead's on an ordinary team keeps none");
  await leg("s24f", leadOrdinaryScene, "the lead's key opens with no certificate on an ordinary team, its session keeping no seat, and is refused with none, or a lead seat's of another licence, on an Entra team");
  await leg("s24g", inviteStageScene, "the door stage on every team: a knock on a run-out certificate is refused not-enrolled, takes no request and spends its challenge; a current certificate on a fresh challenge opens the request's session; both resumes ask the seat again; on an Entra team another licence's certificate is refused and a key with none is not enrolled");
  await leg("s24h", lapseFirstScene, "lapse first: a lapsed ordinary team's desk is told team-lapsed seated or not, and so is the lead; a read-only team's desk meets the seat, refused with none and open with one");
  /* ---- A freed key at the invitation stage (the relay-admission review's class A): the grant's freed list is the seat rule's at every
     hello that reads the team, so a key named as freed on a certificate issued before the freeing opens no invitation session, a token's,
     a resume's or a door's reopening of a token-bound request, loses the invitation session and socket it holds, and opens again on a
     certificate issued since. ---- */
  const freeGrant = (w, pub, at) => grantAt(w.lead.pub, w.R.clock.now, { licence: w.licence, live: w.R.clock.now, freed: [{ key: pub, at }] });
  async function freedTokenScene() {
    const w = await team({ seats: true }), j = joiner(w, "j"), early = certFor(j.pub, w.licence, T0, DAY);
    w.R.clock.now = T0 + HOUR;
    const named = await renew(w, freeGrant(w, j.pub, w.R.clock.now));
    const hello = await knockAs(w, j, early);
    const requests = storeOf(w).list("inv:").length;
    const ok = named.status === 200 && refused(hello, "seat-lapsed") && requests === 0;
    return { ok, detail: brief({ named: said(named), knock: said(hello), requests }) };
  }
  async function freedResumeScene() {
    const w = await team({ seats: true }), j = joiner(w, "j"), early = certFor(j.pub, w.licence, T0, DAY);
    const first = await knockAs(w, j, early);
    w.R.clock.now = T0 + HOUR;
    const named = await renew(w, freeGrant(w, j.pub, w.R.clock.now));
    const resume = await helloWith(w, j, { seat: early });
    const ok = opened(first) && named.status === 200 && refused(resume, "seat-lapsed");
    return { ok, detail: brief({ first: said(first), named: said(named), resume: said(resume) }) };
  }
  async function freedInviteSessionScene() {
    const w = await team({ seats: true }), j = joiner(w, "j"), early = certFor(j.pub, w.licence, T0, DAY);
    const s = await knockAs(w, j, early);
    const before = await listWith(w, s), token = opened(s) ? s.json.session : "", reqId = opened(s) ? s.json.door : "";
    const ownBefore = await call(w.R, "GET", "/relay/v1/t/" + w.rt + "/b/" + reqId, { token });
    const up = await W.fetch(new Request("https://relay.test/relay/v1/t/" + w.rt + "/socket", { method: "GET", headers: { authorization: "Bearer " + token, upgrade: "websocket" } }), w.R.env);
    /* Simulate a socket held from before the relay upgrade so the renewal's close of freed invitation sockets is still proved. */
    const held = w.R.hubs.get(w.rt).accept({ ses: sha(token), key: null, inv: reqId });
    const sockId = held.headers.get("x-stand-in-socket");
    const ws = [...w.R.hubs.values()].map(h => h.open.find(x => x.id === sockId)).find(Boolean) || null;
    w.R.clock.now = T0 + 5 * MIN;
    const named = await renew(w, freeGrant(w, j.pub, w.R.clock.now));
    const after = await listWith(w, s);
    const shut = !!ws && !!ws.closed && ws.closed.code === 4401;
    const ok = opened(s) && refused(before, "not-enrolled") && ownBefore.status === 404 && up.status === 403 && named.status === 200 && after.status === 401 && !!after.json && after.json.error === "no-hello" && shut;
    return { ok, detail: brief({ token: said(s), listedBefore: said(before), ownBefore: said(ownBefore), sock: up.status, named: said(named), listedAfter: said(after), socket: ws ? ws.closed : "none" }) };
  }
  async function freedSinceInviteScene() {
    const w = await team({ seats: true }), j = joiner(w, "j");
    w.R.clock.now = T0 + HOUR;
    const named = await renew(w, freeGrant(w, j.pub, w.R.clock.now));
    w.R.clock.now += 5 * MIN;
    const late = certFor(j.pub, w.licence, w.R.clock.now, DAY);
    const hello = await knockAs(w, j, late);
    const list = await listWith(w, hello);
    const own = await call(w.R, "GET", "/relay/v1/t/" + w.rt + "/b/" + (opened(hello) ? hello.json.door : ""), { token: opened(hello) ? hello.json.session : "" });
    w.R.clock.now += 40 * MIN;
    const resume = await helloWith(w, j, { seat: late });
    const ok = named.status === 200 && opened(hello) && refused(list, "not-enrolled") && own.status === 404 && opened(resume);
    return { ok, detail: brief({ named: said(named), knock: said(hello), listed: said(list), own: said(own), resume: said(resume) }) };
  }
  async function freedDoorScene() {
    const w = await team({ seats: true }), j = joiner(w, "j"), early = certFor(j.pub, w.licence, T0, DAY);
    const door = await doorOf(w, [w.licence]);
    const first = await knockAs(w, j, early);
    w.R.clock.now = T0 + HOUR;
    const named = await renew(w, freeGrant(w, j.pub, w.R.clock.now));
    const knock = await knockWith(w, j, early);
    w.R.clock.now += 5 * MIN;
    const late = await knockWith(w, j, certFor(j.pub, w.licence, w.R.clock.now, DAY));
    const ok = door.status === 200 && opened(first) && named.status === 200 && refused(knock, "seat-lapsed") && opened(late);
    return { ok, detail: brief({ door: said(door), first: said(first), named: said(named), knockBefore: said(knock), knockSince: said(late) }) };
  }
  await leg("s30a", freedTokenScene, "a key the grant names as freed, on a current certificate issued before the freeing, is refused seat-lapsed at the door, no request taken");
  await leg("s30b", freedResumeScene, "a key bound to an invitation and then named as freed is refused seat-lapsed at its resume on the certificate it joined with");
  await leg("s30c", freedInviteSessionScene, "an invitation session open when the grant newly names its key as freed ends at that renewal, its list no-hello and its socket closed");
  await leg("s30d", freedSinceInviteScene, "a key named as freed and then given a certificate issued since knocks at the door, lists, and resumes");
  await leg("s30e", freedDoorScene, "a door-bound key named as freed reopens no session at the door on its earlier certificate, and does on one issued since");
  /* An enrolled desk the lead frees (the service's freed list for its key): its next device hello and its next invitation hello are
     refused, and the device and invitation sessions it holds end on the renewal that frees it. */
  async function freedEveryPathScene() {
    const w = await team({ seats: true }), a = w.desks.a, j = joiner(w, "j"), jc = certFor(j.pub, w.licence, T0, DAY);
    prove(w, "a", DAY);
    const dev = await sessionAs(w, "a");
    const reqS = await knockAs(w, j, jc);
    const devBefore = await listWith(w, dev), reqBefore = await listWith(w, reqS);
    w.R.clock.now = T0 + 5 * MIN;
    const at = w.R.clock.now;
    const named = await renew(w, grantAt(w.lead.pub, at, { licence: w.licence, live: at, freed: [{ key: a.pub, at }, { key: j.pub, at }] }));
    const devAfter = await listWith(w, dev), reqAfter = await listWith(w, reqS);
    const devHello = await sessionAs(w, "a");
    const reqHello = await knockAs(w, j, jc);
    const ended = r => r.status === 401 && !!r.json && r.json.error === "no-hello";
    const ok = opened(dev) && opened(reqS) && devBefore.status === 200 && refused(reqBefore, "not-enrolled") && named.status === 200
      && ended(devAfter) && ended(reqAfter) && refused(devHello, "seat-lapsed") && refused(reqHello, "seat-lapsed");
    return { ok, detail: brief({ device: said(dev), request: said(reqS), named: said(named), deviceListAfter: said(devAfter), requestListAfter: said(reqAfter),
      nextDeviceHello: said(devHello), nextKnock: said(reqHello) }) };
  }
  await leg("s30f", freedEveryPathScene, "an enrolled desk and a joiner the grant names as freed: the desk's device session and the joiner's request session end no-hello on that renewal, and the desk's next device hello and the joiner's next knock are each refused seat-lapsed");
  /* An ordinary licence's grant carrying the service's freed list, a top-level freed: [{key, at}] on a grant without seats, newest first:
     the team stays ordinary (no seats row, any licence's certificate still opens a desk not named), a named key is refused at once at the
     device hello and on the invitation path and loses the sessions it holds, and with no licence named no certificate issued since
     clears it, nor does a later grant naming nobody. Any other placement, or a list out of shape, is refused shape. */
  async function freedOrdinaryScene() {
    const w = await team({}), a = w.desks.a, j = joiner(w, "j");
    a.cert = certFor(a.pub, hex(16), T0, DAY);
    const jc = certFor(j.pub, hex(16), T0, DAY);
    const dev = await sessionAs(w, "a"), invS = await knockAs(w, j, jc);
    w.R.clock.now = T0 + 5 * MIN;
    const at = w.R.clock.now, freed = [{ key: a.pub, at }, { key: j.pub, at: at - MIN }];
    const top = list => grantAt(w.lead.pub, at, undefined, { fields: { freed: list } });
    const why = g => C.grantWhy(g, w.lead.pub, at, K.ROOTS);
    const bad = {
      empty: why(top([])), notList: why(top({ key: a.pub, at })), oldestFirst: why(top(freed.slice().reverse())), twice: why(top([freed[0], freed[0]])),
      afterIssue: why(top([{ key: a.pub, at: at + 1 }])), extraField: why(top([{ key: a.pub, at, licence: hex(16) }])), bareKey: why(top([a.pub])),
      upperKey: why(top([{ key: a.pub.toUpperCase(), at }])), tooMany: why(top(Array.from({ length: C.FREED_MAX + 1 }, (_, i) => ({ key: hex(32), at: at - i })))),
      inSeats: why(grantAt(w.lead.pub, at, { freed })), besideSeats: why(grantAt(w.lead.pub, at, { licence: w.licence, live: at }, { fields: { freed } })),
    };
    const full = why(top(Array.from({ length: C.FREED_MAX }, (_, i) => ({ key: hex(32), at: at - i }))));
    const named = await renew(w, top(freed));
    const devAfter = await listWith(w, dev), invAfter = await listWith(w, invS);
    const devHello = await sessionAs(w, "a"), resume = await helloWith(w, j, { seat: jc });
    const invHello = await knockAs(w, a, a.cert);
    const other = await session(w, w.desks.b, certFor(w.desks.b.pub, hex(16), w.R.clock.now, DAY));
    const stillOrdinary = storeOf(w).get("seats") === undefined;
    w.R.clock.now += MIN;
    const since = await session(w, a, certFor(a.pub, hex(16), w.R.clock.now, DAY));
    w.R.clock.now += MIN;
    const lifted = await renew(w, grantAt(w.lead.pub, w.R.clock.now));
    const back = await sessionAs(w, "a");
    /* A name lapses at its at plus the longest certificate span, never because a grant omits the list (G1): a grant past that span
       keeps a newer name and drops the lapsed one. */
    w.R.clock.now = at + 30 * DAY + MIN;
    const fresh = hex(32), past = await renew(w, grantAt(w.lead.pub, w.R.clock.now, undefined, { fields: { freed: [{ key: fresh, at: w.R.clock.now }] } }));
    const keptKeys = ((storeOf(w).get("freedAll") || {}).freed || []).map(x => x.key);
    const lapsedDropped = past.status === 200 && keptKeys.indexOf(fresh) > -1 && keptKeys.indexOf(a.pub) < 0 && keptKeys.indexOf(j.pub) < 0;
    const ended = r => r.status === 401 && !!r.json && r.json.error === "no-hello";
    const ok = opened(dev) && opened(invS) && Object.values(bad).every(v => v === "shape") && full === null && named.status === 200 && ended(devAfter) && ended(invAfter)
      && refused(devHello, "seat-lapsed") && refused(resume, "seat-lapsed") && refused(invHello, "seat-lapsed") && opened(other) && stillOrdinary
      && refused(since, "seat-lapsed") && lifted.status === 200 && refused(back, "seat-lapsed") && lapsedDropped;
    return { ok, detail: brief({ device: said(dev), invitation: said(invS), refusedShapes: bad, fullList: full, named: said(named), deviceListAfter: said(devAfter),
      invitationListAfter: said(invAfter), nextDeviceHello: said(devHello), resume: said(resume), nextInvitationHello: said(invHello), otherDesk: said(other),
      stillOrdinary, certSince: said(since), lifted: said(lifted), earlierCertAfterListlessGrant: said(back), lapsedDropped, keptKeys }) };
  }
  await leg("s30g", freedOrdinaryScene, "an ordinary licence's grant naming keys as freed (a top-level freed list on a grant without seats, newest first): the team stays ordinary, the named desk's device and invitation sessions end no-hello, its next device hello, invitation resume and invitation hello are refused seat-lapsed, a desk not named opens on any licence, a certificate issued since clears nothing while no grant names the team's licence (s30j and s30h clear one that does), a later grant naming nobody lifts nothing; a full list of FREED_MAX is taken, and an empty list, one not a list, oldest first, a key twice, an entry after the grant's issue, an entry with another field, a bare key, an upper-case key, one past FREED_MAX, the list inside seats, or the list beside seats is refused shape");
  /* The ordinary licence's kept freed names, merged from every grant that lists them. A name held
     at T and named again by a grant at an earlier instant keeps T: a certificate issued between the two instants is still refused, and
     what the relay stores for the key is T. A later instant replaces it, so the control reads the same key at the later one. */
  async function freedOlderAtScene() {
    const w = await team({}), a = w.desks.a;
    w.R.clock.now = T0 + 10 * MIN;
    const T = w.R.clock.now, E = T - 5 * MIN;
    const first = await renew(w, grantAt(w.lead.pub, T, undefined, { fields: { licence: w.licence, freed: [{ key: a.pub, at: T }] } }));
    w.R.clock.now = T + 10 * MIN;
    const replay = await renew(w, grantAt(w.lead.pub, w.R.clock.now, undefined, { fields: { licence: w.licence, freed: [{ key: a.pub, at: E }] } }));
    const keptAt = () => ((storeOf(w).get("freedAll") || {}).freed || []).filter(x => x.key === a.pub).map(x => x.at);
    const afterReplay = keptAt();
    const between = await session(w, a, certFor(a.pub, w.licence, T - 2 * MIN, DAY));
    const since = await session(w, a, certFor(a.pub, w.licence, T + MIN, DAY));
    w.R.clock.now += 10 * MIN;
    const later = w.R.clock.now - MIN;
    const newer = await renew(w, grantAt(w.lead.pub, w.R.clock.now, undefined, { fields: { licence: w.licence, freed: [{ key: a.pub, at: later }] } }));
    const afterNewer = keptAt();
    const ok = first.status === 200 && replay.status === 200 && afterReplay.length === 1 && afterReplay[0] === T && refused(between, "seat-lapsed") && opened(since)
      && newer.status === 200 && afterNewer.length === 1 && afterNewer[0] === later;
    return { ok, detail: brief({ first: said(first), olderReplay: said(replay), keptAfterOlder: afterReplay, certBetween: said(between), certSince: said(since), newer: said(newer), keptAfterNewer: afterNewer }) };
  }
  await leg("s30h", freedOlderAtScene, "an ordinary licence's name held at T, named again by a grant at an earlier instant, keeps T: a certificate of the team's licence issued between the two is still refused seat-lapsed and one issued after T opens; a grant naming it at a later instant replaces T");
  /* The merged list's cap: a newer grant naming three new keys on a full list keeps them first, then the newest kept by instant, and drops
     the three oldest kept. */
  async function freedMergeCapScene() {
    const w = await team({});
    w.R.clock.now = T0 + 10 * MIN;
    const t1 = w.R.clock.now, old = Array.from({ length: C.FREED_MAX }, (_, i) => ({ key: hex(32), at: t1 - i }));
    const first = await renew(w, grantAt(w.lead.pub, t1, undefined, { fields: { freed: old } }));
    w.R.clock.now = t1 + MIN;
    const t2 = w.R.clock.now, extra = Array.from({ length: 3 }, (_, i) => ({ key: hex(32), at: t2 - i }));
    const second = await renew(w, grantAt(w.lead.pub, t2, undefined, { fields: { freed: extra } }));
    const kept = ((storeOf(w).get("freedAll") || {}).freed || []).map(x => x.key);
    const dropped = old.slice(-3).map(x => x.key), survived = old.slice(0, C.FREED_MAX - 3).map(x => x.key);
    const ok = first.status === 200 && second.status === 200 && kept.length === C.FREED_MAX && extra.every(x => kept.indexOf(x.key) > -1)
      && survived.every(k => kept.indexOf(k) > -1) && dropped.every(k => kept.indexOf(k) < 0);
    return { ok, detail: brief({ first: said(first), second: said(second), kept: kept.length, max: C.FREED_MAX, newestKept: extra.every(x => kept.indexOf(x.key) > -1),
      oldestDropped: dropped.every(k => kept.indexOf(k) < 0) }) };
  }
  await leg("s30i", freedMergeCapScene, "an ordinary licence's merged freed list never holds more than FREED_MAX: a newer grant naming three new keys on a full list keeps them and the newest kept by instant, and drops the three oldest kept");
  /* Past the cap the newest grant's own list wins over freeing time: the service picks it by each row's end, so a key freed long ago and
     still named outlives newer-freed rows the service has since dropped as ended. */
  async function freedCapByGrantScene() {
    const w = await team({}), a = w.desks.a;
    w.R.clock.now = T0 + 10 * MIN;
    const t1 = w.R.clock.now, oldAt = t1 - 5 * DAY;
    a.cert = certFor(a.pub, hex(16), oldAt - DAY, 7 * DAY);
    const recent = Array.from({ length: C.FREED_MAX - 1 }, (_, i) => ({ key: hex(32), at: t1 - i }));
    const first = await renew(w, grantAt(w.lead.pub, t1, undefined, { fields: { freed: recent.concat([{ key: a.pub, at: oldAt }]) } }));
    w.R.clock.now = t1 + MIN;
    const t2 = w.R.clock.now, ended = recent.slice(0, 3), fresh = Array.from({ length: 3 }, (_, i) => ({ key: hex(32), at: t2 - i }));
    const second = await renew(w, grantAt(w.lead.pub, t2, undefined, { fields: { freed: fresh.concat(recent.slice(3), [{ key: a.pub, at: oldAt }]) } }));
    const kept = ((storeOf(w).get("freedAll") || {}).freed || []).map(x => x.key);
    const oldKept = kept.indexOf(a.pub) > -1, endedDropped = ended.every(x => kept.indexOf(x.key) < 0);
    const hello = await session(w, a, a.cert);
    const ok = first.status === 200 && second.status === 200 && kept.length === C.FREED_MAX && oldKept && endedDropped
      && fresh.every(x => kept.indexOf(x.key) > -1) && refused(hello, "seat-lapsed");
    return { ok, detail: brief({ first: said(first), second: said(second), kept: kept.length, oldFreedStillNamedKept: oldKept, endedDropped, hello: said(hello) }) };
  }
  await leg("s30k", freedCapByGrantScene, "past FREED_MAX the merged freed list keeps every row the newest grant names: a key freed days ago and still named stays, and its certificate from before the freeing is refused seat-lapsed, while three newer-freed rows the grant no longer names are dropped");
  /* An older grant replayed after a newer one, past the cap, puts the kept rows first: the newer grant's list survives whole and the older
     grant's new keys are the ones left out. Of two grants issued at the same instant, the one taken last ranks as the newer. */
  async function freedOlderGrantScene() {
    const w = await team({});
    w.R.clock.now = T0 + 10 * MIN;
    const t1 = w.R.clock.now, base = Array.from({ length: C.FREED_MAX }, (_, i) => ({ key: hex(32), at: t1 - 10 * MIN - i }));
    const first = await renew(w, grantAt(w.lead.pub, t1 - 5 * MIN, undefined, { fields: { freed: base } }));
    const newerList = Array.from({ length: C.FREED_MAX }, (_, i) => ({ key: hex(32), at: t1 - MIN - i }));
    const newer = await renew(w, grantAt(w.lead.pub, t1, undefined, { fields: { freed: newerList } }));
    w.R.clock.now = t1 + MIN;
    const replayList = Array.from({ length: 3 }, (_, i) => ({ key: hex(32), at: t1 - 6 * MIN - i }));
    const older = await renew(w, grantAt(w.lead.pub, t1 - 6 * MIN, undefined, { fields: { freed: replayList } }));
    const kept = ((storeOf(w).get("freedAll") || {}).freed || []).map(x => x.key);
    const newerKept = newerList.every(x => kept.indexOf(x.key) > -1), replayOut = replayList.every(x => kept.indexOf(x.key) < 0);
    const ok = first.status === 200 && newer.status === 200 && older.status === 200 && kept.length === C.FREED_MAX && newerKept && replayOut;
    return { ok, detail: brief({ first: said(first), newer: said(newer), older: said(older), kept: kept.length, newerKept, replayOut }) };
  }
  await leg("s30l", freedOlderGrantScene, "past FREED_MAX an older grant replayed after a newer one, naming three new keys, leaves the newer grant's list whole and its own new keys out");
  async function ordinaryLicenceScene() {
    const w = await team({}), a = w.desks.a, b = w.desks.b, j = joiner(w, "j");
    const L = w.licence, otherL = hex(16), t1 = T0 + 5 * MIN;
    w.R.clock.now = t1;
    const withLic = lic => grantAt(w.lead.pub, t1, undefined, { fields: { licence: lic } });
    const why = g => C.grantWhy(g, w.lead.pub, t1, K.ROOTS);
    const bad = {
      short: why(withLic("abcd")),
      upper: why(withLic(L.toUpperCase())),
      besideSeats: why(grantAt(w.lead.pub, t1, { licence: L, live: t1 }, { fields: { licence: L } })),
    };
    const bound = await renew(w, grantAt(w.lead.pub, t1, undefined, { fields: { licence: L, freed: [{ key: a.pub, at: t1 }] } }));
    const ownCert = await session(w, b, certFor(b.pub, L, t1, DAY));
    const otherCert = await session(w, b, certFor(b.pub, otherL, t1, DAY));
    const deskOnlyCert = await session(w, b, certFor(b.pub, L, t1, DAY, { deskOnly: true }));
    w.R.clock.now = t1 + MIN;
    const freedOther = await session(w, a, certFor(a.pub, otherL, w.R.clock.now, DAY));
    const freedDeskOnly = await session(w, a, certFor(a.pub, L, w.R.clock.now, DAY, { deskOnly: true }));
    const freedInviteOther = await knockAs(w, a, certFor(a.pub, otherL, w.R.clock.now, DAY));
    const freedInviteDeskOnly = await knockAs(w, a, certFor(a.pub, L, w.R.clock.now, DAY, { deskOnly: true }));
    const freedOwn = await session(w, a, certFor(a.pub, L, w.R.clock.now, DAY));
    const inviteOther = await knockAs(w, j, certFor(j.pub, otherL, w.R.clock.now, DAY));
    const inviteOwn = await knockAs(w, j, certFor(j.pub, L, w.R.clock.now, DAY));
    const ok = Object.values(bad).every(v => v === "shape") && bound.status === 200
      && opened(ownCert) && refused(otherCert, "seat-lapsed") && refused(deskOnlyCert, "seat-lapsed")
      && refused(freedOther, "seat-lapsed") && refused(freedDeskOnly, "seat-lapsed")
      && refused(freedInviteOther, "seat-lapsed") && refused(freedInviteDeskOnly, "not-enrolled")
      && opened(freedOwn) && refused(inviteOther, "not-enrolled") && opened(inviteOwn);
    return { ok, detail: brief({ bad, bound: said(bound), ownCert: said(ownCert), otherCert: said(otherCert), deskOnlyCert: said(deskOnlyCert),
      freedOther: said(freedOther), freedDeskOnly: said(freedDeskOnly), freedInviteOther: said(freedInviteOther),
      freedInviteDeskOnly: said(freedInviteDeskOnly), freedOwn: said(freedOwn), inviteOther: said(inviteOther), inviteOwn: said(inviteOwn) }) };
  }
  await leg("s30j", ordinaryLicenceScene, "an ordinary grant carrying licence binds enrolled desks and freed clearance to that licence and refuses deskOnly, while refusing malformed licence fields; at the door a desk-only certificate and a licence the team does not hold are a stranger's, and an unfreed joiner of the team's licence opens");
  /* ---- A FREED LEAD: a lead key the team's held grant names as freed (seats.freed, or an ordinary licence's top-level freed) changes
     nothing on the team. Its signed calls that change the team (devices, invites, door, lead) are refused seat-lapsed with the store
     unchanged, unless they carry a current certificate for that key issued since the freeing; a lead not named is not asked. ---- */
  const dumpOf = w => JSON.stringify(storeOf(w).dump());
  /* The lead's four calls at the clock's time: a list keeping `o.keep`, a drop of `o.drop`, the door closed, a handover to a fresh key on
     `o.grant(pub, t)`; each carrying `seat` where given. */
  async function leadCalls(w, seat, o) {
    const t = w.R.clock.now, carry = body => Object.assign(body, seat === undefined ? {} : { seat }), base = "/relay/v1/t/" + w.rt;
    const keys = (o.keep || []).map(n => ({ id: w.desks[n].keyId, pub: w.desks[n].pub, desk: w.desks[n].place })), rev = w.rev + 1;
    const devices = await call(w.R, "POST", base + "/devices", { json: carry({ keys, rev, t, sig: signHex(w.lead, C.devicesBytes(w.rt, rev, t, keys)) }) });
    if (devices.status === 200) w.rev = rev;
    const dropDoor = o.drop ? [o.drop] : undefined;
    const invites = await call(w.R, "POST", base + "/invites", { json: carry(Object.assign({ add: [], drop: [], t, sig: signHex(w.lead, C.invitesBytes(w.rt, t, [], [], dropDoor)) }, dropDoor ? { dropDoor } : {})) });
    const door = await call(w.R, "POST", base + "/door", { json: carry({ refs: [], t, sig: signHex(w.lead, C.doorBytes(w.rt, t, [])) }) });
    const next = keyPair(false), to = { keyId: next.keyId, pub: next.pub };
    const lead = await call(w.R, "POST", base + "/lead", { json: carry({ to, t, sig: signHex(w.lead, C.leadBytes(w.rt, to.keyId, to.pub, t)), grant: o.grant(next.pub, t) }) });
    return { devices, invites, door, lead, next };
  }
  const allRefused = (r, reason) => ["devices", "invites", "door", "lead"].every(k => refused(r[k], reason));
  const allTaken = r => ["devices", "invites", "door", "lead"].every(k => r[k].status === 200);
  const callsSaid = r => ({ devices: said(r.devices), invites: said(r.invites), door: said(r.door), lead: said(r.lead) });
  async function freedLeadEntraScene() {
    const w = await team({ seats: true }), inv = await inviteOn(w), same = (pub, t) => grantAt(pub, t, { licence: w.licence, live: t });
    const opened0 = await doorOf(w, [w.licence]);
    /* A twin whose lead is not freed takes the same four calls. */
    const twin = await team({ seats: true }), twinInv = await inviteOn(twin);
    await doorOf(twin, [twin.licence]);
    twin.R.clock.now = T0 + HOUR + MIN;
    const twinCalls = await leadCalls(twin, leadSeatOf(twin), { keep: ["a"], drop: twinInv.inv, grant: (pub, t) => grantAt(pub, t, { licence: twin.licence, live: t }) });
    w.R.clock.now = T0 + HOUR;
    const freedAt = w.R.clock.now;
    const named = await renew(w, grantAt(w.lead.pub, freedAt, { licence: w.licence, live: freedAt, freed: [{ key: w.lead.pub, at: freedAt }] }));
    w.R.clock.now += MIN;
    const before = dumpOf(w);
    const bare = await leadCalls(w, undefined, { keep: ["a"], drop: inv.inv, grant: same });
    w.R.clock.now += MIN;
    const early = await leadCalls(w, certFor(w.lead.pub, w.licence, T0, DAY, { lead: true }), { keep: ["a"], drop: inv.inv, grant: same });
    w.R.clock.now += MIN;
    const otherKey = await leadCalls(w, certFor(keyPair(false).pub, w.licence, w.R.clock.now, DAY, { lead: true }), { keep: ["a"], drop: inv.inv, grant: same });
    const unchanged = dumpOf(w) === before;
    w.R.clock.now += MIN;
    const back = await leadCalls(w, certFor(w.lead.pub, w.licence, w.R.clock.now, DAY, { lead: true }), { keep: ["a"], drop: inv.inv, grant: same });
    const ok = opened0.status === 200 && allTaken(twinCalls) && named.status === 200 && allRefused(bare, "seat-lapsed") && allRefused(early, "seat-lapsed")
      && allRefused(otherKey, "seat-lapsed") && unchanged && allTaken(back);
    return { ok, detail: brief({ twin: callsSaid(twinCalls), named: said(named), bare: callsSaid(bare), certBeforeFreeing: callsSaid(early),
      anotherKeysCert: callsSaid(otherKey), storeUnchanged: unchanged, certSinceFreeing: callsSaid(back) }) };
  }
  async function freedLeadOrdinaryScene() {
    const w = await team({}), L = w.licence, inv = await inviteOn(w), same = (pub, t) => grantAt(pub, t, undefined, { fields: { licence: L } });
    await doorOf(w, [hex(16)]);
    const helloBefore = await session(w, w.lead);
    w.R.clock.now = T0 + HOUR;
    const freedAt = w.R.clock.now;
    const named = await renew(w, grantAt(w.lead.pub, freedAt, undefined, { fields: { licence: L, freed: [{ key: w.lead.pub, at: freedAt }] } }));
    w.R.clock.now += MIN;
    const before = dumpOf(w);
    const helloNone = await session(w, w.lead), helloEarly = await session(w, w.lead, certFor(w.lead.pub, L, T0, DAY, { lead: true }));
    const helloOther = await session(w, w.lead, certFor(w.lead.pub, hex(16), w.R.clock.now, DAY, { lead: true }));
    const bare = await leadCalls(w, undefined, { keep: ["a"], drop: inv.inv, grant: same });
    const unchanged = dumpOf(w) === before;
    w.R.clock.now += MIN;
    const since = certFor(w.lead.pub, L, w.R.clock.now, DAY, { lead: true });
    const helloSince = await session(w, w.lead, since);
    const back = await leadCalls(w, since, { keep: ["a"], drop: inv.inv, grant: same });
    const ok = opened(helloBefore) && named.status === 200 && refused(helloNone, "seat-lapsed") && refused(helloEarly, "seat-lapsed")
      && refused(helloOther, "seat-lapsed") && allRefused(bare, "seat-lapsed") && unchanged && opened(helloSince) && allTaken(back);
    return { ok, detail: brief({ helloBefore: said(helloBefore), named: said(named), helloNone: said(helloNone), helloCertBefore: said(helloEarly),
      helloOtherLicence: said(helloOther), bare: callsSaid(bare), storeUnchanged: unchanged, helloCertSince: said(helloSince), certSince: callsSaid(back) }) };
  }
  /* A HANDOVER ONTO ANOTHER LICENCE: a team holding a licence is handed on no other licence's grant, another seat-counted licence's or a
     trial's (which names none), refused bad-grant even from a lead not freed; a lead the team's freed list names hands it on none, refused
     before its grant is read. */
  /* A handover carrying `seat`: by default the lead's current certificate (leadSeatOf), none where null. */
  const handTo = async (w, grantOf, seatGiven) => {
    const next = keyPair(false), to = { keyId: next.keyId, pub: next.pub }, t = w.R.clock.now, seat = seatGiven === undefined ? leadSeatOf(w) : seatGiven;
    const r = await call(w.R, "POST", "/relay/v1/t/" + w.rt + "/lead", { json: Object.assign({ to, t, sig: signHex(w.lead, C.leadBytes(w.rt, to.keyId, to.pub, t)), grant: grantOf(next.pub, t) },
      seat ? { seat } : {}) });
    return Object.assign(r, { next });
  };
  const licensedOf = async (lic, at) => {
    const w = await team({ licence: lic });
    w.R.clock.now = at || T0 + MIN;
    const bound = await renew(w, grantAt(w.lead.pub, w.R.clock.now, undefined, { fields: { licence: w.licence } }));
    if (bound.status !== 200) throw new Error("the licence was not bound: " + said(bound));
    return w;
  };
  const ordinaryGrant = (pub, t, lic) => grantAt(pub, t, undefined, { fields: { licence: lic } });
  const trialGrant = (pub, t) => grantAt(pub, t, undefined, { fields: { paid: false } });
  const licenceRow = w => (storeOf(w).get("teamLicence") || {}).licence || null;
  async function handoverLicenceScene() {
    const h = await licensedOf(), hBefore = dumpOf(h);
    const handedOther = await handTo(h, (pub, t) => ordinaryGrant(pub, t, hex(16)));
    const hs = await team({ seats: true }), hsBefore = dumpOf(hs);
    const handedSeats = await handTo(hs, (pub, t) => grantAt(pub, t, { licence: hex(16), live: t }));
    const ht = await licensedOf(), htBefore = dumpOf(ht);
    const handedTrial = await handTo(ht, trialGrant);
    const unmoved = dumpOf(h) === hBefore && dumpOf(hs) === hsBefore && dumpOf(ht) === htBefore;
    const u = await team({});
    const handedNever = await handTo(u, (pub, t) => ordinaryGrant(pub, t, hex(16)));
    const f = await licensedOf(), freedAt = f.R.clock.now + MIN;
    f.R.clock.now = freedAt;
    const named = await renew(f, grantAt(f.lead.pub, freedAt, undefined, { fields: { licence: f.licence, freed: [{ key: f.lead.pub, at: freedAt }] } }));
    f.R.clock.now += MIN;
    const fBefore = dumpOf(f);
    const freedHands = await handTo(f, (pub, t) => ordinaryGrant(pub, t, hex(16)), certFor(f.lead.pub, f.licence, T0, DAY, { lead: true }));
    const fUnchanged = dumpOf(f) === fBefore;
    const ok = refused(handedOther, "bad-grant") && refused(handedSeats, "bad-grant") && refused(handedTrial, "bad-grant") && unmoved && handedNever.status === 200
      && named.status === 200 && refused(freedHands, "seat-lapsed") && fUnchanged;
    return { ok, detail: brief({ otherLicence: said(handedOther), otherSeats: said(handedSeats), trial: said(handedTrial), unmoved, neverLicensed: said(handedNever),
      named: said(named), freedHands: said(freedHands), freedUnchanged: fUnchanged }) };
  }
  /* THE GRANT ROUTE OFF A LICENCE: a lead not named freed is never blocked (a renewal, a trial bought, an upgrade, a new licence after an
     ended one); a lead the freed list names moves the team to no other licence and onto no trial's grant, and stays refused. */
  async function grantMoveScene() {
    const r = await licensedOf();
    r.R.clock.now += DAY;
    const renewal = await renew(r, ordinaryGrant(r.lead.pub, r.R.clock.now, r.licence));
    const tr = await team({}), paidL = hex(16);
    tr.R.clock.now = T0 + DAY;
    const bought = await renew(tr, ordinaryGrant(tr.lead.pub, tr.R.clock.now, paidL));
    const up = await team({ seats: true });
    up.R.clock.now = T0 + DAY;
    const upgraded = await renew(up, grantAt(up.lead.pub, up.R.clock.now, { licence: up.licence, live: up.R.clock.now }));
    const e = await licensedOf(), newL = hex(16);
    e.R.clock.now = T0 + MIN + 31 * DAY;
    const endedState = (await session(e, e.lead)).json;
    const paidNew = await renew(e, ordinaryGrant(e.lead.pub, e.R.clock.now, newL));
    const f = await licensedOf(), otherL = hex(16), freedAt = f.R.clock.now + MIN;
    f.R.clock.now = freedAt;
    const named = await renew(f, grantAt(f.lead.pub, freedAt, undefined, { fields: { licence: f.licence, freed: [{ key: f.lead.pub, at: freedAt }] } }));
    f.R.clock.now += MIN;
    const fBefore = dumpOf(f);
    const toOther = await renew(f, ordinaryGrant(f.lead.pub, f.R.clock.now, otherL));
    const toTrial = await renew(f, trialGrant(f.lead.pub, f.R.clock.now));
    const toSame = await renew(f, ordinaryGrant(f.lead.pub, f.R.clock.now, f.licence));
    const fUnchanged = dumpOf(f) === fBefore;
    f.R.clock.now += MIN;
    const otherSince = await leadCalls(f, certFor(f.lead.pub, otherL, f.R.clock.now, DAY, { lead: true }), { keep: ["a"], grant: (pub, t) => ordinaryGrant(pub, t, otherL) });
    f.R.clock.now += MIN;
    const takenBack = await call(f.R, "POST", "/relay/v1/t/" + f.rt + "/grant", { json: { grant: ordinaryGrant(f.lead.pub, f.R.clock.now, f.licence), seat: certFor(f.lead.pub, f.licence, f.R.clock.now, DAY, { lead: true }) } });
    const fs2 = await team({ seats: true }), sAt = T0 + HOUR;
    fs2.R.clock.now = sAt;
    const sNamed = await renew(fs2, grantAt(fs2.lead.pub, sAt, { licence: fs2.licence, live: sAt, freed: [{ key: fs2.lead.pub, at: sAt }] }));
    fs2.R.clock.now += MIN;
    const sBefore = dumpOf(fs2);
    const sOther = await renew(fs2, grantAt(fs2.lead.pub, fs2.R.clock.now, { licence: hex(16), live: fs2.R.clock.now }));
    const sTrial = await renew(fs2, trialGrant(fs2.lead.pub, fs2.R.clock.now));
    const sUnchanged = dumpOf(fs2) === sBefore;
    const ok = renewal.status === 200 && bought.status === 200 && licenceRow(tr) === paidL && upgraded.status === 200 && paidNew.status === 200 && licenceRow(e) === newL
      && named.status === 200 && refused(toOther, "bad-grant") && refused(toTrial, "bad-grant") && refused(toSame, "bad-grant") && fUnchanged && licenceRow(f) === f.licence && allRefused(otherSince, "seat-lapsed")
      && takenBack.status === 200
      && sNamed.status === 200 && refused(sOther, "bad-grant") && refused(sTrial, "bad-grant") && sUnchanged;
    return { ok, detail: brief({ renewal: said(renewal), trialBought: said(bought), upgrade: said(upgraded), endedTold: endedState && endedState.error, endedThenNewLicence: said(paidNew),
      named: said(named), freedToOther: said(toOther), freedToTrial: said(toTrial), freedSameLicence: said(toSame), freedUnchanged: fUnchanged, freedOtherCertSince: callsSaid(otherSince),
      takenBackPosts: said(takenBack),
      seatsNamed: said(sNamed), seatsFreedToOther: said(sOther), seatsFreedToTrial: said(sTrial), seatsUnchanged: sUnchanged }) };
  }
  /* A TEAM THAT HOLDS A RUNNING PAID LICENCE AND A TRIAL'S GRANT, the trial's own licence named in it as the service's grantFor names every
     grant's, from a lead not freed: the grant route refuses it "trial-over-paid", the store unchanged, so a desk of the team's licence
     still opens and one of the trial's is refused seat-lapsed; a handover on it is refused bad-grant, the lead and licence kept; on an
     Entra team the grant route refuses it the same, the seats kept. */
  const realTrialGrant = (pub, t, lic) => grantAt(pub, t, undefined, { fields: { paid: false, licence: lic } });
  async function trialOntoLicensedScene() {
    const w = await licensedOf(), T = hex(16);
    w.R.clock.now += MIN;
    const wBefore = dumpOf(w);
    const viaGrant = await renew(w, realTrialGrant(w.lead.pub, w.R.clock.now, T));
    const keptAfterGrant = dumpOf(w) === wBefore && licenceRow(w) === w.licence, paidAfterGrant = (storeOf(w).get("team") || {}).paid;
    prove(w, "a", DAY);
    const deskOwn = await sessionAs(w, "a"), deskTrial = await session(w, w.desks.b, certFor(w.desks.b.pub, T, w.R.clock.now, DAY));
    const h = await licensedOf(), hBefore = dumpOf(h);
    const viaLead = await handTo(h, (pub, t) => realTrialGrant(pub, t, hex(16)));
    const keptAfterLead = dumpOf(h) === hBefore && licenceRow(h) === h.licence && (storeOf(h).get("team") || {}).lead.pub === h.lead.pub;
    const s = await team({ seats: true });
    s.R.clock.now += MIN;
    const sBefore = dumpOf(s);
    const seatsGrant = await renew(s, realTrialGrant(s.lead.pub, s.R.clock.now, hex(16)));
    const seatsKept = dumpOf(s) === sBefore && ((storeOf(s).get("seats") || {}).licence || null) === s.licence;
    const ok = refused(viaGrant, "trial-over-paid") && keptAfterGrant && paidAfterGrant === true && opened(deskOwn) && refused(deskTrial, "seat-lapsed")
      && refused(viaLead, "bad-grant") && keptAfterLead && refused(seatsGrant, "trial-over-paid") && seatsKept;
    return { ok, detail: brief({ grantRoute: said(viaGrant), storeUnchanged: keptAfterGrant, paid: paidAfterGrant, deskOwnLicence: said(deskOwn), deskTrialLicence: said(deskTrial),
      handover: said(viaLead), unchangedAfterHandover: keptAfterLead, seatsTeamGrantRoute: said(seatsGrant), seatsUnchanged: seatsKept }) };
  }
  /* A TRIAL'S GRANT OVER A RUNNING PAID END, on an ordinary team: one carrying a licence of its own is refused at the grant route and at a
     repeat create, the store unchanged, while an honest renewal of the same licence is taken; on a paid team holding no licence, which a
     handover's own-licence rule does not reach, a handover on a trial's grant is refused the same. A trial over a trial, and a new
     licence or a trial once the paid end has passed, are taken as before. */
  async function trialOverPaidScene() {
    const out = {};
    const w = await licensedOf();
    w.R.clock.now += MIN;
    const before = dumpOf(w);
    out.trialOwnLicence = said(await renew(w, grantAt(w.lead.pub, w.R.clock.now, undefined, { fields: { paid: false, licence: hex(16) } })));
    out.trialCreate = said(await createBy(w, w.lead, trialGrant(w.lead.pub, w.R.clock.now)));
    out.unchanged = dumpOf(w) === before && licenceRow(w) === w.licence;
    const n = await team({}), nBefore = dumpOf(n);
    out.trialHandover = said(await handTo(n, trialGrant));
    out.handoverUnchanged = dumpOf(n) === nBefore;
    w.R.clock.now += DAY;
    out.renewal = said(await renew(w, ordinaryGrant(w.lead.pub, w.R.clock.now, w.licence)));
    out.renewedKept = licenceRow(w) === w.licence && (storeOf(w).get("team") || {}).paid === true;
    const t = await team({ paid: false });
    t.R.clock.now = T0 + DAY;
    out.trialOverTrial = said(await renew(t, trialGrant(t.lead.pub, t.R.clock.now)));
    const e = await licensedOf(), newL = hex(16);
    e.R.clock.now = T0 + MIN + 31 * DAY;
    out.boughtOverEnded = said(await renew(e, ordinaryGrant(e.lead.pub, e.R.clock.now, newL)));
    out.newLicence = licenceRow(e) === newL;
    const te = await licensedOf();
    te.R.clock.now = T0 + MIN + 31 * DAY;
    out.trialOverEnded = said(await renew(te, trialGrant(te.lead.pub, te.R.clock.now)));
    const ok = out.trialOwnLicence === "trial-over-paid" && out.trialCreate === "trial-over-paid" && out.unchanged
      && out.trialHandover === "trial-over-paid" && out.handoverUnchanged && out.renewal === 200 && out.renewedKept
      && out.trialOverTrial === 200 && out.boughtOverEnded === 200 && out.newLicence && out.trialOverEnded === 200;
    return { ok, detail: brief(out) };
  }
  /* A team whose only lead is freed, as the relay keeps it: its desks work on their own seats; no other key takes it, by a newer grant
     of the same licence at the grant route or at a create; the freed key hands it to nobody; once its person holds a lead seat again (a
     certificate for that key issued since the freeing), that key hands it to the licence's new lead on the new lead's grant, and the new
     lead opens. */
  async function onlyLeadFreedScene() {
    const w = await team({ seats: true }), a = w.desks.a;
    w.R.clock.now = T0 + HOUR;
    const freedAt = w.R.clock.now;
    const named = await renew(w, grantAt(w.lead.pub, freedAt, { licence: w.licence, live: freedAt, freed: [{ key: w.lead.pub, at: freedAt }] }));
    w.R.clock.now += MIN;
    prove(w, "a", DAY);
    const desk = await sessionAs(w, "a");
    const heir = keyPair(false), heirTo = { keyId: heir.keyId, pub: heir.pub }, t = w.R.clock.now;
    const heirGrant = grantAt(heir.pub, t, { licence: w.licence, live: t, freed: [{ key: w.lead.pub, at: freedAt }] });
    const viaGrant = await renew(w, heirGrant);
    const viaCreate = await call(w.R, "POST", "/relay/v1/teams", { json: K.createBody(w.rt, heir, t, b => signHex(heir, b), { grant: heirGrant }) });
    const handBody = seat => Object.assign({ to: heirTo, t: w.R.clock.now, sig: signHex(w.lead, C.leadBytes(w.rt, heirTo.keyId, heirTo.pub, w.R.clock.now)), grant: heirGrant },
      seat ? { seat } : {});
    const freedHands = await call(w.R, "POST", "/relay/v1/t/" + w.rt + "/lead", { json: handBody(null) });
    const stillLead = (storeOf(w).get("team") || {}).lead || {};
    w.R.clock.now += MIN;
    const reseated = await call(w.R, "POST", "/relay/v1/t/" + w.rt + "/lead", { json: handBody(certFor(w.lead.pub, w.licence, w.R.clock.now, DAY, { lead: true })) });
    const heirSession = await session(w, heir, certFor(heir.pub, w.licence, w.R.clock.now, DAY, { lead: true }));
    const deskAfter = await sessionAs(w, "a");
    const ok = named.status === 200 && opened(desk) && refused(viaGrant, "bad-grant") && refused(viaCreate, "not-enrolled") && refused(freedHands, "seat-lapsed")
      && stillLead.pub === w.lead.pub && reseated.status === 200 && opened(heirSession) && opened(deskAfter);
    return { ok, detail: brief({ named: said(named), desk: said(desk), heirAtGrantRoute: said(viaGrant), heirAtCreate: said(viaCreate), freedKeyHands: said(freedHands),
      leadKept: stillLead.pub === w.lead.pub, reseatedHands: said(reseated), heirSession: said(heirSession), deskAfter: said(deskAfter) }) };
  }
  /* ---- THE LEAD'S CERTIFICATE: on a team that holds a licence the lead's calls that change it and its hello carry a current certificate
     for its key of that licence; a team holding none asks nothing, as before. ---- */
  async function leadCertScene() {
    const out = {}, okOf = [];
    for (const kind of ["ordinary", "entra"]) {
      const w = kind === "entra" ? await team({ seats: true }) : await licensedOf();
      const inv = await inviteOn(w), lic = w.licence, grant = (pub, t) => grantAt(pub, t, kind === "entra" ? { licence: lic, live: t } : undefined, kind === "entra" ? undefined : { fields: { licence: lic } });
      w.R.clock.now += MIN;
      const before = dumpOf(w);
      const bare = await leadCalls(w, undefined, { keep: ["a"], drop: inv.inv, grant });
      const ended = await leadCalls(w, certFor(w.lead.pub, lic, w.R.clock.now - 2 * DAY, DAY, { lead: true }), { keep: ["a"], drop: inv.inv, grant });
      const other = await leadCalls(w, certFor(w.lead.pub, hex(16), w.R.clock.now, DAY, { lead: true }), { keep: ["a"], drop: inv.inv, grant });
      const unchanged = dumpOf(w) === before;
      const helloNone = await session(w, w.lead), helloOwn = await session(w, w.lead, certFor(w.lead.pub, lic, w.R.clock.now, DAY, { lead: true }));
      w.R.clock.now += MIN;
      const own = await leadCalls(w, certFor(w.lead.pub, lic, w.R.clock.now, DAY, { lead: true }), { keep: ["a"], drop: inv.inv, grant });
      out[kind] = { bare: callsSaid(bare), ended: callsSaid(ended), otherLicence: callsSaid(other), unchanged, helloNone: said(helloNone), helloOwn: said(helloOwn), own: callsSaid(own) };
      okOf.push(allRefused(bare, "seat-lapsed") && allRefused(ended, "seat-lapsed") && allRefused(other, "seat-lapsed") && unchanged
        && refused(helloNone, "seat-lapsed") && opened(helloOwn) && allTaken(own));
    }
    const u = await team({}), uInv = await inviteOn(u);
    u.R.clock.now += MIN;
    const uHello = await session(u, u.lead);
    const unlicensed = await leadCalls(u, undefined, { keep: ["a"], drop: uInv.inv, grant: (pub, t) => grantAt(pub, t) });
    out.neverLicensed = { calls: callsSaid(unlicensed), hello: said(uHello) };
    const ok = okOf.every(Boolean) && allTaken(unlicensed) && opened(uHello);
    return { ok, detail: brief(out) };
  }
  /* A paying lead whose Studio was offline past its certificate's life: its calls on the run-out certificate are refused, the relay keeps
     nothing of the refusal, and the certificate its next sign-in or renewal gives opens everything again with no other act. */
  async function leadOfflineScene() {
    const out = {}, okOf = [];
    for (const [kind, span] of [["ordinary", 30 * DAY], ["entra", 7 * DAY]]) {
      const w = kind === "entra" ? await team({ seats: true, until: T0 + 45 * DAY }) : await team({ until: T0 + 45 * DAY });
      if (kind === "ordinary") await renew(w, grantAt(w.lead.pub, T0, undefined, { fields: { licence: w.licence, until: T0 + 45 * DAY } }));
      const lic = w.licence, last = certFor(w.lead.pub, lic, T0, span, { lead: true }), inv = await inviteOn(w);
      const grant = (pub, t) => grantAt(pub, t, kind === "entra" ? { licence: lic, live: t } : undefined, kind === "entra" ? undefined : { fields: { licence: lic } });
      w.R.clock.now = T0 + span + HOUR;
      const before = dumpOf(w);
      const away = await leadCalls(w, last, { keep: ["a"], drop: inv.inv, grant });
      const unchanged = dumpOf(w) === before;
      /* An Entra lead's hello keeps seatGate's rule: a run-out certificate opens while no evidence has passed its end. */
      const helloAway = await session(w, w.lead, last);
      const working = (storeOf(w).get("team") || {}).until > w.R.clock.now;
      w.R.clock.now += MIN;
      const renewed = await renew(w, grant(w.lead.pub, w.R.clock.now));
      const fresh = certFor(w.lead.pub, lic, w.R.clock.now, span, { lead: true });
      const helloBack = await session(w, w.lead, fresh);
      const back = await leadCalls(w, fresh, { keep: ["a"], drop: inv.inv, grant });
      out[kind] = { teamWorking: working, away: callsSaid(away), helloAway: said(helloAway), unchanged, renewed: said(renewed), helloBack: said(helloBack), back: callsSaid(back) };
      okOf.push(working && allRefused(away, "seat-lapsed") && (kind === "entra" ? opened(helloAway) : refused(helloAway, "seat-lapsed")) && unchanged && renewed.status === 200 && opened(helloBack) && allTaken(back));
    }
    return { ok: okOf.every(Boolean), detail: brief(out) };
  }
  /* A licence lapsed for payment: past the team's grant the lead's last certificate has run out with it, and the lapse allowances still
     go on it (a desk taken off, an invitation dropped, the door closed); while the team works anything but a handover goes on it too, and
     read-only anything else is told team-lapsed. Paying gives a new grant and certificate, and everything goes again. */
  async function leadLapsedScene() {
    const out = {}, okOf = [];
    for (const kind of ["ordinary", "entra"]) {
      const end = T0 + 30 * DAY;
      const w = kind === "entra" ? await team({ seats: true, until: end }) : await team({ until: end });
      if (kind === "ordinary") await renew(w, grantAt(w.lead.pub, T0 + MIN, undefined, { fields: { licence: w.licence, until: end } }));
      const lic = w.licence, last = certFor(w.lead.pub, lic, T0 + MIN, end - T0 - MIN, { lead: true }), inv = await inviteOn(w), inv2 = await inviteOn(w);
      const grant = (pub, t) => grantAt(pub, t, kind === "entra" ? { licence: lic, live: t } : undefined, kind === "entra" ? undefined : { fields: { licence: lic } });
      const results = {};
      for (const [phase, at] of [["workAfter", end + DAY], ["readOnly", end + 31 * DAY]]) {
        w.R.clock.now = at;
        const t = at, keys = ["a", "b", "c"].slice(0, phase === "workAfter" ? 2 : 1).map(n => ({ id: w.desks[n].keyId, pub: w.desks[n].pub, desk: w.desks[n].place })), rev = w.rev + 1;
        const removes = await call(w.R, "POST", "/relay/v1/t/" + w.rt + "/devices", { json: { keys, rev, t, seat: last, sig: signHex(w.lead, C.devicesBytes(w.rt, rev, t, keys)) } });
        if (removes.status === 200) w.rev = rev;
        const dropId = phase === "workAfter" ? inv.inv : inv2.inv;
        const drops = await call(w.R, "POST", "/relay/v1/t/" + w.rt + "/invites", { json: { add: [], drop: [], dropDoor: [dropId], t, seat: last, sig: signHex(w.lead, C.invitesBytes(w.rt, t, [], [], [dropId])) } });
        const closes = await call(w.R, "POST", "/relay/v1/t/" + w.rt + "/door", { json: { refs: [], t, seat: last, sig: signHex(w.lead, C.doorBytes(w.rt, t, [])) } });
        const adds = await call(w.R, "POST", "/relay/v1/t/" + w.rt + "/door", { json: { refs: [lic], t: t + 1, seat: last, sig: signHex(w.lead, C.doorBytes(w.rt, t + 1, [lic])) } });
        const hands = await handTo(w, grant, last);
        results[phase] = { state: told(w), removes: said(removes), drops: said(drops), closes: said(closes), adds: said(adds), hands: said(hands) };
        okOf.push(removes.status === 200 && drops.status === 200 && closes.status === 200 && (phase === "readOnly" ? refused(adds, "team-lapsed") : adds.status === 200)
          && (refused(hands, "seat-lapsed") || refused(hands, "team-lapsed")));
      }
      w.R.clock.now += MIN;
      const paid = await renew(w, grantAt(w.lead.pub, w.R.clock.now, kind === "entra" ? { licence: lic, live: w.R.clock.now } : undefined, kind === "entra" ? undefined : { fields: { licence: lic } }));
      const opens = await doorOf(w, [lic]);
      out[kind] = Object.assign(results, { paid: said(paid), opensDoorAfterPaying: said(opens) });
      okOf.push(paid.status === 200 && opens.status === 200);
    }
    return { ok: okOf.every(Boolean), detail: brief(out) };
  }
  /* A handover by a person who has just changed keys: the old key holds no current certificate, the new key does, and the handover
     carrying the new key's certificate of the team's licence is taken; one of another licence, or for a third key, is refused. */
  async function newKeyCertScene() {
    const out = {}, okOf = [];
    for (const kind of ["ordinary", "entra"]) {
      const w = kind === "entra" ? await team({ seats: true }) : await licensedOf(), lic = w.licence;
      w.R.clock.now += 2 * DAY;
      const grant = (pub, t) => grantAt(pub, t, kind === "entra" ? { licence: lic, live: t } : undefined, kind === "entra" ? undefined : { fields: { licence: lic } });
      const t = w.R.clock.now, next = keyPair(false), to = { keyId: next.keyId, pub: next.pub };
      const body = seat => ({ json: { to, t, seat, sig: signHex(w.lead, C.leadBytes(w.rt, to.keyId, to.pub, t)), grant: grant(next.pub, t) } });
      const other = await call(w.R, "POST", "/relay/v1/t/" + w.rt + "/lead", body(certFor(next.pub, hex(16), t, DAY, { lead: true })));
      const third = await call(w.R, "POST", "/relay/v1/t/" + w.rt + "/lead", body(certFor(keyPair(false).pub, lic, t, DAY, { lead: true })));
      const newKey = await call(w.R, "POST", "/relay/v1/t/" + w.rt + "/lead", body(certFor(next.pub, lic, t, DAY, { lead: true })));
      out[kind] = { newKeyOtherLicence: said(other), thirdKey: said(third), newKey: said(newKey) };
      okOf.push(refused(other, "seat-lapsed") && refused(third, "seat-lapsed") && newKey.status === 200);
    }
    return { ok: okOf.every(Boolean), detail: brief(out) };
  }
  const told = w => { try { return C.lapseOf(storeOf(w).get("team"), w.R.clock.now).state; } catch { return "?"; } };
  /* THE HEIR IS ANOTHER KEY: a lead the freed list names cannot hand its team to its own key through the heir's path, on its own
     certificate issued before the freeing and still current; one taken back by a certificate issued since is refused at the same key. */
  async function heirOwnKeyScene() {
    const out = {}, okOf = [];
    for (const kind of ["ordinary", "entra"]) {
      const w = kind === "entra" ? await team({ seats: true }) : await licensedOf(), lic = w.licence;
      const grant = (pub, t, extra) => grantAt(pub, t, kind === "entra" ? Object.assign({ licence: lic, live: t }, extra || {}) : undefined, kind === "entra" ? undefined : { fields: Object.assign({ licence: lic }, extra || {}) });
      const own = certFor(w.lead.pub, lic, w.R.clock.now, DAY, { lead: true }), freedAt = w.R.clock.now + MIN;
      w.R.clock.now = freedAt;
      const named = await renew(w, grant(w.lead.pub, freedAt, { freed: [{ key: w.lead.pub, at: freedAt }] }));
      w.R.clock.now += MIN;
      const toSelf = seat => call(w.R, "POST", "/relay/v1/t/" + w.rt + "/lead", { json: { to: { keyId: w.lead.keyId, pub: w.lead.pub }, t: w.R.clock.now, seat,
        sig: signHex(w.lead, C.leadBytes(w.rt, w.lead.keyId, w.lead.pub, w.R.clock.now)), grant: grant(w.lead.pub, w.R.clock.now) } });
      const before = dumpOf(w);
      const viaHeir = await toSelf(own);
      const unchanged = dumpOf(w) === before;
      w.R.clock.now += MIN;
      const takenBack = await toSelf(certFor(w.lead.pub, lic, w.R.clock.now, DAY, { lead: true }));
      out[kind] = { named: said(named), ownKeyAsHeir: said(viaHeir), unchanged, takenBackToSelf: said(takenBack) };
      okOf.push(named.status === 200 && refused(viaHeir, "seat-lapsed") && unchanged && refused(takenBack, "bad-signature"));
    }
    return { ok: okOf.every(Boolean), detail: brief(out) };
  }
  const createBy = (w, key, grant, seat) => call(w.R, "POST", "/relay/v1/teams", { json: Object.assign(K.createBody(w.rt, key, w.R.clock.now, b => signHex(key, b), { grant }), seat ? { seat } : {}) });
  /* A REPEAT CREATE BY A FREED LEAD: a create naming another licence, another licence's seats or a trial's later end moves the team no
     more than the grant route does; a lead not freed, and one a certificate of its own issued since takes back, are taken. */
  async function createFreedScene() {
    const out = {};
    const o = await licensedOf();
    o.R.clock.now += MIN;
    out.notFreed = said(await createBy(o, o.lead, ordinaryGrant(o.lead.pub, o.R.clock.now, o.licence)));
    const f = await licensedOf(), freedAt = f.R.clock.now + MIN;
    f.R.clock.now = freedAt;
    out.named = said(await renew(f, grantAt(f.lead.pub, freedAt, undefined, { fields: { licence: f.licence, freed: [{ key: f.lead.pub, at: freedAt }] } })));
    f.R.clock.now += MIN;
    const fBefore = dumpOf(f);
    out.otherLicence = said(await createBy(f, f.lead, ordinaryGrant(f.lead.pub, f.R.clock.now, hex(16))));
    out.trialLater = said(await createBy(f, f.lead, grantAt(f.lead.pub, f.R.clock.now, undefined, { fields: { paid: false, until: f.R.clock.now + 40 * DAY } })));
    out.otherSeats = said(await createBy(f, f.lead, grantAt(f.lead.pub, f.R.clock.now, { licence: hex(16), live: f.R.clock.now })));
    out.unchanged = dumpOf(f) === fBefore && licenceRow(f) === f.licence;
    f.R.clock.now += MIN;
    out.takenBack = said(await createBy(f, f.lead, ordinaryGrant(f.lead.pub, f.R.clock.now, f.licence), certFor(f.lead.pub, f.licence, f.R.clock.now, DAY, { lead: true })));
    const s = await team({ seats: true }), sAt = T0 + HOUR;
    s.R.clock.now = sAt;
    out.seatsNamed = said(await renew(s, grantAt(s.lead.pub, sAt, { licence: s.licence, live: sAt, freed: [{ key: s.lead.pub, at: sAt }] })));
    s.R.clock.now += MIN;
    const sBefore = dumpOf(s);
    out.seatsOther = said(await createBy(s, s.lead, grantAt(s.lead.pub, s.R.clock.now, { licence: hex(16), live: s.R.clock.now })));
    out.seatsTrial = said(await createBy(s, s.lead, grantAt(s.lead.pub, s.R.clock.now, undefined, { fields: { paid: false, until: s.R.clock.now + 40 * DAY } })));
    out.seatsUnchanged = dumpOf(s) === sBefore;
    const ok = out.notFreed === 200 && out.named === 200 && out.otherLicence === "bad-grant" && out.trialLater === "bad-grant" && out.otherSeats === "bad-grant" && out.unchanged
      && out.takenBack === 200 && out.seatsNamed === 200 && out.seatsOther === "bad-grant" && out.seatsTrial === "bad-grant" && out.seatsUnchanged;
    return { ok, detail: brief(out) };
  }
  /* THE HEIR: a lead the freed list names has one act left, a handover to another key holding a current certificate of the team's
     licence that no freed name holds back. The heir's certificate carried on its devices, invites, door, a grant or a create changes
     nothing; a freed heir, a run-out one or another licence's is refused; once handed over, the freed key leads nothing. */
  async function heirScene() {
    const out = {}, okOf = [];
    for (const kind of ["ordinary", "entra"]) {
      const w = kind === "entra" ? await team({ seats: true }) : await licensedOf(), lic = w.licence, inv = await inviteOn(w);
      const grant = (pub, t, extra) => grantAt(pub, t, kind === "entra" ? Object.assign({ licence: lic, live: t }, extra || {}) : undefined, kind === "entra" ? undefined : { fields: Object.assign({ licence: lic }, extra || {}) });
      const freedAt = w.R.clock.now + MIN, other = keyPair(false), heir = keyPair(false);
      w.R.clock.now = freedAt;
      /* The lead is freed ten minutes before the other key, so a certificate of the other key issued between the two freeings is one
         that a freed name holds back though it was issued since the lead's freeing. */
      const named = await renew(w, grant(w.lead.pub, freedAt, { freed: [{ key: other.pub, at: freedAt }, { key: w.lead.pub, at: freedAt - 10 * MIN }] }));
      w.R.clock.now += MIN;
      const heirCert = certFor(heir.pub, lic, w.R.clock.now, DAY, { lead: true }), before = dumpOf(w);
      const calls = await leadCalls(w, heirCert, { keep: ["a"], drop: inv.inv, grant });
      const viaGrant = await call(w.R, "POST", "/relay/v1/t/" + w.rt + "/grant", { json: { grant: grant(w.lead.pub, w.R.clock.now), seat: heirCert } });
      const viaCreate = await createBy(w, w.lead, grant(w.lead.pub, w.R.clock.now), heirCert);
      const handOn = (to, seat) => call(w.R, "POST", "/relay/v1/t/" + w.rt + "/lead", { json: { to: { keyId: to.keyId, pub: to.pub }, t: w.R.clock.now, seat,
        sig: signHex(w.lead, C.leadBytes(w.rt, to.keyId, to.pub, w.R.clock.now)), grant: grant(to.pub, w.R.clock.now) } });
      const toFreed = await handOn(other, certFor(other.pub, lic, freedAt - 5 * MIN, DAY, { lead: true }));
      const ranOut = await handOn(heir, certFor(heir.pub, lic, w.R.clock.now - 2 * DAY, DAY, { lead: true }));
      const otherLic = await handOn(heir, certFor(heir.pub, hex(16), w.R.clock.now, DAY, { lead: true }));
      const unchanged = dumpOf(w) === before;
      w.R.clock.now += MIN;
      /* A live heir's certificate issued before the lead's freeing is taken: the heir's own seat is what counts. */
      const handed = await handOn(heir, certFor(heir.pub, lic, freedAt - 20 * MIN, DAY, { lead: true }));
      const leadNow = ((storeOf(w).get("team") || {}).lead || {}).pub;
      w.R.clock.now += MIN;
      const afterBefore = dumpOf(w);
      const after = await leadCalls(w, certFor(w.lead.pub, lic, w.R.clock.now, DAY, { lead: true }), { keep: ["a"], drop: inv.inv, grant });
      const afterUnchanged = dumpOf(w) === afterBefore;
      const heirOpens = await session(w, heir, certFor(heir.pub, lic, w.R.clock.now, DAY, { lead: true }));
      out[kind] = { named: said(named), heirCertCalls: callsSaid(calls), grantRoute: said(viaGrant), create: said(viaCreate), toFreedHeir: said(toFreed), heirRunOut: said(ranOut),
        heirOtherLicence: said(otherLic), unchanged, handed: said(handed), leadIsHeir: leadNow === heir.pub, freedKeyAfter: callsSaid(after), afterUnchanged, heirOpens: said(heirOpens) };
      okOf.push(named.status === 200 && allRefused(calls, "seat-lapsed") && refused(viaGrant, "bad-grant") && refused(viaCreate, "bad-grant") && refused(toFreed, "seat-lapsed")
        && refused(ranOut, "seat-lapsed") && refused(otherLic, "seat-lapsed") && unchanged && handed.status === 200 && leadNow === heir.pub
        && ["devices", "invites", "door", "lead"].every(k => after[k].status !== 200) && afterUnchanged && opened(heirOpens));
    }
    return { ok: okOf.every(Boolean), detail: brief(out) };
  }
  /* THE RUN-OUT HANDOVER: a lead not named freed whose own certificate has run out, the team working before its paid end, hands the team
     to a seated colleague on the colleague's current certificate, and nothing else goes on its own. */
  async function runOutHandoverScene() {
    const out = {}, okOf = [];
    for (const kind of ["ordinary", "entra"]) {
      const end = T0 + 45 * DAY, w = kind === "entra" ? await team({ seats: true, until: end }) : await team({ until: end });
      if (kind === "ordinary") await renew(w, grantAt(w.lead.pub, T0, undefined, { fields: { licence: w.licence, until: end } }));
      const lic = w.licence, last = certFor(w.lead.pub, lic, T0, 7 * DAY, { lead: true }), inv = await inviteOn(w);
      const grant = (pub, t) => grantAt(pub, t, kind === "entra" ? { licence: lic, live: t } : undefined, kind === "entra" ? undefined : { fields: { licence: lic } });
      w.R.clock.now = T0 + 8 * DAY;
      const before = dumpOf(w);
      const away = await leadCalls(w, last, { keep: ["a"], drop: inv.inv, grant });
      const unchanged = dumpOf(w) === before;
      w.R.clock.now += MIN;
      const handOn = (key, seat) => { const to = { keyId: key.keyId, pub: key.pub }, t = w.R.clock.now;
        return call(w.R, "POST", "/relay/v1/t/" + w.rt + "/lead", { json: { to, t, seat, sig: signHex(w.lead, C.leadBytes(w.rt, to.keyId, to.pub, t)), grant: grant(key.pub, t) } }); };
      /* A colleague the freed list names, on a certificate issued before its freeing, is no heir. */
      const freedKey = keyPair(false), fAt = w.R.clock.now;
      const naming = await renew(w, kind === "entra" ? grantAt(w.lead.pub, fAt, { licence: lic, live: fAt, freed: [{ key: freedKey.pub, at: fAt }] }, { fields: { until: end } })
        : grantAt(w.lead.pub, fAt, undefined, { fields: { licence: lic, until: end, freed: [{ key: freedKey.pub, at: fAt }] } }));
      w.R.clock.now += MIN;
      const toFreed = await handOn(freedKey, certFor(freedKey.pub, lic, fAt - HOUR, DAY, { lead: true }));
      w.R.clock.now += MIN;
      const heir = keyPair(false);
      const handed = await handOn(heir, certFor(heir.pub, lic, w.R.clock.now, DAY, { lead: true }));
      out[kind] = { ownRunOut: callsSaid(away), unchanged, naming: said(naming), toFreedColleague: said(toFreed), handedToHeir: said(handed) };
      okOf.push(allRefused(away, "seat-lapsed") && unchanged && naming.status === 200 && refused(toFreed, "seat-lapsed") && handed.status === 200
        && ((storeOf(w).get("team") || {}).lead || {}).pub === heir.pub);
    }
    return { ok: okOf.every(Boolean), detail: brief(out) };
  }
  /* THE WORKING TIME PAST THE PAID END: a paid team works 30 days past it, its lead's last certificate ending there; on that certificate the
     lead's hello, devices, invitations and door go on as before the certificate rule, a handover does not, and read-only the lapse refuses.
     A certificate that ended before the paid end (a Studio offline), and a lead the freed list names, are refused. */
  async function pastPaidScene() {
    const out = {}, okOf = [];
    for (const kind of ["ordinary", "entra"]) {
      const end = T0 + 30 * DAY, w = kind === "entra" ? await team({ seats: true, until: end }) : await team({ until: end });
      if (kind === "ordinary") await renew(w, grantAt(w.lead.pub, T0 + MIN, undefined, { fields: { licence: w.licence, until: end } }));
      const lic = w.licence, last = certFor(w.lead.pub, lic, end - 10 * DAY, 10 * DAY, { lead: true }), early = certFor(w.lead.pub, lic, end - 20 * DAY, 9 * DAY, { lead: true });
      w.R.clock.now = end + DAY;
      const addOn = seat => call(w.R, "POST", "/relay/v1/t/" + w.rt + "/door", { json: { refs: [lic], t: w.R.clock.now, seat, sig: signHex(w.lead, C.doorBytes(w.rt, w.R.clock.now, [lic])) } });
      const earlyAdd = await addOn(early);
      const hello = kind === "ordinary" ? await session(w, w.lead, last) : null, helloEarly = kind === "ordinary" ? await session(w, w.lead, early) : null;
      const adds = await addOn(last);
      w.R.clock.now += MIN;
      const keys = ["a", "b", "c"].map(n => ({ id: w.desks[n].keyId, pub: w.desks[n].pub, desk: w.desks[n].place })), rev = w.rev + 1, t2 = w.R.clock.now;
      const lists = await call(w.R, "POST", "/relay/v1/t/" + w.rt + "/devices", { json: { keys, rev, t: t2, seat: last, sig: signHex(w.lead, C.devicesBytes(w.rt, rev, t2, keys)) } });
      if (lists.status === 200) w.rev = rev;
      const opens = await call(w.R, "POST", "/relay/v1/t/" + w.rt + "/door", { json: { refs: [lic], t: t2, seat: last, sig: signHex(w.lead, C.doorBytes(w.rt, t2, [lic])) } });
      const grant = (pub, at) => grantAt(pub, at, kind === "entra" ? { licence: lic, live: at } : undefined, kind === "entra" ? undefined : { fields: { licence: lic } });
      const hands = await handTo(w, grant, last);
      w.R.clock.now = end + 31 * DAY;
      const readOnly = await addOn(last);
      out[kind] = { earlyCert: said(earlyAdd), hello: hello && said(hello), helloEarly: helloEarly && said(helloEarly), adds: said(adds), lists: said(lists), opens: said(opens), hands: said(hands), readOnly: said(readOnly) };
      okOf.push(refused(earlyAdd, "seat-lapsed") && (kind === "entra" || (opened(hello) && refused(helloEarly, "seat-lapsed"))) && adds.status === 200 && lists.status === 200
        && opens.status === 200 && refused(hands, "seat-lapsed") && refused(readOnly, "team-lapsed"));
    }
    /* A lead the freed list names, its certificate issued before the freeing and running to the paid end: refused in that working time. */
    const end = T0 + 30 * DAY, f = await team({ until: end });
    await renew(f, grantAt(f.lead.pub, T0 + MIN, undefined, { fields: { licence: f.licence, until: end } }));
    f.R.clock.now = T0 + HOUR;
    await renew(f, grantAt(f.lead.pub, T0 + HOUR, undefined, { fields: { licence: f.licence, until: end, freed: [{ key: f.lead.pub, at: T0 + HOUR }] } }));
    f.R.clock.now = end + DAY;
    const fLast = certFor(f.lead.pub, f.licence, T0 + MIN, end - T0 - MIN, { lead: true });
    const freedAdd = await call(f.R, "POST", "/relay/v1/t/" + f.rt + "/door", { json: { refs: [f.licence], t: f.R.clock.now, seat: fLast, sig: signHex(f.lead, C.doorBytes(f.rt, f.R.clock.now, [f.licence])) } });
    const freedHello = await session(f, f.lead, fLast);
    out.freed = { add: said(freedAdd), hello: said(freedHello) };
    okOf.push(refused(freedAdd, "seat-lapsed") && refused(freedHello, "seat-lapsed"));
    return { ok: okOf.every(Boolean), detail: brief(out) };
  }
  await leg("s34a", freedLeadEntraScene, "an Entra team's lead key its grant names as freed: devices, invites, door and lead are each refused seat-lapsed with the store unchanged, bare, on a certificate issued before the freeing, or on another key's issued since; on one for its key issued since all four are taken, as a lead not freed takes them");
  await leg("s34b", freedLeadOrdinaryScene, "an ordinary team's lead key its grant's top-level freed list names: its hello is refused seat-lapsed with none, an earlier certificate or another licence's, and its four calls are refused with the store unchanged; on a certificate of the team's licence issued since its hello opens and the four calls are taken");
  await leg("s34c", handoverLicenceScene, "a handover of a team holding a licence on another licence's grant, another seat-counted licence's or a trial's is refused bad-grant, the store unchanged, even from a lead not freed; a team never licensed is handed on any; a lead its team's freed list names is refused seat-lapsed on another licence's, the store unchanged");
  await leg("s34d", onlyLeadFreedScene, "a team whose only lead is freed: its desk opens; a newer grant of the same licence for another key is refused bad-grant at the grant route and not-enrolled at a create; the freed key's handover is refused seat-lapsed and the lead kept; once that key carries a certificate issued since the freeing, its handover to the new lead on the new lead's grant is taken and the new lead opens; the freed key's one act left is a handover to another key holding a current certificate of the team's licence that no freed name holds back (s34f), never devices, invites, door, a grant or a create");
  await leg("s34e", grantMoveScene, "at the grant route a lead not freed is never blocked: a renewal, a trial bought, an upgrade and a new licence after an ended one are taken; a lead its team's freed list names posting its own licence's grant, another licence's grant or a trial's is refused bad-grant, the store and licence unchanged, and a certificate of that other licence issued since clears none of its four calls; on an Entra team another licence's seats grant and a trial's are refused the same; one a certificate of its own issued since takes back posts its grant");
  await leg("s32a", trialOntoLicensedScene, "a team holding a running paid licence, from a lead not freed, refuses a trial's grant naming the trial's licence trial-over-paid at the grant route, the store unchanged: a desk of the team's licence opens and one of the trial's is refused seat-lapsed; a handover on such a grant is refused bad-grant, the lead and licence kept; on an Entra team the grant route refuses it trial-over-paid, the seats kept");
  /* A company licence released toward its lead's trial: the service's signed release carries the trial's paid false and still lifts the
     gate, the team ordinary again, its desk and lead opening; the hold on a trial's grant never holds a release. */
  async function releaseTrialScene() {
    const w = await team({ seats: true });
    const t1 = w.R.clock.now + HOUR;
    w.R.clock.now = t1;
    const release = await renew(w, grantAt(w.lead.pub, t1, { licence: w.licence, release: true }, { fields: { paid: false, until: t1 + 30 * DAY } }));
    const free = await session(w, w.desks.a, certFor(w.desks.a.pub, hex(16), t1, 7 * DAY));
    const freeLead = await session(w, w.lead);
    const ok = release.status === 200 && opened(free) && opened(freeLead) && !storeOf(w).get("seats");
    return { ok, detail: brief({ release: said(release), desk: said(free), lead: said(freeLead) }) };
  }
  await leg("s32u", releaseTrialScene, "a company licence's signed release whose grant is a trial's (paid false) is taken while the paid end runs, the gate lifted, its desk and lead opening");
  await leg("s32t", trialOverPaidScene, "on an ordinary team holding a running paid licence a trial's grant carrying its own licence is refused trial-over-paid at the grant route and a repeat create, and on a paid team holding no licence at a handover, the store unchanged, and an honest renewal of the same licence is taken; a trial over a trial, and a new licence or a trial once the paid end has passed, are taken");
  await leg("s33a", leadCertScene, "on a team holding a licence, ordinary and Entra, the lead's devices, invites, door and lead are each refused seat-lapsed with no certificate, a run-out one or another licence's, the store unchanged, its hello refused with none, and all taken on a current one of the team's licence; a team never licensed asks nothing, as before");
  await leg("s33b", leadOfflineScene, "a paying lead whose Studio was offline past its certificate's life (30 days ordinary, 7 Entra), the team still working: its four calls on the run-out certificate are refused seat-lapsed with the store unchanged, and so is its hello on the ordinary licence (on Entra the hello keeps seatGate's outage rule and opens), and the renewal and certificate its Studio takes on return open all of them with no other act");
  await leg("s33c", leadLapsedScene, "a licence lapsed for payment, ordinary and Entra: past the grant, at a day and in read-only, the lead's run-out certificate takes a desk off, drops an invitation and closes the door; an added invitation is taken while the team still works (the certificate ran to the paid end) and refused team-lapsed read-only, and a handover on it is refused; once paid, a fresh certificate adds and opens the door again");
  await leg("s33d", newKeyCertScene, "a handover on a team holding a licence, ordinary and Entra, carrying the new key's current certificate of the team's licence is taken with no certificate for the old key; the new key's of another licence, or a third key's, is refused seat-lapsed");
  await leg("s34h", createFreedScene, "a repeat create by a lead the freed list names, on another licence's grant, a trial's later end or another licence's seats, ordinary and Entra, is refused bad-grant with the store and licence unchanged; a lead not freed, and one taken back by a certificate of its own issued since, are taken");
  await leg("s34f", heirScene, "a lead the freed list names, ordinary and Entra: the heir's current certificate carried on its devices, invites, door, a grant or a create changes nothing; a handover to an heir the freed list holds back (its certificate issued since the lead's freeing but before its own), on a run-out certificate or another licence's is refused; to a live heir of the team's licence, its certificate issued even before the lead's freeing, it is taken, the heir opens, and the freed key leads nothing after");
  await leg("s34g", runOutHandoverScene, "a lead not freed whose own certificate has run out, ordinary and Entra, the team working: its devices, invites, door and a handover of its own are refused, and so is a handover to a colleague the freed list names; its handover to a seated colleague on the colleague's current certificate is taken");
  await leg("s33e", pastPaidScene, "a paid team working past its paid end, ordinary and Entra: on the lead's certificate that ran to that end its hello, invitations, list and door are taken and a handover is refused; one that ended earlier is refused, read-only the lapse refuses, and a lead the freed list names is refused");
  await leg("s34i", heirOwnKeyScene, "a lead the freed list names, ordinary and Entra, handing its team to its own key on its own certificate issued before the freeing is refused seat-lapsed with the store unchanged: the heir is another key; once taken back, a handover to the same key is refused bad-signature");
  /* THE LEAD SEAT'S MARK AT A HANDOVER: a lead the freed list names, ordinary and Entra, hands its team to a fresh key holding a desk seat's
     certificate of the team's licence (unmarked, as every certificate was before the mark) and a trial's grant naming another licence:
     refused, the team, its lead and its licence unchanged; on the team's own grant it is refused the same, and so is a mark added outside
     the signature. A lead seat's certificate with the trial's grant is refused bad-grant on the grant alone, the licence kept. A lead seat's
     certificate of the team's licence with the team's own grant is taken, and the team stays on its licence. */
  const teamLicenceOf = w => { const st = storeOf(w), s = st.get("seats"), tl = st.get("teamLicence"); return s && s.licence ? s.licence : tl && tl.licence ? tl.licence : null; };
  const freedOf = async kind => {
    const w = kind === "entra" ? await team({ seats: true }) : await licensedOf(), lic = w.licence;
    const grant = (pub, t, extra) => grantAt(pub, t, kind === "entra" ? Object.assign({ licence: lic, live: t }, extra || {}) : undefined, kind === "entra" ? undefined : { fields: Object.assign({ licence: lic }, extra || {}) });
    w.grantOf = grant;
    w.R.clock.now += MIN;
    const at = w.R.clock.now, lead = w.lead.pub;
    w.named = await renew(w, grant(lead, at, { freed: [{ key: lead, at }] }));
    w.R.clock.now += MIN;
    return w;
  };
  /* A handover signed by `signer` (the lead in force) to `to`, carrying `seat` and `grant`. */
  const handWith = (w, signer, to, seat, grant) => { const t = w.R.clock.now;
    return call(w.R, "POST", "/relay/v1/t/" + w.rt + "/lead", { json: Object.assign({ to: { keyId: to.keyId, pub: to.pub }, t, sig: signHex(signer, C.leadBytes(w.rt, to.keyId, to.pub, t)), grant },
      seat === undefined ? {} : { seat }) }); };
  async function heirMarkScene() {
    const out = {}, okOf = [];
    for (const kind of ["ordinary", "entra"]) {
      const w = await freedOf(kind), lic = w.licence, k2 = keyPair(false), now = w.R.clock.now;
      const trial = grantAt(k2.pub, now, undefined, { fields: { licence: hex(16), paid: false } });
      const deskCert = certFor(k2.pub, lic, now, DAY), leadCert = certFor(k2.pub, lic, now, DAY, { lead: true });
      const before = dumpOf(w);
      const attack = await handWith(w, w.lead, k2, deskCert, trial);
      const deskOwnGrant = await handWith(w, w.lead, k2, deskCert, w.grantOf(k2.pub, now));
      const markAdded = await handWith(w, w.lead, k2, Object.assign(certFor(k2.pub, lic, now, DAY), { lead: true }), w.grantOf(k2.pub, now));
      const leadTrial = await handWith(w, w.lead, k2, leadCert, trial);
      const unchanged = dumpOf(w) === before, leadKept = storeOf(w).get("team").lead.pub === w.lead.pub, licenceKept = teamLicenceOf(w) === lic;
      w.R.clock.now += MIN;
      const honest = await handWith(w, w.lead, k2, certFor(k2.pub, lic, w.R.clock.now, DAY, { lead: true }), w.grantOf(k2.pub, w.R.clock.now));
      const handed = storeOf(w).get("team").lead.pub === k2.pub, licenceAfter = teamLicenceOf(w) === lic;
      out[kind] = { named: said(w.named), attack: said(attack), deskOwnGrant: said(deskOwnGrant), markAdded: said(markAdded), leadCertTrialGrant: said(leadTrial), unchanged, leadKept, licenceKept,
        honest: said(honest), handed, licenceAfter };
      okOf.push(w.named.status === 200 && refused(attack, "seat-lapsed") && refused(deskOwnGrant, "seat-lapsed") && refused(markAdded, "seat-lapsed") && refused(leadTrial, "bad-grant")
        && unchanged && leadKept && licenceKept && honest.status === 200 && handed && licenceAfter);
    }
    return { ok: okOf.every(Boolean), detail: brief(out) };
  }
  /* A DESK SEAT'S CERTIFICATE IS NO LEAD'S, ordinary and Entra: the lead's own certificate of the team's licence without the mark (a desk
     seat's, or a lead's a service gave before the mark) is refused on its devices, invites, door and handover, the store unchanged, and at
     its hello; the marked one takes all of them. A freed lead taken back posts no grant and makes no repeat create on an unmarked
     certificate issued since, and does on a marked one; past a paid end, the lead's last certificate unmarked opens no hello. */
  async function deskNotLeadScene() {
    const out = {}, okOf = [];
    for (const kind of ["ordinary", "entra"]) {
      const w = kind === "entra" ? await team({ seats: true }) : await licensedOf(), lic = w.licence, inv = await inviteOn(w);
      const grant = (pub, t) => grantAt(pub, t, kind === "entra" ? { licence: lic, live: t } : undefined, kind === "entra" ? undefined : { fields: { licence: lic } });
      w.R.clock.now += MIN;
      const before = dumpOf(w), unmarked = certFor(w.lead.pub, lic, w.R.clock.now, DAY);
      const calls = await leadCalls(w, unmarked, { keep: ["a", "b", "c"], drop: inv.inv, grant });
      const unchanged = dumpOf(w) === before;
      const hello = await session(w, w.lead, unmarked);
      const marked = certFor(w.lead.pub, lic, w.R.clock.now, DAY, { lead: true });
      const helloMarked = await session(w, w.lead, marked);
      const callsMarked = await leadCalls(w, marked, { keep: ["a", "b", "c"], drop: inv.inv, grant });
      /* Freed, then a certificate of its own issued since: unmarked it takes nothing back. */
      const f = await freedOf(kind), at = f.R.clock.now;
      const backUnmarked = certFor(f.lead.pub, f.licence, at, DAY), backMarked = certFor(f.lead.pub, f.licence, at, DAY, { lead: true });
      const fBefore = dumpOf(f);
      const grantUnmarked = await call(f.R, "POST", "/relay/v1/t/" + f.rt + "/grant", { json: { grant: f.grantOf(f.lead.pub, at), seat: backUnmarked } });
      const createUnmarked = await createBy(f, f.lead, f.grantOf(f.lead.pub, at), backUnmarked);
      const fUnchanged = dumpOf(f) === fBefore;
      const grantMarked = await call(f.R, "POST", "/relay/v1/t/" + f.rt + "/grant", { json: { grant: f.grantOf(f.lead.pub, f.R.clock.now), seat: backMarked } });
      out[kind] = { calls: callsSaid(calls), unchanged, hello: said(hello), helloMarked: said(helloMarked), callsMarked: callsSaid(callsMarked),
        freedGrantUnmarked: said(grantUnmarked), freedCreateUnmarked: said(createUnmarked), freedUnchanged: fUnchanged, freedGrantMarked: said(grantMarked) };
      okOf.push(allRefused(calls, "seat-lapsed") && unchanged && refused(hello, "seat-lapsed") && opened(helloMarked) && allTaken(callsMarked)
        && refused(grantUnmarked, "bad-grant") && refused(createUnmarked, "bad-grant") && fUnchanged && grantMarked.status === 200);
    }
    /* Past the paid end, ordinary: the last certificate run to that end opens the hello marked, and not unmarked. */
    const end = T0 + 30 * DAY, p = await team({ until: end });
    await renew(p, grantAt(p.lead.pub, T0 + MIN, undefined, { fields: { licence: p.licence, until: end } }));
    p.R.clock.now = end + DAY;
    const pastUnmarked = await session(p, p.lead, certFor(p.lead.pub, p.licence, end - 10 * DAY, 10 * DAY));
    const pastMarked = await session(p, p.lead, certFor(p.lead.pub, p.licence, end - 10 * DAY, 10 * DAY, { lead: true }));
    out.pastPaid = { unmarked: said(pastUnmarked), marked: said(pastMarked) };
    okOf.push(refused(pastUnmarked, "seat-lapsed") && opened(pastMarked));
    return { ok: okOf.every(Boolean), detail: brief(out) };
  }
  /* THE HEIR IS ANOTHER PERSON where the relay can tell, ordinary and Entra: the lead's hello on its lead seat's certificate keeps that
     person; freed, the lead hands its team to no fresh key whose lead seat's certificate names the same person, and does to another
     person's. The heir's person is kept in turn: freed, that lead hands the team to no key of its own person. */
  async function heirPersonScene() {
    const out = {}, okOf = [];
    for (const kind of ["ordinary", "entra"]) {
      const w = kind === "entra" ? await team({ seats: true }) : await licensedOf(), lic = w.licence, P = hex(32), Q = hex(32), R = hex(32);
      const grant = (pub, t, extra) => grantAt(pub, t, kind === "entra" ? Object.assign({ licence: lic, live: t }, extra || {}) : undefined, kind === "entra" ? undefined : { fields: Object.assign({ licence: lic }, extra || {}) });
      w.R.clock.now += MIN;
      const hello = await session(w, w.lead, certFor(w.lead.pub, lic, w.R.clock.now, DAY, { lead: true, person: P }));
      const early = w.R.clock.now;
      w.R.clock.now += MIN;
      const named = await renew(w, grant(w.lead.pub, w.R.clock.now, { freed: [{ key: w.lead.pub, at: w.R.clock.now }] }));
      w.R.clock.now += MIN;
      const k2 = keyPair(false), before = dumpOf(w), now = w.R.clock.now;
      const samePerson = await handWith(w, w.lead, k2, certFor(k2.pub, lic, early, DAY, { lead: true, person: P }), grant(k2.pub, now));
      const unchanged = dumpOf(w) === before;
      const otherPerson = await handWith(w, w.lead, k2, certFor(k2.pub, lic, now, DAY, { lead: true, person: Q }), grant(k2.pub, now));
      const early2 = w.R.clock.now;
      w.R.clock.now += MIN;
      const named2 = await renew(w, grant(k2.pub, w.R.clock.now, { freed: [{ key: k2.pub, at: w.R.clock.now }] }));
      w.R.clock.now += MIN;
      const k3 = keyPair(false), t3 = w.R.clock.now;
      const heirSame = await handWith(w, k2, k3, certFor(k3.pub, lic, early2, DAY, { lead: true, person: Q }), grant(k3.pub, t3));
      const heirOther = await handWith(w, k2, k3, certFor(k3.pub, lic, t3, DAY, { lead: true, person: R }), grant(k3.pub, t3));
      out[kind] = { hello: said(hello), named: said(named), samePerson: said(samePerson), unchanged, otherPerson: said(otherPerson), named2: said(named2),
        heirsOwnPerson: said(heirSame), heirsOtherPerson: said(heirOther) };
      okOf.push(opened(hello) && named.status === 200 && refused(samePerson, "seat-lapsed") && unchanged && otherPerson.status === 200 && named2.status === 200
        && refused(heirSame, "seat-lapsed") && heirOther.status === 200 && storeOf(w).get("team").lead.pub === k3.pub);
    }
    return { ok: okOf.every(Boolean), detail: brief(out) };
  }
  /* A LEAD'S OWN NEW KEY, ordinary and Entra: a lead the freed list does not name, its hello proved on its lead seat's certificate for a
     person, hands its team to a new key of the same person (a new computer, a reinstall) on that key's lead seat's certificate and the
     team's grant, and on Entra on the key's release; the same move by a lead the freed list names, on a certificate issued before the
     freeing, is refused, the store unchanged; one on a certificate issued at the freeing or since (the device cap freeing the person's
     oldest key as it seats the new one) is taken. */
  async function ownKeyScene() {
    const out = {}, okOf = [];
    const world = async (kind) => {
      const w = kind === "entra" ? await team({ seats: true }) : await licensedOf(), lic = w.licence, P = hex(32);
      const grant = (pub, t, extra) => grantAt(pub, t, kind === "entra" ? Object.assign({ licence: lic, live: t }, extra || {}) : undefined, kind === "entra" ? undefined : { fields: Object.assign({ licence: lic }, extra || {}) });
      w.R.clock.now += MIN;
      const hello = await session(w, w.lead, certFor(w.lead.pub, lic, w.R.clock.now, DAY, { lead: true, person: P }));
      w.R.clock.now += MIN;
      return { w, lic, P, grant, hello };
    };
    for (const kind of ["ordinary", "entra"]) {
      const a = await world(kind), k2 = keyPair(false), t = a.w.R.clock.now;
      const moved = await handWith(a.w, a.w.lead, k2, certFor(k2.pub, a.lic, t, DAY, { lead: true, person: a.P }), a.grant(k2.pub, t));
      const handed = storeOf(a.w).get("team").lead.pub === k2.pub;
      /* Freed after the new key's certificate was issued: the person's place went, so the move is refused. */
      const f = await world(kind), f2 = keyPair(false), early = f.w.R.clock.now;
      f.w.R.clock.now += MIN;
      const named = await renew(f.w, f.grant(f.w.lead.pub, f.w.R.clock.now, { freed: [{ key: f.w.lead.pub, at: f.w.R.clock.now }] }));
      f.w.R.clock.now += MIN;
      const tf = f.w.R.clock.now, before = dumpOf(f.w);
      const freedMove = await handWith(f.w, f.w.lead, f2, certFor(f2.pub, f.lic, early, DAY, { lead: true, person: f.P }), f.grant(f2.pub, tf));
      const unchanged = dumpOf(f.w) === before;
      /* The device cap: a fourth computer's sign-in frees the person's oldest key, the team's lead key, in the batch that issues the new
         key's certificate; the person keeps the seat, so the move on that certificate is taken. */
      const c = await world(kind), c2 = keyPair(false), at = c.w.R.clock.now;
      const capped = await renew(c.w, c.grant(c.w.lead.pub, at, { freed: [{ key: c.w.lead.pub, at }] }));
      c.w.R.clock.now += MIN;
      const capMove = await handWith(c.w, c.w.lead, c2, certFor(c2.pub, c.lic, at, DAY, { lead: true, person: c.P }), c.grant(c2.pub, c.w.R.clock.now));
      const capHanded = storeOf(c.w).get("team").lead.pub === c2.pub;
      out[kind] = { hello: said(a.hello), ownNewKey: said(moved), handed, freedHello: said(f.hello), named: said(named), freedOwnNewKey: said(freedMove), unchanged,
        capNamed: said(capped), capOwnNewKey: said(capMove), capHanded };
      okOf.push(opened(a.hello) && moved.status === 200 && handed && opened(f.hello) && named.status === 200 && refused(freedMove, "seat-lapsed") && unchanged
        && opened(c.hello) && capped.status === 200 && capMove.status === 200 && capHanded);
    }
    /* Entra, on the new key's release of the team's licence. */
    const r = await world("entra"), k3 = keyPair(false), tr = r.w.R.clock.now;
    const released = await handWith(r.w, r.w.lead, k3, certFor(k3.pub, r.lic, tr, DAY, { lead: true, person: r.P }), grantAt(k3.pub, tr, { licence: r.lic, release: true }));
    const releasedHanded = storeOf(r.w).get("team").lead.pub === k3.pub;
    out.entraRelease = { hello: said(r.hello), ownNewKey: said(released), handed: releasedHanded };
    okOf.push(opened(r.hello) && released.status === 200 && releasedHanded);
    return { ok: okOf.every(Boolean), detail: brief(out) };
  }
  /* THE SERVICE'S RELEASE AT A HANDOVER, and a bought licence's move: on an Entra team the signed release of the team's licence stands in
     for no heir's proof, so a lead not freed, on its own lead seat's certificate, hands the team to no key on that key's release alone; it
     does with the heir's lead seat's certificate of the licence carried. A team begun on a trial, whose licence another person bought, moves
     onto it when its lead holds a lead seat there and renews: the grant route takes it, the team's licence is the bought one, and the lead's
     hello and calls go on its lead seat's certificate of it. */
  async function releaseHeirScene() {
    const w = await team({ seats: true }), lic = w.licence;
    w.R.clock.now += MIN;
    const k2 = keyPair(false), t = w.R.clock.now, release = grantAt(k2.pub, t, { licence: lic, release: true });
    const before = dumpOf(w);
    const ownOnly = await handWith(w, w.lead, k2, leadSeatOf(w), release);
    const unchanged = dumpOf(w) === before;
    const withHeir = await handWith(w, w.lead, k2, certFor(k2.pub, lic, t, DAY, { lead: true }), release);
    const handed = storeOf(w).get("team").lead.pub === k2.pub;
    /* Begun on a trial: a trial's grant over the kit's default paid grant would meet trial-over-paid. */
    const tr = await team({ paid: false }), T = hex(16), L = hex(16);
    tr.R.clock.now += MIN;
    const onTrial = await renew(tr, grantAt(tr.lead.pub, tr.R.clock.now, undefined, { fields: { licence: T, paid: false } }));
    tr.R.clock.now += MIN;
    const bought = await renew(tr, grantAt(tr.lead.pub, tr.R.clock.now, undefined, { fields: { licence: L } }));
    const movedTo = teamLicenceOf(tr) === L;
    const hello = await session(tr, tr.lead, certFor(tr.lead.pub, L, tr.R.clock.now, DAY, { lead: true }));
    const calls = await leadCalls(tr, certFor(tr.lead.pub, L, tr.R.clock.now, DAY, { lead: true }), { keep: ["a", "b", "c"], grant: (pub, at) => grantAt(pub, at, undefined, { fields: { licence: L } }) });
    const ok = refused(ownOnly, "seat-lapsed") && unchanged && withHeir.status === 200 && handed
      && onTrial.status === 200 && bought.status === 200 && movedTo && opened(hello) && allTaken(calls);
    return { ok, detail: brief({ releaseOnOwnSeat: said(ownOnly), unchanged, releaseWithHeirsSeat: said(withHeir), handed, trialBound: said(onTrial),
      boughtRenewal: said(bought), movedTo, helloOnBought: said(hello), callsOnBought: callsSaid(calls) }) };
  }
  await leg("s35d", releaseHeirScene, "on an Entra team a handover on the heir's release of the team's licence is refused seat-lapsed on the outgoing lead's own certificate alone, the store unchanged, and taken with the heir's lead seat's certificate; a team begun on a trial moves onto a licence another bought when its lead renews on its lead seat there, and its hello and calls go on");
  await leg("s35a", heirMarkScene, "a lead the freed list names, ordinary and Entra: a handover to a fresh key on a desk seat's certificate of the team's licence and a trial's grant is refused, as is one on the team's own grant or a mark added outside the signature, the team, its lead and its licence unchanged; a lead seat's certificate with the trial's grant is refused bad-grant on the grant; a lead seat's certificate with the team's own grant is taken and the licence kept");
  await leg("s35b", deskNotLeadScene, "a lead's certificate without the lead seat's mark, ordinary and Entra, is refused on its devices, invites, door, handover and hello, the store unchanged, and the marked one takes them; a freed lead's unmarked certificate issued since takes back no grant or create; past the paid end an unmarked last certificate opens no hello");
  await leg("s35e", ownKeyScene, "a lead the freed list does not name, ordinary and Entra, its hello proved on its lead seat's certificate, hands its team to its own person's new key on that key's lead seat's certificate and the team's grant, and on Entra on the key's release; a freed lead's same move on a certificate issued before the freeing is refused, the store unchanged, and on one issued at the freeing (the device cap) is taken");
  await leg("s35c", heirPersonScene, "a freed lead, ordinary and Entra, hands its team to no key whose lead seat's certificate, issued before the freeing, names the person its own hello proved, and does to another person's; the heir's person is then kept, so freed in turn it hands to no key of its own person");
  /* No folder arm: a working team's lead writing its team file with a channel keeps no team file or move row, and a
     read-only team's lead moving it to a folder is refused team-lapsed, as every write there is. */
  async function folderGoneScene() {
    const w = await team({}), teamKey = crypto.randomBytes(32);
    const leadFile = (counter, extra) => B.seal(Object.assign({ relayTeamId: w.rt, epoch: 1, teamKey, writer: { keyId: w.lead.keyId, privateKey: w.lead.privateKey },
      path: "etiuda-team.json", body: "team " + counter, counter, place: "root", kind: "file" }, extra || {}));
    const ls = await session(w, w.lead), f1 = leadFile(1);
    const working = await putBlob(w, ls.json && ls.json.session, f1, { channel: { kind: "relay" } });
    const rowsAfter = storeOf(w).dump().map(([k]) => k).filter(k => k === "moved" || k === "teamFile");
    w.R.clock.now = w.firstGrant.until + 31 * DAY;
    const lro = await session(w, w.lead);
    const toFolder = await putBlob(w, lro.json && lro.json.session, leadFile(2, { supersedes: f1.id }), { channel: { kind: "folder" } });
    const plainWrite = await putBlob(w, lro.json && lro.json.session, leadFile(3, { supersedes: f1.id }));
    const ok = working.status === 200 && rowsAfter.length === 0 && opened(lro) && refused(toFolder, "team-lapsed") && refused(plainWrite, "team-lapsed");
    return { ok, detail: brief({ working: working.status, keptRows: rowsAfter, readOnlyLead: said(lro), moveToFolder: said(toFolder), plainWrite: said(plainWrite) }) };
  }
  await leg("s24j", folderGoneScene, "the folder arm is gone: a working team's lead file naming a channel keeps no team file or move row, and a read-only team's lead moving its team file to a folder is refused team-lapsed, as its plain write is");
  /* A DESK ALWAYS TAKES BACK ITS OWN REQUEST: a stranger's door request up, its certificate then run out, its key's hello opens a session
     that withdraws the request and does nothing else: it lists nothing, reads neither the lead's answer nor a wrap, opens no socket,
     sends no other request, and after the withdrawal the desk can neither knock, ask again, nor resume; one holding a current certificate
     still opens the session as built. On an ordinary and an Entra team. */
  async function withdrawScene() {
    const rows = {};
    for (const [kind, o] of [["ordinary", {}], ["entra", { seats: true }]]) {
      const w = await team(o), L = w.licence, k = keyPair(true), cert = certFor(k.pub, L, w.R.clock.now, HOUR);
      await doorOf(w, [L]);
      const knock = await knockWith(w, k, cert), id = knock.json && knock.json.door;
      const place = "k-" + hex(8), sealKey = crypto.randomBytes(32);
      const ask = B.seal({ relayTeamId: w.rt, epoch: 1, teamKey: sealKey, writer: { keyId: k.keyId, privateKey: k.privateKey },
        path: "desks/" + place + "/join.json", body: JSON.stringify({ ask: 1 }), counter: 1, place: "desk:" + place, kind: "file" });
      const up = await putBlob(w, knock.json && knock.json.session, ask, { pub: k.pub });
      /* The lead answers it, so there is something of the lead's for the request's session to try to read. */
      const ls = await session(w, w.lead, kind === "entra" ? certFor(w.lead.pub, L, w.R.clock.now, 7 * DAY, { lead: true }) : undefined);
      const answer = B.seal({ relayTeamId: w.rt, epoch: 1, teamKey: sealKey, id, writer: { keyId: w.lead.keyId, privateKey: w.lead.privateKey },
        path: "answer.json", body: "joined", counter: 1, place: "root", kind: "file" });
      answer.place = "answer:" + id;
      const answered = await putBlob(w, ls.json && ls.json.session, answer);
      w.R.clock.now = cert.until + 2 * HOUR;
      /* The resume that asks no withdrawal is refused for its seat, its challenge unspent, and the same challenge asking one opens. */
      const plainResume = await helloWith(w, k, { seat: cert });
      const s = await helloWith(w, k, { seat: cert, withdraw: true }, plainResume.challenge), token = opened(s) ? s.json.session : "", row = rowOf(w, s) || {};
      const tried = {
        since: said(await call(w.R, "GET", "/relay/v1/t/" + w.rt + "/since/0", { token })),
        answer: said(await call(w.R, "GET", "/relay/v1/t/" + w.rt + "/b/" + id, { token })),
        socket: said(await call(w.R, "GET", "/relay/v1/t/" + w.rt + "/socket", { token })),
        otherRequest: said(await putBlob(w, token, B.seal({ relayTeamId: w.rt, epoch: 1, teamKey: sealKey, writer: { keyId: k.keyId, privateKey: k.privateKey },
          path: "desks/" + place + "/join2.json", body: "again", counter: 2, place: "desk:" + place, kind: "file" }), { pub: k.pub })),
      };
      const del = B.seal({ relayTeamId: w.rt, epoch: 1, teamKey: sealKey, writer: { keyId: k.keyId, privateKey: k.privateKey },
        path: "desks/" + place + "/join.json", body: "", counter: 3, place: "desk:" + place, kind: "delete", supersedes: ask.id });
      const withdrawn = await putBlob(w, token, del);
      const inv = storeOf(w).get("inv:" + id) || {};
      const after = {
        askAgain: said(await putBlob(w, token, B.seal({ relayTeamId: w.rt, epoch: 1, teamKey: sealKey, writer: { keyId: k.keyId, privateKey: k.privateKey },
          path: "desks/" + place + "/join.json", body: "again", counter: 4, place: "desk:" + place, kind: "file" }), { pub: k.pub })),
        knock: said(await knockWith(w, k, cert)),
        resume: said(await session(w, k, cert)),
        resumeAsking: said(await session(w, k, cert, { withdraw: true })),
      };
      const seated = await session(w, k, certFor(k.pub, L, w.R.clock.now, 7 * DAY));
      const r = { knock: said(knock), up: up.status, answered: answered.status, plainResume: said(plainResume), withdrawSession: said(s), marked: row.withdraw === true && !row.seat, tried,
        withdrawn: withdrawn.status, requestGone: storeOf(w).get("blob:" + ask.id) === undefined && inv.withdrawn === true && inv.uploaded === false, after, seated: said(seated) };
      r.ok = knock.status === 200 && up.status === 200 && answered.status === 200 && refused(plainResume, "seat-lapsed") && opened(s) && r.marked
        && Object.values(tried).every(x => x === "seat-lapsed") && withdrawn.status === 200 && r.requestGone
        && after.askAgain === "seat-lapsed" && after.knock === "not-enrolled" && after.resume === "seat-lapsed" && after.resumeAsking === "seat-lapsed" && opened(seated) && !(rowOf(w, seated) || {}).withdraw;
      rows[kind] = r;
    }
    return { ok: rows.ordinary.ok && rows.entra.ok, detail: brief(rows) };
  }
  await leg("s26a", withdrawScene, "a desk always takes back its own request: its certificate run out, its key's hello asking for it (withdraw) opens a session that withdraws the door request, the same hello asking nothing refused seat-lapsed on the challenge it then opens on, the request's row then gone, and that session lists, reads the lead's answer, opens a socket or sends another request no more than the desk can then knock, ask again or resume, asking a withdrawal or not; a current certificate's session is opened as built; on an ordinary and an Entra team");
  /* A door request's key resumes only on a certificate of the team's own licence where the team holds one (an ordinary team's grant
     naming it, or an Entra team's seats): another licence's, and a desk-only trial of any, are refused seat-lapsed with the challenge
     kept, and the team's own opens. A team naming no licence takes any, as an invitation's resume does. */
  async function doorResumeLicenceScene() {
    const rows = {};
    for (const [kind, o] of [["ordinary", {}], ["entra", { seats: true }], ["none", {}]]) {
      const w = await team(o), L = w.licence, otherL = hex(16), k = keyPair(true), now = w.R.clock.now;
      await doorOf(w, [L]);
      const knock = await knockWith(w, k, certFor(k.pub, L, now, 7 * DAY));
      let named = { status: 200 };
      if (kind === "ordinary") named = await renew(w, grantAt(w.lead.pub, now + MIN, undefined, { fields: { licence: L } }));
      w.R.clock.now = now + 2 * MIN;
      const at = w.R.clock.now, cert = (lic, more) => certFor(k.pub, lic, at, DAY, more);
      const other = await session(w, k, cert(otherL)), trial = await session(w, k, cert(otherL, { deskOnly: true })), ownTrial = await session(w, k, cert(L, { deskOnly: true }));
      const none = await session(w, k), own = await session(w, k, cert(L));
      const r = { knock: said(knock), named: said(named), other: said(other), trial: said(trial), ownTrial: said(ownTrial), none: said(none), own: said(own) };
      const held = kind === "none" ? opened(other) && opened(trial) : refused(other, "seat-lapsed") && refused(trial, "seat-lapsed") && refused(ownTrial, "seat-lapsed");
      r.ok = knock.status === 200 && named.status === 200 && held && refused(none, "seat-lapsed") && opened(own) && rowOf(w, own).inv !== undefined;
      rows[kind] = r;
    }
    return { ok: Object.values(rows).every(r => r.ok), detail: brief(rows) };
  }
  await leg("s31a", doorResumeLicenceScene, "a door request's key resumes on a certificate of the team's own licence alone where the team holds one, on an ordinary team whose grant names it and on an Entra team: another licence's, a desk-only trial and none are refused seat-lapsed and the team's own opens; a team naming no licence takes any");
  /* The door asks the team's licence at the knock as the key's hello does: where the team holds a licence and the door also names
     another, a desk certified on the other is refused not-enrolled at a new knock and at a bound key's knock again, no request made,
     and the team's own still asks and reopens; a team naming no licence takes whichever the door names. */
  async function doorKnockLicenceScene() {
    const rows = {};
    for (const [kind, o] of [["ordinary", {}], ["entra", { seats: true }], ["none", {}]]) {
      const w = await team(o), A = w.licence, B = hex(16), now = w.R.clock.now, mine = keyPair(true), other = keyPair(true), only = keyPair(true);
      if (kind === "ordinary") await renew(w, grantAt(w.lead.pub, now + MIN, undefined, { fields: { licence: A } }));
      w.R.clock.now = now + 2 * MIN;
      const at = w.R.clock.now, cert = (k, lic) => certFor(k.pub, lic, at, DAY), rowsOf = () => storeOf(w).list("inv:").length;
      await doorOf(w, [A, B]);
      const own = await knockWith(w, mine, cert(mine, A)), ownAgain = await knockWith(w, mine, cert(mine, A));
      const before = rowsOf();
      const foreign = await knockWith(w, other, cert(other, B)), made = rowsOf() - before;
      const boundForeign = await knockWith(w, mine, cert(mine, B));
      await doorOf(w, [B]);
      const onlyForeign = await knockWith(w, only, cert(only, B));
      const r = { own: said(own), ownAgain: said(ownAgain), foreign: said(foreign), made, boundForeign: said(boundForeign), onlyForeign: said(onlyForeign) };
      r.ok = opened(own) && opened(ownAgain) && made === (kind === "none" ? 1 : 0)
        && (kind === "none" ? opened(foreign) && opened(boundForeign) && opened(onlyForeign) : refused(foreign, "not-enrolled") && refused(boundForeign, "not-enrolled") && refused(onlyForeign, "not-enrolled"));
      rows[kind] = r;
    }
    return { ok: Object.values(rows).every(r => r.ok), detail: brief(rows) };
  }
  await leg("s31b", doorKnockLicenceScene, "a knock on a team that holds a licence asks that licence: a desk certified on another licence the door names is refused not-enrolled at a new knock and at a bound key's knock again, no request made, the team's own certificate asks and reopens; a team naming no licence takes either");
  /* A knock on a certificate of the licence the team's current grant names is not counted against the door's hourly rate, on an ordinary
     team whose grant names its licence and on an Entra team: DOOR_RATE_MAX + 4 such knocks inside one hour, each sending its request up,
     are all taken and stamp nothing, one person's DOOR_PER_PERSON + 1st is still refused door-full, and the door's DOOR_LIVE_MAX still
     refuses the knock past it door-full. A team naming no licence counts the same knocks as strangers': the DOOR_RATE_MAX + 1st in the
     hour is refused door-full. */
  async function doorOwnRateScene() {
    const rows = {}, full = r => !!r && r.status === 429 && !!r.json && r.json.error === "door-full" && r.json.said === B.REASONS["door-full"];
    for (const [kind, o] of [["ordinary", {}], ["entra", { seats: true }], ["none", {}]]) {
      const w = await team(o), A = w.licence, now = w.R.clock.now;
      if (kind === "ordinary") await renew(w, grantAt(w.lead.pub, now + MIN, undefined, { fields: { licence: A } }));
      w.R.clock.now = now + 2 * MIN;
      const at = w.R.clock.now;
      await doorOf(w, [A]);
      /* A knock whose request is sent up at once, as an honest desk's is. */
      const knock = async person => {
        const k = keyPair(true), r = await knockWith(w, k, certFor(k.pub, A, at, DAY, person ? { person } : undefined));
        if (!opened(r)) return r;
        const place = "k-" + hex(8);
        const ask = B.seal({ relayTeamId: w.rt, epoch: 1, teamKey: crypto.randomBytes(32), writer: { keyId: k.keyId, privateKey: k.privateKey },
          path: "desks/" + place + "/join.json", body: JSON.stringify({ ask: 1 }), counter: 1, place: "desk:" + place, kind: "file" });
        const up = await putBlob(w, r.json.session, ask, { pub: k.pub });
        return up.status === 200 ? r : { status: 0, json: { error: "sent " + up.status } };
      };
      const got = [];
      for (let i = 0; i < C.DOOR_RATE_MAX + 4; i++) got.push(await knock());
      const takenInHour = got.filter(opened).length;
      let r;
      if (kind === "none") {
        r = { takenInHour, over: said(got[C.DOOR_RATE_MAX]) };
        r.ok = takenInHour === C.DOOR_RATE_MAX && full(got[C.DOOR_RATE_MAX]);
      } else {
        const p = hex(32), mine = [];
        for (let i = 0; i < C.DOOR_PER_PERSON + 1; i++) mine.push(await knock(p));
        let held = takenInHour + mine.filter(opened).length;
        while (held < C.DOOR_LIVE_MAX) { if (!opened(await knock())) break; held++; }
        const past = await knock(), stamps = storeOf(w).get("doorAt");
        r = { takenInHour, person: mine.map(said), held, past: said(past), stamps: Array.isArray(stamps) ? stamps.length : 0 };
        r.ok = takenInHour === C.DOOR_RATE_MAX + 4 && mine.slice(0, C.DOOR_PER_PERSON).every(opened) && full(mine[C.DOOR_PER_PERSON])
          && held === C.DOOR_LIVE_MAX && full(past) && r.stamps === 0;
      }
      rows[kind] = r;
    }
    return { ok: Object.values(rows).every(r => r.ok), detail: brief(rows) };
  }
  await leg("s31c", doorOwnRateScene, "a knock on the licence the team's current grant names, its request sent up, is not counted against the door's hourly rate, on an ordinary team naming it and on an Entra team: twenty in the hour are all taken, one person's fourth and the door's sixty-fifth are still refused door-full; a team naming no licence refuses the seventeenth door-full");
  /* Knocks on the team's own licence that never send hold at most DOOR_RATE_MAX of the door, each for DOOR_UNSENT_MS: twenty-two people on
     the licence, three desk certificates each, knocking from eight /64s at once and sending nothing, have that many taken and the rest
     refused door-full, so the door's other slots stay for requests sent up. Knocking again the instant those expire, each person's three
     and each address's eight an hour run out after four rounds, and an honest desk knocking after every round is taken at the fifth, twenty
     minutes in, inside the hour. On an Entra team. */
  async function doorUnsentFloodScene() {
    const full = r => !!r && r.status === 429 && !!r.json && r.json.error === "door-full";
    const w = await team({ seats: true }), A = w.licence;
    await doorOf(w, [A]);
    const persons = Array.from({ length: 22 }, () => hex(32));
    /* One round: every desk certificate of every person knocks once more, with a fresh key, from its own /64, and sends nothing. */
    const attack = async () => {
      let taken = 0, refusedFull = 0;
      for (let p = 0; p < 22; p++) for (let i = 0; i < 3; i++) {
        const k = keyPair(true), n = p * 3 + i;
        const r = await knockWith(w, k, certFor(k.pub, A, w.R.clock.now, DAY, { person: persons[p] }), "2001:db8:" + (n % 8 + 1).toString(16) + "::" + (n + 1).toString(16));
        if (opened(r)) taken++; else if (full(r)) refusedFull++;
      }
      return { taken, refusedFull };
    };
    const t0 = w.R.clock.now, first = await attack(), rounds = [first.taken];
    const held = storeOf(w).list("inv:").filter(([, v]) => v && v.door === true && v.uploaded !== true).length;
    let honestAt = null, honest = [];
    while (w.R.clock.now - t0 < C.DOOR_RATE_MS - C.DOOR_UNSENT_MS) {
      const k = keyPair(true), h = await knockWith(w, k, certFor(k.pub, A, w.R.clock.now, DAY), "198.51.100.7");
      honest.push(said(h));
      if (opened(h)) { honestAt = w.R.clock.now - t0; break; }
      w.R.clock.now += C.DOOR_UNSENT_MS;
      rounds.push((await attack()).taken);
    }
    const r = { first, held, rounds, honest, honestAtMin: honestAt === null ? null : honestAt / MIN };
    r.ok = first.taken === C.DOOR_RATE_MAX && first.refusedFull === 66 - C.DOOR_RATE_MAX && held === C.DOOR_RATE_MAX
      && JSON.stringify(rounds) === JSON.stringify([16, 16, 16, 16, 0]) && honest.slice(0, 4).every(x => x === "door-full")
      && honestAt === 4 * C.DOOR_UNSENT_MS;
    return { ok: r.ok, detail: brief(r) };
  }
  await leg("s31d", doorUnsentFloodScene, "twenty-two people on the team's own licence, three certificates each, knocking from eight /64s and sending nothing, have sixteen taken and fifty refused door-full; knocking again the instant those expire they take sixteen a round for four rounds and then none, and an honest desk knocking after each round is taken twenty minutes in");
  await leg("s24i", storeScene, "a person's store: a session opens on its store certificate alone, a seat certificate or none is refused, and a store session, carrying no seat, still reads twenty minutes on");
  /* Revoking a seat certificate's delegated signing key ends sessions and WebSockets already open under it, on ordinary and Entra teams;
     a desk and the lead under keys not revoked stay open and still receive announcements. */
  async function revokedSignerSessionScene() {
    const rows = {};
    for (const [kind, o] of [["ordinary", {}], ["entra", { seats: true }]]) {
      const w = await team(Object.assign({ desks: ["a", "b"] }, o)), now = w.R.clock.now;
      const a = w.desks.a, b = w.desks.b, svc = serviceKey();
      const viaSvc = K.delegationFor(now, { fields: { may: ["licence"], key: { id: svc.id, pub: svc.pub } } });
      a.cert = certFor(a.pub, w.licence, now, 7 * DAY, { signer: svc, via: viaSvc });
      b.cert = certFor(b.pub, w.licence, now, 7 * DAY);
      const leadCert = kind === "entra" ? certFor(w.lead.pub, w.licence, now, 7 * DAY, { lead: true }) : undefined;
      const sa = await sessionAs(w, "a"), sb = await sessionAs(w, "b"), sl = await session(w, w.lead, leadCert);
      const tokA = opened(sa) ? sa.json.session : "", tokB = opened(sb) ? sb.json.session : "", tokL = opened(sl) ? sl.json.session : "";
      const openWs = async token => {
        const up = await W.fetch(new Request("https://relay.test/relay/v1/t/" + w.rt + "/socket", { method: "GET", headers: { authorization: "Bearer " + token, upgrade: "websocket" } }), w.R.env);
        const sockId = up.headers.get("x-stand-in-socket");
        return [...w.R.hubs.values()].map(h => h.open.find(x => x.id === sockId)).find(Boolean) || null;
      };
      const wsA = await openWs(tokA), wsB = await openWs(tokB);
      const beforeA = await listWith(w, sa), beforeB = await listWith(w, sb);
      w.R.env.REVOKED = revokedText([svc.pub]);
      w.R.clock.now = now + 5 * MIN;
      const teamKey = crypto.randomBytes(32);
      const leadBlob = B.seal({ relayTeamId: w.rt, epoch: 1, teamKey, writer: { keyId: w.lead.keyId, privateKey: w.lead.privateKey },
        path: "lead.ec", body: "lead", counter: 1, place: "root", kind: "file" });
      const leadPut = await putBlob(w, tokL, leadBlob);
      const listA = await listWith(w, sa);
      const blobA = B.seal({ relayTeamId: w.rt, epoch: 1, teamKey, writer: { keyId: a.keyId, privateKey: a.privateKey },
        path: "a.ec", body: "a", counter: 1, place: "desk:" + a.place, kind: "file" });
      const putA = await putBlob(w, tokA, blobA);
      const freshA = await sessionAs(w, "a");
      const listB = await listWith(w, sb);
      const blobB = B.seal({ relayTeamId: w.rt, epoch: 1, teamKey, writer: { keyId: b.keyId, privateKey: b.privateKey },
        path: "b.ec", body: "b", counter: 1, place: "desk:" + b.place, kind: "file" });
      const putB = await putBlob(w, tokB, blobB);
      const listL = await listWith(w, sl);
      const wsAShut = !!wsA && !!wsA.closed && wsA.closed.code === 4400 && wsA.closed.reason === B.REASONS["seat-lapsed"] && wsA.sent.length === 0;
      const wsBKept = !!wsB && !wsB.closed && wsB.sent.length === 1;
      const ok = opened(sa) && opened(sb) && opened(sl) && beforeA.status === 200 && beforeB.status === 200 && leadPut.status === 200
        && wsAShut && wsBKept && refused(listA, "seat-lapsed") && refused(putA, "seat-lapsed") && refused(freshA, "seat-lapsed")
        && listB.status === 200 && putB.status === 200 && listL.status === 200;
      rows[kind] = { ok, leadPut: leadPut.status, wsAClosed: wsA ? wsA.closed : null, wsASent: wsA ? wsA.sent.length : null,
        wsBClosed: wsB ? wsB.closed : null, wsBSent: wsB ? wsB.sent.length : null,
        listA: said(listA), putA: said(putA), freshA: said(freshA), listB: listB.status, putB: putB.status, listL: listL.status };
    }
    return { ok: rows.ordinary.ok && rows.entra.ok, detail: brief(rows) };
  }
  await leg("s28a", revokedSignerSessionScene, "revoking a seat certificate's delegated signing key refuses open sessions and closes open WebSockets under it at the next request or announce (ordinary and Entra teams), while sessions under unrevoked keys stay open");

  /* ---- THE SERVICE'S FREED NOTICE: the service names keys it freed straight to the team, so the relay refuses them at once, with no
     grant carried by a lead's Studio. ---- */
  const freedNoticeOf = (w, keys, issued, o) => {
    const opts = o || {}, signer = opts.signer || K.DELEGATE;
    const via = opts.via || K.delegationFor(issued, { fields: Object.assign({ may: opts.may || ["licence", "relay-grant"] }, opts.signer ? { key: { id: signer.id, pub: signer.pub } } : {}) });
    const n = Object.assign({ kind: "etiuda-service-notice", format: 1, what: "freed", rt: opts.rt || w.rt, keys, issued, via }, opts.fields || {});
    for (const k of opts.omit || []) delete n[k];
    n.sig = { alg: "ed25519", keyId: signer.id, value: "" };
    n.sig.value = signHex(opts.forger || signer, C.noticeBytes(n));
    return n;
  };
  const postFreed = (w, n) => call(w.R, "POST", "/relay/v1/t/" + w.rt + "/notice", { json: { notice: n } });
  const sealFor = (w, key, name, place) => B.seal({ relayTeamId: w.rt, epoch: 1, teamKey: crypto.randomBytes(32), writer: { keyId: key.keyId, privateKey: key.privateKey },
    path: name + ".ec", body: name, counter: 1, place, kind: "file" });
  /* A desk on a directory team: a valid notice ends its session and socket at once and refuses its next hello and publish; a colleague
     stays; a newer grant naming no one leaves it refused; a certificate issued since the freeing opens it. */
  async function noticeFreedScene() {
    const w = await team({ seats: true }), a = w.desks.a;
    prove(w, "a", DAY); prove(w, "b", DAY);
    const sa = await sessionAs(w, "a"), sb = await sessionAs(w, "b"), tokA = opened(sa) ? sa.json.session : "";
    const up = await W.fetch(new Request("https://relay.test/relay/v1/t/" + w.rt + "/socket", { method: "GET", headers: { authorization: "Bearer " + tokA, upgrade: "websocket" } }), w.R.env);
    const sockId = up.headers.get("x-stand-in-socket");
    const ws = [...w.R.hubs.values()].map(h => h.open.find(x => x.id === sockId)).find(Boolean) || null;
    w.R.clock.now = T0 + 5 * MIN;
    const T = w.R.clock.now, told = await postFreed(w, freedNoticeOf(w, [{ key: a.pub, at: T }], T));
    const shut = !!ws && !!ws.closed && ws.closed.code === 4401, shutHow = ws ? JSON.stringify(ws.closed) : "none";
    const listA = await listWith(w, sa), putA = await putBlob(w, tokA, sealFor(w, a, "a", "desk:" + a.place));
    const helloA = await sessionAs(w, "a"), listB = await listWith(w, sb);
    w.R.clock.now += MIN;
    const grant = await renew(w, grantAt(w.lead.pub, w.R.clock.now, { licence: w.licence, live: w.R.clock.now }));
    const afterGrant = await sessionAs(w, "a");
    w.R.clock.now += MIN;
    const listed = await renew(w, grantAt(w.lead.pub, w.R.clock.now, { licence: w.licence, live: w.R.clock.now, freed: [{ key: w.desks.c.pub, at: w.R.clock.now }] }));
    const afterListed = await sessionAs(w, "a");
    prove(w, "a", DAY);
    const back = await sessionAs(w, "a");
    const ended = r => r.status === 401 && !!r.json && r.json.error === "no-hello";
    const ok = opened(sa) && opened(sb) && told.status === 200 && ended(listA) && ended(putA) && shut && refused(helloA, "seat-lapsed") && listB.status === 200
      && grant.status === 200 && refused(afterGrant, "seat-lapsed") && listed.status === 200 && refused(afterListed, "seat-lapsed") && opened(back);
    return { ok, detail: brief({ told: said(told), listA: said(listA), putA: said(putA), socketAtNotice: shutHow, helloA: said(helloA), colleague: said(listB),
      grantWithout: said(grant), helloAfterGrant: said(afterGrant), grantListingAnother: said(listed), helloAfterListed: said(afterListed), certSince: said(back) }) };
  }
  await leg("s36a", noticeFreedScene, "a valid freed notice ends a directory team's desk session and socket at once and refuses its next hello and publish, a colleague stays; a newer grant naming no one, or naming another key, leaves it refused; a certificate issued since the freeing opens it");
  /* The lead's key named by a notice: its hello and its four acts are refused on a certificate issued before the freeing, on a directory
     team and an ordinary one, and taken on one issued since. */
  async function noticeFreedLeadScene() {
    const w = await team({ seats: true }), inv = await inviteOn(w), same = (pub, t) => grantAt(pub, t, { licence: w.licence, live: t });
    await doorOf(w, [w.licence]);
    const helloBefore = await session(w, w.lead, certFor(w.lead.pub, w.licence, T0, DAY, { lead: true }));
    w.R.clock.now = T0 + HOUR;
    const told = await postFreed(w, freedNoticeOf(w, [{ key: w.lead.pub, at: w.R.clock.now }], w.R.clock.now));
    w.R.clock.now += MIN;
    const early = certFor(w.lead.pub, w.licence, T0, DAY, { lead: true });
    const helloEarly = await session(w, w.lead, early), acts = await leadCalls(w, early, { keep: ["a"], drop: inv.inv, grant: same });
    w.R.clock.now += MIN;
    const since = certFor(w.lead.pub, w.licence, w.R.clock.now, DAY, { lead: true });
    const helloSince = await session(w, w.lead, since), back = await leadCalls(w, since, { keep: ["a"], drop: inv.inv, grant: same });
    const o = await team({}), L = o.licence;
    o.R.clock.now = T0 + MIN;
    await renew(o, grantAt(o.lead.pub, o.R.clock.now, undefined, { fields: { licence: L } }));
    const oBefore = await session(o, o.lead, certFor(o.lead.pub, L, o.R.clock.now, DAY, { lead: true }));
    o.R.clock.now += MIN;
    const oTold = await postFreed(o, freedNoticeOf(o, [{ key: o.lead.pub, at: o.R.clock.now }], o.R.clock.now));
    const oEarly = await session(o, o.lead, certFor(o.lead.pub, L, T0 + MIN, DAY, { lead: true }));
    o.R.clock.now += MIN;
    const oSince = await session(o, o.lead, certFor(o.lead.pub, L, o.R.clock.now, DAY, { lead: true }));
    const ok = opened(helloBefore) && told.status === 200 && refused(helloEarly, "seat-lapsed") && allRefused(acts, "seat-lapsed") && opened(helloSince) && allTaken(back)
      && opened(oBefore) && oTold.status === 200 && refused(oEarly, "seat-lapsed") && opened(oSince);
    return { ok, detail: brief({ helloBefore: said(helloBefore), told: said(told), helloEarly: said(helloEarly), acts: callsSaid(acts), helloSince: said(helloSince), certSince: callsSaid(back),
      ordinary: { before: said(oBefore), told: said(oTold), early: said(oEarly), since: said(oSince) } }) };
  }
  await leg("s36b", noticeFreedLeadScene, "a freed notice naming the lead's key refuses its hello and its devices, invites, door and handover on a certificate issued before the freeing, on a directory team and an ordinary one, and takes them on one issued since");
  /* A notice that must change nothing: forged, stale, for another team, under a delegation that may not grant, from a revoked key, of
     no shape (keys oldest first, none, a store-end's code in their place), or for a person's store; each refused bad-grant with desk a's
     session standing; a good notice naming another key is taken and leaves desk a open. */
  async function noticeFreedRefusedScene() {
    const w = await team({ seats: true }), a = w.desks.a, now = T0 + 5 * MIN, svc = serviceKey();
    prove(w, "a", DAY);
    const sa = await sessionAs(w, "a");
    w.R.clock.now = now;
    const named = [{ key: a.pub, at: now }], two = [{ key: a.pub, at: now - MIN }, { key: hex(32), at: now }];
    w.R.env.REVOKED = revokedText([svc.pub]);
    const tries = {
      forged: await postFreed(w, freedNoticeOf(w, named, now, { forger: keyPair(false) })),
      stale: await postFreed(w, freedNoticeOf(w, [{ key: a.pub, at: now - 10 * MIN }], now - 10 * MIN)),
      rt: await postFreed(w, freedNoticeOf(w, named, now, { rt: hex(16) })),
      mayNot: await postFreed(w, freedNoticeOf(w, named, now, { may: ["licence"] })),
      revoked: await postFreed(w, freedNoticeOf(w, named, now, { signer: svc })),
      oldestFirst: await postFreed(w, freedNoticeOf(w, two, now)),
      none: await postFreed(w, freedNoticeOf(w, [], now)),
      afterIssue: await postFreed(w, freedNoticeOf(w, [{ key: a.pub, at: now + MIN }], now)),
      code: await postFreed(w, freedNoticeOf(w, undefined, now, { omit: ["keys"], fields: { code: "AAAA-BBBB-CCCC" } })),
    };
    const listA = await listWith(w, sa), keptNone = storeOf(w).get("freedNotice") === undefined;
    const other = await postFreed(w, freedNoticeOf(w, [{ key: w.desks.b.pub, at: now }], now));
    const helloA = await sessionAs(w, "a");
    const ok = opened(sa) && Object.values(tries).every(r => refused(r, "bad-grant")) && listA.status === 200 && keptNone && other.status === 200 && opened(helloA);
    const out = {};
    for (const [k, r] of Object.entries(tries)) out[k] = said(r);
    return { ok, detail: brief({ tries: out, listA: said(listA), keptNone, otherKey: said(other), helloA: said(helloA) }) };
  }
  await leg("s36c", noticeFreedRefusedScene, "a freed notice forged, stale, for another team, under a delegation that may not grant, from a revoked key, with its keys oldest first, none, one after its issue, or a code in their place is refused bad-grant and changes nothing; a notice naming another key leaves the desk open");
  /* A repeat and an older notice change nothing: a session opened since the freeing survives the same notice posted again, and a notice
     naming the key from an earlier instant keeps the later one. On a team whose grants name no licence, nothing clears a name before it
     lapses at its instant plus the longest certificate span; past that the desk opens. */
  async function noticeFreedRepeatScene() {
    const w = await team({}), a = w.desks.a, T1 = T0 + 5 * MIN, T2 = T0 + 20 * MIN;
    w.R.clock.now = T2;
    const n2 = freedNoticeOf(w, [{ key: a.pub, at: T2 }], T2), first = await postFreed(w, n2);
    w.R.clock.now += MIN;
    const ordinaryRefused = await session(w, a, certFor(a.pub, hex(16), w.R.clock.now, DAY));
    const older = await postFreed(w, freedNoticeOf(w, [{ key: a.pub, at: T1 }], w.R.clock.now));
    const stillT2 = ((storeOf(w).get("freedNotice") || {}).freed || []).find(x => x.key === a.pub);
    const d = await team({ seats: true }), da = d.desks.a;
    d.R.clock.now = T2;
    const dn = freedNoticeOf(d, [{ key: da.pub, at: T1 }], T2), dFirst = await postFreed(d, dn);
    d.R.clock.now += MIN;
    const dBetween = await session(d, da, certFor(da.pub, d.licence, T1 + MIN, DAY));
    const dLater = await postFreed(d, freedNoticeOf(d, [{ key: da.pub, at: T1 + 2 * MIN }], d.R.clock.now));
    const dLaterHello = await session(d, da, certFor(da.pub, d.licence, T1 + MIN, DAY));
    const dBack = await session(d, da, certFor(da.pub, d.licence, d.R.clock.now, DAY)), dTok = opened(dBack) ? dBack.json.session : "";
    const dOlder = await postFreed(d, freedNoticeOf(d, [{ key: da.pub, at: T1 }], d.R.clock.now));
    const dRepeat = await postFreed(d, dn);
    const dList = await call(d.R, "GET", "/relay/v1/t/" + d.rt + "/since/0", { token: dTok });
    w.R.clock.now = T2 + 30 * DAY + MIN;
    const renewed = await renew(w, grantAt(w.lead.pub, w.R.clock.now));
    const lapsed = await session(w, a, certFor(a.pub, hex(16), w.R.clock.now, DAY));
    const ok = first.status === 200 && refused(ordinaryRefused, "seat-lapsed") && older.status === 200 && !!stillT2 && stillT2.at === T2
      && dFirst.status === 200 && opened(dBetween) && dLater.status === 200 && refused(dLaterHello, "seat-lapsed")
      && opened(dBack) && dOlder.status === 200 && dRepeat.status === 200 && dList.status === 200 && renewed.status === 200 && opened(lapsed);
    return { ok, detail: brief({ first: said(first), ordinaryRefused: said(ordinaryRefused), older: said(older), keptAt: stillT2 ? stillT2.at - T0 : null,
      directory: { first: said(dFirst), certAfterFirst: said(dBetween), later: said(dLater), certBetween: said(dLaterHello), back: said(dBack), older: said(dOlder), repeat: said(dRepeat), list: said(dList) },
      lapsed: said(lapsed) }) };
  }
  await leg("s36d", noticeFreedRepeatScene, "freed notices merge by the later instant: an older notice keeps the later one, a certificate issued between the two stays refused, and a session opened since survives an older notice and a repeat; on a team whose grants name no licence a freed key opens again only once its name lapses, past its instant plus the longest certificate span");
  /* An invitation's session open on the key a notice names, and its socket, end with the notice. */
  async function noticeFreedInviteScene() {
    const w = await team({ seats: true }), j = joiner(w, "j"), early = certFor(j.pub, w.licence, T0, DAY);
    const s = await knockAs(w, j, early), token = opened(s) ? s.json.session : "";
    /* A socket held on the invitation's session, as the hub keeps one, so the notice's close of invitation sockets is proved. */
    const held = w.R.hubs.get(w.rt).accept({ ses: sha(token), key: null, inv: s.json.door });
    const sockId = held.headers.get("x-stand-in-socket");
    const ws = [...w.R.hubs.values()].map(h => h.open.find(x => x.id === sockId)).find(Boolean) || null;
    w.R.clock.now = T0 + 5 * MIN;
    const told = await postFreed(w, freedNoticeOf(w, [{ key: j.pub, at: w.R.clock.now }], w.R.clock.now));
    const shut = !!ws && !!ws.closed && ws.closed.code === 4401, shutHow = ws ? JSON.stringify(ws.closed) : "none";
    const after = await listWith(w, s);
    const ok = opened(s) && !!ws && told.status === 200 && shut && after.status === 401 && !!after.json && after.json.error === "no-hello";
    return { ok, detail: brief({ session: said(s), told: said(told), socket: shutHow, listedAfter: said(after) }) };
  }
  await leg("s36e", noticeFreedInviteScene, "a freed notice naming a key ends the invitation session open on it and closes that session's socket at once");

  /* ---- A LEAD REMOVED: the notice's `removed` keeps the key that leads the team refused past the longest certificate span, day 31 here,
     where every other freeing's name has lapsed. ---- */
  const DAY31 = 31 * DAY;
  /* A team of licence `lic` working well past day 31, its lead's key K, and K named an hour in: removed where `gone`, else freed only. A relay
     that does not take the field is told without it, as the service tells it. */
  const leadNamed = async (kind, gone) => {
    const until = T0 + 45 * DAY, w = await team(kind === "entra" ? { seats: true, until } : { until });
    if (kind !== "entra") await renew(w, grantAt(w.lead.pub, T0, undefined, { fields: { licence: w.licence, until } }));
    w.grant = (pub, t, lic) => kind === "entra" && !lic ? grantAt(pub, t, { licence: w.licence, live: t }) : ordinaryGrant(pub, t, lic || w.licence);
    w.R.clock.now = T0 + HOUR;
    const at = w.namedAt = w.R.clock.now;
    if (gone) w.told = await postFreed(w, freedNoticeOf(w, [{ key: w.lead.pub, at, removed: at }], at));
    if (!gone || w.told.status !== 200) w.plain = await postFreed(w, freedNoticeOf(w, [{ key: w.lead.pub, at }], at));
    return w;
  };
  const postGrant = (w, grant, seat) => call(w.R, "POST", "/relay/v1/t/" + w.rt + "/grant", { json: Object.assign({ grant }, seat ? { seat } : {}) });
  const leadCert = (w, lic, key) => certFor((key || w.lead).pub, lic || w.licence, w.R.clock.now, DAY, { lead: true });
  const licOf = w => (storeOf(w).get("seats") || {}).licence || licenceRow(w);
  const freedRowOf = (w, key) => ((storeOf(w).get("freedNotice") || {}).freed || []).find(x => x.key === (key || w.lead).pub);
  async function removedOtherLicenceScene() {
    const out = {}, okOf = [];
    for (const kind of ["ordinary", "entra"]) {
      const w = await leadNamed(kind, true), theirs = hex(16);
      w.R.clock.now = T0 + DAY31;
      const until = (storeOf(w).get("team") || {}).until;
      const moved = await postGrant(w, w.grant(w.lead.pub, w.R.clock.now, theirs), leadCert(w, theirs));
      const again = await createBy(w, w.lead, w.grant(w.lead.pub, w.R.clock.now, theirs), leadCert(w, theirs));
      const licence = licOf(w) === w.licence, sameEnd = (storeOf(w).get("team") || {}).until === until;
      const hello = await session(w, w.lead, leadCert(w, theirs)), member = await session(w, w.desks.a, certFor(w.desks.a.pub, w.licence, w.R.clock.now, DAY));
      const next = await handTo(w, (pub, t) => w.grant(pub, t), leadCert(w, null, { pub: hex(32) }));
      const heir = keyPair(false), t = w.R.clock.now;
      const handed = await call(w.R, "POST", "/relay/v1/t/" + w.rt + "/lead", { json: { to: { keyId: heir.keyId, pub: heir.pub }, t, seat: leadCert(w, null, heir),
        sig: signHex(w.lead, C.leadBytes(w.rt, heir.keyId, heir.pub, t)), grant: w.grant(heir.pub, t) } });
      const leads = await session(w, heir, leadCert(w, null, heir));
      out[kind] = { told: said(w.told), otherLicence: said(moved), create: said(again), licenceKept: licence, endKept: sameEnd, theirHello: said(hello), member: said(member), noHeir: said(next), newLeader: said(handed), newLeaderOpens: said(leads) };
      okOf.push(w.told.status === 200 && refused(moved, "bad-grant") && refused(again, "bad-grant") && licence && sameEnd && refused(hello, "seat-lapsed") && opened(member)
        && next.status !== 200 && handed.status === 200 && opened(leads));
    }
    return { ok: okOf.every(Boolean), detail: brief(out) };
  }
  await leg("s36f", removedOtherLicenceScene, "a removed lead with another paid licence, on day 31, ordinary and Entra: their grant and create are refused bad-grant, the team keeps its licence and its end, their hello is refused, a member's desk opens and the new leader is handed the team and opens it");
  async function removedRenewScene() {
    const out = {}, okOf = [];
    for (const kind of ["ordinary", "entra"]) {
      const w = await leadNamed(kind, true);
      w.R.clock.now = T0 + DAY31;
      const before = dumpOf(w), now = w.R.clock.now;
      const bare = await postGrant(w, w.grant(w.lead.pub, now)), desk = await postGrant(w, w.grant(w.lead.pub, now), certFor(w.lead.pub, w.licence, now, DAY));
      const acts = await leadCalls(w, certFor(w.lead.pub, w.licence, now, DAY), { keep: ["a"], drop: hex(16), grant: (pub, t) => w.grant(pub, t) });
      out[kind] = { told: said(w.told), noSeat: said(bare), agentSeat: said(desk), acts: callsSaid(acts), unchanged: dumpOf(w) === before };
      okOf.push(w.told.status === 200 && refused(bare, "bad-grant") && refused(desk, "bad-grant") && allRefused(acts, "seat-lapsed") && dumpOf(w) === before);
    }
    return { ok: okOf.every(Boolean), detail: brief(out) };
  }
  await leg("s36g", removedRenewScene, "a removed lead who keeps a seat on the same licence, on day 31, ordinary and Entra: a renewal with no certificate or an agent's is refused bad-grant and their signed calls seat-lapsed, the store unchanged");
  /* An ordinary freeing (a sign-out) lapses, so its owner's new licence is taken on day 31; one that follows a removal lifts nothing of it. */
  async function signedOutNewLicenceScene() {
    const w = await leadNamed("ordinary", false), theirs = hex(16);
    w.R.clock.now = T0 + 20 * DAY;
    const early = await postGrant(w, w.grant(w.lead.pub, w.R.clock.now, theirs), leadCert(w, theirs));
    w.R.clock.now = T0 + DAY31;
    const taken = await postGrant(w, w.grant(w.lead.pub, w.R.clock.now, theirs), leadCert(w, theirs)), moved = licOf(w) === theirs;
    const opens = await session(w, w.lead, leadCert(w, theirs));
    const r = await leadNamed("ordinary", true);
    r.R.clock.now = T0 + DAY;
    const out = await postFreed(r, freedNoticeOf(r, [{ key: r.lead.pub, at: r.R.clock.now }], r.R.clock.now));
    r.R.clock.now = T0 + DAY + DAY31;
    const still = await postGrant(r, r.grant(r.lead.pub, r.R.clock.now, theirs), leadCert(r, theirs));
    const ok = w.plain.status === 200 && refused(early, "bad-grant") && taken.status === 200 && moved && opened(opens) && r.told.status === 200 && out.status === 200
      && refused(still, "bad-grant") && licOf(r) === r.licence;
    return { ok, detail: brief({ told: said(w.plain), day20: said(early), day31: said(taken), moved, opens: said(opens), removedThenOut: said(out), stillRefused: said(still) }) };
  }
  await leg("s36h", signedOutNewLicenceScene, "a lead's key freed by a sign-out alone: a new licence's grant is refused on day 20 and taken on day 31, and its lead opens the team; a sign-out after a removal leaves the removal standing");
  /* THE ROLE GIVEN BACK: the later leader's certificate opens the team, and ends the removal for good, whatever repeats it. */
  async function roleBackScene() {
    const out = {}, okOf = [];
    for (const kind of ["ordinary", "entra"]) {
      const w = await leadNamed(kind, true);
      w.R.clock.now = T0 + DAY31;
      const now = w.R.clock.now, before = await session(w, w.lead, certFor(w.lead.pub, w.licence, now, DAY));
      const renewed = await postGrant(w, w.grant(w.lead.pub, now), leadCert(w)), opens = await session(w, w.lead, leadCert(w));
      const again = await postFreed(w, freedNoticeOf(w, [{ key: w.lead.pub, at: w.namedAt, removed: w.namedAt }], now)), acts = await session(w, w.lead, leadCert(w));
      /* Their next grant carries no certificate, and is taken as any lead's. */
      w.R.clock.now += MIN;
      const bare = await postGrant(w, w.grant(w.lead.pub, w.R.clock.now));
      /* A second removal stands as the first did. */
      const t2 = w.R.clock.now, second = await postFreed(w, freedNoticeOf(w, [{ key: w.lead.pub, at: t2, removed: t2 }], t2));
      w.R.clock.now = t2 + DAY31;
      const shut = await postGrant(w, w.grant(w.lead.pub, w.R.clock.now, hex(16)));
      out[kind] = { agentHello: said(before), renewed: said(renewed), opens: said(opens), repeat: said(again), opensAfter: said(acts), noCertificate: said(bare), second: said(second), shut: said(shut) };
      okOf.push(w.told.status === 200 && refused(before, "seat-lapsed") && renewed.status === 200 && opened(opens) && again.status === 200 && opened(acts) && bare.status === 200
        && second.status === 200 && refused(shut, "bad-grant") && licOf(w) === w.licence);
    }
    return { ok: okOf.every(Boolean), detail: brief(out) };
  }
  await leg("s36i", roleBackScene, "the role given back on the same licence, on day 31, ordinary and Entra: a leader's certificate issued since is taken at the grant route and the hello and ends the removal, which the same notice repeated does not bring back; a second removal stands again");
  /* A HANDOVER ENDS IT: the new leader renews with no certificate, and the removed key's row is no longer the team's lead's, so it goes. */
  async function removedHandoverScene() {
    const w = await leadNamed("ordinary", true), heir = keyPair(false);
    w.R.clock.now = T0 + DAY31;
    const t = w.R.clock.now, handed = await call(w.R, "POST", "/relay/v1/t/" + w.rt + "/lead", { json: { to: { keyId: heir.keyId, pub: heir.pub }, t, seat: leadCert(w, null, heir),
      sig: signHex(w.lead, C.leadBytes(w.rt, heir.keyId, heir.pub, t)), grant: w.grant(heir.pub, t) } });
    const gone = freedRowOf(w) === undefined;
    w.R.clock.now += MIN;
    const renewed = await postGrant(w, w.grant(heir.pub, w.R.clock.now)), old = await postGrant(w, w.grant(w.lead.pub, w.R.clock.now, hex(16)));
    const ok = w.told.status === 200 && handed.status === 200 && gone && renewed.status === 200 && refused(old, "bad-grant");
    return { ok, detail: brief({ told: said(w.told), handed: said(handed), rowGone: gone, newLeaderRenews: said(renewed), oldLead: said(old) }) };
  }
  await leg("s36j", removedHandoverScene, "a handover on day 31 ends a removal: the new leader renews with no certificate, the removed key's row is gone and its grant refused");
  /* THE STORE IS BOUNDED, and the removal is the last thing it forgets: FREED_MAX later names, a notice's worth at a time. */
  async function removedFullScene() {
    const w = await leadNamed("ordinary", true), per = 20;
    let taken = 0;
    for (let i = 0; i < C.FREED_MAX; i += per) {
      w.R.clock.now += 1000;
      const at = w.R.clock.now;
      if ((await postFreed(w, freedNoticeOf(w, Array.from({ length: per }, () => ({ key: hex(32), at })), at))).status === 200) taken++;
    }
    const rows = (storeOf(w).get("freedNotice") || {}).freed || [], kept = rows.length, row = freedRowOf(w);
    w.R.clock.now = T0 + DAY31;
    const shut = await postGrant(w, w.grant(w.lead.pub, w.R.clock.now, hex(16)));
    w.R.clock.now += DAY;
    const at = w.R.clock.now, one = await postFreed(w, freedNoticeOf(w, [{ key: hex(32), at }], at)), left = ((storeOf(w).get("freedNotice") || {}).freed || []).length;
    const ok = w.told.status === 200 && taken === C.FREED_MAX / per && kept === C.FREED_MAX && !!row && refused(shut, "bad-grant") && one.status === 200 && left === 2 && !!freedRowOf(w);
    return { ok, detail: brief({ told: said(w.told), notices: taken, kept, removalKept: !!row, day31: said(shut), afterLapse: left }) };
  }
  await leg("s36k", removedFullScene, "a store filled with FREED_MAX later names holds no more than that and keeps the lead's removal, which outlives them all once they lapse");
  /* NOTHING OF IT OUTLIVES THE TEAM: ended by the service, or swept by the clock, no row names the removed lead, whose key makes the id
     again by neither; the id of a team whose lead was not removed is still its lead's to make again. */
  async function removedGoneScene() {
    const e = await leadNamed("ordinary", true), t = e.R.clock.now + MIN;
    e.R.clock.now = t;
    const had = !!freedRowOf(e), via = K.delegationFor(t, { fields: { may: ["licence", "relay-grant"] } });
    const n = { kind: "etiuda-service-notice", format: 1, what: "team-end", rt: e.rt, issued: t, via, sig: { alg: "ed25519", keyId: K.DELEGATE.id, value: "" } };
    n.sig.value = signHex(K.DELEGATE, C.noticeBytes(n));
    const ended = await postFreed(e, n), afterEnd = dumpOf(e);
    const s = await leadNamed("ordinary", true), hadToo = !!freedRowOf(s), o = await leadNamed("ordinary", false);
    const sweep = async w => { w.R.clock.now = T0 + 45 * DAY + 91 * DAY; return session(w, w.desks.a, certFor(w.desks.a.pub, w.licence, w.R.clock.now, DAY)); };
    const again = w => call(w.R, "POST", "/relay/v1/teams", { json: K.createBody(w.rt, w.lead, w.R.clock.now, b => signHex(w.lead, b)) });
    const call1 = await sweep(s), rows = storeOf(s).dump().map(([k]) => k).sort().join(), afterSweep = dumpOf(s), remade = await again(s);
    await sweep(o);
    const mark = storeOf(o).get("swept") === o.lead.pub, theirs = await again(o);
    const ok = had && hadToo && ended.status === 200 && afterEnd.indexOf(e.lead.pub) < 0 && storeOf(e).get("freedNotice") === undefined
      && refused(call1, "not-enrolled") && storeOf(s).get("freedNotice") === undefined && storeOf(s).get("team") === undefined
      && afterSweep.indexOf(s.lead.pub) < 0 && refused(remade, "swept-other-lead") && mark && theirs.status === 200;
    return { ok, detail: brief({ had, ended: said(ended), afterEnd, sweptCall: said(call1), sweptRows: rows, keyLeft: afterSweep.indexOf(s.lead.pub) >= 0, remade: said(remade), notRemoved: mark + " " + said(theirs) }) };
  }
  await leg("s36l", removedGoneScene, "a removal goes with its team: ended by the service or swept by the clock, nothing left names the key, and it makes the id again no more, as a lead not removed may");
  /* THE ROLE GIVEN BACK ON THE LICENCE THAT REPLACED THE TEAM'S: the relay still holds the old one, so no certificate reaches it; the service's `back`
     does, inside the thirty days and past them, over a name a grant carried too. Beside it, the same without it. */
  async function roleBackElsewhereScene() {
    const out = {}, okOf = [];
    for (const kind of ["ordinary", "entra"]) for (const days of [1, 31]) for (const given of [true, false]) {
      const w = await leadNamed(kind, true), theirs = hex(16), key = w.lead.pub, at = w.namedAt;
      /* The member's grant of the old licence names the key as well. */
      const named = await postGrant(w, kind === "entra" ? grantAt(key, at, { licence: w.licence, live: at, freed: [{ key, at }] })
        : grantAt(key, at, undefined, { fields: { licence: w.licence, until: T0 + 45 * DAY, freed: [{ key, at }] } }), certFor(key, w.licence, at, DAY, { lead: true }));
      w.R.clock.now = T0 + days * DAY;
      const now = w.R.clock.now, told = given ? await postFreed(w, freedNoticeOf(w, [{ key, at: now, back: now }], now)) : { status: 200 };
      w.R.clock.now = now + MIN;
      const next = kind === "entra" ? grantAt(key, w.R.clock.now, { licence: theirs, live: w.R.clock.now }) : w.grant(key, w.R.clock.now, theirs);
      const moved = await postGrant(w, next, leadCert(w, theirs)), opens = await session(w, w.lead, leadCert(w, theirs));
      const taken = licOf(w) === theirs || (storeOf(w).get("teamLicence") || {}).licence === theirs;
      out[kind + days + (given ? "" : "not")] = [said(named), said(told), said(moved), said(opens), taken].join();
      okOf.push(told.status === 200 && (given ? moved.status === 200 && opened(opens) && taken : refused(moved, "bad-grant") && refused(opens, "seat-lapsed") && !taken));
    }
    return { ok: okOf.every(Boolean), detail: brief(out) };
  }
  await leg("s36n", roleBackElsewhereScene, "a role given back on the licence that replaced the team's, the same day and on day 31, ordinary and Entra: told so, the relay takes the lead's grant of the new licence and opens to them; not told, it stays refused");
  /* A CERTIFICATE FROM BEFORE STAYS REFUSED: the key is on every computer of its person, one signed out of or stolen among them, with what it was given then. */
  async function backStaleScene() {
    const out = {}, okOf = [];
    for (const how of ["signedOut", "removed"]) {
      const w = await leadNamed("ordinary", how === "removed"), key = w.lead.pub, theirs = hex(16), early = w.namedAt - MIN;
      const stolen = certFor(key, w.licence, early, DAY, { lead: true }), stolenOther = certFor(key, theirs, early, DAY, { lead: true });
      w.R.clock.now = w.namedAt + HOUR;
      const now = w.R.clock.now, between = certFor(key, theirs, now - MIN, DAY, { lead: true });
      const told = await postFreed(w, freedNoticeOf(w, [{ key, at: now, back: now }], now)), tries = [await session(w, w.lead, stolen), await postGrant(w, w.grant(key, now, theirs), stolenOther),
        await postGrant(w, w.grant(key, now, theirs), between), await postGrant(w, w.grant(key, now, theirs))];
      const good = await postGrant(w, w.grant(key, now, theirs), leadCert(w, theirs)), opens = await session(w, w.lead, leadCert(w, theirs));
      out[how] = [said(told)].concat(tries.map(said), [said(good), said(opens)]).join();
      okOf.push(told.status === 200 && refused(tries[0], "seat-lapsed") && tries.slice(1).every(r => refused(r, "bad-grant")) && good.status === 200 && opened(opens));
    }
    return { ok: okOf.every(Boolean), detail: brief(out) };
  }
  await leg("s36p", backStaleScene, "a role given back, after a sign-out or a removal, is taken up by a certificate issued since alone: one from before the key was named or from between, on either licence, and a grant with none, stay refused");
  /* EITHER ORDER ENDS ALIKE: of a removal and a role given back the later stands, however late the earlier arrives, and a sign-out after both names the key as any freeing. */
  async function backOrderScene() {
    const shut = async w => refused(await postGrant(w, w.grant(w.lead.pub, w.R.clock.now, hex(16)), leadCert(w, hex(16))), "bad-grant"), out = {};
    const run = async (name, entries, later) => {
      const w = await leadNamed("ordinary", false), key = w.lead.pub, t = w.namedAt + HOUR;
      w.R.clock.now = t + HOUR;
      const said2 = [];
      for (const [mark, off] of entries) said2.push((await postFreed(w, freedNoticeOf(w, [Object.assign({ key, at: t + off }, mark ? { [mark]: t + off } : {})], w.R.clock.now))).status);
      w.R.clock.now = t + HOUR + (later || 0);
      out[name] = said2.join() + " " + await shut(w);
    };
    await run("removedThenBack", [["removed", 0], ["back", 1]]);
    await run("backThenRemovedLate", [["back", 1], ["removed", 0]]);
    await run("removedAfterBack", [["back", 0], ["removed", 1]], DAY31);
    await run("backLateAfterRemoval", [["removed", 1], ["back", 0]], DAY31);
    await run("signedOutAfterBack", [["removed", 0], ["back", 1], [null, 2]]);
    await run("signedOutAfterBackLapses", [["removed", 0], ["back", 1], [null, 2]], DAY31);
    /* Told a month late, once the relay is back: past the span and still heard. */
    const L = await leadNamed("ordinary", true), kl = L.lead.pub, b = L.namedAt + HOUR;
    L.R.clock.now = b + 40 * DAY;
    const lateTold = await postFreed(L, freedNoticeOf(L, [{ key: kl, at: b, back: b }], L.R.clock.now));
    out.toldLate = lateTold.status + " " + await shut(L);
    /* A session the leader holds is left as it is by it. */
    const S = await leadNamed("ordinary", true);
    S.R.clock.now += MIN;
    const held = await session(S, S.lead, leadCert(S)), at2 = S.R.clock.now;
    const backTold = await postFreed(S, freedNoticeOf(S, [{ key: S.lead.pub, at: at2, back: at2 }], at2)), still = await listWith(S, held);
    out.sessionKept = [said(held), said(backTold), still.status].join();
    const want = { removedThenBack: "200,200 false", backThenRemovedLate: "200,200 false", removedAfterBack: "200,200 true", backLateAfterRemoval: "200,200 true",
      signedOutAfterBack: "200,200,200 true", signedOutAfterBackLapses: "200,200,200 false", toldLate: "200 false" };
    return { ok: Object.keys(want).every(k => out[k] === want[k]) && opened(held) && still.status === 200, detail: brief(out) };
  }
  await leg("s36o", backOrderScene, "of a removal and a role given back the later stands in either order of arrival, one told a month late included; a sign-out after both names the key for its thirty days, and a session open is not ended by it");
  /* The field judged: an instant no later than the entry's own; beside it nothing else, and never in a grant's list. */
  async function removedShapeScene() {
    const w = await leadNamed("ordinary", false), now = w.R.clock.now, key = w.lead.pub, before = dumpOf(w), grants = o => C.grantWhy(grantAt(key, now, undefined, { fields: { licence: w.licence, freed: [o] } }), key, now, K.ROOTS);
    const tries = {};
    for (const [name, removed] of [["later", now + 1], ["zero", 0], ["true", true], ["text", String(now)], ["null", null]]) tries[name] = await postFreed(w, freedNoticeOf(w, [{ key, at: now, removed }], now));
    tries.other = await postFreed(w, freedNoticeOf(w, [{ key, at: now, removed: now, why: "left" }], now));
    tries.both = await postFreed(w, freedNoticeOf(w, [{ key, at: now, removed: now, back: now }], now));
    tries.backLater = await postFreed(w, freedNoticeOf(w, [{ key, at: now, back: now + 1 }], now));
    const unchanged = dumpOf(w) === before, inGrant = grants({ key, at: now, removed: now }) === "shape" && grants({ key, at: now, back: now }) === "shape" ? "shape" : "taken", good = await postFreed(w, freedNoticeOf(w, [{ key, at: now, removed: now }], now));
    const full = C.noticeWhy(freedNoticeOf(w, Array.from({ length: 20 }, () => ({ key: hex(32), at: now, removed: now })), now), w.rt, now, K.ROOTS);
    const out = {};
    for (const [k, r] of Object.entries(tries)) out[k] = said(r);
    const ok = Object.values(tries).every(r => refused(r, "bad-grant")) && unchanged && inGrant === "shape" && good.status === 200 && full === null;
    return { ok, detail: brief({ tries: out, unchanged, inGrant, good: said(good), twenty: full }) };
  }
  await leg("s36m", removedShapeScene, "a notice's removed or back that is no instant, or later than its entry's own, or both on one entry, is refused bad-grant and changes nothing, a grant's list takes none, and twenty removals fit one notice");

  /* ---- THE MOVE OF THE MEMBERS: the move door the service hands a desk beside its certificate, and the team-end notice. ---- */
  const moveOf = (cert, o) => {
    const opts = o || {}, signer = opts.signer || K.DELEGATE, lead = opts.lead || keyPair(false), rt = opts.rt || hex(16);
    const m = Object.assign({ kind: "etiuda-move-door", format: 1, move: hex(16), cert: cert.sig.value, from: opts.from || hex(16), team: "t-" + hex(8), rt,
      url: "https://etiuda.dev/relay/v1", keyId: "studio-" + sha(Buffer.from(lead.pub, "hex")).slice(0, 16), lead: lead.pub, box: hex(32), handUp: false, issued: cert.issued }, opts.fields || {});
    for (const k of opts.omit || []) delete m[k];
    m.sig = { alg: "ed25519", keyId: signer.id, value: "" };
    m.sig.value = signHex(opts.forger || signer, C.moveBytes(m));
    return m;
  };
  /* The move door judged as the relay and the desk judge it: a good one beside its certificate holds, for its team or any; each other
     answer names its fault. */
  async function moveDoorScene() {
    const desk = keyPair(true), L = hex(16), cert = certFor(desk.pub, L, T0, DAY), later = certFor(desk.pub, L, T0 + HOUR, DAY), svc = serviceKey();
    const good = moveOf(cert), rt = good.rt;
    const why = {
      good: C.moveWhy(good, cert, rt), anyTeam: C.moveWhy(good, cert, undefined), bytes: C.moveBytes(good).toString("utf8").startsWith("etiuda-move-door\n{"),
      laterCert: C.moveWhy(good, later, rt), otherTeam: C.moveWhy(good, cert, hex(16)),
      forged: C.moveWhy(moveOf(cert, { forger: keyPair(false), rt }), cert, rt),
      otherSigner: C.moveWhy(moveOf(cert, { signer: svc, rt }), cert, rt),
      sameTeam: C.moveWhy(moveOf(cert, { rt, from: rt }), cert, rt),
      keyId: C.moveWhy(moveOf(cert, { rt, fields: { keyId: "studio-" + hex(8) } }), cert, rt),
      kind: C.moveWhy(moveOf(cert, { rt, fields: { kind: "etiuda-door" } }), cert, rt),
      noHandUp: C.moveWhy(moveOf(cert, { rt, omit: ["handUp"] }), cert, rt),
      extra: C.moveWhy(moveOf(cert, { rt, fields: { until: T0 + DAY } }), cert, rt),
      team: C.moveWhy(moveOf(cert, { rt, fields: { team: "team-1" } }), cert, rt),
    };
    const want = { good: null, anyTeam: null, bytes: true, laterCert: "cert", otherTeam: "rt", forged: "signature", otherSigner: "via-key", sameTeam: "from",
      keyId: "key-id", kind: "kind", noHandUp: "shape", extra: "shape", team: "shape" };
    const ok = Object.keys(want).every(k => why[k] === want[k]);
    return { ok, detail: brief(why) };
  }
  await leg("s37a", moveDoorScene, "a move door holds beside the certificate it is bound to, for its team; one beside a later certificate, for another team, forged, signed by another service key, leaving the team it joins, with a key id not its lead's, of another kind, or of another shape is refused by name");
  /* The team-end notice's fields: the relay's kind, team, time and delegation, nothing else. */
  async function teamEndShapeScene() {
    const rt = hex(16), now = T0 + HOUR;
    const endOf = o => {
      const opts = o || {}, signer = K.DELEGATE;
      const n = Object.assign({ kind: "etiuda-service-notice", format: 1, what: "team-end", rt, issued: opts.issued || now, via: K.delegationFor(opts.issued || now, { fields: { may: ["licence", "relay-grant"] } }) }, opts.fields || {});
      n.sig = { alg: "ed25519", keyId: signer.id, value: "" };
      n.sig.value = signHex(opts.forger || signer, C.noticeBytes(n));
      return n;
    };
    const why = {
      good: C.noticeWhy(endOf(), rt, now, K.ROOTS, []), keys: C.noticeWhy(endOf({ fields: { keys: [{ key: hex(32), at: now }] } }), rt, now, K.ROOTS, []),
      code: C.noticeWhy(endOf({ fields: { code: "AAAA-BBBB-CCCC" } }), rt, now, K.ROOTS, []), otherTeam: C.noticeWhy(endOf(), hex(16), now, K.ROOTS, []),
      stale: C.noticeWhy(endOf({ issued: now - 10 * MIN }), rt, now, K.ROOTS, []), forged: C.noticeWhy(endOf({ forger: keyPair(false) }), rt, now, K.ROOTS, []),
    };
    const want = { good: null, keys: "shape", code: "shape", otherTeam: "rt", stale: "stale", forged: "signature" };
    return { ok: Object.keys(want).every(k => why[k] === want[k]), detail: brief(why) };
  }
  const teamEndOf = (w, issued, o) => {
    const opts = o || {}, signer = opts.signer || K.DELEGATE;
    const via = K.delegationFor(issued, { fields: Object.assign({ may: opts.may || ["licence", "relay-grant"] }, opts.signer ? { key: { id: signer.id, pub: signer.pub } } : {}) });
    const n = { kind: "etiuda-service-notice", format: 1, what: "team-end", rt: opts.rt || w.rt, issued, via };
    n.sig = { alg: "ed25519", keyId: signer.id, value: "" };
    n.sig.value = signHex(opts.forger || signer, C.noticeBytes(n));
    return n;
  };
  /* A team-end ends the team for every key on it at once: the lead's and a desk's sessions and sockets, their next hellos, and the id,
     which its lead cannot make again; a repeat finds no team and changes nothing. */
  async function teamEndScene() {
    const w = await team({}), a = w.desks.a;
    prove(w, "a", DAY);
    const sa = await sessionAs(w, "a"), sl = await session(w, w.lead), tokA = opened(sa) ? sa.json.session : "";
    const up = await W.fetch(new Request("https://relay.test/relay/v1/t/" + w.rt + "/socket", { method: "GET", headers: { authorization: "Bearer " + tokA, upgrade: "websocket" } }), w.R.env);
    const sockId = up.headers.get("x-stand-in-socket");
    const ws = [...w.R.hubs.values()].map(h => h.open.find(x => x.id === sockId)).find(Boolean) || null;
    w.R.clock.now = T0 + 5 * MIN;
    const n = teamEndOf(w, w.R.clock.now), told = await postFreed(w, n);
    const shut = !!ws && !!ws.closed, listA = await listWith(w, sa), helloA = await sessionAs(w, "a"), helloLead = await session(w, w.lead);
    const remake = await call(w.R, "POST", "/relay/v1/teams", { json: K.createBody(w.rt, w.lead, w.R.clock.now, b => signHex(w.lead, b)) });
    const repeat = await postFreed(w, n), mark = storeOf(w).get("swept");
    const ok = opened(sa) && opened(sl) && told.status === 200 && shut && listA.status === 401 && refused(helloA, "not-enrolled") && refused(helloLead, "not-enrolled")
      && refused(remake, "swept-other-lead") && refused(repeat, "not-enrolled") && mark === "ended";
    return { ok, detail: brief({ desk: said(sa), lead: said(sl), told: said(told), socket: ws ? JSON.stringify(ws.closed) : "none", listA: said(listA), helloA: said(helloA),
      helloLead: said(helloLead), remake: said(remake), repeat: said(repeat), mark }) };
  }
  await leg("s37c", teamEndScene, "a team-end ends a team at once for its lead and its desks, sessions and sockets alike, refuses their next hellos, and its id is never made again; a repeat changes nothing");
  /* A team-end that must change nothing: forged, stale, for another team, under a delegation that may not grant, or from a revoked key;
     each refused bad-grant with the team, its lead's session and its desk's standing. */
  async function teamEndRefusedScene() {
    const w = await team({}), now = T0 + 5 * MIN, svc = serviceKey();
    prove(w, "a", DAY);
    const sa = await sessionAs(w, "a");
    w.R.clock.now = now;
    w.R.env.REVOKED = revokedText([svc.pub]);
    const tries = {
      forged: await postFreed(w, teamEndOf(w, now, { forger: keyPair(false) })), stale: await postFreed(w, teamEndOf(w, now - 10 * MIN)),
      rt: await postFreed(w, teamEndOf(w, now, { rt: hex(16) })), mayNot: await postFreed(w, teamEndOf(w, now, { may: ["licence"] })),
      revoked: await postFreed(w, teamEndOf(w, now, { signer: svc })),
    };
    const listA = await listWith(w, sa), helloA = await sessionAs(w, "a"), lead = await session(w, w.lead), row = storeOf(w).get("team");
    const ok = opened(sa) && Object.values(tries).every(r => refused(r, "bad-grant")) && listA.status === 200 && opened(helloA) && opened(lead)
      && !!row && row.ended === undefined;
    const out = {};
    for (const [k, r] of Object.entries(tries)) out[k] = said(r);
    return { ok, detail: brief({ tries: out, listA: said(listA), helloA: said(helloA), lead: said(lead), ended: row ? row.ended : "no team" }) };
  }
  await leg("s37d", teamEndRefusedScene, "a team-end forged, stale, for another team, under a delegation that may not grant, or from a revoked key is refused bad-grant and the team stands");
  /* A move's knocks: on a team whose door names no licence, desks each carrying a move door for this team knock from one address,
     more than the door's live, hourly, unsent and address caps would take, and every one opens a request; an ordinary knock then opens as
     the door's own caps allow; a move door for another team, beside another certificate or forged is a stranger's knock. */
  async function moveKnockScene() {
    const w = await team({}), L = w.licence, many = C.DOOR_LIVE_MAX + 6;
    const knockMove = async (key, cert, move, from) => {
      const box = key.box || (key.box = hex(32)), ch = await call(w.R, "POST", "/relay/v1/t/" + w.rt + "/hello", { json: {} });
      return call(w.R, "POST", "/relay/v1/t/" + w.rt + "/session", { json: Object.assign({ challenge: ch.json.challenge, door: cert, key: key.keyId, pub: key.pub, box,
        sig: signHex(key, C.doorHelloBytes(w.rt, ch.json.challenge, key.keyId, box)) }, move ? { move } : {}), from });
    };
    let moved = 0;
    for (let i = 0; i < many; i++) {
      const k = keyPair(true), cert = certFor(k.pub, L, w.R.clock.now, DAY);
      if (opened(await knockMove(k, cert, moveOf(cert, { rt: w.rt }), "203.0.113.9"))) moved++;
    }
    const rows = storeOf(w).list("inv:").filter(([, v]) => v && v.move === true).length;
    const s = keyPair(true), sc = certFor(s.pub, L, w.R.clock.now, DAY), closed = await knockMove(s, sc, null, "203.0.113.9");
    await doorOf(w, [L]);
    const ordinary = await knockMove(s, sc, null, "203.0.113.9");
    const x = keyPair(true), xc = certFor(x.pub, L, w.R.clock.now, DAY), other = certFor(x.pub, L, w.R.clock.now - MIN, DAY);
    const wrong = {
      otherTeam: await knockMove(x, xc, moveOf(xc, { rt: hex(16) })), otherCert: await knockMove(x, xc, moveOf(other, { rt: w.rt })),
      forged: await knockMove(x, xc, moveOf(xc, { rt: w.rt, forger: keyPair(false) })),
    };
    const stamps = (storeOf(w).get("doorAt") || []).length;
    const ok = moved === many && rows === many && refused(closed, "not-enrolled") && opened(ordinary) && stamps === 1
      && Object.values(wrong).every(r => refused(r, "not-enrolled"));
    return { ok, detail: brief({ many, moved, rows, closedDoor: said(closed), ordinary: said(ordinary), stamps, wrong: Object.fromEntries(Object.entries(wrong).map(([k, r]) => [k, said(r)])) }) };
  }
  await leg("s37e", moveKnockScene, "desks carrying a move door for this team open requests at a door that names no licence, past the door's live, hourly, unsent and address caps, and an ordinary knock still opens under the door's own caps; a move door for another team, beside another certificate or forged is a stranger's knock");
  /* A move's requests are counted apart: once the moves' own cap is full a further move knock is refused, and ordinary knocks meet the door's
     caps as though no move were held. */
  async function moveCapScene() {
    const w = await team({}), L = w.licence;
    await renew(w, grantAt(w.lead.pub, w.R.clock.now, undefined, { fields: { licence: L } }));
    await doorOf(w, [L]);
    const st = storeOf(w), now = w.R.clock.now;
    st.atomic(() => { for (let i = 0; i < C.DOOR_LIVE_MAX; i++) st.put("inv:" + hex(16), { door: true, spent: true, spentAt: now, uploaded: true, fails: 0, key: "k-" + hex(8), pub: hex(32), box: hex(32), person: hex(16), at: now, ord: i + 1, move: true }); });
    const knock = async (key, cert, move) => {
      const box = key.box || (key.box = hex(32)), ch = await call(w.R, "POST", "/relay/v1/t/" + w.rt + "/hello", { json: {} });
      return call(w.R, "POST", "/relay/v1/t/" + w.rt + "/session", { json: Object.assign({ challenge: ch.json.challenge, door: cert, key: key.keyId, pub: key.pub, box,
        sig: signHex(key, C.doorHelloBytes(w.rt, ch.json.challenge, key.keyId, box)) }, move ? { move } : {}) });
    };
    const o = keyPair(true), ordinary = await knock(o, certFor(o.pub, L, now, DAY));
    const m = keyPair(true), mc = certFor(m.pub, L, now, DAY), moveUnder = await knock(m, mc, moveOf(mc, { rt: w.rt }));
    st.atomic(() => { for (let i = 0; i < C.DOOR_MOVE_LIVE_MAX; i++) st.put("inv:" + hex(16), { door: true, spent: true, spentAt: now, uploaded: true, fails: 0, key: "k-" + hex(8), pub: hex(32), box: hex(32), person: hex(16), at: now, ord: 100 + i, move: true }); });
    const f = keyPair(true), fc = certFor(f.pub, L, now, DAY), moveFull = await knock(f, fc, moveOf(fc, { rt: w.rt }));
    /* One person's desks: three moves held, a fourth refused, as the door holds one person's requests. */
    const p = await team({}), pst = storeOf(p), person = hex(32), mine = [];
    await renew(p, grantAt(p.lead.pub, p.R.clock.now, undefined, { fields: { licence: L } }));
    for (let i = 0; i < C.DOOR_PER_PERSON + 1; i++) {
      const k = keyPair(true), kc = certFor(k.pub, L, now, DAY, { person }), box = hex(32), ch = await call(p.R, "POST", "/relay/v1/t/" + p.rt + "/hello", { json: {} });
      mine.push(await call(p.R, "POST", "/relay/v1/t/" + p.rt + "/session", { json: { challenge: ch.json.challenge, door: kc, key: k.keyId, pub: k.pub, box,
        sig: signHex(k, C.doorHelloBytes(p.rt, ch.json.challenge, k.keyId, box)), move: moveOf(kc, { rt: p.rt }) } }));
    }
    const full = r => !!r && r.status === 429 && !!r.json && r.json.error === "door-full";
    const personOk = mine.slice(0, -1).every(opened) && full(mine[mine.length - 1]) && pst.list("inv:").length === C.DOOR_PER_PERSON;
    const ok = opened(ordinary) && opened(moveUnder) && full(moveFull) && C.DOOR_MOVE_LIVE_MAX >= 200 && personOk;
    return { ok, detail: brief({ ordinaryBesideMoves: said(ordinary), moveUnderCap: said(moveUnder), moveFull: said(moveFull), cap: C.DOOR_MOVE_LIVE_MAX, onePerson: mine.map(said), rows: pst.list("inv:").length }) };
  }
  await leg("s37f", moveCapScene, "a move's requests are counted apart from the door's: an ordinary knock opens beside a door's worth of move requests, a move knock opens under the moves' cap, sized for a team of two hundred and more, and is refused door-full past it; one person's fourth move request is refused as the door refuses a fourth of theirs");
  await leg("s37b", teamEndShapeScene,"a team-end notice of the relay's kind, team, time and delegation holds; one carrying keys or a code, for another team, stale or forged is refused by name");
  /* AN ENROLLED KEY ANSWERS ONLY TO ITS OWN PERSON, ordinary and Entra: a hello with no certificate marks nothing, the first person's marks
     the key under a keyed hash, and another person's on that key, at its hello and at the door, is refused other-person with the store
     unchanged and the first person's session still reading. The first person goes on with a renewed certificate and past the lead's next list,
     the other opens a key of their own. No later certificate makes a key another's: a key taken off and put back on the list is still its
     first person's, and one the door admitted is its request's person's from the list that enrols it, before any hello of its own. */
  const keyTeamOf = async kind => {
    const w = kind === "entra" ? await team({ seats: true }) : await licensedOf();
    w.grantOf = (pub, t, lic) => grantAt(pub, t, kind === "entra" ? { licence: lic, live: t } : undefined, kind === "entra" ? undefined : { fields: { licence: lic } });
    return w;
  };
  const whoOf = (w, name) => (storeOf(w).get("dev:" + w.desks[name].keyId) || {}).who;
  const keyAs = (w, name, person, lic) => session(w, w.desks[name], certFor(w.desks[name].pub, lic || w.licence, w.R.clock.now, DAY, { person }));
  async function keyPersonScene() {
    const out = {}, okOf = [];
    for (const kind of ["ordinary", "entra"]) {
      const w = await keyTeamOf(kind), P = hex(32), Q = hex(32), a = w.desks.a;
      const door = await setDoor(w, [w.licence]);
      const bare = await session(w, a), unmarked = whoOf(w, "a") === undefined;
      const first = await keyAs(w, "a", P), mark = whoOf(w, "a"), before = dumpOf(w);
      const keyed = !!mark && mark.licence === w.licence && /^[0-9a-f]{32}$/.test(String(mark.person)) && before.indexOf(P) < 0;
      const other = await keyAs(w, "a", Q);
      const knock = await knockWith(w, a, certFor(a.pub, w.licence, w.R.clock.now, DAY, { person: Q }));
      const unchanged = dumpOf(w) === before;
      const reads = opened(first) ? (await call(w.R, "GET", "/relay/v1/t/" + w.rt + "/since/0", { token: first.json.session })).status : 0;
      w.R.clock.now += MIN;
      const renewed = await keyAs(w, "a", P);
      const list = await devicesOf(w, ["a", "b", "c"]);
      const otherAfterList = await keyAs(w, "a", Q), goesOn = await keyAs(w, "a", P), ownKey = await keyAs(w, "b", Q);
      const off = await devicesOf(w, ["b"]), back = await devicesOf(w, ["a", "b", "c"]);
      const otherAfterBack = await keyAs(w, "a", Q), stillFirst = JSON.stringify(whoOf(w, "a")) === JSON.stringify(mark), backAgain = await keyAs(w, "a", P);
      w.desks.k = Object.assign(keyPair(true), { place: "k-" + hex(8) });
      const asked = await knockWith(w, w.desks.k, certFor(w.desks.k.pub, w.licence, w.R.clock.now, DAY, { person: P }));
      const admitted = await devicesOf(w, ["a", "b", "c", "k"]), otherFirst = await keyAs(w, "k", Q), ownFirst = await keyAs(w, "k", P);
      out[kind] = { bare: said(bare), unmarked, first: said(first), keyed, other: said(other), atTheDoor: said(knock), unchanged, reads, renewed: said(renewed), list: said(list),
        otherAfterList: said(otherAfterList), goesOn: said(goesOn), othersOwnKey: said(ownKey), off: said(off), back: said(back), otherAfterBack: said(otherAfterBack), stillFirst, backAgain: said(backAgain),
        asked: said(asked), admitted: said(admitted), otherFirstAtNewKey: said(otherFirst), ownFirst: said(ownFirst) };
      okOf.push(door.status === 200 && refused(bare, "seat-lapsed") && unmarked && opened(first) && keyed && refused(other, "other-person") && refused(knock, "other-person") && unchanged
        && reads === 200 && opened(renewed) && list.status === 200 && refused(otherAfterList, "other-person") && opened(goesOn) && opened(ownKey)
        && off.status === 200 && back.status === 200 && refused(otherAfterBack, "other-person") && stillFirst && opened(backAgain)
        && opened(asked) && admitted.status === 200 && refused(otherFirst, "other-person") && opened(ownFirst));
    }
    return { ok: okOf.every(Boolean), detail: brief(out) };
  }
  /* The mark outlasts a handover, the team's secret staying; a grant of another licence leaves it behind, since every pseudonym is another
     there: the same person's first certificate on the new licence passes and marks the key afresh, and another person's is refused again. */
  async function keyPersonMovesScene() {
    const out = {}, okOf = [];
    for (const kind of ["ordinary", "entra"]) {
      const w = await keyTeamOf(kind), L = w.licence, L2 = hex(16), P = hex(32), Q = hex(32), P2 = hex(32), Q2 = hex(32), k2 = keyPair(false);
      const first = await keyAs(w, "a", P);
      w.R.clock.now += MIN;
      const handed = await handWith(w, w.lead, k2, certFor(k2.pub, L, w.R.clock.now, DAY, { lead: true }), w.grantOf(k2.pub, w.R.clock.now, L));
      const otherHanded = await keyAs(w, "a", Q), sameHanded = await keyAs(w, "a", P);
      w.R.clock.now += MIN;
      const moved = await renew(w, w.grantOf(k2.pub, w.R.clock.now, L2)), licenceNow = teamLicenceOf(w) === L2;
      const sameMoved = await keyAs(w, "a", P2, L2), mark = whoOf(w, "a"), otherMoved = await keyAs(w, "a", Q2, L2), again = await keyAs(w, "a", P2, L2);
      out[kind] = { first: said(first), handed: said(handed), otherHanded: said(otherHanded), sameHanded: said(sameHanded), moved: said(moved), licenceNow, sameMoved: said(sameMoved),
        markedAfresh: !!mark && mark.licence === L2, otherMoved: said(otherMoved), again: said(again) };
      okOf.push(opened(first) && handed.status === 200 && refused(otherHanded, "other-person") && opened(sameHanded) && moved.status === 200 && licenceNow && opened(sameMoved)
        && !!mark && mark.licence === L2 && refused(otherMoved, "other-person") && opened(again));
    }
    return { ok: okOf.every(Boolean), detail: brief(out) };
  }
  await leg("s38a", keyPersonScene, "an enrolled key, ordinary and Entra, is marked by the first person's certificate and by no bare hello; another person's is refused other-person at the hello and the door, nothing changed and the first person's session reading, before and after the lead's next list and a removal put back; a key the door admitted is its request's person's before its first hello");
  await leg("s38b", keyPersonMovesScene, "a key's person passes and another is refused after a handover; after the team's licence changes the same person's new pseudonym passes and marks the key afresh, and another is refused");

  /* ---- A KNOWN PERSON'S NEW COMPUTER: its door request up, it reads what the lead sent while the request waits. ---- */
  /* A licensed team with its door open: desks a (person P) and b (person Q) marked by their hellos, a root file and a desk's own copy from the
     lead, and from b a file of its own and an item left for a. `asks` knocks on a fresh key for a person and sends the request up. */
  const waitTeamOf = async kind => {
    const w = await keyTeamOf(kind);
    Object.assign(w, { P: hex(32), Q: hex(32), counters: {} });
    w.put = async (key, s, place, extra, more) => {
      const n = w.counters[key.keyId] = (w.counters[key.keyId] || 0) + 1;
      const blob = B.seal({ relayTeamId: w.rt, epoch: 1, teamKey: crypto.randomBytes(32), writer: { keyId: key.keyId, privateKey: key.privateKey }, path: "f" + n + ".ec", body: "f" + n, counter: n, place: "root", kind: "file", ...(more || {}) });
      blob.place = place;
      return Object.assign(await putBlob(w, s.json && s.json.session, blob, extra), { id: blob.id });
    };
    w.read = (s, rel, up) => W.fetch(new Request("https://relay.test/relay/v1/t/" + w.rt + "/" + rel, { method: "GET", headers: Object.assign({ authorization: "Bearer " + (s.json && s.json.session) }, up ? { upgrade: "websocket" } : {}) }), w.R.env);
    w.gets = async (s, id) => { const r = await w.read(s, "b/" + id); let j = null; try { j = JSON.parse(await r.text()); } catch { j = null; } return r.status === 200 ? 200 : j && j.error; };
    w.lists = async s => { const r = await w.read(s, "since/0"), j = await r.json(); return r.status === 200 ? j.map(x => x.meta.id) : j.error; };
    w.listens = async s => { const r = await w.read(s, "socket", true), id = r.headers.get("x-stand-in-socket"); return id ? w.R.socket(w.rt, id) : null; };
    w.asks = async (person, lic) => {
      const k = Object.assign(keyPair(true), { place: "k-" + hex(8) }), cert = certFor(k.pub, lic || w.licence, w.R.clock.now, DAY, { person });
      const knock = await knockWith(w, k, cert), early = opened(knock) ? await w.lists(knock) : said(knock);
      const up = opened(knock) ? await w.put(k, knock, "desk:" + k.place, { pub: k.pub }) : null;
      return { k, cert, knock, early, up, inv: knock.json && knock.json.door, s: opened(knock) ? await session(w, k, cert) : knock };
    };
    w.drops = inv => { const t = w.R.clock.now; return call(w.R, "POST", "/relay/v1/t/" + w.rt + "/invites", { json: withLeadSeat(w, { add: [], drop: [], dropDoor: [inv], t, sig: signHex(w.lead, C.invitesBytes(w.rt, t, [], [], [inv])) }) }); };
    await setDoor(w, [w.licence]);
    w.sa = await keyAs(w, "a", w.P); w.sb = await keyAs(w, "b", w.Q);
    w.sl = await session(w, w.lead, leadSeatOf(w));
    w.root = await w.put(w.lead, w.sl, "root");
    w.copy = await w.put(w.lead, w.sl, "invite:" + hex(16));
    w.work = await w.put(w.desks.b, w.sb, "desk:" + w.desks.b.place);
    w.left = await w.put(w.desks.b, w.sb, "to:" + w.desks.a.place);
    if (![w.root, w.copy, w.work, w.left].every(r => r.status === 200)) throw new Error("the team's files were not taken: " + [w.root, w.copy, w.work, w.left].map(said).join());
    return w;
  };
  /* A known person's new computer, its request up, lists and fetches the lead's root files and its own request alone, hears of no other
     file, and writes nothing; not before its request is up. A person with no computer on the team reads nothing, and neither does one who
     signs in on the waiting key. Once the lead takes the person's last computer off, the same session and socket end, and so do a newer
     computer's and the removed one's. */
  async function knownReadsScene() {
    const out = {}, okOf = [];
    for (const kind of ["ordinary", "entra"]) {
      const w = await waitTeamOf(kind), k = await w.asks(w.P), u = await w.asks(hex(32));
      const list = await w.lists(k.s), file = await w.gets(k.s, w.root.id), others = [await w.gets(k.s, w.copy.id), await w.gets(k.s, w.work.id), await w.gets(k.s, w.left.id)];
      const write = said(await w.put(k.k, k.s, "desk:" + k.k.place, { pub: k.k.pub }));
      const stranger = [u.early, await w.lists(u.s), await w.gets(u.s, w.root.id), await w.listens(u.s)];
      const other = await session(w, k.k, certFor(k.k.pub, w.licence, w.R.clock.now, DAY, { person: hex(32) })), otherReads = await w.lists(other);
      k.s = await session(w, k.k, k.cert);
      const ws = await w.listens(k.s);
      await w.put(w.desks.b, w.sb, "desk:" + w.desks.b.place);
      const quiet = !!ws && ws.sent.length === 0;
      const next = await w.put(w.lead, w.sl, "root"), heard = !!ws && ws.sent.length === 1 && JSON.parse(ws.sent[0]).id === next.id;
      w.R.clock.now += MIN;
      const off = await devicesOf(w, ["b", "c"]);
      const shut = !!ws && !!ws.closed, after = [await w.lists(k.s), await w.gets(k.s, w.root.id), await w.listens(k.s)];
      const later = await w.asks(w.P), laterReads = [await w.lists(later.s), await w.gets(later.s, w.root.id)];
      const removed = [said(await keyAs(w, "a", w.P)), said(await knockWith(w, w.desks.a, certFor(w.desks.a.pub, w.licence, w.R.clock.now, DAY, { person: w.P })))];
      out[kind] = { early: k.early, list: Array.isArray(list) ? list.length : list, file, others, write, stranger, otherReads, quiet, heard, off: said(off), shut, after, laterReads, removed };
      okOf.push(k.early === "not-enrolled" && Array.isArray(list) && list.slice().sort().join() === [w.root.id, k.up.id].sort().join() && file === 200
        && others.every(x => x === "missing") && write === "token-spent" && brief(stranger) === brief(["not-enrolled", "not-enrolled", "not-enrolled", null]) && opened(other) && otherReads === "not-enrolled"
        && quiet && heard && off.status === 200 && shut && brief(after) === brief(["not-enrolled", "not-enrolled", null])
        && opened(later.s) && laterReads.every(x => x === "not-enrolled") && removed.every(x => x === "removed"));
    }
    return { ok: okOf.every(Boolean), detail: brief(out) };
  }
  await leg("s39a", knownReadsScene, "a person with a computer on the team, ordinary and Entra, reads the lead's files from a new one while its request waits, and nothing of another computer's, and writes nothing; a stranger, another person on that key and a request not yet up read nothing; with the person's last computer taken off, the session, its socket, a newer computer and the removed one read nothing");
  /* The right ends with what it rests on, and the socket with it: the lead's answer to the request, the request dropped, the team ended, and
     a licence change, which leaves every mark behind until the person's computer on the team says hello on the new licence. */
  async function knownEndsScene() {
    const out = {}, okOf = [];
    for (const kind of ["ordinary", "entra"]) {
      const w = await waitTeamOf(kind), row = {};
      const reads = async x => Array.isArray(await w.lists(x.s));
      const ans = await w.asks(w.P), ansWs = await w.listens(ans.s), before = await reads(ans);
      const told = await w.put(w.lead, w.sl, "answer:" + ans.inv, undefined, { id: ans.inv });
      row.answered = [before, told.status, await w.lists(ans.s), await w.gets(ans.s, ans.inv), !!ansWs && !!ansWs.closed];
      const drop = await w.asks(w.P), dropWs = await w.listens(drop.s), dropped = await w.drops(drop.inv);
      row.dropped = [said(dropped), await w.lists(drop.s), !!dropWs && !!dropWs.closed];
      w.R.clock.now += MIN;
      const stays = await w.asks(w.P), k2 = keyPair(false);
      const handed = await handWith(w, w.lead, k2, certFor(k2.pub, w.licence, w.R.clock.now, DAY, { lead: true }), w.grantOf(k2.pub, w.R.clock.now, w.licence));
      row.handed = [said(handed), await w.gets(stays.s, w.root.id), await w.gets(stays.s, w.work.id)];
      /* The same pseudonym on the new licence, so only the mark's licence tells the two apart. */
      const L2 = hex(16), P2 = w.P;
      w.lead = k2; await setDoor(w, [w.licence]);
      w.R.clock.now += 2 * HOUR;
      const lic = await w.asks(w.P), licWs = await w.listens(lic.s), was = await reads(lic);
      const moved = await renew(w, w.grantOf(w.lead.pub, w.R.clock.now, L2));
      const ended = [await w.lists(lic.s), !!licWs && !!licWs.closed];
      const stale = certFor(lic.k.pub, L2, w.R.clock.now, DAY, { person: P2 }), unmarked = await session(w, lic.k, stale);
      row.licence = [was, said(moved), ...ended, await w.lists(unmarked), said(await keyAs(w, "a", P2, L2)), Array.isArray(await w.lists(unmarked))];
      const end = kind === "ordinary" ? await waitTeamOf(kind) : null;
      if (end) {
        const x = await end.asks(end.P), ws = await end.listens(x.s), n = await postFreed(end, teamEndOf(end, end.R.clock.now));
        row.ended = [!!ws, said(n), !!ws && !!ws.closed, await end.lists(x.s)];
      }
      out[kind] = row;
      okOf.push(brief(row.answered) === brief([true, 200, "not-enrolled", 200, true]) && brief(row.dropped) === brief([200, "no-hello", true]) && brief(row.handed) === brief([200, 200, "missing"])
        && brief(row.licence) === brief([true, 200, "not-enrolled", true, "not-enrolled", 200, true]) && (!end || brief(row.ended) === brief([true, 200, true, "no-hello"])));
    }
    return { ok: okOf.every(Boolean), detail: brief(out) };
  }
  await leg("s39b", knownEndsScene, "a known person's waiting computer stops reading, and its socket closes, when the lead answers or drops its request, when the team ends, and when the team's licence changes, until that person's computer on the team says hello on the new licence; after a handover it goes on reading what the earlier lead sent");
  /* The door's team caps hold strangers alone: with its live requests full, a known person's new computer is taken and a stranger is not,
     and one person's own cap still holds. */
  async function knownDoorScene() {
    const w = await waitTeamOf("ordinary"), st = storeOf(w), now = w.R.clock.now;
    st.atomic(() => { for (let i = 0; i < C.DOOR_LIVE_MAX; i++) st.put("inv:" + hex(16), { door: true, spent: true, spentAt: now, uploaded: true, fails: 0, key: "k-" + hex(8), pub: hex(32), box: hex(32), person: hex(16), licence: w.licence, at: now, ord: 100 + i }); });
    const stranger = await w.asks(hex(32)), mine = [];
    for (let i = 0; i < C.DOOR_PER_PERSON + 1; i++) mine.push(await w.asks(w.P));
    const full = r => r.status === 429 && r.json.error === "door-full";
    return { ok: full(stranger.knock) && mine.slice(0, -1).every(x => opened(x.knock)) && full(mine[mine.length - 1].knock), detail: brief({ stranger: said(stranger.knock), known: mine.map(x => said(x.knock)) }) };
  }
  await leg("s39c", knownDoorScene, "with the door's live requests full, a known person's new computer is still taken, up to one person's own cap, and a stranger is told the door is full");

  /* ---- the plants: each guard lifted in a copy of relay/core.cjs turns its named leg red, and the product file is never written ---- */
  const ADOPTED = ["createCore", "judgeCreate", "grantWhy", "grantOk", "judgeLead", "certWhy", "moveWhy"];
  /* A plant line lifted in a copy of relay/core.cjs, or of relay/team.cjs where the core carries no such line (the team's objects then
     run over the copy, beside the live core). */
  /* `edits`, a planted fault no plant line can lift ({name, edits: [[from, to], ...]}): each `from` found once in relay/core.cjs and
     replaced in the copy, or the plant says so and turns nothing. */
  function plantedText(planted) {
    let text = fs.readFileSync(PRODUCT.core, "utf8");
    for (const [from, to] of planted.edits) {
      if (text.split(from).length !== 2) return null;
      text = text.replace(from, () => to);
    }
    return text;
  }
  async function lifted(tag, fn) {
    const digest = sha(fs.readFileSync(PRODUCT.core)), teamDigest = sha(fs.readFileSync(PRODUCT.team)), kept = {};
    for (const k of ADOPTED) kept[k] = C[k];
    let turned = false, detail = "plant line absent";
    try {
      if (typeof tag === "object") {
        const text = plantedText(tag);
        if (text === null) return { turned: false, back: true, detail: "a planted edit's text is not in relay/core.cjs exactly once" };
        const fresh = coreFrom(text);
        for (const k of ADOPTED) C[k] = fresh[k];
        const r = await safe(fn);
        turned = r.ok !== true;
        return { turned, back: sha(fs.readFileSync(PRODUCT.core)) === digest && sha(fs.readFileSync(PRODUCT.team)) === teamDigest, detail: turned ? "the check lifted" : "the check still held" };
      }
      const lines = fs.readFileSync(PRODUCT.core, "utf8").split(/\n/);
      const at = lines.findIndex(l => l.indexOf("/* plant:" + tag + " */") >= 0);
      const teamLines = fs.readFileSync(PRODUCT.team, "utf8").split(/\n/);
      const teamAt = at >= 0 ? -1 : teamLines.findIndex(l => l.indexOf("/* plant:" + tag + " */") >= 0);
      if (at >= 0) {
        lines.splice(at, 1);
        const fresh = coreFrom(lines.join("\n"));
        for (const k of ADOPTED) C[k] = fresh[k];
      } else if (teamAt >= 0) {
        teamLines.splice(teamAt, 1);
        const dir = copyOf({ "relay/team.cjs": teamLines.join("\n"), "relay/core.cjs": forwardTo(PRODUCT.core), "shell/relay/blob.cjs": forwardTo(PRODUCT.blob) });
        TEAM_COPY = require(path.join(dir, "relay", "team.cjs"));
      }
      if (at >= 0 || teamAt >= 0) {
        const r = await safe(fn);
        turned = r.ok !== true;
        detail = turned ? "the check lifted" : "the check still held";
      }
    } catch (e) { detail = e && e.stack ? e.stack.split("\n")[0] : String(e); }
    finally { for (const k of ADOPTED) C[k] = kept[k]; TEAM_COPY = null; }
    return { turned, back: sha(fs.readFileSync(PRODUCT.core)) === digest && sha(fs.readFileSync(PRODUCT.team)) === teamDigest, detail };
  }
  const W7 = 7 * DAY, W1 = DAY;
  /* The planted faults of the ordinary arm that no plant line lifts. */
  const MARK_LOOP = "for (const m of CERT_MARKS) if (c[m.field] === true) lines.push(m.line);";
  const PLANTED = {
    olderGrantFirst: { name: "an older grant's rows put first past the cap", edits: [["const first = !allWas || at >= allWas.at ? named : kept;", "const first = !allWas || at >= allWas.at ? named : named;"]] },
    withdrawAny: { name: "the withdrawal's exemption widened to any resume", edits: [["    exempt = letGo && !seat.ok; /* plant:withdraw-exempt */", "    exempt = !seat.ok;"],
      ["    if (b.withdraw !== true) exempt = false; /* plant:withdraw-asked */\n", ""]] },
    folderBack: { name: "the folder arm restored", edits: [["    const lapsedPut = goes ? null : lapseGate(true);",
      '    const lapsedPut = goes || (lapseState() === "read-only" && !s.inv && !!m && m.writer === team.lead.keyId && m.place === "root" && !!m.channel && m.channel.kind === "folder") ? null : lapseGate(true);']] },
    heirFreedAny: { name: "the outgoing lead's freed name read whatever the heir's certificate's issue", edits: [["    outFreed = !!team && freedBefore(seat, team.lead.pub); /* plant:heir-person-freed-only */",
      "    outFreed = !!team && freedBefore(undefined, team.lead.pub);"]] },
    pooledOutside: { name: "the pooled mark signed as no line", edits: [[MARK_LOOP, MARK_LOOP.replace("=== true)", "=== true && m.field !== \"pooled\")")]] },
    deskOnlyOutside: { name: "the desk-only mark signed as no line", edits: [[MARK_LOOP, MARK_LOOP.replace("=== true)", "=== true && m.field !== \"deskOnly\")")]] },
    doorAnyLicence: { name: "the door given the ordinary arm's any-licence entry", edits: [["const why = certWhy(b.door, b.pub, refs, clock(), roots, revokedNow());",
      "const why = seatCertWhy(b.door, b.pub, clock(), roots, revokedNow());"]] },
    doorDeskOnly: { name: "the door taking a desk-only certificate", edits: [["licence => refs.indexOf(licence) > -1, m => m.strict,", "licence => refs.indexOf(licence) > -1, () => true,"]] },
    trialEndedHeld: { name: "a trial's grant refused over any paid end", edits: [["return p !== null && p > clock(); /* plant:trial-paid-running */", "return p !== null; /* plant:trial-paid-running */"]] },
    leadAsked: { name: "the lead's key asked a seat on an ordinary team", edits: [["      if (plain(store.get(\"seats\"))) seat = seatGate(b.seat, b.pub); /* plant:seat-lead */",
      "      seat = seatGate(b.seat, b.pub);"]] },
  };
  const PLANTS = [
    ["seat-session", "s2a", noCertScene, "a desk's session asks no seat"],
    ["seat-cert", "s3a", wrongCertScene, "a certificate that is not this team's current seat opens"],
    ["seat-ordinary", "s2a", noCertScene, "a team with no seats asks no seat, so a desk with none opens"],
    ["seat-ordinary", "s17a", ordinaryScene, "a team with no seats asks no seat, so its desks' sessions keep none"],
    ["seat-lapsed", "s6 W=7d", () => removedByColleagueScene(W7), "a run-out certificate always opens"],
    ["seat-lapsed", "s7 W=1d", () => removedByGrantScene(W1), "a run-out certificate always opens"],
    ["pooled-grace", "s21a", pooledOutageScene, "a pooled desk has no grace"],
    ["pooled-quiet", "s21b", pooledTakenScene, "the grace runs while the service works"],
    ["pooled-refused-mark", "s21d", pooledNightScene, "a daylight refusal is not kept, so a quiet night reopens the desk"],
    ["pooled-refused-read", "s21d", pooledNightScene, "a kept refusal is never read"],
    ["pooled-refused-prune", "s21d", pooledNightScene, "a kept refusal outlives the grace"],
    ["seat-freed", "s22a", freedScene, "a freed pooled desk is not refused"],
    ["freed-sessions", "s22e", freedSessionScene, "a freed desk's open session lives out its 30 minutes"],
    ["freed-new", "s22e", freedSessionScene, "a renewal naming a desk again ends the session its person came back to"],
    ["freed-sockets", "s22e", freedSessionScene, "a freed desk's socket stays open"],
    ["seats-release-mark", "s15d", releaseReplayScene, "the released grant, posted again, gates the team"],
    ["session-seat", "s23a", liveRunOutScene, "a live bearer is never judged again, so a run-out past the margin still reads"],
    ["session-seat", "s23b", liveGraceScene, "a live bearer is never judged again, so a pooled grace the service ended still reads"],
    ["freed-issued", "s22d", freedSinceScene, "the issue-time comparison dropped, so a certificate issued after the freeing is refused"],
    ["seats-freed-kept", "s22b", nightOnlyScene, "a grant's freed list is not kept"],
    ["grant-freed-shape", "s22c", freedShapeScene, "a freed list out of shape is taken"],
    ["cert-pooled-span", "s21e", pooledSpanScene, "a pooled certificate runs 30 days"],
    [PLANTED.pooledOutside, "s21c", pooledSignedScene, "the pooled mark rides outside the signature"],
    ["seat-seen", "s10 W=7d", () => studioClosedScene(W7), "no certificate taken at a session is kept as evidence"],
    ["seat-evidence-seen", "s10 W=1d", () => studioClosedScene(W1), "the evidence reads the grant's live alone"],
    ["seat-door", "s16a", doorKnockScene, "an enrolled desk at the door asks no seat"],
    ["seat-lead", "s19a W=7d", () => studioLeadScene(W7), "the lead's session asks no seat"],
    ["seat-lead", "s19a W=1d", () => studioLeadScene(W1), "the lead's session asks no seat"],
    ["seats-create", "s1a", () => opensScene(W7), "a create's seats are not kept"],
    ["seats-renew", "s15a", keptScene, "a renewal's seats are not kept"],
    ["seats-lead", "s15a", keptScene, "a handover's seats are not kept"],
    ["seats-held", "s15a", keptScene, "a later grant without seats lifts the gate"],
    ["seats-release", "s15c", releaseScene, "the service's release lifts nothing"],
    ["seats-older", "s15a", keptScene, "an earlier-issued grant takes the team's seats"],
    ["seats-live-kept", "s15b", liveKeptScene, "a newer grant's earlier live lowers the evidence"],
    ["grant-seats", "s14a", shapeScene, "seats out of shape are taken"],
    ["cert-ended", "s18a", doorEndedScene, "the door takes an ended certificate"],
    /* The ordinary arm's guards. */
    ["seat-ordinary", "s24a", ordinaryRefusedScene, "a team with no seats asks none"],
    ["seat-ordinary-ended", "s24a", ordinaryRefusedScene, "the ordinary arm takes an ended certificate"],
    [PLANTED.deskOnlyOutside, "s24a", ordinaryRefusedScene, "a desk-only mark its signature does not cover is taken"],
    [PLANTED.deskOnlyOutside, "s24b", anyLicenceScene, "a desk-only certificate signed with its line is refused"],
    [PLANTED.doorAnyLicence, "s24c", doorUntouchedScene, "the door takes a certificate of a licence it does not name"],
    [PLANTED.doorDeskOnly, "s24c", doorUntouchedScene, "the door takes a desk-only certificate"],
    ["seat-session-cap", "s24d", midSessionScene, "a desk's session runs its thirty minutes past its certificate"],
    ["seat-ordinary-life", "s24d", midSessionScene, "a session is read at its certificate's end, and a released team's run-out seat reads on"],
    ["session-seat-kept", "s24e", sessionSeatScene, "a session keeps no seat"],
    [PLANTED.leadAsked, "s24f", leadOrdinaryScene, "the lead's key is asked a seat on an ordinary team"],
    ["seat-lead", "s24f", leadOrdinaryScene, "the lead's key is exempt on an Entra team too"],
    ["resume-seat", "s24g", inviteStageScene, "a bound invitation's resume asks no seat"],
    ["lapse-first", "s24h", lapseFirstScene, "a lapsed team's desk is told its seat"],
    [PLANTED.folderBack, "s24j", folderGoneScene, "a read-only team's lead moves its team file to a folder"],
    ["seat-signer", "s28a", revokedSignerSessionScene, "a session keeps no record of the delegated key that signed its certificate"],
    ["session-seat-revoked", "s28a", revokedSignerSessionScene, "a session whose certificate's signing key is revoked stays open"],
    ["withdraw-exempt", "s26a", withdrawScene, "a desk whose certificate ran out cannot take back its request"],
    ["withdraw-asked", "s26a", withdrawScene, "a resume asking no withdrawal opens the withdrawal's session, so the desk is never told its seat ran out"],
    ["withdraw-reads", "s26a", withdrawScene, "a withdrawal's session reads the team"],
    ["withdraw-only", "s26a", withdrawScene, "a withdrawal's session sends another request"],
    [PLANTED.withdrawAny, "s26a", withdrawScene, "the exemption widened to any resume, so a resume that is not a withdrawal opens"],
    [PLANTED.withdrawAny, "s24g", inviteStageScene, "the exemption widened to any resume, so an unseated resume opens"],
    ["resume-licence", "s31a", doorResumeLicenceScene, "a door request's key resumes on another licence's certificate or a desk-only trial where the team holds a licence"],
    ["door-team-licence", "s31b", doorKnockLicenceScene, "a knock on a licence other than the team's, new or bound, asks and opens"],
    ["door-own-licence", "s31c", doorOwnRateScene, "a knock on the team's own licence is counted against the door's hourly rate"],
    ["door-unsent-cap", "s31d", doorUnsentFloodScene, "knocks on the team's own licence that never send fill the door"],
    ["door-unsent-brief", "s31d", doorUnsentFloodScene, "an unsent request holds its team's slots for the hour, so knocking again as they expire keeps the door shut"],
    ["invite-freed", "s30b", freedResumeScene, "a freed key resumes its invitation"],
    ["freed-invite-sessions", "s30c", freedInviteSessionScene, "a freed key's invitation session lives out its thirty minutes"],
    ["freed-invite-sockets", "s30c", freedInviteSessionScene, "a freed key's invitation socket stays open"],
    ["freed-issued", "s30d", freedSinceInviteScene, "the issue-time comparison dropped, so a certificate issued after the freeing is refused at the invitation"],
    ["door-freed", "s30e", freedDoorScene, "a freed key reopens its token-bound invitation at the door"],
    ["seat-freed", "s30f", freedEveryPathScene, "a freed key's device hello opens"],
    ["freed-sessions", "s30f", freedEveryPathScene, "a freed key's device session lives on"],
    ["freed-invite-sessions", "s30f", freedEveryPathScene, "a freed key's invitation session lives on"],
    ["grant-freed-top", "s30g", freedOrdinaryScene, "an ordinary licence's freed list is taken whatever its shape or placement"],
    ["freed-ordinary-kept", "s30g", freedOrdinaryScene, "an ordinary licence's freed list is not kept"],
    ["freed-ordinary-read", "s30g", freedOrdinaryScene, "an ordinary licence's freed list is never read at a hello"],
    ["freed-ordinary-stands", "s30g", freedOrdinaryScene, "a later grant without the list lifts every name"],
    ["freed-ordinary-lapse", "s30g", freedOrdinaryScene, "a name is kept past its at plus the longest certificate span"],
    ["freed-sessions", "s30g", freedOrdinaryScene, "an ordinary freed key's device session lives on"],
    ["freed-invite-sessions", "s30g", freedOrdinaryScene, "an ordinary freed key's invitation session lives on"],
    ["freed-ordinary-later", "s30h", freedOlderAtScene, "a grant naming a held key at an earlier instant replaces the later one"],
    ["freed-ordinary-cap", "s30i", freedMergeCapScene, "the merged freed list has no cap"],
    [PLANTED.olderGrantFirst, "s30l", freedOlderGrantScene, "an older grant replayed puts its own rows first and pushes the newer grant's out"],
    ["freed-cap-by-grant", "s30k", freedCapByGrantScene, "past the cap the merged freed list keeps the newest-freed rows, so a row the newest grant still names falls off"],
    ["grant-licence", "s30j", ordinaryLicenceScene, "an ordinary grant's licence field is taken whatever its shape or placement"],
    ["grant-licence-kept", "s30j", ordinaryLicenceScene, "an ordinary grant's licence is not kept"],
    ["freed-licence", "s30g", freedOrdinaryScene, "a freed key clears freedBefore with a certificate issued since while no licence is named"],
    ["invite-freed", "s30g", freedOrdinaryScene, "a freed key's hello on any licence's certificate opens on the ordinary arm"],
    ["store-session", "s24i", storeScene, "a store's session is judged by the seat gate, so its store certificate is refused and a seat certificate opens it"],
    ["devices-lead-freed", "s34a", freedLeadEntraScene, "a freed lead's list is taken"],
    ["invites-lead-freed", "s34a", freedLeadEntraScene, "a freed lead's invitations are taken"],
    ["door-lead-freed", "s34a", freedLeadEntraScene, "a freed lead closes the door"],
    ["lead-move-freed", "s34a", freedLeadEntraScene, "a freed lead hands the team over"],
    ["lead-freed-cert", "s34a", freedLeadEntraScene, "another key's certificate issued since the freeing clears a freed lead"],
    ["lead-move-freed", "s34d", onlyLeadFreedScene, "a freed only lead hands the team to the new lead without a seat"],
    ["renew-freed-licence", "s34e", grantMoveScene, "a freed lead's grant route moves the team to another licence or onto a trial's grant"],
    ["lead-seat-asked", "s33a", leadCertScene, "a lead not freed is asked no certificate on a team that holds a licence"],
    ["lead-licence-hello", "s33a", leadCertScene, "a lead's hello on a licensed team without seats asks no certificate"],
    ["lead-seat-lapse", "s33c", leadLapsedScene, "a lapsed team's take-aways refuse the lead's run-out certificate"],
    ["lead-freed-hello", "s34b", freedLeadOrdinaryScene, "a freed lead's hello on an ordinary team asks no certificate"],
    ["create-freed", "s34h", createFreedScene, "a freed lead's repeat create moves its team to another licence"],
    ["renew-trial-paid", "s32a", trialOntoLicensedScene, "the grant route takes a trial's grant over a running paid licence"],
    ["renew-trial-paid", "s32t", trialOverPaidScene, "the grant route takes a trial's grant carrying its own licence over a running paid licence"],
    ["create-trial-paid", "s32t", trialOverPaidScene, "a repeat create takes a trial's grant over a running paid licence"],
    ["lead-trial-paid", "s32t", trialOverPaidScene, "a handover takes a trial's grant over a running paid end on a team holding no licence"],
    ["trial-paid-kind", "s32t", trialOverPaidScene, "any grant over a running paid licence is refused, an honest renewal included"],
    ["trial-paid-release", "s32u", releaseTrialScene, "a release whose grant is a trial's is refused trial-over-paid while the paid end runs"],
    [PLANTED.trialEndedHeld, "s32t", trialOverPaidScene, "a trial's grant is refused over a paid end already passed"],
    ["lead-heir", "s34f", heirScene, "a freed lead hands its team to nobody, a live heir included"],
    ["heir-not-freed", "s34f", heirScene, "a freed lead hands its team to an heir the freed list names"],
    ["lead-heir", "s34g", runOutHandoverScene, "a lead whose certificate ran out hands its team to no seated colleague"],
    ["lead-past-paid", "s33e", pastPaidScene, "a paid team past its paid end refuses its lead's last certificate"],
    ["lead-ran-to-paid", "s33e", pastPaidScene, "past the paid end a certificate that ended earlier is taken"],
    ["lead-hello-past-paid", "s33e", pastPaidScene, "past the paid end the lead's hello refuses its last certificate"],
    ["lead-seat-told", "s33c", leadLapsedScene, "a read-only team's added invitation is told the seat, not the lapse"],
    ["heir-lead-marked", "s35a", heirMarkScene, "a handover's heir on a desk seat's certificate is taken"],
    ["lead-grant-licence", "s35a", heirMarkScene, "a handover on a trial's grant moves the team off its licence"],
    ["lead-seat-marked", "s35b", deskNotLeadScene, "the lead's unmarked certificate takes its devices, invites, door and handover"],
    ["lead-hello-marked", "s35b", deskNotLeadScene, "the lead's hello opens on its unmarked certificate"],
    ["named-freed-marked", "s35b", deskNotLeadScene, "a freed lead's unmarked certificate takes it back at the grant route and a create"],
    ["past-paid-marked", "s35b", deskNotLeadScene, "past the paid end an unmarked last certificate opens the lead's hello"],
    ["heir-person-freed-only", "s35e", ownKeyScene, "a lead not freed hands its team to no new key of its own person"],
    [PLANTED.heirFreedAny, "s35e", ownKeyScene, "a lead whose key the device cap freed hands its team to no new key of its own person"],
    ["heir-other-person", "s35c", heirPersonScene, "a freed lead hands its team to a key of its own person"],
    ["lead-person-kept", "s35c", heirPersonScene, "the lead's hello keeps no person, so a key of its own person is taken"],
    ["heir-person-kept", "s35c", heirPersonScene, "a handover keeps no heir's person, so the next freed lead hands to its own person"],
    ["lead-release-heir", "s35d", releaseHeirScene, "a handover on the heir's release goes through on the outgoing lead's own certificate alone"],
    ["notice-freed-read", "s36a", noticeFreedScene, "a notice's freed key is never read at a hello"],
    ["notice-freed-kept", "s36a", noticeFreedScene, "a freed notice is answered and kept nowhere"],
    ["notice-freed-sessions", "s36a", noticeFreedScene, "a freed key's session lives on after the notice"],
    ["notice-freed-sockets", "s36a", noticeFreedScene, "a freed key's socket stays open after the notice"],
    ["notice-freed-read", "s36b", noticeFreedLeadScene, "a notice's freed lead key keeps its hello and its acts"],
    ["notice-freed-shape", "s36c", noticeFreedRefusedScene, "a freed notice of no shape is taken"],
    ["notice-freed-later", "s36d", noticeFreedRepeatScene, "an older freed notice replaces a later instant"],
    ["notice-freed-lapse", "s36d", noticeFreedRepeatScene, "a notice's freed name never lapses"],
    ["notice-freed-invite-sockets", "s36e", noticeFreedInviteScene, "an invitation's socket on a freed key stays open after the notice"],
    ["lead-removed-stands", "s36f", removedOtherLicenceScene, "a removed lead's name lapses, so on day 31 their own licence takes the team"],
    ["notice-removed-kept", "s36g", removedRenewScene, "a removal is kept as any freeing"],
    ["notice-removed-first", "s36k", removedFullScene, "a full store forgets the lead's removal as its oldest name"],
    ["lead-back-kept", "s36i", roleBackScene, "a role given back leaves the removal standing"],
    ["removed-handover", "s36j", removedHandoverScene, "a removed lead's row outlives the handover past its span"],
    ["back-lifts", "s36n", roleBackElsewhereScene, "a role given back leaves the key named for its thirty days"],
    ["notice-back-kept", "s36n", roleBackElsewhereScene, "a role given back is not kept"],
    ["notice-back-late", "s36o", backOrderScene, "a role given back is not heard past the span"],
    ["back-ends-nothing", "s36o", backOrderScene, "a role given back ends the leader's session"],
    ["removed-swept-mark", "s36l", removedGoneScene, "a removed lead's key is kept as the swept mark, and makes the id again"],
    ["freed-invite-sessions", "s36e", noticeFreedInviteScene, "an invitation's session on a freed key lives on after the notice"],
    ["move-kind", "s37a", moveDoorScene, "a move door of another kind is judged on"],
    ["move-key-id", "s37a", moveDoorScene, "a move door's key id is not its lead's"],
    ["move-from", "s37a", moveDoorScene, "a move door leaving the team it joins is taken"],
    ["move-rt", "s37a", moveDoorScene, "a move door for another team is taken"],
    ["move-cert", "s37a", moveDoorScene, "a move door beside another certificate is taken"],
    ["move-via-key", "s37a", moveDoorScene, "a move door's signer is not the certificate's"],
    ["move-sig", "s37a", moveDoorScene, "a forged move door is taken"],
    ["team-end-marks", "s37c", teamEndScene, "a team-end is answered and ends nothing"],
    ["door-move-judged", "s37e", moveKnockScene, "a move door is never read at the door"],
    ["door-move-rate", "s37e", moveKnockScene, "a move's knocks are counted against the hourly rate"],
    ["door-move-row", "s37e", moveKnockScene, "a move's request is kept as an ordinary one"],
    ["door-move-apart", "s37f", moveCapScene, "a move's requests are counted with the door's own"],
    ["door-move-live", "s37f", moveCapScene, "a move's requests have no cap"],
    ["door-move-person", "s37f", moveCapScene, "one person's move requests have no cap"],
    ["key-other-person", "s38a", keyPersonScene, "another person's certificate opens an enrolled key"],
    ["key-person-kept", "s38a", keyPersonScene, "an enrolled key keeps no person, so every person's certificate opens it"],
    ["key-person-door", "s38a", keyPersonScene, "another person's certificate opens an enrolled key at the door"],
    ["key-person-listed", "s38a", keyPersonScene, "the lead's next list clears the key's person"],
    ["key-person-back", "s38a", keyPersonScene, "a key taken off and put back takes the next person's mark"],
    ["key-person-asked", "s38a", keyPersonScene, "a key the door admitted takes the mark of whoever says hello first"],
    ["key-person-licence", "s38b", keyPersonMovesScene, "a mark of an earlier licence shuts out the key's own person"],
    ["known-uploaded", "s39a", knownReadsScene, "a request reads before the lead can see it"],
    ["known-on-team", "s39a", knownReadsScene, "a person with no computer on the team reads it"],
    ["known-files", "s39a", knownReadsScene, "a waiting computer is listed other computers' work"],
    ["known-blob", "s39a", knownReadsScene, "a waiting computer fetches other computers' work"],
    ["known-announced", "s39a", knownReadsScene, "a waiting computer hears of other computers' work"],
    ["known-sockets", "s39a", knownReadsScene, "a waiting computer's socket outlives its right to read"],
    ["known-answered", "s39b", knownEndsScene, "a refused request goes on reading"],
    ["known-licence", "s39b", knownEndsScene, "a mark of an earlier licence lets a computer read"],
    ["known-door", "s39c", knownDoorScene, "a full door turns a known person away"],
  ];
  for (const [tag, id, scene, what] of PLANTS) {
    const line = "p " + id + (typeof tag === "object" ? " planting " + tag.name + " in a copy" : " lifting plant:" + tag) + " turns " + id + " red (" + what + "), and the product file is never written";
    if (plantSkipped(tag)) { skip(line); continue; }
    const base = results[id] && results[id].ok === true;
    const p = await lifted(tag, scene);
    check(base && p.turned && p.back, line + ": " + p.detail + ", sha " + (p.back ? "unchanged" : "CHANGED"));
  }
  /* ---- the desk's half: shell/relay/channel.cjs over the same relay ---- */
  const CH = require(path.join(ROOT, "shell", "relay", "channel.cjs"));
  /* A desk's channel over team `w`, its seat what `seat.cert` holds; each session's body kept, so a leg reads what the desk sent.
     `x.invite` an invitation it holds; `x.state` the mirror of an earlier channel, whose record it takes on; `x.strict` refuses any
     session request carrying a seat, as no relay does. */
  function deskChannel(w, name, seat, mod, x) {
    const d = w.desks[name], opt = x || {}, bodies = [], told = [], ends = [], answers = [], says = [], log = [], got = [], doors = [], withdrawn = [], unkept = [];
    const mirror = opt.state || path.join(WORK, "m" + (++copies));
    const ch = (mod || CH).createChannel({
      rt: w.rt, url: "https://relay.test/relay/v1", mirror, stateFile: mirror + ".json", watch: false, pollMs: 1e9,
      pin: () => ({ teamId: "t-" + w.rt.slice(0, 8), rt: w.rt, lead: { keyId: w.lead.keyId, public: w.lead.pub } }),
      me: () => Object.assign({ keyId: d.keyId, public: d.pub, privateKey: d.privateKey, place: "desk:" + d.place }, d.box ? { box: d.box } : {}),
      agree: d.agree, keyFor: () => null, sealEpoch: () => 1, clock: () => w.R.clock.now, say: line => says.push(line),
      invite: typeof opt.invite === "function" ? opt.invite : opt.invite ? () => opt.invite : undefined,
      onInviteEnd: kind => ends.push(kind),
      onWithdrawn: () => withdrawn.push(1),
      onWithdrawUnkept: () => unkept.push(1),
      onAnswer: a => got.push(a),
      onDoor: id => { doors.push(id); if (opt.onDoor) opt.onDoor(id, mirror); },
      request: async (method, url, headers, body) => {
        const rel = url.replace(/^https:\/\/relay\.test\/relay\/v1\/t\/[0-9a-f]{32}\//, "");
        const held = opt.intercept ? await opt.intercept(method, rel) : null;
        if (held) { log.push(method + " " + rel + " " + held.status + ":" + held.error); return { status: held.status, header: () => null, bytes: Buffer.from(JSON.stringify({ error: held.error, said: B.REASONS[held.error] })) }; }
        let sent = null;
        if (/\/session$/.test(url)) { try { sent = JSON.parse(Buffer.from(body).toString("utf8")); } catch { sent = null; } bodies.push(sent); }
        if (sent && opt.strict && sent.seat !== undefined) {
          const refusal = { error: "bad-signature", said: B.REASONS["bad-signature"] };
          answers.push(redact({ status: 403, json: refusal }));
          return { status: 403, header: () => null, bytes: Buffer.from(JSON.stringify(refusal)) };
        }
        const res = await W.fetch(new Request(url, { method, headers, body: method === "GET" ? undefined : body, duplex: "half" }), w.R.env);
        if (opt.lose && opt.lose(method, rel, res.status)) { log.push(method + " " + rel + " " + res.status + " lost"); throw new Error("the reply was lost"); }
        const bytes = Buffer.from(await res.arrayBuffer());
        let json = null;
        try { json = JSON.parse(bytes.toString("utf8")); } catch { json = null; }
        if (sent) answers.push(redact({ status: res.status, json }));
        log.push(method + " " + (/^b\//.test(rel) ? "b" : rel.replace(/\/\d+$/, "")) + " " + res.status + (json && json.error ? ":" + json.error : "") + (sent && sent.withdraw ? " withdraw" : sent && sent.door ? " knock" : ""));
        return { status: res.status, header: n => res.headers.get(n), bytes };
      },
      connect: opt.connect || (() => null),
      seat: opt.shell ? () => opt.shell.signinSeatCert() : () => seat.cert || null,
      seatRenew: opt.shell ? () => opt.shell.signinSeatRenew() : async () => { seat.renewals = (seat.renewals || 0) + 1; if (seat.hold) await seat.hold(); if (seat.renew) seat.cert = seat.renew(); },
      seatRenewMs: seat.renewMs,
      onSeat: s => { told.push(s); if (opt.shell) opt.shell.signinRelaySeatTold("t-" + w.rt.slice(0, 8), s); },
    });
    return { ch, bodies, told, ends, answers, mirror, says, log, got, doors, withdrawn, unkept };
  }
  /* The relay's own random values (a challenge, a session, a secret) set aside, as O1 sets them aside. */
  const redact = v => JSON.parse(JSON.stringify(v, (k, x) => (typeof x === "string" ? x.replace(/[0-9a-f]{16,}/g, "#") : x)));
  const cycleOf = async c => { c.ch.start(); await c.ch.idle(); };
  /* A joining desk on no list, and an invitation the lead registered for it. */
  function joiner(w, name) {
    w.desks[name] = Object.assign(keyPair(true), { place: "k-" + hex(8) });
    return w.desks[name];
  }
  /* The lead's door open for `lic`, and a certified joiner's request held at the relay under it: `inv` is the id the relay named it by. */
  /* The door set to `refs` at a time after any earlier call of this helper, so a repeat at one clock reading is not a replay. */
  async function setDoor(w, refs) {
    const t = Math.max(w.R.clock.now, (w.doorAt || 0) + 1);
    w.doorAt = t;
    return call(w.R, "POST", "/relay/v1/t/" + w.rt + "/door", { json: withLeadSeat(w, { refs, t, sig: signHex(w.lead, C.doorBytes(w.rt, t, refs)) }) });
  }
  async function inviteOn(w, lic) {
    const open = await setDoor(w, [lic || w.licence]);
    if (open.status !== 200) throw new Error("the door was not opened: " + said(open));
    const j = keyPair(true), r = await knockWith(w, j, certFor(j.pub, lic || w.licence, w.R.clock.now, 7 * DAY));
    if (!opened(r)) throw new Error("the request was not held: " + said(r));
    return { inv: r.json.door, key: j };
  }
  /* A joiner's knock at the door on `cert`, on the challenge given or a fresh one; the door opened for the licence the certificate names. */
  async function knockAs(w, key, cert, challenge) {
    const open = await setDoor(w, [cert.licence]);
    if (open.status !== 200) throw new Error("the door was not opened: " + said(open));
    const n = challenge || (await call(w.R, "POST", "/relay/v1/t/" + w.rt + "/hello", { json: {} })).json.challenge, box = key.box || (key.box = hex(32));
    return Object.assign(await call(w.R, "POST", "/relay/v1/t/" + w.rt + "/session", { json: { challenge: n, door: cert, key: key.keyId, pub: key.pub, box,
      sig: signHex(key, C.doorHelloBytes(w.rt, n, key.keyId, box)) } }), { challenge: n });
  }
  const doorBodies = c => c.bodies.filter(b => b && b.door !== undefined);
  const keyHellos = c => c.bodies.filter(b => b && b.door === undefined);
  const carries = b => (b && b.seat ? "seat" : "none");
  const carriesDoor = b => (b && b.door ? "seat" : "none");
  const X_SPKI = Buffer.from("302a300506032b656e032100", "hex");
  const xPair = () => {
    const p = crypto.generateKeyPairSync("x25519");
    return { pub: p.publicKey.export({ type: "spki", format: "der" }).subarray(X_SPKI.length).toString("hex"),
      agree: peer => crypto.diffieHellman({ privateKey: p.privateKey, publicKey: crypto.createPublicKey({ key: Buffer.concat([X_SPKI, Buffer.from(peer, "hex")]), format: "der", type: "spki" }) }) };
  };
  /* A joining desk with a box of its own, so it seals its request and opens the lead's answer; the lead's box beside it. */
  function boxedJoiner(w, name) {
    const d = joiner(w, name), x = xPair();
    d.box = x.pub;
    d.agree = x.agree;
    if (!w.leadBox) w.leadBox = xPair();
    return d;
  }
  const named = (w, name) => Object.assign(boxedJoiner(w, name), { name });
  /* The desk sends its certificate from the first hello on every team: on an Entra team its one hello carries it and opens; on an
     ordinary team its first hello carries it and opens; a desk holding none sends none, and the relay refuses it, the shell told. */
  async function deskFirstScene(mod) {
    const w = await team({ seats: true });
    const seat = { cert: prove(w, "a", 7 * DAY) };
    const c = deskChannel(w, "a", seat, mod);
    await cycleOf(c);
    const online = c.ch.online();
    await c.ch.stop();
    const o = await team({});
    const oc = deskChannel(o, "a", { cert: prove(o, "a", 7 * DAY) }, mod);
    await cycleOf(oc);
    const oOnline = oc.ch.online();
    await oc.ch.stop();
    const nc = deskChannel(o, "b", {}, mod);
    await cycleOf(nc);
    const nOnline = nc.ch.online();
    await nc.ch.stop();
    const ok = online && c.bodies.map(carries).join() === "seat" && c.told.length === 0 && oOnline && oc.bodies.length >= 1 && carries(oc.bodies[0]) === "seat"
      && !nOnline && nc.bodies.length >= 1 && nc.bodies.every(b => b && b.seat === undefined) && nc.told.join() === "refused";
    return { ok, detail: brief({ entraSent: c.bodies.map(carries), entraOnline: online, ordinarySent: oc.bodies.map(carries), ordinaryOnline: oOnline,
      noneSent: nc.bodies.map(carries), noneOnline: nOnline, noneTold: nc.told }) };
  }
  /* The desk renews before a session with a run-out certificate: the renewal is asked once, and the session carries the new one. */
  async function deskRenewsScene(mod) {
    const w = await team({ seats: true });
    const seat = { cert: prove(w, "a", DAY) };
    prove(w, "b", DAY);
    w.R.clock.now = seat.cert.until + M;
    prove(w, "b", DAY);
    await sessionAs(w, "b");
    seat.renew = () => certFor(w.desks.a.pub, w.licence, w.R.clock.now, DAY);
    const c = deskChannel(w, "a", seat, mod);
    await cycleOf(c);
    const online = c.ch.online();
    await c.ch.stop();
    const last = c.bodies[c.bodies.length - 1];
    const ok = online && seat.renewals === 1 && !!last && !!last.seat && last.seat.issued === w.R.clock.now;
    return { ok, detail: brief({ online, renewals: seat.renewals, sentIssuedNow: !!last && !!last.seat && last.seat.issued === w.R.clock.now }) };
  }
  /* A removed person's desk: the renewal brings nothing, the relay refuses, and the shell is told once, "refused"; a later cycle says
     nothing more; the desk signed in again opens, and the shell is told "open". */
  async function deskToldScene(mod) {
    const w = await team({ seats: true });
    const seat = { cert: prove(w, "a", DAY) };
    w.R.clock.now = seat.cert.until + M;
    prove(w, "b", DAY);
    await sessionAs(w, "b");
    const c = deskChannel(w, "a", seat, mod);
    await cycleOf(c);
    const refusedOnline = c.ch.online();
    c.ch.kick();
    await c.ch.idle();
    const toldBefore = c.told.slice();
    await c.ch.stop();
    w.R.clock.now += 10 * MIN;
    seat.cert = certFor(w.desks.a.pub, w.licence, w.R.clock.now, DAY);
    await cycleOf(c);
    const back = c.ch.online();
    await c.ch.stop();
    const ok = !refusedOnline && toldBefore.join() === "refused" && back && c.told.join() === "refused,open";
    return { ok, detail: brief({ refusedOnline, toldWhileRefused: toldBefore, signedInAgain: back, told: c.told }) };
  }
  /* A desk whose current certificate the relay refuses (its service key revoked): it renews once and opens with the new one, sent on
     the challenge the refusal left unspent; a renewal that brings the same certificate is not sent again. */
  async function deskRefusedRenewsScene(mod) {
    const w = await team({ seats: true });
    const svc = serviceKey(), now = w.R.clock.now, a = w.desks.a;
    const viaSvc = K.delegationFor(now, { fields: { may: ["licence"], key: { id: svc.id, pub: svc.pub } } });
    w.R.env.REVOKED = revokedText([svc.pub]);
    const seat = { cert: certFor(a.pub, w.licence, now, DAY, { signer: svc, via: viaSvc }) };
    seat.renew = () => certFor(a.pub, w.licence, w.R.clock.now, DAY);
    const c = deskChannel(w, "a", seat, mod);
    await cycleOf(c);
    const online = c.ch.online();
    await c.ch.stop();
    const same = { cert: certFor(a.pub, w.licence, now, DAY, { signer: svc, via: viaSvc }) };
    same.renew = () => same.cert;
    const c2 = deskChannel(w, "a", same, mod);
    await cycleOf(c2);
    const sentSame = c2.bodies.filter(b => b && b.seat).length;
    await c2.ch.stop();
    const ok = online && seat.renewals === 1 && c.bodies.length === 2 && !!c.bodies[1] && !!c.bodies[1].seat && c.bodies[1].seat.via.key.pub === K.DELEGATE.pub
      && c.bodies[0].challenge === c.bodies[1].challenge && !c2.ch.online() && same.renewals === 1 && sentSame === 1;
    return { ok, detail: brief({ online, renewals: seat.renewals, sessions: c.bodies.length, sameChallenge: c.bodies.length === 2 && c.bodies[0].challenge === c.bodies[1].challenge,
      sameRenewalSentAgain: sentSame > 1 }) };
  }
  /* A desk still holding a certificate naming the code, as issued before the mark, is refused seat-lapsed and renews at once: over the
     desk's own channel and the shell's seat glue it asks one renewal and opens with the mark, on an Entra team and an ordinary one. The
     relay refuses the code's shape, alone or beside the mark, by its shape. */
  async function deskOldShapeScene(mod, src) {
    const rows = {};
    for (const [kind, o] of [["entra", { seats: true }], ["ordinary", {}]]) {
      const w = await team(o), a = w.desks.a, at = w.R.clock.now, tm = "t-" + w.rt.slice(0, 8), holder = {};
      const glue = shellGlue(w, a, { held: { provider: "microsoft", cert: codeShaped(certFor(a.pub, w.licence, at, 7 * DAY)), revoked: null },
        service: async () => ({ said: "renewed", cert: certFor(a.pub, w.licence, w.R.clock.now, 7 * DAY) }), team: tm, onRelaySoon: relayRunOn(holder) }, src);
      const c = holder.c = deskChannel(w, "a", { renewMs: 200 }, mod, { shell: glue });
      await cycleOf(c);
      await nap(10);
      await c.ch.idle();
      const shapeOf = b => (!b || !b.seat ? "none" : "mark" in b.seat ? ("code" in b.seat ? "both" : "mark") : "code" in b.seat ? "code" : "neither");
      const row = { online: c.ch.online(), renewals: glue.st.renewCalls, sent: c.bodies.map(shapeOf) };
      row.ok = row.online && row.renewals === 1 && row.sent.join() === "code,mark";
      rows[kind] = row;
      await c.ch.stop();
    }
    {
      const d = keyPair(true), lic = hex(16);
      const why = cert => C.certWhy(cert, d.pub, [lic], T0 + HOUR, K.ROOTS, []);
      const marked = certFor(d.pub, lic, T0, 7 * DAY);
      const shapes = { code: why(codeShaped(marked)), both: why(certFor(d.pub, lic, T0, 7 * DAY, { fields: { code: "ABCDEFGHJKMNPQRS" } })), marked: why(marked) };
      shapes.ok = shapes.code === "shape" && shapes.both === "shape" && shapes.marked === null;
      rows.shapes = shapes;
    }
    return { ok: Object.values(rows).every(r => r.ok), detail: brief(rows) };
  }
  /* A door knock carries the certificate, on an ordinary team and an Entra team, against the relay as it stands: the joining desk's key
     hello (not enrolled) and its knock each carry it, and the request's session opens. */
  async function deskInviteScene(mod) {
    const rows = {};
    for (const [kind, o] of [["ordinary", {}], ["entra", { seats: true }]]) {
      const w = await team(o), j = boxedJoiner(w, "j");
      await doorOf(w, [w.licence]);
      const seat = { cert: certFor(j.pub, w.licence, w.R.clock.now, 7 * DAY) };
      const c = deskChannel(w, "j", seat, mod, { invite: () => ({ door: seat.cert, box: w.leadBox.pub }) });
      await cycleOf(c);
      rows[kind] = { online: c.ch.online(), enrolled: c.ch.enrolled(), requests: storeOf(w).list("inv:").length, key: keyHellos(c).map(carries), knock: doorBodies(c).map(carriesDoor) };
      await c.ch.stop();
    }
    const ok = Object.values(rows).every(r => r.online && !r.enrolled && r.requests === 1 && r.knock.join() === "seat" && r.key.every(k => k === "seat"));
    return { ok, detail: brief(rows) };
  }
  /* The relay asking the invitation's hello for a seat: a desk whose certificate it refuses (its service key revoked) renews once and
     sends the invitation's hello again on the same challenge, which opens and only then is the token marked spent; where the renewal
     brings nothing new, the refusal leaves the token unmarked, the invitation not ended and still unspent at the relay, the shell told
     "refused", and the desk signed in again joins on the same invitation, the shell told "open". */
  function revokedSigner(w) {
    const svc = serviceKey();
    w.R.env.REVOKED = revokedText([svc.pub]);
    return { signer: svc, via: K.delegationFor(w.R.clock.now, { fields: { may: ["licence"], key: { id: svc.id, pub: svc.pub } } }) };
  }
  async function deskInviteRefusedScene(mod) {
    const w = await team({}), j = boxedJoiner(w, "j");
    await doorOf(w, [w.licence]);
    const seat = { cert: certFor(j.pub, w.licence, w.R.clock.now, 7 * DAY, revokedSigner(w)) };
    seat.renew = () => certFor(j.pub, w.licence, w.R.clock.now, 7 * DAY);
    const c = deskChannel(w, "j", seat, mod, { invite: () => ({ door: seat.cert, box: w.leadBox.pub }) });
    await cycleOf(c);
    const t1 = doorBodies(c), renewed = { online: c.ch.online(), renewals: seat.renewals, knock: t1.map(carriesDoor), sameChallenge: t1.length === 2 && t1[0].challenge === t1[1].challenge,
      second: t1.length === 2 && !!t1[1].door && t1[1].door.via.key.pub === K.DELEGATE.pub, requests: storeOf(w).list("inv:").length, told: c.told.slice() };
    await c.ch.stop();
    const w2 = await team({}), j2 = boxedJoiner(w2, "j");
    await doorOf(w2, [w2.licence]);
    const stuck = { cert: certFor(j2.pub, w2.licence, w2.R.clock.now, 7 * DAY, revokedSigner(w2)) };
    stuck.renew = () => stuck.cert;
    const c2 = deskChannel(w2, "j", stuck, mod, { invite: () => ({ door: stuck.cert, box: w2.leadBox.pub }) });
    await cycleOf(c2);
    const refusedRow = { online: c2.ch.online(), requests: storeOf(w2).list("inv:").length, ends: c2.ends.slice(), told: c2.told.slice() };
    await c2.ch.stop();
    w2.R.clock.now += 10 * MIN;
    stuck.cert = certFor(j2.pub, w2.licence, w2.R.clock.now, 7 * DAY);
    await cycleOf(c2);
    const back = { online: c2.ch.online(), requests: storeOf(w2).list("inv:").length, told: c2.told.slice(), ends: c2.ends.slice() };
    await c2.ch.stop();
    const ok = renewed.online && renewed.renewals === 1 && renewed.knock.join() === "seat,seat" && !renewed.sameChallenge && renewed.second && renewed.requests === 1 && renewed.told.length === 0
      && !refusedRow.online && refusedRow.requests === 0 && refusedRow.ends.length === 0 && refusedRow.told.length === 0
      && back.online && back.requests === 1 && back.told.length === 0 && back.ends.length === 0;
    return { ok, detail: brief({ renewed, refused: refusedRow, signedInAgain: back }) };
  }
  /* The resume of a bound invitation carries the certificate: a desk that took an invitation and started again resumes the invitation's
     session by its key hello, which carries it and opens; where the relay refuses the certificate it carries (its service key revoked),
     it is renewed and the resume sent again on the same challenge, and opens. */
  async function deskResumeScene(mod) {
    const rows = {};
    for (const asked of [false, true]) {
      const w = await team({}), j = named(w, "j");
      const first = await joinedUp(w, j, { cert: certFor(j.pub, w.licence, w.R.clock.now, 7 * DAY) }, true, null, mod);
      const took = first.c.ch.online() && !!first.id;
      await first.c.ch.stop();
      w.R.clock.now += 40 * MIN;
      const seat = asked ? { cert: certFor(j.pub, w.licence, w.R.clock.now, 7 * DAY, revokedSigner(w)) } : { cert: certFor(j.pub, w.licence, w.R.clock.now, 7 * DAY) };
      if (asked) seat.renew = () => certFor(j.pub, w.licence, w.R.clock.now, 7 * DAY);
      const again = deskChannel(w, "j", seat, mod, { invite: () => ({ door: seat.cert, box: w.leadBox.pub, inv: first.id }), state: first.c.mirror });
      await cycleOf(again);
      const k = keyHellos(again);
      rows[asked ? "asked" : "asIs"] = { took, online: again.ch.online(), enrolled: again.ch.enrolled(), key: k.map(carries), knocks: doorBodies(again).length,
        sameChallenge: k.length < 2 || k[0].challenge === k[1].challenge, renewals: seat.renewals || 0 };
      await again.ch.stop();
    }
    const a = rows.asIs, s = rows.asked;
    const ok = a.took && a.online && !a.enrolled && a.key.join() === "seat" && a.knocks === 0
      && s.took && s.online && !s.enrolled && s.key.join() === "seat,seat" && s.sameChallenge && s.renewals === 1 && s.knocks === 0;
    return { ok, detail: brief(rows) };
  }
  /* Harmless to every relay out there: on an ordinary team, a key hello, a door request and its resume by
     desks holding certificates give the same answers and leave the same rows as by the same desks holding none, over the relay before
     the ordinary arm and over the core before seats (both fixtures); over this relay the desks holding certificates open all three; a
     stand-in refusing any hello that carries a seat shows the comparison can see a difference. */
  async function harmlessScene() {
    const keys = { lead: keyPair(false), a: keyPair(true), j: keyPair(true), k: keyPair(true), rt: hex(16), pa: "k-" + hex(8), pj: "k-" + hex(8), pk: "k-" + hex(8),
      box: hex(32), leadBox: hex(32), licence: hex(16), inv: hex(16), token: hex(32), seal: crypto.randomBytes(32) };
    const g0 = grantAt(keys.lead.pub, T0);
    /* The relays before the mark take only the code's shape, so the desks before them hold that shape, as desks of their time do. */
    const certs = { a: certFor(keys.a.pub, keys.licence, T0, 7 * DAY), j: certFor(keys.j.pub, keys.licence, T0, 7 * DAY), k: certFor(keys.k.pub, keys.licence, T0, 7 * DAY) };
    const coded = { a: codeShaped(certs.a), j: codeShaped(certs.j), k: codeShaped(certs.k) };
    async function world(core, withSeat, strict) {
      const ADOPT = ["createCore", "judgeCreate", "grantWhy", "grantOk", "judgeLead"], kept = {};
      let built = 0;
      if (core) for (const n of ADOPT) { kept[n] = C[n]; C[n] = core[n]; }
      if (core) C.createCore = (...a) => { built++; return core.createCore(...a); };
      try {
        const R = S.relayEnv({ roots: K.ROOTS });
        R.clock.now = T0;
        const w = { R, rt: keys.rt, lead: keys.lead, rev: 0, licence: keys.licence, desks: {
          a: Object.assign({}, keys.a, { place: keys.pa }), j: Object.assign({}, keys.j, { place: keys.pj }), k: Object.assign({}, keys.k, { place: keys.pk, box: keys.box }) } };
        const made = await call(R, "POST", "/relay/v1/teams", { json: K.createBody(w.rt, w.lead, T0, b => signHex(w.lead, b), { grant: g0 }) });
        const enrolled = await devicesOf(w, ["a"]);
        const door = await call(R, "POST", "/relay/v1/t/" + w.rt + "/door", { json: { refs: [keys.licence], t: T0, sig: signHex(w.lead, C.doorBytes(w.rt, T0, [keys.licence])) } });
        const held = core ? coded : certs, seatOf = n => ({ cert: withSeat ? held[n] : null });
        const x = strict ? { strict: true } : {};
        const out = { setup: [made.status, enrolled.status, door.status], opened: {}, answers: {} };
        const run = async (name, n, more) => {
          const c = deskChannel(w, n, seatOf(n), null, Object.assign({}, x, more || {}));
          await cycleOf(c);
          out.opened[name] = c.ch.online();
          out.answers[name] = c.answers;
          await c.ch.stop();
          return c;
        };
        await run("keyHello", "a");
        await run("doorRequest", "k", { invite: { door: held.k, box: keys.leadBox } });
        R.clock.now += 40 * MIN;
        await run("doorResume", "k", { invite: { door: held.k, box: keys.leadBox } });
        out.built = built;
        out.rows = storeOf(w).dump().map(([k, v]) => redact(k) + "=" + JSON.stringify(redact(v))).sort();
        return out;
      } finally { if (core) for (const n of Object.keys(kept)) C[n] = kept[n]; }
    }
    const before = coreBefore(), beforeRule = coreBefore(BEFORE_RULE);
    if (before === null || beforeRule === null) return { ok: false, detail: "a fixture is not the bytes captured from " + BEFORE.from + " and " + BEFORE_RULE.from };
    const rows = {};
    const same = (p, q) => JSON.stringify([p.setup, p.opened, p.answers, p.rows]) === JSON.stringify([q.setup, q.opened, q.answers, q.rows]);
    for (const [name, core] of [["beforeRule", coreFrom(beforeRule)], ["beforeSeats", coreFrom(before)]]) {
      const none = await world(core, false), held = await world(core, true);
      const firstDiff = Object.keys(none.answers).find(k => JSON.stringify(none.answers[k]) !== JSON.stringify(held.answers[k]))
        || (JSON.stringify(none.rows) !== JSON.stringify(held.rows) ? "rows" : null);
      rows[name] = { setup: held.setup, opened: held.opened, coreBuilt: held.built, same: same(none, held), firstDiff, rows: held.rows.length };
    }
    const here = await world(null, true);
    rows.thisRelay = { setup: here.setup, opened: here.opened };
    /* The control: a relay that refused a hello for carrying a seat would answer differently, and the comparison says so. */
    const noneStrict = await world(null, false, true), heldStrict = await world(null, true, true);
    rows.control = { seesTheDifference: !same(noneStrict, heldStrict) };
    const opensAll = r => r.setup.every(s => s === 200) && Object.values(r.opened).length === 3 && Object.values(r.opened).every(Boolean);
    const ok = opensAll(rows.beforeRule) && rows.beforeRule.same && rows.beforeRule.coreBuilt > 0 && opensAll(rows.beforeSeats) && rows.beforeSeats.same
      && rows.beforeSeats.coreBuilt > 0 && opensAll(rows.thisRelay) && rows.control.seesTheDifference;
    return { ok, detail: brief(rows) };
  }
  /* A desk holding a run-out certificate asks its renewal before the hello, and where the renewal fails
     (it throws) the hello still goes, the run-out certificate in hand, and the cycle ends: over the core before seats it opens exactly
     as a desk holding none; over this relay it is refused seat-lapsed, the shell told refused once, and the next cycle tries again. A
     renewal that never answers is d10a's, answering late d10b's and the bound's option d10c's. */
  async function deskRenewFailsScene(mod) {
    const failing = (w, name) => ({ cert: certFor(w.desks[name].pub, w.licence, w.R.clock.now - 8 * DAY, 7 * DAY), renew: () => { throw new Error("the service did not answer"); } });
    const w = await team({});
    const seat = failing(w, "a"), c = deskChannel(w, "a", seat, mod);
    await cycleOf(c);
    const here = { online: c.ch.online(), sent: keyHellos(c).map(carries), told: c.told.slice(), renewals: seat.renewals || 0, said: c.answers.map(a => a.json && a.json.error) };
    c.ch.kick();
    await c.ch.idle();
    here.second = keyHellos(c).length;
    here.toldAfter = c.told.slice();
    await c.ch.stop();
    const text = coreBefore();
    if (text === null) return { ok: false, detail: "the fixture is not the bytes captured from " + BEFORE.from };
    const old = coreFrom(text), ADOPT = ["createCore", "judgeCreate", "grantWhy", "grantOk", "judgeLead"], kept = {};
    let there = null;
    for (const k of ADOPT) { kept[k] = C[k]; C[k] = old[k]; }
    try {
      const o = await team({});
      const oseat = failing(o, "a"), oc = deskChannel(o, "a", oseat, mod);
      await cycleOf(oc);
      const nc = deskChannel(o, "b", {}, mod);
      await cycleOf(nc);
      there = { online: oc.ch.online(), sent: keyHellos(oc).map(carries), renewals: oseat.renewals || 0, sameAsNone: JSON.stringify(oc.answers) === JSON.stringify(nc.answers) && nc.ch.online() };
      await oc.ch.stop();
      await nc.ch.stop();
    } finally { for (const k of ADOPT) C[k] = kept[k]; }
    const ok = !here.online && here.sent[0] === "seat" && here.renewals >= 1 && here.said[0] === "seat-lapsed" && here.told.join() === "refused"
      && here.second >= 2 && here.toldAfter.join() === "refused" && there.online && there.sent.join() === "seat" && there.renewals >= 1 && there.sameAsNone;
    return { ok, detail: brief({ thisRelay: here, beforeSeats: there }) };
  }
  /* A renewal that never answers, or answers late: the hello waits for it at most seatRenewMs (here a tenth of a second where the product's is
     thirty), then goes with the certificate in hand and the cycle ends, the channel not stuck; the late answer decides nothing already
     done and is the certificate the next hello reads; one that answers in time is used as it always was; the option is read only as a
     positive whole number. Each scene is held to a guard of its own, so a wait without end is a red leg and not a hung suite. */
  const guarded = (ms, work) => new Promise(done => { const t = setTimeout(() => done({ stuck: true }), ms); work().then(v => { clearTimeout(t); done(v); }, e => { clearTimeout(t); done({ threw: String(e && e.message || e) }); }); });
  const nap = ms => new Promise(r => setTimeout(r, ms));
  const aged = w => certFor(w.desks.a.pub, w.licence, w.R.clock.now - 8 * DAY, 7 * DAY);
  async function deskRenewHangsScene(mod) {
    const w = await team({});
    const old = aged(w), seat = { cert: old, renewMs: 100, hold: () => new Promise(() => {}) }, c = deskChannel(w, "a", seat, mod);
    const t0 = Date.now();
    const cycle = await guarded(5000, async () => { await cycleOf(c); return { done: true }; });
    const took = Date.now() - t0;
    if (!cycle.done) return { ok: false, detail: brief({ stuck: !!cycle.stuck, threw: cycle.threw, hellos: c.bodies.length }) };
    const first = c.bodies[0];
    const here = { online: c.ch.online(), sent: keyHellos(c).map(carries), sentOld: !!first && !!first.seat && first.seat.issued === old.issued, told: c.told.slice(), renewals: seat.renewals || 0, took };
    c.ch.kick();
    const again = await guarded(5000, async () => { await c.ch.idle(); return { done: true }; });
    here.second = keyHellos(c).length;
    here.notStuck = !!again.done;
    if (again.done) await c.ch.stop();
    const ok = !here.online && here.sent[0] === "seat" && here.sentOld && here.told.join() === "refused" && here.renewals >= 1 && took >= 90 && took < 4000 && here.notStuck && here.second >= 2;
    return { ok, detail: brief(here) };
  }
  async function deskRenewLateScene(mod) {
    const w = await team({});
    const old = aged(w), fresh = certFor(w.desks.a.pub, w.licence, w.R.clock.now, 7 * DAY);
    const seat = { cert: old, renewMs: 100, hold: () => nap(500), renew: () => fresh };
    const c = deskChannel(w, "a", seat, mod);
    const first = await guarded(5000, async () => { await cycleOf(c); return { done: true }; });
    if (!first.done) return { ok: false, detail: brief({ stuck: !!first.stuck, threw: first.threw }) };
    const row = { online: c.ch.online(), sentOld: !!c.bodies[0] && !!c.bodies[0].seat && c.bodies[0].seat.issued === old.issued, told: c.told.slice() };
    for (let i = 0; i < 50 && seat.cert !== fresh; i++) await nap(100);
    row.lateTaken = seat.cert === fresh;
    c.ch.kick();
    await c.ch.idle();
    const last = c.bodies[c.bodies.length - 1];
    row.nextOnline = c.ch.online();
    row.nextSentFresh = !!last && !!last.seat && last.seat.issued === fresh.issued;
    row.toldAfter = c.told.slice();
    await c.ch.stop();
    /* A renewal that answers in time, well inside a long bound: used as ever, the one hello carrying the new certificate. */
    const o = await team({});
    const nowSeat = { cert: aged(o), renewMs: 5000, hold: () => nap(30), renew: () => certFor(o.desks.a.pub, o.licence, o.R.clock.now, 7 * DAY) };
    const oc = deskChannel(o, "a", nowSeat, mod);
    const t0 = Date.now();
    const quick = await guarded(5000, async () => { await cycleOf(oc); return { done: true }; });
    const inTime = { done: !!quick.done, online: oc.ch.online(), renewals: nowSeat.renewals || 0, carriesNew: !!oc.bodies[0] && !!oc.bodies[0].seat && oc.bodies[0].seat.issued === o.R.clock.now, took: Date.now() - t0 };
    if (quick.done) await oc.ch.stop();
    const ok = !row.online && row.sentOld && row.told[0] === "refused" && row.lateTaken && row.nextOnline && row.nextSentFresh && row.toldAfter.join() === "refused,open"
      && inTime.done && inTime.online && inTime.renewals === 1 && inTime.carriesNew && inTime.took < 3000;
    return { ok, detail: brief({ late: row, inTime }) };
  }
  /* The option is read only as a positive whole number: the delay the channel asks its timer for, recorded through the global timer
     while a renewal that answers at once is waited on, is the option where it is one and thirty seconds where it is anything else
     (absent, zero, negative, fractional, text, infinite), and the timer is cleared where the renewal answered first. */
  async function deskRenewOptionScene(mod) {
    const rows = {}, realSet = globalThis.setTimeout, realClear = globalThis.clearTimeout;
    for (const [name, value, want] of [["100", 100, 100], ["absent", undefined, 30000], ["zero", 0, 30000], ["negative", -5, 30000], ["fraction", 1.5, 30000],
      ["text", "100", 30000], ["infinite", Infinity, 30000], ["nan", NaN, 30000]]) {
      const w = await team({}), seat = { cert: aged(w), hold: () => nap(5), renew: () => certFor(w.desks.a.pub, w.licence, w.R.clock.now, 7 * DAY) };
      if (value !== undefined) seat.renewMs = value;
      const asked = [], cleared = [];
      globalThis.setTimeout = (fn, ms, ...rest) => { const t = realSet(fn, ms, ...rest); if (ms === 100 || ms === 30000) asked.push({ ms, t }); return t; };
      globalThis.clearTimeout = t => { cleared.push(t); return realClear(t); };
      let c = null;
      try { c = deskChannel(w, "a", seat, mod); await cycleOf(c); } finally { globalThis.setTimeout = realSet; globalThis.clearTimeout = realClear; }
      const mine = asked.filter(a => a.ms === want);
      rows[name] = { asked: asked.map(a => a.ms), clearedOnAnswer: mine.length > 0 && mine.every(a => cleared.indexOf(a.t) >= 0), opened: c.ch.online() };
      await c.ch.stop();
    }
    const ok = Object.values(rows).every(r => r.asked.length > 0 && r.clearedOnAnswer && r.opened) && rows["100"].asked.every(ms => ms === 100)
      && Object.keys(rows).filter(k => k !== "100").every(k => rows[k].asked.every(ms => ms === 30000));
    return { ok, detail: brief(rows) };
  }
  await leg("d4a", () => deskRefusedRenewsScene(), "a desk whose current certificate the relay refuses (its service key revoked) renews once and opens with the new one on the same challenge; a renewal bringing the same certificate is not sent again");
  await leg("d1a", () => deskFirstScene(), "the desk sends its certificate from the first hello on every team: on an Entra team its one hello carries it and opens, on an ordinary team its first hello carries it and opens, and a desk holding none sends none and is refused, the shell told");
  await leg("d2a", () => deskRenewsScene(), "a desk whose certificate has run out renews before its session, once, and the session carries the new certificate and opens");
  await leg("d3a", () => deskToldScene(), "a removed person's desk is refused, the shell is told refused once over two cycles, and open once the desk holds a new certificate");
  await leg("d5a", () => deskInviteScene(), "an invitation's hello carries the certificate on an ordinary and an Entra team against the relay as it stands, opens the invitation's session and marks the token spent");
  await leg("d6a", () => deskInviteRefusedScene(), "the relay asking the invitation's hello for a seat: a refused certificate is renewed and sent again on the same challenge, the token marked only once a session opened; a refusal the renewal cannot mend leaves the token unmarked and unspent and the invitation not ended, the shell told refused, then open when the desk joins on the same invitation");
  await leg("d7a", () => deskResumeScene(), "the resume of a bound invitation carries the certificate and opens, and a certificate the relay refuses is renewed and the resume sent again on the same challenge, and opens");
  await leg("d8a", () => harmlessScene(), "a key hello, a door request and its resume by desks holding certificates answer and store exactly as by desks holding none, over the relay before the ordinary arm and over the core before seats, and open all three over this relay; a relay refusing the field would be seen");
  await leg("d9a", () => deskRenewFailsScene(), "a desk whose run-out certificate's renewal fails still sends its hello with that certificate and ends its cycle: over the core before seats it opens exactly as a desk holding none; over this relay it is refused seat-lapsed, the shell told refused once, and the next cycle says hello again");
  await leg("d10a", () => deskRenewHangsScene(), "a desk whose renewal never answers waits for it only the bound, then sends its hello with the certificate in hand and ends its cycle, and the next cycle says hello again: the channel is not stuck");
  await leg("d10b", () => deskRenewLateScene(), "a renewal answering after the bound decides nothing already done: the first hello went with the certificate in hand, the late certificate is what the next hello carries and opens with; a renewal answering in time is used, its one hello carrying the new certificate");
  await leg("d10c", () => deskRenewOptionScene(), "the renewal's bound is the option where it is a positive whole number of milliseconds and thirty seconds otherwise, and its timer is cleared where the renewal answered first");

  /* ---- THE SEAT'S LIFE ON THE CHANNEL: each probe of a review and a step to its side, the desk over this relay ---- */
  /* The lead's answer to request `id` from desk `d`, written on the lead's own session (carrying its seat on an Entra team). */
  async function leadAnswers(w, d, id, answer) {
    const ls = await session(w, w.lead, w.seated ? certFor(w.lead.pub, w.licence, w.R.clock.now, 7 * DAY, { lead: true }) : undefined);
    const key = CH.answerKey(w.leadBox.agree(d.box), { rt: w.rt, inv: id, deskId: d.keyId, deskBox: d.box, leadBox: w.leadBox.pub });
    const body = JSON.stringify({ v: 1, kind: "etiuda-join-answer", answer, inv: id, desk: d.keyId });
    const blob = B.seal({ relayTeamId: w.rt, epoch: 1, teamKey: key, id, writer: { keyId: w.lead.keyId, privateKey: w.lead.privateKey },
      path: CH.ANSWER_NAME, body, counter: 1, place: "root", kind: "file" });
    blob.place = "answer:" + id;
    return putBlob(w, ls.json && ls.json.session, blob);
  }
  const askFile = (c, d) => path.join(c.mirror, "desks", d.place, "join.json");
  const askOn = (c, d, n) => { fs.mkdirSync(path.dirname(askFile(c, d)), { recursive: true }); fs.writeFileSync(askFile(c, d), JSON.stringify({ ask: n || 1 })); };
  const kickOf = async c => { c.ch.kick(); await c.ch.idle(); };
  const waitingSaid = c => c.says.some(l => l === CH.WAITING_SAID);
  const invRow = (w, id) => storeOf(w).get("inv:" + id) || {};
  const knocks = c => c.log.filter(l => / knock$/.test(l));
  /* Desk `d` joins team `w` at the door (opened for the team's licence), and its request goes up in the first cycle.
     `more` adds options to its channel. */
  async function joinedUp(w, d, seat, door, more, mod) {
    await doorOf(w, [w.licence]);
    const j = { id: null, withdrawing: false };
    j.c = deskChannel(w, d.name, seat, mod, Object.assign({
      invite: () => (j.withdrawing ? { door: null, box: w.leadBox.pub, inv: j.id } : Object.assign({ door: seat.cert, box: w.leadBox.pub }, j.id ? { inv: j.id } : {})),
      onDoor: (id, mirror) => { if (j.withdrawing) return; j.id = id; fs.mkdirSync(path.join(mirror, "desks", d.place), { recursive: true }); fs.writeFileSync(path.join(mirror, "desks", d.place, "join.json"), JSON.stringify({ door: id })); },
    }, more || {}));
    await cycleOf(j.c);
    return j;
  }
  const revokedVia = w => {
    const svc = serviceKey();
    return { svc, signer: svc, via: K.delegationFor(w.R.clock.now, { fields: { may: ["licence"], key: { id: svc.id, pub: svc.pub } } }) };
  };
  /* Finding 2: a desk waiting for the lead's answer whose certificate the relay stops taking (its service key revoked) renews on the channel,
     on the challenge the refusal left, and reads the answer, by invitation and at the door, on an ordinary and an Entra team; one whose
     certificate ended and cannot renew is told refused and never said to wait; one whose ended certificate renews reads the answer. */
  async function waitingSeatScene(mod) {
    const rows = {};
    for (const [kind, o, door, how] of [["ordinary-revoked", {}, false, "revoked"], ["entra-revoked", { seats: true }, false, "revoked"],
      ["door-revoked", {}, true, "revoked"], ["ordinary-ended", {}, false, "ended"], ["ordinary-ended-renews", {}, false, "renews"]]) {
      const w = await team(o);
      w.seated = !!o.seats;
      const d = named(w, "j"), now = w.R.clock.now, r = revokedVia(w);
      const seat = how === "revoked" ? { cert: certFor(d.pub, w.licence, now, 7 * DAY, { signer: r.signer, via: r.via }) } : { cert: certFor(d.pub, w.licence, now, HOUR) };
      seat.renew = how === "ended" ? () => seat.cert : () => certFor(d.pub, w.licence, w.R.clock.now, 7 * DAY);
      const j = await joinedUp(w, d, seat, door, null, mod);
      const up = invRow(w, j.id).uploaded === true;
      const answered = (await leadAnswers(w, d, j.id, "refused")).status;
      if (how === "revoked") { w.R.env.REVOKED = revokedText([r.svc.pub]); w.R.clock.now += 5 * MIN; }
      else w.R.clock.now = seat.cert.until + 10 * MIN;
      const before = seat.renewals || 0;
      j.c.says.length = 0;
      await kickOf(j.c);
      const row = { up, answered, got: j.c.got.slice(), told: j.c.told.slice(), waitingSaid: waitingSaid(j.c), renewals: (seat.renewals || 0) - before };
      row.ok = up && answered === 200 && !row.waitingSaid && (how === "ended" ? row.got.length === 0 && row.told.join() === "refused"
        : row.got.join() === "refused" && row.told.length === 0 && row.renewals === 1);
      await j.c.ch.stop();
      rows[kind] = row;
    }
    return { ok: Object.values(rows).every(r => r.ok), detail: brief(rows) };
  }
  /* Findings 3 and 6 and the withdrawal's own way in: a desk whose certificate ended (or whose service key was revoked) while its request
     waited takes the request back on the session it asks for that alone, holds no session after, and, given a current certificate a minute
     later, sends its request again in that cycle on a fresh hello, never the withdrawal's session; the door's request the same. */
  async function deskWithdrawScene(mod) {
    const rows = {};
    for (const [kind, door, how] of [["token-ended", false, "ended"], ["token-revoked", false, "revoked"], ["door-ended", true, "ended"]]) {
      const w = await team({}), d = named(w, "j"), now = w.R.clock.now, r = revokedVia(w);
      const seat = how === "revoked" ? { cert: certFor(d.pub, w.licence, now, 7 * DAY, { signer: r.signer, via: r.via }) } : { cert: certFor(d.pub, w.licence, now, HOUR) };
      seat.renew = () => seat.cert;
      const j = await joinedUp(w, d, seat, door, null, mod);
      const up = invRow(w, j.id).uploaded === true;
      if (how === "revoked") { w.R.env.REVOKED = revokedText([r.svc.pub]); w.R.clock.now += 5 * MIN; } else w.R.clock.now = seat.cert.until + 10 * MIN;
      if (door) j.withdrawing = true;
      fs.unlinkSync(askFile(j.c, d));
      await kickOf(j.c);
      const after = invRow(w, j.id), row = { up, withdrawn: after.withdrawn === true && after.uploaded === false, heldAfter: j.c.ch.online(),
        asked: j.c.log.filter(l => / withdraw$/.test(l)).map(l => l.split(" ")[2]), told: j.c.told.slice() };
      row.ok = up && row.withdrawn && !row.heldAfter && row.asked.length >= 1 && row.asked.every(x => x === "200") && row.told.join() === "refused";
      if (!door) {
        w.R.clock.now += MIN;
        seat.cert = certFor(d.pub, w.licence, w.R.clock.now, 7 * DAY);
        askOn(j.c, d, 2);
        const mark = j.c.log.length;
        await kickOf(j.c);
        const again = j.c.log.slice(mark);
        row.againUp = invRow(w, j.id).uploaded === true;
        row.again = again;
        row.toldAfter = j.c.told.slice();
        row.ok = row.ok && row.againUp && !again.some(l => /^GET since 403:seat-lapsed/.test(l)) && /^POST hello 200$/.test(again[0] || "") && row.toldAfter.join() === "refused,open";
      }
      await j.c.ch.stop();
      rows[kind] = row;
    }
    return { ok: Object.values(rows).every(r => r.ok), detail: brief(rows) };
  }
  /* Finding 6: an open session the relay stops taking for its seat (403 seat-lapsed) is opened again at once, in the same cycle: an ordinary
     team gated mid-session reads on with the certificate its renewal brings, one with none new is told refused at once, and an Entra
     desk's run-out session past the margin reads on with its renewed certificate. The new one comes by the renewal, not in hand before
     the cycle: a certificate already replaced drops the session before any call (seatMoved in shell/relay/channel.cjs). */
  async function reopenScene(mod) {
    const rows = {};
    for (const kind of ["gated-renewed", "gated-none", "entra-runout"]) {
      const entra = kind === "entra-runout", w = await team(entra ? { seats: true } : {}), a = w.desks.a;
      const seat = entra ? { cert: certFor(a.pub, w.licence, T0, HOUR) } : { cert: certFor(a.pub, hex(16), w.R.clock.now, 7 * DAY) };
      seat.renew = () => seat.cert;
      if (entra) w.R.clock.now = T0 + 2 * HOUR;
      const c = deskChannel(w, "a", seat, mod);
      await cycleOf(c);
      const first = c.ch.online();
      w.R.clock.now += 5 * MIN;
      if (entra) { prove(w, "c", DAY); await sessionAs(w, "c"); }
      else await renew(w, grantAt(w.lead.pub, w.R.clock.now, { licence: w.licence, live: w.R.clock.now }));
      if (kind !== "gated-none") { const renewed = certFor(a.pub, w.licence, w.R.clock.now, DAY); seat.renew = () => renewed; }
      const mark = c.log.length, before = seat.renewals || 0;
      await kickOf(c);
      const cycle = c.log.slice(mark);
      const row = { first, cycle, told: c.told.slice(), online: c.ch.online(), renewals: (seat.renewals || 0) - before };
      const reopened = /^GET since 403:seat-lapsed$/.test(cycle[0] || "") && cycle[1] === "POST hello 200";
      row.ok = first && reopened && (kind === "gated-none" ? row.told.join() === "refused" && row.renewals === 1
        : row.told.length === 0 && row.online && cycle.includes("GET since 200"));
      await c.ch.stop();
      rows[kind] = row;
    }
    return { ok: Object.values(rows).every(r => r.ok), detail: brief(rows) };
  }
  /* Finding 5: a desk holding no certificate, refused for it, asks the renewal once and goes again on the same challenge: on an ordinary
     team and on an Entra team; and where the renewal brings none it is told refused, one renewal for that hello. */
  async function noneSeatScene(mod) {
    const rows = {};
    for (const kind of ["ordinary", "entra", "none-stays"]) {
      const w = await team(kind === "entra" ? { seats: true } : {});
      const d = w.desks.a;
      const seat = { cert: null };
      if (kind !== "none-stays") seat.renew = () => certFor(d.pub, w.licence, w.R.clock.now, 7 * DAY);
      const c = deskChannel(w, "a", seat, mod);
      await cycleOf(c);
      const refusedThen = c.answers.filter(x => x.status === 403 && x.json && x.json.error === "seat-lapsed").length;
      const row = { online: c.ch.online(), renewals: seat.renewals || 0, told: c.told.slice(), refusedThen };
      row.ok = kind === "none-stays" ? !row.online && row.renewals === 1 && row.told.join() === "refused"
        : row.online && row.renewals === 1 && row.told.length === 0 && refusedThen === 1;
      await c.ch.stop();
      rows[kind] = row;
    }
    return { ok: Object.values(rows).every(r => r.ok), detail: brief(rows) };
  }
  /* Finding 4 and the door's refusal: a certificate that ends while the session opens is renewed and the knock carries the renewed one, once;
     a knock refused while its certificate's service key is revoked renews once and knocks again, and the request opens; a stranger (a licence
     the door does not name) is turned away once a renewed certificate is refused too, knocking twice; one whose renewal brings the same
     certificate is not turned away and does not knock with it again. */
  async function doorSeatScene(mod) {
    const rows = {};
    for (const kind of ["race", "revoked", "stranger", "stranger-same"]) {
      const w = await team({}), d = named(w, "k"), now = w.R.clock.now, r = revokedVia(w);
      await doorOf(w, [kind.startsWith("stranger") ? hex(16) : w.licence]);
      const old = certFor(d.pub, w.licence, now - 7 * DAY + 1, 7 * DAY);
      const seat = kind === "race" ? { cert: old } : kind === "revoked" ? { cert: certFor(d.pub, w.licence, now, 7 * DAY, { signer: r.signer, via: r.via }) }
        : { cert: certFor(d.pub, w.licence, now - MIN, 7 * DAY) };
      seat.renew = kind === "stranger-same" ? () => seat.cert : () => certFor(d.pub, w.licence, w.R.clock.now, 7 * DAY);
      if (kind === "revoked") w.R.env.REVOKED = revokedText([r.svc.pub]);
      let crossed = false;
      const c = deskChannel(w, "k", seat, mod, {
        invite: () => ({ door: seat.cert, box: w.leadBox.pub }),
        intercept: (m, rel) => { if (kind === "race" && rel === "hello" && !crossed) { crossed = true; w.R.clock.now = old.until; } return null; },
      });
      await cycleOf(c);
      if (kind === "stranger-same") { w.R.clock.now += MIN; await kickOf(c); }
      const k = knocks(c).map(l => l.split(" ")[2]);
      const row = { knocks: k, ends: c.ends.slice(), doors: c.doors.length, renewals: seat.renewals || 0 };
      row.ok = kind === "race" ? k.join() === "200" && row.ends.length === 0 && row.doors === 1 && row.renewals === 1
        : kind === "revoked" ? k.join() === "403:not-enrolled,200" && row.ends.length === 0 && row.doors === 1 && row.renewals === 1
        : kind === "stranger" ? k.join() === "403:not-enrolled,403:not-enrolled" && row.ends.join() === "turned" && row.doors === 0
        : k.join() === "403:not-enrolled" && row.ends.length === 0 && row.doors === 0;
      await c.ch.stop();
      rows[kind] = row;
    }
    return { ok: Object.values(rows).every(r => r.ok), detail: brief(rows) };
  }
  /* A desk a move began a join for knocks at a door that names no licence with the move door its invitation carries, and the relay
     opens its request; the same desk with no move door is a stranger there. */
  async function doorMoveScene(mod) {
    const rows = {};
    for (const kind of ["move", "none"]) {
      const w = await team({}), d = named(w, "k"), seat = { cert: certFor(d.pub, w.licence, w.R.clock.now, 7 * DAY) };
      seat.renew = () => seat.cert;
      const move = moveOf(seat.cert, { rt: w.rt });
      const c = deskChannel(w, "k", seat, mod, { invite: () => Object.assign({ door: seat.cert, box: w.leadBox.pub }, kind === "move" ? { move } : {}) });
      await cycleOf(c);
      const k = knocks(c).map(l => l.split(" ")[2]);
      const row = { knocks: k, doors: c.doors.length };
      row.ok = kind === "move" ? k.join() === "200" && row.doors === 1 : k[0] === "403:not-enrolled" && row.doors === 0;
      await c.ch.stop();
      rows[kind] = row;
    }
    return { ok: Object.values(rows).every(r => r.ok), detail: brief(rows) };
  }
  /* A desk working on a team the service then ends (team-end) reads its next refused hello as the team ended, not as a lapse or this
     key's removal; a desk whose own key the relay does not know, on a team that stands, never reads it so. */
  async function teamEndedScene(mod) {
    const w = await team({});
    const c = deskChannel(w, "a", { cert: prove(w, "a", 7 * DAY) }, mod);
    await cycleOf(c);
    const before = c.ch.lapse(), online = c.ch.online();
    const told = await postFreed(w, teamEndOf(w, w.R.clock.now));
    w.R.clock.now += MIN;
    await kickOf(c);
    const after = c.ch.lapse();
    await c.ch.stop();
    const o = await team({});
    const nc = deskChannel(o, "b", { cert: prove(o, "b", 7 * DAY) }, mod);
    await cycleOf(nc);
    const stranger = nc.ch.lapse();
    await nc.ch.stop();
    const ok = online && before === null && told.status === 200 && !!after && after.step === "ended" && !(stranger && stranger.step === "ended");
    return { ok, detail: brief({ online, before, told: told.status, after: after && after.step, stranger: stranger && stranger.step }) };
  }
  /* A waiting desk whose session the relay stops taking at the answer's fetch (401, or 403 seat-lapsed) lets the session go and is not said to
     wait; the next cycle says hello again and waits as before; an answer not yet written (404) is the wait, said. */
  async function answerGoneScene(mod) {
    const rows = {};
    for (const [kind, status, error] of [["no-hello", 401, "no-hello"], ["seat-lapsed", 403, "seat-lapsed"], ["missing", 0, ""]]) {
      const w = await team({}), d = named(w, "j"), seat = { cert: certFor(d.pub, w.licence, w.R.clock.now, 7 * DAY) };
      const arm = { on: false, id: null };
      const j = await joinedUp(w, d, seat, false, { intercept: (m, rel) => (arm.on && status && m === "GET" && rel === "b/" + arm.id ? (arm.on = false, { status, error }) : null) }, mod);
      arm.id = j.id;
      arm.on = true;
      j.c.says.length = 0;
      await kickOf(j.c);
      const row = { waitingSaid: waitingSaid(j.c), heldAfter: j.c.ch.online() };
      j.c.says.length = 0;
      await kickOf(j.c);
      row.nextWaitingSaid = waitingSaid(j.c);
      row.nextHeld = j.c.ch.online();
      row.ok = status ? !row.waitingSaid && !row.heldAfter && row.nextWaitingSaid && row.nextHeld : row.waitingSaid && row.heldAfter;
      await j.c.ch.stop();
      rows[kind] = row;
    }
    return { ok: Object.values(rows).every(r => r.ok), detail: brief(rows) };
  }
  /* A withdrawal the relay committed whose 200 reply never came: the desk's next cycle settles it and sends nothing again, on an expired
     certificate, on a renewed one, on a renewed one while the team's door is full, and on a renewed one past the request's keep, where the
     relay no longer binds the key and the withdrawal is refused for good. `j.withdrawing` stands for the shell's join, whose request file
     is written only while it is not withdrawing (signinDoorKept). */
  async function lostWithdrawal(w, d, seat, mod) {
    const arm = { on: false };
    const j = await joinedUp(w, d, seat, false, { lose: (m, rel, status) => { if (arm.on && m === "PUT" && status === 200) { arm.on = false; return true; } return false; } }, mod);
    const up = invRow(w, j.id).uploaded === true;
    w.R.clock.now = seat.cert.until + 10 * MIN;
    fs.unlinkSync(askFile(j.c, d));
    j.withdrawing = true;
    const told0 = j.c.withdrawn.length;
    arm.on = true;
    await kickOf(j.c);
    return { j, up, told0, lost: invRow(w, j.id), told: j.c.withdrawn.length };
  }
  async function withdrawLostTwiceScene(mod) {
    const rows = {};
    for (const how of ["expired", "renewed", "door-full", "past-keep"]) {
      const w = await team({}), d = named(w, "j"), seat = { cert: certFor(d.pub, w.licence, w.R.clock.now, HOUR) };
      seat.renew = () => seat.cert;
      const person = seat.cert.person;
      const { j, up, told0, lost, told } = await lostWithdrawal(w, d, seat, mod);
      if (how === "past-keep") w.R.clock.now += KEEP_MS + HOUR;
      if (how !== "expired") { w.R.clock.now += MIN; seat.cert = certFor(d.pub, w.licence, w.R.clock.now, 7 * DAY); }
      /* Three live requests of the same person at the door, so the withdrawn request's slot, were it asked again, is full. */
      if (how === "door-full") for (let i = 0; i < 3; i++) { const k = keyPair(true); await knockWith(w, k, certFor(k.pub, w.licence, w.R.clock.now, 7 * DAY, { person })); }
      const mark = j.c.log.length, unkept0 = j.c.unkept.length;
      await kickOf(j.c);
      const settled = how === "past-keep" ? j.c.unkept.length > unkept0 : j.c.withdrawn.length > told, again = j.c.log.slice(mark).length;
      await kickOf(j.c);
      const quiet = !j.c.log.slice(mark + again).some(l => /^PUT /.test(l));
      const owed = how === "past-keep" ? !j.c.ch.program.unkept(j.id) : j.c.ch.program.state().invited === true;
      const row = { up, committed: lost.withdrawn === true && lost.uploaded === false, told, settled, owed, quiet, log: j.c.log.slice(-8) };
      row.ok = up && row.committed && told === told0 && settled && !row.owed && quiet;
      await j.c.ch.stop();
      rows[how] = row;
    }
    return { ok: Object.values(rows).every(r => r.ok), detail: brief(rows) };
  }
  /* Asking again on the same team after a withdrawal whose reply was lost and which the next cycle settled: the join ended, the person
     asks at the same door, the request goes up again on the same key, the lead's answer to it is taken and the desk reads it. */
  async function askAfterLostScene(mod) {
    const w = await team({}), d = named(w, "j"), seat = { cert: certFor(d.pub, w.licence, w.R.clock.now, HOUR) };
    seat.renew = () => seat.cert;
    const { j, up } = await lostWithdrawal(w, d, seat, mod);
    w.R.clock.now += MIN;
    seat.cert = certFor(d.pub, w.licence, w.R.clock.now, 7 * DAY);
    await kickOf(j.c);
    const settled = j.c.withdrawn.length > 0;
    /* The shell's join ends with the settled withdrawal; asking again starts a join that knows no request id until the relay names one. */
    await j.c.ch.stop();
    w.R.clock.now += MIN;
    const k = { id: null };
    const c = deskChannel(w, d.name, seat, mod, { state: j.c.mirror,
      invite: () => Object.assign({ door: seat.cert, box: w.leadBox.pub }, k.id ? { inv: k.id } : {}),
      onDoor: (id, mirror) => { k.id = id; fs.mkdirSync(path.join(mirror, "desks", d.place), { recursive: true }); fs.writeFileSync(path.join(mirror, "desks", d.place, "join.json"), JSON.stringify({ door: id, again: true })); } });
    await cycleOf(c);
    const askedUp = !!k.id && invRow(w, k.id).uploaded === true && invRow(w, k.id).withdrawn !== true;
    const answered = k.id ? (await leadAnswers(w, d, k.id, "joined")).status : 0;
    w.R.clock.now += MIN;
    await kickOf(c);
    const row = { up, settled, same: k.id === j.id, askedUp, answered, got: c.got.slice(), log: c.log.slice(-6) };
    row.ok = up && settled && askedUp && answered === 200 && row.got.length === 1;
    await c.ch.stop();
    return { ok: row.ok, detail: brief({ door: row }) };
  }
  /* A withdrawal the shell waits on where no request of this door join went up: the channel settles it in its
     next cycle with no seated session to open, at a door, the certificate run out. */
  async function unsentWithdrawScene(mod) {
    const w = await team({}), d = named(w, "j"), seat = { cert: certFor(d.pub, w.licence, w.R.clock.now, HOUR) };
    seat.renew = () => seat.cert;
    const st = { withdrawing: false, id: null };
    await doorOf(w, [w.licence]);
    const c = deskChannel(w, d.name, seat, mod, { invite: () => (st.withdrawing ? { door: null, box: w.leadBox.pub, inv: st.id } : Object.assign({ door: seat.cert, box: w.leadBox.pub }, st.id ? { inv: st.id } : {})),
      onDoor: id => { st.id = id; } });
    await cycleOf(c);
    const bound = !!st.id;
    const told = c.withdrawn.length;
    st.withdrawing = true;
    w.R.clock.now = seat.cert.until + 40 * MIN;
    await kickOf(c);
    const row = { bound, up: invRow(w, st.id).uploaded === true, told, settled: c.withdrawn.length > told, log: c.log.slice(-3) };
    row.ok = bound && !row.up && row.settled;
    await c.ch.stop();
    return { ok: row.ok, detail: brief({ door: row }) };
  }
  await leg("d11a", () => waitingSeatScene(), "finding 2: a desk waiting for the lead's answer whose certificate the relay stops taking renews on the channel on the challenge the refusal left and reads the answer, by invitation and at the door, on an ordinary and an Entra team, never said to wait; one whose certificate ended and cannot renew is told refused and never said to wait; one whose ended certificate renews reads the answer");
  await leg("d12a", () => deskWithdrawScene(), "findings 3 and 6: a desk whose certificate ended or was revoked while its request waited takes it back on the session it asks for that alone, holds no session after, and given a current certificate a minute later sends its request again in that cycle on a fresh hello; the door's request is taken back the same way");
  await leg("d13a", () => reopenScene(), "finding 6: a session the relay stops taking for its seat is opened again in the same cycle: an ordinary team gated mid-session reads on with the certificate its renewal brings, with none new the desk is told refused at once, and an Entra desk's run-out session past the margin reads on with its renewed certificate");
  await leg("d14a", () => noneSeatScene(), "finding 5: a desk holding no certificate, refused for it, asks the renewal once and goes again on the same challenge and opens, on an ordinary team and on an Entra team; where the renewal brings none it is told refused after one renewal");
  await leg("d15a", () => doorSeatScene(), "finding 4 and the door's refusal: a certificate ending while the session opens is renewed and the one knock carries the renewed one; a knock refused while its service key is revoked renews once and knocks again, and the request opens; a stranger to the door is turned away once a renewed certificate is refused too, and one whose renewal brings the same certificate is neither turned away nor knocks again with it the next cycle");
  await leg("d15b", () => doorMoveScene(), "a move's join knocks with the move door its invitation carries and opens a request at a door that names no licence; with none it is a stranger there");
  await leg("d15c", () => teamEndedScene(), "a desk working on a team the service ends reads its next refused hello as the team ended; a desk whose key a standing team does not know never does");
  await leg("d16a", () => answerGoneScene(), "a waiting desk whose session the relay stops taking at the answer's fetch (401, 403 seat-lapsed) lets it go and is not said to wait, and waits again the next cycle; an answer not yet written is the wait, said");
  await leg("d32a", () => withdrawLostTwiceScene(), "a withdrawal the relay committed whose reply was lost settles at the desk's next cycle, on an expired certificate, on a renewed one, on a renewed one while the team's door is full, and on a renewed one past the request's keep, refused for good there; the join no longer withdrawing and nothing sent again");
  await leg("d32b", () => askAfterLostScene(), "asking again on the same team after a withdrawal whose reply was lost: the request goes up again, the lead's answer to it is taken, and the desk reads it");
  await leg("d33a", () => unsentWithdrawScene(), "a withdrawal owed where no request went up (a token bound or a door knocked, no join.json uploaded) settles in the next cycle with the certificate run out, the join no longer withdrawing");

  /* ---- THE SECOND ROUND (a review of ba2c3087): each of its twelve probes as a check, and the first review's two left (W5, L4). A probe
     of a fault left open runs and SKIPs, naming the fault, while the fault stands, and is ok once it does not. The shell's
     own seat glue (signinRelaySeatTold, signinRelaySeatClear, signinSeatRenew, signinRenewNow, signinSeatCert, signinDoorInvite) is
     sliced from shell/main.js and run beside the channel over this relay, its neighbours stood in. ---- */
  const MAIN_FILE = path.join(ROOT, "shell", "main.js");
  const MAIN_NOW = shellText(MAIN_FILE);
  const mainSlice = (whole, name) => {
    const src = fileOf(whole, t => t.indexOf("\nfunction " + name + "(") >= 0 || t.indexOf("\nasync function " + name + "(") >= 0, "function " + name);
    let at = src.indexOf("\nfunction " + name + "(");
    if (at < 0) at = src.indexOf("\nasync function " + name + "(");
    const end = at < 0 ? -1 : src.indexOf("\n}\n", at);
    if (end < 0) throw new Error("shell/main.js names no " + name);
    return src.slice(at + 1, end + 2);
  };
  const GLUE = ["signinRelaySeatTold", "signinRelaySeatClear", "signinSeatRenew", "signinRenewNow", "signinSeatCert", "signinRevokedHas", "signinDoorInvite"];
  /* `o`: held (signinState's), service(n) the licence service's answer to the nth renewal ({said, cert}), team, join (a door join's relay
     part, or none), onRelaySoon(). Answers the shell's own functions, its renewals counted (st.renewCalls), and its notice and throttle. */
  function shellGlue(w, d, o, src) {
    const st = { held: o.held, relaySoon: 0, renewCalls: 0 };
    const stands = {
      Date: { now: () => w.R.clock.now + (o.skew ? o.skew.ms : 0) }, harnessLaunch: () => false, signinLabHeld: () => false, signinFlush: () => {},
      signinState: () => st, signinOutAgain: async () => {}, storeEndAgain: () => Promise.resolve(false),
      signinOffered: () => [{ id: "microsoft" }], branchIdentity: () => ({ id: d.keyId, key: d.pub }),
      signinIdentity: () => ({ id: d.keyId, key: d.pub }),
      signinRenewHeld: async (io, p, key, held) => {
        const a = await o.service(++st.renewCalls);
        return { said: a.said, held: a.cert ? Object.assign({}, held, { cert: a.cert }) : a.said === "no-role" ? Object.assign({}, held, { cert: null, said: "no-role" })
          : a.said === "signin" ? Object.assign({}, held, { cert: null, freed: w.R.clock.now, ask: true, refresh: "" })
          : a.reached === false ? Object.assign({}, held, { reached: false }) : held };
      },
      signinIo: () => ({}), signinRevokedNext: (a, b) => b || a, signinSave: () => {}, tellSignin: () => {}, storeLeaveNow: () => {}, storeTurn: () => {},
      relaySoon: () => { st.relaySoon++; if (o.onRelaySoon) o.onRelaySoon(); },
      signinCertOk: (c, k) => !!c && c.desk === k, signinCertEarly: (c, n) => !!c && c.issued > n + 5 * MIN,
      signinDoorAddressOk: () => true, SIGNIN_DESK_PACKED: true, getJoin: () => (o.join ? { team: o.team, invite: { relay: o.join } } : null),
    };
    const names = Object.keys(stands);
    const from = src || MAIN_NOW, glue = GLUE.concat(from.indexOf("\nasync function signinPressNow(") >= 0 ? ["signinPressNow"] : [], from.indexOf("\nfunction signinSeatTaken(") >= 0 ? ["signinSeatTaken"] : []);
    const text = "const SIGNIN_SEAT_RENEW_MS = 60 * 60 * 1000, SIGNIN_SEAT_RETRY_MS = 5 * 60 * 1000, SIGNIN_PRESS_GAP_MS = 30 * 1000;\n"
      + "let signinRelaySeatTeam = '', signinSeatRenewAt = 0, signinRenewing = null, signinBusy = false, signinSaid = '', relayPressOwed = false, signinPressAt = 0, signinSeatTakenAt = 0;\n"
      + glue.map(n => mainSlice(from, n)).join("\n").replace("const j = teamJoin,", "const j = getJoin(),")
      + "\nreturn { " + glue.join(", ") + ", notice: () => signinRelaySeatTeam, throttle: () => signinSeatRenewAt,"
      + " pressOwed: () => { const v = relayPressOwed; relayPressOwed = false; return v; } };";
    return Object.assign(new Function(...names, text)(...names.map(n => stands[n])), { st });
  }
  /* What relayRun does with a channel it keeps (shell/main.js): kicked where it is online, started where it is not. */
  const relayRunOn = holder => () => setTimeout(() => { const c = holder.c; if (!c) return; if (c.ch.online()) c.ch.kick(); else c.ch.start(); }, 0);
  const svcCert = (w, d, at, r) => certFor(d.pub, w.licence, at, 7 * DAY, { signer: r.signer, via: r.via });
  const revokedList = r => JSON.parse(revokedText([r.svc.pub]));
  /* The first review's two left: W5, a session ending at its certificate's end renews on the 401 in the same cycle; L4, a lapsed team's
     joining desk whose certificate ended takes its request back through the channel. */
  async function firstLeftScene(mod) {
    const rows = {};
    {
      const w = await team({}), a = w.desks.a;
      const seat = { cert: certFor(a.pub, hex(16), T0 - 7 * DAY + 10 * MIN, 7 * DAY) };
      seat.renew = () => certFor(a.pub, hex(16), w.R.clock.now, 7 * DAY);
      const c = deskChannel(w, "a", seat, mod);
      await cycleOf(c);
      w.R.clock.now = seat.cert.until;
      const mark = c.log.length;
      await kickOf(c);
      rows.W5 = { cycle: c.log.slice(mark), online: c.ch.online(), told: c.told.slice() };
      rows.W5.ok = rows.W5.cycle[0] === "GET since 401:no-hello" && rows.W5.cycle.includes("POST session 200") && rows.W5.online && rows.W5.told.length === 0;
      await c.ch.stop();
    }
    {
      const w = await team({ paid: false, until: T0 + 5 * DAY });
      const d = named(w, "j"), seat = { cert: certFor(d.pub, w.licence, w.R.clock.now, HOUR) };
      seat.renew = () => seat.cert;
      const j = await joinedUp(w, d, seat, false, null, mod);
      const up = invRow(w, j.id).uploaded === true;
      w.R.clock.now = T0 + 6 * DAY;
      fs.unlinkSync(askFile(j.c, d));
      await kickOf(j.c);
      const row = invRow(w, j.id);
      rows.L4 = { up, withdrawn: row.withdrawn === true && row.uploaded === false };
      rows.L4.ok = up && rows.L4.withdrawn;
      await j.c.ch.stop();
    }
    return { ok: Object.values(rows).every(r => r.ok), detail: brief(rows) };
  }
  /* Finding 2 with 12 (the door's glue): a signed-in desk whose door join has no certificate it may knock with (none yet, one for another
     desk key, one its own list revokes) asks the renewal through the channel, awaited, and knocks in that cycle when one comes; the shell's
     invite() asks none itself, so a still-revoked renewal is asked once an hour, not at every read; a signed-out desk asks none; and a wrong
     relay team id is refused before anything is asked. */
  async function doorGlueScene(mod, src) {
    const rows = {};
    for (const kind of ["signed-out", "no-cert", "no-cert-refused", "revoked-still", "wrong-key"]) {
      const w = await team({}), d = named(w, "k"), r = revokedVia(w), at = w.R.clock.now, tm = "t-" + w.rt.slice(0, 8);
      await doorOf(w, [w.licence]);
      const good = () => certFor(d.pub, w.licence, w.R.clock.now, 7 * DAY);
      const held = kind === "signed-out" ? null : kind === "revoked-still" ? { provider: "microsoft", cert: svcCert(w, d, at, r), revoked: revokedList(r) }
        : kind === "wrong-key" ? { provider: "microsoft", cert: certFor(keyPair(true).pub, w.licence, at, 7 * DAY), revoked: null } : { provider: "microsoft", cert: null, revoked: null };
      const service = kind === "no-cert" ? async () => { await nap(30); return { said: "renewed", cert: good() }; }
        : kind === "no-cert-refused" ? async () => ({ said: "no-role", cert: null })
        : kind === "revoked-still" ? async n => ({ said: "renewed", cert: svcCert(w, d, at + n * 1000, r) })
        : async () => ({ said: "renewed", cert: good() });
      const join = { rt: w.rt, url: "https://etiuda.dev/relay/v1", door: true, box: w.leadBox.pub };
      const glue = shellGlue(w, d, { held, service, team: tm, join }, src);
      const c = deskChannel(w, "k", { renewMs: 200 }, mod, { shell: glue, invite: () => glue.signinDoorInvite(tm, w.rt), onDoor: id => { join.inv = id; } });
      await cycleOf(c);
      const c1 = { doors: c.doors.length, renewals: glue.st.renewCalls, ends: c.ends.slice() };
      await nap(60);
      w.R.clock.now += MIN;
      await kickOf(c);
      const c2 = { doors: c.doors.length, renewals: glue.st.renewCalls, ends: c.ends.slice() };
      await c.ch.stop();
      const row = { c1, c2 };
      row.ok = kind === "signed-out" ? c2.renewals === 0 && c2.doors === 0
        : kind === "no-cert" || kind === "wrong-key" ? c1.doors === 1 && c1.renewals === 1
        : c1.renewals === 1 && c2.renewals === 1 && c2.doors === 0 && c2.ends.length === 0;
      rows[kind] = row;
    }
    {
      const w = await team({}), d = named(w, "k"), tm = "t-" + w.rt.slice(0, 8);
      const glue = shellGlue(w, d, { held: { provider: "microsoft", cert: null, revoked: null }, service: async () => ({ said: "renewed", cert: null }), team: tm,
        join: { rt: w.rt, url: "https://etiuda.dev/relay/v1", door: true, box: w.leadBox.pub } }, src);
      const wrong = glue.signinDoorInvite(tm, hex(16)), right = glue.signinDoorInvite(tm, w.rt);
      await nap(5);
      rows.guards = { wrongRt: wrong, knocksRight: !!(right && right.door), renewals: glue.st.renewCalls };
      rows.guards.ok = wrong === null && !rows.guards.knocksRight && glue.st.renewCalls === 0;
    }
    return { ok: Object.values(rows).every(r => r.ok), detail: brief(rows) };
  }
  /* Finding 7: a renewal that brings a certificate the relay still refuses keeps the refusal notice and the hour's throttle: an Entra desk
     given another licence's certificate at every renewal asks one renewal in three polls a minute apart and keeps the notice; a waiting desk
     whose service key is revoked while the service still signs with it asks one in two polls, and its renewals start no cycle of their own;
     the person's own Check now resets the throttle and keeps the notice; a sign out ends it. */
  async function noticeScene(mod, src) {
    const rows = {};
    {
      const w = await team({ seats: true }), a = w.desks.a, wrong = hex(16), at = w.R.clock.now, tm = "t-" + w.rt.slice(0, 8), holder = {};
      const glue = shellGlue(w, a, { held: { provider: "microsoft", cert: certFor(a.pub, wrong, at, 7 * DAY), revoked: null },
        service: async n => ({ said: "renewed", cert: certFor(a.pub, wrong, at + n * 1000, 7 * DAY) }), team: tm, onRelaySoon: relayRunOn(holder) }, src);
      const c = holder.c = deskChannel(w, "a", { renewMs: 200 }, mod, { shell: glue });
      const polls = [];
      for (let i = 0; i < 3; i++) { if (i === 0) await cycleOf(c); else await kickOf(c); await nap(10); await c.ch.idle(); polls.push({ renewals: glue.st.renewCalls, notice: glue.notice() === tm }); w.R.clock.now += MIN; }
      const beforeCheck = glue.st.renewCalls;
      await glue.signinPressNow(true);
      const reset = glue.throttle(), checkRenewed = glue.st.renewCalls - beforeCheck;
      await nap(10); await c.ch.idle();
      const check = { notice: glue.notice() === tm, throttle: reset, renewed: checkRenewed, relaySoon: glue.st.relaySoon };
      glue.signinRelaySeatClear("out");
      const out = { notice: glue.notice() };
      await c.ch.stop();
      rows.entra = { polls, check, out };
      rows.entra.ok = polls.every(p => p.renewals === 1 && p.notice) && check.notice && check.throttle > 0 && check.renewed === 1 && check.relaySoon >= 1 && out.notice === "";
    }
    {
      const w = await team({}), d = named(w, "j"), r = revokedVia(w), at = w.R.clock.now, tm = "t-" + w.rt.slice(0, 8), holder = {};
      const glue = shellGlue(w, d, { held: { provider: "microsoft", cert: svcCert(w, d, at, r), revoked: null },
        service: async n => ({ said: "renewed", cert: svcCert(w, d, at + n * 1000, r) }), team: tm, onRelaySoon: relayRunOn(holder) }, src);
      await doorOf(w, [w.licence]);
      const st = { id: null };
      const c = holder.c = deskChannel(w, "j", { renewMs: 200 }, mod, { shell: glue,
        invite: () => Object.assign({ door: glue.signinSeatCert(), box: w.leadBox.pub }, st.id ? { inv: st.id } : {}),
        onDoor: (id, mirror) => { st.id = id; fs.mkdirSync(path.join(mirror, "desks", d.place), { recursive: true }); fs.writeFileSync(path.join(mirror, "desks", d.place, "join.json"), JSON.stringify({ door: id })); } });
      await cycleOf(c);
      w.R.env.REVOKED = revokedText([r.svc.pub]);
      w.R.clock.now += 5 * MIN;
      const mark = c.log.length;
      for (let i = 0; i < 2; i++) { await kickOf(c); await nap(10); await c.ch.idle(); w.R.clock.now += MIN; }
      const hellos = c.log.slice(mark).filter(l => l === "POST hello 200").length;
      rows.waiting = { renewals: glue.st.renewCalls, notice: glue.notice() === tm, relaySoon: glue.st.relaySoon, hellos };
      rows.waiting.ok = rows.waiting.renewals === 1 && rows.waiting.notice && rows.waiting.relaySoon === 0 && hellos === 2;
      await c.ch.stop();
    }
    return { ok: Object.values(rows).every(r => r.ok), detail: brief(rows) };
  }
  /* Finding 1: a knock refused for its certificate never ends the join on a transient failure or a retry the renewal did not change: a
     renewal slower than the bound, one that fails, a 503 or a 429 at the retry's hello; the next cycle knocks with the certificate that
     came, and the request opens. */
  async function doorTransientScene(mod) {
    const rows = {};
    for (const kind of ["slow", "fails", "hello-503", "hello-429"]) {
      const w = await team({}), d = named(w, "k"), r = revokedVia(w);
      await doorOf(w, [w.licence]);
      w.R.env.REVOKED = revokedText([r.svc.pub]);
      const seat = { cert: svcCert(w, d, w.R.clock.now, r) }, good = () => certFor(d.pub, w.licence, w.R.clock.now, 7 * DAY);
      let tries = 0, hellos = 0;
      if (kind === "slow") { seat.renewMs = 60; seat.hold = () => nap(150); seat.renew = good; }
      else if (kind === "fails") seat.renew = () => { if (++tries === 1) throw new Error("the service did not answer"); return good(); };
      else seat.renew = good;
      const status = kind === "hello-503" ? 503 : 429, error = kind === "hello-503" ? "unavailable" : "rate";
      const c = deskChannel(w, "k", seat, mod, { invite: () => ({ door: seat.cert, box: w.leadBox.pub }),
        intercept: (m, rel) => (kind.startsWith("hello") && rel === "hello" && ++hellos === 2 ? { status, error } : null) });
      await cycleOf(c);
      const c1 = { ends: c.ends.slice(), doors: c.doors.length };
      await nap(200);
      w.R.clock.now += MIN;
      await kickOf(c);
      const row = { c1, ends: c.ends.slice(), doors: c.doors.length, knocks: knocks(c).map(l => l.split(" ")[2]) };
      row.ok = c1.ends.length === 0 && row.ends.length === 0 && row.doors === 1;
      await c.ch.stop();
      rows[kind] = row;
    }
    return { ok: Object.values(rows).every(r => r.ok), detail: brief(rows) };
  }
  /* Findings 3 and 11: the join read again right after the key hello. A door request whose first reply was lost, the certificate run
     out before the desk starts again, resumes by the key's hello and is kept (doorKept) and sent up in that cycle. */
  async function rereadScene(mod) {
    const rows = {};
    {
      const w = await team({}), d = named(w, "k");
      await doorOf(w, [w.licence]);
      const old = certFor(d.pub, w.licence, w.R.clock.now, HOUR), knock = await knockWith(w, d, old), id = knock.json && knock.json.door;
      w.R.clock.now = old.until + 10 * MIN;
      const seat = { cert: old, renew: () => certFor(d.pub, w.licence, w.R.clock.now, 7 * DAY) };
      const c = deskChannel(w, "k", seat, mod, { invite: () => (seat.cert.until > w.R.clock.now ? { door: seat.cert, box: w.leadBox.pub } : null),
        onDoor: (got, mirror) => { fs.mkdirSync(path.join(mirror, "desks", d.place), { recursive: true }); fs.writeFileSync(path.join(mirror, "desks", d.place, "join.json"), JSON.stringify({ door: got })); } });
      await cycleOf(c);
      rows.lostKnockReply = { knocked: knock.status, kept: c.doors.slice().join() === String(id), up: invRow(w, id).uploaded === true };
      rows.lostKnockReply.ok = knock.status === 200 && rows.lostKnockReply.kept && rows.lostKnockReply.up;
      await c.ch.stop();
    }
    return { ok: Object.values(rows).every(r => r.ok), detail: brief(rows) };
  }
  /* Finding 5 and the socket's states: a session the relay stops taking lets its socket go with it. On an Entra team, a run-out session's
     socket open, another desk's proof past the margin: where the reopen fails the socket is closed (so the poll asks again), where it opens
     a new socket is opened under the new session and the old one closed; a socket closing as it is let go starts nothing. */
  async function socketScene(mod) {
    const rows = {};
    for (const kind of ["reopen-fails", "reopen-opens"]) {
      const w = await team({ seats: true }), a = w.desks.a, end = certFor(a.pub, w.licence, T0, HOUR);
      const seat = { cert: end, phase: 1 };
      seat.renew = () => (kind === "reopen-opens" && seat.phase === 2 ? certFor(a.pub, w.licence, w.R.clock.now, 7 * DAY) : end);
      w.R.clock.now = T0 + 2 * HOUR;
      const socks = { opened: 0, closed: 0, tokens: [] };
      const connect = (url, headers, on) => {
        socks.opened++; socks.tokens.push(headers.authorization);
        setTimeout(() => on.open && on.open(), 0);
        return { opens: true, send: () => {}, close: () => { socks.closed++; if (on.close) on.close(); } };
      };
      const c = deskChannel(w, "a", seat, mod, { connect });
      await cycleOf(c);
      await nap(10);
      const before = { online: c.ch.online(), open: c.ch.socketOpen() };
      w.R.clock.now += 5 * MIN;
      prove(w, "c", DAY);
      await sessionAs(w, "c");
      seat.phase = 2;
      const mark = c.log.length;
      await kickOf(c);
      await nap(10);
      const after = { online: c.ch.online(), open: c.ch.socketOpen(), opened: socks.opened, closed: socks.closed, tokens: new Set(socks.tokens).size,
        hellos: c.log.slice(mark).filter(l => l === "POST hello 200").length };
      const row = { before, after };
      row.ok = before.online && before.open && after.hellos === 1 && (kind === "reopen-fails" ? !after.online && !after.open && after.closed === 1
        : after.online && after.closed >= 1 && after.tokens === 2);
      await c.ch.stop();
      rows[kind] = row;
    }
    return { ok: Object.values(rows).every(r => r.ok), detail: brief(rows) };
  }
  /* Finding 6: a channel already running that holds no session is cycled when started again, as the shell's relayRun starts it after
     Sign in, Check now or Ask again: a desk that took back its request on a run-out certificate, given a current one and asking again,
     sends the request at that start. */
  async function startScene(mod) {
    const w = await team({}), d = named(w, "j"), seat = { cert: certFor(d.pub, w.licence, w.R.clock.now, HOUR) };
    seat.renew = () => seat.cert;
    const j = await joinedUp(w, d, seat, false, null, mod);
    w.R.clock.now = seat.cert.until + 10 * MIN;
    fs.unlinkSync(askFile(j.c, d));
    await kickOf(j.c);
    const offline = !j.c.ch.online();
    seat.cert = certFor(d.pub, w.licence, w.R.clock.now, 7 * DAY);
    askOn(j.c, d, 2);
    const mark = j.c.log.length;
    j.c.ch.start();
    await j.c.ch.idle();
    const row = { offline, atStart: j.c.log.slice(mark), up: invRow(w, j.id).uploaded === true };
    await j.c.ch.stop();
    return { ok: offline && row.atStart.length > 0 && row.up, detail: brief(row) };
  }
  /* Finding 4: a withdrawal whose 200 is lost after the relay took it. */
  async function withdrawLostScene(mod) {
    const w = await team({}), d = named(w, "j"), seat = { cert: certFor(d.pub, w.licence, w.R.clock.now, HOUR) };
    seat.renew = () => seat.cert;
    let lose = false;
    const j = await joinedUp(w, d, seat, false, { lose: (m, rel, status) => { if (lose && m === "PUT" && status === 200) { lose = false; return true; } return false; } }, mod);
    w.R.clock.now = seat.cert.until + 10 * MIN;
    fs.unlinkSync(askFile(j.c, d));
    lose = true;
    await kickOf(j.c);
    await kickOf(j.c);
    seat.cert = certFor(d.pub, w.licence, w.R.clock.now, 7 * DAY);
    const mark = j.c.log.length;
    await kickOf(j.c);
    const retry = j.c.log.slice(mark);
    await j.c.ch.stop();
    const fault = retry.some(l => /^PUT b 403:bad-signature/.test(l));
    return fault ? { skip: true, detail: "open (finding 4): the valid retry " + brief(retry) } : { ok: true, detail: brief(retry) };
  }
  /* Finding 9: one withdrawal on a run-out certificate. */
  async function withdrawCountScene(mod) {
    const w = await team({}), d = named(w, "j"), seat = { cert: certFor(d.pub, w.licence, w.R.clock.now, HOUR) };
    seat.renew = () => seat.cert;
    const j = await joinedUp(w, d, seat, false, null, mod);
    w.R.clock.now = seat.cert.until + 10 * MIN;
    fs.unlinkSync(askFile(j.c, d));
    const before = seat.renewals || 0, mark = j.c.log.length;
    await kickOf(j.c);
    const row = { renewals: (seat.renewals || 0) - before, asks: j.c.log.slice(mark).filter(l => / withdraw$/.test(l)).length };
    await j.c.ch.stop();
    return row.renewals > 2 || row.asks > 1 ? { skip: true, detail: "open (finding 9): " + brief(row) } : { ok: true, detail: brief(row) };
  }
  /* Finding 8: one seatless desk's withdrawal hellos against the team's challenge table. */
  async function challengeShareScene() {
    const w = await team({}), k = keyPair(true), cert = certFor(k.pub, w.licence, w.R.clock.now, HOUR);
    const t = await knockAs(w, k, cert);
    const place = "k-" + hex(8), sealKey = crypto.randomBytes(32);
    const up = await putBlob(w, t.json && t.json.session, B.seal({ relayTeamId: w.rt, epoch: 1, teamKey: sealKey, writer: { keyId: k.keyId, privateKey: k.privateKey },
      path: "desks/" + place + "/join.json", body: JSON.stringify({ ask: 1 }), counter: 1, place: "desk:" + place, kind: "file" }), { pub: k.pub });
    w.R.clock.now = cert.until + 10 * MIN;
    let ok = 0;
    for (let i = 0; i < 257; i++) if (opened(await helloWith(w, k, { seat: cert, withdraw: true }))) ok++;
    const lead = await session(w, w.lead), desk = await sessionAs(w, "a");
    const row = { up: up.status, withdrawSessions: ok, lead: said(lead), desk: said(desk) };
    return said(lead) === "rate" ? { skip: true, detail: "open (finding 8): " + brief(row) } : { ok: up.status === 200 && opened(lead), detail: brief(row) };
  }
  /* Finding 10: a released build's reading of staging, and an unpackaged start's two rules. */
  async function releasedReadsScene() {
    const lib = new Function("const BUILTIN_RELAY_URL = \"https://etiuda.dev/relay/v1\", STAGING_RELAY_URL = \"https://etiuda.dev/relay-staging/v1\";\n"
      + "const DOOR_RELAYS = Object.freeze({ installed: [BUILTIN_RELAY_URL], unpackaged: [STAGING_RELAY_URL] });\n"
      + "const harnessLaunch = () => false, testServiceOn = false;\n"
      + ["teamChannelOf", "knownRelayAddress", "signinDoorAddressOk"].map(n => mainSlice(MAIN_NOW, n)).join("\n") + "\nreturn { knownRelayAddress, signinDoorAddressOk };")();
    const staging = { rt: hex(16), url: "https://etiuda.dev/relay-staging/v1" };
    const row = { unpackagedDoor: lib.signinDoorAddressOk(staging, false), known: lib.knownRelayAddress(staging.url) };
    return row.unpackagedDoor !== row.known ? { skip: true, detail: "open (finding 10): an unpackaged start takes staging's door and refuses its address " + brief(row) } : { ok: true, detail: brief(row) };
  }
  await leg("d17a", () => firstLeftScene(), "the first review's two left: W5, a session ending at its certificate's end renews on the 401 in the same cycle; L4, a lapsed team's joining desk whose certificate ended takes its request back through the channel");
  await leg("d18a", () => doorGlueScene(), "finding 2 with 12: a signed-in desk whose door join holds no certificate it may knock with (none yet, another desk key's, one its list revokes) asks the renewal through the channel, awaited, and knocks in that cycle when one comes; the shell's invite() asks none, so a still-revoked renewal is asked once in two polls; signed out, none; a wrong relay team id refused before anything is asked");
  await leg("d4b", () => deskOldShapeScene(), "a desk holding a certificate naming the code is refused seat-lapsed and renews at once, opening with the mark over its channel and the shell's seat glue, one renewal, on an Entra and an ordinary team; the relay refuses the code's shape alone or beside a mark by its shape, and takes the marked one");
  await leg("d19a", () => noticeScene(), "finding 7: a renewal bringing a certificate the relay still refuses keeps the refusal notice and the hour's throttle (an Entra desk given another licence's certificate asks one renewal in three polls; a waiting desk whose service key is revoked asks one in two polls, and its renewals start no cycle); the person's Check now, a press, renews once, stamps the throttle with that renewal and keeps the notice; a sign out ends it");
  await leg("d20a", () => doorTransientScene(), "finding 1: a knock refused for its certificate never ends the join on a renewal slower than the bound, one that fails, or a 503 or 429 at the retry's hello; the next cycle knocks with the certificate that came and the request opens");
  await leg("d21a", () => rereadScene(), "findings 3 and 11: a door request whose first reply was lost resumes by the key's hello after the certificate ran out, is kept and sent up in that cycle; a removed desk whose new invitation arrives while its key hello is out spends it");
  await leg("d22a", () => socketScene(), "finding 5: a session the relay stops taking lets its socket go: a failed reopen closes it, a reopen that opens closes it and opens one under the new session, one hello each");
  await leg("d23a", () => startScene(), "finding 6: a running channel holding no session is cycled when started again, as relayRun starts it after Sign in, Check now or Ask again, and the request asked again goes");
  await leg("d24a", () => withdrawLostScene(), "finding 4: a withdrawal whose 200 is lost after the relay took it settles on the retry with a current certificate");
  await leg("d25a", () => withdrawCountScene(), "finding 9: one withdrawal on a run-out certificate asks at most two renewals and one withdrawal session");
  await leg("s27a", () => challengeShareScene(), "finding 8: one seatless desk's withdrawal hellos cannot fill the team's challenge table, so the lead still opens");
  await leg("d26a", () => releasedReadsScene(), "finding 10: an unpackaged start takes staging's door exactly where it takes staging's address");

  /* ---- THE THIRD ROUND (review 50 on 1e5269b9), the press rule: a person's own press (Ask again, Check now, Sign in) makes one real
     attempt, one renewal outside the hour's throttle and then one knock or hello with the certificate that then stands, whatever the
     channel remembers of an earlier refusal; presses are at least thirty seconds apart. The shell's press (signinPressNow) and the
     channel's (press) are judged here beside the glue; what relayRun does with a press it owes is stood in as relayRun does it. ---- */
  const pressRun = holder => () => setTimeout(() => {
    const c = holder.c, g = holder.g;
    if (!c) return;
    if (g && g.pressOwed()) { if (typeof c.ch.press === "function") c.ch.press(); else c.ch.kick(); return; }
    if (c.ch.online()) c.ch.kick(); else c.ch.start();
  }, 0);
  const settle = async c => { await nap(15); await c.ch.idle(); await nap(5); await c.ch.idle(); };
  /* Finding 1: after a refusal, a sign out ends the notice and wakes the relay; the next Sign in is a press, so a certificate still refused
     brings the notice back at once, and a current one opens at once. */
  async function pressSignoutScene(mod, src) {
    const rows = {};
    for (const kind of ["still-refused", "current"]) {
      const w = await team({ seats: true }), a = w.desks.a, at = w.R.clock.now, tm = "t-" + w.rt.slice(0, 8), holder = {};
      const wrong = n => certFor(a.pub, hex(16), at + n, 7 * DAY);
      const g = holder.g = shellGlue(w, a, { held: { provider: "microsoft", cert: wrong(0), revoked: null }, service: async n => ({ said: "renewed", cert: wrong(n) }),
        team: tm, onRelaySoon: pressRun(holder) }, src);
      const c = holder.c = deskChannel(w, "a", { renewMs: 200 }, mod, { shell: g });
      await cycleOf(c);
      const refused = g.notice() === tm;
      const soonBefore = g.st.relaySoon;
      g.signinRelaySeatClear("out");
      g.st.held = null;
      await settle(c);
      const out = { notice: g.notice(), woke: g.st.relaySoon > soonBefore };
      w.R.clock.now += MIN;
      g.st.held = { provider: "microsoft", cert: kind === "current" ? certFor(a.pub, w.licence, w.R.clock.now, 7 * DAY) : wrong(99), revoked: null };
      const soon = g.st.relaySoon;
      await g.signinPressNow(false);
      await settle(c);
      const row = { refused, out, signinWoke: g.st.relaySoon > soon, notice: g.notice(), online: c.ch.online() };
      row.ok = refused && out.notice === "" && out.woke && row.signinWoke && (kind === "current" ? row.online && row.notice === "" : row.notice === tm && !row.online);
      await c.ch.stop();
      rows[kind] = row;
    }
    return { ok: Object.values(rows).every(r => r.ok), detail: brief(rows) };
  }
  /* Finding 2: a door join's renewal that does not reach the service does not hold the hour: the next renewal goes within minutes and the
     knock follows; and the person's Check now at the door wakes the relay and knocks in that press. */
  async function pressBlipScene(mod, src) {
    const rows = {};
    for (const kind of ["blip-then-poll", "check-now"]) {
      const w = await team({}), d = named(w, "k"), tm = "t-" + w.rt.slice(0, 8), holder = {};
      await doorOf(w, [w.licence]);
      let up = false;
      const join = { rt: w.rt, url: "https://etiuda.dev/relay/v1", door: true, box: w.leadBox.pub };
      const g = holder.g = shellGlue(w, d, { held: { provider: "microsoft", cert: null, revoked: null }, team: tm, join, onRelaySoon: pressRun(holder),
        service: async () => (up ? { said: "renewed", cert: certFor(d.pub, w.licence, w.R.clock.now, 7 * DAY) } : { said: "unreached", cert: null, reached: false }) }, src);
      const c = holder.c = deskChannel(w, "k", { renewMs: 200 }, mod, { shell: g, invite: () => g.signinDoorInvite(tm, w.rt), onDoor: id => { join.inv = id; } });
      await cycleOf(c);
      const c1 = { doors: c.doors.length, renewals: g.st.renewCalls };
      up = true;
      let after;
      if (kind === "blip-then-poll") {
        w.R.clock.now += 6 * MIN;
        await kickOf(c);
        after = { doors: c.doors.length, renewals: g.st.renewCalls };
      } else {
        w.R.clock.now += MIN;
        const soon = g.st.relaySoon;
        await g.signinPressNow(true);
        await settle(c);
        after = { doors: c.doors.length, renewals: g.st.renewCalls, woke: g.st.relaySoon > soon };
      }
      const row = { c1, after };
      row.ok = c1.doors === 0 && after.doors === 1 && (kind === "check-now" ? after.woke : true);
      await c.ch.stop();
      rows[kind] = row;
    }
    return { ok: Object.values(rows).every(r => r.ok), detail: brief(rows) };
  }
  /* Finding 5: one press, one renewal: Check now on a desk whose certificate the relay still refuses renews once (the press's own) and the
     cycle it wakes renews no more; Sign in, its certificate just taken, renews none. A press at the door knocks once with the certificate
     the channel already refused there, the press passing its memory by; and a second press inside thirty seconds is an ordinary wake. */
  async function pressOnceScene(mod, src) {
    const rows = {};
    for (const kind of ["check-now", "sign-in"]) {
      const w = await team({ seats: true }), a = w.desks.a, at = w.R.clock.now, tm = "t-" + w.rt.slice(0, 8), holder = {};
      const wrong = n => certFor(a.pub, hex(16), at + n, 7 * DAY);
      const g = holder.g = shellGlue(w, a, { held: { provider: "microsoft", cert: wrong(0), revoked: null }, service: async n => ({ said: "renewed", cert: wrong(n) }),
        team: tm, onRelaySoon: pressRun(holder) }, src);
      const c = holder.c = deskChannel(w, "a", { renewMs: 200 }, mod, { shell: g });
      await cycleOf(c);
      w.R.clock.now += 2 * HOUR;
      const before = g.st.renewCalls, mark = c.log.length;
      if (kind === "sign-in") g.st.held = { provider: "microsoft", cert: wrong(500), revoked: null };
      await g.signinPressNow(kind === "check-now");
      await settle(c);
      const row = { renewals: g.st.renewCalls - before, hellos: c.log.slice(mark).filter(l => l === "POST hello 200").length };
      row.ok = row.renewals === (kind === "check-now" ? 1 : 0) && row.hellos === 1;
      await c.ch.stop();
      rows[kind] = row;
    }
    {
      const w = await team({}), a = w.desks.a, tm = "t-" + w.rt.slice(0, 8), holder = {}, cert = certFor(a.pub, w.licence, w.R.clock.now, 7 * DAY);
      const g = holder.g = shellGlue(w, a, { held: { provider: "microsoft", cert, revoked: null }, service: async () => ({ said: "renewed", cert }), team: tm, onRelaySoon: pressRun(holder) }, src);
      const c = holder.c = deskChannel(w, "a", { renewMs: 200 }, mod, { shell: g });
      await cycleOf(c);
      w.R.clock.now += 2 * MIN;
      const mark = c.log.length;
      await g.signinPressNow(true);
      await settle(c);
      rows.seated = { hellos: c.log.slice(mark).filter(l => l === "POST hello 200").length, online: c.ch.online() };
      rows.seated.ok = rows.seated.hellos === 1 && rows.seated.online;
      await c.ch.stop();
    }
    {
      const w = await team({}), d = named(w, "k"), tm = "t-" + w.rt.slice(0, 8), holder = {};
      await doorOf(w, [hex(16)]);
      const cert = certFor(d.pub, w.licence, w.R.clock.now, 7 * DAY);
      const join = { rt: w.rt, url: "https://etiuda.dev/relay/v1", door: true, box: w.leadBox.pub };
      const g = holder.g = shellGlue(w, d, { held: { provider: "microsoft", cert, revoked: null }, team: tm, join, onRelaySoon: pressRun(holder),
        service: async () => ({ said: "renewed", cert }) }, src);
      const c = holder.c = deskChannel(w, "k", { renewMs: 200 }, mod, { shell: g, invite: () => g.signinDoorInvite(tm, w.rt), onDoor: id => { join.inv = id; } });
      await cycleOf(c);
      w.R.clock.now += MIN;
      await kickOf(c);
      const quiet = knocks(c).length;
      w.R.clock.now += 2 * HOUR;
      await g.signinPressNow(true);
      await settle(c);
      const pressed = knocks(c).length;
      await g.signinPressNow(true);
      await settle(c);
      const again = knocks(c).length;
      rows.door = { quiet, pressed, again, ends: c.ends.slice() };
      rows.door.ok = quiet === 1 && pressed === 2 && again === 2 && rows.door.ends.length === 0;
      await c.ch.stop();
    }
    return { ok: Object.values(rows).every(r => r.ok), detail: brief(rows) };
  }
  /* Finding 7: the door's seatless request carries the request's id and marks a door, so a waiting door join whose certificate this desk's
     clock holds run out (the relay's still takes it) reads the lead's answer; and a door request whose first reply was lost resumes and is
     kept under the seatless request too. */
  async function seatlessDoorScene(mod, src) {
    const rows = {};
    {
      const w = await team({}), d = named(w, "k"), tm = "t-" + w.rt.slice(0, 8), skew = { ms: 0 };
      const seat = { cert: certFor(d.pub, w.licence, w.R.clock.now, HOUR) };
      seat.renew = () => seat.cert;
      const j = await joinedUp(w, d, seat, true, null, mod);
      const answered = (await leadAnswers(w, d, j.id, "joined")).status;
      w.R.clock.now = seat.cert.until - 30 * 1000;
      skew.ms = 60 * 1000;
      const join = { rt: w.rt, url: "https://etiuda.dev/relay/v1", door: true, box: w.leadBox.pub, inv: j.id };
      const g = shellGlue(w, d, { held: { provider: "microsoft", cert: seat.cert, revoked: null }, team: tm, join, skew, service: async () => ({ said: "unreached", cert: null, reached: false }) }, src);
      const handed = g.signinDoorInvite(tm, w.rt);
      const c = deskChannel(w, "k", seat, mod, { state: j.c.mirror, invite: () => g.signinDoorInvite(tm, w.rt) });
      await j.c.ch.stop();
      await cycleOf(c);
      rows.waiting = { answered, handed: handed && { seatless: handed.seatless, door: handed.door, inv: handed.inv === j.id }, got: c.got.slice() };
      rows.waiting.ok = answered === 200 && !!handed && handed.inv === j.id && handed.door !== undefined && rows.waiting.got.join() === "joined";
      await c.ch.stop();
    }
    {
      const w = await team({}), d = named(w, "k"), tm = "t-" + w.rt.slice(0, 8), skew = { ms: 0 };
      await doorOf(w, [w.licence]);
      const cert = certFor(d.pub, w.licence, w.R.clock.now, HOUR), knock = await knockWith(w, d, cert), id = knock.json && knock.json.door;
      w.R.clock.now = cert.until - 30 * 1000;
      skew.ms = 60 * 1000;
      const join = { rt: w.rt, url: "https://etiuda.dev/relay/v1", door: true, box: w.leadBox.pub };
      const g = shellGlue(w, d, { held: { provider: "microsoft", cert, revoked: null }, team: tm, join, skew, service: async () => ({ said: "unreached", cert: null, reached: false }) }, src);
      const c = deskChannel(w, "k", { cert }, mod, { invite: () => g.signinDoorInvite(tm, w.rt),
        onDoor: (got, mirror) => { join.inv = got; fs.mkdirSync(path.join(mirror, "desks", d.place), { recursive: true }); fs.writeFileSync(path.join(mirror, "desks", d.place, "join.json"), JSON.stringify({ door: got })); } });
      await cycleOf(c);
      rows.lostReply = { knocked: knock.status, kept: c.doors.join() === String(id), up: invRow(w, id).uploaded === true };
      rows.lostReply.ok = knock.status === 200 && rows.lostReply.kept && rows.lostReply.up;
      await c.ch.stop();
    }
    return { ok: Object.values(rows).every(r => r.ok), detail: brief(rows) };
  }
  await leg("d27a", () => pressSignoutScene(), "finding 1: after a refusal a sign out ends the notice and wakes the relay, and the next Sign in, a press, brings the notice back at once where its certificate is still refused and opens at once where it is current");
  await leg("d28a", () => pressBlipScene(), "finding 2: a door join's renewal that does not reach the service holds no hour, so the knock follows within minutes; the person's Check now at the door wakes the relay and knocks in that press");
  await leg("d29a", () => pressOnceScene(), "finding 5: one press, one renewal: Check now on a still-refused certificate renews once, Sign in renews none, one hello each; a press at a door knocks once with the certificate already refused there; a second press inside thirty seconds is an ordinary wake");
  /* The press's wiring in shell/main.js, read as text: relayRun hands a press it owes to the channel it keeps. */
  const pressWiring = src => {
    const run = mainSlice(src, "relayRun");
    return { reaches: /pressing = relayPressOwed && typeof relayChannel\.press === "function";/.test(run) && /if \(pressing\) relayChannel\.press\(\);/.test(run) };
  };
  await leg("d31a", async () => { const p = pressWiring(MAIN_NOW); return { ok: p.reaches, detail: brief(p) }; },
    "the press's wiring: relayRun hands a press it owes to the channel it keeps");
  await leg("d30a", () => seatlessDoorScene(), "finding 7: the door's seatless request carries the request's id and marks a door, so a waiting door join whose certificate this desk's clock holds run out reads the lead's answer, and a door request whose first reply was lost is kept and sent up");
  /* SIGN OUT EVERYWHERE, LIVE: a desk online on a team whose person was signed out everywhere, a renewal already asked within the hour
     (Check now ten minutes before), is refused at its next cycle under a minute after the service's freed notice; it renews at once past
     the hour, and the service's "signin" sets its certificate aside (the sign-in state); signed in again and signed out everywhere again
     minutes later, it does the same. Where that renewal brings a certificate the relay still refuses, the polls after it ask no more, and
     a second refusal within the hour, after a session that opened again, asks none either. */
  async function freedLiveScene(mod, src) {
    const rows = {};
    for (const kind of ["entra", "ordinary", "once"]) {
      const w = await team(kind === "ordinary" ? {} : { seats: true }), a = w.desks.a, tm = "t-" + w.rt.slice(0, 8), holder = {};
      /* An ordinary team's grant names its licence, as the service's do, so a certificate issued since a freeing clears it (freedBefore). */
      if (kind === "ordinary") { w.R.clock.now += 1000; await renew(w, grantAt(w.lead.pub, w.R.clock.now, undefined, { fields: { licence: w.licence } })); }
      let freedAt = 0, issue = () => (kind === "once" && freedAt ? freedAt - MIN : w.R.clock.now);
      const service = async () => (freedAt && kind !== "once" ? { said: "signin", cert: null } : { said: "renewed", cert: certFor(a.pub, w.licence, issue(), 7 * DAY) });
      const g = holder.g = shellGlue(w, a, { held: { provider: "microsoft", cert: certFor(a.pub, w.licence, w.R.clock.now, 7 * DAY), revoked: null }, service, team: tm, onRelaySoon: pressRun(holder) }, src);
      const c = holder.c = deskChannel(w, "a", { renewMs: 200 }, mod, { shell: g });
      /* The service's freed notice for this desk's key, then the channel's next cycle thirty seconds later (the socket's close or a poll). */
      const signOutEverywhere = async () => {
        w.R.clock.now += 10 * MIN;
        freedAt = w.R.clock.now;
        const told = await postFreed(w, freedNoticeOf(w, [{ key: a.pub, at: freedAt }], freedAt));
        w.R.clock.now += 30 * 1000;
        await kickOf(c);
        await settle(c);
        const h = g.st.held;
        return { told: told.status, renewals: g.st.renewCalls, cert: h && h.cert ? "held" : "none", freed: !!h && h.freed > 0 };
      };
      await cycleOf(c);
      const online = c.ch.online();
      w.R.clock.now += 10 * MIN;
      await g.signinPressNow(true);
      await settle(c);
      const pressed = g.st.renewCalls;
      const first = await signOutEverywhere();
      const row = { online, pressed, first };
      if (kind === "once") {
        for (let i = 0; i < 2; i++) { w.R.clock.now += MIN; await kickOf(c); await settle(c); }
        row.polls = g.st.renewCalls;
        row.notice = g.notice() === tm;
        issue = () => w.R.clock.now;
        w.R.clock.now += MIN;
        await g.signinPressNow(true);
        await settle(c);
        row.reopened = c.ch.online();
        const checked = g.st.renewCalls;
        row.again = await signOutEverywhere();
        row.againAsked = row.again.renewals - checked;
        row.ok = online && pressed === 1 && first.told === 200 && first.renewals === 2 && first.cert === "held" && row.polls === 2 && row.notice
          && row.reopened && row.again.told === 200 && row.againAsked === 0;
      } else {
        /* Signed in again: a certificate issued since the freeing, the Sign in's press, and the session opens; then signed out everywhere again. */
        freedAt = 0;
        g.st.held = { provider: "microsoft", cert: certFor(a.pub, w.licence, w.R.clock.now, 7 * DAY), revoked: null };
        await g.signinPressNow(false);
        await settle(c);
        row.signedIn = c.ch.online();
        row.again = await signOutEverywhere();
        row.ok = online && pressed === 1 && first.told === 200 && first.renewals === 2 && first.cert === "none" && first.freed
          && row.signedIn && row.again.told === 200 && row.again.renewals === 3 && row.again.cert === "none" && row.again.freed;
      }
      await c.ch.stop();
      rows[kind] = row;
    }
    return { ok: Object.values(rows).every(r => r.ok), detail: brief(rows) };
  }
  await leg("d34a", () => freedLiveScene(), "sign out everywhere, live: a desk online on an Entra team or an ordinary one, a renewal asked ten minutes before, is refused under a minute after the service's freed notice, renews at once past the hour and takes the service's signin (its certificate set aside, the sign-in state), and again when signed in and signed out everywhere again; a renewal that brings a certificate the relay still refuses is the one within the hour, the polls and a second refusal after a reopened session asking none");
  const PRODUCT_CH = path.join(ROOT, "shell", "relay", "channel.cjs");
  /* `tag` a plant line to lift, or {name, edits: [[from, to]]}, a planted fault whose `from` is found once in the channel. */
  async function liftedChannel(tag, fn) {
    const digest = sha(fs.readFileSync(PRODUCT_CH));
    let turned = false, detail = "plant line absent";
    try {
      const text = fs.readFileSync(PRODUCT_CH, "utf8"), lines = text.split(/\n/);
      let copy = null;
      if (typeof tag === "object") copy = text.split(tag.edits[0][0]).length === 2 ? text.replace(tag.edits[0][0], () => tag.edits[0][1]) : null;
      else {
        const at = lines.findIndex(l => l.indexOf("/* plant:" + tag + " */") >= 0);
        if (at >= 0) { lines.splice(at, 1); copy = lines.join("\n"); }
      }
      if (copy !== null) {
        const dir = copyOf({ "shell/relay/channel.cjs": copy, "shell/relay/blob.cjs": forwardTo(PRODUCT.blob) });
        const r = await safe(() => fn(require(path.join(dir, "shell", "relay", "channel.cjs"))));
        turned = r.ok !== true;
        detail = turned ? "the check lifted" : "the check still held";
      }
    } catch (e) { detail = e && e.stack ? e.stack.split("\n")[0] : String(e); }
    return { turned, back: sha(fs.readFileSync(PRODUCT_CH)) === digest, detail };
  }
  for (const [tag, id, scene, what] of [
    ["seat-first", "d1a", deskFirstScene, "the first hello goes without the certificate in hand, and the desk learns by refusal"],
    ["seat-first", "d7a", deskResumeScene, "the resume of a bound invitation goes without the certificate"],
    ["seat-retry", "d4a", deskRefusedRenewsScene, "a refused certificate is never renewed and sent again"],
    ["seat-renew-first", "d2a", deskRenewsScene, "a run-out certificate is sent unrenewed"],
    ["seat-told", "d3a", deskToldScene, "the shell is never told"],
    ["seat-renew-refused", "d4a", deskRefusedRenewsScene, "a refused current certificate is never renewed"],
    ["seat-bound", "d10a", deskRenewHangsScene, "the hello waits without end for a renewal that never answers"],
    ["seat-bound", "d10b", deskRenewLateScene, "the hello waits for a late renewal and goes with its certificate, not the one in hand"],
    [{ name: "a failed renewal let out of seatNow", edits: [["} catch { /* the certificate in hand goes */ }", "} finally { /* planted: a failure is not caught */ }"]] },
      "d9a", deskRenewFailsScene, "the renewal's failure stops the hello"],
    ["withdraw-ask", "d12a", deskWithdrawScene, "a desk whose seat is refused never asks for the withdrawal's session, so its request stays up"],
    ["withdrawn-session", "d12a", deskWithdrawScene, "the withdrawal's session is kept, and the request asked again goes first to it"],
    ["withdraw-lost-throw", "d32a", withdrawLostTwiceScene, "a withdrawal whose request threw is never marked sent without a reply, so the retry is never settled"],
    ["withdraw-lost-hello", "d32a", withdrawLostTwiceScene, "a withdrawal ask refused seat-lapsed after a lost withdrawal is refused for good, the join withdrawing for ever"],
    ["withdraw-lost-settle", "d32a", withdrawLostTwiceScene, "a lost withdrawal sent again on a renewed certificate is refused as a new request and never settled, the join withdrawing for ever"],
    ["withdraw-lost-full", "d32a", withdrawLostTwiceScene, "a lost withdrawal sent again while the team's door is full waits for a free slot, the join withdrawing meanwhile"],
    ["withdraw-past-keep", "d32a", withdrawLostTwiceScene, "a withdrawal owed past the request's keep, where no session opens, is never settled"],
    ["withdraw-lost-chain", "d32b", askAfterLostScene, "a request asked again after a lost withdrawal names the request the deletion buried and is refused superseded for ever"],
    ["unsent-settle", "d33a", unsentWithdrawScene, "a withdrawal owed where no request went up waits for a seated session the relay refuses"],
    ["seat-lapsed-reopen", "d13a", reopenScene, "a session refused for its seat is kept to its keep, and the desk reads nothing and is told nothing meanwhile"],
    ["seat-none-renew", "d14a", noneSeatScene, "a hello refused for carrying no certificate asks no renewal"],
    ["invite-reread", "d15a", doorSeatScene, "the knock carries the invitation read before the hello, whose certificate the hello's renewal replaced"],
    ["door-second", "d15a", doorSeatScene, "a knock refused for its certificate turns the join away with no renewal"],
    ["door-second", "d20a", doorTransientScene, "a knock refused once turns the join away, the renewal slow, failed or its hello refused"],
    ["door-refused-kept", "d15a", doorSeatScene, "a certificate the door refused is knocked with again at every cycle"],
    ["door-turned", "d15a", doorSeatScene, "a stranger whose renewed certificate is refused too is never turned away"],
    ["lapse-ended", "d15c", teamEndedScene, "a team the service ended reads as nothing at all, so the desk says nothing"],
    ["door-move-sent", "d15b", doorMoveScene, "the knock leaves the move door behind, so a moved desk is a stranger at the new team's door"],
    ["door-seat-awaited", "d18a", doorGlueScene, "a door join with no certificate is never waited for, so it knocks a poll late or never"],
    ["invite-reread", "d21a", rereadScene, "a resumed door request is read from the invitation before the hello, so it is never kept or sent"],
    ["reopen-socket", "d22a", socketScene, "the socket outlives its session"],
    ["start-kicks", "d23a", startScene, "a running channel started again does nothing"],
    ["press-hello", "d29a", pressOnceScene, "a press on a desk holding a session says no hello"],
    ["press-retells", "d27a", pressSignoutScene, "a press's refusal is not told, so the notice a sign out ended stays away"],
    ["door-press", "d29a", pressOnceScene, "a press at the door knocks with nothing the door refused before"],
    ["answer-session-gone", "d16a", answerGoneScene, "a session the relay no longer takes at the answer's fetch is said as the wait and kept"],
  ]) {
    const line = "p " + id + (typeof tag === "object" ? " planting " + tag.name : " lifting plant:" + tag) + " in a copy of shell/relay/channel.cjs turns " + id + " red (" + what + "), and the product file is never written";
    if (plantSkipped(tag)) { skip(line); continue; }
    const p = await liftedChannel(tag, scene);
    check(results[id] && results[id].ok === true && p.turned && p.back, line + ": " + p.detail + ", sha " + (p.back ? "unchanged" : "CHANGED"));
  }
  /* The shell's glue lifted line by line in a copy of shell/main.js's text, handed to the scene (findings 2 and 7). */
  for (const [tag, id, scene, what] of [
    ["door-seatless", "d18a", doorGlueScene, "a door join with no certificate hands the channel nothing, so nothing asks for one"],
    ["relay-seat-notice-kept", "d19a", noticeScene, "a renewal that still meets a refusal clears the notice"],
    ["relay-seat-throttle-kept", "d19a", noticeScene, "a renewal resets the hour's throttle, so every poll asks the service"],
    ["press-owed", "d29a", pressOnceScene, "a press owes the channel nothing, so it passes no refusal by"],
    ["press-stamps", "d29a", pressOnceScene, "a press leaves the throttle open, so the cycle it wakes renews again"],
    ["press-gap", "d29a", pressOnceScene, "a second press inside thirty seconds is a press again"],
    ["seat-renew-unreached", "d28a", pressBlipScene, "an unreached renewal holds the whole hour"],
    ["seatless-inv", "d30a", seatlessDoorScene, "the seatless request carries no id and marks no door"],
    ["seat-taken", "d34a", freedLiveScene, "a relay newly refusing a standing certificate waits for the hour, so a desk signed out everywhere works on"],
    ["seat-taken-once", "d34a", freedLiveScene, "a relay refusing again after a reopened session renews past the hour each time"],
    ["seat-taken-rearm", "d34a", freedLiveScene, "a renewal that freed the seat spends the hour, so a second sign out everywhere waits for it"],
    ["seat-taken-fresh", "d19a", noticeScene, "a refusal met right after the cycle's own renewal renews again past the hour"],
  ]) {
    const line = "p " + id + " lifting plant:" + tag + " in a copy of shell/main.js turns " + id + " red (" + what + "), and the product file is never written";
    if (plantSkipped(tag)) { skip(line); continue; }
    const lines = MAIN_NOW.split(/\n/), at = lines.findIndex(l => l.indexOf("/* plant:" + tag + " */") >= 0);
    let turned = false, detail = "plant line absent";
    if (at >= 0) { lines.splice(at, 1); const r = await safe(() => scene(undefined, lines.join("\n"))); turned = r.ok !== true; detail = turned ? "the check lifted" : "the check still held"; }
    const back = shellText(MAIN_FILE) === MAIN_NOW;
    check(results[id] && results[id].ok === true && turned && back, line + ": " + detail + ", sha " + (back ? "unchanged" : "CHANGED"));
  }
  for (const [tag, what] of [["press-reaches", "relayRun kicks or starts the channel and never presses it"]]) {
    const line = "p d31a lifting plant:" + tag + " in a copy of shell/main.js turns d31a red (" + what + "), and the product file is never written";
    if (plantSkipped(tag)) { skip(line); continue; }
    const lines = MAIN_NOW.split(/\n/), at = lines.findIndex(l => l.indexOf("/* plant:" + tag + " */") >= 0);
    let turned = false;
    if (at >= 0) { lines.splice(at, 1); try { const p = pressWiring(lines.join("\n")); turned = !p.reaches; } catch { turned = true; } }
    check(results.d31a && results.d31a.ok === true && turned && shellText(MAIN_FILE) === MAIN_NOW, line + ": turned=" + turned);
  }
  /* The relay's half of finding 2, judged at the desk: a resume asking no withdrawal opens the withdrawal's session again. */
  {
    const line = "p d11a lifting plant:withdraw-asked in a copy of relay/core.cjs turns d11a red (the waiting desk's resume opens the withdrawal's session, so it never renews and never reads its answer), and the product file is never written";
    if (plantSkipped("withdraw-asked")) skip(line);
    else {
      const p = await lifted("withdraw-asked", waitingSeatScene);
      check(results.d11a && results.d11a.ok === true && p.turned && p.back, line + ": " + p.detail + ", sha " + (p.back ? "unchanged" : "CHANGED"));
    }
  }
  /* s12b ("main's core does not name seats") is retired with the fixture: its alarm, that the relay and the service might be
     deployed in the wrong order, is now the landing plan's deploy order and the deploy's own legs. O1 leans on main's core still. */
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
