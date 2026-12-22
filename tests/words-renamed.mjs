/* THE OLD NOUNS STAY OUT OF WHAT A PERSON READS. A card is a reply and an intent is a scenario
 * ("odpowiedz" and "sytuacja" in Polish), and the relay is Etiuda's servers ("serwery"), so no shown
 * string of the built engine or of the shell says card, kart-/karc-, intent, intencj-, relay or
 * przekaźnik- unless ALLOW or SHELL_ALLOW names it with the reason it stays. Polish "wydanie" is a release of
 * the program only, never a revision of a catalog.
 *
 *     node tests/words-renamed.mjs [engine.html]
 *
 *   wr1 the built page is read: its Polish table and the text and attributes of its static markup
 *   wr2 no shown string of the page carries an old noun outside ALLOW
 *   wr3 every ALLOW entry is still a shown string with an old noun in it, so the list cannot outlive its reason
 *   wr4 every key a module hands to t(), tc() or counted() is in the Polish table, so a key renamed in
 *       the table and not at a call site, or the reverse, is caught by name
 *   wr5 no shown string of the shell carries an old noun outside SHELL_ALLOW: the prose literals of its
 *       scripts (dialogs, notifications, the tray, the sign-in pages, refusal reasons), the installer's
 *       strings, the policy templates, the licence and notice texts, and the sample catalog's notes
 *   wr6 every SHELL_ALLOW entry is still such a string with an old noun in it
 *   wr7 every refusal sentence of shell/relay/blob.cjs that carries an old noun has an entry, under its reason code, in the
 *       table the channel prints from (SAID_HERE), no entry carries one, and every entry names a reason of blob.cjs
 *
 * A one-word token (the channel kind "relay"), a hyphenated name, a path and a URL are code and pass.
 * A placeholder's code name ({CARDS}, {N}) is not read: it is replaced before anything is shown. {INTENT} is
 * read, so a string that shows the token's name where an agent reads it is caught. "karton" is a carton.
 *
 * What this leg does not read, and why:
 *   - wr4 reads literal keys only: a key built in a template literal or computed (t(x), t(a+b)) is not
 *     checked; i18n-scan reads the literals those sinks are handed.
 *   - in the shell's scripts, a literal of one word, and a hyphen- or underscore-joined token (an id, a
 *     class, a channel such as etiuda-card-share): neither is prose a person reads.
 *   - the sample catalog's titles, bodies, keywords, facts and scenarios: they are the catalog's own words,
 *     where card means a payment or gift card, and {INTENT} in a body is the token its author typed.
 *   - shell/caret.cs (a caret helper with no text) and the installer's animation data.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const PAGE = process.argv[2] ? path.resolve(process.argv[2]) : path.join(ROOT, "engine", "etiuda.html");
const SEP = "␟";
const OLD = /\b(?:cards?|kar(?:t(?!on)|c)[a-ząćęłńóśźż]*|intents?|intencj[a-ząćęłńóśźż]*|relays?|przeka[zź]ni[a-ząćęłńóśźż]*|wydani[a-ząćęłńóśźż]*)\b/i;

/* Each entry is a whole shown string (English key or Polish value) and why it keeps the word. */
const ALLOW = [
  ["W karcie {TAB} jest jeszcze dawny tekst", "karta is a tab here, not a reply"],
  ["Otwarte karty", "karta is a tab here, not a reply"],
  ["Wszystkie otwarte karty", "karta is a tab here, not a reply"],
  ["Kolejne kroki dotyczą rozmowy. Proszę kliknąć kartę rozmowy, aby przejść dalej.", "karta is a tab here, not a reply"],
  ["Biblioteka ma własną kartę, obok rozmów. Jest w niej cały katalog.", "karta is a tab here, not a reply"],
  ["Ustawienia też mają własną kartę. Nic tutaj nie zmienia odpowiedzi.", "karta is a tab here, not a reply"],
  ["Otworzy się we własnej karcie, a przewodnik przejdzie tam razem z nią.", "karta is a tab here, not a reply"],
  ["TYLKO W PAMIĘCI: zmiany zostają do zamknięcia tej karty przeglądarki", "karta is a browser tab here, not a reply"],
  ["Przeglądarka nie przyjmuje ich do pamięci, być może z braku miejsca, więc przetrwają tylko do zamknięcia tej karty.", "karta is a browser tab here, not a reply"],
  ["Identity card", "an icon's name in the category editor: the object, not a reply"],
  ["Payment card", "an icon's name in the category editor: the object, not a reply"],
  ["Karta płatnicza", "an icon's name in the category editor: the object, not a reply"],
  ["Karteczka", "an icon's name in the category editor: a note, not a reply"],
];

/* The shell's, each a whole string as its file holds it and why it keeps the word. */
const SIGNIN_TAB = "karta is the browser tab the sign-in page stands in, not a reply";
const FORMAT_KEY = "a format check's key line, read by whoever builds the shared file, not an agent";
const PAYMENT_CARD = "the sample shop's gift card";
const WIRE = "the Worker's own reply text: relay-unit replays frozen previous-release records that hold it word for word, so it moves with a Worker deploy";
const SHELL_ALLOW = [
  ["The relay serves a team only after a signed hello.", WIRE],
  ["That file is larger than the relay accepts.", WIRE],
  ["That desk already has as many items waiting as the relay holds.", WIRE],
  ["The team has reached the space the relay keeps.", WIRE],
  ["This signing key already holds as many teams as the relay allows.", WIRE],
  ["That many uploads in a minute is more than the relay accepts.", WIRE],
  ["The relay has no such blob.", WIRE],
  ["That team needs a valid grant, so the relay did not make it.", WIRE],
  ["This team's relay is waiting for its renewal, so that was not done.", WIRE],
  ["That grant was signed by a revoked key, so the relay did not take it.", WIRE],
  ["This desk's seat needs a current certificate, so the relay did not open a session.", WIRE],
  ["Ten komputer ma już miejsce w licencji. Etiuda Desk sama przechodzi dalej; tę kartę można zamknąć.", SIGNIN_TAB],
  ["Etiuda Desk pokazuje, dlaczego i co dalej. Tę kartę można zamknąć.", SIGNIN_TAB],
  ["Etiuda Desk je dokończy i pokaże wynik. Tę kartę można zamknąć.", SIGNIN_TAB],
  ["Etiuda Desk pokazuje, dlaczego. Tę kartę można zamknąć.", SIGNIN_TAB],
  ["Może to zmienić jej dział IT. Tymczasem w Etiudzie Desk można użyć innego konta; tę kartę można zamknąć.", SIGNIN_TAB],
  ["Nic się nie zmieniło. Tę kartę można zamknąć; z logowaniem można poczekać do dogodnej chwili.", SIGNIN_TAB],
  ["To karta wcześniejszego logowania", SIGNIN_TAB],
  ["Nie została użyta i nic się nie zmieniło. Tę kartę można zamknąć.", SIGNIN_TAB],
  ["card: the recipient's box is 64 lower-case hex characters", FORMAT_KEY],
  ["card: a team id is t- and 16 lower-case hex characters", FORMAT_KEY],
  ["card: a desk id is k- and 16 lower-case hex characters", FORMAT_KEY],
  ["card: a card is sealed as its text", FORMAT_KEY],
  ["card: a card is at most 64 KB to share, this one is ", FORMAT_KEY],
  ["Promise nothing beyond the answer: extending a card is the studio's decision.", PAYMENT_CARD],
  ["Poza odpowiedzią niczego nie obiecujemy: o przedłużeniu karty decyduje pracownia.", PAYMENT_CARD],
  ["The studio decides each expired card: send Asking the studio first, and Extended once it agrees.", PAYMENT_CARD],
  ["O każdej karcie po terminie decyduje pracownia: najpierw wariant Pytanie do pracowni, a po zgodzie Przedłużona.", PAYMENT_CARD],
];

/* A prefix, with the file that carries it: an error thrown to the calling code, which names its module. */
const SHELL_ALLOW_PREFIX = [["relay blob: ", "shell/relay/blob.cjs", "a TypeError for a caller's misuse, labelled by the module's own name"]];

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
check(hits.length === 0, "wr2 no shown string of the page says card, kart-, karc-, intent, intencj-, relay, przekaźnik- or wydanie outside its allowlist: "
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

/* The shell's shown strings. Script literals are read outside comments, a template's ${} as a gap; prose
   means two words of letters. Hyphen- and underscore-joined tokens are ids and are cut before the test. */
function literals(src) {
  const out = [];
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (c === "/" && src[i + 1] === "/") { while (i < src.length && src[i] !== "\n") i++; continue; }
    if (c === "/" && src[i + 1] === "*") { const e = src.indexOf("*/", i + 2); i = e < 0 ? src.length : e + 1; continue; }
    if (c !== '"' && c !== "'" && c !== "`") continue;
    let j = i + 1, raw = "", depth = 0;
    while (j < src.length && (src[j] !== c || depth) && (c === "`" || src[j] !== "\n")) {
      if (c === "`" && src[j] === "$" && src[j + 1] === "{") { depth++; raw += " "; j += 2; continue; }
      if (depth) { if (src[j] === "}") depth--; j++; continue; }
      raw += src[j] === "\\" ? src[j] + src[j + 1] : src[j]; j += src[j] === "\\" ? 2 : 1;
    }
    out.push({ s: unescape(raw), line: src.slice(0, i).split("\n").length });
    i = j;
  }
  return out;
}
const PROSE = /[A-Za-zÀ-ž]{2,}\s+[A-Za-zÀ-ž]{2,}/;
const unjoined = s => bare(s).replace(/[\wÀ-ž]*[-_][\wÀ-ž-]*/g, " ");
const shellShown = [];
const rel = f => path.relative(ROOT, f).replace(/\\/g, "/");
(function walk(d) {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const f = path.join(d, e.name);
    if (e.isDirectory()) { if (e.name !== "node_modules") walk(f); continue; }
    const text = () => fs.readFileSync(f, "utf8");
    if (/\.(?:c?js|mjs)$/.test(e.name)) {
      for (const { s, line } of literals(text())) if (PROSE.test(s)) shellShown.push({ s, at: rel(f) + ":" + line });
    } else if (/\.nsh$/.test(e.name)) {
      text().split("\n").forEach((l, i) => {
        if (/^\s*[;#]/.test(l)) return;
        for (const m of l.matchAll(/"([^"]*)"|`([^`]*)`/g)) shellShown.push({ s: m[1] ?? m[2], at: rel(f) + ":" + (i + 1) });
      });
    } else if (/\.adml$/.test(e.name)) {
      for (const m of text().matchAll(/<string id="([^"]+)">([\s\S]*?)<\/string>/g)) shellShown.push({ s: m[2], at: rel(f) + "#" + m[1] });
    } else if (/\.txt$/.test(e.name)) {
      text().split("\n").forEach((l, i) => { if (l.trim()) shellShown.push({ s: l.trim(), at: rel(f) + ":" + (i + 1) }); });
    } else if (e.name === "sample-catalog.ec") {
      const cat = JSON.parse(text());
      (cat.cards || []).forEach((c, i) => {
        for (const [lang, s] of Object.entries((c && c.note) || {})) shellShown.push({ s, at: rel(f) + "#cards[" + i + "].note." + lang });
      });
    }
  }
})(path.join(ROOT, "shell"));
const shellAllowed = new Map(SHELL_ALLOW);
const prefixed = x => SHELL_ALLOW_PREFIX.some(([pre, file]) => x.s.startsWith(pre) && x.at.startsWith(file + ":"));
const shellHits = shellShown.filter(x => OLD.test(unjoined(x.s)) && !shellAllowed.has(x.s) && !prefixed(x));
check(shellShown.length > 1000 && shellHits.length === 0, "wr5 no shown string of the shell says card, kart-, karc-, intent, intencj-, relay, przekaźnik- or wydanie outside its allowlist: "
  + (shellHits.length ? shellHits.length + " do:\n      " + shellHits.map(x => x.at + " " + JSON.stringify(x.s.slice(0, 120))).join("\n      ")
    : "none of " + shellShown.length));
const shellStale = SHELL_ALLOW.filter(([s]) => !shellShown.some(x => x.s === s && OLD.test(unjoined(s))))
  .concat(SHELL_ALLOW_PREFIX.filter(([pre, file]) => !shellShown.some(x => x.s.startsWith(pre) && x.at.startsWith(file + ":") && OLD.test(unjoined(x.s)))).map(([pre]) => [pre]));
check(shellStale.length === 0, "wr6 every shell allowlist entry still names a shown string that carries an old noun: "
  + (shellStale.length ? shellStale.map(([s]) => JSON.stringify(s.slice(0, 80))).join(", ") : SHELL_ALLOW.length + SHELL_ALLOW_PREFIX.length + " of " + (SHELL_ALLOW.length + SHELL_ALLOW_PREFIX.length)));

/* The Worker's refusal sentences stay as they are; what the desk prints goes through channel.cjs' table. */
const nodeRequire = createRequire(import.meta.url);
const REASONS = nodeRequire(path.join(ROOT, "shell", "relay", "blob.cjs")).REASONS;
const SAID_HERE = nodeRequire(path.join(ROOT, "shell", "relay", "channel.cjs")).SAID_HERE || {};
const worded = Object.keys(REASONS).filter(k => OLD.test(REASONS[k]));
const uncovered = worded.filter(k => typeof SAID_HERE[k] !== "string");
const holding = Object.keys(SAID_HERE).filter(k => OLD.test(SAID_HERE[k]));
const orphan = Object.keys(SAID_HERE).filter(k => !Object.prototype.hasOwnProperty.call(REASONS, k));
check(worded.length > 0 && uncovered.length === 0 && holding.length === 0 && orphan.length === 0,
  "wr7 every refusal sentence with an old noun has a printed form that has none: " + worded.length + " sentence(s), "
  + (uncovered.length ? "no entry for " + uncovered.join(", ") + "; " : "") + (holding.length ? "still holding it: " + holding.join(", ") + "; " : "")
  + (orphan.length ? "no such reason: " + orphan.join(", ") + "; " : "") + Object.keys(SAID_HERE).length + " entries");

process.stdout.write("#counts checks=" + asserted + " failures=" + failed + " shown=" + shown.size + " allowed=" + ALLOW.length
  + " shellShown=" + shellShown.length + " shellAllowed=" + SHELL_ALLOW.length + "\n");
console.log(failed ? "RESULT: FAIL " + failed + " failed" : "RESULT: ok " + asserted + " check(s)");
process.exit(failed ? 1 : 0);
