/* PRIVACY SENDS: what the licence's privacy clause promises, held against what leaves the computer or sits at the relay.
 * node tests/privacy-sends.mjs
 * Three legs, each with a green control beside it: the relay's stored values after a seated hello (P2), the text the personal store
 * writes to the person's own cloud folder (P3), and what the AI connection test sends while AI use is off (P4). A leg is red exactly
 * where the product breaks the clause. No window, no network, no product file is written. */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import { createRequire } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";
import { shellText, fileOf } from "./shell-code.cjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const require = createRequire(import.meta.url);
let asserted = 0, failed = 0;
function check(ok, line) {
  asserted++;
  if (ok) console.log("  ok   " + line);
  else { failed++; console.log("  FAIL " + line); }
}
const DAY = 24 * 3600 * 1000;
const T0 = Date.UTC(2026, 10, 16, 9);
const hex = n => crypto.randomBytes(n).toString("hex");
const sha = s => crypto.createHash("sha256").update(s).digest("hex");
const SPKI = Buffer.from("302a300506032b6570032100", "hex");
function keyPair(branch) {
  const p = crypto.generateKeyPairSync("ed25519");
  const pub = p.publicKey.export({ type: "spki", format: "der" }).subarray(SPKI.length).toString("hex");
  return { keyId: branch ? "k-" + sha(Buffer.from(pub, "hex")).slice(0, 16) : pub, pub, privateKey: p.privateKey };
}
const signHex = (key, bytes) => crypto.sign(null, bytes, key.privateKey).toString("hex");

/* A declaration cut out of shell/main.js by its first words, as tests/desk-own-ai.mjs cuts them. */
function sliceDecl(src, marker) {
  src = fileOf(src, marker);
  const at = src.indexOf(marker);
  if (at < 0) throw new Error("no " + JSON.stringify(marker) + " in shell/main.js");
  const isFn = marker.startsWith("function");
  let par = 0, brk = 0, brc = 0, sawBrace = false;
  for (let i = at; i < src.length; i++) {
    const ch = src[i];
    if (ch === "(") par++; else if (ch === ")") par--;
    else if (ch === "[") brk++; else if (ch === "]") brk--;
    else if (ch === "{") { brc++; sawBrace = true; }
    else if (ch === "}") { brc--; if (isFn && sawBrace && !par && !brk && !brc) return src.slice(at, i + 1); }
    else if (ch === ";" && !par && !brk && !brc && !isFn) return src.slice(at, i + 1);
  }
  throw new Error("an unterminated declaration: " + marker);
}

/* ---- P2: the relay's stored values after a seated hello ---- */
async function relayLeg() {
  const C = require(path.join(ROOT, "relay", "core.cjs"));
  const S = require(path.join(ROOT, "relay", "test", "stand-ins.cjs"));
  const K = require(path.join(ROOT, "relay", "test", "grant-kit.cjs"));
  const WORKER = await import(pathToFileURL(path.join(ROOT, "relay", "worker.mjs")).href);
  const W = WORKER.routeWith(K.ROOTS, env => env.NOW());
  async function call(R, method, p, json) {
    const init = { method, headers: {} };
    if (json !== undefined) { init.body = JSON.stringify(json); init.duplex = "half"; }
    const res = await W.fetch(new Request("https://relay.test" + p, init), R.env);
    let body = null;
    try { body = JSON.parse(Buffer.from(await res.arrayBuffer()).toString("utf8")); } catch { body = null; }
    return { status: res.status, json: body };
  }
  /* A team of the lead and one desk; a hello of each carries a seat certificate with the person pseudonyms below. */
  async function scene(seated, leadHello) {
    const R = S.relayEnv({ roots: K.ROOTS });
    R.clock.now = T0;
    const rt = hex(16), lead = keyPair(false), desk = keyPair(true), licence = hex(16);
    desk.place = "k-" + hex(8);
    const persons = { lead: hex(32), desk: hex(32) };
    const grant = K.grantFor(lead.pub, T0, { fields: { issued: T0, until: T0 + 30 * DAY, ...(seated ? { seats: { licence, live: T0 } } : {}) } });
    const made = await call(R, "POST", "/relay/v1/teams", K.createBody(rt, lead, T0, b => signHex(lead, b), { grant }));
    const leadCert = K.certFor(lead.pub, licence, T0, DAY, { lead: true, person: persons.lead });
    const keys = [{ id: desk.keyId, pub: desk.pub, desk: desk.place }];
    const dev = await call(R, "POST", "/relay/v1/t/" + rt + "/devices",
      { keys, rev: 1, t: T0, sig: signHex(lead, C.devicesBytes(rt, 1, T0, keys)), ...(seated ? { seat: leadCert } : {}) });
    async function hello(key, seat) {
      const ch = await call(R, "POST", "/relay/v1/t/" + rt + "/hello", {});
      const n = ch.json && ch.json.challenge;
      return call(R, "POST", "/relay/v1/t/" + rt + "/session", { challenge: n, key: key.keyId, pub: key.pub, sig: signHex(key, C.helloBytes(rt, n, key.keyId)), seat });
    }
    const deskCert = K.certFor(desk.pub, licence, T0, 7 * DAY, { person: persons.desk });
    const hd = await hello(desk, deskCert), hl = leadHello ? await hello(lead, leadCert) : { status: 0 };
    return { R, rt, persons, licence, made: made.status, dev: dev.status, hd: hd.status, hl: hl.status, deskCert, leadCert, again: () => hello(lead, leadCert), member: () => hello(desk, deskCert), leadPub: lead.pub };
  }
  /* Every stored value reduced to its leaf (field path, value). */
  const leaves = (v, p, out) => {
    if (v !== null && typeof v === "object") for (const k of Object.keys(v)) leaves(v[k], p ? p + "." + k : k, out);
    else out.push([p, v]);
    return out;
  };
  const dumpOf = w => w.R.stores.get(w.rt).dump().map(([k, t]) => [k, JSON.parse(t)]);
  /* What the clause lets the relay hold from a pass or a seat: random identifiers and device public keys. A person's pseudonym is
     named by neither, and a seat certificate's own fields (its times, its flags) are not the pass's. */
  const beyond = (w, certs) => {
    const hits = [];
    for (const [k, v] of dumpOf(w)) for (const [p, x] of leaves(v, "", [])) {
      const s = String(x);
      for (const [who, person] of Object.entries(w.persons)) if (s.includes(person)) hits.push(k + ":" + p + "=" + who + "-person");
      for (const c of certs) if (s.includes(c.code)) hits.push(k + ":" + p + "=code");
    }
    return hits;
  };
  /* Control: a team on no seats, whose desk hello carries a certificate and whose lead sends none, stores no pseudonym; and a planted
     value shows the scan would see one. */
  const ctl = await scene(false, false);
  check(ctl.made === 200 && ctl.dev === 200 && ctl.hd === 200 && beyond(ctl, [ctl.deskCert]).length === 0,
    "p2k control: an ordinary team's desk hello stores no pseudonym (" + [ctl.made, ctl.dev, ctl.hd].join(",") + ")");
  ctl.R.stores.get(ctl.rt).put("planted", { person: ctl.persons.desk });
  check(beyond(ctl, [ctl.deskCert]).join() === "planted:person=desk-person", "p2s the scan finds a pseudonym where one is stored");
  const w = await scene(true, true);
  check(w.made === 200 && w.dev === 200 && w.hd === 200 && w.hl === 200,
    "p2c the seated scene stands: team made, desk enrolled, both hellos opened (" + [w.made, w.dev, w.hd, w.hl].join(",") + ")");
  const hits = beyond(w, [w.deskCert, w.leadCert]);
  check(hits.length === 0, "p2 after a seated hello no stored value holds a person pseudonym or a certificate code, only random ids and public keys (found: " + (hits.join("; ") || "none") + ")");
  if (hits.length) for (const [k, v] of dumpOf(w).filter(([k]) => /^(leadPerson|seats|seatSeen|ses:)/.test(k))) console.log("       stored " + k + " " + JSON.stringify(v));
  /* A row kept raw by an earlier relay is written hashed at the lead's next hello. */
  w.R.stores.get(w.rt).put("leadPerson", { pub: w.leadPub, licence: w.licence, person: w.persons.lead });
  const rawBefore = beyond(w, [w.deskCert, w.leadCert]).join();
  const again = await w.again(), after = beyond(w, [w.deskCert, w.leadCert]), kept = w.R.stores.get(w.rt).get("leadPerson");
  check(rawBefore === "leadPerson:person=lead-person" && again.status === 200 && after.length === 0 && kept && /^[0-9a-f]{32}$/.test(kept.person),
    "p2r a lead person row kept raw is written hashed at the lead's next hello (" + again.status + ", found after: " + (after.join("; ") || "none") + ")");
  /* The same raw row with the lead away: a member's hello is the first call to load the team, and leaves it hashed. */
  w.R.stores.get(w.rt).put("leadPerson", { pub: w.leadPub, licence: w.licence, person: w.persons.lead });
  const member = await w.member(), afterMember = beyond(w, [w.deskCert, w.leadCert]), keptM = w.R.stores.get(w.rt).get("leadPerson");
  check(member.status === 200 && afterMember.length === 0 && keptM && keptM.person === kept.person,
    "p2m a member's hello on a team holding a raw lead person row leaves it hashed, the lead's own hash (" + member.status + ", found after: " + (afterMember.join("; ") || "none") + ")");
}

/* ---- P3: the text the personal store writes to the person's own cloud folder ---- */
async function folderLeg() {
  const L = require(path.join(ROOT, "shell", "sync", "store.cjs"));
  /* A stand-in for the provider's service: it keeps the file the folder writes and records every body sent. No request goes out. */
  function service(kind) {
    const sent = []; let file = null;
    const ask = async (method, url, headers, body) => {
      const text = body ? Buffer.from(body).toString("utf8") : "";
      if (method !== "GET") sent.push(text);
      const j = o => ({ status: 200, bytes: Buffer.from(JSON.stringify(o)) });
      if (kind === "microsoft") {
        if (method === "GET" && url === L.GRAPH) return j({});
        if (method === "GET") return file === null ? { status: 404, bytes: Buffer.from("{}") } : { status: 200, bytes: Buffer.from(file) };
        file = text; return { status: 201, bytes: Buffer.from("{}") };
      }
      if (method === "GET" && /alt=media/.test(url)) return file === null ? { status: 404, bytes: Buffer.from("{}") } : { status: 200, bytes: Buffer.from(file) };
      if (method === "GET") return j({ files: file === null ? [] : [{ id: "f1", createdTime: "t" }] });
      file = method === "POST" ? text.split("\r\n\r\n").slice(-1)[0].replace(/\r\n--etiuda-[0-9a-f]+--$/, "") : text;
      return j({});
    };
    return { sent, ask };
  }
  const rand = n => crypto.randomBytes(n);
  /* The first computer's look over an empty folder: the product writes the key file through the provider's own folder object. */
  async function firstLook(kind) {
    const sv = service(kind);
    const folder = L.folderFor(kind, { token: () => "t", ask: sv.ask });
    const got = await L.storeLook({ folder, local: () => null, keep() {}, rand, url: "https://relay.example/r", me: { id: "k-1", pub: hex(32), desk: "k-1" },
      grant: async () => ({ why: "offline" }), relay: {}, made: null });
    return { sent: sv.sent, got };
  }
  /* Whether any body holds the content key or the lead key's seed. */
  const holds = (sent, secret) => sent.some(t => t.includes(secret));
  for (const kind of ["microsoft", "google"]) {
    const r = await firstLook(kind);
    const keys = r.got && r.got.keys;
    const k = keys && keys.k, sd = keys && keys.s;
    check(!!k && /^[0-9a-f]{64}$/.test(k) && r.sent.length >= 1, "p3c-" + kind + " the stand-in saw the first look write a key file (" + r.sent.length + " write, state " + (r.got && r.got.state) + ")");
    check(!!k && !holds(r.sent, k), "p3-" + kind + " the text written to the person's " + kind + " folder holds no 64-hex content key"
      + (k && holds(r.sent, k) ? " (written: k=" + k.slice(0, 8) + "..., s " + (holds(r.sent, sd) ? "also" : "not") + " in it, keys " + Object.keys(JSON.parse(L.keyText(keys))).join("/") + ")" : ""));
  }
  /* Control: the mark "Turn off everywhere" writes holds no key, and the scan sees a key in a text that has one. */
  const sv = service("microsoft"), ended = L.folderFor("microsoft", { token: () => "t", ask: sv.ask });
  const fk = L.freshKeys(rand, "https://relay.example/r");
  await ended.write(L.endedText(fk.rt));
  check(sv.sent.length === 1 && !holds(sv.sent, fk.k), "p3k control: the ended mark written to the folder holds no key");
  check(holds([L.keyText(fk)], fk.k), "p3s the scan finds the key in a text that holds it");
}

/* ---- P4: the connection test while AI use is off ---- */
async function aiLeg() {
  const SRC = shellText(ROOT);
  const DESK_AI = ["const DESK_AI_FILE =", "const DESK_AI_KEY_FILE =", "const DESK_AI_KIND =", "const DESK_AI_KEY_KIND =",
    "const DESK_AI_SERVICES =", "const DESK_AI_MODEL_MAX =", "const DESK_AI_KEY_MAX =", "const DESK_AI_CONTROL_RE =",
    "const DESK_AI_TEST_PROMPT =", "function deskAiService(", "function deskAiEndpointShape(", "function deskAiPolicyFrom(",
    "function deskAiJoin(", "function deskAiReadyOf(", "function deskAiAnswer(", "function deskAiRefusal(", "function deskAiPath(",
    "function deskAiPerson(", "function deskAiKeyInner(", "function deskAiKeyFor(", "function deskAiPolicy(", "let deskAiKept =", "function deskAiForget(",
    "function deskAiNow(", "function deskAiConfig(", "function deskAiSettings(", "function deskAiSave(", "function deskAiProbe(", "function deskAiTest("];
  const POLICY = ["const POLICY_KEY =", "const POLICY_LEAD_RE =", "const POLICY_HEAD =", "const POLICY_EXPORT_LINE =", "function policyValues(",
    "function policyRegSz(", "function policyLeadOk(", "function policyNoUpdate(", "function joinPolicyFacts("];
  const sealed = { encryptString: x => Buffer.from("sealed:" + Buffer.from(String(x)).toString("base64"), "utf8"),
    decryptString: b => Buffer.from(Buffer.from(b).toString("utf8").slice(7), "base64").toString("utf8") };
  const mod = { exports: {} };
  new Function("require", "module", "exports", fs.readFileSync(path.join(ROOT, "shell", "desk-ai.cjs"), "utf8"))(require, mod, mod.exports);
  const deskAi = mod.exports;
  /* One desk over a scratch folder, whose fetch is a stand-in that records what it was asked to send and answers as a service would. */
  function desk() {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "privacy-sends-ai-"));
    const sends = [];
    const fetchStub = async (url, init) => {
      sends.push({ url, headers: Object.assign({}, init.headers), body: Buffer.from(init.body).toString("utf8") });
      const bytes = Buffer.from(JSON.stringify({ content: [{ type: "text", text: "ok" }], choices: [{ message: { content: "ok" } }],
        candidates: [{ content: { parts: [{ text: "ok" }] } }] }));
      return { status: 200, arrayBuffer: async () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length) };
    };
    const body = POLICY.concat(DESK_AI).map(m => sliceDecl(SRC, m)).join("\n");
    const names = ["deskAiSave", "deskAiTest", "deskAiSettings"];
    const S = new Function("path", "app", "fs", "safeStorage", "Buffer", "branchSealable", "writeReplacing", "readJoinPolicy", "joinPolicyRead", "process",
      "harnessLaunch", "deskAi", "policyWaits", "deskAiFetch", body + "\nreturn { " + names.join(", ") + " };")(
      path, { getPath: () => dir }, fs, sealed, Buffer, () => true, (f, text) => fs.writeFileSync(f, text, "utf8"), () => ({}), { values: null },
      { env: {} }, () => false, deskAi, () => false, fetchStub);
    return Object.assign(S, { sends });
  }
  const FIELDS = { provider: "openai", model: "model-a", key: "sk-privacy-probe-0001" };
  /* Control: with the option on and the fields filled the test does send once, to the service, with the key. */
  const on = desk();
  on.deskAiSave(Object.assign({ choice: "organisation" }, FIELDS));
  const onAnswer = await on.deskAiTest();
  check(on.sends.length === 1 && onAnswer.ok === true && /^https:\/\/api\.openai\.com\//.test(on.sends[0].url) && JSON.stringify(on.sends[0].headers).includes(FIELDS.key),
    "p4k control: with AI use on and the fields filled the test sends once, to the service, with the key (" + on.sends.length + ", " + JSON.stringify(onAnswer) + ")");
  /* The leg: the same fields kept, the choice builtin. */
  const off = desk();
  off.deskAiSave(Object.assign({ choice: "organisation" }, FIELDS));
  off.deskAiSave({ choice: "builtin" });
  const st = off.deskAiSettings();
  const offAnswer = await off.deskAiTest();
  const stood = st.choice === "builtin" && st.keyKept === true && st.model === FIELDS.model && st.provider === FIELDS.provider;
  check(stood, "p4c the scene stands: choice builtin, with the service, model and key kept (" + [st.choice, st.provider, st.model, st.keyKept].join(",") + ")");
  check(off.sends.length === 0, "p4 with AI use off and the fields filled the connection test sends nothing (sends " + off.sends.length
    + (off.sends.length ? ": " + off.sends.map(x => x.url + " key-in-headers=" + JSON.stringify(x.headers).includes(FIELDS.key) + " body " + x.body.length + " bytes").join("; ") : "")
    + ", answer " + JSON.stringify(offAnswer) + ")");
}

for (const [name, leg] of [["P2", relayLeg], ["P3", folderLeg], ["P4", aiLeg]]) {
  try { await leg(); } catch (e) { check(false, name + " the leg threw: " + (e && e.stack ? e.stack.split("\n").slice(0, 3).join(" | ") : e)); }
}
console.log("privacy-sends " + (failed ? "FAILED " + failed + " of " : "passed ") + asserted + " check(s)");
process.exit(failed ? 1 : 0);
