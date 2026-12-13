"use strict";
/* What a leg needs to make a team on the relay once a create must carry a grant: the invented test root and delegated key of
   relay/test/grant-vector.json (test keys that sign nothing real), a grant and a delegation made over them with any fault a leg
   wants, and a create body signed in the create-2 bytes. The relay under test is built with ROOTS, never the vendor's root. */
const crypto = require("node:crypto");
const core = require("../core.cjs");
const V = require("./grant-vector.json");

const PKCS8 = Buffer.from("302e020100300506032b657004220420", "hex");
const HOUR = 60 * 60 * 1000, DAY = 24 * HOUR;
const keyOf = (id, seed, pub) => ({ id, pub, privateKey: crypto.createPrivateKey({ key: Buffer.concat([PKCS8, Buffer.from(seed, "hex")]), format: "der", type: "pkcs8" }) });
const ROOT = keyOf(V.root.id, V.root.seed, V.root.pub), DELEGATE = keyOf(V.delegate.id, V.delegate.seed, V.delegate.pub);
const ROOTS = [ROOT.pub];
const sign = (key, bytes) => crypto.sign(null, bytes, key.privateKey).toString("hex");

/* A grant for a lead's public key, valid around `now` unless a leg says otherwise. `fields` overrides or adds fields before the
   signing, `omit` leaves fields out, `via` names a delegation, `signer` is ROOT unless given and `keyId` is its id unless given. */
function grantFor(leadPub, now, o) {
  const opts = o || {};
  const grant = Object.assign({ kind: "etiuda-relay-grant", format: 1, lead: leadPub, issued: now - HOUR, until: now + 30 * DAY, paid: true }, opts.fields || {});
  if (opts.via !== undefined) grant.via = opts.via;
  for (const k of opts.omit || []) delete grant[k];
  const signer = opts.signer || ROOT;
  grant.sig = { alg: "ed25519", keyId: opts.keyId || signer.id, value: "" };
  grant.sig.value = sign(signer, core.grantBytes(grant));
  return grant;
}

/* A delegation of the test delegated key, signed by ROOT unless given another signer. */
function delegationFor(now, o) {
  const opts = o || {};
  const d = Object.assign({ kind: "etiuda-delegation", format: 1, key: { id: DELEGATE.id, pub: DELEGATE.pub }, may: ["relay-grant"],
    from: now - 10 * DAY, until: now + 100 * DAY }, opts.fields || {});
  const signer = opts.signer || ROOT;
  d.sig = { alg: "ed25519", keyId: signer.id, value: "" };
  d.sig.value = sign(signer, core.delegationBytes(d));
  return d;
}

/* A grant signed by the delegated key under a delegation from ROOT. */
const delegatedGrantFor = (leadPub, now, o) => grantFor(leadPub, now, Object.assign({ via: delegationFor(now), signer: DELEGATE }, o || {}));

/* A seat certificate as the licence service signs one, for any desk key: of `licence`, issued at `issued` and running `span`, under a
   delegation of the test delegated key that may sign "licence". `o.pooled`, `o.deskOnly`, `o.member` (a following Studio's) and `o.lead` (a lead seat's) mark it,
   each signed as its line; `o.fields` overrides or adds fields before the signing (a mark added after it rides outside the signature);
   `o.signer` and `o.via` sign it under another service key; `o.forger` signs it with another private key; `o.person` names the person's pseudonym, random unless given.
   It names the person by `mark` (64 hex); `o.old` makes the shape issued before the mark, naming their seat `code` in its place and
   signed over those bytes, as a desk may still hold one. */
const MARK = crypto.createHash("sha256").update("seat-mark\nkit").digest("hex"), OLD_CODE = "ABCDEFGHJKMNPQRS";
function certFor(deskPub, licence, issued, span, o) {
  const opts = o || {};
  const signer = opts.signer || DELEGATE;
  const via = opts.via || delegationFor(issued, { fields: { may: ["licence"], key: { id: signer.id, pub: signer.pub } } });
  const c = Object.assign({ kind: "etiuda-seat-certificate", format: 1, licence, desk: deskPub, person: opts.person || crypto.randomBytes(32).toString("hex"),
    mark: MARK, issued, until: issued + span, via }, opts.pooled ? { pooled: true } : {}, opts.deskOnly ? { deskOnly: true } : {},
    opts.member ? { member: true } : {}, opts.lead ? { lead: true } : {}, opts.fields || {});
  if (opts.old) { delete c.mark; c.code = OLD_CODE; }
  c.sig = { alg: "Ed25519", keyId: signer.id, value: "" };
  /* The old shape's bytes are today's layout with the code where the mark now stands. */
  const signed = opts.old ? Object.assign({}, c, { mark: c.code, code: undefined }) : c;
  if (opts.old) delete signed.code;
  c.sig.value = sign(opts.forger || signer, core.certBytes(signed));
  return c;
}

/* A create's body: `lead` is { keyId, pub }, `signLead` signs bytes under the lead's key and answers 128 hex. `o.now` is the time
   the grant is made around (the create's t unless given), `o.grant` is a grant to carry in place of the good one (null carries
   none), `o.signedGrant` is the grant the signature covers, `o.bytes` the bytes it signs in place of the create-2 bytes. */
function createBody(rt, lead, t, signLead, o) {
  const opts = o || {};
  const now = opts.now !== undefined ? opts.now : t;
  const grant = opts.grant !== undefined ? opts.grant : grantFor(lead.pub, now, opts.grantOpts);
  const body = { rt, lead: { keyId: lead.keyId, pub: lead.pub }, t };
  if (grant !== null) body.grant = grant;
  const covered = opts.signedGrant !== undefined ? opts.signedGrant : grant;
  body.sig = signLead(opts.bytes || core.create2Bytes(rt, lead.keyId, t, covered));
  return Object.assign(body, opts.extra || {});
}

module.exports = { ROOT, DELEGATE, ROOTS, HOUR, DAY, grantFor, delegationFor, delegatedGrantFor, certFor, createBody };
