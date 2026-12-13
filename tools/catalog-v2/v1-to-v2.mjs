/* Format 1 to format 2, the only direction that ships. It runs once per catalog, outside the
   engine, and its output is what the engine reads from then on. */

import { FORMAT, KIND, ID_MAX, GREET_PARTS, slug, tagId, cardId, idOk, contentHash } from "./format.mjs";

/* Format 1 stored a language in the key itself: a body lives in `en` and `pl`, a title in `t`
   and `tPl`, a note in `note` and `notePl`. Format 2 keys by language code, so every one of
   these tables is a rename of the same value and nothing here is a judgement. */
const CARD_MAP = {
  title: { en: "t", pl: "tPl" },
  body: { en: "en", pl: "pl" },
  note: { en: "note", pl: "notePl" }
};
const REQUEST_MAP = {
  clause: { en: "en", pl: "pl" },
  action: { en: "cmt", pl: "cmtPl" },
  topic: { en: "topic", pl: "topicPl" }
};
/* Card flags format 2 does not rename. They are engine behaviour rather than shape, they are
   spelled the same on both sides of the boundary, and renaming them would buy a second table
   to keep true. */
const CARD_FLAGS = ["allIntents", "intentTop"];

function str(v) { return String(v == null ? "" : v); }
function nonEmpty(map) { return Object.keys(map).length ? map : undefined; }

/* A format 1 desk fills {PAX} according to firstOnly and paxVoc: paxVoc (vocative first name)
   maps to {NAME_VOCATIVE}, firstOnly without paxVoc (nominative first name) maps to
   {NAME_NOMINATIVE}, and bare {PAX} remains {PAX}. */
function v2Names(text, m) {
  const s = str(text);
  if (!s.includes("{PAX}")) return s;
  const token = (+m.paxVoc) ? "{NAME_VOCATIVE}" : (m.firstOnly ? "{NAME_NOMINATIVE}" : "{PAX}");
  return s.replace(/\{PAX\}/g, token);
}

/* Format 1 filled {Z} in Polish alone and wrote nothing, with the space after it, in any other language. */
function v2ScenarioTokens(text, code) {
  const paired = code !== "pl" ? text : text.replace(/\{Z\}([^\S\r\n]*)\{INTENT\}/g, (_, space) => "z" + (space || " ") + "{INTENT}"); /* plant:v2-scenario-preposition */
  return paired.replace(/\{Z\}([^\S\r\n]*)/g, (_, space) => code === "pl" ? "z" + space : "")
    .replace(/\{INTENT(?=[:}])/g, "{SCENARIO_INSTRUMENTAL") /* plant:v2-scenario-instrumental */
    .replace(/\{TOPIC(?=[:}])/g, "{SCENARIO_NOMINATIVE"); /* plant:v2-scenario-nominative */
}

/* A language is declared when the file actually speaks it. Declaring Polish over a catalog
   with no Polish in it would be a promise the Languages screen then has to explain away. */
function declaredLangs(v1) {
  const langs = [{ code: "en", label: "EN" }];
  const i = v1.intents || {};
  let pl = (i.pl || []).some(v => str(v).trim()) || (i.cmtPl || []).some(v => str(v).trim())
    || (i.topicPl || []).some(v => str(v).trim())
    || Object.keys(v1.categoriesPl || {}).length > 0;
  if (!pl) {
    for (const m of v1.cards || []) {
      if (str(m.pl).trim() || str(m.tPl).trim() || str(m.notePl).trim()) { pl = true; break; }
    }
  }
  if (pl) langs.push({ code: "pl", label: "PL" });
  return langs;
}

/* Blank lines were format 1's only structure, so they were structural everywhere and could
   never be a paragraph break. Every one of them becomes a marker line here, which is what
   hands the blank line back to the card. */
function bodyToMarkers(text, marker) {
  const blocks = str(text).split(/\n\s*\n/).map(s => s.trim()).filter(Boolean);
  if (!blocks.length) return "";
  return blocks.map(b => marker + "\n" + b).join("\n\n");
}

function toV2(v1, opts) {
  const o = opts || {};
  const problems = [];
  const id = str(o.id || slug(str(v1.name || "Etiuda catalog")));
  if (!idOk(id)) problems.push("catalog id " + JSON.stringify(id) + " is not 3 to 64 of [a-z0-9-]");

  const langs = declaredLangs(v1);
  const codes = langs.map(l => l.code);
  const mapByLang = (src, table) => {
    const out = {};
    for (const code of codes) {
      const key = table[code];
      const v = key ? str(src[key]).trim() : "";
      if (v) out[code] = v;
    }
    return out;
  };

  const tags = [];
  const seen = new Map();
  /* An id is claimed once. A second claimant is reported AND given an id of its own: handing
     it the taken one wrote a file whose ids repeat, which the engine refuses outright, so two
     cards that happened to share a title cost the reader the whole catalog. The suffix is
     trimmed into the 64 the format allows rather than appended past it. */
  const claim = (wanted, what) => {
    if (!seen.has(wanted)) { seen.set(wanted, what); return wanted; }
    problems.push("id collision at " + what + ": two things claim one id");
    let n = 2, cand;
    do {
      const tail = "-" + n;
      cand = wanted.slice(0, ID_MAX - tail.length).replace(/-+$/, "") + tail;
      n++;
    } while (seen.has(cand));
    seen.set(cand, what);
    return cand;
  };

  const catKeys = Object.keys(v1.categories || {});
  const always = new Set((v1.roles && v1.roles.always) || []);
  const shelfOf = {};
  for (const k of catKeys) {
    const tid = claim(tagId(k), "shelf");
    shelfOf[k] = tid;
    const label = {};
    const en = str(v1.categories[k]).trim();
    if (en) label.en = en;
    const pl = str((v1.categoriesPl || {})[k]).trim();
    if (pl && codes.indexOf("pl") > -1) label.pl = pl;
    const tag = { id: tid, kind: "shelf", label };
    const icon = str((v1.icons || {})[k]).trim();
    if (icon) tag.icon = icon;
    const hue = parseInt((v1.colors || {})[k], 10);
    if (Number.isFinite(hue)) tag.hue = hue;
    if (always.has(k)) tag.supporting = true;
    tags.push(tag);
  }

  /* A request carries no label: what it shows is its clause, and a second field holding the
     same words is a second field to keep true. */
  const iv = v1.intents || {};
  const n = (iv.en || []).length;
  const requestAt = [];
  for (let i = 0; i < n; i++) {
    const row = {};
    for (const f of Object.keys(REQUEST_MAP)) {
      const src = {};
      for (const code of codes) {
        const key = REQUEST_MAP[f][code];
        if (key && Array.isArray(iv[key])) src[key] = iv[key][i];
      }
      const m = mapByLang(src, REQUEST_MAP[f]);
      if (Object.keys(m).length) row[f] = m;
    }
    const primary = (row.clause && row.clause[codes[0]]) || "";
    if (!primary) { problems.push("request " + i + " has no clause in the primary language"); }
    const tid = claim(tagId(primary || ("request-" + i)), "request");
    requestAt.push(tid);
    tags.push(Object.assign({ id: tid, kind: "request" }, row));
  }

  const cards = [];
  let unresolved = 0;
  for (const m of v1.cards || []) {
    const cat = str(m.c).trim();
    const title = str(m.t).trim();
    /* AN ID IS ASSIGNED ONCE AND KEPT. A format 1 catalog carries no card ids, so the first
       minting happens here and a title is all there is to mint from - and that freezes the
       wording of the title as it stood at this moment. From then on identity is data: a card
       arriving with an id format 2 can carry keeps it, so a second conversion does not rename
       every card retitled since the first, and a desk's stars, hides and order survive the
       edition. The way back writes the id onto the format 1 card for this to read. */
    const own = str(m.id).trim();
    const cid = claim(idOk(own) ? own : cardId(cat + "-" + title), "card");
    const card = { id: cid, shelf: shelfOf[cat] || tagId(cat) };
    if (!shelfOf[cat]) problems.push("card " + cid + " names a category the file does not declare");
    const links = [];
    for (const raw of (Array.isArray(m.intents) ? m.intents : [])) {
      const idx = (typeof raw === "number") ? raw : (/^\d+$/.test(str(raw)) ? +str(raw) : -1);
      if (idx >= 0 && idx < requestAt.length) links.push(requestAt[idx]);
      else unresolved++;
    }
    if (links.length) card.requests = links;
    for (const f of Object.keys(CARD_MAP)) {
      const map = mapByLang(m, CARD_MAP[f]);
      for (const code of Object.keys(map)) {
        map[code] = v2ScenarioTokens(v2Names(map[code], m), code);
      }
      const ne = nonEmpty(map);
      if (ne) card[f] = ne;
    }
    if (!card.title || !card.title[codes[0]]) problems.push("card " + cid + " has no title in the primary language");
    if (!card.body || !card.body[codes[0]]) problems.push("card " + cid + " has no body in the primary language");
    const k = str(m.k).trim();
    if (k) card.k = k;
    /* PROVENANCE TRAVELS, though neither engine reads it: `src` is where the author of a catalog
       records where a card's words came from, and the conversion is the one moment that record
       could be lost for good. Format 2 carries it as format 1 did, verbatim. */
    const from = str(m.src).trim();
    if (from) card.src = from;
    card.bodyShape = m.alt ? (m.seq ? "steps" : "alts") : "plain";
    if (m.alt) {
      const marker = m.seq ? "[step]" : "[alt]";
      const body = {};
      for (const code of codes) {
        const was = card.body && card.body[code];
        if (was) body[code] = bodyToMarkers(was, marker);
      }
      card.body = body;
    }
    for (const f of CARD_FLAGS) { if (m[f]) card[f] = true; }
    const lock = str(m.lockLang).trim();
    if (lock) {
      if (codes.indexOf(lock) > -1) card.lockLang = lock;
      else problems.push("card " + cid + " pins a language the catalog does not declare");
    }
    cards.push(card);
  }
  if (unresolved) problems.push(unresolved + " card-to-request link(s) name no request in this file");

  const out = {
    format: FORMAT,
    kind: KIND,
    id,
    rev: (o.rev != null) ? +o.rev : 1,
    langs,
    commentLang: str(v1.commentLang).trim() || "en",
    tags,
    cards
  };
  /* Format 1's `version` is a free-form label the desk reads to answer "is this current?", and
     in practice it is a date with an edition letter after it. It travels whole into `date`
     whenever it OPENS with a date, suffix included, because that label is what the screen has
     always shown; a label that is not a date at all answers the question with `rev` instead.
     A second conversion of a later edition passes --rev, or both files claim to be rev 1. */
  const date = str(o.date || v1.version).trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(date)) out.date = date;
  if (Array.isArray(v1.who) && v1.who.length) out.role = v1.who.map(str);
  /* The engine reads this one: a catalog that says it is the sample is remembered as the
     sample, so the offer does not keep proposing it. A boolean here, a 1 in format 1. */
  if (v1.sample) out.sample = true;
  if (str(v1.facts)) out.facts = str(v1.facts);
  /* The catalog's own greeting phrases, which format 2 holds in the same shape. The reader wants
     GREET_PARTS phrases, none of them blank, in a language the file declares; a table shaped any
     other way is reported here rather than written into a file the engine would refuse whole. */
  if (v1.greet && typeof v1.greet === "object") {
    const greet = {};
    for (const code of Object.keys(v1.greet)) {
      const phrases = Array.isArray(v1.greet[code]) ? v1.greet[code].map(str) : [];
      if (codes.indexOf(code) < 0) problems.push("greet." + code + ": a language this catalog does not declare");
      else if (phrases.length !== GREET_PARTS || phrases.some(p => !p.trim()))
        problems.push("greet." + code + ": wanted " + GREET_PARTS + " phrases, morning, afternoon and evening");
      else greet[code] = phrases;
    }
    if (Object.keys(greet).length) out.greet = greet;
  }
  out.minEngine = "2.0.0";
  out.hash = contentHash(out);
  return { catalog: out, problems };
}

export { toV2, bodyToMarkers, CARD_MAP, REQUEST_MAP, CARD_FLAGS };
