/* The reinstall-survival loop: install, use, uninstall, install again, and read the desk back.
 *
 *   ETIUDA_FIXTURES=<folder> node tests/reinstall.js
 *   ETIUDA_SETUP_EXE=<setup.exe> ...   drive an installer built elsewhere instead of building one
 *   ETIUDA_FIXTURES=... node tests/reinstall.js --keep      leave the lab standing
 *
 * WHY THIS IS NOT IN shell-smoke.js. That instrument builds `--win --dir` and drives
 * win-unpacked in a temp lab; it never installs anything and it touches no folder of this
 * machine's own. This one runs the NSIS installer, which writes into the real user's Start
 * Menu, Desktop and registry whatever a test would prefer, and whose whole subject is what
 * survives an uninstall. Those are different labs and different risks, so they are different
 * files.
 *
 * WHAT IT ESTABLISHES. This was left `[open]` (ac): the
 * desk is written into the user-data folder, the D6 run measured that an uninstall removes the
 * install folder and the HKCU key, and from those two it FOLLOWS that a desk survives a
 * reinstall. Nobody had driven it. This drives it.
 *
 * THE PROFILE, AND WHY IT IS THE REAL ONE. Measured 2026-09-14: Electron ignores the APPDATA
 * environment variable. With APPDATA and LOCALAPPDATA pointed at a temp folder,
 * `app.getPath("appData")` still answered the real Roaming folder. So there are two ways to give
 * this run a profile of its own, and only one of them measures anything:
 *
 *   --user-data-dir=<lab>   the desk lands in the lab, which the uninstaller could not touch if
 *                           it tried. Every survival check then passes for the wrong reason.
 *   the real folder         the desk lands where a customer's does, which is the only place the
 *                           uninstaller's reach is a real question.
 *
 * This takes the second and makes it scratch by hand: every desk file and catalog file already
 * in the user-data folder is RENAMED aside before the run and renamed back in the finally, so
 * the run starts with no desk and ends with the folder holding exactly the files it found.
 * Check 6c reads that back.
 *
 * AND THE OTHER LABS ARE TOLD, board item 467. The lock this file used to keep lived inside the
 * profile it was parking and only this file read it, so it stopped a second reinstall run and
 * nothing else. It is now E.takeDeskLock(), a file under the scratch root that every lab of
 * every repository can see: while it is held, E.shellLaunch refuses any other launch of the
 * shell and names the holder, and a second run of this file is refused by the same lock. It is
 * taken before anything is moved and released after everything is put back.
 *
 * WHERE THE PROFILE IS is measured rather than assumed: the shell prints the full path of the
 * catalog file it read, and check 2a requires that path to be inside the folder this file
 * parked. If it is not, every later reading is of somewhere else and the run refuses.
 *
 * AND THE CATALOG FOLDER IS PINNED, board item 388. The shell searches the catalog folder first
 * and the user-data folder second, and unpinned the first of those is Documents\Etiuda. On
 * 2026-09-15 that folder held this desk's own live catalog, the installed app read it instead of
 * the fixture, and the run refused at 2a having proved nothing about the installer. So check 0b
 * pins eCatalogFolder at an EMPTY folder of the lab's own, through the same desk key Settings
 * writes that every other driver uses. Empty, on purpose: it takes Documents\Etiuda out of the
 * search order without moving the fixture, so 2a still reads the profile's own path back and
 * still proves this is a real profile rather than a lab. 2a2 reads the pin back off the running
 * app, 2d2 off the desk the app itself wrote, and phase 5 writes it again after the wipe, since
 * an unpinned control launch would find a live catalog and pass for the wrong reason.
 *
 * WHAT CAN STILL MAKE THIS RUN MEANINGLESS is a copy of Etiuda running on the real profile while
 * it goes, which writes desk.json underneath the parked files. park() refuses on one before it
 * moves anything: main processes named Etiuda.exe carrying no --user-data-dir, which is every
 * copy that would use this profile and no harness launch anywhere, since all of those pass one.
 *
 * THE CONTROL. Phase 5 deletes the desk and its backups and launches the same installed app
 * again: 0 cards, no catalog, the blur key gone. It separates - it leaves the install, the
 * uninstall and the absence checks green and reddens only 4c and 4d, which is what makes those
 * two readings of the desk rather than of an app that always looks like that.
 *
 * AND THE ABSENCE CHECKS HAVE A CONTROL TOO, for free: check 1b reads the same registry, Start
 * Menu and Desktop back after the install and requires each to have gained exactly one entry.
 * So the absences at 3b to 3d are a removal rather than a thing that was never there.
 *
 * WHAT THIS RUN PROMISES THE DESK IT RUNS ON, board item 514. It leaves behind exactly what it
 * found in three places, and it says so by measuring each at the end rather than by intending it:
 *
 *   the user-data folder   every desk file and catalog file parked aside at the start and back
 *                          at 6d, the folder listed against the listing park() took;
 *   the Desktop and the    the shortcut of the installer's own name - nsis.shortcutName in
 *   Start Menu             electron-builder.js, read from that file rather than typed here -
 *                          parked aside before the install and back at 6d2, checked by sha256
 *                          rather than by the rename returning. 0a2 proves both places empty of
 *                          that name before the install, which is what makes 1b's reading of
 *                          "one appeared" the installer's work and nothing else;
 *   the registry and the   nothing added and nothing missing at 6b, and the .ec association
 *   Start Menu listings    compared against what 0 read at 6b2.
 *
 * WHAT IT DOES NOT PROMISE, named so that nobody reads more into the three above. It never looks
 * at the all-users Start Menu, because it installs with /currentuser and writes only the current
 * user's; it parks a shortcut of ONE name, so a shortcut somebody renamed is not protected; it
 * does not put back an .ec association its installs rewrote - 6b2 goes red and says so, and
 * restoring a registry value is not a rename; and it never parks a taskbar pin, which points at
 * a real install folder and not at this run's lab.
 *
 * AND THIS IS WHY. Run by hand against this desk on 2026-09-18 at 04:21, before any of the above
 * existed, the loop installed over the Etiuda shortcuts that were on the Desktop and in the Start
 * Menu, its uninstall deleted them as its own, and it reported 45 checks with 1 failed - 1b,
 * which read zero entries added and could not say whether that meant no shortcut was made or one
 * of that name was already there. 6b counted additions only and stayed green. Nothing was put
 * back, and the desk's owner lost both shortcuts.
 *
 * THE SURVIVAL CHECKS HAVE ONE THE PRODUCT ITSELF PROVIDES, and it was run on 2026-09-14 rather
 * than argued. The uninstaller takes `--delete-app-data`, which is what electron-builder.js's
 * `nsis.deleteAppDataOnUninstall` would set for everybody. A copy of this file passing that flag
 * to the same uninstaller went 5 red of 29 - 3f, 4a, 4c, 4d and 4e, every survival check and
 * nothing else - while 1a to 1d, 3a to 3e, 5a, 5b and the whole teardown stayed green. So these
 * checks would catch that configuration changing, and the copy was deleted after the run. NOTE
 * that the flag removes the user-data folder whole, parked files and all: copy it aside before
 * running that control again.
 *
 * WHAT THIS RUN NEVER DELETES: mistakes are expected and
 * irreversible loss is not. Outside its own lab the run removes nothing; it moves. Three places
 * used to delete, and two of them were driven to lose a file in a scratch home before this was
 * written:
 *   - 0a's refusal deleted whatever had appeared in the profile, logging only its name, so the
 *     desk.json that appeared on 2026-09-23 and 2026-09-24 is unknown. It is now printed - size,
 *     time, the envelope's `app`, `saved` and `desk`, and the key NAMES, never a value - and KEPT
 *     in a qa-evidence-<time> folder beside the parking folder. A file found before this run has
 *     written anything cannot be the run's own, and the way out treats it the same.
 *   - the way out removed the parking folder RECURSIVELY after putting its files back, so a
 *     put-back that failed destroyed the desk's own file: planted as a locked folder of the same
 *     name, desk.bak1.json was gone. The folder is now removed only when empty, and 6d names
 *     what stayed in it.
 *   - the run's own desk, its catalog copy and the updater's copy of its installer are moved
 *     into the lab, which goes with the run, rather than deleted where they stand.
 * And park() refuses before moving anything where a parking folder or a parked installer is
 * already there, which is a run that died holding this desk's files: parking over it would
 * rename a new file onto the old one. It refuses too where Windows puts the desk's folders
 * somewhere other than this file's own reading of the environment (E.placesMismatch), because the
 * installer and the app go where Windows says: a run with APPDATA pointed at a temp folder and
 * USERPROFILE not would park the temp copy and install over the real one.
 *
 * WHAT IS MEASURED AND WHAT IS NOT. File listings, registry subkey names, byte counts, sha256
 * and card counts. No screenshot decides anything and no card's text is read or printed: the
 * catalog is counted through `cards.length` of the fixture, of the text stored in the desk, and
 * through `#list .card`. The desk this run writes holds a real catalog, so teardown moves it into the lab, which
 * is removed with the run.
 *
 * Exit code is the number of failed checks, capped at 63 (E.exitOf), 78 where the run reached no verdict at all.
 */
"use strict";
const puppeteer = require("puppeteer-core");
const asar = require("@electron/asar");
const { spawn, execFileSync } = require("node:child_process");
const crypto = require("node:crypto");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const E = require("./engine.js");
const P = require("./install-plan.js");
const sleep = ms => new Promise(r => setTimeout(r, ms));

const KEEP = process.argv.indexOf("--keep") > -1;
/* THE PORT BLOCK IS READ FIRST, before the guard: a pure read of tests/engine.js's table that refuses a shift past the
   harness's last port, so engine-selftest's 27f quotes this file's base as it does every other's. It builds nothing,
   leases nothing and touches no account; the lease and the window wall stay below the guard. */
const PORT_BASE = E.portBlock("reinstall");
/* THE INSTALL GUARD, FIRST OF ALL: the uninstall key, shortcuts and .ec class are the account's, keyed by the app id, so
   no scratch home isolates them. This run installs only the test build (tools/test-identity.cjs), refuses before the
   window wall, the lab or the build while either shipped app is present, and compares what they own at the end. */
const G = require("./install-guard.cjs");
const T = require("../tools/test-identity.cjs").TEST.desk;
const EXE = T.productName + ".exe", UNINSTALLER = "Uninstall " + T.productName + ".exe";
const GUARD = (() => {
  let g;
  try { g = G.guardStart({ env: process.env }); }
  catch (e) { E.refuse("the install guard could not read what the real install owns: " + e.message, "nothing was installed."); }
  const given = process.env.ETIUDA_SETUP_EXE;
  const setupNo = !given ? "" : !fs.existsSync(given) ? "ETIUDA_SETUP_EXE names no file: " + given
    : G.setupRefusal(G.setupIdentity(given), "desk");
  const stop = g.refusals.concat(setupNo ? ["ETIUDA_SETUP_EXE refused: " + setupNo] : []);
  console.log("       the install guard reads " + g.reads);
  if (g.flagged) console.log("       " + G.ACCOUNT_FLAG + " names this account, " + g.account.said + ": presence is waived, the comparison is not");
  if (stop.length) E.refuse(stop[0], ...stop.slice(1));
  return g;
})();
let guardSaid = false;
function guardEnd() {
  if (guardSaid) return null;
  guardSaid = true;
  const end = G.guardEnd(GUARD);
  return end.diffs;
}
/* THE PORT BLOCK AND THE LEASE, board item 628. A fixed debugging port is not a failed
   connect: two concurrent runs of tests/csp.js at 9422 were measured on 2026-09-20 reading ONE
   Electron, and the run that was there FIRST went red counting three inline refusals of two and
   four sibling refusals of two. The base comes from the table in tests/engine.js, which is
   checked for overlaps at every call, and the block is leased by its base where the run was
   given a lease command, at load, before anything is built. */
E.windowWall("tests/reinstall.js");
const LEASED = E.takeLeases(["ports:" + PORT_BASE], 45, "tests/reinstall.js");
console.log("       debugging port(s) count up from " + PORT_BASE
  + (process.env.ETIUDA_PORT_SHIFT ? " (ETIUDA_PORT_SHIFT " + process.env.ETIUDA_PORT_SHIFT + ")"
                                   : " (the port table's own number)")
  + "; leases: " + LEASED.said);
let port = PORT_BASE;
let fails = 0, checks = 0, reachedEnd = false;
let offscreenAsked = false;
const notRun = [];
const t0 = Date.now();
const live = new Set();
const check = (ok, what) => { checks++; console.log((ok ? "  ok   " : "  FAIL ") + what); if (!ok) fails++; };
const note = what => console.log("       " + what);
const phase = what => console.log("\n" + what);

/* ---- the lab, and its own scratch home ------------------------------------------------ */

const LAB = fs.mkdtempSync(path.join(os.tmpdir(), "etiuda-reinstall-"));
const REG_PS1 = path.join(LAB, "uninstall-keys.ps1");
const ASSOC_PS1 = path.join(LAB, "file-association.ps1");
const KEY_PS1 = path.join(LAB, "uninstall-key.ps1");
const PROC_PS1 = path.join(LAB, "lab-processes.ps1");
const FOREIGN_PS1 = path.join(LAB, "foreign-etiuda.ps1");

const H = P.scratchHome(LAB);
for (const d of H.make) fs.mkdirSync(d, { recursive: true });
const CHILD_ENV = Object.assign({}, process.env, H.env);

const LABCAT = path.join(LAB, "catalogs");
const LABDOCS = H.documents;
const DOCS_ETIUDA = path.join(LABDOCS, "Etiuda", "catalogs");
fs.mkdirSync(DOCS_ETIUDA, { recursive: true });
E.realProfileGuard(DOCS_ETIUDA);

const SAMPLE = "sample-catalog.ec";
const SAMPLE_KEY = "e~sampled";

const USERDATA = path.join(H.places.ApplicationData, T.packageName);
E.realProfileGuard(USERDATA);
fs.mkdirSync(USERDATA, { recursive: true });

const START_MENU = H.places.Programs;
const DESKTOP = H.places.Desktop;
const UPDATER = path.join(H.places.LocalApplicationData, T.packageName + "-updater");
const PARKED = path.join(USERDATA, "qa-parked");
const EVIDENCE = path.join(USERDATA, "qa-evidence-" + new Date().toISOString().replace(/[:.]/g, "-"));

/* THE SHORTCUT NAME IS THE INSTALLER'S OWN, read out of the build config rather than typed here.
   A rename there would otherwise leave this run parking a file that no longer exists while the
   installer writes one this run never looks at, which is board item 514 again under a new name. */
const SHORTCUT = (function () {
  const cfg = require("../tools/electron-builder-test.cjs");
  if (!cfg.nsis || cfg.nsis.shortcutName !== T.productName)
    E.refuse("the test build names no nsis.shortcutName of its own",
             "this run parks the Desktop and Start Menu shortcuts of that name aside before it installs.");
  return cfg.nsis.shortcutName + ".lnk";
})();
/* The two places the per-user installer writes that shortcut. `tag` keeps two files of one name
   apart inside the parking folder. The all-users Start Menu is not here on purpose: this run
   installs with /currentuser and never writes it, so parking it would be moving somebody's file
   for no reason. */
const SHORTCUT_HOMES = [
  { what: "the Desktop", tag: "desktop", dir: DESKTOP },
  { what: "the Start Menu", tag: "start-menu", dir: START_MENU },
];

/* Everything of the desk's own that lives in the user-data folder. The Chromium profile beside
   it (Cache, Preferences and the rest) is not the subject and is left where it is. */
const MINE = n => /^desk(\.bak[0-9]+)?\.json$/.test(n) || /\.ec$/.test(n) || n === "desk.json.tmp";

const REG_KEYS = [
  "$k = 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall'",
  "if (Test-Path $k) { (Get-ChildItem $k).PSChildName }",
].join("\n");

const REG_ONE = [
  "param([string]$Key)",
  "$p = Get-ItemProperty ('HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\' + $Key) -ErrorAction SilentlyContinue",
  "if ($null -eq $p) { Write-Output '{}' } else {",
  /* There is no InstallLocation on this key, measured 2026-09-14: what names the folder is
     UninstallString, and DisplayIcon after it. */
  "  [pscustomobject]@{ name = [string]$p.DisplayName; un = [string]$p.UninstallString;",
  "    loc = [string]$p.InstallLocation; ver = [string]$p.DisplayVersion } | ConvertTo-Json -Compress }",
].join("\n");

/* THE .ec ASSOCIATION, board item 380. Three values, because only the third says which copy of
   Etiuda would answer a double-click: the extension key's ProgId, and the open command that ProgId
   names. Read rather than asserted, since this machine may already carry an association from a
   real install; what the checks compare is whether that command names THIS run's install folder. */
const ASSOC = [
  "param([string]$Ext)",
  "$out = [ordered]@{ prog = ''; cmd = '' }",
  "$k = Get-Item ('HKCU:\\Software\\Classes\\' + $Ext) -ErrorAction SilentlyContinue",
  "if ($k) { $out.prog = [string]$k.GetValue('') }",
  "if ($out.prog) {",
  "  $c = Get-Item ('HKCU:\\Software\\Classes\\' + $out.prog + '\\shell\\open\\command') -ErrorAction SilentlyContinue",
  "  if ($c) { $out.cmd = [string]$c.GetValue('') }",
  "}",
  "[pscustomobject]$out | ConvertTo-Json -Compress",
].join("\n");

/* Scoped by executable path to the lab, so a copy of this app somebody else is running is never
   counted and never killed. */
const LAB_PROCS = [
  "param([string]$Under)",
  "$n = @(Get-CimInstance Win32_Process | Where-Object { $_.ExecutablePath -and $_.ExecutablePath.StartsWith($Under) })",
  "Write-Output $n.Count",
].join("\n");

/* ANY COPY OF THE APP THAT WOULD WRITE THE PROFILE THIS RUN IS ABOUT TO BORROW. A run of the
   harness elsewhere on this machine is harmless, because every other driver launches with
   --user-data-dir into a lab; what is not harmless is a copy running on the REAL profile, which
   will rewrite desk.json under this run and make the readings below somebody else's.
   BOTH NAMES, measured 2026-09-15: the packaged app is Etiuda.exe and `electron .` from the
   repository is electron.exe, and it was the second that wrote a desk into the profile under a
   run of this file while its installer was building. Main processes only: Chromium's helpers
   carry --type= and write nothing of their own. */
const FOREIGN = [
  "$out = @(Get-CimInstance Win32_Process |",
  /* ONE LINE, and it has to be: a PowerShell script block broken across lines before an -and is
     a new statement rather than a continuation, and the filter then degenerates to its first
     clause while printing an error nobody reads. Measured on 2026-09-15, when the two-line
     version named four launches that were carrying --user-data-dir all along. */
  "  Where-Object { ($_.Name -eq 'Etiuda.exe' -or $_.Name -eq 'electron.exe') -and $_.CommandLine -and $_.CommandLine -notmatch '--type=' -and $_.CommandLine -notmatch '--user-data-dir' } |",
  "  ForEach-Object { [string]$_.ProcessId + ' ' + [string]$_.ExecutablePath })",
  "Write-Output ($out -join [Environment]::NewLine)",
].join("\n");

function ps(file, args) {
  return execFileSync("powershell.exe",
    ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", file].concat(args || []),
    { encoding: "utf8", windowsHide: true, env: CHILD_ENV }).trim();
}
function uninstallKeys() {
  return ps(REG_PS1).split(/\r?\n/).map(s => s.trim()).filter(Boolean).sort();
}
function uninstallKey(name) {
  try { return JSON.parse(ps(KEY_PS1, ["-Key", name]) || "{}"); } catch (e) { return {}; }
}
function labProcesses() { try { return Number(ps(PROC_PS1, ["-Under", LAB.replace(/\//g, "\\")])); } catch (e) { return -1; } }
function foreignEtiuda() {
  try { return ps(FOREIGN_PS1).split(/\r?\n/).map(s => s.trim()).filter(Boolean); } catch (e) { return []; }
}
function assoc(ext) { try { return JSON.parse(ps(ASSOC_PS1, ["-Ext", ext]) || "{}"); } catch (e) { return {}; } }
/* Whether the command a double-click would run lives under `dir`. Lower-cased and
   backslash-normalised on both sides, because the registry keeps whatever NSIS wrote. */
function assocPointsAt(a, dir) {
  const cmd = String((a || {}).cmd || "").toLowerCase();
  return !!cmd && cmd.indexOf(dir.toLowerCase().replace(/\//g, "\\")) > -1;
}
function killPid(pid) {
  E.killTree(pid);
  live.delete(pid);
}

function listing(dir) {
  return E.safeListing(dir);
}
function added(before, after) { return after.filter(n => before.indexOf(n) < 0); }
function sha256Of(file) { try { return crypto.createHash("sha256").update(fs.readFileSync(file)).digest("hex"); } catch (e) { return null; } }
function deskFile() {
  const f = path.join(USERDATA, "desk.json");
  E.realProfileGuard(f);
  return f;
}
/* A FIRST RUN IS A PROFILE WITH NO DESK FILE AT ALL, backups included (the shell gives the sample on
   one and only one), so the desk and its backups go, which takes the pin with them. */
function firstRunDesk() {
  E.realProfileGuard(USERDATA);
  for (const n of listing(USERDATA)) if (/^desk([.]bak[0-9]+)?[.]json$/.test(n)) {
    const f = path.join(USERDATA, n);
    E.realProfileGuard(f);
    fs.rmSync(f, { force: true });
  }
}
function deskKeys() {
  try { return JSON.parse(fs.readFileSync(deskFile(), "utf8")).keys || {}; } catch (e) { return {}; }
}
function cardsInDesk() {
  const t = deskKeys().eCatalog;
  if (typeof t !== "string") return -1;
  try { const c = JSON.parse(t); return Array.isArray(c.cards) ? c.cards.length : -2; } catch (e) { return -3; }
}

/* ---- parking the profile, and putting it back ---------------------------------------------- */

let parkedNames = [];
let foundBefore = [];
let parkedLinks = [];
let restoredLinks = [];
let updaterParked = false;
let unparked = false;
let parkedOk = false;
let lockHeld = false;
let lockReleased = null;
/* Whether this run has written into the profile yet. Set the line before its first write, the pin
   at 0b; until then every desk file in the profile is somebody else's, and is kept, not moved
   into the lab. */
let runWrote = false;

/* A FILE OF THE RUN'S OWN, OUT OF THE PROFILE AND INTO THE LAB, which is removed with the run.
   Nothing is deleted where it stands: a move that fails leaves the file in place and says so. */
function intoLab(files) {
  for (const r of E.keepAside(files, path.join(LAB, "left-by-this-run")))
    if (!r.moved) console.log("       this run's own " + r.from + " could not be moved into the lab and stays: " + r.why);
}
/* A FILE THIS RUN DID NOT WRITE: printed, then kept beside the parking folder. */
function keepAsEvidence(files, why) {
  for (const f of files) console.log("       " + why + ": " + E.envelopeLine(E.deskEnvelope(f)));
  for (const r of E.keepAside(files, EVIDENCE))
    console.log("       " + (r.moved ? "kept, not deleted: " + r.to
      + (r.sha ? ", sha256 " + r.sha.slice(0, 16) + (r.same ? ", the same bytes after the move" : ", DIFFERENT after the move") : "")
      : "COULD NOT BE KEPT ASIDE and is left where it stands: " + r.from + ", " + r.why));
}

function park() {
  E.realProfileGuard(USERDATA);
  if (!fs.existsSync(USERDATA)) fs.mkdirSync(USERDATA, { recursive: true });
  /* THE LEASES BEFORE THE LOCK, board item 568. The lock below sees other runs of this harness
     and nothing else, and this instrument takes the real profile and installs the real product,
     which is exactly what a seat next door, or whoever is at the desk, also wants. Where
     ETIUDA_LEASE is not set this line does nothing and the lock is the whole guard, as before. */
  const leased = E.takeLeases(["desk:profile", "desk:installed-app"], 45, "tests/reinstall.js");
  console.log("       leases: " + leased.said);
  /* THE LOCK NEXT, before anything is moved and before the sweep below, because it is what
     stops another lab starting a launch while this one is looking. A lock whose holder is gone
     is broken by takeDeskLock with a line saying so, so a run that died does not wedge the
     harness until somebody deletes a file by hand. */
  const lock = E.takeDeskLock("tests/reinstall.js");
  if (!lock.ok)
    E.refuse("another run holds the desk: pid " + (lock.holder ? lock.holder.pid : "?") + ", "
             + (lock.holder ? lock.holder.who : "unknown") + ", since "
             + (lock.holder ? lock.holder.since : "unknown"),
             "that run is driving the real profile and this one would fight it for the same files.",
             "the lock is " + lock.path + "; if its holder is gone the next taker breaks it.");
  lockHeld = true;
  /* BEFORE ANYTHING IS MOVED, because E.refuse() exits and a refusal that has already renamed
     somebody's desk is worse than the condition it refused. A copy of Etiuda running on the real
     profile writes desk.json whenever it saves, which lands underneath the files this run is
     about to park and reads as a desk that was already there. */
  const foreign = foreignEtiuda();
  if (foreign.length)
    E.refuse("a copy of Etiuda is running on this machine's own profile: " + foreign.join("; "),
             "this run borrows " + USERDATA + " and that copy would write into it underneath.",
             "close it, or wait for the run that started it, and try again.");
  /* WHERE WINDOWS PUTS THE DESK'S FOLDERS, asked before anything moves. The installer and the app
     resolve them through the shell, which ignores APPDATA and LOCALAPPDATA (measured 2026-09-24),
     so a disagreement means this run would park one folder while the product wrote another. */
  const places = E.placesMismatch({ ApplicationData: H.places.ApplicationData, LocalApplicationData: H.places.LocalApplicationData,
                                    Desktop: DESKTOP, Programs: START_MENU }, CHILD_ENV);
  if (places.said.length)
    E.refuse("this run's reading of the desk's folders is not Windows's: " + places.said.join("; "),
             "nothing was moved. To run in a scratch home, point USERPROFILE at it with APPDATA and"
             + " LOCALAPPDATA under it; the shell follows USERPROFILE and ignores the other two.");
  /* A RUN THAT DIED HOLDING THIS DESK'S FILES left them here, and parking over them would rename
     a newer desk onto the older one, which Windows does without a word. So the run stops, before
     anything moves, and says where they are. */
  const stale = listing(PARKED);
  if (stale.length)
    E.refuse("a parking folder is already holding " + stale.length + " file(s): " + PARKED + " ("
             + stale.join(", ") + ")",
             "a run of this file died before putting them back. They are this desk's own: move them"
             + " back into " + USERDATA + " by hand, then remove the empty folder. Nothing was moved.");
  if (fs.existsSync(path.join(UPDATER, "installer.parked.exe")))
    E.refuse("a parked installer is already standing: " + path.join(UPDATER, "installer.parked.exe"),
             "a run of this file died before putting it back; rename it to installer.exe by hand."
             + " Nothing was moved.");
  fs.mkdirSync(PARKED, { recursive: true });
  foundBefore = listing(USERDATA).filter(MINE);
  parkedNames = foundBefore.slice();
  /* SET BEFORE THE FIRST MOVE rather than by the caller after park() returns, board item 514:
     the exit handler puts everything back only where this is true, and a throw between the first
     rename and the return would otherwise leave the desk and the shortcuts parked with nothing
     left to put them back. */
  parkedOk = true;
  /* A verified move rather than a bare rename: it is verified after move. */
  for (const n of parkedNames) E.safeMove(path.join(USERDATA, n), path.join(PARKED, n));
  /* THE SHORTCUTS, board item 514, and they are parked for the same reason the desk is. The
     installer writes its shortcut by name, so one of that name already on this desk is
     overwritten by the install and DELETED by the uninstall; on 2026-09-18 that is what happened
     here, and nothing put it back. Parked aside, the installer never meets one, check 1b's "one
     appeared" cannot be satisfied or hidden by a file this run did not make, and 6d2 asserts the
     user's own bytes back at the end. */
  parkedLinks = E.parkNamedShortcuts(SHORTCUT_HOMES, SHORTCUT, PARKED);
  /* The install overwrites the updater's cached copy of the installer, which is a file this run
     did not put there. Same treatment. */
  const cached = path.join(UPDATER, "installer.exe");
  if (fs.existsSync(cached)) {
    E.safeMove(cached, path.join(UPDATER, "installer.parked.exe"));
    updaterParked = true;
  }
}

function unpark() {
  if (unparked) return;
  unparked = true;
  E.realProfileGuard(USERDATA);
  /* WHAT STANDS IN THE PROFILE NOW, out of the way of what goes back. Before this run's first
     write it cannot be the run's own, so it is printed and kept; after, it is the run's desk and
     goes into the lab. Neither is deleted here. */
  const standing = listing(USERDATA).filter(MINE).map(n => path.join(USERDATA, n));
  if (!runWrote) keepAsEvidence(standing, "on the way out, found where this run had written nothing");
  else intoLab(standing);
  for (const n of parkedNames) {
    try { E.safeMove(path.join(PARKED, n), path.join(USERDATA, n)); }
    catch (e) { console.log("       " + n + " could not go back and STAYS PARKED in " + PARKED + ": " + e.message); }
  }
  /* BEFORE THE PARKING FOLDER GOES, since that is where the shortcuts are. Each row carries the
     sha256 of what is at the original path at the end, and 6d2 reads it against the sha256 taken
     when the file was moved: a rename that returned is not a file that came back. */
  restoredLinks = E.restoreNamedShortcuts(parkedLinks);
  /* rmdir, NEVER A RECURSIVE REMOVE. It succeeds only on an empty folder, which is the proof
     that everything went back; a folder still holding anything is this desk's own and stays,
     and 6d reads it. Until 2026-09-24 this was rmSync recursive, and a put-back that failed
     destroyed the file it could not put back. */
  try { fs.rmdirSync(PARKED); } catch (e) {
    if (fs.existsSync(PARKED)) console.log("       the parking folder is not empty and STAYS: " + PARKED + " ("
      + listing(PARKED).join(", ") + ")");
  }
  if (updaterParked) {
    const cached = path.join(UPDATER, "installer.exe");
    /* Standing there now, it is the copy this run's own install made. */
    if (fs.existsSync(cached)) intoLab([cached]);
    try { E.safeMove(path.join(UPDATER, "installer.parked.exe"), cached); }
    catch (e) { console.log("       the parked installer could not go back and stays as installer.parked.exe: " + e.message); }
  }
  lockReleased = E.releaseDeskLock();
}

/* The last resort. E.refuse() and any other process.exit leave a finally unrun, and what would
   be left behind then is this machine's own desk under another name plus a lock nothing clears.
   An exit handler runs synchronously even on process.exit, so the profile comes back either way;
   the finally is still where the CHECK on it is made. */
process.on("exit", () => {
  if (parkedOk) unpark();
  /* AND THE LOCK, which unpark() releases on the ordinary path but which is taken BEFORE the
     files are moved: a refusal between the two - the foreign-copy sweep is exactly there - would
     otherwise leave it held by a process that is gone. Breaking a stale lock is the next taker's
     job and it works, but a lock this run can clear itself should not be left for it. */
  if (lockHeld && !lockReleased) lockReleased = E.releaseDeskLock();
  /* And the lab, for the same reason: E.refuse() exits past the finally, and %TEMP% on this
     machine has filled with abandoned labs from runs that did. rmSync on a folder already
     removed is a no-op, so the normal path is unaffected. */
  if (!KEEP) { try { fs.rmSync(LAB, { recursive: true, force: true }); } catch (x) { /* nothing left to try */ } }
  /* A run that left by E.refuse() past the finally still says what the real installs own now. */
  const diffs = guardEnd();
  if (diffs && diffs.length) console.log("  FAIL 6f what the real installs own CHANGED during this run: " + diffs.map(G.diffLine).join("; "));
});

/* ---- the installer ------------------------------------------------------------------------- */

/* Each setup is asked its identity before it runs, the given one again here, the built one first here. */
function setupOrRefuse(exe) {
  const id = G.setupIdentity(exe), no = G.setupRefusal(id, "desk");
  if (no) E.refuse("the setup is refused before it runs: " + no, exe, "nothing was installed.");
  return id;
}
function buildSetup() {
  const given = process.env.ETIUDA_SETUP_EXE;
  if (given) {
    if (!fs.existsSync(given)) throw new Error("ETIUDA_SETUP_EXE does not exist: " + given);
    return { exe: given, built: 0, id: setupOrRefuse(given) };
  }
  const out = path.join(LAB, "dist");
  const cli = path.join(E.ROOT, "node_modules", "electron-builder", "out", "cli", "cli.js");
  if (!fs.existsSync(cli)) throw new Error("electron-builder is not installed; npm install first");
  const t = Date.now();
  /* Through tools/package.mjs --test-identity, the same config (tools/electron-builder-test.cjs), never electron-builder
     directly: the pack step makes turning.7z (generated, git-ignored) and applies the NSIS template patches, which a direct
     call skips. A desk hides that with leftovers and a clean runner does not (first runner run, 2026-11-13: makensis failed;
     tests/update-install.js took the same fix after run 43222136075). */
  execFileSync(process.execPath, [path.join(E.ROOT, "tools", "package.mjs"), "--test-identity"],
    { cwd: E.ROOT, env: E.unsignedEnv({ ETIUDA_DIST: out }), stdio: "ignore" });
  const found = listing(out).filter(n => /-setup\.exe$/i.test(n));
  if (found.length !== 1) throw new Error(out + " holds " + found.length + " installers; expected 1");
  const exe = path.join(out, found[0]);
  return { exe, built: Math.round((Date.now() - t) / 100) / 10, id: setupOrRefuse(exe) };
}

/* /D must be the LAST parameter and must not be quoted, which is NSIS's rule and not node's, so
   a directory holding a space is refused here rather than mis-parsed there.
   AND /currentuser, WITHOUT WHICH THIS FILE CANNOT RUN ON A DESK THAT HAS THE APP INSTALLED FOR
   ALL USERS. Measured 2026-09-17: a per-machine copy went into C:\Program Files\Etiuda at 07:35,
   and from then on `setup.exe /S` exited 199 having installed nothing, the freshly built
   installer exactly as the dist one. Run with a window, the same installer says why on its own
   first page - "There is already a per-machine installation. Will reinstall/upgrade" - so the
   silent run was choosing the per-machine context, needing elevation it cannot ask for, and
   quitting. /currentuser names the context this file has always MEASURED - the HKCU uninstall
   key at 1b, the user's own Start Menu and Desktop, the per-user association at 1b2 - which the
   installer picked by itself only while no other copy was installed. The uninstaller takes it
   too, because a per-user install writes it into its own UninstallString. */
function installTo(setup, dir) {
  if (/\s/.test(dir)) throw new Error("the install directory holds a space, which /D cannot carry: " + dir);
  execFileSync(setup, ["/S", "/currentuser", "/D=" + dir.replace(/\//g, "\\")], { env: CHILD_ENV, stdio: "ignore", windowsHide: true });
}

/* The uninstaller returns in under a second and finishes in its own time: measured 0.9 s to
   return and 4 s to the folder being gone. So the verdict is the folder, never the exit code. */
async function uninstallFrom(dir, seconds) {
  const un = path.join(dir, UNINSTALLER);
  if (!fs.existsSync(un)) return -1;
  execFileSync(un, ["/S", "/currentuser"], { env: CHILD_ENV, stdio: "ignore", windowsHide: true });
  const limit = seconds === undefined ? 40 : seconds;
  for (let i = 1; i <= limit; i++) {
    await sleep(1000);
    if (!fs.existsSync(dir)) return i;
  }
  return -1;
}

/* ---- launching and driving ------------------------------------------------------------------ */

async function launch(dir, env) {
  port++;
  /* OFF SCREEN, board item 385: this file installs the app and drives the installed copy, and
     nothing it asks is about the window. E.offscreenEnv() is the one place the flag is set.
     `env` is board 462's and nothing else's: the three sample launches hand over
     ETIUDA_TEST_DOCUMENTS so that the one file this app writes into somebody's Documents is
     written into the lab instead. offscreenEnv merges it over the environment.

     The scratch home profile is passed via --user-data-dir into the lab's own folder. */
  const child = E.shellLaunch("tests/reinstall.js", path.join(dir, EXE),
    ["--remote-debugging-port=" + port, "--user-data-dir=" + USERDATA],
    { stdio: ["ignore", "pipe", "pipe"], env: Object.assign({}, CHILD_ENV, E.offscreenEnv(env)), ownsDesk: true });
  live.add(child.pid);
  const said = [];
  child.stdout.on("data", d => said.push(String(d).trim()));
  child.stderr.on("data", d => said.push(String(d).trim()));
  const b = await E.connectShell({ port, child, said, beforeExit: () => killPid(child.pid) });
  const p = (await b.pages())[0];
  await require("./launch-wait.js").waitLaunchGone(p, { who: "tests/reinstall.js launch", ready: "typeof window.E_VERSION === \"string\"" });
  /* The system's own setting for motion is taken out of the question: a runner's Windows can have animations off, and
     html.e-still then stands with no key. */
  await p.emulateMediaFeatures([{ name: "prefers-reduced-motion", value: "no-preference" }]);
  await sleep(3500);
  /* Asked once, of this file's own first launch, and asked of the machine rather than of the
     variable: what the environment carried is not evidence that a window stayed off the screen.
     A helper that cannot look answers measured:false and this reddens. */
  if (!offscreenAsked) {
    offscreenAsked = true;
    /* Board items 613 and 628: off Windows the helper was never able to look, so this is a NOT
       RUN line rather than a failed check, and it is COUNTED as one - a run one check shorter
       than the same run on Windows must not read as the same green. */
    E.offscreenCheck(child.pid, "tests/reinstall.js", check, notRun);
  }
  return {
    b, p, said, pid: child.pid,
    page: async () => (await b.pages())[0],
    stop: async () => { try { b.disconnect(); } catch (x) {} killPid(child.pid); await sleep(1200); },
  };
}

/* WHAT THE APP SAID ABOUT WHERE IT LOOKED, read off its own stdout. Both of these are taken from
   the LAST matching line rather than from a join, because a stdout chunk can carry several lines
   at once and a greedy match over the join reads one line's tail as another's. */
const namedFolderOf = said => {
  const lines = said.join("\n").split("\n").filter(l => /etiuda: catalog folder /.test(l));
  const m = lines.length ? lines[lines.length - 1].match(/etiuda: catalog folder (.+?)\s*$/) : null;
  return m ? m[1] : "";
};
const namedReadOf = said => {
  const lines = said.join("\n").split("\n").filter(l => /catalog read from /.test(l));
  const m = lines.length ? lines[lines.length - 1].match(/catalog read from ([^,]+),/) : null;
  return m ? m[1] : "";
};

const SEEN = () => ({
  booted: typeof window.E_VERSION === "string",
  eHost: document.body.classList.contains("e-host"),
  still: document.documentElement.classList.contains("e-still"),
  cards: document.querySelectorAll("#list .card").length,
  catalogThere: typeof window.E_CATALOG !== "undefined",
  offer: !!document.querySelector("#ecYes"),
  tour: !!document.querySelector("#tourRoot:not([hidden]) #tourCard"),
  door: document.body.classList.contains("e-first-signin"),
  handed: (window.E_CATALOG && window.E_CATALOG.id) || "",
  /* The engine's own reader of the desk's catalog: -1 where it finds none. */
  stored: (c => c ? c.cards.length : -1)(storedCatalog()),
});
/* THE SIGN-IN DOOR STANDS ON EVERY LAUNCH HERE, since a packaged desk cannot be signed in by a test, and it holds the tour
   and the catalog offer. So no offer is accepted in this file: the handed catalog is stored by the engine's own functions,
   the ones an accepted offer ends in, and is read back by the engine's own reader. */
const STORE_HANDED = () => storeCatalog(normaliseCatalog(catalogFromV2(window.E_CATALOG)));

/* The same route through the interface that shell-smoke's check 3b drives: the menu, the fold
   and the segment, so the key is written by the app rather than by a call from outside it. */
const DRIVE_BLUR_OFF = async () => {
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const btn = document.getElementById("settingsBtn");
  if (!btn) return { step: "no settings button" };
  btn.click(); await wait(400);
  const item = document.querySelector('#settingsMenu [data-act="settings"]');
  if (!item) return { step: "no Settings item in the menu" };
  item.click(); await wait(900);
  /* The older copy under test still opens Settings as a dialog with folds; this tree opens it as a screen tab. */
  const sec = document.querySelector('#screenHost [data-sx="appearance"]');
  const fold = sec ? null : document.querySelector('#modalCard details.acc[data-acc="appearance"]');
  if (!sec && !fold) return { step: "no appearance section or fold" };
  if (sec) sec.click(); else if (!fold.open) fold.querySelector("summary").click();
  await wait(500);
  const off = document.querySelector((sec ? "#screenHost" : "#modalCard") + ' [data-seg="motion"] button[data-val="off"]');
  if (!off) return { step: "no Off in the animations segment" };
  off.click(); await wait(700);
  return { step: "clicked", still: document.documentElement.classList.contains("e-still") };
};

/* ---- the run --------------------------------------------------------------------------------- */

const FIX = E.fixtures("catalogEc").catalogEc;
const FIXTURE_CARDS = (() => {
  const doc = JSON.parse(fs.readFileSync(FIX, "utf8"));
  if (+doc.format !== 2 || doc.kind !== "etiuda-catalog") E.refuse("the fixture is not a format 2 catalog document: " + FIX);
  return doc.cards.length;
})();

const PROG1 = path.join(LAB, "prog1");
const PROG2 = path.join(LAB, "prog2");
let regBefore = [], smBefore = [], dtBefore = [];
let assocBefore = {};
let newKey = "", lnkSm = "", lnkDt = "";

(async () => {
  if (process.platform !== "win32") E.refuse("this instrument drives a Windows installer and this is " + process.platform);
  fs.writeFileSync(REG_PS1, REG_KEYS, "utf8");
  fs.writeFileSync(KEY_PS1, REG_ONE, "utf8");
  fs.writeFileSync(PROC_PS1, LAB_PROCS, "utf8");
  fs.writeFileSync(ASSOC_PS1, ASSOC, "utf8");
  fs.writeFileSync(FOREIGN_PS1, FOREIGN, "utf8");

  phase("[0/6] the lab, and the profile parked aside");
  /* park() sets parkedOk itself, before the first rename: it used to be set here, on the line
     after, and a throw inside park() between two renames left the exit handler with nothing to
     put back. */
  park();
  note("the user-data folder is " + USERDATA);
  note("parked " + parkedNames.length + " file(s) of the desk's own into " + PARKED
    + (parkedNames.length ? ": " + parkedNames.join(", ") : ""));
  note("parked " + parkedLinks.length + " shortcut(s) named " + SHORTCUT + " into the same folder"
    + (parkedLinks.length ? ": " + parkedLinks.map(p => p.what).join(", ") : "; this desk had none"));
  const setup = buildSetup();
  note((setup.built ? "built the installer in " + setup.built + "s: " : "given the installer: ")
    + setup.exe + ", " + fs.statSync(setup.exe).size + " bytes, sha256 " + sha256Of(setup.exe).slice(0, 16)
    + "; it is the test build " + setup.id.productName + " / " + setup.id.appId);
  regBefore = uninstallKeys();
  assocBefore = assoc("." + T.ext);
  smBefore = listing(START_MENU);
  dtBefore = listing(DESKTOP);
  const updaterBefore = fs.existsSync(path.join(UPDATER, "installer.exe"));
  check(listing(USERDATA).filter(MINE).length === 0 && !fs.existsSync(deskFile()),
    "0a the run starts with no desk and no catalog file in the profile: "
    + JSON.stringify(listing(USERDATA).filter(MINE)) + ", so nothing below can be reading a desk"
    + " that was already there"
    + (listing(USERDATA).filter(MINE).length
       ? ". Something wrote into the profile between park() and here; a copy of the app on the real"
         + " profile now: " + JSON.stringify(foreignEtiuda()) : ""));
  /* AND THE RUN STOPS THERE. Measured: another session's `electron .` wrote a desk into
     the profile while this file's installer was building, and the run went on to report eight red
     checks of which six were that one desk - the offer never came up because the stray desk
     carried a refusal, so no catalog was stored, so nothing survived the reinstall. A verdict
     made of somebody else's settings is worse than no verdict, and NO_VERDICT is what this is. */
  /* AND WHAT APPEARED IS EVIDENCE, board carve A of 2026-09-24. It has happened on two days and
     this used to delete it having logged the name alone, so what wrote it is unknown. Printed
     first - the envelope names the writer - then kept beside the parking folder, where the way
     out cannot reach it. */
  const intruders = listing(USERDATA).filter(MINE);
  if (intruders.length) {
    keepAsEvidence(intruders.map(n => path.join(USERDATA, n)), "0a found, before this run wrote anything");
    E.refuse("the profile is not this run's own: " + JSON.stringify(intruders)
             + " appeared in " + USERDATA + " after this run parked what it found",
             "a copy of the app on the real profile now: " + JSON.stringify(foreignEtiuda()),
             "the files this run parked go back from " + PARKED + " on the way out. What appeared is"
             + " printed above and KEPT, not deleted, in " + EVIDENCE + ": look at its app and saved"
             + " to see what wrote it, and remove it by hand once it has been read.",
             "wait for whatever is driving Etiuda on this desk, then run again.");
  }

  /* THE SAME QUESTION ASKED OF THE SHORTCUTS, board item 514. 0a says the profile holds no desk
     this run did not write; this says neither place the installer writes a shortcut holds one of
     that name. Without it, 1b's "exactly one appeared" is two readings at once - the installer
     made none, or it overwrote one that was already there - and on 2026-09-18 it was the second,
     read as the first, with the user's own file destroyed by the uninstall that followed. */
  const linksLeft = SHORTCUT_HOMES.filter(h => fs.existsSync(path.join(h.dir, SHORTCUT)));
  check(linksLeft.length === 0,
    "0a2 and no shortcut named " + JSON.stringify(SHORTCUT) + " is left in either place the"
    + " installer writes one: " + parkedLinks.length + " parked aside into " + PARKED + " ("
    + (parkedLinks.length ? parkedLinks.map(p => p.what + " -> " + path.basename(p.to)).join(", ")
                          : "this desk had none")
    + "), " + linksLeft.length + " still standing"
    + (linksLeft.length ? ": " + linksLeft.map(h => path.join(h.dir, SHORTCUT)).join(", ") : "")
    + ". So what 1b reads is a shortcut this run's own installer made, and 6d2 puts back what was"
    + " taken, byte for byte");

  /* THE PIN, and the whole of board item 388. Every other launch in the harness pins the catalog
     folder and this one did not; it did not need to while Documents\Etiuda was empty, and on
     2026-09-15 it was not, so the installed app read the desk's own live catalog and the run
     refused at 2a. The pin goes in AFTER 0a, because 0a's subject is what was in the profile
     before this run touched it, and the pin is this run touching it. From here on a desk file in
     the profile is the run's own, and the way out moves it into the lab rather than keeping it. */
  runWrote = true;
  E.pinCatalogFolder(USERDATA, LABCAT);
  const pinned = deskKeys();
  check(pinned[E.CATALOG_FOLDER_KEY] === LABCAT && Object.keys(pinned).length === 1
        && listing(LABCAT).length === 0,
    "0b and the catalog folder is pinned at a folder of the lab's own, through the product's own"
    + " desk key: " + E.CATALOG_FOLDER_KEY + " = " + JSON.stringify(LABCAT) + ", the only key in"
    + " the desk this run wrote (" + Object.keys(pinned).length + "), and the folder is empty ("
    + listing(LABCAT).length + " entries). So the head of the shell's search order is a folder"
    + " nobody else writes, Documents\\Etiuda is out of it, and the fixture below is still found"
    + " in the profile where this run puts it");
  note(regBefore.length + " HKCU uninstall key(s), " + smBefore.length + " Start Menu entry(ies), "
    + dtBefore.length + " Desktop entry(ies) before the install; the updater's cached installer "
    + (updaterBefore ? "was already there and is parked" : "was absent"));

  /* ---- 1: the first install ----------------------------------------------------------------- */

  phase("[1/6] the first install, silent");
  let t = Date.now();
  installTo(setup.exe, PROG1);
  const installed = listing(PROG1);
  check(installed.indexOf(EXE) > -1 && installed.indexOf(UNINSTALLER) > -1
        && fs.existsSync(path.join(PROG1, "resources", "app.asar")),
    "1a a silent install put the app in a folder of this run's own in "
    + Math.round((Date.now() - t) / 100) / 10 + "s: " + installed.length + " entries in " + PROG1
    + ", " + EXE + " and the uninstaller among them");

  const regNew = added(regBefore, uninstallKeys());
  const smNew = added(smBefore, listing(START_MENU));
  const dtNew = added(dtBefore, listing(DESKTOP));
  newKey = regNew[0] || "";
  lnkSm = smNew[0] || "";
  lnkDt = dtNew[0] || "";
  const keyFacts = newKey ? uninstallKey(newKey) : {};
  const keyNames = String(keyFacts.un || "").toLowerCase().indexOf(PROG1.toLowerCase().replace(/\//g, "\\")) > -1;
  /* BY NAME, NOT BY COUNT, board item 514. A count of added entries says a file appeared; it does
     not say the installer made the shortcut it is supposed to make, and where one of that name
     was already there the count reads zero for a shortcut that exists. 0a2 has taken the second
     reading away - neither place held one - so `made` below is the installer's own work, and this
     line says which of the two an empty place would be. */
  const madeSm = fs.existsSync(path.join(START_MENU, SHORTCUT));
  const madeDt = fs.existsSync(path.join(DESKTOP, SHORTCUT));
  check(regNew.length === 1 && smNew.length === 1 && dtNew.length === 1 && keyNames
        && madeSm && madeDt && smNew[0] === SHORTCUT && dtNew[0] === SHORTCUT,
    "1b and outside it, exactly one of each: HKCU key " + JSON.stringify(newKey) + ", whose"
    + " UninstallString names this run's own install folder (" + keyNames + ") and whose"
    + " DisplayVersion is " + JSON.stringify(keyFacts.ver || null) + "; Start Menu "
    + JSON.stringify(lnkSm) + ", Desktop " + JSON.stringify(lnkDt)
    + ". The two shortcuts are named " + JSON.stringify(SHORTCUT) + " and they are this install's"
    + " own: the Start Menu " + (madeSm ? "holds one" : "HOLDS NONE") + " and the Desktop "
    + (madeDt ? "holds one" : "HOLDS NONE") + ", where 0a2 left both places empty of that name, so"
    + " an empty place here is an installer that made no shortcut and never a file that was"
    + " already there. This is the control for 3b to 3d: those absences are a removal, not a thing"
    + " never made");
  const assocAfter = assoc("." + T.ext);
  check(assocPointsAt(assocAfter, PROG1),
    "1b2 and the installer registered ." + T.ext + " to this run's own copy: ProgId "
    + JSON.stringify(assocAfter.prog || null) + ", open command " + JSON.stringify(assocAfter.cmd || null)
    + (assocBefore.cmd ? "; this machine already carried " + JSON.stringify(assocBefore.cmd) + " before the run" : "")
    + ". This is the control for 3b2: that absence is a removal rather than a thing never made");
  check(String(keyFacts.loc || "").toLowerCase() === PROG1.toLowerCase().replace(/\//g, "\\"),
    "1b3 and that key names the install folder in InstallLocation, where Add or remove programs and"
    + " most tooling look for it: " + JSON.stringify(keyFacts.loc || null) + " against " + PROG1
    + ". electron-builder writes InstallLocation into its own key and not into this one; what puts"
    + " it here is shell/installer.nsh, so this check is that file still being included");

  const inAsar = crypto.createHash("sha256")
    .update(asar.extractFile(path.join(PROG1, "resources", "app.asar"), "engine/etiuda.html")).digest("hex");
  const names = asar.listPackage(path.join(PROG1, "resources", "app.asar"))
    .map(n => n.split(path.sep).join("/").replace(/^\//, "")).filter(n => n.indexOf(".") > -1).sort();
  check(inAsar === E.sha256(E.ENGINE_PATH)
        && names.join(",") === "engine/etiuda.csp.json,engine/etiuda.html,package.json,shell/clip-suggest.cjs,shell/desk-ai.cjs,shell/desk-reset.cjs,shell/embed/core.cjs,shell/embed/suggest.cjs,shell/embed/worker.cjs,shell/etiuda-tray.png,shell/etiuda.ico,shell/main.js,shell/page-watch.cjs,shell/picker-host.cjs,shell/policy-read.cjs,shell/preload.js,shell/proxy-net.cjs,shell/relay/blob.cjs,shell/relay/channel.cjs,shell/sample-catalog.ec,shell/sync/store.cjs,shell/sync/sync.cjs,shell/tray.cjs,shell/win-proxy.cjs",
    "1c what got installed is what was built: the asar holds the twenty-four allowlisted files and the"
    + " engine inside it is the engine in the tree, sha256 " + inAsar.slice(0, 16));

  /* THE CACHE IS NOW TAKEN BACK AT INSTALL TIME, board item 364, and this check was the opposite
     one until then: electron-builder copies the whole setup.exe to LOCALAPPDATA for an updater
     this product does not have, and offers no switch to stop the copy, so customInstall in
     shell/installer.nsh deletes it and removes the folder. The folder is only asserted where this
     run parked nothing into it, since a parked file is this run's own and would keep it alive. */
  const cached = path.join(UPDATER, "installer.exe");
  check(!fs.existsSync(cached) && (updaterParked || !fs.existsSync(UPDATER)),
    "1d and the install leaves no cached copy of the installer behind it: " + cached + " is "
    + (fs.existsSync(cached) ? fs.statSync(cached).size + " bytes" : "absent") + " against the "
    + fs.statSync(setup.exe).size + " bytes of the installer, and " + UPDATER + " is "
    + (fs.existsSync(UPDATER) ? "still there" : "gone")
    + (updaterParked ? ", which this run's own parked file keeps alive" : ""));

  /* THE SAMPLE SHIPS WHERE ETIUDA IS INSTALLED, and Documents\Etiuda is read beside it (two
     folders): a first run gives that folder a copy, once per desk
     and a file in Documents\Etiuda with exactly the sample's name is always the one
     read, the Library listing the name once. These legs are where that can be driven against a
     real install.
     TWO THINGS THIS RUN HAS TO DO TO ITSELF FIRST, each undone before phase 2:
       - the pin goes, because the shipped folder is read only beside the DEFAULT catalog folder,
         and a pinned run is a run the sample never reaches. E.pinCatalogFolder puts it back below;
       - Documents becomes the lab's, through ETIUDA_TEST_DOCUMENTS, and the app is asked which
         folder it searched before anything is read of it. If that is not the lab's, the run stops
         rather than reports: a leg reading somebody's own folder would be a verdict made of their
         catalog. */
  const sampleInAsar = asar.extractFile(path.join(PROG1, "resources", "app.asar"), "shell/" + SAMPLE);
  const sampleFile = path.join(DOCS_ETIUDA, SAMPLE);
  const shippedAt = prog => path.join(prog, "resources", "app.asar", "shell", SAMPLE);
  firstRunDesk();
  let s0 = await launch(PROG1, { ETIUDA_TEST_DOCUMENTS: LABDOCS });
  const seedFolder = namedFolderOf(s0.said);
  const seedInLab = (() => { try { return !!seedFolder && E.inside(LABDOCS, seedFolder); } catch (x) { return false; } })();
  if (!seedInLab) {
    await s0.stop();
    throw new Error("the launch for the two folders searched " + JSON.stringify(seedFolder) + ", which is"
      + " not inside " + LABDOCS + ", so ETIUDA_TEST_DOCUMENTS was not honoured and the sample"
      + " legs would be reading a folder of this machine's own");
  }
  await sleep(2200);
  const seeded = await s0.p.evaluate(SEEN);
  /* Windows answers one path in more than one spelling, so the two are compared resolved and
     folded rather than as the strings each side happened to write. */
  const samePath = (a, b) => !!a && !!b && path.resolve(a).toLowerCase() === path.resolve(b).toLowerCase();
  const seedRead = namedReadOf(s0.said);
  const givenCopy = listing(DOCS_ETIUDA).join(",") === SAMPLE && fs.readFileSync(sampleFile).equals(sampleInAsar);
  check(givenCopy && sampleInAsar.length > 0 && samePath(seedRead, sampleFile),
    "1e a first run gives Documents\\Etiuda the sample the installer carries, byte for byte ("
    + JSON.stringify(listing(DOCS_ETIUDA)) + ", same bytes " + givenCopy + "), and reads that copy: the shell read "
    + JSON.stringify(seedRead) + ", the asar holding " + sampleInAsar.length + " bytes of it");
  check(seeded.door === true && seeded.offer === false && seeded.tour === false && seeded.catalogThere === true
        && seeded.cards === 0 && seeded.stored === -1,
    "1f and a first run opens at the sign-in door, the sample handed over but neither loaded nor offered: the door is up ("
    + seeded.door + "), the offer is not (" + seeded.offer + "), nor the tour (" + seeded.tour + "), window.E_CATALOG"
    + " is there (" + seeded.catalogThere + "), " + seeded.cards + " cards are on screen and the desk stores " + seeded.stored);
  await s0.stop();
  const keys1 = deskKeys();
  E.pinCatalogFolder(USERDATA, LABCAT);
  const keys1b = deskKeys();
  check(keys1[SAMPLE_KEY] === "1" && listing(DOCS_ETIUDA).join(",") === SAMPLE && keys1b[E.CATALOG_FOLDER_KEY] === LABCAT,
    "1g the desk remembers the copy it gave, so a later run gives none: " + SAMPLE_KEY + " "
    + JSON.stringify(keys1[SAMPLE_KEY]) + " among " + Object.keys(keys1).length
    + " key(s) the app wrote, the folder holding " + JSON.stringify(listing(DOCS_ETIUDA)) + ", and the pin goes back ("
    + Object.keys(keys1b).join(", ") + "), so phase 2 runs exactly as it did before this leg existed");
  // The copy goes, so that 1h's first run finds a folder holding only the deployment's own catalog.
  E.realProfileGuard(sampleFile);
  fs.rmSync(sampleFile, { force: true });

  /* 1h AND 1i: THE DESK THAT ALREADY HOLDS A CATALOG, board item 497. The sample is a special
     catalog rather than a stand-in for a missing one: it is read whatever else is there, and it is
     never opened in another catalog's place. And it is the SHIPPED BYTES that make it special, so a
     copy carrying one character more is an ordinary catalog again and wins or loses on its date
     like any other file.
     THE DEPLOYMENT'S CATALOG HERE IS MADE FROM THE ASAR'S OWN SAMPLE - a new id, a new name, the
     first twelve cards - so this lab holds nobody's content but ours, and it is dated six hours
     back so that "newest wins" would take the sample if the rule were not there. */
  const deskEc = path.join(DOCS_ETIUDA, "desk-notes.ec");
  const deskDoc = JSON.parse(sampleInAsar.toString("utf8"));
  deskDoc.id = "desk-notes"; deskDoc.name = "Desk notes"; delete deskDoc.sample;
  deskDoc.cards = deskDoc.cards.slice(0, 12);
  /* A link to a card outside the twelve goes, since the engine refuses a catalog that names a card it does not hold. */
  const kept12 = new Set(deskDoc.cards.map(c => c.id));
  for (const c of deskDoc.cards) if (Array.isArray(c.next)) {
    c.next = c.next.filter(n => kept12.has(n.to));
    if (!c.next.length) delete c.next;
  }
  E.realProfileGuard(deskEc);
  fs.writeFileSync(deskEc, JSON.stringify(deskDoc), "utf8");
  const sixHoursBack = (Date.now() - 6 * 3600 * 1000) / 1000;
  fs.utimesSync(deskEc, sixHoursBack, sixHoursBack);
  /* A first run again, and the pin goes with it. Put back at the foot of these legs, with every
     key the app wrote, exactly as 1g leaves it. */
  firstRunDesk();
  let s2 = await launch(PROG1, { ETIUDA_TEST_DOCUMENTS: LABDOCS });
  const takenFolder = namedFolderOf(s2.said);
  if (!samePath(takenFolder, DOCS_ETIUDA)) {
    await s2.stop();
    throw new Error("the launch for board 497 searched " + JSON.stringify(takenFolder) + " rather"
      + " than " + DOCS_ETIUDA + ", so nothing below would measure the sample");
  }
  const takenRead = namedReadOf(s2.said);
  const takenHanded = (await s2.p.evaluate(SEEN)).handed;
  const LIB_ROWS = async pg => pg.evaluate(async () => {
    const wait = ms => new Promise(r => setTimeout(r, ms));
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    await wait(300);
    if (typeof openManage === "function") openManage();
    await wait(2000);
    return [...document.querySelectorAll("#mgCatList .ec-row")].map(r => ({
      name: (r.querySelector(".ec-name b") || {}).textContent || "",
      tags: [...r.querySelectorAll(".ec-tag")].map(t => t.textContent),
      copy: (r.querySelector("[data-ec-copy]") || { getAttribute: () => "" }).getAttribute("data-ec-copy"),
      load: !!r.querySelector("button[data-ec-load]"),
    }));
  });
  const takenRows = await LIB_ROWS(s2.p);
  await s2.stop();
  check(listing(DOCS_ETIUDA).join(",") === "desk-notes.ec," + SAMPLE
        && samePath(takenRead, deskEc) && takenHanded === "desk-notes",
    "1h a first run whose Documents\\Etiuda ALREADY holds a catalog gives the sample beside it and does"
    + " not open it: the folder holds " + JSON.stringify(listing(DOCS_ETIUDA))
    + ", the file the shell read last is " + JSON.stringify(takenRead) + ", so the engine did not refuse it, and the page was handed "
    + JSON.stringify(takenHanded) + ", the folder's own " + deskDoc.cards.length
    + "-card file dated six hours back - the shipped sample is newer and is still not the one that loads");
  check(takenRows.length === 2 && takenRows[0].name === "desk-notes.ec"
        && takenRows[1].name === "sample-catalog.ec" && takenRows[1].copy === ""
        && takenRows[1].tags.indexOf("Newer") < 0 && takenRows[1].load === true,
    "1h2 and the Library lists the copy it gave, once and last, as a plain row, since it is byte for byte the shipped copy: " + JSON.stringify(takenRows)
    + " - the sample is at the foot of the list however new its file is, it is not called an"
    + " update to what is loaded, and its Load button is the ordinary one every other row has."
    + " The list's ORDER is what says it is recognised: 1i below moves it to the head by"
    + " changing one byte of it");

  /* 1i: one byte more, which is the smallest edit there is, in a file of exactly the sample's name
     put into Documents\Etiuda. It is read in place of the shipped one, and being no longer what
     shipped it competes on its date. */
  E.realProfileGuard(sampleFile);
  fs.writeFileSync(sampleFile, sampleInAsar.toString("utf8") + " ", "utf8");
  const editedNewer = fs.statSync(sampleFile).mtimeMs > fs.statSync(deskEc).mtimeMs;
  let s3 = await launch(PROG1, { ETIUDA_TEST_DOCUMENTS: LABDOCS });
  const editedRead = namedReadOf(s3.said);
  const editedRows = await LIB_ROWS(s3.p);
  await s3.stop();
  check(editedNewer && samePath(editedRead, sampleFile)
        && listing(DOCS_ETIUDA).join(",") === "desk-notes.ec,sample-catalog.ec"
        && editedRows.length === 2 && (editedRows[0] || {}).name === "sample-catalog.ec"
        && (editedRows[0] || {}).copy === "",
    "1i a file of the sample's name in Documents\\Etiuda is read INSTEAD of the shipped one, and edited it"
    + " stops being special: one byte added and it is the newest file in the folder (" + editedNewer
    + "), so the shell reads " + JSON.stringify(editedRead) + " rather than the deployment's own, and"
    + " the Library lists it once, at the HEAD, as a plain row of this folder's: no line says it comes with Etiuda Desk or"
    + " takes the shipped copy's place (2a6917dc) - " + JSON.stringify(editedRows));

  /* The folder and the pin go back exactly as 1g left them, so phase 2 runs as it always has. */
  E.realProfileGuard(deskEc);
  fs.rmSync(deskEc, { force: true });
  E.realProfileGuard(sampleFile);
  fs.rmSync(sampleFile, { force: true });
  E.pinCatalogFolder(USERDATA, LABCAT);
  if (listing(DOCS_ETIUDA).length || deskKeys()[SAMPLE_KEY] !== "1"
      || deskKeys()[E.CATALOG_FOLDER_KEY] !== LABCAT)
    throw new Error("board 497's legs did not put the lab back: " + JSON.stringify(listing(DOCS_ETIUDA))
      + " in the folder, desk " + JSON.stringify(deskKeys()));

  /* ---- 2: a key and a catalog written through the running app -------------------------------- */

  phase("[2/6] a key and a catalog, written through the app");
  E.realProfileGuard(path.join(USERDATA, "etiuda-catalog.ec"));
  fs.copyFileSync(FIX, path.join(USERDATA, "etiuda-catalog.ec"));
  let s = await launch(PROG1);
  const readLine = s.said.filter(l => /catalog read from /.test(l)).join(" | ");
  const namedPath = (readLine.match(/catalog read from ([^,]+),/) || [])[1] || "";
  /* inside() resolves both sides, so a path that does not exist throws rather than answering
     false; the question here is which FOLDER the shell named, and a missing file is a no. */
  const namedHere = (() => { try { return !!namedPath && E.inside(USERDATA, namedPath); } catch (x) { return false; } })();
  check(namedHere,
    "2a the shell read the catalog out of the folder this run parked, and said so: "
    + JSON.stringify(namedPath) + " is inside " + USERDATA
    + ". So every desk reading below is of this machine's own profile and not of a lab folder");
  /* The pin read back off the running app rather than off the file this process wrote: the shell
     prints the folder it will search first, and a pin that did not survive the boot would print
     Documents\Etiuda here while everything else still looked well. */
  const folderLine = s.said.filter(l => /etiuda: catalog folder /.test(l)).join(" | ");
  const namedFolder = (folderLine.match(/etiuda: catalog folder (.+)$/) || [])[1] || "";
  check(namedFolder === LABCAT,
    "2a2 and the installed app searched the pinned folder first, and said so on its own output: "
    + JSON.stringify(namedFolder) + " against the " + JSON.stringify(LABCAT) + " this run pinned."
    + " That is the desk's default folder out of the search order, read back from the app rather"
    + " than from the file this process wrote");
  if (!namedHere) {
    await s.stop();
    throw new Error("the app's user-data folder is not " + USERDATA + ", so nothing below would measure"
      + " anything; it named " + JSON.stringify(namedPath));
  }

  const stood = await s.p.evaluate(SEEN);
  const took = await s.p.evaluate(STORE_HANDED);
  await sleep(900);
  const land = await s.p.evaluate(SEEN);
  check(stood.door === true && stood.offer === false && stood.stored === -1 && took === true && land.stored === FIXTURE_CARDS,
    "2b the door holds the offer (door " + stood.door + ", offer " + stood.offer + ", " + stood.stored + " stored), and the handed"
    + " catalog, stored by the engine's own functions (" + took + "), is read back by its own reader: " + land.stored
    + " cards against the fixture's " + FIXTURE_CARDS);

  const drive = await (await s.page()).evaluate(DRIVE_BLUR_OFF);
  await sleep(900);
  check(drive.step === "clicked" && land.still === false && drive.still === true,
    "2c and a key was written the way a person writes one, through the menu, the fold and the"
    + " blur segment: " + JSON.stringify(drive) + ", html.e-still " + land.still + " before it");
  await s.stop();

  const keys2 = deskKeys();
  const inDesk = cardsInDesk();
  const deskBytes = fs.statSync(deskFile()).size;
  const sha2 = sha256Of(deskFile());
  check(inDesk === FIXTURE_CARDS && keys2.eMotionOff === "1",
    "2d both are in desk.json on disk, read by this process: the stored catalog parses to "
    + inDesk + " cards and eMotionOff is " + JSON.stringify(keys2.eMotionOff) + ", among "
    + Object.keys(keys2).length + " key(s) in " + deskBytes + " bytes, sha256 " + sha2.slice(0, 16));
  /* The app writes the desk WHOLE from the engine's own keys, so the pin survives only because
     it is an ordinary engine key rather than a second settings file. If that ever stops being
     true, every launch from here on reads Documents\Etiuda and 4b would be the first to know,
     which is two phases too late to name the cause. */
  check(keys2[E.CATALOG_FOLDER_KEY] === LABCAT,
    "2d2 and the pin came back out of the app's own save: " + E.CATALOG_FOLDER_KEY + " = "
    + JSON.stringify(keys2[E.CATALOG_FOLDER_KEY] || null) + " in the desk the app wrote, so the"
    + " launches below still search the lab folder and not this desk's own");

  intoLab([path.join(USERDATA, "etiuda-catalog.ec")]);
  check(!fs.existsSync(path.join(USERDATA, "etiuda-catalog.ec")),
    "2e the catalog FILE is then moved out of the profile into the lab, so after the reinstall the"
    + " only place cards can come from is the desk");

  /* ---- 3: the uninstall ---------------------------------------------------------------------- */

  phase("[3/6] the uninstall");
  const gone = await uninstallFrom(PROG1);
  check(gone > 0 && !fs.existsSync(PROG1),
    "3a the install folder is gone " + gone + "s after a silent uninstall returned: " + PROG1);
  check(uninstallKeys().indexOf(newKey) < 0,
    "3b the HKCU uninstall key it made is gone: " + JSON.stringify(newKey));
  const assocGone = assoc("." + T.ext);
  check(!assocPointsAt(assocGone, PROG1),
    "3b2 and no ." + T.ext + " double-click would start this run's copy any more: the open command is now "
    + JSON.stringify(assocGone.cmd || null) + ", which does not name " + PROG1);
  check(listing(START_MENU).indexOf(lnkSm) < 0,
    "3c the Start Menu entry is gone: " + JSON.stringify(lnkSm));
  check(listing(DESKTOP).indexOf(lnkDt) < 0,
    "3d the Desktop entry is gone: " + JSON.stringify(lnkDt));
  check(labProcesses() === 0,
    "3e and no process of the lab is running: " + labProcesses());
  const sha3 = sha256Of(deskFile());
  const bytes3 = fs.existsSync(deskFile()) ? fs.statSync(deskFile()).size : -1;
  check(sha3 === sha2 && bytes3 === deskBytes,
    "3f the desk is untouched by the uninstall, byte for byte: sha256 " + String(sha3).slice(0, 16)
    + " over " + bytes3 + " bytes now, against " + sha2.slice(0, 16) + " over " + deskBytes
    + " bytes at 2d" + (sha3 === null ? " (the file is not there at all)" : ""));
  check(!fs.existsSync(cached),
    "3g and there is still no cached installer at " + cached + ": "
    + (fs.existsSync(cached) ? fs.statSync(cached).size + " bytes appeared" : "absent")
    + ". 1d took it at install time, so the uninstall has nothing to remove and nothing puts it back");

  /* ---- 4: the second install, and the read-back ---------------------------------------------- */

  phase("[4/6] the second install, and what the app finds");
  t = Date.now();
  installTo(setup.exe, PROG2);
  check(fs.existsSync(path.join(PROG2, EXE)) && sha256Of(deskFile()) === sha2,
    "4a the second install went into a folder of its own in " + Math.round((Date.now() - t) / 100) / 10
    + "s and did not touch the desk either: sha256 still " + String(sha256Of(deskFile())).slice(0, 16));

  s = await launch(PROG2);
  const back = await s.p.evaluate(SEEN);
  check(!back.catalogThere && s.said.some(l => /no catalog found/.test(l)),
    "4b the app comes up with no catalog file anywhere: window.E_CATALOG is "
    + (back.catalogThere ? "present" : "undefined") + " and the shell says so on its own output");
  check(back.stored === FIXTURE_CARDS,
    "4c and the engine reads the cards out of the desk anyway: " + back.stored + " against the "
    + FIXTURE_CARDS + " that were stored");
  const keys4 = deskKeys();
  check(back.still === true && keys4.eMotionOff === "1",
    "4d and the key is in effect, not merely on disk: html.e-still " + back.still
    + " with eMotionOff " + JSON.stringify(keys4.eMotionOff) + " in the file");
  const changed = Object.keys(keys2).filter(k => keys4[k] !== keys2[k]);
  const addedKeys = Object.keys(keys4).filter(k => !(k in keys2));
  check(changed.length === 0,
    "4e every key the first install left is still there and still equal: " + Object.keys(keys2).length
    + " key(s) compared one by one, " + changed.length + " changed"
    + (addedKeys.length ? ", and this run's boot added " + addedKeys.length + ": " + addedKeys.join(", ") : ""));
  await s.stop();

  /* AND THE REINSTALLED APP READS ITS OWN SAMPLE, writing nothing: the desk it found has given the
     sample once already (1g's key, carried since), so an empty Documents\Etiuda stays empty and the
     sample the new install carries is what is read, out of that install. Taken AFTER 4e on purpose - the pin has to come out of
     the desk for the shipped folder to be read at all, and 4e's subject is the desk the reinstall
     found.
     AND ITS TWIN, 4g, because 4f would pass for any app that reads its asar: the same install and
     the same launch with a file of the sample's name in the folder, one byte longer, and that file
     is what is read. Without it, an ETIUDA_TEST_DOCUMENTS that was quietly ignored would read as
     "the shipped copy won". */
  const unpin = keys => { const k = Object.assign({}, keys); delete k[E.CATALOG_FOLDER_KEY]; return k; };
  const writeDesk = keys => fs.writeFileSync(deskFile(), JSON.stringify({ kind: "etiuda-desk",
    schema: 1, app: "harness", saved: new Date().toISOString(), keys: keys }), "utf8");
  writeDesk(unpin(keys4));
  s = await launch(PROG2, { ETIUDA_TEST_DOCUMENTS: LABDOCS });
  const backFolder = namedFolderOf(s.said);
  if (!samePath(backFolder, DOCS_ETIUDA)) {
    await s.stop();
    throw new Error("the launch for the two folders searched " + JSON.stringify(backFolder) + " rather than "
      + DOCS_ETIUDA + ", so nothing below would measure the sample");
  }
  const again = await s.p.evaluate(SEEN);
  const againRead = namedReadOf(s.said);
  await s.stop();
  check(!fs.existsSync(sampleFile) && listing(DOCS_ETIUDA).length === 0
        && again.catalogThere === true && samePath(againRead, shippedAt(PROG2)),
    "4f the reinstalled app, on an empty " + DOCS_ETIUDA + " it can write to, writes nothing there ("
    + listing(DOCS_ETIUDA).length + " entries) and reads the sample its own install carries: "
    + JSON.stringify(againRead) + ", E_CATALOG " + again.catalogThere);
  E.realProfileGuard(sampleFile);
  fs.writeFileSync(sampleFile, sampleInAsar.toString("utf8") + " ", "utf8");
  writeDesk(unpin(keys4));
  s = await launch(PROG2, { ETIUDA_TEST_DOCUMENTS: LABDOCS });
  const twinRead = namedReadOf(s.said);
  await s.stop();
  check(samePath(twinRead, sampleFile),
    "4g and the twin that gives 4f its teeth: the same install and the same launch with a file of the"
    + " sample's name in the folder, one byte longer, and that file is what is read: " + JSON.stringify(twinRead));
  E.realProfileGuard(sampleFile);
  fs.rmSync(sampleFile, { force: true });

  /* ---- 5: the control ------------------------------------------------------------------------ */

  phase("[5/6] the control: the same app, the desk wiped");
  intoLab(listing(USERDATA).filter(MINE).map(n => path.join(USERDATA, n)));
  check(listing(USERDATA).filter(MINE).length === 0,
    "5a the desk and its backups are moved out into the lab and nothing of the app's own is left in the profile: "
    + JSON.stringify(listing(USERDATA).filter(MINE)));
  /* The wipe takes the pin with it, and an unpinned launch here would read Documents\Etiuda and
     find this desk's live catalog, which is the one way this control could pass for the wrong
     reason: cards on screen that came from somebody's own folder. Written back AFTER 5a, so 5a
     still measures the wipe, and the launch below starts from a desk holding the pin and nothing
     else. 5b's subject is what the app does with no catalog and no keys, and one key naming an
     empty folder is the absence of both. */
  E.pinCatalogFolder(USERDATA, LABCAT);
  s = await launch(PROG2);
  const bare = await s.p.evaluate(SEEN);
  check(bare.booted && bare.cards === 0 && bare.stored === -1 && !bare.catalogThere && bare.still === false
        && Object.keys(deskKeys()).indexOf("eCatalog") < 0,
    "5b the same installed app, with the desk gone but for the pin, shows " + bare.cards
    + " cards, " + bare.stored + " stored, and html.e-still " + bare.still + " (it did boot: " + bare.booted
    + "), and no stored catalog came back into the desk (" + Object.keys(deskKeys()).join(", ")
    + "). So 4c and 4d were reading the desk and not an app that looks like that whatever it is"
    + " given, and not a catalog found in some folder of this machine's own");
  await s.stop();

  /* ---- 6: what the run leaves behind ---------------------------------------------------------- */

  phase("[6/6] the second uninstall, and what is left");
  const gone2 = await uninstallFrom(PROG2);
  check(gone2 > 0 && !fs.existsSync(PROG2),
    "6a the second install folder is gone " + gone2 + "s after its uninstall: " + PROG2);
  const regEnd = added(regBefore, uninstallKeys());
  const smEnd = added(smBefore, listing(START_MENU));
  const dtEnd = added(dtBefore, listing(DESKTOP));
  /* AND WHAT IS MISSING, board item 514. This check counted ADDITIONS only, so a run that
     destroyed a file of the user's - which is what an installer's shortcut overwrite and its
     uninstall do to one of the same name - left it reading "0 added" and green. Parking is what
     stops that happening and 6d2 is what proves the parked files came back; this is the second
     net, and it is the only one that would see a file the run removed without ever parking it. */
  const regGone = added(uninstallKeys(), regBefore);
  const smGone = added(listing(START_MENU), smBefore);
  const dtGone = added(listing(DESKTOP), dtBefore);
  check(regEnd.length === 0 && smEnd.length === 0 && dtEnd.length === 0
        && regGone.length === 0 && smGone.length === 0 && dtGone.length === 0,
    "6b the registry, the Start Menu and the Desktop hold exactly what they held before the run: "
    + regEnd.length + " key(s), " + smEnd.length + " Start Menu entry(ies), " + dtEnd.length
    + " Desktop entry(ies) added" + (regEnd.length + smEnd.length + dtEnd.length
      ? ": " + regEnd.concat(smEnd, dtEnd).join(", ") : "")
    + ", and " + regGone.length + ", " + smGone.length + ", " + dtGone.length + " gone"
    + (regGone.length + smGone.length + dtGone.length
      ? ": " + regGone.concat(smGone, dtGone).join(", ") : "")
    + " (the shortcuts this run parked are still parked here and go back at 6d2)");
  /* THE ASSOCIATION IS PART OF WHAT THIS RUN CHANGES ON A REAL MACHINE, and 6b never looked at
     it: two installs rewrote HKCU\Software\Classes\.ec and a desk that carried an association of
     its own before the run would have had it replaced and nothing would have said so. Compared
     against what check 0 read rather than against nothing. */
  const assocEnd = assoc("." + T.ext);
  check(String(assocEnd.prog || "") === String(assocBefore.prog || "")
        && String(assocEnd.cmd || "") === String(assocBefore.cmd || ""),
    "6b2 and the ." + T.ext + " association is what the run found: ProgId "
    + JSON.stringify(assocEnd.prog || null) + " and open command "
    + JSON.stringify(assocEnd.cmd || null) + ", against " + JSON.stringify(assocBefore.prog || null)
    + " and " + JSON.stringify(assocBefore.cmd || null) + " before the first install");

  reachedEnd = true;
})().catch(async e => {
  console.error("  FAIL " + String(e && e.stack || e));
  fails++;
  /* AN ABORTED RUN USED TO LEAVE AN INSTALL REGISTERED ON THE DESK WITH NO WAY TO REMOVE IT.
     Measured on 2026-09-15: a run that threw at 2a left its HKCU uninstall key, its Start Menu
     entry, its Desktop shortcut and the .ec association standing, and the finally below then
     deleted the lab, taking `Uninstall Etiuda.exe` with it. The next run of this file read those
     as entries that were already there and check 1b went red for a reason nobody could see.
     So: uninstall whatever is still installed, and do it HERE, in the catch, because .finally()
     ignores what its callback returns and an uninstall is four seconds of waiting. */
  for (const dir of [PROG1, PROG2]) {
    if (!fs.existsSync(dir)) continue;
    const gone = await uninstallFrom(dir);
    console.log("       the run left an install standing at " + dir + " and uninstalled it: "
      + (gone > 0 ? "gone in " + gone + "s" : "STILL THERE, and its uninstaller goes with the lab"));
  }
}).finally(() => {
  for (const pid of Array.from(live)) killPid(pid);
  const leftProcs = labProcesses();
  check(leftProcs === 0, "6c no process of the lab is left running: " + leftProcs);
  if (parkedOk) {
    unpark();
    const end = listing(USERDATA).filter(MINE);
    check(end.join(",") === foundBefore.join(",") && !fs.existsSync(PARKED)
          && !!lockReleased && lockReleased.released === true && !fs.existsSync(E.DESK_LOCK),
      "6d the profile is as the run found it: " + JSON.stringify(end) + " against the "
      + JSON.stringify(foundBefore) + " parked at the start, the parking folder gone, and the desk"
      + " lock released (" + JSON.stringify(lockReleased) + ") so the other labs may launch again");
    /* AND THE SHORTCUTS, board item 514: the same promise, made about the two files this run
       would otherwise destroy on any desk that has the product installed. The sha256 is the
       whole of it - a rename that returned is not a file that came back - and a shortcut of
       that name still standing where the run's own install left one is named as well, because
       the user's copy had to be removed to make room for it. */
    const runsOwnLeft = SHORTCUT_HOMES.filter(h => fs.existsSync(path.join(h.dir, SHORTCUT)))
      .filter(h => parkedLinks.every(p => p.from !== path.join(h.dir, SHORTCUT)));
    check(restoredLinks.length === parkedLinks.length
          && restoredLinks.every(r => r.back && r.same && !r.tookRunsOwn)
          && runsOwnLeft.length === 0,
      "6d2 and the " + parkedLinks.length + " shortcut(s) named " + SHORTCUT + " this run parked"
      + " are back where they were, byte for byte: "
      + (restoredLinks.length
         ? restoredLinks.map(r => r.what + " " + (r.back ? "back" : "MISSING")
             + ", sha256 " + String(r.sha).slice(0, 16) + (r.same ? " the same" : " DIFFERENT")
             + (r.tookRunsOwn ? ", and this run's own had to be removed first" : "")
             + (r.why ? ", " + r.why : "")).join("; ")
         : "this desk had none to park")
      + (runsOwnLeft.length ? "; a shortcut of that name this run made is still standing: "
         + runsOwnLeft.map(h => path.join(h.dir, SHORTCUT)).join(", ") : ""));
  }
  if (KEEP) {
    note("--keep: the lab stands at " + LAB);
  } else {
    check(E.removeLab(LAB), "6e the lab is gone: " + LAB);
  }
  /* THE PROOF, read-only: each place the shipped apps own, read as at the start. Unequal names what changed; nothing
     is put back. */
  const diffs = guardEnd();
  check(diffs.length === 0, "6f what the real installs own is what it was before the run: "
    + (diffs.length ? diffs.map(G.diffLine).join("; ") : GUARD.before.plan.length + " place(s) read again and equal"));
  /* Board item 628: the not-run travels with the counts, so a run that could not look at
     the screen is not read as a run that looked and was happy. */
  if (notRun.length) console.log("       NOT RUN: " + notRun.join(", "));
  console.log("#counts checks=" + checks + " failed=" + fails + " notRun=" + notRun.length);
  const BLOCK = E.PORT_BLOCKS["reinstall"].size;
  note("debugging ports " + PORT_BASE + " to " + port + " of the block " + PORT_BASE + "-"
    + (PORT_BASE + BLOCK - 1) + ", " + (port - PORT_BASE + 1) + " of " + BLOCK + " used");
  console.log("\n" + (reachedEnd ? "" : "  INCOMPLETE - ") + checks + " check(s), " + fails
    + " failed, " + Math.round((Date.now() - t0) / 1000) + "s");
  if (!reachedEnd) console.log("  SUITE DID NOT COMPLETE");
  process.exit(E.shellStartFailed() ? 1 : (reachedEnd ? E.exitOf(fails) : (fails ? E.exitOf(fails) : E.NO_VERDICT)));
});
