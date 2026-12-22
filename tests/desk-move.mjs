/* The move of the members, from the desk's side: a move door the licence service hands beside a seat certificate is taken with no
 * press, the desk joins the new team first and lets the team it was moved from go only once the new team's lead has signed a catalog
 * into its mirror, showing the old team's catalog until then; machine policy naming another lead holds the desk where it is; the
 * first desk asked hands the old team's newest edition up to the new lead's box.
 *
 *     node tests/desk-move.mjs        exit code is the number of failed checks, capped at 63
 *
 * THE CLAIMS. (dm1) The desk judges a move door as the relay's moveWhy judges it, case by case. (dm2) A held door is taken only where
 * this desk is on the team it leaves, its certificate stands and the order is new; policy naming another lead holds it, policy naming
 * the new lead lets it go, policy unanswered waits, and a join not yet done gives way. (dm3) Taking it begins a join at the new
 * team's door with the old team still pinned, its keys kept; a held one begins nothing. (dm4) The desk shows the old team's mirror until the new lead's catalog is in the new
 * mirror, then the new one; the relay works for the new team. (dm5) The old team is let go only then. (dm6) The request written for a
 * move's join leaves no team. (dm7) The knock carries the move door bound to the certificate it knocks with, and never one bound to
 * another. (dm8) The hand-up is the old team's newest edition its lead signed, in a box copy for the new team that names the order
 * and is signed by this desk's key as a Studio checks one, sealed to the new lead's box, needing nothing of the old lead but the pin.
 * (dm14) A desk named to hand up after it took the order without a hand-up writes it once, from the edition it holds then, and the
 * take is not begun again.
 * THE HONEST CASES. (dm9) A desk off for days, its certificate lapsed: its held door asks nothing, the old team's catalog stays shown,
 * and the renewal's door bound to the new certificate is taken. (dm10) A desk pinned to two teams: the move takes the one it names, and
 * the other's pin, keys and channel are untouched through the move and its settling. (dm11) Untaken desk files sent to the old
 * team are resent to the new one: at the settling, this desk's own working copies in the old mirror, plain, in a team envelope or
 * sealed to the old lead's box, are written again where the folder now is; its notes, answers and other desks' files stay. (dm12) What
 * cannot be written yet stays owed across a restart, kept in the history and the envelope, and goes once it can; owed to a team this
 * desk has left, it goes. (dm13) The answer this desk gave the old lead's ask is resent as it is, its ask and team the old ones,
 * sealed to the new lead's box, whether it was sealed to the old lead's box (read from the history) or under the team key; one
 * another desk signed is not, and an answer of this desk's own already at the new team stands.
 *
 * THE SHELL'S HALF IS SLICED from shell/main.js, as tests/desk-join-invited.mjs slices it, and run over stand-ins; relay/core.cjs is
 * required for dm1. No window, no relay, no service reached.
 *
 * EVERY GUARD IS SHOWN RED (dm-plants): the line carrying its plant tag is put in another form in memory and the same case is read
 * again; nothing on disk is touched. Skipped under ETIUDA_PLANTS=off.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { shellText, fileOf } from "./shell-code.cjs";

const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const MAIN = shellText(ROOT);
const C = require(path.join(ROOT, "relay", "core.cjs"));
const K = require(path.join(ROOT, "relay", "test", "grant-kit.cjs"));
const PLANTS_OFF = process.env.ETIUDA_PLANTS === "off";
const LEGS = 14, PLANTS = 29;
const EXPECTED = LEGS + (PLANTS_OFF ? 0 : PLANTS);

let asserted = 0, failed = 0;
function check(ok, line) {
  asserted++;
  if (ok) console.log("  ok   " + line);
  else { failed++; console.log("  FAIL " + line); }
}

/* ---- the shell's slices ---------------------------------------------------------------------------------------------------- */
function decl(start) {
  const src = fileOf(MAIN, "\n" + start), at = src.indexOf("\n" + start);
  if (at < 0 || src.indexOf("\n" + start, at + 1) >= 0) throw new Error("not in shell/main.js once: " + start);
  if (/^const /.test(start)) return src.slice(at + 1, src.indexOf("\n", at + 1));
  return src.slice(at + 1, src.indexOf("\n}", at + 1) + 2);
}
const SLICES = ["const SPKI_ED25519 =", "const SIGNIN_KEY_ID =", "const SEALED_TEAM_RE =", "const MOVE_ALSO_MAX =", "function canonJson(", "function signinVerified(",
  "const SIGNIN_MOVE_FIELDS =", "function signinMoveOk(", "function moveKept(", "function moveFromTeam(", "function signinMoveDue(",
  "function signinMoveNow(", "function moveShownRt(", "function moveArrived(", "function moveSettle(", "function moveHeldBack(", "const HAND_UP_STEM =",
  "function moveHandUp(", "function moveCarried(", "function moveOwe(", "function moveOwedKept(", "function tryMoveOwed(", "const HISTORY_SHA_RE =", "const ANSWER_KIND =", "const ANSWER_LEAD_KIND =",
  "const ANSWER_STEM =", "function moveAnswerText(", "function moveAnswerOwed(",
  "const SEALED_KIND =", "const BRANCH_LEAD_KIND =", "const BRANCH_LEAD_INNER =", "const BRANCH_LEAD_PREFIX =", "function signedBytesOf(", "function branchLeadSignedBytes(",
  "function branchSign(", "function branchIdOf(", "function branchLeadGenuine(", "function signinDoorInvite(", "function signinDoorKept(", "function doorLeavesOwed(", "function relayHere(", "function relayWorks(", "function catalogFolder(", "function desksOf("];
const TEXT = SLICES.map(decl).join("\n");
/* The stand-ins the slices reach, by name: each run hands its own. */
const STANDS = ["fs", "path", "crypto", "Buffer", "console", "URL", "st", "teamPins", "teamChannel", "teamKeys", "teamPinFrom", "teamLeft", "teamBarred",
  "teamShown", "teamRelayGone", "relayCatalogNamed", "teamRoster"];
/* The slices over `st`: the desk's state and its calls, recorded. `swap` [from, to] puts one line in another form, for a plant. */
function load(st, swap) {
  let text = TEXT;
  if (swap) {
    if (text.split(swap[0]).length !== 2) throw new Error("plant anchor not in the slices once: " + swap[0]);
    text = text.replace(swap[0], swap[1]);
  }
  const head = [
    "let moveOwed = st.owed || [], deskKeys = {}, teamJoin = st.join || null, teamMove = st.move || null, teamStamp = \"\", joinTold = false;",
    /* The desk's kept list and an administrator's orders are tests/desk-move-real.mjs's. */
    "let moveUnkept = false, teamArrive = null; const keepTeamCatalogs = () => true, orderFor = () => ({});",
    "const NOTE_ROOT = st.root, signinLabRoot = \"\", SIGNIN_DESK_PACKED = true, theWindow = null;",
    "const readDesk = () => ({});",
    "const branchIdentity = () => st.me;",
    "const signinState = () => ({ held: st.held });",
    "const signinCertOk = c => !!c && c.desk === st.me.key;",
    "const signinCertEarly = () => false;",
    "const signinRevokedHas = () => false;",
    "const signinDoorAddressOk = d => !!d && /^https:\\/\\/etiuda\\.dev\\/relay\\/v1$/.test(String(d.url));",
    "const inviteDoor = parsed => st.policy === \"waiting\" ? \"waiting\" : st.policy && (!parsed || !parsed.lead || parsed.lead.public !== st.policy) ? \"policy\" : \"\";",
    "const joinCommit = () => \"c\".repeat(64);",
    "const newestEpoch = () => 0;",
    "const inviteBeforeFor = () => null;",
    "const relayMirrorOf = rt => path.join(st.dir, rt);",
    "const persistDeskEnvelope = () => { st.persisted++; };",
    "const relayRun = () => { st.ran++; };",
    "const catalogFolderChanged = () => { st.folderChanged++; };",
    "const sendJoin = () => {};",
    "const ecFilesIn = dir => { try { return fs.readdirSync(dir).filter(n => /\\.ec$/.test(n)).map(n => path.join(dir, n)); } catch { return []; } };",
    "const catalogPeek = text => ({ data: JSON.parse(text) });",
    "const isV2 = d => !!d && d.kind === \"etiuda-catalog\" && d.format === 2;",
    "const catalogSigValid = (d, pub, keyId) => !!d && !!d.sig && d.sig.by === pub && d.sig.keyId === keyId;",
    /* No author but the lead publishes to these teams; another leader's catalog is tests/relay-authors.mjs's. */
    "const teamTextChosen = () => ({ doc: null }), teamWhole = () => false, authorPub = () => null, RelayChannel = () => ({ authorsOf: () => [] });",
    "const editionRev = d => +d.rev || 0;",
    "const lineageOf = d => [String(d.id)];",
    "const contentStamp = () => st.stamp;",
    "const deskBranch = { sign: { priv: \"sealed\", pub: st.me.key } }, openPrivate = () => st.signKey;",
    "const branchStemOk = stem => /^[a-z0-9-]+$/.test(stem);",
    "const heldBranch = st.held2;",
    "const writeBranch = (stem, text) => { st.wrote.push([stem, text]); return st.writeHeld.has(stem) ? { ok: false, held: true } : { ok: true }; };",
    "const historyKeep = (file, text) => { const sha = crypto.createHash(\"sha256\").update(text).digest(\"hex\"); st.blobs[sha] = text; st.history.push({ sha, path: file, last: 9 }); return { sha }; };",
    "const folderAnswers = () => true;",
    "const teamUse = () => st.use || { member: false };",
    "const branchDest = stem => { const root = catalogFolder(), dir = path.join(root, \"desks\", st.me.id); return { root, dir, dest: path.join(dir, stem + \".ec\") }; };",
    "const sealAnswerLead = (box, team, keyId, deskId, text) => ({ answerTo: box, team, keyId, deskId, inner: JSON.parse(text) });",
    "const historyRead = () => ({ versions: st.history });",
    "const historyText = sha => st.blobs[sha];",
    "const readOwn = (file, enc) => fs.readFileSync(file, enc);",
    "const sha256Hex = buf => crypto.createHash(\"sha256\").update(buf).digest(\"hex\");",
    "const answerKeepPut = (name, text) => { st.answers[name] = text; return true; }, answerKeepGet = name => st.answers[name] || \"\", answerKeepDrop = name => { delete st.answers[name]; };",
    "const teamOpen = d => d.team === T_TEAM && st.teamKeys[d.team] ? d.inner : null;",
    "const T_TEAM = " + JSON.stringify(T) + ";",
    "const sealBranchLead = (box, team, keyId, deskId, text) => ({ sealedTo: box, team, keyId, deskId, inner: JSON.parse(text) });",
    "const writeReplacing = (file, text) => fs.writeFileSync(file, text);",
    "const forgetLead = t => { st.forgot.push(t); delete teamPins[t]; delete teamKeys[t]; delete teamChannel[t]; };",
    "const memberRequestDoc = () => ({ kind: \"request\" });",
    "const signinDoorRequest = (doc, id, key, cert, door) => Object.assign({}, doc, { door });",
    "const writeJoin = (doc, file) => { st.wroteJoin.push(file); fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, JSON.stringify(doc)); };",
    "const signinDoorLeaves = team => Object.keys(teamPins).filter(t => t !== team);",
    "const pinTrusted = t => teamPins[t] || null;",
    "const leadPolicyNow = () => ({ waits: false, lead: \"\" });",
    "const relayFollowed = t => !!teamPins[t];",
    "const relayFollowsPin = (t, pin) => !!pin;",
    "const pinApart = () => null;",
    "const rawCatalogFolder = () => st.raw;",
    /* desksOf reads the default; a mirror is never it, so its desks/ is inside it. */
    "const defaultDeskRoot = () => path.join(st.dir, \"documents\", \"Etiuda\"), defaultCatalogFolder = () => path.join(defaultDeskRoot(), \"catalogs\");",
  ].join("\n");
  const body = head + "\n" + text + "\nreturn { signinMoveOk, moveKept, signinMoveDue, signinMoveNow, moveShownRt, moveSettle, moveHandUp, signinDoorInvite,"
    + " signinDoorKept, relayHere, catalogFolder, branchLeadGenuine, tryMoveOwed, moveOwedKept, state: () => ({ teamJoin, teamMove, moveOwed }) };";
  return new Function(...STANDS, body)(...STANDS.map(n => n === "fs" ? fs : n === "path" ? path : n === "crypto" ? crypto : n === "Buffer" ? Buffer
    : n === "console" ? { error: () => {}, log: () => {} } : n === "URL" ? URL : n === "st" ? st : n === "relayCatalogNamed" ? st.named : st[n]));
}

/* ---- the stand-ins: illustrations, of the service's shapes ------------------------------------------------------------------ */
const WORK = fs.mkdtempSync(path.join(os.tmpdir(), "desk-move-"));
const SPKI = Buffer.from("302a300506032b6570032100", "hex");
const hex = n => crypto.randomBytes(n).toString("hex");
const sha = b => crypto.createHash("sha256").update(b).digest("hex");
function keyPair() {
  const p = crypto.generateKeyPairSync("ed25519");
  const pub = p.publicKey.export({ type: "spki", format: "der" }).subarray(SPKI.length).toString("hex");
  return { pub, privateKey: p.privateKey };
}
const ROOT_PUB = K.ROOT.pub, NOW = Date.now(), DAY = 86400000;
const T = "t-" + "1".repeat(16), U = "t-" + "2".repeat(16), B = "t-" + "3".repeat(16);
const T_RT = "a".repeat(32), U_RT = "b".repeat(32);
/* A move door as the service signs one, for team B, beside `cert`; `o` overrides fields before the signing, or signs it otherwise. */
function moveOf(cert, o) {
  const opts = o || {}, lead = opts.lead || keyPair(), signer = opts.signer || K.DELEGATE;
  const m = Object.assign({ kind: "etiuda-move-door", format: 1, move: opts.id || hex(16), cert: cert.sig.value, from: T_RT, team: B, rt: opts.rt || "c".repeat(32),
    url: "https://etiuda.dev/relay/v1", keyId: "studio-" + sha(Buffer.from(lead.pub, "hex")).slice(0, 16), lead: lead.pub, box: hex(32), handUp: opts.handUp === true,
    issued: cert.issued }, opts.fields || {});
  for (const k of opts.omit || []) delete m[k];
  m.sig = { alg: "ed25519", keyId: signer.id, value: "" };
  m.sig.value = crypto.sign(null, C.moveBytes(m), (opts.forger || signer).privateKey).toString("hex");
  return m;
}
/* A desk on team T (and U where `two`), signed in with a current certificate, its mirrors under a fresh folder. */
function desk(o) {
  const own = keyPair(), me = { id: "k-" + sha(Buffer.from(own.pub, "hex")).slice(0, 16), key: own.pub, box: hex(32) }, opts = o || {};
  const cert = K.certFor(me.key, hex(16), opts.issued || NOW - 60000, opts.span || DAY);
  const leadA = keyPair(), dir = fs.mkdtempSync(path.join(WORK, "d-"));
  const st = { me, signKey: own.privateKey, held2: new Map(), wrote: [], writeHeld: new Set(), history: [], blobs: {}, answers: {}, stamp: new Date(NOW).toISOString(), root: ROOT_PUB, dir, raw: path.join(dir, "own"), persisted: 0, ran: 0, folderChanged: 0, forgot: [], wroteJoin: [], named: new Set(),
    teamPins: { [T]: { keyId: "studio-" + sha(Buffer.from(leadA.pub, "hex")).slice(0, 16), public: leadA.pub } }, teamChannel: { [T]: { kind: "relay", rt: T_RT, url: "https://etiuda.dev/relay/v1" } },
    teamKeys: { [T]: { 1: "sealed" } }, teamPinFrom: { [T]: "invite" }, teamLeft: {}, teamBarred: new Set(), teamShown: {}, teamRelayGone: {}, teamRoster: {}, policy: "" };
  if (opts.two) {
    const leadU = keyPair();
    st.teamPins[U] = { keyId: "studio-" + sha(Buffer.from(leadU.pub, "hex")).slice(0, 16), public: leadU.pub };
    st.teamChannel[U] = { kind: "relay", rt: U_RT, url: "https://etiuda.dev/relay/v1" };
    st.teamKeys[U] = { 1: "sealed-u" }; st.teamPinFrom[U] = "invite";
  }
  st.held = { cert };
  st.leadA = leadA;
  return st;
}
/* A catalog its lead "signed" as the stand-in catalogSigValid reads it, written into a mirror. */
function catalogIn(st, rt, pin, rev, id) {
  const dir = path.join(st.dir, rt);
  fs.mkdirSync(dir, { recursive: true });
  const doc = { kind: "etiuda-catalog", format: 2, id: id || "cat-1", rev, sig: { by: pin.public, keyId: pin.keyId } };
  fs.writeFileSync(path.join(dir, (id || "cat-1") + "-" + rev + ".ec"), JSON.stringify(doc));
  return doc;
}
const brief = o => JSON.stringify(o);

/* ---- the legs -------------------------------------------------------------------------------------------------------------- */
/* dm1: the desk and the relay judge a move door alike. */
function judgedAlike(swap) {
  const s = load(desk(), swap), deskKey = keyPair(), cert = K.certFor(deskKey.pub, hex(16), NOW, DAY), later = K.certFor(deskKey.pub, hex(16), NOW + 1000, DAY);
  const other = { id: "svc-" + hex(6), pub: keyPair().pub };
  const cases = {
    good: [moveOf(cert), cert], laterCert: [moveOf(cert), later], forged: [moveOf(cert, { forger: keyPair() }), cert],
    otherSigner: [moveOf(cert, { signer: Object.assign(keyPair(), { id: other.id }) }), cert], sameTeam: [moveOf(cert, { fields: { rt: T_RT } }), cert],
    keyId: [moveOf(cert, { fields: { keyId: "studio-" + hex(8) } }), cert], kind: [moveOf(cert, { fields: { kind: "etiuda-door" } }), cert],
    extra: [moveOf(cert, { fields: { until: NOW } }), cert], noHandUp: [moveOf(cert, { omit: ["handUp"] }), cert], team: [moveOf(cert, { fields: { team: "team-1" } }), cert],
  };
  const got = {};
  for (const [k, [m, c]] of Object.entries(cases)) got[k] = { desk: s.signinMoveOk(m, c), relay: C.moveWhy(m, c) === null };
  const ok = Object.values(got).every(x => x.desk === x.relay) && got.good.desk === true && Object.keys(got).filter(k => k !== "good").every(k => got[k].desk === false);
  return { ok, detail: brief(got) };
}
/* dm2: when a held door is taken. */
function dueCases(swap) {
  const run = (o, fn) => { const st = desk(o); if (fn) fn(st); return load(st, swap).signinMoveDue(st.held, NOW); };
  const got = {
    take: run({}, st => { st.held.move = moveOf(st.held.cert); }),
    notOnTeam: run({}, st => { st.held.move = moveOf(st.held.cert, { fields: { from: "d".repeat(32) } }); }),
    otherCert: run({}, st => { st.held.move = moveOf(K.certFor(st.me.key, hex(16), NOW, DAY)); }),
    taken: run({}, st => { st.held.move = moveOf(st.held.cert); st.move = { move: st.held.move, from: T, at: NOW }; }),
    policyA: run({}, st => { st.held.move = moveOf(st.held.cert); st.policy = st.leadA.pub; }),
    policyB: run({}, st => { const lead = keyPair(); st.held.move = moveOf(st.held.cert, { lead }); st.policy = lead.pub; }),
    policyWaits: run({}, st => { st.held.move = moveOf(st.held.cert); st.policy = "waiting"; }),
    joining: run({}, st => { st.held.move = moveOf(st.held.cert); st.join = { team: U }; }),
    heldAgain: run({}, st => { st.held.move = moveOf(st.held.cert); st.policy = st.leadA.pub; st.move = { move: st.held.move, from: T, at: NOW, held: "policy" }; }),
    released: run({}, st => { st.held.move = moveOf(st.held.cert); st.move = { move: st.held.move, from: T, at: NOW, held: "policy" }; }),
  };
  const want = { take: "take", notOnTeam: "", otherCert: "", taken: "", policyA: "policy", policyB: "take", policyWaits: "wait", joining: "take", heldAgain: "", released: "take" };
  return { ok: Object.keys(want).every(k => got[k] === want[k]), detail: brief(got) };
}
/* dm3, dm4, dm5, dm6, dm7: a move taken, shown, knocked, written and settled. */
function moveRun(swap) {
  const st = desk(), s = load(st, swap), leadB = keyPair();
  st.held.move = moveOf(st.held.cert, { lead: leadB });
  const pinA = st.teamPins[T];
  catalogIn(st, T_RT, pinA, 3);
  const took = s.signinMoveNow(), after = s.state();
  const joined = !!after.teamJoin && after.teamJoin.team === B && after.teamJoin.invite.relay.door === true && after.teamJoin.invite.relay.box === st.held.move.box;
  const kept = !!st.teamPins[T] && !!st.teamKeys[T] && !!st.teamChannel[T];
  /* The new team admitted: its pin and channel stand; the relay works for it, the desk shows the old team's mirror. */
  st.teamChannel[B] = { kind: "relay", rt: st.held.move.rt, url: st.held.move.url };
  const s2 = load(Object.assign(st, { join: null, move: after.teamMove }), swap);
  const here = s2.relayHere(), shownBefore = s2.catalogFolder();
  const knock = s2.signinDoorInvite(B, st.held.move.rt);
  /* The knock as a join at B's door would make it, the join restored. */
  const s3 = load(Object.assign(st, { join: after.teamJoin, move: after.teamMove }), swap);
  const knockJoin = s3.signinDoorInvite(B, st.held.move.rt);
  const staleSt = Object.assign({}, st, { held: { cert: K.certFor(st.me.key, hex(16), NOW, DAY), move: st.held.move } });
  const knockStale = load(staleSt, swap).signinDoorInvite(B, st.held.move.rt);
  const mirror = path.join(st.dir, st.held.move.rt);
  fs.mkdirSync(mirror, { recursive: true });
  const leaves = st.forgot.length, written = s3.signinDoorKept(B, mirror, hex(16)), leftOnRequest = st.forgot.length - leaves;
  /* A file in the new mirror its lead did not sign is no catalog of the new team's. */
  catalogIn(st, st.held.move.rt, { public: hex(32), keyId: "studio-other" }, 7, "cat-other");
  const settledEarly = s2.moveSettle(B);
  catalogIn(st, st.held.move.rt, st.teamPins[B], 1, "cat-b");
  const shownAfter = s2.catalogFolder(), settled = s2.moveSettle(B), end = s2.state();
  const ok = took && joined && kept && here && here.team === B && shownBefore === path.join(st.dir, T_RT) && !!knockJoin && knockJoin.move === st.held.move
    && !!knockStale && knockStale.move === undefined && written === true && leftOnRequest === 0 && settledEarly === false
    && shownAfter === mirror && settled === true && st.forgot.indexOf(T) >= 0 && end.teamMove === null;
  return { ok, took, joined, kept, here: here && here.team, shownBefore, shownAfter, knock: !!knock, knockJoinMove: !!knockJoin && !!knockJoin.move,
    knockStaleMove: !!knockStale && !!knockStale.move, written, leftOnRequest, settledEarly, settled, forgot: st.forgot, moveAfter: end.teamMove };
}
/* dm8: the hand-up, with nothing of the old lead's but the pin. */
function handUpRun(swap) {
  const st = desk(), s = load(st, swap);
  st.held.move = moveOf(st.held.cert, { handUp: true });
  const pinA = st.teamPins[T];
  catalogIn(st, T_RT, pinA, 2); catalogIn(st, T_RT, pinA, 5); catalogIn(st, T_RT, { public: hex(32), keyId: "studio-x" }, 9);
  s.signinMoveNow();
  let env = null;
  try { env = JSON.parse(fs.readFileSync(path.join(st.dir, st.held.move.rt, "desks", st.me.id, "catalog-handup.ec"), "utf8")); } catch { env = null; }
  const m = st.held.move, st2 = s.state();
  const said = env && env.inner, genuine = !!said && s.branchLeadGenuine(said, st.me.id, st.me.key);
  const forged = !!said && s.branchLeadGenuine(Object.assign({}, said, { handup: { move: hex(16) } }), st.me.id, st.me.key);
  const ok = !!env && env.sealedTo === m.box && env.team === B && env.keyId === m.keyId && env.deskId === st.me.id && said.kind === "etiuda-branch-lead"
    && said.team === B && !!said.handup && said.handup.move === m.move && said.content === st.stamp && said.file.rev === 5 && said.file.sig.by === pinA.public
    && genuine && !forged && st2.teamMove.handed === true;
  return { ok, detail: brief({ sealedTo: env && env.sealedTo === m.box, team: env && env.team, move: !!said && !!said.handup && said.handup.move === m.move,
    rev: said && said.file.rev, genuine, forged, handed: st2.teamMove && st2.teamMove.handed }) };
}
/* dm14: a desk that took the order without a hand-up and is named to hand up later writes it from the edition it holds then, once,
   and the take, its join and the team left stand as they were. */
function handLaterRun(swap) {
  const st = desk(), s = load(st, swap), leadB = keyPair(), id = hex(16);
  const pinA = st.teamPins[T];
  catalogIn(st, T_RT, pinA, 2);
  st.held.move = moveOf(st.held.cert, { id, lead: leadB });
  const took = s.signinMoveNow(), first = s.state(), join = first.teamJoin, at = first.teamMove.at;
  const hup = () => path.join(st.dir, st.held.move.rt, "desks", st.me.id, "catalog-handup.ec");
  const none = !fs.existsSync(hup());
  /* The old lead signs a later edition; the renewal's door for the same order now asks this desk for the hand-up. */
  catalogIn(st, T_RT, pinA, 6);
  const s2 = load(Object.assign(st, { join, move: first.teamMove }), swap);
  st.held = Object.assign({}, st.held, { move: moveOf(st.held.cert, { id, lead: leadB, handUp: true }) });
  const due = s2.signinMoveDue(st.held, NOW), ran = st.ran, handed = s2.signinMoveNow(), second = s2.state();
  let env = null;
  try { env = JSON.parse(fs.readFileSync(hup(), "utf8")); } catch { env = null; }
  const said = env && env.inner;
  /* The next renewal hands the same door again: nothing more is asked. */
  const s3 = load(Object.assign(st, { join: second.teamJoin, move: second.teamMove }), swap);
  const again = s3.signinMoveDue(st.held, NOW);
  const row = { took, none, due, handed, again, rev: said && said.file && said.file.rev, move: !!said && !!said.handup && said.handup.move === id,
    sealed: !!env && env.sealedTo === st.held.move.box, sameJoin: second.teamJoin === join, sameAt: !!second.teamMove && second.teamMove.at === at,
    mark: !!second.teamMove && second.teamMove.handed === true, kept: !!st.teamPins[T] && !!st.teamChannel[T], ran: st.ran > ran };
  const ok = took && none && due === "hand" && handed === true && again === "" && row.rev === 6 && row.move && row.sealed && row.sameJoin && row.sameAt
    && row.mark && row.kept && row.ran;
  return { ok, detail: brief(row) };
}
/* dm3's held case: policy naming the old lead begins nothing and keeps the old team. */
function heldRun(swap) {
  const st = desk(), s = load(st, swap);
  st.held.move = moveOf(st.held.cert);
  st.policy = st.leadA.pub;
  const took = s.signinMoveNow(), after = s.state();
  const ok = took === true && after.teamJoin === null && !!after.teamMove && after.teamMove.held === "policy" && !!st.teamPins[T] && !!st.teamKeys[T]
    && s.catalogFolder() === path.join(st.dir, T_RT);
  return { ok, detail: brief({ took, join: after.teamJoin, held: after.teamMove && after.teamMove.held, folder: path.basename(s.catalogFolder()) }) };
}
/* dm9: a desk off for days, its certificate lapsed: nothing asked, the old team shown; the renewal's door bound to the new one is taken. */
function offlineRun(swap) {
  const st = desk({ issued: NOW - 9 * DAY, span: 7 * DAY });
  st.held.move = moveOf(st.held.cert);
  const s = load(st, swap), lapsed = s.signinMoveDue(st.held, NOW), shown = s.catalogFolder();
  st.held = { cert: K.certFor(st.me.key, hex(16), NOW, DAY) };
  st.held.move = moveOf(st.held.cert);
  const s2 = load(st, swap), renewed = s2.signinMoveDue(st.held, NOW), took = s2.signinMoveNow();
  st.teamChannel[B] = { kind: "relay", rt: st.held.move.rt, url: st.held.move.url };
  const shownMoving = load(Object.assign(st, { join: null, move: s2.state().teamMove }), swap).catalogFolder();
  const ok = lapsed === "" && shown === path.join(st.dir, T_RT) && renewed === "take" && took === true && shownMoving === path.join(st.dir, T_RT);
  return { ok, detail: brief({ lapsed, shown: path.basename(shown), renewed, took, shownMoving: path.basename(shownMoving) }) };
}
/* dm10: a desk on two teams: the move touches the one it names. */
function twoTeamsRun(swap) {
  const st = desk({ two: true }), s = load(st, swap), leadB = keyPair();
  st.held.move = moveOf(st.held.cert, { lead: leadB });
  const pinU = st.teamPins[U], keysU = st.teamKeys[U], chU = st.teamChannel[U];
  const took = s.signinMoveNow(), mv = s.state().teamMove;
  st.teamChannel[B] = { kind: "relay", rt: st.held.move.rt, url: st.held.move.url };
  const s2 = load(Object.assign(st, { join: null, move: mv }), swap);
  catalogIn(st, st.held.move.rt, st.teamPins[B], 1, "cat-b");
  const settled = s2.moveSettle(B);
  const ok = took && mv.from === T && settled && st.forgot.length === 1 && st.forgot[0] === T && st.teamPins[U] === pinU && st.teamKeys[U] === keysU && st.teamChannel[U] === chU;
  return { ok, detail: brief({ took, from: mv && mv.from, settled, forgot: st.forgot, uKept: st.teamPins[U] === pinU && st.teamKeys[U] === keysU }) };
}
/* dm11: this desk's own working copies sent to the old team, written again at the new one when the move settles. */
function carryRun(swap) {
  const st = desk(), s = load(st, swap);
  st.held.move = moveOf(st.held.cert);
  const took = s.signinMoveNow(), mv = s.state().teamMove;
  st.teamChannel[B] = { kind: "relay", rt: st.held.move.rt, url: st.held.move.url };
  const s2 = load(Object.assign(st, { join: null, move: mv }), swap);
  const mine = (tail, rev) => JSON.stringify({ kind: "etiuda-catalog", format: 2, id: st.me.id + "-" + tail, rev, desk: { id: st.me.id, key: st.me.key, box: st.me.box } });
  const dir = path.join(st.dir, T_RT, "desks", st.me.id);
  fs.mkdirSync(dir, { recursive: true });
  const put = (name, v) => fs.writeFileSync(path.join(dir, name), typeof v === "string" ? v : JSON.stringify(v));
  const plain = mine("0000000a", 2), sealed = mine("0000000b", 4), boxed = mine("0000000c", 1);
  put("songs-0000000a.ec", plain);
  put("hymns-0000000b.ec", { format: 1, kind: "etiuda-sealed", team: T, epoch: 1, inner: sealed });
  put("chants-0000000c.ec", { format: 1, kind: "etiuda-branch-sealed", team: T, keyId: "studio-x", enc: "0".repeat(64), ct: "00" });
  st.blobs.s1 = boxed; st.blobs.s0 = mine("0000000c", 0);
  st.history.push({ sha: "s0", path: path.resolve(path.join(dir, "chants-0000000c.ec")), last: 1 }, { sha: "s1", path: path.resolve(path.join(dir, "chants-0000000c.ec")), last: 2 });
  put("other-0000000d.ec", { kind: "etiuda-catalog", format: 2, id: "k-" + "9".repeat(16) + "-0000000d", desk: { id: "k-" + "9".repeat(16) } });
  put("in-use.ec", plain); put("catalog-answer.ec", plain); put("join.json", "{}");
  catalogIn(st, st.held.move.rt, st.teamPins[B], 1, "cat-b");
  const settled = s2.moveSettle(B), wrote = st.wrote.map(([stem]) => stem).sort();
  const texts = Object.fromEntries(st.wrote);
  const ok = took && settled && wrote.join() === "chants-0000000c,hymns-0000000b,songs-0000000a" && texts["songs-0000000a"] === plain
    && texts["hymns-0000000b"] === sealed && texts["chants-0000000c"] === boxed && st.forgot.indexOf(T) >= 0;
  return { ok, detail: brief({ took, settled, wrote, boxedFromHistory: texts["chants-0000000c"] === boxed, sealedOpened: texts["hymns-0000000b"] === sealed }) };
}
/* dm12: a copy that cannot be written yet stays owed across a restart, and goes once it can; one owed to a team left goes. */
function owedRun(swap) {
  const st = desk(), s = load(st, swap);
  st.held.move = moveOf(st.held.cert);
  s.signinMoveNow();
  const mv = s.state().teamMove;
  st.teamChannel[B] = { kind: "relay", rt: st.held.move.rt, url: st.held.move.url };
  const s2 = load(Object.assign(st, { join: null, move: mv }), swap);
  const text = JSON.stringify({ kind: "etiuda-catalog", format: 2, id: st.me.id + "-0000000e", rev: 3, desk: { id: st.me.id, key: st.me.key, box: st.me.box } });
  const dir = path.join(st.dir, T_RT, "desks", st.me.id);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "psalms-0000000e.ec"), text);
  catalogIn(st, st.held.move.rt, st.teamPins[B], 1, "cat-b");
  st.writeHeld.add("psalms-0000000e");
  const settled = s2.moveSettle(B), owedAfter = s2.state().moveOwed.length, heldInMemory = st.held2.has("psalms-0000000e");
  /* The restart: the envelope read back, the history standing, the in-memory hold gone. */
  const kept = s2.moveOwedKept(JSON.parse(JSON.stringify(s2.state().moveOwed)));
  st.held2.clear(); st.writeHeld.clear(); st.wrote.length = 0;
  const s3 = load(Object.assign(st, { join: null, move: null, owed: kept }), swap);
  s3.tryMoveOwed();
  const written = st.wrote.length === 1 && st.wrote[0][0] === "psalms-0000000e" && st.wrote[0][1] === text, owedEnd = s3.state().moveOwed.length;
  /* Owed to a team this desk has left: it goes, unwritten. */
  const s4 = load(Object.assign(st, { owed: kept.map(o => Object.assign({}, o, { to: "t-" + "4".repeat(16) })) }), swap);
  st.wrote.length = 0;
  s4.tryMoveOwed();
  const leftGoes = kept.length === 1 && s4.state().moveOwed.length === 0 && st.wrote.length === 0;
  const ok = settled && owedAfter === 1 && !heldInMemory && kept.length === 1 && written && owedEnd === 0 && leftGoes;
  return { ok, detail: brief({ settled, owedAfter, heldInMemory, kept: kept.length, written, owedEnd, leftGoes }) };
}
/* dm13: the answer to the old lead's ask resent to the new lead's box as it is. */
function answerRun(swap) {
  const rows = {};
  for (const kind of ["box", "team", "other", "own"]) {
    const st = desk(), s = load(st, swap);
    st.held.move = moveOf(st.held.cert);
    s.signinMoveNow();
    const mv = s.state().teamMove;
    st.teamChannel[B] = { kind: "relay", rt: st.held.move.rt, url: st.held.move.url };
    const s2 = load(Object.assign(st, { join: null, move: mv }), swap);
    const inner = JSON.stringify({ format: 1, kind: "etiuda-catalog-answer", ask: "ask-" + hex(4), team: T, sha256: hex(32), catalog: {},
      sig: { alg: "Ed25519", keyId: kind === "other" ? "k-" + "9".repeat(16) : st.me.id, value: hex(64) } });
    const dir = path.join(st.dir, T_RT, "desks", st.me.id), file = path.join(dir, "catalog-answer.ec");
    fs.mkdirSync(dir, { recursive: true });
    if (kind === "team") fs.writeFileSync(file, JSON.stringify({ format: 1, kind: "etiuda-sealed", team: T, epoch: 1, inner }));
    else {
      fs.writeFileSync(file, JSON.stringify({ format: 1, kind: "etiuda-answer-sealed", team: T, keyId: "studio-a", enc: "0".repeat(64), ct: "00" }));
      st.answers["team-" + T] = inner;
    }
    const bDir = path.join(st.dir, st.held.move.rt, "desks", st.me.id), bFile = path.join(bDir, "catalog-answer.ec");
    if (kind === "own") { fs.mkdirSync(bDir, { recursive: true }); fs.writeFileSync(bFile, "own"); }
    catalogIn(st, st.held.move.rt, st.teamPins[B], 1, "cat-b");
    st.use = { member: true, seal: { team: B, box: "b".repeat(64), lead: { keyId: "studio-b" } } };
    const settled = s2.moveSettle(B);
    let got = null;
    try { got = fs.readFileSync(bFile, "utf8"); } catch { got = null; }
    const env = got && got !== "own" ? JSON.parse(got) : null;
    const row = { settled, owed: s2.state().moveOwed.length, written: !!env, kept: got === "own" };
    row.asIs = !!env && env.answerTo === "b".repeat(64) && env.team === B && env.deskId === st.me.id && JSON.stringify(env.inner) === inner;
    row.ok = settled && row.owed === 0 && (kind === "other" ? got === null : kind === "own" ? row.kept : row.asIs);
    rows[kind] = row;
  }
  return { ok: Object.values(rows).every(r => r.ok), detail: brief(rows) };
}

const CASES = {
  dm1: [judgedAlike, "the desk judges a move door as the relay's moveWhy does: a good one beside its certificate holds; one beside a later certificate, forged, of another signer, leaving the team it joins, with a key id not its lead's, of another kind or another shape is refused by both"],
  dm2: [dueCases, "a held move door is taken where this desk is on the team it leaves, its certificate stands and the order is new; another team's, another certificate's or a taken order asks nothing; policy naming the old lead holds it once, policy naming the new lead or none lets it go, policy unanswered waits, and a join not yet done gives way"],
  dm3: [s => { const r = moveRun(s); return { ok: r.ok && r.took && r.joined && r.kept, detail: brief(r) }; }, "a move door is taken with no press: a join at the new team's door, its lead and box from the door, with the old team still pinned and its keys kept"],
  dm4: [s => { const r = moveRun(s); return { ok: r.ok && r.here === B && /[\\/]a{32}$/.test(r.shownBefore), detail: brief(r) }; }, "while the new team's lead has signed no catalog into its mirror the relay works for the new team and the desk shows the old team's mirror; once it has, the new one"],
  dm5: [s => { const r = moveRun(s); return { ok: r.ok && r.settledEarly === false && r.settled === true, detail: brief(r) }; }, "the old team is let go only once the new lead's catalog is in the new mirror, and the move is then done"],
  dm6: [s => { const r = moveRun(s); return { ok: r.ok && r.written && r.leftOnRequest === 0, detail: brief(r) }; }, "the request a move's join writes leaves no team"],
  dm7: [s => { const r = moveRun(s); return { ok: r.ok && r.knockJoinMove && !r.knockStaleMove, detail: brief(r) }; }, "the knock carries the move door bound to the certificate it knocks with, and none bound to another"],
  dm8: [handUpRun, "the hand-up is the old team's newest edition its lead signed, in a box copy naming the order, signed by this desk's key, sealed to the new lead's box and written in the new team's mirror, from the pin this desk holds and nothing of the old lead's computer"],
  dm9: [offlineRun, "a desk off for days with a lapsed certificate asks nothing of the door it held and shows the old team's catalog; the renewal's door bound to its new certificate is taken, and the old team is still shown"],
  dm10: [twoTeamsRun, "a desk on two teams: the move takes and lets go the one it names, and the other's pin, keys and channel are untouched"],
  dm11: [carryRun, "untaken desk files are resent: at the settling, this desk's own working copies in the old mirror, plain, in the team's envelope and sealed to the old lead's box from the kept history, are written again at the new team; its notes and other desks' files are not"],
  dm13: [answerRun, "the answer to the old lead's ask is resent as it is to the new lead's box, from the text kept for it or the team envelope; another desk's is not, and this desk's own answer at the new team stands"],
  dm14: [handLaterRun, "a desk named to hand up after it took the order without a hand-up writes it from the edition it holds then, once, and its take, its join and the team left stand as they were"],
  dm12: [owedRun,"a copy the new team cannot take yet stays owed across a restart, from the history and the envelope, and is written once it can; one owed to a team left goes"],
};
const results = {};
for (const [id, [fn, line]] of Object.entries(CASES)) {
  let r;
  try { r = fn(null); } catch (e) { r = { ok: false, detail: "threw " + (e && e.stack ? e.stack.split("\n").slice(0, 2).join(" ") : e) }; }
  results[id] = r.ok === true;
  check(r.ok === true, id + " " + line + ": " + r.detail);
}
/* ---- the plants: each guard's line put in another form turns its leg red --------------------------------------------------- */
const PLANTED = [
  ["dm1", "  if (m.from === m.rt) return false; /* plant:desk-move-from */", "", "a move door leaving the team it joins is taken"],
  ["dm1", "  if (!cert || !cert.sig || !cert.via || !cert.via.key || m.cert !== cert.sig.value || m.sig.keyId !== cert.via.key.id) return false; /* plant:desk-move-cert */", "", "a move door beside another certificate is taken"],
  ["dm1", "  return signinVerified(cert.via.key.pub, bytes, m.sig.value); /* plant:desk-move-sig */", "  return true;", "a forged move door is taken"],
  ["dm1", "return false; /* plant:desk-move-key-id */", "{}", "a move door's key id is not read"],
  ["dm2", "  if (took) return \"\"; /* plant:move-once */", "", "an order taken is taken again"],
  ["dm14", "  if (took && m.handUp === true && !teamMove.handed && m.team === teamMove.move.team) return \"hand\"; /* plant:move-hand-later */", "",
    "a hand-up asked after the take is never written"],
  ["dm14", "  if (took && m.handUp === true && !teamMove.handed && m.team === teamMove.move.team) return \"hand\"; /* plant:move-hand-later */",
    "  if (took && m.handUp === true) return \"hand\";", "a hand-up asked after the take is written at every renewal"],
  ["dm14", "    if (!me || !moveHandUp(m, teamMove.shows || teamMove.from, me)) return false; /* plant:move-hand-later-write */", "    if (!me) return false;",
    "a hand-up asked after the take is marked written and never written"],
  ["dm2", "  if (!moveFromTeam(m)) return \"\"; /* plant:move-on-team */", "", "a door for a team this desk is not on is taken"],
  ["dm2", "  if (shut) return teamMove && teamMove.held && teamMove.move.move === m.move ? \"\" : \"policy\"; /* plant:move-policy */", "", "policy naming the old lead does not hold the desk"],
  ["dm2", "  if (!m || !held.cert || !me || !signinCertOk(held.cert, me.key) || !(held.cert.until > now) || !signinMoveOk(m, held.cert)) return \"\"; /* plant:move-due-cert */",
    "  if (!m || !held.cert || !me) return \"\";", "a door beside a lapsed or another certificate is taken"],
  ["dm3", "      relay: { rt: m.rt, url: m.url, door: true, box: m.box } } }; /* plant:move-join */", "      relay: { rt: m.rt, url: m.url, door: true, box: hex } } };".replace("hex", "\"0\".repeat(64)"), "the join's box is not the door's"],
  ["dm4", "  return moveArrived(t) && !moveUnkept ? \"\" : String(teamChannel[shown].rt); /* plant:move-shown */", "  return \"\";", "the desk shows the new team's empty mirror while the move waits"],
  ["dm4", "  if (typeof teamMove !== \"undefined\" && teamMove && !teamMove.held && teams.indexOf(teamMove.move.team) >= 0) teams.unshift(teamMove.move.team); /* plant:move-relay-here */", "", "the relay works for the old team during a move"],
  ["dm5", "    if (peeked && isV2(peeked.data) && catalogSigValid(peeked.data, pin.public, pin.keyId)) return true; /* plant:move-arrived */", "    if (peeked) return true;", "any file in the new mirror counts as the new lead's catalog"],
  ["dm5", "    try { forgetLead(x); } catch (e) { console.error(\"etiuda: a team this desk was moved from could not be left - \" + e.message); } /* plant:move-forget */", "", "the old team is never let go"],
  ["dm6", "  if (typeof teamMove !== \"undefined\" && teamMove && !teamMove.held && teamMove.move.team === team) leaves = []; /* plant:move-join-first */", "", "the move's request leaves the old team at once"],
  ["dm7", "  if (m && m.team === team && m.rt === rt && signinMoveOk(m, cert)) out.move = m; /* plant:move-knock */", "  if (m && m.team === team) out.move = m;", "a move door bound to another certificate is knocked with"],
  ["dm8", "    if (!peeked || !isV2(peeked.data) || !catalogSigValid(peeked.data, pin.public, pin.keyId)) continue; /* plant:hand-up-signed */", "    if (!peeked) continue;", "a catalog the old lead did not sign is handed up"],
  ["dm8", "  if (m.handUp === true && moveHandUp(m, shows, me)) teamMove.handed = true; /* plant:move-hand-up */", "", "the hand-up asked of this desk is never written"],
  ["dm8", "      handup: { move: String(m.move) }, sig: { alg: \"Ed25519\", keyId: me.id } }; /* plant:hand-up-names */",
    "      sig: { alg: \"Ed25519\", keyId: me.id } };", "the hand-up names no order, so a Studio cannot tell which move it answers"],
  ["dm11", "  try { if (!t.order && pinTrusted(t.shows || t.from)) owed = moveCarried(t); } /* plant:move-carry */", "  try { void 0; }", "the settling resends nothing"],
  ["dm11", "        const v = historyRead().versions.filter(x => x.path === at).sort((x, y) => y.last - x.last)[0]; /* plant:move-carry-box */",
    "        const v = historyRead().versions.filter(x => x.path === at)[0];", "a copy sealed to the old lead's box is resent from an older kept version"],
  ["dm11", "    if (!d || d.kind !== \"etiuda-catalog\" || !d.desk || d.desk.id !== me || d.id !== me + \"-\" + stem.slice(-8)) continue; /* plant:move-carry-mine */",
    "    if (!d) continue;", "another desk's file is resent as this desk's"],
  ["dm12", "  if (e && HISTORY_SHA_RE.test(String(e.sha))) moveOwed.push({ to: to, kind: kind, stem: stem, sha: e.sha }); /* plant:move-owed-kept */",
    "  if (false) moveOwed.push(0);", "the owing is kept in memory only, so a restart forgets it"],
  ["dm13", "  if (answer) out.push([\"answer\", ANSWER_STEM, answer, path.resolve(path.join(dir, ANSWER_NAME))]); /* plant:move-carry-answer */", "",
    "the answer to the old lead's ask is not resent"],
  ["dm13", "  return d && d.kind === ANSWER_KIND && d.sig && d.sig.keyId === me ? text : \"\"; /* plant:move-answer-mine */", "  return text;",
    "an answer another desk signed is resent as this desk's"],
  ["dm13", "  if (fs.existsSync(at.dest)) return { ok: true }; /* plant:move-answer-own-stands */", "", "the old answer replaces this desk's own answer at the new team"],
  ["dm12", "    if (r && r.held) { heldBranch.delete(o.stem); left.push(o); } /* plant:move-owed-held */", "", "a copy the new team could not take yet is no longer owed"],
];
if (PLANTED.length !== PLANTS) check(false, "the plants counted " + PLANTED.length + ", declared " + PLANTS);
if (!PLANTS_OFF) {
  for (const [id, from, to, what] of PLANTED) {
    /* A plant whose line has gone from the slices is a failure, never a red. */
    const anchored = TEXT.split(from).length === 2;
    let r = { ok: true };
    if (anchored) { try { r = CASES[id][0]([from, to]); } catch (e) { r = { ok: false, detail: "threw " + e.message }; } }
    check(anchored && results[id] && r.ok !== true, "p " + id + " " + what + " turns " + id + " red" + (anchored ? "" : ": its line is not in the slices once"));
  }
}
try { fs.rmSync(WORK, { recursive: true, force: true }); } catch { /* the system's temporary folder takes it */ }
console.log((failed ? "FAIL" : "ok") + " desk-move: " + (asserted - failed) + "/" + asserted + " checks"
  + (asserted !== EXPECTED ? " (expected " + EXPECTED + ": the run did not complete)" : ""));
process.exit(asserted !== EXPECTED ? Math.max(1, Math.min(failed, 63)) : Math.min(failed, 63));
