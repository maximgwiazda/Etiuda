/* The picker over a real window: what tests/pick.mjs cannot prove in node, driven in Electron.
 *
 *   node tests/pick-desk.js
 *
 * gate-node-arm: --guards
 *
 * WHAT IT PROVES. That Windows itself holds the combination (a second program asking for it is
 * refused, which a keyboard hook would not cause), that the hotkey pressed over another program's
 * window opens the picker focused, that Enter puts on the clipboard what the desk's own page puts
 * there for the same text, that the focus goes back to that other window and a Ctrl+V there
 * pastes the reply, and that Escape, a second press and a repeat do what they say.
 * A message on the clipboard draws no strip, because the clipboard is not read; words selected in
 * another window draw it, which this file's form cannot yet hold (m is NOT RUN until it can).
 *
 * WHAT IT COSTS. It TAKES THE FOREGROUND AND SENDS REAL KEYS for about twenty seconds, so it is
 * run by hand with nobody at the keyboard, never in a chain: tests/engine-selftest.js names it
 * among the files that are not gates. The "chat" is a window of a PowerShell form of this file's
 * own, placed at 200,200; the desk's window is off screen; the picker opens by the pointer.
 *
 * GUARDS. node tests/pick-desk.js --guards proves the idle, touch, focus and clipboard guards
 * on lab stand-ins and opens nothing. The window run refuses unless the desk has been still
 * for five minutes, stops if it is touched, and puts the clipboard back.
 *
 * NO CONTENT. The catalog is invented here. The clipboard is read by the form, compared, and never
 * printed beyond its length.
 *
 * Exit code is the number of failed checks, capped at 63, 78 where the run produced no verdict.
 */
"use strict";
const puppeteer = require("puppeteer-core");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawn, spawnSync } = require("node:child_process");
const E = require("./engine.js");
const { openShellSeat, stubShellBrowser } = require("./seat-shell.mjs");
const sleep = ms => new Promise(r => setTimeout(r, ms));

if (process.platform !== "win32") E.refuse("tests/pick-desk.js drives Windows' own hotkey and focus, so it runs on Windows only");

const deskInput = require("../tools/desk-input.js");
if (process.argv.includes("--guards") || process.argv.includes("--idle-check") || process.argv.includes("--guards-before")) {
  deskInput.main(process.argv).then(code => {
    process.exit(code);
  }).catch(e => {
    console.log("  FAIL " + String(e && e.message || e).split("\n")[0]);
    process.exit(1);
  });
} else {
  runPickDesk();
}

function runPickDesk() {
E.windowWall("tests/pick-desk.js");
const EXPECTED = 13;
let checks = 0, fails = 0, reachedEnd = false, child = null, form = null, b = null, fgWatch = null, seat = null;
const check = (ok, what) => { checks++; console.log((ok ? "  ok   " : "  FAIL ") + what); if (!ok) fails++; };
const LAB = fs.mkdtempSync(path.join(os.tmpdir(), "etiuda-pick-desk-"));
const FG_LOG = path.join(LAB, "fg-log.txt");

function electronExe() {
  const dir = path.join(E.ROOT, "node_modules", "electron");
  return path.join(dir, "dist", fs.readFileSync(path.join(dir, "path.txt"), "utf8").trim());
}

/* The chat form is the shared helper. The same script is the lab stand-in under --guards. */
let formN = 0;
/* The process in front at the watcher's last second, for a stop's own line. */
function inFront() {
  try {
    const last = fs.readFileSync(FG_LOG, "utf8").replace(/^﻿/, "").split(/\r?\n/).filter(Boolean).pop() || "";
    const r = last.trim().split(" ");
    return r.length >= 4 ? "in front: " + r[3] + " (pid " + r[2] + ", " + r[0] + ")" : "in front: not yet logged";
  } catch (x) { return "in front: the log could not be read"; }
}
async function ask(cmd) {
  const n = formN++;
  fs.writeFileSync(path.join(LAB, "cmd-" + n + ".txt"), cmd, "utf8");
  const ans = path.join(LAB, "ans-" + n + ".txt");
  for (let i = 0; i < 600; i++) {
    await sleep(50);
    if (fs.existsSync(ans)) {
      await sleep(20);
      const got = fs.readFileSync(ans, "utf8").replace(/^\uFEFF/, "").trim();
      if (got === "touched") throw new Error(deskInput.STOP_NOTE + ", " + inFront());
      if (got === "notfg") throw new Error(deskInput.NOTFG_NOTE + ", " + inFront());
      if (got === "nopick") throw new Error(deskInput.NOPICK_NOTE);
      if (got === "foreign") throw new Error(deskInput.FOREIGN_NOTE);
      return got;
    }
  }
  throw new Error("the chat form did not answer " + JSON.stringify(cmd));
}
const b64 = s => Buffer.from(String(s || ""), "base64").toString("utf8");
const until = async (fn, ms) => { const t0 = Date.now(); while (Date.now() - t0 < (ms || 30000)) { if (await fn()) return true; await sleep(100); } return false; };

/* ---- the app: the shell and the built engine in a throwaway, one invented catalog ----------- */
function buildApp() {
  const dir = path.join(LAB, "app");
  for (const d of ["shell", "engine", "userdata", "catalogs", "documents"]) fs.mkdirSync(path.join(dir, d), { recursive: true });
  E.copyShellApp(dir); /* the release's shell, as tools/release.mjs lists it */
  /* The desk is seated before the leg aims at it (tests/seat-shell.mjs), so its one browser call becomes a line on stdout. */
  if (stubShellBrowser(dir) !== 1) throw new Error("the shell's browser call could not be stubbed once, so a seat's press could reach this machine's browser");
  E.ensureOutputs(); /* the outputs are this source's first (tests/engine.js ensureOutputs) */
  for (const f of ["etiuda.html", "etiuda.csp.json"]) fs.copyFileSync(path.join(E.ROOT, "engine", f), path.join(dir, "engine", f));
  fs.writeFileSync(path.join(dir, "package.json"), JSON.stringify({ name: "etiuda-pick-probe", version: "0.0.0", main: "shell/main.js" }), "utf8");
  fs.writeFileSync(path.join(dir, "catalogs", "lamps.ec"), JSON.stringify({ format: 2, kind: "etiuda-catalog", id: "lamp-shop", rev: 1,
    name: "Lamp Shop", date: "2026-01-09", langs: [{ code: "en", label: "EN" }],
    tags: [{ id: "t-ord", kind: "shelf", label: { en: "Orders" } },
           { id: "t-wick", kind: "request", topic: { en: "lantern" }, clause: { en: "trimming a wick" }, action: { en: "trimmed" } }],
    cards: [{ id: "c-lamp", shelf: "t-ord", bodyShape: "plain", title: { en: "Lamp delivery" },
              body: { en: "{GREET},\nYour lamp leaves the workshop on Monday.\nKind regards,\n{AGENT}" } },
            { id: "c-brass", shelf: "t-ord", bodyShape: "plain", title: { en: "Care of brass" }, body: { en: "Brass wants a dry cloth." } }] }), "utf8");
  const UD = path.join(dir, "userdata");
  E.pinCatalogFolder(UD, path.join(dir, "catalogs"));
  const file = path.join(UD, "desk.json");
  const d = JSON.parse(fs.readFileSync(file, "utf8"));
  Object.assign(d.keys, { eTourDone_v3: "1", eTourInvite_v3: "1", eFirstSigninSeen: "1", eAgent: "Kate", eNameAsked: "1" });
  fs.writeFileSync(file, JSON.stringify(d), "utf8");
  return { dir, UD, docs: path.join(dir, "documents") };
}

/* The picker's page is the data: page holding the box; the word after a pick is a data: page of its own. */
const pickerPage = async () => (await b.pages()).find(p => /^data:text\/html/.test(p.url()) && /id%3D%22q%22/.test(p.url())) || null;

/* AN INSTALLED DESK HOLDS THE HOTKEY. A desk in daily use, under Program Files or the per-user Programs folder, registers
   Ctrl+Shift+Space first: the press opens its picker, the front goes to it, and every check from d on reads that and not
   this run. So the run refuses while one is up, and names it. It is the person's own, never this leg's to stop. Where the
   machine cannot be asked the run refuses too, as unknown is not none. */
function installedDesks() {
  const r = spawnSync("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command",
    "@(Get-CimInstance Win32_Process | Where-Object { $_.Name -like 'etiuda*.exe' } | ForEach-Object { [pscustomobject]@{ pid = $_.ProcessId; path = $_.ExecutablePath } }) | ConvertTo-Json -Compress"],
    { encoding: "utf8", timeout: 60000, windowsHide: true });
  if (r.error || r.status !== 0) return { asked: false, why: String(r.error ? r.error.message : (r.stderr || "exit " + r.status)).trim() };
  let all;
  try { all = JSON.parse(String(r.stdout || "").trim() || "[]"); } catch (e) { return { asked: false, why: "unreadable answer" }; }
  const under = [process.env.ProgramFiles, process.env.ProgramW6432, process.env["ProgramFiles(x86)"],
    process.env.LOCALAPPDATA && path.join(process.env.LOCALAPPDATA, "Programs")].filter(Boolean).map(p => path.resolve(p).toLowerCase() + path.sep);
  /* The desk only: Studio holds no hotkey. One line per installed copy, however many of its processes run. */
  const seen = new Map();
  for (const x of [].concat(all)) {
    if (!x || !x.path || /studio/i.test(path.basename(x.path))) continue;
    if (under.some(u => path.resolve(x.path).toLowerCase().startsWith(u)) && !seen.has(x.path)) seen.set(x.path, x);
  }
  return { asked: true, desks: [...seen.values()] };
}

(async () => {
  const installed = installedDesks();
  if (!installed.asked) E.refuse("tests/pick-desk.js could not ask Windows whether an installed desk is running (" + installed.why + "), and one would hold Ctrl+Shift+Space");
  if (installed.desks.length) E.refuse("tests/pick-desk.js presses Ctrl+Shift+Space, which an installed desk holds while it runs: "
    + installed.desks.map(d => d.path + " (pid " + d.pid + ")").join(", "), "close the installed desk, then run the leg again");
  /* A GITHUB-HOSTED RUNNER HAS NO PERSON AT IT: the idle wait guards someone's own desk, so it is held everywhere but on a
     machine GitHub itself provides and discards (RUNNER_ENVIRONMENT "github-hosted"; a self-hosted runner keeps it). */
  const hostedRunner = deskInput.hostedRunner(process.env);
  if (hostedRunner) console.log("       a GitHub-hosted runner, with no person at it: the desk-idle wait is not held");
  const block = hostedRunner ? null : deskInput.idleBlock(await deskInput.readIdleMinutes());
  if (block) { block.lines.forEach(l => console.log(l)); return; }
  const PORT = E.portBlock("pick-desk");
  const LEASED = E.takeLeases(["ports:" + PORT, "desk:foreground"], 10, "tests/pick-desk.js");
  console.log("       debugging port " + PORT + "; leases: " + LEASED.said);
  const app = buildApp();
  /* The foreground's owner, once a second, read only, from here to the end, so a stop names what held the front. */
  fs.writeFileSync(path.join(LAB, "fg-watch.ps1"), deskInput.fgWatchScript(), "utf8");
  fgWatch = spawn("powershell.exe", ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", path.join(LAB, "fg-watch.ps1"),
    "-Out", FG_LOG, "-Stop", path.join(LAB, "fg-stop")], { stdio: "ignore", windowsHide: true });
  /* An unseated desk holds every offer behind the first sign-in door, so the desk is seated first. */
  seat = await openShellSeat({ dir: path.join(LAB, "signin-lab") });
  child = E.shellLaunch("tests/pick-desk.js", electronExe(), [app.dir, "--remote-debugging-port=" + PORT, "--user-data-dir=" + app.UD],
    { stdio: ["ignore", "pipe", "pipe"], env: E.offscreenEnv(Object.assign({ ETIUDA_TEST_DOCUMENTS: app.docs }, seat.env)) });
  const said = [];
  child.stdout.on("data", d => { said.push(String(d).trim()); seat.hear(String(d)); });
  child.stderr.on("data", d => { said.push(String(d).trim()); seat.hear(String(d)); });
  b = await E.connectShell({ port: PORT, child, said });
  let desk = (await b.pages())[0];
  await require("./launch-wait.js").waitLaunchGone(desk, { who: "tests/pick-desk.js", ready: "typeof window.E_VERSION === \"string\"" });
  await seat.seat(desk);
  await sleep(2500);
  await desk.evaluate(() => { const y = document.querySelector("#ecYes"); if (y) y.click(); });
  await sleep(3000);
  desk = (await b.pages()).find(p => /etiuda\.html/.test(p.url()));
  const first = await desk.evaluate(() => {
    const o = JSON.parse(JSON.stringify(answerPick("open", "{}")));
    const r = o.rows[0], m = findCard(r.id), l = cardLang(m);
    return { id: r.id, n: o.rows.length, text: fill(parts(m, l)[r.vi], m, 0, l) };
  });
  check(first.n === 2 && /Kate$/.test(first.text), "a the desk's page answers the picker with the catalog's two rows, the first signed ("
    + first.n + " rows, " + first.text.length + " characters)");

  fs.writeFileSync(path.join(LAB, "form.ps1"), deskInput.helperScript(), "utf8");
  /* -WindowStyle Hidden hides the helper's own console, which on a runner took the front back from the chat window after
     Enter (e); the chat form shows itself, so it is not hidden. */
  form = spawn("powershell.exe", ["-NoProfile", "-WindowStyle", "Hidden", "-STA", "-ExecutionPolicy", "Bypass", "-File", path.join(LAB, "form.ps1"), "-Dir", LAB],
    { stdio: "ignore", windowsHide: false });
  check(await until(async () => (await ask("fg")) === "True", 30000), "b the chat window stands in front with its text box focused");
  /* The desk's process: a key for the picker (pkeys) is sent while the picker, a window of it, is in front; keys stays the chat's alone. */
  if ((await ask("pickpid " + child.pid)) !== "ok") throw new Error("the chat form did not take the desk's process id");

  /* MOD_CONTROL 2 | MOD_SHIFT 4 = 6, VK_SPACE 0x20; the control is F24 with every modifier, which nobody holds. */
  const second = await ask("hold 1 6 32"), control = await ask("hold 2 7 135");
  await ask("free 2");
  check(second === "False" && control === "True",
    "c Windows refuses Ctrl+Shift+Space to a second program while Etiuda holds it, and grants that program a free one: "
    + second + ", " + control);

  await ask("keys ctrl+shift+space");
  let pp = null, pageUp = false, focused = false, boxId = "";
  const up = await until(async () => {
    pp = await pickerPage();
    pageUp = !!pp;
    if (!pp) return false;
    const st = await pp.evaluate(() => ({ focus: document.hasFocus(), id: document.activeElement ? document.activeElement.id : "" }));
    focused = !!st.focus;
    boxId = st.id || "";
    return focused && boxId === "q";
  });
  const chatBehind = (await ask("fg")) === "False";
  check(up && chatBehind, "d the hotkey over the chat opens the picker with its search box focused"
    + " (page " + pageUp + ", focus " + focused + ", box " + JSON.stringify(boxId) + ", chat behind " + chatBehind + ")");

  await ask("pkeys enter");
  const back = await until(async () => (await ask("fg")) === "True");
  const clip1 = b64(await ask("clip"));
  check(back, "e Enter hands the focus back to the chat window");
  await ask("clear");
  await ask("keys ctrl+v");
  await sleep(300);
  const pasted = b64(await ask("text"));
  check(pasted.replace(/\r\n/g, "\n") === first.text && clip1 === pasted,
    "f and Ctrl+V there pastes the reply the desk's own route makes (" + pasted.length + " characters pasted)");

  /* g: THE DESK'S OWN PAGE WRITES THE SAME TEXT, and the bytes must be the picker's (board 818). Until 2026-09-29 the
     write was asked of the picker's page, a data: document with no secure context and so no navigator.clipboard: g
     could never run, and a NOT RUN was counted towards the declared total. The desk's page is a file: document and
     secure; it is off screen and unfocused, and Chromium writes only from a focused document, so focus is emulated
     over CDP for the one write and put back. A sentinel goes on first, so a write that did nothing cannot read as
     clip1 left over from e. The line ends are counted: a write that kept bare line feeds would differ from the
     picker's CRLF even where the text reads the same. */
  const SENT_G = "pick-desk g sentinel " + process.pid;
  await ask("setclip " + Buffer.from(SENT_G, "utf8").toString("base64"));
  const gArmed = b64(await ask("clip")) === SENT_G;
  let deskClip = "not asked";
  const cdp = await desk.createCDPSession();
  try {
    await cdp.send("Emulation.setFocusEmulationEnabled", { enabled: true });
    deskClip = await desk.evaluate(t => (navigator.clipboard && window.isSecureContext)
      ? navigator.clipboard.writeText(t).then(() => "ok", e => "refused " + e.name) : "none", first.text);
  } finally {
    await cdp.send("Emulation.setFocusEmulationEnabled", { enabled: false }).catch(() => {});
    await cdp.detach().catch(() => {});
  }
  const viaDesk = b64(await ask("clip"));
  const ends = s => ({ n: s.length, crlf: (s.match(/\r\n/g) || []).length, lf: (s.match(/(^|[^\r])\n/g) || []).length });
  const eD = ends(viaDesk), eP = ends(clip1), feeds = (first.text.match(/\n/g) || []).length;
  check(gArmed && deskClip === "ok" && viaDesk !== SENT_G && viaDesk === clip1 && feeds > 0 && eD.crlf === feeds && eD.lf === 0,
    "g the desk's own page writing the same text leaves the same bytes as the picker's, Windows' pair at every line end ("
    + (gArmed ? "sentinel read back" : "SENTINEL NOT PLACED") + ", the desk's write " + deskClip
    + (viaDesk === SENT_G ? ", the sentinel still there" : "") + "; desk " + eD.n + " chars, CRLF " + eD.crlf + ", bare LF " + eD.lf
    + "; picker " + eP.n + " chars, CRLF " + eP.crlf + ", bare LF " + eP.lf + "; " + feeds + " line feed(s) in the source; identical " + (viaDesk === clip1) + ")");

  await ask("keys ctrl+shift+space");
  await until(async () => { pp = await pickerPage(); return !!pp && await pp.evaluate(() => document.hasFocus()); });
  await ask("pkeys escape");
  check(await until(async () => (await ask("fg")) === "True"), "h Escape closes the picker and the chat has the focus again");

  await ask("keys ctrl+shift+space");
  await until(async () => { pp = await pickerPage(); return !!pp && await pp.evaluate(() => document.hasFocus()); });
  await ask("pkeys ctrl+shift+space");
  check(await until(async () => (await ask("fg")) === "True"), "i a second press closes it the same way");

  /* j: AT REST THE REPLY COPIED LAST LEADS, AND THE ROW AFTER IT IS MARKED (shell/picker-host.cjs), so open-then-Enter never
     pastes the same reply twice; Ctrl+0 is the one press that copies the reply copied last. The clipboard still holds clip1 from
     e, so a Ctrl+0 that copied nothing would pass: a sentinel goes on first, written by the chat's own program, and is read back. */
  const SENTINEL = "pick-desk sentinel " + process.pid;
  await ask("setclip " + Buffer.from(SENTINEL, "utf8").toString("base64"));
  const armed = b64(await ask("clip")) === SENTINEL;
  await ask("keys ctrl+shift+space");
  const jUp = await until(async () => { pp = await pickerPage(); return !!pp && await pp.evaluate(() => document.hasFocus()); });
  const jSaw = await pp.evaluate(() => ({ box: (document.getElementById("q") || {}).value || "",
    rows: Array.from(document.querySelectorAll("#rows li")).map(li => ({ on: li.classList.contains("on"), t: (li.querySelector(".t") || {}).textContent || "" })) }));
  const lead = jSaw.rows.length ? jSaw.rows[0].t : "", markedAt = jSaw.rows.findIndex(r => r.on);
  await ask("pkeys ctrl+0");
  await until(async () => (await ask("fg")) === "True");
  const again = b64(await ask("clip"));
  check(armed && jUp && lead === "Lamp delivery" && markedAt === 1 && again === clip1,
    "j reopened, the reply copied last leads and the row after it is marked, and Ctrl+0 copies the reply copied last over a sentinel ("
    + (armed ? "sentinel read back" : "SENTINEL NOT PLACED") + ", " + (again === SENTINEL ? "the sentinel still there" : again.length + " characters after")
    + "; picker up " + jUp + ", rows " + JSON.stringify(jSaw.rows.map(r => (r.on ? "*" : "") + r.t)) + ", box " + JSON.stringify(jSaw.box)
    + ", copied " + JSON.stringify(again.slice(0, 40)) + ")");

  const heldByForm = await ask("hold 3 6 120");
  const refused = await desk.evaluate(() => window.E_HOST.setHotkey("Control+Shift+F9"));
  await ask("free 3");
  check(heldByForm === "True" && refused && refused.ok === false && refused.why === "taken",
    "k Settings is told when Windows refuses a combination another program holds: " + JSON.stringify(refused));

  /* The open key, with a code and then with a message on the clipboard. Neither draws a strip: the clipboard is not read,
     and nothing is selected in the form. */
  const rowTexts = async () => pp.evaluate(() => [...document.querySelectorAll("#rows li")].map(li => li.textContent));
  await ask("setclip " + Buffer.from("X7K2P9", "utf8").toString("base64"));
  await ask("keys ctrl+shift+space");
  const codeOpen = await until(async () => {
    pp = await pickerPage();
    return !!pp && await pp.evaluate(() => document.hasFocus() && !document.getElementById("sg"));
  });
  const baseline = codeOpen ? await rowTexts() : [];
  await ask("pkeys escape");
  await until(async () => (await ask("fg")) === "True");
  const MSG = "Please mend lantern today";
  await ask("setclip " + Buffer.from(MSG, "utf8").toString("base64"));
  await ask("keys ctrl+shift+space");
  const msgOpen = await until(async () => {
    pp = await pickerPage();
    return !!pp && await pp.evaluate(() => document.hasFocus() && !document.getElementById("sg"));
  });
  const withoutStrip = msgOpen ? await rowTexts() : [];
  check(codeOpen && baseline.length > 0 && msgOpen && JSON.stringify(withoutStrip) === JSON.stringify(baseline),
    "l a booking code and a message on the clipboard each leave no strip and the same rows, the clipboard unread: code "
    + codeOpen + " (" + baseline.length + " row(s)), message " + msgOpen + ", rows unchanged "
    + (JSON.stringify(withoutStrip) === JSON.stringify(baseline)) + ")");
  console.log("  NOT RUN  m a click on the suggestion picks that intent as a hand pick does: a strip needs words selected in the form, which it cannot yet hold");

  await ask("pkeys escape");
  await until(async () => (await ask("fg")) === "True");
  await ask("setclip " + Buffer.from("X7K2P9", "utf8").toString("base64"));
  await ask("keys ctrl+shift+space");
  const againCode = await until(async () => {
    pp = await pickerPage();
    return !!pp && await pp.evaluate(() => document.hasFocus() && !document.getElementById("sg"));
  });
  const againRows = againCode ? await rowTexts() : [];
  check(againCode && JSON.stringify(againRows) === JSON.stringify(baseline),
    "n the same code again leaves the picker as it was: " + againRows.length + " row(s), unchanged "
    + (JSON.stringify(againRows) === JSON.stringify(baseline)));

  reachedEnd = true;
})().catch(e => {
  fails++;
  console.log("  FAIL " + String(e && e.message || e).split("\n")[0]);
}).finally(async () => {
  try { if (form && !form.killed) await ask("close").catch(() => {}); } catch (x) { /* gone */ }
  try { if (b) b.disconnect(); } catch (x) { /* gone */ }
  if (child) E.killTree(child.pid);
  if (form) E.killTree(form.pid);
  if (seat) seat.close();
  /* The foreground's owners, by process and seconds held, before the lab goes (read only, no window text). */
  try { fs.writeFileSync(path.join(LAB, "fg-stop"), ""); } catch (x) { /* the lab is gone */ }
  if (fgWatch) E.killTree(fgWatch.pid);
  try {
    const rows = fs.readFileSync(FG_LOG, "utf8").replace(/^﻿/, "").split(/\r?\n/).filter(Boolean).map(l => l.trim().split(" "));
    const held = {};
    for (const r of rows) { const k = r[3] || "?"; held[k] = held[k] || { n: 0, first: r[0], last: r[0] }; held[k].n++; held[k].last = r[0]; }
    console.log("       in front, by second: " + (Object.keys(held).map(k => k + " " + held[k].n + " s (" + held[k].first + " to "
      + held[k].last + ")").join("; ") || "nothing logged"));
  } catch (x) { console.log("       in front, by second: the log could not be read (" + String(x && x.message || x).slice(0, 80) + ")"); }
  await sleep(500);
  console.log("#counts checks=" + checks + " failed=" + fails + " expected=" + EXPECTED);
  const v = E.suiteVerdict({ checks, fails, expected: EXPECTED, reachedEnd });
  const end = deskInput.closingLines(v.lines, LAB);
  for (let i = 0; i < end.length; i++) console.log(i < v.lines.length ? "  " + end[i] : end[i]);
  try { fs.rmSync(LAB, { recursive: true, force: true }); } catch (x) { /* named below */ }
  process.exit(v.exit);
});
}
