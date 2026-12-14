/* WHAT tools/release.mjs RUNS ON EACH PLATFORM, and what it takes from a Linux packaging run. The script asks releasePlan for the
 * steps of process.platform and puts each platform-bound one behind its id; tests/release-linux.mjs injects the platform. A Linux
 * machine builds the .deb and the AppImage as test builds (tools/linux-test.cjs); the Windows installer's gates, and the gates that
 * drive Windows or its installer, are named as stood down there, not skipped in silence. Anything that is not Linux is planned as
 * Windows, as the script always did. */
import { existsSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { createRequire } from "node:module";

const { MARK } = createRequire(import.meta.url)("./linux-test.cjs");

/* [id, platform it runs on or "*", needs --package]. The order is the script's. */
const STEPS = [
  ["scratch-home", "win32"], ["clean", "*"], ["version", "*"], ["scans", "*"], ["line-endings", "*"],
  ["window-wall", "win32"], ["harness", "*"], ["split-guard", "*"], ["shell", "win32"], ["acceptance", "win32"],
  ["windows-package", "win32", true], ["linux-package", "linux", true],
];
const REASON = {
  "scratch-home": "it keeps a Windows installer's profile off the real one",
  "window-wall": "it guards the shell gate's windows",
  shell: "csp, desk, links, dot-field-desk, catalog-watch and shell-smoke drive the Windows program",
  acceptance: "smoke, glass-rim, storage-carry, swap and theme-fade open a browser window",
  "windows-package": "the installer, its asar list, its bill of materials, packaged-start, reinstall and the signature are Windows's",
};

export function releasePlan(platform, { pkg } = {}) {
  const here = platform === "linux" ? "linux" : "win32";
  return STEPS.filter(([, on, needsPkg]) => (on === "*" || on === here) && (!needsPkg || pkg)).map(s => s[0]);
}

/* The lines `--plan` prints: one `plan: <id>` per step, then what is stood down and why. */
export function planLines(platform, { pkg } = {}) {
  const plan = releasePlan(platform, { pkg });
  const lines = plan.map(id => "plan: " + id);
  const here = platform === "linux" ? "linux" : "win32";
  const down = STEPS.filter(([id, on, needsPkg]) => on !== "*" && on !== here && (!needsPkg || pkg) && REASON[id]);
  if (down.length) lines.push("stood down on Linux, where the Windows program and its installer are not: "
    + down.map(([id]) => id + " (" + REASON[id] + ")").join("; "));
  return lines;
}

/* The packages in `dist` this run wrote (modified at or after `since`, in ms), by name. */
export function linuxArtifacts(dist, since) {
  if (!existsSync(dist)) return [];
  return readdirSync(dist).filter(f => /\.(deb|AppImage)$/.test(f) && statSync(join(dist, f)).mtimeMs >= since);
}

/* One line per thing wrong with the names found; [] for exactly one .deb and one .AppImage, each named as a test build. */
export function linuxArtifactProblems(names) {
  const out = [];
  for (const ext of ["deb", "AppImage"]) {
    const of = names.filter(n => n.endsWith("." + ext));
    if (of.length === 0) out.push("no fresh ." + ext + " was written");
    else if (of.length > 1) out.push(of.length + " ." + ext + " files were written, expected 1: " + of.join(", "));
    else if (of[0].indexOf(MARK) < 0) out.push(of[0] + " is not named as a test build (" + MARK + ")");
  }
  return out;
}

export const onLinux = platform => platform === "linux";
