/* One logo for both programs: every place the desk carries its mark holds the file or figure the logo set made, byte for byte.
 *
 *   node tests/one-logo.mjs
 *
 * The files are the logo set's own, pinned here by sha256, so the gate needs nothing outside this tree. turning.js draws every
 * mark a page shows; it and logo.js, the program's part, are the same bytes in Studio, which pins the same two hashes.
 */
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { shellText } from "./shell-code.cjs";

const PLANTS_OFF = process.env.ETIUDA_PLANTS === "off";
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const sha = (b) => crypto.createHash("sha256").update(b).digest("hex");
const rd = (...p) => fs.readFileSync(path.join(ROOT, ...p));

const FILES = {
  "shell/etiuda.ico": "10a0435ce9bb7845006149e5575248e419ef8cb05afdbfc6b0e2959a10e90c4c",
  "shell/etiuda-tray.png": "37af34a1918129b26880d22167eab396cc1d030c47e4df1280537b608ad43a37",
  "shell/installer/installerSidebar.bmp": "eb571358615076060abe2d758c9759c49f5e48e16528676fb4d2aae3d661d481",
  "shell/installer/installerHeader.bmp": "af76b0d3786c030c7efa82a665c39cd3d47134439b3c3f05e24e4a298a120ebe",
  "shell/installer/turning/turning.json": "2b34d050b39a7b89d512db27b648438aca829bf0b55355f2e7acad7322e6ba01",
  "src/modules/turning.js": "5a03865d0d4ed06daf79f35cdb2d454edace7bf26c37f6398cc9bae7010df306",
};
const LOGO_SHA = "a6077d5e237f967e98c6de79e57a65b93977747f1a91ab21055d55d0a9d7b294";
const FRAMES_COUNT = 960;
const FRAMES_DIGEST = "70ff03e8dfc1716ad54e2fd76e9cc10c8deb41e65d5df32fc2335cc89bba0670";
// the sign-in landing's three drawings, each a set drawing's content inside its svg element: white for the band, and the
// solid at 64 px in the desk's colours on a light ground and on a dark one
const LANDING = {
  band: "eec4a8de7ddc1d8b7b2fb74ff03faceb25f95bd14bbbf2f6a03de8c0269714a6",
  light: "8f5bb6c9be02cf633edc33cae58955ff8570695541fb1e1d338ed4ce83cbb4ae",
  dark: "d305278f918bb7c312638d49f576f9eeccd3bb1cde965a832d0812c5c4244630",
};
// the set's etiuda-app-favicon.svg with its leading comment removed
const FAV_SHA = "cdc9bf3e526599ff45daaa791ba93d73e7e97f7c6e0b758e11a24ce9957d5eec";

let checks = 0, failed = 0;
function check(ok, what) {
  checks++;
  if (ok) console.log("  ok   " + what);
  else { failed++; console.log("  FAIL " + what); }
}

function framesDigest(buffers) {
  const names = Object.keys(buffers).sort();
  return { n: names.length, d: sha(names.map((n) => n + ":" + sha(buffers[n])).join("\n")) };
}
function readFrames() {
  const dir = path.join(ROOT, "shell", "installer", "turning");
  const out = {};
  for (const n of fs.readdirSync(dir)) if (/^(header|sidebar)-\d+\.bmp$/.test(n)) out[n] = fs.readFileSync(path.join(dir, n));
  return out;
}
function bad(read) {
  const wrong = Object.keys(FILES).filter((f) => sha(read(f)) !== FILES[f]);
  return wrong;
}

const wrong = bad((f) => rd(...f.split("/")));
check(wrong.length === 0, "ol1 the app icon, the tray picture, the installer's sidebar and header, turning.json and the drawing, turning.js, are the set's files byte for byte: " + (wrong.length ? "differ: " + wrong.join(", ") : Object.keys(FILES).length + " of " + Object.keys(FILES).length + " equal"));

const reel = framesDigest(readFrames());
check(reel.n === FRAMES_COUNT && reel.d === FRAMES_DIGEST, "ol2 the installer's 480 sidebar and 480 header frames are the set's byte for byte: " + reel.n + " frames, digest " + (reel.d === FRAMES_DIGEST ? "equal" : "differs"));

const tpl = rd("src", "template.html").toString("utf8"), built = rd("engine", "etiuda.html").toString("utf8");
const favOf = (s) => decodeURIComponent((/<link rel="icon" type="image\/svg\+xml" href="data:image\/svg\+xml,([^"]+)"/.exec(s) || [])[1] || "");
check(sha(favOf(tpl)) === FAV_SHA && sha(favOf(built)) === FAV_SHA, "ol3 the tab icon, in the source and in the built page, is the set's favicon with its leading comment removed");

const main = shellText(ROOT);
const drawn = (kind) => sha((new RegExp("\\n  " + kind + ": '([^'\\n]*)',\\n").exec((/const SIGNIN_LANDING_MARKS = [\s\S]*?\n\}/.exec(main) || [""])[0]) || [])[1] || "");
const off = Object.keys(LANDING).filter((k) => drawn(k) !== LANDING[k]);
check(off.length === 0, "ol4 the sign-in landing's three marks, white on the band and the desk's colours for each ground, are the set's drawings: " + (off.length ? "differ: " + off.join(", ") : "3 of 3 equal"));

const logoAt = sha(rd("src", "modules", "logo.js"));
check(logoAt === LOGO_SHA, "ol5 logo.js is the bytes Studio holds too; a change is made in both trees and their two pins together: " + logoAt.slice(0, 16));

if (PLANTS_OFF) console.log("  NOT RUN ol6, the plant proof (ETIUDA_PLANTS=off)");
else {
  // plant: the old file put back, read through the same comparison; the base commit's bytes stand for it
  let old = null;
  try { old = execFileSync("git", ["show", "c33ba9cc:shell/etiuda.ico"], { cwd: ROOT, maxBuffer: 1 << 28, stdio: ["ignore", "pipe", "ignore"] }); } catch { old = null; }
  if (!old) console.log("  NOT RUN ol6, the plant proof (the base commit is not in this clone)");
  else {
    const planted = bad((f) => (f === "shell/etiuda.ico" ? old : rd(...f.split("/"))));
    check(planted.join() === "shell/etiuda.ico", "ol6 control: putting the old etiuda.ico back turns ol1 red, and only on that file: " + (planted.join() || "green"));
  }
}

console.log("\n#counts checks=" + checks + " failures=" + failed);
process.exit(failed ? 1 : 0);
