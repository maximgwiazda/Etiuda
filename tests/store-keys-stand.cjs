/* THE ROW OF A PERSON'S KEYS, standing in for the licence service's store/keys under the legs that run shell/sync/store.cjs: one row, in memory,
 * with the service's answers and refusals. `text` is what stands in it, as keyText writes it, as ended() writes an ended row, or null for none, so a
 * leg reads and sets it whole; `stale` a computer with no sign-in in the browser within the hour; `down` the service not reached; `sent` every body
 * asked. `ask(body)` is what the keeper takes. Required by legs, not a gate. */
"use strict";
const ENDED = "stand-in-ended-row";
function rowStand(o) {
  const st = Object.assign({ text: null, rev: 0, stale: false, down: false, sent: [] }, o);
  const read = () => { try { return JSON.parse(st.text); } catch { return null; } };
  st.ask = async body => {
    st.sent.push(JSON.stringify(body));
    if (st.down) throw new TypeError("fetch failed");
    const json = (status, x) => ({ status, bytes: Buffer.from(JSON.stringify(x)) });
    const row = st.text === null ? null : read(), ended = !!row && row.kind === ENDED, live = !!row && !ended;
    const stands = () => { const now = st.text === null ? null : read(); return { rev: now ? Math.max(st.rev, 1) : 0, rt: now ? now.rt : null, ended: !!now && now.kind === ENDED }; };
    const no = (status, reason) => json(status, Object.assign({ ok: false, reason }, status === 409 ? stands() : {}));
    if (body.act === "read") return json(200, Object.assign({ ok: true }, stands(), !live ? {} : st.stale ? { sealed: true } : { keys: { k: row.k, s: row.s, rt: row.rt, url: row.url } }));
    if (body.act === "create") { if (live) return no(409, "taken"); }
    else if (body.act !== "replace" && body.act !== "end") return no(400, "malformed");
    else if (st.stale) return no(403, "fresh");
    else if (!live || body.base !== stands().rev) return no(409, "moved");
    const at = stands().rev;
    st.text = body.act === "end" ? st.ended(row.rt) : JSON.stringify(Object.assign({ kind: "etiuda-store-key", format: 1 }, body.keys));
    st.rev = at + 1;
    return json(200, Object.assign({ ok: true }, stands()));
  };
  st.ended = rt => JSON.stringify({ kind: ENDED, rt });
  return st;
}
module.exports = { rowStand, isEnded: text => { try { return JSON.parse(text).kind === ENDED; } catch { return false; } } };
