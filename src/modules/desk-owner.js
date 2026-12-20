/* WHOSE DESK THIS IS, kept across a start: a quit keeps the open conversations for the next one, and they are shown to nobody but
   the account they were left by (signin.js deskChangedHands). On this computer alone, since no sync follows the key, and as salted
   hashes of the account's address and name, never in readable form. */
import { lsGet, lsSet } from "./storage.js";
import { accountAddress, accountName } from "./agent.js";
import { flagSha256 } from "./card-flag.js";

const DESK_OWNER_KEY="eDeskOwner";
/* The account last seated, {salt, by, address, name}; null where none is kept or what is kept cannot be read. */
function deskOwnerKept(){
  let o=null;
  try{ o=JSON.parse(lsGet(DESK_OWNER_KEY)||"null"); }catch(e){}
  const mark=s=>s==="" || (typeof s==="string" && /^[0-9a-f]{64}$/.test(s));
  return o && typeof o.salt==="string" && o.salt && typeof o.by==="string" && mark(o.address) && mark(o.name)
    ? {salt:o.salt, by:o.by, address:o.address, name:o.name} : null;
}
/* The account seated now through the provider `by`, kept and answered, under the salt of the one before so the two compare; "" for an
   address or a name it did not give. */
function deskOwnerTake(by, salt){
  const s=salt || Array.from(crypto.getRandomValues(new Uint8Array(16)), b=>b.toString(16).padStart(2,"0")).join("");
  const mark=x=>x ? flagSha256(new TextEncoder().encode("etiuda-desk-owner\n"+s+"\n"+x)) : "";
  const now={salt:s, by:by, address:mark(accountAddress().toLowerCase()), name:mark(accountName())}, text=JSON.stringify(now);
  if(lsGet(DESK_OWNER_KEY)!==text) lsSet(DESK_OWNER_KEY, text);
  return now;
}

export {
  DESK_OWNER_KEY,
  deskOwnerKept,
  deskOwnerTake
};
