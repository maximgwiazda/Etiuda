/* No sign-in code on any desk screen, and a lead's invitation by address waiting with one Join (board 1017, the desk side).
 *
 *     node tests/desk-join-invited.mjs        exit code is the number of failed checks, capped at 63
 *
 * THE CLAIMS. (dji1) No desk screen holds the sign-in code: the door panel, Account and the full door, drawn by the built page over a
 * stubbed view that carries one, and the preload hands the page no code at all. (dji2) The signin/desk answer's `invited` is read and
 * kept whole by the shell, handed to the page by place with no pseudonym or licence reference, and drawn as one row per invitation,
 * who invites and to which team, with one Join, in the panel, Account, the full door and a blue bubble from the account button.
 * (dji3) Join sends the licence service's existing ask, signed by the desk key over the service's own bytes (kind desk, the lead's
 * person, the team), through the service's door, and reads its answer. (dji4) A Join answered "waiting" (an invitation the provider
 * does not vouch) leaves the desk in the drawn waiting state with the copywriter's line for it. (dji5) A refused Join is said in one
 * line. (dji6) Buy's handoff to the order page is unchanged in shape: the fragment the shell builds from its own view. (dji7) No
 * paste field outside the empty desk: Settings, the Library and the Menu draw no Join a team, and no request card offers the paste.
 * (dji9) A Join left waiting owes a knock at its team's door: the renewal that brings the seat and that door knocks it once, as an
 * accepted Join does. (dji10) A seat with no door for that team knocks nothing and keeps what is owed. (dji11) No renewal after knocks again.
 * (dji15) The knock is owed at the inviting lead's own door, by team and key: another lead's door under the same team id is not knocked,
 * and an invitation naming no key owes no knock.
 * (dji20) A lead's Accept that waits for this person's press (the service's `offered`) is kept by the shell, handed by place marked offered,
 * and ended once the desk's clock reaches its end; its Join is the invitation's ask. (dji21) Such a Join answered "waiting" is a request again:
 * the row goes, nothing is owed, and the page is told; one refused is told as ended. (dji22) The page draws it with its own line and a Join,
 * and once ended, that it ended and no Join. (dji23) Those two answers are said in one line each. (dji24) Its confirm names the acceptance.
 * (dji25) One passed to the owner says its Join sends the request to the owner, headed as a request, and once pressed that it now waits
 * there; one on no team names none; neither puts a
 * stand-in where the team would be, English and Polish; the heading follows the rows. (dji26) An offered Join not reached says so plainly.
 * (dji28) Someone on another team of the licence is told which team the Join takes them off, on the row and on the confirm, in whole
 * sentences where a name is not kept, English and Polish; nobody else is. (dji29) Where the Join moved the person, the order brings the
 * desk there and no knock is owed; the order keeps that an invitation made it. (dji30) A team the account leads itself, offered on a desk of its
 * own, is drawn in the invitation's row with its Join and its own words: in the panel, the bubble and Account on a desk with no team, in Account
 * alone, with what the Join takes the desk off, on a desk on another team. (dji31) Its Join asks the shell at once, by place, with no confirm.
 * (dji32) A Join refused as cannot-join has a sentence of its own, English and Polish, and any other refusal keeps the general one.
 * (dji34) A team the account left is said in Account, asked for again by one press, or that the request waits.
 * (dji33) A knock still owed goes unpaid once this desk is on that team by any way, or a later join, move or order takes the person elsewhere.
 *
 * THE SHELL'S HALF IS SLICED from shell/main.js, as tests/desk-buy.mjs slices it; the page's half is imported, and drawn again by the
 * built page (engine/etiuda.html) in headless Chrome for dji1 and the bubble. No window, no provider, no service reached.
 *
 * EVERY GUARD IS SHOWN RED (dji-plants): the line carrying its plant tag is put in another form in memory and the same case is read
 * again; nothing on disk is touched. Skipped under ETIUDA_PLANTS=off.
 */
process.removeAllListeners("warning");
process.on("warning", () => {});

import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { createRequire } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";
import { shellText, fileOf } from "./shell-code.cjs";

const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const MAIN = shellText(ROOT);
const PRELOAD = fs.readFileSync(path.join(ROOT, "shell", "preload.js"), "utf8");
const DIR = pathToFileURL(path.join(ROOT, "src", "modules")).href + "/";
const SIGNIN = fs.readFileSync(path.join(ROOT, "src", "modules", "signin.js"), "utf8");
const SETTINGS = fs.readFileSync(path.join(ROOT, "src", "modules", "settings.js"), "utf8");
const TEAMJOIN = fs.readFileSync(path.join(ROOT, "src", "modules", "team-join.js"), "utf8");
const MANAGE = fs.readFileSync(path.join(ROOT, "src", "modules", "manage.js"), "utf8");
const MENUS = fs.readFileSync(path.join(ROOT, "src", "modules", "header-menus.js"), "utf8");
const TEMPLATE = fs.readFileSync(path.join(ROOT, "src", "template.html"), "utf8");
const PLANTS_OFF = process.env.ETIUDA_PLANTS === "off";
const SHELL_PLANTS = 43, PAGE_PLANTS = 36;
const EXPECTED = 37 + (PLANTS_OFF ? 0 : SHELL_PLANTS + PAGE_PLANTS);

let asserted = 0, failed = 0;
function check(ok, line) {
  asserted++;
  if (ok) console.log("  ok   " + line);
  else { failed++; console.log("  FAIL " + line); }
}

/* ---- the stand-ins: illustrations, of the service's shapes ---------------------------------------------------------------- */
const CODE = "7K3MQ9TV2XRBHN4W", CODE_FOURS = "7K3M Q9TV 2XRB HN4W";
const LICENCE = "0123456789abcdef0123456789abcdef", LEAD_P = "ab".repeat(32), TEAM = "t-0123456789abcdef", LEAD_KEY = "ef".repeat(32);
const NOW = 1_800_000_000_000, UNTIL = NOW + 30 * 86400000;
const ANSWER_INVITED = [
  { licence: LICENCE, lead: { person: LEAD_P, name: "Ada", key: LEAD_KEY }, team: TEAM, label: "Front desk", until: UNTIL },
  { licence: "f".repeat(32), lead: { person: "cd".repeat(32), name: "Bruno", admin: true }, team: null, label: null, until: UNTIL, confirm: true },
];
/* The page's view of the same two, as the shell hands it. */
/* The team's id rides beside its name, so a Join made from the confirm is told for its team (an invitation naming none hands ""). */
const PAGE_INVITED = [{ n: 0, lead: "Ada", team: "Front desk", id: TEAM, until: UNTIL }, { n: 1, lead: "Bruno", team: "", id: "", until: UNTIL, confirm: true }];
/* A lead's Accept waiting for the person's press, as the service lists it beside the invitations, and the page's view of it. */
const OFFER_TEAM = "t-00112233445566ff", OFFER_KEY = "7b".repeat(32), OFFER_P = "9a".repeat(32);
const ANSWER_OFFERED = { licence: "e".repeat(32), lead: { person: OFFER_P, name: "Cleo", key: OFFER_KEY }, team: OFFER_TEAM, label: "Back office", until: UNTIL, offered: true };
const PAGE_OFFERED = [{ n: 0, lead: "Cleo", team: "Back office", id: OFFER_TEAM, until: UNTIL, offered: true }, { n: 1, lead: "Ada", team: "Front desk", id: TEAM, until: UNTIL }];
const PAGE_ENDED = [Object.assign({}, PAGE_OFFERED[0], { ended: true })];
/* An Accept passed to the owner (its lead or its team's door gone), named under the owner with no team; and one accepted onto no team. */
const ANSWER_PASSED = { licence: "d".repeat(32), lead: { person: "8c".repeat(32), name: "Olga", admin: true }, team: null, label: null, until: UNTIL, offered: true, passed: true };
const PAGE_PASSED = [{ n: 0, lead: "Olga", team: "", id: "", until: UNTIL, offered: true, passed: true }];
const PAGE_TEAMLESS = [{ n: 0, lead: "Cleo", team: "", id: "", until: UNTIL, offered: true }];
const has = (h, s) => String(h).indexOf(s) >= 0;
const codeFree = h => !has(h, CODE) && !has(h, CODE_FOURS);
const words = h => String(h).replace(/<[^>]*>/g, " ").replace(/&#39;/g, "'").replace(/&amp;/g, "&").replace(/\s+/g, " ");

/* ---- the shell's slices --------------------------------------------------------------------------------------------------- */
function once(src, a) {
  const at = src.indexOf(a);
  if (at < 0 || src.indexOf(a, at + 1) >= 0) throw new Error("not in shell/main.js once: " + a.slice(0, 60));
  return at;
}
/* A slice is cut from the one file of the shell's code that holds it (tests/shell-code.cjs). */
const lineOf = start => { const src = fileOf(MAIN, "\n" + start), at = once(src, "\n" + start) + 1; return src.slice(at, src.indexOf("\n", at)); };
const fnOf = start => { const src = fileOf(MAIN, "\n" + start), at = once(src, "\n" + start) + 1; return src.slice(at, src.indexOf("\n}", at) + 2); };
let SHELL = "", sliced = "";
try {
  SHELL = [lineOf("const SIGNIN_HOLDING_ON ="), lineOf("const SIGNIN_INVITED_MAX ="), fnOf("function signinInvitedOf("), lineOf("const signinInvitedWords ="),
    fnOf("function signinInvitedView("), fnOf("function signinJoinWaitKept("), lineOf("const SIGNIN_ASK_LINE ="), fnOf("function signinJoinBytes("),
    fnOf("function signinJoinBody("), fnOf("function signinJoinOf("), fnOf("function signinJoinSettle("),
    fnOf("function signinOfferedView("), fnOf("function signinOfferSettle("), fnOf("function signinOfferSaid("),
    lineOf("let SIGNIN_SERVICE ="), lineOf("let SIGNOUT_SERVICE ="), lineOf("function storeServiceAt("), fnOf("async function signinServiceAsk("),
    lineOf("const SIGNIN_BODY_MAX ="), fnOf("function orderAddress("), lineOf("const ORDER_PAGE_SHAPE ="), lineOf("const ORDER_ORIGIN_SHAPE ="), lineOf("const ORDER_PATHS ="),
    fnOf("function orderPageFor("), fnOf("function buyAddress(")].join("\n");
} catch (e) { sliced = e.message; }
/* The renewal's half (dji9 to dji11): the seat's settle and the knock a waiting Join owes, sliced apart so the checks above stand alone. */
let KNOCK = "", knockSliced = "";
try {
  KNOCK = [lineOf("const SIGNIN_ASKED_MAX ="), lineOf("const SIGNIN_CONFIRM_MS ="), fnOf("function signinAskedOf("), lineOf("const signinAskedWords ="), fnOf("function signinWordsOf("),
    fnOf("function signinSettleSeat("), fnOf("function signinConfirmedOf("), fnOf("function signinConfirmKnock("), fnOf("function signinKnockOwed("), fnOf("function signinKnockGone("), fnOf("function signinLeads("), fnOf("function signinJoinKnockOf("),
    fnOf("function signinJoinKnockNow(")].join("\n");
} catch (e) { knockSliced = e.message; }
const RENEW_NOW = (() => { try { return fnOf("async function signinRenewNow("); } catch { return ""; } })();
/* Where the shell uses the offered row's helpers (dji20, dji21): the Join and the page's view, each read by its own text. */
const WIRE = { join: (() => { try { return fnOf("async function signinJoinNow("); } catch { return ""; } })(),
  view: (() => { try { return lineOf("  if (signedIn && held && Array.isArray(held.invited) && held.invited.length) view.invited ="); } catch { return ""; } })() };
let SHELL_SWAP = null, RENEW_SWAP = null, WIRE_SWAP = null;
const wired = k => (WIRE_SWAP && WIRE_SWAP[0] === k ? WIRE[k].replace(WIRE_SWAP[1], WIRE_SWAP[2]) : WIRE[k]);
function shellOf(view, io) {
  let text = SHELL + (KNOCK ? "\n" + KNOCK : "");
  if (SHELL_SWAP) {
    if (text.split(SHELL_SWAP[0]).length !== 2) throw new Error("plant anchor not in the slice once: " + SHELL_SWAP[0]);
    text = text.replace(SHELL_SWAP[0], SHELL_SWAP[1]);
  }
  const posted = [];
  const env = { Buffer, signinPost: (f, url, bytes) => { posted.push({ url, body: JSON.parse(bytes.toString("utf8")) }); return Promise.resolve({ status: 200, bytes: Buffer.from("{}") }); },
    signinView: () => view || {}, buyManaged: () => false, ORDER_PAGE: "https://etiuda.dev", shellWords: () => ({ lang: "en" }),
    /* The knock's world, an illustration: every door of a standing certificate is offered, so only the owed knock's own mark stops a second one. */
    signinState: () => io, signinSave: () => { if (io) io.saved++; }, signinDoorsShown: h => (h && h.cert ? (h.doors || []).map((d, n) => ({ n })) : []),
    signinDoorJoin: n => { if (io) io.joins.push(n); }, teamPinStands: t => !!io && (io.on || []).includes(t), teamJoin: io && io.join ? { team: io.join } : null, sendJoin: () => { if (io) io.told++; }, theWindow: null };
  const names = Object.keys(env);
  const api = new Function(...names, text + "\nreturn { signinInvitedOf, signinInvitedWords, signinInvitedView, signinJoinWaitKept, signinJoinBytes, signinJoinBody, signinJoinOf,"
    + " signinJoinSettle, signinOfferedView, signinOfferSettle, signinOfferSaid, signinServiceAsk, storeServiceAt, orderAddress, buyAddress" + (KNOCK ? ", signinSettleSeat, signinConfirmedOf, signinJoinKnockOf, signinJoinKnockNow, signinKnockGone" : "") + " };")(...names.map(n => env[n]));
  return Object.assign(api, { posted });
}
const keys = crypto.generateKeyPairSync("ed25519");
const DESK = keys.publicKey.export({ format: "der", type: "spki" }).subarray(-32).toString("hex");
const sign = bytes => crypto.sign(null, bytes, keys.privateKey).toString("hex");
const verify = (bytes, sig) => crypto.verify(null, bytes, keys.publicKey, Buffer.from(sig, "hex"));
const res = (status, obj) => ({ status, bytes: Buffer.from(JSON.stringify(obj)) });

const CASES = {};
/* dji2, the shell's half: `invited` read whole (a bad row dropped, never mended), carried by the answer's words, and handed to the page
   by place with the lead's name and the team's name only. */
CASES.shellInvited = () => {
  const S = shellOf();
  const bad = [{ licence: "xyz", lead: { person: LEAD_P, name: "X" }, team: null, label: null, until: UNTIL },
    { licence: LICENCE, lead: { person: "nothex", name: "X" }, team: null, label: null, until: UNTIL },
    { licence: LICENCE, lead: { person: LEAD_P, name: "X" }, team: "team-1", label: null, until: UNTIL },
    { licence: LICENCE, lead: { person: LEAD_P, name: "<b>X" }, team: null, label: null, until: UNTIL }];
  const read = S.signinInvitedOf(ANSWER_INVITED.concat(bad));
  const view = S.signinInvitedView(read);
  const badKey = S.signinInvitedOf([Object.assign({}, ANSWER_INVITED[0], { lead: { person: LEAD_P, name: "Ada", key: "EF".repeat(32) } })]);
  const bare = S.signinInvitedView(S.signinInvitedOf([Object.assign({}, ANSWER_INVITED[0], { label: null })]))[0];
  return bare.team === "" && bare.id === TEAM && read.length === 3 && read[0].licence === LICENCE && read[0].lead.person === LEAD_P && read[1].confirm === true && read[0].confirm === undefined
    && read[0].lead.key === LEAD_KEY && !("key" in read[1].lead) && badKey.length === 1 && !("key" in badKey[0].lead) && !has(JSON.stringify(view), LEAD_KEY)
    && read[2].lead.name === "" && S.signinInvitedOf("x").length === 0 && S.signinInvitedOf(null).length === 0
    && JSON.stringify(S.signinInvitedWords(read)) === JSON.stringify({ invited: read }) && JSON.stringify(S.signinInvitedWords([])) === "{}"
    && JSON.stringify(view.slice(0, 2)) === JSON.stringify(PAGE_INVITED) && !has(JSON.stringify(view), LEAD_P) && !has(JSON.stringify(view), LICENCE);
};
/* dji3: Join's body is the ask route's, signed by the desk key over the service's bytes (requests.mjs askBytes: the line, then kind,
   key, licence, lead, team or "-", t); the door takes the ask route beside its four; each answer read as the service gives it. */
CASES.join = async () => {
  const S = shellOf(), inv = S.signinInvitedOf(ANSWER_INVITED);
  const b = S.signinJoinBody(inv[0], DESK, NOW, sign), b2 = S.signinJoinBody(inv[1], DESK, NOW, sign);
  const bytes = Buffer.from(["etiuda-licence-ask", "desk", DESK, LICENCE, LEAD_P, TEAM, String(NOW)].join("\n"), "utf8");
  const bytes2 = Buffer.from(["etiuda-licence-ask", "desk", DESK, "f".repeat(32), "cd".repeat(32), "-", String(NOW)].join("\n"), "utf8");
  let sent = false;
  try { await S.signinServiceAsk(null, S.storeServiceAt("ask"), b); sent = true; } catch { sent = false; }
  let other = false;
  try { await S.signinServiceAsk(null, S.storeServiceAt("ask/refuse"), b); other = true; } catch { other = false; }
  const said = [S.signinJoinOf(res(200, { ok: true, state: "accepted" })), S.signinJoinOf(res(200, { ok: true, state: "waiting", until: UNTIL })),
    S.signinJoinOf(res(404, { ok: false, reason: "no-seat" })), S.signinJoinOf(res(409, { ok: false, reason: "full" })), S.signinJoinOf(null), S.signinJoinOf(res(403, { ok: false, reason: "stale" })), S.signinJoinOf(res(403, { ok: false, reason: "signin" }))];
  return !!b && Object.keys(b).join() === "kind,key,licence,lead,team,t,sig" && b.kind === "desk" && b.key === DESK && b.licence === LICENCE && b.lead === LEAD_P && b.team === TEAM && b.t === NOW
    && verify(bytes, b.sig) && !!b2 && Object.keys(b2).join() === "kind,key,licence,lead,t,sig" && verify(bytes2, b2.sig)
    && S.signinJoinBody(inv[0], "nothex", NOW, sign) === null && S.signinJoinBody(inv[0], DESK, NOW, () => "") === null
    && sent && !other && S.posted.length === 1 && S.posted[0].url === "https://etiuda.dev/licence/v1/ask" && JSON.stringify(S.posted[0].body) === JSON.stringify(b)
    /* 409 "full" keeps the invitation and says so truthfully (was: "refused"); 403 "stale" is its own reason, kept too. */
    && said.join() === "accepted,waiting,refused,full,unreached,stale,signin"; /* 403 "signin" (a freed seat) is its own state, kept too */
};
/* dji4, the shell's half: a Join answered "waiting" takes the invitation off the list and keeps whom it waits on, beside the leads the
   answer named; one answered "accepted" or refused takes it off and waits on nobody; one unreached, stale or full keeps the list as it was. The wait is
   kept across an answer only while that answer still names the lead. */
CASES.settle = () => {
  const S = shellOf(), inv = S.signinInvitedOf(ANSWER_INVITED), held = { invited: inv, asked: [] };
  const w = S.signinJoinSettle(held, 1, "waiting"), a = S.signinJoinSettle(held, 0, "accepted"), r = S.signinJoinSettle(held, 0, "refused"), u = S.signinJoinSettle(held, 0, "unreached");
  const c = S.signinJoinSettle(held, 0, "stale"), f = S.signinJoinSettle(held, 0, "full");
  const g = S.signinJoinSettle(held, 0, "signin");
  return w.invited.length === 1 && w.invited[0].licence === LICENCE && w.joinWait === "Bruno" && w.asked.join() === "Bruno"
    && a.invited.length === 1 && a.invited[0].lead.name === "Bruno" && !a.joinWait && r.invited.length === 1 && !r.joinWait
    && u.invited.length === 2 && c.invited.length === 2 && f.invited.length === 2 && g.invited.length === 2 && !g.joinWait && held.invited.length === 2
    && S.signinJoinWaitKept({ joinWait: "Bruno" }, { asked: ["Bruno"] }) === "Bruno" && S.signinJoinWaitKept({ joinWait: "Bruno" }, { asked: [] }) === ""
    && S.signinJoinWaitKept({}, { asked: ["Bruno"] }) === "";
};
/* dji9 to dji11: a Join to Ada's team answered "waiting", then the renewals after her confirm, each settled as the shell settles one (the
   ask no longer named, a later certificate), and the knock the renewal asks after it. The certificate and doors are illustrations; the
   doors' signature is the real shell's to judge (signinDoorsShown), stood in for here by offering every door. */
const OTHER_TEAM = "t-fedcba9876543210";
const doorFor = (team, lead) => ({ team, rt: "1".repeat(32), url: "https://etiuda.dev/relay/v1", keyId: "studio-" + "2".repeat(16), lead: lead || LEAD_KEY, box: "cd".repeat(32) });
/* Whether `held` owes a knock at the door of `team` under the inviting lead's key. */
const owes = (held, team) => !!held && !!held.joinKnock && held.joinKnock.team === team && held.joinKnock.lead === LEAD_KEY;
function knockWalk(rounds, invited) {
  const io = { held: null, joins: [], saved: 0, told: 0 }, S = shellOf(undefined, io);
  if (!S.signinJoinKnockNow) return null;
  const inv = S.signinInvitedOf(invited || ANSWER_INVITED);
  io.held = S.signinJoinSettle({ invited: inv, asked: [], cert: null, doors: [] }, 0, "waiting");
  const out = { io, owed: owes(io.held, TEAM) && io.held.joinWait === "Ada", knocked: [] };
  rounds.forEach((doors, i) => {
    const cert = { issued: NOW + i + 1, until: UNTIL, sig: { value: "s" + i } };
    io.held = S.signinSettleSeat(io.held, { ok: true, code: "", cert, doors, doorsSig: "x", asked: [] }, NOW + i, NOW + i, 0);
    out.knocked.push(S.signinJoinKnockNow());
  });
  return out;
}
/* dji9: the renewal that hands the seat and that team's door knocks it once, by its place among the doors, and the renewal asks the knock. */
CASES.knockOnce = () => {
  const w = knockWalk([[doorFor(OTHER_TEAM), doorFor(TEAM)]]);
  const wired = /\n  s\.held = r\.held;[\s\S]*\n  if \(typeof signinJoinKnockNow === "function"\) signinJoinKnockNow\(\); \/\* plant:knock-renew \*\/\n(?:  if [^\n]*\n)?  tellSignin\(\);/.test(RENEW_SWAP ? RENEW_NOW.replace(RENEW_SWAP[0], RENEW_SWAP[1]) : RENEW_NOW);
  return !!w && w.owed && w.knocked.join() === "true" && w.io.joins.join() === "1" && w.io.told === 1 && w.io.saved === 1 && wired;
};
/* dji10: a seat with no door for that team knocks nothing and leaves the owed knock where it was; the door arriving later knocks then. */
CASES.knockNone = () => {
  const w = knockWalk([[doorFor(OTHER_TEAM)], []]);
  if (!w || !w.owed || w.knocked.join() !== "false,false" || w.io.joins.length || w.io.saved || !owes(w.io.held, TEAM)) return false;
  const later = knockWalk([[doorFor(OTHER_TEAM)], [doorFor(OTHER_TEAM), doorFor(TEAM)]]);
  return later.knocked.join() === "false,true" && later.io.joins.join() === "1";
};
/* dji11: the renewals after the knock, the door still handed, knock no more. An accepted Join with a team owes its own knock until the door
   is joined (surviving a failed renewal after Join), replacing any older owed knock; an accepted Join with no team clears an older one;
   a refused, full or unreached Join leaves an older owed knock and owes nothing of its own, as a waiting Join with no team owes nothing. */
CASES.knockNoMore = () => {
  const w = knockWalk([[doorFor(TEAM)], [doorFor(TEAM)], [doorFor(TEAM)]]);
  const S = shellOf(), inv = S.signinInvitedOf(ANSWER_INVITED), held = { invited: inv, asked: [], joinKnock: { team: OTHER_TEAM, lead: LEAD_KEY } }, fresh = { invited: inv, asked: [] };
  return !!w && w.knocked.join() === "true,false,false" && w.io.joins.join() === "0" && !("joinKnock" in w.io.held)
    && owes(S.signinJoinSettle(held, 0, "accepted"), TEAM) && !("joinKnock" in S.signinJoinSettle(held, 1, "accepted"))
    && owes(S.signinJoinSettle(held, 0, "refused"), OTHER_TEAM) && owes(S.signinJoinSettle(held, 0, "full"), OTHER_TEAM)
    && owes(S.signinJoinSettle(held, 0, "unreached"), OTHER_TEAM) && !("joinKnock" in S.signinJoinSettle(fresh, 0, "refused"))
    && owes(S.signinJoinSettle(fresh, 0, "accepted"), TEAM) && !("joinKnock" in S.signinJoinSettle(fresh, 1, "accepted"))
    && !("joinKnock" in S.signinJoinSettle(fresh, 1, "waiting"));
};
/* dji13: an accepted Join sets joinKnock so the knock survives a failed renewal and fires once a later renewal hands the door. */
CASES.knockAccepted = () => {
  const io = { held: null, joins: [], saved: 0, told: 0 }, S = shellOf(undefined, io);
  if (!S.signinJoinKnockNow) return false;
  const inv = S.signinInvitedOf(ANSWER_INVITED);
  io.held = S.signinJoinSettle({ invited: inv, asked: [], cert: null, doors: [] }, 0, "accepted");
  if (!owes(io.held, TEAM)) return false;
  /* Failed renewal (unreached): doors absent, joinKnock kept. */
  io.held = S.signinSettleSeat(io.held, { ok: false, reason: "unreached" }, NOW + 1, NOW + 1, 0);
  const k1 = S.signinJoinKnockNow();
  /* Next renewal brings the seat and door: knocks once and clears joinKnock. */
  const cert = { issued: NOW + 2, until: UNTIL, sig: { value: "sa" } };
  io.held = S.signinSettleSeat(io.held, { ok: true, code: "", cert, doors: [doorFor(TEAM)], doorsSig: "x", asked: [] }, NOW + 2, NOW + 2, 0);
  const k2 = S.signinJoinKnockNow(), k3 = S.signinJoinKnockNow();
  return k1 === false && k2 === true && k3 === false && io.joins.join() === "0" && !("joinKnock" in io.held);
};
/* dji15: two leads' doors under one team id, the other lead's handed first: only the inviting lead's door is knocked. An invitation naming
   no key owes no knock, and an accepted one clears an older debt; a debt kept by team alone is knocked nowhere. */
CASES.knockOwnLead = () => {
  const OTHER_LEAD = "9a".repeat(32), two = [doorFor(TEAM, OTHER_LEAD), doorFor(TEAM)];
  const w = knockWalk([two]);
  const keyless = [Object.assign({}, ANSWER_INVITED[0], { lead: { person: LEAD_P, name: "Ada" } })];
  const bare = knockWalk([two], keyless), S = shellOf(), inv = S.signinInvitedOf(keyless);
  const older = S.signinJoinSettle({ invited: inv, asked: [], joinKnock: { team: OTHER_TEAM, lead: LEAD_KEY } }, 0, "accepted");
  const io = { held: { cert: { issued: NOW, until: UNTIL }, doors: two, joinKnock: TEAM }, joins: [], saved: 0, told: 0 };
  const byTeam = shellOf(undefined, io).signinJoinKnockNow();
  return !!w && w.knocked.join() === "true" && w.io.joins.join() === "1" && !!bare && !("joinKnock" in bare.io.held)
    && bare.knocked.join() === "false" && !bare.io.joins.length && !("joinKnock" in older) && byTeam === false && !io.joins.length;
};
/* dji16: an invitation naming no team and no key (one the provider does not vouch) is joined by the ask alone and knocks nothing while
   it waits, the seat and a door of the team arriving or not; the seated answer that names the door its confirmation seated, on that licence,
   knocks it once. A vouched Join's knock is as before, and a confirmed door on another licence, or out of shape, is none. */
CASES.knockConfirmed = () => {
  const io = { held: null, joins: [], saved: 0, told: 0 }, S = shellOf(undefined, io);
  if (!S.signinJoinKnockNow) return false;
  const inv = S.signinInvitedOf(ANSWER_INVITED), F = "f".repeat(32), body = S.signinJoinBody(inv[1], DESK, NOW, sign);
  io.held = S.signinJoinSettle({ invited: inv, asked: [], cert: null, doors: [] }, 1, "waiting", NOW);
  const owedNone = !("joinKnock" in io.held) && !!io.held.joinConfirm && io.held.joinConfirm.licence === F;
  const vouched = S.signinJoinSettle({ invited: inv, asked: [] }, 0, "waiting");
  const confirmed = { licence: F, team: TEAM, key: LEAD_KEY }, knocked = [];
  const renew = (i, doors, c) => {
    const cert = { licence: F, issued: NOW + i + 1, until: UNTIL, sig: { value: "c" + i } };
    io.held = S.signinSettleSeat(io.held, Object.assign({ ok: true, code: "", cert, doors, doorsSig: "x", asked: [] }, c ? { confirmed: c } : {}), NOW + i, NOW + i, 0);
    knocked.push(S.signinJoinKnockNow());
  };
  renew(0, [doorFor(TEAM)]);
  renew(1, [doorFor(TEAM)], Object.assign({}, confirmed, { licence: "e".repeat(32) }));
  const waited = io.joins.length === 0 && !!io.held.joinConfirm;
  renew(2, [doorFor(OTHER_TEAM), doorFor(TEAM)], confirmed);
  renew(3, [doorFor(OTHER_TEAM), doorFor(TEAM)], confirmed);
  const cert = { licence: F };
  const shape = !!S.signinConfirmedOf(confirmed, cert) && S.signinConfirmedOf(confirmed, { licence: "e".repeat(32) }) === null
    && S.signinConfirmedOf(Object.assign({}, confirmed, { team: "team-1" }), cert) === null && S.signinConfirmedOf(Object.assign({}, confirmed, { key: "EF".repeat(32) }), cert) === null
    && S.signinConfirmedOf(null, cert) === null && JSON.stringify(S.signinConfirmedOf(Object.assign({ extra: 1 }, confirmed), cert)) === JSON.stringify(confirmed);
  return !!body && !("team" in body) && owedNone && !("joinConfirm" in vouched) && owes(vouched, TEAM) && waited
    && knocked.join() === "false,false,true,false" && io.joins.join() === "1" && !("joinKnock" in io.held) && !("joinConfirm" in io.held) && shape;
};
/* dji17: a Join of such an invitation answered accepted (the lead's Accept waited for the person's own press, "offered") owes its knock
   the same way: none until the seated answer names the door its confirmation seated, then that door once. A vouched invitation's accepted
   Join owes its own knock and no confirmation. */
CASES.knockOffered = () => {
  const io = { held: null, joins: [], saved: 0, told: 0 }, S = shellOf(undefined, io);
  if (!S.signinJoinKnockNow) return false;
  const inv = S.signinInvitedOf(ANSWER_INVITED), F = "f".repeat(32), knocked = [];
  io.held = S.signinJoinSettle({ invited: inv, asked: [], cert: null, doors: [] }, 1, "accepted", NOW);
  const owedNone = !("joinKnock" in io.held) && !!io.held.joinConfirm && io.held.joinConfirm.licence === F;
  const vouched = S.signinJoinSettle({ invited: inv, asked: [] }, 0, "accepted");
  const renew = (i, c) => {
    const cert = { licence: F, issued: NOW + i + 1, until: UNTIL, sig: { value: "o" + i } };
    io.held = S.signinSettleSeat(io.held, Object.assign({ ok: true, code: "", cert, doors: [doorFor(OTHER_TEAM), doorFor(TEAM)], doorsSig: "x", asked: [] }, c ? { confirmed: c } : {}), NOW + i, NOW + i, 0);
    knocked.push(S.signinJoinKnockNow());
  };
  renew(0);
  renew(1, { licence: F, team: TEAM, key: LEAD_KEY });
  renew(2, { licence: F, team: TEAM, key: LEAD_KEY });
  return owedNone && !("joinConfirm" in vouched) && owes(vouched, TEAM) && knocked.join() === "false,true,false" && io.joins.join() === "1" && !("joinConfirm" in io.held);
};
/* dji18: the wait on a confirmation lapses with the request: kept at a renewal within SIGNIN_CONFIRM_MS of the Join, gone at one past it,
   and a door named after that knocks nothing. */
CASES.knockConfirmLapse = () => {
  const io = { held: null, joins: [], saved: 0, told: 0 }, S = shellOf(undefined, io), DAY = 86400000;
  if (!S.signinJoinKnockNow) return false;
  const inv = S.signinInvitedOf(ANSWER_INVITED), F = "f".repeat(32), knocked = [];
  io.held = S.signinJoinSettle({ invited: inv, asked: [], cert: null, doors: [] }, 1, "waiting", NOW);
  const at = io.held.joinConfirm && io.held.joinConfirm.at === NOW;
  const renew = (t, c) => {
    const cert = { licence: F, issued: t, until: t + 30 * DAY, sig: { value: "l" + t } };
    io.held = S.signinSettleSeat(io.held, Object.assign({ ok: true, code: "", cert, doors: [doorFor(TEAM)], doorsSig: "x", asked: [] }, c ? { confirmed: c } : {}), t, t, 0);
    knocked.push(S.signinJoinKnockNow());
  };
  renew(NOW + 29 * DAY);
  const kept = !!io.held.joinConfirm;
  renew(NOW + 31 * DAY);
  const gone = !("joinConfirm" in io.held);
  renew(NOW + 32 * DAY, { licence: F, team: TEAM, key: LEAD_KEY });
  return at && kept && gone && knocked.join() === "false,false,false" && !io.joins.length && !("joinKnock" in io.held);
};
/* dji6: the order page's handoff is the fragment the shell builds from its own view, unchanged: the same value the old screens showed. */
CASES.handoff = () => {
  const S = shellOf({ code: CODE });
  return S.orderAddress("https://etiuda.dev/en/order/desk/", CODE) === "https://etiuda.dev/en/order/desk/#code=" + CODE && S.buyAddress() === "https://etiuda.dev/en/order/desk/#code=" + CODE
    && shellOf({ code: "" }).buyAddress() === "https://etiuda.dev/en/order/desk/";
};
/* dji1, the preload: every view the page is handed comes without the code; the Join press reaches its channel. */
let PRELOAD_SWAP = null;
CASES.preload = async () => {
  const text = PRELOAD_SWAP ? PRELOAD.replace(PRELOAD_SWAP[0], PRELOAD_SWAP[1]) : PRELOAD;
  if (PRELOAD_SWAP && PRELOAD.split(PRELOAD_SWAP[0]).length !== 2) throw new Error("plant anchor not in the preload once");
  const view = { offered: ["microsoft"], signedIn: "microsoft", code: CODE, seat: "none" }, on = {}, invoked = [];
  const savedWindow = globalThis.window, bridge = {};
  globalThis.window = { addEventListener() {} };
  try {
    new Function("require", "process", text)(n => (n === "electron" ? {
      contextBridge: { exposeInMainWorld: (k, v) => { bridge[k] = v; }, executeInMainWorld: () => {} },
      ipcRenderer: { sendSync: ch => ch === "etiuda:host" ? { platform: "win32" } : ch === "etiuda:signin-state" ? Object.assign({}, view) : null,
        invoke: (ch, a) => { invoked.push([ch, a]); return Promise.resolve(Object.assign({}, view)); }, send: () => {}, on: (ch, fn) => { on[ch] = fn; } },
      webUtils: { getPathForFile: () => "" } } : null), { argv: ["electron", "."] });
  } finally { globalThis.window = savedWindow; }
  const H = bridge.E_HOST || {};
  let told = null;
  if (typeof H.onSignin === "function") H.onSignin(v => { told = v; });
  if (on["etiuda:signin"]) on["etiuda:signin"]({}, Object.assign({}, view));
  const got = [H.signinState(), await H.signIn("microsoft"), await H.signinOut(), await H.signinCheck(), told];
  const joined = typeof H.signinJoin === "function" ? await H.signinJoin(1) : null, own = typeof H.signinOwn === "function" ? await H.signinOwn(2) : null;
  return got.every(v => !!v && v.signedIn === "microsoft" && !("code" in v)) && !!joined && !("code" in joined)
    && invoked.some(([ch, a]) => ch === "etiuda:signin-join" && a === 1) && !!own && !("code" in own) && invoked.some(([ch, a]) => ch === "etiuda:signin-own" && a === 2);
};

/* ---- the page's half, in bare node ---------------------------------------------------------------------------------------- */
const MOD = n => pathToFileURL(path.join(ROOT, "src", "modules", n)).href;
/* A Polish line read from the page's string table (src/modules/ui-lang.js), keyed by its English. */
const tablePl = en => { const k = "  " + JSON.stringify(en) + ":"; const l = fs.readFileSync(path.join(ROOT, "src", "modules", "ui-lang.js"), "utf8").split("\n").find(x => x.startsWith(k)); return l ? JSON.parse(l.slice(k.length).replace(/,\s*$/, "")) : "(not in the table)"; };
const NAMES_LATER = "The team and its team leader are shown once the team leader confirms this account's address.";
const quiet = { contains: () => false, add() {}, remove() {}, toggle() {} };
function hostOn(v, host) {
  globalThis.window = { innerWidth: 1280, innerHeight: 800, addEventListener() {}, removeEventListener() {}, E_HOST: Object.assign({ signinState: () => v }, host || {}) };
  globalThis.document = { querySelector: () => null, getElementById: () => null, querySelectorAll: () => [], documentElement: { dataset: {}, classList: quiet },
    body: { classList: quiet }, addEventListener() {}, removeEventListener() {} };
  globalThis.getComputedStyle = () => ({ getPropertyValue: () => "" });
}
function hostOff() { delete globalThis.window; delete globalThis.document; delete globalThis.getComputedStyle; }
function planted(text, swap, what) {
  if (text.split(swap[0]).length !== 2) throw new Error("plant anchor not in " + what + " once: " + swap[0]);
  return import("data:text/javascript;base64," + Buffer.from(text.replace(swap[0], swap[1]).replace(/from "\.\//g, 'from "' + DIR)).toString("base64"));
}
let storage = null, PG = null, SET = null;
let TJM = null;
try {
  storage = await import(MOD("storage.js"));
  const HKS = await import(MOD("hooks.js"));
  if (typeof HKS.hooks.render !== "function") HKS.hooks.render = () => {};
  TJM = await import(MOD("team-join.js"));
  PG = await import(MOD("signin.js"));
  SET = await import(MOD("settings.js"));
} catch (e) { sliced = sliced || "the page did not load: " + e.message; }
const SIGNED = { offered: ["microsoft", "google"], signedIn: "microsoft", code: CODE, reached: true, at: NOW, registered: true, online: true };
const VIEWS = {
  noteam: Object.assign({}, SIGNED, { seat: "held", works: true, now: NOW, until: UNTIL, holding: { on: "trial", ends: UNTIL }, trials: { desk: UNTIL } }),
  none: Object.assign({}, SIGNED, { seat: "none", works: false }),
  asklead: Object.assign({}, SIGNED, { seat: "none", askLead: true, works: false }),
  full: Object.assign({}, SIGNED, { seat: "none", refused: "full", works: false }),
};
/* The panel and Account for `v`, in `lang`; `pg` a planted signin.js where given (Account then still draws the real one). */
function drawn(v, lang, pg, host) {
  storage.lsSet("eUiLang", lang);
  hostOn(v, Object.assign({ buyState: () => ({ offer: true }) }, host || {}));
  try {
    const P = pg || PG, door = P.signinDoor(P.signinRead(v));
    return { door: door ? P.signinPanelHtml(door) : "", moment: door ? door.moment : "", acct: SET.settingsPageHtml("account", ""),
      full: P.firstSigninHtml(P.signinRead(v)) || "" };
  } finally { hostOff(); storage.lsSet("eUiLang", "en"); }
}
/* dji1, bare node: every moment that showed the code, and Account, hold none; English and Polish. */
CASES.pageCodeFree = (pg) => {
  for (const lang of ["en", "pl"]) for (const v of Object.values(VIEWS)) {
    const d = drawn(v, lang, pg);
    if (!codeFree(d.door + d.acct + d.full) || /data-signin-act="copy"/.test(d.door + d.acct + d.full)) return false;
  }
  return !("code" in PG.signinRead(VIEWS.none)) && !("code" in PG.signinParts(PG.signinRead(VIEWS.none)));
};
/* dji2, the page: each waiting invitation, who and which team, with one Join naming its place; in the panel, Account and the full door;
   Polish too. The view's other fields are not read for it. */
CASES.pageInvited = (pg) => {
  const P = pg || PG;
  const read = P.signinRead(Object.assign({}, VIEWS.noteam, { invited: PAGE_INVITED.concat([{ n: "x", lead: "Y", team: "Z" }]) }));
  if (!read.invited || read.invited.length !== 2) return false;
  const en = drawn(Object.assign({}, VIEWS.noteam, { invited: PAGE_INVITED }), "en", pg), pl = drawn(Object.assign({}, VIEWS.none, { invited: PAGE_INVITED }), "pl", pg);
  const joins = h => (String(h).match(/data-signin-act="join" data-signin-invite="(\d+)"/g) || []).map(s => s.replace(/\D+/g, "")).join();
  const enLine = "Ada invites this account to join Front desk.", plLine = "Ada zaprasza to konto do zespołu Front desk.";
  /* A team with no name of its own: the default from its lead, in an invitation, an Accept and its end; no team named, the line without one. */
  const UN = [{ n: 0, lead: "Nowak, Ada", team: "", id: TEAM, until: UNTIL }], OFF = [Object.assign({}, UN[0], { offered: true })], END = [Object.assign({}, OFF[0], { ended: true })];
  const LATE = [Object.assign({}, OFF[0], { lead: "" })];
  const say = (rows, lang) => { const d = drawn(Object.assign({}, VIEWS.noteam, { invited: rows }), lang, pg); return words(d.door + d.acct); };
  const unnamed = has(say(UN, "en"), "Nowak, Ada invites this account to their team.") && has(say(UN, "pl"), "Nowak, Ada zaprasza to konto do swojego zespołu.")
    && has(say(OFF, "en"), "has accepted the request to join Ada Nowak's team.") && has(say(OFF, "pl"), "„Ada Nowak”")
    && has(say(END, "en"), "The time to join Ada Nowak's team ended on ") && has(say(LATE, "en"), "The team leader has accepted this account's request.")
    && has(words(en.acct), "Bruno invites this account.") && has(words(pl.acct), "Bruno zaprasza to konto.")
    && [UN, OFF, END, LATE].every(r => ["en", "pl"].every(l => !has(say(r, l), TEAM)));

  return joins(en.door) === "0,1" && joins(en.acct) === "0,1" && joins(pl.full) === "0,1"
    && has(words(en.door), enLine) && has(words(en.acct), enLine) && has(words(en.door), "Open until") && />Join</.test(en.door)
    && has(words(pl.full), plLine) && has(words(pl.acct), plLine) && />Dołącz</.test(pl.acct) && has(words(pl.acct), "Zaproszenie")
    && unnamed && joins(drawn(VIEWS.noteam, "en", pg).door) === "";
};
/* dji3/dji5, the page's press: Join hands the shell the invitation's place and nothing else; a refusal is said in one line where it was
   pressed, and the next act clears it. */
CASES.pagePress = async (pg) => {
  const P = pg || PG, asked = [], line = "This invitation could not be accepted. Ask the team leader for a new one.";
  let answer = { refused: "join" };
  const v = Object.assign({}, VIEWS.noteam, { invited: PAGE_INVITED });
  hostOn(v, { signinJoin: n => { asked.push(n); return Promise.resolve(answer); } });
  storage.lsSet("eUiLang", "en");
  try {
    P.signinChanged(v, false);
    /* Moved: the row's Join (signinAct "join") was pressed here and asked the shell at once. It now opens the confirm first (dji12), and
       the confirm's Join is signinJoinYes, which asks as the press did. */
    await P.signinJoinYes(1);
    const refused = P.signinPanelHtml(P.signinDoor(P.signinNow()));
    answer = { joined: "accepted" };
    await P.signinJoinYes(0);
    const after = P.signinPanelHtml(P.signinDoor(P.signinNow()));
    await P.signinAct("join", { getAttribute: () => "nope" });
    return asked.join() === "1,0" && has(words(refused), line) && words(refused).split(line).length === 2 && !has(words(after), line);
  } finally { hostOff(); }
};
/* dji14: Join on a full licence says so truthfully (English and Polish) and does not say the invitation could not be taken. */
CASES.pageFull = async (pg) => {
  const P = pg || PG;
  const enLine = "No seat is free on this licence. Select Join again when one is free.";
  const plLine = "W tej licencji nie ma wolnego miejsca. Należy ponownie wybrać Dołącz, gdy miejsce się zwolni.";
  const v = Object.assign({}, VIEWS.noteam, { invited: PAGE_INVITED });
  hostOn(v, { signinJoin: () => Promise.resolve({ refused: "full" }) });
  storage.lsSet("eUiLang", "en");
  try {
    P.signinChanged(v, false);
    await P.signinJoinYes(0);
    const enHtml = P.signinPanelHtml(P.signinDoor(P.signinNow()));
    storage.lsSet("eUiLang", "pl");
    const plHtml = P.signinPanelHtml(P.signinDoor(P.signinNow()));
    return has(words(enHtml), enLine) && !has(words(enHtml), "could not be taken") && has(words(plHtml), plLine);
  } finally { storage.lsSet("eUiLang", "en"); hostOff(); }
};
/* dji19: a Join answered "signin" (the seat was freed) keeps the invitation and says one sentence, English and Polish: sign in again before joining. */
CASES.pageSignin = async (pg) => {
  const P = pg || PG;
  const enLine = "Sign in again, then select Join.";
  const plLine = "Należy zalogować się ponownie, a potem wybrać Dołącz.";
  const v = Object.assign({}, VIEWS.noteam, { invited: PAGE_INVITED });
  hostOn(v, { signinJoin: () => Promise.resolve({ refused: "signin" }) });
  storage.lsSet("eUiLang", "en");
  try {
    P.signinChanged(v, false);
    await P.signinJoinYes(0);
    const enHtml = P.signinPanelHtml(P.signinDoor(P.signinNow()));
    storage.lsSet("eUiLang", "pl");
    const plHtml = P.signinPanelHtml(P.signinDoor(P.signinNow()));
    return has(words(enHtml), enLine) && !has(words(enHtml), "could not be accepted") && !has(words(enHtml), "No seat is free") && has(words(plHtml), plLine);
  } finally { storage.lsSet("eUiLang", "en"); hostOff(); }
};
/* dji27: a Join answered "removed" (the person removed from the invitation's licence) is read as itself, not as an invitation refused: the
   shell takes the invitation off and tells the page "removed", and the page says the designer's Join form of the removal, English and Polish, and never
   asks for a new invitation, which would not lift the removal. */
CASES.joinRemoved = async (pg) => {
  const P = pg || PG, S = shellOf(), list = S.signinInvitedOf(ANSWER_INVITED), held = { invited: list, asked: [] };
  const said = S.signinJoinOf(res(403, { ok: false, reason: "removed" })), settled = S.signinOfferSettle(held, 0, said, NOW);
  const join = wired("join"), told = join.indexOf('said === "signin" || said === "removed" || said === "cannot-join" ? said : "join"') > 0;
  const enLine = "This account was removed from this team's licence, so it cannot join the team. The licence's owner or an administrator can add it again.";
  const plLine = "To konto zostało usunięte z licencji tego zespołu, więc nie może do niego dołączyć. Ponownie dodać je może właściciel licencji lub administrator.";
  const v = Object.assign({}, VIEWS.noteam, { invited: PAGE_INVITED });
  hostOn(v, { signinJoin: () => Promise.resolve({ refused: "removed" }) });
  storage.lsSet("eUiLang", "en");
  try {
    P.signinChanged(v, false);
    await P.signinJoinYes(0);
    const enHtml = P.signinPanelHtml(P.signinDoor(P.signinNow()));
    storage.lsSet("eUiLang", "pl");
    const plHtml = P.signinPanelHtml(P.signinDoor(P.signinNow()));
    return said === "removed" && settled.invited.length === list.length - 1 && told
      && has(words(enHtml), enLine) && !has(words(enHtml), "could not be accepted") && !has(words(enHtml), "Ask the team leader") && has(words(plHtml), plLine);
  } finally { storage.lsSet("eUiLang", "en"); hostOff(); }
};
/* dji32: a Join answered "cannot-join" is read as itself, on an invitation's row and an offered one alike: the row goes and one sentence says that
   nothing was changed. Any other refusal keeps the general sentence, and the code at another status is none of ours. */
CASES.joinCannot = async (pg) => {
  const P = pg || PG, S = shellOf(), list = S.signinInvitedOf(ANSWER_INVITED), held = { invited: list, asked: [] };
  const said = S.signinJoinOf(res(409, { ok: false, reason: "cannot-join" })), settled = S.signinOfferSettle(held, 0, said, NOW);
  const other = S.signinJoinOf(res(404, { ok: false, reason: "no-seat" })) + S.signinJoinOf(res(404, { ok: false, reason: "cannot-join" }));
  const v = Object.assign({}, VIEWS.noteam, { invited: PAGE_INVITED }), general = "This invitation could not be accepted. Ask the team leader for a new one.";
  const drawn = async kind => {
    hostOn(v, { signinJoin: () => Promise.resolve({ refused: kind }) });
    storage.lsSet("eUiLang", "en");
    P.signinChanged(v, false);
    await P.signinJoinYes(0);
    const en = words(P.signinPanelHtml(P.signinDoor(P.signinNow())));
    storage.lsSet("eUiLang", "pl");
    return [en, words(P.signinPanelHtml(P.signinDoor(P.signinNow())))];
  };
  try {
    const [en, pl] = await drawn("cannot-join"), [plain] = await drawn("join");
    const told = wired("join").indexOf(' || said === "cannot-join" ? said : "join"') > 0;
    return said === "cannot-join" && told && other === "refusedrefused" && settled.invited.length === list.length - 1 && S.signinOfferSaid({ offered: true }, said) === null
      && has(en, "This account cannot join this team. Nothing was changed.") && !has(en, general) && has(pl, "To konto nie może dołączyć do tego zespołu. Nic się nie zmieniło.")
      && has(plain, general) && !has(plain, "This account cannot join this team");
  } finally { storage.lsSet("eUiLang", "en"); hostOff(); }
};
/* dji12, the page: the row's Join opens the confirm (team-join.js) and asks the shell nothing; the confirm names the team by the name the
   invitation carries and holds its id; only the confirm's Join asks, once, with the invitation's place; Cancel asks nothing. */
const joinPress = async act => { const b = { getAttribute: a => (a === "data-join" ? act : null) }; TJM.wireTeamJoinEmpty({ querySelectorAll: () => [b] }); await Promise.resolve(b.onclick && b.onclick()); await new Promise(r => setTimeout(r, 10)); };
CASES.confirmFirst = async (pg) => {
  const P = pg || PG, asked = [];
  const v = Object.assign({}, VIEWS.noteam, { invited: PAGE_INVITED });
  hostOn(v, { signinJoin: n => { asked.push(n); return Promise.resolve({ joined: "accepted" }); } });
  storage.lsSet("eUiLang", "en");
  try {
    P.signinChanged(v, false);
    await P.signinAct("join", { getAttribute: k => (k === "data-signin-invite" ? "0" : null) });
    const h = TJM.inviteHeld(), html = TJM.teamJoinEmptyHtml();
    const first = asked.length === 0 && h.mode === "confirm" && !!h.offer && h.offer.email === true && h.offer.n === 0 && h.offer.team === TEAM
      && /<h3[^>]*>Join Front desk\?<\/h3>/.test(html) && html.indexOf("Ada invites this account.") >= 0 && html.indexOf(TEAM) < 0;
    await joinPress("back");
    const cancelled = asked.length === 0 && TJM.inviteHeld().mode === "";
    await P.signinAct("join", { getAttribute: k => (k === "data-signin-invite" ? "1" : null) });
    await joinPress("invite");
    return first && cancelled && asked.join() === "1" && TJM.inviteHeld().mode === "";
  } finally { hostOff(); storage.lsDel("eJoinToldOwed"); }
};
/* dji4, the page: a Join waiting for the lead's confirm draws the waiting head and the copywriter's line naming the provider and the lead,
   in the panel and Account; English and Polish. */
CASES.pageWait = (pg) => {
  const v = Object.assign({}, VIEWS.noteam, { joinWait: "Bruno", asked: ["Bruno"] });
  const en = drawn(v, "en", pg), pl = drawn(v, "pl", pg);
  const enLine = "Address not verified by Microsoft. The team leader confirms it next: Bruno. This computer then takes its seat automatically.";
  const plLine = "Adres nie został potwierdzony przez Microsoft. Teraz potwierdza go lider zespołu: Bruno. Potem ten komputer automatycznie zajmie miejsce.";
  return has(words(en.door), "The request to join is waiting.") && has(words(en.door), enLine) && has(words(en.acct), enLine)
    && has(words(pl.door), "Prośba o dołączenie czeka.") && has(words(pl.door), plLine) && has(words(pl.acct), plLine)
    && (pg || PG).deskDoorState(Object.assign({}, VIEWS.none, { joinWait: "Bruno", asked: ["Bruno"], seat: "" })).waitingOnLead === true;
};
/* The door's and Account's words say how a seat comes now. */
CASES.pageWords = (pg) => {
  const none = drawn(VIEWS.none, "en", pg), noBuy = (() => { storage.lsSet("eUiLang", "en"); hostOn(VIEWS.none, { buyState: () => ({ offer: false }) });
    try { const P = pg || PG, d = P.signinDoor(P.signinRead(VIEWS.none)); return P.signinPanelHtml(d); } finally { hostOff(); } })();
  const ask = drawn(VIEWS.asklead, "en", pg), full = drawn(VIEWS.full, "en", pg), out = drawn({ offered: ["microsoft", "google"] }, "en", pg);
  const team = drawn(Object.assign({}, VIEWS.noteam), "en", pg);
  return has(words(none.door), "A seat needs a team leader's invitation by email, or a purchase.")
    && has(words(noBuy), "A seat needs a team leader's invitation by email. Another account")
    && has(words(ask.door), "The team leader invites this account by its email address. The invitation appears here.")
    && has(words(full.door), "This computer takes a seat automatically when one is free.")
    /* Account's Team tile: an account waiting for a seat is told how a lead invites it; a seated person on no team is told it works without one. */
    && has(words(none.acct), "A team leader can invite this account by its email address. The invitation appears here.")
    && has(words(team.acct), "No team yet. Etiuda Desk works with the catalogs on this computer.")
    && !has(words(team.acct), "A team leader can invite this account by its email address.")
    && has(words(team.acct), "The order page opens in the browser, and the licence bought there is this account's.")
    && has(words(out.acct), "A licence is bought for the signed-in account. Sign in first.");
};
/* dji7: no paste field outside the empty desk: Settings, the Library and the Menu draw no Join a team, no request card offers it, and the
   paste's routine is called from the empty desk alone. */
CASES.noPaste = () => {
  const cardActs = (TEAMJOIN.match(/\["join",t\("Join a team"\)\]/g) || []).length;
  return !/setJoinTeam/.test(SETTINGS) && !/mgJoinTeam/.test(MANAGE) && !/id="menuJoin"/.test(TEMPLATE) && !/openJoinPaste/.test(MENUS) && !/openJoinPaste/.test(SETTINGS)
    && !/openJoinPaste|joinDoorButton/.test(MANAGE) && cardActs === 0;
};

/* dji8: a lead with no name (the service may send none). Each line that names {LEAD} takes its own nameless form (the copywriter's
   addendum): the wait's second line takes the no-lead line, the invitation and the confirm their nameless lines; nothing is put
   in the name's place, no sentence says "the team's lead" twice, and the shell keeps the nameless wait without writing it among the
   leads an answer named, until a seat comes. English and Polish. */
CASES.nameless = async (pg) => {
  const P = pg || PG, S = shellOf();
  const sentences = h => words(h).split(/(?<=.)s+/);
  const twice = h => sentences(h).some(x => (x.toLowerCase().split("the team leader").length > 2) || (x.toLowerCase().split("lider zespołu").length > 2));
  const inv = [{ n: 0, lead: "", team: "Front desk", until: UNTIL }];
  const en = drawn(Object.assign({}, VIEWS.noteam, { invited: inv }), "en", pg), pl = drawn(Object.assign({}, VIEWS.none, { invited: inv }), "pl", pg);
  const enRow = "This account is invited to join Front desk by its team leader.", plRow = "Lider zespołu Front desk zaprasza to konto do zespołu.";
  /* No names at all, as for an address not yet confirmed: the nameless line alone; the confirm says when the names appear. */
  const inv0 = [{ n: 0, lead: "", team: "", until: UNTIL }];
  const en0 = drawn(Object.assign({}, VIEWS.noteam, { invited: inv0 }), "en", pg), pl0 = drawn(Object.assign({}, VIEWS.none, { invited: inv0 }), "pl", pg);
  const noNames = has(words(en0.acct), "This account is invited to join a team.") && !has(words(en0.acct), NAMES_LATER)
    && has(words(pl0.acct), tablePl("This account is invited to join a team.")) && !has(words(pl0.acct), tablePl(NAMES_LATER))
    && !has(words(en.acct), NAMES_LATER);
  const rowOk = noNames && has(words(en.door), enRow) && has(words(en.acct), enRow) && has(words(pl.full), plRow) && has(words(pl.acct), plRow)
    && !/ invites this account to join /.test(words(en.door + en.acct)) && !has(words(en.door + en.acct), "The team leader invites");
  const wv = Object.assign({}, VIEWS.noteam, { joinWait: "-" }), we = drawn(wv, "en", pg), wp = drawn(wv, "pl", pg);
  const enWait = "Address not verified by Microsoft. The team leader confirms it next. This computer then takes its seat automatically.";
  const plWait = "Adres nie został potwierdzony przez Microsoft. Teraz potwierdza go lider zespołu. Potem ten komputer automatycznie zajmie miejsce.";
  const waitOk = has(words(we.door), enWait) && has(words(we.acct), enWait) && has(words(wp.door), plWait) && !/s-,|: -./.test(words(we.door + we.acct + wp.door));
  storage.lsSet("eUiLang", "en");
  const say = P.signinSay("waiting", P.signinRead(VIEWS.full), { team: { lead: "" }, teamName: "Team" });
  const sayOk = say[1] === "Signed in. This computer takes a seat automatically when one is free.";
  const held = { invited: S.signinInvitedOf([{ licence: LICENCE, lead: { person: LEAD_P, name: null }, team: TEAM, label: "Front desk", until: UNTIL, confirm: true }]), asked: [] };
  const w = S.signinJoinSettle(held, 0, "waiting");
  const shellOk = w.joinWait === "-" && (w.asked || []).indexOf("-") < 0 && S.signinJoinWaitKept(w, { asked: [] }) === "-"
    && S.signinJoinWaitKept(w, { asked: [], holding: { on: "trial" } }) === "-" && S.signinJoinWaitKept(w, { asked: [], holding: { on: "team" } }) === "";
  /* Its Join opens the confirm, which takes the nameless lines and closes on when the names appear. */
  const vc = Object.assign({}, VIEWS.noteam, { invited: [{ n: 0, lead: "", team: "", id: "", until: UNTIL }] });
  let cEn = "", cPl = "";
  hostOn(vc, { signinJoin: () => Promise.resolve({ joined: "accepted" }) });
  try {
    storage.lsSet("eUiLang", "en");
    P.signinChanged(vc, false);
    await P.signinAct("join", { getAttribute: k => (k === "data-signin-invite" ? "0" : null) });
    cEn = words(TJM.teamJoinEmptyHtml()); storage.lsSet("eUiLang", "pl"); cPl = words(TJM.teamJoinEmptyHtml()); storage.lsSet("eUiLang", "en");
    await joinPress("back");
  } finally { hostOff(); storage.lsDel("eJoinToldOwed"); }
  const confirmOk = has(cEn, "This account is invited.") && has(cEn, NAMES_LATER) && has(cPl, tablePl("This account is invited.")) && has(cPl, tablePl(NAMES_LATER));
  return rowOk && waitOk && sayOk && shellOk && confirmOk && ![en.door, en.acct, pl.full, pl.acct, we.door, we.acct, wp.door].some(twice);
};

/* dji20: the service's `offered` kept only on a row it marks and not with `confirm`; the page's view marks it by place, ended once the desk's
   clock reaches its end, and hands no key or pseudonym; rows never offered are handed as before; its Join is the invitation's ask; and the
   page's view is built through signinOfferedView. */
CASES.shellOffered = () => {
  const S = shellOf(), list = S.signinInvitedOf([ANSWER_OFFERED].concat(ANSWER_INVITED)), both = S.signinInvitedOf([Object.assign({}, ANSWER_OFFERED, { confirm: true })]);
  const view = S.signinOfferedView(S.signinInvitedView(list), list, NOW), late = S.signinOfferedView(S.signinInvitedView(list), list, UNTIL);
  const plain = S.signinInvitedOf(ANSWER_INVITED), b = S.signinJoinBody(list[0], DESK, NOW, sign);
  const passed = S.signinInvitedOf([ANSWER_PASSED, Object.assign({}, ANSWER_INVITED[0], { passed: true })]), pview = S.signinOfferedView(S.signinInvitedView(passed), passed, NOW);
  return list.length === 3 && list[0].offered === true && !("offered" in list[1]) && !("offered" in list[2]) && !("offered" in both[0]) && both[0].confirm === true
    && view[0].offered === true && !("ended" in view[0]) && late[0].ended === true && !("offered" in view[1]) && !("ended" in late[1])
    && JSON.stringify(S.signinOfferedView(S.signinInvitedView(plain), plain, NOW)) === JSON.stringify(PAGE_INVITED)
    && !has(JSON.stringify(view), OFFER_KEY) && !has(JSON.stringify(view), OFFER_P) && !!b && b.team === OFFER_TEAM && b.lead === OFFER_P && b.licence === ANSWER_OFFERED.licence
    && wired("view").indexOf("view.invited = signinOfferedView(signinInvitedView(held.invited), held.invited, now);") >= 0
    && passed[0].passed === true && !("passed" in passed[1]) && !("passed" in list[0]) && pview[0].passed === true && !("passed" in pview[1]) && !("passed" in view[0]);
};
/* dji21: an offered row's Join answered "waiting" takes the row off, waits on nobody, owes no knock and keeps an older one, and names the lead
   among the asked; refused takes it off as an invitation's; accepted owes the knock at its team's door; full keeps it. The page is told
   "offer-waiting" and "offer-ended" for those two, and nothing else; an invitation's answers are as before. The Join refuses an ended row
   before it sends, settles through signinOfferSettle and answers through signinOfferSaid. */
CASES.offerSettle = () => {
  const S = shellOf(), list = S.signinInvitedOf([ANSWER_OFFERED].concat(ANSWER_INVITED)), held = { invited: list, asked: [], joinKnock: { team: OTHER_TEAM, lead: LEAD_KEY } };
  const w = S.signinOfferSettle(held, 0, "waiting", NOW), r = S.signinOfferSettle(held, 0, "refused", NOW), a = S.signinOfferSettle(held, 0, "accepted", NOW);
  const f = S.signinOfferSettle(held, 0, "full", NOW), inv = S.signinOfferSettle(held, 2, "waiting", NOW);
  const said = ["waiting", "refused", "accepted", "full", "signin", "stale", "unreached"].map(x => JSON.stringify(S.signinOfferSaid(list[0], x))).join();
  const join = wired("join"), pre = join.indexOf("if (inv.offered && Date.now() >= inv.until) return { refused: \"offer-ended\" };"), body = join.indexOf("const body = signinJoinBody(");
  return w.invited.length === 2 && !w.joinWait && !("joinConfirm" in w) && w.joinKnock.team === OTHER_TEAM && w.asked.join() === "Cleo"
    && r.invited.length === 2 && !r.asked.length && r.joinKnock.team === OTHER_TEAM && a.joinKnock.team === OFFER_TEAM && a.joinKnock.lead === OFFER_KEY
    && f.invited.length === 3 && inv.joinWait === "Bruno" && held.invited.length === 3
    && said === '{"refused":"offer-waiting"},{"refused":"offer-refused"},null,null,null,null,{"refused":"unreached"}' && S.signinOfferSaid(list[2], "waiting") === null
    && JSON.stringify([S.signinOfferSaid(S.signinInvitedOf([ANSWER_PASSED])[0], "waiting"), S.signinOfferSaid(S.signinInvitedOf([ANSWER_PASSED])[0], "refused")]) === '[{"refused":"offer-passed"},{"refused":"offer-refused"}]'
    && pre > 0 && body > pre && join.indexOf("st.held = signinOfferSettle(held, n, said);") > 0 && join.indexOf("return signinOfferSaid(inv, said) || (") > 0;
};
/* dji22, the page: an offered row is drawn with its own line, its end and a Join, beside an invitation as before, in the panel, Account and
   the full door, Polish too, headed "Request accepted" in Account where an invitation is headed "Invitation", and in the bubble where every row is
   an Accept; once ended, the line says it ended and no Join is drawn. A row marked ended but not offered is read as not ended. */
CASES.pageOffered = (pg) => {
  const P = pg || PG;
  const read = P.signinRead(Object.assign({}, VIEWS.noteam, { invited: PAGE_OFFERED.concat([{ n: 2, lead: "X", team: "Y", ended: true }]) }));
  if (!read.invited || read.invited.length !== 3 || read.invited[0].offered !== true || read.invited[1].offered || read.invited[2].ended) return false;
  const en = drawn(Object.assign({}, VIEWS.noteam, { invited: PAGE_OFFERED }), "en", pg), pl = drawn(Object.assign({}, VIEWS.none, { invited: PAGE_OFFERED }), "pl", pg);
  const ended = drawn(Object.assign({}, VIEWS.noteam, { invited: PAGE_ENDED }), "en", pg), endedPl = drawn(Object.assign({}, VIEWS.none, { invited: PAGE_ENDED }), "pl", pg);
  const joins = h => (String(h).match(/data-signin-act="join" data-signin-invite="(\d+)"/g) || []).map(s => s.replace(/\D+/g, "")).join();
  const fill = (en, map) => Object.keys(map).reduce((a, k) => a.split(k).join(map[k]), en);
  const enLine = "Cleo has accepted the request to join Back office.", plLine = fill(tablePl("{LEAD} has accepted the request to join {TEAM}."), { "{LEAD}": "Cleo", "{TEAM}": "Back office" });
  const endLine = "The time to join Back office ended on ";
  const endPl = fill(tablePl("The time to join {TEAM} ended on {DATE}."), { "{TEAM}": "Back office" }).split("{DATE}")[0];
  const heads = h => (String(h).match(/Request accepted|Invitation/g) || []).join();
  const heading = P.signinInviteHeading(PAGE_OFFERED.slice(0, 1)) === "Request accepted" && P.signinInviteHeading(PAGE_OFFERED) === "Invitation" && P.signinInviteHeading([]) === "Invitation";
  return joins(en.door) === "0,1" && joins(en.acct) === "0,1" && joins(pl.full) === "0,1" && has(words(en.door), enLine) && has(words(en.acct), enLine)
    && has(words(en.door), "Join by ") && has(words(en.door), "Ada invites this account to join Front desk.") && has(words(pl.full), plLine) && has(words(pl.acct), plLine)
    && heading && heads(en.acct).indexOf("Request accepted,Invitation") >= 0 && has(words(pl.acct), tablePl("Request accepted"))
    && joins(ended.door) === "" && joins(ended.acct) === "" && joins(endedPl.full) === "" && has(words(ended.door), endLine) && has(words(ended.acct), endLine)
    && has(words(endedPl.acct), endPl) && !has(words(ended.door), enLine);
};
/* dji23: an offered row's Join that became a request again, or was refused, is said in one line where it was pressed, English and Polish,
   and never as the invitation's refusal. */
CASES.pageOfferSaid = async (pg) => {
  const P = pg || PG, v = Object.assign({}, VIEWS.noteam, { invited: PAGE_OFFERED }), out = [];
  const lines = { "offer-ended": "The time to join has ended. Ask the team leader for an invitation.",
    "offer-waiting": "This request is no longer accepted and waits for an answer again.",
    "offer-refused": "The team leader refused the join. Ask the team leader for an invitation.",
    "offer-passed": "The request to join now waits for the licence owner." };
  let answer = null;
  hostOn(v, { signinJoin: () => Promise.resolve(answer) });
  storage.lsSet("eUiLang", "en");
  try {
    P.signinChanged(v, false);
    for (const k of Object.keys(lines)) {
      answer = { refused: k };
      await P.signinJoinYes(0);
      storage.lsSet("eUiLang", "en");
      const en = words(P.signinPanelHtml(P.signinDoor(P.signinNow())));
      storage.lsSet("eUiLang", "pl");
      const pl = words(P.signinPanelHtml(P.signinDoor(P.signinNow())));
      storage.lsSet("eUiLang", "en");
      out.push(has(en, lines[k]) && en.split(lines[k]).length === 2 && !has(en, "This invitation could not be accepted") && has(pl, tablePl(lines[k])));
    }
    return out.length === 4 && out.every(Boolean);
  } finally { storage.lsSet("eUiLang", "en"); hostOff(); }
};
/* dji24: an offered row's Join opens the confirm first, which says the row's own sentence, the team named, and its end, not an invitation;
   its Join asks once. */
CASES.confirmOffered = async (pg, tj) => {
  const P = pg || PG, T = tj || TJM, asked = [];
  const press = async act => { const b = { getAttribute: a => (a === "data-join" ? act : null) }; T.wireTeamJoinEmpty({ querySelectorAll: () => [b] }); await Promise.resolve(b.onclick && b.onclick()); await new Promise(r => setTimeout(r, 10)); };
  hostOn(Object.assign({}, VIEWS.noteam, { invited: PAGE_OFFERED }), { signinJoin: n => { asked.push(n); return Promise.resolve({ joined: "accepted" }); } });
  storage.lsSet("eUiLang", "en");
  try {
    P.signinChanged(Object.assign({}, VIEWS.noteam, { invited: PAGE_OFFERED }), false);
    await P.signinAct("join", { getAttribute: k => (k === "data-signin-invite" ? "0" : null) });
    const h = T.inviteHeld(), html = words(T.teamJoinEmptyHtml());
    const first = asked.length === 0 && h.mode === "confirm" && !!h.offer && h.offer.offered === true && has(html, "Cleo has accepted the request to join Back office.")
      && !has(html, "invites this account") && has(html, "Join by ");
    await press("invite");
    return first && asked.join() === "0";
  } finally { hostOff(); storage.lsDel("eJoinToldOwed"); }
};

/* dji25: a row passed to the owner says its Join sends the request to the owner, by name, with no end, headed "Request to join";
   one accepted onto no team names no team; an ended one on no team says it ended; none puts "Team" where the team would be, English and
   Polish. The heading: "Request accepted" only where every row is a standing acceptance, "Request to join" where every row is a lead's
   Accept, else "Invitation". The confirm of a passed row says the same; neither says it waits before the press. */
CASES.pageOfferedKinds = async (pg, tj) => {
  const P = pg || PG, T = tj || TJM;
  const joins = h => (String(h).match(/data-signin-act="join" data-signin-invite="(\d+)"/g) || []).map(s => s.replace(/\D+/g, "")).join();
  const fill = (en, map) => Object.keys(map).reduce((a, k) => a.split(k).join(map[k]), en);
  const v = rows => Object.assign({}, VIEWS.noteam, { invited: rows });
  const pe = drawn(v(PAGE_PASSED), "en", pg), pp = drawn(v(PAGE_PASSED), "pl", pg), te = drawn(v(PAGE_TEAMLESS), "en", pg), tp = drawn(v(PAGE_TEAMLESS), "pl", pg);
  const ended = [Object.assign({}, PAGE_TEAMLESS[0], { ended: true })], ee = drawn(v(ended), "en", pg), ep = drawn(v(ended), "pl", pg);
  const passedEn = "This request needs the licence owner's approval: Olga. Select Join to send it.", passedPl = fill(tablePl("This request needs the licence owner's approval: {OWNER}. Select Join to send it."), { "{OWNER}": "Olga" });
  const teamlessEn = "Cleo has accepted this account's request.", teamlessPl = fill(tablePl("{LEAD} has accepted this account's request."), { "{LEAD}": "Cleo" });
  const endedPl = tablePl("The time to join ended on {DATE}.").split("{DATE}")[0];
  const noStandIn = h => !/ join Team\b|Zespół: Zespół|Team ended/.test(words(h));
  const H = P.signinInviteHeading, std = PAGE_OFFERED[0], inv = PAGE_OFFERED[1];
  const heads = H([std]) === "Request accepted" && H([std, PAGE_TEAMLESS[0]]) === "Request accepted" && H(PAGE_PASSED) === "Request to join"
    && H(ended) === "Request to join" && H([std, PAGE_PASSED[0]]) === "Request to join" && H([std, inv]) === "Invitation" && H([PAGE_PASSED[0], inv]) === "Invitation";
  const rows = has(words(pe.door), passedEn) && has(words(pe.acct), passedEn) && has(words(pp.acct), passedPl) && !has(words(pe.acct), "has accepted") && !has(words(pe.door), "Join by") && !has(words(pe.door) + words(pe.acct), "now waits")
    && joins(pe.door) === "0" && has(words(pe.acct), "Request to join") && !has(words(pe.acct), "Request accepted") && has(words(pp.acct), tablePl("Request to join"))
    && has(words(te.door), teamlessEn) && has(words(te.door), "Join by ") && has(words(tp.acct), teamlessPl) && has(words(te.acct), "Request accepted")
    && has(words(ee.door), "The time to join ended on ") && has(words(ep.acct), endedPl) && joins(ee.door) === ""
    && [pe.door, pe.acct, pp.acct, pp.full, te.door, te.acct, tp.acct, tp.full, ee.door, ep.acct].every(noStandIn);
  let confirm = false;
  hostOn(v(PAGE_PASSED), { signinJoin: () => Promise.resolve({ joined: "waiting" }) });
  storage.lsSet("eUiLang", "en");
  try {
    P.signinChanged(v(PAGE_PASSED), false);
    await P.signinAct("join", { getAttribute: k => (k === "data-signin-invite" ? "0" : null) });
    const h = T.inviteHeld(), html = words(T.teamJoinEmptyHtml());
    confirm = h.mode === "confirm" && !!h.offer && h.offer.passed === true && has(html, passedEn) && !has(html, "has accepted") && !has(html, "Join by") && !has(html, "now waits");
    const b = { getAttribute: a => (a === "data-join" ? "back" : null) };
    T.wireTeamJoinEmpty({ querySelectorAll: () => [b] }); await Promise.resolve(b.onclick && b.onclick()); await new Promise(r => setTimeout(r, 10));
  } finally { hostOff(); storage.lsDel("eJoinToldOwed"); }
  return heads && rows && confirm;
};
/* dji26: an offered row's Join that reached nobody keeps the row and says the service was not reached, not the invitation's refusal. */
CASES.pageOfferUnreached = async (pg) => {
  const P = pg || PG, v = Object.assign({}, VIEWS.noteam, { invited: PAGE_OFFERED }), line = "The sign-in service could not be reached.";
  hostOn(v, { signinJoin: () => Promise.resolve({ refused: "unreached" }) });
  storage.lsSet("eUiLang", "en");
  try {
    P.signinChanged(v, false);
    await P.signinJoinYes(0);
    const en = words(P.signinPanelHtml(P.signinDoor(P.signinNow())));
    storage.lsSet("eUiLang", "pl");
    const pl = words(P.signinPanelHtml(P.signinDoor(P.signinNow())));
    return has(en, line) && !has(en, "could not be accepted") && has(pl, tablePl(line)) && has(en, "Cleo has accepted");
  } finally { storage.lsSet("eUiLang", "en"); hostOff(); }
};

/* ---- the built page, in headless Chrome ----------------------------------------------------------------------------------- */
async function builtPage() {
  const E = require("./engine.js");
  E.ensureOutputs();
  const { default: puppeteer } = await import("puppeteer-core");
  const url = "file:///" + path.join(ROOT, "engine", "etiuda.html").replace(/\\/g, "/");
  const browser = await puppeteer.launch({ executablePath: E.browserPath("chrome"), headless: "new", args: ["--no-sandbox", "--disable-gpu", "--disable-dev-shm-usage"] });
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const out = { free: [], bubble: null };
  try {
    const open = async v => {
      const ctx = await browser.createBrowserContext();
      const page = await ctx.newPage();
      await page.setViewport({ width: 1280, height: 860, deviceScaleFactor: 1 });
      await page.emulateMediaFeatures([{ name: "prefers-reduced-motion", value: "reduce" }]);
      await page.evaluateOnNewDocument(c => {
        window.__deskStore = { eTourSeen: "1" }; window.__signinState = c; window.__signinCbs = []; window.__joins = [];
        window.E_HOST = { shown: true, lang: "en", deskRead: () => JSON.stringify(window.__deskStore), deskSave: t => { window.__deskStore = JSON.parse(t); return true; },
          signinState: () => window.__signinState, onSignin: fn => { window.__signinCbs.push(fn); return () => {}; }, buyState: () => ({ offer: true }),
          signinJoin: async n => { window.__joins.push(n); window.__signinState = Object.assign({}, window.__signinState, { invited: undefined, joinWait: "Bruno", asked: ["Bruno"] });
            return { joined: "waiting" }; } };
      }, v);
      await page.goto(url, { waitUntil: "domcontentloaded" });
      await sleep(1500);
      return { ctx, page };
    };
    const allText = page => page.evaluate(() => document.documentElement.outerHTML + [...document.querySelectorAll("input,textarea")].map(f => f.value).join(" ")
      + (navigator.clipboard ? "" : ""));
    for (const v of [VIEWS.noteam, VIEWS.asklead, VIEWS.none, VIEWS.full]) {
      const { ctx, page } = await open(Object.assign({}, v, { invited: PAGE_INVITED }));
      const shots = [await allText(page)];
      await page.evaluate(() => { const b = document.getElementById("signinBtn"); if (b && b.getClientRects().length) b.click(); });
      await sleep(300);
      shots.push(await allText(page));
      await page.evaluate(() => { const b = document.querySelector('[data-signin-act="account"]'); if (b) b.click(); });
      await sleep(700);
      shots.push(await allText(page));
      out.free.push(shots.every(codeFree) && /Ada invites this account to join Front desk\./.test(shots.join(" ")));
      await ctx.close();
    }
    /* A team this account leads: the bubble on a desk with no team, its one press reaching the shell with no confirm; no bubble on another team. */
    {
      const own = async list => {
        const { ctx, page } = await open(Object.assign({}, VIEWS.noteam, { own: list }));
        const r = await page.evaluate(async () => {
          const el = document.getElementById("eInviteAsk"), asked = [];
          const said = el ? { head: [...el.querySelectorAll("h3")].map(x => x.textContent).join("|"), row: [...el.querySelectorAll("[data-signin-own-row] span")].map(x => x.textContent).join("|") } : null;
          window.E_HOST.signinOwn = async n => { asked.push(n); window.__signinState = Object.assign({}, window.__signinState, { own: undefined }); return { joined: "accepted" }; };
          const j = el && el.querySelector('[data-signin-act="own"]');
          if (j) j.click();
          await new Promise(x => setTimeout(x, 500));
          return { said, asked: asked.join(), confirm: !!document.querySelector('.jx [data-join="invite"]'), up: !!document.getElementById("eInviteAsk") };
        });
        await ctx.close();
        return r;
      };
      const here = await own([{ n: 0, team: "Claims Porto" }]), there = await own([{ n: 0, team: "Claims Porto", leaves: { name: "Claims Lodz", leader: "Marta Lis" } }]);
      out.own = JSON.stringify(here) === JSON.stringify({ said: { head: "Your team", row: "This account leads Claims Porto." }, asked: "0", confirm: false, up: false }) && there.said === null;
    }
    /* The blue bubble from the account button, its Join, and the waiting line after it. */
    {
      const { ctx, page } = await open(Object.assign({}, VIEWS.noteam, { invited: PAGE_INVITED }));
      const b = await page.evaluate(() => {
        const el = document.getElementById("eInviteAsk");
        const join = el ? el.querySelector('[data-signin-act="join"][data-signin-invite="1"]') : null;
        return { there: !!el && el.classList.contains("bub-ask") && !el.hidden, joins: el ? el.querySelectorAll('[data-signin-act="join"]').length : 0, text: el ? el.textContent : "",
          pressed: false, join: !!join };
      });
      /* The sample's offer gives way to the Invitation bubble: an offer standing when the bubble is drawn again goes. */
      const offerGone = await page.evaluate(() => new Promise(r => {
        const o = document.createElement("div"); o.id = "eCatalogOffer"; o.className = "bub bub-ask e-offer"; document.body.appendChild(o);
        window.__signinCbs.forEach(fn => fn(window.__signinState));
        setTimeout(() => { const x = document.getElementById("eCatalogOffer"); r({ gone: !x || x.classList.contains("e-gone"), bubble: !!document.getElementById("eInviteAsk") }); }, 600);
      }));
      await page.evaluate(() => { const el = document.getElementById("eInviteAsk"); const j = el ? el.querySelector('[data-signin-act="join"][data-signin-invite="1"]') : null; if (j) j.click(); });
      await sleep(400);
      /* The Join in the bubble opens the confirm first and joins nothing; the confirm's own Join joins. */
      const asked = await page.evaluate(() => ({ joins: window.__joins.slice(), confirm: !!document.querySelector('.jx [data-join="invite"]'), bubble: !!document.getElementById("eInviteAsk") }));
      await page.evaluate(() => { const y = document.querySelector('.jx [data-join="invite"]'); if (y) y.click(); });
      b.pressed = b.join && asked.joins.length === 0 && asked.confirm && !asked.bubble;
      await sleep(400);
      const after = await page.evaluate(() => {
        window.__signinCbs.forEach(fn => fn(window.__signinState));
        const btn = document.getElementById("signinBtn"); if (btn) btn.click();
        return new Promise(r => setTimeout(() => r({ joins: window.__joins.slice(), bubble: !!document.getElementById("eInviteAsk"),
          panel: (document.getElementById("signinPanel") || {}).textContent || "" }), 300));
      });
      out.offerGone = offerGone.gone === true && offerGone.bubble === true;
      out.bubble = b.there && b.joins === 2 && /Ada invites this account to join Front desk\./.test(b.text) && b.pressed
        && after.joins.join() === "1" && !after.bubble && /The request to join is waiting\./.test(after.panel) && /The team leader confirms it next: Bruno/.test(after.panel);
      await ctx.close();
    }
  } finally { await browser.close(); }
  return out;
}

/* dji28: `leaves` kept from the answer, the address vouched or not, handed by place, and said on the row and on the confirm: one
   sentence for each name there is, the default name of a team counted as none; on a row that moves nobody, nothing. */
CASES.leaves = async (pg, tj) => {
  const P = pg || PG, T = tj || TJM, S = shellOf(), L = { name: "Claims Lodz", leader: "Marta Lis" };
  const read = S.signinInvitedOf([Object.assign({}, ANSWER_INVITED[0], { leaves: { name: "Claims Lodz", leader: "Marta Lis", team: TEAM } }), Object.assign({}, ANSWER_INVITED[1], { lead: { person: ANSWER_INVITED[1].lead.person, name: null }, leaves: L }),
    Object.assign({}, ANSWER_INVITED[0], { leaves: { name: null, leader: "<b>" } })]), view = S.signinInvitedView(read);
  const shell = JSON.stringify(view[0].leaves) === JSON.stringify(L) && JSON.stringify(view[1].leaves) === JSON.stringify(L) && view[1].confirm === true && view[1].lead === "" && view[1].team === "" && JSON.stringify(view[2].leaves) === JSON.stringify({ name: "", leader: "" });
  const EN_END = ", whose catalog stays in use until Front desk's arrives.", PL_END = " Jego katalog pozostaje w użyciu do czasu pojawienia się katalogu zespołu Front desk.";
  const EN_NEW = ", whose catalog stays in use until the new team's arrives.", PL_NEW = " Jego katalog pozostaje w użyciu do czasu pojawienia się katalogu nowego zespołu.";
  const said = [
    [L, "Front desk", "This account is on Claims Lodz, led by Marta Lis. Joining Front desk takes it off Claims Lodz" + EN_END, "To konto należy do zespołu Claims Lodz (prowadzi: Marta Lis). Dołączenie do zespołu Front desk oznacza odejście z zespołu Claims Lodz." + PL_END],
    [{ name: "Claims Lodz", leader: "" }, "Front desk", "This account is on Claims Lodz. Joining Front desk takes it off Claims Lodz" + EN_END, "To konto należy do zespołu Claims Lodz. Dołączenie do zespołu Front desk oznacza odejście z zespołu Claims Lodz." + PL_END],
    [{ name: "", leader: "Marta Lis" }, "Front desk", "This account is on Marta Lis's team. Joining Front desk takes it off that team" + EN_END, "To konto należy do zespołu, który prowadzi Marta Lis. Dołączenie do zespołu Front desk oznacza odejście z tamtego zespołu." + PL_END],
    [{ name: "Marta Lis's team", leader: "Marta Lis" }, "", "This account is on Marta Lis's team. Joining the new team takes it off that team" + EN_NEW, "To konto należy do zespołu, który prowadzi Marta Lis. Dołączenie do nowego zespołu oznacza odejście z tamtego zespołu." + PL_NEW],
    [{ name: "", leader: "" }, "Front desk", "This account is on another team. Joining Front desk takes it off that team" + EN_END, "To konto należy do innego zespołu. Dołączenie do zespołu Front desk oznacza odejście z tamtego zespołu." + PL_END],
    [{ name: "", leader: "" }, "", "This account is on another team. Joining the new team takes it off that team" + EN_NEW, "To konto należy do innego zespołu. Dołączenie do nowego zespołu oznacza odejście z tamtego zespołu." + PL_NEW],
    [L, "", "This account is on Claims Lodz, led by Marta Lis. Joining the new team takes it off Claims Lodz" + EN_NEW, "To konto należy do zespołu Claims Lodz (prowadzi: Marta Lis). Dołączenie do nowego zespołu oznacza odejście z zespołu Claims Lodz." + PL_NEW],
    [{ name: "Claims Lodz", leader: "" }, "", "This account is on Claims Lodz. Joining the new team takes it off Claims Lodz" + EN_NEW, "To konto należy do zespołu Claims Lodz. Dołączenie do nowego zespołu oznacza odejście z zespołu Claims Lodz." + PL_NEW],
  ];
  const off = [];
  try {
    /* The last four again on an invitation the leader has yet to confirm, which names neither the team nor the leader. */
    const unvouched = { lead: "", team: "", id: "", confirm: true };
    for (const [leaves, team, en, pl, over] of said.concat(said.filter(x => !x[1]).map(x => x.concat(unvouched)))) for (const [lang, want] of [["en", en], ["pl", pl]]) {
      const v = Object.assign({}, VIEWS.noteam, { invited: [Object.assign({}, PAGE_INVITED[0], { team: team, leaves: leaves }, over)] });
      hostOn(v, {}); P.signinChanged(v, false); hostOff();
      const d = drawn(v, lang, pg);
      d.full = drawn(Object.assign({}, v, VIEWS.none, { invited: v.invited }), lang, pg).full;
      if (![d.door, d.acct, d.full].every(h => words(h).split(want).length === 2)) off.push(lang + " row: " + words(d.acct));
      hostOn(v, {});
      storage.lsSet("eUiLang", lang);
      P.signinChanged(v, false);
      await P.signinAct("join", { getAttribute: k => (k === "data-signin-invite" ? "0" : null) });
      if (words(T.teamJoinEmptyHtml()).split(want).length !== 2) off.push(lang + " confirm: " + words(T.teamJoinEmptyHtml()));
      const b = { getAttribute: a => (a === "data-join" ? "back" : null) };
      T.wireTeamJoinEmpty({ querySelectorAll: () => [b] });
      if (b.onclick) await b.onclick();
    }
  } finally { storage.lsSet("eUiLang", "en"); hostOff(); storage.lsDel("eJoinToldOwed"); }
  const none = drawn(Object.assign({}, VIEWS.noteam, { invited: PAGE_INVITED }), "en", pg);
  if (off.length) console.log("    (" + off[0] + ")");
  return shell && !off.length && !has(words(none.acct), "This account is on") && !has(words(none.acct), "takes it off");
};
/* dji30: the teams the account leads, in the invitation's row: the designer's words, one line and one Join each, English and Polish. */
CASES.ownDrawn = () => {
  const off = [], leaves = { name: "Claims Lodz", leader: "Marta Lis" }, noOne = { name: "", leader: "" };
  const presses = h => (String(h).match(/data-signin-act="own" data-signin-own="(\d+)"/g) || []).map(s => s.replace(/\D+/g, "")).join();
  const say = (own, lang) => { const d = drawn(Object.assign({}, VIEWS.noteam, { own }), lang); return { door: words(d.door), acct: words(d.acct), doorJoins: presses(d.door), acctJoins: presses(d.acct) }; };
  const want = (what, ok) => { if (!ok) off.push(what); };
  const once = (h, s) => h.split(s).length === 2;
  for (const [lang, head, heads, one, bare, until] of [["en", "Your team", "Your teams", "This account leads Claims Porto.", "This account leads a team.", "Open until"],
    ["pl", "Własny zespół", "Własne zespoły", "Z tego konta prowadzony jest zespół Claims Porto.", "Z tego konta prowadzony jest zespół.", "Ważne do"]]) {
    const a = say([{ n: 0, team: "Claims Porto" }], lang);
    want(lang + " one", [a.door, a.acct].every(h => once(h, head) && once(h, one) && !has(h, heads) && !has(h, until) && !has(h, lang === "en" ? "Invitation" : "Zaproszenie")) && a.doorJoins === "0" && a.acctJoins === "0");
    const n = say([{ n: 1, team: "" }], lang);
    want(lang + " unnamed", once(n.door, bare) && once(n.acct, bare) && n.acctJoins === "1");
    const two = say([{ n: 0, team: "Claims Porto" }, { n: 1, team: "" }], lang);
    want(lang + " several", [two.door, two.acct].every(h => once(h, heads) && once(h, one) && once(h, bare)) && two.doorJoins === "0,1" && two.acctJoins === "0,1");
  }
  const EN = ", whose catalog stays in use until ", PL = " Jego katalog pozostaje w użyciu do czasu pojawienia się katalogu ";
  for (const [team, from, en, pl] of [
    ["Claims Porto", leaves, "This account leads Claims Porto. Joining Claims Porto takes this desk off Claims Lodz" + EN + "Claims Porto's arrives.", "Z tego konta prowadzony jest zespół Claims Porto. Dołączenie do zespołu Claims Porto oznacza odejście z zespołu Claims Lodz." + PL + "zespołu Claims Porto."],
    ["Claims Porto", { name: "Marta Lis's team", leader: "Marta Lis" }, "Joining Claims Porto takes this desk off Marta Lis's team" + EN + "Claims Porto's arrives.", "oznacza odejście z zespołu „Marta Lis”." + PL + "zespołu Claims Porto."],
    ["Claims Porto", noOne, "Joining Claims Porto takes this desk off its present team" + EN + "Claims Porto's arrives.", "oznacza odejście z obecnego zespołu." + PL + "zespołu Claims Porto."],
    ["", leaves, "This account leads a team. Joining your own team takes this desk off Claims Lodz" + EN + "your team's arrives.", "Z tego konta prowadzony jest zespół. Dołączenie do własnego zespołu oznacza odejście z zespołu Claims Lodz." + PL + "własnego zespołu."],
    ["", noOne, "Joining your own team takes this desk off its present team" + EN + "your team's arrives.", "Dołączenie do własnego zespołu oznacza odejście z obecnego zespołu." + PL + "własnego zespołu."]]) for (const [lang, line] of [["en", en], ["pl", pl]]) {
    const d = say([{ n: 0, team, leaves: from }], lang);
    want(lang + " leaves: " + line, once(d.acct, line) && d.acctJoins === "0" && !d.doorJoins && !has(d.door, lang === "en" ? "Your team" : "Własny zespół"));
  }
  /* On a desk of no team, whose account is on another's elsewhere, the panel and Account say what the account leaves, and nothing of a catalog. */
  for (const [team, from, en, pl] of [
    ["Claims Porto", leaves, "Joining Claims Porto takes you off Claims Lodz on all your computers.", "Dołączenie do zespołu Claims Porto oznacza opuszczenie zespołu Claims Lodz na wszystkich komputerach tego konta."],
    ["Claims Porto", noOne, "Joining Claims Porto takes you off your current team on all your computers.", "Dołączenie do zespołu Claims Porto oznacza opuszczenie obecnego zespołu na wszystkich komputerach tego konta."],
    ["", leaves, "Joining your own team takes you off Claims Lodz on all your computers.", "Dołączenie do własnego zespołu oznacza opuszczenie zespołu Claims Lodz na wszystkich komputerach tego konta."],
    ["", noOne, "Joining your own team takes you off your current team on all your computers.", "Dołączenie do własnego zespołu oznacza opuszczenie obecnego zespołu na wszystkich komputerach tego konta."]])
    for (const [lang, head, line, not] of [["en", "Your team", en, "catalog"], ["pl", "Własny zespół", pl, "katalog"]]) {
      const d = say([{ n: 0, team, leaves: from, noteam: true }], lang);
      want(lang + " elsewhere: " + line, [d.door, d.acct].every(h => once(h, head) && once(h, line)) && !has(d.door, not) && d.doorJoins === "0" && d.acctJoins === "0");
    }
  const none = say(undefined, "en");
  want("none", !has(none.door + none.acct, "Your team") && !none.acctJoins);
  if (off.length) console.log("    (" + off.join("; ") + ")");
  return !off.length;
};
/* dji31: the press hands the shell the place alone, and a refusal is said in words that name no invitation, until the next act. */
CASES.ownPress = async () => {
  const asked = [], v = Object.assign({}, VIEWS.noteam, { own: [{ n: 1, team: "Claims Porto" }] }), off = [];
  let answer = null;
  hostOn(v, { signinOwn: n => { asked.push(n); return Promise.resolve(answer); }, signinJoin: () => { asked.push("invite"); return Promise.resolve({}); } });
  storage.lsSet("eUiLang", "en");
  const press = n => PG.signinAct("own", { getAttribute: k => (k === "data-signin-own" ? String(n) : null) }), text = () => words(PG.signinPanelHtml(PG.signinDoor(PG.signinNow())));
  try {
    PG.signinChanged(v, false);
    for (const [kind, line] of [["door", "This team is no longer offered here, or this computer is already in a team, so nothing was sent."], ["join", "This team is no longer offered here, or this computer is already in a team, so nothing was sent."],
      ["stale", "Once the clock is right, try again."], ["unreached", "The sign-in service could not be reached."], ["signin", "Sign in again, then select Join."]]) {
      answer = { refused: kind };
      await press(1);
      const h = text();
      if (h.split(line).length !== 2 || has(h, "This invitation could not be accepted")) off.push(kind + ": " + h);
    }
    answer = { joined: "accepted" };
    await press(1);
    if (has(text(), "nothing was sent") || has(text(), "Sign in again, then")) off.push("kept: " + text());
    await press(7);
  } finally { hostOff(); }
  if (off.length) console.log("    (" + off.join("; ") + ")");
  return asked.join() === "1,1,1,1,1,1" && !off.length;
};
/* dji34: a team this account left is said in Account with the one press that asks for it again, by place; asked for, that it waits, with none; declined, that it was, with the press; a refusal in
   the words of a team no longer offered. */
CASES.again = async () => {
  const asked = [], off = [], view = again => Object.assign({}, VIEWS.noteam, { again });
  const want = (name, html, says, not) => { const w = words(html); if (!says.every(x => w.split(x).length === 2) || not.some(x => has(html, x))) off.push(name + ": " + w); };
  for (const [lang, left, led, none, asks, waits, press, no] of [["en", "This account left Claims Porto.", "This account left a team led by Marta Lis.", "This account left a team.", "The team leader decides on a request to join again.", "The request to join again is waiting for the team leader.", "Ask to join", "The request to join again was declined."],
    ["pl", "To konto opuściło zespół: Claims Porto.", "To konto opuściło zespół, który prowadzi Marta Lis.", "To konto opuściło zespół.", "O ponownym dołączeniu decyduje lider zespołu.", "Prośba o ponowne dołączenie czeka na decyzję lidera zespołu.", "Poproś o dołączenie", "Prośba o ponowne dołączenie została odrzucona."]]) {
    want(lang + " offered", drawn(view([{ n: 0, team: "Claims Porto", lead: "Marta Lis" }]), lang).acct, [left + " " + asks, press], [waits, "works with the catalogs on this computer", "katalogów na tym komputerze"]);
    want(lang + " led", drawn(view([{ n: 0, team: "", lead: "Marta Lis" }]), lang).acct, [led + " " + asks], []);
    want(lang + " nameless", drawn(view([{ n: 0, team: "", lead: "" }]), lang).acct, [none + " " + asks], []);
    want(lang + " asked", drawn(view([{ n: 0, team: "Claims Porto", lead: "Marta Lis", asked: true }]), lang).acct, [left + " " + waits], [asks, press, no]);
    want(lang + " declined", drawn(view([{ n: 0, team: "Claims Porto", lead: "Marta Lis", declined: true }]), lang).acct, [left + " " + no, press], [asks, waits]);
  }
  let answer = { joined: "waiting" };
  const v = view([{ n: 2, team: "Claims Porto", lead: "Marta Lis" }]);
  hostOn(v, { signinRejoin: n => { asked.push(n); return Promise.resolve(answer); } });
  storage.lsSet("eUiLang", "en");
  try {
    PG.signinChanged(v, false);
    const press = n => PG.signinAct("rejoin", { getAttribute: k => (k === "data-signin-again" ? String(n) : null) });
    await press(2); await press(5);
    answer = { refused: "join" };
    await press(2);
    if (!has(words(PG.signinPanelHtml(PG.signinDoor(PG.signinNow()))), "This team is no longer offered here")) off.push("refused");
    answer = { joined: "waiting" };
    await press(2);
  } finally { hostOff(); }
  if (off.length) console.log("    (" + off.join("; ") + ")");
  return asked.join() === "2,2,2" && !off.length;
};
/* dji29: a vouched Join's debt beside an order naming its team goes with no knock and stays gone once the door is shown, and stands while it is
   not; an order elsewhere that stood when the Join was made leaves it. The order read keeps `invited` only where it is true. */
CASES.knockMoved = () => {
  const S = shellOf(), door = { team: TEAM, lead: LEAD_KEY, rt: "1".repeat(32) }, held = to => ({ cert: {}, doors: [door], joinKnock: { team: TEAM, lead: LEAD_KEY }, orders: { joining: { team: to, name: "", leader: "", at: 5 }, off: [] } });
  const io = { held: held(TEAM), saved: 0, joins: [], told: 0 }, T = shellOf(null, io), took = T.signinJoinKnockNow(), other = S.signinJoinKnockOf(S.signinJoinSettle(Object.assign(held(OTHER_TEAM), { invited: S.signinInvitedOf(ANSWER_INVITED), asked: [], joinKnock: undefined }), 0, "accepted"), [{ n: 0 }]);
  const early = Object.assign(held(TEAM), { doors: [] }), first = S.signinJoinKnockOf(early, []), own = Object.assign(held(TEAM), { own: [{ team: TEAM }] }), led = S.signinJoinKnockOf(own, [{ n: 0 }]);
  const read = new Function(lineOf("const SIGNIN_OFF_MAX =") + "\n" + fnOf("function signinOrdersOf(") + "\nreturn signinOrdersOf;")(), j = { team: TEAM, name: "Front desk", leader: "Ada", at: 5 };
  return took === false && !io.held.joinKnock && io.saved === 1 && io.joins.length === 0 && !!io.held.orders.joining && other.n === 0
    && first.n === -1 && first.held === early && led.n === 0 && !led.held.joinKnock
    && read({ joining: Object.assign({ invited: true }, j) }).joining.invited === true && !("invited" in read({ joining: Object.assign({ invited: 1 }, j) }).joining);
};

/* dji33: the desk is on the team, or a request of its stands there: the debt goes with nothing knocked, and that team's door shown again later is not
   knocked. An order elsewhere given after the Join ends it, and so does any join or move this desk begins (each asks it where it begins). */
CASES.knockGone = () => {
  const door = { team: TEAM, lead: LEAD_KEY, rt: "1".repeat(32) }, held = () => ({ cert: {}, doors: [door], joinKnock: { team: TEAM, lead: LEAD_KEY } });
  const walk = (over, orders) => { const io = Object.assign({ held: Object.assign(held(), orders ? { orders } : {}), saved: 0, joins: [], told: 0 }, over), first = shellOf(null, io).signinJoinKnockNow();
    const gone = !io.held.joinKnock; Object.assign(io, { on: [], join: "" }); delete io.held.orders;
    return first === false && gone && shellOf(null, io).signinJoinKnockNow() === false && !io.joins.length; };
  const io = { held: held(), saved: 0, joins: [], told: 0 };
  shellOf(null, io).signinKnockGone();
  const asks = [fnOf("function signinDoorJoin("), fnOf("function signinMoveNow(")].map(t => { const at = t.indexOf("signinKnockGone();"); return at > 0 && at < t.indexOf("teamJoin = {"); });
  const other = shellOf(null, { held: held(), saved: 0, joins: [], told: 0, on: [OTHER_TEAM] }).signinJoinKnockNow();
  return walk({ on: [TEAM] }) && walk({ join: TEAM }) && walk({}, { joining: { team: OTHER_TEAM, name: "", leader: "", at: 5 }, off: [] }) && !("joinKnock" in io.held) && io.saved === 1 && asks.every(Boolean) && other === true;
};

/* ---- the run -------------------------------------------------------------------------------------------------------------- */
if (sliced) console.log("  (the slices did not load: " + sliced + ")");
if (knockSliced) console.log("  (the knock's slice did not load: " + knockSliced + ")");
const run = async (name, arg, arg2) => { try { return !sliced && (await CASES[name](arg, arg2)) === true; } catch (e) { console.log("    (" + name + " threw: " + e.message + ")"); return false; } };
let built = null;
try { built = sliced ? null : await builtPage(); } catch (e) { console.log("    (the built page threw: " + e.message + ")"); }
check(!!built && built.free.length === 4 && built.free.every(Boolean) && await run("pageCodeFree") && await run("preload"),
  "dji1 no desk screen holds the sign-in code (the built page's panel, Account and full door over a view carrying one; the same in bare node, Polish too), and the preload hands the page none");
check(await run("shellInvited") && await run("pageInvited"),
  "dji2 `invited` is read whole and handed by place without pseudonym or licence; each waiting invitation is drawn, who and which team, with one Join, in the panel, Account and the full door, Polish too");
check(!!built && built.offerGone === true, "dji2c the sample's offer gives way to the Invitation bubble: an offer standing when the bubble is drawn goes");
/* Moved: it said "its Join reaches the shell"; the Join in the bubble now opens the confirm, whose Join reaches the shell. */
check(!!built && built.bubble === true, "dji2b the built page hangs the invitations from the account button in a blue bubble; its Join opens the confirm and joins nothing, the confirm's Join reaches the shell, and the waiting line follows");
check(await run("join") && await run("pagePress"), "dji3 Join sends the existing ask, kind desk, the lead's person and the team, signed by the desk key over the service's bytes, through the service's door; the page hands only the place");
check(await run("settle") && await run("pageWait"), "dji4 a Join answered waiting leaves the desk in the drawn waiting state, with the line naming the provider and the lead, in the panel and Account");
check(await run("pagePress"), "dji5 a refused Join says so in one line, where it was pressed, until the next act");
check(await run("confirmFirst"), "dji12 the row's Join opens the confirm first and asks the shell nothing: the confirm names the team by the invitation's name and holds its id, Cancel asks nothing, and only the confirm's Join asks, once, with the invitation's place");
check(await run("handoff"), "dji6 Buy's handoff to the order page is unchanged in shape: the fragment the shell builds from its own view");
check(await run("pageWords"), "dji6b the door's and Account's words say how a seat comes now: a lead's invitation to the address, or a purchase where Buy is shown; signed out, Buy says signing in comes first");
check(await run("nameless"), "dji8 a lead with no name: the wait, the invitation and the confirm take their nameless forms, nothing stands in for the name, no sentence repeats the team's lead, English and Polish");
check(await run("knockOnce"), "dji9 a Join left waiting, then the renewal that brings the seat and that team's door, knocks that door exactly once, as the accepted Join does; the renewal asks it");
check(await run("knockNone"), "dji10 a renewal whose seat brings no door for that team knocks nothing and leaves the owed knock as it was; the door arriving later knocks then");
/* Moved: an accepted Join with a team now sets joinKnock (surviving a failed renewal); an accepted Join with no team clears an older one. */
check(await run("knockNoMore"), "dji11 the renewals after the knock knock no more; an accepted Join with a team owes its knock until joined, one without a team clears an older one, and a refused, full or unreached one leaves it");
check(await run("knockAccepted"), "dji13 an accepted Join sets joinKnock so the knock survives a failed renewal after Join and fires once a later renewal hands the door");
check(await run("knockOwnLead"), "dji15 the knock is owed by team and the inviting lead's key: another lead's door under the same team id, handed first, is not knocked; an invitation naming no key owes none");
check(await run("knockConfirmed"), "dji16 an invitation naming no team and no key is joined by the ask alone and knocks nothing while it waits; the seated answer naming the door its confirmation seated, on that licence, knocks it once; a vouched Join's knock is as before");
check(await run("knockOffered"), "dji17 a Join of an invitation naming no team and no key answered accepted (an Accept that waited for the person) knocks nothing until the seated answer names the door its confirmation seated, then that door once");
check(await run("knockConfirmLapse"), "dji18 the wait on a confirmation lapses with the request: kept within its days, gone at a renewal past them, and a door named after knocks nothing");
check(await run("pageFull"), "dji14 a Join refused full keeps the invitation and says truthfully that no desk seat is free, English and Polish");
check(await run("pageSignin"), "dji19 a Join answered signin keeps the invitation and says one sentence, English and Polish: sign in again, then Join");
check(await run("joinRemoved"), "dji27 a Join answered removed is read as itself, the invitation taken off, and says the designer's Join form of the removal, English and Polish, never asking for a new invitation");
check(await run("shellOffered"), "dji20 a lead's Accept waiting for this person's press is kept as offered, handed to the page by place marked offered and ended at its end by the desk's clock, with no key or pseudonym; rows never offered as before; its Join is the invitation's ask");
check(await run("offerSettle"), "dji21 an offered row's Join answered waiting is a request again: the row goes, nothing is owed, the lead is among the asked, and the page is told; refused is told as ended; accepted owes its knock; full keeps the row; the Join refuses an ended row before it sends");
check(await run("pageOffered"), "dji22 an offered row is drawn with its own line, its end and a Join, in the panel, Account and the full door, Polish too; once ended, the line says so and no Join is drawn");
check(await run("pageOfferSaid"), "dji23 an offered row's Join that became a request again, or was refused, is said in one line where it was pressed, English and Polish, never as the invitation's refusal");
check(await run("confirmOffered"), "dji24 an offered row's Join opens the confirm first, naming the acceptance and its end, and its Join asks once");
check(await run("pageOfferedKinds"), "dji25 a row passed to the owner says its Join sends the request to the owner, headed as a request, and its confirm says the same; one on no team names none; no stand-in for the team, English and Polish; the heading follows the rows");
check(await run("pageOfferUnreached"), "dji26 an offered row's Join that reached nobody keeps the row and says the service was not reached");
check(await run("leaves"), "dji28 an invitation to someone on another team says on its row and on its confirm which team the Join takes them off, whole sentences where a name is not kept, English and Polish; any other invitation says nothing of it");
check(await run("joinCannot"), "dji32 a Join answered cannot-join is read as itself, the invitation taken off, and says that this account cannot join this team and nothing was changed, English and Polish; any other refusal keeps the general sentence");
check(await run("knockGone"), "dji33 a knock still owed goes unpaid once the desk is on that team or asking there, once a later order names another team, and once any join or move begins; that team's door shown afterwards is not knocked");
check(await run("ownDrawn"), "dji30 a team the account leads is drawn in the invitation's row with its own heading, line and Join, in the panel and Account on a desk with no team, several under one heading; on another team in Account alone with what the Join takes this desk off, a whole sentence for each name not kept, English and Polish");
check(!!built && built.own === true && await run("ownPress"), "dji31 its Join, in the bubble too, asks the shell at once by place with no confirm; a refusal is said in words that name no invitation, and goes with the next act");
check(await run("again"), "dji34 a team this account left is said in Account by its name or its leader's, with one press that asks for it again; asked for, it says that the request waits for the team leader; a refusal is said in the words of a team no longer offered");
check(await run("knockMoved"), "dji29 a Join that moved the person owes no knock once the order names the team, and the order keeps that an invitation made it");
check(await run("noPaste"), "dji7 no paste field outside the empty desk: Settings, the Library and the Menu draw no Join a team, and no request card offers the paste");

/* ---- the plants ----------------------------------------------------------------------------------------------------------- */
async function plantShell(id, swap, name, line) {
  let red = false;
  SHELL_SWAP = swap;
  try { red = (SHELL + "\n" + KNOCK).split(swap[0]).length === 2 && !(await run(name)); } finally { SHELL_SWAP = null; }
  check(red, id + " " + line);
}
async function plantPage(id, swap, name, line, src) {
  let red = false, why = "";
  try { const mod = await planted(src || SIGNIN, swap, "signin.js"); red = !(await run(name, mod)); } catch (e) { why = e.message; }
  check(red, id + " " + line + (why ? " (" + why + ")" : ""));
}
if (!PLANTS_OFF && !sliced) {
  await plantShell("djp1", ["if (!/^[0-9a-f]{64}$/.test(String(lead.person))) continue; /* plant:invited-person */", ""], "shellInvited", "invited-person cut: a row naming no pseudonym would be kept");
  await plantShell("djp2", ["const SIGNIN_ASK_LINE = \"etiuda-licence-ask\"; /* plant:ask-line */", "const SIGNIN_ASK_LINE = \"etiuda-licence-ask-status\";"], "join", "ask-line changed: the signature would be another route's");
  await plantShell("djp3", ["return Object.assign({ kind: \"desk\", key: String(desk), licence: inv.licence, lead: inv.lead.person }, inv.team ? { team: inv.team } : {}, { t: t, sig: sig }); /* plant:join-body */",
    "return { kind: \"desk\", key: String(desk), licence: inv.licence, lead: inv.lead.person, t: t, sig: sig };"], "join", "join-body without the team: the ask would name none");
  await plantShell("djp4", ["if (res.status === 200 && j && j.ok === true && (j.state === \"accepted\" || j.state === \"waiting\")) return j.state; /* plant:join-answer */",
    "if (res.status === 200 && j && j.ok === true) return \"accepted\";"], "join", "join-answer: a waiting answer would read as accepted");
  await plantShell("djp5", ["if (said === \"waiting\") Object.assign(out, { joinWait: lead }, lead === \"-\" || asked.indexOf(lead) >= 0 ? {} : { asked: asked.concat([lead]).slice(0, 8) }); /* plant:join-wait */", ""],
    "settle", "join-wait cut: a confirm waiting would leave the desk saying nothing waits");
  await plantShell("djp6", ["storeServiceAt(\"ask\")].indexOf(String(url)) < 0", "].indexOf(String(url)) < 0"], "join", "the service's door without ask: the Join would never leave");
  await plantShell("djp7", ["return list.map((x, n) => Object.assign({ n: n, lead: x.lead.name, team: x.label || \"\", id: x.team || \"\", until: x.until }, x.confirm ? { confirm: true } : {}, x.leaves ? { leaves: x.leaves } : {})); /* plant:invited-view */",
    "return list.map((x, n) => Object.assign({ n: n, lead: x.lead.name, team: x.label || \"\", id: x.team || \"\", until: x.until, person: x.lead.person }, x.confirm ? { confirm: true } : {}));"],
    "shellInvited", "invited-view handing the pseudonym: the page would hold the lead's key");
  await plantShell("djp16", ["if (w === \"-\") return ans && !(ans.holding && [\"team\", \"org\", \"own\"].indexOf(ans.holding.on) >= 0) ? w : \"\"; /* plant:join-wait-nameless */", ""],
    "nameless", "join-wait-nameless cut: a nameless wait would be dropped at the next answer");
  await plantShell("djp17", ["Object.assign(out, { joinWait: lead }, lead === \"-\" || asked.indexOf(lead) >= 0 ? {} : { asked: asked.concat([lead]).slice(0, 8) });",
    "Object.assign(out, { joinWait: lead }, asked.indexOf(lead) >= 0 ? {} : { asked: asked.concat([lead]).slice(0, 8) });"], "nameless", "the nameless mark written among the leads: the door would name \"-\"");
  await plantShell("djp20", ["const d = team && lead ? (shown || []).find(x => held.doors[x.n] && held.doors[x.n].team === team && held.doors[x.n].lead === lead) : null; /* plant:knock-team */", "const d = null;"],
    "knockOnce", "knock-team cut: the seat and the door would arrive and nothing would knock");
  await plantShell("djp21", ["const d = team && lead ? (shown || []).find(x => held.doors[x.n] && held.doors[x.n].team === team && held.doors[x.n].lead === lead) : null; /* plant:knock-team */",
    "const d = team ? (shown || []).find(x => held.doors[x.n]) : null;"], "knockNone", "knock-team loosened: another team's door would be knocked");
  await plantShell("djp22", ["delete out.joinKnock; /* plant:knock-once */", ""], "knockNoMore", "knock-once cut: every renewal after would knock again");
  await plantShell("djp25", ["else if (said === \"accepted\") delete out.joinKnock; /* plant:knock-accepted */", ""], "knockNoMore", "knock-accepted cut: an accepted Join without a team would still owe another team's knock");
  await plantShell("djp23", ["if ((said === \"waiting\" || said === \"accepted\") && inv.team && inv.lead.key) out.joinKnock = signinKnockOwed(held, inv.team, inv.lead.key); /* plant:join-knock */", ""], "knockOnce", "join-knock cut: a waiting Join would owe no knock");
  await plantShell("djp31", ["if ((said === \"waiting\" || said === \"accepted\") && inv.team && inv.lead.key) out.joinKnock = signinKnockOwed(held, inv.team, inv.lead.key); /* plant:join-knock */", "if (said === \"waiting\" && inv.team && inv.lead.key) out.joinKnock = signinKnockOwed(held, inv.team, inv.lead.key);"], "knockAccepted", "join-knock without accepted: a failed renewal after Join would lose its knock");
  await plantShell("djp32", ["if ((said === \"waiting\" || said === \"accepted\") && !inv.team && !inv.lead.key) out.joinConfirm = { licence: inv.licence, at: Number.isSafeInteger(now) ? now : Date.now() }; /* plant:join-confirm */", ""], "knockConfirmed", "join-confirm cut: a confirmed request would never knock");
  await plantShell("djp36", ["if ((said === \"waiting\" || said === \"accepted\") && !inv.team && !inv.lead.key) out.joinConfirm = { licence: inv.licence, at: Number.isSafeInteger(now) ? now : Date.now() }; /* plant:join-confirm */", "if (said === \"waiting\" && !inv.team && !inv.lead.key) out.joinConfirm = { licence: inv.licence };"], "knockOffered", "join-confirm only on waiting: a press completing an offered Accept would never knock");
  await plantShell("djp37", ["if (out.joinConfirm && !(now - out.joinConfirm.at <= SIGNIN_CONFIRM_MS)) delete out.joinConfirm; /* plant:confirm-ends */", ""], "knockConfirmLapse", "confirm-ends cut: a wait long past its request would still knock");
  await plantShell("djp86", ["const gone = !!team && (on === true || (!!want && want.team !== team && want.at !== k.over)); /* plant:knock-gone */", "const gone = false;"], "knockGone", "knock-gone cut: a desk taken off the team later would knock at it with no press");
  await plantShell("djp33", ["if (ans.cert) signinConfirmKnock(out, ans.confirmed); /* plant:confirm-settle */", ""], "knockConfirmed", "confirm-settle cut: the answer naming the door would knock nothing");
  await plantShell("djp34", ["if (!c || !confirmed || confirmed.licence !== c.licence) return; /* plant:confirm-licence */", "if (!c || !confirmed) return;"], "knockConfirmed", "confirm-licence loosened: a door on another licence would be knocked");
  await plantShell("djp35", ["if (!/^t-[0-9a-f]{16}$/.test(String(v.team)) || !/^[0-9a-f]{64}$/.test(String(v.key))) return null; /* plant:confirmed-shape */", ""], "knockConfirmed", "confirmed-shape cut: a door out of shape would be kept");
  await plantShell("djp71", ["  if (res.status === 403 && j && j.reason === \"removed\") return \"removed\"; /* plant:join-removed */", ""], "joinRemoved", "join-removed cut: a removed person's Join would read as an invitation refused");
  await plantShell("djp84", ["  if (res.status === 409 && j && j.reason === \"cannot-join\") return \"cannot-join\"; /* plant:join-cannot */\n", ""], "joinCannot", "join-cannot cut: a Join the service will not take would read as an invitation refused");
  await plantShell("djp38", ["if (res.status === 403 && j && j.reason === \"signin\") return \"signin\"; /* plant:join-signin */", ""], "join", "join-signin cut: a 403 signin answer would read as refused");
  await plantShell("djp28", ["if (res.status === 409 && j && j.reason === \"full\") return \"full\"; /* plant:join-full */", ""], "join", "join-full cut: a 409 full answer would read as refused");
  await plantShell("djp29", ["if (!inv || said === \"unreached\" || said === \"stale\" || said === \"full\" || said === \"signin\") return held; /* plant:join-stale-kept */", "if (!inv || said === \"unreached\" || said === \"stale\" || said === \"signin\") return held;"], "settle", "join-full-kept cut: a full answer would drop the invitation");
  await plantShell("djp39", [", e.offered === true && e.confirm !== true ? Object.assign({ offered: true }, e.passed === true ? { passed: true } : {}) : {}, /* plant:invited-offered */", ","], "shellOffered", "invited-offered cut: the Accept would read as an invitation");
  await plantShell("djp40", ["list[i] && list[i].offered ? ", "false ? "], "shellOffered", "offered-view cut: the page would not be told the row is an Accept");
  await plantShell("djp41", ["now >= list[i].until ? { ended: true } : {}", "{}"], "shellOffered", "offered-view without its end: an ended Accept would still be drawn with a Join");
  await plantShell("djp42", ["if (!inv || !inv.offered || said !== \"waiting\") return signinJoinSettle(held, n, said, now); /* plant:offer-settle */", "return signinJoinSettle(held, n, said, now);"], "offerSettle", "offer-settle cut: a request again would wait on a confirm and owe a knock");
  await plantShell("djp43", ["return lead && asked.indexOf(lead) < 0 ? Object.assign(out, { asked: asked.concat([lead]).slice(0, SIGNIN_ASKED_MAX) }) : out; /* plant:offer-asked */", "return out;"], "offerSettle", "offer-asked cut: the request again would name no lead");
  await plantShell("djp44", ["return said === \"waiting\" ? { refused: \"offer-waiting\" } : said === \"refused\" ? { refused: \"offer-refused\" } : null; /* plant:offer-said */", "return null;"], "offerSettle", "offer-said cut: the page would say the invitation's words");
  await plantShell("djp56", ["Object.assign({ offered: true }, e.passed === true ? { passed: true } : {})", "{ offered: true }"], "shellOffered", "invited-offered without its passed mark: a row passed to the owner would read as the lead's");
  await plantShell("djp57", ["list[i].passed ? { passed: true } : {}, ", ""], "shellOffered", "offered-view without its passed mark: the page would not be told the row passed to the owner");
  await plantShell("djp70", ["  if (inv.passed && said === \"waiting\") return { refused: \"offer-passed\" }; /* plant:offer-passed */\n", ""], "offerSettle", "offer-passed cut: a passed row's press would be said as a request waiting again, not as now with the owner");
  await plantShell("djp58", ["  if (said === \"unreached\") return { refused: \"unreached\" }; /* plant:offer-unreached */\n", ""], "offerSettle", "offer-unreached cut: an offered Join that reached nobody would be told to ask for a new invitation");
  for (const [id, k, from, to, line] of [["djp45", "join", "  if (inv.offered && Date.now() >= inv.until) return { refused: \"offer-ended\" }; /* plant:offer-ended-press */\n", "", "offer-ended-press cut: an ended Accept would be pressed"],
    ["djp72", "join", " || said === \"removed\" || said === \"cannot-join\" ? said : \"join\" }); /* plant:join-removed-told */", " || said === \"cannot-join\" ? said : \"join\" });", "join-removed-told cut: the page would be told the invitation was refused"],
    ["djp83", "join", " || said === \"cannot-join\" ? said", " ? said", "join-removed-told without cannot-join: the page would say the general sentence"],
    ["djp46", "view", "signinOfferedView(signinInvitedView(held.invited), held.invited, now)", "signinInvitedView(held.invited)", "view-offered cut: the page's view would carry no offered mark"]]) {
    let red = false;
    WIRE_SWAP = [k, from, to];
    try { red = WIRE[k].split(from).length === 2 && !(await run(id === "djp72" ? "joinRemoved" : id === "djp83" ? "joinCannot" : k === "join" ? "offerSettle" : "shellOffered")); } finally { WIRE_SWAP = null; }
    check(red, id + " " + line);
  }
  await plantPage("djp73", ["  if(k===\"removed\") return '<p class=\"sgn-cap sgn-join-no\" role=\"status\">'+esc(t(\"This account was removed from this team's licence, so it cannot join the team. The licence's owner or an administrator can add it again.\"))+'</p>'; /* plant:join-removed-said */\n", ""], "joinRemoved", "join-removed-said cut: a removed person's Join would be told to ask for a new invitation");
  await plantPage("djp85", ["  if(k===\"cannot-join\") return '<p class=\"sgn-cap sgn-join-no\" role=\"status\">'+esc(t(\"This account cannot join this team. Nothing was changed.\"))+'</p>'; /* plant:join-cannot-said */\n", ""], "joinCannot", "join-cannot-said cut: a Join the service will not take would be told to ask for a new invitation");
  await plantPage("djp47", [", offered:x.offered===true, passed:x.offered===true && x.passed===true, ended:x.offered===true && x.ended===true}, leaves(x.leaves))); /* plant:read-offered */", "}, leaves(x.leaves)));"], "pageOffered", "read-offered cut: an Accept would be drawn as an invitation");
  await plantPage("djp48", ["if(x.offered) return signinOfferedLine(x); /* plant:offered-line */", ""], "pageOffered", "offered-line cut: an Accept would say it invites");
  await plantPage("djp49", ["if(x.ended) return \"\"; /* plant:offered-no-join */", ""], "pageOffered", "offered-no-join cut: an ended Accept would be drawn with a Join");
  await plantPage("djp50", ["if(x.ended) return named(", "if(0) return named("], "pageOffered", "offered-ended-line cut: an ended Accept would not say it ended");
  await plantPage("djp51", ["if(k===\"offer-ended\") return", "if(0) return"], "pageOfferSaid", "offer-ended-said cut: a refused Accept would read as a refused invitation");
  await plantPage("djp52", ["if(k===\"offer-waiting\") return", "if(0) return"], "pageOfferSaid", "offer-waiting-said cut: a request again would read as a refused invitation");
  await plantPage("djp55", ["if(r.length && r.every(x=>x.offered && !x.passed && !x.ended)) return t(\"Request accepted\"); /* plant:offered-heading */", ""], "pageOffered", "offered-heading cut: an Accept would be headed Invitation");
  await plantPage("djp53", ["offered:x.offered===true, passed:x.passed===true, fromSel:", "fromSel:"], "confirmOffered", "confirm-offered-pass cut: the confirm would name an invitation");
  await plantPage("djp59", [", passed:x.offered===true && x.passed===true", ""], "pageOfferedKinds", "read-offered without passed: a row passed to the owner would read as the lead's acceptance");
  await plantPage("djp60", ["if(x.passed) return x.lead ?", "if(0) return x.lead ?"], "pageOfferedKinds", "offered-passed-line cut: a row passed to the owner would say the lead accepted");
  await plantPage("djp61", ["const line=team ? named(", "const line=1 ? named("], "pageOfferedKinds", "offered-teamless cut: a row on no team would name an empty team");
  await plantPage("djp62", ["team ? named(t(\"The time to join {TEAM} ended on {DATE}.\"),\"{TEAM}\",team) : t(\"The time to join ended on {DATE}.\")",
    "named(t(\"The time to join {TEAM} ended on {DATE}.\"),\"{TEAM}\",x.team||t(\"Team\"))"], "pageOfferedKinds", "offered-ended-line with its stand-in: an ended row on no team would name Team");
  await plantPage("djp63", ["return r.length && r.every(x=>x.offered) ? t(\"Request to join\") : t(\"Invitation\"); /* plant:offered-heading-request */", "return t(\"Invitation\");"], "pageOfferedKinds", "offered-heading-request cut: rows no longer standing would be headed Invitation");
  await plantPage("djp71", ["if(k===\"offer-passed\") return", "if(0) return"], "pageOfferSaid", "offer-passed-said cut: a passed row's press would read as a refused invitation");
  await plantPage("djp64", ["if(k===\"offer-refused\") return", "if(0) return"], "pageOfferSaid", "offer-refused-said cut: a refused Accept would read as a refused invitation");
  await plantPage("djp65", ["if(k===\"unreached\") return", "if(0) return"], "pageOfferUnreached", "offer-unreached-said cut: an offered Join that reached nobody would be told to ask for a new invitation");
  await plantPage("djp66", ["passed:x.passed===true, fromSel:", "fromSel:"], "pageOfferedKinds", "confirm-passed-pass cut: the confirm of a passed row would say the lead accepted");
  for (const [id, swap, k, line] of [["djp54", ["who:o.offered ? offeredWho(lead, team, o.passed===true) : ", "who:"], "confirmOffered", "confirm-offered cut in team-join.js: the confirm would say the lead invites"],
    ["djp67", ["if(passed) return lead ?", "if(0) return lead ?"], "pageOfferedKinds", "confirm-passed cut in team-join.js: the confirm of a passed row would say the lead accepted"],
    ["djp68", [" && !o.passed /* plant:confirm-passed-sub */", ""], "pageOfferedKinds", "confirm-passed-sub cut in team-join.js: the confirm of a passed row would give a time to join"],
    ["djp69", ["passed:x.offered===true && x.passed===true, origin:", "origin:"], "pageOfferedKinds", "confirm-passed kept cut in team-join.js: the confirm would not know the row passed to the owner"],
    ["djp72", ["  joinMode=\"confirm\"; /* plant:email-confirm-first */\n", "  joinMode=\"\";\n"], "confirmFirst", "email-confirm-first cut in team-join.js: the row's Join would open no confirm"]]) {
    let red = false, why = "";
    try {
      if (TEAMJOIN.split(swap[0]).length !== 2) throw new Error("plant anchor not in team-join.js once");
      const tjUrl = "data:text/javascript;base64," + Buffer.from(TEAMJOIN.replace(swap[0], swap[1]).replace(/from "\.\//g, 'from "' + DIR)).toString("base64");
      const tj = await import(tjUrl);
      const pg = await import("data:text/javascript;base64," + Buffer.from(SIGNIN.replace('from "./team-join.js"', 'from "' + tjUrl + '"').replace(/from "\.\//g, 'from "' + DIR)).toString("base64"));
      red = !(await run(k, pg, tj));
    } catch (e) { why = e.message; }
    check(red, id + " " + line + (why ? " (" + why + ")" : ""));
  }
  {
    let red = false;
    RENEW_SWAP = ["  if (typeof signinJoinKnockNow === \"function\") signinJoinKnockNow(); /* plant:knock-renew */\n", ""];
    try { red = RENEW_NOW.split(RENEW_SWAP[0]).length === 2 && !(await run("knockOnce")); } finally { RENEW_SWAP = null; }
    check(red, "djp24 knock-renew cut in signinRenewNow: no renewal would ask the owed knock");
  }
  {
    let red = false;
    PRELOAD_SWAP = ["delete o.code; /* plant:page-view-code */", ""];
    try { red = !(await run("preload")); } finally { PRELOAD_SWAP = null; }
    check(red, "djp8 page-view-code cut in the preload: the page would be handed the code");
  }
  await plantPage("djp9", ["invited: signedIn ? signinInvitedRead(o.invited) : [], /* plant:read-invited */", "invited: [],"], "pageInvited", "read-invited cut: no invitation would be drawn");
  await plantPage("djp10", ["if(d.invited && d.invited.length) h+=signinInvitedHtml(d.invited, d.joinSaid); /* plant:panel-invited */", ""], "pageInvited", "panel-invited cut: the panel would draw no Join");
  /* djp11 and djp12 anchors were "signinJoinRefused=!!(r && r.refused)"; the refusal now keeps its kind, the clock's "stale" among them. */
  await plantPage("djp11", ["return signinCall(\"signinJoin\", n).then(r=>{ signinJoinRefused=r && r.refused ? String(r.refused) : false; signinChanged(signinNow(), false); return r; }); /* plant:join-act */",
    "return Promise.resolve(null);"], "pagePress", "join-act cut: a press would ask the shell nothing");
  await plantPage("djp12", ["signinJoinRefused=r && r.refused ? String(r.refused) : false;", "signinJoinRefused=false;"], "pagePress", "the refusal unsaid: a refused Join would look like nothing happened");
  await plantPage("djp13", ["const waitingOnLead=!!(v.askLead || signinNoSeat(v) || v.joinWait); /* B-3a feeds this */ /* plant:door-waiting-noseat */",
    "const waitingOnLead=!!(v.askLead || signinNoSeat(v)); /* B-3a feeds this */ /* plant:door-waiting-noseat */"], "pageWait", "door-waiting without the Join's wait: the door would not wait on the lead");
  await plantPage("djp14", ["if(v.joinWait && !signinSeatTaken(ds)) return {moment:\"joinwait\", ident, say:signinJoinWaitWords(v), acts:[{act:\"check\", label:t(\"Check now\")}, acct]}; /* plant:joinwait-moment */", ""],
    "pageWait", "joinwait-moment cut: the panel would not say the request waits for the lead's confirm");
  await plantPage("djp15", ["return [t(\"No Etiuda licence has a seat for this account.\"), buyOffered() ? t(\"Signed in. A seat needs a team leader's invitation by email, or a purchase. Another account can be used instead.\")",
    "return [t(\"No Etiuda licence has a seat for this account.\"), false ? t(\"Signed in. A seat needs a team leader's invitation by email, or a purchase. Another account can be used instead.\")"],
    "pageWords", "the purchase named where Buy is not shown, or not where it is: the words would not follow Buy");
  await plantPage("djp18", ["    : !team ? named(t(\"{LEAD} invites this account.\"),\"{LEAD}\",x.lead) : named(x.lead ? named(t(\"{LEAD} invites this account to join {TEAM}.\"),\"{LEAD}\",x.lead) : t(\"This account is invited to join {TEAM} by its team leader.\"),\"{TEAM}\",team); /* plant:invite-nameless */",
    "    : named(named(t(\"{LEAD} invites this account to join {TEAM}.\"),\"{LEAD}\",x.lead||t(\"The team leader\")),\"{TEAM}\",x.team||t(\"Team\"));"], "nameless", "invite-nameless: a stand-in in the name's place");
  await plantPage("djp26", ["    openInviteConfirm({n:n, lead:x.lead, name:x.team, team:x.id, until:x.until ? doorDay(x.until, Date.now()) : \"\", origin:inBub ? null : btn,",
    "    signinJoinYes(n); if(0) openInviteConfirm({n:n, lead:x.lead, name:x.team, team:x.id, until:x.until ? doorDay(x.until, Date.now()) : \"\", origin:inBub ? null : btn,"],
    "confirmFirst", "join-confirm-first: the row's Join would join at once, before any confirm");
  await plantPage("djp27", ["id:/^t-[0-9a-f]{16}$/.test(String(x.id)) ? String(x.id) : \"\",", "id:\"\","], "confirmFirst", "read-invited without the id: a Join from the confirm would owe its team nothing");
  await plantPage("djp19", ["const hasName=!!v.joinWait && v.joinWait!==\"-\"; /* plant:wait-nameless */", "const hasName=!!v.joinWait;"], "nameless", "wait-nameless: the named confirm line with nothing to name");
  await plantPage("djp30", ["if(k===\"full\") return '<p class=\"sgn-cap sgn-join-no\" role=\"status\">'+esc(t(\"No seat is free on this licence. Select Join again when one is free.\"))+'</p>'; /* plant:join-full-said */", ""], "pageFull", "join-full-said cut: a full Join would fall through to the generic refused wording");
}

console.log((failed ? "FAIL" : "ok") + " desk-join-invited: " + (asserted - failed) + "/" + asserted + " checks"
  + (asserted !== EXPECTED ? " (expected " + EXPECTED + ": the run did not complete)" : ""));
process.exit(asserted !== EXPECTED ? Math.max(1, Math.min(failed, 63)) : Math.min(failed, 63));
