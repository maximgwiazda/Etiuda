/* A COMPANY PROXY: the shell's calls answer a proxy's sign-in, and the relay's socket goes through the proxy Chromium names
 * (shell/proxy-net.cjs, and its wiring in shell/main.js). Node only, no window, nothing outside a lab folder in the temp
 * directory: the proxies, the relay's socket server and Electron's net are stand-ins made here, every credential is
 * invented, and no system proxy setting, registry key or credential store is read or written.
 *
 *   p1  Chromium's proxy list is read into entries (DIRECT, PROXY, the rest kept by type).
 *   p2  the asker: a server's challenge is cancelled unasked; a proxy's is asked once per proxy however many calls wait,
 *       the answer is held for later calls, a refused answer is asked again, "Not now" holds, and a call waits a bounded time;
 *       an answer given for one scheme is never handed to a challenge of another, nor dropped when a Basic one is refused;
 *       a challenge's host and resolveProxy's name for the same proxy are one key, an IPv6 address bracketed or not.
 *   p3  fetchThrough is net.fetch with a login listener: a stand-in of Electron's request, which cancels a challenge when
 *       nothing listens, is answered from the asker, and the answer's body and status arrive as a Response.
 *   p4  the CONNECT tunnel through a stand-in proxy asking Basic: no answer and a wrong one are refused with the schemes,
 *       the right one opens; a proxy asking only Windows sign-in names its schemes; a 403 is a refusal; an answer given
 *       for Digest or Windows sign-in goes on no CONNECT, even to a proxy whose 407 offers Basic beside them.
 *   p5  the WebSocket client inside: the handshake's accept is checked, fragments join, a ping is answered, a masked
 *       frame from the server ends it, and its own frames are masked.
 *   p6  proxiedConnect end to end: through the proxy with the held answer the relay's socket opens and carries text; DIRECT
 *       takes the runtime's own socket; a proxy asking Windows sign-in or a SOCKS proxy closes it unopened, said once; a
 *       lookup with no answer in time, refused or naming nothing closes it unopened and never goes direct; the list is
 *       walked in order, past a proxy that cannot be reached or one of a type it does not speak, never to a DIRECT after
 *       the latter, and a proxy that answers ends the walk; with the
 *       platform's own TLS, a relay certificate no root signs closes it unopened, said once.
 *   p7  shell/main.js: every call goes through deskFetch, deskFetch hands the asker's listener, and relayConnect asks the
 *       session's resolveProxy and takes proxiedConnect.
 *   p8  each plant lifted (or, for the TLS check, rewritten) turns its own case red; skipped under ETIUDA_PLANTS=off.
 *
 *     node tests/proxy-net.mjs        exit code is the number of failed checks, capped at 63
 */
import fs from "node:fs";
import os from "node:os";
import net from "node:net";
import tls from "node:tls";
import path from "node:path";
import crypto from "node:crypto";
import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { shellText, fileOf } from "./shell-code.cjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SELF = fileURLToPath(import.meta.url);
const nodeRequire = createRequire(import.meta.url);
const NET_FILE = process.env.PROXY_NET_FILE || path.join(ROOT, "shell", "proxy-net.cjs");
const MAIN_FILE = process.env.PROXY_MAIN_FILE || path.join(ROOT, "shell", "main.js");
const ONLY = process.env.PROXY_NET_ONLY || "";
const PLANTS_OFF = process.env.ETIUDA_PLANTS === "off";
const USER = "proxy-person", PASS = "invented-" + crypto.randomBytes(4).toString("hex");
const WS_GUID = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11";

let ran = 0, failed = 0;
const quiet = !!ONLY;
function check(ok, what) {
  ran++;
  if (!ok) failed++;
  if (!quiet || !ok) console.log((ok ? "  ok   " : "  FAIL ") + what);
}
const want = id => !ONLY || ONLY.split(",").includes(id);
const sleep = ms => new Promise(r => setTimeout(r, ms));
const tick = () => new Promise(r => setImmediate(r));

let P;
try { P = nodeRequire(NET_FILE); } catch (e) { P = null; console.log("  FAIL shell/proxy-net.cjs could not be loaded: " + String(e && e.message || e).split("\n")[0]); }

/* ---- stand-ins ---------------------------------------------------------------------------------------------------- */

/* A CONNECT proxy on 127.0.0.1. `mode` "basic" asks Basic of USER:PASS, "mixed" offers Negotiate, NTLM and Basic and opens
   on that Basic answer, "windows" asks NTLM and Negotiate only, "deny" answers 403, "open" asks nothing. It records each
   CONNECT's target and whether it carried the right answer. */
function standProxy(mode) {
  const seen = [];
  const server = net.createServer(sock => {
    let buf = Buffer.alloc(0);
    const onData = chunk => {
      buf = Buffer.concat([buf, chunk]);
      const end = buf.indexOf("\r\n\r\n");
      if (end < 0) return;
      sock.removeListener("data", onData);
      const head = buf.subarray(0, end).toString("latin1").split("\r\n");
      const m = /^CONNECT (\S+):(\d+) HTTP\/1\.1$/.exec(head[0]);
      const auth = (head.find(l => /^proxy-authorization:/i.test(l)) || "").replace(/^[^:]*:\s*/, "");
      const right = auth === "Basic " + Buffer.from(USER + ":" + PASS).toString("base64");
      seen.push({ target: m ? m[1] + ":" + m[2] : head[0], auth: auth ? (right ? "right" : "wrong") : "none" });
      if (!m) { sock.end("HTTP/1.1 400 Bad Request\r\n\r\n"); return; }
      if (mode === "deny") { sock.end("HTTP/1.1 403 Forbidden\r\nContent-Length: 0\r\n\r\n"); return; }
      if (mode === "digest") { sock.end("HTTP/1.1 407 Proxy Authentication Required\r\nProxy-Authenticate: Digest realm=\"lab\", nonce=\"n1\", qop=\"auth\"\r\nContent-Length: 0\r\n\r\n"); return; }
      if (mode === "windows") { sock.end("HTTP/1.1 407 Proxy Authentication Required\r\nProxy-Authenticate: Negotiate\r\nProxy-Authenticate: NTLM\r\nContent-Length: 0\r\n\r\n"); return; }
      if (mode === "mixed" && !right) { sock.end("HTTP/1.1 407 Proxy Authentication Required\r\nProxy-Authenticate: Negotiate\r\nProxy-Authenticate: NTLM\r\nProxy-Authenticate: Basic realm=\"lab\"\r\nContent-Length: 0\r\n\r\n"); return; }
      if (mode === "basic" && !right) { sock.end("HTTP/1.1 407 Proxy Authentication Required\r\nProxy-Authenticate: Basic realm=\"lab\"\r\nContent-Length: 0\r\n\r\n"); return; }
      const up = net.connect({ host: "127.0.0.1", port: Number(m[2]) }, () => {
        sock.write("HTTP/1.1 200 Connection established\r\n\r\n");
        const rest = buf.subarray(end + 4);
        if (rest.length) up.write(rest);
        sock.pipe(up); up.pipe(sock);
      });
      up.on("error", () => sock.destroy());
      sock.on("error", () => up.destroy());
    };
    sock.on("data", onData);
    sock.on("error", () => {});
  });
  return new Promise(r => server.listen(0, "127.0.0.1", () => r({ server, seen, port: server.address().port })));
}

/* A WebSocket server, plain TCP (the tunnel's TLS is the platform's, and a lab has no certificate the system trusts).
   `bad` "accept" answers a wrong Sec-WebSocket-Accept; "masked" sends its first frame masked. It sends "hel" + "lo" as two
   fragments, then a ping, and records what the client sends, unmasked, and whether every client frame was masked. With
   `secure` ({ key, cert }) it speaks TLS first, for the one case that keeps the platform's own certificate check. */
function standSocket(bad, secure) {
  const got = { texts: [], pongs: 0, allMasked: true, headers: null, closes: 0 };
  const frame = (op, payload, fin, mask) => {
    const p = Buffer.from(payload);
    const head = Buffer.from([(fin ? 0x80 : 0) | op, (mask ? 0x80 : 0) | p.length]);
    if (!mask) return Buffer.concat([head, p]);
    const k = Buffer.from([1, 2, 3, 4]);
    return Buffer.concat([head, k, Buffer.from(p.map((b, i) => b ^ k[i & 3]))]);
  };
  const make = h => (secure ? tls.createServer(secure, h) : net.createServer(h));
  const server = make(sock => {
    let buf = Buffer.alloc(0), open = false;
    sock.on("error", () => {});
    sock.on("data", chunk => {
      buf = Buffer.concat([buf, chunk]);
      if (!open) {
        const end = buf.indexOf("\r\n\r\n");
        if (end < 0) return;
        const head = buf.subarray(0, end).toString("latin1").split("\r\n");
        buf = buf.subarray(end + 4);
        const field = n => (head.find(l => l.toLowerCase().startsWith(n + ":")) || "").replace(/^[^:]*:\s*/, "");
        got.headers = { path: head[0], authorization: field("authorization"), upgrade: field("upgrade"), version: field("sec-websocket-version") };
        const accept = crypto.createHash("sha1").update(field("sec-websocket-key") + WS_GUID).digest("base64");
        sock.write("HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: "
          + (bad === "accept" ? accept.replace(/^./, c => (c === "A" ? "B" : "A")) : accept) + "\r\n\r\n");
        open = true;
        if (bad === "masked") sock.write(frame(0x1, "masked", true, true));
        else { sock.write(frame(0x1, "hel", false, false)); sock.write(frame(0x0, "lo", true, false)); sock.write(frame(0x9, "pp", true, false)); }
      }
      while (buf.length >= 2) {
        const op = buf[0] & 0x0f, masked = (buf[1] & 0x80) !== 0, len = buf[1] & 0x7f;
        const at = 2 + (masked ? 4 : 0);
        if (buf.length < at + len) return;
        if (!masked) got.allMasked = false;
        const k = masked ? buf.subarray(2, 6) : Buffer.alloc(4);
        const p = Buffer.from(buf.subarray(at, at + len).map((b, i) => b ^ k[i & 3]));
        buf = buf.subarray(at + len);
        if (op === 0x1) got.texts.push(p.toString("utf8"));
        else if (op === 0xA) got.pongs++;
        else if (op === 0x8) { got.closes++; sock.end(); }
      }
    });
  });
  return new Promise(r => server.listen(0, "127.0.0.1", () => r({ server, got, port: server.address().port })));
}

/* Electron's net.request as far as fetchThrough uses it: one `login` per challenge in `challenges`, then a 200 with `body`
   where every challenge was answered with USER and PASS; a challenge nothing listens to is cancelled, as Electron's own
   ClientRequest does (net-client-request.ts: an unhandled login calls the callback with nothing). */
function standNet(challenges, body) {
  const made = [];
  const { EventEmitter } = nodeRequire("node:events");
  const { Readable } = nodeRequire("node:stream");
  return {
    made,
    request(opts) {
      const r = new EventEmitter();
      const rec = { opts, headers: {}, written: [], answers: [], aborted: false };
      made.push(rec);
      r.setHeader = (k, v) => { rec.headers[String(k).toLowerCase()] = v; };
      r.write = b => { rec.written.push(Buffer.from(b)); };
      r.abort = () => { rec.aborted = true; };
      r.end = () => {
        (async () => {
          for (const c of challenges) {
            const answer = await new Promise(res => { if (!r.emit("login", c, (u, p) => res({ u, p }))) res({}); });
            rec.answers.push(answer);
            if (answer.u !== USER || answer.p !== PASS) { r.emit("error", new Error("net::ERR_PROXY_AUTH_REQUESTED")); return; }
          }
          if (rec.aborted) return;
          const resp = Readable.from([Buffer.from(body)]);
          resp.statusCode = 200; resp.statusMessage = "OK"; resp.headers = { "content-type": "application/json", "x-two": ["a", "b"] };
          r.emit("response", resp);
        })();
      };
      return r;
    },
  };
}
const proxyInfo = (port, scheme) => ({ isProxy: true, scheme: scheme || "basic", host: "proxy.lab.invalid", port: port || 3128, realm: "lab" });

/* ---- the cases ---------------------------------------------------------------------------------------------------- */

async function p1() {
  const L = P.parseProxyList;
  check(JSON.stringify(L("DIRECT")) === '[{"type":"DIRECT"}]', "p1a DIRECT alone is one DIRECT entry");
  check(JSON.stringify(L("PROXY proxy.example:8080; DIRECT")) === '[{"type":"PROXY","host":"proxy.example","port":8080},{"type":"DIRECT"}]',
    "p1b PROXY host:port then DIRECT, in order");
  check(JSON.stringify(L("HTTPS [::1]:443;SOCKS5 s:1080")) === '[{"type":"HTTPS","host":"::1","port":443},{"type":"SOCKS5","host":"s","port":1080}]',
    "p1c a bracketed address and other types are kept by type");
  check(L("PROXY nohost; PROXY a:99999; ; junk here:1 x").length === 0 && L("").length === 0 && L(null).length === 0, "p1d entries without a port, out of range or malformed are dropped");
}

async function p2() {
  let asked = [], resolveAsk = null, clock = 1000;
  const lines = [];
  const A = P.proxyAsker({ ask: info => { asked.push(info); return new Promise(r => { resolveAsk = r; }); }, say: l => lines.push(l), now: () => clock, waitMs: 200, declineMs: 5000 });
  const call = (info, h) => new Promise(res => (h || A.forRequest())(info, (u, p) => res({ u, p })));

  const server = await call({ isProxy: false, scheme: "basic", host: "etiuda.dev", port: 443, realm: "x" });
  check(server.u === undefined && asked.length === 0, "p2a a server's challenge is cancelled and the person is not asked");

  const one = call(proxyInfo()), two = call(proxyInfo());
  await tick(); await tick();
  check(asked.length === 1 && asked[0].host === "proxy.lab.invalid" && asked[0].port === 3128 && asked[0].again === false,
    "p2b two calls waiting on one proxy ask the person once: " + asked.length);
  resolveAsk({ username: USER, password: PASS });
  const [a1, a2] = await Promise.all([one, two]);
  check(a1.u === USER && a1.p === PASS && a2.u === USER && a2.p === PASS, "p2c the one answer goes to both calls");
  check(JSON.stringify(A.heldFor("PROXY.lab.invalid", 3128)) === JSON.stringify({ username: USER, password: PASS, scheme: "basic" }), "p2d the answer is held for this proxy with the scheme it was given for, the host's case aside");

  const later = await call(proxyInfo());
  check(later.u === USER && asked.length === 1, "p2e a later call is answered from what is held, unasked");

  const h = A.forRequest();
  const first = await call(proxyInfo(), h);
  const again = call(proxyInfo(), h);
  await tick(); await tick();
  check(first.u === USER && asked.length === 2 && asked[1].again === true && A.heldFor("proxy.lab.invalid", 3128) === null,
    "p2f a second challenge on the same call means the answer was refused: it is forgotten and asked again, marked again");
  resolveAsk(null);
  const declined = await again;
  check(declined.u === undefined, "p2g Not now cancels the waiting call");
  const after = await call(proxyInfo());
  check(after.u === undefined && asked.length === 2, "p2h while Not now holds, a call through that proxy is refused unasked");
  clock += 6000;
  const reask = call(proxyInfo());
  await tick(); await tick();
  check(asked.length === 3, "p2i once Not now has run its time, the next call asks again");
  const waited = await reask;
  check(waited.u === undefined, "p2j a call waits a bounded time on the person, then goes unanswered");
  resolveAsk({ username: USER, password: PASS });
  await tick(); await tick();
  check(A.heldFor("proxy.lab.invalid", 3128) !== null, "p2k the question stays open past that wait, and its answer is held for the next call");
  const text = lines.join("\n");
  check(lines.length > 0 && text.indexOf(PASS) < 0 && text.indexOf(USER) < 0, "p2l what the asker says names the proxy, never the name or password: " + lines.length + " line(s)");
  const other = P.proxyAsker({ ask: () => Promise.resolve({ username: "", password: "x" }) });
  const blank = await new Promise(res => other.forRequest()(proxyInfo(9), (u, p) => res({ u, p })));
  check(blank.u === undefined, "p2m an empty name is no answer");

  /* A password given for Windows sign-in, then a Basic challenge from the same proxy: Basic would carry it in the clear. */
  const schemes = [];
  const S = P.proxyAsker({ ask: info => { schemes.push(info.scheme); return Promise.resolve({ username: USER, password: info.scheme === "ntlm" ? PASS : PASS + "-basic" }); } });
  const viaNtlm = await new Promise(res => S.forRequest()(proxyInfo(4128, "ntlm"), (u, p) => res({ u, p })));
  const viaBasic = await new Promise(res => S.forRequest()(proxyInfo(4128, "basic"), (u, p) => res({ u, p })));
  check(viaNtlm.p === PASS && viaBasic.p === PASS + "-basic" && schemes.join(",") === "ntlm,basic",
    "p2n an answer given for NTLM is not handed to a Basic challenge from the same proxy, which asks for its own: asked " + schemes.join(","));
  S.refused("proxy.lab.invalid", 4128);
  const backNtlm = await new Promise(res => S.forRequest()(proxyInfo(4128, "ntlm"), (u, p) => res({ u, p })));
  check(backNtlm.p === PASS && schemes.length === 2 && S.heldFor("proxy.lab.invalid", 4128) === null,
    "p2o the socket's refused Basic answer is forgotten alone: the NTLM one still answers its own challenge unasked, asked " + schemes.length);

  /* The challenge's host is the proxy as configured (Chromium's auth URL is the proxy server's host and port, an IPv6
     address bracketed); the socket's is parseProxyList's from resolveProxy's answer. One proxy must be one key. */
  const K = P.proxyAsker({ ask: async () => ({ username: USER, password: PASS }) });
  await new Promise(res => K.forRequest()({ isProxy: true, scheme: "basic", host: "[2001:DB8::5]", port: 8080, realm: "lab" }, res));
  await new Promise(res => K.forRequest()({ isProxy: true, scheme: "basic", host: "Proxy.Lab.Invalid", port: 8081, realm: "lab" }, res));
  const [v6, name] = P.parseProxyList("PROXY [2001:db8::5]:8080; PROXY proxy.lab.invalid:8081");
  check(!!K.heldFor(v6.host, v6.port) && !!K.heldFor(name.host, name.port),
    "p2p an answer given to a proxy's challenge is found under the host resolveProxy names for it, an IPv6 address as well as a name: "
    + JSON.stringify([!!K.heldFor(v6.host, v6.port), !!K.heldFor(name.host, name.port)]));
}

async function p3() {
  const A = P.proxyAsker({ ask: async () => ({ username: USER, password: PASS }) });
  const N = standNet([proxyInfo()], '{"ok":true}');
  const res = await P.fetchThrough(N, "https://etiuda.dev/relay/v1/x", { method: "POST", headers: { "content-type": "application/json", "x-k": "v" }, body: Buffer.from("{}"), redirect: "error", cache: "no-store" }, A.forRequest());
  const text = await res.text();
  const rec = N.made[0];
  check(res.status === 200 && text === '{"ok":true}' && res.headers.get("x-two") === "a, b", "p3a a proxy's challenge answered, the call's status, body and headers arrive: " + res.status);
  check(rec.opts.method === "POST" && rec.opts.url === "https://etiuda.dev/relay/v1/x" && rec.opts.redirect === "error" && rec.opts.cache === "no-store"
    && rec.opts.credentials === "include" && rec.headers["x-k"] === "v" && Buffer.concat(rec.written).toString() === "{}",
    "p3b the request carries net.fetch's own options, the headers and the body");
  const N2 = standNet([{ isProxy: false, scheme: "basic", host: "etiuda.dev", port: 443 }], "x");
  const refused = await P.fetchThrough(N2, "https://etiuda.dev/", {}, A.forRequest()).then(() => "answered", e => String(e.message));
  check(/PROXY_AUTH/.test(refused) && N2.made[0].answers[0].u === undefined, "p3c a server's challenge is cancelled: " + refused);
  const N3 = standNet([proxyInfo()], "x");
  const none = await P.fetchThrough(N3, "https://etiuda.dev/", {}, undefined).then(() => "answered", e => String(e.message));
  check(/PROXY_AUTH/.test(none), "p3d with no asker the challenge is cancelled, as net.fetch does");
  const stop = new AbortController();
  const slow = P.proxyAsker({ ask: () => new Promise(() => {}), waitMs: 60000 });
  const N4 = standNet([proxyInfo()], "x");
  const pending = P.fetchThrough(N4, "https://etiuda.dev/", { signal: stop.signal }, slow.forRequest());
  stop.abort();
  const why = await pending.then(() => "answered", e => e.name);
  check(why === "AbortError" && N4.made[0].aborted === true, "p3e an abort rejects the call and aborts the request: " + why);
  const N5 = standNet([], "x");
  await (await P.fetchThrough(N5, "https://etiuda.dev/relay/v1/x", { credentials: "omit" }, A.forRequest())).text();
  check(N5.made[0].opts.credentials === "omit", "p3f a call made with credentials omit reaches net.request with omit: " + N5.made[0].opts.credentials);
}

async function p4() {
  const basic = await standProxy("basic"), echo = net.createServer(s => s.pipe(s));
  await new Promise(r => echo.listen(0, "127.0.0.1", r));
  const ep = echo.address().port;
  const at = { host: "127.0.0.1", port: basic.port };
  const err = async a => P.tunnel(at, { host: "127.0.0.1", port: ep }, a).then(s => { s.destroy(); return { code: "open" }; }, e => e);
  const none = await err(null), wrong = await err({ username: USER, password: "not-it", scheme: "basic" });
  check(none.code === "proxy-auth" && JSON.stringify(none.schemes) === '["basic"]', "p4a no answer: refused for a sign-in, the scheme named: " + none.code + " " + JSON.stringify(none.schemes));
  check(wrong.code === "proxy-auth" && basic.seen[1].auth === "wrong", "p4b a wrong answer: refused the same way");
  const sock = await P.tunnel(at, { host: "127.0.0.1", port: ep }, { username: USER, password: PASS, scheme: "basic" });
  const back = await new Promise(r => { sock.once("data", d => r(d.toString())); sock.write("through"); });
  sock.destroy();
  check(back === "through" && basic.seen[2].auth === "right" && basic.seen[2].target === "127.0.0.1:" + ep, "p4c the right answer opens the tunnel to the target");
  const win = await standProxy("windows"), deny = await standProxy("deny");
  const w = await P.tunnel({ host: "127.0.0.1", port: win.port }, { host: "127.0.0.1", port: ep }, null).catch(e => e);
  check(w.code === "proxy-auth" && JSON.stringify(w.schemes) === '["negotiate","ntlm"]', "p4d a proxy asking Windows sign-in names its schemes: " + JSON.stringify(w.schemes));
  const d = await P.tunnel({ host: "127.0.0.1", port: deny.port }, { host: "127.0.0.1", port: ep }, null).catch(e => e);
  check(d.code === "proxy-refused" && d.status === 403, "p4e a 403 is a refusal: " + d.code);
  const gone = await P.tunnel({ host: "127.0.0.1", port: 1 }, { host: "127.0.0.1", port: ep }, null).catch(e => e);
  check(gone.code === "proxy-refused", "p4f a proxy that is not there is a refusal: " + gone.code);
  const digest = await standProxy("digest");
  const dg = await P.tunnel({ host: "127.0.0.1", port: digest.port }, { host: "127.0.0.1", port: ep }, { username: USER, password: PASS, scheme: "digest" }).catch(e => e);
  check(dg.code === "proxy-auth" && dg.sent === false && digest.seen.length === 1 && digest.seen.every(x => x.auth === "none"),
    "p4g an answer given for a Digest challenge is not sent on CONNECT to a proxy offering Digest: " + JSON.stringify(digest.seen));
  const before = basic.seen.length, mixed = await standProxy("mixed");
  const late = await P.tunnel(at, { host: "127.0.0.1", port: ep }, { username: USER, password: PASS, scheme: "digest" }).then(s => { s.destroy(); return { code: "open" }; }, e => e);
  const strong = await P.tunnel({ host: "127.0.0.1", port: mixed.port }, { host: "127.0.0.1", port: ep }, { username: USER, password: PASS, scheme: "ntlm" }).then(s => { s.destroy(); return { code: "open" }; }, e => e);
  const two = basic.seen.slice(before).concat(mixed.seen).map(x => x.auth).join(",");
  check(late.code === "proxy-auth" && late.sent === false && strong.code === "proxy-auth" && strong.sent === false && two === "none,none",
    "p4h an answer given for Digest or NTLM goes on no CONNECT, even after a 407 offering Basic beside them: " + two);
  for (const s of [basic, win, deny, digest, mixed]) s.server.close();
  echo.close();
}

async function p5() {
  const S = await standSocket("");
  const sock = net.connect({ host: "127.0.0.1", port: S.port });
  const ev = { open: 0, msgs: [], close: 0 };
  const h = P.webSocketOver(sock, "wss://etiuda.dev/relay/v1/socket", { authorization: "Bearer lab-session" },
    { open: () => ev.open++, message: t => ev.msgs.push(t), close: () => ev.close++ });
  for (let i = 0; i < 50 && !ev.msgs.length; i++) await sleep(10);
  h.send("ping-text");
  await sleep(50);
  check(ev.open === 1 && JSON.stringify(ev.msgs) === '["hello"]', "p5a the handshake opens and two fragments arrive as one text: " + JSON.stringify(ev.msgs));
  check(S.got.headers && S.got.headers.path === "GET /relay/v1/socket HTTP/1.1" && S.got.headers.authorization === "Bearer lab-session"
    && /^websocket$/i.test(S.got.headers.upgrade) && S.got.headers.version === "13", "p5b the upgrade asks the relay's path with the session in its header");
  check(S.got.pongs === 1 && JSON.stringify(S.got.texts) === '["ping-text"]' && S.got.allMasked, "p5c a ping is answered, a text is sent, and every frame the client sends is masked");
  h.close();
  await sleep(50);
  check(ev.close === 1 && S.got.closes === 1, "p5d close sends a close frame and is told once");
  S.server.close();

  const B = await standSocket("accept");
  const ev2 = { open: 0, close: 0 };
  P.webSocketOver(net.connect({ host: "127.0.0.1", port: B.port }), "wss://etiuda.dev/relay/v1/socket", {}, { open: () => ev2.open++, message: () => {}, close: () => ev2.close++ });
  await sleep(100);
  check(ev2.open === 0 && ev2.close === 1, "p5e a wrong Sec-WebSocket-Accept closes it unopened");
  B.server.close();

  const M = await standSocket("masked");
  const ev3 = { open: 0, msgs: [], close: 0 };
  P.webSocketOver(net.connect({ host: "127.0.0.1", port: M.port }), "wss://etiuda.dev/relay/v1/socket", {}, { open: () => ev3.open++, message: t => ev3.msgs.push(t), close: () => ev3.close++ });
  await sleep(100);
  check(ev3.open === 1 && ev3.msgs.length === 0 && ev3.close === 1, "p5f a masked frame from the server ends the socket, unread");
  M.server.close();
}

async function p6() {
  const S = await standSocket(""), basic = await standProxy("basic"), win = await standProxy("windows");
  const lines = [];
  const A = P.proxyAsker({ ask: async () => ({ username: USER, password: PASS }), say: l => lines.push(l) });
  await new Promise(r => A.forRequest()(proxyInfo(basic.port), r));
  const held = A.heldFor("127.0.0.1", basic.port) || A.heldFor("proxy.lab.invalid", basic.port);
  const asker = { heldFor: () => held, refused: () => {}, tell: l => lines.push(l) };
  const ev = { open: 0, msgs: [], close: 0 }, resolved = [];
  const h = P.proxiedConnect("wss://etiuda.dev:" + S.port + "/relay/v1/socket", { authorization: "Bearer lab-session" },
    { open: () => ev.open++, message: t => ev.msgs.push(t), close: () => ev.close++ },
    { resolve: async u => { resolved.push(u); return "PROXY 127.0.0.1:" + basic.port + "; DIRECT"; }, direct: () => { throw new Error("not direct"); },
      asker, tlsConnect: s => s, connect: o => net.connect({ host: o.host, port: o.port }) });
  for (let i = 0; i < 50 && !ev.msgs.length; i++) await sleep(10);
  check(h.opens === true && ev.open === 1 && JSON.stringify(ev.msgs) === '["hello"]' && basic.seen.length === 1 && basic.seen[0].auth === "right"
    && basic.seen[0].target === "etiuda.dev:" + S.port, "p6a through the proxy with the held answer, the socket opens and carries text: " + JSON.stringify(basic.seen));
  check(resolved[0] === "https://etiuda.dev:" + S.port + "/relay/v1/socket", "p6b Chromium is asked for the proxy of the relay's https address: " + resolved[0]);
  h.close();

  let directArgs = null;
  const ev2 = { close: 0 };
  P.proxiedConnect("wss://etiuda.dev/relay/v1/socket", { authorization: "x" }, { message: () => {}, close: () => ev2.close++ },
    { resolve: async () => "DIRECT", direct: (u, hd, on) => { directArgs = [u, hd]; return { send() {}, close() {} }; } });
  await sleep(20);
  check(directArgs && directArgs[0] === "wss://etiuda.dev/relay/v1/socket" && directArgs[1].authorization === "x" && ev2.close === 0, "p6c DIRECT takes the runtime's own socket");

  const ev3 = { open: 0, close: 0 };
  const sayW = [];
  const opts = { resolve: async () => "PROXY 127.0.0.1:" + win.port, direct: () => null, asker: { heldFor: () => null, refused: () => {}, tell: l => sayW.push(l) },
    connect: o => net.connect({ host: o.host, port: o.port }) };
  P.proxiedConnect("wss://etiuda.dev/relay/v1/socket", {}, { open: () => ev3.open++, message: () => {}, close: () => ev3.close++ }, opts);
  await sleep(150);
  check(ev3.open === 0 && ev3.close === 1 && sayW.length === 1 && /cannot give \(negotiate, ntlm\)/.test(sayW[0]) && /every minute/.test(sayW[0]),
    "p6d a proxy asking Windows sign-in closes the socket unopened and says why once: " + sayW[0]);
  const ev4 = { close: 0 }, sayS = [];
  P.proxiedConnect("wss://etiuda.dev/relay/v1/socket", {}, { message: () => {}, close: () => ev4.close++ },
    { resolve: async () => "SOCKS5 127.0.0.1:1080", direct: () => null, asker: { heldFor: () => null, refused: () => {}, tell: l => sayS.push(l) } });
  await sleep(20);
  check(ev4.close === 1 && /SOCKS5/.test(sayS[0] || ""), "p6e a SOCKS proxy closes it unopened, said");
  let refusedCalled = 0;
  const ev5 = { close: 0 };
  P.proxiedConnect("wss://etiuda.dev:" + S.port + "/relay/v1/socket", {}, { message: () => {}, close: () => ev5.close++ },
    { resolve: async () => "PROXY 127.0.0.1:" + basic.port, direct: () => null, tlsConnect: s => s,
      asker: { heldFor: () => ({ username: USER, password: "stale", scheme: "basic" }), refused: () => refusedCalled++, tell: () => {} } });
  await sleep(150);
  check(ev5.close === 1 && refusedCalled === 1, "p6f an answer the proxy refuses is handed back as refused, so it is asked again");
  const thenable = new Proxy(function () {}, { get: () => thenable, apply: () => thenable });
  let viaDirect = 0, closedG = 0;
  const saidG = [];
  const gOpts = resolve => ({ resolve, resolveWaitMs: 50, direct: () => { viaDirect++; return { send() {}, close() {} }; },
    asker: { heldFor: () => null, refused: () => {}, tell: l => saidG.push(l) } });
  for (const resolve of [() => thenable, () => new Promise(() => {}), async () => { throw new Error("no lookup"); }, async () => "", async () => "junk here"]) {
    P.proxiedConnect("wss://etiuda.dev/relay/v1/socket", {}, { message: () => {}, close: () => closedG++ }, gOpts(resolve));
  }
  await sleep(200);
  check(viaDirect === 0 && closedG === 5 && saidG.length === 5 && saidG.every(l => /every minute/.test(l)),
    "p6g a lookup that never answers, answers late, is refused or names nothing closes the socket unopened, said, and never"
    + " goes direct: " + viaDirect + " direct, " + closedG + " of 5 closed");
  P.proxiedConnect("wss://etiuda.dev/relay/v1/socket", {}, { message: () => {}, close: () => closedG++ }, gOpts(() => "DIRECT"));
  await sleep(50);
  check(viaDirect === 1 && closedG === 5, "p6i a resolver answering DIRECT without a Promise is still Chromium's answer, and takes the runtime's own socket: " + viaDirect);

  /* The list walked in Chromium's order: port 1 is a proxy that cannot be reached. */
  const walk = async (answer, proxyAt) => {
    const ev = { open: 0, msgs: [], close: 0, direct: 0 };
    const h = P.proxiedConnect("wss://etiuda.dev:" + S.port + "/relay/v1/socket", {}, { open: () => ev.open++, message: t => ev.msgs.push(t), close: () => ev.close++ },
      { resolve: async () => answer, tlsConnect: s => s, direct: () => { ev.direct++; return { send() {}, close() {} }; },
        asker: { heldFor: () => ({ username: USER, password: PASS, scheme: "basic" }), refused: () => {}, tell: () => {} } });
    for (let i = 0; i < 60 && !ev.msgs.length && !ev.close && !ev.direct; i++) await sleep(10);
    await sleep(30);
    h.close();
    return ev;
  };
  const deny = await standProxy("deny");
  const bSeen = basic.seen.length;
  const j = await walk("PROXY 127.0.0.1:1; PROXY 127.0.0.1:" + basic.port + "; DIRECT");
  check(j.open === 1 && j.msgs[0] === "hello" && j.direct === 0 && basic.seen.length === bSeen + 1,
    "p6j a first proxy that cannot be reached gives way to the next PROXY, through which the socket opens: " + JSON.stringify(j));
  const k = await walk("PROXY 127.0.0.1:1; DIRECT");
  check(k.direct === 1 && k.open === 0, "p6k past proxies that cannot be reached, a DIRECT Chromium lists is taken, as its own fallback does: " + JSON.stringify(k));
  const l1 = await walk("SOCKS5 127.0.0.1:1080; DIRECT"), l2 = await walk("HTTPS 127.0.0.1:8443; PROXY 127.0.0.1:" + basic.port);
  check(l1.direct === 0 && l1.close === 1 && l2.open === 1 && l2.direct === 0,
    "p6l a SOCKS or HTTPS proxy is passed over to a later PROXY, never to a DIRECT after it: " + JSON.stringify([l1, l2]));
  const bSeen2 = basic.seen.length;
  const m = await walk("PROXY 127.0.0.1:" + deny.port + "; PROXY 127.0.0.1:" + basic.port + "; DIRECT");
  check(m.close === 1 && m.open === 0 && m.direct === 0 && deny.seen.length === 1 && basic.seen.length === bSeen2,
    "p6m a proxy that answers, here with a 403, ends the walk: the next is not tried and nothing goes direct: " + JSON.stringify(m));
  deny.server.close();

  /* An IPv6 relay address: Node's URL keeps the brackets on hostname, so the CONNECT line names "[addr]:port". The control,
     the tunnel handed a bare address, shows the stand-in tells the two forms apart. */
  const n0 = basic.seen.length, evN = { open: 0, msgs: [] };
  const hN = P.proxiedConnect("wss://[::1]:" + S.port + "/relay/v1/socket", {}, { open: () => evN.open++, message: t => evN.msgs.push(t), close: () => {} },
    { resolve: async () => "PROXY 127.0.0.1:" + basic.port, tlsConnect: s => s, direct: () => null,
      asker: { heldFor: () => ({ username: USER, password: PASS, scheme: "basic" }), refused: () => {}, tell: () => {} } });
  for (let i = 0; i < 60 && !evN.msgs.length; i++) await sleep(10);
  hN.close();
  const bare = await P.tunnel({ host: "127.0.0.1", port: basic.port }, { host: "::1", port: S.port }, { username: USER, password: PASS, scheme: "basic" }).then(s => { s.destroy(); return "open"; }, e => e.code);
  const targets = basic.seen.slice(n0).map(x => x.target);
  check(evN.open === 1 && targets[0] === "[::1]:" + S.port && bare === "open" && targets[1] === "::1:" + S.port,
    "p6n an IPv6 relay address goes into CONNECT bracketed, and the socket opens through it: " + JSON.stringify(targets));
  for (const s of [S, basic, win]) s.server.close();
  await tlsCase();
}

/* The platform's own TLS inside the tunnel, unreplaced: a relay stand-in whose certificate no root signs (made by openssl in a
   lab folder in the temp directory and never installed anywhere) is refused, the socket closed unopened and said once. */
async function tlsCase() {
  const OPENSSL = ["openssl", "C:/Program Files/Git/usr/bin/openssl.exe", "C:/Program Files/Git/mingw64/bin/openssl.exe"]
    .find(c => { try { return spawnSync(c, ["version"], { encoding: "utf8" }).status === 0; } catch { return false; } });
  if (!OPENSSL) { check(false, "p6h needs openssl to make the lab certificate, and none was found"); return; }
  const lab = fs.mkdtempSync(path.join(os.tmpdir(), "etiuda-proxy-tls-"));
  try {
    const key = path.join(lab, "key.pem"), cert = path.join(lab, "cert.pem");
    const made = spawnSync(OPENSSL, ["req", "-x509", "-newkey", "rsa:2048", "-nodes", "-keyout", key, "-out", cert, "-days", "1",
      "-subj", "/CN=etiuda.dev", "-addext", "subjectAltName=DNS:etiuda.dev"], { encoding: "utf8" });
    if (made.status !== 0) { check(false, "p6h openssl could not make the lab certificate: " + String(made.stderr).split("\n")[0]); return; }
    const S = await standSocket("", { key: fs.readFileSync(key), cert: fs.readFileSync(cert) }), open = await standProxy("open");
    const ev = { open: 0, close: 0 }, said = [];
    P.proxiedConnect("wss://etiuda.dev:" + S.port + "/relay/v1/socket", {}, { open: () => ev.open++, message: () => {}, close: () => ev.close++ },
      { resolve: async () => "PROXY 127.0.0.1:" + open.port, direct: () => null, asker: { heldFor: () => null, refused: () => {}, tell: l => said.push(l) } });
    for (let i = 0; i < 100 && !ev.close && !ev.open; i++) await sleep(20);
    await sleep(50);
    check(ev.open === 0 && ev.close === 1 && open.seen.length === 1 && said.length === 1 && /certificate check/.test(said[0]),
      "p6h with the platform's own TLS, a relay certificate no root signs closes the socket unopened, said once: " + (said[0] || "nothing said"));
    S.server.close(); open.server.close();
  } finally { fs.rmSync(lab, { recursive: true, force: true }); }
}

/* The text of one top-level function of shell/main.js, by brace depth from its declaration. */
function slice(src, name) {
  src = fileOf(src, t => t.indexOf("\nfunction " + name + "(") >= 0 || t.indexOf("\nasync function " + name + "(") >= 0, "function " + name);
  let at = src.indexOf("\nfunction " + name + "(");
  if (at < 0) at = src.indexOf("\nasync function " + name + "(");
  if (at < 0) return "";
  let i = src.indexOf("{", at), depth = 0;
  for (; i < src.length; i++) { if (src[i] === "{") depth++; else if (src[i] === "}" && --depth === 0) break; }
  return src.slice(at + 1, i + 1);
}

async function p7() {
  /* The shell's code (tests/shell-code.cjs); a planted copy is that text already. */
  const src = process.env.PROXY_MAIN_FILE ? fs.readFileSync(MAIN_FILE, "utf8") : shellText(MAIN_FILE);
  const fetches = (src.split(slice(src, "deskFetch")).join("").match(/\bnet\.fetch\(/g) || []).length;
  const kept = (src.match(/net\.fetch\(request\.url, \{ bypassCustomProtocolHandlers: true \}\)/g) || []).length;
  check(fetches === 1 && kept === 1, "p7a no call goes out by net.fetch outside deskFetch but the page's own protocol handler: " + fetches + " net.fetch call(s)");
  const uses = ["signinRequest((u, init) => deskFetch(u, init),", "signinServiceAsk((u, init) => deskFetch(u, init),", "lookForNote((u, init) => deskFetch(u, init))", "deskFetch(url, init)", "return deskFetch(u, init);"];
  const missing = uses.filter(u => src.indexOf(u) < 0);
  check(missing.length === 0, "p7b the sign-in, the licence service, the version note, the relay and the organisation's model go through deskFetch: " + (missing.join(", ") || "all"));
  const deskFetchText = slice(src, "deskFetch"), relayConnectText = slice(src, "relayConnect"), relayRequestText = slice(src, "relayRequest");
  let listener = null;
  const netStand = { request: () => ({}) };
  let handed = null;
  const proxyNet = { fetchThrough: (n, u, i, l) => { listener = l; handed = i; return Promise.resolve("sent"); }, proxiedConnect: (u, h, on, o) => ({ via: "proxy", o }) };
  const deskProxy = { forRequest: () => "the-listener" };
  let out = null;
  try { out = await new Function("net", "proxyNet", "deskProxy", deskFetchText + "\nreturn deskFetch('https://etiuda.dev/x', { credentials: 'omit' });")(netStand, proxyNet, deskProxy); } catch (e) { out = "threw " + e.message; }
  check(out === "sent" && listener === "the-listener" && handed && handed.credentials === "omit", "p7c deskFetch hands fetchThrough the asker's listener and the call's own options, credentials among them: " + out);
  let r2 = null;
  try {
    const run = new Function("WebSocket", "session", "proxyNet", "deskProxy", "relaySocket", relayConnectText + "\nreturn relayConnect('wss://etiuda.dev/relay/v1/socket', {}, {});");
    r2 = run(function WebSocket() {}, { defaultSession: { resolveProxy: async u => "DIRECT" } }, proxyNet, deskProxy, () => ({ via: "direct" }));
  } catch (e) { r2 = { via: "threw " + e.message }; }
  check(r2 && r2.via === "proxy" && r2.o && r2.o.asker === deskProxy && typeof r2.o.resolve === "function" && typeof r2.o.direct === "function",
    "p7d relayConnect takes proxiedConnect with the session's resolveProxy and the desk's asker: " + (r2 && r2.via));
  let sent = null;
  try {
    const run = new Function("net", "deskFetch", "fetch", relayRequestText +"\nreturn relayRequest('GET', 'https://etiuda.dev/relay/v1/x', {}, null);");
    await run({ request: () => ({}), fetch: async () => { sent = "net.fetch"; return new Response("ok"); } }, async () => { sent = "deskFetch"; return new Response("ok"); }, async () => { sent = "node"; return new Response("ok"); });
  } catch (e) { sent = "threw " + e.message; }
  check(sent === "deskFetch", "p7e the relay's calls go through deskFetch: " + sent);
}

/* ---- the plants: each line lifted from a copy in the lab, its own case run there, and red expected -------------------- */
const PLANTS = [
  ["shell/proxy-net.cjs", "plant:proxy-server-only", "p2"],
  ["shell/proxy-net.cjs", "plant:proxy-declined", "p2"],
  ["shell/proxy-net.cjs", "plant:proxy-login-listener", "p3"],
  ["shell/proxy-net.cjs", "plant:proxy-basic", "p4"],
  ["shell/proxy-net.cjs", "plant:ws-accept", "p5"],
  ["shell/proxy-net.cjs", "plant:ws-unmasked", "p5"],
  ["shell/proxy-net.cjs", "plant:proxy-resolve-bound", "p6"],
  /* Rewritten: no answer read as DIRECT again, which must take the runtime's own socket p6g expects closed. */
  ["shell/proxy-net.cjs", "plant:proxy-resolve-closed", "p6", '""', '"DIRECT"'],
  ["shell/proxy-net.cjs", "plant:proxy-scheme-first", "p4"],
  ["shell/proxy-net.cjs", "plant:proxy-next-hop", "p6"],
  ["shell/proxy-net.cjs", "plant:proxy-passed-over", "p6"],
  ["shell/proxy-net.cjs", "plant:proxy-credentials", "p3"],
  /* Rewritten: the held answer's slot without its scheme, so any challenge from that proxy is handed it. */
  ["shell/proxy-net.cjs", "plant:proxy-scheme-held", "p2", 'key + " " + scheme', "key"],
  /* Rewritten: the key keeps an IPv6 address's brackets, so the challenge's host and resolveProxy's are two keys. */
  ["shell/proxy-net.cjs", "plant:proxy-key-brackets", "p2", '.replace(/^\\[(.*)\\]$/, "$1")', ""],
  /* Not lifted but rewritten: the platform's check turned off, which must open the socket p6h expects refused. */
  ["shell/proxy-net.cjs", "plant:proxy-tls-verify", "p6", 'ALPNProtocols: ["http/1.1"] })', 'ALPNProtocols: ["http/1.1"], rejectUnauthorized: false })'],
  ["shell/main.js", "plant:desk-fetch-login", "p7"],
  ["shell/main.js", "plant:relay-socket-proxy", "p7"],
  ["shell/main.js", "plant:relay-fetch-proxy", "p7"],
];
async function p8() {
  if (PLANTS_OFF) { console.log("  SKIP  p8: ETIUDA_PLANTS=off"); return; }
  const lab = fs.mkdtempSync(path.join(os.tmpdir(), "etiuda-proxy-net-"));
  try {
    for (const [file, mark, part, from, to] of PLANTS) {
      const text = file === "shell/main.js" ? shellText(ROOT) : fs.readFileSync(path.join(ROOT, file), "utf8");
      const lines = text.split("\n"), marked = lines.filter(l => l.indexOf(mark) >= 0);
      const hit = from ? marked.filter(l => l.split(from).length === 2).length : marked.length;
      const copy = path.join(lab, path.basename(file).replace(/(\.\w+)$/, "-" + mark.slice(6) + "$1"));
      fs.writeFileSync(copy, (from ? lines.map(l => (l.indexOf(mark) >= 0 ? l.replace(from, () => to) : l)) : lines.filter(l => l.indexOf(mark) < 0)).join("\n"));
      const env = Object.assign({}, process.env, { PROXY_NET_ONLY: part },
        file === "shell/main.js" ? { PROXY_MAIN_FILE: copy } : { PROXY_NET_FILE: copy });
      const r = spawnSync(process.execPath, [SELF], { env, encoding: "utf8", timeout: 60000 });
      const reds = (r.stdout.match(/^ {2}FAIL /mg) || []).length;
      check(hit === 1 && marked.length === 1 && r.status !== 0 && reds > 0, "p8 " + (from ? "rewriting " : "lifting ") + mark + " (" + hit + " line) turns " + part + " red: " + reds + " red");
    }
  } finally { fs.rmSync(lab, { recursive: true, force: true }); }
}

const PARTS = { p1, p2, p3, p4, p5, p6, p7, p8 };
/* The asker's timers are unref'd, as a shell's should be; this keeps the run alive while a case waits on one. */
const alive = setInterval(() => {}, 1000);
for (const [id, fn] of Object.entries(PARTS)) {
  if (!want(id)) continue;
  if (!P && id !== "p7" && id !== "p8") { check(false, id + " needs shell/proxy-net.cjs"); continue; }
  try { await fn(); } catch (e) { check(false, id + " threw: " + String(e && e.stack || e).split("\n").slice(0, 3).join(" | ")); }
}
clearInterval(alive);
const EXPECTED = 59 + (PLANTS_OFF ? 0 : PLANTS.length);
if (!ONLY) console.log((failed === 0 && ran === EXPECTED ? "proxy-net: ok" : "proxy-net: FAIL") + ", ran " + ran + " of " + EXPECTED + ", red " + failed);
process.exit(Math.min(63, failed + (ONLY || ran === EXPECTED ? 0 : 1)));
