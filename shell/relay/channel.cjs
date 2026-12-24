"use strict";
/* THE RELAY'S CHANNEL LAYER, the same code for both shells: the desk's shell requires it, and Studio takes it through its
   pin. It keeps a local mirror of the team folder in step with the relay, so every reader and writer above it works on
   the mirror as it works on a share, and nothing above it changes (the design note's section 1).

   OUT: a whole file this program writes in its own place in the mirror is sealed under the team key, signed and uploaded.
   A .tmp, the name an atomic write uses before its rename, is never sent; neither is a file the layer itself wrote from a
   download (an echo). What waits while the relay does not answer is the outbox: the files of this program's own place
   whose bytes differ from what it last sent, which go after the catch-up. Each upload names the blob it replaces, so the
   relay keeps one per chain. A file written again after its deletion names that deletion; where the relay has let the
   deletion go, its keep over, it refuses the name as superseded and says of the deletion's own id that it expired. No blob
   of that chain is served then, so the program forgets the deletion and the file goes at once as the first of a chain of
   its own, a file of its own place and an invitation's copy alike, with no step by anyone (S-readd-late and N3 of the reviews
   of F1). Where the relay says the deletion was superseded instead, a newer blob of the chain is live, and the file
   waits as any refusal that lifts.

   IN: each blob is fetched and judged through blob.cjs, the trust taken only from the signed team file this program holds
   (E1, E2): the lead's key is the pin, the desks' keys the signed roster of the blob's epoch, and the relay's own list is
   never read. Once a newer epoch is loaded, a key it leaves off its roster is removed at every older epoch, and at the
   newer epoch where an older loaded roster named the key. A later rev of an epoch that leaves off a key an earlier rev
   named removes it too. A desk file is counted under the roster row for the key that signed it, and a place the blob
   carries does not choose the folder or the row. A blob that passes is written into the mirror whole, by the atomic
   write the shell uses on a share; one that fails is dropped and said, never written. A deletion is only a signed
   record from the path's writer (E3), and a blob the
   relay stops serving deletes nothing. A blob it could not serve for a reason that can pass is fetched again, the catch-up
   resuming from it at the next cycle; only an answer that the blob is gone lets it go. A catch-up applies the team file
   first, then the other root files, then the desks', so nothing is judged against a roster older than the catch-up's. The
   floors (each writer's counter per epoch, the team file's rev per team, lead key and epoch) and the place in the relay's
   sequence survive a restart.

   ITS OWN BLOBS (board 932 (2)). A blob is passed over in the catch-up as this computer's own only when this computer's own
   record shows it sent that blob id (the last upload of each path and of each invitation's copy), never because its writer is this key:
   a profile restored with no record fetches the team file and the rest back, and one key on two computers fetches the
   other's uploads. A blob of this key that the record does not show is judged and applied as anyone's is, and once more
   against the record: not later than what this computer last sent for the path, it is older and changes nothing; later,
   but the mirror holds neither its bytes nor what was last sent there, the path changed on two computers, and ownHeld says which
   stands, the team file across an epoch move too (landTeam). Else it is written and recorded as sent, so the next edit
   replaces it and the chain stays one. The record is the sent paths as before, and `clash` for a root file both changed; a state written earlier reads
   as it did.

   AN EPOCH MOVE (F1 of the slice 1 review). The team file of a new epoch carries each remaining desk's wrap of the new key,
   and it is sealed under that key, which a desk holding only the old one cannot open. So the lead's upload of the team file
   carries, after the sealed bytes and under the same signature, one line for each desk it has let in: the key the file is
   sealed under, sealed for that desk alone (blob.cjs KEY LINES). A line's key and its tag come from the X25519 agreement of the
   lead's box (the file's lead.box) and the desk's (its roster entry's box), through HKDF bound to this relay, team, lead key,
   desk, both boxes and the epoch. The lead's other computers have a line of their own, by the agreement of the lead's box with
   itself, so they reach a newer epoch with no desk left on the roster.
   What the relay can tell: how many lines the file has, which its own device list already gives. What it cannot: whose a line
   is, or that two lines of two epochs are one desk's, a tag being HKDF output only that agreement makes; and anything inside one.
   A desk opens only its own, under the pinned lead's signature. The line's key opens that one file and is kept nowhere: the file,
   judged as any team file is, gives the desk its own wrap, and what waited for the new key loads, with no step by anyone. A desk
   taken off the roster has no line in any later file; and nothing any program sends is sealed under an epoch older than the team
   file it holds, so the new team file never goes out under the old key. Each shell keeps its box's private key and lends only the
   agreement (`agree`).

   A DESK ADMITTED WHILE OFFLINE (F6). A desk joining by invitation finds its own line before it holds any team file: its
   invitation names the lead's box beside the lead's key, so the tag and key of its line are known from the moment it asks. The
   desk, back however long after, opens the newest team file by that line, under the pinned lead's signature, as any desk does
   after a move. The box the signed team file names wins once the desk holds one; the invitation's serves only before that.

   THE LEAD'S ANSWER. After its one upload, an invitation's session fetches a single blob and nothing else of the team:
   answer:<invitation id>, which the lead writes on its own session, sealed to the desk's box. The desk opens that blob
   with its own box and says joined or refused. It does not list the team and it does not keep a socket on that session.
   Once the key is enrolled, the next hello is a device session.

   THE LEAD'S EPOCH (F8 of the slice 1 review). A desk joining by invitation seals its one request at the newest epoch a
   verified lead blob has named. The relay's header names a writer and an epoch before any signature is checked, and that
   header moves nothing: leadEpoch rises only once the pinned lead's upload signature on the blob verifies.

   PENDING (F7 of the slice 1 review, and the roster follow-up). A blob is parked to wait for a key only once that same
   signature verifies. A desk key is parked only at an epoch a verified lead blob has named, and only while the newest
   roster still names that key. Anything else is dropped and said, and cannot fill the pending list or push an honest wait out.

   Two halves. createProgram is synchronous and talks to nobody: it judges, writes the mirror and says what it owes; the
   harness's adapter drives it directly. createChannel talks to the relay (the hello, a session re-opened when it lapses,
   since and the blobs, the uploads, the socket's announcements) and watches the mirror. Nothing private leaves unsealed:
   the path and the bytes travel only inside the ciphertext. */
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const B = require("./blob.cjs");

const TEAM_NAME = "etiuda-team.json";
const HEAD_NAME = "etiuda-head.json";
const STATE_KIND = "etiuda-relay-channel";
/* A file received is an echo, not a change of this program's, for an hour after it was written, unless its bytes moved. */
const ECHO_MS = 60 * 60 * 1000;
const BRANCH_PREFIX = "etiuda-desk-branch\n";
const HEAD_PREFIX = "etiuda-relay-head\n";
const HELLO_LABEL = "etiuda-relay-hello";
/* The label of a desk's own line in the team file's upload: its key and its tag from one agreement of two boxes (deskLineOf). */
const DESK_LINE_INFO = "etiuda-relay-desk-line";
/* The label of the lead's own line: its key and its tag from the agreement of the lead's box with itself (leadLineOf). */
const LEAD_LINE_INFO = "etiuda-relay-lead-line";
/* The label of the lead's answer to one invitation. One key, 32 bytes, and no place id: the blob's id is the invitation's. */
const ANSWER_INFO = "etiuda-join-answer";
const ANSWER_NAME = "join-answer.json";
/* The label of the key a request at the team's standing door is sealed under (doorSealKey). */
const DOOR_SEAL_INFO = "etiuda-relay-door-seal";
const DOOR_HELLO_LABEL = "etiuda-relay-door-hello";
/* A team's lead key shown in two hands: what the desk says once for each fork it sees, the copywriter's words. */
const FORK_SAID = {
  later: "Updates for this team are paused because its signature cannot be trusted. Notify the team leader.",
  two: "Updates for this team are paused. Notify the team leader.",
};
const FORKS_MAX = 64, FORKS_TO_MAX = 16;
/* A desk left behind by a handover to a key with a box of its own and the key change after it: what it says once, the
   copywriter's words. Its mirror keeps the last files it opened. */
const STRANDED_SAID = "The team's keys were replaced while this computer was away, so it can no longer open the team's catalog. Sign in again in the browser to get the new ones. The team leader needs to do nothing. Until then it shows the last revision it received.";
/* The most keys this desk does not follow that are kept in mind for having written in the lead's places (noteBehind). */
const BEHIND_WRITERS_MAX = 8;
/* The page shows this while a relay request waits. After the one upload the channel says the same line, once, where an
   enrolment fault would have been said. */
const WAITING_SAID = "Waiting for the team leader to accept this desk. The team's catalogs are open meanwhile.";
const INVITE_UPLOAD_MAX = 64 * 1024;
const SINCE_MAX = 1000;
const PENDING_MAX = 1000;
/* What a catch-up holds for its last page (holdLater): more than the relay lists (relay/core.cjs BLOBS_MAX), past which a file is
   judged as it arrives; and the bytes of those already fetched it keeps that long. */
const LATER_MAX = 8192, LATER_BYTES_MAX = 64 * 1024 * 1024;
/* A held file asked for and answered with another file's description: a fault, so it and the rest stay held. */
const OTHER_FILE = Object.freeze({ ok: false, reason: "other-file", said: "The server answered a file asked for with another file's description, so that file waits for the next catch-up.", served: false });
/* A catch-up's handovers held until its last page, and the handover steps its team files showed (applyBatch). */
const AHEAD_MAX = 16, AHEAD_STEPS_MAX = 64;
const aheadStep = s => table(s) && s.kind === B.HANDOVER_KIND && JSON.stringify(s).length <= 4096;
const heldOf = a => a.filter(p => table(p) && Number.isSafeInteger(p.seq) && p.seq >= 0 && HEX32.test(String(p.id)) && isCount(p.epoch)
  && isCount(p.counter) && B.isId(p.writer) && B.isId(p.lead) && Number.isSafeInteger(p.floor) && p.floor >= 0).slice(-AHEAD_MAX)
  .map(p => ({ seq: p.seq, id: p.id, epoch: p.epoch, counter: p.counter, writer: p.writer, lead: p.lead, floor: p.floor }));
const TAKEN_MAX = 4096;
/* The relay keeps a deletion 30 days (relay/core.cjs KEEP_MS). A catch-up that last reached the top longer ago than a day
   short of that may have missed one, so it lists the whole team again and drops what the relay no longer lists. */
const LISTED_KEEP_MS = 29 * 24 * 60 * 60 * 1000;
/* An unjudged relist (the list's top below st.seq) is asked again after a day, until one judges. */
const RELIST_RETRY_MS = 24 * 60 * 60 * 1000;
/* The relay holds a removed desk's blobs for the lead this long (relay/core.cjs REMOVED_KEEP_MS). */
const REMOVED_KEEP_MS = 7 * 24 * 60 * 60 * 1000;
/* How far a removed desk's clock may run ahead of the lead's and its last file sealed before the removal still be taken. */
const REMOVED_CLOCK_AHEAD_MS = 10 * 60 * 1000;
/* How far ahead of this computer's clock a head may be dated and still be taken. One further ahead is refused, not floored,
   so a lead's clock running far ahead cannot raise the floor past every later head; it is judged again once the clock reaches it. */
const HEAD_AHEAD_MS = 10 * 60 * 1000;
const HEAD_AHEAD_SAID = "That head is dated ahead of this computer's clock, so it waits until the clock reaches it.";
const SESSION_KEEP_MS = 25 * 60 * 1000;
const SETTLE_MS = 300;
const POLL_MS = 60 * 1000;
const COUNTER_RETRY_MS = 60 * 1000;
const PING_MS = 30 * 1000;
/* How long a hello waits for its seat's renewal: a licence service that never answers must not hold the hello, and with it the whole channel, for good. */
const SEAT_RENEW_MS = 30 * 1000;
const RETRY_MIN_MS = 2000, RETRY_MAX_MS = 60 * 1000;
const TMP_RE = /\.tmp$/i;
/* The stop recorded for a copy keepApart made: a judgement of this program, kept like not-text. */
const KEPT_APART = "kept-apart";
const HEX32 = /^[0-9a-f]{32}$/, HEX64 = /^[0-9a-f]{64}$/;
/* The relay's stamp of one copy of a team, told at each session (relay/core.cjs create). */
const MADE_RE = /^[0-9a-f]{16}$/;
const UTF8 = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });

/* Reasons a judgement this program makes before an upload may record as a stop by content hash, and which a record
   read back may keep. Not text, a limit allowUpload holds, and a path check are that kind of judgement. A refusal the
   relay answers is not recorded, whatever its reason (C2): the file stays owed and goes again at the next cycle, and
   at a new session or a start. The program says once that it waits. */
const STOPS = ["bad-path", "forged-delete", "outside-place", "blob-size", "bad-signature", "not-roster", "wrong-team", "tmp", "echo"];
/* Waits about who sends or the epoch it seals under, which every other file of the cycle meets too: the cycle's uploads stop
   at the first and go again at the next cycle. */
const HALTS = ["epoch", "not-enrolled", "removed", "token-spent"];
/* A fetch answered 404 or 410 says the blob is gone (missing, superseded, expired), and it is let go. Any other answer, a
   fault, a limit or a session refused among them, can pass: the blob stays owed and is fetched again. */
const gone = r => r.status === 404 || r.status === 410;
/* THE LAST PAGE OF SINCE, decided here alone: a page that lists nothing past where it was asked from. A short page is not the end,
   since a relay that leaves a row out of a page and does not read on serves one with more behind it. */
const pageEnds = (list, from) => !list.some(e => table(e) && Number.isSafeInteger(e.seq) && e.seq > from && table(e.meta));

const R = B.refusal;
const isCount = v => Number.isSafeInteger(v) && v >= 1;
const has = (o, k) => !!o && typeof o === "object" && Object.prototype.hasOwnProperty.call(o, k);
/* What this program prints for a refusal whose sentence names the relay, by reason code. Only what is printed or shown goes
   through saidOf; a returned `said`, a stored record and a comparison keep B.REASONS' own sentence. */
const SAID_HERE = Object.freeze({
  "no-hello": "The server serves a team only after a signed hello.",
  "blob-size": "That file is larger than the server accepts.",
  "recipient-full": "That desk already has as many items waiting as the server holds.",
  "team-size": "The team has reached the space the server keeps.",
  "team-count": "This signing key already holds as many teams as the server allows.",
  "rate": "That many uploads in a minute is more than the server accepts.",
  "missing": "The server has no such file.",
  "bad-grant": "That team needs a valid grant, so the server did not make it.",
  "team-lapsed": "This team's licence is waiting for its renewal, so that was not done.",
  "revoked": "That grant was signed by a revoked key, so the server did not take it.",
  "seat-lapsed": "This desk's seat needs a current certificate, so the server did not open a session.",
});
const saidOf = (reason, said) => (has(SAID_HERE, reason) ? SAID_HERE[reason] : said);
const table = v => !!v && typeof v === "object" && !Array.isArray(v);
const sha256 = b => crypto.createHash("sha256").update(b).digest("hex");
const branchIdOf = pub => "k-" + sha256(Buffer.from(pub, "hex")).slice(0, 16);
const toBytes = v => (Buffer.isBuffer(v) ? v : v instanceof Uint8Array ? Buffer.from(v.buffer, v.byteOffset, v.byteLength)
  : typeof v === "string" ? Buffer.from(v, "utf8") : null);
const later = (a, b) => a.epoch > b.epoch || (a.epoch === b.epoch && a.counter > b.counter);
/* The envelope a fetch hands over, or null where its metadata is not well formed or its size is not the ciphertext's. */
function envelopeOf(it) {
  const m = it && it.meta, ct = it && toBytes(it.ct);
  if (!table(m) || m.v !== 1 || !ct || m.size !== ct.length || !HEX32.test(String(m.id))) return null;
  return { id: m.id, epoch: m.epoch, supersedes: m.supersedes == null ? null : m.supersedes, writerKeyId: m.writer,
    counter: m.counter, nonce: m.nonce, signature: m.sig, ciphertext: ct };
}

/* THE LAPSE. A session's reply and since's etiuda-lapse header tell where the team stands by its grants: {state, until,
   readOnly, swept}, state one of LAPSE_STATES (relay/core.cjs lapseOf). A hello's until less RELAY_CHALLENGE_MS is the
   relay's own time when it answered, so the step is judged by the relay's clock and not this computer's. "ended" is this program's
   own reading, never the relay's word: the relay knows no team at a hello before the sweep it last told (the service ended it). */
const LAPSE_STATES = ["working", "read-only", "lapsed", "gone", "unknown", "ended"];
const RELAY_CHALLENGE_MS = 5 * 60 * 1000;
const instantOrNull = v => v === null || Number.isSafeInteger(v);
/* The lapse as told, or null where it is not that shape. */
function lapseKept(v) {
  if (!table(v) || LAPSE_STATES.indexOf(v.state) < 0 || !instantOrNull(v.until) || !instantOrNull(v.readOnly) || !instantOrNull(v.swept)) return null;
  return { state: v.state, until: v.until, readOnly: v.readOnly, swept: v.swept };
}
/* The step a lapse is at by the relay's time `now`: "grace" (working past the grant's end, read-only from readOnly),
   "read-only", "lapsed" (renewal alone) or "gone"; null while the team works inside its grant, or where nothing was told. */
function lapseStep(lapse, now) {
  const l = lapseKept(lapse);
  if (!l) return null;
  if (l.state !== "working") return l.state;
  if (l.until === null || l.readOnly === null || !Number.isFinite(now)) return null;
  let inside = false;
  inside = now < l.until; /* plant:lapse-inside */
  return inside ? null : "grace";
}
/* The key every path map uses. The same fold as checkPath, so a path that differs only in case is one file.
   A path checkPath refuses keeps the text it was given, and is not folded into another file. */
function pathKey(rel) {
  const p = B.checkPath(String(rel || ""));
  if (p.ok) return p.folded.join("/"); /* plant:path-key */
  return String(rel || "");
}

/* The canonical form the engine signs a document in, and the bytes its signature covers: `hash` left out, `sig` folded to
   its alg and keyId. The same as shell/main.js's signedBytesOf. */
function canon(v) {
  if (v === null || typeof v !== "object") return JSON.stringify(v);
  if (Array.isArray(v)) return "[" + v.map(canon).join(",") + "]";
  const keys = Object.keys(v).filter(k => v[k] !== undefined).sort();
  return "{" + keys.map(k => JSON.stringify(k) + ":" + canon(v[k])).join(",") + "}";
}
function signedBytes(doc) {
  const copy = {};
  for (const k of Object.keys(doc)) {
    if (k === "hash") continue;
    if (k !== "sig") { copy[k] = doc[k]; continue; }
    const s = doc.sig;
    if (s && typeof s === "object") {
      copy.sig = {};
      if (s.alg !== undefined) copy.sig.alg = s.alg;
      if (s.keyId !== undefined) copy.sig.keyId = s.keyId;
    }
  }
  return Buffer.from(canon(copy), "utf8");
}

function helloBytes(rt, nonce, keyId) {
  return Buffer.from([HELLO_LABEL, rt, nonce, keyId].join("\n") + "\n", "utf8");
}

/* A desk's own line in the team file's upload: {tag, key}, the 16 bytes that find it among the others and the 32-byte key it is
   sealed under, or null. `dh` is the X25519 agreement of the lead's box and the desk's, which only the lead and that desk can make;
   an all-zero agreement, a low-order key's, makes nothing. The rest binds it: the relay team, the team, the lead's key id, the
   lead's box, the desk's id and box, and the epoch, all public. */
function deskLineOf(dh, f) {
  if (!table(f) || !/^k-[0-9a-f]{16}$/.test(String(f.deskId)) || !HEX64.test(String(f.deskBox))) return null;
  return lineOf(dh, f, DESK_LINE_INFO, [f.deskId, f.deskBox]);
}

/* THE LEAD'S OWN LINE: {tag, key} as a desk's is, from the agreement of the lead's box with itself, which only a holder of the lead
   box's private half can make: the lead's other computers. */
function leadLineOf(dh, f) { return lineOf(dh, f, LEAD_LINE_INFO, []); }

function lineOf(dh, f, label, whose) {
  const d = toBytes(dh);
  if (!d || d.length !== 32 || d.every(b => b === 0)) return null;
  if (!table(f) || !HEX32.test(String(f.rt)) || !B.isId(f.teamId) || !B.isId(f.leadKeyId) || !HEX64.test(String(f.leadBox)) || !isCount(f.epoch)) return null;
  const info = Buffer.from([label, f.rt, f.teamId, f.leadKeyId, f.leadBox].concat(whose, [String(f.epoch)]).join("\n") + "\n", "utf8");
  const okm = Buffer.from(crypto.hkdfSync("sha256", d, Buffer.alloc(0), info, B.KEY_BYTES + B.LINE_TAG_BYTES));
  return { tag: okm.subarray(B.KEY_BYTES), key: okm.subarray(0, B.KEY_BYTES) };
}

/* The key the lead's answer is sealed under: 32 bytes of HKDF-SHA256 over the same agreement as a desk's line, salt
   empty. `dh` is that agreement; an all-zero agreement makes nothing. The rest binds it to this invitation alone:
   the relay team, the invitation's id, the desk's id, the desk's box and the lead's box, all public. */
function answerKey(dh, f) {
  const d = toBytes(dh);
  if (!d || d.length !== 32 || d.every(b => b === 0)) return null;
  if (!table(f) || !HEX32.test(String(f.rt)) || !HEX32.test(String(f.inv)) || !/^k-[0-9a-f]{16}$/.test(String(f.deskId))
    || !HEX64.test(String(f.deskBox)) || !HEX64.test(String(f.leadBox))) return null;
  const info = Buffer.from([ANSWER_INFO, f.rt, f.inv, f.deskId, f.deskBox, f.leadBox].join("\n") + "\n", "utf8");
  return Buffer.from(crypto.hkdfSync("sha256", d, Buffer.alloc(0), info, 32));
}

/* The key a desk asking at the team's standing door seals its one request under (relay/core.cjs byDoor): 32 bytes of HKDF-SHA256
   over the X25519 agreement of the lead's box and the desk's, salt empty, so only the lead and that desk can make it and the relay
   carries a request it cannot open. The desk takes the lead's key and box from what it trusts, never from the relay; the lead takes
   the desk's box from the request's metadata, and a box swapped on the way makes another key, which opens nothing. The rest binds
   it: the relay team, the lead's key id, the lead's box, the desk's key id (the writer the request names, since the relay serves no
   desk place) and the desk's box, all public. */
function doorSealKey(dh, f) {
  const d = toBytes(dh);
  if (!d || d.length !== 32 || d.every(b => b === 0)) return null;
  if (!table(f) || !HEX32.test(String(f.rt)) || !B.isId(f.leadKeyId) || !HEX64.test(String(f.leadBox))
    || !/^k-[0-9a-f]{16}$/.test(String(f.deskKeyId)) || !HEX64.test(String(f.deskBox))) return null;
  const info = Buffer.from([DOOR_SEAL_INFO, f.rt, f.leadKeyId, f.leadBox, f.deskKeyId, f.deskBox].join("\n") + "\n", "utf8");
  return Buffer.from(crypto.hkdfSync("sha256", d, Buffer.alloc(0), info, 32));
}

/* The bytes a desk signs to knock at the door, the relay's doorHelloBytes restated: its own line, so an ordinary hello's signature
   opens no door, and the desk's box, which the request's seal and the lead's answer are made with. */
function doorHelloBytes(rt, nonce, keyId, box) {
  return Buffer.from([DOOR_HELLO_LABEL, rt, nonce, keyId, box].join("\n") + "\n", "utf8");
}

/* The framed file of an envelope opened under `key` alone, its signature unchecked, or null: only for reading whom a team
   file names as its lead before that key is trusted. Nothing it returns is taken until openBlob judges the blob. */
function peekBlob(blob, rt, key) {
  try {
    const ct = toBytes(blob.ciphertext), k = toBytes(key);
    const aad = B.aadOf({ relayTeamId: rt, epoch: blob.epoch, id: blob.id, supersedes: blob.supersedes, writerKeyId: blob.writerKeyId, counter: blob.counter });
    const parts = B.linesOf(ct);
    if (!aad || !parts || !k || k.length !== B.KEY_BYTES || !/^[0-9a-f]{24}$/.test(String(blob.nonce))) return null;
    const d = crypto.createDecipheriv("aes-256-gcm", k, Buffer.from(blob.nonce, "hex"), { authTagLength: B.TAG_BYTES });
    d.setAAD(aad);
    d.setAuthTag(parts.sealed.subarray(parts.sealed.length - B.TAG_BYTES));
    return B.unframe(Buffer.concat([d.update(parts.sealed.subarray(0, parts.sealed.length - B.TAG_BYTES)), d.final()]));
  } catch { return null; }
}

/* The relay team id a team file's channel names: `rt`, as the engine writes it, or `relay`, as the harness's contract
   writes it; null where neither, or where both are given and differ. */
function relayOf(doc) {
  const c = doc && doc.channel;
  if (!table(c) || c.kind !== "relay") return null;
  if (c.rt !== undefined && c.relay !== undefined && c.rt !== c.relay) return null;
  const rt = c.rt !== undefined ? c.rt : c.relay;
  return typeof rt === "string" && rt ? rt : null;
}

/* The desks a signed roster names with their keys: the engine's entry {desk: {id, key, box}, wrap}, its id the branch id of
   its key, or the contract's {deskId, keyId}, its key id the public key. Nothing else is read from it. */
function rosterOf(doc) {
  const out = [];
  for (const r of Array.isArray(doc && doc.roster) ? doc.roster : []) {
    if (!table(r)) continue;
    if (table(r.desk)) {
      const id = String(r.desk.id || ""), pub = String(r.desk.key || "");
      if (/^k-[0-9a-f]{16}$/.test(id) && HEX64.test(pub) && branchIdOf(pub) === id) out.push({ deskId: id, keyId: id, public: pub });
    } else if (B.isId(r.deskId) && typeof r.keyId === "string" && HEX64.test(r.keyId)) {
      out.push({ deskId: r.deskId, keyId: r.keyId, public: r.keyId });
    }
  }
  return out;
}

function pinOf(p) {
  if (!table(p)) return null;
  const lead = table(p.lead) ? p.lead : (table(p) && p.keyId && p.public ? { keyId: p.keyId, public: p.public } : {});
  if (typeof p.teamId !== "string" || !p.teamId || !B.isId(lead.keyId)
    || typeof lead.public !== "string" || !HEX64.test(lead.public)) return null;
  /* A present rt must be a non-empty string. An absent rt is a folder pin. */
  if (Object.prototype.hasOwnProperty.call(p, "rt") && (typeof p.rt !== "string" || !p.rt)) return null;
  const rt = typeof p.rt === "string" && p.rt ? p.rt : null;
  return { teamId: p.teamId, rt: rt, lead: { keyId: lead.keyId, public: lead.public } };
}

/* A writer's place as blob.cjs judges it: the lead's everything but desks/, a desk's desks/<its id>/ and below. */
function inPlace(place, rel) {
  const role = place === "root" ? { role: "lead" }
    : typeof place === "string" && place.startsWith("desk:") ? { role: "desk", deskId: place.slice(5) } : null;
  return !!role && B.placeOf(rel, role, "file").ok;
}

/* ---- the mirror on disk ---------------------------------------------------------------------------------------- */

const RENAME_BUSY = ["EPERM", "EACCES", "EBUSY"];
const RENAME_RETRIES = 60;
const RENAME_WAIT_MS = 50;
function renamePatiently(from, to) {
  for (let i = 1; ; i++) {
    try { fs.renameSync(from, to); return; }
    catch (e) {
      if (i >= RENAME_RETRIES || RENAME_BUSY.indexOf(e.code) < 0) throw e;
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, RENAME_WAIT_MS);
    }
  }
}
/* A FILE THAT CANNOT BE READ IS NOT A MISSING ONE. One another program holds (RENAME_BUSY), or the computer is too short to open, is thrown with
   `held` set after half a second of asking, so nothing is decided or written over the file as if it were empty. Any other failure is thrown as
   it came; with `aside`, once it has lasted two seconds the file is renamed aside and thrown as missing, or held where it cannot be. */
const READ_TRIES = 10, DAMAGED_TRIES = 40, READ_SHORT = ["EMFILE", "ENFILE", "ENOMEM"];
function readPatiently(file, enc, aside) {
  for (let i = 1; ; i++) {
    try { return fs.readFileSync(file, enc); }
    catch (e) {
      if (e.code === "ENOENT" || e.code === "ENOTDIR") throw e; /* plant:read-held */
      const waits = RENAME_BUSY.indexOf(e.code) >= 0 || READ_SHORT.indexOf(e.code) >= 0;
      if (i < (aside && !waits ? DAMAGED_TRIES : READ_TRIES)) { Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, RENAME_WAIT_MS); continue; }
      if (waits) { e.held = true; throw e; }
      if (!aside) throw e;
      const ext = path.extname(file), to = file.slice(0, file.length - ext.length) + ".unread-" + crypto.randomBytes(6).toString("hex") + ext;
      try { renamePatiently(file, to); } catch { e.held = true; throw e; }
      throw Object.assign(e, { code: "ENOENT", aside: to });
    }
  }
}
/* Temp file then rename, as the shell writes a share. The shell passes its own writeReplacing in; this is the same act for
   a host that has none. The temp name is unique per write, fsynced before rename, and unlinked on failure. */
let tempCount = 0;
function writeWhole(file, text) {
  /* This process, a count of its own writes and random bytes: no thread id, since the shell loads no module it did not
     have (pick 5c). */
  tempCount = (tempCount + 1) % 1e9;
  const tmp = file + "." + process.pid + "." + tempCount + "." + crypto.randomBytes(6).toString("hex") + ".tmp";
  try {
    fs.writeFileSync(tmp, text, "utf8");
    const fd = fs.openSync(tmp, "r+");
    try { fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
    renamePatiently(tmp, file);
  }
  catch (e) { try { fs.unlinkSync(tmp); } catch { /* never made */ } throw e; }
}

/* The mirror as files under `root`: read, write whole and remove by a relative path blob.cjs's checkPath accepts and that
   resolves inside the root (E6), and the list of every file under it. */
function diskIO(root, writeFile) {
  const base = path.resolve(root);
  const put = typeof writeFile === "function" ? writeFile : writeWhole;
  const at = rel => {
    const p = B.checkPath(rel);
    if (!p.ok) return null;
    const abs = path.resolve(base, ...p.segments);
    return abs.startsWith(base + path.sep) ? abs : null;
  };
  return {
    root: base,
    read(rel) { const a = at(rel); if (!a) return null; try { return fs.readFileSync(a); } catch { return null; } },
    /* The same for a caller that decides by what is not there: null only for a file that is missing or damaged, thrown while one is held. */
    look(rel) { const a = at(rel); if (!a) return null; try { return readPatiently(a); } catch (e) { if (e.held) throw e; return null; } },
    write(rel, text) {
      const a = at(rel);
      if (!a) throw new Error("that path stays outside the mirror");
      fs.mkdirSync(path.dirname(a), { recursive: true });
      put(a, text);
    },
    remove(rel) {
      const a = at(rel);
      if (!a) return;
      try { fs.unlinkSync(a); } catch (e) { if (e.code !== "ENOENT") throw e; }
    },
    /* Every file under the root, and as `unread` (not enumerable, so the list reads as before) each directory, by its relative path
       ("" the root itself), that could not be read whole: one readdir refused, or one nested past depth 16. A file under such a
       directory is not known to be gone, only not seen, so owed() takes no deletion from its absence. */
    list() {
      const out = [], unread = [];
      const walk = (dir, rel, depth) => {
        if (depth > 16) {
          unread.push(rel); /* plant:list-deep */
          return;
        }
        let names = [];
        try { names = fs.readdirSync(dir, { withFileTypes: true }); } catch {
          unread.push(rel); /* plant:list-unread */
          return;
        }
        for (const d of names) {
          const r = rel ? rel + "/" + d.name : d.name;
          if (d.isDirectory()) walk(path.join(dir, d.name), r, depth + 1);
          else if (d.isFile()) out.push(r);
        }
      };
      walk(base, "", 0);
      Object.defineProperty(out, "unread", { value: unread });
      return out;
    },
  };
}

/* A channel's record as kept; null where there is none or it does not parse. Held, it throws, so no channel opens on an empty record and
   writes that over what the file holds. */
function readState(file) {
  if (!file) return null;
  try { return JSON.parse(readPatiently(file, "utf8", true)); } catch (e) { if (e.held) throw e; return null; } /* plant:state-held */
}

/* ---- the program: judges, writes the mirror, says what it owes ---------------------------------------------------- */

/* Where a root file stands in its own order: a team file by epoch then rev, the head by its time. */
const rootOrderOk = o => table(o) && (Number.isFinite(o.t) || (Number.isSafeInteger(o.epoch) && o.epoch >= 1 && Number.isSafeInteger(o.rev) && o.rev >= 0));
/* The ids of `a` that `b` does not hold, once each and in order; a clash keeps at most DROPPED_MAX. */
const onlyIn = (a, b) => [...new Set(a.filter(x => b.indexOf(x) < 0))].sort();
const isDeskId = d => typeof d === "string" && (/^k-[0-9a-f]{16}$/.test(d) || B.isId(d));
const DROPPED_MAX = 512;
const rootOrderOf = o => (Number.isFinite(o.t) ? { t: o.t } : { epoch: o.epoch, rev: o.rev });
const rootAhead = (a, b) => (Number.isFinite(a.t) ? a.t > b.t : a.epoch > b.epoch || (a.epoch === b.epoch && a.rev > b.rev));
const rootSaid = o => (Number.isFinite(o.t) ? new Date(o.t).toISOString() : "rev " + o.rev + " at key number " + o.epoch);

function freshState() {
  return { kind: STATE_KIND, v: 1, seq: 0, counters: {}, revs: {}, trust: {}, applied: {}, taken: {}, sent: {}, sentInv: {},
    refused: {}, own: 0, bytes: 0, leadEpoch: 0, pending: [], gone: {}, tokenUsed: false, invited: false,
    tokenUsedIds: {}, invitedIds: {}, replyLostIds: {}, lostBlobs: {}, withdrawLostIds: {}, unkeptIds: {}, headT: null, heldHead: null, heldItem: null, lapse: null, skew: 0, made: null, suspect: false, afresh: null, rootId: null,
    pin: null, chain: null, was: [], forks: {}, fork: null, behind: {}, stranded: null, newer: null, listed: null, listedAsked: null, ahead: { held: [], steps: [] }, later: [], clash: {}, unread: {}, authors: {} };
}

/* A state read back, field by field: what is not its shape is dropped, so a damaged file costs that field and no more. */
function stateOf(x, now) {
  const s = freshState();
  if (!table(x) || x.kind !== STATE_KIND || x.v !== 1) return s;
  const count = v => Number.isSafeInteger(v) && v >= 0;
  if (count(x.seq)) s.seq = x.seq;
  if (count(x.own)) s.own = x.own;
  if (count(x.bytes)) s.bytes = x.bytes;
  if (count(x.leadEpoch)) s.leadEpoch = x.leadEpoch;
  if (Number.isFinite(x.headT)) s.headT = x.headT;
  if (Number.isFinite(s.headT) && Number.isFinite(now) && s.headT > now + HEAD_AHEAD_MS) s.headT = null; /* plant:head-t-load */
  s.heldHead = heldHeadOf(x.heldHead); /* plant:held-head-load */
  s.heldItem = heldItemOf(x.heldItem);
  if (Number.isSafeInteger(x.listed)) s.listed = x.listed;
  if (Number.isSafeInteger(x.listedAsked)) s.listedAsked = x.listedAsked;
  for (const k of ["stranger", "relistFrom", "relistTo"]) if (count(x[k])) s[k] = x[k];
  if (table(x.unread)) for (const e of Object.keys(x.unread)) {
    const u = x.unread[e];
    if (/^[1-9]\d{0,15}$/.test(e) && table(u) && count(u.to)) s.unread[e] = Object.assign({ to: u.to }, count(u.from) ? { from: u.from } : {}, u.due === true ? { due: true } : {});
  }
  s.lapse = lapseKept(x.lapse);
  if (Number.isSafeInteger(x.skew)) s.skew = x.skew;
  if (typeof x.made === "string" && MADE_RE.test(x.made)) s.made = x.made;
  s.suspect = x.suspect === true; /* plant:remade-ask-kept */
  if (x.waited === true) s.waited = true;
  if (Array.isArray(x.afresh) && x.afresh.length) s.afresh = x.afresh.filter(k => typeof k === "string").slice(0, 100000); /* plant:afresh-kept */
  if (typeof x.rootId === "string" && x.rootId.length <= 64) s.rootId = x.rootId;
  s.tokenUsed = x.tokenUsed === true;
  s.invited = x.invited === true;
  const p = pinOf(x.pin);
  if (p) s.pin = p;
  if (Array.isArray(x.chain)) {
    s.chain = x.chain.filter(c => table(c) && B.isId(c.keyId) && HEX64.test(String(c.public)))
      .map(c => ({ keyId: c.keyId, public: c.public }));
  }
  const leadRows = a => Array.isArray(a) ? a.filter(c => table(c) && B.isId(c.keyId) && HEX64.test(String(c.public))).map(c => ({ keyId: c.keyId, public: c.public })) : [];
  s.was = leadRows(x.was);
  if (table(x.forks)) for (const k of Object.keys(x.forks).slice(-FORKS_MAX)) if (/^(later|two):/.test(k) && x.forks[k] === true) s.forks[k] = true;
  if (table(x.fork) && (x.fork.kind === "later" || x.fork.kind === "two") && B.isId(x.fork.from) && Array.isArray(x.fork.to) && x.fork.to.length && x.fork.to.every(B.isId)) {
    s.fork = { kind: x.fork.kind, from: x.fork.from, to: x.fork.to.slice() };
  }
  if (table(x.behind)) for (const k of Object.keys(x.behind).slice(-BEHIND_WRITERS_MAX)) {
    const b = x.behind[k];
    if (B.isId(k) && table(b) && typeof b.lines === "boolean" && count(b.above)) s.behind[k] = { lines: b.lines, above: b.above };
  }
  const nw = x.newer;
  if (table(nw) && count(nw.seq) && table(nw.floors)) {
    s.newer = { seq: nw.seq, floors: {} };
    for (const k of Object.keys(nw.floors)) if (k.startsWith("c\n") && count(nw.floors[k])) s.newer.floors[k] = nw.floors[k];
  }
  const sx = x.stranded;
  if (table(sx) && isCount(sx.epoch) && isCount(sx.above) && sx.above > sx.epoch && B.isId(sx.lead) && B.isId(sx.writer)) {
    s.stranded = { epoch: sx.epoch, above: sx.above, lead: sx.lead, writer: sx.writer, seen: sx.seen === true };
  }
  const idSet = m => {
    const out = {};
    if (table(m)) for (const k of Object.keys(m)) if (HEX32.test(k) && m[k] === true) out[k] = true;
    return out;
  };
  s.tokenUsedIds = idSet(x.tokenUsedIds);
  s.invitedIds = idSet(x.invitedIds);
  s.replyLostIds = idSet(x.replyLostIds);
  if (table(x.lostBlobs)) for (const k of Object.keys(x.lostBlobs)) if (HEX32.test(k) && HEX32.test(String(x.lostBlobs[k] || ""))) s.lostBlobs[k] = String(x.lostBlobs[k]);
  s.withdrawLostIds = idSet(x.withdrawLostIds);
  s.unkeptIds = idSet(x.unkeptIds);
  for (const [name, prefix] of [["counters", "c\n"], ["revs", "r\n"]]) {
    if (table(x[name])) for (const k of Object.keys(x[name])) if (k.startsWith(prefix) && count(x[name][k])) s[name][k] = x[name][k];
  }
  if (table(x.trust)) for (const e of Object.keys(x.trust)) {
    const t = x.trust[e];
    if (/^[1-9][0-9]*$/.test(e) && table(t) && count(t.rev) && Array.isArray(t.desks)) {
      const row = d => table(d) && B.isId(d.deskId) && B.isId(d.keyId) && HEX64.test(String(d.public));
      const map = d => ({ deskId: d.deskId, keyId: d.keyId, public: d.public });
      s.trust[e] = { rev: t.rev, desks: t.desks.filter(row).map(map),
        prior: Array.isArray(t.prior) ? t.prior.filter(row).map(map) : [] };
    }
  }
  if (table(x.applied)) for (const k of Object.keys(x.applied)) {
    const a = x.applied[k];
    if (table(a) && B.isId(a.writer) && isCount(a.epoch) && isCount(a.counter) && typeof a.at === "number") {
      const key = pathKey(k);
      const rec = { writer: a.writer, epoch: a.epoch, counter: a.counter, id: String(a.id || ""), at: a.at,
        sha: typeof a.sha === "string" ? a.sha : null, del: a.del === true };
      if (HEX32.test(String(a.over || ""))) rec.over = a.over;
      if (!s.applied[key] || later(rec, s.applied[key])) s.applied[key] = rec;
    }
  }
  if (table(x.taken)) for (const k of Object.keys(x.taken)) {
    const t = x.taken[k];
    if (HEX32.test(k) && table(t) && typeof t.path === "string" && B.isId(t.writer)) s.taken[k] = t.author === true ? { path: t.path, writer: t.writer, author: true } : { path: t.path, writer: t.writer };
  }
  if (table(x.authors)) for (const k of Object.keys(x.authors)) {
    const a = x.authors[k];
    if (HEX32.test(k) && table(a) && typeof a.file === "string" && B.isId(a.keyId)) s.authors[k] = { file: a.file, keyId: a.keyId };
  }
  const sentOf = m => {
    const o = {};
    if (table(m)) for (const k of Object.keys(m)) {
      const v = m[k];
      if (table(v) && HEX32.test(String(v.id)) && isCount(v.epoch) && isCount(v.counter) && count(v.size)) {
        const key = pathKey(k);
        const rec = { id: v.id, epoch: v.epoch, counter: v.counter, sha: typeof v.sha === "string" ? v.sha : null, size: v.size, del: v.del === true };
        if (v.owe === true) rec.owe = true;
        if (v.taken === true) rec.taken = true;
        if (Array.isArray(v.ids)) rec.ids = onlyIn(v.ids.filter(isDeskId), []).slice(0, DROPPED_MAX);
        if (!o[key] || later(rec, o[key])) o[key] = rec;
      }
    }
    return o;
  };
  s.sent = sentOf(x.sent);
  if (table(x.sentInv)) for (const h of Object.keys(x.sentInv)) if (HEX32.test(h)) s.sentInv[h] = sentOf(x.sentInv[h]);
  /* A file stopped is kept with the refusal that stopped it; a record of any other, one written before F4 included, is let
     go, so a file a refusal that lifts once stopped goes again. */
  let local = ["not-text"];
  local = ["not-text", KEPT_APART]; /* plant:apart-kept */
  if (table(x.refused)) for (const k of Object.keys(x.refused)) {
    const r = x.refused[k];
    if (table(r) && typeof r.sha === "string" && STOPS.concat(local).indexOf(r.why) >= 0) {
      const key = pathKey(k);
      if (!s.refused[key]) s.refused[key] = { sha: r.sha, why: r.why }; /* plant:refused-kept */
    }
  }
  if (table(x.gone)) for (const k of Object.keys(x.gone)) if (B.isId(k) && count(x.gone[k])) s.gone[k] = x.gone[k];
  if (Array.isArray(x.pending)) s.pending = x.pending.filter(p => table(p) && count(p.seq) && HEX32.test(String(p.id))
    && isCount(p.epoch) && B.isId(p.writer) && count(p.floor)).slice(-PENDING_MAX)
    .map(p => ({ seq: p.seq, id: p.id, epoch: p.epoch, writer: p.writer, floor: p.floor }));
  const laterRows = Array.isArray(x.later) ? x.later.filter(p => table(p) && count(p.seq) && HEX32.test(String(p.id)) && isCount(p.epoch) && B.isId(p.writer)
    && count(p.floor)).slice(-LATER_MAX).map(p => ({ seq: p.seq, id: p.id, epoch: p.epoch, writer: p.writer, floor: p.floor })) : [];
  s.later = laterRows; /* plant:later-kept */
  if (table(x.clash)) for (const k of [TEAM_NAME, HEAD_NAME]) {
    const c = x.clash[k];
    if (table(c) && (c.kept === "here" || c.kept === "team") && Number.isFinite(c.at) && rootOrderOk(c.here) && rootOrderOk(c.team))
      s.clash[k] = Object.assign({ kept: c.kept, here: rootOrderOf(c.here), team: rootOrderOf(c.team), at: c.at },
        Array.isArray(c.dropped) ? { dropped: onlyIn(c.dropped.filter(isDeskId), []).slice(0, DROPPED_MAX) } : {},
        Array.isArray(c.added) ? { added: onlyIn(c.added.filter(isDeskId), []).slice(0, DROPPED_MAX) } : {});
  }
  if (table(x.ahead)) {
    if (Array.isArray(x.ahead.held)) s.ahead.held = heldOf(x.ahead.held); /* plant:ahead-kept */
    if (Array.isArray(x.ahead.steps)) s.ahead.steps = x.ahead.steps.filter(aheadStep).slice(-AHEAD_STEPS_MAX);
  }
  return s;
}

/* A head held for its key or its time (headJudged's `again`), read back whole or not at all. */
const HELD_BODY_MAX = 64 * 1024;
function heldHeadOf(h) {
  if (!table(h) || h.path !== HEAD_NAME || h.kind !== "file" || typeof h.body !== "string" || h.body.length > HELD_BODY_MAX
    || !B.isId(h.writerKeyId) || !isCount(h.epoch) || !isCount(h.counter) || !HEX32.test(String(h.id))) return null;
  return { path: HEAD_NAME, kind: "file", body: h.body, writerKeyId: h.writerKeyId, epoch: h.epoch, counter: h.counter, id: h.id,
    size: Number.isSafeInteger(h.size) && h.size >= 0 ? h.size : 0 };
}
/* A fetched blob kept to be opened again once its writer is the pinned lead: the header as the relay gave it, the ciphertext. */
const HELD_META = ["v", "size", "id", "epoch", "supersedes", "writer", "counter", "nonce", "sig", "place", "del"];
function heldItemOf(h) {
  if (!table(h) || !table(h.meta) || typeof h.ct !== "string" || h.ct.length > 2 * HELD_BODY_MAX + 8192 || !Number.isSafeInteger(h.seq)
    || !HEX32.test(String(h.meta.id)) || !B.isId(h.meta.writer) || !isCount(h.meta.epoch) || !isCount(h.meta.counter)) return null;
  const meta = {};
  for (const k of HELD_META) if (has(h.meta, k) && (h.meta[k] === null || ["string", "number", "boolean"].indexOf(typeof h.meta[k]) >= 0)) meta[k] = h.meta[k];
  return { seq: h.seq, floor: Number.isSafeInteger(h.floor) && h.floor >= 0 ? h.floor : 0, meta, ct: h.ct };
}
/* A short text the desk may show from a head: nothing hidden in it, and not so long that one head fills the row. */
function headTextOk(s, max) {
  return typeof s === "string" && s.length >= 1 && s.length <= max && !/[\u0000-\u001f\u007f]/.test(s);
}
/* The newest edition a head names. The greatest rev wins, and the last of a tie. One entry that is not well shaped
   refuses the whole head, so a desk never shows a mixture. */
function newestEdition(list) {
  if (!Array.isArray(list) || !list.length) return null;
  let best = null;
  for (const e of list) {
    if (!table(e) || !B.isId(e.catalog) || !Number.isSafeInteger(e.rev) || e.rev < 0) return null;
    let published = e.published;
    if (typeof published === "number" && Number.isFinite(published)) published = String(published);
    if (!headTextOk(e.edition, 120) || !headTextOk(published, 80)) return null;
    if (!best || e.rev >= best.rev) best = { catalog: e.catalog, rev: e.rev, edition: e.edition, published: published };
  }
  return best;
}

/* Every catalog a head names, one entry each: the greatest rev, and the last of a tie; sorted by catalog id. Null where
   newestEdition is null, so one entry that is not well shaped refuses the whole head here too. */
function headEditions(list) {
  if (!newestEdition(list)) return null;
  const best = new Map();
  for (const e of list) {
    let published = e.published;
    if (typeof published === "number") published = String(published);
    const had = best.get(e.catalog);
    if (!had || e.rev >= had.rev) best.set(e.catalog, { catalog: e.catalog, rev: e.rev, edition: e.edition, published: published });
  }
  return Array.from(best.values()).sort((a, b) => (a.catalog < b.catalog ? -1 : a.catalog > b.catalog ? 1 : 0));
}

function createProgram(opts) {
  const o = opts || {};
  const io = o.io;
  /* A mirror's file where an absence decides (diskIO's look); a host's own io without one is read as it reads. */
  const lookAt = rel => (typeof io.look === "function" ? io.look(rel) : io.read(rel));
  const clock = typeof o.clock === "function" ? o.clock : Date.now;
  const say = typeof o.say === "function" ? o.say : () => {};
  const save = typeof o.save === "function" ? o.save : () => {};
  const onFork = typeof o.onFork === "function" ? o.onFork : null;
  const teamMax = Number.isSafeInteger(o.teamMax) ? o.teamMax : B.TEAM_MAX;
  /* RELIST (a store's channel): a blob dropped for a writer no roster held names its place in the list (st.stranger); a roster
     that then names a key the one before did not lists again from there, passing over what this program already knows. */
  const relistOn = o.relist === true;
  let st = stateOf(typeof o.load === "function" ? o.load() : null, clock());
  let pin = pinOf((st && st.pin) || o.pin);
  if (st.stranded && (!pin || pin.lead.keyId !== st.stranded.lead)) { st.stranded = null; st.behind = {}; }
  /* An updated program takes what an older one left out, so the list is read again from there, once a start. */
  if (st.newer) st.relistFrom = Math.min(st.newer.seq, Number.isSafeInteger(st.relistFrom) ? st.relistFrom : st.newer.seq);
  /* Told only of a file refused in this run, so an updated program says nothing. */
  let newer = null;
  const onNewer = typeof o.onNewer === "function" ? o.onNewer : null;
  const rates = new Map();
  /* What waits on a refusal that lifts, by path or copy, with the reason last said for it, so a wait is said once. */
  const waiting = new Map();
  /* A case variant left beside the one file its folded path sends, so that variant is said once. */
  const stayed = new Set();

  function chainLeads() {
    const out = [];
    const seen = new Set();
    const add = k => {
      if (k && B.isId(k.keyId) && HEX64.test(String(k.public)) && !seen.has(k.keyId)) {
        seen.add(k.keyId);
        out.push({ keyId: k.keyId, public: k.public });
      }
    };
    if (pin && pin.lead) add(pin.lead);
    if (Array.isArray(st.chain)) for (const k of st.chain) add(k);
    return out;
  }
  function isLeadKey(keyId) {
    return chainLeads().some(l => l.keyId === keyId);
  }
  const persist = () => { try { save(st); } catch (e) { say("this computer's record of which team files it has received and sent could not be saved - " + (e && e.message)); } };
  const revKey = t => ({ teamId: pin.teamId, leadKeyId: pin.lead.keyId, epoch: t.epoch, rev: t.rev });
  function leadTrust(desks, leads) {
    const t = { lead: { keyId: pin.lead.keyId, public: pin.lead.public }, desks: desks || [] };
    const list = chainLeads();
    if (Array.isArray(leads)) {
      for (const k of leads) if (k && !list.some(l => l.keyId === k.keyId)) list.push({ keyId: k.keyId, public: k.public });
    }
    t.leads = list; /* plant:chain-trust */
    return t;
  }
  const dropSaid = (what, r) => { say(what + ": " + saidOf(r.reason, r.said)); return r; };

  function setPin(p) {
    pin = pinOf(p);
    if (st.stranded && (!pin || pin.lead.keyId !== st.stranded.lead)) unstrand();
    return pin ? { ok: true } : R("not-enrolled");
  }

  /* A file of the pinned leader in a newer form: told once, and its place kept with the leader's counter floors as they stood,
     which later files raise past it. */
  function noteNewer(it, floors) {
    if (Number.isSafeInteger(it.seq)) {
      if (!st.newer) {
        st.newer = { seq: it.seq, floors: {} };
        for (const k of Object.keys(floors)) if (k.startsWith("c\n" + pin.lead.keyId + "\n")) st.newer.floors[k] = floors[k];
      } else st.newer.seq = Math.min(st.newer.seq, it.seq);
      persist();
    }
    if (newer) return;
    newer = { seen: false };
    if (onNewer) { try { onNewer(); } catch (e) { say("that the team uses a newer version could not be shown - " + (e && e.message)); } }
  }

  /* LEFT BEHIND: one key this desk does not follow has written the lead's team file at an epoch this desk holds no key for, with
     lines in it none of which opens here. From then it sends nothing under the old epoch, keeps what it has and says
     so once, until the lead it follows signs a team file at a later epoch than it held, it follows a handover, or is pinned to another lead. */
  function rosterNames(keyId) {
    return Object.keys(st.trust).some(e => (st.trust[e].desks || []).concat(st.trust[e].prior || []).some(d => d.keyId === keyId));
  }
  function noteBehind(items, ctx) {
    const self = ctx && ctx.self;
    if (!pin || !self || typeof ctx.agree !== "function" || typeof self.place !== "string" || !self.place.startsWith("desk:")) return;
    const top = teamEpoch();
    for (const it of items || []) {
      const m = it && it.meta;
      if (!table(m) || !B.isId(m.writer) || isLeadKey(m.writer) || typeof m.pub === "string" || rosterNames(m.writer)) continue;
      if (!atRoot(m)) continue;
      if (!has(st.behind, m.writer) && Object.keys(st.behind).length >= BEHIND_WRITERS_MAX) continue;
      const b = has(st.behind, m.writer) ? st.behind[m.writer] : (st.behind[m.writer] = { lines: false, above: 0 });
      if (hasLines(it) && !lineKey(it, ctx)) b.lines = true;
      if (isCount(m.epoch) && m.epoch > top && !(typeof ctx.keyFor === "function" && ctx.keyFor(m.epoch))) b.above = Math.max(b.above, m.epoch);
    }
  }
  /* Judged once a catch-up has read the whole list, so a team file on a later page is found before this desk is said to be left.
     A known limit: the desk can verify neither the handover nor that writer, so the relay alone can bring this about with a file it
     made up; the next team file of the lead the desk follows ends it. Closing it would take a handover step readable under the old
     key, a protocol addition not built. A desk taken off the roster at that key change is told the same, which is true for it too. */
  function judgeBehind() {
    if (!pin || st.stranded) return false;
    const top = teamEpoch();
    for (const w of Object.keys(st.behind)) {
      const b = st.behind[w];
      if (isLeadKey(w) || rosterNames(w) || !top) { delete st.behind[w]; continue; }
      let left = false;
      left = b.lines && b.above > top; /* plant:stranded-judge */
      if (!left) continue;
      st.stranded = { epoch: top, above: b.above, lead: pin.lead.keyId, writer: w, seen: false };
      persist();
      say(STRANDED_SAID); /* plant:stranded-said */
      return true;
    }
    return false;
  }
  /* A key this desk was left behind for (noteBehind), held now from elsewhere, a sign-in's: the files met without it were passed over, the
     new lead's handover among them, so the list is read again from the start, once. */
  function behindOpens() {
    const top = typeof o.sealEpoch === "function" ? o.sealEpoch() : null, held = e => !!(typeof o.keyFor === "function" && o.keyFor(e));
    const due = Object.keys(st.behind).filter(w => { const a = st.behind[w].above; return a > 0 && (held(a) || (isCount(top) && top > a && held(top))); });
    if (!due.length) return;
    for (const w of due) st.behind[w].above = 0;
    st.relistFrom = 1; /* plant:behind-relist */
    persist();
  }
  function unstrand() {
    st.stranded = null;
    st.behind = {};
    persist();
  }

  /* The leads this desk has followed, oldest first, the one it is pinned to last: what a team file's handovers are read
     against for a fork. They are kept apart from the chain, which a later file that leaves its handovers out shortens. */
  function followedLeads() {
    const out = [];
    if (!pin) return out;
    for (const k of st.was) if (k.public !== pin.lead.public && !out.some(o => o.public === k.public)) out.push({ keyId: k.keyId, public: k.public });
    out.push({ keyId: pin.lead.keyId, public: pin.lead.public });
    return out;
  }
  const forkKey = f => f.kind + ":" + f.from + ">" + f.to.slice().sort().join(",");
  /* A fork said once: its key, kept with the record, so a later look at the same files says nothing more. The latest fork
     stays for the shell to show. */
  function noteFork(f) {
    const shown = { kind: f.kind, from: f.from.keyId, to: f.to.slice(0, FORKS_TO_MAX).map(k => k.keyId) };
    const key = forkKey(shown);
    if (!st.fork || forkKey(st.fork) !== key) st.fork = shown;
    if (has(st.forks, key)) return; /* plant:fork-once */
    st.forks[key] = true;
    for (const k of Object.keys(st.forks).slice(0, -FORKS_MAX)) delete st.forks[k];
    persist();
    say(FORK_SAID[f.kind]); /* plant:fork-said */
    if (onFork) { try { onFork(); } catch (e) { say("the fork could not be shown - " + (e && e.message)); } }
  }
  const forkIn = docs => (pin ? B.forkIn(docs, followedLeads(), pin.teamId) : null);
  function followHandover(t) {
    if (!t) return;
    if (t.chain) {
      for (const k of t.chain) if (!st.was.some(w => w.public === k.public)) st.was.push({ keyId: k.keyId, public: k.public });
      st.chain = t.chain;
    }
    if (t.handed) {
      pin = { teamId: pin.teamId, rt: pin.rt, lead: { keyId: t.doc.lead.keyId, public: t.doc.lead.public } }; /* plant:team-pin-move */
      st.pin = pin; /* plant:team-pin-save */
      st.stranded = null; /* plant:stranded-out-recopy */
      st.behind = {};
    }
  }

  /* A team file judged under the pin or a genuine handover: signed by the pinned lead's key or a new lead the handover
     proves; this team. A relay pin requires its own relay and a rev. A folder pin refuses a file that names a relay. */
  function teamJudged(doc) {
    if (!pin) return R("wrong-team");
    if (!table(doc) || !table(doc.sig)) return R("bad-signature");
    let bytes;
    try { bytes = signedBytes(doc); } catch { return R("bad-signature"); }
    const lead = doc.lead;
    const leadDiffers = !lead || typeof lead !== "object" || lead.keyId !== pin.lead.keyId || lead.public !== pin.lead.public;
    /* A file whose genuine handovers hand one key on to two others proves that key is in someone else's hands, whatever
       else it holds: the fork is said once, and where the key is this desk's pin the file is not followed. */
    const fork = forkIn([doc]);
    if (fork) noteFork(fork); /* plant:fork-later */
    if (fork && fork.kind === "two") return { ok: false, reason: "fork", said: FORK_SAID.two, served: false }; /* plant:fork-file-two */
    if (leadDiffers && !B.handedTo(doc, pin.lead)) return R("bad-signature"); /* plant:team-handover */
    const signerPub = leadDiffers ? (lead && lead.public) : pin.lead.public;
    if (!B.verifySigned(signerPub, "", bytes, doc.sig.value)) return R("bad-signature"); /* plant:team-sig */
    if (doc.kind === "etiuda-team" && doc.id === pin.teamId && +doc.format > 1) return R("newer-form");
    const chain = B.genuineChain(doc, pin.lead) || (st && st.chain) || [{ keyId: pin.lead.keyId, public: pin.lead.public }];
    const folder = !pin.rt;
    if (doc.kind !== "etiuda-team" || doc.id !== pin.teamId || (folder ? relayOf(doc) !== null : relayOf(doc) !== pin.rt)) return R("wrong-team"); /* plant:team-own */
    if (!isCount(doc.epoch) || (folder ? (doc.rev !== undefined && (!Number.isSafeInteger(doc.rev) || doc.rev < 0)) : !isCount(doc.rev))) return R("replay-rev");
    return { ok: true, doc, epoch: doc.epoch, rev: doc.rev, handed: leadDiffers, chain };
  }

  /* The head the lead's Studio writes. The pinned lead's signature over the head prefix, and this team's name; never an
     earlier key of the handover chain. An older t than one already kept is left out, and so is an epoch below the newest the
     lead has named. One refused for its key or for a t ahead of the clock carries `again`: it may hold once the pin moves or
     the clock reaches it. Whatever it says, the desk is not blocked. */
  function headJudged(body, floor) {
    if (!pin) return R("wrong-team");
    let doc = null;
    try { doc = JSON.parse(String(body).replace(/^\uFEFF/, "")); } catch { doc = null; }
    if (!table(doc) || !table(doc.sig)) return R("bad-signature");
    let bytes;
    try { bytes = signedBytes(doc); } catch { return R("bad-signature"); }
    let signer = chainLeads();
    signer = [pin.lead]; /* plant:head-pin-only */
    if (!signer.some(l => B.verifySigned(l.public, HEAD_PREFIX, bytes, doc.sig.value))) return Object.assign(R("bad-signature"), { again: true }); /* plant:head-sig */
    if (doc.v !== 1) return R("bad-signature");
    if (doc.team !== pin.teamId) return R("wrong-team");
    if (!isCount(doc.epoch) || !isCount(doc.rev) || !Number.isFinite(doc.t)) return R("bad-signature");
    const edition = newestEdition(doc.editions);
    if (!edition) return R("bad-signature");
    if (doc.t > clock() + HEAD_AHEAD_MS) return { ok: false, reason: "head-ahead", said: HEAD_AHEAD_SAID, served: false, again: true }; /* plant:head-ahead */
    const held = newestRoster();
    if (held && doc.epoch < held.epoch) return R("epoch"); /* plant:head-epoch */
    if (floor && Number.isFinite(st.headT) && doc.t < st.headT) return R("replay-counter");
    return { ok: true, t: doc.t, edition: edition.edition, published: edition.published, epoch: doc.epoch, rev: doc.rev,
      editions: headEditions(doc.editions) };
  }

  /* The roster of this epoch at this rev. A higher rev keeps the keys the rev it replaces named, so leaving one off is a removal. */
  function keepTrust(t) {
    const had = st.trust[t.epoch];
    if (had && had.rev > t.rev) return;
    const desks = rosterOf(t.doc);
    const prior = had && Array.isArray(had.prior) ? had.prior.slice() : [];
    if (had && t.rev > had.rev) for (const d of had.desks || []) if (!prior.some(p => p.keyId === d.keyId)) prior.push(d);
    if (relistOn && Number.isSafeInteger(st.stranger) && desks.some(d => !(had ? had.desks || [] : []).some(x => x.keyId === d.keyId))) { /* plant:relist-roster */
      st.relistFrom = Number.isSafeInteger(st.relistFrom) ? Math.min(st.relistFrom, st.stranger) : st.stranger;
      delete st.stranger;
    }
    st.trust[t.epoch] = { rev: t.rev, desks, prior };
    noteGone();
  }

  /* The moment this program first held a roster that leaves a key off, by its own clock, for each key an older roster named:
     the lead takes that key's blobs sealed before it, for as long as the relay holds them (leadGrace). A key put back loses it. */
  function noteGone() {
    const top = newestRoster();
    if (!top) return;
    const named = new Set(top.desks.map(d => d.keyId));
    let changed = false;
    for (const e of Object.keys(st.trust)) for (const d of (st.trust[e].desks || []).concat(st.trust[e].prior || [])) {
      if (named.has(d.keyId) || isLeadKey(d.keyId) || has(st.gone, d.keyId)) continue;
      st.gone[d.keyId] = Math.floor(clock());
      changed = true;
    }
    for (const k of Object.keys(st.gone)) if (named.has(k)) { delete st.gone[k]; changed = true; }
    if (changed) persist();
  }

  /* On the pinned lead's own program, inside REMOVED_KEEP_MS of the key's removal: the row a roster of this epoch named the
     removed key under, so its blob of that epoch opens. Null for a desk's program, a key never named at this epoch, or past it. */
  function leadGrace(writer, epoch, ctx) {
    if (!pin || !ctx || ctx.mine !== pin.lead.keyId) return null; /* plant:lead-grace-only */
    if (!has(st.gone, writer)) return null;
    if (clock() > st.gone[writer] + REMOVED_KEEP_MS) return null; /* plant:lead-grace-window */
    const row = st.trust[String(epoch)];
    return row ? (row.desks || []).concat(row.prior || []).find(d => d.keyId === writer) || null : null;
  }

  /* The contract's load: a team file above the rev floor for its team, lead key and epoch, the floor then raised. */
  function loadTeamFile(doc) {
    const t = teamJudged(doc);
    if (!t.ok) return t;
    followHandover(t);
    const r = B.revLoad(st.revs, revKey(t));
    if (!r.ok) return r; /* plant:rev-load */
    st.revs = r.revs;
    keepTrust(t);
    persist();
    return { ok: true, rev: t.rev };
  }

  /* A look at several team files at once, the team file and a conflict sibling or two files of one batch. Where the key this
     desk is pinned to is shown handing to two different keys in it, the desk follows neither: nothing in the look is loaded,
     the pin and the catalog it has stay, and the fork is said. A key it already followed on shown handing to another is said
     too, and the look goes on, each file judged as it always was. True where nothing is to be followed. */
  function forkedLook(docs) {
    const f = forkIn((docs || []).filter(table));
    if (!f) return false;
    noteFork(f);
    return f.kind === "two"; /* plant:fork-two */
  }
  function loadTeamFiles(docs) {
    const list = Array.isArray(docs) ? docs : [];
    if (forkedLook(list)) return { ok: false, reason: "fork", said: FORK_SAID.two, served: false, files: [] };
    const files = list.map(loadTeamFile);
    return { ok: files.some(r => r.ok), files };
  }

  /* The newest roster this program has loaded, or null before any team file is kept. */
  function newestRoster() {
    let best = 0, desks = null;
    for (const k of Object.keys(st.trust)) {
      const e = Number(k);
      if (!Number.isSafeInteger(e) || e < best) continue;
      best = e;
      desks = st.trust[k].desks;
    }
    return best >= 1 ? { epoch: best, desks: desks || [] } : null;
  }

  function namedOnOlder(writerKeyId, topEpoch) {
    for (const k of Object.keys(st.trust)) {
      const e = Number(k);
      if (!Number.isSafeInteger(e) || e >= topEpoch) continue;
      const row = st.trust[k];
      if ((row.desks || []).some(d => d.keyId === writerKeyId)) return true;
      if ((row.prior || []).some(d => d.keyId === writerKeyId)) return true;
    }
    return false;
  }

  /* Once a newer epoch is loaded, a key it does not name is removed at every older epoch, so a file that key seals
     under the old team file is refused. At the newer epoch the same key is removed where an older loaded roster named
     it, and a later rev of one epoch removes a key an earlier rev of that epoch named. A stranger stays not-roster. */
  function removedAfterMove(writerKeyId, epoch, opened) {
    if (!pin || isLeadKey(writerKeyId) || !isCount(epoch)) return null;
    const top = newestRoster();
    if (!top || epoch > top.epoch) return null;
    if (top.desks.some(d => d.keyId === writerKeyId)) return null;
    const namedBefore = namedOnOlder(writerKeyId, top.epoch);
    if (epoch < top.epoch) return (opened || namedBefore) ? R("removed") : null; /* plant:fk1-removed */
    if (epoch !== top.epoch) return null;
    const row = st.trust[String(epoch)];
    const droppedHere = !!row && (row.prior || []).some(d => d.keyId === writerKeyId)
      && !(row.desks || []).some(d => d.keyId === writerKeyId);
    if (namedBefore || droppedHere) return R("removed"); /* plant:s2-remove */
    return null;
  }

  /* Whether this blob would replace or delete a file the removed writer's path held here before its removal. A file landed
     inside the grace is not one, nor is the blob already applied there, which land then calls stale. */
  function heldBeforeRemoval(r) {
    const key = pathKey(r.path), prev = has(st.applied, key) ? st.applied[key] : null;
    return !!prev && !prev.del && prev.id !== r.id && !(prev.at > st.gone[r.writerKeyId]);
  }

  /* One blob judged: blob.cjs's first line under `trust` at `epoch` with `key`, against `floors`; a key the newest
     loaded epoch leaves off its roster is then removed, at an older epoch and at the newest where an older roster named
     it, but for a blob the lead takes inside the grace (leadGrace); then a supersedes that names a blob this program took
     must name one of the same path and writer. */
  function judge(blob, trust, epoch, key, floors, asked, grace) {
    const r = B.openBlob({ blob, relayTeamId: pin.rt, epoch, teamKey: key, trust, counters: floors });
    if (r.ok || r.reason === "not-roster") {
      const writer = r.ok ? r.writerKeyId : (blob && blob.writerKeyId);
      const at = r.ok ? r.epoch : (isCount(blob && blob.epoch) ? blob.epoch : epoch);
      const ask = asked === true && r.ok && (r.kind === "delete" || (r.kind === "file" && Buffer.byteLength(r.body, "utf8") <= INVITE_UPLOAD_MAX))
        && r.path.toLowerCase() === ("desks/" + writer + "/join.json").toLowerCase();
      let gone = removedAfterMove(writer, at, r.ok);
      if (ask) gone = null; /* plant:ask-rejoin */
      /* Sealed by the removed key no later than the lead saw its removal, give or take a clock running ahead: the counter is
         the writer's clock, signed. */
      let before = true, ahead = 0;
      ahead = REMOVED_CLOCK_AHEAD_MS; /* plant:lead-grace-ahead */
      before = r.ok && has(st.gone, writer) && r.counter <= st.gone[writer] + ahead; /* plant:lead-grace-before */
      /* THE GRACE ADDS, IT NEVER REPLACES: the counter is the
         writer's own number, so a removed desk could otherwise seal a back-dated blob and overwrite what it held before the
         removal, its stored statistics among them, for as long as the grace runs. */
      let replaces = false;
      replaces = r.ok && heldBeforeRemoval(r); /* plant:grace-held */
      if (gone && grace === true && r.ok && before && !replaces) gone = null;
      if (gone) return gone;
    }
    if (!r.ok) return r;
    if (r.supersedes !== null && has(st.taken, r.supersedes)) {
      const was = st.taken[r.supersedes];
      const handover = r.path === TEAM_NAME && r.kind === "file" ? judgedBytes(r.body) : null;
      const genuineHandover = !!(handover && Array.isArray(handover.chain)
        && handover.chain.some(k => k.keyId === was.writer)
        && handover.chain.some(k => k.keyId === r.writerKeyId)
        && handover.doc && handover.doc.lead && handover.doc.lead.keyId === r.writerKeyId);
      /* The lead's own sealing, or its own edition, takes the place of an author's file. */
      const overAuthor = r.role === "lead" && was.author === true;
      /* Once a handover has landed, the lead pinned now takes on a root file of a key earlier in its chain. */
      let handedOn = false;
      handedOn = r.role === "lead" && r.writerKeyId === pin.lead.keyId && isLeadKey(was.writer); /* plant:chain-handed */
      let samePath = was.path.toLowerCase() === r.path.toLowerCase();
      samePath = pathKey(was.path) === pathKey(r.path); /* plant:chain-path-fold */
      if (!samePath || (was.writer !== r.writerKeyId && !genuineHandover && !handedOn && !overAuthor)) return R("outside-place"); /* plant:chain-same */
    }
    return r;
  }

  function remember(id, rec) {
    st.taken[id] = rec;
    const ids = Object.keys(st.taken);
    for (let i = 0; i < ids.length - TAKEN_MAX; i++) delete st.taken[ids[i]];
  }

  /* A judged blob into the mirror, whole, by the host's atomic write; a deletion removes the file. The writer's floor rises
     only once the mirror holds it. */
  function land(r, own, judged) {
    const key = pathKey(r.path);
    const prev = has(st.applied, key) ? st.applied[key] : null;
    if (prev && prev.writer === r.writerKeyId && !later(r, prev)) return { ok: true, path: r.path, stale: true }; /* plant:stale-epoch */
    const held = judged !== undefined ? judged : own === true ? ownHeld(r, key) : null;
    if (held && held.pass !== true) return held;
    /* Judged before the write, and said here: the batch's landing of a root file does not say a refusal of its own.
       The counter stays where it was, so a later genuine head is not refused as a replay of one that was left out.
       A deletion keeps the t already taken, so the same older head does not come back after the file is gone. */
    let head = null;
    if (r.path === HEAD_NAME && r.kind === "file") {
      head = headJudged(r.body, true);
      if (!head.ok && head.again && (!st.heldHead || later(r, st.heldHead))) { st.heldHead = heldHeadOf(r); persist(); } /* plant:head-held */
      if (!head.ok) return dropSaid(HEAD_NAME, head);
      if (st.heldHead && !later(st.heldHead, r)) st.heldHead = null;
    }
    try {
      if (r.kind === "delete") io.remove(r.path);
      else io.write(r.path, r.body);
    } catch (e) {
      say(r.path + " could not be written into the mirror - " + (e && e.message));
      return { ok: false, reason: "unwritten", said: "That file could not be written into the mirror.", served: false };
    }
    if (head) st.headT = head.t;
    st.counters = B.raiseCounter(st.counters, r.writerKeyId, r.epoch, r.counter); /* plant:floor-raise */
    st.applied[key] = { writer: r.writerKeyId, epoch: r.epoch, counter: r.counter, id: r.id, at: clock(),
      sha: r.kind === "delete" ? null : sha256(Buffer.from(r.body, "utf8")), del: r.kind === "delete" };
    if (r.supersedes) st.applied[key].over = r.supersedes;
    /* Through the lead's own line, its key not held here yet: recorded as sent once it opens under that key (landTeam). */
    if (r.copy === true) st.applied[key].copy = true;
    remember(r.id, r.role === "author" ? { path: r.path, writer: r.writerKeyId, author: true } : { path: r.path, writer: r.writerKeyId });
    if (r.path === TEAM_NAME && r.kind === "file") { st.leadEpoch = Math.max(st.leadEpoch, r.epoch); noteAuthors(r.body); }
    if (own === true && r.copy !== true) sentFrom(r, key);
    /* On the lead's side an author's file is what the relay holds of that path: it goes up again only once this computer seals it anew. */
    if (r.role === "author" && pin && r.mine === pin.lead.keyId) {
      sentFrom(r, key);
      if (r.epoch < teamEpoch()) st.sent[key].owe = true; /* sealed for a key the team has left: sent again under the present one. plant:author-behind */
    }
    if (r.kind !== "delete") st.afresh = null; /* the relay has put a file back into the mirror */
    persist();
    return r.kind === "delete" ? { ok: true, deleted: true, path: r.path } : { ok: true, path: r.path };
  }

  /* A blob of this program's own key that its record does not show it sent, judged against that record before it is written.
     Not later than the last upload recorded for the path: older, and nothing changes. Later, but the mirror holds neither
     its bytes nor the bytes last sent there: the path changed here and on another computer of this key, and the relay
     serves the other. That blob is written; the bytes here are kept beside it first (keepApart) and never replace it. The
     team file and the head, which no copy may sit beside, go by their own order (rootHere): the newer stands, the relay's
     at a tie, and the one passed over is said and kept in `clash`. The edit here, where newer, takes the blob as the last
     sent, so it replaces it. Null: it is written as any blob is. The relay keeps one live blob a chain and takes a key's
     counters in order. */
  function ownHeld(r, key) {
    const base = has(st.sent, key) ? st.sent[key] : null;
    if (base && !later(r, base)) return { ok: true, path: r.path, stale: true }; /* plant:own-older */
    const now = lookAt(r.path);
    const have = now == null ? null : sha256(toBytes(now));
    const want = r.kind === "delete" ? null : sha256(Buffer.from(r.body, "utf8"));
    const sent = base && !base.del ? base.sha : null;
    const edit = have !== want && have !== sent;
    let parallel = false;
    parallel = edit && key !== pathKey(TEAM_NAME) && key !== pathKey(HEAD_NAME); /* plant:own-parallel */
    const rootName = key === pathKey(HEAD_NAME) ? HEAD_NAME : TEAM_NAME;
    const root = edit && !parallel ? rootHere(r, rootName === HEAD_NAME, now, base) : null;
    let here = !!root;
    here = !!root && root.here; /* plant:own-root-newer */
    /* Opened by the lead's own line and older than the edit here, it changes nothing and says nothing: the same blob, opened again once
       its key is held, settles it, said once there. */
    if (here && r.copy === true) return { ok: true, path: r.path, stale: true, kept: true };
    if (root && root.orders) rootClash(rootName, root.orders, here, root.dropped, root.fork); /* plant:root-clash */
    if (here) { sentFrom(r, key); persist(); return { ok: true, path: r.path, stale: true, kept: true }; } /* plant:own-edit */
    let kept = true;
    kept = !parallel || now == null || keepApart(r.path, now); /* plant:own-apart */
    if (!kept) return { ok: false, reason: "unwritten", said: "That file could not be written into the mirror.", served: false };
    /* The relay's file stands over the edit here: written as any blob is, at an older epoch too (landTeam). */
    return root && root.orders ? { pass: true } : null;
  }

  /* The team file or the head changed here and served by the relay from another computer of this key: whether the edit here is the
     newer, and both orders. An edit here that does not read as this team's file or head is not the newer; a blob the head's own
     judgement would leave out leaves the edit as it is, with no orders. */
  function rootHere(r, head, now, base) {
    const gone = r.kind === "delete";
    if (gone) return { here: true, orders: null };
    let theirs = null, mine = null, ids = null;
    if (head) {
      const h = headJudged(r.body, false);
      if (!h.ok) return { here: true, orders: null };
      theirs = { t: h.t };
      const m = now == null ? null : headJudged(toBytes(now).toString("utf8"), false);
      mine = m && m.ok ? { t: m.t } : null;
    } else {
      const t = judgedBytes(r.body);
      if (!t) return { here: true, orders: null };
      theirs = { epoch: t.epoch, rev: t.rev };
      const m = now == null ? null : judgedBytes(now);
      mine = m ? { epoch: m.epoch, rev: m.rev } : null;
      ids = m ? { here: rosterOf(m.doc).map(d => d.deskId), team: rosterOf(t.doc).map(d => d.deskId) } : null;
    }
    if (!mine) return { here: false, orders: null };
    let here = rootAhead(mine, theirs);
    /* A FORK, never superseded in silence: the edit here moved the epoch above the last
       this computer sent, and the relay's own file moved above it too, its key made apart. The relay's stands; the edit here is set
       aside, said and kept, and its Studio applies its removals again on top of the relay's file. */
    const fork = !head && !!base && mine.epoch > base.epoch && r.epoch > base.epoch;
    here = here && !fork; /* plant:team-fork */
    /* Of the team file, each member the passed-over roster names and the standing one does not, so none goes in silence. */
    let dropped;
    dropped = ids ? onlyIn(here ? ids.team : ids.here, here ? ids.here : ids.team) : undefined; /* plant:clash-dropped */
    return { here, orders: { here: mine, team: theirs }, dropped, fork: fork && !here };
  }

  /* Both computers changed a root file: the one passed over is said once and kept for the lead's Studio to tell (rootClash), with,
     for the team file, the members only it named (`dropped`): a member the other computer added, or one the standing file took off. */
  function rootClash(rel, orders, here, dropped, fork) {
    st.clash[rel] = { kept: here ? "here" : "team", here: orders.here, team: orders.team, at: clock() };
    if (Array.isArray(dropped)) st.clash[rel].dropped = dropped;
    /* Of those, the ones the team file this computer last sent or took did not name: added since, on the passed-over side. The
       rest were in both computers' file before and the standing side took them off. Kept only where that file's roster is known. */
    const base = rel === TEAM_NAME && has(st.sent, pathKey(TEAM_NAME)) ? st.sent[pathKey(TEAM_NAME)] : null;
    let added = null;
    added = Array.isArray(dropped) && base && Array.isArray(base.ids) ? dropped.filter(d => base.ids.indexOf(d) < 0) : null; /* plant:clash-added */
    if (added) st.clash[rel].added = added;
    persist();
    say(here
      ? rel + " changed on this computer and on another at once; this computer's (" + rootSaid(orders.here) + ") is the newer and replaces the team's ("
        + rootSaid(orders.team) + "), so a change made only on the other is no longer the team's"
      : fork ? rel + " changed on this computer and on another at once, each moving the key number; the team's (" + rootSaid(orders.team)
        + ") stands, and this computer's (" + rootSaid(orders.here) + ") is set aside, so a change made only here is no longer the team's"
      : rel + " changed on this computer and on another at once; the team's (" + rootSaid(orders.team) + ") is the newer and stands, and this computer's ("
        + rootSaid(orders.here) + ") was not sent, so a change made only here is no longer the team's");
  }

  /* Whether the mirror has a file at `rel`; one that is held is there. */
  function stands(rel) {
    try { return lookAt(rel) != null; } catch (e) { if (e && e.held) return true; throw e; }
  }

  /* Bytes of `rel` kept beside it under a sync client's conflict name, which the desk and Studio read as a copy of that file and
     not a second catalog; stopped by content hash, so they never go up, and said once. False where they could not be written. */
  function keepApart(rel, bytes) {
    const cut = rel.lastIndexOf("/") + 1, name = rel.slice(cut), dot = name.lastIndexOf(".");
    const stem = dot > 0 ? name.slice(0, dot) : name, ext = dot > 0 ? name.slice(dot) : "";
    const when = new Date(clock()), day = Number.isNaN(when.getTime()) ? "" : " " + when.toISOString().slice(0, 10);
    let copy = null;
    for (let n = 1; n <= 99 && !copy; n++) {
      const c = rel.slice(0, cut) + stem + " (conflicted copy" + day + (n > 1 ? " " + n : "") + ")" + ext;
      if (!stands(c) && !has(st.applied, pathKey(c)) && !has(st.sent, pathKey(c))) copy = c;
    }
    if (!copy) return false;
    try { io.write(copy, bytes); }
    catch (e) { say(copy + " could not be written into the mirror - " + (e && e.message)); return false; }
    st.refused[pathKey(copy)] = { sha: sha256(toBytes(bytes)), why: KEPT_APART };
    persist();
    say(rel + " changed on this computer and on another at once; the other's is the team's, and this computer's is kept beside it as "
      + copy + ", which stays on this computer");
    return true;
  }

  /* The copies keepApart made that still sit in the mirror as they were kept, for the desk to tell the person where their version
     went: each whole file stopped as kept-apart whose bytes are still the stopped ones. A copy edited since would go up as a new
     file, and a copy removed is gone, so neither is listed. */
  function keptApart() {
    const out = [];
    for (const rel of io.list()) {
      if (TMP_RE.test(rel)) continue;
      const key = pathKey(rel), stop = has(st.refused, key) ? st.refused[key] : null;
      const bytes = stop && stop.why === KEPT_APART ? io.read(rel) : null;
      let listed = false;
      listed = bytes != null && sha256(toBytes(bytes)) === stop.sha; /* plant:kept-apart-listed */
      if (listed) out.push(rel);
    }
    return out;
  }

  /* A counter this key already used, whether the blob landed or a newer one of its path passed over it. The next upload
     has to clear it, or the relay refuses the file as an older copy. */
  function noteOwn(r) {
    if (isCount(r && r.counter)) st.own = Math.max(st.own, r.counter); /* plant:own-counter */
  }

  /* This program's record taken to show it sent this blob, as sentOut does for an upload: the path's last upload, the bytes
     the team holds of it, and a counter the next upload will pass. */
  function sentFrom(r, key) {
    const was = has(st.sent, key) ? st.sent[key] : null;
    const rec = { id: r.id, epoch: r.epoch, counter: r.counter, sha: r.kind === "delete" ? null : sha256(Buffer.from(r.body, "utf8")),
      size: Number.isSafeInteger(r.size) && r.size >= 0 ? r.size : 0, del: r.kind === "delete" };
    /* Taken from the relay, not sent from here: the edit that replaces it names that blob. */
    rec.taken = true;
    if (key === pathKey(TEAM_NAME) && r.kind !== "delete") rec.ids = rosterIdsOf(r.body);
    st.sent[key] = rec;
    st.bytes = Math.max(0, st.bytes - (was ? was.size : 0)) + rec.size;
    delete st.refused[key];
    if (r.role !== "author") noteOwn(r); /* an author's counter never moves this key's */
  }
  /* The desk ids a team file's roster names, from its text, or none where it does not read. */
  function rosterIdsOf(text) {
    let doc = null;
    try { doc = JSON.parse(String(text || "").replace(/^\uFEFF/, "")); } catch { doc = null; }
    return doc ? onlyIn(rosterOf(doc).map(d => d.deskId), []).slice(0, DROPPED_MAX) : [];
  }

  /* The blob ids this program's record shows it sent: the last upload of each path and of each invitation's copy. */
  function wroteIds() {
    const ids = new Set();
    for (const k of Object.keys(st.sent)) ids.add(st.sent[k].id);
    for (const h of Object.keys(st.sentInv)) for (const k of Object.keys(st.sentInv[h])) ids.add(st.sentInv[h][k].id);
    return ids;
  }
  const ownOf = (c, r) => !!c && typeof c.mine === "string" && c.mine === r.writerKeyId;

  /* A team file this program is told to judge by, as a caller holding it: signed under the pin for this team and relay,
     its rev at or above the floor. Its roster becomes the trust of its epoch; the floor is not raised. */
  function holdTeam(doc) {
    const t = teamJudged(doc);
    if (!t.ok) return t;
    const cur = B.revCurrent(st.revs, revKey(t));
    if (!cur.ok) return cur;
    keepTrust(t);
    persist();
    return { ok: true, epoch: t.epoch };
  }

  /* The contract's accept: the team file passed is judged under the pin and its rev at or above the floor, and the blob is
     judged under that file's roster and epoch (blob.cjs refuses one over the size cap before anything else). */
  function acceptBlob(input) {
    const i = input || {};
    const b = i.blob;
    const t = teamJudged(i.teamDoc);
    if (!t.ok) return t;
    const cur = B.revCurrent(st.revs, revKey(t));
    if (!cur.ok) return cur; /* plant:rev-current */
    const r = judge(b, leadTrust(rosterOf(t.doc), t.chain), t.epoch, i.teamKey, st.counters);
    if (!r.ok) return r;
    if (r.path === TEAM_NAME && r.kind === "file") {
      const landed = landTeam(r, null);
      return landed.ok ? { ok: true, path: r.path } : landed;
    }
    const landed = land(r);
    if (!landed.ok || landed.stale || landed.deleted) return landed;
    return receipt(r, t, b);
  }

  /* The roster row for the signing key. The place on the blob is the relay's word, and it does not choose the row. */
  function receipt(r, t, blob) {
    const row = rosterOf(t.doc).find(d => d.keyId === r.writerKeyId);
    let deskId = blob && typeof blob.place === "string" && blob.place.startsWith("desk:") ? blob.place.slice(5) : null;
    if (row) deskId = row.deskId; /* plant:s2-count */
    if (!row && r.role === "lead") deskId = null;
    return { ok: true, path: r.path, keyId: r.writerKeyId, deskId: deskId, rev: t.rev, epoch: t.epoch };
  }

  /* A team file arriving through the relay: the lead's, judged as a team file before it is written. The same bytes as the
     mirror's are nothing new; a lower or equal rev of other bytes is a replay, and so is an older epoch than the file
     the mirror already holds, whatever its rev. */
  function landTeam(r, ctx) {
    let doc = null;
    try { doc = JSON.parse(r.body.replace(/^\uFEFF/, "")); } catch { doc = null; }
    const t = teamJudged(doc);
    if (!t.ok) return t;
    lookAt(TEAM_NAME); /* a held file stops the landing here, before the pin or anything else has moved */
    /* Read under the pin before a handover moves it: under the new lead the mirror's file judges as nobody's. */
    let before = null;
    before = t.handed ? heldTeam() : null; /* plant:hold-before-move */
    if (before && t.epoch < before.epoch) return R("replay-rev");
    followHandover(t);
    const sha = sha256(Buffer.from(r.body, "utf8"));
    const prev = has(st.applied, TEAM_NAME) ? st.applied[TEAM_NAME] : null;
    if (prev && !prev.del && prev.sha === sha) {
      st.counters = B.raiseCounter(st.counters, r.writerKeyId, r.epoch, r.counter);
      /* After a start over, this key's own team file of the same bytes, newer than the one recorded, is the one the relay holds. */
      const mine = has(st.sent, TEAM_NAME) ? st.sent[TEAM_NAME] : null;
      if (ownOf(ctx, r) && r.copy !== true && prev.copy !== true && mine && mine.owe === true && later(r, mine)) sentFrom(r, TEAM_NAME);
      /* The file the lead's own line brought, now opened under its key: this computer is in step, and the next edit replaces that blob. */
      else if (ownOf(ctx, r) && r.copy !== true && prev.copy === true && (!mine || later(r, mine))) { sentFrom(r, TEAM_NAME); delete prev.copy; }
      persist();
      return { ok: true, path: TEAM_NAME, same: true };
    }
    const held = heldTeam();
    /* This key's own file at an older epoch than an edit here never sent (a move made offline, met by the other computer's edit
       at the old epoch): the same rule as within an epoch (ownHeld), so the edit, the newer by epoch, takes that blob as the last
       sent and replaces it at the relay, and the other is said and kept. Anything else at an older epoch is a replay. */
    let ahead = null;
    ahead = held && t.epoch < held.epoch && ownOf(ctx, r) ? ownHeld(r, pathKey(TEAM_NAME)) : null; /* plant:own-epoch-ahead */
    if (ahead && ahead.kept) return ahead;
    if (held && t.epoch < held.epoch && !(ahead && ahead.pass === true)) return R("replay-rev"); /* plant:epoch-hold */
    const lr = B.revLoad(st.revs, revKey(t));
    if (!lr.ok) return lr; /* plant:team-rev */
    const landed = land(r, ownOf(ctx, r), ahead && ahead.pass === true ? ahead : undefined);
    if (!landed.ok || landed.stale) return landed;
    st.revs = lr.revs;
    keepTrust(t);
    if (st.stranded && t.epoch > st.stranded.epoch) { st.stranded = null; st.behind = {}; } /* plant:stranded-out-recopy */
    persist();
    headAgain(); /* plant:head-again-team */
    if (ctx && typeof ctx.onTeam === "function") {
      try { ctx.onTeam(); } catch (e) { say("the team file could not be heeded - " + (e && e.message)); }
    }
    return landed;
  }

  /* The roster of the team file the mirror holds, where the pinned lead signed it for this team and relay: on the lead's
     side its own file, on a desk's the one landTeam wrote. A rev below one already kept for its epoch changes nothing. */
  function trustFromMirror() {
    const t = heldTeam();
    if (t) { followHandover(t); keepTrust(t); }
    return t;
  }

  /* The team file the mirror holds, judged under the pin, or null. Thrown while another program holds the file: what it says is then not
     known, and the cycle asks again. */
  function heldTeam() {
    const b = lookAt(TEAM_NAME);
    return b ? judgedBytes(b) : null;
  }
  function judgedBytes(b) {
    let doc = null;
    try { doc = JSON.parse(toBytes(b).toString("utf8").replace(/^\uFEFF/, "")); } catch { return null; }
    const t = teamJudged(doc);
    return t.ok ? t : null;
  }

  /* ---- a computer's own line in the team file's upload (the header's EPOCH MOVE) ---- */

  const atRoot = m => m.place === undefined || m.place === null || m.place === "root";
  const boxOf = doc => (table(doc) && table(doc.lead) && HEX64.test(String(doc.lead.box)) ? doc.lead.box : null);
  function agreed(ctx, box) {
    try { return ctx.agree(box); } catch { return null; }
  }

  /* On the lead's side: the lines the team file being sent carries, or null: one for each desk its roster names and has let in, by that
     entry's own box, and the lead's own; so a desk taken off the roster has none in this file or any later one. None at all where the
     file is sealed for another epoch than its own, whose key its roster need not be let into. False where the lead's own cannot be made:
     its box is out of reach, so no desk's can be either. A desk whose own box agrees with nobody is left out alone. */
  function keyLines(op, me, sealing, ctx) {
    if (op.invite || op.kind !== "file" || pathKey(op.rel) !== pathKey(TEAM_NAME) || me.place !== "root" || !ctx || typeof ctx.agree !== "function") return null;
    const t = judgedBytes(op.body), leadBox = t ? boxOf(t.doc) : null;
    if (!leadBox) return null;
    if (t.epoch !== sealing.epoch) return null; /* plant:line-epoch */
    const bound = { rt: pin.rt, teamId: pin.teamId, leadKeyId: me.keyId, leadBox, epoch: sealing.epoch }, rows = [];
    for (const r of Array.isArray(t.doc.roster) ? t.doc.roster : []) {
      if (!table(r) || !table(r.desk) || !HEX64.test(String(r.desk.box)) || !rosterOf({ roster: [r] }).length) continue;
      /* Named and not let in: the file holds no key for that desk, so neither does a line. */
      if (!table(r.wrap) || r.wrap.epoch !== t.epoch) continue; /* plant:line-let-in */
      const row = deskLineOf(agreed(ctx, r.desk.box), Object.assign({ deskId: r.desk.id, deskBox: r.desk.box }, bound));
      if (row) rows.push(row); /* plant:desk-lines */
    }
    const own = leadLineOf(agreed(ctx, leadBox), bound);
    let held = false;
    held = !own; /* plant:line-held */
    if (held) return false;
    if (own) rows.push(own); /* plant:lead-line */
    return B.sealLines(rows, sealing.key);
  }

  /* The tag and key of this computer's own line in a blob `m` describes: a desk's by the lead's box in the team file held as the batch
     began or, before it holds one, the box its invitation names (F6); on the lead's side by the lead's own box. The key id is the
     blob's writer, so a desk back after a handover finds its line under the key it does not follow yet, where the lead kept its box. */
  function lineFinder(held, ctx) {
    const self = ctx && ctx.self;
    if (!pin || !self || typeof ctx.agree !== "function" || typeof self.place !== "string") return () => null;
    const desk = self.place.startsWith("desk:");
    let box = held ? boxOf(held.doc) : null;
    if (desk && !box && HEX64.test(String(ctx.inviteBox))) box = ctx.inviteBox; /* plant:invite-box */
    /* A profile of the lead's key restored after a move holds no team file: the box it holds itself is the lead's. */
    if (!desk && HEX64.test(String(self.box))) box = self.box; /* plant:lead-own-fresh */
    if (!box || (!desk && self.place !== "root")) return () => null;
    let dh;
    return m => {
      if (dh === undefined) dh = agreed(ctx, box);
      const bound = { rt: pin.rt, teamId: pin.teamId, leadKeyId: m.writer, leadBox: box, epoch: m.epoch };
      return desk ? deskLineOf(dh, Object.assign({ deskId: self.place.slice(5), deskBox: self.box }, bound)) : leadLineOf(dh, bound);
    };
  }
  /* A root blob's lines, and the key of this computer's own among them or null. The key is for opening that one blob: it is kept nowhere. */
  function linesIn(it) {
    const parts = it && table(it.meta) && atRoot(it.meta) && it.meta.del !== true ? B.linesOf(toBytes(it.ct)) : null;
    return parts && parts.count > 0 ? parts : null;
  }
  const hasLines = it => !!linesIn(it);
  function lineKey(it, ctx) {
    const parts = ctx && typeof ctx.row === "function" ? linesIn(it) : null;
    return parts ? B.openLine(parts, ctx.row(it.meta)) : null;
  }
  const heldKey = (m, ctx) => (ctx && typeof ctx.keyFor === "function" ? ctx.keyFor(m.epoch) : null);
  const sameKey = (a, b) => !!a && !!b && toBytes(a).equals(toBytes(b));

  /* `answer()`, or `held` while another program holds the mirror's file it reads. */
  function whileHeld(held, answer) {
    try { return answer(); } catch (e) { if (e && e.held) return held; throw e; }
  }
  /* Whether this program holds the relay's current team file: the mirror's is the one it last sent or took as the relay's at the
     root, nothing of it is owed, and no lead blob at a newer epoch waits for a key. Its Studio moves the epoch, and posts a device
     list, only then; not while the file is held. */
  function teamInStep() { return whileHeld(false, inStepNow); }
  function inStepNow() {
    const bytes = lookAt(TEAM_NAME);
    const sent = has(st.sent, pathKey(TEAM_NAME)) ? st.sent[pathKey(TEAM_NAME)] : null;
    if (bytes == null || !sent || sent.del || sent.owe === true || sent.sha !== sha256(toBytes(bytes))) return false;
    const held = heldTeam(), top = held ? held.epoch : 0;
    return !st.pending.some(p => isLeadKey(p.writer) && p.epoch > top);
  }
  /* A member's file this program could not take under the key and the roster it holds for the file's epoch names its place, the first such an
     epoch: should that key be set aside (resendEpoch), it is `due` and the list is read again from there (relist). Up to `to` it was read
     again once, and names none. */
  function keepUnread(it, reason) {
    const m = it.meta, e = String(m.epoch);
    if (["bad-signature", "not-roster", "removed"].indexOf(reason) < 0 || isLeadKey(m.writer) || typeof m.pub === "string" || !has(st.trust, e) || !Number.isSafeInteger(it.seq)) return;
    const u = has(st.unread, e) ? st.unread[e] : { to: 0 };
    if (it.seq <= u.to) return; /* plant:unread-once */
    st.unread[e] = Object.assign({}, u, { from: Number.isSafeInteger(u.from) ? Math.min(u.from, it.seq) : it.seq }); /* plant:unread-kept */
  }
  /* A lead's file waiting at an epoch whose key this program holds comes before a list read again, since its roster judges what the list
     brings. One tried under that very key and still shut holds nothing up: it may never open. */
  const triedUnder = new Map();
  function leadFirst() {
    return st.pending.some(p => {
      const key = isLeadKey(p.writer) && typeof o.keyFor === "function" ? o.keyFor(p.epoch) : null;
      if (key && triedUnder.get(p.id) === sha256(toBytes(key))) return false; /* plant:relist-lead-tried */
      return !!key;
    });
  }
  /* WHAT WENT UNDER A KEY SET ASIDE GOES AGAIN: every file this computer last sent at
     `epoch`, the team file aside, is owed once more, so the next cycle seals it under the key that stands for that epoch now and it
     replaces the blob no desk can open. What members sent at that epoch and this program could not open is listed again (keepUnread). The
     count of files owed. */
  function resendEpoch(epoch) {
    let n = 0;
    const u = has(st.unread, String(epoch)) ? st.unread[String(epoch)] : null;
    if (u && Number.isSafeInteger(u.from)) {
      st.relistFrom = Number.isSafeInteger(st.relistFrom) ? Math.min(st.relistFrom, u.from) : u.from;
      st.unread[String(epoch)] = Object.assign({}, u, { due: true });
      persist();
    }
    for (const k of Object.keys(st.sent)) {
      const rec = st.sent[k];
      if (k === pathKey(TEAM_NAME) || rec.del || rec.epoch !== epoch || rec.taken === true) continue;
      st.sent[k] = Object.assign({}, rec, { owe: true }); /* plant:resend-aside */
      n++;
    }
    if (n) persist();
    return n;
  }

  /* Whether this program is behind the relay's team file, and fetching what it needs: a lead blob at a newer epoch than the team file
     it holds waits for its key, or the mirror's team file was opened by the lead's own line and has not opened under its key.
     Behind as well while the file is held, so nothing of the lead's goes out on a guess. */
  function teamBehind() { return whileHeld(true, behindHere); }
  function behindHere() {
    const held = heldTeam(), top = held ? held.epoch : 0;
    if (st.pending.some(p => isLeadKey(p.writer) && p.epoch > top)) return true;
    const got = has(st.applied, pathKey(TEAM_NAME)) ? st.applied[pathKey(TEAM_NAME)] : null, bytes = lookAt(TEAM_NAME);
    return !!got && got.copy === true && bytes != null && got.sha === sha256(toBytes(bytes));
  }

  /* The epoch of the team file this program holds, or 0: nothing it sends is sealed under an older one. */
  function teamEpoch() {
    const t = heldTeam();
    return t ? t.epoch : 0;
  }

  function floorAt(floors, writer, epoch) {
    const k = "c\n" + writer + "\n" + epoch;
    return has(floors, k) && Number.isSafeInteger(floors[k]) ? floors[k] : 0;
  }
  function floorsWith(floors, writer, epoch, value) {
    const out = Object.assign({}, floors);
    out["c\n" + writer + "\n" + epoch] = value;
    return out;
  }

  function pend(it, floors) {
    const m = it.meta;
    if (st.pending.some(p => p.id === m.id)) return;
    st.pending.push({ seq: it.seq, id: m.id, epoch: m.epoch, writer: m.writer,
      floor: it.floor !== undefined ? it.floor : floorAt(floors, m.writer, m.epoch) });
    while (st.pending.length > PENDING_MAX) {
      const gone = st.pending.shift();
      say("a file from " + gone.writer + " waited too long for its key and was let go");
    }
  }
  const unpend = id => { st.pending = st.pending.filter(p => p.id !== id); };
  /* A blob a catch-up page holds for its last page, with the floor it is judged against then; false where the list is full. */
  function holdLater(it, floors) {
    const m = it.meta;
    if (st.later.some(h => h.id === m.id)) return true;
    if (st.later.length >= LATER_MAX || !Number.isSafeInteger(it.seq) || !HEX32.test(String(m.id)) || !isCount(m.epoch) || !B.isId(m.writer)) return false;
    st.later.push({ seq: it.seq, id: m.id, epoch: m.epoch, writer: m.writer, floor: it.floor !== undefined ? it.floor : floorAt(floors, m.writer, m.epoch) });
    return true;
  }

  /* The public key of a writer this program trusts: the pinned lead, any key on its handover chain, or a desk one roster it already holds names, and
     only where that key id is a single public key. A public key the blob itself carries is not trust. */
  function trustedPub(writer) {
    if (!pin || !B.isId(writer)) return null;
    const lead = chainLeads().find(l => l.keyId === writer);
    if (lead) return lead.public;
    const pubs = [];
    for (const e of Object.keys(st.trust)) {
      for (const d of st.trust[e].desks) {
        if (d.keyId === writer && pubs.indexOf(d.public) < 0) pubs.push(d.public);
      }
    }
    return pubs.length === 1 ? pubs[0] : null;
  }

  /* The upload signature over this fetched blob's header and ciphertext, under a trusted writer. The team key is not
     required: the signature is the writer's, and the ciphertext may still be waiting for a key (F8, F7). */
  function signedUpload(it) {
    const m = it && it.meta, ct = toBytes(it && it.ct);
    const pub = m && trustedPub(m.writer);
    if (!pub || !ct) return false;
    const aad = B.aadOf({ relayTeamId: pin.rt, epoch: m.epoch, id: m.id, supersedes: m.supersedes == null ? null : m.supersedes,
      writerKeyId: m.writer, counter: m.counter });
    return !!aad && B.verifyUpload(pub, aad, ct, m.sig);
  }

  /* The keys and trust one blob is tried under, in order: the team key of its own epoch under the roster of that epoch (a
     desk's file needs that roster; the lead's needs only the pin); then the key of this computer's own line, for a team file of
     the lead's alone; on the lead's side, a live invitation's key for a desk not on the roster,
     self-certified by the public key the upload carried. */
  function triesFor(m, ctx, line) {
    const out = [];
    const key = ctx && typeof ctx.keyFor === "function" ? ctx.keyFor(m.epoch) : null;
    const known = has(st.trust, String(m.epoch));
    const lead = isLeadKey(m.writer);
    const rostered = known && st.trust[m.epoch].desks.some(d => d.keyId === m.writer);
    /* A key the roster already names, by a yes the relay refused, still asks or withdraws under the invitation's key. */
    let asking = !rostered;
    asking = !rostered || st.trust[m.epoch].desks.some(d => d.keyId === m.writer && d.public === m.pub); /* plant:e4-rostered-ask */
    if (!lead && asking && ctx && Array.isArray(ctx.inviteKeys) && typeof m.pub === "string" && HEX64.test(m.pub)
      && branchIdOf(m.pub) === m.writer) {
      for (const k of ctx.inviteKeys) out.push({ key: k.key, trust: leadTrust([{ deskId: m.writer, keyId: m.writer, public: m.pub }]), asked: true });
      /* A request at the standing door: the relay serves the box its door hello signed, and this lead's own box makes the key. */
      const door = doorKeyFor(m, ctx);
      if (door) out.push({ key: door, trust: leadTrust([{ deskId: m.writer, keyId: m.writer, public: m.pub }]), asked: true }); /* plant:door-open-lead */
    }
    const grace = lead ? null : leadGrace(m.writer, m.epoch, ctx);
    const desks = known ? st.trust[m.epoch].desks : [];
    if (key && grace) out.push({ key, trust: leadTrust(desks.some(d => d.keyId === m.writer) ? desks : desks.concat([grace])), grace: true });
    else if (key && (lead || known)) out.push({ key, trust: leadTrust(desks) });
    else if (key) out.push({ key, refuse: "epoch" });
    if (lead && line && !sameKey(line, key)) out.push({ key: line, trust: leadTrust(desks), line: true }); /* plant:own-line */
    return { tries: out, missing: !key, held: key };
  }

  function doorKeyFor(m, ctx) {
    if (!HEX64.test(String(m.box)) || !ctx || typeof ctx.agree !== "function" || !ctx.self || !HEX64.test(String(ctx.self.box)) || !pin) return null;
    let dh = null;
    try { dh = ctx.agree(m.box); } catch { dh = null; }
    return doorSealKey(dh, { rt: pin.rt, leadKeyId: pin.lead.keyId, leadBox: ctx.self.box, deskKeyId: m.writer, deskBox: m.box });
  }

  /* A desk blob waits for a key only at an epoch a verified lead blob has named, and only under a key the newest
     roster still names. The lead's own blob may wait at the epoch it has just named. */
  function mayPark(it) {
    const m = it && it.meta;
    if (!pin || !m || !isCount(m.epoch) || m.epoch > st.leadEpoch) return false;
    if (isLeadKey(m.writer)) return true;
    const top = newestRoster();
    return !!top && top.desks.some(d => d.keyId === m.writer);
  }

  /* A CATALOG SOMEBODY ELSE THAN THE LEAD WRITES (blob.cjs authorsOf). The one key, file and catalog the lead's permission names in the team
     file held now: opened with the epoch's box, then a catalog of that id signed by that key, or left out. It is written as the team's
     own editions are, sealed by the host under the team key (sealEdition). With no permission, nothing from that key is opened. */
  function authorRow(m) {
    const t = heldTeam();
    if (!t || !pin || !pin.rt || t.doc.lead.public !== pin.lead.public) return null;
    return B.authorsOf(t.doc, pin.rt).find(r => r.keyId === m.writer && m.place === "author:" + r.slot) || null;
  }
  /* Which file each author's slot is, kept past the permission itself. */
  function noteAuthor(m, file) {
    const slot = String(m.place).slice(7), was = has(st.authors, slot) ? st.authors[slot] : null;
    if (was && was.file === file && was.keyId === m.writer) return;
    st.authors[slot] = { file, keyId: m.writer };
    persist();
  }
  function noteAuthors(text) {
    const t = judgedBytes(Buffer.from(String(text || ""), "utf8"));
    if (t && pin && pin.rt) for (const r of B.authorsOf(t.doc, pin.rt)) noteAuthor({ place: "author:" + r.slot, writer: r.keyId }, r.file);
  }
  /* On the lead's computer: an author's blob not seen before and left out stands in the relay for that file, so the lead's next upload there
     replaces it. The file here and what is owed of it do not change. */
  function passedOver(m, ctx) {
    const a = has(st.authors, String(m.place).slice(7)) ? st.authors[String(m.place).slice(7)] : null;
    if (!a || a.keyId !== m.writer || !pin || !ctx || ctx.mine !== pin.lead.keyId || has(st.taken, m.id)) return;
    const k = pathKey(a.file);
    if (!has(st.sent, k)) return;
    st.sent[k] = Object.assign({}, st.sent[k], { id: m.id }); /* plant:author-passed */
    remember(m.id, { path: a.file, writer: m.writer, author: true });
    persist();
  }
  function openAuthored(it, blob, floors0, floors, ctx) {
    const m = it.meta, row = authorRow(m), what = "a catalog from " + m.writer;
    if (row) noteAuthor(m, row.file);
    /* Left out for good, it is still what the relay holds of that file: the lead's own is to replace it by its id. */
    const out = r => { passedOver(m, ctx); dropSaid(what, r); return null; };
    const key = ctx && typeof ctx.keyFor === "function" ? ctx.keyFor(m.epoch) : null;
    if (!row && !teamBehind()) { unpend(m.id); return out(R("author-ended")); }
    if (!row || !key) { pend(it, floors0); return null; }
    unpend(m.id);
    const r = B.openBlob({ blob, relayTeamId: pin.rt, epoch: m.epoch, teamKey: B.authorTeamKey(key, pin.rt, m.epoch, row),
      trust: { author: { keyId: row.keyId, public: row.public, file: row.file } }, counters: floors });
    if (!r.ok) return out(r);
    const was = r.supersedes !== null && has(st.taken, r.supersedes) ? st.taken[r.supersedes] : null, k = pathKey(r.path);
    if (was && (pathKey(was.path) !== k || !(was.author === true || isLeadKey(was.writer)))) return out(R("outside-place"));
    /* Fetched before the lead's own file took its place, and read after it. */
    if (has(st.applied, k) && st.applied[k].over === r.id) return null;
    let doc = null;
    try { doc = JSON.parse(r.body.replace(/^\uFEFF/, "")); } catch { doc = null; }
    if (!table(doc) || doc.kind !== "etiuda-catalog" || doc.id !== row.catalog || !Number.isSafeInteger(doc.rev) || doc.rev < 1) return out(R("outside-place"));
    if (!table(doc.sig) || doc.sig.keyId !== row.keyId || !B.verifySigned(row.public, "", signedBytes(doc), String(doc.sig.value || ""))) return out(R("bad-signature"));
    /* The relay holds the number an author declares to AUTHOR_REV_JUMP above their last, and cannot read the one sealed inside: that one leaves the
       leader as many numbers above it. What this computer took before is no measure, since a new one took nothing. */
    if (doc.rev > Number.MAX_SAFE_INTEGER - B.AUTHOR_REV_JUMP) return out(R("outside-place")); /* plant:author-rev-top */
    const sealed = typeof ctx.sealEdition === "function" ? ctx.sealEdition(r.body) : r.body;
    if (typeof sealed !== "string" || !sealed) { pend(it, floors0); return null; }
    r.body = sealed;
    r.mine = ctx.mine;
    r.size = blob.ciphertext.length;
    return { it, r };
  }

  /* One fetched blob opened, or pending where this program holds no key it could open under yet, or dropped and said. */
  function openOne(it, floors0, ctx) {
    const blob = envelopeOf(it);
    const m = it.meta;
    if (!blob) { dropSaid("a file from the server", R("bad-signature")); return null; }
    const floors = it.floor !== undefined ? floorsWith(floors0, m.writer, m.epoch, it.floor) : floors0;
    if (typeof m.place === "string" && m.place.startsWith("invite:")) return openInvited(it, blob, floors, ctx);
    if (typeof m.place === "string" && m.place.startsWith("author:")) return openAuthored(it, blob, floors0, floors, ctx);
    /* An item another desk left at this desk's addressed place is no file of the folder: the mirror passes over it,
       while notifying the channel that an addressed item arrived for this desk. */
    if (typeof m.place === "string" && m.place.startsWith("to:")) {
      unpend(m.id);
      if (!m.del && ctx && B.addressedTo(m, ctx.mine) && typeof ctx.onAddressed === "function") ctx.onAddressed(m);
      return null;
    }
    /* A request a desk joining by invitation sent, its key carried beside it (the relay marks only an invitation's upload so):
       the lead's to open; any other program passes over it and says nothing, as it passes over an invitation's place. */
    if (typeof m.pub === "string" && !isLeadKey(m.writer) && !(ctx && Array.isArray(ctx.inviteKeys))
      && !(has(st.trust, String(m.epoch)) && st.trust[m.epoch].desks.some(d => d.keyId === m.writer))) { unpend(m.id); return null; } /* plant:request-pass */
    /* Lines of a later form cannot be measured, whatever key the file needs: judged by the upload's signature alone. */
    if (m.writer === pin.lead.keyId && atRoot(m) && m.del !== true && !B.linesOf(toBytes(it.ct)) && signedUpload(it)) {
      unpend(m.id);
      noteNewer(it, floors0);
      dropSaid("a file from " + m.writer, R("newer-form"));
      return null;
    }
    const t = triesFor(m, ctx, isLeadKey(m.writer) ? lineKey(it, ctx) : null);
    let last = null;
    for (const x of t.tries) {
      if (x.refuse) { last = R(x.refuse); break; }
      const r = judge(blob, x.trust, m.epoch, x.key, floors, x.asked === true, x.grace === true);
      /* The request, or its own deletion when the desk that asked withdraws it. */
      if (r.ok && x.asked && !((r.kind === "delete" || (r.kind === "file" && Buffer.byteLength(r.body, "utf8") <= INVITE_UPLOAD_MAX)) /* plant:e4-lead-withdraw */
        && r.path.toLowerCase() === ("desks/" + m.writer + "/join.json").toLowerCase())) { last = R("outside-place"); break; }
      /* A line's key opens a team file and nothing else. */
      if (r.ok && x.line && (r.kind !== "file" || r.path !== TEAM_NAME)) { last = R("outside-place"); break; } /* plant:line-team-only */
      /* The lead's own computer still wants the key itself: that blob waits for it, and is opened again under it. */
      if (r.ok && x.line && ctx.self.place === "root") { r.copy = true; if (t.held) triedUnder.set(m.id, sha256(toBytes(t.held))); }
      if (r.ok) { r.size = blob.ciphertext.length; return { it, r }; }
      last = r;
      if (r.reason !== "bad-signature") break;
    }
    let wrongKey = false;
    wrongKey = isLeadKey(m.writer) && !!last && last.reason === "bad-signature"; /* plant:lead-key-wrong */
    if (wrongKey && t.held) triedUnder.set(m.id, sha256(toBytes(t.held)));
    if ((t.missing || wrongKey) && signedUpload(it) && (!last || last.reason === "bad-signature")) {
      if (!mayPark(it)) { unpend(m.id); dropSaid("a file from " + m.writer, R("epoch")); return null; } /* plant:pending-roster */
      pend(it, floors0); return null; /* plant:pending-sig */
    }
    unpend(m.id);
    if (relistOn && last && last.reason === "not-roster" && Number.isSafeInteger(it.seq) && !(st.stranger <= it.seq)) st.stranger = it.seq; /* plant:relist-stranger */
    if (last) keepUnread(it, last.reason);
    if (last && last.reason === "newer-form") noteNewer(it, floors0);
    dropSaid("a file from " + m.writer, last || R("bad-signature"));
    return null;
  }

  /* AN INVITATION'S OWN PLACE (the joining bootstrap, slice 3'wrap in small): what the lead sealed under one invitation's key alone,
     the team file for the desk that holds that key to read before it holds the team key of the file's epoch. A program that does not
     hold that key passes over it and says nothing. The desk that holds it opens it under that key and the pinned lead's signature
     alone, and takes from it the team file and nothing else; a deletion there is the relay's keep for the copy, never applied to the
     mirror. */
  function openInvited(it, blob, floors, ctx) {
    const m = it.meta;
    const seal = sealOf(m.place.slice(7), ctx);
    if (!seal || m.del === true) return null; /* plant:invite-pass */
    if (!isLeadKey(m.writer)) { dropSaid(seal.what, R("not-roster")); return null; }
    const r = judge(blob, leadTrust([]), m.epoch, seal.key, floors);
    if (!r.ok) { dropSaid(seal.what, r); return null; } /* plant:invite-judge */
    if (r.kind !== "file" || r.path !== TEAM_NAME) { dropSaid(seal.what, R("outside-place")); return null; }
    return { it, r };
  }
  /* A team file from a key this program does not follow yet: the root file, or an invitation's copy, of a lead the pinned
     key's genuine handovers lead to. The blob is opened under the team key, the desk's own line's or the invitation's, only to read
     whom the file names as its lead; it counts only where that file passes teamJudged as handed on, names its writer as the lead, and the blob
     then passes openBlob under that lead's key. Null for anything else. */
  function handedOne(it, floors0, ctx) {
    const m = it && it.meta;
    if (!pin || !table(m) || isLeadKey(m.writer) || m.del === true || typeof m.pub === "string") return null;
    for (const e of Object.keys(st.trust)) {
      const row = st.trust[e];
      if ((row.desks || []).concat(row.prior || []).some(d => d.keyId === m.writer)) return null;
    }
    const blob = envelopeOf(it);
    if (!blob) return null;
    const keys = [];
    if (typeof m.place === "string" && m.place.startsWith("invite:")) { const s = sealOf(m.place.slice(7), ctx); keys.push(s ? s.key : null); }
    else if (atRoot(m)) {
      keys.push(heldKey(m, ctx));
      if (ctx && ctx.self && ctx.self.place !== "root") keys.push(lineKey(it, ctx)); /* plant:line-by-writer */
    }
    let key = null, peek = null;
    for (const k of keys) if (k && !peek) { key = k; peek = peekBlob(blob, pin.rt, k); }
    if (!peek || peek.kind !== "file" || peek.path !== TEAM_NAME) return null;
    let doc = null;
    try { doc = JSON.parse(peek.body.replace(/^\uFEFF/, "")); } catch { return null; }
    const t = teamJudged(doc);
    /* A later form that hands the team on is told here, since no landing sees it. */
    if (t.reason === "newer-form" && table(doc.lead) && doc.lead.keyId === m.writer) noteNewer(it, floors0);
    if (!t.ok || !t.handed || !table(doc.lead) || doc.lead.keyId !== m.writer) return null;
    const floors = it.floor !== undefined ? floorsWith(floors0, m.writer, m.epoch, it.floor) : floors0;
    const r = judge(blob, leadTrust([], t.chain), m.epoch, key, floors);
    if (!r.ok || r.kind !== "file" || r.path !== TEAM_NAME) return null;
    r.size = blob.ciphertext.length;
    return { it, r };
  }

  function sealOf(id, ctx) {
    if (!ctx) return null;
    if (ctx.inviteSeal && ctx.inviteId === id) return { key: ctx.inviteSeal, what: "a file in this desk's invitation" };
    return null;
  }

  /* The newest of each path in `list` (by epoch, then counter), the rest of that path left: older copies in one batch.
     The key is the path key, the same fold as the mirror. toLowerCase would join the Kelvin sign with k and drop one
     of them. The assignment after the lowercase key replaces it, and lifting the assignment returns that lowercase. */
  function landNewest(list, out, ctx) {
    const best = new Map();
    let keyOf = x => x.r.path.toLowerCase();
    keyOf = x => pathKey(x.r.path); /* plant:land-fold */
    for (const x of list) {
      const k = keyOf(x);
      const had = best.get(k);
      if (!had || later(x.r, had.r)) best.set(k, x);
    }
    for (const x of list) {
      if (best.get(keyOf(x)) !== x) {
        /* Passed over, and still this key's: its counter is one the relay will not take again. */
        if (ownOf(ctx, x.r)) noteOwn(x.r);
        unpend(x.r.id); continue;
      }
      unpend(x.r.id);
      const landed = land(x.r, ownOf(ctx, x.r));
      if (landed.ok && !landed.stale) out.applied.push(x.r.path);
    }
  }

  /* A batch from the relay in its order: the lead's blobs opened first, the newest team file applied, then the lead's other
     root files, then the desks' files judged under the roster that team file gave. Counters are judged against the floors
     as they stood when the batch began, so the order of application cannot refuse a blob the order of upload would take;
     a path takes only its newest blob of the batch. */
  function applyBatch(items, ctx0, page) {
    const out = { applied: [], team: false };
    if (!pin) return out;
    /* A catch-up page: `whole` false where more of the list follows, true on the short page that ends the catch-up. */
    const look = page && typeof page.whole === "boolean" ? page : null;
    const held = trustFromMirror();
    /* A computer's own line is named by the team file it holds as the batch begins. */
    const ctx = ctx0 ? Object.assign({}, ctx0, { row: lineFinder(held, ctx0) }) : ctx0;
    const floors0 = Object.assign({}, st.counters);
    const lead = [], rest = [];
    for (const it of items || []) {
      if (!it || !table(it.meta)) continue;
      /* Listed again after being left out as newer: judged against the floor that stood then. One already taken keeps the present floor. */
      if (st.newer && it.meta.writer === pin.lead.keyId && it.seq >= st.newer.seq && !api.knows(it.meta.id)) it.floor = floorAt(st.newer.floors, it.meta.writer, it.meta.epoch);
      if (isLeadKey(it.meta.writer) && signedUpload(it)) st.leadEpoch = Math.max(st.leadEpoch, it.meta.epoch); /* plant:lead-epoch */
      (isLeadKey(it.meta.writer) ? lead : rest).push(it);
    }
    const isTeam = x => x.r.kind === "file" && x.r.path === TEAM_NAME;
    let topTeam = null;
    /* The team files of one look, landed in turn until one lands: by epoch, a genuine handover from the pin first within one,
       then by later(). One not tried stays pending. On a catch-up page that more of the list follows, a handover is held (holdAhead), not landed,
       and every look's steps are kept, so the fork rule reads the whole catch-up before the pin moves. */
    const landTop = list => {
      const teams = list.filter(isTeam);
      if (!teams.length) return;
      const docs = teams.map(x => { try { return JSON.parse(String(x.r.body).replace(/^\uFEFF/, "")); } catch { return null; } });
      let seen = [];
      seen = look ? aheadSaw(docs) : []; /* plant:ahead-steps */
      if ((teams.length > 1 || seen.length) && forkedLook(docs.concat(seen))) {
        for (const x of teams) unpend(x.r.id);
        st.ahead.held = [];
        return;
      }
      const pinLead = pin.lead;
      const handedOn = d => table(d) && table(d.lead) && (d.lead.keyId !== pinLead.keyId || d.lead.public !== pinLead.public) && B.handedTo(d, pinLead);
      /* The highest epoch first: a handover older than a file the pinned lead signed at a newer epoch is stale, whoever holds the
         old key. Within an epoch, handed on first. */
      let tier = () => 0;
      tier = c => c.x.r.epoch; /* plant:epoch-first */
      let rank = () => 0;
      rank = c => (c.on ? 1 : 0); /* plant:handed-wins */
      const order = teams.map((x, i) => ({ x, doc: docs[i], on: handedOn(docs[i]) }))
        .sort((a, b) => tier(b) - tier(a) || rank(b) - rank(a) || (later(b.x.r, a.x.r) ? 1 : later(a.x.r, b.x.r) ? -1 : 0));
      let held = [];
      held = look && !look.whole ? order.filter(c => c.on) : []; /* plant:ahead-defer */
      for (const c of held) { holdAhead(c, floors0); unpend(c.x.r.id); }
      let next = false;
      next = true; /* plant:team-next */
      let top = null, tried = false;
      for (const c of order) {
        if (held.indexOf(c) >= 0) continue;
        if (tried && !next) break;
        if (topTeam && !c.on && !later(c.x.r, topTeam.r)) continue;
        tried = true;
        const was = pinNow();
        const landed = landTeam(c.x.r, ctx); /* plant:team-first */
        unpend(c.x.r.id);
        if (landed.ok && c.x.r.copy === true) pend(c.x.it, floors0); /* plant:lead-line-waits */
        if (landed.ok) {
          if (!landed.same && !landed.stale && !out.team) { out.team = true; out.applied.push(TEAM_NAME); }
          top = topTeam = c.x;
          break;
        }
        pinBack(was);
        if (landed.reason === "newer-form") noteNewer(c.x.it, floors0);
        dropSaid(TEAM_NAME, landed);
      }
      /* A team file passed over for a newer one still used this key's counter. */
      for (const x of teams) if (x !== top && ownOf(ctx, x.r)) noteOwn(x.r);
    };
    /* An invitation's place, and a team file only this computer's own line opens, first: the team file either brings is landed, and its
       key heeded, before the lead's other blobs are opened, so those sealed under that key open in this pass rather than wait to be
       fetched again. */
    const placed = [], byLine = new Set(lead.filter(it => { const k = lineKey(it, ctx); return !!k && !sameKey(k, heldKey(it.meta, ctx)); }));
    let first = () => false;
    first = it => byLine.has(it) || (typeof it.meta.place === "string" && it.meta.place.startsWith("invite:")); /* plant:line-first */
    for (const it of lead) { if (first(it)) { const x = openOne(it, floors0, ctx); if (x) placed.push(x); } }
    landTop(placed);
    const opened = [];
    for (const it of lead) { if (!first(it)) { const x = openOne(it, floors0, ctx); if (x) opened.push(x); } }
    /* A team file handed on to a key not yet followed is judged before the rest is told apart, in one look with the lead's
       team files of the batch, so a lead key handed to two keys there is followed to neither. Once one lands, what its new
       lead wrote is the lead's. */
    const handed = [];
    for (const it of rest) { const x = handedOne(it, floors0, ctx); if (x) handed.push(x); } /* plant:handed-first */
    /* What a catch-up held for its last page follows no handover: a lead key moves only in the look of the pages that showed it. */
    if (page && page.later === true) handed.length = 0;
    landTop(opened.concat(handed));
    const after = [], others = [];
    for (const it of rest) {
      if (!isLeadKey(it.meta.writer)) { others.push(it); continue; }
      if (handed.some(x => x.it === it)) continue;
      if (signedUpload(it)) st.leadEpoch = Math.max(st.leadEpoch, it.meta.epoch);
      const x = openOne(it, floors0, ctx);
      if (x) after.push(x);
    }
    landTop(after);
    let again = [];
    again = itemAgain(floors0, ctx); /* plant:item-again */
    landNewest(opened.concat(after, again).filter(x => !isTeam(x)), out, ctx);
    const desks = [];
    /* What a held handover's new lead wrote waits for the pin to move, then comes back through retryPending. */
    const heldLeads = new Set(st.ahead.held.map(h => h.lead));
    for (const it of others) {
      if (st.ahead.held.some(h => h.id === it.meta.id)) continue;
      if (headAhead(it, ctx)) { holdItem(it, floors0); continue; } /* plant:item-held */
      if (look && !look.whole && heldLeads.has(it.meta.writer)) { pend(it, floors0); continue; } /* plant:ahead-park */
      /* Judged on the last page, under the newest team file the catch-up holds: a later page may name its writer, or drop it. A team
         file handed on is the look's above, never held. */
      if (look && !look.whole && !handed.some(x => x.it === it) && holdLater(it, floors0)) continue; /* plant:later-hold */
      const x = openOne(it, floors0, ctx);
      if (x) desks.push(x);
    }
    landNewest(desks, out, ctx);
    noteBehind(items, ctx);
    /* The short page ends the catch-up: what was held and not followed goes, with what its new lead wrote. */
    if (look && look.whole) {
      for (const h of st.ahead.held) if (!isLeadKey(h.lead)) st.pending = st.pending.filter(p => p.writer !== h.lead);
      st.ahead = { held: [], steps: [] };
    }
    persist();
    return out;
  }

  /* A root file from a key no roster names and that is not yet a lead, which opens under the team key as the head: the next
     lead's head, uploaded before the team file that hands over to it. Nothing about it is trusted until its writer leads. */
  function headAhead(it, ctx) {
    const m = it && it.meta;
    if (!pin || !table(m) || isLeadKey(m.writer) || m.del === true || typeof m.pub === "string") return false;
    if (!(m.place === undefined || m.place === null || m.place === "root")) return false;
    for (const e of Object.keys(st.trust)) {
      const row = st.trust[e];
      if ((row.desks || []).concat(row.prior || []).some(d => d.keyId === m.writer)) return false;
    }
    const key = ctx && typeof ctx.keyFor === "function" ? ctx.keyFor(m.epoch) : null;
    const blob = key ? envelopeOf(it) : null;
    const peek = blob ? peekBlob(blob, pin.rt, key) : null;
    return !!peek && peek.kind === "file" && peek.path === HEAD_NAME;
  }
  /* One such blob is kept, with the floor its counter is judged against: the first that reads back whole, replaced only by a later
     one of the same writer that does, so another unnamed key's blob neither takes the slot nor clears it. */
  function holdItem(it, floors0) {
    const m = it.meta, was = st.heldItem;
    if (was && Number.isSafeInteger(it.seq) && it.seq < was.seq) return;
    if (was && was.meta.writer !== m.writer) return; /* plant:item-keep */
    const ct = toBytes(it.ct);
    const next = heldItemOf({ seq: Number.isSafeInteger(it.seq) ? it.seq : 0,
      floor: it.floor !== undefined ? it.floor : floorAt(floors0, m.writer, m.epoch), meta: m, ct: ct ? ct.toString("base64") : "" });
    if (next) st.heldItem = next;
  }
  /* The kept blob, once its writer is a lead: opened and judged as any lead blob is, and let go whatever the answer. */
  function itemAgain(floors0, ctx) {
    const h = st.heldItem;
    if (!h || !isLeadKey(h.meta.writer)) return [];
    st.heldItem = null;
    const x = openOne({ seq: h.seq, floor: h.floor, meta: Object.assign({}, h.meta), ct: Buffer.from(h.ct, "base64") }, floors0, ctx);
    return x ? [x] : [];
  }

  /* The steps the team files of a catch-up have shown so far, with `docs` added, as one look for forkIn. */
  function aheadSaw(docs) {
    const a = st.ahead;
    for (const d of docs) {
      if (!table(d) || d.id !== pin.teamId || !Array.isArray(d.handover)) continue;
      for (const s of d.handover.slice(0, B.HANDOVER_STEPS)) {
        if (!aheadStep(s)) continue;
        const k = JSON.stringify(s);
        if (!a.steps.some(x => JSON.stringify(x) === k)) a.steps.push(s);
      }
    }
    a.steps = a.steps.slice(-AHEAD_STEPS_MAX);
    return a.steps.length ? [{ id: pin.teamId, handover: a.steps.slice() }] : [];
  }
  function holdAhead(c, floors0) {
    const it = c.x.it, m = it.meta;
    if (st.ahead.held.some(h => h.id === m.id)) return;
    st.ahead.held.push({ seq: it.seq, id: m.id, epoch: c.x.r.epoch, counter: c.x.r.counter, writer: m.writer, lead: c.doc.lead.keyId,
      floor: it.floor !== undefined ? it.floor : floorAt(floors0, m.writer, m.epoch) });
    st.ahead.held = st.ahead.held.slice(-AHEAD_MAX);
  }
  /* The pin as followHandover leaves it, put back where a team file that moved it is then refused. */
  function pinNow() {
    return { pin, saved: st.pin, was: st.was.slice(), chain: st.chain, stranded: st.stranded, behind: st.behind };
  }
  function pinBack(w) {
    if (pin === w.pin) return;
    pin = w.pin; st.pin = w.saved; st.was = w.was; st.chain = w.chain; st.stranded = w.stranded; st.behind = w.behind;
  }

  /* ---- out ---- */

  function considerOutgoing(rel, bytes) {
    const name = String(rel || "");
    if (TMP_RE.test(name)) return { send: false, reason: "tmp", said: B.REASONS.tmp }; /* plant:out-tmp */
    const key = pathKey(name);
    const a = has(st.applied, key) ? st.applied[key] : null;
    let echo = !!a && !a.del && clock() - a.at < ECHO_MS;
    if (echo && bytes != null) echo = sha256(toBytes(bytes)) === a.sha;
    /* Not an echo where this program has itself SENT another version of the path since that landing: the team then holds
       that other version, so bytes put back to the landed ones are a change it has not seen. The order is by this
       program's own clock at the two moments it witnessed, the landing and its own sending (sentOut). An own blob that
       was merely fetched here (sentFrom) carries no time, since when it arrived says nothing of when it was sent: a
       fresh install catching up may take another writer's later version first and its own older one after, and must not
       then send that writer's version back out under its own key. A record without a time answers as before; so does a
       record kept before 2026-11-16. */
    const s = has(st.sent, key) ? st.sent[key] : null;
    if (echo && s && !s.del && s.sha !== a.sha && s.at > a.at) echo = false; /* plant:sent-newer */
    /* Nor is one taken as it was sealed for a key the team has left: it goes once, sealed under the present one. */
    if (echo && s && s.owe === true && s.taken === true && s.epoch < teamEpoch()) echo = false; /* plant:author-behind-echo */
    if (echo) return { send: false, reason: "echo", said: B.REASONS.echo }; /* plant:out-echo */
    return { send: true };
  }

  /* What this program owes the relay from its own place: each whole file whose bytes differ from the last it sent, and a
     deletion for each it sent that is gone. Two paths that differ only in case are one file: the first listed is sent,
     and each other is said once as staying on this computer. On the lead's side, the team file once more under each live
     invitation's key. */
  function owed(me, ctx) {
    const ops = [];
    if (!pin || !me) return ops;
    const here = new Map();
    const listed = io.list();
    /* A directory the listing could not read whole (diskIO's `unread`; "" the mirror root, moved or refused) hides its files, so a sent
       path under it is unknown, never gone: no deletion is owed for it, and none at all where the root itself did not read. A
       deletion is a file the listing saw gone from a directory it read whole. A listing with no `unread` answers as before. */
    const unread = Array.isArray(listed.unread) ? listed.unread.map(u => pathKey(String(u))) : [];
    const unseen = rel => unread.some(u => u === "" || pathKey(rel).startsWith(u + "/"));
    for (const rel of listed) {
      if (TMP_RE.test(rel) || !inPlace(me.place, rel)) continue;
      const p = B.checkPath(rel);
      if (!p.ok) continue;
      const relKey = pathKey(p.path);
      /* Two names differing only in case are one file. The first listed is the one sent; each other is said once and stays. */
      if (here.has(relKey)) { if (!stayed.has(p.path)) { stayed.add(p.path); say(p.path + " stays on this computer"); } continue; } /* plant:case-one */
      here.set(relKey, p.path);
      const bytes = io.read(p.path);
      if (bytes == null) continue;
      const sha = sha256(bytes);
      const was = has(st.sent, relKey) ? st.sent[relKey] : null;
      if (was && !was.del && was.sha === sha && was.owe !== true) continue;
      const got = has(st.applied, relKey) ? st.applied[relKey] : null;
      if (got && got.copy === true && got.sha === sha) continue;
      const stopped = has(st.refused, relKey) ? st.refused[relKey] : null;
      if (stopped && stopped.sha === sha) continue; /* plant:refused-skip */
      if (!considerOutgoing(p.path, bytes).send) continue;
      let text;
      try { text = UTF8.decode(bytes); }
      catch { say(p.path + " is not text, so it stays on this computer"); st.refused[relKey] = { sha, why: "not-text" }; continue; }
      ops.push({ rel: p.path, kind: "file", body: text, sha });
    }
    /* A root the listing could not read, or one that is not the folder this program last saw (rootStands), is a root moved or made again:
       the files sent till then are marked (kept in the record across a restart) and owe no deletion, until a listing sees one of them
       or the relay puts a file back. A file sent after the mark is owed as any is. */
    if (unread.indexOf("") >= 0) markAfresh();
    else if (st.afresh !== null && st.afresh.some(k => here.has(k))) {
      st.afresh = null;
      persist();
    }
    const marked = new Set(st.afresh || []);
    /* A root that reads whole yet holds none of two or more sent files is read the same way: no deletion is owed, and the files return.
       Deleting every file in the mirror brings them back rather than losing them everywhere. */
    const sentHere = Object.keys(st.sent).filter(rel => !st.sent[rel].del && inPlace(me.place, rel));
    const wiped = sentHere.length >= 2 && sentHere.every(rel => !here.has(pathKey(rel)));
    for (const rel of Object.keys(st.sent)) {
      const was = st.sent[rel];
      if (was.del || here.has(pathKey(rel)) || !inPlace(me.place, rel)) continue;
      if (unseen(rel)) continue; /* plant:owed-unseen */
      if (wiped) continue; /* plant:owed-wiped */
      if (marked.has(rel)) continue;
      ops.push({ rel, kind: "delete", body: "", sha: null }); /* plant:out-delete */
    }
    if (me.place === "root" && ctx && Array.isArray(ctx.inviteKeys)) {
      const bytes = here.has(TEAM_NAME) ? io.read(TEAM_NAME) : null, sha = bytes ? sha256(bytes) : null;
      const live = new Set();
      for (const k of ctx.inviteKeys) {
        live.add(k.id);
        const was = has(st.sentInv, k.id) ? st.sentInv[k.id][TEAM_NAME] : null;
        if (bytes && (!was || was.del || was.sha !== sha || was.owe === true))
          ops.push({ rel: TEAM_NAME, kind: "file", body: bytes.toString("utf8"), sha, invite: k, place: "invite:" + k.id });
      }
      /* An invitation no longer live, its desk enrolled or the invitation dropped: its copy superseded by a deletion. */
      for (const id of Object.keys(st.sentInv)) {
        const was = st.sentInv[id][TEAM_NAME];
        if (!live.has(id) && was && !was.del)
          ops.push({ rel: TEAM_NAME, kind: "delete", body: "", sha: null, invite: { id, key: null }, place: "invite:" + id }); /* plant:invite-drop */
      }
    }
    return ops;
  }

  /* Marks the files sent so far, which a root made afresh no longer holds; true when the mark grew. */
  function markAfresh() {
    const have = new Set(st.afresh || []);
    const add = Object.keys(st.sent).filter(k => !st.sent[k].del && !have.has(k));
    if (!add.length) return false;
    st.afresh = (st.afresh || []).concat(add);
    persist();
    return true;
  }

  /* True where one sent file or more is on record and the listing holds none of them. */
  function holdsNoneSent() {
    const sent = Object.keys(st.sent).filter(k => !st.sent[k].del);
    if (!sent.length || typeof io.list !== "function") return false;
    const there = new Set(io.list().map(rel => pathKey(String(rel))));
    return sent.every(k => !there.has(k));
  }

  /* The mirror root as the channel found it, `missing` or by its identity `id`. A root missing, or not the one last seen, is marked afresh,
     so what it no longer holds is not read as deleted. */
  function rootStands(missing, id) {
    let dirty = false;
    if (missing) dirty = markAfresh();
    else if (typeof id === "string") {
      let moved = false;
      moved = st.rootId !== null && st.rootId !== id; /* plant:root-identity */
      /* An identity that changed marks the root only where the listing also holds none of the files sent: some volumes read an
         identity that drifts, and that alone must not hold a real deletion. */
      let empty = true;
      if (moved) empty = holdsNoneSent(); /* plant:identity-alone */
      if (moved && empty) dirty = markAfresh();
    }
    if (!missing && typeof id === "string" && st.rootId !== id) { st.rootId = id; dirty = true; }
    if (dirty) persist();
  }

  function nextCounter() {
    st.own = Math.max(st.own + 1, Math.floor(clock()));
    persist();
    return st.own;
  }

  function lastSent(op) {
    const k = pathKey(op.rel);
    if (op.invite) { const h = op.invite.id; return has(st.sentInv, h) && has(st.sentInv[h], k) ? st.sentInv[h][k] : null; }
    return has(st.sent, k) ? st.sent[k] : null;
  }

  function lostBlob(id) {
    const key = String(id || "");
    const blob = st.lostBlobs[key];
    if (HEX32.test(key) && st.replyLostIds[key] === true && HEX32.test(String(blob || ""))) return String(blob);
    return null;
  }

  /* A file owed, sealed and signed: the next counter, the blob it replaces named so the relay keeps one per chain.
     An invitation upload retried after a lost reply is sealed under that upload's id. The lead's team file carries its computers'
     lines, made from `ctx0`'s agreement; null where they cannot be made now, and it must not go without them. */
  function sealOut(op, me, sealing, ctx0) {
    const lines = keyLines(op, me, sealing, ctx0);
    if (lines === false) return null;
    const was = lastSent(op);
    let held = null;
    held = op.byInvite ? lostBlob(op.inviteId) : null; /* plant:lost-id */
    const blob = B.seal({ relayTeamId: pin.rt, epoch: sealing.epoch, teamKey: sealing.key, writer: { keyId: me.keyId, privateKey: me.privateKey },
      path: op.rel, body: op.body, counter: nextCounter(), place: op.place ? null : me.place, kind: op.kind,
      supersedes: op.supersedes !== undefined ? op.supersedes : (was ? was.id : null),
      id: op.id || held || null, lines });
    if (op.place) blob.place = op.place;
    if (op.rel === TEAM_NAME && typeof op.body === "string") {
      try {
        const td = JSON.parse(op.body);
        if (td && td.channel && typeof td.channel === "object" && typeof td.channel.kind === "string") {
          blob.channel = { kind: td.channel.kind };
        }
      } catch {}
    }
    return blob;
  }

  function sentOut(op, blob) {
    const rec = { id: blob.id, epoch: blob.epoch, counter: blob.counter, sha: op.sha, size: blob.ciphertext.length, del: op.kind === "delete", at: clock() };
    if (!op.invite && pathKey(op.rel) === pathKey(TEAM_NAME) && op.kind === "file") { rec.ids = rosterIdsOf(op.body); noteAuthors(op.body); }
    const was = lastSent(op);
    const k = pathKey(op.rel);
    if (op.invite) {
      const h = op.invite.id;
      st.sentInv[h] = Object.assign({}, st.sentInv[h] || {}, { [k]: rec });
    } else {
      st.sent[k] = rec;
      st.bytes = Math.max(0, st.bytes - (was ? was.size : 0)) + rec.size;
      delete st.refused[k];
    }
    waiting.delete(op.invite ? "invite:" + op.invite.id : k);
    if (op.byInvite) {
      st.invited = true;
      if (HEX32.test(String(op.inviteId || ""))) st.invitedIds[String(op.inviteId)] = true; /* plant:invite-id-sent */
      if (HEX32.test(String(op.inviteId || ""))) delete st.replyLostIds[String(op.inviteId)];
      if (HEX32.test(String(op.inviteId || ""))) delete st.lostBlobs[String(op.inviteId)];
      if (HEX32.test(String(op.inviteId || ""))) delete st.withdrawLostIds[String(op.inviteId)];
    }
    persist();
  }

  /* A chain the relay let go (the header's OUT): the id of the deletion this program last sent for that path or copy, where
     the file owed there now is one written again after it; else null. */
  function sentDeletion(op) {
    const was = lastSent(op);
    return op.kind === "file" && was && was.del ? was.id : null;
  }
  /* That deletion forgotten, the relay having said it lapsed: the file goes as the first of a chain of its own. True where
     it was still the last this program sent there. */
  function unchain(op, id) {
    const was = lastSent(op);
    if (op.kind !== "file" || !was || !was.del || was.id !== id) return false;
    const k = pathKey(op.rel);
    if (op.invite) {
      delete st.sentInv[op.invite.id][k];
      if (!Object.keys(st.sentInv[op.invite.id]).length) delete st.sentInv[op.invite.id];
    } else {
      delete st.sent[k];
      st.bytes = Math.max(0, st.bytes - was.size);
    }
    persist();
    return true;
  }

  /* An upload refused. A refusal the relay answers (relayAnswer) always waits: those bytes stay owed and go again at
     the next cycle, and at a new session or a start, because that refusal is not kept by content hash (C2). A copy of
     the team file always waits, so its refusal never stops the lead's own team file of the same bytes. A judgement this
     program makes before the upload, a limit allowUpload holds among them, stops the file until its bytes change when
     the reason is one no later send of those bytes can lift. Each is said, a wait once while it lasts. True where it waits. */
  function refusedOut(op, r, relayAnswer) {
    const key = op.invite ? "invite:" + op.invite.id : pathKey(op.rel);
    let waits = !!op.invite;
    if (relayAnswer) waits = true; /* plant:relay-waits */
    if (STOPS.indexOf(r.reason) < 0) waits = true; /* plant:refused-waits */
    if (waits) {
      if (waiting.get(key) !== r.reason) {
        waiting.set(key, r.reason);
        say((op.invite ? "a copy of " + op.rel + " for one invitation" : op.rel) + " waits, and goes once this lifts: " + saidOf(r.reason, r.said));
      }
      return true;
    }
    waiting.delete(key);
    if (op.sha) st.refused[pathKey(op.rel)] = { sha: op.sha, why: r.reason };
    persist();
    say(op.rel + " was not sent: " + saidOf(r.reason, r.said));
    return false;
  }

  /* The contract's limits before an upload: the blob's size, the team's space as this program counts it, the rate. */
  function allowUpload(blob, deviceId, keep) {
    const ct = blob && toBytes(blob.ciphertext);
    const size = ct ? ct.length : 0;
    const big = B.checkBlobSize(size);
    if (!big.ok) return big; /* plant:out-size */
    const team = B.checkTeamSize(st.bytes, size, teamMax);
    if (!team.ok) return team; /* plant:out-team */
    const id = String(deviceId || "device");
    const rate = B.checkRate(rates.get(id), clock());
    if (!rate.ok) return rate; /* plant:out-rate */
    rates.set(id, rate.stamps);
    if (keep === true) st.bytes = team.used;
    return { ok: true };
  }

  /* The head last refused for its key or its time, judged again: landed where it now holds, let go where it is refused for
     anything else or a later head has landed since. Said once, when it was first refused. */
  function headAgain() {
    const h = st.heldHead;
    if (!h || !pin) return;
    const j = headJudged(h.body, true);
    if (!j.ok && j.again) return;
    st.heldHead = null;
    if (j.ok) land(h);
    else persist();
  }

  /* The head in this mirror, read again and verified. A missing or bad file shows nothing, and nothing is blocked. */
  function headNews(now) {
    const none = { shown: false, blocked: false, time: null, epoch: null, rev: null, ageMs: null, edition: null, published: null, editions: null };
    if (!pin) return none;
    headAgain(); /* plant:head-again-clock */
    const raw = io.read(HEAD_NAME);
    if (raw == null) return none;
    let text;
    try { text = UTF8.decode(toBytes(raw)); } catch { return none; }
    const h = headJudged(text, false);
    if (!h.ok) return none;
    const at = Number.isFinite(now) ? now : clock();
    return { shown: true, blocked: false, time: h.t, epoch: h.epoch, rev: h.rev, ageMs: at - h.t,
      edition: h.edition, published: h.published, editions: h.editions };
  }

  /* The head shown by its signed time, never as a block: only one the pinned lead signed for this relay. */
  function showFreshness(input) {
    const i = input || {};
    const none = { shown: false, blocked: false, time: null, epoch: null, rev: null, ageMs: null };
    const head = i.head;
    if (!pin || !table(head) || !table(head.sig)) return none;
    let lead = chainLeads().find(l => l.keyId === head.keyId);
    lead = pin.lead.keyId === head.keyId ? pin.lead : null; /* plant:fresh-pin-only */
    if (!lead || head.relay !== pin.rt) return none;
    let bytes;
    try { bytes = signedBytes(head); } catch { return none; }
    if (!B.verifySigned(lead.public, HEAD_PREFIX, bytes, head.sig.value) || !Number.isFinite(head.time)) return none;
    const now = Number.isFinite(i.now) ? i.now : clock();
    return { shown: true, blocked: false, time: head.time, epoch: head.epoch, rev: head.rev, ageMs: now - head.time };
  }

  /* On the relay the ring is the signed team file's own, or none; a ring file beside it is never read (E4). */
  function readRing(input) {
    const i = input || {};
    const doc = i.teamDoc;
    const isRelay = table(doc) && table(doc.channel) && doc.channel.kind === "relay";
    if (table(doc)) {
      const t = teamJudged(doc);
      if (t.ok && table(doc.ring)) return { source: "team", ring: doc.ring };
    }
    if (isRelay) return { source: "none", ring: null };
    return { source: i.looseRing ? "loose" : "none", ring: i.looseRing || null };
  }

  function readMirror(rel) {
    const b = io.read(rel);
    return b == null ? null : toBytes(b).toString("utf8");
  }

  const api = {
    setPin, pinned: () => pin, leads: () => chainLeads(), loadTeamFile, loadTeamFiles, holdTeam, acceptBlob, applyBatch, considerOutgoing, owed, markAfresh, rootStands, sealOut, sentOut, refusedOut,
    sentDeletion, unchain, wroteIds, allowUpload, showFreshness, headNews, readRing, readMirror, nextCounter, teamEpoch, teamInStep, teamBehind, resendEpoch,
    state: () => st,
    /* The latest fork this desk has seen, {kind, from, to} by key ids, or null. */
    fork: () => (st.fork ? { kind: st.fork.kind, from: st.fork.from, to: st.fork.to.slice() } : null),
    judgeBehind, behindOpens,
    /* Left behind (judgeBehind): the epoch it holds, the one it cannot open, and whether the agent dismissed the notice. */
    stranded: () => (st.stranded ? { epoch: st.stranded.epoch, above: st.stranded.above, seen: st.stranded.seen } : null),
    strandedSeen() { if (st.stranded && !st.stranded.seen) { st.stranded.seen = true; persist(); } },
    /* A file of this run left out as newer than this program (noteNewer), and whether its notice was dismissed. */
    newer: () => (newer ? { seen: newer.seen } : null),
    newerSeen() { if (newer) newer.seen = true; },
    /* A whole list read with nothing left out as newer and no reread owed: the note has done its work. */
    newerSettled() { if (!st.newer || newer || Number.isSafeInteger(st.relistFrom)) return; st.newer = null; persist(); },
    keptApart,
    /* The root files both computers of this key changed: which stood ("here" or "team"), both orders, and when; until seen. */
    rootClash: () => Object.keys(st.clash).map(k => Object.assign({ path: k }, st.clash[k])),
    rootClashSeen(rel) { if (has(st.clash, rel)) { delete st.clash[rel]; persist(); } },
    setSeq(n) {
      if (!Number.isSafeInteger(n) || n <= st.seq) return;
      st.seq = n;
      if (Number.isSafeInteger(st.relistTo) && n >= st.relistTo) delete st.relistTo;
      persist();
    },
    /* A relist owed (RELIST) begins: the place in the list goes back to the first stranger's, and up to where it stood a blob this
       program knows is not fetched again. Called by the catch-up alone, so a cycle in flight never moves the place on past it. */
    relist() {
      if (!Number.isSafeInteger(st.relistFrom)) return;
      if (leadFirst()) return; /* plant:relist-lead-first */
      for (const e of Object.keys(st.unread)) if (st.unread[e].due) st.unread[e] = { to: Math.max(st.seq, st.unread[e].from) };
      if (st.relistFrom - 1 < st.seq) { st.relistTo = Math.max(st.seq, Number.isSafeInteger(st.relistTo) ? st.relistTo : 0); st.seq = st.relistFrom - 1; } /* plant:relist-rewind */
      delete st.relistFrom;
      persist();
    },
    /* Before it is let in a desk may be listed a part of the team's files, and its place moves past the rest: so once let in it reads the list
       from the start again, however it came to wait. */
    waitsIn() { if (st.waited !== true) { st.waited = true; persist(); } },
    letIn() { if (st.waited === true) { delete st.waited; st.relistFrom = 1; persist(); } },
    relisted(seq, id) { return Number.isSafeInteger(st.relistTo) && seq <= st.relistTo && api.knows(id); },
    markTokenUsed(id) {
      st.tokenUsed = true;
      if (HEX32.test(String(id || ""))) st.tokenUsedIds[String(id)] = true;
      persist();
    },
    tokenSpent(id) { return HEX32.test(String(id || "")) && st.tokenUsedIds[String(id)] === true; },
    inviteSent(id) { return HEX32.test(String(id || "")) && st.invitedIds[String(id)] === true; },
    /* The invitation's one upload went out and no reply came back. A later token-spent on that same upload counts as sent.
       The blob id kept is the first lost reply's, the one the relay holds. */
    markReplyLost(id, blobId) {
      if (HEX32.test(String(id || ""))) {
        const key = String(id);
        st.replyLostIds[key] = true;
        if (!HEX32.test(String(st.lostBlobs[key] || "")) && HEX32.test(String(blobId || ""))) st.lostBlobs[key] = String(blobId);
      }
      persist();
    },
    replyLost(id) { return HEX32.test(String(id || "")) && st.replyLostIds[String(id)] === true; },
    /* The invitation's withdrawal went out and no reply came back: the relay may hold it already. */
    markWithdrawLost(id) {
      if (HEX32.test(String(id || ""))) st.withdrawLostIds[String(id)] = true;
      persist();
    },
    withdrawLost(id) { return HEX32.test(String(id || "")) && st.withdrawLostIds[String(id)] === true; },
    /* The request withdrawn at the relay: the invitation counts as not asked again, so a request written anew goes as the first. */
    unmarkInvited(id) {
      if (HEX32.test(String(id || ""))) { delete st.invitedIds[String(id)]; delete st.withdrawLostIds[String(id)]; }
      st.invited = false;
      persist();
    },
    /* The relay refused this invitation's withdrawal for good. The deletion is no longer owed, and a later cycle does not ask again. */
    forgetSent(rel) {
      const k = pathKey(rel);
      const was = has(st.sent, k) ? st.sent[k] : null;
      if (!was) return;
      st.bytes = Math.max(0, st.bytes - (was.size || 0));
      delete st.sent[k];
      delete st.refused[k];
      waiting.delete(k);
      persist();
    },
    markUnkept(id) {
      if (HEX32.test(String(id || ""))) st.unkeptIds[String(id)] = true;
      persist();
    },
    unkept(id) { return HEX32.test(String(id || "")) && st.unkeptIds[String(id)] === true; },
    heldTeam,
    /* The lapse last told, and the relay's clock less this computer's at the last hello. */
    lapse: () => (st.lapse ? Object.assign({}, st.lapse) : null),
    skew: () => st.skew,
    tellLapse(l) {
      const k = lapseKept(l);
      if (!k || JSON.stringify(k) === JSON.stringify(st.lapse)) return;
      st.lapse = k;
      persist();
    },
    /* Kept on disk only once it moves by more than a minute, so a session's few milliseconds write nothing. */
    setSkew(n) {
      if (!Number.isSafeInteger(n)) return;
      const far = Math.abs(n - st.skew) > 60 * 1000;
      st.skew = n;
      if (far) persist();
    },
    pending: () => st.pending.slice(),
    /* The handovers a catch-up holds until its last page. */
    ahead: () => st.ahead.held.map(h => Object.assign({}, h)),
    /* A listed blob held for the last page unfetched: a file whose writer a roster held here names, so it is no team file handed on
       and no next lead's head (handedOne, headAhead), judged against the floor that stands now. */
    holdListed(seq, m) {
      if (!table(m) || !pin || isLeadKey(m.writer) || typeof m.pub === "string" || (m.place !== undefined && m.place !== null)) return false;
      const named = Object.keys(st.trust).some(e => (st.trust[e].desks || []).concat(st.trust[e].prior || []).some(d => d.keyId === m.writer));
      return named && holdLater({ seq, meta: m }, st.counters);
    },
    later: () => st.later.map(h => Object.assign({}, h)),
    unhold(ids) { const out = new Set(ids); st.later = st.later.filter(h => !out.has(h.id)); persist(); },
    unpend(id) { unpend(id); persist(); },
    /* The relay's copy of the team made again under the same id, after a sweep: its sequence starts over and it holds none of
       this program's uploads. The place in the sequence goes back to the start, and every file this program last sent is owed
       again with the bytes it sent kept, so a newer blob of the same key the catch-up finds is taken as newer and never as an
       edit waiting here; one the relay still lists, or a newer one taken, is owed no more. The mirror, the floors and the
       trust are kept; the lapse is told again by the next session. */
    forgetRelay() {
      st.seq = 0; /* plant:remade-seq */
      st.unread = {};
      const owedAgain = m => { for (const k of Object.keys(m)) if (!m[k].del) m[k] = Object.assign({}, m[k], { owe: true }); }; /* plant:remade-owe */
      owedAgain(st.sent);
      for (const h of Object.keys(st.sentInv)) owedAgain(st.sentInv[h]);
      st.pending = [];
      st.lapse = null;
      persist();
    },
    /* A blob of this program's own record the relay lists: it holds that upload, so the file is not owed again. */
    stillHeld(id) {
      const clear = m => { for (const k of Object.keys(m)) if (m[k].id === id && m[k].owe === true) { m[k] = Object.assign({}, m[k]); delete m[k].owe; return true; } return false; };
      let hit = clear(st.sent);
      for (const h of Object.keys(st.sentInv)) hit = clear(st.sentInv[h]) || hit;
      if (hit) persist();
    },
    /* Whether this program has met the blob `id`: applied it, taken it, or sent it. */
    knows(id) {
      if (has(st.taken, id) || wroteIds().has(id)) return true;
      return Object.keys(st.applied).some(k => st.applied[k].id === id);
    },
    /* What a session tells of the copy: its stamp `made`, and `passed`, whether the lapse last told says the team was swept or its
       sweep day has gone by. A stamp other than the one kept is a copy made anew: the program starts over at once. A stamp kept
       for the first time by a program that has been here before, or no stamp where the lapse says swept, is a question for the
       relay's list (copyIsNew). Each is kept on disk before the session's lapse is told, so it outlives a quit. */
    copyMade(made, passed) {
      const m = typeof made === "string" && MADE_RE.test(made) ? made : null;
      let changed = false;
      changed = !!m && !!st.made && m !== st.made; /* plant:remade-made */
      if (changed) { api.forgetRelay(); st.made = m; persist(); return; }
      const been = st.seq > 0 || Object.keys(st.sent).length > 0;
      if (m && !st.made) { st.made = m; if (been) st.suspect = true; persist(); return; }
      if (!m && passed) { st.suspect = true; persist(); }
    },
    suspect: () => st.suspect === true,
    settled() { if (st.suspect) { st.suspect = false; persist(); } },
    raiseOwn(counter) {
      if (Number.isSafeInteger(counter)) {
        st.own = Math.max(st.own, counter);
        persist();
      }
    },
    /* Whether a catch-up starting at `now`, the relay's clock, is past the deletion keep: this program has been here, and
       its last judged catch-up or relist began longer ago than LISTED_KEEP_MS. A record from before the stamp is not. */
    listedBefore(now) {
      let behind = false;
      behind = st.seq > 0 && Number.isSafeInteger(st.listed) && now - st.listed > LISTED_KEEP_MS; /* plant:listed-behind */
      return behind;
    },
    /* Whether a relist past the keep may be asked at `now`: not already asked within a day. */
    relistDue(now) {
      let due = true;
      due = !Number.isSafeInteger(st.listedAsked) || now < st.listedAsked || now - st.listedAsked >= RELIST_RETRY_MS; /* plant:relist-day */
      return due;
    },
    /* A catch-up that began at `t` reached the top, or a relist judged. Kept on disk only once it moves by more than an hour, as the skew is. */
    noteListed(t) {
      if (!Number.isSafeInteger(t)) return;
      const far = !Number.isSafeInteger(st.listed) || t - st.listed > ECHO_MS || st.listedAsked !== null;
      st.listed = Math.max(t, Number.isSafeInteger(st.listed) ? st.listed : t);
      st.listedAsked = null;
      if (far) persist();
    },
    /* An unjudged relist asked at `t`: the keep stamp stays where it was so it asks again after a day. */
    noteListedAsked(t) {
      if (!Number.isSafeInteger(t)) return;
      st.listedAsked = t;
      persist();
    },
    /* The relay's whole list, `items`, after a catch-up past the deletion keep: a file this program took or sent whose blob the
       list no longer names is dropped from the mirror, as a deletion would have dropped it. The team file stays, and so does
       a file of this program's own place whose bytes are an edit not yet sent. A sent record dropped with its file is owed no
       more, so no deletion goes back. The paths dropped. */
    reconcile(items) {
      /* A list that stops below this program's place in the sequence is not the whole, and removes nothing. */
      const top = (Array.isArray(items) ? items : []).reduce((n, e) => (table(e) && Number.isSafeInteger(e.seq) && e.seq > n ? e.seq : n), 0);
      if (top < st.seq) return []; /* plant:reconcile-top */
      const listed = new Set();
      for (const e of Array.isArray(items) ? items : []) if (table(e) && table(e.meta) && HEX32.test(String(e.meta.id))) listed.add(e.meta.id);
      const here = new Map();
      for (const rel of io.list()) here.set(pathKey(rel), rel);
      const dropped = [];
      for (const key of new Set(Object.keys(st.applied).concat(Object.keys(st.sent)))) {
        let kept = false;
        kept = key === pathKey(TEAM_NAME); /* plant:reconcile-team */
        if (kept) continue;
        const a = has(st.applied, key) ? st.applied[key] : null, s = has(st.sent, key) ? st.sent[key] : null;
        if (a && !a.del && has(st.gone, a.writer)) continue; /* plant:reconcile-removed */
        const live = [a, s].filter(r => r && !r.del);
        if (!live.length || (s && s.owe === true) || live.some(r => listed.has(r.id))) continue;
        const rel = here.get(key) || null;
        let bytes = null;
        try { bytes = rel ? lookAt(rel) : null; } catch (e) { if (e && e.held) continue; throw e; } /* plant:reconcile-held */
        let edited = false;
        edited = bytes != null && !live.some(r => r.sha === sha256(bytes)); /* plant:reconcile-edit */
        if (edited) continue;
        try { if (rel) io.remove(rel); } catch (e) { say(rel + " could not be removed from the mirror - " + (e && e.message)); continue; }
        if (a) st.applied[key] = Object.assign({}, a, { del: true, sha: null, at: clock() });
        if (s) {
          st.bytes = Math.max(0, st.bytes - (s.size || 0));
          delete st.sent[key]; /* plant:reconcile-sent */
          delete st.refused[key];
        }
        dropped.push(rel || key);
      }
      if (dropped.length) persist();
      Object.defineProperty(dropped, "judged", { value: true });
      return dropped;
    },
  };
  return api;
}

/* ---- the channel: the relay and the mirror's watch ------------------------------------------------------------- */

/* `o`: rt, url (https, ending /relay/v1), mirror, stateFile; me() as {keyId, public, privateKey, place, box}, box a desk's
   X25519 public key as 64 hex; pin() as {teamId, rt, lead}; keyFor(epoch) a team key or null; sealEpoch() the epoch to seal
   under; invite() on a desk joining at the door as {door, box, inv}, box the lead's box as 64 hex; inviteKeys() on the lead's side, the live
   invitations as {id, key}; agree(box) the 32-byte X25519 agreement of this program's own box with another's, given as 64
   hex, or null: the lead's with a desk's, a desk's with the lead's, for a desk's own line in the team file and for the
   lead's answer; agreement(), where given, that same function for one whole upload or batch, or null while the box is out of reach; sealEdition(text) a catalog's text as the mirror keeps the team's editions, or null while it cannot; reads() on a desk, true while it holds the team's key and its request still waits; onAnswer(answer) on a desk, "joined" or "refused", once the lead's answer opens; request(method,
   url, headers, body) answering {status, header(name), bytes} and throwing where the relay does not answer; connect(url,
   headers, {message, close}) a socket or null; write(abs, text) the shell's atomic write; say(line); onTeam() after a team
   file lands; onRemoved() once, when the relay refuses this desk as removed and the shell is listening, after which
   the channel stops asking; seat() this desk's seat certificate or null, seatRenew() a promise that renews it (a hello waits for it
   seatRenewMs, a positive whole number of milliseconds, thirty seconds where absent, then goes on with the certificate in hand),
   and onSeat(state), "refused" or "open", as the relay refuses or takes it (seatHello); room(reason) after each upload, "" where it
   was taken and the refusal's reason where it was not; clock. Throws, `held` set, while another program holds stateFile: no channel is
   made then, and the caller asks again. */
function createChannel(opts) {
  const o = opts || {};
  const mirror = path.resolve(o.mirror);
  const clock = typeof o.clock === "function" ? o.clock : Date.now;
  const say = typeof o.say === "function" ? o.say : () => {};
  const room = typeof o.room === "function" ? r => { try { o.room(r); } catch { /* the caller's own fault */ } } : () => {}; /* plant:room-wrapped */
  const io = o.io || diskIO(mirror, o.write);
  const stateFile = o.stateFile;
  const saveState = s => {
    const text = JSON.stringify(s);
    if (typeof o.write === "function") o.write(stateFile, text); else writeWhole(stateFile, text);
  };
  const prog = createProgram({ io, clock, say, onFork: () => { if (typeof o.onFork === "function") o.onFork(); }, onNewer: () => { if (typeof o.onNewer === "function") o.onNewer(); }, load: () => readState(stateFile), save: stateFile ? saveState : null, pin: o.pin && o.pin(), relist: o.relist === true, keyFor: e => ctx().keyFor(e), sealEpoch: () => (typeof o.sealEpoch === "function" ? o.sealEpoch() : null) });
  const base = String(o.url || "").replace(/\/+$/, "") + "/t/" + o.rt + "/";
  const pollMs = Number.isFinite(o.pollMs) ? o.pollMs : POLL_MS;
  const seatRenewMs = Number.isSafeInteger(o.seatRenewMs) && o.seatRenewMs > 0 ? o.seatRenewMs : SEAT_RENEW_MS;
  let session = null, sock = null, running = false, busy = null, again = false, backoff = RETRY_MIN_MS, answerHeld = null, answerDue = null;
  /* A socket whose connector says when it opens (`opens`): live once open; down after two closes in a row before opening, or a
     whole poll unopened, until one opens; while down it is tried with each poll's ask, not on a loop of its own, timed by
     this computer's clock, not `clock`. Studio's own watch says "not live" on the same two failures. */
  let sockLive = false, sockDown = false, sockWaitFrom = 0, sockStale = false, sockTold = false, sockFails = 0;
  let removedTold = false;
  /* What the relay last answered this desk's seat: "refused", "open", or "" before any answer. */
  let seatState = "";
  /* The certificate this desk held when a hello or a knock last read it (seatNow), or null; a session keeps the one it was opened with (seatMoved). */
  let helloSeat = null;
  /* The certificate the relay last refused at the door (doorSession), until a knock is taken. */
  let doorRefused = null;
  /* The one it last refused as issued before this desk was taken off: the next, renewed since, knocks. */
  let doorOld = null;
  /* A person's press (press(), the shell's signinPressNow): owed until a cycle takes it, and that cycle's (pressNow). */
  let pressed = false, pressNow = false;
  let watchers = [], settle = null, retryTimer = null, counterTimer = null, pollTimer = null, pingTimer = null, watchMode = "";
  let counterOwed = false;
  /* A floor is taken only if it leaves room: at most 100 years of ms past this program's clock. */
  const COUNTER_AHEAD_MAX_MS = 100 * 365.25 * 24 * 60 * 60 * 1000;
  let floorlessFile = null, floorlessTries = 0;

  function takeFloor(floor) {
    if (floor === undefined) return false;
    let past = false;
    past = !Number.isSafeInteger(floor) || floor < 1 || floor > clock() + COUNTER_AHEAD_MAX_MS; /* plant:floor-bound */
    if (past) {
      sayOnce("the server named a counter floor beyond what this desk accepts, so it was not taken");
      return false;
    }
    prog.raiseOwn(floor); /* plant:take-floor */
    return true;
  }
  const said = new Set();
  const sayOnce = line => { if (!said.has(line)) { said.add(line); say(line); } };

  function ctx() {
    const inv = typeof o.invite === "function" ? o.invite() : null;
    const who = typeof o.agree === "function" ? me() : null;
    let one;
    return {
      /* Asked for once a context, so all it is used for stands or falls together. */
      agree: typeof o.agreement === "function" ? peer => { if (one === undefined) one = o.agreement() || null; return one ? one(peer) : null; } /* plant:agree-once */
        : typeof o.agree === "function" ? peer => o.agree(peer) : null,
      self: who && typeof who.place === "string" ? { place: who.place, box: typeof who.box === "string" ? who.box : "" } : null,
      mine: mineId(),
      sealEdition: typeof o.sealEdition === "function" ? text => o.sealEdition(text) : null,
      keyFor: e => (typeof o.keyFor === "function" ? o.keyFor(e) : null),
      inviteSeal: inv && inv.door !== undefined ? doorSealOf(inv) : null,
      door: !!(inv && inv.door !== undefined),
      inviteId: inv && HEX32.test(String(inv.inv)) ? inv.inv : null,
      inviteBox: inv && HEX64.test(String(inv.box)) ? inv.box : null,
      inviteKeys: typeof o.inviteKeys === "function" ? (o.inviteKeys() || [])
        .filter(k => table(k) && HEX32.test(String(k.id)) && toBytes(k.key) && toBytes(k.key).length === 32)
        .map(k => ({ id: k.id, key: toBytes(k.key) })) : null,
      onTeam: () => { if (typeof o.onTeam === "function") o.onTeam(); },
      onAddressed: m => { if (typeof o.onAddressed === "function") o.onAddressed(m); },
    };
  }
  const me = () => (typeof o.me === "function" ? o.me() : null);
  /* THE STANDING DOOR, on a desk (relay/core.cjs byDoor): invite() names it as {door: the seat certificate, box: the lead's box,
     inv: the request's id once the relay has named it}, from what the desk trusts and never from the relay. The request is sealed
     to the lead's box (doorSealKey); the rest is an invitation's request: its one upload, the lead's answer, its withdrawal. */
  function doorSealOf(inv) {
    const who = me(), p = typeof o.pin === "function" ? o.pin() : null;
    if (!who || !HEX64.test(String(who.box)) || !HEX64.test(String(inv.box)) || !p || !table(p.lead) || typeof o.agree !== "function") return null;
    let dh = null;
    try { dh = o.agree(inv.box); } catch { dh = null; }
    return doorSealKey(dh, { rt: o.rt, leadKeyId: p.lead.keyId, leadBox: inv.box, deskKeyId: who.keyId, deskBox: who.box });
  }
  /* The relay named this key's door request: spent at once, and the shell keeps its id, where the lead's answer is written. */
  function doorKept(id) {
    prog.markTokenUsed(id);
    if (typeof o.onDoor === "function") o.onDoor(String(id));
  }
  /* The key id of this program's own signing key, or null: a blob it names as writer is this key's. */
  function mineId() {
    const w = me();
    return w && typeof w.keyId === "string" && w.keyId ? w.keyId : null;
  }

  function refusalOf(r) {
    const j = r && r.json;
    const reason = j && typeof j.error === "string" && has(B.REASONS, j.error) ? j.error : null;
    if (!reason) return { ok: false, reason: "status-" + (r ? r.status : 0), said: "The server answered " + (r ? r.status : 0) + ".", served: false };
    const out = R(reason);
    if (j && j.floor !== undefined) out.floor = j.floor;
    return out;
  }

  /* THE LAPSE, kept with the program's record so a restart still knows it, and handed on through onLapse(view) whenever
     the view changes. */
  let viewSaid = null;
  const relayNow = () => clock() + prog.skew();
  function lapseView() {
    const l = prog.lapse(), step = lapseStep(l, relayNow());
    return step ? { step, until: l.until, readOnly: l.readOnly, swept: l.swept } : null;
  }
  function noteStep() {
    const v = lapseView(), text = JSON.stringify(v);
    if (text === viewSaid) return;
    viewSaid = text;
    if (typeof o.onLapse === "function") o.onLapse(v);
  }
  function told(l) {
    prog.tellLapse(l);
    noteStep();
  }
  /* Every session starts here, a refused one included, so the relay's time is read even once the team has stopped. A hello refused
     not-enrolled is the relay knowing no team at all, before any key is asked (relay/core.cjs challenge). */
  let helloNoTeam = false;
  async function hello() {
    const ch = await call("POST", "hello", { json: {} });
    helloNoTeam = ch.status !== 200 && refusalOf(ch).reason === "not-enrolled";
    if (ch.status === 200 && ch.json && Number.isSafeInteger(ch.json.until)) prog.setSkew(ch.json.until - RELAY_CHALLENGE_MS - clock()); /* plant:lapse-clock */
    return ch;
  }
  /* The relay refuses a session, since or a blob as team-lapsed once the team stops: lapsed to its sweep and gone after,
     with the dates last told. Once swept, at the first call past that day, it knows no team and says not-enrolled. */
  function refusedLapse(why) {
    const last = prog.lapse();
    const past = !!last && last.swept !== null && relayNow() >= last.swept;
    let stopped = false;
    stopped = why.reason === "team-lapsed"; /* plant:lapse-refused */
    if (stopped) told(Object.assign({ until: null, readOnly: null, swept: null }, last, { state: past ? "gone" : "lapsed" }));
    else if (why.reason === "not-enrolled" && past) told(Object.assign({}, last, { state: "gone" })); /* plant:lapse-swept */
    else if (why.reason === "not-enrolled" && helloNoTeam && !!last && last.state !== "unknown") told(Object.assign({}, last, { state: "ended" })); /* plant:lapse-ended */
    else if (why.reason === "not-enrolled" && (!last || last.state === "unknown")) told({ state: "unknown", until: null, readOnly: null, swept: null }); /* plant:lapse-unknown */
  }
  /* A session opened for a team the relay last said was swept, or whose sweep day has passed by the relay's clock, may meet
     a copy the relay made anew. That is only a question: the cycle asks the relay before anything is fetched (copyIsNew). */
  function sessionOpened(json) {
    const l = prog.lapse();
    const passed = !!l && (l.state === "gone" || (l.swept !== null && relayNow() >= l.swept)); /* plant:remade-seen */
    prog.copyMade(json && json.made, passed);
  }
  /* The relay's own evidence: its list from the start names no blob this program has met. A team renewed before its sweep
     still lists them (the team file at least), and keeps its place in the sequence; a copy made anew lists none, and this
     program starts over with it (forgetRelay). A list it does not give leaves the question for the next cycle. */
  async function copyIsNew() {
    const r = await authed("GET", "since/0");
    if (r.status !== 200 || !Array.isArray(r.json)) return null;
    let known = false;
    known = r.json.some(e => table(e) && table(e.meta) && prog.knows(String(e.meta.id))); /* plant:remade-known */
    return !known;
  }

  async function call(method, rel, c) {
    const x = c || {};
    const headers = {};
    if (x.auth && session) headers.authorization = "Bearer " + session.token;
    if (x.meta) headers["etiuda-blob"] = Buffer.from(JSON.stringify(x.meta), "utf8").toString("base64url");
    let body;
    if (x.json !== undefined) { body = Buffer.from(JSON.stringify(x.json), "utf8"); headers["content-type"] = "application/json"; }
    if (x.bytes) { body = x.bytes; headers["content-type"] = "application/octet-stream"; }
    const res = await o.request(method, base + rel, headers, body);
    const bytes = toBytes(res && res.bytes) || Buffer.alloc(0);
    let json = null, meta = null;
    try { json = JSON.parse(bytes.toString("utf8")); } catch { json = null; }
    const h = res && typeof res.header === "function" ? res.header("etiuda-blob") : null;
    if (typeof h === "string" && h) { try { meta = JSON.parse(Buffer.from(h, "base64url").toString("utf8")); } catch { meta = null; } }
    let lapse = null;
    const lh = res && typeof res.header === "function" ? res.header("etiuda-lapse") : null;
    if (typeof lh === "string" && lh) { try { lapse = JSON.parse(Buffer.from(lh, "base64url").toString("utf8")); } catch { lapse = null; } }
    return { status: res.status, json, bytes, meta, lapse };
  }

  /* THE SEAT: every hello that opens a session for this desk's own key carries its certificate where it holds one, from the first
     hello on every team, any relay being free to ask: the key hello, which also resumes a bound invitation, and the invitation's.
     The certificate names pseudonyms only and goes only to a relay this desk already opens sessions with. A run-out one is renewed
     first; one the relay refuses (a revoked service key, a licence moved), or a hello refused for carrying none, asks the renewal and goes
     again on the same challenge, which a refusal leaves unspent, only where the renewal changed it. Tells the shell when the refusal starts
     or ends. Still refused, a desk owing its request's withdrawal asks on that challenge for the session that takes it back alone. */
  async function seatHello(challenge, who) {
    const sig = crypto.sign(null, helloBytes(o.rt, challenge, who.keyId), who.privateKey).toString("hex");
    const body = seat => Object.assign({ challenge, key: who.keyId, pub: who.public, sig }, seat ? { seat } : {});
    const r = await seated(seat => call("POST", "session", { json: body(seat) }));
    if (refusalOf(r).reason !== "seat-lapsed" || !owedWithdrawal()) return r;
    const ask = await call("POST", "session", { json: Object.assign(body(null), { withdraw: true }) }); /* plant:withdraw-ask */
    /* A withdrawal ask refused seat-lapsed means no request of this invitation is up at the relay: where the withdrawal's reply was lost, it is taken. */
    let taken = false;
    taken = refusalOf(ask).reason === "seat-lapsed" && prog.withdrawLost(ctx().inviteId); /* plant:withdraw-lost-hello */
    if (taken) withdrawSettled();
    return ask;
  }
  const sameSeat = (x, y) => !!x && !!y && table(x.sig) && table(y.sig) && x.sig.value === y.sig.value;
  /* send(seat) posts one hello on one challenge, carrying `seat` where it is not null; answers the relay's last answer. */
  async function seated(send) {
    let sent = null;
    sent = await seatNow(false); /* plant:seat-first */
    let r = await send(sent);
    let tries = 0;
    tries = 2; /* plant:seat-retry */
    for (let i = 0; i < tries && refusalOf(r).reason === "seat-lapsed"; i++) {
      let force = false;
      force = !!sent; /* plant:seat-renew-refused */
      if (!sent) force = true; /* plant:seat-none-renew */
      const next = await seatNow(force);
      if (!next || sameSeat(next, sent)) break;
      sent = next;
      r = await send(next);
    }
    const state = r.status === 200 ? "open" : refusalOf(r).reason === "seat-lapsed" ? "refused" : seatState;
    if (state !== seatState && (state === "refused" || seatState === "refused" || seatState === "press") && typeof o.onSeat === "function") o.onSeat(state); /* plant:seat-told */
    seatState = state;
    return r;
  }
  async function seatNow(force) {
    let c = typeof o.seat === "function" ? o.seat() : null;
    if ((force || (c && Number.isSafeInteger(c.until) && c.until <= clock())) && typeof o.seatRenew === "function") { /* plant:seat-renew-first */
      let timer = null;
      try {
        const asked = Promise.resolve(o.seatRenew());
        asked.catch(() => { /* a renewal that fails after the bound has decided nothing */ });
        let waited = asked;
        waited = Promise.race([asked, new Promise(done => { timer = setTimeout(done, seatRenewMs); if (timer.unref) timer.unref(); })]); /* plant:seat-bound */
        await waited;
      } catch { /* the certificate in hand goes */ }
      if (timer) clearTimeout(timer);
      c = typeof o.seat === "function" ? o.seat() : null;
    }
    helloSeat = table(c) ? c : null;
    return helloSeat;
  }

  /* A session by this program's own key, or, where the relay does not know that key yet, by a knock at the team's door. */
  async function openSession() {
    session = null;
    /* The socket is the session's: a new session listens on a socket of its own, and none holds the poll off meanwhile. */
    dropSocket(); /* plant:reopen-socket */
    const ch = await hello();
    if (ch.status !== 200 || !ch.json || !HEX32.test(String(ch.json.challenge))) return refusalOf(ch);
    const who = me();
    let why = R("not-enrolled");
    let inv = typeof o.invite === "function" ? o.invite() : null;
    if (who && who.privateKey) {
      const r = await seatHello(ch.json.challenge, who);
      /* Read again at once: the hello's renewal may have replaced the certificate a door request knocks with. Everything below,
         the resumed session's door included, reads this one. */
      inv = typeof o.invite === "function" ? o.invite() : null; /* plant:invite-reread */
      if (r.status === 200 && r.json && HEX64.test(String(r.json.session))) {
        /* The request's session again, where this key was bound by the knock's one session and the request is not yet in
           (N4): a request lost on the way, or a quit before it went, is sent again. */
        session = { token: r.json.session, at: clock(), by: r.json.invite === true ? "invite" : "key", seat: helloSeat }; /* plant:n4-resume */
        sessionOpened(r.json);
        told(r.json.lapse); /* plant:lapse-cleared */
        if (session.by === "invite" && inv && HEX32.test(String(inv.inv))) session.inv = String(inv.inv);
        if (session.by === "invite" && inv && inv.door !== undefined && HEX32.test(String(r.json.door))) { session.inv = String(r.json.door); doorKept(r.json.door); doorFullTell(false); }
        return { ok: true };
      }
      why = refusalOf(r);
    }
    /* A key the lead took off the team knocks at its door again only while the shell says the licence service names this desk's person there. */
    let back = false;
    back = why.reason === "removed" && !!inv && inv.door !== undefined; /* plant:door-back */
    if (back && inv.named !== true) back = false; /* plant:door-back-named */
    if (why.reason !== "not-enrolled" && !back) return why;
    /* A door join with no certificate it may knock with (the shell's seatless request) waits here for the renewal it asks, then is read
       again: no hello is refused for its seat before a knock, so nothing else asks. */
    let awaits = false;
    awaits = !!(inv && inv.seatless === true); /* plant:door-seat-awaited */
    if (awaits) { await seatNow(true); inv = typeof o.invite === "function" ? o.invite() : null; }
    if (inv && inv.door !== undefined) return doorSession(ch, who, inv, why); /* plant:door-session */
    return why;
  }

  /* A session at the team's standing door, on the challenge the key's own hello did not spend: the certificate, this key and its
     box, signed under the door's own line. The relay names the request's id; a refusal is the relay's word, and "removed" ends the
     join as it ends an invitation's, but where the licence service names the person there: the certificate is then only older than the removal. */
  async function doorSession(ch, who, inv, why) {
    if (!who || !who.privateKey || !HEX64.test(String(who.public)) || !HEX64.test(String(who.box)) || !table(inv.door)) return why;
    /* A join a move began knocks with the move door beside the certificate (relay/core.cjs moveWhy). */
    const knock = (c, door, move) => {
      const body = { challenge: c, door, key: who.keyId, pub: who.public, box: who.box,
        sig: crypto.sign(null, doorHelloBytes(o.rt, c, who.keyId, who.box), who.privateKey).toString("hex") };
      if (table(move)) body.move = move; /* plant:door-move-sent */
      return call("POST", "session", { json: body });
    };
    const taken = x => x.status === 200 && !!x.json && HEX64.test(String(x.json.session)) && HEX32.test(String(x.json.door));
    /* The relay answers a door shut to this licence, a certificate it does not take and a request the lead dropped alike, and the desk
       cannot tell which. So the join is turned away only once a second certificate of this desk's is refused here, the first renewed:
       never on a renewal that did not change it (slow, failed, or the same) nor on a hello that failed. A certificate already refused here
       is not knocked with again (doorRefused); the renewal is asked instead. */
    const refusedHere = d => {
      let second = true;
      second = !!doorRefused && !sameSeat(d, doorRefused); /* plant:door-second */
      doorRefused = d;
      return second;
    };
    /* A refused knock: its answer where the join ends or the refusal is not the door's, null where its certificate may be the cause.
       A door full for the moment (its slots, the person's or the address's, or the hour's knocks), which the relay answers door-full
       and nothing else, is told and asked again; a rate is the door's refused hellos, which a turned-away desk also meets. */
    const judged = x => {
      const t = refusalOf(x);
      let full = t.reason === "door-full" || t.reason === "rate";
      full = t.reason === "door-full"; /* plant:door-full-own */
      if (full) { t.doorFull = true; doorFullTell(true); return t; }
      if (t.reason === "removed" && inv.named === true) { doorOld = door; return null; } /* plant:door-old */
      if (t.reason === "removed") { inviteEnd("removed"); return t; }
      if (t.reason !== "not-enrolled") return t;
      if (refusedHere(door)) { inviteEnd("turned"); return t; } /* plant:door-turned */
      return null;
    };
    let door = inv.door, r = null;
    let fresh = true;
    fresh = !sameSeat(door, doorRefused); /* plant:door-refused-kept */
    if (sameSeat(door, doorOld)) fresh = false; /* plant:door-old-kept */
    if (pressNow) fresh = true; /* plant:door-press */
    if (fresh) {
      r = await knock(ch.json.challenge, door, inv.move);
      if (!taken(r)) { const t = judged(r); if (t) return t; }
    }
    if (!r || !taken(r)) {
      await seatNow(true);
      const again = typeof o.invite === "function" ? o.invite() : null;
      if (!(again && again.door !== undefined && table(again.door) && !sameSeat(again.door, door))) return r ? refusalOf(r) : why;
      const next = await hello();
      if (next.status !== 200 || !next.json || !HEX32.test(String(next.json.challenge))) return refusalOf(next);
      door = again.door;
      r = await knock(next.json.challenge, door, again.move);
      if (!taken(r)) return judged(r) || refusalOf(r);
    }
    doorRefused = null;
    doorOld = null;
    doorFullTell(false);
    session = { token: r.json.session, at: clock(), by: "invite", inv: String(r.json.door), seat: helloSeat };
    doorKept(r.json.door);
    sessionOpened(r.json);
    told(r.json.lapse);
    return { ok: true };
  }

  /* Whether the team's door was last full for this desk's knock, told to the shell only when it changes. */
  let doorFullNow = false;
  function doorFullTell(full) {
    if (doorFullNow === full) return;
    doorFullNow = full;
    if (typeof o.onDoorFull === "function") o.onDoorFull(full);
  }
  /* The relay has refused this door request as made before this desk was removed ("removed"), or turned it away ("turned"). The
     shell keeps that with the request, which is where the page reads it. */
  function inviteEnd(kind) {
    if (typeof o.onInviteEnd === "function") o.onInviteEnd(kind);
  }

  /* A session by this program's own key. Where the relay still answers for the invitation, the session stays the
     invitation's; a device session replaces it once the key is enrolled. */
  async function keySession() {
    const who = me();
    if (!who || !who.privateKey) return R("not-enrolled");
    const ch = await hello();
    if (ch.status !== 200 || !ch.json || !HEX32.test(String(ch.json.challenge))) return refusalOf(ch);
    const r = await seatHello(ch.json.challenge, who);
    if (r.status !== 200 || !r.json || !HEX64.test(String(r.json.session))) return refusalOf(r);
    let device = false;
    device = r.json.invite !== true; /* plant:S3-device */
    if (device) dropSocket();
    session = { token: r.json.session, at: clock(), by: device ? "key" : "invite", seat: helloSeat };
    sessionOpened(r.json);
    told(r.json.lapse);
    if (!device && HEX32.test(String(ctx().inviteId || ""))) session.inv = String(ctx().inviteId);
    if (!device && HEX32.test(String(r.json.door))) session.inv = String(r.json.door);
    return { ok: true };
  }

  /* An invitation's session serves one upload. After that, each cycle asks whether this key is enrolled: a device
     session goes on as any desk's, and the invitation's session reads only the lead's answer. */
  /* This invitation's one request is up: by its id where the invitation names one (board 918, so a fresh invitation after an
     earlier one sends its own request), else by the program's one mark. */
  function readsWaiting() { return typeof o.reads === "function" && o.reads() === true; }
  function invitedNow() {
    const id = ctx().inviteId;
    return id ? prog.inviteSent(id) === true : prog.state().invited === true;
  }

  /* A SESSION IS ITS ACCOUNT'S: where the certificate the desk holds is no longer the one the session was opened with (a sign out, another
     account, a renewal), the session and its socket go, and the next call says hello afresh with what the desk holds now. */
  function seatMoved() {
    if (!session || typeof o.seat !== "function") return false;
    const now = o.seat();
    return (table(now) || table(session.seat)) && !sameSeat(now, session.seat);
  }
  /* THE SIGN OUT'S OWN DELETION: this desk's seat.json, unlinked by a sign out or a switch (shell/main.js signinLeave), is deleted on the
     session the earlier certificate opened, before it goes; the one write that session makes once the seat has moved. */
  async function seatOut() {
    const who = me();
    if (!session || session.by !== "key" || !who || !who.privateKey || typeof who.place !== "string" || !who.place.startsWith("desk:")) return;
    if (prog.stranded()) return;
    const mine = ("desks/" + who.place.slice(5) + "/seat.json").toLowerCase();
    const op = prog.owed(who, ctx()).find(x => x.kind === "delete" && x.rel.toLowerCase() === mine);
    const sealing = op ? sealingFor(op, who, prog.teamEpoch()) : null;
    if (!sealing || sealing.byInvite) return;
    /* Not taken, it stays owed, and goes at the next sign in on this desk as before. */
    try { await upload(op, who, sealing, (m, rel, c) => call(m, rel, Object.assign({ auth: true }, c))); } catch { /* owed still */ }
  }
  /* While a waiting desk reads, its one session serves the whole reading: the relay counts every hello against the person's computers together. */
  let waitReading = false;
  async function ensureSession() {
    let moved = false;
    moved = seatMoved(); /* plant:seat-moved-drop */
    if (moved) await seatOut(); /* plant:seat-out */
    if (moved) { session = null; dropSocket(); }
    const id = ctx().inviteId;
    let asks = true;
    asks = !waitReading; /* plant:wait-one-session */
    if (asks && session && session.by === "invite" && (id ? prog.inviteSent(id) === true : prog.state().invited === true)) {
      const k = await keySession();
      if (k.ok) return k;
      /* Not enrolled yet is the wait, said by the answer fetch, not a fault. */
      if (k.reason === "not-enrolled") return { ok: true };
      return k;
    }
    if (session && clock() - session.at < SESSION_KEEP_MS) return { ok: true };
    return openSession();
  }

  /* A call under the session; a 401 re-opens it once, since a session lapses after 30 minutes, and so does a seat the relay no longer
     takes on it (403 seat-lapsed), so the new hello carries the certificate in hand or tells the shell it is refused. */
  async function authed(method, rel, c) {
    const s = await ensureSession();
    if (!s.ok) return { status: 0, refused: s };
    let r = await call(method, rel, Object.assign({ auth: true }, c));
    let reopen = r.status === 401;
    if (r.status === 403 && refusalOf(r).reason === "seat-lapsed") reopen = true; /* plant:seat-lapsed-reopen */
    if (reopen) {
      const again = await openSession();
      if (!again.ok) return { status: 0, refused: again };
      r = await call(method, rel, Object.assign({ auth: true }, c));
    }
    return r;
  }

  /* Everything after this program's place in the sequence, fetched, then judged and applied in the catch-up's order. A blob
     is passed over only where this program's own record shows it sent that id: the mirror holds it. One of this key's that
     the record does not show is fetched, and the program judges it as it judges anyone's (board 932 (2)). */
  async function catchUp() {
    const who = me();
    const began = relayNow(), behind = prog.listedBefore(began);
    /* What it holds for the last page: bytes and description where the bytes fit, the description as listed for every held row. */
    const kept = new Map(), listed = new Map();
    let keptBytes = 0;
    if (session && session.by === "key") prog.letIn(); /* plant:wait-relist */
    prog.behindOpens();
    prog.relist();
    for (let round = 0; round < 1000; round++) {
      const st = prog.state();
      const wrote = prog.wroteIds();
      const r = await authed("GET", "since/" + st.seq);
      if (r.status !== 200 || !Array.isArray(r.json)) {
        const why = r.refused || refusalOf(r);
        /* A key removed earlier holds an invitation's session that may not list. Its one request still goes. */
        if (session && session.by === "invite" && why.reason === "removed") return { ok: true };
        /* The list is refused once that upload has landed. The retry still goes, and token-spent there counts as sent. */
        if (session && session.by === "invite" && why.reason === "not-enrolled" && prog.replyLost(session.inv)) return { ok: true };
        /* A door request's session reads the lead's answer alone from the start: its list refused is the wait, and the request goes. */
        if (session && session.by === "invite" && why.reason === "not-enrolled" && ctx().door) return { ok: true }; /* plant:door-wait */
        /* An unenrolled invitation session also reads its answer alone from the start, so a refused list lets the join request go. */
        if (session && session.by === "invite" && why.reason === "not-enrolled" && !ctx().door) return { ok: true }; /* plant:invite-wait */
        return why;
      }
      told(r.lapse); /* plant:lapse-since-told */
      let whole = r.json.length < SINCE_MAX;
      whole = pageEnds(r.json, st.seq); /* plant:page-ends */
      const items = [];
      let top = st.seq;
      for (const e of r.json) {
        if (!table(e) || !Number.isSafeInteger(e.seq) || e.seq <= top || !table(e.meta)) continue;
        const before = top;
        top = e.seq;
        const m = e.meta;
        let own = !!who && m.writer === who.keyId;
        own = wrote.has(m.id); /* plant:own-record */
        if (own) prog.stillHeld(m.id);
        if (own) continue; /* plant:own-skip */
        if (prog.relisted(e.seq, m.id)) continue; /* plant:relist-known */
        if (!Number.isSafeInteger(m.size) || m.size < 0 || !HEX32.test(String(m.id))) { sayOnce("a file the server listed was left out: " + B.REASONS["bad-signature"]); continue; }
        if (m.size > B.BLOB_MAX) { say("a file from " + m.writer + " was left out: " + saidOf("blob-size", B.REASONS["blob-size"])); continue; } /* plant:in-size-listed */
        if (!whole && prog.holdListed(e.seq, m)) { listed.set(m.id, m); continue; } /* plant:later-listed */
        const got = await authed("GET", "b/" + m.id);
        /* Not served for a reason that can pass (see gone): what came before it is applied and the next cycle asks from it.
           Where the lead has a blob listed from here on, which may be the team file a desk's file is judged under, the
           page applies only up to its first desk file and the next cycle asks from that file. */
        const stopPage = why => {
          const leadId = prog.pinned() ? prog.pinned().lead.keyId : "";
          let cut = -1;
          if (r.json.some(x => table(x) && table(x.meta) && Number.isSafeInteger(x.seq) && x.seq >= e.seq && x.meta.writer === leadId))
            cut = items.findIndex(x => x.meta.writer !== leadId); /* plant:page-whole */
          prog.applyBatch(cut < 0 ? items : items.slice(0, cut), ctx(), { whole: false });
          prog.setSeq(cut < 0 ? before : items[cut].seq - 1);
          return why;
        };
        if (got.status !== 200 && !gone(got)) return stopPage(got.refused || refusalOf(got)); /* plant:fetch-kept */
        if (got.status !== 200) continue;
        if (table(got.meta) && got.meta.id !== m.id) return stopPage(OTHER_FILE); /* plant:listed-other */
        /* An answer without an envelope that opens (a proxy may drop or alter the header) is judged under the one listed. */
        let meta = table(got.meta) && got.meta.id === m.id ? got.meta : null;
        if (meta && !envelopeOf({ meta, ct: got.bytes })) meta = null; /* plant:listed-envelope */
        meta = meta || m; /* plant:listed-meta */
        if (meta) items.push({ seq: e.seq, meta, ct: got.bytes });
      }
      /* The last page lands what the catch-up held, fetched again; at the round cap nothing held is followed, and the next
         catch-up reads on. */
      if (whole) {
        const ahead = prog.ahead(), asked = new Set();
        let fault = null;
        for (const h of ahead) {
          const got = await authed("GET", "b/" + h.id);
          if (got.status !== 200) { if (!gone(got)) { fault = got.refused || refusalOf(got); break; } continue; }
          if (table(got.meta) && got.meta.id !== h.id) { fault = OTHER_FILE; break; } /* plant:ahead-other */
          let meta = table(got.meta) ? got.meta : null;
          if (!meta) meta = describedAs(listed, h); /* plant:ahead-described */
          if (!meta && !asked.has(h.id)) { fault = await relistHeld(h, ahead, listed, asked); if (fault) break; meta = describedAs(listed, h); } /* plant:ahead-relist */
          if (!meta) { fault = refusalOf(got); break; }
          items.unshift({ seq: h.seq, meta, ct: got.bytes, floor: h.floor }); /* plant:ahead-land */
        }
        if (fault) {
          prog.applyBatch(items, ctx(), { whole: false });
          prog.setSeq(top);
          return fault;
        }
      }
      prog.applyBatch(items, ctx(), { whole });
      prog.setSeq(top);
      if (!whole) {
        const later = new Set(prog.later().map(h => h.id));
        const ahead = new Set(prog.ahead().map(h => h.id));
        for (const x of items) {
          if (ahead.has(x.meta.id)) listed.set(x.meta.id, x.meta);
          if (!later.has(x.meta.id)) continue;
          listed.set(x.meta.id, x.meta);
          const n = toBytes(x.ct) ? toBytes(x.ct).length : 0;
          if (keptBytes + n <= LATER_BYTES_MAX) { kept.set(x.meta.id, x); keptBytes += n; }
        }
      }
      /* Judged on the last page alone: a catch-up that ran out at the round cap read part of the list, and the next cycle reads on. */
      if (whole) {
        const held = await landLater(kept, listed);
        if (!held.ok) return held;
        judgeStranded(); /* plant:stranded-whole */
        prog.newerSettled();
        return caughtUp(began, behind);
      }
    }
    return { ok: true };
  }

  /* What the catch-up held for its last page, taken from what it kept or fetched again, then judged in the relay's order: each
     against the floor that stood when it was listed, so the order of the pages changes nothing. A fetch that fails keeps the rest.
     A held file is let go only once it lands, is refused, or the relay says it is gone: a 200 without its description is judged
     under the one listed, from this catch-up or the relay's list read again, and otherwise stays held for the next catch-up. */
  async function landLater(kept, listed) {
    const stay = new Set(), asked = new Set();
    for (;;) {
      const held = prog.later().filter(h => !stay.has(h.id)).sort((a, b) => a.seq - b.seq).slice(0, SINCE_MAX);
      if (!held.length) break;
      const items = [], done = [];
      let fault = null;
      for (const h of held) {
        const k = kept.get(h.id);
        const got = k ? { status: 200, meta: k.meta, bytes: k.ct } : await authed("GET", "b/" + h.id);
        if (got.status !== 200) {
          if (!gone(got)) { fault = got.refused || refusalOf(got); break; }
          done.push(h.id);
          continue;
        }
        if (table(got.meta) && got.meta.id !== h.id) { fault = OTHER_FILE; break; } /* plant:later-other */
        let meta = table(got.meta) ? got.meta : null;
        if (meta && !envelopeOf({ meta, ct: got.bytes })) meta = null; /* plant:later-envelope */
        if (!meta) meta = describedAs(listed, h); /* plant:later-described */
        if (!meta && !asked.has(h.id)) { fault = await relistHeld(h, held, listed, asked); if (fault) break; meta = describedAs(listed, h); } /* plant:later-relist */
        if (meta && !envelopeOf({ meta, ct: got.bytes })) meta = null; /* plant:later-listed-envelope */
        if (!meta) { stay.add(h.id); continue; } /* plant:later-stay */
        items.push({ seq: h.seq, meta, ct: got.bytes, floor: h.floor });
        done.push(h.id);
      }
      if (items.length) prog.applyBatch(items, ctx(), { later: true });
      prog.unhold(done);
      if (fault) return fault;
    }
    if (stay.size) sayOnce("a file the server sent without its description is held, and asked for again at the next catch-up");
    return { ok: true };
  }
  const describedAs = (listed, h) => { const m = listed.get(h.id); return table(m) && m.id === h.id ? m : null; };
  /* The relay's list read again from just before a held row, each held row of `held` it names at its own place taken into `listed`. */
  async function relistHeld(h, held, listed, asked) {
    const r = await authed("GET", "since/" + Math.max(0, h.seq - 1));
    if (r.status !== 200 || !Array.isArray(r.json)) return r.refused || refusalOf(r);
    const at = new Map(held.map(x => [x.id, x.seq]));
    for (const e of r.json) if (table(e) && table(e.meta) && at.get(e.meta.id) === e.seq) { listed.set(e.meta.id, e.meta); asked.add(e.meta.id); }
    asked.add(h.id);
    return null;
  }

  /* The top reached on this computer's own key: past the deletion keep, the whole list first, and what it no longer names
     dropped; then the stamp. A list that does not come whole, or stops below st.seq so reconcile did not judge, leaves the
     stamp where it was and retries after a day until one judges. */
  /* Whether this desk was left behind, judged once a whole catch-up has been read (the lead box's stranded desk). */
  function judgeStranded() {
    if (prog.judgeBehind() && typeof o.onStranded === "function") {
      try { o.onStranded(); } catch (e) { say("that this desk was left behind could not be shown - " + (e && e.message)); }
    }
  }
  async function caughtUp(began, behind) {
    if (!session || session.by !== "key") return { ok: true };
    if (behind) {
      if (prog.suspect() || !prog.relistDue(began)) return { ok: true };
      const all = await listedWhole();
      if (!all) return { ok: true };
      const dropped = prog.reconcile(all);
      if (dropped.length) say("the server no longer holds " + dropped.length + " file(s) this computer kept while it was away, so they were removed");
      if (!dropped.judged) { prog.noteListedAsked(began); return { ok: true }; } /* plant:relist-unjudged */
    }
    prog.noteListed(began);
    return { ok: true };
  }
  async function listedWhole() {
    const out = [];
    let after = 0;
    for (let round = 0; round < 1000; round++) {
      const r = await authed("GET", "since/" + after);
      if (r.status !== 200 || !Array.isArray(r.json)) return null;
      let top = after;
      for (const e of r.json) if (table(e) && Number.isSafeInteger(e.seq) && e.seq > top && table(e.meta)) { top = e.seq; out.push(e); }
      let ends = r.json.length < SINCE_MAX;
      ends = pageEnds(r.json, after); /* plant:listed-ends */
      if (ends) return out;
      if (top === after) return null;
      after = top;
    }
    return null;
  }

  /* Blobs left for want of a key, fetched again once a key for their epoch is held, each judged against the floor that
     stood when it first arrived. A 200 without its description is judged under the relay's list read again, and stays
     pending otherwise; one naming another id stays pending and is said once. */
  async function retryPending() {
    const c = ctx();
    const held = new Set(prog.ahead().map(h => h.lead));
    const ready = prog.pending().filter(p => c.keyFor(p.epoch) && !held.has(p.writer));
    if (!ready.length) return;
    const items = [], listed = new Map(), asked = new Set();
    for (const p of ready) {
      const got = await authed("GET", "b/" + p.id);
      if (got.status !== 200) {
        if (gone(got)) prog.unpend(p.id); /* plant:pending-kept */
        continue;
      }
      if (table(got.meta) && got.meta.id !== p.id) { sayOnce("the server: " + OTHER_FILE.said); continue; } /* plant:pending-other */
      let meta = table(got.meta) ? got.meta : null;
      if (!meta) meta = describedAs(listed, p);
      if (!meta && !asked.has(p.id)) { const fault = await relistHeld(p, ready, listed, asked); if (fault) break; meta = describedAs(listed, p); } /* plant:pending-relist */
      if (!meta) { sayOnce("a file the server sent without its description is held, and asked for again at the next catch-up"); continue; }
      items.push({ seq: p.seq, meta, ct: got.bytes, floor: p.floor });
    }
    if (items.length) prog.applyBatch(items, c);
  }

  /* What a file owed is sealed under: the team key of the newest epoch held; before that, on a desk joining by invitation,
     its one request under the invitation's key at the lead's newest epoch the relay listed. Under a team key, never an
     epoch older than the team file this program holds (`floor`), so a desk taken off at that file's move, holding the old
     key, opens nothing sent after it, the new team file above all. A copy in an invitation's own place goes as
     it is: nobody else holds its key, and the deletion that lets one go names only the team file and carries no body.
     Null: it waits. */
  function sealingFor(op, who, floor) {
    if (op.invite) {
      const e = typeof o.sealEpoch === "function" ? o.sealEpoch() : null;
      const key = op.invite.key || (isCount(e) && typeof o.keyFor === "function" ? o.keyFor(e) : null);
      return isCount(e) && key ? { epoch: e, key } : null;
    }
    if (session && session.by === "invite") {
      const c = ctx(), inv = c.inviteSeal, st = prog.state();
      const mine = ("desks/" + who.place.slice(5) + "/join.json").toLowerCase();
      let sent = st.invited === true;
      if (c.inviteId && prog.inviteSent(c.inviteId) === false) sent = false; /* plant:invited-by-id */
      if (!inv || sent || op.kind !== "file" || op.rel.toLowerCase() !== mine || Buffer.byteLength(op.body, "utf8") > INVITE_UPLOAD_MAX) return null; /* plant:invite-join */
      /* A door request goes at epoch 1: it is sealed to the lead's box under no team key, and its desk has read no lead blob. */
      return { epoch: c.door ? 1 : Math.max(1, st.leadEpoch), key: inv, byInvite: true };
    }
    const e = typeof o.sealEpoch === "function" ? o.sealEpoch() : null;
    const key = isCount(e) && typeof o.keyFor === "function" ? o.keyFor(e) : null;
    if (isCount(e) && e < floor) return null; /* plant:seal-floor */
    return key ? { epoch: e, key } : null;
  }

  /* One file owed, sealed, held to the limits and put: {ok}; {lim} where a limit held it; {r, why, blob} where the relay
     did not take it. The blob stays, so a retry the relay already holds can be recorded as sent. `put` sends it, authed where not named. */
  async function upload(op, who, sealing, put) {
    const blob = prog.sealOut(op, who, sealing, ctx());
    if (!blob) return { lines: false };
    const lim = prog.allowUpload(blob, who.keyId);
    if (!lim.ok) return { lim };
    const meta = { v: 1, id: blob.id, supersedes: blob.supersedes, epoch: blob.epoch, writer: blob.writerKeyId, counter: blob.counter,
      del: blob.deletion, sig: blob.signature, nonce: blob.nonce, place: blob.place };
    if (blob.channel) meta.channel = blob.channel;
    if (sealing.byInvite) meta.pub = who.public;
    const r = await (put || authed)("PUT", "b/" + blob.id, { meta, bytes: blob.ciphertext });
    if (r.status === 200) { prog.sentOut(op, blob); return { ok: true }; }
    return { r, why: r.refused || refusalOf(r), blob };
  }

  /* A file written again after its deletion, refused as superseded: true where the relay says of that deletion's own id that
     its keep is over, or that it is gone, and the program has forgotten it. No blob of that chain is served then, so the
     file goes as the first of a chain of its own and forks nothing. Where the relay says the deletion was superseded, a
     newer blob of the chain is live, and the file waits as any refusal that lifts. */
  async function lapsed(op) {
    const id = prog.sentDeletion(op);
    if (!id) return false;
    const got = await authed("GET", "b/" + id);
    if (got.status === 200) return false;
    const why = got.refused || refusalOf(got);
    return (why.reason === "expired" || why.reason === "missing") && prog.unchain(op, id);
  }

  /* A replay-counter refusal has already kept its counter, so one timer tries that upload again inside a minute.
     A further refusal starts the same wait. A success, a stop or a halt clears it. */
  function scheduleCounterRetry() {
    if (!running) return;
    clearTimeout(counterTimer);
    let stopRetries = false;
    stopRetries = floorlessTries >= 3; /* plant:counter-backoff */
    if (stopRetries) return;
    counterTimer = setTimeout(() => { counterTimer = null; kick(); }, COUNTER_RETRY_MS);
    if (counterTimer.unref) counterTimer.unref();
  }
  function clearCounterRetry() {
    clearTimeout(counterTimer);
    counterTimer = null;
  }

  async function flush() {
    const who = me();
    if (!who || !who.privateKey) return { ok: true };
    const floor = prog.teamEpoch();
    let sawReplay = false;
    /* The lead's computer behind the relay's team file (a fork's file standing, its key not yet held here) sends nothing: whatever
       it sealed now would go under a key about to be set aside, or move the relay's epoch. It goes once this computer is in step. */
    let behindNow = false;
    behindNow = who.place === "root" && prog.teamBehind(); /* plant:behind-hold */
    for (const op of prog.owed(who, ctx())) {
      if (behindNow) continue;
      /* An invitation's copy of the team file goes only once the team file at the root is the relay's, in this pass
         or before: never one the relay refused or has not taken (a fork, or behind), so a desk taken off on the lead's other computer
         is handed no key of it. */
      let held = false;
      held = !!op.invite && op.rel === TEAM_NAME && !prog.teamInStep(); /* plant:copy-after-team */
      if (held) continue;
      const sealing = sealingFor(op, who, floor);
      if (!sealing) {
        const e = typeof o.sealEpoch === "function" ? o.sealEpoch() : null;
        if (isCount(e) && e < floor) sayOnce("what this computer sends waits for the team key of epoch " + floor + ", which its team file names");
        continue;
      }
      /* Left behind, nothing goes under a team key; a request under a new invitation's key still does. */
      let left = false;
      left = !sealing.byInvite && !!prog.stranded(); /* plant:stranded-hold */
      if (left) continue;
      op.byInvite = !!sealing.byInvite;
      if (sealing.byInvite) op.inviteId = ctx().inviteId;
      let u = await upload(op, who, sealing);
      if (u.why && u.why.reason === "superseded" && await lapsed(op)) u = await upload(op, who, sealing); /* plant:unchain */
      /* The team file waits for its lines, and all after it, sealed for a key only those lines hand out; both go at the next cycle. */
      if (u.lines === false) { sayOnce("the team file waits: this computer's key could not be read for the lines it carries"); return { ok: false, reason: "lines" }; }
      if (u.ok) { floorlessFile = null; floorlessTries = 0; room(""); continue; }
      if (u.lim) { if (u.lim.reason === "rate") { if (sawReplay) scheduleCounterRetry(); return u.lim; } room(u.lim.reason); prog.refusedOut(op, u.lim); continue; }
      /* door-full here is a door request sent late while the door is full, asked again at the next cycle as a rate is. */
      if (u.r.status === 0 || u.r.status >= 500 || ["rate", "door-full", "no-hello", "nonce-stale", "hello-replay"].indexOf(u.why.reason) >= 0) {
        /* The request's one upload, and no reply: the relay may already hold it, and a later token-spent is that upload. */
        if (op.byInvite && u.r.status === 0) prog.markReplyLost(op.inviteId, u.blob && u.blob.id);
        if (sawReplay) scheduleCounterRetry();
        return u.why;
      }
      /* The request's one upload whose reply was lost: the relay already has it, and token-spent on the retry is that
         upload. It counts as sent, and the next cycle reads the answer. */
      let spentSent = false;
      spentSent = !!(op.byInvite && u.why && u.why.reason === "token-spent" && u.blob && prog.replyLost(op.inviteId)); /* plant:spent-sent */
      if (spentSent) { prog.sentOut(op, u.blob); continue; }
      /* true: the relay answered. That refusal waits; it is not kept by content hash. */
      room(u.why.reason);
      const waits = prog.refusedOut(op, u.why, true);
      if (u.why && u.why.reason === "replay-counter") {
        sawReplay = true; /* plant:counter-retry */
        const fileKey = op.invite ? "invite:" + op.invite.id : pathKey(op.rel);
        const taken = takeFloor(u.why.floor);
        if (taken) {
          floorlessFile = null;
          floorlessTries = 0;
        } else {
          if (floorlessFile === fileKey) floorlessTries += 1;
          else { floorlessFile = fileKey; floorlessTries = 1; }
        }
      }
      if (waits && HALTS.indexOf(u.why.reason) >= 0) { floorlessFile = null; floorlessTries = 0; counterOwed = false; clearCounterRetry(); return { ok: true }; }
    }
    counterOwed = sawReplay;
    if (sawReplay || answerDue) scheduleCounterRetry();
    else clearCounterRetry();
    return { ok: true };
  }

  function onAnnounce(text) {
    let m = null;
    try { m = JSON.parse(String(text)); } catch { m = null; }
    if (table(m) && m.type === "new") kick(); /* plant:socket-kick */
  }

  function dropSocket() {
    sockDown = false;
    if (!sock) return;
    const s = sock;
    sock = null;
    sockLive = false;
    clearInterval(pingTimer);
    pingTimer = null;
    try { s.close(); } catch { /* gone */ }
  }

  function ensureSocket() {
    /* After the one upload the invitation's session fetches its answer and does not listen. */
    if (session && session.by === "invite" && invitedNow()) { dropSocket(); return; }
    if (sock || !running || !session || typeof o.connect !== "function") return;
    if (sockDown && sockWaitFrom && Date.now() - sockWaitFrom < pollMs) return;
    const url = base.replace(/^https:/, "wss:") + "socket";
    let s = null;
    const handlers = {
      message: onAnnounce,
      open: () => { if (sock === s && s) { sockLive = true; sockDown = false; sockWaitFrom = 0; sockFails = 0; noteSocket(); } },
      close: () => {
        if (sock !== s) return;
        const opened = sockLive;
        sock = null; sockLive = false; clearInterval(pingTimer); pingTimer = null;
        if (s && s.opens === true && !opened && ++sockFails >= 2) { socketDown(); return; }
        if (running) setTimeout(kick, RETRY_MIN_MS);
      },
    };
    try { s = o.connect(url, { authorization: "Bearer " + session.token }, handlers); } catch { s = null; }
    sock = s || null;
    sockLive = false;
    sockStale = false;
    if (sock && typeof sock.send === "function") {
      clearInterval(pingTimer);
      pingTimer = setInterval(() => { try { sock && sock.send(JSON.stringify({ type: "ping" })); } catch { /* the close says it */ } }, PING_MS);
      if (pingTimer.unref) pingTimer.unref();
    }
  }

  function socketDown() {
    sockDown = true;
    sockWaitFrom = Date.now();
    noteSocket();
  }
  const pushDown = () => running && !!session && sockDown;
  function noteSocket() {
    const now = pushDown();
    if (now === sockTold) return;
    sockTold = now;
    if (typeof o.onSocket === "function") o.onSocket(now);
  }
  /* At each poll: a socket still unopened since the last one is given up, and a down socket is due to be tried again. */
  function pollSocket() {
    if (sock && sock.opens === true && !sockLive) {
      if (sockStale) { const s = sock; sock = null; clearInterval(pingTimer); pingTimer = null; try { s.close(); } catch { /* gone */ } sockFails = 2; socketDown(); }
      else sockStale = true;
    }
    if (sockDown) sockWaitFrom = 0;
  }
  const socketLive = () => !!sock && (sock.opens !== true || sockLive);

  /* The lead's answer opened, or null. The counters it returns are not kept: the blob is not a team file. A bad blob is
     not a halt. */
  function openAnswer(r, inv, invId) {
    const who = me();
    const pin = typeof o.pin === "function" ? o.pin() : null;
    const lead = pin && pin.lead;
    if (!who || !HEX64.test(String(who.box)) || !lead || !HEX64.test(String(inv && inv.box)) || !table(r.meta)) return null;
    const m = r.meta;
    if (m.id !== invId || !toBytes(r.bytes)) return null;
    const dh = typeof o.agree === "function" ? o.agree(inv.box) : null;
    const key = answerKey(dh, { rt: o.rt, inv: invId, deskId: who.keyId, deskBox: who.box, leadBox: inv.box });
    if (!key) return null;
    const blob = { id: m.id, epoch: m.epoch, supersedes: m.supersedes == null ? null : m.supersedes, writerKeyId: m.writer,
      counter: m.counter, nonce: m.nonce, signature: m.sig, ciphertext: toBytes(r.bytes) };
    const got = B.openBlob({ blob, relayTeamId: o.rt, epoch: m.epoch, teamKey: key, trust: { lead: { keyId: lead.keyId, public: lead.public } }, counters: {} });
    if (!got.ok || got.kind !== "file" || got.path !== ANSWER_NAME || got.writerKeyId !== lead.keyId) return null;
    let doc = null;
    try { doc = JSON.parse(got.body); } catch { doc = null; }
    if (!doc || doc.v !== 1 || doc.kind !== "etiuda-join-answer" || (doc.answer !== "joined" && doc.answer !== "refused")) return null;
    if (doc.inv !== invId || doc.desk !== who.keyId) return null;
    return doc.answer;
  }

  /* After the upload: one fetch, of the answer, on the session already held. Anything else, including a missing answer,
     leaves the mirror as it is. */
  async function pullAnswer() {
    const inv = typeof o.invite === "function" ? o.invite() : null;
    const invId = inv && HEX32.test(String(inv.inv)) ? String(inv.inv) : "";
    if (!invId || !session || answerHeld) return { ok: true };
    const r = await call("GET", "b/" + invId, { auth: true });
    /* A session the relay no longer takes is no wait: it is let go, and the next cycle's hello says where the seat stands. */
    let lost = false;
    lost = r.status === 401 || (r.status === 403 && refusalOf(r).reason === "seat-lapsed"); /* plant:answer-session-gone */
    if (lost) { session = null; return { ok: true }; }
    const answer = r.status === 200 ? openAnswer(r, inv, invId) : null;
    if (!answer) sayOnce(WAITING_SAID); /* plant:S3-wait */
    if (!answer) return { ok: true };
    answerHeld = invId;
    if (typeof o.onAnswer === "function") o.onAnswer(answer);
    return { ok: true };
  }

  /* The lead writes its answer on its own session. The blob's id is the invitation's, and its place is set after the
     signature, as an invitation's copy is. It is not a file of the mirror. */
  async function writeAnswer(spec) {
    const who = me();
    const s = spec || {};
    if (!who || !who.privateKey || who.place !== "root") return R("not-enrolled");
    if ((s.answer !== "joined" && s.answer !== "refused") || !HEX32.test(String(s.inv))
      || !/^k-[0-9a-f]{16}$/.test(String(s.deskId)) || !HEX64.test(String(s.deskBox)) || !HEX64.test(String(s.leadBox)))
      return R("bad-path");
    const dh = typeof o.agree === "function" ? o.agree(s.deskBox) : null;
    const key = answerKey(dh, { rt: o.rt, inv: String(s.inv), deskId: s.deskId, deskBox: s.deskBox, leadBox: s.leadBox });
    if (!key) return R("bad-signature");
    const named = typeof o.sealEpoch === "function" ? o.sealEpoch() : null;
    const epoch = isCount(named) ? named : 1;
    const body = JSON.stringify({ v: 1, kind: "etiuda-join-answer", answer: s.answer, inv: String(s.inv), desk: s.deskId });
    const blob = prog.sealOut({ rel: ANSWER_NAME, kind: "file", body, sha: null, place: "answer:" + s.inv, id: String(s.inv) }, who, { epoch, key });
    const lim = prog.allowUpload(blob, who.keyId);
    if (!lim.ok) return lim;
    const meta = { v: 1, id: blob.id, supersedes: blob.supersedes, epoch: blob.epoch, writer: blob.writerKeyId, counter: blob.counter,
      del: blob.deletion, sig: blob.signature, nonce: blob.nonce, place: blob.place };
    const r = await authed("PUT", "b/" + blob.id, { meta, bytes: blob.ciphertext });
    if (r.status === 200) { answerDue = null; floorlessFile = null; floorlessTries = 0; if (!counterOwed) clearCounterRetry(); return { ok: true }; }
    const why = r.refused || refusalOf(r);
    if (why && why.reason === "replay-counter") {
      answerDue = { answer: s.answer, inv: String(s.inv), deskId: s.deskId, deskBox: s.deskBox, leadBox: s.leadBox }; /* plant:answer-retry */
      const taken = takeFloor(why.floor);
      if (taken) {
        floorlessFile = null;
        floorlessTries = 0;
      } else {
        const fileKey = "answer:" + s.inv;
        if (floorlessFile === fileKey) floorlessTries += 1;
        else { floorlessFile = fileKey; floorlessTries = 1; }
      }
    }
    if (why && HALTS.indexOf(why.reason) >= 0) { answerDue = null; floorlessFile = null; floorlessTries = 0; counterOwed = false; clearCounterRetry(); return why; }
    if (answerDue) scheduleCounterRetry();
    return why;
  }

  /* Addressed desk-to-desk items (board 1013): sealed under the team key to place to:<recipientId>, listed and read
     only by the addressee, and removed by the addressee with a deletion superseding the blob id. */
  async function putAddressed(op, sealing) {
    const who = me();
    for (let attempt = 0; attempt < 2; attempt++) {
      const blob = prog.sealOut(op, who, sealing);
      if (op.kind === "file" && blob.ciphertext.length > 64 * 1024) return R("blob-size");
      const meta = { v: 1, id: blob.id, supersedes: blob.supersedes, epoch: blob.epoch, writer: blob.writerKeyId, counter: blob.counter,
        del: blob.deletion, sig: blob.signature, nonce: blob.nonce, place: blob.place };
      const r = await authed("PUT", "b/" + blob.id, { meta, bytes: blob.ciphertext });
      if (r.status === 200) return { ok: true, id: blob.id };
      const why = r.refused || refusalOf(r);
      if (why && why.reason === "replay-counter" && attempt === 0 && takeFloor(why.floor)) continue;
      return why;
    }
    return R("replay-counter");
  }
  function addressedSealing() {
    const who = me();
    if (!who || !who.privateKey) return { err: R("not-enrolled") };
    const floor = prog.teamEpoch();
    const named = typeof o.sealEpoch === "function" ? o.sealEpoch() : null;
    const epoch = isCount(named) ? named : null;
    const key = epoch && typeof o.keyFor === "function" ? o.keyFor(epoch) : null;
    if (!key || epoch < floor) return { err: R("not-enrolled") };
    return { who, sealing: { epoch, key } };
  }
  async function writeTo(recipientId, bodyText) {
    const place = B.toPlace(recipientId);
    const s = addressedSealing();
    if (s.err) return s.err;
    if (!place || String(recipientId) === s.who.keyId || typeof bodyText !== "string") return R("outside-place");
    return putAddressed({ rel: "desks/" + s.who.keyId + "/to/" + recipientId, kind: "file", body: bodyText, sha: null, place, supersedes: null }, s.sealing);
  }
  async function listTo(writerKeyFor) {
    const who = me();
    if (!who || !who.keyId) return { ok: false, reason: "not-enrolled", items: [] };
    const all = await listedWhole();
    if (!all) return { ok: false, reason: "network", items: [] };
    const items = [];
    for (const e of all) {
      const m = e && e.meta;
      if (!B.addressedTo(m, who.keyId) || m.del) continue;
      const got = await authed("GET", "b/" + m.id);
      if (got.status !== 200) continue;
      let gm = table(got.meta) && got.meta.id === m.id ? got.meta : null;
      if (gm && !envelopeOf({ meta: gm, ct: got.bytes })) gm = null;
      gm = gm || m;
      const writerKey = typeof writerKeyFor === "function" ? writerKeyFor(gm.writer) : null;
      const tKey = typeof o.keyFor === "function" ? o.keyFor(gm.epoch) : null;
      if (!writerKey || !tKey) continue;
      const blob = { id: gm.id, epoch: gm.epoch, supersedes: gm.supersedes == null ? null : gm.supersedes,
        writerKeyId: gm.writer, counter: gm.counter, nonce: gm.nonce, signature: gm.sig, ciphertext: toBytes(got.bytes) };
      const opened = B.openBlob({ blob, relayTeamId: o.rt, epoch: gm.epoch, teamKey: tKey,
        trust: { desks: [{ deskId: gm.writer, keyId: gm.writer, public: writerKey }] }, counters: {} });
      if (!opened || !opened.ok || opened.kind !== "file") continue;
      items.push({ id: gm.id, seq: e.seq, writer: gm.writer, epoch: gm.epoch, body: opened.body });
    }
    return { ok: true, items };
  }
  async function dropTo(blobId) {
    if (!HEX32.test(String(blobId))) return R("bad-path");
    const s = addressedSealing();
    if (s.err) return s.err;
    const place = B.toPlace(s.who.keyId);
    if (!place) return R("outside-place");
    const r = await putAddressed({ rel: "desks/" + s.who.keyId + "/to/" + s.who.keyId, kind: "delete", body: "", sha: null, place, supersedes: String(blobId) }, s.sealing);
    if (r && r.ok) return { ok: true };
    if (r && (r.reason === "superseded" || r.reason === "missing" || r.reason === "expired")) return { ok: true };
    return r;
  }

  /* The request withdrawn: where this desk's own request is owed as a deletion after its one upload, that deletion goes on
     the invitation's session under the invitation's key, superseding the request, and the invitation counts as not asked.
     Null where none is owed. */
  async function withdrawOwed() {
    const who = me(), c = ctx();
    if (c.inviteId && prog.unkept(c.inviteId)) return { ok: true };
    const op = owedWithdrawal();
    if (!op) return null;
    let u = null, thrown = null;
    try { u = await upload(op, who, { epoch: Math.max(1, prog.state().leadEpoch), key: c.inviteSeal }); } catch (e) { thrown = e; }
    /* An upload that threw may have reached the relay: the withdrawal is marked sent with no reply, then the error goes on as before. */
    let lost = false;
    lost = !!thrown && !!c.inviteId; /* plant:withdraw-lost-throw */
    if (lost) prog.markWithdrawLost(c.inviteId);
    if (thrown) throw thrown;
    if (!u.ok) {
      const why = u.lim || u.why;
      let spent = false;
      spent = !!(why && why.reason === "token-spent"); /* plant:c5-unkept */
      if (spent) return withdrawUnkept(op);
      /* A withdrawal sent with no reply is the relay's already; the retry then reads as a new request and is refused as that. */
      let taken = false;
      taken = !!(why && (why.reason === "bad-signature" || why.reason === "outside-place") && prog.withdrawLost(c.inviteId)); /* plant:withdraw-lost-settle */
      /* door-full meets a deletion only where the request is no longer up (relay/core.cjs admitInvite), so a full door does not hold it. */
      if (why && why.reason === "door-full" && prog.withdrawLost(c.inviteId)) taken = true; /* plant:withdraw-lost-full */
      if (taken) return withdrawSettled();
      let held = false;
      held = !!(why && why.reason === "team-lapsed"); /* plant:c5-held */
      if (held) {
        if (typeof o.onWithdrawHeld === "function") o.onWithdrawHeld();
        return why;
      }
      return why;
    }
    return withdrawSettled();
  }
  /* The relay refuses this invitation's withdrawal for good: the deletion is owed no more and the shell is told. */
  function withdrawUnkept(op) {
    const id = ctx().inviteId;
    prog.forgetSent(op.rel);
    if (id) prog.markUnkept(id);
    if (typeof o.onWithdrawUnkept === "function") o.onWithdrawUnkept();
    return { ok: true };
  }
  /* The withdrawal is over: the invitation counts as not asked and the shell is told. */
  function withdrawSettled() {
    const id = ctx().inviteId;
    /* A withdrawal whose reply was lost left at the relay a deletion this program holds no id of, so the request's record goes and a
       request written again starts a chain of its own rather than naming the one the deletion buried. */
    const lost = prog.withdrawLost(id) ? owedWithdrawal() : null;
    if (lost) prog.forgetSent(lost.rel); /* plant:withdraw-lost-chain */
    prog.unmarkInvited(id);
    answerHeld = null;
    /* Its session served the withdrawal alone, so the next ask (Ask again) says hello afresh with the seat in hand. */
    session = null; /* plant:withdrawn-session */
    if (typeof o.onWithdrawn === "function") o.onWithdrawn();
    return { ok: true };
  }
  /* This desk's request's withdrawal, owed after its one upload and sealable under the invitation's key, or null. */
  function owedWithdrawal() {
    const who = me(), c = ctx();
    if (!invitedNow() || (c.inviteId && prog.unkept(c.inviteId))) return null;
    if (!who || !who.privateKey || !c.inviteSeal || typeof who.place !== "string") return null;
    const mine = ("desks/" + who.place.slice(5) + "/join.json").toLowerCase();
    return prog.owed(who, c).find(x => x.kind === "delete" && x.rel.toLowerCase() === mine) || null;
  }

  /* The mirror folder's identity, ino with birth time (the file index on Windows), or missing; none for a channel on an io of its own. */
  function rootIdentity() {
    if (o.io) return { missing: false, id: null };
    try {
      const x = fs.statSync(mirror, { bigint: true });
      /* An identity value of 0 is a volume that keeps none: no comparison is made. */
      return { missing: false, id: x.ino === 0n || x.birthtimeMs === 0n ? null : String(x.ino) + ":" + String(x.birthtimeMs) };
    } catch (e) { return { missing: !!e && e.code === "ENOENT", id: null }; }
  }
  function standsRoot() { const x = rootIdentity(); prog.rootStands(x.missing, x.id); }

  async function cycle() {
    standsRoot();
    /* A press's cycle says hello afresh with the certificate that stands, and tells the shell where the seat then stands, open or refused. */
    if (pressNow) session = null; /* plant:press-hello */
    if (pressNow) seatState = "press"; /* plant:press-retells */
    /* No request of this invitation stands at the relay, so a withdrawal the shell waits on has nothing to take back, and no seated session is needed to say so. */
    const own = ctx();
    let unsent = false;
    unsent = (!!own.inviteId || own.door) && !invitedNow(); /* plant:unsent-settle */
    if (unsent && typeof o.onWithdrawn === "function") o.onWithdrawn();
    const s = await ensureSession();
    if (!s.ok) refusedLapse(s);
    /* A key on no list whose hello the standing team refuses not-enrolled is bound to no request (relay/core.cjs boundInvite): past the
       request's keep no session can take it back, so a withdrawal still owed is refused for good, as the relay refuses it there. */
    let pastKeep = false;
    pastKeep = !s.ok && s.reason === "not-enrolled" && !helloNoTeam && !!owedWithdrawal(); /* plant:withdraw-past-keep */
    if (pastKeep) return withdrawUnkept(owedWithdrawal());
    if (!s.ok) return s;
    if (session && session.by === "invite") prog.waitsIn();
    if (session && session.by === "invite" && invitedNow()) {
      const w = await withdrawOwed(); /* plant:e4-withdraw-send */
      if (w) return w;
      /* The answer comes before the reading, so a list that keeps failing never hides a refusal, after which nothing more is fetched. */
      const a = await pullAnswer(); /* plant:wait-answer-first */
      /* A desk whose sign-in was handed the team's key reads on while its request waits, where the relay lists to it; refused, it waits. */
      if (session && readsWaiting()) {
        waitReading = true;
        try {
          const c = await catchUp(); /* plant:wait-reads */
          if (!c.ok && c.reason !== "not-enrolled") return c;
          if (c.ok) await retryPending();
        } finally { waitReading = false; }
      }
      return a;
    }
    if (prog.suspect()) {
      const fresh = await copyIsNew();
      if (fresh === true) prog.forgetRelay();
      if (fresh !== null) prog.settled();
    }
    /* Before a list read again, the lead's file that waited for the key now held (leadFirst). */
    if (Number.isSafeInteger(prog.state().relistFrom)) await retryPending(); /* plant:unread-team-first */
    const c = await catchUp(); /* plant:catch-up-first */
    if (!c.ok) { refusedLapse(c); return c; }
    await retryPending();
    const f = await flush();
    if (answerDue) await writeAnswer(answerDue);
    ensureSocket();
    /* The relay lists to a waiting desk from its request on, so the cycle that sent it is followed by one that reads. */
    if (f.ok && readsWaiting() && session && session.by === "invite" && invitedNow()) again = true; /* plant:wait-reads-now */
    return f;
  }

  /* The relay has taken this desk off the team. Stop asking. The shell says so; a channel with no listener keeps the
     poll it had. */
  function hushRemoved() {
    running = false;
    clearTimeout(retryTimer);
    clearInterval(pollTimer);
    clearInterval(pingTimer);
    dropSocket();
    session = null;
    if (!removedTold) { removedTold = true; o.onRemoved(); }
  }
  function kick() {
    if (!running) return;
    if (busy) { again = true; return; }
    busy = (async () => {
      do {
        again = false;
        pressNow = pressed;
        pressed = false;
        try {
          const r = await cycle();
          if (r && r.ok) {
            backoff = RETRY_MIN_MS;
            if (typeof o.onHere === "function") o.onHere();
          }
          else if (r && r.reason === "removed" && typeof o.onRemoved === "function") {
            /* The bearer in hand was refused. One fresh hello, on the relay's own evidence: a success means the key is on the team again. */
            session = null;
            const resumed = await openSession(); /* plant:h35-fresh-hello */
            if (resumed && resumed.ok) {
              const followed = await cycle();
              if (followed && followed.ok) {
                backoff = RETRY_MIN_MS;
                if (typeof o.onHere === "function") o.onHere();
                return;
              }
            }
            hushRemoved(); return; /* plant:h35-removed-hush */
          }
          else if (r && r.doorFull === true) {
            /* The team's door is full for the moment: the knock goes again by itself, RETRY_MIN_MS doubling to RETRY_MAX_MS and then
               every RETRY_MAX_MS, until a slot frees and the request is taken. */
            clearTimeout(retryTimer);
            if (running) { retryTimer = setTimeout(kick, backoff); if (retryTimer.unref) retryTimer.unref(); } /* plant:door-full-retry */
            backoff = Math.min(backoff * 2, RETRY_MAX_MS);
          } else {
            backoff = RETRY_MIN_MS;
            if (r && !r.ok && r.reason) sayOnce("the server: " + saidOf(r.reason, r.said));
          }
        } catch (e) {
          session = null;
          sayOnce("the server does not answer, so this computer works on its mirror and keeps what it owes - " + (e && e.message));
          clearTimeout(retryTimer);
          if (running) { retryTimer = setTimeout(kick, backoff); if (retryTimer.unref) retryTimer.unref(); }
          backoff = Math.min(backoff * 2, RETRY_MAX_MS);
        }
      } while (again && running);
    })().finally(() => { busy = null; pressNow = false; noteSocket(); });
  }

  /* The mirror's watch: recursive where the platform has it (Windows; Linux on Node 20 and later), else one watch per
     folder, the tree walked again after each change so a new folder is watched too. Either way an event is only a prompt:
     the next cycle reads the files. */
  function onEvent(ev, name) {
    if (name && TMP_RE.test(String(name))) return;
    clearTimeout(settle);
    settle = setTimeout(() => { if (watchMode === "each") watchEach(); kick(); }, SETTLE_MS);
    if (settle.unref) settle.unref();
  }
  function closeWatchers() { for (const w of watchers) { try { w.close(); } catch { /* gone */ } } watchers = []; }
  function watchEach() {
    closeWatchers();
    const dirs = [];
    const walk = (d, depth) => {
      dirs.push(d);
      if (depth > 16) return;
      let names = [];
      try { names = fs.readdirSync(d, { withFileTypes: true }); } catch { return; }
      for (const n of names) if (n.isDirectory()) walk(path.join(d, n.name), depth + 1);
    };
    walk(mirror, 0);
    for (const d of dirs) {
      try { const w = fs.watch(d, onEvent); w.on("error", () => {}); watchers.push(w); } catch { /* the poll covers it */ }
    }
  }
  function watchMirror() {
    closeWatchers();
    if (o.watch === false) { watchMode = "none"; return; }
    if (o.watch !== "each") {
      try {
        const w = fs.watch(mirror, { recursive: true }, onEvent);
        w.on("error", () => {});
        watchers.push(w);
        watchMode = "recursive";
        return;
      } catch (e) {
        if (e && e.code !== "ERR_FEATURE_UNAVAILABLE_ON_PLATFORM") say("the mirror " + mirror + " is not watched - " + e.message);
      }
    }
    watchMode = "each";
    watchEach();
  }

  function start() {
    /* Started again while running (the shell's relayRun after Sign in, Check now or Ask again, on a channel holding no session): a cycle. */
    let cycles = false;
    cycles = running; /* plant:start-kicks */
    if (cycles) { kick(); return; }
    if (running) return;
    const made = rootIdentity().missing;
    fs.mkdirSync(mirror, { recursive: true });
    if (made) prog.markAfresh(); /* plant:afresh-mark */
    standsRoot();
    running = true;
    watchMirror();
    pollTimer = setInterval(() => { noteStep(); pollSocket(); if (!socketLive()) kick(); }, pollMs);
    if (pollTimer.unref) pollTimer.unref();
    kick();
  }

  /* A person's press: the next cycle passes by what the channel remembers of a refusal, once (THE PRESS RULE, shell/main.js). */
  function press() {
    pressed = true;
    if (running) kick(); else start();
  }

  async function stop() {
    running = false;
    clearTimeout(settle); clearTimeout(retryTimer); clearCounterRetry(); clearInterval(pollTimer); clearInterval(pingTimer);
    closeWatchers();
    floorlessFile = null;
    floorlessTries = 0;
    if (sock) { try { sock.close(); } catch { /* gone */ } sock = null; }
    sockLive = false; sockDown = false; sockTold = false; sockFails = 0;
    session = null;
    if (busy) await busy;
  }

  return {
    start, stop, kick, press,
    idle: async () => { while (busy) await busy; },
    program: prog, mirror, rt: o.rt,
    watchMode: () => watchMode,
    online: () => !!session,
    /* What the relay took at `rel`, by this program's record, or null. */
    tookOf: rel => { const sent = prog.state().sent, k = pathKey(rel); return has(sent, k) ? sent[k] : null; },
    /* The session is this key's own: the relay has enrolled it. */
    enrolled: () => !!session && session.by === "key",
    socketOpen: () => !!sock,
    /* The push socket is down while the asks are answered, so updates come with each poll's ask. */
    pushDown,
    writeAnswer,
    writeTo,
    listTo,
    dropTo,
    lapse: lapseView,
    fork: () => prog.fork(),
    stranded: () => prog.stranded(),
    strandedSeen: () => prog.strandedSeen(),
    newer: () => prog.newer(),
    newerSeen: () => prog.newerSeen(),
    keptApart: () => prog.keptApart(),
    rootClash: () => prog.rootClash(),
    rootClashSeen: rel => prog.rootClashSeen(rel),
  };
}

module.exports = {
  HEAD_AHEAD_MS, headEditions, SAID_HERE,
  TEAM_NAME, ECHO_MS, BRANCH_PREFIX, HEAD_PREFIX, DESK_LINE_INFO, LEAD_LINE_INFO, ANSWER_INFO, ANSWER_NAME, INVITE_UPLOAD_MAX,
  SESSION_KEEP_MS, REMOVED_KEEP_MS, REMOVED_CLOCK_AHEAD_MS, WAITING_SAID, FORK_SAID, STRANDED_SAID, LAPSE_STATES, RELAY_CHALLENGE_MS,
  lapseKept, lapseStep,
  DOOR_SEAL_INFO, DOOR_HELLO_LABEL, doorSealKey, doorHelloBytes,
  pathKey, canon, signedBytes, helloBytes, deskLineOf, leadLineOf, answerKey, relayOf, rosterOf, branchIdOf, inPlace, diskIO, writeWhole, stateOf,
  inviteRefusedSignedBytes: B.inviteRefusedSignedBytes, inviteRefusedGenuine: B.inviteRefusedGenuine,
  createProgram, createChannel, newestEdition, authorsOf: B.authorsOf,
  /* The two signature kinds, each under its own prefix, so neither verifies as the other (E5). */
  verifyUploadSignature: (publicKey, payload, signature) => B.verifyUpload(publicKey, Buffer.alloc(0), toBytes(payload), signature),
  verifyDeskSignature: (publicKey, body, signature) => {
    const b = toBytes(body);
    return !!b && B.verifySigned(publicKey, BRANCH_PREFIX, b, signature);
  },
};
