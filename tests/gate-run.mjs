/* THE AREA RUN SHORTCUT COVERS ALL GATES. Node only.
 *
 *     node tests/gate-run.mjs
 *
 * An area run inherits green only from a run that covered it:
 * 1. A green file-mode record on the tree, then an area: the area runs its gates.
 * 2. A whole-chain record on the tree that stopped at a red, later marked machine: the area runs.
 * 3. A complete green area record on the tree whose ran misses one of this area's files: the area runs.
 * 4. A complete green whole-chain record covering every file: the area skips, naming the record.
 * 5. A planted removal of the coverage check turns leg 1 red, by the tree's plant convention, and honours ETIUDA_PLANTS=off.
 *
 * File mode profiles and fingerprint method checks (2026-11-08):
 * 6. File mode on a lab leg named only by the release profile runs it and writes a record with ETIUDA_PROFILE=release seen by the leg. A file named nowhere is still refused.
 * 7. A fingerprint stub that fails git once, then answers: no moved-tree verdict, and the gate's own exit stands.
 * 8. A stub where git never answers: the run stops with the "git did not answer" reason, and no moved-tree line.
 * 9. A real file written by a gate under the tree: still a moved-tree verdict (the control).
 * 10. A planted removal of the method check turns leg 7 red, by the tree's plant convention, and honours ETIUDA_PLANTS=off.
 *
 * Real profile attribution while installed app runs (2026-11-09):
 * 11. App running, a change in the stand-in profile, area mode: a warn line naming the cause, no hold, the run continues.
 * 12. App running, profile mode: exit 78, refused, named.
 * 13. No app running, the same change: the hold red as today (the control).
 * 14. A planted removal of the running-app check turns leg 1 red, by the tree's plant convention, honouring ETIUDA_PLANTS=off.
 */
import fs from "node:fs";
import os from "node:os";
import tls from "node:tls";
import path from "node:path";
import { spawn, spawnSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";
import { createRequire } from "node:module";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const PLANTS_OFF = process.env.ETIUDA_PLANTS === "off";
const E = createRequire(import.meta.url)("./engine.js");

/* The floor: every leg below runs or is skipped by name, or the tally says so rather than reading as a short green. */
const EXPECTED = 53;  /* +2 a link unlinked and never entered, a nest 300 deep (15i, 15j); +4 a step's own folder in its env, kept on red, and the sweep (15e to 15h); +2 visual and harness legs left to the release profile (20a, 20b); +3 plants run where they earn their cost (19a to 19c); +1 a shard whose only red is a flake (18g); +6 the local area going on past a red (18a to 18f); 14, +2 each step's own scratch (15a, 15b), +2 a customer's roots (15c, 15d), +4 the gate wall and the area lane (16a to 16d), +1 a walled gate's node arm (16e), +1 a zombie read as gone (16f), +4 which AppData the run sees (17a to 17d), +7 the registry keys this product owns (21a to 21g) */
let asserted = 0, failed = 0, skipped = 0;
function check(cond, line) {
  asserted++;
  if (cond) process.stdout.write("  ok   " + line + "\n");
  else { failed++; process.stdout.write("  FAIL " + line + "\n"); }
}

function skip(line) {
  skipped++;
  process.stdout.write("  SKIP " + line + "\n");
}

function gitCmd(args, cwd, env) {
  const r = spawnSync("git", args, { cwd, env, encoding: "utf8" });
  if (r.status !== 0) throw new Error("git " + args.join(" ") + " failed: " + (r.stderr || r.stdout));
  return String(r.stdout || "").trim();
}

function runTool(lab, args, customEnv = {}) {
  const env = Object.assign({}, process.env, {
    ETIUDA_RUNS: lab.runs,
    ETIUDA_CHAINS_PATH: lab.chainsPath,
    ETIUDA_LOCK_PATH: path.join(lab.root, "machine.lock"),
    /* Every leg here asks the tool for a run of its own, and several legs run area on one lab's tree in turn; area resume (fold 45)
       would carry the second of them whole from the first and run nothing, so it is off unless a leg names it. */
    ETIUDA_AREA_RESUME: "off",
    /* The real-profile sentinel snapshots a stand-in, never this machine's profile, unless a leg names another (a measurement:
       2795 reads of the real desk profile came from runs here that named none). */
    ETIUDA_REAL_PROFILE_OVERRIDE: path.join(lab.root, "real-profile-stand-in"),
    /* Which AppData the run sees is asked of a stand-in Packages folder, never this machine's own (leg 17). */
    ETIUDA_VIEW_PACKAGES: path.join(lab.root, "packages-stand-in"),
  }, customEnv);
  const r = spawnSync(process.execPath, [path.join(lab.lab, "tools", "gate-run.mjs"), ...args], {
    cwd: lab.lab,
    env,
    encoding: "utf8",
    windowsHide: true,
    timeout: 60000,
  });
  return {
    exit: r.status,
    out: String(r.stdout || "") + String(r.stderr || ""),
  };
}

function setupLab() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "etiuda-gate-run-lab-"));
  const lab = path.join(root, "lab");
  const runs = path.join(root, "runs");
  const chainsPath = path.join(root, "chains.jsonl");

  fs.mkdirSync(path.join(lab, "tools"), { recursive: true });
  fs.mkdirSync(path.join(lab, "tests"), { recursive: true });
  fs.mkdirSync(path.join(lab, "src"), { recursive: true });
  fs.mkdirSync(runs, { recursive: true });

  fs.copyFileSync(path.join(ROOT, "tools", "gate-run.mjs"), path.join(lab, "tools", "gate-run.mjs"));
  fs.copyFileSync(path.join(ROOT, "tools", "machine-lock.mjs"), path.join(lab, "tools", "machine-lock.mjs"));
  fs.copyFileSync(path.join(ROOT, "tools", "gates-for.mjs"), path.join(lab, "tools", "gates-for.mjs"));

  const pkg = {
    name: "etiuda",
    private: true,
    version: "0.0.0",
    scripts: {
      test: "node tests/a.mjs && node tests/b.mjs",
      a: "node tests/a.mjs",
      b: "node tests/b.mjs",
    },
  };
  fs.writeFileSync(path.join(lab, "package.json"), JSON.stringify(pkg, null, 2) + "\n");

  const standIn = path.join(root, "stand-in-profile");
  fs.mkdirSync(path.join(standIn, "etiuda"), { recursive: true });
  fs.mkdirSync(path.join(standIn, "Etiuda Studio"), { recursive: true });

  fs.writeFileSync(path.join(lab, "src", "leaf.mjs"), "export const leaf = 1;\n");
  fs.writeFileSync(path.join(lab, "tests", "a.mjs"), [
    'import fs from "node:fs";',
    'import path from "node:path";',
    'import "../src/leaf.mjs";',
    'if (process.env.ETIUDA_TOUCH_PROFILE === "1" && process.env.ETIUDA_REAL_PROFILE_OVERRIDE) {',
    '  const p = path.join(process.env.ETIUDA_REAL_PROFILE_OVERRIDE, "etiuda");',
    '  fs.mkdirSync(p, { recursive: true });',
    '  fs.writeFileSync(path.join(p, "window.json"), "touched\\n", "utf8");',
    '}',
    'if (process.env.ETIUDA_TOUCH_REGISTRY && process.env.ETIUDA_REGISTRY_STAND_IN) {',
    '  const f = process.env.ETIUDA_REGISTRY_STAND_IN, m = JSON.parse(fs.readFileSync(f, "utf8")), cu = "HKEY_CURRENT_USER\\\\Software\\\\";',
    '  if (process.env.ETIUDA_TOUCH_REGISTRY === "ours") {',
    '    m[cu + "Classes\\\\etiuda\\\\shell\\\\open\\\\command"] = { "(Default)": "REG_SZ lab" };',
    '    m[cu + "Microsoft\\\\Windows\\\\CurrentVersion\\\\Run"]["app.etiuda.desktop"] = "REG_SZ lab";',
    '  } else m[cu + "Other Vendor"] = { Seen: "REG_SZ lab" };',
    '  fs.writeFileSync(f, JSON.stringify(m));',
    '}',
    'if (process.env.ETIUDA_PLANT_PROBE) fs.writeFileSync(process.env.ETIUDA_PLANT_PROBE, String(process.env.ETIUDA_PLANTS ?? "(unset)"), "utf8");',
    'console.log("  ok   leg a");',
    'process.exit(0);',
    '',
  ].join("\n"));
  fs.writeFileSync(path.join(lab, "tests", "b.mjs"), "import \"../src/leaf.mjs\";\nconsole.log(\"  ok   leg b\");\nprocess.exit(0);\n");
  fs.mkdirSync(path.join(lab, "ignored"), { recursive: true });
  fs.writeFileSync(path.join(lab, ".gitignore"), "ignored/\n");
  fs.writeFileSync(path.join(lab, "ignored", "drift.txt"), "ignored drift content\n");

  const gitEnv = { ...process.env };
  delete gitEnv.GIT_DIR;
  delete gitEnv.GIT_INDEX_FILE;
  delete gitEnv.GIT_WORK_TREE;

  gitCmd(["init", "-q", "-b", "main"], lab, gitEnv);
  gitCmd(["add", "."], lab, gitEnv);
  gitCmd(["-c", "user.name=lab", "-c", "user.email=lab@example.invalid", "commit", "-q", "-m", "init"], lab, gitEnv);

  fs.writeFileSync(path.join(lab, "src", "leaf.mjs"), "export const leaf = 2;\n");
  gitCmd(["add", "."], lab, gitEnv);
  gitCmd(["-c", "user.name=lab", "-c", "user.email=lab@example.invalid", "commit", "-q", "-m", "change"], lab, gitEnv);

  const head = gitCmd(["rev-parse", "--short", "HEAD"], lab, gitEnv);
  const gitTree = gitCmd(["rev-parse", "HEAD^{tree}"], lab, gitEnv);

  return { root, lab, runs, chainsPath, gitEnv, head, gitTree, standIn };
}

function cleanLab(lab) {
  try { fs.rmSync(lab.root, { recursive: true, force: true }); } catch {}
}

/* 19 (a to c). PLANTS RUN WHERE THEY EARN THEIR COST. The lab's tests/a.mjs writes the ETIUDA_PLANTS it was given to a probe file.
   19a with nothing set, a file run and a script run each hand the gate ETIUDA_PLANTS=off, and each chain line says plants "off".
   19b --plants, and ETIUDA_PLANTS=on in the environment, each hand it "on", and the chain line says "on". 19c the default lifted
   (plant:plants-default-off): a file run with nothing set hands the gate something other than "off", so 19a's measure sees it. */
function plantsDefaultLegs() {
  const lab = setupLab();
  const probe = path.join(lab.root, "plants-probe.txt");
  const run = (args, plants) => {
    try { fs.unlinkSync(probe); } catch { /* none yet */ }
    const lines = () => fs.existsSync(lab.chainsPath) ? fs.readFileSync(lab.chainsPath, "utf8").split("\n").filter(Boolean) : [];
    const had = lines().length;
    const r = runTool(lab, args, { ETIUDA_PLANT_PROBE: probe, ETIUDA_PLANTS: plants });
    const seen = fs.existsSync(probe) ? fs.readFileSync(probe, "utf8").trim() : "(the gate did not run)";
    const now = lines();
    let recorded = "(no chain line)";
    if (now.length > had) { try { recorded = String(JSON.parse(now[now.length - 1]).plants); } catch { recorded = "(unreadable chain line)"; } }
    return { exit: r.exit, seen, recorded, say: args.join(" ") + " gave " + seen + ", recorded " + recorded + ", exit " + r.exit };
  };
  try {
    const f0 = run(["file", "tests/a.mjs"], "");
    const s0 = run(["a"], "");
    check([f0, s0].every(x => x.exit === 0 && x.seen === "off" && x.recorded === "off"),
      "19a with nothing set a file run and a script run hand the gate ETIUDA_PLANTS=off and the chain line says so: " + f0.say + "; " + s0.say);
    const f1 = run(["file", "tests/a.mjs", "--plants"], "");
    const e1 = run(["file", "tests/a.mjs"], "on");
    check([f1, e1].every(x => x.exit === 0 && x.seen === "on" && x.recorded === "on"),
      "19b --plants, or ETIUDA_PLANTS=on, hands the gate plants on and the chain line says so: " + f1.say + "; ETIUDA_PLANTS=on " + e1.say);
    if (PLANTS_OFF) {
      skip("19c lifting plant:plants-default-off runs plants in a file run with nothing set (ETIUDA_PLANTS=off)");
    } else {
      const toolFile = path.join(lab.lab, "tools", "gate-run.mjs");
      const src = fs.readFileSync(toolFile, "utf8");
      const planted = src.replace(/^[^\n]*\/\*\s*plant:plants-default-off\s*\*\/[^\n]*$/m,"/* plant:plants-default-off removed */");
      fs.writeFileSync(toolFile, planted);
      const p0 = run(["file", "tests/a.mjs"], "");
      fs.writeFileSync(toolFile, src);
      check(planted !== src && p0.exit === 0 && p0.seen !== "off",
        "19c lifting plant:plants-default-off runs plants in a file run with nothing set, which 19a's measure sees: " + p0.say);
    }
  } finally {
    cleanLab(lab);
  }
}

/* 18 (a to f). THE LOCAL AREA GOES ON PAST A RED. A lab repository whose second commit touches the
   chain's tests, so the area plans them. 18a the first red, the third green: all three run, the exit is the first red's, and the
   summary and the chain line name the red, with no stop. 18b the build gate (tests/build-fresh.mjs, in BUILD_GATES) red: the run
   stops after it, names the stop, and runs nothing after. 18c the test-only fix of 18a's red, resumed: only the red reruns, the
   greens carry. 18d a gate that refused goes on. 18e a green gate that touched the stand-in real profile: the run stops at once
   after it, exit 78. 18f a line that stopped after a green gate lends every green but that one; a line with no stop (written
   before) keeps the old rule, the last gate of a run that did not complete not lent. 18g a shard (ETIUDA_AREA_SHARD) whose only red
   is a gate red once and green at its one rerun: the run exits 0, the flake is named in the output, the summary and the chain line,
   no red holds, and the gate's own entry keeps its first exit so no resume lends it as a green. */
function pastRedLegs() {
  const RED = 'console.log("  FAIL leg 0");\nprocess.exit(1);\n', OK = 'console.log("  ok   leg 0");\nprocess.exit(0);\n';
  const made = [];
  const gitIn = (dir, args) => spawnSync("git", ["-c", "user.name=lab", "-c", "user.email=lab@example.invalid"].concat(args), { cwd: dir, encoding: "utf8", timeout: 30000 });
  const lab = (chain, files) => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "etiuda-gate-run-past-red-"));
    made.push(root);
    const l = { root, lab: path.join(root, "lab"), runs: path.join(root, "runs"), chainsPath: path.join(root, "chains.jsonl") };
    fs.mkdirSync(path.join(l.lab, "tools"), { recursive: true });
    fs.mkdirSync(path.join(l.lab, "tests"), { recursive: true });
    fs.mkdirSync(l.runs, { recursive: true });
    for (const t of ["gate-run.mjs", "machine-lock.mjs", "gates-for.mjs"]) fs.copyFileSync(path.join(ROOT, "tools", t), path.join(l.lab, "tools", t));
    fs.writeFileSync(path.join(l.lab, "package.json"), JSON.stringify({ name: "etiuda", private: true, version: "0.0.0",
      scripts: { test: chain.map(n => "node tests/" + n + ".mjs").join(" && ") } }, null, 2) + "\n");
    for (const rel of Object.keys(files)) fs.writeFileSync(path.join(l.lab, rel), files[rel]);
    l.g = args => gitIn(l.lab, args);
    l.g(["init", "-q", "-b", "main"]); l.g(["add", "."]); l.g(["commit", "-q", "-m", "base"]);
    for (const n of chain) fs.appendFileSync(path.join(l.lab, "tests", n + ".mjs"), "// touched\n");
    l.g(["add", "."]); l.g(["commit", "-q", "-m", "touch"]);
    l.standIn = path.join(root, "stand-in-profile");
    fs.mkdirSync(path.join(l.standIn, "etiuda"), { recursive: true });
    l.env = { ETIUDA_REAL_PROFILE_OVERRIDE: l.standIn, ETIUDA_INSTALLED_APP_RUNNING: "0" };
    return l;
  };
  const records = l => fs.readdirSync(l.runs).filter(f => f.endsWith(".json")).map(f => f.replace(/-\d{8}T.*$/, ""));
  const lastChain = l => { try { return JSON.parse(fs.readFileSync(l.chainsPath, "utf8").trim().split(/\r?\n/).pop()); } catch { return null; } };
  const summary = r => (String(r.out).split(/\r?\n/).filter(x => /^gate-run: \d+ of \d+ gate/.test(x)).pop() || "no summary");
  try {
    const a = lab(["g1", "g2", "g3"], { "tests/g1.mjs": RED, "tests/g2.mjs": OK, "tests/g3.mjs": OK });
    const ra = runTool(a, ["area", "HEAD~1"], a.env), ca = lastChain(a), na = records(a);
    check(ra.exit === 1 && ["tests-g1", "tests-g2", "tests-g3"].every(g => na.includes(g)) && /tests-g1 \(exit 1\)/.test(summary(ra))
      && !!ca && ca.stop === null && Array.isArray(ca.reds) && ca.reds.length === 1 && ca.reds[0].gate === "tests-g1" && ca.reds[0].exit === 1,
      "18a the local area goes on past a red: the first red and the third green all run, the exit is the first red's, the summary and the"
      + " chain line name the red and no stop: exit " + ra.exit + ", ran [" + na.join(",") + "], " + summary(ra) + ", stop " + JSON.stringify(ca && ca.stop));

    const b = lab(["build-fresh", "g2", "g3"], { "tests/build-fresh.mjs": RED, "tests/g2.mjs": OK, "tests/g3.mjs": OK });
    const rb = runTool(b, ["area", "HEAD~1"], b.env), cb = lastChain(b), nb = records(b);
    check(rb.exit === 1 && nb.includes("tests-build-fresh") && !nb.includes("tests-g2") && !nb.includes("tests-g3")
      && /STOPPED after tests-build-fresh: a build gate red/.test(summary(rb)) && !!cb && !!cb.stop && cb.stop.gate === "tests-build-fresh",
      "18b a build gate red stops the area after it, every later leg reading a stale build: exit " + rb.exit + ", ran [" + nb.join(",") + "], "
      + summary(rb) + ", stop " + JSON.stringify(cb && cb.stop));

    fs.writeFileSync(path.join(a.lab, "tests", "g1.mjs"), OK + "// fixed\n");
    a.g(["add", "."]); a.g(["commit", "-q", "-m", "g1 fixed"]);
    for (const f of fs.readdirSync(a.runs)) fs.unlinkSync(path.join(a.runs, f));
    const rc = runTool(a, ["area", "HEAD~2"], Object.assign({ ETIUDA_AREA_RESUME: "on" }, a.env)), cc = lastChain(a), nc = records(a);
    check(rc.exit === 0 && nc.includes("tests-g1") && !nc.includes("tests-g2") && !nc.includes("tests-g3")
      && !!cc && Array.isArray(cc.carried) && cc.carried.includes("tests-g2") && cc.carried.includes("tests-g3"),
      "18c the resume after a run that went past its red reruns only the red, its greens carried: exit " + rc.exit + ", ran [" + nc.join(",")
      + "], carried " + JSON.stringify(cc && cc.carried));

    const d = lab(["g1", "g2"], { "tests/g1.mjs": 'console.log("#refused lab-guard");\nprocess.exit(78);\n', "tests/g2.mjs": OK });
    const rd = runTool(d, ["area", "HEAD~1"], d.env), nd = records(d);
    check(rd.exit === 78 && nd.includes("tests-g1") && nd.includes("tests-g2") && /tests-g1 \(exit 78/.test(summary(rd)),
      "18d a gate that refused (no verdict) is named and the area goes on: exit " + rd.exit + ", ran [" + nd.join(",") + "], " + summary(rd));

    const e = lab(["g1", "g2"], { "tests/g2.mjs": OK, "tests/g1.mjs": ['import fs from "node:fs";', 'import path from "node:path";',
      'fs.writeFileSync(path.join(process.env.ETIUDA_REAL_PROFILE_OVERRIDE, "etiuda", "window.json"), "touched\\n");', OK].join("\n") });
    const re = runTool(e, ["area", "HEAD~1"], e.env), ce = lastChain(e), ne = records(e);
    check(re.exit === 78 && ne.includes("tests-g1") && !ne.includes("tests-g2") && /STOPPED after tests-g1: the real profile changed/.test(summary(re))
      && !!ce && !!ce.stop && ce.stop.gate === "tests-g1",
      "18e a gate that touched the real profile stops the area at once, a floor breach: exit " + re.exit + ", ran [" + ne.join(",") + "], " + summary(re));

    const f = lab(["g1", "g2", "g3"], { "tests/g1.mjs": OK, "tests/g2.mjs": OK, "tests/g3.mjs": OK });
    const head = f.g(["rev-parse", "--short", "HEAD"]).stdout.trim(), tree = f.g(["rev-parse", "HEAD^{tree}"]).stdout.trim();
    const STEPS = ["g1", "g2", "g3"].map(n => ({ file: "tests/" + n + ".mjs", cmd: "node tests/" + n + ".mjs", args: [] }));
    const gates = [{ gate: "tests-g1", exit: 1 }, { gate: "tests-g2", exit: 0 }, { gate: "tests-g3", exit: 0 }];
    const ask = extra => {
      fs.writeFileSync(f.chainsPath, JSON.stringify(Object.assign({ gate: "area", tree: f.lab, head, gitTree: tree, counts: { exitCode: 1 }, gates }, extra)) + "\n");
      const driver = path.join(f.root, "ask.mjs");
      fs.writeFileSync(driver, "import { pathToFileURL } from 'node:url';\n"
        + "const m = await import(pathToFileURL(" + JSON.stringify(path.join(f.lab, "tools", "gate-run.mjs")) + ").href);\n"
        + "const r = m.planAreaResume(" + JSON.stringify(f.lab) + ", " + JSON.stringify(STEPS) + ", process.argv[2], " + JSON.stringify(f.chainsPath) + ");\n"
        + "console.log(JSON.stringify({ reason: r.reason || '', carried: r.carried || null }));\n");
      const r = spawnSync(process.execPath, [driver, tree], { cwd: f.lab, encoding: "utf8", timeout: 30000,
        env: Object.assign({}, process.env, { ETIUDA_RUNS: f.runs, ETIUDA_CHAINS_PATH: f.chainsPath }) });
      try { return JSON.parse(String(r.stdout).trim().split(/\r?\n/).pop()); } catch { return { reason: "no answer: " + String(r.stderr).slice(-200), carried: null }; }
    };
    const ranOn = ask({ stop: null }), stopped = ask({ stop: { gate: "tests-g3", why: "the real profile changed" } }), old = ask({});
    check(JSON.stringify(ranOn.carried) === '["tests-g2","tests-g3"]' && JSON.stringify(stopped.carried) === '["tests-g2"]'
      && JSON.stringify(old.carried) === '["tests-g2"]',
      "18f a run that went on past its red lends every green, its last included; one that stopped lends all but the gate it stopped after;"
      + " a line with no stop keeps the old rule: " + JSON.stringify(ranOn.carried) + ", " + JSON.stringify(stopped.carried) + ", " + JSON.stringify(old.carried));

    /* A gate that is red at its first run and green after: the marker sits outside the lab's tree, so writing it moves no tree. */
    const gRoot = fs.mkdtempSync(path.join(os.tmpdir(), "etiuda-gate-run-flake-"));
    made.push(gRoot);
    const marker = path.join(gRoot, "ran-once");
    const FLAKY = 'import fs from "node:fs";\nconst m = ' + JSON.stringify(marker) + ';\nif (!fs.existsSync(m)) { fs.writeFileSync(m, "1"); '
      + 'console.log("  FAIL leg 0"); process.exit(1); }\nconsole.log("  ok   leg 0");\nprocess.exit(0);\n';
    const g = lab(["g1", "g2"], { "tests/g1.mjs": FLAKY, "tests/g2.mjs": OK });
    const rg = runTool(g, ["area", "HEAD~1"], Object.assign({ ETIUDA_AREA_SHARD: "1/1" }, g.env)), cg = lastChain(g);
    const gHolds = cg && Array.isArray(cg.reds) ? cg.reds.filter(r => r.class !== "warn").map(r => r.gate) : null;
    const gFlakes = cg && Array.isArray(cg.flakes) ? cg.flakes.map(r => r.gate + ":" + r.exit) : null;
    const gEntry = cg && Array.isArray(cg.gates) ? cg.gates.find(x => x.gate === "tests-g1") : null;
    check(rg.exit === 0 && /gate-run: FLAKE tests-g1: red \(exit 1\) then green at its one rerun/.test(rg.out)
      && /FLAKE tests-g1/.test(summary(rg)) && !!cg && cg.holds === false && !!gHolds && gHolds.length === 0
      && JSON.stringify(gFlakes) === '["tests-g1:1"]' && !!gEntry && gEntry.exit === 1,
      "18g a shard whose only red is a flake exits 0, names the flake and holds nothing: exit " + rg.exit + ", " + summary(rg) + ", holds "
      + JSON.stringify(cg && cg.holds) + ", hold reds " + JSON.stringify(gHolds) + ", flakes " + JSON.stringify(gFlakes) + ", its gate entry "
      + JSON.stringify(gEntry));
  } finally {
    for (const r of made) { try { fs.rmSync(r, { recursive: true, force: true }); } catch {} }
  }
}

/* 21 (a to g). THE REGISTRY KEYS THIS PRODUCT OWNS IN HKCU are compared before and after a run beside the real profile. Every
   leg reads a stand-in, a JSON file the lab's gate edits, never this machine's registry. 21a a gate that adds an owned key and
   an owned Run value fails the run naming both; 21b one that changes a key no one of ours owns passes, unchanged said; 21c a
   stand-in that cannot be read says "not compared" and claims no pass; 21d lifting plant:registry-compare turns 21a red; 21e
   reg's own output parsed through an injected reg, the uninstall entry's install key read, the packaged view said, and a run whose
   real profile is a stand-in calling no reader; 21f with the installed app running an area run warns in its own words, and 21g
   a profile run gives no verdict. A run that compared nothing never closes "all green". */
function registryLegs() {
  const gr = ARM_PLAN.gr;
  const cu = "HKEY_CURRENT_USER\\Software\\";
  const base = () => ({
    [cu + "Etiuda"]: { Seat: "REG_SZ lab" },
    [cu + "Other Vendor"]: {},
    [cu + "Policies"]: {},
    [cu + "Classes\\.ec"]: { "(Default)": "REG_SZ Etiuda.Catalog" },
    [cu + "Classes\\txtfile"]: {},
    [cu + "Microsoft\\Windows\\CurrentVersion\\Run"]: { Unrelated: "REG_SZ lab.exe" },
    [cu + "Microsoft\\Windows\\CurrentVersion\\Uninstall"]: {},
  });
  const reg = (touch, file, extra, args) => {
    const l = setupLab();
    const standIn = path.join(l.root, "registry-stand-in.json");
    if (file !== false) fs.writeFileSync(standIn, JSON.stringify(base()));
    try {
      const r = runTool(l, args || ["area", "HEAD~1...HEAD"], Object.assign({ ETIUDA_REGISTRY_STAND_IN: standIn, ETIUDA_INSTALLED_APP_RUNNING: "0" },
        touch ? { ETIUDA_TOUCH_REGISTRY: touch } : {}, extra || {}));
      let line = null, summary = null;
      try { line = JSON.parse(fs.readFileSync(l.chainsPath, "utf8").trim().split(/\r?\n/).pop()); } catch {}
      try { summary = JSON.parse(fs.readFileSync(path.join(l.runs, fs.readdirSync(l.runs).filter(f => /-summary-/.test(f)).pop()), "utf8")); } catch {}
      return { exit: r.exit, out: r.out, line, summary, closing: r.out.split(/\r?\n/).filter(x => /^gate-run: \d+ of \d+ gate/.test(x)).pop() || "no closing line" };
    } finally { cleanLab(l); }
  };
  const said = r => (r.out.split(/\r?\n/).filter(x => /registry|warn/i.test(x)).join(" | ") || "nothing said of the registry").slice(0, 900);
  const added = "HKCU\\Software\\Classes\\etiuda\\shell\\open\\command added", runValue = "HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Run: value app.etiuda.desktop added";
  const red = r => r.exit !== 0 && r.out.indexOf("FAIL touched the real registry: ") >= 0 && r.out.indexOf(added) >= 0 && r.out.indexOf(runValue) >= 0
    && !!r.line && r.line.registry === "changed" && r.line.reds.some(x => x.class === "hold" && x.cause.indexOf(added) >= 0);

  const ra = reg("ours");
  check(red(ra), "21a a gate that adds an owned Classes key and an owned Run value fails the run, naming each: exit " + ra.exit + ", " + said(ra));
  const rb = reg("other");
  check(rb.exit === 0 && rb.out.indexOf("the registry keys this product owns in HKCU are unchanged") >= 0 && rb.out.indexOf("touched the real registry") < 0
    && !!rb.line && rb.line.registry === "unchanged" && rb.out.indexOf("gate-run: the registry read is a stand-in") >= 0
    && /, all green; registry unchanged/.test(rb.closing),
    "21b a change to a key no one of ours owns passes, says the registry read is a stand-in and the owned keys unchanged, and closes all green: exit "
    + rb.exit + ", " + said(rb));
  const rc = reg(null, false);
  check(rc.out.indexOf("the registry was not compared: ") >= 0 && rc.out.indexOf("unchanged (") < 0 && rc.out.indexOf("touched the real registry") < 0
    && !!rc.line && /^not compared: /.test(rc.line.registry || "") && rc.closing.indexOf("all green") < 0 && /registry not compared$/.test(rc.closing),
    "21c a stand-in that cannot be read says the registry was not compared, before and after, and claims no pass: exit " + rc.exit + ", " + said(rc)
    + ", record " + JSON.stringify(rc.line && rc.line.registry) + ", closing " + rc.closing.slice(-120));

  /* The installed app running makes a change unattributable, as for the real profile: an area run warns in the registry's own
     words and counts it apart from the hygiene legs; a profile run, whose summary decides a customer build, gives no verdict. */
  const rf = reg("ours", true, { ETIUDA_INSTALLED_APP_RUNNING: "1" });
  check(rf.exit === 0 && rf.out.indexOf("WARN the real registry changed while the installed app ran, so it cannot be attributed: ") >= 0
    && rf.out.indexOf(added) >= 0 && rf.out.indexOf("HYGIENE") < 0 && /1 unattributed real profile or registry warn\(s\), nothing held; registry changed$/.test(rf.closing)
    && !!rf.line && rf.line.reds.length === 1 && rf.line.reds[0].class === "warn",
    "21f an area run whose owned registry changed while the installed app ran warns in its own words and count, and holds nothing: exit " + rf.exit
    + ", " + said(rf) + ", closing " + rf.closing.slice(-140));
  const rg = reg("ours", true, { ETIUDA_INSTALLED_APP_RUNNING: "1" }, ["release"]);
  check(rg.exit === 78 && rg.out.indexOf("the real registry changed while the installed app ran") >= 0 && rg.out.indexOf("refused, the run has no verdict") >= 0
    && !!rg.line && rg.line.reds.some(x => x.class === "hold" && x.exit === 78) && !!rg.summary && rg.summary.registry === "changed" && rg.summary.holds === true,
    "21g a profile run in the same state gives no verdict, its summary holding and saying the registry changed: exit " + rg.exit + ", summary "
    + JSON.stringify(rg.summary && { registry: rg.summary.registry, holds: rg.summary.holds }));

  if (PLANTS_OFF) skip("21d lifting plant:registry-compare lets 21a's change pass (ETIUDA_PLANTS=off)");
  else {
    const toolFile = path.join(ROOT, "tools", "gate-run.mjs"), src = fs.readFileSync(toolFile, "utf8");
    const planted = src.replace(/^[^\n]*\/\*\s*plant:registry-compare\s*\*\/[^\n]*$/m, "    /* plant:registry-compare removed */");
    const l = setupLab();
    const standIn = path.join(l.root, "registry-stand-in.json");
    fs.writeFileSync(standIn, JSON.stringify(base()));
    fs.writeFileSync(path.join(l.lab, "tools", "gate-run.mjs"), planted);
    let r;
    try {
      r = runTool(l, ["area", "HEAD~1...HEAD"], { ETIUDA_REGISTRY_STAND_IN: standIn, ETIUDA_INSTALLED_APP_RUNNING: "0", ETIUDA_TOUCH_REGISTRY: "ours" });
    } finally { cleanLab(l); }
    check(planted !== src && r.out.indexOf("leg a") >= 0 && r.out.indexOf("touched the real registry") < 0,
      "21d lifting plant:registry-compare lets 21a's change pass unnamed, so 21a sees its fault: the plant " + (planted !== src ? "found" : "MISSING")
      + ", exit " + r.exit + ", " + said(r));
  }

  /* reg's own shape, from an injected reg: four spaces before a name and between fields, a blank line between keys, exit 1 with
     an empty stdout for an absent key. */
  const U = cu + "Microsoft\\Windows\\CurrentVersion\\Uninstall", G = "{0000-lab}";
  const answers = {
    [cu.slice(0, -1)]: [cu.slice(0, -1), "", cu + "Etiuda", cu + G, cu + "Other Vendor"].join("\r\n"),
    [cu + "Etiuda"]: cu + "Etiuda\r\n    Seat    REG_SZ    lab\r\n    (Default)    REG_SZ    \r\n",
    [U]: U + "\r\n\r\n" + U + "\\" + G + "\r\n    DisplayName    REG_SZ    Etiuda 9.9.9\r\n\r\n" + U + "\\other\r\n    DisplayName    REG_SZ    Other\r\n",
    [cu + G]: cu + G + "\r\n    InstallLocation    REG_SZ    lab\r\n",
  };
  const calls = [];
  const exec = args => { calls.push(args.join(" ")); const t = answers[args[1]]; return t === undefined ? { status: 1, stdout: "" } : { status: 0, stdout: t }; };
  let snap = null, gone = null, view = [], strays = 0, control = 0, standInSnap = null;
  try {
    snap = gr.takeRegistrySnapshot(gr.regQueryReader(exec));
    gone = gr.takeRegistrySnapshot(gr.regQueryReader(() => ({ error: { code: "ENOENT" } })));
    /* The reader is chosen by the environment; reg itself is injected, so nothing of this machine is read. */
    standInSnap = gr.takeRegistrySnapshot(gr.registryReader({ ETIUDA_REAL_PROFILE_OVERRIDE: "stand-in-profile" }, args => { strays++; return exec(args); }));
    if (process.platform === "win32") gr.takeRegistrySnapshot(gr.registryReader({}, args => { control++; return exec(args); }));
    view = [gr.registryViewLine({ view: "merged", family: "Lab_family0000", over: ["etiuda"] }), gr.registryViewLine({ view: "plain" })];
  } catch (e) { snap = { ok: false, why: String(e && e.message || e) }; }
  const k = snap && snap.keys || {};
  check(!!snap && snap.ok && k[cu + "Etiuda"] && k[cu + "Etiuda"].Seat === "REG_SZ lab" && k[cu + "Etiuda"]["(Default)"] === "REG_SZ "
    && !!k[U + "\\" + G] && !k[U + "\\other"] && !!k[cu + G] && !k[cu + "Other Vendor"]
    && !!gone && gone.ok === false && /did not answer/.test(gone.why) && gr.compareRegistrySnapshots(gone, snap) === null
    && view[0].indexOf("Lab_family0000") >= 0 && view[1] === ""
    && strays === 0 && !!standInSnap && standInSnap.ok === false && /stand-in/.test(standInSnap.why) && (process.platform !== "win32" || control > 0),
    "21e reg's output read through an injected reg: the owned key's values, the Etiuda uninstall entry and the install key it names, nothing"
    + " else; a reg that cannot run is not read and compares as null; a packaged view is said: " + JSON.stringify(Object.keys(k)) + " | " + JSON.stringify(gone)
    + " | " + calls.length + " reg call(s); a stand-in profile's run called reg " + strays + " time(s), the control " + control);
}

function main() {
  const lab = setupLab();
  try {
    /* 1. A green file-mode record on the tree, then an area: the area runs its gates */
    fs.writeFileSync(lab.chainsPath, JSON.stringify({
      gate: "file tests/a.mjs",
      tree: lab.lab,
      head: lab.head,
      treeSha: lab.gitTree,
      gitTree: lab.gitTree,
      start: "2026-11-08T00:00:00.000Z",
      end: "2026-11-08T00:00:01.000Z",
      counts: { ok: 1, fail: 0, exitCode: 0 },
      reds: [],
      holds: false,
      ran: ["tests/a.mjs"],
    }) + "\n", "utf8");

    const r1 = runTool(lab, ["area", "HEAD~1...HEAD"]);
    check(r1.exit === 0 && r1.out.indexOf("rerunning nothing") < 0 && r1.out.indexOf("> node tests/a.mjs") >= 0,
      "1 a green file-mode record on the tree does not skip: area runs its gates");

    /* 2. A whole-chain record on the tree that stopped at a red, later marked machine: the area runs */
    fs.writeFileSync(lab.chainsPath, JSON.stringify({
      gate: "test",
      tree: lab.lab,
      head: lab.head,
      treeSha: lab.gitTree,
      gitTree: lab.gitTree,
      start: "2026-11-08T00:00:00.000Z",
      end: "2026-11-08T00:00:01.000Z",
      counts: { ok: 1, fail: 1, exitCode: 1 },
      reds: [{ gate: "tests-b", cmd: "node tests/b.mjs", exit: 1, cause: "machine", class: "hold" }],
      holds: true,
      ran: ["tests/a.mjs", "tests/b.mjs"],
    }) + "\n", "utf8");

    const marksPath = path.join(path.dirname(lab.chainsPath), "marks.jsonl");
    fs.writeFileSync(marksPath, JSON.stringify({
      run: { head: lab.head, start: "2026-11-08T00:00:00.000Z", gate: "test" },
      gate: "tests-b",
      cmd: "node tests/b.mjs",
      cause: "machine",
      escaped: false,
      marked: "2026-11-08T00:02:00.000Z",
    }) + "\n", "utf8");

    const r2 = runTool(lab, ["area", "HEAD~1...HEAD"]);
    check(r2.exit === 0 && r2.out.indexOf("rerunning nothing") < 0 && r2.out.indexOf("> node tests/a.mjs") >= 0,
      "2 a whole-chain record stopping at a red marked machine does not skip: area runs");

    /* 3. A complete green area record on the tree whose ran misses one of this area's files: the area runs */
    fs.writeFileSync(lab.chainsPath, JSON.stringify({
      gate: "area",
      tree: lab.lab,
      head: lab.head,
      treeSha: lab.gitTree,
      gitTree: lab.gitTree,
      start: "2026-11-08T00:05:00.000Z",
      end: "2026-11-08T00:06:00.000Z",
      counts: { ok: 1, fail: 0, exitCode: 0 },
      reds: [],
      holds: false,
      ran: ["tests/a.mjs"],
    }) + "\n", "utf8");

    const r3 = runTool(lab, ["area", "HEAD~1...HEAD"]);
    check(r3.exit === 0 && r3.out.indexOf("rerunning nothing") < 0 && r3.out.indexOf("> node tests/b.mjs") >= 0,
      "3 a complete green area record missing one file does not skip: area runs");

    /* 4. A complete green whole-chain record covering every file: the area skips, naming the record */
    fs.writeFileSync(lab.chainsPath, JSON.stringify({
      gate: "test",
      tree: lab.lab,
      head: lab.head,
      treeSha: lab.gitTree,
      gitTree: lab.gitTree,
      start: "2026-11-08T00:10:00.000Z",
      end: "2026-11-08T00:11:00.000Z",
      counts: { ok: 2, fail: 0, exitCode: 0 },
      reds: [],
      holds: false,
      ran: ["tests/a.mjs", "tests/b.mjs"],
    }) + "\n", "utf8");

    const r4 = runTool(lab, ["area", "HEAD~1...HEAD"]);
    check(r4.exit === 0 && r4.out.indexOf("rerunning nothing") >= 0 && r4.out.indexOf("test") >= 0
      && (r4.out.indexOf("cover") >= 0 || r4.out.indexOf("covering") >= 0),
      "4 a complete green whole-chain record covering every file skips and names the record");

    /* 5. A planted removal of the coverage check turns leg 1 red, by the tree's plant convention, and honours ETIUDA_PLANTS=off */
    if (PLANTS_OFF) {
      skip("5 planted removal of coverage check turns leg 1 red (ETIUDA_PLANTS=off)");
    } else {
      const toolFile = path.join(lab.lab, "tools", "gate-run.mjs");
      const toolSrc = fs.readFileSync(toolFile, "utf8");
      const PLANT_TAG = "/* plant:area-coverage */";
      const hasPlant = toolSrc.includes(PLANT_TAG);
      const plantedSrc = toolSrc.replace(/^[^\n]*\/\*\s*plant:area-coverage\s*\*\/[^\n]*$/m, "/* plant:area-coverage removed */");
      fs.writeFileSync(toolFile, plantedSrc);

      gitCmd(["add", "tools/gate-run.mjs"], lab.lab, lab.gitEnv);
      gitCmd(["-c", "user.name=lab", "-c", "user.email=lab@example.invalid", "commit", "-q", "-m", "plant"], lab.lab, lab.gitEnv);

      const plantHead = gitCmd(["rev-parse", "--short", "HEAD"], lab.lab, lab.gitEnv);
      const plantGitTree = gitCmd(["rev-parse", "HEAD^{tree}"], lab.lab, lab.gitEnv);

      fs.writeFileSync(lab.chainsPath, JSON.stringify({
        gate: "file tests/a.mjs",
        tree: lab.lab,
        head: plantHead,
        treeSha: plantGitTree,
        gitTree: plantGitTree,
        start: "2026-11-08T00:00:00.000Z",
        end: "2026-11-08T00:00:01.000Z",
        counts: { ok: 1, fail: 0, exitCode: 0 },
        reds: [],
        holds: false,
        ran: ["tests/a.mjs"],
      }) + "\n", "utf8");

      const rPlant = runTool(lab, ["area", "HEAD~2...HEAD"]);
      gitCmd(["reset", "--hard", "HEAD~1"], lab.lab, lab.gitEnv);

      const leg1TurnedRed = plantedSrc !== toolSrc && hasPlant && rPlant.exit === 0 && rPlant.out.indexOf("rerunning nothing") >= 0;
      check(leg1TurnedRed, "5 planted removal of coverage check turns leg 1 red: planted " + (plantedSrc !== toolSrc) + ", plant present " + hasPlant);
    }

    /* 6 (1). File mode on a lab leg named only by the release profile runs it and writes a record with ETIUDA_PROFILE=release seen by the leg. A file named nowhere is still refused */
    const relFile = path.join(lab.lab, "tests", "release-only.mjs");
    fs.writeFileSync(relFile, "console.log('  ok   profile ' + process.env.ETIUDA_PROFILE);\nprocess.exit(0);\n", "utf8");
    const pkgObj = JSON.parse(fs.readFileSync(path.join(lab.lab, "package.json"), "utf8"));
    pkgObj.scripts.release = "node tests/release-only.mjs";
    fs.writeFileSync(path.join(lab.lab, "package.json"), JSON.stringify(pkgObj, null, 2) + "\n", "utf8");
    gitCmd(["add", "."], lab.lab, lab.gitEnv);
    gitCmd(["-c", "user.name=lab", "-c", "user.email=lab@example.invalid", "commit", "-q", "-m", "add release-only leg"], lab.lab, lab.gitEnv);

    const rRel = runTool(lab, ["file", "tests/release-only.mjs"]);
    const runsFiles = fs.existsSync(lab.runs) ? fs.readdirSync(lab.runs).filter(f => f.startsWith("tests-release-only-") && f.endsWith(".json")) : [];
    const relRecord = runsFiles.length ? JSON.parse(fs.readFileSync(path.join(lab.runs, runsFiles[0]), "utf8")) : null;

    fs.writeFileSync(path.join(lab.lab, "tests", "unnamed.mjs"), "console.log('unnamed');\nprocess.exit(0);\n", "utf8");
    const rUnnamed = runTool(lab, ["file", "tests/unnamed.mjs"]);
    const leg6Ok = rRel.exit === 0
      && rRel.out.indexOf("profile release") >= 0
      && !!relRecord
      && relRecord.exit === 0
      && rUnnamed.exit === 78
      && rUnnamed.out.indexOf("no chain or gates-for names") >= 0;
    check(leg6Ok, "6 (1) file mode on a lab leg named only by release profile runs with ETIUDA_PROFILE=release and writes record; unnamed refused");

    /* 7 (2). A fingerprint stub that fails git once, then answers: no moved-tree verdict, and the gate's own exit stands */
    const rStubOnce = runTool(lab, ["file", "tests/a.mjs"], { ETIUDA_GIT_STUB: "fail-once" });
    const leg7Ok = rStubOnce.exit === 0 && rStubOnce.out.indexOf("the tree moved") < 0;
    check(leg7Ok, "7 (2) fingerprint stub that fails git once then answers: no moved-tree verdict and gate exit stands");

    /* 8 (3). A stub where git never answers: the run stops with the 'git did not answer' reason, and no moved-tree line */
    const rStubNever = runTool(lab, ["file", "tests/a.mjs"], { ETIUDA_GIT_STUB: "never-after" });
    const leg8Ok = rStubNever.exit === 78
      && rStubNever.out.indexOf("git did not answer") >= 0
      && rStubNever.out.indexOf("the tree moved") < 0;
    check(leg8Ok, "8 (3) stub where git never answers: stops with git did not answer reason and no moved-tree line");

    /* 9 (4). A real file written by a gate under the tree: still a moved-tree verdict (the control) */
    const mutatorFile = path.join(lab.lab, "tests", "mutator.mjs");
    fs.writeFileSync(mutatorFile,
      "import fs from 'node:fs';\nfs.writeFileSync('tests/moved-sample.txt', 'mutated');\nconsole.log('  ok   mutator');\nprocess.exit(0);\n", "utf8");
    pkgObj.scripts.mutator = "node tests/mutator.mjs";
    fs.writeFileSync(path.join(lab.lab, "package.json"), JSON.stringify(pkgObj, null, 2) + "\n", "utf8");
    gitCmd(["add", "."], lab.lab, lab.gitEnv);
    gitCmd(["-c", "user.name=lab", "-c", "user.email=lab@example.invalid", "commit", "-q", "-m", "add mutator"], lab.lab, lab.gitEnv);

    const rMutator = runTool(lab, ["file", "tests/mutator.mjs"]);
    try { fs.rmSync(path.join(lab.lab, "tests", "moved-sample.txt"), { force: true }); } catch {}
    const leg9Ok = rMutator.exit === 78 && rMutator.out.indexOf("the tree moved") >= 0;
    check(leg9Ok, "9 (4) a real file written by a gate under the tree: still a moved-tree verdict (the control)");

    /* 10 (5). A planted removal of the method check turns leg 2 red, by the tree's plant convention, and honours ETIUDA_PLANTS=off */
    if (PLANTS_OFF) {
      skip("10 (5) planted removal of method check turns leg 7 red (ETIUDA_PLANTS=off)");
    } else {
      const toolFile = path.join(lab.lab, "tools", "gate-run.mjs");
      const toolSrc = fs.readFileSync(toolFile, "utf8");
      const PLANT_TAG = "/* plant:method-check */";
      const hasPlant = toolSrc.includes(PLANT_TAG);
      const plantedSrc = toolSrc.replace(/^[^\n]*\/\*\s*plant:method-check\s*\*\/[^\n]*$/m, "/* plant:method-check removed */");
      fs.writeFileSync(toolFile, plantedSrc);

      const rPlantMethod = runTool(lab, ["file", "tests/a.mjs"], { ETIUDA_GIT_STUB: "fail-once" });
      fs.writeFileSync(toolFile, toolSrc);

      const leg2TurnedRed = plantedSrc !== toolSrc && hasPlant && rPlantMethod.exit === 78 && rPlantMethod.out.indexOf("the tree moved") >= 0;
      check(leg2TurnedRed, "10 (5) planted removal of method check turns leg 7 red: planted " + (plantedSrc !== toolSrc) + ", plant present " + hasPlant);
    }

    /* The mutator leaves the lab's scripts in a commit of its own, so the area legs below plan the chain they were written for:
       a fail-closed plan also runs the legs gates-for maps the diff's other files to, and the mutator, a gate that moves the tree,
       would be one. */
    {
      const pkgFile = path.join(lab.lab, "package.json");
      const p = JSON.parse(fs.readFileSync(pkgFile, "utf8"));
      delete p.scripts.mutator;
      fs.writeFileSync(pkgFile, JSON.stringify(p, null, 2) + "\n");
      fs.rmSync(path.join(lab.lab, "tests", "mutator.mjs"), { force: true });
      fs.rmSync(path.join(lab.lab, "tests", "moved-sample.txt"), { force: true });
      gitCmd(["add", "-A"], lab.lab, lab.gitEnv);
      gitCmd(["-c", "user.name=lab", "-c", "user.email=lab@example.invalid", "commit", "-q", "-m", "drop mutator"], lab.lab, lab.gitEnv);
    }
    /* Real profile attribution while installed app runs (2026-11-09) */
    const standIn = lab.standIn;

    /* 11 (1). App running, a change in the stand-in profile, area mode: a warn line naming the cause, no hold, the run continues */
    fs.rmSync(path.join(standIn, "etiuda", "window.json"), { force: true });
    const r11 = runTool(lab, ["area", "HEAD~1...HEAD"], {
      ETIUDA_REAL_PROFILE_OVERRIDE: standIn,
      ETIUDA_TOUCH_PROFILE: "1",
      ETIUDA_INSTALLED_APP_RUNNING: "1",
    });
    const leg11Ok = r11.exit === 0
      && r11.out.indexOf("the real profile changed while the installed app ran, so it cannot be attributed") >= 0
      && r11.out.indexOf("WARN") >= 0
      && r11.out.indexOf("FAIL touched the real profile") < 0;
    check(leg11Ok, "11 (1) app running, change in stand-in profile, area mode: warn line naming cause, no hold, run continues");

    /* 12 (2). App running, profile mode: exit 78, refused, named */
    fs.rmSync(path.join(standIn, "etiuda", "window.json"), { force: true });
    const r12 = runTool(lab, ["release"], {
      ETIUDA_REAL_PROFILE_OVERRIDE: standIn,
      ETIUDA_TOUCH_PROFILE: "1",
      ETIUDA_INSTALLED_APP_RUNNING: "1",
    });
    const leg12Ok = r12.exit === 78
      && r12.out.indexOf("the real profile changed while the installed app ran, so it cannot be attributed") >= 0
      && (r12.out.indexOf("refused") >= 0 || r12.out.indexOf("REFUSED") >= 0);
    check(leg12Ok, "12 (2) app running, profile mode: exit 78, refused, named");

    /* 13 (3). No app running, the same change: the hold red as today (the control) */
    fs.rmSync(path.join(standIn, "etiuda", "window.json"), { force: true });
    const r13 = runTool(lab, ["area", "HEAD~1...HEAD"], {
      ETIUDA_REAL_PROFILE_OVERRIDE: standIn,
      ETIUDA_TOUCH_PROFILE: "1",
      ETIUDA_INSTALLED_APP_RUNNING: "0",
    });
    const leg13Ok = r13.exit !== 0
      && r13.out.indexOf("touched the real profile") >= 0;
    check(leg13Ok, "13 (3) no app running, the same change: hold red as today (the control)");

    /* 15. EACH STEP'S SCRATCH IS ITS OWN AND GOES WITH IT. A leg that makes a lab under os.tmpdir() and leaves it, with a
       read-only file deep inside and a junction to a folder outside, leaves nothing after the step: the lab sat in a folder the
       runner made for that step, the folder is gone, and the junction's target is untouched. ETIUDA_KEEP_TMP=1 keeps it. */
    {
      const tmp = path.join(lab.root, "tmp"), outside = path.join(lab.root, "outside");
      fs.mkdirSync(tmp, { recursive: true });
      fs.mkdirSync(outside, { recursive: true });
      fs.writeFileSync(path.join(outside, "sentinel.txt"), "stays\n");
      fs.writeFileSync(path.join(lab.lab, "tests", "c.mjs"), [
        'import fs from "node:fs";',
        'import os from "node:os";',
        'import path from "node:path";',
        'const d = fs.mkdtempSync(path.join(os.tmpdir(), "leg-c-"));',
        'fs.mkdirSync(path.join(d, "deep", "deeper"), { recursive: true });',
        'const ro = path.join(d, "deep", "deeper", "ro.txt");',
        'fs.writeFileSync(ro, "r");',
        'fs.chmodSync(ro, 0o444);',
        'fs.symlinkSync(process.env.LEG_C_OUTSIDE, path.join(d, "link"), "junction");',
        'console.log("LEGC_TMP " + os.tmpdir());',
        'console.log("LEGC_DIR " + d);',
        'console.log("  ok   leg c");',
        '',
      ].join("\n"));
      /* File mode runs a file a chain names: the lab names this one for the leg, and is put back after it. */
      const pkgFile = path.join(lab.lab, "package.json"), pkgWas = fs.readFileSync(pkgFile, "utf8");
      const pkgNow = JSON.parse(pkgWas);
      pkgNow.scripts.c = "node tests/c.mjs";
      fs.writeFileSync(pkgFile, JSON.stringify(pkgNow, null, 2) + "\n");
      const env = { TEMP: tmp, TMP: tmp, TMPDIR: tmp, LEG_C_OUTSIDE: outside };
      const said = (out, key) => { const m = new RegExp("^" + key + " (.+)$", "m").exec(out); return m ? m[1].trim() : ""; };
      const r = runTool(lab, ["file", "tests/c.mjs"], env);
      const legTmp = said(r.out, "LEGC_TMP"), legDir = said(r.out, "LEGC_DIR");
      const own = !!legTmp && path.dirname(legTmp) === tmp && path.basename(legTmp).startsWith("egr-");
      const left = fs.readdirSync(tmp);
      const kept = fs.existsSync(path.join(outside, "sentinel.txt"));
      check(r.exit === 0 && own && !!legDir && !fs.existsSync(legDir) && left.length === 0 && kept,
        "15a a step's lab under os.tmpdir() sits in a folder the runner made for that step, and after the step that folder is gone,"
        + " a read-only file and a junction inside it with it, the junction's target untouched: exit " + r.exit + ", the step's tmpdir "
        + JSON.stringify(legTmp ? path.relative(lab.root, legTmp) : "") + ", the lab " + (legDir && fs.existsSync(legDir) ? "left" : "gone")
        + ", " + left.length + " left in tmp, sentinel " + (kept ? "kept" : "GONE"));
      const k = runTool(lab, ["file", "tests/c.mjs"], Object.assign({ ETIUDA_KEEP_TMP: "1" }, env));
      const kDir = said(k.out, "LEGC_DIR");
      check(k.exit === 0 && !!kDir && fs.existsSync(kDir) && /kept the step's scratch .*ETIUDA_KEEP_TMP=1/.test(k.out),
        "15b with ETIUDA_KEEP_TMP=1 the step's scratch stays for a red being read, and the run names where: exit " + k.exit
        + ", the lab " + (kDir && fs.existsSync(kDir) ? "kept" : "gone"));
      /* A lab left standing loses its junction before the lab is cleared, so the clearing never reaches the folder outside. */
      for (const d of [kDir, legDir]) {
        if (!d) continue;
        try { fs.unlinkSync(path.join(d, "link")); } catch { try { fs.rmdirSync(path.join(d, "link")); } catch {} }
      }

      /* 15e to 15h. A step's TEMP, TMP and TMPDIR all name its own folder, which holds this runner's record; a red keeps the
         folder for its reader and says where; the sweep at a run's start takes a day-old folder whose run has ended, and
         nothing younger, nothing whose run still runs, nothing of another name. */
      fs.writeFileSync(path.join(lab.lab, "tests", "d.mjs"), [
        'import fs from "node:fs";',
        'import os from "node:os";',
        'import path from "node:path";',
        'const t = os.tmpdir();',
        'fs.mkdirSync(path.join(t, "lab-d"));',
        'let rec = {}; try { rec = JSON.parse(fs.readFileSync(path.join(t, "gate-run.json"), "utf8")); } catch {}',
        'console.log("LEGD " + JSON.stringify({ TEMP: process.env.TEMP, TMP: process.env.TMP, TMPDIR: process.env.TMPDIR, t, owner: rec.pid === process.ppid }));',
        'console.log(process.env.LEG_D_RED ? "  FAIL leg d" : "  ok   leg d");',
        'process.exit(process.env.LEG_D_RED ? 1 : 0);',
        '',
      ].join("\n"));
      pkgNow.scripts.d = "node tests/d.mjs";
      fs.writeFileSync(pkgFile, JSON.stringify(pkgNow, null, 2) + "\n");
      const legD = out => { try { return JSON.parse(said(out, "LEGD")); } catch { return {}; } };
      const g = runTool(lab, ["file", "tests/d.mjs"], env), gd = legD(g.out);
      check(g.exit === 0 && !!gd.t && gd.TEMP === gd.t && gd.TMP === gd.t && gd.TMPDIR === gd.t && path.dirname(gd.t) === tmp
        && /^egr-[A-Za-z0-9]{6}$/.test(path.basename(gd.t)) && gd.owner === true && !fs.existsSync(gd.t),
        "15e a step's TEMP, TMP and TMPDIR all name the folder made for it, under the run's own temp, holding the runner's record,"
        + " and a green step's folder is gone after it: exit " + g.exit + ", " + JSON.stringify({ TEMP: gd.TEMP && path.relative(lab.root, gd.TEMP),
          same: gd.TEMP === gd.TMP && gd.TMP === gd.TMPDIR, owner: gd.owner, left: !!gd.t && fs.existsSync(gd.t) }));
      const red = runTool(lab, ["file", "tests/d.mjs"], Object.assign({ LEG_D_RED: "1" }, env)), rd = legD(red.out);
      const redKept = !!rd.t && fs.existsSync(path.join(rd.t, "lab-d"));
      check(red.exit !== 0 && redKept && red.out.indexOf("kept the step's scratch " + rd.t) >= 0 && /for its reader/.test(red.out),
        "15f a red step keeps its folder for its reader and the run names it: exit " + red.exit + ", the lab " + (redKept ? "kept" : "gone")
        + ", named " + (red.out.indexOf("kept the step's scratch " + rd.t) >= 0));
      if (rd.t) fs.rmSync(rd.t, { recursive: true, force: true });

      const dayAgo = new Date(Date.now() - 2 * 24 * 3600 * 1000);
      const deadPid = spawnSync(process.execPath, ["-e", "0"], { windowsHide: true }).pid;
      const scratchAt = (name, rec, old) => {
        const d = path.join(tmp, name);
        fs.mkdirSync(path.join(d, "lab-x"), { recursive: true });
        if (rec) fs.writeFileSync(path.join(d, "gate-run.json"), JSON.stringify(rec) + "\n");
        if (old) fs.utimesSync(d, dayAgo, dayAgo);
        return d;
      };
      const ended = { pid: deadPid, born: dayAgo.getTime() };
      const oldDead = scratchAt("egr-Dead01", ended, true), oldBare = scratchAt("egr-Bare01", null, true);
      const young = scratchAt("egr-Young1", ended, false), other = scratchAt("egx-Other1", ended, true);
      const oldAlive = scratchAt("egr-Alive1", { pid: process.pid, born: Math.round(performance.timeOrigin) }, true);
      const sw = runTool(lab, ["file", "tests/b.mjs"], env);
      const there = { oldDead: fs.existsSync(oldDead), oldBare: fs.existsSync(oldBare), young: fs.existsSync(young),
        oldAlive: fs.existsSync(oldAlive), other: fs.existsSync(other) };
      check(sw.exit === 0 && !there.oldDead && !there.oldBare && there.young && there.oldAlive && there.other
        && /removed 2 step scratch folder\(s\)/.test(sw.out),
        "15g the sweep at a run's start removes a day-old step folder whose run has ended or names none, and keeps a young one, one"
        + " whose run still runs and one of another name: exit " + sw.exit + ", " + JSON.stringify(there));
      if (PLANTS_OFF) skip("15h lifting plant:scratch-sweep leaves 15g's day-old folder of an ended run in place (ETIUDA_PLANTS=off)");
      else {
        const toolFile = path.join(lab.lab, "tools", "gate-run.mjs"), toolSrc = fs.readFileSync(toolFile, "utf8");
        const planted = toolSrc.replace(/^[^\n]*\/\*\s*plant:scratch-sweep\s*\*\/[^\n]*$/m, "    /* plant:scratch-sweep removed */");
        const again = scratchAt("egr-Dead02", ended, true);
        fs.writeFileSync(toolFile, planted);
        const p = runTool(lab, ["file", "tests/b.mjs"], env);
        fs.writeFileSync(toolFile, toolSrc);
        check(planted !== toolSrc && p.exit === 0 && fs.existsSync(again),
          "15h lifting plant:scratch-sweep leaves 15g's day-old folder of an ended run in place, so 15g sees its fault: the plant "
          + (planted !== toolSrc ? "found" : "MISSING") + ", exit " + p.exit + ", the folder " + (fs.existsSync(again) ? "left" : "gone"));
      }
      /* 15i, 15j. The removal never enters a link: a junction in a step's folder, or in a day-old one the sweep takes, is unlinked
         and the folder it points at stays whole. And it walks by a stack: a nest 300 deep, its path past 260 characters, goes. */
      const far = path.join(lab.root, "far");
      fs.mkdirSync(path.join(far, "sub"), { recursive: true });
      fs.writeFileSync(path.join(far, "sub", "kept.txt"), "stays\n");
      fs.writeFileSync(path.join(lab.lab, "tests", "e.mjs"), [
        'import fs from "node:fs";',
        'import os from "node:os";',
        'import path from "node:path";',
        'const t = os.tmpdir();',
        'if (process.platform === "win32") fs.symlinkSync(process.env.LEG_E_FAR, path.join(t, "k-link"), "junction");',
        'let d = path.join(t, "wrap");',
        'for (let i = 0; i < 300; i++) d = path.join(d, i % 2 ? "relay" : "0123456789abcdef");',
        'fs.mkdirSync(d, { recursive: true });',
        'fs.writeFileSync(path.join(d, "f.txt"), "x");',
        'console.log("LEGE " + JSON.stringify({ t, deepest: d.length }));',
        'console.log("  ok   leg e");',
        '',
      ].join("\n"));
      pkgNow.scripts.e = "node tests/e.mjs";
      fs.writeFileSync(pkgFile, JSON.stringify(pkgNow, null, 2) + "\n");
      const e = runTool(lab, ["file", "tests/e.mjs"], Object.assign({ LEG_E_FAR: far }, env));
      let ed = {};
      try { ed = JSON.parse(said(e.out, "LEGE")); } catch { /* read as nothing below */ }
      const farWhole = () => fs.existsSync(path.join(far, "sub", "kept.txt"));
      if (process.platform !== "win32") skip("15i a junction in a step's folder is unlinked and its target kept (junctions are Windows')");
      else {
        const linked = scratchAt("egr-Link01", ended, false);
        fs.symlinkSync(far, path.join(linked, "lab-x", "k-aaaaaaaaaaaaaaaa"), "junction");
        fs.utimesSync(linked, dayAgo, dayAgo);
        const s2 = runTool(lab, ["file", "tests/b.mjs"], env);
        check(e.exit === 0 && !!ed.t && !fs.existsSync(ed.t) && s2.exit === 0 && !fs.existsSync(linked) && farWhole(),
          "15i a junction to a folder outside, in a green step's folder and in a day-old one the sweep takes, is unlinked and the folder"
          + " it points at stays whole: exit " + e.exit + ", the step's folder " + (ed.t && fs.existsSync(ed.t) ? "left" : "gone")
          + ", the swept one " + (fs.existsSync(linked) ? "left" : "gone") + ", the target " + (farWhole() ? "whole" : "TOUCHED"));
      }
      check(e.exit === 0 && ed.deepest > 260 && !!ed.t && !fs.existsSync(ed.t),
        "15j a nest 300 deep in a step's folder, its deepest path " + ed.deepest + " characters, goes with the folder: exit " + e.exit
        + ", the folder " + (ed.t && fs.existsSync(ed.t) ? "left" : "gone"));
      for (const d of fs.readdirSync(tmp)) fs.rmSync(path.join(tmp, d), { recursive: true, force: true });
      fs.writeFileSync(pkgFile, pkgWas);
      fs.rmSync(path.join(lab.lab, "tests", "c.mjs"), { force: true });
      fs.rmSync(path.join(lab.lab, "tests", "d.mjs"), { force: true });
      fs.rmSync(path.join(lab.lab, "tests", "e.mjs"), { force: true });
    }

    {
      fs.writeFileSync(path.join(lab.lab, "tests", "roots-plain.mjs"), [
        "import tls from \"node:tls\";",
        "const names = Object.keys(process.env).filter(k => /^(NODE_USE_SYSTEM_CA|NODE_EXTRA_CA_CERTS)$/i.test(k)).map(k => k.toUpperCase()).sort();",
        "const extra = typeof tls.getCACertificates === \"function\" ? tls.getCACertificates(\"extra\").length : -1;",
        "console.log(\"ROOTS_ENV \" + (names.join(\",\") || \"none\"));",
        "console.log(\"ROOTS_EXTRA \" + extra);",
        "console.log(\"  ok   leg roots\");",
        "",
      ].join("\n"));
      fs.writeFileSync(path.join(lab.lab, "tests", "roots-asks.mjs"), [
        "/* run: system roots */",
        "import tls from \"node:tls\";",
        "const names = Object.keys(process.env).filter(k => /^(NODE_USE_SYSTEM_CA|NODE_EXTRA_CA_CERTS)$/i.test(k)).map(k => k.toUpperCase()).sort();",
        "const extra = typeof tls.getCACertificates === \"function\" ? tls.getCACertificates(\"extra\").length : -1;",
        "console.log(\"ROOTS_ENV \" + (names.join(\",\") || \"none\"));",
        "console.log(\"ROOTS_EXTRA \" + extra);",
        "console.log(\"  ok   leg roots\");",
        "",
      ].join("\n"));
      const pkgFile = path.join(lab.lab, "package.json"), pkgWas = fs.readFileSync(pkgFile, "utf8");
      const pkgNow = JSON.parse(pkgWas);
      pkgNow.scripts["roots-plain"] = "node tests/roots-plain.mjs";
      pkgNow.scripts["roots-asks"] = "node tests/roots-asks.mjs";
      fs.writeFileSync(pkgFile, JSON.stringify(pkgNow, null, 2) + "\n");
      /* 15c, 15d. A CUSTOMER'S ROOTS. A caller whose shell carries NODE_USE_SYSTEM_CA=1 and NODE_EXTRA_CA_CERTS naming a
         stand-in root (one of Node's own, written to a file) hands neither to a step: the step sees no such variable and Node
         loads no extra root. A leg that asks by name, the runner's ROOTS_MARKER in its head, keeps both (the control). */
      const pem = path.join(lab.root, "stand-in-root.pem");
      fs.writeFileSync(pem, tls.rootCertificates[0] + "\n");
      const wide = { NODE_USE_SYSTEM_CA: "1", NODE_EXTRA_CA_CERTS: pem };
      const said = (out, key) => { const m = new RegExp("^" + key + " (.+)$", "m").exec(out); return m ? m[1].trim() : ""; };
      const p = runTool(lab, ["file", "tests/roots-plain.mjs"], wide);
      const pEnv = said(p.out, "ROOTS_ENV"), pExtra = said(p.out, "ROOTS_EXTRA");
      check(p.exit === 0 && pEnv === "none" && (pExtra === "0" || pExtra === "-1"),
        "15c a step inherits no variable that widens Node's roots, so it trusts what a customer's install trusts: exit " + p.exit
        + ", variables " + JSON.stringify(pEnv) + ", extra roots loaded " + JSON.stringify(pExtra));
      const a = runTool(lab, ["file", "tests/roots-asks.mjs"], wide);
      const aEnv = said(a.out, "ROOTS_ENV"), aExtra = said(a.out, "ROOTS_EXTRA");
      check(a.exit === 0 && aEnv === "NODE_EXTRA_CA_CERTS,NODE_USE_SYSTEM_CA" && (aExtra === "1" || aExtra === "-1"),
        "15d control: a leg that asks for the system roots by name keeps both variables and its extra root: exit " + a.exit
        + ", variables " + JSON.stringify(aEnv) + ", extra roots loaded " + JSON.stringify(aExtra));
      fs.writeFileSync(pkgFile, pkgWas);
      for (const f of ["roots-plain", "roots-asks"]) fs.rmSync(path.join(lab.lab, "tests", f + ".mjs"), { force: true });
    }

    /* 14 (4). A planted removal of the running-app check turns leg 1 red, by the tree's plant convention, honouring ETIUDA_PLANTS=off */
    if (PLANTS_OFF) {
      skip("14 (4) planted removal of running-app check turns leg 1 red (ETIUDA_PLANTS=off)");
    } else {
      const toolFile = path.join(lab.lab, "tools", "gate-run.mjs");
      const toolSrc = fs.readFileSync(toolFile, "utf8");
      const PLANT_TAG = "/* plant:running-app */";
      const hasPlant = toolSrc.includes(PLANT_TAG);
      const plantedSrc = toolSrc.replace(/^[^\n]*\/\*\s*plant:running-app\s*\*\/[^\n]*$/m, "/* plant:running-app removed */");
      fs.writeFileSync(toolFile, plantedSrc);

      fs.rmSync(path.join(standIn, "etiuda", "window.json"), { force: true });
      const rPlant = runTool(lab, ["area", "HEAD~1...HEAD"], {
        ETIUDA_REAL_PROFILE_OVERRIDE: standIn,
        ETIUDA_TOUCH_PROFILE: "1",
        ETIUDA_INSTALLED_APP_RUNNING: "1",
      });
      fs.writeFileSync(toolFile, toolSrc);

      const leg1TurnedRed = plantedSrc !== toolSrc && hasPlant && rPlant.exit !== 0 && rPlant.out.indexOf("touched the real profile") >= 0;
      check(leg1TurnedRed, "14 (4) planted removal of running-app check turns leg 1 red: planted " + (plantedSrc !== toolSrc) + ", plant present " + hasPlant);
    }

    /* ---- 16. the wall-clock limit on one gate, and an area run taking a lane ---------------- */
    {
      const toolFile = path.join(lab.lab, "tools", "gate-run.mjs"), toolSrc = fs.readFileSync(toolFile, "utf8");
      const pidFile = path.join(lab.root, "grandchild.pid");
      /* A gate that starts a child of its own and then does not end for 8 s: past a 2 s wall it is stopped with its child. */
      fs.writeFileSync(path.join(lab.lab, "tests", "hang.mjs"), [
        'import { spawn } from "node:child_process";',
        'import fs from "node:fs";',
        'const g = spawn(process.execPath, ["-e", "setTimeout(() => {}, 30000)"], { stdio: "ignore" });',
        'fs.writeFileSync(process.env.HANG_PID_FILE, String(g.pid));',
        'setTimeout(() => process.exit(0), 8000);',
        '',
      ].join("\n"));
      const pkgFile = path.join(lab.lab, "package.json"), pkgWas = fs.readFileSync(pkgFile, "utf8");
      const pkg = JSON.parse(pkgWas);
      pkg.scripts.hang = "node tests/hang.mjs";
      fs.writeFileSync(pkgFile, JSON.stringify(pkg, null, 2) + "\n");
      /* Signal 0 answers for a zombie too, and off Windows a stopped child is one until something reaps it: its /proc state Z is
         gone (tests/engine.js, statIsZombie). The platform, the reader and the signal are arguments so 16f can stand in for Linux. */
      const alive = (pid, platform = process.platform, readStat = p => fs.readFileSync("/proc/" + p + "/stat", "utf8"),
        signal = p => process.kill(p, 0)) => {
        try { signal(Number(pid)); } catch { return false; }
        if (platform === "win32") return true;
        try { return !E.statIsZombie(readStat(Number(pid))); }
        catch (e) { return !(e.code === "ENOENT" && fs.existsSync("/proc/self")); }
      };
      {
        const answers = () => {}, Z = () => "8113 (node) Z 8095 8095 0", S = () => "8113 (node) S 8095 8095 0";
        const signalAlone = (() => { try { answers(8113); return true; } catch { return false; } })();
        const zLinux = alive(8113, "linux", Z, answers), sLinux = alive(8113, "linux", S, answers);
        let readOnWin = false; const zWin = alive(8113, "win32", () => { readOnWin = true; return Z(); }, answers);
        check(signalAlone === true && zLinux === false && sLinux === true && zWin === true && !readOnWin,
          "16f its child gone reads a zombie as gone off Windows (a stand-in /proc): signal alone says alive " + signalAlone
          + ", Linux state Z alive " + zLinux + ", state S alive " + sLinux + ", Windows arm alive " + zWin + " and /proc read " + readOnWin);
      }
      const runHang = () => { try { fs.rmSync(pidFile, { force: true }); } catch {} const t0 = Date.now();
        const r = runTool(lab, ["hang"], { ETIUDA_STEP_WALL_MS: "2000", HANG_PID_FILE: pidFile });
        const g = fs.existsSync(pidFile) ? fs.readFileSync(pidFile, "utf8").trim() : "";
        const gone = !!g && !alive(g); if (g && !gone) { try { process.kill(Number(g)); } catch {} }
        return { r, ms: Date.now() - t0, g, gone }; };
      const h = runHang();
      check(h.r.exit !== 0 && h.r.out.indexOf("was still running at the wall-clock limit (2 s)") >= 0 && h.gone && h.ms < 7500,
        "16a a gate still running at the wall-clock limit is stopped with its own child and reads red: exit " + h.r.exit + ", " + h.ms + " ms, its child gone " + h.gone);
      fs.writeFileSync(toolFile, toolSrc.replace(/^[^\n]*\/\*\s*plant:step-wall\s*\*\/[^\n]*$/m, "    const wall = null; /* plant:step-wall removed */"));
      const hp = runHang();
      fs.writeFileSync(toolFile, toolSrc);
      check(hp.r.exit === 0 && hp.r.out.indexOf("wall-clock limit") < 0 && hp.ms >= 7500,
        "16b control: lifting plant:step-wall lets the same gate run its 8 s and pass, no limit said: exit " + hp.r.exit + ", " + hp.ms + " ms");
      fs.writeFileSync(pkgFile, pkgWas);

      /* An area run waits for a lane: with the lab's one slot held by a live process and a 1.5 s wait, it is refused. */
      /* A commit touching src/ alone, so the area plan is a narrow one and not the whole chain an earlier leg's package.json change
         would fail it closed to (which is heavy whatever this change does, and would prove nothing). */
      fs.writeFileSync(path.join(lab.lab, "src", "leaf.mjs"), "export const leaf = 16;" + String.fromCharCode(10));
      gitCmd(["add", "src/leaf.mjs"], lab.lab, lab.gitEnv);
      gitCmd(["commit", "-q", "-m", "leaf 16"], lab.lab, lab.gitEnv);
      /* The held lane runs a script file: machine-lock run passes its command through a shell, which an inline -e script does not survive. */
      fs.writeFileSync(path.join(lab.lab, "tests", "hold.mjs"), "setTimeout(() => process.exit(0), 30000);" + String.fromCharCode(10));
      const holder = spawn(process.execPath, [path.join(lab.lab, "tools", "machine-lock.mjs"), "run", "--", process.execPath, path.join(lab.lab, "tests", "hold.mjs")],
        /* Off Windows the holder leads its own process group, so the stop below takes machine-lock's wrapper and the held child together;
           a SIGKILL to the wrapper alone left the child holding the lane, and 16d's control found it still held. */
        { cwd: lab.lab, env: Object.assign({}, process.env, { ETIUDA_LOCK_PATH: path.join(lab.root, "machine.lock"), ETIUDA_REAL_PROFILE_OVERRIDE: path.join(lab.root, "real-profile-stand-in") }), stdio: "ignore", windowsHide: true,
          detached: process.platform !== "win32" });
      const lockFile = path.join(lab.root, "machine.lock");
      const t0 = Date.now();
      while (!fs.existsSync(lockFile) && Date.now() - t0 < 15000) spawnSync(process.execPath, ["-e", "setTimeout(()=>{},200)"]);
      let ra = null, rp = null;
      try {
        ra = runTool(lab, ["area", "HEAD~1...HEAD"], { ETIUDA_LOCK_TIMEOUT_MS: "1500" });
      } finally {
        if (process.platform === "win32") spawnSync("taskkill", ["/PID", String(holder.pid), "/T", "/F"], { stdio: "ignore", windowsHide: true });
        else { try { process.kill(-holder.pid, "SIGKILL"); } catch { try { holder.kill("SIGKILL"); } catch {} } }
      }
      check(!!ra && ra.exit !== 0 && ra.out.indexOf("could not acquire machine lock") >= 0 && ra.out.indexOf("fail-closed") < 0,
        "16c an area run takes a lane: with every lane held it is refused rather than run beside them: exit " + (ra && ra.exit));
      /* The control: the lane freed, the same narrow area run takes it and runs green, so 16c's refusal was the held lane alone. A
         planted copy of tools/gate-run.mjs cannot serve here: the copy is itself a change in shared code, which fails the plan closed
         to the whole chain, heavy whatever the plant does. */
      rp = runTool(lab, ["area", "HEAD~1...HEAD"], { ETIUDA_LOCK_TIMEOUT_MS: "1500" });
      check(rp.exit === 0 && rp.out.indexOf("taking machine lock for heavy run (area)") >= 0 && rp.out.indexOf("fail-closed") < 0,
        "16d control: with the lane free the same narrow area run takes it and runs green: exit " + rp.exit);
    }

    /* A walled gate's node arm (gates-for nodeArmOf): the area plan for the tree's own tools/desk-input.js runs pick-desk's
       --guards, which opens no window, and leaves the rest of pick-desk walled; no window gate is run whole (after
       Studio's cursor 1c stood red on main unseen because its node half sat inside a window leg). */
    {
      const { gfa, plan } = ARM_PLAN;
      const cmds = (plan.steps || []).map(s => s.cmd);
      const wholeWindow = (plan.steps || []).filter(s => gfa.windowKind(path.join(ROOT, s.file)) === "window"
        && JSON.stringify(s.args) !== JSON.stringify(gfa.nodeArmOf(path.join(ROOT, s.file))) && !/ (U0d|open-external)$/.test(s.cmd)).map(s => s.cmd);
      check(!plan.failClosed && cmds.indexOf("node tests/pick-desk.js --guards") >= 0 && (plan.walled || []).indexOf("tests/pick-desk.js") >= 0
        && wholeWindow.length === 0,
        "16e a walled gate's declared node arm runs at a merge: tools/desk-input.js plans `node tests/pick-desk.js --guards`, pick-desk "
        + "itself stays walled, and no window gate runs whole: " + JSON.stringify(cmds.filter(c => /desk/.test(c))) + " whole window "
        + JSON.stringify(wholeWindow));
    }
    /* 17. WHICH AppData THE RUN SEES: a run started from inside a packaged app reads AppData through
       that package's private store, and its record must say so, since "the real profile is unchanged" then speaks of the view. The
       lab: a stand-in Roaming and a stand-in Packages folder; "merged" is made as Windows makes it seen, one object under two
       names (a junction from the Roaming entry to the store's). Off Windows a junction is a symbolic link to a folder, the same
       one object. Nothing of this machine's own AppData is listed: the tool is handed both folders. */
    {
      const gr = ARM_PLAN.gr;
      const view = path.join(lab.root, "view-lab"), roaming = path.join(view, "Roaming"), packages = path.join(view, "Packages");
      const store = path.join(packages, "Lab_family0000", "LocalCache", "Roaming");
      fs.mkdirSync(path.join(roaming, "etiuda"), { recursive: true });
      fs.mkdirSync(path.join(roaming, "other"), { recursive: true });
      fs.mkdirSync(path.join(store, "other-app"), { recursive: true });
      fs.mkdirSync(path.join(packages, "Empty_family1111"), { recursive: true });
      /* A folder of the same NAME in the store and in Roaming, two objects: a real folder beside a store that never shadowed it. */
      fs.mkdirSync(path.join(store, "other"), { recursive: true });
      const plain = gr.appDataView({ roaming, packages });
      check(plain.view === "plain" && gr.appDataViewLine(plain, [path.join(roaming, "etiuda")]).indexOf("read directly") >= 0,
        "17a AppData that no package's store lies over is read as plain, a same-named folder that is another object included: " + JSON.stringify(plain));
      const links = [];
      const lie = name => {
        fs.mkdirSync(path.join(store, name), { recursive: true });
        fs.rmSync(path.join(roaming, name), { recursive: true, force: true });
        fs.symlinkSync(path.join(store, name), path.join(roaming, name), "junction");
        links.push(path.join(roaming, name));
      };
      try {
        lie("etiuda"); lie("probe");
        const merged = gr.appDataView({ roaming, packages });
        const line = gr.appDataViewLine(merged, [path.join(roaming, "etiuda"), path.join(roaming, "Etiuda Studio")]);
        check(merged.view === "merged" && merged.family === "Lab_family0000" && JSON.stringify(merged.over) === JSON.stringify(["etiuda", "probe"])
          && line.indexOf("through the app package Lab_family0000's private store") >= 0 && line.indexOf("2 of its folder(s)") >= 0
          && line.indexOf("etiuda among them") >= 0 && line.indexOf("Etiuda Studio") < 0,
          "17b a package's store lying over two Roaming folders is read as merged, naming the package, the two folders and the profile folder among them: "
          + JSON.stringify(merged) + " | " + line);
        if (PLANTS_OFF) skip("17c lifting plant:view-same-object reads the merged lab as plain (ETIUDA_PLANTS=off)");
        else {
          const toolFile = path.join(lab.lab, "tools", "gate-run.mjs");
          const src = fs.readFileSync(path.join(ROOT, "tools", "gate-run.mjs"), "utf8");
          const planted = src.replace(/^[^\n]*\/\*\s*plant:view-same-object\s*\*\/[^\n]*$/m, "      /* plant:view-same-object removed */");
          const plantFile = path.join(lab.lab, "tools", "gate-run-view-plant.mjs");
          fs.writeFileSync(plantFile, planted);
          /* main is synchronous, so the planted copy answers from a child. */
          const pr = spawnSync(process.execPath, ["--input-type=module", "-e",
            "const m = await import(" + JSON.stringify(pathToFileURL(plantFile).href) + "); process.stdout.write(JSON.stringify(m.appDataView({ roaming: "
            + JSON.stringify(roaming) + ", packages: " + JSON.stringify(packages) + " })));"], { encoding: "utf8", windowsHide: true, timeout: 60000 });
          let got = null;
          try { got = JSON.parse(String(pr.stdout || "")); } catch { got = { view: "unread: " + String(pr.stderr || "").slice(0, 200) }; }
          fs.rmSync(plantFile, { force: true });
          check(planted !== src && got.view === "plain" && fs.existsSync(toolFile),
            "17c lifting plant:view-same-object reads the merged lab as plain: the plant " + (planted !== src ? "found" : "MISSING") + ", " + JSON.stringify(got));
        }
        /* The run says it, before any gate: the same narrow area run as 16d, its stand-in profile's folder lying under a store. */
        const said = runTool(lab, ["area", "HEAD~1...HEAD"], { ETIUDA_LOCK_TIMEOUT_MS: "1500", ETIUDA_REAL_PROFILE_OVERRIDE: roaming, ETIUDA_VIEW_PACKAGES: packages });
        const plainRun = runTool(lab, ["area", "HEAD~1...HEAD"], { ETIUDA_LOCK_TIMEOUT_MS: "1500" });
        check(said.out.indexOf("gate-run: AppData is read through the app package Lab_family0000's private store") >= 0 && said.out.indexOf("etiuda among them") >= 0
          && plainRun.out.indexOf("gate-run: AppData is read directly") >= 0,
          "17d an area run says which AppData it sees before its gates: through the lab's package where its store lies over the profile (exit " + said.exit
          + "), directly where none does (exit " + plainRun.exit + ")");
      } finally {
        for (const l of links) { try { fs.rmdirSync(l); } catch { try { fs.unlinkSync(l); } catch {} } }
      }
    }
  } finally {
    cleanLab(lab);
  }

  /* 18. THE LOCAL AREA GOES ON PAST A RED (see pastRedLegs) */
  pastRedLegs();

  /* 19. PLANTS RUN WHERE THEY EARN THEIR COST (see plantsDefaultLegs) */
  plantsDefaultLegs();

  /* 21. THE REGISTRY KEYS THIS PRODUCT OWNS (see registryLegs) */
  registryLegs();

  /* 20. VISUAL AND HARNESS LEGS ARE LEFT TO THE RELEASE PROFILE, unless their own subject is in the diff (leftToRelease). */
  {
    const { leftToRelease, VISUAL_LEGS, HARNESS_LEGS } = ARM_PLAN.gr;
    const tools = ARM_PLAN.gfa.GATE_TOOLS;
    const v = VISUAL_LEGS[0], h = HARNESS_LEGS[0];
    const a = [leftToRelease(v, ["src/x.js"], tools), leftToRelease(v, [v], tools), leftToRelease("tests/product.mjs", ["src/x.js"], tools)];
    check(a[0] === "visual leg" && a[1] === "" && a[2] === "",
      "20a a visual leg is left to the release profile unless the leg itself changed, and a product leg is kept: " + JSON.stringify(a));
    const b = [leftToRelease(h, ["src/x.js"], tools), leftToRelease(h, ["tools/gate-run.mjs"], tools), leftToRelease(h, ["src/x.js", h], tools)];
    check(b[0] === "harness leg" && b[1] === "" && b[2] === "",
      "20b a harness leg runs only when a gate tool or the leg itself changed: " + JSON.stringify(b));
  }

  process.stdout.write("#counts checks=" + asserted + " skipped=" + skipped + " failures=" + failed + " expected=" + EXPECTED + "\n");
  if (asserted + skipped !== EXPECTED) {
    process.stdout.write("SUITE DID NOT COMPLETE: " + (asserted + skipped) + " of " + EXPECTED + " leg(s)\n");
    process.exit(78);
  }
  process.stdout.write("gate-run " + (failed ? "FAILED " + failed + " of " : "passed ") + asserted + " check(s)\n");
  process.exit(failed ? 1 : 0);
}

/* 16e's plan, made before main (which is synchronous): the area plan for the tree's own tools/desk-input.js. */
const ARM_PLAN = await (async () => {
  const gr = await import(new URL("../tools/gate-run.mjs", import.meta.url).href);
  const gfa = await import(new URL("../tools/gates-for.mjs", import.meta.url).href);
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, "package.json"), "utf8"));
  return { gr, gfa, plan: await gr.planAreaRun(ROOT, ["tools/desk-input.js"], pkg) };
})();

main();
