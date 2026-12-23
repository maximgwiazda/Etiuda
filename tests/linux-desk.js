/* THE UBUNTU DESK, launched: an installed or AppImage program on a Linux display, read off the screen
 * and the process table.
 *
 *   xvfb-run -a -s "-screen 0 1280x900x24" node tests/linux-desk.js <program> [--shot <file.png>]
 *
 * with the window wall's variable (E.WINDOWS_VAR) set to today's date for that one command.
 * <program> is /opt/Etiuda Desk/etiuda after the .deb is installed, or the .AppImage itself. It is started
 * twice, each time on a lab of its own (a fresh user-data folder, and Documents moved into the lab by
 * ETIUDA_TEST_DOCUMENTS, so a first run puts the sample catalog the program ships in Documents/Etiuda
 * and nothing else is in reach), and never as root, which Chromium refuses without --no-sandbox. Then the
 * tree's own shell is started once by the tree's Electron (npm ci), on a lab of its own, for leg 9.
 * What each leg holds:
 *   1  it paints: the window, captured by xwd, holds many colours and no one colour fills it
 *   2  the first run puts the sample in Documents/Etiuda, byte for byte the tree's own
 *   3  the sandbox: no process of the launch carries --no-sandbox, and every renderer lives in a user
 *      or PID namespace the browser process does not, which is what Chromium's sandbox is
 *   3C THE CONTROL: the same program with --no-sandbox leaves its renderers in the browser's
 *      namespaces, so leg 3 can fail
 *   4  the global hotkey is registered with the display (4a), and pressing it shows the picker (4b); a packaged desk with no
 *      sign-in answers the hotkey with the sign-in door and cannot be seated, so there 4b reads NOT RUN and leg 9 holds it
 *   5  the window's class is the one the installed .desktop entry names, where there is one
 *   6  each launch's processes are killed and its lab is gone: the package's (6a), the tree's (6b)
 *   7  the desk asks nothing of the web: its net log names no http or https address (7a), and, with spelling
 *      in use, no dictionary address of any scheme (7b). Until 2026-10-06 7a held a desk whose dictionary
 *      address pointed at nothing and which so checked no spelling; it now holds one checking English and
 *      Polish from the files its package carries
 *   8  spelling from the package: the shell copies the package's two dictionaries into the profile (8a), and
 *      a misspelt English and a misspelt Polish word, typed into a field the page is given over the debugging
 *      port and right-clicked, open the shell's menu with suggestions (8b, 8c), read from its stdout under
 *      ETIUDA_TEST_CONTEXT_MENU as shell-smoke 1h reads it; the same words spelt right open it without (8D)
 *   9  the picker on a working desk: the tree's shell launched unpackaged by the tree's Electron, the one desk the sign-in lab
 *      seats (tests/seat-shell.mjs), works (9a); with the count read off this launch's own windows as the control (9b),
 *      Ctrl+Shift+Space shows one more window named Etiuda Desk and a second press takes it away (9c, 9d), and a second start with
 *      --pick, the command a shortcut of the system's own calls, does the same (9e, 9f)
 * AppArmor is not measured where the kernel does not run it, and the run says so.
 *
 * Exit code is the number of failed checks, capped at 63, or 78 where the run produced no verdict.
 */
"use strict";
const { spawnSync } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const zlib = require("node:zlib");
const E = require("./engine.js");

const WHO = "tests/linux-desk.js";
const EXPECTED = 23;
const argv = process.argv.slice(2);
const PROGRAM = argv[0] ? path.resolve(argv[0]) : "";
const SHOT = argv.indexOf("--shot") > -1 ? path.resolve(argv[argv.indexOf("--shot") + 1] || "") : "";
const sleep = ms => new Promise(r => setTimeout(r, ms));

const ELECTRON = (() => {
  const dir = path.join(E.ROOT, "node_modules", "electron");
  try { return path.join(dir, "dist", fs.readFileSync(path.join(dir, "path.txt"), "utf8").trim()); } catch { return ""; }
})();

if (process.platform !== "linux") E.refuse(WHO + " is the Linux desk's, and this is " + process.platform);
if (!ELECTRON || !fs.existsSync(ELECTRON)) E.refuse(WHO + " needs the tree's own Electron for leg 9 (npm ci): " + (ELECTRON || "no node_modules/electron/path.txt"));
if (!PROGRAM || !fs.existsSync(PROGRAM)) E.refuse(WHO + " needs the program to launch: " + (PROGRAM || "none named"));
/* A release takes no debugging switch or test variable; an AppImage carries its asar inside, so only an unpacked program is asked. */
if (require("../tools/test-door.cjs").doorIn(path.dirname(PROGRAM)) === false)
  E.refuse(WHO + " needs a package with the test door, from node tools/package-linux.mjs --test-door: " + PROGRAM);
if (!process.env.DISPLAY) E.refuse(WHO + " needs a display; run it under xvfb-run");
if (typeof process.getuid === "function" && process.getuid() === 0) E.refuse(WHO + " runs as root, where Chromium refuses its sandbox; run it as an ordinary user");
for (const tool of ["xwd", "xprop", "xdotool"])
  if (spawnSync("sh", ["-c", "command -v " + tool]).status !== 0) E.refuse(WHO + " needs " + tool + " (x11-apps, x11-utils, xdotool)");
E.windowWall(WHO);

let asserted = 0, failed = 0, notRun = 0;
function check(ok, line) {
  asserted++;
  if (ok) console.log("  ok   " + line);
  else { failed++; console.log("  FAIL " + line); }
}
const X = (cmd, args) => spawnSync(cmd, args, { encoding: "utf8" });

/* ---- the process table, from /proc ---- */
function table() {
  const rows = [];
  for (const d of fs.readdirSync("/proc")) {
    if (!/^\d+$/.test(d)) continue;
    try {
      const stat = fs.readFileSync("/proc/" + d + "/stat", "utf8");
      const parent = +stat.slice(stat.lastIndexOf(")") + 2).split(" ")[1];
      /* A zygote's child rewrites its command line as one string, so it is read as one. */
      const cmd = fs.readFileSync("/proc/" + d + "/cmdline", "utf8").split("\0").filter(Boolean).join(" ");
      const ns = k => { try { return fs.readlinkSync("/proc/" + d + "/ns/" + k); } catch { return ""; } };
      rows.push({ pid: +d, parent, cmd, user: ns("user"), pidns: ns("pid") });
    } catch { /* gone between the listing and the read */ }
  }
  return rows;
}
function treeOf(root) {
  const rows = table(), out = rows.filter(r => r.pid === root);
  for (let i = 0; i < out.length; i++) for (const r of rows) if (r.parent === out[i].pid && out.indexOf(r) < 0) out.push(r);
  return out;
}
function killAll(root) {
  const set = treeOf(root);
  for (const r of set) { try { process.kill(r.pid, "SIGKILL"); } catch { /* gone */ } }
  return set.length;
}

/* The browser process is the one with no --type, and a renderer says so. */
function roles(procs) {
  const ours = procs.filter(r => /^\S*etiuda( |$)/i.test(r.cmd));
  return { browser: ours.find(r => !/ --type=/.test(r.cmd)), renderers: ours.filter(r => / --type=renderer( |$)/.test(r.cmd)) };
}

/* ---- the screen: xwd's ZPixmap, 24 or 32 bits a pixel ---- */
function capture(wid) {
  const r = spawnSync("xwd", ["-silent", "-id", String(wid)], { maxBuffer: 64 * 1024 * 1024 });
  if (r.status !== 0) return null;
  const b = r.stdout, u = o => b.readUInt32BE(o);
  const head = u(0), w = u(16), h = u(20), bpp = u(44), line = u(48), ncolors = u(76);
  const red = u(56), green = u(60), blue = u(64);
  if (bpp !== 32 && bpp !== 24) return null;
  const at = head + ncolors * 12, px = Buffer.alloc(w * h * 3);
  const shift = m => { let s = 0; while (m && !(m & 1)) { m >>>= 1; s++; } return s; };
  const msb = u(28) === 1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const o = at + y * line + x * (bpp / 8);
    const v = bpp === 32 ? (msb ? b.readUInt32BE(o) : b.readUInt32LE(o)) : (b[o] << 16) | (b[o + 1] << 8) | b[o + 2];
    const i = (y * w + x) * 3;
    px[i] = (v & red) >>> shift(red); px[i + 1] = (v & green) >>> shift(green); px[i + 2] = (v & blue) >>> shift(blue);
  }
  return { w, h, px };
}
function colours(img) {
  const seen = new Map();
  for (let i = 0; i < img.px.length; i += 3) {
    const k = (img.px[i] << 16) | (img.px[i + 1] << 8) | img.px[i + 2];
    seen.set(k, (seen.get(k) || 0) + 1);
  }
  return { distinct: seen.size, top: Math.max(...seen.values()) / (img.w * img.h) };
}
function png(img, file) {
  const crc = buf => { let c = ~0; for (const x of buf) { c ^= x; for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1)); } return ~c >>> 0; };
  const chunk = (type, data) => { const t = Buffer.from(type), len = Buffer.alloc(4), c = Buffer.alloc(4);
    len.writeUInt32BE(data.length); c.writeUInt32BE(crc(Buffer.concat([t, data]))); return Buffer.concat([len, t, data, c]); };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(img.w, 0); ihdr.writeUInt32BE(img.h, 4); ihdr[8] = 8; ihdr[9] = 2;
  const raw = Buffer.alloc((img.w * 3 + 1) * img.h);
  for (let y = 0; y < img.h; y++) img.px.copy(raw, y * (img.w * 3 + 1) + 1, y * img.w * 3, (y + 1) * img.w * 3);
  fs.writeFileSync(file, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ihdr),
    chunk("IDAT", zlib.deflateSync(raw)), chunk("IEND", Buffer.alloc(0))]));
}

/* ---- one launch on a lab of its own ---- */
async function launch(name, extra, env) {
  const lab = fs.mkdtempSync(path.join(os.tmpdir(), "etiuda-linux-desk-" + name + "-"));
  const ud = path.join(lab, "user-data"), docs = path.join(lab, "documents"), cats = path.join(docs, "Etiuda", "catalogs"), net = path.join(lab, "net.json");
  fs.mkdirSync(docs, { recursive: true });
  const out = [];
  const child = E.shellLaunch(WHO, PROGRAM, ["--user-data-dir=" + ud, "--log-net-log=" + net].concat(extra || []),
    { stdio: ["ignore", "pipe", "pipe"], env: Object.assign({}, process.env, { ETIUDA_TEST_DOCUMENTS: docs }, env || {}) });
  child.stdout.on("data", d => out.push(String(d)));
  child.stderr.on("data", d => out.push(String(d)));
  const wid = await firstWindow(child);
  await sleep(6000);
  return { lab, ud, cats, net, child, out, wid };
}
/* The visible windows named Etiuda Desk: all of them, and those of `pid`'s process tree. */
function windows(pid) {
  const all = X("xdotool", ["search", "--onlyvisible", "--name", "^Etiuda Desk$"]).stdout.trim().split("\n").filter(Boolean);
  const tree = treeOf(pid);
  return { all, ours: all.filter(id => tree.some(r => r.pid === +X("xdotool", ["getwindowpid", id]).stdout.trim())) };
}
async function firstWindow(child) {
  let wid = "";
  for (let i = 0; i < 60 && !wid; i++) {
    await sleep(500);
    const w = windows(child.pid);
    wid = w.ours[0] || w.all[0] || "";
  }
  return wid;
}
async function devPort(ud) {
  for (let i = 0; i < 40; i++) {
    let port = "";
    try { port = fs.readFileSync(path.join(ud, "DevToolsActivePort"), "utf8").split("\n")[0].trim(); } catch { port = ""; }
    if (port) return port;
    await sleep(250);
  }
  return "";
}
/* The desk's sign-in as its page reads it, {works, door}, or null where it cannot be read. */
async function signinOf(ud) {
  const port = await devPort(ud);
  if (!port) return null;
  const b = await require("puppeteer-core").connect({ browserURL: "http://127.0.0.1:" + port, defaultViewport: null });
  try {
    const p = (await b.pages()).find(x => /etiuda\.html/.test(x.url()));
    if (!p) return null;
    await require("./launch-wait.js").waitLaunchGone(p, { who: WHO + " signinOf", ready: "typeof window.E_VERSION === \"string\"" });
    return await p.evaluate(() => {
      let v = null;
      try { v = window.E_HOST.signinState(); } catch { v = null; }
      return v ? { works: v.works === true, door: document.body.classList.contains("e-first-signin") } : null;
    });
  } finally { await b.disconnect(); }
}
/* ---- spelling: a field the page is given, typed into and right-clicked over the debugging port ----
   The menu each right-click opens is read off the shell's stdout, one line per menu, labels only. */
const MENU = /etiuda: context menu /;
async function spellingMenus(run, words) {
  const puppeteer = require("puppeteer-core");
  const port = await devPort(run.ud);
  if (!port) return { why: "no DevToolsActivePort in the lab's user-data folder" };
  const b = await puppeteer.connect({ browserURL: "http://127.0.0.1:" + port, defaultViewport: null });
  try {
    const p = (await b.pages()).find(x => /etiuda\.html/.test(x.url()));
    if (!p) return { why: "no page of etiuda.html" };
    await require("./launch-wait.js").waitLaunchGone(p, { who: "tests/linux-desk.js spellingMenus", ready: "typeof window.E_VERSION === \"string\"" });
    const cdp = await p.target().createCDPSession();
    const menus = {};
    for (const w of words) {
      const at = await p.evaluate(() => {
        let t = document.getElementById("eSpellProbe");
        if (!t) {
          t = document.createElement("textarea");
          t.id = "eSpellProbe"; t.spellcheck = true;
          t.setAttribute("style", "position:fixed;left:40px;top:40px;width:420px;height:80px;z-index:2147483647;font:20px sans-serif");
          document.body.appendChild(t);
        }
        t.value = ""; t.focus();
        const r = t.getBoundingClientRect();
        return { x: r.x + 14, y: r.y + 16 };
      });
      await cdp.send("Input.insertText", { text: w + " " });
      await sleep(1500);
      const had = run.out.join("").split("\n").filter(l => MENU.test(l)).length;
      for (const type of ["mousePressed", "mouseReleased"])
        await cdp.send("Input.dispatchMouseEvent", { type, x: at.x, y: at.y, button: "right", clickCount: 1 });
      await sleep(800);
      const lines = run.out.join("").split("\n").filter(l => MENU.test(l));
      menus[w] = lines.length > had ? JSON.parse(lines[lines.length - 1].replace(/^.*etiuda: context menu /, "")).map(i => i[0]) : null;
    }
    await cdp.detach().catch(() => {});
    return { menus };
  } finally { await b.disconnect(); }
}

function close(run) {
  const n = killAll(run.child.pid);
  const gone = E.removeLab(run.lab);
  return { n, gone };
}

/* ---- leg 9: the picker on a working desk, the tree's shell launched unpackaged, which alone the sign-in lab seats ----
   Run after the package's launches are gone, since the display grants Ctrl+Shift+Space to one program at a time. */
async function treePicker() {
  const lab = fs.mkdtempSync(path.join(os.tmpdir(), "etiuda-linux-desk-tree-"));
  const app = path.join(lab, "app"), ud = path.join(lab, "user-data"), docs = path.join(lab, "documents");
  const out = [];
  let child = null, seat = null, b = null;
  /* Without the sandbox: leg 3 holds it on the package, and the tree's Electron has no AppArmor profile, without which
     Ubuntu 24.04 refuses it a user namespace. */
  const start = (args, opts) => E.shellLaunch(WHO, ELECTRON, [app, "--user-data-dir=" + ud, "--no-sandbox"].concat(args),
    Object.assign({ env: Object.assign({}, process.env, { ETIUDA_TEST_DOCUMENTS: docs }, seat ? seat.env : {}) }, opts));
  const press = async act => { act(); await sleep(3000); return windows(child.pid); };
  try {
    for (const d of ["shell", "engine"]) fs.mkdirSync(path.join(app, d), { recursive: true });
    fs.mkdirSync(docs, { recursive: true });
    E.copyShellApp(app);
    const { openShellSeat, stubShellBrowser } = require("./seat-shell.mjs");
    if (stubShellBrowser(app) !== 1) throw new Error("the shell's browser call could not be stubbed once, so a seat's press could reach this machine's browser");
    fs.writeFileSync(path.join(app, "package.json"), JSON.stringify({ name: "etiuda-linux-desk-probe", version: "0.0.0", main: "shell/main.js" }), "utf8");
    E.ensureOutputs();
    for (const f of ["etiuda.html", "etiuda.csp.json"]) fs.copyFileSync(path.join(E.ROOT, "engine", f), path.join(app, "engine", f));
    const cats = E.pinCatalogFolder(ud, path.join(lab, "catalogs"));
    fs.copyFileSync(path.join(E.ROOT, "shell", "sample-catalog.ec"), path.join(cats, "sample-catalog.ec"));
    const deskFile = path.join(ud, "desk.json"), desk = JSON.parse(fs.readFileSync(deskFile, "utf8"));
    Object.assign(desk.keys, { eTourDone_v3: "1", eTourInvite_v3: "1", eFirstSigninSeen: "1", eAgent: "Kate", eNameAsked: "1" });
    fs.writeFileSync(deskFile, JSON.stringify(desk), "utf8");

    seat = await openShellSeat({ dir: path.join(lab, "signin-lab") });
    child = start(["--remote-debugging-port=0"], { stdio: ["ignore", "pipe", "pipe"] });
    for (const s of [child.stdout, child.stderr]) {
      let part = "";
      s.on("data", c => {
        const text = part + String(c), cut = text.lastIndexOf("\n");
        part = text.slice(cut + 1);
        if (cut > -1) { out.push(text.slice(0, cut + 1)); seat.hear(text.slice(0, cut + 1)); }
      });
    }
    const wid = await firstWindow(child);
    const port = await devPort(ud);
    if (!port) throw new Error("no DevToolsActivePort in the tree's lab; the shell said: " + out.join("").slice(-600));
    b = await require("puppeteer-core").connect({ browserURL: "http://127.0.0.1:" + port, defaultViewport: null });
    const page = (await b.pages()).find(x => /etiuda\.html/.test(x.url()));
    if (!page) throw new Error("no page of etiuda.html in the tree's desk");
    await require("./launch-wait.js").waitLaunchGone(page, { who: WHO + " treePicker", ready: "typeof window.E_VERSION === \"string\"" });
    const st = await seat.seat(page).catch(e => ({ threw: String(e && e.message || e) }));
    check(st.works === true && st.seat === "held", "9a the tree's desk, unpackaged and seated through the sign-in lab, works: "
      + JSON.stringify({ works: st.works, seat: st.seat, threw: st.threw }));
    if (st.works !== true) throw new Error("the tree's desk was not seated, so 9b to 9f cannot be judged");
    await sleep(3000);
    await page.evaluate(() => { const y = document.querySelector("#ecYes"); if (y) y.click(); }).catch(() => {});
    await sleep(4000);

    const base = windows(child.pid);
    check(!!wid && base.ours.length === 1 && base.all.length === 1 && base.ours[0] === wid,
      "9b CONTROL: before any press the count reads the desk's own window and nothing else: " + base.ours.length + " of this launch's, "
      + base.all.length + " in all, the desk's " + (wid || "none") + (base.ours[0] === wid ? "" : " not") + " among them");
    X("xdotool", ["mousemove", "300", "300"]);
    const said = (/etiuda: [^\n]*hotkey[^\n]*/.exec(out.join("")) || ["nothing said of the hotkey"])[0];
    const k1 = await press(() => X("xdotool", ["key", "ctrl+shift+space"]));
    check(k1.ours.length === 2 && k1.all.length === 2 && k1.ours.indexOf(wid) > -1,
      "9c Ctrl+Shift+Space on the seated desk shows the picker: " + k1.ours.length + " window(s) of this launch named Etiuda Desk, " + k1.all.length + " in all; " + said);
    const k2 = await press(() => X("xdotool", ["key", "ctrl+shift+space"]));
    check(k2.ours.length === 1 && k2.all.length === 1 && k2.ours[0] === wid, "9d a second press takes it away: " + k2.ours.length + " of this launch's, " + k2.all.length + " in all");

    /* A second start on the same user-data folder hands its arguments to the running desk and ends, as `etiuda --pick` does. */
    const handOver = async () => {
      const again = start(["--pick"], { stdio: "ignore" });
      const ended = await new Promise(yes => { const t = setTimeout(() => yes(false), 15000); again.on("exit", () => { clearTimeout(t); yes(true); }); });
      if (!ended) killAll(again.pid);
      await sleep(3000);
      return Object.assign(windows(child.pid), { ended });
    };
    const p1 = await handOver();
    check(p1.ended && p1.ours.length === 2 && p1.all.length === 2 && p1.ours.indexOf(wid) > -1,
      "9e a second start with --pick, the command a shortcut of the system's own calls, shows the picker: the start ended " + p1.ended
      + ", " + p1.ours.length + " window(s) of this launch named Etiuda Desk, " + p1.all.length + " in all");
    const p2 = await handOver();
    check(p2.ended && p2.ours.length === 1 && p2.all.length === 1 && p2.ours[0] === wid,
      "9f a second --pick takes it away: the start ended " + p2.ended + ", " + p2.ours.length + " of this launch's, " + p2.all.length + " in all");
  } catch (e) {
    console.log("  FAIL leg 9 stopped: " + String(e && e.message || e).split("\n")[0]);
  } finally {
    try { if (b) await b.disconnect(); } catch { /* gone */ }
    const n = child ? killAll(child.pid) : 0;
    if (seat) seat.close();
    await sleep(500);
    check(E.removeLab(lab), "6b the tree's launch's " + n + " process(es) are killed and its lab is gone");
  }
}

(async () => {
  const apparmor = fs.existsSync("/sys/kernel/security/apparmor");
  let restrict = "";
  try { restrict = fs.readFileSync("/proc/sys/kernel/apparmor_restrict_unprivileged_userns", "utf8").trim(); } catch { restrict = "absent"; }
  console.log("       program " + PROGRAM + "; AppArmor " + (apparmor ? "running" : "not running")
    + ", apparmor_restrict_unprivileged_userns " + restrict);
  if (!apparmor) console.log("  NOT RUN what the AppArmor profile allows: this kernel runs no AppArmor, so the sandbox below stands on user namespaces alone");

  const run = await launch("main", ["--remote-debugging-port=0"], { ETIUDA_TEST_CONTEXT_MENU: "1" });
  try {
    check(!!run.wid, "1a a window named Etiuda Desk is shown within 30 s: " + (run.wid || "none") + (run.wid ? "" : "; the program said: " + run.out.join("").slice(-600)));
    const img = run.wid ? capture(run.wid) : null;
    const c = img ? colours(img) : { distinct: 0, top: 1 };
    if (img && SHOT) png(img, SHOT);
    check(!!img && c.distinct >= 64 && c.top < 0.9,
      "1b it paints: " + (img ? img.w + "x" + img.h : "no capture") + ", " + c.distinct + " distinct colour(s), the most common on "
      + (100 * c.top).toFixed(1) + "% of the window, counted over every pixel of the xwd capture" + (SHOT ? "; saved " + SHOT : ""));
    const shipped = fs.readFileSync(path.join(E.ROOT, "shell", "sample-catalog.ec"));
    const inFolder = fs.existsSync(run.cats) ? fs.readdirSync(run.cats) : [];
    check(inFolder.length === 1 && fs.readFileSync(path.join(run.cats, inFolder[0])).equals(shipped),
      "2a the first run puts the sample in Documents/Etiuda, byte for byte the tree's shell/sample-catalog.ec: " + JSON.stringify(inFolder));

    const procs = treeOf(run.child.pid), { browser, renderers } = roles(procs);
    check(procs.length > 0 && !procs.some(r => / --no-sandbox( |$)/.test(r.cmd)),
      "3a no process of the launch carries --no-sandbox: " + procs.length + " process(es) read from /proc");
    const apart = r => !!browser && (r.user !== browser.user || r.pidns !== browser.pidns);
    check(!!browser && renderers.length > 0 && renderers.every(apart),
      "3b every renderer lives in a namespace the browser process does not: " + renderers.length + " renderer(s), "
      + renderers.map(r => (r.user !== (browser || {}).user ? "user" : "") + (r.pidns !== (browser || {}).pidns ? "+pid" : "") || "none").join(", "));

    const said = run.out.join("");
    check(/etiuda: the hotkey Control\+Shift\+Space is registered/.test(said),
      "4a the global hotkey is registered with the display: " + ((/etiuda: [^\n]*hotkey[^\n]*/.exec(said) || ["nothing said of it"])[0]));
    /* A desk with no working sign-in answers the hotkey with its own window, the door, and a package cannot be seated. */
    const signin = await signinOf(run.ud).catch(() => null);
    if (signin && !signin.works) {
      notRun++;
      console.log("  NOT RUN 4b not judged: a packaged desk with no sign-in shows the door (works false, door shown " + signin.door
        + "); 9c and 9e hold the picker on the tree's seated desk");
    } else {
      const before = windows(run.child.pid).all;
      X("xdotool", ["mousemove", "300", "300"]);
      X("xdotool", ["key", "ctrl+shift+space"]);
      await sleep(3000);
      const after = windows(run.child.pid).all;
      check(after.length === before.length + 1, "4b pressing it shows the picker: " + before.length + " window(s) named Etiuda Desk, then " + after.length
        + "; sign-in " + (signin ? "works" : "not read"));
    }

    const cls = run.wid ? X("xprop", ["-id", run.wid, "WM_CLASS"]).stdout.trim() : "";
    const res = (/= "([^"]*)", "([^"]*)"/.exec(cls) || [])[2] || "";
    const entry = "/usr/share/applications/etiuda.desktop";
    if (fs.existsSync(entry) && PROGRAM === "/opt/Etiuda Desk/etiuda") {
      const want = (/^StartupWMClass=(.*)$/m.exec(fs.readFileSync(entry, "utf8")) || [])[1] || "";
      check(!!want && res === want, "5a the window's class is the one " + entry + " names: " + cls + ", the entry " + JSON.stringify(want));
    } else {
      notRun++;
      console.log("  NOT RUN 5a no installed .desktop entry is this program's, so there is no class to hold it to: " + cls);
    }

    const carried = path.join(path.dirname(PROGRAM), "resources", "dictionaries"), into = path.join(run.ud, "Dictionaries");
    const NAMES = ["en-US-10-1.bdic", "pl-PL-3-0.bdic"];
    if (fs.existsSync(carried)) {
      const same = NAMES.filter(n => { try { return fs.readFileSync(path.join(into, n)).equals(fs.readFileSync(path.join(carried, n))); } catch { return false; } });
      check(same.length === 2, "8a the shell copied the package's two dictionaries into the profile byte for byte, under Chromium's casing: "
        + JSON.stringify(same) + " of " + JSON.stringify(fs.existsSync(into) ? fs.readdirSync(into) : []));
    } else {
      notRun++;
      console.log("  NOT RUN 8a no resources/dictionaries beside the program, as in an AppImage, so the copy has nothing to be held to");
    }
    const sp = await spellingMenus(run, ["teh", "dzienkujemy", "the", "dzi\u0119kujemy"]);
    const m = sp.menus || {}, plain = m.the || [];
    const offered = w => { const extra = (m[w] || []).filter(l => plain.indexOf(l) < 0); return extra.slice(0, -1); };
    check(!!m.teh && offered("teh").indexOf("the") > -1,
      "8b a right-click on the misspelt English word teh opens the shell's menu with suggestions, the among them: "
      + JSON.stringify(offered("teh")) + " in " + JSON.stringify(m.teh || sp.why || null));
    check(!!m.dzienkujemy && offered("dzienkujemy").indexOf("dzi\u0119kujemy") > -1,
      "8c a right-click on the misspelt Polish word dzienkujemy opens it with suggestions, dzi\u0119kujemy among them: "
      + JSON.stringify(offered("dzienkujemy")) + " in " + JSON.stringify(m.dzienkujemy || sp.why || null));
    check(plain.length > 0 && JSON.stringify(m["dzi\u0119kujemy"]) === JSON.stringify(plain)
      && (m.teh || []).length > plain.length && (m.dzienkujemy || []).length > plain.length,
      "8D CONTROL: the same words spelt right open the menu with the edit commands alone, so 8b and 8c can fail: "
      + JSON.stringify([plain, m["dzi\u0119kujemy"] || null]));
  } finally {
    const n = killAll(run.child.pid);
    await sleep(500);
    let log = "";
    try { log = fs.readFileSync(run.net, "utf8"); } catch { log = ""; }
    const web = [...new Set((log.match(/"url":"https?:[^"]*"/g) || []))];
    check(log.length > 0 && web.length === 0, "7a the desk asks nothing of the web, with spelling in use: " + log.length + " byte(s) of net log, "
      + web.length + " http or https address(es)" + (web.length ? ": " + web.join(", ") : ""));
    const dict = [...new Set((log.match(/"url":"[^"]*\.bdic"/g) || []))];
    check(log.length > 0 && dict.length === 0, "7b and asks for no dictionary at any address, file:// included, since the package's were"
      + " where Chromium reads them: " + dict.length + (dict.length ? ": " + dict.join(", ") : ""));
    const c = { n, gone: E.removeLab(run.lab) };
    check(c.gone, "6a the launch's " + c.n + " process(es) are killed and its lab is gone");
  }

  const ctl = await launch("control", ["--no-sandbox"]);
  try {
    const { browser, renderers } = roles(treeOf(ctl.child.pid));
    check(!!browser && renderers.length > 0 && renderers.every(r => r.user === browser.user && r.pidns === browser.pidns),
      "3C THE CONTROL: with --no-sandbox the " + renderers.length + " renderer(s) share the browser's namespaces, so 3b can fail");
  } finally { close(ctl); }

  await treePicker();

  console.log("#counts checks=" + asserted + " failed=" + failed + " notRun=" + notRun + " expected=" + EXPECTED);
  if (asserted + notRun < EXPECTED) { console.log("SUITE DID NOT COMPLETE: " + (asserted + notRun) + " of " + EXPECTED + " checks ran"); process.exit(78); }
  console.log(failed ? "  RESULT: FAIL " + failed + " of " + asserted : "  RESULT: ok " + asserted + " check(s)" + (notRun ? ", " + notRun + " NOT RUN" : ""));
  process.exit(Math.min(failed, 63));
})().catch(e => { console.log("  FAIL " + String(e && e.stack || e).split("\n").slice(0, 3).join(" | ")); process.exit(78); });
