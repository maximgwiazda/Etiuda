/* THE MAP FROM A FILE TO THE GATES THAT READ IT. Node only.
 *
 *     node tests/gates-for.mjs
 *
 * A throwaway tree, with git's index as the tracked set and a copy of tools/gates-for.mjs, holds
 * three gates. One reads a file only through path.join of a root and two pieces. One reads a file
 * only by importing a module that imports it. One calls the window wall and reads a third file.
 * A file none of them names is the control. One reads a file only through a template literal whose
 * ${ROOT} is already folded. One loads a child only through execSync of a node command string.
 * A second tree's main joins ROOT and "src" inside a function, and the window gate is named for a
 * file under that directory.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync, spawn, spawnSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..");
const TOOL = path.join(ROOT, "tools", "gates-for.mjs");
const EXPECTED = 57;  /* +2 a subject ceiling holds main's parts (gf43, gf44), +3 a part main requires names main's reader (gf40 to gf42), +13 the disk cache (gfc1 to gfc13); 23, +2 main's desk-trust ceiling and subject paths (gf24, gf25), +6 relay-channel-split (gf26 to gf31), +1 a fail-closed plan keeps the mapped legs (gf32), +1 and runs no packaging tool (gf33), +4 a change to what the page is built from names its readers (gf34 to gf37), +2 a producer script's step is no gate (gf38, gf39) */

/* GIT-ENV: git must use the throwaway tree, never a GIT_DIR the caller exported. */
function gitEnv() {
  const env = { ...process.env };
  delete env.GIT_DIR;
  delete env.GIT_INDEX_FILE;
  delete env.GIT_WORK_TREE;
  return env;
}
function git(args, cwd) {
  return execFileSync("git", args, { cwd, encoding: "utf8", env: gitEnv() });
}

let asserted = 0, failed = 0;
function check(cond, line) {
  asserted++;
  if (cond) process.stdout.write("  ok   " + line + "\n");
  else { failed++; process.stdout.write("  FAIL " + line + "\n"); }
}

/* CACHE-HOME: the labs' runs keep their gates-for cache in a throwaway folder, never in the caller's ETIUDA_RUNS. */
const cacheHome = fs.mkdtempSync(path.join(os.tmpdir(), "gates-for-cache-"));
function labEnv(extra) {
  return { ...process.env, ETIUDA_RUNS: cacheHome, ...(extra || {}) };
}
async function inLabCache(fn) {
  const had = process.env.ETIUDA_RUNS;
  process.env.ETIUDA_RUNS = cacheHome;
  try { return await fn(); }
  finally { if (had === undefined) delete process.env.ETIUDA_RUNS; else process.env.ETIUDA_RUNS = had; }
}

function write(rel, text) {
  const at = path.join(lab, rel);
  fs.mkdirSync(path.dirname(at), { recursive: true });
  fs.writeFileSync(at, text);
}

const lab = fs.mkdtempSync(path.join(os.tmpdir(), "gates-for-plant-"));
let rows = null, raw = "";
try {
  write("package.json", JSON.stringify({
    main: "shell/main.js",
    scripts: {
      test: "node tests/read-join.mjs && node tests/read-mod.mjs && node tests/read-cjs.mjs && node tests/reads-screen.mjs && node tests/read-pin.mjs && node tests/read-tpl.mjs && node tests/read-exec.mjs",
    },
  }, null, 2) + "\n");
  write("shell/main.js", "\"use strict\";\nrequire(\"./loaded.js\");\n");
  write("shell/loaded.js", "module.exports = { n: 1 };\n");
  write("ui/pane.js", "module.exports = \"pane\";\n");
  write("engine/pinned/leaf.js", "module.exports = { pin: 1 };\n");
  write("tools/engine-pin", "plant-pin\n");
  write("tools/engine-modules.txt", "src/modules/words.js\n");
  write("data/tpl.json", "tpl-body\n");
  write("tests/read-tpl.mjs", [
    "import fs from \"node:fs\";",
    "import path from \"node:path\";",
    "import { fileURLToPath } from \"node:url\";",
    "const HERE = path.dirname(fileURLToPath(import.meta.url));",
    "const ROOT = path.resolve(HERE, \"..\");",
    "const text = fs.readFileSync(`${ROOT}/data/tpl.json`, \"utf8\");",
    "process.exit(text === \"tpl-body\\n\" ? 0 : 1);",
    "",
  ].join("\n"));
  write("data/exec.txt", "exec-body\n");
  write("tests/exec-child.mjs", [
    "import fs from \"node:fs\";",
    "import path from \"node:path\";",
    "import { fileURLToPath } from \"node:url\";",
    "const HERE = path.dirname(fileURLToPath(import.meta.url));",
    "const ROOT = path.resolve(HERE, \"..\");",
    "fs.readFileSync(path.join(ROOT, \"data\", \"exec.txt\"), \"utf8\");",
    "",
  ].join("\n"));
  write("tests/read-exec.mjs", [
    "import { execSync } from \"node:child_process\";",
    "execSync(\"node tests/exec-child.mjs\");",
    "",
  ].join("\n"));
  write("tests/read-pin.mjs", [
    "import { createRequire } from \"node:module\";",
    "import path from \"node:path\";",
    "import { fileURLToPath } from \"node:url\";",
    "const require = createRequire(import.meta.url);",
    "const HERE = path.dirname(fileURLToPath(import.meta.url));",
    "require(path.join(HERE, \"..\", \"engine\", \"pinned\", \"leaf.js\"));",
    "process.exit(0);",
    "",
  ].join("\n"));
  write("data/joined.txt", "joined-body\n");
  write("data/unread.txt", "nobody\n");
  write("data/screen.txt", "screen-body\n");
  write("src/leaf.mjs", "export const leaf = 1;\n");
  write("src/mid.mjs", "export { leaf } from \"./leaf.mjs\";\n");
  write("lib/leaf.cjs", "module.exports = { n: 2 };\n");
  write("lib/mid.cjs", "module.exports = require(\"./leaf.cjs\");\n");
  write("tests/read-join.mjs", [
    "import fs from \"node:fs\";",
    "import path from \"node:path\";",
    "import { fileURLToPath } from \"node:url\";",
    "const HERE = path.dirname(fileURLToPath(import.meta.url));",
    "const ROOT = path.resolve(HERE, \"..\");",
    "const text = fs.readFileSync(path.join(ROOT, \"data\", \"joined.txt\"), \"utf8\");",
    "process.exit(text === \"joined-body\\n\" ? 0 : 1);",
    "",
  ].join("\n"));
  write("tests/read-mod.mjs", [
    "import { leaf } from \"../src/mid.mjs\";",
    "process.exit(leaf === 1 ? 0 : 1);",
    "",
  ].join("\n"));
  write("tests/read-cjs.mjs", [
    "import { createRequire } from \"node:module\";",
    "const require = createRequire(import.meta.url);",
    "const leaf = require(\"../lib/mid.cjs\");",
    "process.exit(leaf.n === 2 ? 0 : 1);",
    "",
  ].join("\n"));
  write("tests/reads-screen.mjs", [
    "import fs from \"node:fs\";",
    "import path from \"node:path\";",
    "import { fileURLToPath } from \"node:url\";",
    "const HERE = path.dirname(fileURLToPath(import.meta.url));",
    "const ROOT = path.resolve(HERE, \"..\");",
    "fs.readFileSync(path.join(ROOT, \"data\", \"screen.txt\"), \"utf8\");",
    "window" + "Wall(\"plant\");",
    "",
  ].join("\n"));
  fs.mkdirSync(path.join(lab, "tools"), { recursive: true });
  fs.copyFileSync(TOOL, path.join(lab, "tools", "gates-for.mjs"));
  git(["init", "-q"], lab);
  git(["add", "--", "package.json", "data", "src", "lib", "tests", "ui", "shell", "tools", "engine"], lab);

  const ask = (file) => {
    const res = spawnSync(process.execPath, ["tools/gates-for.mjs", file], { cwd: lab, encoding: "utf8", env: labEnv() });
    const out = String(res.stdout || "") + String(res.stderr || "");
    const line = (out.trim().split(/\r?\n/).pop() || "");
    let json = null;
    try { json = JSON.parse(line); } catch (e) { json = null; }
    return { code: res.status, out, json };
  };

  const join = ask("data/joined.txt");
  raw = join.out;
  const names = j => (j && j.gates || []).map(g => g.gate).sort();
  check(join.code === 0 && names(join.json).join() === "tests/read-join.mjs",
    "gf1 a file read only through path.join of a root and two pieces names that gate and no other: "
    + JSON.stringify(names(join.json)) + (join.json ? "" : " (no JSON; " + join.out.trim().slice(0, 180) + ")"));
  const jg = (join.json && join.json.gates || []).find(g => g.gate === "tests/read-join.mjs");
  check(!!jg && jg.kind === "node" && jg.command === "node tests/read-join.mjs" && jg.via.join() === "npm test"
        && jg.chains.length === 1 && jg.chains[0].chain.join(" -> ").indexOf("data/joined.txt") > -1
        && jg.chains[0].chain[jg.chains[0].chain.length - 1] === "tests/read-join.mjs",
    "gf2 that gate is node, runs as node tests/read-join.mjs under npm test, and the chain ends at the gate: "
    + JSON.stringify(jg && { kind: jg.kind, command: jg.command, via: jg.via, chain: jg.chains[0] && jg.chains[0].chain }));

  const mod = ask("src/leaf.mjs");
  const mg = (mod.json && mod.json.gates || []).find(g => g.gate === "tests/read-mod.mjs");
  check(mod.code === 0 && names(mod.json).join() === "tests/read-mod.mjs"
        && !!mg && mg.chains[0].chain.join(" -> ") === "src/leaf.mjs -> src/mid.mjs -> tests/read-mod.mjs",
    "gf3 a file reached only through a second module names that gate, through the module: "
    + JSON.stringify(mg && mg.chains[0].chain) + " gates " + JSON.stringify(names(mod.json)));

  const cjs = ask("lib/leaf.cjs");
  const cg = (cjs.json && cjs.json.gates || []).find(g => g.gate === "tests/read-cjs.mjs");
  check(cjs.code === 0 && names(cjs.json).join() === "tests/read-cjs.mjs"
        && !!cg && cg.chains[0].chain.join(" -> ") === "lib/leaf.cjs -> lib/mid.cjs -> tests/read-cjs.mjs",
    "gf4 the same through require of a second module: "
    + JSON.stringify(cg && cg.chains[0].chain) + " gates " + JSON.stringify(names(cjs.json)));

  const none = ask("data/unread.txt");
  check(none.code === 0 && names(none.json).length === 0 && /no gate reads it/.test(none.out),
    "gf5 a file no gate reads names no gate: " + JSON.stringify(names(none.json))
    + (none.json ? "" : " (no JSON)"));

  const screen = ask("data/screen.txt");
  const sg = (screen.json && screen.json.gates || []).find(g => g.gate === "tests/reads-screen.mjs");
  check(screen.code === 0 && names(screen.json).join() === "tests/reads-screen.mjs" && !!sg && sg.kind === "window",
    "gf6 a file read only by a gate that calls the window wall is that gate, and it is window: "
    + JSON.stringify(sg && { gate: sg.gate, kind: sg.kind }) + " gates " + JSON.stringify(names(screen.json)));

  const self = ask("tests/read-join.mjs");
  check(self.code === 0 && names(self.json).indexOf("tests/read-join.mjs") > -1,
    "gf7 the gate's own file names the gate: " + JSON.stringify(names(self.json)));

  const pane = ask("ui/pane.js");
  const shellFile = ask("shell/loaded.js");
  const paneGate = (pane.json && pane.json.gates || []).find(g => g.gate === "tests/reads-screen.mjs");
  const shellGate = (shellFile.json && shellFile.json.gates || []).find(g => g.gate === "tests/reads-screen.mjs");
  check(pane.code === 0 && !!paneGate && paneGate.kind === "window"
        && shellFile.code === 0 && !!shellGate && shellGate.kind === "window",
    "gf9 a window gate is named for a ui file and for a file the shell main loads: "
    + JSON.stringify({ pane: paneGate && { gate: paneGate.gate, kind: paneGate.kind },
      shell: shellGate && { gate: shellGate.gate, kind: shellGate.kind },
      paneGates: names(pane.json), shellGates: names(shellFile.json) }));

  const pin = ask("tools/engine-pin");
  check(pin.code === 0 && names(pin.json).indexOf("tests/read-pin.mjs") > -1,
    "gf10 a gate that requires a pinned path is named for the pin file: " + JSON.stringify(names(pin.json)));

  fs.rmSync(path.join(lab, "src", "leaf.mjs"));
  const gone = ask("src/leaf.mjs");
  check(gone.code === 0 && names(gone.json).indexOf("tests/read-mod.mjs") > -1,
    "gf11 a tracked file gone from disk still names the gate that imports it: " + JSON.stringify(names(gone.json)));

  const decoy = fs.mkdtempSync(path.join(os.tmpdir(), "gates-for-decoy-"));
  try {
    git(["init", "-q"], decoy);
    const env = labEnv({ GIT_DIR: decoy });
    delete env.GIT_INDEX_FILE;
    delete env.GIT_WORK_TREE;
    const res = spawnSync(process.execPath, ["tools/gates-for.mjs", "ui/pane.js"], { cwd: lab, encoding: "utf8", env });
    const line = (String(res.stdout || "").trim().split(/\r?\n/).pop() || "");
    let json = null;
    try { json = JSON.parse(line); } catch (e) { json = null; }
    const listed = git(["ls-files", "-z"], decoy).split("\0").filter(Boolean);
    const named = names(json).indexOf("tests/reads-screen.mjs") > -1;
    check(res.status === 0 && listed.length === 0 && named,
      "gf12 GIT_DIR set by the caller leaves that repo's index empty (" + listed.length
      + " entries) and the lab's window gate is still named: " + JSON.stringify(names(json)));
  } finally {
    try { fs.rmSync(decoy, { recursive: true, force: true }); } catch (e) { /* the decoy's own directory */ }
  }

  const tpl = ask("data/tpl.json");
  check(tpl.code === 0 && names(tpl.json).join() === "tests/read-tpl.mjs",
    "gf13 a file read only through a template literal names that gate: " + JSON.stringify(names(tpl.json))
    + (tpl.json ? "" : " (no JSON)"));

  const execd = ask("data/exec.txt");
  check(execd.code === 0 && names(execd.json).join() === "tests/read-exec.mjs",
    "gf14 a file read by a child loaded through execSync of a node command names that gate: "
    + JSON.stringify(names(execd.json)) + (execd.json ? "" : " (no JSON)"));

  const lab2 = fs.mkdtempSync(path.join(os.tmpdir(), "gates-for-lazy-"));
  try {
    const write2 = (rel, text) => {
      const at = path.join(lab2, rel);
      fs.mkdirSync(path.dirname(at), { recursive: true });
      fs.writeFileSync(at, text);
    };
    write2("package.json", JSON.stringify({
      main: "shell/main.js",
      scripts: { test: "node tests/reads-app.mjs" },
    }, null, 2) + "\n");
    write2("shell/main.js", [
      "\"use strict\";",
      "const path = require(\"path\");",
      "const { pathToFileURL } = require(\"url\");",
      "const ROOT = path.resolve(__dirname, \"..\");",
      "function lazy(file) {",
      "  let mod = null;",
      "  return async () => mod || (mod = import(pathToFileURL(path.join(ROOT, \"src\", file)).href));",
      "}",
      "const studio = lazy(\"studio.mjs\");",
      "",
    ].join("\n"));
    write2("src/" + "studio.mjs", "export const n = 1;\n");
    write2("src/" + "only-lazy.mjs", "export const n = 2;\n");
    write2("ui/pane.js", "module.exports = \"pane\";\n");
    write2("tests/reads-app.mjs", [
      "import fs from \"node:fs\";",
      "fs.readFileSync(\"nope.txt\");",
      "window" + "Wall(\"plant\");",
      "",
    ].join("\n"));
    fs.mkdirSync(path.join(lab2, "tools"), { recursive: true });
    fs.copyFileSync(TOOL, path.join(lab2, "tools", "gates-for.mjs"));
    git(["init", "-q"], lab2);
    git(["add", "--", "package.json", "shell", "src", "ui", "tests", "tools"], lab2);
    const res = spawnSync(process.execPath, ["tools/gates-for.mjs", "src/" + "only-lazy.mjs"], { cwd: lab2, encoding: "utf8", env: labEnv() });
    const line = (String(res.stdout || "").trim().split(/\r?\n/).pop() || "");
    let json = null;
    try { json = JSON.parse(line); } catch (e) { json = null; }
    const gate = (json && json.gates || []).find(g => g.gate === "tests/reads-app.mjs");
    check(res.status === 0 && !!gate && gate.kind === "window",
      "gf15 a window gate is named for a src file the app reaches only by joining ROOT inside a function: "
      + JSON.stringify(gate && { gate: gate.gate, kind: gate.kind }) + " gates " + JSON.stringify(names(json)));
  } finally {
    try { fs.rmSync(lab2, { recursive: true, force: true }); } catch (e) { /* the lazy plant's own directory */ }
  }

  const gfTool = await import("../tools/gates-for.mjs");
  const sharedList = gfTool.SHARED || [];
  const required = [
    "package.json", "package-lock.json", "electron-builder.js", "tools/build.mjs",
    "relay/wrangler.toml", "tests/engine.js", "tests/relay-lab.mjs",
    "tools/gate-run.mjs", "tools/gates-for.mjs", "tools/engine-pin"
  ];
  const allInShared = required.every(f => sharedList.includes(f));
  const isSharedFn = typeof gfTool.isSharedCode === "function";
  const identifies = isSharedFn && required.every(f => gfTool.isSharedCode(f));
  check(Array.isArray(gfTool.SHARED) && allInShared && identifies,
    "gf16 SHARED list is exported and isSharedCode identifies all members and config: "
    + (Array.isArray(gfTool.SHARED) ? sharedList.join(", ") : "not exported"));

  const toolsOnlyFn = typeof gfTool.isGateToolsOnly === "function" ? gfTool.isGateToolsOnly : () => "not exported";
  const toolCases = [
    [["tools/gate-run.mjs"], true],
    [["tools/gates-for.mjs", "tests/result-line.mjs", "tests/gates-for.mjs"], true],
    [["tools\\gate-run.mjs"], true],
    [["tools/gate-run.mjs", "src/leaf.mjs"], false],
    [["tools/gate-run.mjs", "package.json"], false],
    [["tools/machine-lock.mjs"], false],
    [["tools/child-cap.mjs"], true],
    [[], false],
  ];
  const toolMisses = toolCases.filter(([files, want]) => toolsOnlyFn(files) !== want);
  check(toolMisses.length === 0,
    "gf17 a diff is confined to the gate tools only when every file is gate-run, gates-for or their own tests: "
    + (toolMisses.length ? "wrong on " + JSON.stringify(toolMisses.map(([f]) => f)) : toolCases.length + " cases right"));

  /* A diff that adds, removes or renames a file under tests/ selects chain-split (the test architect's edge, 2026-10-28:
     child-cap's test file reached no chain on a tools-only merge). Staged in a lab repository against its main. */
  const listLab = fs.mkdtempSync(path.join(os.tmpdir(), "gates-for-list-"));
  let listCases = [];
  try {
    fs.mkdirSync(path.join(listLab, "tests"));
    fs.mkdirSync(path.join(listLab, "src"));
    for (const f of ["tests/a.mjs", "tests/old.mjs", "src/x.mjs"]) fs.writeFileSync(path.join(listLab, f), "// " + f + "\n");
    git(["init", "-q", "-b", "main"], listLab);
    git(["add", "."], listLab);
    git(["-c", "user.name=lab", "-c", "user.email=lab@example.invalid", "commit", "-q", "-m", "lab"], listLab);
    fs.writeFileSync(path.join(listLab, "tests", "a.mjs"), "// changed\n");
    fs.writeFileSync(path.join(listLab, "tests", "b.mjs"), "// added\n");
    fs.rmSync(path.join(listLab, "tests", "old.mjs"));
    const listFn = typeof gfTool.testsListChanged === "function" ? gfTool.testsListChanged : () => "not exported";
    listCases = [
      [["tests/a.mjs"], false],
      [["tests/b.mjs"], true],
      [["tests/old.mjs"], true],
      [["tests/old.mjs", "tests/b.mjs"], true],
      [["src/x.mjs", "tests/a.mjs"], false],
      [[], false],
    ].map(([files, want]) => [files, want, listFn(listLab, files, "main")]);
  } finally {
    try { fs.rmSync(listLab, { recursive: true, force: true }); } catch (e) { /* the leg's own directory */ }
  }
  const listMisses = listCases.filter(([, want, got]) => got !== want);
  check(listCases.length === 6 && listMisses.length === 0,
    "gf18 a test file added, removed or renamed against the base selects chain-split, a test file only changed does not: "
    + (listMisses.length ? "wrong on " + JSON.stringify(listMisses) : listCases.length + " cases right"));

  const scanMiss = [];
  if (!gfTool.SCANS || typeof gfTool.globMatches !== "function") scanMiss.push("SCANS missing");
  else {
    const tracked = git(["ls-files", "-z"], ROOT).split("\0").filter(Boolean);
    for (const [leg, globs] of Object.entries(gfTool.SCANS)) {
      if (!Array.isArray(globs) || !globs.length) { scanMiss.push(leg + " empty"); continue; }
      for (const g of globs) if (!tracked.some(f => gfTool.globMatches(g, f))) scanMiss.push(leg + " " + g);
    }
  }
  check(scanMiss.length === 0,
    "gf19 every scan glob matches a tracked file: "
    + (scanMiss.length ? scanMiss.join("; ") : Object.keys(gfTool.SCANS).length + " legs"));


  /* storage-carry is a browser leg, so it lives in the release profile and the nightly, not in `test`; a merge touching the
     carries it reads runs it through gates-for (the test architect, 2026-11-01 07:17: it rotted unseen while only
     tools/release.mjs's acceptance run called it). */
  let namedForPack = "";
  try { namedForPack = execFileSync(process.execPath, [path.join(ROOT, "tools", "gates-for.mjs"), "src/modules/pack.js"], { cwd: ROOT, encoding: "utf8" }); }
  catch (e) { namedForPack = String(e && e.stdout || ""); }
  check(/tests\/storage-carry\.js/.test(namedForPack),
    "gf20 a change to src/modules/pack.js, whose carries storage-carry reads, names tests/storage-carry.js: "
    + (/tests\/storage-carry\.js/.test(namedForPack) ? "named" : "not named"));
  const grTool = await import("../tools/gate-run.mjs");
  const pkgNow = JSON.parse(fs.readFileSync(path.join(ROOT, "package.json"), "utf8"));
  const relFiles = typeof grTool.profileSteps === "function" ? grTool.profileSteps(ROOT, pkgNow).map(s => s.file) : [];
  const inTest = /tests\/storage-carry\.js/.test(String((pkgNow.scripts || {}).test || ""));
  check(relFiles.includes("tests/storage-carry.js") && !inTest,
    "gf21 the release profile runs tests/storage-carry.js and `test` does not: profile " + relFiles.includes("tests/storage-carry.js") + ", in test " + inTest);

  /* swap.mjs is a browser leg, so it lives in the release profile and the nightly, not in `test`; a merge touching the
     files it reads runs it through gates-for (the test architect, 2026-11-08: kept from rotting as a nightly-only leg). */
  let namedForSwap = "";
  try { namedForSwap = execFileSync(process.execPath, [path.join(ROOT, "tools", "gates-for.mjs"), "engine/etiuda.html"], { cwd: ROOT, encoding: "utf8" }); }
  catch (e) { namedForSwap = String(e && e.stdout || ""); }
  check(/tests\/swap\.mjs/.test(namedForSwap),
    "gf22 a change to engine/etiuda.html, which swap.mjs reads, names tests/swap.mjs: "
    + (/tests\/swap\.mjs/.test(namedForSwap) ? "named" : "not named"));
  const inTestSwap = /tests\/swap\.mjs/.test(String((pkgNow.scripts || {}).test || ""));
  check(relFiles.includes("tests/swap.mjs") && !inTestSwap,
    "gf23 the release profile runs tests/swap.mjs and `test` does not: profile " + relFiles.includes("tests/swap.mjs") + ", in test " + inTestSwap);

  /* The desk trust leg copies all of src/ and the result line reads whole directories, so the trace
     names them for a file they do not judge. The subject is a ceiling: motion.js reaches neither,
     the trust module still reaches the desk, and the gate runner still reaches the result line.
     shell/main.js reaches the desk since 2026-11-17: the leg launches the real shell, and a change to the shell's policy read
     turned it red in a fold whose area never planned it (this check held the opposite until then). */
  const ceilingFiles = ["src/modules/motion.js", "src/modules/catalog-trust.js", "tools/gate-run.mjs", "shell/main.js"];
  let ceilingRows = [];
  let ceilingErr = "";
  try { ceilingRows = gfTool.gatesFor(ROOT, ceilingFiles); }
  catch (e) { ceilingErr = String(e && e.message || e); }
  const namedFor = (file) => new Set((ceilingRows || []).filter(r => (r.chains || []).some(c => c.file === file)).map(r => r.gate));
  const motionNames = namedFor("src/modules/motion.js");
  const trustNames = namedFor("src/modules/catalog-trust.js");
  const toolNames = namedFor("tools/gate-run.mjs");
  const shellNames = namedFor("shell/main.js");
  const deskLeg = "tests/catalog-trust-desk.mjs";
  const lineLeg = "tests/result-line.mjs";
  const ceilingMiss = [];
  if (ceilingErr) ceilingMiss.push(ceilingErr);
  if (motionNames.has(deskLeg)) ceilingMiss.push("motion.js names the desk");
  if (motionNames.has(lineLeg)) ceilingMiss.push("motion.js names result-line");
  if (!trustNames.has(deskLeg)) ceilingMiss.push("catalog-trust.js misses the desk");
  if (!toolNames.has(lineLeg)) ceilingMiss.push("gate-run.mjs misses result-line");
  if (!shellNames.has(deskLeg)) ceilingMiss.push("shell/main.js misses the desk");
  check(ceilingMiss.length === 0,
    "gf24 the desk trust leg and the result line run only for their subject: "
    + (ceilingMiss.length ? ceilingMiss.join("; ") : "motion.js names neither, catalog-trust.js names the desk, gate-run names the result line, shell/main.js names the desk (the leg launches the real shell)"));

  const subject = gfTool.SUBJECT;
  const subjectMiss = [];
  if (!subject || typeof subject !== "object") subjectMiss.push("SUBJECT missing");
  else {
    let tracked = null;
    try { tracked = new Set(git(["ls-files", "-z"], ROOT).split("\0").filter(Boolean)); }
    catch (e) { subjectMiss.push("ls-files failed"); }
    for (const [leg, list] of Object.entries(subject)) {
      if (tracked && !tracked.has(leg)) subjectMiss.push(leg + " untracked");
      if (!Array.isArray(list) || !list.length) { subjectMiss.push(leg + " empty"); continue; }
      if (tracked) for (const f of list) if (!tracked.has(f)) subjectMiss.push(leg + " " + f);
    }
    const lineList = subject[lineLeg] || [];
    const gateTools = gfTool.GATE_TOOLS || [];
    if (lineList.length !== gateTools.length || gateTools.some(t => !lineList.includes(t))) subjectMiss.push("result-line subject is not the gate tools");
    if (!Array.isArray(subject[deskLeg])) subjectMiss.push("desk subject missing");
  }
  check(subjectMiss.length === 0,
    "gf25 every subject path is a tracked file and the result line's subject is the gate tools: "
    + (subjectMiss.length ? subjectMiss.join("; ") : Object.keys(subject).length + " legs"));

  /* Relay-channel parts: a file selects the parts that import or read it. The release part p939 is still
     named by the graph; the merge plan drops it. While relayChannelParts is missing, these are red. */
  const channelParts = typeof gfTool.relayChannelParts === "function" ? gfTool.relayChannelParts : null;
  const joinParts = channelParts ? channelParts(ROOT, ["src/modules/team-join.js"]) : null;
  check(Array.isArray(joinParts) && joinParts.includes("p987") && !joinParts.includes("p940") && !joinParts.includes("p921") && !joinParts.includes("p939"),
    "gf26 src/modules/team-join.js selects p987 and not the channel, cancel or live-path parts: "
    + (joinParts ? joinParts.join(",") : "relayChannelParts missing"));
  const attackParts = channelParts ? channelParts(ROOT, ["relay/test/attacks.mjs"]) : null;
  check(Array.isArray(attackParts) && attackParts.includes("p943") && attackParts.length === 1,
    "gf27 relay/test/attacks.mjs selects p943 only: " + (attackParts ? attackParts.join(",") : "relayChannelParts missing"));
  const packParts = channelParts ? channelParts(ROOT, ["src/modules/pack.js"]) : null;
  check(Array.isArray(packParts) && packParts.length === 0,
    "gf28 src/modules/pack.js selects no relay-channel part: " + (packParts ? String(packParts.length) : "relayChannelParts missing"));

  const releaseParts = grTool.RELEASE_ONLY_PARTS;
  check(Array.isArray(releaseParts) && releaseParts.includes("p939") && !releaseParts.includes("p919") && !releaseParts.includes("p921"),
    "gf31 the live-path part p939 is release-only, and the refusal parts stay at merge: "
    + (Array.isArray(releaseParts) ? releaseParts.join(",") : "RELEASE_ONLY_PARTS missing"));

  function channelOnly(plan) {
    const steps = (plan && plan.steps || []).filter(s => String(s.file || "").replace(/\\/g, "/") === "tests/relay-channel.mjs");
    if (steps.length !== 1) return "steps " + steps.length;
    return String((steps[0].env || {}).RELAY_CHANNEL_ONLY || "");
  }
  const joinPlan = await grTool.planAreaRun(ROOT, ["src/modules/team-join.js"], pkgNow);
  const joinOnly = channelOnly(joinPlan).split(",").filter(Boolean);
  check(joinOnly.includes("p987") && !joinOnly.includes("p939") && !joinOnly.includes("p921"),
    "gf29 a team-join change runs p987 and not the live path or the cancel part: " + joinOnly.join(","));
  const shellPlan = await grTool.planAreaRun(ROOT, ["shell/main.js"], pkgNow);
  const shellOnly = channelOnly(shellPlan).split(",").filter(Boolean);
  check(shellOnly.includes("p919") && shellOnly.includes("p940") && shellOnly.includes("p946") && !shellOnly.includes("p939"),
    "gf30 a shell change keeps the sealing and refusal parts and drops the live path: " + shellOnly.join(","));

  /* A fail-closed plan is never narrower than the mapped one (the test architect, 2026-11-11): about.js maps to smoke.js, a node
     leg on its own script and not on the test chain; with gates-for.mjs in the same diff the plan fails closed, and smoke still
     runs. Fold 32's area left it out, and its red stood on main. */
  {
    const closed = await grTool.planAreaRun(ROOT, ["src/modules/about.js", "tools/gates-for.mjs"], pkgNow);
    const files = (closed.steps || []).map(s => String(s.file || "").replace(/\\/g, "/"));
    const alone = await grTool.planAreaRun(ROOT, ["src/modules/about.js"], pkgNow);
    const aloneHas = (alone.steps || []).some(s => String(s.file || "").replace(/\\/g, "/") === "tests/smoke.js");
    check(closed.failClosed === true && aloneHas && files.includes("tests/smoke.js") && files.includes("tests/shell-office.mjs"),
      "gf32 a diff that fails closed still runs the node legs gates-for maps its other files to, off the test chain as well:"
      + " about.js with gates-for.mjs fails closed " + closed.failClosed + ", smoke " + files.includes("tests/smoke.js")
      + " (about.js alone " + aloneHas + "), shell-office " + files.includes("tests/shell-office.mjs"));
  }

  /* A fail-closed plan runs no packaging tool (the test architect, 2026-11-11): shell/main.js maps to package.mjs,
     package-linux.mjs and release.mjs, which the mapped plan drops as no merge gates; with tools/package.mjs (shared) in
     the same diff the plan fails closed, and fold 37's kept package-linux beside the chain, which cannot build on Windows. */
  {
    const closed = await grTool.planAreaRun(ROOT, ["shell/main.js", "tools/package.mjs"], pkgNow);
    const files = (closed.steps || []).map(s => String(s.file || "").replace(/\\/g, "/"));
    const packaging = files.filter(f => grTool.NOT_MERGE_GATES.includes(f));
    check(closed.failClosed === true && packaging.length === 0 && files.includes("tests/linux-package.mjs"),
      "gf33 a diff that fails closed runs no packaging tool, and keeps the packaging tests: fails closed " + closed.failClosed
      + ", packaging tools " + (packaging.join(", ") || "none") + ", linux-package " + files.includes("tests/linux-package.mjs"));
  }

  /* A CHANGE TO WHAT THE PAGE IS BUILT FROM NAMES EVERY READER OF THE PAGE (the test architect, 2026-11-16; the plan for the
     built page leaving git, step a). A lab whose one gate reads engine/etiuda.html and whose stand-in tools/build.mjs builds it
     from src/: a change to src/ alone names the gate through the page, and an area plan runs the scan keyed on the page. Each
     half has a plant, and the real tree's lists are read from build.mjs rather than the fallback. */
  {
    const real = gfTool.builtFrom(ROOT);
    check(!!real && real.how === "read from tools/build.mjs" && real.inputs.includes("src") && real.inputs.includes("tools/build.mjs")
      && real.outputs.join() === "engine/etiuda.html,engine/etiuda.csp.json,engine/bubble.css",
      "gf34 the build's inputs and outputs are read from tools/build.mjs: " + JSON.stringify(real));
    const lab3 = fs.mkdtempSync(path.join(os.tmpdir(), "gates-for-built-"));
    try {
      const put = (rel, text) => { const at = path.join(lab3, rel); fs.mkdirSync(path.dirname(at), { recursive: true }); fs.writeFileSync(at, text); };
      const labPkg = { scripts: { test: "node tests/read-page.mjs" } };
      put("package.json", JSON.stringify(labPkg, null, 2) + "\n");
      put("src/x.js", "export const x = 1;\n");
      put("engine/etiuda.html", "page\n");
      put("tools/build.mjs", [
        "import { join } from 'node:path';",
        "const ROOT = '.';",
        "export const OUT_FILE = join(ROOT, 'engine', 'etiuda.html');",
        "export const OUTPUTS = [OUT_FILE];",
        "export const INPUTS = [",
        "  'src',",
        "];",
        "",
      ].join("\n"));
      put("tests/read-page.mjs", [
        "import fs from \"node:fs\";",
        "import path from \"node:path\";",
        "import { fileURLToPath } from \"node:url\";",
        "const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), \"..\");",
        "process.exit(fs.readFileSync(path.join(ROOT, \"engine\", \"etiuda.html\"), \"utf8\") === \"page\\n\" ? 0 : 1);",
        "",
      ].join("\n"));
      put("tests/build-fresh.mjs", "process.exit(0);\n");
      for (const f of ["gates-for.mjs", "gate-run.mjs", "machine-lock.mjs"])
        fs.copyFileSync(path.join(ROOT, "tools", f), path.join(lab3, "tools", f));
      git(["init", "-q"], lab3);
      git(["add", "--", "package.json", "src", "engine", "tools", "tests"], lab3);
      const named = () => {
        const res = spawnSync(process.execPath, ["tools/gates-for.mjs", "src/x.js"], { cwd: lab3, encoding: "utf8", env: labEnv() });
        let json = null;
        try { json = JSON.parse((String(res.stdout || "").trim().split(/\r?\n/).pop() || "")); } catch (e) { json = null; }
        const row = (json && json.gates || []).find(g => g.gate === "tests/read-page.mjs");
        return { status: res.status, chain: row ? row.chains[0].chain.join(" -> ") : "" };
      };
      const got = named();
      check(got.status === 0 && got.chain === "src/x.js -> engine/etiuda.html -> tests/read-page.mjs",
        "gf35 a change to src/ alone names the page's reader through the page: " + (got.chain || "not named, exit " + got.status));
      const gfLab = path.join(lab3, "tools", "gates-for.mjs");
      const gfText = fs.readFileSync(gfLab, "utf8");
      const gfPlanted = gfText.split("\n").map(l => l.includes("/* plant:built-chain */") ? "      const out = null;" : l).join("\n");
      fs.writeFileSync(gfLab, gfPlanted);
      const lifted = named();
      fs.writeFileSync(gfLab, gfText);
      check(gfPlanted !== gfText && lifted.status === 0 && !lifted.chain,
        "gf36 plant: lifting the chain through the build leaves the reader unnamed, so gf35 would go red: "
        + (lifted.chain || "not named") + ", exit " + lifted.status);
      const grLab = path.join(lab3, "tools", "gate-run.mjs");
      const grText = fs.readFileSync(grLab, "utf8");
      const planOf = async file => {
        const mod = await import(pathToFileURL(file).href + "?" + Date.now());
        const plan = await inLabCache(() => mod.planAreaRun(lab3, ["src/x.js"], labPkg));
        return (plan.steps || []).map(s => String(s.file || "").replace(/\\/g, "/"));
      };
      const steps = await planOf(grLab);
      const grPlantedFile = path.join(lab3, "tools", "gate-run-planted.mjs");
      const grPlanted = grText.split("\n").map(l => l.includes("/* plant:built-scan */") ? "  const files = changed.map(normRel);" : l).join("\n");
      fs.writeFileSync(grPlantedFile, grPlanted);
      const plantedSteps = await planOf(grPlantedFile);
      check(steps.includes("tests/build-fresh.mjs") && steps.includes("tests/read-page.mjs") && grPlanted !== grText
        && !plantedSteps.includes("tests/build-fresh.mjs"),
        "gf37 an area plan for a change to src/ alone runs the scan keyed on the page (tests/build-fresh.mjs) and its reader, and"
        + " lifting plant:built-scan drops the scan: " + JSON.stringify(steps) + " planted " + JSON.stringify(plantedSteps));
    } finally {
      try { fs.rmSync(lab3, { recursive: true, force: true }); } catch (e) { /* the built plant's own directory */ }
    }
  }

  /* PRODUCERS ARE NOT GATES (the test architect, 2026-11-19): a brief that ran every node gate gates-for named built a 118 MB installer
     through tools/package.mjs. A script that starts, builds, packages or releases names no gate; a judging script's step still does. */
  {
    const lab4 = fs.mkdtempSync(path.join(os.tmpdir(), "gates-for-producers-"));
    try {
      const put = (rel, text) => { fs.mkdirSync(path.dirname(path.join(lab4, rel)), { recursive: true }); fs.writeFileSync(path.join(lab4, rel), text); };
      put("package.json", JSON.stringify({ scripts: { test: "node tests/judge.mjs", package: "node tools/package.mjs", "package:linux": "node tools/package-linux.mjs",
        release: "node tools/release.mjs", build: "node tools/build-it.mjs", prestart: "node tools/pre.mjs" } }));
      const reads = "import \"../src/x.js\";\n";
      put("src/x.js", "export const x = 1;\n");
      for (const f of ["tests/judge.mjs", "tools/package.mjs", "tools/package-linux.mjs", "tools/release.mjs", "tools/build-it.mjs", "tools/pre.mjs"]) put(f, reads);
      fs.copyFileSync(TOOL, path.join(lab4, "tools", "gates-for.mjs"));
      git(["init", "-q"], lab4);
      git(["add", "--", "package.json", "src", "tools", "tests"], lab4);
      const gatesOf = () => {
        const res = spawnSync(process.execPath, ["tools/gates-for.mjs", "src/x.js"], { cwd: lab4, encoding: "utf8", env: labEnv() });
        let json = null;
        try { json = JSON.parse((String(res.stdout || "").trim().split(/\r?\n/).pop() || "")); } catch (e) { json = null; }
        return { status: res.status, gates: (json && json.gates || []).map(g => g.gate).sort() };
      };
      const got = gatesOf();
      check(got.status === 0 && got.gates.join() === "tests/judge.mjs",
        "gf38 a change read by a judging script and by start, build, package and release scripts names the judging script's step alone: "
        + JSON.stringify(got));
      const gfLab = path.join(lab4, "tools", "gates-for.mjs");
      const gfText = fs.readFileSync(gfLab, "utf8");
      const gfPlanted = gfText.split("\n").map(l => l.includes("/* plant:gf-producers */") ? "" : l).join("\n");
      fs.writeFileSync(gfLab, gfPlanted);
      const lifted = gatesOf();
      fs.writeFileSync(gfLab, gfText);
      check(gfPlanted !== gfText && lifted.gates.includes("tools/package.mjs") && lifted.gates.includes("tools/release.mjs"),
        "gf39 plant: lifting plant:gf-producers names the producers again, so gf38 would go red: " + JSON.stringify(lifted));
    } finally {
      try { fs.rmSync(lab4, { recursive: true, force: true }); } catch (e) { /* the producers lab's own directory */ }
    }
  }

  /* READ-PARTS: a leg that reads the shell's main as text runs it with the .cjs parts main loads from its own folder through
     require(path.join(__dirname, ...)), and a part's own parts, so a change to any of them names that leg. */
  {
    const lab5 = fs.mkdtempSync(path.join(os.tmpdir(), "gates-for-parts-"));
    try {
      const put = (rel, text) => { fs.mkdirSync(path.dirname(path.join(lab5, rel)), { recursive: true }); fs.writeFileSync(path.join(lab5, rel), text); };
      put("package.json", JSON.stringify({ scripts: { test: "node tests/reads-main.mjs && node tests/catalog-trust-desk.mjs" } }));
      put("shell/main.js", "\"use strict\";\nconst path = require(\"node:path\");\nconst { a } = require(path.join(__dirname, \"part.cjs\"));\n");
      put("shell/part.cjs", "\"use strict\";\nconst path = require(\"node:path\");\nmodule.exports = require(path.join(__dirname, \"deep.cjs\"));\n");
      put("shell/deep.cjs", "module.exports = { a: 1 };\n");
      put("shell/aside.cjs", "module.exports = { b: 2 };\n");
      put("tests/reads-main.mjs", [
        "import fs from \"node:fs\";",
        "import path from \"node:path\";",
        "import { fileURLToPath } from \"node:url\";",
        "const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), \"..\");",
        "fs.readFileSync(path.join(ROOT, \"shell\", \"main.js\"), \"utf8\");",
        "",
      ].join("\n"));
      /* A leg under a SUBJECT ceiling that names shell/main.js: the ceiling holds main's parts with it. */
      put("tests/catalog-trust-desk.mjs", fs.readFileSync(path.join(lab5, "tests", "reads-main.mjs"), "utf8"));
      fs.mkdirSync(path.join(lab5, "tools"), { recursive: true });
      fs.copyFileSync(TOOL, path.join(lab5, "tools", "gates-for.mjs"));
      git(["init", "-q"], lab5);
      git(["add", "--", "package.json", "shell", "tools", "tests"], lab5);
      const chainOf = (file, gate) => {
        const res = spawnSync(process.execPath, ["tools/gates-for.mjs", file], { cwd: lab5, encoding: "utf8", env: labEnv() });
        let json = null;
        try { json = JSON.parse((String(res.stdout || "").trim().split(/\r?\n/).pop() || "")); } catch (e) { json = null; }
        const g = (json && json.gates || []).find(x => x.gate === (gate || "tests/reads-main.mjs"));
        return { status: res.status, gates: (json && json.gates || []).map(x => x.gate), chain: g ? g.chains[0].chain.join(" -> ") : "" };
      };
      const part = chainOf("shell/part.cjs");
      check(part.status === 0 && part.chain === "shell/part.cjs -> shell/main.js -> tests/reads-main.mjs",
        "gf40 a part main requires through path.join(__dirname, ...) names the leg that reads main as text, through main: "
        + (part.chain || "not named, exit " + part.status));
      const deep = chainOf("shell/deep.cjs");
      const aside = chainOf("shell/aside.cjs");
      check(deep.status === 0 && deep.chain === "shell/deep.cjs -> shell/part.cjs -> shell/main.js -> tests/reads-main.mjs"
        && aside.status === 0 && aside.gates.length === 0,
        "gf41 a part's own part names it too, and a .cjs beside main that nothing requires names no gate: "
        + JSON.stringify({ deep: deep.chain || "not named", aside: aside.gates }));
      const ceiled = chainOf("shell/part.cjs", "tests/catalog-trust-desk.mjs");
      check(ceiled.status === 0 && ceiled.chain === "shell/part.cjs -> shell/main.js -> tests/catalog-trust-desk.mjs",
        "gf43 a leg whose subject ceiling names shell/main.js is named for a part main requires beside it: "
        + (ceiled.chain || "not named, exit " + ceiled.status));
      const gfLab = path.join(lab5, "tools", "gates-for.mjs");
      const gfText = fs.readFileSync(gfLab, "utf8");
      const gfCeiling = gfText.split("\n").map(l => l.includes("/* plant:subject-parts */") ? "  return false;" : l).join("\n");
      fs.writeFileSync(gfLab, gfCeiling);
      const unceiled = chainOf("shell/part.cjs", "tests/catalog-trust-desk.mjs");
      fs.writeFileSync(gfLab, gfText);
      check(gfCeiling !== gfText && unceiled.status === 0 && !unceiled.chain,
        "gf44 plant: lifting plant:subject-parts drops main's part under the ceiling, so gf43 would go red: "
        + (unceiled.chain || "not named") + ", exit " + unceiled.status);
      const gfPlanted = gfText.split("\n").map(l => l.includes("/* plant:read-parts */") ? "        continue;" : l).join("\n");
      fs.writeFileSync(gfLab, gfPlanted);
      const lifted = chainOf("shell/part.cjs");
      fs.writeFileSync(gfLab, gfText);
      check(gfPlanted !== gfText && lifted.status === 0 && !lifted.chain,
        "gf42 plant: lifting plant:read-parts leaves the reader of main unnamed for its part, so gf40 would go red: "
        + (lifted.chain || "not named") + ", exit " + lifted.status);
    } finally {
      try { fs.rmSync(lab5, { recursive: true, force: true }); } catch (e) { /* the parts lab's own directory */ }
    }
  }

  /* THE DISK CACHE: a second run reuses each file's analysis, and after every change the analysis depends on, the answer
     with the cache equals the answer with ETIUDA_GATES_FOR_CACHE=off. The lab's cache lives outside its tree, because a
     file inside it would join the tracked list. */
  {
    const cl = fs.mkdtempSync(path.join(os.tmpdir(), "gates-for-cache-lab-"));
    const home = fs.mkdtempSync(path.join(os.tmpdir(), "gates-for-cache-home-"));
    const quiet = fs.mkdtempSync(path.join(os.tmpdir(), "gates-for-cache-off-"));
    const put = (rel, text) => {
      const at = path.join(cl, rel);
      fs.mkdirSync(path.dirname(at), { recursive: true });
      fs.writeFileSync(at, text);
    };
    const head = [
      "import fs from \"node:fs\";",
      "import path from \"node:path\";",
      "import { fileURLToPath } from \"node:url\";",
      "const HERE = path.dirname(fileURLToPath(import.meta.url));",
      "const ROOT = path.resolve(HERE, \"..\");",
    ];
    const DUMP = [
      "import { pathToFileURL } from \"node:url\";",
      "const gf = await import(pathToFileURL(process.env.GF_LAB_TOOL).href);",
      "const t = gf.analyzeTree(process.env.GF_LAB_ROOT);",
      "const answer = t.gates.map(g => [g.rel, g.kind, g.vias, g.command, [...g.files], [...g.dirs], [...g.refer].map(([k, v]) => [k, [...v]])]);",
      "process.stdout.write(JSON.stringify({ answer, stats: gf.gatesForCacheStats ? gf.gatesForCacheStats() : null }));",
    ].join("\n");
    /* The tool and the root go by the environment: a path in argv[1] would make the tool run its own command line. */
    const dumpArgs = () => ["--input-type=module", "-e", DUMP];
    const dumpEnv = () => ({ ...labEnv(), ETIUDA_RUNS: home, GF_LAB_TOOL: path.join(cl, "tools", "gates-for.mjs"), GF_LAB_ROOT: cl });
    const parse = (code, stdout, stderr) => {
      let out = null;
      try { out = JSON.parse(String(stdout || "")); } catch (e) { out = null; }
      return { code, answer: out ? JSON.stringify(out.answer) : null, stats: out && out.stats || {}, err: String(stderr || "").slice(0, 300) };
    };
    const run = (extra) => {
      const res = spawnSync(process.execPath, dumpArgs(), { cwd: cl, encoding: "utf8", env: { ...dumpEnv(), ...(extra || {}) } });
      return parse(res.status, res.stdout, res.stderr);
    };
    const runLater = () => new Promise(resolve => {
      const child = spawn(process.execPath, dumpArgs(), { cwd: cl, env: dumpEnv() });
      let stdout = "", stderr = "";
      child.stdout.on("data", b => { stdout += b; });
      child.stderr.on("data", b => { stderr += b; });
      child.on("close", code => resolve(parse(code, stdout, stderr)));
    });
    let last = null;
    const pair = () => {
      const on = run();
      const off = run({ ETIUDA_GATES_FOR_CACHE: "off", ETIUDA_RUNS: quiet });
      const same = on.code === 0 && off.code === 0 && on.answer !== null && on.answer === off.answer;
      const moved = last !== null && off.answer !== last;
      last = off.answer;
      return { on, off, same, moved, s: on.stats };
    };
    const tell = p => JSON.stringify({ same: p.same, moved: p.moved, hits: p.s.hits, misses: p.s.misses })
      + (p.same ? "" : " on " + p.on.code + " " + p.on.err + " off " + p.off.code + " " + p.off.err);
    const parses = file => { try { JSON.parse(fs.readFileSync(file, "utf8")); return true; } catch (e) { return false; } };
    try {
      put("package.json", JSON.stringify({ scripts: {
        test: "node tests/fold.mjs && node tests/probe.mjs && node tests/late.mjs && node tests/plain.mjs",
      } }, null, 2) + "\n");
      put(".gitignore", "lib/pick.mjs\ndata/late.txt\n");
      put("lib/names.mjs", "export const NAME = \"alpha\";\n");
      put("lib/pick.js", "module.exports = 1;\n");
      for (const f of ["alpha", "beta", "plain.txt", "other.txt", "late.txt", "extra.txt"]) put("data/" + f, f + "\n");
      put("tests/fold.mjs", head.concat(["import { NAME } from \"../lib/names.mjs\";",
        "process.exit(fs.readFileSync(path.join(ROOT, \"data\", NAME), \"utf8\") ? 0 : 1);", ""]).join("\n"));
      put("tests/probe.mjs", "import \"../lib/pick\";\n");
      put("tests/late.mjs", head.concat(["process.exit(fs.readFileSync(path.join(ROOT, \"data\", \"late.txt\"), \"utf8\") ? 0 : 1);", ""]).join("\n"));
      const plainText = head.concat(["process.exit(fs.readFileSync(path.join(ROOT, \"data\", \"plain.txt\"), \"utf8\") ? 0 : 1);", ""]).join("\n");
      put("tests/plain.mjs", plainText);
      fs.mkdirSync(path.join(cl, "tools"), { recursive: true });
      fs.copyFileSync(TOOL, path.join(cl, "tools", "gates-for.mjs"));
      git(["init", "-q"], cl);
      git(["add", "--", ".gitignore", "package.json", "lib", "data", "tests", "tools"], cl);

      const cold = pair();
      check(cold.same && cold.s.misses > 0 && cold.s.hits === 0 && !!cold.s.file && fs.existsSync(cold.s.file) && parses(cold.s.file),
        "gfc1 a cold run analyses every file, writes one cache file and answers as the run with the cache off: " + tell(cold));
      const warm = pair();
      check(warm.same && warm.s.misses === 0 && warm.s.hits === cold.s.misses && warm.s.kindMisses === 0,
        "gfc2 a second run on an unchanged tree takes every analysis and window kind from the cache, and answers the same: " + tell(warm));

      put("tests/plain.mjs", plainText.replace("plain.txt", "other.txt"));
      const gate = pair();
      check(gate.same && gate.moved && gate.s.misses >= 1 && gate.s.hits >= 1,
        "gfc3 after a gate file is edited, that file is analysed again, the rest come from the cache, and the answer is the uncached one: " + tell(gate));

      put("lib/names.mjs", "export const NAME = \"beta\";\n");
      const fold = pair();
      check(fold.same && fold.moved,
        "gfc4 after the module whose exported string a gate folds is edited, the gate's answer follows it: " + tell(fold));

      put("lib/pick.mjs", "export default 2;\n");
      const appear = pair();
      check(appear.same && appear.moved,
        "gfc5 after an ignored file a gate's import probes appears, the answer is the uncached one: " + tell(appear));
      fs.rmSync(path.join(cl, "lib", "pick.mjs"));
      const vanish = pair();
      check(vanish.same && vanish.moved,
        "gfc6 after it disappears again, the answer is the uncached one: " + tell(vanish));

      git(["add", "-f", "--", "data/late.txt"], cl);
      const added = pair();
      check(added.same && added.moved,
        "gfc7 after a file a gate reads is added to git, the answer is the uncached one: " + tell(added));
      git(["rm", "-q", "--cached", "--", "data/late.txt"], cl);
      const removed = pair();
      check(removed.same && removed.moved,
        "gfc8 after it is removed from git, the answer is the uncached one: " + tell(removed));

      const labTool = path.join(cl, "tools", "gates-for.mjs");
      const toolText = fs.readFileSync(labTool, "utf8");
      const toolEdited = toolText.replace(/\n  return \{\s*loads: \[\.\.\.loads\]/, m => "\n  if (tracked.has(\"data/extra.txt\")) reads.add(\"data/extra.txt\");" + m);
      fs.writeFileSync(labTool, toolEdited);
      const self = pair();
      check(toolEdited !== toolText && self.same && self.moved && self.s.hits === 0,
        "gfc9 after gates-for.mjs itself changes, nothing comes from the cache and the answer is the uncached one: " + tell(self));

      fs.writeFileSync(cold.s.file, "{\"v\":1,\"files\":{not json");
      const corrupt = pair();
      check(corrupt.same && corrupt.s.hits === 0 && corrupt.s.misses > 0 && parses(cold.s.file),
        "gfc10 a corrupt cache file fails nothing, is ignored and is written again whole: " + tell(corrupt));
      const whole = fs.readFileSync(cold.s.file, "utf8");
      fs.writeFileSync(cold.s.file, whole.slice(0, Math.floor(whole.length / 2)));
      const half = pair();
      check(half.same && half.s.hits === 0 && parses(cold.s.file) && run().stats.misses === 0,
        "gfc11 a half-written cache file is ignored and rewritten, and the next run takes everything from it: " + tell(half));

      fs.writeFileSync(cold.s.file, "");
      const racers = await Promise.all([runLater(), runLater()]);
      const after = run();
      const offNow = run({ ETIUDA_GATES_FOR_CACHE: "off", ETIUDA_RUNS: quiet });
      const raceOk = racers.every(r => r.code === 0 && r.answer === offNow.answer) && parses(cold.s.file)
        && after.answer === offNow.answer && after.stats.misses === 0;
      check(raceOk && fs.readdirSync(home).every(f => !f.endsWith(".tmp")),
        "gfc12 two runs at once both answer as the uncached run, leave one whole cache file and no temporary file, and the next run takes everything from it: "
        + JSON.stringify({ codes: racers.map(r => r.code), next: after.stats.misses, files: fs.readdirSync(home) }));

      check(fs.readdirSync(quiet).length === 0 && offNow.stats.hits === 0 && offNow.stats.misses === 0,
        "gfc13 ETIUDA_GATES_FOR_CACHE=off writes no cache file and takes nothing from one: " + JSON.stringify({ files: fs.readdirSync(quiet), stats: offNow.stats }));
    } finally {
      for (const dir of [cl, home, quiet]) {
        try { fs.rmSync(dir, { recursive: true, force: true }); } catch (e) { /* the cache lab's own directories */ }
      }
    }
  }

  check(asserted === EXPECTED - 1, "gf8 every leg ran: " + (asserted + 1) + " of " + EXPECTED);
} catch (e) {
  check(false, "gf the plant did not run: " + (e && e.stack || e));
} finally {
  try { fs.rmSync(lab, { recursive: true, force: true }); } catch (e) { /* the plant's own directory */ }
  try { fs.rmSync(cacheHome, { recursive: true, force: true }); } catch (e) { /* the labs' cache folder */ }
}

process.stdout.write("#counts checks=" + asserted + " failed=" + failed + " expected=" + EXPECTED + "\n");
process.stdout.write(failed ? "RESULT: FAIL " + failed + " failed\n" : "RESULT: ok " + asserted + " check(s)\n");
process.exit(failed ? 1 : 0);
