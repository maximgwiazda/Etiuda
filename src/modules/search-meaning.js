/* THE MAIN SEARCH'S MEANING ORDER. Word matches stay in today's order. The model orders only the rows
   those matches missed, and only once the passages are ready. Under three letters the word order is the
   whole answer. An answer for an older query is dropped. */
import { cards, railOrder, shown } from "./app-state.js";
import { BASE_CATS, ePackEpoch, pack } from "./pack.js";
import { catPackKey, catCatalogLabel } from "./cat-set.js";
import { cardFieldKey, cardStorageKeys, searchLangs } from "./card-fields.js";
import { expandSearchPlaceholders, intentFieldAt } from "./intent-text.js";
import { cardSearchIndex } from "./card-search.js";
import { cardSearchTerms } from "./spell.js";
import { splitWords, wordMatchesTerm } from "./words.js";
import { CONTENT_LANGS, intentCount } from "./content-model.js";
import { intentIdAt } from "./intent-id.js";
import { intentEl } from "./dom.js";
import { eAiModel, eHost, eAiOn, eTellAi } from "./host.js";
import { hooks } from "./hooks.js";
import { t } from "./ui-lang.js";
import { statusEvent } from "./status-text.js";

/* Letters and digits, the same count the shell uses. A space is not one. */
function searchAlnumLen(text) {
  const m = String(text == null ? "" : text).match(/\p{L}|\p{N}/gu);
  return m ? m.length : 0;
}

/* Word matches first, in the order already decided, then the meaning order of whatever those matches missed.
   No meaning list means the word list itself, the same array. */
function hybridIds(wordIds, meaningIds) {
  if (!Array.isArray(wordIds)) return [];
  if (!Array.isArray(meaningIds)) return wordIds;
  return wordIds.concat(meaningIds.filter(id => wordIds.indexOf(id) < 0));
}

/* An answer is painted only for the query that is still in the box, and only for the latest ask.
   The same words typed again are a later ask, and the earlier answer does not return. */
function acceptSearchAnswer(ticket, live) {
  if (!ticket || !live) return false;
  if (ticket.gen !== live.gen || ticket.query !== live.query) return false; /* plant:search-stale */
  return true;
}

let meaning = null, searchGen = 0, typed = null, boxDirty = false, askedQuery = null;
/* The organisation's order of the list's head, and the generation it was given for: a new catalog, a cleared search or an
   edited query moves orgGen, and the order then stops applying. */
let orgOrder = null, orgGen = 0;
const ORG_CARDS_MAX = 12, ORG_INTENTS_MAX = 6;
const SEARCH_RETRY_MS = 5000, SEARCH_RETRY_MAX = 30;
let retryQuery = null, retryCount = 0;
let cheapSeen = "", sentText = "", sending = "", toasted = "", modelKnown = null;

function currentQuery() {
  try { return intentEl ? String(intentEl.value || "").trim() : ""; } catch (e) { return ""; }
}
function modelHere() {
  if (modelKnown === null) {
    try { modelKnown = !!eAiModel(); } catch (e) { modelKnown = false; }
  }
  return modelKnown;
}
/* Asked again after ORG_READ_MS, since Settings can choose the organisation's model while the page is open, and every
   render asks whether the shell ranks. */
const ORG_READ_MS = 2000;
let orgKnown = false, orgReadAt = -Infinity;
function orgHere() {
  const now = Date.now();
  if (now - orgReadAt < ORG_READ_MS) return orgKnown;
  orgReadAt = now;
  try { const h = eHost(); const st = h && typeof h.aiState === "function" ? h.aiState() : null; orgKnown = !!(st && st.org); }
  catch (e) { orgKnown = false; }
  return orgKnown;
}
function shellRanks() { return modelHere() || orgHere(); }
function orgLive() {
  return !!(orgOrder && orgOrder.gen === orgGen && orgOrder.query === currentQuery());
}
/* The entries of `list` the order names keep the places they hold, filled in the order's sequence; the rest stay put. */
function orgOrdered(list, ids, idOf) {
  if (!orgLive() || !Array.isArray(list) || !Array.isArray(ids) || ids.length < 2) return null;
  const rank = new Map();
  for (let i = 0; i < ids.length; i++) if (!rank.has(ids[i])) rank.set(ids[i], i);
  const places = [], named = [];
  for (let i = 0; i < list.length; i++) {
    if (rank.has(idOf(list[i]))) { places.push(i); named.push(list[i]); }
  }
  if (named.length < 2) return null;
  named.sort((a, b) => rank.get(idOf(a)) - rank.get(idOf(b)));
  const out = list.slice();
  for (let i = 0; i < places.length; i++) out[places[i]] = named[i];
  return out;
}
function meaningLive() {
  return !!(eAiOn() && meaning && meaning.gen === searchGen && meaning.query === currentQuery()
    && searchAlnumLen(currentQuery()) >= 3);
}
/* The built-in model gave no candidates for the query in the box: absent, set aside, still preparing, or empty. */
function builtinNone() {
  return !meaningLive() || (!meaning.cards.length && !meaning.intents.length);
}

/* The category's name as the primary language has it. */
function catMainOf(key) {
  const over = pack.catLabels && pack.catLabels[key];
  if (over) return String(over).trim();
  return String(BASE_CATS[key] || "").trim();
}
/* The category's name a person wrote in a language past the primary, or "". */
function catNameOf(key, l) {
  if (l === CONTENT_LANGS[0]) return "";
  const own = pack[catPackKey(l, CONTENT_LANGS[0])];
  return String((own && own[key]) || catCatalogLabel(l, key) || "").trim();
}
function joinParts(parts) {
  const out = [];
  for (let i = 0; i < parts.length; i++) {
    const s = String(parts[i] || "").trim();
    if (s) out.push(s);
  }
  return out.join("\n");
}

/* One row per passage embedded: a card in each declared language, then an intent in each. The primary's category name
   stands in every card passage; a language's own is added where it differs, in a pair to the second alone. */
function searchPassages() {
  const out = [];
  const list = cards || [];
  const langs = searchLangs(), many = langs.length > 2;
  for (let i = 0; i < list.length; i++) {
    const m = list[i];
    if (!m || m.id == null) continue;
    const keys = String(m.k || "").trim();
    const catMain = catMainOf(m.c);
    for (let j = 0; j < langs.length; j++) {
      const l = langs[j];
      const title = String(m[cardFieldKey("t", l)] || "").trim();
      const body = expandSearchPlaceholders(m[cardFieldKey("body", l)]);
      const note = String(m[cardFieldKey("note", l)] || "").trim();
      /* Of three or more, a language the card has no words in would add its keywords and category again, and nothing else. */
      if (many && j && !title && !body.trim() && !note) continue;
      const own = many || j ? catNameOf(m.c, l) : "";
      const catOwn = own && own !== catMain ? own : "";
      const classText = joinParts([title, keys, catMain, catOwn, body, note]);
      if (!classText) continue;
      const searchBody = joinParts([keys, catMain, catOwn, body, note]);
      out.push({
        surface: "card",
        id: String(m.id),
        text: "title: " + (title || "none") + " | text: " + searchBody
      });
    }
  }
  const n = intentCount();
  for (let i = 0; i < n; i++) {
    const id = String(intentIdAt(i));
    for (const lang of langs) {
      const topic = String(intentFieldAt(i, "topic", lang) || "").trim();
      const clause = String(intentFieldAt(i, "clause", lang) || "").trim();
      if (!topic && !clause) continue;
      out.push({
        surface: "intent",
        id,
        text: "title: " + (topic || "none") + " | text: " + clause
      });
    }
  }
  return out;
}

function mixHash(s, h) {
  const t = String(s || "");
  for (let i = 0; i < t.length; i++) h = Math.imul(h, 33) ^ t.charCodeAt(i);
  return h >>> 0;
}
function cheapStamp() {
  let n = 0, chars = 0, labels = 5381;
  const list = cards || [];
  const fields = cardStorageKeys();
  for (let i = 0; i < list.length; i++) {
    const m = list[i];
    if (!m) continue;
    n++;
    for (let f = 0; f < fields.length; f++) chars += String(m[fields[f]] || "").length;
  }
  const keys = Object.keys(BASE_CATS);
  for (let i = 0; i < keys.length; i++) {
    const k = keys[i];
    labels = mixHash(k, labels);
    labels = mixHash(BASE_CATS[k], labels);
    labels = mixHash(pack.catLabels && pack.catLabels[k], labels);
    for (let j = 1; j < CONTENT_LANGS.length; j++) labels = mixHash(catNameOf(k, CONTENT_LANGS[j]), labels);
  }
  return String(ePackEpoch) + "|" + n + "|" + chars + "|" + labels.toString(16) + "|" + intentCount();
}
function textStamp(rows) {
  let h = 5381;
  for (let i = 0; i < rows.length; i++) {
    h = mixHash(rows[i].surface, h);
    h = mixHash(rows[i].id, h);
    h = mixHash(rows[i].text, h);
  }
  return h.toString(16);
}

/* The passages go to the shell when their text changes. A star changes the epoch and not the text, so it
   does not embed again. Until the shell has them, the search stays the word order. The query already on
   screen is not ranked again when the vectors arrive; the next one is. */
function noteCatalog() {
  if (!eAiOn() || !shellRanks()) return;
  const cheap = cheapStamp();
  if (cheap === cheapSeen && (sentText || sending)) return;
  const rows = searchPassages();
  const stamp = textStamp(rows);
  if (stamp === sentText || stamp === sending) { cheapSeen = cheap; return; }
  const h = eHost();
  if (!h || typeof h.searchPrepare !== "function") return;
  sending = stamp;
  const mine = stamp;
  Promise.resolve(h.searchPrepare(rows)).then(res => {
    if (!res || res.skipped) { if (sending === mine) sending = ""; return; }
    sentText = mine;
    /* Said only where a catalog's cards are being prepared: at launch the passages may be none, and the model's warm-up
       then goes on unannounced. */
    if (res.ready === false && toasted !== mine && rows.some(r => r.surface === "card")) {
      toasted = mine;
      try { statusEvent(t("Preparing the catalog for search by meaning; word search works meanwhile.")); } catch (e) {}
    }
  }).catch(() => { if (sending === mine) sending = ""; });
  meaning = null;
  askedQuery = null;
  searchGen++;
  orgGen++;
  cheapSeen = cheap;
}

function meaningCards(wordHits, keep) {
  if (!meaningLive() || !Array.isArray(wordHits)) return null;
  const byId = new Map();
  const list = cards || [];
  for (let i = 0; i < list.length; i++) {
    const m = list[i];
    if (m && m.id != null && !byId.has(m.id)) byId.set(m.id, m);
  }
  const seen = new Set();
  const tail = [];
  for (let i = 0; i < wordHits.length; i++) seen.add(wordHits[i].id);
  const order = hybridIds(wordHits.map(m => m.id), meaning.cards);
  for (let i = wordHits.length; i < order.length; i++) {
    const m = byId.get(order[i]);
    if (!m || seen.has(m.id)) continue;
    if (keep && !keep(m)) continue;
    seen.add(m.id);
    tail.push(m);
  }
  return wordHits.concat(tail);
}

/* Where the built-in model gave no candidates, the cards the organisation's model ordered beyond the word matches, in its
   order, after them; null where it named none. */
function orgCardsTail(wordHits, keep) {
  if (!eAiOn() || !orgLive() || searchAlnumLen(currentQuery()) < 3) return null;
  const byId = new Map();
  for (const m of cards || []) if (m && m.id != null && !byId.has(String(m.id))) byId.set(String(m.id), m);
  const seen = new Set(wordHits.map(m => String(m && m.id)));
  const tail = [];
  for (const id of orgOrder.cards) {
    const m = byId.get(id);
    if (!m || seen.has(id) || (keep && !keep(m))) continue;
    seen.add(id);
    tail.push(m);
  }
  return tail.length ? wordHits.concat(tail) : null;
}

/* The organisation's order moves word matches among themselves and the model's cards among themselves, so the line
   between the two still stands where it stood. */
function mixCards(wordHits, keep) {
  if (!Array.isArray(wordHits)) return null;
  const ids = orgOrder && orgOrder.cards;
  const idOf = m => String(m && m.id);
  const words = orgOrdered(wordHits, ids, idOf);
  const mixed = (builtinNone() && orgCardsTail(wordHits, keep)) || meaningCards(wordHits, keep);
  if (!mixed) return words;
  const tail = mixed.slice(wordHits.length);
  return (words || wordHits).concat(orgOrdered(tail, ids, idOf) || tail);
}

function mixIntentRows(rows) {
  /* Where the built-in model gave no candidates, the intents the organisation's model ordered stand in for its tail. */
  const fromOrg = builtinNone() && eAiOn() && orgLive() && orgOrder.intents.length > 0 && searchAlnumLen(currentQuery()) >= 3;
  if ((!meaningLive() && !fromOrg) || !Array.isArray(rows)) return null;
  const byIdx = new Map();
  const byId = new Map();
  for (let i = 0; i < rows.length; i++) {
    byIdx.set(rows[i].idx, rows[i]);
    if (!byId.has(rows[i].id)) byId.set(rows[i].id, rows[i]);
    if (fromOrg && !byId.has(String(rows[i].id))) byId.set(String(rows[i].id), rows[i]);
  }
  const hits = [];
  const seen = new Set();
  for (let i = 0; i < railOrder.length; i++) {
    const row = byIdx.get(railOrder[i]);
    if (!row || seen.has(row.id)) continue;
    hits.push(row);
    seen.add(row.id);
  }
  const restIds = fromOrg ? hybridIds(hits.map(r => String(r.id)), orgOrder.intents) : hybridIds(hits.map(r => r.id), meaning.intents);
  const tail = [];
  for (let i = hits.length; i < restIds.length; i++) {
    const row = byId.get(restIds[i]);
    if (!row || seen.has(row.id)) continue;
    seen.add(row.id);
    tail.push(row);
  }
  const meant = orgOrdered(tail, orgOrder && orgOrder.intents, r => String(r.id)) || tail;
  for (let i = 0; i < rows.length; i++) {
    if (seen.has(rows[i].id)) continue;
    seen.add(rows[i].id);
    meant.push(rows[i]);
  }
  return hits.concat(meant);
}

/* The box moved. The settle paints the word order, then asks. */
function noteSearchTyping() {
  const q = currentQuery();
  if (typed !== null && q !== typed) boxDirty = true;
  typed = q;
}
function searchOnSettle() {
  const q = currentQuery();
  if (!eAiOn()) { meaning = null; askedQuery = null; boxDirty = false; typed = q; return; }
  if (boxDirty) { meaning = null; askedQuery = null; boxDirty = false; orgGen++; }
  typed = q;
}

async function ask(q) {
  const gen = ++searchGen;
  const ticket = { gen, query: q };
  let ans = null;
  try {
    const h = eHost();
    if (h && typeof h.searchRank === "function") ans = await h.searchRank(q);
  } catch (e) { ans = null; }
  if (boxDirty) return;
  if (!acceptSearchAnswer(ticket, { gen: searchGen, query: currentQuery() })) return;
  if (!eAiOn()) return;
  if (!ans || !Array.isArray(ans.cards) || !Array.isArray(ans.intents)) {
    /* No answer yet (the catalog is still being prepared): forget the ask, so the same query is asked again,
       on the next keystroke or after SEARCH_RETRY_MS, rather than keeping word order until the query is edited. */
    /* Capped per query, so a worker that broke, or a catalog that never finishes, is not asked every five seconds for
       as long as the query sits in the box; the catalog's preparation (about two minutes here) fits well inside. */
    if (retryQuery !== q) { retryQuery = q; retryCount = 0; }
    if (++retryCount > SEARCH_RETRY_MAX) return; /* plant:search-retry-cap */
    if (askedQuery === q) askedQuery = null;
    setTimeout(() => { if (currentQuery() === q) scheduleSearchRank(); }, SEARCH_RETRY_MS);
    return;
  }
  meaning = { gen, query: q, cards: ans.cards, intents: ans.intents };
  try { hooks.render(); } catch (e) {}
  try { hooks.drawIntentRail(); } catch (e) {}
}

/* Word order is painted by the caller. This asks for the meaning order when the switch is on and the
   query is long enough, and does not ask again for a query already asked or already answered. */
function scheduleSearchRank() {
  if (!eAiOn() || !shellRanks()) return;
  noteCatalog();
  const q = currentQuery();
  if (searchAlnumLen(q) < 3) return;
  if (meaning && meaning.query === q && meaning.gen === searchGen) return;
  if (askedQuery === q) return;
  askedQuery = q;
  void ask(q);
}

function clearSearchMeaning() {
  meaning = null;
  askedQuery = null;
  boxDirty = false;
  searchGen++;
  orgGen++;
}

function armSearch() {
  try { eTellAi(); } catch (e) {}
  if (!eAiOn() || !shellRanks()) return;
  noteCatalog();
}

/* THE SHELL ASKS for the head of the list on screen, for the query still in the box only: the cards as shown, and the
   intents the model added after the matches, which the arrows do not walk. */
function searchShortlist(q) {
  if (!eAiOn() || q !== currentQuery() || boxDirty || searchAlnumLen(q) < 3) return null;
  const cardIds = [];
  const list = Array.isArray(shown) ? shown : [];
  for (let i = 0; i < list.length && cardIds.length < ORG_CARDS_MAX; i++) if (list[i] && list[i].id != null) cardIds.push(String(list[i].id));
  const intentIds = [];
  const hit = new Set();
  for (let i = 0; i < railOrder.length; i++) hit.add(String(intentIdAt(railOrder[i])));
  if (builtinNone()) {
    /* With no candidate from the built-in model, those that share any word of the query fill the shortlist, so the
       organisation's model is asked where the words alone match fewer than two. */
    const loose = looseCandidates(q);
    for (const id of loose.cards) if (cardIds.length < ORG_CARDS_MAX && cardIds.indexOf(id) < 0) cardIds.push(id);
    for (const id of loose.intents) if (intentIds.length < ORG_INTENTS_MAX && !hit.has(id) && intentIds.indexOf(id) < 0) intentIds.push(id);
  } else {
    for (let i = 0; i < meaning.intents.length && intentIds.length < ORG_INTENTS_MAX; i++) {
      const id = String(meaning.intents[i]);
      if (!hit.has(id) && intentIds.indexOf(id) < 0) intentIds.push(id);
    }
  }
  return { q, gen: orgGen, cards: cardIds, intents: intentIds };
}
/* The cards and the intents that share at least one word of `q` (three letters or more, by the search's own word rule),
   most shared letters first, then in catalog order. */
function looseCandidates(q) {
  const terms = cardSearchTerms(q).filter(term => searchAlnumLen(term) >= 3);
  const out = { cards: [], intents: [] };
  if (!terms.length) return out;
  const reach = words => terms.reduce((n, term) => n + (words.some(w => w.indexOf(term) > -1 || wordMatchesTerm(w, term)) ? term.length : 0), 0);
  const scored = [];
  const list = cards || [];
  for (let i = 0; i < list.length; i++) {
    const m = list[i];
    if (!m || m.id == null) continue;
    const n = reach(cardSearchIndex(m).allWords);
    if (n) scored.push({ id: String(m.id), n, i });
  }
  const byReach = (a, b) => b.n - a.n || a.i - b.i;
  out.cards = scored.sort(byReach).slice(0, ORG_CARDS_MAX).map(s => s.id);
  const intents = [];
  const count = intentCount();
  for (let i = 0; i < count; i++) {
    const words = [];
    for (const lang of CONTENT_LANGS) for (const f of ["topic", "clause"]) words.push(...splitWords(intentFieldAt(i, f, lang)));
    const n = reach(words);
    if (n) intents.push({ id: String(intentIdAt(i)), n, i });
  }
  out.intents = intents.sort(byReach).slice(0, ORG_INTENTS_MAX * 2).map(s => s.id);
  return out;
}
/* The organisation's order, taken once, while the query and the generation are the ones the shortlist was given for. */
function searchReorder(a) {
  const o = a || {};
  if (!eAiOn() || boxDirty || o.q !== currentQuery() || o.gen !== orgGen) return { ok: 0 };
  if (orgOrder && orgOrder.gen === orgGen && orgOrder.query === o.q) return { ok: 0 };
  orgOrder = { gen: orgGen, query: o.q, cards: (Array.isArray(o.cards) ? o.cards : []).map(String),
    intents: (Array.isArray(o.intents) ? o.intents : []).map(String) };
  try { hooks.render(); } catch (e) {}
  try { hooks.drawIntentRail(); } catch (e) {}
  return { ok: 1 };
}

export {
  searchAlnumLen,
  hybridIds,
  acceptSearchAnswer,
  searchPassages,
  mixCards,
  mixIntentRows,
  noteSearchTyping,
  searchOnSettle,
  scheduleSearchRank,
  clearSearchMeaning,
  armSearch,
  searchShortlist,
  searchReorder
};
