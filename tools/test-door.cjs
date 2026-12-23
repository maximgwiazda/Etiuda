/* THE HARNESS'S OWN PACKING OF THE TEST DOOR: a desk opens debugging and takes the test variables only where the package.json inside
 * its app.asar says etiudaTestDoor (shell/main.js testDoorBuild). Nothing that is sold carries it (tools/sellable.mjs).
 *   electron-builder --win --dir --config tools/electron-builder-door.cjs     (a build made to be driven)
 *   markedCopy(built, to)                                                     (a copy of a build already made, the mark added) */
"use strict";
const fs = require("node:fs");
const path = require("node:path");

const TEST_DOOR_KEY = "etiudaTestDoor";

/** `base`, electron-builder's config, with the mark in the packed package.json; never published. */
function doorConfig(base) {
  return Object.assign({}, base, {
    extraMetadata: Object.assign({}, base.extraMetadata, { [TEST_DOOR_KEY]: true }),
    publish: null,
  });
}

/* Hard links where the drive allows them, so the model is not written again; a file that will be changed is left out. */
function linkTree(from, to, skip) {
  fs.mkdirSync(to, { recursive: true });
  for (const e of fs.readdirSync(from, { withFileTypes: true })) {
    const a = path.join(from, e.name), b = path.join(to, e.name);
    if (skip.has(a)) continue;
    if (e.isDirectory()) { linkTree(a, b, skip); continue; }
    try { fs.linkSync(a, b); } catch (err) { fs.copyFileSync(a, b); }
  }
}

/** The unpacked app at `built` copied to `to` with the mark added to its asar, and the copy's program no longer holding the asar to
 *  its embedded hash, which the changed archive would not match. `built` is not written to. `program` is the executable's name. */
async function markedCopy(built, to, program) {
  const asar = require("@electron/asar");
  const { flipFuses, FuseVersion, FuseV1Options } = require("@electron/fuses");
  const exe = path.join(built, program), packed = path.join(built, "resources", "app.asar");
  linkTree(built, to, new Set([exe, packed]));
  const work = to + ".asar-src";
  asar.uncacheAll();
  asar.extractAll(packed, work);
  const at = path.join(work, "package.json");
  fs.writeFileSync(at, JSON.stringify(Object.assign(JSON.parse(fs.readFileSync(at, "utf8")), { [TEST_DOOR_KEY]: true })));
  await asar.createPackageWithOptions(work, path.join(to, "resources", "app.asar"), {});
  asar.uncacheAll();
  fs.rmSync(work, { recursive: true, force: true });
  fs.copyFileSync(exe, path.join(to, program));
  await flipFuses(path.join(to, program), { version: FuseVersion.V1, [FuseV1Options.EnableEmbeddedAsarIntegrityValidation]: false });
  return path.join(to, program);
}

/** Whether the program in the folder `dir` carries the mark; null where no asar lies beside it (an AppImage). */
function doorIn(dir) {
  const at = path.join(dir, "resources", "app.asar");
  if (!fs.existsSync(at)) return null;
  const pkg = require("./test-service.cjs").asarPackage(at);
  return !!pkg && pkg[TEST_DOOR_KEY] === true;
}

module.exports = { TEST_DOOR_KEY, doorConfig, markedCopy, doorIn };
