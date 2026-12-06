/* The built-in model's pack and its export tool, without the weights.
 *
 *   node tests/model-pack.mjs
 *
 * The export tool refuses a file whose sha256 is wrong and writes no ONNX under the model's name (m2).
 * A missing model packs the desk without the AI row (m4), unless the pack is an installer, which refuses it unless
 * ETIUDA_PACK_WITHOUT_MODEL=1 (m11). A wrong model file fails the pack (m5).
 * Both installer licence files carry the model attribution, the modification statement and the
 * Apache Licence 2.0, and still close on the trademark (m6). Nothing here downloads a weight or opens a window.
 */
import { spawnSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import * as MODEL from "../tools/model.mjs";
import { shellText } from "./shell-code.cjs";
const { prepareEmbed, packsInstaller } = MODEL;

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const EXPORT = path.join(ROOT, "tools", "model-export", "export.py");
const PACK = path.join(ROOT, "tools", "model.mjs");
const WITHOUT = "the desk ships without the built-in model, so suggestions stay on words and the AI row is absent";
const ATTR = "EmbeddingGemma 2, Google DeepMind, Apache 2.0";
const POLICY = "https://ai.google.dev/gemma/prohibited_use_policy";
function noticeFaults(text, lang) {
  const faults = [];
  if (!text.includes(ATTR)) faults.push("attribution");
  const modified = lang === "pl" ? text.includes("kwantyzacja") : text.includes("quantisation");
  if (!modified || !text.includes("ONNX")) faults.push("modification");
  if (!text.includes("Apache License") || !text.includes("Version 2.0, January 2004")
      || !text.includes("END OF TERMS AND CONDITIONS")) faults.push("apache");
  if (text.includes(POLICY) || text.includes("Gemma Terms of Use") || text.includes("gemma_4_license")) faults.push("use-policy");
  return faults;
}

let checks = 0, failed = 0, skipped = 0;
function check(ok, what) {
  checks++;
  console.log((ok ? "  ok   " : "  FAIL ") + what);
  if (!ok) failed++;
}
/* A FIXTURE THE LEG NEEDS AND THE MACHINE LACKS IS NOT RUN, NEVER RED (the test architect's, 2026-11-15, on Claudius's
   ask): npm installs only this platform's native pair, so on a Windows desk the linux-x64 pair of onnxruntime-node is
   there only where someone put it. Absent, the checks that need it are named as not run with the reason; present, they
   run in full, and a pair present with the wrong bytes is a red as before. The release runner installs the pair. */
function notRun(what, why) {
  skipped++;
  console.log("  NOT RUN " + what + " (" + why + ")");
}
const EXPECTED = 28;
/* Where the pinned runtime is read from: the engine's own install, or MODEL_PACK_MODULES for the leg's own proof. */
const MODULES = process.env.MODEL_PACK_MODULES || path.join(ROOT, "node_modules");

const LAB = fs.mkdtempSync(path.join(os.tmpdir(), "etiuda-model-pack-"));
function py(args) {
  return spawnSync("python", [EXPORT].concat(args), {
    encoding: "utf8", timeout: 30000, cwd: ROOT, windowsHide: true,
  });
}
function pack(args) {
  return spawnSync(process.execPath, [PACK].concat(args), {
    encoding: "utf8", timeout: 30000, cwd: ROOT, windowsHide: true,
  });
}
function sha256(buf) { return crypto.createHash("sha256").update(buf).digest("hex"); }

const GOOD = Buffer.from("good");
const GOOD_HASH = sha256(GOOD);
function fixtureSource(body) {
  const dir = fs.mkdtempSync(path.join(LAB, "src-"));
  fs.writeFileSync(path.join(dir, "sample.bin"), body);
  const sources = path.join(dir, "sources.json");
  fs.writeFileSync(sources, JSON.stringify({
    files: [{ name: "sample.bin", size: body.length, sha256: GOOD_HASH }],
  }));
  return { dir, sources };
}

check(fs.existsSync(EXPORT), "m0 the export tool is there: tools/model-export/export.py");
const bare = fs.existsSync(EXPORT) ? py([]) : { status: 127, stderr: "no tool", stdout: "" };
check(bare.status === 2 && /usage/i.test(bare.stderr || ""),
  "m1 no arguments exit 2 and name the usage: exit " + bare.status + " " + JSON.stringify((bare.stderr || "").trim().slice(0, 160)));

const self = fs.existsSync(EXPORT) ? py(["--self-test"]) : { status: 127, stdout: "", stderr: "no tool" };
check(self.status === 0 && /self-test: ok/.test(self.stdout || ""),
  "m1b the tool's own fixture passes: exit " + self.status + " " + JSON.stringify((self.stdout || "").trim().slice(-200)));

const bad = fixtureSource(Buffer.from("baad"));
const outBad = path.join(LAB, "out-bad");
fs.mkdirSync(outBad);
const refused = fs.existsSync(EXPORT) ? py(["--export", bad.dir, "--out", outBad, "--sources", bad.sources]) : { status: 127, stderr: "no tool" };
const wroteOnnx = fs.existsSync(path.join(outBad, "model_q4.onnx"));
check(refused.status === 1 && /sha256/.test(refused.stderr || "") && !wroteOnnx,
  "m2 a file whose sha256 is wrong is refused and model_q4.onnx is not written: exit " + refused.status
  + " wrote=" + wroteOnnx + " " + JSON.stringify((refused.stderr || "").trim().slice(0, 220)));

const pinOut = path.join(LAB, "pin.json");
const pinRun = fs.existsSync(EXPORT) ? py(["--write-pin", pinOut]) : { status: 127, stderr: "no tool" };
let pin = null;
try { pin = JSON.parse(fs.readFileSync(pinOut, "utf8")); } catch { pin = null; }
const pinOk = pin && pin.status === "not-exported" && pin.quant === "q4" && pin.textOnly === true
  && pin.cosineProxy === 0.98 && pin.passGate === "taskFloor" && !("cosineMinimum" in pin) && Array.isArray(pin.files) && pin.files.length === 0
  && pin.parity && pin.parity.status === "not-run" && Array.isArray(pin.parity.messages) && pin.parity.messages.length >= 3
  && pin.source && pin.source.commit === "f9972ac22e696a105c482202646979e33e4b5a1e";
check(pinRun.status === 0 && pinOk,
  "m3 the pin file records quant q4, the task floor as its pass gate, the cosine 0.98 as a proxy only, and a parity that has not run: exit " + pinRun.status
  + " " + JSON.stringify(pin && { status: pin.status, quant: pin.quant, parity: pin.parity && pin.parity.status }));

/* THE COMMITTED PIN PASSES BY THE TASK FLOOR (Claude alpha, 05:42): its top five within one message of the published q4,
   on en and on pl; the cosines beside it are a proxy and gate nothing. */
let shipped0 = null;
try { shipped0 = JSON.parse(fs.readFileSync(path.join(ROOT, "tools", "model-export", "pin.json"), "utf8")); } catch { shipped0 = null; }
const par = shipped0 && shipped0.parity, within = l => par && par.candidate && par.published
  && Math.abs(par.candidate[l].hits - par.published[l].hits) <= 1 && par.candidate[l].of === par.published[l].of;
check(!!shipped0 && shipped0.status === "passed" && shipped0.passGate === "taskFloor" && par.status === "pass" && within("en") && within("pl")
  && !("cosineMinimum" in shipped0) && !("cosineMinimum" in par),
  "m3b the committed pin passes by the task floor: top five within one of the published q4 on en and on pl, the cosine a proxy only: "
  + JSON.stringify(par && { candidate: par.candidate, published: par.published && { en: par.published.en, pl: par.published.pl } }));

const destMissing = path.join(LAB, "dest-missing");
const missing = fs.existsSync(PACK) ? pack(["--dest", destMissing, "--model", path.join(LAB, "no-such-model")]) : { status: 127, stdout: "", stderr: "no packer" };
const shipped = fs.existsSync(path.join(destMissing, "model", "model_q4.onnx"));
check(missing.status === 0 && (missing.stdout || "").includes(WITHOUT) && !shipped,
  "m4 a missing model exits 0, says the desk ships without it, and packs no model file: exit " + missing.status
  + " shipped=" + shipped + " " + JSON.stringify((missing.stdout || "").trim().slice(0, 180)));

const modelDir = path.join(LAB, "wrong-model");
fs.mkdirSync(modelDir);
const bytes = Buffer.from("not-the-model");
fs.writeFileSync(path.join(modelDir, "model_q4.onnx"), bytes);
const pinFile = path.join(LAB, "shell-pin.json");
fs.writeFileSync(pinFile, JSON.stringify({ files: [
  { name: "model_q4.onnx", size: bytes.length, sha256: "a".repeat(64) },
]}));
const destWrong = path.join(LAB, "dest-wrong");
const wrong = fs.existsSync(PACK) ? pack(["--dest", destWrong, "--model", modelDir, "--pin", pinFile]) : { status: 127, stderr: "no packer" };
const accepted = fs.existsSync(path.join(destWrong, "model", "model_q4.onnx"));
check(wrong.status === 1 && /sha256|checksum/.test((wrong.stderr || "") + (wrong.stdout || "")) && !accepted,
  "m5 a model file with the wrong sha256 fails the pack and is not copied: exit " + wrong.status
  + " copied=" + accepted + " " + JSON.stringify(((wrong.stderr || "") + (wrong.stdout || "")).trim().slice(0, 220)));

const runtimeDir = path.join(LAB, "runtime");
const runtimeRel = path.join("onnxruntime-node", "package.json");
const runtimeBody = Buffer.from('{"name":"onnxruntime-node","version":"0.0.0"}\n');
fs.mkdirSync(path.join(runtimeDir, "onnxruntime-node"), { recursive: true });
fs.writeFileSync(path.join(runtimeDir, runtimeRel), runtimeBody);
const readyPin = path.join(LAB, "ready-pin.json");
fs.writeFileSync(readyPin, JSON.stringify({ files: [
  { name: "model_q4.onnx", size: GOOD.length, sha256: GOOD_HASH },
]}));
const readyModel = path.join(LAB, "ready-model");
fs.mkdirSync(readyModel);
fs.writeFileSync(path.join(readyModel, "model_q4.onnx"), GOOD);
const runtimePin = path.join(LAB, "runtime-pin.json");
fs.writeFileSync(runtimePin, JSON.stringify({ files: [
  { name: "onnxruntime-node/package.json", sha256: sha256(runtimeBody) },
]}));
const destReady = path.join(LAB, "dest-ready");
const ready = fs.existsSync(PACK) ? pack(["--dest", destReady, "--model", readyModel, "--pin", readyPin,
  "--runtime", runtimeDir, "--runtime-pin", runtimePin]) : { status: 127, stderr: "no packer" };
let copiedHash = "";
const copiedAt = path.join(destReady, "model", "model_q4.onnx");
if (fs.existsSync(copiedAt)) copiedHash = sha256(fs.readFileSync(copiedAt));
const runtimeCopied = fs.existsSync(path.join(destReady, "runtime", "node_modules", runtimeRel));
const noticeTree = path.join(ROOT, "shell", "embed", "third-party.txt");
const noticeAt = path.join(destReady, "model", "third-party.txt");
const noticeCopied = fs.existsSync(noticeTree) && fs.existsSync(noticeAt)
  && fs.readFileSync(noticeAt).equals(fs.readFileSync(noticeTree));
check(ready.status === 0 && copiedHash === GOOD_HASH && runtimeCopied && noticeCopied,
  "m5b a model that matches its pin is copied and checked again, with the runtime and the notice: exit " + ready.status
  + " hash=" + copiedHash.slice(0, 12) + " runtime=" + runtimeCopied + " notice=" + noticeCopied);

const disagreeModel = path.join(LAB, "disagree-model");
fs.mkdirSync(disagreeModel);
fs.writeFileSync(path.join(disagreeModel, "model_q4.onnx"), GOOD);
const shellPin = path.join(LAB, "disagree-shell.json");
const exportPin = path.join(LAB, "disagree-export.json");
fs.writeFileSync(shellPin, JSON.stringify({ files: [
  { name: "model_q4.onnx", size: GOOD.length, sha256: "b".repeat(64) },
]}));
fs.writeFileSync(exportPin, JSON.stringify({ status: "exported", files: [
  { name: "model_q4.onnx", size: GOOD.length, sha256: GOOD_HASH },
]}));
const destDisagree = path.join(LAB, "dest-disagree");
const disagree = fs.existsSync(PACK) ? pack(["--dest", destDisagree, "--model", disagreeModel, "--pin", shellPin,
  "--export-pin", exportPin]) : { status: 127, stderr: "no packer" };
check(disagree.status === 1 && /disagree/.test((disagree.stderr || "")),
  "m5c bytes that match the export pin and not the shell pin are refused: exit " + disagree.status
  + " " + JSON.stringify((disagree.stderr || "").trim().slice(0, 200)));

let missingNotice = "";
try {
  await prepareEmbed({
    dest: path.join(LAB, "dest-no-notice"),
    modelDir: readyModel,
    pin: JSON.parse(fs.readFileSync(readyPin, "utf8")),
    runtimeDir,
    runtimeFiles: JSON.parse(fs.readFileSync(runtimePin, "utf8")).files,
    noticeFile: path.join(LAB, "no-such-notice.txt"),
    log: () => {},
  });
} catch (error) { missingNotice = String((error && error.message) || error); }
const packedAnyway = fs.existsSync(path.join(LAB, "dest-no-notice", "model", "model_q4.onnx"));
check(/third-party notice is absent/.test(missingNotice) && !packedAnyway,
  "m5d a model with no third-party notice is refused and not copied: " + JSON.stringify(missingNotice.slice(0, 120))
  + " copied=" + packedAnyway);

/* AN INSTALLER IS NOT PACKED WITHOUT THE MODEL UNLESS THE PACK SAYS SO (m11): a pack that is an installer refuses a missing
   model naming the cure; the variable ships it without, saying so; a model present is packed whatever the variable says; a
   pack that is not an installer is as it was. The tool's own file is driven, never the real packager. */
const VAR = "ETIUDA_PACK_WITHOUT_MODEL";
const readyPinDoc = JSON.parse(fs.readFileSync(readyPin, "utf8"));
const runtimeDoc = JSON.parse(fs.readFileSync(runtimePin, "utf8")).files;
async function packAs(mod, dest, extra) {
  const said = [];
  try {
    const r = await mod.prepareEmbed(Object.assign({ dest, pin: readyPinDoc, log: line => said.push(line) }, extra));
    return { r, said, err: "" };
  } catch (error) { return { r: null, said, err: String((error && error.message) || error) }; }
}
const NONE = path.join(LAB, "no-such-model-11");
/* The refusal as a whole: it throws, names each cure, and leaves the folder as it was. */
async function refusalHolds(mod, tag) {
  const dest = path.join(LAB, "dest-11-" + tag);
  const got = await packAs(mod, dest, { modelDir: NONE, installer: true, env: {} });
  return /ETIUDA_PACK_MODEL/.test(got.err) && /embed-pack/.test(got.err) && got.err.includes(VAR + "=1")
    && !fs.existsSync(path.join(dest, "model")) && got.said.length === 0;
}
check(await refusalHolds({ prepareEmbed }, "a"),
  "m11a an installer pack with no model and no variable is refused, naming ETIUDA_PACK_MODEL, embed-pack and " + VAR + "=1, and writes nothing");
const optOut = await packAs({ prepareEmbed }, path.join(LAB, "dest-11-b"), { modelDir: NONE, installer: true, env: { [VAR]: "1" } });
check(optOut.r && optOut.r.included === false && optOut.said.length === 1 && optOut.said[0].includes(WITHOUT) && optOut.said[0].includes(VAR)
    && !fs.existsSync(path.join(LAB, "dest-11-b", "model")),
  "m11b an installer pack with " + VAR + "=1 packs without the model and says so, naming the variable: " + JSON.stringify(optOut.said[0] || optOut.err));
const withModel = await packAs({ prepareEmbed }, path.join(LAB, "dest-11-c"), { modelDir: readyModel, runtimeDir, runtimeFiles: runtimeDoc, installer: true, env: {} });
const withBoth = await packAs({ prepareEmbed }, path.join(LAB, "dest-11-c2"), { modelDir: readyModel, runtimeDir, runtimeFiles: runtimeDoc, installer: true, env: { [VAR]: "1" } });
const PACKED = /^the built-in model is packed, 1 model file\(s\) and 1 runtime file\(s\)$/;
check(withModel.r && withModel.r.included === true && PACKED.test(withModel.said[0] || "") && fs.existsSync(path.join(LAB, "dest-11-c", "model", "model_q4.onnx"))
    && withBoth.r && withBoth.r.included === true && PACKED.test(withBoth.said[0] || ""),
  "m11c an installer pack with the model present packs it and says the model is packed, with the variable set or not: " + JSON.stringify(withModel.said[0] || withModel.err));
const plain = await packAs({ prepareEmbed }, path.join(LAB, "dest-11-d"), { modelDir: NONE, env: {} });
check(plain.r && plain.r.included === false && plain.said.length === 1 && plain.said[0] === WITHOUT,
  "m11d a pack that is not an installer is as it was: a missing model is a success, said as before: " + JSON.stringify(plain.said[0] || plain.err));
const badInstaller = await packAs({ prepareEmbed }, path.join(LAB, "dest-11-e"), { modelDir, pin: JSON.parse(fs.readFileSync(pinFile, "utf8")), installer: true, env: { [VAR]: "1" } });
check(/checksum/.test(badInstaller.err) && !fs.existsSync(path.join(LAB, "dest-11-e", "model", "model_q4.onnx")),
  "m11e the variable ships a pack without the model, never a model that is wrong: " + JSON.stringify(badInstaller.err.slice(0, 120)));
const loose = [];
for (const value of ["0", "", "true", "yes"]) loose.push((await packAs({ prepareEmbed }, path.join(LAB, "dest-11-f"), { modelDir: NONE, installer: true, env: { [VAR]: value } })).err !== "");
check(loose.every(Boolean), "m11f only " + VAR + "=1 opts out: 0, empty, true and yes are each refused");
const targetsOf = (...names) => names.map(name => ({ name }));
const kinds = typeof packsInstaller === "function" ? [packsInstaller(targetsOf("nsis")), packsInstaller(targetsOf("deb", "AppImage")), packsInstaller(targetsOf("dir")),
  packsInstaller(targetsOf("dir", "nsis")), packsInstaller(undefined), packsInstaller([])] : [];
check(JSON.stringify(kinds) === "[true,true,false,true,true,true]",
  "m11g electron-builder's targets: nsis, deb and AppImage are installers, dir alone is not, and a build that names none is read as one: " + JSON.stringify(kinds));
/* THE PLANT: tools/model.mjs copied with its guard line lifted, and m11a's whole question put to it. */
const modelText = fs.readFileSync(PACK, "utf8");
const lifted = modelText.split("\n").map(l => l.includes("plant:model-guard") ? "/* plant:model-guard */" : l).join("\n");
if (lifted === modelText) check(false, "m11p tools/model.mjs carries plant:model-guard");
else if (process.env.ETIUDA_PLANTS === "off") notRun("m11p plant:model-guard lifted (ETIUDA_PLANTS=off)", "plants are switched off");
else {
  const planted = path.join(LAB, "plant", "tools");
  fs.mkdirSync(planted, { recursive: true });
  fs.writeFileSync(path.join(planted, "model.mjs"), lifted);
  const mod = await import(pathToFileURL(path.join(planted, "model.mjs")).href);
  check(!(await refusalHolds(mod, "p")), "m11p with plant:model-guard lifted an installer pack with no model and no variable goes through, so m11a turns red");
}

function licenceClosing(name) {
  const text = fs.readFileSync(path.join(ROOT, "shell", name), "utf8").replace(/^\uFEFF/, "");
  const paras = text.trim().split(/\n\s*\n/);
  return { text, last: paras[paras.length - 1], cr: text.includes("\r"), bom: fs.readFileSync(path.join(ROOT, "shell", name))[0] === 0xef };
}
const en = licenceClosing("license_en.txt");
const pl = licenceClosing("license_pl.txt");
const enFaults = noticeFaults(en.text, "en");
const plFaults = noticeFaults(pl.text, "pl");
check(enFaults.length === 0 && plFaults.length === 0
    && en.last === "Etiuda is a trademark of Maxim Gwiazda." && !en.cr && en.bom
    && pl.last === "Etiuda jest znakiem towarowym Maxima Gwiazdy." && !pl.cr && pl.bom,
  "m6 both licence files carry the attribution, the modification and the Apache text, and still close on the trademark: "
  + JSON.stringify({ en: enFaults, pl: plFaults }));
const withoutAttribution = en.text.replace(ATTR, "a built-in model");
const restored = en.text + "\n\n" + POLICY;
check(noticeFaults(withoutAttribution, "en").includes("attribution") && noticeFaults(restored, "en").includes("use-policy"),
  "m6p without the attribution, or with the use policy put back, the notice is refused");

const runtimeJson = path.join(ROOT, "tools", "model-runtime.json");
let runtimeList = null;
try { runtimeList = JSON.parse(fs.readFileSync(runtimeJson, "utf8")); } catch { runtimeList = null; }
function runtimeFor(platform) {
  if (!runtimeList || !Array.isArray(runtimeList.common) || !runtimeList.native) return [];
  const native = runtimeList.native[platform];
  return Array.isArray(native) ? runtimeList.common.concat(native) : [];
}
function runtimeFault(items) {
  for (const item of items) {
    const at = path.join(MODULES, ...item.name.split("/"));
    if (!fs.existsSync(at)) return item.name + " absent";
    const got = sha256(fs.readFileSync(at));
    if (got !== item.sha256) return item.name + " " + got.slice(0, 12);
  }
  return "";
}
const winListed = runtimeFor("win32");
const linListed = runtimeFor("linux");
const winFault = runtimeFault(winListed);
const linFault = runtimeFault(linListed);
const winNative = winListed.filter(item => item.name.includes("/win32/x64/"));
const linNative = linListed.filter(item => item.name.includes("/linux/x64/"));
const dropped = winListed.concat(linListed).some(item => /DirectML\.dll$|dxcompiler\.dll$/.test(item.name));
const winDirect = ["onnxruntime.dll", "onnxruntime_binding.node", "tokenizers.cjs"].every(part => winListed.some(item => item.name.endsWith(part)));
const linDirect = ["libonnxruntime.so.1", "onnxruntime_binding.node", "tokenizers.cjs"].every(part => linListed.some(item => item.name.endsWith(part)));
const crossed = winListed.some(item => item.name.includes("/linux/")) || linListed.some(item => item.name.includes("/win32/"));
/* The fixture: the linux-x64 pair wholly absent (both files). One of the two present is a broken install, and a red. */
const linPairAbsent = linNative.length === 2 && linNative.every(item => !fs.existsSync(path.join(MODULES, ...item.name.split("/"))));
const linFaultSeen = linPairAbsent ? runtimeFault(linListed.filter(item => !linNative.includes(item))) : linFault;
check(winListed.length >= 4 && linListed.length >= 4 && !winFault && !linFaultSeen && winDirect && linDirect
    && winNative.length === 2 && linNative.length === 2 && !dropped && !crossed,
  "m7 the pinned Windows and linux-x64 runtimes match node_modules, each with its own native pair and the shared tokenizer, without DirectML: "
  + "win32 " + winListed.length + " linux " + linListed.length
  + (winFault ? " win " + winFault : "") + (linFaultSeen ? " linux " + linFaultSeen : "")
  + (linPairAbsent ? " (the linux-x64 pair itself is not installed here, so its bytes are not judged: see m8)" : ""));

const destMissingLinux = path.join(LAB, "dest-missing-linux");
const missingLinux = fs.existsSync(PACK) ? pack(["--dest", destMissingLinux, "--model", path.join(LAB, "no-such-linux"), "--platform", "linux"]) : { status: 127, stdout: "", stderr: "no packer" };
const shippedLinux = fs.existsSync(path.join(destMissingLinux, "model", "model_q4.onnx"));
check(missingLinux.status === 0 && (missingLinux.stdout || "").includes(WITHOUT) && !shippedLinux,
  "m4b a missing model on a Linux pack exits 0, says the desk ships without it, and packs no model file: exit " + missingLinux.status
  + " shipped=" + shippedLinux + " " + JSON.stringify((missingLinux.stdout || "").trim().slice(0, 160)));

const destWrongLinux = path.join(LAB, "dest-wrong-linux");
const wrongLinux = fs.existsSync(PACK) ? pack(["--dest", destWrongLinux, "--model", modelDir, "--pin", pinFile, "--platform", "linux"]) : { status: 127, stderr: "no packer" };
const acceptedLinux = fs.existsSync(path.join(destWrongLinux, "model", "model_q4.onnx"));
check(wrongLinux.status === 1 && /sha256|checksum/.test((wrongLinux.stderr || "") + (wrongLinux.stdout || "")) && !acceptedLinux,
  "m5e a Linux pack refuses a model file whose sha256 is wrong and does not copy it, as the Windows pack does: exit " + wrongLinux.status
  + " copied=" + acceptedLinux + " " + JSON.stringify(((wrongLinux.stderr || "") + (wrongLinux.stdout || "")).trim().slice(0, 180)));

if (linPairAbsent) {
  notRun("m8 a Linux pack copies the model, the tokenizer runtime and the linux-x64 pair, and not the Windows binaries",
    "the linux-x64 pair of onnxruntime-node is not installed in " + MODULES + "; npm installs only this platform's pair, and the release runner proves m8");
} else {
  const destLinux = path.join(LAB, "dest-linux");
  let linuxLine = "";
  try {
    const packed = await prepareEmbed({
      dest: destLinux,
      modelDir: readyModel,
      pin: JSON.parse(fs.readFileSync(readyPin, "utf8")),
      platform: "linux",
      runtimeDir: MODULES,
      log: () => {},
    });
    linuxLine = packed.included ? "included" : "absent";
  } catch (error) { linuxLine = String((error && error.message) || error); }
  const soAt = path.join(destLinux, "runtime", "node_modules", "onnxruntime-node", "bin", "napi-v6", "linux", "x64", "libonnxruntime.so.1");
  const bindAt = path.join(destLinux, "runtime", "node_modules", "onnxruntime-node", "bin", "napi-v6", "linux", "x64", "onnxruntime_binding.node");
  const dllAt = path.join(destLinux, "runtime", "node_modules", "onnxruntime-node", "bin", "napi-v6", "win32", "x64", "onnxruntime.dll");
  const tokAt = path.join(destLinux, "runtime", "node_modules", "@huggingface", "tokenizers", "dist", "tokenizers.cjs");
  const modelAt = path.join(destLinux, "model", "model_q4.onnx");
  let soHash = "";
  if (fs.existsSync(soAt)) soHash = sha256(fs.readFileSync(soAt));
  const soPinned = linNative.find(item => item.name.endsWith("libonnxruntime.so.1"));
  check(linuxLine === "included" && fs.existsSync(modelAt) && fs.existsSync(bindAt) && fs.existsSync(tokAt) && !fs.existsSync(dllAt)
      && !!soPinned && soHash === soPinned.sha256,
    "m8 a Linux pack copies the model, the tokenizer runtime and the linux-x64 pair, and not the Windows binaries: " + linuxLine
    + " so=" + soHash.slice(0, 12));
}

const shellMain = shellText(ROOT);
const aiState = shellMain.indexOf('ipcMain.on("etiuda:ai-state"');
const aiBody = aiState < 0 ? "" : shellMain.slice(aiState, aiState + 280);
const readsEmbed = /const base = INSTALLED \? path\.join\(String\(process\.resourcesPath \|\| ""\), "embed"\) : "";/.test(shellMain);
check(readsEmbed && /model: !!\(embedSuggest && embedSuggest\.installed\(\)\)/.test(aiBody) && !/win32/.test(aiBody),
  "m10 an installed desk reads resources/embed on every platform, and the Settings switch follows whether that model is there");

const judgeDir = path.join(LAB, "pin-mismatch");
fs.mkdirSync(judgeDir);
fs.writeFileSync(path.join(judgeDir, "model_q4.onnx"), Buffer.from("nope"));
fs.writeFileSync(path.join(judgeDir, "model_q4.onnx_data"), Buffer.from("nope"));
const judged = fs.existsSync(EXPORT) ? py(["--pin-match", "--out", judgeDir]) : { status: 127, stderr: "no tool" };
check(judged.status === 1 && /model_q4\.onnx/.test(judged.stderr || "") && /sha256|bytes|absent/.test(judged.stderr || ""),
  "m2b export.py --pin-match refuses written bytes that are not the shell pin: exit " + judged.status
  + " " + JSON.stringify((judged.stderr || "").trim().slice(0, 200)));

const MAKE = path.join(ROOT, "tools", "model-export", "make.py");
const makeSelf = fs.existsSync(MAKE) ? spawnSync("python", [MAKE, "--self-test"], {
  encoding: "utf8", timeout: 30000, cwd: ROOT, windowsHide: true,
}) : { status: 127, stdout: "", stderr: "no make" };
const makeOut = (makeSelf.stdout || "") + (makeSelf.stderr || "");
check(fs.existsSync(MAKE) && makeSelf.status === 0 && /sha256 refused/.test(makeOut) && /pin refused/.test(makeOut) && /resume ok/.test(makeOut),
  "m9 make.py refuses a source file whose sha256 is wrong and a written model that misses the pin, and resumes a partial fetch: exit "
  + makeSelf.status + " " + JSON.stringify(makeOut.trim().slice(-240)));

try { fs.rmSync(LAB, { recursive: true, force: true }); } catch { /* the lab is under tmp */ }
console.log("#counts checks=" + checks + " skipped=" + skipped + " failed=" + failed + " expected=" + EXPECTED);
if (checks + skipped !== EXPECTED) {
  console.error("SUITE DID NOT COMPLETE: " + (checks + skipped) + " of " + EXPECTED + " checks ran");
  process.exit(78);
}
process.exit(Math.min(failed, 63));
