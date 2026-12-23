"use strict";
/* The relay's team object: every check and every change of state, synchronous over the store its caller passes in
   (get, put, del, list by prefix after a key, and atomic, which keeps a function's writes as one). It holds no team
   key, opens no blob and keeps no path or name: an upload's metadata is taken field by field and the rest dropped. A desk is named
   by its branch id alone; rows an older relay kept under a raw key are renamed once (migrateDeskIds, where its one limit is written:
   blobs sealed under the raw key keep that writer name). */
const crypto = require("node:crypto");
const { Buffer } = require("node:buffer");
const B = require("../shell/relay/blob.cjs");

const CHALLENGE_MS = 5 * 60 * 1000;
const SESSION_MS = 30 * 60 * 1000;
const CALL_SKEW_MS = 5 * 60 * 1000;
/* The longest a delegation may run, from to until: one year, counted as 366 days so that a calendar year with a leap day passes
   (a delegation from the root key to the licence service's key runs one year). */
const DELEGATION_MAX_MS = 366 * 86400000;
const KEEP_MS = 30 * 24 * 60 * 60 * 1000;
/* How long a desk taken off leaves its blobs readable by the lead alone, counted toward nothing, before they are deleted. Only time the
   team can read counts toward it. */
const REMOVED_KEEP_MS = 7 * 24 * 60 * 60 * 1000;
/* What the relay keeps of a desk taken off, its key, its desk id and the instant, goes GONE_KEEP_MS after the removal; while the
   standing door holds licence refs it stays, being what keeps the door shut to the certificates the desk held then.
   A swept team's mark goes SWEPT_KEEP_MS after the sweep (relay/team.cjs). Section 13 of the licence design; decision 50. */
const GONE_KEEP_MS = KEEP_MS;
const SWEPT_KEEP_MS = 365 * 24 * 60 * 60 * 1000;
const GONE_RECHECK_MS = 24 * 60 * 60 * 1000;
/* Spent challenges held at once. 256 is the cap the stored challenges had. A live row is never dropped, because dropping it would let that challenge be used again. Past the cap the hello is refused rate. */
const CHALLENGES_MAX = 256;
/* Spent challenges one holder holds of the cap above: a door request's hellos, or one key's hellos. Past this share that
   hello is refused rate, so no one holder fills the team's. */
const CHALLENGE_SHARE = 64;
const INVITE_UPLOAD_MAX = 64 * 1024;
/* The shortest ciphertext a padded seal can be, and the most live blobs one team may hold. */
const BLOB_MIN = B.PAD_FLOOR + B.TAG_BYTES;
const BLOBS_MAX = 4096;
const SESSIONS_MAX = 1024;
/* Live sessions one holder keeps, a key or an invitation. A new one past this lets that holder's oldest go, and nobody else's. */
const SESSION_SHARE = 16;
const KEYS_MAX = 1000;
/* A person's store holds at most this many computers; past it the relay drops the one least recently seen. */
const STORE_DEVICES_MAX = 64;
const SINCE_MAX = 1000;
/* The most sequence rows one since reads: above every row a team can hold (each row is a live blob's, BLOBS_MAX at most) and a
   page more, so it ends a page early only where the store breaks that bound. */
const SINCE_ROWS_MAX = BLOBS_MAX + SINCE_MAX;
const META_MAX = 4096;
/* After a paid grant's until: working for WORK_AFTER_MS, read-only to READ_AFTER_MS, then swept. A trial's grant (paid false)
   stops the team at its until, and its copy is swept TRIAL_KEEP_MS later. */
const WORK_AFTER_MS = 30 * 24 * 60 * 60 * 1000;
const READ_AFTER_MS = 90 * 24 * 60 * 60 * 1000;
const TRIAL_KEEP_MS = 30 * 24 * 60 * 60 * 1000;
/* A PERSON'S STORE is never swept by the clock (storeLapseOf): the licence service alone knows when its person's time is up, and its
   store-end notice alone ends it. A service that is down, or a notice that is lost, leaves the store kept. */
/* THE STANDING DOOR's own bounds. Anyone can obtain a seat certificate for some licence, so beside the relay's caps the door
   holds: the licence references one team names, a certificate's size before anything reads it, the requests a team holds from
   keys it has not enrolled, those of one person (the licence service's three desks a person), the unsent ones knocked from one address
   (half the hour's DOOR_RATE_MAX, so one network leaves the rest of the hour's knocks room; a request sent up, which the lead is served,
   is not counted by address, so an office behind one address can all wait), the new ones in an hour, and the challenges refused door
   hellos may hold of CHALLENGES_MAX. A certificate runs no longer than the service's PROOF_DAYS. */
const DOOR_REFS_MAX = 4;
const DOOR_CERT_MAX = 4096;
const DOOR_LIVE_MAX = 64;
const DOOR_PER_PERSON = 3;
const DOOR_PER_ADDRESS = 8;
const DOOR_RATE_MAX = 16;
const DOOR_RATE_MS = 60 * 60 * 1000;
/* How long a door request never sent up holds its team's slots (DOOR_LIVE_MAX and the unsent DOOR_RATE_MAX); its person's and its
   address's it holds for DOOR_RATE_MS. A desk sends its request in the channel cycle of its knock, and one whose upload fails asks again
   on its backoff (2 s doubling to 60 s), so five minutes, a challenge's own life, covers a few retries; holding the door shut then takes
   DOOR_RATE_MAX fresh knocks every five minutes, more than a person's three and an address's eight an hour give. */
const DOOR_UNSENT_MS = 5 * 60 * 1000;
const DOOR_TRY_SHARE = 32;
/* A MOVE'S KNOCKS: a knock carrying a move door the service signed for this team (moveWhy) is held apart from every other request, up to
   as many as a team holds desks, and meets neither the hourly rate nor the address's or the team's unsent caps; only the service can make
   one, bound to a current certificate, so a team's members move in minutes and ordinary knocks keep their own caps. */
const DOOR_MOVE_LIVE_MAX = KEYS_MAX;
const CERT_SPAN_MS = 30 * 24 * 60 * 60 * 1000;
/* THE SEATS OF A TEAM WHOSE LICENCE FOLLOWS ENTRA (decision 49, option (b); the window is the certificate's span, which the licence
   service sets): a desk's run-out certificate is refused only once the team holds evidence, newer than its end by at least this
   margin, that the licence service and Microsoft were proving people after it ran out. */
const SEAT_MARGIN_MS = 60 * 60 * 1000;
/* A POOLED DESK's certificate runs a day (a shared or non-persistent machine), so past the
   margin it is still honoured for POOLED_GRACE_MS after its end, but only while the team's newest evidence is SEAT_QUIET_MS old: a
   service that proved anyone recently would have renewed it, so a pooled desk taken over while the service works is cut as any desk. */
const POOLED_GRACE_MS = 72 * 60 * 60 * 1000;
const SEAT_QUIET_MS = 6 * 60 * 60 * 1000;
/* At most a day for a pooled desk's certificate, as the licence service signs it; any other seat's, CERT_SPAN_MS. */
const POOLED_CERT_SPAN_MS = 24 * 60 * 60 * 1000;

const HEX24 = /^[0-9a-f]{24}$/, HEX32 = /^[0-9a-f]{32}$/, HEX64 = /^[0-9a-f]{64}$/, HEX128 = /^[0-9a-f]{128}$/;
/* A key id takes blob.cjs's id shape, so no newline or separator rides in it. A desk id is isDeskId: that shape, and not a
   reserved device name, so the relay does not enrol a desk the program's writerOf would refuse. */
const isId = B.isId;
const SPKI_ED25519 = Buffer.from("302a300506032b6570032100", "hex");
/* The lead's place for what it seals under one invitation's key alone (step 4's joining bootstrap): served in the clear,
   so a desk not joining by that invitation passes over it without trying to open it. */
const INVITE_PLACE = /^invite:[0-9a-f]{32}$/;
/* The one blob an uploaded invitation may fetch. Its id is the invitation's, and no list serves it. */
const ANSWER_PLACE = /^answer:[0-9a-f]{32}$/;
/* An addressed place, to:<desk id> (board 1013): what one enrolled member desk leaves for another on the same team. Listed to the
   addressee's session alone and served to it alone, never to the lead or any other member; the addressee may remove it once read. At
   most ADDRESSED_MAX items wait for one desk, and none is larger than ADDRESSED_BYTES of ciphertext. */
const ADDRESSED_MAX = 50;
const ADDRESSED_BYTES = 64 * 1024;
/* A file of a catalog somebody else than the team's leader writes, in the one slot the leader's permission names (authors). */
const AUTHOR_PLACE = /^author:[0-9a-f]{32}$/;
const AUTHOR_ROWS_MAX = 64, AUTHOR_ENDED_MAX = 512;
/* What the leader passes on to such an author: sealed items, each addressed to one permission's author, bounded as an addressed item is. An answered
   one keeps its answer alone, sealed too. PASSED_ROWS bounds what waits on a team and PASSED_KEPT, apart from it, the answers kept, so answers nobody has
   read take no place from what waits; PASSED_SAID is an answer's length. */
const PASSED_ROWS = 400, PASSED_KEPT = 1000, PASSED_SAID = 256, B64URL = /^[A-Za-z0-9_-]+$/;
const toOf = m => (m && typeof m.place === "string" && m.place.startsWith("to:") && isId(m.place.slice(3)) ? m.place.slice(3) : null);

const is = (re, v) => typeof v === "string" && re.test(v);
const isCount = v => Number.isSafeInteger(v) && v >= 1;
const sha256 = v => crypto.createHash("sha256").update(v).digest("hex");
const pad = n => String(Math.max(0, Math.min(Math.floor(n), Number.MAX_SAFE_INTEGER))).padStart(16, "0");
const expiryKey = (t, id) => "kx:" + pad(t) + ":" + id;
const no = B.refusal;

/* The canonical JSON shell/main.js signs with (canonJson): keys sorted, an undefined value left out. It walks all it is given, and a value
   nested past the stack throws, so it is handed only rows whose every property a shape check has named or canonBytesWithin has measured. */
function canon(v) {
  if (v === null || typeof v !== "object") return JSON.stringify(v);
  if (Array.isArray(v)) return "[" + v.map(canon).join(",") + "]";
  return "{" + Object.keys(v).filter(k => v[k] !== undefined).sort().map(k => JSON.stringify(k) + ":" + canon(v[k])).join(",") + "}";
}

/* The UTF-8 length of canon(v) for a value JSON.parse made, where it is at most `max`, and max + 1 past it, found without writing the
   text: a string is measured by its length before it is quoted, and brackets, commas and colons before what they hold, so no input
   is walked further than `max` bytes of it. */
function canonBytesWithin(v, max) {
  let left = max;
  const spend = n => (left -= n) >= 0;
  const text = s => s.length + 2 <= left && spend(Buffer.byteLength(JSON.stringify(s), "utf8"));
  const walk = x => {
    if (typeof x === "string") return text(x);
    if (x === null || typeof x !== "object") return spend(String(JSON.stringify(x)).length);
    const list = Array.isArray(x), parts = list ? x : Object.keys(x).filter(k => x[k] !== undefined);
    if (!spend(parts.length ? parts.length * (list ? 1 : 2) + 1 : 2)) return false;
    return list ? parts.every(walk) : parts.every(k => text(k) && walk(x[k]));
  };
  return walk(v) ? max - left : max + 1;
}

const createBytes = (rt, keyId, t) => Buffer.from("etiuda-relay-create\n" + rt + "\n" + keyId + "\n" + t, "utf8");
/* A create is signed over the hash of the grant it carries, so a grant lifted from another create does not fit. */
const create2Bytes = (rt, keyId, t, grant) => Buffer.from("etiuda-relay-create-2\n" + rt + "\n" + keyId + "\n" + t + "\n" + sha256(grantBytes(grant)), "utf8");
/* `from` left out when the caller does not pass it, so a list signed without the team file it was read from still matches. */
const devicesBytes = (rt, rev, t, keys, from) => Buffer.from("etiuda-relay-devices\n" + rt + "\n" + rev + "\n" + t + "\n" + canon(keys)
  + (from === undefined ? "" : "\n" + canon({ from })), "utf8");
/* `dropDoor` left out when the caller does not pass it, so earlier signatures still match. */
function invitesBytes(rt, t, add, drop, dropDoor) {
  const o = { add, drop };
  if (dropDoor !== undefined) o.dropDoor = dropDoor;
  return Buffer.from("etiuda-relay-invites\n" + rt + "\n" + t + "\n" + canon(o), "utf8");
}
/* A store's list is also signed by one of the person's computers holding a current store certificate, over the same list and its
   `from` under a line of its own, `from` left out as devicesBytes leaves it, since S alone, which the folder holds, signs the rest. */
const storeDevicesBytes = (rt, rev, t, keys, from) => Buffer.from("etiuda-relay-store-devices\n" + rt + "\n" + rev + "\n" + t + "\n" + canon(keys)
  + (from === undefined ? "" : "\n" + canon({ from })), "utf8");
/* A computer's enrolment in a person's store, signed by S and by the computer's own key over these same bytes; `on` where the person
   turned sync on there, which alone brings back a computer the cap or another computer took off. */
const enrolBytes = (rt, t, key, on) => Buffer.from("etiuda-relay-store-enrol\n" + rt + "\n" + t + "\n" + canon(key) + (on === true ? "\non" : ""), "utf8");
/* A computer leaving a person's store by itself, signed by its own key alone; `rev`, where it names one, the revision of the list it was
   decided on. */
const leaveBytes = (rt, t, keyId, rev) => Buffer.from("etiuda-relay-store-leave\n" + rt + "\n" + t + "\n" + keyId + (rev === undefined ? "" : "\nrev " + rev), "utf8");
/* A computer's word that the relay holds its whole place in a person's store, signed by its own key alone. */
const wholeBytes = (rt, t, keyId) => Buffer.from("etiuda-relay-store-whole\n" + rt + "\n" + t + "\n" + keyId, "utf8");
const helloBytes = (rt, nonce, keyId) => Buffer.from("etiuda-relay-hello\n" + rt + "\n" + nonce + "\n" + keyId + "\n", "utf8");
const LEAD_PREFIX = "etiuda-relay-lead\n";
const leadBytes = (rt, toKeyId, toPub, t) => Buffer.from(LEAD_PREFIX + rt + "\n" + toKeyId + "\n" + toPub + "\n" + t, "utf8");
/* The lead's door: the licence references whose certified desks may ask, signed by the lead. An empty list closes it. */
const doorBytes = (rt, t, refs) => Buffer.from("etiuda-relay-door\n" + rt + "\n" + t + "\n" + canon({ refs }), "utf8");
/* The permissions the lead has given, replacing the last list: each {by, over}, `by` signed by the lead on its own (blob.cjs) and `over`
   the blob of that catalog the team holds now, or null. */
const authorsBytes = (rt, t, authors) => Buffer.from("etiuda-relay-authors\n" + rt + "\n" + t + "\n" + canon({ authors }), "utf8");
/* One item as its author reads it: the lead's own signature over the permission, the item's id and the hash of its sealed bytes, kept and handed on
   with it, so the author's Studio knows the leader's item from one the relay made. */
const passedItemBytes = (rt, offer, id, sha) => Buffer.from("etiuda-relay-passed-item\n" + rt + "\n" + offer + "\n" + id + "\n" + sha, "utf8");
/* The lead's items for authors: `put` each named by its id, its permission's id and the hash of its sealed bytes, `take` the ids taken back. */
const passedBytes = (rt, t, put, take) => Buffer.from("etiuda-relay-passed\n" + rt + "\n" + t + "\n" + canon({ put, take }), "utf8");
/* An author's answer to one, `said` sealed to the lead, signed by the author's key, so the lead's Studio reads it as the author's and not as the relay's word. It names
   the text it answers by its hash, so it never fits another one under the same id. */
const passedAnswerBytes = (rt, offer, id, sha, said) => Buffer.from("etiuda-relay-passed-answer\n" + rt + "\n" + offer + "\n" + id + "\n" + sha + "\n" + said, "utf8");
/* A desk's hello at the door, under a line of its own so that an ordinary hello's signature opens no door. It binds the desk's
   box, which the lead's answer and the request's seal are made with. */
const doorHelloBytes = (rt, nonce, keyId, box) => Buffer.from("etiuda-relay-door-hello\n" + rt + "\n" + nonce + "\n" + keyId + "\n" + box + "\n", "utf8");

/* blob.cjs verifies under the upload prefix alone, so the relay's own four signatures are verified here. */
function verified(pubHex, bytes, sigHex) {
  if (!is(HEX64, pubHex) || !is(HEX128, sigHex)) return false;
  try {
    const key = crypto.createPublicKey({ key: Buffer.concat([SPKI_ED25519, Buffer.from(pubHex, "hex")]), format: "der", type: "spki" });
    return crypto.verify(null, bytes, key, Buffer.from(sigHex, "hex"));
  } catch { return false; }
}

/* A lead's key id may be its public key, or the branch id shell/main.js makes of it (branchIdOf). */
const keyMatches = (id, pub) => is(HEX64, pub) && (id === pub || id === "k-" + sha256(Buffer.from(pub, "hex")).slice(0, 16));
/* ONE SPELLING FOR A DESK: a desk names itself by its branch id alone, checked against the public half it brings, at every entry (the
   devices list, both hellos, the door, an invitation's upload), so every row and comparison inside holds that one form and nothing is
   looked up twice. Shell/main.js and Studio name desks by no other. */
const deskIdOf = pub => "k-" + sha256(Buffer.from(pub, "hex")).slice(0, 16);
const deskKeyMatches = (id, pub) => is(HEX64, pub) && id === deskIdOf(pub);

/* A lead's key id is one of keyMatches's two, or the id Etiuda Studio makes of the key ("studio-" and the first 16 hex of its sha256).
   Only a create takes the Studio form. */
function leadKeyMatches(id, pub) {
  if (keyMatches(id, pub)) return true;
  return is(HEX64, pub) && id === "studio-" + sha256(Buffer.from(pub, "hex")).slice(0, 16); /* plant:lead-studio-id */
}

/* The vendor's root key, public half: the one key a grant, or the delegation a grant names, must trace to. A constant of this
   file and read from no environment. Only a leg hands the relay other roots, through `roots`, and production code never does. */
const ROOT_PUB = "f78558260ad75c094052f936326a63bffb1a581ac8b91d898ae1fd01b61127ee";
const GRANT_KIND = "etiuda-relay-grant", DELEGATION_KIND = "etiuda-delegation";
const GRANT_MAX_MS = 45 * 24 * 60 * 60 * 1000;
/* The licence's privacy clause names every field a grant or store grant may carry, and each beyond the form is read here where a hello
   is decided (Studio's privacy-sends P1r holds the readers): a field added to either list changes that clause. */
const GRANT_FIELDS = ["kind", "format", "lead", "issued", "until", "paid", "sig", "via", "seats", "freed", "licence"];
/* A grant's seats: the licence its desks' certificates must name, and the latest instant the service saw a proof succeed for any person
   of it, no later than the grant's issue; or, as {licence, release: true}, the service's word that a team gated for that licence is
   released. */
const SEATS_FIELDS = ["licence", "live"], RELEASE_FIELDS = ["licence", "release"];
/* `freed`, beside licence and live where present: the pooled desks the service freed within the grace's span, each {key, at}, its key
   and the instant it was freed (at most the grant's issue). A certificate on a named key issued before that instant is refused outright,
   whatever the grace, while a grant names it; one issued at or after it beats the name, so a desk its person comes back to opens.
   At most FREED_MAX, keys distinct, as many as a team holds desks (KEYS_MAX), so a large company's pooled desks,
   each freed every morning, all fit: a thousand entries are about 95 KB, inside JSON_MAX and a stored value's 128 KiB. */
const FREED_MAX = KEYS_MAX;
/* An ordinary licence's freed desks: `freed`, a top-level field only on a grant without seats (seats always mean a seat-counted
   licence), {key, at} as above, newest first, absent when empty. It gates nothing; a certificate on a listed key issued before its
   at is refused (freedBefore). */
/* A PERSON'S STORE: a team whose members are one person's computers, made and renewed by a store grant, which names the
   person's mark where a relay grant names seats. Its sessions ask a store certificate naming the same mark, and the service may end it
   by its notice. A store grant is signed under the delegation's "relay-grant", in its own kind, so neither grant is read as the other.
   THE MARK (`mark`, 64 hex) is the service's keyed hash of the person's seat code under a key only the service holds: the relay only
   keeps and compares it, never sees the code, and refuses a store grant, certificate or notice that carries `code`. */
const STORE_GRANT_KIND = "etiuda-store-grant";
const STORE_GRANT_FIELDS = ["kind", "format", "lead", "mark", "issued", "until", "paid", "sig", "via"];
/* THE STORE CERTIFICATE the service gives the person's signed-in computer at each renewal, under the delegation's "licence": the desk
   key and the person's mark, running a day, so a computer whose sign-in ended stops syncing within the day. */
const STORE_CERT_KIND = "etiuda-store-certificate";
const STORE_CERT_FIELDS = ["kind", "format", "desk", "mark", "issued", "until", "via", "sig"];
const STORE_CERT_SPAN_MS = 24 * 60 * 60 * 1000;
/* THE SERVICE'S NOTICE: one signed route by which the licence service tells the relay something about a
   team, under the delegation's "relay-grant". Each kind names its fields; a kind the relay does not know is refused, never ignored.
   A freed notice names keys the service freed, {key, at} newest first as a grant's freed list, so the team refuses them at once
   without waiting for a lead's Studio to carry a grant; kept apart from any grant's list (freedNotice), so no grant lifts it. An entry's
   `removed`, absent on every other freeing, is the instant its person lost the role or the licence, or left (leadRemoved).
   `back`, absent alike, is the instant the key's person led the team again, on whatever licence it stands now: the role given back, or a sign-in
   after a sign-out. A certificate issued since clears every name of that key as old or older, a grant's too (freedBefore).
   A team-end ends a relay team for every key on it, its lead's included, as a store-end ends a store: its members were moved. */
const NOTICE_KIND = "etiuda-service-notice";
const NOTICE_FIELDS = { "store-end": ["kind", "format", "what", "rt", "mark", "issued", "via", "sig"], "freed": ["kind", "format", "what", "rt", "keys", "issued", "via", "sig"],
  "team-end": ["kind", "format", "what", "rt", "issued", "via", "sig"], "author-end": ["kind", "format", "what", "rt", "id", "issued", "via", "sig"] };
const NOTICE_MAX = 4096;
/* THE MOVE DOOR the licence service hands a desk beside its seat certificate when its team's members are moved to another team leader:
   the door of the team it joins (team, rt, url, keyId, lead, box, as the doors handed beside a certificate), the relay team it leaves
   (`from`), the order (`move`), and whether this desk hands the left team's current edition up (`handUp`). It is bound to the certificate
   it was handed beside (`cert`, that certificate's signature value) and signed by the key that signed that certificate. */
const MOVE_KIND = "etiuda-move-door";
const MOVE_FIELDS = ["kind", "format", "move", "cert", "from", "team", "rt", "url", "keyId", "lead", "box", "handUp", "issued", "sig"];
const MOVE_MAX = 4096;
const MOVE_TEAM_RE = /^t-[0-9a-f]{16}$/;
const MOVE_URL_MAX = 256;
const DELEGATION_FIELDS = ["kind", "format", "key", "may", "from", "until", "sig"];
const SIG_FIELDS = ["alg", "keyId", "value"];
const MAY_MAX = 16;

const plain = v => !!v && typeof v === "object" && !Array.isArray(v);

/* THE OLD RELAY'S ROWS (findings 1 to 3 of the fourth review of 3cc09cb5). 77a902d9 took a desk under its raw public half as
   readily as under its branch id, and stored its rows under whichever its call sent. They are renamed once, on the first wake of a
   team object that holds a team, so every lookup keeps the one spelling and nothing reads both; the mark row says it is done, and
   a sweep's wipe takes the mark with the rest. A raw half is 64 lowercase hex, and where the row's own record carries the public half
   (a dev: or gone: row's pub, a binding's invitation's pub) the two agree; anything else stays where it is, as no row the old relay
   wrote. Where two rows meet under one branch id: a removal beats an enrolment of the same key (the older relay's devices() left
   gone: on the spelling a list dropped and dev: on the one it added; the rule from the fifth review: the removal
   wins, and the lead's next list names the desk again), the later of two removals stands, a row already under the branch id keeps
   its place against a raw one, the newer binding wins as indexBinding keeps it. A session held by a raw half
   is dropped: its desk says hello again under its branch id, and no removal can miss it. The lead's own session keeps its id, raw or
   not. A desk the rename leaves removed loses, in the same step, any door request bound to it and the sessions its own key holds.
   A spent challenge's key (chu:) is left to expire with it. Answers what changed, by family and as counts, with the removed branch
   ids and dropped door requests for the caller's sockets alone.
   THE LIMIT, NOT CLOSED: blob, tomb, held and put rows keep their writer, and the counters and rates keyed by it theirs, because
   the writer's name is inside the upload's signed bytes. So for a desk an older relay stored under its raw key, the blobs it sealed
   before the migration keep the old writer name: after that desk's removal they stay readable by the team, and the desk cannot
   supersede its own old chains (the lead still can). Closing it would mean reading a second spelling in one place, which reopens
   the fault the one-spelling rule ends. */
const MIGRATED = "mig:desk-id";
function migrateDeskIds(store) {
  const n = { dev: 0, gone: 0, bk: 0, inv: 0, dd: 0, devDropped: 0, ses: 0, door: 0, conflicts: 0, ended: 0, removedKeys: [], droppedInvs: [] };
  if (store.get(MIGRATED) !== undefined) return n;
  const team = store.get("team");
  if (team === undefined) return n;
  const leadId = plain(team) && plain(team.lead) ? team.lead.keyId : null;
  const raw = (id, pub) => is(HEX64, id) && (pub === undefined || pub === id);
  const pubOf = v => (plain(v) && typeof v.pub === "string" ? v.pub : null);
  const rank = v => [plain(v) && Number.isSafeInteger(v.ord) ? v.ord : -1, plain(v) && Number.isSafeInteger(v.at) ? v.at : -1];
  const later = (a, b) => { const x = rank(a), y = rank(b); return x[0] !== y[0] ? x[0] > y[0] : x[1] >= y[1]; };
  const removed = new Set(), conflicted = new Set();
  store.atomic(() => {
    for (const [k, v] of store.list("gone:")) {
      const half = k.slice(5);
      if (!pubOf(v) || !raw(half, pubOf(v))) continue;
      const id = deskIdOf(half), cur = store.get("gone:" + id);
      store.put("gone:" + id, cur !== undefined && later(cur, v) ? cur : v);
      store.del(k);
      n.gone++;
      removed.add(id);
      if (store.get("dev:" + id) !== undefined) { store.del("dev:" + id); n.devDropped++; conflicted.add(id); }
    }
    for (const [k, v] of store.list("dev:")) {
      const half = k.slice(4);
      if (!pubOf(v) || !raw(half, pubOf(v))) continue;
      const id = deskIdOf(half);
      store.del(k);
      if (store.get("gone:" + id) !== undefined) { n.devDropped++; conflicted.add(id); removed.add(id); continue; }
      if (store.get("dev:" + id) === undefined) store.put("dev:" + id, v);
      n.dev++;
    }
    for (const [k, v] of store.list("bk:")) {
      const half = k.slice(3), inv = is(HEX32, v) ? store.get("inv:" + v) : undefined;
      if (!pubOf(inv) || !raw(half, pubOf(inv))) continue;
      const id = deskIdOf(half), cur = store.get("bk:" + id), held = is(HEX32, cur) ? store.get("inv:" + cur) : undefined;
      if (!(plain(held) && (held.spentAt || 0) >= (inv.spentAt || 0))) store.put("bk:" + id, v);
      store.del(k);
      n.bk++;
    }
    for (const [k, v] of store.list("inv:")) {
      if (!plain(v) || !raw(v.key, pubOf(v) || undefined)) continue;
      store.put(k, Object.assign({}, v, { key: deskIdOf(v.key) }));
      n.inv++;
    }
    for (const [k, v] of store.list("dd:")) {
      if (!plain(v) || !raw(v.key)) continue;
      store.put(k, Object.assign({}, v, { key: deskIdOf(v.key) }));
      n.dd++;
    }
    for (const [k, s] of store.list("ses:")) {
      if (!plain(s) || s.key === leadId) continue;
      if (raw(s.key) || raw(s.bound)) { store.del(k); n.ses++; }
    }
    /* A desk the rename leaves removed. A door request bound to it is dropped with its binding, its try rows and its sessions: a
       request from before the removal lets no key back in, and only one made after it does. A session held by the
       key itself is marked removed in this same step, as devices() marks a withdrawn key's, so a session the older relay issued under
       the branch id reads nothing more; the caller closes its sockets. An invitation's session stays: a token invitation registered
       after the removal keeps its one upload. */
    for (const id of removed) {
      for (const [k, v] of store.list("inv:")) {
        let drops = false;
        drops = plain(v) && v.door === true && v.key === id; /* plant:migrate-door */
        if (!drops) continue;
        const inv = k.slice(4);
        store.del(k);
        if (store.get("bk:" + id) === inv) store.del("bk:" + id);
        for (const [sk, x] of store.list("ses:")) if (plain(x) && x.inv === inv) { store.del(sk); n.ses++; }
        n.door++;
        n.droppedInvs.push(inv);
      }
    }
    for (const [k, x] of store.list("ses:")) {
      if (!plain(x) || x.removed === true) continue;
      let ends = false;
      ends = !!x.key && removed.has(x.key); /* plant:migrate-ends */
      /* An invitation's session bound to a key left removed, as devices() marks one on a withdrawal, where the invitation was
         registered before the removal; one registered after keeps its one upload. */
      const inv = !x.key && x.inv ? store.get("inv:" + x.inv) : undefined;
      const bound = inv ? x.bound || inv.key : null, gone = bound && removed.has(bound) ? store.get("gone:" + bound) : undefined;
      /* registeredAfter's test, which lives inside createCore. */
      const after = !!gone && [inv.ord, gone.ord].every(Number.isSafeInteger) && inv.ord > gone.ord;
      let endsBound = false;
      endsBound = !!gone && !after; /* plant:migrate-ends-bound */
      if (ends || endsBound) { store.put(k, Object.assign({}, x, { removed: true })); n.ended++; }
    }
    store.put(MIGRATED, 1);
  });
  n.conflicts = conflicted.size;
  n.removedKeys = [...removed];
  return n;
}
const only = (o, names) => Object.keys(o).every(k => names.indexOf(k) > -1);
const exactly = (o, names) => only(o, names) && names.every(k => Object.prototype.hasOwnProperty.call(o, k));
const sigShaped = s => plain(s) && exactly(s, SIG_FIELDS) && s.alg === "ed25519" && isId(s.keyId) && is(HEX128, s.value);

/* A document without its signature's value: what its signer signed, after the label of its own domain. */
function unsigned(doc) {
  if (!plain(doc)) return doc;
  const out = Object.assign({}, doc);
  if (plain(doc.sig)) { out.sig = Object.assign({}, doc.sig); delete out.sig.value; }
  return out;
}
const isStoreGrant = g => plain(g) && g.kind === STORE_GRANT_KIND;
function grantBytes(grant) {
  if (isStoreGrant(grant)) return Buffer.from(STORE_GRANT_KIND + "\n" + canon(unsigned(grant)), "utf8");
  return Buffer.from(GRANT_KIND + "\n" + canon(unsigned(grant)), "utf8");
}
function delegationBytes(d) { return Buffer.from(DELEGATION_KIND + "\n" + canon(unsigned(d)), "utf8"); }

/* The delegation a grant names, judged against that grant: its kind and shape, then what it lets its key do and when, and the
   root's signature last. A reason is a short word for a leg to read; the relay answers every one of them bad-grant. */
function delegationWhy(d, grant, roots) {
  if (!plain(d)) return "via-shape";
  if (d.kind !== DELEGATION_KIND) return "via-kind"; /* plant:via-kind */
  if (d.format !== 1) return "via-shape";
  if (!exactly(d, DELEGATION_FIELDS) || !plain(d.key) || !exactly(d.key, ["id", "pub"]) || !isId(d.key.id) || !is(HEX64, d.key.pub)
    || !Array.isArray(d.may) || d.may.length < 1 || d.may.length > MAY_MAX || !d.may.every(m => typeof m === "string")
    || !Number.isSafeInteger(d.from) || !Number.isSafeInteger(d.until) || !sigShaped(d.sig)) return "via-shape";
  if (d.may.indexOf("relay-grant") < 0) return "via-may"; /* plant:grant-may */
  if (!(d.from <= grant.issued && grant.until <= d.until)) return "via-window"; /* plant:grant-window */
  if (d.until - d.from > DELEGATION_MAX_MS) return "via-span"; /* plant:via-span */
  if (!roots.some(root => verified(root, delegationBytes(d), d.sig.value))) return "via-signature"; /* plant:via-sig */
  return null;
}

/* Why a grant does not hold for this lead at this instant, or null where it does. Every check of kind, shape, window and bound
   comes before the signature, and a document of another kind is refused by its kind alone. */
function grantWhy(grant, leadPub, now, roots, revoked) {
  const rs = roots === undefined ? [ROOT_PUB] : roots;
  if (!Array.isArray(rs) || rs.length < 1 || !rs.every(r => is(HEX64, r)) || !Number.isSafeInteger(now) || !is(HEX64, leadPub)) return "setup";
  if (!plain(grant)) return "shape";
  if (grant.kind !== GRANT_KIND && grant.kind !== STORE_GRANT_KIND) return "kind"; /* plant:grant-kind */
  if (grant.format !== 1) return "shape"; /* plant:grant-format */
  if (!only(grant, isStoreGrant(grant) ? STORE_GRANT_FIELDS : GRANT_FIELDS)) return "fields"; /* plant:grant-fields */
  if (isStoreGrant(grant) && !is(HEX64, grant.mark)) return "shape"; /* plant:store-grant-code */
  if (!is(HEX64, grant.lead) || !Number.isSafeInteger(grant.issued) || !Number.isSafeInteger(grant.until) || !sigShaped(grant.sig)) return "shape";
  if (typeof grant.paid !== "boolean") return "shape"; /* plant:grant-paid */
  if (grant.seats !== undefined && !seatsShaped(grant.seats, grant.issued)) return "shape"; /* plant:grant-seats */
  if (grant.freed !== undefined && (grant.seats !== undefined || !freedShaped(grant.freed, grant.issued))) return "shape"; /* plant:grant-freed-top */
  if (grant.licence !== undefined && (grant.seats !== undefined || !is(HEX32, grant.licence))) return "shape"; /* plant:grant-licence */
  if (grant.lead !== leadPub) return "lead"; /* plant:grant-lead */
  if (grant.until <= grant.issued || grant.until - grant.issued > GRANT_MAX_MS) return "span"; /* plant:grant-span */
  if (grant.issued > now + CALL_SKEW_MS) return "future"; /* plant:grant-future */
  if (now >= grant.until) return "ended"; /* plant:grant-ended */
  let signers = rs;
  if (grant.via !== undefined) {
    const why = delegationWhy(grant.via, grant, rs);
    if (why !== null) return why;
    if (grant.sig.keyId !== grant.via.key.id) return "via-key";
    signers = [grant.via.key.pub];
  }
  if (!signers.some(pub => verified(pub, grantBytes(grant), grant.sig.value))) return "signature"; /* plant:grant-sig */
  /* A grant the root itself signed is never refused by the revoked list. A delegated grant is, once its signature holds,
     where the service key that signed it is on the list. */
  if (grant.via === undefined) return null; /* plant:revoked-root */
  if (Array.isArray(revoked) && revoked.indexOf(grant.via.key.pub) > -1) return "revoked"; /* plant:revoked-grant */
  return null;
}
const grantOk = (grant, leadPub, now, roots, revoked) => grantWhy(grant, leadPub, now, roots, revoked) === null;
/* `marked`, a notice's list: an entry may carry `removed` or `back`, never both, an instant no later than its `at`. */
function freedShaped(list, issued, marked) {
  const markOk = (f, m) => marked === true && exactly(f, ["key", "at", m]) && Number.isSafeInteger(f[m]) && f[m] > 0 && f[m] <= f.at;
  const entryOk = f => plain(f) && (exactly(f, ["key", "at"]) || markOk(f, "removed") || markOk(f, "back")) && is(HEX64, f.key)
    && Number.isSafeInteger(f.at) && f.at >= 0 && f.at <= issued;
  return Array.isArray(list) && list.length >= 1 && list.length <= FREED_MAX && list.every(entryOk) && new Set(list.map(f => f.key)).size === list.length
    && list.every((f, i) => i === 0 || f.at <= list[i - 1].at);
}
function seatsShaped(s, issued) {
  if (plain(s) && exactly(s, RELEASE_FIELDS)) return is(HEX32, s.licence) && s.release === true;
  const listed = !!s && Array.isArray(s.freed);
  let freedOk = !!s && s.freed === undefined || listed;
  const entryOk = f => plain(f) && exactly(f, ["key", "at"]) && is(HEX64, f.key) && Number.isSafeInteger(f.at) && f.at >= 0 && f.at <= issued;
  freedOk = !!s && (s.freed === undefined || (listed && s.freed.length >= 1 && s.freed.length <= FREED_MAX && s.freed.every(entryOk) && new Set(s.freed.map(f => f.key)).size === s.freed.length)); /* plant:grant-freed-shape */
  return plain(s) && exactly(s, s.freed === undefined ? SEATS_FIELDS : SEATS_FIELDS.concat(["freed"])) && !!freedOk && is(HEX32, s.licence)
    && Number.isSafeInteger(s.live) && s.live >= 0 && s.live <= issued;
}

/* THE SEAT CERTIFICATE the licence service gives a signed-in desk, as the door reads it: what Etiuda Studio's
   src/desk-seat.mjs checkSeat takes, judged here too so that the door is no open mailbox. It names pseudonyms only: the person's
   `mark` (64 hex, the service's keyed hash of their seat code), never the code; a certificate carrying `code` is refused. */
const CERT_KIND = "etiuda-seat-certificate";
const CERT_FIELDS = ["kind", "format", "licence", "desk", "person", "mark", "issued", "until", "via", "sig"];
/* The bytes the service signs, restated from its seatCertBytes: the kind's line, then format, licence, desk, person, mark,
   issued, until and the signing key's id, one a line. A change there is a change here, or no certificate opens the door. */
/* A CERTIFICATE'S MARKS, the one place they are named: each a field present only as true and signed as its line after the key id, in
   this order, as the service's seatCertBytes signs them; without any the bytes are as before. `strict` says whether certWhy (the door
   and the strict arm) takes the mark; the ordinary arm takes every mark here. A new mark is a row.
   `lead` marks a lead seat's certificate, the one kind the relay takes wherever it asks a lead's (leadMarked); taken elsewhere as any. */
const CERT_MARKS = [
  { field: "pooled", line: "pooled", strict: true },
  { field: "deskOnly", line: "desk-only", strict: false },
  { field: "lead", line: "lead", strict: true },
];
/* A FURTHER FIELD, one this relay does not know, is ignored, and the signature still covers it: certBytes signs each after the marks
   as its name, "=" and its value's canonical JSON, one a line in name order, so a certificate with none has the bytes it always had.
   The trap: a field that RESTRICTS what the holder may do must never be ignored by an older build, so the service names any such
   field in `must`, signed like any other, and a certificate whose `must` names a field this relay does not understand is refused. No
   `must` requires nothing. */
const CERT_MORE_NAME = /^[A-Za-z][A-Za-z0-9]{0,31}$/;
const CERT_MUST_MAX = 16;
const certMore = c => Object.keys(c).filter(k => CERT_FIELDS.indexOf(k) < 0 && !CERT_MARKS.some(m => m.field === k)).sort();
const certUnderstood = k => CERT_FIELDS.indexOf(k) > -1 || k === "must" || CERT_MARKS.some(m => m.field === k);
/* Whether a certificate carries the signed lead seat's mark; certWhy still judges it. A certificate without it is a desk's, and is no
   lead's here. */
const leadMarked = c => plain(c) && c.lead === true;
function certBytes(c) {
  const lines = [c.format, c.licence, c.desk, c.person, c.mark, c.issued, c.until, c.sig.keyId];
  for (const m of CERT_MARKS) if (c[m.field] === true) lines.push(m.line);
  for (const k of certMore(c)) lines.push(k + "=" + canon(c[k])); /* plant:cert-more-bytes */
  return Buffer.from(CERT_KIND + "\n" + lines.map(String).join("\n"), "utf8");
}
const utcDay = ms => (Number.isSafeInteger(ms) && Math.abs(ms) <= 8.64e15 ? new Date(ms).toISOString().slice(0, 10) : null);

/* The delegation a certificate names: one that may sign "licence", its span within a year, the certificate's issued day inside
   the UTC days of its from and until (Studio's rule for a licence, so a certificate Studio takes the door takes), and a root's
   signature last. */
function certViaWhy(d, issued, roots) {
  if (!plain(d) || d.kind !== DELEGATION_KIND || d.format !== 1 || !exactly(d, DELEGATION_FIELDS) || !plain(d.key) || !exactly(d.key, ["id", "pub"])
    || !isId(d.key.id) || !is(HEX64, d.key.pub) || !Array.isArray(d.may) || d.may.length < 1 || d.may.length > MAY_MAX
    || !d.may.every(m => typeof m === "string") || !Number.isSafeInteger(d.from) || !Number.isSafeInteger(d.until) || d.until <= d.from
    || !sigShaped(d.sig)) return "via-shape";
  if (d.may.indexOf("licence") < 0) return "via-may"; /* plant:cert-may */
  if (d.until - d.from > DELEGATION_MAX_MS) return "via-span";
  const day = utcDay(issued), first = utcDay(d.from), last = utcDay(d.until);
  if (!day || !first || !last || !(first <= day && day <= last)) return "via-window"; /* plant:cert-window */
  if (!roots.some(root => verified(root, delegationBytes(d), d.sig.value))) return "via-signature"; /* plant:cert-root */
  return null;
}

/* Why a certificate does not open a door naming licence references `refs` for the desk key `deskPub` at `now`, or null where it
   does. Its size is measured before anything walks it, every check of shape, key, licence and time comes before a signature, and
   a revoked service key is refused once its signature holds. The door answers every reason alike. `runOut` true leaves a certificate
   whose until has passed to its caller, for a team's seats (seatGate). */
function certWhy(cert, deskPub, refs, now, roots, revoked, runOut) {
  const rs = roots === undefined ? [ROOT_PUB] : roots;
  if (!Array.isArray(rs) || rs.length < 1 || !rs.every(r => is(HEX64, r)) || !Number.isSafeInteger(now) || !is(HEX64, deskPub)) return "setup";
  if (!Array.isArray(refs) || refs.length < 1) return "door";
  return certJudged(cert, deskPub, licence => refs.indexOf(licence) > -1, m => m.strict, now, rs, revoked, runOut === true);
}

/* THE ORDINARY ARM's judgement of a desk key's certificate, apart from certWhy so that no argument the door passes can mean "any
   licence": every check certWhy makes but the licence, a desk-only certificate taken, and an ended one refused. */
function seatCertWhy(cert, deskPub, now, roots, revoked, licence) {
  const rs = roots === undefined ? [ROOT_PUB] : roots;
  if (!Array.isArray(rs) || rs.length < 1 || !rs.every(r => is(HEX64, r)) || !Number.isSafeInteger(now) || !is(HEX64, deskPub)) return "setup";
  let runOut = true;
  runOut = false; /* plant:seat-ordinary-ended */
  const takes = is(HEX32, licence) ? l => l === licence : () => true;
  const marks = is(HEX32, licence) ? m => m.strict : () => true;
  return certJudged(cert, deskPub, takes, marks, now, rs, revoked, runOut);
}

/* The body certWhy and seatCertWhy share, past their setup: `takes(licence)` whether the caller takes that licence, `marks(mark)` whether
   it takes that row of CERT_MARKS at all. */
function certJudged(cert, deskPub, takes, marks, now, rs, revoked, runOut) {
  if (!plain(cert) || canonBytesWithin(cert, DOOR_CERT_MAX) > DOOR_CERT_MAX) return "size"; /* plant:cert-size */
  if (cert.kind !== CERT_KIND) return "kind";
  const has = k => Object.prototype.hasOwnProperty.call(cert, k);
  const marksOk = CERT_MARKS.every(m => !has(m.field) || (marks(m) && cert[m.field] === true));
  const must = has("must") ? cert.must : [];
  const mustShaped = Array.isArray(must) && must.length <= CERT_MUST_MAX && must.every(k => typeof k === "string") && new Set(must).size === must.length;
  if (!CERT_FIELDS.every(has) || !marksOk || !certMore(cert).every(k => is(CERT_MORE_NAME, k)) /* plant:cert-more-ignored */
    || !mustShaped || cert.format !== 1 || !is(HEX32, cert.licence) || !is(HEX64, cert.desk) || !is(HEX64, cert.person)
    || !is(HEX64, cert.mark) || has("code") || !Number.isSafeInteger(cert.issued) || !Number.isSafeInteger(cert.until) || cert.issued <= 0
    || cert.until <= cert.issued || !plain(cert.sig) || !exactly(cert.sig, SIG_FIELDS) || cert.sig.alg !== "Ed25519" || !isId(cert.sig.keyId)
    || !is(HEX128, cert.sig.value)) return "shape";
  if (cert.until - cert.issued > CERT_SPAN_MS) return "span"; /* plant:cert-span */
  if (cert.pooled === true && cert.until - cert.issued > POOLED_CERT_SPAN_MS) return "span"; /* plant:cert-pooled-span */
  if (cert.desk !== deskPub) return "desk"; /* plant:cert-desk */
  if (!takes(cert.licence)) return "licence"; /* plant:cert-licence */
  if (cert.issued > now + CALL_SKEW_MS) return "future"; /* plant:cert-future */
  if (now >= cert.until && runOut !== true) return "ended"; /* plant:cert-ended */
  const via = certViaWhy(cert.via, cert.issued, rs);
  if (via !== null) return via;
  if (cert.sig.keyId !== cert.via.key.id) return "via-key"; /* plant:cert-via-key */
  if (!verified(cert.via.key.pub, certBytes(cert), cert.sig.value)) return "signature"; /* plant:cert-sig */
  if (Array.isArray(revoked) && revoked.indexOf(cert.via.key.pub) > -1) return "revoked"; /* plant:cert-revoked */
  if (!must.every(certUnderstood)) return "must"; /* plant:cert-must */
  return null;
}

/* The bytes the service signs for a store certificate: the kind's line, then format, desk, mark, issued, until and the key's id. */
function storeCertBytes(c) {
  return Buffer.from(STORE_CERT_KIND + "\n" + [c.format, c.desk, c.mark, c.issued, c.until, c.sig.keyId].map(String).join("\n"), "utf8");
}
/* Why a store certificate does not open a session for desk key `deskPub` at `now`, or null: certWhy's order, with no run-out grace. */
function storeCertWhy(cert, deskPub, now, roots, revoked) {
  const rs = roots === undefined ? [ROOT_PUB] : roots;
  if (!Array.isArray(rs) || rs.length < 1 || !rs.every(r => is(HEX64, r)) || !Number.isSafeInteger(now) || !is(HEX64, deskPub)) return "setup";
  if (!plain(cert) || canonBytesWithin(cert, DOOR_CERT_MAX) > DOOR_CERT_MAX) return "size";
  if (cert.kind !== STORE_CERT_KIND) return "kind"; /* plant:store-cert-kind */
  if (!exactly(cert, STORE_CERT_FIELDS) || cert.format !== 1 || !is(HEX64, cert.desk) || !is(HEX64, cert.mark) || !Number.isSafeInteger(cert.issued)
    || !Number.isSafeInteger(cert.until) || cert.issued <= 0 || cert.until <= cert.issued || !plain(cert.sig) || !exactly(cert.sig, SIG_FIELDS)
    || cert.sig.alg !== "Ed25519" || !isId(cert.sig.keyId) || !is(HEX128, cert.sig.value)) return "shape";
  if (cert.until - cert.issued > STORE_CERT_SPAN_MS) return "span"; /* plant:store-cert-span */
  if (cert.desk !== deskPub) return "desk"; /* plant:store-cert-desk */
  if (cert.issued > now + CALL_SKEW_MS) return "future";
  if (now >= cert.until) return "ended"; /* plant:store-cert-ended */
  const via = certViaWhy(cert.via, cert.issued, rs);
  if (via !== null) return via;
  if (cert.sig.keyId !== cert.via.key.id) return "via-key";
  if (!verified(cert.via.key.pub, storeCertBytes(cert), cert.sig.value)) return "signature"; /* plant:store-cert-sig */
  if (Array.isArray(revoked) && revoked.indexOf(cert.via.key.pub) > -1) return "revoked"; /* plant:store-cert-revoked */
  return null;
}
function noticeBytes(n) { return Buffer.from(NOTICE_KIND + "\n" + canon(unsigned(n)), "utf8"); }
/* Why a notice for team `rt` does not hold at `now`, or null: its size and shape, its kind, a kind of notice the relay knows, the path's
   team, its freshness, then its delegation, signer, signature and the revoked list, as a grant's. */
function noticeWhy(n, rt, now, roots, revoked) {
  const rs = roots === undefined ? [ROOT_PUB] : roots;
  if (!Array.isArray(rs) || rs.length < 1 || !rs.every(r => is(HEX64, r)) || !Number.isSafeInteger(now)) return "setup";
  if (!plain(n) || canonBytesWithin(n, NOTICE_MAX) > NOTICE_MAX) return "size";
  if (n.kind !== NOTICE_KIND) return "kind"; /* plant:notice-kind */
  const fields = typeof n.what === "string" && Object.prototype.hasOwnProperty.call(NOTICE_FIELDS, n.what) ? NOTICE_FIELDS[n.what] : null;
  if (!fields) return "what"; /* plant:notice-what */
  if (!exactly(n, fields) || n.format !== 1 || !is(HEX32, n.rt) || !Number.isSafeInteger(n.issued) || !sigShaped(n.sig)) return "shape";
  if (n.what === "store-end" && !is(HEX64, n.mark)) return "shape";
  if (n.what === "author-end" && !is(HEX32, n.id)) return "shape";
  if (n.what === "freed" && !freedShaped(n.keys, n.issued, true)) return "shape"; /* plant:notice-freed-shape */
  if (n.rt !== rt) return "rt"; /* plant:notice-rt */
  if (!isFresh(n.issued, now)) return "stale"; /* plant:notice-fresh */
  const via = delegationWhy(n.via, { issued: n.issued, until: n.issued + 1 }, rs);
  if (via !== null) return via; /* plant:notice-via */
  if (n.sig.keyId !== n.via.key.id) return "via-key";
  if (!verified(n.via.key.pub, noticeBytes(n), n.sig.value)) return "signature"; /* plant:notice-sig */
  if (Array.isArray(revoked) && revoked.indexOf(n.via.key.pub) > -1) return "revoked"; /* plant:notice-revoked */
  return null;
}
function moveBytes(m) { return Buffer.from(MOVE_KIND + "\n" + canon(unsigned(m)), "utf8"); }
/* Why a move door does not hold beside certificate `cert` for relay team `rt` (undefined: any), or null: its size and shape, the lead's
   canonical key id, a team left other than the one joined, the team, the binding to `cert`, then the signature of the key that signed
   `cert`. The certificate itself is judged by the caller, by certWhy at a door and as the desk takes a seat. */
function moveWhy(m, cert, rt) {
  if (!plain(m) || canonBytesWithin(m, MOVE_MAX) > MOVE_MAX) return "size";
  if (m.kind !== MOVE_KIND) return "kind"; /* plant:move-kind */
  if (!exactly(m, MOVE_FIELDS) || m.format !== 1 || !is(HEX32, m.move) || !is(HEX128, m.cert) || !is(HEX32, m.from) || !is(MOVE_TEAM_RE, m.team)
    || !is(HEX32, m.rt) || typeof m.url !== "string" || m.url.length > MOVE_URL_MAX || !is(HEX64, m.lead) || !is(HEX64, m.box)
    || typeof m.handUp !== "boolean" || !Number.isSafeInteger(m.issued) || !sigShaped(m.sig)) return "shape";
  if (m.keyId !== "studio-" + sha256(Buffer.from(m.lead, "hex")).slice(0, 16)) return "key-id"; /* plant:move-key-id */
  if (m.from === m.rt) return "from"; /* plant:move-from */
  if (rt !== undefined && m.rt !== rt) return "rt"; /* plant:move-rt */
  const via = plain(cert) && plain(cert.via) && plain(cert.via.key) ? cert.via.key : null;
  if (!via || !plain(cert.sig) || m.cert !== cert.sig.value) return "cert"; /* plant:move-cert */
  if (m.sig.keyId !== via.id) return "via-key"; /* plant:move-via-key */
  if (!verified(via.pub, moveBytes(m), m.sig.value)) return "signature"; /* plant:move-sig */
  return null;
}

/* A create's judgement that waits on no team and no store, so the Worker runs it before any object wakes and the object runs
   it again: its shape, its grant for its lead, and the lead's signature over the create and that grant's hash. */
function judgeCreate(rt, body, now, roots, revoked) {
  const b = plain(body) ? body : {}, lead = plain(b.lead) ? b.lead : {};
  if (!is(HEX32, rt) || b.rt !== rt || !isId(lead.keyId) || !is(HEX64, lead.pub) || !Number.isSafeInteger(b.t)) return no("bad-signature");
  /* The lead's key id comes from its key, as every other key id here does; a grant names the key alone, so nothing else binds the id. */
  if (!leadKeyMatches(lead.keyId, lead.pub)) return no("bad-signature"); /* plant:create-keyid */
  const why = grantWhy(b.grant, lead.pub, now, roots, revoked);
  if (why === "revoked") return no("revoked"); /* plant:create-revoked */
  if (why !== null) return no("bad-grant"); /* plant:create-grant */
  if (!verified(lead.pub, create2Bytes(rt, lead.keyId, b.t, b.grant), b.sig)) return no("bad-signature"); /* plant:create-sig */
  return { ok: true };
}

/* A lead move's pre-judgement before the object wakes: its shape, its grant for the new lead, and the new lead's id shape.
   The signature is verified under the old lead's key once the object wakes. */
function judgeLead(rt, body, now, roots, revoked) {
  const b = plain(body) ? body : {}, to = plain(b.to) ? b.to : {};
  if (!is(HEX32, rt) || !isId(to.keyId) || !is(HEX64, to.pub) || !Number.isSafeInteger(b.t) || !is(HEX128, b.sig)) return no("bad-signature");
  if (!leadKeyMatches(to.keyId, to.pub)) return no("bad-signature"); /* plant:lead-match */
  const why = grantWhy(b.grant, to.pub, now, roots, revoked);
  if (why === "revoked") return no("revoked"); /* plant:lead-revoked */
  if (why !== null) return no("bad-grant"); /* plant:lead-grant */
  return { ok: true };
}

/* The end of the latest paid grant a team holds, or null: its paidUntil where a later unpaid grant set until past it, else its
   until where paid. */
function paidEnd(team) {
  if (!team || !Number.isSafeInteger(team.until)) return null;
  if (Number.isSafeInteger(team.paidUntil)) return team.paidUntil;
  return team.paid === true ? team.until : null;
}
const RANK = { working: 3, "read-only": 2, lapsed: 1, gone: 0 };

/* Where a team stands by its grants at `now`: working, read-only (reads alone), lapsed (renewal alone) or gone (to be swept). Two
   schedules, and the team stands where the better of them puts it: the latest grant's (working to its until, lapsed 30 days more)
   and the latest paid grant's (working 30 days past its end, read-only to 90). Told with the instants the computers are told: the
   latest until, the start of read-only (null where none lies ahead of the working time) and the sweep (null for a person's store). A team row without a safe
   until has nothing to count from: it reads as lapsed and is never swept by the clock. */
function lapseOf(team, now) {
  if (!team || !Number.isSafeInteger(team.until)) return { state: "lapsed", until: null, readOnly: null, swept: null };
  if (storeRow(team)) return storeLapseOf(team, now); /* plant:store-schedule */
  const u = team.until;
  let p = u;
  p = paidEnd(team); /* plant:lapse-trial */
  const trial = now < u ? "working" : now < u + TRIAL_KEEP_MS ? "lapsed" : "gone";
  const paid = p === null ? "gone" : now < p + WORK_AFTER_MS ? "working" : now < p + READ_AFTER_MS ? "read-only" : "gone";
  const workEnd = p === null ? u : Math.max(u, p + WORK_AFTER_MS);
  const readOnly = p !== null && p + READ_AFTER_MS > workEnd ? workEnd : null;
  const swept = p === null ? u + TRIAL_KEEP_MS : Math.max(u + TRIAL_KEEP_MS, p + READ_AFTER_MS);
  return { state: RANK[paid] >= RANK[trial] ? paid : trial, until: u, readOnly, swept };
}
/* A person's store: working to its last grant's end, then renewal alone for as long as it stands, with no instant of a sweep. */
const storeRow = team => !!team && typeof team.store === "string" && Number.isSafeInteger(team.until);
const storeLapseOf = (team, now) => ({ state: now < team.until ? "working" : "lapsed", until: team.until, readOnly: null, swept: null });
/* Two fields a store's row may still hold from a sweep once counted from its last grant: read by nothing, dropped at the next grant taken. */
const STORE_COUNTED = ["storeIssued", "storePaid"];
/* The instant a team turns lapsed, or null where it goes from read-only or working straight to gone. */
function lapsedFrom(team) {
  if (storeRow(team)) return team.until;
  const l = lapseOf(team, 0);
  if (l.until === null) return null;
  const p = paidEnd(team), from = p === null ? l.until : Math.max(l.until, p + READ_AFTER_MS);
  return from < l.until + TRIAL_KEEP_MS ? from : null;
}

/* The first instant a team row refuses reads: lapsed, or gone with no lapse before it. A row with nothing to count from always refuses. */
function readsEnd(team) {
  const l = lapseOf(team, 0);
  if (l.until === null) return -Infinity;
  const from = lapsedFrom(team);
  return from !== null ? from : l.swept;
}

/* What a team keeps from a grant: until, the latest end of any grant; paid, whether that end is a paid grant's; and paidUntil, the
   latest paid end, kept apart only where a later unpaid grant has set until past it, so an unpaid grant extends a paid team's lapse
   and never shortens it. One rule for a repeat create and a renewal. */
function keptGrant(team, grant) {
  const was = team && Number.isSafeInteger(team.until) ? team.until : null;
  let until = grant.until;
  if (was !== null && was >= until) until = was; /* plant:until-later */
  let paidUntil = null;
  paidUntil = paidEnd(team); /* plant:paid-kept */
  /* A paid grant ending at or after the paid end the team holds becomes it. */
  if (grant.paid === true && (paidUntil === null || grant.until >= paidUntil)) paidUntil = grant.until; /* plant:until-equal-paid */
  const out = { until, paid: paidUntil === until };
  if (paidUntil !== null && paidUntil < until) out.paidUntil = paidUntil;
  return out;
}

/* The freshness rule of a call's t against the relay's clock, the one the object applies to every signed call and the Worker
   applies to a create before it wakes an object. */
const isFresh = (t, now) => Math.abs(now - t) <= CALL_SKEW_MS;

/* The revoked service keys' list, the same document the licence side reads: kind, format, serial, keys and sig, signed by a
   root the relay already trusts, over the kind's line, the serial and the keys joined. A list that does not verify is no list.
   The last accepted list is kept. A later one replaces it only when it verifies, its serial is higher and it still names every
   kept key. Anything else is ignored and the kept list stays. With nothing kept and nothing valid, no key is revoked. */
const REVOKED_TEXT_MAX = 65536;
const REVOKED_MAX = 256;
const REVOCATIONS_KIND = "etiuda-revocations";
const REVOCATION_FIELDS = ["kind", "format", "serial", "keys", "sig"];
function revocationBytes(r) {
  return Buffer.from(REVOCATIONS_KIND + "\n" + r.serial + "\n" + r.keys.join(","), "utf8");
}
function revocationsShaped(r) {
  if (!plain(r) || r.kind !== REVOCATIONS_KIND || r.format !== 1 || !exactly(r, REVOCATION_FIELDS)) return false;
  if (!Number.isSafeInteger(r.serial) || r.serial < 1 || !Array.isArray(r.keys) || r.keys.length > REVOKED_MAX) return false;
  if (!r.keys.every((k, i) => /^[0-9a-f]{64}$/.test(String(k)) && (i === 0 || r.keys[i - 1] < k))) return false;
  return plain(r.sig) && exactly(r.sig, ["alg", "keyId", "value"]) && r.sig.alg === "ed25519"
    && typeof r.sig.keyId === "string" && /^[0-9a-f]{128}$/.test(String(r.sig.value));
}
function revocationsHold(doc, roots) {
  if (!revocationsShaped(doc) || !Array.isArray(roots)) return false;
  return roots.some(root => verified(root, revocationBytes(doc), doc.sig.value));
}
function revokedKeysOf(text, roots) {
  if (typeof text !== "string") return []; /* plant:revoked-unset */
  if (text.length === 0 || text.length > REVOKED_TEXT_MAX) return [];
  let doc = null;
  try { doc = JSON.parse(text); } catch { return []; }
  if (!revocationsHold(doc, roots)) return []; /* plant:revoked-list */
  return doc.keys.slice();
}
/* A verified list, or why the text is not one. `none` is no document. `unsigned` is a document whose signature does not hold. */
function classifyRevocations(text, roots) {
  if (typeof text !== "string" || text.length === 0 || text.length > REVOKED_TEXT_MAX) return { offered: null, why: "none" };
  let doc = null;
  try { doc = JSON.parse(text); } catch { return { offered: null, why: "none" }; }
  if (!revocationsHold(doc, roots)) return { offered: null, why: "unsigned" };
  return { offered: { serial: doc.serial, keys: doc.keys.slice() }, why: null };
}
function keptRevocations(store) {
  const row = store && typeof store.get === "function" ? store.get("revoked") : undefined;
  if (!row || typeof row !== "object" || Array.isArray(row) || !Number.isSafeInteger(row.serial) || !Array.isArray(row.keys)) return null;
  return { serial: row.serial, keys: row.keys.slice() };
}
/* Whether `next` may replace `kept`. `next` null is no list. The same list again is not a change. */
function laterList(kept, next) {
  if (!next) return { take: false, why: "none" };
  if (!kept) return { take: true, why: null };
  if (next.serial === kept.serial && next.keys.join(",") === kept.keys.join(",")) return { take: false, why: "same" };
  if (next.serial <= kept.serial) return { take: false, why: "older" }; /* plant:revoked-serial */
  if (!kept.keys.every(k => next.keys.indexOf(k) > -1)) return { take: false, why: "fewer" }; /* plant:revoked-fewer */
  return { take: true, why: null };
}
/* Keys to enforce, and why a text was not kept. The row is `{serial, keys}` under `revoked` in `store`. A list the hold-check
   plant lets through is enforced for this call and not stored: the kept row stays. */
function acceptRevocations(text, roots, store) {
  const listed = revokedKeysOf(text, roots);
  const seen = classifyRevocations(text, roots);
  const kept = keptRevocations(store);
  if (!seen.offered && listed.length > 0) {
    return { keys: listed.slice(), serial: kept ? kept.serial : null, ignored: kept ? "unsigned" : null };
  }
  const decision = seen.offered ? laterList(kept, seen.offered) : { take: false, why: seen.why };
  if (decision.take) {
    const row = { serial: seen.offered.serial, keys: seen.offered.keys.slice() };
    store.put("revoked", row);
    return { keys: row.keys.slice(), serial: row.serial, ignored: null };
  }
  if (!kept) return { keys: [], serial: null, ignored: null };
  return { keys: kept.keys.slice(), serial: kept.serial, ignored: decision.why === "same" ? null : decision.why };
}

/* The Etiuda-Blob header, base64url of JSON, as the fields the relay judges; anything else in it is dropped. */
function parseMeta(header) {
  if (typeof header !== "string" || header.length > META_MAX || !/^[A-Za-z0-9_-]+$/.test(header)) return null;
  let m;
  try { m = JSON.parse(Buffer.from(header, "base64url").toString("utf8")); } catch { return null; }
  if (!m || typeof m !== "object" || Array.isArray(m) || m.v !== 1) return null;
  const out = { id: m.id, supersedes: m.supersedes === undefined ? null : m.supersedes, epoch: m.epoch, writer: m.writer,
    counter: m.counter, del: m.del, sig: m.sig, nonce: m.nonce, place: m.place, pub: m.pub === undefined ? null : m.pub };
  if (m.channel && typeof m.channel === "object" && !Array.isArray(m.channel) && typeof m.channel.kind === "string") {
    out.channel = { kind: m.channel.kind };
  }
  const placed = out.place === "root" || INVITE_PLACE.test(String(out.place)) || ANSWER_PLACE.test(String(out.place))
    || (typeof out.place === "string" && out.place.startsWith("desk:") && isId(out.place.slice(5)))
    || (AUTHOR_PLACE.test(String(out.place)) && isCount(m.rev))
    || toOf(out) !== null;
  if (!is(HEX32, out.id) || (out.supersedes !== null && (!is(HEX32, out.supersedes) || out.supersedes === out.id))
    || !isCount(out.epoch) || !isId(out.writer) || !isCount(out.counter) || typeof out.del !== "boolean"
    || !is(HEX128, out.sig) || !is(HEX24, out.nonce) || !placed || (out.pub !== null && !is(HEX64, out.pub))) return null;
  if (AUTHOR_PLACE.test(String(out.place))) out.rev = m.rev;
  return out;
}

function createCore(deps) {
  const store = deps.store, clock = deps.clock;
  const teamMax = deps.limits && Number.isSafeInteger(deps.limits.teamMax) ? deps.limits.teamMax : B.TEAM_MAX;
  const sinceMax = deps.limits && isCount(deps.limits.sinceMax) ? deps.limits.sinceMax : SINCE_MAX;
  const sinceRows = deps.limits && isCount(deps.limits.sinceRows) ? deps.limits.sinceRows : SINCE_ROWS_MAX;
  /* For legs only: the roots a grant may trace to. Production code passes none, so the constant stands. */
  const roots = deps.roots === undefined ? [ROOT_PUB] : deps.roots;
  const revokedNow = typeof deps.revoked === "function" ? deps.revoked : () => [];
  const random = n => crypto.randomBytes(n).toString("hex");
  /* WHILE THE ONE-SPELLING MIGRATION HAS NOT COMMITTED (team.cjs's flag; the rule for the hole it leaves), no desk that is
     not yet in becomes in: a removal kept only under a raw half is invisible until then. The entries are the door knock, the key
     hello's resume of a bound request, and a request's upload (its admission, a withdrawal included). Each answers the relay's
     temporary refusal before anything is spent or counted, so the request is still good once the step commits. The lead's calls and an enrolled desk's hellos, reads and writes go on. */
  const entriesOpen = typeof deps.entriesOpen === "function" ? deps.entriesOpen : () => true;
  function entriesShut() {
    let shut = false;
    shut = !entriesOpen(); /* plant:entries-shut */
    return shut;
  }
  const later = () => ({ ok: false, reason: "unavailable", said: "The relay could not answer that.", temporary: true });
  const fresh = t => isFresh(t, clock());
  const bodyOf = b => (b && typeof b === "object" && !Array.isArray(b) ? b : {});

  function teamOf(rt) {
    const team = store.get("team");
    return team && team.rt === rt ? team : null;
  }

  /* The service key of the grant in force, kept off the team row. A root-signed grant clears it. Absent is a team the root signed. */
  function remember(grant) {
    const via = grant && plain(grant.via) && plain(grant.via.key) ? grant.via.key.pub : null;
    if (is(HEX64, via)) store.put("grantKey", via);
    else store.del("grantKey");
  }
  /* The seats a taken grant carries, kept apart from the team row as {licence, live, at}, `at` the grant's issue. A team once gated
     stays gated until the service signs its release: a grant without seats, of any issue, changes nothing, and a release lifts the gate
     only for the gated licence and issued after it. Of seats, the newest-issued grant decides, and live never falls while the licence
     stays (the service reads it from the seats it still holds). A team whose grants never carried seats is never written here. */
  function takeSeats(grant) {
    const held = store.get("seats"), was = plain(held) && Number.isSafeInteger(held.at) ? held : null, at = grant.issued;
    /* An ordinary licence's freed list, {freed, at}, kept apart from the seats so the team stays ordinary. Each name is kept until its
       at plus the longest certificate span (CERT_SPAN_MS), merged from every grant that lists it (the later at wins), and never lifted
       because a grant omits the list: trial grants, seat grants and a service sweep may all leave it out.
       A person taken back holds a certificate issued after the freeing, which freedBefore accepts, so nothing needs lifting.
       Past FREED_MAX the rows a grant at least as new as the kept list names go first: the service picks its list by each row's end, so a
       row it no longer names has ended or ends sooner. A grant older than the kept list puts the kept rows first. Each part, newest at first. */
    const all = store.get("freedAll"), allWas = plain(all) && Number.isSafeInteger(all.at) ? all : null;
    const now = clock();
    let freedLive = list => (Array.isArray(list) ? list : []).filter(x => plain(x) && Number.isSafeInteger(x.at));
    freedLive = list => (Array.isArray(list) ? list : []).filter(x => plain(x) && Number.isSafeInteger(x.at) && x.at + CERT_SPAN_MS > now); /* plant:freed-ordinary-lapse */
    if (grant.seats === undefined && is(HEX32, grant.licence)) {
      const tl = store.get("teamLicence");
      if (!plain(tl) || !Number.isSafeInteger(tl.at) || at >= tl.at) store.put("teamLicence", { licence: grant.licence, at }); /* plant:grant-licence-kept */
    }
    if (grant.seats === undefined && Array.isArray(grant.freed)) {
      const held = new Map(freedLive(allWas && allWas.freed).map(x => [x.key, x.at])), newly = [];
      const named = new Set(freedLive(grant.freed).map(x => x.key)), kept = new Set(held.keys());
      for (const x of freedLive(grant.freed)) {
        const had = held.get(x.key);
        let later = had === undefined || x.at !== had;
        later = had === undefined || x.at > had; /* plant:freed-ordinary-later */
        if (later) { held.set(x.key, x.at); newly.push(x.key); }
      }
      const first = !allWas || at >= allWas.at ? named : kept;
      let next = [...held].map(([key, t]) => ({ key, at: t }));
      next.sort((p, q) => q.at - p.at);
      next.sort((p, q) => (first.has(q.key) ? 1 : 0) - (first.has(p.key) ? 1 : 0)); /* plant:freed-cap-by-grant */
      next = next.slice(0, FREED_MAX).sort((p, q) => q.at - p.at); /* plant:freed-ordinary-cap */
      store.put("freedAll", { freed: next, at: Math.max(at, allWas ? allWas.at : at) }); /* plant:freed-ordinary-kept */
      endFreed(newly);
      return;
    }
    let liftOnOmission = true;
    liftOnOmission = false; /* plant:freed-ordinary-stands */
    if (liftOnOmission && allWas && at > allWas.at) store.del("freedAll");
    if (grant.seats === undefined) {
      let lifts = true;
      lifts = false; /* plant:seats-held */
      if (lifts && was && at > was.at) store.del("seats");
      return;
    }
    /* The release's issue is kept as a mark, so a seats grant issued before it, posted again, gates nothing. */
    if (grant.seats.release === true) {
      if (was && was.licence === grant.seats.licence && at > was.at) { store.del("seats"); store.del("seatSeen"); store.del("teamLicence"); store.put("seatsOff", { at }); } /* plant:seats-release */
      return;
    }
    const off = store.get("seatsOff");
    if (was && at < was.at) return; /* plant:seats-older */
    if (plain(off) && at <= off.at) return; /* plant:seats-release-mark */
    let live = grant.seats.live;
    if (was && was.licence === grant.seats.licence && was.live > live) live = was.live; /* plant:seats-live-kept */
    const kept = { licence: grant.seats.licence, live, at };
    if (Array.isArray(grant.seats.freed)) kept.freed = grant.seats.freed.map(f => ({ key: f.key, at: f.at })); /* plant:seats-freed-kept */
    store.put("seats", kept);
    /* A key newly named, or named from a later instant than the grant before, loses the sessions it holds now, as a removal's do; its
       next hello is judged by seatGate, so one whose person came back opens again. */
    const before = was && Array.isArray(was.freed) ? was.freed : [];
    let newly = (kept.freed || []).map(f => f.key);
    newly = (kept.freed || []).filter(f => !before.some(x => x.key === f.key && x.at >= f.at)).map(f => f.key); /* plant:freed-new */
    endFreed(newly);
  }
  /* The desk keys a grant newly names as freed lose the sessions they hold now, a key's and an invitation's. */
  function endFreed(newly) {
    if (!newly.length) return;
    endAuthors(r => newly.indexOf(r.by.author.public) > -1);
    const team = store.get("team") || {}, pubOf = id => (team.lead && id === team.lead.keyId ? team.lead.pub : (store.get("dev:" + id) || {}).pub);
    for (const [k, s] of store.list("ses:")) if (s && s.key && newly.indexOf(pubOf(s.key)) > -1) store.del(k); /* plant:freed-sessions */
    /* An invitation's session holds no key of its own; the seat its hello carried names the desk. */
    for (const [k, s] of store.list("ses:")) if (s && !s.key && s.inv && plain(s.seat) && newly.indexOf(s.seat.pub) > -1) store.del(k); /* plant:freed-invite-sessions */
  }
  /* A desk's or a Studio's session on a team whose grant carries seats, before it is issued: `cert` judged by certWhy for the seats' licence, its run
     ending decided here. A current one opens the session and its issue is kept as evidence; a run-out one opens it until the evidence
     (the grant's live, or the newest issue of a certificate taken at this team's sessions) passes its until by SEAT_MARGIN_MS, so an
     outage of the service or of Microsoft for everyone refuses nobody. Answers {ok, note} or the refusal; a team without seats, anySeat's. */
  function teamLicence() {
    const seats = store.get("seats");
    if (plain(seats) && is(HEX32, seats.licence)) return seats.licence;
    const tl = store.get("teamLicence");
    return plain(tl) && is(HEX32, tl.licence) ? tl.licence : null;
  }
  function seatGate(cert, deskPub) {
    const seats = store.get("seats");
    if (!plain(seats)) {
      let ordinary = { ok: true };
      ordinary = anySeat(cert, deskPub, teamLicence()); /* plant:seat-ordinary */
      return ordinary;
    }
    const now = clock();
    if (freedBefore(cert, deskPub)) return no("seat-lapsed"); /* plant:seat-freed */
    if (cert === undefined || certWhy(cert, deskPub, [seats.licence], now, roots, revokedNow(), true) !== null) return no("seat-lapsed"); /* plant:seat-cert */
    const seat = seatOf(cert, deskPub);
    if (now < cert.until) {
      const seen = store.get("seatSeen");
      const newer = !(plain(seen) && seen.licence === seats.licence && seen.issued >= cert.issued);
      return { ok: true, seat, note: newer ? () => store.put("seatSeen", { licence: seats.licence, issued: cert.issued }) : null }; /* plant:seat-seen */
    }
    const ran = seatRunOut(seats, seat, now, true);
    return ran.ok ? { ok: true, seat, note: null } : ran;
  }

  /* A pooled desk the service freed (its person's place taken by another pooled desk) is refused outright while the grant names it,
     on a certificate issued before it was freed; one issued since (its person came back to it) is judged as any other. An ordinary
     licence's list (freedAll) names keys the same way. The one rule for every hello that reads the team (seatGate, anySeat, the
     door's reopening of a bound request) and for a key's session. */
  function freedBefore(cert, deskPub) {
    const seats = store.get("seats"), all = store.get("freedAll"), told = store.get("freedNotice");
    let named = plain(seats) && Array.isArray(seats.freed) ? seats.freed.find(f => plain(f) && f.key === deskPub) : undefined;
    if (!named && plain(all) && Array.isArray(all.freed)) named = all.freed.find(f => plain(f) && f.key === deskPub); /* plant:freed-ordinary-read */
    /* The service's freed notice names a key as a grant does; the later instant of the two decides. */
    const row = plain(told) && Array.isArray(told.freed) ? told.freed.find(f => plain(f) && f.key === deskPub && Number.isSafeInteger(f.at)) : undefined;
    let noticed = row;
    noticed = noticed && noticed.at + CERT_SPAN_MS > clock() ? noticed : undefined; /* plant:notice-freed-lapse */
    if (!noticed) noticed = leadRemoved(deskPub); /* plant:lead-removed-stands */
    if (noticed && (!named || noticed.at > named.at)) named = noticed; /* plant:notice-freed-read */
    let since = false;
    since = !!named && plain(cert) && Number.isSafeInteger(cert.issued) && cert.issued >= named.at; /* plant:freed-issued */
    const lic = teamLicence();
    /* A name no later than the role given back (`back`), whichever list holds it, is cleared by a certificate of any licence issued since the role was:
       the team's may have been replaced. One issued before stays refused, on a computer signed out of too. */
    let given = false;
    given = since && !!row && row.back >= named.at && cert.issued >= row.back; /* plant:back-lifts */
    /* Otherwise only a certificate of the team's own licence clears a name; where no grant has named the licence, nothing clears one before it lapses. */
    if (since && (cert.deskOnly === true || (!given && (lic === null || cert.licence !== lic)))) since = false; /* plant:freed-licence */
    return !!named && !since;
  }

  /* A LEAD REMOVED (a notice's `removed`) stays named past CERT_SPAN_MS, with no end, while its key leads the team: or a new licence of its
     own would move the team off the members' and the next leader's. It ends with a handover, with the team, or with `back` no earlier: a
     leader's certificate of the team's licence issued since (leadBack), or the service's word that the role was given back, on the licence that
     replaced it too (notice). A freeing that is no removal lapses, so an owner's new licence is taken. */
  const standsRemoved = (x, leadPub) => x.key === leadPub && Number.isSafeInteger(x.removed) && !(x.back >= x.removed);
  function leadRemoved(pub) {
    const team = store.get("team"), told = store.get("freedNotice");
    return team && plain(told) && Array.isArray(told.freed) ? told.freed.find(x => plain(x) && x.key === pub && standsRemoved(x, team.lead.pub)) : undefined;
  }
  /* The rows of a freed notice's list still read under the lead `leadPub`. */
  const noticeLive = (list, leadPub) => (Array.isArray(list) ? list : []).filter(x => plain(x) && is(HEX64, x.key) && Number.isSafeInteger(x.at)
    && (x.at + CERT_SPAN_MS > clock() || standsRemoved(x, leadPub)));
  /* The lead's session opened on `cert`, a leader's of the team's licence that no freed name holds back: the role was given back. Kept beside
     `removed`, so the same notice told again brings nothing back. */
  function leadBack(cert, pub) {
    const row = leadRemoved(pub);
    if (!row || !(cert.issued >= row.removed)) return;
    store.put("freedNotice", { freed: store.get("freedNotice").freed.map(x => (x.key === pub ? Object.assign({}, x, { back: cert.issued }) : x)) }); /* plant:lead-back-kept */
  }

  /* THE ORDINARY ARM: a current certificate of the team's own licence when its grant names one (or any non-desk-only clearance on a freed
     key), never a desk-only personal trial once the licence is named or a key is freed. Its session keeps the seat and ends at the
     certificate's end (`end`, as a store's), re-judged by seatLapsed. */
  function anySeat(cert, deskPub, licence) {
    if (seatCertWhy(cert, deskPub, clock(), roots, revokedNow(), licence) !== null) return no("seat-lapsed");
    if (freedBefore(cert, deskPub)) return no("seat-lapsed"); /* plant:invite-freed */
    const out = { ok: true, seat: seatOf(cert, deskPub), note: null };
    out.end = cert.until; /* plant:seat-session-cap */
    return out;
  }
  /* What a session keeps of the certificate its hello carried: its delegated signer among it. */
  function seatOf(cert, deskPub) {
    const signer = plain(cert) && plain(cert.via) && plain(cert.via.key) ? cert.via.key.pub : null;
    const seat = { pub: deskPub, licence: cert.licence, issued: cert.issued, until: cert.until, pooled: cert.pooled === true };
    if (is(HEX64, signer)) seat.signer = signer; /* plant:seat-signer */
    return seat;
  }

  /* A run-out certificate (`seat`, as seatGate keeps it) judged against the team's evidence at `now`; `mark` keeps a refusal ("pr:"),
     which only a hello does. */
  function seatRunOut(seats, seat, now, mark) {
    const deskPub = seat.pub, cert = seat;
    const seen = store.get("seatSeen");
    let evidence = seats.live;
    if (plain(seen) && seen.licence === seats.licence && seen.issued > evidence) evidence = seen.issued; /* plant:seat-evidence-seen */
    if (evidence < cert.until + SEAT_MARGIN_MS) return { ok: true, note: null };
    /* A pooled desk's grace: within POOLED_GRACE_MS of its end, while the newest evidence is SEAT_QUIET_MS old (the service gone quiet),
       and never for a certificate once refused while the evidence was fresh: that refusal is kept by key and end ("pr:") to the grace's
       end, so a quiet night does not reopen it; the desk's next certificate is another. */
    let quiet = true;
    quiet = now - evidence >= SEAT_QUIET_MS; /* plant:pooled-quiet */
    const within = cert.pooled === true && now < cert.until + POOLED_GRACE_MS, refusedKey = "pr:" + deskPub + ":" + cert.until;
    let refusedOnce = false;
    refusedOnce = within && store.get(refusedKey) !== undefined; /* plant:pooled-refused-read */
    if (within && quiet && !refusedOnce) return { ok: true, note: null }; /* plant:pooled-grace */
    if (mark && within && !refusedOnce) store.atomic(() => store.put(refusedKey, { until: cert.until + POOLED_GRACE_MS })); /* plant:pooled-refused-mark */
    return no("seat-lapsed"); /* plant:seat-lapsed */
    return { ok: true, note: null };
  }

  /* The person's mark a store was made for, kept only as a keyed hash under the team's secret, so two stores' rows never match. */
  function storeMark(secret, mark) {
    return crypto.createHmac("sha256", Buffer.from(secret, "hex")).update("etiuda-relay-store-person\n" + mark, "utf8").digest("hex").slice(0, 32);
  }
  /* Whether a grant fits a team that exists: a store's grant on a store, for its own person, and a relay grant on any other team. */
  function grantFits(team, grant) {
    if (!!team.store !== isStoreGrant(grant)) return false; /* plant:store-kind-fits */
    return !team.store || storeMark(team.secret, grant.mark) === team.store; /* plant:store-code-fits */
  }
  /* A store's session asks a current store certificate for this desk key and for the person the store was made for. */
  function storeGate(team, cert, deskPub) {
    if (storeCertWhy(cert, deskPub, clock(), roots, revokedNow()) !== null) return no("seat-lapsed"); /* plant:store-cert */
    if (storeMark(team.secret, cert.mark) !== team.store) return no("seat-lapsed"); /* plant:store-code */
    return { ok: true, note: null, end: cert.until };
  }

  /* A computer another took off the store signs no list: it holds S and its certificate for the rest of its day. One that took itself
     off signs again, as turning sync back on asks; the removal row names its signer (devices). */
  function storeListed(team, b) {
    const by = plain(b.by) ? b.by : {};
    if (!is(HEX64, by.pub) || !is(HEX128, by.sig) || !storeGate(team, b.seat, by.pub).ok) return false;
    const gone = store.get("gone:" + deskIdOf(by.pub));
    let takenOff = false;
    takenOff = !!gone && gone.by !== by.pub; /* plant:store-devices-removed */
    if (takenOff) return false;
    let from;
    from = b.from; /* plant:store-devices-from */
    return verified(by.pub, storeDevicesBytes(team.rt, b.rev, b.t, b.keys, from), by.sig); /* plant:store-devices-sig */
  }

  /* A hello, a session or a later call under one, where the grant in force was signed by a key now on the list. */
  function grantRefused() {
    const key = store.get("grantKey");
    if (!is(HEX64, key)) return null;
    const list = revokedNow();
    if (!Array.isArray(list) || list.indexOf(key) < 0) return null;
    return no("revoked"); /* plant:revoked-hold */
  }
  /* A TEAM WHOSE ONLY LEAD IS FREED is not taken over: no other key may move its lead, so a new lead makes a new team. A lead the freed
     list names has one act left, a handover (/lead) to another person's key holding a current lead seat's certificate of the team's own
     licence that no freed name holds back (heirHolds), with a grant of that licence (grantOfTeam); never devices, invites, door, a grant
     or a create, and once handed over its key leads nothing. Until the freeing reaches the relay, the departing lead keeps its calls while
     its certificate runs (7 days on a licence that follows Entra, 30 on another), may hand the team to a seated colleague then or after it
     has run out, and keeps the allowances below. One of those widens what an unreported freed lead keeps: a lead freed shortly before its
     paid end, holding a last certificate that runs to that end, keeps adding desks and invitations and opening the door for the 30 working
     days past it, where before that allowance it stopped there. */
  /* THE LEAD'S CERTIFICATE. On a team that holds a licence, each signed call that changes the team (devices, invites, door, a handover)
     carries `seat`, a current certificate for the lead's key of that licence, so a lead's control ends with its seat. Only a lead seat's
     certificate counts, marked so by the service (leadMarked); a desk seat's and one from before the mark do not, and a
     desk-only one is refused on its shape (certWhy). Two allowances take one that has run out: past the team's grant, a take-away
     (`takeAway`: a list that only removes, a call that only drops, the door closed), on to the team's sweep, 90 days past a paid end and
     30 past a trial's; and while a paid team works past its paid end, any call but a handover, on a certificate that ran to that end
     (leadPastPaid). Any other call is told the lapse where the lapse refuses it, and the seat otherwise. A handover may carry the
     certificate of the key it moves to (`toPub`) in place of the old key's (heirHolds), for a colleague taking the team over, or a person
     who has just changed keys where the relay keeps no person for the lead. On a team holding no licence only a named key is asked, and
     nothing clears it (freedBefore). A store's lead is never asked. */
  function leadSeat(team, seat, takeAway, toPub) {
    const pub = team.lead.pub, lic = teamLicence(), now = clock();
    if (team.store) return null;
    const named = freedBefore(undefined, pub);
    let asked = true;
    asked = lic !== null || named; /* plant:lead-seat-asked */
    if (!asked) return null;
    let runOut = false;
    runOut = takeAway === true && now >= team.until; /* plant:lead-seat-lapse */
    let pastPaid = false;
    pastPaid = toPub === undefined && !named && leadPastPaid(seat, pub); /* plant:lead-past-paid */
    let own = true;
    own = lic !== null && is(HEX64, pub) && certWhy(seat, pub, [lic], now, roots, revokedNow(), runOut || pastPaid) === null; /* plant:lead-freed-cert */
    if (!leadMarked(seat)) own = false; /* plant:lead-seat-marked */
    if (own && !freedBefore(seat, pub)) return null;
    let heir = true;
    heir = toPub !== undefined && heirHolds(seat, toPub); /* plant:lead-heir */
    if (heir) return null;
    let told = null;
    told = takeAway === true ? null : lapseGate(true); /* plant:lead-seat-told */
    return told || no("seat-lapsed");
  }
  /* Whether `seat` is a current lead seat's certificate of the team's licence for `toPub`, the key a handover moves the lead to, another
     than the lead's own, that no freed name holds back, and, where the outgoing lead's key is named freed before the heir's certificate was
     issued, of another person than the one the lead last proved (keepLeadPerson). A lead not freed, or whose key the service freed while
     the person kept the seat (the device cap, a key moved), may move to its own person's new key. A freed name is a key's, not a person's. */
  function heirHolds(seat, toPub) {
    const lic = teamLicence(), team = store.get("team");
    if ((team && toPub === team.lead.pub) || lic === null || !is(HEX64, toPub) || certWhy(seat, toPub, [lic], clock(), roots, revokedNow(), false) !== null) return false;
    if (!leadMarked(seat)) return false; /* plant:heir-lead-marked */
    const kept = store.get("leadPerson");
    let outFreed = !!team;
    outFreed = !!team && freedBefore(seat, team.lead.pub); /* plant:heir-person-freed-only */
    if (outFreed && plain(kept) && kept.pub === team.lead.pub && kept.licence === seat.licence && keptPersonIs(team, kept, seat.person)) return false; /* plant:heir-other-person */
    let free = true;
    free = !freedBefore(seat, toPub); /* plant:heir-not-freed */
    return free;
  }
  /* The person of the lead seat certificate the lead's last hello opened on (or the heir's that carried its handover), kept only as
     personMark's keyed hash, with its key and licence, so a handover's heir can be told apart from the lead's own person. A pseudonym is per licence, so it is compared only
     on the licence it was kept for; a signed call that changes the team writes nothing here, so a refused one moves nothing. */
  function keepLeadPerson(cert, pub) {
    if (!leadMarked(cert) || !is(HEX64, cert.person) || !is(HEX32, cert.licence)) return;
    const held = store.get("leadPerson"), mark = personMark(store.get("team"), cert.person);
    if (plain(held) && held.pub === pub && held.licence === cert.licence && held.person === mark) return;
    store.put("leadPerson", { pub, licence: cert.licence, person: mark }); /* plant:lead-person-kept */
  }
  /* Whether the kept lead person is the person `person`: the row holds personMark's keyed hash. */
  function keptPersonIs(team, kept, person) {
    return is(HEX64, person) && kept.person === personMark(team, person);
  }
  /* Whether a handover's grant is of the team's own licence: a seat-gated team's seats licence in the grant's seats, an ordinary team's
     named licence as the grant's licence; any grant where the team holds no licence. */
  function grantOfTeam(grant) {
    const seats = store.get("seats");
    if (plain(seats) && is(HEX32, seats.licence)) return plain(grant.seats) && grant.seats.licence === seats.licence;
    const lic = teamLicence();
    return lic === null || (grant.seats === undefined && grant.licence === lic);
  }
  /* Whether `cert` is the lead's last certificate of the team's licence, run out with a paid team's paid end while the team still works:
     it ran to that end, so its holder kept the seat as long as the licence ran. The lead of a team in that working time is taken as before
     the certificate rule; one whose certificate ended earlier, and one the freed list names, are not. */
  function leadPastPaid(cert, pub) {
    const team = store.get("team"), lic = teamLicence(), now = clock();
    if (!team || lic === null || !plain(cert) || !Number.isSafeInteger(cert.until) || now < cert.until) return false;
    const p = paidEnd(team);
    let ranOn = false;
    ranOn = p !== null && cert.until >= p; /* plant:lead-ran-to-paid */
    if (!ranOn || lapseOf(team, now).state !== "working") return false;
    if (!leadMarked(cert)) return false; /* plant:past-paid-marked */
    return certWhy(cert, pub, [lic], now, roots, revokedNow(), true) === null && !freedBefore(cert, pub);
  }
  /* Whether the team's lead is one the freed list names and no certificate of its own, issued since, takes back: such a lead posts no
     grant and no create (renew, create). Which licence's takes it back is freedBefore's to say. */
  function leadNamedFreed(team, seat) {
    const pub = team.lead.pub;
    if (team.store || !freedBefore(undefined, pub)) return false;
    let back = plain(seat) && is(HEX32, seat.licence) && certWhy(seat, pub, [seat.licence], clock(), roots, revokedNow(), false) === null && !freedBefore(seat, pub);
    if (!leadMarked(seat)) back = false; /* plant:named-freed-marked */
    return !back;
  }
  /* A trial's grant (paid false) moves no team whose paid end is still to come: the grant route, a repeat create and a handover refuse it
     "trial-over-paid", the team, its lead and its licence unchanged. A trial over a trial, and any grant once the paid end has passed,
     are taken as before. The wall lasts only until the last paid grant's until, at most GRANT_MAX_MS, since paidEnd reads the grant and
     not the licence; the service's hold is the lasting one. The service's signed release is never held: it lifts a company licence's
     gate whatever the lead's next licence is. */
  function trialOverPaid(team, grant) {
    if (!team || !plain(grant) || grant.paid !== false) return false; /* plant:trial-paid-kind */
    if (plain(grant.seats) && grant.seats.release === true) return false; /* plant:trial-paid-release */
    const p = paidEnd(team);
    return p !== null && p > clock(); /* plant:trial-paid-running */
  }

  /* The grant is judged first, and the object judges it again after the Worker did. The team keeps the grant's until and paid and
     nothing else of it, by keptGrant. A swept id keeps only the lead's public key, and a create under another key is refused. */
  function create(rt, body) {
    const judged = judgeCreate(rt, body, clock(), roots, revokedNow());
    if (!judged.ok) return judged;
    const b = bodyOf(body), lead = bodyOf(b.lead);
    if (!fresh(b.t)) return no("nonce-stale"); /* plant:create-fresh */
    const team = store.get("team");
    if (team && (team.lead.keyId !== lead.keyId || team.lead.pub !== lead.pub)) return no("not-enrolled"); /* plant:create-taken */
    if (team && !grantFits(team, b.grant)) return no("bad-grant"); /* plant:store-create-fits */
    /* A repeat create by a lead the freed list names is refused as its grant route is: it would move the team to another licence. */
    if (team && leadNamedFreed(team, b.seat)) return no("bad-grant"); /* plant:create-freed */
    if (trialOverPaid(team, b.grant)) return no("trial-over-paid"); /* plant:create-trial-paid */
    const swept = team ? undefined : store.get("swept");
    if (swept === "ended") return no("swept-other-lead"); /* plant:store-ended-create */
    const marked = is(HEX64, swept); /* plant:swept-new */
    if (marked && swept !== lead.pub) return no("swept-other-lead"); /* plant:swept-other */
    const kept = keptGrant(team, b.grant), { until, paid } = kept;
    const paidApart = kept.paidUntil !== undefined ? { paidUntil: kept.paidUntil } : {};
    /* `made` stamps this copy of the team: kept by a repeat create, new once a sweep has emptied the store, and told at each session. */
    const made = team && typeof team.made === "string" ? team.made : random(8);
    /* A repeat create keeps the team's state: its row, the handover's time among it. Its grant is taken by renew's rule, and one not
       taken leaves the grant in force as it was. */
    let held = {};
    held = team || {}; /* plant:create-row */
    let takes = true;
    takes = !team || advances(team, kept) || grantRefused() !== null || signerOf(b.grant) === heldSigner(); /* plant:create-older */
    store.atomic(() => {
      const row = Object.assign({}, held, { rt, lead: { keyId: lead.keyId, pub: lead.pub }, epoch: team ? team.epoch : 0, until, paid, made });
      for (const k of ["paidUntil"].concat(STORE_COUNTED)) delete row[k];
      Object.assign(row, paidApart);
      if (typeof row.secret !== "string") row.secret = random(32);
      if (!team && isStoreGrant(b.grant)) Object.assign(row, { store: storeMark(row.secret, b.grant.mark), storeAt: clock() });
      store.put("team", row);
      if (team) resumeHeld(team, clock());
      store.del("swept");
      store.del("sweptAt");
      if (takes) remember(b.grant);
      if (takes) takeSeats(b.grant); /* plant:seats-create */
    });
    return { ok: true, rt };
  }

  /* Whether a grant kept by keptGrant moves the team on: a later until, a paid end it did not hold, or a later paid end. */
  function advances(team, next) {
    return next.until !== team.until || next.paid !== team.paid || next.paidUntil !== team.paidUntil;
  }
  /* The service key a grant was signed under, or null for the root; and the one in force. */
  function signerOf(grant) {
    const via = grant && plain(grant.via) && plain(grant.via.key) ? grant.via.key.pub : null;
    return is(HEX64, via) ? via : null;
  }
  function heldSigner() {
    const key = store.get("grantKey");
    return is(HEX64, key) ? key : null;
  }

  /* A renewal: a grant for the team's own lead, unsigned beyond itself, kept by the create's rule, so an earlier grant changes
     nothing and a later one gives the team its working state again. Answered with where the team then stands. */
  function renew(rt, body) {
    const team = teamOf(rt);
    if (!team) return no("not-enrolled");
    const b = bodyOf(body);
    const why = grantWhy(b.grant, team.lead.pub, clock(), roots, revokedNow());
    if (why === "revoked") return no("revoked"); /* plant:renew-revoked */
    if (why !== null) return no("bad-grant"); /* plant:renew-grant */
    if (!grantFits(team, b.grant)) return no("bad-grant"); /* plant:store-renew-fits */
    /* A lead the team's freed list names posts no grant, unless a certificate of its own issued since takes it back: the service gives
       a freed key none, and one naming another licence, or a trial's, would move the team off its own. A lead not named is never asked,
       so a renewal, a purchase or a new licence after an ended one goes on. */
    if (leadNamedFreed(team, b.seat)) return no("bad-grant"); /* plant:renew-freed-licence */
    if (trialOverPaid(team, b.grant)) return no("trial-over-paid"); /* plant:renew-trial-paid */
    const next = keptGrant(team, b.grant);
    /* A grant that does not move the team on is taken only where it would change nothing, or where the grant in force was
       signed by a key now revoked; otherwise it is refused, and nothing is cleared for it. */
    const moves = advances(team, next);
    if (!moves && grantRefused() === null && signerOf(b.grant) !== heldSigner()) return no("bad-grant"); /* plant:renew-older */
    const needsMade = typeof team.made !== "string" || !team.made;
    const made = needsMade ? random(8) : team.made; /* plant:renew-made */
    store.atomic(() => {
      if (needsMade || moves) {
        const row = Object.assign({}, team, { until: next.until, paid: next.paid, made });
        for (const k of ["paidUntil"].concat(STORE_COUNTED)) delete row[k];
        if (next.paidUntil !== undefined) row.paidUntil = next.paidUntil;
        store.put("team", row);
        resumeHeld(team, clock());
      }
      remember(b.grant);
      takeSeats(b.grant); /* plant:seats-renew */
    });
    return { ok: true, lapse: told() };
  }

  /* A key handover: the team's lead moves to a new key, signed by the current lead. The team keeps its epoch, its secret
     and its lapse (until, paid and paidUntil), and the grant is applied by renew's rule. Every session held under the old
     lead is dropped, so the old key cannot upload, invite or enrol desks. */
  function lead(rt, body) {
    const team = teamOf(rt);
    if (!team || lapseState() === "gone") return no("not-enrolled"); /* plant:lead-team-live */
    const b = bodyOf(body), to = plain(b.to) ? b.to : {};
    if (!isId(to.keyId) || !is(HEX64, to.pub) || !Number.isSafeInteger(b.t) || !is(HEX128, b.sig)) return no("bad-signature");
    if (!leadKeyMatches(to.keyId, to.pub)) return no("bad-signature");
    if (!fresh(b.t)) return no("nonce-stale"); /* plant:lead-fresh */
    /* The signature before anything that reads the team's rows, so a caller with the rt learns nothing of the handover
       time or the desks. */
    if (!verified(team.lead.pub, leadBytes(rt, to.keyId, to.pub, b.t), b.sig)) return no("bad-signature"); /* plant:lead-move-sig */
    const freedMove = leadSeat(team, b.seat, false, to.pub);
    if (freedMove) return freedMove; /* plant:lead-move-freed */
    if (Number.isSafeInteger(team.handoverT) && b.t <= team.handoverT) return no("replay-rev"); /* plant:lead-handover-order */
    if (to.pub === team.lead.pub) return no("bad-signature"); /* plant:lead-same-key */
    if (store.get("dev:" + deskIdOf(to.pub)) || store.get("gone:" + deskIdOf(to.pub))) return no("not-enrolled"); /* plant:lead-desk-refusal */
    const why = grantWhy(b.grant, to.pub, clock(), roots, revokedNow());
    if (why === "revoked") return no("revoked"); /* plant:lead-grant-revoked */
    if (why !== null) return no("bad-grant"); /* plant:lead-grant-why */
    if (!grantFits(team, b.grant)) return no("bad-grant"); /* plant:store-lead-fits */
    /* The heir brings a grant of the team's own licence, so a handover never moves the team off it: a trial's or another licence's is refused. */
    if (!team.store && !grantOfTeam(b.grant)) return no("bad-grant"); /* plant:lead-grant-licence */
    if (trialOverPaid(team, b.grant)) return no("trial-over-paid"); /* plant:lead-trial-paid */
    /* A release of the team's licence lets the team leave it and proves nothing of the heir's seat: the heir carries its own lead seat's
       certificate of the licence (heirHolds), whatever the outgoing lead holds. */
    const releasing = plain(b.grant.seats) && b.grant.seats.release === true;
    if (releasing && !(plain(b.seat) && b.seat.desk === to.pub && heirHolds(b.seat, to.pub))) return no("seat-lapsed"); /* plant:lead-release-heir */
    const oldLead = team.lead, lic = teamLicence();
    const heirSeat = lic !== null && leadMarked(b.seat) && certWhy(b.seat, to.pub, [lic], clock(), roots, revokedNow(), false) === null;
    const next = keptGrant(team, b.grant);
    const needsMade = typeof team.made !== "string" || !team.made;
    const made = needsMade ? random(8) : team.made;
    store.atomic(() => {
      const row = Object.assign({}, team, {
        lead: { keyId: to.keyId, pub: to.pub },
        handoverT: b.t,
        until: next.until,
        paid: next.paid,
        made,
      });
      delete row.paidUntil;
      if (next.paidUntil !== undefined) row.paidUntil = next.paidUntil;
      store.put("team", row);
      resumeHeld(team, clock());
      for (const [k, s] of store.list("ses:")) if (s && s.key === oldLead.keyId) store.del(k); /* plant:lead-sessions-drop */
      setAuthorsAside();
      /* The old key named the door's licences; the new lead names them anew. */
      store.del("door"); /* plant:door-handover */
      /* A removal past its span stood for the key that led alone, so its row goes here. */
      const told = store.get("freedNotice");
      if (plain(told)) store.put("freedNotice", { freed: noticeLive(told.freed, null) }); /* plant:removed-handover */
      /* The person kept is the new lead's where its own certificate carried the handover; else the old key's stays, matching no heir. */
      if (heirSeat) store.put("leadPerson", { pub: to.pub, licence: b.seat.licence, person: personMark(store.get("team"), b.seat.person) }); /* plant:heir-person-kept */
      remember(b.grant);
      takeSeats(b.grant); /* plant:seats-lead */
    });
    return { ok: true, lead: to.keyId, oldLead: oldLead.keyId, oldLeadPub: oldLead.pub, lapse: told() };
  }

  /* The service's notice. A store-end ends only a store, for the person it was made for, by a notice not older than the store: the team
     is marked ended here and swept by its object at once, and its id is then never made again. A freed notice names keys of a relay
     team: each is kept from the later instant any notice gave it, until that instant plus the longest certificate span (the lead's own
     removal past it: leadRemoved), at most FREED_MAX, and a key newly named loses its sessions now. A repeat or a replay inside the skew
     changes nothing; a person signed in again holds a certificate issued since, which freedBefore accepts. A team-end ends a relay team as
     a store-end ends a store, for every key on it, and the ended id is never made again; a person's store ends only by its store-end. */
  function notice(rt, body) {
    const team = teamOf(rt);
    if (!team) return no("not-enrolled");
    const n = bodyOf(body).notice;
    if (noticeWhy(n, rt, clock(), roots, revokedNow()) !== null) return no("bad-grant"); /* plant:notice-judged */
    if (n.what === "team-end") {
      if (team.store) return no("bad-grant"); /* plant:team-end-store */
      store.atomic(() => store.put("team", Object.assign({}, team, { ended: clock() }))); /* plant:team-end-marks */
      return { ok: true, what: n.what };
    }
    if (n.what === "author-end") {
      if (team.store) return no("bad-grant");
      store.atomic(() => { endAuthors(r => r.by.id === n.id); authorEnded(n.id); });
      return { ok: true, what: n.what };
    }
    if (n.what === "freed") {
      if (team.store) return no("bad-grant"); /* plant:notice-freed-store */
      const leadPub = team.lead.pub, was = store.get("freedNotice"), rows = noticeLive(plain(was) ? was.freed : null, leadPub), held = new Map(rows.map(x => [x.key, x.at])), newly = [];
      /* Beside its instant, a key's latest removal and the latest instant its role was given back, each the later of what is held and told, so any order
         of arrival ends alike; a freeing of another kind lifts neither. */
      const marksOf = x => Object.assign({}, x.removed === undefined ? {} : { removed: x.removed }, x.back === undefined ? {} : { back: x.back });
      const marks = new Map(rows.map(x => [x.key, marksOf(x)]));
      /* A role given back is heard however late, or the removal it answers would stand for good. */
      let heard = noticeLive(n.keys, leadPub);
      heard = heard.concat(n.keys.filter(k => k.back !== undefined && heard.indexOf(k) < 0)); /* plant:notice-back-late */
      for (const x of heard) {
        const mark = Object.assign({}, marks.get(x.key));
        if (x.removed !== undefined && !(mark.removed >= x.removed)) mark.removed = x.removed; /* plant:notice-removed-kept */
        if (x.back !== undefined && !(mark.back >= x.back)) mark.back = x.back; /* plant:notice-back-kept */
        marks.set(x.key, mark);
        const had = held.get(x.key);
        let later = had === undefined || x.at !== had;
        later = had === undefined || x.at > had; /* plant:notice-freed-later */
        let ends = later;
        ends = later && !(x.back >= x.at); /* plant:back-ends-nothing */
        if (later) held.set(x.key, x.at);
        if (ends) newly.push(x.key);
      }
      /* Past FREED_MAX the oldest names go, and never the lead's removal, of which there is at most one. */
      const next = [...held].map(([key, at]) => Object.assign({ key, at }, marks.get(key))).sort((p, q) => q.at - p.at);
      next.sort((p, q) => (standsRemoved(q, leadPub) ? 1 : 0) - (standsRemoved(p, leadPub) ? 1 : 0)); /* plant:notice-removed-first */
      next.length = Math.min(next.length, FREED_MAX);
      store.atomic(() => store.put("freedNotice", { freed: next })); /* plant:notice-freed-kept */
      endFreed(newly); /* plant:notice-freed-sessions */
      return { ok: true, what: n.what };
    }
    if (!team.store || storeMark(team.secret, n.mark) !== team.store) return no("bad-grant"); /* plant:notice-code */
    if (!(Number.isSafeInteger(team.storeAt) && n.issued >= team.storeAt - CALL_SKEW_MS)) return no("bad-grant"); /* plant:notice-after-store */
    store.atomic(() => store.put("team", Object.assign({}, team, { ended: clock() })));
    return { ok: true, what: n.what };
  }

  /* Where the team stands, as a session's reply and since's header carry it. */
  function told() {
    const l = lapseOf(store.get("team"), clock());
    return { state: l.state, until: l.until, readOnly: l.readOnly, swept: l.swept };
  }

  /* null where the team may do this now, or the refusal. A read is answered while working and read-only, a write while working.
     Each route asks after its caller has shown who it is, so the lapse is told to no one who holds only the team's id. */
  function lapseGate(write) {
    const team = store.get("team");
    if (!team) return null;
    const state = lapseOf(team, clock()).state;
    if (state === "working") return null; /* plant:lapse-working */
    if (state === "read-only" && !write) return null; /* plant:lapse-read */
    return no("team-lapsed");
  }

  const authorRows = () => store.list("author:").map(([, r]) => r).filter(r => plain(r) && plain(r.by));
  /* A permission that has ended is kept by its id, so the lead's Studio posting it once more, not yet told, opens nothing again. */
  function authorEnded(id) {
    const was = store.get("authorsEnded"), ids = Array.isArray(was) ? was.filter(x => x !== id) : [];
    store.put("authorsEnded", ids.concat([id]).slice(-AUTHOR_ENDED_MAX));
  }
  function authorIsEnded(id) { const was = store.get("authorsEnded"); return Array.isArray(was) && was.indexOf(id) > -1; }
  /* The rows `ends` picks go for good, with every session their keys hold. The file last sent stays the team's until its lead replaces it. */
  function endAuthors(ends) {
    const gone = authorRows().filter(ends);
    if (!gone.length) return;
    for (const r of gone) { store.del("author:" + r.by.slot); authorEnded(r.by.id); }
    dropPassed(); /* plant:passed-ended */
    dropAuthorSessions();
  }
  /* WHAT WAITS GOES WITH THE PERMISSION IT WAS PASSED UNDER: whatever ends a row calls this once the rows are as they now stand. A row signed again
     under a new team key is the same permission, and its items stay: they are sealed to the author's own box. An answered one stays to its own end: its
     text went with the answer, and the leader may not have read that yet. */
  function dropPassed() {
    const live = new Set(authorRows().map(r => r.by.id));
    for (const [k, m] of store.list("pass:")) if (!m.said && !live.has(m.offer)) { store.del(k); store.del("passct:" + m.id); } /* plant:passed-answer-stays */
  }
  /* A handover: a permission is the old key's word, so every row goes, and none is ended by it. A leader under a new key signs the same one again
     (authors), and its slot goes on from the author's last number. One the service ended is told as ended by its own notice. */
  function setAuthorsAside() {
    const rows = authorRows().map(r => ({ id: r.by.id, slot: r.by.slot, last: r.last || null, rev: r.rev, at: r.at }));
    for (const r of rows) store.del("author:" + r.slot);
    dropPassed(); /* plant:passed-handover */
    if (rows.length) store.put("authorsAside", authorsAside().filter(x => !rows.some(r => r.slot === x.slot)).concat(rows).slice(-AUTHOR_ROWS_MAX));
    dropAuthorSessions();
  }
  function authorsAside() { const was = store.get("authorsAside"); return Array.isArray(was) ? was : []; }
  function dropAuthorSessions() {
    const live = new Set(authorRows().map(r => r.by.author.keyId));
    for (const [k, s] of store.list("ses:")) if (s && s.author === true && !live.has(s.key)) store.del(k);
  }
  /* What a row says to its author and to the lead: the permission, the blob now in its slot, the author's own last taken, its number and when. */
  const authorView = r => ({ by: r.by, cur: r.cur, last: r.last || null, rev: r.rev, at: r.at });

  /* THE LEAD NAMES WHO ELSE MAY WRITE A CATALOG OF THIS TEAM, replacing the last list. Signed by the lead, fresh and later than the last
     taken; each permission is also the lead's own, for this relay team, and no two name one slot. One that ended is never opened again: it is
     answered in `ended`, for the lead's Studio to say. A row kept keeps its slot's blob and number. */
  function authors(rt, body) {
    const team = teamOf(rt);
    if (!team || team.store) return no("not-enrolled");
    const blocked = grantRefused();
    if (blocked) return blocked;
    const b = bodyOf(body), list = b.authors;
    if (!Array.isArray(list) || !Number.isSafeInteger(b.t)) return no("bad-signature");
    if (list.length > AUTHOR_ROWS_MAX) return no("team-size");
    if (!fresh(b.t)) return no("nonce-stale");
    if (!list.every(x => plain(x) && Object.keys(x).sort().join() === "by,over" && plain(x.by) && (x.over === null || is(HEX32, x.over)))) return no("bad-signature");
    if (!verified(team.lead.pub, authorsBytes(rt, b.t, list), b.sig)) return no("bad-signature");
    const lapsedLead = leadSeat(team, b.seat, list.length === 0);
    if (lapsedLead) return lapsedLead;
    const was = store.get("authorsT");
    if (Number.isSafeInteger(was) && b.t <= was) return no("replay-rev");
    const lapsed = lapseGate(true);
    if (lapsed && list.length > 0) return lapsed;
    const slots = new Set();
    for (const { by } of list) {
      if (!B.authorGenuine(by, team.lead.pub) || by.rt !== rt || slots.has(by.slot) || !leadKeyMatches(by.author.keyId, by.author.public)
        || deskKeyMatches(by.author.keyId, by.author.public) || by.author.keyId === team.lead.keyId || store.get("dev:" + deskIdOf(by.author.public)) !== undefined) return no("bad-signature");
      slots.add(by.slot);
    }
    const ended = list.filter(x => authorIsEnded(x.by.id)).map(x => x.by.id), next = list.filter(x => ended.indexOf(x.by.id) < 0);
    store.atomic(() => {
      store.put("authorsT", b.t);
      for (const r of authorRows()) if (!next.some(x => x.by.id === r.by.id && x.by.slot === r.by.slot)) { store.del("author:" + r.by.slot); authorEnded(r.by.id); }
      for (const x of next) {
        const had = store.get("author:" + x.by.slot);
        const held = x.over !== null ? store.get("blob:" + x.over) : undefined;
        const aside = authorsAside().find(a => a.slot === x.by.slot && a.id === x.by.id) || { last: null, rev: 0, at: null };
        store.put("author:" + x.by.slot, plain(had) ? Object.assign({}, had, { by: x.by })
          : { by: x.by, cur: held && (held.root === true || held.author === x.by.slot) ? held.id : null, last: aside.last, rev: aside.rev, at: aside.at });
      }
      dropPassed(); /* plant:passed-replaced */
      dropAuthorSessions();
    });
    return { ok: true, authors: authorRows().map(authorView), ended };
  }

  /* The team's items as they stand, those past their keep gone first: a text KEEP_MS after it was passed on, an answer KEEP_MS after it was given. */
  function passedRows() {
    const now = clock(), out = [];
    for (const [k, m] of store.list("pass:")) {
      if (passedEnds(m) <= now) { store.del(k); store.del("passct:" + m.id); } /* plant:passed-keep */
      else out.push(m);
    }
    return out;
  }
  /* What the lead is told of each, and its author of those that wait, each with its text's hash: the same number passed on anew is another text to read. `by` proves `sha` as the lead's own, and `sha` the answer, so a computer of the
     lead's that never made the item can check both once the text is gone. */
  const passedEnds = m => (m.said ? m.saidAt : m.at) + KEEP_MS;
  const passedView = m => ({ id: m.id, offer: m.offer, at: m.at, until: passedEnds(m), sha: m.sha, by: m.by, said: m.said || null, sig: m.sig || null });
  const passedFor = rows => { const mine = new Set(rows.map(r => r.by.id)); return passedRows().filter(m => mine.has(m.offer) && !m.said).map(m => ({ id: m.id, offer: m.offer, sha: m.sha, at: m.at, size: m.size })); }; /* plant:passed-list-sha */

  /* THE LEAD PASSES SOMETHING ON TO THE AUTHOR OF A CATALOG, or takes it back while it waits: one answered meanwhile stays, and the list says so. Signed by the lead over each item's id, permission and hash, fresh and
     later than the last taken. Only under a permission that stands. The same item again, its answer lost, changes nothing. An empty call reads
     how each stands. WHAT THE RELAY SEES: which team passed something on under which permission, how large it is, when, and when it was answered or
     taken back. Not what it says, whose work it is, nor what the answer was. */
  function passed(rt, body) {
    const team = teamOf(rt);
    if (!team || team.store) return no("not-enrolled");
    const blocked = grantRefused();
    if (blocked) return blocked;
    const b = bodyOf(body), put = b.put, take = b.take;
    if (!Array.isArray(put) || !Array.isArray(take) || put.length > ADDRESSED_MAX || take.length > PASSED_ROWS || !Number.isSafeInteger(b.t)) return no("bad-signature");
    if (!put.every(x => plain(x) && Object.keys(x).sort().join() === "ct,id,offer,sig" && is(HEX32, x.id) && is(HEX32, x.offer) && is(B64URL, x.ct)) || !take.every(x => is(HEX32, x))
      || new Set(put.map(x => x.id)).size !== put.length) return no("bad-signature");
    if (put.some(x => take.indexOf(x.id) > -1)) return no("bad-signature"); /* plant:passed-both */
    if (put.some(x => x.ct.length > Math.ceil(ADDRESSED_BYTES * 4 / 3))) return no("blob-size"); /* plant:passed-size */
    if (!fresh(b.t)) return no("nonce-stale");
    const named = put.map(x => ({ id: x.id, offer: x.offer, sha: sha256(x.ct) }));
    if (!verified(team.lead.pub, passedBytes(rt, b.t, named, take), b.sig)) return no("bad-signature"); /* plant:passed-lead */
    if (!put.every((x, i) => verified(team.lead.pub, passedItemBytes(rt, x.offer, x.id, named[i].sha), x.sig))) return no("bad-signature"); /* plant:passed-item-sig */
    const lapsedLead = leadSeat(team, b.seat, put.length === 0);
    if (lapsedLead) return lapsedLead;
    const was = store.get("passedT");
    if (Number.isSafeInteger(was) && b.t <= was) return no("replay-rev");
    const lapsed = lapseGate(true);
    if (lapsed && put.length > 0) return lapsed;
    const rows = authorRows();
    if (!put.every(x => rows.some(r => r.by.id === x.offer && r.by.lead === team.lead.pub))) return no("author-ended"); /* plant:passed-standing */
    const held = passedRows(), fresh2 = named.filter(x => !held.some(m => m.id === x.id));
    if (named.some(x => held.some(m => m.id === x.id && (m.sha !== x.sha || m.offer !== x.offer)))) return no("superseded");
    const stays = held.filter(m => m.said || take.indexOf(m.id) < 0); /* plant:passed-credit */
    const waits = offer => stays.filter(m => m.offer === offer && !m.said).length + fresh2.filter(x => x.offer === offer).length;
    if (fresh2.some(x => waits(x.offer) > ADDRESSED_MAX)) return no("recipient-full"); /* plant:passed-count */
    const kept = stays.filter(m => m.said).length;
    if (fresh2.length && (stays.length - kept + fresh2.length > PASSED_ROWS || kept >= PASSED_KEPT)) return no("passed-full"); /* plant:passed-team */
    store.atomic(() => {
      store.put("passedT", b.t);
      for (const m of held) if (!m.said && take.indexOf(m.id) > -1) { /* plant:passed-take-answered */ store.del("pass:" + m.id); store.del("passct:" + m.id); }
      for (const x of fresh2) {
        const { ct, sig } = put.find(p => p.id === x.id);
        store.put("pass:" + x.id, { id: x.id, offer: x.offer, sha: x.sha, by: sig, at: clock(), size: ct.length });
        store.put("passct:" + x.id, ct);
      }
    });
    return { ok: true, passed: passedRows().map(passedView) };
  }

  /* AN AUTHOR READS ONE ITEM, OR ANSWERS IT, on the session its hello opened: only what was passed on under a standing permission of its own key, one
     at a time, and still nothing else of the team (sessionOf). An answer erases the text at once and is kept for the lead, sealed: the relay is told
     that one came and not which. The same one again changes nothing, and any other is refused. */
  function passedAct(rt, token, body) {
    const team = teamOf(rt), s = anySessionOf(token), b = bodyOf(body);
    if (!team || !s.ok) return s.ok ? no("not-enrolled") : s;
    if (s.author !== true) return no("outside-place");
    const lapsed = lapseGate(true);
    if (lapsed) return lapsed;
    const m = is(HEX32, b.id) ? passedRows().find(x => x.id === b.id) : undefined;
    const row = m ? authorRows().find(r => r.by.id === m.offer) : undefined;
    if (!row || row.by.lead !== team.lead.pub || row.by.author.keyId !== s.key) return no("missing"); /* plant:passed-own */
    const lic = teamLicence(), seat = s.seat, pub = row.by.author.public;
    if (lic === null || !plain(seat) || seat.licence !== lic || seat.pub !== pub || clock() >= seat.until || freedBefore(seat, pub)) return no("seat-lapsed"); /* plant:passed-seat */
    if (b.said === undefined) return m.said ? no("missing") : { ok: true, id: m.id, ct: store.get("passct:" + m.id), by: m.by };
    if (!is(B64URL, b.said) || b.said.length > PASSED_SAID || !verified(pub, passedAnswerBytes(rt, m.offer, m.id, m.sha, b.said), b.sig)) return no("bad-signature"); /* plant:passed-answer-sig */
    if (m.said) return m.said === b.said ? { ok: true, id: m.id } : no("superseded");
    store.atomic(() => {
      store.del("passct:" + m.id); /* plant:passed-erase */
      store.put("pass:" + m.id, Object.assign({}, m, { said: b.said, sig: b.sig, saidAt: clock(), size: 0 }));
    });
    return { ok: true, id: m.id };
  }

  /* An author's hello: a key the standing permissions name, holding a current certificate of a lead seat on the team's own licence, never
     one run out, however quiet the service. Its session writes to its slots and reads nothing (sessionOf); it is told its own rows. */
  function authorHello(team, b, rows) {
    if (!rows.every(r => r.by.author.public === b.pub)) return no("bad-signature");
    const lic = teamLicence();
    if (lic === null || lapseGate(true)) return lapseGate(true) || no("seat-lapsed");
    if (certWhy(b.seat, b.pub, [lic], clock(), roots, revokedNow(), false) !== null || !leadMarked(b.seat) || freedBefore(b.seat, b.pub)) return no("seat-lapsed");
    const seat = { ok: true, seat: seatOf(b.seat, b.pub), end: b.seat.until };
    const out = issue(b.challenge, seated(Object.assign({ key: b.key, inv: null, author: true }, keyPerson(team, b.seat, seat)), seat), null);
    if (out.ok) { out.authors = rows.map(authorView); out.passed = passedFor(rows); }
    return out;
  }

  /* An author's upload, judged against the permission as it stands at this instant, before the body and again at the commit: the slot's row,
     the lead who signed it still the lead, this key, its seat on the team's licence, no deletion, the epoch the permission's box was made
     for, the blob now in the slot replaced and no other, and a higher revision number. */
  function admitAuthor(team, s, m) {
    const row = AUTHOR_PLACE.test(String(m.place)) ? store.get("author:" + m.place.slice(7)) : undefined;
    if (s.author !== true || !AUTHOR_PLACE.test(String(m.place))) return no("outside-place");
    if (!plain(row) || row.by.lead !== team.lead.pub || row.by.author.keyId !== s.key) return no("author-ended");
    const lic = teamLicence(), seat = s.seat, pub = row.by.author.public;
    if (lic === null || !plain(seat) || seat.licence !== lic || seat.pub !== pub || clock() >= seat.until || freedBefore(seat, pub)) return no("seat-lapsed");
    if (m.del === true) return no("outside-place");
    if (m.epoch !== row.by.epoch || m.epoch !== Math.max(1, team.epoch)) return no("epoch");
    if (m.supersedes !== row.cur) return no("superseded");
    if (!(m.rev > row.rev) || m.rev - row.rev > B.AUTHOR_REV_JUMP) return no("replay-rev"); /* plant:author-jump */
    return { ok: true, team, s, max: B.BLOB_MAX, pub, lead: false, invite: null, author: row };
  }

  /* The lead's enrolled set replaces the last; a key it leaves out is withdrawn, and every session it holds with it.
     A key it adds lets that key's invitation sessions go, so the next hello is the device's own. */
  function devices(rt, body) {
    const team = teamOf(rt);
    if (!team) return no("not-enrolled");
    const blocked = grantRefused();
    if (blocked) return blocked; /* plant:revoked-devices */
    const b = bodyOf(body);
    if (!Array.isArray(b.keys) || !Number.isSafeInteger(b.rev) || b.rev < 0 || !Number.isSafeInteger(b.t)) return no("bad-signature");
    /* `from` is the epoch and rev of the signed team file the lead read the list from. */
    const from = b.from;
    if (from !== undefined && !(plain(from) && exactly(from, ["epoch", "rev"]) && isCount(from.epoch) && isCount(from.rev))) return no("bad-signature");
    const next = new Map();
    for (const k of b.keys) {
      /* The lead's key is no desk, under whichever of its two id forms the lead did not take for itself. */
      if (k && k.pub === team.lead.pub) return no("bad-signature"); /* plant:devices-lead-pub */
      let named = keyMatches(k && k.id, k && k.pub);
      named = deskKeyMatches(k && k.id, k && k.pub); /* plant:desk-id-devices */
      const shaped = plain(k) && only(k, ["id", "pub", "desk"]) && isId(k.id) && named && B.isDeskId(k.desk) && k.id !== team.lead.keyId;
      if (!shaped || next.has(k.id)) return no("bad-signature"); /* plant:devices-shape */
      next.set(k.id, { pub: k.pub, desk: k.desk });
    }
    if (!fresh(b.t)) return no("nonce-stale"); /* plant:devices-fresh */
    if (b.keys.length > KEYS_MAX) return no("team-size"); /* plant:devices-cap */
    if (!verified(team.lead.pub, devicesBytes(rt, b.rev, b.t, b.keys, from), b.sig)) return no("bad-signature"); /* plant:devices-sig */ /* plant:devices-unsigned */
    const freedList = leadSeat(team, b.seat, onlyRemoves(b.keys));
    if (freedList) return freedList; /* plant:devices-lead-freed */
    /* On a store S alone is not enough, since the person's folder holds it: the list also carries a store certificate for the store's
       person and the signature of the computer it names. */
    if (team.store && !storeListed(team, b)) return no("seat-lapsed"); /* plant:store-devices */
    if (team.store) return storeOwnEntry(b, next); /* plant:store-own-entry */
    if (b.rev <= (store.get("devrev") || 0)) return no("replay-rev"); /* plant:devices-rev */
    /* A list read from an older team file than the last list taken, or naming none once one was named, changes nothing, whatever
       its rev. */
    const heldFrom = store.get("devfrom");
    if (plain(heldFrom) && from === undefined) return no("replay-rev"); /* plant:devices-unversioned */
    if (plain(heldFrom) && from !== undefined && olderFile(from, heldFrom)) return no("replay-rev"); /* plant:devices-behind */
    /* A team past its grant still lets its lead take keys off it, so a departed desk is cut off; nothing is added or moved.
       The lapse is asked after the signature: a key that signed nothing is not told the team has lapsed. */
    const lapsedDevices = lapseGate(true);
    let removing = false;
    removing = onlyRemoves(b.keys); /* plant:lapse-withdraw */
    if (lapsedDevices && !removing) return lapsedDevices; /* plant:lapse-devices */
    /* A key not enrolled yet whose invitation's desk withdrew its request is not let in, and nothing in the set changes.
       Name the withdrawn desk ids so the caller can strip them and retry without blocking removals. */
    const blockedDesks = [];
    for (const [id, v] of next) if (!store.get("dev:" + id) && withdrawnBy(id) && blockedDesks.indexOf(v.desk) < 0) blockedDesks.push(v.desk);
    if (blockedDesks.length) {
      let named = [];
      named = blockedDesks; /* plant:e4-withdrawn-desks */
      return Object.assign(no("withdrawn"), named.length ? { desks: named } : {}); /* plant:e4-devices */
    }
    const withdrawn = store.list("dev:").map(([k]) => k.slice(4)).filter(id => !next.has(id));
    store.atomic(() => {
      const ord = (store.get("ord") || 0) + 1;
      if (withdrawn.length) store.put("ord", ord); /* plant:order-gone */
      for (const id of withdrawn) {
        const was = store.get("dev:" + id);
        store.put("gone:" + id, Object.assign({}, was || {}, { at: clock(), ord }, team.store ? { by: b.by.pub } : {}));
        store.del("dev:" + id);
      }
      for (const [id, v] of next) {
        let who = undefined;
        who = (store.get("dev:" + id) || {}).who; /* plant:key-person-listed */
        if (!who) who = (store.get("gone:" + id) || {}).who; /* plant:key-person-back */
        if (!who) who = askedBy(id, v.pub); /* plant:key-person-asked */
        store.put("dev:" + id, who ? Object.assign({}, v, { who }) : v);
        store.del("gone:" + id);
      }
      /* A key taken off gives back what it held: its blobs leave the team's counts at once, are listed and fetched by the lead
         alone (an addressed one by its addressee alone) for REMOVED_KEEP_MS of time the team can read, and are deleted at the first list or upload after it. No tombstone
         is kept, so the key put back starts its chains again. */
      const freed = [], heldUntil = clock() + REMOVED_KEEP_MS;
      let grace = false;
      grace = true; /* plant:removed-grace */
      if (withdrawn.length) for (const [, m] of store.list("blob:")) if (m && withdrawn.indexOf(m.writer) > -1) (grace ? hold(m, heldUntil) : unserve(m, freed)); /* plant:devices-free */
      store.put("devrev", b.rev);
      if (from !== undefined) store.put("devfrom", { epoch: from.epoch, rev: from.rev }); /* plant:devices-from-kept */
      for (const [k, s] of store.list("ses:")) {
        if (s.key && withdrawn.indexOf(s.key) > -1) store.put(k, Object.assign({}, s, { removed: true })); /* plant:withdraw-sessions */
        /* A key put back is on the team again. The session marked removed while it was off does not stay, so that bearer is no hello. */
        else if (s.key && s.removed && next.has(s.key)) store.del(k); /* plant:readd-session */
        if (s.bound && next.has(s.bound)) store.del(k); /* plant:enrol-sessions */
      }
      /* An invitation's session is held by no key of its own, so the key it binds is read from the session or the invitation:
         every invitation standing now was registered before this removal, and its session reads nothing from here on. */
      for (const [k, s] of store.list("ses:")) {
        const bound = s.inv ? s.bound || (store.get("inv:" + s.inv) || {}).key : null;
        if (bound && withdrawn.indexOf(bound) > -1) store.put(k, Object.assign({}, s, { removed: true })); /* plant:withdraw-invite-sessions */
      }
    });
    return { ok: true, rev: b.rev, withdrawn };
  }

  /* ---- A PERSON'S STORE: ITS LIST OF COMPUTERS IS THE RELAY'S. Each computer enrols itself (enrol) and leaves by itself (leave); no
     computer adds or takes off another. The relay alone takes one off past STORE_DEVICES_MAX: the least recently seen by its day: row
     (seen: is an invitation's replay), written at its hello at most once a day; a tie on the day goes to the older enrolment, and a
     computer with no row counts as seen on the first day the relay wrote any (day0). ---- */
  const dayOf = at => new Date(at).toISOString().slice(0, 10);
  function seenDay(id) {
    const d = store.get("day:" + id), first = store.get("day0");
    return typeof d === "string" ? d : typeof first === "string" ? first : dayOf(clock());
  }
  /* The write that marks a computer seen today, or null where its row already says today. */
  function seenToday(id) {
    const today = dayOf(clock());
    if (store.get("day:" + id) === today) return null;
    return () => { store.put("day:" + id, today); if (store.get("day0") === undefined) store.put("day0", today); };
  }
  /* The list's revision, past every list the relay took before its list was its own (devrev), so a computer's roster never steps back. */
  function storeListMoved() {
    store.put("listrev", Math.max(store.get("listrev") || 0, store.get("devrev") || 0) + 1);
  }
  /* Computers taken off a store: each gone row keeps its entry and `mark` ({by, t} where it left by itself, {cap: true} at the cap), its
     blobs are held as any removal's, and its sessions marked removed. Inside the caller's atomic step. */
  function storeWithdraw(ids, mark) {
    if (!ids.length) return;
    const ord = (store.get("ord") || 0) + 1, heldUntil = clock() + REMOVED_KEEP_MS;
    store.put("ord", ord);
    for (const id of ids) {
      store.put("gone:" + id, Object.assign({}, store.get("dev:" + id) || {}, { at: clock(), ord }, mark));
      store.del("dev:" + id);
      store.del("day:" + id);
    }
    for (const [, m] of store.list("blob:")) if (m && ids.indexOf(m.writer) > -1) hold(m, heldUntil);
    for (const [k, s] of store.list("ses:")) if (s.key && ids.indexOf(s.key) > -1) store.put(k, Object.assign({}, s, { removed: true }));
    storeListMoved();
  }
  /* A computer put on a store's list, the least recently seen taken off first while the list is full. It is
     marked `back`, new to the store or put back alike, until its own word clears it (whole), as what the relay holds of its place may be
     nothing yet, or older. A row kept since before the mark carries none. Answers the ids taken off. */
  function storeAdd(id, entry) {
    let out = [];
    store.atomic(() => {
      const listed = store.list("dev:").map(([k, v]) => ({ id: k.slice(4), day: seenDay(k.slice(4)), at: v && Number.isSafeInteger(v.at) ? v.at : 0 }));
      listed.sort((p, q) => (p.day < q.day ? -1 : p.day > q.day ? 1 : p.at - q.at || (p.id < q.id ? -1 : 1)));
      let over = 0;
      over = listed.length - STORE_DEVICES_MAX + 1; /* plant:store-cap */
      out = listed.slice(0, Math.max(0, over)).map(x => x.id);
      storeWithdraw(out, { cap: true });
      let back = {};
      back = { back: true }; /* plant:store-back */
      store.put("dev:" + id, Object.assign({}, entry, { at: clock() }, back));
      store.del("gone:" + id);
      for (const [k, s] of store.list("ses:")) if (s.key === id && s.removed) store.del(k);
      storeListMoved();
      const seen = seenToday(id);
      if (seen) seen();
    });
    return out;
  }
  /* The store's list as enrol answers it: each entry with S's signature over its enrolment, where it was enrolled so, and `back` on one
     newly listed and not yet whole, which is the relay's own word and under no signature. */
  function storeList() {
    return store.list("dev:").map(([k, v]) => Object.assign({ id: k.slice(4), pub: v.pub, desk: v.desk },
      Number.isSafeInteger(v.t) && is(HEX128, v.sig) ? { t: v.t, sig: v.sig } : {}, v.on === true ? { on: true } : {}, v.back === true ? { back: true } : {}));
  }
  /* A computer enrols itself: S's signature (the person's folder holds S) and its own over enrolBytes, its store certificate for the
     store's person, a fresh time. One the cap or another computer took off comes back only where the person turned sync on there (on),
     and an enrolment older than its leave changes nothing. Answers the list and its revision. */
  function enrol(rt, body) {
    const team = teamOf(rt);
    if (!team || !team.store) return no("not-enrolled");
    const blocked = grantRefused();
    if (blocked) return blocked;
    const b = bodyOf(body), k = plain(b.key) ? b.key : {};
    const shaped = only(k, ["id", "pub", "desk"]) && isId(k.id) && deskKeyMatches(k.id, k.pub) && B.isDeskId(k.desk) && k.pub !== team.lead.pub
      && Number.isSafeInteger(b.t) && (b.on === undefined || b.on === true);
    if (!shaped) return no("bad-signature");
    if (!fresh(b.t)) return no("nonce-stale");
    const bytes = enrolBytes(rt, b.t, { id: k.id, pub: k.pub, desk: k.desk }, b.on === true);
    if (!verified(team.lead.pub, bytes, b.sig)) return no("bad-signature"); /* plant:enrol-lead-sig */
    if (!verified(k.pub, bytes, b.mine)) return no("bad-signature"); /* plant:enrol-own-sig */
    const seat = storeGate(team, b.seat, k.pub);
    if (!seat.ok) return seat; /* plant:enrol-seat */
    const dev = store.get("dev:" + k.id), gone = store.get("gone:" + k.id);
    let withdrawn = [];
    if (dev) {
      if (dev.pub !== k.pub) return no("bad-signature");
      /* Enrolled already: its newest enrolment's signatures are kept, so a row an older desk's list made (no entry signature of S's) gains one
         and the list moves for the computers that left it off their rosters. */
      const newer = !(Number.isSafeInteger(dev.t) && b.t <= dev.t), signed = is(HEX128, dev.sig), seen = seenToday(k.id);
      store.atomic(() => {
        if (newer) store.put("dev:" + k.id, Object.assign({}, dev, { t: b.t, sig: b.sig, on: b.on === true ? true : undefined })); /* plant:enrol-refresh */
        if (newer && !signed) storeListMoved();
        if (seen) seen();
      });
    } else {
      const lapsed = lapseGate(true);
      if (lapsed) return lapsed;
      if (gone && Number.isSafeInteger(gone.t) && b.t <= gone.t) return no("nonce-stale"); /* plant:enrol-after-leave */
      if (gone && gone.cap === true && b.on !== true) return no("capped"); /* plant:enrol-capped */
      if (gone && gone.cap !== true && gone.by !== k.pub && b.on !== true) return no("taken-off"); /* plant:enrol-taken-off */
      withdrawn = storeAdd(k.id, Object.assign({ pub: k.pub, desk: k.desk, t: b.t, sig: b.sig }, b.on === true ? { on: true } : {}));
    }
    return { ok: true, rev: store.get("listrev") || 0, keys: storeList(), withdrawn };
  }
  /* A store's list as it stands is not the one the computer decided on: the refusal carries the present revision, so it reads the list
     again. */
  const listMoved = rev => Object.assign(no("list-moved"), { rev });
  /* A computer leaves a store by itself, signed by its own key; a leave signed before its enrolment changes nothing. Done where it is on
     no list, so a repeat of one already taken is done. One naming a list revision is taken only while that revision stands. */
  function leave(rt, body) {
    const team = teamOf(rt);
    if (!team || !team.store) return no("not-enrolled");
    const b = bodyOf(body);
    if (!isId(b.key) || !deskKeyMatches(b.key, b.pub) || !Number.isSafeInteger(b.t) || !(b.rev === undefined || (Number.isSafeInteger(b.rev) && b.rev >= 0))) return no("bad-signature");
    if (!fresh(b.t)) return no("nonce-stale");
    if (!verified(b.pub, leaveBytes(rt, b.t, b.key, b.rev), b.sig)) return no("bad-signature"); /* plant:leave-sig */
    const dev = store.get("dev:" + b.key);
    if (!dev) return { ok: true, withdrawn: [] };
    if (dev.pub !== b.pub) return no("bad-signature");
    if (Number.isSafeInteger(dev.t) && b.t < dev.t) return no("nonce-stale"); /* plant:leave-after-enrol */
    const rev = store.get("listrev") || 0;
    if (b.rev !== undefined && b.rev !== rev) return listMoved(rev); /* plant:leave-rev */
    store.atomic(() => storeWithdraw([b.key], { by: b.pub, t: b.t }));
    return { ok: true, withdrawn: [b.key] };
  }
  /* A computer newly listed says, by its own key, that the relay holds its whole place: its mark goes and the list moves. A word signed before
     its enrolment changes nothing; a repeat, and one from a computer never marked, is done and moves nothing. The relay cannot judge the
     word, since all it holds is sealed. */
  function whole(rt, body) {
    const team = teamOf(rt);
    if (!team || !team.store) return no("not-enrolled");
    const b = bodyOf(body);
    if (!isId(b.key) || !deskKeyMatches(b.key, b.pub) || !Number.isSafeInteger(b.t)) return no("bad-signature");
    if (!fresh(b.t)) return no("nonce-stale");
    if (!verified(b.pub, wholeBytes(rt, b.t, b.key), b.sig)) return no("bad-signature"); /* plant:whole-sig */
    const dev = store.get("dev:" + b.key);
    if (!dev || dev.pub !== b.pub) return no("removed");
    if (Number.isSafeInteger(dev.t) && b.t < dev.t) return no("nonce-stale"); /* plant:whole-after-enrol */
    if (dev.back === true) store.atomic(() => {
      store.put("dev:" + b.key, Object.assign({}, dev, { back: undefined }));
      storeListMoved(); /* plant:whole-moves */
    });
    return { ok: true, rev: store.get("listrev") || 0 };
  }
  /* An older desk's whole list, signed as storeListed asks, read for its poster's own entry alone: named, the poster is enrolled as
     enrol would enrol it (with no entry signature of S's of its own); left out, it leaves. No other computer is added or taken off, and
     it is answered ok, so the older desk keeps its copy. */
  function storeOwnEntry(b, next) {
    const id = deskIdOf(b.by.pub), mine = next.get(id), dev = store.get("dev:" + id), gone = store.get("gone:" + id);
    let withdrawn = [];
    if (mine && mine.pub === b.by.pub && !dev) {
      const lapsed = lapseGate(true);
      if (lapsed) return lapsed;
      if (gone && Number.isSafeInteger(gone.t) && b.t <= gone.t) return no("nonce-stale"); /* plant:store-own-after-leave */
      withdrawn = storeAdd(id, { pub: mine.pub, desk: mine.desk, t: b.t });
    } else if (!mine && dev && !(Number.isSafeInteger(dev.t) && b.t < dev.t)) {
      store.atomic(() => storeWithdraw([id], { by: b.by.pub, t: b.t })); /* plant:store-own-leave */
      withdrawn = [id];
    }
    return { ok: true, rev: b.rev, withdrawn };
  }

  /* Whether team file `a` is older than `b`: an earlier epoch, or an earlier rev of the same epoch. */
  function olderFile(a, b) {
    return a.epoch < b.epoch || (a.epoch === b.epoch && a.rev < b.rev);
  }

  /* Whether the request bound to this key was withdrawn by its desk and not asked again. */
  function withdrawnBy(key) {
    return store.list("inv:").some(([, v]) => v.withdrawn === true && v.key === key);
  }

  /* A set that takes at least one key off the enrolled set and keeps each other key as it is, at its own desk. */
  function onlyRemoves(keys) {
    const held = new Map(store.list("dev:").map(([k, v]) => [k.slice(4), v]));
    if (keys.length >= held.size) return false;
    return keys.every(k => !!k && typeof k === "object" && held.has(k.id) && held.get(k.id).pub === k.pub && held.get(k.id).desk === k.desk); /* plant:withdraw-same */
  }

  /* A call that drops at least one door request the relay holds. */
  function onlyDrops(drop, dropDoor) {
    const held = new Map(store.list("inv:").map(([k, v]) => [k.slice(4), v]));
    return drop.some(id => held.has(id)) || (dropDoor || []).some(id => { const v = held.get(id); return !!v && v.door === true; });
  }

  /* The lead drops the door requests the relay holds, by id. `add` stays in the signed bytes and is empty: the relay takes no
     invitation from a lead. A dropped door request keeps nothing but its key and its person, held against the door for its rate window. */
  function invites(rt, body) {
    const team = teamOf(rt);
    if (!team) return no("not-enrolled");
    const blocked = grantRefused();
    if (blocked) return blocked; /* plant:revoked-invites */
    if (team.store) return no("not-enrolled"); /* plant:store-no-invites */
    const b = bodyOf(body);
    if (!Array.isArray(b.add) || !Array.isArray(b.drop) || !Number.isSafeInteger(b.t)) return no("bad-signature");
    if (b.dropDoor !== undefined && !Array.isArray(b.dropDoor)) return no("bad-signature");
    const dropDoorRows = b.dropDoor || [];
    let nothingAdded = true;
    nothingAdded = b.add.length === 0 && b.wraps === undefined; /* plant:invites-add-none */
    const shaped = nothingAdded && b.drop.every(d => is(HEX32, d)) && dropDoorRows.every(d => is(HEX32, d));
    if (!shaped) return no("bad-signature"); /* plant:invites-shape */
    if (!fresh(b.t)) return no("nonce-stale"); /* plant:invites-fresh */
    let coveredDoor = undefined;
    coveredDoor = b.dropDoor; /* plant:door-drop-signed */
    const bytes = invitesBytes(rt, b.t, b.add, b.drop, coveredDoor);
    if (!verified(team.lead.pub, bytes, b.sig)) return no("bad-signature"); /* plant:invites-sig */ /* plant:invites-unsigned */
    const freedInvites = leadSeat(team, b.seat, onlyDrops(b.drop, dropDoorRows));
    if (freedInvites) return freedInvites; /* plant:invites-lead-freed */
    const seen = "seen:" + sha256(bytes);
    if (store.get(seen) !== undefined) return no("replay-counter"); /* plant:invites-replay */
    /* A team past its grant still lets its lead drop door requests; the lapse is asked after the signature, as on the devices route. */
    const lapsedInvites = lapseGate(true);
    let dropping = false;
    dropping = onlyDrops(b.drop, dropDoorRows); /* plant:lapse-drop-invites */
    if (lapsedInvites && !dropping) return lapsedInvites; /* plant:lapse-invites */
    const drop = new Set(b.drop);
    const held = new Map(store.list("inv:").map(([k, v]) => [k.slice(4), v]));
    const doorDrops = new Set();
    for (const id of dropDoorRows) {
      const was = held.get(id);
      let allow = true;
      allow = !!(was && was.door === true); /* plant:door-drop-only-door */
      if (allow) doorDrops.add(id);
    }
    const droppedIds = new Set([...drop, ...doorDrops]);
    const now = clock();
    const used = [];
    store.atomic(() => {
      for (const [k, until] of store.list("seen:")) if (until < now) store.del(k);
      store.put(seen, b.t + CALL_SKEW_MS);
      for (const id of droppedIds) {
        const was = held.get(id);
        store.del("inv:" + id);
        let nameUsed = false;
        nameUsed = !!(was && was.spent); /* plant:S3-cancel */
        if (nameUsed) used.push(id);
        /* A door request's id was the relay's own, so it leaves no marker; what is kept is that its key and its person were dropped,
           held against the door for the door's rate window from the drop, so a drop frees neither to knock again at once, and a
           person the lead admits after the drop waits at most that window. */
        const doorDrop = !!(was && was.door === true);
        if (doorDrop) store.put("dd:" + id, { key: was.key, person: was.person, at: now }); /* plant:door-drop-kept */
      }
      for (const [k, s] of store.list("ses:")) if (s.inv && droppedIds.has(s.inv)) store.del(k); /* plant:drop-sessions */
    });
    return { ok: true, dropped: [...droppedIds], used };
  }

  /* 32 bytes, hex. A team from before this secret was kept is given one the first time it is asked. */
  function secretOf(team) {
    if (typeof team.secret === "string" && /^[0-9a-f]{64}$/.test(team.secret)) return team.secret;
    const secret = random(32);
    store.put("team", Object.assign({}, team, { secret }));
    return secret;
  }
  function macOf(secret, rt, tBuf, r) {
    return crypto.createHmac("sha256", Buffer.from(secret, "hex")).update(Buffer.concat([Buffer.from(rt, "utf8"), tBuf, r])).digest().subarray(0, 8);
  }
  /* Four bytes, the clock in seconds, big-endian. A clock behind the epoch is the same bits as a uint32 past 2038, and the
     window takes the reading, signed or unsigned, that falls inside it. The two readings are 136 years apart, so at most one does. */
  function timeBuf(now) {
    const buf = Buffer.alloc(4);
    buf.writeUInt32BE(Math.floor(now / 1000) >>> 0);
    return buf;
  }
  function timeAt(buf, now) {
    const unsigned = buf.readUInt32BE(0) * 1000, signed = buf.readInt32BE(0) * 1000;
    const near = ms => now - ms <= CHALLENGE_MS && ms - now <= CHALLENGE_MS;
    return near(signed) && !near(unsigned) ? signed : unsigned;
  }
  function challenge(rt) {
    const team = teamOf(rt);
    if (!team) return no("not-enrolled"); /* plant:challenge-team */
    const blocked = grantRefused();
    if (blocked) return blocked;
    const now = clock(), tBuf = timeBuf(now), r = crypto.randomBytes(4);
    const nonce = Buffer.concat([tBuf, r, macOf(secretOf(team), rt, tBuf, r)]).toString("hex");
    return { ok: true, challenge: nonce, until: now + CHALLENGE_MS };
  }

  /* A session for a live challenge, signed by an enrolled key or the lead's, or knocking at the door. The
     challenge is spent only on success, and a removed key's hello is verified before it is told so. */
  /* `from` is the address the request came from (relay/team.cjs addressOf), or null where the platform names none. */
  function session(rt, body, from) {
    const team = teamOf(rt);
    if (!team) return no("not-enrolled");
    const blocked = grantRefused();
    if (blocked) return blocked;
    const b = bodyOf(body);
    const raw = is(HEX32, b.challenge) ? Buffer.from(b.challenge, "hex") : null;
    const secret = typeof team.secret === "string" ? team.secret : "";
    const tBuf = raw ? raw.subarray(0, 4) : null, r = raw ? raw.subarray(4, 8) : null, mac = raw ? raw.subarray(8, 16) : null;
    const expect = raw && /^[0-9a-f]{64}$/.test(secret) ? macOf(secret, rt, tBuf, r) : null;
    if (!expect || !crypto.timingSafeEqual(expect, mac)) return no("hello-replay"); /* plant:challenge-mac */
    const at = timeAt(tBuf, clock());
    if (clock() - at > CHALLENGE_MS || at - clock() > CHALLENGE_MS) return no("nonce-stale"); /* plant:challenge-window */
    if (store.get("chu:" + b.challenge) !== undefined) return no("hello-replay"); /* plant:challenge-used */
    return b.door !== undefined ? byDoor(team, rt, b, from) : byKey(team, rt, b);
  }

  /* The spent time is the row itself, from before a row was tagged, or the at of a tagged row. Anything else is not live. */
  function spentAt(row) {
    if (typeof row === "number") return row;
    if (row && typeof row.at === "number") return row.at;
    return null;
  }
  /* Expired spent-challenge rows go on the write, so a caller who never lists cannot keep them. A live row stays. */
  function dropExpiredChallenges(now) {
    for (const [k, row] of store.list("chu:")) {
      const at = spentAt(row);
      if (at === null || now - at > CHALLENGE_MS) store.del(k);
    }
  }
  function roomForChallenge(now) {
    dropExpiredChallenges(now);
    if (store.list("chu:").length >= CHALLENGES_MAX) return false; /* plant:challenge-cap */
    return true;
  }
  /* An invitation's rows by its id; a key's by the key, on a row that names no invitation; or a person's across all their requests and keys. */
  function challengeShare(inv, key, issuedOnly, person) {
    let n = 0;
    for (const [, row] of store.list("chu:")) {
      if (!row) continue;
      if (person) { if (row.person === person) n++; }
      else if (inv ? row.inv === inv && (!issuedOnly || row.issued === true) : !row.inv && row.key === key) n++;
    }
    return n;
  }
  /* The newest binding wins. Lifting the comparison keeps the binding already indexed. */
  function indexBinding(key, id) {
    const cur = store.get("bk:" + key);
    const prev = is(HEX32, cur) ? store.get("inv:" + cur) : null;
    let take = !prev;
    if (prev && clock() > (prev.spentAt || 0)) take = true; /* plant:e5-newest */
    if (take) store.put("bk:" + key, id);
  }
  /* A door request bound to this key, inside its keep: the binding ends when the keep does, at the time of use, whether or not a
     list has pruned the record by then. After the one upload the same key still opens a session, until it is enrolled, the request
     is dropped or the keep ends. */
  function boundInvite(key) {
    const id = store.get("bk:" + key);
    if (!is(HEX32, id)) return null;
    const v = store.get("inv:" + id);
    if (!v || !v.spent || v.key !== key || !is(HEX64, v.pub)) return null;
    if (clock() - v.spentAt > KEEP_MS) return null; /* plant:bound-keep */
    return { id, inv: v };
  }

  function byKey(team, rt, b) {
    const msg = helloBytes(rt, b.challenge, b.key);
    const writes = authorRows().filter(r => r.by.author.keyId === b.key);
    const matches = b.key === team.lead.keyId || writes.length ? leadKeyMatches(b.key, b.pub) : keyMatches(b.key, b.pub);
    /* Shape, the public half and the signature, before any question of whether the key is known. A Studio lead's id is the studio- form. */
    if (!isId(b.key) || !is(HEX128, b.sig) || !matches || !verified(b.pub, msg, b.sig)) return no("bad-signature"); /* plant:hello-shape */
    if (b.key === team.lead.keyId) {
      if (team.lead.pub !== b.pub) return no("bad-signature"); /* plant:lead-sig */
      /* Every computer of a store holds its lead key S, and the folder holds it too, so S signs lists and opens no session. */
      if (team.store) return no("not-enrolled"); /* plant:store-lead-hello */
      /* A Studio is judged as a desk is, by its person: on a team whose grant carries seats the lead's session carries the certificate
         of its person's lead seat, as its signed calls do (leadSeat). On a team without seats the lead's key is asked a certificate as a
         desk's key is, lapse first, where the team holds a licence or the grant's freed list names it; otherwise its grant is its seat. */
      let seat = { ok: true };
      if (plain(store.get("seats"))) seat = seatGate(b.seat, b.pub); /* plant:seat-lead */
      let leadAsked = freedBefore(undefined, b.pub);
      leadAsked = leadAsked || teamLicence() !== null; /* plant:lead-licence-hello */
      if (!plain(store.get("seats")) && leadAsked) seat = ordinaryLapse() || anySeat(b.seat, b.pub, teamLicence()); /* plant:lead-freed-hello */
      /* Where a certificate is asked, only a lead seat's opens the lead's session; a desk seat's or one from before the mark is told the seat. */
      if (seat.ok && (plain(store.get("seats")) || leadAsked) && !leadMarked(b.seat)) seat = no("seat-lapsed"); /* plant:lead-hello-marked */
      /* A paid team working past its paid end opens its lead's session on the certificate that ran to that end, to the working end. */
      if (!seat.ok && !plain(store.get("seats")) && leadPastPaid(b.seat, b.pub)) seat = { ok: true, note: null, end: paidEnd(team) + WORK_AFTER_MS }; /* plant:lead-hello-past-paid */
      if (!seat.ok) return seat;
      if (plain(store.get("seats")) || leadAsked) keepLeadPerson(b.seat, b.pub);
      if (leadAsked) leadBack(b.seat, b.pub);
      return issue(b.challenge, seated(Object.assign({ key: b.key, inv: null }, keyPerson(team, b.seat, seat)), seat), seat.note);
    }
    if (writes.length) return authorHello(team, b, writes);
    /* A key naming itself any way but its branch id is no desk: answered as one on no list (the old lead's raw id among them), with
       nothing looked up. */
    let deskNamed = true;
    deskNamed = deskKeyMatches(b.key, b.pub); /* plant:desk-id-hello */
    if (!deskNamed) return no("not-enrolled");
    const dev = store.get("dev:" + b.key), gone = store.get("gone:" + b.key);
    if (!dev && gone) {
      if (gone.pub !== b.pub) return no("bad-signature"); /* plant:removed-sig */
      /* The invitation's session again, only where the lead registered it after this removal, for its one upload. */
      const held = boundInvite(b.key);
      if (held && registeredAfter(held.inv, gone) && held.inv.pub === b.pub) return resumeBound(b, held);
      return no("removed"); /* plant:removed-key */
    }
    if (!dev) {
      /* A key on no list that a request is bound to: the request's session again, for its one upload and then its answer alone, and only one held. */
      const held = boundInvite(b.key);
      if (held && held.inv.pub === b.pub) return resumeBound(b, held); /* plant:invite-resume */
      return no("not-enrolled"); /* plant:key-enrolled */
    }
    if (dev.pub !== b.pub) return no("bad-signature"); /* plant:key-sig */
    /* A DESK TAKES BACK A DOOR REQUEST ADMITTED BEFORE IT WAS TOLD: the key's own hello asking for the withdrawal with no certificate, or
       any hello carrying one that names another person than the request's (a switch of account), its request bound and up, and the key
       never yet in a session as enrolled (`told`), takes the key off the list and the request back (takenBack), and opens the session its
       withdrawal goes on, which reads nothing: the next person is never enrolled on the earlier one's request. */
    /* So on a desk admitted only through the door, another person's certificate takes the key's request back: that person is admitted
       afresh, by a knock of their own and the lead's yes, and nothing is locked out. */
    const bound = (b.withdraw === true || b.seat !== undefined) && !team.store ? boundInvite(b.key) : null;
    let notItsPerson = b.withdraw === true && b.seat === undefined;
    notItsPerson = notItsPerson || (!!bound && b.seat !== undefined && !(plain(b.seat) && is(HEX64, b.seat.person) && personMark(team, b.seat.person) === bound.inv.person)); /* plant:admit-other-person */
    let takeBack = false;
    takeBack = !!bound && notItsPerson && bound.inv.door === true && bound.inv.uploaded === true && bound.inv.told !== true && bound.inv.pub === b.pub; /* plant:admit-take-back */
    if (takeBack) return takenBack(Object.assign({}, b, { seat: undefined, withdraw: true }), bound);
    /* A store's desk is judged by its store certificate alone; any other desk by the team's seats, lapse first where they are the
       ordinary arm. */
    let storeOnly = false;
    storeOnly = !!team.store; /* plant:store-session */
    const lapsedFirst = storeOnly ? null : ordinaryLapse();
    if (lapsedFirst) return lapsedFirst;
    let seat = { ok: true };
    seat = storeOnly ? storeGate(team, b.seat, b.pub) : seatGate(b.seat, b.pub); /* plant:seat-session */
    if (!seat.ok) return seat;
    const whose = keysPerson(team, b.key, b.seat);
    if (!whose.ok) return whose;
    /* A store's computer is marked seen at its hello, once a day (seenToday). */
    let seen = null;
    seen = storeOnly ? seenToday(b.key) : null; /* plant:store-seen */
    /* Its first session as enrolled tells a desk admitted at the door, which then takes nothing back by itself. */
    const asked = storeOnly ? null : boundInvite(b.key);
    let tell = null;
    tell = asked && asked.inv.told !== true ? () => store.put("inv:" + asked.id, Object.assign({}, store.get("inv:" + asked.id), { told: true })) : null; /* plant:admit-told */
    const notes = [seat.note, whose.note, seen, tell].filter(Boolean);
    const note = notes.length ? () => { for (const n of notes) n(); } : null;
    return issue(b.challenge, seated(Object.assign({ key: b.key, inv: null }, keyPerson(team, b.seat, seat)), seat), note);
  }
  /* The key leaves the list, never told and so holding no session or file as enrolled, and the request is withdrawn at once, so a list
     naming the key again is refused withdrawn (devices) before the desk's deletion lands; the session is the request's withdrawal one. */
  function takenBack(b, held) {
    const back = Object.assign({}, held.inv, { withdrawn: true });
    store.atomic(() => { store.del("dev:" + b.key); store.put("inv:" + held.id, back); }); /* plant:admit-off-list */
    return resumeBound(b, { id: held.id, inv: back });
  }
  /* The person and the licence of the door request a key is enrolled on, as `who` keeps them; undefined where it holds none. */
  function askedBy(id, pub) {
    const held = boundInvite(id), inv = held ? held.inv : null;
    if (!inv || inv.door !== true || inv.withdrawn === true || inv.pub !== pub || !is(HEX32, inv.person) || !is(HEX32, inv.licence)) return undefined;
    return { licence: inv.licence, person: inv.person };
  }
  /* AN ENROLLED KEY ANSWERS ONLY TO ITS OWN PERSON. THE FIRST CERTIFICATE SETS WHOSE A KEY IS, AND ON ONE LICENCE NO LATER ONE CHANGES IT:
     the door request's that the key was admitted on (askedBy), else the first of the team's own licence to open a session on it. It is
     kept on the key's row as `who`, {licence, person}, the person as personMark's keyed hash, and the removal's row keeps it, so a key
     put back is still its first person's. Another person's certificate is refused other-person and writes nothing. A pseudonym is per
     licence, so a mark of another licence is not compared and the next certificate replaces it. `cert` is one the seat's gate let
     through; a store (held to its person by storeGate) and a team that holds no licence mark nothing. */
  function keysPerson(team, id, cert) {
    const lic = teamLicence(), none = { ok: true, note: null };
    if (team.store || lic === null || !plain(cert) || cert.licence !== lic || !is(HEX64, cert.person)) return none;
    const held = (store.get("dev:" + id) || {}).who, person = personMark(team, cert.person);
    let known = plain(held);
    known = plain(held) && held.licence === lic; /* plant:key-person-licence */
    let other = false;
    other = known && held.person !== person; /* plant:key-other-person */
    if (other) return no("other-person");
    if (known) return none;
    let note = null;
    note = () => store.put("dev:" + id, Object.assign({}, store.get("dev:" + id), { who: { licence: lic, person } })); /* plant:key-person-kept */
    return { ok: true, note };
  }
  /* AN ENROLLED KEY'S HELLOS COUNT AGAINST ITS PERSON, as a door person's do: the person a certificate the gate judged names, as the door
     keeps it (personMark), so one person's desks and door keys share one CHALLENGE_SHARE of the team's challenges. */
  function keyPerson(team, cert, seat) {
    return plain(seat.seat) && plain(cert) && is(HEX64, cert.person) ? { person: personMark(team, cert.person) } : {}; /* plant:challenge-key-person */
  }

  /* On a team without seats, the lapse is told before the seat is asked, so a lapsed team's desk is not sent to renew a seat that cannot
     help; the strict arm keeps its order as built. */
  function ordinaryLapse() {
    if (plain(store.get("seats"))) return null;
    let lapsed = null;
    lapsed = lapseGate(false); /* plant:lapse-first */
    return lapsed;
  }

  /* A bound invitation's session again, by its key's hello: lapse first, as issue would judge it, and the seat as the knock asked
     it. A DESK ALWAYS TAKES BACK ITS OWN REQUEST: where the request is up (letGo) and no current seat comes, the session opens marked
     `withdraw`, which reads nothing (sessionOf) and writes only that request's withdrawal (admitInvite), so no seat is asked for it.
     Only a hello asking for it (`withdraw: true`) opens one; any other is refused seat-lapsed, its challenge unspent for the renewal.
     A request the door made takes only the team's own licence where the team holds one, as the desk's own hello does. */
  function resumeBound(b, held) {
    if (entriesShut()) return later();
    const letGo = held.inv.uploaded === true;
    const lapsed = lapseGate(false);
    if (lapsed && !letGo) return lapsed;
    let licence;
    licence = held.inv.door === true ? teamLicence() : undefined; /* plant:resume-licence */
    const seat = anySeat(b.seat, b.pub, licence);
    let exempt = false;
    exempt = letGo && !seat.ok; /* plant:withdraw-exempt */
    if (b.withdraw !== true) exempt = false; /* plant:withdraw-asked */
    if (!seat.ok && !exempt) return seat; /* plant:resume-seat */
    const who = seated({ key: null, inv: held.id, bound: b.key, letGo }, exempt ? { ok: true } : seat);
    if (is(HEX32, held.inv.person)) who.person = held.inv.person;
    if (!exempt && is(HEX64, b.seat.person)) who.by = personMark(store.get("team"), b.seat.person);
    if (exempt) who.withdraw = true;
    return issue(b.challenge, who, () => {
      for (const [k, x] of store.list("ses:")) if (x.inv === held.id) store.del(k);
    });
  }

  /* THE STANDING DOOR (board 980, A4): a desk whose person signed in to the licence service asks to join with no invitation, its
     seat certificate for a licence the lead registered (door) standing in for one. What it opens is a request of the relay's own
     making, `door: true`, spent at once and bound to the key, kept (one sealed upload at a desk place nobody holds, the lead's
     answer, a withdrawal) and held against the team's caps while it holds a slot. Its
     session reads the lead's answer alone, so a stranger holding a certificate learns nothing of the team; a person with a computer on
     the team also reads the lead's root files, once the request is up (waitingReader). A key
     the lead removed asks again only on a certificate issued since (backSince), and its request alone lets nobody in. */
  function byDoor(team, rt, b, from) {
    if (entriesShut()) return later();
    /* The key's id in its k- form alone, as every desk entry takes it (deskKeyMatches) and doorSealKey binds it. */
    let named = true;
    named = deskKeyMatches(b.key, b.pub); /* plant:door-key-form */
    const binds = isId(b.key) && named && is(HEX64, b.box) && is(HEX128, b.sig)
      && verified(b.pub, doorHelloBytes(rt, b.challenge, b.key, b.box), b.sig);
    if (!binds) return no("bad-signature"); /* plant:door-bind */
    /* A move door names this team itself in place of the licences the lead's door names; one that does not hold is a stranger's knock. */
    let moved = false;
    moved = b.move !== undefined && moveWhy(b.move, b.door, rt) === null; /* plant:door-move-judged */
    if (b.move !== undefined && !moved) {
      if (!spendDoorTry(b.challenge)) return no("rate");
      return no("not-enrolled");
    }
    const held = store.get("door"), refs = moved && plain(b.door) ? [b.door.licence] : plain(held) && Array.isArray(held.refs) ? held.refs : [];
    const why = certWhy(b.door, b.pub, refs, clock(), roots, revokedNow());
    if (why !== null) {
      /* Every reason alike, the challenge spent, and refused hellos hold at most their share of the team's challenges. */
      if (!spendDoorTry(b.challenge)) return no("rate");
      return no("not-enrolled"); /* plant:door-cert */
    }
    if (b.key === team.lead.keyId || b.pub === team.lead.pub) return no("bad-signature");
    const dev = store.get("dev:" + b.key);
    if (dev && dev.pub !== b.pub) return no("bad-signature");
    if (dev) {
      /* An enrolled desk knocking is a desk session, so the team's seats judge the certificate it knocks with. */
      const lapsedFirst = ordinaryLapse();
      if (lapsedFirst) return lapsedFirst;
      let seat = { ok: true };
      seat = seatGate(b.door, b.pub); /* plant:seat-door */
      if (!seat.ok) return seat;
      let whose = { ok: true, note: null };
      whose = keysPerson(team, b.key, b.door); /* plant:key-person-door */
      if (!whose.ok) return whose;
      return issue(b.challenge, seated({ key: b.key, inv: null }, seat), () => { for (const n of [seat.note, whose.note]) if (n) n(); });
    }
    const gone = store.get("gone:" + b.key);
    if (gone && !backSince(team, b.door, gone)) return no("removed"); /* plant:door-removed */
    /* A key whose door request the lead dropped is answered as a stranger is for the rate window after the drop. */
    const dropped = store.list("dd:").filter(([, v]) => doorDropLive(v, clock()));
    let droppedKey = false;
    droppedKey = dropped.some(([, v]) => v.key === b.key); /* plant:door-drop-key */
    if (droppedKey) {
      if (!spendDoorTry(b.challenge)) return no("rate");
      return no("not-enrolled");
    }
    /* Where the team holds a licence, a knock on another licence the door names is refused as a stranger's, new or bound, as the key's hello
       would refuse it. */
    const knockLicence = teamLicence();
    let foreignLicence = false;
    foreignLicence = knockLicence !== null && b.door.licence !== knockLicence; /* plant:door-team-licence */
    if (foreignLicence) {
      if (!spendDoorTry(b.challenge)) return no("rate");
      return no("not-enrolled");
    }
    /* A freed key opens no door session, fresh or bound, on a certificate issued before the freeing. */
    if (freedBefore(b.door, b.pub)) return no("seat-lapsed"); /* plant:door-freed */
    /* A key already bound to a request opens that request's session again and asks nothing new. A request's
       session keeps the certificate it knocked with, as an invitation's keeps its seat, and ends at its end. */
    const knocked = { ok: true, seat: seatOf(b.door, b.pub), end: b.door.until };
    const bound = boundInvite(b.key);
    let stale = false;
    stale = !!bound && !!gone && !registeredAfter(bound.inv, gone); /* plant:door-back-anew */
    if (bound && bound.inv.pub === b.pub && !stale) {
      const person = is(HEX32, bound.inv.person) ? bound.inv.person : personMark(team, b.door.person);
      return issue(b.challenge, seated({ key: null, inv: bound.id, bound: b.key, letGo: bound.inv.uploaded === true, person, by: personMark(team, b.door.person) }, knocked), () => {
        for (const [k, x] of store.list("ses:")) if (x.inv === bound.id) store.del(k);
      });
    }
    const lapsedDoor = lapseGate(true);
    if (lapsedDoor) return lapsedDoor; /* plant:door-lapse */
    const now = clock(), mark = personMark(team, b.door.person), addr = addressMark(team, from);
    /* A door full for the moment has its own reason, door-full, apart from the refusals above that a desk cannot tell from a stranger's. */
    if (doorFull(now, mark, addr, null, moved)) return no("door-full");
    /* A knock on a certificate of the licence the team's current grant names, the service's signature holding and the certificate
       current, as certWhy judges it here, is not counted against the hourly rate and stamps nothing; any other is counted as a stranger's.
       The door's live and per-person caps hold for both. */
    let ownLicence = false;
    ownLicence = knockLicence !== null && certWhy(b.door, b.pub, [knockLicence], now, roots, revokedNow()) === null; /* plant:door-own-licence */
    const stamps = doorStamps(now);
    let rated = !ownLicence;
    rated = !ownLicence && !moved; /* plant:door-move-rate */
    if (rated && stamps.length >= DOOR_RATE_MAX) return no("door-full"); /* plant:door-rate */
    const id = random(16);
    return issue(b.challenge, seated({ key: null, inv: id, bound: b.key, person: mark, by: mark }, knocked), () => {
      const ord = (store.get("ord") || 0) + 1;
      store.put("ord", ord);
      const row = { door: true, spent: true, spentAt: now, uploaded: false, fails: 0, key: b.key, pub: b.pub, box: b.box, person: mark, licence: b.door.licence, at: now, ord };
      if (addr && !moved) row.addr = addr;
      if (moved) row.move = true; /* plant:door-move-row */
      store.put("inv:" + id, row);
      if (rated) store.put("doorAt", stamps.concat([now]));
      indexBinding(b.key, id);
    });
  }
  /* Whether the certificate `cert`, as certWhy took it, lets a key taken off (`gone`, its row) knock again: issued after the removal, and its first
     person's where the row says whose it was. The service goes on certifying whoever holds a seat, so this keeps out an old certificate alone; who
     is let in is the lead's Studio's to say. */
  function backSince(team, cert, gone) {
    const who = plain(gone.who) && gone.who.licence === cert.licence ? gone.who.person : null;
    return Number.isSafeInteger(gone.at) && cert.issued > gone.at && (who === null || who === personMark(team, cert.person));
  }
  /* A door request the lead dropped, still held against its key and its person: inside DOOR_RATE_MS from the drop, not the 30-day
     keep, which would shut out for a month a person the lead admits by code after dropping their stranger's request.
     A repeat knocker then takes at most DOOR_PER_PERSON of the window's DOOR_RATE_MAX. */
  function doorDropLive(v, now) {
    return !!v && Number.isSafeInteger(v.at) && now - v.at <= DOOR_RATE_MS; /* plant:door-drop-window */
  }
  /* A door request still held against the door's caps: inside its keep, its key neither enrolled nor removed since, and not withdrawn by its
     desk, whose knock counted against the hourly rate alone; its row and the deletion's record stay for their keep, outside the caps.
     One never sent up is held against its person and its address for the door's rate window from its knock, the window the hourly rate
     counts knocks over, and against its team for DOOR_UNSENT_MS alone (doorHeld). */
  function doorLive(v, now) {
    if (!!v && v.withdrawn === true) return false; /* plant:door-withdrawn-live */
    let unsentPast = false;
    unsentPast = !!v && v.uploaded !== true && Number.isSafeInteger(v.spentAt) && now - v.spentAt >= DOOR_RATE_MS; /* plant:door-unsent-live */
    if (unsentPast) return false;
    const gone = v ? store.get("gone:" + v.key) : undefined;
    let off = !!gone;
    off = !!gone && !registeredAfter(v, gone); /* plant:door-back-live */
    return !!v && v.door === true && Number.isSafeInteger(v.spentAt) && now - v.spentAt <= KEEP_MS
      && !store.get("dev:" + v.key) && !off;
  }
  /* A door request holding a slot of its team's: live, and sent up or knocked inside DOOR_UNSENT_MS. */
  function doorHeld(v, now) {
    if (!doorLive(v, now)) return false;
    let brief = true;
    brief = !(v.uploaded !== true && now - v.spentAt >= DOOR_UNSENT_MS); /* plant:door-unsent-brief */
    return brief;
  }
  /* The door's knocks inside the hourly rate's window. */
  function doorStamps(now) {
    return (Array.isArray(store.get("doorAt")) ? store.get("doorAt") : []).filter(at => Number.isSafeInteger(at) && now - at < DOOR_RATE_MS);
  }
  /* Whether a new door request would pass the door's caps of held requests: the team's, the person's (its dropped requests inside
     their window included, so a drop makes no room for that person), the address's unsent ones, and, for a new knock (`besides` null),
     the team's unsent ones at DOOR_RATE_MAX, which knocks on the team's own licence also meet, so requests the lead is not served hold
     at most that many of DOOR_LIVE_MAX. `besides` is a held request's id not counted; `addr` null counts no address. `moved`, a move's
     request: counted against DOOR_MOVE_LIVE_MAX among the moves' alone, and the person's cap alone of the rest. An ordinary request of a
     person on the team (teamPersons) is outside the team's two caps, as it is held to its person's. */
  function doorFull(now, mark, addr, besides, moved) {
    let live = 0, own = 0, near = 0, unsent = 0, onTeam = new Set();
    if (moved !== true) onTeam = teamPersons(); /* plant:known-door */
    for (const [k, v] of store.list("inv:")) {
      if (k === "inv:" + besides || !doorLive(v, now)) continue;
      if (v.person === mark) own++; /* plant:door-own */
      let nearUnsent = true;
      nearUnsent = v.uploaded !== true; /* plant:door-address-unsent */
      if (addr && v.addr === addr && nearUnsent) near++;
      if (!doorHeld(v, now)) continue;
      let apart = false;
      apart = (v.move === true) !== (moved === true); /* plant:door-move-apart */
      if (apart || onTeam.has(v.person)) continue;
      live++;
      if (v.uploaded !== true) unsent++;
    }
    for (const [, v] of store.list("dd:")) if (doorDropLive(v, now) && v.person === mark) own++; /* plant:door-drop-person */
    if (moved === true) {
      if (live >= DOOR_MOVE_LIVE_MAX) return no("team-size"); /* plant:door-move-live */
      if (own >= DOOR_PER_PERSON) return no("team-size"); /* plant:door-move-person */
      return null;
    }
    if (!onTeam.has(mark) && live >= DOOR_LIVE_MAX) return no("team-size"); /* plant:door-live */
    if (own >= DOOR_PER_PERSON) return no("team-size"); /* plant:door-person */
    if (near >= DOOR_PER_ADDRESS) return no("team-size"); /* plant:door-address */
    let unsentFull = false;
    unsentFull = besides === null && !onTeam.has(mark) && unsent >= DOOR_RATE_MAX; /* plant:door-unsent-cap */
    if (unsentFull) return no("team-size");
    return null;
  }
  /* The address a door knock came from, as a keyed hash under the team's secret like the person; null where none was named. */
  function addressMark(team, from) {
    if (typeof from !== "string" || !from) return null;
    return crypto.createHmac("sha256", Buffer.from(secretOf(team), "hex")).update("etiuda-relay-door-address\n" + from, "utf8").digest("hex").slice(0, 32);
  }
  /* The person a certificate names, kept only as a keyed hash under the team's secret, so the store holds no pseudonym. */
  function personMark(team, person) {
    return crypto.createHmac("sha256", Buffer.from(secretOf(team), "hex")).update("etiuda-relay-door-person\n" + person, "utf8").digest("hex").slice(0, 32);
  }
  function spendDoorTry(nonce) {
    const now = clock();
    if (!roomForChallenge(now)) return false;
    let n = 0;
    for (const [, row] of store.list("chu:")) if (row && row.door === true) n++;
    if (n >= DOOR_TRY_SHARE) return false; /* plant:door-try-share */
    store.put("chu:" + nonce, { at: now, inv: null, door: true });
    return true;
  }

  /* The lead names the licence references a certified desk may ask by, replacing the last; an empty list closes the door. Signed by
     the lead, fresh, and later than the last taken. A team past its grant may close its door and opens none. Requests already made
     stand: the lead answers or drops each as an invitation's. */
  function door(rt, body) {
    const team = teamOf(rt);
    if (!team) return no("not-enrolled");
    if (team.store) return no("not-enrolled"); /* plant:store-no-door */
    const blocked = grantRefused();
    if (blocked) return blocked;
    const b = bodyOf(body);
    if (!Array.isArray(b.refs) || !Number.isSafeInteger(b.t)) return no("bad-signature");
    if (b.refs.length > DOOR_REFS_MAX) return no("team-size"); /* plant:door-refs-cap */
    if (!b.refs.every(r => is(HEX32, r)) || new Set(b.refs).size !== b.refs.length) return no("bad-signature");
    if (!fresh(b.t)) return no("nonce-stale");
    if (!verified(team.lead.pub, doorBytes(rt, b.t, b.refs), b.sig)) return no("bad-signature"); /* plant:door-lead-sig */
    const freedDoor = leadSeat(team, b.seat, b.refs.length === 0);
    if (freedDoor) return freedDoor; /* plant:door-lead-freed */
    const was = store.get("door");
    if (plain(was) && Number.isSafeInteger(was.t) && b.t <= was.t) return no("replay-rev"); /* plant:door-replay */
    const lapsed = lapseGate(true);
    if (lapsed && b.refs.length > 0) return lapsed; /* plant:door-lapse-open */
    store.atomic(() => store.put("door", { refs: b.refs.slice(), t: b.t }));
    return { ok: true, refs: b.refs.slice() };
  }

  /* What a session's gate said, kept with it: a seat's certificate, judged again at each use (seatLapsed), and the end of a store certificate
     or of an ordinary arm's seat, past which issue sets no session. Every session for a desk's key carries one or the other; only the
     lead's on a team without seats, and one issued by a relay before the ordinary arm, carry neither. */
  const seated = (who, seat) => Object.assign(who, plain(seat.seat) ? { seat: seat.seat } : {}, Number.isSafeInteger(seat.end) ? { end: seat.end } : {});
  /* The session is kept by its sha256, so the store holds nothing a reader could present. */
  function issue(nonce, who, also) {
    const lapsedSession = lapseGate(false);
    /* A lapsed team still opens an asked invitation's session, which can only take its request back: every read asks the lapse itself. */
    let mayGo = false;
    mayGo = who.letGo === true; /* plant:let-go-session */
    if (lapsedSession && !mayGo) return lapsedSession; /* plant:lapse-session */
    const token = random(32), now = clock();
    let until = now + SESSION_MS;
    until = Number.isSafeInteger(who.end) ? Math.min(until, who.end) : until; /* plant:session-store-end */
    if (!roomForChallenge(now)) return no("rate");
    let keyShare = false;
    keyShare = !who.inv && challengeShare(null, who.key) >= CHALLENGE_SHARE; /* plant:challenge-key-share */
    let invShare = false;
    invShare = !!who.inv && challengeShare(who.inv, null, true) >= CHALLENGE_SHARE; /* plant:challenge-inv-share */
    let personShare = false;
    personShare = !!who.person && challengeShare(null, null, false, who.person) >= CHALLENGE_SHARE; /* plant:challenge-person-share */
    if (keyShare || invShare || personShare) return no("rate");
    store.atomic(() => {
      also && also();
      store.put("chu:" + nonce, Object.assign(who.inv ? { at: now, inv: who.inv, issued: true } : { at: now, inv: null, key: who.key }, who.person ? { person: who.person } : {})); /* plant:challenge-use */
      let held = store.list("ses:").filter(([k, s]) => (s.until < now ? (store.del(k), false) : true)).sort((a, b) => a[1].until - b[1].until);
      const holds = s => (who.inv ? s.inv === who.inv : !s.inv && s.key === who.key);
      let mine = [];
      mine = held.filter(([, s]) => holds(s)); /* plant:session-share */
      const evicted = new Set(mine.slice(0, Math.max(0, mine.length - SESSION_SHARE + 1)).map(([k]) => k));
      for (const k of evicted) store.del(k);
      held = held.filter(([k]) => !evicted.has(k));
      for (const [k] of held.slice(0, Math.max(0, held.length - SESSIONS_MAX + 1))) store.del(k); /* plant:session-cap */
      const row = who.bound ? { key: who.key, inv: who.inv, bound: who.bound, until } : { key: who.key, inv: who.inv, until };
      if (plain(who.seat)) row.seat = who.seat; /* plant:session-seat-kept */
      if (who.withdraw === true) row.withdraw = true;
      if (who.author === true) row.author = true;
      if (is(HEX32, who.by)) row.person = who.by;
      store.put("ses:" + sha256(token), row);
    });
    const out = who.inv ? { ok: true, session: token, until, invite: true, lapse: told() } : { ok: true, session: token, until, lapse: told() };
    /* A door request's session names its id, which is where the lead's answer is written: the desk has no invitation to read it from. */
    if (who.inv && (store.get("inv:" + who.inv) || {}).door === true) out.door = who.inv;
    const made = (store.get("team") || {}).made;
    if (typeof made === "string") out.made = made;
    return out;
  }

  /* An invitation registered strictly after the key was withdrawn, by the order the relay itself keeps: "ord", raised in
     the same atomic write as the gone row (devices) and as the invitation (invites), so a relay clock stepping back cannot
     make an invitation the lead registered before a removal read as after it. A row with no order, written before the
     counter existed, is not after. */
  function registeredAfter(inv, gone) {
    return !!inv && !!gone && Number.isSafeInteger(inv.ord) && Number.isSafeInteger(gone.ord) && inv.ord > gone.ord;
  }

  /* An invitation's session bound to a key removed earlier may put its one request and may not read. */
  function quietSession(s) {
    if (!s || !s.inv || s.key) return false;
    const inv = store.get("inv:" + s.inv);
    if (!inv) return false;
    const who = s.bound || inv.key;
    if (!who) return false;
    const gone = store.get("gone:" + who);
    return registeredAfter(inv, gone);
  }

  function sessionByHash(h) {
    const s = is(HEX64, h) ? store.get("ses:" + h) : undefined;
    if (!s) return no("no-hello"); /* plant:session-known */
    if (clock() > s.until) return no("no-hello"); /* plant:session-life */
    if (s.removed) return no("removed"); /* plant:session-removed */
    const blocked = grantRefused();
    if (blocked) return blocked;
    let lapsed = null;
    lapsed = seatLapsed(s); /* plant:session-seat */
    if (lapsed) return lapsed;
    const out = { ok: true, hash: h, key: s.key, inv: s.inv, bound: s.bound || null, until: s.until };
    if (s.withdraw === true) out.withdraw = true;
    if (s.author === true) { out.author = true; out.seat = s.seat; }
    if (s.inv && is(HEX32, s.person) && plain(s.seat)) out.by = { licence: s.seat.licence, person: s.person };
    if (quietSession(out)) out.quiet = true; /* plant:rejoin-quiet */
    return out;
  }
  const anySessionOf = token => sessionByHash(is(HEX64, token) ? sha256(token) : null);
  /* The session every read route asks (since, a blob, the socket): a withdrawal's session (resumeBound) is refused
     here, so it reads nothing, and so is an author's; only admit takes either, through anySessionOf. */
  function sessionOf(token) {
    const s = anySessionOf(token);
    if (s.ok && s.author === true) return no("outside-place");
    let reads = true;
    reads = !(s.ok && s.withdraw === true); /* plant:withdraw-reads */
    return reads ? s : no("seat-lapsed");
  }
  function seatSignerRevoked(seat) {
    if (!plain(seat) || !is(HEX64, seat.signer)) return false;
    const list = revokedNow();
    return Array.isArray(list) && list.indexOf(seat.signer) > -1;
  }
  /* A key's session on a team with seats, judged again at each use from the certificate its hello carried: a revoked signing key, a freed
     name, a run-out the evidence now passes by the margin, or a pooled grace the service ended refuses it as seatGate refuses a new hello.
     A session that carried none, or another licence's, holds no seat. A store's sessions are judged by their end alone; any other by
     ordinaryLapsed (past its certificate's signing key check). */
  function seatLapsed(s) {
    const team = store.get("team");
    if (team && team.store) return null;
    if (seatSignerRevoked(s.seat)) return no("seat-lapsed"); /* plant:session-seat-revoked */
    const seats = s.key && !s.inv ? store.get("seats") : undefined;
    if (!plain(seats)) return ordinaryLapsed(s);
    const seat = s.seat;
    if (!plain(seat) || seat.licence !== seats.licence) return no("seat-lapsed");
    if (freedBefore(seat, seat.pub)) return no("seat-lapsed");
    const now = clock();
    if (now < seat.until) return null;
    const ran = seatRunOut(seats, seat, now, false);
    return ran.ok ? null : ran;
  }
  /* The ordinary arm's session, and every invitation's: refused from its certificate's end, the instant certWhy calls it ended, and
     answered as a session past its own end is, so the desk says hello again at once and is asked its seat there. One that carries
     no seat passes to its own end. */
  function ordinaryLapsed(s) {
    if (!plain(s.seat)) return null;
    let ended = false;
    ended = clock() >= s.seat.until; /* plant:seat-ordinary-life */
    return ended ? no("no-hello") : null;
  }

  /* A deletion is kept KEEP_MS, and so is an item addressed to a desk, whatever its state (N1 of board 1013's probe): a desk that never
     comes back, or never can open what a teammate left for it, cannot hold its slots for ever. */
  function expired(m, now) {
    if (toOf(m) !== null) return now - m.at > KEEP_MS; /* plant:to-keep */
    return m.del && now - m.at > KEEP_MS; /* plant:deletion-keep */
  }
  /* An addressed item that is not itself a deletion has an expiry row of its own, so the next list or upload after its keep takes it out. */
  const keepsRow = m => toOf(m) !== null && !m.del;

  function served(m, toLead) {
    const out = { v: 1, id: m.id, supersedes: m.supersedes, epoch: m.epoch, writer: m.writer, counter: m.counter, del: m.del,
      size: m.size, sig: m.sig, nonce: m.nonce };
    if (m.pub) out.pub = m.pub;
    if (m.place) out.place = m.place;
    if (m.box) out.box = m.box;
    if (m.door && toLead === true) out.door = m.door; /* plant:door-id-served */
    return out;
  }

  /* The people with a computer on the team, each by the mark its row keeps, where the mark's licence is the team's present one. */
  function teamPersons() {
    const team = store.get("team"), lic = teamLicence(), out = new Set();
    if (!team || team.store || lic === null) return out;
    for (const [, d] of store.list("dev:")) {
      const who = d ? d.who : undefined;
      let current = plain(who);
      current = plain(who) && who.licence === lic; /* plant:known-licence */
      if (current) out.add(who.person);
    }
    return out;
  }
  /* A PERSON ON THE TEAM READS ON A NEW COMPUTER WHILE ITS DOOR REQUEST WAITS. The person is the one this session's own certificate names,
     and the right is asked again at every use: it ends with the person's last computer on the team, the lead's answer, the request's
     drop, withdrawal or keep, and a change of the team's licence. What it reads is waitingReads alone, and it writes nothing. */
  function waitingReader(s) {
    if (!s || !s.inv || !s.bound || !s.by || s.quiet || s.withdraw === true) return false;
    const inv = store.get("inv:" + s.inv), lic = teamLicence();
    if (!inv || inv.key !== s.bound || !doorLive(inv, clock()) || lic === null || s.by.licence !== lic) return false;
    if (inv.licence === lic && inv.person !== s.by.person) return false;
    if (inv.uploaded !== true) return false; /* plant:known-uploaded */
    if (isAnswer(store.get("blob:" + s.inv))) return false; /* plant:known-answered */
    if (!teamPersons().has(s.by.person)) return false; /* plant:known-on-team */
    return true;
  }
  /* The lead's root files and the session's own request, and no other blob: not a desk's, a request's, an answer, nor a copy made for one
     desk. A root file from before its row said so is the present lead's alone. */
  function waitingReads(s, m) {
    if (!m || m.place) return false;
    const inv = store.get("inv:" + s.inv);
    return m.root === true || m.writer === store.get("team").lead.keyId || !!inv && m.id === inv.asked;
  }
  /* Why a socket's session may hold it no longer, or null. Only an invitation's can lose its reading while the session stands. */
  function socketEnds(hash) {
    const s = sessionByHash(hash);
    if (!s.ok) return s;
    if (s.inv && (s.quiet || s.withdraw === true || answerOnly(s))) return no("not-enrolled"); /* plant:known-sockets */
    return null;
  }
  /* Whether a socket's session is told of a blob just stored. */
  function socketHears(hash, id) {
    const s = sessionByHash(hash);
    if (s.ok && waitingReader(s)) return waitingReads(s, store.get("blob:" + id)); /* plant:known-announced */
    return s.ok;
  }

  /* Every unenrolled invitation session reads only its own answer, before and after its upload, and after a refusal or withdrawal,
     but for a waiting reader's. */
  function answerOnly(s) {
    let gate = false;
    gate = true; /* plant:S3-read-on */
    if (!gate || !s || !s.inv) return false;
    if (waitingReader(s)) return false;
    if (s.bound && store.get("dev:" + s.bound)) return false;
    const inv = store.get("inv:" + s.inv);
    if (!inv) return true;
    let inviteOnly = false;
    inviteOnly = inv.door !== true; /* plant:invite-answer-only */
    let doorOnly = false;
    doorOnly = inv.door === true; /* plant:door-answer-only */
    if (!inv.uploaded && !inviteOnly && !doorOnly) return false;
    return true;
  }

  function readGate(token) {
    const s = sessionOf(token);
    if (!s.ok) return s;
    if (answerOnly(s)) return no("not-enrolled");
    const lapsedSocket = lapseGate(false);
    if (lapsedSocket) return lapsedSocket; /* plant:lapse-socket */
    return null;
  }

  /* The desk id a session's key is enrolled under; the lead's session has none. */
  function deskOfKey(key) {
    const d = key ? store.get("dev:" + key) : undefined;
    return d && d.desk ? d.desk : null;
  }

  function isAnswer(m) {
    return !!(m && ANSWER_PLACE.test(String(m.place || "")) && m.id === String(m.place).slice(7));
  }

  /* A removed desk's held blobs are read on the lead's own session alone. */
  function readsHeld(s) {
    const team = store.get("team");
    let reader = true;
    reader = !s.inv && !!team && !!team.lead && s.key === team.lead.keyId; /* plant:held-lead-only */
    return reader;
  }
  const heldLive = (h, now) => now <= h.heldUntil && !expired(h, now);

  function since(token, after) {
    const s = sessionOf(token);
    if (!s.ok) return s;
    if (s.quiet) return no("removed");
    if (answerOnly(s)) return no("not-enrolled");
    const lapsedSince = lapseGate(false);
    if (lapsedSince) return lapsedSince; /* plant:lapse-since */
    const now = clock(), items = [], me = deskOfKey(s.key), lead = readsHeld(s), waiting = waitingReader(s);
    /* A FULL PAGE OR THE LAST: a row left out (an answer, an expired deletion) is read past, as many rows again as items are still
       wanted, so a page short of sinceMax items holds every item left, which is how the client reads a short page. `last` is the
       last row read; `ended`, that no row follows it. */
    let fill = false, rowsMax = Infinity;
    fill = true; /* plant:since-fill */
    rowsMax = sinceRows; /* plant:since-rows */
    let last = after, read = 0, ended = false;
    while (!ended && items.length < sinceMax && read < rowsMax) {
      const want = Math.min(sinceMax - items.length, rowsMax - read);
      const page = store.list("seq:", { after: "seq:" + pad(last), limit: want });
      ended = page.length < want;
      for (const [k, id] of page) {
        read++;
        last = Number(k.slice(4));
        const m = store.get("blob:" + id);
        let mine = true;
        mine = toOf(m) === null || toOf(m) === me; /* plant:to-since */
        if (waiting && !waitingReads(s, m)) mine = false; /* plant:known-files */
        if (m && !expired(m, now) && !isAnswer(m) && mine) items.push({ seq: m.seq, meta: served(m, lead) });
      }
      if (!fill) break;
    }
    /* A removed desk's held blobs: the lead's session lists those addressed to nobody, and an addressee's session those addressed to its desk. */
    if (!lead && me === null) return { ok: true, items, lapse: told() };
    let heldMine = h => toOf(h) === null && lead;
    heldMine = h => (toOf(h) === null ? lead : toOf(h) === me); /* plant:held-to-since */
    /* A removed desk's blobs hold no seq row, so they join the page in seq order, and never past a full page's last row. */
    const top = ended ? Infinity : last, rows = items.length;
    for (const [, h] of store.list("held:")) if (h && h.seq > after && h.seq <= top && heldLive(h, now) && heldMine(h)) items.push({ seq: h.seq, meta: served(h) });
    if (items.length === rows) return { ok: true, items, lapse: told() };
    items.sort((x, y) => x.seq - y.seq);
    return { ok: true, items: items.slice(0, sinceMax), lapse: told() };
  }

  function blobFor(token, id) {
    const s = sessionOf(token);
    if (!s.ok) return s;
    const lapsedBlob = lapseGate(false);
    if (lapsedBlob) return lapsedBlob; /* plant:lapse-blob */
    const now = clock();
    /* An uploaded invitation is told one refusal for every id but its own, before a blob or a tomb is read. A quiet session
       (a key removed earlier, through an invitation) is told removed for every id but its own, before the read as well, so it
       never learns whether a blob it knew has expired. */
    if (!s.quiet && answerOnly(s) && id !== s.inv) return no("not-enrolled"); /* plant:answer-same */
    if (s.quiet && id !== s.inv) return no("removed");
    const m = is(HEX32, id) ? store.get("blob:" + id) : undefined;
    /* An addressed blob is the addressee's alone: any other session, the lead's included, is told it is missing, expired or not. */
    let hidden = false;
    hidden = !!m && toOf(m) !== null && toOf(m) !== deskOfKey(s.key); /* plant:to-blob */
    if (waitingReader(s) && m && !waitingReads(s, m)) hidden = true; /* plant:known-blob */
    if (hidden) return no("missing");
    if (m && expired(m, now)) return no("expired");
    /* The lead's answer to its own request reaches even a desk rejoining after its removal (the quiet session of board
       918): after its one upload it reads that answer and nothing else, as board 922 rules for every invitation. */
    const ownAnswer = answerOnly(s) && isAnswer(m) && m.place === "answer:" + s.inv;
    if (ownAnswer) return { ok: true, meta: served(m), obj: m.obj };
    if (s.quiet) return no("removed");
    if (answerOnly(s) && id === s.inv) {
      /* The answer itself, not written yet, is missing. Anything else kept under this id is the same refusal. */
      if (!m) return no("missing");
      return no("not-enrolled");
    }
    if (m && isAnswer(m)) return no("missing");
    if (m) return { ok: true, meta: served(m, readsHeld(s)), obj: m.obj };
    const h = is(HEX32, id) ? store.get("held:" + id) : undefined;
    let heldMine = !!h && toOf(h) === null && readsHeld(s);
    heldMine = !!h && (toOf(h) === null ? readsHeld(s) : toOf(h) === deskOfKey(s.key)); /* plant:held-to-blob */
    if (heldMine && heldLive(h, now)) return { ok: true, meta: served(h), obj: h.obj };
    const tomb = is(HEX32, id) ? store.get("tomb:" + id) : undefined;
    if (tomb && now <= tomb.until && !(waitingReader(s) && !waitingReads(s, tomb))) return no(tomb.why);
    return no("missing");
  }

  /* Who uploads, where, and how much: what can be judged before the body is read. */
  function admit(rt, token, m, pathId) {
    const team = teamOf(rt);
    if (!team) return no("not-enrolled");
    const s = anySessionOf(token);
    if (!s.ok) return s; /* plant:put-session */
    /* A desk taking its request back is let go whatever the lapse; admitWithdraw judges it as at any other time. */
    let goes = false;
    goes = !!s.inv && !!m && m.del === true && (store.get("inv:" + s.inv) || {}).uploaded === true; /* plant:let-go-withdraw */
    const lapsedPut = goes ? null : lapseGate(true);
    if (lapsedPut) return lapsedPut; /* plant:lapse-upload */
    if (!m || m.id !== pathId) return no("bad-signature");
    if (s.inv) return admitInvite(team, s, m);
    if (s.key !== m.writer) return no("no-hello"); /* plant:put-writer */
    if (s.author === true || AUTHOR_PLACE.test(String(m.place))) return admitAuthor(team, s, m);
    const lead = m.writer === team.lead.keyId;
    const dev = lead ? null : store.get("dev:" + m.writer);
    if (!lead && !dev) return no("removed");
    const to = lead ? null : toOf(m);
    if (to !== null) {
      /* A deletion by the addressee takes its own item away. Anything else to oneself is outside the place. */
      if (to === dev.desk && !(m.del === true && m.supersedes !== null)) return no("outside-place");
      let enrolled = false;
      for (const [, d] of store.list("dev:")) if (d && d.desk === to) enrolled = true;
      if (!enrolled) return no("not-enrolled"); /* plant:to-recipient */
      let toMax = B.BLOB_MAX;
      toMax = ADDRESSED_BYTES; /* plant:to-size */
      return { ok: true, team, s, max: toMax, pub: dev.pub, lead: false, invite: null, to };
    }
    if (lead && ANSWER_PLACE.test(String(m.place))) {
      if (m.id !== String(m.place).slice(7)) return no("outside-place");
      if ((store.get("inv:" + m.id) || {}).withdrawn === true) return no("withdrawn"); /* plant:e4-answer */
      return { ok: true, team, s, max: B.BLOB_MAX, pub: team.lead.pub, lead: true, invite: null };
    }
    if (m.place !== (lead ? "root" : "desk:" + dev.desk) && !(lead && INVITE_PLACE.test(m.place))) return no("outside-place"); /* plant:put-place */
    return { ok: true, team, s, max: B.BLOB_MAX, pub: lead ? team.lead.pub : dev.pub, lead, invite: null };
  }

  /* An invitation's one upload: a writer on no list, at a desk place nobody holds, small, signed by the key its id names,
     inside the invitation's keep. A record pruned to {spent: true} has lost its times and whether the upload was made, so it
     admits nothing; nor does one past its keep that no list has pruned yet, so a session opened just inside the keep makes
     no upload after it, a list between or not (C2 of the read of cf90c15). */
  function admitInvite(team, s, m) {
    if (entriesShut()) return later();
    const inv = store.get("inv:" + s.inv);
    if (!inv) return no("no-hello");
    /* A withdrawal's session writes that withdrawal and nothing else: no request, no second withdrawal once the first is taken. */
    if (s.withdraw === true && !(inv.uploaded && m.del === true)) return no("seat-lapsed"); /* plant:withdraw-only */
    if (inv.uploaded && m.del === true) return admitWithdraw(team, s, m, inv);
    if (inv.uploaded) return no("token-spent"); /* plant:invite-once */
    if (inv.spentAt === undefined) return no("token-spent"); /* plant:invite-pruned */
    if (clock() - inv.spentAt > KEEP_MS) return no("token-spent"); /* plant:invite-keep */
    /* A door request not sent up inside DOOR_UNSENT_MS, or withdrawn, has held no team slot since (doorHeld); sent up now it takes one again
       only where a new knock by its person would, so one person cannot gather slots by knocking hour after hour, and only where the
       door's hourly rate has room, counted as a knock, so unsent or withdrawn requests cannot be kept and sent in a burst. Sent, it is
       not counted by address. */
    const lateRow = inv.door === true && !doorHeld(inv, clock());
    let late = null;
    late = lateRow ? doorFull(clock(), inv.person, null, s.inv, inv.move === true) : null; /* plant:door-late-upload */
    if (late) return no("door-full");
    const lateKnock = lateRow && inv.move !== true;
    let lateRated = false;
    lateRated = lateKnock && doorStamps(clock()).length >= DOOR_RATE_MAX; /* plant:door-late-rate */
    if (lateRated) return no("door-full");
    if (s.bound && m.writer !== s.bound) return no("no-hello"); /* plant:invite-bound */
    /* The writer's one spelling before any row is read under it (finding 4 of the fourth review of 3cc09cb5). */
    const pub = m.pub !== null ? m.pub : m.writer;
    let keyFirst = false;
    keyFirst = true; /* plant:rows-after-key */
    if (keyFirst && !deskKeyMatches(m.writer, pub)) return no("bad-signature"); /* plant:invite-key */
    if (m.writer === team.lead.keyId || store.get("dev:" + m.writer) !== undefined) return no("no-hello"); /* plant:invite-stranger */
    const goneRec = store.get("gone:" + m.writer);
    if (goneRec && !registeredAfter(inv, goneRec)) return no("removed"); /* plant:invite-removed */
    if (!keyFirst && !deskKeyMatches(m.writer, pub)) return no("bad-signature");
    if (pub === team.lead.pub) return no("no-hello");
    const ownDesk = !!(goneRec && registeredAfter(inv, goneRec) && m.place === "desk:" + goneRec.desk);
    let atDesk = true;
    atDesk = typeof m.place === "string" && m.place.indexOf("desk:") === 0; /* plant:S3-invite-place */
    if (!atDesk || m.place === "root" || !ownDesk && deskHeld(m.place.slice(5))) return no("outside-place"); /* plant:invite-place */
    return Object.assign({ ok: true, team, s, max: INVITE_UPLOAD_MAX, pub, lead: false, invite: s.inv, inv, door: inv.door === true }, lateKnock ? { lateKnock: true } : {});
  }

  /* The desk that asked takes its request back: a deletion superseding that very request, on the invitation's session, by the
     key its token hello bound and under that key's signature, while the key is not enrolled and inside the invitation's keep. */
  function admitWithdraw(team, s, m, inv) {
    if (!s.bound || m.writer !== s.bound || inv.key !== s.bound || !is(HEX64, inv.pub)) return no("no-hello"); /* plant:e4-withdraw-bound */
    if (!is(HEX32, inv.asked) || m.supersedes !== inv.asked) return no("outside-place"); /* plant:e4-withdraw-chain */
    if (store.get("dev:" + m.writer) !== undefined || inv.spentAt === undefined || clock() - inv.spentAt > KEEP_MS) return no("token-spent");
    if (typeof m.place !== "string" || m.place.indexOf("desk:") !== 0) return no("outside-place");
    const out = { ok: true, team, s, max: INVITE_UPLOAD_MAX, pub: inv.pub, lead: false, invite: s.inv, inv, withdraw: true };
    /* A door request's deletion is served with the box its door hello bound, as the request was, so a lead holding it can open it. */
    out.door = inv.door === true; /* plant:door-withdraw-box */
    return out;
  }

  function deskHeld(desk) {
    return store.list("dev:").concat(store.list("gone:")).some(([, v]) => v.desk === desk);
  }

  function chainOwner(id) {
    const m = store.get("blob:" + id);
    if (m) return m.writer;
    const h = store.get("held:" + id);
    if (h && clock() <= h.heldUntil) return h.writer; /* plant:held-owner */
    const tomb = store.get("tomb:" + id);
    return tomb && clock() <= tomb.until ? tomb.writer : null;
  }

  /* Uploads reserved and not yet committed or given back, held in this object's memory alone: each counts its writer's stamp, its
     bytes past the blob it replaces and the blob it adds against every other upload judged meanwhile, so two in flight cannot both
     take the last room. None outlives the object, as no request does. */
  const pending = new Set();
  function heldBesides(own) {
    const out = { bytes: 0, adds: 0, stamps: new Map() };
    for (const h of pending) {
      if (h === own) continue;
      out.bytes += h.bytes;
      out.adds += h.adds;
      out.stamps.set(h.writer, (out.stamps.get(h.writer) || []).concat([h.at]));
    }
    return out;
  }
  const inFlight = obj => [...pending].some(h => h.obj === obj);

  /* Every check of an upload, in order, changing nothing. The commit runs it again after the bucket's write. `own` is the
     upload's own reservation, the one hold not counted against it. */
  function judge(rt, token, m, pathId, ct, own) {
    const a = admit(rt, token, m, pathId);
    if (!a.ok) return a;
    if (ct.length > a.max) return no("blob-size"); /* plant:put-size */
    /* An empty withdrawal is the one ciphertext the floor does not bind. The product's withdrawal is a padded deletion, so it is not empty. */
    if (!(a.withdraw && ct.length === 0) && ct.length < BLOB_MIN) return no("blob-size"); /* plant:blob-min */
    const prior = m.supersedes === null ? undefined : store.get("blob:" + m.supersedes);
    const adding = prior ? 0 : 1;
    /* A desk's room for addressed items: those waiting for it and those reserved for it, a replacement of its own item aside. */
    if (a.to !== undefined && !m.del && !prior) {
      const at = clock();
      let waiting = [...pending].filter(h => h !== own && h.place === m.place).length;
      for (const [, b] of store.list("blob:")) if (b && !b.del && b.place === m.place && !expired(b, at)) waiting++;
      let room = true;
      room = waiting < ADDRESSED_MAX; /* plant:to-cap */
      if (!room) return no("recipient-full");
    }
    const heldCount = store.get("blobs");
    const liveCount = typeof heldCount === "number" ? heldCount : store.list("blob:").length;
    const others = heldBesides(own);
    let heldAdds = 0, heldBytes = 0, heldStamps = [];
    heldAdds = others.adds; /* plant:reserve-count */
    if (liveCount + adding + heldAdds > BLOBS_MAX) return no("team-size"); /* plant:blob-cap */
    const aad = B.aadOf({ relayTeamId: rt, epoch: m.epoch, id: m.id, supersedes: m.supersedes, writerKeyId: m.writer, counter: m.counter });
    if (!aad || !B.verifyUpload(a.pub, aad, ct, m.sig)) return no("bad-signature"); /* plant:put-sig */
    if (!B.counterFresh(store.get("counters") || {}, m.writer, m.epoch, m.counter).ok) {
      const counters = store.get("counters") || {};
      const floor = counters["c\n" + m.writer + "\n" + m.epoch];
      const floorVal = Number.isSafeInteger(floor) ? floor : 0;
      let nameFloor = true;
      nameFloor = !!(a.s && a.s.key === m.writer); /* plant:counter-floor-auth */
      let resFloor = null;
      resFloor = nameFloor ? floorVal : null; /* plant:put-counter-floor */
      return resFloor !== null ? Object.assign(no("replay-counter"), { floor: resFloor }) : no("replay-counter");
    }
    if (store.get("blob:" + m.id) !== undefined || store.get("tomb:" + m.id) !== undefined || store.get("held:" + m.id) !== undefined) return no("replay-counter"); /* plant:put-id */
    const owner = m.supersedes === null ? null : chainOwner(m.supersedes);
    /* The addressee may take away an item addressed to it, whoever wrote it. */
    const removal = a.to !== undefined && m.del === true && m.supersedes !== null && a.to === deskOfKey(m.writer) && toOf(store.get("blob:" + m.supersedes)) === a.to;
    if (owner !== null && owner !== m.writer && !a.lead && !removal && !a.author) return no("outside-place"); /* plant:put-chain */
    if (m.supersedes !== null && store.get("tomb:" + m.supersedes) !== undefined) return no("superseded"); /* plant:put-tomb */
    /* A withdrawal carries no body, so it is taken at the epoch its request was sealed at, however far the team has moved since. A
       door request is sealed to the lead's box under no team key, and its desk cannot list the team, so it goes at any epoch from 1. */
    let floorEpoch = a.team.epoch;
    floorEpoch = a.withdraw || a.door ? 1 : a.team.epoch; /* plant:g2-withdraw-epoch */
    if (a.invite && !a.withdraw && !a.door) floorEpoch = 1; /* plant:invite-epoch */
    if (m.epoch < floorEpoch) return no("epoch"); /* plant:put-epoch */
    /* Above the epoch the lead's uploads have raised, only the lead. A desk at an epoch the team has not reached is
       refused. Before any lead upload the team is at epoch 1, which is where a team's files begin (F7). */
    if (!a.lead && m.epoch > (a.team.epoch > 0 ? a.team.epoch : 1)) return no("epoch"); /* plant:put-above */
    const old = m.supersedes === null ? undefined : store.get("blob:" + m.supersedes);
    heldBytes = others.bytes; /* plant:reserve-bytes */
    if (!B.checkTeamSize((store.get("bytes") || 0) - (old ? old.size : 0) + heldBytes, ct.length, teamMax).ok) return no("team-size"); /* plant:put-team */
    const stamps = store.get("rate:" + m.writer);
    const rate = B.checkRate(stamps, clock());
    if (!rate.ok) return no("rate"); /* plant:put-rate */
    /* The stamps kept at the commit are the stored ones and this upload's: a reserved stamp is its own upload's to keep. */
    heldStamps = others.stamps.get(m.writer) || []; /* plant:reserve-rate */
    if (heldStamps.length && !B.checkRate((Array.isArray(stamps) ? stamps : []).concat(heldStamps), clock()).ok) return no("rate");
    return { ok: true, a, old, stamps: rate.stamps };
  }

  /* Judged as the commit will judge it, and on success held against every other upload until `unreserve`, which the caller makes
     on every path, a fault's included. Its bytes are what it adds past the blob it replaces, never less than none. */
  function reserve(rt, token, m, pathId, ct) {
    const j = judge(rt, token, m, pathId, ct, null);
    if (!j.ok) return j;
    const hold = { writer: m.writer, place: m.place, at: clock(), bytes: Math.max(0, ct.length - (j.old ? j.old.size : 0)), adds: j.old ? 0 : 1, obj: null };
    pending.add(hold); /* plant:reserve-hold */
    return Object.assign({}, j, { hold });
  }
  function unreserve(hold) { pending.delete(hold); }

  function commit(rt, token, m, pathId, ct, obj, own) {
    const j = judge(rt, token, m, pathId, ct, own);
    if (!j.ok) return j; /* plant:commit-judge */
    const now = clock(), seq = (store.get("seq") || 0) + 1, drop = [];
    store.atomic(() => {
      store.put("seq", seq);
      store.put("counters", B.raiseCounter(store.get("counters"), m.writer, m.epoch, m.counter));
      store.put("rate:" + m.writer, j.stamps);
      store.put("bytes", (store.get("bytes") || 0) + ct.length);
      if (j.old) bury(j.old, "superseded", now, drop); /* plant:supersede-drop */
      /* An invitation's upload lets go of no held file it names: what a removed desk left stays the lead's until its keep ends. */
      let keepHeld = false;
      keepHeld = !!j.a.invite; /* plant:invite-held */
      const heldOld = m.supersedes === null || keepHeld ? undefined : store.get("held:" + m.supersedes);
      if (heldOld) release(heldOld, drop); /* plant:held-supersede */
      /* The slot follows whatever replaces its blob: the author's next revision, or the lead's own sealing of it again. */
      if (j.a.author) store.put("author:" + j.a.author.by.slot, Object.assign({}, j.a.author, { cur: m.id, last: m.id, rev: m.rev, at: now }));
      else if (j.a.lead && m.supersedes !== null)
        for (const r of authorRows()) if (r.cur === m.supersedes) store.put("author:" + r.by.slot, Object.assign({}, r, { cur: m.del ? null : m.id }));
      if (j.a.lead && m.epoch > j.a.team.epoch) store.put("team", Object.assign({}, j.a.team, { epoch: m.epoch }));
      if (j.a.lateKnock) store.put("doorAt", doorStamps(now).concat([now])); /* plant:door-late-stamp */
      if (j.a.invite) {
        const next = Object.assign({}, j.a.inv, { uploaded: true });
        /* A withdrawal leaves the invitation spent and not asked: its session reads again, and a new request from the same key
           asks anew. An answer the lead wrote before it is no longer served, so the next answer is the lead's to that request. */
        if (j.a.withdraw) {
          next.uploaded = false;
          next.withdrawn = true; /* plant:e4-withdrawn */
          next.withdrawal = m.id;
          const answer = store.get("blob:" + j.a.invite);
          if (answer && isAnswer(answer)) unserve(answer, drop);
        } else {
          next.asked = m.id;
          delete next.withdrawn; /* plant:e4-ask-again */
          /* An invitation keeps one live row of its own: a request buries its earlier withdrawal, whether it names it or not. */
          const taken = is(HEX32, next.withdrawal) ? store.get("blob:" + next.withdrawal) : undefined;
          if (taken) bury(taken, "superseded", now, drop); /* plant:e7-bury-withdrawal */
          delete next.withdrawal;
          /* A request is the key's current one, on whichever invitation: an earlier invitation's withdrawal by the same key ends. */
          for (const [k, v] of store.list("inv:")) if (v.withdrawn === true && v.key === m.writer) { const x = Object.assign({}, v); delete x.withdrawn; store.put(k, x); } /* plant:e5-clear */
        }
        store.put("inv:" + j.a.invite, next); /* plant:invite-mark */
      }
      const rec = { id: m.id, supersedes: m.supersedes, epoch: m.epoch, writer: m.writer, counter: m.counter, del: m.del,
        size: ct.length, sig: m.sig, nonce: m.nonce, seq, at: now, obj };
      if (j.a.invite) rec.pub = j.a.pub;
      /* A root file stays the lead's under whichever key leads next. */
      if (j.a.lead && m.place === "root") rec.root = true;
      if (j.a.author) { rec.author = j.a.author.by.slot; rec.place = m.place; }
      /* The box its door hello bound, served beside the request so the lead can make the key it is sealed under. */
      if (j.a.door && is(HEX64, j.a.inv.box)) rec.box = j.a.inv.box;
      /* And the id the relay named that request by, which the lead alone is served (served), so a drop names the request and not an id the desk wrote. */
      if (j.a.door && is(HEX32, j.a.invite)) rec.door = j.a.invite; /* plant:door-id-kept */
      if (INVITE_PLACE.test(m.place) || ANSWER_PLACE.test(String(m.place)) || toOf(m) !== null) rec.place = m.place;
      store.put("blob:" + m.id, rec);
      noteBlobs(1);
      store.del("put:" + obj);
      store.put("seq:" + pad(seq), m.id);
      if (m.del) store.put(expiryKey(now + KEEP_MS, m.id), "del");
      if (keepsRow(m)) store.put(expiryKey(now + KEEP_MS, m.id), "to"); /* plant:to-keep-row */
    });
    return { ok: true, seq, id: m.id, size: ct.length, writer: m.writer, session: j.a.s.hash, drop,
      uploadedInv: j.a.invite && !j.a.withdraw ? j.a.invite : null };
  }

  /* Where the count row is missing, the blob rows after this change are the count. */
  function noteBlobs(delta) {
    const held = store.get("blobs");
    if (typeof held !== "number") store.put("blobs", store.list("blob:").length);
    else store.put("blobs", held + delta); /* plant:blob-note */
  }

  /* A blob no longer served: its bytes given back, its object for the caller to delete (its orphan row standing until the delete
     is made), and its id kept 30 days as a tombstone, so a fetch says why and a later upload cannot reuse it. */
  function bury(m, why, now, drop) {
    store.del("blob:" + m.id);
    noteBlobs(-1);
    store.del("seq:" + pad(m.seq));
    if (m.del || keepsRow(m)) store.del(expiryKey(m.at + KEEP_MS, m.id));
    store.put("bytes", Math.max(0, (store.get("bytes") || 0) - m.size));
    store.put("tomb:" + m.id, { writer: m.writer, why, until: now + KEEP_MS });
    store.put(expiryKey(now + KEEP_MS, m.id), "tomb");
    store.put("orphan:" + m.obj, 1);
    drop.push(m.obj);
  }

  /* A blob no longer served and kept as no tombstone, so its id may be written again: the lead's answer to a request withdrawn. */
  function unserve(m, drop) {
    store.del("blob:" + m.id);
    noteBlobs(-1);
    store.del("seq:" + pad(m.seq));
    store.put("bytes", Math.max(0, (store.get("bytes") || 0) - m.size));
    store.put("orphan:" + m.obj, 1);
    drop.push(m.obj);
  }

  /* A removed desk's blob, counted toward nothing and served to the lead alone until heldUntil (an addressed one to its addressee
     alone): its seq row goes, so no other list pages over it, and its own expiry row deletes it then. */
  function hold(m, until) {
    store.del("blob:" + m.id);
    noteBlobs(-1);
    store.del("seq:" + pad(m.seq));
    if (m.del || keepsRow(m)) store.del(expiryKey(m.at + KEEP_MS, m.id));
    store.put("bytes", Math.max(0, (store.get("bytes") || 0) - m.size));
    store.put("held:" + m.id, Object.assign({}, m, { heldUntil: until, heldLeft: until - clock() }));
    store.put(expiryKey(until, m.id), "held");
  }
  function release(h, drop) {
    store.del("held:" + h.id);
    store.del(expiryKey(h.heldUntil, h.id));
    store.put("orphan:" + h.obj, 1);
    drop.push(h.obj);
  }
  /* A held row's keep counts from heldUntil - heldLeft to heldUntil, and is spent once that much time has passed with reads open. A row
     whose heldUntil passed while reads were refused is not spent: its expiry row goes, and resumeHeld counts it again when reads reopen. */
  const heldLeftOf = h => (Number.isSafeInteger(h.heldLeft) && h.heldLeft >= 0 ? h.heldLeft : REMOVED_KEEP_MS);
  const heldSpent = (h, now) => h.heldUntil < now && h.heldUntil <= readsEnd(store.get("team"));
  /* A grant replacing team row `was` at `now`, where `was` refused reads by then: each held row keeps what was left of its keep when reads
     closed, counted from now. */
  function resumeHeld(was, now) {
    const end = readsEnd(was);
    if (end >= now) return;
    for (const [k, h] of store.list("held:")) {
      const left = heldLeftOf(h), rest = left - Math.min(left, Math.max(0, end - (h.heldUntil - left)));
      if (rest <= 0) continue;
      store.del(expiryKey(h.heldUntil, h.id));
      store.put(k, Object.assign({}, h, { heldUntil: now + rest, heldLeft: rest }));
      store.put(expiryKey(now + rest, h.id), "held");
    }
  }

  /* Deletion records past their keep, tombstones past theirs, a spent door request past its keep, and every object whose delete is still to be made. */
  function prune() {
    const now = clock(), drop = [];
    passedRows(); /* plant:passed-prune */
    store.atomic(() => {
      let kxAfter = "kx:";
      for (;;) {
        let pageLimit = 0;
        pageLimit = 256; /* plant:kx-page */
        const page = store.list("kx:", pageLimit ? { after: kxAfter, limit: pageLimit } : { after: kxAfter });
        if (!page.length) break;
        let rest = false;
        for (const [k, kind] of page) {
          if (Number(k.slice(3, 19)) >= now) { rest = true; break; }
          const id = k.slice(20);
          store.del(k);
          if (kind === "tomb") { store.del("tomb:" + id); continue; }
          const h = kind === "held" ? store.get("held:" + id) : undefined;
          if (h && heldSpent(h, now)) { release(h, drop); continue; } /* plant:held-expiry */
          if (h) continue;
          const m = store.get("blob:" + id);
          if (m && expired(m, now)) bury(m, "expired", now, drop);
        }
        if (rest || page.length < 256) break;
        kxAfter = page[page.length - 1][0];
      }
      /* A binding already indexed stays: the newest one was chosen when it was written. A binding from before the index
         is written once, and where one key bound more than one invitation the later spentAt is the one kept. */
      const pending = new Map();
      for (const [k, v] of store.list("inv:")) {
        if (!v || !v.spent || !isId(v.key) || !is(HEX64, v.pub)) continue;
        if (is(HEX32, store.get("bk:" + v.key))) continue;
        const at = v.spentAt || 0, held = pending.get(v.key);
        if (!held || at > held.at) pending.set(v.key, { id: k.slice(4), at });
      }
      for (const [key, row] of pending) store.put("bk:" + key, row.id);
      for (const [k, v] of store.list("inv:")) {
        if (!v || v.spent !== true) continue;
        const id = k.slice(4);
        const bare = v.spentAt === undefined;
        if (!bare && now - v.spentAt <= KEEP_MS) continue;
        if (isId(v.key) && store.get("bk:" + v.key) === id) store.del("bk:" + v.key); /* plant:binding-drop */
        store.del(k);
      }
      /* A pooled certificate's kept refusal, past the grace's end: nothing of it stays. */
      for (const [k, v] of store.list("pr:")) if (!v || !(v.until > now)) store.del(k); /* plant:pooled-refused-prune */
      /* A dropped door request's key and person, past its window: nothing of it stays. */
      for (const [k, v] of store.list("dd:")) if (!doorDropLive(v, now)) store.del(k); /* plant:door-drop-prune */
      /* A put row no upload of this object holds was left by a request that died before its commit: its object is to be deleted. */
      for (const [k] of store.list("put:")) {
        let live = false;
        live = inFlight(k.slice(4)); /* plant:put-in-flight */
        if (!live) { store.del(k); store.put("orphan:" + k.slice(4), 1); } /* plant:put-reap */
      }
      for (const [k] of store.list("orphan:")) if (drop.indexOf(k.slice(7)) < 0) drop.push(k.slice(7));
      for (const [k] of store.list("ch:")) store.del(k); /* plant:challenge-drop */
      dropExpiredChallenges(now);
      store.put("blobs", store.list("blob:").length); /* plant:blob-recount */
    });
    return drop;
  }

  function orphan(obj) {
    store.atomic(() => { store.put("orphan:" + obj, 1); store.del("put:" + obj); });
  }

  /* Every object in the bucket has a row here from before its put: "put:" until the commit's blob row holds it, and "orphan:" from
     the moment it is to be deleted until a delete is made. A deleted object's rows go. */
  function record(obj, hold) {
    if (hold) hold.obj = obj;
    store.atomic(() => store.put("put:" + obj, clock()));
  }
  function forget(obj) {
    store.atomic(() => { store.del("put:" + obj); store.del("orphan:" + obj); });
  }

  /* The sweep is due once the service has ended the team, once a lead's team is gone by the clock, or, with no team left, while a missed
     object waits. */
  function sweepDue() {
    const team = store.get("team");
    if (team && Number.isSafeInteger(team.ended)) return true; /* plant:notice-sweeps */
    return team ? lapseOf(team, clock()).state === "gone" : store.list("orphan:").length > 0;
  }
  /* Every object the rows name: the blobs', those put and not yet committed, and those a delete missed. */
  function heldObjects() {
    const objs = new Set();
    for (const [, m] of store.list("blob:")) if (m && typeof m.obj === "string") objs.add(m.obj);
    for (const [, h] of store.list("held:")) if (h && typeof h.obj === "string") objs.add(h.obj);
    for (const [k] of store.list("put:")) objs.add(k.slice(4));
    for (const [k] of store.list("orphan:")) objs.add(k.slice(7));
    return [...objs];
  }
  /* Emptied, but for one mark: the lead's public key, so a later create of this id is taken only under that key, and the instant of
     the sweep it dates from (sweptAt), which its end counts from. A sweep that finds no team keeps a mark already written and its
     instant, so a missed delete's retry neither drops it nor moves its end. Nothing else of the team is kept.
     With nothing left to delete, the drop and the mark are one atomic step, so a throw between them leaves the team.
     A store or team the service ended is marked "ended", a swept mark like the others, whose end counts from sweptAt as theirs does; so is a
     team whose lead was removed (leadRemoved), so their key is not kept and makes the id again no more. */
  function wipe(left) {
    const team = store.get("team");
    const prior = store.get("swept"), priorAt = store.get("sweptAt");
    const leadPub = team && plain(team.lead) ? team.lead.pub : null;
    let mark = is(HEX64, leadPub) ? leadPub : (is(HEX64, prior) || prior === "ended" ? prior : null);
    if ((team && Number.isSafeInteger(team.ended)) || prior === "ended") mark = "ended"; /* plant:notice-ended-mark */
    if (is(HEX64, leadPub) && leadRemoved(leadPub)) mark = "ended"; /* plant:removed-swept-mark */
    const finish = () => {
      if (mark) store.put("swept", mark); /* plant:swept-mark */
      if (mark) store.put("sweptAt", !team && Number.isSafeInteger(priorAt) ? priorAt : clock());
    };
    if (!left.length && typeof store.clear === "function") {
      store.atomic(() => { store.clear(); finish(); }); /* plant:swept-atomic */
      return;
    }
    store.atomic(() => {
      for (const [k] of store.list("")) store.del(k);
      for (const obj of left) store.put("orphan:" + obj, 1);
      finish();
    });
  }
  /* When the team's alarm should next ring: the instant it turns lapsed while that lies ahead, and then the sweep (a person's store has
     none), or sooner the instant a removed desk is next due to be forgotten or an item passed on to an author is at its keep's end; or null with nothing to count from. */
  function alarmAt() {
    const team = store.get("team");
    if (!team) return null;
    const l = lapseOf(team, clock()), from = lapsedFrom(team);
    const lapse = from !== null && from > clock() ? from : l.swept;
    const gone = goneDue(), passes = store.list("pass:").map(([, m]) => passedEnds(m)); /* plant:passed-alarm */
    return [gone, ...passes].reduce((next, at) => (at !== null && (next === null || at < next) ? at : next), lapse);
  }
  /* A desk taken off a team is forgotten GONE_KEEP_MS after its removal (its gone: row deleted), unless the standing door holds
     licence refs, at which the row keeps out a certificate that desk held before. */
  function doorOpen() {
    const held = store.get("door");
    return plain(held) && Array.isArray(held.refs) && held.refs.length > 0;
  }
  function forgetGone() {
    const now = clock(), due = [];
    let doorHolds = false;
    doorHolds = doorOpen(); /* plant:gone-door-open */
    if (doorHolds) return 0;
    for (const [k, g] of store.list("gone:")) {
      const at = g && Number.isSafeInteger(g.at) ? g.at : 0;
      if (now - at >= GONE_KEEP_MS) due.push(k); /* plant:gone-keep */
    }
    if (due.length) store.atomic(() => { for (const k of due) store.del(k); });
    return due.length;
  }
  /* The instant the next removed desk is due to be forgotten: a row held by an open door is asked again a day on. */
  function goneDue() {
    const now = clock();
    let next = null;
    for (const [, g] of store.list("gone:")) {
      const at = g && Number.isSafeInteger(g.at) ? g.at : 0;
      const t = Math.max(at + GONE_KEEP_MS, now + (at + GONE_KEEP_MS <= now ? GONE_RECHECK_MS : 0));
      if (next === null || t < next) next = t;
    }
    return next;
  }
  const lapseState = () => lapseOf(store.get("team"), clock()).state;
  /* The next instant the lapse changes while sockets are open: working to read-only, read-only to gone, or a trial's end. */
  function nextLapse() {
    const team = store.get("team");
    if (!team) return null;
    const now = clock(), l = lapseOf(team, now), times = [];
    if (l.readOnly !== null && l.readOnly > now) times.push(l.readOnly);
    if (l.swept !== null && l.swept > now) times.push(l.swept);
    if ((paidEnd(team) === null || storeRow(team)) && l.until !== null && l.until > now) times.push(l.until);
    return times.length ? Math.min.apply(null, times) : null;
  }

  /* Whether this object holds the team of that id: the question the object asks before it awaits a body. */
  const hasTeam = rt => teamOf(rt) !== null;

  return { create, renew, lead, notice, devices, enrol, leave, whole, invites, door, authors, passed, passedAct, challenge, session, sessionOf, sessionByHash, since, blobFor, admit, judge, reserve, unreserve, commit,
    prune, orphan, record, forget, sweepDue, heldObjects, wipe, alarmAt, forgetGone, passedRows, nextLapse, lapseState, lapseGate, parseMeta, readGate, socketEnds, socketHears, hasTeam };
}

module.exports = {
  ADDRESSED_MAX, ADDRESSED_BYTES, CHALLENGE_MS, CHALLENGE_SHARE, SESSION_MS, CALL_SKEW_MS, DELEGATION_MAX_MS, KEEP_MS, REMOVED_KEEP_MS, GONE_KEEP_MS, SWEPT_KEEP_MS, INVITE_UPLOAD_MAX, BLOB_MIN, BLOBS_MAX,
  SESSIONS_MAX, SESSION_SHARE, KEYS_MAX, SINCE_MAX, SINCE_ROWS_MAX, ROOT_PUB, GRANT_MAX_MS, WORK_AFTER_MS, READ_AFTER_MS, TRIAL_KEEP_MS, lapseOf, keptGrant, canon, createBytes, create2Bytes, devicesBytes, invitesBytes, helloBytes,
  LEAD_PREFIX, leadBytes, judgeLead,
  DOOR_REFS_MAX, DOOR_CERT_MAX, DOOR_LIVE_MAX, DOOR_MOVE_LIVE_MAX, DOOR_PER_PERSON, DOOR_PER_ADDRESS, DOOR_RATE_MAX, DOOR_RATE_MS, DOOR_UNSENT_MS, DOOR_TRY_SHARE, CERT_SPAN_MS, SEAT_MARGIN_MS, POOLED_GRACE_MS, SEAT_QUIET_MS, FREED_MAX,
  doorBytes, doorHelloBytes, authorsBytes, passedBytes, passedItemBytes, passedAnswerBytes, PASSED_ROWS, PASSED_KEPT, PASSED_SAID, certBytes, certWhy, storeDevicesBytes, enrolBytes, leaveBytes, wholeBytes, STORE_DEVICES_MAX,
  STORE_GRANT_KIND, STORE_CERT_KIND, STORE_CERT_SPAN_MS, NOTICE_KIND, storeCertBytes, storeCertWhy, noticeBytes, noticeWhy,
  MOVE_KIND, MOVE_FIELDS, moveBytes, moveWhy,
  grantBytes, delegationBytes, revocationBytes, revokedKeysOf, acceptRevocations, grantWhy, grantOk, judgeCreate, isFresh, keyMatches, deskKeyMatches, deskIdOf, migrateDeskIds, MIGRATED, leadKeyMatches, parseMeta,
  createCore,
};
