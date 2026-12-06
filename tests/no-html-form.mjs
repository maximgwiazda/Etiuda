/* No HTML form of Etiuda 2: the page the desk serves is the only form there is, so nothing in this tree loads a catalog as a
 * script beside the page, names that file, or documents a browser build that does (Max, 2026-11-20: "There definitely going
 * to be no html Etiuda ... If there is any mention of HTML file Etiuda, either in catalog files or anywhere else, it needs
 * to be purged."). The desk's own way to hand the page a catalog, window.E_CATALOG set by the preload, is the one place a
 * catalog meets the page and stays.
 *
 *   node tests/no-html-form.mjs
 *
 * Each check scans a set of files, and each has a control: the same scan over a copy with the retired thing put back goes
 * red on that check and on no other. Nothing is written.
 */
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { fileURLToPath } from "node:url";
import { shellText } from "./shell-code.cjs";

const PLANTS_OFF = process.env.ETIUDA_PLANTS === "off";
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const rd = (...p) => fs.readFileSync(path.join(ROOT, ...p), "utf8");
const modules = fs.readdirSync(path.join(ROOT, "src", "modules")).filter((f) => f.endsWith(".js")).sort();

/* Every text file of the published tree that is code, a test or a note: the places a path of one desk could have been left. */
const WALK = ["src", "shell", "tests", "tools", "relay", ".github"];
const WALK_FILES = ["README.md", "package.json", "electron-builder.js"];
const TEXT = /\.(m?js|cjs|json|md|txt|html|css|yml|yaml|nsh|list|sh)$/i;
function walkTree() {
  const out = [];
  const walk = (dir) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      if (e.name === "node_modules" || e.name === ".git") continue;
      const full = path.join(dir, e.name);
      if (e.isDirectory()) walk(full);
      else if (TEXT.test(e.name)) out.push([path.relative(ROOT, full).split(path.sep).join("/"), fs.readFileSync(full, "utf8")]);
    }
  };
  for (const d of WALK) if (fs.existsSync(path.join(ROOT, d))) walk(path.join(ROOT, d));
  for (const f of WALK_FILES) if (fs.existsSync(path.join(ROOT, f))) out.push([f, rd(f)]);
  return out;
}

const read = () => ({
  template: rd("src", "template.html"),
  built: rd("engine", "etiuda.html"),
  shell: shellText(ROOT),
  reset: rd("shell", "desk-reset.cjs"),
  modules: modules.map((f) => rd("src", "modules", f)).join("\n"),
  main: rd("src", "main.js"),
  readme: rd("README.md"),
  pkg: rd("package.json"),
  convert: rd("tools", "catalog-v2", "convert.mjs"),
  convertReadme: rd("tools", "catalog-v2", "README.md"),
  gatesFor: rd("tools", "gates-for.mjs"),
  tree: walkTree(),
});

const SIBLING_FILE = "etiuda-catalog.js";
const SCRIPT_BY_ADDRESS = /<script[^>]*\ssrc\s*=/i;
/* The wrapper is found by its reading: the name searched for in a file's text, or a sentence about the script form. */
const WRAPPER = /indexOf\(\s*["']E_CATALOG["']\s*\)|behind window\.E_CATALOG|window\.E_CATALOG (?:script|wrapper)/;
const SCRIPT_NAME = /\((?:ec\|json\|js)\)|text\/javascript|\.ec,\.js,\.json|extensions: \["ec", "js", "json"\]/;
/* What only a browser can do with a file: the pickers, the store that held a picked file's handle, the link that downloads a
   blob, and the watch that re-read the picked file. Where a catalog meets the page, the host's dialogs are the only way. */
const BROWSER_FILE = /\bshowOpenFilePicker\b|\bshowSaveFilePicker\b|\bindexedDB\b|\.download\s*=|\bcreateObjectURL\b|\beWatch[A-Za-z]*|\beCheckWatchedFile\b|\bWatch(?:Name|Seen|No)\b/;
/* What the boot guard kept for a browser: the address-bar hatch, and the banner for storage the page cannot use, which a desk
   (whose settings are its own file) never reaches. */
const BROWSER_GUARD = /location\.hash|#reset|\bstoreUsable\b|\bE_STORE_ERR\b|cannot save its settings|nie może tu zapisywać/;
/* What names one desk or a private record of its work. Each pattern is spelt in two pieces so that this file does not trip its own scan. */
const DESK_PATH = [
  /* the folder of the person running this leg, read from the machine, so no name is written here; fixtures' made-up folders do not trip it */
  new RegExp("[A-Za-z]:[\\\\/]+Us" + "ers[\\\\/]+" + String(os.userInfo().username || "\u0000").replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "[\\\\/]", "i"),
  new RegExp("Work" + "space[\\\\/]"),
  new RegExp("sta" + "te/(?:reports|briefs|decisions|memory|queue|board)\\b"),
  new RegExp("star" + "dust-(?:core|labs|office)", "i"),
  new RegExp("etiuda-" + "fixtures", "i"),
  new RegExp("\\bthe off" + "ice\\b", "i"),
];
/* One text for each pattern above, so that each is shown to find what it is for. */
const DESK_SAMPLES = ["C:/Us" + "ers/" + os.userInfo().username + "/x", "Work" + "space/x", "sta" + "te/reports/x", "star" + "dust-core", "etiuda-" + "fixtures", "the off" + "ice"];
const deskPathHits = (tree) => tree.filter(([, text]) => DESK_PATH.some((re) => re.test(text))).map(([file]) => file);

/* The checks, each answering whether the retired thing is gone. */
const CHECKS = [
  ["nh1", "the template and the built page load no script by address, so no file beside the page is ever run",
    (f) => !SCRIPT_BY_ADDRESS.test(f.template) && !SCRIPT_BY_ADDRESS.test(f.built)],
  ["nh2", "the shell names no neighbouring catalog script and strips no sibling tag from the page it serves",
    (f) => !f.shell.includes(SIBLING_FILE) && !/SIBLING_TAGS|CATALOG_SCRIPT/.test(f.shell)],
  ["nh3", "a desk reset owns no etiuda-catalog.js, since the desk reads none",
    (f) => !f.reset.includes(SIBLING_FILE)],
  ["nh4", "no module names the neighbouring file or the constant that carried its name, and the built page carries neither",
    (f) => !f.modules.includes(SIBLING_FILE) && !f.modules.includes("E_CATALOG_SCRIPT") && !f.built.includes(SIBLING_FILE) && !f.built.includes("E_CATALOG_SCRIPT")],
  ["nh5", "the page's own header says nothing of a catalog file placed beside it",
    (f) => !/placed beside it|beside this page/.test(f.template) && !/placed beside it|beside this page/.test(f.built) && !f.modules.includes("beside this page")],
  ["nh6", "the README and the package description speak of no single-file build and no sibling script",
    (f) => !/single-file/i.test(f.readme) && !/sibling script/i.test(f.readme) && !f.readme.includes(SIBLING_FILE) && !/single-file/i.test(f.pkg)],
  ["nh7", "the converter writes no script form of a catalog for a page on file://, and its notes describe none",
    (f) => !/--js|args\.js\b/.test(f.convert) && !f.convert.includes(SIBLING_FILE) && !/--js|file:\/\//.test(f.convertReadme)],
  ["nh8", "the gate map counts no root etiuda-catalog.js as a product file",
    (f) => !f.gatesFor.includes('f === "' + SIBLING_FILE + '"')],
  ["nh10", "no module and not the shell strips a window.E_CATALOG wrapper: a catalog is a document and nothing else is read",
    (f) => !WRAPPER.test(f.modules) && !WRAPPER.test(f.shell) && !WRAPPER.test(f.built)],
  ["nh11", "no route takes a catalog file by the name .js: the picker, the drop, the file input, the shell's dialog and the name taken from a file read .ec and .json",
    (f) => !SCRIPT_NAME.test(f.modules) && !SCRIPT_NAME.test(f.shell) && !SCRIPT_NAME.test(f.built)],
  ["nh12", "nothing in the tree names a path or a folder of one desk or of a private record kept beside it: a leg that needs a place takes it from an environment variable or from a place relative to the tree",
    (f) => deskPathHits(f.tree).length === 0],
];

CHECKS.push(["nh14", "no browser-only file path is left in the page: no picker, no IndexedDB, no download link and no file-watch call, in the source or in the built page",
  (f) => !BROWSER_FILE.test(f.modules) && !BROWSER_FILE.test(f.main) && !BROWSER_FILE.test(f.template) && !BROWSER_FILE.test(f.built)]);

CHECKS.push(["nh15", "the boot guard has no address-bar hatch and no banner for unusable storage, in the template or in the built page",
  (f) => !BROWSER_GUARD.test(f.template) && !BROWSER_GUARD.test(f.built)]);

let checks = 0, failed = 0;
function check(ok, what) {
  checks++;
  if (ok) console.log("  ok   " + what);
  else { failed++; console.log("  FAIL " + what); }
}
const redOf = (f) => CHECKS.filter(([, , test]) => !test(f)).map(([id]) => id);

const now = read();
for (const [id, what, test] of CHECKS) check(test(now), id + " " + what);

/* The controls: each retired thing put back into a copy of the scan's input, the right check red and no other. */
const PLANTS = [
  ["nh1", (f) => ({ ...f, template: f.template + '\n<script src="' + SIBLING_FILE + '"></script>\n' })],
  ["nh2", (f) => ({ ...f, shell: f.shell + "\nconst SIBLING_TAGS = ['<script src=\"" + SIBLING_FILE + "\"></script>'];\n" })],
  ["nh3", (f) => ({ ...f, reset: f.reset + '\nconst OWNED = ["' + SIBLING_FILE + '"];\n' })],
  ["nh4", (f) => ({ ...f, modules: f.modules + '\nconst E_CATALOG_SCRIPT="' + SIBLING_FILE + '";\n' })],
  ["nh5", (f) => ({ ...f, template: f.template + "\n<!-- a catalog file named x placed beside it -->\n" })],
  ["nh6", (f) => ({ ...f, readme: f.readme + "\nThe single-file build that runs in a browser is unchanged.\n" })],
  ["nh7", (f) => ({ ...f, convert: f.convert + "\n// [--js <name.js>]\n" })],
  ["nh8", (f) => ({ ...f, gatesFor: f.gatesFor + '\nconst x = f === "' + SIBLING_FILE + '";\n' })],
  ["nh10", (f) => ({ ...f, modules: f.modules + '\nconst at=raw.indexOf("E_CATALOG");\n' })],
  ["nh11", (f) => ({ ...f, shell: f.shell + '\nconst filters = [{ extensions: ["ec", "js", "json"] }];\n' })],
  ["nh14", (f) => ({ ...f, modules: f.modules + "\nwindow.showOpenFilePicker({});\n" })],
  ["nh14", (f) => ({ ...f, modules: f.modules + "\nwindow.showSaveFilePicker({});\n" })],
  ["nh14", (f) => ({ ...f, modules: f.modules + "\nconst r=indexedDB.open(\"x\",1);\n" })],
  ["nh14", (f) => ({ ...f, modules: f.modules + "\na.download=name; a.href=URL.createObjectURL(blob);\n" })],
  ["nh14", (f) => ({ ...f, main: f.main + "\ncatalogOffer.eCheckWatchedFile(false);\n" })],
  ["nh14", (f) => ({ ...f, template: f.template + "\n<script>eWatchGet();</script>\n" })],
  ["nh14", (f) => ({ ...f, built: f.built + "\nconst k=nsGet(\"WatchSeen\");\n" })],
  ["nh15", (f) => ({ ...f, template: f.template + "\n<script>if(/reset/i.test(location.hash)){}</script>\n" })],
  ["nh15", (f) => ({ ...f, template: f.template + "\n<script>function storeUsable(){}</script>\n" })],
  ["nh15", (f) => ({ ...f, built: f.built + "\nunsaved:\"Etiuda cannot save its settings here.\"\n" })],
  ["nh15", (f) => ({ ...f, built: f.built + "\nunsaved:\"Etiuda nie może tu zapisywać ustawień.\"\n" })],
  ["nh12", (f) => ({ ...f, tree: f.tree.concat(DESK_SAMPLES.map((text, i) => ["tests/planted" + i + ".mjs", text])) })],
];
if (PLANTS_OFF) console.log("  NOT RUN nh9, the plant proofs (ETIUDA_PLANTS=off)");
else {
  const alone = PLANTS.map(([id, plant]) => [id, redOf(plant(now)).join()]);
  const wrong = alone.filter(([id, red]) => red !== id);
  check(wrong.length === 0, "nh9 control: putting each retired thing back turns its own check red and no other: "
    + alone.map(([id, red]) => id + "=>" + (red || "green")).join(" "));
}

{
  const alone = DESK_SAMPLES.map((text, i) => DESK_PATH.filter((re) => re.test(text)).length === 1 && DESK_PATH[i].test(text));
  check(alone.every(Boolean), "nh13 control: each pattern of nh12 finds its own sample and no other pattern does: " + alone.map((ok, i) => i + "=>" + (ok ? "own" : "NOT")).join(" "));
}

console.log("\n#counts checks=" + checks + " failures=" + failed);
process.exit(failed ? 1 : 0);
