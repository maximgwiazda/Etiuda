/* Statistics stay live: a signed span at the team folder's root, and one sealed answer under desks/<id>/stats.estat.
 * Each check is run once against a planted copy of shell/main.js, which must fail, and once against the restored
 * file, which must pass. The plant is the copy the test loaded. The worktree file is not written.
 *
 *     node tests/stats-live.mjs        exit code is the number of failed checks, capped at 63
 *
 * Throwaway keys and catalogs only. No window variable is set.
 */
process.removeAllListeners("warning");
process.on("warning", () => {});

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import { createRequire } from "node:module";
import { pathToFileURL, fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const MOD = n => pathToFileURL(path.join(ROOT, "src", "modules", n)).href;
const nodeRequire = createRequire(import.meta.url);
/* Machine policy is none but where a leg (930g) writes the export a policy names. */
const REG = { policy: null };
const regStand = nodeRequire("./reg-stand.cjs").regStand(nodeRequire("node:child_process"), REG);
import { relayMirrorOf, relayMirrorProgram, writeRelayDesk, relayChannelOf } from "./relay-mirror-desk.mjs";
import { shellText, shellMain, shellRequire, shellWrite } from "./shell-code.cjs";
const EXPECTED = 50;
const WORK = path.join(ROOT, "shell", "main.js");
const GOOD = shellText(WORK);
const GOOD_HASH = crypto.createHash("sha256").update(GOOD).digest("hex");
const CLOCK = new Date(2026, 3, 15, 12, 0, 0, 0).getTime();
const PLANTS_OFF = process.env.ETIUDA_PLANTS === "off";

let asserted = 0, failed = 0;
function check(ok, line) {
  asserted++;
  if (ok) console.log("  ok   " + line);
  else { failed++; console.log("  FAIL " + line); }
}

const LAB = fs.mkdtempSync(path.join(os.tmpdir(), "etiuda-stats-live-"));
const APP = path.join(LAB, "app");
fs.cpSync(path.join(ROOT, "shell"), APP, { recursive: true });
const COPY = path.join(APP, "main.js");
const EXPOSE = ["spanSignedBytes", "spanDocument", "spanPeriod", "setStatsClock", "statsPulse", "flushHeldStats",
  "openSealed", "sealCatalog", "openStatsSealed", "sealStatsLead", "statsAnswerSignedBytes", "statsAnswerGenuine",
  "signedBytesOf", "branchSign", "branchIdOf", "deskFileGenuine", "teamWhole", "wrapTeamKey", "signedSha",
  "catalogChanged", "channelHash", "isCatalogName", "handoverSignedBytes", "teamUse", "forgetLead", "tryLiveStats"];
const noop = () => {};
const inert = new Proxy(function () {}, { get: () => inert, set: () => true, apply: () => undefined });
const ENGINE_FRAME = { parent: null, url: "file:///C:/lab/engine/etiuda.html" };
const eventFor = () => ({ sender: { id: 1, once: noop }, senderFrame: ENGINE_FRAME, returnValue: undefined });
let seq = 0;

function loadDesk(ud) {
  const src = shellText(COPY);
  const said = [];
  const on = {}, invoke = {};
  const quiet = { log: s => said.push(String(s)), error: s => said.push("ERR " + String(s)), warn: noop, info: noop };
  const safeStorage = {
    isEncryptionAvailable: () => true,
    encryptString: s => Buffer.from(Buffer.from(String(s), "utf8").map(b => b ^ 0x5a)),
    decryptString: b => Buffer.from(Buffer.from(b).map(x => x ^ 0x5a)).toString("utf8"),
  };
  const electron = {
    app: { getPath: () => ud, setPath: noop, requestSingleInstanceLock: () => false, quit: noop, on: noop,
      getVersion: () => "0.0.0", whenReady: () => new Promise(noop), commandLine: { appendSwitch: noop } },
    ipcMain: { on: (ch, fn) => { on[ch] = fn; }, handle: (ch, fn) => { invoke[ch] = fn; } },
    BrowserWindow: inert, Menu: inert, dialog: inert, net: inert, protocol: inert, session: inert, shell: inert,
    screen: inert, systemPreferences: inert, nativeTheme: { themeSource: "system" }, safeStorage, powerMonitor: inert,
  };
  process.env.XDG_CURRENT_DESKTOP = "GNOME";
  const api = new Function("require", "__dirname", "__filename", "module", "exports", "console",
    shellMain(src) + "\nreturn { " + EXPOSE.join(", ") + " };")(
    shellRequire(n => (n === "electron" ? electron : nodeRequire(n)), APP, src, { console: quiet }),
    APP, COPY, { exports: {} }, {}, quiet);
  const ask = (ch, ...args) => Promise.resolve(invoke[ch](eventFor(), ...args));
  const sent = [];
  let page = () => "{}";
  const win = { isDestroyed: () => false, webContents: { send: (ch, payload) => {
    sent.push([ch, payload]);
    if (ch === "etiuda:stats-ask") invoke["etiuda:stats-write"](eventFor(), page(), payload && payload.id);
  } } };
  api.setStatsClock(CLOCK);
  return { api, ask, said, ud, sent, win, setPage: fn => { page = fn; }, invoke };
}
/* A desk on a relay team's mirror (tests/relay-mirror-desk.mjs): `folder` is what stands for the relay's copy of the team, and the desk's
   own catalog folder a folder beside it. */
/* `more`: what else desk.json holds. A desk is on its team since long before the clock unless a leg says otherwise. */
function newDesk(folder, pins, more) {
  const ud = path.join(LAB, "desk-" + (++seq));
  fs.mkdirSync(ud, { recursive: true });
  const team = pins ? Object.keys(pins)[0] : "";
  if (team) writeRelayDesk(ud, { team: team, lead: pins[team], own: path.join(ud, "own"), keys: Object.assign({ eAgent: "North desk" }, (more || {}).keys),
    more: Object.assign(more && more.since === "" ? {} : { teamSince: { [team]: { from: (more || {}).since || "2025-01-01", not: [] } } }, more && more.kept ? more.kept(team) : {}) });
  else fs.writeFileSync(path.join(ud, "desk.json"), JSON.stringify({ kind: "etiuda-desk", schema: 1,
    keys: { eCatalogFolder: folder, eUiLang: "en", eAgent: "North desk" } }), "utf8");
  const D = loadDesk(ud);
  D.share = folder;
  return D;
}
const folder = () => { const f = path.join(LAB, "share-" + (++seq)); fs.mkdirSync(f, { recursive: true }); return f; };
const boxMap = new Map();
let syncMirror = () => {};
const put = (dir, name, t) => {
  fs.writeFileSync(path.join(dir, name), typeof t === "string" ? t : JSON.stringify(t), "utf8");
  const b = boxMap.get(dir);
  if (b) syncMirror(b);
};
const ymd = d => { const p = v => String(v).padStart(2, "0"); return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate()); };
const shift = (s, days) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  const x = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]) + days * 864e5);
  const p = v => String(v).padStart(2, "0");
  return x.getUTCFullYear() + "-" + p(x.getUTCMonth() + 1) + "-" + p(x.getUTCDate());
};
const walk = dir => {
  let names = [];
  try { names = fs.readdirSync(dir, { withFileTypes: true }); } catch { return []; }
  return names.reduce((out, e) => out.concat(e.isDirectory() ? walk(path.join(dir, e.name)) : [path.join(dir, e.name)]), []);
};
const estat = share => walk(share).filter(f => /\.estat$/.test(f));
const oldEstat = share => estat(share).filter(f => f.split(path.sep).indexOf("stats") >= 0 && path.basename(path.dirname(f)) === "stats");

try {
  const V2 = await import(MOD("catalog-v2.js"));
  const pubHex = k => k.export({ type: "spki", format: "der" }).subarray(-32).toString("hex");
  const lead = crypto.generateKeyPairSync("ed25519");
  const leadBox = crypto.generateKeyPairSync("x25519");
  const other = crypto.generateKeyPairSync("ed25519");
  const LEAD = { keyId: "quay-lead", public: pubHex(lead.publicKey), box: pubHex(leadBox.publicKey) };
  const OTHER = { keyId: "other-lead", public: pubHex(other.publicKey) };
  /* The relay's stand-in carries the store's files to the desk's mirror, and the desk's own files back (it was the folder syncer). */
  syncMirror = (box) => {
    const prog = box.relayProgram || (box.relayProgram = relayMirrorProgram({ store: box.share, mirror: relayMirrorOf(box.D.ud, box.team) }));
    prog.syncOnce();
    prog.syncOnce();
  };
  const signTeam = (doc) => {
    const o = JSON.parse(JSON.stringify(doc));
    o.sig = { alg: "Ed25519", keyId: LEAD.keyId };
    o.sig.value = crypto.sign(null, Buffer.from(V2.v2SignedBytes(o)), lead.privateKey).toString("hex");
    return JSON.stringify(o, null, 1) + "\n";
  };
  const RING = { format: 1, kind: "etiuda-ring", keys: [
    { catalog: "north-lamps", keyId: LEAD.keyId, alg: "Ed25519", public: LEAD.public }] };
  const spanDoc = (D, span, key, who) => {
    const doc = { format: 1, kind: "etiuda-stats-span", span: span, sig: { alg: "Ed25519", keyId: who.keyId } };
    doc.sig.value = crypto.sign(null, D.api.spanSignedBytes(doc), key).toString("hex");
    return doc;
  };
  /* `period` is the page's own word for the days it summed; the shell's span is what the answer states. */
  const pageBody = n => JSON.stringify({
    engine: "2.0.0",
    period: { from: "2026-04-15", to: "2026-04-15" },
    use: { id: "north-lamps", rev: 3, title: "smuggled" },
    catalogs: [{
      id: "north-lamps",
      cards: [{ id: "c-lamp", n: n, at: "2026-04-02" }],
      intents: [{ id: "i-ask", n: 1 }],
      misses: 1,
      langs: { en: n },
      since: "2026-01-01",
      pairs: [{ from: "c-lamp", to: "c-wick", n: 4, name: "smuggled" }, { from: "c-lamp", to: "", n: 1 },
        { from: "c-lamp", to: "c-wick", n: 0 }],
      title: "smuggled"
    }],
    name: "smuggled"
  });
  const entry = (D, who, key, team, epoch, deskForWrap) => ({
    desk: { id: who.id, key: who.key, box: who.box },
    wrap: D.api.wrapTeamKey(key, who.box, team, epoch, deskForWrap || who.id),
  });
  const teamText = (id, epoch, roster, withBox, catalogs) => {
    const leadRec = { keyId: LEAD.keyId, public: LEAD.public };
    if (withBox !== false) leadRec.box = LEAD.box;
    return signTeam({
      format: 1, kind: "etiuda-team", id: id, catalogs: catalogs || ["north-lamps"], lead: leadRec,
      sealed: true, exportsSealed: false, epoch: epoch, roster: roster, channel: relayChannelOf(id),
    });
  };
  async function joined(badWrap, more) {
    const share = folder();
    const team = "t-" + crypto.randomBytes(8).toString("hex");
    /* The lead's pin, as a member desk has it, so a desk whose wrap is not its own still knows its lead: a ring pins nothing (review 14). */
    const D = newDesk(share, { [team]: { keyId: LEAD.keyId, public: LEAD.public } }, more);
    const me = await D.ask("etiuda:branch-identity", true);
    const key = crypto.randomBytes(32);
    const who = badWrap ? "k-" + "ab".repeat(8) : me.id;
    const box = { share, D, me, team, key };
    boxMap.set(share, box);
    put(share, "etiuda-ring.json", RING);
    put(share, "etiuda-team.json", teamText(team, 1, [entry(D, me, key, team, 1, who)], true, more && more.catalogs));
    return box;
  }
  function adopt(box, span, key, who, n) {
    put(box.share, "stats-span.json", spanDoc(box.D, span, key, who));
    box.D.setPage(() => pageBody(n == null ? 2 : n));
    box.D.api.catalogChanged(box.D.win);
  }
  /* Where the desk's own files land: on a relay team the mirror, which the relay carries on, so the answer is read there, and a check
     that nothing was written looks in both. */
  const ownPlace = box => path.join(relayMirrorOf(box.D.ud, box.team), "desks", box.me.id);
  const statsAt = box => path.join(ownPlace(box), "stats.estat");
  const estatOf = box => estat(box.share).concat(estat(relayMirrorOf(box.D.ud, box.team)));
  const oldEstatOf = box => oldEstat(box.share).concat(oldEstat(relayMirrorOf(box.D.ud, box.team)));
  const openStats = (box) => {
    try {
      const raw = JSON.parse(fs.readFileSync(statsAt(box), "utf8"));
      const text = box.D.api.openStatsSealed(leadBox.privateKey, raw, box.me.id);
      return text ? JSON.parse(text) : null;
    } catch { return null; }
  };
  const ruled = "catalogs,desk,engine,format,hash,kind,period,sig,sync,use";

  async function prove(name, needle, repl, run) {
    const planted = GOOD.toString("utf8").replace(needle, repl);
    if (planted === GOOD.toString("utf8")) throw new Error("plant missed: " + name);
    shellWrite(COPY, planted);
    let red = false, redWhy = "";
    try { red = !(await run()); }
    catch (e) { red = true; redWhy = e.message; }
    finally { shellWrite(COPY, GOOD); }
    const back = crypto.createHash("sha256").update(shellText(COPY)).digest("hex");
    if (back !== GOOD_HASH) throw new Error("sha256 restore failed: " + name);
    console.log("  red  " + name + (red ? " failed under the plant" : " STILL PASSED under the plant")
      + (redWhy ? " (" + redWhy + ")" : ""));
    let green = false, why = "";
    try { green = await run(); }
    catch (e) { green = false; why = e.stack || e.message; }
    return { ok: red && green === true, why: why, red: red };
  }

  /* The legs of the desk-statistics review (930): each proved as prove() proves, its plant skipped under ETIUDA_PLANTS=off. */
  async function proveOr(name, needle, repl, run) {
    if (!PLANTS_OFF) return prove(name, needle, repl, run);
    let green = false, why = "";
    try { green = await run(); } catch (e) { why = e.stack || e.message; }
    console.log("  SKIP  the plant of " + name + " (ETIUDA_PLANTS=off)");
    return { ok: green === true, why: why, red: null };
  }

  /* ---- 891a: another key, unsigned, or a broken file writes nothing ------------------------------------------ */
  {
    const g = await prove("891a",
      "if (!lead || !spanGenuine(doc, lead)) return statsWithdrawn();",
      "if (false && (!lead || !spanGenuine(doc, lead))) return statsWithdrawn();",
      async () => {
        const box = await joined(false);
        if (!box.D.api.isCatalogName("stats-span.json") || box.D.api.isCatalogName("etiuda-request.ereq")) return false;
        adopt(box, "this-month", other.privateKey, OTHER, 2);
        if (fs.existsSync(statsAt(box))) return false;
        put(box.share, "stats-span.json", "{\"format\":1,\"kind\":\"etiuda-stats-span\",\"span\":\"rolling-30\"}");
        box.D.api.catalogChanged(box.D.win);
        if (fs.existsSync(statsAt(box))) return false;
        put(box.share, "stats-span.json", "{");
        box.D.api.catalogChanged(box.D.win);
        if (fs.existsSync(statsAt(box)) || oldEstatOf(box).length) return false;
        adopt(box, "rolling-30", lead.privateKey, LEAD, 2);
        const before = fs.readFileSync(statsAt(box));
        const day = ymd(new Date(CLOCK));
        const inner = openStats(box);
        if (!inner || inner.period.from !== shift(day, -29) || inner.period.to !== day) return false;
        adopt(box, "this-month", other.privateKey, OTHER, 9);
        put(box.share, "stats-span.json", "{");
        box.D.api.catalogChanged(box.D.win);
        return Buffer.compare(before, fs.readFileSync(statsAt(box))) === 0 && openStats(box).catalogs[0].cards[0].n === 2
          && oldEstatOf(box).length === 0;
      });
    check(g.ok, "891a a span signed by another key, or unsigned, or not JSON, writes nothing and leaves a good answer where it was"
      + (g.why ? ": " + g.why.split("\n")[0] : ""));
  }

  /* ---- 930a to 930c: a card, an intent and the engine string are reduced to ids, a day, codes and whole numbers --- */
  {
    const marked = "smuggled-" + crypto.randomBytes(4).toString("hex");
    const hostile = () => JSON.stringify({
      engine: "2.0.0 " + marked + " " + "x".repeat(5000), period: { from: "2026-04-15" }, use: { id: "north-lamps", rev: 3 },
      catalogs: [{ id: "north-lamps", name: marked, cards: [{ id: "c-lamp", n: 2, at: "2026-04-02", note: marked, langs: { en: 2 } }, { id: "c-wick", n: 1, word: marked },
        { id: "x".repeat(300), n: 1 }, { id: "c-gone", n: 0 }],
      intents: [{ id: "i-ask", n: 1, label: marked }, { id: "i-none", n: "many" }],
      misses: 0, langs: { en: 2 }, since: "2026-01-01" }]
    });
    const run = async () => {
      const box = await joined(false);
      put(box.share, "stats-span.json", spanDoc(box.D, "rolling-30", lead.privateKey, LEAD));
      box.D.setPage(hostile);
      box.D.api.catalogChanged(box.D.win);
      const inner = openStats(box);
      if (!inner) return false;
      const text = JSON.stringify(inner);
      const cardsOk = JSON.stringify(inner.catalogs[0].cards) === JSON.stringify([{ id: "c-lamp", n: 2, at: "2026-04-02", langs: { en: 2 } }, { id: "c-wick", n: 1 }]);
      const intentsOk = JSON.stringify(inner.catalogs[0].intents) === JSON.stringify([{ id: "i-ask", n: 1 }]);
      return text.indexOf(marked) < 0 && cardsOk && intentsOk && inner.engine === "";
    };
    const proofs = [
      ["930a", "    const row = { id: id, n: n }; /* plant:stats-card-row */", "    const row = Object.assign({}, card, { id: id, n: n }); delete row.langs; /* plant:stats-card-row */",
        "a card the page sent keeps its id, count, day and language counts, and nothing else it carried"],
      ["930b", "    intents: intentCounts(c.intents).sort(byId), /* plant:stats-intents */", "    intents: Array.isArray(c.intents) ? c.intents : [], /* plant:stats-intents */",
        "an intent keeps its id and count, and nothing else it carried"],
      ["930c", "    engine: typeof data.engine === \"string\" && /^[0-9A-Za-z.+-]{1,40}$/.test(data.engine) ? data.engine : \"\", /* plant:stats-engine */",
        "    engine: String(data.engine || \"\"), /* plant:stats-engine */", "the engine field is a version string or empty, never any text the page sent"],
    ];
    for (const [name, needle, repl, says] of proofs) {
      const g = await proveOr(name, needle, repl, run);
      check(g.ok, name + " " + says + (g.why ? ": " + g.why.split("\n")[0] : ""));
    }
  }

  /* ---- 930d: a span removed, or no longer genuine, after it was adopted stops the sealing ------------------------ */
  {
    const g = await proveOr("930d",
      "  statsSpan = \"\"; statsPeriod = null; statsHeld = null; statsWroteKey = \"\"; /* plant:stats-withdrawn */",
      "  /* plant:stats-withdrawn */",
      async () => {
        const outcomes = [];
        for (const how of ["deleted", "unsigned", "another key"]) {
          const box = await joined(false);
          adopt(box, "rolling-30", lead.privateKey, LEAD, 2);
          if (!openStats(box) || openStats(box).catalogs[0].cards[0].n !== 2) return false;
          const span = path.join(box.share, "stats-span.json");
          if (how === "deleted") { fs.unlinkSync(span); syncMirror(box); }
          else if (how === "unsigned") put(box.share, "stats-span.json", "{\"format\":1,\"kind\":\"etiuda-stats-span\",\"span\":\"rolling-30\"}");
          else put(box.share, "stats-span.json", spanDoc(box.D, "rolling-30", other.privateKey, OTHER));
          box.D.api.catalogChanged(box.D.win);
          box.D.api.setStatsClock(CLOCK + 120000);
          const res = await box.D.ask("etiuda:stats-write", pageBody(9));
          box.D.api.flushHeldStats();
          box.D.api.setStatsClock(CLOCK + 2 * 864e5);
          box.D.api.statsPulse();
          const stopped = !(res && res.syncMs) && openStats(box).catalogs[0].cards[0].n === 2;
          adopt(box, "rolling-30", lead.privateKey, LEAD, 11);
          const back = openStats(box);
          outcomes.push(how + ":" + (stopped ? "stopped" : "SEALED") + ":" + (back && back.catalogs[0].cards[0].n === 11 ? "back" : "not back"));
        }
        console.log("  --- 930d " + outcomes.join(", "));
        return outcomes.every(o => /:stopped:back$/.test(o));
      });
    check(g.ok, "930d a span deleted, made unsigned or signed by another key after it was adopted stops the sealing: later counts, the close and"
      + " midnight seal nothing; a genuine span read again starts it" + (g.why ? ": " + g.why.split("\n")[0] : ""));
  }

  /* ---- 930e: a new box re-seals the same figures; 930f: a box a handover left in place seals nothing more ---------- */
  {
    const boxB = crypto.generateKeyPairSync("x25519"), next = crypto.generateKeyPairSync("ed25519");
    const NEXT = { keyId: "quay-lead-next", public: pubHex(next.publicKey) };
    const docOf = (box, leadRec, key, epoch, roster, handover) => {
      const o = { format: 1, kind: "etiuda-team", id: box.team, catalogs: ["north-lamps"], lead: leadRec, sealed: true, exportsSealed: false, epoch: epoch, roster: roster, channel: relayChannelOf(box.team) };
      if (handover) o.handover = handover;
      o.sig = { alg: "Ed25519", keyId: leadRec.keyId };
      o.sig.value = crypto.sign(null, Buffer.from(V2.v2SignedBytes(o)), key).toString("hex");
      return JSON.stringify(o, null, 1) + "\n";
    };
    const opens = (box, priv) => { try { return !!box.D.api.openStatsSealed(priv, JSON.parse(fs.readFileSync(statsAt(box), "utf8")), box.me.id); } catch { return false; } };
    const runE = async () => {
      const box = await joined(false);
      adopt(box, "range-2026-04-01-2026-04-10", lead.privateKey, LEAD, 2);
      if (!opens(box, leadBox.privateKey)) return false;
      put(box.share, "etiuda-team.json", docOf(box, { keyId: LEAD.keyId, public: LEAD.public, box: pubHex(boxB.publicKey) }, lead.privateKey, 1, [entry(box.D, box.me, box.key, box.team, 1)]));
      box.D.api.catalogChanged(box.D.win);
      const inner = (() => { try { return JSON.parse(box.D.api.openStatsSealed(boxB.privateKey, JSON.parse(fs.readFileSync(statsAt(box), "utf8")), box.me.id)); } catch { return null; } })();
      return !!inner && inner.catalogs[0].cards[0].n === 2 && !opens(box, leadBox.privateKey);
    };
    const e = await proveOr("930e", "if (now && now.seal && last && last.team === now.seal.team && last.box && last.box !== now.seal.box) askStats(win, \"span\"); /* plant:stats-box-reseal */",
      "/* plant:stats-box-reseal */", runE);
    check(e.ok, "930e a team file naming another box for the lead seals the unchanged figures again to that box, and the old box opens the file no more"
      + (e.why ? ": " + e.why.split("\n")[0] : ""));
    const e2 = await proveOr("930e2", "  const key = statsContentKey(out) + (got && got.seal ? \"\\n\" + statsSealKey(got.seal) : \"\"); /* plant:stats-seal-key */",
      "  const key = statsContentKey(out); /* plant:stats-seal-key */", runE);
    check(e2.ok, "930e2 the box is part of what was written, so the same figures under a new box are not taken as unchanged"
      + (e2.why ? ": " + e2.why.split("\n")[0] : ""));
    const step = () => {
      const st = { format: 1, kind: "etiuda-team-handover", team: "", from: { keyId: LEAD.keyId, public: LEAD.public }, to: { keyId: NEXT.keyId, public: NEXT.public },
        sig: { alg: "Ed25519", keyId: LEAD.keyId } };
      return st;
    };
    const handed = (box, boxPub) => {
      const st = step();
      st.team = box.team;
      st.sig.value = crypto.sign(null, box.D.api.handoverSignedBytes(st), lead.privateKey).toString("hex");
      return docOf(box, { keyId: NEXT.keyId, public: NEXT.public, box: boxPub }, next.privateKey, 1, [entry(box.D, box.me, box.key, box.team, 1)], [st]);
    };
    const runF = async () => {
      const box = await joined(false);
      adopt(box, "rolling-30", lead.privateKey, LEAD, 2);
      if (!opens(box, leadBox.privateKey)) return false;
      put(box.share, "etiuda-team.json", handed(box, LEAD.box));
      box.D.api.catalogChanged(box.D.win);
      put(box.share, "stats-span.json", spanDoc(box.D, "rolling-30", next.privateKey, NEXT));
      box.D.api.catalogChanged(box.D.win);
      box.D.api.setStatsClock(CLOCK + 120000);
      const kept = await box.D.ask("etiuda:stats-write", pageBody(5));
      const stillTwo = (() => { try { return JSON.parse(box.D.api.openStatsSealed(leadBox.privateKey, JSON.parse(fs.readFileSync(statsAt(box), "utf8")), box.me.id)).catalogs[0].cards[0].n === 2; } catch { return false; } })();
      put(box.share, "etiuda-team.json", handed(box, pubHex(boxB.publicKey)));
      box.D.api.catalogChanged(box.D.win);
      box.D.api.setStatsClock(CLOCK + 240000);
      const fresh = await box.D.ask("etiuda:stats-write", pageBody(6));
      const inner = (() => { try { return JSON.parse(box.D.api.openStatsSealed(boxB.privateKey, JSON.parse(fs.readFileSync(statsAt(box), "utf8")), box.me.id)); } catch { return null; } })();
      console.log("  --- 930f kept-box write " + JSON.stringify(kept) + ", old box opens two " + stillTwo + ", new box " + (inner ? inner.catalogs[0].cards[0].n : "none"));
      return !(kept && kept.syncMs) && stillTwo && !!inner && inner.catalogs[0].cards[0].n === 6 && !opens(box, leadBox.privateKey);
    };
    const g = await proveOr("930f", "  kept = last.team === seal.team && last.box === seal.box && typeof last.keyId === \"string\" && last.keyId !== seal.keyId; /* plant:stats-box-kept */",
      "  /* plant:stats-box-kept */", runF);
    check(g.ok, "930f a handover whose team file keeps the box the last answer was sealed to seals nothing more; a team file naming a box of its own seals to it"
      + (g.why ? ": " + g.why.split("\n")[0] : ""));
  }

  /* ---- 930g: a team the organisation's policy set seals its statistics as any team does, never held for Settings ---- */
  {
    const regText = rows => "Windows Registry Editor Version 5.00\n\n[HKEY_LOCAL_MACHINE\\SOFTWARE\\Policies\\Etiuda]\n"
      + rows.map(([k, v]) => '"' + k + '"="' + v.replace(/\\/g, "\\\\").replace(/"/g, '\\"') + '"\n').join("") + "\n";
    const g = await proveOr("930g", "  if (!use.member || use.stale || !use.seal) return null;",
      "  if (!use.member || use.stale || !use.seal) return null;\n  if (readJoinPolicy(\"en\").lead) return null;",
      async () => {
        REG.policy = regText([["LeadKey", LEAD.public]]);
        let box = null;
        try { box = await joined(false); adopt(box, "rolling-30", lead.privateKey, LEAD, 2); }
        finally { REG.policy = null; }
        const inner = openStats(box);
        return process.platform !== "win32" || (!!inner && inner.catalogs[0].cards[0].n === 2);
      });
    check(g.ok, "930g a desk whose team the organisation's policy set seals its statistics at adoption as any team does, never held until Settings is opened"
      + (g.why ? ": " + g.why.split("\n")[0] : ""));
  }

  /* ---- 930i to 930k: the statistics box (lead.stats), which follows the lead's signing key --------------------------- */
  {
    const S1 = crypto.generateKeyPairSync("x25519"), S2 = crypto.generateKeyPairSync("x25519"), heir = crypto.generateKeyPairSync("ed25519");
    const HEIR = { keyId: "quay-lead-heir", public: pubHex(heir.publicKey) };
    const signed = (box, leadRec, key, handover) => {
      const o = { format: 1, kind: "etiuda-team", id: box.team, channel: relayChannelOf(box.team), catalogs: ["north-lamps"], lead: leadRec, sealed: true, exportsSealed: false, epoch: 1,
        roster: [entry(box.D, box.me, box.key, box.team, 1)] };
      if (handover) o.handover = handover;
      o.sig = { alg: "Ed25519", keyId: leadRec.keyId };
      o.sig.value = crypto.sign(null, Buffer.from(V2.v2SignedBytes(o)), key).toString("hex");
      return JSON.stringify(o, null, 1) + "\n";
    };
    const openWith = (box, priv) => { try { return JSON.parse(box.D.api.openStatsSealed(priv, JSON.parse(fs.readFileSync(statsAt(box), "utf8")), box.me.id)); } catch { return null; } };
    /* The new-computer handover: the lead's box kept, the statistics box the new key's. */
    const handedOn = async () => {
      const box = await joined(false);
      put(box.share, "etiuda-team.json", signed(box, { keyId: LEAD.keyId, public: LEAD.public, box: LEAD.box, stats: pubHex(S1.publicKey) }, lead.privateKey));
      adopt(box, "rolling-30", lead.privateKey, LEAD, 2);
      const before = openWith(box, S1.privateKey);
      const st = { format: 1, kind: "etiuda-team-handover", team: box.team, from: { keyId: LEAD.keyId, public: LEAD.public },
        to: { keyId: HEIR.keyId, public: HEIR.public }, sig: { alg: "Ed25519", keyId: LEAD.keyId } };
      st.sig.value = crypto.sign(null, box.D.api.handoverSignedBytes(st), lead.privateKey).toString("hex");
      put(box.share, "etiuda-team.json", signed(box, { keyId: HEIR.keyId, public: HEIR.public, box: LEAD.box, stats: pubHex(S2.publicKey) }, heir.privateKey, [st]));
      box.D.api.catalogChanged(box.D.win);
      put(box.share, "stats-span.json", spanDoc(box.D, "rolling-30", heir.privateKey, HEIR));
      box.D.api.catalogChanged(box.D.win);
      box.D.api.setStatsClock(CLOCK + 120000);
      const res = await box.D.ask("etiuda:stats-write", pageBody(7));
      return { box, before, res, after: openWith(box, S2.privateKey), oldLeadBox: openWith(box, leadBox.privateKey), oldStats: openWith(box, S1.privateKey) };
    };
    const i = await proveOr("930i", "  if (use.seal.stats) box = use.seal.stats; /* plant:stats-box-own */", "  /* plant:stats-box-own */", async () => {
      const x = await handedOn();
      console.log("  --- 930i before " + (x.before ? x.before.catalogs[0].cards[0].n : "none") + ", after the handover " + (x.after ? x.after.catalogs[0].cards[0].n : "none"));
      return !!x.before && x.before.catalogs[0].cards[0].n === 2 && !!x.after && x.after.catalogs[0].cards[0].n === 7;
    });
    check(i.ok, "930i a team handed on to a new key, the lead's box kept and the statistics box the new key's, keeps sending: the next answer is sealed"
      + " to the new statistics box" + (i.why ? ": " + i.why.split("\n")[0] : ""));
    const j = await proveOr("930j", "  if (use.seal.stats) box = use.seal.stats; /* plant:stats-box-own */", "  /* plant:stats-box-own */", async () => {
      const x = await handedOn();
      return !!x.after && x.oldLeadBox === null && x.oldStats === null;
    });
    check(j.ok, "930j after that handover the old key opens nothing sealed: neither the lead's box it kept nor its own statistics box opens the answer"
      + (j.why ? ": " + j.why.split("\n")[0] : ""));
    /* A team file whose statistics box is malformed: taken as it is, the desk still on the team, and nothing sealed, not even to the
       lead's box, until a team file names a well-formed one; then the answer is sealed to it. */
    const notOwn = async (stats, leadRec, key) => {
      const box = await joined(false);
      const doc = signed(box, Object.assign({ keyId: LEAD.keyId, public: LEAD.public, box: LEAD.box, stats }, leadRec || {}), key || lead.privateKey);
      put(box.share, "etiuda-team.json", doc);
      adopt(box, "rolling-30", lead.privateKey, LEAD, 2);
      const whole = box.D.api.teamWhole(JSON.parse(doc)), use = box.D.api.teamUse(), none = !fs.existsSync(statsAt(box));
      put(box.share, "etiuda-team.json", signed(box, { keyId: LEAD.keyId, public: LEAD.public, box: LEAD.box, stats: pubHex(S1.publicKey) }, lead.privateKey));
      box.D.api.catalogChanged(box.D.win);
      box.D.api.setStatsClock(CLOCK + 120000);
      await box.D.ask("etiuda:stats-write", pageBody(8));
      const after = openWith(box, S1.privateKey);
      return { whole, member: !!use && use.member === true, none, after: after ? after.catalogs[0].cards[0].n : null };
    };
    const k = await proveOr("930k", "  if (use.seal.statsBad) { /* plant:stats-box-bad */", "  if (false) { /* plant:stats-box-bad */", async () => {
      const x = await notOwn("not a box");
      console.log("  --- 930k " + JSON.stringify(x));
      return x.whole && x.member && x.none && x.after === 8;
    });
    check(k.ok, "930k a team file whose statistics box is malformed is taken, the desk still on the team, and seals nothing, not even to the lead's box,"
      + " until a team file names a well-formed one" + (k.why ? ": " + k.why.split("\n")[0] : ""));
    /* A handover whose team file still names the former lead's statistics box, as one the old key's Studio wrote would: the box the
       last answer was sealed to, under another key, so statsBoxKept seals nothing more and the desk stays on the team. */
    const l = await proveOr("930l", "  kept = last.team === seal.team && last.box === seal.box && typeof last.keyId === \"string\" && last.keyId !== seal.keyId; /* plant:stats-box-kept */",
      "  /* plant:stats-box-kept */", async () => {
      const box = await joined(false);
      put(box.share, "etiuda-team.json", signed(box, { keyId: LEAD.keyId, public: LEAD.public, box: LEAD.box, stats: pubHex(S1.publicKey) }, lead.privateKey));
      adopt(box, "rolling-30", lead.privateKey, LEAD, 2);
      const before = openWith(box, S1.privateKey);
      const st = { format: 1, kind: "etiuda-team-handover", team: box.team, from: { keyId: LEAD.keyId, public: LEAD.public },
        to: { keyId: HEIR.keyId, public: HEIR.public }, sig: { alg: "Ed25519", keyId: LEAD.keyId } };
      st.sig.value = crypto.sign(null, box.D.api.handoverSignedBytes(st), lead.privateKey).toString("hex");
      put(box.share, "etiuda-team.json", signed(box, { keyId: HEIR.keyId, public: HEIR.public, box: LEAD.box, stats: pubHex(S1.publicKey) }, heir.privateKey, [st]));
      box.D.api.catalogChanged(box.D.win);
      put(box.share, "stats-span.json", spanDoc(box.D, "rolling-30", heir.privateKey, HEIR));
      box.D.api.catalogChanged(box.D.win);
      box.D.api.setStatsClock(CLOCK + 120000);
      await box.D.ask("etiuda:stats-write", pageBody(9));
      const after = openWith(box, S1.privateKey), use = box.D.api.teamUse();
      const x = { before: before ? before.catalogs[0].cards[0].n : null, after: after ? after.catalogs[0].cards[0].n : null, member: !!use && use.member === true };
      console.log("  --- 930l " + JSON.stringify(x));
      return x.before === 2 && x.after === 2 && x.member;
    });
    check(l.ok, "930l a team file after a handover that still names the former lead's statistics box, the box the last answer was sealed to,"
      + " seals nothing more, the desk still on the team" + (l.why ? ": " + l.why.split("\n")[0] : ""));
  }

  /* ---- 891b: one watch event ----------------------------------------------------------------------------------- */
  {
    const g = await prove("891b",
      "askStats(win, \"span\", judge());",
      "/* the ask */",
      async () => {
        const box = await joined(false);
        adopt(box, "rolling-30", lead.privateKey, LEAD, 2);
        const before = box.D.sent.filter(a => a[0] === "etiuda:stats-ask").length;
        put(box.share, "stats-span.json", spanDoc(box.D, "this-month", lead.privateKey, LEAD));
        box.D.api.catalogChanged(box.D.win);
        const asks = box.D.sent.filter(a => a[0] === "etiuda:stats-ask").length - before;
        const inner = openStats(box);
        const day = ymd(new Date(CLOCK));
        return asks === 1 && !!inner && inner.period.from === day.slice(0, 8) + "01" && inner.period.to === day;
      });
    check(g.ok, "891b a span change is answered inside that one watch event"
      + (g.why ? ": " + g.why.split("\n")[0] : ""));
  }

  /* ---- 891c: one write per two minutes, clock driven ----------------------------------------------------------- */
  {
    const g = await prove("891c",
      "if (!bypass && statsLastWrite && (now.getTime() - statsLastWrite) < STATS_PACE_MS) {",
      "if (false && !bypass && statsLastWrite && (now.getTime() - statsLastWrite) < STATS_PACE_MS) {",
      async () => {
        const box = await joined(false);
        adopt(box, "rolling-30", lead.privateKey, LEAD, 2);
        const first = fs.readFileSync(statsAt(box));
        const again = async (n) => box.D.ask("etiuda:stats-write", pageBody(n));
        const paced = await again(3);
        const still = Buffer.compare(first, fs.readFileSync(statsAt(box))) === 0;
        box.D.api.setStatsClock(CLOCK + 119999);
        await again(4);
        const inside = Buffer.compare(first, fs.readFileSync(statsAt(box))) === 0;
        box.D.api.setStatsClock(CLOCK + 120000);
        const landed = await again(5);
        const inner = openStats(box);
        return !!(paced && paced.paced && !paced.syncMs && paced.wait === 120000) && still && inside
          && !!(landed && landed.ok && landed.syncMs && landed.wait === 120000) && !!inner && inner.catalogs[0].cards[0].n === 5;
      });
    check(g.ok, "891c a burst of counts is sealed once per two-minute window, and the clock is driven rather than waited out"
      + (g.why ? ": " + g.why.split("\n")[0] : ""));
  }

  /* ---- 891d: nothing changed ------------------------------------------------------------------------------------ */
  {
    const g = await prove("891d",
      "if (key === statsWroteKey) { statsHeld = null; return { ok: true, unchanged: true, wait: statsPaceLeft(now) }; }",
      "if (false && key === statsWroteKey) { statsHeld = null; return { ok: true, unchanged: true, wait: statsPaceLeft(now) }; }",
      async () => {
        const box = await joined(false);
        adopt(box, "rolling-30", lead.privateKey, LEAD, 2);
        box.D.api.setStatsClock(CLOCK + 120000);
        const wrote = await box.D.ask("etiuda:stats-write", pageBody(4));
        const bytes = fs.readFileSync(statsAt(box));
        box.D.api.setStatsClock(CLOCK + 240000);
        const same = await box.D.ask("etiuda:stats-write", pageBody(4));
        return !!(wrote && wrote.ok && wrote.syncMs) && !!(same && same.unchanged && !same.syncMs)
          && Buffer.compare(bytes, fs.readFileSync(statsAt(box))) === 0;
      });
    check(g.ok, "891d the same figures are not sealed again, and an unchanged answer carries no new sync time"
      + (g.why ? ": " + g.why.split("\n")[0] : ""));
  }

  /* ---- 891e: the sealed answer opens to the ruled fields -------------------------------------------------------- */
  {
    const g = await prove("891e",
      "misses: c.misses | 0,",
      "misses: c.misses | 0, smuggled: \"kept\",",
      async () => {
        const box = await joined(false);
        adopt(box, "rolling-30", lead.privateKey, LEAD, 2);
        const raw = JSON.parse(fs.readFileSync(statsAt(box), "utf8"));
        const text = box.D.api.openStatsSealed(leadBox.privateKey, raw, box.me.id);
        const inner = JSON.parse(text);
        const day = ymd(new Date(CLOCK));
        const copy = JSON.parse(text);
        const hash = copy.hash;
        delete copy.hash;
        const hashOk = box.D.api.channelHash(copy) === hash;
        const keys = Object.keys(inner).sort().join(",");
        return raw.format === 1 && raw.kind === "etiuda-stats-sealed" && raw.team === box.team && raw.keyId === LEAD.keyId
          && raw.epoch === undefined && box.D.api.openSealed(box.key, raw) === null
          && keys === ruled && hashOk && JSON.stringify(inner).indexOf("smuggled") < 0
          && JSON.stringify(inner.catalogs[0].pairs) === JSON.stringify([{ from: "c-lamp", to: "c-wick", n: 4 }])
          && JSON.stringify(inner.use) === JSON.stringify({ id: "north-lamps", rev: 3 })
          && Object.keys(inner.catalogs[0]).join(",") === "id,rev,since,cards,intents,misses,langs,pairs"
          && inner.catalogs.length === 1 && inner.catalogs[0].id === "north-lamps" && inner.catalogs[0].rev === 3 && inner.catalogs[0].since === "2026-01-01"
          && /^d[0-9a-f]{32}$/.test(inner.desk) && inner.desk !== box.me.id
          && inner.period.from === shift(day, -29) && inner.period.to === day
          && inner.sync === day + " 12:00" && path.basename(path.dirname(statsAt(box))) === box.me.id;
      });
    check(g.ok, "891e the answer opens to exactly the ruled fields, pairs rebuilt, nothing smuggled"
      + (g.why ? ": " + g.why.split("\n")[0] : ""));
  }

  /* ---- 891f: no team key ---------------------------------------------------------------------------------------- */
  {
    const g = await prove("891f",
      "if (!got || !got.seal) return { ok: false };",
      "if (!got || !got.seal) { got = { seal: { box: \"3948cfe0ad1ddb695d780e59077195da6c56506b027329794ab02bca80815c4d\", team: \"t-aaaaaaaaaaaaaaaa\", epoch: 1, key: Buffer.alloc(32, 7), keyId: \"plant\", desk: \"k-abababababababab\" } }; }",
      async () => {
        const box = await joined(true);
        adopt(box, "rolling-30", lead.privateKey, LEAD, 2);
        const res = await box.D.ask("etiuda:stats-write", pageBody(2));
        return !(res && res.ok) && !fs.existsSync(statsAt(box)) && oldEstatOf(box).length === 0
          && estatOf(box).length === 0;
      });
    check(g.ok, "891f a desk with no team key writes no statistics file"
      + (g.why ? ": " + g.why.split("\n")[0] : ""));
  }

  /* ---- 891g: a stale epoch writes nothing ----------------------------------------------------------------------- */
  {
    const g = await prove("891g",
      "if (!use.member || use.stale || !use.seal) return null;",
      "if (!use.member || !use.seal) return null;",
      async () => {
        const box = await joined(false);
        adopt(box, "rolling-30", lead.privateKey, LEAD, 2);
        const before = fs.readFileSync(statsAt(box));
        const key2 = crypto.randomBytes(32);
        put(box.share, "etiuda-team.json", teamText(box.team, 2, [entry(box.D, box.me, key2, box.team, 2, "k-" + "cd".repeat(8))]));
        box.D.api.setStatsClock(CLOCK + 120000);
        const res = await box.D.ask("etiuda:stats-write", pageBody(7));
        const same = Buffer.compare(before, fs.readFileSync(statsAt(box))) === 0;
        const inner = openStats(box);
        return !(res && res.syncMs) && same && !!inner && inner.catalogs[0].cards[0].n === 2
          && box.D.api.openSealed(key2, JSON.parse(fs.readFileSync(statsAt(box), "utf8"))) === null;
      });
    check(g.ok, "891g a team file whose epoch the desk cannot open seals nothing, and the answer already written stays"
      + (g.why ? ": " + g.why.split("\n")[0] : ""));
  }

  /* ---- 891h: the old stats/ path -------------------------------------------------------------------------------- */
  {
    const g = await prove("891h",
      "const dest = path.join(dir, \"stats.estat\");\n  if (path.dirname(dest) !== dir || path.basename(dest) !== \"stats.estat\") return null;",
      "const dest = path.join(root, \"stats\", ensureDeskId() + \".estat\");\n  if (path.basename(dest) !== ensureDeskId() + \".estat\") return null;",
      async () => {
        const box = await joined(false);
        adopt(box, "rolling-30", lead.privateKey, LEAD, 2);
        const at = statsAt(box);
        return fs.existsSync(at) && path.basename(at) === "stats.estat" && oldEstatOf(box).length === 0;
      });
    check(g.ok, "891h the sealed answer is desks/<id>/stats.estat and the old stats/ path is never written"
      + (g.why ? ": " + g.why.split("\n")[0] : ""));
  }

  /* ---- 891i: closing flushes a held count ---------------------------------------------------------------------- */
  {
    const g = await prove("891i",
      "const bypass = why === \"span\" || why === \"midnight\" || why === \"close\";",
      "const bypass = why === \"span\" || why === \"midnight\";",
      async () => {
        const box = await joined(false);
        adopt(box, "rolling-30", lead.privateKey, LEAD, 2);
        const paced = await box.D.ask("etiuda:stats-write", pageBody(6));
        const held = openStats(box).catalogs[0].cards[0].n === 2;
        const closed = await box.D.ask("etiuda:stats-close", pageBody(6));
        const flushed = !!(closed && closed.ok && closed.syncMs) && openStats(box).catalogs[0].cards[0].n === 6;
        const pacedAgain = await box.D.ask("etiuda:stats-write", pageBody(8));
        box.D.api.flushHeldStats();
        return !!(paced && paced.paced) && held && flushed && !!(pacedAgain && pacedAgain.paced)
          && openStats(box).catalogs[0].cards[0].n === 8;
      });
    check(g.ok, "891i closing writes the counts held inside the two-minute window, and the shell flushes the same way"
      + (g.why ? ": " + g.why.split("\n")[0] : ""));
  }

  /* ---- 891j: midnight moves a rolling span --------------------------------------------------------------------- */
  {
    const g = await prove("891j",
      "askStats(statsWin, \"midnight\");",
      "/* askStats(statsWin, \"midnight\"); */",
      async () => {
        const late = new Date(2026, 3, 15, 23, 0, 0, 0);
        const next = new Date(2026, 3, 16, 0, 30, 0, 0);
        const box = await joined(false);
        box.D.api.setStatsClock(late.getTime());
        adopt(box, "rolling-30", lead.privateKey, LEAD, 2);
        const first = openStats(box);
        box.D.api.setStatsClock(next.getTime());
        box.D.api.statsPulse();
        const moved = openStats(box);
        const from0 = ymd(late), to1 = ymd(next);
        return !!first && first.period.to === from0 && first.period.from === shift(from0, -29)
          && !!moved && moved.period.to === to1 && moved.period.from === shift(to1, -29)
          && moved.catalogs[0].cards[0].n === 2;
      });
    check(g.ok, "891j a rolling span moves on at midnight, the clock driven, and the answer is sealed again for the new days"
      + (g.why ? ": " + g.why.split("\n")[0] : ""));
  }

  /* ---- 894a: an export after an epoch move is not sealed under the old key ------------------------------------- */
  {
    const g = await prove("894a",
      "const stale = cover.epoch !== epoch || epoch < (teamEpochSeen[team] || 0);",
      "const stale = cover.epoch < Math.max(epoch, teamEpochSeen[team] || 0);",
      async () => {
        const box = await joined(false);
        const signed = {
          format: 2, kind: "etiuda-catalog", id: "north-lamps", rev: 2, date: "2026-04-02", name: "North lamps",
          langs: [{ code: "en", label: "EN" }],
          tags: [{ id: "t-op", kind: "shelf", label: { en: "Openers" } }],
          cards: [{ id: "c-warm", shelf: "t-op", bodyShape: "plain", title: { en: "Warm opening" },
            body: { en: "The quay lamp is wrapped for the crossing." } }],
        };
        signed.sig = { alg: "Ed25519", keyId: LEAD.keyId };
        signed.sig.value = crypto.sign(null, Buffer.from(V2.v2SignedBytes(signed)), lead.privateKey).toString("hex");
        const env = box.D.api.sealCatalog(box.key, box.team, 1, JSON.stringify(signed));
        put(box.share, "lamps.ec", JSON.stringify(env, null, 1) + "\n");
        const read = await box.D.ask("etiuda:catalog-read", "lamps.ec");
        const handed = JSON.parse(read.text);
        const pin = box.D.api.signedSha(handed);
        const hex8 = crypto.createHash("sha256").update(String(handed.id)).digest("hex").slice(0, 8);
        const grown = (name) => {
          const doc = JSON.parse(read.text);
          delete doc.sig;
          doc.id = box.me.id + "-" + hex8;
          doc.rev = 1;
          doc.name = name;
          doc.grew = { id: handed.id, rev: handed.rev, sha: pin };
          doc.desk = { id: box.me.id, key: box.me.key, box: box.me.box };
          return doc;
        };
        const stem = "lamps-" + hex8;
        const file = path.join(ownPlace(box), stem + ".ec");
        const first = await box.D.ask("etiuda:branch-write", stem, JSON.stringify(grown("North lamps, first")));
        const env1 = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : null;
        const inner1 = env1 ? box.D.api.openSealed(box.key, env1) : null;
        const before = fs.existsSync(file) ? fs.readFileSync(file) : Buffer.alloc(0);
        const key2 = crypto.randomBytes(32);
        put(box.share, "etiuda-team.json", teamText(box.team, 2, [entry(box.D, box.me, key2, box.team, 2, "k-" + "ef".repeat(8))]));
        const second = await box.D.ask("etiuda:branch-write", stem, JSON.stringify(grown("North lamps, second")));
        const after = fs.readFileSync(file);
        const still = box.D.api.openSealed(box.key, JSON.parse(after.toString("utf8")));
        return !!(first && first.ok) && !!inner1 && inner1.indexOf("North lamps, first") >= 0
          && env1.epoch === 1 && !!(second && second.held) && !second.ok
          && Buffer.compare(before, after) === 0 && !!still && still.indexOf("North lamps, first") >= 0
          && still.indexOf("North lamps, second") < 0
          && box.D.api.openSealed(key2, JSON.parse(after.toString("utf8"))) === null;
      });
    check(g.ok, "894a an export after the epoch moves, while the old key is still the newest this desk holds, is not sealed, and the previous file still opens under that key"
      + (g.why ? ": " + g.why.split("\n")[0] : ""));
  }

  /* ---- 891l: the lead's box opens the file, and the team key does not ----------------------------------------- */
  {
    const g = await prove("891l",
      "const env = sealStatsLead(got.seal.box, got.seal.team, got.seal.keyId, got.seal.desk, JSON.stringify(out));",
      "const env = sealCatalog(got.seal.key, got.seal.team, got.seal.epoch, JSON.stringify(out));",
      async () => {
        const box = await joined(false);
        adopt(box, "rolling-30", lead.privateKey, LEAD, 2);
        const raw = JSON.parse(fs.readFileSync(statsAt(box), "utf8"));
        const stranger = crypto.generateKeyPairSync("x25519").privateKey;
        const text = box.D.api.openStatsSealed(leadBox.privateKey, raw, box.me.id);
        const moved = Object.assign({}, raw, { team: "t-" + "cd".repeat(8) });
        const extra = Object.assign({ note: "smuggled" }, raw);
        const keys = Object.keys(raw).join(",");
        return keys === "format,kind,team,keyId,enc,ct"
          && !!text && JSON.parse(text).catalogs[0].cards[0].n === 2
          && box.D.api.openSealed(box.key, raw) === null
          && box.D.api.openStatsSealed(stranger, raw, box.me.id) === null
          && box.D.api.openStatsSealed(leadBox.privateKey, raw, "k-" + "cd".repeat(8)) === null
          && box.D.api.openStatsSealed(leadBox.privateKey, moved, box.me.id) === null
          && box.D.api.openStatsSealed(leadBox.privateKey, extra, box.me.id) === null;
      });
    check(g.ok, "891l the file opens with the lead's private key and with no team key, and the team key does not open it"
      + (g.why ? ": " + g.why.split("\n")[0] : ""));
  }

  /* ---- 891m: no lead.box writes nothing, and it is said once --------------------------------------------------- */
  {
    const g = await prove("891m",
      "console.log(\"etiuda: statistics are not sealed: the team file names no box for the lead\");\n    }\n    return null;",
      "console.log(\"etiuda: statistics are not sealed: the team file names no box for the lead\");\n    }\n    return { seal: { box: \"3948cfe0ad1ddb695d780e59077195da6c56506b027329794ab02bca80815c4d\", team: use.seal.team, epoch: use.seal.epoch, key: use.seal.key, keyId: String(use.seal.lead.keyId), desk: me.id } };",
      async () => {
        const box = await joined(false);
        put(box.share, "etiuda-team.json", teamText(box.team, 1, [entry(box.D, box.me, box.key, box.team, 1)], false));
        adopt(box, "rolling-30", lead.privateKey, LEAD, 2);
        const again = await box.D.ask("etiuda:stats-write", pageBody(5));
        const lines = box.D.said.filter(l => l.indexOf("names no box for the lead") >= 0).length;
        return !fs.existsSync(statsAt(box)) && estatOf(box).length === 0 && !(again && again.ok) && lines === 1;
      });
    check(g.ok, "891m a team file with no lead.box writes nothing, and the desk says so once"
      + (g.why ? ": " + g.why.split("\n")[0] : ""));
  }

  /* ---- 891n: a lead.box changed outside the signature is not a team file -------------------------------------- */
  {
    const g = await prove("891n",
      "const teamCovered = doc;",
      "const teamCovered = doc && doc.lead ? Object.assign({}, doc, { lead: Object.assign({}, doc.lead) }) : doc;\n  if (teamCovered && teamCovered.lead) delete teamCovered.lead.box;",
      async () => {
        const box = await joined(false);
        const whole = JSON.parse(fs.readFileSync(path.join(box.share, "etiuda-team.json"), "utf8"));
        const changed = JSON.parse(JSON.stringify(whole));
        changed.lead.box = "ab".repeat(32);
        const bare = JSON.parse(JSON.stringify(whole));
        delete bare.lead.box;
        bare.sig = { alg: "Ed25519", keyId: LEAD.keyId };
        bare.sig.value = crypto.sign(null, Buffer.from(V2.v2SignedBytes(bare)), lead.privateKey).toString("hex");
        const added = JSON.parse(JSON.stringify(bare));
        added.lead.box = LEAD.box;
        const badShape = JSON.parse(JSON.stringify(whole));
        badShape.lead.box = "ZZ";
        badShape.sig = { alg: "Ed25519", keyId: LEAD.keyId };
        badShape.sig.value = crypto.sign(null, Buffer.from(V2.v2SignedBytes(badShape)), lead.privateKey).toString("hex");
        return box.D.api.teamWhole(whole) === true
          && box.D.api.teamWhole(bare) === true
          && box.D.api.teamWhole(changed) === false
          && box.D.api.teamWhole(added) === false
          && box.D.api.teamWhole(badShape) === false;
      });
    check(g.ok, "891n a lead.box changed outside the signature is refused, and the team file fails its check"
      + (g.why ? ": " + g.why.split("\n")[0] : ""));
  }

  /* ---- 891o: an answer keeps the reason of the ask it answers -------------------------------------------------- */
  {
    const g = await prove("891o",
      "const statsAsks = new Map();\nlet statsAskSeq = 0;\nfunction rememberStatsWhy(id, why) {\n  statsAsks.set(String(id), why || \"counts\");\n}\nfunction reasonForAsk(askId, forced) {\n  if (forced) return forced;\n  const id = typeof askId === \"string\" ? askId : \"\";\n  if (!id || !statsAsks.has(id)) return \"counts\";\n  const why = statsAsks.get(id);\n  statsAsks.delete(id);\n  return why || \"counts\";\n}",
      "let statsWhy = \"counts\";\nlet statsAskSeq = 0;\nfunction rememberStatsWhy(id, why) {\n  statsWhy = why || \"counts\";\n}\nfunction reasonForAsk(askId, forced) {\n  if (forced) return forced;\n  const why = statsWhy;\n  statsWhy = \"counts\";\n  return why || \"counts\";\n}",
      async () => {
        const start = new Date(2026, 3, 15, 23, 59, 0, 0).getTime();
        const box = await joined(false);
        box.D.api.setStatsClock(start);
        adopt(box, "rolling-30", lead.privateKey, LEAD, 2);
        const first = fs.readFileSync(statsAt(box));
        const queue = [];
        box.D.win.webContents.send = (ch, payload) => {
          box.D.sent.push([ch, payload]);
          if (ch === "etiuda:stats-ask") queue.push(payload);
        };
        put(box.share, "stats-span.json", spanDoc(box.D, "this-month", lead.privateKey, LEAD));
        box.D.api.catalogChanged(box.D.win);
        box.D.api.setStatsClock(start + 90000);
        box.D.api.statsPulse();
        if (queue.length !== 2 || !queue[0].id || queue[0].id === queue[1].id) return false;
        const flush = await box.D.ask("etiuda:stats-write", pageBody(9));
        if (!(flush && flush.paced && flush.why === "counts")) return false;
        if (Buffer.compare(first, fs.readFileSync(statsAt(box))) !== 0) return false;
        const deliver = (payload, n) => Promise.resolve(
          box.D.invoke["etiuda:stats-write"](eventFor(), pageBody(n), payload.id));
        const midRes = await deliver(queue[1], 4);
        const afterMid = openStats(box);
        const spanRes = await deliver(queue[0], 3);
        const afterSpan = openStats(box);
        const hostSrc = fs.readFileSync(path.join(ROOT, "src", "modules", "host.js"), "utf8");
        const preload = fs.readFileSync(path.join(ROOT, "shell", "preload.js"), "utf8");
        const pageOk = hostSrc.indexOf('sendStats(false, req && typeof req.id==="string" ? req.id : "")') >= 0
          && hostSrc.indexOf("setStatsFlush(()=>sendStats(false))") >= 0
          && hostSrc.indexOf("eLastSync") < 0
          && preload.indexOf("typeof askId === \"string\" ? askId : \"\"") >= 0;
        return pageOk && !!(midRes && midRes.why === "midnight" && midRes.syncMs)
          && !!(spanRes && spanRes.why === "span" && spanRes.syncMs)
          && !!afterMid && afterMid.catalogs[0].cards[0].n === 4
          && !!afterSpan && afterSpan.catalogs[0].cards[0].n === 3;
      });
    check(g.ok, "891o an answer is written for its own ask when delivery is late and reversed, and a flush in between takes nothing"
      + (g.why ? ": " + g.why.split("\n")[0] : ""));
  }

  /* ---- 891p: the Settings row is gone -------------------------------------------------------------------------- */
  {
    const settingsFile = path.join(ROOT, "src", "modules", "settings.js");
    const settingsGood = fs.readFileSync(settingsFile);
    const settingsHash = crypto.createHash("sha256").update(settingsGood).digest("hex");
    const settingsCopy = path.join(LAB, "settings-plant.js");
    fs.writeFileSync(settingsCopy, settingsGood);
    const rowGone = (settingsSrc) => {
      const hostSrc = fs.readFileSync(path.join(ROOT, "src", "modules", "host.js"), "utf8");
      const langSrc = fs.readFileSync(path.join(ROOT, "src", "modules", "ui-lang.js"), "utf8");
      return settingsSrc.indexOf('t("Last sync")') < 0 && settingsSrc.indexOf("eLastSync") < 0
        && settingsSrc.indexOf("lastSyncStamp") < 0
        && hostSrc.indexOf("eLastSync") < 0
        && langSrc.indexOf('"Last sync"') < 0;
    };
    const needle = 'row("name","user",t("Name customers see"),"",';
    const planted = settingsGood.toString("utf8").replace(needle,
      'row("lastsync","about",t("Last sync"),"",\'<span>1970-01-01</span>\'),\n    ' + needle);
    if (planted === settingsGood.toString("utf8")) throw new Error("plant missed: 891p");
    fs.writeFileSync(settingsCopy, planted);
    const red = !rowGone(fs.readFileSync(settingsCopy, "utf8"));
    fs.writeFileSync(settingsCopy, settingsGood);
    const back = crypto.createHash("sha256").update(fs.readFileSync(settingsCopy)).digest("hex");
    const treeSettings = crypto.createHash("sha256").update(fs.readFileSync(settingsFile)).digest("hex");
    const green = rowGone(fs.readFileSync(settingsFile, "utf8"));
    console.log("  red  891p " + (red ? "failed under the plant" : "STILL PASSED under the plant"));
    check(red && green && back === settingsHash && treeSettings === settingsHash,
      "891p the Settings row is gone, and so are the stored stamp and the string");
  }

  /* ---- 891q: the desk signs the answer, and a seal alone does not --------------------------------------------- */
  {
    const g = await prove("891q",
      "    out.sig = { alg: \"Ed25519\", keyId: got.seal.desk };\n    out.sig.value = branchSign(out, statsAnswerSignedBytes);\n    if (!/^[0-9a-f]{128}$/.test(out.sig.value)) return { ok: false };",
      "    /* the signature is not written */",
      async () => {
        const box = await joined(false);
        adopt(box, "rolling-30", lead.privateKey, LEAD, 2);
        const inner = openStats(box);
        if (!inner || !inner.sig) return false;
        const folder = box.me.id;
        const key = box.me.key;
        const bytes = box.D.api.statsAnswerSignedBytes(inner);
        const canonical = box.D.api.signedBytesOf(inner);
        const prefix = Buffer.from("etiuda-stats-answer\n", "utf8");
        if (Buffer.compare(bytes, Buffer.concat([prefix, canonical])) !== 0) return false;
        if (canonical.toString("utf8").indexOf(inner.sig.value) >= 0) return false;
        if (box.D.api.statsAnswerGenuine(inner, folder, key) !== true) return false;
        if (box.D.api.deskFileGenuine(inner, folder) !== false) return false;
        const fake = JSON.parse(JSON.stringify(inner));
        fake.catalogs[0].cards = [{ id: "c-lamp", n: 9999 }];
        delete fake.sig;
        const env = box.D.api.sealStatsLead(LEAD.box, box.team, LEAD.keyId, folder, JSON.stringify(fake));
        const opened = box.D.api.openStatsSealed(leadBox.privateKey, env, folder);
        if (!opened) return false;
        const forged = JSON.parse(opened);
        if (forged.catalogs[0].cards[0].n !== 9999 || box.D.api.statsAnswerGenuine(forged, folder, key) !== false) return false;
        const other = crypto.generateKeyPairSync("ed25519");
        const otherBox = crypto.generateKeyPairSync("x25519");
        const otherPub = pubHex(other.publicKey);
        const otherId = box.D.api.branchIdOf(otherPub);
        if (!otherId || otherId === folder) return false;
        const otherWho = { id: otherId, key: otherPub, box: pubHex(otherBox.publicKey) };
        put(box.share, "etiuda-team.json", teamText(box.team, 1, [
          entry(box.D, box.me, box.key, box.team, 1),
          entry(box.D, otherWho, box.key, box.team, 1),
        ]));
        const teamDoc = JSON.parse(fs.readFileSync(path.join(box.share, "etiuda-team.json"), "utf8"));
        const listed = Array.isArray(teamDoc.roster) && teamDoc.roster.some(x => x && x.desk && x.desk.id === otherId && x.desk.key === otherPub);
        if (!listed || box.D.api.teamWhole(teamDoc) !== true) return false;
        const signAs = (keyId, priv) => {
          const doc = JSON.parse(JSON.stringify(inner));
          doc.sig = { alg: "Ed25519", keyId: keyId };
          doc.sig.value = crypto.sign(null, box.D.api.statsAnswerSignedBytes(doc), priv).toString("hex");
          return doc;
        };
        const impersonated = signAs(folder, other.privateKey);
        if (box.D.api.statsAnswerGenuine(impersonated, folder, key) !== false) return false;
        if (box.D.api.statsAnswerGenuine(impersonated, folder, otherPub) !== false) return false;
        const theirs = signAs(otherId, other.privateKey);
        if (box.D.api.statsAnswerGenuine(theirs, otherId, otherPub) !== true) return false;
        if (box.D.api.statsAnswerGenuine(theirs, folder, key) !== false) return false;
        if (box.D.api.statsAnswerGenuine(theirs, folder, otherPub) !== false) return false;
        const asDesk = JSON.parse(JSON.stringify(inner));
        asDesk.sig = { alg: "Ed25519", keyId: folder };
        asDesk.sig.value = box.D.api.branchSign(asDesk);
        if (!/^[0-9a-f]{128}$/.test(String(asDesk.sig.value))) return false;
        if (box.D.api.statsAnswerGenuine(asDesk, folder, key) !== false) return false;
        const tampered = JSON.parse(JSON.stringify(inner));
        tampered.catalogs[0].cards[0].n = 9999;
        return box.D.api.statsAnswerGenuine(tampered, folder, key) === false;
      });
    check(g.ok, "891q the desk signs the answer inside the seal, a forged seal opens and fails that check, and another desk's key does not pass for this folder"
      + (g.why ? ": " + g.why.split("\n")[0] : ""));
  }

  /* ---- 559a: any whole days the desk keeps ----------------------------------------------------- */
  {
    const day = "2026-04-15";
    const sig = { alg: "Ed25519", keyId: "quay-lead", value: "ab".repeat(64) };
    const textOf = (span) => {
      const doc = { format: 1, kind: "etiuda-stats-span", sig: sig };
      if (span !== undefined) doc.span = span;
      return JSON.stringify(doc);
    };
    const at = (api, span, ymd) => {
      const parts = ymd.split("-").map(Number);
      return api.spanPeriod(span, new Date(parts[0], parts[1] - 1, parts[2], 12, 0, 0, 0));
    };
    const same = (got, from, to) => !!got && got.from === from && got.to === to;
    const box = await joined(false);
    const api = box.D.api;
    const misses = [];
    const accept = (span, from, to, ymd) => {
      const on = ymd || day;
      const doc = api.spanDocument(textOf(span));
      if (!doc || doc.span !== span) misses.push(span + " on " + on + " was not read");
      const got = at(api, span, on);
      if (!same(got, from, to)) misses.push(span + " on " + on + " is " + JSON.stringify(got));
    };
    const refuse = (span, label) => {
      const name = label || JSON.stringify(span);
      if (api.spanDocument(textOf(span)) !== null) misses.push(name + " was read");
      if (at(api, span, day) !== null) misses.push(name + " had a period");
    };
    accept("rolling-1", day, day);
    accept("rolling-7", "2026-04-09", day);
    accept("rolling-30", "2026-03-17", day);
    accept("rolling-400", "2025-03-12", day);
    accept("this-month", "2026-04-01", day);
    accept("last-month", "2025-12-01", "2025-12-31", "2026-01-15");
    accept("range-2026-04-01-2026-04-10", "2026-04-01", "2026-04-10");
    accept("range-2020-01-01-2030-01-01", "2025-03-12", day);
    accept("range-2025-03-12-2025-03-12", "2025-03-12", "2025-03-12");
    refuse("rolling-0");
    refuse("rolling-401");
    refuse("rolling-07");
    refuse("rolling-x");
    refuse("range-2026-04-10-2026-04-01");
    refuse("range-2026-02-28-2026-02-30");
    refuse("last-months");
    refuse("");
    refuse(undefined, "an empty span");
    const beforeWindow = "range-2020-01-01-2025-03-11";
    const ahead = "range-2026-04-16-2026-05-01";
    if (!api.spanDocument(textOf(beforeWindow)) || at(api, beforeWindow, day) !== null) misses.push("a range before the kept window");
    if (!api.spanDocument(textOf(ahead)) || at(api, ahead, day) !== null) misses.push("a range after today");
    const late = new Date(2026, 3, 15, 23, 0, 0, 0);
    const next = new Date(2026, 3, 16, 0, 30, 0, 0);
    const sealed = (span, from, to) => {
      box.D.api.setStatsClock(late.getTime());
      adopt(box, span, lead.privateKey, LEAD, 2);
      const first = openStats(box);
      box.D.api.setStatsClock(next.getTime());
      box.D.api.statsPulse();
      const moved = openStats(box);
      if (!first || !same(first.period, from, to)) misses.push(span + " before midnight " + JSON.stringify(first && first.period));
      return moved;
    };
    const rolled = sealed("rolling-7", "2026-04-09", "2026-04-15");
    if (!same(rolled && rolled.period, "2026-04-10", "2026-04-16")) misses.push("rolling-7 after midnight " + JSON.stringify(rolled && rolled.period));
    const held = sealed("range-2026-04-01-2026-04-10", "2026-04-01", "2026-04-10");
    if (!same(held && held.period, "2026-04-01", "2026-04-10")) misses.push("a range end moved " + JSON.stringify(held && held.period));
    const clipped = sealed("range-2020-01-01-2026-04-10", "2025-03-12", "2026-04-10");
    if (!same(clipped && clipped.period, "2025-03-13", "2026-04-10")) misses.push("a clipped start " + JSON.stringify(clipped && clipped.period));
    check(misses.length === 0, "559a a span of whole days the desk keeps, and a range end stays put at midnight"
      + (misses.length ? ": " + misses[0] : ""));
  }

  /* ---- 559b: a range counts only the days the desk still holds -------------------------------- */
  {
    const g = await prove("559b",
      "  const oldest = statsShiftYmd(today, 1 - SPAN_DAYS_KEPT); /* plant:span-range-clip */\n"
        + "  const from = shape.from > oldest ? shape.from : oldest;\n"
        + "  const to = shape.to < today ? shape.to : today;\n"
        + "  if (from > to) return null;\n"
        + "  return { from: from, to: to };",
      "  return { from: shape.from, to: shape.to }; /* plant:span-range-clip */",
      async () => {
        const box = await joined(false);
        const when = new Date(CLOCK);
        box.D.api.setStatsClock(CLOCK);
        adopt(box, "range-2020-01-01-2030-01-01", lead.privateKey, LEAD, 2);
        const inner = openStats(box);
        if (!inner || inner.period.from !== "2025-03-12" || inner.period.to !== "2026-04-15") return false;
        if (box.D.api.spanPeriod("range-2020-01-01-2025-03-11", when) !== null) return false;
        if (box.D.api.spanPeriod("range-2026-04-16-2026-05-01", when) !== null) return false;
        return true;
      });
    check(g.ok, "559b a range is counted only for the days the desk still holds, and the answer says which"
      + (g.why ? ": " + g.why.split("\n")[0] : ""));
  }

  /* ---- the answer for every catalog, from the day of joining on ------------------------------------------------- */
  {
    const part = (id, n, more) => Object.assign({ id: id, since: "2026-01-01", cards: [{ id: "c-" + id, n: n, at: "2026-04-02" }], intents: [], misses: 0, langs: { en: n } }, more || {});
    const page = (parts, use, from) => JSON.stringify({ engine: "2.0.0", period: { from: from || "2026-04-15", to: "2026-04-15" }, use: use === undefined ? { id: "north-lamps", rev: 3 } : use, catalogs: parts });
    const TWO = ["north-lamps", "quay-board"];
    const spanOn = (box, text, span) => {
      put(box.share, "stats-span.json", spanDoc(box.D, span || "rolling-30", lead.privateKey, LEAD));
      box.D.setPage(typeof text === "function" ? text : () => text);
      box.D.api.catalogChanged(box.D.win);
    };
    const told = (name, says, g) => check(g.ok, name + " " + says + (g.why ? ": " + g.why.split("\n")[0] : ""));
    const lastAsk = box => (box.D.sent.filter(a => a[0] === "etiuda:stats-ask").pop() || [])[1];
    const since = box => (JSON.parse(fs.readFileSync(path.join(box.D.ud, "desk.json"), "utf8")).teamSince || {})[box.team];
    /* A catalog under `id` signed by `who`, or by nobody, put where this desk holds its catalogs. */
    const held = (box, name, id, who) => {
      const doc = { format: 2, kind: "etiuda-catalog", id: id, rev: 1, date: "2026-04-02", name: "Held", langs: [{ code: "en", label: "EN" }],
        tags: [{ id: "t-op", kind: "shelf", label: { en: "Openers" } }], cards: [{ id: "c-own", shelf: "t-op", bodyShape: "plain", title: { en: "Own" }, body: { en: "Own words." } }] };
      if (who) {
        doc.sig = { alg: "Ed25519", keyId: who.keyId };
        doc.sig.value = crypto.sign(null, Buffer.from(V2.v2SignedBytes(doc)), who === LEAD ? lead.privateKey : other.privateKey).toString("hex");
      }
      const at = path.join(relayMirrorOf(box.D.ud, box.team), name);
      fs.writeFileSync(at, JSON.stringify(doc));
      return { at: at, pin: box.D.api.signedSha(doc) };
    };
    const ownPins = async box => (await box.D.ask("etiuda:team-join", "content")).ownPins;
    /* The same desk started again, its page answering nothing until a leg says so. */
    const again = box => { box.D = Object.assign(loadDesk(box.D.ud), { share: box.share }); box.D.win.webContents.send = (ch, p) => { box.D.sent.push([ch, p]); }; return box; };

    told("sp1", "two catalogs are both reported, by id, each with its own counts, and the one in use is named apart",
      await prove("sp1", "  return Array.from(out.values()).sort(", "  return Array.from(out.values()).slice(0, 1).sort(", async () => {
        const box = await joined(false, { catalogs: TWO });
        spanOn(box, page([part("quay-board", 5), part("north-lamps", 2)]));
        const d = openStats(box), ask = lastAsk(box);
        return !!d && JSON.stringify(d.catalogs.map(c => [c.id, c.rev, c.cards[0].n])) === JSON.stringify([["north-lamps", 3, 2], ["quay-board", 0, 5]])
          && d.use.id === "north-lamps" && !("cards" in d) && !("catalog" in d) && ask.catalogs.join() === TWO.join();
      }));

    told("sp1b", "suggestions taken are not in the answer, and make no entry by themselves",
      await prove("sp1b", "  if (pairs.length) out.pairs = pairs;\n", "  if (pairs.length) out.pairs = pairs;\n  if (c.suggestTaken) out.suggestTaken = c.suggestTaken;\n", async () => {
        const box = await joined(false, { catalogs: TWO });
        spanOn(box, page([part("north-lamps", 2, { suggestTaken: 3, suggestOpen: 4 }), { id: "quay-board", since: "2026-01-01", cards: [], intents: [], misses: 0, langs: {}, suggestTaken: 3, suggestOpen: 4 }]));
        const d = openStats(box);
        return !!d && d.catalogs.length === 1 && d.catalogs[0].cards[0].n === 2 && JSON.stringify(d).indexOf("suggest") < 0;
      }));

    told("sp2", "a catalog the team never offered, and one marked Private under a listed id, are nowhere in the answer, in use or not",
      await prove("sp2", "out.has(c.id) || !may.may(c.id)) return; /* plant:pcm-stats-whole */", "out.has(c.id)) return; /* plant:pcm-stats-whole */", async () => {
        const box = await joined(false, { catalogs: TWO });
        /* A personal catalog under the listed id, held in the folder and signed by nobody. */
        const own = { format: 2, kind: "etiuda-catalog", id: "quay-board", rev: 1, date: "2026-04-02", name: "Mine", langs: [{ code: "en", label: "EN" }],
          tags: [{ id: "t-op", kind: "shelf", label: { en: "Openers" } }], cards: [{ id: "c-own", shelf: "t-op", bodyShape: "plain", title: { en: "Own" }, body: { en: "Own words." } }] };
        fs.writeFileSync(path.join(relayMirrorOf(box.D.ud, box.team), "mine.ec"), JSON.stringify(own));
        const v = await box.D.ask("etiuda:team-join", "private", "quay-board", "on");
        spanOn(box, page([part("north-lamps", 2), part("quay-board", 5), part("my-notes", 7)], { id: "my-notes", rev: 1 }));
        const d = openStats(box), t = JSON.stringify(d);
        return v.private.indexOf("quay-board") >= 0 && !!d && d.catalogs.length === 1 && !("use" in d) && ["quay-board", "my-notes"].every(x => t.indexOf(x) < 0)
          && lastAsk(box).catalogs.join() === "north-lamps";
      }));

    const dayRun = async () => {
      const today = ymd(new Date(CLOCK)), next = shift(today, 1), counted = (...ds) => ({ "eabc~Stats": JSON.stringify({ days: Object.fromEntries(ds.map(d => [d, { c: {}, m: 1 }])) }) }), ahead = shift(today, 3);
      const out = {};
      for (const [name, more, want, not] of [["quiet", { since: "", keys: counted(shift(today, -1)) }, today, []], ["counted today", { since: "", keys: counted(today) }, next, []],
        ["days ahead", { since: "", keys: counted(ahead) }, today, [ahead]], ["today and days ahead", { since: "", keys: counted(ahead, next, today) }, next, [next, ahead]],
        ["set under a fast clock", { since: ahead, keys: counted(next, shift(ahead, 1)) }, today, [next]],
        ["unread", { since: "yesterday" }, today, []], ["counts unread", { since: "", keys: { eDays: "{" } }, next, []]]) {
        const box = await joined(false, more);
        spanOn(box, pageBody(2));
        const old = openStats(box);
        box.D.setPage(() => { const p = JSON.parse(pageBody(2)); Object.assign(p.period, { from: lastAsk(box).from, not: lastAsk(box).not }); return JSON.stringify(p); });
        box.D.api.setStatsClock(CLOCK + 120000);
        const early = await box.D.ask("etiuda:stats-write", page([part("north-lamps", 9)], undefined, shift(want, -1)));
        box.D.api.catalogChanged(box.D.win);
        const d = openStats(box), ask = lastAsk(box);
        out[name] = JSON.stringify(since(box)) === JSON.stringify({ from: want, not: not }) && ask.from === want && JSON.stringify(ask.not) === JSON.stringify(not) && !(early && early.ok) && !!d && d.catalogs[0].since === want && d.period.from === shift(today, -29)
          && ((want === today && !not.length) || old === null);
      }
      console.log("  --- sp3 " + JSON.stringify(out));
      return Object.values(out).every(Boolean);
    };
    told("sp3", "the first day sent is the day of joining, or the next where that day had counts: the page is asked from it, since is never earlier, and counts from an earlier day are not written",
      await prove("sp3", "    since: ymdReal(c.since) && c.since > first ? c.since : first, /* plant:stats-since */", "    since: c.since, /* plant:stats-since */", dayRun));
    told("sp3b", "and counts the page summed from before it are refused",
      await prove("sp3b", "  if (first && !(data.period", "  if (false && !(data.period", dayRun));
    told("sp3c", "and the days already counted from it on, made while the clock stood ahead, are named to the page and never counted, and hold nothing else back",
      await prove("sp3c", "Array.from(held).filter(d => d >= from &&", "Array.from(held).filter(d => false &&", dayRun));
    told("sp3d", "and a first day set while the clock stood ahead is set again once it lies later than tomorrow",
      await prove("sp3d", "  if (was && was.from <= statsShiftYmd(channelYmd(statsNow()), 1)) return;", "  if (was) return;", dayRun));

    told("sp4", "a desk taken off the roster and let in again sends nothing of the days between, and one that leaves keeps no first day",
      await prove("sp4", "    if (teamSince[team]) { delete teamSince[team]; persistDeskEnvelope(); }\n", "", async () => {
        const box = await joined(false);
        spanOn(box, pageBody(2));
        const was = since(box), mate = Object.assign({}, box.me);
        put(box.share, "etiuda-team.json", teamText(box.team, 2, []));
        box.D.api.catalogChanged(box.D.win);
        const off = since(box);
        box.D.api.setStatsClock(CLOCK + 9 * 864e5);
        put(box.share, "etiuda-team.json", teamText(box.team, 3, [entry(box.D, mate, box.key, box.team, 3)]));
        box.D.api.catalogChanged(box.D.win);
        const back = since(box);
        box.D.api.forgetLead(box.team);
        return was.from === "2025-01-01" && off === undefined && back.from === shift(ymd(new Date(CLOCK)), 9) && since(box) === undefined;
      }));

    told("sp9", "a personal catalog under an id the team lists is named to the page as not the team's, and so is a copy grown from it",
      await prove("sp9", "h.row.own = own(pin, 8);", "h.row.own = false;", async () => {
        const box = await joined(false), mine = held(box, "mine.ec", "north-lamps"), at = path.join(relayMirrorOf(box.D.ud, box.team), "copy.ec");
        const copy = Object.assign(JSON.parse(fs.readFileSync(mine.at, "utf8")), { id: "k-0123456789abcdef-1a2b3c4d", grew: { id: "north-lamps", rev: 1, sha: mine.pin } });
        fs.writeFileSync(at, JSON.stringify(copy));
        held(box, "north.ec", "north-lamps", LEAD);
        return (await ownPins(box)).join() === [mine.pin, box.D.api.signedSha(copy)].sort().join();
      }));

    told("sp10", "while the team file is ahead of the key, or its folder away, no catalog is said not to be the team's",
      await prove("sp10", "ownPins: use && !use.stale ?", "ownPins: use ?", async () => {
        const box = await joined(false), mine = held(box, "mine.ec", "north-lamps"), here = relayMirrorOf(box.D.ud, box.team);
        const known = await ownPins(box);
        put(box.share, "etiuda-team.json", teamText(box.team, 2, [entry(box.D, box.me, crypto.randomBytes(32), box.team, 2, "k-" + "ab".repeat(8))]));
        box.D.api.catalogChanged(box.D.win);
        const ahead = await ownPins(box);
        fs.renameSync(here, here + "-off");
        const away = await ownPins(box);
        again(box);
        const start = await ownPins(box);
        return known.join() === mine.pin && [ahead, away, start].every(v => Array.isArray(v) && !v.length);
      }));

    told("sp11", "an edition signed by the lead before a handover, by an author since taken off the team, or by a key the team file does not name yet is not said to be a person's own, and one this desk signed is",
      await prove("sp11", "h.row.own = own(pin, 8);", "h.row.own = !h.row.team;", async () => {
        const out = [];
        for (const kept of [t => ({ teamWas: { [t]: [OTHER] } }), () => ({ catalogRevs: { "north-lamps": { [OTHER.public]: 1 } } }), () => ({})]) {
          const box = await joined(false, { kept: kept });
          held(box, "theirs.ec", "north-lamps", OTHER);
          out.push((await ownPins(box)).length);
        }
        const box = await joined(false), mine = held(box, "mine.ec", "north-lamps"), doc = JSON.parse(fs.readFileSync(mine.at, "utf8"));
        doc.desk = { id: box.me.id, key: box.me.key, box: box.me.box };
        doc.sig = { alg: "Ed25519", keyId: box.me.id };
        doc.sig.value = box.D.api.branchSign(doc);
        fs.writeFileSync(mine.at, JSON.stringify(doc));
        out.push((await ownPins(box)).join() === box.D.api.signedSha(doc));
        return out.join() === "0,0,0,true";
      }));

    told("sp12", "a count that lands while the team file is ahead of the key is asked for again once the key is here",
      await prove("sp12", "if (!may.on) statsAsked = \"\";", "", async () => {
        const box = await joined(false);
        spanOn(box, pageBody(2));
        const next = crypto.randomBytes(32);
        put(box.share, "etiuda-team.json", teamText(box.team, 2, [entry(box.D, box.me, next, box.team, 2, "k-" + "ab".repeat(8))]));
        box.D.api.catalogChanged(box.D.win);
        box.D.api.setStatsClock(CLOCK + 120000);
        box.D.setPage(() => pageBody(5));
        const lost = await box.D.ask("etiuda:stats-write", pageBody(5)), before = openStats(box).catalogs[0].cards[0].n;
        put(box.share, "etiuda-team.json", teamText(box.team, 2, [entry(box.D, box.me, next, box.team, 2)]));
        box.D.api.catalogChanged(box.D.win);
        return !!lost && lost.ok === false && before === 2 && openStats(box).catalogs[0].cards[0].n === 5;
      }));

    /* `busy`: files another program holds, whose reads are refused. */
    const busy = new Set(), cjsFs = nodeRequire("node:fs"), realRead = cjsFs.readFileSync;
    cjsFs.readFileSync = (f, ...a) => {
      if (typeof f === "string" && busy.has(path.resolve(f))) throw Object.assign(new Error("EBUSY"), { code: "EBUSY" });
      return realRead(f, ...a);
    };
    try {
      told("sp13", "a catalog whose held file cannot be read stays out until it can, and no other does",
        await prove("sp13", "if (unread && ", "if (false && ", async () => {
          busy.clear();
          const box = await joined(false, { catalogs: TWO }), mine = held(box, "mine.ec", "quay-board"), ids = () => (openStats(box) || { catalogs: [] }).catalogs.map(c => c.id).join();
          const pass = () => box.D.api.catalogChanged(box.D.win), text = page([part("north-lamps", 2), part("quay-board", 5)]);
          spanOn(box, text);
          const read = ids();
          busy.add(path.resolve(mine.at)); pass();
          await box.D.ask("etiuda:stats-write", text);
          const known = ids() + "|" + lastAsk(box).catalogs.join();
          busy.clear(); fs.unlinkSync(mine.at); pass();
          return read === "north-lamps" && known === "north-lamps|north-lamps" && ids() === TWO.join();
        }));
      told("sp13b", "a file whose catalog was never read holds nothing back, nor does a folder named as a catalog",
        await prove("sp13b", "if (unread && ", "if (unread) unread.push(\"quay-board\");\n      if (unread && ", async () => {
          const out = [];
          for (const how of ["file", "folder"]) {
            busy.clear();
            const box = await joined(false, { catalogs: TWO }), at = path.join(relayMirrorOf(box.D.ud, box.team), "old.ec");
            if (how === "folder") fs.mkdirSync(at); else { fs.writeFileSync(at, "{}"); busy.add(path.resolve(at)); }
            spanOn(box, page([part("north-lamps", 2), part("quay-board", 5)]));
            out.push(lastAsk(box).catalogs.join() + "|" + (openStats(box) || { catalogs: [] }).catalogs.map(c => c.id).join());
          }
          return out.every(v => v === TWO.join() + "|" + TWO.join());
        }));
    } finally { cjsFs.readFileSync = realRead; }

    told("sp5", "a catalog that may no longer be named leaves the answer on the share at the first pass after a restart, before the page has said anything",
      await prove("sp5", "  withdrawPrivateStats(judge); /* plant:stats-withdraw-pass */", "  /* plant:stats-withdraw-pass */", async () => {
        const box = await joined(false, { catalogs: TWO });
        spanOn(box, page([part("north-lamps", 2), part("quay-board", 5)]));
        const before = openStats(box);
        again(box);
        put(box.share, "etiuda-team.json", teamText(box.team, 1, [entry(box.D, box.me, box.key, box.team, 1)], true, ["north-lamps"]));
        box.D.api.catalogChanged(box.D.win);
        const mid = openStats(box), gone = !fs.existsSync(statsAt(box)), ask = lastAsk(box);
        box.D.invoke["etiuda:stats-write"](eventFor(), page([part("north-lamps", 2)]), ask && ask.id);
        const after = openStats(box);
        return !!before && before.catalogs.length === 2 && (gone || JSON.stringify(mid).indexOf("quay-board") < 0) && !!after && after.catalogs.map(c => c.id).join() === "north-lamps";
      }));

    told("sp8", "a page that has loaded again, as at every change of catalog, is asked again, and its next counts are written",
      await prove("sp8", "  if (loaded) statsAsked = \"\";\n", "", async () => {
        const box = await joined(false);
        spanOn(box, pageBody(2));
        const asks = () => box.D.sent.filter(a => a[0] === "etiuda:stats-ask").length, was = asks();
        box.D.api.tryLiveStats(box.D.win);
        const still = asks() === was;
        box.D.api.setStatsClock(CLOCK + 120000);
        box.D.setPage(() => pageBody(6));
        box.D.api.tryLiveStats(box.D.win, true);
        return still && asks() === was + 1 && openStats(box).catalogs[0].cards[0].n === 6;
      }));

    told("sp6", "an answer the relay would refuse for its size loses whole entries, the least used first and the one in use last, and says so",
      await prove("sp6", "> max) { /* plant:stats-bound */", "> max * 4) { /* plant:stats-bound */", async () => {
        const wire = nodeRequire("../shell/relay/blob.cjs");
        const many = (id, rows, n) => part(id, 1, { cards: Array.from({ length: rows }, (_, i) => ({ id: String(i).padStart(200, "c"), n: n })) });
        const box = await joined(false, { catalogs: ["busy-board", "north-lamps", "quiet-board"] });
        spanOn(box, page([many("busy-board", 30000, 2), many("north-lamps", 30000, 1), many("quiet-board", 30000, 1)]));
        const d = openStats(box), text = fs.readFileSync(statsAt(box), "utf8");
        let step = wire.PAD_FLOOR;
        while (step < 4 + Buffer.byteLength(JSON.stringify({ kind: "file", path: "desks/" + box.me.id + "/stats.estat", body: text }))) step *= 2;
        spanOn(box, page([part("north-lamps", 2)]), "this-month");
        const small = openStats(box);
        return !!d && d.cut === true && d.catalogs.map(c => c.id).join() === "busy-board,north-lamps" && step + wire.TAG_BYTES <= wire.BLOB_MAX && !!small && !("cut" in small);
      }));

    told("sp7", "the same counts sent with their catalogs and rows in another order are not written again",
      await prove("sp7", "    cards: cardCounts(c.cards).sort(byId),", "    cards: cardCounts(c.cards),", async () => {
        const box = await joined(false, { catalogs: TWO });
        const rows = [{ id: "c-a", n: 1 }, { id: "c-b", n: 2 }], a = part("north-lamps", 1, { cards: rows }), b = part("quay-board", 5);
        spanOn(box, page([a, b]));
        const bytes = fs.readFileSync(statsAt(box));
        box.D.api.setStatsClock(CLOCK + 120000);
        const r = await box.D.ask("etiuda:stats-write", page([b, Object.assign({}, a, { cards: rows.slice().reverse() })]));
        return !!r && r.unchanged === true && Buffer.compare(bytes, fs.readFileSync(statsAt(box))) === 0;
      }));
  }

  const tree = crypto.createHash("sha256").update(shellText(WORK)).digest("hex");
  const copy = crypto.createHash("sha256").update(shellText(COPY)).digest("hex");
  check(tree === GOOD_HASH && copy === GOOD_HASH,
    "891k the worktree source and the copy were restored to " + GOOD_HASH.slice(0, 16));
} catch (e) {
  console.log("  FAIL the leg did not finish: " + (e && e.stack || e));
  try { shellWrite(COPY, GOOD); } catch { /* the copy is disposable */ }
  failed++;
} finally {
  try { fs.rmSync(LAB, { recursive: true, force: true }); } catch { /* the temp folder's own to clear */ }
}
console.log("#counts checks=" + asserted + " failed=" + failed + " expected=" + EXPECTED);
if (asserted < EXPECTED) {
  console.log("SUITE DID NOT COMPLETE: " + asserted + " of " + EXPECTED + " checks ran");
  process.exit(78);
}
process.exit(Math.min(failed, 63));
