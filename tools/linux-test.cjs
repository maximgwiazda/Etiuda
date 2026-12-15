/* THE LINUX TEST BUILD: ETIUDA_PACK_LINUX_TEST, set for one packaging command, puts "Test-Linux" in the .deb's and the AppImage's file
 * names, so a package made by tools/release.mjs on Linux cannot be taken for a release. Nothing else about the package changes: the
 * product, the app id, the program and what it carries are the ordinary build's. Unset or empty, electron-builder.js's config is
 * returned as it is, the same object. tests/release-linux.mjs drives every path here. */
"use strict";

const LINUX_TEST_VAR = "ETIUDA_PACK_LINUX_TEST";
const MARK = "Test-Linux";

function given(env) { const v = env && env[LINUX_TEST_VAR]; return typeof v === "string" ? v : ""; }

/* The .deb and the AppImage name themselves from the keys below, which win over the linux block's, so those are what is set. A name
   that already says "Test-Service" (tools/test-service.cjs) keeps that, and the mark follows it. */
function nameOf(artifactName) {
  return (/^Etiuda-Desk-Test-Service-/.test(String(artifactName)) ? "Etiuda-Desk-Test-Service-" : "Etiuda-") + MARK + "-${version}-${arch}.${ext}";
}
function linuxTestConfig(base, env) {
  if (!given(env)) return base;
  return Object.assign({}, base, {
    deb: Object.assign({}, base.deb, { artifactName: nameOf(base.deb && base.deb.artifactName) }),
    appImage: Object.assign({}, base.appImage, { artifactName: nameOf(base.appImage && base.appImage.artifactName) }),
  });
}

module.exports = { LINUX_TEST_VAR, MARK, given, linuxTestConfig };
