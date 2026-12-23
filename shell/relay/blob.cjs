"use strict";
/* The relay's blob rules, shared by both shells: the bytes, seal and open, the upload signature, the path and
   the writer's place, the counter and rev floors, the limits and the reasons. No I/O and no state: every key,
   floor and stamp list is the caller's, and every answer is a value. relay/test/target-contract.md is the
   contract for each byte. Trust is the caller's: a blob names its writer, and only a key the caller passes
   from the team file it verified is used to judge it. Nothing from outside makes this throw; seal() alone
   throws, on arguments that are its own caller's fault. */
const crypto = require("node:crypto");

const BLOB_MAX = 50 * 1024 * 1024;
const TEAM_MAX = 1024 * 1024 * 1024;
const RATE_MAX = 60;
const RATE_WINDOW_MS = 60 * 1000;
const PAD_FLOOR = 4096;
const NONCE_BYTES = 12;
const TAG_BYTES = 16;
const KEY_BYTES = 32;
/* A key line: its tag, its nonce, the sealed key. The tail after the lines, a version and their count, is odd, so no file with lines
   measures as a sealed part alone. */
const LINE_TAG_BYTES = 16, LINE_BYTES = LINE_TAG_BYTES + NONCE_BYTES + KEY_BYTES + TAG_BYTES, LINES_TAIL = 5, LINES_V = 1, LINES_MAX = 4096;
const AAD_LABEL = "etiuda-relay-blob";
/* Neither a prefix of the engine's other signed prefixes nor one of them a prefix of this. */
const UPLOAD_PREFIX = "etiuda-relay-upload\n";
const SPKI_ED25519 = Buffer.from("302a300506032b6570032100", "hex");

const REASONS = Object.freeze({
  "no-hello": "The relay serves a team only after a signed hello.",
  "not-enrolled": "That key is not enrolled for this team.",
  "hello-replay": "That hello has already been used.",
  "nonce-stale": "That challenge has expired.",
  "bad-signature": "That signature does not hold, so the file was left out.",
  "newer-form": "That file is in a newer form than this version reads, so it was left out.",
  "token-spent": "This invitation has already been used.",
  "removed": "That desk is no longer on the team.",
  "replay-counter": "An older copy of that file was left out.",
  "replay-rev": "An older team file was left out.",
  "wrong-team": "That team file is not this desk's pinned team.",
  "epoch": "That file names an epoch this team file does not carry.",
  "not-roster": "That key is not on the signed team file, so the file was left out.",
  "outside-place": "That file sits outside its writer's place, so it was left out.",
  "bad-path": "That path stays outside the team folder.",
  "blob-size": "That file is larger than the relay accepts.",
  "recipient-full": "That desk already has as many items waiting as the relay holds.",
  "team-size": "The team has reached the space the relay keeps.",
  "team-count": "This signing key already holds as many teams as the relay allows.",
  "rate": "That many uploads in a minute is more than the relay accepts.",
  "forged-delete": "A deletion needs its writer's signature, so nothing was removed.",
  "superseded": "An older blob of that chain is no longer served.",
  "expired": "That deletion record has passed its keep.",
  "missing": "The relay has no such blob.",
  "tmp": "A temporary file stays on this desk.",
  "echo": "A file just received stays as it is.",
  "bad-grant": "That team needs a valid grant, so the relay did not make it.",
  "team-lapsed": "This team's relay is waiting for its renewal, so that was not done.",
  "swept-other-lead": "This team id is kept for its own team leader, so a create under another key is not taken.",
  "revoked": "That grant was signed by a revoked key, so the relay did not take it.",
  "withdrawn": "That desk has withdrawn its request, so it was not let in.",
  "taken-off": "That computer was taken off this account's list by another of its computers.",
  "capped": "That computer was taken off this account's list, which holds 64 at most, as the one longest without use.",
  "list-moved": "The account's list of synced computers has just changed, so this computer is still on it and nothing was removed. Try again.",
  "seat-lapsed": "This desk's seat needs a current certificate, so the relay did not open a session.",
  "other-person": "This computer's key on the team belongs to another account.",
  "door-full": "The team's door is full for the moment, so the request was not taken.",
  "trial-over-paid": "This team's licence is paid and has not ended, so a trial's grant was not taken.",
  "author-ended": "The team's leader has not let that key send that catalog, or no longer does, so the file was left out.",
  "passed-full": "As much is already kept for the authors of this team's catalogs as one team may have at a time.",
});

function refusal(reason) {
  if (!Object.prototype.hasOwnProperty.call(REASONS, reason)) throw new TypeError("relay blob: no reason " + reason);
  return { ok: false, reason: reason, said: REASONS[reason], served: false };
}

/* An addressed place: what one member desk leaves for another, at most 64 KB a blob (the relay's ADDRESSED_BYTES), 50 waiting for one desk
   (its ADDRESSED_MAX). The relay lists and serves it to the addressee alone. */
const TO_PLACE_RE = /^to:[a-z0-9][a-z0-9-]{2,63}$/;
const toPlace = deskId => (typeof deskId === "string" && TO_PLACE_RE.test("to:" + deskId) ? "to:" + deskId : null);
/* Whether a listed blob's meta is one addressed to this desk. */
const addressedTo = (meta, deskId) => !!meta && typeof meta.place === "string" && TO_PLACE_RE.test(meta.place) && meta.place === toPlace(deskId);
const HEX16 = /^[0-9a-f]{16}$/;
const HEX32 = /^[0-9a-f]{32}$/;
const HEX24 = /^[0-9a-f]{24}$/;
const HEX64 = /^[0-9a-f]{64}$/;
const HEX128 = /^[0-9a-f]{128}$/;
/* A key id, a desk id and a team id take the engine's id shape, so none can carry a newline or a separator. */
const ID_RE = /^[a-z0-9][a-z0-9-]{2,63}$/;
const RESERVED = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\..*)?$/i;
const UTF8 = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });

const isId = v => typeof v === "string" && ID_RE.test(v);
/* A desk id is an id the program can write: the same shape, and not a reserved device name such as con or nul. */
function isDeskId(v) {
  if (!isId(v)) return false;
  if (RESERVED.test(v)) return false; /* plant:desk-id */
  return true;
}
const isCount = v => Number.isSafeInteger(v) && v >= 1;
const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);

function bytesOf(v) {
  if (Buffer.isBuffer(v)) return v;
  if (v instanceof Uint8Array) return Buffer.from(v.buffer, v.byteOffset, v.byteLength);
  return null;
}

/* The associated data, or null where a field cannot be carried. `supersedes` absent is the line "-". */
function aadOf(fields) {
  if (!fields || typeof fields !== "object") return null;
  const rt = fields.relayTeamId, epoch = fields.epoch, id = fields.id, writer = fields.writerKeyId;
  const counter = fields.counter, sup = fields.supersedes == null ? null : fields.supersedes;
  if (typeof rt !== "string" || !HEX32.test(rt) || !isCount(epoch) || typeof id !== "string" || !HEX32.test(id)) return null;
  if ((sup !== null && (typeof sup !== "string" || !HEX32.test(sup))) || !isId(writer) || !isCount(counter)) return null;
  return Buffer.from([AAD_LABEL, rt, String(epoch), id, sup === null ? "-" : sup, writer, String(counter)].join("\n") + "\n", "utf8");
}

function padStep(n) {
  let step = PAD_FLOOR;
  while (step < n) step *= 2;
  return step;
}

function frame(doc) {
  const json = Buffer.from(JSON.stringify({ kind: doc.kind, path: doc.path, body: doc.body }), "utf8");
  const out = Buffer.alloc(padStep(4 + json.length));
  out.writeUInt32BE(json.length, 0);
  json.copy(out, 4);
  return out;
}

/* The frame's document, or null: the length inside the plaintext, the plaintext the least step that holds it,
   zeros after it, and the JSON exactly kind, path and body. */
function unframe(plain) {
  const p = bytesOf(plain);
  if (!p || p.length < 4) return null;
  const len = p.readUInt32BE(0);
  if (4 + len > p.length || padStep(4 + len) !== p.length) return null;
  for (let i = 4 + len; i < p.length; i++) if (p[i] !== 0) return null;
  let doc;
  try { doc = JSON.parse(UTF8.decode(p.subarray(4, 4 + len))); } catch { return null; }
  if (!doc || typeof doc !== "object" || Array.isArray(doc) || Object.keys(doc).sort().join(",") !== "body,kind,path") return null;
  if ((doc.kind !== "file" && doc.kind !== "delete") || typeof doc.path !== "string" || typeof doc.body !== "string") return null;
  if (doc.kind === "delete" && doc.body !== "") return null;
  return { kind: doc.kind, path: doc.path, body: doc.body };
}

/* KEY LINES. After the sealed bytes of a team file the lead puts one line for each computer it has let in: the key the file is sealed
   under, sealed for that computer alone. `rows` are {tag, key}, both from the agreement of two boxes (channel.cjs deskLineOf), and the
   lines stand in the order of their tags, so nothing in them names a computer. The upload's signature covers them. */
function sealLines(rows, teamKey) {
  const team = bytesOf(teamKey);
  if (!team || team.length !== KEY_BYTES || !Array.isArray(rows) || rows.length > LINES_MAX) throw new TypeError("relay blob: lines take a 32-byte team key and the computers' rows");
  if (!rows.length) return null;
  const lines = rows.map(r => {
    /* Fresh for each line: two of the lead's computers may seal two keys for one computer under one number. */
    const nonce = crypto.randomBytes(NONCE_BYTES);
    const c = crypto.createCipheriv("aes-256-gcm", r.key, nonce, { authTagLength: TAG_BYTES });
    return Buffer.concat([r.tag, nonce, c.update(team), c.final(), c.getAuthTag()]);
  }).sort(Buffer.compare);
  const tail = Buffer.alloc(LINES_TAIL);
  tail[0] = LINES_V;
  tail.writeUInt32BE(lines.length, 1);
  return Buffer.concat(lines.concat([tail]));
}

/* An upload's bytes as {sealed, lines, count, at(tag)}: the sealed part, and the lines after it where it has any; null for bytes that are neither. */
function linesOf(bytes) {
  const b = bytesOf(bytes);
  const whole = n => n >= PAD_FLOOR + TAG_BYTES && padStep(n - TAG_BYTES) === n - TAG_BYTES;
  if (!b) return null;
  if (whole(b.length)) return { sealed: b, lines: b.subarray(b.length), count: 0, at: () => -1 };
  if (b.length < LINES_TAIL || b[b.length - LINES_TAIL] !== LINES_V) return null;
  const count = b.readUInt32BE(b.length - LINES_TAIL + 1), end = b.length - LINES_TAIL, from = end - count * LINE_BYTES;
  if (count < 1 || count > LINES_MAX || !whole(from)) return null;
  const lines = b.subarray(from, end);
  const at = tag => { for (let i = 0; i < count; i++) if (lines.compare(tag, 0, LINE_TAG_BYTES, i * LINE_BYTES, i * LINE_BYTES + LINE_TAG_BYTES) === 0) return i; return -1; };
  return { sealed: b.subarray(0, from), lines, count, at };
}

/* The team key the line of `row` {tag, key} holds, or null. Nobody has vouched for it yet: it is kept only once it opened the file it came
   with and that file passed its checks. */
function openLine(parts, row) {
  const i = parts && row ? parts.at(row.tag) : -1;
  if (i < 0) return null;
  const line = parts.lines.subarray(i * LINE_BYTES, (i + 1) * LINE_BYTES), ct = line.subarray(LINE_TAG_BYTES + NONCE_BYTES);
  try {
    const d = crypto.createDecipheriv("aes-256-gcm", row.key, line.subarray(LINE_TAG_BYTES, LINE_TAG_BYTES + NONCE_BYTES), { authTagLength: TAG_BYTES });
    d.setAuthTag(ct.subarray(KEY_BYTES));
    return Buffer.concat([d.update(ct.subarray(0, KEY_BYTES)), d.final()]);
  } catch { return null; }
}

function publicKeyOf(hex) {
  if (typeof hex !== "string" || !HEX64.test(hex)) return null;
  try {
    return crypto.createPublicKey({ key: Buffer.concat([SPKI_ED25519, Buffer.from(hex, "hex")]), format: "der", type: "spki" });
  } catch { return null; }
}

function privateKeyOf(key) {
  try {
    const k = key instanceof crypto.KeyObject ? key
      : crypto.createPrivateKey({ key: typeof key === "string" ? Buffer.from(key, "hex") : key, format: "der", type: "pkcs8" });
    return k.type === "private" && k.asymmetricKeyType === "ed25519" ? k : null;
  } catch { return null; }
}

/* The prefixes a document of this protocol is signed under. The team file's own scheme carries none. A prefix
   outside this list is refused, so nothing but these can be verified. */
const SIGNED_PREFIXES = Object.freeze(["", "etiuda-relay-head\n", "etiuda-desk-branch\n", "etiuda-team-handover\n"]);

/* A general Ed25519 verify of `bytes` under a public key as 64 hex, for a signature as 128 hex; false for anything else. */
function verifySig(publicHex, bytes, signatureHex) {
  try {
    const key = publicKeyOf(publicHex), b = bytesOf(bytes);
    if (!key || !b || typeof signatureHex !== "string" || !HEX128.test(signatureHex)) return false;
    return crypto.verify(null, b, key, Buffer.from(signatureHex, "hex"));
  } catch { return false; }
}

/* Verify `bytes` under one prefix from the list above. The prefix is concatenated in front, except the empty prefix,
   which is the team file's own scheme and adds nothing. Any other prefix is refused. */
function verifySigned(publicHex, prefix, bytes, signatureHex) {
  if (SIGNED_PREFIXES.indexOf(prefix) < 0) return false; /* plant:signed-prefix */
  const body = bytesOf(bytes);
  if (!body) return false;
  const covered = prefix ? Buffer.concat([Buffer.from(prefix, "utf8"), body]) : body;
  return verifySig(publicHex, covered, signatureHex);
}

function uploadBytes(aad, ciphertext) {
  return Buffer.concat([Buffer.from(UPLOAD_PREFIX, "utf8"), aad, ciphertext]);
}

function signUpload(privateKey, aad, ciphertext) {
  const key = privateKeyOf(privateKey), a = bytesOf(aad), c = bytesOf(ciphertext);
  if (!key || !a || !c) throw new TypeError("relay blob: an upload is signed with an Ed25519 private key over bytes");
  return crypto.sign(null, uploadBytes(a, c), key).toString("hex");
}

function verifyUpload(publicHex, aad, ciphertext, signatureHex) {
  try {
    const key = publicKeyOf(publicHex), a = bytesOf(aad), c = bytesOf(ciphertext);
    if (!key || !a || !c || typeof signatureHex !== "string" || !HEX128.test(signatureHex)) return false;
    return crypto.verify(null, uploadBytes(a, c), key, Buffer.from(signatureHex, "hex"));
  } catch { return false; }
}

/* `writer` is { keyId, privateKey }, the private key a KeyObject or PKCS8 DER as bytes or hex. The nonce is
   always fresh, the id fresh unless given, and `place` travels in the clear for the relay alone. `lines` (sealLines) follow the sealed bytes. */
function seal(opts) {
  const o = opts || {};
  const kind = o.kind === undefined ? "file" : o.kind;
  const id = o.id == null ? crypto.randomBytes(16).toString("hex") : o.id;
  const writer = o.writer || {};
  const fields = { relayTeamId: o.relayTeamId, epoch: o.epoch, id: id, supersedes: o.supersedes == null ? null : o.supersedes,
    writerKeyId: writer.keyId, counter: o.counter };
  const aad = aadOf(fields);
  const key = bytesOf(o.teamKey), priv = privateKeyOf(writer.privateKey);
  const body = kind === "delete" ? "" : (o.body === undefined ? "" : o.body);
  const place = o.place == null ? null : o.place;
  if (!aad) throw new TypeError("relay blob: seal was given a field the associated data cannot carry");
  if ((kind !== "file" && kind !== "delete") || typeof o.path !== "string" || typeof body !== "string")
    throw new TypeError("relay blob: seal takes a kind of file or delete, a path and a body as text");
  if (!key || key.length !== KEY_BYTES || !priv) throw new TypeError("relay blob: seal takes a 32-byte team key and an Ed25519 writer");
  if (place !== null && place !== "root" && !(typeof place === "string" && (place.startsWith("desk:") || place.startsWith("to:")) && isId(place.slice(place.indexOf(":") + 1))))
    throw new TypeError("relay blob: a place is root, desk:<desk id> or to:<desk id>");
  const nonce = crypto.randomBytes(NONCE_BYTES);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, nonce, { authTagLength: TAG_BYTES });
  cipher.setAAD(aad);
  const ciphertext = Buffer.concat([cipher.update(frame({ kind: kind, path: o.path, body: body })), cipher.final(), cipher.getAuthTag()].concat(o.lines || []));
  return {
    id: id, relayTeamId: fields.relayTeamId, epoch: fields.epoch, supersedes: fields.supersedes, writerKeyId: fields.writerKeyId,
    counter: fields.counter, place: place, deletion: kind === "delete", nonce: nonce.toString("hex"), ciphertext: ciphertext,
    signature: crypto.sign(null, uploadBytes(aad, ciphertext), priv).toString("hex"),
  };
}

/* A path key, by NTFS's rule. NTFS uppercases each UTF-16 code unit through one fixed
   table and compares those units. One unit goes in and one unit comes out: the table
   does not expand a unit into several (sharp s stays sharp s, the fi ligature stays a
   ligature) and it does not fold one character onto a different letter (the Kelvin
   sign stays the Kelvin sign, dotless i stays dotless i). UPCASE is that table. A run
   is the first unit, the last unit and the uppercase of the first, and every unit in
   the run maps by the same distance. A unit in no run stays itself, and a surrogate
   is in no run, so it stays itself. The runs were read from RtlUpcaseUnicodeChar in
   ntdll 10.0.26100.9549, the table NTFS compares with, and written here so a path key
   does not call toUpperCase and does not follow whichever ICU the runtime carries.
   KEY is the unit stored for an uppercase unit: its lowercase where that lowercase is
   one unit and UPCASE sends it back to the same uppercase, and the uppercase unit
   otherwise. Those units were measured once under Node 22.17.1 (ICU 77.1) by that
   rule and written as runs, so a path key does not call toLowerCase either. A letter
   and its capital then share a key, and an ASCII name's key stays the lower one the
   maps already store (desks, guide.ec). */
const UPCASE = [
  [0x61, 0x7a, 0x41], [0xe0, 0xf6, 0xc0], [0xf8, 0xfe, 0xd8], [0xff, 0xff, 0x178],
  [0x101, 0x101, 0x100], [0x103, 0x103, 0x102], [0x105, 0x105, 0x104], [0x107, 0x107, 0x106],
  [0x109, 0x109, 0x108], [0x10b, 0x10b, 0x10a], [0x10d, 0x10d, 0x10c], [0x10f, 0x10f, 0x10e],
  [0x111, 0x111, 0x110], [0x113, 0x113, 0x112], [0x115, 0x115, 0x114], [0x117, 0x117, 0x116],
  [0x119, 0x119, 0x118], [0x11b, 0x11b, 0x11a], [0x11d, 0x11d, 0x11c], [0x11f, 0x11f, 0x11e],
  [0x121, 0x121, 0x120], [0x123, 0x123, 0x122], [0x125, 0x125, 0x124], [0x127, 0x127, 0x126],
  [0x129, 0x129, 0x128], [0x12b, 0x12b, 0x12a], [0x12d, 0x12d, 0x12c], [0x12f, 0x12f, 0x12e],
  [0x133, 0x133, 0x132], [0x135, 0x135, 0x134], [0x137, 0x137, 0x136], [0x13a, 0x13a, 0x139],
  [0x13c, 0x13c, 0x13b], [0x13e, 0x13e, 0x13d], [0x140, 0x140, 0x13f], [0x142, 0x142, 0x141],
  [0x144, 0x144, 0x143], [0x146, 0x146, 0x145], [0x148, 0x148, 0x147], [0x14b, 0x14b, 0x14a],
  [0x14d, 0x14d, 0x14c], [0x14f, 0x14f, 0x14e], [0x151, 0x151, 0x150], [0x153, 0x153, 0x152],
  [0x155, 0x155, 0x154], [0x157, 0x157, 0x156], [0x159, 0x159, 0x158], [0x15b, 0x15b, 0x15a],
  [0x15d, 0x15d, 0x15c], [0x15f, 0x15f, 0x15e], [0x161, 0x161, 0x160], [0x163, 0x163, 0x162],
  [0x165, 0x165, 0x164], [0x167, 0x167, 0x166], [0x169, 0x169, 0x168], [0x16b, 0x16b, 0x16a],
  [0x16d, 0x16d, 0x16c], [0x16f, 0x16f, 0x16e], [0x171, 0x171, 0x170], [0x173, 0x173, 0x172],
  [0x175, 0x175, 0x174], [0x177, 0x177, 0x176], [0x17a, 0x17a, 0x179], [0x17c, 0x17c, 0x17b],
  [0x17e, 0x17e, 0x17d], [0x180, 0x180, 0x243], [0x183, 0x183, 0x182], [0x185, 0x185, 0x184],
  [0x188, 0x188, 0x187], [0x18c, 0x18c, 0x18b], [0x192, 0x192, 0x191], [0x195, 0x195, 0x1f6],
  [0x199, 0x199, 0x198], [0x19a, 0x19a, 0x23d], [0x19e, 0x19e, 0x220], [0x1a1, 0x1a1, 0x1a0],
  [0x1a3, 0x1a3, 0x1a2], [0x1a5, 0x1a5, 0x1a4], [0x1a8, 0x1a8, 0x1a7], [0x1ad, 0x1ad, 0x1ac],
  [0x1b0, 0x1b0, 0x1af], [0x1b4, 0x1b4, 0x1b3], [0x1b6, 0x1b6, 0x1b5], [0x1b9, 0x1b9, 0x1b8],
  [0x1bd, 0x1bd, 0x1bc], [0x1bf, 0x1bf, 0x1f7], [0x1c6, 0x1c6, 0x1c4], [0x1c9, 0x1c9, 0x1c7],
  [0x1cc, 0x1cc, 0x1ca], [0x1ce, 0x1ce, 0x1cd], [0x1d0, 0x1d0, 0x1cf], [0x1d2, 0x1d2, 0x1d1],
  [0x1d4, 0x1d4, 0x1d3], [0x1d6, 0x1d6, 0x1d5], [0x1d8, 0x1d8, 0x1d7], [0x1da, 0x1da, 0x1d9],
  [0x1dc, 0x1dc, 0x1db], [0x1dd, 0x1dd, 0x18e], [0x1df, 0x1df, 0x1de], [0x1e1, 0x1e1, 0x1e0],
  [0x1e3, 0x1e3, 0x1e2], [0x1e5, 0x1e5, 0x1e4], [0x1e7, 0x1e7, 0x1e6], [0x1e9, 0x1e9, 0x1e8],
  [0x1eb, 0x1eb, 0x1ea], [0x1ed, 0x1ed, 0x1ec], [0x1ef, 0x1ef, 0x1ee], [0x1f3, 0x1f3, 0x1f1],
  [0x1f5, 0x1f5, 0x1f4], [0x1f9, 0x1f9, 0x1f8], [0x1fb, 0x1fb, 0x1fa], [0x1fd, 0x1fd, 0x1fc],
  [0x1ff, 0x1ff, 0x1fe], [0x201, 0x201, 0x200], [0x203, 0x203, 0x202], [0x205, 0x205, 0x204],
  [0x207, 0x207, 0x206], [0x209, 0x209, 0x208], [0x20b, 0x20b, 0x20a], [0x20d, 0x20d, 0x20c],
  [0x20f, 0x20f, 0x20e], [0x211, 0x211, 0x210], [0x213, 0x213, 0x212], [0x215, 0x215, 0x214],
  [0x217, 0x217, 0x216], [0x219, 0x219, 0x218], [0x21b, 0x21b, 0x21a], [0x21d, 0x21d, 0x21c],
  [0x21f, 0x21f, 0x21e], [0x223, 0x223, 0x222], [0x225, 0x225, 0x224], [0x227, 0x227, 0x226],
  [0x229, 0x229, 0x228], [0x22b, 0x22b, 0x22a], [0x22d, 0x22d, 0x22c], [0x22f, 0x22f, 0x22e],
  [0x231, 0x231, 0x230], [0x233, 0x233, 0x232], [0x23c, 0x23c, 0x23b], [0x242, 0x242, 0x241],
  [0x247, 0x247, 0x246], [0x249, 0x249, 0x248], [0x24b, 0x24b, 0x24a], [0x24d, 0x24d, 0x24c],
  [0x24f, 0x24f, 0x24e], [0x250, 0x250, 0x2c6f], [0x251, 0x251, 0x2c6d], [0x253, 0x253, 0x181],
  [0x254, 0x254, 0x186], [0x256, 0x257, 0x189], [0x259, 0x259, 0x18f], [0x25b, 0x25b, 0x190],
  [0x260, 0x260, 0x193], [0x263, 0x263, 0x194], [0x268, 0x268, 0x197], [0x269, 0x269, 0x196],
  [0x26b, 0x26b, 0x2c62], [0x26f, 0x26f, 0x19c], [0x271, 0x271, 0x2c6e], [0x272, 0x272, 0x19d],
  [0x275, 0x275, 0x19f], [0x27d, 0x27d, 0x2c64], [0x280, 0x280, 0x1a6], [0x283, 0x283, 0x1a9],
  [0x288, 0x288, 0x1ae], [0x289, 0x289, 0x244], [0x28a, 0x28b, 0x1b1], [0x28c, 0x28c, 0x245],
  [0x292, 0x292, 0x1b7], [0x371, 0x371, 0x370], [0x373, 0x373, 0x372], [0x377, 0x377, 0x376],
  [0x37b, 0x37d, 0x3fd], [0x3ac, 0x3ac, 0x386], [0x3ad, 0x3af, 0x388], [0x3b1, 0x3c1, 0x391],
  [0x3c3, 0x3cb, 0x3a3], [0x3cc, 0x3cc, 0x38c], [0x3cd, 0x3ce, 0x38e], [0x3d7, 0x3d7, 0x3cf],
  [0x3d9, 0x3d9, 0x3d8], [0x3db, 0x3db, 0x3da], [0x3dd, 0x3dd, 0x3dc], [0x3df, 0x3df, 0x3de],
  [0x3e1, 0x3e1, 0x3e0], [0x3e3, 0x3e3, 0x3e2], [0x3e5, 0x3e5, 0x3e4], [0x3e7, 0x3e7, 0x3e6],
  [0x3e9, 0x3e9, 0x3e8], [0x3eb, 0x3eb, 0x3ea], [0x3ed, 0x3ed, 0x3ec], [0x3ef, 0x3ef, 0x3ee],
  [0x3f2, 0x3f2, 0x3f9], [0x3f8, 0x3f8, 0x3f7], [0x3fb, 0x3fb, 0x3fa], [0x430, 0x44f, 0x410],
  [0x450, 0x45f, 0x400], [0x461, 0x461, 0x460], [0x463, 0x463, 0x462], [0x465, 0x465, 0x464],
  [0x467, 0x467, 0x466], [0x469, 0x469, 0x468], [0x46b, 0x46b, 0x46a], [0x46d, 0x46d, 0x46c],
  [0x46f, 0x46f, 0x46e], [0x471, 0x471, 0x470], [0x473, 0x473, 0x472], [0x475, 0x475, 0x474],
  [0x477, 0x477, 0x476], [0x479, 0x479, 0x478], [0x47b, 0x47b, 0x47a], [0x47d, 0x47d, 0x47c],
  [0x47f, 0x47f, 0x47e], [0x481, 0x481, 0x480], [0x48b, 0x48b, 0x48a], [0x48d, 0x48d, 0x48c],
  [0x48f, 0x48f, 0x48e], [0x491, 0x491, 0x490], [0x493, 0x493, 0x492], [0x495, 0x495, 0x494],
  [0x497, 0x497, 0x496], [0x499, 0x499, 0x498], [0x49b, 0x49b, 0x49a], [0x49d, 0x49d, 0x49c],
  [0x49f, 0x49f, 0x49e], [0x4a1, 0x4a1, 0x4a0], [0x4a3, 0x4a3, 0x4a2], [0x4a5, 0x4a5, 0x4a4],
  [0x4a7, 0x4a7, 0x4a6], [0x4a9, 0x4a9, 0x4a8], [0x4ab, 0x4ab, 0x4aa], [0x4ad, 0x4ad, 0x4ac],
  [0x4af, 0x4af, 0x4ae], [0x4b1, 0x4b1, 0x4b0], [0x4b3, 0x4b3, 0x4b2], [0x4b5, 0x4b5, 0x4b4],
  [0x4b7, 0x4b7, 0x4b6], [0x4b9, 0x4b9, 0x4b8], [0x4bb, 0x4bb, 0x4ba], [0x4bd, 0x4bd, 0x4bc],
  [0x4bf, 0x4bf, 0x4be], [0x4c2, 0x4c2, 0x4c1], [0x4c4, 0x4c4, 0x4c3], [0x4c6, 0x4c6, 0x4c5],
  [0x4c8, 0x4c8, 0x4c7], [0x4ca, 0x4ca, 0x4c9], [0x4cc, 0x4cc, 0x4cb], [0x4ce, 0x4ce, 0x4cd],
  [0x4cf, 0x4cf, 0x4c0], [0x4d1, 0x4d1, 0x4d0], [0x4d3, 0x4d3, 0x4d2], [0x4d5, 0x4d5, 0x4d4],
  [0x4d7, 0x4d7, 0x4d6], [0x4d9, 0x4d9, 0x4d8], [0x4db, 0x4db, 0x4da], [0x4dd, 0x4dd, 0x4dc],
  [0x4df, 0x4df, 0x4de], [0x4e1, 0x4e1, 0x4e0], [0x4e3, 0x4e3, 0x4e2], [0x4e5, 0x4e5, 0x4e4],
  [0x4e7, 0x4e7, 0x4e6], [0x4e9, 0x4e9, 0x4e8], [0x4eb, 0x4eb, 0x4ea], [0x4ed, 0x4ed, 0x4ec],
  [0x4ef, 0x4ef, 0x4ee], [0x4f1, 0x4f1, 0x4f0], [0x4f3, 0x4f3, 0x4f2], [0x4f5, 0x4f5, 0x4f4],
  [0x4f7, 0x4f7, 0x4f6], [0x4f9, 0x4f9, 0x4f8], [0x4fb, 0x4fb, 0x4fa], [0x4fd, 0x4fd, 0x4fc],
  [0x4ff, 0x4ff, 0x4fe], [0x501, 0x501, 0x500], [0x503, 0x503, 0x502], [0x505, 0x505, 0x504],
  [0x507, 0x507, 0x506], [0x509, 0x509, 0x508], [0x50b, 0x50b, 0x50a], [0x50d, 0x50d, 0x50c],
  [0x50f, 0x50f, 0x50e], [0x511, 0x511, 0x510], [0x513, 0x513, 0x512], [0x515, 0x515, 0x514],
  [0x517, 0x517, 0x516], [0x519, 0x519, 0x518], [0x51b, 0x51b, 0x51a], [0x51d, 0x51d, 0x51c],
  [0x51f, 0x51f, 0x51e], [0x521, 0x521, 0x520], [0x523, 0x523, 0x522], [0x561, 0x586, 0x531],
  [0x1d79, 0x1d79, 0xa77d], [0x1d7d, 0x1d7d, 0x2c63], [0x1e01, 0x1e01, 0x1e00],
  [0x1e03, 0x1e03, 0x1e02], [0x1e05, 0x1e05, 0x1e04], [0x1e07, 0x1e07, 0x1e06],
  [0x1e09, 0x1e09, 0x1e08], [0x1e0b, 0x1e0b, 0x1e0a], [0x1e0d, 0x1e0d, 0x1e0c],
  [0x1e0f, 0x1e0f, 0x1e0e], [0x1e11, 0x1e11, 0x1e10], [0x1e13, 0x1e13, 0x1e12],
  [0x1e15, 0x1e15, 0x1e14], [0x1e17, 0x1e17, 0x1e16], [0x1e19, 0x1e19, 0x1e18],
  [0x1e1b, 0x1e1b, 0x1e1a], [0x1e1d, 0x1e1d, 0x1e1c], [0x1e1f, 0x1e1f, 0x1e1e],
  [0x1e21, 0x1e21, 0x1e20], [0x1e23, 0x1e23, 0x1e22], [0x1e25, 0x1e25, 0x1e24],
  [0x1e27, 0x1e27, 0x1e26], [0x1e29, 0x1e29, 0x1e28], [0x1e2b, 0x1e2b, 0x1e2a],
  [0x1e2d, 0x1e2d, 0x1e2c], [0x1e2f, 0x1e2f, 0x1e2e], [0x1e31, 0x1e31, 0x1e30],
  [0x1e33, 0x1e33, 0x1e32], [0x1e35, 0x1e35, 0x1e34], [0x1e37, 0x1e37, 0x1e36],
  [0x1e39, 0x1e39, 0x1e38], [0x1e3b, 0x1e3b, 0x1e3a], [0x1e3d, 0x1e3d, 0x1e3c],
  [0x1e3f, 0x1e3f, 0x1e3e], [0x1e41, 0x1e41, 0x1e40], [0x1e43, 0x1e43, 0x1e42],
  [0x1e45, 0x1e45, 0x1e44], [0x1e47, 0x1e47, 0x1e46], [0x1e49, 0x1e49, 0x1e48],
  [0x1e4b, 0x1e4b, 0x1e4a], [0x1e4d, 0x1e4d, 0x1e4c], [0x1e4f, 0x1e4f, 0x1e4e],
  [0x1e51, 0x1e51, 0x1e50], [0x1e53, 0x1e53, 0x1e52], [0x1e55, 0x1e55, 0x1e54],
  [0x1e57, 0x1e57, 0x1e56], [0x1e59, 0x1e59, 0x1e58], [0x1e5b, 0x1e5b, 0x1e5a],
  [0x1e5d, 0x1e5d, 0x1e5c], [0x1e5f, 0x1e5f, 0x1e5e], [0x1e61, 0x1e61, 0x1e60],
  [0x1e63, 0x1e63, 0x1e62], [0x1e65, 0x1e65, 0x1e64], [0x1e67, 0x1e67, 0x1e66],
  [0x1e69, 0x1e69, 0x1e68], [0x1e6b, 0x1e6b, 0x1e6a], [0x1e6d, 0x1e6d, 0x1e6c],
  [0x1e6f, 0x1e6f, 0x1e6e], [0x1e71, 0x1e71, 0x1e70], [0x1e73, 0x1e73, 0x1e72],
  [0x1e75, 0x1e75, 0x1e74], [0x1e77, 0x1e77, 0x1e76], [0x1e79, 0x1e79, 0x1e78],
  [0x1e7b, 0x1e7b, 0x1e7a], [0x1e7d, 0x1e7d, 0x1e7c], [0x1e7f, 0x1e7f, 0x1e7e],
  [0x1e81, 0x1e81, 0x1e80], [0x1e83, 0x1e83, 0x1e82], [0x1e85, 0x1e85, 0x1e84],
  [0x1e87, 0x1e87, 0x1e86], [0x1e89, 0x1e89, 0x1e88], [0x1e8b, 0x1e8b, 0x1e8a],
  [0x1e8d, 0x1e8d, 0x1e8c], [0x1e8f, 0x1e8f, 0x1e8e], [0x1e91, 0x1e91, 0x1e90],
  [0x1e93, 0x1e93, 0x1e92], [0x1e95, 0x1e95, 0x1e94], [0x1ea1, 0x1ea1, 0x1ea0],
  [0x1ea3, 0x1ea3, 0x1ea2], [0x1ea5, 0x1ea5, 0x1ea4], [0x1ea7, 0x1ea7, 0x1ea6],
  [0x1ea9, 0x1ea9, 0x1ea8], [0x1eab, 0x1eab, 0x1eaa], [0x1ead, 0x1ead, 0x1eac],
  [0x1eaf, 0x1eaf, 0x1eae], [0x1eb1, 0x1eb1, 0x1eb0], [0x1eb3, 0x1eb3, 0x1eb2],
  [0x1eb5, 0x1eb5, 0x1eb4], [0x1eb7, 0x1eb7, 0x1eb6], [0x1eb9, 0x1eb9, 0x1eb8],
  [0x1ebb, 0x1ebb, 0x1eba], [0x1ebd, 0x1ebd, 0x1ebc], [0x1ebf, 0x1ebf, 0x1ebe],
  [0x1ec1, 0x1ec1, 0x1ec0], [0x1ec3, 0x1ec3, 0x1ec2], [0x1ec5, 0x1ec5, 0x1ec4],
  [0x1ec7, 0x1ec7, 0x1ec6], [0x1ec9, 0x1ec9, 0x1ec8], [0x1ecb, 0x1ecb, 0x1eca],
  [0x1ecd, 0x1ecd, 0x1ecc], [0x1ecf, 0x1ecf, 0x1ece], [0x1ed1, 0x1ed1, 0x1ed0],
  [0x1ed3, 0x1ed3, 0x1ed2], [0x1ed5, 0x1ed5, 0x1ed4], [0x1ed7, 0x1ed7, 0x1ed6],
  [0x1ed9, 0x1ed9, 0x1ed8], [0x1edb, 0x1edb, 0x1eda], [0x1edd, 0x1edd, 0x1edc],
  [0x1edf, 0x1edf, 0x1ede], [0x1ee1, 0x1ee1, 0x1ee0], [0x1ee3, 0x1ee3, 0x1ee2],
  [0x1ee5, 0x1ee5, 0x1ee4], [0x1ee7, 0x1ee7, 0x1ee6], [0x1ee9, 0x1ee9, 0x1ee8],
  [0x1eeb, 0x1eeb, 0x1eea], [0x1eed, 0x1eed, 0x1eec], [0x1eef, 0x1eef, 0x1eee],
  [0x1ef1, 0x1ef1, 0x1ef0], [0x1ef3, 0x1ef3, 0x1ef2], [0x1ef5, 0x1ef5, 0x1ef4],
  [0x1ef7, 0x1ef7, 0x1ef6], [0x1ef9, 0x1ef9, 0x1ef8], [0x1efb, 0x1efb, 0x1efa],
  [0x1efd, 0x1efd, 0x1efc], [0x1eff, 0x1eff, 0x1efe], [0x1f00, 0x1f07, 0x1f08],
  [0x1f10, 0x1f15, 0x1f18], [0x1f20, 0x1f27, 0x1f28], [0x1f30, 0x1f37, 0x1f38],
  [0x1f40, 0x1f45, 0x1f48], [0x1f51, 0x1f51, 0x1f59], [0x1f53, 0x1f53, 0x1f5b],
  [0x1f55, 0x1f55, 0x1f5d], [0x1f57, 0x1f57, 0x1f5f], [0x1f60, 0x1f67, 0x1f68],
  [0x1f70, 0x1f71, 0x1fba], [0x1f72, 0x1f75, 0x1fc8], [0x1f76, 0x1f77, 0x1fda],
  [0x1f78, 0x1f79, 0x1ff8], [0x1f7a, 0x1f7b, 0x1fea], [0x1f7c, 0x1f7d, 0x1ffa],
  [0x1f80, 0x1f87, 0x1f88], [0x1f90, 0x1f97, 0x1f98], [0x1fa0, 0x1fa7, 0x1fa8],
  [0x1fb0, 0x1fb1, 0x1fb8], [0x1fb3, 0x1fb3, 0x1fbc], [0x1fc3, 0x1fc3, 0x1fcc],
  [0x1fd0, 0x1fd1, 0x1fd8], [0x1fe0, 0x1fe1, 0x1fe8], [0x1fe5, 0x1fe5, 0x1fec],
  [0x1ff3, 0x1ff3, 0x1ffc], [0x214e, 0x214e, 0x2132], [0x2170, 0x217f, 0x2160],
  [0x2184, 0x2184, 0x2183], [0x24d0, 0x24e9, 0x24b6], [0x2c30, 0x2c5e, 0x2c00],
  [0x2c61, 0x2c61, 0x2c60], [0x2c65, 0x2c65, 0x23a], [0x2c66, 0x2c66, 0x23e],
  [0x2c68, 0x2c68, 0x2c67], [0x2c6a, 0x2c6a, 0x2c69], [0x2c6c, 0x2c6c, 0x2c6b],
  [0x2c73, 0x2c73, 0x2c72], [0x2c76, 0x2c76, 0x2c75], [0x2c81, 0x2c81, 0x2c80],
  [0x2c83, 0x2c83, 0x2c82], [0x2c85, 0x2c85, 0x2c84], [0x2c87, 0x2c87, 0x2c86],
  [0x2c89, 0x2c89, 0x2c88], [0x2c8b, 0x2c8b, 0x2c8a], [0x2c8d, 0x2c8d, 0x2c8c],
  [0x2c8f, 0x2c8f, 0x2c8e], [0x2c91, 0x2c91, 0x2c90], [0x2c93, 0x2c93, 0x2c92],
  [0x2c95, 0x2c95, 0x2c94], [0x2c97, 0x2c97, 0x2c96], [0x2c99, 0x2c99, 0x2c98],
  [0x2c9b, 0x2c9b, 0x2c9a], [0x2c9d, 0x2c9d, 0x2c9c], [0x2c9f, 0x2c9f, 0x2c9e],
  [0x2ca1, 0x2ca1, 0x2ca0], [0x2ca3, 0x2ca3, 0x2ca2], [0x2ca5, 0x2ca5, 0x2ca4],
  [0x2ca7, 0x2ca7, 0x2ca6], [0x2ca9, 0x2ca9, 0x2ca8], [0x2cab, 0x2cab, 0x2caa],
  [0x2cad, 0x2cad, 0x2cac], [0x2caf, 0x2caf, 0x2cae], [0x2cb1, 0x2cb1, 0x2cb0],
  [0x2cb3, 0x2cb3, 0x2cb2], [0x2cb5, 0x2cb5, 0x2cb4], [0x2cb7, 0x2cb7, 0x2cb6],
  [0x2cb9, 0x2cb9, 0x2cb8], [0x2cbb, 0x2cbb, 0x2cba], [0x2cbd, 0x2cbd, 0x2cbc],
  [0x2cbf, 0x2cbf, 0x2cbe], [0x2cc1, 0x2cc1, 0x2cc0], [0x2cc3, 0x2cc3, 0x2cc2],
  [0x2cc5, 0x2cc5, 0x2cc4], [0x2cc7, 0x2cc7, 0x2cc6], [0x2cc9, 0x2cc9, 0x2cc8],
  [0x2ccb, 0x2ccb, 0x2cca], [0x2ccd, 0x2ccd, 0x2ccc], [0x2ccf, 0x2ccf, 0x2cce],
  [0x2cd1, 0x2cd1, 0x2cd0], [0x2cd3, 0x2cd3, 0x2cd2], [0x2cd5, 0x2cd5, 0x2cd4],
  [0x2cd7, 0x2cd7, 0x2cd6], [0x2cd9, 0x2cd9, 0x2cd8], [0x2cdb, 0x2cdb, 0x2cda],
  [0x2cdd, 0x2cdd, 0x2cdc], [0x2cdf, 0x2cdf, 0x2cde], [0x2ce1, 0x2ce1, 0x2ce0],
  [0x2ce3, 0x2ce3, 0x2ce2], [0x2d00, 0x2d25, 0x10a0], [0xa641, 0xa641, 0xa640],
  [0xa643, 0xa643, 0xa642], [0xa645, 0xa645, 0xa644], [0xa647, 0xa647, 0xa646],
  [0xa649, 0xa649, 0xa648], [0xa64b, 0xa64b, 0xa64a], [0xa64d, 0xa64d, 0xa64c],
  [0xa64f, 0xa64f, 0xa64e], [0xa651, 0xa651, 0xa650], [0xa653, 0xa653, 0xa652],
  [0xa655, 0xa655, 0xa654], [0xa657, 0xa657, 0xa656], [0xa659, 0xa659, 0xa658],
  [0xa65b, 0xa65b, 0xa65a], [0xa65d, 0xa65d, 0xa65c], [0xa65f, 0xa65f, 0xa65e],
  [0xa663, 0xa663, 0xa662], [0xa665, 0xa665, 0xa664], [0xa667, 0xa667, 0xa666],
  [0xa669, 0xa669, 0xa668], [0xa66b, 0xa66b, 0xa66a], [0xa66d, 0xa66d, 0xa66c],
  [0xa681, 0xa681, 0xa680], [0xa683, 0xa683, 0xa682], [0xa685, 0xa685, 0xa684],
  [0xa687, 0xa687, 0xa686], [0xa689, 0xa689, 0xa688], [0xa68b, 0xa68b, 0xa68a],
  [0xa68d, 0xa68d, 0xa68c], [0xa68f, 0xa68f, 0xa68e], [0xa691, 0xa691, 0xa690],
  [0xa693, 0xa693, 0xa692], [0xa695, 0xa695, 0xa694], [0xa697, 0xa697, 0xa696],
  [0xa723, 0xa723, 0xa722], [0xa725, 0xa725, 0xa724], [0xa727, 0xa727, 0xa726],
  [0xa729, 0xa729, 0xa728], [0xa72b, 0xa72b, 0xa72a], [0xa72d, 0xa72d, 0xa72c],
  [0xa72f, 0xa72f, 0xa72e], [0xa733, 0xa733, 0xa732], [0xa735, 0xa735, 0xa734],
  [0xa737, 0xa737, 0xa736], [0xa739, 0xa739, 0xa738], [0xa73b, 0xa73b, 0xa73a],
  [0xa73d, 0xa73d, 0xa73c], [0xa73f, 0xa73f, 0xa73e], [0xa741, 0xa741, 0xa740],
  [0xa743, 0xa743, 0xa742], [0xa745, 0xa745, 0xa744], [0xa747, 0xa747, 0xa746],
  [0xa749, 0xa749, 0xa748], [0xa74b, 0xa74b, 0xa74a], [0xa74d, 0xa74d, 0xa74c],
  [0xa74f, 0xa74f, 0xa74e], [0xa751, 0xa751, 0xa750], [0xa753, 0xa753, 0xa752],
  [0xa755, 0xa755, 0xa754], [0xa757, 0xa757, 0xa756], [0xa759, 0xa759, 0xa758],
  [0xa75b, 0xa75b, 0xa75a], [0xa75d, 0xa75d, 0xa75c], [0xa75f, 0xa75f, 0xa75e],
  [0xa761, 0xa761, 0xa760], [0xa763, 0xa763, 0xa762], [0xa765, 0xa765, 0xa764],
  [0xa767, 0xa767, 0xa766], [0xa769, 0xa769, 0xa768], [0xa76b, 0xa76b, 0xa76a],
  [0xa76d, 0xa76d, 0xa76c], [0xa76f, 0xa76f, 0xa76e], [0xa77a, 0xa77a, 0xa779],
  [0xa77c, 0xa77c, 0xa77b], [0xa77f, 0xa77f, 0xa77e], [0xa781, 0xa781, 0xa780],
  [0xa783, 0xa783, 0xa782], [0xa785, 0xa785, 0xa784], [0xa787, 0xa787, 0xa786],
  [0xa78c, 0xa78c, 0xa78b], [0xff41, 0xff5a, 0xff21]
];
const KEY = [
  [0x41, 0x5a, 0x61], [0xc0, 0xd6, 0xe0], [0xd8, 0xde, 0xf8], [0x100, 0x100, 0x101],
  [0x102, 0x102, 0x103], [0x104, 0x104, 0x105], [0x106, 0x106, 0x107], [0x108, 0x108, 0x109],
  [0x10a, 0x10a, 0x10b], [0x10c, 0x10c, 0x10d], [0x10e, 0x10e, 0x10f], [0x110, 0x110, 0x111],
  [0x112, 0x112, 0x113], [0x114, 0x114, 0x115], [0x116, 0x116, 0x117], [0x118, 0x118, 0x119],
  [0x11a, 0x11a, 0x11b], [0x11c, 0x11c, 0x11d], [0x11e, 0x11e, 0x11f], [0x120, 0x120, 0x121],
  [0x122, 0x122, 0x123], [0x124, 0x124, 0x125], [0x126, 0x126, 0x127], [0x128, 0x128, 0x129],
  [0x12a, 0x12a, 0x12b], [0x12c, 0x12c, 0x12d], [0x12e, 0x12e, 0x12f], [0x132, 0x132, 0x133],
  [0x134, 0x134, 0x135], [0x136, 0x136, 0x137], [0x139, 0x139, 0x13a], [0x13b, 0x13b, 0x13c],
  [0x13d, 0x13d, 0x13e], [0x13f, 0x13f, 0x140], [0x141, 0x141, 0x142], [0x143, 0x143, 0x144],
  [0x145, 0x145, 0x146], [0x147, 0x147, 0x148], [0x14a, 0x14a, 0x14b], [0x14c, 0x14c, 0x14d],
  [0x14e, 0x14e, 0x14f], [0x150, 0x150, 0x151], [0x152, 0x152, 0x153], [0x154, 0x154, 0x155],
  [0x156, 0x156, 0x157], [0x158, 0x158, 0x159], [0x15a, 0x15a, 0x15b], [0x15c, 0x15c, 0x15d],
  [0x15e, 0x15e, 0x15f], [0x160, 0x160, 0x161], [0x162, 0x162, 0x163], [0x164, 0x164, 0x165],
  [0x166, 0x166, 0x167], [0x168, 0x168, 0x169], [0x16a, 0x16a, 0x16b], [0x16c, 0x16c, 0x16d],
  [0x16e, 0x16e, 0x16f], [0x170, 0x170, 0x171], [0x172, 0x172, 0x173], [0x174, 0x174, 0x175],
  [0x176, 0x176, 0x177], [0x178, 0x178, 0xff], [0x179, 0x179, 0x17a], [0x17b, 0x17b, 0x17c],
  [0x17d, 0x17d, 0x17e], [0x181, 0x181, 0x253], [0x182, 0x182, 0x183], [0x184, 0x184, 0x185],
  [0x186, 0x186, 0x254], [0x187, 0x187, 0x188], [0x189, 0x18a, 0x256], [0x18b, 0x18b, 0x18c],
  [0x18e, 0x18e, 0x1dd], [0x18f, 0x18f, 0x259], [0x190, 0x190, 0x25b], [0x191, 0x191, 0x192],
  [0x193, 0x193, 0x260], [0x194, 0x194, 0x263], [0x196, 0x196, 0x269], [0x197, 0x197, 0x268],
  [0x198, 0x198, 0x199], [0x19c, 0x19c, 0x26f], [0x19d, 0x19d, 0x272], [0x19f, 0x19f, 0x275],
  [0x1a0, 0x1a0, 0x1a1], [0x1a2, 0x1a2, 0x1a3], [0x1a4, 0x1a4, 0x1a5], [0x1a6, 0x1a6, 0x280],
  [0x1a7, 0x1a7, 0x1a8], [0x1a9, 0x1a9, 0x283], [0x1ac, 0x1ac, 0x1ad], [0x1ae, 0x1ae, 0x288],
  [0x1af, 0x1af, 0x1b0], [0x1b1, 0x1b2, 0x28a], [0x1b3, 0x1b3, 0x1b4], [0x1b5, 0x1b5, 0x1b6],
  [0x1b7, 0x1b7, 0x292], [0x1b8, 0x1b8, 0x1b9], [0x1bc, 0x1bc, 0x1bd], [0x1c4, 0x1c4, 0x1c6],
  [0x1c7, 0x1c7, 0x1c9], [0x1ca, 0x1ca, 0x1cc], [0x1cd, 0x1cd, 0x1ce], [0x1cf, 0x1cf, 0x1d0],
  [0x1d1, 0x1d1, 0x1d2], [0x1d3, 0x1d3, 0x1d4], [0x1d5, 0x1d5, 0x1d6], [0x1d7, 0x1d7, 0x1d8],
  [0x1d9, 0x1d9, 0x1da], [0x1db, 0x1db, 0x1dc], [0x1de, 0x1de, 0x1df], [0x1e0, 0x1e0, 0x1e1],
  [0x1e2, 0x1e2, 0x1e3], [0x1e4, 0x1e4, 0x1e5], [0x1e6, 0x1e6, 0x1e7], [0x1e8, 0x1e8, 0x1e9],
  [0x1ea, 0x1ea, 0x1eb], [0x1ec, 0x1ec, 0x1ed], [0x1ee, 0x1ee, 0x1ef], [0x1f1, 0x1f1, 0x1f3],
  [0x1f4, 0x1f4, 0x1f5], [0x1f6, 0x1f6, 0x195], [0x1f7, 0x1f7, 0x1bf], [0x1f8, 0x1f8, 0x1f9],
  [0x1fa, 0x1fa, 0x1fb], [0x1fc, 0x1fc, 0x1fd], [0x1fe, 0x1fe, 0x1ff], [0x200, 0x200, 0x201],
  [0x202, 0x202, 0x203], [0x204, 0x204, 0x205], [0x206, 0x206, 0x207], [0x208, 0x208, 0x209],
  [0x20a, 0x20a, 0x20b], [0x20c, 0x20c, 0x20d], [0x20e, 0x20e, 0x20f], [0x210, 0x210, 0x211],
  [0x212, 0x212, 0x213], [0x214, 0x214, 0x215], [0x216, 0x216, 0x217], [0x218, 0x218, 0x219],
  [0x21a, 0x21a, 0x21b], [0x21c, 0x21c, 0x21d], [0x21e, 0x21e, 0x21f], [0x220, 0x220, 0x19e],
  [0x222, 0x222, 0x223], [0x224, 0x224, 0x225], [0x226, 0x226, 0x227], [0x228, 0x228, 0x229],
  [0x22a, 0x22a, 0x22b], [0x22c, 0x22c, 0x22d], [0x22e, 0x22e, 0x22f], [0x230, 0x230, 0x231],
  [0x232, 0x232, 0x233], [0x23a, 0x23a, 0x2c65], [0x23b, 0x23b, 0x23c], [0x23d, 0x23d, 0x19a],
  [0x23e, 0x23e, 0x2c66], [0x241, 0x241, 0x242], [0x243, 0x243, 0x180], [0x244, 0x244, 0x289],
  [0x245, 0x245, 0x28c], [0x246, 0x246, 0x247], [0x248, 0x248, 0x249], [0x24a, 0x24a, 0x24b],
  [0x24c, 0x24c, 0x24d], [0x24e, 0x24e, 0x24f], [0x370, 0x370, 0x371], [0x372, 0x372, 0x373],
  [0x376, 0x376, 0x377], [0x386, 0x386, 0x3ac], [0x388, 0x38a, 0x3ad], [0x38c, 0x38c, 0x3cc],
  [0x38e, 0x38f, 0x3cd], [0x391, 0x3a1, 0x3b1], [0x3a3, 0x3ab, 0x3c3], [0x3cf, 0x3cf, 0x3d7],
  [0x3d8, 0x3d8, 0x3d9], [0x3da, 0x3da, 0x3db], [0x3dc, 0x3dc, 0x3dd], [0x3de, 0x3de, 0x3df],
  [0x3e0, 0x3e0, 0x3e1], [0x3e2, 0x3e2, 0x3e3], [0x3e4, 0x3e4, 0x3e5], [0x3e6, 0x3e6, 0x3e7],
  [0x3e8, 0x3e8, 0x3e9], [0x3ea, 0x3ea, 0x3eb], [0x3ec, 0x3ec, 0x3ed], [0x3ee, 0x3ee, 0x3ef],
  [0x3f7, 0x3f7, 0x3f8], [0x3f9, 0x3f9, 0x3f2], [0x3fa, 0x3fa, 0x3fb], [0x3fd, 0x3ff, 0x37b],
  [0x400, 0x40f, 0x450], [0x410, 0x42f, 0x430], [0x460, 0x460, 0x461], [0x462, 0x462, 0x463],
  [0x464, 0x464, 0x465], [0x466, 0x466, 0x467], [0x468, 0x468, 0x469], [0x46a, 0x46a, 0x46b],
  [0x46c, 0x46c, 0x46d], [0x46e, 0x46e, 0x46f], [0x470, 0x470, 0x471], [0x472, 0x472, 0x473],
  [0x474, 0x474, 0x475], [0x476, 0x476, 0x477], [0x478, 0x478, 0x479], [0x47a, 0x47a, 0x47b],
  [0x47c, 0x47c, 0x47d], [0x47e, 0x47e, 0x47f], [0x480, 0x480, 0x481], [0x48a, 0x48a, 0x48b],
  [0x48c, 0x48c, 0x48d], [0x48e, 0x48e, 0x48f], [0x490, 0x490, 0x491], [0x492, 0x492, 0x493],
  [0x494, 0x494, 0x495], [0x496, 0x496, 0x497], [0x498, 0x498, 0x499], [0x49a, 0x49a, 0x49b],
  [0x49c, 0x49c, 0x49d], [0x49e, 0x49e, 0x49f], [0x4a0, 0x4a0, 0x4a1], [0x4a2, 0x4a2, 0x4a3],
  [0x4a4, 0x4a4, 0x4a5], [0x4a6, 0x4a6, 0x4a7], [0x4a8, 0x4a8, 0x4a9], [0x4aa, 0x4aa, 0x4ab],
  [0x4ac, 0x4ac, 0x4ad], [0x4ae, 0x4ae, 0x4af], [0x4b0, 0x4b0, 0x4b1], [0x4b2, 0x4b2, 0x4b3],
  [0x4b4, 0x4b4, 0x4b5], [0x4b6, 0x4b6, 0x4b7], [0x4b8, 0x4b8, 0x4b9], [0x4ba, 0x4ba, 0x4bb],
  [0x4bc, 0x4bc, 0x4bd], [0x4be, 0x4be, 0x4bf], [0x4c0, 0x4c0, 0x4cf], [0x4c1, 0x4c1, 0x4c2],
  [0x4c3, 0x4c3, 0x4c4], [0x4c5, 0x4c5, 0x4c6], [0x4c7, 0x4c7, 0x4c8], [0x4c9, 0x4c9, 0x4ca],
  [0x4cb, 0x4cb, 0x4cc], [0x4cd, 0x4cd, 0x4ce], [0x4d0, 0x4d0, 0x4d1], [0x4d2, 0x4d2, 0x4d3],
  [0x4d4, 0x4d4, 0x4d5], [0x4d6, 0x4d6, 0x4d7], [0x4d8, 0x4d8, 0x4d9], [0x4da, 0x4da, 0x4db],
  [0x4dc, 0x4dc, 0x4dd], [0x4de, 0x4de, 0x4df], [0x4e0, 0x4e0, 0x4e1], [0x4e2, 0x4e2, 0x4e3],
  [0x4e4, 0x4e4, 0x4e5], [0x4e6, 0x4e6, 0x4e7], [0x4e8, 0x4e8, 0x4e9], [0x4ea, 0x4ea, 0x4eb],
  [0x4ec, 0x4ec, 0x4ed], [0x4ee, 0x4ee, 0x4ef], [0x4f0, 0x4f0, 0x4f1], [0x4f2, 0x4f2, 0x4f3],
  [0x4f4, 0x4f4, 0x4f5], [0x4f6, 0x4f6, 0x4f7], [0x4f8, 0x4f8, 0x4f9], [0x4fa, 0x4fa, 0x4fb],
  [0x4fc, 0x4fc, 0x4fd], [0x4fe, 0x4fe, 0x4ff], [0x500, 0x500, 0x501], [0x502, 0x502, 0x503],
  [0x504, 0x504, 0x505], [0x506, 0x506, 0x507], [0x508, 0x508, 0x509], [0x50a, 0x50a, 0x50b],
  [0x50c, 0x50c, 0x50d], [0x50e, 0x50e, 0x50f], [0x510, 0x510, 0x511], [0x512, 0x512, 0x513],
  [0x514, 0x514, 0x515], [0x516, 0x516, 0x517], [0x518, 0x518, 0x519], [0x51a, 0x51a, 0x51b],
  [0x51c, 0x51c, 0x51d], [0x51e, 0x51e, 0x51f], [0x520, 0x520, 0x521], [0x522, 0x522, 0x523],
  [0x531, 0x556, 0x561], [0x10a0, 0x10c5, 0x2d00], [0x1e00, 0x1e00, 0x1e01],
  [0x1e02, 0x1e02, 0x1e03], [0x1e04, 0x1e04, 0x1e05], [0x1e06, 0x1e06, 0x1e07],
  [0x1e08, 0x1e08, 0x1e09], [0x1e0a, 0x1e0a, 0x1e0b], [0x1e0c, 0x1e0c, 0x1e0d],
  [0x1e0e, 0x1e0e, 0x1e0f], [0x1e10, 0x1e10, 0x1e11], [0x1e12, 0x1e12, 0x1e13],
  [0x1e14, 0x1e14, 0x1e15], [0x1e16, 0x1e16, 0x1e17], [0x1e18, 0x1e18, 0x1e19],
  [0x1e1a, 0x1e1a, 0x1e1b], [0x1e1c, 0x1e1c, 0x1e1d], [0x1e1e, 0x1e1e, 0x1e1f],
  [0x1e20, 0x1e20, 0x1e21], [0x1e22, 0x1e22, 0x1e23], [0x1e24, 0x1e24, 0x1e25],
  [0x1e26, 0x1e26, 0x1e27], [0x1e28, 0x1e28, 0x1e29], [0x1e2a, 0x1e2a, 0x1e2b],
  [0x1e2c, 0x1e2c, 0x1e2d], [0x1e2e, 0x1e2e, 0x1e2f], [0x1e30, 0x1e30, 0x1e31],
  [0x1e32, 0x1e32, 0x1e33], [0x1e34, 0x1e34, 0x1e35], [0x1e36, 0x1e36, 0x1e37],
  [0x1e38, 0x1e38, 0x1e39], [0x1e3a, 0x1e3a, 0x1e3b], [0x1e3c, 0x1e3c, 0x1e3d],
  [0x1e3e, 0x1e3e, 0x1e3f], [0x1e40, 0x1e40, 0x1e41], [0x1e42, 0x1e42, 0x1e43],
  [0x1e44, 0x1e44, 0x1e45], [0x1e46, 0x1e46, 0x1e47], [0x1e48, 0x1e48, 0x1e49],
  [0x1e4a, 0x1e4a, 0x1e4b], [0x1e4c, 0x1e4c, 0x1e4d], [0x1e4e, 0x1e4e, 0x1e4f],
  [0x1e50, 0x1e50, 0x1e51], [0x1e52, 0x1e52, 0x1e53], [0x1e54, 0x1e54, 0x1e55],
  [0x1e56, 0x1e56, 0x1e57], [0x1e58, 0x1e58, 0x1e59], [0x1e5a, 0x1e5a, 0x1e5b],
  [0x1e5c, 0x1e5c, 0x1e5d], [0x1e5e, 0x1e5e, 0x1e5f], [0x1e60, 0x1e60, 0x1e61],
  [0x1e62, 0x1e62, 0x1e63], [0x1e64, 0x1e64, 0x1e65], [0x1e66, 0x1e66, 0x1e67],
  [0x1e68, 0x1e68, 0x1e69], [0x1e6a, 0x1e6a, 0x1e6b], [0x1e6c, 0x1e6c, 0x1e6d],
  [0x1e6e, 0x1e6e, 0x1e6f], [0x1e70, 0x1e70, 0x1e71], [0x1e72, 0x1e72, 0x1e73],
  [0x1e74, 0x1e74, 0x1e75], [0x1e76, 0x1e76, 0x1e77], [0x1e78, 0x1e78, 0x1e79],
  [0x1e7a, 0x1e7a, 0x1e7b], [0x1e7c, 0x1e7c, 0x1e7d], [0x1e7e, 0x1e7e, 0x1e7f],
  [0x1e80, 0x1e80, 0x1e81], [0x1e82, 0x1e82, 0x1e83], [0x1e84, 0x1e84, 0x1e85],
  [0x1e86, 0x1e86, 0x1e87], [0x1e88, 0x1e88, 0x1e89], [0x1e8a, 0x1e8a, 0x1e8b],
  [0x1e8c, 0x1e8c, 0x1e8d], [0x1e8e, 0x1e8e, 0x1e8f], [0x1e90, 0x1e90, 0x1e91],
  [0x1e92, 0x1e92, 0x1e93], [0x1e94, 0x1e94, 0x1e95], [0x1ea0, 0x1ea0, 0x1ea1],
  [0x1ea2, 0x1ea2, 0x1ea3], [0x1ea4, 0x1ea4, 0x1ea5], [0x1ea6, 0x1ea6, 0x1ea7],
  [0x1ea8, 0x1ea8, 0x1ea9], [0x1eaa, 0x1eaa, 0x1eab], [0x1eac, 0x1eac, 0x1ead],
  [0x1eae, 0x1eae, 0x1eaf], [0x1eb0, 0x1eb0, 0x1eb1], [0x1eb2, 0x1eb2, 0x1eb3],
  [0x1eb4, 0x1eb4, 0x1eb5], [0x1eb6, 0x1eb6, 0x1eb7], [0x1eb8, 0x1eb8, 0x1eb9],
  [0x1eba, 0x1eba, 0x1ebb], [0x1ebc, 0x1ebc, 0x1ebd], [0x1ebe, 0x1ebe, 0x1ebf],
  [0x1ec0, 0x1ec0, 0x1ec1], [0x1ec2, 0x1ec2, 0x1ec3], [0x1ec4, 0x1ec4, 0x1ec5],
  [0x1ec6, 0x1ec6, 0x1ec7], [0x1ec8, 0x1ec8, 0x1ec9], [0x1eca, 0x1eca, 0x1ecb],
  [0x1ecc, 0x1ecc, 0x1ecd], [0x1ece, 0x1ece, 0x1ecf], [0x1ed0, 0x1ed0, 0x1ed1],
  [0x1ed2, 0x1ed2, 0x1ed3], [0x1ed4, 0x1ed4, 0x1ed5], [0x1ed6, 0x1ed6, 0x1ed7],
  [0x1ed8, 0x1ed8, 0x1ed9], [0x1eda, 0x1eda, 0x1edb], [0x1edc, 0x1edc, 0x1edd],
  [0x1ede, 0x1ede, 0x1edf], [0x1ee0, 0x1ee0, 0x1ee1], [0x1ee2, 0x1ee2, 0x1ee3],
  [0x1ee4, 0x1ee4, 0x1ee5], [0x1ee6, 0x1ee6, 0x1ee7], [0x1ee8, 0x1ee8, 0x1ee9],
  [0x1eea, 0x1eea, 0x1eeb], [0x1eec, 0x1eec, 0x1eed], [0x1eee, 0x1eee, 0x1eef],
  [0x1ef0, 0x1ef0, 0x1ef1], [0x1ef2, 0x1ef2, 0x1ef3], [0x1ef4, 0x1ef4, 0x1ef5],
  [0x1ef6, 0x1ef6, 0x1ef7], [0x1ef8, 0x1ef8, 0x1ef9], [0x1efa, 0x1efa, 0x1efb],
  [0x1efc, 0x1efc, 0x1efd], [0x1efe, 0x1efe, 0x1eff], [0x1f08, 0x1f0f, 0x1f00],
  [0x1f18, 0x1f1d, 0x1f10], [0x1f28, 0x1f2f, 0x1f20], [0x1f38, 0x1f3f, 0x1f30],
  [0x1f48, 0x1f4d, 0x1f40], [0x1f59, 0x1f59, 0x1f51], [0x1f5b, 0x1f5b, 0x1f53],
  [0x1f5d, 0x1f5d, 0x1f55], [0x1f5f, 0x1f5f, 0x1f57], [0x1f68, 0x1f6f, 0x1f60],
  [0x1f88, 0x1f8f, 0x1f80], [0x1f98, 0x1f9f, 0x1f90], [0x1fa8, 0x1faf, 0x1fa0],
  [0x1fb8, 0x1fb9, 0x1fb0], [0x1fba, 0x1fbb, 0x1f70], [0x1fbc, 0x1fbc, 0x1fb3],
  [0x1fc8, 0x1fcb, 0x1f72], [0x1fcc, 0x1fcc, 0x1fc3], [0x1fd8, 0x1fd9, 0x1fd0],
  [0x1fda, 0x1fdb, 0x1f76], [0x1fe8, 0x1fe9, 0x1fe0], [0x1fea, 0x1feb, 0x1f7a],
  [0x1fec, 0x1fec, 0x1fe5], [0x1ff8, 0x1ff9, 0x1f78], [0x1ffa, 0x1ffb, 0x1f7c],
  [0x1ffc, 0x1ffc, 0x1ff3], [0x2132, 0x2132, 0x214e], [0x2160, 0x216f, 0x2170],
  [0x2183, 0x2183, 0x2184], [0x24b6, 0x24cf, 0x24d0], [0x2c00, 0x2c2e, 0x2c30],
  [0x2c60, 0x2c60, 0x2c61], [0x2c62, 0x2c62, 0x26b], [0x2c63, 0x2c63, 0x1d7d],
  [0x2c64, 0x2c64, 0x27d], [0x2c67, 0x2c67, 0x2c68], [0x2c69, 0x2c69, 0x2c6a],
  [0x2c6b, 0x2c6b, 0x2c6c], [0x2c6d, 0x2c6d, 0x251], [0x2c6e, 0x2c6e, 0x271],
  [0x2c6f, 0x2c6f, 0x250], [0x2c72, 0x2c72, 0x2c73], [0x2c75, 0x2c75, 0x2c76],
  [0x2c80, 0x2c80, 0x2c81], [0x2c82, 0x2c82, 0x2c83], [0x2c84, 0x2c84, 0x2c85],
  [0x2c86, 0x2c86, 0x2c87], [0x2c88, 0x2c88, 0x2c89], [0x2c8a, 0x2c8a, 0x2c8b],
  [0x2c8c, 0x2c8c, 0x2c8d], [0x2c8e, 0x2c8e, 0x2c8f], [0x2c90, 0x2c90, 0x2c91],
  [0x2c92, 0x2c92, 0x2c93], [0x2c94, 0x2c94, 0x2c95], [0x2c96, 0x2c96, 0x2c97],
  [0x2c98, 0x2c98, 0x2c99], [0x2c9a, 0x2c9a, 0x2c9b], [0x2c9c, 0x2c9c, 0x2c9d],
  [0x2c9e, 0x2c9e, 0x2c9f], [0x2ca0, 0x2ca0, 0x2ca1], [0x2ca2, 0x2ca2, 0x2ca3],
  [0x2ca4, 0x2ca4, 0x2ca5], [0x2ca6, 0x2ca6, 0x2ca7], [0x2ca8, 0x2ca8, 0x2ca9],
  [0x2caa, 0x2caa, 0x2cab], [0x2cac, 0x2cac, 0x2cad], [0x2cae, 0x2cae, 0x2caf],
  [0x2cb0, 0x2cb0, 0x2cb1], [0x2cb2, 0x2cb2, 0x2cb3], [0x2cb4, 0x2cb4, 0x2cb5],
  [0x2cb6, 0x2cb6, 0x2cb7], [0x2cb8, 0x2cb8, 0x2cb9], [0x2cba, 0x2cba, 0x2cbb],
  [0x2cbc, 0x2cbc, 0x2cbd], [0x2cbe, 0x2cbe, 0x2cbf], [0x2cc0, 0x2cc0, 0x2cc1],
  [0x2cc2, 0x2cc2, 0x2cc3], [0x2cc4, 0x2cc4, 0x2cc5], [0x2cc6, 0x2cc6, 0x2cc7],
  [0x2cc8, 0x2cc8, 0x2cc9], [0x2cca, 0x2cca, 0x2ccb], [0x2ccc, 0x2ccc, 0x2ccd],
  [0x2cce, 0x2cce, 0x2ccf], [0x2cd0, 0x2cd0, 0x2cd1], [0x2cd2, 0x2cd2, 0x2cd3],
  [0x2cd4, 0x2cd4, 0x2cd5], [0x2cd6, 0x2cd6, 0x2cd7], [0x2cd8, 0x2cd8, 0x2cd9],
  [0x2cda, 0x2cda, 0x2cdb], [0x2cdc, 0x2cdc, 0x2cdd], [0x2cde, 0x2cde, 0x2cdf],
  [0x2ce0, 0x2ce0, 0x2ce1], [0x2ce2, 0x2ce2, 0x2ce3], [0xa640, 0xa640, 0xa641],
  [0xa642, 0xa642, 0xa643], [0xa644, 0xa644, 0xa645], [0xa646, 0xa646, 0xa647],
  [0xa648, 0xa648, 0xa649], [0xa64a, 0xa64a, 0xa64b], [0xa64c, 0xa64c, 0xa64d],
  [0xa64e, 0xa64e, 0xa64f], [0xa650, 0xa650, 0xa651], [0xa652, 0xa652, 0xa653],
  [0xa654, 0xa654, 0xa655], [0xa656, 0xa656, 0xa657], [0xa658, 0xa658, 0xa659],
  [0xa65a, 0xa65a, 0xa65b], [0xa65c, 0xa65c, 0xa65d], [0xa65e, 0xa65e, 0xa65f],
  [0xa662, 0xa662, 0xa663], [0xa664, 0xa664, 0xa665], [0xa666, 0xa666, 0xa667],
  [0xa668, 0xa668, 0xa669], [0xa66a, 0xa66a, 0xa66b], [0xa66c, 0xa66c, 0xa66d],
  [0xa680, 0xa680, 0xa681], [0xa682, 0xa682, 0xa683], [0xa684, 0xa684, 0xa685],
  [0xa686, 0xa686, 0xa687], [0xa688, 0xa688, 0xa689], [0xa68a, 0xa68a, 0xa68b],
  [0xa68c, 0xa68c, 0xa68d], [0xa68e, 0xa68e, 0xa68f], [0xa690, 0xa690, 0xa691],
  [0xa692, 0xa692, 0xa693], [0xa694, 0xa694, 0xa695], [0xa696, 0xa696, 0xa697],
  [0xa722, 0xa722, 0xa723], [0xa724, 0xa724, 0xa725], [0xa726, 0xa726, 0xa727],
  [0xa728, 0xa728, 0xa729], [0xa72a, 0xa72a, 0xa72b], [0xa72c, 0xa72c, 0xa72d],
  [0xa72e, 0xa72e, 0xa72f], [0xa732, 0xa732, 0xa733], [0xa734, 0xa734, 0xa735],
  [0xa736, 0xa736, 0xa737], [0xa738, 0xa738, 0xa739], [0xa73a, 0xa73a, 0xa73b],
  [0xa73c, 0xa73c, 0xa73d], [0xa73e, 0xa73e, 0xa73f], [0xa740, 0xa740, 0xa741],
  [0xa742, 0xa742, 0xa743], [0xa744, 0xa744, 0xa745], [0xa746, 0xa746, 0xa747],
  [0xa748, 0xa748, 0xa749], [0xa74a, 0xa74a, 0xa74b], [0xa74c, 0xa74c, 0xa74d],
  [0xa74e, 0xa74e, 0xa74f], [0xa750, 0xa750, 0xa751], [0xa752, 0xa752, 0xa753],
  [0xa754, 0xa754, 0xa755], [0xa756, 0xa756, 0xa757], [0xa758, 0xa758, 0xa759],
  [0xa75a, 0xa75a, 0xa75b], [0xa75c, 0xa75c, 0xa75d], [0xa75e, 0xa75e, 0xa75f],
  [0xa760, 0xa760, 0xa761], [0xa762, 0xa762, 0xa763], [0xa764, 0xa764, 0xa765],
  [0xa766, 0xa766, 0xa767], [0xa768, 0xa768, 0xa769], [0xa76a, 0xa76a, 0xa76b],
  [0xa76c, 0xa76c, 0xa76d], [0xa76e, 0xa76e, 0xa76f], [0xa779, 0xa779, 0xa77a],
  [0xa77b, 0xa77b, 0xa77c], [0xa77d, 0xa77d, 0x1d79], [0xa77e, 0xa77e, 0xa77f],
  [0xa780, 0xa780, 0xa781], [0xa782, 0xa782, 0xa783], [0xa784, 0xa784, 0xa785],
  [0xa786, 0xa786, 0xa787], [0xa78b, 0xa78b, 0xa78c], [0xff21, 0xff3a, 0xff41]
];

function runAt(runs, u) {
  let lo = 0, hi = runs.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const run = runs[mid];
    if (u < run[0]) hi = mid - 1;
    else if (u > run[1]) lo = mid + 1;
    else return run;
  }
  return null;
}
function unitOf(runs, u) {
  const run = runAt(runs, u);
  return run ? run[2] + (u - run[0]) : u;
}
function upcaseUnit(u) {
  return unitOf(UPCASE, u);
}
/* Identity for one unit, which NTFS does not use for a letter. The assignment after
   it applies the uppercase table and the key table, and lifting the assignment returns
   identity, so a small letter and its capital no longer share a key. */
function ntfsKey(s) {
  let out = "";
  for (let i = 0; i < s.length; i++) {
    const u = s.charCodeAt(i);
    let unit = u;
    unit = unitOf(KEY, upcaseUnit(u)); /* plant:upcase-table */
    out += String.fromCharCode(unit);
  }
  return out;
}
/* The full Unicode fold, which NTFS does not use. The assignment after it replaces
   that fold, and lifting the assignment returns it. The call below the assignment runs
   only then, so a path key does not call toUpperCase while the assignment stands. */
function fold(s) {
  let key = null;
  key = ntfsKey(s); /* plant:ntfs-fold */
  if (key === null) key = s.toUpperCase().toLowerCase();
  return key;
}

/* { ok, path, segments, folded } for a path inside the mirror, `.` segments dropped and case kept, or bad-path. */
function checkPath(path) {
  const bad = refusal("bad-path");
  if (typeof path !== "string" || path === "") return bad;
  if (path.indexOf("\\") !== -1) return bad;
  if (path.charAt(0) === "/") return bad;
  if (/^[A-Za-z]:/.test(path)) return bad;
  if (path.indexOf(":") !== -1) return bad;
  const raw = path.split("/");
  if (raw.indexOf("..") !== -1) return bad;
  if (/[\u0000-\u001f\u007f<>"|?*]/.test(path)) return bad;
  const segments = [];
  for (const s of raw) {
    if (s === ".") continue;
    if (s === "") return bad;
    if (/[. ]$/.test(s)) return bad;
    if (RESERVED.test(s)) return bad;
    segments.push(s);
  }
  if (!segments.length) return bad;
  return { ok: true, path: segments.join("/"), segments: segments, folded: segments.map(fold) };
}

const HANDOVER_PREFIX = "etiuda-team-handover\n";
const HANDOVER_KIND = "etiuda-team-handover", HANDOVER_STEPS = 8;

function canon(v) {
  if (v === null || typeof v !== "object") return JSON.stringify(v);
  if (Array.isArray(v)) return "[" + v.map(canon).join(",") + "]";
  const keys = Object.keys(v).filter(k => v[k] !== undefined).sort();
  return "{" + keys.map(k => JSON.stringify(k) + ":" + canon(v[k])).join(",") + "}";
}

function signedBytes(doc) {
  const copy = {};
  Object.keys(doc).forEach(k => {
    if (k === "hash") return;
    if (k !== "sig") { copy[k] = doc[k]; return; }
    const s = doc.sig;
    if (s && typeof s === "object") {
      copy.sig = {};
      if (s.alg !== undefined) copy.sig.alg = s.alg;
      if (s.keyId !== undefined) copy.sig.keyId = s.keyId;
    }
  });
  return Buffer.from(canon(copy), "utf8");
}

function handoverSignedBytes(doc) {
  return Buffer.concat([Buffer.from(HANDOVER_PREFIX, "utf8"), signedBytes(doc)]);
}

function handoverGenuine(s, teamId, from) {
  const to = s && s.to, sig = s && s.sig;
  try {
    return !!s && typeof s === "object" && +s.format === 1 && s.kind === HANDOVER_KIND && s.team === teamId
      && !!to && typeof to.keyId === "string" && HEX64.test(String(to.public)) && to.public !== from.public
      && !!sig && sig.alg === "Ed25519" && HEX128.test(String(sig.value))
      && crypto.verify(null, handoverSignedBytes(s), crypto.createPublicKey({ key: Buffer.concat([SPKI_ED25519, Buffer.from(from.public, "hex")]),
        format: "der", type: "spki" }), Buffer.from(sig.value, "hex"));
  } catch { return false; }
}

function genuineChain(doc, pin) {
  if (!doc || !doc.lead || !pin || !pin.public) return null;
  const list = Array.isArray(doc.handover) ? doc.handover : [];
  if (pin.keyId === doc.lead.keyId && pin.public === doc.lead.public) {
    const chain = [{ keyId: pin.keyId, public: pin.public }];
    let curr = pin;
    for (let step = 0; step < HANDOVER_STEPS; step++) {
      const s = list.find(x => x && x.to && x.to.keyId === curr.keyId && x.to.public === curr.public);
      if (!s) break;
      const from = s.from;
      if (!from || !from.keyId || !from.public || !handoverGenuine(s, doc.id, from)) break;
      if (chain.some(c => c.keyId === from.keyId)) break;
      chain.unshift({ keyId: from.keyId, public: from.public });
      curr = from;
    }
    return chain;
  }
  let at = pin;
  const chain = [{ keyId: at.keyId, public: at.public }];
  for (let step = 0; step < HANDOVER_STEPS; step++) {
    const s = list.find(x => handoverGenuine(x, doc.id, at));
    if (!s) return null;
    at = { keyId: s.to.keyId, public: s.to.public };
    chain.push(at);
    if (at.keyId === doc.lead.keyId && at.public === doc.lead.public) return chain;
  }
  return null;
}

function handedTo(doc, pin) {
  if (!doc || !doc.lead || !pin || !pin.public) return false;
  const list = Array.isArray(doc.handover) ? doc.handover : [];
  let at = pin;
  for (let step = 0; step < HANDOVER_STEPS; step++) {
    const s = list.find(x => handoverGenuine(x, doc.id, at));
    if (!s) return false;
    at = { keyId: s.to.keyId, public: s.to.public };
    if (at.keyId === doc.lead.keyId && at.public === doc.lead.public) return true;
  }
  return false;
}

/* Whether the team files of one look show the team's lead key in two hands. `chain` is the leads this desk followed, oldest
   first, its pin last; a step counts only where it is genuine for that team and signed by that key, so a forged successor
   shows nothing. "later": a key already handed on to the next of the chain is shown handing to another. "two": the pin is
   shown handing to two different keys. `to` is the other keys, once each by public half; null where there is neither. */
function forkIn(docs, chain, teamId) {
  const at = Array.isArray(chain) ? chain.filter(k => k && typeof k === "object" && k.keyId && k.public) : [];
  const files = (Array.isArray(docs) ? docs : []).filter(d => d && typeof d === "object" && d.id === teamId);
  for (let i = 0; i < at.length; i++) {
    const from = at[i], next = i + 1 < at.length ? at[i + 1] : null;
    const to = [];
    for (const doc of files) {
      for (const s of Array.isArray(doc.handover) ? doc.handover : []) {
        if (handoverGenuine(s, teamId, from) && !to.some(t => t.public === s.to.public)) to.push({ keyId: s.to.keyId, public: s.to.public });
      }
    }
    const others = next ? to.filter(t => t.public !== next.public) : to;
    if (next ? others.length > 0 : others.length > 1) return { kind: next ? "later" : "two", from: { keyId: from.keyId, public: from.public }, to: others }; /* plant:fork-in */
  }
  return null;
}

/* A CATALOG WRITTEN BY SOMEBODY ELSE THAN THE TEAM'S LEADER. The leader's permission names one author's key, one team and one catalog, and
   is signed by the leader alone. It stands in the team file as authors: [{catalog, file, by}], and the relay holds the same `by`.
   `slot` is the catalog as the relay knows it, a hash under the team's id, so the relay learns no catalog's id. `id` is the offer's,
   so an ended permission posted again is known. `box` is the epoch's public half, made from the team key (authorBox): the author
   seals to it and every holder of that key opens, so the author writes what it cannot read back from anyone else. */
/* The furthest one revision of an author's may stand above their last: a leader who stops them always has a number above it to publish under. */
const AUTHOR_REV_JUMP = 10000;
const AUTHOR_KIND = "etiuda-author", AUTHOR_SEAL_INFO = "etiuda-relay-author-seal-1", AUTHOR_BOX_INFO = "etiuda-relay-author-box-1";
const AUTHOR_FIELDS = ["author", "box", "epoch", "format", "id", "kind", "lead", "rt", "sig", "slot", "t", "team"];
const PKCS8_X25519 = Buffer.from("302e020100300506032b656e04220420", "hex");
const SPKI_X25519 = Buffer.from("302a300506032b656e032100", "hex");
const fieldsAre = (v, names) => !!v && typeof v === "object" && !Array.isArray(v) && Object.keys(v).sort().join() === names.join();
const authorSlot = (rt, catalog) => crypto.createHash("sha256").update("etiuda-author-slot\n" + rt + "\n" + String(catalog) + "\n", "utf8").digest("hex").slice(0, 32);
function authorBytes(by) {
  const o = {};
  for (const k of AUTHOR_FIELDS) if (k !== "sig") o[k] = by[k];
  return Buffer.from(AUTHOR_KIND + "\n" + canon(o), "utf8");
}
/* Whether `by` is a permission of the leader whose public half is `lead`: its shape, then that leader's own signature over it. */
function authorGenuine(by, lead) {
  if (!fieldsAre(by, AUTHOR_FIELDS) || by.kind !== AUTHOR_KIND || by.format !== 1) return false;
  const a = by.author, hex64 = v => typeof v === "string" && HEX64.test(v), hex32 = v => typeof v === "string" && HEX32.test(v);
  if (!fieldsAre(a, ["box", "keyId", "public"]) || !isId(a.keyId) || !hex64(a.public) || !hex64(a.box)) return false;
  if (!hex32(by.id) || !isId(by.team) || !hex32(by.rt) || !hex32(by.slot) || !hex64(by.box) || !isCount(by.epoch) || !isCount(by.t)) return false;
  if (!hex64(lead) || by.lead !== lead || a.public === lead) return false;
  return verifySigned(lead, "", authorBytes(by), by.sig);
}
/* The rows of `authors` in a team file the caller has verified that hold: the leader the file names signed each for this team, this relay
   and this catalog, at one file of the team's folder. A file a handover signed carries the old leader's rows for nothing: they name it. */
function authorsOf(doc, rt) {
  const out = [];
  if (!doc || typeof doc !== "object" || !doc.lead || !Array.isArray(doc.authors) || typeof rt !== "string" || !HEX32.test(rt)) return out;
  for (const row of doc.authors.slice(0, AUTHORS_MAX)) {
    if (!fieldsAre(row, ["by", "catalog", "file"]) || typeof row.catalog !== "string" || !row.catalog || typeof row.file !== "string") continue;
    const p = checkPath(row.file), by = row.by;
    if (!p.ok || p.path !== row.file || p.folded.length !== 1 || !/\.ec$/i.test(row.file)) continue;
    if (!authorGenuine(by, doc.lead.public) || by.team !== doc.id || by.rt !== rt || by.slot !== authorSlot(rt, row.catalog)) continue;
    if (out.some(x => x.catalog === row.catalog || x.slot === by.slot || pathFold(x.file) === pathFold(row.file))) continue;
    out.push({ catalog: row.catalog, file: row.file, slot: by.slot, id: by.id, keyId: by.author.keyId, public: by.author.public, box: by.author.box, epoch: by.epoch, by });
  }
  return out;
}
const AUTHORS_MAX = 64;
const pathFold = v => { const p = checkPath(v); return p.ok ? p.folded.join("/") : String(v); };
/* The pair of one epoch of one team, from that epoch's team key: {public, privateKey}. */
function authorBox(teamKey, rt, epoch) {
  const k = bytesOf(teamKey);
  if (!k || k.length !== KEY_BYTES || typeof rt !== "string" || !HEX32.test(rt) || !isCount(epoch)) return null;
  const seed = Buffer.from(crypto.hkdfSync("sha256", k, Buffer.alloc(0), Buffer.from([AUTHOR_BOX_INFO, rt, String(epoch)].join("\n") + "\n", "utf8"), 32));
  const privateKey = crypto.createPrivateKey({ key: Buffer.concat([PKCS8_X25519, seed]), format: "der", type: "pkcs8" });
  const spki = crypto.createPublicKey(privateKey).export({ type: "spki", format: "der" });
  return { public: spki.subarray(spki.length - 32).toString("hex"), privateKey };
}
/* The key an author's file is sealed under, from the agreement `dh` of the author's own box and the epoch's: made by the author from the
   permission, and by the team from its key (authorTeamKey). Bound to the team, the slot, the author's key and the epoch. */
function authorSealKey(dh, f) {
  const d = bytesOf(dh);
  if (!d || d.length !== 32 || d.every(b => b === 0) || !f || !HEX32.test(String(f.rt)) || !HEX32.test(String(f.slot)) || !HEX64.test(String(f.public))
    || !HEX64.test(String(f.authorBox)) || !HEX64.test(String(f.box)) || !isCount(f.epoch)) return null;
  const info = Buffer.from([AUTHOR_SEAL_INFO, f.rt, f.slot, f.public, f.authorBox, f.box, String(f.epoch)].join("\n") + "\n", "utf8");
  return Buffer.from(crypto.hkdfSync("sha256", d, Buffer.alloc(0), info, KEY_BYTES));
}
function authorTeamKey(teamKey, rt, epoch, row) {
  const pair = authorBox(teamKey, rt, epoch);
  if (!pair || !row || !HEX64.test(String(row.box))) return null;
  let dh = null;
  try {
    const theirs = crypto.createPublicKey({ key: Buffer.concat([SPKI_X25519, Buffer.from(row.box, "hex")]), format: "der", type: "spki" });
    dh = crypto.diffieHellman({ privateKey: pair.privateKey, publicKey: theirs });
  } catch { return null; }
  return authorSealKey(dh, { rt, slot: row.slot, public: row.public, authorBox: row.box, box: pair.public, epoch });
}

/* The one signer `trust` holds for that key id, or null. `trust` is { lead: { keyId, public }, leads: [{ keyId,
   public }], desks: [{ deskId, keyId, public }] }, from a team file the caller verified; a key id it holds twice is held by nobody. */
function writerOf(trust, keyId) {
  if (!isId(keyId) || !trust || typeof trust !== "object") return null;
  const hits = [];
  const leads = [];
  if (trust.lead && typeof trust.lead === "object") leads.push(trust.lead);
  if (Array.isArray(trust.leads)) {
    for (const l of trust.leads) {
      if (l && typeof l === "object" && !leads.some(x => x.keyId === l.keyId)) leads.push(l);
    }
  }
  for (const l of leads) {
    if (l.keyId === keyId && publicKeyOf(l.public))
      hits.push({ role: "lead", keyId: keyId, public: l.public });
  }
  for (const d of Array.isArray(trust.desks) ? trust.desks : []) {
    if (d && typeof d === "object" && d.keyId === keyId && isDeskId(d.deskId) && publicKeyOf(d.public))
      hits.push({ role: "desk", deskId: d.deskId, keyId: keyId, public: d.public });
  }
  const a = trust.author;
  if (a && typeof a === "object" && a.keyId === keyId && typeof a.file === "string" && publicKeyOf(a.public))
    hits.push({ role: "author", file: a.file, keyId: keyId, public: a.public });
  return hits.length === 1 ? hits[0] : null;
}

/* Where that writer's file lands: the lead anywhere but desks/, a desk under desks/<its id>/ alone, written
   with its own id, an author at the one file its permission names, which it never deletes. Outside it a file is outside-place and a deletion forged-delete. */
function placeOf(path, role, kind) {
  const p = checkPath(path);
  if (!p.ok) return p;
  const outside = refusal(kind === "delete" ? "forged-delete" : "outside-place");
  if (!role || typeof role !== "object") return outside;
  if (role.role === "author") return kind === "file" && p.path === role.file ? { ok: true, path: p.path } : outside;
  if (role.role === "lead") return p.folded[0] === "desks" ? outside : { ok: true, path: p.path };
  if (role.role !== "desk" || !isId(role.deskId)) return outside;
  if (p.folded.length < 3 || p.folded[0] !== "desks" || p.folded[1] !== fold(role.deskId)) return outside;
  return { ok: true, path: ["desks", role.deskId].concat(p.segments.slice(2)).join("/") };
}

/* A floor map is the caller's plain object, kept across restarts, `{}` on a first run. An omitted map, and a
   floor that is not a count, fail closed: a caller that forgot its floors must not take a replay. */
function floorIn(map, key) {
  if (map == null) return null;
  if (typeof map !== "object") return null;
  if (!own(map, key)) return 0;
  const v = map[key];
  return Number.isSafeInteger(v) && v >= 0 ? v : null;
}

function raised(map, key, value) {
  const next = {};
  if (map && typeof map === "object") {
    for (const k of Object.keys(map)) if (k.startsWith("c\n") || k.startsWith("r\n")) next[k] = map[k];
  }
  const floor = floorIn(next, key);
  if (floor !== null && value > floor) next[key] = value;
  return next;
}

const counterKey = (writer, epoch) => "c\n" + writer + "\n" + epoch;
const revKey = t => "r\n" + t.teamId + "\n" + t.leadKeyId + "\n" + t.epoch;
const revShaped = t => !!t && typeof t === "object" && isId(t.teamId) && isId(t.leadKeyId) && isCount(t.epoch) && isCount(t.rev);

/* A counter above the floor kept for that writer and epoch, or replay-counter. */
function counterFresh(counters, writer, epoch, counter) {
  if (!isId(writer) || !isCount(epoch) || !isCount(counter)) return refusal("replay-counter");
  const floor = floorIn(counters, counterKey(writer, epoch));
  return floor !== null && counter > floor ? { ok: true } : refusal("replay-counter");
}

function raiseCounter(counters, writer, epoch, counter) {
  if (!isId(writer) || !isCount(epoch) || !isCount(counter)) return raised(counters, "", 0);
  return raised(counters, counterKey(writer, epoch), counter);
}

/* True when a higher epoch is already kept for this team and lead key. A key that is present refuses even when its
   floor value is not a count, so a damaged record fails closed. Keys that are not this pair's rev floors are ignored. */
function epochAbove(revs, t) {
  if (!revs || typeof revs !== "object") return false;
  const prefix = "r\n" + t.teamId + "\n" + t.leadKeyId + "\n";
  for (const k of Object.keys(revs)) {
    if (!own(revs, k) || k.length <= prefix.length || k.slice(0, prefix.length) !== prefix) continue;
    const rest = k.slice(prefix.length);
    if (!/^[0-9]+$/.test(rest)) continue;
    const ep = Number(rest);
    if (Number.isSafeInteger(ep) && ep > t.epoch) return true;
  }
  return false;
}

/* replay-rev when the file is not shaped, or when an older epoch than one already kept is offered. Otherwise null,
   and the caller applies the floor of this epoch. */
function olderEpoch(revs, t) {
  if (!revShaped(t)) return refusal("replay-rev");
  if (epochAbove(revs, t)) return refusal("replay-rev"); /* plant:epoch-above */
  return null;
}

/* A team file loaded: an older epoch than one already kept is replay-rev whatever its rev, and so is a rev that is
   not above the floor for its team, lead key and epoch. The floor is raised only when the file is taken. */
function revLoad(revs, t) {
  const blocked = olderEpoch(revs, t);
  if (blocked) return blocked;
  const floor = floorIn(revs, revKey(t));
  if (floor === null || t.rev <= floor) return refusal("replay-rev");
  return { ok: true, revs: raised(revs, revKey(t), t.rev) };
}

/* A team file a blob is judged under: at its own epoch's floor or above. A higher epoch kept beside it does not
   change this floor. An older epoch is refused when the file is loaded, not here. */
function revCurrent(revs, t) {
  if (!revShaped(t)) return refusal("replay-rev");
  const floor = floorIn(revs, revKey(t));
  return floor !== null && t.rev >= floor ? { ok: true } : refusal("replay-rev");
}

function checkBlobSize(size) {
  return Number.isSafeInteger(size) && size >= 0 && size <= BLOB_MAX ? { ok: true } : refusal("blob-size");
}

function checkTeamSize(used, size, max) {
  const cap = max === undefined ? TEAM_MAX : max;
  if (![used, size, cap].every(v => Number.isSafeInteger(v) && v >= 0) || used + size > cap) return refusal("team-size");
  return { ok: true, used: used + size };
}

/* `stamps` are one writer's upload times in ms; those in the sliding window count, and the 61st is refused. */
function checkRate(stamps, now) {
  if (!Number.isFinite(now)) return refusal("rate");
  const kept = (Array.isArray(stamps) ? stamps : []).filter(t => Number.isFinite(t) && now - t < RATE_WINDOW_MS);
  if (kept.length >= RATE_MAX) return refusal("rate");
  return { ok: true, stamps: kept.concat([now]) };
}

/* A program's first line for a blob it takes, in the order whose reasons the contract fixes. `relayTeamId`,
   `epoch` and `teamKey` are the pinned team's and its verified team file's, `trust` its signers, `counters`
   the floor map. Success carries the counters to keep; nothing is raised on a refusal. */
function openBlob(input) {
  try { return opened(input || {}); } catch { return refusal("bad-signature"); }
}

function opened(input) {
  const b = input.blob;
  if (!b || typeof b !== "object") return refusal("bad-signature");
  const ct = bytesOf(b.ciphertext);
  if (ct && ct.length > BLOB_MAX) return refusal("blob-size");
  const f = { relayTeamId: input.relayTeamId, epoch: b.epoch, id: b.id, supersedes: b.supersedes == null ? null : b.supersedes,
    writerKeyId: b.writerKeyId, counter: b.counter };
  const nonce = b.nonce, signature = b.signature;
  /* A blob may come without its team, as a fetch hands it; one that names another team fails closed. */
  if (b.relayTeamId != null && b.relayTeamId !== input.relayTeamId) return refusal("bad-signature");
  const aad = aadOf(f);
  const parts = linesOf(ct);
  if (!aad || typeof nonce !== "string" || !HEX24.test(nonce) || typeof signature !== "string" || !HEX128.test(signature))
    return refusal("bad-signature");
  /* NEWER, NOT DAMAGED: only under the pinned leader's own signature is a form this program cannot read a later one. */
  const pinned = input.trust && input.trust.lead;
  const fromLead = !!pinned && pinned.keyId === f.writerKeyId;
  if (!parts) return refusal(fromLead && verifyUpload(pinned.public, aad, ct, signature) ? "newer-form" : "bad-signature");
  const role = writerOf(input.trust, f.writerKeyId);
  if (!role) return refusal("not-roster");
  if (!verifyUpload(role.public, aad, ct, signature)) return refusal("bad-signature");
  if (parts.count && role.role !== "lead") return refusal("bad-signature");
  if (!isCount(input.epoch) || f.epoch !== input.epoch) return refusal("epoch");
  const fresh = counterFresh(input.counters, f.writerKeyId, f.epoch, f.counter);
  if (!fresh.ok) return fresh;
  const key = bytesOf(input.teamKey);
  if (!key || key.length !== KEY_BYTES) return refusal("bad-signature");
  let plain;
  try {
    const d = crypto.createDecipheriv("aes-256-gcm", key, Buffer.from(nonce, "hex"), { authTagLength: TAG_BYTES });
    d.setAAD(aad);
    d.setAuthTag(parts.sealed.subarray(parts.sealed.length - TAG_BYTES));
    plain = Buffer.concat([d.update(parts.sealed.subarray(0, parts.sealed.length - TAG_BYTES)), d.final()]);
  } catch { return refusal("bad-signature"); }
  const doc = unframe(plain);
  if (!doc) return refusal(fromLead && role.role === "lead" ? "newer-form" : "bad-signature");
  const place = placeOf(doc.path, role, doc.kind);
  if (!place.ok) return place;
  const out = { ok: true, kind: doc.kind, path: place.path, writerKeyId: f.writerKeyId, role: role.role, epoch: f.epoch,
    counter: f.counter, id: f.id, supersedes: f.supersedes, counters: raiseCounter(input.counters, f.writerKeyId, f.epoch, f.counter) };
  if (doc.kind === "delete") out.deleted = true;
  else out.body = doc.body;
  return out;
}

const REFUSED_PREFIX = "etiuda-invite-refused\n";
const REFUSED_KIND = "etiuda-invite-refused";

function inviteRefusedSignedBytes(doc) {
  return Buffer.concat([Buffer.from(REFUSED_PREFIX, "utf8"), signedBytes(doc)]);
}

function inviteRefusedGenuine(doc, lead) {
  if (!doc || typeof doc !== "object" || Array.isArray(doc) || !lead) return false;
  if (+doc.format !== 1 || doc.kind !== REFUSED_KIND) return false;
  if (!isId(doc.team) || typeof doc.invitation !== "string" || (!HEX16.test(doc.invitation) && !HEX32.test(doc.invitation))) return false;
  if (!Number.isFinite(doc.t)) return false;
  const sig = doc.sig;
  if (!sig || typeof sig !== "object" || sig.alg !== "Ed25519" || String(sig.keyId || "") !== String(lead.keyId || "")) return false;
  if (typeof sig.value !== "string" || !/^[0-9a-f]{128}$/.test(sig.value)) return false;
  const pubHex = String(lead.public || "");
  if (!/^[0-9a-f]{64}$/.test(pubHex)) return false;
  try {
    const pub = crypto.createPublicKey({ key: Buffer.concat([SPKI_ED25519, Buffer.from(pubHex, "hex")]), format: "der", type: "spki" });
    const bytes = inviteRefusedSignedBytes(doc);
    return crypto.verify(null, bytes, pub, Buffer.from(sig.value, "hex"));
  } catch { return false; }
}

module.exports = {
  BLOB_MAX, TEAM_MAX, RATE_MAX, RATE_WINDOW_MS, PAD_FLOOR, NONCE_BYTES, TAG_BYTES, KEY_BYTES, LINE_TAG_BYTES, AAD_LABEL, UPLOAD_PREFIX,
  TO_PLACE_RE, toPlace, addressedTo,
  REASONS, refusal, isId, isDeskId, aadOf, padStep, frame, unframe, sealLines, linesOf, openLine, uploadBytes, signUpload, verifyUpload, verifySigned, seal, openBlob,
  REFUSED_PREFIX, REFUSED_KIND,
  inviteRefusedSignedBytes, inviteRefusedGenuine,
  AUTHOR_KIND, AUTHOR_REV_JUMP, authorSlot, authorBytes, authorGenuine, authorsOf, authorBox, authorSealKey, authorTeamKey,
  checkPath, writerOf, placeOf, counterFresh, raiseCounter, revLoad, revCurrent, checkBlobSize, checkTeamSize, checkRate,
  HANDOVER_PREFIX, HANDOVER_KIND, HANDOVER_STEPS, canon, signedBytes, handoverSignedBytes, handoverGenuine, handedTo, genuineChain, forkIn,
};
