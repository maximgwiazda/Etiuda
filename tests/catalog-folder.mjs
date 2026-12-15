/* The person's own catalog folder: a catalog opened from anywhere else is copied into it, Export opens there, and a catalog of
 * the person's own can be deleted to the Recycle Bin. shell/main.js runs in bare node under a stubbed electron, its documents
 * and user-data folders in the system's temp, every catalog invented here.
 *
 *   node tools/gate-run.mjs file tests/catalog-folder.mjs
 *
 *   g1 the first run makes Documents/Etiuda/catalogs, puts the shipped sample in it, and the desk names it as its catalog folder
 *   g2 the desk's own files go to Documents/Etiuda/desks, beside catalogs/ and never in it
 *   g3 a folder chosen in Settings keeps its catalogs and its desks/ together, as before
 *   f1 a catalog picked from elsewhere is copied into the folder once the page takes it, never before
 *   f2 the same bytes picked and taken again are not copied a second time
 *   f3 another file of the same name takes the next number, and the first copy is left as it was
 *   f4 a catalog double-clicked elsewhere is copied too once taken, and the shell reads the copy from then on
 *   f8 a catalog double-clicked and never taken copies nothing
 *   f9 a file changed between the offer and the take is not copied: the copy is of the catalog taken or nothing
 *   f10 an offer declined is forgotten: the same catalog taken later, by some other route, copies nothing
 *   f7 a desk's file under desks/, beside the default's catalogs/, opened by a double click, is read where it is and not copied
 *   f5 once ejected, the copy is still in the Library's listing
 *   f6 Export's dialog opens in the catalog folder, and in the folder somebody chose where they chose one
 *   s1 Show in folder and Copy the path reach the shell for a file of the folder, the path kept in the shell; a missing file is
 *      refused and nothing is shown or copied
 *   d8 the yes names the deleted catalog's id, so the page lets go of the body it keeps of it; an envelope this desk cannot open
 *      names none
 *   d1 the listing marks the person's own files as theirs, a sealed one and one a pinned lead signed included; not the shipped
 *      sample, nor a catalog the team file lists
 *   d2 Delete hands the file to the Recycle Bin and the listing no longer holds it; the desk's own changes stay
 *   d3 the catalog in use is refused unless the page lets it go; then the file goes first and the catalog is put down after
 *   d5 where the Recycle Bin refuses the file, the catalog in use stays in use and the file stays where it was
 *   d4 the shipped sample, a catalog the team file lists and a name outside the folder are refused, and nothing reaches the bin
 *   d7 a sealed catalog in the person's own folder goes to the Recycle Bin like any other
 */
process.removeAllListeners("warning");
process.on("warning", () => {});
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { shellText, shellMain, shellRequire } from "./shell-code.cjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const nodeRequire = createRequire(import.meta.url);
nodeRequire("./reg-stand.cjs").regStand(nodeRequire("node:child_process"));
const EXPECTED = 21;

let asserted = 0, failed = 0;
function check(ok, line, detail) {
  asserted++;
  if (ok) console.log("  ok   " + line);
  else { failed++; console.log("  FAIL " + line + (detail === undefined ? "" : ": " + JSON.stringify(detail))); }
}
const tick = ms => new Promise(r => setTimeout(r, ms || 0));

const BASE = fs.mkdtempSync(path.join(os.tmpdir(), "etiuda-catfolder-"));
const UD = path.join(BASE, "user-data"), DOCS = path.join(BASE, "documents"), ROOT_DIR = path.join(DOCS, "Etiuda"), FOLDER = path.join(ROOT_DIR, "catalogs");
const ELSEWHERE = path.join(BASE, "elsewhere"), OTHER = path.join(BASE, "other-place"), CHOSEN = path.join(BASE, "chosen");
const BIN = path.join(BASE, "recycle-bin");
[UD, ELSEWHERE, OTHER, CHOSEN, BIN].forEach(d => fs.mkdirSync(d, { recursive: true }));

/* ---- electron, as small as main.js needs; the dialogs and the Recycle Bin are this file's ---------------------------- */
const said = [];
const quiet = { log: s => said.push(String(s)), error: s => said.push("ERR " + String(s)), warn: () => {} };
const noop = () => {};
const inert = new Proxy(function () {}, { get: () => inert, set: () => true, apply: () => undefined });
const safeStorage = {
  isEncryptionAvailable: () => true,
  encryptString: s => Buffer.from(Buffer.from(String(s), "utf8").map(b => b ^ 0x5a)),
  decryptString: b => Buffer.from(Buffer.from(b).map(x => x ^ 0x5a)).toString("utf8"),
};
const dialogSaw = [], trashed = [], shown = [], copied = [];
let pickAnswer = null, binRefuses = false, inUseNow = null;
const dialog = {
  showOpenDialog: async opts => { dialogSaw.push(opts); return pickAnswer ? { canceled: false, filePaths: [pickAnswer] } : { canceled: true, filePaths: [] }; },
  showSaveDialog: async opts => { dialogSaw.push(opts); return { canceled: true }; },
};
const shell = {
  trashItem: async file => {
    if (binRefuses) throw new Error("the bin refused it");
    trashed.push({ file: file, inUse: inUseNow ? inUseNow() : null });
    fs.renameSync(file, path.join(BIN, trashed.length + "-" + path.basename(file)));
  },
  openPath: async () => "",
  showItemInFolder: file => { shown.push(file); },
};
const clipboard = { writeText: text => { copied.push(String(text)); }, readText: () => copied[copied.length - 1] || "" };
function boot() {
  const on = {}, handle = {}, test = {}, sent = [];
  const electron = {
    app: { getPath: n => (n === "documents" ? DOCS : UD), setPath: noop, requestSingleInstanceLock: () => false, quit: noop, on: noop,
           getVersion: () => "0.0.0", whenReady: () => new Promise(noop), commandLine: { appendSwitch: noop } },
    ipcMain: { on: (ch, fn) => { on[ch] = fn; }, handle: (ch, fn) => { handle[ch] = fn; } },
    BrowserWindow: inert, Menu: inert, dialog: dialog, net: inert, protocol: inert, session: inert,
    screen: inert, shell: shell, clipboard: clipboard, systemPreferences: inert, nativeTheme: { themeSource: "system" }, safeStorage: safeStorage,
  };
  process.env.XDG_CURRENT_DESKTOP = "GNOME";
  const base = shellText(ROOT);
  new Function("require", "__dirname", "__filename", "module", "exports", "console", "__test",
    shellMain(base)
    + "\n__test.offerFile = (file) => offerFile(__test.win, file);"
    + " __test.signedSha = text => signedSha(catalogDocIn(text));"
    + " __test.inUse = () => loadedText !== \"\";"
    + " __test.ensure = () => ensureCatalogFolder();"
    + " __test.folder = () => catalogFolder();"
    + " __test.setFolder = v => { if (deskKeys === undefined) deskKeys = readDesk(); deskKeys[CATALOG_FOLDER_KEY] = v; };")(
    shellRequire(n => (n === "electron" ? electron : nodeRequire(n)), path.join(ROOT, "shell"), base, { console: quiet }),
    path.join(ROOT, "shell"), path.join(ROOT, "shell", "main.js"),
    { exports: {} }, {}, quiet, test);
  test.win = { isDestroyed: () => false, webContents: { send: (ch, ...a) => sent.push([ch].concat(a)) } };
  const ev = { sender: { id: 1, once: noop }, senderFrame: { parent: null, url: "file:///C:/lab/engine/etiuda.html" } };
  return {
    test, sent,
    read: () => { const e = Object.assign({}, ev); on["etiuda:catalog"](e); return e.returnValue; },
    send: (ch, ...a) => { const e = Object.assign({}, ev); on[ch](e, ...a); return e.returnValue; },
    ask: (ch, ...a) => (handle[ch] ? Promise.resolve(handle[ch](ev, ...a)) : Promise.resolve(undefined)),
  };
}

function catalog(id, rev, word, extra) {
  return JSON.stringify(Object.assign({
    format: 2, kind: "etiuda-catalog", id: id, rev: rev, date: "2026-10-0" + Math.min(rev, 9),
    langs: [{ code: "en", label: "EN" }], tags: [{ id: "t-op", kind: "shelf", label: { en: "Openers" } }],
    cards: ["a", "b"].map(x => ({ id: "c-" + x, shelf: "t-op", bodyShape: "plain", title: { en: word + " " + x }, body: { en: "Body " + x + "." } }))
  }, extra || {}), null, 1) + "\n";
}
const listing = dir => { try { return fs.readdirSync(dir).filter(n => /\.ec$/i.test(n)).sort(); } catch { return []; } };

try {
  const A = boot();
  A.test.ensure();
  const given = listing(FOLDER), shipped = listing(path.join(ROOT, "shell"));
  check(A.test.folder() === FOLDER && shipped.length > 0 && JSON.stringify(given) === JSON.stringify(shipped) && listing(ROOT_DIR).length === 0,
    "g1 the first run makes Documents/Etiuda/catalogs, puts the shipped sample in it, and names it as the catalog folder",
    { folder: A.test.folder(), given, shipped, root: listing(ROOT_DIR) });
  given.forEach(n => fs.unlinkSync(path.join(FOLDER, n)));

  /* ---- copied in ---------------------------------------------------------------------------------------------------- */
  const SHOP = path.join(ELSEWHERE, "shop.ec"), shopText = catalog("shop", 1, "Hello");
  fs.writeFileSync(SHOP, shopText);
  pickAnswer = SHOP;
  /* The page takes what it was handed, as a load does: the pin and the text. */
  const take = text => A.send("etiuda:catalog-taken", A.test.signedSha(text), text);
  const p1 = await A.ask("etiuda:pick-catalog-file", "Load", "Etiuda catalog");
  const beforeTake = listing(FOLDER).join();
  take(shopText);
  check(beforeTake === "" && listing(FOLDER).join() === "shop.ec" && fs.readFileSync(path.join(FOLDER, "shop.ec"), "utf8") === shopText
    && fs.existsSync(SHOP) && !!p1 && p1.name === "shop.ec" && p1.text.length > 0,
    "f1 a catalog picked from elsewhere is copied into the folder once taken, byte for byte, the original left where it was", { before: beforeTake, folder: listing(FOLDER), name: p1 && p1.name });

  const sameElsewhere = path.join(OTHER, "shop-again.ec");
  fs.writeFileSync(sameElsewhere, shopText);
  pickAnswer = sameElsewhere;
  const p2 = await A.ask("etiuda:pick-catalog-file", "Load", "Etiuda catalog");
  take(shopText);
  check(listing(FOLDER).join() === "shop.ec" && !!p2 && p2.name === "shop-again.ec",
    "f2 the same bytes picked again, under the same name or another, are not copied a second time", { folder: listing(FOLDER), name: p2 && p2.name });

  const SHOP2 = path.join(OTHER, "shop.ec"), shop2Text = catalog("shop-two", 1, "Other");
  fs.writeFileSync(SHOP2, shop2Text);
  pickAnswer = SHOP2;
  const p3 = await A.ask("etiuda:pick-catalog-file", "Load", "Etiuda catalog");
  take(shop2Text);
  check(listing(FOLDER).join() === "shop (2).ec,shop.ec" && fs.readFileSync(path.join(FOLDER, "shop.ec"), "utf8") === shopText
    && fs.readFileSync(path.join(FOLDER, "shop (2).ec"), "utf8") === shop2Text && !!p3 && p3.name === "shop.ec",
    "f3 another file of the same name takes the next number, and the first copy keeps its bytes", { folder: listing(FOLDER), name: p3 && p3.name });
  pickAnswer = null;

  const DESKTOP = path.join(ELSEWHERE, "lamps.ec"), lampsText = catalog("lamps", 1, "Lamps");
  fs.writeFileSync(DESKTOP, lampsText);
  A.test.offerFile(DESKTOP);
  const offered = A.sent.filter(m => m[0] === "etiuda:catalog-file").pop() || [];
  check(listing(FOLDER).indexOf("lamps.ec") < 0 && offered[2] === "lamps.ec" && path.resolve(String(offered[3] || "")) === path.resolve(ELSEWHERE),
    "f8 a catalog double-clicked elsewhere and not yet taken is offered where it is, and nothing is copied", { folder: listing(FOLDER), offered: offered.slice(2, 4) });

  const DESK_FILE = path.join(ROOT_DIR, "desks", "k-0123456789abcdef", "colleague.ec");
  fs.mkdirSync(path.dirname(DESK_FILE), { recursive: true });
  fs.writeFileSync(DESK_FILE, catalog("colleague", 1, "Colleague"));
  const before7 = listing(FOLDER).join();
  A.test.offerFile(DESK_FILE);
  const offered7 = A.sent.filter(m => m[0] === "etiuda:catalog-file").pop() || [];
  check(listing(FOLDER).join() === before7 && path.resolve(String(offered7[3] || "")) === path.resolve(path.dirname(DESK_FILE)),
    "f7 a desk's file under desks/, opened by a double click, is read where it is and not copied into catalogs/", { folder: listing(FOLDER), offered: offered7.slice(2, 4) });

  /* The page takes it, as a load does, then ejects it. */
  const lampsPin = A.test.signedSha(lampsText);
  A.send("etiuda:catalog-taken", lampsPin, offered[1]);
  check(listing(FOLDER).indexOf("lamps.ec") > -1 && fs.readFileSync(path.join(FOLDER, "lamps.ec"), "utf8") === lampsText,
    "f4 a catalog double-clicked elsewhere is copied in once the page takes it, byte for byte", { folder: listing(FOLDER) });
  A.send("etiuda:catalog-eject");
  const afterEject = (await A.ask("etiuda:catalog-files")) || [];
  check(afterEject.some(r => r.name === "lamps.ec") && afterEject.some(r => r.name === "shop.ec"),
    "f5 once ejected, the copy is still in the Library's listing", afterEject.map(r => r.name));

  /* ---- the take is of what was offered ---- */
  const MOVED = path.join(ELSEWHERE, "moved.ec"), movedA = catalog("moved", 1, "First"), movedB = catalog("moved", 2, "Second");
  fs.writeFileSync(MOVED, movedA);
  A.test.offerFile(MOVED);
  fs.writeFileSync(MOVED, movedB);
  take(movedA);
  check(listing(FOLDER).indexOf("moved.ec") < 0,
    "f9 a file rewritten between the offer and the take is not copied, the bytes on disk being another catalog than the one taken", { folder: listing(FOLDER) });

  const LEFT = path.join(ELSEWHERE, "left.ec"), leftText = catalog("left", 1, "Left");
  fs.writeFileSync(LEFT, leftText);
  A.test.offerFile(LEFT);
  A.send("etiuda:catalog-declined", A.test.signedSha(leftText));
  take(leftText);
  check(listing(FOLDER).indexOf("left.ec") < 0,
    "f10 an offer declined is forgotten, so the same catalog taken afterwards copies nothing", { folder: listing(FOLDER) });

  dialogSaw.length = 0;
  await A.ask("etiuda:choose-catalog-save", "Export", "shop.ec", "Etiuda catalog");
  const toDefault = dialogSaw[0] && dialogSaw[0].defaultPath;
  const B = boot();
  B.test.setFolder(CHOSEN);
  dialogSaw.length = 0;
  await B.ask("etiuda:choose-catalog-save", "Export", "shop.ec", "Etiuda catalog");
  const toChosen = dialogSaw[0] && dialogSaw[0].defaultPath;
  check(toDefault === path.join(FOLDER, "shop.ec") && toChosen === path.join(CHOSEN, "shop.ec"),
    "f6 Export's dialog opens in the catalog folder, and in the folder somebody chose where they chose one", { toDefault, toChosen });

  /* ---- shown and copied ---- */
  const showIt = await A.ask("etiuda:catalog-file-act", "shop.ec", "show");
  const copyIt = await A.ask("etiuda:catalog-file-act", "shop.ec", "copy");
  const missing = await A.ask("etiuda:catalog-file-act", "nothing-here.ec", "show");
  check(!!showIt && showIt.ok === true && !!copyIt && copyIt.ok === true && JSON.stringify(shown) === JSON.stringify([path.join(FOLDER, "shop.ec")])
    && JSON.stringify(copied) === JSON.stringify([path.join(FOLDER, "shop.ec")]) && !!missing && missing.ok === false && missing.reason === "gone",
    "s1 Show in folder and Copy the path reach the shell for a file of the folder; a missing file is refused, nothing shown or copied", { showIt, copyIt, missing, shown, copied });

  /* ---- deleted -------------------------------------------------------------------------------------------------------- */
  const C = boot();
  const sealed = JSON.stringify({ kind: "etiuda-sealed", v: 1, team: "t-0123456789abcdef", epoch: 1, nonce: "00", box: "00" }) + "\n";
  fs.writeFileSync(path.join(FOLDER, "sealed.ec"), sealed);
  const rows = (await C.ask("etiuda:catalog-files")) || [];
  const own = n => (rows.find(r => r.name === n) || {}).own;
  const sample = rows.find(r => r.builtIn);
  check(own("shop.ec") === true && own("lamps.ec") === true && own("sealed.ec") === true && !!sample && sample.own === false,
    "d1 the listing marks the person's own files as theirs, a sealed one copied in included, and not the shipped sample",
    rows.map(r => [r.name, r.own, r.builtIn]));

  const me = await C.ask("etiuda:branch-identity", true);
  const mineFile = me ? path.join(ROOT_DIR, "desks", me.id, "shop-0a0b0c0d.ec") : "";
  const ownText = catalog(me ? me.id + "-0a0b0c0d" : "x", 1, "Mine", { desk: me ? { id: me.id, key: me.key, box: me.box, name: "Ala K." } : {} });
  const wrote = await C.ask("etiuda:branch-write", "shop-0a0b0c0d", ownText);
  const mineWas = mineFile && fs.existsSync(mineFile) ? fs.readFileSync(mineFile, "utf8") : "";
  const d2 = await C.ask("etiuda:catalog-delete", "shop.ec");
  const rows2 = (await C.ask("etiuda:catalog-files")) || [];
  check(!!d2 && d2.ok === true && trashed.length === 1 && trashed[0].file === path.join(FOLDER, "shop.ec") && !fs.existsSync(path.join(FOLDER, "shop.ec"))
    && !rows2.some(r => r.name === "shop.ec") && !!wrote && wrote.ok === true && !!mineWas && fs.readFileSync(mineFile, "utf8") === mineWas,
    "d2 Delete hands the file to the Recycle Bin, the listing no longer holds it, and the desk's own changes stay",
    { d2, trashed, wrote, listed: rows2.map(r => r.name), mine: !!mineFile && fs.existsSync(mineFile) });
  check(!!mineWas && !fs.existsSync(path.join(FOLDER, "desks")),
    "g2 the desk's own files go to Documents/Etiuda/desks, beside catalogs/ and never in it", { mine: mineFile, inCatalogs: fs.existsSync(path.join(FOLDER, "desks")) });

  const PRESENT = path.join(FOLDER, "lamps.ec");
  inUseNow = C.test.inUse;
  C.read();
  C.send("etiuda:catalog-taken", lampsPin, lampsText);
  const wasInUse = C.test.inUse();
  binRefuses = true;
  const binSaidNo = await C.ask("etiuda:catalog-delete", "lamps.ec", true);
  binRefuses = false;
  check(wasInUse && !!binSaidNo && binSaidNo.ok === false && binSaidNo.reason === "failed" && C.test.inUse() && fs.existsSync(PRESENT) && trashed.length === 1,
    "d5 where the Recycle Bin refuses the file, the catalog in use stays in use and the file stays where it was", { wasInUse, binSaidNo, inUse: C.test.inUse() });
  const refusedInUse = await C.ask("etiuda:catalog-delete", "lamps.ec");
  const stillThere = fs.existsSync(PRESENT), binBefore = trashed.length;
  const letGo = await C.ask("etiuda:catalog-delete", "lamps.ec", true);
  const last = trashed[trashed.length - 1] || {};
  check(!!refusedInUse && refusedInUse.ok === false && refusedInUse.reason === "in-use" && stillThere && binBefore === 1
    && !!letGo && letGo.ok === true && !fs.existsSync(PRESENT) && trashed.length === 2 && last.inUse === true && !C.test.inUse(),
    "d3 the catalog in use is refused unless the page lets it go; then the file goes first and the catalog is put down after",
    { refusedInUse, letGo, inUseAtTrash: last.inUse, inUseAfter: C.test.inUse() });

  const builtIn = await C.ask("etiuda:catalog-delete", sample ? sample.name : "sample-catalog.ec");
  const outside = await C.ask("etiuda:catalog-delete", "..\\shop.ec");
  check(!!builtIn && builtIn.ok === false && builtIn.reason === "built-in" && !!outside && outside.ok === false && trashed.length === 2,
    "d4 the shipped sample and a name outside the folder are refused, and nothing reaches the Recycle Bin", { builtIn, outside, trashed: trashed.length });
  const sealedGone = await C.ask("etiuda:catalog-delete", "sealed.ec");
  check(!!sealedGone && sealedGone.ok === true && !fs.existsSync(path.join(FOLDER, "sealed.ec")),
    "d7 a sealed catalog in the person's own folder goes to the Recycle Bin like any other", sealedGone);
  check(!!d2 && d2.id === "shop" && !!sealedGone && sealedGone.id === "",
    "d8 the yes names the deleted catalog's id for the page to let go of what it keeps, and an envelope this desk cannot open names none", { d2, sealedGone });

  /* A folder chosen in Settings: its desks/ inside it, as before. */
  const D = boot();
  D.test.setFolder(CHOSEN);
  fs.writeFileSync(path.join(CHOSEN, "ours.ec"), catalog("ours", 1, "Ours"));
  const meD = await D.ask("etiuda:branch-identity", true);
  const wroteD = await D.ask("etiuda:branch-write", "ours-0a0b0c0d", catalog(meD ? meD.id + "-0a0b0c0d" : "x", 1, "Ours mine",
    { desk: meD ? { id: meD.id, key: meD.key, box: meD.box, name: "Ala K." } : {} }));
  check(!!wroteD && wroteD.ok === true && !!meD && fs.existsSync(path.join(CHOSEN, "desks", meD.id, "ours-0a0b0c0d.ec")),
    "g3 a folder chosen in Settings keeps its catalogs and its desks/ together, as before", wroteD);
} catch (e) {
  check(false, "run crashed: " + e.message, String(e.stack || "").split("\n").slice(0, 4));
} finally {
  await tick(20);
  try { fs.rmSync(BASE, { recursive: true, force: true }); } catch { /* the temp folder goes with the system's own sweep */ }
}

const complete = asserted >= EXPECTED;
if (!complete) console.log("  FAIL only " + asserted + " of " + EXPECTED + " legs ran");
console.log("#counts legs=" + asserted + " expected=" + EXPECTED);
console.log(asserted + " legs, " + failed + " failed");
process.exit(Math.min(63, failed + (complete ? 0 : 1)));
