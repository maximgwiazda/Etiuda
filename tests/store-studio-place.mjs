/* A STUDIO IN THE PERSON'S STORE: what a desk makes of it (shell/sync/sync.cjs).
 *
 *     node tests/store-studio-place.mjs        exit code is the number of failed checks, capped at 63; 78 where it did not complete
 *
 * gate-kind: node
 *
 * A person's Studio enrols in their store as one more of their computers and keeps its own files in its own place,
 * desks/<its id>/, beside the desks': a file of its own (studio.json) and, where it writes a sync file, items under the "s:"
 * prefix. A desk follows only "k:" and "f:" items (follows), reads only a computer's sync.json (createStoreSync's theirs), and
 * clears only its own place's catalog files (its write), so nothing of Studio's reaches a desk's settings or catalogs and no
 * desk removes a file of Studio's.
 *
 *   sp1  follows takes no "s:" item, and syncRead of a sync file holding only "s:" items reads none of them
 *   sp2  a desk syncing a store whose roster lists a Studio, its place holding studio.json and a sync file of "s:" items, merges
 *        nothing from it (no patch, no copy, no ledger entry), and Studio's files are still in the mirror after the desk's write
 *   p1   PLANT in a copy of shell/sync/sync.cjs: follows taking any "s:" item turns sp1 red
 *   p2   PLANT in a copy: the desk's write clearing every place's files rather than its own catalogs turns sp2 red
 *   Each plant leaves the checkout's file byte for byte as it was.
 *
 * Invented keys and values only; node builtins, no window, no network. Scratch under the system's temp folder, removed after.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const require = createRequire(import.meta.url);
const WORK = fs.mkdtempSync(path.join(os.tmpdir(), "store-studio-place-"));
const EXPECTED = 4;
const PLANTS_OFF = process.env.ETIUDA_PLANTS === "off";
const SYNC = path.join(ROOT, "shell", "sync", "sync.cjs");

let asserted = 0, failed = 0, skipped = 0;
function check(ok, line) {
  asserted++;
  if (ok) console.log("  ok   " + line);
  else { failed++; console.log("  FAIL " + line); }
}
function skip(line) { skipped++; console.log("  SKIP  " + line); }
const sha = b => crypto.createHash("sha256").update(b).digest("hex");

const ST = require(path.join(ROOT, "shell", "sync", "store.cjs"));
const CH = require(path.join(ROOT, "shell", "relay", "channel.cjs"));
const DESK = { id: "k-" + "1".repeat(16), pub: "a".repeat(64) }, STUDIO = { id: "k-" + "2".repeat(16), pub: "b".repeat(64) };
const STUDIO_ITEMS = { "s:lead": { h: sha("x"), by: STUDIO.id, t: 5, seen: {}, v: "x" }, "s:teams": { h: sha("y"), by: STUDIO.id, t: 5, seen: {}, v: "y" } };

function sp1(SY) {
  const takes = ["s:lead", "s:teams", "s:", "s:k:eTheme"].filter(i => SY.follows(i));
  const doc = JSON.stringify({ kind: SY.SYNC_KIND, format: 1, by: STUDIO.id, items: STUDIO_ITEMS });
  const read = SY.syncRead(doc, STUDIO.id);
  const ok = takes.length === 0 && !!read && Object.keys(read.items).length === 0 && SY.follows("k:eTheme") === true;
  return { ok, detail: "taken " + JSON.stringify(takes) + ", read " + (read ? Object.keys(read.items).length : "none") };
}

async function sp2(SY, dir) {
  const keys = { k: "c".repeat(64), s: crypto.randomBytes(32).toString("hex"), rt: "d".repeat(32), url: "https://relay.example/" };
  const mirrorRoot = path.join(dir, "mirror"), mirror = path.join(mirrorRoot, keys.rt);
  const io = CH.diskIO(mirror);
  /* Studio's own place, as a Studio wrote it there: its file and a sync file of its own items. */
  const studioFile = JSON.stringify({ kind: "etiuda-studio-place", format: 1, by: STUDIO.id, t: 5 });
  io.write("desks/" + STUDIO.id + "/studio.json", studioFile);
  io.write("desks/" + STUDIO.id + "/sync.json", JSON.stringify({ kind: SY.SYNC_KIND, format: 1, by: STUDIO.id, items: STUDIO_ITEMS }));
  io.write("desks/" + STUDIO.id + "/c/" + "e".repeat(32) + ".ec", "{}");
  let state = null, applied = 0, here = null;
  const sync = SY.createStoreSync({
    me: { id: DESK.id, pub: DESK.pub, privateKey: null }, mirrorRoot,
    channel: opts => { here = opts.onHere; return { program: { loadTeamFile() {}, state: () => ({ sent: {} }) }, start() {}, stop: async () => {}, kick() {} }; },
    io: m => CH.diskIO(m), load: () => null, save: s => { state = s; },
    local: () => ({ "k:eTheme": "dark" }), held: () => [], pristine: () => [],
    apply: () => { applied++; return []; }, pubOf: ST.pubOf, canonBytes: CH.signedBytes, now: () => 1000,
  });
  sync.turn({ state: "on", keys: Object.assign({}, keys, { devices: [{ id: DESK.id, pub: DESK.pub, desk: DESK.id }, { id: STUDIO.id, pub: STUDIO.pub, desk: STUDIO.id }], rev: 2 }), store: {} });
  if (typeof here === "function") here();
  const r = sync.merge();
  const ledger = state && state.ledger ? Object.keys(state.ledger) : [];
  const still = ["studio.json", "sync.json", "c/" + "e".repeat(32) + ".ec"].every(n => {
    const b = io.read("desks/" + STUDIO.id + "/" + n);
    return !!b;
  });
  const fromStudio = ledger.filter(i => !i.startsWith("k:eTheme"));
  const ok = applied === 0 && fromStudio.length === 0 && still && (!r || (Object.keys(r.patch).length === 0 && r.copies.length === 0));
  return { ok, detail: "applied " + applied + ", ledger " + JSON.stringify(ledger) + ", Studio's files " + (still ? "kept" : "REMOVED") };
}

function fresh(file) { delete require.cache[file]; return require(file); }
async function planted(from, to, run) {
  const before = sha(fs.readFileSync(SYNC));
  const text = fs.readFileSync(SYNC, "utf8");
  const hits = text.split(from).length - 1;
  if (hits !== 1) return { turned: false, back: sha(fs.readFileSync(SYNC)) === before, detail: "the anchor is found " + hits + " times" };
  const copy = path.join(WORK, "sync-planted-" + crypto.randomBytes(4).toString("hex") + ".cjs");
  /* The copy sits outside shell/sync/, so its own require of nothing outside node builtins is all it needs. */
  fs.writeFileSync(copy, text.replace(from, to));
  let r = null;
  try { r = await run(fresh(copy)); } catch (e) { r = { ok: false, detail: "threw " + (e && e.message) }; }
  return { turned: !r.ok, back: sha(fs.readFileSync(SYNC)) === before, detail: r.detail };
}

async function main() {
  const SY = require(SYNC);
  const a = sp1(SY);
  check(a.ok, "sp1 follows takes no \"s:\" item and a sync file of \"s:\" items reads as none: " + a.detail);
  const dir2 = fs.mkdtempSync(path.join(WORK, "sp2-"));
  const b = await sp2(SY, dir2);
  check(b.ok, "sp2 a desk syncing beside a Studio merges nothing of Studio's and leaves its files in the mirror: " + b.detail);
  const plants = [
    ["p1", "follows taking any \"s:\" item", "  if (s.startsWith(\"f:\")) return CATALOG_RE.test(s.slice(2));\n  return false;",
      "  if (s.startsWith(\"f:\")) return CATALOG_RE.test(s.slice(2));\n  return s.startsWith(\"s:\");", m => sp1(m)],
    ["p2", "the desk's write clearing every place's files", "const mine = \"desks/\" + o.me.id + \"/c/\";", "const mine = \"desks/\";",
      m => sp2(m, fs.mkdtempSync(path.join(WORK, "p2-")))],
  ];
  for (const [id, what, from, to, run] of plants) {
    const line = id + " PLANT in a copy of shell/sync/sync.cjs: " + what + " turns the leg red, and the checkout's file is unchanged";
    if (PLANTS_OFF) { skip(line); continue; }
    const p = await planted(from, to, run);
    check(p.turned && p.back, line + ": " + p.detail + ", sha " + (p.back ? "unchanged" : "CHANGED"));
  }
}

try { await main(); }
catch (e) { check(false, "harness: " + (e && e.stack ? e.stack : e)); }
try { fs.rmSync(WORK, { recursive: true, force: true }); } catch { /* a temp folder */ }
console.log("#counts checks=" + asserted + " skipped=" + skipped + " failed=" + failed + " expected=" + EXPECTED);
if (asserted + skipped < EXPECTED) {
  console.log("SUITE DID NOT COMPLETE: " + (asserted + skipped) + " of " + EXPECTED + " checks ran");
  process.exit(78);
}
console.log(failed ? "  RESULT: FAIL " + failed + " of " + asserted : "  RESULT: ok " + asserted + " check(s)");
process.exit(Math.min(failed, 63));
