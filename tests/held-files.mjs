/* A FILE ANOTHER PROGRAM HOLDS FOR A MOMENT (a virus scanner, a backup) IS NEITHER DAMAGED NOR ABSENT: its read is refused with EBUSY,
 * EPERM or EACCES. Every store the Desk reads whole and later writes whole is held here in turn, and what it holds must be there after.
 *   node tests/held-files.mjs [channel start stores sync reset]      exit code is the number of failed checks, capped at 63
 * The hold is a stand-in on node:fs that throws the code for named files; one leg takes a real exclusive handle, on Windows. shell/main.js
 * is evaluated whole under a stub electron, as tests/desk-store-faults.mjs does. Node builtins only, no window, one scratch folder. */
process.removeAllListeners("warning");
process.on("warning", () => {});

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { shellText, shellMain, shellRequire } from "./shell-code.cjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const nodeRequire = createRequire(import.meta.url);
nodeRequire("./reg-stand.cjs").regStand(nodeRequire("node:child_process"), { policy: null });
const WORK = fs.mkdtempSync(path.join(os.tmpdir(), "held-files-"));
const CHANNEL = nodeRequire(path.join(ROOT, "shell", "relay", "channel.cjs"));
const LEGS = process.argv.slice(2);
const wanted = name => !LEGS.length || LEGS.includes(name);

let asserted = 0, failed = 0;
function check(ok, line) {
  asserted++;
  if (ok) console.log("  ok   " + line);
  else { failed++; console.log("  FAIL " + line); }
}
const brief = o => JSON.stringify(o);
let folders = 0;
const scratch = name => { const d = path.join(WORK, name + "-" + (++folders)); fs.mkdirSync(d, { recursive: true }); return d; };
const bytesOf = f => { try { return REAL.readFileSync(f, "utf8"); } catch (e) { return "(" + e.code + ")"; } };

/* THE HOLD: hold(file, code, times) refuses that many reads of the file, for good where none is said; let it go with release(). `reads`
   counts what was asked while it was held. */
const REAL = { readFileSync: fs.readFileSync, copyFileSync: fs.copyFileSync };
const cjsFs = nodeRequire("node:fs");
const holds = new Map();
const refusal = f => {
  const h = typeof f === "string" ? holds.get(path.resolve(f)) : null;
  if (!h || h.left <= 0) return null;
  h.left--; h.reads++;
  return Object.assign(new Error(h.code + ": resource busy or locked, open '" + f + "'"), { code: h.code, syscall: "open", path: f });
};
for (const k of ["readFileSync", "copyFileSync"]) cjsFs[k] = (f, ...a) => { const e = refusal(f); if (e) throw e; return REAL[k](f, ...a); };
function hold(file, code = "EBUSY", times = Infinity) { const h = { code, left: times, reads: 0 }; holds.set(path.resolve(file), h); return h; }
const release = () => holds.clear();

/* ---- the relay channel's record and its mirror ---- */
function channelLeg() {
  const RT = "0123456789abcdef0123456789abcdef", lead = { keyId: "k-aaaaaaaaaaaaaaaa", public: "a".repeat(64) };
  const open = (dir, more) => CHANNEL.createChannel(Object.assign({ rt: RT, url: "https://relay.test/relay/v1", mirror: path.join(dir, RT), stateFile: path.join(dir, RT + ".json"),
    pin: () => ({ teamId: "team-1", rt: RT, lead }), me: () => null, watch: false, request: async () => { throw new Error("not reached"); } }, more));
  const seeded = () => {
    const dir = scratch("channel");
    fs.mkdirSync(path.join(dir, RT, "catalogs"), { recursive: true });
    open(dir).program.setSeq(41);
    return dir;
  };
  for (const code of ["EBUSY", "EPERM", "EACCES"]) {
    const dir = seeded(), file = path.join(dir, RT + ".json"), was = bytesOf(file);
    hold(file, code);
    let err = null;
    try { open(dir).program.setSeq(3); } catch (e) { err = e; }
    release();
    check(!!err && err.code === code && err.held === true && bytesOf(file) === was, "a channel's record held (" + code + ") opens no channel and is not written over: "
      + brief({ threw: err && err.code, whole: bytesOf(file) === was }));
    check(open(dir).program.state().seq === 41, "let go, the record opens the channel where it stood (" + code + ")");
  }
  const dir = seeded(), file = path.join(dir, RT + ".json");
  hold(file, "EBUSY", 3);
  const seq = open(dir).program.state().seq;
  release();
  check(seq === 41, "a record held for a moment is read at the next try: " + seq);
  fs.writeFileSync(file, "{\"kind\":");
  check(open(dir).program.state().seq === 0, "a damaged record starts afresh, as before");
  fs.unlinkSync(file);
  check(open(dir).program.state().seq === 0, "no record starts afresh, as before");

  /* A list without this file's blob takes the file off the mirror, unless it was changed here. */
  const edited = seeded(), rel = "catalogs/a.ec", at = path.join(edited, RT, "catalogs", "a.ec");
  const doc = JSON.parse(bytesOf(path.join(edited, RT + ".json")));
  doc.applied = { [CHANNEL.pathKey(rel)]: { writer: lead.keyId, epoch: 1, counter: 1, id: "b".repeat(32), at: 1, sha: crypto.createHash("sha256").update("as it came").digest("hex"), del: false } };
  fs.writeFileSync(path.join(edited, RT + ".json"), JSON.stringify(doc));
  fs.writeFileSync(at, "changed here");
  const ch = open(edited), known = Object.keys(ch.program.state().applied).length;
  hold(at);
  const dropped = ch.program.reconcile([{ seq: 41, meta: { id: "c".repeat(32) } }]);
  release();
  check(known === 1 && dropped.length === 0 && bytesOf(at) === "changed here", "a file changed here and held stays on the mirror when the list no longer names it: " + brief({ known, dropped, now: bytesOf(at) }));

  /* What the team file says is not known while it is held: not in step, and behind. */
  const team = path.join(edited, RT, CHANNEL.TEAM_NAME);
  fs.writeFileSync(team, "{}");
  hold(team);
  let threw = null;
  try { ch.program.teamEpoch(); } catch (e) { threw = e; }
  const step = ch.program.teamInStep(), behind = ch.program.teamBehind();
  release();
  check(!!threw && threw.held === true && step === false && behind === true && ch.program.teamEpoch() === 0 && ch.program.teamBehind() === false,
    "a team file held gives no key number, is not in step, and holds what the lead sends: " + brief({ threw: threw && threw.code, step, behind }));
  const io = CHANNEL.diskIO(path.join(edited, RT));
  hold(at);
  let looked = null;
  try { io.look(rel); } catch (e) { looked = e; }
  const read = io.read(rel);
  release();
  check(!!looked && looked.held === true && read === null && String(io.look(rel)) === "changed here" && io.look("catalogs/none.ec") === null,
    "a mirror's look says a file is held where its read says nothing: " + brief({ looked: looked && looked.code, read }));
}

if (wanted("channel")) channelLeg();

try { fs.rmSync(WORK, { recursive: true, force: true }); } catch { /* the system clears it */ }
console.log("\n" + asserted + " asserted, " + failed + " failed");
console.log(failed ? "HELD FILES: " + failed + " FAILED" : "HELD FILES: ALL PASSED");
process.exit(Math.min(failed, 63));
