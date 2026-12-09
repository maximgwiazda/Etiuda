/* A team's name, signed by its lead into the team file and shown on the desk. Bare node: the engine's rule imported from
 * src/modules/catalog-v2.js, the real shell/main.js under stubbed electron over a desk that follows a relay team, and the page's
 * modules over a stand-in host, English and Polish.
 *
 *     node tests/team-name.mjs        exit code is the number of failed checks, capped at 63
 *
 * THE CRITERION. A team file carrying `name` reads and verifies as any team file does (its signature covers the name), and the desk
 * shows the name on the team's row in Settings, on Account and in the Library, with the lead's name beside it; a file without one shows
 * the team as before names ("{LEAD}'s team"); a renamed team's file, re-signed at a higher rev as every roster change is, reaches the
 * desk; a name the rule does not take (too long, empty, spaced, a control, line-breaking or invisible character) shows the team as with
 * none, never the raw string, and nothing throws. The shell's copy of the rule and the engine's agree over every case below.
 *
 * EVERY GUARD IS SHOWN RED (tnp): the line carrying its plant tag is put in another form in memory and its case read again; nothing on
 * disk is touched. Skipped under ETIUDA_PLANTS=off.
 */
process.removeAllListeners("warning");
process.on("warning", () => {});

import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { createRequire } from "node:module";
import { pathToFileURL, fileURLToPath } from "node:url";
import { writeRelayDesk, relayChannelOf } from "./relay-mirror-desk.mjs";
import { createLab } from "./lab-owner.mjs";
import { shellText, shellMain, shellRequire } from "./shell-code.cjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const MODS = path.join(ROOT, "src", "modules");
const MOD = n => pathToFileURL(path.join(MODS, n)).href;
const DIR = pathToFileURL(MODS).href + "/";
const nodeRequire = createRequire(import.meta.url);
const regStand = nodeRequire("./reg-stand.cjs").regStand(nodeRequire("node:child_process"));
const PLANTS_OFF = process.env.ETIUDA_PLANTS === "off";
const CHECKS = 25, PLANTS = 32; /* the folder-held team: tnp20 retired, 24 plants before; the default name: tn19 to tn25, tnp25 to tnp33 */
const EXPECTED = CHECKS + PLANTS;

let asserted = 0, failed = 0, skipped = 0;
function check(ok, line) {
  asserted++;
  if (ok) console.log("  ok   " + line);
  else { failed++; console.log("  FAIL " + line); }
}
function skip(line) { skipped++; console.log("  SKIP  " + line); }

const SRC = shellText(ROOT);
const TEXT = n => fs.readFileSync(path.join(MODS, n), "utf8");
/* Taken back when the run ends, as every lab of tests/lab-owner.mjs is. */
const LAB = createLab("etiuda-team-name-");
const EXPOSE = ["heedTeam", "leadsView", "wrapTeamKey", "teamWhole", "teamNameOf", "catalogFolder"];
const noop = () => {};
const inert = new Proxy(function () {}, { get: () => inert, set: () => true, apply: () => undefined });
const ENGINE_FRAME = { parent: null, url: "file:///C:/lab/engine/etiuda.html" };
const eventFor = () => ({ sender: { id: 1, once: noop }, senderFrame: ENGINE_FRAME, returnValue: undefined });

/* One line of `text` carrying `plant:<tag>`, put in the form `swap` makes of it; throws unless the tag is on exactly one line. */
function lifted(text, tag, swap) {
  const lines = text.split("\n"), at = lines.map((l, i) => l.indexOf("plant:" + tag + " ") >= 0 ? i : -1).filter(i => i >= 0);
  if (at.length !== 1) throw new Error("plant:" + tag + " is on " + at.length + " lines");
  const was = lines[at[0]], now = swap(was);
  if (now === was) throw new Error("plant:" + tag + " swap changed nothing");
  lines[at[0]] = now;
  return lines.join("\n");
}
/* A page module's text imported fresh, its own imports reaching the real modules. */
const pageFrom = text => import("data:text/javascript;base64," + Buffer.from(text.replace(/from "\.\//g, 'from "' + DIR)).toString("base64"));

function loadDesk(ud, src) {
  const said = [], on = {}, invoke = {};
  const quiet = { log: s => said.push(String(s)), error: s => said.push("ERR " + String(s)), warn: noop, info: noop };
  const electron = {
    app: { getPath: () => ud, setPath: noop, requestSingleInstanceLock: () => false, quit: noop, on: noop, getVersion: () => "0.0.0",
      whenReady: () => new Promise(noop), commandLine: { appendSwitch: noop } },
    ipcMain: { on: (ch, fn) => { on[ch] = fn; }, handle: (ch, fn) => { invoke[ch] = fn; } },
    BrowserWindow: inert, Menu: inert, dialog: inert, net: inert, protocol: inert, session: inert, shell: inert,
    screen: inert, systemPreferences: inert, nativeTheme: { themeSource: "system" }, powerMonitor: inert,
    safeStorage: {
      isEncryptionAvailable: () => true,
      encryptString: s => Buffer.from(Buffer.from(String(s), "utf8").map(b => b ^ 0x5a)),
      decryptString: b => Buffer.from(Buffer.from(b).map(x => x ^ 0x5a)).toString("utf8")
    }
  };
  process.env.XDG_CURRENT_DESKTOP = "GNOME";
  const ret = "\nreturn { " + EXPOSE.map(n => n + ": typeof " + n + " === 'undefined' ? null : " + n).join(", ") + " };";
  const api = new Function("require", "__dirname", "__filename", "module", "exports", "console", shellMain((src || SRC) + ret))(
    shellRequire(n => (n === "electron" ? electron : nodeRequire(n)), path.join(ROOT, "shell"), (src || SRC), { console: quiet }),
    path.join(ROOT, "shell"), path.join(ROOT, "shell", "main.js"), { exports: {} }, {}, quiet);
  if (typeof on["etiuda:desk"] === "function") on["etiuda:desk"](eventFor());
  const ask = (ch, ...args) => Promise.resolve(invoke[ch](eventFor(), ...args));
  return { api, ask, said };
}

const V2 = await import(MOD("catalog-v2.js"));
const pubHex = k => k.export({ type: "spki", format: "der" }).subarray(-32).toString("hex");
const pair = crypto.generateKeyPairSync("ed25519");
const LEAD = { keyId: "lead-01", public: pubHex(pair.publicKey) };
const sign = doc => {
  const out = JSON.parse(JSON.stringify(doc));
  delete out.sig;
  out.sig = { alg: "Ed25519", keyId: LEAD.keyId };
  out.sig.value = crypto.sign(null, Buffer.from(V2.v2SignedBytes(out)), pair.privateKey).toString("hex");
  return out;
};

/* THE RULE'S CASES: [name, the reason v2TeamNameWhy gives]. Polish letters, a name of exactly 60 code points (astral ones among them),
   and every refusal the brief names. */
const SIXTY = "Zespół Łódź ".repeat(5).trim() + "x";
const CASES = [
  ["Sales desk", ""], ["Zespół Łódź", ""], ["Ünïcödé Ñame", ""], ["A", ""], [SIXTY, ""],
  /* Moved with the rule's "at least one letter or digit": sixty emoji alone were a name; with a letter they still are, alone they are not. */
  ["A" + "\u{1F600}".repeat(59), ""], ["\u{1F600}".repeat(60), "blank"], ["<img src=x onerror=1>", ""],
  ["\u{1F600}".repeat(61), "long"], ["x".repeat(61), "long"], ["x".repeat(4000), "long"],
  ["", "empty"], [" Sales", "space"], ["Sales ", "space"], ["Sales  desk", "space"], ["Sales\u00a0desk", "space"], ["   ", "space"],
  ["Sales\ndesk", "hidden"], ["Sales\tdesk", "hidden"], ["Sales\rdesk", "hidden"], ["Sales\u0007", "hidden"], ["Sales\u0085desk", "hidden"],
  ["Sales\u2028desk", "hidden"], ["x\u202ey", "hidden"], ["x\u200by", "hidden"], ["x\ufeffy", "hidden"], ["x\u2066y", "hidden"],
  ["x\ud800y", "hidden"], ["x\udc00", "hidden"], ["\u0000", "hidden"],
  [5, "text"], [null, "text"], [undefined, "text"], [{ toString: () => "Sales" }, "text"], [["Sales"], "text"],
  /* Invisible and filler characters: a tag character, a variation selector and its supplement, the grapheme joiner, the Hangul fillers,
     the Mongolian free variation selectors. A name of a filler alone would show blank. */
  ["x\u{E0041}y", "hidden"], ["x\u{E007F}", "hidden"], ["x\uFE0Fy", "hidden"], ["x\uFE00", "hidden"], ["x\u{E0100}y", "hidden"], ["x\u034Fy", "hidden"],
  ["\u3164", "hidden"], ["Sales\u3164", "hidden"], ["\u115F", "hidden"], ["x\u1160", "hidden"], ["\uFFA0x", "hidden"], ["x\u180By", "hidden"], ["x\u180Dy", "hidden"],
  /* Combining marks: two on one character are a name, a third, or one with no character before it, is not. */
  ["e\u0301", ""], ["Ce\u0301sar", ""], ["a\u0301\u0302", ""], ["a\u0301\u0302\u0303", "marks"], ["a" + "\u0301".repeat(59), "marks"], ["\u0301a", "marks"],
  /* No letter or digit is no name. */
  ["!!!", "blank"], ["- -", "blank"], ["\u{1F600}", "blank"], ["7", ""], ["R2", ""],
];
const show = v => typeof v === "string" ? JSON.stringify(v.length > 24 ? v.slice(0, 24) + "..." : v) : String(Array.isArray(v) ? "[list]" : v);

const TEAM = "t-" + crypto.randomBytes(8).toString("hex");
const teamFile = (rev, roster, name, extra) => sign(Object.assign({ format: 1, kind: "etiuda-team", id: TEAM, catalogs: ["wick-board"],
  lead: { keyId: LEAD.keyId, public: LEAD.public }, sealed: true, exportsSealed: false, epoch: 1, rev: rev, roster: roster,
  channel: relayChannelOf(TEAM) }, name === undefined ? {} : { name: name }, extra || {}));

/* THE DESK: one that follows TEAM over the relay, admitted at epoch 1 (its wrap in the roster), its lead "Ada" as the invitation named
   her. `steps` is a list of [rev, name] files put in the mirror one after another, each heeded; the row after each is returned, and the
   row after the desk starts again over the same desk.json. */
let seq = 0;
async function deskScene(src, steps, planted) {
  const ud = path.join(LAB, "desk-" + (++seq));
  const { mirror } = writeRelayDesk(ud, { team: TEAM, lead: LEAD, own: path.join(ud, "own"), name: "Ada" });
  fs.mkdirSync(path.join(ud, "own"), { recursive: true });
  const D = loadDesk(ud, src);
  const me = await D.ask("etiuda:branch-identity", true);
  const key = crypto.randomBytes(32);
  const roster = [{ desk: { id: me.id, key: me.key, box: me.box }, wrap: D.api.wrapTeamKey(key, me.box, TEAM, 1, me.id) }];
  const rows = [];
  for (const [rev, name, alter, extra] of steps) {
    let doc = teamFile(rev, roster, name, extra);
    if (alter) doc = alter(doc);
    fs.writeFileSync(path.join(mirror, "etiuda-team.json"), JSON.stringify(doc, null, 1) + "\n", "utf8");
    D.api.heedTeam();
    const row = (D.api.leadsView() || []).find(r => r.team === TEAM) || null;
    rows.push(row);
  }
  if (planted) {
    const desk = JSON.parse(fs.readFileSync(path.join(ud, "desk.json"), "utf8"));
    desk.teamShown[TEAM].name = planted;
    fs.writeFileSync(path.join(ud, "desk.json"), JSON.stringify(desk), "utf8");
  }
  const again = loadDesk(ud, src);
  again.api.heedTeam();
  const after = (again.api.leadsView() || []).find(r => r.team === TEAM) || null;
  return { rows, after, said: D.said.concat(again.said), whole: doc => D.api.teamWhole(doc), mirror };
}
const nameOf = r => (r && r.name !== undefined ? r.name : null);

/* THE PAGE: the Teams page, Account and the Library's team sentence for one lead row `lead`, in `lang`. */
const PROFILE = { offered: ["microsoft", "google"], signedIn: "microsoft", code: "ABCD2345EFGH6789", seat: "held", at: Date.now(), reached: true };
const words = h => String(h).replace(/<[^>]*>/g, " ").replace(/&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, "\"").replace(/&amp;/g, "&").replace(/\s+/g, " ");
async function pageScene(lead, lang, mods, answer) {
  const m = mods || {};
  const storage = await import(MOD("storage.js"));
  const hooksMod = await import(MOD("hooks.js"));
  const TJ = m.tj || await import(MOD("team-join.js"));
  const SET = m.set || await import(MOD("settings.js"));
  const SG = m.sg || await import(MOD("signin.js"));
  const CO = m.co || await import(MOD("catalog-offer.js"));
  const quiet = { contains: () => false, add() {}, remove() {}, toggle() {} };
  let send = null;
  globalThis.window = { innerWidth: 1280, innerHeight: 800, addEventListener() {}, removeEventListener() {},
    E_HOST: { signinState: () => PROFILE, buyState: () => ({ offer: false }), teamJoin: () => Promise.resolve(null), onTeamJoin: fn => { send = fn; } } };
  globalThis.document = { querySelector: () => null, getElementById: () => null, querySelectorAll: () => [], documentElement: { dataset: {}, classList: quiet, style: {} },
    /* A notice the page raises (a relay elsewhere, a shared folder) is built of elements and text nodes; it is drawn nowhere here. */
    body: { classList: quiet, children: [], appendChild: c => c },
    createElement: () => ({ style: {}, classList: quiet, children: [], attrs: {}, appendChild(c) { this.children.push(c); return c; }, setAttribute() {}, addEventListener() {}, remove() {} }),
    createTextNode: t => ({ textContent: String(t) }),
    addEventListener() {}, removeEventListener() {} };
  globalThis.getComputedStyle = () => ({ getPropertyValue: () => "", fontSize: "16px" });
  const wasRender = hooksMod.hooks.render;
  hooksMod.hooks.render = () => {};
  storage.lsSet("eUiLang", lang);
  try {
    TJ.wireTeamJoin();
    if (!send) throw new Error("the page took no team listener");
    send(Object.assign({ leads: [Object.assign({ team: TEAM, print: "0123456789abcdef", admitted: true, seen: true }, lead)] },
      lead.removed ? { sealed: { file: "lamps.ec", team: TEAM } } : {}, answer || {}));
    return { teams: SET.settingsPageHtml("teams", ""), account: SET.settingsPageHtml("account", ""),
      parts: SG.signinParts(PROFILE).teamName, library: typeof CO.ecTeamSentence === "function" ? CO.ecTeamSentence() : null,
      title: typeof TJ.teamTitle === "function" ? TJ.teamTitle(Object.assign({}, lead)) : null,
      took: (TJ.teamLeads()[0] || {}).name,
      join: (lead.removed || answer) && typeof TJ.teamJoinEmptyHtml === "function" ? TJ.teamJoinEmptyHtml() : "",
      note: typeof TJ.relayElsewhereNote === "function" ? TJ.relayElsewhereNote(Object.assign({}, lead)) : "",
      /* {TEAM} after "zespole:" is a label, not the genitive the copywriter's rule fills. */
      label: typeof TJ.teamFill === "function" ? TJ.teamFill(lang === "pl" ? "Miejsce w zespole: {TEAM}" : "{TEAM}", teamNameOfRow(TJ, lead), lead.lead) : null,
      seat: typeof SG.deskDoorLines === "function" ? SG.deskDoorLines({ state: "working", seatOn: "team", now: Date.now() })[1] : "" };
  } finally {
    if (send) send({ leads: [] });
    hooksMod.hooks.render = wasRender;
    storage.lsSet("eUiLang", "en");
    delete globalThis.window; delete globalThis.document; delete globalThis.getComputedStyle;
  }
}
const teamNameOfRow = (TJ, l) => (typeof TJ.teamNameOf === "function" ? TJ.teamNameOf(l) : "");
const W = {
  en: { of: "Ada's team", led: "Led by Ada", tile: "Sales desk, led by Ada", lib: "Sales desk, led by Ada: everyone on the team works from the same revision.",
    libNone: "Published by the team leader. The whole team uses the same revision.",
    seat: "A seat on the team Sales desk; it renews by itself.", seatNone: "A seat on a team; it renews by itself." },
  /* MOVED: "Zespół osoby Ada", the lead's full name; a team never renamed is named by the lead's first name, in Polish in the genitive. */
  pl: { of: "Zespół Ady", led: "Prowadzi Ada", tile: "Sales desk, prowadzi Ada", lib: "Sales desk, prowadzi Ada: cały zespół pracuje na tym samym wydaniu.",
    libNone: "Publikuje lider zespołu. Cały zespół korzysta z tej samej wersji.",
    seat: "Miejsce w zespole: Sales desk; odnawia się samo.", seatNone: "Miejsce w zespole; odnawia się samo." },
};
/* The team's own row of the Teams page (the one whose Leave names TEAM), and the label it opens with. */
const rowOf = h => String(h).split('<div class="set-row">').find(p => p.indexOf('data-leave-team="' + TEAM + '"') >= 0) || "";
const labelOf = h => { const m = /^<div class="set-label">(.*?)(?:<small|<\/div>)/.exec(rowOf(h)); return m ? words(m[1]).trim() : ""; };
/* The page's verdicts for the three leads every page check reads: named, unnamed, and named past the rule. */
async function pageVerdicts(mods) {
  const out = {};
  for (const lang of ["en", "pl"]) {
    const w = W[lang];
    const named = await pageScene({ lead: "Ada", name: "Sales desk" }, lang, mods);
    const none = await pageScene({ lead: "Ada" }, lang, mods);
    const long = await pageScene({ lead: "Ada", name: "x".repeat(61) }, lang, mods);
    const ctl = await pageScene({ lead: "Ada", name: "Sales\ndesk" }, lang, mods);
    const tag = await pageScene({ lead: "Ada", name: "<img src=x onerror=1>" }, lang, mods);
    out[lang] = {
      rowNamed: labelOf(named.teams) === "Sales desk" && words(rowOf(named.teams)).indexOf(w.led) >= 0,
      rowNone: labelOf(none.teams) === w.of && words(rowOf(none.teams)).indexOf(w.led) < 0,
      rowBad: labelOf(long.teams) === w.of && labelOf(ctl.teams) === w.of && long.teams.indexOf("x".repeat(61)) < 0 && ctl.teams.indexOf("Sales\ndesk") < 0,
      escaped: labelOf(tag.teams) === "<img src=x onerror=1>" && tag.teams.indexOf("<img") < 0 && tag.account.indexOf("<img") < 0,
      /* Account's opening as designed: the Team tile says "{TEAM}, led by {LEAD}" (was: the name, and w.led under the label). */
      account: named.parts === "Sales desk" && String(named.account).replace(/<[^>]*>/g, "").indexOf(w.tile) >= 0 && words(named.account).indexOf(w.led) < 0
        && none.parts === w.of && named.account.indexOf(TEAM) < 0 && none.account.indexOf(TEAM) < 0 && long.parts === w.of,
      library: named.library === w.lib && none.library === w.libNone && long.library === w.libNone && ctl.library === w.libNone,
      title: named.title === "Sales desk" && long.title === w.of && ctl.title === w.of,
      took: named.took === "Sales desk" && long.took === undefined && ctl.took === undefined && none.took === undefined,
      seat: named.seat === w.seat && none.seat === w.seatNone && long.seat === w.seatNone && named.seat.indexOf(TEAM) < 0 && none.seat.indexOf(TEAM) < 0,
      /* The team's own name is kept from the words table's translation, as the lead typed it. */
      /* was: the whole value `<span class="sgn-val" data-i18n-skip>Sales desk</span>`; the tile's value holds the lead's words too, so the name alone is marked */
      skip: /<span class="sgn-val"><span data-i18n-skip>Sales desk<\/span>/.test(named.account) && !/data-i18n-skip>Ada/.test(none.account)
        && !/data-i18n-skip>[^<]*(led by|lider)/.test(named.account),
    };
  }
  return out;
}
const allOf = (v, k) => v.en[k] && v.pl[k];

try {
  /* tn1: the engine's rule, case by case. A tree without it answers "absent", so a run over it says each check red rather than stopping. */
  const why = n => typeof V2.v2TeamNameWhy === "function" ? V2.v2TeamNameWhy(n) : "absent";
  const wrong = CASES.filter(([n, w]) => why(n) !== w).map(([n, w]) => show(n) + " said " + JSON.stringify(why(n)) + " not " + JSON.stringify(w));
  check(typeof V2.v2TeamNameWhy === "function" && V2.V2_TEAM_NAME_MAX === 60 && !wrong.length,
    "tn1 v2TeamNameWhy takes 1 to 60 code points, single spaces, Polish and astral letters, at most two combining marks on a character, and refuses empty, spaced, long, control, line-breaking, invisible and filler characters, stacked or leading marks, no letter or digit, and anything not text, " + CASES.length + " cases: " + (wrong.join("; ") || "all as written"));
  /* tn2: what a typed name becomes, and a cleaned name the rule then takes. */
  const cleaned = typeof V2.v2TeamNameClean === "function" ? [V2.v2TeamNameClean("  Sales \u00a0 desk\n"), V2.v2TeamNameClean(" Zespół\tŁódź "), V2.v2TeamNameClean(null)] : [];
  check(cleaned.join("|") === "Sales desk|Zespół Łódź|" && why(cleaned[0]) === "" && why(V2.v2TeamNameClean("a\u0007b")) === "hidden",
    "tn2 v2TeamNameClean collapses whitespace and trims, so a typed name with stray spaces is taken and one with a control character still refused: " + JSON.stringify(cleaned));

  /* tn3: the shell's copy and the engine's rule agree on every case. */
  const S0 = loadDesk(path.join(LAB, "rule"));
  const shellName = n => typeof S0.api.teamNameOf === "function" ? S0.api.teamNameOf(n) : null;
  const apart = CASES.filter(([n]) => (shellName(n) !== "") !== (why(n) === "") || (shellName(n) && shellName(n) !== n));
  check(typeof S0.api.teamNameOf === "function" && !apart.length,
    "tn3 the shell's teamNameOf takes exactly the names v2TeamNameWhy takes, and gives them back unchanged: " + (apart.map(([n]) => show(n)).join(", ") || "all " + CASES.length + " alike"));

  /* tn4: a signed file with a name reads in the engine with the name kept, and verifies; the name is in the signed bytes. */
  const named = teamFile(1, [], "Zespół Łódź");
  const read = V2.v2TeamRead(JSON.stringify(named));
  const state = read.team ? await V2.v2TeamSigState(read.team) : "none";
  const moved = Object.assign({}, named, { name: "Zespół Lodz" });
  const movedState = await V2.v2TeamSigState(V2.v2TeamRead(JSON.stringify(moved)).team);
  const bytes = Buffer.from(V2.v2SignedBytes(named)).toString("utf8");
  check(!!read.team && read.team.name === "Zespół Łódź" && !read.problems.length && state === V2.V2_SIG_VALID && movedState === V2.V2_SIG_INVALID
    && bytes.indexOf("\"name\":\"Zespół Łódź\"") >= 0 && S0.api.teamWhole(named) === true && S0.api.teamWhole(moved) === false,
    "tn4 a team file with a name reads in the engine, its name kept and no problem said, and verifies in the engine and the shell; the name is in the canonical signed bytes, so a name changed after signing verifies in neither: "
    + [read.team && read.team.name, state, movedState, S0.api.teamWhole(named), S0.api.teamWhole(moved)].join(", "));

  /* tn5 to tn8: the desk over the relay mirror. */
  const sc = await deskScene(null, [[1, undefined], [2, "Sales desk"], [3, "Night shift"], [4, undefined]]);
  const row0 = sc.rows[0], row1 = sc.rows[1], row2 = sc.rows[2], row3 = sc.rows[3];
  check(!!row0 && row0.lead === "Ada" && nameOf(row0) === null,
    "tn5 a team file with no name leaves the row as it was before names: the lead's name the invitation gave and no name: " + JSON.stringify(row0 && { lead: row0.lead, name: nameOf(row0) }));
  check(!!row1 && nameOf(row1) === "Sales desk" && row1.lead === "Ada",
    "tn6 a signed team file with a name puts it on the team's row, the lead's name kept beside it: " + JSON.stringify(row1 && { lead: row1.lead, name: nameOf(row1) }));
  check(!!row2 && nameOf(row2) === "Night shift" && !!row3 && nameOf(row3) === null && !!sc.after && nameOf(sc.after) === null,
    "tn7 a renamed team, its file re-signed at the next rev as at a roster change, reaches the desk, and a later file with no name takes the name off: "
    + JSON.stringify([nameOf(row2), nameOf(row3), nameOf(sc.after)]));
  /* The mirror's file is left forged before the start again, so what the row carries then is what desk.json kept. */
  const FORGE = d => Object.assign(d, { name: "Night shift" });
  const kept = await deskScene(null, [[1, "Sales desk"], [2, "Sales desk", FORGE]]);
  check(nameOf(kept.after) === "Sales desk",
    "tn8 the name is kept with the desk: started again over the same desk.json, with no file it would heed in the mirror, the row still carries it: " + JSON.stringify(nameOf(kept.after)));

  /* tn9: names past the rule, forced into a signed file, show the team as with none and never the raw string; nothing throws. */
  const BAD = ["x".repeat(61), "", "  ", "Sales\ndesk", "Sales\u0007", "x\u202ey", " Sales", 7, { a: 1 }];
  const bad = await deskScene(null, [[1, "Sales desk"]].concat(BAD.map((n, i) => [2 + i, n])));
  const leaks = bad.rows.slice(1).map((r, i) => (!r ? "no row at " + show(BAD[i]) : nameOf(r) !== null ? show(BAD[i]) + " gave " + show(nameOf(r)) : ""))
    .concat(bad.rows.slice(1).filter(r => r && JSON.stringify(r).indexOf("x".repeat(61)) >= 0).map(() => "the long name in a row")).filter(Boolean);
  check(!leaks.length && bad.rows.slice(1).every(r => r && r.lead === "Ada") && !bad.said.some(s => /TypeError|threw/.test(s)),
    "tn9 a signed file whose name is too long, empty, spaced, carries a control, line-breaking or bidirectional character, or is not text, shows the team as with no name, never the raw string, and nothing throws: "
    + (leaks.join("; ") || BAD.length + " names, none shown"));
  /* tn10: a name changed after signing is not heeded at all, and a desk.json carrying a name past the rule drops it on reading. */
  const forged = await deskScene(null, [[1, "Sales desk"], [2, "Sales desk", FORGE]], "Sales\ndesk");
  check(nameOf(forged.rows[1]) === "Sales desk" && nameOf(forged.after) === null,
    "tn10 a team file whose name was changed after signing changes nothing on the desk, and a name past the rule planted in desk.json is dropped when the desk reads it: "
    + JSON.stringify([nameOf(forged.rows[1]), nameOf(forged.after)]));

  /* tn11 to tn14: the page, English and Polish. */
  const PV = await pageVerdicts();
  check(allOf(PV, "rowNamed") && allOf(PV, "rowNone"),
    "tn11 Settings' team row names a named team by its name with \"Led by\" its lead beside it, and an unnamed one \"{LEAD}'s team\" as before, English and Polish: " + JSON.stringify({ en: [PV.en.rowNamed, PV.en.rowNone], pl: [PV.pl.rowNamed, PV.pl.rowNone] }));
  check(allOf(PV, "rowBad") && allOf(PV, "escaped") && allOf(PV, "title") && allOf(PV, "took"),
    "tn12 a name past the rule reaching the page is not taken into the page's team rows and shows the team as with none, never the raw string, and a name holding markup is shown escaped: " + JSON.stringify({ en: [PV.en.rowBad, PV.en.escaped, PV.en.title, PV.en.took], pl: [PV.pl.rowBad, PV.pl.escaped, PV.pl.title, PV.pl.took] }));
  check(allOf(PV, "account") && allOf(PV, "seat") && allOf(PV, "skip"),
    "tn13 Account's Team tile shows the team's name (never its id) as \"{TEAM}, led by {LEAD}\" (was: the lead beside it as \"Led by {LEAD}\"), \"{LEAD}'s team\" where it has none, its own name alone marked to be left untranslated; the Seat line names the team by its name and never its id: " + JSON.stringify({ en: [PV.en.account, PV.en.seat, PV.en.skip], pl: [PV.pl.account, PV.pl.seat, PV.pl.skip] }));
  check(allOf(PV, "library"),
    "tn14 the Library's team catalogs say the team's name with its lead, and the sentence as before where the team has none or one past the rule: " + JSON.stringify({ en: PV.en.library, pl: PV.pl.library }));

  /* tn15: the shell's own line for a team whose file names a relay this desk does not use names the team by its name. */
  const RELAY_ELSEWHERE = { channel: { kind: "relay", rt: relayChannelOf(TEAM).rt, url: "https://relay.example.org/relay/v1" } };
  const away = await deskScene(null, [[1, "Sales desk"], [2, "Sales desk", null, RELAY_ELSEWHERE]]);
  const awayNone = await deskScene(null, [[1, undefined], [2, undefined, null, RELAY_ELSEWHERE]]);
  const ELSEWHERE_EN = (() => { const l = shellText(ROOT).split("\n").find(x => x.startsWith("        relayElsewhere: \"")); return l ? JSON.parse(l.slice(24, -1)) : ""; })(), ELSEWHERE_TAIL = ELSEWHERE_EN.split("{TEAM}")[1] || "(relayElsewhere unread)";
  const awaySaid = s => s.said.filter(l => l.indexOf(ELSEWHERE_TAIL) >= 0);
  check(awaySaid(away).some(l => l.indexOf(ELSEWHERE_EN.split("{TEAM}").join("Sales desk")) >= 0) && awaySaid(awayNone).some(l => l.indexOf(ELSEWHERE_EN.split("{TEAM}").join("Ada's team")) >= 0),
    "tn15 the shell says a relay this desk does not use under the team's name, and under \"{LEAD}'s team\" where it has none: " + JSON.stringify([awaySaid(away)[0], awaySaid(awayNone)[0]]));

  /* tn16 and tn17: the row's note for a relay elsewhere, and the join card once the roster leaves the desk off. MOVED: tn16 also held the row's note for a shared folder, "{TEAM} worked through a shared folder, which Etiuda no longer follows", gone with the folder-held team. */
  /* The relay-elsewhere note is read from the page's own keys and the string table, never copied here. */
  const TABLE = fs.readFileSync(path.join(ROOT, "src", "modules", "ui-lang.js"), "utf8").split("\n");
  const inLang = (en, lang) => {
    if (lang === "en") return en;
    const k = "  " + JSON.stringify(en) + ":", l = TABLE.find(x => x.startsWith(k));
    return l ? JSON.parse(l.slice(k.length).replace(/,\s*$/, "")) : "(" + en + " not in the table)";
  };
  const ELSE_KEYS = (fs.readFileSync(path.join(ROOT, "src", "modules", "team-join.js"), "utf8").match(/function relayElsewhereWords\(l\)\{[\s\S]*?\bt\("([^"]+)"\)[\s\S]*?\bt\("([^"]+)"\)/) || []).slice(1);
  const elsewhereNote = (team, lang) => ELSE_KEYS.length === 2 ? inLang(ELSE_KEYS[0], lang).split("{TEAM}").join(team) + " " + inLang(ELSE_KEYS[1], lang) : "(relayElsewhereWords unread)";
  const NOTES = {
    en: { away: elsewhereNote("Sales desk", "en"), gone: "Sales desk no longer includes this desk",
      awayNone: elsewhereNote(inLang("{FIRST}'s team", "en").split("{FIRST}").join("Ada"), "en"), goneNone: "Ada's team no longer includes this desk" },
    pl: { away: elsewhereNote("Sales desk", "pl"), gone: "To stanowisko nie należy już do zespołu Sales desk",
      /* MOVED: "do zespołu osoby Ada"; after a form of "zespół" a team never renamed is the lead's first name alone, in the genitive. */
      awayNone: elsewhereNote(inLang("{FIRST}'s team", "pl").split("{FIRST}").join("Ady"), "pl"), goneNone: "To stanowisko nie należy już do zespołu Ady" },
  };
  async function noteVerdicts(mods) {
    const out = {};
    for (const lang of ["en", "pl"]) {
      const w = NOTES[lang];
      const row = words(rowOf((await pageScene({ lead: "Ada", name: "Sales desk", relayElsewhere: true }, lang, mods)).teams));
      const rowNone = words(rowOf((await pageScene({ lead: "Ada", relayElsewhere: true }, lang, mods)).teams));
      const card = words((await pageScene({ lead: "Ada", name: "Sales desk", removed: true }, lang, mods)).join);
      const cardNone = words((await pageScene({ lead: "Ada", removed: true }, lang, mods)).join);
      out[lang] = { away: row.indexOf(w.away) >= 0 && rowNone.indexOf(w.awayNone) >= 0,
        gone: card.indexOf(w.gone) >= 0 && cardNone.indexOf(w.goneNone) >= 0 };
      if (!out[lang].away) out[lang].seen = [w.away, row.trim(), w.awayNone, rowNone.trim()];
    }
    return out;
  }
  const NV = await noteVerdicts();
  check(allOf(NV, "away"),
    "tn16 the team row's note for a relay this desk does not use names the team by its name, and by \"{LEAD}'s team\" where it has none, English and Polish: " + JSON.stringify(NV));
  check(allOf(NV, "gone"),
    "tn17 the join card of a desk the roster left off says the team's name no longer includes this desk, and \"{LEAD}'s team\" where it has none, English and Polish: " + JSON.stringify({ en: NV.en.gone, pl: NV.pl.gone }));

  /* tn18: a label holding a long unbroken name wraps inside its row rather than running past it. */
  const built = fs.readFileSync(path.join(ROOT, "engine", "etiuda.html"), "utf8");
  check(/\.set-label\{[^}]*overflow-wrap:anywhere/.test(built) && /\.sgn-val\{[^}]*overflow-wrap:anywhere[^}]*min-width:0/.test(built),
    "tn18 the built page's .set-label and Account's value (.sgn-val, a flex item that may also shrink) break a long unbroken name anywhere, so a 60-character name stays inside its row (measured in a headless shot: 500 px past Account's row before, 17 px inside it after)");

  /* tn19 to tn25: a team never renamed stores no name, and the desk draws "{FIRST}'s team", Polish „Zespół {FIRST}" with the first name in
     the genitive, from the lead's first name: the first word, or after "Family, Given" the first word after the comma. */
  async function defaultVerdicts(mods) {
    const out = {};
    for (const lang of ["en", "pl"]) {
      const s = await pageScene({ lead: "Stanislaw Nowak" }, lang, mods);
      const fg = await pageScene({ lead: "Nowak, Stanislaw" }, lang, mods);
      const none = await pageScene({}, lang, mods), blank = await pageScene({ lead: "  " }, lang, mods);
      const named = await pageScene({ lead: "Stanislaw Nowak", name: "Sales desk" }, lang, mods);
      const ig = await pageScene({ lead: "Ingrid Berg" }, lang, mods);
      const gone = await pageScene({ lead: "Stanislaw Nowak", removed: true }, lang, mods);
      const goneNamed = await pageScene({ lead: "Stanislaw Nowak", name: "Sales desk", removed: true }, lang, mods);
      const joining = await pageScene({}, lang, mods, { join: { state: "waiting", asked: Date.now(), invite: { lead: "Stanislaw Nowak" } } });
      const joiningNone = await pageScene({}, lang, mods, { join: { state: "waiting", asked: Date.now(), invite: { lead: "" } } });
      out[lang] = { s: [s.title, labelOf(s.teams), s.parts], fg: [fg.title, labelOf(fg.teams), fg.parts],
        none: [none.title, labelOf(none.teams), none.parts, blank.title, labelOf(blank.teams), blank.parts],
        named: [named.title, labelOf(named.teams), named.parts, words(goneNamed.join), named.label],
        ig: [ig.title, labelOf(ig.teams), ig.parts], gone: words(gone.join), joining: words(joining.join), joiningNone: words(joiningNone.join),
        note: s.note, label: s.label };
    }
    return out;
  }
  const DV = await defaultVerdicts();
  const same = (list, want) => list.length > 0 && list.every(x => x === want);
  const DW = { en: { s: "Stanislaw's team", team: "Team", ig: "Ingrid's team", goneNamed: "Sales desk no longer includes this desk",
      gone: "Stanislaw's team no longer includes this desk", joining: "Joining Stanislaw's team", joiningNone: "Joining the team",
      note: "Stanislaw's team uses a service", label: "Stanislaw's team" },
    pl: { s: "Zespół Stanisława", team: "Zespół", ig: "Zespół Ingrid", goneNamed: "To stanowisko nie należy już do zespołu Sales desk",
      gone: "To stanowisko nie należy już do zespołu Stanisława", joining: "Dołączanie do zespołu Stanisława", joiningNone: "Dołączanie do zespołu",
      note: "Zespół Stanisława korzysta z usługi", label: "Miejsce w zespole: Zespół Stanisława" } };
  const dv = {
    en: () => same(DV.en.s, DW.en.s),
    pl: () => same(DV.pl.s, DW.pl.s),
    fg: () => same(DV.en.fg, DW.en.s) && same(DV.pl.fg, DW.pl.s),
    none: () => same(DV.en.none, DW.en.team) && same(DV.pl.none, DW.pl.team),
    named: () => ["en", "pl"].every(l => same(DV[l].named.slice(0, 3), "Sales desk") && DV[l].named[3].indexOf(DW[l].goneNamed) >= 0
      && DV[l].named[4] === (l === "pl" ? "Miejsce w zespole: Sales desk" : "Sales desk")),
    zespol: () => ["en", "pl"].every(l => DV[l].gone.indexOf(DW[l].gone) >= 0 && DV[l].joining.indexOf(DW[l].joining) >= 0
      && DV[l].joiningNone.indexOf(DW[l].joiningNone) >= 0 && String(DV[l].note).indexOf(DW[l].note) === 0 && DV[l].label === DW[l].label)
      && DV.pl.gone.indexOf("Zespół Stanisława") < 0 && DV.pl.joining.indexOf("Zespół Stanisława") < 0,
    ig: () => same(DV.en.ig, DW.en.ig) && same(DV.pl.ig, DW.pl.ig),
  };
  check(dv.en(), "tn19 a team never renamed is named \"{FIRST}'s team\" from its lead's first name on Settings' team row, Account and the desk's title, English: " + JSON.stringify(DV.en.s));
  check(dv.pl(), "tn20 in Polish it is „Zespół {FIRST}\" with the first name in the genitive, its Polish letters restored (Stanislaw gives Stanisława): " + JSON.stringify(DV.pl.s));
  check(dv.fg(), "tn21 a lead named \"Family, Given\" gives the first word after the comma, English and Polish: " + JSON.stringify({ en: DV.en.fg, pl: DV.pl.fg }));
  check(dv.none(), "tn22 with no lead's name, or a blank one, the team stays \"Team\", Polish \"Zespół\", as before: " + JSON.stringify({ en: DV.en.none, pl: DV.pl.none }));
  check(dv.named(), "tn23 a renamed team shows its own name in both languages, never translated or declined, the gone card and a \"zespole: {TEAM}\" label included: " + JSON.stringify({ en: DV.en.named, pl: DV.pl.named }));
  check(dv.zespol(), "tn24 where a Polish sentence puts {TEAM} straight after a lower-case form of \"zespół\", a team never renamed is the genitive first name alone (the gone card, Joining); elsewhere, after a colon included, the full default; English \"{FIRST}'s team\" throughout: " + JSON.stringify({ en: [DV.en.gone, DV.en.joining, DV.en.note, DV.en.label], pl: [DV.pl.gone, DV.pl.joining, DV.pl.note, DV.pl.label] }));
  check(dv.ig(), "tn25 a woman's name the engine's table keeps undeclined stays so with no gender known: Ingrid gives „Zespół Ingrid\", not Ingrida: " + JSON.stringify({ en: DV.en.ig, pl: DV.pl.ig }));

  /* tnp: each guard lifted in memory turns its check red. */
  const PLANT_LIST = [
    ["tnp1", "catalog-v2.js", "team-name-hidden", l => l.replace("V2_TEAM_NAME_HIDDEN_RE.test(s)", "false"), async M => M.v2TeamNameWhy("Sales\ndesk") !== "hidden" || M.v2TeamNameWhy("x\u202ey") !== "hidden"],
    ["tnp2", "catalog-v2.js", "team-name-space", l => l.replace("s!==v2TeamNameClean(s)", "false"), async M => M.v2TeamNameWhy("Sales  desk") !== "space"],
    ["tnp3", "catalog-v2.js", "team-name-long", l => l.replace(">V2_TEAM_NAME_MAX", ">V2_TEAM_NAME_MAX*2"), async M => M.v2TeamNameWhy("x".repeat(61)) !== "long"],
    ["tnp4", "team-join.js", "page-team-name", l => l.replace("v2TeamNameWhy(l.name)===\"\"", "typeof l.name===\"string\""), async M => M.teamTitle({ lead: "Ada", name: "x".repeat(61) }) !== "Ada's team"],
    ["tnp5", "settings.js", "team-name-lead", l => l.replace("if(named && l.lead)", "if(false)"), async M => { const v = await pageVerdicts({ set: M }); return !allOf(v, "rowNamed"); }],
    ["tnp6", "signin.js", "signin-team-name", l => l.replace("team.name || ", ""), async M => { const v = await pageScene({ lead: "Ada", name: "Sales desk" }, "en", { sg: M }); return v.parts !== "Sales desk"; }],
    ["tnp14", "team-join.js", "team-name-took", l => l.replace("v2TeamNameWhy(l.name)===\"\"", "typeof l.name===\"string\""), async M => { const v = await pageScene({ lead: "Ada", name: "x".repeat(61) }, "en", { tj: M }); return v.took !== undefined; }],
    ["tnp15", "signin.js", "seat-team-name", l => l.replace("team.name", "team.team"), async M => { const v = await pageScene({ lead: "Ada", name: "Sales desk" }, "en", { sg: M }); return v.seat !== W.en.seat; }],
    ["tnp16", "catalog-v2.js", "team-name-marks", l => l.replace("V2_TEAM_NAME_MARKS_RE.test(s)", "false"), async M => M.v2TeamNameWhy("a\u0301\u0302\u0303") !== "marks"],
    ["tnp17", "catalog-v2.js", "team-name-blank", l => l.replace("!V2_TEAM_NAME_SEEN_RE.test(s)", "false"), async M => M.v2TeamNameWhy("!!!") !== "blank"],
    ["tnp18", "settings.js", "account-name-skip", l => l.replace(" data-i18n-skip", ""), async M => { const v = await pageVerdicts({ set: M }); return !allOf(v, "skip"); }],
    ["tnp19", "team-join.js", "elsewhere-words-name", l => l.replace("teamTitle(l)", "(l&&l.lead?t(\"{FIRST}'s team\").split(\"{FIRST}\").join(l.lead):t(\"Team\"))"), async M => { const v = await noteVerdicts({ tj: M }); return !allOf(v, "away"); }],
    ["tnp21", "team-join.js", "gone-team-name", l => l.replace("teamNameOf(gone)", "\"\""), async M => { const v = await noteVerdicts({ tj: M }); return !allOf(v, "gone"); }],
    ["tnp25", "team-join.js", "team-default", l => l.replace("first ? t(", "false ? t("), async M => { const v = await defaultVerdicts({ tj: M }); return v.en.s[0] !== DW.en.s; }],
    ["tnp26", "team-join.js", "team-default-pl", l => l.replace("uiLang()===\"pl\" ? plGenitive(plFirstName(first)) : first", "first"), async M => { const v = await defaultVerdicts({ tj: M }); return v.pl.s[0] !== DW.pl.s; }],
    ["tnp27", "team-join.js", "lead-first-comma", l => l.replace("comma>0 ? s.slice(comma+1).trim() : s", "s"), async M => { const v = await defaultVerdicts({ tj: M }); return v.en.fg[0] !== DW.en.s; }],
    ["tnp28", "team-join.js", "team-title-fallback", l => l.replace("|| t(\"Team\")", "|| \"\""), async M => { const v = await defaultVerdicts({ tj: M }); return v.pl.none[0] !== DW.pl.team; }],
    ["tnp29", "team-join.js", "team-fill-own", l => l.replace("name || teamDefaultName(lead)", "teamDefaultName(lead) || name"), async M => { const v = await defaultVerdicts({ tj: M }); return v.pl.named[3].indexOf(DW.pl.goneNamed) < 0; }],
    ["tnp30", "team-join.js", "team-after-zespol", l => l.replace("if(!name && uiLang()===\"pl\")", "if(false)"), async M => { const v = await defaultVerdicts({ tj: M }); return v.pl.gone.indexOf(DW.pl.gone) < 0; }],
    ["tnp31", "signin.js", "signin-team-default", l => l.replace("teamDefaultName(team.lead) || ", ""), async M => { const v = await pageScene({ lead: "Stanislaw Nowak" }, "pl", { sg: M }); return v.parts !== DW.pl.s; }],
    ["tnp7", "catalog-offer.js", "library-team-name", l => l.replace("teamNameOf(on[0])", "\"\""), async M => { const v = await pageScene({ lead: "Ada", name: "Sales desk" }, "en", { co: M }); return v.library !== W.en.lib; }],
  ];
  const SHELL_PLANTS = [
    ["tnp8", "shell-team-name-hidden", l => l.replace(" || TEAM_NAME_HIDDEN_RE.test(name)", ""), async api => api.teamNameOf("Sales\ndesk".replace("\n", "\u2028")) === "" && api.teamNameOf("x\u202ey") === ""],
    ["tnp9", "shell-team-name-space", l => l.replace("name !== name.replace(/\\s+/g, \" \").trim() || ", ""), async api => api.teamNameOf("Sales  desk") === ""],
    ["tnp10", "shell-team-name-long", l => l.replace("> TEAM_NAME_MAX", "> TEAM_NAME_MAX * 2"), async api => api.teamNameOf("x".repeat(61)) === ""],
    ["tnp22", "shell-team-name-marks", l => l.replace("TEAM_NAME_MARKS_RE.test(name)", "false"), async api => api.teamNameOf("a\u0301\u0302\u0303") === ""],
    ["tnp23", "shell-team-name-blank", l => l.replace("TEAM_NAME_SEEN_RE.test(name) ? name", "true ? name"), async api => api.teamNameOf("!!!") === ""],
    ["tnp24", "elsewhere-team-name", l => l.replace("shown.name ? shown.name : ", ""), "elsewhere"],
    ["tnp11", "team-name-kept", l => l.replace("if (teamNameOf(v.name)) o.name = v.name;", "if (v.name) o.name = v.name;"), null],
    ["tnp12", "team-name-heed", l => l.replace("if (name) teamShown[r.team].name = name;", "if (name) {}"), null],
    ["tnp13", "team-name-row", l => l.replace("if (shown.name) row.name = shown.name;", "if (false) {}"), null],
  ];
  if (PLANTS_OFF) for (const p of PLANT_LIST.concat(SHELL_PLANTS, [["tnp32"], ["tnp33"]])) skip(p[0] + " a plant lifted");
  else {
    for (const [id, file, tag, swap, red] of PLANT_LIST) {
      let detail = "";
      try { detail = (await red(await pageFrom(lifted(TEXT(file), tag, swap)))) ? "the check turned red" : "the check stayed green"; }
      catch (e) { detail = "threw " + e.message; }
      check(detail === "the check turned red", id + " lifting plant:" + tag + " in a copy of " + file + ": " + detail);
    }
    /* tnp32 and tnp33: the engine's Polish rules under team-join.js. Letters: plant:pl-letters lifted in polish.js and the desk's own
       plFirstName taken off, so no step restores them. Ingrid: her row taken from the name table, so the masculine rule declines her. */
    for (const [id, what, polSwap, tjSwap, red] of [
      ["tnp32", "Polish letters", t => lifted(t, "pl-letters", l => l.replace("return plFirstName(typed);", "return typed;")),
        t => lifted(t, "team-default-pl", l => l.replace("plGenitive(plFirstName(first))", "plGenitive(first)")), v => v.pl.s[0] !== DW.pl.s],
      ["tnp33", "Ingrid's table row", t => { const n = t.replace("Ingrid:Ingrid:Ingrid ", ""); if (n === t) throw new Error("no Ingrid row"); return n; },
        t => t, v => v.pl.ig[0] !== DW.pl.ig],
    ]) {
      let detail = "";
      try {
        const pol = "data:text/javascript;base64," + Buffer.from(polSwap(TEXT("polish.js"))).toString("base64");
        const tj = tjSwap(TEXT("team-join.js")).split('from "./polish.js"').join('from "' + pol + '"');
        if (tj.indexOf(pol) < 0) throw new Error("team-join.js does not import ./polish.js");
        detail = red(await defaultVerdicts({ tj: await pageFrom(tj) })) ? "the check turned red" : "the check stayed green";
      } catch (e) { detail = "threw " + e.message; }
      check(detail === "the check turned red", id + " lifting " + what + " in a copy of polish.js under team-join.js: " + detail);
    }
    for (const [id, tag, swap, red] of SHELL_PLANTS) {
      let detail = "";
      try {
        const src = lifted(SRC, tag, swap);
        let turned = false;
        if (red === "elsewhere") { const s = await deskScene(src, [[1, "Sales desk"], [2, "Sales desk", null, RELAY_ELSEWHERE]]); turned = !awaySaid(s).some(l => l.indexOf("Sales desk") >= 0); }
        else if (red) turned = await red(loadDesk(path.join(LAB, "plant-" + id), src).api) === false;
        else if (tag === "team-name-kept") { const s = await deskScene(src, [[1, "Sales desk"], [2, "Sales desk", FORGE]], "Sales\ndesk"); turned = nameOf(s.after) !== null; }
        else { const s = await deskScene(src, [[1, "Sales desk"]]); turned = nameOf(s.rows[0]) !== "Sales desk"; }
        detail = turned ? "the check turned red" : "the check stayed green";
      } catch (e) { detail = "threw " + e.message; }
      check(detail === "the check turned red", id + " lifting plant:" + tag + " in a copy of shell/main.js: " + detail);
    }
  }
} catch (e) {
  check(false, "harness: " + (e && e.stack ? e.stack : e));
}

console.log("#counts checks=" + asserted + " skipped=" + skipped + " failed=" + failed + " expected=" + EXPECTED + " (reg stand " + (regStand.held() ? "held" : "not held") + ")");
if (asserted + skipped < EXPECTED) {
  console.log("SUITE DID NOT COMPLETE: " + (asserted + skipped) + " of " + EXPECTED + " checks ran");
  process.exit(78);
}
console.log(failed ? "  RESULT: FAIL " + failed + " of " + asserted : "  RESULT: ok " + asserted + " check(s)");
process.exit(Math.min(failed, 63));
