/* The shell's own smoke: the PACKAGED app, driven and read back.
 *
 *   ETIUDA_FIXTURES=<folder> node tests/shell-smoke.js
 *   node tests/shell-smoke.js   with the variable unset: the invented catalog in tests/fixtures/invented
 *   ETIUDA_FIXTURES=<folder> node tests/shell-smoke.js --keep    leave the lab standing
 *   ETIUDA_SHELL_APP=<win-unpacked> ...                          reuse a build instead of making one
 *
 * WHY THIS EXISTS. Spec 11.2's named hole: nothing in the harness drove the packaged app.
 * `npm run smoke` is a browser and never meets a host, so `window.E_HOST` is absent, the desk is
 * the renderer's own localStorage and the policy does not exist. `tests/csp.js` and
 * `tests/desk.js` do start Electron, but on a throwaway folder of loose files, which is not the
 * delivery: the customer gets an asar inside an executable. Everything below runs against
 * `win-unpacked/Etiuda Desk.exe` and its `resources/app.asar`.
 *
 * THE LAB. `electron-builder --win --dir` into a temp folder, 8 seconds, and the asar is eight
 * files and 900 KB, so a variant costs a repack rather than a rebuild. The tree is never written
 * to and neither is the desk's own dist folder. Every launch gets its own user-data folder
 * inside the lab, with `--user-data-dir`, so no catalog and no desk of this machine is in reach.
 *
 * EVERY LEG HAS A CONTROL, and the controls are launches of their own rather than arguments:
 *
 *   the window      a variant asar whose shell/main.js says `frame: true`. The three controls
 *                   and the band read exactly the same there and the top inset does not, so
 *                   check 1c is measuring the window frame and not the engine's opinion of it.
 *   the catalog     a launch with an empty user-data folder: no catalog, no offer, 0 cards.
 *   the desk key    the key is read off the disk BEFORE the drive as well as after.
 *   the carry       a third launch with the marker deleted, where the copies do come back.
 *   the pin         the good pin, in a launch of the same app, where nothing is refused and the
 *                   refusal document is nowhere on screen.
 *   the plant       the same plant with the pin extended to name it, where it does run.
 *
 * WHAT IS MEASURED AND WHAT IS NOT. Counts, rectangles, file contents and console text. No
 * screenshot decides anything here and no card's text is read, printed or compared: the catalog
 * is counted through its own `cards.length`, read out of the fixture by this process, and
 * through `#list .card`. The one place a window fact cannot be had from inside the app is
 * whether it has a frame, so that one is `GetWindowRect` against `ClientToScreen(0,0)` through
 * `E.windowFacts`, a PowerShell helper that lives in engine.js because five drivers now ask it
 * the same question.
 *
 * OFF SCREEN, since board item 385. Every launch here takes `E.offscreenEnv()` and puts no window
 * on anybody's screen. Exactly six do: 1c, its two controls, 5f, 5f2's two-window control and
 * 1g's own control, because
 * each of them measures the window itself and a window nobody showed has no rectangle. Each says
 * so at the launch it belongs to, and 1g is the pair that proves the default does the hiding.
 *
 * TWO TRAPS, both measured on 2026-09-14 and both costly:
 *   - `puppeteer.connect()` emulates an 800x600 viewport unless it is given
 *     `defaultViewport: null`. Without it every reading is taken at 800 px wide while the window
 *     is 1280, which is a different rung of the header's shed ladder.
 *   - the refusals Chromium logs while parsing are gone by the time puppeteer attaches, so a leg
 *     that needs them reloads once with the listener in place. A reload is NOT free here: see
 *     check 2c.
 *
 * Exit code is the number of failed checks, capped at 63 (E.exitOf), 78 where the run produced no verdict at all. Every
 * process is killed by pid, never by image name, and the lab is removed in a finally.
 */
"use strict";
const puppeteer = require("puppeteer-core");
const asar = require("@electron/asar");
const { flipFuses, FuseVersion, FuseV1Options } = require("@electron/fuses");
const { spawn, execFileSync } = require("node:child_process");
const crypto = require("node:crypto");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const E = require("./engine.js");
const { shellText, shellWrite } = require("./shell-code.cjs");
const LW = require("./launch-wait.js");
const { openShellSeat, stubShellBrowser } = require("./seat-shell.mjs");
const sleep = ms => new Promise(r => setTimeout(r, ms));

const KEEP = process.argv.indexOf("--keep") > -1;
/* THE PORT BLOCK IS NOT A CONSTANT AND THE DESK IS NOT THIS RUN'S ALONE, board item 568.
 * Three of five runs of this gate died on 2026-09-18 for want of both: a second copy of this file
 * took the same fixed base and puppeteer.connect reached the FIRST run's window, and the
 * installed app starting underneath took the gate with it. The base is this gate's row in the
 * port table of tests/engine.js, moved by ETIUDA_PORT_SHIFT (board item 628, which took the
 * other four gates the same way); the block is leased by its base, and the installed app is
 * leased too, so a second run is refused before it builds anything rather than dying forty
 * minutes in. The take is here, at load, because buildApp costs minutes and a refusal must
 * arrive before them. */
const PORT_BASE = E.portBlock("shell-smoke");
E.windowWall("tests/shell-smoke.js");
const LEASED = E.takeLeases(["ports:" + PORT_BASE, "desk:installed-app"], 45, "shell-smoke");
let port = PORT_BASE;
let fails = 0, checks = 0, reachedEnd = false;
const notRun = [];
const t0 = Date.now();
const live = new Set();                       // every pid this run has started
const check = (ok, what) => { checks++; console.log((ok ? "  ok   " : "  FAIL ") + what); if (!ok) fails++; };
const note = what => console.log("       " + what);

/* ---- A PHASE THAT THROWS IS A FAILED PHASE, NOT THE END OF THE RUN -------------------------
 *
 * Measured 2026-09-21 with every exported function in src/modules no-oped at once: this gate
 * ran 43 of its 110 checks and stopped, four of the eight majors never started, and 21 checks
 * passed against an engine that could do nothing. It is the last thing consulted before
 * anything ships, so dying at the first throw means one ten-minute run buys one fault.
 *
 * So each phase runs inside its own catch. A throw is reported as a FAILED PHASE naming the
 * phase and the message, the windows that phase started are killed and the asar is put back,
 * and the next phase starts. The checks after the throw INSIDE that phase still do not run -
 * that is what the declared count is for, and it is why the count is not incremented here.
 * Phase 0 is the exception: the lab is the precondition for every phase after it, so a throw
 * there is re-thrown and the run ends, named as the lab's failure rather than the product's.
 */
let phasesThrew = 0;
const threwIn = [];
const step = async (label, body, opts) => {
  try { await body(); }
  catch (e) {
    phasesThrew++; threwIn.push(label); fails++;
    console.log("  FAIL " + label + " threw, so the rest of that phase did not run: "
      + String(e && e.message || e).split("\n")[0].slice(0, 200));
    if (opts && opts.precondition) {
      console.log("       the lab is the precondition for every phase below, so nothing further is run");
      throw e;
    }
    try { for (const pid of Array.from(live)) killPid(pid); } catch (x) { note("a window of that phase could not be killed: " + x.message); }
    try { pristine(); } catch (x) { /* the lab may not have an asar yet */ }
  }
};

/* ---- EVERY PHASE MUST HAVE STARTED, board item 531 -------------------------------------------
 *
 * One run of two on 2026-09-18 ended inside check 2d of 7 at 44 checks, with no tally, and the
 * file had nothing to be held to: the exit code of a driver that declares no count is not a
 * verdict, it is a number. tests/smoke.js declares a check count and refuses a run that does not
 * match it; the same rule cannot be copied here as a number tonight, because this gate's own
 * count has moved with every leg added to it and the last two recorded runs say 97 while a report
 * of 2026-09-18 says 107 - a figure nobody can check is worse than none.
 *
 * SO THE DECLARATION IS THE PHASES, which this file already numbers in its own log as [n/7] and
 * which do not move when a leg is added. The list is written out rather than derived from the
 * source: a phase added to the file and never reached would otherwise add itself to both sides
 * of the comparison and prove nothing. The labels of the phases already numbered still say
 * [n/7]. The run has phases 0, 1, 2, 3, 5, 6 and 7, so the majors are seven (phase 4, the carry
 * from a 1.16.7 desk, is retired with eCarryOldKeys; phase 8, the folder syncer on a folder team,
 * is retired with the syncer).
 *
 * AND SINCE 2026-09-20 THE CHECK COUNT IS DECLARED TOO, board item 630, because the number has
 * now been measured three times and counted a second way.
 *
 *   - three full runs read 110 checks with 0 failed on 2026-09-20: one against the tree that
 *     became faf30e9 (590 s), one against faf30e9 itself (569 s), one at this commit.
 *   - and the file holds 110 call sites, counted by `grep -cE "^ *check\(" tests/shell-smoke.js`,
 *     which is every line whose first content is the call. The two methods are independent and
 *     they agree, which is what the figure nobody could check was missing.
 *   - 111 SINCE 2026-09-21, both ways: the phase-exception check below is the site added, and
 *     the same anchored grep returns 111 here. It sits in the finally beside the phase floor,
 *     so it runs whatever happened above and cannot itself shorten the count.
 *   - 112 SINCE 2026-09-22, both ways: 1y2 is the site added, the footer name's ink against the
 *     line it sits in, split from 1y so that one mutant answers one clause. The same anchored
 *     grep returns 112 here.
 *   - 116 SINCE 2026-09-25, both ways: 2n5 is the site added, the Menu's rows driven by the
 *     keyboard (board 766). The same anchored grep returns 116 here.
 *   - 126 SINCE 2026-09-29, both ways: 2q12s is the site added, a name put into the stored copy and
 *     read for everywhere it could show (board 817). The same anchored grep returns 126 here.
 *   - 131: 8a and 8A are the two sites added, the packaged desk on a folder team and the bent
 *     worker that does not prime. The same anchored grep returns 131 here.
 *   - 132 AGAIN SINCE THE FOLDER SYNCER WENT: 8a and 8A are the two sites retired, and the same anchored grep returns 132 here.
 *   - 132 SINCE 2026-11-02: 2s9w is the site added, the Library's bar at 600px wide.
 *     The same anchored grep returns 132 here.
 *   - 128 SINCE THE 1.x KEY CARRY WENT: phase 4's four sites (4a, 4b, 4c, 4C) are retired with
 *     eCarryOldKeys(), and the same anchored grep returns 128 here.
 *   - 130: 1a0 and 5f0 are the two sites added, the shell's own line naming the event that showed the window, on an
 *     ordinary launch and on the refused pin's. The same anchored grep returns 130 here.
 *
 *     THE METHOD FIRST WRITTEN HERE DID NOT SURVIVE THIS PARAGRAPH, corrected 2026-09-20 under
 *     board item 630. It was `grep -n "check(" | grep -v "const check = "`, said to return 111
 *     lines of which one was the tally's own literal "check(s)"; run against the commit that
 *     wrote it, f8bc632, it returns 113, because the two lines you are reading say `check(` as
 *     well and were added after the counting. A method that matches the sentence describing it
 *     is not reproducible, and a method a reader cannot re-run is not a method. The anchored
 *     form above returns 110 at f8bc632 and 110 here, and it cannot match prose.
 *
 * ONE SITE IS CONDITIONAL and it is the reason this is not a bare number: the lab removal at the
 * end sits inside `if (!KEEP)`, so a --keep run runs 109 and is not the suite. A --keep run
 * declares nothing rather than declaring a number it will miss, and E.suiteVerdict then says out
 * loud that a section skipped in it would not be noticed.
 *
 * A leg that never ran INSIDE a phase that did is what the phase floor alone could not see, and
 * it is what the count now sees: a mismatch is NO VERDICT, exit 78, not a tally.
 */
const PHASE_MAJORS = ["0", "1", "2", "3", "5", "6", "7"];
const EXPECTED = KEEP ? null : 130;
/* 1g3 may record NOT RUN instead of calling its check (board 655). NOT RUN only when an early
   sample, taken straight after connect, was on a display and not iconic, and the late sample
   is iconic. iconic is the window pickWindow chose. Already iconic at the early sample is a
   FAIL, and so is every other wrong window. The verdict below subtracts notRun.length from
   this declaration and repeats NOT RUN 1g3 on its own lines. The anchored count stays 132:
   the call is still in the file and still runs whenever the reading is not not-run. */
/* COUNTS:PREDICATES
   Members that must be there, in order where the order is the claim.
   One more member still passes. A missing member is named. A floor stays
   where a scanner that saw nothing would otherwise pass. */
function missingMembers(seen, required, ordered) {
  const have = (seen || []).map(s => String(s));
  if (!ordered) return required.filter(name => have.indexOf(String(name)) < 0);
  let from = 0;
  const missing = [];
  for (const name of required) {
    const at = have.indexOf(String(name), from);
    if (at < 0) missing.push(name);
    else from = at + 1;
  }
  return missing;
}

const MENU_ITEMS = ["Cofnij", "Wytnij", "Kopiuj", "Wklej", "Zaznacz wszystko"];
const SHELL_EN = ["Undo", "Cut", "Copy", "Paste", "Select all", "Add to dictionary", "Restart", "Close Etiuda Desk", "Wait"];
function menuItemsHeld(items) {
  const missing = missingMembers(items, MENU_ITEMS, true);
  if ((items || []).length < MENU_ITEMS.length) missing.push("items under " + MENU_ITEMS.length);
  const untranslated = (items || []).filter(t => SHELL_EN.indexOf(String(t)) >= 0);
  untranslated.forEach(t => missing.push("untranslated " + t));
  return { ok: missing.length === 0, missing, untranslated };
}
const RECOVERY_LINKS = [["?answer-1", "Zamknij Etiudę Desk"], ["?answer-0", "Uruchom ponownie"]];
function recoveryLinksHeld(links) {
  const seen = (links || []).map(pair => pair[0] + " " + pair[1]);
  const required = RECOVERY_LINKS.map(pair => pair[0] + " " + pair[1]);
  const missing = missingMembers(seen, required, true);
  if ((links || []).length < RECOVERY_LINKS.length) missing.push("links under " + RECOVERY_LINKS.length);
  const untranslated = (links || []).map(pair => String(pair[1])).filter(t => SHELL_EN.indexOf(t) >= 0);
  untranslated.forEach(t => missing.push("untranslated " + t));
  return { ok: missing.length === 0, missing, untranslated };
}
/* COUNTS:END */

const phasesSeen = new Set();
const phase = what => {
  const m = /^\[(\d+)[a-z]*\/\d+\]/.exec(String(what).trim());
  if (m) phasesSeen.add(m[1]);
  console.log("\n" + what);
};

/* ---- the lab ------------------------------------------------------------------------------ */

const LAB = fs.mkdtempSync(path.join(os.tmpdir(), "etiuda-shell-"));
const PRISTINE = path.join(LAB, "app.pristine.asar");
const EXE_PRISTINE = path.join(LAB, "Etiuda Desk.pristine.exe");
const EXE_VARIANT = path.join(LAB, "Etiuda Desk.variant.exe");
const WORK = path.join(LAB, "asar-work");
const PROC_PS1 = path.join(LAB, "lab-processes.ps1");
const PIXELS_PS1 = path.join(LAB, "lab-pixels.ps1");
let APPDIR = "";                              // win-unpacked
let ASAR = "";
let EXE = "";

/* Win32, because "is this window frameless" is not a question the page can answer: the style
   bits say WS_CAPTION either way (Electron removes the non-client RENDERING, not the style) and
   the honest measure is how far the client area's origin sits below the window's own top edge.
   It lives in engine.js since board item 385, because five drivers now ask it the same thing:
   whether the launch they just made put a window on somebody's screen. */
const windowFacts = E.windowFacts;

/* WHICH WINDOW THE FACTS ARE OF, board item 414. Electron answers more than one visible
   top-level window for one process often enough to have made 5f flaky, and windowFacts used to
   hand back the largest of them, which is a guess dressed as a measurement. Every caller here is
   already driving a page, and that page knows its own box, so the window is named by a shape it
   answered for itself: innerWidth by innerHeight, with the ratio handed over so that E.pickWindow
   can try both the CSS and the physical reading of a Win32 client rectangle rather than assume
   one. See pickWindow: which of the two a desk answers in was measured here, not assumed. */
const wantOf = seen => ({ cssW: seen.viewport[0], cssH: seen.viewport[1], dpr: seen.viewport[4] });

/* Scoped to the lab by executable path. Killing by image name would reach a copy of this app
   somebody else on this machine is running, and has no business doing so. */
const LAB_PROCS = [
  "param([string]$Under)",
  "$n = @(Get-CimInstance Win32_Process | Where-Object { $_.ExecutablePath -and $_.ExecutablePath.StartsWith($Under) })",
  "Write-Output $n.Count",
].join("\n");

/* READING A PICTURE, the one thing in this file that a picture decides. System.Drawing rather
   than a decoder of our own: the question is what colour a pixel is, and Windows already answers
   it. The ground is the commonest colour in the patch; what matters is how many pixels are NOT
   it, how far the furthest one goes, and how much ink there is altogether.
   INK IS THE ONE THE EYE AGREES WITH, board 498 (f): `far` is the darkest pixel in the patch, and
   a field two pixels wide at nineteen levels cleared a floor on it while reading as nothing on a
   pale ground. `ink` is the mean distance from the ground over every pixel of the patch - the
   dots' AREA weighed against their depth, in one number - so a field that is deep in a few places
   and absent everywhere else cannot clear it. */
const LAB_PIXELS = [
  "param([string]$Png)",
  "Add-Type -AssemblyName System.Drawing",
  "$b = [System.Drawing.Bitmap]::FromFile($Png)",
  "$counts = @{}",
  "for ($y = 0; $y -lt $b.Height; $y++) { for ($x = 0; $x -lt $b.Width; $x++) {",
  "  $p = $b.GetPixel($x, $y); $k = \"$($p.R),$($p.G),$($p.B)\"",
  "  if ($counts.ContainsKey($k)) { $counts[$k]++ } else { $counts[$k] = 1 } } }",
  "$n = $b.Width * $b.Height",
  "$b.Dispose()",
  "$top = $counts.GetEnumerator() | Sort-Object Value -Descending | Select-Object -First 1",
  "$g = $top.Key -split ','",
  "$far = 0",
  "$ink = 0.0",
  "foreach ($k in $counts.Keys) { $c = $k -split ','",
  "  $d = 0",
  "  for ($i = 0; $i -lt 3; $i++) { $e = [Math]::Abs([int]$c[$i] - [int]$g[$i]); if ($e -gt $d) { $d = $e } }",
  "  if ($d -gt $far) { $far = $d }",
  "  $ink += [double]$d * $counts[$k] }",
  "[pscustomobject]@{ ground = $top.Key; same = $top.Value; pixels = $n; colours = $counts.Count; far = $far;"
  + " ink = [Math]::Round($ink / $n, 3) }"
  + " | ConvertTo-Json -Compress",
].join("\n");

function ps(file, args) {
  return execFileSync("powershell.exe",
    ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", file].concat(args),
    { encoding: "utf8", windowsHide: true }).trim();
}
function labProcesses() { try { return Number(ps(PROC_PS1, ["-Under", LAB.replace(/\//g, "\\")])); } catch (e) { return -1; } }

function killPid(pid) {
  E.killTree(pid);
  live.delete(pid);
}

/* ---- building the app once ---------------------------------------------------------------- */

async function buildApp() {
  const given = process.env.ETIUDA_SHELL_APP;
  if (given) {
    if (!fs.existsSync(path.join(given, "resources", "app.asar")))
      E.refuse("ETIUDA_SHELL_APP has no resources/app.asar: " + given);
    /* Copied, because every variant below rewrites the asar in place and a build somebody else
       owns is not this run's to edit. Only the asar is copied; the executable is linked to by
       running it where it stands, so nothing of the 250 MB moves. */
    E.refuse("ETIUDA_SHELL_APP is not implemented as a copy yet; build into the lab instead");
  }
  const out = path.join(LAB, "out");
  const cli = path.join(E.ROOT, "node_modules", "electron-builder", "out", "cli", "cli.js");
  if (!fs.existsSync(cli)) E.refuse("electron-builder is not installed", "npm install first");
  const t = Date.now();
  execFileSync(process.execPath, [cli, "--win", "--dir"],
    { cwd: E.ROOT, env: E.unsignedEnv({ ETIUDA_DIST: out }), stdio: "ignore" });
  APPDIR = path.join(out, "win-unpacked");
  ASAR = path.join(APPDIR, "resources", "app.asar");
  EXE = path.join(APPDIR, "Etiuda Desk.exe");
  if (!fs.existsSync(ASAR)) E.refuse("electron-builder wrote no asar into " + out);
  if (!fs.existsSync(EXE)) E.refuse("electron-builder wrote no executable into " + out);
  fs.copyFileSync(ASAR, PRISTINE);
  /* The integrity fuse is turned off on the lab's variant copy alone: the original exe holds
     app.asar to its hash and still runs for every pristine launch. */
  fs.copyFileSync(EXE, EXE_PRISTINE);
  fs.copyFileSync(EXE, EXE_VARIANT);
  await flipFuses(EXE_VARIANT, {
    version: FuseVersion.V1,
    [FuseV1Options.EnableEmbeddedAsarIntegrityValidation]: false,
  });
  return Math.round((Date.now() - t) / 100) / 10;
}

/* Every variant starts from the pristine extraction, so a mutation cannot accumulate. */
async function variant(mutate) {
  fs.rmSync(WORK, { recursive: true, force: true });
  asar.extractAll(PRISTINE, WORK);
  if (mutate) mutate(WORK);
  await asar.createPackageWithOptions(WORK, ASAR, {});
  fs.copyFileSync(EXE_VARIANT, EXE);
  /* @electron/asar caches an archive's header by PATH, and every variant is written to the same
     path, so without this a read-back after a repack answers with the PREVIOUS archive's offsets
     and hands you the file you thought you had just replaced. Measured 2026-09-14: check 6a read
     the pristine engine out of an asar holding the planted one. */
  asar.uncacheAll();
}
function pristine() { fs.copyFileSync(PRISTINE, ASAR); fs.copyFileSync(EXE_PRISTINE, EXE); asar.uncacheAll(); }

/* Directories come back in the listing too, and on Windows with backslashes; the allowlist is
   about FILES, so only entries carrying a dot are counted, in one place rather than at each site. */
function asarNames() {
  return asar.listPackage(ASAR)
    .map(n => n.split(path.sep).join("/").replace(/^\//, ""))
    .filter(n => n.indexOf(".") > -1).sort();
}

/* ---- launching, driving, and stopping ----------------------------------------------------- */

function newUserData(name, seed, realDocuments) {
  const dir = path.join(LAB, "ud-" + name);
  dropSeat(dir);
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  if (seed) seed(dir);
  /* EVERY LAUNCH IS AIMED AT A FOLDER OF THE LAB'S OWN. The shell reads Documents/Etiuda before
     the user-data folder, and on a working desk that folder holds a live catalog, so an unpinned
     launch would count somebody's cards as the fixture's. AFTER the seed, because a seed writes
     desk.json whole and would drop the pin. One leg asks for the real default and says so. */
  if (!realDocuments) E.pinCatalogFolder(dir, catFolder(name));
  /* PAST THE FIRST RUN, every profile but the first-run legs' own: a first run's tour holds the
     catalog offer back until it ends, and the legs below are about the offer, not the tour. The
     first-run legs (the unpinned ones) keep a desk that has seen nothing. */
  if (!realDocuments) {
    const file = path.join(dir, "desk.json");
    const d = JSON.parse(fs.readFileSync(file, "utf8"));
    Object.assign(d.keys, TOUR_SEEN);
    fs.writeFileSync(file, JSON.stringify(d), "utf8");
  }
  return dir;
}
const TOUR_SEEN = { eTourDone_v3: "1", eTourInvite_v3: "1", eFirstSigninSeen: "1" };
function catFolder(name) { return path.join(LAB, "cat-" + name); }
/* The boot offer is a bubble whose Escape is its own, answered only with the keyboard inside it;
   Escape closes it without recording a refusal. */
async function escOffer(p) {
  await p.evaluate(() => { const y = document.querySelector("#ecYes"); if (y) y.focus(); });
  await p.keyboard.press("Escape");
}

/* THE SEATED LAUNCH'S APP. The packaged desk cannot be seated (the shell reads the sign-in lab only unpackaged), so a launch
   that asks for waitOpts.seated runs the release's shell and the built page from a folder of the lab's own under this tree's
   Electron, with its one browser call turned into a line the seat reads. Built once, on first use. */
let SEATED_APP = "";
/* THE FOLDER PICKER'S NATIVE DIALOG CANNOT BE DRIVEN, and the shell takes a catalog folder from a page only where its own picker
   returned that path (the folder wall). This copy's picker answers ETIUDA_TEST_PICK_FOLDER where a launch sets it, through the same
   remembering the dialog's answer goes through, and is the shell's own code in every other case. */
function stubFolderPicker(copyDir) {
  const head = 'ipcMain.handle("etiuda:pick-catalog-folder", async (e, title) => {\n  if (!fromEngine(e)) return "";';
  const text = shellText(copyDir);
  if (text.split(head).length !== 2) throw new Error("the shell's folder picker could not be found once, so its answer could not be stood in");
  shellWrite(copyDir, text.replace(head, head + '\n  if (process.env.ETIUDA_TEST_PICK_FOLDER) { rememberFolder(e.sender.id, process.env.ETIUDA_TEST_PICK_FOLDER); return process.env.ETIUDA_TEST_PICK_FOLDER; }'));
}
function seatedApp() {
  if (SEATED_APP) return SEATED_APP;
  const dir = path.join(LAB, "seated-app");
  for (const d of ["shell", "engine"]) fs.mkdirSync(path.join(dir, d), { recursive: true });
  E.copyShellApp(dir);
  if (stubShellBrowser(dir) !== 1) throw new Error("the shell's browser call could not be stubbed once, so a seat's press could reach this machine's browser");
  stubFolderPicker(dir);
  fs.writeFileSync(path.join(dir, "package.json"), JSON.stringify({ name: "etiuda-seated-probe", version: "0.0.0", main: "shell/main.js" }), "utf8");
  E.ensureOutputs();
  for (const f of ["etiuda.html", "etiuda.csp.json"]) fs.copyFileSync(path.join(E.ROOT, "engine", f), path.join(dir, "engine", f));
  SEATED_APP = dir;
  return dir;
}
function seatedElectron() {
  const dir = path.join(E.ROOT, "node_modules", "electron");
  return path.join(dir, "dist", fs.readFileSync(path.join(dir, "path.txt"), "utf8").trim());
}
/* THE ASSOCIATION'S SHAPE, SEATED: a split argv would hand electron.exe a fragment for its app, so this tree's Electron runs from
   a folder whose name holds a space, by hard links (the lab is removed whole), with the seated app as resources/app, which it
   loads with no argument. Null where a link cannot be made. */
let SEATED_ASSOC;
function seatedAssocExe() {
  if (SEATED_ASSOC !== undefined) return SEATED_ASSOC;
  const exe = seatedElectron(), dist = path.dirname(exe), dir = path.join(LAB, "Etiuda Program");
  const linkAll = (from, to) => {
    fs.mkdirSync(to, { recursive: true });
    for (const e of fs.readdirSync(from, { withFileTypes: true })) {
      if (from === dist && e.name === "resources") continue;
      if (e.isDirectory()) linkAll(path.join(from, e.name), path.join(to, e.name));
      else fs.linkSync(path.join(from, e.name), path.join(to, e.name));
    }
  };
  try {
    linkAll(dist, dir);
    linkAll(seatedApp(), path.join(dir, "resources", "app"));
    SEATED_ASSOC = path.join(dir, path.basename(exe));
  } catch (e) { SEATED_ASSOC = null; }
  return SEATED_ASSOC;
}

/* ONE SEAT, ONE SERVICE, PER PROFILE. A profile a seated launch signed in holds that sign-in against the service that gave it, so a
   later launch of the same profile is handed the same lab file and the same live service and finds the desk working, where a service
   of its own would find a sign-in it cannot renew. The service stays up until the profile is made again or the run ends. */
const SEATS = new Map();
async function seatOf(ud) {
  if (!SEATS.has(ud)) SEATS.set(ud, await openShellSeat({ dir: path.join(LAB, "signin-lab-" + port) }));
  return SEATS.get(ud);
}
function dropSeat(ud) {
  const x = SEATS.get(ud);
  SEATS.delete(ud);
  if (x) x.close();
}
/* The door's Lab button pressed where the door is up; left alone where the desk already works, as on a later launch of a profile an
   earlier seated launch signed in. Throws, as seat.seat does, where neither comes. */
async function seatDesk(seat, p, said) {
  const how = await p.waitForFunction(sel => {
    const v = window.E_HOST && typeof window.E_HOST.signinState === "function" ? window.E_HOST.signinState() : null;
    if (v && v.works === true && v.seat === "held" && !document.body.classList.contains("e-first-signin")) return "works";
    return [...document.querySelectorAll(sel)].some(b => { const r = b.getBoundingClientRect(); return r.width > 0 && r.height > 0; }) ? "door" : false;
  }, { timeout: 20000 }, '[data-e-open="signin"][data-e-provider="lab"]');
  if ((await how.jsonValue()) !== "door") return;
  /* A press made while the door is still wiring itself reaches nothing: it is made once more where no address was handed out, and
     the shell's last lines come with the error where that fails too. */
  await sleep(800);
  try { await seat.seat(p); }
  catch (e) {
    if (!/handed no lab address/.test(String(e && e.message))) throw e;
    await sleep(1500);
    try { await seat.seat(p); }
    catch (f) {
      /* Printed whole here: a phase's failure line is cut short. */
      console.log("       seat failed twice; service calls " + seat.calls.join(", ") + "; handed " + seat.handed.length + "; the shell's last lines: " + JSON.stringify((said || []).slice(-12)));
      throw f;
    }
  }
}
/* A launch of the seated desk: the same as launch(), on the unpackaged app, signed in through the sign-in lab. */
const seatedLaunch = (ud, args, env, waitOpts) => launch(ud, args, env, null, undefined, Object.assign({ seated: true }, waitOpts));

async function launch(ud, args, env, assocExe, realCatalogFolder, waitOpts) {
  port++;
  const seated = !!(waitOpts && waitOpts.seated);
  const seat = seated ? await seatOf(ud) : null;
  /* A seated assocExe is seatedAssocExe(), which carries its app and is handed none. */
  const appArg = seated && !assocExe;
  if (seated) env = Object.assign({}, env, seat.env);
  if (appArg) args = [seatedApp()].concat(args || []);
  /* OFF SCREEN BY DEFAULT, board item 385: E.offscreenEnv() writes ETIUDA_TEST_OFFSCREEN=1 over
     whatever the ambient environment says, and a caller's own value wins over that. The five
     launches below that pass "" are the ones whose subject IS the window, and each says so where
     it does it; every other launch in this file is invisible to whoever is at the desk. */
  /* assocExe is board 393's leg and nothing else's: the registered open command names the exe
     UNQUOTED with "%1" after it, so that shape is handed over VERBATIM and the caller quotes the
     file itself. Every other launch here lets the spawn quote each argument, which is the one
     thing Explorer does not do. */
  /* realCatalogFolder is 2k's and nothing else's, board item 467: every launch here is refused
     unless something confines the catalog folder, and 2k's subject is the folder a first run
     picks when nothing does. The sentence it passes is printed by the guard. */
  const child = E.shellLaunch("tests/shell-smoke.js", assocExe || (seated ? seatedElectron() : path.join(APPDIR, "Etiuda Desk.exe")),
    (appArg ? args.slice(0, 1) : []).concat(["--remote-debugging-port=" + port, "--user-data-dir=" + ud], appArg ? args.slice(1) : (args || [])),
    { stdio: ["ignore", "pipe", "pipe"], env: E.offscreenEnv(env),
      windowsVerbatimArguments: !!assocExe, realCatalogFolder: realCatalogFolder });
  live.add(child.pid);
  const said = [];
  /* The seat is fed whole lines: a long line (the authorize address) can reach a reader in two chunks, and neither half holds it. */
  const feed = () => { let rest = ""; return d => { rest += String(d); const at = rest.lastIndexOf("\n"); if (at < 0) return; const whole = rest.slice(0, at + 1); rest = rest.slice(at + 1); if (seat) seat.hear(whole); }; };
  const feedOut = feed(), feedErr = feed();
  child.stdout.on("data", d => { said.push(String(d).trim()); feedOut(d); });
  child.stderr.on("data", d => { said.push(String(d).trim()); feedErr(d); });
  const b = await E.connectShell({ port, child, said, beforeExit: () => { killPid(child.pid); if (seat) dropSeat(ud); } });
  /* The debugging port answers before the window's page is attached, so the page is waited for (2026-11-02,
     [8/8] threw on p.on). A page that is not about:blank is preferred for up to 5 s: 5f2's decoy is one. */
  let p = null;
  for (let i = 0; i < 40 && !p; i++) {
    const pages = await b.pages();
    p = pages.find(pg => pg.url().indexOf("about:blank") !== 0) || (i >= 20 ? pages[0] : null) || null;
    if (!p) await sleep(250);
  }
  if (!p) { killPid(child.pid); if (seat) dropSeat(ud); throw new Error("the packaged app answered on the debugging port but opened no page within 10 s: " + said.join(" | ")); }
  const errs = [];
  p.on("console", m => { if (m.type() === "error") errs.push(m.text()); });
  p.on("pageerror", e => errs.push("pageerror " + String(e && e.message || e)));
  /* 1g3's early sample: straight after connect, before the wait and the sleep. The other
     launches are placed aside and do not ask this question. */
  let earlyFacts = null;
  if (env && env.ETIUDA_TEST_OFFSCREEN === "") earlyFacts = windowFacts(child.pid);
  /* waitOpts.unbooted is a page that will not boot: the stale app-script pin. It waits for
     the inline banner instead of E_VERSION, and its bound has to cover that banner's 8 s. */
  const w = waitOpts || {};
  await LW.waitLaunchGone(p, {
    who: "tests/shell-smoke.js launch",
    ready: w.ready || "typeof window.E_VERSION === \"string\"",
    boundMs: w.boundMs,
    unbooted: !!w.unbooted,
  });
  if (seat) {
    try { await seatDesk(seat, p, said); } catch (e) { try { b.disconnect(); } catch (x) {} killPid(child.pid); dropSeat(ud); throw e; }
  }
  await sleep(3500);
  return {
    b, p, said, errs, pid: child.pid, earlyFacts,
    inline: () => errs.filter(t => /inline script/i.test(t)),
    stop: async () => { try { b.disconnect(); } catch (x) {} killPid(child.pid); await sleep(1000); },
  };
}

/* ---- what a launch is asked ---------------------------------------------------------------- */

/* The rev a folder row is labelled with. The host sends `+rev || 0` (shell/main.js, ecFacts),
   so a file with no rev field still arrives as 0, and 0 is a rev. */
function hostRevOf(file) {
  const d = JSON.parse(fs.readFileSync(file, "utf8"));
  return +d.rev || 0;
}
/* The line catalogStamp leads with, as the page renders it. t("rev {R}") is the page's own
   wording, so this leg does not write the English. A dated edition and no rev is that edition
   alone. Neither returns "", and the row then has to read the file's write time. */
const REV_LINE = (rev, edition) => {
  const n = editionNameOf({ version: edition, rev: rev });
  if (n.r != null) return t("rev {R}").split("{R}").join(String(n.r) + (n.e ? " (" + n.e + ")" : ""));
  return n.e ? String(n.e) : "";
};

const SEEN = () => ({
  booted: typeof window.E_VERSION === "string",
  eHost: document.body.classList.contains("e-host"),
  eBackdrop: document.body.classList.contains("e-backdrop"),
  glassOff: document.body.classList.contains("glass-off"),
  theme: document.documentElement.dataset.theme || null,
  lang: document.documentElement.getAttribute("lang") || null,
  cards: document.querySelectorAll("#list .card").length,
  catalogCards: (window.E_CATALOG && window.E_CATALOG.cards || []).length,
  catalogThere: typeof window.E_CATALOG !== "undefined",
  offer: !!document.querySelector("#ecYes"),
  planted: typeof window.__planted !== "undefined",
  viewport: [window.innerWidth, window.innerHeight, window.outerWidth, window.outerHeight, window.devicePixelRatio],
  bandTop: (() => { const r = document.querySelector(".row"); return r ? Math.round(r.getBoundingClientRect().top) : null; })(),
  bandH: (() => { const r = document.querySelector(".row"); return r ? Math.round(r.getBoundingClientRect().height) : null; })(),
  bandVar: (getComputedStyle(document.documentElement).getPropertyValue("--band-h") || "").trim(),
  ctl: ["winMin", "winMax", "winClose"].map(id => {
    const el = document.getElementById(id); if (!el) return null;
    const r = el.getBoundingClientRect();
    return { top: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height) };
  }),
  policy: ((document.querySelector('meta[http-equiv="Content-Security-Policy"]') || {}).content || ""),
  /* Counted, never printed: it is the static template's own text and the point is only that
     there is or is not something on the screen behind a refusal. */
  visibleChars: (document.body.innerText || "").replace(/\s+/g, " ").trim().length,
  /* The document the shell serves in place of the engine when the pin will not read. Its words
     are the shell's own rather than a catalog's, so they may be matched; what is asserted is
     that both languages arrived, that it names the file it could not read, and that it brought
     no script of its own. */
  refusal: (() => {
    const t = document.body.innerText || "";
    return { en: /could not start/.test(t), pl: /nie mog/.test(t),
             names: /etiuda\.csp\.json/.test(t), scripts: document.querySelectorAll("script").length };
  })(),
});

function deskOf(ud) {
  const f = path.join(ud, "desk.json");
  if (!fs.existsSync(f)) return null;
  try { return JSON.parse(fs.readFileSync(f, "utf8")); } catch (e) { return null; }
}
function deskKeys(ud) { const d = deskOf(ud); return (d && d.keys) || {}; }
function writeDesk(ud, keys) {
  fs.writeFileSync(path.join(ud, "desk.json"),
    JSON.stringify({ kind: "etiuda-desk", schema: 1, app: "planted", saved: "2026-09-14T00:00:00.000Z", keys }), "utf8");
}

/* The plant, and its hash by this file's own arithmetic rather than the build's, so the refusal
   Chromium logs is read against a second implementation of the same sum. */
const PLANT = "window.__planted = 1;";
const PLANT_HASH = "sha256-" + crypto.createHash("sha256").update(PLANT, "utf8").digest("base64");

/* ---- the run ------------------------------------------------------------------------------- */

const FIXES = E.fixtures("catalogEc", "sampleEc", "earlierSample");
const FIX = FIXES.catalogEc, SAMPLE = FIXES.sampleEc;
const cardsOf = f => {
  const doc = JSON.parse(fs.readFileSync(f, "utf8"));
  if (+doc.format !== 2 || doc.kind !== "etiuda-catalog") E.refuse("the fixture is not a format 2 catalog document: " + f);
  return doc.cards.length;
};
const FIXTURE_CARDS = cardsOf(FIX), SAMPLE_CARDS = cardsOf(SAMPLE);
/* THE EDITION IS THE CATALOG'S OWN `date` FIELD, which the Library shows in place of the file's
   time on disk. The legs below tell one from the other, so they need one fixture of each kind and
   say so rather than discovering it as a pass: a check that cannot fail is not one. */
const editionOf = f => { const d = JSON.parse(fs.readFileSync(f, "utf8")); return d.date == null ? "" : String(d.date); };
const FIX_EDITION = editionOf(FIX);
if (!FIX_EDITION) E.refuse("the catalogEc fixture names no edition, so nothing below can prove one is shown");
/* AND ONE THAT NAMES NONE, which used to be the sample fixture and used to be luck. The legs
   below tell a catalog's own edition from a file's time on disk, so they need one document of
   each kind; asking the fixtures folder to happen to hold one is a coupling that breaks the day
   its sample is replaced, and on 2026-09-17 it was. So the second document is MADE here, from
   the sample, with `date` taken off - and `hash`, which is a hash of a payload that no longer
   includes it and would otherwise be a lie the engine can detect. Nothing else is touched, so
   the card count below is still the sample's and every leg that reads a count reads one number.
   The refusal stays, pointed at this file's own arithmetic: a derivation that did not derive is
   a green that proves nothing. */
const SAMPLE_NOED = path.join(os.tmpdir(), "etiuda-smoke-no-edition-" + process.pid + ".ec");
(() => {
  const d = JSON.parse(fs.readFileSync(SAMPLE, "utf8"));
  delete d.date;
  delete d.hash;
  fs.writeFileSync(SAMPLE_NOED, JSON.stringify(d), "utf8");
})();
process.on("exit", () => { try { fs.unlinkSync(SAMPLE_NOED); } catch (x) { /* already gone */ } });
if (editionOf(SAMPLE_NOED))
  E.refuse("the no-edition copy of the sample still names an edition, so nothing below can prove the fallback to a file's date");
if (cardsOf(SAMPLE_NOED) !== SAMPLE_CARDS)
  E.refuse("the no-edition copy of the sample holds " + cardsOf(SAMPLE_NOED) + " cards against the sample's "
    + SAMPLE_CARDS + ", so the counts below would be read off two different documents");
const withFixture = dir => fs.copyFileSync(FIX, path.join(dir, "etiuda-catalog.ec"));
/* mtime is what decides which of two catalogs in one folder is offered, so a leg that means to
   choose between them SETS it rather than relying on the order two copies happened to land in. */
const placeEc = (dir, from, as, minutesOld) => {
  fs.mkdirSync(dir, { recursive: true });
  const to = path.join(dir, as);
  fs.copyFileSync(from, to);
  const when = new Date(Date.now() - minutesOld * 60000);
  fs.utimesSync(to, when, when);
  return to;
};

(async () => {
  /* Hoisted out of the phases below, because each phase is now its own function: these are
     the names one phase writes and a later one reads. A phase that threw leaves its name
     undefined, which the later phase reports as a failed check rather than a crash. */
  let built, names, drifted, s, accent, before, drive, after, kept, clicked, pages, other, row, moved, pg, listed, took, refused, OPEN_LIB, lib, made, taken, closed, asked, hover, looks, opened, line, second, handed, matched, framed, back, pinOf, putPin;
  fs.writeFileSync(PROC_PS1, LAB_PROCS, "utf8");
  fs.writeFileSync(PIXELS_PS1, LAB_PIXELS, "utf8");

  await step("[0/7] the lab", async () => {
  phase("[0/7] the lab");
  console.log("       debugging ports count up from " + PORT_BASE
    + (process.env.ETIUDA_PORT_SHIFT ? " (ETIUDA_PORT_SHIFT " + process.env.ETIUDA_PORT_SHIFT + ")"
                                     : " (the port table's own number)")
    + "; leases: " + LEASED.said);
  built = await buildApp();
  names = asarNames();
  const inAsar = crypto.createHash("sha256").update(asar.extractFile(ASAR, "engine/etiuda.html")).digest("hex");
  const inTree = E.sha256(E.ENGINE_PATH);
  console.log("       built in " + built + "s into " + LAB);
  check(names.join(",") === "engine/etiuda.csp.json,engine/etiuda.html,package.json,shell/clip-suggest.cjs,shell/desk-ai.cjs,shell/desk-reset.cjs,shell/embed/core.cjs,shell/embed/suggest.cjs,shell/embed/worker.cjs,shell/etiuda-tray.png,shell/etiuda.ico,shell/main.js,shell/page-watch.cjs,shell/picker-host.cjs,shell/preload.js,shell/proxy-net.cjs,shell/relay/blob.cjs,shell/relay/channel.cjs,shell/sample-catalog.ec,shell/sync/store.cjs,shell/sync/sync.cjs,shell/tray.cjs,shell/win-proxy.cjs",
    "the asar holds the twenty-three allowlisted files and nothing else: " + names.join(", "));
  check(inAsar === inTree,
    "the engine inside the asar is the engine in the tree, sha256 " + inAsar.slice(0, 16)
    + (inAsar === inTree ? "" : " against the tree's " + inTree.slice(0, 16)));
  console.log("       the fixture offers " + FIXTURE_CARDS + " cards, by JSON.parse of the .ec in this process");

  /* Both readings above are made to fail before they are believed, and neither costs a launch:
     one file more than the allowlist and a byte of difference in the artefact are the two things
     they exist to catch. The number moved with the allowlist when the sample joined it, board
     item 462: what this control is about is the list being one longer, not the length itself. */
  await variant(w => fs.writeFileSync(path.join(w, "engine", "extra.txt"), "not in the allowlist", "utf8"));
  const sixth = asarNames();
  await variant(w => {
    const f = path.join(w, "engine", "etiuda.html");
    fs.writeFileSync(f, fs.readFileSync(f, "utf8") + "<!-- one byte of difference -->", "utf8");
  });
  drifted = crypto.createHash("sha256").update(asar.extractFile(ASAR, "engine/etiuda.html")).digest("hex");
  pristine();
  check(sixth.length === names.length + 1 && sixth.join(",") !== names.join(",") && drifted !== inTree,
    "0C control: one file more in the asar gives a list of " + sixth.length + " that does not match, and one"
    + " byte edited into the artefact gives sha256 " + drifted.slice(0, 16) + ". So neither reading above is vacuous");

  /* ---- 1 and 3: the window, and a key written through Settings ---------------------------- */

  }, { precondition: true });
  await step("[1/7] the window, and a key written through Settings", async () => {
  phase("[1/7] the window, and a key written through Settings");
  const udA = newUserData("a", withFixture);
  /* SHOWN, AND ON NO DISPLAY: the flag's third value, board item 537. This leg and the three
     below read the window rectangle through EnumWindows, which passes over a window nobody has
     shown, so they used to clear the flag and put a real window on whoever's screen this is -
     six launches did, which is why no seat could run this gate while the desk was in use. Value
     2 shows the window without focusing it, past the far corner of every display, so it has a
     frame, a client area and a rectangle to measure and appears on none of them. 1g below is the
     one launch here that still reaches a display, because proving that is its whole subject. */
  s = await launch(udA, [], { ETIUDA_TEST_OFFSCREEN: "2" });
  let seen = await s.p.evaluate(SEEN);
  /* THE SHELL SAYS WHICH EVENT SHOWED THE WINDOW. The engine's page is shown on ready-to-show alone: on did-finish-load the
     frameless, transparent window could come up before its first paint, an empty frame. */
  const shownA = s.said.join("\n").split("\n").filter(l => /etiuda: window shown on /.test(l));
  check(shownA.length === 1 && /on ready-to-show$/.test(shownA[0].trim()),
    "1a0 an ordinary launch's window is shown once, on ready-to-show: " + JSON.stringify(shownA));
  const facts = windowFacts(s.pid, wantOf(seen));

  check(seen.ctl.every(c => c && c.w > 0 && c.h > 0 && c.top === 0),
    "1a the three window controls are drawn and sit at y0: " + JSON.stringify(seen.ctl));
  check(seen.bandTop === 0 && seen.bandH > 0 && seen.bandVar === seen.bandH + "px",
    "1b the band is the top bar, its top at y" + seen.bandTop + ", " + seen.bandH
    + " px high, and the host published --band-h as " + JSON.stringify(seen.bandVar));
  check(facts.measured === true && facts.topInset === 0 && facts.cliH > 0,
    "1c the window is frameless: the client area's own top edge is " + facts.topInset
    + " px below the window's, client " + facts.cliW + "x" + facts.cliH + " in a window of "
    + facts.winW + "x" + facts.winH + ". " + facts.how + (facts.measured ? "" : " - NOT MEASURED: " + facts.why));
  /* A check rather than a note: puppeteer.connect() emulates 800x600 AT RATIO 1 unless it is
     given defaultViewport: null, and a note is something a green run does not make anybody
     read. The gap between the page's own box and the window's outer box is what tells the two
     apart on any machine: 14 by 7 here, 496 by 289 under the emulation, measured both ways on
     2026-09-14. */
  check(seen.viewport[2] - seen.viewport[0] < 100 && seen.viewport[3] - seen.viewport[1] < 100,
    "1e the page is read at the window's own size, inner " + seen.viewport[0] + "x" + seen.viewport[1]
    + " in an outer " + seen.viewport[2] + "x" + seen.viewport[3] + " at devicePixelRatio "
    + seen.viewport[4] + ", and not at puppeteer's emulated 800x600");
  check(seen.eHost && seen.eBackdrop,
    "1d the engine knows its host: e-host " + seen.eHost + ", e-backdrop " + seen.eBackdrop);

  /* Board item 381: the scrim follows --band-accent when the host sets one and falls back to the
     brand cobalt when it does not. Driven rather than read, because what the desk's own Windows
     switch says is a property of this machine and cannot be asserted either way. */
  const PROBE_ACCENT = "#b7472a";
  accent = await s.p.evaluate(probe => {
    const read = () => getComputedStyle(document.querySelector(".row"), "::before").backgroundColor;
    const root = document.documentElement;
    const had = root.style.getPropertyValue("--band-accent");
    const atRest = read();
    window.eSetAccent(probe);
    const accented = read();
    window.eSetAccent(had);
    return { atRest: atRest, accented: accented, back: read(), had: had,
             host: String((window.E_HOST || {}).accent || "") };
  }, PROBE_ACCENT);
  /* color-mix() in srgb computes to a color() value, not to rgba(), so what is asserted is that
     the three readings move and come back rather than the notation they arrive in. */
  check(accent.atRest !== accent.accented && accent.back === accent.atRest
        && accent.accented.indexOf("0.717647") > -1,
    "1f the band's scrim follows the host's accent: " + accent.atRest + " at rest, "
    + accent.accented + " with " + PROBE_ACCENT + " set, and " + accent.back
    + " once it is taken away again. This desk's own answer is "
    + (accent.host ? accent.host + ", so Windows is asked to put its accent on title bars"
                   : '"", so the switch is off and the band is the brand cobalt'));

  check(seen.catalogThere && seen.catalogCards === FIXTURE_CARDS,
    "2a the fixture reached the page as data: window.E_CATALOG carries " + seen.catalogCards
    + " cards against the fixture's " + FIXTURE_CARDS);
  check(s.said.some(l => l.indexOf("etiuda-catalog.ec, " + FIXTURE_CARDS + " cards") > -1),
    "2b the shell read it from the user-data folder and said so, with the same count");

  before = deskKeys(udA);
  check(before.eGlassOff === undefined && !seen.glassOff,
    "3a before the drive the key is in neither the desk file nor the body's classes (eGlassOff "
    + JSON.stringify(before.eGlassOff) + ", body.glass-off " + seen.glassOff + ")");

  drive = await s.p.evaluate(async () => {
    const wait = ms => new Promise(r => setTimeout(r, ms));
    const btn = document.getElementById("settingsBtn");
    if (!btn) return { step: "no settings button" };
    btn.click(); await wait(400);
    const item = document.querySelector('#settingsMenu [data-act="settings"]');
    if (!item) return { step: "no Settings item in the menu" };
    item.click(); await wait(900);
    const sec = document.querySelector('#screenHost [data-sx="appearance"]');
    if (!sec) return { step: "no appearance section" };
    sec.click(); await wait(500);
    const off = document.querySelector('#screenHost [data-seg="glass"] button[data-val="off"]');
    if (!off) return { step: "no Off in the blur segment" };
    const r = off.getBoundingClientRect();
    if (!(r.width > 0 && r.height > 0)) return { step: "the Off button has no box", r: [r.width, r.height] };
    off.click(); await wait(700);
    return { step: "clicked", box: [Math.round(r.width), Math.round(r.height)],
             glass: document.body.classList.contains("glass-off") };
  });
  await sleep(700);
  after = deskKeys(udA);
  check(drive.step === "clicked" && drive.glass === true,
    "3b the drive went through the menu, the section and the segment, and the body changed: "
    + JSON.stringify(drive));
  check(after.eGlassOff === "1",
    "3c the key is in desk.json on disk, read by this process: eGlassOff " + JSON.stringify(after.eGlassOff)
    + " among " + Object.keys(after).length + " keys");
  await s.stop();

  s = await launch(udA);
  seen = await s.p.evaluate(SEEN);
  kept = deskKeys(udA);
  check(kept.eGlassOff === "1" && seen.glassOff === true,
    "3d and it survives a relaunch: eGlassOff " + JSON.stringify(kept.eGlassOff)
    + " on disk and body.glass-off " + seen.glassOff + " on a fresh boot");
  await s.stop();

  /* ---- 1g to 1g3: the harness's own window, board items 385 and 537 -------------------------
     THREE LAUNCHES, ONE PER VALUE OF THE FLAG, because the flag now has three and a leg that saw
     only two of them could not tell the middle one from either neighbour.
       default (1)  placed aside and never shown: no visible window at all
       2            placed aside and shown without focus: a visible window, on no display
       cleared      an ordinary launch: a visible window, on a display
     The first passes no environment at all, because the subject there is the DRIVER's default
     rather than the shell's flag. The third clears the variable by hand and says so, since a run
     started from a shell that already carries it would otherwise prove nothing, and it is the
     ONE launch in this file that reaches a display. That is not tidiness deferred: without it
     nothing here could tell value 2 from a shell that had stopped showing windows at all.

     ON A DISPLAY BY THE RECTANGLE, never by MonitorFromWindow, which answers the primary monitor
     for a window parked far outside every one of them. EnumDisplayMonitors answers in
     GetWindowRect's own coordinates, so no scale factor enters the comparison. */

  });
  await step("[1b/7] the window the harness gives itself", async () => {
  phase("[1b/7] the window the harness gives itself");
  const udP = newUserData("offscreen");
  s = await launch(udP);
  const hiddenFacts = windowFacts(s.pid);
  const hiddenSeen = await s.p.evaluate(SEEN);
  await s.stop();
  const udAside = newUserData("aside");
  s = await launch(udAside, [], { ETIUDA_TEST_OFFSCREEN: "2" });
  const asideFacts = windowFacts(s.pid);
  const asideSeen = await s.p.evaluate(SEEN);
  await s.stop();
  const udQ = newUserData("onscreen");
  s = await launch(udQ, [], { ETIUDA_TEST_OFFSCREEN: "" });
  const shownFacts = windowFacts(s.pid);
  /* Early sample from inside launch, before the wait. iconic is the window pickWindow chose. */
  const shownReading = LW.shownWindowReading(s.earlyFacts, shownFacts);
  await s.stop();
  check(hiddenFacts.measured === true && hiddenFacts.windows === 0 && hiddenSeen.booted,
    "1g a launch taking this driver's own default leaves " + hiddenFacts.windows
    + " visible top-level window(s) while the engine still boots inside it ("
    + hiddenSeen.booted + "), so the default is what hides it");
  check(asideFacts.measured === true && asideFacts.windows >= 1
        && asideFacts.windowsOnDisplay === 0 && asideFacts.winW > 0 && asideSeen.booted,
    "1g2 ETIUDA_TEST_OFFSCREEN=2 puts up " + asideFacts.windows + " visible window(s) of "
    + asideFacts.winW + "x" + asideFacts.winH + " at " + asideFacts.left + "," + asideFacts.top
    + ", of which " + asideFacts.windowsOnDisplay + " are on a display ("
    + asideFacts.displays.join("; ") + "). So a leg whose subject IS the window has a rectangle"
    + " to read and takes nobody's screen");
  if (shownReading.reading === "not-run") {
    notRun.push("1g3");
    console.log("  NOT RUN 1g3 " + shownReading.reason + ": " + shownFacts.windows
      + " visible window(s) at " + shownFacts.left + "," + shownFacts.top
      + ", iconic " + JSON.stringify(shownFacts.iconic) + ", " + shownFacts.windowsOnDisplay
      + " on a display");
  } else {
    check(shownReading.reading === "ok",
      "1g3 THE CONTROL: the same app with the variable cleared puts " + shownFacts.windows
      + " visible window(s) up at " + shownFacts.left + "," + shownFacts.top + ", "
      + shownFacts.windowsOnDisplay + " of them on a display. So 1g2 is the placement and not a"
      + " shell that stopped showing windows, and EnumWindows can see one when there is one"
      + (shownReading.reading === "ok" ? "" : " — " + shownReading.reason));
  }

  /* ---- 1w to 1y: the window's floor, board 469 ----------------------------------------------
     Electron's getMinimumSize and setSize live in the main process, so this launch is a variant
     that prints both: the constructor's minWidth, then setSize(300, current height) which snaps
     to that floor. The page then reads the licence name's computed white-space. The control is
     the same three probes on a build without minWidth, red on the first two. */
  });
  await step("[1c/7] the window's floor", async () => {
  phase("[1c/7] the window's floor");
  /* The anchor is the line that OPENS the handler rather than the whole of it: the body gained
     the flag's third value, and an anchor holding a body breaks on the next edit to it. */
  const READY_SHOW = '  win.once("ready-to-show", showWhenReady);';
  await variant(w => {
    const f = path.join(w, "shell", "main.js");
    const src = shellText(f);
    const hits = src.split(READY_SHOW).length - 1;
    if (hits !== 1) throw new Error("the ready-to-show line matched " + hits + " times in the asar's shell/main.js, expected 1");
    const probe = READY_SHOW + "\n"
      + '  console.log("etiuda-min " + win.getMinimumSize()[0] + "x" + win.getMinimumSize()[1]);\n'
      + '  win.webContents.on("did-finish-load", () => {\n'
      + '    const h = win.getSize()[1];\n'
      + '    win.setSize(300, h);\n'
      + '    const after = win.getSize();\n'
      + '    console.log("etiuda-resized " + after[0] + "x" + after[1]);\n'
      + '  });\n';
    shellWrite(f, src.split(READY_SHOW).join(probe));
  });
  const udMin = newUserData("minw");
  s = await launch(udMin);
  const saidText = s.said.join("\n");
  const minHit = /etiuda-min (\d+)x(\d+)/.exec(saidText);
  const resizedHit = /etiuda-resized (\d+)x(\d+)/.exec(saidText);
  const minW = minHit ? Number(minHit[1]) : null;
  const resizedW = resizedHit ? Number(resizedHit[1]) : null;
  check(minW === 546,
    "1w the window's minimum width is 546: " + JSON.stringify(minHit ? minHit[0] : s.said.slice(0, 6)));
  check(resizedW != null && resizedW >= 546,
    "1x asking the window to 300 by its height leaves it at least 546 wide: "
    + JSON.stringify(resizedHit ? resizedHit[0] : s.said.slice(0, 6)));
  await s.stop();
  pristine();
  /* A launch of its own, seated: a packaged desk with no sign-in hides the footer behind its door. */
  s = await seatedLaunch(newUserData("footer"));
  /* 1y AND 1y2: HOW THE LICENCE NAME ENDS, AND WHERE ITS INK SITS.
     Nothing in Etiuda ends in an ellipsis now: a cut line fades.
     This leg asserted the ellipsis, which was the truth before and the opposite of the
     rule now, so it is re-aimed rather than deleted - what it guarded is the END OF A CUT
     LINE, and that still wants guarding. 8cd7684 took text-overflow off footer .nw and put the
     name into the cut pass's own list instead.
     WHAT IS MEASURED HERE, AND WHAT IS NOT. A mask is not a substring, and neither is a class:
     "it fades" is a fact about paint, and the only honest reading of paint is ink on a shot. What
     this launch can hold is the three facts under the fade, each of which a person would see go
     wrong, and none of which is a rule read back at itself:
       the line     nowrap and clipped, so the name never wraps and never widens the footer
       the end      text-overflow is clip, and no ellipsis GLYPH is in the ink either - the second
                    being the one a translator can put there by hand, which no stylesheet governs
       the pass     the name is driven into overflow and the ENGINE'S OWN pass is asked what it
                    makes of it: the cut classes arrive and cut-peek fills the title with the
                    whole name, which is what a reader who cannot finish the line is left with.
                    Take footer .nw back out of CUT_SEL and this clause is false, which is the
                    regression the re-aiming exists to catch.
     THE INK'S POSITION IS 1y2, AND IT IS THE FAULT MAXIM REPORTED: the name rode 4.75px above the
     line it sits in, because an inline-block whose overflow is not visible takes its baseline
     from its bottom margin edge. Nothing in this harness was watching, and the fix of 2026-09-22
     (vertical-align:bottom) would be undone in silence by any rule that moved it. A Range gives
     where the INK lands rather than where the box is, and the measure is that ink against the ink
     of the footer text BESIDE it - which is what the eye compares it to, and the only comparison
     available at this width, because below 620px the footer wraps and the name has that line to
     itself (measured in Chrome at eight widths, 2026-09-22). Reproduced with
     vertical-align:baseline put back: 4.75px against 0 as it now stands, at 12.5px type.
     WHAT IS STILL NOT PROVED HERE: that the fade PAINTS. The mask is a rule until a shot is read;
     tests/smoke.js holds the rule at eleven widths, nothing holds the paint, and what it would
     take to hold it is open. */
  const foot = await s.p.evaluate(() => {
    const ELL = String.fromCharCode(0x2026);
    const foo = document.querySelector("footer");
    const bolds = Array.from(foo.querySelectorAll("b"));
    const licence = bolds.filter(el => /Licence/.test(el.textContent))[0];
    if (!licence) return { step: "no licence name" };
    /* A Range over the CONTENTS, which works the same for the element and for a bare text node,
       and gives where the ink lands rather than where a box is. */
    const inkOf = node => {
      const r = document.createRange();
      r.selectNodeContents(node);
      const b = r.getBoundingClientRect();
      return { top: Math.round(b.top * 100) / 100, bottom: Math.round(b.bottom * 100) / 100,
               rects: r.getClientRects().length };
    };
    const cs = getComputedStyle(licence);
    const mine = inkOf(licence);
    /* NEIGHBOURS ON THE SAME LINE ONLY, and "the same line" is a window far wider than the fault
       being looked for (4.75px) and far narrower than a line of this footer (18.75px), so a
       neighbour is never chosen for agreeing. One rect, because a run broken across two lines has
       no single baseline to compare with. */
    const SAME_LINE = 12;
    const near = [];
    const walk = n => {
      for (const c of n.childNodes) {
        if (c === licence) continue;
        if (c.nodeType === 3 && c.textContent.trim()) {
          const ink = inkOf(c);
          if (ink.rects === 1 && Math.abs(ink.bottom - mine.bottom) < SAME_LINE)
            near.push({ text: c.textContent.trim().slice(0, 16), ink });
        } else if (c.nodeType === 1) walk(c);
      }
    };
    walk(foo);
    const off = near.map(o => Math.round(Math.abs(o.ink.bottom - mine.bottom) * 100) / 100);
    return { step: "read", whiteSpace: cs.whiteSpace, overflow: cs.overflow,
             textOverflow: cs.textOverflow, verticalAlign: cs.verticalAlign,
             text: licence.textContent, glyph: licence.textContent.indexOf(ELL) > -1,
             ink: mine, near, off, worst: off.length ? Math.max.apply(null, off) : -1 };
  });
  /* THE OVERFLOW IS MADE, NOT WAITED FOR: at the window's floor the name still fits (205px of ink
     in the room it has), and a fade nothing can reach is a fade nothing can check. The room is
     taken from the element rather than from the window, because that is the same geometry a
     longer licence name or a larger type gives - and both have happened this month. Put back
     afterwards, and the leg says what it found before, during and after. */
  const cutPass = await s.p.evaluate(async () => {
    const wait = ms => new Promise(r => setTimeout(r, ms));
    const el = document.querySelector("footer .nw");
    if (!el) return { step: "no footer .nw" };
    /* THE WHOLE PASS, NOT markCut(el). Handing the element to markCut() would prove only that the
       engine can mark an element it is given, which it can for any element on the page;
       markCutText() is the pass the product runs, it takes its subjects from CUT_SEL, and taking
       footer .nw back out of that list is exactly the regression this clause is here to catch. */
    if (typeof markCutText !== "function") return { step: "no markCutText on the page" };
    const before = { cls: el.className, title: el.title };
    el.style.maxWidth = "120px";
    markCutText();
    await wait(300);
    const cs = getComputedStyle(el);
    const after = { cls: el.className, title: el.title,
                    mask: cs.maskImage === "none" ? cs.webkitMaskImage : cs.maskImage,
                    over: Math.round((el.scrollWidth - el.clientWidth) * 100) / 100 };
    el.style.maxWidth = "";
    markCutText();
    await wait(300);
    return { step: "read", before, after, back: { cls: el.className, title: el.title } };
  });
  const cutNow = cutPass.step === "read"
    && cutPass.before.cls.indexOf("is-cut") < 0 && cutPass.before.title === ""
    && cutPass.after.cls.indexOf("is-cut") > -1 && cutPass.after.cls.indexOf("cut-r") > -1
    && cutPass.after.title === (foot.text || "?").trim()
    && cutPass.after.over > 0 && cutPass.after.mask.indexOf("linear-gradient") === 0
    && cutPass.back.cls.indexOf("is-cut") < 0 && cutPass.back.title === "";
  check(foot.step === "read" && foot.whiteSpace === "nowrap"
    && foot.overflow === "hidden" && foot.textOverflow === "clip" && !foot.glyph && cutNow,
    "1y the footer's licence name is one line, contained, and ends in NO ellipsis - the cut pass"
    + " is what says where it stops, and taking its room away puts the fade on it and the whole"
    + " name on its title: " + JSON.stringify(foot) + " " + JSON.stringify(cutPass));
  check(foot.step === "read" && foot.off.length >= 1 && foot.worst >= 0 && foot.worst <= 1,
    "1y2 and its ink sits on the line it is part of: the worst of " + foot.off.length
    + " comparison(s) with the footer text beside it is " + foot.worst + "px, against 4.75px under"
    + " the rule that lifted it (an inline-block takes its baseline from its bottom margin edge): "
    + JSON.stringify(foot.ink) + " against " + JSON.stringify(foot.near));
  await s.stop();
  pristine();

  /* ---- 2c: the catalog on screen, which is a separate launch because accepting reloads ---- */

  });
  /* ---- 1h: the shell's own context menu and a page that stops (feel pass native-1, quiet-17) ---
     The menu is read from the shell's stdout under ETIUDA_TEST_CONTEXT_MENU, never popped: a
     native menu takes the pointer and the keyboard of whoever is at the desk. Page.crash is a
     real renderer crash; the second one inside a minute is the shell's to ask about, and the
     placed-aside window logs the question in place of the box. */
  await step("[1h/7] right-click, and a page that stops", async () => {
  phase("[1h/7] right-click, and a page that stops");
  const udM = newUserData("menu", withFixture);
  const deskM = path.join(udM, "desk.json");
  const dm = JSON.parse(fs.readFileSync(deskM, "utf8"));
  dm.keys.eUiLang = "pl";
  fs.writeFileSync(deskM, JSON.stringify(dm), "utf8");
  /* Seated: a packaged desk with no sign-in hides the search box behind its door. */
  s = await seatedLaunch(udM, [], { ETIUDA_TEST_CONTEXT_MENU: "1" });
  const cdp = await s.p.target().createCDPSession();
  const at = await s.p.evaluate(() => { const r = document.getElementById("intent").getBoundingClientRect();
    return { x: r.x + 20, y: r.y + r.height / 2 }; });
  for (const type of ["mousePressed", "mouseReleased"])
    await cdp.send("Input.dispatchMouseEvent", { type, x: at.x, y: at.y, button: "right", clickCount: 1 });
  await sleep(800);
  const menuLine = s.said.join("\n").split("\n").filter(l => /etiuda: context menu /.test(l));
  let items = null;
  try { items = JSON.parse(menuLine[0].replace(/^.*etiuda: context menu /, "")).map(i => i[0]); } catch (x) { /* none */ }
  const menu1 = menuItemsHeld(items);
  check(menuLine.length === 1 && menu1.ok,
    "1h a right-click in the search box of a Polish desk opens the shell's menu with the edit"
    + " commands in Polish"
    + (menu1.missing.length ? ", missing " + menu1.missing.join(", ") : "")
    + ": " + JSON.stringify(items) + " from " + menuLine.length + " menu line(s)");
  await cdp.detach().catch(() => {});

  const booted = pg => Promise.race([pg.evaluate(() => typeof window.E_VERSION === "string").catch(() => false), sleep(4000).then(() => false)]);
  const crash = async pg => { const c = await pg.target().createCDPSession(); c.send("Page.crash").catch(() => {}); };
  await crash(s.p);
  await sleep(5000);
  const back = (await s.b.pages()).find(x => /etiuda\.html/.test(x.url()));
  const backUp = !!back && await booted(back);
  const stopped = s.said.join("\n").split("\n").filter(l => /etiuda: the page stopped \(crashed/.test(l)).length;
  check(backUp && stopped === 1,
    "1h2 a renderer that crashes is reloaded and boots again within 5 s (" + backUp + "), and the shell"
    + " says why, once: " + stopped + " line(s)");
  if (back) await crash(back);
  await sleep(3000);
  /* The recovery window's page has no script, so it is read and clicked through the DOM and input
     domains rather than by evaluating anything in it. */
  const asks = s.said.join("\n").split("\n").map(l => l.trim()).filter(l => l.indexOf("etiuda: the recovery window asks: ") > -1);
  const box = (await s.b.pages()).find(x => /etiuda-recovery-\d+\.html$/.test(x.url()));
  const boxFile = box ? decodeURIComponent(new URL(box.url()).pathname).replace(/^\/([A-Za-z]:)/, "$1") : "";
  let seen = null, clickedRestart = false;
  if (box) {
    const c = await box.target().createCDPSession();
    try {
      const { root } = await c.send("DOM.getDocument", { depth: -1 });
      const html = (await c.send("DOM.getOuterHTML", { nodeId: root.nodeId })).outerHTML;
      seen = { lang: (/<html lang="([a-z]+)"/.exec(html) || [])[1], h1: (/<h1>([^<]*)<\/h1>/.exec(html) || [])[1],
        links: [...html.matchAll(/<a href="([^"]*)"[^>]*>([^<]*)<\/a>/g)].map(m => [m[1], m[2]]), scripts: (html.match(/<script/gi) || []).length };
      const { nodeId } = await c.send("DOM.querySelector", { nodeId: root.nodeId, selector: 'a[href="?answer-0"]' });
      const q = (await c.send("DOM.getBoxModel", { nodeId })).model.content;
      const at = { x: (q[0] + q[4]) / 2, y: (q[1] + q[5]) / 2 };
      for (const type of ["mousePressed", "mouseReleased"])
        await c.send("Input.dispatchMouseEvent", { type, x: at.x, y: at.y, button: "left", clickCount: 1 });
      clickedRestart = true;
    } catch (x) { seen = Object.assign(seen || {}, { err: x.message }); }
    await c.detach().catch(() => {});
  }
  const links1 = recoveryLinksHeld(seen && seen.links);
  check(asks.length === 1 && asks[0].endsWith("Etiuda Desk niespodziewanie się zatrzymała.") && !!seen && seen.lang === "pl"
        && seen.h1 === "Etiuda Desk niespodziewanie się zatrzymała." && seen.scripts === 0
        && links1.ok,
    "1h3 a second crash inside the minute asks, in Polish, in a recovery window of Etiuda Desk's own rather than reloading"
    + " again"
    + (links1.missing.length ? ", missing " + links1.missing.join(", ") : "")
    + ": " + asks.length + " question(s) logged, and the window's page reads " + JSON.stringify(seen));
  await sleep(5000);
  const after = await s.b.pages();
  const again = after.find(x => /etiuda\.html/.test(x.url()));
  const againUp = !!again && await booted(again);
  check(clickedRestart && againUp && !after.some(x => /etiuda-recovery-/.test(x.url())) && !!boxFile && !fs.existsSync(boxFile),
    "1h4 and its Restart, clicked, reloads the desk, which boots again (" + againUp + "), closes the recovery window and"
    + " takes its page's file away: clicked " + clickedRestart + ", file " + boxFile + " still there: " + (!!boxFile && fs.existsSync(boxFile)));
  await s.stop();
  });
  await step("[2/7] the catalog on screen", async () => {
  phase("[2/7] the catalog on screen");
  const udB = newUserData("b", withFixture);
  s = await launch(udB, [], null, null, undefined, { seated: true });
  const offerUp = await s.p.evaluate(() => !!document.querySelector("#ecYes"));
  clicked = await s.p.evaluate(() => { const y = document.querySelector("#ecYes"); if (!y) return false; y.click(); return true; });
  await sleep(6000);
  pages = await s.b.pages();
  const land = await pages[0].evaluate(SEEN);
  const deskAfterAccept = deskKeys(udB);
  check(offerUp && clicked && land.cards === FIXTURE_CARDS,
    "2c accepting the offer puts the catalog on screen: " + land.cards + " cards against the fixture's "
    + FIXTURE_CARDS + " (the offer was up: " + offerUp + ", and was clicked: " + clicked + ")");
  if (land.cards !== FIXTURE_CARDS) {
    note("the offer is back up: " + land.offer + ", and desk.json holds "
      + Object.keys(deskAfterAccept).length + " keys in " + fs.statSync(path.join(udB, "desk.json")).size + " bytes");
    note("accepting reloads the document (catalog-file.js), and shell/main.js caches deskKeys on the");
    note("first etiuda:desk and never refreshes it after a write, so the second load of the document");
    note("in one app run is handed the desk as it was at app START. See check 2d.");
  }
  /* Named separately so the cause is a check with a verdict rather than a note under a failure. */
  const survive = await pages[0].evaluate(async () => {
    const wait = ms => new Promise(r => setTimeout(r, ms));
    window.lsSet("eReloadWitness", "kept");
    await wait(300);
    return true;
  });
  await sleep(500);
  const witnessOnDisk = deskKeys(udB).eReloadWitness === "kept";
  await pages[0].reload({ waitUntil: "load" });
  await sleep(3500);
  const afterReload = await (await s.b.pages())[0].evaluate(() => ({
    handed: String(window.E_HOST.deskRead()).slice(0, 40),
    witness: window.lsGet("eReloadWitness"),
  }));
  check(survive && witnessOnDisk && afterReload.witness === "kept",
    "2d a key written before an in-app reload is still the engine's after it: on disk before "
    + witnessOnDisk + ", lsGet after " + JSON.stringify(afterReload.witness)
    + ", and the host handed the page " + JSON.stringify(afterReload.handed));
  await s.stop();

  /* ---- 2e to 2k: THE CATALOG FOLDER, board item 368 ---------------------------------------
     A desk keeps its catalogs in one folder, the newest of them is what loads, and the folder is
     a setting. Every reading below is a card count out of the page or a line the shell printed;
     no catalog's contents are read, printed or compared here. */

  });
  await step("[2b/7] the catalog folder", async () => {
  phase("[2b/7] the catalog folder");
  const udF = newUserData("folder");
  /* Both in the folder at once, the older of the two first, so "the newest wins" is a CHOICE
     between two present candidates rather than the only file there being loaded.
     SAMPLE_NOED AND NOT SAMPLE, since board 497: a file whose bytes are the shipped sample's IS
     the sample wherever it sits, and the sample is never counted ahead of another catalog, so
     this pair would be answering that rule instead of the dates. It keeps the sample's NAME,
     which is the other half of 497 - what a file is called decides nothing. */
  placeEc(catFolder("folder"), SAMPLE_NOED, "sample-catalog.ec", 60);
  placeEc(catFolder("folder"), FIX, "newer-edition.ec", 1);
  s = await launch(udF, [], null, null, undefined, { seated: true });
  const folderSeen = await s.p.evaluate(SEEN);
  check(folderSeen.catalogCards === FIXTURE_CARDS && folderSeen.catalogCards !== SAMPLE_CARDS,
    "2e the newest .ec in the catalog folder is the one that loads: " + folderSeen.catalogCards
    + " cards, the newer fixture's " + FIXTURE_CARDS + " and not the older sample's " + SAMPLE_CARDS);
  check(s.said.some(l => l.indexOf("newer-edition.ec, " + FIXTURE_CARDS + " cards") > -1),
    "2f and the shell says which file it read, by name and with the same count");
  const offerLine = await s.p.evaluate(() => {
    const subs = document.querySelectorAll("#eCatalogOffer .ec-sub");
    const last = subs[subs.length - 1];
    return last ? Array.from(last.querySelectorAll("code")).map(c => c.title || c.textContent) : null;
  });
  check(!!offerLine && offerLine.length === 2 && offerLine[0] === "newer-edition.ec"
        && offerLine[1] === catFolder("folder"),
    "2g and the offer on screen names that file AND the folder it came out of: "
    + JSON.stringify(offerLine));
  await s.stop();

  /* The control, and it is the same folder with the two times swapped: were 2e reading anything
     but the modification times it would answer the same both ways. */
  placeEc(catFolder("folder"), SAMPLE_NOED, "sample-catalog.ec", 1);
  placeEc(catFolder("folder"), FIX, "newer-edition.ec", 60);
  s = await seatedLaunch(udF);
  const swapped = await s.p.evaluate(SEEN);
  check(swapped.catalogCards === SAMPLE_CARDS,
    "2E control: with the sample made the newer of the two, the same folder loads "
    + swapped.catalogCards + " cards, the sample's " + SAMPLE_CARDS
    + ". So 2e is reading the modification times and not the order of the listing");
  await s.stop();

  /* ---- 2h to 2j: changing the folder, which re-aims the watch without a restart ------------ */

  const udG = newUserData("change");                       // pinned at an EMPTY folder of its own
  other = path.join(LAB, "cat-change-2");
  placeEc(other, FIX, "moved-here.ec", 1);
  s = await seatedLaunch(udG, [], { ETIUDA_TEST_PICK_FOLDER: other });
  const before2 = await s.p.evaluate(SEEN);
  /* ONE DOOR TO THE FOLDER, and it is the Library's. Both screens are reached the way a person
     reaches them, the menu then the fold, because the claim is about what each one offers. The
     button itself opens a native folder dialog, which no page can drive, so the write its
     handler makes is made below instead. */
  row = await s.p.evaluate(async () => {
    const wait = ms => new Promise(r => setTimeout(r, ms));
    const menu = async act => {
      const btn = document.getElementById("settingsBtn");
      if (!btn) return false;
      btn.click(); await wait(400);
      const item = document.querySelector('#settingsMenu [data-act="' + act + '"]');
      if (!item) return false;
      item.click(); await wait(1000);
      return true;
    };
    if (!(await menu("manage"))) return { step: "no Library item in the menu" };
    const fold = document.querySelector('#screenHost details.manage-sec[data-mg="data"]');
    if (!fold) return { step: "no catalog fold" };
    if (!fold.open) fold.querySelector("summary").click();
    await wait(800);
    /* WHERE EVERY ACT OF THIS SECTION LIVES NOW, board 452: the folder named on the title line, a
       catalog's own acts in its row, the Library's own in Catalog and data's rows. Read as places
       rather than as presence - a button that exists in the wrong home is the failure.
       Since 8f62feae (2026-11-09) the folder's path and its Change button (the ids) stand on the
       section's data bar, the list's header inside the fold, and the Library tab hides the title
       line except while searching, when the bar hides and the title line shows the same folder
       without ids. So the bar is a home, not a stray, and the title line's copy is read as present.
       With the Library's Catalog & data, design A, the bar went: the path and its buttons stand in
       the Catalog folder row of On this computer, a panel after the list's, and the body holds the list and that panel alone. */
    const q = sel => document.querySelector(sel);
    const pathEl = q("#mgCatFolderPath"), change = q("#mgCatFolder");
    const exp = q("#mgExportCatalog"), imp = q("#mgImportCatalog"), close = q("#mgClose");
    const r = change ? change.getBoundingClientRect() : null;
    const got = { path: pathEl ? pathEl.title : null,
                  whole: pathEl ? pathEl.textContent : null,
                  button: !!change && !!r && r.width > 0 && r.height > 0,
                  worded: !!change && change.textContent.trim() === "Change folder…",
                  onBar: !!pathEl && !!change && !!pathEl.closest('details.manage-sec[data-mg="data"] .ec-here .set-row[data-row="folder"]')
                    && !!change.closest('details.manage-sec[data-mg="data"] .ec-here .set-row[data-row="folder"]'),
                  titleNames: !document.querySelector('details.manage-sec[data-mg="data"] > summary .ec-where'),
                  loadedRow: !!document.querySelector("#mgCatList .ec-row.is-loaded"),
                  exportInRow: !!exp && !!exp.closest(".ec-row.is-loaded"),
                  importInRow: !!imp && !!imp.closest('.mg-data-acts .set-row[data-row="load"]'),
                  noClose: !close,
                  openWord: !!q("#mgCatOpen") && q("#mgCatOpen").textContent.trim() === "Open folder",
                  strays: [...document.querySelectorAll('details.manage-sec[data-mg="data"] .manage-secbody > *')]
                            .map(n => n.className) };
    document.querySelector('#tabsBar .tab.screen[data-sid="library"] .tab-x').click(); await wait(600);
    /* Settings is opened last and left open: the leg below reads its actions bar. */
    if (!(await menu("settings"))) return { step: "no Settings item in the menu" };
    return Object.assign({ step: "open" }, got,
      { setFolds: [...document.querySelectorAll("#screenHost [data-sx]")]
                    .map(d => d.getAttribute("data-sx")) });
  });
  check(row.step === "open" && row.setFolds.indexOf("catalog") < 0 && row.path === catFolder("change")
        && row.button && row.worded && row.whole === row.path && row.openWord && row.onBar && row.titleNames && row.exportInRow === row.loadedRow
        && row.importInRow
        && row.noClose && row.strays.join(",") === "ec-list,sx-card ec-pn ec-here",
    /* MOVED with design A: the sentence said "on Catalog and data's bar", and the body held the bar, the list and the acts' rows. */
    "2h the folder is named and changed in the Library alone, in On this computer's Catalog folder row (the title line no longer names it a second time), with each act in"
    + " the home it belongs to and nothing floating in the body; Settings offers no catalog"
    + " section at all (452): " + JSON.stringify(row));
  const setBar = await s.p.evaluate(() => {
    const data = document.querySelector('#screenHost [data-sx="reset"]'); /* was data-sx="data", Data and defaults */
    if (data) data.click();
    const reset = document.getElementById("setReset");
    const body = document.getElementById("setBody");
    const cross = document.querySelector('#tabsBar .tab.screen[data-sid="settings"] .tab-x');
    return {
      step: reset && body && body.contains(reset) ? "read" : "missing",
      inBody: !!(reset && body && body.contains(reset)),
      close: !!document.getElementById("setClose"),
      cross: !!(cross && cross.offsetParent)
    };
  });
  check(setBar.step === "read" && setBar.inBody && setBar.close === false && setBar.cross,
    "2h2 Settings' Reset defaults is a row inside its own Reset defaults page (was Data and defaults), the screen has no Close, and the tab has its cross: "
    + JSON.stringify(setBar));
  /* The folder is chosen through the shell's picker, answered by the copy's stand-in, then written as the page writes it. */
  moved = await s.p.evaluate(async dir => { const got = await window.E_HOST.pickCatalogFolder("Catalog folder"); return got === dir ? window.lsSet("eCatalogFolder", got) : false; }, other);
  await sleep(4000);
  /* The engine's page by its URL, not the first page by order: a seated launch may hold another page beside it. */
  const afterMove = await ((await s.b.pages()).filter(p => /etiuda\.html$/i.test(p.url()))[0] || s.p).evaluate(SEEN);
  check(moved !== false && before2.cards === 0 && !before2.offer && afterMove.offer,
    "2i changing the folder re-scans at once: " + before2.cards + " cards and offer "
    + before2.offer + " on the empty folder, offer " + afterMove.offer + " after the change");
  check(s.said.some(l => l.indexOf("moved-here.ec, " + FIXTURE_CARDS + " cards") > -1)
        && s.said.some(l => l.indexOf("catalog folder " + other) > -1),
    "2j and the shell followed the setting to the new folder and read the file there, by name");
  await s.stop();

  /* The control: the same write, to a folder holding nothing. An offer here would mean 2i was
     watching a clock rather than a folder. */
  const emptyDir = path.join(LAB, "cat-change-3");
  fs.mkdirSync(emptyDir, { recursive: true });
  const udH = newUserData("change2");
  placeEc(catFolder("change2"), FIX, "here.ec", 1);
  s = await seatedLaunch(udH, [], { ETIUDA_TEST_PICK_FOLDER: emptyDir });
  const hadOffer = await s.p.evaluate(SEEN);
  await s.p.evaluate(() => { const y = document.querySelector("#ecYes"); if (y) y.click(); });
  await sleep(6000);
  pg = (await s.b.pages())[0];
  await pg.evaluate(async dir => { const got = await window.E_HOST.pickCatalogFolder("Catalog folder"); if (got === dir) window.lsSet("eCatalogFolder", got); }, emptyDir);
  await sleep(4000);
  pg = (await s.b.pages())[0];
  const afterEmpty = await pg.evaluate(SEEN);
  check(hadOffer.offer && !afterEmpty.offer && afterEmpty.cards === FIXTURE_CARDS,
    "2I control: pointed at a folder holding no catalog the same change raises no offer ("
    + afterEmpty.offer + ") and leaves the loaded catalog where it is (" + afterEmpty.cards
    + " cards). So 2i is the new folder's file and not the act of changing the setting");
  await s.stop();

  /* ---- 2k: the default folder, the one leg that may touch this machine --------------------- */

  /* The default catalog folder is catalogs/ inside Documents/Etiuda; the desks/ folder sits beside it. */
  const DOCS_ROOT = path.join(os.homedir(), "Documents", "Etiuda"), DOCS = path.join(DOCS_ROOT, "catalogs");
  const rootExisted = fs.existsSync(DOCS_ROOT), docsExisted = fs.existsSync(DOCS);
  /* A FIRST RUN GIVES THIS FOLDER THE SAMPLE, where no file of its name is there
     already; the sample is on disk after the run, and one this run wrote is taken away again below. */
  const docsSample = path.join(DOCS, "sample-catalog.ec");
  const sampleExisted = fs.existsSync(docsSample);
  const udI = newUserData("firstrun", null, true);         // NOT pinned: the real default
  s = await launch(udI, [], undefined, undefined,
    "this leg asks what a first run with no setting reads, and the answer IS this machine's"
    + " Documents/Etiuda; a pin or a redirect here would delete the question. It reads the"
    + " folder's NAME off the shell's own stdout and no card in it, and it puts the folder back"
    + " if it made it.");
  const saidFolder = s.said.some(l => l.indexOf("catalog folder " + DOCS) > -1);
  await s.stop();
  const wroteSample = !sampleExisted && fs.existsSync(docsSample);
  check(saidFolder && fs.existsSync(DOCS) && (sampleExisted || wroteSample),
    "2k a first run with no folder set makes Documents/Etiuda/catalogs and reads from it: the shell named "
    + DOCS + " (" + saidFolder + ") and it is on disk (" + fs.existsSync(DOCS) + "), and the sample is in it ("
    + (sampleExisted ? "it was there before" : "written by this run") + ")"
    + (docsExisted ? "; it was there before this run, so only the naming is this run's" : ""));
  /* Put back what this run made, and only that: the sample it wrote, then the
     folder, where this run made it - rmdirSync refuses a folder holding anything, so a desk that
     has since put a catalog in it keeps both. */
  if (!sampleExisted) {
    try { fs.unlinkSync(docsSample); } catch (x) { /* none was seeded */ }
  }
  if (fs.existsSync(docsSample) && !sampleExisted)
    note("the sample this leg seeded could not be removed and stays: " + docsSample);
  if (!docsExisted) {
    try { fs.rmdirSync(DOCS); } catch (x) { note("Documents/Etiuda/catalogs is not empty and stays: " + DOCS); }
  }
  if (!rootExisted) {
    try { fs.rmdirSync(DOCS_ROOT); } catch (x) { note("Documents/Etiuda is not empty and stays: " + DOCS_ROOT); }
  }

  /* ---- 2k2 to 2k4: the sample the installer carries, and the two folders --------------------
     The subject is the desk's own Documents/Etiuda, read beside the folder Etiuda Desk is installed in,
     which app.getPath cannot redirect from outside the process, so these launches set
     ETIUDA_TEST_DOCUMENTS and drive a Documents folder of the lab's own. 2k above is the leg that
     keeps asking for the real one.
     The sample is read out of the tree by this process for its card count, the way every other
     count in this file is read from the document it is a count of. */
  });
  await step("[2d/7] the sample a first run is given", async () => {
  phase("[2d/7] the sample a first run is given");
  const SAMPLE_IN_TREE = path.join(E.ROOT, "shell", "sample-catalog.ec");
  const SEED_CARDS = cardsOf(SAMPLE_IN_TREE);
  const seedDocs = name => { const d = path.join(LAB, "docs-" + name); fs.mkdirSync(d, { recursive: true }); return d; };
  const seededDir = d => path.join(d, "Etiuda", "catalogs");
  listed = d => { try { return fs.readdirSync(seededDir(d)).sort(); } catch (x) { return ["<no folder>"]; } };

  /* WHAT A FIRST RUN PUTS ON SCREEN, read once the tour has had its moment: the empty desk with
     its mark, nothing loaded, no catalog offer and no window, and the tour's first bubble, which
     stands clear of the mark. The mark and the bubble are read as rectangles.
     THE TOUR IS WAITED FOR, then given its moment (board 817): its bubble and Skip must both stand on screen, polled
     for up to 20 s, and the 2200 ms run from there, not from the launch. Measured on 2026-09-29 over six first runs
     of one lab: the bubble stood after 2 ms, 1629, 1632, 2613 and 15653 ms, and once was not up at the 2.2 s read at
     all, so a fixed sleep from the launch read a tour still to come as no tour. `tourAt` is that wait, -1 where the
     tour never stood; 2k2 and 2k3 assert the bubble stands, 2k2b reads its title. */
  const FIRST_SCREEN = async p => {
    const t0 = Date.now();
    let tourAt = -1;
    while (Date.now() - t0 < 20000) {
      const up = await p.evaluate(() => ["tourCard", "tourSkip"].every(id => {
        const el = document.getElementById(id); return !!el && el.getBoundingClientRect().width > 0; })).catch(() => false);
      if (up) { tourAt = Date.now() - t0; break; }
      await new Promise(r => setTimeout(r, 100));
    }
    await new Promise(r => setTimeout(r, 2200));
    return Object.assign({ tourAt }, await p.evaluate(() => {
      const box = el => { if (!el) return null; const r = el.getBoundingClientRect();
        return r.width ? [Math.round(r.left), Math.round(r.top), Math.round(r.right), Math.round(r.bottom)] : null; };
      const mark = box(document.querySelector(".brand svg")), bub = box(document.getElementById("tourCard"));
      const apart = !!mark && !!bub && (bub[2] <= mark[0] || bub[0] >= mark[2] || bub[3] <= mark[1] || bub[1] >= mark[3]);
      return { cards: document.querySelectorAll("#list .card").length, offer: !!document.querySelector("#eCatalogOffer"),
        window: !!document.querySelector("body > .modal:not([hidden])"), mark: !!mark, tour: !!bub, apart,
        title: (document.getElementById("tourTitle") || {}).textContent || "",
        field: !!document.querySelector("#tourField:not([hidden]) .e-name-inp"),
        sample: !!document.getElementById("emptySample"), load: !!document.getElementById("emptyLoad"),
        now: ((document.querySelector("#catNow .cn-none:not([hidden])") || {}).textContent || "") };
    }));
  };
  const docsA = seedDocs("fresh");
  const udS1 = newUserData("seed-fresh", null, true);
  s = await seatedLaunch(udS1, [], { ETIUDA_TEST_DOCUMENTS: docsA });
  const seedFirst = await FIRST_SCREEN(s.p);
  await s.stop();
  const seededFiles = listed(docsA);
  const givenSame = seededFiles.join(",") === "sample-catalog.ec"
    && fs.readFileSync(path.join(seededDir(docsA), "sample-catalog.ec")).equals(fs.readFileSync(SAMPLE_IN_TREE));
  check(givenSame && !seedFirst.sample && seedFirst.load && seedFirst.cards === 0
        && !seedFirst.offer && !seedFirst.window && seedFirst.mark && seedFirst.tour && seedFirst.apart
        && seedFirst.title === "Welcome to Etiuda Desk" && seedFirst.field && seedFirst.now === "No catalog loaded",
    "2k2 a first run gives its catalog folder the sample, byte for byte, and loads nothing, and the empty desk offers Load"
    + " and no button of its own for the sample Etiuda ships: the folder holds " + JSON.stringify(seededFiles)
    + ", a sample button " + seedFirst.sample + ", Load " + seedFirst.load
    + ", and the screen is the empty desk with its mark, no offer and no window, the tour's first bubble"
    + " asking the name clear of the mark and the band saying no catalog is loaded: " + JSON.stringify(seedFirst)
    + ". The sample in the tree holds " + SEED_CARDS + " cards, counted by this process");

  /* 2k2b: THE SAME FIRST RUN ON A POLISH SYSTEM, the shell started with Chromium's own --lang, which
     is the locale Windows' display language gives it: the interface and the first chat are Polish,
     and so is the tour's first bubble. */
  const docsP = seedDocs("polish");
  const udSP = newUserData("seed-polish", null, true);
  s = await seatedLaunch(udSP, ["--lang=pl"], { ETIUDA_TEST_DOCUMENTS: docsP });
  const plScreen = await FIRST_SCREEN(s.p);
  const plFirst = Object.assign(await s.p.evaluate(() => ({ nav: navigator.language,
    ui: document.documentElement.lang, reply: lang })), { title: plScreen.title, now: plScreen.now });
  await s.stop();
  check(plFirst.ui === "pl" && plFirst.reply === "pl" && plFirst.title === "Witamy w Etiudzie Desk"
        && plFirst.now === "Nie wczytano katalogu",
    "2k2b on a Polish system the first run speaks Polish, interface and first chat, and so do the tour's"
    + " first bubble and the band: " + JSON.stringify(plFirst));

  /* The same first run into a folder that already holds a catalog, board item 497: the sample is
     given all the same - it is a special catalog rather than a stand-in for a missing one - and it
     is still not what opens. The folder's own file is dated six hours back, so newest-wins would take
     the sample if it were counted with the others. Which file the shell read is taken off its own
     stdout by path: no name and no card of this fixture is read here. */
  const docsB = seedDocs("taken");
  fs.mkdirSync(seededDir(docsB), { recursive: true });
  const mineEc = path.join(seededDir(docsB), "mine.ec");
  fs.copyFileSync(FIX, mineEc);
  const mineAt = (Date.now() - 6 * 3600 * 1000) / 1000;
  fs.utimesSync(mineEc, mineAt, mineAt);
  const udS2 = newUserData("seed-taken", null, true);
  s = await seatedLaunch(udS2, [], { ETIUDA_TEST_DOCUMENTS: docsB });
  /* On a first run the tour's own step asks for a catalog, so the offer waits for the tour and
     rises when it is skipped.
     WAITED FOR, NOT SLEPT ON (board 817): the leg used to sleep, click Skip blind and read the offer once 800 ms
     later, and its message said "with the tour up" whether or not the tour was up. One red on 2026-09-29, under four
     suites at once, could not say whether the tour was late, the offer slow, or the product wrong. So FIRST_SCREEN
     waits for the tour's bubble and Skip to stand on screen (Skip is in the page from the start, so being there says
     nothing; one run found it at 1 ms with no tour up at 2.2 s), the screen with the tour standing is read as 2k2
     reads it, Skip is clicked only where it stands, and after the click the offer is polled for (up to 30 s); both
     times are printed, and so is what stood when Skip was clicked.
     THE OFFER IS DUE AT ONCE, and a late one fails: Skip ends the tour and the
     tour's queue raises the offer in that same task, so it must stand within OFFER_DUE ms of the click, the moment the
     old leg read it at. Clean runs read it 1 to 3 ms after Skip; the 30 s poll only says how late a late one came. No
     other leg holds that the offer rises in Skip's own task. */
  const OFFER_DUE = 800;
  const pollPage = async (fn, ms) => { const t0 = Date.now();
    while (Date.now() - t0 < ms) { if (await s.p.evaluate(fn).catch(() => false)) return Date.now() - t0; await sleep(100); }
    return -1; };
  const takenFirst = await FIRST_SCREEN(s.p);
  const skipAfter = takenFirst.tourAt;
  const skipped = await s.p.evaluate(() => { const k = document.getElementById("tourSkip");
    if (!k || !k.getBoundingClientRect().width) return false; k.click(); return true; });
  const offerAfter = skipped ? await pollPage(() => !!document.querySelector("#ecYes"), 30000) : -1;
  const takenSeen = await s.p.evaluate(SEEN);
  const takenRead = (s.said.join(" | ").match(/catalog read from ([^,]+),/) || [])[1] || "";
  await s.stop();
  const takenFiles = listed(docsB);
  check(takenFiles.join(",") === "mine.ec,sample-catalog.ec" && path.basename(takenRead) === "mine.ec"
        && skipAfter > -1 && !takenFirst.offer && takenFirst.tour && skipped && offerAfter > -1 && offerAfter <= OFFER_DUE
        && takenSeen.offer,
    "2k3 a first run into a folder that ALREADY holds a catalog puts the sample beside it and still"
    + " opens the folder's own over the sample: " + JSON.stringify(takenFiles)
    + ", the file the shell read " + JSON.stringify(path.basename(takenRead))
    + " though it is six hours older than the build's sample"
    + ", and that catalog is offered once the tour is skipped and not before: Skip "
    + (skipAfter > -1 ? "and the tour's bubble stood after " + skipAfter + " ms" : "and the tour's bubble never stood in 20000 ms")
    + ", then the tour up " + takenFirst.tour + " and the offer " + takenFirst.offer + ", Skip clicked " + skipped
    + ", the offer " + (offerAfter > -1 ? "up " + offerAfter + " ms after" + (offerAfter > OFFER_DUE ? ", LATE: due within " + OFFER_DUE + " ms" : "")
      : "not up within 30000 ms") + " (" + takenSeen.offer + " at the last read)");

  /* 2k4: TWO FOLDERS AND WHICH COPY IS IN USE. The copy 2k2's first
     run gave Documents/Etiuda is the one listed, once, as a plain row, being byte for byte the shipped
     copy; another file of exactly that name put in its place (the sample less its edition, so the two
     differ in bytes) is the same one row, now saying it takes the shipped copy's place; taken away,
     the shipped copy is listed as Etiuda's own and the copy is not given again,
     since this desk has given it once. The Library is opened afresh for each reading, since what is
     read is the host's listing. */
  const COPY_ROWS = async () => {
    const pg = (await s.b.pages())[0];
    return pg.evaluate(async () => {
      const wait = ms => new Promise(r => setTimeout(r, ms));
      if (!document.getElementById("modal").hidden) closeModal();
      if (document.getElementById("mgCatList")) closeScreenTab("library");
      await wait(300);
      document.getElementById("settingsBtn").click(); await wait(300);
      document.querySelector('#settingsMenu [data-act="manage"]').click(); await wait(1200);
      const fold = document.querySelector('#screenHost details.manage-sec[data-mg="data"]');
      if (fold && !fold.open) { fold.querySelector("summary").click(); await wait(1200); }
      const rows = Array.from(document.querySelectorAll("#mgCatList .ec-row")).map(r => ({
        name: (r.querySelector(".ec-name b") || {}).textContent || "",
        copy: (r.querySelector("[data-ec-copy]") || { getAttribute: () => "" }).getAttribute("data-ec-copy") }));
      closeScreenTab("library");
      return rows;
    });
  };
  s = await seatedLaunch(udS1, [], { ETIUDA_TEST_DOCUMENTS: docsA });
  await sleep(2200);
  await s.p.evaluate(() => { const k = document.getElementById("tourSkip"); if (k) k.click(); });
  await sleep(800);
  await escOffer(s.p);
  await sleep(600);
  const shipped = await COPY_ROWS();
  const ownCopy = path.join(seededDir(docsA), "sample-catalog.ec");
  fs.copyFileSync(SAMPLE_NOED, ownCopy);
  await sleep(6000);
  const replaced = await COPY_ROWS();
  fs.unlinkSync(ownCopy);
  await sleep(6000);
  const restored = await COPY_ROWS();
  /* 2k4b: A SAMPLE AN EARLIER BUILD SEEDED is read like any file of the name: the 09-17 edition,
     which the fixtures folder keeps as its sample-catalog.ec, put into Documents/Etiuda under the
     sample's name is the copy in use, listed once as the folder's. The file is hashed first, so a
     fixture that has moved on refuses rather than passing. */
  const SEEDED_FIX = FIXES.earlierSample;
  const seededSha = crypto.createHash("sha256").update(fs.readFileSync(SEEDED_FIX)).digest("hex");
  if (seededSha.slice(0, 16) !== "2fa81658b7ad2b4c") throw new Error("2k4b wants the 09-17 sample as " + SEEDED_FIX + " and found sha256 " + seededSha.slice(0, 16));
  fs.copyFileSync(SEEDED_FIX, ownCopy);
  await sleep(6000);
  const seeded = await COPY_ROWS();
  fs.unlinkSync(ownCopy);
  await sleep(1500);
  await s.stop();
  const one = rows => rows.length === 1 && rows[0].name === "sample-catalog.ec";
  check(one(shipped) && shipped[0].copy === "" && one(replaced) && replaced[0].copy === ""
        && one(restored) && restored[0].copy === "builtin" && listed(docsA).join(",") === "",
    "2k4 the Library lists the sample once, as the copy the first run gave Documents/Etiuda with nothing said of"
    + " it, with nothing said of it either once another file of that name differs, and removing it brings the shipped copy back rather than"
    + " giving it again: " + JSON.stringify({ shipped, replaced, restored }));
  check(one(seeded) && seeded[0].copy === "",
    "2k4b a sample an earlier build seeded into Documents/Etiuda, byte for byte the 09-17 edition, is the copy read:"
    + " the Library lists it once, as a plain row: " + JSON.stringify(seeded));

  /* ---- 2k5: the dot field under the cards, board item 419 ---------------------------------
     THE ONE CHECK IN THIS FILE THAT A PICTURE DECIDES, and it is here because no other reading
     can tell this fault from a pass: the rule parsed, the computed style was right and the field
     was painted UNDER the ground all the same - a z-index:-1 pseudo-element paints below an
     in-flow ancestor's background, and under the host the ground is .scroller rather than the
     canvas. The browser never showed it, so a browser leg cannot hold this line.
     THE FLAG'S THIRD VALUE IS WHAT MAKES A PICTURE POSSIBLE OFF SCREEN: under the default the
     shell shows no window at all, and a window nobody showed produces no frames, so
     captureScreenshot simply times out. Value 2 composites it where it stands, beyond the edge
     of every screen, and puts nothing on anybody's desk. This leg patched the shipped
     ready-to-show line to do that for itself until board item 537 gave the flag the value; the
     patch is gone and the shipped shell and page are what is photographed.
     THE CONTROL IS THE FIELD SWITCHED OFF in the same patch of the same launch, which is what
     makes this a measurement of the dots rather than of the sampler. */
  });
  await step("[2e/7] the ground the cards stand on", async () => {
  phase("[2e/7] the ground the cards stand on");
  pristine();
  /* Seated: a packaged desk with no sign-in hides the card area behind its door. */
  s = await seatedLaunch(newUserData("dots"), [], { ETIUDA_TEST_OFFSCREEN: "2" });
  /* Not now: the offer is answered, so nothing of it stands in the patch of ground pictured below. */
  await s.p.evaluate(() => { const n = document.querySelector("#ecNo"); if (n) n.click(); });
  await sleep(1200);
  const patchOf = async (tag) => {
    const box = await s.p.evaluate(() => {
      const m = document.querySelector("main"); const r = m.getBoundingClientRect();
      return { x: Math.round(r.x + 8), y: Math.round(r.y + r.height - 70), width: 48, height: 48 };
    });
    const png = path.join(LAB, "ground-" + tag + ".png");
    await s.p.screenshot({ path: png, clip: box, captureBeyondViewport: false });
    return JSON.parse(ps(PIXELS_PS1, ["-Png", png]));
  };
  /* The same patch at each display scale, emulated in this launch; the ratio each render answers
     is read back from the page, so a scale that did not take cannot pass as one that did. The
     shell answers it in single precision (1.25 reads 1.2499999701976776), hence the tolerance. */
  const SCALES = [1, 1.25, 1.5, 2];
  const atScales = async (tag) => {
    const vp = await s.p.evaluate(() => [innerWidth, innerHeight]);
    const out = [];
    for (const dsf of SCALES) {
      await s.p.setViewport({ width: vp[0], height: vp[1], deviceScaleFactor: dsf });
      await sleep(500);
      const dpr = await s.p.evaluate(() => devicePixelRatio);
      out.push({ dsf: dsf, dpr: dpr, ink: (await patchOf(tag + "-" + dsf)).ink });
    }
    await s.p.setViewport(null);
    await sleep(500);
    return out;
  };
  /* DARK FIRST BY THE LEG'S OWN HAND, not by the machine's: the desk opens in the system's theme, which is dark on the laptop and
     light on GitHub's runner, where the first runner run (2026-11-13) measured the light ground (247,248,250) as "dark" and
     held each theme to the other's target. The theme read back here must be dark before anything is measured. */
  const themeFirst = await s.p.evaluate(async () => {
    const wait = ms => new Promise(r => setTimeout(r, ms));
    if (document.documentElement.dataset.theme !== "dark") { const t = document.getElementById("theme"); if (t) t.click(); await wait(800); }
    return document.documentElement.dataset.theme || null;
  });
  if (themeFirst !== "dark") throw new Error("2k5 could not put the desk in dark before measuring: the theme reads " + themeFirst);
  const darkField = await patchOf("dark");
  const darkScales = await atScales("dark");
  const flat = await s.p.evaluate(() => {
    const m = document.querySelector("#dotField > div");
    const was = getComputedStyle(m).backgroundImage;
    m.style.backgroundImage = "none";
    return was.indexOf("radial-gradient") > -1;
  });
  const darkFlat = await patchOf("dark-off");
  await s.p.evaluate(() => { document.querySelector("#dotField > div").style.backgroundImage = ""; });
  const themeNow = await s.p.evaluate(async () => {
    const wait = ms => new Promise(r => setTimeout(r, ms));
    const t = document.getElementById("theme"); if (t) t.click();
    await wait(800);
    return document.documentElement.dataset.theme || null;
  });
  const lightField = await patchOf("light");
  const lightScales = await atScales("light");
  await s.stop();
  pristine();
  /* THE INK IS WHAT THE EYE SEES, board 498 (f): how much of the ground is covered and by how
     much, not the darkest pixel. The field's look at 150% is the one to hold at every
     display scale, so the target is that render's ink as the designer's values draw it at 150%,
     the look approved on the person's own laptop (0.806 light, 0.477 dark): each
     scale within 15 per cent of it, where a dot that paints whole pixels read 2.25 times it at
     100% and 0.36 at 125%, and 150% itself within 3 per cent, the spread between two renderers. */
  const INK_150 = { light: 0.806, dark: 0.477 };
  const INK_LIGHT = 0.75 * INK_150.light, INK_DARK = 0.75 * INK_150.dark;
  check(flat && darkField.colours > 1 && darkField.ink >= INK_DARK
        && darkFlat.colours === 1 && darkFlat.ink === 0
        && lightField.colours > 1 && lightField.ink >= INK_LIGHT && themeNow === "light",
    "2k5 the card area stands on the dot field under the shell, in both themes: a 48x48 patch"
    + " of the ground carries " + lightField.ink + " levels of ink per pixel in " + themeNow
    + " against a floor of " + INK_LIGHT + ", and " + darkField.ink + " in dark against "
    + INK_DARK + " (" + lightField.colours + " and " + darkField.colours + " colours, the darkest "
    + lightField.far + " and " + darkField.far + " levels from the ground), against "
    + darkFlat.ink + " with the field switched off in the same patch"
    + " (grounds " + darkField.ground + " and " + lightField.ground + ")");
  const ratios = [["light", lightScales], ["dark", darkScales]].map(([t, rows]) => rows.map(r =>
    ({ t: t, dsf: r.dsf, dpr: r.dpr, ink: r.ink, q: Math.round(r.ink / INK_150[t] * 100) / 100 })));
  const every = ratios[0].concat(ratios[1]);
  const said = every.map(r => r.t + " " + r.dsf * 100 + "% " + r.ink + " (" + r.q + ")").join(", ");
  check(every.length === 8 && every.every(r => Math.abs(r.dpr - r.dsf) < 0.001 && r.q >= 0.85 && r.q <= 1.15),
    "2k6 the dot field carries the same ink at every display scale, within 15 per cent of its 150%"
    + " look: " + said);
  const at150 = every.filter(r => r.dsf === 1.5);
  check(at150.length === 2 && at150.every(r => Math.abs(r.dpr - 1.5) < 0.001 && Math.abs(r.q - 1) <= 0.03),
    "2K6 the 150% render is the chosen look, within 3 per cent: " + at150.map(r => r.t + " "
    + r.ink + " against " + INK_150[r.t]).join(", "));

  /* ---- 2l to 2n: IMPORT CATALOG, board item 378 -------------------------------------------
     THE DIALOG IS THE SHELL'S NOW and a native dialog cannot be driven, so the door is proved in
     two halves: that the button is on screen and that the host answers with a picker, then that
     the reading half takes the very bytes the picker would have handed it. The control is the
     same call on a file that is not a catalog. No card's text is read here either: the reading is
     a count and a filename this file chose. */

  });
  await step("[2c/7] Load catalog takes a .ec", async () => {
  phase("[2c/7] Load catalog takes a .ec");
  const ecText = fs.readFileSync(FIX, "utf8");
  const udJ = newUserData("import");
  s = await seatedLaunch(udJ);
  const door = await s.p.evaluate(async () => {
    const wait = ms => new Promise(r => setTimeout(r, ms));
    const btn = document.getElementById("settingsBtn");
    if (!btn) return { step: "no settings button" };
    btn.click(); await wait(400);
    const item = document.querySelector('#settingsMenu [data-act="manage"]');
    if (!item) return { step: "no Library item in the menu" };
    item.click(); await wait(1200);
    /* Where nothing is loaded and the folder is empty, the folder's panel carries Load catalog file and the row below gives way
       (.ec-void), so the act on screen is whichever of the two is shown: exactly one of them must be. */
    const shown = el => { if (!el) return false; const q = el.getBoundingClientRect(); return q.width > 0 && q.height > 0; };
    const row = document.getElementById("mgImportCatalog"), pane = document.querySelector(".ec-void button[data-ec-import]");
    if (!row && !pane) return { step: "no Load catalog button" };
    if (shown(row) === shown(pane)) return { step: "Load catalog shown " + (shown(row) ? "twice" : "nowhere") };
    const imp = shown(row) ? row : pane;
    const r = imp.getBoundingClientRect();
    return { step: "open", box: [Math.round(r.width), Math.round(r.height)],
             wired: typeof imp.onclick === "function",
             picker: typeof (window.E_HOST || {}).pickCatalogFile,
             reader: typeof window.importCatalogText };
  });
  check(door.step === "open" && door.box[0] > 0 && door.box[1] > 0 && door.wired
        && door.picker === "function" && door.reader === "function",
    "2l the Load door is whole: the button is on screen and wired, the host answers with a file"
    + " picker of its own, and the engine has the reading half behind it: " + JSON.stringify(door));

  took = await s.p.evaluate(text => {
    /* The offer over a loaded catalog is answered the way a person answers it. */ const acceptOffer = () => { const y = document.querySelector("#ecYes"); if (y) y.click(); return true; };
    return window.importCatalogText(text, "picked-by-hand.ec") && acceptOffer();
  }, ecText);
  await sleep(6000);
  const landed = await (await s.b.pages())[0].evaluate(SEEN);
  check(took === true && landed.cards === FIXTURE_CARDS,
    "2m and a .ec handed to it loads: the reader answered " + took + " and the page shows "
    + landed.cards + " card(s) against the fixture's " + FIXTURE_CARDS);
  await s.stop();

  const udK = newUserData("import2");
  s = await seatedLaunch(udK);
  refused = await s.p.evaluate(() => {
    window.confirm = () => true;
    const took2 = window.importCatalogText("this file is not a catalog at all", "wrong-file.txt");
    return { took: took2, toast: (document.getElementById("toast") || {}).textContent || "" };
  });
  await sleep(2500);
  const stillBare = await (await s.b.pages())[0].evaluate(SEEN);
  check(refused.took === false && stillBare.cards === 0
        && refused.toast.indexOf("wrong-file.txt") > -1,
    "2M control: the same reader refuses a file that is not a catalog, names it, and leaves the"
    + " desk alone: answered " + refused.took + ", " + stillBare.cards + " card(s), and said "
    + JSON.stringify(refused.toast));
  await s.stop();

  /* ---- 2o to 2s: THE WAY BACK FROM A DECLINE, board items 379, 399 and 424 -----------------
     Declining used to be final until local memory was cleared, and the line that answered it
     first was a list in Settings - which a person with an empty screen never opens. So an EMPTY
     DESK is asked at every launch, by the one dialog every other channel ends in, and the list
     of files is in the Library beside the catalog it is about. The empty page itself carries
     neither: it says it is empty and points at the Library, which is checked here too. Names,
     dates and counts only, all of them this file\'s own. */

  });
  await step("[2d/7] the way back from a decline", async () => {
  phase("[2d/7] the way back from a decline");
  const udL = newUserData("back");
  placeEc(catFolder("back"), FIX, "one-edition.ec", 5);
  placeEc(catFolder("back"), SAMPLE_NOED, "another.ec", 90);
  s = await seatedLaunch(udL);
  /* WHAT THE DIALOG SAYS, read before it is answered: the file it is about is named in the last
     sub-line, which is the only place a FILENAME appears whole, while the heading, the catalog\'s
     name from that file, its edition and its counts are the body above. */
  const DIALOG = () => {
    const m = document.getElementById("eCatalogOffer");
    if (!m) return { step: "no dialog" };
    const subs = m.querySelectorAll(".ec-sub");
    const last = subs[subs.length - 1];
    const counts = m.querySelector(".ec-counts");
    return { step: "read", title: (m.querySelector("h3") || {}).textContent || "",
             body: (m.querySelector(".ec-what") || {}).textContent || "",
             counts: counts ? counts.textContent : "",
             codes: last ? Array.from(last.querySelectorAll("code")).map(c => c.title || c.textContent) : null,
             yes: !!m.querySelector("#ecYes"), no: !!m.querySelector("#ecNo") };
  };
  const askedAt = await s.p.evaluate(DIALOG);
  check(askedAt.step === "read" && askedAt.title === "Load catalog file?"
        && !!askedAt.codes && askedAt.codes[0] === "one-edition.ec"
        && askedAt.codes[1] === catFolder("back")
        && askedAt.body.indexOf(FIX_EDITION) > -1
        && askedAt.counts.indexOf(String(FIXTURE_CARDS)) > -1
        && askedAt.yes && askedAt.no,
    "2p an empty desk whose folder holds two .ec files is asked at launch by the DIALOG, over the"
    + " NEWER of the two, with its edition and its counts and both answers: "
    + JSON.stringify(askedAt.title) + " over " + JSON.stringify(askedAt.codes) + ", counts "
    + JSON.stringify(askedAt.counts) + " and the edition "
    + (askedAt.body.indexOf(FIX_EDITION) > -1 ? "in" : "NOT in") + " the line above them (the"
    + " fixture\'s own edition being " + JSON.stringify(FIX_EDITION) + " and its size "
    + FIXTURE_CARDS + " cards)");

  const said_no = await s.p.evaluate(() => {
    const n = document.querySelector("#ecNo");
    if (!n) return false;
    n.click();
    return true;
  });
  await sleep(1500);
  const noKeys = deskKeys(udL);
  check(said_no && !!noKeys.eCatalogNo && !!noKeys.eCatalogNoAt,
    "2o declining writes the refusal AND its date to the desk on disk: signature "
    + (noKeys.eCatalogNo ? "written" : "absent") + ", date " + JSON.stringify(noKeys.eCatalogNoAt));

  /* THE PAGE UNDER IT, board 424: the screen a person who declined is left looking at carries
     nothing of the offer at all - no box, no row, no Load and not the question itself, which is
     the dialog\'s to ask. Read as words and as markup, since the words are what the person reads. */
  const bareEmpty = await s.p.evaluate(() => {
    const box = document.getElementById("list");
    if (!box) return { step: "no list" };
    return { step: "read", html: box.innerHTML.length,
             offerBox: !!document.getElementById("emptyCatOffer"),
             rows: box.querySelectorAll(".ec-row").length,
             load: !!document.getElementById("emptyCatLoad"),
             asks: box.innerHTML.indexOf("Load catalog file?") > -1,
             dialog: !!document.getElementById("eCatalogOffer"),
             says: (box.querySelector(".empty") || {}).textContent || "" };
  });
  const DATE_RE = /^[0-3][0-9]\.[0-1][0-9]\.20[0-9][0-9] [0-2][0-9]:[0-5][0-9]/;
  /* A ROW\'S SMALL PRINT, read as the parts it is built from rather than as one string: the
     separator is a middot between ordinary spaces, and every count holds its number to its noun
     with a no-break space, so a part is "258\u00a0replies" and each is named one at a time. Five
     parts: the edition, then replies, texts, scenarios and categories, in the page's words. */
  const NBSP = String.fromCharCode(160);
  const metaParts = m => String(m || "").split(" " + String.fromCharCode(183) + " ");
  const fiveCounts = m => {
    const p = metaParts(m);
    const has = re => p.filter(x => re.test(x)).length;
    return p.length === 5
      && has(new RegExp("^[0-9]+" + NBSP + "(reply|replies)$")) === 1
      && has(new RegExp("^[0-9]+" + NBSP + "texts?$")) === 1
      && has(new RegExp("^[0-9]+" + NBSP + "scenarios?$")) === 1
      && has(new RegExp("^[0-9]+" + NBSP + "(categories|category)$")) === 1;
  };
  /* The first part is the rev line wherever the file has a rev or a dated edition, and the
     file's write time only where it has neither. The write time is what the Newer tag measures,
     and nothing else on this line. */
  const stampLeads = (meta, rendered) => {
    const first = metaParts(meta)[0];
    if (rendered) return first === rendered && !DATE_RE.test(String(meta || ""));
    return DATE_RE.test(String(meta || ""));
  };
  check(bareEmpty.step === "read" && !bareEmpty.offerBox && bareEmpty.rows === 0
        && !bareEmpty.load && !bareEmpty.asks && !bareEmpty.dialog
        && bareEmpty.says.indexOf("Etiuda Desk is ready for its first replies.") === 0
        && bareEmpty.says.indexOf("Load catalog") > -1,
    "2p2 and the page the decline leaves behind carries none of it: no offer box ("
    + bareEmpty.offerBox + "), no row (" + bareEmpty.rows + "), no Load button (" + bareEmpty.load
    + ") and the words " + JSON.stringify("Load catalog file?") + " nowhere in its markup ("
    + bareEmpty.asks + " over " + bareEmpty.html + " characters). It says "
    + JSON.stringify(bareEmpty.says.slice(0, 60)) + " and points at the Library");

  /* THE LIBRARY\'S LIST, reached the way a person reaches it: the menu, Library, then the fold.
     Nothing is loaded here, so no row is marked and every row offers Load. */
  OPEN_LIB = async () => {
    const wait = ms => new Promise(r => setTimeout(r, ms));
    const btn = document.getElementById("settingsBtn");
    if (!btn) return { step: "no settings button" };
    btn.click(); await wait(400);
    const item = document.querySelector('#settingsMenu [data-act="manage"]');
    if (!item) return { step: "no Library item in the menu" };
    item.click(); await wait(1200);
    const fold = document.querySelector('#screenHost details.manage-sec[data-mg="data"]');
    if (!fold) return { step: "no catalog fold" };
    if (!fold.open) fold.querySelector("summary").click();
    await wait(1200);
    const rows = Array.from(document.querySelectorAll("#mgCatList .ec-row"));
    return { step: "open",
             rows: rows.map(r => ({
               name: (r.querySelector(".ec-name b") || {}).textContent || "",
               meta: (r.querySelector(".ec-meta") || {}).textContent || "",
               loaded: r.classList.contains("is-loaded"),
               tags: Array.from(r.querySelectorAll(".ec-tag")).map(t => t.textContent),
               /* The loaded row says so in words since board 1019 (7): a green In use beside its name. */
               tick: (r.querySelector(".ec-inuse") || {}).textContent || "",
               /* Delete, on every file of the person's own folder, is read apart: `act` is the load acts. */
               act: Array.from(r.querySelectorAll("button.btn")).filter(b => !b.hasAttribute("data-ec-delete")).map(b => b.getAttribute("aria-label") || b.textContent).join("|"),
               del: !!r.querySelector("button[data-ec-delete]"),
               box: (() => { const b = r.querySelector("button").getBoundingClientRect();
                             return [Math.round(b.width), Math.round(b.height)]; })(),
             })),
             path: !!document.getElementById("mgCatFolderPath"),
             change: !!document.getElementById("mgCatFolder") };
  };
  lib = await s.p.evaluate(OPEN_LIB);
  const edRow = (lib.rows || []).filter(r => r.name === "one-edition.ec")[0] || {};
  const noEdRow = (lib.rows || []).filter(r => r.name === "another.ec")[0] || {};
  const edLine = await s.p.evaluate(REV_LINE, hostRevOf(FIX), FIX_EDITION);
  const noLine = await s.p.evaluate(REV_LINE, hostRevOf(SAMPLE_NOED), "");
  const emptyLine = await s.p.evaluate(REV_LINE, "", "");
  const stamped = await s.p.evaluate((rev, edition) => catalogStamp(edition, Date.now(), rev),
    hostRevOf(FIX), FIX_EDITION);
  const neitherTime = await s.p.evaluate(() => catalogStamp("", Date.now(), ""));
  check(lib.step === "open" && lib.rows.length === 2
        && lib.rows.filter(r => r.name === "one-edition.ec").length === 1
        && lib.rows.filter(r => r.name === "another.ec").length === 1
        && lib.rows.every(r => r.act === "Load" && r.del && r.box[0] > 0 && r.box[1] > 0 && !r.loaded)
        && edLine !== "" && noLine !== "" && emptyLine === ""
        && stamped === edLine && DATE_RE.test(neitherTime)
        && stampLeads(edRow.meta, edLine) && stampLeads(noEdRow.meta, noLine)
        && lib.path && lib.change,
    "2q the Library lists every .ec in the folder, each with the rev line the page renders"
    + " wherever the file has a rev or a dated edition (" + JSON.stringify(edRow.meta)
    + ", the page's line for the fixture being " + JSON.stringify(edLine)
    + ") and the file's write time only where it has neither (" + JSON.stringify(noEdRow.meta)
    + "; a file with neither reads " + JSON.stringify(neitherTime)
    + "), its size, a Load button and a Delete, and the folder's own two controls beside them: "
    + JSON.stringify(lib));
  check(fiveCounts(edRow.meta) && fiveCounts(noEdRow.meta)
        && metaParts(edRow.meta)[0] === edLine
        && metaParts(noEdRow.meta)[0] === noLine
        && metaParts(edRow.meta)[1] === FIXTURE_CARDS + NBSP + "replies",
    "2q1 and every row reads the five values the loaded row reads, board 425: the rev line and then"
    + " cards, macros, intents and categories, counted off the file by the host - "
    + JSON.stringify(edRow.meta) + " and " + JSON.stringify(noEdRow.meta));

  await s.stop();

  s = await seatedLaunch(udL);
  const quiet = await s.p.evaluate(SEEN);
  const quietAsk = await s.p.evaluate(DIALOG);
  const quietKeys = deskKeys(udL);
  check(quiet.offer && quiet.cards === 0 && !!quietKeys.eCatalogNo
        && quietAsk.step === "read" && !!quietAsk.codes && quietAsk.codes[0] === "one-edition.ec",
    "2Q a relaunch with nothing on disk changed is asked about that same file again, the refusal"
    + " being written and unable to silence an empty desk (399\'s rule, 424\'s shape): signature "
    + (quietKeys.eCatalogNo ? "written" : "absent") + ", offer " + quiet.offer + " over "
    + JSON.stringify(quietAsk.codes) + ", " + quiet.cards + " cards");
  await s.stop();

  const touched = new Date();
  fs.utimesSync(path.join(catFolder("back"), "one-edition.ec"), touched, touched);
  s = await seatedLaunch(udL);
  const again2 = await s.p.evaluate(SEEN);
  const againLine = await s.p.evaluate(() => {
    const subs = document.querySelectorAll("#eCatalogOffer .ec-sub");
    const last = subs[subs.length - 1];
    return last ? Array.from(last.querySelectorAll("code")).map(c => c.textContent) : null;
  });
  check(again2.offer && !!againLine && againLine[0] === "one-edition.ec",
    "2r and a file REWRITTEN since that refusal is still the one named, the folder\'s newest rule"
    + " deciding which: offer " + again2.offer + ", " + JSON.stringify(againLine));

  /* LOADING ONE FROM THAT LIST ON AN EMPTY DESK LOADS IT AT ONCE: somebody chose
     it, past the refusal, and nothing is put down, so nothing is asked. Last on this desk, because
     it is the act that stops it being empty. Clicked and left: the load reloads the page, and an
     evaluate still waiting inside it would lose its context. */
  await escOffer(s.p);
  await sleep(600);
  await s.p.evaluate(OPEN_LIB);
  const fromList = await s.p.evaluate(() => {
    const row = Array.from(document.querySelectorAll("#mgCatList .ec-row"))
      .filter(r => (r.querySelector(".ec-name b") || {}).textContent === "another.ec")[0];
    if (!row) return { step: "no row for another.ec" };
    row.querySelector("button").click();
    return { step: "clicked" };
  });
  await sleep(7000);
  const fromListSeen = await (await s.b.pages())[0].evaluate(SEEN);
  const fromListKeys = deskKeys(udL);
  check(fromList.step === "clicked" && !fromListSeen.offer && fromListSeen.cards === SAMPLE_CARDS
        && fromListKeys.eCatalogFile === "another.ec",
    "2q2 and past that refusal a row\'s Load on the empty desk loads the file at once, nothing asked:"
    + " " + fromListSeen.cards + " cards against the sample\'s " + SAMPLE_CARDS + ", offer "
    + fromListSeen.offer + ", file " + JSON.stringify(fromListKeys.eCatalogFile || ""));
  await s.stop();

  const udM = newUserData("emptylist");                    // pinned at a folder holding no .ec
  fs.mkdirSync(catFolder("emptylist"), { recursive: true });
  s = await seatedLaunch(udM);
  const noCard = await s.p.evaluate(() => ({
    dialog: !!document.getElementById("eCatalogOffer"),
    offerBox: !!document.getElementById("emptyCatOffer"),
    says: (document.querySelector("#list .empty") || {}).textContent || "",
  }));
  const noRows = await s.p.evaluate(async () => {
    const wait = ms => new Promise(r => setTimeout(r, ms));
    document.getElementById("settingsBtn").click(); await wait(400);
    document.querySelector('#settingsMenu [data-act="manage"]').click(); await wait(1200);
    const fold = document.querySelector('#screenHost details.manage-sec[data-mg="data"]');
    if (!fold) return { step: "no catalog fold" };
    if (!fold.open) fold.querySelector("summary").click();
    await wait(1200);
    const ph = document.querySelector("#mgCatList .ec-void");
    return { step: "open",
             rows: document.querySelectorAll("#mgCatList .ec-row:not(.ec-empty)").length,
             empty: ph ? ph.textContent : "",
             phButtons: ph ? ph.querySelectorAll("button.btn").length : -1,
             phFolder: ph && ph.querySelector("code.open-folder")
                       ? ph.querySelector("code.open-folder").title : "" };
  });
  const setPath = await s.p.evaluate(async () => {
    const wait = ms => new Promise(r => setTimeout(r, ms));
    const open = document.querySelector("#mgCatFolderPath");
    const path = open ? open.title : "";
    document.querySelector('#tabsBar .tab.screen[data-sid="library"] .tab-x').click(); await wait(600);
    document.getElementById("settingsBtn").click(); await wait(400);
    document.querySelector('#settingsMenu [data-act="settings"]').click(); await wait(900);
    return { step: "open", path,
             folds: [...document.querySelectorAll("#screenHost [data-sx]")]
                      .map(d => d.getAttribute("data-sx")) };
  });
  check(noRows.step === "open" && noRows.rows === 0 && !noCard.dialog && !noCard.offerBox
        && noCard.says.indexOf("Etiuda Desk is ready for its first replies.") === 0
        && setPath.path === catFolder("emptylist") && setPath.folds.indexOf("catalog") < 0,
    "2P control: pointed at a folder holding no .ec the Library lists " + noRows.rows
    + " file(s) and the empty desk is not asked at all (" + JSON.stringify(noCard)
    + "), while the Library still names the folder and Settings carries nothing about it ("
    + JSON.stringify(setPath) + "). So 2p and 2q read the folder and not a fixed list, and the"
    + " dialog at 2p is that folder\'s rather than a fixture of the empty screen");
  /* A FOLDER WITH NOTHING IN IT SAYS SO IN ONE PANEL, board 452 and the Library's Catalog & data, design A: Load catalog file and
     Open folder stand on it, and the Load catalog file row below gives way, so the act is on the screen once. The folder inside the
     sentence stays clickable, because putting a file there is the usual answer. MOVED: the sentence was "2P2 an empty folder is one
     row-shaped placeholder with no button in it, naming the folder it means". */
  check(noRows.phButtons === 2 && noRows.phFolder === catFolder("emptylist")
        && noRows.empty.indexOf("appear here") > 0,
    "2P2 an empty folder is one panel carrying Load catalog file and Open folder, naming the folder it"
    + " means: " + JSON.stringify(noRows));
  await s.stop();

  /* THE QUESTION IS FOR AN EMPTY DESK, board 418. Somebody with work of their own on the screen
     and no catalog under it is not somebody to interrupt with a file they never asked for; the
     Library is the way in then. The card is made the way a person makes one - a category, the
     editor, Save - and the desk is relaunched, because the prompt is drawn at boot. */
  const udMine = newUserData("mine");
  placeEc(catFolder("mine"), FIX, "one-edition.ec", 5);
  s = await seatedLaunch(udMine);
  await escOffer(s.p);
  await sleep(1000);
  made = await s.p.evaluate(async () => {
    const wait = ms => new Promise(r => setTimeout(r, ms));
    const key = ensureCustomCat("Mine");
    if (!key) return { step: "no custom category" };
    openCardEditor(null, key); await wait(1200);
    const title = document.getElementById("me_t_en"), body = document.getElementById("me_body_en");
    if (!title || !body) return { step: "no editor fields" };
    title.value = "A card of my own";
    body.value = "Written at this desk rather than read out of a catalog.";
    const save = document.getElementById("meSave");
    if (!save) return { step: "no Save" };
    save.click(); await wait(2000);
    return { step: "saved", cards: document.querySelectorAll("#list .card").length };
  });
  await sleep(1500);
  await s.stop();
  s = await seatedLaunch(udMine);
  await escOffer(s.p);
  await sleep(1000);
  const mine = await s.p.evaluate(() => ({
    cards: document.querySelectorAll("#list .card").length,
    box: !!document.getElementById("emptyCatOffer"),
    dialog: !!document.getElementById("eCatalogOffer"),
    asked: !!document.querySelector("#ecYes"),
  }));
  check(made.step === "saved" && made.cards === 1 && mine.cards === 1 && !mine.box
        && !mine.dialog && !mine.asked,
    "2P3 control: a desk holding a card somebody made and no catalog is not asked at all, though"
    + " the folder holds the file 2p IS asked about: " + mine.cards + " card(s) on screen, dialog "
    + mine.dialog + ", offer box " + mine.box + " (the card saved as " + JSON.stringify(made.step)
    + " with " + made.cards + " on screen before the relaunch)");
  await s.stop();


  /* ---- 2q3 to 2q6: LOADING AND PUTTING DOWN, IN A DESK OF ITS OWN -------------------------
     Its own user-data folder and its own catalog folder, because these legs load, eject and drop
     a third file in: run on the desk above, they would rewrite the state 2Q and 2r are about.
     The boot offer is dismissed with Escape, which records no refusal, so what is proved below
     is the list acting and nothing else. */
  const udLL = newUserData("library");
  placeEc(catFolder("library"), FIX, "one-edition.ec", 5);
  placeEc(catFolder("library"), SAMPLE_NOED, "another.ec", 90);
  s = await seatedLaunch(udLL);
  await escOffer(s.p);
  await sleep(800);
  const lib3 = await s.p.evaluate(OPEN_LIB);
  taken = await s.p.evaluate(() => {
    const row = Array.from(document.querySelectorAll("#mgCatList .ec-row"))
      .filter(r => (r.querySelector(".ec-name b") || {}).textContent === "another.ec")[0];
    if (!row) return { step: "no row for another.ec" };
    row.querySelector("button").click();
    return { step: "clicked" };
  });
  await sleep(7000);
  const listLoaded = await (await s.b.pages())[0].evaluate(SEEN);
  const listKeys = deskKeys(udLL);
  check(lib3.step === "open" && lib3.rows.length === 2 && taken.step === "clicked"
        && listLoaded.cards === SAMPLE_CARDS && listKeys.eCatalogFile === "another.ec"
        && +listKeys.eCatalogFileAt > 0,
    "2q3 loading a file from that list loads THAT file, and the desk on disk records which file"
    + " it was and when it was written: "
    + listLoaded.cards + " cards against the sample\'s " + SAMPLE_CARDS
    + " and the fixture\'s " + FIXTURE_CARDS + ", file "
    + JSON.stringify(listKeys.eCatalogFile) + " at " + JSON.stringify(listKeys.eCatalogFileAt));

  /* AND NOTHING IS ASKED ON THE FAR SIDE OF THAT LOAD. The folder still holds one-edition.ec,
     written after the file just loaded, so the boot channel has a catalog to offer and would put
     the dialog over the screen the act was made in - the Library, which comes back open and lists
     both files with Load beside the one not in use. Ruled 2026-09-17. The leg has teeth only
     because that other file IS newer: 2q4 below reads its Newer tag. */
  const backAfterLoad = await (await s.b.pages())[0].evaluate(() => ({
    lib: !!document.getElementById("mgCatList"),
    rows: document.querySelectorAll("#mgCatList .ec-row").length,
    loads: document.querySelectorAll("#mgCatList button[data-ec-load]").length,
  }));
  check(!listLoaded.offer && backAfterLoad.lib && backAfterLoad.rows === 2
        && backAfterLoad.loads === 1,
    "2q3b and no offer arrives over the Library it was loaded from: dialog " + listLoaded.offer
    + ", the Library back with " + backAfterLoad.rows + " row(s) and " + backAfterLoad.loads
    + " Load button, which is the way to the other file and is the whole of what a dialog"
    + " would have had to say");

  /* The list again, with something loaded: that row is marked and offers Eject instead of Load,
     and the other file, written after it, is marked as the newer one. */
  const lib2 = await (await s.b.pages())[0].evaluate(OPEN_LIB);
  const loadedRow = (lib2.rows || []).filter(r => r.name === "another.ec")[0] || {};
  const otherRow = (lib2.rows || []).filter(r => r.name === "one-edition.ec")[0] || {};
  /* EXPORT IS NOT ON THAT ROW, and this desk is why: the catalog was loaded a moment ago and
     nothing has been edited on top of it, so the file it came out of already holds every word an
     export would write. The mark, not a word, is what says which row is loaded. */
  check(lib2.step === "open" && loadedRow.loaded && loadedRow.act === "Eject" && loadedRow.del
        && loadedRow.tick === "In use" && loadedRow.tags.length === 0
        && !otherRow.loaded && otherRow.act === "Load" && otherRow.tags.indexOf("Newer") > -1,
    "2q4 the loaded file is the marked row, and the only one carrying the acts that belong to a"
    + " loaded catalog, while the file written after it is marked newer and offers Load: "
    + JSON.stringify([loadedRow, otherRow]));

  /* THE CONTROL for 2q2 and 2q3: over a loaded catalog a row's Load still asks, since one catalog
     would be put down. Answered with the bubble's own Escape, which records nothing. */
  const replaceAsk = await (await s.b.pages())[0].evaluate(async () => {
    const wait = ms => new Promise(r => setTimeout(r, ms));
    const row = Array.from(document.querySelectorAll("#mgCatList .ec-row"))
      .filter(r => (r.querySelector(".ec-name b") || {}).textContent === "one-edition.ec")[0];
    if (!row) return { step: "no row for one-edition.ec" };
    row.querySelector("button").click(); await wait(2200);
    const h = document.querySelector("#eCatalogOffer h3");
    return { step: "clicked", offer: !!document.querySelector("#ecYes"), title: h ? h.textContent : null,
             cards: document.querySelectorAll("#list .card").length };
  });
  await escOffer((await s.b.pages())[0]);
  await sleep(600);
  check(replaceAsk.step === "clicked" && replaceAsk.offer && replaceAsk.title === "Replace catalog?"
        && replaceAsk.cards === SAMPLE_CARDS,
    "2q4b control: over a loaded catalog a row\'s Load still asks before putting it down: "
    + JSON.stringify(replaceAsk));

  /* The watch feeds that list: a catalog dropped into the folder while the Library stands open.
     NOT another copy of the fixture: the shell hands the page a catalog only when the folder's
     newest reads differently from what it last sent, so a file whose bytes are already there is
     a change nothing downstream can hear. */
  /* SAMPLE_NOED for board 497's reason again: the shipped sample's own bytes would not change
     which file the folder would open, and the list is repainted off the message that says it
     has - so the sample itself, dropped into a folder while the Library stands open, is listed
     at the next repaint rather than at once. Named at catalogChanged in shell/main.js. */
  placeEc(catFolder("library"), SAMPLE_NOED, "arrived-later.ec", 0);
  await sleep(6000);
  const grown = await (await s.b.pages())[0].evaluate(() =>
    Array.from(document.querySelectorAll("#mgCatList .ec-row .ec-name b")).map(b => b.textContent));
  check(grown.indexOf("arrived-later.ec") > -1 && grown.length === 3,
    "2q5 a file arriving in the folder reaches the open Library through the host\'s watch: "
    + JSON.stringify(grown));

  /* And putting it down empties the desk WITHOUT asking, board 424\'s one exception: the Library
     stands open over the desk started again in place, already listing every file, so the dialog
     would be arguing with somebody who has just answered. */
  /* Eject happens at once and in place with Undo,
     so no confirm may stand after the call. */
  /* A question standing is read by what can put one up (a window not hidden, a bubble that asks, an
     alert), the Undo bubble and a leaving copy aside; a page that reloaded instead counts as asked. */
  const ejAsk1 = await (await s.b.pages())[0].evaluate(() => { const standing = () => [...document.querySelectorAll(".modal:not([hidden]), .bub-ask, [role=alertdialog]")].filter(n => n.id !== "eUndo" && !n.closest(".e-gone")).map(n => n.id || n.className).sort().join("|");
    const was = standing(); ejectCatalog(); return standing() !== was; })
    .catch(() => true);
  await sleep(7000);
  let ejPage = (await s.b.pages())[0];
  const afterEject = await ejPage.evaluate(SEEN);
  const ejLib = await ejPage.evaluate(() => ({
    lib: !!document.getElementById("mgCatList"),
    rows: document.querySelectorAll("#mgCatList .ec-row").length }));
  const ejKeys = deskKeys(udLL);
  check(afterEject.cards === 0 && !afterEject.offer && !ejKeys.eCatalogFile
        && ejLib.lib && ejLib.rows === 3 && !ejAsk1,
    "2q6 ejecting empties the desk and forgets which file was loaded, and the desk it starts again"
    + " in place is NOT asked: " + afterEject.cards + " cards, dialog " + afterEject.offer
    + ", file key " + JSON.stringify(ejKeys.eCatalogFile || "") + ", and the Library back with its "
    + ejLib.rows + " rows, which is everything the dialog would have had to say; eject confirm " + ejAsk1);
  await s.stop();

  /* Nothing of the eject carries past it, so the next ordinary launch of the same desk asks. */
  s = await seatedLaunch(udLL);
  const nextUp = await s.p.evaluate(DIALOG);
  check(nextUp.step === "read" && !!nextUp.codes && nextUp.codes[0] === "arrived-later.ec"
        && nextUp.yes,
    "2q6b and the launch after that one is asked again, over the folder\'s newest: "
    + JSON.stringify(nextUp.title) + " over " + JSON.stringify(nextUp.codes));
  await s.stop();

  /* ---- 2q7 to 2q9: WHAT THE LOADED ROW SAYS, board item 406 --------------------------------
     A summary line above this list carried the catalog's name, edition and four counts while the
     loaded row under it carried the file's time on disk, so one catalog wore two dates. The
     counts moved into the row and the line went. Its own desk and its own folder, because the
     legs above are about a folder nothing is loaded from, and this one has to load. */
  const udLE = newUserData("loadedrow");
  placeEc(catFolder("loadedrow"), FIX, "one-edition.ec", 5);
  placeEc(catFolder("loadedrow"), SAMPLE_NOED, "another.ec", 90);
  s = await seatedLaunch(udLE);
  const tookRow = await s.p.evaluate(() => {
    const y = document.querySelector("#ecYes");
    if (!y) return false;
    y.click();
    return true;
  });
  await sleep(6000);
  const libL = await (await s.b.pages())[0].evaluate(OPEN_LIB);
  const summary = await (await s.b.pages())[0].evaluate(() =>
    Array.from(document.querySelectorAll('#screenHost details[data-mg="data"] .manage-secbody > p.manage-empty'))
      .map(p => p.textContent));
  const onRow = (libL.rows || []).filter(r => r.loaded)[0] || {};
  const offRow = (libL.rows || []).filter(r => !r.loaded)[0] || {};
  const onParts = metaParts(onRow.meta);
  const rowPage = (await s.b.pages())[0];
  const onLine = await rowPage.evaluate(REV_LINE, hostRevOf(FIX), FIX_EDITION);
  const offLine = await rowPage.evaluate(REV_LINE, hostRevOf(SAMPLE_NOED), "");
  check(tookRow && libL.step === "open" && onRow.name === "one-edition.ec"
        && fiveCounts(onRow.meta) && onParts[0] === onLine
        && onParts[1] === FIXTURE_CARDS + NBSP + "replies"
        && stampLeads(onRow.meta, onLine),
    "2q7 the loaded row's small print is the rev line the page renders for that catalog's rev"
    + " and edition, and then the four counts the summary line above used to carry, and no"
    + " disk time: " + JSON.stringify(onRow.meta)
    + " in " + onParts.length + " parts split on the middot, against the page's line "
    + JSON.stringify(onLine) + " and the fixture's " + FIXTURE_CARDS + " cards");
  /* A SUBSTRING IS NOT A COUNT. This read `indexOf(String(SAMPLE_CARDS)) > -1` over the whole
     line, which on a two-digit count matches the day of the month, the minutes, or the macro
     count standing beside it - the leg would have passed with the cards figure wrong or absent.
     It is the same line 2q7 reads, so it is read the same way: split on the middot and the
     cards part compared whole. */
  const offParts = metaParts(offRow.meta);
  check(libL.rows.length === 2 && offRow.name === "another.ec"
        && offLine !== "" && stampLeads(offRow.meta, offLine)
        && offParts.indexOf(SAMPLE_CARDS + NBSP + "replies") > -1,
    "2q8 and the row beside it, which keeps its rev and names no edition, reads that rev line"
    + " and its size, not a write time: " + JSON.stringify(offRow.meta) + " in " + offParts.length
    + " parts split on the middot, against the page's line " + JSON.stringify(offLine)
    + " and the sample's " + SAMPLE_CARDS + " cards. The write time is what the Newer tag"
    + " measures, and nothing else");
  check(!!edRow.meta && edRow.meta === onRow.meta,
    "2q10 and that is the SAME line, character for character, that the same file read UNLOADED in"
    + " the Library at 2q above, which is what says the host's counts and the page's have not"
    + " drifted: " + JSON.stringify(onRow.meta) + " loaded against " + JSON.stringify(edRow.meta)
    + " read off the file");
  check(summary.length === 0,
    "2q9 with a catalog loaded the fold carries no summary paragraph at all, the row being where"
    + " the catalog is described: " + JSON.stringify(summary));

  /* ONE CATALOG IS ONE ROW, whichever way it was loaded. Import names a file this list cannot
     address - the picker reaches outside the folder - so the desk records none, and the same
     catalog then took a row of its own at the head while the folder listed its file again
     beneath. Driven through importCatalogText, which is the reading half both import routes end
     in, over the bytes of a file that IS in the folder. That catalog is put down first: bringing in
     the very catalog that is loaded is answered in words and loads nothing, so the desk is emptied
     and the same file comes in again through the import. The eject asks nothing (2026-09-27 23:28),
     and a confirm standing after the call fails 2q11's premise. */
  // Read as ejAsk1 reads it.
  const ejAsk2 = await (await s.b.pages())[0].evaluate(() => { if (document.getElementById("mgCatList")) closeScreenTab("library");
    const standing = () => [...document.querySelectorAll(".modal:not([hidden]), .bub-ask, [role=alertdialog]")].filter(n => n.id !== "eUndo" && !n.closest(".e-gone")).map(n => n.id || n.className).sort().join("|");
    const was = standing(); ejectCatalog(); return standing() !== was; }).catch(() => true);
  await sleep(6000);
  const impRan = await (await s.b.pages())[0].evaluate(async () => {
    /* The offer over a loaded catalog is answered the way a person answers it. */ const acceptOffer = () => { const y = document.querySelector("#ecYes"); if (y) y.click(); return true; };
    const got = await eReadCatalogFile("one-edition.ec");
    if (!got || !got.text) return { step: "the file did not read" };
    return { step: importCatalogText(got.text, got.name) && acceptOffer() ? "imported" : "refused" };
  });
  await sleep(6000);
  const impPage = (await s.b.pages())[0];
  await impPage.evaluate(() => { if (document.getElementById("mgCatList")) closeScreenTab("library"); });
  await sleep(600);
  const libImp = await impPage.evaluate(OPEN_LIB);
  const impKeys = deskKeys(udLE);
  const impOn = (libImp.rows || []).filter(r => r.loaded);
  check(!ejAsk2 && impRan.step === "imported" && libImp.step === "open" && !impKeys.eCatalogFile
        && libImp.rows.length === 2 && impOn.length === 1
        && impOn[0].name === "one-edition.ec" && impOn[0].act === "Eject",
    "2q11 a catalog imported rather than loaded from the folder takes the row of the file it IS,"
    + " matched by the identity of board 431 with no file name recorded (eCatalogFile "
    + JSON.stringify(impKeys.eCatalogFile || "") + "): " + libImp.rows.length + " row(s), "
    + impOn.length + " of them marked loaded, " + JSON.stringify((libImp.rows || []).map(r => r.name))
    + ", eject confirm " + ejAsk2);

  /* THE CONTROL, and it is the whole reason the match is by identity rather than by "something is
     loaded": a catalog the folder does not hold keeps a row of its own at the head and marks none
     of the files. Made here from the no-edition sample with an id and a name of its own, so it is
     nobody's update; nothing of the fixture's is read or printed. */
  const ctrlDoc = (() => {
    const d = JSON.parse(fs.readFileSync(SAMPLE_NOED, "utf8"));
    d.id = "probe-not-in-this-folder"; d.name = "Probe catalog";
    return JSON.stringify(d);
  })();
  const ctrlIn = await (await s.b.pages())[0].evaluate(text => {
    /* The offer over a loaded catalog is answered the way a person answers it. */ const acceptOffer = () => { const y = document.querySelector("#ecYes"); if (y) y.click(); return true; };
    return importCatalogText(text, "probe.ec") && acceptOffer() ? "imported" : "refused";
  }, ctrlDoc);
  await sleep(6000);
  const ctrlPage = (await s.b.pages())[0];
  await ctrlPage.evaluate(() => { if (document.getElementById("mgCatList")) closeScreenTab("library"); });
  await sleep(600);
  const libCtrl = await ctrlPage.evaluate(OPEN_LIB);
  const ctrlOn = (libCtrl.rows || []).filter(r => r.loaded);
  check(ctrlIn === "imported" && libCtrl.step === "open" && libCtrl.rows.length === 3
        && ctrlOn.length === 1 && ctrlOn[0].name === "probe.ec"
        && libCtrl.rows[0].name === "probe.ec",
    "2q12 control: a catalog no file in the folder is keeps its own row at the head and marks"
    + " neither file, so 2q11 is an identity matching and not a mark on whatever sits first: "
    + libCtrl.rows.length + " row(s), " + JSON.stringify((libCtrl.rows || []).map(r => r.name))
    + ", loaded " + JSON.stringify(ctrlOn.map(r => r.name)));

  /* 2q12s: A NAME THE STORED COPY STILL CARRIES IS SHOWN NOWHERE (board 817). An import stores a whitelisted copy with
     no name at all, so 2q12's planted name never reaches the store and no leg could see a reader of it; a desk whose
     store was written before the name left the format does carry one, the owner's among them. So the name is put into
     the stored copy here, the way that older store holds it, and the Library is opened again: its head row and its
     heading are the file's, and the name is nowhere in its text. Then another catalog is offered over this one, and
     neither the offer nor the band says it either. Read as booleans and file names; the fixture prints nothing. */
  const STALE = "Probe catalog";
  await ctrlPage.evaluate(() => { if (document.getElementById("mgCatList")) closeScreenTab("library"); });
  await sleep(600);
  const seeding = await ctrlPage.evaluate(name => {
    const c = storedCatalog();
    if (!c) return { had: "no stored copy", seeded: false };
    const had = "name" in c;
    c.name = name;
    return { had, seeded: !!lsSet(E_CATALOG_STORE, JSON.stringify(c), true) && (storedCatalog() || {}).name === name };
  }, STALE);
  const libSeed = await ctrlPage.evaluate(OPEN_LIB);
  const seedLib = await ctrlPage.evaluate(name => ({
    head: (document.querySelector("#screenHost .screen-head .screen-name") || {}).textContent || "",
    says: (document.body.innerText || "").indexOf(name) > -1 }), STALE);
  const seedOn = (libSeed.rows || []).filter(r => r.loaded);
  await ctrlPage.evaluate(() => { if (document.getElementById("mgCatList")) closeScreenTab("library"); });
  await sleep(600);
  const seedOffer = await ctrlPage.evaluate(async name => {
    const wait = ms => new Promise(r => setTimeout(r, ms));
    const got = await eReadCatalogFile("one-edition.ec");
    if (!got || !got.text) return { step: "the file did not read" };
    if (!importCatalogText(got.text, got.name)) return { step: "refused" };
    const t0 = Date.now();
    while (!document.getElementById("eCatalogOffer") && Date.now() - t0 < 30000) await wait(100);
    const box = document.getElementById("eCatalogOffer");
    const out = { step: box ? "offered" : "no offer within 30000 ms", says: !!box && (box.innerText || "").indexOf(name) > -1,
      band: ((document.getElementById("catNow") || {}).innerText || "").indexOf(name) > -1,
      bold: box ? ((box.querySelector(".ec-what b") || {}).textContent || "") : "" };
    const no = document.getElementById("ecNo"); if (no) no.click();
    return out;
  }, STALE);
  check(seeding.seeded && libSeed.step === "open" && seedOn.length === 1 && seedOn[0].name === "probe.ec"
        && libSeed.rows[0].name === "probe.ec" && seedLib.head === "probe.ec" && !seedLib.says
        && seedOffer.step === "offered" && seedOffer.bold === "one-edition.ec" /* was "one-edition": the file named whole */ && !seedOffer.says && !seedOffer.band,
    "2q12s a name the stored copy still carries, as a store from before the name left the format does, is shown nowhere:"
    + " the copy carried one after the import " + seeding.had + ", one put in " + seeding.seeded
    + "; the Library's head row " + JSON.stringify(((libSeed.rows || [])[0] || {}).name || "") + ", loaded "
    + JSON.stringify(seedOn.map(r => r.name)) + ", its heading " + JSON.stringify(seedLib.head)
    + ", the name in its text " + seedLib.says + "; another catalog " + seedOffer.step + " as " + JSON.stringify(seedOffer.bold || "")
    + ", the name in the offer " + !!seedOffer.says + " and in the band " + !!seedOffer.band);
  await s.stop();

  /* ---- 2s to 2s9: THE LIBRARY CLOSES WHEN SOMEBODY CLOSES IT, board item 407 ---------------
     Import and Eject shut it, because both restart the app and a reload cannot carry a screen.
     One desk for the lot: every leg below opens the Library, acts, and reads whether the dialog
     and the fold it was in are still there afterwards. Two controls in that section cannot be
     driven at all and are not claimed here - Open folder and Change folder end in dialogs the
     operating system owns - and two more exist only in a browser, the file watch having no
     handle under this host. */

  });
  await step("[2f/7] the Library stays open", async () => {
  phase("[2f/7] the Library stays open");
  const LIB_STATE = () => {
    const host = document.getElementById("screenHost");
    const fold = document.querySelector('#screenHost details.manage-sec[data-mg="data"]');
    const rows = Array.from(document.querySelectorAll("#mgCatList .ec-row"));
    return { open: !!(host && !host.hidden && fold && screenOn === "library"), foldOpen: !!fold && fold.open, rows: rows.length,
             loaded: rows.filter(r => r.classList.contains("is-loaded"))
               .map(r => (r.querySelector(".ec-name b") || {}).textContent || ""),
             empty: (document.querySelector('#screenHost details[data-mg="data"] .manage-secbody > p.manage-empty')
                     || {}).textContent || "",
             over: !!document.getElementById("eCatalogOffer") };
  };
  const udSO = newUserData("stayopen");
  placeEc(catFolder("stayopen"), FIX, "one-edition.ec", 5);
  placeEc(catFolder("stayopen"), SAMPLE_NOED, "another.ec", 90);
  /* Export's save dialog is answered by the shell's test hook: the offered name, in this folder. */
  const SAVED = path.join(LAB, "saved-as");
  fs.rmSync(SAVED, { recursive: true, force: true });
  fs.mkdirSync(SAVED, { recursive: true });
  s = await seatedLaunch(udSO, [], { ETIUDA_TEST_SAVE_AS: SAVED });
  await escOffer(s.p);                 // the boot offer, refused without a record
  await sleep(800);

  /* Load, from the row: the route every import also takes, so what it proves about the reload
     it proves about all of them. On this empty desk it loads at once (2q2). */
  await s.p.evaluate(OPEN_LIB);
  const beforeLoad = await s.p.evaluate(LIB_STATE);
  await s.p.evaluate(() => {
    const row = Array.from(document.querySelectorAll("#mgCatList .ec-row"))
      .filter(r => (r.querySelector(".ec-name b") || {}).textContent === "one-edition.ec")[0];
    row.querySelector("button").click();
  });
  await sleep(7000);
  const afterLoad = await (await s.b.pages())[0].evaluate(LIB_STATE);
  check(beforeLoad.open && beforeLoad.foldOpen && afterLoad.open && afterLoad.foldOpen
        && afterLoad.loaded.join(",") === "one-edition.ec",
    "2s Load on a row leaves the Library open at the fold it was opened at, and the list comes"
    + " back marking what was just loaded: before " + JSON.stringify(beforeLoad)
    + ", after " + JSON.stringify(afterLoad));

  /* Import. The button itself ends in a file dialog the operating system owns, so the leg drives
     the reader that dialog hands its text to - which is where the reload, and the close, were. */
  const imported = await (await s.b.pages())[0].evaluate(t => {
    /* The offer over a loaded catalog is answered the way a person answers it. */ const acceptOffer = () => { const y = document.querySelector("#ecYes"); if (y) y.click(); return true; };
    return window.importCatalogText(t, "brought-in.ec") && acceptOffer();
  }, fs.readFileSync(SAMPLE, "utf8"));
  await sleep(7000);
  const afterImport = await (await s.b.pages())[0].evaluate(LIB_STATE);
  const importSeen = await (await s.b.pages())[0].evaluate(SEEN);
  check(imported === true && afterImport.open && afterImport.foldOpen
        && importSeen.cards === SAMPLE_CARDS,
    "2s2 importing a catalog from inside the Library leaves it open too, showing the catalog that"
    + " just arrived: " + importSeen.cards + " cards against the sample's " + SAMPLE_CARDS
    + ", " + JSON.stringify(afterImport));

  /* EXPORT IS ON THE ROW ONLY WHERE THERE IS SOMETHING TO EXPORT, ruled 2026-09-17, so this desk
     is given one edit of its own first - the agent's name, which is the cheapest thing in the
     personal layer that an export would carry and the file would not. Through the product's own
     save and then its own repaint, so nothing here reaches around the rule it is standing up. */
  await (await s.b.pages())[0].evaluate(async () => {
    const wait = ms => new Promise(r => setTimeout(r, ms));
    window.pack.who = "Ada"; window.savePack(); window.paintCatalogList();
    await wait(600);
  });
  /* EXPORT GOES STRAIGHT TO THE SAVE DIALOG: no question of its own, and the
     Library stays open at its fold behind the dialog. What lands is the .ec document named after the
     loaded catalog's file, with no name inside it, which the engine's own reader takes. */
  const stacked = await (await s.b.pages())[0].evaluate(async () => {
    const wait = ms => new Promise(r => setTimeout(r, ms));
    const b = document.getElementById("mgExportCatalog");
    if (!b) return { there: false };
    const name = String(window.nsGet("CatalogFrom") || "").replace(/\.(ec|json|js)$/i, "");
    b.click(); await wait(1500);
    const fold = document.querySelector('#screenHost details.manage-sec[data-mg="data"]');
    return { there: true, name, asked: !!document.getElementById("eNameModal"), lib: !!fold,
             foldOpen: !!fold && fold.open };
  });
  const savedAs = fs.readdirSync(SAVED);
  let savedDoc = null, savedText = "";
  try { savedText = fs.readFileSync(path.join(SAVED, stacked.name + ".ec"), "utf8"); savedDoc = JSON.parse(savedText); }
  catch (x) { savedDoc = null; }
  const readBack = await (await s.b.pages())[0].evaluate(t => {
    try { return (window.parseCatalogFile(t).cards || []).length; } catch (x) { return "refused: " + x.message; } }, savedText);
  check(stacked.there && !stacked.asked && stacked.lib && stacked.foldOpen && !!stacked.name
        && savedAs.length === 1 && savedAs[0] === stacked.name + ".ec" && !!savedDoc
        && savedDoc.kind === "etiuda-catalog" && savedDoc.format === 2 && !("name" in savedDoc)
        && readBack === (savedDoc.cards || []).length && readBack > 0,
    "2s3 Export catalog goes straight to the save dialog with no question of its own and the Library"
    + " still at its fold, and writes " + savedAs.length + " file, the loaded catalog's file as an .ec ("
    + JSON.stringify(savedAs[0]) + " for " + JSON.stringify(stacked.name) + "), a format " + (savedDoc && savedDoc.format)
    + " document with no name inside it (" + (!!savedDoc && !("name" in savedDoc))
    + ") which the engine's reader takes whole (" + JSON.stringify(readBack) + " cards): "
    + JSON.stringify({ asked: stacked.asked, lib: stacked.lib, foldOpen: stacked.foldOpen }));

  /* An editor opened from the Library is a pop-up over its tab and closes back onto it, at the same fold,
     which is a different promise from the four above: it is read here so that it stays built. */
  const edTrip = await (await s.b.pages())[0].evaluate(async () => {
    const wait = ms => new Promise(r => setTimeout(r, ms));
    const lib = () => document.querySelector('#screenHost details.manage-sec[data-mg="data"]');
    const before = !!lib();
    const add = document.getElementById("mgAddIntent");
    if (!add) return { step: "no New scenario button" };
    add.click(); await wait(1000);
    const during = !!lib(), editor = !!document.getElementById("ieCancel");
    if (editor) document.getElementById("ieCancel").click();
    await wait(1400);
    return { step: "read", before, during, editor, after: !!lib(),
             foldOpen: !!lib() && lib().open };
  });
  check(edTrip.step === "read" && edTrip.before && edTrip.during && edTrip.editor
        && edTrip.after && edTrip.foldOpen,
    "2s4 an editor opened from the Library stands over its tab and closes back onto it, at the same"
    + " fold - the promise already built: " + JSON.stringify(edTrip));

  /* Board 412: the section's red Eject is gone; the loaded row's is the one that stays. */
  const noSectionEject = await (await s.b.pages())[0].evaluate(() => ({
    section: !!document.getElementById("mgEject"),
    row: !!document.querySelector("#mgCatList button[data-ec-eject]")
  }));
  check(!noSectionEject.section && noSectionEject.row,
    "2s7 the Library open has no #mgEject, and the loaded row still offers Eject: "
    + JSON.stringify(noSectionEject));
  const noBuild = await (await s.b.pages())[0].evaluate(() => ({
    html: !!document.getElementById("mgExportHtml"),
    catalog: !!document.getElementById("mgExportCatalog")
  }));
  check(!noBuild.html && noBuild.catalog,
    "2s8 the Library open has no #mgExportHtml, and Export catalog is still there: "
    + JSON.stringify(noBuild));
  /* THE FOOTER WENT: no Close and no bar under the list; Clear local changes is a row of
     Catalog and data, still danger. */
  const wipeRow = await (await s.b.pages())[0].evaluate(() => {
    const page = document.querySelector('#screenHost .sx-sec[data-lm="data"]');
    if (page) page.click();
    const fold = document.querySelector('#screenHost details.manage-sec[data-mg="data"]');
    const wipe = document.getElementById("mgWipe");
    return {
      footer: !!document.querySelector("#screenHost .lib-list .screen-actions"),
      close: !!document.getElementById("mgClose"),
      wipeInRow: !!(fold && wipe && wipe.closest('.mg-data-acts .set-row[data-row="clear"]') && fold.contains(wipe)),
      danger: !!(wipe && wipe.classList.contains("danger")),
      rows: fold ? Array.from(fold.querySelectorAll(".mg-data-acts > .set-row")).map(r => r.getAttribute("data-row")) : []
    };
  });
  check(!wipeRow.footer && !wipeRow.close && wipeRow.wipeInRow && wipeRow.danger && wipeRow.rows[0] === "load"
        && wipeRow.rows[wipeRow.rows.length - 1] === "clear",
    "2s9 the Library has no footer and no Close, and Clear local changes is the last row of Catalog and data, still danger: "
    + JSON.stringify(wipeRow));

  /* At 600px wide every button of Catalog and data's rows stays inside the card and is the element
     under its own centre, so a person can press it. Read by hit test, never by a click. */
  await s.p.setViewport({ width: 600, height: 880 });
  await sleep(400);
  const narrowBar = await s.p.evaluate(() => {
    const card = document.querySelector("#screenHost .lib-list");
    const acts = card && card.querySelector(".mg-data-acts");
    if (!card || !acts) return { step: "missing" };
    const btns = Array.from(acts.querySelectorAll("button")).filter(b => b.offsetParent);
    /* Since the Library's footer went (ebcb34f0) the last rows sit in the scrolling list, below its visible bottom at
       this width; a person scrolls to them. Each is brought into view first, as a scroll would, then read where it
       stands. */
    const out = btns.map(b => {
      b.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "instant" });
      const c = card.getBoundingClientRect();
      const r = b.getBoundingClientRect();
      const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      return { id: b.id, inside: r.left >= c.left - 0.5 && r.right <= c.right + 0.5
        && r.top >= c.top - 0.5 && r.bottom <= c.bottom + 0.5,
        hit: !!(hit && (hit === b || b.contains(hit))) };
    });
    return { step: "read", width: innerWidth, n: out.length, out };
  });
  await s.p.setViewport(null);
  await sleep(400);
  check(narrowBar.step === "read" && narrowBar.width === 600 && narrowBar.n >= 2
        && narrowBar.out.every(b => b.inside && b.hit),
    "2s9w at 600px wide every button of Catalog and data's rows lies inside the card and is"
    + " the element under its own centre: " + JSON.stringify(narrowBar));

  /* Eject from that row: the Library is still there over the desk started again in place, showing
     the folder rather than being replaced by a dialog about one file in it, and the section says in
     words that nothing is loaded. */
  // Read as ejAsk1 reads it.
  const ejAsk3 = await (await s.b.pages())[0].evaluate(() => {
    const standing = () => [...document.querySelectorAll(".modal:not([hidden]), .bub-ask, [role=alertdialog]")].filter(n => n.id !== "eUndo" && !n.closest(".e-gone")).map(n => n.id || n.className).sort().join("|");
    const was = standing();
    const b = document.querySelector("#mgCatList button[data-ec-eject]");
    if (b) b.click();
    return { button: !!b, asked: standing() !== was };
  }).catch(() => ({ button: true, asked: true }));
  await sleep(8000);
  const afterEject2 = await (await s.b.pages())[0].evaluate(LIB_STATE);
  check(afterEject2.open && afterEject2.foldOpen && !afterEject2.over
        && afterEject2.loaded.length === 0 && afterEject2.rows === 2 && afterEject2.empty === ""
        && ejAsk3.button && !ejAsk3.asked,
    "2s5 the row's Eject leaves the Library open on the folder with no row marked and NOTHING over"
    + " it, that start in place being the one board 424 does not ask; since 452 the fold says it"
    + " with the list rather than with a sentence, and the eject asked nothing (2026-09-27 23:28): "
    + JSON.stringify(afterEject2) + " " + JSON.stringify(ejAsk3));

  /* Clear local memory is driven at 2w below, in a launch of its own: it restarts the app, and
     the legs here are about a dialog that has to still be standing afterwards. */

  /* THE CONTROL, and the whole reason the legs above are not vacuous: the two ways a person
     closes the Library's tab still close it, its cross and Ctrl+W. */
  closed = await (await s.b.pages())[0].evaluate(async () => {
    const wait = ms => new Promise(r => setTimeout(r, ms));
    const out = {};
    const open = async () => {
      document.getElementById("settingsBtn").click(); await wait(400);
      document.querySelector('#settingsMenu [data-act="manage"]').click(); await wait(1000);
      return !!document.querySelector('#screenHost details.manage-sec[data-mg="data"]');
    };
    out.openedB = await open();
    const x = document.querySelector('#tabsBar .tab.screen[data-sid="library"] .tab-x');
    out.hasX = !!x;
    if (x) { x.click(); await wait(700); }
    out.afterX = !!document.querySelector('#screenHost details.manage-sec[data-mg="data"]');
    return out;
  });
  const reopened = await (await s.b.pages())[0].evaluate(async () => {
    const wait = ms => new Promise(r => setTimeout(r, ms));
    document.getElementById("settingsBtn").click(); await wait(400);
    document.querySelector('#settingsMenu [data-act="manage"]').click(); await wait(1000);
    return !!document.querySelector('#screenHost details.manage-sec[data-mg="data"]');
  });
  { const kb = (await s.b.pages())[0].keyboard; await kb.down("Control"); await kb.press("KeyW"); await kb.up("Control"); }
  await sleep(900);
  const afterEsc = await (await s.b.pages())[0].evaluate(() =>
    !!document.querySelector('#screenHost details.manage-sec[data-mg="data"]'));
  check(closed.openedB && closed.hasX && !closed.afterX
        && reopened && !afterEsc,
    "2s6 control: the tab's cross and Ctrl+W both still close it, so 2s to 2s5 are a tab that stays"
    + " open rather than one nothing can shut: " + JSON.stringify(closed)
    + ", reopened " + reopened + ", after Ctrl+W " + afterEsc);
  await s.stop();

  /* ---- 2w to 2w3: CLEAR LOCAL MEMORY KEEPS THE CATALOG FOLDER, board item 410 --------------
     The wipe forgets preferences, and where the catalogs are is not one of them: forgetting it
     returns nothing to a default, it sends the app looking somewhere else for files somebody
     pointed it at once. Until that ruling this leg could not exist at all - the wipe took the
     harness's own pin with it and the relaunch read the real Documents folder of whoever is at
     this desk, which is why the comment above used to say so. */
  const udW = newUserData("wipe");
  placeEc(catFolder("wipe"), FIX, "kept.ec", 1);
  s = await seatedLaunch(udW);
  await s.p.evaluate(() => { const y = document.querySelector("#ecYes"); if (y) y.click(); });
  await sleep(7000);
  let wp = (await s.b.pages())[0];
  /* A star, the kind of change the clear is FOR, so the leg can tell a clear from a button that did
     nothing; and two settings, which a clear leaves to Reset defaults. */
  await wp.evaluate(() => { window.lsSet("eTheme", "light"); window.lsSet("eNoteHover", "0");
    const c = document.querySelector(".card[data-id]"); window.__starred = c ? c.getAttribute("data-id") : "";
    if (window.__starred && !window.isFavourite(window.__starred)) window.toggleFavourite(window.__starred); });
  await sleep(1200);
  const beforeWipe = await wp.evaluate(() => ({
    folder: window.lsGet("eCatalogFolder"), theme: window.lsGet("eTheme"), starred: window.__starred,
    star: !!window.__starred && window.isFavourite(window.__starred),
    hover: window.lsGet("eNoteHover"), cards: document.querySelectorAll(".card").length }));
  /* Clear happens at once with its Undo standing (2026-09-28 20:06); the Undo is READ BACK, since a
     press that did nothing looks exactly like a dead button. It is left unanswered. */
  const stubbed = await wp.evaluate(() => { clearLocalMemory(); return !!document.getElementById("eUndoBtn"); });
  await sleep(9000);
  wp = (await s.b.pages())[0];
  const afterWipe = await wp.evaluate(id => ({
    folder: window.lsGet("eCatalogFolder"), theme: window.lsGet("eTheme"), star: !!id && window.isFavourite(id),
    hover: window.lsGet("eNoteHover"), cards: document.querySelectorAll(".card").length }), beforeWipe.starred);
  check(stubbed && beforeWipe.folder === catFolder("wipe") && afterWipe.folder === catFolder("wipe"),
    "2w Clear local changes leaves eCatalogFolder where it was: " + JSON.stringify(beforeWipe.folder)
    + " before, " + JSON.stringify(afterWipe.folder) + " after");
  check(beforeWipe.star && !afterWipe.star && afterWipe.theme === "light" && afterWipe.hover === "0",
    "2w2 control: the same press did take the star, so 2w is a key kept rather than a clear that never ran, and it"
    + " left the two settings to Reset defaults - star " + beforeWipe.star + " to " + afterWipe.star + ", theme "
    + JSON.stringify(afterWipe.theme) + ", note-hover " + JSON.stringify(afterWipe.hover));
  await s.stop();
  s = await seatedLaunch(udW);
  const wipedSaid = s.said.some(l => l.indexOf("catalog folder " + catFolder("wipe")) > -1);
  const wipedSeen = await s.p.evaluate(SEEN);
  check(wipedSaid && wipedSeen.cards === FIXTURE_CARDS,
    "2w3 and the launch after the wipe still reads that folder rather than the desk's own: the"
    + " shell named " + catFolder("wipe") + " (" + wipedSaid + ") and the page holds "
    + wipedSeen.cards + " cards");
  await s.stop();

  /* ---- 2n to 2n4: THE RING THE MOUSE DID NOT ASK FOR, board item 407's neighbour 408 --------
     Closing a dialog hands focus back to whatever opened it, by script, and Chromium paints a
     script focus() as keyboard focus whenever the last thing the user did was press a key. Escape
     is a key, so a dialog opened and dismissed with the mouse left a white ring on the Menu
     button. EVERY EVENT HERE IS A REAL ONE, dispatched through the protocol: the whole subject is
     what the browser thinks the last interaction was, and a synthesised el.click() is not one. */

  });
  await step("[2g/7] the focus ring after a dialog", async () => {
  phase("[2g/7] the focus ring after a dialog");
  const realClick = async (page, sel) => {
    const at = await page.evaluate(q => {
      const el = document.querySelector(q);
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    }, sel);
    if (!at) return false;
    await page.mouse.click(at.x, at.y);
    return true;
  };
  const RING = q => {
    const el = document.querySelector(q);
    return { there: !!el, active: !!el && document.activeElement === el,
             ring: !!el && el.matches(":focus-visible"),
             outline: el ? getComputedStyle(el).outlineStyle : "?",
             bg: el ? getComputedStyle(el).backgroundColor : "?" };
  };
  const udR = newUserData("ring");
  placeEc(catFolder("ring"), FIX, "one-edition.ec", 5);
  s = await seatedLaunch(udR);
  const tookR = await s.p.evaluate(() => { const y = document.querySelector("#ecYes"); if (!y) return false; y.click(); return true; });
  await sleep(6000);
  let rp = (await s.b.pages())[0];

  /* THE NAME IS ASKED WHEN THE FIRST SIGNED REPLY IS COPIED, never at boot: a catalog just accepted
     brings no question with it. The question is then driven through the one gate both copy routes
     pass, withAgentName, with a signing text: it stands over the desk with the reply's own signing
     line as its preview, and Later records the answer, writes no name and lets the copy through.
     Answered here before the ring legs below reach for the Menu with a real pointer, since a
     mouse click landing on a scrim is a mouse click that did nothing. */
  asked = await rp.evaluate(() => ({ atBoot: !!document.getElementById("eAgentAsk") }));
  const onCopy = await rp.evaluate(async () => {
    const wait = ms => new Promise(r => setTimeout(r, ms));
    window.__copied = 0;
    withAgentName("Kind regards,\n{AGENT}", () => { window.__copied++; });
    await wait(300);
    const m = document.getElementById("eAgentAsk");
    const out = { there: !!m, copiedFirst: window.__copied,
      preview: m ? (m.querySelector("#eAgentPrev") || {}).textContent : null,
      buttons: m ? [...m.querySelectorAll(".tour-actions button")].map(b => b.textContent).join("|") : "" };
    return out;
  });
  check(!asked.atBoot && onCopy.there && onCopy.copiedFirst === 0 && /^Kind regards,/.test(onCopy.preview || "")
        && onCopy.buttons === "Later|Sign with this",
    "2n3 the name is not asked at boot, and the first signed copy asks it, holding the copy back, with the"
    + " reply's own signing line as the preview: " + JSON.stringify({ atBoot: asked.atBoot, onCopy }));
  await rp.evaluate(() => { const n = document.getElementById("eAgentNo"); if (n) n.click(); });
  await sleep(900);
  /* Read through the ENGINE's own storage, not localStorage: under the host those keys live in
     desk.json, and localStorage answers null for every one of them. */
  const afterLater = await rp.evaluate(() => ({
    gone: !document.getElementById("eAgentAsk"), copied: window.__copied,
    asked: window.lsGet("eNameAsked"), name: window.lsGet("eAgent") }));
  check(afterLater.gone && afterLater.copied === 1 && afterLater.asked === "1" && !afterLater.name,
    "2n4 Later closes it, lets the copy through, records the answer and writes no name: " + JSON.stringify(afterLater));

  /* Settings and the Library are screen tabs, not dialogs, and About is Settings' About page: Escape leaves a tab standing, and a
     tab closes by its cross or Ctrl+W and hands the screen back to the conversation. Each is read open, closed, the focus handed to
     the search box so typing lands there, and no outline on the Menu button or on the box. */
  const SCREEN_OF = { settings: "settings", manage: "library", about: "settings" };
  const isOpen = act => rp.evaluate((a, sid) => sid ? screenOn === sid : !document.getElementById("modal").hidden,
    act, SCREEN_OF[act] || "");
  const shut = async (act, how) => {
    const sid = SCREEN_OF[act];
    if (!sid) {
      if (how === "esc") await rp.keyboard.press("Escape"); else await realClick(rp, "#modalX");
      return how;
    }
    if (how === "esc") {
      await rp.keyboard.down("Control"); await rp.keyboard.press("KeyW"); await rp.keyboard.up("Control");
      return "ctrl+w";
    }
    await realClick(rp, '#tabsBar .tab.screen[data-sid="' + sid + '"] .tab-x');
    return "cross";
  };
  const FOCUS_ON = () => { const a = document.activeElement;
    return { on: a ? (a.id || a.getAttribute("data-act") || a.tagName) : null,
             outline: a ? getComputedStyle(a).outlineStyle : "?" }; };
  const mouseTrip = async (act, how) => {
    await realClick(rp, "#settingsBtn"); await sleep(500);
    await realClick(rp, '#settingsMenu [data-act="' + act + '"]'); await sleep(1500);
    const open = await isOpen(act);
    const by = await shut(act, how);
    await sleep(900);
    return { act, how: by, open, closed: !(await isOpen(act)), focus: await rp.evaluate(FOCUS_ON),
             btn: await rp.evaluate(RING, "#settingsBtn") };
  };
  const noRing = [await mouseTrip("about", "esc"), await mouseTrip("about", "x")];
  check(noRing.every(r => r.open && r.closed && r.focus.on === "intent" && !r.btn.ring && r.btn.outline === "none"
                         && r.focus.outline === "none"),
    "2n About opened with the mouse is a tab that closes by Ctrl+W and by its cross, hands the focus to the search box,"
    + " and leaves no ring on the Menu button nor an outline on the box - Ctrl+W is a key and a key used to be enough"
    + " to paint one: " + JSON.stringify(noRing));
  const tabRing = [await mouseTrip("manage", "esc"), await mouseTrip("manage", "x"),
                   await mouseTrip("settings", "esc"), await mouseTrip("settings", "x")];
  check(tabRing.every(r => r.open && r.closed && r.focus.on === "intent" && !r.btn.ring && r.btn.outline === "none"
                           && r.focus.outline === "none"),
    "2n6 the Library and Settings tabs opened with the mouse close by Ctrl+W and by their cross, hand the focus to"
    + " the search box, and leave no ring on the Menu button nor an outline on the box: " + JSON.stringify(tabRing));

  /* THE SAME FAULT BY THE KEYBOARD (board 766). Before 1699689 a row closed the Menu before its
     dialog opened, and the dialog then had nothing to hand the focus back to: 6 of 6 trips opened
     from a row by F10, the arrows and Enter left it on BODY at 1bd1162 (the verdict on 2n). 2n
     drives the rows with the mouse and 2n2 opens its dialog by a chord, not from a row, so this
     path had no leg. Each trip starts with the caret in the search box, where the Menu key is
     reached for, and closes by Escape and by the X. What is asserted is where the focus lands and
     that no outline is drawn; whether it wears the hover look is 2n2's. */
  const keyTrip = async (act, how) => {
    await rp.evaluate(() => { const i = document.getElementById("intent"); if (i) i.focus(); });
    await sleep(200);
    await rp.keyboard.press("F10"); await sleep(500);
    let row = null;
    for (let k = 0; k < 12; k++) {
      row = await rp.evaluate(() => { const a = document.activeElement;
        return a && a.closest("#settingsMenu") ? a.getAttribute("data-act") : null; });
      if (row === act) break;
      await rp.keyboard.press("ArrowDown"); await sleep(150);
    }
    const reached = row === act;
    if (reached) { await rp.keyboard.press("Enter"); await sleep(1500); }
    const open = await isOpen(act);
    const by = await shut(act, how);
    await sleep(900);
    const closed = !(await isOpen(act));
    const focus = await rp.evaluate(FOCUS_ON);
    return { act, how: by, reached, open, closed, on: focus.on, focus, btn: await rp.evaluate(RING, "#settingsBtn") };
  };
  const byKey = [], tabKey = [];
  for (const how of ["esc", "x"]) byKey.push(await keyTrip("about", how));
  for (const act of ["settings", "manage"])
    for (const how of ["esc", "x"]) tabKey.push(await keyTrip(act, how));
  check(byKey.every(r => r.reached && r.open && r.closed && r.focus.on === "intent" && r.btn.outline === "none"
                         && r.focus.outline === "none"),
    "2n5 About opened from a Menu row by the keyboard closes by Ctrl+W and by its cross and hands the focus to the"
    + " search box, with no outline on the Menu button nor on the box: " + JSON.stringify(byKey));
  check(tabKey.every(r => r.reached && r.open && r.closed && r.focus.on === "intent" && r.btn.outline === "none"
                         && r.focus.outline === "none"),
    "2n7 the Settings and Library tabs opened from a Menu row by the keyboard close by Ctrl+W and by"
    + " their cross and hand the focus to the search box, with no outline on the Menu button nor on the box: "
    + JSON.stringify(tabKey));

  /* THE OTHER HALF, and the one that makes the leg above a rule rather than a blanket
     suppression: what a dialog opened FROM THE KEYBOARD hands back. It was ruled
     that keyboard focus wears the button's OWN HOVER LOOK (452,
     9223193), so the fact to assert is an equality with hover rather than a difference from it,
     and the leg used to assert the difference.

     FOUR READS OF ONE CONTROL, because an equality on its own passes for free the moment every
     state collapses onto one colour - which is exactly what a deleted hover rule would do:

       rest    pointer parked away, focus dropped         the plain button
       hover   pointer on it, still nothing focused       what the mouse is shown
       held    focus by a click, pointer still on it      a click shows nothing beyond hover
       kbd     focus handed back after a chord opened the card editor and Escape shut it

     kbd == hover == held, and rest DIFFERENT from every one of them: that last clause is the
     liveness, and it is what a collapse would break. The keyboard's ring is the page's rule for
     every control focused by a key (*:focus-visible), so kbd alone wears an outline. Measured against
     the packaged app of 2026-09-17 08:49 before this leg was written - rest
     `color(srgb 0.890196 0.901961 0.917647 / 0.04)`, the other three `rgb(27, 34, 49)`, which is
     --accent-soft - and the red control was the pre-ruling look planted back over the sheet
     (`#settingsBtn:focus-visible` on the resting colour with a 2px outline), which turns this
     clause false on kbd.bg. */
  const btnAt = await rp.evaluate(() => {
    const el = document.querySelector("#settingsBtn");
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: innerWidth, h: innerHeight };
  });
  /* THE TRANSITION IS TAKEN OFF FOR THIS READING, AND EVERY STATE IS WAITED FOR RATHER THAN SLEPT
     THROUGH. This leg failed on 2026-09-21 and again at 8cd7684 - with that commit's engine and,
     swapped, with its parent's - so what it was catching was never a change to the product. Its
     wait was a flat 2600ms against a settle its own note had measured at 2700ms, which is a race
     with a number attached, and the number was on the wrong side.
     THE CAUSE IS NOT SLOWNESS, so a longer sleep buys the same race on a slower night. This
     window is never shown, and Chromium runs an unshown window's animation frames at a crawl, so
     a .1s transition takes seconds of wall time to reach its end colour. Nor can the fix be to
     wait for the colour to STOP MOVING: under that throttle a transition that has not advanced
     yet reads as perfectly stable, and a stability wait settles on the colour the button is
     LEAVING - a wrong green, which is worse than the flake.
     So the transition is removed for the duration of the reading. With none, the end colour is
     the first thing a style recalculation can report, and getComputedStyle forces that
     recalculation itself; no frame is needed and the throttle stops mattering. What is waited for
     instead is the DOM FACT each colour depends on - the pointer over the button, the focus on
     it, the dialog gone - never the colour being asserted, which would be the leg reading its own
     answer back. Each reading is taken twice 150ms apart and must agree, so a value still in
     flight is a failed check and not a number. Every wait reports its milliseconds, so a night
     that slows down says so in the log instead of failing: measured in Chrome, 1 to 7ms; the
     packaged window is slower and bounded at 12000. */
  const NOTRANS = "smoke-no-transition";
  await rp.evaluate(id => {
    const st = document.createElement("style");
    st.id = id;
    st.textContent = "#settingsBtn,#settingsBtn *{transition:none !important;animation:none !important}";
    document.head.appendChild(st);
  }, NOTRANS);
  const waits = {};
  const waitFor = async (fn, what) => {
    const t0 = Date.now(), CAP = 12000;
    for (;;) {
      let got = false;
      try { got = await rp.evaluate(fn); } catch (e) { got = false; }
      const ms = Date.now() - t0;
      if (got) return ms;
      if (ms > CAP) { waits.timedOut = (waits.timedOut || []).concat(what); return -ms; }
      await sleep(100);
    }
  };
  const twice = async () => {
    const a = await rp.evaluate(RING, "#settingsBtn");
    await sleep(150);
    const c = await rp.evaluate(RING, "#settingsBtn");
    c.steady = a.bg === c.bg && a.outline === c.outline && a.ring === c.ring;
    return c;
  };
  await rp.mouse.move(btnAt ? btnAt.w / 2 : 600, btnAt ? btnAt.h - 6 : 600);
  await rp.evaluate(() => { const el = document.querySelector("#settingsBtn"); if (el) el.blur(); });
  waits.rest = await waitFor(() => { const el = document.querySelector("#settingsBtn");
    return !!el && !el.matches(":hover") && document.activeElement !== el; },
    "the pointer to leave the button and the focus to drop");
  const rest = await twice();
  await rp.mouse.move(btnAt ? btnAt.x : 0, btnAt ? btnAt.y : 0);
  waits.hover = await waitFor(() => { const el = document.querySelector("#settingsBtn");
    return !!el && el.matches(":hover"); }, "the pointer to land on the button");
  hover = await twice();
  await realClick(rp, "#settingsBtn"); await sleep(500);
  await realClick(rp, "#settingsBtn"); await sleep(500);
  waits.held = await waitFor(() => { const el = document.querySelector("#settingsBtn");
    return !!el && document.activeElement === el && el.matches(":hover"); },
    "the click's focus to land with the pointer still on the button");
  const held = await twice();
  await rp.keyboard.down("Alt"); await rp.keyboard.press("KeyN"); await rp.keyboard.up("Alt");
  const opened = await waitFor(() => { const m = document.getElementById("modal");
    return !!m && !m.hidden; }, "the card editor to open on Alt+N");
  const edOpen = opened >= 0;
  await rp.evaluate(() => { window.confirm = () => true; });
  await rp.keyboard.press("Escape");
  waits.kbd = await waitFor(() => { const m = document.getElementById("modal");
    const el = document.querySelector("#settingsBtn");
    return !!m && m.hidden && !!el && document.activeElement === el; },
    "the editor to close and hand the focus back to the Menu button");
  const afterKbd = await twice();
  await rp.evaluate(id => { const st = document.getElementById(id); if (st) st.remove(); }, NOTRANS);
  looks = { rest, hover, held, kbd: afterKbd, edOpen, waits };
  check(edOpen && !waits.timedOut
        && [rest, hover, held, afterKbd].every(r => r.steady)
        && rest.there && !rest.active && rest.outline === "none"
        && !hover.active && hover.outline === "none"
        && held.active && !held.ring && held.outline === "none"
        && afterKbd.active && afterKbd.ring && afterKbd.outline === "solid"
        && hover.bg !== rest.bg && held.bg === hover.bg
        && afterKbd.bg === hover.bg && afterKbd.bg !== rest.bg,
    "2n2 a dialog opened by a key hands the HOVER LOOK back with the focus and the keyboard's ring over it, where a click"
    + " shows the hover look alone, and the plain button wears neither: "
    + JSON.stringify(looks));
  await s.stop();

  /* ---- 2t to 2v: A .ec OPENED FROM OUTSIDE, board item 380 ---------------------------------
     The installer registers the extension; what the app does with the path it is then handed is
     what can be driven here. The file is planted OUTSIDE the catalog folder this launch is pinned
     at, so nothing but the argument can put it on screen, and the control is the same launch
     without it. */

  });
  await step("[2e/7] a .ec handed to the app on the command line", async () => {
  phase("[2e/7] a .ec handed to the app on the command line");
  const AWAY = path.join(LAB, "away");
  const awayEc = placeEc(AWAY, FIX, "opened-by-hand.ec", 2);
  const udN = newUserData("openwith");
  s = await seatedLaunch(udN, [awayEc]);
  opened = await s.p.evaluate(SEEN);
  /* The folder is named short, its full path the title, as the empty desk names its own (quiet-12). */
  const openedLine = await s.p.evaluate(() => {
    const subs = document.querySelectorAll("#eCatalogOffer .ec-sub");
    const last = subs[subs.length - 1];
    return last ? Array.from(last.querySelectorAll("code")).map(c => c.title || c.textContent) : null;
  });
  check(opened.offer && opened.catalogCards === FIXTURE_CARDS
        && !!openedLine && openedLine[0] === "opened-by-hand.ec" && openedLine[1] === AWAY,
    "2t a .ec named on the command line is what this launch is offered, named and placed: offer "
    + opened.offer + ", " + opened.catalogCards + " cards against the fixture's " + FIXTURE_CARDS
    + ", line " + JSON.stringify(openedLine));
  /* The FIRST launch reaches that file through the search order, which openedWith heads, so the
     line is the ordinary "catalog read from". The second-instance path has a line of its own and
     is read at 2v. */
  check(s.said.some(l => l.indexOf("catalog read from " + awayEc) > -1),
    "2u and the shell says it read that file, by path, ahead of everything in the folder");
  await s.stop();

  const udO = newUserData("openwith2");
  s = await seatedLaunch(udO);
  const bare2 = await s.p.evaluate(SEEN);
  check(!bare2.catalogThere && !bare2.offer && bare2.cards === 0,
    "2T control: the same app on the same pinned folder, launched WITHOUT the argument, finds no"
    + " catalog (" + bare2.catalogThere + "), raises no offer (" + bare2.offer + ") and shows "
    + bare2.cards + " cards. So 2t is the argument and not the folder");

  /* Board 1016 item 3. The folder line that board item 383 measured (one line at this window's width, the
     folder short with the full path on hover, clickable) is gone from the empty desk, with the add-a-card line; the empty
     Etiuda in front of us draws neither. */
  line = await s.p.evaluate(() => ({
    folder: !!document.querySelector("#list .empty .mid-folder, #list .empty #emptyCatFolder"),
    addCard: !!document.getElementById("emptyAddCard"),
    load: !!document.getElementById("emptyLoad")
  }));
  check(!line.folder && !line.addCard && line.load,
    "2u2 the empty state draws no folder line (" + line.folder + ") and no add-a-card line (" + line.addCard
    + "), and Load catalog file stands (" + line.load + ")");

  /* The second copy: it must hand its path over and go, or two Etiudas write one desk file. */
  port++;
  /* The first copy runs unpackaged (seated), so the second is the same app: the hand-over is the shell's own lock and its own
     argv reading, which packaging does not change. */
  second = E.shellLaunch("tests/shell-smoke.js 2v", seatedElectron(),
    [seatedApp(), "--user-data-dir=" + udO, awayEc], { stdio: ["ignore", "pipe", "pipe"] });
  live.add(second.pid);
  let secondExit = null;
  second.on("exit", code => { secondExit = code === null ? "signal" : code; });
  await sleep(9000);
  handed = await (await s.b.pages())[0].evaluate(SEEN);
  const handedLine = await (await s.b.pages())[0].evaluate(() => {
    const subs = document.querySelectorAll("#eCatalogOffer .ec-sub");
    const last = subs[subs.length - 1];
    return last ? Array.from(last.querySelectorAll("code")).map(c => c.textContent) : null;
  });
  check(secondExit !== null && handed.offer && !!handedLine && handedLine[0] === "opened-by-hand.ec"
        && s.said.some(l => l.indexOf("opened with " + awayEc) > -1),
    "2v a SECOND copy started on that path exits by itself (exit " + JSON.stringify(secondExit)
    + "), the copy already running says it was opened with that path and is offered the file,"
    + " named: " + JSON.stringify(handedLine));
  killPid(second.pid);

  /* native-12: a .ec DROPPED on the window is offered as a double-clicked one is. A real drop
     through the renderer's input, by the protocol's drag events carrying a file from the disk,
     after the offer above is put away. The control is the same drop of a file that is not a
     catalog, which the page takes and answers in words, and which must raise no offer. */
  await escOffer(s.p);
  await sleep(700);
  const dropAt = async (file, answer) => {
    const cdp = await s.p.target().createCDPSession();
    const data = { items: [], files: [file], dragOperationsMask: 1 };
    for (const type of ["dragEnter", "dragOver", "drop"]) await cdp.send("Input.dispatchDragEvent", { type, x: 640, y: 420, data });
    await cdp.detach().catch(() => {});
    // Read while the answer stands: a toast is gone again 1.7 s after it arrives.
    await s.p.waitForFunction(a => a === "offer" ? !!document.querySelector("#ecYes") : document.getElementById("toast").classList.contains("show"),
      { timeout: 30000, polling: 50 }, answer).catch(() => {});
    return s.p.evaluate(() => {
      const subs = document.querySelectorAll("#eCatalogOffer .ec-sub"), last = subs[subs.length - 1];
      return { offer: !!document.querySelector("#ecYes"), url: location.href.split("/").pop(),
               line: last ? Array.from(last.querySelectorAll("code")).map(c => c.textContent) : null,
               toast: document.getElementById("toast").classList.contains("show") };
    });
  };
  const notEc = path.join(AWAY, "not-a-catalog.txt");
  fs.writeFileSync(notEc, "plain words", "utf8");
  const dropNo = await dropAt(notEc, "toast");
  check(!dropNo.offer && dropNo.toast && dropNo.url === "etiuda.html",
    "2V2 control: a dropped file that is not a catalog raises no offer, is answered in words and leaves the"
    + " document where it was (" + JSON.stringify(dropNo) + ")");
  const dropEc = placeEc(AWAY, FIX, "dropped.ec", 1);
  const dropped = await dropAt(dropEc, "offer");
  check(dropped.offer && !!dropped.line && dropped.line[0] === "dropped.ec"
        && s.said.some(l => l.indexOf("opened with " + dropEc) > -1),
    "2v2 a .ec dropped on the window is handed to the shell by its path and offered, named: "
    + JSON.stringify(dropped));
  await s.stop();

  /* ---- 2x to 2z: THE COMMAND LINE THE ASSOCIATION WRITES, board item 393 --------------------
     2t to 2v hand the path through a spawn that quotes every argument. The registered open
     command does not: it names the exe UNQUOTED with "%1" after it, so a copy installed under a
     path holding a space is handed an argv split at that space. That shape is launched here
     against the two desks a person is actually at - one that declined this catalog once, one
     that already has it - because a double-click answered both with silence. */

  });
  await step("[2f/7] the shape the .ec association launches", async () => {
  phase("[2f/7] the shape the .ec association launches");
  /* Seated, because a packaged desk with no sign-in stands behind its door and holds every offer back until it lowers. */
  const assocExe = seatedAssocExe();
  if (!assocExe) throw new Error("the association's exe could not be linked into a folder whose name holds a space");
  note("the association's exe here is " + assocExe + ", whose path "
    + (assocExe.indexOf(" ") > -1 ? "HOLDS a space, so the child's argv splits at it as a real"
       + " install under Program Files does" : "holds NO space, so this leg is the quoting shape"
       + " without the split"));
  const udS = newUserData("assoc");
  const assocEc = placeEc(catFolder("assoc"), FIX, "double-clicked.ec", 3);
  s = await seatedLaunch(udS);
  const assocNo = await s.p.evaluate(() => {
    const n = document.querySelector("#ecNo");
    if (!n) return false;
    n.click();
    return true;
  });
  await sleep(1500);
  await s.stop();

  s = await seatedLaunch(udS);
  const stillNo = await s.p.evaluate(SEEN);
  const stillHost = await s.p.evaluate(() => !!(window.E_HOST && window.E_HOST.openedWith));
  check(assocNo && !stillHost && stillNo.cards === 0 && !!deskKeys(udS).eCatalogNo,
    "2X control: the refusal is written and the desk is empty, so this launch is asked by board"
    + " 424\'s rule and by nothing anybody named - the host says it was opened with no file ("
    + stillHost + ") over " + stillNo.cards + " cards. So what 2x adds below is the argument");
  await s.stop();

  s = await launch(udS, ['"' + assocEc + '"'], null, assocExe, undefined, { seated: true });
  const assocCold = await s.p.evaluate(SEEN);
  const assocLine = await s.p.evaluate(() => {
    const subs = document.querySelectorAll("#eCatalogOffer .ec-sub");
    const last = subs[subs.length - 1];
    return last ? Array.from(last.querySelectorAll("code")).map(c => c.textContent) : null;
  });
  const coldHost = await s.p.evaluate(() => !!(window.E_HOST && window.E_HOST.openedWith));
  check(assocCold.offer && coldHost && !!assocLine && assocLine[0] === "double-clicked.ec"
        && s.said.some(l => l.indexOf("catalog read from " + assocEc) > -1),
    "2x a COLD start in the association's own shape is handed that file BY THE ARGUMENT - the host"
    + " says it was opened with it (" + coldHost + ") - and offers it past the remembered refusal,"
    + " named: offer " + assocCold.offer + ", line " + JSON.stringify(assocLine));
  await s.stop();

  s = await seatedLaunch(udS);
  /* The launch\'s own question, dismissed with Escape, which records no refusal: what this leg is
     about is the offer a SECOND copy causes, so the screen has to be clear before it starts. */
  await escOffer(s.p);
  await sleep(900);
  const warmBefore = await s.p.evaluate(SEEN);
  const second393 = E.shellLaunch("tests/shell-smoke.js 2z", assocExe,
    ["--user-data-dir=" + udS, '"' + assocEc + '"'],
    { stdio: ["ignore", "pipe", "pipe"], env: E.offscreenEnv(), windowsVerbatimArguments: true });
  live.add(second393.pid);
  let exit393 = null;
  second393.on("exit", code => { exit393 = code === null ? "signal" : code; });
  await sleep(9000);
  const warmAfter = await (await s.b.pages())[0].evaluate(SEEN);
  const warmLine = await (await s.b.pages())[0].evaluate(() => {
    const subs = document.querySelectorAll("#eCatalogOffer .ec-sub");
    const last = subs[subs.length - 1];
    return last ? Array.from(last.querySelectorAll("code")).map(c => c.textContent) : null;
  });
  check(!warmBefore.offer && exit393 !== null && warmAfter.offer
        && !!warmLine && warmLine[0] === "double-clicked.ec"
        && s.said.some(l => l.indexOf("opened with " + assocEc) > -1),
    "2y and a WARM one: the copy already running was raising no offer (" + warmBefore.offer
    + "), a second copy in the same shape exits by itself (exit " + JSON.stringify(exit393)
    + ") and the running copy is offered that file past the same refusal, named: "
    + JSON.stringify(warmLine));
  killPid(second393.pid);
  await s.stop();

  /* The other silence, and the one a person meets first: the file they double-clicked is already
     what is loaded, so there is nothing to offer. An explicit act is still answered. */
  const udT = newUserData("assoc2");
  const assocEc2 = placeEc(catFolder("assoc2"), FIX, "already-loaded.ec", 3);
  s = await seatedLaunch(udT);
  const tookIt = await s.p.evaluate(() => {
    const y = document.querySelector("#ecYes");
    if (!y) return false;
    y.click();
    return true;
  });
  await sleep(6000);
  await s.stop();

  /* The page is taken from the browser rather than from the launch: accepting reloads the
     document, so the handle this leg opened with is detached by the time it is asked. */
  s = await launch(udT, ['"' + assocEc2 + '"'], null, assocExe, undefined, { seated: true });
  matched = await (await s.b.pages())[0].evaluate(() => ({
    offer: !!document.querySelector("#ecYes"),
    cards: document.querySelectorAll("#list .card").length,
    toast: (document.getElementById("toast") || {}).textContent || "",
  }));
  check(tookIt && !matched.offer && matched.cards === FIXTURE_CARDS
        && matched.toast.indexOf("already have") > -1,
    "2z where that file is what is already loaded there is nothing to offer (" + matched.offer
    + ") and the double-click is answered in words instead: " + JSON.stringify(matched.toast)
    + ", with " + matched.cards + " cards still on screen");
  await s.stop();

  /* ---- the control for the catalog legs --------------------------------------------------- */

  });
  await step("[3/7] the controls for 1 and 2", async () => {
  phase("[3/7] the controls for 1 and 2");
  const udC = newUserData("c");
  s = await launch(udC);
  const bare = await s.p.evaluate(SEEN);
  check(!bare.catalogThere && bare.cards === 0 && !bare.offer
        && s.said.some(l => /no catalog found/.test(l)),
    "2C control: with an empty user-data folder there is no catalog, no offer and "
    + bare.cards + " cards, and the shell says so. So 2a and 2b are not passing on air");
  /* The good pin, in a launch of the same app: the control for every pin leg below. The reload
     is what puts the parse-time refusals in reach of the listener. */
  await s.p.reload({ waitUntil: "load" });
  await sleep(3000);
  const good = await s.p.evaluate(SEEN);
  const goodInline = s.inline().length;
  check(good.booted && goodInline === 0 && !good.refusal.en && !good.refusal.pl,
    "5C control: on the good pin the engine boots (E_VERSION " + good.booted + "), Chromium refuses "
    + goodInline + " inline scripts, and the refusal document is nowhere on screen, so 5d and 5e"
    + " below are not reading a page the shell always serves");
  /* A healthy desk's boot logs nothing, so a real error would be the first line anyone read. On
     the packaged app, because that is what a desk boots; tests/csp.js holds the same claim over
     loose files. */
  check(s.errs.length === 0,
    "5C2 a healthy boot of the packaged app logs " + s.errs.length + " console or page error(s)"
    + (s.errs.length ? ": " + s.errs.slice(0, 3).map(t => t.slice(0, 110)).join(" | ") : "")
    + ", so a real one would be the only line there");
  await s.stop();

  const udD = newUserData("d");
  await variant(w => {
    const f = path.join(w, "shell", "main.js");
    const src = shellText(f);
    const was = "const framed = !!readPin().why;";
    const hits = src.split(was).length - 1;
    if (hits !== 1) throw new Error(was + " matched " + hits + " times in the asar's shell/main.js, expected 1");
    shellWrite(f, src.split(was).join("const framed = true;"));
  });
  /* SHOWN AND ON NO DISPLAY, the flag's third value: 1c's control reads the caption's depth,
     and a window nobody showed has no rectangle to read. */
  s = await launch(udD, [], { ETIUDA_TEST_OFFSCREEN: "2" });
  const framedSeen = await s.p.evaluate(SEEN);
  framed = windowFacts(s.pid, wantOf(framedSeen));
  check(framed.measured === true && framed.topInset > 20 && framedSeen.ctl.every(c => c && c.w > 0 && c.top === 0) && framedSeen.bandTop === 0,
    "1C control: with frame: true the same app has a caption " + framed.topInset
    + " px deep, while the three controls and the band still read the same ("
    + JSON.stringify(framedSeen.ctl[0]) + ", band top " + framedSeen.bandTop
    + "). So 1c measures the window and not the engine");
  await s.stop();

  /* The other half of the window control: the same frameless window with the three controls cut
     out of the artefact it serves. 1c stays at 0 and 1a goes empty, so the two checks are not
     reading each other. */
  await variant(w => {
    const f = path.join(w, "engine", "etiuda.html");
    const html = fs.readFileSync(f, "utf8");
    const at = html.indexOf('<div class="win-ctl"');
    if (at < 0) throw new Error('<div class="win-ctl" is not in the artefact');
    const end = html.indexOf("</div>", at);
    if (end < 0) throw new Error("the win-ctl block does not close");
    const cut = html.slice(0, at) + html.slice(end + 6);
    if (/id="winMin"|id="winMax"|id="winClose"/.test(cut)) throw new Error("the three ids survived the cut");
    fs.writeFileSync(f, cut, "utf8");
  });
  /* SHOWN AND ON NO DISPLAY: the other half of the window control reads the same inset. */
  s = await launch(newUserData("nocontrols"), [], { ETIUDA_TEST_OFFSCREEN: "2" });
  const cutSeen = await s.p.evaluate(SEEN);
  const cutFacts = windowFacts(s.pid, wantOf(cutSeen));
  check(cutFacts.measured === true && cutSeen.ctl.every(c => c === null) && cutFacts.topInset === 0 && cutSeen.bandTop === 0,
    "1D control: with the three controls cut out of the served artefact 1a's reading goes to "
    + JSON.stringify(cutSeen.ctl) + " while the window is still frameless (top inset "
    + cutFacts.topInset + ") and the band is still at y" + cutSeen.bandTop);
  await s.stop();
  pristine();

  /* ---- 5: the pin -------------------------------------------------------------------------- */

  /* A LAB FOLDER'S NAME REACHES THE SHELL'S STDOUT, because it prints the catalog folder and the
     desk file it read, so check 5b's "says nothing about the pin" is answered by a folder called
     ud-pin1 as readily as by a real line. The names below avoid the words it looks for. */
  });
  await step("[5/7] a pin that does not match the artefact", async () => {
  phase("[5/7] a pin that does not match the artefact");
  pinOf = w => JSON.parse(fs.readFileSync(path.join(w, "engine", "etiuda.csp.json"), "utf8"));
  /* A CHARACTER THAT IS CERTAINLY NOT THE ONE THERE, which is tests/csp.js's stale() and is here
     for the reason that file gives it: writing "A" over the first character of the digest leaves
     the pin untouched one build in sixty-four, and then the engine boots, nothing is refused, and
     the leg reads as a broken product. Measured on the build of 2026-09-17 21:30, whose bundle
     hash begins with an A. */
  const staleHash = h => { const i = h.indexOf("sha256-") + 7;
    return h.slice(0, i) + (h[i] === "A" ? "B" : "A") + h.slice(i + 1); };
  putPin = (w, doc) => fs.writeFileSync(path.join(w, "engine", "etiuda.csp.json"), JSON.stringify(doc), "utf8");

  /* The BUNDLE's hash. The app script is refused, so the page never boots and the launch
     class is never painted. The inline boot guard, which this pin still allows, shows its
     banner after 8 s. The person sees that banner, "Startup did not finish.", and nothing
     else of a start. The leg waits for the banner, not for E_VERSION. */
  const STUCK_BANNER = "(() => {"
    + " const el = document.getElementById('eRescue');"
    + " if (!el || !document.body) return false;"
    + " const r = el.getBoundingClientRect();"
    + " const text = el.innerText || '';"
    + " const stuck = text.indexOf('Startup did not finish.') > -1"
    + " || text.indexOf('Uruchamianie nie dobiegło końca.') > -1;"
    + " const veil = document.body.classList.contains('e-launch')"
    + " || document.body.classList.contains('e-launch-out');"
    + " return !veil && r.width > 0 && r.height > 0 && stuck && typeof window.E_VERSION !== 'string';"
    + " })()";
  await variant(w => { const d = pinOf(w); d.hashes[1] = staleHash(d.hashes[1]); putPin(w, d); });
  s = await launch(newUserData("stalebundle"), [], null, null, null, {
    unbooted: true,
    boundMs: 12000,
    ready: STUCK_BANNER,
  });
  const stale = await s.p.evaluate(SEEN);
  const banner = await s.p.evaluate(() => {
    const el = document.getElementById("eRescue");
    const r = el ? el.getBoundingClientRect() : null;
    const text = el ? (el.innerText || "") : "";
    return {
      up: !!(el && r && r.width > 0 && r.height > 0),
      stuck: text.indexOf("Startup did not finish.") > -1
        || text.indexOf("Uruchamianie nie dobiegło końca.") > -1,
      veil: document.body.classList.contains("e-launch") || document.body.classList.contains("e-launch-out"),
    };
  });
  await sleep(500);
  const still = await s.p.evaluate(SEEN);
  check(!stale.booted && !still.booted && !stale.eHost && banner.up && banner.stuck && !banner.veil,
    "5a a stale hash for the app script refuses it: the engine does not boot (E_VERSION "
    + stale.booted + ", and still " + still.booted + "), and the startup banner is what the page"
    + " shows (" + banner.up + ", the stuck line " + banner.stuck + ", launch class " + banner.veil + ")");
  check(!s.said.some(l => /pin|hash/i.test(l)),
    "5b and the shell itself says nothing about it: " + s.said.filter(l => /pin|hash/i.test(l)).length
    + " line(s) on its own output name the pin. The window shows " + stale.visibleChars
    + " characters, and the banner 5a reads is the reason a person is given");
  await s.stop();

  /* The BOOT GUARD's hash, which is the first of the two, and a different failure entirely. */
  await variant(w => { const d = pinOf(w); d.hashes[0] = staleHash(d.hashes[0]); putPin(w, d); });
  s = await launch(newUserData("staleguard"));
  await s.p.reload({ waitUntil: "load" });
  await sleep(3000);
  const guardless = await s.p.evaluate(SEEN);
  check(guardless.booted && guardless.eHost && s.inline().length >= 1,
    "5c a stale hash for the BOOT GUARD does not stop the app at all: it boots (E_VERSION "
    + guardless.booted + ", e-host " + guardless.eHost + ") with the rescue layer silently gone, and the only"
    + " trace is " + s.inline().length + " line(s) in a console nobody has. This check asserts the"
    + " measurement so that a change to it reddens");
  await s.stop();

  /* The document the shell serves when the pin will not read boots nothing, so the launches that
     meet it wait for its words, as 5a waits for its banner. */
  const REFUSAL_WAIT = { unbooted: true, boundMs: 12000,
    ready: "!!document.body && /could not start/.test(document.body.innerText || '')" };

  /* A pin that will not parse. Both this and the one below used to be answered by serving the
     engine under script-src 'none', which is a window with nothing in it: the policy was right
     and the person had no way to know anything had happened. */
  await variant(w => fs.writeFileSync(path.join(w, "engine", "etiuda.csp.json"), "{ this is not json", "utf8"));
  /* SHOWN AND ON NO DISPLAY: this launch serves 5d and 5f, and 5f measures the refusal window's
     caption, which board item 384 put there. */
  s = await launch(newUserData("unreadable"), [], { ETIUDA_TEST_OFFSCREEN: "2" }, null, null, REFUSAL_WAIT);
  /* Read before the reload: the refusal's first load is the one a person sees, and the one that once showed nothing. */
  const shownLines = () => s.said.join("\n").split("\n").filter(l => /etiuda: window shown on /.test(l));
  for (let waited = 0; !shownLines().length && waited < 5000; waited += 100) await sleep(100);
  const shownNopin = shownLines();
  check(shownNopin.length === 1,
    "5f0 the refused pin's window is shown on its first load, before any reload, once: " + JSON.stringify(shownNopin));
  await s.p.reload({ waitUntil: "load" });
  await sleep(3000);
  const nopin = await s.p.evaluate(SEEN);
  const nopinWindow = windowFacts(s.pid, wantOf(nopin));
  check(!nopin.booted && /script-src 'none'/.test(nopin.policy)
        && nopin.refusal.en && nopin.refusal.pl && nopin.refusal.names && nopin.refusal.scripts === 0
        && nopin.visibleChars > 200
        && s.said.some(l => /the script hash pin could not be read/.test(l)),
    "5d a pin that will not parse is answered with a refusal a person can read: " + nopin.visibleChars
    + " characters on screen in both languages (en " + nopin.refusal.en + ", pl " + nopin.refusal.pl
    + "), naming the file it could not read (" + nopin.refusal.names + "), carrying "
    + nopin.refusal.scripts + " script element(s), under policy "
    + JSON.stringify((nopin.policy.match(/script-src [^;]*/) || [""])[0])
    + ", and the shell prints its documented line");
  /* Board item 384. The refusal carries no script, so the band's three controls are never drawn
     on it; frameless, the window would have no close button at all. */
  check(nopinWindow.measured === true && nopinWindow.topInset > 20 && nopin.refusal.scripts === 0,
    "5f and that window has the system's own frame, so it can be closed: the client area's top"
    + " edge sits " + nopinWindow.topInset + " px below the window's, against 0 for every launch"
    + " that boots the engine, and the page itself carries " + nopin.refusal.scripts
    + " script element(s) and therefore none of the band's controls. " + nopinWindow.how
    + (nopinWindow.measured ? "" : " - NOT MEASURED: " + nopinWindow.why));
  /* And its own way out, which is a link because the page has no script to hang a button on.
     The click is driven from here; what is being proved is that following the link closes the
     window, not that a page with no script can click its own link. */
  const closer = await s.p.evaluate(() => {
    const a = document.querySelector('a[href*="etiuda-close"]');
    if (!a) return { there: false };
    const r = a.getBoundingClientRect();
    return { there: true, box: [Math.round(r.width), Math.round(r.height)],
             en: /Close/.test(a.textContent), pl: /Zamknij/.test(a.textContent) };
  });
  await s.p.evaluate(() => document.querySelector('a[href*="etiuda-close"]').click()).catch(() => {});
  await sleep(4000);
  const afterClose = labProcesses();
  check(closer.there && closer.box[0] > 0 && closer.en && closer.pl && afterClose === 0,
    "5g and a Close link it can offer without a script: " + JSON.stringify(closer)
    + ", and following it leaves " + afterClose + " process(es) of the lab running");
  await s.stop();

  /* 5f2, THE SEPARATING CONTROL FOR 5f, board item 414. 5f reads a window rectangle off a pid,
     and a pid can own more than one visible top-level window: until this run the rule was "the
     largest by area", which is a guess, and it is why 5f was flaky. The fault is made here
     rather than waited for. The variant is the same unreadable pin - so the app's own window is
     the framed refusal 5f measures - plus a second, LARGER, FRAMELESS window opened by the
     shell. The largest by area is then the decoy, whose top inset is 0, which is exactly the
     reading that fails 5f; the client size the page answered for picks the refusal window.
     Both rules are read from ONE enumeration, so the two numbers are of one moment.

     The page is chosen the same way and for the same reason: with two windows open,
     `pages()[0]` is an order and not a choice, and the decoy's is about:blank. */
  await variant(w => {
    fs.writeFileSync(path.join(w, "engine", "etiuda.csp.json"), "{ this is not json", "utf8");
    const f = path.join(w, "shell", "main.js");
    const src = shellText(f);
    const was = '  win.once("ready-to-show", showWhenReady);';
    const hits = src.split(was).length - 1;
    if (hits !== 1) throw new Error("the ready-to-show line matched " + hits + " times in the asar's shell/main.js, expected 1");
    /* The decoy takes the same placement as the real window, or it would be the one thing in
       this file that reaches the screen whatever the flag says: it is created here rather than
       by the shell, so nothing else would place it. */
    const decoy = was + "\n"
      + '  const decoyWindow = new BrowserWindow(Object.assign({ width: 1600, height: 1000,'
      + ' frame: false, show: true },\n'
      + '    PLACED_ASIDE ? Object.assign({ focusable: false }, offscreenAt()) : {}));\n'
      + '  decoyWindow.loadURL("about:blank");\n';
    shellWrite(f, src.split(was).join(decoy));
  });
  /* SHOWN AND ON NO DISPLAY: this control's whole subject is which of two windows is measured,
     and it is the only launch here that puts two windows up. */
  s = await launch(newUserData("twowindows"), [], { ETIUDA_TEST_OFFSCREEN: "2" }, null, null, REFUSAL_WAIT);
  const twoPages = await s.b.pages();
  const subjectPage = twoPages.filter(pg => pg.url().indexOf("about:blank") !== 0)[0] || twoPages[0];
  const twoSeen = await subjectPage.evaluate(SEEN);
  const bothWindows = windowFacts(s.pid, wantOf(twoSeen));
  const largest = E.pickWindow(bothWindows.all || []);
  check(bothWindows.measured === true && bothWindows.windows >= 2
        && !!largest.picked && largest.picked.topInset === 0
        && bothWindows.topInset > 20 && twoSeen.refusal.en
        /* Board item 537: the decoy is made by this file rather than by the shell, so nothing
           else would place it, and a two-window launch is the one that would most obviously
           reach the desk. Both of them are counted, not just the one the leg is about. */
        && bothWindows.windowsOnDisplay === 0,
    "5f2 control: with a second, larger, frameless window open on the same pid the old rule picks"
    + " it (client " + (largest.picked ? largest.picked.cliW + "x" + largest.picked.cliH : "?")
    + ", top inset " + (largest.picked ? largest.picked.topInset : "?") + ", which is the reading"
    + " that fails 5f) and the page's own client size picks the refusal window (client "
    + bothWindows.cliW + "x" + bothWindows.cliH + ", top inset " + bothWindows.topInset + ") out of "
    + bothWindows.windows + " visible window(s) of the pid, " + bothWindows.windowsOnDisplay
    + " of them on a display. " + bothWindows.how);
  await s.stop();

  /* The second branch of the same read: a document that parses and is not a pin this version
     knows. It reached the same dead end and now reaches the same refusal. */
  await variant(w => putPin(w, { kind: "something-else", hashes: [] }));
  s = await launch(newUserData("notapin"), [], null, null, null, REFUSAL_WAIT);
  await s.p.reload({ waitUntil: "load" });
  await sleep(3000);
  const wrongpin = await s.p.evaluate(SEEN);
  check(!wrongpin.booted && wrongpin.refusal.en && wrongpin.refusal.pl
        && s.said.some(l => /not a hash pin this version can read/.test(l)),
    "5e and so is a pin this version does not recognise: booted " + wrongpin.booted
    + ", refusal on screen " + (wrongpin.refusal.en && wrongpin.refusal.pl)
    + ", and the reason on the shell's own output names the shape it wanted");
  await s.stop();
  pristine();

  /* ---- 6: a plant into the served copy ----------------------------------------------------- */

  });
  await step("[6b/7] the debugging port an installed desk refuses", async () => {
  phase("[6b/7] the debugging port an installed desk refuses");
  /* THE CLOSURE, ON THE REAL EXE (board 822). Every launch above takes the door, because E.shellLaunch sets
     ETIUDA_TEST_DEVTOOLS=1 beside any debugging switch, so none of them shows that an installed desk given
     the switch and no door opens nothing. 6d launches the packaged app with --remote-debugging-port=0 and
     noDoor, and wants no DevToolsActivePort in its own user-data folder after the shell has said it dropped
     the switch. It has two controls of its own: the door, which must open the port (6e), and the same app
     with the closure edited out of its shell, which must open it with no door (6f), so the empty folder is
     the closure's doing and not a reading that could never find the file. */
  const PORT_FILE = "DevToolsActivePort";
  const portOfUd = ud => { try { return parseInt(fs.readFileSync(path.join(ud, PORT_FILE), "utf8").split("\n")[0], 10) || 0; } catch (x) { return 0; } };
  /* One launch with the switch and no page to drive: it waits for the port file or the shell's own line, then
     four seconds more, which is longer than the control takes to write the file. */
  const withSwitch = async (ud, door) => {
    const child = E.shellLaunch("tests/shell-smoke.js 6d", path.join(APPDIR, "Etiuda Desk.exe"),
      ["--remote-debugging-port=0", "--user-data-dir=" + ud],
      Object.assign({ stdio: ["ignore", "pipe", "pipe"], env: E.offscreenEnv() }, door ? {} : { noDoor: true }));
    live.add(child.pid);
    const said = [];
    child.stdout.on("data", d => said.push(String(d).trim()));
    child.stderr.on("data", d => said.push(String(d).trim()));
    const line = /--remote-debugging-port is not taken by an installed desk/;
    for (let i = 0; i < 60 && !portOfUd(ud) && !said.some(l => line.test(l)); i++) await sleep(250);
    await sleep(4000);
    const seen = { port: portOfUd(ud), file: fs.existsSync(path.join(ud, PORT_FILE)), said: said.join("\n"),
                   alive: child.exitCode === null };
    seen.line = line.test(seen.said);
    seen.listening = /DevTools listening on/.test(seen.said);
    killPid(child.pid);
    await sleep(1000);
    return seen;
  };
  const closedRun = await withSwitch(newUserData("closed"), false);
  check(closedRun.alive && closedRun.line && !closedRun.file && closedRun.port === 0 && !closedRun.listening,
    "6d the PACKAGED desk handed --remote-debugging-port=0 and no ETIUDA_TEST_DEVTOOLS is running, says it does not take"
    + " the switch (" + closedRun.line + "), never says it is listening (" + closedRun.listening + "), and has no "
    + PORT_FILE + " in its user-data folder (file " + closedRun.file + ", port " + closedRun.port + ")");
  const doorRun = await withSwitch(newUserData("closed-door"), true);
  check(doorRun.alive && doorRun.port > 0 && doorRun.listening && !doorRun.line,
    "6e THE CONTROL: the same app handed the same switch WITH the door writes " + PORT_FILE + " (port " + doorRun.port
    + "), says it is listening (" + doorRun.listening + ") and says nothing of dropping it (" + doorRun.line + ")");
  let edited = 0;
  await variant(w => {
    const f = path.join(w, "shell", "main.js");
    const text = shellText(f);
    const from = 'const TEST_DOOR = !INSTALLED || process.env.ETIUDA_TEST_DEVTOOLS === "1";';
    edited = text.split(from).length - 1;
    if (edited === 1) shellWrite(f, text.replace(from, () => "const TEST_DOOR = true;"));
  });
  const openRun = await withSwitch(newUserData("closed-open"), false);
  check(edited === 1 && openRun.alive && openRun.port > 0 && openRun.listening && !openRun.line,
    "6f THE CONTROL: the same app with its shell's door test edited to always open (" + edited + " place edited), handed the switch"
    + " and no door, DOES write " + PORT_FILE + " (port " + openRun.port + "), so 6d's empty folder is the closure and not a"
    + " reading that could not see the file");
  pristine();
  });
  await step("[6/7] a script planted in the packaged artefact", async () => {
  phase("[6/7] a script planted in the packaged artefact");
  const plant = w => {
    const f = path.join(w, "engine", "etiuda.html");
    const html = fs.readFileSync(f, "utf8");
    if (!/<\/script>\s*$/.test(html)) throw new Error("the engine does not end on a script tag; the plant needs a new anchor");
    fs.writeFileSync(f, html + "<script>" + PLANT + "</script>\n", "utf8");
  };
  await variant(plant);
  const plantedInAsar = asar.extractFile(ASAR, "engine/etiuda.html").toString("utf8");
  s = await launch(newUserData("plant1"));
  /* The refusals are counted from this reload on. Whether the first load's refusal reached the listener depends on how
     soon the leg connected, which changed when the window legs moved to E.connectShell (engine fold 19): the count read 2,
     one per load. */
  const inlineBefore = s.inline().length;
  await s.p.reload({ waitUntil: "load" });
  await sleep(3000);
  const planted = await s.p.evaluate(SEEN);
  const plantTail = "<script>" + PLANT + "</script>";
  check(plantedInAsar.trim().slice(-plantTail.length) === plantTail && planted.booted && !planted.planted,
    "6a a script edited into engine/etiuda.html INSIDE the asar does not run: the artefact the app"
    + " opened ends on the plant (read back out of the asar, " + plantedInAsar.length
    + " characters, tail " + JSON.stringify(plantedInAsar.trim().slice(-plantTail.length)) + "), the"
    + " engine still boots (" + planted.booted + ") and window.__planted is "
    + (planted.planted ? "SET" : "undefined"));
  const reloadRefused = s.inline().slice(inlineBefore);
  check(reloadRefused.length === 1 && reloadRefused.some(t => t.indexOf(PLANT_HASH) > -1)
        && s.inline().every(t => t.indexOf(PLANT_HASH) > -1),
    "6b and Chromium refused exactly that one inline script on the reload, quoting the hash this file computed"
    + " for the plant itself, and refused nothing else on any load: " + reloadRefused.length + " refusal(s) on the reload, "
    + s.inline().length + " in all");
  await s.stop();

  await variant(w => {
    plant(w);
    const d = pinOf(w);
    d.hashes.push("'" + PLANT_HASH + "'");
    putPin(w, d);
  });
  s = await launch(newUserData("plant2"));
  const allowed = await s.p.evaluate(SEEN);
  check(allowed.booted && allowed.planted,
    "6C control: the same plant with the pin extended to name its hash DOES run (window.__planted "
    + (allowed.planted ? "SET" : "undefined") + "), so 6a is the policy refusing it and not a plant that never arrived");
  await s.stop();
  pristine();
  });
  reachedEnd = true;
})().catch(e => {
  console.error("  FAIL " + String(e && e.stack || e));
  fails++;
}).finally(() => {
  phase("[7/7] what the run left behind");
  for (const pid of Array.from(live)) killPid(pid);
  const left = labProcesses();
  check(left === 0, "no process of the lab is left running: " + left);
  if (KEEP) {
    note("--keep: the lab stands at " + LAB);
  } else {
    try { fs.rmSync(LAB, { recursive: true, force: true }); } catch (x) { /* named below */ }
    check(!fs.existsSync(LAB), "the lab is gone: " + LAB);
  }
  /* Board 531: the phases are this file's declaration and they are checked before the tally, so
     a run that stopped inside one is a FAIL with a sentence rather than a short log. */
  const missed = PHASE_MAJORS.filter(p => !phasesSeen.has(p));
  /* Board item 628: what of the block this run actually used, said rather than assumed. A run
     that reaches the end of its block is the signal to widen the row in tests/engine.js, and the
     overlap check there is what stops a widened row landing on its neighbour. */
  const BLOCK = E.PORT_BLOCKS["shell-smoke"].size;
  note("debugging ports " + PORT_BASE + " to " + port + " of the block " + PORT_BASE + "-"
    + (PORT_BASE + BLOCK - 1) + ", " + (port - PORT_BASE + 1) + " of " + BLOCK + " used"); 
  check(missed.length === 0, "every phase of the run started: " + phasesSeen.size + " of "
    + PHASE_MAJORS.length + " majors"
    + (missed.length ? ", MISSING " + missed.join(", ") + " - the tally below is not a verdict"
                     : " (" + PHASE_MAJORS.join(", ") + ")"));
  /* Since a phase now survives its own throw, "every phase started" no longer says the phases
     RAN: nine could start and nine could die on their first line. So the other side of it is
     declared here, where it runs whatever happened above, and the count below says how many
     checks the throws took with them. */
  check(phasesThrew === 0, phasesThrew === 0
    ? "no phase ended in an exception"
    : phasesThrew + " phase(s) ended in an exception and the checks after the throw in each did "
      + "not run: " + threwIn.join(", "));

  /* THE GATE'S OWN COUNTS, board item 630. The other four Electron gates declare theirs and this
     one, the longest run in the tree at some ten minutes, did not: the record read it as `ok` and
     `fail` lines alone, which are derived from what it happened to print and say nothing about
     whether the run WAS the suite. The three numbers that answer that are here - what ran, what
     is declared, and how many of the nine majors were reached - so a shortened run is legible in
     the record as numbers rather than by reading the log.
       `expected=-1` is a --keep run, which declares nothing because its lab removal never runs:
     minus one rather than a missing key, because a key that comes and goes is a count that falls
     to zero without saying so, and rather than 0, which is a number of checks a run could have.
       `ports` is what of the 80-port block this run used, the signal 628 asked for; `phases` is
     the floor the phase labels give, and `phasesMissed` the same reading from the other side.
     Before the tally and before the verdict lines, which tools/gate-run.mjs reads as the last
     word. */
  const declared = EXPECTED === null ? null : EXPECTED - notRun.length;
  console.log("#counts checks=" + checks + " failed=" + fails
    + " expected=" + (declared === null ? -1 : declared)
    + " phases=" + phasesSeen.size + " phasesMissed=" + missed.length
    + " phasesThrew=" + phasesThrew
    + " ports=" + (port - PORT_BASE + 1)
    + " notRun=" + notRun.length);
  console.log("\n" + (reachedEnd ? "" : "  INCOMPLETE - ") + checks + " check(s), " + fails
    + " failed, " + Math.round((Date.now() - t0) / 1000) + "s");
  const v = E.suiteVerdict({ checks, fails, expected: declared,
                             reachedEnd: reachedEnd && missed.length === 0 });
  LW.notRunVerdictLines(notRun).forEach(l => v.lines.push(l));
  v.lines.forEach(l => console.log("  " + l));
  process.exit(v.exit);
});
