/* THE PICKER'S COMMAND-LINE DOOR AND THE DESKTOP'S REFUSAL, in bare node: `etiuda --pick` opens the picker as the hotkey
 * does, cold and warm, and where the desktop lets no program set its own shortcuts, Settings says so with the command
 * that a shortcut of the system's own can call, instead of saying that another program holds the combination.
 *
 *   node tests/pick-door.mjs      exit code is the number of failed checks, capped at 63
 *
 * The shell's functions are cut from its code by name and run over stand-ins: pickToggle and the window counted, the
 * platform and the session type given, globalShortcut answering as told. Settings' row is the real module's HTML.
 *   pd1 warm: a second launch with --pick opens the picker through pickToggle and does not show the desk
 *   pd2 cold: a first launch with --pick opens the picker once the window has loaded
 *   pd3 --picker still opens it both ways, and an argument that only starts with --pick does not
 *   pd4 the cause: Linux under Wayland is the desktop's; Linux under X11, Windows and no session are a taken key
 *   pd5 the shell's state and answer: under Wayland a refused combination is the desktop's, under Windows it is taken, a held one neither
 *   pd6 Settings, the desktop refused: the copywriter's sentence naming the keys, then the command in mono with a Copy, in both languages
 *   pd7 Settings, a taken key: the taken-key sentence, and the command row hidden
 *   pd8 to pd10 lifting plant:pick-door, plant:hotkey-desktop and plant:hotkey-desktop-say turns pd1 and pd2, pd5 and pd6 red
 *   pd11 the command the shell hands with the state: an AppImage's own path, quoted where it holds a space, then --pick; else etiuda --pick
 *   pd12 Settings shows and copies the command the shell handed, an AppImage's quoted path included
 *   pd13 lifting plant:pick-door-appimage turns pd11 red
 */
process.removeAllListeners("warning");
process.on("warning", () => {});
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const MODS = path.join(ROOT, "src", "modules");
const DIR = pathToFileURL(MODS).href + "/";
const MOD = n => pathToFileURL(path.join(MODS, n)).href;
const { shellText, fileOf } = createRequire(import.meta.url)("./shell-code.cjs");
const PLANTS_OFF = process.env.ETIUDA_PLANTS === "off";
const EXPECTED = 13;
let asserted = 0, failed = 0, skipped = 0;
function check(ok, line) {
  asserted++;
  if (ok) console.log("  ok   " + line);
  else { failed++; console.log("  FAIL " + line); }
}
function skip(line) { skipped++; console.log("  skip " + line); }

/* A stretch of the shell's code from `head` to the brace that closes the first one after it, and through the `)` and `;`
   that end a call; "" where the code has no such head, so the legs that need it fail one by one. */
const SHELL = shellText(ROOT);
function cut(head) {
  if (SHELL.indexOf(head) < 0) return "";
  const src = fileOf(SHELL, head);
  if (src.split(head).length !== 2) throw new Error("not in the shell once: " + head);
  const at = src.indexOf(head);
  let i = src.indexOf("{", at), d = 0;
  for (; i < src.length; i++) { if (src[i] === "{") d++; else if (src[i] === "}" && --d === 0) break; }
  let end = i + 1;
  while (src[end] === ")" || src[end] === ";") end++;
  return src.slice(at, end);
}
function swapped(text, from, to) {
  if (text.split(from).length !== 2) throw new Error("plant anchor not in the text once: " + from);
  return text.replace(from, to);
}

/* ---- the door: onSecondInstance and dispatchColdStartArgs over stand-ins ---------------------------------------------- */
const DOOR = [cut("function pickFromArgv("), cut("function onSecondInstance("), cut("function dispatchColdStartArgs(")].join("\n");
const PICK_ANCHOR = 'return args.indexOf("--picker") > -1 || args.indexOf("--pick") > -1; /* plant:pick-door */';
function runDoor(text, warm, argv) {
  const seen = { picks: 0, shows: 0, sent: [] };
  const win = { isDestroyed: () => false, webContents: { send: (...a) => seen.sent.push(a) } };
  const f = new Function("handleUpdateClose", "pickToggle", "ecFromArgv", "offerFile", "theWindow", "deskWindow", "PLACED_ASIDE", "showDesk", "process",
    "let startWaiting = false;\n" + text + "\nreturn { onSecondInstance, dispatchColdStartArgs };");
  const fns = f(() => { seen.update = true; }, () => { seen.picks++; }, () => "", () => {}, win, () => win, false, () => { seen.shows++; }, { argv: [] });
  if (warm) fns.onSecondInstance(argv); else fns.dispatchColdStartArgs(win, argv);
  return seen;
}
const doorSays = text => {
  const warm = runDoor(text, true, ["/usr/bin/etiuda", "--pick"]), cold = runDoor(text, false, ["/usr/bin/etiuda", "--pick"]);
  return { warm, cold, warmOk: warm.picks === 1 && warm.shows === 0 && !warm.sent.length, coldOk: cold.picks === 1 && !cold.sent.length };
};

/* ---- the cause and the shell's answer: hotkeyRefusedBy, holdHotkey and the two handlers over stand-ins ------------------- */
const CAUSE_ANCHOR = 'return platform === "linux" && String(session || "").toLowerCase() === "wayland" ? "desktop" : "taken"; /* plant:hotkey-desktop */';
const HOST = [cut("function hotkeyRefusedBy("), cut("function hotkeyRefusal("),
  'let hotkeyHeld = "", hotkeyTaken = "", hotkeyBy = "";', cut("function holdHotkey("),
  cut('ipcMain.on("etiuda:hotkey-state"'), cut('ipcMain.handle("etiuda:hotkey-set"'), cut("function pickDoorCommand(")].join("\n");
const APPIMAGE_ANCHOR = "if (!image) return \"etiuda --pick\"; /* plant:pick-door-appimage */";
async function runHost(text, platform, session, registers, image) {
  const on = {}, handle = {};
  const ipcMain = { on: (ch, fn) => { on[ch] = fn; }, handle: (ch, fn) => { handle[ch] = fn; } };
  const globalShortcut = { register: () => registers, unregister() {}, setSuspended() {} };
  const quiet = { log() {}, error() {} };
  const f = new Function("ipcMain", "globalShortcut", "process", "console", "fromEngine", "hotkeyWanted", "pickToggle", "HOTKEY_DEFAULT",
    text + "\nreturn { hotkeyRefusedBy: typeof hotkeyRefusedBy === \"function\" ? hotkeyRefusedBy : () => \"\", holdHotkey };");
  const env = Object.assign(session == null ? {} : { XDG_SESSION_TYPE: session }, image == null ? {} : { APPIMAGE: image });
  const fns = f(ipcMain, globalShortcut, { platform, env }, quiet, () => true,
    () => "Control+Shift+Space", () => {}, "Control+Shift+Space");
  fns.holdHotkey("Control+Shift+Space");
  const ev = {};
  on["etiuda:hotkey-state"](ev);
  const set = await handle["etiuda:hotkey-set"]({}, "Control+Shift+F9");
  return { state: ev.returnValue, set, fns };
}

/* ---- Settings' row: the real module, its host stood in ------------------------------------------------------------------ */
const quiet = { contains: () => false, add() {}, remove() {}, toggle() {} };
function hostOn(host) {
  globalThis.window = { innerWidth: 1280, innerHeight: 800, addEventListener() {}, removeEventListener() {}, E_HOST: host };
  globalThis.document = { querySelector: () => null, getElementById: () => null, querySelectorAll: () => [], documentElement: { dataset: {}, classList: quiet },
    body: { classList: quiet }, addEventListener() {}, removeEventListener() {} };
  globalThis.getComputedStyle = () => ({ getPropertyValue: () => "" });
}
function hostOff() { delete globalThis.window; delete globalThis.document; delete globalThis.getComputedStyle; }
const unesc = s => String(s).replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
async function rowFor(SET, ST, lang, st) {
  ST.lsSet("eUiLang", lang);
  hostOn({ hotkeyState: () => st, setHotkey: () => Promise.resolve({ ok: true }) });
  try {
    const h = SET.settingsPageHtml("keys", "");
    /* The row's Copy pressed over a stand-in box and clipboard: what reaches the clipboard. */
    let copied = null;
    const copyBtn = { classList: { add() {}, remove() {} } };
    const box = { querySelector: s => (s === "#setHotkey" ? { addEventListener() {} } : s === "#setHotkeyCopy" ? copyBtn : null) };
    globalThis.window.isSecureContext = true;
    Object.defineProperty(globalThis, "navigator", { configurable: true, value: { clipboard: { writeText: x => { copied = x; return Promise.resolve(); } } } });
    try { SET.wireHotkeyRow(box); if (copyBtn.onclick) await copyBtn.onclick(); } finally { delete globalThis.navigator; }
    const row = (/<div class="sc-row" id="setHotkeyRow"[^>]*>[\s\S]*?<\/button><\/div><\/div><\/div>/.exec(h) || [""])[0];
    const door = /<div class="sgn-code" id="setHotkeyDoor"( hidden)?><code>([^<]*)<\/code><button type="button" class="btn sgn-copy" id="setHotkeyCopy"><span>([^<]*)<\/span>/.exec(row);
    return { note: unesc((/<small id="setHotkeyNote">([^<]*)<\/small>/.exec(row) || [])[1] || ""),
      shown: !!door && !door[1], cmd: door ? unesc(door[2]) : "", copy: door ? door[3] : "", copied };
  } finally { hostOff(); ST.lsSet("eUiLang", "en"); }
}
const DESKTOP_EN = "This desktop does not let programs set their own shortcuts, so Ctrl+Shift+Space could not be set. A shortcut can be set in the system Settings, under Keyboard, View and Customize Shortcuts, Custom Shortcuts, then Add Shortcut, with this command:";
const DESKTOP_PL = "Ten pulpit nie pozwala programom ustawiać własnych skrótów, więc nie udało się ustawić Ctrl+Shift+Space. Skrót można ustawić w Ustawieniach systemu: Klawiatura, Wyświetl i dostosuj skróty, Niestandardowe skróty, a potem Dodaj skrót, z tym poleceniem:";
const TAKEN_EN = "Another program uses this combination. Choose another.";
const DESKTOP_ST = { accel: "Control+Shift+Space", taken: true, desktop: true, def: "Control+Shift+Space", door: "etiuda --pick" };
const IMAGE = "/home/agent/Applications/Etiuda 2.AppImage", IMAGE_DOOR = "'" + IMAGE + "' --pick";
const TAKEN_ST = { accel: "Control+Shift+Space", taken: true, desktop: false, def: "Control+Shift+Space" };
const SAY_ANCHOR = "if(st.desktop) return t(";

try {
  const real = doorSays(DOOR);
  check(real.warmOk, "pd1 warm: a second launch with --pick opens the picker through pickToggle and does not show the desk " + JSON.stringify(real.warm));
  check(real.coldOk, "pd2 cold: a first launch with --pick opens the picker once the window has loaded " + JSON.stringify(real.cold));
  const pw = runDoor(DOOR, true, ["etiuda", "--picker"]), pc = runDoor(DOOR, false, ["etiuda", "--picker"]);
  const xw = runDoor(DOOR, true, ["etiuda", "--pickup"]), xc = runDoor(DOOR, false, ["etiuda", "--pickup"]);
  check(pw.picks === 1 && pc.picks === 1 && xw.picks === 0 && xc.picks === 0,
    "pd3 --picker still opens the picker warm and cold, and --pickup does not: " + [pw.picks, pc.picks, xw.picks, xc.picks].join(","));

  const H = await runHost(HOST, "linux", "wayland", false);
  const cases = [["linux", "wayland", "desktop"], ["linux", "Wayland", "desktop"], ["linux", "x11", "taken"], ["linux", "", "taken"],
    ["win32", "wayland", "taken"], ["win32", undefined, "taken"]];
  const wrong = cases.filter(c => H.fns.hotkeyRefusedBy(c[0], c[1]) !== c[2]);
  check(!wrong.length, "pd4 the cause: Linux under Wayland is the desktop's; X11, Windows and no session are a taken key" + (wrong.length ? ", wrong: " + JSON.stringify(wrong) : ""));

  const hostSays = async text => {
    if (text.indexOf(CAUSE_ANCHOR) < 0 && text.indexOf('return "taken";') < 0) return { ok: false, said: ["no cause in the shell"] };
    const w = await runHost(text, "linux", "wayland", false), x = await runHost(text, "win32", undefined, false), held = await runHost(text, "linux", "wayland", true);
    return { ok: w.state.taken && w.state.desktop && w.state.door === "etiuda --pick" && w.set.why === "desktop" && x.state.taken && !x.state.desktop && x.set.why === "taken"
      && held.state.held && !held.state.desktop && held.set.ok, said: [w.state, w.set, x.state, x.set, held.state] };
  };
  const hs = await hostSays(HOST);
  check(hs.ok, "pd5 the shell's state and answer: under Wayland a refused combination is the desktop's, under Windows it is taken, a held one neither " + JSON.stringify(hs.said));

  const ST = await import(MOD("storage.js"));
  const SET = await import(MOD("settings.js"));
  const settingsSays = async S => {
    const en = await rowFor(S, ST, "en", DESKTOP_ST), pl = await rowFor(S, ST, "pl", DESKTOP_ST);
    return { ok: en.note === DESKTOP_EN && en.shown && en.cmd === "etiuda --pick" && en.copy === "Copy" && en.copied === "etiuda --pick"
      && pl.note === DESKTOP_PL && pl.shown && pl.cmd === "etiuda --pick" && pl.copy === "Kopiuj", en, pl };
  };
  const ss = await settingsSays(SET);
  check(ss.ok, "pd6 Settings, the desktop refused: the copywriter's sentence naming the keys, then the command in mono with a Copy, in both languages " + JSON.stringify([ss.en, ss.pl]));
  const tk = await rowFor(SET, ST, "en", TAKEN_ST);
  check(tk.note === TAKEN_EN && !tk.shown && tk.cmd === "etiuda --pick", "pd7 Settings, a taken key: the taken-key sentence, and the command row hidden " + JSON.stringify(tk));

  const doorsOf = async text => {
    const out = [];
    for (const image of [IMAGE, "/opt/Etiuda.AppImage", "/home/agent/it's.AppImage", undefined]) out.push((await runHost(text, "linux", "wayland", false, image)).state.door);
    return out;
  };
  const doors = await doorsOf(HOST), wantDoors = [IMAGE_DOOR, "/opt/Etiuda.AppImage --pick", "'/home/agent/it'\\''s.AppImage' --pick", "etiuda --pick"];
  check(JSON.stringify(doors) === JSON.stringify(wantDoors),
    "pd11 the command the shell hands with the state: an AppImage's own path, quoted where it holds a space, then --pick; else etiuda --pick " + JSON.stringify(doors));
  const img = await rowFor(SET, ST, "en", Object.assign({}, DESKTOP_ST, { door: IMAGE_DOOR }));
  check(img.shown && img.cmd === IMAGE_DOOR && img.copied === IMAGE_DOOR, "pd12 Settings shows and copies the command the shell handed, an AppImage's quoted path included " + JSON.stringify(img));

  if (PLANTS_OFF) {
    skip("pd8 lifting plant:pick-door turns pd1 and pd2 red");
    skip("pd9 lifting plant:hotkey-desktop turns pd5 red");
    skip("pd10 lifting plant:hotkey-desktop-say turns pd6 red");
    skip("pd13 lifting plant:pick-door-appimage turns pd11 red");
  } else {
    const lifted = doorSays(swapped(DOOR, PICK_ANCHOR, 'return args.indexOf("--picker") > -1;'));
    check(!lifted.warmOk && !lifted.coldOk, "pd8 lifting plant:pick-door turns pd1 and pd2 red: " + [lifted.warm.picks, lifted.cold.picks].join(","));
    const liftedHost = await hostSays(swapped(HOST, CAUSE_ANCHOR, 'return "taken";'));
    check(!liftedHost.ok, "pd9 lifting plant:hotkey-desktop turns pd5 red: " + JSON.stringify(liftedHost.said[1]));
    const setText = fs.readFileSync(path.join(MODS, "settings.js"), "utf8");
    const SET2 = await import("data:text/javascript;base64," + Buffer.from(swapped(setText, SAY_ANCHOR, "if(false) return t(").replace(/from "\.\//g, 'from "' + DIR)).toString("base64"));
    const liftedSet = await settingsSays(SET2);
    check(!liftedSet.ok, "pd10 lifting plant:hotkey-desktop-say turns pd6 red: " + JSON.stringify(liftedSet.en.note));
    const liftedDoors = await doorsOf(swapped(HOST, APPIMAGE_ANCHOR, "return \"etiuda --pick\";"));
    check(JSON.stringify(liftedDoors) !== JSON.stringify(wantDoors), "pd13 lifting plant:pick-door-appimage turns pd11 red: " + JSON.stringify(liftedDoors));
  }
} catch (e) {
  failed++;
  console.log("  FAIL the run stopped: " + (e && e.stack || e));
}

const complete = asserted + skipped >= EXPECTED;
if (!complete) console.log("  FAIL only " + (asserted + skipped) + " of " + EXPECTED + " legs ran");
console.log("#counts legs=" + asserted + " expected=" + EXPECTED);
console.log((failed || !complete ? "FAIL" : "ok") + " pick door: " + (asserted - failed) + " of " + asserted + " legs green");
process.exit(Math.min(63, failed + (complete ? 0 : 1)));
