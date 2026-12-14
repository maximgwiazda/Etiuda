/* The catalog file, watched: spec 11.5, driven in the shell and read back off the screen.
 *
 *   ETIUDA_FIXTURES=<folder> node tests/catalog-watch.js
 *   node tests/catalog-watch.js   with the variable unset: the invented catalog in tests/fixtures/invented
 *
 * WHAT IT PROVES. The prototype read the catalog once, so an edited file needed the app closed
 * and started again (board item 86). The shell now watches the folders a catalog may sit in and
 * hands the text to the page, which OFFERS it through the dialog the host's hand-over and the
 * picker already end in. So the claim has two halves and each has its own check: the offer appears
 * after an edit, and the document was never reloaded while it did - a sentinel planted on the
 * page before the edit is still there when the offer is up, and it could not survive a restart.
 *
 * THE LAB is desk.js's: the real shell and the real artefact copied into a temp folder, with the
 * user-data folder inside it, so no catalog and no desk of this machine is in reach. One app
 * run throughout, because "without a restart" is the whole claim.
 *
 * THREE CONTROLS, since an offer that appears whatever happens proves nothing:
 *   the same bytes   the first fixture written over itself, byte for byte: no offer.
 *   a broken file    text that is not a catalog: no offer, and what is loaded stays loaded.
 *   the count        the cards on screen are counted before and after, against the two
 *                    fixtures' own cards.length read by this process.
 *
 * No card text is read, printed or compared: every catalog fact here is a count.
 *
 * Exit code is the number of failed checks, capped at 63 (E.exitOf), 78 where the run produced no verdict at all.
 */
"use strict";
const puppeteer = require("puppeteer-core");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const E = require("./engine.js");
const { openShellSeat, stubShellBrowser } = require("./seat-shell.mjs");
const sleep = ms => new Promise(r => setTimeout(r, ms));

/* THE PORT BLOCK AND THE LEASE, board item 628. A fixed debugging port is not a failed
   connect: two concurrent runs of tests/csp.js at 9422 were measured on 2026-09-20 reading ONE
   Electron, and the run that was there FIRST went red counting three inline refusals of two and
   four sibling refusals of two. The base comes from the table in tests/engine.js, which is
   checked for overlaps at every call, and the block is leased by its base where the run was
   given a lease command, at load, before anything is built. */
const PORT = E.portBlock("catalog-watch");
E.windowWall("tests/catalog-watch.js");
const LEASED = E.takeLeases(["ports:" + PORT], 20, "tests/catalog-watch.js");
console.log("       debugging port(s) count up from " + PORT
  + (process.env.ETIUDA_PORT_SHIFT ? " (ETIUDA_PORT_SHIFT " + process.env.ETIUDA_PORT_SHIFT + ")"
                                   : " (the port table's own number)")
  + "; leases: " + LEASED.said);
let child; let fails = 0; let checks = 0; let reachedEnd = false;
let offscreenAsked = false;
const notRun = [];
const t0 = Date.now();
const check = (ok, what) => { checks++; console.log((ok ? "  ok   " : "  FAIL ") + what); if (!ok) fails++; };
const note = what => console.log("       " + what);

function electronExe() {
  const dir = path.join(E.ROOT, "node_modules", "electron");
  return path.join(dir, "dist", fs.readFileSync(path.join(dir, "path.txt"), "utf8").trim());
}

const FIX = E.fixtures("catalogEc", "sampleEc");
const cardsIn = file => {
  const doc = JSON.parse(fs.readFileSync(file, "utf8"));
  return Array.isArray(doc.cards) ? doc.cards.length : -1;
};
const FIRST_CARDS = cardsIn(FIX.catalogEc);
const SECOND_CARDS = cardsIn(FIX.sampleEc);

function buildApp() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "etiuda-watch-"));
  fs.mkdirSync(path.join(dir, "shell"));
  fs.mkdirSync(path.join(dir, "engine"));
  fs.mkdirSync(path.join(dir, "userdata"), { recursive: true });
  E.copyShellApp(dir); /* the release's shell, as tools/release.mjs lists it */
  /* The desk is seated before the leg aims at it (tests/seat-shell.mjs), so its one browser call becomes a line on stdout. */
  if (stubShellBrowser(dir) !== 1) throw new Error("the shell's browser call could not be stubbed once, so a seat's press could reach this machine's browser");
  fs.writeFileSync(path.join(dir, "package.json"),
    JSON.stringify({ name: "etiuda-watch-probe", version: "0.0.0", main: "shell/main.js" }), "utf8");
  E.ensureOutputs(); /* the outputs are this source's first (tests/engine.js ensureOutputs) */
  fs.copyFileSync(path.join(E.ROOT, "engine", "etiuda.html"), path.join(dir, "engine", "etiuda.html"));
  /* The pin travels with the artefact or the shell serves script-src 'none' and nothing boots. */
  fs.copyFileSync(path.join(E.ROOT, "engine", "etiuda.csp.json"), path.join(dir, "engine", "etiuda.csp.json"));
  return dir;
}

const APP = buildApp();
const UD = path.join(APP, "userdata");
/* Pinned away from Documents/Etiuda, which is a real folder on a real desk: see the note at
   E.pinCatalogFolder. The watched file then sits in the folder the setting names, which is the
   first place the shell looks and the one this proves. */
const CATFOLDER = E.pinCatalogFolder(UD, path.join(APP, "catalogs"));
/* Past the first run: a first run's tour holds the catalog offer back until it ends, and this file
   is about the offer. */
{
  const deskDoc = JSON.parse(fs.readFileSync(path.join(UD, "desk.json"), "utf8"));
  Object.assign(deskDoc.keys, { eTourDone_v3: "1", eTourInvite_v3: "1", eFirstSigninSeen: "1" });
  fs.writeFileSync(path.join(UD, "desk.json"), JSON.stringify(deskDoc), "utf8");
}
const CATALOG = path.join(CATFOLDER, "etiuda-catalog.ec");

let seat = null;

async function startShell() {
  seat = await openShellSeat({ dir: path.join(APP, "signin-lab") });
  /* OFF SCREEN, board item 385: nothing in this file measures the window, so no launch of it has
     any business taking the screen. E.offscreenEnv() is the one place the flag is set. */
  child = E.shellLaunch("tests/catalog-watch.js", electronExe(),
    [APP, "--remote-debugging-port=" + PORT, "--user-data-dir=" + UD],
    { stdio: ["ignore", "pipe", "pipe"], env: E.offscreenEnv(seat.env) });
  const said = [];
  child.stdout.on("data", d => { said.push(String(d).trim()); seat.hear(String(d)); });
  child.stderr.on("data", d => { said.push(String(d).trim()); seat.hear(String(d)); });
  const b = await E.connectShell({ port: PORT, child, said });
  await require("./launch-wait.js").waitLaunchGone((await b.pages())[0], { who: "tests/catalog-watch.js startShell", ready: "typeof window.E_VERSION === \"string\"" });
  await seat.seat((await b.pages())[0]);
  await sleep(3000);
  /* Asked once, of this file's own first launch, and asked of the machine rather than of the
     variable: what the environment carried is not evidence that a window stayed off the screen.
     A helper that cannot look answers measured:false and this reddens. */
  if (!offscreenAsked) {
    offscreenAsked = true;
    /* Board items 613 and 628: off Windows the helper was never able to look, so this is a NOT
       RUN line rather than a failed check, and it is COUNTED as one - a run one check shorter
       than the same run on Windows must not read as the same green. */
    E.offscreenCheck(child.pid, "tests/catalog-watch.js", check, notRun);
  }
  return { b, said };
}

function stopShell(b) {
  try { if (b) b.disconnect(); } catch (x) {}
  E.killTree(child && child.pid);
  try { if (child) child.kill(); } catch (x) {}
  child = null;
  if (seat) { seat.close(); seat = null; }
}

/* Accepting the offer reloads the document, so the page handle is taken fresh every time
   rather than held: a stale one answers about a document that is gone. */
const SEEN = () => ({
  offer: !!document.querySelector("#ecYes"),
  cards: document.querySelectorAll("#list .card").length,
  sentinel: window.__watchSentinel || null,
});
async function seen(b) { return (await b.pages())[0].evaluate(SEEN); }
async function page(b) { return (await b.pages())[0]; }

(async () => {
  let s;
  try {
    if (FIRST_CARDS < 1 || SECOND_CARDS < 1 || FIRST_CARDS === SECOND_CARDS)
      E.refuse("the two fixtures must both hold cards and must differ in how many: "
        + FIRST_CARDS + " and " + SECOND_CARDS);

    fs.copyFileSync(FIX.catalogEc, CATALOG);
    s = await startShell();

    const boot = await seen(s.b);
    const accepted = await (await page(s.b)).evaluate(() => {
      const y = document.querySelector("#ecYes"); if (!y) return false; y.click(); return true;
    });
    await sleep(6000);
    const loaded = await seen(s.b);
    check(boot.offer && accepted && loaded.cards === FIRST_CARDS,
      "1 the first catalog is on screen the ordinary way: the offer was up (" + boot.offer
      + "), was accepted (" + accepted + "), and " + loaded.cards + " cards are in the list against the file's "
      + FIRST_CARDS);

    /* Planted AFTER the accept, which reloads: from here on it is the same document, and the
       sentinel's survival is what makes "without a restart" a measurement rather than a story. */
    await (await page(s.b)).evaluate(() => { window.__watchSentinel = "planted"; });

    /* Control A: the same bytes. An event fires and nothing may come of it. */
    fs.copyFileSync(FIX.catalogEc, CATALOG);
    await sleep(3000);
    const same = await seen(s.b);
    check(!same.offer && same.cards === FIRST_CARDS && same.sentinel === "planted",
      "2 CONTROL the same file written over itself offers nothing: offer " + same.offer
      + ", " + same.cards + " cards, sentinel " + JSON.stringify(same.sentinel));

    /* Control B: a file that is not a catalog. The shell says so and the page is not told. */
    fs.writeFileSync(CATALOG, "this is not a catalog", "utf8");
    await sleep(3000);
    const broken = await seen(s.b);
    check(!broken.offer && broken.cards === FIRST_CARDS && broken.sentinel === "planted",
      "3 CONTROL a file that does not parse offers nothing and leaves the loaded catalog alone: offer "
      + broken.offer + ", " + broken.cards + " cards");
    check(s.said.some(l => l.indexOf("did not parse as a catalog") > -1),
      "4 and the shell said which file it refused, in a line a deployment can read");

    /* The edit itself. */
    fs.copyFileSync(FIX.sampleEc, CATALOG);
    await sleep(4000);
    const offered = await seen(s.b);
    check(offered.offer,
      "5 an edit to the file reaches the running app: the offer is up " + Math.round((Date.now() - t0) / 1000)
      + " s into one app run");
    check(offered.sentinel === "planted",
      "6 and it reached THIS document, so nothing restarted: the sentinel planted before the edit is still "
      + JSON.stringify(offered.sentinel) + " and the list still holds " + offered.cards + " cards");
    check(s.said.some(l => l.indexOf("the catalog file changed") > -1),
      "7 the shell says what it did, once the payload has actually changed");

    const took = await (await page(s.b)).evaluate(() => {
      const y = document.querySelector("#ecYes"); if (!y) return false; y.click(); return true;
    });
    await sleep(6000);
    const swapped = await seen(s.b);
    check(took && swapped.cards === SECOND_CARDS,
      "8 accepting it swaps the content: " + swapped.cards + " cards against the edited file's "
      + SECOND_CARDS + ", where the first held " + FIRST_CARDS);
    check(!swapped.offer,
      "9 and the offer is gone rather than asking again about the file now loaded");

    /* LEGS 10 TO 13b ARE RETIRED. They wrote etiuda-request.ereq into the catalog folder and
       waited for stats/<desk>.estat, the request channel the shell dropped on 2026-10-15 (60d79d2b: "The request file and the
       plain stats path are no longer used"). The window legs did not start for weeks (the lab lacked tray.cjs), so nothing said
       so; at the fold-16 run 13b's control named the dead channel. The live channel, a signed stats-span.json and a sealed
       desks/<id>/stats.estat, is held by tests/stats-live.mjs and tests/shell-office.mjs. */

    reachedEnd = true;
  } catch (e) {
    console.log("  FAIL the run threw: " + String(e && e.message || e));
  } finally {
    stopShell(s && s.b);
    await sleep(500);
    try { fs.rmSync(APP, { recursive: true, force: true }); } catch (x) {}
    check(!fs.existsSync(APP), "14 the throwaway app is gone from the temp folder");
    note(checks + " checks in " + Math.round((Date.now() - t0) / 1000) + " s");
    /* Board item 628: the not-run travels with the counts, so a run that could not look at
       the screen is not read as a run that looked and was happy. */
    if (notRun.length) console.log("       NOT RUN: " + notRun.join(", "));
    console.log("#counts checks=" + checks + " failed=" + fails + " notRun=" + notRun.length);
    if (!reachedEnd) {
      console.log("  SUITE DID NOT COMPLETE");
      process.exit(E.shellStartFailed() ? 1 : 78);
    }
    console.log(fails ? "RESULT: " + fails + " of " + checks + " failed" : "RESULT: OK, " + checks + " checks");
    process.exit(E.exitOf(fails));
  }
})();
