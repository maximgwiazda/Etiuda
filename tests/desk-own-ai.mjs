/* The desk's optional customer model: machine policy, the one switch in Settings, its line, the mark and the sentences.
 *
 *   node tests/desk-own-ai.mjs        exit code is the number of failed checks, capped at 63
 *
 * THE SHELL'S PART IS SLICED, as tests/join-policy.mjs slices it: policyValues and the desk's own declarations are cut out of
 * shell/main.js and run on invented export text and a scratch folder for the desk's files. No leg sends.
 *   da1 machine policy's four values and the desk's switch are read, a value that cannot be used is left out alone, and the
 *       team's values beside them are still taken
 *   da2 what the values make: the address a request would go to, a rejected address, a key with no service, the switch off
 *   da4 the policy's key is never in what Settings is told, while deskAiConfig does hand it on
 *   da5 deskAiConfig is null while the option is off or incomplete, and hands four fields alone
 *   da6 the services' published addresses are one table, shell/desk-ai.cjs's, which deskAiConfig reads
 * THE PAGE'S PART runs the built engine in headless Chrome, beside a stand-in host that answers as the shell would:
 *   db1 the one row's states, each in its own words in English and Polish, with no choice of model, no fields and no test
 *   db2 the one switch tells the shell for suggestions and search alike, and the line says nothing goes out while it is off
 *   db2u a switch whose write failed shows what holds, says it could not be saved, and holds off
 *   db3 the mark beside the search box is there only while the organisation's model ranks and the switch is on, its words
 *       shed under 720 px with its sentence kept in its title, and says when the shell has paused its asks or says the
 *       service is usually slower than 4 seconds (`slow`, from shell/desk-ai.cjs)
 *   db4 every sentence the string table holds that says the model's text stays on this computer or is never sent, found
 *       by search and held to a read list, is drawn only while the built-in model ranks, on every screen that draws one, in
 *       both languages
 *   db5 the AI section is there wherever a model can rank, the built-in model absent and the organisation's on included
 *   db6 the AI section's lede and line follow the switch moved on the open page
 *   db11 a desk that cannot be read, or that a later Etiuda saved, answers off everywhere
 * No leg starts the desk app, reads the registry or reaches the network. The values are invented.
 */
process.removeAllListeners("warning");
process.on("warning", () => {});

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { shellText, shellFiles, shellJoin, fileOf } from "./shell-code.cjs";
import { dropLabWhenGreen } from "./lab-owner.mjs";

const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const E = require("./engine.js");
const { seatPage } = require("./seat-page.js");

const PLANTS_OFF = process.env.ETIUDA_PLANTS === "off";
const FACTS = require("../shell/embed/core.cjs").MODEL_FACTS;
let failed = 0, asserted = 0, notRun = 0;
function check(ok, line, detail) {
  asserted++;
  if (ok) console.log("  ok   " + line);
  else { failed++; console.log("  FAIL " + line + (detail === undefined ? "" : ": " + JSON.stringify(detail))); }
}
function skipPlant(line) { notRun++; console.log("  NOT RUN " + line); }

/* ============================================================================================================================
   The shell's part.
   ============================================================================================================================ */
function sliceDecl(src, marker) {
  src = fileOf(src, marker);
  const at = src.indexOf(marker);
  if (at < 0) throw new Error("no " + JSON.stringify(marker) + " in shell/main.js");
  if (src.indexOf(marker, at + 1) >= 0) throw new Error(JSON.stringify(marker) + " is in shell/main.js twice");
  const isFn = marker.startsWith("function");
  let par = 0, brk = 0, brc = 0, sawBrace = false;
  for (let i = at; i < src.length; i++) {
    const ch = src[i];
    if (ch === "(") par++; else if (ch === ")") par--;
    else if (ch === "[") brk++; else if (ch === "]") brk--;
    else if (ch === "{") { brc++; sawBrace = true; }
    else if (ch === "}") {
      brc--;
      if (isFn && sawBrace && !par && !brk && !brc) return src.slice(at, i + 1);
    } else if (ch === ";" && !par && !brk && !brc && !isFn) return src.slice(at, i + 1);
  }
  throw new Error("an unterminated declaration: " + marker);
}
const SRC = shellText(ROOT);
/* The adapter module, the one table of the services' published addresses, as the shell requires it; or a copy with one edit. */
const DESK_AI_SRC = fs.readFileSync(path.join(ROOT, "shell", "desk-ai.cjs"), "utf8");
function deskAiModule(src) {
  const mod = { exports: {} };
  new Function("require", "module", "exports", src)(require, mod, mod.exports);
  return mod.exports;
}
const DESK_AI_MODULE = deskAiModule(DESK_AI_SRC);
const POLICY = ["const POLICY_KEY =", "const POLICY_LEAD_RE =", "const POLICY_HEAD =", "const POLICY_EXPORT_LINE =",
  "function policyValues(", "function policyRegSz(", "function policyLeadOk(",
  "function policyNoUpdate(", "function joinPolicyFacts("];
const DESK_AI = ["const DESK_AI_SERVICES =", "const DESK_AI_MODEL_MAX =", "const DESK_AI_KEY_MAX =", "const DESK_AI_CONTROL_RE =",
  "function deskAiService(", "function deskAiEndpointShape(", "function deskAiPolicyFrom(", "function deskAiJoin(",
  "function deskAiReadyOf(", "function deskAiAnswer(", "function deskAiPath(", "function deskAiPolicy(", "function deskAiConfig(",
  "function deskAiSettings("];
const NAMES = ["policyValues", "joinPolicyFacts", "deskAiPolicyFrom", "deskAiJoin", "deskAiConfig", "deskAiSettings"];

const scratch = fs.mkdtempSync(path.join(os.tmpdir(), "etiuda-own-ai-"));
dropLabWhenGreen(scratch, "desk-own-ai");
let dirN = 0;
/* One shell per scenario: a fresh user-data folder and the policy text as reg export would write it. */
function shell(policyText, opts) {
  const o = opts || {};
  const dir = path.join(scratch, "u" + (++dirN));
  fs.mkdirSync(dir);
  const body = POLICY.concat(DESK_AI).map(m => sliceDecl(SRC, m)).join("\n");
  const policyRead = { values: null };
  const params = ["path", "app", "fs", "readJoinPolicy", "joinPolicyRead", "harnessLaunch", "deskAi"];
  const S = new Function(...params, body + "\nreturn { " + NAMES.join(", ") + " };")(
    path, { getPath: () => dir }, fs, () => ({}), policyRead, () => o.harness === true, o.deskAi || DESK_AI_MODULE);
  policyRead.values = policyText ? S.policyValues(policyText) : null;
  return Object.assign(S, { dir: dir });
}
/* The export's text, rows of [name, type, value], as tests/join-policy.mjs writes it. */
const REG_HEAD = "HKEY_LOCAL_MACHINE\\SOFTWARE\\Policies\\Etiuda";
const regEsc = s => s.replace(/\\/g, "\\\\").replace(/"/g, "\\\"");
function exportText(rows) {
  const line = ([n, t, v]) => "\"" + regEsc(n) + "\"=" + (t === "REG_DWORD" ? "dword:" + (Number(v) >>> 0).toString(16).padStart(8, "0") : "\"" + regEsc(v) + "\"");
  return ["Windows Registry Editor Version 5.00", "", "[" + REG_HEAD + "]"].concat(rows.map(line), [""]).join("\r\n") + "\r\n";
}
const KEY_POLICY = "pk-planted-policy-4410-qq";
const ORG = [["AiProvider", "REG_SZ", "anthropic"], ["AiEndpoint", "REG_SZ", "https://gateway.example/v1/messages"],
  ["AiModel", "REG_SZ", "model-a"], ["AiKey", "REG_SZ", KEY_POLICY]];
/* No window of eight characters of the key anywhere in `text`. */
const holdsKey = (text, key) => { for (let i = 0; i + 8 <= key.length; i++) if (String(text).includes(key.slice(i, i + 8))) return true; return false; };

let loadError = "";
try { shell(""); } catch (e) { loadError = (e && e.message) || String(e); }

{ /* da1 */
  const problems = [];
  if (loadError) problems.push(loadError);
  else {
    const read = rows => shell(exportText(rows)).deskAiPolicyFrom(shell(exportText(rows)).policyValues(exportText(rows)));
    const all = read(ORG.concat([["DeskOrganisationModel", "REG_DWORD", 1]]));
    if (all.on !== true || all.provider !== "anthropic" || all.endpoint !== "https://gateway.example/v1/" || all.model !== "model-a"
        || all.key !== KEY_POLICY || all.ignored.length) problems.push("all five " + JSON.stringify(Object.assign({}, all, { key: all.key === KEY_POLICY })));
    const sw = [[["DeskOrganisationModel", "REG_DWORD", 0], false], [["DeskOrganisationModel", "REG_SZ", "1"], true],
      [["DeskOrganisationModel", "REG_SZ", ""], null], [null, null]];
    for (const [row, want] of sw) {
      const got = read(row ? [row] : []);
      if (got.on !== want || got.ignored.length) problems.push("switch " + JSON.stringify(row) + " read " + got.on);
    }
    const alone = [
      [["AiProvider", "REG_SZ", "nosuch"], "AiProvider", g => g.provider === "" && g.model === "model-a" && g.key === KEY_POLICY],
      [["AiEndpoint", "REG_SZ", "http://gateway.example/v1/"], "AiEndpoint", g => g.endpoint === "" && g.provider === "anthropic"],
      [["AiEndpoint", "REG_SZ", "https://user@gateway.example/v1/"], "AiEndpoint", g => g.endpoint === "" && g.model === "model-a"],
      [["AiModel", "REG_DWORD", 7], "AiModel", g => g.model === "" && g.provider === "anthropic"],
      [["DeskOrganisationModel", "REG_DWORD", 2], "DeskOrganisationModel", g => g.on === null && g.key === KEY_POLICY],
    ];
    for (const [bad, name, rest] of alone) {
      const rows = ORG.filter(r => r[0] !== bad[0]).concat([bad]);
      const got = read(rows);
      if (got.ignored.join() !== name || !rest(got)) problems.push(name + " " + JSON.stringify(got.ignored));
    }
    const S = shell("");
    const team = S.joinPolicyFacts(exportText([["TeamFolder", "REG_SZ", "D:\\Quay\\team"], ["LeadKey", "REG_SZ", "ab".repeat(32)]].concat(ORG,
      [["DeskOrganisationModel", "REG_DWORD", 1]])));
    /* Was: the team's pair, TeamFolder and LeadKey, taken beside them. Now: a team works over the relay only, so TeamFolder is not
       read (tests/folder-team-held.mjs fth7) and LeadKey is still taken beside them. */
    if (team.folder || team.lead !== "ab".repeat(32) || !team.values) problems.push("team values beside them " + team.folder);
  }
  check(!problems.length, "da1 policy reads AiProvider, AiEndpoint, AiModel, AiKey and DeskOrganisationModel; a value it cannot use is left out alone, "
    + "and the team's LeadKey beside them is still taken, its TeamFolder not read: " + (problems.join("; ") || "four values, four switch shapes, five bad values"));
}

{ /* da2 */
  const problems = [];
  if (loadError) problems.push(loadError);
  else {
    const S = shell("");
    const org = { on: true, provider: "anthropic", endpoint: "", model: "m", key: "k", ignored: [] };
    const j = S.deskAiJoin(org);
    if (j.endpoint !== "https://api.anthropic.com/v1/" || !j.on || j.keyNoService) problems.push("the service's own address " + JSON.stringify(j));
    const own = S.deskAiJoin(Object.assign({}, org, { endpoint: "https://gateway.example/v1/" }));
    if (own.endpoint !== "https://gateway.example/v1/") problems.push("policy's address " + own.endpoint);
    const bad = S.deskAiJoin(Object.assign({}, org, { ignored: ["AiEndpoint"] }));
    if (bad.endpoint !== "") problems.push("a rejected address fell back to " + bad.endpoint);
    const bare = S.deskAiJoin(Object.assign({}, org, { provider: "" }));
    if (!bare.keyNoService || bare.endpoint !== "") problems.push("a key with no service " + JSON.stringify(bare));
    for (const on of [false, null]) if (S.deskAiJoin(Object.assign({}, org, { on })).on !== false) problems.push("switch " + on);
  }
  check(!problems.length, "da2 policy's values make the address a request goes to, a rejected one going nowhere, a key with no service named as such, "
    + "and the option on only where the switch says 1: " + (problems.join("; ") || "five joins"));
}

{ /* da4 */
  const problems = [];
  if (loadError) problems.push(loadError);
  else {
    const P = shell(exportText(ORG.concat([["DeskOrganisationModel", "REG_DWORD", 1]])));
    if (holdsKey(JSON.stringify(P.deskAiSettings()), KEY_POLICY)) problems.push("the policy's key in the answer");
    if (!P.deskAiSettings().ready || P.deskAiSettings().host !== "gateway.example") problems.push("told " + JSON.stringify(P.deskAiSettings()));
    const pc = P.deskAiConfig();
    if (!pc || pc.key !== KEY_POLICY || pc.endpoint !== "https://gateway.example/v1/") problems.push("the policy's config " + JSON.stringify(pc && pc.endpoint));
  }
  check(!problems.length, "da4 the key is never in what Settings is told, while deskAiConfig hands it on: " + (problems.join("; ") || "one key, two answers"));
}

{ /* da5 */
  const problems = [];
  if (loadError) problems.push(loadError);
  else {
    const on = ["DeskOrganisationModel", "REG_DWORD", 1];
    const c = shell(exportText(ORG.concat([on]))).deskAiConfig();
    if (!c || Object.keys(c).sort().join() !== "endpoint,key,model,provider") problems.push("on " + JSON.stringify(c && Object.keys(c)));
    for (const [why, rows] of [["no switch", ORG], ["switch off", ORG.concat([["DeskOrganisationModel", "REG_DWORD", 0]])]]
      .concat(["AiProvider", "AiModel", "AiKey"].map(n => ["no " + n, ORG.filter(r => r[0] !== n).concat([on])]))) {
      if (shell(exportText(rows)).deskAiConfig() !== null) problems.push(why + " gave a config");
    }
    if (shell(exportText(ORG.concat([on])), { harness: true }).deskAiConfig() !== null) problems.push("a harness launch gave a config");
  }
  check(!problems.length, "da5 deskAiConfig is null while the option is off or anything a request needs is missing, and hands four fields: "
    + (problems.join("; ") || "one on, six off"));
}

{ /* da6 */
  const problems = [];
  if (loadError) problems.push(loadError);
  else {
    const PLANTED = "https://planted.example/v1/";
    const at = 'endpoint: "https://generativelanguage.googleapis.com/v1/"';
    if (DESK_AI_SRC.split(at).length !== 2) problems.push("the module's Google line is not there once");
    else {
      const copy = deskAiModule(DESK_AI_SRC.replace(at, 'endpoint: "' + PLANTED + '"'));
      const c = shell(exportText([["DeskOrganisationModel", "REG_DWORD", 1], ["AiProvider", "REG_SZ", "google"], ["AiModel", "REG_SZ", "m"],
        ["AiKey", "REG_SZ", KEY_POLICY]]), { deskAi: copy }).deskAiConfig();
      if (!c || c.endpoint !== PLANTED) problems.push("deskAiConfig's Google address " + JSON.stringify(c && c.endpoint));
    }
    /* The shell's code but desk-ai.cjs, the table's own file (tests/shell-code.cjs). */
    const notTable = shellJoin(shellFiles(SRC).filter(([n]) => n !== "desk-ai.cjs"));
    for (const host of ["api.openai.com", "api.anthropic.com", "generativelanguage.googleapis.com"]) {
      if (notTable.indexOf(host) > -1) problems.push("shell/main.js names " + host);
    }
  }
  check(!problems.length, "da6 the services' published addresses are one table, the adapter module's, and deskAiConfig reads it: "
    + (problems.join("; ") || "an address planted in the module followed"));
}

/* ============================================================================================================================
   The page's part.
   ============================================================================================================================ */
const puppeteer = require("puppeteer-core");
const PRIO = E.belowNormal();
console.log("       this run at " + (PRIO.below ? "below-normal" : "priority " + PRIO.priority) + " priority");
const lab = fs.mkdtempSync(path.join(os.tmpdir(), "etiuda-own-ai-page-"));
dropLabWhenGreen(lab, "desk-own-ai");
fs.copyFileSync(E.ENGINE_PATH, path.join(lab, "etiuda.html"));
const url = "file:///" + path.join(lab, "etiuda.html").replace(/\\/g, "/");
const sleep = ms => new Promise(r => setTimeout(r, ms));
const BUILTIN = { on: false, ready: false, provider: "", host: "", model: "", keyNoService: false, ignored: [] };
const ORG_ON = { on: true, ready: true, provider: "openai", host: "api.openai.com", model: "m-own", keyNoService: false, ignored: [] };
let browser = null;

/* `desk`, where given, is a desk in a file this build cannot read ("unread") or that a later Etiuda saved ("newer"); either
   way the stand-in takes Quick replies' asks as the shell would. */
async function boot(lang, desk) {
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 900, deviceScaleFactor: 1 });
  await page.evaluateOnNewDocument((first, lang, facts, desk) => {
    try { for (const [k, v] of [["eTourDone_v3", "1"], ["eTourInvite_v3", "1"], ["eFirstSigninSeen", "1"], ["eAgent", "Bench Agent"], ["eNameAsked", "1"], ["eUiLang", lang]]) localStorage.setItem(k, v); } catch (e) {}
    window.__ai = { settings: first, told: [], listeners: [], facts };
    window.E_HOST = {
      platform: "win32", catalogFolder: "", catalogFile: "", catalogIn: "", catalogBuiltIn: false,
      catalogFiles: () => Promise.resolve([]), onCatalogFile: () => {}, onCatalogListing: () => {},
      aiState: () => ({ model: window.__ai.model !== false, facts: window.__ai.facts, broken: window.__ai.broken === true }),
      setAi: on => window.__ai.told.push(["ai", on]), setSearchAi: on => window.__ai.told.push(["search", on]),
      hotkeyState: () => ({ accel: "Control+Shift+Space", taken: false, def: "Control+Shift+Space" }), setHotkey: () => Promise.resolve({ ok: true }),
      searchPrepare: () => Promise.resolve({ ready: false, skipped: true }), searchRank: () => Promise.resolve(null),
      deskAiSettings: () => JSON.parse(JSON.stringify(window.__ai.settings)),
      onAiRanking: fn => window.__ai.listeners.push(fn),
    };
    if (desk) Object.assign(window.E_HOST, {
      deskRead: desk === "unread" ? () => { throw new Error("cannot be read"); } : () => "",
      deskSave: () => false,
      deskNewer: () => (desk === "newer" ? JSON.stringify({ app: "9.0.0", schema: 999 }) : ""),
      onPickAsk: fn => { window.__pick = fn; },
    });
  }, BUILTIN, lang || "en", FACTS, desk || "");
  await seatPage(page);
  await page.goto(url, { waitUntil: "load", timeout: 60000 });
  await page.waitForFunction(() => typeof openSettings === "function" && !!document.getElementById("orgMark")
    && !document.querySelector(".e-launch-veil"), { timeout: 30000 });
  return page;
}
const setHost = (page, st) => page.evaluate(s => { window.__ai.settings = JSON.parse(JSON.stringify(s)); }, st);
const ranked = (page, outcome) => page.evaluate(o => { window.__ai.listeners.forEach(fn => fn(o)); }, outcome || { ranking: "organisation", failures: 0, pausedUntil: 0 });
const markNow = page => page.evaluate(() => {
  const m = document.getElementById("orgMark"), w = m && m.querySelector(".om-words"), d = m && m.querySelector(".om-dot");
  const shown = el => !!el && getComputedStyle(el).display !== "none" && el.getBoundingClientRect().width > 0;
  return { there: shown(m), words: shown(w), text: w ? w.textContent : "", dot: shown(d), title: m ? m.title : "", label: m ? m.getAttribute("aria-label") || "" : "" };
});
/* The string table, English to Polish, read from the source as db4 reads it, so a leg compares with a sentence the table holds. */
const TABLE = fs.readFileSync(path.join(ROOT, "src", "modules", "ui-lang.js"), "utf8").split("\n")
  .map(l => /^\s*"((?:[^"\\]|\\.)*)":"((?:[^"\\]|\\.)*)",?\s*$/.exec(l)).filter(Boolean)
  .map(m => ({ en: JSON.parse("\"" + m[1] + "\""), pl: JSON.parse("\"" + m[2] + "\"") }));
const bodyText = page => page.evaluate(() => {
  const box = document.getElementById("setBody");
  if (!box) return "";
  return box.textContent + " " + [...box.querySelectorAll("[title]")].map(e => e.getAttribute("title")).join(" ");
});

try {
  browser = await puppeteer.launch({ executablePath: E.browserPath("chrome"), headless: true, args: ["--hide-scrollbars"], protocolTimeout: 120000 });
  const page = await boot("en");
  const closeTab = () => page.evaluate(() => { try { if (typeof closeScreenTab === "function") closeScreenTab("settings"); } catch (e) {} });

  /* db1: the row's states. */
  const rowNow = () => page.evaluate(() => {
    const box = document.getElementById("setBody"), r = box && box.querySelector('[data-row="aiuse"]');
    const line = r && r.querySelector(".set-label small:not(.set-unsaved)"), pill = box && box.querySelector(".ai-state");
    const on = r && r.querySelector(".set-seg button.on");
    return { label: r ? r.querySelector(".set-label").firstChild.textContent : "", line: line ? line.textContent : "", on: on ? on.getAttribute("data-val") : "",
      unsaved: r && r.querySelector(".set-unsaved") ? r.querySelector(".set-unsaved").textContent : "",
      pill: pill && getComputedStyle(pill).display !== "none" ? pill.textContent : "",
      gone: !box.querySelector('[data-row="orgmodel"], .om-fields, #omTest, [data-row="aisuggest"], [data-row="aisearch"]') };
  });
  const openAi = async () => { await closeTab(); await page.evaluate(() => openSettings("ai")); await sleep(150); };
  const lang2 = async l => { await page.evaluate(x => { localStorage.setItem("eUiLang", x); try { setUiLang(x); } catch (e) {} }, l); };
  const OK_OUTCOME = { ranking: "organisation", failures: 0, pausedUntil: 0, slow: false, why: "" };
  const failedAs = why => ({ ranking: "builtin", failures: 1, pausedUntil: 0, slow: false, why });
  const SENT = "The search text, the selected message the suggestions are made from and up to 12 short pieces of the replies being ranked are sent to api.openai.com, and nowhere else.";
  const STATES = [
    ["the built-in model, no service set", BUILTIN, OK_OUTCOME, {}, "The built-in model works on this computer only.", "Ready, on this computer"],
    ["set by the organisation", ORG_ON, OK_OUTCOME, {}, SENT, "Ready, at api.openai.com"],
    ["not reachable", ORG_ON, failedAs("unreached"), {}, [SENT, "api.openai.com cannot be reached, so the built-in model ranks on this computer."], ""],
    ["refusing", ORG_ON, failedAs("refused"), {}, [SENT, "api.openai.com is refusing the requests, so the built-in model ranks on this computer."], ""],
    ["not reachable, no built-in", ORG_ON, failedAs("unreached"), { model: false }, [SENT, "api.openai.com cannot be reached, so search and suggestions match words only."], ""],
    ["refusing, no built-in", ORG_ON, failedAs("refused"), { model: false }, [SENT, "api.openai.com is refusing the requests, so search and suggestions match words only."], ""],
    ["set incompletely", Object.assign({}, ORG_ON, { ready: false, host: "" }), OK_OUTCOME, {}, "Until the service, its address, the model and the key are filled in, the built-in model ranks on this computer.", "Ready, on this computer"],
    ["a key with no service", Object.assign({}, ORG_ON, { ready: false, host: "", keyNoService: true }), OK_OUTCOME, {}, "The organisation has set an AI service key without naming the service, so it cannot be used. Its IT department can name it.", "Ready, on this computer"],
    ["a value ignored", Object.assign({}, ORG_ON, { ready: false, host: "", ignored: ["AiEndpoint"] }), OK_OUTCOME, {}, "Group Policy names an AI service setting Etiuda Desk cannot use, so it is ignored: AiEndpoint", "Ready, on this computer"],
  ];
  const runDb1 = async () => {
    const problems = [];
    for (const lang of ["en", "pl"]) {
      await lang2(lang);
      for (const [name, st, outcome, state, en, pill] of STATES) {
        await page.evaluate(m => { window.__ai.model = m; }, state.model !== false);
        await setHost(page, st); await ranked(page, outcome); await openAi();
        const got = await rowNow();
        /* A line of two sentences is each sentence of the table, a space between. */
        const want = [].concat(en).map(one => {
          if (lang === "en") return one;
          const row = TABLE.find(r => r.en === one.split("api.openai.com").join("{HOST}").split("AiEndpoint").join("{NAME}"));
          return row ? row.pl.split("{HOST}").join("api.openai.com").split("{NAME}").join("AiEndpoint") : "(no row)";
        }).join(" ");
        if (got.line !== want || got.on !== "on" || !got.gone) problems.push(lang + " " + name + ": " + JSON.stringify(got));
        if (lang === "en" && state.model !== false && got.pill !== pill) problems.push(name + " pill " + JSON.stringify(got.pill));
      }
    }
    await page.evaluate(() => { window.__ai.model = true; });
    await lang2("en"); await ranked(page, OK_OUTCOME);
    return problems;
  };
  {
    const problems = await runDb1();
    check(!problems.length, "db1 the one row says in its own words, in English and Polish, where the text goes: built-in, the organisation's, not "
      + "reachable, refusing, incomplete, a key with no service and an ignored value, with no choice of model, fields or test: "
      + (problems.slice(0, 3).join("; ") || STATES.length + " states, two languages"));
  }

  /* db2: one switch, both halves. */
  const press = async val => {
    await page.evaluate(v => { const b = document.querySelector('#setBody [data-row="aiuse"] .set-seg button[data-val="' + v + '"]'); if (b) b.click(); }, val);
    await sleep(200);
  };
  const told = () => page.evaluate(() => { const t = window.__ai.told.splice(0); return [...new Set(t.map(x => x.join(":")))].sort().join(); });
  {
    const problems = [];
    await page.evaluate(() => { localStorage.removeItem("eAiOff"); });
    await setHost(page, ORG_ON); await openAi(); await told();
    await press("off");
    const off = await rowNow(), offTold = await told(), mark = await markNow(page);
    if (offTold !== "ai:false,search:false") problems.push("off told the shell " + offTold);
    if (off.on !== "off" || off.line !== "Off, it matches words only." || off.pill !== "Switched off" || mark.there) problems.push("off " + JSON.stringify([off, mark.there]));
    if (await page.evaluate(() => localStorage.getItem("eAiOff")) !== "1") problems.push("off not stored");
    await openAi();
    if ((await rowNow()).on !== "off") problems.push("the page drawn again shows it on");
    await told();
    await press("on");
    const on = await rowNow(), onTold = await told();
    if (onTold !== "ai:true,search:true" || on.on !== "on" || on.line.indexOf("api.openai.com") < 0 || !(await markNow(page)).there) problems.push("on " + JSON.stringify([onTold, on]));
    check(!problems.length, "db2 the one switch tells the shell for suggestions and search alike, and off the line says it matches words only and no "
      + "mark stands: " + (problems.join("; ") || "off, drawn again, on"));
  }
  {
    const problems = [];
    await setHost(page, ORG_ON); await openAi(); await told();
    await page.evaluate(() => { window.__setItem = Storage.prototype.setItem; Storage.prototype.setItem = function () { throw new Error("full"); }; });
    await press("off");
    const off = await rowNow(), offTold = await told();
    if (off.on !== "off" || off.unsaved !== "That setting could not be saved." || offTold !== "ai:false,search:false") problems.push("off " + JSON.stringify([off, offTold]));
    await page.evaluate(() => { Storage.prototype.setItem = window.__setItem; });
    await press("on"); await press("off"); await press("on");
    if ((await rowNow()).unsaved) problems.push("said after a write that landed");
    check(!problems.length, "db2u a switch turned off whose write failed says it could not be saved and holds off: " + (problems.join("; ") || "failed, then saved"));
  }

  /* db3 */
  {
    const problems = [];
    await closeTab();
    await setHost(page, BUILTIN); await ranked(page);
    if ((await markNow(page)).there) problems.push("there while built-in");
    await setHost(page, Object.assign({}, ORG_ON, { ready: false })); await ranked(page);
    if ((await markNow(page)).there) problems.push("there while incomplete");
    await setHost(page, ORG_ON); await ranked(page);
    const on = await markNow(page);
    if (!on.there || !on.words || on.text !== "organisation's model" || !on.title.includes("api.openai.com") || on.label !== on.title || on.dot)
      problems.push("on " + JSON.stringify(on));
    await page.setViewport({ width: 700, height: 900, deviceScaleFactor: 1 }); await sleep(150);
    const narrow = await markNow(page);
    if (!narrow.there || narrow.words || !narrow.label.includes("api.openai.com")) problems.push("700 px " + JSON.stringify(narrow));
    await page.setViewport({ width: 1280, height: 900, deviceScaleFactor: 1 }); await sleep(150);
    await ranked(page, { ranking: "builtin", failures: 3, pausedUntil: Date.now() + 60000 });
    const paused = await markNow(page);
    if (!paused.there || !paused.dot || !/not answering/.test(paused.text) || !/built-in model ranks/.test(paused.title)) problems.push("paused " + JSON.stringify(paused));
    await ranked(page, { ranking: "organisation", failures: 0, pausedUntil: 0 });
    if ((await markNow(page)).dot) problems.push("the dot stayed after an answer");
    await ranked(page, { ranking: "organisation", failures: 0, pausedUntil: 0, slow: true });
    const slow = await markNow(page);
    if (!slow.there || slow.dot || !/too slow to reorder/.test(slow.text) || !/more than 4 seconds/.test(slow.title)) problems.push("slow " + JSON.stringify(slow));
    await ranked(page, { ranking: "organisation", failures: 0, pausedUntil: 0, slow: false });
    if (/too slow/.test((await markNow(page)).text)) problems.push("still too slow once the shell says slow is false");
    await page.evaluate(() => { localStorage.setItem("eAiOff", "1"); });
    await ranked(page);
    if ((await markNow(page)).there) problems.push("there with the switch off, when nothing is sent");
    await page.evaluate(() => { localStorage.removeItem("eAiOff"); });
    await ranked(page);
    if (!(await markNow(page)).there) problems.push("not back with the switch on");
    check(!problems.length, "db3 the mark is there only while the organisation's model ranks, an icon alone at 700 px with its sentence kept, and says "
      + "when the asks are paused or the median wait is too long, and is absent while the switch is off: " + (problems.join("; ") || "eleven states"));
  }

  /* db4: every sentence that says the model's text stays on this computer or is never sent, found by search in the string
     table, is drawn only while the built-in model ranks. The search: a row whose English or Polish names this or the
     agent's computer, staying, keeping, leaving or not being sent, or local, and names the model, the message or the search.
     What it finds is held to the lists below, so a new sentence it finds stops this leg until it is read and listed; the
     first list is the known positive, the claims a screen draws. */
  {
    const problems = [];
    const LOCAL = /this computer|your computer|leaves|never kept|never sent|not sent|nothing is sent|sends nothing|sending nothing|stays|kept here|local/i;
    const LOCAL_PL = /tym komputerze|tego komputera|twoim komputerze|nie opuszcza|nie jest wysyłan|niewysyłan|nie wysyła|nie trafia|zostaje|pozostaje|przechowywan|lokaln/i;
    const SUBJECT = /model|message|search|selected words|words selected/i, SUBJECT_PL = /model|wiadomoś|wyszuk|zaznaczony tekst na tym|tekście zaznaczonym/i;
    /* The lede, the card's Runs line and the switch's line while the built-in model ranks. */
    const CLAIMS = ["The model that suggests scenarios and searches by meaning, and what it does on this computer.", "The model runs on this computer's processor.",
      "The built-in model works on this computer only."];
    /* True whenever they are drawn, and not drawn while the organisation's model ranks and answers: the unavailable card, the
       pause's line, the too-slow line ("the built-in model's order stands"), the incomplete setting's line, a failed ask's. */
    const TRUE_WHEN_DRAWN = ["The built-in model is not available on this computer.", "{HOST} has not answered three times in a row, so the built-in model ranks on this computer",
      "{HOST} usually takes more than 4 seconds to answer", "Until the service, its address, the model and the key are filled in",
      "{HOST} cannot be reached, so the built-in model", "{HOST} is refusing the requests, so the built-in model"];
    /* The person's own switch for rewording says only that, turned off, nothing is sent by Reword or Your own words?; it is drawn only
       where the organisation's model is in force (db9). */
    const TRUE_WITH_ORG = ["Paraphrase on a reply and Your own words? in Quick replies send the text and the instruction"];
    const found = fs.readFileSync(path.join(ROOT, "src", "modules", "ui-lang.js"), "utf8").split("\n")
      .map(l => /^\s*"((?:[^"\\]|\\.)*)":"((?:[^"\\]|\\.)*)",?\s*$/.exec(l)).filter(Boolean)
      .map(m => ({ en: JSON.parse("\"" + m[1] + "\""), pl: JSON.parse("\"" + m[2] + "\"") }))
      .filter(r => (LOCAL.test(r.en) || LOCAL_PL.test(r.pl)) && (SUBJECT.test(r.en) || SUBJECT_PL.test(r.pl)));
    const listed = CLAIMS.concat(TRUE_WHEN_DRAWN, TRUE_WITH_ORG);
    const named = r => listed.find(p => r.en.indexOf(p) === 0);
    for (const r of found) if (!named(r)) problems.push("the search found a sentence to read and list: " + JSON.stringify(r.en.slice(0, 80)));
    for (const p of listed) if (!found.some(r => r.en.indexOf(p) === 0)) problems.push("the search missed a known one: " + JSON.stringify(p.slice(0, 60)));
    /* The open page: the AI section, the Keyboard shortcuts section and the whole page, the mark's title beside them. */
    const screens = async () => {
      let all = "";
      for (const sec of ["ai", "keys", "all"]) { await closeTab(); await page.evaluate(s => openSettings(s), sec); await sleep(150); all += " " + await bodyText(page); }
      return all + " " + (await markNow(page)).title;
    };
    const drawn = (text, lang) => found.filter(r => text.indexOf((lang === "pl" ? r.pl : r.en).split("{HOST}").join("api.openai.com")) > -1);
    for (const lang of ["en", "pl"]) {
      await page.evaluate(l => { localStorage.setItem("eUiLang", l); try { setUiLang(l); } catch (e) {} }, lang);
      await setHost(page, BUILTIN); await ranked(page);
      const builtin = drawn(await screens(), lang).map(r => named(r));
      const claimsDrawn = CLAIMS.filter(p => builtin.indexOf(p) > -1).length;
      if (claimsDrawn !== CLAIMS.length) problems.push(lang + " built-in drew " + claimsDrawn + " of the " + CLAIMS.length + " claims");
      await setHost(page, ORG_ON); await ranked(page);
      const text = await screens();
      const org = drawn(text, lang).filter(r => TRUE_WITH_ORG.indexOf(named(r)) < 0);
      if (org.length) problems.push(lang + " organisation drew " + JSON.stringify(org.map(r => r.en.slice(0, 60))));
      if (text.split("api.openai.com").length - 1 < 3) problems.push(lang + " organisation named its host " + (text.split("api.openai.com").length - 1) + " time(s)");
    }
    await page.evaluate(() => { localStorage.setItem("eUiLang", "en"); try { setUiLang("en"); } catch (e) {} });
    check(!problems.length, "db4 every sentence the string table holds that says the model's text stays on this computer or is never sent ("
      + found.length + " found by search, " + CLAIMS.length + " of them claims a screen draws) is drawn only while the built-in model ranks, "
      + "in the AI section, the Keyboard shortcuts note, the whole page and the mark, in English and Polish: " + (problems.join("; ") || "four screens each"));
  }

  /* db5: the AI section is there wherever a model can rank, the organisation's with the built-in model absent included. */
  {
    const problems = [];
    const aiRows = async () => { await openAi(); return page.evaluate(() => document.querySelectorAll('#setBody [data-row="aiuse"]').length); };
    await page.evaluate(() => { window.__ai.model = false; });
    await setHost(page, ORG_ON);
    const orgOnly = await aiRows();
    if (orgOnly !== 1) problems.push("the organisation's model on, the built-in absent: " + orgOnly + " row(s)");
    const text = await bodyText(page);
    if (text.indexOf("api.openai.com") < 0) problems.push("its host not named");
    await setHost(page, BUILTIN);
    const none = await aiRows();
    if (none !== 0) problems.push("no model at all: " + none + " row(s)");
    await page.evaluate(() => { window.__ai.model = true; });
    const builtinOnly = await aiRows();
    if (builtinOnly !== 1) problems.push("the built-in model alone: " + builtinOnly + " row(s)");
    check(!problems.length, "db5 the AI section is shown whenever either model can rank, with the built-in model absent and the organisation's on "
      + "included, and not where neither can: " + (problems.join("; ") || "three states"));
  }

  /* ai10b: the rail lists AI beside Notifications and Reset defaults above About, and Data and defaults is gone; the AI page opens on a card
     naming the embedded model as the shell's facts give it, with the one switch under Uses; Reset defaults is a page of its own holding its one row; the old name "data" still opens it. */
  const runAi10b = async () => {
    const problems = [];
    await setHost(page, BUILTIN);
    await closeTab(); await page.evaluate(() => openSettings("ai")); await sleep(200);
    const got = await page.evaluate(() => {
      const rail = [...document.querySelectorAll(".sx-nav .sx-sec")].map(b => b.textContent.trim());
      const body = document.getElementById("setBody");
      const card = body.querySelector(".ai-card"), model = body.querySelector(".ai-model");
      const uses = [...body.querySelectorAll(".sx-group")].find(g => /uses/i.test((g.querySelector("h3") || {}).textContent || ""));
      return { rail, h2: (body.querySelector("h2") || {}).textContent, text: model ? model.textContent : "", facts: card ? (card.querySelector(".ai-facts") || {}).textContent || "" : "",
        uses: uses ? [...uses.querySelectorAll(".set-row")].map(r => r.getAttribute("data-row") + ":" + r.querySelector(".set-label").firstChild.textContent) : [],
        reset: !!body.querySelector("#setReset") };
    });
    if (got.rail.join("|").indexOf("Notifications|AI|Teams|Reset defaults|About") < 0 || got.rail.indexOf("Data and defaults") >= 0) problems.push("rail " + got.rail.join("|"));
    if (got.h2 !== "AI") problems.push("page " + got.h2);
    for (const w of [FACTS.name, FACTS.maker, "4-bit", "270 million parameters", "Ready, on this computer", "9 Nov" + (new Date().getFullYear() === 2026 ? "" : " 2026")])
      if (got.text.indexOf(w) < 0) problems.push("the card lacks " + w);
    for (const w of [Math.round(FACTS.bytes / 1e6) + " MB", "100+ languages", FACTS.licence]) if (got.facts.indexOf(w) < 0) problems.push("the facts lack " + w);
    if (got.uses.join("|") !== "aiuse:Suggestions and search by meaning") problems.push("uses " + got.uses.join("|"));
    if (got.reset) problems.push("Reset defaults is still on the AI page");
    await closeTab(); await page.evaluate(() => openSettings("data")); await sleep(200);
    const rs = await page.evaluate(() => {
      const body = document.getElementById("setBody");
      return { on: (document.querySelector(".sx-nav .sx-sec.on") || {}).textContent, h2: (body.querySelector("h2") || {}).textContent,
        rows: [...body.querySelectorAll(".set-row")].map(r => r.getAttribute("data-row")), btn: !!body.querySelector("#setReset") };
    });
    if (rs.on !== "Reset defaults" || rs.h2 !== "Reset defaults" || rs.rows.join() !== "reset" || !rs.btn) problems.push("reset page " + JSON.stringify(rs));
    return problems;
  };
  {
    const problems = await runAi10b();
    check(!problems.length, "ai10b Settings lists AI beside Notifications and Reset defaults above About, with Data and defaults gone; the AI page opens on the model's card "
      + "(name, maker, licence, width, parameters, size, date, state) and the one switch under Uses; Reset defaults is a page "
      + "of its own and \"data\" still opens it: " + (problems.join("; ") || "rail, card, uses, reset page"));
  }

  /* ai10c: the card follows the shell's facts rather than a typed name, says "Switched off" with both switches off, and while the organisation's model
     ranks names that service and model with where it is reached, never the embedded one; in Polish every word of it is Polish. */
  const runAi10c = async () => {
    const problems = [];
    await setHost(page, BUILTIN);
    await page.evaluate(() => { window.__ai.facts = Object.assign({}, window.__ai.facts, { name: "Probe Model 9", bytes: 100000000 }); });
    await closeTab(); await page.evaluate(() => openSettings("ai")); await sleep(150);
    const probe = await page.evaluate(() => (document.querySelector(".ai-card .ai-model") || {}).textContent || "");
    const probeFacts = await page.evaluate(() => (document.querySelector(".ai-card .ai-facts") || {}).textContent || "");
    if (probe.indexOf("Probe Model 9") < 0 || probeFacts.indexOf("100 MB") < 0) problems.push("a changed fact was not followed " + JSON.stringify([probe.slice(0, 60), probeFacts.slice(0, 80)]));
    await page.evaluate(f => { window.__ai.facts = f; localStorage.setItem("eAiOff", "1"); }, FACTS);
    await closeTab(); await page.evaluate(() => openSettings("ai")); await sleep(150);
    const off = await page.evaluate(() => (document.querySelector(".ai-card .ai-state") || {}).textContent || "");
    if (off !== "Switched off") problems.push("off: " + JSON.stringify(off));
    await page.evaluate(() => { localStorage.removeItem("eAiOff"); });
    await setHost(page, ORG_ON);
    await closeTab(); await page.evaluate(() => openSettings("ai")); await sleep(150);
    const org = await page.evaluate(() => { const c = document.querySelector(".ai-card"); return c ? c.textContent : ""; });
    for (const w of ["m-own", "OpenAI", "api.openai.com", "Ready, at api.openai.com"]) if (org.indexOf(w) < 0) problems.push("the organisation's card lacks " + w);
    if (org.indexOf(FACTS.name) >= 0 || org.indexOf("Apache") >= 0) problems.push("the organisation's card names the embedded model");
    await setHost(page, BUILTIN);
    await page.evaluate(() => { localStorage.setItem("eUiLang", "pl"); try { setUiLang("pl"); } catch (e) {} });
    await closeTab(); await page.evaluate(() => openSettings("ai")); await sleep(150);
    const pl = await page.evaluate(() => { const c = document.querySelector(".ai-card"); const r = [...document.querySelectorAll(".sx-nav .sx-sec")].map(b => b.textContent.trim()); return { card: c ? c.textContent : "", rail: r.join("|") }; });
    for (const w of ["Gotowy, na tym komputerze", "9 lis" + (new Date().getFullYear() === 2026 ? "" : " 2026"), "Ponad 100 języków", "270 mln parametrów", "Apache 2.0"]) if (pl.card.indexOf(w) < 0) problems.push("Polish card lacks " + w);
    if (/Ready|Runs|Size|Licence|Converted|parameters|languages/.test(pl.card)) problems.push("English left in the Polish card " + JSON.stringify(pl.card.slice(0, 120)));
    if (pl.rail.indexOf("Powiadomienia|AI|") < 0 || pl.rail.indexOf("Przywróć domyślne|") < 0) problems.push("Polish rail " + pl.rail);
    await page.evaluate(() => { localStorage.setItem("eUiLang", "en"); try { setUiLang("en"); } catch (e) {} });
    return problems;
  };
  {
    const problems = await runAi10c();
    check(!problems.length, "ai10c the model card follows the shell's facts, reads Switched off with the switch off, names the organisation's service and model with its host "
      + "while that one ranks, and is Polish throughout in Polish: " + (problems.join("; ") || "four states"));
  }

  /* ai10g: a built-in model the shell does not have, or has and could not start, is not drawn as Ready with a size: the card says plainly that it is not
     available on this computer, with no pill, no facts and no size, and the choice row stays; and a shell that sends no facts gets no card at all (ai10h). */
  const aiCard = () => page.evaluate(() => {
    const card = document.querySelector("#setBody .ai-card");
    return { model: !!(card && card.querySelector(".ai-model:not(.ai-gone)")), gone: !!(card && card.querySelector(".ai-gone")), pill: !!(card && card.querySelector(".ai-state")),
      facts: !!(card && card.querySelector(".ai-facts")), text: card ? card.textContent : "" };
  });
  const runAi10g = async () => {
    const problems = [];
    await setHost(page, BUILTIN);
    for (const [why, set] of [["no model", () => { window.__ai.model = false; }], ["a model that failed", () => { window.__ai.model = true; window.__ai.broken = true; }]]) {
      await page.evaluate(set);
      await closeTab(); await page.evaluate(() => openSettings("ai")); await sleep(150);
      const c = await aiCard();
      if (c.model || !c.gone || c.pill || c.facts || /Ready|MB|Apache|EmbeddingGemma/.test(c.text) || c.text.indexOf("not available on this computer") < 0)
        problems.push(why + ": " + JSON.stringify([c.model, c.gone, c.pill, c.facts, c.text.slice(0, 80)]));
    }
    await page.evaluate(() => { window.__ai.model = true; window.__ai.broken = false; });
    return problems;
  };
  const runAi10h = async () => {
    const problems = [];
    await setHost(page, BUILTIN);
    await page.evaluate(() => { window.__ai.facts = undefined; });
    await closeTab(); await page.evaluate(() => openSettings("ai")); await sleep(150);
    const c = await aiCard();
    if (c.model || c.gone || c.pill || c.facts) problems.push("no facts: " + JSON.stringify([c.model, c.gone, c.pill, c.facts]));
    await page.evaluate(f => { window.__ai.facts = f; }, FACTS);
    return problems;
  };
  {
    const problems = await runAi10g();
    check(!problems.length, "ai10g the built-in card is drawn only where the shell has the model and it has not failed; otherwise it says the model is not available on this computer, with no Ready, "
      + "no facts and no size, in a desk with no model and in one whose model failed: " + (problems.join("; ") || "two states"));
    const noFacts = await runAi10h();
    check(!noFacts.length, "ai10h a shell that sends no facts gets no card: " + (noFacts.join("; ") || "one state"));
  }

  /* ai10i: Reset defaults gives back what the AI page holds: the switch on and rewording on. */
  const runAi10i = async () => {
    const problems = [];
    const reset = async rewordOn => {
      await setHost(page, ORG_ON);
      await page.evaluate(on => {
        window.__ai.rewords = []; window.__ai.told.length = 0; localStorage.setItem("eAiOff", "1");
        window.E_HOST.setReword = v => { window.__ai.rewords.push(v); };
        window.E_HOST.aiState = () => ({ model: true, facts: window.__ai.facts, rewordAt: "api.openai.com", rewordOn: on });
      }, rewordOn);
      await closeTab(); await page.evaluate(() => openSettings("reset")); await sleep(150);
      await page.evaluate(() => document.getElementById("setReset").click()); await sleep(200);
      return page.evaluate(() => ({ off: localStorage.getItem("eAiOff"), told: window.__ai.told.some(x => x[1] === false), rewords: JSON.stringify(window.__ai.rewords) }));
    };
    let r = await reset(false);
    if (r.rewords !== "[true]" || r.off !== null || r.told) problems.push("off: " + JSON.stringify(r));
    r = await reset(true);
    if (r.rewords !== "[]" || r.off !== null) problems.push("rewording already on: " + JSON.stringify(r));
    await page.evaluate(() => { window.E_HOST.aiState = () => ({ model: window.__ai.model !== false, facts: window.__ai.facts }); });
    return problems;
  };
  {
    const problems = await runAi10i();
    check(!problems.length, "ai10i Reset defaults turns the switch and rewording back on, and leaves rewording alone when it is already on: "
      + (problems.join("; ") || "two states"));
  }

  /* db6: the lede, the switch's line and an answered ask are followed on the open page. */
  {
    const problems = [];
    await setHost(page, ORG_ON); await ranked(page, OK_OUTCOME); await openAi();
    const lede = () => page.evaluate(() => (document.querySelector("#setBody p.lede") || {}).textContent || "");
    if ((await lede()) !== "The model that ranks search and suggestions") problems.push("lede " + JSON.stringify(await lede()));
    await ranked(page, failedAs("refused")); await sleep(100);
    const failedRow = await rowNow();
    if (!/is refusing the requests/.test(failedRow.line) || failedRow.pill) problems.push("a refusal heard while open " + JSON.stringify(failedRow));
    await ranked(page, OK_OUTCOME); await sleep(100);
    const back = await rowNow();
    if (back.line.indexOf("are sent to api.openai.com") < 0 || back.pill !== "Ready, at api.openai.com") problems.push("an answer heard while open " + JSON.stringify(back));
    check(!problems.length, "db6 an outcome heard while the page is open changes the line and the pill: " + (problems.join("; ") || "refused, answered"));
  }

  /* db6r: what leaves, in the copywriter's words, by the switch and by the person's own Rewording switch: the mark's title. The
     Rewording sentence follows only where the shell says the switch is on (rewordOn === true) and names the address a reword goes
     to (rewordAt), the one reading the sending code makes (fail closed). */
  {
    const problems = [];
    const T = {
      en: {
        both: "The organisation's model at api.openai.com ranks the search and the suggestions. The search text, the selected message the suggestions are made from, and up to 12 short pieces of the replies being ranked are sent there.",
        R: "At your press, the text to paraphrase, correct or translate and the instruction go there too.",
      },
      pl: {
        both: "Model organizacji pod adresem api.openai.com ustala kolejność wyszukiwania i propozycji. Trafia tam tekst wyszukiwania, zaznaczona wiadomość, z której powstają propozycje, i najwyżej 12 krótkich fragmentów porządkowanych odpowiedzi.",
        R: "Po kliknięciu trafiają tam też tekst do sparafrazowania, poprawienia albo przetłumaczenia i polecenie.",
      },
    };
    const CASES = [["on", { rewordAt: "api.openai.com", rewordOn: true }, true], ["off", { rewordAt: "api.openai.com", rewordOn: false }, false],
      ["on, no address", { rewordAt: "", rewordOn: true }, false], ["unsaid", {}, false], ["not a boolean", { rewordAt: "api.openai.com", rewordOn: "true" }, false]];
    await closeTab(); await setHost(page, ORG_ON); await ranked(page, OK_OUTCOME);
    for (const lang of ["en", "pl"]) {
      await lang2(lang);
      for (const [name, st, rewords] of CASES) {
        await page.evaluate(s => { window.E_HOST.aiState = () => Object.assign({ model: true, facts: window.__ai.facts }, s); }, st);
        for (const on of [true, false]) {
          await page.evaluate(a => { if (a) localStorage.removeItem("eAiOff"); else localStorage.setItem("eAiOff", "1"); try { syncOrgMark(); } catch (e) {} }, on);
          const mark = await markNow(page), want = T[lang].both + (rewords ? " " + T[lang].R : "");
          const where = lang + "/rewording " + name + "/switch " + on;
          if (on) { if (!mark.there || mark.title !== want) problems.push(where + " mark " + JSON.stringify([mark.there, mark.title])); }
          else if (mark.there) problems.push(where + " mark drawn with the switch off");
        }
      }
    }
    await page.evaluate(() => {
      localStorage.removeItem("eAiOff"); localStorage.setItem("eUiLang", "en"); try { setUiLang("en"); } catch (e) {}
      window.E_HOST.aiState = () => ({ model: window.__ai.model !== false, facts: window.__ai.facts });
    });
    check(!problems.length, "db6r the mark's title carries the Rewording sentence only while the shell says that switch is on and names an address, in "
      + "English and Polish, and no mark stands while the switch is off: " + (problems.slice(0, 3).join("; ") || "five states, two switch cases, two languages"));
  }

  /* db8 (review finding 7): while slow, the mark's title states that one query a minute is still sent to {HOST}, in both languages and with or without the built-in model. */
  {
    const wantSlow = {
      en: {
        builtin: "api.openai.com usually takes more than 4 seconds to answer, too long to reorder a list already being read, so the built-in model's order stands, and the desk still sends one query a minute to api.openai.com.",
        words:   "api.openai.com usually takes more than 4 seconds to answer, too long to reorder a list already being read, so the word matches' order stands, and the desk still sends one query a minute to api.openai.com.",
      },
      pl: {
        builtin: "api.openai.com na ogół odpowiada dłużej niż 4 sekundy, za długo, by zmieniać kolejność listy, która jest już czytana, więc zostaje kolejność modelu wbudowanego, a stanowisko nadal wysyła do api.openai.com jedno zapytanie na minutę.",
        words:   "api.openai.com na ogół odpowiada dłużej niż 4 sekundy, za długo, by zmieniać kolejność listy, która jest już czytana, więc zostaje kolejność dopasowań słów, a stanowisko nadal wysyła do api.openai.com jedno zapytanie na minutę.",
      },
    };
    const checkSlowMark = async targetPage => {
      const issues = [];
      await closeTab().catch(() => {});
      await setHost(targetPage, ORG_ON);
      for (const hasModel of [true, false]) {
        await targetPage.evaluate(m => { window.__ai.model = m; }, hasModel);
        for (const lang of ["en", "pl"]) {
          await targetPage.evaluate(l => { localStorage.setItem("eUiLang", l); try { setUiLang(l); } catch (e) {} }, lang);
          await ranked(targetPage, { ranking: "organisation", failures: 0, pausedUntil: 0, slow: true });
          const mark = await markNow(targetPage);
          const expected = wantSlow[lang][hasModel ? "builtin" : "words"];
          if (!mark.there || mark.dot) issues.push(lang + "/" + hasModel + " mark state: " + JSON.stringify(mark));
          else if (mark.title !== expected) issues.push(lang + "/" + hasModel + " title: " + JSON.stringify(mark.title));
        }
      }
      await targetPage.evaluate(() => { window.__ai.model = true; });
      return issues;
    };
    const problems = await checkSlowMark(page);
    await setHost(page, ORG_ON);
    await page.evaluate(() => { localStorage.setItem("eUiLang", "en"); try { setUiLang("en"); } catch (e) {} });
    check(!problems.length, "db8 while slow, the mark says one query a minute is still sent to the host, in English and Polish with or without the built-in model: "
      + (problems.join("; ") || "two modes, two languages"));

    if (PLANTS_OFF) skipPlant("db8p lifting the slow-mark reminder clause lets the title silently drop the one-query-a-minute notice (ETIUDA_PLANTS=off)");
    else {
      const built = fs.readFileSync(path.join(lab, "etiuda.html"), "utf8");
      const needle = ", and the desk still sends one query a minute to {HOST}.";
      if (built.split(needle).length < 2) check(false, "db8p slow-mark reminder anchor found in engine/etiuda.html", "anchor missing");
      else {
        const plantedPath = path.join(lab, "etiuda-plant.html");
        fs.writeFileSync(plantedPath, built.split(needle).join("."), "utf8");
        await page.goto("file:///" + plantedPath.replace(/\\/g, "/"), { waitUntil: "load", timeout: 60000 });
        const lifted = await checkSlowMark(page);
        check(lifted.length > 0, "db8p lifting the slow-mark reminder clause breaks the check above: " + JSON.stringify(lifted.slice(0, 1)));
      }
    }
  }
  /* db9: THE PERSON'S OWN SWITCH FOR REWORDING, a row in the AI section where the organisation's model is set and nowhere else, in the
     copywriter's words (section 4 of her file) in both languages, no quotation marks in them, off hiding Reword on every card and
     telling the shell, and the ordering's two switches left as they were. */
  const RW_LABEL = { en: "Paraphrasing and translation", pl: "Parafrazowanie i tłumaczenie" };
  const RW_HINT = { en: "Paraphrase on a reply and Your own words? in Quick replies send the text and the instruction to the organisation's model at {ADDRESS}, only when pressed. Turned off, they are hidden and nothing is sent.",
    pl: "Przycisk Sparafrazuj przy odpowiedzi i Własne słowa? w Szybkich odpowiedziach wysyłają tekst i polecenie do modelu organizacji pod adresem {ADDRESS}, tylko po kliknięciu. Po wyłączeniu są ukryte i nic nie jest wysyłane." };
  const wireRw = (pg, at) => pg.evaluate(a => {
    window.__rw = { at: a, on: true, calls: [] };
    window.E_HOST.aiState = () => ({ model: true, org: !!window.__rw.at, reword: window.__rw.on ? window.__rw.at : "", rewordAt: window.__rw.at, rewordOn: window.__rw.on });
    window.E_HOST.setReword = on => { window.__rw.calls.push(!!on); window.__rw.on = !!on; };
    window.E_HOST.reword = async () => ({ ok: false, why: "answer" });
  }, at);
  /* SETTINGS_SHOTS=<folder> also writes a still of the row, on and off (light), beside the row above it, for the designer's eye. */
  const rwShot = async (pg, name) => {
    if (!process.env.SETTINGS_SHOTS) return;
    fs.mkdirSync(process.env.SETTINGS_SHOTS, { recursive: true });
    const was = await pg.evaluate(() => { const w = document.documentElement.getAttribute("data-theme"); document.documentElement.setAttribute("data-theme", "light"); return w; });
    await sleep(250);
    const box = await pg.evaluate(() => {
      const a = document.querySelector('#setBody [data-row="aiuse"]'), b = document.querySelector('#setBody [data-row="aireword"]');
      if (!a || !b) return null;
      b.scrollIntoView({ block: "center", behavior: "instant" });
      const ra = a.getBoundingClientRect(), rb = b.getBoundingClientRect(), left = Math.min(ra.left, rb.left), right = Math.max(ra.right, rb.right);
      return { x: Math.max(0, left - 16), y: Math.max(0, ra.top - 12), width: right - left + 32, height: rb.bottom - ra.top + 24 };
    });
    if (box) await pg.screenshot({ path: path.join(process.env.SETTINGS_SHOTS, name + ".png"), clip: box });
    await pg.evaluate(w => { if (w === null) document.documentElement.removeAttribute("data-theme"); else document.documentElement.setAttribute("data-theme", w); }, was);
  };
  const rwRow = (pg) => pg.evaluate(() => {
    const r = document.querySelector('#setBody [data-row="aireword"]');
    if (!r) return null;
    const on = r.querySelector(".set-seg button.on"), rows = [...document.querySelectorAll("#setBody .set-row")].map(x => x.getAttribute("data-row"));
    return { label: ((r.querySelector(".set-label") || {}).firstChild || {}).textContent || "", on: on ? on.getAttribute("data-val") : "", after: rows.indexOf("aireword") === rows.indexOf("aiuse") + 1,
      text: r.textContent, titles: [...r.querySelectorAll("[title]")].map(e => e.getAttribute("title")).join(" ") };
  });
  {
    const problems = [];
    await page.evaluate(() => { localStorage.setItem("eUiLang", "en"); try { setUiLang("en"); } catch (e) {} });
    await wireRw(page, "");
    await setHost(page, ORG_ON);
    await closeTab(); await page.evaluate(() => openSettings("ai")); await sleep(150);
    if (await rwRow(page)) problems.push("a row where the organisation's model is not set");
    await wireRw(page, "api.openai.com");
    await closeTab(); await page.evaluate(() => openSettings("ai")); await sleep(150);
    const en = await rwRow(page);
    /* The button as the card's own drawing asks for it (card-reword.js rewordButtonHtml); this page has no catalog of its own to count cards in. */
    const cards = () => page.evaluate(() => ({ cards: 1, buttons: typeof rewordButtonHtml === "function" && rewordButtonHtml().indexOf('data-act="reword"') > -1 ? 1 : 0 }));
    await sleep(200);
    await rwShot(page, "s-rewording-on-light");
    const before = await cards();
    if (!en) problems.push("no row where the organisation's model is set");
    else {
      if (en.label !== RW_LABEL.en || en.text.indexOf(RW_HINT.en.split("{ADDRESS}").join("api.openai.com")) < 0 || en.on !== "on" || !en.after) problems.push("the English row " + JSON.stringify(en));
      if (/["“”„]/.test(en.label + RW_HINT.en)) problems.push("quotation marks in the words");
    }
    await page.evaluate(() => { const b = document.querySelector('#setBody [data-row="aireword"] .set-seg button[data-val="off"]'); if (b) b.click(); });
    await sleep(250);
    await rwShot(page, "s-rewording-off-light");
    const off = await rwRow(page), asOff = await page.evaluate(() => ({ calls: window.__rw.calls.slice(), ordering: [localStorage.getItem("eAiOff")], seg: ["aiuse"].map(k => (document.querySelector('#setBody [data-row="' + k + '"] .set-seg button.on') || {}).dataset?.val || "") }));
    await closeTab(); await sleep(250);
    const hidden = await cards();
    await page.evaluate(() => openSettings("ai")); await sleep(150);
    await page.evaluate(() => { const b = document.querySelector('#setBody [data-row="aireword"] .set-seg button[data-val="on"]'); if (b) b.click(); });
    await sleep(250);
    const asOn = await page.evaluate(() => window.__rw.calls.slice());
    await closeTab(); await sleep(250);
    const shown = await cards();
    if (!off || off.on !== "off" || asOff.calls.join() !== "false" || asOff.ordering.join() !== "" || asOff.seg.join() !== "on") problems.push("off: " + JSON.stringify({ off: off && off.on, asOff }));
    if (!(before.cards > 0 && before.buttons > 0 && hidden.buttons === 0 && shown.buttons > 0 && asOn.join() !== "false")) problems.push("the buttons on the cards " + JSON.stringify({ before, hidden, shown, asOn }));
    const pl = await boot("pl");
    await wireRw(pl, "api.openai.com");
    await setHost(pl, ORG_ON);
    await pl.evaluate(() => openSettings("ai")); await sleep(200);
    const plRow = await rwRow(pl);
    if (!plRow || plRow.label !== RW_LABEL.pl || plRow.text.indexOf(RW_HINT.pl.split("{ADDRESS}").join("api.openai.com")) < 0) problems.push("the Polish row " + JSON.stringify(plRow));
    await pl.close();
    check(!problems.length, "db9 the person's own switch is a row in the AI section only where the organisation's model is set, in the copywriter's words in both languages without quotation marks; "
      + "off tells the shell and takes Reword from every card, on brings it back, and the ordering's switch stays as it was: " + (problems.join("; ") || "absent, on, off, on, Polish"));
  }

  /* db9m (the test architect's note on db6r): the Rewording toggle calls syncOrgMark(), so the header mark's tip follows the switch at once. */
  const REWORD_SAID = "At your press, the text to paraphrase, correct or translate and the instruction go there too.";
  const rwMarkFollows = async (pg) => {
    const problems = [];
    await pg.evaluate(() => { localStorage.setItem("eUiLang", "en"); try { setUiLang("en"); } catch (e) {} localStorage.removeItem("eAiOff"); });
    await wireRw(pg, "api.openai.com");
    await setHost(pg, ORG_ON);
    await ranked(pg);
    await pg.evaluate(() => { try { closeScreenTab("settings"); } catch (e) {} });
    await pg.evaluate(() => openSettings("ai")); await sleep(150);
    const press = async val => { await pg.evaluate(v => { const b = document.querySelector('#setBody [data-row="aireword"] .set-seg button[data-val="' + v + '"]'); if (b) b.click(); }, val); await sleep(150); };
    const start = await markNow(pg);
    if (!start.there || start.title.indexOf(REWORD_SAID) < 0) problems.push("on at the start: the mark " + JSON.stringify([start.there, start.title.slice(-80)]));
    await press("off");
    const off = await markNow(pg), offState = await pg.evaluate(() => window.__rw.on);
    if (offState !== false) problems.push("the stand-in's state did not turn off " + JSON.stringify(offState));
    if (!off.there || off.title.indexOf(REWORD_SAID) >= 0 || off.label.indexOf(REWORD_SAID) >= 0) problems.push("off: the mark still says it " + JSON.stringify([off.there, off.title.slice(-80)]));
    await press("on");
    const back = await markNow(pg), backState = await pg.evaluate(() => window.__rw.on);
    if (backState !== true) problems.push("the stand-in's state did not turn on " + JSON.stringify(backState));
    if (!back.there || back.title.indexOf(REWORD_SAID) < 0 || back.label.indexOf(REWORD_SAID) < 0) problems.push("on again: the mark does not say it " + JSON.stringify([back.there, back.title.slice(-80)]));
    return { problems };
  };
  {
    const { problems } = await rwMarkFollows(page);
    check(!problems.length, "db9m with the organisation's model on, turning Rewording off takes its sentence from the mark's tip at once, without a reload, and on brings it back: "
      + (problems.join("; ") || "on, off, on"));
  }

  /* db9mp the plant: the Rewording toggle without its syncOrgMark() call */
  if (PLANTS_OFF) skipPlant("db9mp the Rewording toggle without its syncOrgMark() call (ETIUDA_PLANTS=off)");
  else {
    const built = fs.readFileSync(path.join(lab, "etiuda.html"), "utf8"), re = /(segStored\(sbox, rewordState\(\)\.on \? "on" : "off", v, held\);)\s*syncOrgMark\(\);/g;
    const found = (built.match(re) || []).length;
    if (found !== 1) check(false, "db9mp the toggle's syncOrgMark() call found once in engine/etiuda.html", { found });
    else {
      const at = path.join(lab, "etiuda-rw-mark-plant.html");
      fs.writeFileSync(at, built.replace(re, "$1"), "utf8");
      await page.goto("file:///" + at.split(String.fromCharCode(92)).join("/"), { waitUntil: "load", timeout: 60000 });
      await page.waitForFunction(() => typeof openSettings === "function" && !document.querySelector(".e-launch-veil"), { timeout: 30000 });
      const planted = (await rwMarkFollows(page)).problems;
      check(planted.length > 0, "db9mp with the toggle's syncOrgMark() call removed, the mark's tip stays behind the switch and db9m fails: " + JSON.stringify(planted.slice(0, 1)));
    }
  }

  /* db9p the plant: the row drawn whether or not the organisation's model is in force */
  if (PLANTS_OFF) skipPlant("db9p the switch's row drawn without the organisation's model (ETIUDA_PLANTS=off)");
  else {
    const built = fs.readFileSync(path.join(lab, "etiuda.html"), "utf8"), needle = "].concat(rw.at ? [";
    if (built.split(needle).length !== 2) check(false, "db9p the row's anchor found once in engine/etiuda.html", { found: built.split(needle).length - 1 });
    else {
      const at = path.join(lab, "etiuda-rw-plant.html");
      fs.writeFileSync(at, built.replace(needle, "].concat(true ? ["), "utf8");
      await page.goto("file:///" + at.split(String.fromCharCode(92)).join("/"), { waitUntil: "load", timeout: 60000 });
      await page.waitForFunction(() => typeof openSettings === "function" && !document.querySelector(".e-launch-veil"), { timeout: 30000 });
      await wireRw(page, "");
      await setHost(page, ORG_ON);
      await page.evaluate(() => openSettings("ai")); await sleep(200);
      const planted = await rwRow(page);
      check(!!planted, "db9p with the row drawn whether or not the organisation's model is in force, a row stands where none is set and db9 fails");
    }
  }
  /* db11: a desk that cannot be read, or that a later Etiuda saved, may hold an off: Settings, the shell and Quick replies
     are all answered off. */
  {
    const problems = [];
    for (const desk of ["unread", "newer"]) {
      const p = await boot("en", desk);
      await setHost(p, ORG_ON); await ranked(p);
      await p.evaluate(() => openSettings("ai")); await sleep(200);
      const got = await p.evaluate(() => {
        const on = document.querySelector('#setBody [data-row="aiuse"] .set-seg button.on');
        const ask = op => { const v = JSON.parse(window.__pick(op, "{}")); return v ? v.ai : v; };
        return { on: on ? on.getAttribute("data-val") : "", told: [...new Set(window.__ai.told.map(x => x.join(":")))].sort().join(),
          opened: ask("open"), warmed: ask("suggest-profiles") };
      });
      const mark = (await markNow(p)).there;
      if (got.on !== "off" || got.told !== "ai:false,search:false" || got.opened !== false || got.warmed !== false || mark) problems.push(desk + " " + JSON.stringify([got, mark]));
      await p.close();
    }
    check(!problems.length, "db11 with the desk unreadable or saved by a later Etiuda the switch answers off: the row, what the shell is told, Quick "
      + "replies' opening and warm-up, and no mark: " + (problems.join("; ") || "two desks"));
  }

  /* ai10bp, ai10cp, ai10dp the plants: each deciding line of the AI page changed in a copy of the built page, and the check it belongs to must then fail. */
  for (const [id, needle, instead, run, what] of [
    ["ai10bp", 'data: "reset" }', 'data: "reset-gone" }', runAi10b, "the old name \"data\" no longer opens Reset defaults"],
    ["ai10cp", 'name = String(f.name || "");', 'name = "EmbeddingGemma 2";', runAi10c, "the model's name typed beside the shell's facts"],
    ["ai10gp", "return eAiModel() && !eAiBroken();", "return true;", runAi10g, "the built-in card drawn whether or not the model is there"],
    ["ai10hp", "f = org || !aiBuiltinWorks() ? null : eAiFacts();", 'f = org || !aiBuiltinWorks() ? null : eAiFacts() || { name: "Typed", maker: "", bits: 4, converted: "", parameters: "1M", languages: "1+", licence: "", bytes: 1e6 };', runAi10h, "a card drawn from no facts"],
    ["ai10ip1", "if (!rewordWas) rewordSwitchSet(true);", ";", runAi10i, "Reset defaults leaving the rewording switch"],
    ["ai10dp", 'if (!eAiOn()) return t("Switched off");', ";", runAi10c, "the card reading Ready with the switch off"],
  ]) {
    if (PLANTS_OFF) { skipPlant(id + " " + what + " (ETIUDA_PLANTS=off)"); continue; }
    const built = fs.readFileSync(path.join(lab, "etiuda.html"), "utf8");
    if (built.split(needle).length !== 2) { check(false, id + " the anchor found once in engine/etiuda.html", { found: built.split(needle).length - 1 }); continue; }
    const at = path.join(lab, "etiuda-" + id + ".html");
    fs.writeFileSync(at, built.replace(needle, instead), "utf8");
    await page.goto("file:///" + at.split(String.fromCharCode(92)).join("/"), { waitUntil: "load", timeout: 60000 });
    await page.waitForFunction(() => typeof openSettings === "function" && !document.querySelector(".e-launch-veil"), { timeout: 30000 });
    const planted = await run();
    check(planted.length > 0, id + " with " + what + ", the check it belongs to fails: " + JSON.stringify(planted.slice(0, 1)).slice(0, 120));
  }
  await page.close();
} catch (e) {
  check(false, "the page's part ran", (e && e.message) || String(e));
} finally {
  if (browser) await browser.close();
}

/* B9: the copywriter's words for the AI section's lines, held by bytes in both languages as the table holds them and as the code
   says them (the English in a t() call), so a changed word on either side fails here. */
{
  const ROWS = [
    ["Until the service, its address, the model and the key are filled in, the built-in model ranks on this computer.", "Dopóki usługa, jej adres, model i klucz nie są uzupełnione, kolejność ustala model wbudowany na tym komputerze."],
    ["The organisation has set an AI service key without naming the service, so it cannot be used. Its IT department can name it.", "Organizacja ustawiła klucz usługi AI bez wskazania usługi, więc nie można z niej korzystać. Może ją wskazać dział IT organizacji."],
  ];
  const table = fs.readFileSync(path.join(ROOT, "src", "modules", "ui-lang.js"), "utf8");
  const code = fs.readFileSync(path.join(ROOT, "src", "modules", "settings.js"), "utf8");
  const bad = [];
  for (const [en, pl] of ROWS) {
    if (table.indexOf("  " + JSON.stringify(en) + ":" + JSON.stringify(pl) + ",") < 0) bad.push("table: " + en.slice(0, 40));
    if (code.indexOf("t(" + JSON.stringify(en) + ")") < 0) bad.push("code: " + en.slice(0, 40));
  }
  check(!bad.length, "db10 the AI section's sentences stand in the code and the Polish table as the copywriter wrote them", bad);
}

const EXPECTED = 32;
const done = asserted + notRun === EXPECTED;
if (!done) { failed++; console.log("  FAIL ran " + (asserted + notRun) + " checks (" + asserted + " ran, " + notRun + " not run), expected " + EXPECTED); }
console.log((failed || !done ? "desk-own-ai: " + failed + " of " + asserted + " failed" : "desk-own-ai: all " + asserted + " passed" + (notRun ? ", " + notRun + " NOT RUN" : "")));
process.exit(Math.min(failed, 63));
