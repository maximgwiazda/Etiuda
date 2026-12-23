/* The install plan, held at node level: every argument vector, every key and path, and every
 * clause of every verdict in tests/install-plan.js, each against a planted flaw.
 *
 *   node tests/install-plan-selftest.js
 *
 * WHAT IT PROVES AND WHAT IT CANNOT. It proves that the update and all-users legs pass the
 * installer what NSIS reads as meant, look where electron-builder writes, and judge the facts they
 * collect so that each broken fact reddens its own row and nothing else. It cannot prove that the
 * facts the gate collects on a real desk are the true ones: that is tests/update-install.js in a
 * machine window, with an installer, and for the all-users leg an elevated shell.
 *
 * THE METHOD FOR THE VERDICTS. One set of good facts, which must be green in every row; then one
 * mutant per clause, which must redden exactly the row that clause belongs to. A mutant that
 * reddens nothing is a clause with no teeth; one that reddens two is two claims in one row. And a
 * judge fed no facts at all must redden every row, or an empty collection would pass.
 *
 * Exit code is the number of failed checks, capped at 63. */
"use strict";
const path = require("node:path");
const fs = require("node:fs");
const P = require("./install-plan.js");

let checks = 0, fails = 0;
const notRun = [];
const ok = (cond, what) => { checks++; console.log((cond ? "  ok   " : "  FAIL ") + what); if (!cond) fails++; };

/* ---- 0. the templates the patch tool is held against ----------------------------------------------------------------
   tools/patch-nsis.cjs edits electron-builder's templates in place at package time, so the copy under node_modules may already be
   patched, and a row lifted from the tool would then change nothing. Every leg that patches a copy, or reads the template's own
   text, starts from app-builder-lib's published tarball instead: unpacked once per version under the temp folder, and refused if
   any patch mark is in it. Without the tarball (offline) the legs that need it fail, naming this. */
const NSIS_MARKS = ["TurnStill", "etiudaSetupNotFinished", "etiudaFolderCheck", "ETIUDA_TURN_STILL"];
const nsisFilesOf = (dir) => {
  const out = [];
  const walk = (d, rel) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { if (e.isDirectory()) walk(path.join(d, e.name), rel + e.name + "/"); else out.push(rel + e.name); } };
  walk(dir, "");
  return out;
};
const nsisMarked = (dir) => nsisFilesOf(dir).reduce((acc, f) => {
  const t = fs.readFileSync(path.join(dir, f), "utf8");
  for (const m of NSIS_MARKS) if (t.indexOf(m) > -1) acc.push(f + ": " + m);
  return acc;
}, []);
let pristineMemo = null;
function pristineNsis() {
  if (pristineMemo) return pristineMemo;
  try {
    const cp = require("node:child_process"), os = require("node:os");
    const libPkg = require.resolve("app-builder-lib/package.json", { paths: [path.join(__dirname, "..")] });
    const version = JSON.parse(fs.readFileSync(libPkg, "utf8")).version;
    const root = path.join(os.tmpdir(), "etiuda-nsis-pristine-" + version), dir = path.join(root, "package", "templates", "nsis");
    if (!fs.existsSync(dir)) {
      const work = fs.mkdtempSync(path.join(os.tmpdir(), "etiuda-nsis-pack-")), out = path.join(work, "out"), pack = path.join(work, "pack");
      try {
      fs.mkdirSync(out); fs.mkdirSync(pack);
      const so = { cwd: pack, encoding: "utf8", shell: process.platform === "win32", stdio: ["ignore", "pipe", "pipe"], timeout: 180000 };
      const name = String(cp.execFileSync("npm", ["pack", "app-builder-lib@" + version, "--silent", "--pack-destination", pack], so)).trim().split(/\r?\n/).pop();
      cp.execFileSync("tar", ["-xzf", "pack/" + name, "-C", "out", "package/templates/nsis"], Object.assign({}, so, { cwd: work, shell: false }));
      if (!fs.existsSync(path.join(out, "package", "templates", "nsis"))) throw new Error("the tarball holds no templates/nsis");
      try { fs.renameSync(out, root); } catch (e) { if (!fs.existsSync(dir)) throw e; }
      } finally { fs.rmSync(work, { recursive: true, force: true }); }
    }
    for (const need of ["installSection.nsh", "multiUserUi.nsh", "multiUser.nsh"]) if (!fs.existsSync(path.join(dir, need))) throw new Error(root + " lacks " + need);
    const marked = nsisMarked(dir);
    if (marked.length) throw new Error("the extracted templates carry a patch mark (" + marked.slice(0, 3).join("; ") + "), so " + root + " is not pristine");
    pristineMemo = { dir, version, why: "" };
  } catch (e) { pristineMemo = { dir: null, version: "", why: "pristine templates unavailable: " + String(e.message || e).split("\n")[0] }; }
  return pristineMemo;
}
/* The pristine templates copied into `to`; a named throw where they cannot be had, which each leg's own catch reports. */
function copyPristine(to) {
  const p = pristineNsis();
  if (!p.dir) throw new Error(p.why);
  fs.cpSync(p.dir, to, { recursive: true });
}
{
  const p = pristineNsis();
  ok(!!p.dir, "0a app-builder-lib's own templates are had pristine, from its published tarball" + (p.dir ? " (" + p.version + ", no patch mark in " + nsisFilesOf(p.dir).length + " files)" : ": " + p.why));
  if (p.dir) {
    let differs = [];
    try {
      const inst = path.join(path.dirname(require.resolve("app-builder-lib/package.json", { paths: [path.join(__dirname, "..")] })), "templates", "nsis");
      differs = nsisFilesOf(p.dir).filter((f) => !fs.existsSync(path.join(inst, f)) || fs.readFileSync(path.join(inst, f), "utf8") !== fs.readFileSync(path.join(p.dir, f), "utf8"));
    } catch (e) { differs = []; }
    if (differs.length) console.log("  note 0a: the templates under node_modules are patched (" + differs.length + " files differ from the tarball's); the legs below use the tarball's");
  }
}

/* ---- 1. the GUID, two implementations and a known answer ------------------------------------ */

/* RFC 4122 appendix B's name-based example as widely reproduced: the DNS namespace and
   "www.example.com" give this v5 UUID. A known answer that owes nothing to electron-builder. */
const DNS_NS = "6ba7b810-9dad-11d1-80b4-00c04fd430c8";
ok(P.uuidV5("www.example.com", DNS_NS) === "2ed6657d-e927-568b-95e1-2665a8aea6a2",
  "1a uuidV5 gives the published v5 answer for www.example.com in the DNS namespace: "
  + P.uuidV5("www.example.com", DNS_NS));
let builderUuid = null;
try { builderUuid = require(require.resolve("builder-util-runtime", { paths: [path.join(__dirname, "..")] })).UUID; }
catch (e) { builderUuid = null; }
if (builderUuid) {
  const ids = ["app.etiuda.desktop", "app.etiuda.studio"];
  /* AS NsisTarget.js CALLS IT, with the namespace PARSED to bytes: given the string, UUID.v5 hashes
     the string's characters and answers another GUID, which is how this leg's first run went red
     on 2026-09-28 against a plan that was right. */
  const theirs = ids.map(id => builderUuid.v5(id, builderUuid.parse(P.BUILDER_NS)));
  const ours = ids.map(P.appGuid);
  ok(JSON.stringify(theirs) === JSON.stringify(ours),
    "1b the GUID the installer keys its registry entries by is electron-builder's own: "
    + ids.map((id, i) => id + " -> " + ours[i] + (ours[i] === theirs[i] ? "" : " (builder says " + theirs[i] + ")")).join(", "));
} else {
  notRun.push("1b, builder-util-runtime is not installed");
  console.log("  NOT RUN 1b: builder-util-runtime is not installed, so the GUID is held to the RFC answer alone");
}
/* AND THE NAMESPACE IS THE ONE THE BUILDER USES TODAY, read out of NsisTarget.js itself, so an
   electron-builder that changed it would redden here before an installer keyed its registry by
   another GUID than the gate looks for. */
let nsTarget = "";
try {
  const f = path.join(path.dirname(require.resolve("app-builder-lib/package.json", { paths: [path.join(__dirname, "..")] })),
                      "out", "targets", "nsis", "NsisTarget.js");
  nsTarget = (/ELECTRON_BUILDER_NS_UUID\s*=\s*[\w.]*UUID\.parse\("([0-9a-f-]{36})"\)/.exec(fs.readFileSync(f, "utf8")) || [])[1] || "none found";
} catch (e) { nsTarget = ""; }
if (nsTarget) ok(nsTarget === P.BUILDER_NS, "1d electron-builder's NsisTarget.js parses the namespace " + nsTarget + ", the plan's own");
else { notRun.push("1d, app-builder-lib is not installed"); console.log("  NOT RUN 1d: app-builder-lib is not installed"); }
ok(P.appGuid("app.etiuda.desktop") !== P.appGuid("app.etiuda.desktoq")
   && P.appGuid("app.etiuda.desktop") !== P.appGuid("app.etiuda.studio"),
  "1c control: one character of the appId moves the GUID, and the two products' GUIDs differ, so 1b"
  + " compares something and the two trees' installers never share a key");

/* ---- 2. the argument vectors ------------------------------------------------------------------ */

const DIR = "C:\\Users\\lab\\etiuda-update-x\\prog";
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
ok(eq(P.installArgs({ mode: "user", dir: DIR }), ["/S", "/currentuser", "/D=" + DIR])
   && eq(P.installArgs({ mode: "machine", dir: DIR }), ["/S", "/allusers", "/D=" + DIR])
   && eq(P.installArgs({ mode: "user" }), ["/S", "/currentuser"])
   && eq(P.installArgs({ mode: "user", dir: DIR.replace(/\\/g, "/") }), ["/S", "/currentuser", "/D=" + DIR]),
  "2a the vectors: per user and all users with /D last and unquoted, the update with no /D so the"
  + " setup finds the folder itself, and forward slashes turned to backslashes: "
  + JSON.stringify(P.installArgs({ mode: "machine", dir: DIR })));
ok(eq(P.uninstallArgs("user"), ["/S", "/currentuser"]) && eq(P.uninstallArgs("machine"), ["/S", "/allusers"])
   && eq(P.plainArgs(DIR), ["/S", "/D=" + DIR]),
  "2b the uninstallers take the context they were installed in, and A10's plain vector carries no"
  + " context flag: " + JSON.stringify(P.plainArgs(DIR)));
const refusals = [
  ["a space", { mode: "user", dir: "C:\\Program Files\\Etiuda" }, /space/],
  ["a quote", { mode: "user", dir: "C:\\lab\\\"x" }, /quote/],
  ["a relative path", { mode: "user", dir: "lab\\prog" }, /absolute/],
  ["an empty folder", { mode: "user", dir: "" }, /no folder/],
  ["a mode nobody has", { mode: "everyone", dir: DIR }, /user or machine/],
];
for (const [what, o, re] of refusals) {
  let said = "";
  try { P.installArgs(o); said = "ACCEPTED"; } catch (e) { said = e.message; }
  ok(re.test(said), "2c installArgs refuses " + what + ": " + said);
}
/* argsFault is what the gate asks of every vector before it runs one. Good vectors pass; each
   mutant names its own fault. */
const good = [[P.installArgs({ mode: "user", dir: DIR }), "user"], [P.installArgs({ mode: "machine", dir: DIR }), "machine"],
              [P.installArgs({ mode: "user" }), "user"], [P.uninstallArgs("machine"), "machine"]];
ok(good.every(([a, m]) => P.argsFault(a, m) === ""),
  "2d every vector the plan builds passes argsFault: " + good.map(([a, m]) => m + " " + JSON.stringify(P.argsFault(a, m))).join(", "));
const faults = [
  ["/D not last", ["/S", "/D=" + DIR, "/currentuser"], "user", /only last/],
  ["no /S", ["/currentuser", "/D=" + DIR], "user", /not silent/],
  ["both context flags", ["/S", "/currentuser", "/allusers", "/D=" + DIR], "machine", /alone was meant/],
  ["the other context", ["/S", "/currentuser", "/D=" + DIR], "machine", /alone was meant/],
  ["no context flag", P.plainArgs(DIR), "user", /alone was meant/],
  ["a quoted /D", ["/S", "/currentuser", "/D=\"" + DIR + "\""], "user", /quote/],
];
for (const [what, a, m, re] of faults)
  ok(re.test(P.argsFault(a, m)), "2e argsFault catches " + what + ": " + P.argsFault(a, m));

/* ---- 3. the keys and the folders --------------------------------------------------------------- */

const G = P.appGuid("app.etiuda.desktop");
const ku = P.registryKeys("user", G), km = P.registryKeys("machine", G);
ok(ku.uninstall === "HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\" + G
   && ku.install === "HKCU:\\Software\\" + G && km.uninstall.indexOf("HKLM:\\") === 0
   && km.install === "HKLM:\\Software\\" + G && km.classes === "HKLM:\\Software\\Classes",
  "3a the keys: " + ku.uninstall + ", " + ku.install + ", and their HKLM twins for all users");
const H = P.scratchHome("C:\\lab\\etiuda-update-x");
const under = p => p.toLowerCase().indexOf(H.HOME.toLowerCase() + "\\") === 0;
ok(Object.values(H.places).every(under) && under(H.documents) && H.env.USERPROFILE === H.HOME
   && H.env.APPDATA === H.places.ApplicationData && H.env.LOCALAPPDATA === H.places.LocalApplicationData
   && H.make.length === 5,
  "3b the scratch home: all four places Windows is asked for and Documents are under " + H.HOME
  + ", and the three variables a child gets agree with them");
ok(P.userDataName({ name: "etiuda" }) === "etiuda"
   && P.userDataName({ name: "etiuda-studio", productName: "Etiuda Studio" }) === "Etiuda Studio"
   && P.userDataName({}) === "",
  "3c the user-data folder name is Electron's: productName where there is one, else name");
ok(P.defaultUserInstallDir(H.places.LocalApplicationData, "Etiuda") === path.win32.join(H.places.LocalApplicationData, "Programs", "Etiuda"),
  "3d the default per-user folder a setup with no /D and no older copy would use: "
  + P.defaultUserInstallDir(H.places.LocalApplicationData, "Etiuda"));

/* ---- 4. the verdicts, each clause against its own planted flaw ------------------------------- */

function holdJudge(name, judge, facts, mutants) {
  const base = judge(facts);
  const bad = base.filter(r => !r.ok);
  ok(bad.length === 0, "4 " + name + ": the good facts are green in all " + base.length + " rows"
    + (bad.length ? "; RED: " + bad.map(r => r.id + " " + r.what).join(" | ") : ""));
  const empty = judge({}).filter(r => r.ok);
  ok(empty.length === 0, "4 " + name + ": fed no facts, every row is red (" + empty.length + " green: "
    + empty.map(r => r.id).join(", ") + ")");
  const ids = new Set();
  for (const [what, patch, want] of mutants) {
    const f = JSON.parse(JSON.stringify(facts));
    patch(f);
    const red = judge(f).filter(r => !r.ok).map(r => r.id);
    ids.add(want);
    ok(red.length === 1 && red[0] === want,
      "4 " + name + " mutant, " + what + ": reddens " + JSON.stringify(red) + ", want [" + JSON.stringify(want) + "]");
  }
  const uncovered = base.map(r => r.id).filter(id => !ids.has(id));
  ok(uncovered.length === 0, "4 " + name + ": every row has at least one mutant of its own"
    + (uncovered.length ? "; NONE FOR " + uncovered.join(", ") : ""));
}

const PROG = "C:\\lab\\home\\prog";
const EXE = PROG + "\\Etiuda.exe";
const updateFacts = {
  setupExit: 0, dir: PROG, exe: EXE, exeThere: true, installLocation: PROG,
  defaultDir: "C:\\lab\\home\\AppData\\Local\\Programs\\Etiuda", defaultDirExists: false,
  programOld: "a".repeat(64), programNew: "b".repeat(64), programTree: "b".repeat(64),
  plantKept: true, stagingClear: true, appKeys: 1, keyName: G, keyBefore: G, version: "2.0.1", wantVersion: "2.0.1",
  uninstallString: "\"" + PROG + "\\Uninstall Etiuda.exe\" /currentuser",
  shortcuts: { desktop: { count: 1, target: EXE, hotkey: "Ctrl+Alt+E" }, startMenu: { count: 1, target: EXE } },
  hotkeyWant: "Ctrl+Alt+E",
  assocCmd: "\"" + EXE + "\" \"%1\"",
  deskBefore: "d".repeat(64), deskAfter: "d".repeat(64),
  catalogsBefore: { "desk-notes.ec": "e".repeat(64) }, catalogsAfter: { "desk-notes.ec": "e".repeat(64) },
  cacheExists: false,
};
holdJudge("judgeUpdate", P.judgeUpdate, updateFacts, [
  ["the setup exited 199", f => { f.setupExit = 199; }, "U1"],
  ["no Etiuda.exe in the old folder", f => { f.exeThere = false; }, "U2"],
  ["the key names another folder", f => { f.installLocation = "C:\\elsewhere"; }, "U2"],
  ["a second copy in the default folder", f => { f.defaultDirExists = true; }, "U2"],
  ["the older program is still there", f => { f.programNew = f.programOld; }, "U3"],
  ["a program that is not this tree's", f => { f.programNew = "c".repeat(64); }, "U3"],
  /* The gate refuses this case at U0b before any update runs, so without this mutant the clause
     `programNew !== programOld` was redundant and a plant removing it stayed green (2026-09-28). */
  ["the older copy is this tree's program, U0b bypassed", f => { f.programOld = f.programTree; }, "U3"],
  ["the person's own file in the folder lost", f => { f.plantKept = false; }, "U4"],
  ["a staged copy left beside the folder", f => { f.stagingClear = false; }, "U4"],
  ["two uninstall keys", f => { f.appKeys = 2; }, "U5"],
  ["a different key", f => { f.keyName = "other"; }, "U5"],
  ["the older version on the key", f => { f.version = "2.0.0"; }, "U5"],
  ["an all-users uninstall string", f => { f.uninstallString = f.uninstallString.replace("/currentuser", "/allusers"); }, "U5"],
  ["two Desktop shortcuts", f => { f.shortcuts.desktop.count = 2; }, "U6"],
  ["a Start Menu shortcut to another folder", f => { f.shortcuts.startMenu.target = "C:\\old\\Etiuda.exe"; }, "U6"],
  ["the person's hotkey lost", f => { f.shortcuts.desktop.hotkey = ""; }, "U6b"],
  ["the association to another copy", f => { f.assocCmd = "\"C:\\old\\Etiuda.exe\" \"%1\""; }, "U7"],
  ["the desk rewritten", f => { f.deskAfter = "f".repeat(64); }, "U8"],
  ["a catalog gone", f => { f.catalogsAfter = {}; }, "U8b"],
  ["a catalog changed", f => { f.catalogsAfter["desk-notes.ec"] = "0".repeat(64); }, "U8b"],
  ["the cached setup left", f => { f.cacheExists = true; }, "U9"],
]);

const runFacts = {
  booted: true, cards: 12, wantCards: 12, still: true, keyStill: "1",
  keysBefore: { eMotionOff: "1", eCatalog: "{}" }, keysAfter: { eMotionOff: "1", eCatalog: "{}", eNew: "x" },
  controlBooted: true, controlCards: 0, controlStill: false,
};
holdJudge("judgeUpdatedRun", P.judgeUpdatedRun, runFacts, [
  ["no cards", f => { f.cards = 0; }, "U10"],
  ["the app did not boot", f => { f.booted = false; }, "U10"],
  ["the setting not in effect", f => { f.still = false; }, "U10b"],
  ["the setting gone from the desk", f => { f.keyStill = undefined; }, "U10b"],
  ["a key the older copy left changed", f => { f.keysAfter.eCatalog = "{\"x\":1}"; }, "U10c"],
  ["a key the older copy left dropped", f => { delete f.keysAfter.eCatalog; }, "U10c"],
  ["the control shows cards", f => { f.controlCards = 12; }, "U11"],
  ["the control keeps the setting", f => { f.controlStill = true; }, "U11"],
]);

const PM = "C:\\lab\\pm";
const allFacts = {
  setupExit: 0, exeThere: true, dir: PM,
  machineKeys: 1, machineLocation: PM, uninstallString: "\"" + PM + "\\Uninstall Etiuda.exe\" /allusers", userKeysAdded: 0,
  machineInstallKey: PM,
  commonDesktop: 1, commonPrograms: 1, userDesktop: 0, userPrograms: 0,
  machineAssocCmd: "\"" + PM + "\\Etiuda.exe\" \"%1\"", userAssocChanged: false,
  userCacheExists: false, machineCacheExists: false,
  booted: true, userDataInHome: true,
  goneSeconds: 4, exeAfter: false, machineKeysAfter: 0, machineInstallKeyAfter: "",
  commonDesktopAfter: 0, commonProgramsAfter: 0, machineAssocCmdAfter: "",
  deskKept: true,
  perUserExit: 0, perUserKeys: 1, perUserMachineKeys: 0,
};
holdJudge("judgeAllUsers", P.judgeAllUsers, allFacts, [
  ["the elevated install exited 2", f => { f.setupExit = 2; }, "A1"],
  ["the key under HKCU instead", f => { f.machineKeys = 0; f.userKeysAdded = 1; }, "A2"],
  ["a per-user uninstall string", f => { f.uninstallString = f.uninstallString.replace("/allusers", "/currentuser"); }, "A2"],
  ["the install key names nothing", f => { f.machineInstallKey = ""; }, "A3"],
  ["the shortcut in the user's own Desktop", f => { f.commonDesktop = 0; f.userDesktop = 1; }, "A4"],
  ["the association under HKCU instead", f => { f.machineAssocCmd = ""; f.userAssocChanged = true; }, "A5"],
  ["the user's cached setup left, the context dance gone", f => { f.userCacheExists = true; }, "A6"],
  ["a cache under ProgramData", f => { f.machineCacheExists = true; }, "A6"],
  ["the desk outside the user's AppData", f => { f.userDataInHome = false; }, "A7"],
  ["the folder still there", f => { f.exeAfter = true; }, "A8"],
  ["the HKLM install key left behind", f => { f.machineInstallKeyAfter = PM; }, "A8"],
  ["the public Desktop shortcut left", f => { f.commonDesktopAfter = 1; }, "A8"],
  ["the association left", f => { f.machineAssocCmdAfter = f.machineAssocCmd; }, "A8"],
  ["the user's desk removed", f => { f.deskKept = false; }, "A9"],
  ["the plain install went per machine, the 2026-09-17 residue", f => { f.perUserKeys = 0; f.perUserMachineKeys = 1; }, "A10"],
  ["the plain install exited 199", f => { f.perUserExit = 199; }, "A10"],
]);

/* ---- 5. the gate uses the judges it is held to ------------------------------------------------ */

/* A CALL, NOT A MENTION: comment lines and block comments are dropped before counting, because a
   text leg that reads comments stays green with the call reverted and kept in a comment (measured
   2026-09-27). Each judge must be called at least once in the gate's code, and so must argsFault. */
const gateSrc = fs.readFileSync(path.join(__dirname, "update-install.js"), "utf8")
  .replace(/\/\*[\s\S]*?\*\//g, "").split(/\r?\n/).map(l => l.replace(/(^|\s)\/\/.*$/, "")).join("\n");
const calls = ["judgeUpdate", "judgeUpdatedRun", "judgeAllUsers", "argsFault", "installArgs", "uninstallArgs", "plainArgs"]
  .map(n => [n, (gateSrc.match(new RegExp("\\bP\\." + n + "\\(", "g")) || []).length]);
ok(calls.every(([, n]) => n > 0),
  "5a tests/update-install.js calls every judge and every vector builder here, by regex for `P.<name>(` over its"
  + " code with comments dropped: " + calls.map(([k, n]) => k + " " + n).join(", "));
const commented = "/* P.judgeUpdate( */ // P.judgeAllUsers(\nconst x = 1;"
  .replace(/\/\*[\s\S]*?\*\//g, "").split(/\r?\n/).map(l => l.replace(/(^|\s)\/\/.*$/, "")).join("\n");
ok(!/\bP\.judge/.test(commented), "5b control: the same reading of a call kept only in comments finds none");

/* ---- 6. the page readings the gate copied are the reinstall loop's own ------------------------ */

/* Text from `const NAME = ` to the end of the first line that starts with `}`, in each file. A copy
   that drifted from its source would read a different screen from the one the reinstall loop's
   legs were proved on. */
const blockOf = (text, name) => {
  const t = text.replace(/\r\n/g, "\n");
  const at = t.indexOf("const " + name + " = ");
  if (at < 0) return null;
  const end = t.indexOf("\n}", at);
  if (end < 0) return null;
  const eol = t.indexOf("\n", end + 1);
  return t.slice(at, eol < 0 ? t.length : eol);
};
const reSrc = fs.readFileSync(path.join(__dirname, "reinstall.js"), "utf8");
const upSrc = fs.readFileSync(path.join(__dirname, "update-install.js"), "utf8");
const pages = ["SEEN", "SKIP_TOUR", "DRIVE_BLUR_OFF"].map(n => [n, blockOf(reSrc, n), blockOf(upSrc, n)]);
ok(pages.every(([, a, b]) => !!a && a === b),
  "6a the three page readings in tests/update-install.js are tests/reinstall.js's, text for text: "
  + pages.map(([n, a, b]) => n + " " + (!a ? "NOT IN reinstall.js" : !b ? "NOT IN update-install.js" : a === b ? a.length + " chars equal" : "DIFFERENT")).join(", "));
const drifted = pages[0][1] ? pages[0][1].replace("#list .card", "#list .cards") : "";
ok(!!drifted && drifted !== pages[0][2], "6b control: one selector changed in a copy of SEEN reads as different");

/* ---- 7. semver comparison with pre-release tags and installer actions ------------------------ */
/* These cases hold the JS twin, compareSemver in tests/install-plan.js. The installer's own CompareSemver in
   shell/installer.nsh is held only by reading: no leg runs NSIS. */

const semverCases = [
  ["2.0.0-dev", "2.0.0", -1, "2.0.0-dev is older than 2.0.0"],
  ["2.0.0", "2.0.0", 0, "equal strings are the same"],
  ["2.0.1", "2.0.0", 1, "2.0.1 is newer than 2.0.0"],
  ["1.9.9", "2.0.0", -1, "1.9.9 is older than 2.0.0"],
  ["2.0.0-alpha", "2.0.0-beta", -1, "alpha is older than beta"],
  ["2.0.0-dev", "2.0.0-rc.1", -1, "dev is older than rc.1 (alphabetic prerelease, the pair LogicLib's integer < judged equal)"],
  ["2.0.0-beta.1", "2.0.0-beta.2", -1, "beta.1 is older than beta.2"],
  ["2.0.0-beta.2", "2.0.0-beta.11", -1, "beta.2 is older than beta.11 (numeric prerelease)"],
  ["2.0.0-alpha", "2.0.0-alpha.1", -1, "fewer prerelease fields has lower precedence"],
  ["2.0.0-1", "2.0.0-2", -1, "numeric prerelease comparison"],
  ["2.0.0+build1", "2.0.0+build2", 0, "build metadata is ignored in precedence"],
  ["invalid", "2.0.0", null, "unparseable string answers null"],
  ["", "2.0.0", null, "empty string answers null"],
];
for (const [a, b, expected, msg] of semverCases) {
  let cmp;
  try { cmp = P.compareSemver(a, b); } catch (e) { cmp = "THREW"; }
  ok(cmp === expected, "7a semver: " + msg + " (" + a + " vs " + b + " -> " + cmp + ")");
}

const outcomeCases = [
  ["1.9.0", "2.0.0", "older", "Update"],
  ["2.0.0-dev", "2.0.0", "older", "Update"],
  ["2.0.0", "2.0.0", "same", "Reinstall"],
  ["2.1.0", "2.0.0", "newer", "Reinstall"],
  ["unreadable", "2.0.0", "unreadable", "Reinstall"],
  ["", "2.0.0", "unreadable", "Reinstall"],
  [null, "2.0.0", "unreadable", "Reinstall"],
];
for (const [installed, current, outcome, action] of outcomeCases) {
  let gotOutcome, gotAction;
  try {
    gotOutcome = P.recogniseOutcome(installed, current);
    gotAction = P.recogniseAction(gotOutcome);
  } catch (e) { gotOutcome = "THREW"; gotAction = "THREW"; }
  ok(gotOutcome === outcome && gotAction === action,
    "7b outcome: installed " + JSON.stringify(installed) + " vs current " + current
    + " maps to " + gotOutcome + " -> " + gotAction);
}

/* ---- 8. installer script recognition verification ------------------------------------------- */

let recogInfo;
try {
  const nsh = fs.readFileSync(path.join(__dirname, "..", "shell", "installer.nsh"), "utf8");
  recogInfo = P.readInstallerRecognise(nsh);
} catch (e) { recogInfo = { error: e.message }; }

ok(recogInfo && recogInfo.inCustomInit === true,
  "8a recognition runs in the install side's init (customInit), before any file is written");
ok(recogInfo && recogInfo.readsInstalledVersion === true,
  "8b recognition reads the installed version from the key electron-builder writes (${UNINSTALL_REGISTRY_KEY})");
ok(recogInfo && recogInfo.comparesVersions === true,
  "8c recognition compares versions and handles older, same, newer and unreadable");
ok(recogInfo && recogInfo.silentSkips === true,
  "8d silent install skips the dialog entirely");
ok(recogInfo && recogInfo.cancelQuits === true,
  "8e cancel quits without change");
ok(recogInfo && recogInfo.hasCopywriterWordsEn === true && recogInfo.hasCopywriterWordsPl === true,
  "8f copywriter words present for English and Polish exactly");
ok(recogInfo && recogInfo.placeholdersMarked === true,
  "8g placeholders in LangString lines are marked with '; placeholder: the copywriter's'");

/* ---- 9. package-time patch verification ---------------------------------------------------- */

/* The patch tool runs on COPIES of the installed templates in a scratch root, so this leg neither depends on whether
   node_modules was patched already nor writes into it; applying twice must change nothing (idempotent). */
let patchStatus, patchTwiceSame = false;
try {
  const patchTool = require("../tools/patch-nsis.cjs");
  const fsx = require("node:fs"), osx = require("node:os");
  const lab = fsx.mkdtempSync(path.join(osx.tmpdir(), "etiuda-nsis-patch-"));
  const to = patchTool.getPaths(lab);
  fsx.mkdirSync(path.dirname(to.multiUserUi), { recursive: true });
  copyPristine(path.dirname(to.multiUserUi));
  patchStatus = patchTool.applyNsisPatches(lab);
  const once = fsx.readFileSync(to.multiUserUi, "utf8") + fsx.readFileSync(to.installSection, "utf8");
  patchTool.applyNsisPatches(lab);
  patchTwiceSame = once === fsx.readFileSync(to.multiUserUi, "utf8") + fsx.readFileSync(to.installSection, "utf8");
  fsx.rmSync(lab, { recursive: true, force: true });
} catch (e) { patchStatus = { error: e.message }; }

ok(patchStatus && patchStatus.multiUserUiPatched === true,
  "9a multiUserUi.nsh checks elevated child exit code $2 on $1 = 1 rather than bare Quit");
ok(patchStatus && patchStatus.installSectionPatched === true,
  "9b installSection.nsh runs CHECK_APP_RUNNING without UAC_IsInnerInstance guard");
ok(patchTwiceSame, "9c the patch applied a second time changes nothing");
{
  const nsh = require("node:fs").readFileSync(path.join(__dirname, "..", "shell", "installer.nsh"), "utf8");
  const defs = (nsh.match(/LangString etiudaSetupNotFinished \$\{ID\} "[^"]*\$2[^"]*"/g) || []).length;
  ok(defs === 2, "9d the string the patched page shows for a child that did not finish is defined in both languages, naming the code: " + defs);
  /* The patched leave function is compiled into the uninstaller as well (assistedInstaller.nsh inserts
     PAGE_INSTALL_MODE on that side). A definition under !ifndef BUILD_UNINSTALLER is then missing there. */
  const uninstallerLangCount = (text, name) => {
    const stack = [], re = new RegExp("^LangString\\s+" + name + "\\b");
    let visible = 0;
    for (const line of text.split(/\r?\n/)) {
      const t = line.trim();
      if (/^!ifndef\s+BUILD_UNINSTALLER\b/.test(t)) { stack.push(true); continue; }
      if (/^!if(?:def|ndef|macrodef)?\b/.test(t)) { stack.push(false); continue; }
      if (/^!endif\b/.test(t)) { stack.pop(); continue; }
      if (stack.indexOf(true) > -1) continue;
      if (re.test(t)) visible++;
    }
    return visible;
  };
  ok(uninstallerLangCount(nsh, "etiudaSetupNotFinished") === 2,
    "9e the did-not-finish string is defined for the uninstaller compile too, not only the installer's: "
    + uninstallerLangCount(nsh, "etiudaSetupNotFinished"));
  ok(uninstallerLangCount(nsh.replace(/LangString etiudaSetupNotFinished/g, "!ifndef BUILD_UNINSTALLER\nLangString etiudaSetupNotFinished"), "etiudaSetupNotFinished") === 0,
    "9e control: the same string put back under !ifndef BUILD_UNINSTALLER reads none");
}
ok(recogInfo && recogInfo.bringsInnerToFront === true,
  "9c elevated inner copy is brought to front with BringToFront in skipLicenseIfInner");

/* ---- 10. where the install is registered, and where its shortcuts go, in both modes ----------- */
/* NSIS itself is held only by reading: these rows read app-builder-lib's templates as installed and shell/installer.nsh,
   and no leg compiles or runs either. Each row has a planted control beside it that must read red. */
{
  const T = P.nsisTemplates(path.join(__dirname, ".."));
  const NSH = fs.readFileSync(path.join(__dirname, "..", "shell", "installer.nsh"), "utf8");
  const S = P.readInstallScopes(T, NSH);
  const mut = (k, from, to) => { const c = Object.assign({}, T); c[k] = String(c[k]).replace(from, to); return c; };
  const nshMut = (from, to) => NSH.replace(from, to);

  ok(Object.values(T).every(s => s.length > 0), "10a the six templates are read from app-builder-lib as installed: "
    + Object.entries(T).map(([k, v]) => k + " " + v.length).join(", "));
  ok(S.writes && S.modes, "10b the uninstall key (DisplayName, UninstallString, DisplayVersion) is written to SHELL_CONTEXT, which"
    + " a per-user install sets to the current user (HKCU) and an all-users install to all (HKLM)");
  ok(!P.readInstallScopes(mut("include/installer.nsh", /(WriteRegStr\s+)SHELL_CONTEXT(\s+"\$\{UNINSTALL_REGISTRY_KEY\}"\s+"DisplayVersion")/, "$1HKLM$2"), NSH).writes,
    "10b control: DisplayVersion written to HKLM whatever the mode reads red");
  ok(S.order, "10c the key is written after the running app is closed and the files are copied, and before the shortcuts,"
    + " so a run that left shortcuts wrote it");
  ok(!P.readInstallScopes(mut("installSection.nsh", /(!insertmacro registryAddInstallInfo)\r?\n(!insertmacro addStartMenuLink[^\n]*)/, "$2\n$1"), NSH).order,
    "10c control: the shortcuts before the key reads red");
  ok(S.view && S.readsBoth, "10d the recognition reads DisplayVersion under the same key in HKLM and HKCU, after .onInit has set"
    + " the 64-bit view the write uses and after initMultiUser");
  ok(!P.readInstallScopes(T, nshMut(/ReadRegStr \$1 HKCU "\$\{UNINSTALL_REGISTRY_KEY\}" "DisplayVersion"/, "ReadRegStr $1 HKCU \"Software\\Etiuda\" \"DisplayVersion\"")).readsBoth,
    "10d control: the per-user read pointed at another key reads red");
  ok(S.unDeletes, "10e the uninstaller deletes the key from SHELL_CONTEXT, the scope its own mode sets");
  ok(S.unpaired.length === 0, "10f every block of shell/installer.nsh that changes the shell context changes it back: "
    + (S.unpaired.join(", ") || "none unpaired"));
  ok(P.readInstallScopes(T, nshMut(/(\r?\n)(\s*)Delete "\$LOCALAPPDATA\\\$\{APP_INSTALLER_STORE_FILE\}"[\s\S]*?SetShellVarContext all/, "$1$2Delete x")).unpaired.indexOf("customInstall") > -1,
    "10f control: customInstall left in the current user's context reads red");

  ok(S.linksFromContext && S.bothAfterMode, "10g install and uninstall both build the Start menu and desktop shortcuts from"
    + " $SMPROGRAMS and $DESKTOP after the mode has set the context, so each removes what the other wrote in its own scope");
  ok(S.staleBoth && S.staleCalled, "10h the uninstaller also removes a shortcut of the same name in the other scope when no"
    + " installation is registered there (InstallLocation empty), puts the context back, and leaves it under --keep-shortcuts");
  ok(!P.readInstallScopes(T, nshMut(/(ReadRegStr \$0 HKCU "\$\{INSTALL_REGISTRY_KEY\}" InstallLocation\s*\r?\n\s*)\$\{If\} \$0 == ""/, "$1${If} 1 == 1")).staleBoth,
    "10h control: the user's shortcut removed even while a per-user copy is registered reads red");
  ok(!P.readInstallScopes(T, nshMut(/(Delete "\$DESKTOP\\\$\{SHORTCUT_NAME\}\.lnk"\s*\r?\n\s*)SetShellVarContext all/, "$1")).staleBoth,
    "10h control: the context left in the current user's after the removal reads red");
  ok(!P.readInstallScopes(T, nshMut(/\s*Call un\.RemoveStaleLinks/, "")).staleCalled,
    "10h control: the removal never called from the uninstall reads red");
}

/* ---- 11. every message box answers a silent run --------------------------------------------- */
/* NSIS shows a MessageBox that has no /SD even under /S, so one such box hangs a silent push nobody watches. This scan is
   its own, not the patch tool's: the whole template folder as the tool leaves it (on a copy) and every .nsh under shell/.
   A box this leg should pass unanswered goes in EXEMPT as "file:line why"; none does. */
{
  const osx = require("node:os");
  const EXEMPT = [];
  const ANSWER = /\/SD\s+ID(?:OK|CANCEL|ABORT|RETRY|IGNORE|YES|NO)\b/i;
  const boxes = (text, name) => {
    const out = { total: 0, open: [] };
    const lines = String(text).split(/\r?\n/);
    let inBlock = false;
    for (let i = 0; i < lines.length; i++) {
      const at = i + 1;
      let line = lines[i];
      while (/\\\s*$/.test(line) && i + 1 < lines.length) line = line.replace(/\\\s*$/, " ") + lines[++i];
      let t = line.trim();
      if (inBlock) { const e = t.indexOf("*/"); if (e < 0) continue; inBlock = false; t = t.slice(e + 2).trim(); }
      if (t.startsWith("/*")) { const e = t.indexOf("*/", 2); if (e < 0) { inBlock = true; continue; } t = t.slice(e + 2).trim(); }
      if (/^[;#]/.test(t) || !/\bmessagebox\b/i.test(t)) continue;
      out.total++;
      if (!ANSWER.test(t) && !EXEMPT.some(x => x.split(" ")[0] === name + ":" + at)) out.open.push(name + ":" + at);
    }
    return out;
  };
  const walk = (dir, base) => fs.readdirSync(dir, { withFileTypes: true }).flatMap(d => d.isDirectory()
    ? walk(path.join(dir, d.name), base) : /\.(nsh|nsi)$/i.test(d.name) ? [path.relative(base, path.join(dir, d.name)).replace(/\\/g, "/")] : []);
  const sweep = (dir, files) => files.reduce((acc, f) => {
    const r = boxes(fs.readFileSync(path.join(dir, f), "utf8"), f);
    acc.total += r.total; acc.open.push(...r.open); return acc;
  }, { total: 0, open: [] });

  const patchTool = require("../tools/patch-nsis.cjs");
  const ROOT = path.join(__dirname, "..");
  const lab = fs.mkdtempSync(path.join(osx.tmpdir(), "etiuda-nsis-silent-"));
  const to = path.dirname(patchTool.getPaths(lab).multiUserUi);
  let status = {}, files = [], after = { total: 0, open: ["not read"] }, twice = false, text = {};
  try {
    copyPristine(to);
    status = patchTool.applyNsisPatches(lab);
    files = walk(to, to);
    for (const f of files) text[f] = fs.readFileSync(path.join(to, f), "utf8");
    after = sweep(to, files);
    patchTool.applyNsisPatches(lab);
    twice = files.every(f => fs.readFileSync(path.join(to, f), "utf8") === text[f]);
  } catch (e) { status = { error: e.message }; }

  ok(files.length >= 10 && after.total >= 10 && after.open.length === 0,
    "11a every MessageBox in the patched templates carries a silent default: " + files.length + " files, " + after.total
    + " boxes, unanswered " + (after.open.join(", ") || "none"));
  const own = walk(path.join(ROOT, "shell"), ROOT);
  const mine = sweep(ROOT, own);
  ok(own.includes("shell/installer.nsh") && mine.total >= 2 && mine.open.length === 0,
    "11b and every box in the .nsh files this tree includes: " + own.join(", ") + ", " + mine.total + " boxes, unanswered "
    + (mine.open.join(", ") || "none"));
  const nsi = text["installer.nsi"] || "";
  const plant = nsi.replace(/("Unable to elevate, error \$0")\s*\/SD IDOK/, "$1");
  ok(plant !== nsi && boxes(plant, "installer.nsi").open.length === 1,
    "11c control: the silent elevation box with its default taken out reads red");
  const answers = [["installer.nsi", /"Unable to elevate, error \$0" \/SD IDOK\b/],
    ["include/installUtil.nsh", /"\$\(uninstallFailed\): \$R0" \/SD IDOK\b/],
    ["include/webPackage.nsh", /"Unable to download application package[^"]*" \/SD IDCANCEL IDRETRY download/],
    ["uninstaller.nsh", /"\$\(areYouSureToUninstall\)" \/SD IDOK IDOK \+2/]];
  const wrong = answers.filter(([f, re]) => !re.test(text[f] || "")).map(([f]) => f);
  ok(wrong.length === 0, "11d each box answers with the choice that ends the run without losing data (OK where OK is the only"
    + " button or goes on as the silent run already does, Cancel on the download retry, which retried would loop): "
    + (wrong.join(", ") || "all as chosen"));
  ok(status.silentDefaultsPatched === true && status.applied === true && twice,
    "11e the patch tool reads its own boxes back answered, and applied a second time changes nothing: " + JSON.stringify(status));
  let refused = null;
  try {
    fs.appendFileSync(path.join(to, "common.nsh"), "\n  MessageBox MB_OK \"a box no silent run answers\"\n");
    refused = patchTool.verifyNsisPatches(lab);
  } catch (e) { refused = { error: e.message }; }
  ok(refused && refused.applied === false && (refused.unanswered || []).some(u => /^common\.nsh:/.test(u)),
    "11f control: a new unanswered box in a template makes the patch tool refuse the build: "
    + JSON.stringify(refused && refused.unanswered));
  fs.rmSync(lab, { recursive: true, force: true });
}

/* ---- 12. the exit codes a deployment tool reads, each held to its path and to the list IT reads --------------- */
/* The list is README.md's table. Every SetErrorLevel the patched templates and this tree's includes can set is in it or
   named in INNER; portable.nsi is the portable target's, which this tree does not build. Each path is planted on a copy. */
{
  const osx = require("node:os");
  const ROOT = path.join(__dirname, ".."), DOC = "README.md";
  const APP_OPEN = { file: "shell/installer.nsh", text: () => fs.readFileSync(path.join(ROOT, "shell", "installer.nsh"), "utf8") };
  const INNER = { "0x666666": "the elevated copy telling its outer copy it was not an administrator, which the outer copy answers with 740",
    "$etiudaWholeCode": "the stage check's own code, 22 to 25, each listed and each set where its cause is found (12g)" };
  const listed = {};
  const docText = fs.existsSync(path.join(ROOT, DOC)) ? fs.readFileSync(path.join(ROOT, DOC), "utf8") : "";
  for (const m of docText.matchAll(/^\|\s*(\d+)\s*\|\s*([^|]+)\|/gm)) listed[m[1]] = m[2].trim();

  const patchTool = require(path.join(ROOT, "tools", "patch-nsis.cjs"));
  const lab = fs.mkdtempSync(path.join(osx.tmpdir(), "etiuda-nsis-codes-"));
  const to = path.dirname(patchTool.getPaths(lab).multiUserUi);
  const T = {};
  try {
    copyPristine(to);
    patchTool.applyNsisPatches(lab);
    const walk = d => fs.readdirSync(d, { withFileTypes: true }).forEach(e => e.isDirectory() ? walk(path.join(d, e.name))
      : /\.(nsh|nsi)$/i.test(e.name) && (T[path.relative(to, path.join(d, e.name)).replace(/\\/g, "/")] = fs.readFileSync(path.join(d, e.name), "utf8")));
    walk(to);
  } catch (e) { console.log("  (the template copy failed: " + e.message + ")"); }
  fs.rmSync(lab, { recursive: true, force: true });

  /* After the elevation call, before its Quit: 740 for a failed or declined elevation, a runas by a non-administrator, and an
     elevated copy that was not an administrator, and no other code set there. */
  const elevation = text => {
    const i = String(text).indexOf("!insertmacro UAC_RunElevated"), q = i < 0 ? -1 : text.indexOf("Quit", i);
    if (q < 0) return false;
    const s = text.slice(i, q);
    return /\$\{If\} \$0 <> 0\s+SetErrorLevel 740/.test(s) && /\$\{ElseIf\} \$1 = 3\s+SetErrorLevel 740/.test(s)
      && /\$\{ElseIf\} \$1 = 1\s+\$\{AndIf\} \$2 = 0x666666\s+SetErrorLevel 740/.test(s) && (s.match(/SetErrorLevel/g) || []).length === 3;
  };
  ok(elevation(T["installer.nsi"]) && elevation(T["multiUser.nsh"]),
    "12c an all-users run that cannot get administrator rights ends with 740, in the silent installer and the uninstaller");
  ok(!elevation(String(T["installer.nsi"]).replace(/SetErrorLevel 740/, "SetErrorLevel 2")),
    "12c control: one of the three elevation paths left at 2 reads red");
  const second = text => /\n\s*notfound:\r?\n\s*SetErrorLevel 1618\r?\n\s*Abort\b/.test(String(text));
  const one = T["include/allowOnlyOneInstallerInstance.nsh"];
  ok(second(one), "12d a second copy of the installer, started while one runs, ends with 1618");
  ok(!second(String(one).replace(/\n\s*SetErrorLevel 1618/, "")), "12d control: the code taken out reads red");
  const appOpen = text => {
    const m = (/!macro customCheckAppRunning\r?\n([\s\S]*?)!macroend/.exec(String(text)) || [])[1] || "";
    return /SetErrorLevel 1618\r?\n\s*Quit\b/.test(m) && (m.match(/SetErrorLevel/g) || []).length === 1;
  };
  const open = APP_OPEN.text();
  ok(appOpen(open), "12e the app still open after the wait ends a silent run with 1618 (" + APP_OPEN.file + ", customCheckAppRunning)");
  ok(!appOpen(open.replace("SetErrorLevel 1618", "SetErrorLevel 2")), "12e control: the old 2 put back reads red");

  const codes = files => {
    const sets = {};
    for (const [name, text] of files) String(text).split(/\r?\n/).forEach((l, i) => {
      const m = /^\s*SetErrorLevel\s+(\S+)/.exec(l);
      if (m) (sets[m[1]] = sets[m[1]] || []).push(name + ":" + (i + 1));
    });
    return { sets, stray: Object.keys(sets).filter(v => !(v in listed) && !(v in INNER)) };
  };
  const own = fs.readdirSync(path.join(ROOT, "shell", "installer")).filter(f => /\.nsh$/i.test(f))
    .map(f => ["shell/installer/" + f, fs.readFileSync(path.join(ROOT, "shell", "installer", f), "utf8")]);
  const files = Object.keys(T).filter(f => f !== "portable.nsi").map(f => [f, T[f]]).concat([[APP_OPEN.file, open]], own);
  const C = codes(files);
  ok(Object.keys(T).length >= 10 && C.stray.length === 0 && ["740", "1618", "2"].every(v => v in C.sets),
    "12f every code a silent run can end with is on the list or named here, and each listed failure code has its path: "
    + Object.keys(C.sets).map(v => v + " at " + C.sets[v].join(" ")).join("; ") + (C.stray.length ? "; not listed: " + C.stray.join(", ") : ""));
  ok(codes(files.concat([["planted", "  SetErrorLevel 3"]])).stray.join() === "3", "12f control: a code set nowhere on the list reads red");
  /* 12g. Each step of the install that can end a run after an uninstall has a code of its own, on the list: 20 the drive root, 21 the
     stage folder, 22 to 25 the stage check's causes, 26 the older copy not moved back. */
  const stepCodes = nsh => {
    const sets = codes([["shell/installer.nsh", nsh]]).sets;
    const direct = ["20", "21", "26"].every(v => v in sets);
    const viaCheck = ["22", "23", "24", "25"].every(v => new RegExp('StrCpy \\$etiudaWholeCode "' + v + '"').test(nsh));
    return direct && viaCheck && ["20", "21", "22", "23", "24", "25", "26"].every(v => v in listed);
  };
  ok(stepCodes(open), "12g drive root 20, stage folder 21, stage check 22 to 25 and the older copy not moved back 26 each end a run with a code of their own, each on README's list");
  ok(!stepCodes(open.replace('StrCpy $etiudaWholeCode "24" # plant:code-held', 'StrCpy $etiudaWholeCode "23"')),
    "12g control: a held file reported as a missing one reads red");
}

/* ---- 13. the machine-wide install a deployment tool runs, stage by stage ------------------------------------- */
/* Read only, on a copy of the templates as the patch tool leaves them and on shell/installer.nsh: no leg here compiles or
   runs NSIS, and no all-users install has run on any machine. Each row has a planted control beside it that must read red. */
{
  const osx = require("node:os");
  const ROOT = path.join(__dirname, "..");
  const patchTool = require(path.join(ROOT, "tools", "patch-nsis.cjs"));
  const lab = fs.mkdtempSync(path.join(osx.tmpdir(), "etiuda-nsis-machine-"));
  const to = path.dirname(patchTool.getPaths(lab).multiUserUi);
  const T = {};
  let status = {};
  try {
    copyPristine(to);
    status = patchTool.applyNsisPatches(lab);
    for (const f of ["assistedInstaller.nsh", "include/extractAppPackage.nsh", "include/FileAssociation.nsh"]) T[f] = fs.readFileSync(path.join(to, f), "utf8");
  } catch (e) { status = { error: e.message }; }
  fs.rmSync(lab, { recursive: true, force: true });
  const NSH = fs.readFileSync(path.join(ROOT, "shell", "installer.nsh"), "utf8");
  const macro = (text, name) => (new RegExp("!macro " + name + "(?: [^\\r\\n]*)?\\r?\\n([\\s\\S]*?)!macroend").exec(String(text)) || [])[1] || "";

  /* Stage 1. initMultiUser reads the two switches, then chooses the mode; the block sits between, in the installer only. */
  const unattended = text => {
    const m = macro(text, "initMultiUser");
    const cur = m.indexOf('${GetOptions} $R0 "/currentuser" $R1'), choice = m.indexOf('${if} $hasPerUserInstallation == "1"');
    const at = m.indexOf("!ifndef BUILD_UNINSTALLER", cur);
    if (cur < 0 || choice < 0 || at < 0 || at > choice) return false;
    const b = m.slice(at, choice);
    return /^!ifndef BUILD_UNINSTALLER\s+\$\{If\} \$\{Silent\}\s+\$\{AndIf\} \$\{UAC_IsAdmin\}\s/.test(b)
      && /\$\{GetOptions\} \$R0 "\/allusers" \$R1\s+\$\{If\} \$\{Errors\}\s+\$\{GetOptions\} \$R0 "\/currentuser" \$R1\s+\$\{If\} \$\{Errors\}\s+Push \$R2\s+Push \$R3\s+Push \$R4\s+StrCpy \$R4 "0"/.test(b)
      /* WAS: /C "$SYSDIR\whoami.exe" ..., which cmd.exe could not parse. NOW: the line after /C in one more pair (installer-mends im10). */
      && /\/C ""\$SYSDIR\\whoami\.exe" \/user \/FO CSV \/NH \| "\$SYSDIR\\findstr\.exe" \/C:"\\"S-1-5-18\\"""`\s+Pop \$R2\s+\$\{If\} \$R2 == "0"\s+StrCpy \$R4 "1"/.test(b)
      && /GetCurrentProcessId\(\) i \.R2'\s+System::Call 'kernel32::ProcessIdToSessionId\(i R2, \*i \.R3\) i \.R2'\s+\$\{If\} \$R2 <> 0\s+\$\{AndIf\} \$R3 == "0"\s+StrCpy \$R4 "1"/.test(b)
      && /\$\{If\} \$R4 == "1"\s+StrCpy \$hasPerMachineInstallation "1"\s+StrCpy \$hasPerUserInstallation "0"\s+\$\{EndIf\}\s+Pop \$R4\s+Pop \$R3\s+Pop \$R2\s/.test(b)
      && (b.match(/\$hasPer\w+Installation/g) || []).length === 2 && /!endif\s*$/.test(b);
  };
  const A = T["assistedInstaller.nsh"] || "";
  ok(unattended(A) && status.machineWidePatched === true && status.applied === true,
    "13a a silent run with neither switch, by the system account or by an elevated administrator in session 0, where no person"
    + " is signed in, chooses all users before the mode is set; every other run keeps today's choice: " + JSON.stringify({ machineWidePatched: status.machineWidePatched, applied: status.applied }));
  ok(!unattended(A.replace("${AndIf} ${UAC_IsAdmin}", "")), "13a control: the administrator test taken out reads red");
  ok(!unattended(A.replace(/(\$\{If\} \$\{Errors\}\s+)\$\{GetOptions\} \$R0 "\/currentuser" \$R1\s+\$\{If\} \$\{Errors\}(\s+Push \$R2)/, "$1${If} 1 == 1$2")),
    "13a control: /currentuser no longer read inside the block, so it would lose to the block, reads red");
  ok(!unattended(A.replace('${AndIf} $R3 == "0"', '${AndIf} $R3 == "1"')), "13a control: session 1, a person's own, taken for the unattended one reads red");
  ok(!unattended(A.replace(/(\r?\n)(\s*)!ifndef BUILD_UNINSTALLER(\s+\$\{If\} \$\{Silent\})/, '$1$2${if} $hasPerUserInstallation == "1"$1$2!ifndef BUILD_UNINSTALLER$3')),
    "13a control: the block after the mode is chosen reads red");

  /* Stage 2, the locked extract: five automatic tries, then the box, whose silent answer is now Cancel, and Cancel ends 1618. */
  const lockedExtract = text => /"\$\(appCannotBeClosed\)" \/SD IDCANCEL IDCANCEL AbortExtract7za/.test(String(text))
    && /\n\s*AbortExtract7za:\r?\n\s*SetErrorLevel 1618\r?\n(?:!ifmacrodef etiudaStageAbort\r?\n\s*!insertmacro etiudaStageAbort\r?\n!endif\r?\n)?\s*Quit\b/.test(String(text));
  const X = T["include/extractAppPackage.nsh"] || "";
  ok(lockedExtract(X), "13b a file still locked after about a minute of tries ends a silent run with 1618 before the in-place overwrite that ignores errors");
  ok(!lockedExtract(X.replace("/SD IDCANCEL IDCANCEL", "/SD IDRETRY IDCANCEL")), "13b control: the silent Retry put back, which overwrites in place and ends 0, reads red");
  ok(!lockedExtract(X.replace(/(AbortExtract7za:\r?\n)\s*SetErrorLevel 1618\r?\n/, "$1")), "13b control: Cancel quitting with no code reads red");
  /* The retry window before that 1618:
     30 tries 2 s apart, about a minute, so an antivirus scan of a freshly written file can let go first. */
  const retryWindow = text => /\n\s*\$\{if\} \$R1 < 30\r?\n/.test(String(text)) && /\n\s*RetryExtract7za:\r?\n\s*Sleep 2000\r?\n/.test(String(text));
  ok(retryWindow(X), "13b a locked file is tried 30 times 2 s apart, about a minute, before the 1618");
  ok(!retryWindow(X.replace("${if} $R1 < 30", "${if} $R1 < 5")), "13b control: the template's five tries put back reads red");
  ok(!retryWindow(X.replace(/(RetryExtract7za:\r?\n\s*)Sleep 2000/, "$1Sleep 1000")), "13b control: the template's one-second wait put back reads red");

  /* Stage 2, the close check: every session's copy in an all-users install, one account's in a per-user one; the close
     request only ever to the installing account's own. */
  const closeCheck = text => {
    const m = macro(text, "customCheckAppRunning");
    /* WAS: /C "$SYSDIR\tasklist.exe" ..., which cmd.exe strips of its first and last quote and cannot then parse. NOW: the whole
       line after /C in one more pair (installer-mends im8 runs it). */
    const look = m.match(/nsExec::Exec `"\$SYSDIR\\cmd\.exe" \/C ""\$SYSDIR\\tasklist\.exe" [^`]*""`/g) || [];
    const scope = /StrCpy \$R5 `\/FI "USERNAME eq %USERNAME%" `\s+\$\{If\} \$installMode == "all"\s+StrCpy \$R5 ""\s+\$\{EndIf\}/.test(m);
    /* WAS: two tasklist lines, any session's and this account's own. NOW: three, the second another account's (13i), the third
       this account's own. */
    const sees = look.length === 3 && look[0].indexOf('"$SYSDIR\\tasklist.exe" $R5/FI "IMAGENAME eq ${APP_EXECUTABLE_FILENAME}"') > -1
      && look[1].indexOf('"$SYSDIR\\tasklist.exe" /FI "USERNAME ne %USERNAME%" /FI "IMAGENAME eq ${APP_EXECUTABLE_FILENAME}"') > -1
      && look[2].indexOf('"$SYSDIR\\tasklist.exe" /FI "USERNAME eq %USERNAME%" /FI "IMAGENAME eq ${APP_EXECUTABLE_FILENAME}"') > -1;
    const ownAt = look[2] ? m.indexOf(look[2]) : -1, close = m.indexOf("--update-close"), kill = m.indexOf('"$SYSDIR\\taskkill.exe"');
    const onlyOwn = ownAt > -1 && close > ownAt && kill > close
      && /Pop \$R8\s+\$\{If\} \$R8 == 0\s+\$\{If\} \$\{FileExists\}/.test(m.slice(ownAt))
      && /"\$SYSDIR\\taskkill\.exe" \/IM "\$\{APP_EXECUTABLE_FILENAME\}" \/FI "USERNAME eq %USERNAME%"/.test(m) && (m.match(/taskkill/g) || []).length === 1;
    const skips = /\$\{Else\}\s+StrCpy \$R7 20\s+\$\{EndIf\}/.test(m.slice(kill));
    const regs = /^\s*Push \$R5\r?\n/.test(m) && /Pop \$R5\s*$/.test(m);
    return scope && sees && onlyOwn && skips && regs;
  };
  ok(closeCheck(NSH), "13c the close check sees a copy open in any session of an all-users install and ends another person's"
    + " never: the close request goes to this account's copy alone, and with none of its own open a silent run ends 1618 at once");
  ok(!closeCheck(NSH.replace(/(\$\{If\} \$installMode == "all"\s+)StrCpy \$R5 ""/, "$1StrCpy $R5 $R5")), "13c control: the all-users install still looking in one account reads red");
  ok(!closeCheck(NSH.replace('"$SYSDIR\\taskkill.exe" /IM "${APP_EXECUTABLE_FILENAME}" /FI "USERNAME eq %USERNAME%"', '"$SYSDIR\\taskkill.exe" /IM "${APP_EXECUTABLE_FILENAME}"')),
    "13c control: the close request sent to every account's copy reads red");
  ok(!closeCheck(NSH.replace(/\$\{Else\}(\s+)StrCpy \$R7 20(\s+\$\{EndIf\})/, "${Else}$1Nop$2")), "13c control: waiting on another person's copy reads red");

  /* 13i. Another account's copy is looked for before anything is closed. At the base the close request, the USERNAME-filtered
     taskkill and the program's own wait all came first, and the refusal for another account's copy after them: a person's open
     work was closed for an install that then ended 1618. Now, in an all-users install, the look comes first and a copy found
     goes straight to the box or the 1618, with the person's own copy still open; the sentence the box says is unchanged (1152b). */
  const otherFirst = text => {
    const m = macro(text, "customCheckAppRunning").split(/\r?\n/).map(l => l.trim().replace(/\s+[#;] ?plant:\S+$/, "")).filter(l => l && !/^[#;]/.test(l)).join("\n");
    const block = /\$\{If\} \$R7 == 0\n\$\{If\} \$installMode == "all"\nnsExec::Exec `"\$SYSDIR\\cmd\.exe" \/C ""\$SYSDIR\\tasklist\.exe" \/FI "USERNAME ne %USERNAME%" \/FI "IMAGENAME eq \$\{APP_EXECUTABLE_FILENAME\}" \/FO CSV \/NH \| "\$SYSDIR\\findstr\.exe" \/B \/I \/C:"\\"\$\{APP_EXECUTABLE_FILENAME\}\\"""`\nPop \$R8\n\$\{If\} \$R8 == 0\nStrCpy \$R7 20\n\$\{EndIf\}\n\$\{EndIf\}\n\$\{EndIf\}\n\$\{If\} \$R7 == 0\nDetailPrint "\$R6"\n/.exec(m);
    if (!block) return false;
    const at = block.index, closing = [m.indexOf("--update-close"), m.indexOf('"$SYSDIR\\taskkill.exe"'), m.indexOf('"$SYSDIR\\tasklist.exe" /FI "USERNAME eq %USERNAME%"')];
    return closing.every(i => i > at) && (m.match(/USERNAME ne %USERNAME%/g) || []).length === 1;
  };
  ok(otherFirst(NSH), "13i an all-users install looks for another account's copy before it asks or closes anything, and one found ends the run at the box or"
    + " the 1618 with this account's own copy still open");
  const lines13i = NSH.split("\n"), ne13i = lines13i.findIndex(l => l.indexOf("USERNAME ne %USERNAME%") > -1), plant13i = lines13i.findIndex(l => l.indexOf("plant:other-account-first") > -1);
  ok(ne13i > -1 && plant13i === ne13i && !otherFirst(lines13i.filter((l, i) => i !== plant13i).join("\n")), "13i control: plant:other-account-first lifted reads red");
  ok(!otherFirst(NSH.replace(/(USERNAME )ne( %USERNAME%" \/FI "IMAGENAME eq)/, "$1eq$2")), "13i control: the look for this account's own copy in its place reads red");
  ok(!otherFirst(NSH.replace(/(USERNAME ne [^\n]*\n\s*Pop \$R8\n\s*\$\{If\} \$R8 == 0\n\s*)StrCpy \$R7 20/, "$1Nop")), "13i control: a copy found and nothing ended reads red");
  {
    /* The look moved to the foot of the loop, after the close, reads red: the base's order. */
    const nsx = NSH.split("\n"), a = nsx.findIndex(l => l.indexOf("USERNAME ne %USERNAME%") > -1);
    const head = a - 2, tail = a + 6;
    const moved = nsx.slice(0, head).concat(nsx.slice(tail + 1)), at = moved.findIndex(l => /^\s*IntOp \$R7 \$R7 \+ 1$/.test(l));
    ok(a > -1 && at > -1 && !otherFirst(moved.slice(0, at).concat(nsx.slice(head, tail + 1), moved.slice(at)).join("\n")),
      "13i control: the look moved after the close reads red");
  }

  /* Stage 3. The old link's key is taken away where the mode wrote it: SHELL_CONTEXT is HKLM for all users and HKCU for one. */
  const OPEN = '`"$INSTDIR\\${APP_EXECUTABLE_FILENAME}" "%1"`';
  const linkScope = text => {
    const ins = macro(text, "customInstall"), un = macro(text, "customUnInstall");
    const w = ins.split(/\r?\n/).map(l => l.trim()).filter(l => /^WriteReg\w+ \w+ "Software\\Classes\\etiuda/.test(l));
    const del = (body, hive) => {
      const r = body.indexOf('ReadRegStr $0 ' + hive + ' "Software\\Classes\\etiuda\\shell\\open\\command" ""');
      const c = body.indexOf("${If} $0 == " + OPEN, r), d = body.indexOf('DeleteRegKey ' + hive + ' "Software\\Classes\\etiuda"', c);
      return r > -1 && c > r && d > c && body.indexOf("${EndIf}", c) > d;
    };
    const code = (ins + "\n" + un).split(/\r?\n/).filter(l => !/^\s*[#;]/.test(l)).join("\n");
    return w.length === 0 && del(ins, "SHELL_CONTEXT") && del(ins, "HKCU") && del(un, "SHELL_CONTEXT") && del(un, "HKCU") && !/HKLM/.test(code);
  };
  ok(linkScope(NSH), "13d the install writes no etiuda: link, and the install and the uninstall each take the old one from where the mode wrote it"
    + " (HKLM for all users, HKCU for one) and from the account's HKCU, each only while it still opens this desk");
  ok(!linkScope(NSH.replace('  ReadRegStr $0 HKCU "Software\\Classes\\etiuda\\shell\\open\\command" ""', '  WriteRegStr HKCU "Software\\Classes\\etiuda" "URL Protocol" ""\n  ReadRegStr $0 HKCU "Software\\Classes\\etiuda\\shell\\open\\command" ""')),
    "13d control: the install writing a value of the link again reads red");
  ok(!linkScope(NSH.replace('DeleteRegKey SHELL_CONTEXT "Software\\Classes\\etiuda"', "Nop")), "13d control: the machine's old link left in place reads red");
  const assoc = text => ["APP_ASSOCIATE", "APP_UNASSOCIATE"].every(n => {
    const regs = macro(text, n).split(/\r?\n/).map(l => l.trim()).filter(l => /^(Write|Delete)Reg/.test(l));
    return regs.length >= 2 && regs.every(l => /^\w+ SHELL_CONTEXT /.test(l));
  }) && (NSH.match(/WriteRegStr SHELL_CONTEXT "Software\\Classes\\Etiuda catalog[^"]*"/g) || []).length === 2;
  const F = T["include/FileAssociation.nsh"] || "";
  ok(assoc(F), "13e the .ec type and its Polish name are written and removed in SHELL_CONTEXT too, so it follows the mode as the link does");
  ok(!assoc(F.replace(/(!macro APP_UNASSOCIATE[\s\S]*?DeleteRegKey )SHELL_CONTEXT/, "$1HKCU")), "13e control: the type removed from HKCU in an all-users uninstall reads red");

  /* Stages 0, 4 and 5: what IT reads, against what the installer does. */
  const doc = (/## Installing silently\r?\n([\s\S]*?)(?=\r?\n## )/.exec(fs.readFileSync(path.join(ROOT, "README.md"), "utf8")) || [])[1] || "";
  const key = id => "HKEY_LOCAL_MACHINE\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\" + P.appGuid(id);
  const told = d => d.includes(key("app.etiuda.desktop")) && d.includes("/S /allusers") && d.includes("/S /currentuser")
    && /no installer log/i.test(d) && /DisplayVersion/.test(d) && /session/.test(d);
  ok(told(doc), "13f README's Installing silently gives IT both commands, the detection key the installer writes ("
    + P.appGuid("app.etiuda.desktop") + "), DisplayVersion, the sessions the close check sees, and that there is no installer log");
  ok(!told(doc.split(P.appGuid("app.etiuda.desktop")).join(P.appGuid("app.etiuda.studio"))), "13f control: Studio's key in the desk's notes reads red");

  /* Stage 2. System tools named by their system path, so cmd looks in System32 first. */
  const systemPaths = text => {
    const lines = text.split(/\r?\n/).filter(l => !/^\s*[#;]/.test(l));
    const calls = lines.filter(l => /\btasklist\b|\btaskkill\b/.test(l));
    return calls.length >= 3 && calls.every(l =>
      (!/\btasklist\b/.test(l) || l.includes('"$SYSDIR\\tasklist.exe"')) &&
      (!/\btaskkill\b/.test(l) || l.includes('"$SYSDIR\\taskkill.exe"'))
    );
  };
  ok(systemPaths(NSH), "13g no line runs tasklist or taskkill except as \"$SYSDIR\\tasklist.exe\" and \"$SYSDIR\\taskkill.exe\"");
  ok(!systemPaths(NSH.replace('"$SYSDIR\\tasklist.exe"', 'tasklist')), "13g control: one bare tasklist put back reads red");

  /* Stage 3. Start with Windows Run key: removed on plain uninstall, kept on update. */
  const unRunValue = text => {
    const un = macro(text, "customUnInstall");
    const at = un.indexOf('${IfNot} ${isUpdated}');
    const end = at >= 0 ? un.indexOf('${EndIf}', at) : -1;
    if (at < 0 || end < 0) return false;
    const block = un.slice(at, end);
    /* Both names (the desk's own and Electron's default id earlier builds wrote under), each deleted only while its command
       starts this install's program. */
    const guarded = (name) => new RegExp('ReadRegStr \\$0 HKCU "Software\\\\Microsoft\\\\Windows\\\\CurrentVersion\\\\Run" "' + name
      + '"\\s+StrCpy \\$0 \\$0 \\$R9\\s+\\$\\{If\\} \\$0 == \\$R8\\s+DeleteRegValue HKCU "Software\\\\Microsoft\\\\Windows\\\\CurrentVersion\\\\Run" "' + name + '"');
    const tail = un.slice(at);
    return /StrCpy \$R8 `"\$INSTDIR\\\$\{APP_EXECUTABLE_FILENAME\}"`/.test(tail)
      && guarded('\\$\\{APP_ID\\}').test(tail) && guarded('electron\\.app\\.\\$\\{PRODUCT_NAME\\}').test(tail);
  };
  ok(unRunValue(NSH), "13h the uninstall hook deletes this account's Start with Windows Run value only when not updating");
  ok(!unRunValue(NSH.split('${IfNot} ${isUpdated}').join('${If} ${isUpdated}')), "13h control: deleting on update reads red");
  ok(!unRunValue(NSH.split("${If} $0 == $R8\n      DeleteRegValue").join("DeleteRegValue")), "13h control: deleting without the program's check reads red");
}

/* ---- 14. nothing a non-administrator can write is run, or removed by a walk that follows a link, elevated -------- */
/* Read only, on a copy of the templates as the patch tool leaves them and on shell/installer.nsh. The question each row
   answers: does anything recursive or executable run elevated inside a folder a non-admin can write? HKCU, the per-user
   folder and the roaming folder are that account's to write; RMDir /r follows a junction, as the build's own makensis was probed to. */
{
  const osx = require("node:os");
  const ROOT = path.join(__dirname, "..");
  const patchTool = require(path.join(ROOT, "tools", "patch-nsis.cjs"));
  const lab = fs.mkdtempSync(path.join(osx.tmpdir(), "etiuda-nsis-owner-"));
  const to = path.dirname(patchTool.getPaths(lab).multiUserUi);
  const T = {};
  let status = {};
  const walkDir = (d, rel = "") => fs.readdirSync(d, { withFileTypes: true }).forEach(e => {
    const r = rel ? rel + "/" + e.name : e.name;
    if (e.isDirectory()) return walkDir(path.join(d, e.name), r);
    if (/\.(nsh|nsi)$/i.test(e.name)) T[r] = fs.readFileSync(path.join(d, e.name), "utf8");
  });
  try {
    copyPristine(to);
    status = patchTool.applyNsisPatches(lab);
    walkDir(to);
  } catch (e) { status = { error: e.message }; }
  fs.rmSync(lab, { recursive: true, force: true });
  const NSH = fs.readFileSync(path.join(ROOT, "shell", "installer.nsh"), "utf8");
  const macro = (text, name) => (new RegExp("!macro " + name + "(?: [^\\r\\n]*)?\\r?\\n([\\s\\S]*?)!macroend").exec(String(text)) || [])[1] || "";
  const code = text => String(text).split(/\r?\n/).map(l => l.trim()).filter(l => l && !/^[#;]/.test(l));
  /* The template files the desk's assisted build compiles: portable.nsi is another target, oneClick.nsh another mode. */
  const built = tpl => Object.keys(tpl).filter(f => !/^(portable\.nsi|oneClick\.nsh)$/.test(f));
  /* Lines inside the !else of a directive the hook file satisfies (the then-branch compiles, the else does not). */
  const deadElse = (text, satisfied) => {
    const dead = new Set(), stack = [];
    String(text).split(/\r?\n/).forEach((raw, i) => {
      const t = raw.trim();
      const m = /^!(ifdef|ifmacrodef|ifndef|ifmacrondef|if)\b\s*(\S*)/.exec(t);
      if (m) { stack.push({ sat: (m[1] === "ifdef" || m[1] === "ifmacrodef") && satisfied(m[1], m[2]), inElse: false }); return; }
      if (/^!else\b/.test(t) && stack.length) { stack[stack.length - 1].inElse = true; return; }
      if (/^!endif\b/.test(t)) { stack.pop(); return; }
      if (stack.some(s => s.sat && s.inElse)) dead.add(i);
    });
    return dead;
  };
  const defines = nsh => new Set((String(nsh).match(/^[ \t]*!define[ \t]+(\w+)/gm) || []).map(l => l.trim().split(/\s+/)[1]));
  const macros = nsh => new Set((String(nsh).match(/^[ \t]*!macro[ \t]+(\w+)/gm) || []).map(l => l.trim().split(/\s+/)[1]));
  const satisfiedBy = nsh => { const d = defines(nsh), m = macros(nsh); return (kind, name) => (kind === "ifdef" ? d.has(name) : m.has(name)); };
  const liveLines = (tpl, nsh) => {
    const out = [];
    for (const f of built(tpl)) {
      const dead = deadElse(tpl[f], satisfiedBy(nsh));
      String(tpl[f]).split(/\r?\n/).forEach((l, i) => { if (!dead.has(i) && l.trim() && !/^\s*[#;]/.test(l)) out.push({ f, i: i + 1, l: l.trim() }); });
    }
    return out;
  };

  /* 14a: every program run is a system tool, this install's own program, run as the person, or the old uninstaller;
     and the uninstaller HKCU names is reached in an elevated instance only through the unelevated one. */
  const EXEC = /\b(ExecWait|ExecShellWait|ExecShell|Exec|nsExec::Exec\w*)\b/;
  /* The lines of the named macros in a template, as 1-based numbers. */
  const macroLines = (text, names) => {
    const out = new Set();
    let open = false;
    String(text || "").split(/\r?\n/).forEach((raw, i) => {
      const t = raw.trim(), m = /^!macro\s+(\S+)/.exec(t);
      if (m) open = names.indexOf(m[1]) > -1;
      if (open) out.add(i + 1);
      if (/^!macroend\b/.test(t)) open = false;
    });
    return out;
  };
  const execStray = (tpl, nsh) => {
    const stray = [];
    /* The template's own close check, inserted only where no customCheckAppRunning is, which the desk's hooks define. */
    const unused = macros(nsh).has("customCheckAppRunning")
      ? macroLines(tpl["include/allowOnlyOneInstallerInstance.nsh"], ["KILL_PROCESS", "FIND_PROCESS", "IS_POWERSHELL_AVAILABLE", "_CHECK_APP_RUNNING"])
      : new Set();
    for (const { f, i, l } of liveLines(tpl, nsh)) {
      if (!EXEC.test(l) || /^!define\b/.test(l) || f === "include/StdUtils.nsh" || f === "include/UAC.nsh") continue;
      if (f === "include/allowOnlyOneInstallerInstance.nsh" && unused.has(i)) continue;
      if (/\$\{StdUtils\.ExecShellAsUser\}/.test(l)) continue;
      if (f === "include/installUtil.nsh" && /^ExecWait '"\$uninstallerFileName(Temp)?" \/S \/KEEP_APP_DATA \$0 _\?=\$installationDir' \$R0$/.test(l)) continue;
      if (/^nsExec::Exec `"\$(SYSDIR\\[\w.]+\.exe|CmdPath|PowerShellPath)"/.test(l)) continue;
      stray.push(f + ":" + i + " " + l.slice(0, 70));
    }
    /* Run as the person: the lines of a macro that is inserted only as etiudaAsUser's RUN, never straight into an instance
       (the close request's etiudaAskCloseRun beside etiudaOldUserCopyRun; the swap's repair 3b). */
    const viaAsUser = [...new Set((String(nsh).match(/!insertmacro etiudaAsUser (\w+)/g) || []).map(s => s.split(" ").pop()))]
      .filter(n => !new RegExp("!insertmacro " + n + "\\b").test(nsh));
    const asUserLines = macroLines(nsh, viaAsUser);
    /* Run as the person too: the hand-off's per-user uninstaller (etiudaHandoffRun, 16v), inserted only into the uninstaller's close
       check, and run there only without administrator rights, at that account's own sign-in. */
    const ho = code(macro(nsh, "etiudaHandoffRun")).join("\n");
    const hoHeld = (String(nsh).match(/!insertmacro etiudaHandoffRun\b/g) || []).length === 1
      && /\n[ \t]*!ifdef BUILD_UNINSTALLER & ETIUDA_HANDOFF_SWITCH\r?\n[ \t]*!insertmacro etiudaHandoffRun\r?\n/.test(macro(nsh, "customCheckAppRunning"))
      && /\$\{AndIfNot\} \$\{UAC_IsAdmin\}\n(?:DeleteRegValue [^\n]*\n)?Exec `\$R0 \/currentuser \/S \/KEEP_APP_DATA`\n/.test(ho)
      && (ho.match(new RegExp(EXEC.source, "g")) || []).length === 1;
    const handoffLines = hoHeld ? macroLines(nsh, ["etiudaHandoffRun"]) : new Set();
    for (const { f, i, l } of liveLines({ "shell/installer.nsh": nsh }, "")) {
      if (!EXEC.test(l)) continue;
      if (asUserLines.has(i) || handoffLines.has(i)) continue;
      /* $INSTDIR's program, or the one this run has just staged beside it (the swap's etiudaStage). */
      if (/^nsExec::Exec(\s+\/TIMEOUT=\d+)? `"\$(SYSDIR\\[\w.]+\.exe|INSTDIR\\\$\{APP_EXECUTABLE_FILENAME\}|etiudaStage\\\$\{APP_EXECUTABLE_FILENAME\})"/.test(l)) continue;
      stray.push(f + ":" + i + " " + l.slice(0, 70));
    }
    return stray;
  };
  const hkcuAsUser = (tpl, nsh) => {
    const sec = code(tpl["installSection.nsh"] || "");
    const call = "!insertmacro uninstallOldVersion HKEY_CURRENT_USER";
    const guarded = sec.every((l, k) => l !== call
      || (sec[k - 1] === "!else" && sec[k - 2] === "!insertmacro etiudaOldUserCopy" && sec[k - 3] === "!ifmacrodef etiudaOldUserCopy"));
    const m = code(macro(nsh, "etiudaOldUserCopy"));
    const inner = m.indexOf("${If} ${UAC_IsInnerInstance}"), outer = m.lastIndexOf("${Else}");
    if (!guarded || !macros(nsh).has("etiudaOldUserCopy") || inner !== 0 || outer < 0) return { ok: false, open: 0 };
    /* The inner branch runs it only inside etiudaAsUser, whose segment the elevated instance jumps over and reaches only
       through UAC_AsUser_Call; the segment is the RUN macro and a Return. */
    const body = m.slice(inner, outer);
    const run = (body.map(l => /^!insertmacro etiudaAsUser (\w+)$/.exec(l)).find(Boolean) || [])[1] || "";
    const asUser = asUserHolds(nsh);
    const ranThere = code(macro(nsh, run)).filter(l => l === call).length === 1;
    /* Started elevated, with no unelevated instance: the file is not run here at all. Was (decision 28's option b): the copy stays
       registered and the finish page says so. Now (decision 28, on the ordinary-rights condition): wherever
       HKCU names an uninstaller it is left to HKCU's own RunOnce, per-user, for that account's next sign-in, and the page says so. */
    const rest = m.slice(outer);
    const left = !rest.includes(call) && !rest.some(l => /uninstallOldVersion|ExecWait|Exec\b/.test(l))
      && rest.includes("ReadRegStr $R9 HKCU \"${UNINSTALL_REGISTRY_KEY}\" UninstallString")
      && rest.indexOf("WriteRegStr HKCU \"Software\\Microsoft\\Windows\\CurrentVersion\\RunOnce\" \"${APP_ID}.per-user-copy\" \"$R9 /currentuser /S /KEEP_APP_DATA\"") > rest.indexOf("${If} $R9 != \"\"")
      && rest.indexOf("StrCpy $etiudaFinishText \"$(etiudaOldCopyGoes)\"") > rest.indexOf("${If} $R9 != \"\"");
    const ok = !!run && asUser && ranThere && !body.includes(call) && left;
    return { ok, left };
  };
  const asUserHolds = nsh => {
    const b = code(macro(nsh, "etiudaAsUser"));
    const go = b.findIndex(l => /^Goto etiudaAsUserCall\$\{ETIUDA_AS_USER_N\}$/.test(l));
    const seg = b.indexOf("etiudaAsUserRun${ETIUDA_AS_USER_N}:"), runAt = b.indexOf("!insertmacro ${RUN}");
    const ret = b.indexOf("Return", seg), call = b.indexOf("etiudaAsUserCall${ETIUDA_AS_USER_N}:");
    const via = b.indexOf("!insertmacro UAC_AsUser_Call Label etiudaAsUserRun${ETIUDA_AS_USER_N} ${UAC_SYNCREGISTERS}");
    return b.indexOf("${If} ${UAC_IsInnerInstance}") > -1 && go > -1 && seg === go + 1 && runAt === seg + 1 && ret === runAt + 1
      && call === ret + 1 && via === call + 1 && !b.some(l => /\b(Goto|Call)\s+:?etiudaAsUserRun/.test(l))
      && /StrCpy \$R9 "unreached"/.test(b.slice(0, go).join("\n"));
  };
  const hk = hkcuAsUser(T, NSH), stray = execStray(T, NSH);
  ok(status.asItsOwnerPatched === true && hk.ok && stray.length === 0,
    "14a in an all-users install the uninstaller HKCU names runs only as its own account, through the unelevated instance"
    + " (UAC_AsUser_Call), and every other program run is a system tool, this install's own program, or run as the person: "
    + JSON.stringify({ asItsOwnerPatched: status.asItsOwnerPatched, asUser: hk.ok, stray }));
  ok(!hkcuAsUser(T, NSH.replace(/(\$\{Else\}\r?\n)(\s*# An installer started elevated)/, "$1    !insertmacro uninstallOldVersion HKEY_CURRENT_USER\n$2")).ok,
    "14a control: an installer started elevated running that uninstaller itself, as main's template did, reads red");
  ok(!hkcuAsUser(T, NSH.replace("StrCpy $etiudaFinishText \"$(etiudaOldCopyGoes)\"", "Nop")).ok,
    "14a control: the copy left to its next sign-in without a word on the finish page reads red");
  const mainSec = T["installSection.nsh"] ? T["installSection.nsh"].replace(/!ifmacrodef etiudaOldUserCopy\r?\n\s*!insertmacro etiudaOldUserCopy\r?\n\s*!else\r?\n\s*(!insertmacro uninstallOldVersion HKEY_CURRENT_USER\r?\n\s*!insertmacro handleUninstallResult HKEY_CURRENT_USER)\r?\n\s*!endif/, "$1") : "";
  ok(!hkcuAsUser(Object.assign({}, T, { "installSection.nsh": mainSec }), NSH).ok,
    "14a control: the template's elevated run, as main's patch tool leaves it, reads red");
  ok(!hkcuAsUser(T, NSH.replace(/\n\s*Goto etiudaAsUserCall\$\{ETIUDA_AS_USER_N\}\r?\n/, "\n")).ok,
    "14a control: the elevated instance falling into the segment instead of jumping over it reads red");
  ok(!hkcuAsUser(T, NSH.replace("!insertmacro UAC_AsUser_Call Label etiudaAsUserRun${ETIUDA_AS_USER_N} ${UAC_SYNCREGISTERS}", "Call :etiudaAsUserRun${ETIUDA_AS_USER_N}")).ok,
    "14a control: the segment called in the elevated instance rather than through UAC_AsUser_Call reads red");
  ok(!hkcuAsUser(T, NSH.replace(/(\n\s*)!insertmacro etiudaAsUser etiudaOldUserCopyRun/, "$1!insertmacro etiudaOldUserCopyRun")).ok,
    "14a control: the run macro inserted straight into the elevated instance reads red");
  ok(execStray(T, NSH.replace("!macro customInstall\n", "!macro customInstall\n  ExecWait '\"$R0\"'\n")).length === 1,
    "14a control: a program named by a register, run from a hook, reads red");
  ok(execStray(Object.assign({}, T, { "installSection.nsh": T["installSection.nsh"] + "\nExec '\"$INSTDIR\\x.exe\"'\n" }), NSH).length === 1,
    "14a control: a program run from a template line the inventory does not know reads red");
  ok(execStray(T, NSH.replace("    !insertmacro etiudaAsUser etiudaAskCloseRun\n", "    !insertmacro etiudaAskCloseRun\n")).length === 1,
    "14a control: the close request's run (a program HKCU names) inserted straight into the elevated instance reads red");
  ok(execStray(T, NSH.replace("    ${AndIfNot} ${UAC_IsAdmin}\n      DeleteRegValue HKCU", "      DeleteRegValue HKCU")).length === 1,
    "14a control: the hand-off's per-user uninstaller run with administrator rights as well reads red");

  /* 14b: RMDir /r, which follows a junction, is used only over the installer's own $PLUGINSDIR. */
  const rmdirStray = (tpl, nsh) => liveLines(tpl, nsh).concat(liveLines({ "shell/installer.nsh": nsh }, ""))
    .filter(({ l }) => /^RMDir\s+\/r\b/i.test(l) && !/^RMDir\s+\/r\s+"?\$PLUGINSDIR\\/i.test(l)).map(({ f, i, l }) => f + ":" + i + " " + l);
  const rs = rmdirStray(T, NSH);
  ok(rs.length === 0 && status.asItsOwnerPatched === true,
    "14b no RMDir /r runs over anything but the installer's own $PLUGINSDIR: the install folder, the roaming folder and the"
    + " template's --delete-app-data removal go through the walk: " + JSON.stringify(rs));
  ok(rmdirStray(T, NSH.replace(/Push \$INSTDIR\r?\n\s*Call un\.etiudaRemoveTree/, "RMDir /r $INSTDIR")).length === 1,
    "14b control: main's RMDir /r $INSTDIR put back reads red");
  ok(rmdirStray(T, NSH.replace(/!define ETIUDA_REMOVE_TREE\b/g, "!define ETIUDA_REMOVE_TREE_GONE")).length === 3,
    "14b control: the walk's define gone, the template's three RMDir /r of $APPDATA compile again and read red");
  /* WAS: the data step's Call un.etiudaRemoveTree. NOW: un.ClearDataFolder (installer-mends im15). */
  ok(rmdirStray(T, NSH.replace(/Push "\$APPDATA\\\$\{APP_FILENAME\}"\r?\n\s*Call un\.ClearDataFolder/, "RMDir /r \"$APPDATA\\${APP_FILENAME}\"")).length === 1,
    "14b control: main's RMDir /r of the roaming folder put back in the data step reads red");

  /* 14c: the walk reads each entry's attributes before entering it, removes a link as itself, and is what removes. */
  const walkHolds = nsh => {
    const fn = (/Function \$\{ETIUDA_REMOVE_TREE\}\r?\n([\s\S]*?)FunctionEnd/.exec(nsh) || [])[1] || "";
    const b = code(fn);
    const attr = b.indexOf("System::Call 'kernel32::GetFileAttributesW(w R0) i .R1'");
    const link = b.indexOf("IntOp $R2 $R1 & 0x400"), dir = b.indexOf("IntOp $R2 $R1 & 0x10"), find = b.findIndex(l => /^FindFirst\b/.test(l));
    const linkArm = link > -1 ? b.slice(link, b.indexOf("${EndIf}", link)) : [];
    const root = b.indexOf("StrLen $R1 $R0") > -1 && b.indexOf("StrLen $R1 $R0") < attr && b.includes("${If} $R1 < 4");
    const recurse = b.filter(l => /^Call\b/.test(l));
    const callers = [macro(nsh, "customRemoveFiles"), macro(nsh, "customUnInstall"), macro(nsh, "etiudaDeskDataClear")].join("\n");
    return attr === b.indexOf("${If} $R1 = -1") - 1 && attr > -1 && link > attr && dir > link && find > dir && root
      && linkArm.includes("RMDir $R0") && linkArm.includes("Delete $R0") && linkArm.includes("Goto etiudaTreeDone") && !linkArm.some(l => /\/r\b|FindFirst/.test(l))
      && recurse.length === 1 && recurse[0] === "Call ${ETIUDA_REMOVE_TREE}" && b.slice(find).includes("RMDir $R0")
      && /Push \$INSTDIR\r?\n\s*Call un\.etiudaRemoveTree/.test(callers)
      /* WAS: the three data folders handed to the walk whole. NOW: to un.ClearDataFolder, whose every removal is the walk. */
      && (callers.match(/Push "\$APPDATA\\\$\{APP_\w+\}"\r?\n\s*Call un\.ClearDataFolder/g) || []).length === 3
      && (() => { const d = code((/Function un\.ClearDataFolder\r?\n([\s\S]*?)FunctionEnd/.exec(nsh) || [])[1] || "");
        /* Beside the walk, only the failure log's line for what it could not take (installer-mends im15). */
        const calls = d.filter(l => /^Call\b/.test(l));
        return calls.filter(l => l === "Call un.etiudaRemoveTree").length === 2 && calls.every(l => l === "Call un.etiudaRemoveTree" || l === "Call un.etiudaLeftLog")
          && !d.some(l => /\/r\b|^Delete\b/.test(l)); })()
      && /!define ETIUDA_REMOVE_TREE "un\.etiudaRemoveTree"/.test(nsh);
  };
  ok(walkHolds(NSH), "14c the walk refuses a drive root, reads an entry's attributes before anything else, removes a junction or"
    + " link as itself and leaves, enters only a real folder, and is what the uninstall and Remove my data call");
  ok(!walkHolds(NSH.replace(/IntOp \$R2 \$R1 & 0x400\r?\n\s*\$\{If\} \$R2 <> 0\r?\n\s*RMDir \$R0\r?\n\s*Delete \$R0\r?\n\s*Goto etiudaTreeDone\r?\n\s*\$\{EndIf\}\r?\n/, "")),
    "14c control: the link test taken out reads red");
  ok(!walkHolds(NSH.replace(/(\n\s*)(FindFirst \$R1 \$R2 "\$R0\\\*\.\*")/, "$1FindClose $R1$1$2").replace(/(System::Call 'kernel32::GetFileAttributesW\(w R0\) i \.R1')/, "FindFirst $R1 $R2 \"$R0\\*.*\"\n    $1")),
    "14c control: the folder entered before its attributes are read reads red");
  ok(!walkHolds(NSH.replace(/(IntOp \$R2 \$R1 & 0x400\r?\n\s*\$\{If\} \$R2 <> 0\r?\n\s*)RMDir \$R0/, "$1RMDir /r $R0")),
    "14c control: a link removed with RMDir /r reads red");

  /* 14d: the finish page carries the case's sentence. Modern UI's own text is the default, so every other install shows
     the page as before; the case's text is a language string in English and Polish, both in the installer pass only. */
  const finishSays = nsh => {
    const lines = String(nsh).split(/\r?\n/);
    const at = lines.findIndex(l => l.trim() === "!define MUI_FINISHPAGE_TEXT \"$etiudaFinishText\"");
    const head = at > -1 ? lines.slice(0, at).filter(l => /^\s*!(if|endif)/.test(l)) : [];
    let open = null, depth = 0;
    for (const l of head) {
      if (/^\s*!if/.test(l)) { depth++; if (/^\s*!ifndef\s+BUILD_UNINSTALLER\b/.test(l)) open = depth; }
      else { if (open === depth) open = null; depth--; }
    }
    const init = code(macro(nsh, "customInit"));
    const lang = macro(nsh, "TurnLang ID") || (/!macro TurnLang ID\r?\n([\s\S]*?)!macroend/.exec(nsh) || [])[1] || "";
    const defs = lang.split(/\r?\n/).map((l, i, all) => ({ l: l.trim(), guarded: all.slice(0, i).reverse().find(x => /^\s*!(ifndef|endif)\b/.test(x)) }))
      .filter(x => /^LangString etiudaOldCopyGoes \$\{ID\} "[^"]+"(?: ; (?:placeholder: the copywriter's|the copywriter's words))?$/.test(x.l));
    return at > -1 && open !== null && /^Var etiudaFinishText$/m.test(nsh)
      && init[0] === "StrCpy $etiudaFinishText \"$(MUI_TEXT_FINISH_INFO_TEXT)\""
      && defs.length === 2 && defs.every(d => d.guarded && /!ifndef BUILD_UNINSTALLER/.test(d.guarded))
      && /!define MUI_FINISHPAGE_RUN\b/.test(T["assistedInstaller.nsh"] || "");
  };
  ok(finishSays(NSH), "14d the finish page's text is Modern UI's own unless the copy was left, then the case's sentence, a"
    + " language string in both languages; the page keeps its Run box, so the label stays 195 by 40 dialog units");
  ok(!finishSays(NSH.replace(/^\s*StrCpy \$etiudaFinishText "\$\(MUI_TEXT_FINISH_INFO_TEXT\)"\r?\n/m, "")),
    "14d control: no default, so every other install's finish page would be blank, reads red");
  ok(!finishSays(NSH.replace(/(LangString RecogniseUnreadableText \$\{ID\} "Na tym[^\n]*\n)\s*LangString etiudaOldCopyGoes[^\n]*\n/, "$1")),
    "14d control: the Polish branch without its string reads red");
  ok(!finishSays(NSH.replace("!define MUI_FINISHPAGE_TEXT \"$etiudaFinishText\"", "")),
    "14d control: the page left on Modern UI's fixed text reads red");

  /* 14e: the template's own reading of --delete-app-data, whose section would take the roaming folders as the elevated account,
     is held off by the patch tool's row under the define the desk's uninstaller pass carries; customUnInit reads the flag for the
     desk's own Remove my data step (tests/installer-mends.mjs im15e). */
  const flagSets = (tpl, nsh) => liveLines(tpl, nsh).filter(({ f, l }) => f === "uninstaller.nsh" && l === 'StrCpy $isDeleteAppData "1"').length;
  const passDefines = /\n!ifdef BUILD_UNINSTALLER\nVar RemoveMyData\nVar RemoveDataBox\n!define ETIUDA_OWN_DELETE_APP_DATA\n/.test("\n" + NSH);
  ok(flagSets(T, NSH) === 0 && passDefines && status.ownDataFlagPatched === true,
    "14e the template's --delete-app-data reading never compiles into the desk's uninstaller, so its section takes nothing: "
    + JSON.stringify({ live: flagSets(T, NSH), passDefines, ownDataFlagPatched: status.ownDataFlagPatched }));
  ok(flagSets(T, NSH.replace(/!define ETIUDA_OWN_DELETE_APP_DATA\b/, "!define ETIUDA_OWN_DELETE_APP_DATA_GONE")) === 2,
    "14e control: the define gone from the hook file, the template's reading compiles again and reads red");
}

/* ---- 15. the NSIS that compiles the installer, read without fetching it ------------------------ */

/* Board 996. makensis writes its stub into every installer, and before NSIS 3.12 that stub lets a standard user become
   SYSTEM while an installer runs as SYSTEM. electron-builder 26 compiles with its legacy NSIS 3.04 unless the config's
   top-level toolsets.nsis names a newer bundle; app-builder-lib maps each value to one archive by file name and pins it
   by SHA-256. This reads the pin against that table and fetches nothing: tests/nsis-compile.mjs reads the version the
   resolved makensis prints. */
{
  const ROOT = path.join(__dirname, "..");
  let cfg = null, table = null;
  try { cfg = require(path.join(ROOT, "electron-builder.js")); } catch (e) { cfg = null; }
  try { table = require(require.resolve("app-builder-lib/out/toolsets/windows", { paths: [ROOT] })).nsisChecksums; } catch (e) { table = null; }
  const bundleOf = (c, t) => {
    const value = c && c.toolsets && c.toolsets.nsis;
    const files = (value && t && t[value]) || {};
    const file = Object.keys(files).find(f => /^nsis-bundle-\d+\.\d+\.tar\.gz$/.test(f));
    if (!file) return null;
    const [, major, minor] = /^nsis-bundle-(\d+)\.(\d+)/.exec(file);
    return { value, file, major: Number(major), minor: Number(minor), sha: files[file] };
  };
  const fixed = (c, t) => {
    const b = bundleOf(c, t);
    return !!b && (b.major > 3 || (b.major === 3 && b.minor >= 12)) && /^[0-9a-f]{64}$/.test(String(b.sha));
  };
  if (!cfg || !table) {
    notRun.push("15a, electron-builder.js or app-builder-lib could not be read");
    console.log("  NOT RUN 15a: electron-builder.js or app-builder-lib could not be read");
  } else {
    const b = bundleOf(cfg, table);
    ok(fixed(cfg, table), "15a the config pins electron-builder's NSIS toolset to a bundle of NSIS 3.12 or later, pinned by"
      + " SHA-256 in app-builder-lib: " + (b ? "toolsets.nsis " + JSON.stringify(b.value) + ", " + b.file : "toolsets.nsis "
      + JSON.stringify(cfg.toolsets && cfg.toolsets.nsis) + ", the legacy NSIS 3.04"));
    ok(!fixed(Object.assign({}, cfg, { toolsets: undefined }), table),
      "15a control: no toolsets key, electron-builder's legacy NSIS 3.04, reads red");
    ok(!fixed(Object.assign({}, cfg, { toolsets: { nsis: "0.0.0" } }), table), "15a control: the legacy value \"0.0.0\" reads red");
    ok(!b || !fixed(cfg, Object.assign({}, table, { [b.value]: { "nsis-bundle-3.11.tar.gz": b.sha } })),
      "15a control: a bundle of 3.11 under the same value reads red");
    ok(!b || !fixed(cfg, Object.assign({}, table, { [b.value]: { [b.file]: "" } })), "15a control: a bundle with no checksum reads red");
  }
  /* 15b: elevate.exe stays out of the install. electron-builder copies it to resources\ for electron-updater's per-machine
     updates; neither this product nor its installer runs it (the all-users route is the UAC plug-in's, and the per-user
     copy's uninstaller runs through UAC_AsUser_Call), and perMachine true would override the switch. */
  const noElevate = c => !!c && !!c.nsis && c.nsis.packElevateHelper === false && c.nsis.perMachine !== true;
  if (cfg) {
    ok(noElevate(cfg), "15b the installer packs no elevate.exe: nsis.packElevateHelper is false and perMachine is not true");
    ok(!noElevate(Object.assign({}, cfg, { nsis: Object.assign({}, cfg.nsis, { packElevateHelper: undefined }) })),
      "15b control: the switch left at electron-builder's default reads red");
    ok(!noElevate(Object.assign({}, cfg, { nsis: Object.assign({}, cfg.nsis, { perMachine: true }) })),
      "15b control: perMachine true, which makes electron-builder ignore the switch, reads red");
  }
}

/* ---- 16. an upgrade is all or nothing: staged beside the install, then swapped --------------------------------------- */
/* Read only, on a copy of the templates as the patch tool leaves them and on shell/installer.nsh: nothing here compiles or
   runs NSIS, and no upgrade has run anywhere with it (remedy (b), on the machine-wide review's
   finding 3). Each row has a control beside it that puts the old order or the old step back and must read red. */
{
  const osx = require("node:os");
  const ROOT = path.join(__dirname, "..");
  const patchTool = require(path.join(ROOT, "tools", "patch-nsis.cjs"));
  const lab = fs.mkdtempSync(path.join(osx.tmpdir(), "etiuda-nsis-swap-"));
  const to = path.dirname(patchTool.getPaths(lab).multiUserUi);
  let S = "", X = "", I = "", T = "", A = "", U = "", status = {};
  try {
    copyPristine(to);
    status = patchTool.applyNsisPatches(lab);
    S = fs.readFileSync(path.join(to, "installSection.nsh"), "utf8").replace(/\r\n/g, "\n");
    A = fs.readFileSync(path.join(to, "assistedInstaller.nsh"), "utf8").replace(/\r\n/g, "\n");
    X = fs.readFileSync(path.join(to, "include", "extractAppPackage.nsh"), "utf8").replace(/\r\n/g, "\n");
    I = fs.readFileSync(path.join(to, "include", "installer.nsh"), "utf8").replace(/\r\n/g, "\n");
    T = fs.readFileSync(path.join(to, "installer.nsi"), "utf8").replace(/\r\n/g, "\n");
    U = fs.readFileSync(path.join(to, "uninstaller.nsh"), "utf8").replace(/\r\n/g, "\n");
  } catch (e) { status = { error: e.message }; }
  fs.rmSync(lab, { recursive: true, force: true });
  const NSH = fs.readFileSync(path.join(ROOT, "shell", "installer.nsh"), "utf8").replace(/\r\n/g, "\n");
  const macro = (text, name) => (new RegExp("\\n!macro " + name + "(?: [^\\n]*)?\\n([\\s\\S]*?)\\n!macroend").exec("\n" + String(text)) || [])[1] || "";
  const code = text => String(text).split("\n").filter(l => !/^\s*[#;]/.test(l)).join("\n");
  const at = (text, s) => String(text).indexOf(s);
  const defsOf = text => ["ETIUDA_STAGE_SUFFIX", "ETIUDA_ASIDE_SUFFIX"].map(n => (new RegExp("!define " + n + " \"([^\"]+)\"").exec(text) || [])[1] || "");

  /* 16a. The extract goes into the stage: after the links are read, before the app is closed, and the template's own write
     into the folder compiled only where no stage is defined. */
  const stagedFirst = (s, nsh) => {
    const stage = /\n!ifmacrodef etiudaStageBegin\n  !insertmacro etiudaStageBegin\n  !ifdef UNINSTALLER_ICON\n    File \/oname=uninstallerIcon\.ico "\$\{UNINSTALLER_ICON\}"\n  !endif\n  !insertmacro installApplicationFiles\n  !insertmacro etiudaStageEnd\n!endif\n/.exec(s);
    const link = at(s, "!insertmacro setLinkVars"), close = at(s, "!insertmacro CHECK_APP_RUNNING");
    const inPlaceOnlyWithout = /\nSetOutPath \$INSTDIR\n\n!ifmacrondef etiudaStageBegin\n  !ifdef UNINSTALLER_ICON\n[^\n]*\n  !endif\n\n  !insertmacro installApplicationFiles\n!endif\n/.test(s)
      && (s.match(/!insertmacro installApplicationFiles/g) || []).length === 2;
    const b = code(macro(nsh, "etiudaStageBegin"));
    const outs = b.match(/SetOutPath [^\n]*/g) || [];
    const into = outs[outs.length - 1] === "SetOutPath \"$etiudaStage\"" && /StrCpy \$etiudaBase \$INSTDIR\n/.test(b)
      && /StrCpy \$0 "\$etiudaBase\$\{ETIUDA_STAGE_SUFFIX\}"\n[\s\S]*?\$\{Loop\}\n\s*StrCpy \$etiudaStage \$0\n/.test(b) && !!defsOf(nsh)[0];
    return !!stage && link > -1 && stage.index > link && stage.index < close && inPlaceOnlyWithout && into;
  };
  ok(stagedFirst(S, NSH) && status.swapPatched === true,
    "16a the new files are extracted into <folder>" + defsOf(NSH)[0] + " beside the install, after the links are read and before the"
    + " app is closed, and the template's own write into the folder compiles only where no stage is defined: "
    + JSON.stringify(status.swapMissing || status.error));
  ok(!stagedFirst(S.replace("!ifmacrondef etiudaStageBegin", "!ifmacrodef etiudaStageBegin"), NSH),
    "16a control: the template's write into the folder compiled beside the stage again reads red");
  ok(!stagedFirst(S, NSH.replace("  SetOutPath \"$etiudaStage\"\n!macroend", "  SetOutPath \"$INSTDIR\"\n!macroend")),
    "16a control: the extract pointed at the install folder again reads red");

  /* 16b. The older copy's uninstaller runs after the stage is complete and the swap is made, and only where it still has a
     folder of its own. */
  const oldAfter = s => {
    const end = at(s, "!insertmacro etiudaStageEnd"), swap = at(s, "!ifmacrodef etiudaSwap\n  !insertmacro etiudaSwap\n");
    const un = /\n  \$\{if\} \$etiudaRunOld == "1"\n    !insertmacro uninstallOldVersion SHELL_CONTEXT\n    !insertmacro handleUninstallResult SHELL_CONTEXT\n  \$\{endIf\}\n!else\n/.exec(s);
    const first = at(s, "!insertmacro uninstallOldVersion SHELL_CONTEXT");
    return end > -1 && swap > end && !!un && un.index > swap && first > swap;
  };
  ok(oldAfter(S), "16b the older copy's uninstaller is not run before every file is staged and the folders are swapped, and then only"
    + " while $etiudaRunOld is 1");
  ok(!oldAfter(S.replace("!insertmacro setLinkVars\n", "!insertmacro setLinkVars\n!insertmacro uninstallOldVersion SHELL_CONTEXT\n!insertmacro handleUninstallResult SHELL_CONTEXT\n")),
    "16b control: electron-builder's order put back, the uninstaller before the stage, reads red");

  /* 16c. A failed extract leaves the install folder untouched: nothing writes it before the swap, every way out before the
     swap takes back the stage and nothing else, and an incomplete stage is never swapped in. */
  const untouched = (s, x, nsh) => {
    const beforeSwap = s.slice(0, Math.max(0, at(s, "!ifmacrodef etiudaSwap")));
    const noWrite = at(s, "!ifmacrodef etiudaSwap") > -1 && beforeSwap.indexOf("SetOutPath $INSTDIR") < 0;
    const cancel = /\n\s*AbortExtract7za:\n\s*SetErrorLevel 1618\n!ifmacrodef etiudaStageAbort\n\s*!insertmacro etiudaStageAbort\n!endif\n\s*Quit\b/.test(x);
    const retry = /"\$\(appCannotBeClosed\)" \/SD IDCANCEL IDCANCEL AbortExtract7za[\s\S]*?\n!ifmacrodef etiudaStageAbort\n\s*StrCpy \$R1 0\n\s*Goto RetryExtract7za\n!endif\n\s*RMDir \/r "\$PLUGINSDIR\\7z-out"\n/.test(x);
    const close = /!ifmacrodef etiudaStageAbort\n\s*!insertmacro etiudaStageAbort\n\s*!endif\n\s*SetErrorLevel 1618\n\s*Quit\b/.test(macro(nsh, "customCheckAppRunning"));
    return noWrite && cancel && retry && close;
  };
  ok(untouched(S, X, NSH), "16c nothing writes the install folder before the swap, and the three ways out before it (Cancel on a locked"
    + " extract, the app still open, and Retry, which copies into the stage again rather than over the folder) keep the stage"
    + " from being half-swapped");
  ok(!untouched(S, X.replace(/(SetErrorLevel 1618\n)!ifmacrodef etiudaStageAbort\n\s*!insertmacro etiudaStageAbort\n!endif\n/, "$1"), NSH),
    "16c control: Cancel on a locked extract leaving the stage reads red");
  ok(!untouched(S, X.replace(/\n!ifmacrodef etiudaStageAbort\n\s*StrCpy \$R1 0\n\s*Goto RetryExtract7za\n!endif/, ""), NSH),
    "16c control: Retry falling through to the in-place overwrite that ignores errors reads red");
  ok(!untouched(S, X, NSH.replace(/(\n\s*)!ifmacrodef etiudaStageAbort\n\s*!insertmacro etiudaStageAbort\n\s*!endif(\n\s*SetErrorLevel 1618)/, "$2")),
    "16c control: the app still open leaving the stage reads red");
  const onlyStage = nsh => {
    const ab = code(macro(nsh, "etiudaStageAbort"));
    const gone = ab.match(/\b(RMDir|Delete|Rename|CopyFiles)\b[^\n]*|!insertmacro etiudaRemoveTree [^\n]*/g) || [];
    const b = code(macro(nsh, "etiudaStageBegin"));
    const touched = (b.match(/\b(RMDir|Delete|Rename|CopyFiles)\b[^\n]*|!insertmacro etiudaRemoveTree [^\n]*/g) || []).sort();
    /* The stage and the copy aside go by the walk that never enters a link (repair 10); 14b holds that no RMDir /r is left. */
    return gone.length === 3 && gone[0] === "!insertmacro etiudaRemoveTree \"$etiudaStage\"" && gone.slice(1).every(l => l.indexOf("$LOCALAPPDATA\\") > -1)
      /* Was: the stage's start also removed the copy aside whole. Now it is cleared by its own list at the swap (installer-mends im1d). */
      && JSON.stringify(touched) === JSON.stringify(["!insertmacro etiudaRemoveTree \"$etiudaStage\"", "RMDir \"$etiudaBase\""])
      && (b.match(/!insertmacro etiudaRenameRetry [^\n]*/g) || []).join() === "!insertmacro etiudaRenameRetry \"$etiudaAside\" \"$etiudaBase\"";
  };
  /* (The older copy's move back, and when the copy aside may go, are replayed in 16m.) */
  ok(onlyStage(NSH), "16c taking the stage back removes the stage and the updater's setup copy and nothing else, and the stage's start"
    + " clears only what an earlier run left beside the folder, after moving an older copy back where a swap was cut short");
  ok(!onlyStage(NSH.replace("    SetOutPath $PLUGINSDIR\n    !insertmacro etiudaRemoveTree \"$etiudaStage\"", "    SetOutPath $PLUGINSDIR\n    !insertmacro etiudaRemoveTree \"$INSTDIR\"")),
    "16c control: taking the stage back by removing the install folder reads red");
  const wholeOnly = nsh => {
    const e = code(macro(nsh, "etiudaStageEnd"));
    return /\$\{IfNot\} \$\{FileExists\} "\$etiudaStage\\\$\{APP_EXECUTABLE_FILENAME\}"/.test(e)
      && /\$\{IfNot\} \$\{FileExists\} "\$etiudaStage\\\$\{UNINSTALL_FILENAME\}"/.test(e)
      /* Was: at least 99 per cent of the size electron-builder measured. Now every listed file at its size (installer-mends im5b, im5c). */
      && /Call etiudaStageWhole\n\s*Pop \$0\n\s*\$\{If\} \$0 != "1"\n\s*StrCpy \$1 "0"/.test(e)
      && /\$\{If\} \$1 != "1"\n[\s\S]*?!insertmacro etiudaStageAbort\n[\s\S]*?SetErrorLevel \$etiudaWholeCode[^\n]*\n\s*Quit\b/.test(e);
  };
  ok(wholeOnly(NSH), "16c a stage without the program, its uninstaller, or every file its list names at its size is taken"
    + " back and the run ends with the step's own code, 22 to 25, before the app is closed");
  ok(!wholeOnly(NSH.replace("  Call etiudaStageWhole\n", "")), "16c control: the stage judged without its list reads red");

  /* 16d. The swap: out of both folders, the older copy aside, the stage into its place, and the older copy put back where the
     second rename will not go; each rename tried as a locked extract is. */
  const swapRestores = nsh => {
    const m = code(macro(nsh, "etiudaSwap"));
    const cwd = at(m, "SetOutPath $PLUGINSDIR"), aside = at(m, "!insertmacro etiudaRenameRetry \"$etiudaBase\" \"$etiudaAside\"");
    const into = at(m, "!insertmacro etiudaRenameRetry \"$etiudaStage\" \"$etiudaBase\""), back = at(m, "!insertmacro etiudaRenameRetry \"$etiudaAside\" \"$etiudaBase\"");
    const guarded = /\$\{If\} \$\{FileExists\} "\$etiudaBase\\\$\{APP_EXECUTABLE_FILENAME\}"\n\s*!insertmacro etiudaRenameRetry "\$etiudaBase" "\$etiudaAside"\n\s*\$\{If\} \$0 != "moved"\n[\s\S]*?!insertmacro etiudaStageAbort\n\s*SetErrorLevel 1618\n\s*Quit\n\s*\$\{EndIf\}\n\s*StrCpy \$etiudaAsideMade "1"/.test(m);
    const restore = /!insertmacro etiudaRenameRetry "\$etiudaStage" "\$etiudaBase"\n\s*\$\{If\} \$0 != "moved"\n\s*\$\{If\} \$etiudaAsideMade == "1"\n\s*!insertmacro etiudaRenameRetry "\$etiudaAside" "\$etiudaBase"\n\s*\$\{If\} \$0 != "moved"\n[\s\S]*?SetErrorLevel 26[^\n]*\n\s*Quit\n\s*\$\{EndIf\}\n\s*StrCpy \$etiudaAsideMade "0"\n\s*\$\{EndIf\}\n[\s\S]*?!insertmacro etiudaStageAbort\n\s*SetErrorLevel 1618\n\s*Quit\b/.test(m);
    const r = code(macro(nsh, "etiudaRenameRetry"));
    /* WAS: the count kept in $0. NOW: in $etiudaRenameTries, which nothing else writes, so no other code can reset the wait. */
    const tries = /Rename "\$\{FROM\}" "\$\{TO\}"/.test(r) && /\$\{If\} \$etiudaRenameTries < 30\n\s*Sleep 2000/.test(r)
      && /MessageBox MB_RETRYCANCEL\|MB_ICONEXCLAMATION "\$\(appCannotBeClosed\)" \/SD IDCANCEL IDRETRY/.test(r);
    return cwd > -1 && cwd < aside && aside < into && into < back && guarded && restore && tries;
  };
  ok(swapRestores(NSH), "16d the swap leaves both folders first, sets the older copy aside, renames the stage into its place, and"
    + " where that will not go puts the older copy back and ends 1618 (26 only if even that fails); each rename tried 30 times 2 s apart");
  ok(!swapRestores(NSH.replace("        !insertmacro etiudaRenameRetry \"$etiudaAside\" \"$etiudaBase\"\n", "")),
    "16d control: the older copy left aside when the stage cannot take its place reads red");
  ok(!swapRestores(NSH.replace("!macro etiudaSwap\n  Push $0\n  SetOutPath $PLUGINSDIR\n", "!macro etiudaSwap\n  Push $0\n")),
    "16d control: the installer still working inside the folder it renames reads red");

  /* 16e. The registration is never removed where the older copy's folder is the one replaced, and written again at once where it
     was elsewhere; the copy aside goes only after the new one is registered. */
  const keepsRegistration = (s, nsh) => {
    const m = code(macro(nsh, "etiudaSwap"));
    const same = /ReadRegStr \$0 SHELL_CONTEXT "\$\{INSTALL_REGISTRY_KEY\}" InstallLocation\n\s*!insertmacro etiudaTrimSlashes \$0\n\s*\$\{If\} \$0 == \$etiudaBase\n\s*StrCpy \$etiudaRunOld "0"/.test(m)
      && /StrCpy \$etiudaRunOld "1"/.test(code(macro(nsh, "etiudaStageBegin")));
    const swap = at(s, "  !insertmacro etiudaSwap\n"), reg = at(s, "!insertmacro registryAddInstallInfo");
    const cust = at(s, "!insertmacro customInstall\n"), drop = at(s, "  !insertmacro etiudaDropAside\n");
    const order = swap > -1 && reg > swap && cust > reg && drop > cust;
    const goesOn = ["customUnInstallCheck", "customUnInstallCheckCurrentUser"]
      .every(n => { const b = code(macro(nsh, n)); return !!b.trim() && !/\b(Quit|Abort|SetErrorLevel)\b/.test(b); });
    const d = code(macro(nsh, "etiudaDropAside"));
    /* Was: the copy aside went here, after customInstall. Now it stays until the new copy has started (installer-mends im5d). */
    const dropOnly = !/etiudaAside/.test(d) && (d.match(/\b(RMDir|Delete|Rename)\b|etiudaRemoveTree/g) || []).length === 0;
    return same && order && goesOn && dropOnly;
  };
  ok(keepsRegistration(S, NSH), "16e where the older copy was in the folder replaced its uninstaller is not run, so its registration stands"
    + " until written over; elsewhere it runs after the swap and a failure there is noted, not obeyed; the copy aside goes after customInstall");
  ok(!keepsRegistration(S, NSH.replace("${If} $0 == $etiudaBase", "${If} $0 == $etiudaStage")),
    "16e control: the uninstaller run over the folder just replaced reads red");
  ok(!keepsRegistration(S, NSH.replace("    DetailPrint `The older copy's uninstaller ended with $R0.`", "    SetErrorLevel 2\n    Quit")),
    "16e control: electron-builder's stop on an older uninstaller's failure put back reads red");
  ok(!keepsRegistration(S.replace("!insertmacro registryAddInstallInfo\n", "!insertmacro etiudaDropAside\n!insertmacro registryAddInstallInfo\n")
    .replace(/\n!ifmacrodef etiudaDropAside\n  !insertmacro etiudaDropAside\n!endif/, ""), NSH),
    "16e control: the copy aside dropped before the new one is registered reads red");

  /* 16f. Where the swap's macros live: the installer compile alone, and after Studio's five hooks, so its cut of this file (src/engine.mjs
     installerHooksFrom), which refuses any other macro before those five, carries them whole. */
  const placed = nsh => {
    /* WAS: the block opened on ETIUDA_STAGE_SUFFIX. NOW: the stage's and the list's names are the uninstaller's too (installer-mends im16). */
    const un = at(nsh, "\n!macro customUnInstall\n"), block = at(nsh, "\n!ifndef BUILD_UNINSTALLER\nVar etiudaWalkRoot");
    const last = at(nsh, "\n!macro etiudaDropAside\n"), end = last < 0 ? -1 : nsh.indexOf("\n!endif\n", last);
    const fn = at(nsh, "\nFunction etiudaDropOldFiles\n");
    return un > -1 && block > un && end > block && (fn < 0 || (fn > block && fn < end)) && ["etiudaTrimSlashes", "etiudaFailBox", "etiudaStageAbort", "etiudaStageBegin", "etiudaStageEnd",
      "etiudaRenameRetry", "etiudaSwap", "customUnInstallCheck", "customUnInstallCheckCurrentUser", "etiudaDropAside"]
      .every(n => { const i = at(nsh, "\n!macro " + n + "\n") > -1 ? at(nsh, "\n!macro " + n + "\n") : at(nsh, "\n!macro " + n + " "); return i > block && i < end; });
  };
  ok(placed(NSH), "16f the swap's macros are defined for the installer compile alone, after customUnInstall, the last of Studio's five hooks");
  ok(!placed(NSH.replace("\n!ifndef BUILD_UNINSTALLER\nVar etiudaWalkRoot", "\nVar etiudaWalkRoot")),
    "16f control: the block compiled into the uninstaller too reads red");

  /* 16g. The gate looks where the installer writes, and IT is told what an upgrade now does. */
  ok(JSON.stringify(defsOf(NSH)) === JSON.stringify(P.BESIDE),
    "16g update-install looks beside the folder where the installer writes: " + JSON.stringify(defsOf(NSH)) + " against " + JSON.stringify(P.BESIDE));
  ok(JSON.stringify(defsOf(NSH.replace("\".setup-previous\"", "\".old\""))) !== JSON.stringify(P.BESIDE), "16g control: another suffix reads red");
  const doc = (/## Installing silently\r?\n([\s\S]*?)(?=\r?\n## )/.exec(fs.readFileSync(path.join(ROOT, "README.md"), "utf8")) || [])[1] || "";
  const told = d => d.indexOf(P.BESIDE[0]) > -1 && /a failed upgrade leaves the old version as it was/.test(d) && !/leave the app absent/.test(d);
  ok(told(doc), "16g README's Installing silently says an upgrade is staged in <folder>" + P.BESIDE[0] + " and a failed one leaves the old version as it was");
  ok(!told(doc + "\na failed upgrade can leave the app absent until the deployment tool retries."), "16g control: the old sentence back reads red");

  /* 16h. The person's shortcuts on an upgrade: kept where the folder is unchanged,
     since their target still stands; made again where it changed. electron-builder's keep branch makes none and only renames
     a link whose name changed; its other branch makes both again. */
  const cfgText = fs.readFileSync(path.join(ROOT, "electron-builder.js"), "utf8");
  const keepsShortcuts = (s, nsh, tpl) => {
    const m = code(macro(nsh, "etiudaSwap"));
    const same = /\$\{If\} \$0 == \$etiudaBase\n\s*StrCpy \$etiudaRunOld "0"\n\s*StrCpy \$keepShortcuts "true"\n\s*\$\{Else\}\n/.test(m)
      && (m.match(/\$keepShortcuts/g) || []).length === 1;
    const decided = at(s, "StrCpy $keepShortcuts \"false\""), swap = at(s, "  !insertmacro etiudaSwap\n");
    const links = at(s, "!insertmacro addStartMenuLink $keepShortcuts"), desk = at(s, "!insertmacro addDesktopLink $keepShortcuts");
    const order = decided > -1 && swap > decided && links > swap && desk > links;
    const branches = ["addStartMenuLink", "addDesktopLink"].every(n => {
      const b = macro(tpl, n), f = b.search(/\$keepShortcuts\s+==\s+"false"/), c = b.indexOf("CreateShortCut"), e = b.indexOf("${elseif}");
      return f > -1 && c > f && e > c;
    }) && !/createDesktopShortcut\s*:\s*["']always/.test(cfgText);
    return same && order && branches;
  };
  ok(keepsShortcuts(S, NSH, I), "16h an upgrade into the folder already registered keeps the person's shortcuts as they are (the keep branch,"
    + " decided after the template's own choice and before the links are made); one into another folder makes them again at the new target");
  ok(!keepsShortcuts(S, NSH.replace("    StrCpy $keepShortcuts \"true\"\n", ""), I), "16h control: the shortcuts made again on an upgrade in place reads red");
  ok(!keepsShortcuts(S, NSH.replace("    StrCpy $keepShortcuts \"true\"\n  ${Else}\n", "  ${Else}\n    StrCpy $keepShortcuts \"true\"\n"), I),
    "16h control: the old shortcuts kept when the folder changed, their target gone, reads red");

  /* 16i. The older folder after an upgrade that changed the folder (the same ruling, and the conditions as
     relayed that night): only what the installer itself wrote goes, by its own list, the new folder it has just written; a folder only once
     empty; nothing retried, nothing failing the run. Read as text, and the walk replayed: the function's own lines are run by
     the small interpreter below over a folder pair in memory, a person's file planted beside the program's and one file
     locked. The replay cannot show NSIS's own FindFirst order, Windows' file locks, or attributes: the spare-machine check
     in the report covers those. */
  /* The replay runs etiudaDropOld itself, with DIR the older folder "O", and the function its Call reaches; ${If}, ${Else} and
     ${EndIf} are followed as written. */
  /* BLOCK, where given, is read in place of etiudaDropOld's own lines (16p replays etiudaSwap's take-back with it); "S" is the stage.
     fsys.links, where given, maps a junction's path to its target (repair 10): GetFileAttributesW reads the link itself, Delete,
     FindFirst and IfFileExists go through one as Windows does, RMDir removes the link, RMDir /r follows it as NSIS's does,
     and etiudaRemoveTree is ${ETIUDA_REMOVE_TREE}'s walk, whose own lines 14c holds. */
  const replayDrop = (nsh, fsys, locked, block, opt = {}) => {
    const body = (/\nFunction etiudaDropOldFiles\n([\s\S]*?)\nFunctionEnd/.exec(nsh) || [])[1];
    const mbody = block === undefined ? macro(nsh, "etiudaDropOld") : block;
    if (!body || !mbody) return null;
    const links = fsys.links || (fsys.links = new Map());
    const lines = code(body).split("\n").map(l => l.trim()).filter(Boolean);
    const mlines = code(mbody).split("\n").map(l => l.trim()).filter(Boolean);
    const labels = {};
    lines.forEach((l, i) => { if (/^\w+:$/.test(l)) labels[l.slice(0, -1)] = i; });
    const V = { $etiudaBase: opt.base || "N", $etiudaStage: "S", $etiudaDropRoot: "", $etiudaDropList: "", $R0: "", $R1: "", $R2: "", $R3: "", $0: "kept" }, stack = [], finds = [];
    const val = tok => tok.replace(/^"|"$/g, "").replace(/\$\{DIR\}/g, opt.dir || "O").replace(/\$\{APP_EXECUTABLE_FILENAME\}/g, "Etiuda.exe")
      .replace(/\$(etiudaBase|etiudaStage|etiudaDropRoot|etiudaDropList|R[0-9]|[0-9])/g, (m) => V[m]);
    /* A path with every link among its leading folders followed (parent), or every link followed, its last part too (full). */
    const follow = (p, last) => {
      for (let n = 0; n < 50; n++) {
        let moved = false;
        for (const [l, t] of links) {
          if (p.startsWith(l + "\\")) { p = t + p.slice(l.length); moved = true; break; }
          if (last && p === l) { p = t; moved = true; break; }
        }
        if (!moved) return p;
      }
      throw new Error("a link loop");
    };
    const parentOf = p => follow(p, false), fullOf = p => follow(p, true);
    const isDir = p => fsys.dirs.has(fullOf(p));
    const kids = p => { const d = fullOf(p); return [...fsys.dirs, ...fsys.files, ...links.keys()].filter(q => q.startsWith(d + "\\") && q.slice(d.length + 1).indexOf("\\") < 0).map(q => q.slice(d.length + 1)).sort(); };
    const attrs = p => { const q = parentOf(p); if (links.has(q)) return 0x410; const f = fullOf(p); return fsys.dirs.has(f) ? 0x10 : fsys.files.has(f) ? 0x20 : -1; };
    const unlinkOr = (p, then) => { const q = parentOf(p); if (links.has(q)) { links.delete(q); return; } then(q); };
    const del = p => unlinkOr(p, q => { if (!locked.has(q)) fsys.files.delete(q); });
    const rmdirOne = p => unlinkOr(p, q => { if (fsys.dirs.has(q) && kids(q).length === 0) fsys.dirs.delete(q); });
    const rmdirAll = p => {
      const d = fullOf(p);
      for (const [l, t] of [...links]) if (l.startsWith(d + "\\")) { links.delete(l); rmdirAll(t); }
      [...fsys.files, ...fsys.dirs].filter(q => q === d || q.startsWith(d + "\\")).forEach(q => { fsys.files.delete(q); fsys.dirs.delete(q); });
    };
    const removeTree = p => {
      const a = attrs(p);
      if (a === -1) return;
      if (a & 0x400) { unlinkOr(p, () => {}); return; }
      if (!(a & 0x10)) { del(p); return; }
      kids(p).forEach(k => removeTree(p + "\\" + k));
      rmdirOne(p);
    };
    const reg = r => (/^r(\d)$/.test(r) ? "$" + r.slice(1) : "$" + r);
    const sysAttr = l => { const m = /^System::Call 'kernel32::GetFileAttributesW\(w (\w+)\) i \.(\w+)'$/.exec(l); if (!m) return false; V[reg(m[2])] = String(attrs(V[reg(m[1])])); return true; };
    const toks = l => (l.match(/"[^"]*"|\S+/g) || []);
    const rmdir = t => (t[1] === "/r" ? rmdirAll(val(t[t.length - 1])) : rmdirOne(val(t[t.length - 1])));
    let steps = 0;
    const run = () => {
      for (let pc = 0; pc < lines.length; pc++) {
        if (++steps > 20000) throw new Error("runaway");
        const t = toks(lines[pc]), op = t[0], go = lab => { if (lab === "0" || lab === undefined) return; pc = labels[lab]; };
        if (/^\w+:$/.test(op)) continue;
        if (sysAttr(lines[pc])) continue;
        if (op === "Exch") { const top = stack.pop(); stack.push(V[t[1]]); V[t[1]] = top; }
        else if (op === "Push") stack.push(val(t[1]));
        else if (op === "Pop") V[t[1]] = stack.pop();
        else if (op === "StrCpy" && t.length === 3) V[t[1]] = val(t[2]);
        else if (op === "IntOp" && t[3] === "&") V[t[1]] = String(Number(val(t[2])) & Number(t[4]));
        else if (op === "IntCmp") { const a = Number(val(t[1])), b = Number(val(t[2])); go(a === b ? t[3] : a < b ? t[4] : t[5]); }
        else if (op === "FindFirst") { const dir = val(t[3]).replace(/\\\*\.\*$/, ""); finds.push(isDir(dir) ? [".", ".."].concat(kids(dir)) : []); V[t[1]] = String(finds.length - 1); V[t[2]] = finds[finds.length - 1].shift() || ""; }
        else if (op === "FindNext") V[t[2]] = finds[+V[t[1]]].shift() || "";
        else if (op === "FindClose") { /* nothing held */ }
        else if (op === "StrCmp") { if (val(t[1]) === val(t[2])) go(t[3]); else go(t[4]); }
        else if (op === "IfFileExists") { if (isDir(val(t[1]).replace(/\\\*\.\*$/, ""))) go(t[2]); else go(t[3]); }
        else if (op === "Goto") go(t[1]);
        else if (op === "Call") run();
        else if (op === "Delete") del(val(t[t.length - 1]));
        else if (op === "RMDir") rmdir(t);
        else throw new Error("the replay does not know " + op);
      }
    };
    const live = [];
    for (const l of mlines) {
      if (++steps > 20000) throw new Error("runaway");
      const on = live.every(Boolean), t = toks(l), op = t[0];
      if (op === "${If}") {
        const c = t.slice(1);
        let yes;
        if (c[0] === "${FileExists}") { const p = val(c[1]); yes = /\\\*\.\*$/.test(p) ? isDir(p.replace(/\\\*\.\*$/, "")) : (fsys.files.has(fullOf(p)) || isDir(p)); }
        else if (c[1] === "==" || c[1] === "!=") yes = (val(c[0]) === val(c[2])) === (c[1] === "==");
        else if (c[1] === "=") yes = Number(val(c[0])) === Number(val(c[2]));
        else throw new Error("the replay does not know the test " + l);
        live.push(on && yes);
        continue;
      }
      if (op === "${Else}") { const was = live.pop(); live.push(live.every(Boolean) && !was); continue; }
      if (op === "${EndIf}") { live.pop(); continue; }
      if (!on) continue;
      if (sysAttr(l)) continue;
      if (op === "Push") stack.push(val(t[1]));
      else if (op === "Pop") V[t[1]] = stack.pop();
      else if (op === "StrCpy" && t.length === 3) V[t[1]] = val(t[2]);
      else if (op === "IntOp" && t[3] === "&") V[t[1]] = String(Number(val(t[2])) & Number(t[4]));
      else if (op === "Call" && t[1] === "etiudaDropOldFiles") run();
      else if (op === "!insertmacro" && t[1] === "etiudaRemoveTree") removeTree(val(t[2]));
      else if (op === "RMDir") rmdir(t);
      else if (op === "ClearErrors" || op === "DetailPrint") { /* no flag held, nothing shown */ }
      else if (op === "!insertmacro" && t[1] === "etiudaFailLog") { /* the failure log: none read here (installer-mends im12) */ }
      else throw new Error("the replay does not know " + l);
    }
    if (stack.length || V.$0 !== "kept") throw new Error("the stack or $0 was not left as found");
    return fsys;
  };
  /* A pair as electron-builder lays it out: the program, its uninstaller, and three subfolders. swiftshader is no tree that goes
     whole, so a person's or an old version's file there is held to the walk alone. */
  const tree = () => ({
    dirs: new Set(["N", "N\\resources", "N\\locales", "N\\swiftshader", "O", "O\\resources", "O\\locales", "O\\swiftshader"]),
    files: new Set(["N\\Etiuda.exe", "N\\Uninstall Etiuda.exe", "N\\resources\\app.asar", "N\\locales\\pl.pak", "N\\swiftshader\\vk.dll",
      "O\\Etiuda.exe", "O\\Uninstall Etiuda.exe", "O\\resources\\app.asar", "O\\resources\\gone-in-the-new.bin", "O\\locales\\pl.pak",
      "O\\locales\\gone-in-the-new.pak", "O\\swiftshader\\vk.dll", "O\\swiftshader\\gone-in-the-new.dll", "O\\my-notes.txt"]),
  });
  const newUntouched = r => [...r.files].filter(f => f.startsWith("N\\")).length === 5
    && ["N", "N\\resources", "N\\locales", "N\\swiftshader"].every(d => r.dirs.has(d));
  const dropsOwnOnly = nsh => {
    let r;
    try { r = replayDrop(nsh, tree(), new Set(["O\\Uninstall Etiuda.exe"])); } catch (e) { return false; }
    if (!r) return false;
    const left = [...r.files].filter(f => f.startsWith("O\\")).sort();
    const planted = JSON.stringify(left) === JSON.stringify(["O\\Uninstall Etiuda.exe", "O\\my-notes.txt", "O\\swiftshader\\gone-in-the-new.dll"])
      && r.dirs.has("O\\swiftshader") && r.dirs.has("O");
    let clean;
    try { const t2 = tree(); ["O\\swiftshader\\gone-in-the-new.dll", "O\\my-notes.txt"].forEach(f => t2.files.delete(f)); clean = replayDrop(nsh, t2, new Set()); } catch (e) { return false; }
    const allGone = ![...clean.files].some(f => f.startsWith("O\\")) && ![...clean.dirs].some(d => d === "O" || d.startsWith("O\\"));
    const d = code(macro(nsh, "etiudaDropOld"));
    const root = /\$\{If\} \$\{DIR\} != ""\n[\s\S]*?StrCpy \$etiudaDropRoot \$\{DIR\}\n[\s\S]*?Push ""\n\s*Call etiudaDropOldFiles\n[\s\S]*?\n\s*RMDir "\$etiudaDropRoot"\n/.test(d)
      && /ClearErrors/.test(d) && !/SetErrorLevel|Quit|Sleep|MessageBox|Rename|Delete/.test(d);
    const fnText = (/\nFunction etiudaDropOldFiles\n([\s\S]*?)\nFunctionEnd/.exec(nsh) || [])[1] || "";
    const quick = !/\b(Sleep|MessageBox|SetErrorLevel|Quit|Abort)\b|\/REBOOTOK|\/r\b/.test(code(fnText));
    return newUntouched(r) && newUntouched(clean) && planted && allGone && root && quick;
  };
  ok(dropsOwnOnly(NSH), "16i the older folder loses only the files the installer has just written by the same names, outside the two trees"
    + " that go whole (16l): a person's file and a file the new version no longer has stay, a locked one stays without a retry or a"
    + " failure, a folder goes only once empty, the new folder is never touched, and a folder holding nothing else goes whole");
  ok(!dropsOwnOnly(NSH.replace("FindFirst $R1 $R2 \"$etiudaDropList$R0\\*.*\"", "FindFirst $R1 $R2 \"$etiudaDropRoot$R0\\*.*\"")
    .replace("IfFileExists \"$etiudaDropList$R0\\$R2\\*.*\"", "IfFileExists \"$etiudaDropRoot$R0\\$R2\\*.*\"")),
    "16i control: the older folder's own listing taken as the list, so the person's file goes, reads red");
  ok(!dropsOwnOnly(NSH.replace("      RMDir \"$etiudaDropRoot$R0\\$R2\"", "      RMDir /r \"$etiudaDropRoot$R0\\$R2\"")),
    "16i control: a subfolder removed whole, with what the person put in it, reads red");
  const oldChosen = nsh => {
    const o = code(macro(nsh, "etiudaOldFolder")), s = code(macro(nsh, "etiudaSwap")), a = code(macro(nsh, "etiudaDropAside"));
    return /StrCpy \$\{OUT\} ""/.test(o) && /\$\{If\} \$3 >= 4\n\s*\$\{AndIf\} \$\{FileExists\} "\$\{DIR\}\\\$\{APP_EXECUTABLE_FILENAME\}"/.test(o)
      && (o.match(/\$\{If\} \$4 != \$[12]\n/g) || []).length === 2
      && /\$\{Else\}\n\s*!insertmacro etiudaOldFolder \$0 \$etiudaOldDir\n/.test(s)
      && /ReadRegStr \$0 HKCU "\$\{INSTALL_REGISTRY_KEY\}" InstallLocation\n\s*!insertmacro etiudaTrimSlashes \$0\n\s*!insertmacro etiudaOldFolder \$0 \$etiudaOldUserDir/.test(s)
      && /!insertmacro etiudaDropOld \$etiudaOldDir\n/.test(a) && /StrCpy \$R8 \$etiudaOldUserDir\n/.test(a)
      && /StrCpy \$etiudaOldDir ""\n\s*StrCpy \$etiudaOldUserDir ""/.test(code(macro(nsh, "etiudaStageBegin")));
  };
  ok(oldChosen(NSH), "16i the older folder is the one registered elsewhere (or this account's per-user copy an all-users install replaces),"
    + " read before its uninstaller runs, and only if it held the program and is no drive root, not the new folder, not inside it, not"
    + " holding it; it is emptied after the new copy is registered");
  ok(!oldChosen(NSH.replace("    ${If} $4 != $1\n", "    ${If} 1 == 1\n")), "16i control: a folder holding the new one taken as the older folder reads red");

  /* 16j. $INSTDIR trimmed once in init (the review of 5bff2b4d, 5): GetDParameter (multiUser.nsh) copies "/D=C:\Apps\Etiuda\"
     into $INSTDIR whole, so installSection's $appExe, the etiuda: command and InstallLocation carried "\\", and the uninstaller,
     whose $INSTDIR has none, missed its compare and left the link and the Run value. customInit runs in .onInit after
     initMultiUser has read /D, before any page and the install section; the trim is its first line, silent or not. */
  const trimsInit = (nsh, nsi) => {
    const c = code(macro(nsh, "customInit")).split("\n").map(l => l.trim()).filter(Boolean);
    /* Unconditional, before customInit's first branch (14d holds its first line, the finish page's default). */
    const trimAt = c.indexOf("!insertmacro etiudaTrimSlashes $INSTDIR"), branch = c.findIndex(l => /^\$\{(If|IfNot)\}/.test(l));
    const first = trimAt > -1 && branch > trimAt;
    const multi = at(nsi, "!insertmacro initMultiUser"), init = at(nsi, "!insertmacro customInit"), sect = at(nsi, "Section \"install\"");
    const order = multi > -1 && init > multi && sect > init;
    const loop = /StrCpy \$R9 \$\{VAR\} 1 -1\n\s*\$\{If\} \$R9 != "\\"\n\s*\$\{AndIf\} \$R9 != "\/"\n\s*\$\{ExitDo\}\n\s*\$\{EndIf\}\n\s*StrCpy \$\{VAR\} \$\{VAR\} -1\n/
      .test(code(macro(nsh, "etiudaTrimSlashes")));
    /* The two strings that must meet: what customInstall writes, from the installer's $INSTDIR, and what customUnInstall
       compares, from the uninstaller's. With the trim the first is the second. */
    const wrote = (/\$\{If\} \$0 == `([^`]*)`/.exec(code(macro(nsh, "customInstall"))) || [])[1];
    const asks = (code(macro(nsh, "customUnInstall")).match(/\$\{If\} \$0 == `([^`]*)`/g) || []).map(l => l.slice(l.indexOf("`") + 1, -1));
    const meet = !!wrote && asks.length === 2 && asks.every(a => a === wrote);
    return first && order && loop && meet;
  };
  ok(trimsInit(NSH, T), "16j $INSTDIR loses a trailing backslash once, as customInit's first line, in .onInit after initMultiUser has read"
    + " /D and before the install section sets $appExe, so the etiuda: command the install looks for and the one the uninstaller compares are one string");
  ok(!trimsInit(NSH.replace("  !insertmacro etiudaTrimSlashes $INSTDIR\n", ""), T),
    "16j control: the trim taken out, \"/D=C:\\Apps\\Etiuda\\\" kept whole into $appExe, reads red");
  ok(!trimsInit(NSH.replace("  !insertmacro etiudaTrimSlashes $INSTDIR\n  ${IfNot} ${Silent}\n", "  ${IfNot} ${Silent}\n  !insertmacro etiudaTrimSlashes $INSTDIR\n"), T),
    "16j control: the trim made for an interactive run alone, a silent /D left untrimmed, reads red");

  /* 16k. A stage that survives its removal is refused: RMDir /r leaves a folder another account made and
     holds open, CreateDirectory then succeeds on it, and the swap would rename it into place with that account's rights. Checked
     after the removal and before the folder is made, the run ends 1618 with nothing of its own written and the installed copy as
     it was; the removal is tried again for up to a minute first (installer-mends im11d), but a survivor is never reused. */
  const refusesSurvivor = nsh => {
    const b = code(macro(nsh, "etiudaStageBegin"));
    const m = /\n\s*\$\{Loop\}\n\s*\$\{If\} \$\{FileExists\} "\$etiudaStage\\\*\.\*"\n\s*\$\{OrIf\} \$\{FileExists\} "\$etiudaStage"\n([\s\S]*?)\n\s*\$\{EndIf\}\n\s*StrCpy \$etiudaMakeTries 0\n\s*\$\{Do\}\n\s*ClearErrors\n\s*CreateDirectory "\$etiudaStage"\n/.exec(b);
    if (!m) return false;
    const block = m[1];
    return /!insertmacro etiudaFailBox 1618\n\s*SetErrorLevel 1618\n\s*Quit$/.test(block.trim())
      && !/\b(RMDir|Delete|Rename|CopyFiles|CreateDirectory|SetOutPath)\b|etiudaStageAbort/.test(block)
      && at(b, "SetOutPath $PLUGINSDIR") > -1 && at(b, "SetOutPath $PLUGINSDIR") < m.index;
  };
  ok(refusesSurvivor(NSH), "16k a stage folder still there after its removal is refused before CreateDirectory: the run ends 1618, writes"
    + " nothing, and never renames another account's folder into place");
  ok(!refusesSurvivor(NSH.replace(/(\n  \$\{Loop\}\n)(?:  #[^\n]*\n)*  \$\{If\} \$\{FileExists\} "\$etiudaStage\\\*\.\*"\n[\s\S]*?\n  \$\{EndIf\}\n/, "$1")),
    "16k control: the surviving folder reused, as at 5bff2b4d, reads red");
  ok(!refusesSurvivor(NSH.replace(/(is still there after its removal[^\n]*\n    !insertmacro etiudaFailBox 1618\n)    SetErrorLevel 1618\n    Quit\n/, "$1")),
    "16k control: the refusal noted and the run going on into that folder reads red");

  /* 16l. The older folder's resources and locales trees go whole where it held the program (the review 5, 9): a file the older
     version shipped and the new one does not (U4's resources\old-only.txt) kept both, and the folder, for ever. Held on the
     program's presence before the walk deletes it; the folder itself still goes only once empty. The two trees go by the walk
     that never enters a link (repair 10, 16q). */
  const wholeTrees = nsh => {
    let r, bare;
    try {
      r = replayDrop(nsh, tree(), new Set());
      const t2 = tree(); t2.files.delete("O\\Etiuda.exe"); bare = replayDrop(nsh, t2, new Set());
    } catch (e) { return false; }
    if (!r || !bare) return false;
    const gone = ["O\\resources", "O\\locales"].every(d => !r.dirs.has(d) && ![...r.files].some(f => f.startsWith(d + "\\")));
    const rootKept = r.dirs.has("O") && r.files.has("O\\my-notes.txt") && r.files.has("O\\swiftshader\\gone-in-the-new.dll");
    const heldBack = bare.files.has("O\\resources\\gone-in-the-new.bin") && bare.files.has("O\\locales\\gone-in-the-new.pak");
    const d = code(macro(nsh, "etiudaDropOld"));
    const rs = d.match(/!insertmacro etiudaRemoveTree [^\n]*/g) || [];
    const only = JSON.stringify(rs) === JSON.stringify(["!insertmacro etiudaRemoveTree \"$etiudaDropRoot\\resources\"", "!insertmacro etiudaRemoveTree \"$etiudaDropRoot\\locales\""])
      && !/RMDir \/r/.test(d);
    const held = at(d, "${FileExists} \"$etiudaDropRoot\\${APP_EXECUTABLE_FILENAME}\""), walk = at(d, "Call etiudaDropOldFiles");
    return gone && rootKept && heldBack && only && held > -1 && held < walk && walk < at(d, rs[0] || "\u0000");
  };
  ok(wholeTrees(NSH), "16l the older folder's resources and locales go whole where it held the program, a file only the older version"
    + " shipped with them; where it no longer holds the program they stay; the folder's own RMDir stays non-recursive");
  ok(!wholeTrees(NSH.replace("        !insertmacro etiudaRemoveTree \"$etiudaDropRoot\\resources\"\n        !insertmacro etiudaRemoveTree \"$etiudaDropRoot\\locales\"\n", "")),
    "16l control: the two trees left to the walk, as at 5bff2b4d, an older version's file keeping them, reads red");
  ok(!wholeTrees(NSH.replace("      ${If} ${FileExists} \"$etiudaDropRoot\\${APP_EXECUTABLE_FILENAME}\"\n        StrCpy $0 \"1\"\n      ${EndIf}\n", "      StrCpy $0 \"1\"\n")),
    "16l control: the trees removed from a folder that no longer holds the program reads red");
  ok(!wholeTrees(NSH.replace("      RMDir \"$etiudaDropRoot\"\n", "      RMDir /r \"$etiudaDropRoot\"\n")),
    "16l control: the older folder removed whole, a person's file with it, reads red");

  /* 16q. No link is entered in a folder another account may write (the test architect's hold on repair 9, repair 10): NSIS's
     RMDir /r follows a junction (his probe), and etiudaDropOld runs elevated over the per-user folder HKCU names, so a junction
     planted below resources made the next all-users install a delete wherever it pointed, as administrator; Delete through a
     junction the walk descended into did the same, file by file. Replayed over the older folder with three plants, each pointing
     at a folder of the system's that must come through whole: a junction below resources, a junction where the new version has
     a real folder (swiftshader), and an older folder that is itself a junction. 14b holds that no RMDir /r is left outside
     $PLUGINSDIR; 14c holds the walk's own lines. */
  const SYS = (n, ...f) => ({ dirs: [n], files: f.map(x => n + "\\" + x) });
  const plant = (base, links, ...extra) => {
    const t = base; t.links = new Map(links);
    for (const e of extra) { e.dirs.forEach(d => t.dirs.add(d)); e.files.forEach(f => t.files.add(f)); }
    return t;
  };
  const noLinkEntered = nsh => {
    let below, mid, root;
    try {
      below = replayDrop(nsh, plant(tree(), [["O\\resources\\sub", "SYS1"]], SYS("SYS1", "keep.dll", "app.asar")), new Set());
      const t2 = tree();
      [...t2.files].filter(f => f.startsWith("O\\swiftshader\\")).forEach(f => t2.files.delete(f)); t2.dirs.delete("O\\swiftshader");
      mid = replayDrop(nsh, plant(t2, [["O\\swiftshader", "SYS2"]], SYS("SYS2", "vk.dll", "keep.dll")), new Set());
      const t3 = tree();
      [...t3.files].filter(f => f.startsWith("O\\")).forEach(f => t3.files.delete(f)); [...t3.dirs].filter(d => d === "O" || d.startsWith("O\\")).forEach(d => t3.dirs.delete(d));
      root = replayDrop(nsh, plant(t3, [["O", "SYS3"]], { dirs: ["SYS3", "SYS3\\resources", "SYS3\\locales"],
        files: ["SYS3\\Etiuda.exe", "SYS3\\resources\\app.asar", "SYS3\\locales\\pl.pak"] }), new Set());
    } catch (e) { return false; }
    if (!below || !mid || !root) return false;
    const whole = (r, ...f) => f.every(x => r.files.has(x));
    return whole(below, "SYS1\\keep.dll", "SYS1\\app.asar") && !below.links.has("O\\resources\\sub") && !below.dirs.has("O\\resources")
      && whole(mid, "SYS2\\vk.dll", "SYS2\\keep.dll") && !mid.links.has("O\\swiftshader")
      && whole(root, "SYS3\\Etiuda.exe", "SYS3\\resources\\app.asar", "SYS3\\locales\\pl.pak") && root.links.has("O")
      && newUntouched(below) && newUntouched(mid) && newUntouched(root);
  };
  ok(noLinkEntered(NSH), "16q no junction in the older folder is entered: one below resources, one standing where the new version has"
    + " a folder, and an older folder that is itself one are each removed as a link or left, the folders they point at whole");
  ok(!noLinkEntered(NSH.replace("        !insertmacro etiudaRemoveTree \"$etiudaDropRoot\\resources\"\n", "        RMDir /r \"$etiudaDropRoot\\resources\"\n")),
    "16q control: resources removed with RMDir /r again, as at 9cb2a8ff, the junction below it followed, reads red");
  ok(!noLinkEntered(NSH.replace(/(IfFileExists "\$etiudaDropList\$R0\\\$R2\\\*\.\*" 0 etiudaDropOldFile\n)[\s\S]*?\n      etiudaDropOldDir:\n/, "$1")),
    "16q control: the walk descending wherever the list has a folder, as at abb9c4c2, a junction there entered, reads red");
  ok(!noLinkEntered(NSH.replace("    ${If} $0 = 0x10\n", "    ${If} 0x10 = 0x10\n")),
    "16q control: an older folder that is itself a junction taken as a folder, the trees removed through it, reads red");
  /* A small LogicLib reader for 16m to 16o (the review of 5bff2b4d, repairs 3, 4 and 6): the block's own lines followed as
     written, ${If}, ${IfNot}, ${AndIf}, ${AndIfNot}, ${OrIf}, ${Else}, ${EndIf} and !ifmacrodef / !else over the macros named defined,
     over a folder tree and a registry in memory. A variable the world does not declare stops it, as makensis would (Studio declares
     no stage), and so does an instruction it does not know, or a macro inserted where it is not defined, so a block that grows one
     reads red until the reader learns it. w.expand names the macros whose own lines are read in place (from w.nsh); etiudaAsUser's
     RUN is read as the person where w.inner and w.outer (the unelevated instance reached), and every program run is recorded with
     whether it ran as the person. etiudaRemoveTree removes the folder (this reader holds no links; 16q's replay does). Like the
     walk's replay it cannot show NSIS's string handling, Windows' locks or attributes; the spare-machine check covers those.
     For 16v it also reads w.defs for ${NAME}, a registry in memory (w.registry, "ROOT\\key" to its values), the run's
     parameters (w.params) for ${GetParameters} and ${GetOptions}, the error flag, Exec, recorded with exec: true, and a Call
     w.calls answers over the stack. */
  const runLL = (text, w) => {
    const fsys = { dirs: new Set(w.dirs || []), files: new Set(w.files || []) };
    const V = Object.assign({}, w.V), locks = Object.assign({}, w.locks || {}), out = { exec: [], runs: [], drops: [], level: null, quit: false, V, fsys };
    const reg = w.registry || {}, defs = w.defs || {};
    let errors = false;
    const keyOf = (root, k) => root + "\\" + val(k);
    const lines = code(text).split("\n").map(l => l.trim()).filter(Boolean);
    const val = s => String(s).replace(/^"([\s\S]*)"$|^`([\s\S]*)`$/, (m, a, b) => (a !== undefined ? a : b))
      .replace(/\$\{APP_EXECUTABLE_FILENAME\}/g, "Etiuda.exe").replace(/\$\{APP_FILENAME\}/g, "Etiuda").replace(/\$\{INSTALL_REGISTRY_KEY\}/g, "KEY")
      .replace(/\$\{(\w+)\}/g, (m, d) => (d in defs ? defs[d] : m))
      .replace(/\$(INSTDIR|appExe|installMode|etiuda[A-Za-z]+|R[0-9]|[0-9])/g, m => { if (!(m in V)) throw new Error("undeclared " + m); return V[m]; });
    const norm = p => p.replace(/\\{2,}/g, "\\").replace(/\\+$/, "");
    const has = p => fsys.files.has(norm(p)) || fsys.dirs.has(norm(p));
    const exists = p => (/\\\*\.\*$/.test(p) ? fsys.dirs.has(norm(p.replace(/\\\*\.\*$/, ""))) : has(p));
    const under = (q, p) => q === p || q.startsWith(p + "\\");
    const rename = (a, b) => {
      a = norm(a); b = norm(b);
      if (locks[a] > 0) { locks[a]--; return false; }
      if (!has(a) || has(b)) return false;
      for (const set of [fsys.files, fsys.dirs]) [...set].filter(q => under(q, a)).forEach(q => { set.delete(q); set.add(b + q.slice(a.length)); });
      return true;
    };
    const test = c => {
      if (c[0] === "${FileExists}") return exists(val(c[1]));
      if (c[0] === "${Silent}") return !!w.silent;
      if (c[0] === "${UAC_IsInnerInstance}") return !!w.inner;
      if (c[0] === "${UAC_IsAdmin}") return !!w.admin;
      if (c[0] === "${Errors}") return errors;
      if (c[1] === "==" || c[1] === "!=") return (val(c[0]).toLowerCase() === val(c[2]).toLowerCase()) === (c[1] === "==");
      throw new Error("the reader does not know the test " + c.join(" "));
    };
    const frames = [], stack = [];
    let asUser = 0, steps = 0;
    for (let k = 0; k < lines.length; k++) {
      if (++steps > 20000) throw new Error("runaway");
      const l = lines[k];
      if (l === "@asuser+") { asUser++; continue; }
      if (l === "@asuser-") { asUser--; continue; }
      const t = l.match(/"[^"]*"|`[^`]*`|\S+/g) || [], op = t[0], on = frames.every(f => f.v);
      if (op === "${If}" || op === "${IfNot}") { frames.push({ v: on && (test(t.slice(1)) === (op === "${If}")), on }); continue; }
      if (op === "${AndIf}" || op === "${AndIfNot}") { const f = frames[frames.length - 1]; f.v = f.v && f.on && (test(t.slice(1)) === (op === "${AndIf}")); continue; }
      if (op === "${OrIf}") { const f = frames[frames.length - 1]; f.v = f.on && (f.v || test(t.slice(1))); continue; }
      if (op === "${Else}" || op === "!else") { const f = frames[frames.length - 1]; f.v = f.on && !f.v; continue; }
      if (op === "${EndIf}" || op === "!endif") { frames.pop(); continue; }
      if (op === "!ifmacrodef") { frames.push({ v: t.slice(1).filter(x => x !== "&").every(x => (w.macros || []).includes(x)), on }); continue; }
      if (op === "!ifdef") { frames.push({ v: t.slice(1).filter(x => x !== "&").every(x => (w.defines || []).includes(x)), on }); continue; }
      if (!on) continue;
      if (op === "!insertmacro" && (w.expand || []).includes(t[1])) {
        if (!(w.macros || []).includes(t[1])) throw new Error("no macro " + t[1]);
        lines.splice(k + 1, 0, ...code(macro(w.nsh, t[1])).split("\n").map(x => x.trim()).filter(Boolean));
        continue;
      }
      if (op === "!insertmacro" && t[1] === "etiudaAsUser") {
        V.$R9 = "unreached";
        if (w.inner && w.outer) lines.splice(k + 1, 0, "@asuser+", ...code(macro(w.nsh, t[2])).split("\n").map(x => x.trim()).filter(Boolean), "@asuser-");
        continue;
      }
      if (op === "Push") stack.push(val(t[1]));
      else if (op === "Pop") V[t[1]] = stack.pop();
      else if (op === "StrCpy" && t.length === 3) V[t[1]] = val(t[2]);
      else if (op === "ReadRegStr" && val(t[3]) === "KEY" && t[4] === "InstallLocation") V[t[1]] = (w.reg || {})[t[2]] || "";
      else if (op === "ReadRegStr") { const v = (reg[keyOf(t[2], t[3])] || {})[val(t[4])]; errors = v === undefined; V[t[1]] = v === undefined ? "" : v; }
      else if (op === "WriteRegStr" || op === "WriteRegDWORD") { const k = keyOf(t[1], t[2]); reg[k] = Object.assign(reg[k] || {}, { [val(t[3])]: val(t[4]) }); }
      else if (op === "DeleteRegValue") { const k = keyOf(t[1], t[2]); if (reg[k]) delete reg[k][val(t[3])]; }
      else if (op === "DeleteRegKey") { const k = keyOf(t[1], t[2]); Object.keys(reg).filter(q => q === k || q.startsWith(k + "\\")).forEach(q => delete reg[q]); }
      else if (op === "${GetParameters}") V[t[1]] = w.params || "";
      else if (op === "${GetOptions}") {
        const o = val(t[2]).toLowerCase(), hit = val(t[1]).split(/\s+/).find(x => o.endsWith("=") ? x.toLowerCase().startsWith(o) : x.toLowerCase() === o);
        errors = hit === undefined; V[t[3]] = hit === undefined ? "" : hit.slice(o.length);
      }
      else if (op === "Call" && w.calls && w.calls[t[1]]) w.calls[t[1]](stack);
      else if (op === "ClearErrors") errors = false;
      else if (op === "Exec") { const c = val(t[t.length - 1]); out.runs.push({ cmd: c, asUser: asUser > 0, exec: true }); }
      else if (op === "!insertmacro" && t[1] === "etiudaTrimSlashes") V[t[2]] = V[t[2]].replace(/[\\/]+$/, "");
      else if (op === "!insertmacro" && t[1] === "etiudaRenameRetry") {
        let moved = false;
        for (let i = 0; i < 30 && !moved; i++) moved = rename(val(t[2]), val(t[3]));
        V.$0 = moved ? "moved" : "stuck";
      }
      else if (op === "Rename") rename(val(t[1]), val(t[2]));
      else if ((op === "RMDir" && t[1] === "/r") || (op === "!insertmacro" && t[1] === "etiudaRemoveTree")) {
        const p = norm(val(t[2])); for (const set of [fsys.files, fsys.dirs]) [...set].filter(q => under(q, p)).forEach(q => set.delete(q));
      }
      else if (op === "RMDir") { const p = norm(val(t[1])); if (fsys.dirs.has(p) && ![...fsys.files, ...fsys.dirs].some(q => q.startsWith(p + "\\"))) fsys.dirs.delete(p); }
      else if (op === "!insertmacro" && t[1] === "etiudaDropOld") out.drops.push({ dir: val(t[2]), asUser: asUser > 0 });
      else if (op === "nsExec::Exec") { const c = val(t[t.length - 1]); out.exec.push(c); out.runs.push({ cmd: c, asUser: asUser > 0 }); stack.push("0"); }
      else if (op === "SetErrorLevel") out.level = t[1];
      else if (op === "Quit") { out.quit = true; return out; }
      else if (op === "DetailPrint" || (op === "!insertmacro" && /^etiuda(FailBox|FailLog|ProbeMake)$/.test(t[1]))) { /* nothing shown here */ }
      else throw new Error("the reader does not know " + l);
    }
    return out;
  };
  const withApp = d => ({ dirs: [d, d + "\\resources"], files: [d + "\\Etiuda.exe", d + "\\resources\\app.asar"] });
  const join = (...ws) => ({ dirs: [].concat(...ws.map(x => x.dirs || [])), files: [].concat(...ws.map(x => x.files || [])) });
  const holds = (r, d) => r.fsys.files.has(d + "\\Etiuda.exe") && r.fsys.files.has(d + "\\resources\\app.asar");

  /* 16m. An older copy left aside goes back by the program's presence, with the swap's retry, and is never removed while it is
     the only copy (the review of 5bff2b4d, 4; repair 4): at 9cb2a8ff the move back ran only where the folder
     was wholly absent, once, and the copy aside was then removed whatever had happened. Removed only once the folder holds the
     program: a run cut short after its swap, before the copy aside went, leaves both, and that copy aside is the older one. */
  const asideSeg = nsh => {
    const b = code(macro(nsh, "etiudaStageBegin")), from = at(b, "SetOutPath $PLUGINSDIR");
    /* Ends before the refusal of a folder that is not ours, which installer-mends im1e holds. */
    const refusal = at(b, "${If} ${FileExists} \"$etiudaBase\\*.*\"");
    const to2 = refusal > -1 ? refusal : at(b, "!insertmacro etiudaRemoveTree \"$etiudaStage\"");
    return from > -1 && to2 > from ? b.slice(from + "SetOutPath $PLUGINSDIR".length, to2) : "";
  };
  const restoresAside = nsh => {
    const seg = asideSeg(nsh);
    if (!seg) return false;
    const V = { $etiudaBase: "B", $etiudaAside: "A", $etiudaStage: "S", $0: "x" };
    let r;
    try {
      r = {
        cutShort: runLL(seg, Object.assign({ V }, withApp("A"))),
        emptyLeft: runLL(seg, Object.assign({ V }, join(withApp("A"), { dirs: ["B"] }))),
        strayLeft: runLL(seg, Object.assign({ V }, join(withApp("A"), { dirs: ["B"], files: ["B\\stray.log"] }))),
        stuck: runLL(seg, Object.assign({ V, locks: { A: 1000 } }, withApp("A"))),
        briefLock: runLL(seg, Object.assign({ V, locks: { A: 3 } }, withApp("A"))),
        both: runLL(seg, Object.assign({ V }, join(withApp("A"), withApp("B")))),
        none: runLL(seg, Object.assign({ V }, withApp("B"))),
      };
    } catch (e) { return false; }
    const goesOn = x => !x.quit, refused = x => x.quit && x.level === "1618";
    return goesOn(r.cutShort) && holds(r.cutShort, "B") && !r.cutShort.fsys.dirs.has("A")
      && goesOn(r.emptyLeft) && holds(r.emptyLeft, "B")
      && refused(r.strayLeft) && holds(r.strayLeft, "A") && r.strayLeft.fsys.files.has("B\\stray.log")
      && refused(r.stuck) && holds(r.stuck, "A")
      && goesOn(r.briefLock) && holds(r.briefLock, "B")
      /* Was: the copy aside was removed here once the folder held the program. Now it stays for the swap, which drops it by its own
         list (installer-mends im1c, im1d). */
      && goesOn(r.both) && holds(r.both, "B") && r.both.fsys.dirs.has("A")
      && goesOn(r.none) && holds(r.none, "B");
  };
  ok(restoresAside(NSH), "16m an older copy aside with no program in the folder goes back with the swap's retry, into the folder only where"
    + " it is gone or empty; one that cannot go back (a file left in the folder, a lasting lock) ends the run 1618 with the copy aside as it"
    + " was; it is removed only where the folder holds the program");
  const asideAt9cb = "\n  ${IfNot} ${FileExists} \"$etiudaBase\\*.*\"\n  ${AndIf} ${FileExists} \"$etiudaAside\\${APP_EXECUTABLE_FILENAME}\"\n"
    + "    Rename \"$etiudaAside\" \"$etiudaBase\"\n  ${EndIf}";
  ok(!restoresAside(NSH.replace(/\n  \$\{If\} \$\{FileExists\} "\$etiudaAside\\\$\{APP_EXECUTABLE_FILENAME\}"\n[\s\S]*?(?=\n  # AN INSTALL NEVER REMOVES)/, () => asideAt9cb)),
    "16m control: 9cb2a8ff's lines put back, the move back only into a folder wholly absent and the copy aside then removed regardless, reads red");
  ok(!restoresAside(NSH.replace("      !insertmacro etiudaRenameRetry \"$etiudaAside\" \"$etiudaBase\"\n", "      Rename \"$etiudaAside\" \"$etiudaBase\"\n")),
    "16m control: one plain Rename in place of the retry, a brief lock then ending the run, reads red");
  ok(!restoresAside(NSH.replace(/\n  \$\{If\} \$\{FileExists\} "\$etiudaAside\\\$\{APP_EXECUTABLE_FILENAME\}"\n  \$\{AndIfNot\} \$\{FileExists\} "\$etiudaBase\\\$\{APP_EXECUTABLE_FILENAME\}"\n    (?:!insertmacro etiudaFailLog [^\n]*\n    )?DetailPrint[\s\S]*?\n    Quit\n  \$\{EndIf\}/, "")),
    "16m control: the refusal taken out, the only copy then removed with the copy aside, reads red");

  /* 16n. The running desk is asked to close through a copy of the program the run can reach, and no program a non-administrator
     may write runs elevated (the review 3, repair 3; the test architect's hold on it, repair 3b). At 9cb2a8ff only
     "$INSTDIR\<app>.exe" was asked, which an install into another folder, or all-users over a per-user copy, does not have yet,
     so taskkill without /F only hid the desk to the tray and the run ended 1618. f4cc93fb read HKCU's InstallLocation and ran that
     program in the elevated instance, board 995's class. Now the inner instance of an all-users install asks as the person, from
     the unelevated instance (etiudaAsUser): $INSTDIR's program, else the one that person's HKCU names, read there, else the
     staged one; unreached, nothing is asked. Any other run asks $INSTDIR's program, else the staged one, never HKCU's. The
     uninstaller, and a script that has not read UAC.nsh, ask $INSTDIR's alone. Studio's cut carries etiudaAskClose, the stage's
     names and the hand-off (shell/installer.nsh, STUDIO'S CUT), so its installer and uninstaller are the cases that carry them.
     WAS: an installer started elevated, and the uninstaller with administrator rights, asked through $INSTDIR's program, which a
     standard account could have replaced in a folder it may change (the hosted leg elevated-writable). NOW: either starts no
     program, and the taskkill after it closes the copy by its process; a script without UAC.nsh, or without the stage's names, is unchanged. */
  const closeSeg = nsh => {
    const m = code(macro(nsh, "customCheckAppRunning"));
    const own = at(m, "/FI \"USERNAME eq %USERNAME%\" /FI \"IMAGENAME eq");
    const from = own < 0 ? -1 : m.indexOf("${If} ${FileExists} \"$INSTDIR\\${APP_EXECUTABLE_FILENAME}\"", own);
    /* WAS: /C "$SYSDIR\taskkill.exe". NOW: /C ""$SYSDIR\taskkill.exe" ...", the pair cmd.exe takes away (installer-mends im8). */
    const to2 = m.indexOf("nsExec::Exec `\"$SYSDIR\\cmd.exe\" /C \"\"$SYSDIR\\taskkill.exe\"", from);
    return from > -1 && to2 > from ? m.slice(from, to2) : "";
  };
  const closesThrough = nsh => {
    const seg = closeSeg(nsh);
    if (!seg) return false;
    /* The desk's build and Studio's alike: both carry these macros and defines. */
    const desk = ["etiudaAskClose", "_UAC_IsInnerInstance", "etiudaStageBegin", "etiudaAsUser"], expand = ["etiudaAskClose"];
    const deskDefs = ["ETIUDA_ASIDE_SUFFIX", "UAC_IsAdmin"];
    const V = { $INSTDIR: "N", $R4: "", $R8: "", $R9: "msg", $etiudaStage: "N.setup-staging", $0: "" };
    const plainV = { $INSTDIR: "N", $R4: "", $R8: "", $R9: "msg", $0: "" };
    const stage = withApp("N.setup-staging");
    /* Each program asked, as "path" or "path (as the person)", its doubled backslashes read as Windows reads them. */
    const asked = r => r.runs.map(x => ((/^"([^"]*)" --update-close$/.exec(x.cmd) || [])[1] || "?").replace(/\\{2,}/g, "\\") + (x.asUser ? " (as the person)" : "")).join(" + ");
    const run = (o, fsw) => runLL(seg, Object.assign({ nsh, expand }, o, fsw));
    let r, kept;
    try {
      const inner = run({ V, macros: desk, inner: true, outer: true, reg: { HKCU: "U" } }, join(withApp("U"), stage));
      kept = inner.V.$R9 === "msg";
      r = {
        inPlace: asked(run({ V, macros: desk }, join(withApp("N"), stage))),
        moved: asked(run({ V, macros: desk, reg: { HKCU: "U" } }, join(withApp("U"), stage))),
        toAllUsers: asked(inner),
        innerInPlace: asked(run({ V, macros: desk, inner: true, outer: true, reg: { HKCU: "U" } }, join(withApp("N"), withApp("U"), stage))),
        innerStale: asked(run({ V, macros: desk, inner: true, outer: true, reg: { HKCU: "Gone" } }, stage)),
        unreached: asked(run({ V, macros: desk, inner: true, outer: false, reg: { HKCU: "U" } }, join(withApp("U"), stage))),
        emptyKey: asked(run({ V, macros: desk, inner: true, outer: true, reg: {} }, { files: ["\\Etiuda.exe"] })),
        noUac: asked(run({ V: plainV, macros: [] }, withApp("N"))),
        noUacMoved: asked(run({ V: plainV, macros: [], reg: { HKCU: "U" } }, withApp("U"))),
        elevated: asked(run({ V, macros: desk, defines: deskDefs, admin: true }, join(withApp("N"), stage))),
        elevatedMoved: asked(run({ V, macros: desk, defines: deskDefs, admin: true, reg: { HKCU: "U" } }, join(withApp("U"), stage))),
        innerAdmin: asked(run({ V, macros: desk, defines: deskDefs, admin: true, inner: true, outer: true, reg: { HKCU: "U" } }, join(withApp("N"), withApp("U"), stage))),
        uninstaller: asked(run({ V: plainV, macros: ["_UAC_IsAdmin"], defines: deskDefs }, withApp("N"))),
        uninstallerAdmin: asked(run({ V: plainV, macros: ["_UAC_IsAdmin"], defines: deskDefs, admin: true }, withApp("N"))),
        noStageAdmin: asked(run({ V: plainV, macros: ["_UAC_IsAdmin"], defines: ["UAC_IsAdmin"], admin: true }, withApp("N"))),
      };
    } catch (e) { return false; }
    return kept && r.inPlace === "N\\Etiuda.exe" && r.moved === "N.setup-staging\\Etiuda.exe"
      && r.toAllUsers === "U\\Etiuda.exe (as the person)" && r.innerInPlace === "N\\Etiuda.exe (as the person)"
      && r.innerStale === "N.setup-staging\\Etiuda.exe (as the person)" && r.unreached === "" && r.emptyKey === ""
      && r.noUac === "N\\Etiuda.exe" && r.noUacMoved === ""
      && r.elevated === "" && r.elevatedMoved === "" && r.innerAdmin === "N\\Etiuda.exe (as the person)"
      && r.uninstaller === "N\\Etiuda.exe" && r.uninstallerAdmin === "" && r.noStageAdmin === "N\\Etiuda.exe";
  };
  ok(closesThrough(NSH), "16n --update-close goes, in the inner instance of an all-users install, from the unelevated one as the person"
    + " ($INSTDIR's program, else the one that person's HKCU names, else the staged one; nothing where it cannot be reached); in any other"
    + " run through $INSTDIR's program, else the staged one, never HKCU's; the uninstaller, and a script without UAC.nsh, through"
    + " $INSTDIR's alone; an installer started elevated, and the uninstaller with administrator rights, Studio's as the desk's, through none");
  ok(!closesThrough(NSH.replace("  ${Else}\n    ${IfNot} ${UAC_IsAdmin}\n      ${If} $R4 == \"instdir\"", "  ${Else}\n    ${IfNot} 1 = 0\n      ${If} $R4 == \"instdir\"")),
    "16n control: an installer started elevated asking through $INSTDIR's program again, as the hosted leg elevated-writable found, reads red");
  ok(!closesThrough(NSH.replace("            ${If} ${UAC_IsAdmin}\n              StrCpy $R4 \"\"\n", "            ${If} 1 = 0\n              StrCpy $R4 \"\"\n")),
    "16n control: the uninstaller with administrator rights asking through $INSTDIR's program again reads red");
  ok(!closesThrough(NSH.replace("    !insertmacro etiudaAsUser etiudaAskCloseRun\n", "    !insertmacro etiudaAskCloseRun\n")),
    "16n control: the HKCU program run in the elevated instance, as f4cc93fb did (board 995's class), reads red");
  ok(!closesThrough(NSH.replace("        !ifmacrodef etiudaAskClose & _UAC_IsInnerInstance\n          !insertmacro etiudaAskClose\n        !else\n", "        !insertmacro etiudaAskClose\n        !ifmacrodef etiudaAskClose_none\n")),
    "16n control: the installer's macro inserted unguarded, where the uninstaller does not define it and makensis refuses, reads red");
  ok(!closesThrough(NSH.replace("    ${If} $R9 != \"\"\n    ${AndIf} ${FileExists} \"$R9\\${APP_EXECUTABLE_FILENAME}\"", "    ${If} ${FileExists} \"$R9\\${APP_EXECUTABLE_FILENAME}\"")),
    "16n control: an empty InstallLocation taken as a folder, the program at the drive's root asked, reads red");
  ok(!closesThrough(NSH.replace(/(!macro etiudaAskClose\n  \$\{If\} \$\{UAC_IsInnerInstance\}\n)    Push \$R9\n([\s\S]*?)    Pop \$R9\n/, "$1$2")),
    "16n control: the close check's Retry text in $R9 left overwritten by the person's side, reads red");
  /* 16o. An interactive Update goes back into the registered folder that instFilesPre nested (the review 6; repair 6):
     electron-builder's instFilesPre appends "\<name>" to a folder whose path lacks it, so an Update over "/D=C:\DeskApp" staged and
     swapped into C:\DeskApp\Etiuda, inside the older copy, which stayed whole. Where $INSTDIR is the registered folder plus the
     name, holds no program, and the registered folder does, the install goes back there with $appExe, before the stage is named;
     a silent run, whose /D instFilesPre never touched, keeps its folder. */
  const nestSeg = nsh => {
    const b = code(macro(nsh, "etiudaStageBegin")), to2 = at(b, "StrCpy $etiudaBase $INSTDIR");
    return to2 > -1 ? b.slice(0, to2) : "";
  };
  const unnests = (nsh, s, a) => {
    const seg = nestSeg(nsh);
    const pre = (/\n\s*Function instFilesPre\n([\s\S]*?)\n\s*FunctionEnd/.exec(a) || [])[1] || "";
    const nests = /\$\{StrContains\} \$0 "\$\{APP_FILENAME\}" \$INSTDIR\n\s*\$\{If\} \$0 == ""\n\s*StrCpy \$INSTDIR "\$INSTDIR\\\$\{APP_FILENAME\}"/.test(pre)
      && /allowToChangeInstallationDirectory\s*:\s*true/.test(cfgText);
    const order = at(s, "StrCpy $appExe \"$INSTDIR\\${APP_EXECUTABLE_FILENAME}\"") > -1
      && at(s, "StrCpy $appExe \"$INSTDIR\\${APP_EXECUTABLE_FILENAME}\"") < at(s, "!insertmacro etiudaStageBegin");
    if (!seg || !nests || !order) return false;
    const V = { $INSTDIR: "D\\Etiuda", $appExe: "D\\Etiuda\\Etiuda.exe", $0: "x" };
    const run = (o, fsw) => runLL(seg, Object.assign({ V }, o, fsw));
    let r;
    try {
      r = {
        nested: run({ reg: { SHELL_CONTEXT: "D\\" } }, join(withApp("D"), { dirs: ["D\\Etiuda"] })),
        silent: run({ silent: true, reg: { SHELL_CONTEXT: "D" } }, withApp("D")),
        realThere: run({ reg: { SHELL_CONTEXT: "D" } }, join(withApp("D"), withApp("D\\Etiuda"))),
        noProgram: run({ reg: { SHELL_CONTEXT: "D" } }, { dirs: ["D"] }),
        other: run({ reg: { SHELL_CONTEXT: "E" } }, withApp("E")),
      };
    } catch (e) { return false; }
    const kept = x => x.V.$INSTDIR === "D\\Etiuda" && x.V.$appExe === "D\\Etiuda\\Etiuda.exe" && !x.quit;
    return r.nested.V.$INSTDIR === "D" && r.nested.V.$appExe === "D\\Etiuda.exe" && !r.nested.quit
      && kept(r.silent) && kept(r.realThere) && kept(r.noProgram) && kept(r.other);
  };
  ok(unnests(NSH, S, A), "16o an interactive Update that instFilesPre nested into <registered folder>\\Etiuda installs into the registered folder,"
    + " $appExe with it, where that folder holds the program and the nested one does not; a silent /D, a real copy in the nested folder,"
    + " or a registered folder without the program keeps $INSTDIR");
  ok(!unnests(NSH.replace("      StrCpy $appExe \"$INSTDIR\\${APP_EXECUTABLE_FILENAME}\"\n", ""), S, A),
    "16o control: $INSTDIR moved back and $appExe left on the nested path (the shortcuts' and DisplayIcon's target) reads red");
  ok(!unnests(NSH.replace("  ${IfNot} ${Silent}\n    ReadRegStr $0 SHELL_CONTEXT", "  ${If} 1 == 1\n    ReadRegStr $0 SHELL_CONTEXT"), S, A),
    "16o control: a silent /D, the deployment tool's own choice, moved too reads red");
  ok(!unnests(NSH.replace("    ${AndIfNot} ${FileExists} \"$INSTDIR\\${APP_EXECUTABLE_FILENAME}\"\n", ""), S, A),
    "16o control: a real copy in the nested folder taken over reads red");
  /* The silent nested /D is left as it is: the silent run has no log (README, There is no
     installer log), so IT is told in Installing silently that the old copy stays, and nothing is built to say it at run time. */
  const toldNested = d => /names a folder inside or above the registered one keeps the old copy there,\s+no longer registered, to be removed by hand\./.test(d);
  ok(toldNested(doc), "16o README's Installing silently says a deployment tool naming a folder inside or above the registered one keeps the old copy there, unregistered");
  ok(!toldNested(doc.replace("keeps the old copy there", "moves the old copy")), "16o control: the sentence gone or changed reads red");

  /* 16p. A copy cut short is taken back by the staged names (the review 8; repair 8): into a folder holding other files and no
     program, etiudaSwap copies rather than renames, and at 9cb2a8ff a failed copy left the half-written app there. The walk
     etiudaDropOld uses, its list the stage, deletes each staged name in the folder and each folder of the stage's once empty, before
     the stage is taken back; the folder is never set aside (the review's own remedy), since removing the aside would take a person's
     files with it. Replayed with the walk's own interpreter (16i), the person's files planted beside a half copy. */
  const takesBack = nsh => {
    const m = code(macro(nsh, "etiudaSwap"));
    const blk = /CopyFiles \/SILENT "\$etiudaStage\\\*\.\*" "\$etiudaBase"\n\s*\$\{If\} \$\{Errors\}\n([\s\S]*?)\n\s*!insertmacro etiudaStageAbort\n\s*SetErrorLevel 1618\n\s*Quit\n/.exec(m);
    const asideOnce = (m.match(/etiudaRenameRetry "\$etiudaBase" "\$etiudaAside"/g) || []).length === 1
      && /\$\{If\} \$\{FileExists\} "\$etiudaBase\\\$\{APP_EXECUTABLE_FILENAME\}"\n\s*!insertmacro etiudaRenameRetry "\$etiudaBase" "\$etiudaAside"/.test(m);
    if (!blk || !asideOnce) return false;
    const fsys = {
      dirs: new Set(["S", "S\\resources", "S\\locales", "N", "N\\resources", "N\\locales", "N\\notes"]),
      files: new Set(["S\\Etiuda.exe", "S\\Uninstall Etiuda.exe", "S\\resources\\app.asar", "S\\locales\\pl.pak",
        "N\\Etiuda.exe", "N\\resources\\app.asar", "N\\locales\\pl.pak", "N\\resources\\mine.txt", "N\\deploy.log", "N\\notes\\mine.txt"]),
    };
    let r;
    try { r = replayDrop(nsh, fsys, new Set(), blk[1]); } catch (e) { return false; }
    if (!r) return false;
    const left = [...r.files].filter(f => f.startsWith("N\\")).sort();
    return JSON.stringify(left) === JSON.stringify(["N\\deploy.log", "N\\notes\\mine.txt", "N\\resources\\mine.txt"])
      && r.dirs.has("N") && r.dirs.has("N\\notes") && r.dirs.has("N\\resources") && !r.dirs.has("N\\locales")
      && [...r.files].filter(f => f.startsWith("S\\")).length === 4;
  };
  ok(takesBack(NSH), "16p a copy into a folder holding no program that fails is taken back by the staged names before the stage goes: the"
    + " person's files there stay, the half-copied program goes, and such a folder is never set aside");
  ok(!takesBack(NSH.replace(/(      DetailPrint `Cannot copy the staged files into "\$etiudaBase"[^\n]*\n)[\s\S]*?(\n      !insertmacro etiudaStageAbort\n)/, "$1$2")),
    "16p control: the failed copy left half-written, as at 9cb2a8ff, reads red");
  ok(!takesBack(NSH.replace("      StrCpy $etiudaDropList $etiudaStage\n", "      StrCpy $etiudaDropList $etiudaBase\n")),
    "16p control: the folder's own listing taken as the list, the person's files deleted, reads red");
  ok(!takesBack(NSH.replace("  ${If} ${FileExists} \"$etiudaBase\\${APP_EXECUTABLE_FILENAME}\"\n    !insertmacro etiudaRenameRetry \"$etiudaBase\" \"$etiudaAside\"",
    "  ${If} ${FileExists} \"$etiudaBase\\*.*\"\n    !insertmacro etiudaRenameRetry \"$etiudaBase\" \"$etiudaAside\"")),
    "16p control: any folder with files set aside, a person's files then removed with the aside, reads red");
  /* 16r. Nothing may Quit between the swap and the registration (repair 1, on the review 1): the old folder is
     gone by then, so a Quit there leaves new files nobody registered. Read from the patched install section: every line from
     the swap to registryAddInstallInfo, every macro and function they reach expanded in turn (from this file and the templates,
     a !ifmacrodef followed by what this file defines, a macro's parameters put in), must hold no Quit or Abort. Two places in
     reach would Quit as electron-builder wrote them and are read as this build compiles them: handleUninstallResult, whose
     SHELL_CONTEXT and HKEY_CURRENT_USER branches Return through customUnInstallCheck and customUnInstallCheckCurrentUser before
     its Quit (installUtil.nsh), and etiudaSwap itself, whose every Quit comes before the swap is made. The uninstaller the
     registration names is written into the stage by installApplicationFiles' last line, and the stage is not swapped without it
     (16a, 16c). Read on the merge with 995's etiudaOldUserCopy: it holds already, so the leg reads red only under its controls. */
  const TPL = {};
  try {
    const lab2 = fs.mkdtempSync(path.join(osx.tmpdir(), "etiuda-nsis-quit-"));
    const to2 = path.dirname(patchTool.getPaths(lab2).multiUserUi);
    copyPristine(to2);
    patchTool.applyNsisPatches(lab2);
    const walk = (d, rel) => fs.readdirSync(d, { withFileTypes: true }).forEach(e => {
      const r = rel ? rel + "/" + e.name : e.name;
      if (e.isDirectory()) return walk(path.join(d, e.name), r);
      if (/\.(nsh|nsi)$/i.test(e.name)) TPL[r] = fs.readFileSync(path.join(d, e.name), "utf8").replace(/\r\n/g, "\n");
    });
    walk(to2, "");
    fs.rmSync(lab2, { recursive: true, force: true });
  } catch (e) { /* an empty TPL reads red below */ }
  const noQuitAfterSwap = (nsh, tpl) => {
    const sec = tpl["installSection.nsh"] || "", from = at(sec, "  !insertmacro etiudaSwap\n"), to3 = at(sec, "!insertmacro registryAddInstallInfo");
    if (from < 0 || to3 < from) return { ok: false, why: "no region" };
    const texts = [nsh].concat(Object.keys(tpl).filter(f => !/^(portable\.nsi|oneClick\.nsh)$/.test(f)).map(f => tpl[f]));
    const defs = new Set(texts.flatMap(t => (t.match(/^[ \t]*!macro[ \t]+\w+/gm) || []).map(l => l.trim().split(/\s+/)[1])));
    const nshMacros = new Set((nsh.match(/^[ \t]*!macro[ \t]+\w+/gm) || []).map(l => l.trim().split(/\s+/)[1]));
    const findMacro = name => {
      for (const t of texts) {
        const m = new RegExp("\\n[ \\t]*!macro " + name + "((?:[ \\t]+\\w+)*)[ \\t]*\\n([\\s\\S]*?)\\n[ \\t]*!macroend").exec("\n" + t);
        if (m) return { params: m[1].trim() ? m[1].trim().split(/\s+/) : [], body: m[2] };
      }
      return null;
    };
    const findFn = name => {
      for (const t of texts) { const m = new RegExp("\\nFunction " + name + "\\n([\\s\\S]*?)\\nFunctionEnd").exec("\n" + t); if (m) return m[1]; }
      return null;
    };
    /* Lines a !ifmacrodef / !ifmacrondef this build answers leaves out; any other directive keeps both branches, the cautious read. */
    const live = body => {
      const out = [], st = [];
      for (const raw of String(body).split("\n")) {
        const l = raw.trim();
        if (!l || /^[#;]/.test(l)) continue;
        const m = /^!(ifmacrodef|ifmacrondef|ifdef|ifndef|if)\b\s*(\S*)/.exec(l);
        if (m) { st.push(m[1] === "ifmacrodef" ? defs.has(m[2]) : m[1] === "ifmacrondef" ? !defs.has(m[2]) : null); continue; }
        if (/^!else\b/.test(l)) { const v = st.pop(); st.push(v === null ? null : !v); continue; }
        if (/^!endif\b/.test(l)) { st.pop(); continue; }
        if (st.every(v => v !== false)) out.push(l);
      }
      return out;
    };
    const quits = [], unknown = [], seen = new Set();
    const handled = key => {
      const fn = findFn("handleUninstallResult") || "";
      const name = key === "SHELL_CONTEXT" ? "customUnInstallCheck" : "customUnInstallCheckCurrentUser";
      const shape = new RegExp("\"\\$rootKey_uninstallResult\" == \"" + key + "\"\\n\\s*!ifmacrodef " + name + "\\n\\s*!insertmacro " + name + "\\n\\s*Return\\n").test(fn);
      return shape && nshMacros.has(name) ? name : null;
    };
    const visit = (lines, depth, where) => {
      if (depth > 14) { unknown.push("too deep at " + where); return; }
      for (const l of lines) {
        if (/^(Quit|Abort)\b/i.test(l) || /\$\{\|\}\s*(Quit|Abort)\b/i.test(l)) quits.push(where + ": " + l);
        let m = /^!insertmacro\s+(\S+)\s*(.*)$/i.exec(l), name, args = [];
        const c = /^Call\s+(\S+)$/i.exec(l);
        if (m) { name = m[1]; args = (m[2].match(/"[^"]*"|`[^`]*`|\S+/g) || []); }
        if (!m && !c) continue;
        if (m && name === "handleUninstallResult") {
          const via = handled(args[0]);
          if (!via) { quits.push(where + ": handleUninstallResult " + args[0] + " reaches the template's Quit"); continue; }
          name = via; args = [];
        }
        const key = (c ? "fn:" + c[1] : name + " " + args.join(" "));
        if (seen.has(key)) continue;
        seen.add(key);
        if (c) {
          if (/^:/.test(c[1]) || c[1] === "handleUninstallResult") continue;
          const fb = findFn(c[1]);
          if (fb === null) { unknown.push(where + ": Call " + c[1]); continue; }
          visit(live(fb), depth + 1, c[1]);
          continue;
        }
        const mm = findMacro(name);
        if (!mm) { unknown.push(where + ": !insertmacro " + name); continue; }
        let body = mm.body;
        mm.params.forEach((p, k) => { body = body.split("${" + p + "}").join((args[k] || "").replace(/^"|"$/g, "")); });
        visit(live(body), depth + 1, name);
      }
    };
    visit(live(sec.slice(from + "  !insertmacro etiudaSwap\n".length, to3)), 0, "installSection.nsh");
    /* etiudaSwap: every Quit before its first post-swap line. */
    const sw = live(macro(nsh, "etiudaSwap")), post = sw.indexOf("ReadRegStr $0 SHELL_CONTEXT \"${INSTALL_REGISTRY_KEY}\" InstallLocation");
    const swapQuits = sw.map((l, i) => (/^Quit\b/.test(l) ? i : -1)).filter(i => i > -1);
    if (post < 0 || swapQuits.some(i => i > post)) quits.push("etiudaSwap: a Quit after the swap");
    visit(sw.slice(post), 0, "etiudaSwap after the swap");
    /* The uninstaller is in the stage before the swap: installApplicationFiles' last line, and the stage checked for it. */
    const iaf = live((findMacro("installApplicationFiles") || {}).body || "");
    const unStaged = iaf[iaf.length - 1] === "File \"/oname=${UNINSTALL_FILENAME}\" \"${UNINSTALLER_OUT_FILE}\""
      && /\$\{IfNot\} \$\{FileExists\} "\$etiudaStage\\\$\{UNINSTALL_FILENAME\}"/.test(code(macro(nsh, "etiudaStageEnd")));
    return { ok: quits.length === 0 && unknown.length === 0 && unStaged && seen.size > 0, quits, unknown, unStaged, reached: [...seen].map(k => k.split(" ")[0]) };
  };
  const nq = noQuitAfterSwap(NSH, TPL);
  ok(nq.ok, "16r nothing between the swap and the registration can Quit, every macro and function in reach followed, and the uninstaller"
    + " the registration names is staged and checked before the swap: " + JSON.stringify({ quits: nq.quits, unknown: nq.unknown, unStaged: nq.unStaged, reached: nq.reached }));
  ok(!noQuitAfterSwap(NSH.replace("!macro customUnInstallCheckCurrentUser\n", "!macro customUnInstallCheckCurrentUserGone\n"), TPL).ok,
    "16r control: this account's copy's failed uninstall left to the template's Quit, as the review read it, reads red");
  ok(!noQuitAfterSwap(NSH.replace("  StrCpy $R9 \"ran\"\n  ${If} ${Errors}\n", "  StrCpy $R9 \"ran\"\n  Quit\n  ${If} ${Errors}\n"), TPL).ok,
    "16r control: a Quit in what runs as the person after the swap (etiudaOldUserCopyRun) reads red");
  ok(!noQuitAfterSwap(NSH, Object.assign({}, TPL, { "include/installer.nsh": (TPL["include/installer.nsh"] || "").replace(/\n\s*File "\/oname=\$\{UNINSTALL_FILENAME\}" "\$\{UNINSTALLER_OUT_FILE\}"/, "") })).ok,
    "16r control: the uninstaller no longer written by installApplicationFiles, so never staged, reads red");

  /* 16s. The older folder read from HKCU is emptied only as the person (on the open item
     of d30e0cbb): the walk's root check reads the folder itself, not a junction among the folders above it, and etiudaOldFolder
     compares strings, so with "U\j\Etiuda" registered in HKCU and j pointing at the new install's parent, an elevated drop
     deletes the fresh copy by its own names. Replayed in two steps: the reader follows etiudaDropAside and records each
     etiudaDropOld it reaches and on whose side (elevated, or as the person through etiudaAsUser, or an unelevated run, which is
     the person); the walk's replay then runs each drop with the person's rights, where the person cannot delete the
     administrator's new folder, or with an administrator's. HKLM's InstallLocation, written by an administrator, keeps its
     elevated drop. */
  const freshT = () => ({
    dirs: new Set(["T", "T\\Etiuda", "T\\Etiuda\\resources", "T\\Etiuda\\locales", "T\\Etiuda\\swiftshader", "U"]),
    files: new Set(["T\\Etiuda\\Etiuda.exe", "T\\Etiuda\\Uninstall Etiuda.exe", "T\\Etiuda\\resources\\app.asar", "T\\Etiuda\\locales\\pl.pak",
      "T\\Etiuda\\swiftshader\\vk.dll"]),
    links: new Map([["U\\j", "T"]]),
  });
  const plainU = () => ({
    dirs: new Set(["T", "T\\Etiuda", "T\\Etiuda\\resources", "U", "U\\Etiuda", "U\\Etiuda\\resources"]),
    files: new Set(["T\\Etiuda\\Etiuda.exe", "T\\Etiuda\\resources\\app.asar", "U\\Etiuda\\Etiuda.exe", "U\\Etiuda\\resources\\app.asar", "U\\Etiuda\\mine.txt"]),
    links: new Map(),
  });
  const freshWhole = r => ["T\\Etiuda\\Etiuda.exe", "T\\Etiuda\\resources\\app.asar"].every(f => r.files.has(f));
  const dropsAsPerson = nsh => {
    const body = macro(nsh, "etiudaDropAside");
    if (!body) return false;
    const V = { $etiudaAsideMade: "0", $etiudaAside: "A", $etiudaOldDir: "", $etiudaOldUserDir: "", $etiudaBase: "T\\Etiuda", $installMode: "all",
      $R7: "", $R8: "", $R9: "msg", $0: "" };
    const macros = ["etiudaAsUser", "etiudaDropOldRun", "etiudaDropOld", "etiudaRemoveTree"];
    /* Each drop the reader reaches, replayed: the person (as the person, or an unelevated run) cannot delete under T. */
    const replay = (w, tree) => {
      const r = runLL(body, Object.assign({ nsh, expand: [], macros }, w));
      const fsys = tree();
      for (const d of r.drops) {
        const person = d.asUser || !w.admin;
        const locked = new Set(person ? [...fsys.files].filter(f => f.startsWith("T\\")) : []);
        replayDrop(nsh, fsys, locked, undefined, { dir: d.dir, base: "T\\Etiuda" });
      }
      return { r, fsys };
    };
    let a, b, c, d, e, f;
    try {
      a = replay({ V: Object.assign({}, V, { $etiudaOldUserDir: "U\\j\\Etiuda" }), inner: true, outer: true, admin: true }, freshT);
      b = replay({ V: Object.assign({}, V, { $etiudaOldUserDir: "U\\j\\Etiuda" }), inner: true, outer: false, admin: true }, freshT);
      c = replay({ V: Object.assign({}, V, { $etiudaOldUserDir: "U\\j\\Etiuda" }), inner: false, admin: true }, freshT);
      d = replay({ V: Object.assign({}, V, { $etiudaOldUserDir: "U\\Etiuda" }), inner: true, outer: true, admin: true }, plainU);
      e = replay({ V: Object.assign({}, V, { $installMode: "CurrentUser", $etiudaOldDir: "U\\j\\Etiuda" }), admin: true }, freshT);
      f = replay({ V: Object.assign({}, V, { $installMode: "CurrentUser", $etiudaOldDir: "U\\Etiuda" }), admin: false }, plainU);
    } catch (x) { return false; }
    const userDrops = x => x.r.drops.filter(q => /^U\\/.test(q.dir));
    return [a, b, c, e].every(x => freshWhole(x.fsys))
      && userDrops(a).length === 1 && userDrops(a)[0].asUser && a.r.V.$R9 === "msg"
      && userDrops(b).length === 0 && userDrops(c).length === 0 && userDrops(e).length === 0
      && userDrops(d).length === 1 && userDrops(d)[0].asUser && !d.fsys.files.has("U\\Etiuda\\Etiuda.exe") && d.fsys.files.has("U\\Etiuda\\mine.txt") && freshWhole(d.fsys)
      && userDrops(f).length === 1 && !f.fsys.files.has("U\\Etiuda\\Etiuda.exe") && freshWhole(f.fsys);
  };
  ok(dropsAsPerson(NSH), "16s the older folder HKCU names is emptied only as the person: through the unelevated instance in an all-users"
    + " install (none reached, or started elevated, it is left), in a per-user install only by an unelevated run; a junction above it"
    + " pointing at the new install's parent leaves the fresh copy whole, and a plain older folder is still emptied of the program");
  ok(!dropsAsPerson(NSH.replace(/(\n  \$\{If\} \$installMode == "all"\n[\s\S]*?)\n    \$\{If\} \$etiudaOldUserDir != ""\n[\s\S]*?\n    \$\{EndIf\}\n(  \$\{Else\}\n)/, "$1\n    !insertmacro etiudaDropOld $etiudaOldUserDir\n$2")),
    "16s control: the per-user copy's folder emptied elevated, as at d30e0cbb, the fresh copy deleted through the junction, reads red");
  ok(!dropsAsPerson(NSH.replace(/(  \$\{Else\}\n)    \$\{IfNot\} \$\{UAC_IsAdmin\}\n      (!insertmacro etiudaDropOld \$etiudaOldDir\n)    \$\{EndIf\}\n/, "$1    $2")),
    "16s control: a per-user install started elevated emptying HKCU's folder reads red");

  /* 16t. Statically: etiudaDropOld is inserted three times and no more: over HKLM's folder in an all-users install, over HKCU's in
     a per-user one under ${IfNot} ${UAC_IsAdmin}, and in etiudaDropOldRun, which is inserted only as etiudaAsUser's RUN; the
     per-user copy's folder ($etiudaOldUserDir) reaches it only through that run. */
  const dropReachedAsPerson = nsh => {
    const inserts = (String(nsh).match(/!insertmacro etiudaDropOld\b[^\n]*/g) || []).map(s => s.trim());
    const a = code(macro(nsh, "etiudaDropAside")), run = code(macro(nsh, "etiudaDropOldRun"));
    const runVia = (String(nsh).match(/!insertmacro etiudaDropOldRun\b[^\n]*/g) || []).length === 0
      && (String(nsh).match(/!insertmacro etiudaAsUser etiudaDropOldRun\n/g) || []).length === 1;
    const allBranch = /\$\{If\} \$installMode == "all"\n\s*!insertmacro etiudaDropOld \$etiudaOldDir\n/.test(a);
    const userVia = /\$\{If\} \$etiudaOldUserDir != ""\n\s*\$\{AndIf\} \$\{UAC_IsInnerInstance\}\n[\s\S]*?StrCpy \$R8 \$etiudaOldUserDir\n[\s\S]*?!insertmacro etiudaAsUser etiudaDropOldRun\n/.test(a);
    const perUser = /\$\{Else\}\n\s*\$\{IfNot\} \$\{UAC_IsAdmin\}\n\s*!insertmacro etiudaDropOld \$etiudaOldDir\n\s*\$\{EndIf\}\n\s*\$\{EndIf\}/.test(a);
    const inRun = /StrCpy \$etiudaBase \$R7\n\s*!insertmacro etiudaDropOld \$R8\n/.test(run);
    return JSON.stringify(inserts.sort()) === JSON.stringify(["!insertmacro etiudaDropOld $R8", "!insertmacro etiudaDropOld $etiudaOldDir", "!insertmacro etiudaDropOld $etiudaOldDir"])
      && runVia && allBranch && userVia && perUser && inRun && !/etiudaDropOld \$etiudaOldUserDir/.test(nsh);
  };
  ok(dropReachedAsPerson(NSH), "16t etiudaDropOld runs over HKCU's folder only as the person: in etiudaDropOldRun, inserted only as"
    + " etiudaAsUser's RUN, or in a per-user install under ${IfNot} ${UAC_IsAdmin}; HKLM's keeps its elevated drop");
  ok(!dropReachedAsPerson(NSH.replace("      !insertmacro etiudaAsUser etiudaDropOldRun\n", "      !insertmacro etiudaDropOldRun\n")),
    "16t control: the run inserted straight into the elevated instance reads red");

  /* 16u. No plug-in command where this file is read (the swap's fold red under NSIS 3.12, board 996): electron-builder writes
     its !addplugindir after the custom include, and makensis 3.12 refuses every System::Call after one was compiled before
     that line ("Plugin command System::Call conflicts with a plugin in another directory!"; 3.04 let it pass). etiudaDropOldFiles
     carried one at file level from repair 10; it now compiles from customHeader. Held as text over this file and the turning
     include: every plug-in call sits inside a !macro body, inserted where electron-builder inserts the hooks. */
  const pluginAtFileLevel = texts => {
    const out = [];
    for (const [name, text] of texts) {
      let depth = 0;
      String(text).split("\n").forEach((raw, i) => {
        const l = raw.trim();
        if (/^!macro\s/.test(l)) depth++;
        else if (/^!macroend\b/.test(l)) depth--;
        else if (depth === 0 && !/^[#;]/.test(l) && /^\S*\w+::\w+/.test(l.replace(/^\$\{\w+\}\s*/, ""))) out.push(name + ":" + (i + 1) + " " + l.slice(0, 60));
      });
    }
    return out;
  };
  let TURN = "";
  try { TURN = fs.readFileSync(path.join(ROOT, "shell", "installer", "turning.nsh"), "utf8").replace(/\r\n/g, "\n"); } catch (e) { TURN = ""; }
  const pf = pluginAtFileLevel([["shell/installer.nsh", NSH], ["shell/installer/turning.nsh", TURN]]);
  ok(pf.length === 0 && /!insertmacro etiudaDropOldFilesFunction/.test(macro(NSH, "customHeader")),
    "16u no plug-in command is compiled where shell/installer.nsh is read, before electron-builder's !addplugindir (makensis 3.12"
    + " refuses every later one); etiudaDropOldFiles compiles from customHeader: " + JSON.stringify(pf));
  ok(pluginAtFileLevel([["shell/installer.nsh", NSH.replace("!macro etiudaDropOldFilesFunction\n", "!macro etiudaDropOldFilesFunction\n!macroend\n")]]).length > 0,
    "16u control: the walk's function back at file level, as at 67c264e6, reads red");

  /* 16v. Another account's per-user copy meets the all-users install at its next sign-in: the install leaves an Active Setup
     component under HKLM (etiudaHandoffSet), which Windows runs once per account and build, as that account, before its desktop
     starts. Its command is this build's uninstaller with /S and the hand-off switch: un.onInit calls un.checkAppRunning when silent,
     before initMultiUser could ask to elevate, and customCheckAppRunning's first act there runs that account's own per-user
     uninstaller (HKCU's entry, /currentuser /S /KEEP_APP_DATA) and quits 0. The all-users uninstall removes the component.
     Played here: the install, the sign-in as Windows reads the component, and the uninstall, over a registry in memory. */
  const handsOff = (nsh, un) => {
    const defOf = n => (new RegExp("\\n!define " + n + " \"([^\"\\n]*)\"").exec("\n" + nsh) || [])[1];
    const defs = { APP_ID: "app.id", PRODUCT_NAME: "Etiuda", UNINSTALL_FILENAME: "Uninstall Etiuda.exe", UNINSTALL_REGISTRY_KEY: "UNKEY", VERSION: "2.0.0",
      ETIUDA_HANDOFF_VERSION: "2026,11213,10455,107" };
    for (const n of ["ETIUDA_HANDOFF_KEY", "ETIUDA_HANDOFF_SWITCH"]) {
      const d = defOf(n);
      if (!d) return { ok: false, missing: n };
      defs[n] = d.replace(/\$\{(\w+)\}/g, (m, x) => (x in defs ? defs[x] : m));
    }
    const stamped = /\n!define \/date ETIUDA_HANDOFF_VERSION "[^"\n]+"\n/.test(nsh);
    const KEY = "HKLM\\" + defs.ETIUDA_HANDOFF_KEY, RUNONCE = "HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\RunOnce";
    const inst = code(macro(nsh, "customInstall"));
    const set = /\n\s*!ifmacrodef etiudaHandoffSet\n\s*!insertmacro etiudaHandoffSet\n\s*!endif/.test("\n" + inst);
    /* The uninstaller: silent with /S, and un.checkAppRunning called while silent before initMultiUser (electron-builder's own). */
    const ui = (/\nFunction un\.onInit\n([\s\S]*?)\nFunctionEnd/.exec("\n" + un) || [])[1] || "";
    const order = /\$\{GetOptions\} \$R0 "\/S" \$R1\n\s*\$\{IfNot\} \$\{Errors\}\n\s*SetSilent silent/.test(ui)
      && /\$\{If\} \$\{Silent\}\n\s*call un\.checkAppRunning/.test(ui) && at(ui, "call un.checkAppRunning") < at(ui, "!insertmacro initMultiUser");
    const check = code(macro(nsh, "customCheckAppRunning")).split("\n").map(l => l.trim()).filter(Boolean);
    /* After the six registers are kept, before anything is read or run. */
    const first = check.slice(0, 9).join("\n") === "Push $R5\nPush $R6\nPush $R7\nPush $R8\nPush $R9\nPush $R4\n"
      + "!ifdef BUILD_UNINSTALLER & ETIUDA_HANDOFF_SWITCH\n!insertmacro etiudaHandoffRun\n!endif";
    /* un.etiudaVersionNewer as installer-mends im17 holds it: "newer" where the per-user version is, by number part by part and a
       release over its own prerelease; anything unreadable reads older. */
    const parts = v => { const m = /^([0-9.]*)(-?)/.exec(String(v)); return { n: m[1].split(".").map(x => parseInt(x, 10) || 0), pre: m[2] === "-" }; };
    const newer = (a, b) => {
      const x = parts(a), y = parts(b);
      for (let i = 0; i < Math.max(x.n.length, y.n.length); i++) { const p = x.n[i] || 0, q = y.n[i] || 0; if (p !== q) return p > q; }
      return !x.pre && y.pre;
    };
    const calls = { "un.etiudaVersionNewer": st => { const b = st.pop(), a = st.pop(); st.push(newer(a, b) ? "newer" : ""); } };
    const w = o => Object.assign({ nsh, defs, calls, expand: ["etiudaHandoffRun"], macros: ["etiudaHandoffSet", "etiudaHandoffRun"] }, o);
    let r = {};
    try {
      const registry = {};
      runLL(macro(nsh, "etiudaHandoffSet"), w({ V: { $installMode: "all", $INSTDIR: "P\\Etiuda" }, registry }));
      const comp = registry[KEY] || {};
      const perUserReg = {};
      runLL(macro(nsh, "etiudaHandoffSet"), w({ V: { $installMode: "CurrentUser", $INSTDIR: "U\\Etiuda" }, registry: perUserReg }));
      const stub = /^"([^"]+)" (.*)$/.exec(comp.StubPath || "") || [];
      const args = String(stub[2] || "").split(/\s+/);
      /* The sign-in: the command Windows runs, through customCheckAppRunning as the silent uninstaller reaches it. */
      const signIn = (hkcu, params, admin) => {
        const registry2 = JSON.parse(JSON.stringify(hkcu)), V = { $R0: "p", $R1: "q", $R2: "s", $R4: "", $R5: "", $R6: "", $R7: "", $R8: "", $R9: "" };
        const o = runLL(macro(nsh, "customCheckAppRunning"), w({ V, admin, defines: ["BUILD_UNINSTALLER", "ETIUDA_HANDOFF_SWITCH"], params, registry: registry2 }));
        return { o, registry2 };
      };
      const copy = version => Object.assign({ UninstallString: "\"U\\Etiuda\\Uninstall Etiuda.exe\" /currentuser" }, version === undefined ? {} : { DisplayVersion: version });
      const theirs = { "HKCU\\UNKEY": copy("2.0.0"), [RUNONCE]: { "app.id.per-user-copy": "x" } };
      const met = signIn(theirs, stub[2] || "");
      /* Older, or with no version to read, it goes; newer, it stays, and so does its sign-in line. */
      const older = signIn(Object.assign({}, theirs, { "HKCU\\UNKEY": copy("1.9.0") }), stub[2] || "");
      const unread = signIn(Object.assign({}, theirs, { "HKCU\\UNKEY": copy(undefined) }), stub[2] || "");
      const newerKept = signIn(Object.assign({}, theirs, { "HKCU\\UNKEY": copy("2.1.0") }), stub[2] || "");
      const none = signIn({}, stub[2] || "");
      /* Run with administrator rights, the program HKCU names is not run: HKCU is writable without them. */
      const elevated = signIn(theirs, stub[2] || "", true);
      /* Without the switch the hand-off is passed over, its registers as they were. */
      const plain = runLL(macro(nsh, "etiudaHandoffRun"), w({ V: { $R0: "p", $R1: "q", $R2: "s" }, params: "/S /currentuser", registry: Object.assign({}, theirs) }));
      /* The uninstall: the all-users one removes the component, a per-user one leaves it. */
      const unBlock = /\n\s*!ifmacrodef etiudaHandoffClear\n\s*!insertmacro etiudaHandoffClear\n\s*!endif/.test("\n" + code(macro(nsh, "customUnInstall")))
        ? macro(nsh, "etiudaHandoffClear") : "";
      const afterAll = Object.assign({}, registry), afterUser = Object.assign({}, registry);
      runLL(unBlock, w({ V: { $installMode: "all" }, registry: afterAll }));
      runLL(unBlock, w({ V: { $installMode: "CurrentUser" }, registry: afterUser }));
      r = {
        written: comp[""] === "Etiuda" && comp.Version === defs.ETIUDA_HANDOFF_VERSION && String(comp.IsInstalled) === "1"
          && stub[1] === "P\\Etiuda\\Uninstall Etiuda.exe" && args.includes("/S") && args.includes(defs.ETIUDA_HANDOFF_SWITCH + "=2.0.0"),
        perUserNone: Object.keys(perUserReg).length === 0,
        ran: met.o.quit && met.o.level === "0" && met.o.runs.length === 1 && met.o.runs[0].exec
          && met.o.runs[0].cmd === "\"U\\Etiuda\\Uninstall Etiuda.exe\" /currentuser /currentuser /S /KEEP_APP_DATA"
          && !("app.id.per-user-copy" in (met.registry2[RUNONCE] || {})),
        noneRan: none.o.quit && none.o.level === "0" && none.o.runs.length === 0,
        olderRan: older.o.runs.length === 1 && unread.o.runs.length === 1,
        newerKept: newerKept.o.quit && newerKept.o.level === "0" && newerKept.o.runs.length === 0 && "app.id.per-user-copy" in (newerKept.registry2[RUNONCE] || {}),
        notElevated: elevated.o.quit && elevated.o.runs.length === 0,
        passed: !plain.quit && plain.runs.length === 0 && plain.V.$R0 === "p" && plain.V.$R1 === "q" && plain.V.$R2 === "s",
        unAll: !afterAll[KEY], unUser: !!afterUser[KEY],
      };
    } catch (e) { return { ok: false, error: e.message }; }
    return Object.assign({ ok: stamped && set && order && first && Object.values(r).every(Boolean) && Object.keys(r).length === 10, stamped, set, order, first }, r);
  };
  const ho = handsOff(NSH, U);
  ok(ho.ok, "16v an all-users install leaves an Active Setup component, one version per build, whose command is its own uninstaller with"
    + " /S and the hand-off switch; at another account's sign-in that runs, before anything could ask to elevate, the account's own"
    + " per-user uninstaller silent and keeping data where that copy is not newer than the build, never with administrator rights,"
    + " clears its own sign-in line, and quits 0;"
    + " without the switch nothing happens;"
    + " a per-user install writes none; the all-users uninstall removes it: " + JSON.stringify(ho));
  ok(!handsOff(NSH.replace(/(StubPath" `"\$INSTDIR\\\$\{UNINSTALL_FILENAME\}") \/S /, "$1 "), U).ok,
    "16v control: the component's command without /S, which reaches initMultiUser and asks to elevate at a sign-in, reads red");
  ok(!handsOff(NSH.replace("Exec `$R0 /currentuser /S /KEEP_APP_DATA`", "Exec `$R0 /S /KEEP_APP_DATA`"), U).ok,
    "16v control: the per-user uninstaller run without /currentuser, which beside the all-users copy takes the all-users branch, reads red");
  ok(!handsOff(NSH.replace("    DeleteRegKey HKLM \"${ETIUDA_HANDOFF_KEY}\"\n", ""), U).ok,
    "16v control: the all-users uninstall leaving the component behind reads red");
  ok(!handsOff(NSH.replace("    ${AndIfNot} ${UAC_IsAdmin}\n      DeleteRegValue HKCU", "      DeleteRegValue HKCU"), U).ok,
    "16v control: the program HKCU names run with administrator rights reads red");
  ok(!handsOff(NSH.replace("    ${AndIf} $R2 != \"newer\"\n", ""), U).ok,
    "16v control: a per-user copy newer than the build removed all the same, a person downgraded, reads red");

}

/* ---- 17. the welcome says what the next page offers ---------------------------------------------------------------- */
/* oneClick false and perMachine false make electron-builder's assisted installer draw its install-mode page (for this
   account, or for everyone on this computer, which elevates), the route a company's machine-wide install takes. A welcome
   that says the install is for this Windows account only is then untrue before the person's first choice (the first and
   last minutes triage, item 1, 2026-11-10). The leg pins the meaning, both choices named and no "only", in both languages;
   the words are the copywriter's, and a rewording of hers moves the patterns with it. */
{
  const ROOT = path.join(__dirname, "..");
  const NSH = fs.readFileSync(path.join(ROOT, "shell", "installer.nsh"), "utf8");
  let cfg = null, assisted = "";
  try { cfg = require(path.join(ROOT, "electron-builder.js")); } catch (e) { cfg = null; }
  try {
    const lib = path.dirname(require.resolve("app-builder-lib/package.json", { paths: [ROOT] }));
    assisted = fs.readFileSync(path.join(lib, "templates", "nsis", "assistedInstaller.nsh"), "utf8");
  } catch (e) { assisted = ""; }
  const modeOffered = c => !!c && !!c.nsis && c.nsis.oneClick === false && c.nsis.perMachine !== true
    && /!ifndef INSTALL_MODE_PER_ALL_USERS\r?\n\s*!insertmacro PAGE_INSTALL_MODE/.test(assisted);
  const welcomes = nsh => (String(nsh).match(/^\s*LangString TurnWelcomeText \$\{ID\} "[^"\n]*"/gm) || []);
  const honest = (nsh, c) => {
    const w = welcomes(nsh);
    const pl = w.filter(l => /Dalej/.test(l)), en = w.filter(l => !/Dalej/.test(l));
    return modeOffered(c) && w.length === 2 && en.length === 1 && pl.length === 1
      && w.every(l => !/account only|only for this|tylko (dla )?tego konta/i.test(l))
      && /everyone on this computer/i.test(en[0]) && /wszystkich użytkowników/i.test(pl[0]);
  };
  ok(honest(NSH, cfg), "17a the welcome names both installs the next page offers, this account or everyone on this computer, and no"
    + " \"only\", in English and Polish: " + JSON.stringify({ modeOffered: modeOffered(cfg), welcomes: welcomes(NSH).map(l => l.slice(0, 170)) }));
  const ONE = "Setup installs it for this Windows account only, so no administrator rights are needed for the folder it suggests. ";
  ok(!honest(NSH.replace(/(LangString TurnWelcomeText \$\{ID\} "Etiuda Desk keeps[^"\n]*?\$\\r\$\\n\$\\r\$\\n)[^"\n]*?(If Etiuda Desk is open)/, "$1" + ONE + "$2"), cfg),
    "17a control: the English sentence of 2026-11-10 put back reads red");
  ok(!!cfg && !honest(NSH, Object.assign({}, cfg, { nsis: Object.assign({}, cfg.nsis, { perMachine: true }) })),
    "17a control: with perMachine true there is no choice to name, and the leg reads red rather than pass on words alone");
}

/* ---- 18. no installer script on the window thread while a section runs --------------------------------------------
   The turning sidebar and header run a timer (nsDialogs::CreateTimer, TurnTick) on the window thread, and NSIS runs the install and
   uninstall sections on a second thread over the same stack and registers; with a long loop in the section the two collide (the desk's
   Setup hung, Studio's re-entered the "already installed" box until it crashed). Held by reading, timing-free: in the installer and in
   the uninstaller, every timer the script creates is killed by a callback that runs before the section starts (the Installing page's
   PRE or SHOW, set by the defines left at the end of customPageAfterChangeDir for the installer or customUnWelcomePage for the
   uninstaller, or the LEAVE of the last page those macros insert), nothing a section runs creates one, and the "already installed"
   question is asked at most once per run (a variable of its own, not a register, tested at its first use and set before the MessageBox). Restarting on the Finish page (customFinishPage,
   customUninstallPage) is read and reported. Comment lines are skipped; ${TURN_PFX} is read as "" and "un.", as TurnEmit inserts it. */
function turnParse(src) {
  const lines = String(src).split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !/^[#;]/.test(l));
  const macros = {}, funcs = {}, sections = [];
  for (let i = 0; i < lines.length; i++) {
    let m = /^!macro\s+(\S+)/.exec(lines[i]);
    if (m) { const body = []; for (i++; i < lines.length && !/^!macroend\b/.test(lines[i]); i++) body.push(lines[i]); macros[m[1]] = body; }
  }
  const addFunc = (name, body) => {
    const variants = /\$\{TURN_PFX\}/.test(name + body.join("\n")) ? ["", "un."] : [null];
    for (const v of variants) {
      const sub = (s) => (v === null ? s : s.replace(/\$\{TURN_PFX\}/g, v));
      funcs[sub(name)] = body.map(sub);
    }
  };
  for (let i = 0; i < lines.length; i++) {
    let m = /^Function\s+(\S+)/.exec(lines[i]);
    if (m) { const body = []; for (i++; i < lines.length && !/^FunctionEnd\b/.test(lines[i]); i++) body.push(lines[i]); addFunc(m[1], body); continue; }
    m = /^Section\b/.exec(lines[i]);
    if (m) { const body = []; for (i++; i < lines.length && !/^SectionEnd\b/.test(lines[i]); i++) body.push(lines[i]); sections.push(body); }
  }
  /* What a body reaches: its lines, the functions it calls and the macros it inserts, transitively. */
  const reach = (body, seen) => {
    const s = seen || new Set(), out = [];
    for (const l of body) {
      out.push(l);
      const c = /^Call\s+(\S+)/.exec(l), mi = /^!insertmacro\s+(\S+)/.exec(l);
      const key = c ? "f:" + c[1] : mi ? "m:" + mi[1] : "";
      if (!key || s.has(key)) continue;
      s.add(key);
      const next = c ? funcs[c[1]] : macros[mi[1]];
      if (next) out.push(...reach(next, s));
    }
    return out;
  };
  /* The pages a hook macro inserts, in order, each with its callbacks, and the defines left after the last one (they go to the next page). */
  const pagesOf = (macro) => {
    const pages = [];
    let pend = {};
    for (const l of macros[macro] || []) {
      const d = /^!define\s+MUI_PAGE_CUSTOMFUNCTION_(PRE|SHOW|LEAVE)\s+(\S+)/.exec(l);
      if (d) { pend[d[1].toLowerCase()] = d[2]; continue; }
      if (/^!insertmacro\s+MUI_(UN)?PAGE_(?!INIT\b)\w+/.test(l)) { pages.push(pend); pend = {}; continue; }
      const c = /^(?:Uninst)?Page\s+custom\s+(\S+)(?:\s+(\S+))?/.exec(l);
      if (c) { pages.push({ pre: c[1], leave: c[2] }); pend = {}; }
    }
    return { pages, trailing: pend };
  };
  return { lines, macros, funcs, sections, reach, pagesOf };
}
function turnHazard(src) {
  const { lines, macros, funcs, sections, reach, pagesOf } = turnParse(src);
  const kills = (name) => !!funcs[name] && reach(funcs[name]).some((l) => /nsDialogs::KillTimer\b/.test(l));
  const creates = (body) => reach(body).some((l) => /nsDialogs::CreateTimer\b|user32::SetTimer\b/i.test(l));
  const killersBefore = (macro) => {
    const p = pagesOf(macro), cands = [p.trailing.pre, p.trailing.show];
    if (p.pages.length) cands.push(p.pages[p.pages.length - 1].leave);
    return cands.filter(Boolean).filter(kills);
  };
  const finishRestarts = (macro, trailingToo) => {
    const p = pagesOf(macro), cands = [];
    for (const pg of p.pages) cands.push(pg.pre, pg.show);
    if (trailingToo) cands.push(p.trailing.pre, p.trailing.show);
    return cands.filter(Boolean).some((n) => funcs[n] && creates(funcs[n]));
  };
  const timer = lines.some((l) => /nsDialogs::CreateTimer\b|user32::SetTimer\b/i.test(l));
  const r = { timer, installerKill: killersBefore("customPageAfterChangeDir"), uninstallerKill: killersBefore("customUnWelcomePage"),
    sectionCreates: [], finishRestart: { installer: finishRestarts("customFinishPage", false), uninstaller: finishRestarts("customUninstallPage", true) },
    guard: "n/a", faults: [] };
  const sectionSide = sections.map((b, i) => ["Section#" + (i + 1), b])
    .concat(Object.keys(macros).filter((n) => /^custom(Install|UnInstall|RemoveFiles|CheckAppRunning|UnInstallCheck\w*)$/.test(n)).map((n) => [n, macros[n]]));
  for (const [n, b] of sectionSide) if (creates(b)) r.sectionCreates.push(n);
  if (timer) {
    if (!r.installerKill.length) r.faults.push("the installer's timer runs on into the Installing page: no callback before the section kills it");
    if (!r.uninstallerKill.length) r.faults.push("the uninstaller's timer runs on into the Uninstalling page: no callback before the section kills it");
  }
  if (r.sectionCreates.length) r.faults.push("a section starts a timer: " + r.sectionCreates.join(", "));
  const rec = funcs.RecogniseExistingInstallation;
  if (rec) {
    const box = rec.findIndex((l) => /^MessageBox\b/.test(l));
    let guarded = false;
    if (box > -1) for (let i = 0; i < box && !guarded; i++) {
      const set = /^StrCpy\s+(\$\w+)\s+"?[^"\s]+"?\s*$/.exec(rec[i]);
      if (!set) continue;
      if (/^\$R?\d$/.test(set[1])) continue;
      const v = set[1].replace(/\$/g, "\\$"), test = new RegExp("^(\\$\\{(If|IfNot|OrIf|AndIf)\\}\\s+" + v + "\\s|StrCmp\\s+" + v + "\\s)");
      const first = rec.findIndex((l) => new RegExp(v + "(?!\\w)").test(l));
      guarded = first > -1 && first < i && test.test(rec[first]);
      if (guarded) r.guardVar = set[1];
    }
    r.guard = guarded ? "guarded" : "unguarded";
    if (!guarded) r.faults.push("the \"already installed\" question is not guarded to once per run");
  }
  r.ok = !r.faults.length;
  return r;
}
/* The script under test less one part of the mend, whatever its form: the defines and custom-page LEAVE that attach the kill in the hook
   macro (installer: customPageAfterChangeDir; uninstaller: customUnWelcomePage), or every line of RecogniseExistingInstallation that names
   the guard's variable. Read from what turnHazard found, so a mend in another form is stripped as surely as the synthetic one. */
function turnStrip(src, part) {
  const r = turnHazard(src);
  const lines = String(src).split(/\r?\n/), out = [];
  const macro = part === "installer" ? "customPageAfterChangeDir" : part === "uninstaller" ? "customUnWelcomePage" : "";
  const names = part === "installer" ? r.installerKill : part === "uninstaller" ? r.uninstallerKill : [];
  const v = part === "guard" ? r.guardVar : "";
  let inMacro = false, inRec = false;
  for (const raw of lines) {
    const l = raw.trim();
    if (/^!macro\s+/.test(l)) inMacro = macro && l.split(/\s+/)[1] === macro;
    else if (/^!macroend\b/.test(l)) inMacro = false;
    if (/^Function\s+RecogniseExistingInstallation\b/.test(l)) inRec = true;
    else if (/^FunctionEnd\b/.test(l)) inRec = false;
    if (inMacro) {
      const d = /^!define\s+MUI_PAGE_CUSTOMFUNCTION_(PRE|SHOW|LEAVE)\s+(\S+)/.exec(l);
      if (d && names.indexOf(d[2]) > -1) continue;
      const c = /^((?:Uninst)?Page\s+custom\s+\S+)\s+(\S+)/.exec(l);
      if (c && names.indexOf(c[2]) > -1) { out.push(c[1]); continue; }
    }
    if (inRec && v && raw.indexOf(v) > -1 && new RegExp(v.replace(/\$/g, "\\$") + "(?!\\w)").test(raw)) continue;
    out.push(raw);
  }
  return out.join("\n");
}
/* A mended copy of a script, for the rows' controls: the timer killed on the Installing and Uninstalling pages and restarted on Finish,
   and the question asked once. Written here, not taken from any mend. */
function turnMended(src, drop) {
  const d = drop || {};
  let s = String(src);
  const KILL = ["Function RnrStopTurn", "Push $0", "GetFunctionAddress $0 TurnTick", "nsDialogs::KillTimer $0", "Pop $0", "FunctionEnd",
    "Function un.RnrStopTurn", "Push $0", "GetFunctionAddress $0 un.TurnTick", "nsDialogs::KillTimer $0", "Pop $0", "FunctionEnd",
    "Function RnrRestartTurn", "StrCpy $TurnReady \"\"", "Call TurnPrepare", "FunctionEnd"];
  s += "\n" + KILL.join("\n") + "\n";
  if (!d.installer) s += "!macro customPageAfterChangeDir\n!define MUI_PAGE_CUSTOMFUNCTION_SHOW RnrStopTurn\n!macroend\n";
  s += "!macro customFinishPage\n!define MUI_PAGE_CUSTOMFUNCTION_SHOW RnrRestartTurn\n!insertmacro MUI_PAGE_FINISH\n!macroend\n";
  if (!d.uninstaller) s = s.replace(/(!macro customUnWelcomePage[\s\S]*?)(\n\s*!macroend)/, "$1\n!define MUI_PAGE_CUSTOMFUNCTION_SHOW un.RnrStopTurn$2");
  if (!d.guard) s = s.replace(/(\n\s*Function RecogniseExistingInstallation\s*\n)/, "$1${If} $RnrAsked == \"1\"\nReturn\n${EndIf}\nStrCpy $RnrAsked \"1\"\n");
  if (d.sectionTimer) s += "!macro customInstall\nGetFunctionAddress $0 TurnTick\nnsDialogs::CreateTimer $0 33\n!macroend\n";
  return s;
}
const T18_FILE = path.join(__dirname, "..", "shell", "installer.nsh"), T18_NAME = "shell/installer.nsh";
{
  const T18 = fs.readFileSync(T18_FILE, "utf8");
  const r = turnHazard(T18);
  ok(r.ok, "18a " + T18_NAME + ": the turning timer is killed before the install and the uninstall sections start, no section starts one, and the"
    + " \"already installed\" question is guarded to once per run: " + JSON.stringify({ timer: r.timer, installerKill: r.installerKill, uninstallerKill: r.uninstallerKill,
      sectionCreates: r.sectionCreates, finishRestart: r.finishRestart, guard: r.guard, faults: r.faults }));
  /* The controls start from the script under test where it is mended, or from a synthetic mend of it where it is not, and take each part
     out of that script itself. */
  const base = r.ok ? T18 : turnMended(T18), b = turnHazard(base);
  ok(b.ok, "18a control: the base the controls cut from reads green (" + (r.ok ? "the script under test" : "a synthetic mend of it") + ")");
  const cut = (part) => turnHazard(turnStrip(base, part));
  ok(!cut("installer").ok && cut("installer").faults.length === 1, "18a control: the installer's kill taken out of it (" + b.installerKill.join(",") + "), red in that row alone");
  ok(!cut("uninstaller").ok && cut("uninstaller").faults.length === 1, "18a control: the uninstaller's kill taken out of it (" + b.uninstallerKill.join(",") + "), red in that row alone");
  ok(!cut("guard").ok && cut("guard").faults.length === 1, "18a control: the once-per-run guard taken out of it (" + (b.guardVar || "-") + "), red in that row alone");
  ok(!turnHazard(base + "\n!macro customInstall\nGetFunctionAddress $0 TurnTick\nnsDialogs::CreateTimer $0 33\n!macroend\n").ok, "18a control: a timer started from customInstall reads red");
}

/* ---- 18b. no turning tick once the pages are left ------------------------------------------------------------------
   A tick re-enters the script from whatever pumps messages: an Exec, nsExec, ExecShell, a MessageBox, a plug-in that waits. Held by
   reading, timing-free: on every way out of the installer's and the uninstaller's pages, the timer is killed, unconditionally, before
   the first such call. Finish: the page's LEAVE, which MUI's finish page runs before its Run step (MUI_FUNCTION_FINISHPAGE in
   Finish.nsh), so one kill serves Finish with Run ticked and without; the installer's page is the template's own otherwise, line for
   line. Cancel: MUI_CUSTOMFUNCTION_ABORT and _UNABORT, which MUI's .onUserAbort calls last, after any abort warning box, so no such box
   may be defined. The close-ask is asked inside the sections only (the templates are read for it), where 18a's kill already holds.
   The hand-off to the elevated copy, which the outer copy waits on, is the same: every UAC_RunElevated a window can reach is
   straight-line behind a call to TurnStill (the templates are read as tools/patch-nsis.cjs leaves them, on a copy), and the
   install-mode page's LEAVE restarts the turning where the page is kept. The one outside that rule runs under ${Silent}, where
   no timer exists. Each kill carries a plant, and lifting one reddens its own row alone. */
const PUMP_LINE = (l) => /^(Exec|ExecWait|ExecShell|ExecShellWait|MessageBox)\b/.test(l) || /`MessageBox\b/.test(l) || /\$\{StdUtils\./.test(l)
  || /^!insertmacro\s+UAC_/.test(l) || (/\b\w+::\w+/.test(l) && !/^\S*\b(System::\w+|nsDialogs::(KillTimer|CreateTimer))\b/.test(l.replace(/^\$\{\w+\}\s*/, "")));
const BRANCH_LINE = (l) => /^\$\{(If|IfNot|Unless|Select|Switch|Do|DoWhile|DoUntil|While|For|ForEach)\}/.test(l) || /^(StrCmp|StrCmpS|IntCmp|IntCmpU|Goto|Return|Abort|IfErrors|IfFileExists)\b/.test(l);
function turnExits(src, tpl) {
  const P = turnParse(src), t = tpl || {};
  const killsFirst = (name) => {
    if (!name || !P.funcs[name]) return { ok: false, fn: name || "-", why: "no such function" };
    const r = P.reach(P.funcs[name]);
    const k = r.findIndex((l) => /nsDialogs::KillTimer\b/.test(l)), p = r.findIndex(PUMP_LINE), b = r.findIndex(BRANCH_LINE);
    const ok = k > -1 && (p < 0 || k < p) && (b < 0 || k < b);
    return { ok, fn: name, why: ok ? "" : k < 0 ? "no KillTimer" : p > -1 && p < k ? "pumps first: " + r[p] : "branches first: " + r[b] };
  };
  const defined = (name) => { for (const l of P.lines) { const m = new RegExp("^!define\\s+" + name + "\\s+(\\S+)").exec(l); if (m) return m[1]; } return ""; };
  const fin = P.pagesOf("customFinishPage"), finPage = fin.pages[fin.pages.length - 1] || {};
  const rows = {
    finish: killsFirst(P.macros.customFinishPage ? finPage.leave : ""),
    unfinish: killsFirst(P.pagesOf("customUninstallPage").trailing.leave),
    abort: killsFirst(defined("MUI_CUSTOMFUNCTION_ABORT")),
    unabort: killsFirst(defined("MUI_CUSTOMFUNCTION_UNABORT")),
  };
  /* The installer's Finish page as the template draws it when no customFinishPage is defined, against ours less its callback defines. */
  const norm = (text) => String(text).split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !/^[#;]/.test(l));
  const theirs = (/!ifmacrodef customFinishPage\s*\n\s*!insertmacro customFinishPage\s*\n\s*!else\s*\n([\s\S]*?\n\s*!insertmacro MUI_PAGE_FINISH)\b/.exec(String(t.assisted || "")) || [])[1];
  const ours = (P.macros.customFinishPage || []).filter((l) => !/^!define\s+MUI_PAGE_CUSTOMFUNCTION_/.test(l));
  rows.same = { ok: !!theirs && ours.length > 0 && JSON.stringify(norm(theirs)) === JSON.stringify(ours), why: theirs ? "" : "the template's finish page not found" };
  /* A box MUI would show before the abort kill, defined here or in the templates. */
  const boxDefs = [["shell/installer.nsh", src]].concat(Object.entries(t.files || {})).filter(([, x]) => /^\s*!define\s+MUI_(UN)?(ABORTWARNING|FINISHPAGE_CANCEL_ENABLED)\b/m.test(String(x))).map(([n]) => n);
  rows.nobox = { ok: boxDefs.length === 0 && !!t.files && Object.keys(t.files).length > 0, why: boxDefs.length ? "defined in " + boxDefs.join(", ") : t.files ? "" : "no templates read" };
  /* The close-ask, CHECK_APP_RUNNING, inserted only by installSection.nsh, which installer.nsi includes inside its install Section, and
     by un.checkAppRunning, called from the uninstall Section or, outside it, only under ${Silent} or ONE_CLICK (no pages, no timer). */
  const f = t.files || {}, inserts = [], unCalls = [];
  for (const [name, text] of Object.entries(f)) {
    const ls = String(text).split(/\r?\n/).map((l) => l.trim());
    let fn = "", sec = false, oneClick = 0, prev = "";
    ls.forEach((l) => {
      if (/^Function\s+(\S+)/.test(l)) fn = /^Function\s+(\S+)/.exec(l)[1]; else if (/^FunctionEnd\b/.test(l)) fn = "";
      if (/^Section\b/.test(l)) sec = true; else if (/^SectionEnd\b/.test(l)) sec = false;
      if (/^!ifdef\s+ONE_CLICK\b/.test(l)) oneClick++; else if (oneClick && /^!endif\b/.test(l)) oneClick--;
      if (/^!insertmacro\s+CHECK_APP_RUNNING\b/.test(l)) inserts.push(name + (fn ? ":" + fn : ""));
      if (/^call\s+un\.checkAppRunning\b/i.test(l)) unCalls.push({ name, ok: sec || oneClick > 0 || /^\$\{If\}\s+\$\{Silent\}$/.test(prev) });
      if (l && !/^[#;]/.test(l)) prev = l;
    });
  }
  const nsi = String(f["installer.nsi"] || ""), sAt = nsi.search(/^\s*Section\s+"install"/m), incAt = nsi.search(/^\s*!include\s+"installSection\.nsh"/m);
  const sEnd = sAt > -1 ? nsi.indexOf("SectionEnd", sAt) : -1;
  const h = turnHazard(src);
  const askOk = inserts.length > 0 && inserts.every((n) => n === "installSection.nsh" || n === "uninstaller.nsh:un.checkAppRunning")
    && sAt > -1 && incAt > sAt && incAt < sEnd && unCalls.length > 0 && unCalls.every((c) => c.ok) && h.installerKill.length > 0 && h.uninstallerKill.length > 0
    && !/!insertmacro\s+customCheckAppRunning\b/.test(src);
  rows.closeask = { ok: askOk, why: askOk ? "" : JSON.stringify({ inserts, unCalls, inSection: incAt > sAt && incAt < sEnd, installerKill: h.installerKill, uninstallerKill: h.uninstallerKill }) };
  /* The hand-off to the elevated copy: the define the templates' calls sit under, and both functions kill first. */
  const defd = P.lines.some((l) => /^!define\s+ETIUDA_TURN_STILL\b/.test(l));
  const stillFn = killsFirst("TurnStill"), unStillFn = killsFirst("un.TurnStill");
  rows.define = { ok: defd && stillFn.ok && unStillFn.ok, why: !defd ? "ETIUDA_TURN_STILL is not defined" : !stillFn.ok ? "TurnStill: " + stillFn.why : unStillFn.ok ? "" : "un.TurnStill: " + unStillFn.why };
  /* Each UAC_RunElevated outside ${Silent}: walking back over the lines that cannot branch or pump (a ShowWindow, the define's
     own !ifdef and !endif), the first other line must be the call that stops the turning. */
  const STOP = /^Call\s+(\$\{UNINSTALLER_FUNCPREFIX\}|un\.)TurnStill$/, RESUME = /^Call\s+(\$\{UNINSTALLER_FUNCPREFIX\}|un\.)TurnResume$/;
  const behind = (ls, i, want) => {
    for (let k = i - 1; k >= 0; k--) {
      const l = ls[k];
      if (!l || /^[#;]/.test(l)) continue;
      if (want.test(l)) return "";
      if (l === "!endif" || l === "!ifdef ETIUDA_TURN_STILL" || /^ShowWindow\b/.test(l)) continue;
      return "behind: " + l;
    }
    return "nothing before it";
  };
  const hand = [], silent = [];
  let keepBad = "no install-mode page LEAVE read", keepSeen = 0;
  for (const [name, text] of Object.entries(f)) {
    const ls = String(text).split(/\r?\n/).map((l) => l.trim());
    ls.forEach((l, i) => {
      if (/^!insertmacro\s+UAC_RunElevated\b/.test(l)) {
        let under = false;
        for (let k = i - 1; k >= 0 && !/^(Function|Section|!macro)\b/.test(ls[k]); k--) if (/^\$\{(if|andif)\}\s+\$\{Silent\}$/i.test(ls[k])) under = true;
        (under ? silent : hand).push({ at: name + ":" + (i + 1), why: under ? "" : behind(ls, i, STOP) });
      }
      /* The page is kept (the elevated run refused, failed, or ended otherwise than by Quit) at the SW_SHOW line of the LEAVE function. */
      if (/^ShowWindow\s+\$HWNDPARENT\s+\$\{SW_SHOW\}$/.test(l) && /\$\{LEAVE\}/.test(ls.slice(0, i).reverse().find((x) => /^Function\b/.test(x)) || "")) {
        keepSeen++;
        keepBad = behind(ls, i, RESUME);
      }
    });
  }
  const handBad = hand.filter((h) => h.why), strayed = silent.filter((x) => x.at.indexOf("installer.nsi") !== 0);
  rows.handoff = { ok: hand.length > 0 && handBad.length === 0 && strayed.length === 0 && Object.keys(f).length > 0,
    why: !Object.keys(f).length ? "no templates read" : !hand.length ? "no hand-off read" : handBad.map((h) => h.at + " " + h.why).concat(strayed.map((x) => x.at + " under Silent outside installer.nsi")).join("; ") };
  rows.keep = { ok: keepSeen === 1 && keepBad === "", why: keepSeen !== 1 ? "the LEAVE's SW_SHOW line read " + keepSeen + " times" : keepBad };
  const red = Object.keys(rows).filter((k) => !rows[k].ok);
  return { rows, red, ok: red.length === 0, hand: hand.map((h) => h.at), silent: silent.map((h) => h.at) };
}
/* The templates as tools/patch-nsis.cjs leaves them, on a copy, so this leg neither depends on whether node_modules was patched
   nor writes into it, and starts from the pristine templates; `tool` is the patch tool's exports (a controls' variant of it, or the tree's own). */
function turnTemplates(tool) {
  const out = { assisted: "", files: {} };
  let lab = "";
  try {
    const patchTool = tool || require("../tools/patch-nsis.cjs");
    lab = fs.mkdtempSync(path.join(require("node:os").tmpdir(), "etiuda-nsis-turn-"));
    const to = path.dirname(patchTool.getPaths(lab).multiUserUi);
    copyPristine(to);
    patchTool.applyNsisPatches(lab);
    const walk = (d) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) walk(p); else if (/\.(nsh|nsi)$/i.test(e.name)) out.files[e.name] = fs.readFileSync(p, "utf8"); } };
    walk(to);
    out.assisted = out.files["assistedInstaller.nsh"] || "";
  } catch (e) { out.files = {}; }
  if (lab) fs.rmSync(lab, { recursive: true, force: true });
  return out;
}
/* The patch tool less the one line carrying a plant mark, loaded as a module of its own. */
function turnToolLifted(mark) {
  const file = path.join(__dirname, "..", "tools", "patch-nsis.cjs"), ls = fs.readFileSync(file, "utf8").split("\n");
  const hits = ls.map((l, i) => (l.indexOf("plant:" + mark) > -1 ? i : -1)).filter((i) => i > -1);
  if (hits.length !== 1) return null;
  const Mod = require("node:module"), m = new Mod(file, module);
  m.filename = file; m.paths = Mod._nodeModulePaths(path.dirname(file));
  m._compile(ls.filter((_, i) => i !== hits[0]).join("\n"), file);
  return m.exports;
}
{
  const T = fs.readFileSync(T18_FILE, "utf8"), TPL = turnTemplates();
  const r = turnExits(T, TPL);
  const say = (k) => r.rows[k].ok ? "ok" : (r.rows[k].fn ? r.rows[k].fn + ": " : "") + r.rows[k].why;
  ok(r.rows.finish.ok, "18b Finish, Run ticked or not: the page's LEAVE kills the timer before anything that pumps (" + say("finish") + ")");
  ok(r.rows.same.ok, "18b the installer's Finish page is the template's own, StartApp and the Run box line for line, with only that LEAVE added (" + say("same") + ")");
  ok(r.rows.abort.ok, "18b Cancel in the installer: MUI_CUSTOMFUNCTION_ABORT kills the timer before anything that pumps (" + say("abort") + ")");
  ok(r.rows.unabort.ok, "18b Cancel in the uninstaller: MUI_CUSTOMFUNCTION_UNABORT kills the timer before anything that pumps (" + say("unabort") + ")");
  ok(r.rows.unfinish.ok, "18b the uninstaller's Finish page: its LEAVE kills the timer, which its SHOW restarted (" + say("unfinish") + ")");
  ok(r.rows.nobox.ok, "18b no abort warning box is defined, which MUI would show before the Cancel kill (" + say("nobox") + ")");
  ok(r.rows.closeask.ok, "18b the close-ask runs inside the install and uninstall sections only, after 18a's kill (" + say("closeask") + ")");
  ok(r.rows.define.ok, "18b the hand-off's stop is switched on (ETIUDA_TURN_STILL) and both TurnStill functions kill before anything that pumps (" + say("define") + ")");
  ok(r.rows.handoff.ok, "18b the outer copy's timer is killed before every UAC_RunElevated a window can reach, " + r.hand.join(", ") + "; outside the rule, under ${Silent}: " + r.silent.join(", ") + " (" + say("handoff") + ")");
  ok(r.rows.keep.ok, "18b where the install-mode page is kept after a refused or failed elevation, the turning starts again (" + say("keep") + ")");
  /* Each kill lifted from the script under test, by its plant mark: that row alone reads red. */
  const lift = (mark) => { const ls = T.split("\n"), i = ls.findIndex((l) => l.indexOf("plant:" + mark) > -1); return i < 0 || ls.filter((l) => l.indexOf("plant:" + mark) > -1).length !== 1 ? null : ls.filter((_, j) => j !== i).join("\n"); };
  for (const [mark, row] of [["turn-finish-still", "finish"], ["turn-abort-still", "abort"], ["turn-unabort-still", "unabort"], ["turn-unfinish-still", "unfinish"]]) {
    const cut = lift(mark), c = cut === null ? null : turnExits(cut, TPL);
    ok(!!c && c.red.join() === row, "18b control: plant:" + mark + " lifted reads red in the " + row + " row alone: " + (c ? JSON.stringify(c.red) : "mark not found once"));
  }
  const boxed = T.replace('StrCpy $TurnReady "0"', 'MessageBox MB_OK "x"');
  ok(boxed !== T && turnExits(boxed, TPL).red.join() === "finish,unfinish,abort,unabort,define", "18b control: a MessageBox before TurnStill's kill reads red in every row that kill serves: "
    + JSON.stringify(turnExits(boxed, TPL).red));
  ok(turnExits(T + "\n!define MUI_ABORTWARNING\n", TPL).red.join() === "nobox", "18b control: MUI_ABORTWARNING defined reads red in the box row alone");
  const drift = Object.assign({}, TPL, { assisted: TPL.assisted.replace('StrCpy $1 "--updated"', 'StrCpy $1 "--updated --x"') });
  ok(drift.assisted !== TPL.assisted && turnExits(T, drift).red.join() === "same", "18b control: the template's StartApp changed reads red in the copy row alone");
  /* The hand-off's kills: the define lifted from the script, each tool row lifted from the patch tool, and each call cut from the
     templates in turn, every one reading red in its own row alone. */
  const lifted = lift("turn-handoff-define"), liftedRed = lifted === null ? null : turnExits(lifted, TPL).red.join();
  ok(liftedRed === "define", "18b control: plant:turn-handoff-define lifted reads red in the define row alone: " + liftedRed);
  for (const [mark, row] of [["turn-handoff-ui", "handoff"], ["turn-handoff-un", "handoff"], ["turn-handoff-keep", "keep"]]) {
    const tool = turnToolLifted(mark), c = tool === null ? null : turnExits(T, turnTemplates(tool));
    ok(!!c && c.red.join() === row, "18b control: plant:" + mark + " lifted from tools/patch-nsis.cjs reads red in the " + row + " row alone: " + (c ? JSON.stringify(c.red) : "mark not found once"));
  }
  const cutCall = (file, which, re) => {
    const text = String(TPL.files[file] || "").split("\n"), at = text.map((l, i) => (re.test(l.trim()) ? i : -1)).filter((i) => i > -1)[which];
    if (at === undefined) return null;
    const files = Object.assign({}, TPL.files, { [file]: text.filter((_, i) => i !== at).join("\n") });
    return Object.assign({}, TPL, { files });
  };
  const STOPRE = /^Call (\$\{UNINSTALLER_FUNCPREFIX\}|un\.)TurnStill$/, RESUMERE = /^Call (\$\{UNINSTALLER_FUNCPREFIX\}|un\.)TurnResume$/;
  for (const [file, n] of [["multiUserUi.nsh", 0], ["multiUserUi.nsh", 1], ["multiUserUi.nsh", 2], ["multiUser.nsh", 0]]) {
    const cut = cutCall(file, n, STOPRE), c = cut === null ? null : turnExits(T, cut);
    ok(!!c && c.red.join() === "handoff", "18b control: the stop before " + file + "'s hand-off " + (n + 1) + " cut reads red in the hand-off row alone: " + (c ? JSON.stringify(c.red) : "call not found"));
  }
  const noResume = cutCall("multiUserUi.nsh", 0, RESUMERE);
  ok(noResume !== null && turnExits(T, noResume).red.join() === "keep", "18b control: the restart where the page is kept cut reads red in the keep row alone");
  const late = { "multiUserUi.nsh": String(TPL.files["multiUserUi.nsh"]).replace(/(Call \$\{UNINSTALLER_FUNCPREFIX\}TurnStill\r?\n!endif\r?\n\s*ShowWindow \$HWNDPARENT \$\{SW_HIDE\})/, "${If} 1 = 1\n$1\n${EndIf}") };
  ok(late["multiUserUi.nsh"] !== TPL.files["multiUserUi.nsh"] && turnExits(T, Object.assign({}, TPL, { files: Object.assign({}, TPL.files, late) })).red.join() === "handoff",
    "18b control: a stop that only a branch reaches reads red in the hand-off row alone");
  const unSilent = String(TPL.files["uninstaller.nsh"] || "").replace(/\$\{If\} \$\{Silent\}(\r?\n\s*call un\.checkAppRunning)/, "${If} 1 = 1$1");
  const loose = Object.assign({}, TPL, { files: Object.assign({}, TPL.files, { "uninstaller.nsh": unSilent }) });
  ok(unSilent !== String(TPL.files["uninstaller.nsh"] || "") && turnExits(T, loose).red.join() === "closeask", "18b control: un.checkAppRunning called outside the section without ${Silent} reads red in the close-ask row alone");
}

console.log("\n#counts checks=" + checks + " failed=" + fails + " notRun=" + notRun.length);
console.log("install-plan-selftest " + (fails ? "FAILED " + fails + " of " : "passed ") + checks + " check(s)");
process.exit(fails ? Math.min(fails, 63) : 0);
