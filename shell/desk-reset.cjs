"use strict";

/* The desk's reset, with no Electron in it. The page only asks. Only the process that
   holds the single-instance lock finishes it, on the next start. A link is removed and
   never followed. The licence names are the sibling's spelling; only a regular file is kept. */

const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const { CATALOG_RE } = require(path.join(__dirname, "sync", "sync.cjs"));

/* Reset keeps these two. A ticked uninstall removes them; the lists differ on purpose. */
const LICENCE_FILES = ["etiuda-license.js", "etiuda-revoked.json"];
/* What a reset still owes the licence service and the store's relay for the key it removes (shell/main.js resetLeaveAgain): kept
   through the reset, sent after it, removed once taken. */
const LEAVE_NAME = "reset-leave.json";
const MARKER_NAME = "reset-pending.json";
/* A marker's pass done or stopped, by the marker's nonce: a new file beside it, so retiring needs no replace of a marker another
   program may hold open. */
const DONE_RE = /^reset-done-[0-9a-f]{16}\.json$/;
/* The single-instance lock's own names in this folder. Windows writes the first.
   Linux writes the other three, each a link. None of them is the desk's. */
const LOCK_FILES = ["lockfile", "SingletonLock", "SingletonCookie", "SingletonSocket"];
const OWNED = ["etiuda-ring.json", "etiuda-team.json"];
/* Where the desk keeps more than one account's work: what it set aside, a dated folder each, and the catalogs' earlier versions, a
   folder named for each account with scoped.json beside, naming whose the loose ones are (shell/main.js storeSetAside, historyDir). */
/* An account's own key with its teams, beside those folders, and where the first key's teams keep their files (shell/main.js deskSetKeep,
   deskTeamFile): relay/ itself and these, a later key's in relay/<place>/. */
const DESK_SET_RE = /^desk-([0-9a-f]{32})(?:\.[0-9a-z-]+)?\.json$/, RELAY_DIR = "relay", PLACE_RE = /^k-[0-9a-f]{16}$/;
const FIRST_FILES = ["stats-seal.json", "stats-named.json", "answers-kept"];
const ASIDE_DIR = "Previous account", HISTORY_DIR = "catalog-history", HISTORY_SCOPE = "scoped.json";
const WHO_RE = /^[0-9a-f]{32}$/;
/* What says whose a set-aside folder is, removed last, so a stop partway leaves the rest still known as its owner's. */
const OWNER_FILES = ["owner.json", "store.json"];
const BUSY = { EPERM: 1, EBUSY: 1, EACCES: 1 };
const PAUSE = new Int32Array(new SharedArrayBuffer(4));

function isLicenceName(name) {
  const n = String(name || "").toLowerCase();
  if (LICENCE_FILES.indexOf(n) >= 0) return true; /* plant:reset-keep-licence */
  if (n === LEAVE_NAME) return true; /* plant:reset-keep-leave */
  return false;
}

function isLockName(name) {
  const n = String(name || "").toLowerCase();
  for (let i = 0; i < LOCK_FILES.length; i++) {
    if (LOCK_FILES[i].toLowerCase() === n) return true;
  }
  return false;
}

function within(root, abs) {
  const rel = path.relative(path.resolve(String(root || "")), abs);
  if (rel === "") return true;
  if (rel.startsWith("..") || path.isAbsolute(rel)) return false;
  return true;
}

function pathOutside(roots, target) {
  const abs = path.resolve(String(target || ""));
  const list = Array.isArray(roots) ? roots : [];
  for (let i = 0; i < list.length; i++) {
    if (within(list[i], abs)) return false;
  }
  return true; /* plant:reset-confine */
}

/* A missing path is not outside by itself. A link is not followed, so its target is not read. */
function realOutside(roots, target) {
  let st;
  try { st = fs.lstatSync(target); }
  catch (e) {
    if (e && e.code === "ENOENT") return false;
    return pathOutside(roots, target);
  }
  if (st.isSymbolicLink()) return false;
  try { return pathOutside(roots, fs.realpathSync(target)); }
  catch (e) { return pathOutside(roots, target); }
}

function samePath(a, b) {
  const x = path.resolve(String(a || ""));
  const y = path.resolve(String(b || ""));
  return process.platform === "win32" ? x.toLowerCase() === y.toLowerCase() : x === y;
}

/* A catalog file is one whose name the sync, the set-aside and Reset's warning count (sync.cjs CATALOG_RE): one they pass over was
   neither carried nor warned about, so Reset leaves it. */
function ownedName(name) {
  const n = String(name || "").toLowerCase();
  if (OWNED.indexOf(n) >= 0) return true;
  return CATALOG_RE.test(n);
}

function lstatOf(p) {
  try { return fs.lstatSync(p); }
  catch (e) {
    if (e && e.code === "ENOENT") return null;
    throw e;
  }
}

function namesOf(dir) {
  try { return fs.readdirSync(dir); }
  catch (e) {
    if (e && e.code === "ENOENT") return [];
    throw e;
  }
}

function remember(seen, p) {
  const abs = path.resolve(p);
  const id = process.platform === "win32" ? abs.toLowerCase() : abs;
  if (seen.has(id)) return "";
  seen.add(id);
  return abs;
}

function refused(detail, userData, roots, keep) {
  return {
    ok: false, reason: "refused", changed: false, remove: [],
    detail: detail || "", keep: keep || [], roots: roots || [], userData: userData || ""
  };
}

/* A file this pass judges by. "No such file" is thrown as it came. One another program holds, or the computer is too short to open, is thrown
   with `held` its path after a short while of asking: nothing is removed on a guess of what it says. Any other failure that lasts two seconds
   is a damaged file, renamed aside and thrown as missing, so a Reset is a way out; held where it cannot be renamed. */
const READ_TRIES = 10, DAMAGED_TRIES = 50, HELD_CODES = ["EPERM", "EACCES", "EBUSY", "EMFILE", "ENFILE", "ENOMEM"];
function readHeld(file, enc) {
  for (let i = 1; ; i++) {
    try { return fs.readFileSync(file, enc); }
    catch (e) {
      if (e.code === "ENOENT" || e.code === "ENOTDIR") throw e; /* plant:reset-read-held */
      const waits = HELD_CODES.indexOf(e.code) >= 0;
      if (i < (waits ? READ_TRIES : DAMAGED_TRIES)) { pause(); continue; }
      if (waits) { e.held = file; throw e; }
      const ext = path.extname(file), to = file.slice(0, file.length - ext.length) + ".unread-" + crypto.randomBytes(6).toString("hex") + ext;
      try { fs.renameSync(file, to); } catch { e.held = file; throw e; }
      throw Object.assign(e, { code: "ENOENT", aside: to });
    }
  }
}
/* What the desk file says about the folders a reset may touch: the catalog folder setting, and this desk's own ids under desks/
   (its key now and every key kept aside), read from desk.json or the newest backup that parses; empty where none does, thrown where
   the one to read is held. */
function deskFacts(user) {
  const names = ["desk.json"];
  for (let n = 1; n <= 9; n++) names.push("desk.bak" + n + ".json");
  for (let i = 0; i < names.length; i++) {
    let doc = null;
    try { doc = JSON.parse(readHeld(path.join(user, names[i]), "utf8")); } catch (e) { if (e.held) throw e; continue; }
    if (!doc || typeof doc !== "object") continue;
    let keys = doc.keys;
    if (typeof keys === "string") { try { keys = JSON.parse(keys || "{}"); } catch (e) { keys = {}; } }
    const setting = keys && typeof keys === "object" && typeof keys.eCatalogFolder === "string" ? keys.eCatalogFolder : "";
    const ids = [];
    [doc.branch].concat(Array.isArray(doc.branchOld) ? doc.branchOld : []).forEach(b => {
      const pub = b && b.sign ? String(b.sign.pub) : "";
      if (/^[0-9a-f]{64}$/.test(pub)) ids.push("k-" + crypto.createHash("sha256").update(Buffer.from(pub, "hex")).digest("hex").slice(0, 16));
    });
    return { setting: setting, ids: ids, place: PLACE_RE.test(String(doc.place)) ? doc.place : "" };
  }
  return { setting: "", ids: [], place: null };
}

const whoOf = v => (WHO_RE.test(String(v || "")) ? String(v) : "");
const isDir = p => { const st = lstatOf(p); return !!st && st.isDirectory() && !st.isSymbolicLink(); };
/* ONE PERSON'S RESET NEVER REMOVES ANOTHER'S WORK. Of those two folders, what is the resetting person's own (`who`, the store's account
   key), in the order it goes, and what stays: another's, and whatever names no owner or cannot be read; with `who` "", all of it.
   `ownerOf` answers the account a set-aside folder names, or "". A link names none. Thrown while what names an owner is held: taken as
   nobody's, the person's own work would stay behind a Reset said to be done. */
function splitWork(user, who, ownerOf) {
  const own = [], stays = [];
  const owner = dir => { try { return whoOf(ownerOf(dir)); } catch (e) { if (e.held) throw e; return ""; } }; /* plant:reset-owner-held */
  const inside = (dir, take) => {
    if (!lstatOf(dir)) return;
    let names = null;
    try { names = isDir(dir) ? namesOf(dir) : null; } catch (e) { names = null; }
    if (names === null) { stays.push(dir); return; }
    const was = stays.length;
    take(dir, names);
    if (stays.length === was) own.push(dir);
  };
  inside(path.join(user, ASIDE_DIR), (dir, names) => names.forEach(name => {
    const at = path.join(dir, name), set = DESK_SET_RE.exec(name);
    if (who && set && set[1] === who && !isDir(at)) { own.push(at); return; } /* plant:reset-own-key */
    if (!who || !isDir(at) || owner(at) !== who) { stays.push(at); return; } /* plant:reset-keep-others */
    namesOf(at).forEach(n => { if (OWNER_FILES.indexOf(n) < 0) own.push(path.join(at, n)); }); /* plant:reset-owner-last */
    own.push(at);
  }));
  inside(path.join(user, HISTORY_DIR), (dir, names) => {
    const scope = path.join(dir, HISTORY_SCOPE);
    let mark = null, loose = false;
    try { mark = JSON.parse(readHeld(scope, "utf8")); } catch (e) { if (e.held) throw e; mark = null; }
    names.filter(n => n !== HISTORY_SCOPE).forEach(n => {
      const at = path.join(dir, n), whose = WHO_RE.test(n) && isDir(at) ? n : whoOf(mark && mark.loose);
      const mine = !!who && whose === who; /* plant:reset-keep-versions */
      if (!mine && whose !== n) loose = true;
      (mine ? own : stays).push(at);
    });
    if (names.indexOf(HISTORY_SCOPE) >= 0) (loose ? stays : own).push(scope);
  });
  return { own: own, stays: stays };
}
/* The files the keys' teams keep, split the same way where a key of another account's is kept here; `place` is where the resetting one's
   are, null where no desk file says, which keeps them all, and `ids` its keys. */
function splitTeams(user, place, ids, stays) {
  const own = [], kept = [], dir = path.join(user, RELAY_DIR);
  if (!stays.some(p => /^desk-.*\.json$/.test(path.basename(p)))) return { own: own, stays: kept };
  const sort = (p, at) => { if (lstatOf(p)) (place !== null && (at === place || ids.indexOf(at) >= 0) ? own : kept).push(p); }; /* plant:reset-keep-teams */
  FIRST_FILES.forEach(n => sort(path.join(user, n), ""));
  if (isDir(dir)) namesOf(dir).forEach(n => sort(path.join(dir, n), PLACE_RE.test(n) ? n : ""));
  return { own: own, stays: kept };
}
/* Whether work that is not `who`'s lies here and would stay through a Reset. */
function keepsOthers(opts) {
  const o = opts || {};
  return splitWork(path.resolve(String(o.userData || "")), whoOf(o.who), typeof o.ownerOf === "function" ? o.ownerOf : () => "").stays.length > 0;
}

/* The default catalog is a root only when the setting names it, or names nothing, and it holds
   no other account's catalogs (`apart`). A folder the user chose is never a root. The default,
   when it is itself a link, is skipped. Its desks/ sits in `defaultDeskRoot` where one is given, a root with it unless that is a link, else in
   the default itself. */
function planReset(opts) {
  const o = opts || {};
  const rawUser = String(o.userData || "");
  if (!path.isAbsolute(rawUser)) return refused("the desk folder is not an absolute path", rawUser);
  const user = path.resolve(rawUser);
  const userSt = lstatOf(user);
  if (userSt && userSt.isSymbolicLink()) return refused("the desk folder is a link", user);
  if (userSt && !userSt.isDirectory()) return refused("the desk folder is not a folder", user);
  const setting = String(o.catalogSetting || "").trim();
  const rawDefault = String(o.defaultCatalog || "");
  const ids = (Array.isArray(o.deskIds) ? o.deskIds : []).map(String).filter(id => /^k-[0-9a-f]{16}$/.test(id));
  const roots = [user];
  let catalog = "", desksAt = "";
  if (path.isAbsolute(rawDefault)) {
    const def = path.resolve(rawDefault);
    const named = (!setting || samePath(setting, def)) && o.apart !== true; /* plant:reset-apart */
    const defSt = lstatOf(def);
    if (named && !(defSt && defSt.isSymbolicLink())) {
      catalog = def;
      if (!samePath(def, user)) roots.push(def);
      const rawTop = String(o.defaultDeskRoot || "");
      const top = path.isAbsolute(rawTop) ? path.resolve(rawTop) : def, topSt = lstatOf(top);
      if (!(topSt && topSt.isSymbolicLink())) {
        desksAt = path.join(top, "desks");
        if (!roots.some(r => samePath(r, top))) roots.push(top);
      }
    }
  }
  const remove = [];
  const keep = [];
  const seen = new Set();
  const work = splitWork(user, whoOf(o.who), typeof o.ownerOf === "function" ? o.ownerOf : () => "");
  work.stays.forEach(p => { const abs = remember(seen, p); if (abs) keep.push(abs); });
  const teams = splitTeams(user, whoOf(o.who) && typeof o.place === "string" ? o.place : null, ids, work.stays), relay = path.join(user, RELAY_DIR);
  teams.stays.forEach(p => { const abs = remember(seen, p); if (abs) keep.push(abs); });
  if (teams.stays.some(p => samePath(path.dirname(p), relay))) remember(seen, relay);
  /* Before desk.json, which says whose they are. */
  teams.own.forEach(p => { const abs = remember(seen, p); if (abs) remove.push(abs); });
  work.own.forEach(p => { const abs = remember(seen, p); if (abs) remove.push(abs); });
  namesOf(user).forEach(name => {
    if (samePath(name, ASIDE_DIR) || samePath(name, HISTORY_DIR)) return;
    if (name.toLowerCase() === MARKER_NAME.toLowerCase()) return;
    if (isLockName(name)) return;
    const at = path.join(user, name);
    if (catalog && samePath(at, catalog)) return;
    const st = lstatOf(at);
    if (!st) return;
    if (!st.isSymbolicLink() && st.isFile() && isLicenceName(name)) {
      const abs = remember(seen, at);
      if (abs) keep.push(abs);
      return;
    }
    const abs = remember(seen, at);
    if (abs) remove.push(abs);
  });
  if (catalog && !samePath(catalog, user)) {
    namesOf(catalog).forEach(name => {
      if (!ownedName(name)) return;
      const at = path.join(catalog, name);
      const st = lstatOf(at);
      if (!st || (st.isDirectory() && !st.isSymbolicLink())) return;
      const abs = remember(seen, at);
      if (abs) remove.push(abs);
    });
    /* This desk's own folders under desks/, whole, where desks/ is a real folder: a link there is never passed through. */
    const desks = desksAt, desksSt = desks ? lstatOf(desks) : null;
    if (desksSt && desksSt.isDirectory() && !desksSt.isSymbolicLink()) {
      ids.forEach(id => {
        const at = path.join(desks, id);
        const keepIt = !lstatOf(at); /* plant:reset-own-desks */
        if (keepIt) return;
        const abs = remember(seen, at);
        if (abs) remove.push(abs);
      });
    }
  }
  for (let i = 0; i < remove.length; i++) {
    if (pathOutside(roots, remove[i]) || realOutside(roots, remove[i]))
      return refused("a path lies outside the desk's folders", user, roots, keep);
  }
  return { ok: true, reason: "", changed: false, remove: remove, keep: keep, roots: roots, userData: user, detail: "" };
}

function pause() { Atomics.wait(PAUSE, 0, 0, 40); }

function attempt(fn) {
  let last = null;
  for (let i = 0; i < 8; i++) {
    try { fn(); return null; }
    catch (e) {
      if (e && e.code === "ENOENT") return null;
      last = e;
      if (e && BUSY[e.code] && i < 7) { pause(); continue; }
      return e;
    }
  }
  return last;
}

/* A link is unlinked as a link. Its target, and anything only reached through it, stays. A folder
   that cannot be listed is a failed entry like a file that will not unlink, so the pass records it. */
function removeEntry(p) {
  const st = lstatOf(p);
  if (!st) return null;
  if (st.isSymbolicLink()) return attempt(() => fs.unlinkSync(p));
  if (st.isDirectory()) {
    let names;
    try { names = namesOf(p); } catch (e) { if (!e.path) e.path = p; return e; } /* plant:reset-unlisted */
    for (let i = 0; i < names.length; i++) {
      const err = removeEntry(path.join(p, names[i]));
      if (err) return err;
    }
    return attempt(() => fs.rmdirSync(p));
  }
  return attempt(() => fs.unlinkSync(p));
}

function applyReset(plan) {
  if (!plan || plan.ok !== true) return { ok: false, reason: "refused", changed: false };
  const roots = Array.isArray(plan.roots) ? plan.roots : [];
  const remove = Array.isArray(plan.remove) ? plan.remove : [];
  for (let i = 0; i < remove.length; i++) {
    if (pathOutside(roots, remove[i]) || realOutside(roots, remove[i]))
      return { ok: false, reason: "refused", changed: false };
  }
  let changed = false;
  for (let i = 0; i < remove.length; i++) {
    if (pathOutside(roots, remove[i]) || realOutside(roots, remove[i]))
      return { ok: false, reason: "refused", changed: changed };
    if (plan.userData && samePath(remove[i], plan.userData)) continue;
    const err = removeEntry(remove[i]);
    if (err) {
      const unlisted = [];
      return {
        ok: false, reason: String(err.code || err.message || "refused"), changed: changed,
        owed: expandRemaining(remove, i, unlisted), unlisted: unlisted,
        blocked: err.path ? path.resolve(String(err.path)) : remove[i]
      };
    }
    changed = true;
  }
  return { ok: true, changed: changed, owed: [] };
}

/* What a failed pass still has to remove: the entry that stopped it, and every later entry,
   each directory listed as the files still inside it and then itself. A later start unlinks
   those paths and does not walk again, so a file created after the pass is not among them;
   a directory that could not be listed goes into `unlisted`, and is the one a later start walks. */
function expandRemaining(remove, fromIndex, unlisted) {
  const out = [];
  const walk = (p) => {
    const st = lstatOf(p);
    if (!st) return;
    if (st.isSymbolicLink() || !st.isDirectory()) { out.push(path.resolve(p)); return; }
    let names = [];
    try { names = namesOf(p); } catch (e) { names = []; if (Array.isArray(unlisted)) unlisted.push(path.resolve(p)); }
    for (let i = 0; i < names.length; i++) walk(path.join(p, names[i]));
    out.push(path.resolve(p));
  };
  for (let i = fromIndex; i < remove.length; i++) walk(remove[i]);
  return out;
}

function removeExact(p) {
  const st = lstatOf(p);
  if (!st) return null;
  if (st.isSymbolicLink() || !st.isDirectory()) return attempt(() => fs.unlinkSync(p));
  return attempt(() => fs.rmdirSync(p));
}

function owedAllowed(p, user, roots) {
  if (!p || pathOutside(roots, p) || realOutside(roots, p)) return false;
  if (samePath(p, user)) return false;
  const base = path.basename(p);
  if (base.toLowerCase() === MARKER_NAME.toLowerCase()) return false;
  if (!samePath(path.dirname(p), user)) return true;
  if (isLockName(base) || isLicenceName(base)) return false;
  return true;
}

/* Only the paths the failed pass recorded. */
function applyOwed(doc, roots) {
  const owed = Array.isArray(doc.owed) ? doc.owed : [];
  const unlisted = new Set((Array.isArray(doc.unlisted) ? doc.unlisted : []).map(p => path.resolve(String(p || ""))));
  const stillUnlisted = list => list.filter(p => unlisted.has(p));
  const user = doc.userData;
  const left = [];
  let changed = false;
  let blocked = "";
  for (let i = 0; i < owed.length; i++) {
    const p = path.resolve(String(owed[i] || ""));
    if (!owedAllowed(p, user, roots)) continue;
    const st = lstatOf(p);
    if (!st) continue;
    const err = unlisted.has(p) ? removeEntry(p) : removeExact(p);
    if (err) {
      left.push(p);
      for (let j = i + 1; j < owed.length; j++) {
        const rest = path.resolve(String(owed[j] || ""));
        if (owedAllowed(rest, user, roots) && lstatOf(rest)) left.push(rest);
      }
      return {
        ok: false, changed: changed, owed: left, unlisted: stillUnlisted(left),
        blocked: err.path ? path.resolve(String(err.path)) : p,
        reason: String(err.code || err.message || "refused")
      };
    }
    changed = true;
  }
  if (left.length) return { ok: false, changed: changed, owed: left, blocked: blocked, reason: "refused" };
  return { ok: true, changed: changed, owed: [] };
}

function commitReset(opts) {
  return commitPlan(planReset(opts));
}
function commitPlan(plan) {
  if (!plan.ok) return plan;
  return Object.assign({ keep: plan.keep, remove: plan.remove }, applyReset(plan));
}

/* Nothing is staged on what cannot be read: {reason: "held", paths} names the file in the way. */
function stageHeld(file) { return { ok: false, reason: "held", changed: false, paths: noticePaths(file) }; }
function stageReset(opts) {
  let plan = null;
  try { plan = planReset(opts || {}); } catch (e) { if (e.held) return stageHeld(heldFile(e)); throw e; }
  if (!plan.ok) return { ok: false, reason: "refused", changed: false, detail: plan.detail || "" };
  const user = plan.userData;
  const marker = path.join(user, MARKER_NAME);
  if (pathOutside([user], marker)) return { ok: false, reason: "refused", changed: false };
  const body = JSON.stringify({ v: 1, userData: user, catalogSetting: String((opts && opts.catalogSetting) || ""), attempts: 0, who: whoOf(opts && opts.who), apart: !!opts && opts.apart === true, nonce: crypto.randomBytes(8).toString("hex") });
  const tmp = marker + ".tmp";
  try {
    fs.writeFileSync(tmp, body);
    fs.renameSync(tmp, marker);
  } catch (e) {
    try { fs.unlinkSync(tmp); } catch (err) { /* the marker was not written */ }
    return HELD_CODES.indexOf(e.code) >= 0 ? stageHeld(marker) : { ok: false, reason: "refused", changed: false };
  }
  return { ok: true, changed: false, marker: marker };
}

function dropMarker(marker) {
  try { fs.unlinkSync(marker); } catch (e) { /* already gone */ }
}
/* The marker's nonce, or for a marker staged without one a digest of its bytes. */
function markerKey(raw, doc) {
  return doc && typeof doc.nonce === "string" && /^[0-9a-f]{16}$/.test(doc.nonce) ? doc.nonce : crypto.createHash("sha256").update(raw).digest("hex").slice(0, 16);
}
function doneFile(user, key) { return path.join(user, "reset-done-" + key + ".json"); }
/* The marker goes once its done file stands, and the done file after it; a marker that will not go is never run again, and the next
   start only tries again to remove it. `raw` the marker's bytes as the pass read them. */
function retireMarker(marker, user, raw) {
  const st = lstatOf(marker);
  if (!st || st.isSymbolicLink() || !st.isFile()) return;
  if (raw === null) { try { raw = readHeld(marker); } catch (e) { raw = null; } }
  if (raw !== null) {
    let doc = null;
    try { doc = JSON.parse(raw.toString("utf8")); } catch (e) { doc = null; }
    try { fs.writeFileSync(doneFile(user, markerKey(raw, doc)), "{\"v\":1}", { flag: "wx" }); } catch (e) { /* written before, or refused */ }
  }
  if (!attempt(() => fs.unlinkSync(marker)) && raw !== null) dropDone(user);
}
/* Every done file whose marker is gone. */
function dropDone(user) {
  if (lstatOf(path.join(user, MARKER_NAME))) return;
  let names = [];
  try { names = namesOf(user); } catch (e) { names = []; }
  for (const n of names) if (DONE_RE.test(n)) attempt(() => fs.unlinkSync(path.join(user, n)));
}

/* Dropped only when the pass completes, or the marker will not parse, or it names another
   folder. A failed pass leaves it held. Without the lock, nothing here is read. No folder the
   marker names is a root: the default is the caller's own (`defaultCatalog`, a path or a
   function answering one), and the setting is the desk file's. The
   marker's setting is read only where the desk file has none, and it can only keep the
   default from being a root. The marker says who is resetting, since the sign-in goes in the
   pass itself; one that does not say keeps every account's work. */
function honourPendingReset(opts) {
  if (!opts || opts.holdsLock !== true) return { pending: false, changed: false };
  const raw = String((opts && opts.userData) || "");
  if (!path.isAbsolute(raw)) return { pending: false, changed: false };
  const user = path.resolve(raw);
  const dirSt = lstatOf(user);
  if (!dirSt) return { pending: false, changed: false };
  if (dirSt.isSymbolicLink() || !dirSt.isDirectory()) return { pending: false, changed: false };
  const marker = path.join(user, MARKER_NAME);
  const mst = lstatOf(marker);
  if (!mst) return { pending: false, changed: false };
  if (mst.isSymbolicLink() || !mst.isFile()) {
    dropMarker(marker);
    return { pending: true, ok: false, changed: false };
  }
  let doc = null, bytes = null;
  try { bytes = readHeld(marker); doc = JSON.parse(bytes.toString("utf8")); }
  catch (e) {
    if (e.held) return heldPass(user, null, e);
    dropMarker(marker);
    return { pending: true, ok: false, changed: false };
  }
  if ((doc && doc.done === true) || lstatOf(doneFile(user, markerKey(bytes, doc)))) { /* plant:reset-done-read */
    if (!attempt(() => fs.unlinkSync(marker))) dropDone(user);
    return { pending: false, changed: false };
  }
  if (!doc || doc.v !== 1 || !samePath(doc.userData, user)) {
    dropMarker(marker);
    return { pending: true, ok: false, changed: false };
  }
  /* Another account's desk since an unfinished pass: the Reset ends there, and nothing of that account's goes. */
  let now = "", facts = null;
  try { now = deskWho(user); facts = deskFacts(user); }
  catch (e) { if (e.held) return heldPass(user, doc, e); throw e; } /* plant:reset-pass-held */
  if (whoOf(doc.who) && now && now !== whoOf(doc.who)) {
    retireMarker(marker, user, bytes);
    return { pending: false, changed: false };
  }
  /* A pass that met a held file, or left something owed, waits for Try again, however many starts come first. */
  const owes = Array.isArray(doc.owed) && doc.owed.length > 0;
  if (doc.held === true || (owes && doc.held !== false)) { /* plant:reset-held-waits */
    return {
      pending: true, ok: false, changed: false, notice: true, unread: !!doc.unread,
      paths: noticePaths(doc.unread || doc.blocked || (owes ? doc.owed[0] : marker)), owed: owes ? doc.owed : []
    };
  }
  let own = "";
  try { own = String((typeof opts.defaultCatalog === "function" ? opts.defaultCatalog() : opts.defaultCatalog) || ""); } catch (e) { own = ""; }
  let ownTop = "";
  try { ownTop = String((typeof opts.defaultDeskRoot === "function" ? opts.defaultDeskRoot() : opts.defaultDeskRoot) || ""); } catch (e) { ownTop = ""; }
  const planOpts = {
    userData: user,
    defaultCatalog: own, defaultDeskRoot: ownTop, catalogSetting: facts.setting || String(doc.catalogSetting || ""), /* plant:reset-own-default */
    deskIds: facts.ids, place: facts.place, who: whoOf(doc.who), apart: doc.apart === true, ownerOf: opts.ownerOf
  };
  let plan = null;
  try { plan = planReset(planOpts); } catch (e) { if (e.held) return heldPass(user, doc, e); throw e; }
  if (owes && !plan.ok) return { pending: true, ok: false, changed: false };
  const done = owes ? applyOwed(doc, plan.roots) : commitPlan(plan);
  if (done && done.ok) {
    retireMarker(marker, user, bytes);
    return { pending: true, ok: true, changed: true };
  }
  return rememberOwed(user, doc, done);
}

const heldFile = e => (typeof e.held === "string" ? e.held : String(e.path || ""));
/* The pass not begun, since a file it judges by is held: nothing is removed, and the person is told what is in the way (`unread`). The marker
   says so too, so no later start runs the Reset over work made since; `unmarked` where it did not take that. */
function heldPass(user, doc, e) {
  const file = heldFile(e) || path.join(user, MARKER_NAME);
  const marked = !!doc && writeMarker(user, Object.assign({}, doc, { held: true, unread: file })); /* plant:reset-held-kept */
  return { pending: true, ok: false, changed: false, notice: true, unread: true, unmarked: !marked, paths: noticePaths(file) };
}
/* The same word put on a marker that was itself held. Answers whether nothing is left to mark. */
function holdPendingReset(opts) {
  if (!opts || opts.holdsLock !== true || !path.isAbsolute(String(opts.userData || ""))) return true;
  const user = path.resolve(String(opts.userData)), marker = path.join(user, MARKER_NAME);
  let doc = null;
  try { doc = JSON.parse(readHeld(marker, "utf8")); } catch (e) { return !e.held; }
  if (!doc || doc.v !== 1 || doc.held === true) return true;
  return writeMarker(user, Object.assign(doc, { held: true, unread: marker }));
}
/* Whose desk store.json names now, or "". It goes last in a pass, so while a Reset is unfinished it still names the person resetting.
   Thrown while it is held: read as nobody's, one person's Reset would take the work of another who signed in since. */
function deskWho(user) {
  try { const s = JSON.parse(readHeld(path.join(user, "store.json"), "utf8")); return whoOf(s.who) || whoOf(s.last); } catch (e) { if (e.held) throw e; return ""; }
}

function noticePaths(blocked) {
  const list = Array.isArray(blocked) ? blocked : (blocked ? [blocked] : []);
  const names = [];
  for (let i = 0; i < list.length; i++) {
    const base = path.basename(String(list[i] || ""));
    if (base && names.indexOf(base) < 0) names.push(base);
  }
  return names;
}

function writeMarker(user, doc) {
  const marker = path.join(user, MARKER_NAME);
  if (pathOutside([user], marker)) return false;
  const tmp = marker + ".tmp";
  try {
    fs.writeFileSync(tmp, JSON.stringify(doc));
    const err = attempt(() => fs.renameSync(tmp, marker));
    if (err) throw err;
    return true;
  } catch (e) {
    try { fs.unlinkSync(tmp); } catch (err) { /* the marker was not written */ }
    return false;
  }
}

/* The marker keeps the paths still owed and the time of the pass that failed. A later start
   reads that list. The names are what the page says is in the way. */
function rememberOwed(user, doc, done) {
  if (!done || !Array.isArray(done.owed) || !done.owed.length) {
    return { pending: true, ok: false, changed: !!(done && done.changed) };
  }
  const blocked = done.blocked || done.owed[0];
  const next = {
    v: 1,
    userData: user,
    catalogSetting: String(doc.catalogSetting || ""),
    attempts: (doc.attempts || 0) + 1,
    who: whoOf(doc.who), /* plant:reset-who-kept */
    apart: doc.apart === true,
    owed: done.owed,
    unlisted: Array.isArray(done.unlisted) ? done.unlisted : [],
    owedAt: doc.owedAt || new Date().toISOString(),
    blocked: blocked || "",
    held: true
  };
  if (typeof doc.nonce === "string" && /^[0-9a-f]{16}$/.test(doc.nonce)) next.nonce = doc.nonce;
  writeMarker(user, next);
  return {
    pending: true, ok: false, changed: !!done.changed, notice: true,
    paths: noticePaths(blocked), owed: done.owed
  };
}

/* The person's Try again: un-holds the marker for the next start and deletes nothing live. */
function retryPendingReset(opts) {
  if (!opts || opts.holdsLock !== true) return { ok: false, reason: "refused", changed: false };
  const raw = String(opts.userData || "");
  if (!path.isAbsolute(raw)) return { ok: false, reason: "refused", changed: false };
  const user = path.resolve(raw);
  const marker = path.join(user, MARKER_NAME);
  const mst = lstatOf(marker);
  if (!mst || mst.isSymbolicLink() || !mst.isFile()) return { ok: false, reason: "none", changed: false };
  let doc = null;
  try { doc = JSON.parse(readHeld(marker, "utf8")); }
  catch (e) {
    if (e.held) return Object.assign(heldPass(user, null, e), { reason: "held" });
    dropMarker(marker);
    return { ok: false, reason: "refused", changed: false };
  }
  if (!doc || doc.v !== 1 || !samePath(doc.userData, user)) {
    dropMarker(marker);
    return { ok: false, reason: "refused", changed: false };
  }
  doc.held = false;
  delete doc.unread;
  if (!writeMarker(user, doc)) return { ok: false, reason: "refused", changed: false };
  return { ok: true, changed: false, marker: marker };
}

function stopPendingReset(opts) {
  if (!opts || opts.holdsLock !== true) return { ok: false, reason: "refused" };
  const raw = String(opts.userData || "");
  if (!path.isAbsolute(raw)) return { ok: false, reason: "refused" };
  const user = path.resolve(raw);
  const marker = path.join(user, MARKER_NAME);
  if (pathOutside([user], marker)) return { ok: false, reason: "refused" };
  let bytes = null;
  try { bytes = readHeld(marker); } catch (e) { if (e.held) return { ok: false, reason: "held" }; } /* plant:reset-stop-held */
  retireMarker(marker, user, bytes);
  return { ok: true };
}

const RESET_NOTICE_CHANNEL = "etiuda:reset-unfinished";

function deliverResetNotice(win, notice) {
  const paths = notice && Array.isArray(notice.paths) ? notice.paths.filter(p => typeof p === "string" && p) : [];
  if (!paths.length || !win || !win.webContents || typeof win.webContents.send !== "function") return false;
  win.webContents.send(RESET_NOTICE_CHANNEL, { paths: paths, unread: notice.unread === true });
  return true;
}

/* What readDesk calls a first run: no desk file and no backup of one. A missing folder is not. */
function wouldStartNew(dir) {
  let names;
  try { names = fs.readdirSync(dir); }
  catch (e) { return false; }
  for (let i = 0; i < names.length; i++) {
    const n = names[i];
    if (n.toLowerCase() === "desk.json") return false;
    if (/^desk\.bak[1-9]\.json$/i.test(n)) return false;
  }
  return true;
}

module.exports = {
  planReset: planReset,
  keepsOthers: keepsOthers,
  applyReset: applyReset,
  commitReset: commitReset,
  stageReset: stageReset,
  honourPendingReset: honourPendingReset,
  holdPendingReset: holdPendingReset,
  retryPendingReset: retryPendingReset,
  stopPendingReset: stopPendingReset,
  deliverResetNotice: deliverResetNotice,
  wouldStartNew: wouldStartNew,
  MARKER_NAME: MARKER_NAME,
  LICENCE_FILES: LICENCE_FILES,
  LEAVE_NAME: LEAVE_NAME,
  LOCK_FILES: LOCK_FILES
};
