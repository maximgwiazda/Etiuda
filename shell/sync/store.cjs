"use strict";
/* A PERSON'S STORE ON THE DESK: the store's content key K and lead key S live in the person's own Microsoft or Google folder, made
   once by the first computer that finds no key file and read by every later one, with nothing shown and nothing typed. The relay
   holds only what K sealed and opens no session without the store certificate the licence service hands this person's signed-in
   computer. Driven through what its caller passes in, so legs run it over stand-ins. */
const crypto = require("node:crypto");

const KEY_FILE = "etiuda-store.json";
const KEY_KIND = "etiuda-store-key";
const FILE_MAX = 64 * 1024;
const HEX32 = /^[0-9a-f]{32}$/, HEX64 = /^[0-9a-f]{64}$/;
const SPKI = Buffer.from("302a300506032b6570032100", "hex"), PKCS8 = Buffer.from("302e020100300506032b657004220420", "hex");

const GRAPH = "https://graph.microsoft.com/v1.0/me/drive/special/approot";
const DRIVE = "https://www.googleapis.com/drive/v3/files";
const DRIVE_UPLOAD = "https://www.googleapis.com/upload/drive/v3/files";

/* ---- the folder: one interface over OneDrive's App Folder and Google Drive's appDataFolder -------------------------------
   read() answers {ok: true, text} or {ok: true, text: null} where there is no key file, or {ok: false, why}; write(text) answers
   {ok: true} or {ok: false, why}, and create(text) writes only where no file is there yet, answering {ok: false, why: "taken"}
   where one is. `why` is one of: offline, no-drive (no OneDrive, or Drive switched off by the organisation), app (Drive not switched
   on for Etiuda's own registration), consent (the folder not allowed at sign-in), full, refused. `ask(method, url, headers, body)` answers {status, bytes} and throws when unreached. */
const textOf = r => Buffer.from(r && r.bytes ? r.bytes : []).toString("utf8");
function jsonOf(r) { try { return JSON.parse(textOf(r)); } catch { return null; } }
async function asked(ask, method, url, headers, body) {
  try { return { res: await ask(method, url, headers, body) }; } catch { return { why: "offline" }; }
}
/* A Graph answer that is not success, by what Microsoft documents: 401 or 403 for a token the folder was not allowed, 404 on the
   drive itself for a user with no OneDrive, 507 for a full drive. */
function graphWhy(res, onDrive) {
  const s = res.status, j = jsonOf(res), code = j && j.error && typeof j.error.code === "string" ? j.error.code : "";
  if (s === 507 || code === "quotaLimitReached" || code === "insufficientStorage") return "full";
  /* Throttled or down: offline, tried again at the next look, never a reason the person is told. */
  if (s === 429 || s >= 500) return "offline"; /* plant:graph-transient */
  if (s === 401 || code === "accessDenied" || /scope|consent/i.test(code)) return "consent";
  if (s === 403) return "consent";
  if (s === 404 && onDrive) return "no-drive";
  return "refused";
}
function graphFolder(o) {
  const auth = () => ({ authorization: "Bearer " + o.token() });
  const fileUrl = GRAPH + ":/" + KEY_FILE + ":/content";
  async function drive() {
    const a = await asked(o.ask, "GET", GRAPH, auth());
    if (a.why) return a.why;
    return a.res.status === 200 ? null : graphWhy(a.res, true);
  }
  return {
    kind: "microsoft",
    async read() {
      const d = await drive();
      if (d) return { ok: false, why: d };
      const a = await asked(o.ask, "GET", fileUrl, auth());
      if (a.why) return { ok: false, why: a.why };
      if (a.res.status === 404) return { ok: true, text: null };
      if (a.res.status !== 200) return { ok: false, why: graphWhy(a.res, false) };
      return a.res.bytes && a.res.bytes.length > FILE_MAX ? { ok: false, why: "refused" } : { ok: true, text: textOf(a.res) };
    },
    async write(text) { return put(fileUrl, text); },
    async create(text) { return put(fileUrl + "?@microsoft.graph.conflictBehavior=fail", text); },
  };
  async function put(url, text) {
    const a = await asked(o.ask, "PUT", url, Object.assign({ "content-type": "application/json" }, auth()), Buffer.from(text, "utf8"));
    if (a.why) return { ok: false, why: a.why };
    if (a.res.status === 200 || a.res.status === 201) return { ok: true };
    if (a.res.status === 409) return { ok: false, why: "taken" };
    return { ok: false, why: graphWhy(a.res, false) };
  }
}
/* A Drive answer that is not success, by Google's documented reasons: insufficient permissions for a scope not granted, the domain's
   policy or Drive switched off for a Workspace user, the storage quota. */
function driveWhy(res) {
  const j = jsonOf(res), errs = j && j.error && Array.isArray(j.error.errors) ? j.error.errors : [];
  const reasons = errs.map(e => String(e && e.reason || ""));
  if (reasons.some(r => r === "storageQuotaExceeded" || r === "quotaExceeded")) return "full";
  if (res.status === 429 || res.status >= 500 || reasons.some(r => r === "rateLimitExceeded" || r === "userRateLimitExceeded" || r === "backendError")) return "offline"; /* plant:drive-transient */
  if (reasons.some(r => r === "insufficientPermissions" || r === "insufficientScopes") || res.status === 401) return "consent";
  /* Drive not switched on for Etiuda's own registration with Google: Etiuda's to mend, never the person's organisation. */
  const details = j && j.error && Array.isArray(j.error.details) ? j.error.details.map(d => String(d && d.reason || "")) : [];
  if (reasons.some(r => r === "accessNotConfigured" || r === "dailyLimitExceededUnreg") || details.indexOf("SERVICE_DISABLED") >= 0) return "app"; /* plant:drive-app */
  if (reasons.some(r => r === "domainPolicy" || r === "notAccessibleForUser")) return "no-drive";
  return "refused"; /* plant:drive-other-403 */
}
function driveFolder(o) {
  const auth = () => ({ authorization: "Bearer " + o.token() });
  /* Oldest first, so two computers that each made a file in the same instant both read the one made first. */
  const listUrl = DRIVE + "?spaces=appDataFolder&orderBy=createdTime&fields=files(id,createdTime)&q=" + encodeURIComponent("name = '" + KEY_FILE + "'");
  async function idOf() {
    const a = await asked(o.ask, "GET", listUrl, auth());
    if (a.why) return { why: a.why };
    if (a.res.status !== 200) return { why: driveWhy(a.res) };
    const j = jsonOf(a.res), files = j && Array.isArray(j.files) ? j.files : null;
    if (!files) return { why: "refused" };
    const f = files.find(x => x && typeof x.id === "string" && /^[A-Za-z0-9_-]{1,200}$/.test(x.id));
    return { id: f ? f.id : null };
  }
  return {
    kind: "google",
    async read() {
      const f = await idOf();
      if (f.why) return { ok: false, why: f.why };
      if (!f.id) return { ok: true, text: null };
      const a = await asked(o.ask, "GET", DRIVE + "/" + f.id + "?alt=media", auth());
      if (a.why) return { ok: false, why: a.why };
      if (a.res.status === 404) return { ok: true, text: null };
      if (a.res.status !== 200) return { ok: false, why: driveWhy(a.res) };
      return a.res.bytes && a.res.bytes.length > FILE_MAX ? { ok: false, why: "refused" } : { ok: true, text: textOf(a.res) };
    },
    async write(text) {
      const f = await idOf();
      if (f.why) return { ok: false, why: f.why };
      return f.id ? media(f.id, text) : made(text);
    },
    /* Drive has no create-if-absent, so a file found first is "taken"; two computers making a store in the same instant both write,
       and each re-reads before it trusts its own (storeLook). */
    async create(text) {
      const f = await idOf();
      if (f.why) return { ok: false, why: f.why };
      return f.id ? { ok: false, why: "taken" } : made(text);
    },
  };
  async function media(id, text) {
    const a = await asked(o.ask, "PATCH", DRIVE_UPLOAD + "/" + id + "?uploadType=media", Object.assign({ "content-type": "application/json" }, auth()), Buffer.from(text, "utf8"));
    if (a.why) return { ok: false, why: a.why };
    return a.res.status === 200 ? { ok: true } : { ok: false, why: driveWhy(a.res) };
  }
  async function made(text) {
    const b = "etiuda-" + crypto.randomBytes(12).toString("hex");
    const body = Buffer.from("--" + b + "\r\ncontent-type: application/json; charset=UTF-8\r\n\r\n" + JSON.stringify({ name: KEY_FILE, parents: ["appDataFolder"] })
      + "\r\n--" + b + "\r\ncontent-type: application/json\r\n\r\n" + text + "\r\n--" + b + "--", "utf8");
    const a = await asked(o.ask, "POST", DRIVE_UPLOAD + "?uploadType=multipart", Object.assign({ "content-type": "multipart/related; boundary=" + b }, auth()), body);
    if (a.why) return { ok: false, why: a.why };
    return a.res.status === 200 ? { ok: true } : { ok: false, why: driveWhy(a.res) };
  }
}
/* The folder of the provider a person signed in with, or null for one with none. */
function folderFor(provider, o) {
  if (provider === "microsoft") return graphFolder(o);
  if (provider === "google") return driveFolder(o);
  return null;
}

/* ---- the key file ---------------------------------------------------------------------------------------------------- */
const pubOf = seedHex => crypto.createPublicKey(crypto.createPrivateKey({ key: Buffer.concat([PKCS8, Buffer.from(seedHex, "hex")]), format: "der", type: "pkcs8" }))
  .export({ type: "spki", format: "der" }).subarray(SPKI.length).toString("hex");
/* The store's keys as the folder and the local sealing keep them: K the content key, S the lead key's seed, the relay team id and
   address. The list of the person's computers is the relay's alone (storeRoster), never kept here; a list an older desk wrote is read
   past. */
function keyText(k) {
  return JSON.stringify({ kind: KEY_KIND, format: 1, k: k.k, s: k.s, rt: k.rt, url: k.url }); /* plant:key-older */
}
function keyRead(text) {
  let j = null;
  try { j = typeof text === "string" && text.length <= FILE_MAX ? JSON.parse(text) : null; } catch { j = null; }
  if (!j || typeof j !== "object" || j.kind !== KEY_KIND || j.format !== 1 || !HEX64.test(String(j.k)) || !HEX64.test(String(j.s))
    || !HEX32.test(String(j.rt)) || typeof j.url !== "string" || !/^https:\/\/[a-z0-9.-]+\/[a-z0-9/-]*$/.test(j.url)) return null;
  return { k: j.k, s: j.s, rt: j.rt, url: j.url };
}
/* The keys of a leave still owed, as they are sealed: the key file's text, with `leaveRev` the list revision the leave was decided on. One
   written without it names none. */
function owedText(k) {
  return Number.isSafeInteger(k.leaveRev) ? JSON.stringify(Object.assign(JSON.parse(keyText(k)), { leaveRev: k.leaveRev })) : keyText(k);
}
function owedRead(text) {
  const k = keyRead(text), rev = k ? JSON.parse(text).leaveRev : undefined;
  return k && Number.isSafeInteger(rev) && rev >= 0 ? Object.assign(k, { leaveRev: rev }) : k;
}
/* THE ENDED MARK: what "Turn off everywhere" leaves in the folder in the key's place, so a computer still holding the keys reads that
   the person ended the store rather than writing the key back. It names the store it ended and holds no key. */
const ENDED_KIND = "etiuda-store-ended";
function endedText(rt) { return JSON.stringify({ kind: ENDED_KIND, format: 1, rt: String(rt) }); }
function endedRead(text) {
  let j = null;
  try { j = typeof text === "string" && text.length <= FILE_MAX ? JSON.parse(text) : null; } catch { j = null; }
  return !!j && typeof j === "object" && j.kind === ENDED_KIND && j.format === 1 && HEX32.test(String(j.rt));
}
function freshKeys(rand, url) {
  return { k: rand(32).toString("hex"), s: rand(32).toString("hex"), rt: rand(16).toString("hex"), url };
}

/* ---- the relay's list of the person's computers ------------------------------------------------------------------------
   Each computer enrols only itself, S (the folder's) and its own key signing these bytes, the relay's own (relay/core.cjs enrolBytes),
   with on where the person turned sync on here; and leaves only by itself, its own key signing leaveBytes, with the list revision the leave
   was decided on where it names one. */
const canonKey = key => JSON.stringify({ desk: key.desk, id: key.id, pub: key.pub });
const enrolBytes = (rt, t, key, on) => Buffer.from("etiuda-relay-store-enrol\n" + rt + "\n" + t + "\n" + canonKey(key) + (on === true ? "\non" : ""), "utf8");
const leaveBytes = (rt, t, keyId, rev) => Buffer.from("etiuda-relay-store-leave\n" + rt + "\n" + t + "\n" + keyId + (rev === undefined ? "" : "\nrev " + rev), "utf8");
/* The word that the relay holds this computer's whole place, by its own key (relay/core.cjs wholeBytes). */
const wholeBytes = (rt, t, keyId) => Buffer.from("etiuda-relay-store-whole\n" + rt + "\n" + t + "\n" + keyId, "utf8");
const HEX128 = /^[0-9a-f]{128}$/;
/* The roster this computer judges blobs by: the entries of the relay's list whose enrolment S signed, so the relay alone adds no writer
   (and none it could add reads anything, the blobs being sealed under K, which only the folder holds). Each {id, pub, desk}, with `back`,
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

/* ---- one look: the folder read, the key adopted, written back or made, and this computer enrolled -------------------------
   `io`: folder (above, or null where the provider has none), local() and keep(keys) (this computer's own sealed copy, or null),
   grant(rt, sPub) the licence service's store/grant answer {grant, store} or {why}, relay.create(keys, grant), relay.renew(keys, grant), relay.devices(keys, store), made (above)
   (the list signed by S, and by this computer with its store certificate), me {id, pub, desk} this computer's key at the relay, url the relay's address, rand(n).
   Answers {state: "on", keys, store}, {state: "unavailable", why} where the folder could not be reached (the desk works as today),
   or {state: "paused", why, made} where the service or relay was not. It shows nothing and asks nothing. */
async function storeLook(io) {
  if (!io.folder) return { state: "unavailable", why: "no-drive" };
  const read = await io.folder.read();
  if (!read.ok) return { state: "unavailable", why: read.why };
  /* The person turned sync off everywhere: this computer turns off too, unless the person has turned it on here since (io.fresh),
     where a new store is made over the mark. */
  const ended = read.text !== null && endedRead(read.text);
  if (ended && io.fresh !== true) return { state: "ended" }; /* plant:ended-off */
  /* The relay holds the store the folder names no more (io.gone, its id; swept, or ended by the service): it is replaced as an ended one is. */
  const gone = !ended && !!io.gone && read.text !== null && (keyRead(read.text) || {}).rt === io.gone;
  let keys = read.text === null || ended || gone ? null : keyRead(read.text);
  const local = ended || gone ? null : io.local();
  if (!keys && local) {
    /* The file deleted or unreadable, this computer holding the keys: written back, so no other computer starts afresh. A deleted one
       is made again only where no file has come since; one another computer wrote meanwhile is adopted. */
    const back = read.text === null ? await io.folder.create(keyText(local)) : await io.folder.write(keyText(local)); /* plant:write-back */
    if (!back.ok && back.why !== "taken") return { state: "unavailable", why: back.why };
    const now = back.ok ? { ok: true, text: keyText(local) } : await io.folder.read();
    keys = now.ok && now.text !== null ? keyRead(now.text) : null;
    if (!keys) return { state: "unavailable", why: now.ok ? "refused" : now.why };
  }
  /* A store this computer made whose grant or making at the relay did not finish (io.made, the relay team id the last look answered as made)
     is still its own to make: the next look says it replaces and makes it. */
  let made = !!io.made && keys !== null && keys.rt === io.made; /* plant:made-named */
  if (!keys) {
    const fresh = freshKeys(io.rand, io.url);
    const put = ended || gone ? await io.folder.write(keyText(fresh)) : await io.folder.create(keyText(fresh));
    if (!put.ok && put.why !== "taken") return { state: "unavailable", why: put.why };
    /* Read again, so two computers making a store at once both adopt the file that stands where each sees the other's write. Where each
       reads back its own (a replica not yet reconciled) both replace, and the earlier store ends: its computer adopts the folder's store
       at the look after its replica shows it, and its sync carries every edit there (shell/sync/sync.cjs). */
    const again = await io.folder.read();
    keys = again.ok && again.text !== null ? keyRead(again.text) : null;
    /* Its own file written and the read back not answered: the store it wrote stays named made, so the next look makes it. */
    if (!keys && put.ok && !again.ok) return { state: "unavailable", why: again.why, keys: fresh, made: true }; /* plant:made-unread */
    if (!keys) return { state: "unavailable", why: again.ok ? "refused" : again.why };
    made = keys.rt === fresh.rt; /* plant:made */
  }
  /* Taken off by the relay (io.removed, "<storeTag>:<why>" kept from that look): this computer asks nothing of that store until the person turns
     sync on here (io.fresh), so a computer the cap dropped does not drop another at its next look. A policy holding sync on (io.heldOn)
     stands for the person's On, the switch being the policy's. */
  let own = io.fresh === true;
  own = own || io.heldOn === true; /* plant:held-on */
  const tag = storeTag(keys.rt);
  const off = typeof io.removed === "string" && io.removed.indexOf(tag + ":") === 0 ? io.removed.slice(tag.length + 1) : "";
  if (off && !own) return { state: "paused", why: off, keys, removed: io.removed }; /* plant:store-removed */
  const sPub = pubOf(keys.s);
  /* Only a computer that made the store its folder shows says it replaces the person's others (the service ends them); two may, above. */
  const got = await io.grant(keys.rt, sPub, { replace: made });
  if (got && got.why === "ended" && !io.gone) return storeLook(Object.assign({}, io, { gone: keys.rt })); /* plant:store-remake-ended */
  if (!got || got.why || !got.grant) return { state: "paused", why: got && got.why ? got.why : "unreached", keys, made };
  /* Sealed here only once the service grants the store to the person signed in, so a key file it refuses never replaces this computer's own. */
  if (!local || local.rt !== keys.rt || local.k !== keys.k || local.s !== keys.s || local.url !== keys.url) io.keep(keys); /* plant:keep-granted */
  if (made) {
    const c = await io.relay.create(keys, got.grant);
    if (!c.ok) return { state: "paused", why: c.why || "relay", keys, made };
  }
  /* Every other look hands the relay the grant it was given, so the store lapses from the person's last seat and not from its making; a
     renewal refused for any other reason changes nothing here and is asked again at the next look. */
  else if (typeof io.relay.renew === "function") {
    let r = null;
    r = await Promise.resolve(io.relay.renew(keys, got.grant)).catch(() => null); /* plant:store-renew */
    /* Swept while every computer was away, or a seat regained after the sweep: a fresh store, once, which this computer's sync fills. */
    if (r && r.ok === false && r.why === "not-enrolled" && !io.gone) return storeLook(Object.assign({}, io, { gone: keys.rt })); /* plant:store-remake */
  }
  /* This computer enrols itself at every look ("I am here"), and the relay answers its list, which is the roster. Nothing is written to
     the folder and no other computer is named. */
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

/* ---- this computer leaves the store (This computer): its own call to the relay, signed by its own key alone; the folder is neither read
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

/* ---- the look tried again by itself, after one that failed for a passing reason: the folder, the licence service or the relay not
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
   looking (a look runs now), ever (a look has found sync on on this computer before), anew (a new store made here over another
   computer's ended mark, policy holding sync on), marked (why the ended mark of a Turn off everywhere was not written to the folder:
   "signin", "refused" or "failed", "" where nothing waits; line "marking", said after "ending").
   Answers {shown, line, on, held, why, since, say, at}: line "org-off" where policy keeps sync off, "off" where the person turned it off,
   "ungiven" where the folder's consent was never given (off, the switch the person's own way to ask for it; "ungiven-held" where policy
   holds the switch, the row's own button asking instead), "unavailable" where
   the folder could not be reached for a reason the person cannot mend (never offline), "noseat", "anew", "first" and "checking" (a look
   running), "signin-refused", "again" and "spent" (a passing failure, `why` its reason), "refused" (`why` "signin", "store" or "relay"),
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
  if (look && look.state === "unavailable" && look.why === "ungiven") return Object.assign(base, { line: pol.held === true ? "ungiven-held" : "ungiven", on: false, say: "" }); /* plant:row-ungiven */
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
  if (look && look.state === "paused") return Object.assign(base, { line: "refused", why: look.why === "signin" || look.why === "store" || look.why === "stale" ? look.why : "relay" }); /* plant:row-refused */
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

module.exports = { KEY_FILE, KEY_KIND, FILE_MAX, GRAPH, DRIVE, DRIVE_UPLOAD, PAUSE_SAY_MS, LOOK_AGAIN_MS, lookAgainIn, graphFolder, driveFolder, folderFor, keyText, keyRead, owedText, owedRead,
  freshKeys, pubOf, enrolBytes, leaveBytes, wholeBytes, storeRoster, storeTag, storePolicy, storeLook, storeLeave, sayOnce, pausedLine, storeRow, roomNext, firstSay, endedText, endedRead };
