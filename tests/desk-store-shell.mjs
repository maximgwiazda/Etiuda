/* A PERSON'S STORE IN THE SHELL: the key's life (shell/sync/store.cjs) wired into the desk's sign-in (shell/main.js). node tests/desk-store-shell.mjs
 * shell/main.js is evaluated whole under stub electron, as tests/desk-ipc.mjs does, with the reg stand in front of the registry. Its
 * network is a stand-in answering as the providers' token addresses, a sign-in lab's licence service (whose root this file makes) with its
 * store/keys, and the relay itself in memory (relay/worker.mjs on relay/test/stand-ins.cjs); nothing real is reached. What it holds: no
 * folder of the person's asked at any sign-in, the look after a seated renewal keeping the store certificate, the store's keys in no file
 * but sealed and no log, the licence service's door taking its own routes alone, and the relay a store is made at, production's or the
 * one of the trusted relays a sign-in lab names. Each guard is shown red by a plant in a copy of the text in memory; nothing on disk is
 * touched. Skipped under ETIUDA_PLANTS=off. */
process.removeAllListeners("warning");
process.on("warning", () => {});

import fs from "node:fs";
import os from "node:os";
import http from "node:http";
import path from "node:path";
import crypto from "node:crypto";
import { createRequire } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";
import { shellText, shellMain, shellRequire } from "./shell-code.cjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const nodeRequire = createRequire(import.meta.url);
nodeRequire("./reg-stand.cjs").regStand(nodeRequire("node:child_process"), { policy: null });
const MAIN = shellText(ROOT);
const PLANTS_OFF = process.env.ETIUDA_PLANTS === "off";
const EXPECTED = 366;
const WORK = fs.mkdtempSync(path.join(os.tmpdir(), "desk-store-shell-"));

let asserted = 0, failed = 0, skipped = 0;
function check(ok, line) {
  asserted++;
  if (ok) console.log("  ok   " + line);
  else { failed++; console.log("  FAIL " + line); }
}
function skip(line) { skipped++; console.log("  SKIP  " + line); }
const brief = o => JSON.stringify(o);
const safe = async fn => { try { return await fn(); } catch (e) { return { ok: false, detail: "threw " + (e && e.stack ? e.stack.split("\n").slice(0, 3).join(" / ") : e) }; } };

const C = nodeRequire(path.join(ROOT, "relay", "core.cjs"));
const S = nodeRequire(path.join(ROOT, "relay", "test", "stand-ins.cjs"));
const K = nodeRequire(path.join(ROOT, "relay", "test", "grant-kit.cjs"));
const WORKER = await import(pathToFileURL(path.join(ROOT, "relay", "worker.mjs")).href);
const W = WORKER.routeWith(K.ROOTS, env => env.NOW());

const DAY = 24 * 60 * 60 * 1000;
const CODE = "ABCDEFGHJKMNPQRS", MARK = "6d".repeat(32), SEED = "5".repeat(64), TID = "aaaabbbb-0000-1111-2222-ccccddddeeee", SUB = "sub-of-the-person";
const MS_CLIENT = "00001111-aaaa-2222-bbbb-333344445555", G_CLIENT = "000011112222-stand.apps.googleusercontent.com";
/* Google's ID token names the account by its address (email), never preferred_username. */
const G_EMAIL = "person@example.test";
/* Graph's token for the picture, answered for a code whose request asked User.Read. */
const PICTURE_TOKEN = "stand-in-graph-picture-token";
/* A one-pixel PNG and the smallest JPEG head, as the providers' picture bytes. */
const PNG_1 = Buffer.from("89504e470d0a1a0a0000000d4948445200000001000000010806000000" + "1f15c4890000000d49444154789c6360000002000154a24f5f0000000049454e44ae426082", "hex");
const JPEG_1 = Buffer.concat([Buffer.from("ffd8ffe000104a46494600010100000100010000", "hex"), Buffer.alloc(32, 0), Buffer.from("ffd9", "hex")]);
const DRIVE_FILES = "https://www.googleapis.com/drive/v3/files", DRIVE_UPLOAD = "https://www.googleapis.com/upload/drive/v3/files";
const STAGING = "https://etiuda.dev/licence-staging/v1/";
const SPKI = Buffer.from("302a300506032b6570032100", "hex");
const rawPub = k => k.export({ type: "spki", format: "der" }).subarray(SPKI.length).toString("hex");
const signWith = (key, bytes) => crypto.sign(null, bytes, key).toString("hex");
const verifyWith = (pub, bytes, sig) => { try { return crypto.verify(null, bytes, crypto.createPublicKey({ key: Buffer.concat([SPKI, Buffer.from(pub, "hex")]), format: "der", type: "spki" }), Buffer.from(String(sig), "hex")); } catch { return false; } };
const b64url = o => Buffer.from(JSON.stringify(o)).toString("base64url");
const jwt = c => b64url({ alg: "none" }) + "." + b64url(c) + ".x";
const canon = v => (v === null || typeof v !== "object" ? JSON.stringify(v) : Array.isArray(v) ? "[" + v.map(canon).join(",") + "]"
  : "{" + Object.keys(v).filter(k => v[k] !== undefined).sort().map(k => JSON.stringify(k) + ":" + canon(v[k])).join(",") + "}");
/* The lab's root and its service key: this run's own, so a seat certificate signed here is a genuine one under the lab's root. */
const LAB_ROOT = crypto.generateKeyPairSync("ed25519"), LAB_SERVICE = crypto.generateKeyPairSync("ed25519");
function seatCert(desk, now) {
  const via = { kind: "etiuda-delegation", format: 1, key: { id: "svc-test", pub: rawPub(LAB_SERVICE.publicKey) }, may: ["licence"], from: now - DAY, until: now + 100 * DAY,
    sig: { alg: "ed25519", keyId: "root-test", value: "" } };
  via.sig.value = signWith(LAB_ROOT.privateKey, Buffer.from("etiuda-delegation\n" + canon(Object.assign({}, via, { sig: { alg: "ed25519", keyId: "root-test" } })), "utf8"));
  const c = { kind: "etiuda-seat-certificate", format: 1, licence: "1".repeat(32), desk, person: "2".repeat(64), mark: "5e".repeat(32), issued: now, until: now + 20 * DAY, via,
    sig: { alg: "Ed25519", keyId: "svc-test", value: "" } };
  c.sig.value = signWith(LAB_SERVICE.privateKey, Buffer.from("etiuda-seat-certificate\n" + [c.format, c.licence, c.desk, c.person, c.mark, c.issued, c.until, c.sig.keyId].join("\n"), "utf8"));
  return c;
}
/* Store grants and certificates as the licence service signs them: the test delegate of relay/test/grant-kit.cjs, which the relay in memory trusts. */
function storeGrantOf(lead, now) {
  const g = { kind: "etiuda-store-grant", format: 1, lead, mark: MARK, issued: now, until: now + 30 * DAY, paid: true,
    via: K.delegationFor(now, { fields: { may: ["licence", "relay-grant"] } }), sig: { alg: "ed25519", keyId: K.DELEGATE.id, value: "" } };
  g.sig.value = signWith(K.DELEGATE.privateKey, C.grantBytes(g));
  return g;
}
/* A certificate's doors signed beside it, as the service signs them. */
const doorsSigOf = (c, doors) => signWith(LAB_SERVICE.privateKey, Buffer.from("etiuda-seat-doors\n" + [c.sig.value, doors.length].concat(...doors.map(d => [d.team, d.rt, d.url, d.keyId, d.lead, d.box])).join("\n"), "utf8"));
function storeCertOf(desk, now) {
  const c = { kind: "etiuda-store-certificate", format: 1, desk, mark: MARK, issued: now, until: now + DAY, via: K.delegationFor(now, { fields: { may: ["licence"] } }),
    sig: { alg: "Ed25519", keyId: K.DELEGATE.id, value: "" } };
  c.sig.value = signWith(K.DELEGATE.privateKey, C.storeCertBytes(c));
  return c;
}

/* ---- the world the shell's network meets: every request kept, by where it went ---- */
function worldOf(o) {
  const opt = o || {};
  const R = S.relayEnv({ roots: K.ROOTS, limits: opt.limits });
  R.clock.now = Date.now();
  const w = { R, grantDown: !!opt.grantDown, relayDown: !!opt.relayDown, forms: [], keys: [], keyBodies: [], rev: 1, service: [], relay: [], pictures: [], sent: [], other: [], relayAt: [], file: null, codes: {} };
  const json = (status, o) => new Response(Buffer.from(JSON.stringify(o)), { status, headers: { "content-type": "application/json" } });
  w.fetch = async (url, init) => {
    const u = String(url), method = String(init && init.method || "GET"), headers = (init && init.headers) || {};
    const raw = init && init.body !== undefined && init.body !== null ? Buffer.from(init.body) : null, body = raw ? raw.toString("utf8") : "";
    if (/^https:\/\/login\.microsoftonline\.com\/(common|organizations)\/oauth2\/v2\.0\/token$/.test(u)) { /* a managed computer asks work accounts alone */
      w.forms.push(body);
      /* A code the browser stand-in was given: its ID token carries that request's nonce. */
      const form = new URLSearchParams(body);
      if (form.get("grant_type") === "authorization_code") {
        const c = w.codes[form.get("code")], now = Date.now();
        if (!c) return json(400, { error: "invalid_grant" });
        return json(200, Object.assign({ token_type: "Bearer", id_token: jwt({ iss: "https://login.microsoftonline.com/" + TID + "/v2.0", tid: TID, aud: MS_CLIENT, sub: c.sub || SUB, nonce: c.nonce,
          preferred_username: "person@example.test", exp: Math.floor(now / 1000) + 3600 }), access_token: c.picture ? PICTURE_TOKEN : "stand-in-graph-token", expires_in: 3600 },
          c.picture ? { scope: "openid profile email User.Read" } : {}, { refresh_token: "rt-first" }));
      }
      /* An outage at the token address: every refresh. */
      if (w.tokenDown) return json(w.tokenDown, { error: "temporarily_unavailable" });
      const now = Date.now();
      return json(200, { token_type: "Bearer", id_token: jwt({ iss: "https://login.microsoftonline.com/" + TID + "/v2.0", tid: TID, aud: MS_CLIENT, sub: w.refreshSub || SUB, preferred_username: "person@example.test", exp: Math.floor(now / 1000) + 3600 }),
        refresh_token: "rt-next", access_token: "stand-in-graph-token", expires_in: 3600 });
    }
    if (u === "https://oauth2.googleapis.com/token") {
      w.forms.push(body);
      /* Google's answer names the scopes granted. */
      const form = new URLSearchParams(body), now = Date.now();
      /* A refresh, as Google's token endpoint answers one (Using OAuth 2.0 to Access Google APIs, "Refreshing an access token"): 200 with
         a new access token, its expiry, the scopes the grant holds, token_type Bearer and, the grant holding openid, a new ID token for the
         same account without a nonce; no new refresh token. The scopes are the sign-in's ("openid"; w.googleWider one of a sign-in that had asked its folder too). */
      if (form.get("grant_type") === "refresh_token") {
        if (w.tokenDown) return json(w.tokenDown, { error: "temporarily_unavailable" });
        if (form.get("refresh_token") !== "rt-google") return json(400, { error: "invalid_grant" });
        return json(200, { access_token: "stand-in-google-token", expires_in: 3599, scope: w.googleWider ? "openid https://www.googleapis.com/auth/drive.appdata" : "openid",
          token_type: "Bearer", id_token: jwt(Object.assign({ iss: "https://accounts.google.com", aud: G_CLIENT, sub: SUB, exp: Math.floor(now / 1000) + 3600 }, w.googlePicture ? { picture: w.googlePicture } : {}, w.googleClaims || {})) });
      }
      const c = w.codes[form.get("code")];
      if (!c) return json(400, { error: "invalid_grant" });
      return json(200, Object.assign({ token_type: "Bearer", id_token: jwt(Object.assign({ iss: "https://accounts.google.com", aud: G_CLIENT, sub: c.sub || SUB, email: G_EMAIL, nonce: c.nonce, exp: Math.floor(now / 1000) + 3600 }, w.googlePicture ? { picture: w.googlePicture } : {}, w.googleClaims || {})),
        scope: "openid", access_token: "stand-in-google-token", expires_in: 3600 }, { refresh_token: "rt-google" }));
    }
    if (u === STAGING + "person/picture") { w.sent.push(JSON.parse(body)); return json(200, w.pictureAnswer || { ok: true, kept: true }); }
    if (u === STAGING + "signin/desk") {
      w.seatTries = (w.seatTries || 0) + 1;
      if (w.serviceDown) throw new TypeError("fetch failed");
      w.service.push(body);
      w.signinAt = Date.now();
      /* A service that keeps stores says so beside the seat (storeOffer); w.noOffer is today's service, which never does. */
      const offer = w.noOffer ? {} : { storeOffer: true };
      if (w.seatRefused === "none") return json(200, Object.assign({ ok: true, code: CODE, certificate: null, doors: [] }, offer));
      if (w.seatRefused) return json(w.seatRefused === "full" ? 409 : 403, { ok: false, reason: w.seatRefused });
      const b = JSON.parse(body), certificate = seatCert(b.desk, Date.now());
      return json(200, Object.assign({ ok: true, code: CODE, certificate, doors: [] }, offer, w.doors ? { doors: w.doors, doorsSig: doorsSigOf(certificate, w.doors) } : {}, w.teamKey ? { teamKey: w.teamKey } : {}));
    }
    /* signout/desk, as the service answers it, kept apart from the service's other bodies; w.serviceDown is the service unreached. */
    if (u === STAGING + "signout/desk") {
      if (w.serviceDown) throw new TypeError("fetch failed");
      (w.signouts = w.signouts || []).push(body);
      if (w.onSignout) w.onSignout();
      return json(200, { ok: true });
    }
    if (u === STAGING + "store/grant") {
      w.service.push(body);
      if (w.grantGate) { const g = w.grantGate; w.grantGate = null; if (w.onGrant) w.onGrant(); await g; }
      if (w.grantDown) return json(503, { ok: false, reason: "unavailable" });
      if (w.grantRefuse) return json(403, { ok: false, reason: w.grantRefuse });
      /* The service's own rule where a leg asks for it: a grant only to a desk that signed in within the hour. */
      if (w.signinHour && !(Date.now() - (w.signinAt || 0) < 60 * 60 * 1000)) return json(403, { ok: false, reason: "signin" });
      const b = JSON.parse(body), lines = ["etiuda-licence-store-grant", b.desk, b.rt, b.lead, b.t].concat(b.company ? ["company"] : [], b.replace ? ["replace"] : []);
      if (!verifyWith(b.desk, Buffer.from(lines.join("\n"), "utf8"), b.sig)) return json(400, { ok: false, reason: "signature" });
      R.clock.now = Date.now();
      return json(200, { ok: true, grant: storeGrantOf(b.lead, R.clock.now), store: storeCertOf(b.desk, R.clock.now) });
    }
    /* store/keys, as the service answers it (its own bytes and refusals): one row, its text in w.file as keyText writes it or as the ended mark of
       an ended one, null for none; w.stale a computer whose sign-in in the browser is older than the hour, w.keysDown another answer, w.keysThrow
       an act that never answers, w.readGate a read held in flight. Every call kept by its act. */
    if (u === STAGING + "store/keys") {
      const b = JSON.parse(body), keys = b.keys ? ["keys:" + b.keys.k, b.keys.s, b.keys.rt, b.keys.url] : [], base = b.base === undefined ? [] : ["base:" + b.base];
      if (w.serviceDown || w.keysThrow === b.act) throw new TypeError("fetch failed");
      w.keys.push(b.act + ":" + b.kind); w.keyBodies.push(body);
      if (!verifyWith(b.key, Buffer.from(["etiuda-licence-store-keys", b.from, b.key, b.kind, b.act, b.t].concat(keys, base).join("\n"), "utf8"), b.sig)) return json(400, { ok: false, reason: "signature" });
      if (w.keysDown) return json(w.keysDown, { ok: false, reason: "unavailable" });
      if (w.readGate && b.act === "read") { const g = w.readGate; w.readGate = null; if (w.onRead) w.onRead(); await g; }
      const row = w.file === null ? null : JSON.parse(w.file), ended = !!row && row.kind === "etiuda-store-ended", live = !!row && !ended;
      const stands = () => ({ rev: w.file === null ? 0 : w.rev, rt: w.file === null ? null : JSON.parse(w.file).rt, ended: w.file !== null && JSON.parse(w.file).kind === "etiuda-store-ended" });
      if (b.act === "read") return json(200, Object.assign({ ok: true }, stands(), !live ? {} : w.stale ? { sealed: true } : { keys: { k: row.k, s: row.s, rt: row.rt, url: row.url } }));
      if (b.act === "create") { if (live) return json(409, Object.assign({ ok: false, reason: "taken" }, stands())); }
      else if (w.stale) return json(403, { ok: false, reason: "fresh" });
      else if (!live || b.base !== w.rev) return json(409, Object.assign({ ok: false, reason: "moved" }, stands()));
      /* A write held in flight (putGate), landing once the leg opens it. */
      if (w.putGate) { const g = w.putGate; w.putGate = null; if (w.onPut) w.onPut(); await g; }
      w.file = b.act === "end" ? JSON.stringify({ kind: "etiuda-store-ended", format: 1, rt: row.rt }) : JSON.stringify(Object.assign({ kind: "etiuda-store-key", format: 1 }, b.keys));
      w.rev++;
      return json(200, Object.assign({ ok: true }, stands()));
    }
    if (u === STAGING + "store/end") {
      w.service.push(body);
      if (w.endDown) return json(503, { ok: false, reason: "unavailable" });
      if (w.endStatus) return json(w.endStatus, { ok: false, reason: w.endStatus === 400 ? "malformed" : "signin" });
      const b = JSON.parse(body);
      w.ended = verifyWith(b.desk, Buffer.from(["etiuda-licence-store-end", b.desk, b.rt, b.t].join("\n"), "utf8"), b.sig) ? b.rt : "unsigned";
      return json(200, { ok: true });
    }
    if (u.startsWith("https://etiuda.dev/relay/v1/")) {
      if (w.blobGate && /\/blobs\b/.test(u)) await w.blobGate;
      if (w.enrolGate && /\/enrol$/.test(u)) { const g = w.enrolGate; w.enrolGate = null; if (w.onEnrol) w.onEnrol(); await g; }
      w.relay.push(body);
      w.relayAt.push(method + " " + u);
      if (w.relayDown || (w.wholeDown && /\/whole$/.test(u))) return json(503, { error: "unavailable" });
      if (w.onLeave && /\/leave$/.test(u)) w.onLeave();
      R.clock.now = Date.now();
      const res = await W.fetch(new Request("https://relay.test/relay/v1/" + u.slice("https://etiuda.dev/relay/v1/".length), { method, headers, body: raw && raw.length ? raw : undefined, duplex: "half" }), R.env);
      return new Response(Buffer.from(await res.arrayBuffer()), { status: res.status, headers: res.headers });
    }
    /* Graph's photo (404 where the account has none, w.msPhoto its bytes) and Google's picture host (w.googleBytes), each call kept. */
    if (u === "https://graph.microsoft.com/v1.0/me/photos/96x96/$value") {
      w.pictures.push(method + " " + u + " " + String(headers.authorization || ""));
      if (headers.authorization !== "Bearer " + PICTURE_TOKEN) return json(401, { error: { code: "InvalidAuthenticationToken" } });
      if (w.msSizedStatus) return json(w.msSizedStatus, { error: { code: "refused" } });
      return w.msPhoto ? new Response(w.msPhoto, { status: 200, headers: { "content-type": "image/jpeg" } }) : json(404, { error: { code: "ImageNotFound" } });
    }
    /* The unsized photo: w.msPlain its bytes (404 where none), w.msPlainStatus another answer, w.msPlainStream that many bytes in 64 KiB pieces. */
    if (u === "https://graph.microsoft.com/v1.0/me/photo/$value") {
      w.pictures.push(method + " " + u + " " + String(headers.authorization || ""));
      if (headers.authorization !== "Bearer " + PICTURE_TOKEN) return json(401, { error: { code: "InvalidAuthenticationToken" } });
      if (w.msPlainStatus) return json(w.msPlainStatus, { error: { code: "refused" } });
      if (w.msPlainStream) {
        let n = 0;
        w.pulled = 0;
        return new Response(new ReadableStream({ pull(c) {
          if (n >= w.msPlainStream) { c.close(); return; }
          const piece = new Uint8Array(65536);
          if (n === 0) piece.set(JPEG_1.subarray(0, 16));
          n += piece.length; w.pulled = n; c.enqueue(piece);
        } }), { status: 200, headers: { "content-type": "image/jpeg" } });
      }
      return w.msPlain ? new Response(w.msPlain, { status: 200, headers: { "content-type": "image/jpeg" } }) : json(404, { error: { code: "ImageNotFound" } });
    }
    if (u.startsWith("https://lh3.googleusercontent.com/")) {
      w.pictures.push(method + " " + u + " " + String(headers.authorization || ""));
      /* A redirect elsewhere: followed only where the request lets it (w.googleRedirect names where). */
      if (w.googleRedirect) {
        if (init && init.redirect === "error") throw new TypeError("redirect mode is set to error");
        w.pictures.push("GET " + w.googleRedirect + " ");
        return new Response(w.googleBytes, { status: 200, headers: { "content-type": "image/png" } });
      }
      /* w.googleStream bytes in 64 KiB pieces, a PNG's head first; w.pulled counts what was read. */
      if (w.googleStream) {
        let n = 0;
        w.pulled = 0;
        return new Response(new ReadableStream({ pull(c) {
          if (n >= w.googleStream) { c.close(); return; }
          const piece = new Uint8Array(65536);
          if (n === 0) piece.set(PNG_1.subarray(0, 16));
          n += piece.length; w.pulled = n; c.enqueue(piece);
        } }), { status: 200, headers: { "content-type": "image/png" } });
      }
      return w.googleBytes ? new Response(w.googleBytes, { status: 200, headers: { "content-type": "image/png" } }) : json(404, {});
    }
    w.other.push(method + " " + u);
    throw new TypeError("fetch failed");
  };
  return w;
}

/* A JPEG of 96 by 96 that differs with `buf`, `extras` between its start and its tables, and what an encoder may write there. */
const jpegSeg = (m, bytes) => Buffer.concat([Buffer.from([0xff, m, (bytes.length + 2) >> 8, (bytes.length + 2) & 255]), Buffer.from(bytes)]);
const jpegMade = (buf, extras) => Buffer.concat([Buffer.from([0xff, 0xd8]), ...extras, jpegSeg(0xdb, [0]), jpegSeg(0xc0, [8, 0, 96, 0, 96, 1, 1, 0x11, 0]), jpegSeg(0xda, [1, 1, 0, 0, 63, 0]),
  Buffer.from([...buf.subarray(-4)].map(x => (x === 0xff ? 1 : x))), Buffer.from([0xff, 0xd9])]);
const ENCODER_EXTRAS = [jpegSeg(0xe0, Buffer.from("JFIF\0a thumbnail has room here")), jpegSeg(0xe1, Buffer.from("Exif\0\0where it was taken")),
  jpegSeg(0xe2, Buffer.from("ICC_PROFILE\0stand-in")), jpegSeg(0xfe, Buffer.from("a comment"))];
/* Electron's nativeImage as the picture's send reads it: PNG and JPEG alone, and a "JPEG" made that differs with the picture. */
const pictureMade = buf => {
  const reads = buf[0] === 0x89 || (buf[0] === 0xff && buf[1] === 0xd8);
  const img = size => ({ isEmpty: () => !reads, getSize: () => size, crop: r => img(r), resize: r => img(r), toJPEG: () => jpegMade(buf, ENCODER_EXTRAS) });
  return img({ width: 1, height: 1 });
};
/* ---- the shell, evaluated whole: `src` is shell/main.js's text or a planted copy of it ---- */
/* What the leg reads from main.js, appended to its text; a name main.js lacks comes back undefined, so its leg fails alone. */
const TAIL_NAMES = ["deskSetSettle", "storeBringBack", "storeView", "storeRoom", "storeSetNow", "storeSetAsideDir", "storeSyncFolder", "storeState", "signinRun", "signinRenew", "signinIo", "signinRenewNow", "signinServiceAsk", "storeServiceAt", "storeOnFor", "storeTurn", "storeHeld", "branchIdentity", "signinState", "patchDesk", "storeForget", "signinLandingHtml", "signinListen",
  "signinOutNow", "tellSignin", "startReads", "closeAnswered", "deskSetOwn", "storeLeaveNow", "storeSyncApply", "storeSyncSoon", "storeSyncLocal", "deskSyncedTell", "catalogRevSlot", "persistDeskEnvelope", "signinView", "signinPictureTake", "signinPictureShared", "signinSave", "listingRows", "catalogFolder", "ensureCatalogFolder", "recordRecentCatalog", "writeSavedTabs", "closeHeld",
  "deskSetSettle", "deskApart", "relayHere", "joinView", "sealCatalog", "signedBytesOf", "relayMirrorOf", "readCatalog", "teamReadsOn", "deskRoster", "rawCatalogFolder"];
const TAIL_STATE = ["relayChannel", "storeNow", "storeFlight", "storeLeaveFlight", "SIGNIN_SERVICE", "SIGNOUT_SERVICE", "STORE_RELAY", "SIGNIN_PROVIDERS", "storeSyncing", "storeSyncTimer", "storeSyncPristine", "storeAgainTimer", "storeSyncHeld", "storeAsideSay", "catalogRevs", "teamPins", "storeOffAfter", "recentCatalogs", "teamKeys", "teamJoin", "teamLeft", "answerKept", "branchRevs"];
const TAIL = "\n__test.T = {" + TAIL_NAMES.map(n => n + ": typeof " + n + " === \"undefined\" ? undefined : " + n).join(", ")
  + ", setJoin: v => { teamJoin = v; }, setShown: (t, v) => { teamShown[t] = v; }, setPolicyText: v => { joinPolicyRead = joinPolicyFacts(String(v)); if (typeof joinPolicyReadAt !== \"undefined\") { joinPolicyReadAt = Date.now(); joinPolicyAskedAt = Date.now(); joinPolicyAsking = true; } }, setWindow: v => { theWindow = v; }, setDown: v => { folderDown = v; }, setRelay: v => { __test.relay = v; }, get: () => ({" + TAIL_STATE.map(n => n + ": typeof " + n + " === \"undefined\" ? undefined : " + n).join(", ") + "}) };";
/* The folder the app was installed into is an empty one of the test's own: a catalog kept in this checkout's root is not the shell's to list. */
const APP_PLACE = 'app.getPath("userData"), path.join(__dirname, "..")];', APP_OWN = path.join(WORK, "app");
fs.mkdirSync(APP_OWN);
function boot(src, o) {
  const opt = o || {};
  if (src.split(APP_PLACE).length !== 2) throw new Error("catalogFolders no longer names the app's own folder as this test reads it");
  src = src.replace(APP_PLACE, () => 'app.getPath("userData"), ' + JSON.stringify(APP_OWN) + "];");
  const UD = opt.ud || fs.mkdtempSync(path.join(WORK, "ud-"));
  const said = [], opened = [], openedPaths = [], ipc = { on: {}, handle: {} }, appOn = {};
  const quiet = { log: s => said.push(String(s)), error: s => said.push(String(s)), warn: () => {}, info: () => {}, debug: () => {} };
  const noop = () => {};
  const inert = new Proxy(function () {}, { get: () => inert, set: () => true, apply: () => undefined, construct: () => inert });
  const safeStorage = {
    isEncryptionAvailable: () => true, getSelectedStorageBackend: () => "gnome_libsecret",
    encryptString: s => Buffer.from(Buffer.from(String(s), "utf8").map(b => b ^ 0x5a)),
    decryptString: b => Buffer.from(Buffer.from(b).map(x => x ^ 0x5a)).toString("utf8"),
  };
  const sealed = s => safeStorage.encryptString(s).toString("base64");
  const electron = {
    app: { getPath: k => (opt.docs && k === "documents" ? opt.docs : UD), setPath: noop, requestSingleInstanceLock: () => true, quit: noop, on: (ev, fn) => { (appOn[ev] = appOn[ev] || []).push(fn); }, getVersion: () => "0.0.0", getLocale: () => "en",
      getPreferredSystemLanguages: () => ["en"], whenReady: () => new Promise(noop), commandLine: { appendSwitch: noop, hasSwitch: () => false },
      getLoginItemSettings: () => ({ openAtLogin: false, args: [], launchItems: [] }), setLoginItemSettings: noop, setAppUserModelId: noop,
      setJumpList: () => ({ result: "ok" }), getJumpListSettings: () => ({ minItems: 0 }) },
    ipcMain: { on: (ch, fn) => { ipc.on[ch] = fn; }, handle: (ch, fn) => { ipc.handle[ch] = fn; } }, BrowserWindow: Object.assign(function () { return inert; }, { fromWebContents: () => inert, getAllWindows: () => [] }),
    Menu: { setApplicationMenu: noop, buildFromTemplate: t => ({ items: t, popup() {} }) }, dialog: inert, protocol: inert, session: inert, screen: inert,
    shell: new Proxy({}, { get: (t, k) => (k === "openExternal" ? (u => { opened.push(String(u)); return Promise.resolve(opt.browser ? opt.browser(String(u)) : undefined).then(() => undefined); }) : k === "openPath" ? (p => { openedPaths.push(String(p)); return Promise.resolve(opt.openPath ? String(opt.openPath(String(p)) || "") : ""); }) : inert) }),
    systemPreferences: inert, nativeTheme: { themeSource: "system" }, Notification: Object.assign(function () { return inert; }, { isSupported: () => false }),
    Tray: function () { return inert; }, nativeImage: { createFromPath: p => ({ path: p, isEmpty: () => false }), createFromBuffer: pictureMade }, safeStorage,
    net: { fetch: (u, init) => (opt.world ? opt.world.fetch(u, init) : Promise.reject(new TypeError("fetch failed"))), isOnline: () => !(opt.world && opt.world.offline) },
  };
  if (opt.store) fs.writeFileSync(path.join(UD, "store.json"), JSON.stringify(Object.assign({ format: 1, keys: "", said: "" }, opt.store)));
  if (opt.held) fs.writeFileSync(path.join(UD, "signin.json"), JSON.stringify({ format: 2, held: { provider: "microsoft", refresh: sealed("rt-held"), sub: sealed(SUB),
    seed: SEED, code: CODE, cert: null, at: 1, checked: 1, reached: true, said: "", ask: false, storeOffer: opt.noOffer !== true } }));
  const env = { ETIUDA_SIGNIN_LAB: opt.lab ? path.join(WORK, path.basename(UD) + "-lab.json") : undefined, ETIUDA_SIGNIN_TRACE: opt.trace ? "1" : undefined };
  if (opt.lab) fs.writeFileSync(env.ETIUDA_SIGNIN_LAB, JSON.stringify(opt.lab));
  const was = {};
  for (const k of Object.keys(env)) { was[k] = process.env[k]; if (env[k] === undefined) delete process.env[k]; else process.env[k] = env[k]; }
  const holder = {};
  const fsMod = opt.fsWrap ? opt.fsWrap(nodeRequire("node:fs")) : null;
  try {
    new Function("require", "__dirname", "__filename", "module", "exports", "console", "__test", "setTimeout", "clearTimeout", shellMain(src + TAIL))(
      shellRequire(n => (n === "electron" ? electron : (fsMod && (n === "fs" || n === "node:fs")) ? fsMod : nodeRequire(n)), path.join(ROOT, "shell"), src, { console: quiet }),
      path.join(ROOT, "shell"), path.join(ROOT, "shell", "main.js"), { exports: {} }, {}, quiet, holder,
      opt.timers ? opt.timers.set : setTimeout, opt.timers ? opt.timers.clear : clearTimeout);
  } finally {
    for (const k of Object.keys(env)) { if (was[k] === undefined) delete process.env[k]; else process.env[k] = was[k]; }
  }
  if (opt.policyText && holder.T) holder.T.setPolicyText(opt.policyText);
  return { T: holder.T, UD, said, opened, openedPaths, ipc, appOn, lab: env.ETIUDA_SIGNIN_LAB };
}
function filesUnder(dir) {
  const out = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...filesUnder(p)); else out.push(p);
  }
  return out;
}

/* ---- the scenes ---- */
const RAND = n => Buffer.alloc(n, 7);
/* (a) The authorize address and the refresh form of each provider, over the shell's own signinRun and signinRenew: today's request, built
   here from its documented fields, and no folder of the person's asked, whether sync may be on or not. */
async function requests(T, p) {
  let url = "", form = "";
  const deskKey = "3".repeat(64);
  await T.signinRun({ rand: RAND, listen: async () => ({ port: 49152, caught: new Promise(() => {}), close: () => {} }),
    openPage: u => { url = u; return false; }, page: () => "" }, p, deskKey, Date.now);
  await T.signinRenew({ tokenAsk: async (u, f) => { form = Buffer.from(f).toString("utf8"); throw new Error("offline"); } }, p, deskKey, "rt-1", SEED, SUB, Date.now);
  return { url, form };
}
function todayUrl(T, p, url) {
  const known = T.get().SIGNIN_PROVIDERS[p.id], q = new URL(url).searchParams;
  const fields = { client_id: p.clientId, response_type: "code", redirect_uri: "http://127.0.0.1:49152", scope: known.scope + (p.id === "microsoft" ? " User.Read" : ""), state: q.get("state"), nonce: q.get("nonce"),
    code_challenge: q.get("code_challenge"), code_challenge_method: "S256" };
  return known.authorize + "?" + new URLSearchParams(Object.assign(fields, known.extra)).toString();
}
function todayForm(T, p) {
  const known = T.get().SIGNIN_PROVIDERS[p.id];
  return new URLSearchParams(Object.assign({ client_id: p.clientId, grant_type: "refresh_token", refresh_token: "rt-1" }, known.refreshScope ? { scope: known.refreshScope } : {})).toString();
}
const providersOf = T => ["microsoft", "google"].map(id => ({ id, clientId: T.get().SIGNIN_PROVIDERS[id].clientId, clientSecret: "" }));
async function scopesOnScene(src) {
  const { T } = boot(src), out = {};
  for (const p of providersOf(T)) {
    const r = await requests(T, p);
    out[p.id] = { scope: new URL(r.url).searchParams.get("scope"), refresh: new URLSearchParams(r.form).get("scope"), url: r.url === todayUrl(T, p, r.url), form: r.form === todayForm(T, p) };
  }
  const policy = { plain: T.storeOnFor(null, false).on, managedUnset: T.storeOnFor({ managed: { type: "dword", value: "1" } }, false).on,
    managedOn: T.storeOnFor({ managed: { type: "dword", value: "1" }, personalstore: { type: "REG_SZ", value: "on" } }, false).on, personOff: T.storeOnFor(null, true).on };
  const ok = out.microsoft.scope === "openid profile email offline_access User.Read" && out.microsoft.refresh === "openid profile email offline_access" && out.google.scope === "openid email profile" && out.google.refresh === null
    && Object.values(out).every(x => x.url && x.form) && policy.plain === true && policy.managedUnset === false && policy.managedOn === true && policy.personOff === false;
  return { ok, detail: brief({ out, policy }) };
}
/* (a2) A SIGN-IN FROM BEFORE, whose consent also held the folder, renews by today's smaller request, at each provider, and its store comes on
   from store/keys; and a new sign-in is one page of the browser asking no folder, its store on at once. */
async function widerScene(src) {
  const FOLDER = /AppFolder|drive\.appdata/, out = {};
  for (const provider of ["microsoft", "google"]) {
    const r = await signinFlow(src, { provider, world: { googleWider: true } }), T = r.shell.T, w = r.world;
    const first = { pages: r.b.urls.length, seat: !!(r.held && r.held.cert), look: r.now && r.now.state, row: !!markKey(w.file), kinds: Array.from(new Set(w.keys)).join() }, forms = w.forms.length;
    const said = await T.signinRenewNow();
    if (T.get().storeFlight) await T.get().storeFlight;
    const asked = w.forms.map(f => new URLSearchParams(f).get("scope") || "").concat(r.b.urls.map(u => new URL(u).searchParams.get("scope"))), s = T.get().storeSyncing;
    if (s) s.stop();
    out[provider] = { first, said, renewals: w.forms.length - forms, look: T.get().storeNow && T.get().storeNow.state, folder: asked.filter(x => FOLDER.test(x)).length, other: w.other.length };
  }
  const ok = Object.values(out).every(x => x.first.pages === 1 && x.first.seat && x.first.look === "on" && x.first.row && x.first.kinds === "read:own,create:own" && x.said === "renewed" && x.renewals === 1 && x.look === "on" && x.folder === 0 && x.other === 0);
  return { ok, detail: brief(out) };
}
/* (b) and (c): a desk holding a sign-in renews quietly, seated; the look follows, its store certificate kept in memory. */
async function renewScene(src, o) {
  const world = worldOf(o);
  const shell = boot(src, Object.assign({ world, held: true, trace: true, lab: { service: STAGING, clientIds: { microsoft: MS_CLIENT }, root: rawPub(LAB_ROOT.publicKey) } }, o && o.boot));
  const { T } = shell;
  const me = T.branchIdentity(true);
  const said = await T.signinRenewNow();
  const flight = T.get().storeFlight;
  if (flight) await flight;
  const now = T.get().storeNow, held = T.signinState().held;
  return { world, shell, me, said, now, held };
}
async function lookScene(src) {
  const r = await renewScene(src);
  const n = r.now, file = r.world.file ? JSON.parse(r.world.file) : null;
  /* Enrolled at the relay, which lists the store's computers; the file holds the keys and no list (before: an empty list and rev 0, for an
     older desk; before that, the file's list named this desk). */
  const st = file ? r.world.R.stores.get(file.rt) : null, devs = st ? st.list("dev:") : [];
  const ok = r.said === "renewed" && !!r.held && !!r.held.cert && !!n && n.state === "on" && !!n.store && n.store.kind === "etiuda-store-certificate"
    && n.store.desk === r.me.key && !!file && !("devices" in file) && !("rev" in file) && devs.length === 1 && devs[0][1].pub === r.me.key && r.world.R.stores.size > 0;
  return { ok, detail: brief({ said: r.said, seat: !!(r.held && r.held.cert), state: n && n.state, why: n && n.why, store: !!(n && n.store), enrolled: devs.length, fileFields: file ? Object.keys(file).join() : null,
    other: r.world.other }) };
}
/* (c) K and S stay in their places: sealed in store.json, and in store/keys' own bodies and answers; in no other file, no trace line, no other
   body of the licence service and none of the relay's, as hex, base64 or bytes. */
async function secretsScene(src) {
  const r = await renewScene(src), row = markKey(r.world.file) || { k: "", s: "" }, hex = [row.k, row.s];
  const forms = hex.flatMap(h => [h, Buffer.from(h, "hex").toString("base64"), Buffer.from(h, "hex").toString("base64url"), Buffer.from(h, "hex").toString("latin1")]).filter(Boolean);
  const holds = b => { const x = Buffer.isBuffer(b) ? b : Buffer.from(String(b), "utf8"), s = x.toString("latin1"); return forms.some(f => s.indexOf(f) >= 0); };
  const inFiles = filesUnder(r.shell.UD).concat([r.shell.lab]).filter(f => holds(fs.readFileSync(f))).map(f => path.basename(f)), inTrace = r.shell.said.filter(holds).length;
  const inBodies = r.world.service.concat(r.world.relay).filter(holds).length, carried = r.world.keyBodies.filter(holds).length;
  const ok = !!row.k && !!row.s && !!r.now && r.now.state === "on" && inFiles.length === 0 && inTrace === 0 && inBodies === 0 && carried >= 1 && r.world.service.length >= 2 && r.world.relay.length >= 2 && r.shell.said.length > 0;
  return { ok, detail: brief({ state: r.now && r.now.state, inFiles, inTrace, lines: r.shell.said.length, inBodies, carried }) };
}
/* (d) The licence service's door takes signin/desk, signout/desk, team/leave, store/grant and store/end, and nothing else, of the service's own host. */
async function doorScene(src) {
  const { T } = boot(src);
  const calls = [];
  const fetchFn = async (u, init) => { calls.push(u); return new Response(Buffer.from("{}"), { status: 200 }); };
  const base = "https://etiuda.dev/licence/v1/";
  const take = ["signin/desk", "signout/desk", "team/leave", "store/grant", "store/end"].map(r => base + r);
  const refuse = [base + "store/other", base + "store/grant/x", base + "store/grant?x=1", base + "door/set", base + "store", "https://evil.example.test/licence/v1/store/grant",
    "http://etiuda.dev/licence/v1/store/grant", "https://etiuda.dev/licence-staging/v1/store/grant", "https://etiuda.dev/relay/v1/store/grant"];
  let refused = 0, taken = 0;
  for (const u of refuse) { try { await T.signinServiceAsk(fetchFn, u, { a: 1 }); } catch { refused++; } }
  const before = calls.length;
  for (const u of take) { try { await T.signinServiceAsk(fetchFn, u, { a: 1 }); taken++; } catch { /* counted */ } }
  const ok = refused === refuse.length && before === 0 && taken === take.length && calls.join() === take.join() && T.storeServiceAt("store/grant") === base + "store/grant";
  return { ok, detail: brief({ refused, of: refuse.length, taken, reached: calls.length }) };
}

/* (e) The relay a store is made at: production's, or the one of DOOR_RELAYS the sign-in lab names; a lab naming any other is refused whole. */
async function relayScene(src) {
  const lab = relay => ({ service: STAGING, clientIds: { microsoft: MS_CLIENT }, relay });
  const plain = boot(src).T.get(), staging = boot(src, { lab: lab("https://etiuda.dev/relay-staging/v1") }).T.get(), other = boot(src, { lab: lab("https://relay.example.test/relay/v1") }).T.get();
  const got = { plain: plain.STORE_RELAY, staging: staging.STORE_RELAY, stagingService: staging.SIGNIN_SERVICE, other: other.STORE_RELAY, otherService: other.SIGNIN_SERVICE };
  const ok = got.plain === "https://etiuda.dev/relay/v1" && got.staging === "https://etiuda.dev/relay-staging/v1" && got.stagingService === STAGING + "signin/desk"
    && got.other === "https://etiuda.dev/relay/v1" && got.otherService === "https://etiuda.dev/licence/v1/signin/desk";
  return { ok, detail: brief(got) };
}

/* (g) The look that is on starts the store's sync (shell/sync/sync.cjs): a desk key that follows, patched, reaches the relay sealed and
   the sync state beside desk.json, a key that does not follow stays out, and a sign out stops it. */
async function syncScene(src) {
  const r = await renewScene(src);
  const T = r.shell.T, sync = T.get().storeSyncing;
  const ch = sync && sync.channel();
  if (ch) await ch.idle();
  const running = !!sync && sync.running(), before = r.world.relay.length, secret = "kept-out-" + crypto.randomBytes(8).toString("hex");
  T.patchDesk(JSON.stringify({ eTheme: "dark", eTeamKeys: secret }));
  if (sync) { sync.merge(); const c = sync.channel(); if (c) { c.kick(); await c.idle(); } }
  const sent = r.world.relay.length - before;
  let state = null;
  try { state = JSON.parse(fs.readFileSync(path.join(r.shell.UD, "store", "sync.json"), "utf8")); } catch { state = null; }
  const ledger = state && state.ledger ? Object.keys(state.ledger) : [];
  const clear = r.world.relay.filter(b => b.indexOf(secret) >= 0 || b.indexOf("\"dark\"") >= 0).length;
  if (T.storeForget) T.storeForget();
  const stopped = !!sync && !sync.running();
  const ok = !!r.now && r.now.state === "on" && running && sent >= 1 && ledger.indexOf("k:eTheme") >= 0 && ledger.indexOf("k:eTeamKeys") < 0 && clear === 0 && stopped;
  return { ok, detail: brief({ state: r.now && r.now.state, running, sent, ledger, clear, stopped }) };
}

/* RETIRED, the folder-held team's removal: (gt), "A TEAM'S FOLDER IS NOT THE PERSON'S: holding a team from before through its catalog folder, the store's sync takes no team catalog into the person's store, reads the person's own catalog as removed nowhere, and writes nothing from the store into that folder", with its plant:sync-held-folder. No build holds a team at a folder now, so a catalog folder is the person's unless it is a relay team's mirror (the check "sync-team-folder"). */

/* (jp) THE SAMPLE UNTOUCHED: the store's sync names the shipped sample in the person's folder as untouched, judged by its bytes as
   isTheSample judges it, so a computer joining a store takes the store's word on it (shell/sync/sync.cjs); a copy with one byte changed,
   whatever its name, is the person's own. The edition before this one stays the sample too, so a person's untouched copy of it is not
   taken as their catalog: its bytes are read from the last commit that changed the shipped sample before its present bytes, along the
   first parents, so a fold's earlier edition is main's and not one a folded branch held on its way. */
function earlierEdition(shipped) {
  const git = (args) => nodeRequire("node:child_process").execFileSync("git", args, { cwd: ROOT, maxBuffer: 1 << 26 });
  for (const c of git(["log", "--first-parent", "--format=%H", "--", "shell/sample-catalog.ec"]).toString("utf8").split("\n").filter(Boolean)) {
    const bytes = git(["show", c + "^:shell/sample-catalog.ec"]);
    if (!bytes.equals(shipped)) return bytes;
  }
  throw new Error("jp: no earlier edition of shell/sample-catalog.ec in the history");
}
async function pristineScene(src) {
  const { T } = boot(src);
  const dir = T.storeSyncFolder(), shipped = fs.readFileSync(path.join(ROOT, "shell", "sample-catalog.ec"));
  const earlier = earlierEdition(shipped);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "sample-catalog.ec"), shipped);
  fs.writeFileSync(path.join(dir, "sample-catalog-earlier.ec"), earlier);
  /* One byte more after the document, so the copy still reads whole (a catalog that does not is held from the sync). */
  const edited = Buffer.concat([shipped, Buffer.from(" ")]);
  fs.writeFileSync(path.join(dir, "sample-catalog-copy.ec"), edited);
  const local = T.storeSyncLocal(), pristine = T.get().storeSyncPristine;
  const ok = !!local && typeof local["f:sample-catalog.ec"] === "string" && typeof local["f:sample-catalog-copy.ec"] === "string"
    && typeof local["f:sample-catalog-earlier.ec"] === "string" && !earlier.equals(shipped)
    && Array.isArray(pristine) && pristine.slice().sort().join() === "f:sample-catalog-earlier.ec,f:sample-catalog.ec";
  const sha = b => crypto.createHash("sha256").update(b).digest("hex").slice(0, 12);
  return { ok, detail: brief({ read: local ? Object.keys(local).filter(k => k.startsWith("f:")) : null, pristine,
    shipped: shipped.length + " " + sha(shipped), earlier: earlier.length + " " + sha(earlier) }) };
}

/* (rv) A REMOVAL ACROSS VOLUMES: a catalog another computer removed, where the catalog folder sits on another volume than the
   profile (every rename of it refused as EXDEV), is copied under store/kept and unlinked; where the unlink fails, the copy goes, the
   file stays where it was byte for byte, and the removal is answered as not put in place, so the next merge tries again. */
async function removalVolumeScene(src) {
  let unlinkFails = false;
  const fsWrap = real => new Proxy(real, {
    get(target, prop) {
      if (prop === "renameSync") return (from, to) => { if (/Harbour\.ec$/.test(String(from))) throw Object.assign(new Error("cross-device link not permitted"), { code: "EXDEV" }); return target.renameSync(from, to); };
      if (prop === "unlinkSync") return f => { if (unlinkFails && /[\\/]catalogs[\\/]Harbour\.ec$/.test(String(f))) throw Object.assign(new Error("busy"), { code: "EPERM" }); return target.unlinkSync(f); };
      const v = target[prop];
      return typeof v === "function" ? v.bind(target) : v;
    }
  });
  const { T, UD } = boot(src, { fsWrap });
  const dir = T.storeSyncFolder(), at = path.join(dir, "Harbour.ec"), keptDir = path.join(UD, "store", "kept");
  const bytes = Buffer.from(JSON.stringify({ kind: "etiuda-catalog", format: 2, id: "harbour" }));
  const keptNow = () => (fs.existsSync(keptDir) ? fs.readdirSync(keptDir) : []);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(at, bytes);
  unlinkFails = true;
  const half = T.storeSyncApply({ "f:Harbour.ec": null }, []);
  const stayed = fs.existsSync(at) && fs.readFileSync(at).equals(bytes), keptHalf = keptNow();
  unlinkFails = false;
  const done = T.storeSyncApply({ "f:Harbour.ec": null }, []);
  const kept = keptNow(), moved = kept.length === 1 && /Harbour\.ec$/.test(kept[0]) && fs.readFileSync(path.join(keptDir, kept[0])).equals(bytes);
  const ok = Array.isArray(half) && half.join() === "f:Harbour.ec" && stayed && keptHalf.length === 0 && Array.isArray(done) && done.length === 0 && !fs.existsSync(at) && moved;
  return { ok, detail: brief({ half, stayed, keptHalf, done, gone: !fs.existsSync(at), kept }) };
}

/* (k7) KEPT BEFORE IT IS REPLACED: a merge's patch over a catalog and a layer field, each with the version it replaces to keep. Where
   the copy cannot be kept, neither is put in place (the layer's whole key with it) and both are answered as not applied, while a key
   with no copy is; where the copy is kept and the catalog's write then fails, the file stays as it was and the copy is under kept; once
   both succeed the later is in place and the earlier kept. Every refusal is the file system's stand-in's; nothing real is held open. */
async function keepFirstScene(src) {
  let failKept = false, failCat = false;
  const busy = () => Object.assign(new Error("busy"), { code: "EBUSY" });
  const fsWrap = real => new Proxy(real, {
    get(target, prop) {
      if (prop === "writeFileSync") return (f, ...a) => {
        const s = String(f);
        if (failKept && /[\\/]store[\\/]kept[\\/]/.test(s)) throw busy();
        if (failCat && /[\\/]catalogs[\\/]Notes\.ec\./.test(s)) throw busy();
        return target.writeFileSync(f, ...a);
      };
      const v = target[prop];
      return typeof v === "function" ? v.bind(target) : v;
    }
  });
  const { T, UD } = boot(src, { fsWrap });
  const dir = T.storeSyncFolder(), at = path.join(dir, "Notes.ec"), keptDir = path.join(UD, "store", "kept");
  const sha = s => crypto.createHash("sha256").update(s).digest("hex");
  const VA = "{\"v\":\"a\"}", VB = "{\"v\":\"b\"}", PA = JSON.stringify({ edits: { c1: "a" } }), PB = JSON.stringify({ edits: { c1: "b" } });
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(at, VA);
  T.patchDesk(JSON.stringify({ ePack: PA, eTheme: "light" }));
  const by = "k-" + "1".repeat(16);
  const copies = [{ item: "f:Notes.ec", by, t: 100, h: sha(VA), value: VA }, { item: "k:ePack#edits/c1", by, t: 100, h: sha("\"a\""), value: "\"a\"" }];
  const patch = () => ({ "f:Notes.ec": VB, "k:ePack": PB, "k:eTheme": "dark" });
  const keysNow = () => { try { return JSON.parse(deskText(UD)).keys || {}; } catch { return {}; } };
  const keptNow = () => (fs.existsSync(keptDir) ? fs.readdirSync(keptDir).map(n => { try { return JSON.parse(fs.readFileSync(path.join(keptDir, n), "utf8")).value; } catch { return "?"; } }).sort() : []);
  failKept = true;
  const one = T.storeSyncApply(patch(), copies);
  const s1 = { failed: (one || []).slice().sort(), file: fs.readFileSync(at, "utf8") === VA ? "a" : "b", pack: keysNow().ePack === PA ? "a" : "b", theme: keysNow().eTheme, kept: keptNow().length };
  failKept = false; failCat = true;
  const two = T.storeSyncApply(patch(), copies);
  const s2 = { failed: (two || []).slice().sort(), file: fs.readFileSync(at, "utf8") === VA ? "a" : "b", kept: keptNow() };
  failCat = false;
  const three = T.storeSyncApply(patch(), copies);
  const s3 = { failed: three || [], file: fs.readFileSync(at, "utf8") === VB ? "b" : "a", pack: keysNow().ePack === PB ? "b" : "a", kept: keptNow() };
  const ok = s1.failed.join() === "f:Notes.ec,k:ePack" && s1.file === "a" && s1.pack === "a" && s1.theme === "dark" && s1.kept === 0
    && s2.failed.join() === "f:Notes.ec" && s2.file === "a" && s2.kept.indexOf(VA) >= 0
    && Array.isArray(three) && three.length === 0 && s3.file === "b" && s3.pack === "b" && s3.kept.indexOf(VA) >= 0 && s3.kept.indexOf("\"a\"") >= 0;
  return { ok, detail: brief({ s1, s2, s3 }) };
}

/* (t7) THE LOOK TRIED AGAIN: a look the licence service did not answer is tried again by itself, through main.js's own timers (each
   real, kept here by handle and run at once rather than waited for): at 1, 2, 4, 8, 16, 32 and 64 minutes, then no more; a look from
   outside starts again, and the service back, the look is on and nothing waits. A refusal (another person's store) is not tried again,
   and the switch turned off, a sign out and a quit each leave no timer. */
async function againScene(src) {
  const live = new Map();
  const timers = { set: (fn, ms, ...a) => { const h = setTimeout(fn, ms, ...a); live.set(h, { fn, ms }); return h; }, clear: h => { live.delete(h); clearTimeout(h); } };
  const r = await renewScene(src, { grantDown: true, boot: { timers } }), T = r.shell.T, w = r.world;
  const pending = () => { const h = T.get().storeAgainTimer; return h && live.has(h) ? live.get(h).ms : 0; };
  const fire = async () => { const h = T.get().storeAgainTimer, e = h && live.get(h); if (!e) return false; timers.clear(h); e.fn(); const f = T.get().storeFlight; if (f) await f; return true; };
  const first = r.now ? r.now.state + "/" + r.now.why : "none", gaps = [];
  for (let i = 0; i < 9 && pending(); i++) { gaps.push(pending() / 60000); await fire(); }
  const spent = !pending();
  await T.storeTurn();
  const again = pending() / 60000;
  w.grantDown = false;
  await fire();
  const back = T.get().storeNow ? T.get().storeNow.state : "none", backLeft = pending();
  w.grantRefuse = "store";
  await T.storeTurn();
  const refused = T.get().storeNow ? T.get().storeNow.state + "/" + T.get().storeNow.why : "none", refusedLeft = pending();
  w.grantRefuse = "";
  w.grantDown = true;
  await T.storeTurn();
  const beforeOff = pending();
  await T.storeSetNow("here");
  const offLeft = pending();
  await T.storeSetNow("on");
  const f1 = T.get().storeFlight;
  if (f1) await f1;
  const beforeOut = pending();
  T.signinOutNow();
  const outLeft = pending();
  const quit = await renewScene(src, { grantDown: true, boot: { timers } });
  const beforeQuit = quit.shell.T.get().storeAgainTimer && live.has(quit.shell.T.get().storeAgainTimer);
  for (const fn of quit.shell.appOn["before-quit"] || []) fn({ preventDefault() {} });
  const quitLeft = !!quit.shell.T.get().storeAgainTimer;
  for (const h of [...live.keys()]) timers.clear(h);
  const ok = first === "paused/unreached" && gaps.join() === "1,2,4,8,16,32,64" && spent && again === 1 && back === "on" && !backLeft && refused === "paused/store" && !refusedLeft
    && beforeOff === 60000 && !offLeft && beforeOut === 60000 && !outLeft && beforeQuit && !quitLeft;
  return { ok, detail: brief({ first, gaps, spent, again, back, backLeft, refused, refusedLeft, beforeOff, offLeft, beforeOut, outLeft, beforeQuit, quitLeft }) };
}

/* (t7v) WHAT THE ROW IS TOLD OF A PASSING FAILURE: "again" with the try's own time while one is set, the reason which side was not reached
   (the licence service, at a store's grant or at store/keys, "unreached"); "spent" once the tries are spent, no time; and nothing of a key, a
   token, a store's id or an address in the view. */
async function againViewScene(src) {
  const live = new Map();
  const timers = { set: (fn, ms, ...a) => { const h = setTimeout(fn, ms, ...a); live.set(h, { fn, ms, at: Date.now() + ms }); return h; }, clear: h => { live.delete(h); clearTimeout(h); } };
  const r = await renewScene(src, { grantDown: true, boot: { timers } }), T = r.shell.T, w = r.world;
  const due = () => { const h = T.get().storeAgainTimer, e = h && live.get(h); return e ? e.at : 0; };
  const fire = async () => { const h = T.get().storeAgainTimer, e = h && live.get(h); if (!e) return false; timers.clear(h); e.fn(); const f = T.get().storeFlight; if (f) await f; return true; };
  /* The shell reads the clock when it sets the try and the timer shim above reads it again a moment later, so the two times can differ by a
     millisecond or two under load; the same try is told when they agree within a second, and a time told as now is a minute off. */
  const sameTry = (a, b) => a > 0 && b > 0 && Math.abs(a - b) < 1000;
  const v1 = T.storeView(), at1 = due();
  for (let i = 0; i < 9 && T.get().storeAgainTimer; i++) await fire();
  const spent = T.storeView();
  w.grantDown = false;
  w.keysDown = 503;
  await T.storeTurn();
  const off = T.storeView(), atOff = due();
  for (const h of [...live.keys()]) timers.clear(h);
  const rt = w.file ? JSON.parse(w.file).rt : "", text = JSON.stringify([v1, spent, off]);
  const leaks = [rt, "etiuda.dev", "graph.microsoft"].filter(x => x && text.indexOf(x) >= 0).length;
  const ok = v1.line === "again" && v1.why === "unreached" && sameTry(v1.at, at1) && spent.line === "spent" && spent.why === "unreached" && !spent.at
    && off.line === "again" && off.why === "unreached" && sameTry(off.at, atOff) && leaks === 0;
  return { ok, detail: brief({ first: v1.line + "/" + v1.why, atIsTheTry: sameTry(v1.at, at1), spent: spent.line + "/" + spent.why + (spent.at ? "/at" : ""), offline: off.line + "/" + off.why, offAt: sameTry(off.at, atOff), leaks }) };
}

/* (rf) A REFUSAL IS TOLD AS ONE: the licence service refusing the store's grant for another person's store or for want of a fresh sign-in,
   and the relay refusing the store's making, each reads "refused" with its reason ("store", "signin", and the relay's told only as
   "relay"), and no short try is set. */
async function refusedViewScene(src) {
  const r = await renewScene(src), T = r.shell.T, w = r.world;
  w.grantRefuse = "store";
  await T.storeTurn();
  const store = T.storeView(), storeTry = !!T.get().storeAgainTimer;
  w.grantRefuse = "signin";
  await T.storeTurn();
  const signin = T.storeView(), signinTry = !!T.get().storeAgainTimer;
  /* The service's stale, this computer's clock out: its own reason on the row, as the other two. */
  w.grantRefuse = "stale";
  await T.storeTurn();
  const stale = T.storeView(), staleTry = !!T.get().storeAgainTimer;
  w.grantRefuse = "";
  /* A store made afresh here, so the relay is asked to make it. */
  T.storeState().keys = "";
  w.file = null;
  w.relayDown = true;
  await T.storeTurn();
  const relay = T.storeView(), relayTry = !!T.get().storeAgainTimer, look = T.get().storeNow;
  w.relayDown = false;
  const ok = store.line === "refused" && store.why === "store" && signin.line === "refused" && signin.why === "signin" && relay.line === "refused" && relay.why === "relay"
    && stale.line === "refused" && stale.why === "stale" && !staleTry
    && !!look && look.state === "paused" && look.why !== "relay" && !storeTry && !signinTry && !relayTry;
  return { ok, detail: brief({ store: store.line + "/" + store.why, signin: signin.line + "/" + signin.why, stale: stale.line + "/" + stale.why, relay: relay.line + "/" + relay.why, relaySaid: look && look.why, tries: [storeTry, signinTry, relayTry] }) };
}

/* (lk) A LOOK RUNNING IS TOLD: the page is told when a look begins and when it ends; while one runs the row says "first" on a computer
   where no look has had sync on yet and "checking" after; and a start whose renewal has not yet come, nothing looked at in this run,
   says "resuming" where the desk had sync on before and "unconnected" where it never did, not on. Each look is held at the licence service (grantGate) while the row is read. */
async function lookingScene(src) {
  const world = worldOf(), sent = [];
  const gate = () => { let release = null, reached = null; const at = new Promise(a => { reached = a; }); world.grantGate = new Promise(a => { release = a; }); world.onGrant = () => reached(); return { at, release: () => release() }; };
  const shell = boot(src, { world, held: true, lab: { service: STAGING, clientIds: { microsoft: MS_CLIENT }, root: rawPub(LAB_ROOT.publicKey) } }), T = shell.T;
  T.setWindow({ isDestroyed: () => false, webContents: { send: ch => sent.push(String(ch)) } });
  T.branchIdentity(true);
  const told = () => sent.filter(c => c === "etiuda:store").length;
  const g1 = gate(), t0 = told();
  const renewed = T.signinRenewNow();
  await g1.at;
  const mid1 = T.storeView().line, t1 = told();
  g1.release();
  await renewed;
  if (T.get().storeFlight) await T.get().storeFlight;
  const after1 = T.storeView().line, t2 = told();
  const g2 = gate();
  const second = T.storeTurn();
  await g2.at;
  const mid2 = T.storeView().line;
  g2.release();
  await second;
  const after2 = T.storeView().line;
  /* The same desk started again, its renewal not yet come: nothing looked at in this run. */
  const labNow = { service: STAGING, clientIds: { microsoft: MS_CLIENT }, root: rawPub(LAB_ROOT.publicKey) };
  const restarted = boot(src, { ud: shell.UD, world, lab: labNow }).T.storeView().line;
  /* And one whose look has never found sync on (store.json holding no certificate's end): no date. */
  const never = boot(src, { ud: shell.UD, world, lab: labNow, store: {} }).T.storeView();
  const ok = mid1 === "first" && t1 > t0 && after1 === "on" && t2 > t1 && mid2 === "checking" && after2 === "on" && restarted === "resuming" && never.line === "unconnected" && !never.since;
  return { ok, detail: brief({ mid1, toldAtStart: t1 - t0, after1, toldAtEnd: t2 - t1, mid2, after2, restarted, never: never.line + (never.since ? "/" + never.since : "") }) };
}

/* (ps) THE PAUSES AS THE ROW READS THEM: a renewal refused at the service leaves sync running on the look's current certificate, the row on;
   that certificate ended, the row says signing in is refused; with no refusal, a lapse under three days reads "lapsed" and one of three
   or more the dated pause, its date the certificate's end. */
async function pausesScene(src) {
  const r = await renewScene(src), T = r.shell.T, w = r.world;
  w.seatRefused = "token";
  await T.signinRenewNow();
  const refusedOn = T.storeView().line, said = T.signinState().held ? T.signinState().held.said : "";
  const until = T.storeState().until;
  T.storeState().until = Date.now() - 1000;
  const refusedEnded = T.storeView().line;
  T.signinState().held.said = "";
  const lapsed = T.storeView().line;
  const at = Date.now() - 4 * DAY;
  T.storeState().until = at;
  const dated = T.storeView();
  const ok = said === "token" && until > Date.now() && refusedOn === "on" && refusedEnded === "signin-refused" && lapsed === "lapsed" && dated.line === "paused" && dated.since === at;
  return { ok, detail: brief({ said, refusedOn, refusedEnded, lapsed, dated: dated.line, since: dated.since === at }) };
}

/* (e7) TURNED OFF EVERYWHERE FROM ANOTHER COMPUTER, POLICY HOLDING SYNC ON: this computer makes a new store over the ended mark from what is
   on it, and the row says so ("anew"). Nothing on the desk is lost: its desk.json and its catalog as they were, every item it had synced
   still in its sync state and written into the new store's place. Nothing in the ended store is touched: no grant, making or list asked
   for it, no store/end, and its mirror here byte for byte. The same mark where nothing holds the switch turns sync off here, as before,
   and makes nothing. */
async function anewScene(src) {
  const r = await renewScene(src, { boot: { policyText: regText({ PersonalStore: "on" }) } }), T = r.shell.T, w = r.world, UD = r.shell.UD;
  const sync = T.get().storeSyncing, idle = async () => { const c = sync && sync.channel(); if (c) { c.kick(); await c.idle(); } };
  if (sync && sync.channel()) await sync.channel().idle();
  T.patchDesk(JSON.stringify({ eAgent: "Ada", eTheme: "dark" }));
  const own = T.storeSyncFolder();
  fs.mkdirSync(own, { recursive: true });
  fs.writeFileSync(path.join(own, "Own.ec"), JSON.stringify({ kind: "etiuda-catalog", format: 2, id: "own" }));
  if (sync) sync.merge();
  await idle();
  const oldRt = w.file ? JSON.parse(w.file).rt : "", items = sync ? Object.keys(sync.state().ledger).sort() : [];
  const oldMirror = path.join(UD, "store", "mirror", oldRt);
  const snap = () => { const out = {}; for (const f of [path.join(UD, "desk.json"), path.join(own, "Own.ec")].concat(fs.existsSync(oldMirror) ? filesUnder(oldMirror) : []))
    out[path.relative(UD, f)] = crypto.createHash("sha256").update(fs.readFileSync(f)).digest("hex"); return out; };
  const before = snap();
  /* Another computer turned sync off everywhere: the row ended. */
  w.file = JSON.stringify({ kind: "etiuda-store-ended", format: 1, rt: oldRt });
  const svcFrom = w.service.length, relayFrom = w.relayAt.length;
  await T.storeTurn();
  const view = T.storeView(), now = T.get().storeNow, file = w.file ? JSON.parse(w.file) : null;
  await idle();
  const after = snap(), newRt = file && file.kind === "etiuda-store-key" ? file.rt : "";
  const askedOld = w.service.slice(svcFrom).filter(b => b.indexOf(oldRt) >= 0).length
    + w.relayAt.slice(relayFrom).filter(u => /\/(grant|devices)$/.test(u) && u.indexOf("/t/" + oldRt + "/") >= 0).length;
  const st = sync ? sync.state() : null;
  let place = "";
  try { place = fs.readFileSync(path.join(UD, "store", "mirror", newRt, "desks", T.branchIdentity(false).id, "sync.json"), "utf8"); } catch { place = ""; }
  const changed = Object.keys(before).filter(k => after[k] !== before[k]);
  /* The control: nothing holds the switch. */
  const c = await renewScene(src), cT = c.shell.T, cw = c.world, cRt = cw.file ? JSON.parse(cw.file).rt : "";
  cw.file = JSON.stringify({ kind: "etiuda-store-ended", format: 1, rt: cRt });
  await cT.storeTurn();
  const cView = cT.storeView(), cMark = /etiuda-store-ended/.test(String(cw.file));
  const ok = !!oldRt && items.indexOf("k:eAgent") >= 0 && items.indexOf("f:Own.ec") >= 0 && !!now && now.state === "on" && view.line === "anew" && view.held === true
    && !!newRt && newRt !== oldRt && T.storeState().off !== true && changed.length === 0 && Object.keys(before).length > 2 && askedOld === 0
    && !!st && st.rt === newRt && items.every(i => !!st.ledger[i]) && place.indexOf("k:eAgent") >= 0 && place.indexOf("f:Own.ec") >= 0
    && cView.line === "off" && cT.storeState().off === true && cMark;
  return { ok, detail: brief({ items, look: now && now.state + "/" + now.why, line: view.line, held: view.held, newStore: !!newRt && newRt !== oldRt, offSet: T.storeState().off === true,
    snapped: Object.keys(before).length, changed, askedOld, syncRt: !!st && st.rt === newRt, ledgerKept: !!st && items.every(i => !!st.ledger[i]), placed: place.indexOf("k:eAgent") >= 0 && place.indexOf("f:Own.ec") >= 0,
    control: cView.line + (cT.storeState().off === true ? "/off" : "") + (cMark ? "/mark" : "") }) };
}

/* (lg) THE ROW TELLS THE PAGE WHETHER A CLEAR MADE NOW WOULD TRAVEL: `ledgered` is false until this account's sync state holds a ledger that will
   merge, and true once it does, the switch and the look as they are; after Off here the ledger stays and the row still says so. Off everywhere
   (the store ended) sets `ended` in store.json and the row says no ledger though the ledger is kept; On again, a new store adopted, clears it. */
async function ledgeredScene(src) {
  const r = await renewScene(src), T = r.shell.T, UD = r.shell.UD;
  const sync = T.get().storeSyncing, idle = async () => { const c = sync && sync.channel(); if (c) { c.kick(); await c.idle(); } };
  if (sync && sync.channel()) await sync.channel().idle();
  const before = T.storeView();
  T.patchDesk(JSON.stringify({ eAgent: "Ada", eTheme: "dark" }));
  if (sync) sync.merge();
  await idle();
  const merged = T.storeView();
  const mergedLedger = Object.keys(sync.state().ledger).length;
  const fileEnded = () => { try { return JSON.parse(fs.readFileSync(path.join(UD, "store.json"), "utf8")).ended === true; } catch { return null; } };
  const kept = T.storeState().ended !== true && fileEnded() !== true;
  await T.storeSetNow("here");
  const here = T.storeView(), hereEnded = T.storeState().ended === true;
  await T.storeSetNow("on");
  const flight0 = T.get().storeFlight; if (flight0) await flight0;
  await T.storeSetNow("everywhere");
  const ended = T.storeView(), endedFlag = T.storeState().ended === true, endedFile = fileEnded(), ledgerKept = !!sync && Object.keys(sync.state().ledger).length > 0;
  await T.storeSetNow("on");
  const flight = T.get().storeFlight; if (flight) await flight;
  const again = T.storeView(), againFlag = T.storeState().ended === true, againFile = fileEnded();
  /* The ended store's ledger is set aside, dated and kept, and the new store starts with none until its first merge. */
  const asideDir = path.join(UD, "store", "ended"), asides = fs.existsSync(asideDir) ? fs.readdirSync(asideDir).filter(n => /^\d{4}-\d{2}-\d{2} \d{2}\.\d{2}\.\d{2}.*\.json$/.test(n)) : [];
  const asideLedger = asides.length === 1 ? Object.keys((JSON.parse(fs.readFileSync(path.join(asideDir, asides[0]), "utf8")).ledger) || {}).length : -1;
  const freshLedger = Object.keys(sync.state().ledger).length;
  const ok = !!sync && before.shown === true && before.on === true && before.ledgered === false && merged.on === true && merged.ledgered === true
    && mergedLedger > 0 && kept
    && here.on === false && here.ledgered === true && !hereEnded
    && ended.on === false && ended.ledgered === false && endedFlag && endedFile === true && ledgerKept
    && again.on === true && again.ledgered === false && !againFlag && againFile !== true && asides.length === 1 && asideLedger > 0 && freshLedger === 0;
  return { ok, detail: brief({ before: before.line + "/" + before.ledgered, merged: merged.line + "/" + merged.ledgered, here: here.line + "/" + here.ledgered + "/" + hereEnded,
    ended: ended.line + "/" + ended.ledgered + "/" + endedFlag + "/" + endedFile + "/ledger" + ledgerKept, again: again.line + "/" + again.ledgered + "/" + againFlag + "/" + againFile, asides: asides.length, asideLedger, freshLedger }) };
}

/* (le) THE ENDED MARK OUTLIVES A STOP BEFORE THE SET-ASIDE: On again after Off everywhere, the sync's turn stopped before it sets the ended
   store's ledger aside: store.json keeps `ended` and nothing is set aside, so the next look sets the ledger aside and then lets the mark go. */
async function endedOrderScene(src) {
  const r = await renewScene(src), T = r.shell.T, UD = r.shell.UD;
  const sync = T.get().storeSyncing, idle = async () => { const c = sync && sync.channel(); if (c) { c.kick(); await c.idle(); } };
  if (!sync) return { ok: false, detail: "no sync" };
  if (sync.channel()) await sync.channel().idle();
  T.patchDesk(JSON.stringify({ eAgent: "Ada", eTheme: "dark" }));
  sync.merge();
  await idle();
  const fileEnded = () => { try { return JSON.parse(fs.readFileSync(path.join(UD, "store.json"), "utf8")).ended === true; } catch { return null; } };
  const asideDir = path.join(UD, "store", "ended"), asides = () => (fs.existsSync(asideDir) ? fs.readdirSync(asideDir).filter(n => /\.json$/.test(n)).length : 0);
  await T.storeSetNow("everywhere");
  const endedFile = fileEnded();
  const turn = sync.turn;
  let stopped = 0;
  sync.turn = () => { stopped++; throw new Error("stopped before the set-aside"); };
  await T.storeSetNow("on");
  const flight = T.get().storeFlight; if (flight) await flight;
  const mid = { file: fileEnded(), flag: T.storeState().ended === true, asides: asides() };
  sync.turn = turn;
  await T.storeTurn();
  const after = { file: fileEnded(), flag: T.storeState().ended === true, asides: asides(), ledger: Object.keys(sync.state().ledger).length };
  const ok = endedFile === true && stopped > 0 && mid.file === true && mid.flag && mid.asides === 0 && after.file !== true && !after.flag && after.asides === 1;
  return { ok, detail: brief({ endedFile, stopped, mid, after }) };
}

/* (lw) THE ENDED MARK SURVIVES THE ACCOUNT TAKING THE STORE'S STATE: after Off everywhere, store.json named for no account (as one kept before
   accounts were named), an account seated takes it; the mark stays until that account's store is adopted, so the ended store's ledger is set
   aside then, as On again does, and a Clear made meanwhile goes into no store. */
async function endedWhoScene(src) {
  const r = await renewScene(src), T = r.shell.T, UD = r.shell.UD;
  const sync = T.get().storeSyncing, idle = async () => { const c = sync && sync.channel(); if (c) { c.kick(); await c.idle(); } };
  if (!sync) return { ok: false, detail: "no sync" };
  if (sync.channel()) await sync.channel().idle();
  T.patchDesk(JSON.stringify({ eAgent: "Ada", eTheme: "dark" }));
  sync.merge();
  await idle();
  const asideDir = path.join(UD, "store", "ended"), asides = () => (fs.existsSync(asideDir) ? fs.readdirSync(asideDir).filter(n => /\.json$/.test(n)).length : 0);
  await T.storeSetNow("everywhere");
  const ended = T.storeState().ended === true, ledger = Object.keys(sync.state().ledger).length;
  const st = T.storeState();
  st.who = ""; st.last = "";
  await T.storeSetNow("on");
  const flight = T.get().storeFlight; if (flight) await flight;
  const after = { who: !!T.storeState().who, flag: T.storeState().ended === true, asides: asides(), ledger: Object.keys(sync.state().ledger).length, on: T.storeView().line };
  const ok = ended && ledger > 0 && after.who && !after.flag && after.asides === 1 && after.ledger === 0 && after.on === "on";
  return { ok, detail: brief({ ended, ledger, after }) };
}

/* (t12) A START OFFLINE: a desk that synced, its sync state holding a kept version, starts again with its certificate standing and the
   token address out, so the start's renewal reaches nothing. The sync is loaded (its kept version counted, the row saying the passing failure over it) and the
   look is tried again by itself; once the address answers, the next try turns the store on and the sync runs, with no renewal or restart. */
async function offlineStartScene(src) {
  const live = new Map();
  const timers = { set: (fn, ms, ...a) => { const h = setTimeout(fn, ms, ...a); live.set(h, { fn, ms }); return h; }, clear: h => { live.delete(h); clearTimeout(h); } };
  const r = await renewScene(src), w = r.world, UD = r.shell.UD, first = r.shell.T.get().storeSyncing;
  if (first && first.channel()) await first.channel().idle();
  if (first) first.stop();
  const file = path.join(UD, "store", "sync.json");
  let st = null;
  try { st = JSON.parse(fs.readFileSync(file, "utf8")); } catch { st = null; }
  if (st) { st.kept.push({ item: "k:eTheme", by: "k-" + "0".repeat(16), t: 1, h: "0".repeat(64) }); fs.writeFileSync(file, JSON.stringify(st)); }
  w.tokenDown = 503; w.serviceDown = true;
  const s = boot(src, { ud: UD, world: w, lab: labOf(), timers }), T = s.T;
  const said = await T.signinRenewNow();
  if (T.get().storeFlight) await T.get().storeFlight;
  const h = T.get().storeAgainTimer, e = h && live.get(h);
  const away = { said, loaded: !!T.get().storeSyncing && T.get().storeSyncing.state().kept.length === 1, line: T.storeView().line, look: T.get().storeNow ? T.get().storeNow.state + "/" + T.get().storeNow.why : null, again: e ? e.ms / 60000 : 0 };
  w.tokenDown = 0; w.serviceDown = false;
  if (e) { timers.clear(h); e.fn(); if (T.get().storeFlight) await T.get().storeFlight; }
  const sync = T.get().storeSyncing;
  const back = { look: T.get().storeNow ? T.get().storeNow.state : null, syncing: !!sync && sync.running() };
  if (sync) sync.stop();
  for (const k of [...live.keys()]) timers.clear(k);
  const ok = !!st && away.said !== "renewed" && away.loaded && away.line === "again" && away.look === "paused/unreached" && away.again === 1 && back.look === "on" && back.syncing;
  return { ok, detail: brief({ away, back }) };
}

/* (d4f) The page's view and the switch: the first look that made the store says "on" once; This computer forgets the keys and ends
   nothing; Everywhere also posts store/end, signed by this desk over the service's lines, and ends the row; On
   again makes a new store over the mark. */
async function switchScene(src) {
  const r = await renewScene(src), T = r.shell.T, w = r.world;
  const first = T.storeView();
  const rt = r.now && r.now.state === "on" && w.file ? JSON.parse(w.file).rt : "";
  const all = await T.storeSetNow("everywhere");
  const st = T.storeState(), mark = w.file;
  await T.storeSetNow("on");
  const flight = T.get().storeFlight;
  if (flight) await flight;
  const again = T.storeView(), file = w.file ? JSON.parse(w.file) : null;
  const before = w.service.length, fileBefore = w.file;
  const here = await T.storeSetNow("here");
  const ok = first.line === "on" && first.say === "on" && !!rt && all.line === "off" && st.off === true && st.keys === "" && w.ended === rt
    && /"kind":"etiuda-store-ended"/.test(String(mark)) && String(mark).indexOf(rt) >= 0 && again.line === "on" && !!file && file.kind === "etiuda-store-key" && file.rt !== rt
    && here.line === "off" && T.storeState().off === true && T.storeState().keys === "" && w.service.length === before && sameStore(w.file, fileBefore);
  return { ok, detail: brief({ first: first.line + "/" + first.say, everywhere: all.line, ended: w.ended === rt ? "signed, this store" : w.ended, mark: /etiuda-store-ended/.test(String(mark)),
    againLine: again.line, newStore: !!file && file.rt !== rt, here: here.line, hereSent: w.service.length - before }) };
}

/* The row still the same store's: This computer leaves the store's list (d4h) and leaves the row as it is. */
const sameStore = (a, b) => { try { const x = JSON.parse(a), y = JSON.parse(b); return x.kind === "etiuda-store-key" && x.rt === y.rt && x.k === y.k && x.s === y.s; } catch { return false; } };
/* The keys the relay's store holds enrolled, by the store's own object in memory. */
const enrolled = (w, rt) => { const st = w.R.stores.get(rt); return st ? st.list("dev:").length : -1; };

/* The person's second computer, holding all this one synced, so this one may leave the list. */
async function heldElsewhere(src, T, w) {
  const two = boot(src, { world: w, held: true, lab: labOf() }).T;
  two.branchIdentity(true);
  await two.signinRenewNow();
  if (two.get().storeFlight) await two.get().storeFlight;
  await T.storeTurn(); await roundOf(T);
  await two.storeTurn(); await roundOf(two); await roundOf(two);
  await T.storeTurn(); await roundOf(T);
  const s = two.get().storeSyncing; if (s) s.stop();
  clearTimeout(two.get().storeSyncTimer);
}
/* (d4h) This computer, turned off here with another holding what it synced, leaves the store's list: the relay withdraws its key by this computer's own signed leave, the
   folder's file left as it was (before: written without it), no grant asked, and nothing is left owed. */
async function leaveScene(src) {
  const r = await renewScene(src), T = r.shell.T, w = r.world;
  await heldElsewhere(src, T, w);
  const was = w.file, rt = was ? JSON.parse(was).rt : "";
  const before = enrolled(w, rt), asked = w.service.length;
  const off = await T.storeSetNow("here");
  const left = JSON.parse(fs.readFileSync(path.join(r.shell.UD, "store.json"), "utf8"));
  const leaves = w.relayAt.filter(x => /\/leave$/.test(x)).length;
  const ok = !!rt && before === 2 && off.line === "off" && enrolled(w, rt) === 1 && w.file === was && leaves === 1 && w.service.length === asked && !left.leave && !left.keys;
  return { ok, detail: brief({ before, after: enrolled(w, rt), line: off.line, folderUntouched: w.file === was, leaves, serviceAsked: w.service.length - asked, leaveKept: !!left.leave }) };
}
/* (d4i) The relay not reached at This computer: the keys are kept sealed as owed (no relay team id in the file's text), the folder's file
   left as it was (before: written without it at once), and the next seated renewal has the relay withdraw it, no grant asked (before: under a
   fresh store certificate); then nothing is owed. */
async function leaveOwedScene(src) {
  const r = await renewScene(src), T = r.shell.T, w = r.world;
  await heldElsewhere(src, T, w);
  const rt = w.file ? JSON.parse(w.file).rt : "";
  w.relayDown = true;
  const off = await T.storeSetNow("here");
  const text = fs.readFileSync(path.join(r.shell.UD, "store.json"), "utf8"), kept = JSON.parse(text);
  const still = enrolled(w, rt), fileDown = w.file;
  w.relayDown = false;
  const grants = w.service.filter(b => /"lead"/.test(b)).length;
  await T.signinRenewNow();
  const flight = T.get().storeLeaveFlight;
  if (flight) await flight;
  const left = JSON.parse(fs.readFileSync(path.join(r.shell.UD, "store.json"), "utf8"));
  const ok = !!rt && off.line === "off" && !!kept.leave && text.indexOf(rt) < 0 && still === 2 && fileDown === w.file && !!fileDown
    && enrolled(w, rt) === 1 && !left.leave && w.service.filter(b => /"lead"/.test(b)).length === grants && T.storeView().line === "off";
  return { ok, detail: brief({ line: off.line, keptSealed: !!kept.leave && text.indexOf(rt) < 0, whileDown: still, folderUntouched: fileDown === w.file,
    after: enrolled(w, rt), owedAfter: !!left.leave, grantsAsked: w.service.filter(b => /"lead"/.test(b)).length - grants }) };
}

/* (d4j) The store's room and the account's seat, as the row reads them: a write refused as team-size says full, any other refusal leaves
   it, a write taken empties it; a renewal refused for want of a free seat, or answered with no certificate after this computer synced, says no seat, the switch on; a freed seat
   ("signin") is the sign-in's moment and not this line. */
async function roomSeatScene(src) {
  const r = await renewScene(src), T = r.shell.T, w = r.world;
  const on = T.storeView().line;
  T.storeRoom("team-size");
  const full = T.storeView();
  T.storeRoom("rate");
  const still = T.storeView().line;
  T.storeRoom("");
  const emptied = T.storeView().line;
  const seats = {};
  for (const why of ["full", "signin"]) {
    w.seatRefused = why;
    await T.signinRenewNow();
    seats[why] = T.storeView();
  }
  /* A second computer whose renewal is answered with no certificate at all, after it has synced. */
  const b = await renewScene(src);
  b.world.seatRefused = "none";
  await b.shell.T.signinRenewNow();
  seats.none = b.shell.T.storeView();
  const ok = on === "on" && full.line === "full" && full.on === true && still === "full" && emptied === "on"
    && seats.full.line === "noseat" && seats.full.on === true && seats.signin.shown === true && seats.signin.line !== "noseat" && seats.none.line === "noseat" && seats.none.on === true;
  return { ok, detail: brief({ on, full: full.line, afterRate: still, afterTaken: emptied, noneFree: seats.full.line, freed: seats.signin.line, noCertificate: seats.none.shown ? seats.none.line : "not shown" }) };
}

/* (d4k) A store/end refused as one that can never succeed (400) ends the retry: the row returns to "This computer only", nothing
   is kept owed, a line is in the sign-in's trace, and no renewal posts it again. */
const endsPosted = w => w.service.filter(b => { try { const j = JSON.parse(b); return Object.keys(j).sort().join() === "desk,rt,sig,t"; } catch { return false; } }).length;
async function endNeverScene(src) {
  const r = await renewScene(src), T = r.shell.T, w = r.world;
  w.endStatus = 400;
  const off = await T.storeSetNow("everywhere");
  const kept = JSON.parse(fs.readFileSync(path.join(r.shell.UD, "store.json"), "utf8")), posted = endsPosted(w);
  await T.signinRenewNow();
  const traced = r.shell.said.filter(l => /^etiuda: sign-in microsoft store\/end: refused \| status=400/.test(l)).length;
  const ok = off.line === "off" && !kept.owed && posted === 1 && endsPosted(w) === 1 && traced === 1;
  return { ok, detail: brief({ line: off.line, owed: !!kept.owed, posted, postedAfterRenewal: endsPosted(w), traced }) };
}
/* (d4l) A store/end refused for want of a sign-in (403) stays owed, the row saying so: posted again at each renewal while signed in, never
   while signed out, and ended by the 200 that follows. A desk that still holds a sign-in the service has since freed is answered the same
   alike 200 and stops retrying; nothing is lost, since the service posts its own store/end when it frees a seat. */
async function endSigninScene(src) {
  const r = await renewScene(src), T = r.shell.T, w = r.world;
  w.endStatus = 403;
  const off = await T.storeSetNow("everywhere");
  await T.signinRenewNow();
  await new Promise(a => setTimeout(a, 40));
  const again = endsPosted(w), still = T.storeView().line;
  const held = T.signinState().held;
  T.signinState().held = null;
  await T.signinRenewNow();
  await new Promise(a => setTimeout(a, 40));
  const signedOut = endsPosted(w);
  T.signinState().held = held;
  w.endStatus = 0;
  await T.signinRenewNow();
  for (let i = 0; i < 50 && T.storeView().line !== "off"; i++) await new Promise(a => setTimeout(a, 20));
  const after = T.storeView().line, left = JSON.parse(fs.readFileSync(path.join(r.shell.UD, "store.json"), "utf8"));
  const ok = off.line === "ending" && again === 2 && still === "ending" && signedOut === 2 && endsPosted(w) === 3 && after === "off" && !left.owed;
  return { ok, detail: brief({ line: off.line, postedByRenewal: again, still, postedSignedOut: signedOut - again, final: endsPosted(w), after, owedAfter: !!left.owed }) };
}

/* (d4g) A store/end the service did not answer is owed: kept sealed in store.json, the row's line "ending" meanwhile, posted again at
   the next renewal and gone once answered. */
async function owedScene(src) {
  const r = await renewScene(src), T = r.shell.T, w = r.world;
  const rt = r.now && r.now.state === "on" && w.file ? JSON.parse(w.file).rt : "";
  w.endDown = true;
  const off = await T.storeSetNow("everywhere");
  const text = fs.readFileSync(path.join(r.shell.UD, "store.json"), "utf8"), kept = JSON.parse(text);
  w.endDown = false;
  w.ended = "";
  await T.signinRenewNow();
  for (let i = 0; i < 50 && !w.ended; i++) await new Promise(a => setTimeout(a, 20));
  await new Promise(a => setTimeout(a, 20));
  const after = T.storeView(), left = JSON.parse(fs.readFileSync(path.join(r.shell.UD, "store.json"), "utf8"));
  const ok = !!rt && off.line === "ending" && !!kept.owed && text.indexOf(rt) < 0 && w.ended === rt && after.line === "off" && !left.owed;
  return { ok, detail: brief({ whileOwed: off.line, keptSealed: !!kept.owed && text.indexOf(rt) < 0, retried: w.ended === rt ? "signed, this store" : w.ended, after: after.line, left: !!left.owed }) };
}

/* (m) OFF EVERYWHERE WHERE THE PERSON'S ROW IS NOT ENDED (how: "browser" an end wanting a sign-in in the browser, "refused" one answered as
   malformed, "down" and "throw" a service not answering): the store itself is ended, the row says it is off here and not yet everywhere and
   why, no look and no restart makes a new store or writes the row, and once the service takes the end the next renewal ends it and the row
   says off. */
const markKey = f => { try { const j = JSON.parse(f); return j.kind === "etiuda-store-key" ? j : null; } catch { return null; } };
const markOf = f => { try { const j = JSON.parse(f); return j.kind === "etiuda-store-ended" ? j.rt : ""; } catch { return ""; } };
const teamsMade = w => w.relayAt.filter(u => /^POST .*\/teams$/.test(u)).length;
const markLab = () => ({ service: STAGING, clientIds: { microsoft: MS_CLIENT }, root: rawPub(LAB_ROOT.publicKey) });
async function lineIs(T, line) { for (let i = 0; i < 60 && T.storeView().line !== line; i++) await new Promise(a => setTimeout(a, 20)); return T.storeView().line === line; }
function markFailing(how, w) {
  return on => { w.keysDown = on && how === "down" ? 503 : on && how === "refused" ? 400 : 0; w.keysThrow = on && how === "throw" ? "end" : ""; w.stale = on && how === "browser"; };
}
async function markFailScene(src, how) {
  const r = await renewScene(src), w = r.world;
  {
    const T = r.shell.T, rt = w.file && markKey(w.file) ? markKey(w.file).rt : "", keyBefore = w.file, fail = markFailing(how, w);
    const want = { browser: "browser", refused: "refused", down: "unreached", throw: "unreached" }[how];
    fail(true);
    const off = await T.storeSetNow("everywhere");
    const stores0 = w.R.stores.size, teams0 = teamsMade(w);
    const first = { line: off.line, why: off.why, ended: w.ended === rt, keyStays: w.file === keyBefore };
    await T.storeTurn(); await T.storeTurn();
    await T.signinRenewNow();
    if (T.get().storeFlight) await T.get().storeFlight;
    const during = T.storeView(), look = T.get().storeNow;
    const two = boot(src, { ud: r.shell.UD, world: w, lab: markLab() }), T2 = two.T;
    const restarted = T2.storeView();
    T2.branchIdentity(true);
    await T2.signinRenewNow(); await T2.storeTurn(); await T2.storeTurn();
    const after = T2.storeView();
    const kept = JSON.parse(fs.readFileSync(path.join(r.shell.UD, "store.json"), "utf8"));
    const noStore = w.R.stores.size === stores0 && teamsMade(w) === teams0 && w.file === keyBefore && !look;
    fail(false);
    await T2.signinRenewNow();
    const landed = await lineIs(T2, "off");
    await T2.storeTurn();
    const done = JSON.parse(fs.readFileSync(path.join(r.shell.UD, "store.json"), "utf8"));
    const ok = !!rt && first.line === "marking" && first.why === want && first.ended && first.keyStays && during.line === "marking" && during.why === want
      && restarted.line === "marking" && after.line === "marking" && after.why === want && !!kept.marked && kept.markWhy === want && JSON.stringify(kept).indexOf(rt) < 0 && noStore
      && landed && markOf(w.file) === rt && !done.marked && w.R.stores.size === stores0 && teamsMade(w) === teams0;
    return { ok, detail: brief({ first, during: during.line + "/" + during.why, restarted: restarted.line, after: after.line + "/" + after.why, markSealed: !!kept.marked, noStoreMade: noStore, landed, markIsThisStore: markOf(w.file) === rt, stores: w.R.stores.size - stores0, teams: teamsMade(w) - teams0 }) };
  }
}
/* (m4) The control: an Off everywhere whose mark lands at once says off, leaves the mark and keeps nothing owed. */
async function markLandsScene(src) {
  const r = await renewScene(src), T = r.shell.T, w = r.world, rt = w.file && markKey(w.file) ? markKey(w.file).rt : "";
  const off = await T.storeSetNow("everywhere");
  const kept = JSON.parse(fs.readFileSync(path.join(r.shell.UD, "store.json"), "utf8"));
  const ok = !!rt && off.line === "off" && markOf(w.file) === rt && !kept.marked && w.ended === rt;
  return { ok, detail: brief({ line: off.line, mark: markOf(w.file) === rt, owed: !!kept.marked }) };
}
/* (m5) A person who turns sync On again by their own act is not stopped, and no mark owed from the earlier Off everywhere outlives it: the
   next Off here says off, and no later renewal writes the old store's mark over the new store's key file. */
async function markOnAgainScene(src) {
  const r = await renewScene(src), T = r.shell.T, w = r.world, rt = w.file && markKey(w.file) ? markKey(w.file).rt : "";
  w.stale = true;
  await T.storeSetNow("everywhere");
  const owedLine = T.storeView().line;
  w.stale = false;
  await T.storeSetNow("on");
  if (T.get().storeFlight) await T.get().storeFlight;
  const on = T.storeView().line, fresh = markKey(w.file);
  await T.storeSetNow("here");
  const here = T.storeView().line;
  const kept = JSON.parse(fs.readFileSync(path.join(r.shell.UD, "store.json"), "utf8"));
  await T.signinRenewNow();
  await new Promise(a => setTimeout(a, 60));
  const still = markKey(w.file);
  const ok = owedLine === "marking" && on === "on" && !!fresh && here === "off" && !kept.marked && !!still && still.rt === fresh.rt;
  return { ok, detail: brief({ owed: owedLine, on, keyBack: !!fresh, here, owedKept: !!kept.marked, keyAfter: still ? "key" : "other" }) };
}
/* (m6) Where the row names another store by the time the end is retried, it is left as it is and the debt is cleared. */
async function markOtherFileScene(src) {
  const r = await renewScene(src), T = r.shell.T, w = r.world;
  w.stale = true;
  await T.storeSetNow("everywhere");
  const other = JSON.stringify({ kind: "etiuda-store-key", format: 1, k: "a".repeat(64), s: "b".repeat(64), rt: "c".repeat(32), url: "https://etiuda.dev/relay/v1/x" });
  w.file = other;
  w.stale = false;
  await T.signinRenewNow();
  const cleared = await lineIs(T, "off");
  const kept = JSON.parse(fs.readFileSync(path.join(r.shell.UD, "store.json"), "utf8"));
  const ok = cleared && w.file === other && !kept.marked;
  return { ok, detail: brief({ cleared, foreignKeyKept: w.file === other, owed: !!kept.marked }) };
}

/* (w) ANOTHER PERSON ON THIS DESK: person A synced here; person B, who has no row yet, is seated on the same Windows
   profile, after A signed out (w1, whose sign-out leaves no keys in store.json) or straight over A's sign-in. Nothing of A's reaches B:
   no row of B's is written with A's K or S by the look (w1, w1d), by a This computer A left owed (w2), and no store/end A
   left owed is posted under B (w3); B's look makes no store of B's on this desk while the desk's content is A's (x). */
const sealedOf = s => Buffer.from(Buffer.from(String(s), "utf8").map(b => b ^ 0x5a)).toString("base64");
function seatAnother(T, w, was, sub) {
  T.signinState().held = Object.assign({}, was, { sub: sealedOf(sub || "sub-of-another-person"), refresh: sealedOf("rt-of-another-person") });
  w.file = null;
}
const hasKeysOf = (text, keys) => !!text && !!keys && (String(text).indexOf(keys.k) >= 0 || String(text).indexOf(keys.s) >= 0);
async function anotherScene(src, door, out) {
  const r = await renewScene(src), T = r.shell.T, w = r.world;
  const a = w.file ? JSON.parse(w.file) : null;
  let owed = true;
  if (door === "leave") { await heldElsewhere(src, T, w); w.relayDown = true; await T.storeSetNow("here"); w.relayDown = false; owed = !!T.storeState().leave; }
  if (door === "owed") { w.endDown = true; await T.storeSetNow("everywhere"); w.endDown = false; }
  const heldA = T.signinState().held;
  if (out) T.signinOutNow();
  const left = JSON.parse(fs.readFileSync(path.join(r.shell.UD, "store.json"), "utf8")), ends = endsPosted(w);
  seatAnother(T, w, heldA);
  if (door === "leave") { await T.storeLeaveNow(null); }
  if (door === "owed") { await T.signinRenewNow(); await new Promise(x => setTimeout(x, 40)); }
  if (door === "look") { await T.storeTurn(); }
  const intoB = hasKeysOf(w.file, a), b = w.file ? JSON.parse(w.file) : null;
  const n = T.get().storeNow;
  const ok = !!a && owed && !intoB && (door !== "owed" || endsPosted(w) === ends) && (door !== "look" || (!!n && n.state === "on" && !!b && b.rt !== a.rt))
    && (!out || (!left.keys && !left.leave));
  return { ok, detail: brief({ door, out: !!out, keptAtOut: !!left.keys || !!left.leave, aKeysInB: intoB, bFile: b ? (b.kind || "?") : null, bStore: !!b && !!a && b.rt !== a.rt, look: n && n.state + "/" + n.why, endsUnderB: endsPosted(w) - ends }) };
}

/* (x) A DIFFERENT ACCOUNT AFTER ANOTHER ON THIS PROFILE: A synced here; B is seated, after A signed out (x1) or straight over A (x1d).
   The desk asks nobody whose its content is: B's first look sets A's content aside by itself (dated folder under Set aside, nothing
   deleted) and B starts from its own account, none of A's content or keys reaching B's store. Same account back is the ordinary case
   (x2). A, back after B, is the account that is not last seated, so it starts from its own account the same way (x3, x5). */
/* The set-aside by itself, as B's first look runs it (storeTurn): {ok, kept, folder} as the page learns it from the shell: ok where the
   desk now starts from this account, kept where a set-aside failed with something left in its folder, folder the dated one. */
async function startOf(T, UD) {
  await T.storeTurn();
  if (T.get().storeFlight) await T.get().storeFlight;
  const say = T.get().storeAsideSay, st = storeJson(UD) || {};
  return { ok: say === "start", kept: say === "kept", folder: (say === "start" || say === "kept") && st.aside ? path.join(UD, "Previous account", st.aside) : "" };
}
const storeTree = UD => { const root = path.join(UD, "store"); if (!fs.existsSync(root)) return ""; return filesUnder(root).sort().map(p => path.relative(root, p) + "=" + crypto.createHash("sha256").update(fs.readFileSync(p)).digest("hex")).join("|"); };
const deskText = UD => { try { return fs.readFileSync(path.join(UD, "desk.json"), "utf8"); } catch { return null; } };
const storeJson = UD => { try { return JSON.parse(fs.readFileSync(path.join(UD, "store.json"), "utf8")); } catch { return null; } };
async function heldScene(src, out) {
  const r = await renewScene(src), T = r.shell.T, w = r.world, UD = r.shell.UD;
  const sync = T.get().storeSyncing, ch = sync && sync.channel();
  if (ch) await ch.idle();
  const a = w.file ? JSON.parse(w.file) : null, heldA = T.signinState().held, whoA = (storeJson(UD) || {}).who;
  T.patchDesk(JSON.stringify({ eAgent: "Alice" }));
  if (out) T.signinOutNow();
  const deskA = fs.readFileSync(path.join(UD, "desk.json")), storeA = fs.readFileSync(path.join(UD, "store.json")), treeA = storeTree(UD);
  seatAnother(T, w, heldA);
  const startsAt = w.relay.length;
  const ans = await startOf(T, UD);
  const sy = T.get().storeSyncing;
  if (sy && sy.channel()) await sy.channel().idle();
  const told = T.storeView().aside;
  r.shell.ipc.on["etiuda:store-said"]({ senderFrame: { parent: null, url: "file:///desk/engine/etiuda.html" } });
  const toldAgain = T.storeView().aside;
  const kept = storeJson(UD) || {}, bKeys = w.file ? JSON.parse(w.file) : null, f = ans.folder;
  const aside = f && fs.existsSync(path.join(f, "desk.json")) && fs.readFileSync(path.join(f, "desk.json")).equals(deskA)
    && fs.existsSync(path.join(f, "store.json")) && fs.readFileSync(path.join(f, "store.json")).equals(storeA)
    && (!treeA || (fs.existsSync(path.join(f, "store")) && storeTree(f) === treeA));
  const deskNow = JSON.parse(deskText(UD) || "{}").keys || {};
  const got = { started: ans.ok, told, toldAgain, aside: !!aside, whose: kept.who === whoA ? "A" : "B", last: kept.last === kept.who ? "B" : "other", ask: kept.ask || "", look: T.get().storeNow ? T.get().storeNow.state : null,
    bStore: !!bKeys && bKeys.rt !== a.rt, syncing: !!T.get().storeSyncing && T.get().storeSyncing.running(), relayCalls: w.relay.length - startsAt, aGone: !("eAgent" in deskNow),
    leaked: w.relay.slice(startsAt).some(buf => /Alice/.test(Buffer.from(buf).toString("utf8"))) || hasKeysOf(w.file, a) };
  const ok = !!a && a.kind === "etiuda-store-key" && got.started && got.told === "start" && !got.toldAgain && got.aside && got.whose === "B" && got.last === "B" && !got.ask && got.look === "on" && got.bStore && got.syncing
    && got.relayCalls > 0 && got.aGone && !got.leaked;
  return { ok, detail: brief(got) };
}
/* (x1u) "USE ANOTHER ACCOUNT" TO ONE THE SERVICE GIVES NO SEAT (finding 11): A
   synced on two computers of one store; on the first, B signs in through the shell's own handler and the service answers ok with no
   certificate. Nothing reads the sync row; only the channels' own cycles run, as their poll does. The first computer's sync is stopped
   and A's keys gone from store.json, as a sign out leaves them, and nothing crosses either way. */
async function switchUnseatedScene(src) {
  const ws = globalThis.WebSocket;
  globalThis.WebSocket = undefined; /* the channels poll, so their own cycles are driven here and no socket is opened */
  try {
    const r = await signinFlow(src, { quiet: true }), T = r.shell.T, w = r.world;
    const s1 = T.get().storeSyncing;
    if (s1 && s1.channel()) await s1.channel().idle();
    const two = boot(src, { world: w, held: true, lab: labOf() }), T2 = two.T;
    T2.branchIdentity(true);
    await T2.signinRenewNow();
    if (T2.get().storeFlight) await T2.get().storeFlight;
    await T.storeTurn();
    const s2 = T2.get().storeSyncing, d1 = T.storeSyncFolder(), d2 = T2.storeSyncFolder();
    fs.mkdirSync(d1, { recursive: true });
    fs.mkdirSync(d2, { recursive: true });
    const poll = async (sync, n) => { for (let i = 0; i < n; i++) { const c = sync && sync.channel(); if (c) { c.kick(); await c.idle(); } } };
    const has = (dir, name, text) => { try { return fs.readFileSync(path.join(dir, name), "utf8") === text; } catch { return false; } };
    fs.writeFileSync(path.join(d1, "before.ec"), "{\"c\":1}");
    await poll(s1, 2); await poll(s2, 2);
    const control = has(d2, "before.ec", "{\"c\":1}");
    w.seatRefused = "none";
    r.mode.sub = "sub-of-another-person";
    await pressAgain(r, "microsoft");
    const held = T.signinState().held, kept = storeJson(r.shell.UD) || {}, running = !!s1 && s1.running();
    fs.writeFileSync(path.join(d1, "up.ec"), "{\"c\":2}");
    await poll(s1, 2); await poll(s2, 2);
    fs.writeFileSync(path.join(d2, "down.ec"), "{\"c\":3}");
    await poll(s2, 2); await poll(s1, 2);
    const got = { control, b: !!held && !held.cert && held.sub === sealedOf("sub-of-another-person"), running, keys: !!kept.keys, up: has(d2, "up.ec", "{\"c\":2}"), down: has(d1, "down.ec", "{\"c\":3}") };
    if (s2) s2.stop();
    if (s1) s1.stop();
    const ok = !!s1 && !!s2 && got.control && got.b && !got.running && !got.keys && !got.up && !got.down;
    return { ok, detail: brief(got) };
  } finally { globalThis.WebSocket = ws; }
}
/* (x1n) THE SWITCH THE SERVICE NEVER ANSWERS: A synced on two
   computers; on the first, B signs in through the shell's own handler while the licence service cannot be reached. The switch is not
   made: A still held with its certificate, no signout owed in memory or in signin.json, no signin/desk posted for B, A's keys still in
   store.json and its sync running; with only the channels' own cycles and nothing reading the row, A's sync still crosses both ways. */
async function switchUnreachedScene(src) {
  const ws = globalThis.WebSocket;
  globalThis.WebSocket = undefined; /* the channels poll, so their own cycles are driven here and no socket is opened */
  try {
    const r = await signinFlow(src, { quiet: true }), T = r.shell.T, w = r.world;
    const s1 = T.get().storeSyncing;
    if (s1 && s1.channel()) await s1.channel().idle();
    const two = boot(src, { world: w, held: true, lab: labOf() }), T2 = two.T;
    T2.branchIdentity(true);
    await T2.signinRenewNow();
    if (T2.get().storeFlight) await T2.get().storeFlight;
    await T.storeTurn();
    const s2 = T2.get().storeSyncing, d1 = T.storeSyncFolder(), d2 = T2.storeSyncFolder();
    fs.mkdirSync(d1, { recursive: true });
    fs.mkdirSync(d2, { recursive: true });
    const poll = async (sync, n) => { for (let i = 0; i < n; i++) { const c = sync && sync.channel(); if (c) { c.kick(); await c.idle(); } } };
    const has = (dir, name, text) => { try { return fs.readFileSync(path.join(dir, name), "utf8") === text; } catch { return false; } };
    const heldA = T.signinState().held, asked = w.seatTries || 0;
    w.serviceDown = true;
    r.mode.sub = "sub-of-another-person";
    await pressAgain(r, "microsoft");
    w.serviceDown = false;
    const held = T.signinState().held, kept = storeJson(r.shell.UD) || {};
    let file = {};
    try { file = JSON.parse(fs.readFileSync(path.join(r.shell.UD, "signin.json"), "utf8")); } catch { file = {}; }
    fs.writeFileSync(path.join(d1, "up.ec"), "{\"c\":2}");
    await poll(s1, 2); await poll(s2, 2);
    fs.writeFileSync(path.join(d2, "down.ec"), "{\"c\":3}");
    await poll(s2, 2); await poll(s1, 2);
    const got = { a: !!held && held.sub === heldA.sub && !!held.cert, owed: T.signinState().out !== undefined || file.out !== undefined, seatAsked: (w.seatTries || 0) - asked,
      keys: !!kept.keys, running: !!s1 && s1.running(), up: has(d2, "up.ec", "{\"c\":2}"), down: has(d1, "down.ec", "{\"c\":3}") };
    if (s2) s2.stop();
    if (s1) s1.stop();
    const ok = !!s1 && !!s2 && got.a && !got.owed && got.seatAsked === 0 && got.keys && got.running && got.up && got.down;
    return { ok, detail: brief(got) };
  } finally { globalThis.WebSocket = ws; }
}
/* (x4) What the desk keeps of whose it is: with B seated over A's content, store.json names B's account as the state's and as last seated,
   and owes no answer; B's sign-out deletes nothing of the store's state, its mirror or desk.json but the signed-in account's own name and
   address (signinNameForget: the next account never shows them); A back, A starts in turn. */
const ACCOUNT_OWN_KEYS = ["eAccountName", "eAccountAddress"];
const deskDiff = (a, b) => {
  let x = null, y = null;
  try { x = JSON.parse(a); y = JSON.parse(b); } catch { return ["unreadable"]; }
  if (!x || !y) return ["unreadable"];
  /* The file's keys are its desk's; "saved", when it was written, moves with any write. */
  const diff = (a, b) => Array.from(new Set(Object.keys(a).concat(Object.keys(b)))).filter(k => JSON.stringify(a[k]) !== JSON.stringify(b[k]));
  const inner = o => (o.keys && typeof o.keys === "object" ? o.keys : {});
  return diff(inner(x), inner(y)).concat(diff(x, y).filter(k => k !== "keys" && k !== "saved").map(k => "file:" + k)).sort();
};
const whoOf = (provider, sub) => crypto.createHash("sha256").update("etiuda-store-who\n" + provider + "\n" + sub, "utf8").digest("hex").slice(0, 32);
async function recordScene(src) {
  const r = await renewScene(src), T = r.shell.T, w = r.world, UD = r.shell.UD;
  const sync = T.get().storeSyncing, ch = sync && sync.channel();
  if (ch) await ch.idle();
  const heldA = T.signinState().held, whoA = whoOf(heldA.provider, SUB), whoB = whoOf(heldA.provider, "sub-of-another-person");
  seatAnother(T, w, heldA);
  await startOf(T, UD);
  const seated = storeJson(UD) || {};
  const tree = storeTree(UD), desk = deskText(UD);
  T.signinOutNow();
  const deskGone = deskDiff(desk, deskText(UD));
  const out = storeJson(UD) || {}, keptTree = storeTree(UD) === tree, keptDesk = deskGone.every(k => ACCOUNT_OWN_KEYS.includes(k) && !(k in ((JSON.parse(deskText(UD)) || {}).keys || {})));
  T.signinState().held = heldA;
  await startOf(T, UD);
  const back = storeJson(UD) || {};
  const name = v => (v === whoA ? "A" : v === whoB ? "B" : v ? "other" : "none");
  const got = { whose: name(seated.who), last: name(seated.last), ask: name(seated.ask), afterOut: out.who === whoB && out.last === whoB && !out.ask,
    syncState: keptTree ? "as it was" : "changed", desk: keptDesk ? "as it was" : "changed", deskGone: deskGone.join(","), backWhose: name(back.who), backLast: name(back.last), backAsk: name(back.ask) };
  const ok = got.whose === "B" && got.last === "B" && got.ask === "none" && got.afterOut && keptTree && keptDesk && got.backWhose === "A" && got.backLast === "A" && got.backAsk === "none";
  return { ok, detail: brief(got) };
}
/* (x5) The rule is symmetric: A synced; B is seated and edits the desk; B signs out; A comes back. A was not the account last seated, so
   A starts from its own account as B did: B's edit goes aside with the rest, A's store is looked at and merged as A's own. */
async function returnScene(src) {
  const r = await renewScene(src), T = r.shell.T, w = r.world, UD = r.shell.UD;
  const sync = T.get().storeSyncing, ch = sync && sync.channel();
  if (ch) await ch.idle();
  const heldA = T.signinState().held, aFile = w.file;
  T.signinOutNow();
  seatAnother(T, w, heldA);
  await startOf(T, UD);
  T.patchDesk(JSON.stringify({ eTheme: "dark" }));
  if (T.get().storeSyncTimer) clearTimeout(T.get().storeSyncTimer);
  const deskB = fs.readFileSync(path.join(UD, "desk.json"));
  T.signinOutNow();
  T.signinState().held = heldA;
  w.file = aFile;
  const back = await startOf(T, UD);
  const again = T.get().storeSyncing, c2 = again && again.channel();
  if (c2) await c2.idle();
  T.storeSyncSoon();
  const timer = !!T.get().storeSyncTimer;
  if (T.get().storeSyncTimer) clearTimeout(T.get().storeSyncTimer);
  let ledger = {};
  try { ledger = JSON.parse(fs.readFileSync(path.join(UD, "store", "sync.json"), "utf8")).ledger || {}; } catch { ledger = {}; }
  const desk = deskText(UD) || "";
  const f = back.folder, asideDesk = f && fs.existsSync(path.join(f, "desk.json")) ? fs.readFileSync(path.join(f, "desk.json")) : null;
  const got = { started: back.ok, look: T.get().storeNow ? T.get().storeNow.state : null, syncing: !!again && again.running(), mergeSet: timer,
    editAside: !!asideDesk && asideDesk.equals(deskB) && /"eTheme":\s*"dark"/.test(asideDesk.toString("utf8")), editMerged: !!ledger["k:eTheme"], editOnDesk: /"eTheme":\s*"dark"/.test(desk) };
  const ok = got.started && got.look === "on" && got.syncing && got.editAside && !got.editMerged && !got.editOnDesk;
  return { ok, detail: brief(got) };
}
async function sameBackScene(src) {
  const r = await renewScene(src), T = r.shell.T, w = r.world;
  const a = w.file ? JSON.parse(w.file) : null, heldA = T.signinState().held;
  T.signinOutNow();
  T.signinState().held = heldA;
  await T.storeTurn();
  const n = T.get().storeNow, sync = T.get().storeSyncing, b = w.file ? JSON.parse(w.file) : null;
  const ok = !!a && !!n && n.state === "on" && !!b && b.rt === a.rt && !!sync && sync.running() && sync.state().rt === a.rt;
  return { ok, detail: brief({ look: n && n.state, sameStore: !!b && !!a && b.rt === a.rt, syncing: !!sync && sync.running() }) };
}
async function backOf(src, off) {
  const r = await renewScene(src), T = r.shell.T, w = r.world, UD = r.shell.UD;
  const heldA = T.signinState().held, rtA = w.file ? JSON.parse(w.file).rt : "";
  if (off) await T.storeSetNow("here");
  const sync = T.get().storeSyncing, ch = sync && sync.channel();
  if (ch) await ch.idle();
  const aFile = w.file;
  T.signinOutNow();
  seatAnother(T, w, heldA);
  const b = await startOf(T, UD);
  const deskB = fs.readFileSync(path.join(UD, "desk.json"));
  T.signinOutNow();
  T.signinState().held = heldA;
  w.file = aFile;
  const back = await startOf(T, UD);
  const st = storeJson(UD) || {}, view = T.storeView(), n = T.get().storeNow, again = T.get().storeSyncing;
  const f = back.folder, asideDesk = f && fs.existsSync(path.join(f, "desk.json")) ? fs.readFileSync(path.join(f, "desk.json")) : null;
  return { bStarted: b.ok, backStarted: back.ok, aside: !!asideDesk && asideDesk.equals(deskB), off: st.off === true, line: view.line, look: n ? n.state : null,
    rt: again && again.state().rt === rtA ? "A's" : "other", syncing: !!again && again.running() };
}
async function backScene(src) {
  const off = await backOf(src, true), on = await backOf(src, false);
  /* The switch is A's own choice and comes back with the rest: off where A left it off, its sync state A's again and nothing looked at. Before
     what was set aside came back it was on, whichever A had left it. */
  const own = x => x.bStarted && x.backStarted && x.aside;
  const ok = own(off) && off.off && off.line === "off" && !off.look && !off.syncing && own(on) && !on.off && on.line === "on" && on.look === "on" && on.rt === "A's" && on.syncing;
  return { ok, detail: brief({ off, on }) };
}

/* (x3c) COUNTS OF USE ARE THE PERSON'S, though they follow no sync: the statistics a lead is sent are built from them. A has counted, B
   takes the desk and counts, A comes back to A's own, B's in the folder set aside as B left. */
async function countsScene(src) {
  const r = await renewScene(src), T = r.shell.T, w = r.world, UD = r.shell.UD;
  const sync = T.get().storeSyncing, ch = sync && sync.channel();
  if (ch) await ch.idle();
  const KEYS = ["eStats", "eDays", "eab12~Stats", "eab12~Days"];
  const counts = n => Object.fromEntries(KEYS.map(k => [k, JSON.stringify(/Days$/.test(k) ? { ["2026-01-0" + n]: { c: { 0: n } } } : { useCounts: { one: n }, searchMisses: n })]));
  const read = text => { const keys = JSON.parse(text || "{}").keys || {}; return KEYS.map(k => keys[k] || "").join("|"); };
  const mine = n => KEYS.map(k => counts(n)[k]).join("|"), none = KEYS.map(() => "").join("|");
  const aFile = w.file, heldA = T.signinState().held;
  T.patchDesk(JSON.stringify(counts(1)));
  T.signinOutNow();
  seatAnother(T, w, heldA);
  const b = await startOf(T, UD);
  const atB = read(deskText(UD));
  T.patchDesk(JSON.stringify(counts(2)));
  T.signinOutNow();
  T.signinState().held = heldA;
  w.file = aFile;
  const back = await startOf(T, UD);
  const atA = read(deskText(UD)), f = back.folder, bAside = f && fs.existsSync(path.join(f, "desk.json")) ? read(fs.readFileSync(path.join(f, "desk.json"), "utf8")) : "";
  const got = { bStarted: b.ok, backStarted: back.ok, bSaw: atB === none ? "none" : atB === mine(1) ? "A's" : "other", aSees: atA === mine(1) ? "own" : atA === mine(2) ? "B's" : "other", bKept: bAside === mine(2) };
  return { ok: b.ok && back.ok && got.bSaw === "none" && got.aSees === "own" && got.bKept, detail: brief(got) };
}

/* (x3d) DAYS NAMES ITS IDS BY THEIR PLACE IN STATS, so a return takes both of a layer or neither: a return tried again on a desk whose
   Stats have counted anew leaves A's Days in the folder beside A's Stats. */
async function countsPairScene(src) {
  const r = await renewScene(src), T = r.shell.T, w = r.world, UD = r.shell.UD;
  const sync = T.get().storeSyncing, ch = sync && sync.channel();
  if (ch) await ch.idle();
  const whoA = (storeJson(UD) || {}).who, heldA = T.signinState().held;
  T.patchDesk(JSON.stringify({ eStats: JSON.stringify({ useCounts: { one: 1 }, dayIds: ["one"] }), eDays: JSON.stringify({ "2026-01-01": { c: { 0: 1 } } }) }));
  T.signinOutNow();
  seatAnother(T, w, heldA);
  const b = await startOf(T, UD);
  const anew = JSON.stringify({ useCounts: { two: 1 }, dayIds: ["two"] });
  T.patchDesk(JSON.stringify({ eStats: anew }));
  T.storeBringBack(whoA);
  const keys = JSON.parse(deskText(UD) || "{}").keys || {};
  const got = { bStarted: b.ok, stats: keys.eStats === anew ? "new" : "other", days: keys.eDays === undefined ? "none" : "put back",
    kept: !!b.folder && fs.existsSync(path.join(b.folder, "desk.json")) };
  return { ok: b.ok && got.stats === "new" && got.days === "none" && got.kept, detail: brief(got) };
}

/* (x6j) The earlier account's ledger and kept list never reach the new account's store: A synced on this desk, then removed a catalog B's
   other computer holds under the same name, and holds a kept version; B, seated, starts from its account by itself. B's other computer
   keeps its catalog through every merge after, the catalog reaches this desk, and nothing of A's ledger or kept list is here. */
async function answerMineJoinsScene(src) {
  const r = await renewScene(src), T = r.shell.T, w = r.world;
  const run = async s => { if (!s) return; s.merge(); const c = s.channel(); if (c) { c.kick(); await c.idle(); } };
  const aFile0 = w.file;
  w.file = null;
  const bBoot = boot(src, { world: w, held: true, store: { off: true }, lab: labOf() }), Tb = bBoot.T;
  Tb.branchIdentity(true);
  await Tb.signinRenewNow();
  if (Tb.get().storeFlight) await Tb.get().storeFlight;
  seatAnother(Tb, w, Tb.signinState().held);
  await Tb.storeTurn();
  const bDir = Tb.storeSyncFolder(), notes = "{\"made\":\"on B's other computer\"}";
  fs.mkdirSync(bDir, { recursive: true });
  fs.writeFileSync(path.join(bDir, "notes.ec"), notes);
  const bSync = Tb.get().storeSyncing;
  await run(bSync); await run(bSync);
  const bFile = w.file;
  w.file = aFile0;
  await new Promise(a => setTimeout(a, 20));
  const dir = T.storeSyncFolder(), syncA = T.get().storeSyncing;
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "notes.ec"), "{\"made\":\"by A\"}");
  await run(syncA);
  await new Promise(a => setTimeout(a, 20));
  fs.rmSync(path.join(dir, "notes.ec"));
  await run(syncA);
  if (syncA) { syncA.state().kept.push({ item: "k:eTheme", by: "k-" + "0".repeat(16), t: 1, h: "0".repeat(64) }); syncA.merge(); }
  const aRemoved = !!syncA && !!syncA.state().ledger["f:notes.ec"] && syncA.state().ledger["f:notes.ec"].h === null;
  const heldA = T.signinState().held;
  T.signinOutNow();
  seatAnother(T, w, heldA);
  w.file = bFile;
  const ans = await startOf(T, r.shell.UD);
  const syncB = T.get().storeSyncing;
  if (syncB && syncB.channel()) await syncB.channel().idle();
  /* B's other computer takes the list that names this desk, so it reads this desk's place. */
  await Tb.storeTurn();
  for (let i = 0; i < 3; i++) { await run(syncB); await run(bSync); }
  const onB = fs.existsSync(path.join(bDir, "notes.ec")) && fs.readFileSync(path.join(bDir, "notes.ec"), "utf8") === notes;
  const here = fs.existsSync(path.join(dir, "notes.ec")) && fs.readFileSync(path.join(dir, "notes.ec"), "utf8") === notes;
  const st = syncB ? syncB.state() : { ledger: {}, kept: ["no sync"] }, view = T.storeView();
  const ok = aRemoved && !!ans && ans.ok === true && onB && here && st.kept.length === 0 && view.line === "on";
  return { ok, detail: brief({ aRemoved, ans: ans && ans.ok, keptOnB: onB, reachedHere: here, kept: st.kept.length, line: view.line, entry: st.ledger["f:notes.ec"] ? (st.ledger["f:notes.ec"].h ? "B's" : "removed") : "none" }) };
}

/* (x6b) The account whose state it is keeps its own switch and owed end when another account's set-aside did not finish: A turned sync off
   everywhere with the store/end unanswered, signed out; B, seated, could not set the desk aside (a move failed and was put back) and went;
   A back finds its own content where it was, nothing set aside from it, its switch off and its store/end owed: the row says ending, nothing is
   looked at, and the next renewal posts the store/end. */
async function answerMineOwnScene(src) {
  let failing = false;
  const fsWrap = real => new Proxy(real, {
    get(target, prop) {
      if (prop === "renameSync") return (from, to) => { if (failing && /beta\.ec$/i.test(String(from))) throw new Error("disk full"); return target.renameSync(from, to); };
      const v = target[prop];
      return typeof v === "function" ? v.bind(target) : v;
    }
  });
  const r = await renewScene(src, { boot: { fsWrap } }), T = r.shell.T, w = r.world, UD = r.shell.UD;
  const rt = w.file ? JSON.parse(w.file).rt : "";
  const catDir = T.storeSyncFolder();
  fs.mkdirSync(catDir, { recursive: true });
  fs.writeFileSync(path.join(catDir, "beta.ec"), "BETA_OWN\n");
  w.endDown = true;
  await T.storeSetNow("everywhere");
  const before = { off: T.storeState().off === true, owed: !!T.storeState().owed, line: T.storeView().line };
  const heldA = T.signinState().held, mark = w.file;
  T.signinOutNow();
  seatAnother(T, w, heldA);
  failing = true;
  const b = await startOf(T, UD);
  failing = false;
  const asked = T.storeView().line;
  T.signinOutNow();
  T.signinState().held = heldA;
  w.file = mark;
  const relayAt = w.relay.length;
  const back = await startOf(T, UD);
  const after = { off: T.storeState().off === true, owed: !!T.storeState().owed, line: T.storeView().line, look: T.get().storeNow ? T.get().storeNow.state : null, relayCalls: w.relay.length - relayAt };
  w.endDown = false;
  await T.signinRenewNow();
  await new Promise(a => setTimeout(a, 40));
  const ended = w.ended === rt, beta = fs.existsSync(path.join(catDir, "beta.ec")), folders = asidesOf(UD).length;
  const ok = before.off && before.owed && before.line === "ending" && !b.ok && asked === "ask" && !back.ok && !back.kept && beta && folders === 0
    && after.off && after.owed && after.line === "ending" && !after.look && after.relayCalls === 0 && ended;
  return { ok, detail: brief({ before, bStarted: b.ok, asked, backStarted: back.ok, beta, folders, after, ended }) };
}

/* (x6s) The set-aside by itself: B's first look sets aside desk.json, store.json, userData\store, and own .ec files byte for byte (team folders
   untouched), removes synced desk keys, drops the old sync instance, and loads this account's own store with none of the set-aside content
   in any relay call; A's return does the same and brings A's back, with (2), (3) on the same minute. */
const BOB_BYTES = "{\"kind\":\"etiuda-catalog\",\"format\":2,\"id\":\"bob\"}\n";
async function answerStartScene(src) {
  const r = await renewScene(src), T = r.shell.T, w = r.world, UD = r.shell.UD;
  /* Seed B's own pre-existing store from a second computer of B's over the same relay. */
  const aFile0 = w.file;
  w.file = null;
  const bBoot = boot(src, { world: w, held: true, store: { off: true }, lab: labOf() });
  const Tb = bBoot.T;
  Tb.branchIdentity(true);
  await Tb.signinRenewNow();
  if (Tb.get().storeFlight) await Tb.get().storeFlight;
  seatAnother(Tb, w, Tb.signinState().held);
  await Tb.storeTurn();
  const bCatDir = Tb.storeSyncFolder();
  fs.mkdirSync(bCatDir, { recursive: true });
  fs.writeFileSync(path.join(bCatDir, "bob.ec"), BOB_BYTES);
  Tb.patchDesk(JSON.stringify({ eAgent: "Bob", eTheme: "light" }));
  const bSync = Tb.get().storeSyncing;
  if (bSync) { bSync.merge(); const c = bSync.channel(); if (c) { c.kick(); await c.idle(); } }
  const bFile = w.file;
  w.file = aFile0;

  /* Now set up A on the desk. */
  const catDir = T.storeSyncFolder();
  fs.mkdirSync(catDir, { recursive: true });
  const aBytes = Buffer.from("ALPHA_CATALOG_BYTES\n"), bBytes = Buffer.from("BETA_CATALOG_BYTES\n");
  fs.writeFileSync(path.join(catDir, "alpha.ec"), aBytes);
  fs.writeFileSync(path.join(catDir, "beta.ec"), bBytes);
  T.patchDesk(JSON.stringify({ eAgent: "Alice", eTheme: "dark", ePack: JSON.stringify({ custom: [{ id: "c1", t: "Card A" }] }), "e~sampled": "1" }));
  const syncA = T.get().storeSyncing;
  if (syncA) { syncA.merge(); const c = syncA.channel(); if (c) { c.kick(); await c.idle(); } }
  const heldA = T.signinState().held, aFile = w.file;
  const whoB = whoOf(heldA.provider, "sub-of-another-person");
  T.signinOutNow();
  seatAnother(T, w, heldA);
  w.file = bFile;
  const deskBefore = fs.readFileSync(path.join(UD, "desk.json"));
  const storeBefore = fs.readFileSync(path.join(UD, "store.json"));
  const treeBefore = storeTree(UD);
  const relayFrom = w.relay.length;

  const ans = await startOf(T, UD);
  const syncB = T.get().storeSyncing;
  if (syncB) { const c = syncB.channel(); if (c) { c.kick(); await c.idle(); } }

  const f1 = ans && ans.folder ? ans.folder : "";
  const asideMatch = path.dirname(f1) === path.join(UD, "Previous account") && /^\d{4}-\d{2}-\d{2} \d{2}\.\d{2}$/.test(path.basename(f1));
  const deskAside = f1 && fs.existsSync(path.join(f1, "desk.json")) ? fs.readFileSync(path.join(f1, "desk.json")) : null;
  const storeAside = f1 && fs.existsSync(path.join(f1, "store.json")) ? fs.readFileSync(path.join(f1, "store.json")) : null;
  const storeDirAside = f1 && fs.existsSync(path.join(f1, "store"))
    ? filesUnder(path.join(f1, "store")).sort().map(p => path.relative(path.join(f1, "store"), p) + "=" + crypto.createHash("sha256").update(fs.readFileSync(p)).digest("hex")).join("|") : "";
  const alphaAside = f1 && fs.existsSync(path.join(f1, "alpha.ec")) ? fs.readFileSync(path.join(f1, "alpha.ec")) : null;
  const betaAside = f1 && fs.existsSync(path.join(f1, "beta.ec")) ? fs.readFileSync(path.join(f1, "beta.ec")) : null;
  const byteMatch = !!deskAside && deskAside.equals(deskBefore) && !!storeAside && storeAside.equals(storeBefore)
    && storeDirAside === treeBefore && !!alphaAside && alphaAside.equals(aBytes) && !!betaAside && betaAside.equals(bBytes);

  const leftInCat = fs.readdirSync(catDir).sort().join(",");
  const bobText = fs.existsSync(path.join(catDir, "bob.ec")) ? fs.readFileSync(path.join(catDir, "bob.ec"), "utf8") : "";
  const deskAfter = JSON.parse(fs.readFileSync(path.join(UD, "desk.json"), "utf8")).keys || {};
  const bLedger = syncB ? syncB.state().ledger : {};
  const relayLeak = w.relay.slice(relayFrom).some(buf => /Alice|ALPHA_CATALOG_BYTES|BETA_CATALOG_BYTES|Card A/.test(Buffer.from(buf).toString("utf8")));
  const ledgerLeak = !!(bLedger["f:alpha.ec"] || bLedger["f:beta.ec"] || bLedger["k:ePack"]) || (deskAfter.eAgent !== "Bob") || ("ePack" in deskAfter);

  /* Team folder safety: when storeSyncFolder() is "" (team active), its .ec files are not moved. A relay
     join, a withdrawal still owed, is the team active. */
  const teamDir = path.join(UD, "team-dir");
  fs.mkdirSync(teamDir, { recursive: true });
  fs.writeFileSync(path.join(teamDir, "team.ec"), "TEAM_CAT\n");
  T.setJoin({ team: "t-0123456789abcdef", invite: { relay: { rt: "a1".repeat(16), url: "https://etiuda.dev/relay/v1", withdrawing: true } } });
  const teamIgnored = T.storeSyncFolder() === "";
  T.setJoin(null);

  /* Second set-aside beside the first (A returns and starts in turn), plus deterministic same-minute (2) and (3). */
  T.signinOutNow();
  T.signinState().held = heldA;
  w.file = aFile;
  const ans2 = await startOf(T, UD);
  const syncA2 = T.get().storeSyncing;
  if (syncA2) { const c = syncA2.channel(); if (c) { c.kick(); await c.idle(); } }
  const aBack = fs.readFileSync(path.join(catDir, "alpha.ec")).equals(aBytes) && fs.readFileSync(path.join(catDir, "beta.ec")).equals(bBytes) && !fs.existsSync(path.join(catDir, "bob.ec"));
  const fixedAt = new Date(2026, 10, 15, 18, 10).getTime();
  const d1 = T.storeSetAsideDir(fixedAt), d2 = T.storeSetAsideDir(fixedAt), d3 = T.storeSetAsideDir(fixedAt);
  const numbering = path.basename(d1) === "2026-11-15 18.10" && path.basename(d2) === "2026-11-15 18.10 (2)" && path.basename(d3) === "2026-11-15 18.10 (3)";

  const st = storeJson(UD) || {};
  const ok = !!ans && ans.ok === true && asideMatch && byteMatch && leftInCat === "bob.ec" && bobText === BOB_BYTES
    && deskAfter["e~sampled"] === "1" && !relayLeak && !ledgerLeak && teamIgnored && fs.existsSync(path.join(teamDir, "team.ec"))
    && !!ans2 && ans2.ok === true && ans2.folder !== f1 && !fs.existsSync(f1) && aBack && fs.existsSync(ans2.folder) && numbering && st.who !== whoB;
  return { ok, detail: brief({ okAns: ans && ans.ok, asideMatch, byteMatch, leftInCat, agent: deskAfter.eAgent, sampled: deskAfter["e~sampled"], relayLeak, ledgerLeak, teamIgnored, second: ans2 && ans2.folder !== f1, firstGone: !fs.existsSync(f1), aBack, numbering }) };
}

/* (x6sn) Open case: an account with NO store yet is seated over A's: A's content is set aside by itself, B's new store is made with nothing
   of A's uploaded. */
async function answerStartNewAccountScene(src) {
  const r = await renewScene(src), T = r.shell.T, w = r.world, UD = r.shell.UD;
  const catDir = T.storeSyncFolder();
  fs.mkdirSync(catDir, { recursive: true });
  fs.writeFileSync(path.join(catDir, "alpha.ec"), "ALPHA_ONLY\n");
  T.patchDesk(JSON.stringify({ eAgent: "Alice", eTheme: "dark" }));
  const syncA = T.get().storeSyncing;
  if (syncA) { syncA.merge(); const c = syncA.channel(); if (c) { c.kick(); await c.idle(); } }
  const heldA = T.signinState().held;
  T.signinOutNow();
  seatAnother(T, w, heldA);
  w.file = null;
  const ans = await startOf(T, UD);
  const syncB = T.get().storeSyncing;
  if (syncB) { const c = syncB.channel(); if (c) { c.kick(); await c.idle(); } }
  const ledger = syncB ? syncB.state().ledger : { leaked: true };
  const deskAfter = JSON.parse(fs.readFileSync(path.join(UD, "desk.json"), "utf8")).keys || {};
  const bStore = w.file ? JSON.parse(w.file) : null;
  const ok = !!ans && ans.ok === true && fs.existsSync(path.join(ans.folder, "alpha.ec")) && !fs.existsSync(path.join(catDir, "alpha.ec"))
    && !!bStore && Object.keys(ledger).length === 0 && !("eAgent" in deskAfter) && !("eTheme" in deskAfter);
  return { ok, detail: brief({ okAns: ans && ans.ok, newStore: !!bStore, ledgerKeys: Object.keys(ledger), deskKeys: Object.keys(deskAfter) }) };
}

/* (z2c) THE SET-ASIDE TAKES THE LOADED CATALOG ASIDE TOO: the catalog loaded on A's desk, and the catalogs kept on it that no folder file holds,
   are in the set-aside folder's desk.json, gone from the desk's own, and the page is told they went; nothing of them reaches B's store. */
async function answerStartCatalogScene(src) {
  const r = await renewScene(src), T = r.shell.T, w = r.world, UD = r.shell.UD;
  const told = [];
  T.setWindow({ isDestroyed: () => false, webContents: { send: (ch, text) => { if (ch === "etiuda:desk-synced") told.push(JSON.parse(text)); } } });
  const cat = JSON.stringify({ kind: "etiuda-catalog", format: 2, id: "a-loaded", cards: [], note: "A_LOADED_ONLY" });
  const keptCats = JSON.stringify({ "a-own": { id: "a-own", at: 1, from: "Own.ec", catalog: { id: "a-own", cards: [], note: "A_KEPT_ONLY" } } });
  T.patchDesk(JSON.stringify({ eCatalog: cat, eKeptCatalogs: keptCats, eTheme: "dark", eTeamCatalogAsk: "{\"t-x\":\"\"}" }));
  const heldA = T.signinState().held;
  T.signinOutNow();
  seatAnother(T, w, heldA);
  const ans = await startOf(T, UD);
  const syncB = T.get().storeSyncing;
  if (syncB) { const c = syncB.channel(); if (c) { c.kick(); await c.idle(); } }
  const deskAfter = JSON.parse(fs.readFileSync(path.join(UD, "desk.json"), "utf8")).keys || {};
  let aside = {};
  try { aside = JSON.parse(fs.readFileSync(path.join(ans.folder, "desk.json"), "utf8")).keys || {}; } catch { aside = {}; }
  const toldGone = told.some(k => Object.prototype.hasOwnProperty.call(k, "eCatalog") && k.eCatalog === null);
  const keptGone = told.some(k => Object.prototype.hasOwnProperty.call(k, "eKeptCatalogs") && k.eKeptCatalogs === null);
  const leaked = w.relay.filter(b => b.indexOf("A_LOADED_ONLY") >= 0 || b.indexOf("A_KEPT_ONLY") >= 0).length;
  const ok = !!ans && ans.ok === true && !("eCatalog" in deskAfter) && aside.eCatalog === cat && toldGone && leaked === 0
    && !("eKeptCatalogs" in deskAfter) && aside.eKeptCatalogs === keptCats && keptGone && !("eTeamCatalogAsk" in deskAfter); /* the next account is asked anew */
  return { ok, detail: brief({ okAns: ans && ans.ok, onDesk: "eCatalog" in deskAfter, aside: aside.eCatalog === cat, toldGone, leaked,
    askOnDesk: "eTeamCatalogAsk" in deskAfter, keptOnDesk: "eKeptCatalogs" in deskAfter, keptAside: aside.eKeptCatalogs === keptCats, keptGone }) };
}

/* (z2r) THE SET-ASIDE TAKES THE FLOORS ASIDE: the revisions this desk was handed under a signing key, which refuse an older edition
   of the same catalog (belowCatalogRev reads catalogRevSlot alone), go aside with the desk, kept in the set-aside desk.json,
   so the next account's own edition is not refused; a floor under a team lead's pinned key is the team's and stays. */
async function floorsScene(src) {
  const r = await renewScene(src), T = r.shell.T, w = r.world, UD = r.shell.UD;
  const own = "a".repeat(64), lead = "b".repeat(64);
  T.get().teamPins["t-floors"] = { keyId: "lead-key", public: lead };
  T.get().catalogRevs["a-floor"] = { [own]: 7, [lead]: 4 };
  T.persistDeskEnvelope();
  const heldA = T.signinState().held;
  T.signinOutNow();
  seatAnother(T, w, heldA);
  const ans = await startOf(T, UD);
  const floorOf = f => { try { const d = JSON.parse(fs.readFileSync(f, "utf8")); return d.catalogRevs && d.catalogRevs["a-floor"] ? d.catalogRevs["a-floor"] : {}; } catch { return null; } };
  return { ans, ownNow: T.catalogRevSlot("a-floor", own), leadNow: T.catalogRevSlot("a-floor", lead), disk: floorOf(path.join(UD, "desk.json")),
    aside: ans && ans.folder ? floorOf(path.join(ans.folder, "desk.json")) : null };
}
async function answerStartFloorsScene(src) {
  const st = await floorsScene(src);
  const ok = !!st.ans && st.ans.ok === true && st.ownNow === 0 && st.leadNow === 4 && !!st.disk && st.disk["a".repeat(64)] === undefined && st.disk["b".repeat(64)] === 4
    && !!st.aside && st.aside["a".repeat(64)] === 7;
  return { ok, detail: brief({ start: { ok: st.ans && st.ans.ok, own: st.ownNow, lead: st.leadNow, disk: st.disk, aside: st.aside } }) };
}

/* (x6f) Failure halfway during the set-aside puts back everything moved, removes the half-made folder, leaves the desk held (nothing
   syncs; the next look tries again) and says so. */
async function answerStartRollbackScene(src) {
  let failOnBeta = false;
  const fsWrap = real => new Proxy(real, {
    get(target, prop) {
      if (prop === "renameSync") {
        return (from, to) => {
          if (failOnBeta && /beta\.ec$/i.test(String(from))) throw new Error("disk full");
          return target.renameSync(from, to);
        };
      }
      const v = target[prop];
      return typeof v === "function" ? v.bind(target) : v;
    }
  });
  const r = await renewScene(src, { boot: { fsWrap } }), T = r.shell.T, w = r.world, UD = r.shell.UD;
  const catDir = T.storeSyncFolder();
  fs.mkdirSync(catDir, { recursive: true });
  const aBytes = Buffer.from("ALPHA_KEEP\n"), bBytes = Buffer.from("BETA_KEEP\n");
  fs.writeFileSync(path.join(catDir, "alpha.ec"), aBytes);
  fs.writeFileSync(path.join(catDir, "beta.ec"), bBytes);
  T.patchDesk(JSON.stringify({ eAgent: "Alice" }));
  const syncA = T.get().storeSyncing;
  if (syncA) { syncA.merge(); const c = syncA.channel(); if (c) { c.kick(); await c.idle(); } }
  /* Save your own work, as the page is told of it and as the shell answers its folder. */
  const save = async () => ({ others: T.signinView().others === true,
    refused: ((await r.shell.ipc.handle["etiuda:choose-own-save"]({ senderFrame: PAGE_EVENT.senderFrame, sender: { id: 1 } }, "t")) || {}).refused === true });
  /* The desk records A as its owner, as A's sign-in does: A alone keeps the way out, and A's own id unreadable keeps it too. */
  T.branchIdentity(true);
  T.deskSetSettle();
  const recorded = JSON.parse(deskText(UD)).owner === storeJson(UD).who;
  const alone = await save();
  const heldA = T.signinState().held, subA = heldA.sub;
  heldA.sub = "";
  const blind = await save();
  heldA.sub = subA;
  T.signinOutNow();
  seatAnother(T, w, heldA);
  const deskBefore = fs.readFileSync(path.join(UD, "desk.json"));
  const storeBefore = fs.readFileSync(path.join(UD, "store.json"));
  const treeBefore = storeTree(UD);
  failOnBeta = true;
  const ans = await startOf(T, UD);
  failOnBeta = false;
  const asideDir = path.join(UD, "Previous account");
  const leftovers = fs.existsSync(asideDir) ? fs.readdirSync(asideDir) : [];
  const view = T.storeView();
  const onA = await save();
  /* store.json gone or damaged names nobody: the desk's own owner still does. */
  const names = Object.assign({}, T.storeState());
  Object.assign(T.storeState(), { who: "", last: "", ask: "" });
  const unnamed = await save();
  Object.assign(T.storeState(), { who: names.who, last: names.last, ask: names.ask });
  const saves = recorded && !alone.others && !alone.refused && !blind.others && !blind.refused && onA.others && onA.refused && unnamed.others && unnamed.refused;
  /* While A's work is still on the desk B's sign-in waits: the page is told of no working sign-in, and that it did not complete. */
  const shown = T.signinView(), waits = shown.signedIn === "" && shown.works !== true && shown.said === "signin-state";
  /* The failed try leaves the desk held: store.json differs from what it was by the two names that say so. */
  const exAsk = t => { const j = JSON.parse(t); delete j.ask; delete j.last; return JSON.stringify(j); };
  const held = !!ans && ans.ok === false && storeTree(UD) === treeBefore
    && fs.readFileSync(path.join(catDir, "alpha.ec")).equals(aBytes) && fs.readFileSync(path.join(catDir, "beta.ec")).equals(bBytes)
    && fs.readFileSync(path.join(UD, "desk.json")).equals(deskBefore) && exAsk(fs.readFileSync(path.join(UD, "store.json"), "utf8")) === exAsk(storeBefore.toString("utf8"))
    && leftovers.length === 0 && view.line === "ask" && r.shell.said.some(l => /set aside|aside/i.test(l)) && !T.get().storeAsideSay;
  /* Held, the desk names B as owing its start and A, whose content is whole again, as the account last seated; a change on it sets no merge going. */
  const whoA = whoOf(heldA.provider, SUB), whoB = whoOf(heldA.provider, "sub-of-another-person"), st1 = storeJson(UD) || {};
  T.patchDesk(JSON.stringify({ eTheme: "dark" }));
  const merging = !!T.get().storeSyncTimer;
  if (T.get().storeSyncTimer) clearTimeout(T.get().storeSyncTimer);
  const named = st1.ask === whoB && st1.last === whoA && !merging;
  /* The next look tries again, and where the move now succeeds the desk starts from this account. */
  const again = await startOf(T, UD), after = T.signinView(), seated = after.signedIn !== "" && after.works === true;
  const ok = held && named && waits && again.ok === true && seated && !fs.existsSync(path.join(catDir, "alpha.ec")) && T.storeView().line === "on" && saves;
  return { ok, detail: brief({ recorded, alone, blind, onA, unnamed, ans, held, named, waits, again: again.ok, seated, treeOk: storeTree(UD) === treeBefore, leftovers, line: view.line, said: r.shell.said.slice(-2) }) };
}

/* (x6w) After the set-aside, A's keys, leave and owed end still never reach B. */
async function answerNeighboursScene(src) {
  /* Leave owed by A, then B seated and set aside by itself -> B's row never gets A's keys. */
  const rLeave = await renewScene(src), Tl = rLeave.shell.T, wl = rLeave.world;
  const aLeave = wl.file ? JSON.parse(wl.file) : null;
  await heldElsewhere(src, Tl, wl);
  wl.relayDown = true; await Tl.storeSetNow("here"); wl.relayDown = false;
  const leaveOwed = !!Tl.storeState().leave;
  seatAnother(Tl, wl, Tl.signinState().held);
  await Tl.storeTurn();
  await Tl.storeLeaveNow(null);
  const leaveLeaked = hasKeysOf(wl.file, aLeave);

  /* store/end owed by A, then B seated and set aside by itself -> B's renewal never posts A's store/end. */
  const rOwed = await renewScene(src), To = rOwed.shell.T, wo = rOwed.world;
  wo.endDown = true; await To.storeSetNow("everywhere"); wo.endDown = false;
  const endsBefore = endsPosted(wo);
  seatAnother(To, wo, To.signinState().held);
  await To.storeTurn();
  await To.signinRenewNow();
  await new Promise(x => setTimeout(x, 40));
  const endLeaked = endsPosted(wo) > endsBefore;

  const ok = leaveOwed && !leaveLeaked && !endLeaked;
  return { ok, detail: brief({ leaveOwed, leaveLeaked, endLeaked }) };
}

/* (w4) A look of A's still out when B is seated keeps nothing for B: its keys are not sealed here under B's name, and it asks store/keys
   nothing more. */
async function lookOutScene(src) {
  const r = await renewScene(src), T = r.shell.T, w = r.world;
  const heldA = T.signinState().held;
  w.file = null;
  let open = null, asked = null;
  w.grantGate = new Promise(a => { open = a; });
  const atGrant = new Promise(a => { w.onGrant = a; });
  T.storeSetNow("here");
  await T.storeSetNow("on");
  const flight = T.get().storeFlight;
  await atGrant;
  seatAnother(T, w, heldA);
  T.storeView();
  const writesBefore = w.keys.length;
  open();
  if (flight) await flight;
  const kept = JSON.parse(fs.readFileSync(path.join(r.shell.UD, "store.json"), "utf8"));
  const writesAfter = w.keys.length;
  const ok = !kept.keys && writesAfter === writesBefore;
  return { ok, detail: brief({ keptForB: !!kept.keys, askedAfterB: writesAfter - writesBefore }) };
}

/* (s5) THE SWITCH MOVED WHILE A LOOK IS OUT: a look held at the licence service when the person turns sync off here changes nothing once
   it is answered: no key kept, no call to the relay, the folder's list still without this desk, the sync stopped and the row Off. A look
   held there when the person turns sync off and on again is not the look On waits on: On starts its own, which turns the store on. */
async function switchMidLookScene(src) {
  const hold = w => { let open = null; w.grantGate = new Promise(a => { open = a; }); const at = new Promise(a => { w.onGrant = a; }); return { at, open: () => open() }; };
  const r = await renewScene(src), T = r.shell.T, w = r.world, me = r.me;
  /* The sync's first cycle done, so only the look's own calls are counted. */
  await roundOf(T);
  const g = hold(w);
  const flight = T.storeTurn();
  await g.at;
  await T.storeSetNow("here");
  const relayAt = w.relay.length;
  g.open();
  await flight;
  const sync = T.get().storeSyncing, listed = w.file ? (JSON.parse(w.file).devices || []).some(d => d.pub === me.key) : null;
  const off = { keys: !!T.storeState().keys, relayCalls: w.relay.length - relayAt, listed, syncing: !!sync && sync.running(), line: T.storeView().line };
  const r2 = await renewScene(src), T2 = r2.shell.T, w2 = r2.world;
  const g2 = hold(w2);
  const old = T2.storeTurn();
  await g2.at;
  await T2.storeSetNow("here");
  await T2.storeSetNow("on");
  const mine = T2.get().storeFlight;
  g2.open();
  await old;
  if (mine) await mine;
  const s2 = T2.get().storeSyncing, n2 = T2.get().storeNow;
  const on = { own: !!mine && mine !== old, look: n2 ? n2.state : null, syncing: !!s2 && s2.running(), keys: !!T2.storeState().keys, line: T2.storeView().line };
  const ok = !off.keys && off.relayCalls === 0 && off.listed === false && !off.syncing && off.line === "off"
    && on.own && on.look === "on" && on.syncing && on.keys && on.line === "on";
  return { ok, detail: brief({ off, on }) };
}

/* (f) THE SIGN-IN'S OWN FLOW, the browser a stand-in over real HTTP to the loopback. */
const MS_AUTH = "https://login.microsoftonline.com/common/oauth2/v2.0/authorize";
const G_AUTH = "https://accounts.google.com/o/oauth2/v2/auth";
/* Before the account's picture TODAY_MS was "openid profile email offline_access". */
const TODAY_MS = "openid profile email offline_access User.Read";
const labOf = () => ({ service: STAGING, clientIds: { microsoft: MS_CLIENT, google: G_CLIENT }, root: rawPub(LAB_ROOT.publicKey) });
function loopGet(port, at) {
  return new Promise(resolve => {
    const req = http.get({ host: "127.0.0.1", port, path: at }, res => {
      const parts = [];
      res.on("data", c => parts.push(c));
      res.on("end", () => resolve({ status: res.statusCode, location: String(res.headers.location || ""), body: Buffer.concat(parts).toString("utf8") }));
    });
    req.on("error", () => resolve({ status: 0, location: "", body: "" }));
    req.setTimeout(20000, () => req.destroy());
  });
}
let codeN = 0;
/* The person's browser at the provider: any request is answered with a code, or with `mode.refuseAll` or `mode.refusePicture`, the query the
   provider brings back instead. Every authorize address the browser meets is kept, opened or redirected to. */
function browserOf(world, mode) {
  const b = { urls: [], pages: [], again: [] };
  let finish = null;
  b.done = new Promise(a => { finish = a; });
  const answer = q => {
    if (mode.refuseAll) return mode.refuseAll;
    if (mode.refusePicture && (q.get("scope") || "").split(" ").indexOf("User.Read") >= 0) return mode.refusePicture;
    const code = "code-" + (++codeN) + "-" + crypto.randomBytes(6).toString("hex");
    world.codes[code] = { nonce: q.get("nonce"), sub: typeof mode.sub === "function" ? mode.sub() : mode.sub,
      picture: (q.get("scope") || "").split(" ").indexOf("User.Read") >= 0 };
    return "code=" + code;
  };
  b.go = async url => {
    if (mode.hold) await mode.hold;
    b.urls.push(url);
    const q = new URL(url).searchParams, port = new URL(q.get("redirect_uri")).port;
    let r = await loopGet(port, "/?" + answer(q) + "&state=" + encodeURIComponent(q.get("state")));
    if (r.status === 303) r = await loopGet(port, r.location);
    for (let i = 0; i < 3 && r.status === 303 && (r.location.replace("/organizations/", "/common/").indexOf(MS_AUTH + "?") === 0 /* a managed computer asks work accounts alone */ || r.location.indexOf(G_AUTH + "?") === 0); i++) {
      b.urls.push(r.location);
      const q2 = new URL(r.location).searchParams;
      r = await loopGet(port, "/?" + answer(q2) + "&state=" + encodeURIComponent(q2.get("state")));
      if (r.status === 303) r = await loopGet(port, r.location);
      b.again.push(await loopGet(port, "/?code=again&state=" + encodeURIComponent(q2.get("state"))));
    }
    b.pages.push(r);
    finish();
  };
  return b;
}
/* One press of Microsoft's button through the shell's own handler, sync on unless `mode.store` says otherwise. */
async function signinFlow(src, mode) {
  const world = worldOf();
  world.noOffer = mode.noOffer === true;
  if (mode.world) Object.assign(world, mode.world);
  if (Array.isArray(mode.log)) { const real = world.fetch; world.fetch = (u, init) => { mode.log.push({ method: String(init && init.method || "GET"), url: String(u), body: init && init.body != null ? Buffer.from(init.body).toString("utf8") : "" }); return real(u, init); }; }
  const b = browserOf(world, mode);
  const shell = boot(src, { world, ud: mode.ud, lab: labOf(), store: mode.store, policyText: mode.policyText, browser: u => { setTimeout(() => { b.last = b.go(u).catch(() => {}); }, 5); } });
  const { T } = shell;
  const e = { senderFrame: { parent: null, url: "file:///desk/engine/etiuda.html" }, returnValue: undefined };
  const provider = mode.provider || "microsoft";
  shell.ipc.on["etiuda:signin-click"](e, provider);
  const view = await shell.ipc.handle["etiuda:signin"](e, provider);
  const held = T.signinState().held;
  await Promise.race([b.done, new Promise(a => setTimeout(a, 20000))]);
  await new Promise(a => setTimeout(a, 60));
  const flight = T.get().storeFlight;
  if (flight) await flight;
  const forms = world.forms.map(f => { const x = new URLSearchParams(f); return x.get("grant_type") + (x.get("scope") ? " " + x.get("scope") : ""); });
  const qs = b.urls.map(u => new URL(u).searchParams);
  return { world, shell, view, held, now: T.get().storeNow, page: b.pages[0] || { status: 0, body: "" }, qs, b, forms, e, mode };
}
const seatPage = page => page.status === 200 && page.body.indexOf("<h1>Signed in</h1>") >= 0;
/* (n0) NO STORE OFFERED, NOTHING ASKED: the licence service answering a sign-in without "storeOffer": true. Each provider's sign-in is one
   browser request asking what it asked before sync, with no store/keys, no store/grant and no look, and the Account row is not shown. A
   renewal whose answer no longer carries the offer ends it: no look, the row not shown. */
async function noOfferScene(src) {
  const out = {};
  for (const provider of ["microsoft", "google"]) for (const offer of [false, true]) {
    const r = await signinFlow(src, { provider, noOffer: !offer, quiet: true });
    const T = r.shell.T, w = r.world;
    const scopes = r.qs.map(q => q.get("scope"));
    const grants = w.service.filter(b => { try { return !!JSON.parse(b).rt; } catch { return false; } }).length;
    out[provider + (offer ? "+offer" : "")] = { scopes, keys: w.keys.length, file: w.file !== null, grants, look: !!T.get().storeNow, row: T.storeView().shown === true };
  }
  const r = await renewScene(src), T = r.shell.T, w = r.world;
  const wasOn = !!r.now && r.now.state === "on";
  w.noOffer = true;
  await T.signinRenewNow();
  if (T.get().storeFlight) await T.get().storeFlight;
  const keysBefore = w.keys.length;
  const turned = await T.storeTurn();
  const ended = { wasOn, offerKept: T.signinState().held.storeOffer === true, turned: turned === null || turned === undefined, row: T.storeView().shown === true, keysAfter: w.keys.length - keysBefore };
  const none = x => x.keys === 0 && !x.file && x.grants === 0 && !x.look && !x.row && x.scopes.length === 1;
  const ok = none(out.microsoft) && out.microsoft.scopes[0] === TODAY_MS && none(out.google) && out.google.scopes[0] === "openid email profile"
    && out["microsoft+offer"].scopes[0] === TODAY_MS && out["google+offer"].scopes[0] === "openid email profile"
    && ["microsoft+offer", "google+offer"].every(n => out[n].scopes.length === 1 && out[n].keys > 0 && out[n].file && out[n].look && out[n].row)
    && ended.wasOn && !ended.offerKept && !ended.row && ended.keysAfter === 0;
  return { ok, detail: brief({ out, ended }) };
}



/* (pic) THE ACCOUNT'S PICTURE: Microsoft's first request asks User.Read, and once seated the shell asks Graph's /me/photos/96x96 with that
   token alone and shows the bytes as a data: address, kept on the computer; no photo (404) leaves the initial, nothing said. Google's is
   fetched from the address its ID token names on lh3.googleusercontent.com, again only when a renewal names a new one, never from another
   host, and bytes that are no image are not kept. A sign out forgets it. Nothing but the request leaves for either. */
async function pictureScene(src) {
  const waitFor = async (T, fn) => { for (let i = 0; i < 100 && !fn(); i++) await new Promise(a => setTimeout(a, 20)); return fn(); };
  const out = {};
  const m = await signinFlow(src, { provider: "microsoft", quiet: true, world: { msPhoto: JPEG_1 } });
  const mT = m.shell.T;
  await waitFor(mT, () => !!mT.signinView().picture);
  const kept = (() => { try { return JSON.parse(fs.readFileSync(path.join(m.shell.UD, "account-picture.json"), "utf8")); } catch { return {}; } })();
  out.ms = { scope: m.qs[0] && m.qs[0].get("scope"), calls: m.world.pictures.slice(), picture: mT.signinView().picture === "data:image/jpeg;base64," + JPEG_1.toString("base64"), file: kept.url === "data:image/jpeg;base64," + JPEG_1.toString("base64") };
  /* Microsoft waits for the next sign-in: a renewal asks Graph nothing. */
  await mT.signinRenewNow();
  await new Promise(a => setTimeout(a, 120));
  out.ms.renewCalls = m.world.pictures.length;
  mT.signinOutNow();
  out.ms.afterOut = mT.signinView().picture || "";
  /* The bytes themselves leave the computer's keeping, not only the view. */
  out.ms.fileAfterOut = (() => { try { return JSON.parse(fs.readFileSync(path.join(m.shell.UD, "account-picture.json"), "utf8")).url || ""; } catch { return ""; } })();
  /* A photo removed at Microsoft: the next fetch answers 404, and the kept picture goes, so the initial shows. */
  const none = await signinFlow(src, { provider: "microsoft", quiet: true, world: { msPhoto: JPEG_1 } });
  await waitFor(none.shell.T, () => !!none.shell.T.signinView().picture);
  none.world.msPhoto = null;
  const gone = await none.shell.T.signinPictureTake("microsoft", { pictureToken: PICTURE_TOKEN });
  out.msNone = { calls: none.world.pictures.length, gone, picture: none.shell.T.signinView().picture || "" };
  const PIC = "https://lh3.googleusercontent.com/a/stand-in-picture=s96-c";
  const g = await signinFlow(src, { provider: "google", quiet: true, world: { googlePicture: PIC, googleBytes: PNG_1 } });
  const gT = g.shell.T, gw = g.world;
  await waitFor(gT, () => !!gT.signinView().picture);
  out.g = { calls: gw.pictures.slice(), picture: gT.signinView().picture === "data:image/png;base64," + PNG_1.toString("base64") };
  const renew = async () => { await gT.signinRenewNow(); await new Promise(a => setTimeout(a, 120)); };
  await renew();
  out.g.sameAgain = gw.pictures.length;
  gw.googlePicture = "https://elsewhere.example/a/picture.png";
  await renew();
  out.g.otherHost = gw.pictures.length;
  gw.googlePicture = PIC + "-new";
  gw.googleBytes = Buffer.from("<html>not a picture</html>");
  await renew();
  out.g.notImage = { calls: gw.pictures.length, stillOld: gT.signinView().picture === "data:image/png;base64," + PNG_1.toString("base64") };
  gw.googlePicture = PIC + "-newer";
  gw.googleBytes = Buffer.concat([PNG_1, Buffer.from([0])]);
  await renew();
  out.g.newOne = { calls: gw.pictures.length, picture: gT.signinView().picture === "data:image/png;base64," + Buffer.concat([PNG_1, Buffer.from([0])]).toString("base64") };
  /* Another account seated on this desk is shown none of the last one's. */
  seatAnother(gT, gw, gT.signinState().held, "sub-of-another-person");
  out.g.otherAccount = gT.signinView().picture || "";
  /* An account signed in before its token named a picture: the next start's renewal, whose token names one, fetches it once. */
  const g2 = await signinFlow(src, { provider: "google", quiet: true, world: { googleBytes: PNG_1 } });
  const g2T = g2.shell.T;
  await new Promise(a => setTimeout(a, 120));
  const beforeStart = g2.world.pictures.length;
  g2.world.googlePicture = PIC;
  await g2T.signinRenewNow();
  await waitFor(g2T, () => !!g2T.signinView().picture);
  out.gStart = { before: beforeStart, after: g2.world.pictures.length, picture: g2T.signinView().picture === "data:image/png;base64," + PNG_1.toString("base64") };
  /* A redirect from the picture's address is never followed. */
  const g3 = await signinFlow(src, { provider: "google", quiet: true, world: { googlePicture: PIC, googleBytes: PNG_1, googleRedirect: "https://elsewhere.example/p.png" } });
  await new Promise(a => setTimeout(a, 150));
  out.gRedirect = { calls: g3.world.pictures.slice(), picture: g3.shell.T.signinView().picture || "" };
  /* An answer far over the cap is read no further than the cap, and nothing is kept. */
  const g4 = await signinFlow(src, { provider: "google", quiet: true, world: { googlePicture: PIC, googleStream: 1024 * 1024 } });
  await new Promise(a => setTimeout(a, 250));
  out.gCap = { pulled: g4.world.pulled, picture: g4.shell.T.signinView().picture || "" };
  const ok = out.ms.scope === TODAY_MS && out.ms.calls.length === 1 && out.ms.calls[0] === "GET https://graph.microsoft.com/v1.0/me/photos/96x96/$value Bearer " + PICTURE_TOKEN
    && out.ms.picture && out.ms.file && out.ms.afterOut === "" && out.ms.fileAfterOut === "" && out.ms.renewCalls === 1
    && out.msNone.calls === 3 /* was 2 before the unsized address: one at the seat and one asking again; now the seat, then the sized and the unsized 404 */ && out.msNone.gone === true && out.msNone.picture === ""
    && out.g.otherAccount === "" && out.gStart.before === 0 && out.gStart.after === 1 && out.gStart.picture
    && out.gRedirect.calls.length === 1 && out.gRedirect.picture === "" && out.gCap.picture === "" && out.gCap.pulled > 0 && out.gCap.pulled <= 256 * 1024 + 2 * 65536
    && out.g.calls.length === 1 && out.g.calls[0] === "GET " + PIC + " " && out.g.picture && out.g.sameAgain === 1 && out.g.otherHost === 1
    && out.g.notImage.calls === 2 && out.g.notImage.stillOld && out.g.newOne.calls === 3 && out.g.newOne.picture
    && m.world.other.length === 0 && gw.other.length === 0;
  return { ok, detail: brief(out) };
}

/* (pics) THE ACCOUNT'S PICTURE AT THE LICENCE SERVICE: what a look has just fetched is sent cut small, without what the encoder writes beside
   it, timed and signed by the desk's key, once; a failed look sends nothing; taken off the account it is taken off the service, once; what the
   service answered it did not keep is not sent again; a refusal waits a day; what did not reach it is fetched and sent again; Google's token at
   a sign-in naming the account and no picture says there is none, one naming neither and a renewal's say nothing; a sign out forgets what was
   sent. */
async function pictureSendScene(src) {
  const sleep = ms => new Promise(a => setTimeout(a, ms));
  const waitFor = async fn => { for (let i = 0; i < 100 && !fn(); i++) await sleep(20); return fn(); };
  const sha = v => crypto.createHash("sha256").update(v).digest("hex");
  const small = buf => jpegMade(buf, []);
  const signed = b => verifyWith(b.key, Buffer.from(["etiuda-licence-person-picture", b.from, b.picture ? sha(Buffer.from(b.picture, "base64")) : "-", b.key, b.at, b.t].join("\n"), "utf8"), b.sig);
  const m = await signinFlow(src, { provider: "microsoft", quiet: true, world: { msPhoto: JPEG_1 } });
  const T = m.shell.T, w = m.world, sent = () => w.sent, stateOf = () => { try { return JSON.parse(fs.readFileSync(path.join(m.shell.UD, "signin.json"), "utf8")); } catch { return {}; } };
  const look = async () => { await T.signinPictureTake("microsoft", { pictureToken: PICTURE_TOKEN }); await T.signinPictureShared(); };
  const source = () => { try { return JSON.parse(fs.readFileSync(path.join(m.shell.UD, "account-picture.json"), "utf8")).source; } catch { return null; } };
  await waitFor(() => sent().length > 0);
  await T.signinPictureShared();
  const first = sent()[0] || {}, me = T.branchIdentity(false).key;
  const out = { first: { count: sent().length, keys: Object.keys(first).sort().join(), from: first.from, desk: first.key === me, small: Buffer.from(String(first.picture), "base64").equals(small(JPEG_1)), signed: signed(first),
    timed: first.at > 0 && first.at <= first.t, noted: stateOf().pictureSent === me + ":" + sha(small(JPEG_1)) } };
  await T.signinRenewNow();
  await sleep(120);
  await look();
  out.same = sent().length;
  w.msPhoto = null;
  await look();
  await look();
  const gone = sent()[sent().length - 1] || {};
  out.gone = { count: sent().length, empty: gone.picture === "", signed: signed(gone), noted: stateOf().pictureSent === me + ":none" };
  w.msPhoto = Buffer.concat([JPEG_1, Buffer.from([1, 2, 3, 4])]);
  w.pictureAnswer = { ok: true, kept: false };
  await look();
  await look();
  out.unkept = { count: sent().length, noted: stateOf().pictureSent === me + ":" + sha(small(w.msPhoto)) };
  w.pictureAnswer = undefined;
  delete T.signinState().pictureSent;
  w.msSizedStatus = 503;
  await look();
  out.failed = sent().length;
  w.msSizedStatus = 0;
  w.pictureAnswer = { ok: false, reason: "signin" };
  await look();
  await look();
  out.refused = { count: sent().length, waits: (stateOf().pictureWait || {}).until > Date.now() + 23 * 3600000, source: source() };
  if (T.signinState().pictureWait) T.signinState().pictureWait.until = 0;
  w.pictureAnswer = { ok: false, reason: "unavailable" };
  delete T.signinState().pictureWait;
  await look();
  out.unsent = { count: sent().length, noted: !!stateOf().pictureSent, source: source() };
  /* Google. */
  const PIC = "https://lh3.googleusercontent.com/a/stand-in-picture=s96-c";
  const g = await signinFlow(src, { provider: "google", quiet: true, world: { googlePicture: PIC, googleBytes: PNG_1 } });
  const G = g.shell.T, gw = g.world;
  await waitFor(() => gw.sent.length > 0);
  await G.signinPictureShared();
  const renew = async () => { await G.signinRenewNow(); await sleep(150); await G.signinPictureShared(); };
  const signIn = async claims => { await G.signinPictureTake("google", { idToken: jwt(claims) }, true); await G.signinPictureShared(); };
  const asked = () => gw.pictures.length;
  out.g = { first: gw.sent.length };
  gw.googlePicture = PIC + "-new";
  gw.googleBytes = Buffer.concat([PNG_1, Buffer.from([9, 9, 9, 9])]);
  gw.pictureAnswer = { ok: false, reason: "unavailable" };
  await renew();
  const n = asked();
  gw.pictureAnswer = undefined;
  await renew();
  out.g.again = { fetched: asked() - n, sent: gw.sent.length };
  await renew();
  out.g.settled = { fetched: asked() - n, sent: gw.sent.length };
  gw.googlePicture = PIC + "-refused";
  gw.googleBytes = Buffer.concat([PNG_1, Buffer.from([7, 7, 7, 7])]);
  gw.pictureAnswer = { ok: false, reason: "signin" };
  await renew();
  const r = asked();
  gw.pictureAnswer = undefined;
  await renew();
  out.g.waiting = { fetched: asked() - r, sent: gw.sent.length };
  if (G.signinState().pictureWait) G.signinState().pictureWait.until = 0;
  await renew();
  out.g.due = { fetched: asked() - r, sent: gw.sent.length };
  gw.googlePicture = "";
  gw.googleClaims = { name: "Ada Nowak" };
  await renew();
  out.g.renewal = { sent: gw.sent.length, shown: !!G.signinView().picture };
  await signIn({});
  out.g.silent = { sent: gw.sent.length, shown: !!G.signinView().picture };
  await signIn({ name: "Ada Nowak" });
  await signIn({ name: "Ada Nowak" });
  const off = gw.sent[gw.sent.length - 1] || {};
  out.g.none = { sent: gw.sent.length, empty: off.picture === "", signed: signed(off), shown: !!G.signinView().picture };
  /* A sign-in naming the address already kept is a look at it: sent again, with its own time and nothing fetched. */
  gw.googlePicture = PIC;
  await renew();
  const before = asked(), count = gw.sent.length, at = (gw.sent[count - 1] || {}).at;
  delete G.signinState().pictureSent;
  await sleep(20);
  await signIn({ picture: PIC, name: "Ada Nowak" });
  out.g.same = { fetched: asked() - before, sent: gw.sent.length - count, later: (gw.sent[gw.sent.length - 1] || {}).at > at };
  G.signinOutNow();
  T.signinOutNow();
  out.after = stateOf().pictureSent === undefined && stateOf().pictureWait === undefined;
  const f = out.first;
  const ok = f.count === 1 && f.keys === "at,from,key,picture,sig,t" && f.from === "desk" && f.desk && f.small && f.signed && f.timed && f.noted && out.same === 1
    && out.gone.count === 2 && out.gone.empty && out.gone.signed && out.gone.noted && out.unkept.count === 3 && out.unkept.noted && out.failed === 3
    && out.refused.count === 4 && out.refused.waits && out.refused.source === "graph"
    && out.unsent.count === 5 && !out.unsent.noted && out.unsent.source === ""
    && out.g.first === 1 && out.g.again.fetched === 1 && out.g.again.sent === 3 && out.g.settled.fetched === 1 && out.g.settled.sent === 3
    && out.g.waiting.fetched === 0 && out.g.waiting.sent === 4 && out.g.due.fetched === 1 && out.g.due.sent === 5
    && out.g.renewal.sent === 5 && out.g.renewal.shown && out.g.silent.sent === 5 && out.g.silent.shown && out.g.none.sent === 6 && out.g.none.empty && out.g.none.signed && !out.g.none.shown
    && out.g.same.fetched === 0 && out.g.same.sent === 1 && out.g.same.later && out.after;
  return { ok, detail: brief(out) };
}

/* (picf) THE SIZED ADDRESS NOT ANSWERING FOR A PERSONAL ACCOUNT: a 404 or a refusal (400, 403, 501) from /me/photos/96x96 asks /me/photo
   once, with the same token and the same cap; only a 404 from that one is "no photo" (a held picture goes); a sized 200 asks nothing more,
   and a 429 or a 5xx, from either, is transient, so it falls back to nothing and keeps what is held. Never a third request. */
async function pictureFallbackScene(src) {
  const waitFor = async (T, fn) => { for (let i = 0; i < 100 && !fn(); i++) await new Promise(a => setTimeout(a, 20)); return fn(); };
  const data = b => "data:image/jpeg;base64," + b.toString("base64");
  const JPEG_2 = Buffer.concat([JPEG_1, Buffer.alloc(8, 1)]);
  const SIZED = "GET https://graph.microsoft.com/v1.0/me/photos/96x96/$value Bearer " + PICTURE_TOKEN;
  const PLAIN = "GET https://graph.microsoft.com/v1.0/me/photo/$value Bearer " + PICTURE_TOKEN;
  const out = {};
  const a = await signinFlow(src, { provider: "microsoft", quiet: true, world: { msSizedStatus: 404, msPlain: JPEG_2 } });
  await waitFor(a.shell.T, () => !!a.shell.T.signinView().picture);
  out.after404 = { calls: a.world.pictures.slice(), picture: a.shell.T.signinView().picture === data(JPEG_2) };
  for (const code of [400, 403, 501]) {
    const r = await signinFlow(src, { provider: "microsoft", quiet: true, world: { msSizedStatus: code, msPlain: JPEG_2 } });
    await waitFor(r.shell.T, () => !!r.shell.T.signinView().picture);
    out["after" + code] = { calls: r.world.pictures.slice(), picture: r.shell.T.signinView().picture === data(JPEG_2) };
  }
  const s = await signinFlow(src, { provider: "microsoft", quiet: true, world: { msPhoto: JPEG_1, msPlain: JPEG_2 } });
  await waitFor(s.shell.T, () => !!s.shell.T.signinView().picture);
  out.sized200 = { calls: s.world.pictures.slice(), picture: s.shell.T.signinView().picture === data(JPEG_1) };
  /* A picture is held: a sized 404 and an unsized 404 drop it, in two requests and no third. */
  const n = await signinFlow(src, { provider: "microsoft", quiet: true, world: { msPhoto: JPEG_1 } });
  await waitFor(n.shell.T, () => !!n.shell.T.signinView().picture);
  const before = n.world.pictures.length;
  n.world.msPhoto = null;
  const gone = await n.shell.T.signinPictureTake("microsoft", { pictureToken: PICTURE_TOKEN });
  out.bothNone = { calls: n.world.pictures.slice(before), gone, picture: n.shell.T.signinView().picture || "" };
  /* A refusal from the unsized address is not "none": the held picture stays. */
  const k = await signinFlow(src, { provider: "microsoft", quiet: true, world: { msPhoto: JPEG_1 } });
  await waitFor(k.shell.T, () => !!k.shell.T.signinView().picture);
  const take = async (w, after) => {
    const b4 = k.world.pictures.length;
    Object.assign(k.world, { msSizedStatus: 0, msPhoto: null, msPlain: null, msPlainStatus: 0 }, w);
    const r = await k.shell.T.signinPictureTake("microsoft", { pictureToken: PICTURE_TOKEN });
    return { calls: k.world.pictures.slice(b4), took: r, kept: k.shell.T.signinView().picture === data(JPEG_1) };
  };
  out.t429 = await take({ msSizedStatus: 429, msPlain: JPEG_2 });
  out.t500 = await take({ msSizedStatus: 503, msPlain: JPEG_2 });
  out.p429 = await take({ msPlainStatus: 429 });
  out.p500 = await take({ msPlainStatus: 500 });
  out.p403 = await take({ msSizedStatus: 403, msPlainStatus: 403 });
  /* The cap holds on the second request, read no further than the cap, nothing kept. */
  const c = await signinFlow(src, { provider: "microsoft", quiet: true, world: { msSizedStatus: 404, msPlainStream: 1024 * 1024 } });
  await new Promise(x => setTimeout(x, 250));
  out.cap = { calls: c.world.pictures.length, pulled: c.world.pulled, picture: c.shell.T.signinView().picture || "" };
  const twice = o => o.calls.length === 2 && o.calls[0] === SIZED && o.calls[1] === PLAIN;
  const once = o => o.calls.length === 1 && o.calls[0] === SIZED;
  const ok = twice(out.after404) && out.after404.picture && [400, 403, 501].every(c => twice(out["after" + c]) && out["after" + c].picture)
    && once(out.sized200) && out.sized200.picture
    && twice(out.bothNone) && out.bothNone.gone === true && out.bothNone.picture === ""
    && once(out.t429) && out.t429.took === false && out.t429.kept && once(out.t500) && out.t500.took === false && out.t500.kept
    && twice(out.p429) && out.p429.took === false && out.p429.kept && twice(out.p500) && out.p500.took === false && out.p500.kept
    && twice(out.p403) && out.p403.took === false && out.p403.kept
    && out.cap.calls === 2 && out.cap.pulled > 0 && out.cap.pulled <= 256 * 1024 + 2 * 65536 && out.cap.picture === ""
    && a.world.other.length === 0 && c.world.other.length === 0;
  return { ok, detail: brief(out) };
}

/* (picr) MICROSOFT REFUSING THE PICTURE'S SCOPE: a first sign-in refused for its consent (AADSTS65001, consent_required) is asked once
   more without User.Read in the same window, seats the person with the initial and no Graph call, and the desk remembers it in signin.json,
   signed out and after a restart, so the next sign-in asks no User.Read. Every request refused: two requests and the refusal, never a
   third. The person's own decline (AADSTS65004) is not asked again. */
async function pictureRefusedScene(src) {
  const BEFORE = "openid profile email offline_access";
  const REFUSE = "error=consent_required&error_description=" + encodeURIComponent("AADSTS65001: The user or administrator has not consented to use the application.");
  const out = {};
  const r = await signinFlow(src, { provider: "microsoft", quiet: true, refusePicture: REFUSE, world: { msPhoto: JPEG_1 } });
  const T = r.shell.T, file = () => { try { return JSON.parse(fs.readFileSync(path.join(r.shell.UD, "signin.json"), "utf8")); } catch { return {}; } };
  await new Promise(a => setTimeout(a, 150));
  const held = T.signinState().held;
  out.first = { scopes: r.qs.map(q => q.get("scope")), seat: !!(held && held.cert), said: r.view.said, page: seatPage(r.page), photo: r.world.pictures.length, picture: T.signinView().picture || "", kept: file().pictureOff > Date.now() - 60000 };
  T.signinOutNow();
  out.keptOut = file().pictureOff > 0;
  const n = r.b.urls.length, pages = r.b.pages.length;
  r.shell.ipc.on["etiuda:signin-click"](r.e, "microsoft");
  await r.shell.ipc.handle["etiuda:signin"](r.e, "microsoft");
  for (let i = 0; i < 400 && r.b.pages.length === pages; i++) await new Promise(a => setTimeout(a, 25));
  out.again = r.b.urls.slice(n).map(u => new URL(u).searchParams.get("scope"));
  out.restart = boot(src, { ud: r.shell.UD, world: worldOf({}), lab: labOf() }).T.signinState().pictureOff > 0;
  /* After thirty days the desk asks User.Read once more: refused again, it falls back silently and the date is renewed. */
  T.signinState().pictureOff = Date.now() - 31 * 24 * 60 * 60 * 1000;
  T.signinSave();
  T.signinOutNow();
  const n2 = r.b.urls.length, pages2 = r.b.pages.length;
  r.shell.ipc.on["etiuda:signin-click"](r.e, "microsoft");
  const viewExpired = await r.shell.ipc.handle["etiuda:signin"](r.e, "microsoft");
  for (let i = 0; i < 400 && r.b.pages.length === pages2; i++) await new Promise(a => setTimeout(a, 25));
  const heldExpired = T.signinState().held;
  out.expired = { scopes: r.b.urls.slice(n2).map(u => new URL(u).searchParams.get("scope")), said: viewExpired.said, seat: !!(heldExpired && heldExpired.cert), renewed: file().pictureOff > Date.now() - 60000 };
  const all = await signinFlow(src, { provider: "microsoft", quiet: true, refuseAll: REFUSE });
  out.all = { scopes: all.qs.map(q => q.get("scope")), said: all.view.said, seat: !!(all.held && all.held.cert) };
  const cancel = await signinFlow(src, { provider: "microsoft", quiet: true, refusePicture: "error=access_denied&error_description=" + encodeURIComponent("AADSTS65004: User declined to consent to access the app.") });
  out.cancel = { scopes: cancel.qs.map(q => q.get("scope")), said: cancel.view.said };
  /* Was: the person's own decline (AADSTS65004) is not asked again: one request, signin-cancelled. Now it is a refusal of the picture's request like
     any other and is asked once more without User.Read (picg holds every kind). */
  const ok = out.first.scopes.join("|") === TODAY_MS + "|" + BEFORE && out.first.seat && out.first.said === "signin-done" && out.first.page && out.first.photo === 0
    && out.first.picture === "" && out.first.kept && out.keptOut && out.again.join("|") === BEFORE && out.restart
    && out.expired.scopes.join("|") === TODAY_MS + "|" + BEFORE && out.expired.said === "signin-done" && out.expired.seat && out.expired.renewed
    && out.all.scopes.join("|") === TODAY_MS + "|" + BEFORE && out.all.said === "signin-notallowed" && !out.all.seat
    && out.cancel.scopes.join("|") === TODAY_MS + "|" + BEFORE && out.cancel.said === "signin-done"; /* was: scopes.length === 1 && said === "signin-cancelled" */
  return { ok, detail: brief(out) };
}

/* (picg) ANY REFUSAL OF A REQUEST THAT ASKED User.Read, WHOEVER REFUSED IT, IS ASKED ONCE MORE WITHOUT IT: the organisation's, an
   administrator's pending approval (AADSTS90094 or 90095, a tenant with user consent off that approved the base scopes alone), the
   person's own Cancel on the consent page (AADSTS65004), the scope itself, interaction required and an error with a code no rule names:
   each leaves the person seated with the initial after two requests, the refusal remembered as
   picr's is. The person turning the whole sign-in down (access_denied with no consent or approval code, with or without words) is asked
   nothing more and remembers nothing. Where the second request is refused too (it asks no User.Read) the sign-in ends there with its own reason, never a third. */
async function pictureRefusedKindsScene(src) {
  const BEFORE = "openid profile email offline_access";
  const kind = (error, said) => "error=" + error + (said === undefined ? "" : "&error_description=" + encodeURIComponent(said));
  const KINDS = {
    consent: kind("consent_required", "AADSTS65001: The user or administrator has not consented to use the application."),
    cancel: kind("access_denied", "AADSTS65004: User declined to consent to access the app."),
    pending: kind("access_denied", "AADSTS90094: Need admin approval. The administrator has denied consent."),
    pendingOther: kind("access_denied", "AADSTS90095: Admin consent is required to continue."),
    interaction: kind("interaction_required", "AADSTS16000: The user must choose an account."),
    scope: kind("invalid_scope", "AADSTS70011: The provided value for the input parameter scope is not valid. User.Read"),
    unnamed: kind("something_new", "AADSTS999999: A refusal no rule here names."),
  };
  /* The person turning the whole sign-in down: access_denied with no consent or approval code. No second request, no remembered refusal. */
  const OWN = { bare: kind("access_denied"), words: kind("access_denied", "The user cancelled the sign-in.") };
  const out = {};
  for (const name of Object.keys(KINDS)) {
    const r = await signinFlow(src, { provider: "microsoft", quiet: true, refusePicture: KINDS[name], world: { msPhoto: JPEG_1 } });
    await new Promise(a => setTimeout(a, 100));
    const file = (() => { try { return JSON.parse(fs.readFileSync(path.join(r.shell.UD, "signin.json"), "utf8")); } catch { return {}; } })();
    const held = r.shell.T.signinState().held;
    out[name] = { scopes: r.qs.map(q => q.get("scope")), said: r.view.said, seat: !!(held && held.cert), photo: r.world.pictures.length, kept: file.pictureOff > Date.now() - 60000 };
  }
  const own = {};
  for (const name of Object.keys(OWN)) {
    const r = await signinFlow(src, { provider: "microsoft", quiet: true, refusePicture: OWN[name], world: { msPhoto: JPEG_1 } });
    await new Promise(a => setTimeout(a, 100));
    const file = (() => { try { return JSON.parse(fs.readFileSync(path.join(r.shell.UD, "signin.json"), "utf8")); } catch { return {}; } })();
    own[name] = { scopes: r.qs.map(q => q.get("scope")), said: r.view.said, seat: !!(r.held && r.held.cert), kept: file.pictureOff > 0 };
  }
  const both = {};
  for (const name of ["cancel", "unnamed"]) {
    const r = await signinFlow(src, { provider: "microsoft", quiet: true, refuseAll: KINDS[name] });
    const file = (() => { try { return JSON.parse(fs.readFileSync(path.join(r.shell.UD, "signin.json"), "utf8")); } catch { return {}; } })();
    both[name] = { scopes: r.qs.map(q => q.get("scope")), said: r.view.said, seat: !!(r.held && r.held.cert), kept: file.pictureOff > 0 };
  }
  const seated = x => x.scopes.join("|") === TODAY_MS + "|" + BEFORE && x.said === "signin-done" && x.seat && x.photo === 0 && x.kept;
  const noSecond = x => x.scopes.length === 1 && x.scopes[0] === TODAY_MS && x.said === "signin-cancelled" && !x.seat && !x.kept;
  const ok = Object.keys(KINDS).every(n => seated(out[n])) && Object.keys(OWN).every(n => noSecond(own[n]))
    && both.cancel.scopes.join("|") === TODAY_MS + "|" + BEFORE && both.cancel.said === "signin-cancelled" && !both.cancel.seat && !both.cancel.kept
    && both.unnamed.scopes.join("|") === TODAY_MS + "|" + BEFORE && both.unnamed.said === "signin-refused" && !both.unnamed.seat && !both.unnamed.kept;
  return { ok, detail: brief({ out, own, both }) };
}

/* (n1) WITHOUT THE OFFER the switch is refused by the shell itself, whatever the page can reach: This computer turns nothing off
   (store.json unchanged). */
async function noOfferHandlersScene(src) {
  const r = await renewScene(src), T = r.shell.T, UD = r.shell.UD;
  T.signinState().held.storeOffer = false;
  const before = fs.readFileSync(path.join(UD, "store.json"), "utf8");
  await T.storeSetNow("here");
  const same = fs.readFileSync(path.join(UD, "store.json"), "utf8") === before;
  return { ok: same, detail: brief({ storeSame: same }) };
}
/* (n4) WHOSE WORK THE DESK HOLDS HANGS ON NO OFFER: the service giving no store, A's cards, catalog and catalog files go aside when B signs
   in and are back when A does, each before the page hears of the sign-in; no store of the service or
   the relay, and the row is not shown. A's own switch off, a store offered, the same moves are made; B's sync is then B's own. */
async function noOfferAsideScene(src) {
  const out = {};
  for (const how of ["microsoft", "google", "off"]) {
    const provider = how === "off" ? "microsoft" : how, r = await signinFlow(src, { provider, noOffer: how !== "off", quiet: true, store: how === "off" ? { off: true } : undefined });
    const T = r.shell.T, w = r.world, UD = r.shell.UD, dir = T.storeSyncFolder(), told = [], rows = [];
    fs.mkdirSync(dir, { recursive: true });
    const alpha = ecText("alpha", "A's");
    fs.writeFileSync(path.join(dir, "alpha.ec"), alpha);
    T.patchDesk(JSON.stringify({ ePack: packText("a1"), eCatalog: alpha }));
    const now = () => [cardsOf(UD), keysOf(UD).eCatalog === alpha ? "catalog" : "", fs.readdirSync(dir).filter(n => /\.ec$/.test(n)).join()].join("/");
    const look = () => { const v = T.storeView(); rows.push(v.shown ? "shown" : "", v.say || ""); };
    T.setWindow({ isDestroyed: () => false, webContents: { id: 1, send: (ch, v) => { if (ch === "etiuda:signin" && v.signedIn && v.works) told.push(now()); if (ch === "etiuda:store") look(); } } });
    const press = async sub => {
      T.signinOutNow();
      const from = told.length;
      r.mode.sub = sub;
      await pressAgain(r, provider);
      look();
      return Array.from(new Set(told.slice(from).concat(now()))).join(" ");
    };
    const b = await press("sub-of-another-person");
    T.patchDesk(JSON.stringify({ ePack: packText("b1") }));
    const a = await press(SUB), bBack = await press("sub-of-another-person");
    const asked = { pages: r.b.urls.length, 
      stores: w.keys.length + w.relay.length + w.service.filter(x => { try { return !!JSON.parse(x).rt; } catch { return false; } }).length };
    const said = Array.from(new Set(rows)).join("");
    out[how] = { ok: b === "//" && a === "a1/catalog/alpha.ec" && bBack === "b1//" && (how === "off" || (asked.pages === 7 /* each of the three later presses is sent on once, for the account's own key */ && asked.stores === 0 && said === "")), b, a, bBack, asked, said };
  }
  return { ok: Object.values(out).every(x => x.ok), detail: brief(out) };
}

/* (n0b) THE CLOSED DESK ASKS WHAT abc58e9f ASKED: with no store offered, each provider's first sign-in and its renewal send, in order,
   the requests tests/fixtures/closed-desk-requests.json holds, captured once from abc58e9f's shell/main.js by this same harness
   (closedCapture; the command is in the fixture's "how"). Every authorize query, token form and licence-service body is compared field
   for field; only CLOSED_NORMAL's random or timed fields are put to their names first; any request to a host or route the fixture lacks
   is a difference. */
const CLOSED_NORMAL = ["state", "nonce", "code_challenge", "code_verifier", "code", "refresh_token", "idToken", "desk", "seed", "t", "sig", "redirect_uri:port", "key", "at"];
const CLOSED_FIXTURE = path.join(ROOT, "tests", "fixtures", "closed-desk-requests.json");
function closedNormal(req, browser) {
  const u = new URL(req.url), out = { method: req.method, at: u.origin + u.pathname, from: browser ? "browser" : "shell", fields: {} };
  let fields = {};
  if (browser || req.method === "GET") fields = Object.fromEntries(u.searchParams);
  else if (/^\s*\{/.test(req.body)) { try { fields = JSON.parse(req.body); } catch { fields = { "<body>": req.body }; } }
  else if (req.body) fields = Object.fromEntries(new URLSearchParams(req.body));
  for (const k of Object.keys(fields).sort()) {
    let v = fields[k];
    if (CLOSED_NORMAL.indexOf(k) >= 0) v = "<" + k + ">";
    else if (k === "redirect_uri") v = String(v).replace(/:\d+$/, ":<port>");
    out.fields[k] = typeof v === "string" ? v : JSON.stringify(v);
  }
  return out;
}
async function closedCapture(src) {
  const out = [];
  for (const provider of ["microsoft", "google"]) {
    const log = [];
    const r = await signinFlow(src, { provider, noOffer: true, quiet: true, log });
    const first = r.b.urls.map(u => closedNormal({ method: "GET", url: u }, true)).concat(log.map(x => closedNormal(x, false)));
    log.length = 0;
    await r.shell.T.signinRenewNow();
    const flight = r.shell.T.get().storeFlight;
    if (flight) await flight;
    out.push({ provider, phase: "first", requests: first }, { provider, phase: "renewal", requests: log.map(x => closedNormal(x, false)) });
  }
  return out;
}
async function closedScene(src) {
  let want = null;
  try { want = JSON.parse(fs.readFileSync(CLOSED_FIXTURE, "utf8")); } catch { want = null; }
  if (!want || !Array.isArray(want.runs) || !want.runs.length) return { ok: false, detail: "no fixture at tests/fixtures/closed-desk-requests.json" };
  const got = await closedCapture(src), diffs = [];
  for (let i = 0; i < Math.max(got.length, want.runs.length); i++) {
    const g = got[i], w = want.runs[i];
    if (!g || !w || g.provider !== w.provider || g.phase !== w.phase) { diffs.push("run " + i + ": " + JSON.stringify([g && g.provider + "/" + g.phase, w && w.provider + "/" + w.phase])); continue; }
    for (let j = 0; j < Math.max(g.requests.length, w.requests.length); j++) {
      const a = JSON.stringify(g.requests[j] || null), b = JSON.stringify(w.requests[j] || null);
      if (a !== b) diffs.push(g.provider + "/" + g.phase + " #" + j + ": got " + a + " want " + b);
    }
  }
  return { ok: diffs.length === 0, detail: brief({ runs: got.length, requests: got.map(x => x.requests.length), diffs: diffs.slice(0, 4) }) };
}
/* The capture itself, a command, so the fixture's provenance is the command: node tests/desk-store-shell.mjs --capture-closed <file>,
   run with this file copied into an export of the commit to capture (the fixture names it). */
if (process.argv[2] === "--capture-closed") {
  const runs = await closedCapture(MAIN);
  fs.writeFileSync(process.argv[3], JSON.stringify({ kind: "etiuda-closed-desk-requests", format: 1, how: process.env.CLOSED_HOW || "", normalised: CLOSED_NORMAL, runs }, null, 1) + "\n");
  console.log("captured " + runs.map(r => r.provider + "/" + r.phase + " " + r.requests.length).join(", "));
  process.exit(0);
}

const until = async (cond, ms) => { const t0 = Date.now(); while (!cond() && Date.now() - t0 < ms) await new Promise(a => setTimeout(a, 20)); return cond(); };
/* The sign-in button pressed again on a desk of signinFlow's, through to its look. */
async function pressAgain(r, provider) {
  const last = r.b.last;
  r.shell.ipc.on["etiuda:signin-click"](r.e, provider);
  await r.shell.ipc.handle["etiuda:signin"](r.e, provider);
  await until(() => r.b.last !== last, 5000);
  await r.b.last;
  await new Promise(a => setTimeout(a, 60));
  const look = r.shell.T.get().storeFlight;
  if (look) await look;
}
/* (hk) A TEAM'S KEY HANDED WITH A SIGN-IN. `how`: "one" the door it is for the one offered; "two" another door beside it; "left" a team the
   person left here; "member" a team this desk is on and holds that key of, "older" one it holds an older key of; "unsigned" a key for no door of the answer's. */
const leadKeys = new Map(); /* a door's team id -> its lead's private key */
const doorOf = n => { const k = crypto.generateKeyPairSync("ed25519"), x = crypto.generateKeyPairSync("x25519"), lead = rawPub(k.publicKey);
  leadKeys.set("t-" + String(n).repeat(16), k.privateKey);
  return { team: "t-" + String(n).repeat(16), rt: String(n + 4).repeat(32), url: "https://etiuda.dev/relay/v1", keyId: "studio-" + crypto.createHash("sha256").update(Buffer.from(lead, "hex")).digest("hex").slice(0, 16), lead, box: rawPub(x.publicKey) }; };
const channelStop = async T => { const c = T.get().relayChannel; if (c) await c.stop().catch(() => {}); };
async function handedRun(src, how) {
  const d = doorOf(1), other = doorOf(2), key = crypto.randomBytes(32), world = {};
  const r = await signinFlow(src, { world }), T = r.shell.T, w = r.world, at = T.get();
  if (how === "member" || how === "older" || how === "left") {
    w.doors = null; w.teamKey = null;
    if (how === "left") at.teamLeft[d.team] = new Date().toISOString();
    else { at.teamPins[d.team] = { keyId: d.keyId, public: d.lead }; at.teamKeys[d.team] = { [how === "older" ? 2 : 3]: "" }; }
  }
  w.doors = how === "two" ? [d, other] : how === "unsigned" ? [other] : [d];
  w.teamKey = { team: d.team, epoch: 3, key: key.toString("hex") };
  const renewed = how === "renewal" ? await T.signinRenewNow() : await pressAgain(r, "microsoft");
  const g = T.get(), j = g.teamJoin, sealed = (g.teamKeys[d.team] || {})[3] || "";
  return { r, T, w, d, key, renewed, join: j && { own: j.team === d.team, handed: j.handed === true, door: !!(j.invite && j.invite.relay && j.invite.relay.door) },
    kept: !!sealed && Buffer.from(Buffer.from(Buffer.from(sealed, "base64").map(b => b ^ 0x5a)).toString("utf8"), "base64").equals(key), doors: T.signinView().doors };
}
/* (hk1) Joined by itself and its catalog shown while the request waits, the key sealed and nowhere else; (hk2) with several doors the key kept
   and the pick the person's; (hk3) a quiet renewal, a desk on the team, a team left here and a key for no door take nothing. */
async function handedScene(src) {
  const x = await handedRun(src, "one"), { T, w, r, d, key } = x;
  const mirror = T.relayMirrorOf(d.rt);
  fs.mkdirSync(mirror, { recursive: true });
  const before = T.joinView().opens || null, doc = { format: 2, kind: "etiuda-catalog", id: "lamp-shop", rev: 1, name: "Lamp Shop", date: "2026-02-01", langs: [{ code: "en", label: "EN" }],
    tags: [{ id: "t-op", kind: "shelf", label: { en: "Openers" } }], cards: [{ id: "c-warm", shelf: "t-op", bodyShape: "plain", title: { en: "Warm opening" }, body: { en: "Good day." } }], sig: { alg: "Ed25519", keyId: d.keyId } };
  doc.sig.value = crypto.sign(null, Buffer.from(T.signedBytesOf(doc)), leadKeys.get(d.team)).toString("hex");
  fs.writeFileSync(path.join(mirror, "guide.ec"), JSON.stringify(T.sealCatalog(key, d.team, 3, JSON.stringify(doc)), null, 1) + "\n");
  const view = T.joinView();
  /* Refused, its channel fetches nothing more, and the catalog it has stays. */
  const readsOn = T.teamReadsOn(d.team), shown = () => T.catalogFolder() === mirror && /Lamp Shop/.test(String(T.readCatalog())), had = shown();
  T.get().teamJoin.refused = true;
  const refused = { reads: T.teamReadsOn(d.team), stays: shown() };
  delete T.get().teamJoin.refused;
  const forms = [key.toString("hex"), key.toString("base64"), key.toString("base64url"), key.toString("latin1")], holds = b => { const t = (Buffer.isBuffer(b) ? b : Buffer.from(String(b), "utf8")).toString("latin1"); return forms.some(f => t.indexOf(f) >= 0); };
  const inFiles = filesUnder(r.shell.UD).filter(f => holds(fs.readFileSync(f))).map(f => path.basename(f)), inSaid = r.shell.said.filter(holds).length, sent = w.service.concat(w.relay, w.keyBodies).filter(holds).length;
  const saved = /"teamKeys"/.test(fs.readFileSync(path.join(r.shell.UD, "desk.json"), "utf8")), inState = holds(JSON.stringify(T.signinState())) || holds(JSON.stringify(T.signinView()));
  await channelStop(T);
  const ok = !!x.join && x.join.own && x.join.handed && x.join.door && x.kept && before === null && !!view.opens && view.opens.team === d.team && !!view.join && readsOn && had && !refused.reads && refused.stays && inFiles.length === 0 && inSaid === 0 && sent === 0 && saved && !inState;
  return { ok, detail: brief({ join: x.join, kept: x.kept, opens: !!view.opens, waits: !!view.join, readsOn, had, refused, inFiles, inSaid, sent, saved, inState }) };
}
async function handedPickScene(src) {
  const x = await handedRun(src, "two");
  await channelStop(x.T);
  const ok = !x.join && x.kept && Array.isArray(x.doors) && x.doors.length === 2;
  return { ok, detail: brief({ join: x.join, kept: x.kept, doors: x.doors && x.doors.length }) };
}
async function handedNotScene(src, how) {
  const x = await handedRun(src, how);
  await channelStop(x.T);
  const ok = !x.join && !x.kept && (how !== "renewal" || x.renewed === "renewed");
  return { ok, detail: brief({ how, join: x.join, kept: x.kept, renewed: x.renewed }) };
}
/* (hk7) A desk on the team holding an older key keeps the newer one its sign-in was handed, and joins nothing: it is on the team already. */
async function handedOlderScene(src) {
  const x = await handedRun(src, "older");
  await channelStop(x.T);
  return { ok: !x.join && x.kept, detail: brief({ join: x.join, kept: x.kept }) };
}
/* (rk) THE COPY'S KEYS REPLACED FROM ANOTHER COMPUTER while this desk holds changes it never sent: the row names a new store and the old one is
   ended, the service ends this desk's sign-in, and nothing reads as sync turned off. The sign-in in the browser brings the new keys and the
   changes go to the new store, where the person's other computer has them; none goes to the old one. */
async function replacedKeysScene(src) {
  const r = await signinFlow(src, { provider: "microsoft", quiet: true }), T = r.shell.T, w = r.world, dir = T.storeSyncFolder();
  const MINE = "{\"kind\":\"etiuda-catalog\",\"format\":2,\"id\":\"mine\"}\n", first = T.storeView().line, rt1 = JSON.parse(w.file).rt;
  T.patchDesk(JSON.stringify({ eTheme: "light" }));
  await roundOf(T); await roundOf(T);
  w.relayDown = true;
  T.patchDesk(JSON.stringify({ eTheme: "dark" }));
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "mine.ec"), MINE);
  await roundOf(T);
  w.relayDown = false;
  const rt2 = crypto.randomBytes(16).toString("hex"), now = Date.now(), hex = () => crypto.randomBytes(32).toString("hex");
  w.file = JSON.stringify({ kind: "etiuda-store-key", format: 1, k: hex(), s: hex(), rt: rt2, url: "https://etiuda.dev/relay/v1" });
  w.rev++;
  const n = { kind: "etiuda-service-notice", format: 1, what: "store-end", rt: rt1, mark: MARK, issued: now, via: K.delegationFor(now, { fields: { may: ["licence", "relay-grant"] } }), sig: { alg: "ed25519", keyId: K.DELEGATE.id, value: "" } };
  n.sig.value = signWith(K.DELEGATE.privateKey, C.noticeBytes(n));
  w.R.clock.now = now;
  const ended = (await W.fetch(new Request("https://relay.test/relay/v1/t/" + rt1 + "/notice", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ notice: n }), duplex: "half" }), w.R.env)).status;
  const from = w.relayAt.length, off = () => T.storeState().off === true, at = () => T.storeView().line + "/" + T.storeView().why;
  /* Signed in still, its sign-in in the browser older than the hour. */
  w.stale = true;
  await T.storeTurn(); await roundOf(T);
  const held = at(), heldOff = off();
  w.seatRefused = "signin";
  await T.signinRenewNow(); await T.storeTurn(); await roundOf(T);
  const out = at(), outOff = off(), seated = !!T.signinState().held.cert, kept = fs.existsSync(path.join(dir, "mine.ec")) && keysOf(r.shell.UD).eTheme === "dark";
  w.seatRefused = ""; w.stale = false;
  await pressAgain(r, "microsoft");
  await T.storeTurn(); await roundOf(T); await roundOf(T);
  const back = T.storeView().line;
  const two = boot(src, { world: w, held: true, lab: labOf() });
  two.T.branchIdentity(true);
  await two.T.signinRenewNow(); await two.T.storeTurn();
  await T.storeTurn(); await roundOf(T);
  await two.T.storeTurn(); await roundOf(two.T); await roundOf(two.T);
  const file = (() => { try { return fs.readFileSync(path.join(two.T.storeSyncFolder(), "mine.ec"), "utf8"); } catch { return null; } })();
  const after = w.relayAt.slice(from), toOld = after.filter(x => x.indexOf("PUT ") === 0 && x.indexOf("/t/" + rt1 + "/") >= 0).length, toNew = after.filter(x => x.indexOf("PUT ") === 0 && x.indexOf("/t/" + rt2 + "/") >= 0).length;
  for (const x of [T, two.T]) { const s = x.get().storeSyncing; if (s) s.stop(); clearTimeout(x.get().storeSyncTimer); }
  const here = fs.existsSync(path.join(dir, "mine.ec")) && keysOf(r.shell.UD).eTheme === "dark";
  const ok = first === "on" && ended === 200 && held === "refused/replaced" && !heldOff && !outOff && !seated && kept && back === "on" && here && JSON.parse(w.file).rt === rt2
    && toOld === 0 && toNew > 0 && file === MINE && keysOf(two.UD).eTheme === "dark";
  return { ok, detail: brief({ first, ended, held, heldOff, out, outOff, seated, kept, back, here, sameRow: JSON.parse(w.file).rt === rt2, toOld, toNew, other: { theme: keysOf(two.UD).eTheme, file: file === MINE } }) };
}
/* (t1) AN OUTAGE AT store/keys IS NOT AN ANSWER: a read answered 503 or 429, or not at all, makes no store, forgets no key and reads as a
   passing failure with a try set; once the service answers, the same store is on. A computer with no keys of its own waits alike. */
async function outageScene(src) {
  const r = await renewScene(src), T = r.shell.T, w = r.world, file = w.file, stores = w.R.stores.size, lines = [];
  for (const how of [() => { w.keysDown = 503; }, () => { w.keysDown = 429; }, () => { w.keysDown = 0; w.keysThrow = "read"; }]) {
    how();
    await T.storeTurn();
    lines.push(T.storeView().line + "/" + T.storeView().why + "/" + !!T.get().storeAgainTimer);
  }
  const kept = !!T.storeState().keys, keys = T.storeState().keys;
  T.storeState().keys = "";
  await T.storeTurn();
  lines.push(T.storeView().line + "/" + T.storeView().why + "/" + !!T.get().storeAgainTimer);
  T.storeState().keys = keys; w.keysThrow = "";
  await T.storeTurn();
  const back = T.storeView().line, s = T.get().storeSyncing;
  if (s) s.stop();
  const ok = lines.every(x => x === "again/unreached/true") && kept && back === "on" && w.file === file && w.R.stores.size === stores && w.keys.filter(x => /^create/.test(x)).length === 1;
  return { ok, detail: brief({ lines, kept, back, sameRow: w.file === file, stores: w.R.stores.size - stores, calls: w.keys }) };
}
/* (gm) A store made while the licence service was out: store.json names it (made, no key in it), and the look that finds the service
   back makes it at the relay as the one that replaces; the store is on and the name gone. */
async function madeOutageShellScene(src) {
  const r = await renewScene(src, { grantDown: true }), T = r.shell.T, w = r.world;
  const rt = w.file ? JSON.parse(w.file).rt : "", first = r.now;
  const kept = JSON.parse(fs.readFileSync(path.join(r.shell.UD, "store.json"), "utf8"));
  w.grantDown = false;
  await T.storeTurn();
  const n = T.get().storeNow, after = JSON.parse(fs.readFileSync(path.join(r.shell.UD, "store.json"), "utf8"));
  const replace = w.service.filter(b => { try { const j = JSON.parse(b); return j.rt === rt && j.replace === true; } catch { return false; } }).length;
  const team = !!(w.R.stores.get(rt) && w.R.stores.get(rt).get("team"));
  const ok = !!rt && !!first && first.state === "paused" && kept.made === rt && !!n && n.state === "on" && team && replace >= 2 && !after.made;
  return { ok, detail: brief({ first: first && first.state + "/" + first.why, named: kept.made === rt, then: n && n.state + "/" + n.why, team, replaceAsked: replace, nameLeft: !!after.made }) };
}
const REG_HEAD = "Windows Registry Editor Version 5.00\r\n\r\n[HKEY_LOCAL_MACHINE\\SOFTWARE\\Policies\\Etiuda]\r\n";
const SHARED_VALUES = { Managed: "1", SharedComputer: "1", NonPersistent: "1" };
const regText = vals => REG_HEAD + Object.entries(vals).map(([k, v]) => "\"" + k + "\"=\"" + String(v) + "\"\r\n").join("") + "\r\n";


/* (gn) A look after the one that made the store hands the relay its new grant (POST /t/<rt>/grant, the grant alone), and the relay's row
   then runs to that grant's end, so the store lapses from the person's last seat and not from its making. */
async function renewGrantScene(src) {
  const r = await renewScene(src), T = r.shell.T, R = r.world.R;
  const rt = r.world.file ? JSON.parse(r.world.file).rt : "", row = () => (rt && R.stores.get(rt) ? R.stores.get(rt).get("team") : null);
  const before = row() ? row().until : null;
  await new Promise(x => setTimeout(x, 25));
  await T.signinRenewNow();
  const flight = T.get().storeFlight;
  if (flight) await flight;
  const renewals = r.world.relay.map(b => { try { return JSON.parse(b); } catch { return null; } }).filter(b => b && Object.keys(b).join() === "grant");
  const last = renewals.length ? renewals[renewals.length - 1].grant : null, after = row() ? row().until : null;
  const now = T.get().storeNow;
  const ok = !!now && now.state === "on" && renewals.length === 1 && !!last && last.kind === "etiuda-store-grant" && after === last.until && before !== null && after > before;
  return { ok, detail: brief({ state: now && now.state, renewals: renewals.length, moved: before !== null && after !== null ? after - before : null, toGrant: !!last && after === last.until }) };
}

/* A kept version as a merge leaves one: its copy in the shell's kept folder, and in the sync's list what it gave way to, `gave`, by default
   what stands for the item. */
function keptEntry(UD, sync, item, t, value, gave) {
  const hex = s => crypto.createHash("sha256").update(s, "utf8").digest("hex"), e = sync.state().ledger[item];
  const k = { item, by: "k-" + "0".repeat(16), t, h: hex(value), gave: gave !== undefined ? gave : e ? e.h : null };
  const dir = path.join(UD, "store", "kept");
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, k.by + "-" + k.t + "-" + hex(item).slice(0, 16) + "-" + k.h.slice(0, 16) + ".txt"), JSON.stringify({ item, by: k.by, t, value }));
  sync.state().kept.push(k);
  return k;
}

/* (gc, gs, gr) Where the sync meets the row and the switch. gc: the versions the sync keeps for the person's choice are the row's
   conflict count. gs: This computer and Everywhere stop the sync's channel at once, not at the next look. gr: a write the store's relay
   refuses for its room turns the row full, and the next write it takes turns it on (the relay in memory, its room made small). */
async function conflictsScene(src) {
  const r = await renewScene(src), T = r.shell.T, sync = T.get().storeSyncing;
  const on = T.storeView().line, kept = sync ? sync.state().kept : null;
  if (kept) keptEntry(r.shell.UD, sync, "k:eTheme", Date.now(), "dark");
  const two = T.storeView();
  if (kept) kept.length = 0;
  const none = T.storeView().line;
  if (kept) keptEntry(r.shell.UD, sync, "k:eTheme", Date.now(), "dark", "0".repeat(64));
  const over = T.storeView().line;
  const ok = on === "on" && !!kept && two.line === "conflict" && none === "on" && over === "on";
  return { ok, detail: brief({ on, kept: kept ? "the sync's list" : "no sync", withOne: two.line, emptied: none, writtenOver: over }) };
}
/* (gk) A conflict's notice ends once opened: a version kept reads conflict; the page telling the shell what it drew (the
   store-opened channel) ends the notice, the kept entry and its copy where they were and the mark kept in sync.json; a version
   kept after it is a new notice. Nothing reaches the sync's choose. */
async function conflictOpenedScene(src) {
  const r = await renewScene(src), T = r.shell.T, sync = T.get().storeSyncing, UD = r.shell.UD;
  const told = r.shell.ipc.on["etiuda:store-opened"], e = { senderFrame: { parent: null, url: "file:///desk/engine/etiuda.html" } };
  if (typeof told !== "function" || !sync) return { ok: false, detail: brief({ channel: typeof told, sync: !!sync }) };
  const C1 = "k:e3f9a1~Pack#edits/c1", keptDir = path.join(UD, "store", "kept");
  const entry = t => keptEntry(UD, sync, C1, t, "the earlier " + t);
  const one = entry(1), drawn = [{ item: C1, by: one.by, t: 1 }];
  const copy = path.join(keptDir, fs.readdirSync(keptDir)[0]), was = fs.readFileSync(copy, "utf8");
  const first = T.storeView().line;
  const other = { returnValue: "unset", senderFrame: { parent: null, url: "https://elsewhere.test/" } };
  told(other, drawn);
  const stranger = T.storeView().line;
  told(e, drawn);
  const after = T.storeView().line;
  let disk = null;
  try { disk = JSON.parse(fs.readFileSync(path.join(UD, "store", "sync.json"), "utf8")); } catch { disk = null; }
  const stays = sync.state().kept.length === 1 && fs.readFileSync(copy, "utf8") === was;
  entry(2);
  const again = T.storeView().line;
  const ok = first === "conflict" && stranger === "conflict" && after === "on" && stays && !!disk && disk.kept.length === 1 && disk.kept[0].opened === true && again === "conflict";
  return { ok, detail: brief({ first, stranger, after, stays, marked: !!disk && !!disk.kept[0] && disk.kept[0].opened === true, again }) };
}
/* (gv) The notice's version is listed from its copy to the engine's frame alone and put in use by its press; the copy the shell then writes
   of the version it replaced is listed in its turn and taken by the same press. */
async function keptOtherScene(src) {
  const r = await renewScene(src), T = r.shell.T, sync = T.get().storeSyncing, UD = r.shell.UD, on = r.shell.ipc.on;
  const list = on["etiuda:store-kept"], take = on["etiuda:store-other"];
  if (typeof list !== "function" || typeof take !== "function" || !sync) return { ok: false, detail: brief({ list: typeof list, take: typeof take, sync: !!sync }) };
  const ask = (fn, url, ...a) => { const e = { senderFrame: { parent: null, url } }; fn(e, ...a); return e.returnValue; };
  const PAGE = "file:///desk/engine/etiuda.html", ELSEWHERE = "https://elsewhere.test/";
  T.patchDesk(JSON.stringify({ eTheme: "light" }));
  /* The entry a merge leaves for what is on the desk: a version is kept only beside one. */
  sync.state().ledger["k:eTheme"] = { h: crypto.createHash("sha256").update("light", "utf8").digest("hex"), by: "k-" + "1".repeat(16), t: 1, seen: {} };
  const k = keptEntry(UD, sync, "k:eTheme", 5, "dark");
  const now = () => (/"eTheme":"(\w+)"/.exec(deskText(UD) || "") || [])[1] || "";
  const strange = ask(list, ELSEWHERE), first = ask(list, PAGE);
  const refused = ask(take, ELSEWHERE, k.item, k.by, k.t), stood = now();
  const took = ask(take, PAGE, k.item, k.by, k.t), after = now(), second = ask(list, PAGE);
  const again = !!second[0] && ask(take, PAGE, second[0].item, second[0].by, second[0].t), back = now();
  const ok = strange.length === 0 && first.length === 1 && first[0].value === "dark" && refused === false && stood === "light"
    && took === true && after === "dark" && second.length === 1 && second[0].value === "light" && again === true && back === "light";
  return { ok, detail: brief({ strange: strange.length, first: first.map(v => v.value), refused, stood, took, after, second: second.map(v => v.value), again, back }) };
}
async function switchStopScene(src) {
  const got = {};
  for (const what of ["here", "everywhere"]) {
    const r = await renewScene(src), T = r.shell.T, sync = T.get().storeSyncing;
    const before = !!sync && sync.running();
    r.world.relayDown = true;
    const at = T.storeSetNow(what), mid = !!sync && sync.running();
    await at;
    got[what] = { before, atOnce: mid, after: !!sync && sync.running() };
  }
  const ok = Object.values(got).every(g => g.before && !g.atOnce && !g.after);
  return { ok, detail: brief(got) };
}
async function roomWireScene(src) {
  const r = await renewScene(src, { limits: { teamMax: 64 * 1024 } }), T = r.shell.T, sync = T.get().storeSyncing;
  const settle = async () => { if (!sync) return; sync.merge(); const c = sync.channel(); if (c) { c.kick(); await c.idle(); } };
  await settle();
  const on = T.storeView().line, before = r.world.relay.length;
  T.patchDesk(JSON.stringify({ eAgent: "a".repeat(160 * 1024) }));
  await settle();
  const full = T.storeView().line, tried = r.world.relay.length - before;
  T.patchDesk(JSON.stringify({ eAgent: "Ada" }));
  await settle();
  const after = T.storeView().line;
  const ok = on === "on" && tried >= 1 && full === "full" && after === "on";
  return { ok, detail: brief({ on, tried, full, after }) };
}
/* (grr) A full store survives a restart (store.json), is cleared by a taken write, a sign out or an account change, is never shown to
   another account, and an unreadable or corrupt store.json at start does not claim full and does not crash. */
async function roomRestartScene(src) {
  const r = await renewScene(src, { limits: { teamMax: 64 * 1024 } }), T = r.shell.T, w = r.world, UD = r.shell.UD;
  const settle = async sy => { if (!sy) return; sy.merge(); const c = sy.channel(); if (c) { c.kick(); await c.idle(); } };
  await settle(T.get().storeSyncing);
  T.patchDesk(JSON.stringify({ eAgent: "a".repeat(160 * 1024) }));
  await settle(T.get().storeSyncing);
  const firstFull = T.storeView().line;

  let releaseBlob = null;
  w.blobGate = new Promise(a => { releaseBlob = a; });
  const r2 = boot(src, { ud: UD, world: w, lab: labOf() });
  await r2.T.signinRenewNow();
  if (r2.T.get().storeFlight) await r2.T.get().storeFlight;
  const afterRestart = r2.T.storeView().line;

  w.blobGate = null;
  releaseBlob();
  r2.T.patchDesk(JSON.stringify({ eAgent: "Ada" }));
  await settle(r2.T.get().storeSyncing);
  const afterTaken = r2.T.storeView().line;
  const r3 = boot(src, { ud: UD, world: w, lab: labOf() });
  await r3.T.signinRenewNow();
  if (r3.T.get().storeFlight) await r3.T.get().storeFlight;
  const afterTakenRestart = r3.T.storeView().line;

  r3.T.patchDesk(JSON.stringify({ eAgent: "b".repeat(160 * 1024) }));
  await settle(r3.T.get().storeSyncing);
  const fullAgain = r3.T.storeView().line;
  const heldA = r3.T.signinState().held;
  r3.T.signinOutNow();
  const outCleared = (storeJson(UD) || {}).full !== true;
  r3.T.signinState().held = heldA;
  await r3.T.storeTurn();
  const afterSignout = r3.T.storeView().line;

  r3.T.patchDesk(JSON.stringify({ eAgent: "c".repeat(160 * 1024) }));
  await settle(r3.T.get().storeSyncing);
  const fullForOther = r3.T.storeView().line;
  /* The earlier starts of this profile are gone, as a quit leaves them: their syncs hold the folder the set-aside moves. */
  for (const x of [T, r2.T]) { const sy = x.get().storeSyncing; if (sy) { const ch = sy.channel(); sy.stop(); if (ch) await ch.stop().catch(() => {}); } }
  seatAnother(r3.T, w, heldA);
  await r3.T.storeTurn();
  const otherStarted = r3.T.get().storeAsideSay === "start";
  const afterMine = r3.T.storeView().line;
  const mineCleared = (storeJson(UD) || {}).full !== true;

  /* store.json refused at the start makes the start wait, never read as empty, and once it reads the store works; a corrupt one is none. Neither claims full. */
  let denied = true;
  const fsWrap = real => new Proxy(real, {
    get(target, prop) {
      if (prop === "readFileSync") return (f, ...a) => {
        if (denied && /[\\/]store\.json$/.test(String(f))) throw Object.assign(new Error("denied"), { code: "EACCES" });
        return target.readFileSync(f, ...a);
      };
      const v = target[prop];
      return typeof v === "function" ? v.bind(target) : v;
    }
  });
  const unreadable = boot(src, { world: worldOf(), held: true, lab: labOf(), fsWrap });
  const waited = unreadable.T.startReads(), waits = !!waited && waited.held === true;
  denied = false;
  const goesOn = unreadable.T.startReads() === null;
  unreadable.T.branchIdentity(true);
  await unreadable.T.signinRenewNow();
  if (unreadable.T.get().storeFlight) await unreadable.T.get().storeFlight;
  const unreadableLine = unreadable.T.storeView().line;

  const corruptUd = fs.mkdtempSync(path.join(WORK, "ud-corrupt-"));
  fs.writeFileSync(path.join(corruptUd, "store.json"), "{not-json");
  const corrupt = boot(src, { ud: corruptUd, world: worldOf(), held: true, lab: labOf() });
  corrupt.T.branchIdentity(true);
  await corrupt.T.signinRenewNow();
  if (corrupt.T.get().storeFlight) await corrupt.T.get().storeFlight;
  const corruptLine = corrupt.T.storeView().line;

  /* The set-aside also clears full, and mismatched who in store.json never inherits full. */
  const wStart = worldOf({ limits: { teamMax: 64 * 1024 } });
  const rStart = boot(src, { world: wStart, held: true, store: { who: "b".repeat(32), last: "b".repeat(32), full: true }, lab: labOf() });
  rStart.T.branchIdentity(true);
  await rStart.T.signinRenewNow();
  if (rStart.T.get().storeFlight) await rStart.T.get().storeFlight;
  const startHeld = rStart.T.get().storeAsideSay;
  const afterStart = rStart.T.storeView().line;

  const mismatched = boot(src, { world: worldOf(), held: true, store: { full: true }, lab: labOf() });
  mismatched.T.branchIdentity(true);
  await mismatched.T.signinRenewNow();
  if (mismatched.T.get().storeFlight) await mismatched.T.get().storeFlight;
  const mismatchedLine = mismatched.T.storeView().line;

  const ok = firstFull === "full" && afterRestart === "full" && afterTaken === "on" && afterTakenRestart === "on"
    && fullAgain === "full" && outCleared && afterSignout === "on"
    && fullForOther === "full" && otherStarted && afterMine === "on" && mineCleared
    && waits && goesOn && unreadableLine === "on" && corruptLine === "on"
    && startHeld === "start" && afterStart === "on" && mismatchedLine === "on";
  return { ok, detail: brief({ firstFull, afterRestart, afterTaken, afterTakenRestart, fullAgain, outCleared, afterSignout, fullForOther, otherStarted, afterMine, mineCleared, waits, goesOn, unreadableLine, corruptLine, startHeld, afterStart, mismatchedLine }) };
}
async function openSetAsideScene(src) {
  const r = await renewScene(src), T = r.shell.T, w = r.world, UD = r.shell.UD;
  const e = { senderFrame: { parent: null, url: "file:///desk/engine/etiuda.html" } };
  const open = r.shell.ipc.handle["etiuda:open-set-aside"];
  if (typeof open !== "function") return { ok: false, detail: "no etiuda:open-set-aside channel" };

  const before = await open(e);
  const openedBefore = r.shell.openedPaths.length;

  const heldA = T.signinState().held;
  T.signinOutNow();
  seatAnother(T, w, heldA);
  const a1 = await startOf(T, UD);
  const f1 = a1 && a1.folder ? a1.folder : "";
  const r1 = await open(e);
  const p1 = r.shell.openedPaths.slice();

  const otherDir = path.join(UD, "elsewhere");
  fs.mkdirSync(otherDir, { recursive: true });
  const withArg = await open(e, otherDir);
  const openedAfterArg = r.shell.openedPaths.length;

  T.signinOutNow();
  T.signinState().held = heldA;
  const a2 = await startOf(T, UD);
  const f2 = a2 && a2.folder ? a2.folder : "";
  const root = path.join(UD, "Previous account");
  const r2 = await open(e);
  const p2 = r.shell.openedPaths.slice();

  fs.rmSync(f1, { recursive: true, force: true });
  fs.rmSync(f2, { recursive: true, force: true });
  const rGone = await open(e);
  const created = fs.existsSync(f2);
  const openedAfterGone = r.shell.openedPaths.length;

  const ok = before && before.ok === false && openedBefore === 0
    && !!f1 && !!f2 && f2 !== f1
    && r1 === true && p1.length === 1 && p1[0] === f1
    && withArg === false && openedAfterArg === 1
    && r2 === true && p2.length === 2 && p2[1] === root
    && rGone && rGone.ok === false && rGone.why === "gone" && !created && openedAfterGone === 2;
  return { ok, detail: brief({ before, openedBefore, f1: path.basename(f1), f2: path.basename(f2), r1, p1: p1.map(x => path.basename(x)), withArg, openedAfterArg, r2, p2: p2.map(x => path.basename(x)), rGone, created, openedAfterGone }) };
}

/* (x6p) Set-aside moves whose first rename fails busy (EBUSY/EPERM) retry via renamePatiently and succeed on the second attempt. */
async function answerStartBusyRenameScene(src) {
  let busyOn = false;
  const seen = { store: 0, alpha: 0 }, attempts = { store: 0, alpha: 0 };
  const busy = code => Object.assign(new Error("busy " + code), { code });
  const fsWrap = real => new Proxy(real, {
    get(target, prop) {
      if (prop === "renameSync") {
        return (from, to) => {
          const s = String(from);
          if (busyOn && path.basename(s) === "store") {
            attempts.store++;
            if (seen.store === 0) { seen.store++; throw busy("EBUSY"); }
          }
          if (busyOn && /alpha\.ec$/i.test(s)) {
            attempts.alpha++;
            if (seen.alpha === 0) { seen.alpha++; throw busy("EPERM"); }
          }
          return target.renameSync(from, to);
        };
      }
      const v = target[prop];
      return typeof v === "function" ? v.bind(target) : v;
    }
  });
  const r = await renewScene(src, { boot: { fsWrap } }), T = r.shell.T, w = r.world, UD = r.shell.UD;
  const catDir = T.storeSyncFolder();
  fs.mkdirSync(catDir, { recursive: true });
  const aBytes = Buffer.from("ALPHA_BUSY_KEEP\n");
  fs.writeFileSync(path.join(catDir, "alpha.ec"), aBytes);
  const syncA = T.get().storeSyncing;
  if (syncA) { syncA.merge(); const c = syncA.channel(); if (c) { c.kick(); await c.idle(); } }
  const heldA = T.signinState().held;
  T.signinOutNow();
  seatAnother(T, w, heldA);
  busyOn = true;
  const ans = await startOf(T, UD);
  busyOn = false;
  const f1 = ans && ans.folder ? ans.folder : "";
  const alphaMoved = f1 && fs.existsSync(path.join(f1, "alpha.ec")) && fs.readFileSync(path.join(f1, "alpha.ec")).equals(aBytes);
  const storeMoved = f1 && fs.existsSync(path.join(f1, "store"));
  const ok = !!ans && ans.ok === true && attempts.store === 2 && attempts.alpha === 2 && !!alphaMoved && !!storeMoved;
  return { ok, detail: brief({ okAns: ans && ans.ok, attempts, alphaMoved: !!alphaMoved, storeMoved: !!storeMoved }) };
}

/* (x6k) A set-aside whose later step fails (beta.ec's move) and whose move back of `failBack` fails too, "" for none. What the stand-in
   for the file system refuses is only ever a rename, so nothing real is held open. */
async function keptOf(src, failBack) {
  let failing = false;
  const inAside = s => String(s).indexOf(path.sep + "Previous account" + path.sep) >= 0;
  const fsWrap = real => new Proxy(real, {
    get(target, prop) {
      if (prop === "renameSync") {
        return (from, to) => {
          if (failing && !inAside(from) && /beta\.ec$/i.test(String(from))) throw new Error("disk full");
          if (failing && failBack && inAside(from) && path.basename(String(from)) === failBack) throw new Error("disk full");
          return target.renameSync(from, to);
        };
      }
      const v = target[prop];
      return typeof v === "function" ? v.bind(target) : v;
    }
  });
  const r = await renewScene(src, { boot: { fsWrap } }), T = r.shell.T, w = r.world, UD = r.shell.UD;
  const catDir = T.storeSyncFolder();
  fs.mkdirSync(catDir, { recursive: true });
  const aBytes = Buffer.from("ALPHA_KEPT_WHOLE\n"), bBytes = Buffer.from("BETA_KEPT_WHOLE\n");
  fs.writeFileSync(path.join(catDir, "alpha.ec"), aBytes);
  fs.writeFileSync(path.join(catDir, "beta.ec"), bBytes);
  const syncA = T.get().storeSyncing;
  if (syncA) { syncA.merge(); const c = syncA.channel(); if (c) { c.kick(); await c.idle(); } }
  const heldA = T.signinState().held;
  T.signinOutNow();
  seatAnother(T, w, heldA);
  const treeBefore = storeTree(UD);
  failing = true;
  const ans = await startOf(T, UD);
  failing = false;
  const root = path.join(UD, "Previous account"), dirs = fs.existsSync(root) ? fs.readdirSync(root) : [];
  const f = ans && typeof ans.folder === "string" ? ans.folder : "";
  const read = p => (p && fs.existsSync(p) ? fs.readFileSync(p) : null);
  const alphaAside = read(f && path.join(f, "alpha.ec")), alphaHome = read(path.join(catDir, "alpha.ec")), betaHome = read(path.join(catDir, "beta.ec"));
  return { kept: ans.ok === false && ans.kept === true, under: !!f && path.dirname(f) === root && fs.existsSync(f), dirs: dirs.length,
    treeBefore: treeBefore !== "", storeHome: storeTree(UD) === treeBefore ? "whole" : storeTree(UD) === "" ? "none" : "changed",
    storeAside: f && treeBefore && storeTree(f) === treeBefore ? "whole" : "no",
    alphaAside: alphaAside ? alphaAside.equals(aBytes) : null, alphaHome: alphaHome ? alphaHome.equals(aBytes) : null, betaHome: betaHome ? betaHome.equals(bBytes) : null,
    logged: !!f && r.shell.said.some(l => l.indexOf(f) >= 0),
    line: T.storeView().line };
}
/* (x6k) The catalog's move back failing, then the store folder's, then none: nothing the person had is deleted. */
async function answerStartKeptScene(src) {
  const cat = await keptOf(src, "alpha.ec"), store = await keptOf(src, "store"), none = await keptOf(src, "");
  const ok = cat.kept && cat.under && cat.dirs === 1 && cat.alphaAside === true && cat.alphaHome === null && cat.betaHome === true && cat.treeBefore && cat.storeHome === "whole"
      && cat.logged && cat.line === "ask"
    && store.kept && store.under && store.dirs === 1 && store.treeBefore && store.storeAside === "whole" && store.storeHome === "none" && store.alphaHome === true && store.betaHome === true
      && store.alphaAside === null && store.logged && store.line === "ask"
    && !none.kept && none.dirs === 0 && none.treeBefore && none.storeHome === "whole" && none.alphaHome === true && none.betaHome === true && none.line === "ask";
  return { ok, detail: brief({ cat, store, none }) };
}
/* ---- (sa) WHAT WAS SET ASIDE COMES BACK to its own account when it is seated here again ---- */
const asidesOf = UD => { try { return fs.readdirSync(path.join(UD, "Previous account")).filter(n => !/^desk-.*\.json$/.test(n)).sort(); } catch { return []; } };
const keysOf = UD => (JSON.parse(deskText(UD) || "{}").keys || {});
const cardsOf = UD => { try { return (JSON.parse(keysOf(UD).ePack).custom || []).map(c => c.id).sort().join(); } catch { return ""; } };
const packText = (...ids) => JSON.stringify({ custom: ids.map(id => ({ id, t: "Card " + id })) });
const ecText = (id, words) => JSON.stringify({ kind: "etiuda-catalog", format: 2, id, note: words }) + "\n";
const readIf = f => { try { return fs.readFileSync(f, "utf8"); } catch { return null; } };
const idleOf = async T => { const s = T.get().storeSyncing, c = s && s.channel(); if (c) { c.kick(); await c.idle(); } };
const roundOf = async T => { const s = T.get().storeSyncing; if (s) s.merge(); await idleOf(T); if (s) s.merge(); };
const tick = () => new Promise(a => setTimeout(a, 25));
/* Account `x` ({held, file}) seated after the one here signs out, its first look run. */
async function seatOf(T, w, x, UD) {
  T.signinOutNow();
  T.signinState().held = x.held; w.file = x.file;
  const ans = await startOf(T, UD);
  await idleOf(T);
  return ans;
}
const anotherHeld = heldA => Object.assign({}, heldA, { sub: sealedOf("sub-of-another-person"), refresh: sealedOf("rt-of-another-person") });

/* (sa1) A's work, some of it never sent (the relay unreached), goes aside for B. A back, the relay still unreached, finds all of it and the
   folder gone; the relay back, A's other computer's later edits stand over A's older unsent ones, which are kept as a version, and what
   A never sent reaches it. B and A in turn after that lose nothing, mix nothing and leave one folder. */
async function cameBackScene(src) {
  const r = await renewScene(src), T = r.shell.T, w = r.world, UD = r.shell.UD, dir = T.storeSyncFolder();
  fs.mkdirSync(dir, { recursive: true });
  const put = (d, n, words) => fs.writeFileSync(path.join(d, n + ".ec"), ecText(n, words));
  put(dir, "alpha", "first");
  T.patchDesk(JSON.stringify({ ePack: packText("a1"), eTheme: "dark", eAgent: "Alice" }));
  await roundOf(T);
  const two = boot(src, { world: w, held: true, lab: labOf() }), T2 = two.T;
  T2.branchIdentity(true);
  await T2.signinRenewNow();
  if (T2.get().storeFlight) await T2.get().storeFlight;
  const dir2 = T2.storeSyncFolder();
  fs.mkdirSync(dir2, { recursive: true });
  await T.storeTurn(); await roundOf(T); await roundOf(T2); await roundOf(T2);
  const control = readIf(path.join(dir2, "alpha.ec")) === ecText("alpha", "first");
  /* Unsent: edits made with the relay unreached, none merged. */
  w.relayDown = true;
  await tick();
  const cat = JSON.stringify({ kind: "etiuda-catalog", format: 2, id: "a-loaded", cards: [] }), kept = JSON.stringify({ own: { id: "own" } }), floor = "a".repeat(64);
  put(dir, "alpha", "A's older edit"); put(dir, "unsent", "never sent");
  T.patchDesk(JSON.stringify({ ePack: packText("a1", "a2"), eTheme: "light", eCatalog: cat, eKeptCatalogs: kept }));
  T.get().catalogRevs["a-floor"] = { [floor]: 7 };
  T.persistDeskEnvelope();
  const A = { held: T.signinState().held, file: w.file }, B = { held: anotherHeld(A.held), file: null };
  w.relayDown = false;
  const b1 = await seatOf(T, w, B, UD);
  B.file = w.file;
  const bClean = !cardsOf(UD) && fs.readdirSync(dir).filter(n => /\.ec$/.test(n)).length === 0 && T.catalogRevSlot("a-floor", floor) === 0;
  put(dir, "bob", "B's"); T.patchDesk(JSON.stringify({ ePack: packText("b1") }));
  await roundOf(T);
  /* Meanwhile A's other computer changes the same two. */
  await tick();
  put(dir2, "alpha", "the later edit"); T2.patchDesk(JSON.stringify({ eTheme: "auto" }));
  await roundOf(T2);
  w.relayDown = true;
  await seatOf(T, w, A, UD);
  const found = { line: T.storeView().line, alpha: readIf(path.join(dir, "alpha.ec")) === ecText("alpha", "A's older edit"), unsent: readIf(path.join(dir, "unsent.ec")) === ecText("unsent", "never sent"),
    cards: cardsOf(UD), theme: keysOf(UD).eTheme, agent: keysOf(UD).eAgent, loaded: keysOf(UD).eCatalog === cat, kept: keysOf(UD).eKeptCatalogs === kept, floor: T.catalogRevSlot("a-floor", floor),
    bobHere: fs.existsSync(path.join(dir, "bob.ec")), folders: asidesOf(UD).length };
  w.relayDown = false;
  await T.storeTurn(); for (let i = 0; i < 3; i++) { await roundOf(T); await roundOf(T2); }
  const keptDir = path.join(UD, "store", "kept");
  const merged = { here: readIf(path.join(dir, "alpha.ec")) === ecText("alpha", "the later edit"), there: readIf(path.join(dir2, "alpha.ec")) === ecText("alpha", "the later edit"),
    olderKept: fs.existsSync(keptDir) && fs.readdirSync(keptDir).some(n => readIf(path.join(keptDir, n)).indexOf("A's older edit") >= 0), theme: keysOf(UD).eTheme,
    unsentThere: readIf(path.join(dir2, "unsent.ec")) === ecText("unsent", "never sent"), cardsThere: cardsOf(two.UD), bobThere: fs.existsSync(path.join(dir2, "bob.ec")) };
  const rounds = [];
  for (let i = 0; i < 2; i++) {
    await seatOf(T, w, B, UD);
    rounds.push("B:" + cardsOf(UD) + ":" + fs.readdirSync(dir).filter(n => /\.ec$/.test(n)).join() + ":" + asidesOf(UD).length);
    await seatOf(T, w, A, UD);
    rounds.push("A:" + cardsOf(UD) + ":" + fs.readdirSync(dir).filter(n => /\.ec$/.test(n)).sort().join() + ":" + asidesOf(UD).length);
  }
  for (const x of [T, T2]) { const s = x.get().storeSyncing; if (s) s.stop(); }
  const ok = control && b1.ok && bClean && found.alpha && found.unsent && found.cards === "a1,a2" && found.theme === "light" && found.agent === "Alice" && found.loaded && found.kept && found.floor === 7
    && !found.bobHere && found.folders === 1 && merged.here && merged.there && merged.olderKept && merged.theme === "auto" && merged.unsentThere && merged.cardsThere === "a1,a2" && !merged.bobThere
    && rounds.join(" ") === "B:b1:bob.ec:1 A:a1,a2:alpha.ec,unsent.ec:1 B:b1:bob.ec:1 A:a1,a2:alpha.ec,unsent.ec:1";
  return { ok, detail: brief({ control, bClean, found, merged, rounds }) };
}

/* (sa2) FOLDERS MADE BEFORE THEIR OWNER WAS KEPT: one whose copy of store.json names A alone comes back; one naming two accounts, one naming
   none, one whose owner.json does not read and one of another account's stay byte for byte. An older one of A's beside it gives what the desk
   lacks, its differing catalog staying in it, and what A removes after that does not come back. */
async function olderFoldersScene(src) {
  const r = await renewScene(src), T = r.shell.T, w = r.world, UD = r.shell.UD, dir = T.storeSyncFolder(), root = path.join(UD, "Previous account");
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "alpha.ec"), ecText("alpha", "A's latest"));
  T.patchDesk(JSON.stringify({ ePack: packText("a1") }));
  await T.storeSetNow("here");
  const A = { held: T.signinState().held, file: w.file }, B = { held: anotherHeld(A.held), file: null }, whoA = whoOf(A.held.provider, SUB), whoB = whoOf(A.held.provider, "sub-of-another-person");
  const b = await seatOf(T, w, B, UD);
  if (b.folder) fs.rmSync(path.join(b.folder, "owner.json"), { force: true });
  const older = (name, store, o) => {
    const d = path.join(root, name);
    fs.mkdirSync(d, { recursive: true });
    fs.writeFileSync(path.join(d, "desk.json"), JSON.stringify({ kind: "etiuda-desk", schema: 1, keys: { ePack: packText("a1", "old1") } }));
    if (store) fs.writeFileSync(path.join(d, "store.json"), JSON.stringify(Object.assign({ format: 1, keys: "", said: "" }, store)));
    fs.writeFileSync(path.join(d, "old.ec"), ecText("old", name)); fs.writeFileSync(path.join(d, "alpha.ec"), ecText("alpha", "an older one"));
    if (o) fs.writeFileSync(path.join(d, "owner.json"), o);
    return d;
  };
  const mine = older("2026-01-02 10.00", { who: whoA, last: whoA, off: true });
  const left = [older("2026-01-03 10.00", { who: whoA, last: whoB, ask: whoB }), older("2026-01-04 10.00", null), older("2026-01-05 10.00", { who: whoA }, "{\"format\":"), older("2026-01-06 10.00", { who: "c".repeat(32) })];
  const treeOf = d => filesUnder(d).sort().map(p => path.relative(d, p) + "=" + readIf(p)).join("|"), before = left.map(treeOf);
  await seatOf(T, w, A, UD);
  const first = { cards: cardsOf(UD), alpha: readIf(path.join(dir, "alpha.ec")) === ecText("alpha", "A's latest"), old: readIf(path.join(dir, "old.ec")) === ecText("old", "2026-01-02 10.00"),
    newestGone: !!b.folder && !fs.existsSync(b.folder), olderStays: readIf(path.join(mine, "alpha.ec")) === ecText("alpha", "an older one"), others: left.every((d, i) => treeOf(d) === before[i]) };
  for (const n of ["old.ec", "alpha.ec"]) fs.unlinkSync(path.join(dir, n));
  T.patchDesk(JSON.stringify({ ePack: packText("a1") }));
  await T.storeTurn();
  await seatOf(T, w, B, UD);
  await seatOf(T, w, A, UD);
  const again = { cards: cardsOf(UD), files: fs.readdirSync(dir).filter(n => /\.ec$/.test(n)).join() };
  const ok = b.ok && first.cards === "a1,old1" && first.alpha && first.old && first.newestGone && first.olderStays && first.others && again.cards === "a1" && again.files === "";
  return { ok, detail: brief({ first, again }) };
}

/* (sa3) A STOP OR A FAILURE AT EVERY STEP of A's content going aside and B's coming back, the file system's nth write refused alone
   ("fail", the desk running on) or with all after it ("stop", the desk started again): whichever account comes next, each in turn finds all
   of its own, its sync switch as it left it, nothing of the other's, and no set-aside folder of its own left. */
async function everyStepScene(src, shared) {
  const at = fs.mkdtempSync(path.join(WORK, "ud-"));
  if (shared) fs.writeFileSync(path.join(at, "desk.json"), JSON.stringify({ kind: "etiuda-desk", schema: 1, keys: { eCatalogFolder: path.join(at, "OneDrive", "cats") } }));
  const r = await renewScene(src, { boot: { ud: at } }), T = r.shell.T, w = r.world, UD = r.shell.UD;
  const dirOf = (ud, x) => !shared ? path.join(ud, "Etiuda", "catalogs") : x === "aa" ? path.join(ud, "OneDrive", "cats") : path.join(ud, "catalogs"), floor = "a".repeat(64);
  const fill = (x, theme) => {
    fs.mkdirSync(dirOf(UD, x), { recursive: true });
    for (const n of ["one", "two"]) fs.writeFileSync(path.join(dirOf(UD, x), x + "-" + n + ".ec"), ecText(x + "-" + n, x));
    T.patchDesk(JSON.stringify({ ePack: packText(x + "1"), eTheme: theme, eCatalog: ecText(x, "loaded") }));
    T.get().catalogRevs[x + "-floor"] = { [floor]: 3 };
    T.persistDeskEnvelope();
  };
  fill("aa", "dark");
  await roundOf(T);
  await T.storeSetNow("here");
  const rtA = JSON.parse(w.file).rt;
  const A = { held: T.signinState().held, file: w.file, x: "aa", theme: "dark", off: true }, B = { held: anotherHeld(A.held), file: null, x: "bb", theme: "light", off: true };
  await seatOf(T, w, B, UD);
  B.file = w.file;
  const rtB = JSON.parse(w.file).rt;
  fill("bb", "light");
  await roundOf(T);
  await T.storeSetNow("here");
  await seatOf(T, w, A, UD);
  if (T.get().storeSyncTimer) clearTimeout(T.get().storeSyncTimer);
  const rtOf = ud => { try { return JSON.parse(fs.readFileSync(path.join(ud, "store", "sync.json"), "utf8")).rt; } catch { return "none"; } };
  const wrong = (ud, x, shell) => {
    const k = keysOf(ud), doc = JSON.parse(deskText(ud) || "{}"), st = storeJson(ud) || {}, ecs = y => { try { return fs.readdirSync(dirOf(ud, y)).filter(n => /\.ec$/.test(n)).sort().join(); } catch { return ""; } }, files = ecs(x.x), out = [];
    if (shared && (ecs("aa") !== "aa-one.ec,aa-two.ec" || (x === A && ecs("bb")))) out.push("the folder others reach " + ecs("aa") + ", B's own " + ecs("bb"));
    if (path.resolve(shell.catalogFolder()) !== dirOf(ud, x.x)) out.push("reads " + path.relative(ud, shell.catalogFolder()));
    if (files !== x.x + "-one.ec," + x.x + "-two.ec") out.push("files " + files);
    if (cardsOf(ud) !== x.x + "1") out.push("cards " + cardsOf(ud));
    if (k.eTheme !== x.theme || k.eCatalog !== ecText(x.x, "loaded")) out.push("keys");
    if (Object.keys(doc.catalogRevs || {}).join() !== x.x + "-floor") out.push("floors " + Object.keys(doc.catalogRevs || {}));
    if (rtOf(ud) !== (x === A ? rtA : rtB)) out.push("sync state " + (rtOf(ud) === "none" ? "none" : "another's"));
    if (st.off !== true || shell.storeHeld()) out.push("store.json off " + st.off + " held " + shell.storeHeld());
    /* None of its own is left in a set-aside folder, nor an empty copy of it: one a stop left before anything went into it holds nothing. */
    const own = asidesOf(ud).map(d => path.join(ud, "Previous account", d)).filter(d => fs.readdirSync(d).some(f => !/^owner\.json/.test(f)) && (readIf(path.join(d, "owner.json")) || "").indexOf(whoOf(x.held.provider, x === A ? SUB : "sub-of-another-person")) >= 0);
    if (own.length) out.push("own folders " + own.length);
    return out.join("; ");
  };
  const ready = wrong(UD, A, T), bad = [];
  const OPS = ["renameSync", "copyFileSync", "writeFileSync", "unlinkSync", "mkdirSync", "rmdirSync", "rmSync"];
  let steps = 0;
  const run = async (mode, n, order) => {
    const ud = path.join(WORK, "step-" + (shared ? "s-" : "") + mode + "-" + n + "-" + order[0].x);
    fs.cpSync(UD, ud, { recursive: true });
    /* The folders kept by their whole paths are the copy's. */
    if (shared) for (const f of filesUnder(ud).filter(p => /[\\/](desk|store)\.json$/.test(p))) fs.writeFileSync(f, readIf(f).split(JSON.stringify(UD).slice(1, -1)).join(JSON.stringify(ud).slice(1, -1)));
    let at = 0, armed = false;
    const fsWrap = real => new Proxy(real, { get(target, prop) {
      const v = target[prop];
      if (typeof v !== "function") return v;
      if (OPS.indexOf(prop) < 0) return v.bind(target);
      return (...args) => {
        if (armed && ++at >= n && (mode === "stop" || at === n)) throw Object.assign(new Error("no space left"), { code: "ENOSPC" });
        return v.apply(target, args);
      };
    } });
    let s = boot(src, { ud, world: w, lab: labOf(), fsWrap });
    s.T.branchIdentity(true);
    s.T.signinState().held = B.held; w.file = B.file;
    s.T.storeState();
    armed = true;
    await s.T.storeTurn().catch(() => {});
    armed = false;
    /* The desk is let go only once all of B's is back: a merge before that would read what still waits as removed. */
    const whoB = whoOf(B.held.provider, "sub-of-another-person"), marks = asidesOf(ud).map(d => readIf(path.join(ud, "Previous account", d, "owner.json")) || "");
    if (mode === "fail" && !s.T.storeHeld() && marks.some(m => m.indexOf(whoB) >= 0 && m.indexOf("\"back\":true") < 0)) bad.push("fail " + n + ": let go before all of B's was back");
    if (mode === "stop") { s = boot(src, { ud, world: w, lab: labOf() }); s.T.branchIdentity(true); }
    for (const x of order) {
      s.T.signinState().held = x.held; w.file = x.file;
      await s.T.storeTurn();
      const what = wrong(ud, x, s.T);
      if (what) bad.push(mode + " " + n + " then " + order.map(y => y.x).join() + ", " + x.x + ": " + what);
    }
    fs.rmSync(ud, { recursive: true, force: true });
    return at;
  };
  /* Each step with the two accounts in one order, the other at the next step; ended early once it has failed. */
  for (const mode of shared ? ["stop"] : ["stop", "fail"]) for (let n = 1; n < 200 && bad.length < 3; n++) {
    const at = await run(mode, n, (mode === "stop") === (n % 2 === 1) ? [B, A] : [A, B]);
    if (at < n) break; /* the write refused was past the last one */
    if (mode === "stop") steps = n;
  }
  const ok = !ready && steps > 20 && bad.length === 0;
  return { ok, detail: brief({ ready, steps, bad: bad.length, first: bad.slice(0, 4) }) };
}

/* (sa4) A CATALOG FOLDER OTHERS REACH IS LEFT AS IT IS AND IS NOT SHOWN TO B (how: "cloud" by its path, "mapped" a letter whose real place is
   a network share, "default" the default folder in such a place, chosen by nobody): its catalogs stay for everyone; the desk reads a folder
   of B's own instead, with nothing of A's in the Library, the recents or as the catalog last taken, and B's sync works there; A back finds
   the folder, its list and its sync, and B back its own. */
async function leftFolderScene(src) {
  const run = async how => {
    const ud = fs.mkdtempSync(path.join(WORK, "ud-")), dir = how === "default" ? path.join(ud, "Etiuda", "catalogs") : path.join(ud, how === "cloud" ? "OneDrive" : "Mapped", "cats"), own = path.join(ud, "catalogs");
    fs.mkdirSync(dir, { recursive: true });
    if (how !== "default") fs.writeFileSync(path.join(ud, "desk.json"), JSON.stringify({ kind: "etiuda-desk", schema: 1, keys: { eCatalogFolder: dir } }));
    const share = p => (String(p).startsWith(dir) ? "\\\\server\\share" + String(p).slice(dir.length) : String(p)), real = Object.assign(share, { native: share });
    const fsWrap = how === "cloud" ? null : fsReal => new Proxy(fsReal, { get(t, k) { if (k === "realpathSync") return real; const v = t[k]; return typeof v === "function" ? v.bind(t) : v; } });
    const r = await renewScene(src, { boot: Object.assign({ ud }, fsWrap ? { fsWrap } : {}) }), T = r.shell.T, w = r.world, alpha = ecText("alpha", "everyone's"), bobs = ecText("bob", "B's own");
    fs.writeFileSync(path.join(dir, "alpha.ec"), alpha);
    const taken = { eCatalog: alpha, eCatalogOk: "alpha's mark", eCatalogFile: "alpha.ec", eCatalogFrom: "alpha.ec" };
    T.patchDesk(JSON.stringify(taken));
    T.recordRecentCatalog(path.join(dir, "alpha.ec"));
    await roundOf(T);
    const A = { held: T.signinState().held, file: w.file }, B = { held: anotherHeld(A.held), file: null };
    /* B's own store, holding a catalog B made on another computer. */
    w.file = null;
    const two = boot(src, { world: w, held: true, store: { off: true }, lab: labOf() }), T2 = two.T;
    T2.branchIdentity(true);
    await T2.signinRenewNow();
    if (T2.get().storeFlight) await T2.get().storeFlight;
    seatAnother(T2, w, T2.signinState().held);
    await T2.storeTurn();
    fs.mkdirSync(T2.storeSyncFolder(), { recursive: true });
    fs.writeFileSync(path.join(T2.storeSyncFolder(), "bob.ec"), bobs);
    await roundOf(T2);
    B.file = w.file;
    const led = () => Object.keys((T.get().storeSyncing ? T.get().storeSyncing.state() : { ledger: {} }).ledger).filter(i => i.startsWith("f:")).sort().join();
    const now = () => ({ there: fs.readdirSync(dir).filter(n => /\.ec$/.test(n)).sort().join(), lists: T.listingRows().filter(x => !x.builtIn).map(x => x.name).sort().join(), reads: path.relative(ud, T.catalogFolder()), shipped: T.listingRows().some(x => x.builtIn),
      recents: T.get().recentCatalogs.map(f => path.basename(f)).join(), kept: (JSON.parse(deskText(ud)).recentCatalogs || []).length, taken: Object.keys(taken).filter(k => k in keysOf(ud)).length, ledger: led() });
    const b = await seatOf(T, w, B, ud);
    T.patchDesk(JSON.stringify({ ePack: packText("b1") }));
    await T2.storeTurn();
    for (let i = 0; i < 3; i++) { await roundOf(T); await roundOf(T2); }
    const forB = Object.assign(now(), { started: b.ok, alpha: readIf(path.join(dir, "alpha.ec")) === alpha, aside: !!b.folder && fs.existsSync(path.join(b.folder, "alpha.ec")),
      reachedBs: fs.existsSync(path.join(T2.storeSyncFolder(), "alpha.ec")), editSynced: cardsOf(two.UD) });
    fs.writeFileSync(path.join(dir, "later.ec"), ecText("later", "put there by anyone"));
    /* The name of the file B opened its own catalog from goes aside with B, and A's comes back. */
    T.patchDesk(JSON.stringify({ eCatalogFrom: "bob.ec" }));
    await seatOf(T, w, A, ud);
    await roundOf(T);
    const forA = Object.assign(now(), { from: keysOf(ud).eCatalogFrom || "" });
    await seatOf(T, w, B, ud);
    await roundOf(T);
    const bAgain = Object.assign(now(), { cards: cardsOf(ud), folders: asidesOf(ud).length });
    /* The default folder is named by nothing again at the next start. */
    await seatOf(T, w, A, ud);
    T.ensureCatalogFolder();
    const setting = keysOf(ud).eCatalogFolder || "";
    for (const x of [T, T2]) { const s = x.get().storeSyncing; if (s) s.stop(); }
    const bs = x => x.lists === "bob.ec" && x.shipped && x.reads === path.relative(ud, own) && x.ledger === "f:bob.ec" && x.recents === "" && x.kept === 0 && x.taken === 0;
    const ok = forB.started && forB.there === "alpha.ec" && forB.alpha && !forB.aside && !forB.reachedBs && forB.editSynced === "b1" && bs(forB)
      && forA.there === "alpha.ec,later.ec" && forA.lists === "alpha.ec,later.ec" && forA.reads === path.relative(ud, dir) && forA.ledger === "f:alpha.ec,f:later.ec" && forA.recents === "alpha.ec" && forA.kept === 1 && forA.taken === 4 && forA.from === "alpha.ec"
      && bs(bAgain) && bAgain.cards === "b1" && bAgain.there === "alpha.ec,later.ec" && bAgain.folders === 1 && setting === (how === "default" ? "" : dir);
    return { ok, forB, forA, bAgain, setting: !!setting };
  };
  const out = {};
  for (const how of ["cloud", "mapped", "default"]) out[how] = await run(how);
  return { ok: Object.values(out).every(x => x.ok), detail: brief(out) };
}

/* (sa10) A TEAM'S CATALOGS SHOW TO BOTH: while the desk works through a relay team, its mirror is the catalog folder whoever is seated, moved and
   turned from by nobody, though A's own folder is one others reach; the team gone, B's Library holds nothing of that folder, and A's does. */
async function teamForBothScene(src) {
  const at = "function relayWorks() {\n", led = src.split(at).length === 2 ? src.replace(at, at + "  if (__test.relay) return __test.relay;\n") : null;
  if (!led) return { ok: false, detail: "relayWorks is not in shell/main.js once" };
  const ud = fs.mkdtempSync(path.join(WORK, "ud-")), dir = path.join(ud, "OneDrive", "cats"), rt = "r".repeat(32), mirror = path.join(ud, "relay", rt);
  for (const d of [dir, mirror]) fs.mkdirSync(d, { recursive: true });
  fs.writeFileSync(path.join(ud, "desk.json"), JSON.stringify({ kind: "etiuda-desk", schema: 1, keys: { eCatalogFolder: dir } }));
  const r = await renewScene(led, { boot: { ud } }), T = r.shell.T, w = r.world, lists = () => T.listingRows().filter(x => !x.builtIn).map(x => x.name).sort().join();
  fs.writeFileSync(path.join(dir, "alpha.ec"), ecText("alpha", "A's")); fs.writeFileSync(path.join(mirror, "team.ec"), ecText("team", "the team's"));
  const both = () => { T.setRelay({ team: "t".repeat(32), rt, url: "", joining: false }); const team = lists(); T.setRelay(null); const alone = lists(); T.setRelay({ team: "t".repeat(32), rt, url: "", joining: false }); return team + "/" + alone; };
  const A = { held: T.signinState().held, file: w.file }, B = { held: anotherHeld(A.held), file: null };
  const first = both();
  const b = await seatOf(T, w, B, ud);
  B.file = w.file;
  const forB = both();
  await seatOf(T, w, A, ud);
  const back = both();
  T.setRelay(null);
  if (T.get().storeSyncing) T.get().storeSyncing.stop();
  const ok = b.ok && first === "team.ec/alpha.ec" && forB === "team.ec/" && back === "team.ec/alpha.ec" && readIf(path.join(mirror, "team.ec")) === ecText("team", "the team's");
  return { ok, detail: brief({ first, forB, back }) };
}

/* (sa12) A DESK STOPPED BEFORE IT TURNED, or one an earlier version left reading the folder it held apart: B's next look turns it to B's own. */
async function turnAgainScene(src) {
  const ud = fs.mkdtempSync(path.join(WORK, "ud-")), dir = path.join(ud, "OneDrive", "cats"), alpha = ecText("alpha", "A's");
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(ud, "desk.json"), JSON.stringify({ kind: "etiuda-desk", schema: 1, keys: { eCatalogFolder: dir } }));
  const r = await renewScene(src, { boot: { ud } }), w = r.world, B = { held: anotherHeld(r.shell.T.signinState().held), file: null };
  let T = r.shell.T;
  fs.writeFileSync(path.join(dir, "alpha.ec"), alpha);
  await seatOf(T, w, B, ud);
  if (T.get().storeSyncing) T.get().storeSyncing.stop();
  const d = JSON.parse(deskText(ud)), st = storeJson(ud);
  d.keys.eCatalogFolder = dir; st.apart = dir;
  fs.writeFileSync(path.join(ud, "desk.json"), JSON.stringify(d)); fs.writeFileSync(path.join(ud, "store.json"), JSON.stringify(st));
  T = boot(src, { ud, world: w, lab: labOf() }).T;
  T.branchIdentity(true);
  T.signinState().held = B.held;
  const before = T.catalogFolder() === dir;
  await T.storeTurn(); await roundOf(T);
  if (T.get().storeSyncing) T.get().storeSyncing.stop();
  const got = { before, reads: path.relative(ud, T.catalogFolder()), lists: T.listingRows().filter(x => !x.builtIn).length, alpha: readIf(path.join(dir, "alpha.ec")) === alpha, apart: (storeJson(ud) || {}).apart || "" };
  return { ok: before && got.reads === "catalogs" && got.lists === 0 && got.alpha && !got.apart, detail: brief(got) };
}

/* (sa8), (sa9) A FOLDER iCLOUD DRIVE OR BOX SYNCS is left as it is: moved out, its catalogs would leave the person's other computers. */
async function syncedPlaceScene(src, ...at) {
  const ud = fs.mkdtempSync(path.join(WORK, "ud-")), dir = path.join(ud, ...at), alpha = ecText("alpha", "A's");
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(ud, "desk.json"), JSON.stringify({ kind: "etiuda-desk", schema: 1, keys: { eCatalogFolder: dir } }));
  const r = await renewScene(src, { boot: { ud } }), T = r.shell.T, w = r.world;
  fs.writeFileSync(path.join(dir, "alpha.ec"), alpha);
  await roundOf(T);
  const b = await seatOf(T, w, { held: anotherHeld(T.signinState().held), file: null }, ud);
  if (T.get().storeSyncing) T.get().storeSyncing.stop();
  const got = { started: b.ok, there: readIf(path.join(dir, "alpha.ec")) === alpha, aside: !!b.folder && fs.existsSync(path.join(b.folder, "alpha.ec")) };
  return { ok: got.started && got.there && !got.aside, detail: brief(got) };
}

/* (sa5) THE FOLDER EACH CHOSE IS EACH ONE'S: B chose a folder others reach while A was away: A back reads A's own folder, its catalogs back in it
   and the other untouched, and B back reads the one B chose. A back while A's folder does not answer finds the rest, its catalogs waiting in the
   set-aside folder, read as removed by no merge; once the folder answers they are back and the set-aside folder is gone. */
async function waitingFilesScene(src) {
  const r = await renewScene(src), w = r.world, UD = r.shell.UD, own = r.shell.T.storeSyncFolder(), shared = path.join(UD, "Dropbox", "cats"), alpha = ecText("alpha", "A's");
  let T = r.shell.T;
  fs.mkdirSync(own, { recursive: true }); fs.mkdirSync(shared, { recursive: true });
  fs.writeFileSync(path.join(own, "alpha.ec"), alpha); fs.writeFileSync(path.join(shared, "team.ec"), ecText("team", "everyone's"));
  T.patchDesk(JSON.stringify({ ePack: packText("a1") }));
  await roundOf(T);
  const A = { held: T.signinState().held, file: w.file }, B = { held: anotherHeld(A.held), file: null };
  await seatOf(T, w, B, UD);
  B.file = w.file;
  T.get().storeSyncing.stop();
  const d = JSON.parse(deskText(UD)); d.keys.eCatalogFolder = shared;
  fs.writeFileSync(path.join(UD, "desk.json"), JSON.stringify(d));
  T = boot(src, { ud: UD, world: w, lab: labOf() }).T;
  T.branchIdentity(true);
  await seatOf(T, w, A, UD); await roundOf(T);
  const back = { reads: T.catalogFolder() === own, alpha: readIf(path.join(own, "alpha.ec")) === alpha, shared: fs.readdirSync(shared).join() };
  await seatOf(T, w, B, UD);
  const forB = { reads: T.catalogFolder() === shared, shared: fs.readdirSync(shared).join(), own: fs.readdirSync(own).join() };
  T.setDown(own);
  await seatOf(T, w, A, UD);
  const waits = asidesOf(UD).filter(n => fs.existsSync(path.join(UD, "Previous account", n, "alpha.ec")));
  const away = { cards: cardsOf(UD), waits: waits.length, alpha: fs.existsSync(path.join(own, "alpha.ec")) };
  T.setDown("");
  T.storeSyncLocal();
  const heldBack = (T.get().storeSyncHeld || []).indexOf("f:alpha.ec") >= 0;
  await T.storeTurn(); await roundOf(T);
  const led = T.get().storeSyncing ? T.get().storeSyncing.state().ledger["f:alpha.ec"] : null;
  const home = { alpha: readIf(path.join(own, "alpha.ec")) === alpha, stands: !!led && led.h !== null, gone: waits.every(n => !fs.existsSync(path.join(UD, "Previous account", n))) };
  if (T.get().storeSyncing) T.get().storeSyncing.stop();
  const ok = back.reads && back.alpha && back.shared === "team.ec" && forB.reads && forB.shared === "team.ec" && forB.own === "" && away.cards === "a1" && away.waits === 1 && !away.alpha && heldBack && home.alpha && home.stands && home.gone;
  return { ok, detail: brief({ back, forB, away, heldBack, home }) };
}

/* (sa6) THE REPLY NAME: the one filled from B's sign-in over A's desk stays B's and is never A's on A's return; one B typed is B's again when
   B is back, and leaves A's to be filled from A's own sign-in. */
async function replyNameScene(src) {
  const r = await renewScene(src), T = r.shell.T, w = r.world, UD = r.shell.UD;
  const filled = n => ({ eAgent: n, eAgentAuto: JSON.stringify({ name: n, form: "whole" }), eAccountName: n + " Example" });
  T.patchDesk(JSON.stringify(filled("Alice")));
  const A = { held: T.signinState().held, file: w.file }, B = { held: anotherHeld(A.held), file: null };
  const signIn = async (x, n) => {
    T.signinOutNow();
    T.signinState().held = x.held; w.file = x.file;
    const k = keysOf(UD);
    /* As the sign-in fills it (signinNameTake): the account's name always, the reply name only where none was typed. */
    T.patchDesk(JSON.stringify(k.eAgentAuto === "typed" ? { eAccountName: n + " Example" } : filled(n)));
    await startOf(T, UD);
    return keysOf(UD);
  };
  const b1 = await signIn(B, "Bob");
  B.file = w.file;
  const bob = b1.eAgent;
  T.patchDesk(JSON.stringify({ eAgent: "Bobby", eAgentAuto: "typed" }));
  const a = await signIn(A, "Alice"), b2 = await signIn(B, "Bob"), a2 = await signIn(A, "Alice");
  const got = { bob, a: a.eAgent || "", aMark: a.eAgentAuto || "", b: b2.eAgent, bMark: b2.eAgentAuto, a2: a2.eAgent || "" };
  const ok = bob === "Bob" && got.a === "" && got.aMark === "" && got.b === "Bobby" && got.bMark === "typed" && got.a2 === "";
  return { ok, detail: brief(got) };
}

/* (sa7) A COMPUTER THE ORGANISATION MANAGES AND SHARES, pooled, policy keeping sync off: each person in turn finds their own and nothing of the
   other's, nothing reaches the relay, the service's store or the folder, and the row says what it said. */
async function sharedComputerScene(src) {
  const r = await renewScene(src, { boot: { store: { off: true } } }), T = r.shell.T, w = r.world, UD = r.shell.UD, dir = T.storeSyncFolder();
  T.setPolicyText(regText(SHARED_VALUES));
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "alpha.ec"), ecText("alpha", "A's"));
  T.patchDesk(JSON.stringify({ ePack: packText("a1") }));
  const A = { held: T.signinState().held, file: null }, B = { held: anotherHeld(A.held), file: null }, from = w.relay.length + w.keys.length;
  const b = await seatOf(T, w, B, UD);
  const forB = { ok: b.ok, cards: cardsOf(UD), files: fs.readdirSync(dir).join(), line: T.storeView().line };
  T.patchDesk(JSON.stringify({ ePack: packText("b1") }));
  await seatOf(T, w, A, UD);
  const forA = { cards: cardsOf(UD), files: fs.readdirSync(dir).join(), line: T.storeView().line };
  const calls = w.relay.length + w.keys.length - from;
  const ok = forB.ok && forB.cards === "" && forB.files === "" && forB.line === "org-off" && forA.cards === "a1" && forA.files === "alpha.ec" && forA.line === "org-off" && calls === 0 && asidesOf(UD).length === 1;
  return { ok, detail: brief({ forB, forA, calls, folders: asidesOf(UD).length }) };
}

/* The page's own event, and the folders of one run's data: every file under it with its bytes, for a desk nothing may change. */
const PAGE_EVENT = { senderFrame: { parent: null, url: "file:///desk/engine/etiuda.html" } };
const bytesUnder = UD => filesUnder(UD).sort().map(f => path.relative(UD, f) + ":" + crypto.createHash("sha256").update(fs.readFileSync(f)).digest("hex").slice(0, 12)).join("\n");
/* The next start over the same data folder, then `x` signed in on it anew, as the service answers a desk with a new key. */
async function startedFor(src, w, UD, x) {
  const s = boot(src, { ud: UD, world: w, lab: labOf() }), T = s.T;
  const fresh = { cards: cardsOf(UD), lists: T.listingRows().filter(r => !r.builtIn).map(r => r.name).join(), who: T.storeState().who || "", marker: fs.existsSync(path.join(UD, "reset-pending.json")) };
  T.branchIdentity(true);
  T.signinState().held = Object.assign({}, x.held, { cert: null }); w.file = x.file;
  await T.signinRenewNow();
  if (T.get().storeFlight) await T.get().storeFlight;
  await idleOf(T);
  return { T, shell: s, fresh };
}
/* Reset as its question presses it: what waits is sent, and what still does is taken as read. */
const pressReset = async sh => sh.ipc.handle["etiuda:desk-reset"](PAGE_EVENT, (await sh.ipc.handle["etiuda:reset-send"](PAGE_EVENT)).waits !== "");
/* (rs1) A'S WORK SET ASIDE AND B'S RESET, the sign-in gone from the desk while Reset waits on the service and its first pass stopped by a file
   another program holds: A's folder, one naming nobody, one whose mark does not read and A's kept versions stay; B's own earlier folder and
   versions go. The desk starts new and shows none of it; A signing in has all of it back, and what A never sent reaches A's other computer. */
async function resetKeepsScene(src) {
  const r = await renewScene(src), T = r.shell.T, w = r.world, UD = r.shell.UD, dir = T.storeSyncFolder(), root = path.join(UD, "Previous account"), hist = path.join(UD, "catalog-history");
  fs.mkdirSync(dir, { recursive: true });
  const put = (d, n, words) => { fs.mkdirSync(d, { recursive: true }); fs.writeFileSync(path.join(d, n + ".ec"), ecText(n, words)); };
  put(dir, "alpha", "first");
  T.patchDesk(JSON.stringify({ ePack: packText("a1") }));
  await roundOf(T);
  const two = boot(src, { world: w, held: true, lab: labOf() }), T2 = two.T;
  T2.branchIdentity(true);
  await T2.signinRenewNow();
  if (T2.get().storeFlight) await T2.get().storeFlight;
  await T.storeTurn(); await roundOf(T); await roundOf(T2); await roundOf(T2);
  w.relayDown = true;
  await tick();
  const loaded = JSON.stringify({ kind: "etiuda-catalog", format: 2, id: "a-loaded", cards: [] });
  put(dir, "alpha", "A's unsent edit"); put(dir, "unsent", "never sent");
  T.patchDesk(JSON.stringify({ ePack: packText("a1", "a2"), eCatalog: loaded }));
  const A = { held: T.signinState().held, file: w.file }, B = { held: anotherHeld(A.held), file: null }, whoA = whoOf(A.held.provider, SUB), whoB = whoOf(A.held.provider, "sub-of-another-person");
  w.relayDown = false;
  await seatOf(T, w, B, UD);
  const aSet = asidesOf(UD)[0];
  put(dir, "bob", "B's"); T.patchDesk(JSON.stringify({ ePack: packText("b1") }));
  const set = (name, owner) => { put(path.join(root, name), "kept", name); if (owner !== null) fs.writeFileSync(path.join(root, name, "owner.json"), owner); };
  set("2020-01-02 10.00", JSON.stringify({ format: 1, kind: "etiuda-set-aside", who: whoB, at: 1577959200000, kept: true, back: true }));
  set("2020-01-03 10.00", null); set("2020-01-04 10.00", "{not read");
  for (const who of [whoA, whoB]) { fs.mkdirSync(path.join(hist, who), { recursive: true }); fs.writeFileSync(path.join(hist, who, "index.json"), "{\"versions\":\"" + who.slice(0, 4) + "\"}"); }
  w.onSignout = () => { T.signinState().held = null; };
  const ans = await pressReset(r.shell);
  w.onSignout = null;
  for (const x of [T]) { const s = x.get().storeSyncing; if (s) s.stop(); }
  clearTimeout(T.get().storeSyncTimer);
  /* The first pass, stopped at store.json; B's sign-in is gone by then. */
  const held = path.join(UD, "store.json"), fsWrap = real => new Proxy(real, { get(t, k) {
    if (k === "unlinkSync") return p => { if (path.resolve(String(p)) === held) throw Object.assign(new Error("EPERM"), { code: "EPERM", path: String(p) }); return t.unlinkSync(p); };
    const v = t[k]; return typeof v === "function" ? v.bind(t) : v; } });
  const stopped = boot(src, { ud: UD, world: w, lab: labOf(), fsWrap });
  const half = { left: fs.existsSync(held), signin: fs.existsSync(path.join(UD, "signin.json")), marker: fs.existsSync(path.join(UD, "reset-pending.json")), aThere: fs.existsSync(path.join(root, aSet, "unsent.ec")) };
  const again = stopped.ipc.handle["etiuda:reset-retry"](PAGE_EVENT);
  const n = await startedFor(src, w, UD, A), N = n.T, nDir = N.storeSyncFolder();
  const sets = asidesOf(UD), kept = { a: sets.indexOf(aSet) >= 0, b: sets.indexOf("2020-01-02 10.00") >= 0, none: readIf(path.join(root, "2020-01-03 10.00", "kept.ec")) !== null, unread: readIf(path.join(root, "2020-01-04 10.00", "owner.json")) === "{not read",
    histA: fs.existsSync(path.join(hist, whoA, "index.json")), histB: fs.existsSync(path.join(hist, whoB)) };
  const found = { alpha: readIf(path.join(nDir, "alpha.ec")) === ecText("alpha", "A's unsent edit"), unsent: readIf(path.join(nDir, "unsent.ec")) === ecText("unsent", "never sent"),
    lists: N.listingRows().filter(x => !x.builtIn).map(x => x.name).sort().join(), cards: cardsOf(UD), loaded: keysOf(UD).eCatalog === loaded, line: N.storeView().line, desk: N.branchIdentity(false).id !== r.me.id };
  await T2.storeTurn(); for (let i = 0; i < 3; i++) { await roundOf(N); await roundOf(T2); }
  const there = { unsent: readIf(path.join(T2.storeSyncFolder(), "unsent.ec")) === ecText("unsent", "never sent"), cards: cardsOf(two.UD), bob: fs.existsSync(path.join(T2.storeSyncFolder(), "bob.ec")) };
  for (const x of [N, T2]) { const s = x.get().storeSyncing; if (s) s.stop(); }
  const ok = !!ans && ans.ok === true && half.left && !half.signin && half.marker && half.aThere && !!again && again.ok === true && n.fresh.cards === "" && n.fresh.lists === "" && n.fresh.who === "" && !n.fresh.marker
    && !kept.a && !kept.b && kept.none && kept.unread && kept.histA && !kept.histB && found.alpha && found.unsent && found.lists === "alpha.ec,unsent.ec" && found.cards === "a1,a2" && found.loaded && found.line === "on" && found.desk
    && there.unsent && there.cards === "a1,a2" && !there.bob;
  return { ok, detail: brief({ ans, half, fresh: n.fresh, kept, found, there }) };
}

/* (rs8) ANOTHER'S WORK STILL IN PLACE, its set-aside failing: B's Reset tries it once more, refuses and stages nothing, A's work as it was;
   the set-aside working again, the Reset puts it aside first and keeps it. */
async function resetOthersScene(src) {
  let fail = false;
  const fsWrap = real => new Proxy(real, { get(t, k) {
    if (k === "renameSync") return (a, b) => { if (fail && /alpha\.ec$/i.test(String(a))) throw new Error("disk full"); return t.renameSync(a, b); };
    const v = t[k];
    return typeof v === "function" ? v.bind(t) : v;
  } });
  const r = await renewScene(src, { boot: { fsWrap } }), T = r.shell.T, w = r.world, UD = r.shell.UD, dir = T.storeSyncFolder(), alpha = ecText("alpha", "A's");
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "alpha.ec"), alpha);
  T.patchDesk(JSON.stringify({ ePack: packText("a1") }));
  await roundOf(T);
  fail = true;
  await seatOf(T, w, { held: anotherHeld(T.signinState().held), file: null }, UD);
  const marker = () => fs.existsSync(path.join(UD, "reset-pending.json"));
  const no = await pressReset(r.shell), same = readIf(path.join(dir, "alpha.ec")) === alpha && cardsOf(UD) === "a1" && !marker() && !!T.signinState().held;
  fail = false;
  let went = await pressReset(r.shell);
  if (went.reason === "unsent") went = await pressReset(r.shell);
  const s = T.get().storeSyncing; if (s) s.stop();
  clearTimeout(T.get().storeSyncTimer);
  const kept = filesUnder(path.join(UD, "Previous account")).some(f => path.basename(f) === "alpha.ec" && readIf(f) === alpha);
  return { ok: no.ok === false && no.reason === "others" && same && went.ok === true && marker() && kept, detail: brief({ no, same, went, kept }) };
}

/* (rs9) B'S RESET UNFINISHED, the desk's own file held by another program, and A signed in since: Try again takes nothing of A's. */
async function resetRetryScene(src) {
  const r = await renewScene(src), T = r.shell.T, w = r.world, UD = r.shell.UD, dir = T.storeSyncFolder(), desk = path.join(UD, "desk.json"), alpha = ecText("alpha", "A's");
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "alpha.ec"), alpha);
  T.patchDesk(JSON.stringify({ ePack: packText("a1") }));
  await roundOf(T);
  const A = { held: T.signinState().held, file: w.file };
  await seatOf(T, w, { held: anotherHeld(A.held), file: null }, UD);
  T.patchDesk(JSON.stringify({ ePack: packText("b1") }));
  const ans = await pressReset(r.shell), s = T.get().storeSyncing;
  if (s) s.stop();
  clearTimeout(T.get().storeSyncTimer);
  const fsWrap = real => new Proxy(real, { get(t, k) {
    if (k === "unlinkSync") return p => { if (path.resolve(String(p)) === desk) throw Object.assign(new Error("EPERM"), { code: "EPERM", path: String(p) }); return t.unlinkSync(p); };
    const v = t[k];
    return typeof v === "function" ? v.bind(t) : v;
  } });
  boot(src, { ud: UD, world: w, lab: labOf(), fsWrap });
  const half = fs.existsSync(desk) && fs.existsSync(path.join(UD, "reset-pending.json"));
  const n = await startedFor(src, w, UD, A), has = () => cardsOf(UD) + "/" + (readIf(path.join(dir, "alpha.ec")) === alpha), before = has();
  const again = n.shell.ipc.handle["etiuda:reset-retry"](PAGE_EVENT), y = n.T.get().storeSyncing;
  if (y) y.stop();
  clearTimeout(n.T.get().storeSyncTimer);
  boot(src, { ud: UD, world: w, lab: labOf() });
  const after = has(), marker = fs.existsSync(path.join(UD, "reset-pending.json"));
  return { ok: ans.ok === true && half && before === "a1/true" && after === "a1/true" && !marker, detail: brief({ ans: ans.ok, half, before, again: again && again.ok, after, marker }) };
}

/* (rs2) SIGNED OUT, NOBODY IS RESETTING: the shell refuses, stages nothing and leaves every byte as it was, the sets included. */
async function resetSignedOutScene(src) {
  const r = await renewScene(src), T = r.shell.T, w = r.world, UD = r.shell.UD, dir = T.storeSyncFolder();
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "alpha.ec"), ecText("alpha", "A's"));
  T.patchDesk(JSON.stringify({ ePack: packText("a1") }));
  const A = { held: T.signinState().held, file: w.file }, B = { held: anotherHeld(A.held), file: null };
  await seatOf(T, w, B, UD);
  T.patchDesk(JSON.stringify({ ePack: packText("b1") }));
  await T.signinOutNow();
  await tick();
  clearTimeout(T.get().storeSyncTimer);
  const was = bytesUnder(UD), ans = await r.shell.ipc.handle["etiuda:desk-reset"](PAGE_EVENT), now = bytesUnder(UD);
  const s = T.get().storeSyncing; if (s) s.stop();
  const ok = !!ans && ans.ok === false && ans.reason === "signed-out" && was === now && cardsOf(UD) === "b1" && asidesOf(UD).length === 1;
  return { ok, detail: brief({ ans, same: was === now, cards: cardsOf(UD), sets: asidesOf(UD).length }) };
}

/* (rs3) A DEFAULT FOLDER HOLDING ANOTHER ACCOUNT'S CATALOGS, which the desk has not yet turned from, is not B's to empty: B's Reset leaves it. */
async function resetApartScene(src) {
  const docs = fs.mkdtempSync(path.join(WORK, "docs-")), r = await renewScene(src, { boot: { docs } }), T = r.shell.T, w = r.world, UD = r.shell.UD, dir = T.storeSyncFolder();
  const A = { held: T.signinState().held, file: w.file };
  await seatOf(T, w, { held: anotherHeld(A.held), file: null }, UD);
  const run = async apart => {
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, "alpha.ec"), ecText("alpha", "A's"));
    T.storeState().apart = apart ? path.resolve(dir) : "";
    return pressReset(r.shell);
  };
  const ans = await run(true);
  const s = T.get().storeSyncing; if (s) s.stop();
  clearTimeout(T.get().storeSyncTimer);
  boot(src, { ud: UD, docs, world: w, lab: labOf() });
  const out = { done: !fs.existsSync(path.join(UD, "reset-pending.json")) && !fs.existsSync(path.join(UD, "signin.json")), alpha: readIf(path.join(dir, "alpha.ec")) === ecText("alpha", "A's") };
  /* THE CONTROL, the folder this account's own: the same Reset empties it. */
  T.signinState().held = anotherHeld(A.held);
  await run(false);
  boot(src, { ud: UD, docs, world: w, lab: labOf() });
  const control = !fs.existsSync(path.join(dir, "alpha.ec"));
  return { ok: !!ans && ans.ok === true && out.done && out.alpha && control, detail: brief({ ans, out, control }) };
}

/* (rs5) THE SYNCED COPY OUTLASTS THE RESET: on the person's only computer, and where another has not yet taken the last of it, the computer
   stays on the relay's list, so the person signing in on the new desk has it all back and the other computer takes what it lacked; where the
   other holds everything, the computer leaves the list as it goes. */
async function resetCopyScene(src) {
  const run = async how => {
    const r = await renewScene(src), T = r.shell.T, w = r.world, UD = r.shell.UD, dir = T.storeSyncFolder();
    fs.mkdirSync(dir, { recursive: true });
    let two = null;
    const other = async () => { await two.storeTurn(); await roundOf(two); await roundOf(two); };
    if (how !== "alone") {
      two = boot(src, { world: w, held: true, lab: labOf() }).T;
      two.branchIdentity(true);
      await two.signinRenewNow();
      if (two.get().storeFlight) await two.get().storeFlight;
      await T.storeTurn();
    }
    fs.writeFileSync(path.join(dir, "alpha.ec"), ecText("alpha", "synced"));
    T.patchDesk(JSON.stringify({ ePack: packText("a1") }));
    await roundOf(T);
    if (how === "held") { await other(); await roundOf(T); }
    const A = { held: T.signinState().held, file: w.file }, from = w.relayAt.length;
    const ans = await r.shell.ipc.handle["etiuda:desk-reset"](PAGE_EVENT, true);
    const left = w.relayAt.slice(from).filter(x => /\/leave$/.test(x)).length;
    for (const s of [T.get().storeSyncing]) if (s) s.stop();
    clearTimeout(T.get().storeSyncTimer);
    const n = await startedFor(src, w, UD, A);
    for (let i = 0; i < 3; i++) { await roundOf(n.T); if (two) await other(); }
    const out = { went: !!ans && ans.ok === true, fresh: n.fresh.cards === "" && n.fresh.lists === "", left, cards: cardsOf(UD), alpha: readIf(path.join(n.T.storeSyncFolder(), "alpha.ec")) === ecText("alpha", "synced"),
      other: !two || readIf(path.join(two.storeSyncFolder(), "alpha.ec")) === ecText("alpha", "synced"), line: n.T.storeView().line };
    for (const x of [n.T, two]) { const s = x && x.get().storeSyncing; if (s) s.stop(); }
    out.ok = out.went && out.fresh && out.cards === "a1" && out.alpha && out.other && out.line === "on" && left === (how === "held" ? 1 : 0);
    return out;
  };
  const out = { alone: await run("alone"), late: await run("late"), held: await run("held") };
  return { ok: Object.values(out).every(x => x.ok), detail: brief(out) };
}

/* (rs6) SYNC OFF ON THE ONLY COMPUTER keeps its place on the relay's list: on again here it is the same one place, and a new computer, or this
   one after a Reset, finds the work. Where another computer holds everything, this one leaves the list as it turns off. */
async function offCopyScene(src) {
  const run = async how => {
    const r = await renewScene(src), T = r.shell.T, w = r.world, UD = r.shell.UD, dir = T.storeSyncFolder(), rt = JSON.parse(w.file).rt, all = [T];
    const look = async X => { await X.signinRenewNow(); if (X.get().storeFlight) await X.get().storeFlight; for (let i = 0; i < 3; i++) await roundOf(X); };
    const another = () => { const n = boot(src, { world: w, held: true, lab: labOf() }).T; n.branchIdentity(true); all.push(n); return n; };
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, "alpha.ec"), ecText("alpha", "synced"));
    T.patchDesk(JSON.stringify({ ePack: packText("a1") }));
    let two = null;
    if (how === "held") { two = another(); await look(two); await T.storeTurn(); }
    await roundOf(T);
    if (how === "held") { await two.storeTurn(); await roundOf(two); await roundOf(two); await roundOf(T); }
    const A = { held: T.signinState().held }, listed = enrolled(w, rt), off = await T.storeSetNow("here"), kept = enrolled(w, rt);
    const out = { off: off.line, owed: !!T.storeState().leave, listed, kept };
    let at = null;
    if (how === "again") {
      T.patchDesk(JSON.stringify({ ePack: packText("a1", "later") }));
      await T.storeSetNow("on");
      if (T.get().storeFlight) await T.get().storeFlight;
      await roundOf(T); await roundOf(T);
      out.again = T.storeView().line + " " + enrolled(w, rt);
    }
    if (how === "reset") {
      out.went = (await pressReset(r.shell)).ok === true;
      A.file = w.file;
      const n = await startedFor(src, w, UD, A);
      all.push(n.T); at = n.T;
      for (let i = 0; i < 3; i++) await roundOf(at);
      out.fresh = n.fresh.cards === "";
    } else if (how !== "held") { at = another(); await look(at); }
    if (at) { out.cards = JSON.stringify(at.storeSyncLocal()); out.alpha = readIf(path.join(at.storeSyncFolder(), "alpha.ec")) === ecText("alpha", "synced"); }
    for (const x of all) { const s = x.get().storeSyncing; if (s) s.stop(); clearTimeout(x.get().storeSyncTimer); }
    const cards = out.cards || "";
    out.cards = ["a1", "later"].filter(c => cards.indexOf(c) >= 0).join();
    out.ok = out.off === "off" && !out.owed && kept === (how === "held" ? 1 : listed) && listed === (how === "held" ? 2 : 1)
      && (!at || (out.alpha && out.cards === (how === "again" ? "a1,later" : "a1"))) && (how !== "again" || out.again === "on 1") && (how !== "reset" || (out.went && out.fresh));
    return out;
  };
  const out = {};
  for (const how of ["new", "again", "reset", "held"]) out[how] = await run(how);
  return { ok: Object.values(out).every(x => x.ok), detail: brief(out) };
}
/* (rs10) A COMPUTER THAT LEFT THE LIST AND CAME BACK sends its whole place again, the relay having let its files go with it: the other
   computer turned off after that, a new one finds the cards and the catalog, with nothing changed in between. */
async function comeBackScene(src) {
  const r = await renewScene(src), T = r.shell.T, w = r.world, rt = JSON.parse(w.file).rt, all = [T];
  const on = async X => { if (X.get().storeFlight) await X.get().storeFlight; for (let i = 0; i < 3; i++) await roundOf(X); };
  const another = async () => { const X = boot(src, { world: w, held: true, lab: labOf() }).T; all.push(X); X.branchIdentity(true); await X.signinRenewNow(); await on(X); return X; };
  fs.mkdirSync(T.storeSyncFolder(), { recursive: true });
  fs.writeFileSync(path.join(T.storeSyncFolder(), "alpha.ec"), ecText("alpha", "synced"));
  T.patchDesk(JSON.stringify({ ePack: packText("a1") }));
  await roundOf(T);
  const two = await another();
  await T.storeTurn(); await roundOf(T);
  await T.storeSetNow("here");
  const left = enrolled(w, rt);
  await T.storeSetNow("on"); await on(T);
  const back = enrolled(w, rt);
  await two.storeTurn(); await on(two);
  await two.storeSetNow("here");
  const alone = enrolled(w, rt), three = await another();
  const has = { cards: JSON.stringify(three.storeSyncLocal()).indexOf("a1") >= 0, alpha: readIf(path.join(three.storeSyncFolder(), "alpha.ec")) === ecText("alpha", "synced") };
  for (const x of all) { const s = x.get().storeSyncing; if (s) s.stop(); clearTimeout(x.get().storeSyncTimer); }
  return { ok: left === 1 && back === 2 && alone === 1 && has.cards && has.alpha, detail: brief({ left, back, alone, has }) };
}

/* (wl1) ONLY A COMPUTER THAT HAS SAID THE RELAY HOLDS ITS WHOLE PLACE IS COUNTED ON: A resets while B, put back on the list ("back") or just added
   ("new"), holds everything and has not said so: A stays on the list with its files served, nothing lost. B having said it, A's next Reset leaves.
   "held": B put back with a catalog its sync file names and its place lacks, which it does not say until the catalog is there. "moved": the list moving
   at each leave, the Reset stops with nothing removed, no sign-out sent and the sync on again, and goes on once it stands. "unstaged": a Reset
   that cannot be written down leaves the desk as it was, its sync on again at once and its place sent. */
async function wholeScene(src) {
  const run = async how => {
    const r = await renewScene(src), T = r.shell.T, w = r.world, rt = JSON.parse(w.file).rt, rows = w.R.stores.get(rt), all = [T];
    const settled = async X => { if (X.get().storeFlight) await X.get().storeFlight; for (let i = 0; i < 3; i++) await roundOf(X); };
    const look = async X => { await X.storeTurn(); await settled(X); };
    fs.mkdirSync(T.storeSyncFolder(), { recursive: true });
    fs.writeFileSync(path.join(T.storeSyncFolder(), "alpha.ec"), ecText("alpha", "synced"));
    T.patchDesk(JSON.stringify({ ePack: packText("a1") }));
    await look(T);
    if (how === "new") w.wholeDown = true;
    const deskB = boot(src, { world: w, held: true, lab: labOf() }), B = deskB.T, idB = B.branchIdentity(true).id, marked = () => (rows.get("dev:" + idB) || {}).back === true;
    all.push(B);
    await B.signinRenewNow(); await settled(B);
    await look(T); await look(B); await look(T);
    const alphaB = path.join(B.storeSyncFolder(), "alpha.ec"), alphaText = readIf(alphaB);
    if (how === "back" || how === "held") {
      await B.storeSetNow("here");
      w.wholeDown = how === "back";
      if (how === "held") {
        fs.writeFileSync(alphaB, String(alphaText).slice(0, -20));
        const c = path.join(deskB.UD, "store", "mirror", rt, "desks", idB, "c");
        for (const n of fs.readdirSync(c)) fs.unlinkSync(path.join(c, n));
      }
      await B.storeSetNow("on"); await settled(B);
    }
    await look(T);
    const out = { marked: marked() }, idA = T.branchIdentity(false).id, files = () => rows.list("blob:").filter(([, m]) => m && m.writer === idA && !m.del).length;
    if (how === "moved") w.onLeave = () => rows.put("listrev", rows.get("listrev") + 1);
    const marker = path.join(r.shell.UD, "reset-pending.json"), there = () => !!fs.statSync(marker, { throwIfNoEntry: false }) && fs.statSync(marker).isFile();
    if (how === "unstaged") fs.mkdirSync(path.join(marker, "x"), { recursive: true });
    const outs = () => (w.signouts || []).length, was = outs(), first = await pressReset(r.shell);
    out.first = { ok: first.ok, reason: first.reason, listed: enrolled(w, rt), files: files() > 0, staged: there(), sent: outs() - was };
    if (T.get().storeFlight) await T.get().storeFlight;
    out.first.on = !!T.get().storeSyncing && T.get().storeSyncing.running();
    if (how === "unstaged" && out.first.on) { for (let i = 0; i < 3; i++) await roundOf(T); out.first.back = enrolled(w, rt) === 2 && files() > 0 && !(rows.get("dev:" + idA) || {}).back; }
    if (how === "unstaged") { fs.rmdirSync(path.join(marker, "x")); fs.rmdirSync(marker); }
    w.wholeDown = false; w.onLeave = null;
    if (how === "held") fs.writeFileSync(alphaB, alphaText);
    await look(B); await look(T);
    out.said = !marked();
    out.then = { ok: (await pressReset(r.shell)).ok, listed: enrolled(w, rt) };
    for (const x of all) { const s = x.get().storeSyncing; if (s) s.stop(); clearTimeout(x.get().storeSyncTimer); }
    const f = out.first;
    out.ok = out.said && out.then.ok === true && out.then.listed === 1 && (how === "unstaged" ? f.ok === false && !f.staged && f.on && f.back === true : f.listed === 2 && f.files)
      && (how === "unstaged" || (how === "moved" ? f.ok === false && f.reason === "list-moved" && !f.staged && f.sent === 0 && f.on : f.ok === true && out.marked));
    return out;
  };
  const out = {};
  for (const how of ["back", "new", "held", "moved", "unstaged"]) out[how] = await run(how);
  return { ok: Object.values(out).every(x => x.ok), detail: brief(out) };
}

/* (rs7) A PLACE THAT CANNOT BE READ IS NOT TAKEN AS HELD ELSEWHERE: another computer holding everything, this one's own place missing, or its
   sync state lost with it, keeps it on the list; so does a catalog the other names without holding its bytes. */
async function offUnreadScene(src) {
  const run = async how => {
    const r = await renewScene(src), T = r.shell.T, w = r.world, rt = JSON.parse(w.file).rt, two = boot(src, { world: w, held: true, lab: labOf() }).T;
    two.branchIdentity(true);
    await two.signinRenewNow();
    if (two.get().storeFlight) await two.get().storeFlight;
    await T.storeTurn();
    fs.mkdirSync(T.storeSyncFolder(), { recursive: true });
    fs.writeFileSync(path.join(T.storeSyncFolder(), "alpha.ec"), ecText("alpha", "synced"));
    T.patchDesk(JSON.stringify({ ePack: packText("a1") }));
    await roundOf(T); await two.storeTurn(); await roundOf(two); await roundOf(two); await roundOf(T);
    const own = path.join(r.shell.UD, "store", "mirror", rt, "desks", T.branchIdentity(false).id, "sync.json"), was = fs.existsSync(own);
    if (how === "missing" || how === "state") fs.unlinkSync(own);
    if (how === "named") fs.rmSync(path.join(path.dirname(path.dirname(own)), two.branchIdentity(false).id, "c"), { recursive: true });
    if (how === "state") T.get().storeSyncing.state().rt = "";
    await T.storeSetNow("here");
    const kept = enrolled(w, rt);
    for (const x of [T, two]) { const s = x.get().storeSyncing; if (s) s.stop(); clearTimeout(x.get().storeSyncTimer); }
    return { was, kept, ok: was && kept === (how === "whole" ? 1 : 2) };
  };
  const out = { whole: await run("whole"), named: await run("named"), missing: await run("missing"), state: await run("state") };
  return { ok: Object.values(out).every(x => x.ok), detail: brief(out) };
}

/* (rs4) WHAT HAS NOT REACHED THE SYNCED COPY: the relay reached, the first Confirm sends it and the Reset goes on, the edit on the other computer;
   unreached, or refusing it, it is "some"; a folder that does not answer, or a team's mirror in place of the person's catalogs, "unknown". In each
   the shell removes nothing until the person has read it, and then goes on though it finds the other. Sync off, nothing is sent or held. */
async function resetUnsentScene(src) {
  const at = "function relayWorks() {\n", led = src.split(at).length === 2 ? src.replace(at, at + "  if (__test.relay) return __test.relay;\n") : null;
  if (!led) return { ok: false, detail: "relayWorks is not in shell/main.js once" };
  const marker = UD => fs.existsSync(path.join(UD, "reset-pending.json")), took = [];
  const desk = async o => {
    const r = await renewScene(led, o), T = r.shell.T, dir = T.storeSyncFolder(), ask = (ch, ...a) => r.shell.ipc.handle[ch](PAGE_EVENT, ...a);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, "alpha.ec"), ecText("alpha", "first"));
    T.patchDesk(JSON.stringify({ ePack: packText("a1") }));
    await roundOf(T);
    return { T, w: r.world, UD: r.shell.UD, dir, send: async () => { const t0 = Date.now(), a = await ask("etiuda:reset-send"); took.push(Date.now() - t0); return a.waits; }, reset: read => ask("etiuda:desk-reset", read) };
  };
  const stop = x => { const s = x.T.get().storeSyncing; if (s) s.stop(); clearTimeout(x.T.get().storeSyncTimer); };
  const out = {};
  /* Nothing waits: nothing is asked of the person. */
  let x = await desk();
  out.none = { waits: await x.send(), went: (await x.reset()).ok === true && marker(x.UD) };
  stop(x);
  /* An edit waits and the relay is there. */
  x = await desk();
  const two = boot(led, { world: x.w, held: true, lab: labOf() }), T2 = two.T;
  T2.branchIdentity(true);
  await T2.signinRenewNow();
  if (T2.get().storeFlight) await T2.get().storeFlight;
  x.T.patchDesk(JSON.stringify({ ePack: packText("a1", "late") }));
  fs.writeFileSync(path.join(x.dir, "late.ec"), ecText("late", "just now"));
  const before = await x.reset();
  out.sent = { first: before.ok === false && before.reason === "unsent" && !marker(x.UD), waits: await x.send(), went: (await x.reset()).ok === true };
  stop(x);
  await T2.storeTurn(); for (let i = 0; i < 3; i++) await roundOf(T2);
  out.sent.there = cardsOf(two.UD) === "a1,late" && readIf(path.join(T2.storeSyncFolder(), "late.ec")) === ecText("late", "just now");
  stop({ T: T2 });
  /* Each case that holds: one Confirm removes nothing, read or not said alike; after the shell has said it, the next goes on. */
  const holds = async (name, want, o, change, then) => {
    const y = await desk(o);
    await change(y);
    const was = bytesUnder(y.UD + path.sep + "Etiuda"), unsaid = await y.reset(true), waits = await y.send(), first = await y.reset(), same = !marker(y.UD) && bytesUnder(y.UD + path.sep + "Etiuda") === was;
    if (then) await then(y);
    const again = then ? await y.send() : waits, second = await y.reset(true);
    out[name] = { waits, held: unsaid.reason === "unsent" && first.ok === false && first.waits === want && same, again, went: second.ok === true && marker(y.UD) };
    out[name].ok = waits === want && out[name].held && out[name].went;
    y.T.setRelay(null); y.T.setDown("");
    stop(y);
  };
  const edit = y => y.T.patchDesk(JSON.stringify({ ePack: packText("a1", "a2") }));
  await holds("offline", "some", null, async y => { y.w.relayDown = true; edit(y); }, async y => y.T.setDown(y.dir));
  await holds("removal", "some", null, async y => { y.w.relayDown = true; fs.unlinkSync(path.join(y.dir, "alpha.ec")); });
  await holds("refused", "some", { limits: { teamMax: 64 * 1024 } }, async y => y.T.patchDesk(JSON.stringify({ eAgent: "a".repeat(160 * 1024) })));
  await holds("unread", "some", null, async y => fs.writeFileSync(path.join(y.dir, "half.ec"), "{\"kind\":"));
  await holds("shut", "unknown", null, async y => y.T.setDown(y.dir), async y => { y.T.setDown(""); y.w.relayDown = true; edit(y); });
  await holds("team", "unknown", null, async y => y.T.setRelay({ team: "t".repeat(32), rt: "r".repeat(32), url: "", joining: false }));
  /* Off: what the question says stands from the start, and nothing is sent or held. */
  x = await desk();
  const kind = () => { const v = x.T.storeView(); return v.ledgered !== true ? "" : v.on === true ? "on" : "off"; }, kinds = [kind()];
  await x.T.storeSetNow("here"); kinds.push(kind());
  edit(x);
  out.off = { waits: await x.send(), went: (await x.reset()).ok === true };
  stop(x);
  /* The copy deleted, here or from another computer once this one looks, or sync never on: no copy is promised. */
  x = await desk(); await x.T.storeSetNow("everywhere"); kinds.push(kind()); stop(x);
  x = await desk(); x.w.file = JSON.stringify(Object.assign(JSON.parse(x.w.file), {})); await x.T.storeSetNow("here"); await x.T.storeSetNow("on"); if (x.T.get().storeFlight) await x.T.get().storeFlight; kinds.push(kind()); stop(x);
  const never = boot(led, { world: worldOf(), held: true, store: { off: true }, lab: labOf() });
  never.T.branchIdentity(true); await never.T.signinRenewNow(); x = { T: never.T }; kinds.push(kind());
  out.kinds = kinds.join();
  const ok = out.none.waits === "" && out.none.went && out.sent.first && out.sent.waits === "" && out.sent.went && out.sent.there && ["offline", "removal", "refused", "unread", "shut", "team"].every(k => out[k].ok)
    && out.off.waits === "" && out.off.went && out.kinds === "on,off,,on," && took.every(t => t < 7000);
  return { ok, detail: brief(Object.assign(out, { slowest: Math.max(...took) })) };
}

/* (so1) A PRESS OF SIGN OUT sends what has not synced before it signs out, and goes on whatever comes of it: a relay that never answers
   holds it for its bound alone, and with no network, or nothing to send, it waits for nothing. A second press meanwhile signs out once. */
async function signoutSendsScene(src) {
  const desk = async () => {
    const r = await renewScene(src), T = r.shell.T;
    T.patchDesk(JSON.stringify({ ePack: packText("a1") }));
    await roundOf(T);
    const press = now => r.shell.ipc.handle["etiuda:signin-out"](PAGE_EVENT, now);
    /* What the press answers, and, where it asks first, the Sign out of its question. */
    const out = async () => {
      const t0 = Date.now(), said = await press(), ms = Date.now() - t0, asked = (said && said.unsent) || null;
      if (asked) await press(true);
      return { ms: ms, asked: asked, held: !!T.signinState().held };
    };
    return { T, w: r.world, UD: r.shell.UD, press, out };
  };
  const stop = x => { const s = x.T.get().storeSyncing; if (s) s.stop(); clearTimeout(x.T.get().storeSyncTimer); };
  const edit = x => x.T.patchDesk(JSON.stringify({ ePack: packText("a1", "late") }));
  const res = {};
  /* The relay is there: the edit reaches the person's other computer, and two presses are one sign-out. */
  let x = await desk();
  const two = boot(src, { world: x.w, held: true, lab: labOf() }), T2 = two.T;
  T2.branchIdentity(true);
  await T2.signinRenewNow();
  if (T2.get().storeFlight) await T2.get().storeFlight;
  edit(x);
  const was = (x.w.signouts || []).length;
  await Promise.all([x.press(), x.press()]);
  await tick();
  res.sent = { held: !!x.T.signinState().held, outs: (x.w.signouts || []).length - was };
  await T2.storeTurn(); for (let i = 0; i < 3; i++) await roundOf(T2);
  res.sent.there = cardsOf(two.UD) === "a1,late";
  stop(x); stop({ T: T2 });
  x = await desk();
  res.nothing = await x.out();
  stop(x);
  x = await desk();
  x.w.offline = true; edit(x);
  res.offline = Object.assign(await x.out(), { here: cardsOf(x.UD) === "a1,late" });
  stop(x);
  x = await desk();
  const answers = x.w.fetch;
  x.w.fetch = (u, init) => (String(u).indexOf("/relay/") >= 0 ? new Promise(() => {}) : answers(u, init)); edit(x);
  res.silent = Object.assign(await x.out(), { here: cardsOf(x.UD) === "a1,late" });
  stop(x);
  const ok = !res.sent.held && res.sent.outs === 1 && res.sent.there && !res.nothing.held && res.nothing.ms < 2000 && !res.nothing.asked
    && !res.offline.held && res.offline.ms < 2000 && !!res.offline.asked && res.offline.here
    && !res.silent.held && res.silent.ms >= 4000 && res.silent.ms < 9000 && !!res.silent.asked && res.silent.here;
  return { ok, detail: brief(res) };
}

/* (so2) QUITTING WHILE A SIGN-OUT STILL SENDS finishes it at once, so the next start is signed out. */
async function signoutQuitScene(src) {
  const r = await renewScene(src), T = r.shell.T, w = r.world, UD = r.shell.UD;
  T.patchDesk(JSON.stringify({ ePack: packText("a1") }));
  await roundOf(T);
  const answers = w.fetch;
  w.fetch = (u, init) => (String(u).indexOf("/relay/") >= 0 ? new Promise(() => {}) : answers(u, init));
  T.patchDesk(JSON.stringify({ ePack: packText("a1", "late") }));
  const t0 = Date.now(), pressed = r.shell.ipc.handle["etiuda:signin-out"](PAGE_EVENT);
  await tick();
  const during = !!T.signinState().held;
  for (const fn of r.shell.appOn["before-quit"] || []) fn({ preventDefault() {} });
  const atQuit = !!T.signinState().held, next = boot(src, { ud: UD, world: w, lab: labOf() }).T;
  const after = !!next.signinState().held;
  await pressed;
  const ms = Date.now() - t0, s = T.get().storeSyncing;
  if (s) s.stop();
  return { ok: during && !atQuit && !after && ms < 3000, detail: brief({ during, atQuit, after, ms }) };
}

/* (so3) WHAT THE LAST SEND DID NOT GET OUT stays for the account: another is seated meanwhile, and the account's next sign-in here sends it. */
async function signoutKeepsScene(src) {
  const r = await renewScene(src), T = r.shell.T, w = r.world, UD = r.shell.UD;
  T.patchDesk(JSON.stringify({ ePack: packText("a1") }));
  await roundOf(T);
  const two = boot(src, { world: w, held: true, lab: labOf() }), T2 = two.T;
  T2.branchIdentity(true);
  await T2.signinRenewNow();
  if (T2.get().storeFlight) await T2.get().storeFlight;
  await T2.storeTurn(); await roundOf(T2);
  const A = { held: T.signinState().held, file: w.file }, B = { held: anotherHeld(A.held), file: null };
  w.relayDown = true;
  T.patchDesk(JSON.stringify({ ePack: packText("a1", "late") }));
  await r.shell.ipc.handle["etiuda:signin-out"](PAGE_EVENT);
  await r.shell.ipc.handle["etiuda:signin-out"](PAGE_EVENT, true);
  const out = !T.signinState().held;
  w.relayDown = false;
  await seatOf(T, w, B, UD);
  await roundOf(T2);
  const meanwhile = cardsOf(two.UD);
  /* The second account's own press has nothing of the first's to count. */
  const said = await r.shell.ipc.handle["etiuda:signin-out"](PAGE_EVENT), other = (said && said.unsent) || null;
  await seatOf(T, w, A, UD);
  await roundOf(T); await T2.storeTurn(); for (let i = 0; i < 3; i++) await roundOf(T2);
  const res = { out, meanwhile, other, here: cardsOf(UD), there: cardsOf(two.UD) };
  for (const x of [T, T2]) { const s = x.get().storeSyncing; if (s) s.stop(); }
  return { ok: out && meanwhile === "a1" && !other && res.here === "a1,late" && res.there === "a1,late", detail: brief(res) };
}

/* (so4) A SIGN OUT WHOSE SEND FAILED ASKS FIRST, counting the changes that wait; a quit meanwhile leaves the account signed in,
   and once they are sent the question's Sign out, or a new press, asks nothing more. */
async function signoutAsksScene(src) {
  const r = await renewScene(src), T = r.shell.T, w = r.world, UD = r.shell.UD;
  T.patchDesk(JSON.stringify({ ePack: packText("a1"), eTheme: "dark" }));
  await roundOf(T);
  const press = now => r.shell.ipc.handle["etiuda:signin-out"](PAGE_EVENT, now);
  w.relayDown = true;
  T.patchDesk(JSON.stringify({ ePack: packText("a1", "late"), eTheme: "light" }));
  const first = await press();
  const res = { first: (first && first.unsent) || null, held: !!T.signinState().held };
  for (const fn of r.shell.appOn["before-quit"] || []) fn({ preventDefault() {} });
  res.afterQuit = !!boot(src, { ud: UD, world: w, lab: labOf() }).T.signinState().held;
  /* Two changes to one item are one change, and an undone one none. */
  T.patchDesk(JSON.stringify({ eTheme: "auto" }));
  T.patchDesk(JSON.stringify({ ePack: packText("a1") }));
  const second = await press();
  res.second = (second && second.unsent) || null;
  w.relayDown = false;
  const third = await press();
  res.third = (third && third.unsent) || null;
  res.out = !T.signinState().held;
  const s = T.get().storeSyncing;
  if (s) s.stop();
  return { ok: !!res.first && res.first.team === 0 && res.first.own === 2 && res.held && res.afterQuit
    && !!res.second && res.second.own === 1 && !res.third && res.out, detail: brief(res) };
}

/* (so5) WHAT WAITS AND CANNOT BE COUNTED is asked about without a number, the synced copy never reached; sync off asks nothing. */
async function signoutUnknownScene(src) {
  const r = await renewScene(src, { relayDown: true }), T = r.shell.T, w = r.world;
  T.patchDesk(JSON.stringify({ ePack: packText("a1") }));
  const press = () => r.shell.ipc.handle["etiuda:signin-out"](PAGE_EVENT);
  const first = await press();
  const res = { first: (first && first.unsent) || null, held: !!T.signinState().held };
  await T.storeSetNow("here");
  const second = await press();
  res.second = (second && second.unsent) || null;
  res.out = !T.signinState().held;
  w.relayDown = false;
  const s = T.get().storeSyncing;
  if (s) s.stop();
  return { ok: !!res.first && res.first.team === 0 && res.first.own === null && res.held && !res.second && res.out, detail: brief(res) };
}

/* (so6) WHILE THE QUESTION STANDS a look counts and signs nothing out: the number follows, and once everything was taken it says sent. */
async function signoutLooksScene(src) {
  const r = await renewScene(src), T = r.shell.T, w = r.world;
  T.patchDesk(JSON.stringify({ ePack: packText("a1"), eTheme: "dark" }));
  await roundOf(T);
  const say = now => r.shell.ipc.handle["etiuda:signin-out"](PAGE_EVENT, now), of = v => ({ left: (v && v.unsent) || null, sent: !!v && v.sent === true });
  await say("look");
  const res = { unasked: !!T.signinState().held };
  w.relayDown = true;
  T.patchDesk(JSON.stringify({ ePack: packText("a1", "late"), eTheme: "light" }));
  res.asked = of(await say()).left;
  T.patchDesk(JSON.stringify({ eTheme: "dark" }));
  res.looked = of(await say("look"));
  w.relayDown = false;
  await roundOf(T);
  res.after = of(await say("look"));
  res.held = !!T.signinState().held;
  const s = T.get().storeSyncing;
  if (s) s.stop();
  return { ok: res.unasked && !!res.asked && res.asked.own === 2 && !!res.looked.left && res.looked.left.own === 1 && !res.looked.sent
    && res.after.sent && !res.after.left && res.held, detail: brief(res) };
}

/* (so9) SYNC TURNED OFF WHILE THE QUESTION STANDS leaves it with its last number: nothing was sent. */
async function signoutOffScene(src) {
  const r = await renewScene(src), T = r.shell.T, w = r.world;
  T.patchDesk(JSON.stringify({ ePack: packText("a1") }));
  await roundOf(T);
  const say = now => r.shell.ipc.handle["etiuda:signin-out"](PAGE_EVENT, now);
  w.relayDown = true;
  T.patchDesk(JSON.stringify({ ePack: packText("a1", "late") }));
  const asked = await say();
  await T.storeSetNow("here");
  const looked = await say("look");
  const res = { asked: (asked && asked.unsent) || null, looked: (looked && looked.unsent) || null, sent: !!looked && looked.sent === true, held: !!T.signinState().held };
  w.relayDown = false;
  const s = T.get().storeSyncing;
  if (s) s.stop();
  return { ok: !!res.asked && res.asked.own === 1 && !!res.looked && res.looked.own === 1 && !res.sent && res.held, detail: brief(res) };
}

/* (so7) THE QUESTION'S SIGN OUT SIGNS OUT while a sign-in is under way: the sign-in is cancelled first. */
async function signoutBusyScene(src) {
  const r = await renewScene(src), T = r.shell.T, w = r.world;
  T.patchDesk(JSON.stringify({ ePack: packText("a1") }));
  await roundOf(T);
  const say = now => r.shell.ipc.handle["etiuda:signin-out"](PAGE_EVENT, now);
  w.relayDown = true;
  T.patchDesk(JSON.stringify({ ePack: packText("a1", "late") }));
  const asked = await say();
  r.shell.ipc.on["etiuda:signin-click"](Object.assign({}, PAGE_EVENT), "microsoft");
  const signing = r.shell.ipc.handle["etiuda:signin"](PAGE_EVENT, "microsoft");
  await tick();
  const res = { asked: !!(asked && asked.unsent), busy: !!(T.signinView() || {}).busy };
  await say(true);
  res.out = !T.signinState().held;
  await r.shell.ipc.handle["etiuda:signin-stop"](PAGE_EVENT);
  await signing;
  res.still = !T.signinState().held;
  const s = T.get().storeSyncing;
  if (s) s.stop();
  return { ok: res.asked && res.busy && res.out && res.still, detail: brief(res) };
}

/* (so8) A FIRST PRESS while a sign-in is under way cancels it and then does as any press: here it asks, the send having failed. */
async function signoutFirstBusyScene(src) {
  const r = await renewScene(src), T = r.shell.T, w = r.world;
  T.patchDesk(JSON.stringify({ ePack: packText("a1") }));
  await roundOf(T);
  w.relayDown = true;
  T.patchDesk(JSON.stringify({ ePack: packText("a1", "late") }));
  r.shell.ipc.on["etiuda:signin-click"](Object.assign({}, PAGE_EVENT), "microsoft");
  const signing = r.shell.ipc.handle["etiuda:signin"](PAGE_EVENT, "microsoft");
  await tick();
  const res = { busy: !!(T.signinView() || {}).busy };
  const said = await r.shell.ipc.handle["etiuda:signin-out"](PAGE_EVENT);
  res.asked = (said && said.unsent) || null;
  res.still = !!(T.signinView() || {}).busy;
  await r.shell.ipc.handle["etiuda:signin-stop"](PAGE_EVENT);
  await signing;
  const s = T.get().storeSyncing;
  if (s) s.stop();
  return { ok: res.busy && !!res.asked && res.asked.own === 1 && !res.still, detail: brief(res) };
}

/* A desk signed in, whose browser signs in as `sub`, with the first call `held` picks held back until `open` is called. */
async function heldSignin(src, sub, held) {
  let b = null;
  const r = await renewScene(src, { boot: { browser: u => { setTimeout(() => { b.last = b.go(u).catch(() => {}); }, 5); } } }), T = r.shell.T, w = r.world;
  b = browserOf(w, sub ? { sub } : {});
  const x = { r, T, w, hit: false, mute: false, open: null }, gate = new Promise(a => { x.open = a; }), answers = w.fetch;
  w.fetch = async (u, init) => {
    if (x.mute && String(u) === STAGING + "signout/desk") throw new TypeError("fetch failed");
    if (!x.hit && held(String(u), String(init && init.body || ""))) { x.hit = true; await gate; }
    return answers(u, init);
  };
  x.press = () => { r.shell.ipc.on["etiuda:signin-click"](Object.assign({}, PAGE_EVENT), "microsoft"); return r.shell.ipc.handle["etiuda:signin"](PAGE_EVENT, "microsoft"); };
  x.out = now => r.shell.ipc.handle["etiuda:signin-out"](PAGE_EVENT, now);
  x.waitHit = async () => { for (let i = 0; i < 200 && !x.hit; i++) await tick(); };
  x.stop = () => { const s = T.get().storeSyncing; if (s) s.stop(); };
  return x;
}

/* (so10) A SIGN-IN THE SIGN OUT STOPPED WAITING FOR, answered late, frees its place only where that account is not signed in again,
   and a release with no answer is owed. */
async function signoutLateSeatScene(src) {
  const res = {};
  for (const again of [true, false]) {
    const x = await heldSignin(src, "", u => u === STAGING + "signin/desk"), { T, w } = x;
    T.signinOutNow();
    const late = x.press();
    await x.waitHit();
    await x.out();
    if (again) await x.press();
    const before = (w.signouts || []).length;
    x.mute = !again;
    x.open();
    await late;
    for (let i = 0; i < 4; i++) await tick();
    res[again ? "again" : "nobody"] = again ? { freed: (w.signouts || []).length - before, held: !!T.signinState().held }
      : { owed: !!T.signinState().out && T.signinState().out === T.branchIdentity(false).key, held: !!T.signinState().held };
    x.stop();
  }
  return { ok: res.again.freed === 0 && res.again.held && res.nobody.owed && !res.nobody.held, detail: brief(res) };
}

/* (so11) SOMEBODY WHO SIGNS IN WHILE SIGN OUT WAITS is not signed out by it, from the question or from a first press. */
async function signoutOtherScene(src) {
  const res = {}, other = "sub-of-another-person";
  for (const from of ["question", "first"]) {
    /* Held at the signout/desk of the account here, which the switch sends before it leaves that account. */
    const x = await heldSignin(src, other, u => u === STAGING + "signout/desk"), { T, w } = x;
    T.patchDesk(JSON.stringify({ ePack: packText("a1") }));
    await roundOf(T);
    let asked = null;
    if (from === "question") {
      w.relayDown = true;
      T.patchDesk(JSON.stringify({ ePack: packText("a1", "late") }));
      asked = await x.out();
    }
    const signing = x.press();
    await x.waitHit();
    const pressed = x.out(from === "question");
    await tick();
    x.open();
    await pressed;
    await signing;
    const held = T.signinState().held;
    res[from] = { asked: from !== "question" || !!(asked && asked.unsent), other: !!held && held.sub === sealedOf(other) };
    w.relayDown = false;
    x.stop();
  }
  return { ok: res.question.asked && res.question.other && res.first.other, detail: brief(res) };
}

/* (sa13) THE DESK'S OWN FOLDER NEVER HOLDS TWO ACCOUNTS' CATALOGS: what A left in it before choosing another goes aside with the rest, B turning
   to it finds none of it, A back finds each catalog in its own folder, and a Reset by B leaves A's and takes B's. */
async function ownFolderScene(src) {
  const ud = fs.mkdtempSync(path.join(WORK, "ud-")), own = path.join(ud, "catalogs"), chosen = path.join(ud, "chosen"), key = "eCatalogFolder";
  for (const d of [own, chosen]) fs.mkdirSync(d, { recursive: true });
  fs.writeFileSync(path.join(ud, "desk.json"), JSON.stringify({ kind: "etiuda-desk", schema: 1, keys: { [key]: own } }));
  const r = await renewScene(src, { boot: { ud } }), T = r.shell.T, w = r.world, ecs = d => { try { return fs.readdirSync(d).filter(n => /\.ec$/.test(n)).sort().join(); } catch { return "none"; } };
  fs.writeFileSync(path.join(own, "one.ec"), ecText("one", "A's"));
  T.deskSetOwn(key, chosen);
  await T.storeSetNow("here");
  fs.writeFileSync(path.join(chosen, "two.ec"), ecText("two", "A's"));
  const A = { held: T.signinState().held, file: w.file }, B = { held: anotherHeld(A.held), file: null };
  await seatOf(T, w, B, ud);
  T.deskSetOwn(key, own);
  const forB = { own: ecs(own), lists: T.listingRows().filter(x => !x.builtIn).map(x => x.name).join() };
  fs.writeFileSync(path.join(own, "bob.ec"), ecText("bob", "B's"));
  B.file = w.file;
  await seatOf(T, w, A, ud);
  const forA = { own: ecs(own), chosen: ecs(chosen), reads: path.relative(ud, T.catalogFolder()), one: readIf(path.join(own, "one.ec")) === ecText("one", "A's") };
  await seatOf(T, w, B, ud);
  const bAgain = { own: ecs(own), chosen: ecs(chosen), sets: asidesOf(ud).length };
  const ans = await pressReset(r.shell);
  const s = T.get().storeSyncing; if (s) s.stop();
  clearTimeout(T.get().storeSyncTimer);
  const n = await startedFor(src, w, ud, A), after = { own: ecs(own), theirs: ecs(chosen), reads: path.relative(ud, n.T.catalogFolder()), off: n.T.storeState().off === true, line: n.T.storeView().line, fresh: n.fresh.lists, sets: asidesOf(ud).length };
  const s2 = n.T.get().storeSyncing; if (s2) s2.stop();
  const ok = forB.own === "" && forB.lists === "" && forA.own === "one.ec" && forA.chosen === "two.ec" && forA.reads === "chosen" && forA.one && bAgain.own === "bob.ec" && bAgain.sets === 1
    && !!ans && ans.ok === true && after.own === "one.ec" && after.theirs === "two.ec" && after.reads === "chosen" && after.off && after.line === "off" && after.fresh === "" && after.sets === 0;
  return { ok, detail: brief({ forB, forA, bAgain, ans, after }) };
}

/* (mk) A MANAGED COMPUTER NOBODY SHARES keeps its account through a lapse, a licence ended and a service not reached: another account is
   refused, its work untouched. Once the service has ended the account's sign-in, freed, without a role or removed, another account
   signs in, also after the first has signed in again to no seat; the first one's work goes aside and comes back with it. */
async function managedEndedScene(src) {
  const out = {}, two = "sub-of-another-person";
  for (const reason of ["signin", "no-role", "removed"]) {
    const r = await signinFlow(src, { quiet: true, store: { off: true }, policyText: regText({ Managed: "1" }) });
    const T = r.shell.T, w = r.world, UD = r.shell.UD, dir = T.storeSyncFolder();
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, "alpha.ec"), ecText("alpha", "A's"));
    T.patchDesk(JSON.stringify({ ePack: packText("a1") }));
    const now = () => cardsOf(UD) + "/" + fs.readdirSync(dir).filter(n => /\.ec$/.test(n)).join();
    const press = async sub => { r.mode.sub = sub; await pressAgain(r, "microsoft"); return T.signinView().said + " " + now(); };
    const ends = async why => { w.seatRefused = why; await T.signinRenewNow(); w.seatRefused = ""; };
    const kept = [];
    const held = T.signinState().held, until = held.cert.until;
    held.cert.until = 1; kept.push(await press(two)); T.signinState().held.cert.until = until;
    await ends("none"); kept.push(await press(two));
    w.serviceDown = true; await T.signinRenewNow(); w.serviceDown = false; kept.push(await press(two));
    await ends(reason);
    const free = T.signinView().managed.keeps === false;
    w.seatRefused = "none"; await press(SUB); w.seatRefused = "";
    const b = await press(two);
    T.patchDesk(JSON.stringify({ ePack: packText("b1") }));
    const again = await press(SUB);
    w.refreshSub = two; await ends(reason);
    const a = await press(SUB);
    out[reason] = { ok: kept.every(x => x === "signin-other a1/alpha.ec") && free && b === "signin-done /" && again === "signin-other b1/" && a === "signin-done a1/alpha.ec", kept, free, b, again, a };
  }
  return { ok: Object.values(out).every(x => x.ok), detail: brief(out) };
}

/* (ow) WHOSE DESK IT IS, the page's own key eDeskOwner, stays with the computer: the page judges the next account by it (src/modules/
   signin.js deskChangedHands), so a set-aside neither clears it nor brings an earlier one back, whether the desk holds one or not, and no
   tell names it. */
const OWNER_KEY = "eDeskOwner", ownerOf = UD => keysOf(UD)[OWNER_KEY] || "";
async function ownerStaysScene(src) {
  const r = await renewScene(src), T = r.shell.T, w = r.world, UD = r.shell.UD, named = [];
  T.setWindow({ isDestroyed: () => false, webContents: { id: 1, send: (ch, text) => { if (ch === "etiuda:desk-synced") named.push(...Object.keys(JSON.parse(text))); } } });
  T.patchDesk(JSON.stringify({ ePack: packText("a1"), [OWNER_KEY]: "A" }));
  const A = { held: T.signinState().held, file: w.file }, B = { held: anotherHeld(A.held), file: null };
  const b = await seatOf(T, w, B, UD), toB = ownerOf(UD);
  T.patchDesk(JSON.stringify({ ePack: packText("b1"), [OWNER_KEY]: "B" }));
  const a = await seatOf(T, w, A, UD), toA = ownerOf(UD), back = cardsOf(UD);
  T.patchDesk(JSON.stringify({ [OWNER_KEY]: null }));
  await seatOf(T, w, B, UD);
  const none = ownerOf(UD), backB = cardsOf(UD);
  const ok = b.ok && a.ok && toB === "A" && toA === "B" && back === "a1" && none === "" && backB === "b1" && named.indexOf("ePack") >= 0 && named.indexOf(OWNER_KEY) < 0;
  return { ok, detail: brief({ setAside: b.ok && a.ok, toB, toA, back, none, backB, told: named.indexOf(OWNER_KEY) >= 0 }) };
}
/* A quit seals the open conversations and the next start hands them to the page, with whose desk it is. */
const pageEvent = () => ({ senderFrame: { parent: null, url: "file:///desk/engine/etiuda.html" }, returnValue: undefined, sender: { id: 1, once() {} } });
function pageStart(shell) {
  const e = pageEvent();
  shell.ipc.on["etiuda:host"](e);
  const tabs = String((e.returnValue.session || {}).eSessionTabs || "");
  return { pax: (/"pax":"([^"]*)"/.exec(tabs) || ["", ""])[1], owner: ownerOf(shell.UD) };
}
const pageTabs = (shell, pax) => shell.ipc.on["etiuda:session"](pageEvent(), "set", "eSessionTabs", JSON.stringify({ tabs: [{ id: "t1", pax }], activeTabId: "t1" }));
async function quitAndStart(src, shell, world) {
  shell.T.writeSavedTabs();
  const s = shell.T.get().storeSyncing, c = s && s.channel();
  if (s) s.stop();
  if (c) await c.stop();
  return boot(src, { ud: shell.UD, world, lab: labOf() });
}
/* (ow2) A signs out, the desk is quit and started, B signs in; B quits and starts; A returns. At each start the page has whose conversations
   they are beside them, A's work waits in A's folder and comes back, and B's own start sets nothing aside. */
async function quitBetweenScene(src) {
  const r = await renewScene(src), w = r.world, UD = r.shell.UD, dir = r.shell.T.storeSyncFolder(), root = path.join(UD, "Previous account");
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "alpha.ec"), ecText("alpha", "A's"));
  r.shell.T.patchDesk(JSON.stringify({ ePack: packText("a1"), [OWNER_KEY]: "A" }));
  const A = { held: r.shell.T.signinState().held, file: w.file }, B = { held: anotherHeld(A.held), file: null };
  pageStart(r.shell); pageTabs(r.shell, "Ann");
  r.shell.T.signinOutNow();
  const two = await quitAndStart(src, r.shell, w), forB = pageStart(two);
  const b = await seatOf(two.T, w, B, UD), aside = b.folder && JSON.parse(fs.readFileSync(path.join(b.folder, "desk.json"), "utf8")).keys;
  const inB = { owner: ownerOf(UD), cards: cardsOf(UD), files: fs.readdirSync(dir).join(), asideCards: !!aside && aside.ePack === packText("a1"), asideFile: !!b.folder && fs.existsSync(path.join(b.folder, "alpha.ec")) };
  two.T.patchDesk(JSON.stringify({ ePack: packText("b1"), [OWNER_KEY]: "B" }));
  pageTabs(two, "Bea"); two.T.signinSave();
  const three = await quitAndStart(src, two, w), again = pageStart(three);
  await three.T.storeTurn();
  const bStart = { signed: !!three.T.signinState().held, owner: ownerOf(UD), cards: cardsOf(UD), folders: asidesOf(UD).length };
  await seatOf(three.T, w, A, UD);
  pageForAnother(three); /* A's folder goes once the page's next load has taken A's conversations from it */
  const inA = { owner: ownerOf(UD), cards: cardsOf(UD), files: fs.readdirSync(dir).join(), waits: asidesOf(UD).map(n => storeOwnerOf(path.join(root, n))).join() === whoOf(A.held.provider, "sub-of-another-person") };
  const s = three.T.get().storeSyncing; if (s) s.stop();
  const ok = forB.pax === "Ann" && forB.owner === "A" && inB.owner === "A" && inB.cards === "" && inB.files === "" && inB.asideCards && inB.asideFile
    && again.pax === "Bea" && again.owner === "B" && bStart.signed && bStart.owner === "B" && bStart.cards === "b1" && bStart.folders === 1
    && inA.owner === "B" && inA.cards === "a1" && inA.files === "alpha.ec" && inA.waits;
  return { ok, detail: brief({ forB, inB, again, bStart, inA }) };
}
const storeOwnerOf = dir => { try { return JSON.parse(fs.readFileSync(path.join(dir, "owner.json"), "utf8")).who; } catch { return ""; } };
/* (ct) OPEN CONVERSATIONS GO ASIDE WITH THE PERSON, sealed, and come back at the page's first load after them. The page's own part is played:
   at the word of another account it leaves one blank conversation and loads again (restart.js startForAnother). */
const TABS_NAME = "tabs.json";
const pageForAnother = shell => { pageTabs(shell, ""); return pageStart(shell).pax; };
const tabsWaiting = UD => asidesOf(UD).filter(n => fs.existsSync(path.join(UD, "Previous account", n, TABS_NAME)));
/* A holds a conversation and signs out, B takes the desk; with `quit` the desk is quit and started before each sign-in. */
async function tabsToB(src, quit) {
  const r = await renewScene(src), w = r.world, UD = r.shell.UD;
  let shell = r.shell;
  shell.T.patchDesk(JSON.stringify({ ePack: packText("a1") }));
  const A = { held: shell.T.signinState().held, file: w.file }, B = { held: anotherHeld(A.held), file: null };
  pageStart(shell); pageTabs(shell, "Ann");
  shell.T.signinOutNow();
  if (quit) { shell = await quitAndStart(src, shell, w); pageStart(shell); }
  await seatOf(shell.T, w, B, UD);
  const forB = pageForAnother(shell), at = tabsWaiting(UD).map(n => path.join(UD, "Previous account", n, TABS_NAME));
  return { w, UD, shell, A, B, forB, at, plain: at.some(f => fs.readFileSync(f).indexOf("Ann") >= 0) };
}
async function tabsAsideScene(src) {
  const out = {};
  for (const quit of [false, true]) {
    const s = await tabsToB(src, quit);
    let shell = s.shell;
    pageTabs(shell, "Bea");
    const again = pageStart(shell).pax;
    shell.T.signinOutNow();
    if (quit) { shell = await quitAndStart(src, shell, s.w); pageStart(shell); }
    await seatOf(shell.T, s.w, s.A, s.UD);
    const forA = pageForAnother(shell), kept = pageStart(shell).pax, waits = tabsWaiting(s.UD);
    const owners = asidesOf(s.UD).map(n => storeOwnerOf(path.join(s.UD, "Previous account", n)));
    const sy = shell.T.get().storeSyncing; if (sy) sy.stop();
    out[quit ? "quit" : "open"] = { ok: s.forB === "" && s.at.length === 1 && !s.plain && again === "Bea" && forA === "Ann" && kept === "Ann" && waits.length === 1 && owners.join() === whoOf(s.A.held.provider, "sub-of-another-person"),
      forB: s.forB, sealed: s.at.length, plain: s.plain, again, forA, kept, waits: waits.length, folders: owners.length };
  }
  return { ok: Object.values(out).every(x => x.ok), detail: brief(out) };
}
/* (ct2) Conversations that cannot be opened stay in their folder, which is not removed, and come back once they can. */
async function tabsUnopenedScene(src) {
  const s = await tabsToB(src, false), file = s.at[0] || "", good = file ? fs.readFileSync(file) : Buffer.alloc(0);
  if (file) fs.writeFileSync(file, "not a seal");
  await seatOf(s.shell.T, s.w, s.A, s.UD);
  const none = pageForAnother(s.shell), stays = !!file && fs.existsSync(file) && fs.readFileSync(file, "utf8") === "not a seal", cards = cardsOf(s.UD);
  if (stays) fs.writeFileSync(file, good);
  const back = pageStart(s.shell).pax, gone = !!file && !fs.existsSync(path.dirname(file));
  const sy = s.shell.T.get().storeSyncing; if (sy) sy.stop();
  return { ok: none === "" && stays && cards === "a1" && back === "Ann" && gone, detail: brief({ none, stays, cards, back, gone }) };
}
/* (ct3) CONVERSATIONS SET ASIDE ARE KEPT 30 DAYS: at 29 they come back, at 30 they alone are gone, the rest of the work back, and the
   page is told the day they went until it says it was seen. A time that cannot be read, or lies ahead, counts from now. */
async function tabsLimitScene(src) {
  const DAY = 24 * 60 * 60 * 1000, out = {};
  for (const [how, time] of [["29", () => Date.now() - 29 * DAY], ["30", () => Date.now() - 30 * DAY], ["unread", () => "soon"], ["ahead", () => Date.now() + DAY]]) {
    const removed = () => { const e = pageEvent(); s.shell.ipc.on["etiuda:tabs-removed"](e); return e.returnValue; };
    const s = await tabsToB(src, false), dir = path.dirname(s.at[0] || s.UD), file = path.join(dir, "tabs-at.json"), T = s.shell.T;
    fs.writeFileSync(file, JSON.stringify({ format: 1, at: time() }));
    pageStart(s.shell); /* a load of B's page: the removal waits for nobody's return */
    const left = fs.existsSync(path.join(dir, TABS_NAME)), at = JSON.parse(fs.readFileSync(file, "utf8")).at, anew = Math.abs(Date.now() - at) < 60000;
    await seatOf(T, s.w, s.A, s.UD);
    pageTabs(s.shell, "");
    const e = pageEvent();
    s.shell.ipc.on["etiuda:host"](e);
    const pax = (/"pax":"([^"]*)"/.exec(String((e.returnValue.session || {}).eSessionTabs || "")) || ["", ""])[1], told = Math.abs(Date.now() - removed()) < 60000;
    if (told) s.shell.ipc.on["etiuda:tabs-removed-seen"](pageEvent());
    s.shell.ipc.on["etiuda:host"](e);
    const sy = T.get().storeSyncing; if (sy) sy.stop();
    const got = { left, pax, cards: cardsOf(s.UD), told, again: removed() > 0, gone: !fs.existsSync(dir), anew };
    const stays = how !== "30";
    out[how] = Object.assign({ ok: left === stays && pax === (stays ? "Ann" : "") && got.cards === "a1" && told === !stays && !got.again && got.gone && (how === "29" || how === "30" || anew) }, got);
  }
  return { ok: Object.values(out).every(x => x.ok), detail: brief(out) };
}
/* (ct4) A SIGN-IN THAT ENDS SEALS THE OPEN CONVERSATIONS THERE AND THEN, and the 30 days run from it: a close that seals nothing loses none,
   the same person has what the page holds and no copy beside it, another person's set-aside takes the one copy with its count, the close
   question does not name them, and the 30th day takes them from the page as well. A count left from before is not a later quit's, and while
   one person's copy cannot be put aside, the next one's conversations are asked about. */
async function tabsLeftScene(src) {
  const DAY = 24 * 60 * 60 * 1000, r = await renewScene(src), w = r.world, UD = r.shell.UD, copy = path.join(UD, TABS_NAME), note = path.join(UD, "tabs-at.json");
  const atOf = f => { try { return JSON.parse(fs.readFileSync(f, "utf8")).at; } catch { return 0; } }, sealed = () => fs.existsSync(copy) && fs.readFileSync(copy).indexOf("Ann") < 0;
  const closed = async sh => { const s = sh.T.get().storeSyncing, c = s && s.channel(); if (s) s.stop(); if (c) await c.stop(); return boot(src, { ud: UD, world: w, lab: labOf() }); };
  r.shell.T.patchDesk(JSON.stringify({ ePack: packText("a1"), eQuitOnClose: "1" }));
  const A = { held: r.shell.T.signinState().held, file: w.file }, B = { held: anotherHeld(A.held), file: null }, out = {};
  pageStart(r.shell); pageTabs(r.shell, "Ann");
  fs.writeFileSync(note, JSON.stringify({ format: 1, who: r.shell.T.storeState().who, at: Date.now() - 31 * DAY }));
  r.shell.T.signinSave();
  const one = await quitAndStart(src, r.shell, w);
  out.fresh = pageStart(one).pax === "Ann";
  pageTabs(one, "Ann");
  one.T.signinOutNow();
  out.left = sealed() && Math.abs(Date.now() - atOf(note)) < 60000;
  const asked = [], win = { isDestroyed: () => false, close() {}, webContents: { id: 1, send: (ch, how) => { if (ch === "etiuda:ask-close") asked.push(how); } } };
  one.T.closeHeld(win, { preventDefault() {} }); clearTimeout(win.etiudaCloseWait);
  out.asked = asked.join() === "close-sealed";
  const two = await closed(one);
  out.shut = pageStart(two).pax === "Ann" && sealed();
  await seatOf(two.T, w, A, UD);
  pageStart(two);
  pageTabs(two, "Ann, later");
  out.same = pageStart(two).pax === "Ann, later" && !fs.existsSync(copy) && !fs.existsSync(note);
  two.T.signinOutNow();
  const then = Date.now() - 10 * DAY;
  if (fs.existsSync(note)) fs.writeFileSync(note, JSON.stringify(Object.assign(JSON.parse(fs.readFileSync(note, "utf8")), { at: then })));
  await seatOf(two.T, w, B, UD);
  const forB = pageForAnother(two), sets = tabsWaiting(UD);
  out.other = forB === "" && sets.length === 1 && !fs.existsSync(copy) && !fs.existsSync(note) && atOf(path.join(UD, "Previous account", sets[0], "tabs-at.json")) === then;
  pageTabs(two, "Bea");
  two.T.signinOutNow();
  if (fs.existsSync(note)) fs.writeFileSync(note, JSON.stringify(Object.assign(JSON.parse(fs.readFileSync(note, "utf8")), { at: Date.now() - 30 * DAY })));
  out.month = fs.existsSync(copy) && pageStart(two).pax === "" && !fs.existsSync(copy);
  const s = two.T.get().storeSyncing; if (s) s.stop();
  /* A's set-aside fails, so A's copy stands through B's time here. */
  let fail = false;
  const fsWrap = real => new Proxy(real, { get(t, k) {
    if (k === "renameSync") return (a, b) => { if (fail && /alpha\.ec$/i.test(String(a))) throw new Error("disk full"); return t.renameSync(a, b); };
    const v = t[k];
    return typeof v === "function" ? v.bind(t) : v;
  } });
  const q = await renewScene(src, { boot: { fsWrap } }), Q = q.shell.T, dir = Q.storeSyncFolder(), qCopy = path.join(q.shell.UD, TABS_NAME);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "alpha.ec"), ecText("alpha", "A's"));
  Q.patchDesk(JSON.stringify({ ePack: packText("a1"), eQuitOnClose: "1" }));
  const next = { held: anotherHeld(Q.signinState().held), file: null };
  pageStart(q.shell); pageTabs(q.shell, "Ann");
  Q.signinOutNow();
  const annas = fs.existsSync(qCopy) && fs.readFileSync(qCopy, "utf8");
  fail = true;
  await seatOf(Q, q.world, next, q.shell.UD);
  pageForAnother(q.shell); pageTabs(q.shell, "Bea");
  Q.signinOutNow();
  const qWin = Object.assign({}, win, { etiudaCloseAsking: false, etiudaCloseWait: null });
  Q.closeHeld(qWin, { preventDefault() {} }); clearTimeout(qWin.etiudaCloseWait);
  out.second = asked[1] === "close" && Q.writeSavedTabs() === false && !!annas && fs.readFileSync(qCopy, "utf8") === annas;
  const qs = Q.get().storeSyncing; if (qs) qs.stop();
  return { ok: Object.values(out).every(Boolean), detail: brief(Object.assign(out, { how: asked.join() })) };
}
/* (ct6) WHAT A PERSON HAD TYPED GOES ASIDE WITH THEM: an editor's unsaved typing, a Quick facts draft and a flag's note ride in the page's session beside
   the conversations (src/modules/tabs.js heldTypingNow), sealed into the person's folder. B's page is handed none of it and A back is
   handed it, with the desk quit and started before each sign-in or not; a session holding the typing alone goes aside too. A quit while
   signed in seals the conversations without the typing, as the close question says. */
const TYPED = { editors: [{ kind: "card", entry: "c1", typed: { fields: ["ZZZ"], keys: ["meT"], segs: [] }, base: { fields: [""], keys: ["meT"], segs: [] }, sig: "s" }], facts: { "e~": "QQDRAFT" }, flag: { card: "c1", note: "QQNOTE" } };
const pageTyped = (shell, pax) => shell.ipc.on["etiuda:session"](pageEvent(), "set", "eSessionTabs", JSON.stringify({ tabs: [{ id: "t1", pax }], activeTabId: "t1", typing: TYPED }));
const typedAt = shell => { const e = pageEvent(); shell.ipc.on["etiuda:host"](e); const t = String((e.returnValue.session || {}).eSessionTabs || ""); return /ZZZ/.test(t) && /QQDRAFT/.test(t) && /QQNOTE/.test(t); };
async function typingAsideScene(src) {
  const out = {};
  for (const quit of [false, true]) {
    const r = await renewScene(src), w = r.world, UD = r.shell.UD;
    let shell = r.shell;
    shell.T.patchDesk(JSON.stringify({ ePack: packText("a1") }));
    const A = { held: shell.T.signinState().held, file: w.file }, B = { held: anotherHeld(A.held), file: null };
    pageStart(shell); pageTyped(shell, "");
    shell.T.signinOutNow();
    if (quit) { shell = await quitAndStart(src, shell, w); pageStart(shell); }
    await seatOf(shell.T, w, B, UD);
    pageTabs(shell, "");
    const forB = typedAt(shell), plain = tabsWaiting(UD).some(n => fs.readFileSync(path.join(UD, "Previous account", n, TABS_NAME)).indexOf("ZZZ") >= 0);
    pageTabs(shell, "Bea");
    shell.T.signinOutNow();
    if (quit) { shell = await quitAndStart(src, shell, w); pageStart(shell); }
    await seatOf(shell.T, w, A, UD);
    pageTabs(shell, "");
    const forA = typedAt(shell);
    const sy = shell.T.get().storeSyncing; if (sy) sy.stop();
    out[quit ? "quit" : "open"] = { ok: !forB && !plain && forA, forB, plain, forA };
  }
  const q = await renewScene(src);
  pageStart(q.shell); pageTyped(q.shell, "Ann");
  const after = await quitAndStart(src, q.shell, q.world), e = pageEvent();
  after.ipc.on["etiuda:host"](e);
  const text = String((e.returnValue.session || {}).eSessionTabs || "");
  out.seatedQuit = { ok: /Ann/.test(text) && !/ZZZ|QQDRAFT|QQNOTE/.test(text), kept: /Ann/.test(text), typed: /ZZZ|QQDRAFT|QQNOTE/.test(text) };
  const sq = after.T.get().storeSyncing; if (sq) sq.stop();
  return { ok: Object.values(out).every(x => x.ok), detail: brief(out) };
}
/* (ct7) TYPING OUTLIVES A DESK ENDED WITH NO CLOSE, as Windows ending or a kill leaves it: after a pause it is on the disk, sealed, no
   conversation with it, and the next start hands it to its person's page. It is gone once the page holds none, and by a close confirmed, which keeps only what waits for another catalog;
   another account is handed none of it, and its person finds it again; a file that does not open is put by and stops nothing. */
async function typingKilledScene(src) {
  const r = await renewScene(src), w = r.world, UD = r.shell.UD, at = path.join(UD, "typing.json"), out = {};
  const pause = () => new Promise(ok => setTimeout(ok, 1250)), there = () => fs.existsSync(at);
  const plainOf = b => Buffer.from(Buffer.from(b).map(x => x ^ 0x5a)).toString("utf8");
  const killed = async shell => { const s = shell.T.get().storeSyncing, c = s && s.channel(); if (s) s.stop(); if (c) await c.stop(); return boot(src, { ud: UD, world: w, lab: labOf() }); };
  let shell = r.shell;
  const A = { held: shell.T.signinState().held, file: w.file }, B = { held: anotherHeld(A.held), file: null };
  pageStart(shell); pageTyped(shell, "Ann");
  const early = there();
  await pause();
  const raw = there() ? fs.readFileSync(at) : Buffer.alloc(0), plain = plainOf(raw);
  out.written = !early && raw.length > 0 && !/ZZZ|QQDRAFT|Ann/.test(raw.toString("utf8")) && /ZZZ/.test(plain) && /QQDRAFT/.test(plain) && !/Ann/.test(plain);
  shell = await killed(shell);
  out.back = typedAt(shell) && !/Ann/.test(pageStart(shell).pax) && there();
  pageTabs(shell, "");
  out.saved = !there();
  pageTyped(shell, ""); await pause();
  const on = there();
  shell.T.closeAnswered({ etiudaCloseAsking: true, isDestroyed: () => false, close() {}, webContents: { id: 0 } }, "close");
  pageTyped(shell, ""); await pause();
  out.confirmed = on && !there();
  shell = await killed(shell);
  out.none = !typedAt(shell);
  pageTyped(shell, ""); await pause();
  shell = await killed(shell);
  pageStart(shell); pageTyped(shell, "");
  shell.T.signinOutNow();
  out.ended = !there();
  await seatOf(shell.T, w, B, UD);
  pageTabs(shell, "");
  out.other = !typedAt(shell);
  pageTabs(shell, "Bea"); await pause();
  out.other = out.other && !there();
  shell.T.signinOutNow();
  await seatOf(shell.T, w, A, UD);
  pageTabs(shell, "");
  out.again = typedAt(shell);
  pageTabs(shell, "");
  shell = await killed(shell);
  fs.writeFileSync(at, "not a seal");
  shell = await killed(shell);
  out.damaged = !typedAt(shell) && !there() && fs.existsSync(path.join(UD, "typing.unread.json"));
  pageTyped(shell, ""); await pause();
  out.damaged = out.damaged && there();
  fs.writeFileSync(at, Buffer.from(Buffer.from(JSON.stringify({ v: 1, who: "f".repeat(32), typing: TYPED })).map(b => b ^ 0x5a)));
  shell = await killed(shell);
  out.stranger = !typedAt(shell);
  /* a close confirmed names the open editor alone: what waits for another catalog stays in the file */
  const two = { editors: [Object.assign({}, TYPED.editors[0], { entry: "c2", waits: true }), TYPED.editors[0]], facts: TYPED.facts, flag: TYPED.flag };
  shell.ipc.on["etiuda:session"](pageEvent(), "set", "eSessionTabs", JSON.stringify({ tabs: [{ id: "t1", pax: "" }], activeTabId: "t1", typing: two }));
  await pause();
  shell.T.closeAnswered({ etiudaCloseAsking: true, isDestroyed: () => false, close() {}, webContents: { id: 0 } }, "close");
  const kept = there() ? JSON.parse(plainOf(fs.readFileSync(at))).typing : null;
  out.waiting = !!kept && kept.editors.length === 1 && kept.editors[0].entry === "c2" && !kept.flag && !Object.keys(kept.facts).length;
  const s = shell.T.get().storeSyncing; if (s) s.stop();
  return { ok: Object.values(out).every(x => x === true), detail: brief(out) };
}
/* (ct8) TYPING KEPT WAITS FOR ITS OWNER: a start with nobody seated leaves the file as it is, and its owner's next start is handed it; put
   by while another account has the desk, it comes back to them at a start too. Sealed with the conversations as well by a desk ended
   before the file went, it comes back once. */
async function typingWaitsScene(src) {
  const r = await renewScene(src), w = r.world, UD = r.shell.UD, at = path.join(UD, "typing.json"), out = {};
  const pause = () => new Promise(ok => setTimeout(ok, 1250)), there = () => fs.existsSync(at), file = n => path.join(UD, n);
  const killed = async shell => { const s = shell.T.get().storeSyncing, c = s && s.channel(); if (s) s.stop(); if (c) await c.stop(); return boot(src, { ud: UD, world: w, lab: labOf() }); };
  let shell = r.shell;
  const A = { held: shell.T.signinState().held, file: w.file }, B = { held: anotherHeld(A.held), file: null };
  pageStart(shell); pageTyped(shell, ""); await pause();
  const sealed = fs.readFileSync(at), was = ["signin.json", "store.json"].map(n => [n, fs.readFileSync(file(n))]);
  const nobody = async () => {
    const s = JSON.parse(fs.readFileSync(file("store.json"), "utf8"));
    fs.writeFileSync(file("store.json"), JSON.stringify(Object.assign(s, { ask: "e".repeat(32) })));
    fs.writeFileSync(file("signin.json"), JSON.stringify({ format: 2, held: null }));
    shell = await killed(shell);
  };
  await nobody();
  const handed = typedAt(shell);
  shell.T.closeAnswered({ etiudaCloseAsking: true, isDestroyed: () => false, close() {}, webContents: { id: 0 } }, "close");
  out.waits = !handed && there() && !fs.existsSync(file("typing.unread.json"));
  for (const [n, b] of was) fs.writeFileSync(file(n), b);
  shell = await killed(shell);
  out.back = typedAt(shell);
  /* B seated over A's file, then A again */
  pageTabs(shell, "");
  await seatOf(shell.T, w, B, UD);
  fs.writeFileSync(at, sealed);
  shell = await killed(shell);
  out.notForB = !typedAt(shell) && !there();
  await seatOf(shell.T, w, A, UD);
  shell = await killed(shell);
  out.afterB = typedAt(shell);
  /* ended between the sealing and the removal */
  pageTabs(shell, ""); pageTyped(shell, ""); await pause();
  const twice = fs.readFileSync(at);
  shell.T.signinOutNow();
  out.sealed = !there();
  fs.writeFileSync(at, twice);
  shell = await killed(shell);
  const e = pageEvent(); shell.ipc.on["etiuda:host"](e);
  out.once = (JSON.parse(String((e.returnValue.session || {}).eSessionTabs || "{}")).typing || { editors: [] }).editors.length === 1;
  const s = shell.T.get().storeSyncing; if (s) s.stop();
  return { ok: Object.values(out).every(x => x === true), detail: brief(out) };
}
/* (ct9) TYPING IS KEPT IN A RUN THAT STARTED WITH NOBODY SEATED: no file waits, the person signs in with no page loaded again, types, and the
   desk is ended with no close; the next start hands the typing back. */
async function typingLateSeatScene(src) {
  const r = await renewScene(src), w = r.world, UD = r.shell.UD, at = path.join(UD, "typing.json"), out = {};
  const killed = async shell => { const s = shell.T.get().storeSyncing, c = s && s.channel(); if (s) s.stop(); if (c) await c.stop(); return boot(src, { ud: UD, world: w, lab: labOf() }); };
  const signin = path.join(UD, "signin.json"), store = path.join(UD, "store.json"), was = fs.readFileSync(signin), stood = fs.readFileSync(store);
  const A = { held: r.shell.T.signinState().held, file: w.file };
  fs.writeFileSync(store, JSON.stringify(Object.assign(JSON.parse(stood), { ask: "e".repeat(32) })));
  fs.writeFileSync(signin, JSON.stringify({ format: 2, held: null }));
  let shell = await killed(r.shell);
  out.nobody = !typedAt(shell) && !fs.existsSync(at);
  await seatOf(shell.T, w, A, UD); shell.T.tellSignin(); /* as a sign-in taken does */
  pageTyped(shell, ""); await new Promise(ok => setTimeout(ok, 1250));
  out.kept = fs.existsSync(at);
  fs.writeFileSync(signin, was); fs.writeFileSync(store, stood);
  shell = await killed(shell);
  out.back = typedAt(shell);
  const s = shell.T.get().storeSyncing; if (s) s.stop();
  return { ok: Object.values(out).every(x => x === true), detail: brief(out) };
}
/* (ct5) THE COPY OF WHOEVER LEFT IS FORGOTTEN ONLY ONCE IT IS SET ASIDE WHOLE: A signs out with a conversation open, sealed there; B is
   seated and the copy into A's folder fails, every other write succeeding. B is handed none of it, and A back finds the conversation. */
async function tabsCopyFailScene(src) {
  let fail = false;
  const fsWrap = real => new Proxy(real, { get(t, k) {
    if (k === "renameSync") return (a, b) => { if (fail && /Previous account.*tabs\.json$/.test(String(b))) throw new Error("disk full"); return t.renameSync(a, b); };
    const v = t[k];
    return typeof v === "function" ? v.bind(t) : v;
  } });
  const r = await renewScene(src, { boot: { fsWrap } }), w = r.world, UD = r.shell.UD, T = r.shell.T;
  T.patchDesk(JSON.stringify({ ePack: packText("a1") }));
  const A = { held: T.signinState().held, file: w.file }, B = { held: anotherHeld(A.held), file: null };
  pageStart(r.shell); pageTabs(r.shell, "Ann");
  T.signinOutNow();
  fail = true;
  await seatOf(T, w, B, UD);
  fail = false;
  const forB = pageForAnother(r.shell), kept = fs.existsSync(path.join(UD, TABS_NAME));
  await seatOf(T, w, A, UD);
  const forA = pageForAnother(r.shell);
  const sy = T.get().storeSyncing; if (sy) sy.stop();
  return { ok: forB === "" && kept && forA === "Ann", detail: brief({ forB, kept, forA }) };
}
/* (fl1) FLAGS TO THE LEAD ARE THE PERSON'S: a desk's file names who is seated, so one left here would go out under the next one's name
   with the words of its writer. They and their answers go aside, over a catalog and loose, and come back. So do the lead's notes a
   person has closed: one closed by A is still shown to B. */
async function flagsAsideScene(src) {
  const r = await renewScene(src), T = r.shell.T, w = r.world, UD = r.shell.UD;
  const mine = { "eab12~Flags": JSON.stringify([{ card: "c1", lang: "en", seen: "0", r: "1", note: "A's words" }]), eFlags: "[]", "eab12~FlagEnds": JSON.stringify({ c2: { outcome: "kept", at: 1 } }),
    "eab12~LeadNotes": JSON.stringify({ seen: 2, list: [] }) };
  const flags = () => JSON.stringify(Object.entries(keysOf(UD)).filter(([k]) => /(Flags|FlagEnds|LeadNotes)$/.test(k)).sort());
  T.patchDesk(JSON.stringify(Object.assign({ ePack: packText("a1") }, mine)));
  const was = flags(), A = { held: T.signinState().held, file: w.file }, B = { held: anotherHeld(A.held), file: null };
  await seatOf(T, w, B, UD);
  const inB = flags();
  await seatOf(T, w, A, UD);
  const inA = flags();
  return { ok: was.indexOf("A's words") >= 0 && was.indexOf("LeadNotes") >= 0 && inB === "[]" && inA === was && asidesOf(UD).length === 1, detail: brief({ inB, back: inA === was, folders: asidesOf(UD).length }) };
}
/* (ow3) THE PAGE STARTS AGAIN AT THE WORD THAT ANOTHER ACCOUNT IS SEATED, so the desk is that account's by then: whatever the shell still has
   to ask, store/keys above all, each word of a working seat finds the last account's content gone and this
   one's back. */
async function startBeforeToldScene(src) {
  const r = await signinFlow(src, {}), T = r.shell.T, UD = r.shell.UD, told = [];
  T.patchDesk(JSON.stringify({ ePack: packText("a1") }));
  const fileA = r.world.file;
  T.setWindow({ isDestroyed: () => false, webContents: { id: 1, send: (ch, v) => { if (ch === "etiuda:signin") told.push(v.signedIn && v.works ? "works:" + cardsOf(UD) : v.signedIn ? "seatless" : "out"); } } });
  const press = async (sub, file) => {
    let go = null;
    const from = told.length;
    let at = false;
    r.world.file = file; r.mode.sub = sub; r.world.onRead = () => { at = true; };
    r.world.readGate = new Promise(a => { go = a; });
    const done = pressAgain(r, "microsoft");
    const asked = await until(() => at, 8000);
    await until(() => told.slice(from).lastIndexOf("out") >= 0 && /^works/.test(told[told.length - 1]), 2000);
    const said = told.slice(from), words = said.slice(said.lastIndexOf("out") + 1);
    go(); await done;
    return { asked, words: Array.from(new Set(words)).join(" ") };
  };
  const b = await press("sub-of-another-person", null);
  T.patchDesk(JSON.stringify({ ePack: packText("b1") }));
  const a = await press(SUB, fileA);
  const s = T.get().storeSyncing; if (s) s.stop();
  const ok = b.asked && b.words === "works:" && a.asked && a.words === "works:a1";
  return { ok, detail: brief({ b, a }) };
}

/* ONE COMPUTER, TWO ACCOUNTS, A KEY EACH. A's desk as a computer now in use holds it: a key with no owner named, a team let in to, its keys,
   an answer waiting and a catalog. Each press is the shell's own handler over a real loopback. */
const ACC_B = "sub-of-another-person", TEAM_A = "t-" + "a1".repeat(8), TEAM_B = "t-" + "b2".repeat(8), RT_A = "c3".repeat(16);
const deskDoc = UD => { try { return JSON.parse(deskText(UD)); } catch { return {}; } };
const keyFiles = UD => { const dir = path.join(UD, "Previous account"); return fs.existsSync(dir) ? fs.readdirSync(dir).filter(n => /^desk-/.test(n)).sort() : []; };
function teamDesk() {
  const ud = fs.mkdtempSync(path.join(WORK, "ud-")), lead = crypto.randomBytes(32).toString("hex");
  fs.writeFileSync(path.join(ud, "desk.json"), JSON.stringify({ kind: "etiuda-desk", schema: 1, keys: {}, teamPins: { [TEAM_A]: { keyId: "lead-of-a", public: lead } },
    teamKeys: { [TEAM_A]: { 1: Buffer.from("A's team key").toString("base64") } }, teamEpochSeen: { [TEAM_A]: 1 }, teamPinFrom: { [TEAM_A]: "invite" },
    teamChannel: { [TEAM_A]: { kind: "relay", rt: RT_A, url: "https://etiuda.dev/relay/v1/" } }, answerKept: { ids: ["proposal-of-a"], lead: false } }));
  return ud;
}
/* What the desk works with now: whose key, team, keys and answer, and what its files say. */
function setNow(T, UD) {
  const g = T.get(), d = deskDoc(UD), me = T.branchIdentity(false);
  return { key: me ? me.key : "", teams: Object.keys(g.teamPins || {}).join(), keys: Object.keys(g.teamKeys || {}).join(), answer: g.answerKept ? g.answerKept.ids.join() : "",
    onDisk: (d.branch ? d.branch.sign.pub : "") + " " + Object.keys(d.teamPins || {}).join(), here: T.relayHere && T.relayHere() ? T.relayHere().team : "" };
}
const wholeSet = (x, key, team, answer) => x.key === key && x.teams === team && x.keys === team && x.answer === answer && x.onDisk === key + " " + team;
const seatsOf = w => w.service.map(b => { try { return JSON.parse(b); } catch { return {}; } }).filter(b => b.idToken || b.token || b.seed).map(b => b.desk);
async function keyFlow(src) {
  const r = await signinFlow(src, { quiet: true, ud: teamDesk(), store: { off: true } }), T = r.shell.T, UD = r.shell.UD, dir = T.rawCatalogFolder();
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "alpha.ec"), ecText("alpha", "A's"));
  T.patchDesk(JSON.stringify({ ePack: packText("a1") }));
  const id = T.branchIdentity(false).id;
  fs.mkdirSync(path.join(dir, "desks", id), { recursive: true });
  fs.writeFileSync(path.join(dir, "desks", id, "waiting.ec"), "A's proposal");
  const press = async sub => { r.mode.sub = sub; const from = r.b.urls.length; await pressAgain(r, "microsoft"); return { said: T.signinView().said, trips: r.b.urls.slice(from).map(u => new URL(u).searchParams) }; };
  const files = () => fs.readdirSync(dir).filter(n => /\.ec$/.test(n)).join();
  return { r, T, UD, dir, id, press, files, a: T.branchIdentity(false).key };
}
/* (ak) A signs out and B signs in: B's key is another, nothing of A's team, keys, answers, catalogs or proposals is B's, and the one thing that
   went to the service went under B's key, after a second trip naming the account. A returns to all of it under A's own key. */
async function ownKeyScene(src) {
  const { r, T, UD, dir, id, press, files, a } = await keyFlow(src);
  const first = setNow(T, UD), mirrorA = T.relayMirrorOf(RT_A);
  T.signinOutNow();
  const out = setNow(T, UD), b = await press(ACC_B), asB = setNow(T, UD), bFiles = files(), cards = cardsOf(UD);
  const trip2 = b.trips[1], named = !!trip2 && trip2.get("login_hint") === "person@example.test" && !trip2.get("prompt") && b.trips[0].get("nonce") !== trip2.get("nonce");
  const apart = T.relayMirrorOf(RT_A) !== mirrorA && T.deskRoster()(id) === false && T.deskApart() === false;
  T.signinOutNow();
  const back = await press(SUB), asA = setNow(T, UD), seats = seatsOf(r.world);
  const waiting = fs.existsSync(path.join(dir, "desks", id, "waiting.ec"));
  const ok = wholeSet(first, a, TEAM_A, "proposal-of-a") && first.here === TEAM_A && wholeSet(out, a, TEAM_A, "proposal-of-a")
    && b.said === "signin-done" && b.trips.length === 2 && named && asB.key !== a && wholeSet(asB, asB.key, "", "") && asB.here === "" && bFiles === "" && cards === "" && apart
    && back.said === "signin-done" && wholeSet(asA, a, TEAM_A, "proposal-of-a") && asA.here === TEAM_A && T.relayMirrorOf(RT_A) === mirrorA && files() === "alpha.ec" && cardsOf(UD) === "a1" && waiting
    && seats.join() === [a, asB.key, a].join();
  return { ok, detail: brief({ first, b: [b.said, b.trips.length, named], asB, bFiles, cards, apart, back: back.said, asA, files: files(), waiting, seats: seats.map(x => x.slice(0, 6)), a: a.slice(0, 6) }) };
}
/* (ak2) A, B, A, B, each straight over the other, each let in to a team: both teams stand, each under its own key, and the place each leaves
   is freed under the key that held it. */
async function ownKeysTwiceScene(src) {
  const { r, T, UD, press, a } = await keyFlow(src);
  const b1 = await press(ACC_B), b = T.branchIdentity(false).key, g = T.get();
  if (b !== a) { g.teamPins[TEAM_B] = { keyId: "lead-of-b", public: crypto.randomBytes(32).toString("hex") }; g.teamKeys[TEAM_B] = { 1: Buffer.from("B's team key").toString("base64") }; T.persistDeskEnvelope(); }
  const pinB = JSON.stringify(deskDoc(UD).teamPins);
  const a1 = await press(SUB), asA = setNow(T, UD), b2 = await press(ACC_B), asB = setNow(T, UD), pinB2 = JSON.stringify(deskDoc(UD).teamPins);
  await until(() => (r.world.signouts || []).length >= 3, 3000);
  const outs = (r.world.signouts || []).map(x => JSON.parse(x).desk), seats = seatsOf(r.world);
  const ok = [b1, a1, b2].every(x => x.said === "signin-done" && x.trips.length === 2) && a !== b && wholeSet(asA, a, TEAM_A, "proposal-of-a") && wholeSet(asB, b, TEAM_B, "") && pinB === pinB2
    && seats.join() === [a, b, a, b].join() && outs.join() === [a, b, a].join() && keyFiles(UD).length === 2;
  return { ok, detail: brief({ said: [b1.said, a1.said, b2.said], trips: [b1, a1, b2].map(x => x.trips.length), asA, asB, seats: seats.map(x => x.slice(0, 6)), outs: outs.map(x => x.slice(0, 6)), files: keyFiles(UD) }) };
}
/* (ak3) THE POWER GONE AT ANY WRITE of B's sign-in over A: nothing the shell writes after that point lands. The next start has one account's
   key with that account's teams, never the two mixed, A's key and team are in a file whole, and A's next sign-in has all of it. */
async function ownKeyCutScene(src) {
  const bad = [];
  let steps = 0, sides = { a: 0, b: 0 };
  /* Each cut has a desk of its own, so several run side by side. */
  const cutAt = async k => {
    let n = 0, cut = false, armed = false;
    const WRITES = ["writeFileSync", "renameSync", "copyFileSync", "unlinkSync", "mkdirSync", "rmSync", "rmdirSync", "writeSync", "appendFileSync"];
    const fsWrap = real => new Proxy(real, { get: (o, key) => (WRITES.indexOf(key) < 0 ? o[key] : (...args) => {
      if (armed && (cut || ++n === k)) { cut = true; throw Object.assign(new Error("cut"), { code: "EIO" }); }
      return o[key](...args);
    }) });
    const ud = teamDesk(), w = worldOf(), mode = {}, b = browserOf(w, mode);
    const s = boot(src, { world: w, ud, lab: labOf(), store: { off: true }, fsWrap, browser: u => { setTimeout(() => { b.last = b.go(u).catch(() => {}); }, 1); } });
    const r = { shell: s, world: w, b, mode, e: { senderFrame: { parent: null, url: "file:///desk/engine/etiuda.html" }, returnValue: undefined } };
    await pressAgain(r, "microsoft");
    const a = s.T.branchIdentity(false).key;
    mode.sub = ACC_B;
    armed = true;
    await pressAgain(r, "microsoft").catch(() => {});
    armed = false;
    if (!cut) return false;
    steps++;
    /* A process cut off watches nothing more. */
    const live = s.T.get().storeSyncing, ch = live && live.channel();
    if (live) live.stop();
    if (ch) await ch.stop().catch(() => {});
    const next = boot(src, { world: w, ud, lab: labOf(), browser: u => { setTimeout(() => { b.last = b.go(u).catch(() => {}); }, 1); } }), T = next.T;
    if (T.deskSetSettle) T.deskSetSettle();
    const now = setNow(T, ud), mineA = now.key === a;
    const aside = keyFiles(ud).map(f => { try { return JSON.parse(fs.readFileSync(path.join(ud, "Previous account", f), "utf8")).set; } catch { return null; } });
    const kept = mineA ? wholeSet(now, a, TEAM_A, "proposal-of-a") : aside.some(x => x && x.branch.sign.pub === a && x.teamPins[TEAM_A] && x.teamKeys[TEAM_A]);
    const clean = mineA || (now.teams === "" && now.keys === "" && now.answer === "");
    sides[mineA ? "a" : "b"]++;
    mode.sub = SUB;
    r.shell = next;
    const heldA = !!T.signinState().held && T.signinView().signedIn && mineA;
    if (!heldA) await pressAgain(r, "microsoft");
    const then = setNow(T, ud);
    if (!kept || !clean || !wholeSet(then, a, TEAM_A, "proposal-of-a")) bad.push(k + ": " + brief({ kept, clean, mineA, now, then, said: T.signinView().said }));
    return true;
  };
  for (let k = 1, more = true; more && k < 400; k += 8) more = (await Promise.all(Array.from({ length: 8 }, (_, i) => cutAt(k + i)))).every(Boolean);
  return { ok: steps > 5 && sides.a > 0 && sides.b > 0 && bad.length === 0, detail: brief({ steps, sides, bad: bad.length, first: bad[0] }) };
}
/* (ak4) THE SECOND TRIP ANSWERING ANOTHER ACCOUNT than the one chosen at the first: today's failed sentence, and nothing of the desk, the
   sign-in or the sets changed, nothing sent to the service and no key kept. */
async function ownKeyOtherScene(src) {
  const { r, T, UD, press, a } = await keyFlow(src);
  const read = n => { try { return fs.readFileSync(path.join(UD, n), "utf8"); } catch { return null; } };
  const was = [read("desk.json"), read("signin.json"), read("store.json"), r.world.service.length, (r.world.signouts || []).length, keyFiles(UD).length].map(String), subs = [ACC_B, "sub-of-a-third"];
  const x = await press(() => subs.shift() || SUB);
  const now = [read("desk.json"), read("signin.json"), read("store.json"), r.world.service.length, (r.world.signouts || []).length, keyFiles(UD).length].map(String);
  const same = was.map((v, i) => v === now[i]), held = !!T.signinState().held && T.signinState().held.cert && T.signinView().works === true;
  return { ok: x.said === "signin-state" && x.trips.length === 2 && same.every(Boolean) && held && wholeSet(setNow(T, UD), a, TEAM_A, "proposal-of-a"), detail: brief({ said: x.said, trips: x.trips.length, same, held }) };
}

/* (ow4) A CATALOG FOLDER OTHERS REACH, holding A's catalogs: A signed out and B signed in, no word of B's seat, no listing sent and no list the
   page asks for names one of them, nor do the recents, though B's first look is still out (store/keys not yet answered). */
async function othersFolderUnseenScene(src) {
  const ud = fs.mkdtempSync(path.join(WORK, "ud-")), dir = path.join(ud, "OneDrive", "cats"), seen = [];
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(ud, "desk.json"), JSON.stringify({ kind: "etiuda-desk", schema: 1, keys: { eCatalogFolder: dir } }));
  const r = await signinFlow(src, { ud }), T = r.shell.T;
  fs.writeFileSync(path.join(dir, "alpha.ec"), ecText("alpha", "A's"));
  T.recordRecentCatalog(path.join(dir, "alpha.ec"));
  const rowsOf = rows => rows.filter(x => !x.builtIn).map(x => x.name).join();
  const now = async how => how + ":" + rowsOf(await r.shell.ipc.handle["etiuda:catalog-files"](r.e)) + ":" + T.get().recentCatalogs.map(f => path.basename(f)).join();
  const forA = await now("A");
  T.signinOutNow();
  T.setWindow({ isDestroyed: () => false, webContents: { id: 1, send: (ch, v) => {
    if (ch === "etiuda:signin" && v.signedIn && v.works) seen.push("word:" + rowsOf(T.listingRows()) + ":" + T.get().recentCatalogs.map(f => path.basename(f)).join());
    if (ch === "etiuda:catalog-listing" && T.signinState().held) seen.push("sent:" + rowsOf(v) + ":");
  } } });
  let go = null, at = false;
  r.world.file = null; r.mode.sub = "sub-of-another-person"; r.world.onRead = () => { at = true; };
  r.world.readGate = new Promise(a => { go = a; });
  const done = pressAgain(r, "microsoft"), asked = await until(() => at, 8000);
  await until(() => seen.some(x => x.startsWith("word")), 2000);
  const held = !!T.get().storeFlight && !T.get().storeNow, during = await now("asked");
  go(); await done;
  const after = await now("after"), there = fs.readdirSync(dir).join(), s = T.get().storeSyncing;
  if (s) s.stop();
  const all = Array.from(new Set(seen.concat(during, after)));
  const ok = forA === "A:alpha.ec:alpha.ec" && asked && held && all.indexOf("word::") >= 0 && all.every(x => /^[a-z]+::$/.test(x)) && there === "alpha.ec";
  return { ok, detail: brief({ forA, asked, lookHeld: held, seen: all, there }) };
}

/* (x6r) After a restart the button's channel opens the desk's folder when it is the only dated one under Set aside, or Set aside
   itself when more than one dated folder (including a hand-made one beside the desk's) exists; all removed, it answers gone; a name
   in store.json of another shape is ignored and opens nothing. (Moved from "opens the desk's" to "opens Set aside holding both",
   because more than one dated folder under Set aside must keep every folder one click away without ever opening a hand-made one.) */
async function openAfterRestartScene(src) {
  const r = await renewScene(src), T = r.shell.T, w = r.world, UD = r.shell.UD;
  const e = { senderFrame: { parent: null, url: "file:///desk/engine/etiuda.html" } };
  const restart = async () => { const s = boot(src, { ud: UD, world: w, lab: labOf() }); const got = await s.ipc.handle["etiuda:open-set-aside"](e); return { got, paths: s.openedPaths.slice(), aside: s.T.storeState().aside }; };
  const heldA = T.signinState().held;
  T.signinOutNow();
  seatAnother(T, w, heldA);
  const a1 = await startOf(T, UD);
  if (T.get().storeSyncTimer) clearTimeout(T.get().storeSyncTimer);
  const f1 = a1 && a1.folder ? a1.folder : "";
  const onlyOne = await restart();
  T.signinOutNow();
  T.signinState().held = heldA;
  const a2 = await startOf(T, UD);
  if (T.get().storeSyncTimer) clearTimeout(T.get().storeSyncTimer);
  const f2 = a2 && a2.folder ? a2.folder : "", root = path.join(UD, "Previous account");
  const decoy = path.join(root, "2099-12-31 23.59");
  fs.mkdirSync(decoy, { recursive: true });
  const many = await restart();
  fs.rmSync(f1, { recursive: true, force: true });
  fs.rmSync(f2, { recursive: true, force: true });
  fs.rmSync(decoy, { recursive: true, force: true });
  const gone = await restart();
  const elsewhere = path.join(UD, "elsewhere");
  fs.mkdirSync(elsewhere, { recursive: true });
  const st = storeJson(UD) || {};
  fs.writeFileSync(path.join(UD, "store.json"), JSON.stringify(Object.assign({}, st, { aside: "../elsewhere" })));
  const shaped = await restart();
  const name = p => (p ? path.basename(p) : "");
  const ok = !!f1 && !!f2 && f1 !== f2
    && onlyOne.got === true && onlyOne.paths.length === 1 && onlyOne.paths[0] === f1
    && many.got === true && many.paths.length === 1 && many.paths[0] === root
    && gone.got && gone.got.ok === false && gone.got.why === "gone" && gone.paths.length === 0
    && shaped.got && shaped.got.ok === false && shaped.got.why === "gone" && shaped.paths.length === 0 && shaped.aside === "";
  return { ok, detail: brief({ f1: name(f1), f2: name(f2), onlyOne: { got: onlyOne.got, paths: onlyOne.paths.map(name) },
    many: { got: many.got, paths: many.paths.map(name) }, gone: { got: gone.got, paths: gone.paths.map(name) },
    shaped: { got: shaped.got, paths: shaped.paths.map(name), aside: shaped.aside } }) };
}
/* (x6l) A LINK IS NO SET-ASIDE FOLDER: under Set aside an entry with the name store.json keeps, a link (a junction) to a folder elsewhere,
   as the file system's stand-in answers for it: followed it is a folder, unfollowed a link. Open this folder opens nothing and answers gone;
   a real folder of that name in its place is opened. Nothing real is linked. */
async function asideLinkScene(src) {
  const name = "2026-11-16 10.00";
  let linked = "";
  const fsWrap = real => new Proxy(real, {
    get(target, prop) {
      if (prop === "statSync") return (f, ...a) => (linked && String(f) === linked ? { isDirectory: () => true, isFile: () => false, isSymbolicLink: () => false } : target.statSync(f, ...a));
      if (prop === "lstatSync") return (f, ...a) => (linked && String(f) === linked ? { isDirectory: () => false, isFile: () => false, isSymbolicLink: () => true } : target.lstatSync(f, ...a));
      const v = target[prop];
      return typeof v === "function" ? v.bind(target) : v;
    }
  });
  const { UD, ipc, openedPaths } = boot(src, { fsWrap, store: { aside: name } });
  const e = { senderFrame: { parent: null, url: "file:///desk/engine/etiuda.html" } }, open = ipc.handle["etiuda:open-set-aside"];
  const root = path.join(UD, "Previous account"), at = path.join(root, name);
  fs.mkdirSync(root, { recursive: true });
  fs.writeFileSync(at, "");
  linked = at;
  const asLink = await open(e), pathsLink = openedPaths.slice();
  linked = "";
  fs.rmSync(at);
  fs.mkdirSync(at);
  const asFolder = await open(e), pathsFolder = openedPaths.slice();
  const ok = !!asLink && asLink.ok === false && asLink.why === "gone" && pathsLink.length === 0 && asFolder === true && pathsFolder.length === 1 && pathsFolder[0] === at;
  return { ok, detail: brief({ asLink, pathsLink: pathsLink.length, asFolder, pathsFolder: pathsFolder.map(p => path.basename(p)) }) };
}
/* (x6a) Open this folder when more than one set-aside exists: a kept failure then a success opens Set aside itself (both in the same run
   and after a restart), removing the named folder leaves Set aside opening itself (never the other folder directly), one set-aside opens
   its own dated folder, a hand-made dated folder beside it opens Set aside itself, and nothing there answers gone. */
async function openManySetAsidesScene(src) {
  let failing = false;
  const inAside = s => String(s).indexOf(path.sep + "Previous account" + path.sep) >= 0;
  const fsWrap = real => new Proxy(real, {
    get(target, prop) {
      if (prop === "renameSync") {
        return (from, to) => {
          if (failing && !inAside(from) && /beta\.ec$/i.test(String(from))) throw new Error("disk full");
          if (failing && inAside(from) && path.basename(String(from)) === "alpha.ec") throw new Error("disk full");
          return target.renameSync(from, to);
        };
      }
      const v = target[prop];
      return typeof v === "function" ? v.bind(target) : v;
    }
  });
  const r = await renewScene(src, { boot: { fsWrap } }), T = r.shell.T, w = r.world, UD = r.shell.UD;
  const e = { senderFrame: { parent: null, url: "file:///desk/engine/etiuda.html" } };
  const open = r.shell.ipc.handle["etiuda:open-set-aside"];
  const catDir = T.storeSyncFolder();
  fs.mkdirSync(catDir, { recursive: true });
  fs.writeFileSync(path.join(catDir, "alpha.ec"), Buffer.from("ALPHA_MANY\n"));
  fs.writeFileSync(path.join(catDir, "beta.ec"), Buffer.from("BETA_MANY\n"));
  const syncA = T.get().storeSyncing;
  if (syncA) { syncA.merge(); const c = syncA.channel(); if (c) { c.kick(); await c.idle(); } }
  const heldA = T.signinState().held;
  T.signinOutNow();
  seatAnother(T, w, heldA);
  failing = true;
  const a1 = await startOf(T, UD);
  failing = false;
  const f1 = a1 && a1.folder ? a1.folder : "";
  const afterKept = await open(e);
  const pAfterKept = r.shell.openedPaths.slice(-1)[0] || "";
  const a2 = await startOf(T, UD);
  if (T.get().storeSyncTimer) clearTimeout(T.get().storeSyncTimer);
  const f2 = a2 && a2.folder ? a2.folder : "", root = path.join(UD, "Previous account");
  const twoNow = await open(e);
  const pTwoNow = r.shell.openedPaths.slice(-1)[0] || "";
  const restart = async () => { const s = boot(src, { ud: UD, world: w, lab: labOf() }); const got = await s.ipc.handle["etiuda:open-set-aside"](e); return { got, paths: s.openedPaths.slice() }; };
  const twoRestart = await restart();
  fs.rmSync(f2, { recursive: true, force: true });
  const namedGoneOtherLeft = await restart();

  const rc = await renewScene(src), Tc = rc.shell.T, wc = rc.world, UDc = rc.shell.UD;
  const restartC = async () => { const s = boot(src, { ud: UDc, world: wc, lab: labOf() }); const got = await s.ipc.handle["etiuda:open-set-aside"](e); return { got, paths: s.openedPaths.slice() }; };
  const heldC = Tc.signinState().held;
  Tc.signinOutNow();
  seatAnother(Tc, wc, heldC);
  const ac = await startOf(Tc, UDc);
  if (Tc.get().storeSyncTimer) clearTimeout(Tc.get().storeSyncTimer);
  const fc = ac && ac.folder ? ac.folder : "", rootC = path.join(UDc, "Previous account");
  const oneControlNow = await rc.shell.ipc.handle["etiuda:open-set-aside"](e);
  const pOneControlNow = rc.shell.openedPaths.slice(-1)[0] || "";
  const oneControlRestart = await restartC();
  const handMade = path.join(rootC, "2099-12-31 23.59");
  fs.mkdirSync(handMade, { recursive: true });
  const withHandMade = await restartC();
  fs.rmSync(fc, { recursive: true, force: true });
  fs.rmSync(handMade, { recursive: true, force: true });
  const emptyDir = await restartC();
  fs.rmSync(rootC, { recursive: true, force: true });
  const noRoot = await restartC();

  const name = p => (p ? path.basename(p) : "");
  const ok = !!a1 && a1.ok === false && a1.kept === true && !!f1
    && !!a2 && a2.ok === true && !!f2 && f2 !== f1
    && afterKept === true && pAfterKept === f1
    && twoNow === true && pTwoNow === root
    && twoRestart.got === true && twoRestart.paths.length === 1 && twoRestart.paths[0] === root
    && namedGoneOtherLeft.got === true && namedGoneOtherLeft.paths.length === 1 && namedGoneOtherLeft.paths[0] === root
    && !!fc && oneControlNow === true && pOneControlNow === fc
    && oneControlRestart.got === true && oneControlRestart.paths.length === 1 && oneControlRestart.paths[0] === fc
    && withHandMade.got === true && withHandMade.paths.length === 1 && withHandMade.paths[0] === rootC
    && emptyDir.got && emptyDir.got.ok === false && emptyDir.got.why === "gone" && emptyDir.paths.length === 0
    && noRoot.got && noRoot.got.ok === false && noRoot.got.why === "gone" && noRoot.paths.length === 0;
  return { ok, detail: brief({ f1: name(f1), f2: name(f2), pAfterKept: name(pAfterKept), pTwoNow: name(pTwoNow),
    twoRestart: twoRestart.paths.map(name), namedGoneOtherLeft: namedGoneOtherLeft.paths.map(name),
    fc: name(fc), pOneControlNow: name(pOneControlNow), oneControlRestart: oneControlRestart.paths.map(name),
    withHandMade: withHandMade.paths.map(name), emptyDir: emptyDir.got, noRoot: noRoot.got }) };
}

/* (z14) THE ROW TOLD AND TRUE: a merge that keeps a version tells the page, so an open row says the conflict; a renewal that lost its
   refresh token (ask, nothing said) reads as a refused sign-in, not as "not connected yet"; and of two looks overlapping, the first
   ending leaves the row saying a look runs while the second still does. */
async function rowToldScene(src) {
  const r = await renewScene(src), T = r.shell.T, w = r.world;
  const sync = T.get().storeSyncing, ch = sync && sync.channel();
  if (ch) await ch.idle();
  let told = 0;
  T.setWindow({ isDestroyed: () => false, webContents: { send: ch2 => { if (ch2 === "etiuda:store") told++; } } });
  const before = told;
  if (sync) { sync.state().kept.push({ item: "k:eTheme", by: "k-" + "0".repeat(16), t: 5, h: "0".repeat(64) }); sync.merge(); }
  const keptTold = told > before;
  let open1, open2;
  w.grantGate = new Promise(a => { open1 = a; });
  let atGrant = new Promise(a => { w.onGrant = a; });
  const one = T.storeTurn();
  await atGrant;
  w.grantGate = new Promise(a => { open2 = a; });
  atGrant = new Promise(a => { w.onGrant = a; });
  const two = T.storeSetNow("on");
  await atGrant;
  open1();
  await one;
  await new Promise(a => setTimeout(a, 20));
  const during = T.storeView().line;
  open2();
  await two;
  if (T.get().storeFlight) await T.get().storeFlight;
  w.onGrant = null;
  w.grantDown = true;
  await T.storeTurn();
  if (T.get().storeFlight) await T.get().storeFlight;
  w.grantDown = false;
  const held = T.signinState().held;
  held.ask = true; held.said = "";
  const asked = T.storeView().line;
  const ok = keptTold && during === "checking" && asked === "signin-refused";
  return { ok, detail: brief({ keptTold, during, asked }) };
}

/* (z5) A LOST REFRESH TOKEN AND A REVOKED CERTIFICATE READ AS THE SIGN-IN'S: a look that finds no refresh token to open (lost at a
   renewal, ask) settles as the sign-in's refusal, so the row says signing in is refused, and
   nothing is tried again by itself; a certificate the service revoked, once the store certificate has ended, says the same, not a lapse. */
async function refreshLostScene(src) {
  const r = await renewScene(src), T = r.shell.T, w5 = r.world;
  const held = T.signinState().held;
  held.refresh = ""; held.ask = true; held.said = "";
  w5.signinHour = true; w5.signinAt = held.at = Date.now() - 2 * 60 * 60 * 1000;
  await T.storeTurn();
  if (T.get().storeFlight) await T.get().storeFlight;
  const now = T.get().storeNow, lost = T.storeView().line, again = !!T.get().storeAgainTimer;
  const r2 = await renewScene(src), T2 = r2.shell.T, h2 = T2.signinState().held;
  h2.revoked = { serial: 1, keys: [String(h2.cert && h2.cert.via && h2.cert.via.key ? h2.cert.via.key.pub : "")] };
  const onWhile = T2.storeView().line;
  T2.storeState().until = Date.now() - 1000;
  const revoked = T2.storeView().line;
  const ok = !!now && now.why !== "consent" && lost === "signin-refused" && !again && onWhile === "on" && revoked === "signin-refused";
  return { ok, detail: brief({ now: now && now.state + "/" + now.why, lost, again, onWhile, revoked }) };
}

/* (z7) A SIGN OUT TELLS THE PAGE THE STORE'S STATE: the page closes its account question only on a store tell (signin.js syncSay, any line
   but "ask"), so a sign out with the question open tells it, and the row it then reads is not shown. */
async function signoutToldScene(src) {
  const r = await renewScene(src), T = r.shell.T;
  let told = 0;
  T.setWindow({ isDestroyed: () => false, webContents: { send: ch => { if (ch === "etiuda:store") told++; } } });
  T.signinOutNow();
  const view = T.storeView();
  const ok = told > 0 && view.shown === false;
  return { ok, detail: brief({ told, shown: view.shown }) };
}

/* (z10) OFF WHILE THE FIRST LOOK IS OUT ACTS ON WHAT THAT LOOK FOUND: a computer holding no store keys at its start starts a look; the
   person turns sync off before it answers. Everywhere ends the store that look read (store/end posted, the row ended); This computer, its
   enrolment at the relay landing after the switch moved (before: its enrolment written to the folder), takes this computer off the relay's
   list once that enrolment lands, another computer holding all it synced. The look itself keeps nothing (s5). */
async function offFirstLookScene(src) {
  const hold = w => { let open = null; w.grantGate = new Promise(a => { open = a; }); const at = new Promise(a => { w.onGrant = a; }); return { at, open: () => open() }; };
  const settleOff = async T => { const a = T.get().storeOffAfter; if (a) await a; };
  const r = await renewScene(src), T = r.shell.T, w = r.world;
  T.storeState().keys = "";
  const g = hold(w), ends0 = endsPosted(w);
  const flight = T.storeTurn();
  await g.at;
  await T.storeSetNow("everywhere");
  g.open();
  await flight;
  await settleOff(T);
  let mark = false;
  try { const j = JSON.parse(w.file); mark = !!j && j.format === 1 && typeof j.rt === "string" && !Array.isArray(j.devices); } catch { mark = false; }
  const everywhere = { ended: endsPosted(w) > ends0, mark, keys: !!T.storeState().keys, line: T.storeView().line };
  const r2 = await renewScene(src), T2 = r2.shell.T, w2 = r2.world, me = r2.me;
  await heldElsewhere(src, T2, w2);
  T2.storeState().keys = "";
  const rt2 = JSON.parse(w2.file).rt, rows2 = w2.R.stores.get(rt2);
  rows2.del("dev:" + me.id);
  let open2 = null;
  w2.enrolGate = new Promise(a => { open2 = a; });
  const at2 = new Promise(a => { w2.onEnrol = a; });
  const flight2 = T2.storeTurn();
  await at2;
  await T2.storeSetNow("here");
  open2();
  await flight2;
  await settleOff(T2);
  const listed = !!rows2.get("dev:" + me.id);
  const here = { listed, keys: !!T2.storeState().keys, line: T2.storeView().line };
  const ok = everywhere.ended && everywhere.mark && !everywhere.keys && everywhere.line === "off" && here.listed === false && !here.keys && here.line === "off";
  return { ok, detail: brief({ everywhere, here }) };
}

/* A store as the desk's own state names it (store.cjs storeTag): never its relay team id in the clear. */
const tagOf = rt => crypto.createHash("sha256").update("etiuda-store-tag\n" + rt, "utf8").digest("hex").slice(0, 32);
/* (rm1) THE RELAY TOOK THIS COMPUTER OFF (here at the cap): the store's channel is told removed at its hello. It stops, the sync state and
   the mirror kept; one look says why (the row's removed line, its cause, said once, store.json keeping it); the next renewal's look asks
   the relay nothing; On here enrols it again, and it syncs. */
async function removedChannelScene(src) {
  const r = await renewScene(src), T = r.shell.T, w = r.world, UD = r.shell.UD, sync = T.get().storeSyncing;
  const ch = sync && sync.channel();
  if (ch) await ch.idle();
  const rt = w.file ? JSON.parse(w.file).rt : "", rows = w.R.stores.get(rt), me = r.me;
  rows.put("gone:" + me.id, Object.assign({}, rows.get("dev:" + me.id), { at: w.R.clock.now, ord: 1, cap: true }));
  rows.del("dev:" + me.id);
  for (const [k, s] of rows.list("ses:")) if (s && s.key === me.id) rows.put(k, Object.assign({}, s, { removed: true }));
  const c = sync && sync.channel();
  if (c) { c.kick(); await c.idle(); }
  const flight = T.get().storeFlight;
  if (flight) await flight;
  const n = T.get().storeNow, view = T.storeView(), kept = storeJson(UD) || {};
  const stopped = !!sync && !sync.running(), mirror = fs.existsSync(path.join(UD, "store", "mirror", rt)) && fs.existsSync(path.join(UD, "store", "sync.json"));
  const enrols = () => w.relayAt.filter(x => /\/enrol$/.test(x)).length, before = enrols();
  await T.signinRenewNow();
  const f2 = T.get().storeFlight;
  if (f2) await f2;
  const quiet = enrols() === before && T.storeView().line === "removed";
  await T.storeSetNow("on");
  const f3 = T.get().storeFlight;
  if (f3) await f3;
  const back = T.get().storeNow, after = storeJson(UD) || {};
  const ok = !!n && n.state === "paused" && n.why === "capped" && view.line === "removed" && view.why === "cap" && view.on === false && view.say === "capped"
    && kept.removed === tagOf(rt) + ":capped" && kept.removed.indexOf(rt) < 0 && stopped && mirror && quiet && !!back && back.state === "on" && !!rows.get("dev:" + me.id) && !after.removed && T.storeView().line === "on";
  return { ok, detail: brief({ look: n && n.state + "/" + n.why, line: view.line + "/" + view.why + "/" + view.on, say: view.say, kept: kept.removed === tagOf(rt) + ":capped", stopped, mirror, quiet,
    back: back && back.state, enrolled: !!rows.get("dev:" + me.id), clearedAfter: !after.removed, lineAfter: T.storeView().line }) };
}

/* (rm2) A POLICY HOLDING SYNC ON STANDS FOR THE PERSON'S ON: a managed computer (PersonalStore on), taken off at the cap, whose switch the
   person cannot move, enrols again at its next renewal's look and syncs; nothing is left kept as removed. */
async function removedHeldScene(src) {
  const r = await renewScene(src, { boot: { policyText: regText({ PersonalStore: "on" }) } }), T = r.shell.T, w = r.world, UD = r.shell.UD, me = r.me;
  const rt = w.file ? JSON.parse(w.file).rt : "", rows = w.R.stores.get(rt);
  const held = T.storeView().held === true;
  rows.put("gone:" + me.id, Object.assign({}, rows.get("dev:" + me.id), { at: w.R.clock.now, ord: 1, cap: true }));
  rows.del("dev:" + me.id);
  T.storeState().removed = tagOf(rt) + ":capped";
  await T.signinRenewNow();
  const f = T.get().storeFlight;
  if (f) await f;
  const n = T.get().storeNow, kept = storeJson(UD) || {};
  const ok = !!rt && held && !!n && n.state === "on" && !!rows.get("dev:" + me.id) && !kept.removed && T.storeView().line === "on";
  return { ok, detail: brief({ held, look: n && n.state + "/" + n.why, enrolled: !!rows.get("dev:" + me.id), removedKept: kept.removed || "", line: T.storeView().line }) };
}
/* (rm3) A SIGN OUT LETS GO OF A REMOVAL: store.json keeps no removed once the person signs out, so the next sign-in's look asks again. */
async function removedSignoutScene(src) {
  const r = await renewScene(src), T = r.shell.T, w = r.world, UD = r.shell.UD;
  const rt = w.file ? JSON.parse(w.file).rt : "";
  T.storeState().removed = tagOf(rt) + ":capped";
  const before = T.storeState().removed === tagOf(rt) + ":capped";
  T.signinOutNow();
  const after = storeJson(UD) || {};
  const ok = !!rt && before && !after.removed;
  return { ok, detail: brief({ keptBefore: before, keptAfter: after.removed || "" }) };
}

/* (z6) A LOOK MORE THAN AN HOUR AFTER THE LAST SIGN-IN RENEWS IT FIRST: the service grants a store only to a desk it saw sign in within
   the hour. A look whose last reached sign-in is two hours old renews it, then is granted and is on; with the provider out (the renewal
   unreached), the refusal is a look tried again within minutes, not a day, and the row says the service was not reached. */
async function signinHourScene(src) {
  const r = await renewScene(src), T = r.shell.T, w = r.world;
  w.signinHour = true;
  const age = () => { w.signinAt = Date.now() - 2 * 60 * 60 * 1000; T.signinState().held.at = w.signinAt; };
  age();
  const before = w.service.length;
  await T.storeTurn();
  if (T.get().storeFlight) await T.get().storeFlight;
  const renewed = w.service.slice(before).some(b => { try { return !!JSON.parse(b).idToken; } catch { return false; } }), first = T.get().storeNow;
  age();
  w.tokenDown = 503;
  await T.storeTurn();
  if (T.get().storeFlight) await T.get().storeFlight;
  const second = T.get().storeNow, again = !!T.get().storeAgainTimer, line = T.storeView().line;
  w.tokenDown = 0;
  const ok = renewed && !!first && first.state === "on" && !!second && second.why === "unreached" && again && line !== "refused";
  return { ok, detail: brief({ renewed, first: first && first.state + "/" + (first.why || ""), second: second && second.state + "/" + (second.why || ""), again, line }) };
}

/* (z11) NO MERGE WHILE NO ACCOUNT IS SEATED: a change on the desk arms the merge a moment later; a sign out clears it, and a change made
   signed out arms none, so nothing made signed out enters the earlier account's sync state or mirror. */
async function signedOutScene(src) {
  const r = await renewScene(src), T = r.shell.T, UD = r.shell.UD;
  const ch = T.get().storeSyncing && T.get().storeSyncing.channel();
  if (ch) await ch.idle();
  T.patchDesk(JSON.stringify({ eTheme: "dark" }));
  const armed = !!T.get().storeSyncTimer;
  T.signinOutNow();
  const cleared = !T.get().storeSyncTimer;
  const syncText = () => { try { return fs.readFileSync(path.join(UD, "store", "sync.json"), "utf8"); } catch { return ""; } };
  const before = syncText();
  T.patchDesk(JSON.stringify({ eUiLang: "pl" }));
  T.storeSyncSoon();
  const none = !T.get().storeSyncTimer;
  await new Promise(a => setTimeout(a, 2300));
  const same = syncText() === before;
  const ok = armed && cleared && none && same;
  return { ok, detail: brief({ armed, cleared, none, same }) };
}


/* (z2) A FIELD TAKEN BEHIND THE PAGE IS NOT THE PERSON'S REMOVAL: two computers of one person on one store (two shells on one world).
   B adds an edit to one card of a layer; A's page, owing a write of that layer (a star) when A's merge takes B's edit, ignores the tell
   and its whole-key write lands after it. B's edit stands on both and A's star too, nothing kept. Then A's page takes the tell, and the
   person removes B's edit here: that removal reaches B. A key the shell cleared whole (as Start from my account does) under a page
   owing it stays cleared after the page's write lands, and the page, told again, takes the clear; its next write is kept. */
async function takenFieldScene(src) {
  const r = await renewScene(src), T = r.shell.T, w = r.world, UD = r.shell.UD;
  const bBoot = boot(src, { world: w, held: true, lab: labOf() }), Tb = bBoot.T;
  Tb.branchIdentity(true);
  await Tb.signinRenewNow();
  if (Tb.get().storeFlight) await Tb.get().storeFlight;
  await T.storeTurn();
  if (T.get().storeFlight) await T.get().storeFlight;
  const run = async s => { if (!s) return; s.merge(); const c = s.channel(); if (c) { c.kick(); await c.idle(); } };
  const syncA = T.get().storeSyncing, syncB = Tb.get().storeSyncing;
  const packOf = UDx => { try { return JSON.parse(JSON.parse(deskText(UDx)).keys.ePack || "null"); } catch { return null; } };
  /* A's page, standing in for src/modules/storage.js: its copy, the key it owes, the tell it took per key, and every tell sent it. */
  const tells = [], page = { map: {}, took: {}, owes: false };
  T.setWindow({ isDestroyed: () => false, webContents: { send: (ch, text, n) => { if (ch === "etiuda:desk-synced") tells.push([JSON.parse(text), n]); } } });
  const ev = { sender: { id: 41, once: () => {} }, senderFrame: { parent: null, url: "file:///C:/Etiuda/engine/etiuda.html" } };
  page.map = JSON.parse(r.shell.ipc.on["etiuda:desk"](ev) || (ev.returnValue || "{}")) || {};
  if (!page.map || typeof page.map !== "object") page.map = {};
  const take = () => { while (tells.length) { const [keys, n] = tells.shift(); if (page.owes) continue; for (const k of Object.keys(keys)) { if (keys[k] === null) delete page.map[k]; else page.map[k] = keys[k]; if (Number.isSafeInteger(n)) page.took[k] = n; } } };
  const send = async keys => {
    const out = {}, took = {};
    for (const k of keys) { out[k] = page.map[k] === undefined ? null : page.map[k]; if (page.took[k] !== undefined) took[k] = page.took[k]; }
    return r.shell.ipc.handle["etiuda:desk-patch"](ev, JSON.stringify(out), JSON.stringify(took));
  };
  const settle = async () => { for (let i = 0; i < 3; i++) { await run(syncA); take(); await run(syncB); } };
  page.map.ePack = JSON.stringify({ overrides: { c0: { t: "base" } } });
  await send(["ePack"]);
  await settle();
  const shared = !!packOf(bBoot.UD) && !!packOf(bBoot.UD).overrides && !!packOf(bBoot.UD).overrides.c0;
  Tb.patchDesk(JSON.stringify({ ePack: JSON.stringify({ overrides: { c0: { t: "base" }, c1: { t: "from B" } } }) }));
  await run(syncB);
  page.owes = true;
  page.map.ePack = JSON.stringify({ overrides: { c0: { t: "base" } }, favourites: ["c2"] });
  await run(syncA);
  take();
  page.owes = false;
  await send(["ePack"]);
  await settle(); await settle();
  const one = { a: packOf(UD), b: packOf(bBoot.UD) };
  const both = p => !!p && !!p.overrides && !!p.overrides.c1 && p.overrides.c1.t === "from B" && Array.isArray(p.favourites) && p.favourites.indexOf("c2") >= 0;
  const keptOne = syncA.state().kept.length + syncB.state().kept.length;
  /* The page took the tells since; the person removes B's edit here. */
  take();
  const p = JSON.parse(page.map.ePack || "{}");
  if (p.overrides) delete p.overrides.c1;
  page.map.ePack = JSON.stringify(p);
  await send(["ePack"]);
  await settle(); await settle();
  const two = { a: packOf(UD), b: packOf(bBoot.UD) };
  const gone = q => !!q && !!q.overrides && !q.overrides.c1 && !!q.overrides.c0;
  const keptTwo = syncA.state().kept.length + syncB.state().kept.length;
  /* Cleared whole by the shell under a page owing the key: the clear stands, the page is told again and takes it, its next write kept. */
  page.owes = true;
  page.map.eCatOrder = JSON.stringify(["mine"]);
  if (T.patchDesk(JSON.stringify({ ePack: null }))) T.deskSyncedTell({ ePack: null });
  take();
  page.owes = false;
  await send(["ePack", "eCatOrder"]);
  const cleared = packOf(UD) === null;
  await new Promise(a => setImmediate(a));
  take();
  page.map.ePack = JSON.stringify({ favourites: ["c9"] });
  await send(["ePack"]);
  const after = packOf(UD), retold = page.map.ePack !== undefined && page.took.ePack !== undefined;
  const ok = shared && both(one.a) && both(one.b) && keptOne === 0 && gone(two.a) && gone(two.b) && keptTwo === 0 && cleared && !!after && Array.isArray(after.favourites) && after.favourites[0] === "c9";
  return { ok, detail: brief({ shared, one: { a: one.a, b: one.b }, keptOne, two: { a: two.a && two.a.overrides, b: two.b && two.b.overrides }, keptTwo, cleared, after, retold }) };
}

const LEGS = [
  /* d4h, before the relay's list: "This computer leaves the store's list: the relay withdraws its key and the folder's file names it no more, under the last look's store certificate, nothing left owed" */
  ["d4h", leaveScene, "This computer leaves the store's list: the relay withdraws its key by this computer's own signed leave, the row left as it was, no grant asked, nothing left owed"],
  /* d4i, before the relay's list: "the relay not reached at This computer: the folder's file leaves it out at once, the keys kept sealed as owed, and the next seated renewal has the relay withdraw it" */
  ["d4i", leaveOwedScene, "the relay not reached at This computer: the keys kept sealed as owed, the row left as it was, and the next seated renewal has the relay withdraw it, no grant asked"],
  ["rm2", removedHeldScene, "a managed computer whose policy holds sync on, taken off at the cap, enrols again at its next renewal's look and syncs, nothing kept as removed"],
  ["rm3", removedSignoutScene, "a sign out lets go of a removal kept in store.json"],
  ["rm1", removedChannelScene, "the relay takes this computer off: its channel, told removed, stops with the sync state and mirror kept; one look says why, once, and keeps it; the next renewal asks the relay nothing; On here enrols it again"],
  ["d4j", roomSeatScene, "the row says full once a write is refused as team-size and on once one is taken, and no seat where the renewal is refused for want of one; a freed seat is the sign-in's"],
  ["d4k", endNeverScene, "a store/end refused as malformed (400) ends the retry: This computer only, nothing owed, one line in the trace, no renewal posts it again"],
  ["d4l", endSigninScene, "a store/end refused for want of a sign-in (403) stays owed and Off everywhere: posted at each renewal while signed in, never signed out, ended by the 200 that follows"],
  ["d4g", owedScene, "a store/end the service did not answer is kept sealed, the row says so, and the next renewal posts it again; answered, the line and the mark are gone"],
  ["m0", s => markFailScene(s, "browser"), "Off everywhere whose end of the account's keys wants a sign-in in the browser: the row says off here and not yet everywhere, waiting for that sign-in; nothing recreated; ended once it is taken"],
  ["m1", s => markFailScene(s, "down"), "Off everywhere with the licence service unreached: the row says off here and not yet everywhere; no look, renewal or restart makes a new store; the row is ended at the renewal once it answers, and the row says off"],
  ["m2", s => markFailScene(s, "refused"), "Off everywhere refused by the licence service: the row says so; nothing recreated across looks, renewals and a restart; ended at a later renewal, and the row says off"],
  ["m3", s => markFailScene(s, "throw"), "Off everywhere whose request throws: the row says not yet everywhere; nothing recreated across looks, renewals and a restart; ended at a later renewal, and the row says off"],
  ["m4", markLandsScene, "an Off everywhere ended at once says off, leaves the row ended and keeps nothing owed (the control)"],
  ["m5", markOnAgainScene, "turning sync On again by the person's own act clears the end owed: the store's keys back, a later Off here says off, and no renewal ends the row over the keys"],
  ["m6", markOtherFileScene, "an end owed is not made of a row that names another store by then, and the debt is cleared"],
  ["d4f", switchScene, "the first look that made the store says on once; Everywhere posts store/end signed by this desk and ends the row; On makes a new store over it; This computer forgets the keys and ends nothing"],
  ["a1", scopesOnScene, "sync on or off, each provider's authorize address and refresh form ask for nothing of the person's files; a managed computer with PersonalStore unset is off, set on is on"],
  ["a2", widerScene, "a sign-in granted more than today asks, as one from before was, is seated with one browser page, renews on the smaller request, and its store is on"],
  ["b", lookScene, "a seated quiet renewal is followed by the look: the person's row made at the licence service, this desk enrolled at the relay, the store certificate kept"],
  ["c", secretsScene, "the store's keys reach the licence service's store/keys alone: no file holds them unsealed, no trace line and no other body to the licence service or the relay"],
  ["e", relayScene, "a store is made at production's relay, or at the one of the trusted relays a sign-in lab names; a lab naming another is refused whole"],
  ["gn", renewGrantScene, "a look after the one that made the store hands the relay its new grant alone, and the relay's row runs to that grant's end"],
  ["d", doorScene, "the licence service's door takes signin/desk, signout/desk, store/grant and store/end of its own host, and refuses every other route"],
  ["g", syncScene, "the look that is on starts the store's sync: a desk key that follows reaches the relay sealed, one that does not stays out, and a sign out stops it"],
  ["gc", conflictsScene, "the versions the sync keeps for the person's choice are the row's conflict count: one kept reads conflict, none or one written over since reads on"],
  ["gv", keptOtherScene, "a version the sync kept is listed from its copy to the engine's frame alone and put in use by its press, and the one it replaced is listed and taken back the same way"],
  ["gk", conflictOpenedScene, "a conflict's notice ends once the page tells the shell what it drew, on the engine's own channel alone: the kept version and its copy stay, the mark is kept in sync.json, and a version kept after it is a new notice"],
  ["gs", switchStopScene, "This computer and Everywhere stop the store's sync at once, the relay unreached, not at the next look"],
  ["gr", roomWireScene, "a write the store's relay refuses for its room turns the row full, and the next write it takes turns it on"],
  ["grr", roomRestartScene, "a full store survives a restart, is cleared by a write taken, a sign out or an account change, is never shown to another account, and a store.json another program holds makes the start wait, a corrupt one is none, and neither claims full"],
  ["jp", pristineScene, "the store's sync names the shipped sample untouched in the person's folder by its bytes, this edition and the one before it, and a copy with one byte changed as the person's own"],
  ["rv", removalVolumeScene, "a catalog another computer removed, the catalog folder on another volume than the profile: copied aside and unlinked; an unlink that fails leaves it where it was, the copy gone, the removal not taken as applied"],
  ["k7", keepFirstScene, "a merge's copy is kept before what it copies is replaced: a copy that cannot be kept leaves the catalog and the layer as they were, answered not applied, a key with no copy put in place; a catalog write failing after its copy is kept leaves the file as it was; both succeeding, the later is in place and the earlier kept"],
  ["t7", againScene, "a look the licence service did not answer is tried again by itself at 1, 2, 4, 8, 16, 32 and 64 minutes, then no more, until a look from outside; back, it is on and nothing waits; a refusal is not tried again, and the switch turned off, a sign out and a quit leave no timer"],
  ["t7v", againViewScene, "the row is told a passing failure as again, with the reason and the try's own time, while a try is set, and as spent once the tries are spent; nothing of a key, a token, a store or an address"],
  /* rf was: "a refusal by the licence service (another's store, a fresh sign-in wanted) or by the relay is told as refused ..."; the clock's stale joins the service's. */
  ["rf", refusedViewScene, "a refusal by the licence service (another's store, a fresh sign-in wanted, this computer's clock out) or by the relay is told as refused with its reason, the relay's only as relay, and no short try is set"],
  ["lk", lookingScene, "the page is told when a look begins and ends; while it runs the row says first where no look has had sync on here, checking after; a start before its renewal, nothing looked at, says unconnected, with no date where no look ever found sync on"],
  ["ps", pausesScene, "a renewal refused at the service leaves sync on its current certificate, the row on; that certificate ended, signing in refused; no refusal, a lapse under three days lapsed and one of three or more the dated pause"],
  ["e7", anewScene, "turned off everywhere from another computer, policy holding sync on: a new store from what is on this computer, the row saying so; nothing on the desk lost, nothing asked of the ended store, its mirror as it was; with nothing holding the switch, off as before"],
  ["lg", ledgeredScene, "the row tells the page whether this account's sync state holds a ledger that will merge: false before a first merge, true after"],
  ["lw", endedWhoScene, "after Off everywhere, an account taking store.json that named none keeps the ended mark until its store is adopted, and the ended store's ledger is set aside then"],
  ["le", endedOrderScene, "On again after Off everywhere, the sync's turn stopped before it sets the ended store's ledger aside: the ended mark stays in store.json, and the next look sets the ledger aside and lets the mark go"],
  ["t12", offlineStartScene, "a desk starting with its certificate standing and neither the provider nor the service reached loads its sync with what it keeps, the row saying the service is not reached and the look tried again by itself, which it is; the address back, the next try turns the store on and the sync runs"],
  ["hk1", handedScene, "a sign-in in the browser handed the key of the one team it offers joins at that team's door by itself and opens the team's catalog while the request waits; the key is in the desk's envelope sealed, and in no other file, the sign-in's state, a line or a request"],
  ["hk2", handedPickScene, "two teams offered and one's key handed: the key kept, nothing joined, the pick the person's"],
  ["hk3", s => handedNotScene(s, "renewal"), "a quiet renewal's answer takes no team key and joins nothing"],
  ["hk4", s => handedNotScene(s, "member"), "a desk on the team that holds the key takes none: its keys come from the relay"],
  ["hk7", handedOlderScene, "a desk on the team holding an older key keeps the newer one, and that is no join"],
  ["rk", replacedKeysScene, "the copy's keys replaced from another computer while this desk holds changes it never sent: it waits for a sign-in, never off, and after it the changes reach the new store and the person's other computer, none the old store"],
  ["hk5", s => handedNotScene(s, "left"), "a team the person left on this computer is not joined again by a sign-in"],
  ["hk6", s => handedNotScene(s, "unsigned"), "a key for a team whose door the answer does not name is not taken"],
  ["t1", outageScene, "the licence service answering store/keys 503 or 429, or not at all, refuses nothing: the look says unreached and is tried again, keys kept or not, and the store is on once it answers, the same row"],
  ["gm", madeOutageShellScene, "a store made while the licence service was out is named in store.json and made at the relay as the replacement once the service answers"],
  ["w1", s => anotherScene(s, "look", true), "person A synced and signed out, which leaves no store keys here; person B seated on the same profile with no row: B's look writes nothing of A's K or S into B's row, and makes B's own store once A's content is set aside (x1)"],
  ["w1d", s => anotherScene(s, "look", false), "the same where B signs in straight over A's sign-in"],
  ["w2", s => anotherScene(s, "leave", false), "a This computer A left owed is not answered with A's keys while B is seated"],
  ["w3", s => anotherScene(s, "owed", false), "a store/end A left owed is not posted while B is seated"],
  ["w4", lookOutScene, "a look of A's still out when B is seated seals nothing here for B and writes nothing more to the row"],
  ["s5", switchMidLookScene, "the switch turned off while a look is out: once answered the look keeps no key, calls the relay no more, leaves the relay's list without this desk, starts no sync and the row says Off; turned off and on again, On starts a look of its own, which turns the store on"],
  ["x1", s => heldScene(s, true), "A synced and signed out; B seated on the same profile: B's first look sets A's content aside by itself (desk.json, store.json and the store's state byte for byte in a dated folder) and B starts from its own account: its own store made, the page told once, nothing of A's content or keys in any relay call or in B's folder, A's keys gone from the desk"],
  ["x1d", s => heldScene(s, false), "the same where B signs in straight over A"],
  ["x1u", switchUnseatedScene, "review 11: A synced on two computers; on one, B signs in through the shell's own handler and the service gives B no seat: with nothing reading the sync row and only the channels' own cycles running, that computer's sync is stopped and A's keys gone from store.json, and nothing crosses either way"],
  ["x1n", switchUnreachedScene, "A synced on two computers; B signs in on one while the licence service cannot be reached: no switch, A held with its certificate, no signout owed, no signin/desk for B, A's keys and sync whole, and A's sync still crosses both ways by the channels' own cycles"],
  ["x4", recordScene, "with B seated over A's content store.json names B's account as the state's and as last seated, owing no answer; B's sign-out deletes nothing of the store's state, mirror or desk.json but the signed-in account's own name and address; A back starts in turn, and is the state's"],
  ["x5", returnScene, "A synced; B seated edits the desk and signs out; A back is not the account last seated, so it starts from its own account as B did: B's edit is set aside with the rest, A's store is looked at and merged as A's own"],
  ["x2", sameBackScene, "the ordinary case: the same account signed out and back finds its store on, the same store, its sync running, nothing asked"],
  ["x3", backScene, "A turned sync off here, signed out; B came and went; A back finds its switch off as it left it, nothing looked at; left on, A's own store is on and syncing; B's content set aside both times"],
  ["x3c", countsScene, "A's counts of use go aside with A, over each catalog and loose: B sees none of them, A back finds A's own and no mixture, and B's are in the folder set aside as B left"],
  ["x3d", countsPairScene, "counts tried again on a desk whose Stats have counted anew: neither Stats nor Days of that layer is put back, so no day is read against another's ids, and A's folder stays"],
  ["x6j", answerMineJoinsScene, "the earlier account's ledger and kept list never reach the new account's store: a catalog A removed that B's other computer holds stays there through every merge, reaches this desk, and no kept version of A's is here"],
  ["x6b", answerMineOwnScene, "the account whose state it is keeps its own switch and owed store/end when another account's set-aside did not finish: A's return finds its content where it was and sets none of it aside, its switch stays off, the row says ending, nothing is looked at, and the next renewal posts the store/end"],
  ["x6s", answerStartScene, "a second account's first look sets aside desk.json, store.json, userData/store and own .ec files byte for byte (team folders untouched), clears synced desk keys, uploads none of it, loads this account's own store, and A's return sets B's content aside in its turn and brings A's back, its folder gone (before what was set aside came back, the second lay beside the first)"],
  ["x6sn", answerStartNewAccountScene, "a second account with no store yet: A's content is set aside and B's store is made empty with nothing of A's uploaded"],
  ["x6f", answerStartRollbackScene, "a failure halfway during set-aside puts back everything moved, leaves no half-made folder, keeps the desk held and says so, and the page is told of no working sign-in while it is; the next look tries again and, the move now succeeding, starts from this account, its sign-in told; while held, the view says another's work is here and no folder is given to save it, the desk's recorded owner telling where store.json names nobody, as A alone is given one, A's own id unreadable or not"],
  ["x6w", answerNeighboursScene, "after the set-aside, A's keys, owed leave and owed store/end still never reach B"],
  /* RETIRED (etiuda:open-set-aside removed after the set-aside notice was dropped): x6o, x6r, x6l, x6a. */
  ["sa1", cameBackScene, "what was set aside of A's comes back when A is seated again, the relay unreached or not: catalogs, cards, settings, the loaded and kept catalogs, the floors; A's later edits from another computer stand over A's older unsent ones, kept as a version, and what was never sent reaches it; B and A in turn lose nothing, mix nothing and leave one folder"],
  ["sa2", olderFoldersScene, "folders made before their owner was kept: one naming A alone comes back, an older one of A's adds what the desk lacks and keeps what differs, once; one naming two accounts, none, one damaged and another account's stay byte for byte"],
  ["sa3", everyStepScene, "a stop or a failure at each write of A's content going aside and B's coming back: whichever account is seated next, each in turn finds all of its own, its switch as it left it and nothing of the other's"],
  ["sa4", leftFolderScene, "a catalog folder others reach, by its path, its real place or as the default, is left as it is and not shown to B: the desk reads a folder of B's own, nothing of A's listed, recent or still taken, B's sync working there; A back finds the folder, its list and its sync"],
  ["sa10", teamForBothScene, "a relay team's catalogs show to both accounts, its mirror moved by neither, while A's own folder others reach shows to A alone"],
  ["sa11", src => everyStepScene(src, true), "a stop at each write of B taking the place of A, whose folder others reach: each in turn reads its own folder with all of its own, and A's is never touched"],
  ["sa12", turnAgainScene, "a desk still reading the folder another account's catalogs are in turns to the seated account's own at its next look"],
  ["sa8", src => syncedPlaceScene(src, "iCloudDrive", "cats"), "catalogs in a folder iCloud Drive syncs stay there when another account is seated"],
  ["sa9", src => syncedPlaceScene(src, "Box", "cats"), "catalogs in a folder Box syncs stay there when another account is seated"],
  ["sa5", waitingFilesScene, "each account reads the folder it chose, whatever the other chose since; catalogs whose folder does not answer wait, never read as removed, and are back once it does"],
  ["sa6", replyNameScene, "the reply name filled from one account's sign-in is never the other's, and a typed one comes back to the person who typed it"],
  ["sa7", sharedComputerScene, "a managed, pooled computer people share, sync off by policy: each person in turn finds their own and nothing of the other's, and nothing leaves it"],
  ["ct1", tabsAsideScene, "A's open conversation goes aside sealed when B signs in, B's page sees none of it, and A's return has it, with the desk open throughout and with it quit before each sign-in"],
  ["ct6", typingAsideScene, "an editor's unsaved typing and a Quick facts draft go aside sealed with their person, B's page is handed none of it and A back is handed it, a quit between or not; a quit while signed in keeps the conversations and not the typing"],
  ["ct7", typingKilledScene, "typing is on the disk after a pause, sealed and with no conversation, and a desk ended with no close hands it back at its next start; it is gone once saved or by a close confirmed, which keeps only what waits for another catalog, no other account is handed it, and a file that does not open is put by"],
  ["ct8", typingWaitsScene, "typing kept is left in place by a start with nobody seated and handed to its owner at theirs, another account's start in between included, and comes back once where it was sealed with the conversations too"],
  ["ct9", typingLateSeatScene, "a desk started with nobody seated keeps what is typed once someone signs in, and hands it back after it is ended with no close"],
  ["ct2", tabsUnopenedScene, "a conversation whose seal does not open stays in A's folder, which is not removed, and comes back at the first load that opens it"],
  ["ct3", tabsLimitScene, "conversations set aside 29 days come back, at 30 days they alone are removed and the page is told once, and a time unread or ahead counts from now"],
  ["ct4", tabsLeftScene, "a sign-in that ends seals the open conversations at once: a close loses none, the same person has the page's own, another's set-aside takes the one copy and its count, the close question leaves them out, and the 30th day takes them from the page"],
  ["ct5", tabsCopyFailScene, "the copy of a conversation left by A that cannot be set aside at B's sign-in stays where it was: B is handed none of it, and A back finds it"],
  ["fl1", flagsAsideScene, "A's flags to the lead and their answers are off the desk once B is seated, and back when A is"],
  ["sa13", ownFolderScene, "catalogs an account left in the desk's own folder before it chose another go aside with it, show to nobody else and come back there, another's Reset in between included"],
  ["rs1", resetKeepsScene, "B's Reset, the sign-in gone while it waits and its first pass stopped partway, keeps A's set-aside work and versions and whatever names no owner, and takes B's own earlier set; A signing in on the fresh desk has it all back, and A's unsent work syncs"],
  ["rs2", resetSignedOutScene, "signed out the shell refuses a Reset: nothing is staged and nothing changes"],
  ["rs8", resetOthersScene, "another account's work still in place, its set-aside failing, is no Reset's to take: refused with a reason of its own, everything as it was; once it can be put aside the Reset does so and goes on"],
  ["rs9", resetRetryScene, "a Reset left unfinished and tried again once another account's work is on the desk takes nothing of it"],
  ["rs5", resetCopyScene, "after a Reset the synced copy comes back with the sign-in on the person's only computer, and what another had not yet taken reaches it; where another holds everything, this one leaves the relay's list"],
  ["rs4", resetUnsentScene, "a Reset's first Confirm sends what waits and goes on once it has arrived; with something known to wait, or where the desk cannot tell, it removes nothing until the person has read which, and then goes on; sync off holds nothing, and a deleted copy is never promised"],
  ["so1", signoutSendsScene, "a press of Sign out sends what has not synced first, for six seconds at most where nothing answers, and waits for nothing with no network or nothing to send; two presses sign out once"],
  ["so2", signoutQuitScene, "a quit while a sign-out still sends finishes the sign-out at once, and the next start is signed out"],
  ["so3", signoutKeepsScene, "what a sign-out could not send stays for that account while another is seated, and its next sign-in here sends it"],
  ["so4", signoutAsksScene, "a Sign out whose send failed asks first with the number of changes that wait, a quit leaves the account signed in, and once they are sent nothing more is asked"],
  ["so5", signoutUnknownScene, "with sync on and what waits unknown Sign out asks without a number, and with sync off it asks nothing"],
  ["so6", signoutLooksScene, "while the Sign out question stands a look signs nothing out: the number follows, and once everything was taken it answers sent"],
  ["so7", signoutBusyScene, "the Sign out question's Sign out signs out while a sign-in is under way"],
  ["so8", signoutFirstBusyScene, "a first press of Sign out while a sign-in is under way cancels it and then does as any press"],
  ["so9", signoutOffScene, "sync turned off while the Sign out question stands keeps its last number and signs nothing out"],
  ["so10", signoutLateSeatScene, "a sign-in the Sign out stopped waiting for frees its place only where that account is not signed in again, and owes a release with no answer"],
  ["so11", signoutOtherScene, "somebody who signs in while Sign out waits is not signed out by it"],
  ["rs6", offCopyScene, "sync turned off on the person's only computer keeps its work in reach: on again here as the same one place, on a new computer, and here after a Reset; where another holds everything, this one leaves the relay's list"],
  ["rs7", offUnreadScene, "a computer whose own place cannot be read, or whose catalog the other only names, stays on the relay's list as sync turns off"],
  ["rs10", comeBackScene, "a computer that left the relay's list and came back sends its place again, so with the other turned off a new one still finds everything"],
  ["wl1", wholeScene, "a Reset counts on another computer only once it has said the relay holds its whole place, one put back and one just added alike, and never with a catalog its place lacks; where the list moves at every try it stops with nothing removed, and one that cannot be staged leaves the sync on"],
  ["rs3", resetApartScene, "a default folder holding another account's catalogs is not emptied by this person's Reset; the same folder theirs, it is"],
  ["mk1", managedEndedScene, "a managed computer nobody shares refuses another account through a lapse, a licence ended and a service not reached, and takes one once the service ended the sign-in, freed, without a role or removed: the first one's work aside, and back with it"],
  ["ow1", ownerStaysScene, "whose desk it is stays with the computer: not cleared by a set-aside, not brought back over the one that stands or where none does, and named in no tell"],
  ["ow2", quitBetweenScene, "a sign out, a quit and another account: the conversations come to the page with whose they are, the first account's work is in its folder and comes back, and the second's own start sets nothing aside"],
  ["ow3", startBeforeToldScene, "another account's seat is told once the desk is its own, though its first look is still out"],
  ["ow4", othersFolderUnseenScene, "a catalog folder others reach with the last account's catalogs in it: the next account is never shown one of them nor its name in the recents, its first look not begun yet"],
  ["x6p", answerStartBusyRenameScene, "set-aside moves whose first rename fails busy retry via renamePatiently and succeed"],
  ["x6k", answerStartKeptScene, "a set-aside whose later step fails and whose move back of the catalog, or of the store folder, fails keeps that whole in the set-aside folder, which stays, the log names it and the answer carries it; where every move back succeeds the folder goes"],
  /* MOVED with the kept catalogs: the sentence was "Start from my account takes the loaded catalog aside with the rest: in the set-aside
     desk.json, gone from the desk's, the page told, nothing of it in B's store". */
  ["z2c", answerStartCatalogScene, "the set-aside takes the loaded catalog and the catalogs kept on the desk aside, tells the page they went, and uploads none of them"],
  ["z2r", answerStartFloorsScene, "the set-aside takes the floors that refuse an older edition aside, except a team lead's own"],
  ["z5", refreshLostScene, "a look after the refresh token was lost says signing in is refused, not the organisation's refusal, and arms no retry; a revoked certificate, once the store certificate has ended, says the same, not a lapse"],
  ["z14", rowToldScene, "a merge keeping a version tells the page; a renewal that lost its refresh token reads as a refused sign-in; the first of two overlapping looks ending leaves the row saying a look runs"],
  ["n0b", closedScene, "with no store offered, each provider's first sign-in and renewal send what abc58e9f sent, request for request and field for field (tests/fixtures/closed-desk-requests.json), only the random and timed fields normalised, nothing sent anywhere else"],
  ["pic", pictureScene, "the account's picture: Microsoft's first request asks User.Read and the seat fetches Graph's /me/photos/96x96 with that token alone, shown as data and kept; no photo leaves the initial; Google's fetched from its token's lh3.googleusercontent.com address, again only for a new one, never another host, never bytes that are no image; a sign out forgets it"],
  ["pics", pictureSendScene, "the account's picture is sent to the licence service only as just fetched, cut small and signed by the desk's key, once; a failed look sends nothing; gone from the account, taken off there; what was answered is not sent again, what did not arrive is fetched and sent again"],
  ["picf", pictureFallbackScene, "the sized photo address not answering for a personal account: a 404 or a refusal (400, 403, 501) from /me/photos/96x96 asks /me/photo once with the same token and cap, a 200 from either is kept; a sized 200 asks nothing more; a 429 or a 5xx makes no fallback and keeps what is held; only a 404 from the unsized address is no photo, and never a third request; the cap holds on the second request"],
  /* picr, before the thirty days: "Microsoft refusing the picture's scope for its consent: asked once more without User.Read in the same window, seated with the initial, no Graph call, remembered in signin.json signed out and after a restart so the next sign-in asks none; every request refused gives two requests and the refusal, never a third; the person's own decline is not asked again" */
  ["picg", pictureRefusedKindsScene, "any refusal of a request that asked User.Read, the organisation's, an administrator's pending approval (AADSTS90094, 90095), the person's own Cancel (AADSTS65004), the scope itself, interaction required and an unnamed code, is asked once more without it and seats the person with the initial, remembered; the person's own cancel (access_denied with no consent code) shows no second prompt and is remembered nowhere; a second request refused too ends the sign-in with its own reason, never a third"],
  ["picr", pictureRefusedScene, "Microsoft refusing the picture's scope for its consent: asked once more without User.Read in the same window, seated with the initial, no Graph call, remembered in signin.json with its date, signed out and after a restart, so a sign-in within thirty days asks none and one after asks User.Read once more, falls back silently and renews the date; every request refused gives two requests and the refusal, never a third; the person's own decline is not asked again"],
  ["n1", noOfferHandlersScene, "without the offer the shell refuses the switch itself: store.json unchanged"],
  ["n4", noOfferAsideScene, "no store offered, or sync off: one person's cards, catalog and catalog files are aside before the next is told signed in and back before they are, no folder or store asked of anyone and no row shown"],
  ["n0", noOfferScene, "no store offered by the service: each provider's sign-in asks what it asked before sync, one request, nothing after the seat, no row, no grant, no look; a renewal without the offer ends it"],
  ["z7", signoutToldScene, "a sign out tells the page the store's state, so an account question left open closes, the row it reads not shown"],
  /* z10, before the relay's list: "Off while the first look is out, this computer holding no keys at its start: Everywhere ends the store that look read, store/end posted and the ended mark in the folder; This computer takes off the folder's list the computer that look enrolled" */
  ["z10", offFirstLookScene, "Off while the first look is out, this computer holding no keys at its start: Everywhere ends the store that look read, store/end posted and the row ended; This computer takes off the relay's list the computer that look enrolled"],
  ["z6", signinHourScene, "a look more than an hour after the last sign-in renews it first and is granted, on; with the renewal unreached the refusal is tried again within minutes, the row not saying refused"],
  ["z11", signedOutScene, "a change on the desk arms the merge, a sign out clears it, and a change made signed out arms none and changes nothing of the sync state"],
  ["ak", ownKeyScene, "a second account on the computer signs in under a key of its own, told to the service alone, with nothing of the first one's team, keys, answers, catalogs or proposals; the first returns to all of it under its own key"],
  ["ak2", ownKeysTwiceScene, "two accounts taking turns straight over one another keep a key and a team each, and the place each leaves is freed under its own key"],
  ["ak3", ownKeyCutScene, "cut off at any write of another account's sign-in, the next start holds one account's key with that account's teams, and the first one's is whole"],
  ["ak4", ownKeyOtherScene, "the second trip answering another account changes nothing, sends the service nothing, and says the failed sign-in's sentence"],
  ["z2", takenFieldScene, "an edit another computer made, taken into a layer behind a page that owed a write of it, stands on both computers with the page's own change once that write lands, nothing kept; a field the person then removes here, the tell taken, is removed there; a key the shell cleared whole stays cleared under such a write, and the page told again takes it"],
];
const results = {};
const scenes = Object.fromEntries(LEGS.map(([id, scene]) => [id, scene]));
for (const [id, scene, line] of LEGS) {
  const r = await safe(() => scene(MAIN));
  results[id] = r;
  check(r.ok === true, id + " " + line + ": " + r.detail);
}

/* ---- the plants: each guard put in another form in a copy of shell/main.js's text, which turns its leg red ---- */
const swap = (from, to) => text => (text.split(from).length === 2 ? text.split(from).join(to) : null);
const PLANTS = [
  ["a1", swap("scope: known.scope + picture + (access ? \" \" + access : \"\"),", "scope: known.scope + picture + (access ? \" \" + access : p.id === \"google\" ? \" https://www.googleapis.com/auth/drive.appdata\" : \"\"),"), "Google's sign-in asks for its Drive again"],
  ["a1", swap("\" : \"openid \") + access : known.refreshScope;", "\" : \"openid \") + access : known.refreshScope && known.refreshScope + \" Files.ReadWrite.AppFolder\";"), "the renewal asks for the folder again"],
  ["a2", swap("\" : \"openid \") + access : known.refreshScope;", "\" : \"openid \") + access : p.id === \"google\" ? \"openid https://www.googleapis.com/auth/drive.appdata\" : known.refreshScope;"), "the renewal of a sign-in granted more asks for the folder again"],
  ["b", swap(" storeTurn(); } /* plant:store-renew */\n", " } /* plant:store-renew */\n"), "the look taken out of the renewal"],
  ["c", swap("{ format: 1, keys: s.keys || \"\", said: s.said || \"\" }", "{ format: 1, keys: s.keys || \"\", said: s.said || \"\", t: s.keys && safeStorage.decryptString(Buffer.from(s.keys, \"base64\")) }"), "the keys written in the clear to the state file"],
  ["c", swap("  return signinServiceAsk((u, init) => deskFetch(u, init), storeServiceAt(\"store/keys\"), b);", "  if (b.k) console.error(\"etiuda: store/keys \" + b.k);\n  return signinServiceAsk((u, init) => deskFetch(u, init), storeServiceAt(\"store/keys\"), b);"), "the key said in a line of the desk's own"],
  ["e", swap("  if (!(d.relay === undefined || DOOR_RELAYS.installed.concat(DOOR_RELAYS.unpackaged).indexOf(d.relay) >= 0)) return null; /* plant:lab-relay */\n", ""), "a lab may name any relay"],
  ["g", swap("  if (sync) sync.turn(look.state === \"on\" && wasEnded ? Object.assign({}, look, { ended: true }) : look); /* plant:store-sync-turn */\n", ""), "the look's answer does not turn the sync"],
  ["d4j", swap("seatless: !!held && ((!held.cert && !(held.freed > 0)) || held.said === \"full\"), full: s.full === true }); /* plant:store-view-room */", "seatless: false, full: false }); /* plant:store-view-room */"), "the row is told neither the room nor the seat"],
  ["d4k", swap("  if (!res || res.status !== 400) return \"owed\"; /* plant:store-end-never */", "  if (true) return \"owed\"; /* plant:store-end-never */"), "a 400 kept owed for ever"],
  ["d4k", swap("  signinTrace({ trace: SIGNIN_TRACE_ASKED ? line => console.error(line) : null }, held ? held.provider : \"\", \"store/end\", \"refused\", signinTraceSaid(res, hide), hide);\n", ""), "a 400 ends the retry with no line in the trace"],
  ["d4l", swap("  if (!res || res.status !== 400) return \"owed\"; /* plant:store-end-never */", "  if (!res || res.status >= 500) return \"owed\"; /* plant:store-end-never */"), "a 403 ends the retry as a 400 does"],
  ["d4l", swap("  signinFlush();\n  const s = signinState(), held = s.held;\n", "  signinFlush();\n  storeEndAgain().catch(() => false);\n  const s = signinState(), held = s.held;\n"), "posted while signed out, where the service ends nothing"],
  ["d4g", swap("  storeEndAgain().catch(() => false); /* plant:store-end-again */\n", ""), "the owed store/end is never posted again"],
  ["d4h", swap("  const gone = mine ? await storeLeaveOff(mine, cert) : null; /* plant:store-leave */\n", "  const gone = null;\n"), "This computer leaves nothing"],
  ["d4h", swap("keys: at, relay: { leave: k => storeRelayLeave(k, me) } });", "keys: at, relay: { leave: async () => ({ ok: true }) } });"), "the leave never reaches the relay, and is taken as done"],
  ["rm1", swap("      onRemoved: () => { if (storeSyncing) storeAway(storeSyncing.state().rt, \"left\"); storeSyncStop(); storeTurn(); }, /* plant:store-on-removed */\n", ""), "a removal neither stops the channel nor says why"],
  ["rm2", swap("    heldOn: pol.held === true && pol.on === true }; /* plant:store-held-on */", "    heldOn: false }; /* plant:store-held-on */"), "a held policy never stands for the person's On, so the computer stays off for good"],
  ["rm3", swap("  if (storeState().removed) { storeState().removed = \"\"; storeSave(); } /* plant:signout-removed */\n", ""), "a removal kept across a sign out"],
  ["rm1", swap("  if (removed !== (storeState().removed || \"\")) { storeState().removed = removed; storeSave(); } /* plant:store-removed-kept */\n", ""), "a removal forgotten, so the next look enrols again"],
  ["d4i", swap("  if (r.said === \"renewed\") { storeLeaveNow(null); storeTurn(); } /* plant:store-renew */", "  if (r.said === \"renewed\") { storeTurn(); } /* plant:store-renew */"), "the owed leave is never tried again"],
  ["m1", swap("  if (why) storeMarkOwe(keys.rt, why); /* plant:store-mark-owe */\n", ""), "a row not ended is not kept owed, so the row says off"],
  ["m2", swap("  const marking = storeMarkAgain().catch(() => false); /* plant:store-mark-again */\n", "  const marking = Promise.resolve(false);\n"), "the owed mark is never written again"],
  ["m3", swap("marked: (storeMarkOwed() || {}).why || \"\", /* plant:view-marked */", "marked: \"\", /* plant:view-marked */"), "the row is told nothing of the owed mark"],
  ["m5", swap("    if (storeMarkOwed()) storeMarkOwe(\"\", \"\"); /* plant:store-on-clears-mark */\n", ""), "turning On leaves the mark owed"],
  ["m6", swap("at.ended || at.rt !== rt ? { ok: true }", "at.ended ? { ok: true }"), "a row that names another store ended"],
  ["d4f", swap("  if (keys) await storeEndEverywhere(keys).catch(() => false);\n", ""), "Everywhere ends nothing"],
  ["d4f", swap(": await keeper.end(at.rev); /* plant:store-end-own-row */", ": { ok: true }; /* plant:store-end-own-row */"), "Everywhere leaves the keys in the row"],
  ["gn", swap(" renew: async (k, g) => (ours() ? storeRelayRenew(k, g) : { ok: false, why: \"relay\" }),", ""), "the look hands the relay no renewal, so the store lapses from its making"],
  ["gc", swap("function storeConflicts() { return storeSyncView().kept; } /* plant:store-conflicts */", "function storeConflicts() { return 0; } /* plant:store-conflicts */"), "the row counts no conflict"],
  ["gk", swap("storeSyncing.versions().length : 0 }; } /* plant:store-kept-opened */", "storeSyncing.state().kept.length : 0 }; } /* plant:store-kept-opened */"), "the row counts every version kept, opened or not, so the notice never ends"],
  ["gs", swap("  storeSyncStop(); /* plant:store-set-stop */\n", ""), "the switch leaves the sync running"],
  ["gr", swap("      room: storeRoom, /* plant:store-room */\n", ""), "the store's channel tells the row nothing"],
  ["grr", swap("  storeSave(); /* plant:store-room-save */\n", ""), "the store's room is not kept in store.json, so a restart forgets it"],
  ["gm", swap("  const made = (look.state === \"paused\" || look.state === \"unavailable\") && look.made === true && look.keys ? look.keys.rt : look.state === \"on\" ? \"\" : storeState().made; /* plant:store-made-kept */", "  const made = \"\"; /* plant:store-made-kept */"), "the store made here is not named, so the next look forgets it"],
  ["hk1", swap("  if (joins) signinDoorJoin(at[0].n); /* plant:team-key-join */\n", ""), "the key kept and the desk left to press its door"],
  ["hk1", swap("        teamKeyTake(ans.teamKey); /* plant:team-key-signin */\n", "        teamKeyTake(ans.teamKey); signinState().handed = ans.teamKey && ans.teamKey.key.toString(\"hex\"); signinSave(); /* plant:team-key-signin */\n"), "the key left in the sign-in's state"],
  ["hk2", swap("const joins = at.length === 1 && held.doors[at[0].n].team === k.team && !signinLeads(held, k.team); /* plant:team-key-one */", "const joins = at.length > 0; /* plant:team-key-one */"), "one of several teams joined for the person"],
  ["hk4", swap("  if (on && !strandedShown(k.team) && !(k.epoch > newestEpoch(k.team))) return false; /* plant:team-key-member */\n", ""), "a desk on the team takes a key from its sign-in"],
  ["hk7", swap("  const on = !waits && !!teamPins[k.team] && teamPinStands(k.team);\n  if (on && !strandedShown(k.team) && !(k.epoch > newestEpoch(k.team))) return false; /* plant:team-key-member */\n",
    "  const on = !waits && !!teamPins[k.team] && teamPinStands(k.team);\n  if (on) return false;\n"), "the newer key thrown away as the desk is on the team"],
  ["hk5", swap("  if (!waits && teamLeft[k.team]) return false; /* plant:team-key-left */\n", ""), "a sign-in undoes the person's own Leave"],
  ["hk6", swap("return doors.some(d => d.team === v.team) ? {", "return true ? {"), "a key for a team of no door taken"],
  ["t1", swap("    return storeKeysPost(me.key, body);", "    return storeKeysPost(me.key, body).then(a => (a.status === 503 || a.status === 429 ? { status: 403, bytes: Buffer.from(\"{\\\"ok\\\":false,\\\"reason\\\":\\\"store\\\"}\") } : a));"), "an outage at the service read as its refusal"],
  ["jp", swap(" if (isTheSample(f)) pristine.push(\"f:\" + n); } /* plant:sync-pristine */", " } /* plant:sync-pristine */"), "the untouched sample not named, so a joining computer brings back a sample deleted elsewhere"],
  ["rv", swap("      storeMoveFile(at, storeSyncDir(\"kept\", Date.now() + \"-\" + name)); /* plant:sync-remove-volume */", "      renamePatiently(at, storeSyncDir(\"kept\", Date.now() + \"-\" + name)); /* plant:sync-remove-volume */"), "a removal moved by rename alone, so a catalog folder on another volume never takes one"],
  ["k7", swap("    if (blocked.has(item)) continue; /* plant:keep-first */\n", ""), "the patch put in place whether or not its copy was kept, so a failed keep loses the version it replaced"],
  ["t7", swap("  storeAgainAfter(look); /* plant:store-again */\n", ""), "no look is tried again by itself"],
  ["t7", swap("  storeAgainStop(); /* plant:store-again-out */\n", ""), "a sign out leaves the timer running"],
  ["t7", swap("  storeAgainStop(); /* plant:store-again-quit */\n", ""), "a quit leaves the timer running"],
  ["t7v", swap("again: storeAgainTimer ? storeAgainAt : 0, /* plant:store-view-again */", "again: 0, /* plant:store-view-again */"), "the row is told no try is set, so it says spent while one is"],
  ["t7v", swap("  storeAgainAt = Date.now() + ms; /* plant:store-again-at */", "  storeAgainAt = Date.now(); /* plant:store-again-at */"), "the try's time told as now, not when it comes"],
  ["rf", swap("if (res && res.status === 403 && plainObj(j) && (j.reason === \"signin\" || j.reason === \"store\" || j.reason === \"stale\")) return { why: j.reason }; /* plant:grant-stale */", "if (false) return { why: j.reason };"), "the service's refusal read as not reached, so the row says it tries again"],
  ["lk", swap("  storeLooking++; tellStore(); /* plant:store-look-told */", "  /* plant:store-look-told */"), "the look's start neither kept nor told, so the row says what it said before"],
  ["lk", swap("looking: storeLooking > 0, ever: s.told === true, /* plant:store-view-looking */", "looking: false, ever: false, /* plant:store-view-looking */"), "the row told neither that a look runs nor that one had sync on before"],
  ["ps", swap("signinRefused: refused, conflicts:", "signinRefused: false, conflicts:"), "the row not told the sign-in is refused, so an ended certificate reads as a lapse"],
  ["e7", swap("  if (look.state === \"ended\" && pol.held === true && pol.on === true && ours()) { storeAnew = true; tellStore(); look = await L.storeLook(Object.assign({}, io, { fresh: true })); } /* plant:store-anew */\n", ""), "the ended mark followed under a held switch, so sync stops here in silence"],
  ["e7", swap("    anew: storeAnew, /* plant:store-view-anew */\n", ""), "the new store made but the row not told, so it says on"],
  ["t12", swap("  else if (s.held && s.held.cert && s.held.reached === false) storeTurn(); /* plant:store-renew-unreached */\n", ""), "a renewal that reached nothing makes no look, so the sync waits unloaded and nothing is tried again"],
  ["w1", swap("  if (s.keys || s.leave || storeLeaveHere) {", "  if (false) {"), "a sign-out leaves the store's keys in store.json"],
  ["w1d", text => { const x = swap("  if (s.who === who) return true; /* plant:store-mine */", "  if (true) { s.who = who; return true; } /* plant:store-mine */")(text);
    return x && swap("  held = !!last && (last !== who || s.ask === who); /* plant:store-held */", "  held = false; /* plant:store-held */")(x); }, "the keys kept for A are B's, the hold lifted"],
  /* w2's plant, retired with the relay's list: "the leave kept for A is B's, the hold lifted". A leave now writes no folder (store.cjs
     storeLeave is one call to the relay, signed by this desk), so A's keys have no way into B's row for the hold to guard; w2 stands
     as the check that none reaches it, and store-mine and store-held stay lifted by w3. */
  ["w3", text => { const x = swap("  if (s.who === who) return true; /* plant:store-mine */", "  if (true) { s.who = who; return true; } /* plant:store-mine */")(text);
    return x && swap("  held = !!last && (last !== who || s.ask === who); /* plant:store-held */", "  held = false; /* plant:store-held */")(x); }, "the store/end owed for A is B's, the hold lifted"],
  ["s5", swap(" && storeSwitchNo === switchAt && storeOn(); /* plant:store-look-ours */", "; /* plant:store-look-ours */"), "a look ends as though the switch had not moved: it keeps the keys and starts the sync under a row that says Off"],
  ["s5", swap("    storeFlight = null; /* plant:store-on-fresh */\n", ""), "On waits on the look already out, begun before the switch was turned off"],
  ["x1", swap("  held = !!last && (last !== who || s.ask === who); /* plant:store-held */", "  held = false; /* plant:store-held */"), "another account takes the desk's store state and looks, makes and syncs as its own"],
  ["x6f", swap("  if (!storeSyncing || storeHeld()) return; /* plant:store-held-merge */", "  if (!storeSyncing) return; /* plant:store-held-merge */"), "a change on the desk sets the merge going while another account's content is still on it"],
  ["x6f", swap("        if (s.ask !== who || s.last !== who) { s.ask = who; s.last = who; if (!storeSave()) throw new Error(\"store.json could not be written\"); } /* plant:store-ask */", "        /* plant:store-ask */"), "the account owing the answer, and the one last seated, are not kept"],
  ["x6f", swap("      if (!set.folder && s.last !== last) { s.last = last; storeSave(); } /* plant:start-last-back */\n", ""), "a set-aside put back leaves B named as last seated"],
  ["x6b", text => { const one = swap("    if (held && owner !== who) { /* plant:start-owner */", "    if (held) { /* plant:start-owner */")(text); return one && swap("      if (!set.folder && s.last !== last) { s.last = last; storeSave(); } /* plant:start-last-back */\n", "")(one); }, "the account whose content is on the desk taken for another by who sat down last, so its own is set aside from it"],
  ["x1n", swap("    if (out === false) got = { ok: false, reason: \"signin-switch-unmade\" }; /* plant:switch-unanswered */", "    /* plant:switch-unanswered */"), "the switch made though the service never answered"],
  ["x1d", swap("  held = !!last && (last !== who || s.ask === who); /* plant:store-held */", "  held = false; /* plant:store-held */"), "another account seated straight over takes the store as its own"],
  ["x1u", swap("    if (out === true) { signinLeave(st, me, true); signinSave(); tellSignin(); } /* plant:switch-leaves */\n", ""), "the sign-in as another account leaves the account it replaces as it was"],
  ["x3", swap("  held = !!last && (last !== who || s.ask === who); /* plant:store-held */", "  held = false; /* plant:store-held */"), "B's seat takes the state, so B's turn leaves its store in the desk's sync state before A is back"],
  ["w4", swap("  const ours = () => storeState().who === who && storeWho(signinState().held) === who && storeSwitchNo === switchAt && storeOn(); /* plant:store-look-ours */", "  const ours = () => true; /* plant:store-look-ours */"), "a look ends under whoever is seated"],
  ["d", swap(".indexOf(String(url)) < 0) throw new Error(\"the licence service's door takes", ".indexOf(String(url)) < -1) throw new Error(\"the licence service's door takes"), "the door takes any route"],
  ["x6f", swap("    if (held) { s.ask = \"\"; storeSave(); } /* plant:start-who */", "    /* plant:start-who */"), "a set-aside that follows a failed one leaves the hold on"],
  ["x1", swap("  await storeStartNow(); /* plant:start-auto */\n", ""), "another account seated keeps the earlier account's content on the desk, held"],
  ["x1", swap("  if (row.shown && storeAsideSay) row.aside = storeAsideSay; /* plant:store-view-aside */", "  /* plant:store-view-aside */"), "the page is never told the content was set aside"],
  ["x6j", swap("    if (fs.existsSync(sDir)) { renamePatiently(sDir, sDest); movedStore = { from: sDir, to: sDest }; } /* plant:aside-store-patient */", "    /* plant:aside-store-patient */"), "the earlier account's sync state left where it was, so its ledger and kept list reach the new account's store"],
  ["wl1", swap("L.storeRoster(keys, e.keys))) return", "L.storeRoster(keys, e.keys).map(d => ({ id: d.id, pub: d.pub, desk: d.desk })))) return"), "a computer not yet whole counted on"],
  ["wl1", swap("whole: keys => storeRelayWhole(keys, me),", "whole: async () => ({ ok: false }),"), "a computer never saying it is whole, so no other ever leaves"],
  ["wl1", swap("  if (left && left.said === \"moved\") { storeTurn(); return { ok: false, reason: \"list-moved\" }; } /* plant:reset-list-moved */\n", ""), "a Reset going on though this computer could not leave the list"],
  ["wl1", swap("  else if (keys) storeTurn(); /* plant:reset-unstaged */\n", ""), "the sync left off after a Reset that could not be staged"],
  ["rs10", swap("away: storeAwayNow, awayKept", "away: () => \"\", awayKept"), "a computer that left the list forgets it did, so on its return the relay is sent nothing again"],
  ["x3", swap("for (const k of STORE_OWN_FIELDS) s[k] = chosen[k]; /* plant:back-choices */", "; /* plant:back-choices */"), "the account back starts with its switch on, whatever it chose"],
  ["x6s", swap("  if (Object.keys(clear).length && !patchDesk(JSON.stringify(clear))) throw new Error(\"desk.json could not be updated\"); /* plant:answer-aside-clear */", "  /* plant:answer-aside-clear */"), "Start from my account does not clear synced desk keys before the new store syncs"],
  ["x6sn", swap("  storeSyncStop(); storeSyncing = null; /* plant:start-syncing */", "  storeSyncStop(); /* plant:start-syncing */"), "the set-aside keeps the old sync instance in memory"],
  ["x6f", swap("  if (movedStore) storeMoveFile(movedStore.to, movedStore.from); /* plant:answer-aside-rollback */", "  /* plant:answer-aside-rollback */"), "a failure during set-aside does not put userData/store back"],
  ["x6w", swap("  s.keys = \"\"; s.leave = \"\"; s.owed = \"\"; s.made = \"\"; /* plant:start-keys */", "  /* plant:start-keys */"), "the set-aside leaves the earlier account's keys, leave and owed end"],
  ["sa1", swap("    else storeMoveFile(from, to);\n", ""), "the catalogs left in the set-aside folder"],
  ["sa1", swap("deskSavedWas, item) ? deskSavedWas[item] : now; /* plant:back-saved-at */", "deskSavedWas, item) ? now : now; /* plant:back-saved-at */"), "an unsent setting brought back stamped as saved now, over the account's later one"],
  ["sa1", swap("return t <= left ? t : undefined; } catch { return undefined; } /* plant:file-saved */", "return undefined; } catch { return undefined; } /* plant:file-saved */"), "an unsent catalog edit brought back stamped as written now, over the account's later one"],
  ["sa1", swap("patch[key] = keys[key]; /* plant:back-catalog */", "{ /* plant:back-catalog */ }"), "the loaded and the kept catalogs not brought back"],
  ["sa1", swap("      catalogRevs[id][pub] = n; floors = true; /* plant:back-floors */\n", ""), "the floors not brought back"],
  ["sa1", swap("  if (!a.kept) storeAsideRetire(a.dir);\n", ""), "a folder brought back in full left behind, one more at each turn"],
  ["sa2", swap("  if (named.length !== 1) return null; /* plant:aside-one-owner */", "  if (!named.length) return null; /* plant:aside-one-owner */"), "a folder whose copy names two accounts given to the first it names"],
  ["sa2", swap("o.who === who && o.back === (done === true))", "o.back === (done === true))"), "another account's folder brought back to whoever is seated"],
  ["sa2", swap("if (!fs.readFileSync(to).equals(fs.readFileSync(from))) a.kept = true; } /* plant:back-file-differs */", "} /* plant:back-file-differs */"), "an older catalog that differs from the desk's removed with its folder"],
  ["sa2", swap("  a.back = true;\n  storeOwnerKeep(a.dir, a);\n", ""), "a folder that stays brought back again at each turn, what was removed since with it"],
  ["sa3", swap("{ who: owner, at: at }); /* plant:aside-owner */", "{ who: storeWho(signinState().held), at: at }); /* plant:aside-owner */"), "the folder named for the account arriving until its content has all moved"],
  ["sa3", swap("    storeOwnerKeep(aside, { who: owner, at: at, keys: true }); /* plant:aside-keys-mark */\n", ""), "the folder not marked as holding the desk's keys before they go"],
  ["sa3", swap("  for (const a of storeAsides(who, true)) if (!a.kept) storeAsideRetire(a.dir); /* plant:retire-again */\n", ""), "a folder half gone when the desk stopped left for good"],
  ["sa3", swap("    if (!storeBringBack(who) && held) return false; /* plant:start-back */", "    storeBringBack(who); /* plant:start-back */"), "a bringing back that failed taken as finished, the desk let go"],
  ["sa4", swap("    const h = folderHost(p, process.env);\n    if (h.host || h.cloud ||", "    const h = folderHost(p, process.env);\n    if (!h.host) return false;\n    if (h.host || h.cloud ||"), "a folder a client syncs taken for this computer's own"],
  ["sa4", swap("    try { return there(real(at)); } /* plant:shared-real */", "    try { real(at); return false; } /* plant:shared-real */"), "a mapped letter not read as the share it is"],
  ["sa4", swap("    deskSetOwn(CATALOG_FOLDER_KEY, to); /* plant:folder-turn */\n    if (rawCatalogFolder() !== to) throw", "    if (false) throw"), "the desk left reading the earlier account's folder"],
  ["sa4", swap(" && catalogFolder() !== ownCatalogFolder()) return []; /* plant:own-built-in */", ") return []; /* plant:own-built-in */"), "the sample Etiuda ships missing from the desk's own folder"],
  ["sa4", swap("    recentCatalogs = []; /* plant:aside-recents */\n", ""), "the earlier account's recent catalogs still offered"],
  ["sa4", swap("  recentCatalogs = recentCatalogs.concat(recent).slice(0, RECENT_CATALOGS_MAX); /* plant:back-recents */\n", ""), "the recent catalogs not brought back"],
  ["sa4", swap("    for (const k of CATALOG_USE_KEYS) if (hasKey(k)) clear[k] = null; /* plant:aside-catalog-taken */\n", ""), "the catalog the earlier account took still marked as taken, so the page opens it again"],
  ["sa4", swap("  if (deskKeys && deskKeys[CATALOG_FOLDER_KEY] === dir) deskDropOwn(CATALOG_FOLDER_KEY);\n", ""), "the default folder kept as a chosen one"],
  ["sa4", swap("turn = its ? had : left ?", "turn = left ?"), "the folder's own account turned from it on its return"],
  ["sa4", swap("turn = its ? had : left ? ownCatalogFolder() : raw;", "turn = its ? had : raw;"), "another account left in the earlier one's folder"],
  ["sa10", swap("const catDir = rawCatalogFolder(), ownDir", "const catDir = catalogFolder(), ownDir"), "the team's mirror taken"],
  ["sa11", swap("    if (held) try { storeFolderTurn(); } catch", "    if (held) try { s.turn = \"\"; storeFolderTurn(); } catch"), "the folder each starts with forgotten"],
  ["sa12", swap("  if (!storeHeld()) try { storeFolderTurn(); } catch (e) { console.error(\"etiuda: \" + e.message); return false; } /* plant:turn-again */\n", ""), "a desk that did not turn left so"],
  ["sa8", swap("cloud = \"icloud\"; /* plant:host-icloud */", "cloud = \"\"; /* plant:host-icloud */"), "an iCloud Drive folder taken for this computer's own"],
  ["sa9", swap("cloud = \"box\"; /* plant:host-box */", "cloud = \"\"; /* plant:host-box */"), "a Box folder taken for this computer's own"],
  ["sa5", swap("place = folderAnswers(raw); /* plant:back-place */", "place = true; /* plant:back-place */"), "catalogs put in a folder that does not answer"],
  ["sa5", swap("turn = its ? had : left ?", "turn = left ?"), "A's catalogs put into the folder B chose, which others reach"],
  ["sa5", swap(" if (found.indexOf(n) < 0) held.push(\"f:\" + n); /* plant:waiting-held */", " ; /* plant:waiting-held */"), "a catalog still waiting read as removed"],
  ["sa6", swap("  if (!(auto && auto.name === name) && (name ||", "  if ((name ||"), "a name filled from the other account's sign-in brought back as this one's"],
  ["sa6", swap("    if (auto && auto.name === deskKeys.eAgent && hasKey(\"eAccountName\")) delete clear.eAgent; /* plant:aside-name-now */\n    else if", "    if"), "the name this account's sign-in just filled set aside with the earlier account's"],
  ["sa7", swap("    if (!storeBringBack(who) && held) return false; /* plant:start-back */", "    /* plant:start-back */"), "nothing set aside ever brought back"],
  ["sa13", swap("    if (path.resolve(catDir) !== path.resolve(ownDir) && fs.existsSync(ownDir)) filesAside(ownDir, path.join(aside, STORE_OWN_DIR)); /* plant:aside-own-folder */\n", ""), "what an account left in the desk's own folder shown to the next one"],
  ["sa13", swap("  filesBack(ownSet, storeAsideFiles(ownSet), path.resolve(ownDir)); /* plant:back-own-folder */\n", ""), "those catalogs not brought back"],
  ["sa13", swap("  if (asides.held || asides.some(a => a.keys)) held = true; /* plant:held-fresh */\n", ""), "an account's own switch and folder not taken up on the desk a Reset left new"],
  ["rs1", swap("    if (!who || !isDir(at) || owner(at) !== who) {", "    if (!isDir(at)) {"), "another's set-aside work removed by the Reset"],
  ["rs1", swap("who: who, apart: storeApart()", "who: storeSeatedWho(), apart: storeApart()"), "whose Reset it is read after the sign-out it sends"],
  ["rs1", swap("  if (asides.held || asides.some(a => a.keys)) held = true; /* plant:held-fresh */\n", ""), "A's sync taken up without its ledger, so its own unsent edit reads as a conflict"],
  ["rs2", swap("  if (!signinState().held) return { ok: false, reason: \"signed-out\" }; /* plant:reset-signed-out */\n", ""), "a Reset taken with nobody signed in"],
  ["rs8", swap("  if (resetOthersHere()) return { ok: false, reason: \"others\" }; /* plant:reset-others-here */\n", ""), "a Reset taking another account's work still in place"],
  ["rs5", swap(" return { said: \"stays\" }; /* plant:leave-judged */", " { /* plant:leave-judged */ }"), "the computer leaving the list with the only copy"],
  ["rs5", swap("    if (!sync.carried(keys.rt, L.storeRoster(keys, e.keys))) return", "    if (true) return"), "a computer whose place another holds left on the list"],
  ["rs4", swap("  if (waits) return { ok: false, reason: \"unsent\", waits: waits }; /* plant:reset-hold */\n", ""), "the Reset going on at the first Confirm with something still waiting"],
  ["rs4", swap("  if (left === null || storeAsides(storeSeatedWho()).held || (held.indexOf(\"f:\") >= 0 && here.some(n => !isTheSample(path.join(raw, n))))) return \"unknown\"; /* plant:reset-unknown-waits */\n", ""), "not being able to tell taken as nothing waiting"],
  ["rs4", swap("  if (storeSyncing) await storeSyncing.send(Math.max(0, end - Date.now())); /* plant:reset-sends */\n", ""), "what waits not sent before it is judged"],
  ["so1", swap("    sync && (left() === null || left().length) ? storeSendWithin(SIGNOUT_SEND_MS) : null, /* plant:signout-sends */\n", "    null,\n"), "a press of Sign out leaving what has not synced unsent"],
  ["so6", swap("  return Object.assign({}, signinView(), waits ? { unsent: waits } : { sent: true });\n", "  return waits ? Object.assign({}, signinView(), { unsent: waits }) : signinOutNow();\n"), "a look signs out by itself"],
  ["so9", swap("  return Object.assign({}, signinView(), waits ? { unsent: waits } : { sent: true });\n", "  return Object.assign({}, signinView(), { sent: true });\n"), "a look says sent where nothing was"],
  ["so7", swap("  await signinEndBusy(); /* plant:out-ends-signin */\n", ""), "the question's Sign out left waiting on a sign-in"],
  ["so8", swap("  if (!signinOutPress && signinBusy) {\n", "  if (false) {\n"), "a first press of Sign out doing nothing while a sign-in is under way"],
  ["so10", swap("        if (ans.ok && !(now.held && (mine || signinHeldIs(now.held, p.id, got.sub)))) { /* plant:late-seat-held */\n", "        if (ans.ok) {\n"), "a late sign-in freeing the place of the account signed in again"],
  ["so11", swap("  return storeSeatedWho() === who ? signinOutNow() : signinView(); /* plant:out-asked-still */\n", "  return signinOutNow();\n"), "the question's Sign out signing out somebody who signed in meanwhile"],
  ["so4", swap("  return q.team || q.own !== 0 ? { team: q.team, own: q.own } : null; /* plant:signout-asks */\n", "  return null;\n"), "a sign-out whose send failed asks nothing"],
  ["so5", swap("  return q.team || q.own !== 0 ?", "  return q.team || q.own ?"), "an unknown count of what waits is taken for none"],
  ["so2", swap("  if (signinOutPress) signinOutPress.end(); /* plant:out-at-quit */\n", ""), "a quit while a sign-out sends cancels it"],
  ["rs4", swap("read === true && !!who && resetRead === who", "read === true"), "a Confirm taken as read though the shell said nothing of what waits"],
  ["rs6", swap(" return { said: \"stays\" }; /* plant:leave-judged */", " { /* plant:leave-judged */ }"), "sync turned off taking the only copy off the list"],
  ["rs7", swap("    if (!sync.carried(keys.rt, ", "    if (fs.existsSync(storeSyncDir('mirror', keys.rt, 'desks', me.id, STORE_SYNC_FILE)) && !sync.carried(keys.rt, "), "a place that is not there taken as one held elsewhere"],
  ["rs3", swap(" && o.apart !== true; /* plant:reset-apart */", "; /* plant:reset-apart */"), "another account's catalogs in the default folder removed"],
  ["ow1", swap("if (L.follows(\"k:\" + k)) clear[k] = null;", "clear[k] = null;"), "every key of the desk cleared, whose it is with them"],
  ["ow1", swap("concat([\"eCatalog\", \"eKeptCatalogs\"], storeFlagKeys(keys))", "concat([\"eCatalog\", \"eKeptCatalogs\", \"eDeskOwner\"], storeFlagKeys(keys))"), "an earlier answer to whose"],
  ["ow2", swap("    if (!storeBringBack(who) && held) return false; /* plant:start-back */", "    /* plant:start-back */"), "the first account's work left in its folder on its return"],
  ["ow3", swap("        await storeStartSeated(); /* plant:start-before-told */\n", ""), "the last account's content on the desk while the page starts again for the next"],
  ["ow4", swap("        await storeStartSeated(); /* plant:start-before-told */\n", ""), "the last account's catalogs and recents listed until the first look"],
  /* RETIRED (etiuda:open-set-aside removed): x6o, x6r, x6l, x6a plants. */
  ["x6p", swap("  try { renamePatiently(from, to); } /* plant:aside-move-patient */", "  try { fs.renameSync(from, to); } /* plant:aside-move-patient */"), "storeMoveFile uses a bare fs.renameSync instead of renamePatiently"],
  ["x6p", swap("    if (fs.existsSync(sDir)) { renamePatiently(sDir, sDest); movedStore = { from: sDir, to: sDest }; } /* plant:aside-store-patient */", "    if (fs.existsSync(sDir)) { fs.renameSync(sDir, sDest); movedStore = { from: sDir, to: sDest }; } /* plant:aside-store-patient */"), "storeSetAside moves userData/store with a bare fs.renameSync"],
  ["x6k", swap("    if (aside && back) { try { fs.rmSync(aside, { recursive: true, force: true }); } catch {} } /* plant:aside-kept */", "    if (aside) { try { fs.rmSync(aside, { recursive: true, force: true }); } catch {} } /* plant:aside-kept */"), "the set-aside folder removed whether or not every move back succeeded"],
  ["z2c", swap("    if (hasKey(\"eCatalog\")) clear.eCatalog = null; /* plant:aside-catalog */\n", ""), "the loaded catalog left on the desk for the next account"],
  ["z2c", swap("    if (hasKey(\"eKeptCatalogs\")) clear.eKeptCatalogs = null; /* plant:aside-kept-catalogs */\n", ""), "the kept catalogs left on the desk for the next account"],
  ["z14", swap("      if (kept !== storeKeptTold) { storeKeptTold = kept; tellStore(); } /* plant:kept-told */", "      /* plant:kept-told */"), "a merge that keeps a version tells the page nothing"],
  ["z14", swap("(!!held.said || held.ask === true || signinRevokedHas(", "(!!held.said || signinRevokedHas("), "a lost refresh token read as nothing wrong"],
  ["z2r", swap("if (!leads.has(pub)) { delete catalogRevs[id][pub]; floors = true; } /* plant:aside-floors */", "if (false) { delete catalogRevs[id][pub]; floors = true; } /* plant:aside-floors */"), "the floors kept on the desk, so the next account's own edition is refused"],
  ["z2r", swap("if (!leads.has(pub)) { delete", "if (true) { delete"), "a team lead's floor taken aside with the account's"],
  ["z5", swap("return !!h && h.ask !== true; }; /* plant:signin-renewable */", "return !!h; }; /* plant:signin-renewable */"), "a sign-in only the person can renew tried again by itself"],
  ["z5", swap(" || signinRevokedHas(held.revoked, held.cert)); /* plant:view-signin-revoked */", "); /* plant:view-signin-revoked */"), "a revoked certificate read as a lapse that resumes by itself"],
  ["z14", swap("finally { storeLooking--; tellStore(); } /* plant:store-look-count */", "finally { storeLooking = 0; tellStore(); } /* plant:store-look-count */"), "the first look ending ends the row's word for both"],
  ["n0b", swap("code_challenge_method: \"S256\" }, known.extra));", "code_challenge_method: \"S256\", planted: \"1\" }, known.extra));"), "one parameter more on the sign-in's authorize request"],
  ["n0b", swap("  const body = { provider: String(provider), idToken: idToken, desk: String(desk) };", "  const body = { provider: String(provider), idToken: idToken, desk: String(desk), planted: true };"), "one field more in signin/desk's body"],
  ["ct1", swap("    storeTabsAside(aside, owner); /* plant:tabs-aside */", "    /* plant:tabs-aside */"), "the open conversations not set aside"],
  ["ct2", swap("files.indexOf(n) < 0 && !halfMark(n)))", "files.indexOf(n) < 0 && !halfMark(n) && !/^tabs/.test(n)))"), "a set removed with its conversations not handed back"],
  ["ct3", swap("const STORE_TABS_DAYS = 30;", "const STORE_TABS_DAYS = 31;"), "conversations set aside kept past their 30 days"],
  ["ct4", swap("if (writeSavedTabs() !== true) return; /* plant:tabs-left */", "return; /* plant:tabs-left */"), "the open conversations not sealed as the sign-in ends"],
  ["fl1", swap("    for (const k of storeFlagKeys(deskKeys)) clear[k] = null; /* plant:aside-flags */", "    /* plant:aside-flags */"), "the last person's flags left to go out under the next one's name"],
  ["mk1", swap("    && !(st.held.released === true) /* plant:kept-released */", "    /* plant:kept-released */"), "a managed computer locked to an account the service ended"],
  ["n4", swap("if (storeStarting || !who) return false; /* plant:start-no-offer */", "if (storeStarting || !who || !storeOffered()) return false; /* plant:start-no-offer */"), "the last account's work left to the next wherever the service offers no store"],
  ["n1", swap("  if (!storeOffered()) return storeView(); /* plant:set-offer */\n", ""), "the switch moved without the offer"],
  ["pic", swap("  const picture = !access && !noPicture && p.id === \"microsoft\" ? \" User.Read\" : \"\"; /* plant:picture-scope */", "  const picture = \"\"; /* plant:picture-scope */"), "Microsoft's first request asks no User.Read, so Graph's photo is never asked"],
  ["pic", swap("  return k && who && k.who === who && k.provider === held.provider ? k.url : \"\"; /* plant:picture-who */", "  return k ? k.url : \"\"; /* plant:picture-who */"), "another account seated shown the last one's picture"],
  ["pic", swap("    if (res.status === 404 && provider === \"microsoft\") {", "    if (false) {"), "a photo removed at Microsoft kept on the desk"],
  ["pic", swap("redirect: \"error\", cache: \"no-store\", credentials: \"omit\" }; /* plant:picture-redirect */", "redirect: \"follow\", cache: \"no-store\", credentials: \"omit\" }; /* plant:picture-redirect */"), "a redirect from the picture's address followed elsewhere"],
  ["pic", swap("    if (n > PICTURE_MAX) {", "    if (false) {"), "an answer over the cap read whole and kept"],
  ["pic", swap("  if (r.idToken && s.held && typeof signinPictureTake === \"function\") signinPictureTake(s.held.provider, { idToken: r.idToken }).catch(() => false); /* plant:picture-renew */\n", ""), "an account signed in before its picture never fetched at a later start"],
  ["picg", swap("  return !!q.get(\"error\") && signinOurs(query, pending) && !(q.get(\"error\") === \"access_denied\" && !/\\bAADSTS(65001|65004|90094|90095)\\b/.test(said)); /* plant:picture-retry-any */", "  return q.get(\"error\") === \"consent_required\" || (q.get(\"error\") === \"invalid_scope\" && /User\\.Read/.test(said)) || /\\bAADSTS(65001|90094|90095)\\b/.test(said); /* plant:picture-retry-any */"), "only the named consent codes asked again, as before: a 65004, interaction required and an unnamed code cost the sign-in"],
  ["picg", swap("  return !!q.get(\"error\") && signinOurs(query, pending) && !(q.get(\"error\") === \"access_denied\" && !/\\bAADSTS(65001|65004|90094|90095)\\b/.test(said)); /* plant:picture-retry-any */", "  return !!q.get(\"error\") && signinOurs(query, pending); /* plant:picture-retry-any */"), "the person's own plain cancel asked again, so the browser opens at them a second time"],
  ["picg", swap("  return !!q.get(\"error\") && signinOurs(query, pending) && !(q.get(\"error\") === \"access_denied\" && !/\\bAADSTS(65001|65004|90094|90095)\\b/.test(said)); /* plant:picture-retry-any */", "  return !!q.get(\"error\") && signinOurs(query, pending) && !/\\bAADSTS65004\\b/.test(said); /* plant:picture-retry-any */"), "the consent page declined not asked again, so a tenant that approved only the base scopes cannot sign in"],
  ["picg", swap("  return !!q.get(\"error\") && signinOurs(query, pending) && !(q.get(\"error\") === \"access_denied\" && !/\\bAADSTS(65001|65004|90094|90095)\\b/.test(said)); /* plant:picture-retry-any */", "  return !!q.get(\"error\") && signinOurs(query, pending) && !(q.get(\"error\") === \"access_denied\" && !/\\bAADSTS(65001|65004)\\b/.test(said)); /* plant:picture-retry-any */"), "an administrator's pending approval read as the person's cancel and not asked again"],
  ["picg", swap("  return !!q.get(\"error\") && signinOurs(query, pending) && !(q.get(\"error\") === \"access_denied\" && !/\\bAADSTS(65001|65004|90094|90095)\\b/.test(said)); /* plant:picture-retry-any */", "  return false; /* plant:picture-retry-any */"), "no refusal asked again"],
  ["picr", swap("    if (!back.ok && typeof signinPictureRefused === \"function\" && signinPictureRefused(p, pending, query) && typeof loop.onward === \"function\") {", "    if (false) {"), "a sign-in refused for the picture's scope left refused"],
  ["picr", swap("io.rand, access, true);", "io.rand, access, false);"), "the second request asks"],
  ["picr", swap("      if (got.pictureDropped) { signinState().pictureOff = Date.now(); signinSave(); } /* plant:picture-off-keep */\n", ""), "the refusal not remembered, so the next sign-in asks User.Read again"],
  ["picr", swap("  if (Number.isSafeInteger(d.pictureOff) && d.pictureOff > 0) out.pictureOff = d.pictureOff; /* plant:picture-off-file */\n", ""), "the refusal not read back at a start"],
  ["picr", swap("  io.pictureOff = st.pictureOff > 0 && Date.now() - st.pictureOff < PICTURE_OFF_MS; /* plant:picture-off-read */", "  io.pictureOff = st.pictureOff > 0; /* plant:picture-off-read */"), "the refusal kept for ever, so an organisation that approves User.Read later never shows the picture"],
  ["pic", swap("const PICTURE_GOOGLE = /^https:\\/\\/lh3\\.googleusercontent\\.com\\/", "const PICTURE_GOOGLE = /^https:\\/\\/[a-z0-9.-]+\\/"), "Google's picture fetched from any host its token names"],
  ["pic", swap("      if (!url || (k && k.who === who && k.source === url && !signinPictureDue())) return false; /* plant:picture-new-only */", "      if (!url) return false; /* plant:picture-new-only */"), "Google's picture fetched again at every renewal"],
  ["pic", swap("  if (typeof signinPictureKeep === \"function\") signinPictureKeep(null); /* plant:picture-forget-leave */\n", ""), "the picture kept after a sign out"],
  ["pic", swap("    const type = bytes ? signinPictureType(bytes) : \"\"; /* plant:picture-type */", "    const type = bytes ? \"png\" : \"\"; /* plant:picture-type */"), "bytes that are no image kept as a picture"],
  ["picf", swap("provider === \"microsoft\" && res.status !== 200 && res.status !== 429 && (res.status < 500 || res.status === 501)) res = await ask(PICTURE_GRAPH_PLAIN); /* plant:picture-fallback */", "provider === \"microsoft\" && false) res = await ask(PICTURE_GRAPH_PLAIN); /* plant:picture-fallback */"), "the unsized address never asked, so a personal account's photo is never shown"],
  ["picf", swap("provider === \"microsoft\" && res.status !== 200 && res.status !== 429 && (res.status < 500 || res.status === 501)) res = await ask(PICTURE_GRAPH_PLAIN); /* plant:picture-fallback */", "provider === \"microsoft\" && res.status !== 200 && (res.status < 500 || res.status === 501)) res = await ask(PICTURE_GRAPH_PLAIN); /* plant:picture-fallback */"), "a 429 asks the unsized address as a refusal does"],
  ["picf", swap("provider === \"microsoft\" && res.status !== 200 && res.status !== 429 && (res.status < 500 || res.status === 501)) res = await ask(PICTURE_GRAPH_PLAIN); /* plant:picture-fallback */", "provider === \"microsoft\" && res.status !== 200 && res.status !== 429) res = await ask(PICTURE_GRAPH_PLAIN); /* plant:picture-fallback */"), "a 5xx asks the unsized address as a refusal does"],
  ["picf", swap("provider === \"microsoft\" && res.status !== 200 && res.status !== 429 && (res.status < 500 || res.status === 501)) res = await ask(PICTURE_GRAPH_PLAIN); /* plant:picture-fallback */", "provider === \"microsoft\" && res.status !== 200 && res.status !== 429 && res.status < 500) res = await ask(PICTURE_GRAPH_PLAIN); /* plant:picture-fallback */"), "a 501 is read as transient, so the sized address's own refusal asks nothing more"],
  ["picf", swap("provider === \"microsoft\" && res.status !== 200 && res.status !== 429 && (res.status < 500 || res.status === 501)) res = await ask(PICTURE_GRAPH_PLAIN); /* plant:picture-fallback */", "provider === \"microsoft\" && res.status !== 429 && (res.status < 500 || res.status === 501)) res = await ask(PICTURE_GRAPH_PLAIN); /* plant:picture-fallback */"), "a sized 200 asks the unsized address as well"],
  ["picf", swap("    if (res.status === 404 && provider === \"microsoft\") {", "    if (res.status !== 200 && provider === \"microsoft\") {"), "any answer but a 200 from the unsized address drops the held picture"],
  ["picf", swap("    const bytes = res.status === 200 ? await signinPictureBytes(res) : null;", "    const bytes = res.status === 200 ? Buffer.from(await res.arrayBuffer()) : null;"), "the second request's answer read whole, past the cap"],
  ["picf", swap("/* plant:picture-fallback */\n", "/* plant:picture-fallback */\n    if (provider === \"microsoft\" && res.status !== 200 && res.status !== 429 && (res.status < 500 || res.status === 501)) res = await ask(PICTURE_GRAPH_PLAIN);\n"), "a third request after the unsized address refused too"],
  ["pic", swap("picture ? { picture: picture } : {}, /* plant:view-clock */ /* plant:view-picture */", "{}, /* plant:view-clock */ /* plant:view-picture */"), "the view carries no picture, so the desk shows the initial"],
  ["n0", swap("    const storeOffer = j.storeOffer === true; /* plant:offer-read */", "    const storeOffer = true; /* plant:offer-read */"), "every answer read as an offer"],
  ["n0", swap("  if (!storeOffered()) { storeSyncStop(); return null; } /* plant:look-offer */", "  /* plant:look-offer */"), "a look without the offer"],
  ["n0", swap("held && storeOffered() && signinOffered()", "held && signinOffered()"), "the row shown without the offer"],
  ["z7", swap("  tellStore(); /* the page's sync bubbles close: no row stands signed out */ /* plant:signout-tell-store */", "  /* plant:signout-tell-store */"), "a sign out tells the page nothing of the store, so the account question stays open"],
  ["z10", swap("  if (out) storeOffAfter =", "  if (false) storeOffAfter ="), "Off acts on nothing while the first look is out, so its store stays live elsewhere and this computer stays listed"],
  ["z10", swap("&& storeWho(signinState().held) === who) storeOvertaken = {", "&& false) storeOvertaken = {"), "the overtaken look's keys not handed to the switch"],
  ["z6", swap("      const fresh = await storeSigninFresh(); /* plant:grant-signin-fresh */", "      const fresh = true; /* plant:grant-signin-fresh */"), "the grant asked with an hour-old sign-in, refused for a day"],
  ["z6", swap("!fresh && renewable() ? { why: \"unreached\" } : got;", "false ? { why: \"unreached\" } : got;"), "a refusal the renewal could not"],
  ["z11", swap("storeSyncStop(); storeSyncCalm(); /* plant:forget-calm */", "storeSyncStop(); /* plant:forget-calm */"), "the merge armed before a sign out runs after it"],
  ["z11", swap(" && !!storeWho(signinState().held); /* plant:store-seated-merge */", "; /* plant:store-seated-merge */"), "a change made signed out arms the merge into the earlier account's sync state"],
  ["z2", swap("    if (storeSyncing && Object.keys(rewind).length) storeSyncing.untake(rewind); /* plant:desk-untake */\n", ""), "what the sync took is not taken again once the page's write from a copy without it lands, so the next merge reads it as this computer's removal"],
  ["lg", swap(" row.ledgered = !!sy && sy.ledgered(); } /* plant:store-view-ledgered */", " row.ledgered = false; } /* plant:store-view-ledgered */"), "the row never says a ledger exists"],
  ["lg", swap("  if (row.shown && storeState().ended === true) row.ledgered = false; /* plant:store-view-ended */\n", ""), "an ended store still reads as a ledger that will merge"],
  ["lg", swap("    aside: s => storeSyncAside(s), away:", "    away:"), "an adopted store takes"],
  ["lg", swap("  if (keys) s.ended = true; /* plant:store-ended-set */\n", ""), "Off everywhere does not mark the store ended"],
  ["lg", swap("  if (sync && look.state === \"on\" && storeState().ended) { storeState().ended = false; storeSave(); } /* plant:store-ended-clear */\n", ""), "a store adopted again leaves the ended mark standing"],
  ["lw", swap(" s.full = false; /* plant:store-mine-ended */", " s.full = false; s.ended = false; /* plant:store-mine-ended */"), "an account taking store.json lets the ended mark go, so the ended store's ledger is carried into its store"],
  ["le", swap("  if (look.state === \"on\") storeFresh = false;\n", "  if (look.state === \"on\") { storeFresh = false; if (storeState().ended) { storeState().ended = false; storeSave(); } }\n"), "the ended mark let go before the sync's turn, so a stop between the two carries the ended store's ledger into the new one"],
  ["z2", swap("    for (const k of w.dropped) delete patch[k];\n", ""), "a key the shell cleared whole is written back by the page's write from a copy that still held it"],
];
for (const [id, change, what] of PLANTS) {
  const line = "p " + id + " in a copy of shell/main.js turns " + id + " red (" + what + ")";
  if (PLANTS_OFF) { skip(line); continue; }
  const next = change(MAIN);
  if (next === null) { check(false, line + ": the plant's anchor is not in shell/main.js once"); continue; }
  const r = await safe(() => scenes[id](next));
  check(results[id] && results[id].ok === true && r.ok !== true, line + ": " + (r.ok !== true ? "the leg turned red, " : "the leg still held, ") + String(r.detail).slice(0, 300));
}

try { fs.rmSync(WORK, { recursive: true, force: true }); } catch { /* a temp folder */ }
console.log("#counts checks=" + asserted + " skipped=" + skipped + " failed=" + failed + " expected=" + EXPECTED);
if (asserted + skipped < EXPECTED) {
  console.log("SUITE DID NOT COMPLETE: " + (asserted + skipped) + " of " + EXPECTED + " checks ran");
  process.exit(78);
}
console.log(failed ? "  RESULT: FAIL " + failed + " of " + asserted : "  RESULT: ok " + asserted + " check(s)");
process.exit(Math.min(failed, 63));
