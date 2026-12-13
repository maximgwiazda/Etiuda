/* A CONFIRMATION BUBBLE'S ACTION NEVER REPEATS THE CONTROL IT HANGS FROM.
 *
 *     node tests/bubble-action-labels.mjs        exit code is the number of failed checks
 *
 * A control that ends in an ellipsis ("Load catalog file…") opens something further, and the bubble
 * it raises answers with "Confirm", never with the opener's own words. Read from the source, so a
 * bubble built later is held to it too: every button's label in a module that hangs or places a
 * bubble is set against every ellipsis-ended button label in src/modules, with the ellipsis
 * ignored, in English and in the Polish the table gives. A label is any dictionary key written
 * between `<button` and `</button>`, so a ternary chain of labels is read arm by arm.
 *
 * BLIND SPOT: an opener whose label has no ellipsis is not seen, and the engine has no do- act
 * pairing to fall back on. The review of the bubble that adds one is what checks it.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const MODS = path.join(ROOT, "src", "modules");
const EXPECTED = 4;

let checks = 0, failed = 0;
const check = (ok, what, detail) => {
  checks++;
  console.log((ok ? "  ok   " : "  FAIL ") + what + (!ok && detail !== undefined ? " :: " + JSON.stringify(detail) : ""));
  if (!ok) failed++;
};

const ELLIPSIS = /\s*(…|\.\.\.)$/;
const bare = s => String(s).replace(ELLIPSIS, "").trim();

/* The Polish table, as written between `UI_STRINGS.pl={` and its closing line. */
const plTable = () => {
  const text = fs.readFileSync(path.join(MODS, "ui-lang.js"), "utf8");
  const at = text.indexOf("UI_STRINGS.pl={");
  const end = text.indexOf("\n};", at);
  if (at < 0 || end < 0) return null;
  return new Function("return (" + text.slice(at + "UI_STRINGS.pl=".length, end + 2) + ")")();
};

/* Every dictionary key written inside a <button ...>...</button>, with the button's offset. */
const buttonLabels = (text, table) => {
  const out = [];
  for (const m of text.matchAll(/<button\b/g)) {
    const end = text.indexOf("</button>", m.index);
    if (end < 0 || end - m.index > 900) continue;
    for (const s of text.slice(m.index, end).matchAll(/"([^"\\\n]{1,80})"/g)) {
      if (Object.prototype.hasOwnProperty.call(table, s[1])) out.push({ key: s[1], line: text.slice(0, m.index).split("\n").length });
    }
  }
  return out;
};

const isBubbleModule = text => /^(?!\s*import\b).*\b(hangBubble|placeBubble)\(/m.test(text);

/* sources: [{ file, text }]. Returns what it read and every action that repeats an opener. */
const scan = (sources, table) => {
  const openers = [], actions = [];
  let bubbleModules = 0;
  for (const { file, text } of sources) {
    const labels = buttonLabels(text, table);
    for (const l of labels) if (ELLIPSIS.test(l.key)) openers.push({ ...l, file });
    if (file !== "bubble.js" && isBubbleModule(text)) {
      bubbleModules++;
      for (const l of labels) if (!ELLIPSIS.test(l.key)) actions.push({ ...l, file });
    }
  }
  const repeats = [];
  for (const a of actions) {
    for (const o of openers) {
      const en = bare(a.key).toLowerCase() === bare(o.key).toLowerCase();
      const pl = table[a.key] && table[o.key] && bare(table[a.key]).toLowerCase() === bare(table[o.key]).toLowerCase();
      if (en || pl) repeats.push({ action: a.key + " (" + a.file + ":" + a.line + ")", opener: o.key + " (" + o.file + ":" + o.line + ")", in: en ? "English" : "Polish" });
    }
  }
  return { openers: openers.length, actions: actions.length, bubbleModules, repeats };
};

const table = plTable();
check(!!table && Object.keys(table).length > 500, "t0 the Polish table is found and read, so the scan is not reading nothing", table ? Object.keys(table).length : null);

const sources = fs.readdirSync(MODS).filter(n => n.endsWith(".js"))
  .map(file => ({ file, text: fs.readFileSync(path.join(MODS, file), "utf8") }));
const real = scan(sources, table || {});
check(real.bubbleModules >= 10 && real.actions >= 20 && real.openers >= 5,
  "t1 the scan reads the desk's bubbles and its ellipsis-ended controls (floors, not the figures)", real);
check(real.repeats.length === 0,
  "t2 no action button in a module that hangs a bubble repeats the label of an ellipsis-ended control, English or Polish", real.repeats);

/* The matcher itself, over invented sources: a repeat is found in English and through the Polish, a different word is not. */
const fake = { "Open it…": "Otwórz…", "Open it": "Otwórz", "Open the file": "Otwórz", "Keep it": "Zachowaj", "Go": "Idź" };
const bubble = body => ({ file: "x.js", text: "hangBubble(el);\nconst h='" + body + "';" });
const opener = { file: "o.js", text: "'<button class=\"btn\">'+esc(t(\"Open it…\"))+'</button>'" };
const was = scan([opener, bubble("<button>'+esc(t(\"Open it\"))+'</button>")], fake).repeats.length;
const pol = scan([opener, bubble("<button>'+esc(t(\"Open the file\"))+'</button>")], fake).repeats.length;
const arm = scan([opener, bubble("<button>'+esc(t(a?\"Keep it\":\"Open it\"))+'</button>")], fake).repeats.length;
const clean = scan([opener, bubble("<button>'+esc(t(\"Keep it\"))+'</button>")], fake).repeats.length;
check(was === 1 && pol === 1 && arm === 1 && clean === 0,
  "t3 a repeat is found in English, in Polish only, and in one arm of a ternary; a different label is not", { was, pol, arm, clean });

console.log("#counts checks=" + checks + " failed=" + failed + " expected=" + EXPECTED);
if (checks < EXPECTED) { console.log("SUITE DID NOT COMPLETE: " + checks + " of " + EXPECTED + " checks ran"); process.exit(78); }
console.log(failed ? "bubble-action-labels FAILED: " + failed + " of " + checks : "bubble-action-labels passed: " + checks + " checks");
process.exitCode = Math.min(failed, 63);
