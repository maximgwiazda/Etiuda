/* A STAND-IN FOR reg.exe, for the legs that load the real shell/main.js in bare node (tests/team-join.mjs,
 * tests/team-desk.mjs). Until 2026-10-13 those legs ran the real reg.exe: the shell's policy reader exported this
 * machine's HKLM\SOFTWARE\Policies\Etiuda into every case, and shell/win-proxy.cjs queried the proxy keys. They
 * passed only because neither was set here (join-policy f7131c5).
 *
 *     const regStand = nodeRequire("./reg-stand.cjs").regStand(nodeRequire("node:child_process"), { policy: null });
 *
 * Called once, before the shell loads, with the node:child_process module itself. It replaces that module's execFile,
 * execFileSync, exec, execSync, spawn and spawnSync in place, and syncs the ES module bindings, so a require taken
 * anywhere later (the shell, win-proxy.cjs, a preload) gets the stand-in. Every call whose program is reg or reg.exe,
 * by any path, is answered here and none reaches the machine; every other call goes to the real function unchanged.
 * - HKLM\SOFTWARE\Policies\Etiuda, in either spelling of the hive and with either slash: with no policy (the default)
 *   it fails as reg.exe does for a key that is not there, which the shell reads as no policy. With `policy` given as
 *   the text of a .reg export, `reg export <key> <file>` writes it to <file> as reg.exe does: UTF-16LE behind FF FE,
 *   each bare line feed made CRLF. `reg query` of the key with a policy scripted throws, as not stood in.
 * - The proxy and Connections keys (machine policy, the user, machine settings, and Connections) fail as missing and are
 *   counted as `proxy`. With `proxy` given as a map or function, `reg query <key>` answers the scripted text.
 * - A query of Google DriveFS under HKLM (the client's key, its WOW6432Node twin and its policy key) is a read the shell
 *   is allowed, counted as `drive`: missing, or the DefaultMountPoint `drive` names for that key (a map of key to value).
 *   Any other verb on those keys is counted as `machine`.
 * - A query of MachineGuid under HKLM\SOFTWARE\Microsoft\Cryptography is a read the shell is allowed, counted as
 *   `machineId`: missing, or the MachineGuid `machineId` names. Any other verb or value on that key is counted as `machine`.
 * - Any other key under HKLM fails as missing and is counted as `machine`: a second reader of the machine's hive.
 * - Anything else (the theme reads) fails as missing and is counted as `user`.
 * - `reg query HKLM\SOFTWARE\Policies`, the list that says whether the policy key is there, answers with the key where a policy is
 *   scripted and without it where none is, and is counted as `list`.
 * - The shell's second way (shell/policy-read.cjs: PowerShell, its one constant text) is answered as a key not there, or throws, as not
 *   stood in, where a policy is scripted; counted as `second`. Any other cmd or PowerShell call whose words carry a registry path is
 *   never run, fails as missing and is counted as `reached`, so held() fails.
 * spawn of reg throws, as not stood in, and counts nothing. `regStand.held()` is the line a leg checks.
 *
 * Not covered: a reader that reaches the registry through a native addon. */
"use strict";
const fs = require("node:fs");
const path = require("node:path");
const { syncBuiltinESMExports } = require("node:module");
const { ARGS: SECOND_ARGS, POWERSHELL } = require("../shell/policy-read.cjs");
const STAND = Symbol.for("etiuda.reg-stand");

const norm = (x) => String(x).replace(/\//g, "\\");
const HIVE = /^(?:HKLM|HKEY_LOCAL_MACHINE)(?:\\|$)/i;
const POLICY = /^(?:HKLM|HKEY_LOCAL_MACHINE)\\SOFTWARE\\Policies\\Etiuda(?:\\|$)/i;
const DRIVE_KEY = /^(?:HKLM|HKEY_LOCAL_MACHINE)\\SOFTWARE\\(?:WOW6432Node\\)?(?:Policies\\)?Google\\DriveFS$/i;
const MACHINE_ID_KEY = /^(?:HKLM|HKEY_LOCAL_MACHINE)\\SOFTWARE\\Microsoft\\Cryptography$/i;
const PROXY = /^(?:HKCU|HKLM|HKEY_CURRENT_USER|HKEY_LOCAL_MACHINE)\\Software\\(?:Policies\\)?Microsoft\\Windows\\CurrentVersion\\Internet Settings(?:\\|$)/i;
const ABOVE = /^(?:HKLM|HKEY_LOCAL_MACHINE)\\SOFTWARE\\Policies$/i;
/* reg's list of the policies' own key, with the desk's key in it or not. */
const aboveList = (there) => ["", "HKEY_LOCAL_MACHINE\\SOFTWARE\\Policies\\Microsoft"].concat(there ? ["HKEY_LOCAL_MACHINE\\SOFTWARE\\Policies\\Etiuda"] : [], [""]).join("\r\n");
const isSecond = (file, args) => file === POWERSHELL && Array.isArray(args) && args.length === SECOND_ARGS.length && args.every((x, i) => x === SECOND_ARGS[i]);
const isRegShell = (file, args) => /^(?:cmd|powershell|pwsh)(?:\.exe)?$/i.test(path.win32.basename(String(file || "")))
  && /(?:^|[\s"'\\/])reg(?:\.exe)?(?=$|[\s"'])|HKLM:|HKCU:|Registry::|HKEY_/i.test((Array.isArray(args) ? args : []).map(String).join(" "));
const isReg = (file) => /^reg(\.exe)?$/i.test(path.win32.basename(String(file || "")));
/* A command line's words, a quoted word whole: enough for `reg export "HKLM\..." "C:\...\policy.reg" /y`. */
const words = (cmd) => Array.from(String(cmd).matchAll(/"([^"]*)"|(\S+)/g), (m) => (m[1] !== undefined ? m[1] : m[2]));

function connectionsBlob(flags) {
  const f = (flags !== undefined ? flags : 9) & 0xff;
  return "4600000002000000" + f.toString(16).padStart(2, "0").toUpperCase() + "00".repeat(47);
}

function connDump(flags, key) {
  const k = key || "HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Internet Settings\\Connections";
  return ["", k, "    DefaultConnectionSettings    REG_BINARY    " + connectionsBlob(flags), ""].join("\r\n");
}

function regStand(real, opts) {
  const o = opts || {};
  const calls = { export: 0, query: 0, other: 0, machine: 0, proxy: 0, user: 0, drive: 0, machineId: 0, list: 0, second: 0, reached: 0 };
  const orig = {};
  for (const k of ["execFile", "execFileSync", "exec", "execSync", "spawn", "spawnSync"]) orig[k] = real[k];
  const missing = () => {
    const e = new Error("ERROR: The system was unable to find the specified registry key or value.");
    e.status = 1;
    return { error: e };
  };
  /* The answer for a reg call, or null where the program is not reg. */
  const answer = (file, args, count) => {
    if (isSecond(file, args)) {
      if (count) calls.second++;
      if (o.policy != null) throw new Error("reg-stand: the second way is not stood in for a scripted policy");
      return { stdout: "etiuda ObjectNotFound\r\n" };
    }
    if (isRegShell(file, args)) { if (count) calls.reached++; return missing(); }
    if (!isReg(file)) return null;
    const a = (Array.isArray(args) ? args : []).map(String);
    const keys = a.map(norm);
    const verb = String(a[0] || "").toLowerCase();
    if (keys.some((x) => POLICY.test(x))) {
      if (count) calls[verb === "export" || verb === "query" ? verb : "other"]++;
      if (o.policy == null) return missing();
      if (verb === "export") {
        const text = String(o.policy).replace(/\r?\n/g, "\r\n");
        fs.writeFileSync(a[2], Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from(text, "utf16le")]));
        return { stdout: "" };
      }
      throw new Error("reg-stand: only reg export is stood in for a scripted policy, not reg " + verb);
    }
    if (verb === "query" && a.length === 2 && ABOVE.test(keys[1])) { if (count) calls.list++; return { stdout: aboveList(o.policy != null) }; }
    if (keys.some((x) => PROXY.test(x))) {
      if (count) calls.proxy++;
      if (o.proxy) {
        const k = keys.find((x) => PROXY.test(x));
        const v = typeof o.proxy === "function" ? o.proxy(k, a) : (typeof o.proxy === "object" ? o.proxy[k] : undefined);
        if (v instanceof Error) return { error: v };
        if (v !== undefined) return { stdout: String(v) };
      }
      return missing();
    }
    const driveKey = keys.find((x) => DRIVE_KEY.test(x));
    if (driveKey) {
      if (verb !== "query") { if (count) calls.machine++; return missing(); }
      if (count) calls.drive++;
      const named = o.drive && typeof o.drive === "object" ? Object.keys(o.drive).find((k) => norm(k).toLowerCase() === driveKey.toLowerCase()) : undefined;
      if (named === undefined) return missing();
      const full = driveKey.replace(/^HKLM\\/i, "HKEY_LOCAL_MACHINE\\");
      return { stdout: ["", full, "    DefaultMountPoint    REG_SZ    " + String(o.drive[named]), "", ""].join("\r\n") };
    }
    const machineIdKey = keys.find((x) => MACHINE_ID_KEY.test(x));
    if (machineIdKey) {
      const valAt = a.findIndex((x) => x.toLowerCase() === "/v");
      const valName = valAt >= 0 ? a[valAt + 1] : "";
      if (verb !== "query" || String(valName).toLowerCase() !== "machineguid") { if (count) calls.machine++; return missing(); }
      if (count) calls.machineId++;
      if (o.machineId === undefined) return missing();
      const full = machineIdKey.replace(/^HKLM\\/i, "HKEY_LOCAL_MACHINE\\");
      return { stdout: ["", full, "    MachineGuid    REG_SZ    " + String(o.machineId), "", ""].join("\r\n") };
    }
    if (count) calls[keys.some((x) => HIVE.test(x)) ? "machine" : "user"]++;
    return missing();
  };
  const out = (enc, s) => (enc && enc !== "buffer" ? String(s) : Buffer.from(String(s)));
  const encOf = (x) => (x && typeof x === "object" ? x.encoding : undefined);
  const later = (cb, r, enc) => setImmediate(() => cb && cb(r.error || null, r.error ? out(enc, "") : out(enc, r.stdout), out(enc, "")));
  const child = { pid: 0, on() { return this; }, once() { return this; }, kill() { return true; } };
  const fromLine = (cmd) => { const w = words(cmd); return [w[0], w.slice(1)]; };
  /* The real function. A reg call that gets here went past the stand-in, which is counted so that held() fails. */
  const pass = (file, k, args) => { if (isReg(file)) calls.reached++; return orig[k].apply(real, args); };
  Object.assign(real, {
    execFileSync(file, args, options) {
      const r = answer(file, args, true);
      if (!r) return pass(file, "execFileSync", arguments);
      if (r.error) throw r.error;
      return out(encOf(options), r.stdout);
    },
    execFile(file, args, options, cb) {
      const r = answer(file, args, true);
      if (!r) return pass(file, "execFile", arguments);
      later([args, options, cb].find((f) => typeof f === "function"), r, encOf(options));
      return child;
    },
    execSync(cmd, options) {
      const [file, args] = fromLine(cmd);
      const r = answer(file, args, true);
      if (!r) return pass(file, "execSync", arguments);
      if (r.error) throw r.error;
      return out(encOf(options), r.stdout);
    },
    exec(cmd, options, cb) {
      const [file, args] = fromLine(cmd);
      const r = answer(file, args, true);
      if (!r) return pass(file, "exec", arguments);
      later([options, cb].find((f) => typeof f === "function"), r, encOf(options));
      return child;
    },
    spawnSync(file, args, options) {
      const r = answer(file, args, true);
      if (!r) return pass(file, "spawnSync", arguments);
      const enc = encOf(options);
      return { pid: 0, status: r.error ? 1 : 0, signal: null, stdout: out(enc, r.error ? "" : r.stdout), stderr: out(enc, ""), output: [] };
    },
    spawn(file, args) {
      if (isReg(file) || isRegShell(file, args)) throw new Error("reg-stand: spawn of reg is not stood in; use execFileSync");
      return pass(file, "spawn", arguments);
    },
  });
  /* The shell refuses a reg call outside Electron unless the function making it carries this mark (shell/win-proxy.cjs, regOpts). */
  for (const k of ["execFileSync", "execFile", "execSync", "exec", "spawnSync"]) real[k][STAND] = true;
  syncBuiltinESMExports();
  const policyReads = () => calls.export + calls.query + calls.other;
  /* On Windows at least one policy read answered here and no other key of the machine's hive asked for; off Windows,
     where the shell reads no policy, no reg call at all. Either way no reg call reached the machine. */
  const held = () => (process.platform === "win32"
    ? policyReads() >= 1 && calls.machine === 0 && calls.reached === 0
    : policyReads() + calls.machine + calls.proxy + calls.user + calls.drive + calls.machineId + calls.list + calls.second + calls.reached === 0);
  const said = () => calls.export + " export, " + calls.query + " query, " + calls.other + " other of the policy key, "
    + calls.drive + " DriveFS query, " + calls.machineId + " MachineGuid query, " + calls.machine + " elsewhere in HKLM, " + calls.proxy + " proxy, " + calls.user + " outside it, "
    + calls.reached + " past the stand-in";
  return { calls, held, said, total: policyReads };
}

/* A leg's own stand-in for child_process's run functions, marked so the shell's guard (shell/win-proxy.cjs, regOpts) lets its
 * reg calls through. Node's own functions are never marked: a leg that passes one is refused here, since marking it would let
 * every later reg call in the process reach the machine. Returns the first function. */
function markStand(...fns) {
  const own = Object.values(require("node:child_process"));
  for (const f of fns) {
    if (typeof f !== "function") continue;
    if (own.includes(f) && f[STAND] !== true) throw new Error("reg-stand: node's own child_process function is not a stand-in");
    f[STAND] = true;
  }
  return fns[0];
}

module.exports = { regStand, markStand, connectionsBlob, connDump, aboveList, isSecond };
