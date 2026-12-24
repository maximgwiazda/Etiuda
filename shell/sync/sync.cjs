"use strict";
/* THE SYNC OF A PERSON'S STORE: what follows the person between their computers, kept in this computer's own place in the store
   (desks/<its id>/), sealed under K by the relay channel (shell/relay/channel.cjs), and merged on read from every other computer's
   place. Pure but for what the caller passes in, so legs run it over stand-ins.

   WHAT FOLLOWS is an allowlist and nothing else reaches the store: the settings named in SETTINGS, the personal layer's own edits
   over a catalog (LAYER_RE), and the person's own catalog files. A team's key, its mirror, a sign-in token and the desk's identity
   live elsewhere (desk.json's envelope, signin.json, the relay's mirrors) and are never read here.

   THE MERGE, per item: a setting by the later write; an edit or a catalog file by the later write where only one computer changed it
   since it last took the other's, and where both changed it, the later write in place on every computer and the earlier version kept
   aside on the computer whose write gave way, so nothing is lost. Each entry names who wrote it, when, and the other computers' entries it was made over
   (`seen`), so "changed since it last took the other's" is read from the entries alone. */
const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");

const SYNC_NAME = "sync.json";
const SYNC_KIND = "etiuda-store-sync";
const SETTINGS = ["eUiLang", "eTheme", "eAgent", "eLang", "eMotionOff", "ePills", "eHdrPills", "eShortcuts",
  "eCollapsed", "eNotifyCatalogOff", "eAiOff"];
/* The personal layer's own edits over a catalog, loose or under the catalog's namespace (src/modules/storage.js LAYER_KEYS); its
   counts, its team shares and its edition marks stay with the computer. */
const LAYER_RE = /^e(?:[0-9a-z]+~)?(?:Pack|CatOrder|IntentOrder|LinksAside|RequestsAside)$/;
const CATALOG_RE = /^(?!(?:CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9]) *(?:\.|$))[^\\/:*?"<>|\u0000-\u001f]{1,120}\.ec$/i;
const CATALOG_MAX = 20 * 1024 * 1024;
const VALUE_MAX = 8 * 1024 * 1024;
const ITEMS_MAX = 65536;
const ID_RE = /^k-[0-9a-f]{16}$/;
const HEX64 = /^[0-9a-f]{64}$/;

const sha = text => crypto.createHash("sha256").update(Buffer.from(String(text), "utf8")).digest("hex");
const has = (o, k) => !!o && typeof o === "object" && Object.prototype.hasOwnProperty.call(o, k);
const plain = v => !!v && typeof v === "object" && !Array.isArray(v);

/* An item is "k:<desk key>", "f:<catalog file name>", or one field of a personal layer's key, "k:<key>#<field>" or, for a field that
   is a map, "k:<key>#<field>/<its key>", so two computers changing different cards of one catalog both stand with no copy kept. */
/* A part of a field item that names an object's own machinery is no field: it would reach Object.prototype where it is put back. */
const PROTO_PART = /(^|[/#]|\[\])(__proto__|constructor|prototype)($|[/[])/;
function follows(item) {
  const s = String(item), at = s.indexOf("#");
  if (s.startsWith("k:") && at > 0) return LAYER_RE.test(s.slice(2, at)) && at < s.length - 1 && !PROTO_PART.test(s.slice(at)); /* plant:follows-proto */
  if (s.startsWith("k:")) return SETTINGS.indexOf(s.slice(2)) >= 0 || LAYER_RE.test(s.slice(2)); /* plant:follows */
  if (s.startsWith("f:")) return CATALOG_RE.test(s.slice(2));
  return false;
}
const isSetting = item => String(item).startsWith("k:") && SETTINGS.indexOf(String(item).slice(2)) >= 0;
/* Where a catalog's bytes sit in a computer's place: by a hash of its name, so no file name meets the relay's path rules. */
const fileRel = (id, item) => "desks/" + id + "/c/" + sha(item).slice(0, 32) + ".ec";
const syncRel = id => "desks/" + id + "/" + SYNC_NAME;

/* This computer's items as they stand: its desk keys and catalog files, each that follows, value by item. One past its cap is left out
   and named in `held` where given, so the merge leaves it as it was rather than reading it as removed. */
function localItems(keys, files, held) {
  const out = {};
  for (const k of Object.keys(plain(keys) ? keys : {})) {
    const v = keys[k];
    if (typeof v !== "string" || !follows("k:" + k)) continue;
    if (v.length > VALUE_MAX) { if (Array.isArray(held)) held.push("k:" + k); continue; } /* plant:held-value */
    const parts = LAYER_RE.test(k) ? fieldsOf(v) : null; /* plant:fields */
    if (!parts) { out["k:" + k] = v; continue; }
    for (const p of Object.keys(parts)) out["k:" + k + "#" + p] = parts[p];
  }
  for (const n of Object.keys(plain(files) ? files : {})) {
    const v = files[n];
    if (typeof v !== "string" || !follows("f:" + n)) continue;
    /* A catalog that does not read as one whole document is mid-save or damaged: held as it stood, and taken once it reads whole. */
    if (Buffer.byteLength(v, "utf8") <= CATALOG_MAX && readsWhole(v)) out["f:" + n] = v; /* plant:catalog-whole */
    else if (Array.isArray(held)) held.push("f:" + n);
  }
  return out;
}
/* Whether a catalog's text parses to a JSON object, its leading byte order mark aside. */
function readsWhole(text) {
  try { return plain(JSON.parse(text.replace(/^\uFEFF/, ""))); } catch { return false; }
}
/* The items of desk key `key` whose values differ between its texts `a` and `b` (null where it stands nowhere): for a layer key its fields. */
function keyItems(key, a, b) {
  const x = localItems(typeof a === "string" ? { [key]: a } : {}), y = localItems(typeof b === "string" ? { [key]: b } : {});
  return [...new Set(Object.keys(x).concat(Object.keys(y)))].filter(i => x[i] !== y[i]);
}
/* Whether `item` is one of `held`: an item named, a layer key's every field, or every item of a kind ("f:", the catalog files). */
const heldBy = (held, item) => held.some(h => item === h || (h.endsWith(":") ? item.startsWith(h) : item.startsWith(h + "#")));

/* A layer's sets, by member, "<field>[]<member's id>": hiding, starring, deleting or adding one card or request is that member's change
   alone, and showing it again or removing it is recorded for that member, so only the same member changed both ways is a conflict.
   SET_IDS are lists of ids, SET_OWN lists of the person's own entries by each one's id; card order and every other list stay whole. */
const SET_IDS = ["hidden", "favourites", "removed", "intentHidden", "intentFavourites", "intentRemoved"]; /* plant:set-ids */
const SET_OWN = ["custom", "intentCustom"]; /* plant:set-own */
const MEMBER = "[]";
/* A category's fields are one item, "cat/<key>", holding what the layer says of it (removedCats as true): a version of it is kept and
   chosen whole, its name, colour and icon never apart. */
const CAT = "cat/", CAT_FIELD = /^(catLabels(Pl|:[^/#[]+)?|catIcons|catColors|catRoles|customCats)$/; /* plant:cat-fields */
/* A set field's members {id: JSON text}, or null where the field is merged whole: not a set, or a list a member of which has no id of
   its own or shares one. */
function membersOf(f, v) {
  if (!Array.isArray(v)) return null;
  const out = {};
  if (SET_IDS.indexOf(f) >= 0) {
    for (const id of v) { if (typeof id !== "string" || !id) return null; out[id] = JSON.stringify(id); }
    return out;
  }
  if (SET_OWN.indexOf(f) < 0) return null;
  for (const m of v) {
    if (!plain(m) || typeof m.id !== "string" || !m.id || has(out, m.id)) return null;
    out[m.id] = JSON.stringify(m);
  }
  return out;
}
/* A layer's value as its fields, each field's value as JSON text, a map field by its keys and a set by its members; null where it is
   no JSON object. */
function fieldsOf(text) {
  let j = null;
  try { j = JSON.parse(text); } catch { return null; }
  if (!plain(j)) return null;
  const out = {}, cats = Object.create(null);
  const cat = k => cats[k] || (cats[k] = Object.create(null));
  for (const f of Object.keys(j).sort()) {
    if (f.indexOf("/") >= 0 || f.indexOf("#") >= 0 || f.indexOf("[") >= 0) return null;
    if (f === "removedCats" && Array.isArray(j[f]) && j[f].every(k => typeof k === "string" && k)) { for (const k of j[f]) cat(k)[f] = true; continue; }
    if (CAT_FIELD.test(f) && plain(j[f]) && Object.keys(j[f]).length) { for (const k of Object.keys(j[f])) cat(k)[f] = j[f][k]; continue; }
    const set = membersOf(f, j[f]);
    if (set) { for (const id of Object.keys(set)) out[f + MEMBER + id] = set[id]; }
    else if (plain(j[f]) && Object.keys(j[f]).length) { for (const k of Object.keys(j[f])) out[f + "/" + k] = JSON.stringify(j[f][k]); }
    else out[f] = JSON.stringify(j[f]);
  }
  for (const k of Object.keys(cats)) out[CAT + k] = JSON.stringify(cats[k]);
  return out;
}
/* The layer key an item is a field of, or "". */
const layerOf = item => { const s = String(item), at = s.indexOf("#"); return s.startsWith("k:") && at > 0 ? s.slice(2, at) : ""; };
/* A layer key's value put back together from its field items, null where none stands. A set's members keep the order they stand in
   `items`, this computer's own first and those taken after; a member already in the field whole is not added twice. */
function layerText(items, key) {
  const pre = "k:" + key + "#", out = Object.create(null);
  let any = false;
  for (const item of Object.keys(items).sort()) {
    if (!item.startsWith(pre) || item.startsWith(pre + CAT)) continue;
    let v;
    try { v = JSON.parse(items[item]); } catch { continue; }
    const rest = item.slice(pre.length), at = rest.search(/[/[]/), f = at < 0 ? rest : rest.slice(0, at);
    any = true;
    if (at < 0) out[rest] = v;
    else if (rest.startsWith(MEMBER, at)) { if (!Array.isArray(out[f])) out[f] = []; }
    else { if (!plain(out[f]) || !has(out, f)) out[f] = Object.create(null); out[f][rest.slice(at + 1)] = v; } /* plant:layer-own */
  }
  for (const item of Object.keys(items)) {
    if (!item.startsWith(pre)) continue;
    const rest = item.slice(pre.length), at = rest.search(/[/[]/);
    if (at < 0 || !rest.startsWith(MEMBER, at)) continue;
    let v;
    try { v = JSON.parse(items[item]); } catch { continue; }
    const list = out[rest.slice(0, at)], id = rest.slice(at + MEMBER.length);
    if (Array.isArray(list) && !list.some(x => x === id || (plain(x) && x.id === id))) list.push(v);
  }
  /* Categories last, over a map standing empty as a whole field. */
  for (const item of Object.keys(items).sort()) {
    if (!item.startsWith(pre + CAT)) continue;
    let v;
    try { v = JSON.parse(items[item]); } catch { continue; }
    if (!plain(v)) continue;
    const k = item.slice(pre.length + CAT.length);
    any = true;
    for (const f of Object.keys(v)) {
      if (f === "removedCats") { if (!Array.isArray(out[f])) out[f] = []; if (v[f] === true && out[f].indexOf(k) < 0) out[f].push(k); }
      else if (CAT_FIELD.test(f)) { if (!plain(out[f]) || !has(out, f)) out[f] = Object.create(null); out[f][k] = v[f]; }
    }
  }
  return any ? JSON.stringify(out) : null;
}

/* Whether putting `value` in use for `item` removes a category while a reply of that layer in `local` still stands in it. */
function strands(item, value, local) {
  const at = item.indexOf("#" + CAT);
  if (at < 0) return false;
  const of = t => { try { const v = JSON.parse(t); return plain(v) ? v : {}; } catch { return {}; } };
  const goes = value === null ? has(local, item) && has(of(local[item]), "customCats") : of(value).removedCats === true;
  const pre = item.slice(0, at) + "#", k = item.slice(at + 1 + CAT.length);
  return goes && Object.keys(local).some(i => (i.startsWith(pre + "custom" + MEMBER) || i.startsWith(pre + "overrides/")) && of(local[i]).c === k);
}

function entryOf(e) {
  if (!plain(e) || !(e.h === null || HEX64.test(String(e.h))) || !ID_RE.test(String(e.by)) || !Number.isSafeInteger(e.t) || e.t < 0) return null;
  const seen = {};
  for (const k of Object.keys(plain(e.seen) ? e.seen : {})) if (ID_RE.test(k) && Number.isSafeInteger(e.seen[k])) seen[k] = e.seen[k];
  return Object.assign({ h: e.h, by: e.by, t: e.t, seen }, picked(e));
}
/* When a version was written: an entry a press made, or a version kept, carries it as `made`, since its `t` is then the press's. */
const madeOf = e => (Number.isSafeInteger(e.made) ? e.made : e.t);
/* An entry a press made says whether it put an older version in use or the newest one; a write says nothing. */
const picked = e => (e.pick === "older" || e.pick === "newer" ? { pick: e.pick, made: madeOf(e) } : {});
/* Another computer's sync file as read from the mirror, or null: {by, items: {item: entry with v for a key}}. */
function syncRead(text, by) {
  let j = null;
  try { j = JSON.parse(String(text)); } catch { j = null; }
  if (!plain(j) || j.kind !== SYNC_KIND || j.format !== 1 || j.by !== by || !plain(j.items)) return null;
  /* Past the cap the file is refused whole: a tail dropped would read as items that computer never had. */
  const names = Object.keys(j.items);
  if (names.length > ITEMS_MAX) return null; /* plant:items-cap */
  const items = {};
  for (const item of names) {
    if (!follows(item)) continue;
    const e = entryOf(j.items[item]);
    if (!e) continue;
    if (item.startsWith("k:") && e.h !== null) { const v = j.items[item].v; if (typeof v !== "string" || sha(v) !== e.h) continue; e.v = v; }
    items[item] = e;
  }
  return { by, items };
}
function syncText(me, ledger, local) {
  const items = {};
  for (const item of Object.keys(ledger).sort()) {
    const e = ledger[item];
    items[item] = Object.assign({ h: e.h, by: e.by, t: e.t, seen: e.seen }, picked(e), item.startsWith("k:") && e.h !== null && has(local, item) ? { v: local[item] } : {});
  }
  return JSON.stringify({ kind: SYNC_KIND, format: 1, by: me, items });
}

/* Whether entry a was made over entry b: a later write of the same computer, or one that took b first. */
const over = (a, b) => (a.by === b.by ? a.t > b.t : has(a.seen, b.by) && a.seen[b.by] >= b.t);
const same = (a, b) => a.by === b.by && a.t === b.t;
/* Per computer, the later of two seen maps' times, so an entry's own lower time never stands over what was merged. */
const maxSeen = (a, b) => { const out = Object.assign({}, a); for (const k of Object.keys(b || {})) out[k] = Math.max(out[k] || 0, b[k]); return out; };
const unionSeen = (...es) => {
  const out = {};
  for (const e of es) if (e) {
    for (const k of Object.keys(e.seen || {})) out[k] = Math.max(out[k] || 0, e.seen[k]);
    out[e.by] = Math.max(out[e.by] || 0, e.t);
  }
  return out;
};

/* The hash of what stands for `item` in `ledger`: null for a removal or nothing. */
const standing = (ledger, item) => (ledger[item] ? ledger[item].h : null);

/* ONE MERGE. `state` {ledger: {item: entry}, kept: [{item, by, t, h, gave}]} is this computer's, kept between runs whatever store it
   syncs to, so a computer that moves to another store carries every edit there. `local` its items now (localItems), `theirs` the
   other computers' sync files (syncRead) with fileOf(by, item) answering a catalog's text from their place. Answers {state, patch,
   copies, own}: patch {item: value, or null to remove} to apply here; copies the other side of each item both changed, to keep for
   the person ({item, by, t, value}); own {rel: text} this computer's place to write into the mirror. */
function mergeOnce(o) {
  const me = o.me, now = Math.floor(o.now), local = o.local || {}, held = Array.isArray(o.held) ? o.held : [];
  const ledger = Object.assign({}, (o.state && o.state.ledger) || {});
  let kept = ((o.state && o.state.kept) || []).slice();
  /* A version kept for the person is let go once a later one stands over it, chosen on another computer; one a choice here put out of
     use (`since`, that choice's time), once something stands over the choice. */
  const settled = (item, win, tops) => { kept = kept.filter(k => k.item !== item || !(tops || [win]).some(e => over(e, k.since ? { by: me, t: k.since } : k))); };
  const patch = {}, copies = [];
  /* A computer that has never synced joining a store it did not make (state.join, set when it adopted the store: not made here, another
     computer listed): what it held before counts as older than anything they wrote, so a setting gives way to the store's; and the shipped
     sample untouched here (o.pristine) is none of its own at any merge while it stays untouched (state.untouched), so the store's word on it
     stands. What it changed since it adopted the store (state.before, its items' hashes then, and state.beforeHeld what it held back) is
     its own write, a removal included. The store's first computer, not joining, records what it held then as written when it adopted the
     store (state.at), so a later write on a computer that joined meanwhile stands over it. A state from before the flag judges by another
     computer's sync file holding items. */
  const st = o.state || {}, before = plain(st.before) ? st.before : null, beforeHeld = Array.isArray(st.beforeHeld) ? st.beforeHeld.map(String) : [];
  /* The first merge, or one after a first whose desk refused an item (state.unfinished, unapplied): it judges as the first would have. */
  const first = !Object.keys(ledger).length || st.unfinished === true; /* plant:first-unfinished */
  /* This computer's own place as a fresh state found it (o.own, its sync file; createStoreSync merge): what it wrote there under an earlier
     state is the store's like any computer's, so a fresh state joins it and takes it in. */
  const own = o.own && plain(o.own.items) ? o.own.items : {};
  const joining = first && (st.join === true || Object.keys(own).length > 0 || (st.join === undefined && (o.theirs || []).some(t => t.by !== me && Object.keys(t.items).length))); /* plant:join-flag */
  const held0 = item => !before || before[item] === (has(local, item) ? sha(local[item]) : undefined) || (!has(before, item) && heldBy(beforeHeld, item)); /* plant:join-since */
  const pristine = Array.isArray(o.pristine) ? o.pristine : [];
  const untouched = ((o.state && Array.isArray(o.state.untouched)) ? o.state.untouched : []).filter(i => typeof i === "string" && !has(ledger, i));
  /* An untouched sample removed here while no computer held an entry for it (state.gone, its time in state.goneAt): its removal keeps
     that time and is made over the entries that come older than it, never over one written after it. What a joining computer held back
     then (state.joinHeld, patterns as held lists them) counts as held before it joined once read. */
  const gone = (Array.isArray(st.gone) ? st.gone : []).filter(i => typeof i === "string" && !has(ledger, i));
  const goneAt = plain(st.goneAt) ? st.goneAt : {};
  const goneTime = item => (Number.isSafeInteger(goneAt[item]) ? goneAt[item] : now);
  const joinHeld = joining ? beforeHeld.filter(p => held.indexOf(p) >= 0) : (Array.isArray(st.joinHeld) ? st.joinHeld.map(String) : []);
  /* Another computer's removal taken here while this desk held nothing of the item (state.unseen): an item made here after it is made
     beside that removal, not over it, so the two meet as a conflict and the removal is kept as a version, as one met by an edit is. */
  const unseen = new Set((Array.isArray(st.unseen) ? st.unseen : []).filter(i => typeof i === "string" && has(ledger, i) && ledger[i].h === null && ledger[i].by !== me));
  /* A change is stamped with the time it was saved here (o.saved, item to ms), not the time it is merged, so a change merged late does
     not stand over another computer's later one; where none is known, or one past this merge's own time, it is stamped now. */
  const savedAt = item => { const s = typeof o.saved === "function" ? o.saved(item) : undefined; return Number.isSafeInteger(s) && s > 0 && s < now ? s : now; }; /* plant:saved-at-stamp */
  /* An own reply first seen here is stamped with its own last change where that is earlier: two computers can each make the same reply from
     one edit (src/modules/card-carry.js rescuedId), and a first copy made late must not stand over what was done since to the other's. */
  const firstAt = item => {
    const at = savedAt(item);
    if (!/^k:[^#]+#custom\[\]/.test(item) || !has(local, item)) return at;
    let d = NaN;
    try { d = Date.parse(JSON.parse(local[item]).changedAt); } catch { /* no date of its own */ }
    return d > 0 && d < at ? d : at; /* plant:own-first-date */
  };
  const valueOf = (e, item) => {
    if (e.h === null) return null;
    if (item.startsWith("k:")) return typeof e.v === "string" ? e.v : undefined;
    const text = typeof o.fileOf === "function" ? o.fileOf(e.by, item, e.h) : null;
    return typeof text === "string" && sha(text) === e.h ? text : undefined;
  };
  /* A catalog file found in a catalog folder just changed to (o.moved, and state.moved while one waits on its bytes) that differs from
     its entry is no edit made here: it is judged as a joining computer's file is, the store's version put in place and this one kept. */
  const moved = new Set((Array.isArray(o.moved) ? o.moved : []).concat(Array.isArray(st.moved) ? st.moved : []).filter(i => typeof i === "string" && i.startsWith("f:")));
  /* This computer's own changes first: an item whose value is not the one its entry names was changed here. */
  for (const item of new Set(Object.keys(ledger).concat(Object.keys(local), untouched, gone, first && before ? Object.keys(before) : []))) {
    const was = ledger[item], h = has(local, item) ? sha(local[item]) : null;
    if (h === null && heldBy(held, item)) continue; /* plant:held-kept */
    if (!was && gone.indexOf(item) >= 0) {
      if (h !== null) { gone.splice(gone.indexOf(item), 1); }
      else {
        const there = (o.theirs || []).filter(x => x.by !== me && x.items[item]).map(x => x.items[item]);
        const at = goneTime(item), older = there.filter(e => e.t < at); /* plant:gone-older */
        if (older.length) { gone.splice(gone.indexOf(item), 1); ledger[item] = { h: null, by: me, t: Math.max(at, ...older.map(e => e.t + 1)), seen: unionSeen(...older) }; } /* plant:gone-later */
        continue;
      }
    }
    const lateHeld = !was && !joining && heldBy(joinHeld, item);
    /* Held when its account was seated and removed since, at its first merge: the person's removal, made over no other computer's entry,
       so one standing elsewhere meets it as a conflict and is kept. */
    if (!was && first && before && h === null && has(before, item) && untouched.indexOf(item) < 0) { /* an untouched sample is judged below */
      const there = (o.theirs || []).filter(x => x.by !== me && x.items[item]).map(x => x.items[item]);
      ledger[item] = { h: null, by: me, t: Math.max(now, ...there.map(e => e.t + 1)), seen: {} }; /* plant:join-removed */
      continue;
    }
    if (!was && untouched.indexOf(item) >= 0) {
      if (h !== null && pristine.indexOf(item) >= 0) continue; /* plant:untouched-skip */
      untouched.splice(untouched.indexOf(item), 1);
      /* Removed here, the person's own removal: made over every entry another computer holds for it, so it travels; with none, nothing. */
      if (h === null) {
        const there = (o.theirs || []).filter(x => x.by !== me && x.items[item]).map(x => x.items[item]);
        if (there.length) ledger[item] = { h: null, by: me, t: Math.max(now, ...there.map(e => e.t + 1)), seen: unionSeen(...there) }; /* plant:untouched-removal */
        if (!there.length) gone.push(item);
        continue;
      }
    }
    if (was ? was.h === h : h === null) continue; /* plant:recorded */
    if (was && h !== null && moved.has(item)) { /* plant:moved-joins */
      const v = valueOf(was, item);
      if (v !== undefined) { patch[item] = v; copies.push({ item, by: me, t: now, h, value: local[item] }); }
      continue;
    }
    if (!was && (joining || lateHeld) && pristine.indexOf(item) >= 0 && held0(item)) { untouched.push(item); continue; } /* plant:join-pristine */
    const at = was ? savedAt(item) : firstAt(item);
    const t = was ? Math.max(at, was.t + 1) : lateHeld ? 0 : !held0(item) ? at : joining || st.ended === true ? 0 : before && Number.isSafeInteger(st.at) ? Math.min(now, st.at) : at; /* plant:join-older */
    ledger[item] = { h, by: me, t, seen: was ? (was.by === me || unseen.has(item) ? Object.assign({}, was.seen) : unionSeen(was)) : {} }; /* plant:unseen-beside */
    unseen.delete(item);
  }
  /* This computer's own entry's value, from what it holds now (its ledger keeps no value). */
  const ownOf = (e, item) => (e.h === null ? null : has(local, item) && sha(local[item]) === e.h ? local[item] : undefined);
  /* On a volume that folds case (o.fold), a catalog this computer does not hold whose name differs only in case from one it holds, held
     back included, or from one this merge puts in place, is the same file there: it is kept aside as a version and nothing is put in place
     under its name, so neither file is written over; a removal of it removes nothing here. */
  const foldOf = item => String(item).toLowerCase();
  const placed = new Set(Object.keys(local).concat(held.filter(h => h.length > 2)).filter(i => i.startsWith("f:")).map(foldOf)); /* plant:fold-held */
  const clash = item => o.fold === true && item.startsWith("f:") && !has(local, item) && placed.has(foldOf(item)); /* plant:fold-clash */
  const keepAside = (item, e, v) => {
    if (kept.some(k => k.item === item && k.by === e.by && k.t === e.t) || copies.some(c => c.item === item && c.by === e.by && c.t === e.t)) return;
    copies.push({ item, by: e.by, t: e.t, h: e.h, made: madeOf(e), value: v });
  };
  const put = (item, v) => {
    if (v === null && clash(item)) return;
    patch[item] = v;
    if (item.startsWith("f:")) { if (v !== null) placed.add(foldOf(item)); else if (has(local, item)) placed.delete(foldOf(item)); }
  };
  const items = new Set(Object.keys(ledger).concat(Object.keys(own)));
  for (const t of o.theirs || []) for (const item of Object.keys(t.items)) items.add(item);
  for (const item of items) {
    if (!follows(item) || heldBy(held, item)) continue;
    const mine = ledger[item] || null;
    const others = [];
    for (const t of o.theirs || []) {
      const e = t.items[item];
      if (!e || t.by === me || (mine && same(e, mine)) || others.some(x => same(x, e))) continue;
      others.push(e);
    }
    const ownE = own[item];
    if (ownE && !(mine && same(ownE, mine)) && !others.some(x => same(x, ownE))) others.push(ownE); /* plant:own-taken */
    if (!others.length) continue;
    const all = (mine ? [mine] : []).concat(others);
    /* Two entries each made over the other (the same value written on two computers, each merging the other's) both stand. */
    let top = all.filter(a => !all.some(b => b !== a && !same(a, b) && over(b, a) && !over(a, b))); /* plant:top-mutual */
    /* A setting by the later write, read from each computer's own clock (t is max(now, previous + 1) above), so within the clocks'
       skew the faster clock's write wins. */
    if (isSetting(item)) top = [top.reduce((a, b) => (b.t > a.t || (b.t === a.t && b.by > a.by) ? b : a))];
    const values = new Set(top.map(e => e.h));
    if (values.size === 1) {
      /* One version stands, or the same bytes from two: taken, with every entry it stands over. */
      const win = mine && top.some(e => same(e, mine)) ? mine : top.reduce((a, b) => (b.t > a.t ? b : a));
      if (mine && same(win, mine)) {
        settled(item, win);
        if (top.length > 1) ledger[item] = Object.assign({}, mine, { seen: unionSeen(...top) }); /* plant:seen-max-mine */
        continue;
      }
      const v = valueOf(win, item);
      if (v === undefined) continue; /* its bytes have not arrived yet: the next merge takes it, and lets go what it overtakes */
      if (v !== null && clash(item)) { keepAside(item, win, v); continue; } /* plant:fold-kept */
      settled(item, win); /* plant:settled-arrived */
      ledger[item] = Object.assign({ h: win.h, by: win.by, t: win.t, seen: maxSeen(unionSeen(...all.filter(e => !same(e, win) && e.by !== win.by)), win.seen) }, picked(win)); /* plant:seen-max */
      put(item, v);
      continue;
    }
    /* Both changed it: the later write stands on every computer, and each earlier version this computer holds is kept aside here, its
       own among them. Only the computer whose write gave way is sure to keep it: the other may never read it, its place moved on. */
    const stay = top.reduce((a, b) => (b.t > a.t || (b.t === a.t && b.by > a.by) ? b : a)); /* plant:later-stands */
    if (!mine || !same(stay, mine)) {
      const v = valueOf(stay, item);
      if (v === undefined) continue;
      if (v !== null && clash(item)) { keepAside(item, stay, v); continue; }
      ledger[item] = Object.assign({ h: stay.h, by: stay.by, t: stay.t, seen: Object.assign({}, stay.seen) }, picked(stay));
      put(item, v);
    }
    /* A version kept before is let go once its own writer has overtaken it (or this computer took it), so a conflict renewed round after
       round keeps the latest of each side, not every round. */
    /* Only by a version whose bytes are here, so a kept one is never let go for one the next merge may still not have. */
    settled(item, null, top.filter(e => (mine && same(e, mine) ? ownOf(e, item) : valueOf(e, item)) !== undefined)); /* plant:kept-overtaken */
    /* A removal is a version too, kept with the value null, so the conflict waits on both computers and not only where it was undone. */
    for (const e of top) {
      if (same(e, stay) || kept.some(k => k.item === item && k.by === e.by && k.t === e.t)) continue; /* plant:keep-both */
      const v = mine && same(e, mine) ? ownOf(e, item) : valueOf(e, item); /* plant:keep-own */
      if (v === undefined) continue;
      copies.push({ item, by: e.by, t: e.t, h: e.h, made: madeOf(e), value: v });
    }
  }
  /* A built-in card or intent removed on one computer and edited on another: the edit brings it back, by this computer's own change over
     the removal. A removal made over an edit removes the edit with it (favourites.js removeCard, removeIntent), so the two standing,
     written by two computers, means neither saw the other's change. */
  const view = Object.assign({}, local, patch);
  for (const item of Object.keys(view)) {
    const m = /^k:([^#]+)#(removed|intentRemoved)\[\](.+)$/.exec(item); /* plant:intent-brings-back */
    const edit = m ? "k:" + m[1] + "#" + (m[2] === "removed" ? "overrides" : "intentOverrides") + "/" + m[3] : "";
    if (!m || typeof view[item] !== "string" || typeof view[edit] !== "string") continue; /* plant:edit-brings-back */
    const was = ledger[item], by = ledger[edit];
    if (!was || !by || was.by === by.by) continue; /* plant:edit-two-writers */
    ledger[item] = { h: null, by: me, t: Math.max(now, was.t + 1), seen: was.by === me ? Object.assign({}, was.seen) : unionSeen(was) };
    patch[item] = null;
  }
  for (const c of copies) kept.push({ item: c.item, by: c.by, t: c.t, h: c.h, made: c.made, gave: standing(ledger, c.item) }); /* `gave`: what it gave way to */
  for (const item of Object.keys(patch)) if (patch[item] === null && !has(local, item)) unseen.add(item); /* plant:unseen-taken */
  for (const item of [...unseen]) if (!ledger[item] || ledger[item].h !== null || ledger[item].by === me) unseen.delete(item);
  const after = Object.assign({}, local);
  for (const item of Object.keys(patch)) { if (patch[item] === null) delete after[item]; else after[item] = patch[item]; }
  /* A field taken is put in place as its whole layer key, the fields this computer holds and those taken together. */
  for (const key of new Set(Object.keys(patch).map(layerOf).filter(Boolean))) {
    for (const item of Object.keys(patch)) if (layerOf(item) === key) delete patch[item];
    patch["k:" + key] = layerText(after, key);
  }
  const rest = {};
  if (gone.length) rest.gone = gone.filter(i => !has(ledger, i));
  if (rest.gone && rest.gone.length) rest.goneAt = Object.fromEntries(rest.gone.map(i => [i, goneTime(i)])); /* plant:gone-at-kept */
  if (joinHeld.some(p => held.indexOf(p) >= 0)) rest.joinHeld = joinHeld.filter(p => held.indexOf(p) >= 0);
  if (unseen.size) rest.unseen = [...unseen];
  /* A moved file held at this merge (half written, f3) still waits, so it is judged once it reads whole. */
  const waiting = [...moved].filter(i => !has(patch, i) && has(ledger, i) && (has(local, i) ? ledger[i].h !== sha(local[i]) : heldBy(held, i))); /* plant:moved-held-waits */
  if (waiting.length) rest.moved = waiting;
  return { state: Object.assign({ ledger, kept, untouched: untouched.filter(i => !has(ledger, i)) }, rest), patch, copies, own: placeOf(me, ledger, after), after, untouched, moved: [...moved] };
}
/* This computer's place in the store: its sync file and the catalogs its ledger holds. */
function placeOf(me, ledger, after) {
  const own = { [syncRel(me)]: syncText(me, ledger, after) };
  for (const item of Object.keys(ledger)) if (item.startsWith("f:") && has(after, item)) own[fileRel(me, item)] = after[item];
  return own;
}
/* A merge whose patch or copies the desk could not put in place (`failed`, as apply names them: an item, or a layer key for all its
   fields): those items stand as they stood before it, ledger and kept versions alike, so nothing is taken as taken and the next merge
   tries again; this computer's place says only what it holds. */
function unapplied(prev, r, failed, local, me) {
  if (!Array.isArray(failed) || !failed.length) return r;
  const under = item => heldBy(failed.map(String), item);
  const was = (prev && prev.ledger) || {}, ledger = Object.assign({}, r.state.ledger);
  for (const item of Object.keys(ledger)) if (under(item)) { if (has(was, item)) ledger[item] = was[item]; else delete ledger[item]; }
  const kept = r.state.kept.filter(k => !under(k.item)).concat(((prev && prev.kept) || []).filter(k => under(k.item)));
  const after = {};
  for (const item of Object.keys(r.after)) if (!under(item)) after[item] = r.after[item];
  for (const item of Object.keys(local || {})) if (under(item)) after[item] = local[item];
  /* An untouched sample whose store entry could not be put in place is still untouched here. */
  const still = (r.state.untouched || []).concat((r.untouched || []).filter(i => under(i) && !has(ledger, i) && (r.state.untouched || []).indexOf(i) < 0));
  const rest = {};
  for (const k of ["gone", "goneAt", "joinHeld"]) if (r.state[k]) rest[k] = r.state[k];
  /* A moved file whose store version could not be put in place is judged so again at the next merge. */
  const moved = (r.state.moved || []).concat((r.moved || []).filter(i => under(i) && (r.state.moved || []).indexOf(i) < 0));
  if (moved.length) rest.moved = moved;
  /* A removal not put in place is not taken: the item stands here as it stood. */
  const unseen = (r.state.unseen || []).filter(i => !under(i) || (prev && Array.isArray(prev.unseen) && prev.unseen.indexOf(i) >= 0));
  if (unseen.length) rest.unseen = unseen;
  /* A first merge not finished: what it knew of joining stays (mergeOnce returns none of it, the merge being taken as done), so the item
     the desk refused is judged at the next merge as this one judged it, and not as a write made now. */
  if (prev && (!Object.keys(prev.ledger || {}).length || prev.unfinished === true)) {
    rest.unfinished = true;
    for (const k of ["join", "before", "beforeHeld", "at", "ended"]) if (prev[k] !== undefined) rest[k] = prev[k];
  }
  return { state: Object.assign({ ledger, kept, untouched: still }, rest), patch: r.patch, copies: r.copies, own: placeOf(me, ledger, after), after, untouched: r.untouched, moved: r.moved };
}

/* Each item's hash as `ledger` names it, for the items `still` holds (none where it is not a map), removals left out: what this computer
   held at its last merge of what it holds now. */
function ledgerHashes(ledger, still) {
  const out = {}, now = plain(still) ? still : {};
  for (const item of Object.keys(ledger || {})) if (ledger[item] && typeof ledger[item].h === "string" && has(now, item)) out[item] = ledger[item].h;
  return out;
}

/* A DESK READ FROM ITS BACKUP holds what it held then. Each desk item still as the backup had it, or missing where the backup lacked it,
   is put back as the ledger names it: a value from a place in the store holding it (`places`, syncRead docs, this computer's own first),
   a removal as a removal. So the merge reads the backup as neither this computer's edit nor its removal. An item changed since the read
   is the person's own and stays. `backup` names each item the backup held by its hash (restoredOf), so no copy of the desk is kept for it. */
function restoredOf(keys) {
  const items = localItems(keys), out = {};
  for (const item of Object.keys(items)) out[item] = sha(items[item]);
  return out;
}
function restoredBack(ledger, local, backup, held, places) {
  const back = {}, from = plain(backup) ? backup : {};
  for (const item of Object.keys(ledger)) {
    const e = ledger[item];
    if (!item.startsWith("k:") || heldBy(held, item)) continue;
    const now = has(local, item) ? local[item] : undefined;
    if (now === undefined ? has(from, item) : sha(now) !== from[item]) continue;
    if (e.h === null) { if (now !== undefined) back[item] = null; continue; } /* plant:restored-removal */
    if (now !== undefined && sha(now) === e.h) continue;
    const there = places.map(p => p && p.items[item]).find(x => x && x.h === e.h && typeof x.v === "string");
    if (there) back[item] = there.v;
  }
  const after = Object.assign({}, local), patch = {};
  for (const item of Object.keys(back)) { if (back[item] === null) delete after[item]; else after[item] = back[item]; }
  for (const item of Object.keys(back)) { const key = layerOf(item); if (key) patch["k:" + key] = layerText(after, key); else patch[item] = back[item]; }
  return patch;
}

/* The person chose one version of an item both changed (`value`, null to remove): taken here over every version it was chosen from,
   so the choice stands on every computer. It records only; the value is put in place first (createStoreSync's choose). */
function resolve(state, me, item, value, now) {
  const ledger = Object.assign({}, state.ledger), kept = state.kept.filter(k => k.item !== item);
  const from = state.kept.filter(k => k.item === item).concat(ledger[item] ? [ledger[item]] : []);
  const seen = unionSeen(...from.map(k => ({ by: k.by, t: k.t, seen: k.seen || {} })));
  delete seen[me];
  ledger[item] = { h: value === null ? null : sha(value), by: me, t: Math.max(Math.floor(now), ...from.map(k => k.by === me ? k.t + 1 : 0)), seen };
  return Object.assign({}, state, { ledger, kept, untouched: (state.untouched || []).filter(i => i !== item) });
}

/* ---- THE PAGE'S COPY OF THE DESK: what the sync put on the desk behind the page, by key, until the page next writes that key -----
   Each tell is numbered, and each page write names per key the tell whose value its copy took (src/modules/storage.js eDeskTook), so
   a write from a copy that never held a tell's value is known for one. tell's `pre` {key: {item: the ledger entry before the take}},
   a key it lacks cleared whole, and `every` a test of keys cleared whole by it, held or not; write answers {rewind: those entries again
   (createStoreSync untake), dropped: the keys cleared whole, take()}. With `later` the tells it judged stand until take(), called once
   the desk has the write, so a write the desk refused is judged the same when it comes again. */
function createDeskBridge() {
  let no = 0, whole = null;
  const told = new Map(), loads = new Map();
  function tell(keys, pre, every) {
    const n = ++no;
    if (typeof every === "function") whole = { n, every };
    for (const k of Object.keys(keys)) {
      const l = told.get(k) || [];
      l.push({ n, pre: pre && plain(pre[k]) ? pre[k] : null });
      /* Bounded where the page never writes the key: the two earliest meet, the earlier entry of an item standing, a whole clear whole. */
      if (l.length > 64) l.splice(0, 2, { n: l[1].n, pre: l[0].pre && l[1].pre ? Object.assign({}, l[1].pre, l[0].pre) : null });
      told.set(k, l);
    }
    return n;
  }
  /* A load is handed the desk as it stands, every tell so far in it. */
  const load = from => { loads.set(from, no); };
  const forget = from => { loads.delete(from); };
  function write(from, keys, took, later) {
    const rewind = {}, dropped = [], t = plain(took) ? took : {}, judged = [];
    for (const k of keys) {
      const l = told.get(k) || [], at = Math.max(Number.isSafeInteger(t[k]) ? t[k] : 0, loads.get(from) || 0);
      if (whole && whole.n > at && whole.every(k)) { judged.push([k, l.slice()]); dropped.push(k); continue; } /* plant:desk-every */
      if (!l.length) continue;
      judged.push([k, l.slice()]);
      const late = l.filter(x => x.n > at); /* plant:desk-stale */
      if (late.some(x => x.pre === null)) { dropped.push(k); continue; } /* plant:desk-whole */
      for (const x of late) for (const item of Object.keys(x.pre || {})) if (!has(rewind, item)) rewind[item] = x.pre[item];
    }
    /* A tell made since this write was judged stays for the next write. */
    const take = () => {
      for (const [k, l] of judged.splice(0)) { const rest = (told.get(k) || []).filter(x => l.indexOf(x) < 0); if (rest.length) told.set(k, rest); else told.delete(k); }
    };
    if (!later) take();
    return { rewind, dropped, take };
  }
  return { tell, load, forget, write };
}

/* ---- what waits, in the person's changes -----------------------------------------------------------------------------------
   The relay's record of a file is the hash of the bytes it took. So each file written is noted beside its mirror with the items it
   held, the one the relay took kept among them, and what still waits is where the file's items differ from that one's. */
const VERSIONS_KEPT = 6;
const UNCOUNTED = /#(editBases|unanswered|baseCards|suggestTaken|suggestOpen)(\/|\[\]|$)/;
const NOTHING = new Set(["{}", "[]", "null", "\"\""].map(sha));
/* The layer's fields a file for the team leader is built from. */
const TEAM_FIELDS = /#(overrides|custom|removed|removedCats|intentCustom|intentOverrides|intentRemoved|catLabels|catLabelsPl|customCats|catRoles|catIcons|catColors|cardOrder|facts|who)(\/|\[\]|$)/;
function versionsRead(file) {
  try { const v = JSON.parse(fs.readFileSync(file, "utf8")); return plain(v) ? v : {}; } catch { return {}; }
}
function versionNote(file, rel, hash, items, keep) {
  const all = versionsRead(file), had = plain(all[rel]) ? all[rel] : {};
  delete had[hash];
  had[hash] = items;
  const order = Object.keys(had);
  for (const h of order.slice(0, Math.max(0, order.length - VERSIONS_KEPT))) if (h !== keep) delete had[h];
  all[rel] = had;
  try { fs.writeFileSync(file + ".tmp", JSON.stringify(all)); fs.renameSync(file + ".tmp", file); }
  catch (e) { console.error("etiuda: what was written for the relay could not be noted - " + e.message); }
}
function changedItems(cur, was) {
  const at = (o, i) => (has(o, i) && !NOTHING.has(o[i]) ? o[i] : null);
  const out = [...new Set(Object.keys(cur).concat(Object.keys(was)))].filter(i => !UNCOUNTED.test(i) && at(cur, i) !== at(was, i));
  /* A card added or removed moves the order too, which is that one change. */
  return out.length > 1 ? out.filter(i => !i.endsWith("#cardOrder")) : out;
}
/* The items of `rel` the relay has not taken: `bytes` null where the file is gone, `took` the channel's record of what it took there,
   `before` what stood before any was taken. `rel` itself stands for a file whose items were never noted. */
function waitingItems(file, rel, bytes, took, before) {
  const now = bytes == null ? null : sha(bytes);
  if (now === null ? !took || took.del === true : !!took && took.del !== true && took.owe !== true && took.sha === now) return [];
  const all = versionsRead(file)[rel] || {};
  /* What was taken is not remembered: nothing tells which changes are new, so the file counts as one. */
  if (took && took.del !== true && !all[took.sha]) return [rel];
  const cur = now === null ? {} : all[now], was = took && took.del !== true ? all[took.sha] : before;
  return cur ? changedItems(cur, was || {}) : [rel];
}
/* What the person's layer over a team's catalog and their flags hold, by item: what a file for the team leader carries of them. */
function markItems(marks) {
  const out = {}, key = String(marks && marks.key || "");
  if (LAYER_RE.test(key) && typeof marks.pack === "string") {
    const items = localItems({ [key]: marks.pack });
    for (const i of Object.keys(items)) if (TEAM_FIELDS.test(i)) out[i] = sha(items[i]);
  }
  for (const f of marks && Array.isArray(marks.flags) ? marks.flags : []) if (plain(f)) out["flag:" + f.card + "|" + f.r + "|" + f.lang] = sha(JSON.stringify(f));
  return out;
}

/* ---- the store at its relay, through the relay channel -------------------------------------------------------------------
   A store has no team file at the relay: S opens no session there (relay/core.cjs byKey). Each computer holds S, so it signs for
   itself the roster the channel judges blobs against: the computers of the relay's list whose enrolment S signed (store.cjs
   storeRoster), at the list's revision, epoch 1, K its key. A blob from a key that roster does not hold is dropped as any team's is. */
const STORE_TEAM = rt => "store-" + rt;
const PKCS8 = Buffer.from("302e020100300506032b657004220420", "hex");
function storeTeamDoc(keys, pubOf, canonBytes) {
  const sPub = pubOf(keys.s);
  const doc = { format: 1, kind: "etiuda-team", id: STORE_TEAM(keys.rt), lead: { keyId: sPub, public: sPub }, sealed: true, epoch: 1, rev: Math.max(1, keys.rev),
    channel: { kind: "relay", rt: keys.rt, url: keys.url }, roster: keys.devices.map(d => ({ desk: { id: d.id, key: d.pub } })) };
  doc.sig = { alg: "Ed25519", keyId: sPub };
  const key = crypto.createPrivateKey({ key: Buffer.concat([PKCS8, Buffer.from(keys.s, "hex")]), format: "der", type: "pkcs8" });
  doc.sig.value = crypto.sign(null, canonBytes(doc), key).toString("hex");
  return doc;
}
/* The channel's options for a store, beside what the caller adds (request, connect, write, say, onHere): the pin is S, the place
   this computer's own, K the key of epoch 1, and each session carries the store certificate in hand. */
function storeChannelOptions(keys, me, cert, mirrorRoot, pubOf) {
  const sPub = pubOf(keys.s), k = Buffer.from(keys.k, "hex");
  const mirror = path.join(mirrorRoot, keys.rt);
  return {
    rt: keys.rt, url: keys.url, mirror, stateFile: mirror + ".json",
    pin: () => ({ teamId: STORE_TEAM(keys.rt), rt: keys.rt, lead: { keyId: sPub, public: sPub } }),
    me: () => ({ keyId: me.id, public: me.pub, privateKey: me.privateKey, place: "desk:" + me.id }),
    keyFor: e => (e === 1 ? k : null), sealEpoch: () => 1,
    seat: () => cert(),
    /* A computer that enrolled after this one last looked has its files listed again once the roster names it (channel.cjs RELIST). */
    relist: true, /* plant:store-relist */
  };
}

/* ---- THE SYNC ON A COMPUTER: one store channel at a time, run while the store is on and stopped while it is not ------------
   `o`: me {id, pub, privateKey}; mirrorRoot, where each store's mirror sits by its relay team id; channel(options) the relay channel
   made from storeChannelOptions with the caller's own request, write, say and clock; io(mirror) the channel's diskIO over a mirror;
   load() and save(state) this computer's sync state {rt, ledger, kept}, a load that throws making no sync; local() its items now (localItems), or null where they could
   not be read, held() those it left out (localItems' `held`), and pristine() its catalog files that are the shipped sample untouched;
   moved() the catalog files found in a catalog folder changed to, and merged(list) told once a merge's state holds them (mergeOnce);
   apply(patch, copies) puts the merge's patch in place and keeps each
   copy for the person, answering the items it could not (unapplied); saved(item) when it was last saved here, if known; fold, whether the catalog folder's names fold case; pubOf and
   canonBytes; now(); waits(error), where given, told of each merge a file held by another program stopped, so the caller asks again.
   WHILE PAUSED nothing is lost: edits go on into the last store's mirror, which is this computer's outbox, and the channel, started
   again at the next look that is on, sends what waited and takes what came. A store the folder now names in place of the one this
   computer had (another computer's replace ended it) is adopted at that look, and this computer's whole place written into it, so
   every edit it holds reaches the new store. */
const HELD_CODES = ["EPERM", "EACCES", "EBUSY"];
function createStoreSync(o) {
  let ch = null, at = "", revNow = -1, keysNow = null, certNow = null, busy = false, reached = "";
  let state = (() => { const s = o.load(); return plain(s) && plain(s.ledger) && Array.isArray(s.kept) ? s : { rt: "", ledger: {}, kept: [] }; })();
  const mirrorOf = rt => path.join(o.mirrorRoot, rt);
  /* A mirror's file where its absence would be acted on: null only for one missing or damaged, thrown with `held` while another program
     holds it (channel.cjs diskIO's look). Nothing merges then, and the next merge reads it again. */
  const look = (io, rel) => (typeof io.look === "function" ? io.look(rel) : io.read(rel));
  const listed = rt => (keysNow && keysNow.rt === rt ? keysNow.devices : []);
  function theirs(io, rt, devices) {
    const out = [], fileOf = {};
    const ids = new Set((devices || listed(rt)).map(d => d.id));
    for (const rel of io.list()) {
      const m = /^desks\/(k-[0-9a-f]{16})\/sync\.json$/.exec(rel);
      if (!m || m[1] === o.me.id || !ids.has(m[1])) continue;
      const doc = syncRead(String(look(io, rel) || ""), m[1]);
      if (doc) out.push(doc);
    }
    /* A catalog's bytes under that hash from the place of whichever computer holds them: the one that wrote it, any on the list, or this
       one, since the writer may have left the list or never placed them in this store. */
    fileOf.f = (by, item, h) => {
      for (const id of new Set([by, ...ids, o.me.id])) {
        const b = look(io, fileRel(id, item)), text = b ? b.toString("utf8") : null;
        if (text !== null && (h === undefined || sha(text) === h)) return text;
      }
      return null;
    };
    return { list: out, fileOf: fileOf.f };
  }
  /* What this computer holds now, by item's hash, what it holds back, and the time: what it held before it joined (mergeOnce). */
  function heldNow() {
    const local = o.local(), before = {}, held = local && typeof o.held === "function" ? o.held() : [];
    for (const item of Object.keys(local || {})) before[item] = sha(local[item]);
    return { before: local ? before : null, beforeHeld: held.slice(), at: Math.floor(o.now()) };
  }
  /* An account seated on this computer, which has synced nothing: what the desk holds now is what it held before, and a change after it
     the person's own under that account. */
  function seated() {
    if (Object.keys(state.ledger).length) return false;
    state = Object.assign({}, state, heldNow()); /* plant:join-seated */
    o.save(state);
    return true;
  }
  /* One merge into the mirror of the store this computer last synced to; nothing where it has synced to none yet. */
  function merge() {
    if (!state.rt || busy) return null;
    /* A computer that has never synced merges first once a cycle has reached the store, so that merge sees what the store holds. */
    if (!Object.keys(state.ledger).length && reached !== state.rt) return null; /* plant:join-reached */
    let local = o.local();
    if (!local) return null;
    busy = true;
    try {
      const io = o.io(mirrorOf(state.rt)), t = theirs(io, state.rt);
      const held = typeof o.held === "function" ? o.held() : [], pristine = typeof o.pristine === "function" ? o.pristine() : [];
      /* A desk read from its backup takes back what the store holds before any merge reads it; until that is in place nothing merges. */
      const backup = typeof o.restored === "function" ? o.restored() : null;
      if (backup) { /* plant:restored-back */
        const back = restoredBack(state.ledger, local, backup, held, [syncRead(String(look(io, syncRel(o.me.id)) || ""), o.me.id)].concat(t.list));
        if (Object.keys(back).length) {
          const failed = o.apply(back, []);
          if (Array.isArray(failed) && failed.length) return null;
          local = o.local();
          if (!local) return null;
        }
        if (typeof o.restoredTaken === "function") o.restoredTaken();
      }
      const moved = typeof o.moved === "function" ? o.moved() : [];
      /* A fresh state (state.ownTake, set where it adopted a store with nothing synced) reads its own place, written under an earlier state. */
      const ownDoc = state.ownTake === true ? syncRead(String(look(io, syncRel(o.me.id)) || ""), o.me.id) : null;
      let r = mergeOnce({ me: o.me.id, now: o.now(), state, local, held, pristine, moved, theirs: t.list, fileOf: t.fileOf, own: ownDoc, saved: o.saved, fold: o.fold === true });
      if (Object.keys(r.patch).length || r.copies.length) r = unapplied(state, r, o.apply(r.patch, r.copies), local, o.me.id); /* plant:unapplied */
      const was = state;
      state = Object.assign({ rt: state.rt }, r.state);
      if (!Object.keys(state.ledger).length && was.join !== undefined) Object.assign(state, { join: was.join, before: was.before, beforeHeld: was.beforeHeld, at: was.at }, was.ended === true ? { ended: true } : {});
      /* What the own place holds that this state has not yet taken in (bytes not come, held, not put in place) stays in the place, written
         again as it stood, until it is taken or overtaken; then the place is this state's alone. */
      const pending = ownDoc ? Object.keys(ownDoc.items).filter(i => { const e = ownDoc.items[i], l = state.ledger[i]; return !(l && (same(l, e) || over(l, e))); }) : [];
      if (pending.length) state.ownTake = true;
      o.save(state);
      /* What waits of the moved files is in this state now, so the desk lets go of its list. */
      if (moved.length && typeof o.merged === "function") o.merged(moved);
      const place = placeOf(o.me.id, state.ledger, Object.assign(heldPlaced(io, held), r.after)); /* plant:held-placed */
      if (pending.length) {
        const doc = JSON.parse(place[syncRel(o.me.id)]);
        for (const i of pending) {
          const e = ownDoc.items[i];
          doc.items[i] = Object.assign({ h: e.h, by: e.by, t: e.t, seen: e.seen }, picked(e), typeof e.v === "string" ? { v: e.v } : {});
          const b = i.startsWith("f:") ? look(io, fileRel(o.me.id, i)) : null;
          if (b) place[fileRel(o.me.id, i)] = b.toString("utf8");
        }
        place[syncRel(o.me.id)] = JSON.stringify(doc); /* plant:own-kept */
      }
      write(io, place);
      return r;
    } catch (e) {
      /* Held, or its place refused as it was put there: what the desk decided is in the state, and the place follows at the next merge. */
      if (e && (e.held || HELD_CODES.indexOf(e.code) >= 0)) { if (typeof o.waits === "function") o.waits(e); return null; } /* plant:sync-held */
      throw e;
    } finally { busy = false; }
  }
  /* An item left out (held) keeps what this computer last placed for it, while its entry still names those bytes: a catalog's file in
     this place and a key's value in this place's sync file, so the store's copy stays readable to the other computers. */
  function heldPlaced(io, held) {
    const out = {};
    let prev = null;
    for (const item of Object.keys(state.ledger)) {
      const e = state.ledger[item];
      if (!heldBy(held, item) || e.h === null) continue;
      if (item.startsWith("f:")) { const b = look(io, fileRel(o.me.id, item)), text = b ? b.toString("utf8") : null; if (text !== null && sha(text) === e.h) out[item] = text; continue; }
      if (prev === null) { const b = look(io, syncRel(o.me.id)); prev = (b && syncRead(b.toString("utf8"), o.me.id)) || { items: {} }; }
      const was = prev.items[item];
      if (was && typeof was.v === "string" && was.h === e.h) out[item] = was.v;
    }
    return out;
  }
  function noteWritten(own) {
    const rel = syncRel(o.me.id), doc = syncRead(own[rel] || "", o.me.id), took = tookOf(state.rt);
    if (!doc) return;
    const items = {};
    for (const i of Object.keys(doc.items)) if (doc.items[i].h) items[i] = doc.items[i].h;
    versionNote(mirrorOf(state.rt) + ".sent.json", rel, sha(own[rel]), items, took && took[rel] && took[rel].sha);
  }
  function write(io, own) {
    noteWritten(own);
    for (const rel of Object.keys(own)) {
      const was = look(io, rel);
      if (!was || was.toString("utf8") !== own[rel]) io.write(rel, own[rel]);
    }
    const mine = "desks/" + o.me.id + "/c/";
    for (const rel of io.list()) if (rel.startsWith(mine) && !has(own, rel)) io.remove(rel);
  }
  /* The channel's own record of what the relay took from here, null where it does not read. */
  function tookOf(rt) {
    let took = null;
    if (ch && at === rt) took = ch.program.state().sent;
    else try { took = JSON.parse(fs.readFileSync(mirrorOf(rt) + ".json", "utf8")).sent; } catch (e) { if (e.code !== "ENOENT") return null; }
    return plain(took) ? took : {};
  }
  /* The files of this computer's place whose bytes the relay has not taken, by the channel's own record of what it took, a removal it has
     not heard among them; null where that cannot be told: no store yet, the desk's items unread, or the place unread. Asks nobody. */
  function unsent() {
    if (!state.rt || !merge()) return null;
    const rt = state.rt, io = o.io(mirrorOf(rt)), mine = "desks/" + o.me.id + "/", names = io.list();
    if (Array.isArray(names.unread) && names.unread.length) return null;
    const took = tookOf(rt);
    if (!took) return null;
    const all = away(rt) === "left", here = names.filter(rel => rel.startsWith(mine)), out = here.filter(rel => {
      if (all) return true;
      const was = has(took, rel) ? took[rel] : null, b = io.read(rel);
      return !was || was.del || was.owe === true || !b || was.sha !== crypto.createHash("sha256").update(b).digest("hex");
    });
    for (const rel of Object.keys(took)) if (rel.startsWith(mine) && !took[rel].del && here.indexOf(rel) < 0) out.push(rel);
    return out;
  }
  /* What waits here by the person's changes: the items this computer wrote that the relay has not taken, or the files that wait
     where no item does. Null where that cannot be told: the store never reached, or a file unreadable. */
  function waiting() {
    const left = unsent();
    if (!left || !left.length) return left && [];
    const rt = state.rt, io = o.io(mirrorOf(rt)), rel = syncRel(o.me.id), bytes = io.read(rel);
    const doc = bytes ? syncRead(String(bytes), o.me.id) : null;
    const names = waitingItems(mirrorOf(rt) + ".sent.json", rel, bytes, (tookOf(rt) || {})[rel], state.before)
      .filter(i => !doc || !doc.items[i] || doc.items[i].by === o.me.id);
    return names.length ? names : left.filter(r => r !== rel);
  }
  /* What waits here, sent now for `ms` at most: cycles of the channel until nothing waits or one of them takes nothing more. */
  async function send(ms) {
    const end = Date.now() + ms;
    let was = "";
    while (ch && Date.now() < end) {
      const left = unsent(), now = left ? left.join() : "unknown";
      if (now === "" || now === was) return;
      was = now;
      let timer = null;
      ch.kick();
      await Promise.race([ch.idle(), new Promise(r => { timer = setTimeout(r, end - Date.now()); })]);
      clearTimeout(timer);
    }
  }
  function stop() {
    const old = ch;
    ch = null; at = "";
    if (old) old.stop().catch(() => {}); /* plant:outbox-kept */
  }
  /* A COMPUTER BACK ON THE LIST IT LEFT, OR WAS TAKEN OFF, OWES ITS WHOLE PLACE: the relay let its files go with it. o.away(rt) says "left"
     until each file its record shows sent is owed again, then "owed" until the relay has them all and has been told so; o.awayKept(rt, word)
     keeps the word. A computer just added owes the same word, its entry marked `back` alike. */
  const away = rt => (typeof o.away === "function" ? o.away(rt) : "");
  const marked = rt => !!keysNow && keysNow.rt === rt && keysNow.devices.some(d => d.id === o.me.id && d.back === true);
  /* This computer's entry marked and no word kept: nothing sent before means it is new; anything sent was let go with an earlier place. A
     list read before the word was taken still shows the mark and says nothing. */
  let saying = false, said = { rt: "", rev: -1 };
  function placeOwed(rt) {
    if (typeof o.awayKept !== "function" || !marked(rt) || away(rt) || (said.rt === rt && keysNow.rev <= said.rev)) return;
    const took = tookOf(rt), mine = "desks/" + o.me.id + "/";
    o.awayKept(rt, took && !Object.keys(took).some(rel => rel.startsWith(mine) && !took[rel].del) ? "owed" : "left"); /* plant:new-owes */
  }
  /* Each catalog this computer's own sync file names has its bytes in its place: one held back, missing here or too large to travel has not. */
  function placeFull(rt) {
    const io = o.io(mirrorOf(rt)), b = io.read(syncRel(o.me.id)), own = b ? syncRead(b.toString("utf8"), o.me.id) : null;
    return !!own && Object.keys(own.items).every(i => {
      if (!i.startsWith("f:") || own.items[i].h === null) return true;
      const f = io.read(fileRel(o.me.id, i));
      return !!f && sha(f.toString("utf8")) === own.items[i].h;
    });
  }
  /* After a cycle that reached the relay and the merge of what it brought, so what goes again is what this computer holds now. */
  function placeAgain(rt) {
    const due = away(rt);
    if (due === "left") {
      const sent = ch.program.state().sent, mine = "desks/" + o.me.id + "/";
      /* A file of its own it took back from the relay is owed too, which the channel's resend alone passes over. */
      for (const rel of Object.keys(sent)) if (rel.startsWith(mine)) delete sent[rel].taken;
      ch.program.resendEpoch(1);
      o.awayKept(rt, "owed");
      ch.kick();
    } else if (due === "owed") {
      const left = unsent();
      if (!left || left.length) return;
      if (!marked(rt) || typeof o.whole !== "function") o.awayKept(rt, "");
      else if (placeFull(rt)) placeWhole(rt); /* plant:whole-full */
    }
  }
  /* The relay has taken this computer's whole place, catalogs included, and is told so (o.whole). Not answered, the word stays owed and goes
     after a later cycle; a relay without the route is done. */
  function placeWhole(rt) {
    if (saying) return;
    saying = true;
    const mine = ch;
    Promise.resolve().then(() => o.whole(keysNow)).catch(() => null).then(r => {
      saying = false;
      if (!r || !r.ok || ch !== mine || at !== rt || away(rt) !== "owed") return;
      if (Number.isSafeInteger(r.rev)) said = { rt, rev: r.rev };
      o.awayKept(rt, "");
    });
  }
  /* A look's answer: on starts or keeps the channel for its store, with the certificate it carries; anything else stops it. */
  function turn(look) {
    if (!look || look.state !== "on" || !look.keys || !look.store) { stop(); return; }
    keysNow = look.keys; certNow = look.store;
    placeOwed(look.keys.rt);
    const fresh = state.rt !== look.keys.rt;
    /* A store adopted after the person ended the last one: its ledger is set aside, dated and kept, and the new store starts as a joining one,
       so a Clear made while it stood ended is no removal published into the new store. Kept as it was where it cannot be set aside. What it
       held before is what the old ledger names of the items it still holds: a change since its last merge is its own and travels, a removal
       made while ended stays here, and an item unchanged gives way to any write (state.ended, mergeOnce), whichever computer makes the store. */
    if (fresh && look.ended === true && Object.keys(state.ledger).length && typeof o.aside === "function" && o.aside(state) !== false) { const now = heldNow(); state = Object.assign({ rt: "", ledger: {}, kept: state.kept }, now, { before: ledgerHashes(state.ledger, now.before), ended: true }); } /* plant:ended-fresh */
    /* A computer that has synced nothing adopting a store keeps whether it joins one it did not make, and what it held when its account was
       seated (seated, below), or now where none was kept (mergeOnce). */
    if (fresh) {
      const none = !Object.keys(state.ledger).length;
      const join = none ? Object.assign({ join: look.made !== true && look.keys.devices.some(d => d.id !== o.me.id), ownTake: true }, plain(state.before) ? {} : heldNow()) : {}; /* plant:join-made */
      state = Object.assign({}, state, { rt: look.keys.rt }, join); /* plant:adopt */
      o.save(state);
    }
    /* A computer enrolled since is taken into the channel it has, by the list's new roster, not a new channel over the same mirror. */
    if (ch && at === look.keys.rt) {
      if (look.keys.rev !== revNow) { ch.program.loadTeamFile(storeTeamDoc(look.keys, o.pubOf, o.canonBytes)); revNow = look.keys.rev; }
      ch.start(); /* one already started takes it as a kick; one whose first turn stopped short of it starts */
      return;
    }
    stop();
    fs.mkdirSync(mirrorOf(look.keys.rt), { recursive: true });
    /* After each cycle that reached the relay, what came is merged in. */
    const rt = look.keys.rt;
    const mine = o.channel(Object.assign(storeChannelOptions(look.keys, o.me, () => certNow, o.mirrorRoot, o.pubOf),
      { onHere: () => { reached = rt; if (merge() && ch === mine) placeAgain(rt); } }));
    ch = mine;
    at = look.keys.rt; revNow = look.keys.rev;
    ch.program.loadTeamFile(storeTeamDoc(look.keys, o.pubOf, o.canonBytes));
    merge();
    ch.start(); /* plant:resume */
  }
  /* A version chosen (resolve, above) is put in place before it is recorded, so the next merge does not read the one that stood as a newer
     change; where the desk could not put it in place nothing is recorded. A layer field goes in as its whole key, as a merge's patch does. */
  function choose(item, value, replaced, from) {
    const local = o.local();
    if (!local || !follows(item)) return false;
    const key = layerOf(item), after = Object.assign({}, local);
    if (value === null) delete after[item]; else after[item] = value;
    const failed = o.apply(key ? { ["k:" + key]: layerText(after, key) } : { [item]: value }, replaced ? [replaced] : []); /* plant:choose-applied */
    if (Array.isArray(failed) && failed.length) return false;
    /* A press leaves the item's other kept versions on offer: they stand beside the choice now, as the version it replaces does. */
    const others = replaced ? state.kept.filter(k => k.item === item && k !== from && k.gave === standing(state.ledger, item)) : [];
    state = Object.assign({ rt: state.rt }, resolve(state, o.me.id, item, value, o.now()));
    if (replaced) {
      const e = state.ledger[item], beside = { since: e.t, gave: e.h };
      const left = others.filter(k => k.h !== e.h && k.h !== replaced.h);
      e.made = madeOf(from);
      e.pick = left.concat(replaced).some(k => madeOf(k) > e.made) ? "older" : "newer"; /* plant:pick-by-time */
      state.kept = state.kept.concat(left.map(k => Object.assign({}, k, beside)), /* plant:kept-beside */
        Object.assign({ item, by: replaced.by, t: replaced.t, h: replaced.h, made: replaced.made, used: e.t }, beside));
    }
    o.save(state);
    merge();
    return true;
  }
  /* The value of a version kept, read from its copy (o.copyOf), or undefined where the copy is gone, unreadable or another version's. */
  function keptValue(k) {
    let j = null;
    try { j = o.copyOf(k); } catch { return undefined; }
    if (!plain(j) || j.item !== k.item) return undefined;
    if (k.h === null) return j.value === null ? null : undefined;
    return typeof j.value === "string" && sha(j.value) === k.h ? j.value : undefined;
  }
  /* Which of two kept versions is offered first: one no press has put out of use, the later written; else the one out of use longest. */
  const sooner = (a, b) => (a.used || b.used ? (a.used || 0) < (b.used || 0) : a.t > b.t); /* plant:kept-next */
  /* One version to offer for each item, of those the person has not seen off whose item still stands as what they gave way to:
     {item, by, t, value, removed, newer, older, elsewhere}, a catalog's text left out. `newer`: it was written after the one in use.
     `older`: what is in use is not the newest. `elsewhere`: another computer's press put it in use. */
  function versions() {
    const out = new Map();
    for (const k of state.kept) {
      if (k.opened || k.gave !== standing(state.ledger, k.item) || (out.has(k.item) && !sooner(k, out.get(k.item).k))) continue; /* plant:kept-written-over */
      const value = keptValue(k), e = state.ledger[k.item] || {};
      const later = x => x.item === k.item && x.gave === k.gave && madeOf(x) > madeOf(e);
      if (value !== undefined) out.set(k.item, { k, v: { item: k.item, by: k.by, t: k.t, value: k.item.startsWith("f:") ? null : value, removed: k.h === null,
        newer: madeOf(k) > madeOf(e), older: e.pick === "older" || state.kept.some(later), elsewhere: !!e.pick && e.by !== o.me.id } });
    }
    return [...out.values()].map(x => x.v).sort((a, b) => (a.item < b.item ? -1 : 1));
  }
  /* The person takes a kept version: it is chosen over the one in use, which is kept in its place, so taking that one goes back. False
     where the version has been let go or written over, its copy does not read, or nothing could be put in place. */
  function other(item, by, t) {
    merge(); /* an edit made here a moment ago is recorded first, and lets go a version it stands over */
    const k = state.kept.find(x => x.item === item && x.by === by && x.t === t);
    const value = k ? keptValue(k) : undefined;
    const local = value === undefined ? null : o.local();
    if (!local || (typeof o.held === "function" && heldBy(o.held(), item))) return false;
    const now = has(local, item) ? local[item] : null, h = now === null ? null : sha(now), e = state.ledger[item];
    if (h !== k.gave) return false; /* plant:press-written-over */
    if (strands(item, value, local)) return false; /* plant:category-stranded */
    const was = e && e.h === h ? e : { by: o.me.id, t: Math.floor(o.now()) - 1 };
    return choose(item, value, { item, by: was.by, t: was.t, h, value: now, made: madeOf(was) }, k);
  }
  /* What a merge took from another computer and put on the desk, written over since by the page from a copy that never held it: each
     item's entry stands again as it stood before the take (`pre` {item: entry, or null for none}), so the next merge takes it again
     rather than reading the page's copy as this computer's removal. An item this computer has written since keeps its own entry. */
  function untake(pre) {
    const ledger = Object.assign({}, state.ledger);
    let any = false;
    for (const item of Object.keys(plain(pre) ? pre : {})) {
      const now = ledger[item];
      if (!now || now.by === o.me.id) continue;
      if (plain(pre[item])) ledger[item] = pre[item]; else delete ledger[item]; /* plant:untake */
      any = true;
    }
    if (!any) return false;
    state = Object.assign({}, state, { ledger });
    o.save(state);
    return true;
  }
  /* Whether another computer on the list holds all this one's place does, each item as it stands there or later. A computer that leaves the
     list is read by none after, so until then what it synced last is in no one else's reach. A place that does not read cannot be told, so it
     is not carried; only a store this computer never synced to holds nothing of it. A computer still marked `back` is passed over: the relay may
     not hold its place. `devices` is the list to judge on, the last look's where none is given. */
  function carried(rt, devices) {
    const io = o.io(mirrorOf(rt)), b = io.read(syncRel(o.me.id));
    if (!b) return state.rt !== rt && !fs.existsSync(mirrorOf(rt));
    const own = syncRead(b.toString("utf8"), o.me.id);
    let list = [];
    try { list = theirs(io, rt, (devices || listed(rt)).filter(d => d.back !== true)).list; } /* plant:carried-back */
    catch (e) { if (e && e.held) return false; throw e; }
    /* Its content there to be read: a setting's value, a catalog's bytes in some listed computer's place; a removal has none. */
    const whole = (i, e) => e.h === null || (i.startsWith("f:") ? list.some(q => { const f = io.read(fileRel(q.by, i)); return !!f && sha(f.toString("utf8")) === e.h; }) : typeof e.v === "string");
    return !!own && Object.keys(own.items).every(i => list.some(t => has(t.items, i) && (same(t.items[i], own.items[i]) || over(t.items[i], own.items[i])) && whole(i, t.items[i])));
  }
  /* The person has closed the notice: the versions it drew (`drawn` [{item, by, t}]) are marked seen and no other; the copies stay. */
  function opened(drawn) {
    const seen = k => !k.opened && (Array.isArray(drawn) ? drawn : []).some(d => d && d.item === k.item && d.by === k.by && d.t === k.t); /* plant:seen-drawn */
    if (!state.kept.some(seen)) return false;
    state = Object.assign({}, state, { kept: state.kept.map(k => (seen(k) ? Object.assign({}, k, { opened: true }) : k)) });
    o.save(state);
    return true;
  }
  return { turn, merge, stop, unsent, waiting, send, state: () => state, channel: () => ch, running: () => !!ch, ledgered: () => !!state.rt && Object.keys(state.ledger).length > 0, resolve: choose, versions, other, opened, untake, seated, carried };
}

module.exports = { SYNC_NAME, SYNC_KIND, SETTINGS, LAYER_RE, CATALOG_RE, CATALOG_MAX, follows, isSetting, fileRel, syncRel, localItems, keyItems, restoredOf, createDeskBridge, syncRead, syncText,
  fieldsOf, layerText, versionsRead, versionNote, waitingItems, markItems, mergeOnce, unapplied, restoredBack, resolve, createStoreSync, STORE_TEAM, storeTeamDoc, storeChannelOptions, sha };
