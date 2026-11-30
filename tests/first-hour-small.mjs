/* TWO SMALL THINGS A FIRST HOUR AT THE DESK SHOWED, each driven on the real module it was seen on.
 *
 *   node tests/first-hour-small.mjs
 *   ETIUDA_PLANTS=off node tests/first-hour-small.mjs      (the plant proofs are skipped, NOT RUN)
 *   FIRST_HOUR_ONLY=<id> node tests/first-hour-small.mjs   (one check, which is how a plant's scratch copy runs)
 *
 * fh36 The empty desk has one starter category, key "gen", and its label is drawn in the interface's language: the
 *       Polish desk shows the word the desk already has for it, never "General". Once a catalog speaks, the
 *       catalog's own label is its own and is not translated by the engine.
 *
 * fh37 A conversation's tab is named with the customer's name as the reply's {PAX} writes it, "Jan" and not the "JAN"
 *       or "anna" the chat gave, and it is the same name the timeline's title carries. The real tabs module in bare node.
 *
 * Every check has a control that shows it can see the fault, and a plant (the deciding line put back as it was,
 * in a scratch copy of the tree) that turns it red. Exit code is the number of failed checks.
 *
 * NO CONTENT. Every catalog here is invented in the leg.
 */
process.removeAllListeners("warning");
process.on("warning", () => {});

import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";
import { plantsTree, dropPlantsTree } from "./plants-tree.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..");
const PLANTS_OFF = process.env.ETIUDA_PLANTS === "off";
const ONLY = process.env.FIRST_HOUR_ONLY || "";
const NO_VERDICT = 78;
const want = (id) => !ONLY || ONLY === id;

let asserted = 0, failed = 0, EXPECTED = 0;
const check = (ok, what, detail) => {
  asserted++;
  console.log((ok ? "  ok   " : "  FAIL ") + what + (!ok && detail !== undefined ? ": " + JSON.stringify(detail) : ""));
  if (!ok) failed++;
};

/* ---- fh36 ---------------------------------------------------------------------------------------------------------------------------- */
/* The real modules through node's own loader, no bundle and no DOM, the smallest set of globals that lets them load. */
const MODDIR = path.join(ROOT, "src", "modules");
const MOD = (n) => pathToFileURL(path.join(MODDIR, n)).href;
let modulesReady = false;
async function modules() {
  if (!modulesReady) {
    globalThis.window = globalThis.window || { innerWidth: 1280, innerHeight: 800 };
    globalThis.requestAnimationFrame = globalThis.requestAnimationFrame || ((fn) => setTimeout(fn, 0));
    globalThis.cancelAnimationFrame = globalThis.cancelAnimationFrame || ((id) => clearTimeout(id));
    /* THE SYSTEM'S LANGUAGE IS PINNED, because the interface follows it where nothing is stored and node answers with this machine's own. */
    Object.defineProperty(globalThis, "navigator", { configurable: true, value: { language: "en-US", languages: ["en-US"] } });
    modulesReady = true;
  }
  const [ST, CM, PK, CS, HK, CAT] = await Promise.all(["storage.js", "content-model.js", "pack.js", "cat-set.js", "hooks.js", "catalog.js"].map((n) => import(MOD(n))));
  return { ST, CM, PK, CS, HK, CAT };
}

async function fh36() {
  const { ST, CM, PK, CS, HK, CAT } = await modules();
  const hadHooks = Object.assign({}, HK.hooks), hadCats = Object.assign({}, CM.CATS), hadBase = Object.assign({}, PK.BASE_CATS), hadLangs = CM.CONTENT_LANGS.slice();
  HK.hooks.syncSampleMark = HK.hooks.syncSampleMark || (() => {});
  const labelIn = (ui, { catalog }) => {
    ST.lsSet("eUiLang", ui);
    CM.resetContent();                                     /* the empty desk, as every restart applies it before its catalog */
    Object.keys(PK.BASE_CATS).forEach((k) => { delete PK.BASE_CATS[k]; });
    Object.assign(PK.BASE_CATS, CM.CATS);
    if (catalog) CAT.eApplyCatalog({ categories: { gen: "General" }, langs: [{ code: "en" }, { code: "pl" }] });   /* a catalog speaks: the real path, and its categories are its own words */
    CS.applyCatsToGlobal();
    return { gen: CM.CATS.gen, keys: Object.keys(CM.CATS).join(","), base: PK.BASE_CATS.gen };
  };
  try {
    const pl = labelIn("pl", { catalog: false }), en = labelIn("en", { catalog: false });
    check(pl.gen === "Ogólne" && pl.keys === "gen" && pl.base === "General",
      "fh36 (pl) the empty desk's starter category reads \"Ogólne\", its key is still \"gen\" and its canonical name is still \"General\"", pl);
    check(en.gen === "General" && en.keys === "gen", "fh36 (en) the same desk in English reads \"General\"", en);
    /* CONTROL: a catalog's own category named "General" is the catalog's word, and the engine translates nothing a person wrote. */
    const own = labelIn("pl", { catalog: true });
    check(own.gen === "General", "fh36c CONTROL: with a catalog speaking, its own \"General\" stays as written in the Polish desk", own);
  } finally {
    ST.lsDel("eUiLang"); CM.setStarterDesk(true);
    Object.keys(CM.CATS).forEach((k) => { delete CM.CATS[k]; }); Object.assign(CM.CATS, hadCats);
    Object.keys(PK.BASE_CATS).forEach((k) => { delete PK.BASE_CATS[k]; }); Object.assign(PK.BASE_CATS, hadBase);
    CM.setContentLangs(hadLangs);
    Object.keys(HK.hooks).forEach((k) => { if (!(k in hadHooks)) delete HK.hooks[k]; });
  }
}

if (want("fh36")) { EXPECTED += 3; await fh36(); }

/* ---- fh37 ---------------------------------------------------------------------------------------------------------------------------- */
async function fh37() {
  await modules();
  const ST = await import(MOD("storage.js")), T = await import(MOD("tabs.js"));
  ST.lsSet("eUiLang", "en");
  try {
    const cases = [["JAN KOWALSKI", "Jan"], ["anna", "Anna"], ["  mary-jane   doe ", "Mary-Jane"], ["Jan", "Jan"]];
    const got = cases.map(([pasted]) => T.tabLabel({ pax: pasted }));
    check(got.every((g, i) => g === cases[i][1]),
      "fh37 a tab is named as the customer's name is written in a reply: " + cases.map((c, i) => JSON.stringify(c[0]) + " reads " + JSON.stringify(got[i])).join(", "),
      cases.map((c, i) => [c[0], got[i], c[1]]).filter((r, i) => got[i] !== cases[i][1]));
    check(T.tabLabel({ pax: "   " }) === "New chat" && T.tabLabel({ pax: "JAN", customName: "Mine" }) === "Mine" && T.tabLabel(null) === "New chat",
      "fh37c CONTROL: a blank name is still New chat and a name the person typed on the tab is still theirs, as written",
      [T.tabLabel({ pax: "   " }), T.tabLabel({ pax: "JAN", customName: "Mine" }), T.tabLabel(null)]);
  } finally { ST.lsDel("eUiLang"); }
}

if (want("fh37")) { EXPECTED += 2; await fh37(); }

/* ---- plants: the deciding line put back as it was, in a scratch copy, and the check named red -------------------------------------------- */
const PLANTS = [
  { name: "starter-label", leg: "fh36", rel: "src/modules/cat-set.js",
    line: "            || pack.catLabels[k] || BASE_CATS[k];" },
  { name: "tab-pax-form", leg: "fh37", rel: "src/modules/tabs.js",
    line: "function tabCustomerName(tb){ return tb ? String(tb.pax||\"\").trim().split(/\s+/)[0] : \"\"; }" },
];
if (ONLY) { /* one check, run by a plant's scratch copy */ }
else if (PLANTS_OFF) {
  PLANTS.forEach((p) => { console.log("  NOT RUN plant:" + p.name + " turns " + p.leg + " red (ETIUDA_PLANTS=off)"); asserted++; });
} else {
  let copy = null;
  try {
    copy = plantsTree(ROOT, "first-hour");
    const child = path.join(copy, "tests", "first-hour-small.mjs");
    for (const pl of PLANTS) {
      const file = path.join(copy, pl.rel), buf = fs.readFileSync(file), text = buf.toString("utf8");
      const nl = text.indexOf("\r\n") >= 0 ? "\r\n" : "\n", lines = text.split(nl), tag = "/* plant:" + pl.name + " */";
      const hits = lines.map((l, i) => (l.indexOf(tag) >= 0 ? i : -1)).filter((i) => i >= 0);
      if (hits.length !== 1) { check(false, "fhp plant " + pl.name + " is on " + hits.length + " lines of " + pl.rel + ", not one"); continue; }
      lines[hits[0]] = pl.line;
      let out = "", status = null;
      try {
        fs.writeFileSync(file, lines.join(nl));
        const r = spawnSync(process.execPath, [child], { cwd: copy, encoding: "utf8", timeout: 240000, maxBuffer: 1 << 26,
          env: Object.assign({}, process.env, { ETIUDA_PLANTS: "off", FIRST_HOUR_ONLY: pl.leg }) });
        out = String(r.stdout || "") + String(r.stderr || ""); status = r.status;
      } finally { fs.writeFileSync(file, buf); }
      const red = status !== 0 && status !== null && out.indexOf("FAIL " + pl.leg) >= 0;
      check(red, "fhp plant " + pl.name + " turns " + pl.leg + " red in a scratch copy: red=" + red + (red ? "" : " status=" + status + " tail=" + out.slice(-240).replace(/\s+/g, " ")));
    }
  } finally { if (copy) dropPlantsTree(copy, ROOT); }
}

const EXPECTED_ALL = EXPECTED + (ONLY ? 0 : PLANTS.length);
const complete = ONLY ? true : asserted >= EXPECTED_ALL;
console.log("\n#counts checks=" + asserted + " failed=" + failed + " expected=" + (ONLY ? asserted : EXPECTED_ALL));
console.log(complete && !failed ? "RESULT: ok " + asserted + " check(s)"
  : "RESULT: FAIL " + failed + " failed" + (complete ? "" : ", and only " + asserted + " of " + EXPECTED_ALL + " ran"));
process.exit(Math.min(63, failed + (complete ? 0 : 1)));
