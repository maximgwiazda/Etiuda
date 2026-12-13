/* THE OLD NOUNS STAY OUT OF WHAT A PERSON READS. A card is a reply and an intent is a scenario
 * ("odpowiedz" and "sytuacja" in Polish), so no shown string of the built engine says card, kart-,
 * intent or intencj- unless ALLOW below names it with the reason it stays.
 *
 *     node tests/words-renamed.mjs [engine.html]
 *
 *   wr1 the built page is read: its Polish table and the text and attributes of its static markup
 *   wr2 no shown string carries an old noun outside ALLOW
 *   wr3 every ALLOW entry is still a shown string with an old noun in it, so the list cannot outlive its reason
 *   wr4 every key a module hands to t(), tc() or counted() is in the Polish table, so a key renamed in
 *       the table and not at a call site, or the reverse, is caught by name
 *
 * A placeholder's code name ({CARDS}, {N}) is not read: it is replaced before anything is shown. {INTENT} is
 * read, because those strings show it as the token a person types.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const PAGE = process.argv[2] ? path.resolve(process.argv[2]) : path.join(ROOT, "engine", "etiuda.html");
const SEP = "␟";
const OLD = /\b(?:cards?|kart[a-ząćęłńóśźż]*|intents?|intencj[a-ząćęłńóśźż]*)\b/i;

/* Each entry is a whole shown string (English key or Polish value) and why it keeps the word. */
const ALLOW = [
  ["TYLKO W PAMIĘCI: zmiany zostają do zamknięcia tej karty przeglądarki", "karta is a browser tab here, not a reply"],
  ["Przeglądarka nie przyjmuje ich do pamięci, być może z braku miejsca, więc przetrwają tylko do zamknięcia tej karty.", "karta is a browser tab here, not a reply"],
  /* The token's own name, as typed into a reply; it is renamed with the token, and these entries go then. */
  ["{INTENT} cleared", "the token's name"],
  ["Wyczyszczono {INTENT}", "the token's name"],
  ["Set {INTENT}", "the token's name"],
  ["Ustaw {INTENT}", "the token's name"],
  ["Write a new clause for {INTENT}", "the token's name"],
  ["Napisz nową frazę dla {INTENT}", "the token's name"],
  ["Hide the scenario panel; its chips then appear on the first reply that uses {INTENT}", "the token's name"],
  ["Ukryj panel sytuacji; przyciski sytuacji pojawią się wtedy na pierwszej odpowiedzi, która używa {INTENT}", "the token's name"],
];

let failed = 0, asserted = 0;
const check = (ok, what) => { asserted++; if (!ok) failed++; console.log((ok ? "  ok   " : "  FAIL ") + what); };

const html = fs.readFileSync(PAGE, "utf8");
/* The table as the bundler printed it: one "key": "value" pair a line between its head and its close. */
function table(src) {
  const head = /UI_STRINGS\.pl\s*=\s*\{/.exec(src);
  if (!head) return null;
  const close = /\n\s*\};/.exec(src.slice(head.index));
  if (!close) return null;
  const body = src.slice(head.index + head[0].length, head.index + close.index);
  const out = new Map();
  const pair = /^\s*("(?:[^"\\]|\\.)*")\s*:\s*("(?:[^"\\]|\\.)*")/;
  for (const line of body.split("\n")) {
    const m = pair.exec(line);
    if (m) out.set(JSON.parse(m[1].replace(/\\'/g, "'")), JSON.parse(m[2].replace(/\\'/g, "'")));
  }
  return out;
}
/* Static markup: the page with its scripts and styles cut, text runs and the three attributes a person reads. */
function markup(src) {
  const cut = src.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, "").replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, "").replace(/<!--[\s\S]*?-->/g, "");
  const out = [];
  cut.replace(/>([^<>]+)</g, (m, x) => { if (x.trim()) out.push(x.trim()); return m; });
  cut.replace(/\b(?:title|aria-label|placeholder)="([^"]*)"/g, (m, x) => { if (x.trim()) out.push(x.trim()); return m; });
  return out.map(s => s.split("&amp;").join("&"));
}

const tab = table(html);
const marks = markup(html);
check(!!tab && tab.size > 1000 && marks.length > 50,
  "wr1 the built page is read: " + (tab ? tab.size : 0) + " table pair(s), " + marks.length + " markup string(s), from " + path.relative(ROOT, PAGE));

const shown = new Set(marks);
if (tab) for (const [k, v] of tab) { shown.add(k.slice(k.lastIndexOf(SEP) + 1)); shown.add(v); }
const bare = s => s.replace(/\{(?!INTENT\})[A-Z_0-9]+(?::[^}]*)?\}/g, " ");
const allowed = new Map(ALLOW);
const hits = [...shown].filter(s => OLD.test(bare(s)) && !allowed.has(s));
check(hits.length === 0, "wr2 no shown string says card, kart-, intent or intencj- outside the allowlist: "
  + (hits.length ? hits.length + " do:\n      " + hits.map(s => JSON.stringify(s.slice(0, 140))).join("\n      ") : "none of " + shown.size));
const stale = ALLOW.filter(([s]) => !shown.has(s) || !OLD.test(bare(s)));
check(stale.length === 0, "wr3 every allowlist entry still names a shown string that carries an old noun: "
  + (stale.length ? stale.map(([s]) => JSON.stringify(s.slice(0, 80))).join(", ") : ALLOW.length + " of " + ALLOW.length));

/* The source's call sites, with the table cut out: every literal a t() call shows (both arms of a
   ternary included), tc()'s English and counted()'s two forms. A literal compared is a test, not a key. */
const srcFiles = [path.join(ROOT, "src", "template.html"), path.join(ROOT, "src", "main.js")]
  .concat(fs.readdirSync(path.join(ROOT, "src", "modules")).filter(f => f.endsWith(".js")).map(f => path.join(ROOT, "src", "modules", f)));
const srcTab = table(fs.readFileSync(path.join(ROOT, "src", "modules", "ui-lang.js"), "utf8"));
const unescape = r => r.replace(/\\(u[0-9a-fA-F]{4}|x[0-9a-fA-F]{2}|[\s\S])/g, (m, e) =>
  e[0] === "u" || e[0] === "x" ? String.fromCharCode(parseInt(e.slice(1), 16)) : e === "n" ? "\n" : e === "t" ? "\t" : e);
function sinkKeys(src) {
  const out = [], stack = [];
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (c === "/" && src[i + 1] === "/") { while (i < src.length && src[i] !== "\n") i++; continue; }
    if (c === "/" && src[i + 1] === "*") { const e = src.indexOf("*/", i + 2); i = e < 0 ? src.length : e + 1; continue; }
    if (c === "`") { let j = i + 1; while (j < src.length && src[j] !== "`") j += src[j] === "\\" ? 2 : 1; i = j; continue; }
    if (c === "(") {
      let j = i - 1; while (j >= 0 && /\s/.test(src[j])) j--;
      let name = ""; while (j >= 0 && /[\w$.]/.test(src[j])) name = src[j--] + name;
      stack.push({ name, arg: 0 });
      continue;
    }
    if (c === ")") { stack.pop(); continue; }
    if (c === "," && stack.length) { stack[stack.length - 1].arg++; continue; }
    if (c === '"' || c === "'") {
      let j = i + 1, raw = "";
      while (j < src.length && src[j] !== c && src[j] !== "\n") { raw += src[j] === "\\" ? src[j] + src[j + 1] : src[j]; j += src[j] === "\\" ? 2 : 1; }
      if (src[j] !== c) continue;
      const top = stack[stack.length - 1];
      let k = i - 1; while (k >= 0 && /\s/.test(src[k])) k--;
      let n = j + 1; while (n < src.length && /\s/.test(src[n])) n++;
      const compared = (src[k] === "=" && /[=!]/.test(src[k - 1])) || (/[=!]/.test(src[n]) && src[n + 1] === "=");
      if (top && !compared) {
        const key = unescape(raw);
        if (top.name === "t" && top.arg === 0) out.push(key);
        else if (top.name === "tc" && top.arg === 1) out.push(key);
        else if (top.name === "counted" && top.arg === 1) out.push(key);
        else if (top.name === "counted" && top.arg === 2) out.push(key, "few" + SEP + key, "many" + SEP + key);
      }
      i = j;
    }
  }
  return out;
}
const unknown = [];
let named = 0;
for (const f of srcFiles) {
  let s = fs.readFileSync(f, "utf8");
  const h = /UI_STRINGS\.pl\s*=\s*\{/.exec(s);
  if (h) s = s.slice(0, h.index) + s.slice(h.index + /\n\s*\};/.exec(s.slice(h.index)).index);
  for (const key of sinkKeys(s)) {
    if (/^[\s\d.,:;·|/-]*$/.test(key)) continue;            // a numeral is shown as it is, as i18n-scan reads it
    named++;
    if (srcTab && !srcTab.has(key)) unknown.push(path.relative(ROOT, f).replace(/\\/g, "/") + ": " + JSON.stringify(key.slice(0, 100)));
  }
}
check(!!srcTab && named > 500 && unknown.length === 0, "wr4 every key a call site names is in the Polish table: "
  + (unknown.length ? unknown.length + " not:\n      " + unknown.join("\n      ") : named + " call-site key(s) read, all present"));

process.stdout.write("#counts checks=" + asserted + " failures=" + failed + " shown=" + shown.size + " allowed=" + ALLOW.length + "\n");
console.log(failed ? "RESULT: FAIL " + failed + " failed" : "RESULT: ok " + asserted + " check(s)");
process.exit(failed ? 1 : 0);
