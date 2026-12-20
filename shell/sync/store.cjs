"use strict";
/* A PERSON'S STORE: the store's content key K and lead key S are kept by the licence service with the person's account, one row for each
   kind of copy, made once by the first computer that finds no row and handed to a later one after a sign-in in its browser, with nothing
   typed. The relay holds only what K sealed and opens no session without the store certificate the service hands this person's signed-in
   computer. Driven through what its caller passes in, so legs run it over stand-ins. */
const crypto = require("node:crypto");

const KEY_KIND = "etiuda-store-key";
const TEXT_MAX = 64 * 1024;
const HEX32 = /^[0-9a-f]{32}$/, HEX64 = /^[0-9a-f]{64}$/;
const SPKI = Buffer.from("302a300506032b6570032100", "hex"), PKCS8 = Buffer.from("302e020100300506032b657004220420", "hex");

/* ---- the keeper: the row of one kind of copy at the licence service's store/keys --------------------------------------------
   KINDS: "own" the person's synced copy, "company" the one their organisation's licence holds, "lead" a team leader's key and teams
   (a Studio's alone; the service refuses it to a desk). `ask(body)` signs body (keysBytes) with what the caller is, posts it and answers
   {status, bytes}, throwing where unreached; `body` is {kind, act}, with `keys` {k, s, rt, url} and `base` where the act has them.
   read() answers {ok: true, rev, rt, ended, keys, sealed}: rt "" where there is no row, keys null where the row ended or where the service
   keeps them back (sealed: this computer's sign-in in the browser is older than an hour). create(keys) writes where no live row is,
   replace(keys, base) and end(base) only over the revision named: {ok: true, rev}, or {ok: false, why}, "taken" or "moved" where the row is
   another by now. `why` else is "browser" where a replace or an end wants a sign-in in the browser within the hour (a create does not), "teams" where a
   leader's row is asked to end while a team of theirs stands, the
   service's own "signin", "store" or "stale", "refused" for a request it never takes, or "unreached", a row it cannot open included. */
const KINDS = ["own", "company", "lead"];
const KEYS_LINE = "etiuda-licence-store-keys";
/* The bytes a store/keys body is signed over, the service's own (requests.mjs storeKeysBytes): its line, from, key, kind, act and t, then
   "keys:" and k, s, rt and url, then "base:" and the revision, each where the act has it. */
function keysBytes(b) {
  return Buffer.from([KEYS_LINE, b.from, b.key, b.kind, b.act, b.t].concat(b.keys === undefined ? [] : ["keys:" + b.keys.k, b.keys.s, b.keys.rt, b.keys.url], b.base === undefined ? [] : ["base:" + b.base])
    .map(String).join("\n"), "utf8");
}
const keysOnly = k => ({ k: k.k, s: k.s, rt: k.rt, url: k.url });
function keeper(o) {
  async function asked(body) {
    let res = null, j = null;
    try { res = await o.ask(Object.assign({ kind: o.kind }, body)); } catch { return { why: "unreached" }; }
    try { j = JSON.parse(Buffer.from(res && res.bytes ? res.bytes : []).toString("utf8")); } catch { j = null; }
    if (!j || typeof j !== "object" || Array.isArray(j)) return { why: "unreached" };
    if (res.status === 200 && j.ok === true && Number.isSafeInteger(j.rev) && j.rev >= 0) return { j };
    if (res.status === 409 && ["taken", "moved", "teams"].indexOf(j.reason) >= 0) return { why: j.reason };
    if (res.status === 403 && j.reason === "fresh") return { why: "browser" }; /* plant:replace-asks */
    if ((res.status === 401 || res.status === 403) && ["signin", "store", "stale"].indexOf(j.reason) >= 0) return { why: j.reason };
    return { why: res.status === 400 ? "refused" : "unreached" };
  }
  const put = async body => {
    const a = await asked(body);
    return !a.why ? { ok: true, rev: a.j.rev } : { ok: false, why: a.why };
  };
  return {
    kind: o.kind,
    async read() {
      const a = await asked({ act: "read" });
      if (a.why) return { ok: false, why: a.why };
      const rt = HEX32.test(String(a.j.rt)) ? a.j.rt : "", ended = a.j.ended === true;
      const keys = !ended && rt ? keysRead(a.j.keys) : null, mine = keys && keys.rt === rt ? keys : null;
      /* Kept back, or handed in a shape this version cannot read: a row stands either way, and nothing is made in its place. */
      return { ok: true, rev: a.j.rev, rt, ended, keys: mine, sealed: !ended && !mine && (!!rt || a.j.sealed === true || a.j.rev > 0) }; /* plant:sealed-is-a-row */
    },
    create: keys => put({ act: "create", keys: keysOnly(keys) }),
    replace: (keys, base) => put({ act: "replace", keys: keysOnly(keys), base }),
    end: base => put({ act: "end", base }),
  };
}

/* ---- the keys as a computer seals them for itself ---------------------------------------------------------------------- */
const pubOf = seedHex => crypto.createPublicKey(crypto.createPrivateKey({ key: Buffer.concat([PKCS8, Buffer.from(seedHex, "hex")]), format: "der", type: "pkcs8" }))
  .export({ type: "spki", format: "der" }).subarray(SPKI.length).toString("hex");
/* K the content key, S the lead key's seed, the relay team id and address, and the kind of copy they open where it is known. The list of the
   person's computers is the relay's alone (storeRoster), never kept here. */
function keyText(k) {
  return JSON.stringify(Object.assign({ kind: KEY_KIND, format: 1, k: k.k, s: k.s, rt: k.rt, url: k.url }, KINDS.indexOf(k.kind) >= 0 ? { of: k.kind } : {})); /* plant:key-older */
}
function keysRead(j) {
  if (!j || typeof j !== "object" || !HEX64.test(String(j.k)) || !HEX64.test(String(j.s))
    || !HEX32.test(String(j.rt)) || typeof j.url !== "string" || !/^https:\/\/[a-z0-9.-]+\/[a-z0-9/-]*$/.test(j.url)) return null;
  return keysOnly(j);
}
function keyRead(text) {
  let j = null;
  try { j = typeof text === "string" && text.length <= TEXT_MAX ? JSON.parse(text) : null; } catch { j = null; }
  const k = j && j.kind === KEY_KIND && j.format === 1 ? keysRead(j) : null;
  return k && KINDS.indexOf(j.of) >= 0 ? Object.assign(k, { kind: j.of }) : k;
}
/* The keys of a leave still owed, as they are sealed: keyText, with `leaveRev` the list revision the leave was decided on. One
   written without it names none. */
function owedText(k) {
  return Number.isSafeInteger(k.leaveRev) ? JSON.stringify(Object.assign(JSON.parse(keyText(k)), { leaveRev: k.leaveRev })) : keyText(k);
}
function owedRead(text) {
  const k = keyRead(text), rev = k ? JSON.parse(text).leaveRev : undefined;
  return k && Number.isSafeInteger(rev) && rev >= 0 ? Object.assign(k, { leaveRev: rev }) : k;
}
function freshKeys(rand, url) {
  return { k: rand(32).toString("hex"), s: rand(32).toString("hex"), rt: rand(16).toString("hex"), url };
}

/* ---- the relay's list of the person's computers ------------------------------------------------------------------------
   Each computer enrols only itself, S and its own key signing these bytes, the relay's own (relay/core.cjs enrolBytes),
   with on where the person turned sync on here; and leaves only by itself, its own key signing leaveBytes, with the list revision the leave
   was decided on where it names one. */
const canonKey = key => JSON.stringify({ desk: key.desk, id: key.id, pub: key.pub });
const enrolBytes = (rt, t, key, on) => Buffer.from("etiuda-relay-store-enrol\n" + rt + "\n" + t + "\n" + canonKey(key) + (on === true ? "\non" : ""), "utf8");
const leaveBytes = (rt, t, keyId, rev) => Buffer.from("etiuda-relay-store-leave\n" + rt + "\n" + t + "\n" + keyId + (rev === undefined ? "" : "\nrev " + rev), "utf8");
/* The word that the relay holds this computer's whole place, by its own key (relay/core.cjs wholeBytes). */
const wholeBytes = (rt, t, keyId) => Buffer.from("etiuda-relay-store-whole\n" + rt + "\n" + t + "\n" + keyId, "utf8");
const HEX128 = /^[0-9a-f]{128}$/;
/* The roster this computer judges blobs by: the entries of the relay's list whose enrolment S signed, so the relay alone adds no writer
   (and none it could add reads anything, the blobs being sealed under K, which the relay never holds). Each {id, pub, desk}, with `back`,
   the relay's own unsigned mark, while that computer has not said its whole place is there. */
function storeRoster(keys, list) {
  const sPub = crypto.createPublicKey({ key: Buffer.concat([SPKI, Buffer.from(pubOf(keys.s), "hex")]), format: "der", type: "spki" });
  const out = [], seen = new Set();
  for (const e of Array.isArray(list) ? list : []) {
    if (!e || typeof e !== "object" || typeof e.id !== "string" || !HEX64.test(String(e.pub)) || typeof e.desk !== "string" || seen.has(e.id)) continue;
    if (!Number.isSafeInteger(e.t) || !HEX128.test(String(e.sig))) continue;
    let signed = true;
    try { signed = crypto.verify(null, enrolBytes(keys.rt, e.t, e, e.on === true), sPub, Buffer.from(e.sig, "hex")); /* plant:roster-signed */ } catch { signed = false; }
    if (!signed) continue;
    seen.add(e.id);
    out.push(Object.assign({ id: e.id, pub: e.pub, desk: e.desk }, e.back === true ? { back: true } : {}));
  }
  return out;
}
/* Why the relay took this computer off: "capped" (the cap of 64, it the least recently seen) or "taken-off" (by another computer). */
const REMOVED = ["capped", "taken-off"];
/* A store as this computer's own state names it (removed, listed), never by its relay team id in the clear. */
const storeTag = rt => crypto.createHash("sha256").update("etiuda-store-tag\n" + String(rt), "utf8").digest("hex").slice(0, 32);

/* ---- whether sync is on (decision 52) ----------------------------------------------------------------------------------
   On a computer the company manages, sync is off unless its PersonalStore policy turns it on ("on", the person's own store; or
   "company", the company's), and the policy holds the switch; everywhere else it is on from sign-in, unless the person turned it
   off. {on, company, held}: held where the policy, not the person, decides. */
function storePolicy(managed, policy, personOff) {
  const p = typeof policy === "string" ? policy.toLowerCase() : "";
  if (p === "off") return { on: false, company: false, held: true };
  if (p === "on" || p === "company") return { on: true, company: p === "company", held: true };
  if (managed === true) return { on: false, company: false, held: true }; /* plant:policy-managed */
  return { on: personOff !== true, company: false, held: false };
}

/* ---- one look: the row read, its keys adopted or made, and this computer enrolled -----------------------------------------
   `io`: keeper (above), local() and keep(keys) (this computer's own sealed copy, or null), grant(rt, sPub) the licence service's
   store grant {grant, store} or {why}, relay.create(keys, grant), relay.renew(keys, grant), relay.enrol(keys, store, on) (this computer
   on the relay's list, signed by S and by its own key), me {id, pub, desk} this computer's key at the relay, url the relay's address, rand(n).
   Answers {state: "on", keys, store}, {state: "ended"} where the person turned sync off everywhere, or {state: "paused", why, made} where
   the service or relay was not reached or refused; `why` "browser" where the service keeps the keys back and this computer has none of
   its own for that row: only the person's sign-in in the browser brings them. A "lead" store is never ended or replaced from here: one
   ended answers "ended", and one the relay holds no more is paused, `why` "gone", for its Studio to judge. It shows nothing and asks nothing. */
async function storeLook(io) {
  const read = await io.keeper.read();
  if (!read.ok) return { state: "paused", why: read.why };
  /* The person turned sync off everywhere: this computer turns off too, unless the person has turned it on here since (io.fresh),
     where a new store is made over the ended row. */
  const kind = io.keeper.kind, lead = kind === "lead";
  if (read.ended && (io.fresh !== true || lead)) return { state: "ended" }; /* plant:ended-off */
  /* The relay holds the store the row names no more (io.gone, its id; swept, or ended by the service): it is replaced as an ended one is. */
  const gone = !read.ended && !!io.gone && read.rt === io.gone, over = read.ended || gone;
  /* This computer's own copy, unless it opens another kind of copy than the one looked at; one sealed before kinds were is of either. */
  let local = over ? null : io.local();
  if (local && local.kind && local.kind !== kind) local = null; /* plant:local-kind */
  if (gone && lead) return { state: "paused", why: "gone", keys: read.keys || undefined }; /* plant:lead-never-replaced */
  let row = read, made = false, lost = false;
  if (over || (!read.rt && !read.sealed)) {
    /* No live row, or one whose store is gone, which alone is replaced. The keys this computer holds already become it, so no other starts afresh; with none, new ones do, sealed here before
       they are asked for: an answer lost, or a row written and then kept back, still finds them here. Over a row that stands they are
       sealed only once written, or once that may have been. */
    const mine = local || Object.assign(freshKeys(io.rand, io.url), { kind }); /* plant:row-from-own */
    if (!local) made = true; /* plant:made */
    if (made && !gone) io.keep(mine);
    const put = gone ? await io.keeper.replace(mine, read.rev) : await io.keeper.create(mine); /* plant:gone-replaced */
    if (gone && !put.ok && put.why !== "unreached") made = false;
    if (gone && made) io.keep(mine);
    if (put.ok) row = { rt: mine.rt, keys: mine };
    /* Another computer's was first: read again, so both end on the row that stands. */
    else if (put.why === "taken" || put.why === "moved") {
      row = await io.keeper.read();
      if (!row.ok) return { state: "paused", why: row.why };
      if (row.ended || (!row.rt && !row.sealed)) return { state: "paused", why: "unreached" };
      /* Keys made here that lost the race opened nothing, so they are not kept as this computer's. */
      lost = made && !gone && row.rt !== mine.rt;
      if (lost) io.keep(null); /* plant:lost-keys-dropped */
      made = made && row.rt === mine.rt;
    } else return Object.assign({ state: "paused", why: put.why }, gone && !made ? {} : { keys: mine, made });
    local = lost ? null : mine;
  }
  const held = !!local && local.rt === row.rt, keys = row.keys || (held ? local : null); /* plant:own-copy-same-row */
  /* The row names another store than this computer's keys open: they were replaced elsewhere, which is no turning off. */
  const moved = !!local && !!row.rt && local.rt !== row.rt;
  if (!keys) return { state: "paused", why: moved ? "replaced" : "browser" }; /* plant:sealed-asks */
  /* A store this computer made whose grant or making at the relay did not finish (io.made, the relay team id the last look answered as made)
     is still its own to make: the next look says it replaces and makes it. */
  made = made || (!!io.made && keys.rt === io.made); /* plant:made-named */
  /* Taken off by the relay (io.removed, "<storeTag>:<why>" kept from that look): this computer asks nothing of that store until the person turns
     sync on here (io.fresh), so a computer the cap dropped does not drop another at its next look. A policy holding sync on (io.heldOn)
     stands for the person's On, the switch being the policy's. */
  let own = io.fresh === true;
  own = own || io.heldOn === true; /* plant:held-on */
  const tag = storeTag(keys.rt);
  const off = typeof io.removed === "string" && io.removed.indexOf(tag + ":") === 0 ? io.removed.slice(tag.length + 1) : "";
  if (off && !own) return { state: "paused", why: off, keys, removed: io.removed }; /* plant:store-removed */
  const sPub = pubOf(keys.s);
  /* Only the computer that made the store says it replaces the person's others of its kind (the service ends them). */
  const got = await io.grant(keys.rt, sPub, { replace: made && !lead }); /* plant:lead-ends-none */
  if (got && got.why === "ended" && !io.gone) return storeLook(Object.assign({}, io, { gone: keys.rt })); /* plant:store-remake-ended */
  if (!got || got.why || !got.grant) return { state: "paused", why: got && got.why ? got.why : "unreached", keys, made };
  /* Sealed here only once the service grants the store to the person signed in, so keys it refuses never replace this computer's own. */
  if (!local || local.kind !== kind || keyText(keysOnly(local)) !== keyText(keysOnly(keys))) io.keep(Object.assign(keysOnly(keys), { kind })); /* plant:keep-granted */
  if (made) {
    const c = await io.relay.create(keys, got.grant);
    if (!c.ok) return { state: "paused", why: c.why || "relay", keys, made };
  }
  /* Every other look hands the relay the grant it was given, so the store lapses from the person's last seat and not from its making; a
     renewal refused for any other reason changes nothing here and is asked again at the next look. */
  else if (typeof io.relay.renew === "function") {
    let r = null;
    r = await Promise.resolve(io.relay.renew(keys, got.grant)).catch(() => null); /* plant:store-renew */
    /* Keys first met at this look: their store may only be about to be made by the computer that wrote them, so this one asks to make that same
       store, which the relay refuses for one the service ended. */
    if (r && r.ok === false && r.why === "not-enrolled" && !held) r = await Promise.resolve(io.relay.create(keys, got.grant)).then(c => (c && c.ok ? c : r), () => r); /* plant:store-first-made */
    /* Swept while every computer was away, or a seat regained after the sweep: a fresh store, once, which this computer's sync fills. */
    if (r && r.ok === false && r.why === "not-enrolled" && !io.gone) return storeLook(Object.assign({}, io, { gone: keys.rt })); /* plant:store-remake */
  }
  /* This computer enrols itself at every look ("I am here"), and the relay answers its list, which is the roster. No other computer is
     named. */
  let on = false;
  on = own; /* plant:enrol-on */
  const e = await io.relay.enrol(keys, got.store, on);
  if (!e || !e.ok) {
    const why = e && e.why ? String(e.why) : "relay";
    return REMOVED.indexOf(why) >= 0 ? { state: "paused", why, keys, made, removed: tag + ":" + why } : { state: "paused", why, keys, made };
  }
  /* A list behind the last this computer took of that store (io.listed, "<storeTag>:<rev>"), or one not naming this computer as S signed it,
     is not taken: the look is tried again as one the relay did not answer. */
  const last = typeof io.listed === "string" && io.listed.indexOf(tag + ":") === 0 ? Number(io.listed.slice(tag.length + 1)) : 0;
  if (!Number.isSafeInteger(e.rev) || e.rev < 0 || e.rev < last) return { state: "paused", why: "relay", keys, made }; /* plant:roster-behind */
  const devices = storeRoster(keys, e.keys);
  if (!devices.some(d => d.pub === io.me.pub)) return { state: "paused", why: "relay", keys, made }; /* plant:roster-mine */
  return { state: "on", keys: Object.assign({}, keys, { devices, rev: Math.max(1, e.rev) }), store: got.store, made, listed: tag + ":" + e.rev };
}

/* ---- this computer leaves the store (This computer): its own call to the relay, signed by its own key alone; the row is neither read
   nor written. `io`: keys (this computer's last copy), relay.leave(keys). {ok: true} where the relay lists it no more or has no such
   store; else {ok: false, why}. `done` where nothing is left to send: also a list moved since the leave was decided, on which this computer stays. */
async function storeLeave(io) {
  let d = null;
  d = await io.relay.leave(io.keys); /* plant:leave-self */
  return d && (d.ok || d.why === "not-enrolled") ? { ok: true, done: true } : { ok: false, why: (d && d.why) || "relay", done: !!d && d.why === "list-moved" };
}

/* ---- what the desk says, once: a reason it says the first time it meets it and not again until another, or sync, comes ---- */
function sayOnce(kept, look) {
  let why = look && look.state === "unavailable" ? look.why : "";
  why = why || (look && look.state === "paused" && REMOVED.indexOf(look.why) >= 0 ? look.why : ""); /* plant:say-removed */
  /* Offline is not a reason to speak: the desk syncs when it is back, and the row stays as it was. */
  if (!why || why === "offline") return { say: null, kept: why === "offline" ? kept : "" };
  if (why === kept) return { say: null, kept }; /* plant:say-once */
  return { say: why, kept: why };
}

/* ---- the look tried again by itself, after one that failed for a passing reason: the licence service or the relay not
   answering, or the relay's rate. The gap before try `tries` (from 0), growing, and 0 once LOOK_AGAIN_MS is spent or for any other
   answer; a sign-in, a renewal or the switch looks again in any case. Pure. ---- */
const LOOK_AGAIN_MS = [60e3, 120e3, 240e3, 480e3, 960e3, 1920e3, 3840e3];
const PASSING = ["offline", "unreached", "relay", "rate"];
function lookAgainIn(look, tries) {
  if (!look || (look.state !== "unavailable" && look.state !== "paused") || PASSING.indexOf(String(look.why)) < 0) return 0; /* plant:again-passing */
  return Number.isSafeInteger(tries) && tries >= 0 && tries < LOOK_AGAIN_MS.length ? LOOK_AGAIN_MS[tries] : 0; /* plant:again-bound */
}

/* ---- the honest pause: a store certificate lapsed pauses sync; the row speaks only after PAUSE_SAY_MS ---- */
const PAUSE_SAY_MS = 3 * 24 * 60 * 60 * 1000;
function pausedLine(cert, now, signinRefused) {
  if (signinRefused === true || !cert || !Number.isSafeInteger(cert.until) || now < cert.until) return null;
  return now - cert.until >= PAUSE_SAY_MS ? { since: cert.until } : null; /* plant:pause-days */
}

/* ---- what the page is told: the Account row's line and the one thing said once -------------------------------------------
   `o`: provider (the signed-in one, "" for none), pol (storePolicy's answer), look (the last look's {state, why} or null), until (the
   last store certificate's end), now, signinRefused, conflicts (cards kept in two versions), say (what waits to be said once), owed
   (a Turn off everywhere the licence service has not answered yet), seatless (the account's seat refused at its last renewal), full
   (the store's room at the relay refused a write, roomNext), again (when the look is tried again by itself, 0 where no try is set),
   looking (a look runs now), ever (a look has found sync on on this computer before), anew (a new store made here over a
   row another computer ended, policy holding sync on), marked (why the person's row was not ended by a Turn off everywhere:
   "signin", "browser", "refused" or "unreached", "" where nothing waits; line "marking", said after "ending").
   Answers {shown, line, on, held, why, since, say, at}: line "org-off" where policy keeps sync off, "off" where the person turned it off,
   "unavailable" where this computer keeps no key (its `why`: "keyring", or "" where it seals nothing for real), "noseat", "anew", "first" and "checking" (a look
   running), "signin-refused", "again" and "spent" (a passing failure, `why` its reason), "refused" (`why` "signin", "store", "stale",
   "browser", the person's own sign-in being what brings the keys, "replaced", the same for keys replaced on another computer, or "relay"),
   "paused" after PAUSE_SAY_MS, "lapsed" before it, "unconnected" (no look yet in this run, none had sync on here before), "resuming" (the same, one had), "full", "conflict" (a version kept aside),
   else "on", the first that holds in that order. Nothing of a key, a store or a token. Pure. */
function storeRow(o) {
  if (o.provider !== "microsoft" && o.provider !== "google") return { shown: false };
  const pol = o.pol || {}, say = typeof o.say === "string" ? o.say : "";
  if (o.ask === true && !(pol.held && !pol.on)) return { shown: true, line: "ask", on: false, held: false, why: "", since: 0, say: "" }; /* plant:row-ask */
  if (!pol.on && !pol.held && o.owed === true) return { shown: true, line: "ending", on: false, held: false, why: "", since: 0, say: "" };
  if (!pol.on && !pol.held && typeof o.marked === "string" && o.marked) return { shown: true, line: "marking", on: false, held: false, why: o.marked, since: 0, say: "" }; /* plant:row-marking */
  if (!pol.on) return { shown: true, line: pol.held ? "org-off" : "off", on: false, held: pol.held === true, why: "", since: 0, say: "" };
  const base = { shown: true, on: true, held: pol.held === true, why: "", since: 0, say };
  const look = o.look;
  if (look && look.state === "unavailable" && look.why !== "offline") return Object.assign(base, { line: "unavailable", why: String(look.why || "") });
  if (o.seatless === true) return Object.assign(base, { line: "noseat" }); /* plant:row-noseat */
  /* A look running: "first" where none has had sync on here yet (ever), else "checking"; "anew" where it makes a new store over an ended
     mark under a policy holding sync on, said again once that look is on, below a conflict and the room full. */
  if (o.looking === true) return Object.assign(base, { line: o.anew === true ? "anew" : o.ever === true ? "checking" : "first" }); /* plant:row-looking */
  /* Signing in refused at the service: nothing syncs once no look holds a current certificate, and nothing renews one until it works. */
  if (o.signinRefused === true && !(look && look.state === "on" && Number(o.now) < Number(o.until))) return Object.assign(base, { line: "signin-refused" }); /* plant:row-signin-refused */
  /* Taken off by the relay: "removed", why "cap" or "other", the switch shown off, as the person's own On is the way back. */
  if (look && look.state === "paused" && REMOVED.indexOf(look.why) >= 0) return Object.assign(base, { line: "removed", on: false, why: look.why === "capped" ? "cap" : "other" }); /* plant:row-removed */
  /* A look failed for a passing reason: "again" while a try is set (`at` its time), "spent" once none is, the daily renewal's look left. */
  const passing = !!look && (look.state === "unavailable" || look.state === "paused") && PASSING.indexOf(String(look.why)) >= 0;
  if (passing) return Object.assign(base, Number(o.again) > 0 ? { line: "again", why: String(look.why), at: Number(o.again) } : { line: "spent", why: String(look.why) }); /* plant:row-passing */
  /* Refused by the licence service ("signin", "store") or the relay (its own reason, told only as "relay"): looked at again by the daily
     renewal, Check now, a sign-in or the switch, never by the short tries. */
  if (look && look.state === "paused") return Object.assign(base, { line: "refused", why: look.why === "signin" || look.why === "store" || look.why === "stale" || look.why === "browser" || look.why === "replaced" ? look.why : "relay" }); /* plant:row-refused */
  /* A pause and the room full say changes are not reaching the store, so each is said over a conflict, which says nothing is lost. */
  /* An end of 0 is no certificate, never a date. */
  const p = Number(o.until) > 0 ? pausedLine({ until: o.until }, o.now, o.signinRefused) : null; /* plant:row-no-date */
  if (p) return Object.assign(base, { line: "paused", since: p.since });
  /* A lapse under PAUSE_SAY_MS, no reason known: nothing syncs on a certificate that has ended. */
  if (Number.isSafeInteger(o.until) && o.until > 0 && o.now >= o.until) return Object.assign(base, { line: "lapsed" }); /* plant:row-lapsed */
  /* No look yet in this run: nothing syncs until the first, which the start's renewal makes. "resuming" where a look found sync on here
     before (ever), "unconnected" where none has. */
  if (!look && o.ever === true) return Object.assign(base, { line: "resuming" }); /* plant:row-resuming */
  if (!look) return Object.assign(base, { line: "unconnected" }); /* plant:row-unconnected */
  if (Number(o.conflicts) > 0 && o.full !== true) return Object.assign(base, { line: "conflict" }); /* plant:row-conflict */
  return Object.assign(base, { line: o.full === true ? "full" : o.anew === true && !!look && look.state === "on" ? "anew" : "on" }); /* plant:row-full */ /* plant:row-anew */
}
/* The store's room: full once the relay (or the channel's own count) refuses a write as "team-size", the changes staying owed on this
   computer, and no longer once a write is taken (reason ""); any other refusal leaves it as it was. */
function roomNext(full, reason) {
  if (reason === "team-size") return true;
  return reason === "" ? false : full === true;
}
/* Said once, from the account control: "on" at the first look that finds sync on on this computer, where that look made the person's
   store (a second computer, or a store made afresh later, says nothing); `told` whether this computer has had its first such look. */
function firstSay(told, look) {
  if (told === true || !look || look.state !== "on") return { say: "", told: told === true };
  return { say: look.made === true ? "on" : "", told: true }; /* plant:first-say */
}

module.exports = { KEY_KIND, KINDS, keeper, keysBytes, PAUSE_SAY_MS, LOOK_AGAIN_MS, lookAgainIn, keyText, keyRead, owedText, owedRead,
  freshKeys, pubOf, enrolBytes, leaveBytes, wholeBytes, storeRoster, storeTag, storePolicy, storeLook, storeLeave, sayOnce, pausedLine, storeRow, roomNext, firstSay };
