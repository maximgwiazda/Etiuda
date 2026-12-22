/* The oracle. A conversion nobody can check is a conversion nobody should run over the only
   copy of somebody's content, so every conversion goes forward and back and the two format 1
   files are compared.
   NOTHING HERE EVER PRINTS A VALUE. A path is structure and a count is arithmetic; the values
   on both sides are a catalog's own words, and this output is read into a record. */

import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { CARD_MAP, REQUEST_MAP, toV2 } from "./v1-to-v2.mjs";
import { toV1 } from "./v2-to-v1.mjs";
import { idOk } from "./format.mjs";

function blocksNorm(text) {
  return String(text == null ? "" : text).split(/\n\s*\n/).map(s => s.trim()).filter(Boolean).join("\n\n");
}
function absent(v) {
  if (v == null || v === "") return true;
  if (Array.isArray(v)) return !v.length;
  /* An empty map is absent too. The way back writes icons, colors, roles and intents whether or
     not the catalog had any, and a catalog that never had one should not read as having lost
     it. A map that LOSES its entries is still caught, as the empty side of a full one. */
  return typeof v === "object" && !Object.keys(v).length;
}

/* Missing and empty are one state: format 1 exports write "" where a translation is absent
   and omit the key elsewhere, so treating them apart would report the exporter's habit as a
   loss. */
function walk(a, b, path, out) {
  if (absent(a) && absent(b)) return;
  if (absent(a) !== absent(b)) { out.push({ path, kind: absent(a) ? "only-after" : "only-before" }); return; }
  const ta = Array.isArray(a) ? "array" : typeof a;
  const tb = Array.isArray(b) ? "array" : typeof b;
  /* A format 1 flag is written `1` by the engine's exporter and `true` by a hand-edited file,
     and its own reader accepts 1, true, "1" and "true" alike. So a flag is compared by what it
     means; 0 is not caught by this, because absent() has already let it through as a value. */
  if ((ta === "boolean" || tb === "boolean") && ta !== tb) {
    if (!a !== !b) out.push({ path, kind: "value" });
    return;
  }
  if (ta !== tb) { out.push({ path, kind: "type" }); return; }
  if (ta === "array") {
    if (a.length !== b.length) { out.push({ path: path + ".length", kind: "value" }); }
    for (let i = 0; i < Math.max(a.length, b.length); i++) walk(a[i], b[i], path + "[" + i + "]", out);
    return;
  }
  if (ta === "object") {
    const keys = new Set([...Object.keys(a || {}), ...Object.keys(b || {})]);
    for (const k of [...keys].sort()) walk(a[k], b[k], path ? path + "." + k : k, out);
    return;
  }
  if (String(a) !== String(b)) out.push({ path, kind: "value" });
}

/* The preposition's losses, named once: the audit counts each by this name and the legs read it back. */
const SCENARIO_LOSS = {
  english: "{Z} dropped from a body that is not Polish: format 2 has no {Z}, and an English z is not a preposition the desk agrees",
  away: "{Z} not directly before {INTENT} came back as a plain z",
  hand: "a z or ze written before {INTENT}, a capital included, came back as {Z}, which format 1 writes lower case",
  nominative: "missing clause written from the nominative",
};

/* The header fields format 1's exporter writes and format 2 has no home for, named once so the legs read each count back. */
const EXPORT_LOSS = {
  name: "name dropped, a format 2 catalog is named by its file",
  exported: "exported dropped, format 2 records no time of export",
};

/* The two card marks format 2 no longer has. */
const MARK_LOSS = "allIntents and intentTop dropped, format 2 has neither";

/* What the way back does to a body's preposition that format 1 cannot carry, each by its loss: a body
   that differs is declared only where these, and nothing else, turn it into what came back. */
function prepositionLosses(was, now, code) {
  const steps = code === "pl"
    ? [["away", /\{Z\}(?![^\S\r\n]*\{INTENT[:}])/g, "z"], ["hand", /(?<![\p{L}\p{M}\p{N}_{\p{Pd}])[zZ][eE]?(?=[^\S\r\n]*\{INTENT[:}])/gu, "{Z}"]]
    : [["english", /\{Z\}[^\S\r\n]*/g, ""]];
  const counts = {};
  let text = was;
  for (const [kind, re, to] of steps) text = text.replace(re, () => { counts[kind] = (counts[kind] || 0) + 1; return to; });
  return text === now && text !== was ? counts : null;
}

function v1ClauseBorrowed(before, after, code) {
  const prior = before.intents || {}, key = REQUEST_MAP.clause[code];
  const clauses = prior[key] || [], topics = prior[REQUEST_MAP.topic[code]] || [];
  const written = (after.intents || {})[key] || [];
  const own = i => String(clauses[i] || "");
  return written.length >= clauses.length && written.some((v, i) => v && !own(i).trim())
    && written.every((v, i) => v === (own(i).trim() ? own(i) : String(topics[i] || "").trim()));
}

/* Each loss here is the format's own decision rather than a fault, and each is counted so that
   another cannot hide among them. */
function classify(diffs, before, after) {
  const declared = { "intents.cat dropped, it decided nothing after 1.6.0": 0,
                     "card id assigned at conversion, the file carried none it could keep": 0,
                     "version label not a date, so it did not travel into date": 0,
                     "commentLang defaulted to en, which the file did not name": 0,
                     "block whitespace inside a body with alternatives": 0,
                     "roles.always came back in the shelf order, same members": 0,
                     "roles.opener dropped, that role no longer exists": 0,
                     [EXPORT_LOSS.name]: 0, [EXPORT_LOSS.exported]: 0,
                     [SCENARIO_LOSS.english]: 0, [SCENARIO_LOSS.away]: 0, [SCENARIO_LOSS.hand]: 0,
                     [SCENARIO_LOSS.nominative]: 0, [MARK_LOSS]: 0 };
  const unexpected = [];
  /* `always` is a set the engine resolves against the categories that exist, so the order it
     is written in decides nothing. Declared only where the MEMBERS are the same: a lost role
     must still be a failure. */
  const setSame = (x, y) => JSON.stringify((x || []).map(String).sort()) === JSON.stringify((y || []).map(String).sort());
  const rolesSetSame = setSame((before.roles || {}).always, (after.roles || {}).always);
  for (const d of diffs) {
    if (d.path === "name" && d.kind === "only-before") {
      declared[EXPORT_LOSS.name]++;
      continue;
    }
    if (d.path === "exported" && d.kind === "only-before") { declared[EXPORT_LOSS.exported]++; continue; } /* plant:roundtrip-exported */
    if (/^roles\.opener(\[|\.|$)/.test(d.path)) {
      declared["roles.opener dropped, that role no longer exists"]++;
      continue;
    }
    if (/^roles\.always(\[|\.|$)/.test(d.path) && rolesSetSame) {
      declared["roles.always came back in the shelf order, same members"]++;
      continue;
    }
    if (/^intents\.cat(\[|$)/.test(d.path) || d.path === "intents.cat.length") {
      declared["intents.cat dropped, it decided nothing after 1.6.0"]++;
      continue;
    }
    const clause = d.path.match(/^intents\.(en|pl)(?:\[\d+\]|\.length)?$/);
    if (clause && v1ClauseBorrowed(before, after, clause[1])) { declared[SCENARIO_LOSS.nominative]++; continue; } /* plant:roundtrip-scenario-clause */
    const card = d.path.match(/^cards\[(\d+)\]\.(\w+)$/);
    if (card && (card[2] === "allIntents" || card[2] === "intentTop") && d.kind === "only-before") { declared[MARK_LOSS]++; continue; }
    /* An id format 2 can carry must come back exactly as it went, so only the FIRST minting is
       a declared loss: a file with no id, or one shaped in a way format 2 cannot hold, had no
       identity here to keep. A legal id that moved is a fault and falls through to unexpected. */
    if (card && card[2] === "id") {
      const was = String(((before.cards || [])[+card[1]] || {}).id || "").trim();
      if (!idOk(was)) { declared["card id assigned at conversion, the file carried none it could keep"]++; continue; }
    }
    if (card) {
      const [, index, key] = card;
      const code = ["en", "pl"].find(l => Object.values(CARD_MAP).some(fields => fields[l] === key));
      const was = String(((before.cards || [])[index] || {})[key] || "");
      const now = String(((after.cards || [])[index] || {})[key] || "");
      const losses = code ? prepositionLosses(was, now, code) : null;
      if (losses) { for (const [kind, n] of Object.entries(losses)) declared[SCENARIO_LOSS[kind]] += n; continue; } /* plant:roundtrip-scenario-preposition */
    }
    if (card && (card[2] === "en" || card[2] === "pl")) {
      const i = +card[1];
      const was = (before.cards || [])[i] || {};
      const now = (after.cards || [])[i] || {};
      if (blocksNorm(was[card[2]]) === blocksNorm(now[card[2]])) {
        declared["block whitespace inside a body with alternatives"]++;
        continue;
      }
    }
    /* The one thing the way back ADDS. Format 1 had no such field and its comment fields were
       English either way, so the default is what the file meant; any other value would be a
       value this converter invented, and falls through to unexpected. */
    if (d.path === "commentLang" && d.kind === "only-after" && String(after.commentLang) === "en") {
      declared["commentLang defaulted to en, which the file did not name"]++;
      continue;
    }
    if (d.path === "version" && !/^\d{4}-\d{2}-\d{2}/.test(String(before.version || ""))) {
      declared["version label not a date, so it did not travel into date"]++;
      continue;
    }
    unexpected.push(d);
  }
  return { declared, unexpected };
}

function roundTrip(v1, opts) {
  const fwd = toV2(v1, opts || {});
  const back = toV1(fwd.catalog);
  const diffs = [];
  walk(v1, back.catalog, "", diffs);
  const verdict = classify(diffs, v1, back.catalog);
  return { v2: fwd.catalog, back: back.catalog, problems: fwd.problems.concat(back.problems),
           diffs, declared: verdict.declared, unexpected: verdict.unexpected };
}

function scenarioRoundTripChecks(up = toV2, down = toV1, audit = roundTrip, judge = classify) {
  const one = { format: 1, kind: "playbook-catalog", categories: { floor: "Floor" },
    intents: { en: ["a lamp"], topic: ["Lamp"], topicPl: ["Lamp"] },
    cards: [{ c: "floor", t: "Light", en: "{INTENT} {TOPIC}", pl: "{Z}{INTENT}", intents: [0] }] };
  const { catalog: two, problems: upProblems } = up(one, { id: "roundtrip-test" });
  const { catalog: back, problems: downProblems } = down(two);
  const nominate = structuredClone(two);
  delete nominate.tags.find(t => t.kind === "request").clause;
  nominate.cards[0].body.pl = "Ze\t{SCENARIO_INSTRUMENTAL}";
  const { catalog: oldNom, problems: oldProblems } = down(nominate);
  const { catalog: newNom, problems: newProblems } = up(oldNom, { id: "roundtrip-test" });
  const row = newNom.tags.find(t => t.kind === "request");
  const { unexpected, problems, declared } = audit(one, { id: "roundtrip-test" });
  /* Format 2 has no {Z}, and an English z is not a preposition the desk agrees, so an English body carries none across. */
  const english = { format: 1, kind: "playbook-catalog", categories: { floor: "Floor" },
    intents: { en: ["emailing us"], pl: ["mailem"] },
    cards: [{ c: "floor", t: "Mail", en: "Re: {Z} {INTENT}, {Z}{INTENT}.", pl: "Dot. {Z} {INTENT}.", intents: [0] }] };
  const { catalog: enTwo } = up(english, { id: "roundtrip-test" });
  const enAudit = audit(english, { id: "roundtrip-test" });
  const written = structuredClone(enTwo);
  written.cards[0].body.en = "Ask z {SCENARIO_INSTRUMENTAL} and Ze {SCENARIO_INSTRUMENTAL}.";
  const { catalog: enBack } = down(written);
  const bodies = pl => ({ format: 1, kind: "playbook-catalog", categories: { floor: "Floor" },
    intents: { en: ["changing"], pl: ["zmianą"] }, cards: pl.map((b, i) => ({ c: "floor", t: "T" + i, en: "x", pl: b, intents: [0] })) });
  const exact = audit(bodies(["Dot. {Z}{INTENT}.", "Dot. {Z}\t{INTENT}.", "Dot. {Z} {INTENT:a|b|c}.", "Dot. {Z} {INTENT}."]), { id: "roundtrip-test" });
  const hand = audit(bodies(["Z {INTENT} pomogę.", "ze {INTENT}"]), { id: "roundtrip-test" });
  const away = audit(bodies(["{Z} x {INTENT}"]), { id: "roundtrip-test" });
  const capital = structuredClone(two);
  capital.cards[0].body.pl = "Ze {SCENARIO_INSTRUMENTAL} pomogę.";
  const capitalBack = up(down(capital).catalog, { id: "roundtrip-test" }).catalog.cards[0].body.pl;
  const spacing = judge([{ path: "cards[0].pl", kind: "value" }], { cards: [{ pl: "Dot. {Z}{INTENT}." }] }, { cards: [{ pl: "Dot. {Z} {INTENT}." }] });
  /* The format 1 exporter always writes the name and the time it ran; a real export converts, each dropped field named and counted. */
  const exported = audit({ ...one, name: "Lamp Shop", exported: "2026-12-01T00:00:00.000Z" }, { id: "roundtrip-test" });
  return [
    ["format 1 to 2 renames both tokens and writes the preposition, its spacing kept", !upProblems.length
      && two.cards[0].body.en === "{SCENARIO_INSTRUMENTAL} {SCENARIO_NOMINATIVE}"
      && two.cards[0].body.pl === "z{SCENARIO_INSTRUMENTAL}"],
    ["format 2 to 1 restores both tokens and {Z}, its spacing kept", !downProblems.length
      && back.cards[0].en === one.cards[0].en && back.cards[0].pl === "{Z}{INTENT}"
      && oldNom.cards[0].pl === "{Z}\t{INTENT}"],
    ["a nominative-only scenario writes the format 1 clause and comes back in both forms, declared",
      !oldProblems.length && !newProblems.length && oldNom.intents.en?.[0] === "Lamp"
      && row?.clause?.en === "Lamp" && row?.topic?.en === "Lamp"],
    ["the format 1 audit names the nominative written into the Polish clause, and nothing unexpected",
      !problems.length && !unexpected.length && declared[SCENARIO_LOSS.nominative] === 1],
    ["format 1 to 2 drops {Z} from an English body and writes z only in Polish, the audit counting both drops",
      enTwo.cards[0].body.en === "Re: {SCENARIO_INSTRUMENTAL}, {SCENARIO_INSTRUMENTAL}."
      && enTwo.cards[0].body.pl === "Dot. z {SCENARIO_INSTRUMENTAL}."
      && !enAudit.problems.length && !enAudit.unexpected.length && enAudit.declared[SCENARIO_LOSS.english] === 2],
    ["format 2 to 1 leaves a z written in an English body as written, and {Z} only in Polish",
      enBack.cards[0].en === "Ask z {INTENT} and Ze {INTENT}." && enBack.cards[0].pl === "Dot. {Z} {INTENT}."],
    ["the glued, tab, inline and plain {Z} come back from format 2 exactly",
      !exact.problems.length && !exact.unexpected.length && !exact.diffs.some(d => /^cards\[\d+\]\.(en|pl)$/.test(d.path))],
    ["a z or ze written before {INTENT}, a capital included, comes back as {Z}, declared and counted",
      !hand.problems.length && !hand.unexpected.length && hand.declared[SCENARIO_LOSS.hand] === 2],
    ["a {Z} not directly before {INTENT} comes back as a plain z, declared and counted",
      !away.problems.length && !away.unexpected.length && away.declared[SCENARIO_LOSS.away] === 1],
    ["a capital Ze written in format 2 comes back lower case through format 1", capitalBack === "z {SCENARIO_INSTRUMENTAL} pomogę."],
    ["any other difference in a body is unexpected, a changed space included", spacing.unexpected.length === 1],
    ["a format 1 export, its name and its time written, converts, the audit naming each dropped field once and nothing unexpected",
      !exported.problems.length && !exported.unexpected.length && exported.declared[EXPORT_LOSS.exported] === 1
      && exported.declared[EXPORT_LOSS.name] === 1],
  ];
}

if (process.argv[1] && import.meta.url.startsWith("file:") && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const checks = scenarioRoundTripChecks();
  const passed = checks.filter(([,ok]) => ok).length;
  for (const [label, ok] of checks) console.log("  " + (ok ? "ok   " : "FAIL ") + label);
  console.log("  " + passed + "/" + checks.length + " checks passed");
  process.exitCode = Number(passed !== checks.length);
}

export { roundTrip, walk, classify, blocksNorm, scenarioRoundTripChecks, SCENARIO_LOSS, EXPORT_LOSS, MARK_LOSS };
