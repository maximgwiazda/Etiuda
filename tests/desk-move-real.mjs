/* The move of the members on the real shell: shell/main.js loaded whole under a stubbed electron, its own moveSettle, forgetLead,
 * signinMoveDue and signinMoveNow driven, never a slice. Where tests/desk-move.mjs proves each step over stand-ins, this proves the
 * steps meet: what a settle lets go is really gone, and what the shell keeps across a second order or a stale join.
 *
 *     node tests/desk-move-real.mjs        exit code is the number of failed checks, capped at 63
 *
 * THE CLAIMS. (mr1) A settle lets go only teams that are really gone: where forgetLead keeps the team left (machine policy holds it),
 * the move stays and nothing is cleared; machine policy that comes to name the old lead after the take holds the move and lets the
 * new team go; policy unread waits with both kept; policy that comes to name the new lead keeps a superseded team of that lead,
 * and the settle completes. (mr2) A second order before the first settles keeps every team not yet let go:
 * a chained order (the new team moved on before its first catalog) and a corrected one (another new team while the first join
 * waits) each let go every team they superseded once the last new team's catalog has come, and the desk shows the team it showed
 * before. (mr3) A join not yet done elsewhere does not hold a move: the move is taken and the join's team goes with the team left;
 * the move's own join turned away by the new team's door is said to the page (moveHeld "turned"). (mr4) A working copy the settle
 * owes the new team and cannot write yet is still owed after a restart: the owing in the envelope, the text in the history; a write
 * the folder holds back stays owed, and one that lands is owed no more. (mr5)
 * An answer the desk sealed to the old lead's box keeps its text apart from the history while its team stands, the settle owes it
 * to the new team as it is, and the text goes once the team is left and once the owed answer is written.
 * (mr6) The team ended on its relay renews the sign-in once, at an instant drawn inside the minute, at most hourly; a renewal that
 * fails leaves the daily path's state as it was, shows the member nothing new, and the next renewal still takes the move door.
 * (mr8) A real admission into the new team, as its lead's Studio writes it (the team file naming this desk with its key wrapped, the
 * lead's catalog sealed), delivered through the onTeam and onHere the shell's own relayRun gives the channel, finishes the join by the
 * desk's own code, keeps the key, opens the catalog and settles. The legs before it cleared the join by hand and wrote the catalog
 * unsealed, so they could not see a team file heeded in the wrong mirror.
 * (mr9) A desk the new team already admitted takes a move into it with no join left waiting: the channel follows the new team as a
 * member's, the settle completes, and the copy it owes is written.
 * An administrator's orders: (mr10) the catalog of a team a move leaves is on the desk's own kept list before its keys go, and a desk
 * that cannot keep it does not leave, and one taken off a team and added to another with no move door goes the same way; (mr11) the desk joins the team an order names and no other; (mr12) the order gone, it stops asking,
 * and a move ends on the team it was leaving; (mr13) the catalog of the team it was let into is handed to the page once to take at a gap,
 * across a restart; (mr14) what the service says is read field by field and kept with the seat; (mr15) taken off, nothing the person
 * works with goes; (mr16) a team left at another's door is kept first; (mr17) a desk of someone who leads a team joins that team by their
 * press, at its door where it is on none and as a move where it is on another.
 * (mr7) Orders chained past the bound before any settles keep the newest sixteen teams to let go, and a restart still reads the move.
 * (mr18) Leave this team, pressed, keeps the catalog on the same list before the keys go, and leaves nothing it cannot keep.
 *
 * WHAT IS STOOD IN. Electron, the registry (tests/reg-stand.cjs, machine policy as a .reg export), and shell functions put in
 * another form inside the loaded shell: signinState (the held seat, so the certificate and move door are this run's), relayRun and
 * relaySoon (no relay is reached), and, in mr1's first case alone, policyHoldsTeam, standing for a policy read that changes between
 * the settle's look and its leave; in mr4 after the restart, relayHere, catalogFolder, folderAnswers and writeBranch (the new team's folder
 * answering, the write held back, then taken); in mr6, signinRenewNow (no provider is asked), sendJoin (counted) and the global setTimeout (the
 * timer's delay read, its call made by the leg); in mr8, the relay channel layer (relayLayer), whose createChannel keeps the options the
 * shell's real relayRun builds and answers a channel that does nothing, so the leg calls onTeam and onHere as the channel would. The certificate root is this run's own (relay/test/grant-kit.cjs) in NOTE_ROOT's place.
 *
 * EVERY GUARD IS SHOWN RED (mr-plants): the line carrying its plant tag is put in another form in the loaded text and the same case
 * is run again; nothing on disk is touched. Skipped under ETIUDA_PLANTS=off.
 */
process.removeAllListeners("warning");
process.on("warning", () => {});

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { shellText, shellMain, shellRequire } from "./shell-code.cjs";

const nodeRequire = createRequire(import.meta.url);
const REG = { policy: null };
const regStand = nodeRequire("./reg-stand.cjs").regStand(nodeRequire("node:child_process"), REG);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const C = nodeRequire(path.join(ROOT, "relay", "core.cjs"));
const K = nodeRequire(path.join(ROOT, "relay", "test", "grant-kit.cjs"));
const PLANTS_OFF = process.env.ETIUDA_PLANTS === "off";
const LEGS = 22, PLANTS = 31;
const EXPECTED = LEGS + (PLANTS_OFF ? 0 : PLANTS);

const SHIPPED = shellText(ROOT);
const ROOT_LINE = /const NOTE_ROOT = "[0-9a-f]{64}";/;
if (!ROOT_LINE.test(SHIPPED)) throw new Error("NOTE_ROOT is not in shell/main.js as one line");
const SRC = SHIPPED.replace(ROOT_LINE, () => "const NOTE_ROOT = \"" + K.ROOT.pub + "\";");

let asserted = 0, failed = 0;
function check(ok, line) {
  asserted++;
  if (ok) console.log("  ok   " + line);
  else { failed++; console.log("  FAIL " + line); }
}
const brief = o => JSON.stringify(o);
const noop = () => {};
const inert = new Proxy(function () {}, { get: () => inert, set: () => true, apply: () => undefined });
const hex = n => crypto.randomBytes(n).toString("hex");
const sha = b => crypto.createHash("sha256").update(b).digest("hex");
const SPKI = Buffer.from("302a300506032b6570032100", "hex");
function keyPair() {
  const p = crypto.generateKeyPairSync("ed25519");
  return { pub: p.publicKey.export({ type: "spki", format: "der" }).subarray(SPKI.length).toString("hex"), privateKey: p.privateKey };
}
function asWindows(fn) {
  const was = Object.getOwnPropertyDescriptor(process, "platform");
  Object.defineProperty(process, "platform", { value: "win32" });
  try { return fn(); } finally { Object.defineProperty(process, "platform", was); }
}
const regText = rows => "Windows Registry Editor Version 5.00\n\n[HKEY_LOCAL_MACHINE\\SOFTWARE\\Policies\\Etiuda]\n"
  + rows.map(([k, v]) => '"' + k + '"="' + v + '"\n').join("") + "\n";

const LAB = fs.mkdtempSync(path.join(os.tmpdir(), "desk-move-real-"));
const NOW = Date.now(), DAY = 86400000, URL_RELAY = "https://etiuda.dev/relay/v1";

/* One desk: the real shell over its own user-data folder, every call made as Windows so machine policy is read. */
function loadDesk(name, src, again) {
  const ud = path.join(LAB, name);
  fs.mkdirSync(ud, { recursive: true });
  if (!again) fs.writeFileSync(path.join(ud, "desk.json"), JSON.stringify({ kind: "etiuda-desk", schema: 1, keys: { eUiLang: "en" } }), "utf8");
  const said = [], heard = {}, handled = {};
  const quiet = { log: s => said.push(String(s)), error: s => said.push("ERR " + String(s)), warn: noop, info: noop, debug: noop };
  const safeStorage = {
    isEncryptionAvailable: () => true,
    encryptString: s => Buffer.from(Buffer.from(String(s), "utf8").map(b => b ^ 0x5a)),
    decryptString: b => Buffer.from(Buffer.from(b).map(x => x ^ 0x5a)).toString("utf8"),
  };
  const electron = {
    app: { getPath: () => ud, setPath: noop, requestSingleInstanceLock: () => false, quit: noop, on: noop, getVersion: () => "0.0.0",
      whenReady: () => new Promise(noop), commandLine: { appendSwitch: noop, hasSwitch: () => false }, getLocale: () => "en-US",
      getPreferredSystemLanguages: () => ["en-US"] },
    ipcMain: { on: (ch, fn) => { heard[ch] = fn; }, handle: (ch, fn) => { handled[ch] = fn; } },
    BrowserWindow: inert, Menu: inert, dialog: inert, net: inert, protocol: inert, session: inert, shell: inert,
    screen: inert, systemPreferences: inert, nativeTheme: { themeSource: "system" }, safeStorage,
  };
  process.env.XDG_CURRENT_DESKTOP = "GNOME";
  const text = src || SRC;
  const api = asWindows(() => new Function("require", "__dirname", "__filename", "module", "exports", "console",
    shellMain(text + "\nreturn { peek: function (expr) { return eval(expr); } };"))(
    shellRequire(n => (n === "electron" ? electron : nodeRequire(n)), path.join(ROOT, "shell"), text, { console: quiet }),
    path.join(ROOT, "shell"), path.join(ROOT, "shell", "main.js"), { exports: {} }, {}, quiet));
  const peek = expr => asWindows(() => api.peek(expr));
  peek("const realRelayRun = relayRun; relayRun = () => {}; relayRun.real = realRelayRun; relaySoon = () => {}; signinState = () => ({ held: globalThis.__held || null }); 0");
  const me = peek("branchIdentity(true)");
  /* A call as the engine's own page makes one. */
  const page = { senderFrame: { parent: null, url: "file:///lab/engine/etiuda.html" } };
  const ask = (ch, ...a) => asWindows(() => handled[ch](page, ...a));
  return { peek, me, ud, said, heard, ask, mirror: rt => path.join(ud, "relay", rt) };
}
/* A team: its id, relay id and lead, pinned on desk D as a team it was let into. */
function teamOn(D, lead) {
  const t = { id: "t-" + hex(8), rt: hex(16), lead: lead || keyPair() };
  t.keyId = "studio-" + sha(Buffer.from(t.lead.pub, "hex")).slice(0, 16);
  D.peek("teamPins[" + JSON.stringify(t.id) + "] = { keyId: " + JSON.stringify(t.keyId) + ", public: " + JSON.stringify(t.lead.pub) + " };"
    + " teamChannel[" + JSON.stringify(t.id) + "] = { kind: 'relay', rt: " + JSON.stringify(t.rt) + ", url: " + JSON.stringify(URL_RELAY) + " };"
    + " teamPinFrom[" + JSON.stringify(t.id) + "] = 'invite'; teamShown[" + JSON.stringify(t.id) + "] = { folder: relayMirrorOf(" + JSON.stringify(t.rt) + ") }; 0");
  fs.mkdirSync(D.mirror(t.rt), { recursive: true });
  return t;
}
/* A team not yet pinned, as a move door names it. */
function teamAhead() {
  const t = { id: "t-" + hex(8), rt: hex(16), lead: keyPair() };
  t.keyId = "studio-" + sha(Buffer.from(t.lead.pub, "hex")).slice(0, 16);
  return t;
}
/* A catalog team `t`'s lead signed, written into its mirror on desk D, as the shell's own signedBytesOf reads it. */
function leadCatalog(D, t) {
  const doc = { kind: "etiuda-catalog", format: 2, id: "cat-" + hex(4), rev: 1, cards: [], sig: { alg: "Ed25519", keyId: t.keyId } };
  const bytes = Buffer.from(D.peek("signedBytesOf(" + JSON.stringify(doc) + ").toString('base64')"), "base64");
  doc.sig.value = crypto.sign(null, bytes, t.lead.privateKey).toString("hex");
  fs.mkdirSync(D.mirror(t.rt), { recursive: true });
  fs.writeFileSync(path.join(D.mirror(t.rt), doc.id + ".ec"), JSON.stringify(doc));
  return doc;
}
/* The held seat: a certificate for this desk under this run's root, and a move door from relay `fromRt` to team `to`. */
function seatWith(D, fromRt, to, cert, box) {
  const c = cert || K.certFor(D.me.key, hex(16), NOW - 60000, DAY);
  const m = { kind: "etiuda-move-door", format: 1, move: hex(16), cert: c.sig.value, from: fromRt, team: to.id, rt: to.rt, url: URL_RELAY,
    keyId: to.keyId, lead: to.lead.pub, box: box || hex(32), handUp: false, issued: c.issued };
  m.sig = { alg: "ed25519", keyId: K.DELEGATE.id, value: "" };
  m.sig.value = crypto.sign(null, C.moveBytes(m), K.DELEGATE.privateKey).toString("hex");
  D.peek("globalThis.__held = " + JSON.stringify({ cert: c, move: m }) + "; 0");
  return { cert: c, move: m };
}
const pinned = (D, t) => !!D.peek("teamPins[" + JSON.stringify(t.id) + "]");
const moveNow = D => D.peek("teamMove ? JSON.parse(JSON.stringify(teamMove)) : null");
/* The team's row as the shell hands it to the page. */
const rowOn = (D, t) => JSON.parse(D.peek("JSON.stringify(leadsView().filter(r => r.team === " + JSON.stringify(t.id) + ")[0] || null)"));

/* ---- the legs ---------------------------------------------------------------------------------------------------------------- */
/* mr1: a settle lets go only teams really gone; policy after the take holds the move; policy unread waits. */
function leaveRun(src) {
  const rows = {};
  /* forgetLead keeps the team left at the settle's leave (policy read anew between the look and the leave). */
  {
    REG.policy = null;
    const D = loadDesk("mr1a-" + hex(3), src), T = teamOn(D), B = teamAhead();
    seatWith(D, T.rt, B);
    const took = D.peek("signinMoveNow()");
    D.peek("teamJoin = null; 0");
    leadCatalog(D, B);
    D.peek("policyHoldsTeam = t => t === " + JSON.stringify(T.id) + "; 0");
    const settled = D.peek("moveSettle(" + JSON.stringify(B.id) + ")"), mv = moveNow(D);
    rows.kept = { took, settled, tPinned: pinned(D, T), moveKept: !!mv };
    rows.kept.ok = took === true && settled === false && rows.kept.tPinned && rows.kept.moveKept;
  }
  /* Machine policy comes to name the old lead after the take: the move is held and the new team let go. */
  {
    REG.policy = null;
    const D = loadDesk("mr1b-" + hex(3), src), T = teamOn(D), B = teamAhead();
    seatWith(D, T.rt, B);
    const took = D.peek("signinMoveNow()");
    D.peek("teamJoin = null; 0");
    leadCatalog(D, B);
    D.peek("joinPolicyRead = null; joinPolicyGood = null; 0");
    REG.policy = regText([["LeadKey", T.lead.pub]]);
    const settled = D.peek("moveSettle(" + JSON.stringify(B.id) + ")"), mv = moveNow(D);
    REG.policy = null;
    const tRow = rowOn(D, T);
    rows.policy = { took, settled, tPinned: pinned(D, T), bPinned: pinned(D, B), held: mv && mv.held, rowSays: tRow && tRow.moveHeld };
    rows.policy.ok = took === true && settled === false && rows.policy.tPinned && !rows.policy.bPinned && rows.policy.held === "policy" && rows.policy.rowSays === "policy";
  }
  /* Policy unread: the settle waits, both teams kept and the move standing. */
  {
    REG.policy = null;
    const D = loadDesk("mr1c-" + hex(3), src), T = teamOn(D), B = teamAhead();
    seatWith(D, T.rt, B);
    const took = D.peek("signinMoveNow()");
    D.peek("teamJoin = null; 0");
    leadCatalog(D, B);
    D.peek("joinPolicyRead = null; joinPolicyGood = null; policyTake({ how: 'late' }); 0");
    const settled = D.peek("moveSettle(" + JSON.stringify(B.id) + ")"), mv = moveNow(D);
    rows.unread = { took, settled, tPinned: pinned(D, T), bPinned: pinned(D, B), standing: !!mv && !mv.held };
    rows.unread.ok = took === true && settled === false && rows.unread.tPinned && rows.unread.bPinned && rows.unread.standing;
  }
  /* Machine policy comes to name the new lead after the take, while a join superseded by the move pinned a team of that same lead:
     the policy keeps that team, and the settle still completes. */
  {
    REG.policy = null;
    const D = loadDesk("mr1d-" + hex(3), src), T = teamOn(D), B = teamAhead(), X = teamOn(D, B.lead);
    D.peek("teamJoin = { team: " + JSON.stringify(X.id) + ", file: '', nonce: '" + hex(32) + "', asked: Date.now(), held: 0, name: '',"
      + " invite: { lead: { keyId: " + JSON.stringify(X.keyId) + ", public: " + JSON.stringify(X.lead.pub) + ", name: '' }, pinned: true,"
      + " relay: { rt: " + JSON.stringify(X.rt) + ", url: " + JSON.stringify(URL_RELAY) + " } } }; 0");
    seatWith(D, T.rt, B);
    const took = D.peek("signinMoveNow()"), also = (moveNow(D) || {}).also || [];
    D.peek("teamJoin = null; 0");
    leadCatalog(D, B);
    D.peek("joinPolicyRead = null; joinPolicyGood = null; 0");
    REG.policy = regText([["LeadKey", B.lead.pub]]);
    const settled = D.peek("moveSettle(" + JSON.stringify(B.id) + ")"), mv = moveNow(D);
    REG.policy = null;
    rows.policyNew = { took, xAlso: also.indexOf(X.id) >= 0, settled, move: !!mv, tPinned: pinned(D, T), xPinned: pinned(D, X), bPinned: pinned(D, B) };
    rows.policyNew.ok = took === true && rows.policyNew.xAlso && settled === true && !mv && !rows.policyNew.tPinned && rows.policyNew.xPinned && rows.policyNew.bPinned;
  }
  return { ok: Object.values(rows).every(r => r.ok), detail: brief(rows) };
}
/* mr2: a second order before the first settles keeps every team not yet let go. */
function secondRun(src) {
  const rows = {};
  for (const kind of ["chained", "corrected"]) {
    REG.policy = null;
    const D = loadDesk("mr2-" + kind + "-" + hex(3), src), T = teamOn(D), B = teamAhead(), Cn = teamAhead();
    seatWith(D, T.rt, B);
    const took1 = D.peek("signinMoveNow()");
    /* Chained: let into B, whose lead has signed nothing yet, then B's members are moved on. Corrected: the join to B still waits. */
    if (kind === "chained") D.peek("teamJoin = null; teamChannel[" + JSON.stringify(B.id) + "] = { kind: 'relay', rt: " + JSON.stringify(B.rt) + ", url: " + JSON.stringify(URL_RELAY) + " }; 0");
    seatWith(D, kind === "chained" ? B.rt : T.rt, Cn);
    const took2 = D.peek("signinMoveNow()");
    const shownMoving = D.peek("catalogFolder()");
    D.peek("teamJoin = null; 0");
    leadCatalog(D, Cn);
    const settled = D.peek("moveSettle(" + JSON.stringify(Cn.id) + ")");
    const row = { took1, took2, shownT: shownMoving === D.mirror(T.rt), settled, tPinned: pinned(D, T), bPinned: pinned(D, B), cPinned: pinned(D, Cn), move: !!moveNow(D) };
    row.ok = took1 === true && took2 === true && row.shownT && settled === true && !row.tPinned && !row.bPinned && row.cPinned && !row.move;
    rows[kind] = row;
  }
  return { ok: Object.values(rows).every(r => r.ok), detail: brief(rows) };
}
/* mr3: a join not yet done does not hold a move; its team goes with the team left. */
function staleRun(src) {
  REG.policy = null;
  const D = loadDesk("mr3-" + hex(3), src), T = teamOn(D), X = teamOn(D), B = teamAhead();
  /* A join to X asked and never answered: X pinned from its invitation, the request waiting. */
  D.peek("teamJoin = { team: " + JSON.stringify(X.id) + ", file: '', nonce: '" + hex(32) + "', asked: Date.now(), held: 0, name: '',"
    + " invite: { lead: { keyId: " + JSON.stringify(X.keyId) + ", public: " + JSON.stringify(X.lead.pub) + ", name: '' }, pinned: true,"
    + " relay: { rt: " + JSON.stringify(X.rt) + ", url: " + JSON.stringify(URL_RELAY) + " } } }; 0");
  seatWith(D, T.rt, B);
  const due = D.peek("signinMoveDue(globalThis.__held, Date.now())"), took = D.peek("signinMoveNow()");
  const joinB = D.peek("teamJoin ? teamJoin.team : ''") === B.id;
  D.peek("teamJoin = null; 0");
  leadCatalog(D, B);
  const settled = D.peek("moveSettle(" + JSON.stringify(B.id) + ")");
  const row = { due, took, joinB, settled, tPinned: pinned(D, T), xPinned: pinned(D, X), bPinned: pinned(D, B) };
  row.ok = due === "take" && took === true && joinB && settled === true && !row.tPinned && !row.xPinned && row.bPinned;
  /* The move's own join turned away at the new team's door: said to the page, the team left still shown. */
  const E = loadDesk("mr3t-" + hex(3), src), T2 = teamOn(E), B2 = teamAhead();
  seatWith(E, T2.rt, B2);
  const took2 = E.peek("signinMoveNow()");
  const before = E.peek("signinView().moveHeld || ''");
  E.peek("teamJoin.invite.relay.end = 'turned'; 0");
  const tRow = rowOn(E, T2);
  const turned = { took: took2, before, after: E.peek("signinView().moveHeld || ''"), shownT: E.peek("catalogFolder()") === E.mirror(T2.rt), rowSays: tRow && tRow.moveHeld };
  turned.ok = took2 === true && before === "" && turned.after === "turned" && turned.shownT && turned.rowSays === "turned";
  return { ok: row.ok && turned.ok, detail: brief({ stale: row, turned }) };
}
/* mr4: a copy owed to the new team and not yet written survives a restart. */
function restartRun(src) {
  REG.policy = null;
  const name = "mr4-" + hex(3), D = loadDesk(name, src), T = teamOn(D), B = teamAhead();
  seatWith(D, T.rt, B);
  const took = D.peek("signinMoveNow()");
  const text = JSON.stringify({ kind: "etiuda-catalog", format: 2, id: D.me.id + "-0000000a", rev: 2, desk: { id: D.me.id, key: D.me.key, box: D.me.box } });
  const dir = path.join(D.mirror(T.rt), "desks", D.me.id);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "notes-0000000a.ec"), text);
  D.peek("teamJoin = null; 0");
  leadCatalog(D, B);
  const settled = D.peek("moveSettle(" + JSON.stringify(B.id) + ")");
  const kept = (JSON.parse(fs.readFileSync(path.join(D.ud, "desk.json"), "utf8")).moveOwed || []).length;
  /* The restart: the same profile, the shell loaded afresh. */
  const E = loadDesk(name, src, true);
  const owed = E.peek("JSON.parse(JSON.stringify(moveOwed))");
  const back = owed.length === 1 ? E.peek("historyText(" + JSON.stringify(owed[0].sha) + ")") : "";
  /* On the new team, a write the folder holds back stays owed; the next that lands is no longer owed, on disk too. */
  E.peek("relayHere = () => ({ team: " + JSON.stringify(B.id) + " }); catalogFolder = () => " + JSON.stringify(E.mirror(B.rt)) + "; folderAnswers = () => true; writeBranch = () => ({ held: true }); tryMoveOwed(); 0");
  const heldStays = E.peek("moveOwed.length");
  E.peek("globalThis.__wrote = null; writeBranch = (stem, t) => { globalThis.__wrote = [stem, t]; return { ok: true }; }; tryMoveOwed(); 0");
  const wrote = E.peek("globalThis.__wrote"), after = (JSON.parse(fs.readFileSync(path.join(E.ud, "desk.json"), "utf8")).moveOwed || []).length;
  const row = { took, settled, kept, owed: owed.length, stem: owed[0] && owed[0].stem, textBack: back === text, sameDesk: E.me.id === D.me.id,
    heldStays, written: !!wrote && wrote[0] === "notes-0000000a" && wrote[1] === text, owedAfter: E.peek("moveOwed.length"), keptAfter: after };
  row.ok = took === true && settled === true && kept === 1 && owed.length === 1 && row.stem === "notes-0000000a" && row.textBack && row.sameDesk
    && heldStays === 1 && row.written && row.owedAfter === 0 && after === 0;
  return { ok: row.ok, detail: brief(row) };
}
/* mr5: an answer sealed to the old lead's box, written by the shell's own writeAnswer, is owed to the new team as it is. */
function answerRun(src) {
  REG.policy = null;
  const D = loadDesk("mr5-" + hex(3), src), T = teamOn(D), B = teamAhead(), ask = "ask-" + hex(6);
  const box = crypto.generateKeyPairSync("x25519").publicKey.export({ type: "spki", format: "der" }).subarray(-32).toString("hex");
  const doc = { kind: "etiuda-catalog", format: 2, id: D.me.id + "-0000000b", rev: 1, cards: [] };
  D.peek("globalThis.__use = { member: true, catalogs: [], seal: { team: " + JSON.stringify(T.id) + ", epoch: 1, key: Buffer.alloc(32, 7),"
    + " lead: teamPins[" + JSON.stringify(T.id) + "], box: " + JSON.stringify(box) + ", stats: '' } }; 0");
  const wrote = D.peek("writeAnswer(globalThis.__use, " + JSON.stringify(hex(32)) + ", " + JSON.stringify(doc) + ", true, " + JSON.stringify(ask) + ")");
  seatWith(D, T.rt, B);
  const took = D.peek("signinMoveNow()");
  D.peek("teamJoin = null; 0");
  leadCatalog(D, B);
  const settled = D.peek("moveSettle(" + JSON.stringify(B.id) + ")");
  const owed = D.peek("JSON.parse(JSON.stringify(moveOwed))").filter(o => o.kind === "answer");
  const kept = name => { try { return fs.readFileSync(path.join(D.ud, "answers-kept", name + ".json"), "utf8"); } catch { return ""; } };
  let inner = null;
  try { inner = owed.length === 1 ? JSON.parse(kept("owed-" + owed[0].sha)) : null; } catch { inner = null; }
  /* The answer's text is in no history, and the team left keeps none of it. */
  const inHistory = D.peek("historyRead().versions.filter(v => /catalog-answer\\.ec$/.test(v.path)).length");
  const row = { wrote, took, settled, owed: owed.length, ask: !!inner && inner.ask === ask, team: inner && inner.team === T.id, desk: !!inner && inner.sig.keyId === D.me.id,
    inHistory, teamLeftKeeps: !!kept("team-" + T.id) };
  /* Once resent, the owed text goes. */
  D.peek("relayHere = () => ({ team: " + JSON.stringify(B.id) + " }); catalogFolder = () => " + JSON.stringify(D.mirror(B.rt)) + "; folderAnswers = () => true;"
    + " moveAnswerOwed = () => ({ ok: true }); tryMoveOwed(); 0");
  row.owedAfter = D.peek("moveOwed.length");
  row.resentKeeps = owed.length === 1 && !!kept("owed-" + owed[0].sha);
  row.ok = wrote === true && took === true && settled === true && owed.length === 1 && row.ask && row.team && row.desk && inHistory === 0 && !row.teamLeftKeeps
    && row.owedAfter === 0 && !row.resentKeeps;
  return { ok: row.ok, detail: brief(row) };
}
/* mr6: the team ended on its relay renews the sign-in once, at an instant spread inside the minute and at most hourly; a renewal that
   fails leaves the daily path as it was, shows the member nothing new, and the next renewal still takes the move. */
async function endedRun(src) {
  REG.policy = null;
  const D = loadDesk("mr6-" + hex(3), src), T = teamOn(D), B = teamAhead();
  D.peek("globalThis.__renews = 0; globalThis.__joins = 0; sendJoin = () => { globalThis.__joins++; };"
    + " signinRenewNow = () => { globalThis.__renews++; return Promise.reject(new Error('unreached')); }; 0");
  const ended = "relayLapseTold({ step: 'ended', until: 1, readOnly: null, swept: null })";
  const daily = () => D.peek("JSON.stringify([signinTimer, signinResumeAt, signinSeatRenewAt, signinEndAsked, signinPressAt, signinSaid])");
  const viewBefore = D.peek("JSON.stringify(signinView())"), dailyBefore = daily();
  const timers = [], realSet = globalThis.setTimeout;
  globalThis.setTimeout = (fn, ms) => { timers.push({ fn, ms }); return { unref() {} }; };
  const row = {};
  try {
    D.peek("relayLapseTold({ step: 'lapsed', until: 1, readOnly: null, swept: null }); 0");
    row.lapsedArms = timers.length;
    D.peek(ended);
    const first = timers.slice(row.lapsedArms);
    row.endedArms = first.length;
    row.inMinute = first.every(t => Number.isFinite(t.ms) && t.ms >= 0 && t.ms < 60000);
    D.peek(ended);
    row.whileArmed = timers.length - row.lapsedArms - first.length;
    first.forEach(t => t.fn());
    await new Promise(r => realSet(r, 20));
    row.renews = D.peek("globalThis.__renews");
    let n = timers.length;
    D.peek(ended);
    row.insideHour = timers.length - n;
    n = timers.length;
    D.peek("signinEndedAt -= 60 * 60 * 1000 + 1; " + ended);
    row.afterHour = timers.length - n;
    /* Each desk of a team draws its own instant: sixty draws, every one inside the minute, spread over it. */
    const delays = [];
    for (let i = 0; i < 60; i++) { n = timers.length; D.peek("signinEndedAt = 0; signinEndedTimer = null; " + ended); if (timers.length > n) delays.push(timers[timers.length - 1].ms); }
    row.spread = delays.length === 60 && delays.every(ms => ms >= 0 && ms < 60000) && Math.min(...delays) < 15000 && Math.max(...delays) >= 45000;
    row.joins = D.peek("globalThis.__joins");
  } finally {
    globalThis.setTimeout = realSet;
  }
  D.peek("signinEndedTimer = null; 0");
  row.daily = daily() === dailyBefore;
  row.shown = D.peek("JSON.stringify(signinView())") === viewBefore;
  /* The daily renewal that reaches the service runs signinMoveNow (plant:move-renew): the door it brings is still taken. */
  seatWith(D, T.rt, B);
  row.takenLater = D.peek("signinMoveNow()");
  row.ok = row.lapsedArms === 0 && row.endedArms === 1 && row.inMinute && row.whileArmed === 0 && row.renews === 1 && row.insideHour === 0
    && row.afterHour === 1 && row.spread && row.joins === 65 && row.daily && row.shown && row.takenLater === true;
  return { ok: row.ok, detail: brief(row) };
}
/* mr7: orders chained past the bound before any settles: the move keeps the newest teams to let go, and a restart still holds it. */
function capRun(src) {
  REG.policy = null;
  const name = "mr7-" + hex(3), D = loadDesk(name, src), teams = [teamOn(D)];
  let took = 0;
  for (let i = 0; i < 18; i++) {
    const cur = teams[teams.length - 1], next = teamAhead();
    seatWith(D, cur.rt, next);
    if (D.peek("signinMoveNow()") === true) took++;
    D.peek("teamJoin = null; teamChannel[" + JSON.stringify(next.id) + "] = { kind: 'relay', rt: " + JSON.stringify(next.rt) + ", url: " + JSON.stringify(URL_RELAY) + " }; 0");
    teams.push(next);
  }
  const mv = moveNow(D), also = (mv && mv.also) || [];
  const E = loadDesk(name, src, true), back = moveNow(E);
  const row = { took, also: also.length, newest: also.indexOf(teams[16].id) >= 0, oldestDropped: also.indexOf(teams[0].id) < 0,
    kept: !!back && back.move.team === teams[18].id && JSON.stringify(back.also) === JSON.stringify(also) };
  row.ok = took === 18 && row.also === 16 && row.newest && row.oldestDropped && row.kept;
  return { ok: row.ok, detail: brief(row) };
}
/* The new team as its lead's Studio writes it once this desk is admitted: team.ec naming this desk on its roster with its key wrapped
   by the shell's own wrapTeamKey, signed by the new lead, as etiuda-team.json, and the lead's catalog sealed under that key, both in the new team's mirror. */
function admitInto(D, t, box, deskKey) {
  const key = crypto.randomBytes(32);
  const wrap = D.peek("wrapTeamKey(Buffer.from(" + JSON.stringify(key.toString("hex")) + ", 'hex'), " + JSON.stringify(D.me.box) + ", "
    + JSON.stringify(t.id) + ", 1, " + JSON.stringify(D.me.id) + ")");
  const cat = { kind: "etiuda-catalog", format: 2, id: "cat-" + hex(4), rev: 1, cards: [], sig: { alg: "Ed25519", keyId: t.keyId } };
  cat.sig.value = crypto.sign(null, Buffer.from(D.peek("signedBytesOf(" + JSON.stringify(cat) + ").toString('base64')"), "base64"), t.lead.privateKey).toString("hex");
  const team = { format: 1, kind: "etiuda-team", id: t.id, catalogs: [cat.id], lead: { keyId: t.keyId, public: t.lead.pub, box }, sealed: true,
    exportsSealed: false, epoch: 1, rev: 1, channel: { kind: "relay", rt: t.rt, url: URL_RELAY },
    roster: [{ desk: { id: D.me.id, key: deskKey || D.me.key, box: D.me.box }, wrap }], sig: { alg: "Ed25519", keyId: t.keyId } };
  team.sig.value = crypto.sign(null, Buffer.from(D.peek("signedBytesOf(" + JSON.stringify(team) + ").toString('base64')"), "base64"), t.lead.privateKey).toString("hex");
  const sealed = D.peek("sealCatalog(Buffer.from(" + JSON.stringify(key.toString("hex")) + ", 'hex'), " + JSON.stringify(t.id) + ", 1, " + JSON.stringify(JSON.stringify(cat)) + ")");
  fs.mkdirSync(D.mirror(t.rt), { recursive: true });
  fs.writeFileSync(path.join(D.mirror(t.rt), "etiuda-team.json"), JSON.stringify(team, null, 1) + "\n");
  fs.writeFileSync(path.join(D.mirror(t.rt), cat.id + ".ec"), JSON.stringify(sealed));
  return { key, cat };
}
/* The relay channel layer, stood in where the shell asks it for a channel (relayLayer): the shell's own relayRun builds the options,
   onTeam and onHere among them, and the leg calls them as the channel calls them when a team file lands and a hello is answered. */
const channelStand = new Proxy({}, { get: (o, k) => (k === "program" ? { pinned: () => null } : k === "stop" ? () => Promise.resolve() : k === "then" ? undefined : () => undefined) });
function channelOn(D) {
  globalThis.__channelStand = channelStand;
  D.peek("globalThis.__chOpts = null; relayLayer = { createChannel: o => { globalThis.__chOpts = o; return globalThis.__channelStand; } };"
    + " relayRun = relayRun.real || relayRun; 0");
  return () => globalThis.__chOpts;
}
/* mr8: a real admission into the new team, its team file and catalog sealed, and nothing of the join cleared by hand: the team file
   landing in the new team's mirror is heeded, the join finishes, the key is kept, and the settle completes. */
function sealedRun(src) {
  REG.policy = null;
  const D = loadDesk("mr8-" + hex(3), src), T = teamOn(D), B = teamAhead();
  const { move } = seatWith(D, T.rt, B);
  const opts = channelOn(D);
  const took = D.peek("signinMoveNow()");
  const o = opts(), forB = !!o && o.mirror === D.mirror(B.rt);
  admitInto(D, B, move.box);
  if (o) o.onTeam();
  const row = { took, forB, keyB: D.peek("newestEpoch(" + JSON.stringify(B.id) + ")"), joinDone: D.peek("teamJoin === null"),
    arrived: D.peek("teamMove ? moveArrived(teamMove) : null") };
  if (o) o.onHere();
  row.moveDone = D.peek("teamMove === null");
  row.tPinned = pinned(D, T);
  row.shownB = D.peek("catalogFolder()") === D.mirror(B.rt);
  row.ok = took === true && forB && row.keyB === 1 && row.joinDone && row.arrived === true && row.moveDone && !row.tPinned && row.shownB;
  return { ok: row.ok, detail: brief(row) };
}
/* mr9: a desk already admitted to the new team takes a move into it: no join is left waiting, the channel follows the new team as a
   member's, and a copy the settle owes is written. */
function memberRun(src) {
  REG.policy = null;
  const D = loadDesk("mr9-" + hex(3), src), B = teamOn(D), box = hex(32);
  const opts = channelOn(D);
  admitInto(D, B, box);
  D.peek("teamStamp = ''; heedTeam(); 0");
  const keyBefore = D.peek("newestEpoch(" + JSON.stringify(B.id) + ")");
  const T = teamOn(D);
  const { move } = seatWith(D, T.rt, B, null, box);
  const dir = path.join(D.mirror(T.rt), "desks", D.me.id), text = JSON.stringify({ kind: "etiuda-catalog", format: 2, id: D.me.id + "-0000000c", rev: 1,
    desk: { id: D.me.id, key: D.me.key, box: D.me.box } });
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "notes-0000000c.ec"), text);
  const took = D.peek("signinMoveNow()");
  const o = opts();
  if (o) { o.onTeam(); o.onHere(); }
  const here = D.peek("JSON.stringify(relayHere())");
  D.peek("tryMoveOwed(); 0");
  const inB = path.join(D.mirror(B.rt), "desks", D.me.id);
  const row = { keyBefore, took, moved: move.team === B.id, joinLeft: D.peek("teamJoin ? teamJoin.team : ''"), here: JSON.parse(here),
    moveDone: D.peek("teamMove === null"), tPinned: pinned(D, T), wrote: fs.existsSync(inB) ? fs.readdirSync(inB).filter(n => /^notes-/.test(n)).join() : "", owed: D.peek("moveOwed.length") };
  row.ok = keyBefore === 1 && took === true && row.moved && row.joinLeft === "" && !!row.here && row.here.team === B.id && row.here.joining === false
    && row.moveDone && !row.tPinned && row.wrote === "notes-0000000c.ec" && row.owed === 0;
  if (row.here) row.here = row.here.team === B.id ? "B" + (row.here.joining ? " joining" : "") : "other";
  return { ok: row.ok, detail: brief(row) };
}

/* ---- an administrator's orders ------------------------------------------------------------------------------------------------ */
/* The held seat an answer with `orders` leaves: a certificate, the doors signed beside it and, for a move, its door. */
function orderedSeat(D, o) {
  const cert = K.certFor(D.me.key, hex(16), o.issued || NOW - 60000, DAY);
  const doors = (o.doors || []).map(t => ({ team: t.id, rt: t.rt, url: URL_RELAY, keyId: t.keyId, lead: t.lead.pub, box: t.box || (t.box = hex(32)) }));
  const lines = ["etiuda-seat-doors", cert.sig.value, doors.length].concat(...doors.map(d => [d.team, d.rt, d.url, d.keyId, d.lead, d.box]));
  const doorsSig = doors.length ? crypto.sign(null, Buffer.from(lines.join("\n"), "utf8"), K.DELEGATE.privateKey).toString("hex") : "";
  const move = o.move ? seatWith(D, o.move[0].rt, o.move[1], cert, o.move[1].box).move : null;
  D.peek("globalThis.__held = " + JSON.stringify(Object.assign({ cert, doors, doorsSig, at: Date.now() }, move ? { move } : {}, o.orders ? { orders: o.orders } : {})) + "; 0");
}
const joining = (t, at, from) => ({ joining: Object.assign({ team: t.id, name: t.name || "Claims Porto", leader: "Marta Lis", at: at || NOW - 5000 },
  from ? { from: { team: from.id, name: "Claims Lodz" } } : {}), off: [] });
const deskFile = D => JSON.parse(fs.readFileSync(path.join(D.ud, "desk.json"), "utf8"));
const keptOn = D => { try { return JSON.parse(deskFile(D).keys.eKeptCatalogs || "{}"); } catch { return null; } };
const joinNow = D => D.peek("teamJoin ? teamJoin.team : ''");
/* Desk D let into team `t` as its Studio lets one in, its catalog sealed: `t.cat`. */
function memberOf(D, t) { t.box = t.box || hex(32); t.cat = admitInto(D, t, t.box).cat; D.peek("teamStamp = ''; heedTeam(); 0"); return t; }

/* mr10: the catalog of a team a move leaves is on the desk's kept list before its keys go, and stays readable after a restart. */
function keptRun(src) {
  REG.policy = null;
  const name = "mr10-" + hex(3), D = loadDesk(name, src), T = memberOf(D, teamOn(D)), B = teamAhead();
  orderedSeat(D, { move: [T, B], orders: joining(B, 0, T) });
  const took = D.peek("signinMoveNow()"), shownOld = D.peek("catalogFolder()") === D.mirror(T.rt);
  admitInto(D, B, B.box);
  D.peek("teamStamp = ''; heedTeam(); 0");
  /* The desk file cannot be written: the team is not left, its keys stand and its catalog still opens. */
  D.peek("globalThis.__save = saveDeskFile; saveDeskFile = () => { throw new Error('no room'); }; 0");
  const early = D.peek("moveSettle(" + JSON.stringify(B.id) + ")");
  const stays = { pinned: pinned(D, T), keys: D.peek("newestEpoch(" + JSON.stringify(T.id) + ")") === 1, move: !!moveNow(D), shows: D.peek("catalogFolder()") === D.mirror(T.rt) };
  D.peek("saveDeskFile = globalThis.__save; 0");
  const settled = D.peek("moveSettle(" + JSON.stringify(B.id) + ")");
  const E = loadDesk(name, src, true), kept = keptOn(E), rec = kept && kept[T.cat.id];
  let same = false;
  try { same = JSON.stringify(JSON.parse(rec.text)) === JSON.stringify(T.cat); } catch { same = false; }
  const row = { took, shownOld, early, stays, settled, tPinned: pinned(E, T), rec: !!rec, same, left: rec && rec.left, id: rec && rec.id === T.cat.id };
  const again = { on: offAndAdded(src, false), removed: offAndAdded(src, true), same: addedBack(src) };
  row.ok = took === true && shownOld && early === false && Object.values(stays).every(x => x === true) && settled === true && !row.tPinned && row.rec && same
    && row.left && row.left.team === T.id && row.id && Object.values(again).every(r => Object.values(r).every(x => x === true));
  return { ok: !!row.ok, detail: brief(Object.assign(row, { again })) };
}
/* Taken off its team and added to another with no move door, the desk on the old roster still, or `removed` from it: it goes as a move
   does, and back to the old team where the order is taken back before it is let in. */
function offAndAdded(src, removed) {
  REG.policy = null;
  const name = "mr10b-" + hex(3), D = loadDesk(name, src), T = memberOf(D, teamOn(D)), B = teamAhead(), off = [{ team: T.id, name: "Claims Lodz", at: NOW - 9000 }];
  if (removed) D.peek("teamRelayGone[" + JSON.stringify(T.id) + "] = true; 0");
  const seat = X => { orderedSeat(X, { doors: [B], orders: Object.assign(joining(B), { off }) }); X.peek("signinOrderNow(); 0"); };
  seat(D);
  const asked = joinNow(D) === B.id, nonce = D.peek("teamJoin ? teamJoin.nonce : ''");
  seat(D);
  const once = D.peek("teamJoin ? teamJoin.nonce : ''") === nonce;
  fs.mkdirSync(D.mirror(B.rt), { recursive: true });
  D.peek("signinDoorKept(" + JSON.stringify(B.id) + ", " + JSON.stringify(D.mirror(B.rt)) + ", " + JSON.stringify(hex(16)) + "); 0");
  const E = loadDesk(name, src, true);
  seat(E);
  const o = E.peek("joinView().order || null");
  const waits = pinned(E, T) && joinNow(E) === B.id && E.peek("catalogFolder()") === E.mirror(T.rt), says = !!o && o.team === B.id && !!o.from && o.from.team === T.id && o.from.name === "Claims Lodz";
  admitInto(E, B, B.box);
  E.peek("teamStamp = ''; heedTeam(); moveSettle(" + JSON.stringify(B.id) + "); 0");
  const rec = (keptOn(E) || {})[T.cat.id], a = E.peek("joinView().arrived || null");
  const F = loadDesk("mr10c-" + hex(3), src), U = memberOf(F, teamOn(F)), back = [{ team: U.id, name: "Claims Lodz", at: NOW - 9000 }];
  if (removed) F.peek("teamRelayGone[" + JSON.stringify(U.id) + "] = true; 0");
  const shown = F.peek("catalogFolder()");
  orderedSeat(F, { doors: [B], orders: Object.assign(joining(B), { off: back }) });
  F.peek("signinOrderNow(); 0");
  orderedSeat(F, { orders: { joining: null, off: back } });
  F.peek("signinOrderNow(); 0");
  return { asked, once, waits, says, left: !pinned(E, T), kept: !!rec && !!rec.left && rec.left.team === T.id, arrived: !!a && a.team === B.id && !!a.file,
    taken: joinNow(F) === "" && !moveNow(F) && !pinned(F, B) && pinned(F, U) && F.peek("catalogFolder()") === shown };
}
/* Added back to the team it was taken off: on it still, the desk stays and asks nothing; removed already, it asks at that door again. */
function addedBack(src) {
  REG.policy = null;
  const D = loadDesk("mr10d-" + hex(3), src), T = memberOf(D, teamOn(D)), orders = Object.assign(joining(T), { off: [{ team: T.id, name: "", at: NOW - 9000 }] });
  T.box = T.box || hex(32);
  orderedSeat(D, { doors: [T], orders });
  D.peek("signinOrderNow(); 0");
  const r = rowOn(D, T), stays = joinNow(D) === "" && pinned(D, T) && !!r && !r.off && D.peek("!joinView().order");
  D.peek("teamRelayGone[" + JSON.stringify(T.id) + "] = true; signinOrderNow(); 0");
  return { stays, asks: joinNow(D) === T.id && !moveNow(D) };
}
/* mr11: with no move, the desk joins the team the order names, by itself, and no other; none where nothing names one. */
function addRun(src) {
  const rows = {};
  const fresh = () => { REG.policy = null; return loadDesk("mr11-" + hex(3), src); };
  {
    const D = fresh(), A = teamAhead(), B = teamAhead();
    orderedSeat(D, { doors: [A, B], orders: joining(B) });
    D.peek("signinOrderNow(); 0");
    const o = D.peek("joinView().order || null");
    rows.named = { join: joinNow(D) === B.id, aPinned: pinned(D, A), order: o && { team: o.team === B.id, name: o.name, leader: o.leader, seen: o.seen } };
    rows.named.ok = rows.named.join && !rows.named.aPinned && !!o && rows.named.order.team && o.name === "Claims Porto" && o.leader === "Marta Lis" && o.seen === false;
  }
  {
    const D = fresh(), A = teamAhead(), B = teamAhead();
    orderedSeat(D, { doors: [A], orders: joining(B) });
    D.peek("signinOrderNow(); 0");
    const noDoor = joinNow(D);
    orderedSeat(D, { doors: [A], orders: { joining: null, off: [] } });
    D.peek("signinOrderNow(); 0");
    const noOrder = joinNow(D);
    orderedSeat(D, { doors: [A] });
    D.peek("signinOrderNow(); 0");
    rows.other = { noDoor, noOrder, none: joinNow(D) };
    rows.other.ok = noDoor === "" && noOrder === "" && rows.other.none === "";
  }
  /* The person left that team after the order: the desk does not put them back. An order given after the leave does. */
  {
    const D = fresh(), B = teamAhead();
    D.peek("teamLeft[" + JSON.stringify(B.id) + "] = new Date(" + NOW + ").toISOString(); 0");
    orderedSeat(D, { doors: [B], orders: joining(B, NOW - 1000) });
    D.peek("signinOrderNow(); 0");
    const before = joinNow(D);
    orderedSeat(D, { doors: [B], orders: joining(B, NOW + 1000) });
    D.peek("signinOrderNow(); 0");
    rows.left = { before, after: joinNow(D) === B.id };
    rows.left.ok = before === "" && rows.left.after;
  }
  /* The person's own request elsewhere gives way: taken back, where it was sent on the relay first, and the ordered team asked. One already
     let in stays, and one stands where the order has no door to go to. */
  {
    const own = (sent, name) => {
      const D = name ? loadDesk(name, src) : fresh(), A = teamAhead(), B = teamAhead();
      orderedSeat(D, { doors: [A, B] });
      D.peek("signinDoorJoin(0, true); 0");
      const began = joinNow(D) === A.id, request = path.join(D.mirror(A.rt), "desks", D.me.id, "join.json");
      if (sent) {
        fs.mkdirSync(D.mirror(A.rt), { recursive: true });
        D.peek("signinDoorKept(" + JSON.stringify(A.id) + ", " + JSON.stringify(D.mirror(A.rt)) + ", " + JSON.stringify(hex(16)) + "); requestSent = () => true; 0");
      }
      return { D, A, B, request, began: began && fs.existsSync(request) === sent };
    };
    const a = own(false);
    orderedSeat(a.D, { doors: [a.A, a.B], orders: joining(a.B) });
    a.D.peek("signinOrderNow(); 0");
    const b = own(true);
    orderedSeat(b.D, { doors: [b.A, b.B], orders: joining(b.B) });
    b.D.peek("signinOrderNow(); 0");
    const backFirst = b.D.peek("!!teamJoin && teamJoin.team === " + JSON.stringify(b.A.id) + " && teamJoin.invite.relay.withdrawing === true") && !fs.existsSync(b.request);
    b.D.peek("refusedWithdrawEnds(teamJoin); 0");
    const c = own(true);
    memberOf(c.D, c.A);
    orderedSeat(c.D, { doors: [c.A, c.B], orders: joining(c.B) });
    c.D.peek("signinOrderNow(); 0");
    const d = own(true);
    orderedSeat(d.D, { doors: [d.A], orders: joining(d.B) });
    d.D.peek("signinOrderNow(); 0");
    const asks = x => joinNow(x.D) === x.B.id && x.D.peek("!!teamJoin.order") && !pinned(x.D, x.A);
    rows.own = { began: a.began && b.began && c.began && d.began, unsent: asks(a), backFirst, sent: asks(b), letIn: pinned(c.D, c.A) && !pinned(c.D, c.B) && joinNow(c.D) === "",
      noDoor: joinNow(d.D) === d.A.id && d.D.peek("teamJoin.invite.relay.withdrawing !== true") && fs.existsSync(d.request) };
    rows.own.ok = Object.values(rows.own).every(x => x === true);
    /* Open at the very team the order names, the request becomes the order's, sent once; the order gone, across a restart, it is theirs again. */
    const name = "mr11s-" + hex(3), s = own(true, name), nonceOf = D => D.peek("teamJoin ? teamJoin.nonce : ''"), nonce = nonceOf(s.D);
    orderedSeat(s.D, { doors: [s.A], orders: joining(s.A) });
    s.D.peek("signinOrderNow(); 0");
    const shown = s.D.peek("(joinView().order || {}).team || ''") === s.A.id, one = nonceOf(s.D) === nonce;
    const E = loadDesk(name, src, true);
    orderedSeat(E, { doors: [s.A], orders: { joining: null, off: [] } });
    E.peek("requestSent = () => true; signinOrderNow(); 0");
    const theirs = nonce !== "" && nonceOf(E) === nonce && fs.existsSync(s.request) && E.peek("!teamJoin.order && !joinView().order && !!joinView().join && teamJoin.invite.relay.withdrawing !== true");
    const u = own(true);
    orderedSeat(u.D, { doors: [u.A], orders: joining(u.A) });
    u.D.peek("signinOrderNow(); 0");
    memberOf(u.D, u.A);
    rows.same = { began: s.began && u.began, shown, one, theirs, arrives: u.D.peek("(joinView().arrived || {}).file || ''") === u.A.cat.id + ".ec" };
    rows.same.ok = Object.values(rows.same).every(x => x === true);
  }
  /* A desk on another team is moved, never added beside it. */
  {
    const D = fresh(), T = memberOf(D, teamOn(D)), B = teamAhead();
    orderedSeat(D, { doors: [B], orders: joining(B) });
    D.peek("signinOrderNow(); 0");
    rows.on = { join: joinNow(D), t: pinned(D, T), b: pinned(D, B) };
    rows.on.ok = rows.on.join === "" && rows.on.t && !rows.on.b;
  }
  return { ok: Object.values(rows).every(r => r.ok), detail: brief(rows) };
}
/* mr12: the order gone, the desk stops asking: an add ends whole, across a restart; a move ends with the team left still its own;
   a join the person pressed is not the order's to end. */
function goneRun(src) {
  const rows = {};
  {
    REG.policy = null;
    const name = "mr12a-" + hex(3), D = loadDesk(name, src), B = teamAhead();
    orderedSeat(D, { doors: [B], orders: joining(B) });
    D.peek("signinOrderNow(); 0");
    const asked = joinNow(D) === B.id, E = loadDesk(name, src, true);
    /* A refused or unreached renewal says nothing of the orders, and a sign-in gone neither. */
    orderedSeat(E, { doors: [B], orders: joining(B) });
    E.peek("signinOrderNow(); 0");
    const stands = joinNow(E) === B.id;
    orderedSeat(E, { doors: [B], orders: { joining: null, off: [] } });
    E.peek("signinOrderNow(); 0");
    rows.add = { asked, stands, join: joinNow(E), pin: pinned(E, B), here: E.peek("relayHere() === null"), order: E.peek("!!joinView().order") };
    rows.add.ok = asked && stands && rows.add.join === "" && !rows.add.pin && rows.add.here && !rows.add.order;
  }
  {
    REG.policy = null;
    const D = loadDesk("mr12b-" + hex(3), src), T = memberOf(D, teamOn(D)), B = teamAhead();
    orderedSeat(D, { move: [T, B], orders: joining(B, 0, T) });
    D.peek("signinMoveNow(); 0");
    fs.mkdirSync(D.mirror(B.rt), { recursive: true });
    /* The request is named by the relay and sent, so it is taken back there before the join ends. */
    D.peek("signinDoorKept(" + JSON.stringify(B.id) + ", " + JSON.stringify(D.mirror(B.rt)) + ", " + JSON.stringify(hex(16)) + "); requestSent = () => true; 0");
    const written = fs.existsSync(path.join(D.mirror(B.rt), "desks", D.me.id, "join.json"));
    orderedSeat(D, { orders: { joining: null, off: [] } });
    D.peek("signinOrderNow(); 0");
    const during = { written, withdrawing: D.peek("!!teamJoin && teamJoin.invite.relay.withdrawing === true"), shows: D.peek("catalogFolder()") === D.mirror(T.rt), order: D.peek("!!joinView().order") };
    during.requestGone = !fs.existsSync(path.join(D.mirror(B.rt), "desks", D.me.id, "join.json"));
    D.peek("refusedWithdrawEnds(teamJoin); 0");
    const at = path.join(D.mirror(T.rt), T.cat.id + ".ec");
    rows.move = { during, join: joinNow(D), move: !!moveNow(D), t: pinned(D, T), b: pinned(D, B), shows: D.peek("catalogFolder()") === D.mirror(T.rt),
      opens: D.peek("catalogPeek(fs.readFileSync(" + JSON.stringify(at) + ", 'utf8')).data.id") === T.cat.id };
    rows.move.ok = during.written && during.requestGone && during.withdrawing && during.shows && !during.order && rows.move.join === "" && !rows.move.move && rows.move.t && !rows.move.b && rows.move.shows && rows.move.opens;
  }
  {
    REG.policy = null;
    const D = loadDesk("mr12c-" + hex(3), src), B = teamAhead();
    orderedSeat(D, { doors: [B] });
    D.peek("signinDoorJoin(0, true); signinOrderNow(); 0");
    rows.own = { join: joinNow(D) === B.id };
    rows.own.ok = rows.own.join;
  }
  return { ok: Object.values(rows).every(r => r.ok), detail: brief(rows) };
}
/* mr13: let in by an order, the desk hands the page the team's catalog to take between conversations, never the immediate open an
   empty desk gets; a restart before the page took it hands it again, and once taken it is handed no more. */
function arriveRun(src) {
  REG.policy = null;
  const name = "mr13-" + hex(3), D = loadDesk(name, src), B = teamAhead();
  orderedSeat(D, { doors: [B], orders: joining(B) });
  D.peek("signinOrderNow(); 0");
  const { cat } = admitInto(D, B, B.box);
  D.peek("teamStamp = ''; heedTeam(); 0");
  const v = D.peek("joinView()"), a = v.arrived;
  const E = loadDesk(name, src, true);
  E.peek("0");
  const again = E.peek("joinView().arrived || null");
  /* The page starting between the two is handed no catalog to ask about: what it holds stays until the gap. */
  E.peek("fromEngine = () => true; 0");
  const boot = {};
  asWindows(() => E.heard["etiuda:catalog"](boot));
  E.peek("orderArrived('in'); 0");
  const bootAfter = {};
  asWindows(() => E.heard["etiuda:catalog"](bootAfter));
  const taken = E.peek("joinView().arrived || null");
  E.peek("orderArrived('seen'); 0");
  const row = { join: joinNow(D), arrived: a && { team: a.team === B.id, file: a.file === cat.id + ".ec" }, joined: !!v.joined, opens: !!v.opens, again: !!again && again.file === cat.id + ".ec",
    boot: boot.returnValue === null, bootAfter: typeof bootAfter.returnValue === "string",
    taken: taken && { in: taken.in, file: !!taken.file }, after: E.peek("joinView().arrived || null") };
  row.ok = row.join === "" && !!a && row.arrived.team && row.arrived.file && !row.joined && !row.opens && row.again && row.boot && row.bootAfter && !!taken && taken.in === true && !taken.file && row.after === null;
  return { ok: !!row.ok, detail: brief(row) };
}
/* mr14: what the service says of orders is read whole or not at all, kept with the seat, replaced by each certified answer and by no other. */
function ordersReadRun(src) {
  REG.policy = null;
  const D = loadDesk("mr14-" + hex(3), src), B = teamAhead(), T = teamAhead(), cert = K.certFor(D.me.key, hex(16), NOW - 60000, DAY);
  const said = { joining: { team: B.id, name: "Claims Porto", leader: "Marta Lis", at: 5, from: { team: T.id, name: "" }, actor: "x" }, off: [{ team: T.id, name: "", at: 4, moved: true }, { team: "x", at: 1 }] };
  const answer = body => D.peek("signinAnswer({ status: 200, bytes: Buffer.from(" + JSON.stringify(JSON.stringify(body)) + ") }, " + JSON.stringify(D.me.key) + ", true)");
  const body = { ok: true, code: "ABCDEFGH01234567", certificate: cert };
  const settle = (held, ans) => D.peek("signinSettle(" + JSON.stringify(held) + ", " + JSON.stringify(ans) + ", " + NOW + ", " + NOW + ", 0)");
  const a1 = answer(Object.assign({ orders: said }, body)), h0 = { provider: "google", seed: hex(32), cert: null };
  const h1 = settle(h0, a1), h1seen = Object.assign({}, h1, { orderSeen: 5 }), none = settle(h1seen, { ok: true, code: body.code, cert: null, doors: [] });
  const unreached = settle(h1seen, { ok: false, reason: "unreached" }), gone = settle(h1seen, answer(body));
  const file = D.peek("signinFileRead(signinFileText(" + JSON.stringify({ held: h1seen }) + "), true).held");
  const want = JSON.stringify({ joining: { team: B.id, name: "Claims Porto", leader: "Marta Lis", at: 5, from: { team: T.id, name: "" } }, off: [{ team: T.id, name: "", at: 4, moved: true }] });
  const row = { read: JSON.stringify(a1.orders) === want, kept: JSON.stringify(h1.orders) === want, noCert: JSON.stringify(none.orders) === want,
    unreached: JSON.stringify(unreached.orders) === want, gone: gone.orders === undefined, file: !!file && JSON.stringify(file.orders) === want && file.orderSeen === 5,
    bad: [null, [], "x", { joining: { team: "T", at: 1 } }].every(v => answer(Object.assign({ orders: v }, body)).orders === undefined) };
  row.ok = Object.values(row).every(x => x === true);
  return { ok: row.ok, detail: brief(row) };
}
/* mr15: taken off with no new team, the catalog in use and the desk's keys for the team stand, across a restart, and the row says so. The bubble
   closed for that taking off is closed after the restart, and for a later one, by order or by the roster after a time back on the team, it is not. */
function offRun(src) {
  REG.policy = null;
  const name = "mr15-" + hex(3), D = loadDesk(name, src), T = memberOf(D, teamOn(D)), held = JSON.stringify({ id: T.cat.id, cards: [] });
  D.peek("deskSetOwn('eCatalog', " + JSON.stringify(held) + "); teamRelayGone[" + JSON.stringify(T.id) + "] = true; persistDeskEnvelope(); 0");
  const off = { joining: null, off: [{ team: T.id, name: "Claims Lodz", at: NOW - 5000 }] };
  orderedSeat(D, { orders: off });
  D.peek("signinOrderNow(); goneSaid(" + JSON.stringify(T.id) + "); 0");
  const E = loadDesk(name, src, true);
  orderedSeat(E, { orders: off });
  E.peek("signinOrderNow(); 0");
  const r = rowOn(E, T);
  const row = { catalog: E.peek("deskKeys.eCatalog") === held, pin: pinned(E, T), keys: E.peek("newestEpoch(" + JSON.stringify(T.id) + ")") === 1, removed: !!r && r.removed, off: !!r && r.off, closed: !!r && r.goneSeen };
  const at = n => orderedSeat(E, { orders: { joining: null, off: n ? [{ team: T.id, name: "Claims Lodz", at: n }] : [] } });
  at(NOW - 1000);
  row.later = rowOn(E, T).goneSeen === undefined;
  at(0);
  E.peek("delete teamRelayGone[" + JSON.stringify(T.id) + "]; 0");
  const back = rowOn(E, T);
  E.peek("teamRelayGone[" + JSON.stringify(T.id) + "] = true; 0");
  const again = rowOn(E, T);
  row.after = !back.removed && again.removed === true && again.goneSeen === undefined;
  row.ok = Object.values(row).every(x => x === true);
  return { ok: row.ok, detail: brief(row) };
}
/* mr16: a desk off one team whose person asks at another's door keeps the first team's catalog before that join lets the team go. */
function doorLeaveRun(src) {
  REG.policy = null;
  const D = loadDesk("mr16-" + hex(3), src), T = memberOf(D, teamOn(D)), B = teamAhead();
  D.peek("teamRelayGone[" + JSON.stringify(T.id) + "] = true; 0");
  orderedSeat(D, { doors: [B] });
  D.peek("signinDoorJoin(0, true); 0");
  fs.mkdirSync(D.mirror(B.rt), { recursive: true });
  const door = "signinDoorKept(" + JSON.stringify(B.id) + ", " + JSON.stringify(D.mirror(B.rt)) + ", " + JSON.stringify(hex(16)) + ")";
  D.peek("globalThis.__save = saveDeskFile; saveDeskFile = () => { throw new Error('no room'); }; " + door + "; 0");
  const held = pinned(D, T) && D.peek("newestEpoch(" + JSON.stringify(T.id) + ")") === 1;
  D.peek("saveDeskFile = globalThis.__save; doorLeavesOwed(); 0");
  const rec = (keptOn(D) || {})[T.cat.id];
  const row = { join: joinNow(D) === B.id, held, left: !pinned(D, T), kept: !!rec && rec.left && rec.left.team === T.id && !!rec.text };
  row.ok = Object.values(row).every(x => x === true);
  return { ok: row.ok, detail: brief(row) };
}

/* mr18: Leave this team, the person's own press, keeps the team's catalog as a move does, with the team named on it. */
function ownLeaveRun(src) {
  REG.policy = null;
  const name = "mr18-" + hex(3), D = loadDesk(name, src), T = memberOf(D, teamOn(D));
  const leave = () => D.ask("etiuda:team-join", "leave", T.id);
  /* The desk file cannot be written: the team is not left and its keys stand. */
  D.peek("globalThis.__save = saveDeskFile; saveDeskFile = () => { throw new Error('no room'); }; 0");
  const early = leave();
  const stays = pinned(D, T) && D.peek("newestEpoch(" + JSON.stringify(T.id) + ")") === 1 && !!early && early.refused === "kept";
  D.peek("saveDeskFile = globalThis.__save; 0");
  leave();
  const E = loadDesk(name, src, true), rec = (keptOn(E) || {})[T.cat.id];
  let same = false;
  try { same = JSON.stringify(JSON.parse(rec.text)) === JSON.stringify(T.cat); } catch { same = false; }
  const row = { stays, left: !pinned(E, T) && E.peek("newestEpoch(" + JSON.stringify(T.id) + ")") === 0,
    kept: !!rec && !!rec.left && rec.left.team === T.id, same };
  row.ok = Object.values(row).every(x => x === true);
  return { ok: row.ok, detail: brief(row) };
}

/* mr21: leaving tells the licence service, by this computer's own key, which team was left and when, and nothing else; kept until it is taken, through a
   restart, a sign out and a reset, and never waited for. The service and the provider are stood in as in mr17. */
async function leaveToldRun(src) {
  REG.policy = null;
  const rows = {}, wire = D => D.peek("harnessLaunch = () => false; signinOffered = () => [{ id: 'google' }]; signinSave = () => {}; globalThis.__posts = []; globalThis.__online = true; globalThis.__renews = 0; signinRenewNow = () => { globalThis.__renews++; return Promise.resolve(''); };"
    + " net.fetch = () => Promise.reject(new Error('no network in this leg')); signinIo = () => ({ serviceAsk: async (url, body) => { if (!globalThis.__online) throw new Error('offline'); globalThis.__posts.push({ url, body }); const nobody = globalThis.__nobody === true && /leave$/.test(url); return { status: nobody ? 403 : 200, bytes: Buffer.from(nobody ? '{\"ok\":false,\"reason\":\"signin\"}' : '{\"ok\":true}') }; } }); 0");
  const seat = (D, over) => { orderedSeat(D, over); D.peek("globalThis.__st = { held: Object.assign({ provider: 'google', reached: true }, globalThis.__held, " + JSON.stringify(over.own ? { own: over.own } : {}) + ", { at: Date.now() - 60000 }) }; signinState = () => globalThis.__st; 0"); };
  const desk = (name, over) => { const D = loadDesk(name, src), T = memberOf(D, teamOn(D)), B = over && over.lead ? { own: [{ licence: hex(16), person: hex(32), team: T.id, key: T.lead.pub, label: "Lodz" }] } : {}; if (!over || !over.bare) seat(D, Object.assign({ doors: [T] }, B)); wire(D); return { D, T, name }; };
  const again = x => { const D = loadDesk(x.name, src, true); seat(D, { doors: [x.T] }); wire(D); return D; };
  const posts = D => D.peek("JSON.parse(JSON.stringify(globalThis.__posts))").filter(p => /\/team\/leave$/.test(p.url)), owed = D => { try { return JSON.parse(D.peek("fs.readFileSync(resetLeaveFile(), 'utf8')")).owed.flatMap(x => x.teams || []); } catch { return []; } };
  const leave = x => x.D.ask("etiuda:team-join", "leave", x.T.id), idle = () => new Promise(r => setTimeout(r, 30)), doors = D => D.peek("signinDoorsShown(globalThis.__st.held, Date.now()).length");
  /* The service's time as this desk last heard it, by its certificate; `later` a certificate issued since, as an answer brings one. */
  const issued = D => D.peek("globalThis.__st.held.cert.issued"), later = (D, T) => seat(D, { doors: [T], issued: Date.now() - 1000 });
  const row = D => (D.peek("leadsView()")[0] || {}).leavesAll === true, send = async D => { D.peek("resetLeaveAgain()"); await idle(); };
  {
    const x = desk("mr21a-" + hex(3)), said = row(x.D), from = issued(x.D), shown = doors(x.D);
    /* This computer's clock says next year: what is told is the service's own time all the same. */
    x.D.peek("globalThis.__now = Date.now; Date.now = () => globalThis.__now() + 400 * 86400000; 0");
    leave(x);
    const gone = !pinned(x.D, x.T);
    x.D.peek("Date.now = globalThis.__now; 0");
    await idle();
    const p = posts(x.D), b = (p[0] || {}).body || {}, key = crypto.createPublicKey({ key: Buffer.concat([Buffer.from("302a300506032b6570032100", "hex"), Buffer.from(x.D.me.key, "hex")]), format: "der", type: "spki" });
    rows.online = { said, gone, one: p.length === 1, body: Object.keys(b).join() === "team,desk,left,t,sig" && b.team === x.T.id && b.desk === x.D.me.key && b.left >= from && b.left < from + 30000,
      signed: !!b.sig && crypto.verify(null, Buffer.from(["etiuda-licence-team-leave", b.team, b.desk, b.left, b.t].join("\n")), key, Buffer.from(b.sig, "hex")), kept: owed(x.D).length === 0, renews: x.D.peek("globalThis.__renews") >= 1,
      door: shown === 0 && doors(x.D) === 0 };
    /* An answer asked for since still hands the door: added back, so it is offered again. */
    later(x.D, x.T); await idle();
    rows.online.back = doors(x.D) === 1;
  }
  {
    const x = desk("mr21b-" + hex(3));
    x.D.peek("globalThis.__online = false; 0");
    leave(x);
    const gone = !pinned(x.D, x.T);
    await idle();
    const left = (owed(x.D)[0] || {}).at, E = again(x), hid = doors(E) === 0;
    /* A newer answer of the service, asked before it had the word, still names the door. */
    later(E, x.T); await idle();
    const hides = doors(E) === 0;
    /* What a Reset or a sign out owes for the same key stands beside it. */
    E.peek("resetLeaveAdd({ desk: deskBranch.sign.pub, priv: deskBranch.sign.priv, out: true, store: '' }); 0");
    const beside = owed(E).length === 1;
    await send(E);
    const p = posts(E), all = E.peek("globalThis.__posts.map(x => x.url.replace(/^.*\\/v1\\//, '')).join()");
    rows.offline = { gone, waits: left > 0, hid, hides, beside, sent: p.length === 1 && p[0].body.left === left && p[0].body.t > left, order: all === "team/leave,signout/desk", over: owed(E).length === 0 };
  }
  {
    const x = desk("mr21c-" + hex(3)), pin = x.D.peek("JSON.stringify(teamPins[" + JSON.stringify(x.T.id) + "])");
    x.D.peek("globalThis.__online = false; 0");
    leave(x); await idle();
    x.D.peek("teamPins[" + JSON.stringify(x.T.id) + "] = " + pin + "; globalThis.__online = true; 0");
    await send(x.D);
    rows.rejoined = { unsent: posts(x.D).length === 0, over: owed(x.D).length === 0 };
  }
  {
    const x = desk("mr21d-" + hex(3), { lead: true }), said = row(x.D);
    leave(x); await idle();
    /* Signed out, whoever this computer was last of: it leaves here alone, and the offer says this desk. */
    const y = desk("mr21e-" + hex(3), { bare: true });
    y.D.peek("globalThis.__st = { held: null }; signinState = () => globalThis.__st; deskOwner = '" + hex(16) + "'; 0");
    const bare = row(y.D);
    leave(y); await idle();
    const after = !pinned(y.D, y.T);
    /* Signed in later, it is offered that team at its door, so it can ask for it from Settings. */
    seat(y.D, { doors: [y.T] });
    const asks = doors(y.D) === 1;
    y.D.peek("globalThis.__st.held = null; 0");
    rows.untold = { leader: !said && !pinned(x.D, x.T) && posts(x.D).length === 0 && owed(x.D).length === 0, asks, never: !bare && after && posts(y.D).length === 0 && owed(y.D).length === 0 };
  }
  {
    /* Nobody is known by the key: kept, not sent again and again, and sent once this account signs in here; a final answer ends it. */
    const x = desk("mr21g-" + hex(3));
    x.D.peek("globalThis.__nobody = true; 0");
    leave(x); await idle();
    x.D.peek("globalThis.__was = globalThis.__st.held; globalThis.__st.held = null; 0");
    await send(x.D); await send(x.D);
    const kept = owed(x.D).length === 1, once = posts(x.D).length === 1;
    x.D.peek("globalThis.__st.held = globalThis.__was; globalThis.__nobody = false; 0");
    await send(x.D);
    rows.nobody = { kept, once, sent: posts(x.D).length === 2 && posts(x.D)[1].body.left === posts(x.D)[0].body.left, over: owed(x.D).length === 0 };
  }
  {
    /* No service time ever heard here: told by the time gone since the press while this run lasts, and never after it, which could take off somebody added since. */
    const x = desk("mr21h-" + hex(3)), y = desk("mr21i-" + hex(3)), dumb = D => D.peek("globalThis.__online = false; signinClockNow = () => ({ key: '', desk: 0, last: 0, issued: 0 }); 0");
    for (const e of [x, y]) { dumb(e.D); leave(e); await idle(); }
    x.D.peek("globalThis.__online = true; 0"); await send(x.D);
    const b = (posts(x.D)[0] || {}).body || {}, E = again(y); await send(E);
    rows.unheard = { run: b.t - b.left >= 25 && b.t - b.left < 20000, restart: posts(E).length === 0 && owed(E).length === 0 };
  }
  {
    /* A Join asks nothing of the service before the word of a leaving is taken. */
    const x = desk("mr21j-" + hex(3)), inv = { licence: hex(16), lead: { person: hex(32), name: "Marta Lis", key: x.T.lead.pub }, team: x.T.id, label: "Lodz", until: Date.now() + 86400000 };
    const join = D => D.peek("signinJoinNow(0)");
    x.D.peek("globalThis.__online = false; globalThis.__st.held = Object.assign({}, globalThis.__st.held, { invited: [" + JSON.stringify(inv) + "] }); signinBusy = null; 0");
    leave(x); await idle();
    const no = await join(x.D), quiet = x.D.peek("globalThis.__posts.length") === 0;
    x.D.peek("globalThis.__online = true; 0");
    await join(x.D);
    rows.join = { no: !!no && no.refused === "unreached", quiet, order: x.D.peek("globalThis.__posts.map(p => p.url.replace(/^.*\\/v1\\//, '')).join()") === "team/leave,ask" };
  }
  {
    /* A word the service took from nobody waits; with an account signed in it is owed as the others are, and a Join waits for it. */
    const x = desk("mr21k-" + hex(3)), inv = { licence: hex(16), lead: { person: hex(32), name: "Marta Lis", key: x.T.lead.pub }, team: x.T.id, label: "Lodz", until: Date.now() + 86400000 };
    x.D.peek("globalThis.__nobody = true; globalThis.__st.held = Object.assign({}, globalThis.__st.held, { invited: [" + JSON.stringify(inv) + "] }); signinBusy = null; 0");
    leave(x); await idle();
    const count = () => x.D.peek("globalThis.__posts.map(p => p.url.replace(/^.*\\/v1\\//, '')).join()");
    const no = await x.D.peek("signinJoinNow(0)"), quiet = count() === "team/leave,team/leave"; /* the retry is refused, and nothing is asked */
    x.D.peek("globalThis.__nobody = false; 0");
    await x.D.peek("signinJoinNow(0)");
    rows.waited = { no: !!no && no.refused === "unreached", quiet, order: /team\/leave,ask/.test(count()) };
  }
  {
    const x = desk("mr21f-" + hex(3));
    x.D.peek("globalThis.__write = writeReplacing; writeReplacing = (f, t) => { if (f === resetLeaveFile()) throw new Error('held'); return globalThis.__write(f, t); }; 0");
    const said = leave(x);
    rows.unwritten = { stays: pinned(x.D, x.T) && !!said && said.refused === "unkept" };
  }
  const ok = Object.values(rows).every(r => Object.values(r).every(v => v === true));
  return { ok, detail: brief(rows) };
}

/* mr22: a team the person left on another of their computers is let go here too, its catalogs kept first, and never one joined since; and the team
   offered to be asked for again. */
async function leftElsewhereRun(src) {
  REG.policy = null;
  const rows = {}, idle = () => new Promise(r => setTimeout(r, 30));
  const wire = D => D.peek("harnessLaunch = () => false; signinOffered = () => [{ id: 'google' }]; signinSave = () => {}; signinBusy = null; globalThis.__posts = []; globalThis.__says = { ok: true, state: 'waiting', until: Date.now() + 86400000 }; globalThis.__renews = 0; signinRenewNow = () => { globalThis.__renews++; return Promise.resolve(''); };"
    + " net.fetch = () => Promise.reject(new Error('no network in this leg')); signinIo = () => ({ serviceAsk: async (url, body) => { globalThis.__posts.push({ url, body }); return { status: 200, bytes: Buffer.from(JSON.stringify(globalThis.__says)) }; } }); 0");
  const hold = (D, more) => { orderedSeat(D, {}); D.peek("globalThis.__st = { held: Object.assign({ provider: 'google', reached: true }, globalThis.__held, " + JSON.stringify(more) + ", (globalThis.__st || {}).held && globalThis.__st.held.offDone ? { offDone: globalThis.__st.held.offDone } : {}) }; signinState = () => globalThis.__st; signinOrderNow(); 0"); };
  const off = (T, at, left) => ({ orders: { joining: null, off: [Object.assign({ team: T.id, name: "Lodz", at: at || NOW - 5000 }, left === false ? {} : { left: true })] } });
  const desk = name => { const D = loadDesk(name, src), T = memberOf(D, teamOn(D)); wire(D); return { D, T, name }; };
  {
    const x = desk("mr22a-" + hex(3)), read = x.D.peek("JSON.stringify(signinOrdersOf({ off: [{ team: '" + x.T.id + "', name: 'Lodz', at: 5, left: true }] }))");
    x.D.peek("globalThis.__save = saveDeskFile; saveDeskFile = () => { throw new Error('no room'); }; 0");
    hold(x.D, off(x.T));
    const stays = pinned(x.D, x.T);
    x.D.peek("saveDeskFile = globalThis.__save; 0");
    hold(x.D, off(x.T)); await idle();
    const rec = (keptOn(x.D) || {})[x.T.cat.id];
    rows.gone = { read: /"left":true/.test(read), stays, gone: !pinned(x.D, x.T), kept: !!rec && rec.left.team === x.T.id && !!rec.text, untold: x.D.peek("globalThis.__posts.length") === 0, left: Date.parse(x.D.peek("teamLeft['" + x.T.id + "']")) === NOW - 5000 };
  }
  {
    /* An administrator's own taking off goes on as it does: the leader's Studio ends it. */
    const x = desk("mr22b-" + hex(3));
    hold(x.D, off(x.T, 0, false));
    rows.ordered = { stays: pinned(x.D, x.T) };
  }
  {
    /* Said of a team this computer joined again since it heard of the leaving, at whatever answer still says it. */
    const x = desk("mr22c-" + hex(3)), pin = x.D.peek("JSON.stringify(teamPins[" + JSON.stringify(x.T.id) + "])");
    hold(x.D, off(x.T));
    const gone = !pinned(x.D, x.T);
    x.D.peek("teamPins[" + JSON.stringify(x.T.id) + "] = " + pin + "; delete teamLeft[" + JSON.stringify(x.T.id) + "]; 0");
    hold(x.D, off(x.T));
    const joined = pinned(x.D, x.T), off1 = x.D.peek("!!orderOff(" + JSON.stringify(x.T.id) + ")");
    hold(x.D, off(x.T, NOW - 1000));
    rows.since = { gone, joined, on: off1 === false, later: !pinned(x.D, x.T) };
  }
  {
    /* Left here and told, joined again, then left elsewhere: this computer's own word is remembered no longer than the next answer. */
    const x = desk("mr22e-" + hex(3)), issued = "globalThis.__st.held.cert.issued";
    hold(x.D, {});
    x.D.peek("leaveSaid.set(" + JSON.stringify(x.T.id) + ", " + issued + "); 0");
    hold(x.D, off(x.T));
    const own = pinned(x.D, x.T);
    x.D.peek("leaveSaid.set(" + JSON.stringify(x.T.id) + ", " + issued + " - 1); 0");
    hold(x.D, {});
    hold(x.D, off(x.T, NOW - 1000));
    rows.marked = { own, later: !pinned(x.D, x.T) };
  }
  {
    /* Asked for again: one press, the service's ask with the team and its leader, and it waits; nothing here changes. */
    const x = desk("mr22d-" + hex(3)), word = { licence: hex(16), lead: { person: hex(32), name: "Marta Lis" }, team: "t-" + hex(8), label: "Claims Porto" };
    const parsed = x.D.peek("JSON.stringify(signinAgainOf(" + JSON.stringify([word, Object.assign({}, word, { team: "x" }), Object.assign({}, word, { asked: true }), Object.assign({}, word, { declined: true })]) + "))");
    hold(x.D, { again: [Object.assign({}, word, { declined: true })] });
    const no = x.D.peek("JSON.stringify(signinView().again)") === JSON.stringify([{ n: 0, team: "Claims Porto", lead: "Marta Lis", declined: true }]);
    hold(x.D, { again: [word] });
    const v = x.D.peek("JSON.stringify(signinView().again)"), pins = x.D.peek("JSON.stringify([teamPins, teamJoin])");
    const r = await x.D.ask("etiuda:signin-rejoin", 0), b = x.D.peek("JSON.parse(JSON.stringify(globalThis.__posts))"), v2 = x.D.peek("JSON.stringify(signinView().again)");
    const r2 = await x.D.ask("etiuda:signin-rejoin", 0);
    rows.again = { no, parsed: parsed === JSON.stringify([word, Object.assign({}, word, { asked: true }), Object.assign({}, word, { declined: true })]), view: v === JSON.stringify([{ n: 0, team: "Claims Porto", lead: "Marta Lis" }]), said: !!r && r.joined === "waiting", body: b.length === 1 && /\/ask$/.test(b[0].url) && Object.keys(b[0].body).join() === "kind,key,licence,lead,team,t,sig" && b[0].body.team === word.team && b[0].body.lead === word.lead.person,
      waits: v2 === JSON.stringify([{ n: 0, team: "Claims Porto", lead: "Marta Lis", asked: true }]), once: !!r2 && r2.refused === "join" && x.D.peek("globalThis.__posts.length") === 1, still: pins === x.D.peek("JSON.stringify([teamPins, teamJoin])") && x.D.peek("!globalThis.__st.held.joinWait") };
  }
  const ok = Object.values(rows).every(r => Object.values(r).every(v => v === true));
  return { ok, detail: brief(rows) };
}

/* mr20: the catalog in use is kept on leaving where the folder no longer gives it: taken off, damaged or without its key. */
function inUseLeaveRun(src) {
  REG.policy = null;
  const rows = {};
  const spoil = {
    gone: (D, T, file) => fs.unlinkSync(file),
    damaged: (D, T, file) => fs.writeFileSync(file, "not a catalog"),
    locked: (D, T, file) => { const doc = JSON.parse(fs.readFileSync(file, "utf8")); doc.epoch = 9; fs.writeFileSync(file, JSON.stringify(doc)); },
    foreign: (D, T, file) => fs.unlinkSync(file),
  };
  for (const how of Object.keys(spoil)) {
    const name = "mr20-" + how + "-" + hex(3), D = loadDesk(name, src), T = memberOf(D, teamOn(D));
    const signed = how === "foreign" ? leadCatalog(D, teamAhead()) : T.cat;
    spoil[how](D, T, path.join(D.mirror(T.rt), T.cat.id + ".ec"));
    D.peek("deskSetOwn('eCatalogFrom', 'front.ec'); loadedText = " + JSON.stringify(JSON.stringify(signed)) + "; 0");
    D.ask("etiuda:team-join", "leave", T.id);
    const E = loadDesk(name, src, true), rec = (keptOn(E) || {})[signed.id];
    let same = false;
    try { same = JSON.stringify(JSON.parse(rec.text)) === JSON.stringify(signed); } catch { same = false; }
    rows[how] = how === "foreign" ? !pinned(E, T) && !rec
      : !pinned(E, T) && same && rec.from === "front.ec" && !!rec.left && rec.left.team === T.id;
  }
  return { ok: Object.values(rows).every(x => x === true), detail: brief(rows) };
}

/* mr19: the door back to a team this desk left says it by name, under the lead it was pinned by, after a restart too. */
function doorNamedRun(src) {
  REG.policy = null;
  const name = "mr19-" + hex(3), D = loadDesk(name, src), T = memberOf(D, teamOn(D)), at = JSON.stringify(T.id);
  D.peek("teamShown[" + at + "].name = 'Front desk'; teamShown[" + at + "].lead = 'Anna Kowalska'; 0");
  const pub = D.peek("teamPins[" + at + "].public");
  D.ask("etiuda:team-join", "leave", T.id);
  const E = loadDesk(name, src, true);
  const named = lead => E.peek("typeof doorNamed === 'function' ? JSON.stringify(doorNamed({ team: " + at + ", lead: " + JSON.stringify(lead) + " })) : 'absent'");
  const row = { kept: named(pub) === JSON.stringify({ name: "Front desk", leadName: "Anna Kowalska" }), other: named("ab".repeat(32)) === "null" };
  row.ok = Object.values(row).every(x => x === true);
  return { ok: row.ok, detail: brief(row) };
}

/* mr17: the team the account leads. The service and the provider are stood in: signinIo keeps the ask it is handed, signinRenewNow puts on the
   seat what the service then answers with and runs the shell's own three steps after a renewal. */
async function ownRun(src) {
  REG.policy = null;
  const person = "5a".repeat(32), licence = hex(16), rows = {};
  const desk = name => {
    const D = loadDesk(name, src);
    D.seat = s => { orderedSeat(D, s); D.peek("globalThis.__held = Object.assign({ provider: 'google', reached: true }, globalThis.__held, " + JSON.stringify(s.own ? { own: s.own } : {}) + "); globalThis.__st.held = globalThis.__held; 0"); };
    D.peek("globalThis.__st = { held: null }; signinState = () => globalThis.__st; signinSave = () => {}; signinOffered = () => [{ id: 'google' }]; harnessLaunch = () => false; deskTitle = () => 'Ada'; signinBusy = null; globalThis.__asks = []; globalThis.__says = { status: 200, body: { ok: true, state: 'accepted' } };"
      + " signinIo = () => ({ serviceAsk: (url, body) => { globalThis.__asks.push({ url, body }); return Promise.resolve({ status: globalThis.__says.status, bytes: Buffer.from(JSON.stringify(globalThis.__says.body)) }); } }); 0");
    return D;
  };
  const ownOf = (t, from, over) => Object.assign({ licence, person, team: t.id, key: t.lead.pub, label: "Claims Porto" }, from ? { leaves: { team: from.id, name: "Claims Lodz", leader: "Marta Lis" } } : {}, over);
  const view = D => { const v = D.peek("JSON.parse(JSON.stringify(signinView()))"); return { own: v.own, doors: (v.doors || []).length }; };
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b), press = (D, n) => D.peek("signinOwnNow(" + (n || 0) + ")"), asks = D => D.peek("JSON.parse(JSON.stringify(globalThis.__asks))");
  /* On no team: its own team by place, never among the doors of others, joined at its door with the service asked nothing. */
  {
    const B = teamAhead(), C2 = teamAhead(), D = desk("mr17a-" + hex(3));
    D.seat({ doors: [C2, B], own: [ownOf(B)] });
    const v = view(D), r = await press(D), j = D.peek("teamJoin ? { team: teamJoin.team, door: teamJoin.invite.relay.door, named: teamJoin.name === 'Ada' } : null");
    rows.none = { view: same(v, { own: [{ n: 0, team: "Claims Porto" }], doors: 1 }), said: same(r, { joined: "accepted" }), join: same(j, { team: B.id, door: true, named: true }), asked: asks(D).length === 0, after: same(view(D), { doors: 0 }) };
  }
  /* On another team: said with that team, moved by one ask, that team's catalog in use until the new one is here, then kept. */
  {
    const D = desk("mr17b-" + hex(3)), T = memberOf(D, teamOn(D)), B = teamAhead();
    D.seat({ doors: [B], own: [ownOf(B, T)] });
    const v = view(D), shown = D.peek("catalogFolder()");
    globalThis.__seatMoved = () => { D.seat({ doors: [B], move: [T, B], orders: { joining: Object.assign(joining(B, 0, T).joining, { invited: true }), off: [{ team: T.id, name: "Claims Lodz", at: NOW - 5000 }] }, own: [ownOf(B, T)] }); };
    D.peek("signinRenewNow = () => { const owed = globalThis.__st.held.joinKnock; globalThis.__owed = owed; globalThis.__seatMoved(); globalThis.__st.held = globalThis.__held = Object.assign({}, globalThis.__held, { joinKnock: owed }); signinMoveNow(); signinJoinKnockNow(); signinOrderNow(); return Promise.resolve('renewed'); }; 0");
    const r = await press(D), nonce = D.peek("teamJoin ? teamJoin.nonce : ''"), a = asks(D), again = await press(D), still = D.peek("teamJoin ? teamJoin.nonce : ''") === nonce && !!nonce, owed = D.peek("globalThis.__owed");
    const o = D.peek("joinView().order || null"), mv = moveNow(D);
    const waits = joinNow(D) === B.id && !!mv && mv.from === T.id && mv.move.team === B.id && pinned(D, T) && D.peek("catalogFolder()") === shown && shown === D.mirror(T.rt);
    admitInto(D, B, B.box);
    D.peek("teamStamp = ''; heedTeam(); moveSettle(" + JSON.stringify(B.id) + "); 0");
    const rec = (keptOn(D) || {})[T.cat.id];
    rows.other = { view: same(v, { own: [{ n: 0, team: "Claims Porto", leaves: { name: "Claims Lodz", leader: "Marta Lis" } }], doors: 0 }), said: same(r, { joined: "accepted" }),
      asked: a.length === 1 && /\/ask$/.test(a[0].url) && a[0].body.kind === "desk" && a[0].body.key === D.me.key && a[0].body.licence === licence && a[0].body.lead === person && a[0].body.team === B.id,
      once: same(again, { refused: "door" }) && asks(D).length === 1 && still, owed: same(owed, { team: B.id, lead: B.lead.pub }), waits, paid: D.peek("!globalThis.__st.held.joinKnock"),
      order: !!o && o.team === B.id && o.invited === true && !!o.from && o.from.team === T.id, moved: !pinned(D, T) && pinned(D, B) && !moveNow(D), kept: !!rec && !!rec.left && rec.left.team === T.id, after: view(D).own === undefined };
  }
  /* What the shell runs after every renewal, on the seat as it stands. */
  const renewed = D => D.peek("signinMoveNow(); signinJoinKnockNow(); signinOrderNow(); 0");
  /* Taken off that team, or never on it, with the order of their Join still standing: no renewal brings the desk there, the press does. */
  {
    const fresh = desk("mr17e-" + hex(3)), N = teamAhead(), D = desk("mr17f-" + hex(3)), T = memberOf(D, teamOn(D)), seat = (t, team) => ({ doors: [t], own: [ownOf(t)], orders: { joining: Object.assign(joining(t).joining, { invited: true, name: team || "Claims Porto" }), off: [] } });
    D.peek("teamRelayGone[" + JSON.stringify(T.id) + "] = true; 0");
    const row = {};
    for (const [name, X, t] of [["off", D, T], ["next", fresh, N]]) {
      const quiet = [];
      for (let i = 0; i < 2; i++) { X.seat(seat(t)); renewed(X); quiet.push(joinNow(X) === "" && !moveNow(X) && same(view(X), { own: [{ n: 0, team: "Claims Porto" }], doors: 0 })); }
      const r = await press(X), nonce = X.peek("teamJoin ? teamJoin.nonce : ''");
      renewed(X);
      row[name] = quiet.every(Boolean); row[name + "Pressed"] = same(r, { joined: "accepted" }) && joinNow(X) === t.id && X.peek("teamJoin.nonce") === nonce && asks(X).length === 0;
    }
    /* Let in and taken off before the desk heard of either: the press is spent, and offered again; one the relay has not taken yet stands. */
    const ends = (X, t) => { X.seat(seat(t)); X.peek("ownPressSpent(" + JSON.stringify(t.id) + "); 0"); return joinNow(X) === ""; };
    D.peek("teamJoin.invite.relay.inv = " + JSON.stringify(hex(16)) + "; 0");
    const spent = ends(D, T);
    D.peek("teamRelayGone[" + JSON.stringify(T.id) + "] = true; 0");
    row.spent = spent && same(view(D), { own: [{ n: 0, team: "Claims Porto" }], doors: 0 }) && !ends(fresh, N);
    /* The team's key a sign-in in the browser handed is kept, and joins nothing by itself either. */
    const K2 = desk("mr17k-" + hex(3)), Q = teamAhead();
    K2.seat(seat(Q));
    const took = K2.peek("teamKeyTake({ team: " + JSON.stringify(Q.id) + ", epoch: 1, key: Buffer.alloc(32, 7) })");
    row.key = took === false && joinNow(K2) === "" && K2.peek("newestEpoch(" + JSON.stringify(Q.id) + ")") === 1 && same(view(K2), { own: [{ n: 0, team: "Claims Porto" }], doors: 0 });
    /* A second computer of theirs, still on the team the first one's press left, moves by the order as before. */
    const W = desk("mr17g-" + hex(3)), F = memberOf(W, teamOn(W)), B = teamAhead();
    W.seat({ doors: [B], own: [ownOf(B)], orders: { joining: Object.assign(joining(B, 0, F).joining, { invited: true }), off: [{ team: F.id, name: "Claims Lodz", at: NOW - 5000 }] } });
    renewed(W);
    const mv = moveNow(W);
    rows.byPress = Object.assign(row, { second: joinNow(W) === B.id && !!mv && mv.from === F.id && pinned(W, F) });
  }
  /* On no team while the account is on someone else's elsewhere: it says so, and the press is the service's one move, which this desk joins by. */
  for (const [name, renews] of [["both", true], ["bothLater", false]]) {
    const D = desk("mr17h-" + hex(3)), T = teamAhead(), B = teamAhead(), was = { doors: [B], own: [ownOf(B, T)] };
    D.seat(was);
    const v = view(D);
    globalThis.__seatMoved = () => { if (renews) D.seat({ doors: [B], move: [T, B], orders: { joining: Object.assign(joining(B, 0, T).joining, { invited: true }), off: [{ team: T.id, name: "Claims Lodz", at: NOW - 5000 }] }, own: [ownOf(B)] }); };
    D.peek("signinRenewNow = () => { const owed = globalThis.__st.held.joinKnock; globalThis.__seatMoved(); globalThis.__st.held = globalThis.__held = Object.assign({}, globalThis.__held, owed ? { joinKnock: owed } : {}); if (" + renews + ") { signinMoveNow(); signinJoinKnockNow(); signinOrderNow(); } return Promise.resolve(''); }; 0");
    const r = await press(D), a = asks(D);
    rows[name] = { view: same(v, { own: [{ n: 0, team: "Claims Porto", leaves: { name: "Claims Lodz", leader: "Marta Lis" }, noteam: true }], doors: 0 }), said: same(r, { joined: "accepted" }),
      asked: a.length === 1 && a[0].body.team === B.id && a[0].body.lead === person, join: joinNow(D) === B.id && !moveNow(D), paid: D.peek("!globalThis.__st.held.joinKnock") };
  }
  /* The service not reached: said as that, nothing changed and the offer still there; an invitation's Join says the same. */
  {
    const D = desk("mr17i-" + hex(3)), T = memberOf(D, teamOn(D)), B = teamAhead();
    D.seat({ doors: [B], own: [ownOf(B, T)] });
    D.peek("signinIo = () => ({ serviceAsk: () => Promise.reject(new Error('offline')) }); 0");
    const r = await press(D);
    rows.offline = { said: same(r, { refused: "unreached" }), still: view(D).own.length === 1 && joinNow(D) === "" && !moveNow(D) && D.peek("!globalThis.__st.held.joinKnock") };
  }
  /* Said on no other desk, and a refusal changes nothing. */
  {
    const off = {};
    const on = (name, over, wrong) => { const D = desk("mr17c-" + hex(3)), T = memberOf(D, teamOn(D)), B = teamAhead(); D.seat(Object.assign({ doors: [B], own: [ownOf(B, T)] }, over ? over(D, T, B) : {})); if (wrong) wrong(D, T, B); off[name] = view(D).own === undefined && joinNow(D) === ""; return { D, T, B }; };
    on("elsewhere", (D, T, B) => ({ own: [ownOf(B, teamAhead())] }));
    on("unsaid", (D, T, B) => ({ own: [ownOf(B)] }));
    on("key", (D, T, B) => ({ own: [ownOf(B, T, { key: hex(32) })] }));
    on("nodoor", () => ({ doors: [] }));
    on("two", null, D => { memberOf(D, teamOn(D)); });
    on("already", (D, T) => ({ doors: [T], own: [ownOf(T)] }));
    on("order", (D, T, B) => ({ orders: joining(teamAhead()) }));
    const W = on("refused").D;
    off.refused = view(W).own.length === 1;
    W.peek("globalThis.__says = { status: 404, body: { ok: false, reason: 'no-seat' } }; globalThis.__renews = 0; signinRenewNow = () => { globalThis.__renews++; return Promise.resolve(''); }; 0");
    const r = await press(W);
    rows.off = Object.assign(off, { no: same(r, { refused: "join" }) && W.peek("globalThis.__renews") === 0 && joinNow(W) === "" && !moveNow(W) && W.peek("!globalThis.__st.held.joinKnock") && view(W).own.length === 1, place: same(await press(W, 3), { refused: "door" }) });
  }
  /* Taken off a team whose leader has another key since: its door is taken where the account leads the team or the person's accepted Join names that
     key, and the pin is then the door's; never while the pin stands, nor where neither names it. */
  {
    const key = {}, at = (how, gone) => { const D = desk("mr17e-" + hex(3)), T = memberOf(D, teamOn(D)), B = Object.assign(teamAhead(), { id: T.id, rt: T.rt }); if (gone !== false) D.peek("teamRelayGone[" + JSON.stringify(T.id) + "] = true; 0");
      D.seat(Object.assign({ doors: [B] }, how(B))); return { D, T, B, pin: () => D.peek("teamPins[" + JSON.stringify(T.id) + "].public") }; };
    const owes = (x, lead) => { x.D.peek("globalThis.__st.held = globalThis.__held = Object.assign({}, globalThis.__held, { joinKnock: { team: " + JSON.stringify(x.T.id) + ", lead: " + JSON.stringify(lead) + " } }); 0"); return x.D.peek("signinJoinKnockNow()"); };
    const lead = at(B => ({ own: [ownOf(B)] })), before = view(lead.D), r = await press(lead.D);
    key.own = same(before.own, [{ n: 0, team: "Claims Porto" }]) && same(r, { joined: "accepted" }) && joinNow(lead.D) === lead.T.id && lead.pin() === lead.B.lead.pub;
    const inv = at(() => ({})), hidden = view(inv.D).doors === 0, knocked = owes(inv, inv.B.lead.pub);
    key.join = hidden && knocked === true && joinNow(inv.D) === inv.T.id && inv.pin() === inv.B.lead.pub && inv.D.peek("!globalThis.__st.held.joinKnock");
    const other = at(() => ({}));
    key.other = owes(other, hex(32)) === false && joinNow(other.D) === "" && other.pin() === other.T.lead.pub;
    const on = at(B => ({ own: [ownOf(B)] }), false);
    key.stands = view(on.D).own === undefined && owes(on, on.B.lead.pub) === false && joinNow(on.D) === "" && on.pin() === on.T.lead.pub;
    rows.key = key;
  }
  /* The answer read field by field, kept with the seat and its file, and gone with an answer that names none. */
  {
    const D = loadDesk("mr17d-" + hex(3), src), B = teamAhead(), T = teamAhead(), cert = K.certFor(D.me.key, hex(16), NOW - 60000, DAY), body = { ok: true, code: "ABCDEFGH01234567", certificate: cert };
    const answer = b => D.peek("signinAnswer({ status: 200, bytes: Buffer.from(" + JSON.stringify(JSON.stringify(b)) + ") }, " + JSON.stringify(D.me.key) + ", true)");
    const settle = (held, ans) => D.peek("signinSettle(" + JSON.stringify(held) + ", " + JSON.stringify(ans) + ", " + NOW + ", " + NOW + ", 0)");
    const own = [ownOf(B, T)], a = answer(Object.assign({ own: [Object.assign({ more: 1 }, own[0]), ownOf(B, null, { team: "x" }), ownOf(B, null, { key: "" }), null] }, body)), h = settle({ provider: "google", seed: hex(32), cert: null }, a);
    const file = D.peek("signinFileRead(signinFileText(" + JSON.stringify({ held: h }) + "), true).held");
    rows.read = { read: same(a.own, own), kept: same(h.own, own), file: !!file && same(file.own, own), gone: settle(h, answer(body)).own === undefined, unreached: same(settle(h, { ok: false, reason: "unreached" }).own, own),
      none: settle(h, { ok: true, code: body.code, cert: null, doors: [] }).own === undefined, bad: ["x", {}, 1].every(x => answer(Object.assign({ own: x }, body)).own === undefined) };
  }
  return { ok: Object.values(rows).every(r => Object.values(r).every(x => x === true)), detail: brief(rows) };
}

const CASES = {
  mr1: [leaveRun, "a settle lets go only teams really gone: forgetLead keeping the team left keeps the move; policy naming the old lead after the take holds the move and lets the new team go; policy unread waits with both kept; policy naming the new lead keeps a superseded team of that lead and the settle completes"],
  mr2: [secondRun, "a second order before the first settles, chained or corrected, shows the team shown before and lets go every team it superseded once the last new team's catalog has come"],
  mr3: [staleRun, "a join not yet done elsewhere does not hold a move: it is taken, and the join's team goes with the team left at the settle; the move's own join turned away is said to the page"],
  mr5: [answerRun, "an answer sealed to the old lead's box by the shell's own writeAnswer keeps its text apart from the history while its team stands, the settle owes it to the new team as it is, ask and team the old ones, and the text goes once the team is left and once resent"],
  mr6: [endedRun, "the team ended on its relay renews the sign-in once, at an instant drawn inside the minute and at most hourly; a renewal that fails leaves the daily path as it was, shows nothing new, and the next renewal still takes the move"],
  mr7: [capRun, "orders chained past the bound before any settles keep the newest sixteen teams to let go, and a restart still holds the move"],
  mr8: [sealedRun, "a real admission into the new team, its team file and catalog sealed and the join left to the shell, finishes the join, keeps the key, opens the catalog and settles"],
  mr9: [memberRun, "a desk already admitted to the new team takes a move into it without a join left waiting: the channel follows the new team as a member's, the settle completes, and the copy it owes is written"],
  mr4: [restartRun, "a working copy the settle owes the new team and cannot write yet is still owed after a restart, its text read back from the history"],
  mr10: [keptRun, "the catalog of a team a move leaves is kept on the desk's own list, readable after a restart; where it cannot be kept the team is not left, and the next try leaves it; taken off and added to another team, on the old roster or not, the desk goes the same way, and added back it stays or asks again"],
  mr11: [addRun, "an order with no move joins the team it names and no other, none with no door for it, none the person left since, and none beside a team the desk is on; the person's own request elsewhere is taken back first, and one at the team itself becomes the order's, theirs again once it is gone"],
  mr12: [goneRun, "the order gone, an add stops asking and a move ends on the team it was leaving, whose catalog still opens; a join the person pressed stands"],
  mr13: [arriveRun, "let in by an order, the team's catalog is handed to the page to take at a gap, again after a restart, and no more once taken"],
  mr14: [ordersReadRun, "orders are read field by field, kept with the seat and its file, and replaced only by an answer with a certificate"],
  mr15: [offRun, "taken off with no new team, the catalog in use, the pin and the keys stand across a restart, and the row says the desk is off"],
  mr16: [doorLeaveRun, "a team left at the door the person asked at is kept on the list first, and not left where it cannot be"],
  mr18: [ownLeaveRun, "a team left by hand keeps its catalog on the desk's own list before its keys go, readable after a restart, and is not left where the catalog cannot be kept"],
  mr21: [leaveToldRun, "a team left by hand is told to the licence service once, by the computer's own key with the team and the time alone, at once or when it can be reached, a restart, a sign out or a Reset between; its door is not offered meanwhile; a team joined again first, one this account leads, and a desk nobody signed in on tell nothing; and it is not left where the word cannot be kept"],
  mr22: [leftElsewhereRun, "a team the person left on another of their computers is let go here at the next answer, its catalogs kept first and not before they are, never one joined since nor one an administrator took them off; and a team they left is asked for again by one press, which waits for its leader and changes nothing"],
  mr20: [inUseLeaveRun, "a team left by hand keeps the catalog in use its leader signed, though its folder no longer gives it, and none another leader signed"],
  mr19: [doorNamedRun, "a team this desk left is named again at its door, by its own name and its lead's, and for that lead's key alone"],
  mr17: [ownRun, "someone who leads a team is offered it by place on a desk of theirs on no team, joined at its door, and on one on another team, moved by one ask with that team's catalog in use until theirs is here; under a key its leader made since this desk was taken off, its door is taken there and at the person's accepted Join, and nowhere else; on no team while the account is on another's, it says so and the press is that one move; taken off it, or on a next computer, no renewal joins it without a press, while a computer on the team left still moves; the service not reached is said as that; offered on no other desk, a refusal changing nothing"],
};
const results = {};
for (const [id, [fn, line]] of Object.entries(CASES)) {
  let r;
  try { r = await fn(null); } catch (e) { r = { ok: false, detail: "threw " + (e && e.stack ? e.stack.split("\n").slice(0, 3).join(" ") : e) }; }
  results[id] = r.ok === true;
  check(r.ok === true, id + " " + line + ": " + r.detail);
}
/* ---- the plants ---------------------------------------------------------------------------------------------------------------- */
const PLANTED = [
  ["mr1", "  if (leaves.some(x => !!teamPins[x] && !policyKeeps(x))) return false; /* plant:move-left-gone */", "", "a settle whose leave forgetLead kept still ends the move"],
  ["mr1", "  if (p.lead && p.lead !== t.move.lead) return moveHeldBack(t); /* plant:move-policy-after */", "", "policy naming the old lead after the take neither holds the move nor lets the new team go"],
  ["mr3", "  const joined = teamJoin && teamJoin.invite && teamJoin.invite.pinned === true ? [String(teamJoin.team)] : []; /* plant:move-join-superseded */",
    "  const joined = [];", "the team of a join a move superseded is never let go"],
  ["mr3", "    typeof moveTurned === \"function\" && moveTurned() ? { moveHeld: \"turned\" } : {}); /* plant:move-turned-view */", "    {});",
    "a move whose own join was turned away says nothing to the page"],
  ["mr2", "    .filter((x, i, a) => SEALED_TEAM_RE.test(x) && x !== m.team && x !== from && a.lastIndexOf(x) === i); /* plant:move-also */",
    "    .filter(() => false);", "a superseded move's teams are never let go"],
  ["mr5", "  if (toLead) answerKeepPut(\"team-\" + seal.team, inner); else answerKeepDrop(\"team-\" + seal.team); /* plant:answer-kept */", "", "an answer sealed to the old lead's box keeps no text, so a move cannot resend it"],
  ["mr5", "  answerKeepDrop(\"team-\" + team); /* plant:answer-left */", "", "a team left keeps the text of the answer given there"],
  ["mr5", "    if (o.kind === \"answer\" && !(r && r.held)) answerKeepDrop(\"owed-\" + o.sha); /* plant:answer-resent */", "", "an answer resent keeps its text"],
  ["mr1", "    if (held) row.moveHeld = held; /* plant:move-held-row */", "", "the team's row never says policy holds the move"],
  ["mr6", "  if (v && v.step === \"ended\") signinTeamEnded(); /* plant:ended-renews */", "", "the team ended on its relay renews nothing until the daily renewal"],
  ["mr6", "  if (signinEndedAt && now >= signinEndedAt && now - signinEndedAt < SIGNIN_ENDED_GAP_MS) return false; /* plant:ended-gap */", "",
    "the team ended renews at every telling, however often"],
  ["mr6", "  wait = Math.floor(Math.random() * SIGNIN_ENDED_SPREAD_MS); /* plant:ended-spread */", "", "every desk of an ended team renews at the same instant"],
  ["mr3", "  return \"take\"; /* plant:move-join-gives-way */", "  if (teamJoin) return \"wait\";\n  return \"take\";", "a join not yet done holds the move again"],
  ["mr4", "  if (e && HISTORY_SHA_RE.test(String(e.sha))) moveOwed.push({ to: to, kind: kind, stem: stem, sha: e.sha }); /* plant:move-owed-kept */",
    "  if (false) moveOwed.push(null);", "an owed copy is held in memory alone, so a restart forgets it"],
  ["mr1", "  const policyKeeps = x => !!p.lead && !!teamPins[x] && teamPins[x].public === p.lead; /* plant:move-policy-keeps */",
    "  const policyKeeps = () => false;", "a team machine policy keeps for the new lead holds the settle for ever"],
  ["mr7", "  also = also.slice(-MOVE_ALSO_MAX); /* plant:move-also-cap */", "", "a move chained past the bound is dropped whole at a restart"],
  ["mr8", "  const root = here ? relayMirrorOf(here.rt) : catalogFolder(); /* plant:heed-relay-mirror */", "  const root = catalogFolder();",
    "the team file heeded while a move shows the team left is the team left's, so the admission is never read"],
  ["mr9", "    && roster.desks.indexOf(me.id) >= 0; /* plant:move-member */", "    && false;", "a desk the new team already admitted is left joining it for ever"],
  ["mr4", "    if (r && r.held) { heldBranch.delete(o.stem); left.push(o); } /* plant:move-owed-held */", "", "a write the folder holds back is no longer owed"],
  ["mr2", "  const shown = t && (t.shows || t.from); /* plant:move-shows */", "  const shown = t && t.from;", "a chained order shows the empty mirror of the team it leaves"],
  ["mr21", "    if (teamPins[w.team] && deskBranch && x.desk === deskBranch.sign.pub) { told.push(w); continue; } /* plant:leave-rejoined */", "", "a team joined again before the word went is left again by it"],
  ["mr21", " && !!signinState().held /* plant:leave-signed-in */", "", "a computer nobody is signed in on takes its last account off the team everywhere"],
  ["mr21", "!w.waits || on", "!w.waits", "a Join is asked while a word kept for a sign-in is still owed"],
  ["mr21", "return { refused: \"unreached\" }; /* plant:join-leaves-first */", "{ } /* plant:join-leaves-first */", "a Join is asked while the word of an earlier leaving is still owed"],
  ["mr22", "  if (typeof leftElsewhere === \"function\") leftElsewhere(); /* plant:left-elsewhere */", "", "a team left on another computer goes on here"],
  ["mr22", " && held.offDone[off.team] >= off.at; } /* plant:left-since */", " && false; } /* plant:left-since */", "a team joined since is let go again"],
  ["mr21", " && !signinLeads(signinState().held, team); /* plant:leave-leader */", ";", "a leader's own computer tells the service that they left their team"],
  ["mr21", "    if (typeof teamLeftWaits === \"function\" && teamLeftWaits(d.team, held)) return null; /* plant:leave-door */", "", "the door of a team just left is offered at once"],
  ["mr17", "    else if (d && !signinLeads(held, team)) signinDoorJoin(d.n); /* plant:order-own-press */", "    else if (d) signinDoorJoin(d.n);", "a leader's computer they took off their own team joins it again at the next renewal"],
  ["mr17", " && !signinLeads(held, k.team); /* plant:team-key-one */", ";", "a leader's next computer joins their own team by itself at its sign-in"],
  ["mr17", "{ refused: said === \"stale\" || said === \"unreached\" || ", "{ refused: said === \"stale\" || ", "a Join pressed with the service not reached is told as a team no longer offered"],
];
for (const [id, from, to, what] of PLANTED) {
  const line = "p " + id + " " + what + " turns " + id + " red";
  if (PLANTS_OFF) { console.log("  skip " + line); continue; }
  if (SRC.split(from).length !== 2) { check(false, line + ": plant anchor not in the shell once"); continue; }
  /* A plant whose text no longer parses proves nothing: it is a failure, never a red. */
  const planted = SRC.replace(from, () => to);
  let parses = true;
  try { new Function("require", "__dirname", "__filename", "module", "exports", "console", shellMain(planted + "\nreturn 0;")); } catch (e) { parses = !(e instanceof SyntaxError); }
  if (!parses) { check(false, line + ": the planted shell does not parse"); continue; }
  let r;
  try { r = await CASES[id][0](planted); } catch (e) { r = { ok: false }; }
  check(results[id] === true && r.ok !== true, line);
}
check(regStand.held(), "no reg call reached the machine: " + regStand.said());
try { fs.rmSync(LAB, { recursive: true, force: true }); } catch { /* a handle still open; the temp folder keeps it */ }
const expectedAll = EXPECTED + 1;
if (asserted !== expectedAll) { failed++; console.log("  FAIL ran " + asserted + " checks, expected " + expectedAll); }
console.log((failed ? "FAIL" : "ok") + " desk-move-real: " + (asserted - failed) + "/" + asserted + " checks");
process.exit(Math.min(failed, 63));
