/* THE FUSES OF THE PACKAGED PROGRAM, read out of the binary: tools/fuses.mjs, and
 * tools/package.mjs refusing by it.
 *
 *   node tests/fuses.mjs               exit code is the number of failed checks, capped at 63
 *
 * tests/test.js [2f/5] holds what electron-builder.js asks for, and cannot see the program: a
 * build that lost a fuse on the way to Etiuda Desk.exe stayed green there. Nothing here packages
 * anything. What each leg holds:
 *   1  the reader asks for the same seven fuses [2f/5] holds, and with plant:fuse-cookie or
 *      plant:fuse-integrity lifted from a copy of electron-builder.js that fuse goes unasked, so a
 *      program built without it passes
 *   2  CONTROL: the stock Electron binary, which ships six of them the other way, reads wrong on each of
 *      those and as asked on the one the config leaves to Electron's defaults
 *   3  a wire lifted from that binary and flipped as electron-builder flips it reads as asked, and
 *      each fuse turned back alone is named, and only that one; a program holding a second wire is
 *      refused, whichever of the two is the wrong one
 *   4  the packaging step's question of a dist folder: a good program passes, a flipped one, a
 *      missing one, one with no wire, and an empty ask are each refused
 *   5  tools/package.mjs itself, with electron-builder stubbed to plant a program, exits 0 on a
 *      good one and 1 on a flipped or a missing one (Windows: the step runs through cmd.exe)
 *   7  the harness's marked copy of a build (tools/test-door.cjs): the copy carries the mark and no longer checks the asar,
 *      the build it was made from is left byte for byte
 *
 * The expected values below were written from the rule in tools/fuses.mjs before any run. */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { wantedFuses, fuseProblems, packagedFuseProblems } from '../tools/fuses.mjs';
import { SIGNING_VARS } from '../tools/sellable.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);
/* The floor: every leg below runs, or the file says it did not complete. */
const EXPECTED = 22;

let asserted = 0, failed = 0;
const notRun = [];
function check(ok, line) {
  asserted++;
  if (ok) console.log('  ok   ' + line);
  else { failed++; console.log('  FAIL ' + line); }
}
function skip(why, legs) { for (let i = 0; i < legs; i++) notRun.push(why); console.log('  NOT RUN ' + why); }

const WANT = { runAsNode: false, enableCookieEncryption: true, enableNodeOptionsEnvironmentVariable: false,
               enableNodeCliInspectArguments: false, enableEmbeddedAsarIntegrityValidation: true,
               onlyLoadAppFromAsar: true, grantFileProtocolExtraPrivileges: true };
/* The one the stock binary already carries as asked. */
const KEPT = ['grantFileProtocolExtraPrivileges'];
const SIX = Object.keys(WANT).filter(k => !KEPT.includes(k));
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'etiuda-fuses-'));
try {
  const want = wantedFuses();
  check(JSON.stringify(want) === JSON.stringify(WANT),
    '1a the reader asks for what electron-builder.js asks for, the seven [2f/5] holds: ' + JSON.stringify(want));

  const { flipFuses, FuseVersion, FuseV1Options } = require('@electron/fuses');
  const stock = require('electron');
  let onStock;
  try { onStock = await fuseProblems(stock, want); } catch (e) { onStock = [String(e && e.message)]; }
  check(onStock.length === 6 && SIX.every(k => onStock.some(l => l.indexOf(k + ' is ') === 0)),
    '2a CONTROL: the stock Electron binary, which ships six the other way, reads wrong on each and as asked on the one kept: '
    + JSON.stringify(onStock));

  /* A PROGRAM IN MINIATURE: the stock binary's wire behind a few bytes, which is all the reader and
     electron-builder's flipper look for. */
  const SENTINEL = 'dL7pKGdnNz796PbbjQWNKmHXBZaB9tsX';
  const bytes = fs.readFileSync(stock), at = bytes.indexOf(SENTINEL);
  const wireLen = at < 0 ? 0 : bytes[at + SENTINEL.length + 1];
  const lifted = Buffer.concat([Buffer.from('MZ padding '), bytes.subarray(at, at + SENTINEL.length + 2 + wireLen)]);
  const byIndex = o => { const r = { version: FuseVersion.V1 };
    for (const [k, v] of Object.entries(o)) r[FuseV1Options[k.charAt(0).toUpperCase() + k.slice(1)]] = v; return r; };
  const program = async (name, flips) => {
    const f = path.join(TMP, name);
    fs.writeFileSync(f, lifted);
    for (const o of flips) await flipFuses(f, byIndex(o));
    return f;
  };
  const good = await program('good.exe', [WANT]);
  const onGood = await fuseProblems(good, want);
  check(at > 0 && wireLen >= 6 && onGood.length === 0,
    '3a the stock wire flipped as electron-builder flips it reads as asked: ' + JSON.stringify(onGood)
    + ', a wire of ' + wireLen);
  if (process.env.ETIUDA_PLANTS === 'off') skip('1b, 1c, plant:fuse-cookie and plant:fuse-integrity lifted (ETIUDA_PLANTS=off)', 2);
  else {
    // 1b (plant:fuse-cookie) and 1c (plant:fuse-integrity), THE PLANTS: electron-builder.js's text with plant:fuse-cookie
    // ('    /* plant:fuse-cookie */') or plant:fuse-integrity ('    /* plant:fuse-integrity */') put in another form,
    // evaluated as the build reads it, every signing variable cleared; its ask then lacks that fuse, and a program
    // flipped without it, refused under the real ask, passes under the lifted one.
    const EBT = fs.readFileSync(path.join(ROOT, 'electron-builder.js'), 'utf8');
    const liftAsk = tag => {
      const EBL = EBT.split('\n').map(l => l.includes(tag) ? '    /* ' + tag + ' */' : l).join('\n');
      const quiet = SIGNING_VARS, was = {};
      for (const k of quiet) { was[k] = process.env[k]; delete process.env[k]; }
      try { const m = { exports: {} };
        new Function('require', '__dirname', 'module', 'exports', EBL)(createRequire(path.join(ROOT, 'electron-builder.js')), ROOT, m, m.exports);
        return { changed: EBL !== EBT, ask: m.exports.electronFuses || {} }; }
      finally { for (const k of quiet) if (was[k] != null) process.env[k] = was[k]; }
    };
    for (const [id, tag, fuse, exeName] of [
      ['1b', 'plant:fuse-cookie', 'enableCookieEncryption', 'no-cookie.exe'],
      ['1c', 'plant:fuse-integrity', 'enableEmbeddedAsarIntegrityValidation', 'no-integrity.exe'],
    ]) {
      const { changed, ask: liftedAsk } = liftAsk(tag);
      const without = await program(exeName, [WANT, { [fuse]: false }]);
      const realOn = await fuseProblems(without, want), liftedOn = await fuseProblems(without, liftedAsk);
      check(changed && !(fuse in liftedAsk) && liftedOn.length === 0
        && realOn.length === 1 && realOn[0].indexOf(fuse + ' is off where electron-builder.js asks for it on') === 0,
        id + ' with ' + tag + ' lifted the ask has no ' + fuse + ' and a program without it passes, which the real ask refuses: ' + JSON.stringify(realOn));
    }
  }
  const oneEach = [];
  for (const k of Object.keys(WANT)) {
    const f = await program('one-' + k + '.exe', [WANT, { [k]: !WANT[k] }]);
    const bad = await fuseProblems(f, want);
    oneEach.push(bad.length === 1 && bad[0].indexOf(k + ' is ') === 0 ? 'named' : JSON.stringify(bad));
  }
  check(oneEach.every(x => x === 'named'),
    '3b each fuse turned back alone is named, and only that one: '
    + Object.keys(WANT).map((k, i) => k + ' ' + oneEach[i]).join(', '));

  /* Where the wire's sentinel occurs twice the reader would otherwise answer for the first. The twin is what
     electron-builder's flipper makes of two blocks (it flips the first and the last); the decoy is a good first
     wire ahead of a last one with node turned back on. */
  const twinBytes = Buffer.concat([lifted, Buffer.from('MZ second '), lifted.subarray(11)]);
  const twin = path.join(TMP, 'twin.exe');
  fs.writeFileSync(twin, twinBytes);
  await flipFuses(twin, byIndex(WANT));
  const decoy = path.join(TMP, 'decoy.exe');
  const decoyBytes = fs.readFileSync(twin);
  decoyBytes[decoyBytes.lastIndexOf(SENTINEL) + SENTINEL.length + 2 + FuseV1Options.RunAsNode] = 49;
  fs.writeFileSync(decoy, decoyBytes);
  const onTwin = await fuseProblems(twin, want), onDecoy = await fuseProblems(decoy, want);
  check(onTwin.length === 1 && onDecoy.length === 1 && /2 fuse blocks/.test(onTwin[0]) && /2 fuse blocks/.test(onDecoy[0]),
    '3c a program holding two fuse blocks is refused, the two good and the second one wrong alike: '
    + JSON.stringify(onTwin) + ' ' + JSON.stringify(onDecoy));

  /* ---- 4. the packaging step's question, of dist folders planted the way electron-builder lays one out */
  const dist = async (name, file) => {
    const d = path.join(TMP, name);
    fs.mkdirSync(path.join(d, 'win-unpacked'), { recursive: true });
    if (file) fs.copyFileSync(file, path.join(d, 'win-unpacked', 'Etiuda Desk.exe'));
    return d;
  };
  const flipped = await program('flipped.exe', [WANT, { runAsNode: true }]);
  const plain = path.join(TMP, 'plain.exe');
  fs.writeFileSync(plain, 'MZ nothing that carries a fuse wire');
  const pGood = await packagedFuseProblems(await dist('d-good', good));
  const pFlipped = await packagedFuseProblems(await dist('d-flipped', flipped));
  const pMissing = await packagedFuseProblems(await dist('d-missing', null));
  const pPlain = await packagedFuseProblems(await dist('d-plain', plain));
  check(pGood.length === 0, '4a a dist whose program carries the seven as asked passes: ' + JSON.stringify(pGood));
  check(pFlipped.length === 1 && /^runAsNode is on /.test(pFlipped[0]),
    '4b one whose program has node turned back on is refused, naming it: ' + JSON.stringify(pFlipped));
  check(pMissing.length === 1 && /is not there/.test(pMissing[0]),
    '4c one with no program at all is refused, not passed: ' + JSON.stringify(pMissing));
  check(pPlain.length === 1 && /sentinel/i.test(pPlain[0]),
    '4d one whose program carries no fuse wire is refused: ' + JSON.stringify(pPlain));
  const pEmpty = await packagedFuseProblems(await dist('d-empty', flipped), {});
  check(pEmpty.length === 1 && /asks for no fuse/.test(pEmpty[0]),
    '4e an ask of no fuses refuses rather than passing every program: ' + JSON.stringify(pEmpty));

  /* ---- 5. tools/package.mjs, driven. A lab holding the tree's own copy of the step, its config
     and a package.json whose build does nothing; node_modules/.bin, which the step puts first on
     PATH, holds an electron-builder that plants the given program and writes a fresh installer. */
  if (process.platform !== 'win32') skip('5a to 5d: tools/package.mjs runs its build through cmd.exe', 4);
  else {
    const LAB = path.join(TMP, 'lab');
    for (const d of ['tools', 'src/modules', 'node_modules/.bin', 'shell/embed']) fs.mkdirSync(path.join(LAB, d), { recursive: true });
    /* tools/package.mjs prepares the built-in model first (tools/model.mjs, Prima Vista step 2), so the lab carries what that
       step reads; with no model in the lab it packages the desk without one, as a build without the model does. */
    for (const f of ['tools/package.mjs', 'tools/fuses.mjs', 'electron-builder.js', 'tools/signin-secret.cjs', 'tools/test-service.cjs', 'tools/linux-test.cjs', 'tools/seller-address.cjs', 'tools/esigner.cjs', 'src/modules/env.js', 'tools/model.mjs',
                     'tools/model-runtime.json', 'shell/embed/core.cjs', 'shell/embed/third-party.txt', 'tools/patch-nsis.mjs', 'tools/patch-nsis.cjs'].filter(f => fs.existsSync(path.join(ROOT, f))))
      fs.copyFileSync(path.join(ROOT, f), path.join(LAB, f));
    fs.writeFileSync(path.join(LAB, 'package.json'),
      JSON.stringify({ name: 'fuses-lab', version: '0.0.0', private: true, scripts: { build: 'node -e 0' } }));
    /* A junction, which rmSync below takes away without reaching what it points at (measured). */
    fs.symlinkSync(fs.realpathSync(path.join(ROOT, 'node_modules', '@electron')),
      path.join(LAB, 'node_modules', '@electron'), 'junction');
    /* The step patches and checks electron-builder's NSIS templates (tools/patch-nsis.cjs), so the lab carries a COPY of
       the template folder, every file of which the check reads; the step writes only into the lab, never into the shared node_modules. */
    const NSIS = path.join('node_modules', 'app-builder-lib', 'templates', 'nsis');
    fs.cpSync(path.join(ROOT, NSIS), path.join(LAB, NSIS), { recursive: true });
    fs.writeFileSync(path.join(LAB, 'stub.cjs'), [
      'const fs = require("fs"), p = require("path"), d = p.resolve(process.env.ETIUDA_DIST);',
      'fs.mkdirSync(p.join(d, "win-unpacked"), { recursive: true });',
      'if (process.env.FUSES_LAB_PROGRAM) fs.copyFileSync(process.env.FUSES_LAB_PROGRAM, p.join(d, "win-unpacked", "Etiuda Desk.exe"));',
      'fs.mkdirSync(p.join(d, "win-unpacked", "resources"), { recursive: true });',
      'if (!process.env.FUSES_LAB_NO_CARET) fs.writeFileSync(p.join(d, "win-unpacked", "resources", "caret.exe"), "a stub helper");',
      'if (process.env.FUSES_LAB_ASAR) fs.copyFileSync(process.env.FUSES_LAB_ASAR, p.join(d, "win-unpacked", "resources", "app.asar"));',
      'fs.writeFileSync(p.join(d, "etiuda-lab-setup.exe"), "a stub installer");'].join('\n'));
    fs.writeFileSync(path.join(LAB, 'node_modules', '.bin', 'electron-builder.cmd'), '@node "%~dp0..\\..\\stub.cjs" %*\r\n');
    /* The step reads the tray's picture back out of the asar before the caret helper, so the stub's build carries a
       small real asar holding it; the fuse and caret checks are what 5a to 5d read. */
    const ASAR_SRC = path.join(TMP, 'asar-src'), ASAR = path.join(TMP, 'lab-app.asar');
    fs.mkdirSync(path.join(ASAR_SRC, 'shell'), { recursive: true });
    fs.writeFileSync(path.join(ASAR_SRC, 'shell', 'etiuda.ico'), 'a stub picture');
    await require('@electron/asar').createPackage(ASAR_SRC, ASAR);
    /* The lab has no model and an installer is refused without one unless the pack says so (tools/model.mjs), so each pack carries
       the variable but the one that holds the refusal; ETIUDA_PACK_MODEL points at nothing so a model on this machine is never read. */
    const pack = (name, file, noCaret, noVar) => {
      const env = { ...process.env, ETIUDA_DIST: path.join(TMP, 'out-' + name), ETIUDA_PACK_MODEL: path.join(TMP, 'no-model') };
      delete env.FUSES_LAB_PROGRAM;
      delete env.FUSES_LAB_NO_CARET;
      if (noVar) delete env.ETIUDA_PACK_WITHOUT_MODEL; else env.ETIUDA_PACK_WITHOUT_MODEL = '1';
      if (file) env.FUSES_LAB_PROGRAM = file;
      if (noCaret) env.FUSES_LAB_NO_CARET = '1';
      env.FUSES_LAB_ASAR = ASAR;
      const r = spawnSync(process.execPath, [path.join(LAB, 'tools', 'package.mjs')],
        { cwd: LAB, env, encoding: 'utf8', windowsHide: true, timeout: 60000 });
      return { status: r.status, out: (r.stdout || '') + (r.stderr || '') };
    };
    const a = pack('good', good), b = pack('flipped', flipped), c = pack('missing', null), e = pack('no-caret', good, true);
    check(a.status === 0 && /7 fuse\(s\) read back from .*Etiuda Desk\.exe as asked/.test(a.out),
      '5a the step passes a program carrying the seven as asked, and says so, exit ' + a.status);
    check(b.status === 1 && /runAsNode is on where electron-builder\.js asks for it off/.test(b.out),
      '5b the step refuses a program with node turned back on, naming the fuse, exit ' + b.status);
    check(c.status === 1 && /is not there, so no fuse was read/.test(c.out),
      '5c the step refuses a build that left no program to read, exit ' + c.status);
    /* The caret helper is skipped where the C# compiler is missing (electron-builder.js), so the installer is refused. */
    check(e.status === 1 && /caret\.exe is missing, so the picker would only copy/.test(e.out),
      '5d the step refuses a build whose fuses are as asked but which carries no caret helper, exit ' + e.status);
    /* The built-in model: an installer pack without it and without the variable is refused before electron-builder runs. */
    const refused = r => r.status === 1 && /ETIUDA_PACK_MODEL/.test(r.out) && /embed-pack/.test(r.out) && /ETIUDA_PACK_WITHOUT_MODEL=1/.test(r.out)
      && !fs.existsSync(path.join(TMP, 'out-no-model', 'etiuda-lab-setup.exe'));
    const f = pack('no-model', good, false, true);
    check(refused(f), '5e the step refuses an installer pack with no model and no variable, naming the cure, and builds nothing, exit ' + f.status);
    check(a.status === 0 && /model: the desk ships without the built-in model/.test(a.out) && /ETIUDA_PACK_WITHOUT_MODEL/.test(a.out),
      '5f with the variable the step packs and says the desk ships without the model: ' + JSON.stringify((a.out.match(/model: [^\r\n]*/) || [''])[0]));
    if (process.env.ETIUDA_PLANTS === 'off') skip('5g, plant:model-guard-pack lifted (ETIUDA_PLANTS=off)', 1);
    else {
      const stepFile = path.join(LAB, 'tools', 'package.mjs'), stepText = fs.readFileSync(stepFile, 'utf8');
      const lifted = stepText.split('\n').map(l => l.includes('plant:model-guard-pack') ? "await prepareEmbed({ dest: join(DIST, '.embed') }); /* plant:model-guard-pack */" : l).join('\n');
      fs.writeFileSync(stepFile, lifted);
      const g = lifted === stepText ? { status: -1, out: '' } : pack('no-model-planted', good, false, true);
      fs.writeFileSync(stepFile, stepText);
      check(lifted !== stepText && !refused(g), '5g with plant:model-guard-pack lifted the step no longer refuses a pack with no model, so 5e turns red, exit ' + g.status);
    }
  }

  /* ---- 7. a marked copy of a build, which is what the packaged start drives, leaves the build as it was ------------ */
  const TD = require(path.join(ROOT, 'tools', 'test-door.cjs'));
  const asarLib = require('@electron/asar');
  const builtDir = path.join(TMP, 'built'), srcDir = path.join(TMP, 'built-src'), copyDir = path.join(TMP, 'built-copy');
  fs.mkdirSync(path.join(builtDir, 'resources', 'embed'), { recursive: true });
  fs.mkdirSync(srcDir, { recursive: true });
  fs.writeFileSync(path.join(srcDir, 'package.json'), JSON.stringify({ name: 'etiuda', version: '1.0.0' }));
  await asarLib.createPackage(srcDir, path.join(builtDir, 'resources', 'app.asar'));
  fs.writeFileSync(path.join(builtDir, 'resources', 'embed', 'model'), 'weights');
  fs.copyFileSync(good, path.join(builtDir, 'Etiuda Desk.exe'));
  const before = [fs.readFileSync(path.join(builtDir, 'resources', 'app.asar')), fs.readFileSync(path.join(builtDir, 'Etiuda Desk.exe'))];
  const copyExe = await TD.markedCopy(builtDir, copyDir, 'Etiuda Desk.exe');
  const onCopy = await fuseProblems(copyExe, want);
  check(TD.doorIn(copyDir) === true && TD.doorIn(builtDir) === false && TD.doorIn(TMP) === null
    && fs.readFileSync(path.join(copyDir, 'resources', 'embed', 'model'), 'utf8') === 'weights'
    && onCopy.length === 1 && /^enableEmbeddedAsarIntegrityValidation is off /.test(onCopy[0]),
    '7a the copy carries the test door\'s mark, holds the model, and its program no longer holds the asar to a hash, every other fuse as asked: '
    + JSON.stringify(onCopy));
  check(before[0].equals(fs.readFileSync(path.join(builtDir, 'resources', 'app.asar')))
    && before[1].equals(fs.readFileSync(path.join(builtDir, 'Etiuda Desk.exe'))) && (await fuseProblems(path.join(builtDir, 'Etiuda Desk.exe'), want)).length === 0,
    '7b the build it was copied from is byte for byte as it was');
} catch (e) {
  failed++;
  console.log('  FAIL ' + String(e && e.stack || e).split('\n').slice(0, 3).join(' | '));
} finally {
  try { fs.rmSync(TMP, { recursive: true, force: true }); } catch { /* reported below */ }
  check(!fs.existsSync(TMP), '6a the temp folder is gone');
}

console.log('#counts checks=' + asserted + ' failed=' + failed + ' notRun=' + notRun.length + ' expected=' + EXPECTED);
if (asserted + notRun.length < EXPECTED) {
  console.log('SUITE DID NOT COMPLETE: ' + asserted + ' of ' + EXPECTED + ' checks ran');
  process.exit(78);
}
console.log(failed ? '  RESULT: FAIL ' + failed + ' of ' + asserted : '  RESULT: ok ' + asserted + ' check(s)');
process.exit(Math.min(failed, 63));
