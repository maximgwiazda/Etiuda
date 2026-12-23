"use strict";
/* HOW THE ORGANISATION'S SETTINGS ARE READ, HKLM\SOFTWARE\Policies\Etiuda: which question follows which, and what the answers come to.
   Pure: it starts no program; the caller runs each step. The desk and Studio hold this file alike, byte for byte. */

/* The key that holds it: reg answers 1 alike for a key not there, one refused and a reg switched off, and only this key's list, whose
   names a refused key keeps, tells them apart in every language. */
const ABOVE = "HKLM\\SOFTWARE\\Policies";
const HEAD = "HKEY_LOCAL_MACHINE\\SOFTWARE\\Policies\\Etiuda";

/* THE SECOND WAY, where reg cannot be started or fails: PowerShell at its fixed path, one constant text with nothing of the person's in
   it. Cmdlets and casts alone, since a computer that restricts scripts refuses .NET calls, the module by its own path, since a person's module
   folder is looked in first, and every string as its UTF-16 numbers, since the console's code page loses letters. */
const POWERSHELL = "C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe";
const SCRIPT = [
  "$ErrorActionPreference = 'Stop'",
  "Import-Module -Name 'C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\Modules\\Microsoft.PowerShell.Management\\Microsoft.PowerShell.Management.psd1'",
  "$at = 'Registry::" + HEAD + "'",
  "try { $key = Get-Item -LiteralPath $at; $all = Get-ItemProperty -LiteralPath $at } catch { 'etiuda ' + $_.CategoryInfo.Category; exit 0 }",
  "'etiuda begin'",
  "foreach ($name in $key.Property) { $v = $all.$name; $n = ([int[]][char[]]$name) -join ','"
    + "; if ($v -is [int]) { 'd ' + $n + ' ' + $v }"
    + " elseif ($v -is [string]) { 's ' + $n + ' ' + (([int[]][char[]]$v) -join ',') }"
    + " elseif ($v -is [string[]]) { 'm ' + $n + ' ' + (([int[]][char[]]($v -join [string][char]0)) -join ',') }"
    + " else { 'x ' + $n + ' ' } }",
  "'etiuda end'",
].join("; ");
const ARGS = Object.freeze(["-NoProfile", "-NonInteractive", "-Command", SCRIPT]);
/* The cmdlets expand a %NAME% in a value, and nothing a person can set may become the organisation's word: every name a person sets
   stands for itself here, and TEMP, which Windows needs, is a whole path, which no setting is. */
function secondEnv(temp) {
  const env = { SystemRoot: "C:\\Windows", windir: "C:\\Windows", SystemDrive: "C:" };
  for (const n of ["HOMEDRIVE", "HOMEPATH", "LOGONSERVER", "PATH", "USERDOMAIN", "USERNAME", "USERPROFILE"]) env[n] = "%" + n + "%";
  env.TEMP = /^[A-Za-z]:\\/.test(String(temp)) ? String(temp) : "%TEMP%"; /* plant:second-env */
  return env;
}

/** Whether reg's list of ABOVE names the key, or null where it is no such list. */
function listed(out) {
  const lines = String(out || "").split(/\r?\n/).map((l) => l.trim().toLowerCase());
  if (!lines.some((l) => l.startsWith("hkey_local_machine\\software\\policies\\"))) return null;
  return lines.includes(HEAD.toLowerCase());
}

const text16 = (codes) => (codes === "" ? "" : String.fromCharCode(...codes.split(",").map(Number)));
const quoted = (s) => '"' + s.replace(/[\\"]/g, "\\$&") + '"';
/* A string as reg export writes one in bytes, on one line. */
const wide = (s) => Buffer.from(s + "\u0000", "utf16le").toString("hex").replace(/..(?=.)/g, "$&,");
/** PowerShell's answer: {how: "text", text} in the form of reg export's file, "none", "refused", or "failed" where it is not whole. The word
 *  after "etiuda" is an error's category, a fixed name and the same in every language; a script the language mode stops names another. */
function secondAnswer(out) {
  const lines = String(out || "").split(/\r?\n/).filter((l) => l !== "");
  if (lines.length === 1 && lines[0] === "etiuda ObjectNotFound") return { how: "none" };
  if (lines.length === 1 && lines[0] === "etiuda PermissionDenied") return { how: "refused" };
  if (lines.length < 2 || lines[0] !== "etiuda begin" || lines[lines.length - 1] !== "etiuda end") return { how: "failed" };
  let text = "Windows Registry Editor Version 5.00\r\n\r\n[" + HEAD + "]\r\n";
  for (const line of lines.slice(1, -1)) {
    const m = /^([dsmx]) (\d+(?:,\d+)*) (-?\d+|\d+(?:,\d+)*)?$/.exec(line);
    if (!m || (m[1] === "d" && !/^-?\d+$/.test(m[3] || ""))) return { how: "failed" };
    const name = text16(m[2]);
    if (name === "(default)") continue;
    text += quoted(name) + "=" + (m[1] === "d" ? "dword:" + (Number(m[3]) >>> 0).toString(16).padStart(8, "0")
      : m[1] === "s" ? quoted(text16(m[3] || "")) : m[1] === "m" ? "hex(7):" + wide(text16(m[3] || "") + "\u0000") : "hex:") + "\r\n";
  }
  return { how: "text", text: text + "\r\n" };
}

/** The exit status a program ended with, however node reports it, or null where it never ran to one. */
function exitOf(err) { return err && typeof err.status === "number" ? err.status : err && typeof err.code === "number" ? err.code : null; }
const isLate = (err) => !!err && (err.code === "ETIMEDOUT" || err.killed === true);

/** THE READING, one step at a time: yields "export" (reg writes the key to a file), "list" (reg lists ABOVE) or "second" (PowerShell), each
 *  answered {err, out}, and returns {how}:
 *    "text"     read, `text` in the form of reg export's file
 *    "none"     the key is not there, by a list without it or by PowerShell's word; reg's exit 1 alone never says so
 *    "refused"  Windows keeps the key from this person, by PowerShell's word; `exit1` whether reg ended with 1
 *    "there"    the key is there and neither way could read it, for a reason nobody named; `exit1` the same
 *    "late"     a program was stopped at its time, so a later look may still answer; `there` where the key is known to be there
 *    "failed"   neither way could be run, and nothing is known of the key
 *  `second` beside "text" and "none" says PowerShell answered. `exported()` is the file's text, or null where it is not reg's. `waits`:
 *  somebody waits for the answer, so a reg that was late is not followed by a slower program. */
function* readSteps(exported, waits) {
  const first = yield "export";
  if (!first.err) { const text = exported(); if (text !== null) return { how: "text", text }; }
  let late = isLate(first.err), there = !first.err;
  if (late && waits) return { how: "late", there };
  const exit1 = exitOf(first.err) === 1;
  if (exit1) {
    const list = yield "list";
    const has = list.err ? null : listed(list.out);
    if (has === false) return { how: "none" }; /* plant:list-none */
    there = has === true;
    late = isLate(list.err);
  }
  const second = yield "second";
  const got = second.err ? { how: "failed" } : secondAnswer(second.out);
  if (got.how === "text" || got.how === "none") return Object.assign(got, { second: true });
  if (got.how === "refused") return { how: "refused", exit1 };
  if (there && !isLate(second.err)) return { how: "there", exit1 }; /* plant:policy-there */
  return late || isLate(second.err) ? { how: "late", there } : { how: "failed" };
}

module.exports = { ABOVE, HEAD, POWERSHELL, ARGS, secondEnv, listed, secondAnswer, readSteps };
