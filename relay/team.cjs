"use strict";
/* The team's Durable Object over HTTP: the routes under the Worker's prefix, the blobs in R2 and the sockets' announcements,
   around relay/core.cjs. Storage, R2, the clock and the sockets are passed in, so node legs run it over
   relay/test/stand-ins.cjs; RelayTeam passes the runtime's own. */
const { Buffer } = require("node:buffer");
const crypto = require("node:crypto");
const B = require("../shell/relay/blob.cjs");
const core = require("./core.cjs");

const JSON_MAX = 256 * 1024;
const STATUS = {
  "no-hello": 401, "hello-replay": 401, "nonce-stale": 401, "not-enrolled": 403, "bad-signature": 403, "removed": 403,
  "outside-place": 403, "token-spent": 403, "team-size": 403, "recipient-full": 403, "passed-full": 403, "team-count": 403, "epoch": 409, "replay-counter": 409,
  "replay-rev": 409, "list-moved": 409, "taken-off": 403, "capped": 403, "bad-grant": 403, "swept-other-lead": 403, "revoked": 403, "team-lapsed": 403, "withdrawn": 403, "seat-lapsed": 403, "other-person": 403, "door-full": 429, "trial-over-paid": 403, "author-ended": 403, "missing": 404, "superseded": 410, "expired": 410, "blob-size": 413, "rate": 429,
};
const CLOSE = { "no-hello": 4401, "removed": 4403, "handed-over": 4403 };
const DEFAULT_PREFIX = "/relay/v1/";
/* The list object's own path. It sits outside every prefix the route table can name, so a client request is not a route. */
const REVOKED_PATH = "/etiuda/revoked";
/* Set on the one fetch the Worker makes for that object. A client request does not carry it through. */
const REVOKED_MARK = "etiuda-revoked";
/* One lead key holds at most this many live teams. The lead's object is named
   lead:<key id>, outside the public table, and a team object answers whether it still holds its team on the held path. */
const TEAMS_PER_LEAD = 25;
/* A lead's list goes at the release that empties it; one a missed release left is asked again LEAD_KEEP_MS after its last change, and
   goes once no team it names still holds (section 13 of the licence design; decision 50). */
const LEAD_KEEP_MS = 30 * 24 * 60 * 60 * 1000;
const LEAD_PATH = "/etiuda/lead";
const LEAD_MARK = "etiuda-lead";
const HELD_PATH = "/etiuda/held";
const HELD_MARK = "etiuda-held";
/* One leading slash, one segment, then /v1/ and a trailing slash. A ".." cannot occur in that shape. */
const PREFIX_RE = /^\/[a-z][a-z0-9-]{0,40}\/v1\/$/;
const ROUTE_TAIL = "(?:teams|t/([0-9a-f]{32})/(devices|enrol|leave|whole|invites|door|authors|passed|passed/item|hello|session|grant|lead|notice|socket|since/(\\d{1,16})|b/([0-9a-f]{32})))$";
const HEADERS = { "content-type": "application/json", "cache-control": "no-store" };
/* The methods each route answers, in one table the Worker and the object both ask, so that a path or a method no route answers
   is missing before any object is woken to say so. `since` and `b` are the two routes whose names carry an argument. */
const METHODS = { teams: ["POST"], devices: ["POST"], enrol: ["POST"], leave: ["POST"], whole: ["POST"], invites: ["POST"], door: ["POST"], authors: ["POST"], passed: ["POST"], "passed/item": ["POST"], hello: ["POST"], session: ["POST"], grant: ["POST"], lead: ["POST"], notice: ["POST"], socket: ["GET"],
  since: ["GET"], b: ["GET", "PUT"] };
/* The one path this Worker answers under. API_PREFIX names it where set; with none, the path is /relay/v1/. A value of any
   other shape is not a prefix, and the Worker answers unavailable rather than /relay/v1/. */
function apiPrefixOf(env) {
  const p = env ? env.API_PREFIX : undefined;
  if (p === undefined || p === null || p === "") return DEFAULT_PREFIX; /* plant:prefix-default */
  if (typeof p !== "string" || !PREFIX_RE.test(p)) return null; /* plant:prefix-shape */
  return p; /* plant:prefix-set */
}
function routeRe(prefix) {
  return new RegExp("^" + prefix.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + ROUTE_TAIL);
}
/* The route a method and a path name, as { rt, what }, or null where none answers them. `prefix` omitted is /relay/v1/. */
function routeOf(method, pathname, prefix) {
  const use = prefix === undefined ? DEFAULT_PREFIX : prefix;
  if (typeof use !== "string" || !PREFIX_RE.test(use)) return null;
  const m = routeRe(use).exec(pathname);
  if (!m) return null;
  const what = m[3] !== undefined ? "since" : m[4] !== undefined ? "b" : (m[2] || "teams");
  return METHODS[what].indexOf(method) > -1 ? { rt: m[1] || null, what } : null;
}

const reply = (status, value, extra) => new Response(JSON.stringify(value), { status, headers: extra ? Object.assign({}, HEADERS, extra) : HEADERS });
const refused = r => r && r.temporary === true ? unavailable() : reply(STATUS[r.reason] || 400, Object.assign({ error: r.reason, said: r.said },
  typeof r.floor === "number" ? { floor: r.floor } : {},
  r.reason === "list-moved" ? { rev: r.rev } : {},
  Array.isArray(r.desks) ? { desks: r.desks } : {}));
const refusedFor = reason => refused(B.refusal(reason));
const missing = () => refusedFor("missing");
const fault = () => reply(500, { error: "fault", said: "The relay could not answer that." });
const unavailable = () => reply(503, { error: "unavailable", said: "The relay could not answer that." });

/* The body, or null once it would pass `max`: a declared length is believed only to refuse, and a stream is read no
   further than the cap. */
async function readCapped(request, max) {
  const declared = request.headers.get("content-length");
  if (declared !== null && !(/^\d{1,16}$/.test(declared) && Number(declared) <= max)) return null; /* plant:read-declared */
  if (!request.body) return Buffer.alloc(0);
  const reader = request.body.getReader();
  const parts = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > max) { await reader.cancel(); return null; } /* plant:read-cap */
    parts.push(Buffer.from(value.buffer, value.byteOffset, value.byteLength));
  }
  return Buffer.concat(parts, total);
}

/* The list object's route: POST, https, no query, on its own path. The mark is the Worker's, value "1". */
function revokedPathname(request) {
  let url = null;
  try { url = new URL(request.url); } catch { return false; }
  return request.method === "POST" && url.protocol === "https:" && url.search === "" && url.pathname === REVOKED_PATH;
}
function revokedMarked(request) {
  return revokedPathname(request) && request.headers.get(REVOKED_MARK) === "1";
}
/* The text, or undefined where there is none or it is over the list's cap. A longer text is no list. */
async function revokedTextOf(request) {
  const bytes = await readCapped(request, 65536);
  if (!bytes || bytes.length === 0) return undefined;
  return bytes.toString("utf8");
}
function revokedReply(decided) {
  const keys = decided && Array.isArray(decided.keys) ? decided.keys.slice() : [];
  const serial = decided && Number.isSafeInteger(decided.serial) ? decided.serial : null;
  const ignored = decided && typeof decided.ignored === "string" ? decided.ignored : null;
  return reply(200, { keys, serial, ignored });
}

/* The namespace a lead object uses to ask the teams it lists. A binding with a jurisdiction is asked for eu. A getter
   is called. With none, a reserve at the bound cannot reap, and a sweep's drop does nothing. */
function namespaceOf(teams) {
  let t = teams;
  if (typeof t === "function") { try { t = t(); } catch { return null; } }
  if (!t || typeof t !== "object") return null;
  if (typeof t.jurisdiction === "function") { try { t = t.jurisdiction("eu"); } catch { return null; } }
  if (!t || typeof t.get !== "function" || typeof t.idFromName !== "function") return null;
  return t;
}
function markedPath(request, pathname, mark) {
  let url = null;
  try { url = new URL(request.url); } catch { return false; }
  return request.method === "POST" && url.protocol === "https:" && url.search === "" && url.pathname === pathname
    && request.headers.get(mark) === "1";
}
function leadRequest(body) {
  const headers = new Headers();
  headers.set(LEAD_MARK, "1");
  return new Request("https://relay.invalid" + LEAD_PATH, { method: "POST", headers, body: JSON.stringify(body), duplex: "half" });
}
function heldRequest(leadKey) {
  const headers = new Headers();
  headers.set(HELD_MARK, "1");
  const body = leadKey ? JSON.stringify({ lead: leadKey }) : "{}";
  return new Request("https://relay.invalid" + HELD_PATH, { method: "POST", headers, body, duplex: "half" });
}

function bearer(request) {
  const m = /^Bearer ([0-9a-f]{64})$/.exec(request.headers.get("authorization") || "");
  return m ? m[1] : null;
}

/* The address a request came from, as the platform's edge names it (a client cannot set that header there): an IPv4 address whole,
   IPv6 by its /64, which one subscriber commonly holds whole, an IPv4-mapped one as IPv4. Null where none or not an address. */
function addressOf(request) {
  const raw = String(request.headers.get("cf-connecting-ip") || "").trim().toLowerCase();
  const v4 = /^(?:::ffff:)?((?:\d{1,3}\.){3}\d{1,3})$/.exec(raw);
  if (v4) return v4[1].split(".").every(n => Number(n) <= 255) ? v4[1] : null;
  if (!/^[0-9a-f:]+$/.test(raw) || raw.split("::").length > 2) return null;
  const [head, tail] = raw.indexOf("::") >= 0 ? raw.split("::") : [raw, null];
  const a = head ? head.split(":") : [], b = tail ? tail.split(":") : [];
  if (tail !== null && a.length + b.length > 7) return null;
  const groups = tail === null ? a : a.concat(Array(8 - a.length - b.length).fill("0"), b);
  if (groups.length !== 8 || !groups.every(g => /^[0-9a-f]{1,4}$/.test(g))) return null;
  return groups.slice(0, 4).map(g => parseInt(g, 16).toString(16)).join(":") + "::/64";
}

function attachmentOf(ws) {
  try { return ws.deserializeAttachment() || {}; } catch { return {}; }
}

function shut(ws, reason) {
  try { ws.close(CLOSE[reason] || 4400, B.REASONS[reason] || reason || ""); } catch { /* already closed */ }
}

/* A sweep whose delete of some object failed rings again after this long, for those objects alone. */
const SWEEP_RETRY_MS = 60 * 60 * 1000;

/* The one log line of a wake that renamed or dropped rows: the counts by family, and nothing that names a key, a desk or a team.
   Null where nothing changed. */
function migrationLine(n) {
  const renamed = n.dev + n.gone + n.bk + n.inv + n.dd, dropped = n.devDropped + n.ses + n.door;
  if (renamed + dropped + n.ended === 0) return null;
  return "relay one-spelling migration: renamed " + renamed + " (dev " + n.dev + ", gone " + n.gone + ", bk " + n.bk + ", inv " + n.inv
    + ", dd " + n.dd + "); dropped " + dropped + " (dev " + n.devDropped + ", ses " + n.ses + ", door " + n.door
    + "); conflicts " + n.conflicts + "; sessions ended " + n.ended;
}
/* The one line of a migration step that threw, written once while the object keeps trying. */
const MIGRATION_FAILED = "relay one-spelling migration: failed; tried again at each request until it commits";

function teamObject(deps) {
  /* Keys the Worker decided for this request. Empty is a list, so a flag, not the array, says whether it was sent.
     Those keys stay for a later call with no header, while this wake lasts, and in the team's own row ("kept") across a hibernation,
     since a headerless wake (a socket's message, the alarm) cannot ask the list object. With neither, the call reads deps.revoked,
     and a result that is not a list is no list. */
  let headerSet = false, headerKeys = null, carried = null;
  function keptStored() {
    const row = deps.store.get("kept");
    return row && Array.isArray(row.keys) && row.keys.every(k => typeof k === "string") ? row.keys.slice() : null;
  }
  function useKept(request) {
    const raw = request && request.headers ? request.headers.get("etiuda-kept") : null;
    if (typeof raw !== "string") { headerSet = false; headerKeys = null; return; }
    let parsed = null;
    try { parsed = JSON.parse(raw); } catch { parsed = null; }
    if (!Array.isArray(parsed) || parsed.some(k => typeof k !== "string")) { headerSet = false; headerKeys = null; return; }
    headerSet = true;
    headerKeys = parsed.slice();
    carried = headerKeys.slice();
    /* Written only for a team that exists and only when the list moved, so a stranger's request stores nothing. */
    const was = keptStored() || [];
    const moved = was.length !== carried.length || carried.some(k => was.indexOf(k) < 0);
    if (moved && deps.store.get("team") !== undefined) deps.store.put("kept", { keys: carried.slice() });
  }
  function revokedNow() {
    if (headerSet) return headerKeys.slice();
    const read = typeof deps.revoked === "function" ? deps.revoked() : [];
    const envKeys = Array.isArray(read) ? read : [];
    if (!carried) {
      let kept = null;
      kept = keptStored(); /* plant:kept-stored */
      if (kept) carried = kept;
    }
    if (!carried) return envKeys.slice();
    const out = carried.slice();
    for (const k of envKeys) if (out.indexOf(k) < 0) out.push(k);
    return out;
  }
  const c = core.createCore({ store: deps.store, clock: deps.clock, limits: deps.limits, roots: deps.roots,
    revoked: revokedNow, entriesOpen: () => migrated });
  const r2 = deps.r2, sockets = deps.sockets, alarm = deps.alarm || null;
  const prefix = apiPrefixOf(Object.prototype.hasOwnProperty.call(deps, "prefix") ? { API_PREFIX: deps.prefix } : undefined);
  const answer = (r, shape) => (r.ok ? reply(200, shape(r)) : refused(r));

  async function fetch(request) {
    if (retry) ensureMigrated();
    try { return await route(request); } catch { return fault(); }
  }

  /* The old relay's raw-keyed rows, renamed once on the first wake that finds a team (core.migrateDeskIds). Nobody can list a
     deployed relay's storage, so the step that changed anything says so in one line of counts, with no key or id in it, and a step
     that changed nothing writes no line. A desk the rename leaves removed has its sockets closed here, its sessions marked in the step.
     A step that throws rolls back and is not swallowed: it writes one line saying so, once, and the flag stands, so every request
     tries the step again before it is routed, until it commits, and then never again. A request whose try throws again is answered
     over the unrenamed rows: a removal kept only under a raw half is invisible to it. */
  let migrate = false;
  migrate = true; /* plant:desk-id-migrate */
  let migrated = !migrate, failSaid = false;
  function logLine(line) {
    (typeof deps.log === "function" ? deps.log : console.log)(line);
  }
  function ensureMigrated() {
    if (migrated) return;
    let n = null;
    try { n = core.migrateDeskIds(deps.store); } catch {
      if (!failSaid) { failSaid = true; logLine(MIGRATION_FAILED); }
      return;
    }
    migrated = true;
    const line = migrationLine(n);
    if (line) logLine(line);
    if (n.removedKeys.length) closeWhere(a => n.removedKeys.indexOf(a.key) > -1, "removed");
    if (n.droppedInvs.length) closeWhere(a => !!a.inv && n.droppedInvs.indexOf(a.inv) > -1, "no-hello");
  }
  let retry = false;
  retry = true; /* plant:migrate-retry */

  /* Whether the team object still holds a team. A throw is a blip: the caller keeps the id. */
  async function asksHeld(ns, rt, leadKey) {
    const res = await ns.get(ns.idFromName(rt)).fetch(heldRequest(leadKey));
    const raw = await res.arrayBuffer();
    let body = null;
    try { body = JSON.parse(new TextDecoder().decode(raw)); } catch { body = null; }
    if (res.status !== 200 || !body || typeof body.held !== "boolean") throw new Error("held");
    return body.held;
  }
  async function dropLead(leadKey, heldRt) {
    const ns = namespaceOf(deps.teams);
    if (!ns) return;
    await ns.get(ns.idFromName("lead:" + leadKey)).fetch(leadRequest({ op: "release", rt: heldRt }));
  }
  /* Reserve or release one rt on this lead's list. A repeat of an id already listed is taken and does not raise the
     count. At the bound, each listed team's object is asked once and a dead id is dropped before the new one is refused.
     A reserve answers whether it added the rt: a place it did not add is not the caller's to give back. */
  /* A listed id reserved again (a retried create) while a reserve or the alarm was asking: it may hold by the time the list is
     written, so an ask's earlier "dead" for it no longer drops it (finding 4 of the fifth review of Part A, board 1003). Any id
     reaffirmed in this wake is kept, whenever its repeat came, since its create may not have run when a later reserve or the alarm
     asks. A miss leaves an id listed, never one dropped; the next wake's reap asks again. */
  const reaffirmed = new Set();
  function reaffirm(rt) {
    reaffirmed.add(rt);
    return reply(200, { ok: true, added: false });
  }
  function heldAgain(id) {
    let counted = false;
    counted = reaffirmed.has(id); /* plant:lead-reaffirm */
    return counted;
  }
  function clearReaffirmed(ids) {
    for (const id of ids) reaffirmed.delete(id); /* plant:lead-reaffirm-pass */
  }
  async function leadAnswer(request) {
    const bytes = await readCapped(request, JSON_MAX);
    let body = null;
    try { body = bytes ? JSON.parse(bytes.toString("utf8")) : null; } catch { body = null; }
    const op = body && (body.op === "reserve" || body.op === "release") ? body.op : null;
    const rt = body && typeof body.rt === "string" && /^[0-9a-f]{32}$/.test(body.rt) ? body.rt : null;
    const lead = body && typeof body.lead === "string" && B.isId(body.lead) ? body.lead : null;
    if (!op || !rt) return missing();
    if (op === "release") {
      reaffirmed.delete(rt); /* plant:lead-reaffirm-release */
      const row = deps.store.get("lead");
      const rts = row && Array.isArray(row.rts) ? row.rts.filter(x => x !== rt) : [];
      await keepLead(row, rts, row && row.leadKey);
      return reply(200, { ok: true });
    }
    const row = deps.store.get("lead");
    const rts = row && Array.isArray(row.rts) ? row.rts.filter(x => typeof x === "string") : [];
    const leadKey = lead || (row && row.leadKey) || null;
    let repeats = false;
    repeats = true; /* plant:lead-repeat */
    if (repeats && rts.indexOf(rt) !== -1) return reaffirm(rt);
    const ns = rts.length >= TEAMS_PER_LEAD ? namespaceOf(deps.teams) : null;
    const dead = new Set();
    if (ns) {
      for (const id of rts) {
        let holds = true;
        try { holds = await asksHeld(ns, id, leadKey); } catch { holds = true; }
        if (!holds) dead.add(id);
      }
    }
    /* Another reserve may have written the list while this one asked (finding 5 of the fourth review of 3cc09cb5): the list is
       read again after the asks, the ids found dead are dropped from what stands now, and the count, the push and the write are one
       atomic step, so a place another reserve took is counted. The alarm follows the step. */
    const step = deps.store.atomic(() => {
      let now = row;
      now = deps.store.get("lead"); /* plant:lead-reread */
      let list = now && Array.isArray(now.rts) ? now.rts.filter(x => typeof x === "string") : [];
      if (repeats && list.indexOf(rt) !== -1) return { answer: reaffirm(rt), kept: null };
      let kept = null;
      if (ns) {
        let left = list;
        left = list.filter(id => !dead.has(id) || heldAgain(id)); /* plant:lead-reap */
        clearReaffirmed(rts);
        list = left;
        kept = writeLead(now, list, leadKey);
      }
      const full = list.length >= TEAMS_PER_LEAD;
      if (full) return { answer: refusedFor("team-count"), kept }; /* plant:team-count */
      list.push(rt);
      return { answer: reply(200, { ok: true, added: true }), kept: writeLead(now, list, leadKey) };
    });
    if (step.kept !== null) await alarmLead(step.kept);
    return step.answer;
  }
  /* The lead's list written, or deleted where it names no team, and its alarm set LEAD_KEEP_MS on or cleared with it. The write is
     synchronous, so it can sit inside an atomic step, and answers whether a list was kept; the alarm follows it. */
  function writeLead(row, rts, leadKey) {
    if (!rts.length) { deps.store.del("lead"); return false; } /* plant:lead-empty */
    deps.store.put("lead", Object.assign({}, row, { rts }, leadKey ? { leadKey } : {}));
    return true;
  }
  async function alarmLead(kept) {
    if (!alarm) return;
    if (kept) await alarm.set(deps.clock() + LEAD_KEEP_MS);
    else await alarm.clear();
  }
  async function keepLead(row, rts, leadKey) {
    await alarmLead(writeLead(row, rts, leadKey));
  }
  /* A lead's list asked again: each team it names asked whether it still holds, a throw keeping the id; the list kept as what holds. */
  async function leadAlarm(row) {
    const ns = namespaceOf(deps.teams);
    const rts = Array.isArray(row.rts) ? row.rts.filter(x => typeof x === "string") : [];
    if (!ns) return keepLead(row, rts, row.leadKey);
    const dead = new Set();
    for (const id of rts) {
      let holds = true;
      try { holds = await asksHeld(ns, id, row.leadKey || null); } catch { holds = true; }
      if (!holds) dead.add(id);
    }
    /* A reserve or a release may have written the list while the alarm asked: what stands now is kept, less the ids found dead, in one
       atomic step, and a list a release took away meanwhile stays gone. */
    const kept = deps.store.atomic(() => {
      let now = row;
      now = deps.store.get("lead"); /* plant:lead-alarm-reread */
      if (now === undefined) return null;
      const list = Array.isArray(now.rts) ? now.rts.filter(x => typeof x === "string") : [];
      let live = list;
      live = list.filter(id => !dead.has(id) || heldAgain(id)); /* plant:lead-alarm-reap */
      clearReaffirmed(rts);
      return writeLead(now, live, now.leadKey);
    });
    if (kept !== null) await alarmLead(kept);
  }

  async function route(request) {
    /* The list path is outside the public table. A marked request is the Worker's; any other on that path is missing.
       The roots are the ones this object was given, or the vendor's where it was given none. */
    if (revokedPathname(request) && !revokedMarked(request)) return missing();
    if (revokedPathname(request)) {
      const roots = Array.isArray(deps.roots) && deps.roots.length > 0 ? deps.roots : [core.ROOT_PUB];
      return revokedReply(core.acceptRevocations(await revokedTextOf(request), roots, deps.store));
    }
    /* The lead's list and the held question sit outside the public table too. An unmarked request on either path is missing.
       Neither sweeps: a held question during a reserve must not call back into the lead object. */
    if (markedPath(request, LEAD_PATH, LEAD_MARK)) return leadAnswer(request);
    if (markedPath(request, HELD_PATH, HELD_MARK)) {
      const bytes = await readCapped(request, JSON_MAX);
      let body = null;
      try { body = bytes ? JSON.parse(bytes.toString("utf8")) : null; } catch { body = null; }
      const row = deps.store.get("team");
      let held = !!(row && typeof row.rt === "string");
      if (held && body && typeof body.lead === "string") held = !!(row.lead && (row.lead.pub === body.lead || row.lead.keyId === body.lead)); /* plant:held-lead */
      return reply(200, { held });
    }
    const url = new URL(request.url);
    if (prefix === null) return unavailable();
    const m = routeRe(prefix).exec(url.pathname);
    if (!m || !routeOf(request.method, url.pathname, prefix) || url.protocol !== "https:" || url.search !== "") return missing();
    /* A team gone by the clock is swept before anything is answered, should its alarm not have rung yet. */
    await sweepIfDue(); /* plant:sweep-lazy */
    useKept(request);
    const rt = m[1], what = m[2] || "teams", method = request.method;
    if (what === "socket") return method === "GET" ? openSocket(request, bearer(request)) : missing();
    if (m[3] !== undefined) return method === "GET" ? listSince(request, bearer(request), Number(m[3])) : missing();
    if (m[4] !== undefined) {
      if (method === "GET") return getBlob(bearer(request), m[4]);
      return method === "PUT" ? putBlob(request, rt, bearer(request), m[4]) : missing();
    }
    if (method !== "POST") return missing();
    if (what === "hello") return answer(c.challenge(rt), r => ({ challenge: r.challenge, until: r.until }));
    /* A body is awaited for a team that exists, or for the create that makes one; for any other id nothing is read. */
    if (what !== "teams" && !c.hasTeam(rt)) return refusedFor("not-enrolled"); /* plant:team-first */
    const bytes = await readCapped(request, JSON_MAX);
    if (!bytes) return refusedFor("blob-size");
    useKept(request);
    let body = null;
    try { body = JSON.parse(bytes.toString("utf8")); } catch { body = null; }
    if (what === "teams") {
      const made = c.create(body && typeof body.rt === "string" ? body.rt : "", body);
      if (made.ok) closeWhere(a => !!a.key && !c.sessionByHash(a.ses).ok, "no-hello"); /* plant:freed-sockets-create */
      if (made.ok) closeWhere(a => !a.key && !!a.inv && !!c.socketEnds(a.ses), "no-hello"); /* plant:freed-invite-sockets-create */
      if (made.ok) await arm(); /* plant:arm-create */
      return answer(made, r => ({ rt: r.rt }));
    }
    if (what === "grant") {
      const renewed = c.renew(rt, body);
      /* A pooled desk the grant newly names as freed holds no session now (takeSeats); its socket goes with it. */
      if (renewed.ok) closeWhere(a => !!a.key && !c.sessionByHash(a.ses).ok, "no-hello"); /* plant:freed-sockets */
      if (renewed.ok) closeWhere(a => !a.key && !!a.inv && !!c.socketEnds(a.ses), "no-hello"); /* plant:freed-invite-sockets */
      if (renewed.ok) await arm(); /* plant:arm-renew */
      return answer(renewed, r => ({ ok: true, lapse: r.lapse }));
    }
    if (what === "lead") {
      const moved = c.lead(rt, body);
      if (moved.ok) {
        closeWhere(a => a.key === moved.oldLead, "handed-over"); /* plant:lead-sockets-drop */
        closeWhere(a => !!a.key && !c.sessionByHash(a.ses).ok, "no-hello"); /* plant:freed-sockets-lead */
        closeWhere(a => !a.key && !!a.inv && !!c.socketEnds(a.ses), "no-hello"); /* plant:freed-invite-sockets-lead */
        await arm();
        return reply(200, { ok: true, lead: moved.lead, lapse: moved.lapse }, { "etiuda-old-lead": moved.oldLeadPub });
      }
      return refused(moved);
    }
    if (what === "session") {
      const s = c.session(rt, body, addressOf(request));
      if (s.ok && alarm && (await alarm.get()) == null) await arm(); /* plant:arm-session */
      return answer(s, r => Object.assign(r.invite ? { session: r.session, until: r.until, invite: true, lapse: r.lapse } : { session: r.session, until: r.until, lapse: r.lapse },
        r.made ? { made: r.made } : {}, r.door ? { door: r.door } : {}, r.authors ? { authors: r.authors, passed: r.passed } : {}));
    }
    /* The service's notice: a store-end or team-end taken is swept here, before the answer, so the team is gone when the service hears ok; a freed
       key's sockets go with the sessions the notice ended. */
    if (what === "notice") {
      const n = c.notice(rt, body);
      if (n.ok && n.what === "freed") closeWhere(a => !!a.key && !c.sessionByHash(a.ses).ok, "no-hello"); /* plant:notice-freed-sockets */
      if (n.ok && n.what === "freed") closeWhere(a => !a.key && !!a.inv && !!c.socketEnds(a.ses), "no-hello"); /* plant:notice-freed-invite-sockets */
      if (n.ok) await sweepIfDue(); /* plant:notice-sweep-now */
      return answer(n, r => ({ ok: true, what: r.what }));
    }
    if (what === "door") return answer(c.door(rt, body), r => ({ ok: true, refs: r.refs }));
    /* What was passed on goes at the end of its keep whether or not anyone of the team calls: the alarm rings for it. */
    if (what === "passed") { const r = c.passed(rt, body); if (r.ok) await arm(); return answer(r, x => ({ ok: true, passed: x.passed })); }
    if (what === "passed/item") return answer(c.passedAct(rt, bearer(request), body), r => (r.ct === undefined ? { ok: true, id: r.id } : { ok: true, id: r.id, ct: r.ct, by: r.by }));
    if (what === "authors") return answer(c.authors(rt, body), r => ({ ok: true, authors: r.authors, ended: r.ended }));
    /* A person's store: a computer enrols or leaves by itself; a computer the cap or the leave takes off loses its sockets as any removal. */
    if (what === "enrol" || what === "leave") {
      const r = what === "enrol" ? c.enrol(rt, body) : c.leave(rt, body);
      if (r.ok && r.withdrawn.length) { closeWhere(a => r.withdrawn.indexOf(a.key) > -1, "removed"); await arm(); }
      return answer(r, x => (what === "enrol" ? { ok: true, rev: x.rev, keys: x.keys } : { ok: true }));
    }
    if (what === "whole") return answer(c.whole(rt, body), r => ({ ok: true, rev: r.rev }));
    if (what === "devices") {
      const r = c.devices(rt, body);
      if (r.ok) closeWhere(a => r.withdrawn.indexOf(a.key) > -1, "removed"); /* plant:withdraw-sockets */
      if (r.ok) closeWhere(a => !!a.inv && !!c.socketEnds(a.ses), "no-hello");
      if (r.ok && r.withdrawn.length) await arm(); /* plant:arm-gone */
      return answer(r, x => ({ rev: x.rev }));
    }
    const r = c.invites(rt, body);
    if (r.ok) closeWhere(a => !!a.inv && r.dropped.indexOf(a.inv) > -1, "no-hello"); /* plant:drop-sockets */
    return answer(r, x => ({ ok: true, dropped: x.dropped, used: x.used }));
  }

  async function listSince(request, token, after) {
    useKept(request);
    const s = c.sessionOf(token);
    if (!s.ok) return refused(s);
    await dropObjects(c.prune());
    useKept(request);
    const r = c.since(token, after);
    if (!r.ok) return refused(r);
    const lapse = Buffer.from(JSON.stringify(r.lapse), "utf8").toString("base64url");
    return new Response(JSON.stringify(r.items), { status: 200, headers: Object.assign({ "etiuda-lapse": lapse }, HEADERS) }); /* plant:since-lapse */
  }

  async function getBlob(token, id) {
    const r = c.blobFor(token, id);
    if (!r.ok) return refused(r);
    const obj = await r2.get(r.obj);
    if (!obj) return missing();
    return new Response(obj.body, { status: 200, headers: { "content-type": "application/octet-stream", "cache-control": "no-store",
      "etiuda-blob": Buffer.from(JSON.stringify(r.meta), "utf8").toString("base64url") } });
  }

  /* Judged and reserved before the bucket's write and judged again at the commit, since other requests run while R2 answers.
     Each upload gets an object of its own, so a refused one is deleted without touching another's. A fault gives the reservation
     back and deletes the object the write may have left, and the request still answers fault. */
  async function putBlob(request, rt, token, id) {
    const m = c.parseMeta(request.headers.get("etiuda-blob"));
    const a = c.admit(rt, token, m, id);
    if (!a.ok) return refused(a);
    const ct = await readCapped(request, a.max); /* plant:put-cap */
    if (!ct) return refusedFor("blob-size");
    useKept(request);
    const j = c.reserve(rt, token, m, id, ct);
    if (!j.ok) return refused(j);
    const obj = rt + "/" + id + "/" + crypto.randomBytes(8).toString("hex");
    let done = null;
    try {
      c.record(obj, j.hold); /* plant:r2-record */
      await r2.put(obj, ct);
      useKept(request);
      done = c.commit(rt, token, m, id, ct, obj, j.hold);
    } catch (e) {
      c.unreserve(j.hold); /* plant:put-fault-release */
      await dropObjects([obj]); /* plant:put-fault-drop */
      throw e;
    }
    c.unreserve(j.hold); /* plant:put-release */
    if (!done.ok) { await dropObjects([obj]); return refused(done); }
    if (done.uploadedInv) closeWhere(a => a.inv === done.uploadedInv, "not-enrolled");
    announce(done);
    await dropObjects(done.drop.concat(c.prune()));
    return reply(200, { seq: done.seq, id: done.id });
  }

  async function dropObjects(objs) {
    for (const obj of new Set(objs)) {
      try { await r2.delete(obj); } catch { c.orphan(obj); continue; }
      c.forget(obj);
    }
  }

  /* The alarm set to the team's next instant. With sockets open, no later than the earlier of a session's end and the next lapse change. */
  async function arm() {
    if (!alarm) return;
    let at = c.alarmAt();
    if (sockets.all().length) {
      const lapseAt = c.nextLapse();
      if (lapseAt !== null && (at === null || lapseAt < at)) at = lapseAt;
      for (const ws of sockets.all()) {
        const s = c.sessionByHash(attachmentOf(ws).ses);
        if (s.ok && (at === null || s.until < at)) at = s.until; /* plant:socket-alarm */
      }
    }
    if (at !== null) await alarm.set(at);
  }

  /* Every object the team's rows name deleted, the sockets closed and the storage emptied but for the lead's mark; an object whose
     delete fails keeps its row and the alarm rings again for it. True where a sweep was due. Requests arriving while R2 answers wait
     on the same sweep, so none of them writes a row that its wipe would then take. */
  let sweeping = null;
  function sweepIfDue() {
    if (sweeping) return sweeping;
    if (!c.sweepDue()) return Promise.resolve(false);
    sweeping = sweep().finally(() => { sweeping = null; });
    return sweeping;
  }
  async function sweep() {
    const row = deps.store.get("team");
    const leadKey = row && row.lead && typeof row.lead.pub === "string" ? row.lead.pub : null;
    const heldRt = row && typeof row.rt === "string" ? row.rt : null;
    const left = [];
    for (const obj of c.heldObjects()) {
      try { await r2.delete(obj); } catch { left.push(obj); } /* plant:sweep-delete */
    }
    closeWhere(() => true, "team-lapsed");
    c.wipe(left); /* plant:sweep-wipe */
    if (leadKey && heldRt) { try { await dropLead(leadKey, heldRt); } catch { /* a missed drop is reclaimed at the next reserve */ } } /* plant:lead-drop */
    /* A missed delete rings again for its objects; otherwise the alarm rings once more, SWEPT_KEEP_MS after the sweep, for the mark alone. */
    const markEnd = sweptEnd();
    if (alarm) await (left.length ? alarm.set(deps.clock() + SWEEP_RETRY_MS) : markEnd !== null ? alarm.set(markEnd) : alarm.clear()); /* plant:swept-alarm */
    return true;
  }

  /* The instant a swept id's mark ends, or null where it holds none or no instant. */
  /* A store or team the service ended keeps its mark for good (notice: its id is never made again); every other swept mark ends. */
  function sweptEnd() {
    if (deps.store.get("swept") === "ended") return null; /* plant:ended-kept */
    const at = deps.store.get("sweptAt");
    return deps.store.get("swept") !== undefined && Number.isSafeInteger(at) ? at + core.SWEPT_KEEP_MS : null;
  }

  /* The alarm: the sweep where it is due; otherwise a trial's sockets closed at its until, and the alarm set to the next instant. */
  function closeEnded() {
    for (const ws of sockets.all()) {
      const ends = c.socketEnds(attachmentOf(ws).ses);
      if (ends) shut(ws, ends.reason); /* plant:socket-ended */
    }
  }

  async function onAlarm() {
    const leadRow = deps.store.get("lead");
    if (leadRow !== undefined && deps.store.get("team") === undefined) return leadAlarm(leadRow);
    if (await sweepIfDue()) return;
    /* A swept id's mark goes at its end; an alarm ringing before it (a retry, a stale one) sets the alarm to the end again. A mark kept from
       before its instant was, with none, stays. */
    const markEnd = deps.store.get("team") === undefined ? sweptEnd() : null;
    if (markEnd !== null && deps.clock() >= markEnd) { deps.store.atomic(() => { deps.store.del("swept"); deps.store.del("sweptAt"); }); return; } /* plant:swept-forget */
    if (markEnd !== null) { if (alarm) await alarm.set(markEnd); return; }
    c.forgetGone(); /* plant:gone-forget */
    c.passedRows(); /* plant:passed-forget */
    closeEnded();
    if (c.lapseState() === "lapsed") closeWhere(() => true, "team-lapsed"); /* plant:lapse-close */
    await arm();
  }

  async function openSocket(request, token) {
    const s = c.sessionOf(token);
    if (!s.ok) return refused(s);
    if (s.quiet) return refusedFor("removed");
    const blocked = c.readGate(token);
    if (blocked) return refused(blocked);
    if ((request.headers.get("upgrade") || "").toLowerCase() !== "websocket") return missing();
    for (const ws of sockets.all()) if (attachmentOf(ws).ses === s.hash) ws.close(4400, "replaced"); /* plant:socket-one */
    const accepted = sockets.accept({ ses: s.hash, key: s.key, inv: s.inv });
    await arm();
    return accepted;
  }

  function announce(done) {
    const note = JSON.stringify({ type: "new", seq: done.seq, id: done.id, size: done.size });
    for (const ws of sockets.all()) {
      const a = attachmentOf(ws);
      const ends = c.socketEnds(a.ses);
      if (ends) { shut(ws, ends.reason); continue; } /* plant:socket-live */
      if (a.ses === done.session || a.key === done.writer) continue; /* plant:socket-others */
      if (c.socketHears(a.ses, done.id)) ws.send(note);
    }
  }

  function closeWhere(test, reason) {
    for (const ws of sockets.all()) if (test(attachmentOf(ws))) shut(ws, reason);
  }

  function webSocketMessage(ws, message) {
    headerSet = false;
    if (retry) ensureMigrated();
    const ends = c.socketEnds(attachmentOf(ws).ses);
    if (ends) return shut(ws, ends.reason);
    const lapsed = c.lapseGate(false);
    if (lapsed) return shut(ws, lapsed.reason); /* plant:lapse-ping */
    if (Buffer.byteLength(String(message)) > 256) return ws.close(4400, ""); /* plant:frame-cap */
    let msg = null;
    try { msg = JSON.parse(String(message)); } catch { msg = null; }
    if (msg && msg.type === "ping") ws.send(JSON.stringify({ type: "pong" }));
  }

  function webSocketClose(ws) {
    try { ws.close(1000, ""); } catch { /* already closed */ }
  }

  ensureMigrated();
  return { fetch, webSocketMessage, webSocketClose, alarm: async () => { if (retry) ensureMigrated(); return onAlarm(); } };
}

/* The object's storage as the core's store, over its SQLite: one table of keys and JSON values. The table is made by the first
   write and by nothing before it: a read of a table that is not there finds no key and no list, and a delete finds nothing to
   delete, so a request for a team never made leaves the object's storage as empty as it found it. */
function sqlStore(storage) {
  const sql = storage.sql;
  const MAKE = "CREATE TABLE IF NOT EXISTS kv (k TEXT PRIMARY KEY, v TEXT NOT NULL)";
  let made = false;
  const has = () => made || (made = sql.exec("SELECT 1 AS one FROM sqlite_master WHERE type = 'table' AND name = 'kv'").toArray().length > 0);
  const make = () => { if (!made) { sql.exec(MAKE); made = true; } };
  return {
    get(k) {
      if (!has()) return undefined; /* plant:store-get */
      const row = sql.exec("SELECT v FROM kv WHERE k = ?", k).toArray()[0];
      return row ? JSON.parse(row.v) : undefined;
    },
    put(k, v) { make(); sql.exec("INSERT INTO kv (k, v) VALUES (?, ?) ON CONFLICT (k) DO UPDATE SET v = excluded.v", k, JSON.stringify(v)); },
    del(k) {
      if (!has()) return; /* plant:store-del */
      sql.exec("DELETE FROM kv WHERE k = ?", k);
    },
    list(prefix, opts) {
      if (!has()) return []; /* plant:store-list */
      const after = opts && opts.after ? opts.after : prefix, limit = opts && opts.limit ? opts.limit : -1;
      return sql.exec("SELECT k, v FROM kv WHERE k > ? AND k < ? ORDER BY k LIMIT ?", after, prefix + "￿", limit)
        .toArray().map(row => [row.k, JSON.parse(row.v)]);
    },
    atomic(fn) { make(); return storage.transactionSync(fn); },
    /* The team swept: the table dropped, so the object's storage is as empty as a team never made leaves it. */
    clear() {
      if (has()) sql.exec("DROP TABLE kv");
      made = false;
    },
  };
}

/* Hibernating sockets: the object may sleep with them open, and each keeps its session's hash as its attachment. */
function hibernating(ctx) {
  return {
    accept(attachment) {
      const pair = new WebSocketPair();
      ctx.acceptWebSocket(pair[1]);
      pair[1].serializeAttachment(attachment);
      return new Response(null, { status: 101, webSocket: pair[0] });
    },
    all() { return ctx.getWebSockets(); },
  };
}

/* The object's one alarm, as the runtime keeps it. */
function alarmOf(storage) {
  return { set: at => storage.setAlarm(at), get: () => storage.getAlarm(), clear: () => storage.deleteAlarm() };
}

class RelayTeam {
  constructor(ctx, env) {
    if (typeof ctx.setWebSocketAutoResponse === "function" && typeof WebSocketRequestResponsePair === "function") ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('{"type":"ping"}', '{"type":"pong"}')); /* plant:ping-auto */
    const store = sqlStore(ctx.storage);
    this.listStore = store;
    const self = this;
    this.object = teamObject({ store, r2: env.BLOBS, alarm: alarmOf(ctx.storage), prefix: env ? env.API_PREFIX : undefined,
      revoked: () => {
        /* The object named for the list answers from its own row. A headerless call cannot ask another object:
           its method returns a promise. The parent's read of REVOKED is synchronous. */
        if (self.listing) {
          const row = store.get("revoked");
          return row && Array.isArray(row.keys) ? row.keys.slice() : [];
        }
        return core.revokedKeysOf(env && env.REVOKED, [core.ROOT_PUB]); /* plant:revoked-wake */
      },
      clock: () => Date.now(), sockets: hibernating(ctx), teams: env && env.TEAMS ? env.TEAMS : null });
  }
  acceptRevocations(text) {
    this.listing = true;
    try { return core.acceptRevocations(text, [core.ROOT_PUB], this.listStore); }
    finally { this.listing = false; }
  }
  async fetch(request) {
    /* An unmarked request on the list path is missing. Only the Worker's own fetch carries the mark. */
    if (revokedPathname(request) && !revokedMarked(request)) return missing(); /* plant:revoked-object */
    if (revokedPathname(request)) return revokedReply(this.acceptRevocations(await revokedTextOf(request)));
    return this.object.fetch(request);
  }
  alarm() { return this.object.alarm(); }
  webSocketMessage(ws, message) { return this.object.webSocketMessage(ws, message); }
  webSocketClose(ws) { return this.object.webSocketClose(ws); }
}

module.exports = { JSON_MAX, TEAMS_PER_LEAD, LEAD_KEEP_MS, teamObject, RelayTeam, routeOf, apiPrefixOf, readCapped, refusedFor, missing, fault, unavailable,
  REVOKED_PATH, REVOKED_MARK, revokedPathname, revokedMarked, revokedTextOf, revokedReply,
  LEAD_PATH, LEAD_MARK, HELD_PATH, HELD_MARK, leadRequest, heldRequest };
