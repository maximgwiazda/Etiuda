/* The 2.x landing sequence as one command, spec 11.8.
 *
 *   node tools/release.mjs              every gate, and nothing that writes outside a temp folder
 *   node tools/release.mjs --package    the gates, then builds the Windows installer from the tree
 *   ETIUDA_DIST=<folder> ...            where --package puts it; dist/ when unset
 *   --customer                          ask a customer build's questions of any version
 *   --plan                              print the steps this platform runs, and what it stands down, then stop
 *
 * ON LINUX the same script runs the gates that need no Windows (the plan, tools/release-linux.mjs) and --package builds the
 * .deb and the AppImage through npm run package:linux as TEST builds: ETIUDA_PACK_LINUX_TEST puts "Test-Linux" in their
 * names (tools/linux-test.cjs), and the gate reads them back by that name. The Windows program's gates and the installer's are
 * stood down by name, and a green there is not a green for them.
 *
 * A CUSTOMER BUILD IS TOLD APART FROM A PREVIEW BY ITS VERSION (tools/sellable.mjs): a bare x.y.z
 * with a major of 1 or more is a customer's, and gate 2 refuses it unless it can be sold, before
 * anything is tested or built; the signature gate then refuses one not Valid and timestamped. A
 * preview (2.0.0-dev) runs as it always has and is told what would stop it.
 *
 * WHY THIS IS NOT THE release.js AT THE ROOT. That one is 1.x's, gitignored with the rest of the
 * 1.x tooling, and it speaks of five published files, PB_VERSION and a Pages build, none of which
 * 2.x has. This one is tracked, because the standing hazard of spec 11's closing note is tooling
 * that lives only in ignored files, and a release script is the last place to repeat it.
 *
 * THERE IS NO --tag AND NO --push, deliberately, so that their absence reads as a decision rather
 * than as an omission. A tag is a release and a push of main is the owner's act, gated behind
 * ETIUDA_PUSH by a hook this script must not reach around. What the gates are for is to make the
 * moment he does it uneventful.
 *
 * Each gate stops the run and the exit code is its number, so a failure names itself. A gate that
 * cannot run says NOT RUN and fails: a skipped gate that prints nothing reads exactly like one
 * that passed, which is the mistake this harness has made before. */
import { execSync, spawnSync, execFileSync } from 'node:child_process';
import { readFileSync, existsSync, readdirSync, statSync, mkdtempSync, mkdirSync, linkSync, copyFileSync, rmSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { homedir, tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { beforeBuild, signatureVerdict, customerReleaseProfileVerdict, testServiceProblems, testBuildProblems, demoSigningProblems, ourPublisher } from './sellable.mjs';
import { writeSbom } from './sbom.mjs';
import { releasePlan, planLines, onLinux, linuxArtifacts, linuxArtifactProblems } from './release-linux.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const flag = f => args.includes(f);
const FIXTURES = process.env.ETIUDA_FIXTURES;
const DIST = process.env.ETIUDA_DIST || join(ROOT, 'dist');
/* ETIUDA_RELEASE_PLATFORM names the platform the plan is made for, as the tests do; it moves only what is planned, never how a command is started. */
const PLATFORM = process.env.ETIUDA_RELEASE_PLATFORM || process.platform;
const LINUX = onLinux(PLATFORM);
/* A real run does not take the Linux plan on Windows: it would stand the Windows gates down and still report a pass. --plan only reads it. */
if (PLATFORM === 'linux' && process.platform === 'win32' && !flag('--plan')) {
  console.error('release: ETIUDA_RELEASE_PLATFORM=linux is refused on Windows, where it would skip the Windows gates; only --plan reads that plan here.');
  process.exit(78);
}
/* What this platform runs (tools/release-linux.mjs); every step bound to a platform is asked of it by its id. */
const PLAN = releasePlan(PLATFORM, { pkg: flag('--package') });
const on = id => PLAN.includes(id);
if (flag('--plan')) { console.log(planLines(PLATFORM, { pkg: flag('--package') }).join('\n')); process.exit(0); }

/* A SCRATCH HOME FOR EVERY GATE, the default since 2026-09-25. The reinstall gate installs, runs
   and uninstalls the desk, and the installer, the uninstaller and the app all find the profile
   through Windows, which answers from USERPROFILE and ignores APPDATA and LOCALAPPDATA (measured
   2026-09-24). Until this, a plain run borrowed the real profile and parked the desk in daily use,
   and a run kept off it only because its caller built a home by hand, as the installers of
   2026-09-25 were. So the script builds the home itself: a fresh folder shaped as Windows expects
   one (an unshaped home hangs Electron), USERPROFILE at it with APPDATA and LOCALAPPDATA under it,
   set in this process's environment before the first gate, so every gate and every child of every
   gate inherits it. Windows is then asked where the four folders the installer writes are, and a
   run whose answer is not the home stops before gate 1, having touched nothing.
   WHAT STAYS REAL: HKCU, which no environment variable moves, and the build caches, which are
   caches: ELECTRON_BUILDER_CACHE names the real one, and Electron's own download cache, which
   follows LOCALAPPDATA with no override electron-builder reads, is linked into the home file by
   file (a hard link, so removing the home removes names and never the real files; a copy where
   the two are on different volumes). Without that a release downloads Electron again, 151 MB,
   measured 2026-09-25.
   DOES GATE 10 STILL MEASURE A CUSTOMER'S UNINSTALL? Yes, and this is the reason. The header of
   tests/reinstall.js rejects a lab profile because `--user-data-dir` puts the desk where the
   uninstaller would never look, so every survival check passes for the wrong reason. A scratch
   USERPROFILE does not split them: the app and the uninstaller ask Windows the same question and
   get the same answer, which tests/reinstall.js refuses to proceed without (E.placesMismatch). What
   the scratch home gives up is this desk's own profile as a subject, which the gate never claimed:
   its survival checks are about the installer's reach, not about the owner's folders. The bare
   `npm run reinstall` keeps its park-and-return for anyone who wants the real one.
   ETIUDA_RELEASE_HOME_ROOT says where the home is made, the temp folder when unset. */
function seedCache(from, to) {
  if (!existsSync(from)) return 0;
  let n = 0;
  mkdirSync(to, { recursive: true });
  for (const e of readdirSync(from, { withFileTypes: true })) {
    const a = join(from, e.name), b = join(to, e.name);
    if (e.isDirectory()) n += seedCache(a, b);
    else if (e.isFile()) { try { linkSync(a, b); } catch (x) { copyFileSync(a, b); } n++; }
  }
  return n;
}
/* Linux has no installer gate to keep off the real profile, and its caches (electron-builder's, Electron's) sit under the real home, so none is made. */
let HOME = null;
if (on('scratch-home')) {
  const REAL_HOME = process.env.USERPROFILE || homedir();
  const REAL_LOCAL = process.env.LOCALAPPDATA || join(REAL_HOME, 'AppData', 'Local');
  HOME = mkdtempSync(join(resolve(process.env.ETIUDA_RELEASE_HOME_ROOT || tmpdir()), 'etiuda-release-home-'));
  const PLACES = { ApplicationData: join(HOME, 'AppData', 'Roaming'),
                   LocalApplicationData: join(HOME, 'AppData', 'Local'),
                   Desktop: join(HOME, 'Desktop'),
                   Programs: join(HOME, 'AppData', 'Roaming', 'Microsoft', 'Windows', 'Start Menu', 'Programs') };
  for (const d of Object.values(PLACES).concat([join(HOME, 'Documents')])) mkdirSync(d, { recursive: true });
  const seeded = seedCache(join(REAL_LOCAL, 'electron', 'Cache'), join(PLACES.LocalApplicationData, 'electron', 'Cache'));
  const HOME_ENV = { USERPROFILE: HOME, APPDATA: PLACES.ApplicationData, LOCALAPPDATA: PLACES.LocalApplicationData,
                     ELECTRON_BUILDER_CACHE: process.env.ELECTRON_BUILDER_CACHE || join(REAL_LOCAL, 'electron-builder', 'Cache') };
  const gitGlobal = join(REAL_HOME, '.gitconfig');
  if (!process.env.GIT_CONFIG_GLOBAL && existsSync(gitGlobal)) HOME_ENV.GIT_CONFIG_GLOBAL = gitGlobal;
  /* Artifact Signing signs in through Azure's own credentials, and the Azure CLI keeps its sign-in in
     .azure under the home, which the scratch home would hide from it. */
  const azureDir = join(REAL_HOME, '.azure');
  if (!process.env.AZURE_CONFIG_DIR && existsSync(azureDir)) HOME_ENV.AZURE_CONFIG_DIR = azureDir;
  if (process.platform === 'win32') {
    const E = createRequire(import.meta.url)(join(ROOT, 'tests', 'engine.js'));
    const places = E.placesMismatch(PLACES, { ...process.env, ...HOME_ENV });
    if (places.said.length) {
      console.error('  STOP: NOT RUN, the scratch home is not where Windows would put the desk: '
        + places.said.join('; ') + '. Nothing ran; the home is ' + HOME);
      process.exit(78);
    }
  }
  Object.assign(process.env, HOME_ENV);
  console.log('The scratch home, which every gate inherits: ' + HOME + '\n  USERPROFILE, APPDATA and LOCALAPPDATA'
    + ' point into it and Windows agrees for ' + Object.keys(PLACES).join(', ') + '; HKCU stays real;'
    + ' Electron\'s download cache seeded with ' + seeded + ' file(s) from ' + join(REAL_LOCAL, 'electron', 'Cache'));
} else {
  console.log('No scratch home on Linux: no gate here installs or uninstalls the desk, and the build caches stay where they are.');
  console.log(planLines(PLATFORM, { pkg: flag('--package') }).filter(l => !l.startsWith('plan: ')).join('\n'));
}

let step = 0;
const gate = (title, fn) => {
  step++;
  process.stdout.write('\n[' + step + '] ' + title + '\n');
  let r;
  try { r = fn(); } catch (e) { r = String(e && e.message || e); }
  if (r !== true) { console.error('  STOP: ' + (r || 'failed')); process.exit(step); }
  console.log('  ok');
};
const sh = (cmd, opts) => execSync(cmd, { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], ...(opts || {}) }).trim();
const git = (...args) => execFileSync('git', args, { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
const run = (cmd, argv, env) => spawnSync(cmd, argv, {
  cwd: ROOT, stdio: 'inherit', shell: process.platform === 'win32',
  env: { ...process.env, ...(env || {}) },
}).status === 0;
const npm = script => run('npm', ['run', script]);

gate('the tree is clean, and this is the commit a release would be of', () => {
  if (sh('git status --porcelain --untracked-files=all')) return 'uncommitted changes; a release is of a commit, not of a working tree';
  console.log('  ' + sh('git log -1 --oneline') + '   on ' + sh('git rev-parse --abbrev-ref HEAD'));
  return true;
});

/* THE VERSION, AND WITH IT WHETHER THIS IS A BUILD FOR A CUSTOMER (the code-pass survey of
   2026-09-27, findings 29 and 30). Asked here, before an hour of gates and a build, because every
   answer it needs is in the tree already: the licence page's text and the builder's signing block,
   read out of electron-builder.js itself so that the block the build will use is the one judged.
   A preview is told what would stop it and goes on; a customer build with any reason stops. */
let SELL = { customer: false, win: null };
gate('the version, read where the rulebook keeps it, and whether the build is a customer\'s', () => {
  const m = readFileSync(join(ROOT, 'src', 'modules', 'env.js'), 'utf8').match(/E_VERSION\s*=\s*["']([^"']+)["']/);
  if (!m) return 'E_VERSION is not in src/modules/env.js';
  console.log('  E_VERSION ' + m[1] + ', and package.json stays at ' + JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')).version);
  const testService = testServiceProblems({ env: process.env }); /* plant:release-ts-var */
  if (testService.length) return testService.join('; ');
  const demoSigned = demoSigningProblems({ env: process.env }); /* plant:release-demo-var */
  if (demoSigned.length) return demoSigned.join('; ');
  const builder = createRequire(import.meta.url)(join(ROOT, 'electron-builder.js')), win = builder.win;
  /* The pages the build will show: the filled copy where ETIUDA_PACK_SELLER_ADDRESS names its file (tools/seller-address.cjs). */
  const licenceDir = resolve(ROOT, builder.directories.buildResources); /* plant:release-licence-dir */
  const judged = beforeBuild({ version: m[1], customer: flag('--customer'), licenceDir, win });
  SELL = { customer: judged.customer, win };
  /* No Linux release exists: its .deb and AppImage are test builds, so a customer version stops here, before anything is tested or built. */
  if (LINUX && judged.customer) return 'a CUSTOMER version is not built on Linux: the .deb and the AppImage here are test builds';
  if (!judged.customer) {
    console.log('  PREVIEW, not for a customer' + (judged.problems.length
      ? '; as a customer build it would stop on ' + judged.problems.length + ': ' + judged.problems.join('; ')
      : ', though nothing would stop it as a customer build'));
    return true;
  }
  if (judged.problems.length)
    return 'a CUSTOMER build that cannot be sold, ' + judged.problems.length + ' reason(s): ' + judged.problems.join('; ');
  console.log('  a CUSTOMER build, and nothing in the tree stops it being sold');
  /* The release profile: required of a customer build (rule 4).
     Whatever reaches a customer ships only from a tree whose release profile is green on that same tree,
     with no red of class hold. A test build for the owner alone needs no release profile, and no tool refuses it. */
  const tree = git('rev-parse', 'HEAD^{tree}');
  const profileVerdict = customerReleaseProfileVerdict({ root: ROOT, tree, runsDir: process.env.ETIUDA_RUNS }); /* plant:customer-release-profile */
  if (profileVerdict !== true) return profileVerdict;
  console.log('  a CUSTOMER build, and its release profile is green for tree ' + tree);
  return true;
});

/* The scan's own ammunition is not in this repository and no clone carries it, so this gate is
   the one that can honestly be absent. It fails rather than skips, and says why. */
/* --tree, and the flag is the whole gate. Without it the hook reads the STAGED diff, which gate
   1 has just guaranteed is empty, so this gate passed on nothing every time it has ever run. */
/* NEITHER PATH IS SPELLED, because in a git worktree .git is a FILE and neither of them is under
   it. `--git-common-dir` answers the shared directory, which is where the installed hooks are,
   where git itself would find them, and since 2026-10-12 where tools/pre-commit reads its list
   (until then it read the worktree's private `--git-dir`, so each worktree needed a copy). In an
   ordinary checkout both answer `.git` and this is the same gate it always was. Either answer can come back
   relative to the current directory, so resolve() rather than join(): join(ROOT, 'C:/x') is
   ROOT + '/C:/x', which is the shape the old line failed in - it reported the list absent from a
   worktree where the list was in fact present in both directories, and stopped the release at
   gate 3. Measured 2026-09-15, exit 3 before this change and green after. */
gate('the name and quote scans over the tracked tree', () => {
  const commonDir = resolve(ROOT, sh('git rev-parse --git-common-dir'));
  const hook = join(commonDir, 'hooks', 'pre-commit');
  const names = join(commonDir, 'etiuda-names');
  if (!existsSync(names))
    return 'NOT RUN: ' + names + ' is absent, so the scan has nothing to look for. See tools/pre-commit.';
  if (!existsSync(hook))
    return 'NOT RUN: no installed hook at ' + hook + ', so this gate would judge nothing. See the head of tools/pre-commit.';
  /* RUN AS GIT RUNS IT, board 871 (2026-10-13): `git hook run` starts the installed hook with git's own sh, as a
     commit does, so the gate no longer takes whichever bash comes first on PATH. From PowerShell that was WSL's,
     which could not run the hook, and every release stopped here at 3. No path is passed, so nothing needs quoting
     (board 613's reason for the old quotes). The hook takes --tree after git's separator. */
  return run('git', ['hook', 'run', 'pre-commit', '--', '--tree']) ? true : 'the scan refused the tree';
});

gate('line endings and dashes', () => {
  const files = sh('git ls-files').split(/\r?\n/).filter(f => /\.(js|mjs|html|json|md|css)$/.test(f));
  const crs = files.filter(f => readFileSync(join(ROOT, f), 'utf8').includes('\r'));
  if (crs.length) return crs.length + ' tracked file(s) hold a CR: ' + crs.slice(0, 5).join(', ');
  /* The page is what this gate reads next, and the build is what writes it. Running the build
     here means the bytes under judgement are the build's, committed or just written. */
  const built = spawnSync(process.execPath, [join(ROOT, 'tools', 'build.mjs')], {
    cwd: ROOT, stdio: 'inherit',
  });
  if (built.status !== 0) return 'the build did not write the page';
  /* While the built outputs are tracked, a release ships only committed bytes: if the build
     changed any tracked file under engine/, stop here and say to build and commit first.
     Untracked outputs are either ignored (status empty) or marked `?? ` (filtered out),
     so the later step where outputs leave git passes without removing this check. */
  const engineDiff = sh('git status --porcelain -- engine/')
    .split(/\r?\n/)
    .filter(l => l && !l.startsWith('?? ') && !l.startsWith('!! '));
  if (engineDiff.length) return 'build and commit first: ' + engineDiff.map(l => l.trim()).join(', '); /* plant:release-tracked-build */
  const engine = readFileSync(join(ROOT, 'engine', 'etiuda.html'), 'utf8');
  /* Built from char codes: an en dash written into this file would be the very thing
     the gate refuses, and this file is tracked in the same tree. */
  const DASHES = new RegExp('[' + String.fromCharCode(0x2013, 0x2014) + ']', 'g');
  const dashes = (engine.match(DASHES) || []).length;
  if (dashes) return dashes + ' em or en dash(es) in the artefact';
  console.log('  ' + files.length + ' tracked text file(s), all LF, and no em or en dash in the artefact');
  return true;
});

/* Asked to stop once the page has been judged. The next block is the window wall. */
if (args.includes('--up-to') && args[args.indexOf('--up-to') + 1] === 'page') {
  console.log('  dry run: stopped after the page, before the window wall');
  process.exit(0);
}

/* The shell gate opens windows, so the window wall is asked here, before the minutes of npm test,
   and a refusal stops the run as refused (exit 78), not as a failed gate (tests/engine.js). */
if (on('window-wall')) {
  const wall = createRequire(import.meta.url)(join(ROOT, 'tests', 'engine.js'))
    .windowWallRefusal('tools/release.mjs, whose shell gate opens windows');
  if (wall) {
    console.log('#refused window-wall');
    console.error('  REFUSED, not failed: ' + wall[0]);
    wall.slice(1).forEach(l => console.error('       ' + l));
    process.exit(78);
  }
}

/* npm test carries build-fresh, so the artefact and its hash pin are proved to be the build of
   src/ inside this gate rather than beside it. */
gate('the harness: npm test' + (FIXTURES ? ' with fixtures' : ', WITHOUT fixtures'), () => {
  /* A Linux build is a test build and never a release, so it may go on without the catalog the lint and the evaluation need, and says so. */
  if (!FIXTURES && !LINUX) return 'NOT RUN in full: ETIUDA_FIXTURES is unset, so the catalog lint and the search evaluation would say NOT RUN and a release cannot be taken on that';
  if (!FIXTURES) console.log('  Linux test build: ETIUDA_FIXTURES is unset, so the catalog lint and the search evaluation say NOT RUN; this build is not a release');
  return npm('test') ? true : 'npm test failed';
});

gate('the module gates: npm run split-guard', () => npm('split-guard') ? true : 'npm run split-guard failed');

/* Three instruments, and the third is the only one that drives what a customer installs.
   csp.js and desk.js start Electron on a throwaway folder of loose files, which is not the
   delivery: shell-smoke.js runs electron-builder --win --dir and drives win-unpacked/Etiuda Desk.exe
   over the debugging port. Board 356 is why it is here. The packaged app could not load a
   catalog at all - 0 cards against a 258-card fixture, the offer back up - and every gate in
   this script was green over it, twice, because nothing in the sequence had ever started the
   built application. It costs about 115 s and it needs Windows, as csp.js and desk.js already
   do since both kill Electron through taskkill. */
if (on('shell')) gate('the shell: npm run csp, npm run desk, npm run links, npm run dot-field-desk, npm run catalog-watch and npm run shell-smoke', () => {
  if (!npm('csp')) return 'npm run csp failed';
  if (!npm('desk')) return 'npm run desk failed';
  if (!npm('links')) return 'npm run links failed';
  if (!npm('dot-field-desk')) return 'npm run dot-field-desk failed';
  if (!npm('catalog-watch')) return 'npm run catalog-watch failed';
  return npm('shell-smoke') ? true : 'npm run shell-smoke failed: the packaged app is what ships, so this gate is not optional';
});

/* storage-carry beside smoke since 2026-09-24: the carries a desk arrives with (a 1.16.7 desk's
   keys, a layer an older build stranded, positions re-keyed by tag id) are driven there in a
   browser against a real boot, and until then no chain called it. About 16 s. tests/engine-selftest.js
   31 holds every gate in tests/ to a chain. swap beside them: load, eject and clear change the desk in
   place, and it holds each against a fresh start, in Chrome, in about a minute. theme-fade beside them:
   every category then the theme, which once killed the renderer, in Chrome, in under a minute. */
if (on('acceptance')) gate('the acceptance run: npm run smoke, npm run glass-rim, npm run storage-carry, npm run swap and npm run theme-fade', () => {
  if (!npm('smoke')) return 'npm run smoke failed';
  if (!npm('glass-rim')) return 'npm run glass-rim failed';
  if (!npm('storage-carry')) return 'npm run storage-carry failed: a desk arriving from an earlier version is carried by that code';
  if (!npm('swap')) return 'npm run swap failed: a desk changed in place no longer equals a fresh start';
  return npm('theme-fade') ? true : 'npm run theme-fade failed: the theme after a category switch lost the page, faded, or missed a press';
});

/* The asar is where the allowlist is either kept or quietly widened, so it is read rather than
   trusted: four bytes of pickle size, then the header's own length at offset 12, then the JSON.
   A file that reached a customer's machine without passing through electron-builder.js's list
   would show up here as a name nobody put there. */
function asarEntries(file) {
  const fd = readFileSync(file);
  const len = fd.readUInt32LE(12);
  const header = JSON.parse(fd.slice(16, 16 + len).toString('utf8'));
  const out = [];
  (function walk(node, at) {
    for (const name of Object.keys(node.files || {})) {
      const child = node.files[name];
      if (child.files) walk(child, at + name + '/');
      else out.push(at + name);
    }
  })(header, '');
  return out.sort();
}

let SBOM = null;
if (on('windows-package')) {
  gate('the installer, built from this tree into ' + DIST, () => {
    if (!run('npm', ['run', 'package'], { ETIUDA_DIST: DIST }))
      return 'npm run package failed: electron-builder, no fresh installer, or the fuses read back from Etiuda Desk.exe (its lines above)';
    const exe = readdirSync(DIST).filter(f => /-setup\.exe$/i.test(f));
    if (exe.length !== 1) return DIST + ' holds ' + exe.length + ' installers; expected 1';
    const testService = testServiceProblems({ resources: join(DIST, 'win-unpacked', 'resources') }); /* plant:release-ts-file */
    if (testService.length) return testService.join('; ');
    const testBuild = testBuildProblems({ resources: join(DIST, 'win-unpacked', 'resources') }); /* plant:release-mark */
    if (testBuild.length) return testBuild.join('; ');
    const file = join(DIST, exe[0]);
    const bytes = statSync(file).size;
    console.log('  ' + exe[0] + '  ' + bytes + ' bytes, sha256 '
      + createHash('sha256').update(readFileSync(file)).digest('hex'));
    const inside = asarEntries(join(DIST, 'win-unpacked', 'resources', 'app.asar'));
    /* Written out rather than read from electron-builder.js, so that widening that list is
       refused here instead of followed. The same twenty-four are stated in the builder's `files` and
       in tests/reinstall.js 1c: all three move together or this gate stops the release. */
    const expected = ['engine/etiuda.csp.json', 'engine/etiuda.html', 'package.json', 'shell/clip-suggest.cjs', 'shell/desk-ai.cjs', 'shell/desk-reset.cjs', 'shell/embed/core.cjs', 'shell/embed/suggest.cjs', 'shell/embed/worker.cjs', 'shell/etiuda-tray.png', 'shell/etiuda.ico', 'shell/main.js',
                      'shell/page-watch.cjs', 'shell/picker-host.cjs', 'shell/policy-read.cjs', 'shell/preload.js', 'shell/proxy-net.cjs', 'shell/relay/blob.cjs', 'shell/relay/channel.cjs',
                      'shell/sample-catalog.ec', 'shell/sync/store.cjs', 'shell/sync/sync.cjs', 'shell/tray.cjs', 'shell/win-proxy.cjs'];
    console.log('  the asar holds ' + inside.length + ': ' + inside.join(', '));
    if (JSON.stringify(inside) !== JSON.stringify(expected)) return 'the asar is not the allowlist';
    /* The software bill of materials goes beside the installer, named for it. One an earlier run
       left goes first, so a refusal leaves none beside this installer. */
    const sbomAt = join(DIST, exe[0].replace(/-setup\.exe$/i, '-sbom.cdx.json'));
    rmSync(sbomAt, { force: true });
    try { SBOM = writeSbom({ root: ROOT, app: join(DIST, 'win-unpacked'), installer: file, out: sbomAt }); }
    catch (e) { return 'the software bill of materials was not written: ' + e.message; }
    console.log('  ' + sbomAt.replace(/\\/g, '/').split('/').pop() + '  ' + SBOM.bytes + ' bytes, sha256 ' + SBOM.sha256
      + ': Electron ' + SBOM.electron + ', ' + SBOM.npm + ' npm package(s)');
    return true;
  });

  /* The packaged desk starts with its model: drives win-unpacked directly as the installer carries it,
     so an uncaught start error or model regression fails the release before reinstall or publishing. */
  gate('the packaged desk starts with its model: npm run packaged-start, against the build above', () => {
    return run('npm', ['run', 'packaged-start'], { ETIUDA_PACKAGED_DIR: join(DIST, 'win-unpacked') })
      ? true : 'npm run packaged-start failed: what the installer carries did not start with its model';
  });

  /* The gate that follows the installer's build, and it drives the file that gate just made
     rather than building a second one: install silently into a scratch folder, write a key and a
     catalog through the running app, uninstall, install again and read both back, with the
     uninstall's four absences checked. About 50 s on top of a build that is already 8 minutes,
     which is why it is in the sequence rather than beside it. It is the gate the scratch home at
     the head of this file exists for: it borrows the user-data folder Windows names, which is
     the scratch home's, parks what it finds there and puts it back, and the only real place it
     writes is HKCU. See the header of tests/reinstall.js, and the head of this file for why a
     scratch home, unlike a lab profile, still measures the uninstaller's reach. */
  gate('the reinstall-survival loop: npm run reinstall, against the test build of this tree', () => {
    /* The test build, which tests/reinstall.js builds into its own lab, and never the installer above: an install keyed
       by the shipped app id writes and removes the account's own registration (tools/test-identity.cjs). */
    return run('npm', ['run', 'reinstall'], { ETIUDA_SETUP_EXE: '' })
      ? true : 'npm run reinstall failed: the test build of what a customer installs is what this gate drives';
  });

  /* THE SIGNATURE of the installer and of every program and library it installs, required of a customer
     build and of any build with a certificate configured, Valid and timestamped; a preview with no
     certificate is only told. Until 2026-09-27 this gate printed the installer's status and
     passed whatever it was. The body is tools/sellable.mjs signatureVerdict, which
     tests/sellable.mjs and tests/sign-all.mjs drive on planted files. */
  gate('the signature of the installer and of every program and library in win-unpacked, required of a customer build or a configured certificate', () =>
    signatureVerdict({ setup: join(DIST, readdirSync(DIST).filter(f => /-setup\.exe$/i.test(f))[0]),
                       program: join(DIST, 'win-unpacked', 'Etiuda Desk.exe'), app: join(DIST, 'win-unpacked'),
                       customer: SELL.customer, win: SELL.win, ours: ourPublisher(SELL.win, DIST) }));
}

/* THE LINUX TEST PACKAGES. npm run package:linux builds the engine, fetches the dictionaries and the model by hash, runs electron-builder
   --linux and refuses unless both packages are fresh, the fuses read back, the tray and the .deb's parts are there. This gate adds what only
   the release can: the packages carry the test mark (ETIUDA_PACK_LINUX_TEST), are the one of each this run wrote, and hold no test service. */
let PACKED = [];
if (on('linux-package')) {
  gate('the Linux test packages, built from this tree into ' + DIST, () => {
    const started = Date.now();
    if (!run('npm', ['run', 'package:linux'], { ETIUDA_DIST: DIST, ETIUDA_PACK_LINUX_TEST: '1' }))
      return 'npm run package:linux failed: electron-builder, no fresh .deb or AppImage, the fuses or the .deb\'s parts (its lines above)';
    const names = linuxArtifacts(DIST, started).sort();
    const bad = linuxArtifactProblems(names);
    if (bad.length) return bad.join('; ');
    const testService = testServiceProblems({ resources: join(DIST, 'linux-unpacked', 'resources') }); /* plant:release-ts-linux */
    if (testService.length) return testService.join('; ');
    const testBuild = testBuildProblems({ resources: join(DIST, 'linux-unpacked', 'resources') }); /* plant:release-mark-linux */
    if (testBuild.length) return testBuild.join('; ');
    for (const n of names) {
      const bytes = readFileSync(join(DIST, n));
      console.log('  ' + n + '  ' + bytes.length + ' bytes, sha256 ' + createHash('sha256').update(bytes).digest('hex'));
    }
    PACKED = names;
    return true;
  });
}

/* The home goes on a green run only; a red one leaves it standing, named at the top, as evidence. */
if (HOME) try { rmSync(HOME, { recursive: true, force: true }); } catch (e) { console.log('  the scratch home stays: ' + HOME + ' (' + e.message + ')'); }
console.log('\nGates green' + (on('windows-package') ? ', and the installer is in ' + DIST + ', its bill of materials beside it, sha256 ' + SBOM.sha256 : '')
  + (on('linux-package') ? ', and the Linux test packages are in ' + DIST + ': ' + PACKED.join(', ') + ' (the Windows program\'s and installer\'s gates were not run)' : '')
  + '. Nothing was tagged and nothing was pushed: both are the owner\'s, and this script has no flag for either.');
