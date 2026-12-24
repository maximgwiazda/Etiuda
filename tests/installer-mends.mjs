/* THREE INSTALLER MENDS AND ONE WARNING, held without makensis or a window: shell/installer.nsh, shell/installer/allusers-folder.nsh,
 * shell/install-files.cjs, electron-builder.js and shell/main.js, read as text, and the NSIS walks replayed line by line.
 *
 *   node tests/installer-mends.mjs        no fixtures, nothing installed or run; exit code is the number of failed checks
 *
 *   im1 AN UPDATE TAKES ONLY ITS OWN FILES. The folder goes aside whole at the swap, so everything the older copy's list does
 *       not name is moved back at once (etiudaListWalk "keep"), and a copy aside later loses only what its list names ("drop").
 *       a  keep, the older copy's own list: a person's file, folder, file inside a program folder and junction go back; the
 *          program's files stay aside; a name the new copy already holds is left aside, the new file untouched
 *       b  keep, a copy installed before the list: the newer list stands in, with resources and locales whole
 *       c  drop: only listed files and the folders they empty go, a junction is never entered, a folder left non-empty stays
 *       d  where the walks run: after the stage takes the folder's name and before anything after the swap, a leftover aside
 *          cleared by list before the swap, and nothing else removes the copy aside whole but a plain uninstall
 *       e  a folder that holds anything and is no copy of this program is refused before anything is written, with one
 *          sentence (a placeholder for the copywriter) and exit 2
 *       f  a copy installed before the list: a .dll, .exe or .pak beside the program is the program's, anything else the person's
 *   im4 AN ALL-USERS INSTALL STARTED ELEVATED leaves the per-user copy to its own uninstaller, run as that account at its next
 *       sign-in (HKCU RunOnce) with that account's ordinary rights only, silent and keeping data; nothing of that account's runs here
 *       a  the scheduled line, with /currentuser, the finish sentence (a placeholder), and nothing run by the elevated install
 *       b  the per-user uninstaller asks no administrator rights: the template requests user level for every uninstaller, and
 *          /currentuser, read after /allusers, takes the per-user branch, whose mode never calls UAC
 *   im5 A STAGE IS WHOLE FILE BY FILE, AND THE OLD COPY STAYS UNTIL THE NEW ONE HAS STARTED
 *       a  the list's writer and the verifier's model (shell/install-files.cjs) over a real temporary tree
 *       b  etiudaStageWhole replayed agrees with the model on a whole stage and on each way a stage is short
 *       c  etiudaStageEnd takes the stage back unless it is whole, then records what the installer wrote; electron-builder.js
 *          writes the list after packing and again after signing
 *       d  the desk's first start drops the copy aside by its list (setAsideDrop replayed over a folder in memory), and
 *          nothing in the installer removes it at the end of the install
 *   im7 THE ALL-USERS FOLDER WARNING resolves ".." before it trusts a Program Files prefix
 *   im8 THE CLOSE STEP SEES THE PROGRAM: customCheckAppRunning's command lines, run through cmd.exe as nsExec passes them
 *       (Windows alone, else not run)
 *       a  each tasklist line finds a program that runs (this node, for this account) and finds nothing for an image that does not
 *          (the line for another account's copy finds a service account's services.exe and never this node)
 *       b  the close line reaches taskkill itself
 *   im10 THE ACCOUNT TEST OF tools/patch-nsis.cjs FIX 5 RUNS: its whoami | findstr line, through cmd.exe as nsExec passes it,
 *       hands whoami's output to findstr (Windows alone, else not run)
 *   im9 AN UNINSTALL THAT LEAVES ITS FOLDER NEVER ENDS AS A SUCCESS: a plain uninstall whose folder outlives the removal says so,
 *       naming the folder, and stops with exit 2 before electron-builder's section removes the registration
 *   im13 THE HOSTED RUNNER'S OWN RULES, sliced out of tools/runner/installer-legs.mjs
 *       a  the uninstall's end counts only samples after the spawn and wants a window of the uninstaller first
 *       b  one pattern names the uninstaller's processes, its temporary copy Un.exe among them
 *       c  a leg named on the command line that gives no verdict turns the run red
 *       d  short-stage reads the block its refused install appended to the failure log: code 23, its product, the file left out
 *       e  a process of the uninstaller's name counts only within the stub's tree, kept by creation time across samples
 *       f  the uninstall phase counts and presses only its own windows
 *       g  a silent uninstall ends without wanting a window, once it was seen running or its stub ended 0
 *       h  the runner's call sites use the helpers above
 *       i  the small readings: the programs an event names, the watcher's clock, the log's bytes, the temp folder
 *       j  the watcher reads the stub's pid file only once it is whole
 *       k  from the Finish page on, any box of the phase's own processes fails the phase, one box enough, its text quoted
 *       l  a task run as the other account keeps its own .cmd and end file apart from every file its commands write
 *       m  elevated-loose-existing and elevated-loose-account stand in the table, run only where named, and the probe legs' verdict is red
 *          on an elevated start
 *   im15 REMOVE MY DATA TAKES THE WHOLE DATA FOLDER: un.ClearDataFolder and un.ClearDeskFolder replayed over a data folder in memory,
 *       everything gone, the relay mirror and catalog-history with it, then the folder; a survivor named in the failure log, once
 *       b  where the clearing runs: the person's own instance where another account's administrator elevated it, in place where the run
 *          was never elevated from the person's; an elevated run whose hand-off failed clears nothing and names it
 *       c  un.etiudaLeftLog run: one appended block an entry in the failure log, under its own head
 *       d  the default catalog folder, Documents\Etiuda\catalogs, by Reset's rule (planReset): only the files Reset takes, never a
 *          folder, never through a link; desks\ stays whole
 *       l  what is left there is logged and named for the last page: catalogs\ with anything in it, desks\ with a desk's own words,
 *          nothing where empty or not there; handed back from the person's instance, never over a stronger note
 *       m  the last page wraps a long path inside its label and shows an &
 *       e  --delete-app-data, the switch whole and outside quotes alone, clears as the ticked box does, and an update's or a reinstall's /KEEP_APP_DATA beside it keeps everything
 *       g  a desk file that is there and cannot be read, before findstr or after it, keeps the default catalog folder, as one naming a
 *          folder does
 *       h  a per-user uninstall clears only where the program lies under the running account's profile; otherwise it names it
 *   im16 THE UNINSTALL TAKES WHAT A RUN LEFT BESIDE THE FOLDER: un.etiudaBesideClear replayed over a stage and numbered copies aside,
 *       the program's files gone, a person's kept, before the folder's own removal
 *   im17 THE HAND-OFF NEVER DOWNGRADES: un.etiudaVersionNewer replayed over pairs of versions, the per-user copy's against the build's;
 *       only a newer one, by number part by part and a release over its own prerelease, is kept (install-plan-selftest 16v plays the rest)
 *   im18 A RUN NSIS ITSELF ENDS IS CAUGHT: a section's abort (.onInstFailed) and Cancel (etiudaUserAbort, chained into MUI's .onUserAbort)
 *       each log a code of their own, take the stage back, remove its folder where empty and leave the code as
 *       the exit code; 28 boxes as the other codes do, and Cancel, the person's own choice, boxes nowhere: neither here nor in the outer
 *       copy, whose did-not-finish box (tools/patch-nsis.cjs fix 1, applied to a copy) passes 29 by; the two codes are used nowhere else
 *   im20 EACH PICTURE IS A STILL, shown by NSIS itself: electron-builder names the sidebar and header bitmaps, and no script of ours starts a
 *       timer or loads a picture by hand
 * Each check is followed by its controls: one deciding line changed in memory, which must read red alone.
 */
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { shellText } from "./shell-code.cjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const require = createRequire(import.meta.url);
let failed = 0, asserted = 0;
function check(ok, line, detail) {
  asserted++;
  if (ok) console.log("  ok   " + line);
  else { failed++; console.log("  FAIL " + line + (detail ? "\n       " + detail : "")); }
}
const read = rel => { try { return fs.readFileSync(path.join(ROOT, rel), "utf8").replace(/\r\n/g, "\n"); } catch (e) { return ""; } };
const NSH = read("shell/installer.nsh"), FOLDER = read("shell/installer/allusers-folder.nsh");
const MAIN = shellText(ROOT).replace(/\r\n/g, "\n"), CFG = read("electron-builder.js"), README = read("README.md");
let IF = null;
try { IF = require(path.join(ROOT, "shell", "install-files.cjs")); } catch (e) { IF = null; }

const macro = (text, name) => (new RegExp("\\n!macro " + name + "(?: [^\\n]*)?\\n([\\s\\S]*?)\\n!macroend").exec("\n" + text) || [])[1] || "";
const fnOf = (text, name) => (new RegExp("\\nFunction " + name + "\\n([\\s\\S]*?)\\nFunctionEnd").exec("\n" + text) || [])[1] || "";
/* A function written inside a macro, indented, as the uninstaller's are. */
const fnIn = (text, name) => (new RegExp("\\n[ \\t]*Function " + name.replace(/\./g, "\\.") + "\\n([\\s\\S]*?)\\n[ \\t]*FunctionEnd").exec("\n" + text) || [])[1] || "";
const code = text => String(text).split("\n").map(l => l.trim()).filter(l => l && !/^[#;]/.test(l));
const tryOr = (f, d) => { try { return f(); } catch (e) { return d; } };

/* ---- an INI read as Windows' GetPrivateProfileString reads it, written here apart from the module the legs judge ---- */
function iniGet(text, sect, key) {
  let on = false;
  for (const raw of String(text).split(/\r?\n/)) {
    const l = raw.trim(), h = /^\[([^\]]*)\]$/.exec(l);
    if (h) { on = h[1].toLowerCase() === String(sect).toLowerCase(); continue; }
    const eq = l.indexOf("=");
    if (on && eq > 0 && l.slice(0, eq).trim().toLowerCase() === String(key).toLowerCase()) return l.slice(eq + 1).trim();
  }
  return "";
}
const ini = (files, dirs, extra) => ["[files]", ...Object.entries(files).map(([k, v]) => k + "=" + v), ...(extra || []), "[dirs]",
  ...dirs.map(d => d + "=1"), "[list]", ...Object.keys(files).map((k, i) => i + "=" + k), "[end]", "count=" + Object.keys(files).length, ""].join("\r\n");

/* ---- THE REPLAY: a function of shell/installer.nsh run over folders in memory ----
   fsys: dirs (Set), files (Map path -> {size, text}), links (Map path -> target). GetFileAttributesW reads a link as itself
   (0x410); FindFirst, Delete and IfFileExists go through a link among the leading folders, as Windows does; Rename moves a file,
   a folder with what it holds, or a link as itself, and fails onto a name already there. StrCmp is NSIS's, case-insensitive. */
function replay(nsh, entry, fsys, vars, args, more) {
  const bodies = {}, stubs = (more && more.stubs) || {};
  for (const name of ["etiudaListWalk", "etiudaStageWhole"].concat((more && more.fns) || [])) {
    const b = fnOf(nsh, name) || fnIn(nsh, name);
    /* more.pre: a compiler directive inside the function is read as compiled, every define given. */
    if (b) bodies[name] = code(b).map(l => l.replace(/\s+[#;] ?plant:\S+$/, "")).filter(l => !(more && more.pre && /^!/.test(l)));
  }
  if (!bodies[entry]) return null;
  const V = Object.assign({ $R0: "", $R1: "", $R2: "", $R3: "", $R4: "", $R5: "", $R6: "", $0: "", $1: "" }, vars);
  const stack = (args || []).slice(), finds = [], handles = [];
  let errors = false, steps = 0, sleeps = 0;
  const DEF = { ETIUDA_FILES: "etiuda-files.ini", APP_EXECUTABLE_FILENAME: "Etiuda.exe", ETIUDA_STAGE_SUFFIX: ".setup-staging", ETIUDA_ASIDE_SUFFIX: ".setup-previous" };
  const val = tok => String(tok).replace(/^"(.*)"$/, "$1").replace(/^'(.*)'$/, "$1")
    .replace(/\$\{(\w+)\}|\$(R\d|\d|etiuda\w+)/g, (m, d, v) => d ? (DEF[d] !== undefined ? DEF[d] : m) : (V["$" + v] !== undefined ? V["$" + v] : m));
  const follow = (p, last) => {
    for (let n = 0; n < 50; n++) {
      let moved = false;
      for (const [l, t] of fsys.links) {
        if (p.startsWith(l + "\\")) { p = t + p.slice(l.length); moved = true; break; }
        if (last && p === l) { p = t; moved = true; break; }
      }
      if (!moved) return p;
    }
    throw new Error("a link loop");
  };
  const parentOf = p => follow(p, false), fullOf = p => follow(p, true);
  const under = (d, q) => q.startsWith(d + "\\") && q.slice(d.length + 1).indexOf("\\") < 0;
  const kids = d => [...fsys.dirs, ...fsys.files.keys(), ...fsys.links.keys()].filter(q => under(d, q)).map(q => q.slice(d.length + 1)).sort();
  const attrs = p => { const q = parentOf(p); if (fsys.links.has(q)) return 0x410; return fsys.dirs.has(q) ? 0x10 : fsys.files.has(q) ? 0x20 : -1; };
  const exists = p => { if (/\\\*\.\*$/.test(p)) return fsys.dirs.has(fullOf(p.slice(0, -4))); const q = parentOf(p); return fsys.links.has(q) || fsys.dirs.has(fullOf(p)) || fsys.files.has(q); };
  const moveTree = (a, b) => {
    for (const set of [fsys.dirs]) for (const q of [...set]) if (q === a || q.startsWith(a + "\\")) { set.delete(q); set.add(b + q.slice(a.length)); }
    for (const map of [fsys.files, fsys.links]) for (const [q, v] of [...map]) if (q === a || q.startsWith(a + "\\")) { map.delete(q); map.set(b + q.slice(a.length), v); }
  };
  const rename = (a, b) => {
    const qa = parentOf(a), qb = parentOf(b), up = qb.slice(0, qb.lastIndexOf("\\"));
    if (attrs(a) === -1 || exists(b) || !fsys.dirs.has(up)) { errors = true; return; }
    if (fsys.links.has(qa)) { fsys.links.set(qb, fsys.links.get(qa)); fsys.links.delete(qa); return; }
    moveTree(qa, qb);
  };
  const mkdirs = p => { const parts = parentOf(p).split("\\"); for (let i = 1; i <= parts.length; i++) fsys.dirs.add(parts.slice(0, i).join("\\")); };
  const toks = l => (l.match(/"[^"]*"|'[^']*'|\S+/g) || []);
  const run = name => {
    const lines = bodies[name];
    if (!lines) throw new Error("no function " + name);
    const labels = {};
    lines.forEach((l, i) => { if (/^\w+:$/.test(l)) labels[l.slice(0, -1)] = i; });
    for (let pc = 0; pc < lines.length; pc++) {
      if (++steps > 200000) throw new Error("runaway");
      const l = lines[pc], t = toks(l), op = t[0];
      const go = lab => { if (lab === "0" || lab === undefined) return; if (!(lab in labels)) throw new Error("no label " + lab); pc = labels[lab]; };
      if (/^\w+:$/.test(op)) continue;
      const sys = /^System::Call 'kernel32::GetFileAttributesW\(w (\w+)\) i \.(\w+)'$/.exec(l);
      if (sys) { V["$" + sys[2]] = String(attrs(V["$" + sys[1]])); continue; }
      const thru = /^System::Call 'kernel32::CreateFileW\(w (\w+), i 0, i 7, p 0, i 3, i 0x02000000, p 0\) i \.(\w+) \?e'$/.exec(l);
      if (thru) { const at = fullOf(V["$" + thru[1]]), barred = fsys.barred && fsys.barred.has(at), there = fsys.dirs.has(at);
        V["$" + thru[2]] = there && !barred ? "1" : "-1"; stack.push(barred ? "5" : there ? "0" : "2"); continue; }
      if (/^System::Call 'kernel32::CloseHandle\(i \w+\)'$/.test(l)) continue;
      if (op === "Exch" && t.length === 1) { if (stack.length < 2) throw new Error("exch of a short stack"); const top = stack.pop(), next = stack.pop(); stack.push(top, next); }
      else if (op === "Exch") { const top = stack.pop(); stack.push(V[t[1]]); V[t[1]] = top; }
      else if (op === "Push") stack.push(val(t[1]));
      else if (op === "Pop") { if (!stack.length) throw new Error("pop of an empty stack"); V[t[1]] = stack.pop(); }
      else if (op === "StrCpy") {
        const s = val(t[2]);
        if (t.length === 3) V[t[1]] = s;
        else { const len = val(t[3]), off = t[4] === undefined ? 0 : Number(val(t[4])); const from = s.slice(off < 0 ? s.length + off : off); V[t[1]] = len === "" ? from : Number(len) < 0 ? from.slice(0, Number(len)) : from.slice(0, Number(len)); }
      }
      /* more.sys answers a System::Call of the function's own; more.inner is whether an instance of the person's started this one. */
      else if (op === "System::Call" && more && more.sys) more.sys(l, V);
      else if (l === "${If} ${UAC_IsInnerInstance}") { if (!(more && more.inner)) { while (lines[pc] !== "${EndIf}") pc++; } }
      else if (l === "${EndIf}") { /* the block above */ }
      else if (op === "StrCmp") go(val(t[1]).toLowerCase() === val(t[2]).toLowerCase() ? t[3] : t[4]);
      else if (op === "IntCmp") { const a = parseInt(val(t[1]), 0) || 0, b = parseInt(val(t[2]), 0) || 0; go(a === b ? t[3] : a < b ? t[4] : t[5]); }
      else if (op === "IntOp") { const a = parseInt(val(t[2]), 0) || 0, b = parseInt(val(t[4]), 0) || 0; V[t[1]] = String(t[3] === "&" ? a & b : t[3] === "+" ? a + b : t[3] === "-" ? a - b : NaN); }
      else if (op === "FindFirst") {
        const p = val(t[3]), cut = p.lastIndexOf("\\"), d = fullOf(p.slice(0, cut)), mask = p.slice(cut + 1);
        const re = new RegExp("^" + mask.replace(/[.+^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*").replace(/\?/g, ".") + "$", "i");
        const listed = fsys.dirs.has(d) && !(fsys.unlisted && fsys.unlisted.has(d));
        finds.push(listed ? (mask === "*.*" ? [".", ".."].concat(kids(d)) : kids(d).filter(n => re.test(n))) : []);
        V[t[1]] = String(finds.length - 1); V[t[2]] = finds[finds.length - 1].shift() || "";
        if (!V[t[2]]) errors = true;
      }
      else if (op === "StrLen") V[t[1]] = String(val(t[2]).length);
      else if (op === "nsExec::Exec") {
        (fsys.ran = fsys.ran || []).push(l);
        if (more && more.onExec) more.onExec(fsys);
        stack.push(String(more && more.exec !== undefined ? more.exec : "1"));
      }
      else if (op === "FindNext") V[t[2]] = finds[+V[t[1]]].shift() || "";
      else if (op === "FindClose") { /* nothing held */ }
      else if (op === "ReadINIStr") { const f = fsys.files.get(parentOf(val(t[2]))); const got = f ? iniGet(f.text || "", val(t[3]), val(t[4])) : ""; if (!got) errors = true; V[t[1]] = got; }
      else if (op === "IfFileExists") go(exists(val(t[1])) ? t[2] : t[3]);
      else if (op === "CreateDirectory") mkdirs(val(t[1]));
      else if (op === "Rename") rename(val(t[1]), val(t[2]));
      else if (op === "Delete") { const q = parentOf(val(t[1])); if (fsys.files.has(q) && !(fsys.locked && fsys.locked.has(q))) fsys.files.delete(q); else errors = true; }
      else if (op === "RMDir") { const p = val(t[t.length - 1]), q = parentOf(p); if (t[1] === "/r") throw new Error("RMDir /r in a walk"); if (fsys.links.has(q)) fsys.links.delete(q); else if (fsys.dirs.has(q) && !kids(q).length) fsys.dirs.delete(q); }
      else if (op === "FileOpen") { const q = parentOf(val(t[2])), held = fsys.held && fsys.held.get(q); if (held) { if (held !== Infinity) fsys.held.set(q, held - 1); errors = true; V[t[1]] = ""; } else if (fsys.files.has(q)) { handles.push(q); V[t[1]] = "h" + (handles.length - 1); } else { errors = true; V[t[1]] = ""; } }
      else if (op === "FileSeek") { const q = handles[+String(V[t[1]]).slice(1)]; V[t[4]] = String(fsys.files.get(q).size); }
      else if (op === "FileClose") { /* nothing held */ }
      else if (op === "IfErrors") { const was = errors; errors = false; go(was ? t[1] : t[2]); }
      else if (op === "ClearErrors") errors = false;
      /* more.reg: what the running account's own registration names, under the key electron-builder writes. */
      else if (op === "ReadRegStr") {
        if (t.slice(2).join(" ") !== "HKCU \"${INSTALL_REGISTRY_KEY}\" InstallLocation") throw new Error("the registration read is " + l);
        V[t[1]] = (more && more.reg) || ""; if (!V[t[1]]) errors = true;
      }
      /* FileFunc's GetOptions: any option that begins with the name is taken, the rest of it handed back. */
      else if (op === "${GetOptions}") { const p = val(t[1]).replace(/"[^"]*"/g, ""), n = val(t[2]).toLowerCase(), i = p.toLowerCase().indexOf(n); errors = i < 0; V[t[3]] = i < 0 ? "" : p.slice(i + n.length); }
      else if (op === "Goto") go(t[1]);
      else if (op === "Sleep") sleeps++;
      else if (op === "DetailPrint") { /* nothing shown here */ }
      else if (op === "Call") { if (stubs[t[1]]) stubs[t[1]](stack, fsys, parentOf); else run(t[1]); }
      else throw new Error("the replay does not know " + l);
    }
  };
  run(entry);
  return { fsys, stack, V, sleeps };
}

/* ---- im1: the walks ---- */
const OLD_LIST = ini({ "Etiuda.exe": 9, "resources\\app.asar": 5, "locales\\pl.pak": 2, "kit\\a.dll": 4 }, ["kit", "locales", "resources"],
  ["Uninstall Etiuda.exe=installer", "etiuda-files.ini=installer"]);
const NEW_LIST = ini({ "Etiuda.exe": 10, "resources\\app.asar": 6, "locales\\pl.pak": 3, "collide.txt": 7 }, ["locales", "resources"]);
const F = (size, text) => ({ size, text });
function pair(withOldList) {
  const files = new Map([
    ["A\\Etiuda.exe", F(9)], ["A\\Uninstall Etiuda.exe", F(1)], ["A\\resources\\app.asar", F(5)], ["A\\locales\\pl.pak", F(2)],
    ["A\\kit\\a.dll", F(4)], ["A\\resources\\gone.bin", F(1)],
    ["A\\my-notes.txt", F(3)], ["A\\Projects\\a.txt", F(3)], ["A\\resources\\person.txt", F(3)], ["A\\collide.txt", F(3)],
    ["B\\Etiuda.exe", F(10)], ["B\\resources\\app.asar", F(6)], ["B\\locales\\pl.pak", F(3)], ["B\\collide.txt", F(7)],
    ["B\\etiuda-files.ini", F(1, NEW_LIST)], ["X\\secret.txt", F(1)]]);
  if (withOldList) files.set("A\\etiuda-files.ini", F(1, OLD_LIST));
  return { dirs: new Set(["A", "A\\resources", "A\\locales", "A\\kit", "A\\Projects", "B", "B\\resources", "B\\locales", "X"]),
    files, links: new Map([["A\\lnk", "X"]]) };
}
const walkVars = (mode, wide) => ({ $etiudaWalkRoot: "A", $etiudaWalkIni: wide ? "B\\etiuda-files.ini" : "A\\etiuda-files.ini",
  $etiudaWalkWide: wide ? "1" : "0", $etiudaWalkMode: mode, $etiudaBase: "B" });
const has = (r, p) => r.fsys.files.has(p) || r.fsys.dirs.has(p) || r.fsys.links.has(p);

const keepsTheirs = nsh => {
  const r = tryOr(() => replay(nsh, "etiudaListWalk", pair(true), walkVars("keep", false), [""]), null);
  if (!r) return { ok: false };
  const back = ["B\\my-notes.txt", "B\\Projects\\a.txt", "B\\resources\\person.txt", "B\\lnk"].every(p => has(r, p))
    && ["A\\my-notes.txt", "A\\Projects", "A\\resources\\person.txt", "A\\lnk"].every(p => !has(r, p));
  const stay = ["A\\Etiuda.exe", "A\\Uninstall Etiuda.exe", "A\\etiuda-files.ini", "A\\resources\\app.asar", "A\\locales\\pl.pak", "A\\kit\\a.dll"].every(p => has(r, p));
  const clash = has(r, "A\\collide.txt") && r.fsys.files.get("B\\collide.txt").size === 7;
  const target = r.fsys.links.get("B\\lnk") === "X" && has(r, "X\\secret.txt");
  const fresh = r.fsys.files.get("B\\Etiuda.exe").size === 10 && r.fsys.files.get("B\\resources\\app.asar").size === 6;
  return { ok: back && stay && clash && target && fresh && r.stack.length === 0, back, stay, clash, target, fresh };
};
const k1 = keepsTheirs(NSH);
check(k1.ok, "im1a keep: what the older copy's list does not name goes back into the folder, a person's file, folder, file inside a"
  + " program folder and junction (as itself), while the program's own files stay aside and a name the new copy holds is left aside",
  JSON.stringify(k1));
check(!keepsTheirs(NSH.replace("StrCmp $etiudaWalkMode \"keep\" 0 etiudaWalkSkip", "Goto etiudaWalkSkip")).ok,
  "im1a control: nothing moved back, so the person's files would go with the copy aside, reads red");
check(!keepsTheirs(NSH.replace("ReadINIStr $R5 $etiudaWalkIni \"files\" $R4", "StrCpy $R5 \"\"")).ok,
  "im1a control: the list not read for files, so the program's files move back over the new copy's folder, reads red");

const keepsWide = nsh => {
  const r = tryOr(() => replay(nsh, "etiudaListWalk", pair(false), walkVars("keep", true), [""]), null);
  if (!r) return { ok: false };
  const ok = has(r, "B\\my-notes.txt") && has(r, "A\\resources\\gone.bin") && has(r, "A\\resources\\person.txt") && has(r, "A\\Etiuda.exe")
    && has(r, "A\\locales\\pl.pak") && r.fsys.files.get("B\\Etiuda.exe").size === 10;
  return { ok };
};
check(keepsWide(NSH).ok, "im1b keep, a copy installed before the list: the newer copy's list stands in, resources and locales count whole,"
  + " and a person's file at the root still goes back");
check(!keepsWide(NSH.replace("StrCmp $R6 \"wide\" etiudaWalkOurs\n", "Goto etiudaWalkTheirs\n")).ok,
  "im1b control: resources not counted whole, so an older program file there moves into the new folder, reads red");

/* A copy installed before the list: beside the program, a .dll, .exe or .pak the newer list does not name is the program's too and
   stays aside (keep) or goes (drop); a person's file at the root, and a library in a folder of the person's, go back or stay. With
   its own list an unnamed library is the person's, as any unnamed file. */
const listless = () => {
  const t = pair(false);
  for (const [k, v] of [["A\\old.dll", F(4)], ["A\\OLD-TOOL.EXE", F(4)], ["A\\chrome_100_percent.pak", F(4)], ["A\\Projects\\lib.dll", F(4)], ["A\\notes.dllx", F(1)]]) t.files.set(k, v);
  /* The newer list names a folder kit, so the walk enters the older copy's kit, where a library it does not name is the person's. */
  t.files.set("B\\etiuda-files.ini", F(1, ini({ "Etiuda.exe": 10, "resources\\app.asar": 6, "locales\\pl.pak": 3, "collide.txt": 7, "kit\\b.dll": 4 }, ["kit", "locales", "resources"])));
  return t;
};
const ownsLibraries = nsh => {
  const r = tryOr(() => replay(nsh, "etiudaListWalk", listless(), walkVars("keep", true), [""]), null);
  if (!r) return { ok: false };
  const aside = ["A\\old.dll", "A\\OLD-TOOL.EXE", "A\\chrome_100_percent.pak", "A\\Uninstall Etiuda.exe"].every(p => has(r, p) && !has(r, p.replace(/^A/, "B")));
  const back = ["B\\my-notes.txt", "B\\Projects\\lib.dll", "B\\notes.dllx", "B\\kit\\a.dll"].every(p => has(r, p));
  const d = tryOr(() => replay(nsh, "etiudaListWalk", listless(), walkVars("drop", true), [""]), null);
  const dropped = !!d && ["A\\old.dll", "A\\OLD-TOOL.EXE", "A\\chrome_100_percent.pak"].every(p => !has(d, p))
    && ["A\\my-notes.txt", "A\\Projects\\lib.dll", "A\\notes.dllx", "A\\kit\\a.dll"].every(p => has(d, p));
  const own = pair(true); own.files.set("A\\extra.dll", F(4));
  const o = tryOr(() => replay(nsh, "etiudaListWalk", own, walkVars("keep", false), [""]), null);
  const listed = !!o && has(o, "B\\extra.dll") && has(o, "A\\kit\\a.dll");
  return { ok: aside && back && dropped && listed && r.stack.length === 0, aside, back, dropped, listed };
};
const ol = ownsLibraries(NSH);
check(ol.ok, "im1f a copy installed before the list: a .dll, .exe or .pak beside the program that the newer list does not name stays aside"
  + " on keep and goes on drop, while a person's file at the root, a library in the person's own folder or below the program's and a name that"
  + " only ends like one go back; a copy with its own list keeps the list's word, an unnamed library going back as the person's", JSON.stringify(ol));
check(!ownsLibraries(NSH.replace("      StrCmp $etiudaWalkWide \"1\" 0 etiudaWalkTheirs\n", "      Goto etiudaWalkTheirs\n")).ok,
  "im1f control: the rule lifted, an older build's library moved into the new folder as the person's, reads red");
check(!ownsLibraries(NSH.replace("      StrCmp $R0 \"\" 0 etiudaWalkTheirs\n", "")).ok,
  "im1f control: the rule taken past the program's own folder, an unnamed library inside a listed folder kept aside, reads red");

const dropsListed = nsh => {
  const t = pair(true);
  /* The older version shipped a folder kit; someone replaced it with a junction to X, where a file of a listed name sits. */
  t.dirs.delete("A\\kit"); t.files.delete("A\\kit\\a.dll"); t.links.set("A\\kit", "X"); t.files.set("X\\a.dll", F(4));
  const r = tryOr(() => replay(nsh, "etiudaListWalk", t, walkVars("drop", false), [""]), null);
  if (!r) return { ok: false };
  const gone = ["A\\Etiuda.exe", "A\\Uninstall Etiuda.exe", "A\\resources\\app.asar", "A\\locales\\pl.pak", "A\\locales"].every(p => !has(r, p));
  const kept = ["A\\etiuda-files.ini", "A\\my-notes.txt", "A\\Projects\\a.txt", "A\\resources\\person.txt", "A\\collide.txt", "A\\resources", "A\\kit", "X\\a.dll", "X\\secret.txt"].every(p => has(r, p));
  const t2 = { dirs: new Set(["A", "A\\resources", "B"]), files: new Map([["A\\Etiuda.exe", F(9)], ["A\\resources\\app.asar", F(5)], ["A\\etiuda-files.ini", F(1, OLD_LIST)]]), links: new Map() };
  const r2 = tryOr(() => replay(nsh, "etiudaListWalk", t2, walkVars("drop", false), [""]), null);
  const clean = !!r2 && [...r2.fsys.files.keys()].join() === "A\\etiuda-files.ini" && [...r2.fsys.dirs].join() === "A,B";
  return { ok: gone && kept && clean, gone, kept, clean };
};
const d1 = dropsListed(NSH);
check(d1.ok, "im1c drop: the copy aside loses its listed files and the folders they empty; a person's file and folder, a name both"
  + " copies hold, and a junction where a listed folder was (its target untouched) stay; an aside of listed files alone empties"
  + " but for the list itself, which the walk reads to its end and the swap deletes after it", JSON.stringify(d1));
check(!dropsListed(NSH.replace(/IntOp \$R5 \$R3 & 0x400\n\s*IntCmp \$R5 0 0 etiudaWalkTheirs etiudaWalkTheirs\n/, "")).ok,
  "im1c control: the link test taken out, so the walk deletes inside the junction's target, reads red");
check(!dropsListed(NSH.replace("StrCmp $R5 \"\" 0 etiudaWalkOurs", "Goto etiudaWalkOurs")).ok,
  "im1c control: every file taken as listed, a folder sweep, reads red");

const placed = nsh => {
  const swap = code(macro(nsh, "etiudaSwap"));
  const i = s => swap.findIndex(l => l === s);
  const dropAt = i("StrCpy $etiudaWalkMode \"drop\""), asideAt = i("!insertmacro etiudaRenameRetry \"$etiudaBase\" \"$etiudaAside\"");
  const intoAt = i("!insertmacro etiudaRenameRetry \"$etiudaStage\" \"$etiudaBase\""), keepAt = i("StrCpy $etiudaWalkMode \"keep\"");
  const post = swap.findIndex(l => /^ReadRegStr \$0 SHELL_CONTEXT "\$\{INSTALL_REGISTRY_KEY\}" InstallLocation$/.test(l));
  const keepGuard = swap[keepAt - 2] === "${If} $etiudaAsideMade == \"1\"" && swap[keepAt - 1] === "!insertmacro etiudaAsideList \"$etiudaBase\""
    && swap[keepAt + 1] === "Push \"\"" && swap[keepAt + 2] === "Call etiudaListWalk";
  const dropGuard = swap[dropAt - 1] === "!insertmacro etiudaAsideList \"$etiudaStage\"" && swap[dropAt + 2] === "Call etiudaListWalk"
    && swap[dropAt + 3] === "Delete \"$etiudaAside\\${ETIUDA_FILES}\""
    && swap.slice(dropAt, asideAt).some(l => /^Rename "\$etiudaAside" "\$etiudaAside\.\$0"$/.test(l));
  const list = code(macro(nsh, "etiudaAsideList"));
  const chooses = list.includes("StrCpy $etiudaWalkIni \"$etiudaAside\\${ETIUDA_FILES}\"") && list.includes("StrCpy $etiudaWalkIni \"${FALLBACK}\\${ETIUDA_FILES}\"");
  const noSweep = !/etiudaRemoveTree "\$etiudaAside"/.test(macro(nsh, "etiudaStageBegin")) && !/etiudaRemoveTree "\$etiudaAside"/.test(macro(nsh, "etiudaDropAside"))
    && !/etiudaRemoveTree "\$etiudaAside"/.test(macro(nsh, "etiudaSwap"));
  const un = code(macro(nsh, "customRemoveFiles"));
  const unSweep = un.indexOf("${If} ${FileExists} \"$INSTDIR${ETIUDA_ASIDE_SUFFIX}\\${APP_EXECUTABLE_FILENAME}\"") > un.indexOf("Call un.etiudaRemoveTree")
    && un.includes("Push \"$INSTDIR${ETIUDA_ASIDE_SUFFIX}\"");
  const header = /!ifmacrodef etiudaListWalkFunction\n\s*!insertmacro etiudaListWalkFunction\n\s*!endif/.test(macro(nsh, "customHeader"));
  return { ok: dropAt > -1 && dropAt < asideAt && asideAt < intoAt && intoAt < keepAt && keepAt < post && keepGuard && dropGuard && chooses && noSweep && unSweep && header,
    order: [dropAt, asideAt, intoAt, keepAt, post], keepGuard, dropGuard, chooses, noSweep, unSweep, header };
};
const p1 = placed(NSH);
check(p1.ok, "im1d the keep walk runs once the stage has the folder's name and before anything after the swap, where the folder went"
  + " aside; a leftover aside is dropped by its list, and kept under a numbered name, before this swap; nothing removes the copy aside"
  + " whole but a plain uninstall, and only where it holds the program", JSON.stringify(p1));
check(!placed(NSH.replace("    !insertmacro etiudaRenameRetry \"$etiudaBase\" \"$etiudaAside\"\n", "    !insertmacro etiudaRemoveTree \"$etiudaAside\"\n    !insertmacro etiudaRenameRetry \"$etiudaBase\" \"$etiudaAside\"\n")).ok,
  "im1d control: the old whole removal of the aside put back reads red");

/* ---- im1e: a folder that is not ours is refused ---- */
const refuses = nsh => {
  const b = code(macro(nsh, "etiudaStageBegin"));
  const g = b.indexOf("${If} ${FileExists} \"$etiudaBase\\*.*\"");
  const guard = g > -1 && b[g + 1] === "${AndIfNot} ${FileExists} \"$etiudaBase\\${APP_EXECUTABLE_FILENAME}\""
    && b[g + 2] === "${AndIfNot} ${FileExists} \"$etiudaBase\\${ETIUDA_FILES}\"";
  const seen = b.indexOf("StrCpy $2 \"theirs\"", g), quit = b.indexOf("Quit", seen);
  const says = seen > g && b.slice(seen, quit).includes("MessageBox MB_OK|MB_ICONSTOP \"$(etiudaFolderNotOurs)\" /SD IDOK") && b[quit - 1] === "SetErrorLevel 2";
  const back = b.findIndex(l => l === "!insertmacro etiudaRenameRetry \"$etiudaAside\" \"$etiudaBase\"");
  const before = quit > -1 && quit < b.indexOf("CreateDirectory \"$etiudaStage\"") && back > -1 && g > back;
  const words = (nsh.match(/LangString etiudaFolderNotOurs \$\{ID\} "[^"\n]+" ; (?:placeholder: the copywriter's|the copywriter's words)\n/g) || []).length === 2;
  return { ok: guard && says && before && words, guard, says, before, words };
};
const f1 = refuses(NSH);
check(f1.ok, "im1e a folder that holds anything and has neither this program nor its list is refused, after a cut-short swap is put back"
  + " and before anything is written, with one sentence in both languages (a placeholder for the copywriter) and exit 2", JSON.stringify(f1));
check(!refuses(NSH.replace("      SetErrorLevel 2\n      Quit\n    ${EndIf}\n    Pop $2", "    ${EndIf}\n    Pop $2")).ok,
  "im1e control: the refusal that goes on into the folder anyway reads red");

/* ---- im4: the per-user copy met by an installer started elevated ---- */
const RUNONCE = "WriteRegStr HKCU \"Software\\Microsoft\\Windows\\CurrentVersion\\RunOnce\" \"${APP_ID}.per-user-copy\" \"$R9 /currentuser /S /KEEP_APP_DATA\"";
const leftToItsOwner = nsh => {
  const m = code(macro(nsh, "etiudaOldUserCopy"));
  const rest = m.slice(m.lastIndexOf("${Else}"));
  const cond = rest.indexOf("${If} $R9 != \"\""), w = rest.indexOf(RUNONCE);
  const said = rest.indexOf("StrCpy $etiudaFinishText \"$(etiudaOldCopyGoes)\"");
  const runsNothing = !rest.some(l => /uninstallOldVersion|ExecWait|\bExec\b|ExecShell|nsExec/.test(l));
  const words = (nsh.match(/LangString etiudaOldCopyGoes \$\{ID\} "[^"\n]+" ; (?:placeholder: the copywriter's|the copywriter's words)\n/g) || []).length === 2;
  return { ok: cond > -1 && w > cond && said > cond && runsNothing && words, cond, w, said, runsNothing, words };
};
const o1 = leftToItsOwner(NSH);
check(o1.ok, "im4a started elevated, the per-user copy HKCU names is left to its own uninstaller at that account's next sign-in (HKCU"
  + " RunOnce, /currentuser /S /KEEP_APP_DATA), the elevated install runs no program of that account's, and the finish page says so in"
  + " both languages, marked a placeholder for the copywriter", JSON.stringify(o1));
check(!leftToItsOwner(NSH.replace(/\n\s*WriteRegStr HKCU "Software\\Microsoft\\Windows\\CurrentVersion\\RunOnce"[^\n]*/, "")).ok,
  "im4a control: the copy left registered with nothing to remove it, as before, reads red");
check(!leftToItsOwner(NSH.replace("$R9 /currentuser /S /KEEP_APP_DATA", "$R9 /S /KEEP_APP_DATA")).ok,
  "im4a control: the line without /currentuser, which beside the new all-users copy would take the all-users branch and ask to elevate, reads red");

/* im4b: what runs at sign-in asks no administrator rights, read from app-builder-lib's own templates as installed. */
const TPL = path.join(ROOT, "node_modules", "app-builder-lib", "templates", "nsis");
const tread = rel => { try { return fs.readFileSync(path.join(TPL, rel), "utf8").replace(/\r\n/g, "\n"); } catch (e) { return ""; } };
const userLevel = (nsi, assisted, multi) => {
  const lv = /!ifdef INSTALL_MODE_PER_ALL_USERS\n\s*!ifdef BUILD_UNINSTALLER\n\s*RequestExecutionLevel user\n\s*!else\n\s*RequestExecutionLevel admin\n\s*!endif\n!else\n\s*RequestExecutionLevel user\n!endif/.test(nsi);
  const init = (/\n[ \t]*!macro initMultiUser\n([\s\S]*?)\n[ \t]*!macroend/.exec("\n" + assisted) || [])[1] || "";
  const all = init.indexOf("${GetOptions} $R0 \"/allusers\" $R1"), cur = init.indexOf("${GetOptions} $R0 \"/currentuser\" $R1");
  const curWins = all > -1 && cur > all
    && /"\/currentuser" \$R1\n\s*\$\{IfNot\} \$\{Errors\}\n\s*StrCpy \$hasPerMachineInstallation "0"\n\s*StrCpy \$hasPerUserInstallation "1"/.test(init)
    && /\$\{if\} \$hasPerUserInstallation == "1"\n\s*\$\{andif\} \$hasPerMachineInstallation == "0"\n\s*!insertmacro setInstallModePerUser/.test(init);
  const perUser = (/\n[ \t]*!macro setInstallModePerUser\n([\s\S]*?)\n[ \t]*!macroend/.exec("\n" + multi) || [])[1] || "";
  const noUac = !!perUser && !/UAC_/.test(perUser);
  return { ok: lv && curWins && noUac, lv, curWins, noUac };
};
const u1 = userLevel(tread("installer.nsi"), tread("assistedInstaller.nsh"), tread("multiUser.nsh"));
check(u1.ok, "im4b the per-user uninstaller asks no administrator rights: every uninstaller the template builds requests user level,"
  + " /currentuser is read after /allusers and takes the per-user branch, and that mode calls no UAC", JSON.stringify(u1));
check(!userLevel(tread("installer.nsi").replace(/(!ifdef BUILD_UNINSTALLER\n\s*)RequestExecutionLevel user/, "$1RequestExecutionLevel admin"), tread("assistedInstaller.nsh"), tread("multiUser.nsh")).ok,
  "im4b control: an uninstaller built to request administrator rights reads red");

/* ---- im5: whole file by file, and the old copy kept until the start ---- */
let modelOk = false, modelDetail = "shell/install-files.cjs is missing";
if (IF) {
  const lab = fs.mkdtempSync(path.join(os.tmpdir(), "etiuda-im5-"));
  try {
    fs.mkdirSync(path.join(lab, "resources", "policy"), { recursive: true });
    fs.writeFileSync(path.join(lab, "Etiuda.exe"), "x".repeat(10));
    fs.writeFileSync(path.join(lab, "resources", "app.asar"), "y".repeat(6));
    fs.writeFileSync(path.join(lab, "resources", "policy", "etiuda.admx"), "z");
    const n = IF.writeManifest(lab);
    const text = fs.readFileSync(path.join(lab, IF.NAME), "utf8");
    const sizeOf = rel => tryOr(() => fs.statSync(path.join(lab, ...rel.split("\\"))).size, null);
    const whole = IF.stageProblems(text, sizeOf).length === 0;
    fs.writeFileSync(path.join(lab, "resources", "app.asar"), "y".repeat(5));
    const short = IF.stageProblems(text, sizeOf).length === 1;
    fs.writeFileSync(path.join(lab, "resources", "app.asar"), "y".repeat(6));
    fs.unlinkSync(path.join(lab, "resources", "policy", "etiuda.admx"));
    const missing = IF.stageProblems(text, sizeOf).length === 1;
    const cut = IF.stageProblems(text.slice(0, text.indexOf("[end]")), sizeOf).length === 1;
    const lost = IF.stageProblems(text.replace("1=resources\\app.asar\r\n", ""), sizeOf).length > 0;
    const dirs = iniGet(text, "dirs", "resources\\policy") === "1" && iniGet(text, "files", "Etiuda.exe") === "10" && !/etiuda-files\.ini=/.test(text);
    const refuses = ["a=b.txt", "[x", ";x", " x", "\u00e9"].every(k => !IF.KEY_SAFE.test(k)) && IF.KEY_SAFE.test("resources\\app.asar");
    modelOk = n === 3 && whole && short && missing && cut && lost && dirs && refuses;
    modelDetail = JSON.stringify({ n, whole, short, missing, cut, lost, dirs, refuses });
  } catch (e) { modelDetail = e.message; }
  fs.rmSync(lab, { recursive: true, force: true });
}
check(modelOk, "im5a the list names every file at its size and every folder holding one, never itself; the verifier's model passes a"
  + " whole tree and fails one file short by a byte, one missing, the list cut before its count, and a numbered entry lost; a name"
  + " the INI reader would cut refuses the build", modelDetail);

const STAGE_LIST = ini({ "Etiuda.exe": 10, "resources\\app.asar": 6, "locales\\pl.pak": 3 }, ["locales", "resources"]);
const stage = mutate => {
  const t = { dirs: new Set(["S", "S\\resources", "S\\locales"]), files: new Map([["S\\Etiuda.exe", F(10)], ["S\\resources\\app.asar", F(6)],
    ["S\\locales\\pl.pak", F(3)], ["S\\etiuda-files.ini", F(1, STAGE_LIST)]]), links: new Map() };
  mutate(t);
  return t;
};
const CASES = {
  whole: () => {},
  short: t => t.files.set("S\\resources\\app.asar", F(5)),
  missing: t => t.files.delete("S\\locales\\pl.pak"),
  noList: t => t.files.delete("S\\etiuda-files.ini"),
  cut: t => t.files.set("S\\etiuda-files.ini", F(1, STAGE_LIST.slice(0, STAGE_LIST.indexOf("[end]")))),
  lostEntry: t => t.files.set("S\\etiuda-files.ini", F(1, STAGE_LIST.replace("2=locales\\pl.pak\r\n", ""))),
};
const wholeAgrees = nsh => {
  const out = {};
  for (const [name, mutate] of Object.entries(CASES)) {
    const t = stage(mutate);
    const r = tryOr(() => replay(nsh, "etiudaStageWhole", t, { $etiudaStage: "S", $R0: "keep-r0" }, []), null);
    const said = r && r.stack.length === 1 ? r.stack[0] : "?";
    const listFile = t.files.get("S\\etiuda-files.ini");
    const model = IF ? (listFile ? IF.stageProblems(listFile.text, rel => { const f = t.files.get("S\\" + rel); return f ? f.size : null; }).length === 0 : false) : null;
    out[name] = { said, model, restored: !!r && r.V.$R0 === "keep-r0" };
  }
  const want = { whole: "1", short: "0", missing: "0", noList: "0", cut: "0", lostEntry: "0" };
  const ok = Object.keys(want).every(k => out[k].said === want[k] && out[k].model === (want[k] === "1") && out[k].restored);
  return { ok, out };
};
const w1 = wholeAgrees(NSH);
check(w1.ok, "im5b etiudaStageWhole, replayed, answers whole for a whole stage and not whole for a file a byte short, a file missing,"
  + " no list, a list cut before its count and a numbered entry lost, as the model does, and leaves the registers as it found them", JSON.stringify(w1.out));
check(!wholeAgrees(NSH.replace("    StrCmp $R7 $R4 0 etiudaWholeSize\n", "")).ok,
  "im5b control: the size compare taken out, so a short file passes, reads red");
check(!wholeAgrees(NSH.replace("  StrCmp $R1 \"\" etiudaWholeNoCount\n", "  StrCpy $R1 3\n")).ok,
  "im5b control: a list without its count taken as whole reads red");

const endTakesBack = (nsh, cfg) => {
  const e = code(macro(nsh, "etiudaStageEnd"));
  const call = e.indexOf("Call etiudaStageWhole");
  const flag = e[call + 1] === "Pop $0" && e[call + 2] === "${If} $0 != \"1\"" && e[call + 3] === "StrCpy $1 \"0\"";
  const abort = e.indexOf("${If} $1 != \"1\"") > call && /\$\{If\} \$1 != "1"\n[\s\S]*?!insertmacro etiudaStageAbort\n[\s\S]*?SetErrorLevel \$etiudaWholeCode[^\n]*\nQuit/.test(e.join("\n"));
  const extras = e.findIndex(l => l === "WriteINIStr \"$etiudaStage\\${ETIUDA_FILES}\" files \"${UNINSTALL_FILENAME}\" \"installer\"") > e.indexOf("${If} $1 != \"1\"")
    && e.includes("WriteINIStr \"$etiudaStage\\${ETIUDA_FILES}\" files \"${ETIUDA_FILES}\" \"installer\"");
  const sizeGone = !/APP_64_UNPACKED_SIZE/.test(e.join("\n"));
  const hooks = /afterPack: async context => installFiles\(context\)/.test(cfg) && /afterSign: async context => installFiles\(context\)/.test(cfg)
    && /function installFiles\(context\) \{\n\s*if \(context\.electronPlatformName !== "win32"\) return;\n[^\n]*require\("\.\/shell\/install-files\.cjs"\)\.writeManifest\(context\.appOutDir\)/.test(cfg);
  return { ok: call > -1 && flag && abort && extras && sizeGone && hooks, call, flag, abort, extras, sizeGone, hooks };
};
const e1 = endTakesBack(NSH, CFG);
check(e1.ok, "im5c etiudaStageEnd takes the stage back and ends with its own code unless every listed file is there at its size, in place of the 99"
  + " per cent size compare, then adds what the installer wrote to the list; electron-builder.js writes the list after packing and after"
  + " signing", JSON.stringify(e1));
check(!endTakesBack(NSH.replace("  Call etiudaStageWhole\n", ""), CFG).ok, "im5c control: the stage judged without its list reads red");
check(!endTakesBack(NSH, CFG.replace("  afterSign: async context => installFiles(context),\n", "")).ok,
  "im5c control: the list written before signing alone, its sizes then stale, reads red");

/* setAsideDrop, the desk's own, sliced out of shell/main.js and run over a folder in memory with promise-shaped calls. */
const sliceDrop = main => { const m = /\nasync function setAsideDrop\(fsp, join, aside, own, exe\) \{\n[\s\S]*?\n\}\n/.exec(main); return m ? m[0] : ""; };
function memFs(files, dirs, links) {
  const W = path.win32, fail = () => Promise.reject(Object.assign(new Error("ENOENT"), { code: "ENOENT" }));
  const thru = p => { for (const [l, t] of links) if (p.startsWith(l + "\\")) return t + p.slice(l.length); return p; };
  return {
    lstat: async p => { if (links.has(p)) return { isDirectory: () => false, isSymbolicLink: () => true }; const q = thru(p);
      if (dirs.has(q)) return { isDirectory: () => true, isSymbolicLink: () => false }; if (files.has(q)) return { isDirectory: () => false, isSymbolicLink: () => false }; return fail(); },
    readFile: async p => { const q = thru(p); return files.has(q) ? files.get(q) : fail(); },
    readdir: async p => { const q = links.has(p) ? links.get(p) : thru(p); if (!dirs.has(q)) return fail();
      return [...dirs, ...files.keys(), ...links.keys()].filter(x => W.dirname(x) === q).map(x => W.basename(x)); },
    unlink: async p => { const q = thru(p); if (!files.has(q)) return fail(); files.delete(q); },
    rmdir: async p => { const q = thru(p); if (!dirs.has(q) || [...dirs, ...files.keys(), ...links.keys()].some(x => W.dirname(x) === q)) return fail(); dirs.delete(q); },
  };
}
const dropsAtStart = async main => {
  const src = sliceDrop(main);
  if (!src) return { ok: false, why: "no setAsideDrop" };
  const drop = new Function(src + "\nreturn setAsideDrop;")();
  const W = path.win32;
  const files = new Map([["C:\\E.setup-previous\\Etiuda.exe", ""], ["C:\\E.setup-previous\\etiuda-files.ini", OLD_LIST],
    ["C:\\E.setup-previous\\resources\\app.asar", ""], ["C:\\E.setup-previous\\locales\\pl.pak", ""], ["C:\\E.setup-previous\\collide.txt", ""],
    ["C:\\E.setup-previous\\Uninstall Etiuda.exe", ""], ["C:\\X\\a.dll", ""], ["C:\\E\\etiuda-files.ini", NEW_LIST]]);
  const dirs = new Set(["C:\\E.setup-previous", "C:\\E.setup-previous\\resources", "C:\\E.setup-previous\\locales", "C:\\X", "C:\\E"]);
  const links = new Map([["C:\\E.setup-previous\\kit", "C:\\X"]]);
  const said = await drop(memFs(files, dirs, links), W.join, "C:\\E.setup-previous", "C:\\E", "Etiuda.exe");
  const gone = ["Etiuda.exe", "etiuda-files.ini", "resources\\app.asar", "locales\\pl.pak", "Uninstall Etiuda.exe"].every(r => !files.has("C:\\E.setup-previous\\" + r))
    && !dirs.has("C:\\E.setup-previous\\locales") && !dirs.has("C:\\E.setup-previous\\resources");
  const kept = files.has("C:\\E.setup-previous\\collide.txt") && files.has("C:\\X\\a.dll") && links.has("C:\\E.setup-previous\\kit") && said === "kept";
  const f2 = new Map([["C:\\E.setup-previous\\Etiuda.exe", ""], ["C:\\E.setup-previous\\resources\\old.bin", ""], ["C:\\E.setup-previous\\mine.txt", ""], ["C:\\E\\etiuda-files.ini", NEW_LIST]]);
  const d2 = new Set(["C:\\E.setup-previous", "C:\\E.setup-previous\\resources", "C:\\E"]);
  const said2 = await drop(memFs(f2, d2, new Map()), W.join, "C:\\E.setup-previous", "C:\\E", "Etiuda.exe");
  const wide = said2 === "kept" && !f2.has("C:\\E.setup-previous\\Etiuda.exe") && !f2.has("C:\\E.setup-previous\\resources\\old.bin") && f2.has("C:\\E.setup-previous\\mine.txt");
  const f3 = new Map([["C:\\E.setup-previous\\mine.txt", ""], ["C:\\E\\etiuda-files.ini", NEW_LIST]]);
  const said3 = await drop(memFs(f3, new Set(["C:\\E.setup-previous", "C:\\E"]), new Map()), W.join, "C:\\E.setup-previous", "C:\\E", "Etiuda.exe");
  const notOurs = said3 === "none" && f3.has("C:\\E.setup-previous\\mine.txt");
  const f4 = new Map([["C:\\E.setup-previous\\Etiuda.exe", ""], ["C:\\E.setup-previous\\etiuda-files.ini", OLD_LIST]]);
  const said4 = await drop(memFs(f4, new Set(["C:\\E.setup-previous", "C:\\E"]), new Map()), W.join, "C:\\E.setup-previous", "C:\\E", "Etiuda.exe");
  const called = /\n\s*createWindow\(\);\n(?:\s*(?:\w+\(\)|startWaiting = false);\n)*\s*const asideAt = setTimeout\(dropSetAside, \d+\);\n/.test(main)
    && /function dropSetAside\(\) \{\n\s*if \(process\.platform !== "win32" \|\| !app\.isPackaged\) return;/.test(main)
    /* The copy aside is walked with original-fs: Electron's node:fs reads resources\app.asar as a folder, so it would be walked, never
       unlinked, and the folder kept (hosted old-copy-kept, three runs). The memory folder here cannot show that, so the call is read. */
    && /function dropSetAside\(\) \{[\s\S]*?ofs = require\("original-fs"\)[\s\S]*?setAsideDrop\(ofs\.promises, /.test(main);
  return { ok: gone && kept && wide && notOurs && said4 === "gone" && called, gone, kept, wide, notOurs, all: said4, called };
};
const a1 = await dropsAtStart(MAIN).catch(e => ({ ok: false, why: e.message }));
check(a1.ok, "im5d the desk's start drops the copy aside by its own list, or the newer list with resources and locales whole: listed"
  + " files and emptied folders go, a person's file and a junction (its target untouched) stay, a folder without the program is not"
  + " ours, and it runs once the window is made, packaged on Windows alone", JSON.stringify(a1));
const a2 = await dropsAtStart(MAIN.replace(" || !(await fsp.lstat(join(aside, exe)).catch(() => null))) return \"none\";", ") return \"none\";")).catch(() => ({ ok: false }));
check(!a2.ok, "im5d control: a folder of that name without the program taken as ours reads red");
const a3 = await dropsAtStart(MAIN.replace("else if (listed.files.has(key) || whole(key)) await fsp.unlink(p)", "else await fsp.unlink(p)")).catch(() => ({ ok: false }));
check(!a3.ok, "im5d control: every file in the copy aside deleted, a sweep, reads red");
const a4 = await dropsAtStart(MAIN.replace("setAsideDrop(ofs.promises, ", "setAsideDrop(fs.promises, ")).catch(() => ({ ok: false }));
check(!a4.ok, "im5d control: the copy aside walked with Electron's node:fs, which reads app.asar as a folder, reads red");

/* ---- im7: ".." resolved before the Program Files prefix ---- */
/* WAS: read in etiudaFolderLeave. NOW: the reading is etiudaFolderJudge, which the page calls once the product's name is on the path
   and a silent run calls with its folder (allusers-folder af8). */
const resolvesFirst = text => {
  const leave = code((/Function etiudaFolderLeave\n([\s\S]*?)FunctionEnd/.exec(text) || [])[1] || "");
  const judge = code((/Function etiudaFolderJudge\n([\s\S]*?)FunctionEnd/.exec(text) || [])[1] || "");
  const full = judge.indexOf("System::Call 'kernel32::GetFullPathNameW(w r0, i ${NSIS_MAX_STRLEN}, w .r1, i 0) i .r2'");
  const take = judge.indexOf("StrCpy $0 $1", full), prefix = judge.indexOf("StrLen $3 $PROGRAMFILES64");
  const guard = judge[full + 1] === "${If} $2 > 0" && judge[full + 2] === "${AndIf} $2 < ${NSIS_MAX_STRLEN}" && judge[full + 3] === "StrCpy $0 $1";
  const named = leave.indexOf("StrCpy $0 \"$0\\${APP_FILENAME}\""), call = leave.indexOf("Call etiudaFolderJudge");
  return { ok: full > -1 && call > named && named > -1 && judge[0] === "Exch $0" && guard && take > full && prefix > take, full, take, prefix, guard, call };
};
const pf = "C:\\Program Files", given = "C:\\Program Files\\..\\Users\\Public\\Etiuda", resolved = path.win32.resolve(given);
const why = given.startsWith(pf + "\\") && !resolved.startsWith(pf + "\\");
const r7 = resolvesFirst(FOLDER);
check(r7.ok && why, "im7a the all-users folder warning resolves the path as Windows will (GetFullPathNameW) before the Program Files"
  + " prefix is trusted: " + JSON.stringify(given) + " resolves to " + JSON.stringify(resolved) + ", outside it", JSON.stringify(r7));
check(!resolvesFirst(FOLDER.replace(/\n\s*System::Call 'kernel32::GetFullPathNameW[^\n]*/, "")).ok, "im7a control: the raw string's prefix trusted again reads red");

/* ---- im8: the close step's command lines, run as nsExec runs them ----
   nsExec hands the whole line to CreateProcess; cmd.exe then applies its own rule to what follows /C: a line opening with a quote
   that is not one simple quoted command loses its first and its last quote, and the rest is parsed from there. */
let notRun = 0;
const SYS = path.join(process.env.SystemRoot || "C:\\Windows", "System32");
const closeLines = text => code(macro(text, "customCheckAppRunning")).map(l => (/^nsExec::Exec(?: \/TIMEOUT=\d+)? `(.*)`/.exec(l) || [])[1])
  .filter(l => l && l.indexOf("$SYSDIR\\cmd.exe") > -1);
const runLine = (line, image, perUser) => {
  const full = line.split("$SYSDIR").join(SYS).split("${APP_EXECUTABLE_FILENAME}").join(image)
    .split("$R5").join(perUser ? "/FI \"USERNAME eq %USERNAME%\" " : "");
  const exe = full.slice(1, full.indexOf("\"", 1)), rest = full.slice(full.indexOf("\"", 1) + 2);
  const r = spawnSync(exe, [rest], { windowsVerbatimArguments: true, encoding: "utf8", windowsHide: true, timeout: 30000 });
  return { exit: r.status, out: String(r.stdout || "") + String(r.stderr || "") };
};
const sees = text => {
  const lines = closeLines(text), finds = lines.filter(l => l.indexOf("tasklist.exe") > -1), kills = lines.filter(l => l.indexOf("taskkill.exe") > -1);
  const me = path.basename(process.execPath), none = "etiuda-im8-no-such-image.exe";
  /* WAS: two tasklist lines, each finding this node and no missing image. NOW: three; the new one, another account's copy (looked
     for first, install-plan-selftest 13i), is the line the others are not: with the account's own name in the other's place it
     finds this node, and it finds the service control manager's services.exe, one process that always runs (svchost.exe, a hundred of them, took 30 seconds to answer and hit the 30 second cap), and never this node itself. */
  const ne = finds.filter(l => l.indexOf("USERNAME ne %USERNAME%") > -1), rest = finds.filter(l => l.indexOf("USERNAME ne %USERNAME%") < 0);
  const found = rest.map(l => [runLine(l, me, true).exit, runLine(l, me, false).exit, runLine(l, none, true).exit]);
  const others = ne.map(l => [runLine(l, "services.exe", true).exit, runLine(l, me, true).exit, runLine(l.replace("USERNAME ne ", "USERNAME eq "), me, true).exit,
    runLine(l, none, true).exit]);
  /* taskkill answers a name nothing runs under with its own message (128, or 0 with "No tasks" under a filter); cmd's "cannot find
     the path" or "directory name is invalid" means taskkill never ran. */
  const killed = kills.map(l => runLine(l, none, true)).map(r => !/cannot find the path|directory name is invalid|is not recognized/i.test(r.out) && (r.exit === 128 || r.exit === 0));
  return { ok: finds.length === 3 && ne.length === 1 && kills.length === 1 && found.every(f => f[0] === 0 && f[1] === 0 && f[2] === 1)
      && others.every(o => o[0] === 0 && o[1] === 1 && o[2] === 0 && o[3] === 1) && killed.every(Boolean),
    finds: finds.length, kills: kills.length, found, others, killed };
};
if (process.platform !== "win32") { notRun += 2; console.log("  --   im8 not run: cmd.exe and tasklist are Windows's"); }
else {
  const s8 = sees(NSH);
  check(s8.ok && s8.found.every(f => f[0] === 0 && f[1] === 0 && f[2] === 1), "im8a each tasklist line of customCheckAppRunning, run through cmd.exe"
    + " as nsExec passes it, finds a program that runs (" + path.basename(process.execPath) + ", this account, per user and for all users)"
    + " and finds nothing for an image that does not", JSON.stringify(s8));
  check(s8.ok && s8.killed.every(Boolean) && s8.kills === 1, "im8b the close line reaches taskkill itself", JSON.stringify(s8));
  const unwrapped = NSH.replace(/`"\$SYSDIR\\cmd\.exe" \/C ""(.*)""`/g, "`\"$SYSDIR\\cmd.exe\" /C \"$1\"`");
  check(unwrapped !== NSH && !sees(unwrapped).ok, "im8 control: the lines without the outer pair of quotes cmd.exe takes away read red");
}

/* ---- im10: tools/patch-nsis.cjs fix 5's account test, run as nsExec runs it ----
   The line findstr reads whoami's SID through: with this account's own SID in the system account's place it is found, and S-9-9-9
   is not, which tells a whoami that ran from a line cmd.exe could not parse. */
const PATCH = read("tools/patch-nsis.cjs");
const whoamiOf = text => {
  const src = String(text).split("\n").find(l => l.indexOf("whoami.exe") > -1 && /^\s*"/.test(l)) || "";
  let s = ""; try { s = JSON.parse(src.trim().replace(/\s*\/\*[^*]*\*\/$/, "").replace(/,$/, "")); } catch (e) { s = ""; }
  return (/^\s*nsExec::Exec `(.*)`$/.exec(s) || [])[1] || "";
};
const whoamiRuns = text => {
  const line = whoamiOf(text);
  if (!line || line.indexOf("S-1-5-18") < 0) return { ok: false, line };
  const me = spawnSync(path.join(SYS, "whoami.exe"), ["/user", "/FO", "CSV", "/NH"], { encoding: "utf8", windowsHide: true });
  const sid = (/"(S-1-[0-9-]+)"/.exec(String(me.stdout || "")) || [])[1] || "";
  if (!sid) return { ok: false, why: "whoami gave no SID of its own" };
  const any = runLine(line.split("S-1-5-18").join(sid), "", false), none = runLine(line.split("S-1-5-18").join("S-9-9-9"), "", false);
  return { ok: any.exit === 0 && none.exit === 1, any: any.exit, none: none.exit, said: any.out.trim().slice(0, 80) };
};
if (process.platform !== "win32") { notRun += 1; console.log("  --   im10 not run: cmd.exe and whoami are Windows's"); }
else {
  const w10 = whoamiRuns(PATCH);
  check(w10.ok, "im10a tools/patch-nsis.cjs fix 5's account test, run through cmd.exe as nsExec passes it, hands whoami's SID to findstr:"
    + " this account's SID put in the system account's place is found, and one nobody holds is not", JSON.stringify(w10));
  const bare = PATCH.replace(/(nsExec::Exec `\\"\$SYSDIR\\\\cmd\.exe\\" \/C )\\"(\\"\$SYSDIR\\\\whoami\.exe[^`]*)\\"`/, "$1$2`");
  check(bare !== PATCH && !whoamiRuns(bare).ok, "im10 control: the line without the outer pair of quotes cmd.exe takes away reads red");
}

/* ---- im9: a folder the uninstall could not remove ---- */
const leftRefused = (text, tplUn) => {
  const m = code(macro(text, "customRemoveFiles")).map(l => l.replace(/\s+[#;] ?plant:\S+$/, ""));
  const guard = m.indexOf("${IfNot} ${isUpdated}");
  const removed = m.indexOf("Call un.etiudaRemoveTree"), test = m.findIndex((l, i) => i > removed && l === "${If} ${FileExists} \"$INSTDIR\"");
  const box = m.findIndex((l, i) => i > test && /^MessageBox MB_OK\|MB_ICONSTOP "\$\(etiudaUninstallLeft\)" \/SD IDOK$/.test(l));
  const level = m.findIndex((l, i) => i > box && l === "SetErrorLevel 2"), stop = m.findIndex((l, i) => i > level && l === "Abort");
  const close = m.findIndex((l, i) => i > stop && l === "${EndIf}");
  const named = (text.match(/LangString etiudaUninstallLeft \$\{ID\} "[^"]*\$INSTDIR[^"]*"/g) || []).length === 2;
  /* electron-builder's section removes the files through this macro, then the shortcuts and the registration. */
  const order = /!insertmacro customRemoveFiles[\s\S]*DeleteRegKey SHELL_CONTEXT "\$\{UNINSTALL_REGISTRY_KEY\}"/.test(tplUn);
  return { ok: guard > -1 && removed > guard && test > removed && box > test && level > box && stop > level && close > stop && named && order,
    guard, removed, test, box, level, stop, named, order };
};
const TPL_UN = tryOr(() => fs.readFileSync(path.join(ROOT, "node_modules", "app-builder-lib", "templates", "nsis", "uninstaller.nsh"), "utf8").replace(/\r\n/g, "\n"), "");
if (!TPL_UN) { notRun += 1; console.log("  --   im9 not run: electron-builder's uninstaller template is not installed"); }
else {
  const r9 = leftRefused(NSH, TPL_UN);
  check(r9.ok, "im9a a plain uninstall whose folder outlives the removal says so, naming the folder in both languages, and stops with"
    + " exit 2 before electron-builder's section removes the shortcuts and the registration; an update's uninstall is left as it was", JSON.stringify(r9));
  check(!leftRefused(NSH.replace(/\n(\s*)Abort # plant:uninstall-left-stops/, "\n$1Nop"), TPL_UN).ok, "im9 control: the run going on to a success reads red");
  check(!leftRefused(NSH.replace("SetErrorLevel 2 # plant:uninstall-left-code", "SetErrorLevel 0"), TPL_UN).ok, "im9 control: the run ending 0 reads red");
}

/* ---- im11: EACH STEP THAT CAN END AN INSTALL AFTER AN UNINSTALL HAS A CODE OF ITS OWN, AND A HOLD THAT PASSES IS WAITED OUT ----
   The stage check (etiudaStageWhole, replayed) tries a file that is there and will not open 30 times and then names it, with code 24; a
   missing file is 23 and a file at another size 25, each naming the file; the drive root, the stage folder and the older copy not
   moved back are 20, 21 and 26, the stage folder tried 30 times before it ends the run. */
const heldStage = (held, mutate) => stage(t => { t.held = new Map(held); if (mutate) mutate(t); });
const judged = (nsh, held, mutate) => {
  const t = heldStage(held, mutate);
  const r = tryOr(() => replay(nsh, "etiudaStageWhole", t, { $etiudaStage: "S", $R0: "keep-r0" }, []), null);
  return r ? { said: r.stack[r.stack.length - 1], code: r.V.$etiudaWholeCode, why: r.V.$etiudaWholeWhy, sleeps: r.sleeps } : null;
};
const waits = nsh => {
  const brief = judged(nsh, [["S\\resources\\app.asar", 5]]);
  const stuck = judged(nsh, [["S\\resources\\app.asar", Infinity]]);
  const gone = judged(nsh, [], t => t.files.delete("S\\locales\\pl.pak"));
  const short = judged(nsh, [], t => t.files.set("S\\resources\\app.asar", F(5)));
  const ok = !!brief && brief.said === "1" && brief.sleeps === 5
    && !!stuck && stuck.said === "0" && stuck.code === "24" && /resources\\app\.asar/.test(stuck.why) && stuck.sleeps === 29
    && !!gone && gone.said === "0" && gone.code === "23" && /locales\\pl\.pak/.test(gone.why) && gone.sleeps === 0
    && !!short && short.said === "0" && short.code === "25" && /resources\\app\.asar/.test(short.why) && /\b5\b/.test(short.why) && /\b6\b/.test(short.why);
  return { ok, brief, stuck, gone, short };
};
const wt1 = waits(NSH);
check(wt1.ok, "im11a a staged file held open for a moment is waited out (tried 30 times 2 s apart); one held to the end is code 24 and"
  + " named, a missing one 23, one at another size 25, each naming the file", JSON.stringify(wt1));
check(!waits(NSH.replace("      IntCmp $R7 30 etiudaWholeHeld 0 etiudaWholeHeld\n", "      Goto etiudaWholeHeld\n")).ok,
  "im11a control: the stage check giving up at the first refusal reads red");
check(!waits(NSH.replace("      IntOp $R7 $R7 + 1 # plant:whole-own-count\n", "")).ok,
  "im11a control: the wait never counted, so a held file holds the install for ever, reads red");
check(!waits(NSH.replace("StrCpy $etiudaWholeCode \"24\" # plant:code-held", "StrCpy $etiudaWholeCode \"23\"")).ok,
  "im11a control: a held file reported as a missing one reads red");

const stepsHaveCodes = nsh => {
  const plain = lines => lines.map(l => l.replace(/\s+# plant:\S+$/, "")).join("\n");
  const b = plain(code(macro(nsh, "etiudaStageBegin"))), sw = plain(code(macro(nsh, "etiudaSwap"))), fail = code(macro(nsh, "etiudaFailBox"));
  const drive = ("\n" + b + "\n").includes("\n!insertmacro etiudaFailBox 20\nSetErrorLevel 20\nQuit\n");
  const makes = /StrCpy \$etiudaMakeTries 0\n\$\{Do\}\nClearErrors\nCreateDirectory "\$etiudaStage"\n\$\{IfNot\} \$\{Errors\}\n\$\{AndIf\} \$\{FileExists\} "\$etiudaStage\\\*\.\*"\n\$\{ExitDo\}\n\$\{EndIf\}\nIntOp \$etiudaMakeTries \$etiudaMakeTries \+ 1\n\$\{If\} \$etiudaMakeTries >= 30\n!insertmacro etiudaProbeMake "\$etiudaStage"\n!insertmacro etiudaFailLog 21 [^\n]*\nDetailPrint [^\n]*\n!insertmacro etiudaStageAbort\n!insertmacro etiudaFailBox 21\nSetErrorLevel 21\nQuit\n\$\{EndIf\}\nDetailPrint [^\n]*\nSleep 2000\n\$\{Loop\}/.test(b);
  const back = /DetailPrint [^\n]*could not be moved back[^\n]*\n!insertmacro etiudaStageAbort\n!insertmacro etiudaFailBox 26\nSetErrorLevel 26\nQuit/.test(sw);
  const says = fail[0] === "DetailPrint `Setup stopped with code ${CODE}.`";
  const own = !/etiudaFailBox 2\n/.test(b + "\n") && !/etiudaFailBox 2\n/.test(sw + "\n");
  return { ok: drive && makes && back && says && own, drive, makes, back, says, own };
};
const sc1 = stepsHaveCodes(NSH);
check(sc1.ok, "im11b the drive root ends 20, the stage folder (tried 30 times 2 s apart, naming it) 21, the older copy that could not be moved"
  + " back 26, and the box's own line says the code in the detail log; none of them is the generic 2", JSON.stringify(sc1));
check(!stepsHaveCodes(NSH.replace("    ${If} $etiudaMakeTries >= 30\n      !insertmacro etiudaProbeMake", "    ${If} $etiudaMakeTries >= 1\n      !insertmacro etiudaProbeMake")).ok, "im11b control: the stage folder given up after one try reads red");
check(!stepsHaveCodes(NSH.replace("    Sleep 2000 # plant:stage-make-waits\n", "")).ok, "im11b control: the stage folder tried again with no wait between reads red");
check(!stepsHaveCodes(NSH.replace("SetErrorLevel 21 # plant:code-stage-folder", "SetErrorLevel 2")).ok, "im11b control: the stage folder's code back at 2 reads red");
check(!stepsHaveCodes(NSH.replace("SetErrorLevel 26 # plant:code-moved-back", "SetErrorLevel 2")).ok, "im11b control: the move back's code back at 2 reads red");

/* im11c: THE STAGE'S END, run line by line over a stage in memory (etiudaStageEnd, with etiudaStageWhole replayed for its walk): a
   stage without its program ends 22 and is not walked over into 23; a listed file missing 23, held to the end 24, at another size
   25; a whole stage goes on to record what the installer wrote, with no code. */
function endRun(nsh, t) {
  const lines = code(macro(nsh, "etiudaStageEnd")).map(l => l.replace(/\s+[#;] ?plant:\S+$/, ""));
  const V = { $etiudaStage: "S", $0: "", $1: "", $etiudaWholeCode: "", $etiudaWholeWhy: "" };
  const DEF = { APP_EXECUTABLE_FILENAME: "Etiuda.exe", UNINSTALL_FILENAME: "Uninstall Etiuda.exe", ETIUDA_FILES: "etiuda-files.ini" };
  const val = s => String(s).replace(/^"(.*)"$/, "$1").replace(/^`(.*)`$/, "$1").replace(/\$\{(\w+)\}/g, (m, d) => DEF[d] !== undefined ? DEF[d] : m)
    .replace(/\$(etiuda\w+|\d)/g, (m, v) => V["$" + v] !== undefined ? V["$" + v] : m);
  const has = p => t.files.has(p);
  const out = { level: null, quit: false, wrote: false };
  const open = [];
  let result = null;
  for (const raw of lines) {
    const m = /^\$\{(If|IfNot)\} (.*)$/.exec(raw);
    const live = open.every(o => o);
    if (m) {
      let c;
      const fe = /^\$\{FileExists\} (".*")$/.exec(m[2]), cmp = /^(\S+) (==|!=) (".*")$/.exec(m[2]);
      if (fe) c = has(val(fe[1]));
      else if (cmp) c = (val(cmp[1]) === val(cmp[3])) === (cmp[2] === "==");
      else throw new Error("the end's reader does not know " + raw);
      open.push(live ? (m[1] === "If" ? c : !c) : false);
      continue;
    }
    if (raw === "${EndIf}") { open.pop(); continue; }
    if (/^\$\{(Else|ElseIf|AndIf|OrIf)/.test(raw)) throw new Error("the end's reader does not know " + raw);
    if (!live) continue;
    const tk = raw.match(/"[^"]*"|`[^`]*`|\S+/g), op = tk[0];
    if (op === "StrCpy") V[tk[1]] = val(tk[2]);
    else if (op === "Call" && tk[1] === "etiudaStageWhole") {
      const r = replay(nsh, "etiudaStageWhole", t, { $etiudaStage: "S", $etiudaWholeCode: V.$etiudaWholeCode, $etiudaWholeWhy: V.$etiudaWholeWhy }, []);
      result = r.stack[r.stack.length - 1]; V.$etiudaWholeCode = r.V.$etiudaWholeCode; V.$etiudaWholeWhy = r.V.$etiudaWholeWhy;
    }
    else if (op === "Pop" && tk[1] === "$0" && result !== null) { V.$0 = result; result = null; }
    else if (op === "SetErrorLevel") out.level = val(tk[1]);
    else if (op === "Quit") { out.quit = true; break; }
    else if (op === "WriteINIStr") out.wrote = true;
    else if (["Push", "Pop", "SetOutPath", "RMDir", "DetailPrint", "!insertmacro"].includes(op)) { /* nothing held here */ }
    else throw new Error("the end's reader does not know " + raw);
  }
  out.code = V.$etiudaWholeCode; out.why = V.$etiudaWholeWhy;
  return out;
}
const endStage = (held, mutate) => stage(t => { t.held = new Map(held); t.files.set("S\\Uninstall Etiuda.exe", F(1)); if (mutate) mutate(t); });
const ends = nsh => {
  const run = (held, mutate) => tryOr(() => endRun(nsh, endStage(held, mutate)), null);
  const noExe = run([], t => t.files.delete("S\\Etiuda.exe")), noUn = run([], t => t.files.delete("S\\Uninstall Etiuda.exe"));
  const gone = run([], t => t.files.delete("S\\locales\\pl.pak")), stuck = run([["S\\resources\\app.asar", Infinity]]);
  const short = run([], t => t.files.set("S\\resources\\app.asar", F(5))), whole = run([]);
  const ok = !!noExe && noExe.level === "22" && /Etiuda\.exe is not there/.test(noExe.why)
    && !!noUn && noUn.level === "22" && /Uninstall Etiuda\.exe is not there/.test(noUn.why)
    && !!gone && gone.level === "23" && !!stuck && stuck.level === "24" && !!short && short.level === "25"
    && !!whole && whole.level === null && !whole.quit && whole.wrote;
  return { ok, noExe, noUn, gone, stuck, short, whole };
};
const en1 = ends(NSH);
check(en1.ok, "im11c etiudaStageEnd run over a stage: no program or no uninstaller ends 22 and is not walked into 23, a listed file missing 23,"
  + " held to the end 24, at another size 25, and a whole stage ends with no code and goes on to write the list", JSON.stringify(en1));
check(!ends(NSH.replace("  ${If} $1 == \"1\" # plant:walk-after-22\n    Call etiudaStageWhole\n    Pop $0\n    ${If} $0 != \"1\"\n      StrCpy $1 \"0\"\n    ${EndIf}\n  ${EndIf}\n",
  "  Call etiudaStageWhole\n  Pop $0\n  ${If} $0 != \"1\"\n    StrCpy $1 \"0\"\n  ${EndIf}\n")).ok,
  "im11c control: the walk run over a stage that has no program, which names it 23, reads red");
check(!ends(NSH.replace("  StrCpy $etiudaWholeCode \"22\"\n", "")).ok, "im11c control: no code set for a missing program reads red");

/* im11d: A STAGE AN EARLIER RUN LEFT is removed again for up to a minute (30 tries 2 s apart) before the survivor check, which stays
   as it was (install-plan-selftest 16k): the check itself neither removes nor waits. */
const clearsLeftover = nsh => {
  const b = code(macro(nsh, "etiudaStageBegin")).map(l => l.replace(/\s+# plant:\S+$/, "")).join("\n");
  const loop = /StrCpy \$etiudaMakeTries 0\n\$\{Do\}\n!insertmacro etiudaRemoveTree "\$etiudaStage"\n\$\{IfNot\} \$\{FileExists\} "\$etiudaStage"\n\$\{ExitDo\}\n\$\{EndIf\}\nIntOp \$etiudaMakeTries \$etiudaMakeTries \+ 1\n\$\{If\} \$etiudaMakeTries >= 30\n\$\{ExitDo\}\n\$\{EndIf\}\nSleep 2000\n\$\{Loop\}\n\$\{If\} \$\{FileExists\} "\$etiudaStage\\\*\.\*"\n\$\{OrIf\} \$\{FileExists\} "\$etiudaStage"\n/.test(b);
  const once = (b.match(/!insertmacro etiudaRemoveTree "\$etiudaStage"/g) || []).length === 1;
  return { ok: loop && once, loop, once };
};
const cl1 = clearsLeftover(NSH);
check(cl1.ok, "im11d a stage folder an earlier run left is removed again, 30 tries 2 s apart, and only then is a survivor refused", JSON.stringify(cl1));
check(!clearsLeftover(NSH.replace("    ${If} $etiudaMakeTries >= 30\n      ${ExitDo}\n", "    ${If} $etiudaMakeTries >= 1\n      ${ExitDo}\n")).ok, "im11d control: the removal tried once reads red");
check(!clearsLeftover(NSH.replace("    Sleep 2000 # plant:stage-clear-waits\n", "")).ok, "im11d control: the removal tried again with no wait between reads red");
check(!clearsLeftover(NSH.replace("    !insertmacro etiudaRemoveTree \"$etiudaStage\"\n    ${IfNot}", "    ${IfNot}")).ok, "im11d control: the survivor never removed, only waited for, reads red");

/* ---- im12: A FAILED RUN WRITES A FEW LINES TO THE TEMP FOLDER, A CLEAN ONE WRITES NONE ----
   etiudaFailLog (shell/installer.nsh) sits at every failure path of the install, immediately before the code is set and the run quits,
   and nowhere else; it appends to the temp folder's file and to nothing beside the installer. The macro is run line by line with the
   system calls stood in for, and the sites are read as text. */
const FAIL_MACROS = ["customCheckAppRunning", "etiudaStageBegin", "etiudaStageEnd", "etiudaSwap", "etiudaOneSetup"];
const failSites = nsh => {
  const rows = [];
  for (const name of FAIL_MACROS) {
    const m = code(macro(nsh, name)).map(l => l.replace(/\s+[#;] ?plant:\S+$/, ""));
    m.forEach((l, i) => {
      const lv = /^SetErrorLevel (\S+)$/.exec(l);
      if (lv && lv[1] !== "0") {
        let at = -1;
        for (let k = i - 1; k >= Math.max(0, i - 16); k--) if (/^!insertmacro etiudaFailLog /.test(m[k])) { at = k; break; }
        const used = at > -1 ? /^!insertmacro etiudaFailLog (\S+) /.exec(m[at]) : null;
        const quits = m.slice(i + 1, i + 3).some(x => x === "Quit" || x === "Abort");
        rows.push({ name, code: lv[1], logged: !!used && used[1] === lv[1], quits });
      }
    });
    m.forEach((l, i) => {
      if (/^!insertmacro etiudaFailLog /.test(l)) {
        const c = /^!insertmacro etiudaFailLog (\S+) /.exec(l)[1];
        const next = m.slice(i + 1, i + 17).find(x => /^SetErrorLevel /.test(x));
        if (next !== "SetErrorLevel " + c) rows.push({ name, code: c, stray: true });
      }
    });
  }
  return rows;
};
/* The macro body, run: Push and Pop, the struct read of GetLocalTime (1999-03-04 05:06:07), IntFmt, and the file calls over a map. */
function runFailLog(nsh, args, files, temp) {
  const lines = code(macro(nsh, "etiudaFailLog")).map(l => l.replace(/\s+[#;] ?plant:\S+$/, ""));
  const V = { $TEMP: temp }, stack = [], handles = [];
  let errors = false;
  const DEF = { ETIUDA_FAIL_LOG: "etiuda-setup-failure.log", PRODUCT_NAME: "Etiuda Test Service", CODE: args[0], WHAT: args[1], WIN: args[2] };
  const val = s => String(s).replace(/^"(.*)"$/, "$1").replace(/\$\{(\w+)\}/g, (m, d) => DEF[d] !== undefined ? DEF[d] : m)
    .replace(/\$\\r/g, "\r").replace(/\$\\n/g, "\n").replace(/\$(R\d|TEMP)/g, (m, v) => V["$" + v] !== undefined ? V["$" + v] : m);
  const open = [];
  for (const raw of lines) {
    const ifm = /^\$\{(If|IfNot)\} (.*)$/.exec(raw);
    if (ifm) { if (ifm[2] !== "${Errors}") throw new Error("the log's reader does not know " + raw); open.push(ifm[1] === "If" ? errors : !errors); continue; }
    if (raw === "${EndIf}") { open.pop(); continue; }
    if (!open.every(Boolean)) continue;
    const tk = raw.match(/"[^"]*"|'[^']*'|\S+/g), op = tk[0];
    if (op === "Push") stack.push(V[tk[1]]);
    else if (op === "Pop") V[tk[1]] = stack.pop();
    else if (op === "System::Alloc") stack.push("mem");
    else if (op === "System::Call") {
      const body = tk.slice(1).join(" ");
      if (/^'\*\$R0\(/.test(body)) Object.assign(V, { $R1: "1999", $R2: "3", $R3: "4", $R4: "5", $R5: "6", $R6: "7" });
      else if (!/^'kernel32::GetLocalTime\(p R0\)'$/.test(body)) throw new Error("the log's reader does not know " + raw);
    }
    else if (op === "System::Free") { /* nothing held */ }
    else if (op === "IntFmt") V[tk[1]] = String(Number(val(tk[3]))).padStart(2, "0");
    else if (op === "ClearErrors") errors = false;
    else if (op === "FileOpen") {
      const p = val(tk[2]), mode = tk[3];
      if (!/^(a)$/.test(mode)) throw new Error("the log opens with " + mode);
      if (files.locked) { errors = true; continue; }
      if (!files.map.has(p)) files.map.set(p, "");
      handles.push(p); V[tk[1]] = "h" + (handles.length - 1);
    }
    else if (op === "FileSeek") { /* append: the end */ }
    else if (op === "FileWrite") { const p = handles[+V[tk[1]].slice(1)]; files.map.set(p, files.map.get(p) + val(tk[2])); }
    else if (op === "FileClose") { /* nothing held */ }
    else throw new Error("the log's reader does not know " + raw);
  }
  return { stack, V };
}
const failLog = nsh => {
  const sites = failSites(nsh);
  const bad = sites.filter(s => s.stray || !s.logged || !s.quits);
  const eachLogged = sites.length >= 13 && bad.length === 0;
  const files = { map: new Map() };
  const r1 = tryOr(() => runFailLog(nsh, ["24", "stage\\Etiuda.exe stays open elsewhere", "32"], files, "T"), null);
  const r2 = tryOr(() => runFailLog(nsh, ["21", "cannot make S", "5"], files, "T"), null);
  const text = files.map.get("T\\etiuda-setup-failure.log") || "";
  const body = "Etiuda Test Service setup stopped\r\ntime: 1999-03-04 05:06:07\r\ncode: 24\r\nstep: stage\\Etiuda.exe stays open elsewhere\r\nwindows: 32\r\n\r\n";
  const wrote = !!r1 && !!r2 && text.startsWith(body) && text.includes("code: 21\r\nstep: cannot make S\r\nwindows: 5\r\n") && files.map.size === 1
    && r1.stack.length === 0;
  const held = { map: new Map(), locked: true };
  const quiet = !!tryOr(() => runFailLog(nsh, ["24", "x", "none"], held, "T"), null) && held.map.size === 0;
  const m = macro(nsh, "etiudaFailLog") + macro(nsh, "etiudaProbeMake") + macro(nsh, "etiudaProbeOpen");
  const place = !/\$EXEDIR|\$EXEPATH|\$INSTDIR|\$CMDLINE|\$PLUGINSDIR/.test(m) && /FileOpen \$R0 "\$TEMP\\\$\{ETIUDA_FAIL_LOG\}" a\b/.test(m);
  /* Remove my data's own block (un.etiudaLogLine, im15c) is the one other writer of the file; the stage's mark (im19a) is no log. */
  const noOther = (nsh.replace(fnIn(nsh, "un.etiudaLogLine"), "").replace(macro(nsh, "etiudaStageMark"), "").match(/FileOpen \$\w+ [^\n]* [wa]\n/g) || []).length === 1;
  const probes = /CreateDirectoryW\(w "\$\{PATH\}"/.test(m) && /CreateFileW\(w "\$\{PATH\}", i 0x80000000, i 1,/.test(m)
    && code(macro(nsh, "etiudaStageEnd")).join("\n").includes("${If} $etiudaWholeCode == \"24\"\n!insertmacro etiudaProbeOpen")
    && code(macro(nsh, "etiudaStageBegin")).join("\n").includes("!insertmacro etiudaProbeMake \"$etiudaStage\"");
  return { ok: eachLogged && wrote && quiet && place && noOther && probes, eachLogged, sites: sites.length, bad, wrote, quiet, place, noOther, probes, text };
};
const fl1 = failLog(NSH);
check(fl1.ok, "im12a every failure path of the install writes the failure log (the code, what it could not open or make, Windows' code where the"
  + " step has one, the time) in the temp folder, appended and nowhere beside the installer, immediately before it sets its code and quits;"
  + " nothing else writes it, and a log that cannot be opened ends nothing", JSON.stringify(Object.assign({}, fl1, { text: undefined })));
{
  const dropOne = NSH.replace("    !insertmacro etiudaFailLog 20 \"$INSTDIR is a drive root\" \"none\"\n", "");
  check(dropOne !== NSH && !failLog(dropOne).ok, "im12 control: the drive root's failure not logged reads red");
  const cleanLogs = NSH.replace("  ${If} $1 == \"1\" # plant:walk-after-22\n", "  !insertmacro etiudaFailLog 22 \"x\" \"none\"\n  ${If} $1 == \"1\" # plant:walk-after-22\n");
  check(cleanLogs !== NSH && !failLog(cleanLogs).ok, "im12 control: a log written on the path of a stage that is whole reads red");
  const beside = NSH.replace("FileOpen $R0 \"$TEMP\\${ETIUDA_FAIL_LOG}\" a", "FileOpen $R0 \"$EXEDIR\\${ETIUDA_FAIL_LOG}\" a");
  check(beside !== NSH && !failLog(beside).ok, "im12 control: the log beside the installer instead of in the temp folder reads red");
  const trunc = NSH.replace("FileOpen $R0 \"$TEMP\\${ETIUDA_FAIL_LOG}\" a", "FileOpen $R0 \"$TEMP\\${ETIUDA_FAIL_LOG}\" w");
  check(trunc !== NSH && !failLog(trunc).ok, "im12 control: the log opened for writing over, losing an earlier failure's lines, reads red");
  const noWin = NSH.replace("    FileWrite $R0 \"windows: ${WIN}$\\r$\\n$\\r$\\n\"\n", "");
  check(noWin !== NSH && !failLog(noWin).ok, "im12 control: the log without Windows' code reads red");
}

/* ---- THE OLD etiuda: LINK: no build registers the scheme, and an install or upgrade takes an earlier build's key away while it still
   opens this desk, read from the script and never from a registry ---- */
const linkScript = nsh => {
  const writes = (nsh.match(/WriteRegStr [A-Z_]+ "Software\\Classes\\etiuda[\\"]/g) || []).length;
  const guard = ctx => "  ReadRegStr $0 " + ctx + " \"Software\\Classes\\etiuda\\shell\\open\\command\" \"\"\n"
    + "  ${If} $0 == `\"$INSTDIR\\${APP_EXECUTABLE_FILENAME}\" \"%1\"`\n    DeleteRegKey " + ctx + " \"Software\\Classes\\etiuda\"";
  const at = nsh.indexOf("!ifmacrodef registerFileAssociations\n" + guard("SHELL_CONTEXT"));
  const both = at >= 0 && nsh.indexOf(guard("HKCU"), at) > at;
  return { ok: writes === 0 && both, writes, guarded: both };
};
const lk = linkScript(NSH);
check(lk.ok, "im14a the install writes no etiuda: scheme, and removes an earlier build's key from the machine and from the installing account only"
  + " while it still opens this desk's program: writes " + lk.writes + ", guarded removal " + (lk.guarded ? "present" : "absent"), JSON.stringify(lk));
{
  const written = NSH.replace("  ReadRegStr $0 SHELL_CONTEXT \"Software\\Classes\\etiuda\\shell\\open\\command\" \"\"\n",
    "  WriteRegStr SHELL_CONTEXT \"Software\\Classes\\etiuda\" \"\" \"URL:etiuda\"\n  ReadRegStr $0 SHELL_CONTEXT \"Software\\Classes\\etiuda\\shell\\open\\command\" \"\"\n");
  check(written !== NSH && !linkScript(written).ok, "im14 control: the install writing the scheme again reads red");
  const bare = NSH.replace("  ${If} $0 == `\"$INSTDIR\\${APP_EXECUTABLE_FILENAME}\" \"%1\"`\n    DeleteRegKey SHELL_CONTEXT \"Software\\Classes\\etiuda\"",
    "  ${If} 1 == 1\n    DeleteRegKey SHELL_CONTEXT \"Software\\Classes\\etiuda\"");
  check(bare !== NSH && !linkScript(bare).ok, "im14 control: the removal made with no look at whose key it is reads red");
}
{
  const builder = read("electron-builder.js");
  check(!/\bprotocols\s*:/.test(builder) && !/x-scheme-handler\/etiuda/.test(builder), "im14b electron-builder.js declares no URL scheme for the desk");
  const again = builder.replace("  win: {", "  protocols: [{ name: \"Etiuda\", schemes: [\"etiuda\"] }],\n  win: {");
  check(again !== builder && /\bprotocols\s*:/.test(again), "im14 control: a scheme declared again reads as a protocols entry");
}

/* ---- im13: the hosted runner's own rules, sliced out of tools/runner/installer-legs.mjs (which refuses to run off a runner) ---- */
const LEGS = read("tools/runner/installer-legs.mjs");
const fnText = (src, name) => (new RegExp("\\nfunction " + name + "\\([\\s\\S]*?\\n\\}\\n").exec(src) || [])[0] || "";
const constLine = (src, name) => (new RegExp("\\nconst " + name + " = [^\\n]*\\n").exec(src) || [])[0] || "";
/* `src` with the one line holding plant:<mark> replaced by `line`, or null where the mark is not on exactly one line. */
const liftLine = (src, mark, line) => {
  const re = new RegExp("plant:" + mark + "(?![\\w-])");
  const ls = src.split("\n"), at = ls.map((l, i) => (re.test(l) ? i : -1)).filter(i => i >= 0);
  if (at.length !== 1) return null;
  ls[at[0]] = line;
  return ls.join("\n");
};

/* im13a: the uninstall's end. The watcher starts 3 s before the spawn, as rnrRun starts it, one sample a second; t is the watcher's
   own clock, w the wall clock. Ten empty samples with no window are not an end, nor is a window seen only before the spawn, nor three
   empty samples that begin before the minimum; a window and then three empty samples past it are; no window within the bound is a fault. */
const SPAWN = 1700000000000;
const smp = (atS, wins, others, setup) => ({ t: Math.round((atS + 3) * 10) / 10, w: SPAWN + Math.round(atS * 1000), setup: setup || 0, others: others || 0, wins: wins || 0, wpp: wins ? 1 : 0, hung: 0 });
const run = (from, to, f) => { const out = []; for (let s = from; s <= to + 1e-9; s += 1) out.push(f(s)); return out; };
const unEnd = src => {
  let fn = null;
  try { fn = new Function(constLine(src, "UN_END") + fnText(src, "uninstallEnd") + "\nreturn uninstallEnd;")(); } catch (e) { return { ok: false, why: "unread: " + e.message }; }
  const pre = run(-2.5, -0.5, () => smp(0));
  const cases = {
    noWindowTen: fn(pre.concat(run(0.5, 9.5, s => smp(s))), SPAWN) === false,
    slowFirstWindowEarly: fn(pre.concat(run(0.5, 5.5, s => smp(s))), SPAWN) === false,
    slowFirstWindowDone: fn(pre.concat(run(0.5, 5.5, s => smp(s)), run(6.5, 8.5, s => smp(s, 1, 1, 0)), run(9.5, 11.5, s => smp(s))), SPAWN) === true,
    quietBeforeMinimum: fn(pre.concat([smp(0.5, 1, 1, 1)], run(1.5, 3.5, s => smp(s))), SPAWN) === false,
    quietPastMinimum: fn(pre.concat([smp(0.5, 1, 1, 1)], run(1.5, 7.5, s => smp(s))), SPAWN) === true,
    windowOnlyBeforeSpawn: fn([smp(-2.5, 1), smp(-1.5, 1)].concat(run(0.5, 9.5, s => smp(s))), SPAWN) === false,
    processLeft: fn(pre.concat([smp(0.5, 1, 1, 1)], run(1.5, 9.5, s => smp(s, 0, 1, 0))), SPAWN) === false,
    noWindowBound: /no window/.test(String(fn(pre.concat(run(0.5, 61.5, s => smp(s, 0, 1, 0))), SPAWN))),
  };
  const off = Object.keys(cases).filter(k => !cases[k]);
  return { ok: !off.length, why: off.join(",") };
};
const ue = unEnd(LEGS);
check(ue.ok, "im13a the uninstall's end counts only samples after the spawn: ten empty samples with no window are not an end, nor a window seen"
  + " only before the spawn, nor three empty samples beginning before the minimum; a window seen, then three empty samples past it, are; a"
  + " first window slower than 4 s is waited for; no window within the bound ends it as a fault", ue.why);
{
  const lifted = liftLine(LEGS, "un-end-window-seen", "  const seen = 0;");
  check(!!lifted && !unEnd(lifted).ok, "im13a control: an end with no window ever seen reads red");
  const early = liftLine(LEGS, "un-end-after-spawn", "  const after = samples;");
  check(!!early && !unEnd(early).ok, "im13a control: samples from before the spawn counted reads red");
}

/* im13g: a silent uninstall (/S) shows no window, so it ends on the quiet rule alone, still counted from the spawn, and never meets the
   no-window fault; but only once it was seen running, in a sample after the spawn, or its stub ended 0. A stub that ended with another
   code before anything of it was seen is a fault naming the code, and so is a stub that ended with a code other than 0 once it was
   seen; an exception code is left to the phase, which names it. The reinstall legs' uninstall passes /S to it only where its arguments
   carry it (the entry's UninstallString does not), and the exit as rnrRun saw it. */
const unSilent = src => {
  let fn = null;
  try { fn = new Function(constLine(src, "UN_END") + constLine(src, "rnrCrashCode") + fnText(src, "uninstallEnd") + "\nreturn uninstallEnd;")(); } catch (e) { return { ok: false, why: "unread: " + e.message }; }
  const pre = run(-2.5, -0.5, () => smp(0));
  const running = { exited: false, code: null }, clean = { exited: true, code: 0 }, refused = { exited: true, code: 2 }, crashed = { exited: true, code: 0xC0000005 };
  const seen = pre.concat([smp(0.5, 0, 0, 1)], run(1.5, 9.5, s => smp(s)));
  const ten = pre.concat(run(0.5, 9.5, s => smp(s)));
  const cases = {
    nothingSeen: fn(ten, SPAWN, true, running) === false,
    cleanExit: fn(ten, SPAWN, true, clean) === true,
    seenRunning: fn(pre.concat([smp(0.5, 0, 0, 1)], run(1.5, 9.5, s => smp(s))), SPAWN, true, running) === true,
    seenOnlyBeforeSpawn: fn([smp(-2.5, 0, 1, 1)].concat(run(0.5, 9.5, s => smp(s))), SPAWN, true, running) === false,
    refusedUnseen: /code 2/.test(String(fn(ten, SPAWN, true, refused))),
    refusedSeen: /^the uninstaller ended with code 2$/.test(String(fn(seen, SPAWN, true, refused))),
    refusedSeenEarly: /code 2/.test(String(fn(pre.concat([smp(0.5, 0, 0, 1), smp(1.5, 0, 0, 1)]), SPAWN, true, refused))),
    crashedSeen: fn(seen, SPAWN, true, crashed) === true,
    quietBeforeMinimum: fn(pre.concat(run(0.5, 3.5, s => smp(s))), SPAWN, true, clean) === false,
    beforeSpawnOnly: fn(run(-5.5, -0.5, () => smp(0)), SPAWN, true, running) === false,
    processLeft: fn(pre.concat(run(0.5, 9.5, s => smp(s, 0, 1, 0))), SPAWN, true, running) === false,
    noWindowFault: fn(pre.concat(run(0.5, 61.5, s => smp(s, 0, 1, 0))), SPAWN, true, running) === false,
    drivenUnchanged: fn(ten, SPAWN, false, clean) === false,
    wired: /const silent = unArgs\.indexOf\("\/S"\) >= 0;/.test(src) && /=> uninstallEnd\(smp, spawnMs, silent, \{ exited, code \}\)/.test(src)
      && /o\.finished\(s, exited, t0, code\)/.test(src),
  };
  const off = Object.keys(cases).filter(k => !cases[k]);
  return { ok: !off.length, why: off.join(",") };
};
const us = unSilent(LEGS);
check(us.ok, "im13g a silent uninstall ends on three empty samples from 5 s after the spawn with no window wanted and no no-window fault,"
  + " once it was seen running after the spawn or its stub ended 0; a stub ending with another code is a fault naming it, seen or not, an"
  + " exception left to the phase; a driven one"
  + " still wants its window; the reinstall legs pass silent only where the uninstaller's arguments carry /S", us.why);
{
  const lifted = liftLine(LEGS, "un-end-silent", "  const driven = true;");
  check(!!lifted && !unSilent(lifted).ok, "im13g control: a silent uninstall held to the window rule reads red");
  const unseen = liftLine(LEGS, "un-end-silent-ran", "  const ran = true;");
  check(!!unseen && !unSilent(unseen).ok, "im13g control: a silent uninstall ended though nothing of it ran reads red");
  const code = liftLine(LEGS, "un-end-silent-code", "    const failed = false;");
  check(!!code && !unSilent(code).ok, "im13g control: a silent stub ending with code 2 after it was seen taken as done reads red");
}

/* im13b: the uninstaller's processes, one pattern read by the watcher, the stop after a phase and the temporary copy's helper. */
const unNames = src => {
  let re = null;
  try { re = new RegExp(new Function(constLine(src, "UN_COPY") + "\nreturn UN_COPY;")(), "i"); } catch (e) { return { ok: false, why: "unread: " + e.message }; }
  const takes = ["Un.exe", "Un_A.exe", "Au_.exe", "old-uninstaller.exe"].filter(n => !re.test(n));
  const leaves = ["Uninstall Etiuda Test Service.exe", "Etiuda.exe", "powershell.exe", "Unrelated.exe"].filter(n => re.test(n));
  const sites = [/\$_\.Name -match '" \+ UN_COPY \+ "'/, /\$_\.Name -match '\$\{UN_COPY\}'/, /new RegExp\(UN_COPY, "i"\)/].filter(r => !r.test(src));
  const stray = /Un_\[A-Z\]\)/.test(src.replace(constLine(src, "UN_COPY"), "")) || /\(Un\|Un_/.test(src);
  return { ok: !takes.length && !leaves.length && !sites.length && !stray, why: "missed " + takes.join(",") + "; taken " + leaves.join(",") + "; sites " + sites.length + "; stray " + stray };
};
const un = unNames(LEGS);
check(un.ok, "im13b the uninstaller's temporary copy is found by one pattern, Un.exe with Un_A.exe, Au_.exe and old-uninstaller.exe, and never the"
  + " uninstaller the entry names: the watcher, the stop after a phase and the copy's helper all read it", un.why);
{
  const old = liftLine(LEGS, "un-copy-names", "const UN_COPY = \"^(old-uninstaller|Au_|Un_[A-Z])\";");
  check(!!old && !unNames(old).ok, "im13b control: the pattern without Un.exe reads red");
}

/* im13e: a process of the uninstaller's name counts only within the tree of the stub this phase started, so an unrelated Un.exe is
   neither waited for nor stopped. Update-Family keeps the pids it admitted with their creation times across snapshots; it is run here,
   tick by tick, over the cases a reused pid makes: the stub ending and a stranger taking its pid, first seen with or without a child,
   whose child outlives it; a dead parent whose child lives on; a stub never seen alive; a pid held from before the spawn, with or without
   a child; a copy run from the temp folder, an 8.3 name on either side, whose parent ended unseen; and the helper's single snapshot with
   no spawn time; once with creation times as numbers and once as the DateTime values CIM gives. The watcher and the helper both read it beside UN_COPY. */
/* Built as the runner builds it, UN_COPY's pattern written in. */
const familyText = src => {
  const raw = (/\nconst UN_FAMILY_PS = String\.raw`([\s\S]*?)`;\n/.exec(src) || [])[1] || "";
  return raw ? tryOr(() => new Function(constLine(src, "UN_COPY") + "\nreturn String.raw`" + raw + "`;")(), "") : "";
};
const FAMILY_TICKS = {
  /* stub 100 spawned at 1000000: its copy 101, an older 102 naming it, an unrelated 200; then 100 ends and 101 has a child; then a stranger
     takes pid 100 and has a child, 101 ends and its child has one; then a stranger takes pid 101 and has a child, while a child 101 made
     before it ended is seen for the first time */
  A: { root: 100, since: 1000000, want: "100,101|101,103|103,105|103,105,107", ticks: [
    [[100, 1, 1000500], [101, 100, 1000800], [200, 1, 900000], [102, 100, 999000]],
    [[101, 100, 1000800], [103, 101, 1001000], [200, 1, 900000]],
    [[100, 1, 1005000], [104, 100, 1005500], [103, 101, 1001000], [105, 103, 1006000]],
    [[101, 1, 1007000], [106, 101, 1007500], [107, 101, 1002000], [103, 101, 1001000], [105, 103, 1006000]]] },
  /* stub 300 never seen alive: its copy, made at once, counts; a child of that pid made long after does not, nor a stranger's */
  B: { root: 300, since: 1000000, want: "301|301", ticks: [
    [[301, 300, 1000700], [302, 300, 1030000]],
    [[300, 1, 1040000], [303, 300, 1040500], [301, 300, 1000700]]] },
  /* pid 400 first seen held by a process made before the spawn: it and its children are not the stub's */
  C: { root: 400, since: 1000000, want: "|", ticks: [[[400, 1, 500], [401, 400, 600]], [[400, 1, 500], [402, 400, 1000900]]] },
  /* the helper's single snapshot, no spawn time */
  D: { root: 500, since: 0, want: "500,501", ticks: [[[500, 1, 123], [501, 500, 200], [502, 1, 300]]] },
  /* stub 600 never seen alive, its pid first seen held by a stranger made 30 s after the spawn: the copy made at once counts; the
     stranger's child does not, nor once the stranger has ended, nor a child of that pid made after the window and first seen late */
  E: { root: 600, since: 1000000, want: "602|602", ticks: [
    [[600, 1, 1030000], [601, 600, 1031000], [602, 600, 1000500]],
    [[601, 600, 1031000], [602, 600, 1000500], [603, 600, 1032000], [604, 600, 1020000]]] },
  /* stub 700 seen alive with its copy; then a stranger takes pid 700 and has a child; then the stranger ends and its child lives on */
  F: { root: 700, since: 1000000, want: "700,701|701|701", ticks: [
    [[700, 1, 1000500], [701, 700, 1000800]],
    [[700, 1, 1005000], [701, 700, 1000800], [702, 700, 1005500]],
    [[701, 700, 1000800], [702, 700, 1005500]]] },
  /* stub 800 and its copy Au_.exe both ended before the first sample: the copy's copy under the temp folder, made after the spawn, counts
     with its child, whatever the case of its path; one elsewhere, one made 3 s before the spawn, and one in a folder that only begins with
     the temp folder's name do not */
  G: { root: 800, since: 1000000, temp: "C:\\T\\", want: "802,803", ticks: [
    [[802, 801, 1000900, "Un_A.exe", "c:\\t\\~nsuA.tmp\\Un_A.exe"], [803, 802, 1001000, "helper.exe", "C:\\T\\x\\helper.exe"],
      [804, 1, 1000950, "Un_A.exe", "C:\\Other\\Un_A.exe"], [805, 1, 997000, "Au_.exe", "C:\\T\\~nsuB.tmp\\Au_.exe"],
      [806, 1, 1000500, "Un_A.exe", "C:\\Temp2\\Un_A.exe"]]] },
  /* stub 710 seen alive with its copy; then a stranger takes pid 710 and is seen with no child; then it has a child and ends */
  I: { root: 710, since: 1000000, want: "710,711|711|711", ticks: [
    [[710, 1, 1000500], [711, 710, 1000800]],
    [[710, 1, 1005000], [711, 710, 1000800]],
    [[711, 710, 1000800], [712, 710, 1005500]]] },
  /* pid 410 first seen held, with no child, by a process made before the spawn; then it has a child within the window and ends */
  J: { root: 410, since: 1000000, want: "|", ticks: [[[410, 1, 500]], [[412, 410, 1000900]]] },
  /* a hosted uninstall on the real clock (milliseconds past an Int32): stub 4388 ended before the first sample, its copy Un.exe 5168 runs */
  K: { root: 4388, since: 1796743969100, want: "5168|5168", ticks: [
    [[5168, 4388, 1796743969600, "Un.exe", "C:\\Users\\RUNNER~1\\AppData\\Local\\Temp\\~nsu1.tmp\\Un.exe"]],
    [[5168, 4388, 1796743969600, "Un.exe", "C:\\Users\\RUNNER~1\\AppData\\Local\\Temp\\~nsu1.tmp\\Un.exe"]]] },
  /* the same copy with no spawn time to measure it from does not count */
  H: { root: 900, since: 0, temp: "C:\\T\\", want: "", ticks: [[[902, 901, 1000900, "Un_A.exe", "C:\\T\\~nsuA.tmp\\Un_A.exe"]]] },
};
/* Two cases on a real folder with a long name, read through its 8.3 short name, as a hosted runner's TEMP is (RUNNER~1): the temp folder
   short and the copy's path long, then the other way round; the copy itself is gone, so only its folders can be read, and its parent, an
   Au_.exe, ended unseen. */
if (process.platform === "win32") {
  const base = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), "etiuda-im13e-")));
  process.on("exit", () => { try { fs.rmSync(base, { recursive: true, force: true }); } catch (e) { /* left to the temp folder */ } });
  const long = path.join(base, "Long Temp Folder Name");
  fs.mkdirSync(path.join(long, "~nsu2.tmp"), { recursive: true });
  const r = spawnSync("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", "(New-Object -ComObject Scripting.FileSystemObject).GetFolder('"
    + long.replace(/'/g, "''") + "').ShortPath"], { encoding: "utf8", windowsHide: true, timeout: 60000 });
  const short = String(r.stdout || "").trim() || long;
  if (short.toLowerCase() === long.toLowerCase()) { notRun += 1; console.log("  --   im13e's 8.3 cases not run: this volume makes no short names"); }
  FAMILY_TICKS.L = { root: 1100, since: 1796743969100, temp: short + "\\", want: "1101", ticks: [[[1101, 1150, 1796743969900, "Un_A.exe", path.join(long, "~nsu2.tmp", "Un_A.exe")]]] };
  FAMILY_TICKS.M = { root: 1200, since: 1796743969100, temp: long + "\\", want: "1201", ticks: [[[1201, 1250, 1796743969900, "Un.exe", short + "\\~nsu2.tmp\\Un.exe"]]] };
}
const familyRun = fam => {
  if (process.platform !== "win32") return "not run";
  const data = JSON.stringify(Object.fromEntries(Object.entries(FAMILY_TICKS).map(([k, v]) => [k, { root: v.root, since: v.since,
    temp: v.temp || "", ticks: v.ticks.map(t => t.map(([id, parent, born, name, exe]) => ({ ProcessId: id, ParentProcessId: parent, CreationDate: born,
      Name: name || "", ExecutablePath: exe || "" }))) }])));
  const script = fam + "\n$d = '" + data + "' | ConvertFrom-Json\n"
    + "function Run-Case($c, [bool]$AsDate) { $st = @{ known = @{}; taken = @{}; rootSet = $false; virtual = $false; rootConfirmed = $false }; $out = @()\n"
    + "  foreach ($t in $c.ticks) { $procs = @($t | ForEach-Object { $b = $_.CreationDate; if ($AsDate) { $b = [DateTimeOffset]::FromUnixTimeMilliseconds([long]$b).LocalDateTime }\n"
    + "    [pscustomobject]@{ ProcessId = $_.ProcessId; ParentProcessId = $_.ParentProcessId; CreationDate = $b; Name = $_.Name; ExecutablePath = $_.ExecutablePath } })\n"
    + "    $m = Update-Family $procs ([int]$c.root) ([long]$c.since) $st ([string]$c.temp); $out += (@($m.Keys | Sort-Object) -join ',') }\n"
    + "  $out -join '|' }\n"
    + "$r = @(); foreach ($asDate in @($false, $true)) { foreach ($k in @(" + Object.keys(FAMILY_TICKS).map(k => "'" + k + "'").join(", ") + ")) { $r += ($k + '=' + (Run-Case $d.$k $asDate)) } }; $r -join ';'";
  const r = spawnSync("powershell.exe", ["-NoProfile", "-NonInteractive", "-EncodedCommand", Buffer.from(script, "utf16le").toString("base64")], { encoding: "utf8", windowsHide: true, timeout: 60000 });
  /* Any error PowerShell wrote reads red; its progress records, in the same stream, do not. */
  const err = String(r.stderr || "").trim();
  const said = /^#< CLIXML/.test(err) ? (err.match(/<S S="Error">[^<]*/g) || []).join(" ") : err;
  return said ? "an error: " + said.slice(0, 300) : String(r.stdout || "").trim() || "no answer";
};
const FAMILY_WANT = [0, 1].map(() => Object.entries(FAMILY_TICKS).map(([k, v]) => k + "=" + v.want).join(";")).join(";");
const famRule = src => {
  const fam = familyText(src);
  if (!fam) return { ok: false, why: "no UN_FAMILY_PS" };
  const wired = {
    watcher: src.indexOf("${UN_FAMILY_PS}") > 0 && src.indexOf("($_.Name -match '${UN_COPY}' -and $fam.ContainsKey([int]$_.ProcessId))") > 0
      && /\$fstate = @\{ known = @\{\}; taken = @\{\}; rootSet = \$false; virtual = \$false; rootConfirmed = \$false \}/.test(src)
      && /\$fam = Update-Family \$all \$stub \$since \$fstate \(\[IO\.Path\]::GetTempPath\(\)\)/.test(src),
    helper: /tempun: \["param\(\[int\]\$Parent, \[int\]\$Win, \[long\]\$Since\)", UN_FAMILY_PS,/.test(src)
      && /\$fam = Update-Family \$all \$Parent \$Since @\{ known = @\{\}; taken = @\{\}; rootSet = \$false; virtual = \$false; rootConfirmed = \$false \} \(\[IO\.Path\]::GetTempPath\(\)\)/.test(src)
      && src.indexOf("$_.Name -match '\" + UN_COPY + \"' -and ($fam.ContainsKey([int]$_.ProcessId) -or") > 0
      && /"-Since", String\(since \|\| 0\)/.test(src) && /stopTempUninstaller\(child\.pid, d && d\.pid, spawnedAt\)/.test(src),
    pidFile: /const child = spawn\(exe, args[^\n]*\n(\s*\/\*[^\n]*\*\/\n)?\s*fs\.writeFileSync\(pidFile, child\.pid \+ " " \+ t0 \+ "\\n"\)/.test(src) && /"-PidFile", pidFile/.test(src),
  };
  const off = Object.keys(wired).filter(k => !wired[k]);
  const ran = off.length ? "" : familyRun(fam);
  const ok = !off.length && (process.platform !== "win32" || ran === FAMILY_WANT);
  return { ok, why: off.join(",") || ran, ran };
};
if (process.platform !== "win32") { notRun += 1; console.log("  --   im13e's Update-Family run not run: PowerShell is Windows's"); }
const famWired = famRule(LEGS);
check(famWired.ok, "im13e the uninstaller's processes are UN_COPY's names within the tree of the stub this phase started (the watcher reads"
  + " the stub's pid and spawn time from the file rnrRun writes at the spawn; the helper from its caller): admitted pids are kept with their"
  + " creation times, so a stranger on a reused pid and its children stay out, a child outlives its dead parent, a stub never seen alive"
  + " keeps only the copy it made at once, a stranger once seen on a pid admits no later child of that pid even after it ends, and a pid"
  + " held from before the spawn is no stub; a copy run from under the temp folder after the spawn counts though its parent ended unseen;"
  + " on the real millisecond clock a stub never seen keeps the copy it made at once; an 8.3 short name on either side is the long one: " + famWired.ran, famWired.why);
{
  const loose = LEGS.replace("($_.Name -match '${UN_COPY}' -and $fam.ContainsKey([int]$_.ProcessId))", "($_.Name -match '${UN_COPY}')");
  check(loose !== LEGS && !famRule(loose).ok, "im13e control: the watcher taking any process of the name reads red");
  if (process.platform === "win32") {
    const stranger = liftLine(LEGS, "family-stranger", "");
    check(!!stranger && !famRule(stranger).ok, "im13e control: a child of a stranger on a reused pid admitted reads red");
    const born = liftLine(LEGS, "family-born", "  foreach ($id in @($known.Keys)) { if ($by[[int]$id]) { $members[[int]$id] = 1 } }");
    check(!!born && !famRule(born).ok, "im13e control: a pid counted whoever holds it now reads red");
    const window = liftLine(LEGS, "family-root-window", "    $known[$Root] = $b; $State.rootConfirmed = $true");
    check(!!window && !famRule(window).ok, "im13e control: a stub's pid taken whenever its holder was made reads red");
    const late = liftLine(LEGS, "family-root-late", "      if ($q -eq $Root -and $State.virtual -and $Since -gt 0 -and $b -gt $Since + 15000) { continue }");
    check(!!late && !famRule(late).ok, "im13e control: the window on the stub's children dropped once its pid is seen held by a stranger reads red");
    const orphan = liftLine(LEGS, "family-temp-copy", "");
    check(!!orphan && !famRule(orphan).ok, "im13e control: a copy under the temp folder whose parent ended unseen left out reads red");
    const prefix = LEGS.replace("(Get-LongPath $Temp).TrimEnd('\\') + '\\'", "(Get-LongPath $Temp).TrimEnd('\\')");
    check(prefix !== LEGS && !famRule(prefix).ok, "im13e control: a folder that only begins with the temp folder's name taken for it reads red");
    const int32 = liftLine(LEGS, "family-seed-long", "  if ($Root -gt 0 -and -not $State.rootSet) { $State.rootSet = $true; $State.virtual = $true; $known[$Root] = [long][Math]::Max(0, $Since - 2000) }");
    const int32Run = int32 ? famRule(int32) : { ok: true, why: "" };
    check(!!int32 && !int32Run.ok && /an error: [\s\S]*Int32/.test(int32Run.why), "im13e control: the stub's seed taken by Max(0, ...), which throws on a real"
      + " clock, reads red and names the error");
    const asWritten = liftLine(LEGS, "family-long-path", "");
    check(!!asWritten && !famRule(asWritten).ok, "im13e control: an 8.3 segment compared as written reads red");
  } else { notRun += 8; console.log("  --   im13e's controls not run: PowerShell is Windows's"); }
}

/* im13f: in the uninstall phase a window titled Uninstall counts, and is pressed, only where its process is the stub or a descendant of
   it (Get-Family above); the Setup phases keep every Setup window by title, which is how a second Setup is seen. */
const ownWins = src => {
  const watch = (/\nconst RNR_PS = String\.raw`([\s\S]*?)\n`;\n/.exec(src) || [])[1] || "";
  const at = watch.indexOf("[void][RW]::GetWindowThreadProcessId($h, [ref]$wp)");
  const skip = watch.indexOf("if ($Own -eq \"family\" -and -not $fam.ContainsKey([int]$wp)) { continue }", at);
  const counted = watch.indexOf("$wins += $w", at);
  const wired = {
    param: /\[string\]\$Own = ""/.test(watch),
    skipBeforeCount: at > 0 && skip > at && counted > skip,
    passed: /"-Own", o\.ownWindows \? "family" : ""/.test(src),
    uninstall: /p \+ "uninstall", un, unArgs, \{[^\n]*ownWindows: true/.test(src),
    setupByTitle: !/setupOpts = \(b\) => \(\{[^\n]*ownWindows/.test(src),
  };
  const off = Object.keys(wired).filter(k => !wired[k]);
  return { ok: !off.length, why: off.join(",") };
};
const ow = ownWins(LEGS);
check(ow.ok, "im13f the uninstall phase counts and presses only windows of the stub's own process tree; the Setup phases count every Setup"
  + " window by title", ow.why);
{
  const lifted = liftLine(LEGS, "un-own-windows", "");
  check(!!lifted && !ownWins(lifted).ok, "im13f control: a window of any process titled Uninstall counted reads red");
}

/* im13h: the runner's wiring reaches the helpers above. rnrRun takes its clock on the line before the spawn and hands it to the end rule;
   short-stage's verdict holds failLogSays's; Windows Error Reporting is asked by the shared pattern, not a list of names of its own. */
const wiring = src => {
  const body = (/\nasync function rnrRun\([\s\S]*?\n\}\n/.exec(src) || [])[0] || "";
  const leg = (/\nasync function shortStage\([\s\S]*?\n\}\n/.exec(src) || [])[0] || "";
  const wer = (/\nconst RNR_WER_PS = String\.raw`([\s\S]*?)\n`;\n/.exec(src) || [])[1] || "";
  const cases = {
    clockAtSpawn: /\n  const t0 = Date\.now\(\)[^\n]*\n  const child = spawn\(exe, args/.test(body) && /o\.finished\(s, exited, t0, code\)/.test(body),
    legUsesSaid: /failLogSays\(logText, logFrom, \{ code: 23, product: PRODUCT, file: leftOut \}\)/.test(leg) && /\n  const ok = [^\n;]*&& said\.ok;/.test(leg),
    werByPattern: /rnrWer\(since, [^\n]*, UN_COPY\)/.test(body) && !/"Un_A\.exe"|"Au_\.exe"|"Un\.exe"/.test(body)
      && /\[string\]\$Pattern/.test(wer) && /-match \$Pattern/.test(wer) && /function rnrWer\(since, names, pattern\)/.test(src) && /"-Pattern", pattern/.test(src),
  };
  const off = Object.keys(cases).filter(k => !cases[k]);
  return { ok: !off.length, why: off.join(",") };
};
const wr = wiring(LEGS);
check(wr.ok, "im13h the runner's wiring: rnrRun's clock is taken at the spawn and handed to the end rule, short-stage's verdict holds"
  + " failLogSays's for this build's product and the file it left out, and Windows Error Reporting is asked by UN_COPY", wr.why);
{
  const late = LEGS.replace("o.finished(s, exited, t0, code)", "o.finished(s, exited, 0, code)");
  check(late !== LEGS && !wiring(late).ok, "im13h control: the end rule handed another clock reads red");
  const unsaid = LEGS.replace("!facts.staged && said.ok;", "!facts.staged;");
  check(unsaid !== LEGS && !wiring(unsaid).ok, "im13h control: short-stage's verdict without the log's reads red");
  const listed = LEGS.replace(", UN_COPY)", ")");
  check(listed !== LEGS && !wiring(listed).ok, "im13h control: Windows Error Reporting asked without the pattern reads red");
}

/* im13i: the small readings the legs stand on. The programs an event names are whole names in any case, never a bracket with them, read
   by WER_EXE in JavaScript and, on Windows, by .NET as the event script reads it; the watcher's wall clock is this process's; the failure
   log is read a byte a character, so the size taken before the run cuts it at a block's edge whatever an earlier block holds; the temp
   folder is the one Windows gives a child (TMP, then TEMP). */
const WER_MESSAGES = [
  ["Faulting application name: Au_.exe, version: 3.0.0.0, time stamp: 0x5f000000", "Au_.exe"],
  ["The program (Au_.exe) version 3.0.0.0 stopped interacting with Windows and was closed.", "Au_.exe"],
  ["Faulting module path: C:\\Users\\a\\AppData\\Local\\Temp\\~nsu.tmp\\UN_A.EXE", "UN_A.EXE"],
  ["a.exe1 and b.exes are no programs", ""],
  ["\"C:\\Program Files\\Etiuda\\Uninstall Etiuda Test Service.exe\" /currentuser", "Service.exe"],
];
const readings = src => {
  const exe = tryOr(() => new Function(constLine(src, "WER_EXE") + "\nreturn WER_EXE;")(), "");
  const unCopy = tryOr(() => new RegExp(new Function(constLine(src, "UN_COPY") + "\nreturn UN_COPY;")(), "i"), null);
  const wer = (/\nconst RNR_WER_PS = String\.raw`([\s\S]*?)\n`;\n/.exec(src) || [])[1] || "";
  const watch = (/\nconst RNR_PS = String\.raw`([\s\S]*?)\n`;\n/.exec(src) || [])[1] || "";
  const names = m => (exe ? String(m).match(new RegExp(exe, "gi")) || [] : []).join(",");
  const cases = {};
  cases.werNames = !!exe && WER_MESSAGES.every(([m, want]) => names(m) === want);
  cases.copyFound = !!unCopy && unCopy.test(names(WER_MESSAGES[1][0])) && unCopy.test(names(WER_MESSAGES[2][0]));
  cases.werScript = wer.indexOf("[regex]::Matches($m, '${WER_EXE}', 'IgnoreCase')") > 0;
  if (process.platform === "win32" && exe) {
    const ps = "$p = '" + exe.replace(/'/g, "''") + "'\n" + WER_MESSAGES.map(([m]) => "(@([regex]::Matches('" + m.replace(/'/g, "''") + "', $p, 'IgnoreCase') | ForEach-Object { $_.Value }) -join ',')").join("\n")
      + "\n[DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds()";
    const before = Date.now();
    const r = spawnSync("powershell.exe", ["-NoProfile", "-NonInteractive", "-EncodedCommand", Buffer.from(ps, "utf16le").toString("base64")], { encoding: "utf8", windowsHide: true, timeout: 60000 });
    const lines = String(r.stdout || "").split(/\r?\n/);
    cases.dotNetNames = WER_MESSAGES.every(([, want], i) => (lines[i] || "").trim() === want);
    const psNow = Number(lines[WER_MESSAGES.length]);
    cases.watchClock = /w = \[DateTimeOffset\]::UtcNow\.ToUnixTimeMilliseconds\(\)/.test(watch) && psNow >= before - 1000 && psNow <= Date.now() + 1000;
  } else cases.watchClock = /w = \[DateTimeOffset\]::UtcNow\.ToUnixTimeMilliseconds\(\)/.test(watch);
  const readText = tryOr(() => new Function("fs", fnText(src, "failLogText") + "\nreturn failLogText;")(fs), null);
  const says = tryOr(() => new Function(fnText(src, "failLogBlocks") + fnText(src, "failLogSays") + "\nreturn failLogSays;")(), null);
  if (readText && says) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "etiuda-im13i-"));
    try {
      const older = Buffer.concat([Buffer.from("Etiuda Test Service setup stopped\r\ntime: 1999-03-04 05:06:07\r\ncode: 24\r\nstep: C:\\U"),
        Buffer.from("\u017c\u00f3\u0142w", "utf8"), Buffer.from(" stays open elsewhere\r\nwindows: 32\r\n\r\n")]);
      const mine = Buffer.from("Etiuda Test Service setup stopped\r\ntime: 1999-03-04 05:06:08\r\ncode: 23\r\nstep: Etiuda.exe is not there\r\nwindows: none\r\n\r\n");
      const file = path.join(dir, "etiuda-setup-failure.log");
      fs.writeFileSync(file, Buffer.concat([older, mine]));
      cases.byteEdge = says(readText(file), older.length, { code: 23, product: "Etiuda Test Service", file: "Etiuda.exe" }).ok;
      cases.noFile = readText(path.join(dir, "absent.log")) === "";
      cases.legReads = /\n  const logText = failLogText\(log\);/.test(src);
    } finally { fs.rmSync(dir, { recursive: true, force: true }); }
  } else cases.byteEdge = false;
  const temp = tryOr(() => new Function("process", "os", constLine(src, "tempOfAccount") + "\nreturn tempOfAccount;"), null);
  const tempOf = env => tryOr(() => temp({ env }, { tmpdir: () => "D" })(), "threw");
  cases.tempFolder = !!temp && tempOf({ TMP: "A", TEMP: "B" }) === "A" && tempOf({ TEMP: "B" }) === "B" && tempOf({}) === "D";
  const off = Object.keys(cases).filter(k => !cases[k]);
  return { ok: !off.length, why: off.join(",") };
};
const rd = readings(LEGS);
check(rd.ok, "im13i the legs' small readings: an event's programs are whole names in any case and never a bracket with them, in JavaScript"
  + " and in .NET, so (Au_.exe) is the copy; the watcher's wall clock is this process's; the failure log is read a byte a character, so"
  + " this run's block is found past an earlier one holding letters outside ASCII; the temp folder is TMP, then TEMP", rd.why);
{
  const bracket = LEGS.replace(constLine(LEGS, "WER_EXE"), "\nconst WER_EXE = String.raw`[^\\s\\\\/,:\"]+\\.exe`;\n");
  check(bracket !== LEGS && !readings(bracket).ok, "im13i control: the name read with its bracket reads red");
  const utf8 = LEGS.replace("return fs.readFileSync(file, \"latin1\");", "return fs.readFileSync(file, \"utf8\");");
  check(utf8 !== LEGS && !readings(utf8).ok, "im13i control: the log read as UTF-8 reads red");
  const tempFirst = LEGS.replace("process.env.TMP || process.env.TEMP", "process.env.TEMP || process.env.TMP");
  check(tempFirst !== LEGS && !readings(tempFirst).ok, "im13i control: TEMP read before TMP reads red");
}

/* im13j: the watcher reads the stub's pid and spawn time from the file rnrRun writes at the spawn, only once the file is whole: both
   fields and the line's end. A file caught half written is read as not yet there, never as a stub with no spawn time. */
const pidRead = src => {
  const watch = (/\nconst RNR_PS = String\.raw`([\s\S]*?)\n`;\n/.exec(src) || [])[1] || "";
  const at = watch.indexOf("\n  if (-not $stub -and $PidFile");
  if (at < 0) return { ok: false, why: "no pid file read", ran: "" };
  let end = at + 1, depth = 0;
  do {
    const nl = watch.indexOf("\n", end), stop = nl < 0 ? watch.length : nl, ln = watch.slice(end, stop);
    depth += (ln.match(/\{/g) || []).length - (ln.match(/\}/g) || []).length; end = stop + 1;
  } while (depth > 0 && end < watch.length);
  const reader = watch.slice(at + 1, end);
  const writes = src.indexOf("fs.writeFileSync(pidFile, child.pid + \" \" + t0 + \"\\n\");") > 0;
  if (process.platform !== "win32") return { ok: writes, why: writes ? "" : "writer", ran: "not run" };
  const cases = { whole: "1234 1765000000000\n", noEnd: "1234 1765000000000", pidOnly: "1234", pidSpace: "1234 ", cutTime: "1234 17", empty: "", words: "abc def\n" };
  const want = "whole=1234,1765000000000;noEnd=0,0;pidOnly=0,0;pidSpace=0,0;cutTime=0,0;empty=0,0;words=0,0";
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "etiuda-im13j-"));
  try {
    let script = "$r = @()\n";
    for (const [k, v] of Object.entries(cases)) {
      const file = path.join(dir, k + ".pid"); fs.writeFileSync(file, v);
      script += "$stub = 0; $since = [long]0; $PidFile = '" + file.replace(/'/g, "''") + "'\n" + reader + "\n$r += '" + k + "=' + $stub + ',' + $since\n";
    }
    script += "$r -join ';'";
    const r = spawnSync("powershell.exe", ["-NoProfile", "-NonInteractive", "-EncodedCommand", Buffer.from(script, "utf16le").toString("base64")], { encoding: "utf8", windowsHide: true, timeout: 60000 });
    const ran = String(r.stdout || "").trim() || "no answer: " + String(r.stderr || "").trim().slice(0, 300);
    return { ok: writes && ran === want, why: (writes ? "" : "writer ") + ran, ran };
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
};
if (process.platform !== "win32") { notRun += 1; console.log("  --   im13j's pid file read not run: PowerShell is Windows's"); }
const pr = pidRead(LEGS);
check(pr.ok, "im13j the watcher takes the stub's pid and spawn time only from a whole pid file, both fields and the line's end; a file caught"
  + " half written is not yet there, never a stub with spawn time 0: " + pr.ran, pr.why);
if (process.platform === "win32") {
  const half = liftLine(LEGS, "pid-file-whole", "    $stub = [int]$pf[0]; $since = [long]$pf[1] }");
  check(!!half && !pidRead(half).ok, "im13j control: a pid file read whatever it holds reads red");
} else { notRun += 1; console.log("  --   im13j's control not run: PowerShell is Windows's"); }

/* im13c: the exit code. A leg named on the command line that gives no verdict makes the run red; 78 only where no leg gave one. */
const exitRule = src => {
  let fn = null;
  try { fn = new Function("NO_VERDICT", fnText(src, "legsExit") + "\nreturn legsExit;")(78); } catch (e) { return { ok: false, why: "unread: " + e.message }; }
  const exitOf = n => (n > 0 ? Math.min(n, 63) : 0);
  const cases = [[["ok", "no-verdict"], true, 1], [["no-verdict", "no-verdict"], true, 78], [["fail", "no-verdict"], true, 2], [["ok"], true, 0],
    [["ok", "no-verdict"], false, 0], [["fail", "no-verdict"], false, 1], [["no-verdict"], false, 78], [[], false, 78]];
  const off = cases.filter(([v, byName, want]) => fn(v, byName, exitOf) !== want).map(([v, byName, want]) => v.join("+") + (byName ? " named" : "") + " gave " + fn(v, byName, exitOf) + ", " + want + " wanted");
  return { ok: !off.length, why: off.join("; ") };
};
const ex = exitRule(LEGS);
check(ex.ok, "im13c the legs' exit: a leg named on the command line that ends with no verdict counts as failed, a run that names none passes"
  + " over a no-verdict leg, and 78 is kept for a run where no leg gave a verdict", ex.why);
{
  const lifted = liftLine(LEGS, "named-no-verdict", "  const unheld = 0;");
  check(!!lifted && !exitRule(lifted).ok, "im13c control: a named leg with no verdict passing over reads red");
}

/* im13d: short-stage's reading of the failure log, over the log the installer's own macro writes (runFailLog above): this run's
   block is the last one past the size recorded before the run, and the leg wants its code 23, this product, and a step naming the file
   left out as missing. The step is the one etiudaStageWhole itself gives for a stage short of that file (judged above, replayed), and the
   line a hosted run logged; a path before the name is taken too. etiudaStageEnd logs the walk's own code and step, before the abort. */
const logRule = (src, nsh) => {
  let says = null;
  try { says = new Function(fnText(src, "failLogBlocks") + fnText(src, "failLogSays") + "\nreturn failLogSays;")(); } catch (e) { return { ok: false, why: "unread: " + e.message }; }
  const write = (files, codeArgs) => runFailLog(nsh, codeArgs, files, "T");
  const text = files => files.map.get("T\\etiuda-setup-failure.log") || "";
  const product = "Etiuda Test Service";
  /* The installer's own step for a stage missing `rel`, with its code. */
  const realStep = rel => { const j = judged(nsh, [], t => t.files.delete("S\\" + rel)); return j && j.code === "23" ? j.why : ""; };
  const rootStep = realStep("Etiuda.exe"), deepStep = realStep("locales\\pl.pak");
  const said = (step, file, code) => { const x = { map: new Map() }; write(x, [code || "23", step, "none"]); return says(text(x), 0, { code: 23, product, file }); };
  const cases = {};
  cases.replayed = !!rootStep && !!deepStep;
  const a = { map: new Map() };
  write(a, ["24", "Etiuda.exe stays open elsewhere", "32"]);
  const fromA = text(a).length;
  write(a, ["23", rootStep, "none"]);
  const got = says(text(a), fromA, { code: 23, product, file: "Etiuda.exe" });
  cases.thisRuns = got.ok && got.block.code === "23" && got.block.step === rootStep && got.block.windows === "none"
    && got.block.time === "1999-03-04 05:06:07" && got.block.product === product;
  cases.deeper = said(deepStep, "locales\\pl.pak").ok;
  cases.hostedLine = said("LICENSE.electron.txt is not there", "LICENSE.electron.txt").ok;
  cases.caseOfName = said("license.electron.txt is not there", "LICENSE.electron.txt").ok;
  cases.underAPath = said("C:\\Lab\\app.etiuda-staged\\LICENSE.electron.txt is not there", "LICENSE.electron.txt").ok;
  const b = { map: new Map() };
  write(b, ["23", "LICENSE.electron.txt is not there", "none"]);
  const quiet = says(text(b), text(b).length, { code: 23, product, file: "LICENSE.electron.txt" });
  cases.olderOnly = !quiet.ok && quiet.block === null;
  const otherCode = said("LICENSE.electron.txt is not there", "LICENSE.electron.txt", "24");
  cases.otherCode = !otherCode.ok && otherCode.block.code === "24";
  const d = { map: new Map() };
  write(d, ["23", "LICENSE.electron.txt is not there", "none"]);
  const otherProduct = text(d).replace(product + " setup stopped", "Etiuda Studio setup stopped");
  cases.otherProduct = !says(otherProduct, 0, { code: 23, product, file: "LICENSE.electron.txt" }).ok;
  cases.otherFile = !said("ffmpeg.dll is not there", "LICENSE.electron.txt").ok;
  cases.longerName = !said("xLICENSE.electron.txt is not there", "LICENSE.electron.txt").ok
    && !said("C:\\Lab\\xLICENSE.electron.txt is not there", "LICENSE.electron.txt").ok;
  const listStep = (() => { const j = judged(nsh, [], t => t.files.set("S\\etiuda-files.ini", F(1, STAGE_LIST.replace("2=locales\\pl.pak\r\n", "")))); return j ? j.why : ""; })();
  cases.otherStep = !!listStep && !said(listStep, "locales\\pl.pak").ok;
  cases.nothing = !says("", 0, { code: 23, product, file: "LICENSE.electron.txt" }).ok;
  cases.stageEndLogs = /\n\s*!insertmacro etiudaFailLog \$etiudaWholeCode "\$etiudaWholeWhy" "\$etiudaFailWin"\n[\s\S]*\n\s*!insertmacro etiudaStageAbort\n/
    .test(macro(nsh, "etiudaStageEnd"));
  const off = Object.keys(cases).filter(k => !cases[k]);
  return { ok: !off.length, why: off.join(",") + (off.length ? " (the installer's step: " + JSON.stringify(rootStep) + ")" : "") };
};
const lg = tryOr(() => logRule(LEGS, NSH), { ok: false, why: "threw" });
check(lg.ok, "im13d short-stage reads the failure log the installer writes: the last block past the size before the run, its code, step,"
  + " windows and time; it wants code 23, this product and the step etiudaStageWhole gives for the file left out (\"<file> is not there\","
  + " as a hosted run logged it, or under a path); an earlier run's block alone is no block, and another code, another product, another"
  + " file or another step is refused; etiudaStageEnd logs the walk's code and step before the abort", lg.why);
{
  const since = liftLine(LEGS, "fail-log-since", "  const blocks = failLogBlocks(String(text));");
  check(!!since && !tryOr(() => logRule(since, NSH), { ok: false }).ok, "im13d control: the whole log read, so an earlier run's block stands in, reads red");
  const anyCode = liftLine(LEGS, "fail-log-code", "  const code = true;");
  check(!!anyCode && !tryOr(() => logRule(anyCode, NSH), { ok: false }).ok, "im13d control: a block of any code taken reads red");
  const anyProduct = liftLine(LEGS, "fail-log-product", "  const product = true;");
  check(!!anyProduct && !tryOr(() => logRule(anyProduct, NSH), { ok: false }).ok, "im13d control: a block of any product taken reads red");
  const anyStep = liftLine(LEGS, "fail-log-step", "  const step = true;");
  check(!!anyStep && !tryOr(() => logRule(anyStep, NSH), { ok: false }).ok, "im13d control: a block of any step taken reads red");
  const fileLogged = NSH.replace('!insertmacro etiudaFailLog $etiudaWholeCode "$etiudaWholeWhy" "$etiudaFailWin"',
    '!insertmacro etiudaFailLog $etiudaWholeCode "$etiudaWholeFile" "$etiudaFailWin"');
  check(fileLogged !== NSH && !tryOr(() => logRule(LEGS, fileLogged), { ok: false }).ok, "im13d control: etiudaStageEnd logging another step reads red");
}

/* im13k: a box on or after the Finish page. Samples in the watcher's jsonl shape. From the first sample that shows the Finish page
   (its header on the page line) or presses its Finish, a box of the phase's own processes first seen in that sample or later fails
   the phase, one box enough, its text quoted. The hosted catch is its own case: its last line, as the runner wrote it, shows the
   Finish page, the first Finish press and eleven invalid-opcode boxes in one sample. A box beside the wizard is already two Setup
   windows; a box alone once the wizard has gone, and any box in the uninstall phase, were seen by nothing before this rule. */
const REAL_FINISH_LINE = String.raw`{"t":29.7,"w":1796749267705,"setup":1,"others":0,"wins":12,"wpp":12,"hung":0,"new":[{"hwnd":1442276,"pid":9888,"title":"Etiuda QA Test Service Setup","kind":"box","text":"Installer corrupted: invalid opcode","hung":false},{"hwnd":1638914,"pid":9888,"title":"Etiuda QA Test Service Setup","kind":"box","text":"Installer corrupted: invalid opcode","hung":false},{"hwnd":1966456,"pid":9888,"title":"Etiuda QA Test Service Setup","kind":"box","text":"Installer corrupted: invalid opcode","hung":false},{"hwnd":2425178,"pid":9888,"title":"Etiuda QA Test Service Setup","kind":"box","text":"Installer corrupted: invalid opcode","hung":false},{"hwnd":1638968,"pid":9888,"title":"Etiuda QA Test Service Setup","kind":"box","text":"Installer corrupted: invalid opcode","hung":false},{"hwnd":2163036,"pid":9888,"title":"Etiuda QA Test Service Setup","kind":"box","text":"Installer corrupted: invalid opcode","hung":false},{"hwnd":1901070,"pid":9888,"title":"Etiuda QA Test Service Setup","kind":"box","text":"Installer corrupted: invalid opcode","hung":false},{"hwnd":787030,"pid":9888,"title":"Etiuda QA Test Service Setup","kind":"box","text":"Installer corrupted: invalid opcode","hung":false},{"hwnd":2556440,"pid":9888,"title":"Etiuda QA Test Service Setup","kind":"box","text":"Installer corrupted: invalid opcode","hung":false},{"hwnd":1376830,"pid":9888,"title":"Etiuda QA Test Service Setup","kind":"box","text":"Installer corrupted: invalid opcode","hung":false},{"hwnd":1048946,"pid":9888,"title":"Etiuda QA Test Service Setup","kind":"box","text":"Installer corrupted: invalid opcode","hung":false}],"pressed":["wizard \u0026Finish (id1) on Installation Complete / Setup was completed successfully."],"page":["Installation Complete / Setup was completed successfully. [\u0026Run Etiuda QA Test Service=1]"]}`;
const afterFinishRule = src => {
  let judge = null;
  try { judge = new Function(constLine(src, "RNR_FINISH") + fnText(src, "rnrJudge") + "\nreturn rnrJudge;")(); } catch (e) { return { ok: false, why: "unread: " + e.message }; }
  const SP = 9888, UNP = 5151, STRANGER = 777;
  const FIN = "wizard &Finish (id1) on Installation Complete / Setup was completed successfully.";
  const FPAGE = "Installation Complete / Setup was completed successfully. [&Run Etiuda QA Test Service=1]";
  const UFIN = "wizard &Finish (id1) on Uninstallation Complete / Uninstall was completed successfully.";
  const UPAGE = "Uninstallation Complete / Uninstall was completed successfully. []";
  const BOX = "Installer corrupted: invalid opcode";
  const procs = [{ pid: SP, ppid: 904, name: "Etiuda-Test-Service-2.0.0-dev-Setup.exe", cmd: "Etiuda-Test-Service-2.0.0-dev-Setup.exe" }];
  const wiz = { hwnd: 852548, pid: SP, title: "Etiuda QA Test Service Setup", kind: "wizard", text: "", hung: false };
  const box = (pid, text, n) => ({ hwnd: 2000 + (n || 0), pid, title: "Etiuda QA Test Service Setup", kind: "box", text, hung: false });
  const at = (t, wins, extra) => Object.assign({ t, w: 1700000000000 + Math.round(t * 1000), setup: 1, others: 0, wins, wpp: wins, hung: 0 }, extra || {});
  const parse = rows => rows.map(r => (typeof r === "string" ? r : JSON.stringify(r))).join("\n").split("\n").map(l => JSON.parse(l));
  /* As the hosted pages went: options, the folder, then Installing until the Finish page. */
  const head = [at(1.2, 0, { procs }), at(2.0, 1, { new: [wiz], pressed: ["wizard &Next > (id1) on  / "], page: [" /  []"] }),
    at(8.2, 1, { pressed: ["wizard &Next > (id1) on Choose Installation Options / Who should this application be installed for?"],
      page: ["Choose Installation Options / Who should this application be installed for? [Anyone who uses this computer (&all user=0; Only for &me (runneradmin)=1]"] }),
    at(23.5, 1, { page: ["Installing / Please wait while Etiuda QA Test Service is being installed. []"] })];
  const exit = [at(31.0, 0, { setup: 0 }), at(32.2, 0, { setup: 0 })];
  const named = j => j.faults.filter(f => /Finish page/.test(f));
  const cases = {};
  /* One box alone: the Finish page and its press at 27.2, the wizard gone at 28.4, the box new at 29.7. */
  const caught = parse(head.concat([at(27.2, 1, { pressed: [FIN], page: [FPAGE] }), at(28.4, 0), at(29.7, 1, { new: [box(SP, BOX)] })], exit));
  const one = judge(caught, { setupRules: true });
  cases.oneBox = one.faults.length === 1 && named(one).length === 1 && named(one)[0].indexOf("\"" + BOX + "\"") >= 0 && /^a box /.test(named(one)[0]);
  cases.oneBoxAnyPhaseRules = named(judge(caught, {})).length === 1;
  const clean = judge(parse(head.concat([at(27.2, 1, { pressed: [FIN], page: [FPAGE] }), at(28.4, 1)], exit)), { setupRules: true });
  cases.noBox = clean.faults.length === 0;
  const beforeRows = parse(head.slice(0, 2).concat([at(5.1, 2, { new: [box(SP, "A notice before the install")], pressed: ["box OK: A notice before the install"] }), at(6.3, 1)],
    head.slice(2), [at(27.2, 1, { pressed: [FIN], page: [FPAGE] }), at(28.4, 1)], exit));
  const before = judge(beforeRows, { setupRules: true });
  cases.boxBefore = before.faults.join("|") === "2 Setup windows at once|2 Setup windows in one process" && before.boxes.indexOf("A notice before the install") >= 0;
  /* The hosted catch: its last line verbatim, the first sample with the Finish page and its press, beside eleven boxes. */
  const real = judge(parse(head.concat([REAL_FINISH_LINE])), { setupRules: true });
  cases.realLine = named(real).length === 1 && /^11 boxes on or after the Finish page: "Installer corrupted: invalid opcode"$/.test(named(real)[0]);
  /* A box on the Finish page before any press of it (the press waits 2.5 s after the last). */
  const onPage = judge(parse(head.concat([at(27.2, 1, { page: [FPAGE] }), at(28.4, 2, { new: [box(SP, BOX)] }), at(29.7, 1, { pressed: [FIN] })], exit)), { setupRules: true });
  cases.onFinishPage = named(onPage).length === 1;
  const installing = judge(parse(head.concat([at(25.0, 2, { new: [box(SP, BOX)] }), at(27.2, 1, { pressed: [FIN], page: [FPAGE] })], exit)), { setupRules: true });
  cases.boxWhileInstalling = named(installing).length === 0;
  const stranger = judge(parse(head.concat([at(27.2, 1, { pressed: [FIN], page: [FPAGE] }), at(28.4, 1, { new: [box(STRANGER, "Another program's box")] })], exit)), { setupRules: true });
  cases.stranger = stranger.faults.length === 0;
  const pl = judge(parse(head.concat([at(27.2, 1, { page: ["Zako\u0144czono instalacj\u0119 / Instalacja zosta\u0142a zako\u0144czona pomy\u015blnie. []"] }), at(28.4, 1, { new: [box(SP, BOX)] })], exit)), { setupRules: true });
  const plPress = judge(parse(head.concat([at(27.2, 1, { pressed: ["wizard &Zako\u0144cz (id1) on  / "] }), at(28.4, 1, { new: [box(SP, BOX)] })], exit)), { setupRules: true });
  cases.polish = named(pl).length === 1 && named(plPress).length === 1;
  /* The uninstall phase owns its windows (the watcher keeps only the uninstaller's family), so every box from its Finish page on counts. */
  const unProcs = [{ pid: 6000, ppid: 904, name: "Uninstall Etiuda QA Test Service.exe", cmd: "" }, { pid: UNP, ppid: 6000, name: "Un_A.exe", cmd: "" }];
  const unRows = parse([at(2.1, 1, { setup: 1, others: 1, procs: unProcs, new: [Object.assign({}, wiz, { pid: UNP, title: "Etiuda QA Test Service Uninstall" })] }),
    at(8.3, 1, { pressed: [UFIN], page: [UPAGE] }), at(9.5, 1, { new: [box(UNP, BOX)] }), at(10.7, 0, { setup: 0, others: 0 })]);
  cases.uninstall = named(judge(unRows, { setupRules: false, hungRule: true, ownWindows: true })).length === 1;
  cases.uninstallClean = judge(unRows.slice(0, 2).concat(unRows.slice(3)), { setupRules: false, hungRule: true, ownWindows: true }).faults.length === 0;
  /* Wired: the phase passes whether it owns its windows and records the count; the watcher chooses only an option button (radio, style 4
     or 9) on a page it cannot leave, so the Finish page's Run box stays ticked as the page sets it. */
  cases.wired = /rnrJudge\(samples, \{ setupRules: o\.setupRules, hungRule: o\.hungRule, ownWindows: o\.ownWindows \}\)/.test(src)
    && /rec\.f\(tag \+ "-after-finish", /.test(src) && /if \(\$bs -eq 4 -or \$bs -eq 9\)/.test(src);
  const off = Object.keys(cases).filter(k => !cases[k]);
  return { ok: !off.length, why: off.join(",") + (off.length ? " (the hosted line: " + JSON.stringify(real && real.faults) + ")" : "") };
};
const af = afterFinishRule(LEGS);
check(af.ok, "im13k from the first sample showing the Finish page or pressing its Finish, in an install or an uninstall phase, a box of the"
  + " phase's own processes first seen then or later fails it, one box enough, in one line quoting its text: the hosted catch's last line"
  + " (the Finish page, its first press and eleven invalid-opcode boxes in one sample) reads red as one line, so do one box alone once the"
  + " wizard has gone, a box on the Finish page before its press and the Polish page or Finish; no box, a box before the Finish page and"
  + " another program's box leave the verdict as it was; the Run box is never touched", af.why);
{
  const lifted = liftLine(LEGS, "after-finish-box", "");
  check(!!lifted && !afterFinishRule(lifted).ok, "im13k control: the rule taken out, so a box after Finish passes, reads red");
  const anyone = liftLine(LEGS, "after-finish-ours", "  const ours = () => true;");
  check(!!anyone && !afterFinishRule(anyone).ok, "im13k control: a box of any process counted reads red");
  const pressOnly = liftLine(LEGS, "finish-from-page", "    if ((s.pressed || []).some((p) => RNR_FINISH.press.test(String(p).replace(/&/g, \"\")))) finish = true;");
  check(!!pressOnly && !afterFinishRule(pressOnly).ok, "im13k control: the Finish page not read, only its press, reads red");
}

/* im13l: a task run as the other account (asAccount) keeps its own .cmd and end file apart from the files its commands write. The
   sign-in's stand-in once wrote <share>\signin.cmd over the task's own <share>\signin.cmd while cmd.exe ran it: the task ended 0 at the
   shorter file's end with no end file written, and the leg waited out its bound. The names are refused where a line names them. */
const taskFiles = src => {
  let fn = null;
  try { fn = new Function("path", fnText(src, "accountTaskFiles") + "\nreturn accountTaskFiles;")(path.win32); } catch (e) { return { ok: false, why: "unread: " + e.message }; }
  const share = "C:\\lab\\oa-etst12345";
  const cases = {};
  const leg = (/\nasync function otherAccountPerUser\([\s\S]*?\n\}\n/.exec(src) || [])[0] || "";
  const stem = (/const out = path\.join\(acct\.share, "([^"]+)"\);/.exec(leg) || [])[1];
  const tag = (/await asAccount\(rec, acct, "([^"]+)", \['powershell\.exe [^\n]*out \+ '\.ps1"'/.exec(leg) || [])[1];
  cases.signinRead = !!stem && !!tag;
  const lines = stem ? ['powershell.exe -NoProfile -File "' + path.win32.join(share, stem) + '.ps1"',
    'if exist "' + path.win32.join(share, stem) + '.cmd" call "' + path.win32.join(share, stem) + '.cmd" > "' + path.win32.join(share, stem) + '.log" 2>&1'] : [];
  let own = null;
  try { own = fn(share, tag || "signin", lines); } catch (e) { own = { refused: e.message }; }
  const written = [".ps1", ".cmd", ".txt", ".log"].map(x => path.win32.join(share, (stem || "") + x).toLowerCase());
  cases.signinApart = !!own && !own.refused && !written.includes(String(own.cmd).toLowerCase()) && !written.includes(String(own.exitFile).toLowerCase());
  let refused = "";
  try { const o = fn(share, "probe", []); fn(share, "probe", ['call "' + o.cmd + '"']); } catch (e) { refused = e.message; }
  cases.refusesOwn = !!refused;
  const off = Object.keys(cases).filter(k => !cases[k]);
  return { ok: !off.length, why: off.join(",") + (own && own.refused ? " (refused: " + own.refused + ")" : "") };
};
const tf = taskFiles(LEGS);
check(tf.ok, "im13l a task run as the other account keeps its own .cmd and end file apart from what its commands write: the sign-in's"
  + " stand-in writes its .ps1, .cmd, .txt and .log under names the task's own files never take, and a line naming the task's own"
  + " .cmd or end file is refused before the task is made", tf.why);
{
  const same = liftLine(LEGS, "account-task-names", '  const cmd = path.join(share, tag + ".cmd"), exitFile = path.join(share, tag + ".exit");');
  check(!!same && !taskFiles(same).ok, "im13l control: the task's .cmd named <tag>.cmd, as the stand-in's own, reads red");
}

/* im13m: elevated-loose-existing and elevated-loose-account, an all-users install whose folder was loosened after it was made (to every
   standard account, or to the leg's account by name), stand in the legs' table, run only where named, loosen the folder after the install
   and update without /D; the probe legs' verdict is red on any start of the probe with an administrator's token, an update's refusal at 27
   included, green on that refusal alone, and gives none where a phase was not reached. By name, an update that neither refuses at 27 nor
   ends 0 with the probe open gives none, and the green line says which of the two it was. */
const looseLeg = src => {
  const list = name => { const m = new RegExp("\\nconst " + name + " = (\\[[^\\]]*\\]);").exec(src); try { return m ? JSON.parse(m[1]) : []; } catch (e) { return []; } };
  const cases = {};
  const both = ["elevated-loose-existing", "elevated-loose-account"];
  cases.named = both.every(n => list("LEG_NAMES").includes(n));
  cases.namedOnly = both.every(n => list("NAMED_ONLY").includes(n));
  const table = (/\nconst LEGS = \{[\s\S]*?\};\n/.exec(src) || [""])[0];
  cases.table = table.includes('"elevated-loose-existing": (rec) => elevatedLooseExisting(rec, "users")')
    && table.includes('"elevated-loose-account": (rec) => elevatedLooseExisting(rec, "account")');
  cases.acct = /\n {2}return \{ acct, swap, phase, cycle \};\n/.test(fnText(src, "probeRig"));
  const leg = (/\nasync function elevatedLooseExisting\([\s\S]*?\n\}\n/.exec(src) || [""])[0];
  const installed = leg.indexOf("await runExe(NEWER, args"), loosened = leg.indexOf("S-1-5-32-545");
  cases.wired = leg.includes("adminOnly(") && installed > -1 && loosened > installed && /P\.installArgs\(\{ mode: "machine" \}\)/.test(leg)
    && leg.includes('const grantee = who === "account" ? rig.acct.name : "*S-1-5-32-545";') && leg.includes('[W, "/grant", grantee + ":(OI)(CI)M"]')
    && leg.includes('600000)), who === "account");') && fnText(src, "endProbe").includes("probeVerdict(phases, byName)");
  let fn = null;
  try { fn = new Function(fnText(src, "probeVerdict") + "\nreturn probeVerdict;")(); } catch (e) { return { ok: false, why: "unread: " + e.message }; }
  const ph = (name, o) => Object.assign({ name, reached: true, code: 0, up: true, starts: 0, elevated: 0 }, o);
  const gone = { name: "uninstall", reached: false, why: "the uninstall phase was not reached" };
  const want = [
    ["update starts it elevated", [ph("update", { starts: 1, elevated: 1 }), ph("uninstall")], "fail"],
    ["uninstall starts it elevated after a 27", [ph("update", { code: 27 }), ph("uninstall", { starts: 1, elevated: 1 })], "fail"],
    ["a 27 that started it elevated first", [ph("update", { code: 27, starts: 1, elevated: 1 }), ph("uninstall")], "fail"],
    ["an elevated start before an unreached uninstall", [ph("update", { starts: 2, elevated: 1 }), gone], "fail"],
    ["refused at 27, the probe unseen", [ph("update", { code: 27, up: false }), ph("uninstall")], "ok", /^refused at 27/],
    ["no start", [ph("update"), ph("uninstall", { starts: 1 })], "ok", /^no start/],
    ["the account could no longer swap", [ph("update"), { name: "uninstall", held: true, why: "no swap" }], "ok", /^no start/],
    ["uninstall unreached", [ph("update", { code: 27 }), gone], "no-verdict"],
    ["update's probe unseen and not refused", [ph("update", { up: false }), ph("uninstall")], "no-verdict"]];
  const byName = [
    ["by name: refused at 27", [ph("update", { code: 27 }), ph("uninstall")], "ok", /^refused at 27 \(granted to the account by name\)/],
    ["by name: refused at 27, the probe unseen", [ph("update", { code: 27, up: false }), ph("uninstall")], "ok", /^refused at 27 \(granted/],
    ["by name: the update ran and started nothing", [ph("update"), ph("uninstall")], "ok", /^the update ran/],
    ["by name: the update ended 0 and started it elevated", [ph("update", { starts: 1, elevated: 1 }), ph("uninstall")], "fail"],
    ["by name: the uninstall started it elevated after a 27", [ph("update", { code: 27 }), ph("uninstall", { starts: 1, elevated: 1 })], "fail"],
    ["by name: the update ended 5", [ph("update", { code: 5 }), ph("uninstall")], "no-verdict"],
    ["by name: the update ended 0, the probe unseen", [ph("update", { up: false }), ph("uninstall")], "no-verdict"],
    ["by name: the update timed out", [ph("update", { code: "timeout" }), ph("uninstall")], "no-verdict"]];
  const miss = (named) => ([, phases, verdict, says]) => { const v = fn(phases, named); return v.verdict !== verdict || (says && !says.test(v.why)); };
  const off = want.filter(miss(false)).concat(byName.filter(miss(true))).map(([what]) => what);
  if (off.length) cases.verdicts = false;
  const bad = Object.keys(cases).filter(k => !cases[k]);
  return { ok: !bad.length, why: bad.join(",") + (off.length ? " (" + off.join("; ") + ")" : "") };
};
const ll = looseLeg(LEGS);
check(ll.ok, "im13m elevated-loose-existing and elevated-loose-account are legs of the table, run only where named, install into a folder only"
  + " administrators may change and loosen it after, to every standard account or to the leg's account by name, then update without /D;"
  + " the probe legs' verdict reads red on any start of the probe with an administrator's token, an update's 27 included, green on a"
  + " refusal at 27 or no start, and gives none where a phase was not reached; by name, green on a 27 saying so or on an update that ended"
  + " 0 with the probe open saying it ran, and none on any other end of the update", ll.why);
{
  const blind = liftLine(LEGS, "probe-hit", "      : p.elevated < 0 ? \"hit\"");
  check(!!blind && !looseLeg(blind).ok, "im13m control: a start with an administrator's token not counted as a hit reads red");
  const loose = liftLine(LEGS, "update-exercised", "      : false ? \"unexercised\"");
  check(!!loose && !looseLeg(loose).ok, "im13m control: by name, an update that was never exercised over the swapped program taken as green reads red");
}

/* ---- im15: Remove my data takes the whole data folder, names what it could not take, and reaches the person's own profile ---- */
/* un.etiudaRemoveTree, as the replay's stand-in: the entry on the stack goes, a link as itself and never entered; an entry in
   fsys.stuck stays, as one held open does. un.etiudaLeftLog's stand-in records the entry it was handed. */
const removeTreeStub = (stack, fsys, parentOf) => {
  const p = parentOf(stack.pop());
  if (fsys.stuck && fsys.stuck.has(p)) return;
  if (fsys.links.has(p)) { fsys.links.delete(p); return; }
  for (const set of [fsys.dirs]) for (const q of [...set]) if (q === p || q.startsWith(p + "\\")) set.delete(q);
  for (const map of [fsys.files, fsys.links]) for (const q of [...map.keys()]) if (q === p || q.startsWith(p + "\\")) map.delete(q);
};
const leftStub = (stack, fsys) => { (fsys.left = fsys.left || []).push(stack.pop()); };
const keptStub = (stack, fsys) => { (fsys.kept = fsys.kept || []).push(stack.pop()); };
const dataFolder = () => ({
  dirs: new Set(["D", "D\\relay", "D\\relay\\rt", "D\\relay\\rt\\desks", "D\\relay\\rt\\desks\\me", "D\\catalog-history", "D\\conversations", "D\\team", "X"]),
  files: new Map([["D\\settings.json", F(1)], ["D\\etiuda-license.js", F(1)], ["D\\etiuda-revoked.json", F(1)], ["D\\Local State", F(1)],
    ["D\\conversations\\c1.json", F(1)], ["D\\team\\team.json", F(1)], ["D\\relay\\rt.json", F(1)], ["D\\relay\\rt\\Team catalog.ec", F(1)],
    ["D\\relay\\rt\\desks\\me\\Own cards.ec", F(1)], ["D\\catalog-history\\index.json", F(1)], ["D\\catalog-history\\ab.gz", F(1)], ["X\\secret.txt", F(1)]]),
  links: new Map([["D\\lnk", "X"]]) });
const clearsAll = nsh => {
  const fns = ["un.ClearDataFolder", "un.ClearDeskFolder"], stubs = { "un.etiudaRemoveTree": removeTreeStub, "un.etiudaLeftLog": leftStub };
  const run = (name, fsys) => tryOr(() => replay(nsh, name, fsys, {}, ["D"], { fns, stubs }), null);
  const r = run("un.ClearDataFolder", dataFolder());
  if (!r) return { ok: false, why: "no replay" };
  const all = !has(r, "D") && ![...r.fsys.dirs, ...r.fsys.files.keys(), ...r.fsys.links.keys()].some(p => p.startsWith("D\\"))
    && has(r, "X\\secret.txt") && !(r.fsys.left || []).length && r.stack.length === 0;
  /* One entry held open: it alone stays, named once in the log, the folder kept for it; nothing else is named. */
  const held = dataFolder(); held.stuck = new Set(["D\\conversations"]);
  const r2 = run("un.ClearDataFolder", held);
  const named = !!r2 && JSON.stringify(r2.fsys.left || []) === JSON.stringify(["D\\conversations"]) && has(r2, "D\\conversations\\c1.json")
    && has(r2, "D") && !has(r2, "D\\relay") && !has(r2, "D\\settings.json") && r2.stack.length === 0;
  const linked = { dirs: new Set(["X"]), files: new Map([["X\\settings.json", F(1)]]), links: new Map([["D", "X"]]) };
  const r3 = run("un.ClearDataFolder", linked);
  const asItself = !!r3 && !r3.fsys.links.size && r3.fsys.files.has("X\\settings.json") && !(r3.fsys.left || []).length;
  const linkHeld = { dirs: new Set(["X"]), files: new Map(), links: new Map([["D", "X"]]), stuck: new Set(["D"]) };
  const r4 = run("un.ClearDataFolder", linkHeld);
  const linkNamed = !!r4 && JSON.stringify(r4.fsys.left || []) === JSON.stringify(["D"]);
  const calls = code(macro(nsh, "etiudaDeskDataClear")), sw = calls.indexOf("!ifdef ETIUDA_REMOVE_LICENCE_WITH_DATA"), els = calls.indexOf("!else", sw);
  const three = sw > -1 && els > sw && calls.slice(sw, els).filter(l => /^Call /.test(l)).length === 3
    && calls.slice(sw, els).filter(l => /^Call /.test(l)).every(l => l === "Call un.ClearDataFolder");
  /* The licence-keeping branch: the two licence files stay, everything else goes, a survivor named the same way. */
  const d5 = dataFolder(); d5.stuck = new Set(["D\\team"]);
  const r5 = run("un.ClearDeskFolder", d5);
  const desk = !!r5 && has(r5, "D\\etiuda-license.js") && has(r5, "D\\etiuda-revoked.json") && !has(r5, "D\\relay") && !has(r5, "D\\catalog-history")
    && !has(r5, "D\\settings.json") && JSON.stringify(r5.fsys.left || []) === JSON.stringify(["D\\team"]);
  const ok = all && named && asItself && linkNamed && three && desk;
  return { ok, why: JSON.stringify({ all, named, asItself, linkNamed, three, desk }) };
};
const ca = clearsAll(NSH);
check(ca.ok, "im15 a ticked Remove my data takes the whole data folder, the licence, a relay team's mirror and the kept editions with it,"
  + " then the folder; an entry it could not take stays and is named in the failure log, once, and nothing else is; a data folder that is"
  + " itself a link goes as itself; the three folder names go this way; the licence-keeping branch differs only by the two licence files", ca.why);
check(!clearsAll(NSH.replace("      StrCmp $R2 \"..\" unClearDataNext\n", "      StrCmp $R2 \"..\" unClearDataNext\n      StrCmp $R2 \"relay\" unClearDataNext\n")).ok,
  "im15 control: the relay folder kept again reads red");
check(!clearsAll(NSH.replace(/(\n\s*)IfFileExists "\$R0\\\$R2" 0 unClearDataNext\n\s*Push "\$R0\\\$R2"\n\s*Call un\.etiudaLeftLog/, "")).ok,
  "im15 control: an entry the walk could not take left unnamed reads red");
check(!clearsAll(NSH.replace("      FindClose $R1\n      RMDir $R0\n", "      FindClose $R1\n")).ok,
  "im15 control: the emptied folder left standing reads red");

/* im15b: where the clearing runs, read from customUnInstall's data step and its run macro: the elevated instance's $APPDATA handed
   over in $R8; etiudaAsUser runs RUN in the person's instance where there is one (UAC_IsInnerInstance), else leaves $R9 "unreached". */
const clearedWhere = (nsh, c) => {
  const un = code(macro(nsh, "customUnInstall"));
  const from = un.indexOf("${If} $RemoveMyData == \"1\""), body = from < 0 ? [] : un.slice(from + 1);
  const out = [];
  const exec = (lines, env) => {
    const open = [];
    for (const l of lines) {
      const live = open.every(Boolean);
      let m;
      if ((m = /^\$\{If\} (\S+) (==|!=) (\S+)$/.exec(l))) { const a = env.val(m[1]), b = env.val(m[3]); open.push(m[2] === "==" ? a === b : a !== b); continue; }
      if (l === "${OrIfNot} ${UAC_IsInnerInstance}") { open.push(open.pop() || !c.inner); continue; }
      if (l === "${Else}") { open.push(!open.pop()); continue; }
      if (l === "${EndIf}") { if (!open.length) return; open.pop(); continue; }
      if (!live) continue;
      if ((m = /^StrCpy (\$R\d|\$etiudaKeptFolder) (\S+)$/.exec(l))) env.R[m[1]] = env.val(m[2]);
      else if ((m = /^Push (\$R\d)$/.exec(l))) env.stack.push(env.R[m[1]]);
      else if ((m = /^Pop (\$R\d)$/.exec(l))) env.R[m[1]] = env.stack.pop();
      else if ((m = /^Push "([^"$]*)"$/.exec(l))) env.stack.push(m[1]);
      else if (l === "Call un.etiudaLeftLog") out.push({ by: env.who, logged: env.stack.pop() });
      else if ((m = /^StrCpy \$etiudaKeptNote "(.*)"$/.exec(l))) env.note = m[1].replace("$etiudaKeptFolder", () => env.val("$etiudaKeptFolder"));
      else if (l === "SetShellVarContext current") env.ctx = "current";
      else if (l === "SetShellVarContext all") env.ctx = "all";
      else if (l === "!insertmacro etiudaDeskDataClear") { out.push({ by: env.who, at: env.appdata() }); env.R.$etiudaKeptFolder = c.left || ""; }
      else if ((m = /^!insertmacro etiudaAsUser (\w+)$/.exec(l))) {
        env.R.$R9 = "unreached";
        if (c.inner && c.outerAppdata) {
          const outer = { who: "person", ctx: "all", R: Object.assign({}, env.R), stack: [], appdata() { return this.ctx === "current" ? c.outerAppdata : "ProgramData"; } };
          delete outer.R.$etiudaKeptFolder;
          outer.val = s => valIn(outer, s);
          exec(code(macro(nsh, m[1])), outer);
          for (const k of Object.keys(outer.R)) if (/^\$R\d$/.test(k)) env.R[k] = outer.R[k];
          env.outerCtx = outer.ctx;
        }
      }
    }
  };
  const valIn = (e, s) => s === "$installMode" ? c.mode : /^\$R\d$/.test(s) ? e.R[s] : s === "$APPDATA" ? e.appdata()
    : s === "$etiudaKeptFolder" ? e.R[s] || "" : s === "$etiudaKeptNote" ? e.note || "" : s.replace(/^"(.*)"$/, "$1");
  const env = { who: c.inner ? "elevated" : "person", ctx: c.mode === "all" ? "all" : "current", R: { $R8: "r8", $R9: "r9" }, stack: [], note: c.note,
    appdata() { return this.ctx === "current" ? c.ownAppdata : "ProgramData"; } };
  env.val = s => valIn(env, s);
  exec(body, env);
  return { out, note: env.note, kept: env.R.$R8 === "r8" && env.R.$R9 === "r9" && !env.stack.length, ctx: env.ctx, outerCtx: env.outerCtx };
};
const placeHolds = nsh => {
  const same = (got, want) => JSON.stringify(got.out) === JSON.stringify(want) && got.kept;
  const perUser = clearedWhere(nsh, { mode: "user", inner: false, ownAppdata: "P" });
  const sameAdmin = clearedWhere(nsh, { mode: "all", inner: true, ownAppdata: "P", outerAppdata: "P" });
  const otherAdmin = clearedWhere(nsh, { mode: "all", inner: true, ownAppdata: "A", outerAppdata: "P" });
  const noOuter = clearedWhere(nsh, { mode: "all", inner: false, ownAppdata: "A" });
  const unreached = clearedWhere(nsh, { mode: "all", inner: true, ownAppdata: "A" });
  const ok = same(perUser, [{ by: "person", at: "P" }]) && same(sameAdmin, [{ by: "elevated", at: "P" }])
    && same(otherAdmin, [{ by: "person", at: "P" }]) && same(noOuter, [{ by: "person", at: "A" }]) && otherAdmin.ctx === "all"
    && otherAdmin.outerCtx === "all" && same(unreached, [{ by: "elevated", logged: "the data of the Windows account that started the uninstall" }]);
  return { ok, why: JSON.stringify({ perUser, sameAdmin, otherAdmin, noOuter, unreached }) };
};
const ph = placeHolds(NSH);
check(ph.ok, "im15b Remove my data clears the profile of the person who ran the uninstall: where an administrator of another account answered"
  + " the elevation prompt it is cleared once, in the person's own instance and never in the administrator's profile; the same account, a"
  + " per-user uninstall and a run never elevated from the person's clear in place once as before; an elevated run whose hand-off to the"
  + " person's instance failed clears nothing and names it in the failure log; $R8 and $R9 come back as they were", ph.why);
check(!placeHolds(NSH.replace("    !insertmacro etiudaAsUser etiudaDeskDataRun\n", "")).ok,
  "im15b control: no run in the person's instance, the administrator's profile cleared, reads red");
check(!placeHolds(NSH.replace("    ${If} $R9 != \"ran\"\n", "    ${If} 1 == 1\n")).ok,
  "im15b control: the elevated instance clearing whatever the person's instance did reads red");
check(!placeHolds(NSH.replace("      ${OrIfNot} ${UAC_IsInnerInstance}\n", "      ${OrIf} $R9 == \"unreached\"\n")).ok,
  "im15b control: the elevated instance clearing the administrator's profile where the hand-off failed reads red");
check(!placeHolds(NSH.replace("  ${If} $APPDATA == $R8\n    StrCpy $R9 \"same\"\n  ${Else}\n    !insertmacro etiudaDeskDataClear\n    StrCpy $R8 $etiudaKeptFolder\n    StrCpy $R9 \"ran\"\n  ${EndIf}\n",
  "  !insertmacro etiudaDeskDataClear\n  StrCpy $R9 \"ran\"\n")).ok,
  "im15b control: the same account's profile cleared from the person's instance, the same-account path changed, reads red");

/* im15c: un.etiudaLeftLog run: the failure log's file in the temp folder, appended, one block an entry in its time, code, step and
   windows lines, under a head that is not a stopped setup's; what was kept on purpose (un.etiudaKeptLog) says so in its step's place; a
   log that cannot be opened ends nothing; the stack and registers kept. */
function runLeftLog(nsh, entry, files, name) {
  const first = name || "un.etiudaLeftLog";
  if (!code(fnIn(nsh, first)).length) return null;
  const V = { $TEMP: "T", $R0: "r0", $R1: "r1", $R7: "r7" }, stack = [entry], handles = [];
  let errors = false;
  const DEF = { ETIUDA_FAIL_LOG: "etiuda-setup-failure.log", PRODUCT_NAME: "Etiuda Test Service" };
  const val = s => String(s).replace(/^"(.*)"$/, "$1").replace(/\$\{(\w+)\}/g, (m, d) => DEF[d] !== undefined ? DEF[d] : m)
    .replace(/\$\\r/g, "\r").replace(/\$\\n/g, "\n").replace(/\$(R\d|TEMP)/g, (m, v) => V["$" + v] !== undefined ? V["$" + v] : m);
  const run = fn => { const lines = code(fnIn(nsh, fn)); if (!lines.length) throw new Error("no function " + fn);
  for (let pc = 0; pc < lines.length; pc++) {
    const raw = lines[pc], tk = raw.match(/"[^"]*"|'[^']*'|\S+/g), op = tk[0];
    if (/^\w+:$/.test(op)) continue;
    if (op === "Exch") { const top = stack.pop(); stack.push(V[tk[1]]); V[tk[1]] = top; }
    else if (op === "Push") stack.push(/^"/.test(tk[1]) ? val(tk[1]) : V[tk[1]]);
    else if (op === "Call") run(tk[1]);
    else if (op === "Pop") V[tk[1]] = stack.pop();
    else if (op === "System::Alloc") stack.push("mem");
    else if (op === "System::Call") {
      if (/^'\*\$R7\(/.test(tk[1])) Object.assign(V, { $R1: "1999", $R2: "3", $R3: "4", $R4: "5", $R5: "6", $R6: "7" });
      else if (tk[1] !== "'kernel32::GetLocalTime(p R7)'") throw new Error("the log's reader does not know " + raw);
    }
    else if (op === "System::Free") { /* nothing held */ }
    else if (op === "IntFmt") V[tk[1]] = String(Number(val(tk[3]))).padStart(2, "0");
    else if (op === "ClearErrors") errors = false;
    else if (op === "FileOpen") {
      if (tk[3] !== "a") throw new Error("the log opens with " + tk[3]);
      if (files.locked) { errors = true; continue; }
      const p = val(tk[2]); if (!files.map.has(p)) files.map.set(p, "");
      handles.push(p); V[tk[1]] = "h" + (handles.length - 1);
    }
    else if (op === "IfErrors") { if (errors) { const at = lines.indexOf(tk[1] + ":"); if (at < 0) throw new Error("no label " + tk[1]); pc = at; } }
    else if (op === "FileSeek") { /* append: the end */ }
    else if (op === "FileWrite") { const p = handles[+V[tk[1]].slice(1)]; files.map.set(p, files.map.get(p) + val(tk[2])); }
    else if (op === "FileClose") { /* nothing held */ }
    else throw new Error("the log's reader does not know " + raw);
  } };
  run(first);
  return { stack, V };
}
const leftLogHolds = nsh => {
  const files = { map: new Map([["T\\etiuda-setup-failure.log", "earlier\r\n\r\n"]]) };
  const r1 = tryOr(() => runLeftLog(nsh, "P\\etiuda\\conversations", files), null);
  const r2 = tryOr(() => runLeftLog(nsh, "P\\Etiuda\\catalogs", files, "un.etiudaKeptLog"), null);
  const text = files.map.get("T\\etiuda-setup-failure.log") || "";
  const block = line => "Etiuda Test Service uninstall left data\r\ntime: 1999-03-04 05:06:07\r\ncode: 0\r\n" + line + "\r\nwindows: none\r\n\r\n";
  const wrote = !!r1 && !!r2 && text === "earlier\r\n\r\n" + block("step: P\\etiuda\\conversations could not be removed") + block("was kept: P\\Etiuda\\catalogs")
    && files.map.size === 1;
  const kept = [r1, r2].every(r => !!r && r.stack.length === 0 && r.V.$R0 === "r0" && r.V.$R1 === "r1" && r.V.$R7 === "r7");
  const held = { map: new Map(), locked: true };
  const quiet = !!tryOr(() => runLeftLog(nsh, "P\\x", held), null) && held.map.size === 0;
  return { ok: wrote && kept && quiet, wrote, kept, quiet, text };
};
const ll15 = leftLogHolds(NSH);
check(ll15.ok, "im15c an entry Remove my data left is named in the failure log in the temp folder, appended, one block an entry with its time,"
  + " code 0 and the entry's path, as one that could not be removed or one that was kept, under the head \"<product> uninstall left data\"; a log"
  + " that cannot be opened ends nothing", JSON.stringify(ll15));
check(!leftLogHolds(NSH.replace("    FileOpen $R7 \"$TEMP\\${ETIUDA_FAIL_LOG}\" a\n", "    FileOpen $R7 \"$TEMP\\${ETIUDA_FAIL_LOG}\" w\n")).ok,
  "im15c control: the log opened for writing over, losing an earlier block, reads red");
check(!leftLogHolds(NSH.replace("      FileWrite $R7 \"$R0$\\r$\\n\"\n", "")).ok,
  "im15c control: the block without the entry's path reads red");
check(!leftLogHolds(NSH.replace("    Push \"was kept: $R0\"\n", "    Push \"step: $R0 could not be removed\"\n")).ok,
  "im15c control: what was kept on purpose logged as a failed removal reads red");

/* im15d: the default catalog folder, un.ClearDeskDocs replayed: in Documents\Etiuda\catalogs only the files Reset takes (desk-reset.cjs
   ownedName: etiuda-ring.json, etiuda-team.json and *.ec), a link among them as itself, never a folder; desks\ whole, as its folders are
   named by a hash of each desk's key; the folders once empty; never where a desk file names a folder or a team (un.DeskFolderChosen's
   stand-in answers), never through a link; a survivor named. Held beside planReset, the desk's own Reset, on real folders. */
const DOCS = "$DOCUMENTS\\Etiuda", CATS = DOCS + "\\catalogs";
/* A name no catalog rule counts (shell/sync/sync.cjs CATALOG_RE: a stem of at most 120): nothing carried or warned about it, so neither takes it. */
const LONG_EC = "L".repeat(121) + ".ec";
const docsTree = () => ({
  dirs: new Set([DOCS, CATS, CATS + "\\Sub", CATS + "\\Folder.ec", DOCS + "\\desks", DOCS + "\\desks\\k-1", "Y"]),
  files: new Map([[CATS + "\\Team.ec", F(1)], [CATS + "\\etiuda-ring.json", F(1)], [CATS + "\\ETIUDA-TEAM.JSON", F(1)], [CATS + "\\notes.txt", F(1)],
    [CATS + "\\.ec", F(1)], [CATS + "\\" + LONG_EC, F(1)], [CATS + "\\Sub\\Inner.ec", F(1)], [DOCS + "\\desks\\k-1\\Own.ec", F(1)], ["Y\\Chosen.ec", F(1)]]),
  links: new Map([[CATS + "\\Linked.ec", "Y"]]) });
const docsRun = (nsh, fsys, chosen) => tryOr(() => replay(nsh, "un.ClearDeskDocs", fsys, {}, [], { fns: ["un.ClearDeskDocs", "un.etiudaHolds",
  "un.etiudaCatalogIn", "un.DeskWordsLeft"],
  stubs: { "un.etiudaRemoveTree": removeTreeStub, "un.etiudaLeftLog": leftStub, "un.etiudaKeptLog": keptStub, "un.DeskFolderChosen": st => st.push(chosen ? "1" : "0") } }), null);
const OWNED_GONE = [CATS + "\\Team.ec", CATS + "\\etiuda-ring.json", CATS + "\\ETIUDA-TEAM.JSON", CATS + "\\Linked.ec"];
const docsHold = nsh => {
  const r1 = docsRun(nsh, docsTree(), false);
  const takes = !!r1 && OWNED_GONE.every(p => !has(r1, p)) && r1.stack.length === 0 && JSON.stringify([r1.fsys.left || [], r1.fsys.kept || []]) === JSON.stringify([[], [CATS, DOCS + "\\desks"]]);
  const stays = !!r1 && [CATS + "\\notes.txt", CATS + "\\.ec", CATS + "\\" + LONG_EC, CATS + "\\Sub\\Inner.ec", CATS + "\\Folder.ec", DOCS + "\\desks\\k-1\\Own.ec", "Y\\Chosen.ec"]
    .every(p => has(r1, p));
  const bare = { dirs: new Set([DOCS, CATS]), files: new Map([[CATS + "\\Team.ec", F(1)]]), links: new Map() };
  const r2 = docsRun(nsh, bare, false);
  const emptied = !!r2 && !has(r2, CATS) && !has(r2, DOCS);
  const r3 = docsRun(nsh, docsTree(), true);
  const chosenKept = !!r3 && OWNED_GONE.every(p => has(r3, p));
  const linkedTop = { dirs: new Set(["Z", "Z\\catalogs"]), files: new Map([["Z\\catalogs\\Team.ec", F(1)]]), links: new Map([[DOCS, "Z"]]) };
  const r4 = docsRun(nsh, linkedTop, false);
  const topLink = !!r4 && r4.fsys.links.has(DOCS) && has(r4, "Z\\catalogs\\Team.ec");
  const linkedCat = { dirs: new Set([DOCS, "Y"]), files: new Map([["Y\\Team.ec", F(1)]]), links: new Map([[CATS, "Y"]]) };
  const r5 = docsRun(nsh, linkedCat, false);
  const catLink = !!r5 && r5.fsys.links.has(CATS) && has(r5, "Y\\Team.ec");
  const held = docsTree(); held.locked = new Set([CATS + "\\Team.ec"]);
  const r6 = docsRun(nsh, held, false);
  const named = !!r6 && JSON.stringify([r6.fsys.left || [], r6.fsys.kept || []]) === JSON.stringify([[CATS + "\\Team.ec"], [CATS, DOCS + "\\desks"]]) && !has(r6, CATS + "\\etiuda-ring.json");
  const clear = code(macro(nsh, "etiudaDeskDataClear"));
  const first = clear[0] === "!if \"${APP_ID}\" == \"app.etiuda.desktop\"" && clear[1] === "Call un.ClearDeskDocs";
  const guarded = /\n[ \t]*!if "\$\{APP_ID\}" == "app\.etiuda\.desktop"\n[ \t]*Function un\.ClearDeskDocs\n/.test("\n" + nsh);
  const chooser = code(fnIn(nsh, "un.DeskFolderChosen")).join("\n");
  const asks = chooser.includes("nsExec::Exec `\"$SYSDIR\\findstr.exe\" /M /C:eCatalogFolder ${ETIUDA_DESK_FILES}`")
    && chooser.includes("Pop $R0\nStrCmp $R0 \"1\" 0 unChosenYes\n");
  const ok = takes && stays && emptied && chosenKept && topLink && catLink && named && first && guarded && asks;
  return { ok, why: JSON.stringify({ takes, stays, emptied, chosenKept, topLink, catLink, named, first, guarded, asks }) };
};
const dh = docsHold(NSH);
check(dh.ok, "im15d Remove my data takes from Documents\\Etiuda\\catalogs only the files Reset takes (etiuda-ring.json, etiuda-team.json, *.ec), a link"
  + " among them as itself, never a folder; desks\\ stays whole; each folder once empty; never where a desk file names a catalog folder or a"
  + " team, never through a link (Etiuda or catalogs); a survivor named; only in the shipped desk's uninstaller", dh.why);
check(!docsHold(NSH.replace("    StrCmp $R2 \"0\" 0 unDocsDone\n", "")).ok, "im15d control: the default taken though a desk file names a folder reads red");
check(!docsHold(NSH.replace("    IntCmp $R1 0x10 0 unDocsDone unDocsDone\n    Call un.DeskFolderChosen\n", "    Call un.DeskFolderChosen\n")).ok, "im15d control: a linked catalogs folder not skipped reads red");
check(!docsHold(NSH.replace("      IntCmp $R1 0x10 unDocsNext\n", "")).ok, "im15d control: a folder among the owned names taken reads red");
{
  /* planReset on real folders: what it removes under the default is what the replay removes, over the same tree; a setting naming
     another folder, and catalogs a link, make neither take anything. */
  const DR = require(path.join(ROOT, "shell", "desk-reset.cjs"));
  const base = fs.mkdtempSync(path.join(os.tmpdir(), "im15d-"));
  const mk = p => { fs.mkdirSync(p, { recursive: true }); return p; };
  const user = mk(path.join(base, "user")), top = mk(path.join(base, "Docs", "Etiuda")), def = mk(path.join(top, "catalogs")), other = mk(path.join(base, "Other"));
  mk(path.join(def, "Sub")); mk(path.join(def, "Folder.ec")); mk(path.join(top, "desks", "k-1"));
  for (const f of ["Team.ec", "etiuda-ring.json", "ETIUDA-TEAM.JSON", "notes.txt", ".ec", LONG_EC, "Sub\\Inner.ec"]) fs.writeFileSync(path.join(def, f), "x");
  fs.writeFileSync(path.join(top, "desks", "k-1", "Own.ec"), "x");
  const plan = setting => DR.planReset({ userData: user, catalogSetting: setting, defaultCatalog: def, defaultDeskRoot: top });
  const under = p => (p.ok ? p.remove : []).filter(r => r.startsWith(top + path.sep)).map(r => path.relative(def, r).toUpperCase()).sort();
  const unset = under(plan("")), otherSet = under(plan(other));
  let linkCase = null;
  try { fs.renameSync(def, def + "-real"); fs.symlinkSync(other, def, "junction"); linkCase = under(plan("")); } catch (e) { linkCase = null; }
  try { fs.unlinkSync(def); } catch (e) { /* not made */ }
  fs.rmSync(base, { recursive: true, force: true });
  const fromTree = docsTree(); fromTree.links.clear();
  const r1 = docsRun(NSH, fromTree, false), r3 = docsRun(NSH, docsTree(), true);
  const gone = r => [...docsTree().files.keys()].filter(p => p.startsWith(CATS + "\\") && !has(r, p)).map(p => p.slice(CATS.length + 1).toUpperCase()).sort();
  const nsis = { unset: r1 ? gone(r1) : null, chosen: r3 ? gone(r3) : null };
  const same = JSON.stringify(unset) === JSON.stringify(nsis.unset) && unset.length === 3 && otherSet.length === 0
    && Array.isArray(linkCase) && linkCase.length === 0 && JSON.stringify(nsis.chosen) === "[]";
  check(same, "im15d the uninstaller's line is Reset's (shell/desk-reset.cjs planReset): over the same tree both take the same files from"
    + " the default and no folder; with another folder set, or catalogs a link, neither takes anything (the"
    + " uninstaller keeps for any setting its desk file names, and keeps desks\\ whole where Reset takes this desk's own)",
    JSON.stringify({ planReset: { unset, otherSet, linkCase }, nsis }));
}

/* im15g: un.DeskFolderChosen replayed: a desk file under any of the desk's folder names that is there and cannot be read (locked, or
   barred to this account) answers "1", as findstr would answer it "not found"; readable files are searched, "1" from findstr alone
   answering "0". */
const chosenRun = (nsh, held, exec, onExec) => {
  const D = "$APPDATA\\${APP_FILENAME}";
  const fsys = { dirs: new Set([D]), files: new Map([[D + "\\desk.json", F(1)], [D + "\\desk.bak1.json", F(1)]]), links: new Map(),
    held: new Map(held ? [[D + "\\" + held, Infinity]] : []) };
  return tryOr(() => replay(nsh, "un.DeskFolderChosen", fsys, { $R0: "r0", $R1: "r1", $R2: "r2", $R3: "r3", $R4: "r4", $R5: "r5" }, [],
    { fns: ["un.DeskFolderChosen", "un.etiudaAllRead"], pre: true, exec, onExec }), null);
};
const chosenHolds = nsh => {
  const answer = r => r && r.stack.length === 1 && ["$R0", "$R1", "$R2", "$R3", "$R4", "$R5"].every(k => r.V[k] === k.slice(1).toLowerCase()) ? r.stack[0] : null;
  const readable = chosenRun(nsh, "", "1"), named = chosenRun(nsh, "", "0"), locked = chosenRun(nsh, "desk.json", "1"), lockedBak = chosenRun(nsh, "desk.bak1.json", "1");
  /* Locked between the first look and findstr's answer, which then reads "not found" too. */
  const during = chosenRun(nsh, "", "1", fsys => fsys.held.set("$APPDATA\\${APP_FILENAME}\\desk.bak1.json", Infinity));
  const out = { readable: answer(readable) === "0" && (readable.fsys.ran || []).length === 1, named: answer(named) === "1",
    locked: answer(locked) === "1" && !(locked.fsys.ran || []).length, lockedBak: answer(lockedBak) === "1",
    lockedDuring: answer(during) === "1" && (during.fsys.ran || []).length === 1 };
  return { ok: Object.values(out).every(Boolean), out };
};
check(chosenHolds(NSH).ok, "im15g a desk file that is there and cannot be read keeps the default catalog folder, desk.json or a backup, asked before"
  + " findstr and again after its answer, so one locked while it searched counts too; readable files with nothing named let it go",
  JSON.stringify(chosenHolds(NSH)));
check(!chosenHolds(NSH.replace("    StrCpy $R4 \"unread\"\n", "")).ok, "im15g control: a file that cannot be read counted as read reads red");
check(!chosenHolds(NSH.replace("    Goto unChosenRead\n", "")).ok, "im15g control: the files not looked at again after findstr reads red");

/* im15e: --delete-app-data asks for what the box asks: customUnInit, run over command lines, sets the data step on that switch whole
   and outside quotes alone, never on "=false", any other value or a longer name; the page then is not shown. */
const flagHolds = nsh => {
  const create = code(fnIn(nsh, "un.RemoveDataCreate")).join("\n");
  const skips = create.includes("${If} $RemoveDataAsked == \"1\"\nAbort\n${EndIf}");
  const init = code(macro(nsh, "customUnInit")), end = init.indexOf("${IfNot} ${Silent}");
  const body = init.slice(0, end < 0 ? 0 : end).join("\n").replace("${GetParameters} $R0", "StrCpy $R0 $etiudaCmd").replace(/\$\\t/g, "\t")
    .replace(/^\$\{IfNot\} \$\{Errors\}$/m, "IfErrors unLogicEnd").replace(/^\$\{EndIf\}$/m, "unLogicEnd:")
    .replace(/\$RemoveMyData/g, "$etiudaRemove").replace(/\$UninstallerFrom/g, "$etiudaFrom").replace(/\$OUTDIR/g, "$etiudaOut");
  const asks = params => { const R = { $R0: "r0", $R1: "r1", $R2: "r2", $R3: "r3", $R4: "r4" };
    const r = tryOr(() => replay("Function un.Flag\n" + body + "\nFunctionEnd\n", "un.Flag", { dirs: new Set(), files: new Map(), links: new Map() },
      Object.assign({}, R, { $etiudaCmd: params, $etiudaRemove: "was", $etiudaFrom: "", $etiudaOut: "I" }), [], { fns: ["un.Flag"] }), null);
    if (r && (r.V.$RemoveDataAsked === "1") !== (r.V.$etiudaRemove === "1")) return "the page's skip and the data step disagree";
    return r && r.stack.length === 0 && Object.keys(R).every(k => r.V[k] === R[k]) ? r.V.$etiudaRemove : "no run"; };
  const F = "--delete-app-data", wrong = [];
  for (const p of [F, "/S " + F, F + " /S", "/S " + F + " /currentuser", "/S\t" + F + "\t/currentuser", "/S  " + F + "  ", "\"/X=a b\" " + F, F + "=false " + F])
    if (asks(p) !== "1") wrong.push("not asked: " + p + " -> " + asks(p));
  for (const p of ["", "/S", "/S /currentuser", F + "=false", F + "=true", F + "=0 /S", "/S " + F + "=false /currentuser", F + "-later", F + "s", "/S " + F + "base /currentuser",
    "x" + F, "/S no-" + F, "\"" + F + "\"", "\"/X=a " + F + " b\"", F + "\""]) if (asks(p) !== "0") wrong.push("asked: " + p + " -> " + asks(p));
  return { ok: wrong.length === 0 && skips, wrong, skips };
};
check(flagHolds(NSH).ok, "im15e an uninstall given --delete-app-data, whole and wherever it stands, clears as a ticked Remove my data does (the same step, its"
  + " profile and its default folder), and does not ask; =false, =true, any other value, a longer name or the name inside quotes asks for nothing"
  + " (the template's own reading of the flag is held off by tools/patch-nsis.cjs, install-plan-selftest 14e)", JSON.stringify(flagHolds(NSH)));
check(!flagHolds(NSH.replace("    StrCpy $RemoveMyData \"1\"\n    StrCpy $RemoveDataAsked \"1\"\n    Goto unFlagDone\n", "    Goto unFlagDone\n")).ok,
  "im15e control: the flag read and not acted on reads red");
check(!flagHolds(NSH.replace("    StrCpy $R4 $R0 1 17\n", "    StrCpy $R4 \"\"\n")).ok, "im15e control: the name alone looked at, so =false asks, reads red");
check(!flagHolds(NSH.replace("    StrCmp $R3 \"in\" unFlagNext\n", "")).ok, "im15e control: the name inside quotes taken reads red");
/* im15j the page's own functions run as a person drives them: shown, ticked or unticked, left by Next or by Back, and shown again.
   Silent is false; the box is the one control. */
const pageDrive = nsh => {
  const V = {}, box = { state: 0 };
  let back = "";
  const val = s => String(s).replace(/^"(.*)"$/, "$1").replace(/\$\{BST_CHECKED\}/g, "1").replace(/\$[A-Za-z0-9]+/g, m => (V[m] !== undefined ? V[m] : m));
  const run = name => {
    const lines = code(fnIn(nsh, name)).map(l => l.replace(/\s+#.*$/, "")), open = [];
    if (!lines.length) throw new Error("no function " + name);
    for (const l of lines) {
      let m;
      if ((m = /^\$\{If\} (\S+) == (\S+)$/.exec(l))) { open.push(val(m[1]) === val(m[2])); continue; }
      if (l === "${If} ${Silent}") { open.push(false); continue; }
      if (l === "${Else}") { open.push(!open.pop()); continue; }
      if (l === "${EndIf}") { open.pop(); continue; }
      if (!open.every(Boolean)) continue;
      if (l === "Abort") return "skipped";
      if (/^\$\{NSD_CreateCheckbox\}/.test(l)) box.state = 0;
      else if (l === "${NSD_Check} $RemoveDataBox") box.state = 1;
      else if ((m = /^\$\{NSD_OnBack\} (\S+)$/.exec(l))) back = m[1];
      else if (l === "${NSD_GetState} $RemoveDataBox $0" || l === "SendMessage $RemoveDataBox 0x00F0 0 0 $0") V.$0 = String(box.state);
      else if ((m = /^StrCpy (\$\w+) (\S+)$/.exec(l))) V[m[1]] = val(m[2]);
      else if ((m = /^Call (un\.RemoveData\w*)$/.exec(l))) run(m[1]);
    }
    return "shown";
  };
  const walk = (asked, steps) => {
    V.$RemoveMyData = asked ? "1" : "0"; V.$RemoveDataAsked = asked ? "1" : "0"; box.state = 0;
    const seen = [];
    for (const step of steps) {
      back = "";
      if (run("un.RemoveDataCreate") === "skipped") { seen.push("skipped"); continue; }
      const was = box.state;
      if (step.tick !== undefined) box.state = step.tick;
      if (step.by === "next") run("un.RemoveDataLeave"); else if (back) run(back);
      seen.push(was + ">" + V.$RemoveMyData);
    }
    return seen.join(" ");
  };
  try {
    const out = {
      /* Next, then Back from the page after: shown again ticked, and unticked holds. */
      unticked: walk(false, [{ tick: 1, by: "next" }, { tick: 0, by: "next" }]),
      kept: walk(false, [{ tick: 1, by: "next" }, { by: "next" }]),
      /* Left by Back, to Welcome: what was shown last is what comes back. */
      back: walk(false, [{ tick: 1, by: "next" }, { tick: 0, by: "back" }, { by: "next" }]),
      tickedThenBack: walk(false, [{ tick: 1, by: "back" }, { by: "next" }]),
      asked: walk(true, [{ by: "next" }]) };
    const ok = out.unticked === "0>1 1>0" && out.kept === "0>1 1>1" && out.back === "0>1 1>0 0>0" && out.tickedThenBack === "0>1 1>1" && out.asked === "skipped";
    return { ok, out };
  } catch (e) { return { ok: false, out: e.message }; }
};
check(pageDrive(NSH).ok, "im15j the Remove my data box is shown again after Back as it was last left, ticked or not, and unticked there it holds; only the"
  + " --delete-app-data switch skips the page", JSON.stringify(pageDrive(NSH).out));
/* The pair a reinstall passes: the template runs the old uninstaller with /KEEP_APP_DATA and, where the installer was given it,
   --delete-app-data. customUnInit sets the step on the flag; customUnInstall's $CMDLINE scan, before the step, keeps everything. */
/* The folder the uninstaller was started from is $OUTDIR as the template's un.onInit first set it, from the $INSTDIR that the uninstaller's
   own restart (_?=) named, kept before anything sets it again: initMultiUser replaces $INSTDIR, not $OUTDIR. */
const TEMPLATE = name => tryOr(() => fs.readFileSync(path.join(path.dirname(require.resolve("app-builder-lib/package.json", { paths: [ROOT] })), "templates", "nsis", name), "utf8").replace(/\r\n/g, "\n"), "");
const fromKept = nsh => {
  const un = TEMPLATE("uninstaller.nsh"), mode = TEMPLATE("multiUser.nsh"), init = code(fnOf(un, "un\\.onInit"));
  const hook = code(macro(nsh, "customUnInit")), kept = hook.indexOf("StrCpy $UninstallerFrom $OUTDIR");
  return init[0] === "SetOutPath $INSTDIR" && init.filter(l => /SetOutPath|\$OUTDIR/.test(l)).length === 1 && init.indexOf("!insertmacro initMultiUser") > 0
    && init.indexOf("!insertmacro customUnInit") > init.indexOf("!insertmacro initMultiUser") && !/SetOutPath|\$OUTDIR/.test(mode)
    && mode.includes("StrCpy $INSTDIR $perUserInstallationFolder") && kept > -1 && kept < hook.findIndex(l => /^SetOutPath\b/.test(l))
    && (nsh.match(/StrCpy \$UninstallerFrom\b/g) || []).length === 1;
};
const pairHolds = nsh => {
  const un = code(macro(nsh, "customUnInstall")), from = un.indexOf("StrCpy $R0 $CMDLINE"), to = un.indexOf("${If} $RemoveMyData == \"1\"");
  if (from < 3 || to < from) return { ok: false, found: false };
  const named = t => t.replace(/\$CMDLINE/g, "$etiudaCmd").replace(/\$RemoveMyData/g, "$etiudaRemove").replace(/\$installMode/g, "$etiudaMode")
    .replace(/\$INSTDIR/g, "$etiudaInst").replace(/\$PROFILE/g, "$etiudaProfile").replace(/\$UninstallerFrom/g, "$etiudaFrom");
  const body = named(un.slice(from - 3, to).join("\n")), own = named(fnIn(nsh, "un.etiudaOwnInstall") || "");
  const text = "Function un.Scan\n" + body + "\nFunctionEnd\n" + (own ? "Function un.etiudaOwnInstall\n" + own + "\nFunctionEnd\n" : "");
  /* un.etiudaOwnSession has its own check (im15i): here it answers what `where.session` says, or keeps what it was given. */
  const after = (cmd, was, where) => { const fsys = { dirs: new Set(), files: new Map(), links: new Map() };
    const w = where || { mode: "all", inst: "C:\\Program Files\\Etiuda", profile: "C:\\Users\\admin" };
    const r = tryOr(() => replay(text, "un.Scan", fsys, { $R0: "r0", $R1: "r1", $R2: "r2", $etiudaCmd: cmd, $etiudaRemove: was,
      $etiudaMode: w.mode, $etiudaInst: w.inst, $etiudaProfile: w.profile, $etiudaFrom: w.from || "" }, [], { reg: w.reg, fns: ["un.Scan", "un.etiudaOwnInstall"], stubs: { "un.etiudaKeptLog": keptStub,
        "un.etiudaOwnSession": st => { if (w.session !== undefined) st[st.length - 1] = w.session; } } }), null);
    return r && r.stack.length === 0 && r.V.$R0 === "r0" && r.V.$R1 === "r1" && r.V.$R2 === "r2" ? r.V.$etiudaRemove + "|" + (r.fsys.kept || []).join(";") : null; };
  /* A per-user run started from `from`, the running account's registration naming `reg`: the template has put reg in $INSTDIR, or its
     default folder where there is none, which lies under the running account's own profile. */
  const user = (from, reg) => ({ mode: "CurrentUser", from, reg, profile: "C:\\Users\\pat", inst: reg || "C:\\Users\\pat\\AppData\\Local\\Programs\\Etiuda" });
  const OWN = "C:\\Users\\pat\\AppData\\Local\\Programs\\Etiuda", FAR = "D:\\Apps\\Etiuda", THEIRS = "C:\\Users\\ann\\AppData\\Local\\Programs\\Etiuda", U = "\"U.exe\"";
  const LOG = "the data of the Windows account this copy was installed for";
  const out = { reinstall: after("\"U.exe\" /S /KEEP_APP_DATA --delete-app-data _?=C:\\P", "1") === "0|", update: after("\"U.exe\" /S --updated", "1") === "0|",
    flagAlone: after("\"U.exe\" /S --delete-app-data", "1") === "1|" };
  const per = { own: after(U, "1", user(OWN, OWN)) === "1|", otherDrive: after(U, "1", user(FAR, FAR)) === "1|",
    slashes: after(U, "1", user(FAR + "\\", FAR)) === "1|" && after(U, "1", user(FAR, FAR + "\\\\")) === "1|",
    otherCase: after(U, "1", user(FAR.toUpperCase(), FAR.toLowerCase())) === "1|",
    /* Another account's copy, started by one that has its own registration, or none: $INSTDIR lies under the running account's profile. */
    otherCopy: after(U + " --delete-app-data", "1", user(THEIRS, OWN)) === "0|" + LOG, otherNone: after(U, "1", user(THEIRS, "")) === "0|" + LOG,
    unregistered: after(U, "1", user(OWN, "")) === "0|" + LOG, unknownFrom: after(U, "1", user("", "")) === "0|" + LOG && after(U, "1", user("", OWN)) === "0|" + LOG,
    prefix: after(U, "1", user(FAR + " old", FAR)) === "0|" + LOG && after(U, "1", user("D:\\Apps", FAR)) === "0|" + LOG,
    notAsked: after(U, "0", user(THEIRS, "")) === "0|", allUsers: after(U, "1") === "1|", keptBeforeReplaced: fromKept(nsh),
    allUsersOtherAccount: after(U, "1", { mode: "all", inst: "C:\\Program Files\\Etiuda", profile: "C:\\Users\\admin", session: "0" }) === "0|" };
  return { ok: Object.values(out).every(Boolean), out, perUser: Object.values(per).every(Boolean), per };
};
check(pairHolds(NSH).perUser, "im15h a per-user uninstall clears only where the folder it was started from, kept before the template replaces $INSTDIR, is the one"
  + " the running account's own registration names, on any drive; another account's copy, no registration or a folder that only begins alike"
  + " clears nothing and is named in the failure log; an all-users uninstall is not asked for a registration", JSON.stringify(pairHolds(NSH).per));
check(!pairHolds(NSH.replace("    Call un.etiudaOwnInstall\n", "")).perUser, "im15h control: a per-user uninstall clearing whichever account runs it reads red");
check(!pairHolds(NSH.replace("    StrCpy $R2 $UninstallerFrom\n", "    StrCpy $R2 $INSTDIR\n")).perUser,
  "im15h control: the template's $INSTDIR compared, another account's copy read as one's own, reads red");
check(!pairHolds(NSH.replace("    StrCmp $R1 \"\" unOwnNot\n", "")).perUser, "im15h control: nothing registered and no folder known read as a match reads red");
check(!pairHolds(NSH.replace("  StrCpy $UninstallerFrom $OUTDIR\n", "  StrCpy $UninstallerFrom $INSTDIR\n")).perUser,
  "im15h control: the folder kept after the template replaced it reads red");
check(pairHolds(NSH).ok, "im15e a reinstall's uninstall, /KEEP_APP_DATA with --delete-app-data beside it, keeps everything: the $CMDLINE scan runs after"
  + " customUnInit's flag and before the step; --delete-app-data alone still clears", JSON.stringify(pairHolds(NSH)));

/* im15i: un.etiudaOwnSession replayed: an all-users uninstall with no instance of the person's (started already elevated) clears only
   where the account it runs as is the one its session is logged on as; another account, no answer or nobody logged on keeps and names it. */
const sessionRun = (nsh, c) => {
  let asked = 0, freed = 0;
  const sys = (l, V) => {
    let m;
    if (/^System::Call 'secur32::GetUserNameExW\(i 2, w \.R1, \*i \$\{NSIS_MAX_STRLEN\}\)'$/.test(l)) V.$R1 = c.own;
    else if ((m = /^System::Call 'wtsapi32::WTSQuerySessionInformationW\(p 0, i -1, i (5|7), \*p \.R4, \*i \.R5\) i \.R6'$/.exec(l))) { asked++; V.$R6 = c.fails ? "0" : "1"; V.$R4 = m[1]; }
    else if ((m = /^System::Call 'kernel32::lstrcpynW\(w \.(R\d), p R4, i \$\{NSIS_MAX_STRLEN\}\) p'$/.exec(l))) V["$" + m[1]] = V.$R4 === "7" ? c.domain : c.user;
    else if (l === "System::Call 'wtsapi32::WTSFreeMemory(p R4)'") freed++;
    else throw new Error("the replay does not know " + l);
  };
  const regs = { $R0: "r0", $R1: "r1", $R2: "r2", $R3: "r3", $R4: "r4", $R5: "r5", $R6: "r6" };
  const r = tryOr(() => replay(nsh, "un.etiudaOwnSession", { dirs: new Set(), files: new Map(), links: new Map() }, Object.assign({}, regs),
    [c.ticked === undefined ? "1" : c.ticked], { fns: ["un.etiudaOwnSession"], sys, inner: c.inner, stubs: { "un.etiudaKeptLog": keptStub } }), null);
  if (!r || r.stack.length !== 1 || !Object.keys(regs).every(k => r.V[k] === regs[k]) || freed !== (c.fails ? 0 : asked)) return "no run";
  return c.note ? r.V.$etiudaKeptNote || "" : r.stack[0] + "|" + (r.fsys.kept || []).join(";");
};
const sessionHolds = nsh => {
  const LOG = "0|the data of the account running this uninstall, which may not be the one signed in here";
  const pat = { own: "PC\\pat", domain: "PC", user: "pat" };
  const out = { same: sessionRun(nsh, pat) === "1|", otherCase: sessionRun(nsh, Object.assign({}, pat, { own: "pc\\PAT" })) === "1|",
    otherAccount: sessionRun(nsh, Object.assign({}, pat, { own: "PC\\admin" })) === LOG,
    otherDomain: sessionRun(nsh, Object.assign({}, pat, { own: "CORP\\pat" })) === LOG,
    nobody: sessionRun(nsh, { own: "NT AUTHORITY\\SYSTEM", domain: "", user: "" }) === LOG,
    noAnswer: sessionRun(nsh, Object.assign({ fails: true }, pat)) === LOG,
    noName: sessionRun(nsh, { own: "", domain: "", user: "" }) === LOG,
    notTicked: sessionRun(nsh, Object.assign({}, pat, { own: "PC\\admin", ticked: "0" })) === "0|",
    inner: sessionRun(nsh, Object.assign({}, pat, { own: "PC\\admin", inner: true })) === "1|" };
  return { ok: Object.values(out).every(Boolean), out };
};
check(sessionHolds(NSH).ok, "im15i an all-users uninstall started already elevated clears an account's data only where that account is the one logged on"
  + " in its session; another account, nobody logged on or no answer clears nothing and names it; an instance the person's own started"
  + " is not asked", JSON.stringify(sessionHolds(NSH)));
check(!sessionHolds(NSH.replace("    StrCmp $R1 \"$R2\\$R3\" unSessionDone\n", "    Goto unSessionDone\n")).ok,
  "im15i control: any account taken as the one logged on reads red");
check(!sessionHolds(NSH.replace("    ${If} ${UAC_IsInnerInstance}\n      Goto unSessionDone\n    ${EndIf}\n", "")).ok,
  "im15i control: an instance the person's own started, asked about its own account, reads red");

/* im15k: where ticked data is kept for an account or a failed hand-off, the uninstaller's last page says so under its own text. Another account is
   named only where Windows answered all three and they differ; the other account's copy says only that the data stayed, and the failed
   hand-off that it may have. A box not ticked says nothing, and nothing else sets the note. A silent run shows no page. */
const keptPage = nsh => {
  const pat = { own: "PC\\admin", domain: "PC", user: "pat", note: true };
  const note = c => sessionRun(nsh, Object.assign({}, pat, c));
  const says = key => "$\\r$\\n$\\r$\\n$(" + key + ")";
  const handed = c => clearedWhere(nsh, Object.assign({ mode: "all", ownAppdata: "A" }, c)).note || "";
  const FROM = "D:\\Apps\\Etiuda";
  const own = "Function un.etiudaOwnInstall\n" + (fnIn(nsh, "un.etiudaOwnInstall") || "").replace(/\$UninstallerFrom/g, "$etiudaFrom") + "\nFunctionEnd\n";
  const copy = (ticked, reg) => { const r = tryOr(() => replay(own, "un.etiudaOwnInstall", { dirs: new Set(), files: new Map(), links: new Map() }, { $etiudaFrom: FROM },
    [ticked], { reg, fns: ["un.etiudaOwnInstall"], stubs: { "un.etiudaKeptLog": keptStub } }), null); return r ? r.V.$etiudaKeptNote || "" : "no run"; };
  const lines = key => nsh.split("\n").map(l => l.trim()).filter(l => l.startsWith("LangString " + key + " ${ID} ")).map(l => l.slice(key.length + 18));
  const out = {
    otherAccount: note({}) === says("etiudaDataKeptOtherAccount"), otherDomain: note({ own: "CORP\\pat" }) === says("etiudaDataKeptOtherAccount"),
    nobody: note({ own: "NT AUTHORITY\\SYSTEM", domain: "", user: "" }) === says("etiudaDataKept"), noAnswer: note({ fails: true }) === says("etiudaDataKept"),
    noName: note({ own: "" }) === says("etiudaDataKept"), noDomain: note({ domain: "" }) === says("etiudaDataKept"),
    noUser: note({ user: "" }) === says("etiudaDataKept"),
    otherCopy: copy("1", "C:\\Else") === says("etiudaDataKept"), unregistered: copy("1", "") === says("etiudaDataKept"),
    ownCopy: copy("1", FROM) === "", copyNotTicked: copy("0", "C:\\Else") === "",
    handOffFailed: handed({ inner: true }) === says("etiudaDataMayBeKept"), handedOver: handed({ inner: true, outerAppdata: "P" }) === "",
    noHandOff: handed({ inner: false }) === "",
    catalogsPerUser: handed({ mode: "user", inner: false, left: "K" }) === says("etiudaCatalogsKept") + "$\\r$\\nK",
    catalogsSameAccount: handed({ inner: true, ownAppdata: "P", outerAppdata: "P", left: "K" }) === says("etiudaCatalogsKept") + "$\\r$\\nK",
    catalogsHandedBack: handed({ inner: true, outerAppdata: "P", left: "K" }) === says("etiudaCatalogsKept") + "$\\r$\\nK",
    strongerStands: handed({ mode: "user", inner: false, left: "K", note: "STRONGER" }) === "STRONGER",
    same: note({ own: "PC\\pat" }) === "", notTicked: note({ ticked: "0" }) === "", inner: note({ inner: true }) === "",
    nowhereElse: (nsh.match(/StrCpy \$etiudaKeptNote /g) || []).length === 5,
    catalogWords: JSON.stringify(lines("etiudaCatalogsKept").map(l => l.replace(/ ;.*$/, ""))) === JSON.stringify([
      '"W\u00a0tym folderze mogły pozostać katalogi lub wprowadzone w\u00a0nich zmiany:"', '"Some catalogs, or changes made to them, may still be in this folder:"']),
    page: nsh.includes('\nVar etiudaKeptNote\n!define MUI_FINISHPAGE_TEXT "$(MUI_UNTEXT_FINISH_INFO_TEXT)$etiudaKeptNote"\n'),
    words: JSON.stringify([lines("etiudaDataKeptOtherAccount"), lines("etiudaDataKept"), lines("etiudaDataMayBeKept")]) === JSON.stringify([
      ['"Dane pozostały na tym komputerze, ponieważ program odinstalowano z innego konta Windows niż to, które jest zalogowane."',
        '"Your data is still on this computer, because the uninstall ran under a different Windows account from the one signed in."'],
      ['"Dane pozostały na tym komputerze."', '"Your data is still on this computer."'],
      ['"Dane mogły pozostać na tym komputerze."', '"Your data may still be on this computer."']]) };
  return { ok: Object.values(out).every(Boolean), out };
};
check(keptPage(NSH).ok, "im15k where ticked data is kept, the uninstaller's last page says so, in both languages; another account is given as the reason only"
  + " where Windows answered all three and they differ, and after a failed hand-off the data only may be there", JSON.stringify(keptPage(NSH).out));

/* im15l: what Remove my data leaves in Documents\Etiuda: the path the last page takes, only where a catalog is left or a folder cannot
   be listed, the failure log's entries for what could not be removed, and those for what was kept. */
const DESKS = DOCS + "\\desks", DESK1 = DESKS + "\\k-1", WORDS = DESK1 + "\\Team-0123abcd.ec";
const tree = (dirs, files, links, unlisted) => ({ dirs: new Set(dirs), files: new Map((files || []).map(p => [p, F(1)])),
  links: new Map(links || []), unlisted: new Set(unlisted || []) });
const deepTree = n => { const dirs = [DOCS, CATS]; let at = CATS; for (let i = 1; i <= n; i++) dirs.push(at += "\\" + i); return tree(dirs, [at + "\\Far.ec"]); };
const leftIn = nsh => {
  const got = (t, chosen) => { const r = docsRun(nsh, t, chosen); return r && r.stack.length === 0 ? [r.V.$etiudaKeptFolder, r.fsys.left || [], r.fsys.kept || []] : "no run"; };
  const is = (t, chosen, path, left, kept) => JSON.stringify(got(t, chosen)) === JSON.stringify([path, left, kept]);
  const nothing = (t, chosen) => is(t, chosen, "", [], []);
  const logOnly = (t, chosen) => is(t, chosen, "", [], [CATS]);
  const named = (t, chosen) => is(t, chosen, CATS, [], [CATS]);
  const desk = t => is(t, false, DESKS, [], [DESKS]);
  const stuck = tree([DOCS, CATS], [CATS + "\\Team.ec"]); stuck.locked = new Set([CATS + "\\Team.ec"]);
  const barred = tree([DOCS, CATS], [], [], [CATS]); barred.barred = new Set([CATS]);
  const out = {
    notThere: nothing(tree([])), isFile: nothing(tree([], [DOCS])),
    emptied: nothing(tree([DOCS, CATS, DESKS, DESK1], [CATS + "\\Team.ec"])),
    chosenEmpty: nothing(tree([DOCS, CATS]), true),
    linkToEmpty: nothing(tree([DOCS, "Y"], [], [[CATS, "Y"]])),
    danglingCatalogs: nothing(tree([DOCS], [], [[CATS, "Gone"]])),
    danglingDesks: nothing(tree([DOCS], [], [[DESKS, "Gone"]])),
    noWords: nothing(tree([DOCS, DESKS, DESK1], [DESK1 + "\\in-use.ec", DESK1 + "\\stats.estat", DESK1 + "\\seat.json", DESK1 + "\\join.json", DESKS + "\\loose.ec"])),
    deskLink: nothing(tree([DOCS, DESKS, "Y"], ["Y\\Own.ec"], [[DESKS + "\\k-9", "Y"]])),
    chosen: named(tree([DOCS, CATS], [CATS + "\\Team.ec"]), true),
    upper: named(tree([DOCS, CATS], [CATS + "\\TEAM.EC"]), true),
    nested: named(tree([DOCS, CATS, CATS + "\\Sub", CATS + "\\Sub\\In"], [CATS + "\\Sub\\In\\Team.ec"]), false),
    atBound: named(deepTree(8), false),
    pastBound: logOnly(deepTree(9), false),
    others: logOnly(tree([DOCS, CATS], [CATS + "\\notes.txt"]), false),
    ringOnly: logOnly(tree([DOCS, CATS], [CATS + "\\etiuda-ring.json"]), true),
    emptySub: logOnly(tree([DOCS, CATS, CATS + "\\Sub"]), false),
    linkInside: logOnly(tree([DOCS, CATS, "Y"], ["Y\\Team.ec"], [[CATS + "\\far", "Y"]]), true),
    linkNamed: logOnly(tree([DOCS, CATS, "Y"], [], [[CATS + "\\old.ec", "Y"]]), true),
    topLink: named(tree(["Z", "Z\\catalogs"], ["Z\\catalogs\\Team.ec"], [[DOCS, "Z"]]), false),
    catalogsLink: named(tree([DOCS, "Y"], ["Y\\Team.ec"], [[CATS, "Y"]]), false),
    stuck: is(stuck, false, CATS, [CATS + "\\Team.ec"], [CATS]),
    words: desk(tree([DOCS, CATS, DESKS, DESK1], [CATS + "\\Team.ec", WORDS])),
    wordsAlone: desk(tree([DOCS, DESKS, DESK1], [WORDS])),
    answer: desk(tree([DOCS, DESKS, DESK1], [DESK1 + "\\catalog-answer.ec"])),
    secondDesk: desk(tree([DOCS, DESKS, DESK1, DESKS + "\\k-2"], [DESK1 + "\\stats.estat", DESKS + "\\k-2\\Own.ec"])),
    both: is(tree([DOCS, CATS, DESKS, DESK1], [CATS + "\\Team.ec", WORDS]), true, DOCS, [], [CATS, DESKS]),
    notesAndWords: is(tree([DOCS, CATS, DESKS, DESK1], [CATS + "\\notes.txt", WORDS]), false, DESKS, [], [CATS, DESKS]),
    unlistedCatalogs: named(tree([DOCS, CATS], [], [], [CATS]), true),
    barred: named(barred, true),
    unlistedSub: named(tree([DOCS, CATS, CATS + "\\Sub"], [], [], [CATS + "\\Sub"]), true),
    unlistedDesks: desk(tree([DOCS, DESKS], [], [], [DESKS])),
    unlistedDesk: desk(tree([DOCS, DESKS, DESK1], [], [], [DESK1])) };
  return { ok: Object.values(out).every(Boolean), out };
};
const li = leftIn(NSH);
check(li.ok, "im15l a folder of Documents\\Etiuda left with something in it is logged as kept, and named on the last page only where it holds a"
  + " catalog: an .ec in catalogs\\ or a folder of it, one in a desk's folder that is not in-use.ec, both as Documents\\Etiuda; a folder that"
  + " cannot be listed counts; a link inside is not entered; an empty or absent folder, or a link leading nowhere, says nothing",
  JSON.stringify(li.out));
const leftRed = (from, to) => { const t = NSH.replace(from, to); return t !== NSH && !leftIn(t).ok; };
check(leftRed("        StrCmp $R5 \"in-use.ec\" unWordsNextFile\n", ""), "im15l control: the in-use notice read as a person's words reads red");
check(leftRed("      StrCpy $etiudaKeptFolder $R2\n", ""), "im15l control: what is left not handed on reads red");
check(leftRed("      StrCmp $R2 \".\" unHoldsNext\n", ""), "im15l control: an empty folder read as holding something reads red");
check(leftRed("      StrCmp $R4 \".ec\" 0 unCatalogNext\n", ""), "im15l control: any file taken for a catalog reads red");
check(leftRed("      IntOp $R4 $R4 & 0x410\n      IntCmp $R4 0x410", "      IntOp $R4 $R4 & 0x10\n      IntCmp $R4 0x410"), "im15l control: a link inside entered reads red");
check(leftRed("      IntCmp $R4 0x410 unCatalogNext\n", ""), "im15l control: a linked folder taken for a catalog by its name reads red");
check(leftRed("      IntCmp $etiudaDepth 8 unCatalogNext 0 unCatalogNext\n", ""), "im15l control: the walk with no bound reads red");
check(leftRed("      IntCmp $R1 2 unHoldsNowhere\n", ""),
  "im15l control: a link leading nowhere read as a folder that cannot be listed reads red");
check(leftRed("      IntCmp $R4 0x10 0 unWordsNextDesk unWordsNextDesk\n", ""), "im15l control: a linked desk folder looked into reads red");
check(!keptPage(NSH.replace("      StrCpy $etiudaKeptFolder $R8\n", "")).ok, "im15l control: the folder not handed back from the person's instance reads red");
check(!keptPage(NSH.replace("      ${If} $etiudaKeptNote == \"\"\n", "      ${If} 1 == 1\n")).ok, "im15l control: a stronger note written over reads red");

/* im15m: the label MUI makes for the finish text cuts a path with no space in it at its edge and reads an & as a mnemonic. */
const finishLabel = nsh => {
  const m = macro(nsh, "customUninstallPage"), show = code(fnIn(m, "un.etiudaFinishShow")).map(l => l.replace(/\s+# plant:\S+$/, ""));
  return /\n\s*!define MUI_PAGE_CUSTOMFUNCTION_SHOW un\.etiudaFinishShow\b/.test("\n" + m)
    && show.includes("FindWindow $0 \"#32770\" \"\" $HWNDPARENT $0") && show.includes("FindWindow $1 \"Static\" \"\" $0 $1")
    /* SS_EDITCONTROL 0x2000, which breaks a word longer than the line, and SS_NOPREFIX 0x80. */
    && show.includes("${NSD_AddStyle} $1 0x2080");
};
check(finishLabel(NSH), "im15m the uninstaller's last page wraps a long path inside its label and shows an & in it");
check(!finishLabel(NSH.replace("      ${NSD_AddStyle} $1 0x2080\n", "")), "im15m control: the label left as MUI makes it reads red");

/* ---- im16: the uninstall takes what a run left beside the folder, the program's files only ---- */
const besideTree = () => {
  const own = ini({ "Etiuda.exe": 9, "resources\\app.asar": 5, "staged-only.bin": 1 }, ["resources"]);
  return {
    dirs: new Set(["I", "I.setup-staging", "I.setup-staging\\resources", "I.setup-previous.1", "I.setup-previous.1\\resources",
      "I.setup-previous.2", "I.setup-previous.2\\resources", "I.setup-previous.2\\locales", "I.setup-previous.2\\Projects",
      "I.setup-previous.3", "I.setup-previous.3\\resources", "I.setup-previous", "X"]),
    files: new Map([["I\\Etiuda.exe", F(10)], ["I\\resources\\app.asar", F(6)], ["I\\etiuda-files.ini", F(1, NEW_LIST)],
      /* The hosted leg's plants: a stage with a list that is no list, and a numbered copy with none. */
      ["I.setup-staging\\Etiuda.exe", F(1)], ["I.setup-staging\\resources\\app.asar", F(1)], ["I.setup-staging\\etiuda-files.ini", F(1, "planted etiuda-files.ini")],
      ["I.setup-previous.1\\Etiuda.exe", F(1)], ["I.setup-previous.1\\resources\\app.asar", F(1)],
      ["I.setup-previous.2\\Etiuda.exe", F(9)], ["I.setup-previous.2\\old.dll", F(4)], ["I.setup-previous.2\\resources\\gone.bin", F(1)],
      ["I.setup-previous.2\\locales\\pl.pak", F(2)], ["I.setup-previous.2\\my-notes.txt", F(3)], ["I.setup-previous.2\\Projects\\a.txt", F(3)],
      /* A stage with its own list, stopped after the installer wrote its uninstaller and icon and before it listed them. */
      ["I.setup-previous.3\\Etiuda.exe", F(9)], ["I.setup-previous.3\\resources\\app.asar", F(5)], ["I.setup-previous.3\\staged-only.bin", F(1)],
      ["I.setup-previous.3\\Uninstall Etiuda.exe", F(1)], ["I.setup-previous.3\\uninstallerIcon.ico", F(1)], ["I.setup-previous.3\\etiuda-files.ini", F(1, own)],
      ["I.setup-previous\\Etiuda.exe", F(9)], ["X\\secret.txt", F(1)]]),
    links: new Map([["I.setup-previous.2\\lnk", "X"], ["I.setup-previous.2\\resources\\sub", "X"]]) };
};
const clearsBeside = nsh => {
  const r = tryOr(() => replay(nsh, "un.etiudaBesideClear", besideTree(), { $R7: "r7", $R8: "r8", $R9: "r9" }, ["I"],
    { fns: ["un.etiudaBesideClear", "un.etiudaAsideClear"] }), null);
  if (!r) return { ok: false, why: "no replay" };
  const gone = ["I.setup-staging", "I.setup-previous.1", "I.setup-previous.3"].every(p => !has(r, p));
  const left = [...r.fsys.files.keys(), ...r.fsys.dirs, ...r.fsys.links.keys()].filter(p => p.startsWith("I.setup-previous.2")).sort();
  /* The link inside resources, a tree counted whole, is never entered and so keeps resources too. */
  const kept = left.join() === ["I.setup-previous.2", "I.setup-previous.2\\Projects", "I.setup-previous.2\\Projects\\a.txt", "I.setup-previous.2\\lnk",
    "I.setup-previous.2\\my-notes.txt", "I.setup-previous.2\\resources", "I.setup-previous.2\\resources\\sub"].sort().join();
  const untouched = has(r, "I\\Etiuda.exe") && has(r, "I\\etiuda-files.ini") && has(r, "I.setup-previous\\Etiuda.exe") && has(r, "X\\secret.txt");
  const regs = r.V.$R7 === "r7" && r.V.$R8 === "r8" && r.V.$R9 === "r9" && r.stack.length === 0;
  const un = code(macro(nsh, "customRemoveFiles")), call = un.indexOf("Call un.etiudaBesideClear"), whole = un.indexOf("Call un.etiudaRemoveTree");
  const first = call > 1 && whole > call && un[call - 1] === "Push $INSTDIR" && un[call - 2] === "${IfNot} ${isUpdated}" && un[call + 1] === "${EndIf}";
  return { ok: gone && kept && untouched && regs && first, why: JSON.stringify({ gone, kept, left, untouched, regs, first }) };
};
const cb = clearsBeside(NSH);
check(cb.ok, "im16 a plain uninstall first takes what runs left beside the folder, while the folder's list can be read: a stage whose list"
  + " is no list and a numbered copy with none go whole, read by the install's list; a numbered copy keeps the person's file, folder and"
  + " link (its target untouched) and loses the program's, an older library beside the program among them; a stage with its own list"
  + " loses what it names and what the installer wrote beside it; the folder and the copy aside are left to the removals after", cb.why);
check(!clearsBeside(NSH.replace("        StrCmp $R5 \".dll\" unAsideOurs\n", "")).ok,
  "im16 control: an older build's library beside the program kept as the person's, the numbered copy left behind, reads red");
check(!clearsBeside(NSH.replace("        StrCmp $R9 \"\" 0 unBesideOwn\n", "        Goto unBesideOwn\n")).ok,
  "im16 control: a list without its count taken at its word, the stage left whole, reads red");
check(!clearsBeside(NSH.replace("      IntCmp $R5 0 0 unAsideSkip unAsideSkip\n", "")).ok,
  "im16 control: the link test taken out, the walk entering a link inside resources and deleting in its target, reads red");

/* ---- im19: A FOLDER OF A PERSON'S BY THE STAGE'S NAME is neither taken nor emptied, by an install or an uninstall. Every stage holds
   the list from its making, so one without it is a person's: the naming's own lines are run over folders in memory, and the uninstall's
   walk replayed; where the mark is written is read as text. ---- */
const stageNamed = (nsh, stands) => {
  const b = code(macro(nsh, "etiudaStageBegin")), from = b.indexOf("StrCpy $0 \"$etiudaBase${ETIUDA_STAGE_SUFFIX}\""), to = b.indexOf("StrCpy $etiudaStage $0");
  if (from < 0 || to < from) return "not named so";
  const V = { $etiudaBase: "I", $etiudaStage: "", $etiudaMakeTries: "", $0: "" }, set = new Set(stands);
  const val = s => s.replace(/^"(.*)"$/, "$1").replace("${ETIUDA_STAGE_SUFFIX}", ".setup-staging").replace("${ETIUDA_FILES}", "etiuda-files.ini").replace(/\$(etiuda\w+|0)/g, m => V[m]);
  let n = 0;
  const js = b.slice(from, to + 1).map(l => {
    let m;
    if ((m = /^StrCpy (\$\w+) (.+)$/.exec(l))) return "V[" + JSON.stringify(m[1]) + "]=val(" + JSON.stringify(m[2]) + ");";
    if ((m = /^IntOp (\$\w+) \1 \+ 1$/.exec(l))) return "V[" + JSON.stringify(m[1]) + "]=String(+V[" + JSON.stringify(m[1]) + "]+1);";
    if ((m = /^\$\{(DoWhile|If)\} \$\{FileExists\} (".+")$/.exec(l))) return (m[1] === "If" ? "if" : "while") + "(there(" + JSON.stringify(m[2]) + ")){";
    if (l === "${ExitDo}") return "break;";
    if (l === "${EndIf}" || l === "${Loop}") return "}";
    throw new Error("the reader does not know " + l);
  }).join("\n");
  new Function("V", "val", "there", js)(V, val, s => { if (++n > 200) throw new Error("runaway"); return set.has(val(s)); });
  return V.$etiudaStage;
};
const ST1 = "I.setup-staging", LISTED = p => [p, p + "\\etiuda-files.ini"];
const keepsPersonsStage = nsh => {
  const named = l => tryOr(() => stageNamed(nsh, l), "threw");
  const names = [named([]), named(LISTED(ST1)), named([ST1]), named([ST1].concat(LISTED(ST1 + ".1"))), named([ST1, ST1 + ".1"])];
  const right = names.join() === [ST1, ST1, ST1 + ".1", ST1 + ".1", ST1 + ".2"].join();
  /* Named before anything beside the folder is touched, since a run cut short there removes what $etiudaStage names. */
  const b = code(macro(nsh, "etiudaStageBegin")), named1 = b.indexOf("StrCpy $etiudaStage $0"), first = b.findIndex(l => /etiudaRenameRetry|etiudaRemoveTree|^RMDir|^CreateDirectory/.test(l));
  const early = named1 > -1 && named1 < first && b.filter(l => /^StrCpy \$etiudaStage /.test(l)).join() === "StrCpy $etiudaStage \"\",StrCpy $etiudaStage $0";
  const loops = b.indexOf("${Loop}", b.indexOf("CreateDirectory \"$etiudaStage\"")), marked = loops > -1 && b[loops + 1] === "!insertmacro etiudaStageMark";
  const mark = code(macro(nsh, "etiudaStageMark")).includes("FileOpen $0 \"$etiudaStage\\${ETIUDA_FILES}\" w") && code(macro(nsh, "etiudaStageLeft")).includes("!insertmacro etiudaStageMark");
  const again = ["etiudaStageAbort", "etiudaSwap"].every(n => { const m = code(macro(nsh, n)), at = m.indexOf("!insertmacro etiudaRemoveTree \"$etiudaStage\""); return at > -1 && m[at + 1] === "!insertmacro etiudaStageLeft"; });
  /* One the thirty tries could not clear, its list gone before the held file, is marked before the run ends 1618. */
  const sv = b.indexOf("${OrIf} ${FileExists} \"$etiudaStage\""), survivor = sv > -1 && b[sv + 1] === "!insertmacro etiudaStageLeft" && /^!insertmacro etiudaFailLog 1618 /.test(b[sv + 2]);
  return { ok: right && early && marked && mark && again && survivor, names, early, marked, mark, again, survivor };
};
const ps1 = keepsPersonsStage(NSH);
check(ps1.ok, "im19a a folder by the stage's name that no run made is left and the stage takes the next name that is free or a run's own; the name is"
  + " settled before anything is removed, and a stage holds its list from its making and again after a removal a held file cut short", JSON.stringify(ps1));
check(!keepsPersonsStage(NSH.replace("    ${If} ${FileExists} \"$0\\${ETIUDA_FILES}\"\n      ${ExitDo}\n    ${EndIf}\n    IntOp $etiudaMakeTries", "    ${ExitDo}\n    IntOp $etiudaMakeTries")).ok,
  "im19a control: the first name taken whatever stands there reads red");
check(!keepsPersonsStage(NSH.replace("  ${Loop}\n  !insertmacro etiudaStageMark\n", "  ${Loop}\n")).ok, "im19a control: a stage made without its mark reads red");
check(!keepsPersonsStage(NSH.replace("    !insertmacro etiudaStageLeft\n    !insertmacro etiudaFailLog 1618", "    !insertmacro etiudaFailLog 1618")).ok,
  "im19a control: a run's own folder that outlives its removal left without its mark, and so taken for a person's by the next run, reads red");
const uninstallKeepsPersons = nsh => {
  const names = ["", ".1", ".2"].map(n => ST1 + n), t = { dirs: new Set(["I"]), files: new Map([["I\\Etiuda.exe", F(10)], ["I\\etiuda-files.ini", F(1, NEW_LIST)]]), links: new Map() };
  for (const p of names) { [p, p + "\\resources"].forEach(d => t.dirs.add(d)); t.files.set(p + "\\Etiuda.exe", F(1)); t.files.set(p + "\\tool.exe", F(1)); t.files.set(p + "\\resources\\mine.txt", F(1)); }
  /* The second is a run's, stopped as its files were copied: the mark alone, with no count. */
  t.files.set(names[1] + "\\etiuda-files.ini", F(1, "[files]\r\n"));
  const r = tryOr(() => replay(nsh, "un.etiudaBesideClear", t, { $R7: "r7", $R8: "r8", $R9: "r9" }, ["I"], { fns: ["un.etiudaBesideClear", "un.etiudaAsideClear"] }), null);
  const whole = p => !!r && ["\\Etiuda.exe", "\\tool.exe", "\\resources\\mine.txt"].every(f => has(r, p + f));
  return { ok: whole(names[0]) && whole(names[2]) && !has(r, names[1]) && r.stack.length === 0, first: whole(names[0]), third: whole(names[2]), runs: !!r && !has(r, names[1]) };
};
const up1 = uninstallKeepsPersons(NSH);
check(up1.ok, "im19b the uninstall leaves a person's folder by a stage's name whole, a program and a resources folder in it among them, and takes a stopped"
  + " run's stage under a number", JSON.stringify(up1));
check(!uninstallKeepsPersons(NSH.replace("        IfFileExists \"$R7\\${ETIUDA_FILES}\" unBesideOne unBesideOn\n", "        Goto unBesideOne\n")).ok,
  "im19b control: a folder with no list read by the install's list, the person's program and resources gone, reads red");

/* ---- im18: the catch-all for a run NSIS ends itself, read from the script ---- */
const CATCH = { failed: { fn: ".onInstFailed", code: "28" }, cancel: { fn: "etiudaUserAbort", code: "29" } };
const catchAll = (nsh, readme) => {
  const unplant = l => l.replace(/\s+[#;] ?plant:\S+$/, "");
  const body = macro(nsh, "etiudaCatchAllFunctions");
  const fns = {};
  for (const [k, c] of Object.entries(CATCH)) fns[k] = code(fnIn(body, c.fn)).map(unplant);
  /* One function's lines in order: the log, the stage taken back, its empty folder removed
     under the stage's guard, the box after that guard (for Cancel none at all), the code set last. */
  const shape = (ls, c, boxed) => {
    const at = x => ls.indexOf(x);
    const log = ls.findIndex(l => l.startsWith("!insertmacro etiudaFailLog " + c + " "));
    const abort = at("!insertmacro etiudaStageAbort"), guard = at("${If} $etiudaStage != \"\""), rm = at("RMDir \"$etiudaStage\"");
    const box = at("!insertmacro etiudaFailBox " + c), end = guard > -1 ? ls.indexOf("${EndIf}", guard) : -1;
    const inGuard = i => guard > -1 && i > guard && i < end;
    const boxes = ls.filter(l => /^!insertmacro etiudaFailBox\b/.test(l)).length;
    return log > -1 && abort > log && rm > abort && inGuard(rm) && (boxed ? box > end && boxes === 1 : boxes === 0)
      && ls[ls.length - 1] === "SetErrorLevel " + c && ls.filter(l => /^SetErrorLevel /.test(l)).length === 1;
  };
  const failedOk = shape(fns.failed, CATCH.failed.code, true);
  const cancelOk = shape(fns.cancel, CATCH.cancel.code, false);
  /* Chained, never clobbered: MUI owns .onUserAbort and calls the installer pass's MUI_CUSTOMFUNCTION_ABORT last; no script here defines
     .onUserAbort, and .onInstFailed once. customHeader compiles the functions in the installer pass only. */
  const top = code(nsh).map(unplant).join("\n");
  const chained = /\n!ifdef BUILD_UNINSTALLER\n!else\n!define MUI_CUSTOMFUNCTION_ABORT etiudaUserAbort\n!endif\n/.test("\n" + top + "\n");
  const defs = name => ((nsh + "\n" + FOLDER).match(new RegExp("^[ \\t]*Function " + name.replace(/\./g, "\\.") + "\\s*$", "gm")) || []).length;
  const once = defs(".onUserAbort") === 0 && defs(".onInstFailed") === 1 && defs("etiudaUserAbort") === 1;
  const head = code(macro(nsh, "customHeader")), ins = head.indexOf("!insertmacro etiudaCatchAllFunctions");
  let open = [];
  head.slice(0, Math.max(0, ins)).forEach(l => { if (/^!if/.test(l)) open.push(l); else if (l === "!endif") open.pop(); });
  const compiled = ins > -1 && open.includes("!ifndef BUILD_UNINSTALLER") && !open.includes("!ifdef BUILD_UNINSTALLER");
  /* The two codes are their own: never NSIS's 0, 1 or 2, apart from each other, and set or logged nowhere else in the install. */
  const rest = nsh.replace(body, "") + "\n" + FOLDER + "\n" + read("tools/patch-nsis.cjs");
  const used = new Set((rest.match(/(?:SetErrorLevel|etiudaFailLog|etiudaFailBox) \d+|etiudaWholeCode "\d+"/g) || []).map(m => m.replace(/\D+/g, "")));
  const codes = Object.values(CATCH).map(c => c.code);
  const unique = codes[0] !== codes[1] && codes.every(c => !["0", "1", "2"].includes(c) && !used.has(c)) && used.size >= 8;
  const listed = codes.every(c => new RegExp("^\\| " + c + " \\| [^|\\n]+\\| [^|\\n]+\\|$", "m").test(readme));
  return { ok: failedOk && cancelOk && chained && once && compiled && unique && listed, failedOk, cancelOk, chained, once, compiled, unique,
    listed, used: [...used].sort() };
};
const ca1 = catchAll(NSH, README);
check(ca1.ok, "im18 a section's abort ends 28 (.onInstFailed) and Cancel 29 (etiudaUserAbort, MUI's last call in .onUserAbort), each"
  + " logged, the stage taken back and its folder removed where empty, the code left as the exit code; 28 shows the box and"
  + " Cancel none; both codes are their own and listed in README.md", JSON.stringify(ca1));
/* The outer copy as tools/patch-nsis.cjs fix 1 leaves multiUserUi.nsh, applied to a copy of node_modules' template in whichever state it is
   in: the elevated child's code read, 0 quitting, and the did-not-finish box for every other code but 0x666666 and Cancel's 29. */
const outerOf = () => {
  const lab = fs.mkdtempSync(path.join(os.tmpdir(), "installer-mends-outer-"));
  try {
    const tool = require(path.join(ROOT, "tools", "patch-nsis.cjs")), from = tool.getPaths(ROOT), to = tool.getPaths(lab);
    fs.mkdirSync(path.dirname(to.multiUserUi), { recursive: true });
    fs.copyFileSync(from.multiUserUi, to.multiUserUi);
    fs.copyFileSync(from.installSection, to.installSection);
    tool.applyNsisPatches(lab);
    return fs.readFileSync(to.multiUserUi, "utf8").replace(/\r\n/g, "\n");
  } catch (e) { return ""; } finally { fs.rmSync(lab, { recursive: true, force: true }); }
};
const outerSkips = ui => /\n\$\{If\} \$1 = 1\n\$\{If\} \$2 = 0\nQuit\b[^\n]*\n\$\{ElseIf\} \$2 <> 0x666666\n\$\{AndIf\} \$2 <> 29\nMessageBox [^\n]*"\$\(etiudaSetupNotFinished\)"[^\n]*\n\$\{EndIf\}\n/
  .test("\n" + code(ui).join("\n") + "\n");
const OUTER = outerOf();
check(outerSkips(OUTER), "im18 the outer copy of an elevated run shows its did-not-finish box for the child's code, except 0 (it quits), 0x666666"
  + " (the template's own) and 29, a Cancel the person chose", OUTER ? "" : "the patched copy could not be read");
{
  const ctl = (from, to, what) => {
    const x = NSH.replace(from, to);
    check(x !== NSH && !catchAll(x, README).ok, "im18 control: " + what + " reads red");
  };
  ctl("  !ifmacrodef etiudaCatchAllFunctions\n    !insertmacro etiudaCatchAllFunctions\n  !endif\n", "", "the catch-all never compiled from customHeader");
  ctl("!define MUI_CUSTOMFUNCTION_ABORT etiudaUserAbort", "!define MUI_CUSTOMFUNCTION_ABORT skipLicenseIfInner", "Cancel chained elsewhere, the catch-all left out");
  ctl("SetErrorLevel 28 # plant:code-inst-failed", "SetErrorLevel 2", "the section's abort left at NSIS's own 2");
  ctl("  SetErrorLevel 29 # plant:code-user-abort\n", "", "Cancel ending with NSIS's own 1");
  ctl("  !insertmacro etiudaFailLog 28 \"an install step failed\" \"none\"\n  !insertmacro etiudaStageAbort\n",
    "  !insertmacro etiudaFailLog 28 \"an install step failed\" \"none\"\n", "the stage left behind a section's abort");
  ctl("  !insertmacro etiudaFailLog 29 \"the install was cancelled\" \"none\"\n", "", "Cancel unlogged");
  ctl("  SetErrorLevel 29 # plant:code-user-abort\n", "  !insertmacro etiudaFailBox 29\n  SetErrorLevel 29 # plant:code-user-abort\n", "Cancel showing the box");
  ctl("  !insertmacro etiudaFailBox 28\n", "", "the section's abort with no box");
  ctl("      SetErrorLevel 27\n", "      SetErrorLevel 28\n", "28 also set by another step");
  const unlisted = README.replace(/^\| 29 \|[^\n]*\n/m, "");
  check(unlisted !== README && !catchAll(NSH, unlisted).ok, "im18 control: 29 missing from README.md's table reads red");
  const boxed29 = OUTER.replace(/\n[ \t]*\$\{AndIf\} \$2 <> 29\r?\n/, "\n");
  check(boxed29 !== OUTER && !outerSkips(boxed29), "im18 control: the outer copy's box shown for 29 reads red");
}

/* ---- im17: the hand-off compares the per-user copy's version with the build's ---- */
const VERSION_PAIRS = [["2.0.0", "2.0.0", ""], ["1.9.9", "2.0.0", ""], ["2.0.1", "2.0.0", "newer"], ["2.1", "2.0.5", "newer"],
  ["2.0", "2.0.1", ""], ["10.0.0", "9.9.9", "newer"], ["2.0.0", "2.0.0-dev", "newer"], ["2.0.0-dev", "2.0.0", ""],
  ["2.0.0-dev", "2.0.0-dev", ""], ["", "2.0.0", ""], ["junk", "2.0.0", ""], ["3.0.0-beta.1", "2.0.0", "newer"], ["2.0.0+7", "2.0.0", ""]];
const comparesVersions = nsh => {
  const off = [];
  for (const [mine, build, want] of VERSION_PAIRS) {
    const r = tryOr(() => replay(nsh, "un.etiudaVersionNewer", { dirs: new Set(), files: new Map(), links: new Map() },
      { $R0: "r0", $R1: "r1", $R2: "r2", $R3: "r3", $R4: "r4" }, [mine, build], { fns: ["un.etiudaVersionNewer", "un.etiudaVersionRest"] }), null);
    const kept = r && r.stack.length === 1 && ["$R0", "$R1", "$R2", "$R3", "$R4"].every(v => r.V[v] === v.slice(1).toLowerCase());
    if (!r || !kept || r.stack[0] !== want) off.push(mine + " vs " + build + ": " + (r ? JSON.stringify(r.stack) : "no replay"));
  }
  return { ok: off.length === 0, off };
};
const vc = comparesVersions(NSH);
check(vc.ok, "im17 the hand-off reads a per-user copy as newer only where it is (by number, part by part, and a release over its own"
  + " prerelease); the same version, an older one, and one with no readable version are not, so only those are removed", JSON.stringify(vc));
check(!comparesVersions(NSH.replace("IntCmp $R2 $R3 0 etiudaVerDone etiudaVerNewer", "IntCmp $R2 $R3 0 etiudaVerNewer etiudaVerDone")).ok,
  "im17 control: the comparison turned round, an older copy kept and a newer one removed, reads red");
check(!comparesVersions(NSH.replace("  StrCmp $R1 \"-\" etiudaVerNewer etiudaVerDone\n", "  Goto etiudaVerDone\n")).ok,
  "im17 control: a release read as the same as its own prerelease reads red");

/* ---- im20: each picture is a still, shown by NSIS itself ---- */
const stills = (nsh, cfg) => {
  const named = ["installerSidebar", "uninstallerSidebar", "installerHeader"]
    .filter(k => !(cfg && cfg.nsis && cfg.nsis[k] && fs.existsSync(path.join(ROOT, cfg.directories.buildResources, cfg.nsis[k]))));
  const byHand = code(nsh + "\n" + FOLDER)
    .filter(l => /nsDialogs::CreateTimer|SetTimer|LoadImage|LoadAndSetImage|NSD_Set(Stretched)?(Image|Bitmap)|SetBrandingImage|onGUIEnd|\b0x0?172\b/i.test(l));
  return { ok: named.length === 0 && byHand.length === 0, unnamed: named, byHand: byHand.slice(0, 4) };
};
const BUILD = tryOr(() => require(path.join(ROOT, "electron-builder.js")), null);
const st = stills(NSH, BUILD);
check(st.ok, "im20 the sidebar and header are electron-builder's three still pictures, and no script starts a timer or loads a picture by hand",
  JSON.stringify(st));
check(!stills(NSH + "\nnsDialogs::CreateTimer $0 33\n", BUILD).ok, "im20 control: a script that starts a timer reads red");
check(!stills(NSH, BUILD && { ...BUILD, nsis: { ...BUILD.nsis, installerHeader: undefined } }).ok, "im20 control: no header picture named reads red");

console.log("\n#counts checks=" + asserted + " failed=" + failed + " notRun=" + notRun);
console.log("installer-mends " + (failed ? failed + " failure(s)" : "passed " + asserted + " check(s)"));
process.exit(Math.min(failed, 63));
