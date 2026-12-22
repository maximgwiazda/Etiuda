/* THE SIGNATURE A CATALOG ARRIVED WITH, read by the engine's own verifier against the key this desk
   trusts for it: on a desk that joined a team, its pinned lead's, and on any other desk the ring the
   host finds beside the catalogs (board 605). A warning and never a refusal: every state still
   loads. */
import { v2SigState, v2RingRead, V2_SIG_VALID, V2_SIG_NONE, V2_SIG_INVALID, V2_SIG_UNKNOWN, V2_SIG_ALG } from "./catalog-v2.js";
import { catalogDocOf, eCatalogSignature } from "./catalog.js";
import { eCatalogRing, eCatalogLeads } from "./host.js";
import { nsGet, nsSet, nsDel } from "./storage.js";
import { t } from "./ui-lang.js";
import { esc } from "./esc.js";
import { ICON_SHIELD_SIGNED, ICON_SHIELD_NONE, ICON_SHIELD_CHANGED } from "./icons.js";

const TRUST_KEY="CatalogTrust";
const SIGNER_KEY="CatalogSigner";
const SIGNER_PUB_KEY="CatalogSignerPub";
const LED_KEY="CatalogLed";
const AUTHORED_KEY="CatalogAuthored";
const TRUST_WAIT_MS=2000;
const TRUST_OF=(typeof WeakMap==="function")?new WeakMap():null;
/* The leads the host last answered, as one string: a check made under other leads is made again (catalogTrust). */
let trustLeadsSeen="", trustLeadRows=null;
/* The public the catalog in use was held under and its print (heldCatalogPrint). */
let heldPrintOf={pub:"", print:""};
function leadsMarkOf(leads){ return (leads||[]).map(l=>String(l&&l.keyId||"")+":"+String(l&&l.public||"")+(l&&l.catalog!==undefined ? "@"+String(l.catalog) : "")).join(","); }
function leadsAsked(){ return eCatalogLeads().then(leads=>{ trustLeadsSeen=leadsMarkOf(leads); trustLeadRows=leads; return leads; }); }
/* The first 16 hex of the SHA-256 of a raw public, the print the shell gives a lead (leadPrint) and the desks compare.
   "" for anything that is not a public, or where there is no digest. */
function keyPrintOf(pubHex){
  const subtle=globalThis.crypto&&globalThis.crypto.subtle;
  if(!subtle || !/^[0-9a-f]{64}$/.test(String(pubHex||""))) return Promise.resolve("");
  const raw=new Uint8Array(32);
  for(let i=0;i<32;i++) raw[i]=parseInt(pubHex.slice(i*2,i*2+2),16);
  return subtle.digest("SHA-256", raw).then(buf=>{
    const b=new Uint8Array(buf);
    let hex="";
    for(let i=0;i<8;i++) hex+=b[i].toString(16).padStart(2,"0");
    return hex;
  }).catch(()=>"");
}
/* THE KEY THIS DESK TRUSTS. A desk that joined a team trusts its pinned lead's key alone, as the shell does when it
   chooses an edition (shell/main.js catalogLeadOk): valid only where a pinned lead's key verifies the file under that lead's
   own key id, with a ring beside it or none, and never valid otherwise, whatever the ring says, since the ring is the share's to write. The ring
   may still say what is wrong: a file changed since it was signed. A file naming a pinned lead's key id that the lead's
   key does not verify has changed since it was signed too, and any other signature is a key this desk does not know.
   An author's key counts for the one catalog its row names (`catalog`). A desk outside any team reads the ring alone, as before.
   Resolves {state, pub, author}, pub the public that verified it, author where that is an author's. */
function deskSigState(doc,leads){
  const sig=doc.sig;
  const kid=String(sig&&sig.keyId!=null?sig.keyId:""), id=String(doc.id==null?"":doc.id);
  const byRing=()=>eCatalogRing().then(text=>{
    const ring=v2RingRead(text).ring;
    return v2SigState(doc,ring).then(s=>({state:s, pub:s===V2_SIG_VALID ? String(ring[id][kid]) : ""}));
  });
  if(!leads.length) return byRing();
  if(!sig || typeof sig!=="object" || sig.value==null || String(sig.value)==="") return Promise.resolve({state:V2_SIG_NONE, pub:""});
  // The shell's own test of the signature's form, so a value it would not verify is not verified here.
  const formed=sig.alg===V2_SIG_ALG && /^[0-9a-fA-F]{128}$/.test(String(sig.value)); /* plant:page-hex-case */
  const byLead=l=>formed && (!l.keyId || l.keyId===kid) && (l.catalog===undefined || l.catalog===id) ? v2SigState(doc,{[id]:{[kid]:l.public}}).then(s=>s===V2_SIG_VALID ? l : null) : Promise.resolve(null);
  return leads.reduce((was,l)=>was.then(hit=>hit || byLead(l)),Promise.resolve(null))
    .then(hit=>hit ? {state:V2_SIG_VALID, pub:hit.public, author:hit.catalog!==undefined} : byRing().then(r=>({pub:"", state:
      r.state===V2_SIG_INVALID || (r.state===V2_SIG_UNKNOWN && leads.some(l=>l.keyId===kid && (l.catalog===undefined || l.catalog===id))) ? V2_SIG_INVALID : V2_SIG_UNKNOWN})));
}
/* Begun once per catalog object and set of leads, and "" for one with no document behind it. The document is
   copied before the leads and the ring are awaited, so the bytes verified are the file as it was read.
   A valid answer keeps the public that verified it and that public's print, which names the team leader who signed it. */
function catalogTrust(c){
  const doc=catalogDocOf(c);
  if(!doc || !TRUST_OF) return Promise.resolve("");
  const had=TRUST_OF.get(c);
  if(had && (!had.done || had.leads===trustLeadsSeen)) return had.wait; /* plant:trust-leads-keyed */
  let snap=null;
  try{ snap=JSON.parse(JSON.stringify(doc)); }catch(e){ snap=null; }
  const entry={done:false, state:"", pub:"", print:"", led:false, author:false, rows:[], leads:trustLeadsSeen};
  entry.wait=(snap ? leadsAsked().then(leads=>{ entry.led=leads.length>0; entry.leads=leadsMarkOf(leads); entry.rows=leads; return deskSigState(snap,leads); }) : Promise.resolve({state:"", pub:""}))
    .then(r=>keyPrintOf(r.pub).then(print=>({state:r.state, pub:r.pub, author:r.author===true, print:print})))
    .catch(()=>({state:"", pub:"", print:""}))
    .then(r=>{
      entry.done=true; entry.state=String(r.state||"");
      entry.pub=entry.state===V2_SIG_VALID ? String(r.pub||"") : ""; entry.author=!!entry.pub && r.author===true; entry.print=entry.pub ? String(r.print||"") : "";
      return entry.state;
    });
  TRUST_OF.set(c,entry);
  return entry.wait;
}
function trustEntry(c){
  const e=TRUST_OF && c && typeof c==="object" ? TRUST_OF.get(c) : null;
  return (e && e.done) ? e : null;
}
function trustSettled(c){ const e=trustEntry(c); return e ? e.state : ""; }
/* The print of the public that verified this catalog, or AUTHOR_PRINT where that is an author's the leader lets write it. */
const AUTHOR_PRINT="author";
function trustPrint(c){ const e=trustEntry(c); return !e ? "" : e.author ? AUTHOR_PRINT : e.print; }
/* Whether a team leader was pinned when this catalog's check answered. */
function trustLed(c){ const e=trustEntry(c); return !!(e && e.led); }
/* Settles with the state, or with "" once the wait is over: loading never hangs on a signature. */
function whenTrusted(c){
  return new Promise(done=>{
    const late=setTimeout(()=>done(trustSettled(c)),TRUST_WAIT_MS);
    catalogTrust(c).then(s=>{ clearTimeout(late); done(s); });
  });
}
/* The signing key's id is kept only while the state is valid, so the floor held under one key is not one for another. */
function rememberSigner(c,state){
  const doc=catalogDocOf(c);
  const sig=doc&&doc.sig;
  const kid=state===V2_SIG_VALID && sig && sig.keyId ? String(sig.keyId) : "";
  if(kid) nsSet(SIGNER_KEY,kid); else nsDel(SIGNER_KEY);
}
/* WHAT THE DESK HOLDS FOR THE CATALOG IN USE: the state, and while it is valid the signing key's id (the floor's), the
   public that verified it (a pinned lead's question, settleHeldTrust) and whether that public was a pinned lead's, all
   written or cleared together from one check. */
function holdTrust(c,state){
  if(state) nsSet(TRUST_KEY,state); else nsDel(TRUST_KEY);
  rememberSigner(c,state);
  const e=trustEntry(c), pub=state===V2_SIG_VALID && e ? e.pub : "";
  if(pub) nsSet(SIGNER_PUB_KEY,pub); else nsDel(SIGNER_PUB_KEY);
  if(pub && e.led) nsSet(LED_KEY,"1"); else nsDel(LED_KEY);
  /* Kept while the answer about the same catalog is no longer valid: an author the leader has stopped wrote it all the same. */
  if(pub && e.author) nsSet(AUTHORED_KEY,pub); else if(pub) nsDel(AUTHORED_KEY);
  if(pub && e.print) heldPrintOf={pub:pub, print:e.print};
}
/* The catalog in use read again, itself unchanged: a new answer about its key does not change that it came from a lead. */
function holdAgain(c,state){
  const from=heldFromLead();
  holdTrust(c,state);
  if(from) nsSet(LED_KEY,"1"); /* plant:lead-from-kept */
}
/* Every activation writes the state of what it stores, or clears it, so the key never speaks for
   a catalog it was not read from. */
function recordCatalogTrust(c){ nsDel(AUTHORED_KEY); holdTrust(c,trustSettled(c)); }
function heldCatalogTrust(){ return nsGet(TRUST_KEY)||""; }
function heldCatalogSigner(){ return nsGet(SIGNER_KEY)||""; }
/* The print of the public the catalog in use is held valid under, or "" until it is known: kept beside the stored public
   when a check holds it, and worked out from that public, for the next paint, where this load has not held one. */
function heldCatalogPrint(){
  const pub=heldCatalogTrust()===V2_SIG_VALID ? (nsGet(SIGNER_PUB_KEY)||"") : "";
  if(!pub) return "";
  if(nsGet(AUTHORED_KEY)===pub) return AUTHOR_PRINT;
  if(heldPrintOf.pub===pub) return heldPrintOf.print;
  keyPrintOf(pub).then(print=>{ if(print && (nsGet(SIGNER_PUB_KEY)||"")===pub) heldPrintOf={pub:pub, print:print}; });
  return "";
}
/* Settles once heldCatalogPrint answers, for a list whose rows are drawn by it. */
function heldPrintKnown(){
  const pub=heldCatalogTrust()===V2_SIG_VALID ? (nsGet(SIGNER_PUB_KEY)||"") : "";
  if(!pub || heldPrintOf.pub===pub) return Promise.resolve();
  return keyPrintOf(pub).then(print=>{ if(print && (nsGet(SIGNER_PUB_KEY)||"")===pub) heldPrintOf={pub:pub, print:print}; },()=>{});
}
/* Whether this catalog verified under the very public that verified the catalog in use, a pinned lead's where one is pinned. */
function signedAsHeld(c){ const e=trustEntry(c), pub=nsGet(SIGNER_PUB_KEY)||""; return !!e && e.state===V2_SIG_VALID && !!e.pub && e.pub===pub; }
/* Whether this catalog is the present team leader's: it verified under the one public the shell names for this folder's team, which still
   stands, or under the author's the leader now lets write this very catalog. Of several pinned, none is known to lead this catalog's team,
   so a new key among them is nobody's in particular. */
const leadPubs=rows=>[...new Set((rows||[]).filter(l=>l.catalog===undefined).map(l=>l.public))];
const authorPubs=(rows,id)=>(rows||[]).filter(l=>l.catalog!==undefined && l.catalog===id).map(l=>l.public);
function signedByLead(c){
  const e=trustEntry(c), id=String(c&&c.id||"");
  if(!(e && e.state===V2_SIG_VALID && e.led && e.pub)) return false;
  const one=rows=>leadPubs(rows).length===1;
  return [e.rows,trustLeadRows].every(rows=>one(rows) && (e.author ? authorPubs(rows,id).indexOf(e.pub)>=0 : leadPubs(rows)[0]===e.pub)); /* plant:lead-one */
}
/* WHO WRITES THIS CATALOG FOR THE TEAM NOW: the author the leader lets write it while one stands, else the leader. Where that is somebody
   else than wrote the one in use (an author accepted, stopped or replaced), the writer's edition is due whatever its number, since each
   counts their own; a file of the other's is never loaded over it unasked. */
function heldChangedHands(id){
  if(!heldFromLead() || leadPubs(trustLeadRows).length!==1) return false;
  const now=authorPubs(trustLeadRows,id)[0]||"", was=nsGet(AUTHORED_KEY)||"";
  return now!==was;
}
function signedByWriter(c){ const e=trustEntry(c); return signedByLead(c) && e.author===authorPubs(trustLeadRows,String(c.id||"")).length>0; }
/* Whether the catalog in use came from a pinned lead: it was held valid under one's key, replaced since or not. */
function heldFromLead(){ return nsGet(LED_KEY)==="1"; }
/* THE RING MAY ARRIVE AFTER THE CATALOG. Where the file this load was handed is the catalog in
   use, it is read again once a load, and a changed answer replaces the held one. */
let trustRechecked=false;
function rearmTrustRecheck(){ trustRechecked=false; }
function recheckHeldTrust(found,held,then){
  if(trustRechecked || !found || !held) return;
  trustRechecked=true;
  if(eCatalogSignature(found)!==eCatalogSignature(held)) return;
  catalogTrust(found).then(s=>{
    const e=trustEntry(found);
    if(!s || (s===heldCatalogTrust() && (e ? e.pub : "")===(nsGet(SIGNER_PUB_KEY)||""))) return;
    holdAgain(found,s);
    if(typeof then==="function") then();
  });
}
/* A HELD "VALID" ANSWERS TO THE PINNED LEAD AT EVERY LOAD, whether the shell hands a file this load or not. The stored
   catalog keeps no document, so beside its state the desk keeps the public that verified it when it was stored. With a
   lead pinned, valid stands where that public is a pinned lead's. Otherwise the file handed this load decides, where it is
   the catalog held, checked as any file is; and where no check this load can confirm it, the held catalog is a key this
   desk does not know. A desk outside any team keeps what it holds, as before. Settles with whether it lowered
   a held valid once its answer is written, and never rejects. */
function settleHeldTrust(found,held){
  let lowered=false;
  return leadsAsked().then(leads=>{
    const pub=nsGet(SIGNER_PUB_KEY)||"";
    const led=heldCatalogTrust()===V2_SIG_VALID && !!pub && leads.some(l=>l.public===pub);
    /* A held key that is no pinned lead's any more keeps the mark: the catalog came from a lead (heldFromLead). */
    if(led) nsSet(LED_KEY,"1"); else if(!leads.length) nsDel(LED_KEY);
    if(led) heldCatalogPrint();
    if(!leads.length || heldCatalogTrust()!==V2_SIG_VALID || led) return;
    const unconfirmed=()=>{ nsSet(TRUST_KEY,V2_SIG_UNKNOWN); nsDel(SIGNER_KEY); nsDel(SIGNER_PUB_KEY); lowered=true; };
    if(!found || !held || eCatalogSignature(found)!==eCatalogSignature(held)){ unconfirmed(); return; }
    return catalogTrust(found).then(s=>{ if(!s){ unconfirmed(); return; } holdAgain(found,s); lowered=s!==V2_SIG_VALID; });
  }).catch(()=>{}).then(()=>lowered);
}
/* The same answer for a list being drawn, or false once TRUST_WAIT_MS is over, as whenTrusted caps a row's wait: a host
   that never answers cannot hold the Library unpainted. */
function settleHeldTrustWithin(found,held){
  return new Promise(done=>{
    const late=setTimeout(()=>done(false),TRUST_WAIT_MS);
    settleHeldTrust(found,held).then(lowered=>{ clearTimeout(late); done(lowered); });
  });
}
/* A ROW'S SIGNATURE IS A SHIELD at the end of the catalog's name, never a line: gold with a tick where the team leader's signature
   holds, dashed where a team catalog is not signed or its signer is not known, crossed in amber where the file changed since it
   was signed. A person's own catalog carries none, in any state. What more can be said rides data-tip, for a bubble on hover
   or focus; the team leader is named in it by `who`, the name an invitation gave, and the bubble wears the team leader's disc
   for the first. */
function trustMarkHtml(state,team,who,author){
  if(!state || !team) return "";
  const name=String(who||"").trim();
  const asLead=(withName,without)=>name ? t(withName).split("{NAME}").join(name) : t(without);
  const [icon,cls,label,tip]=state===V2_SIG_VALID && author ? [ICON_SHIELD_SIGNED,"s-valid",t("Signed by its author"),t("Signed by its author, whom the team leader has accepted")]
    : state===V2_SIG_VALID ? [ICON_SHIELD_SIGNED,"s-valid",t("Signed by the team leader"),asLead("Signed by {NAME}, the team leader","Signed by the team leader")]
    : state===V2_SIG_NONE ? [ICON_SHIELD_NONE,"s-none",t("Not signed"),asLead("Not signed by the team leader. Ask {NAME} for a signed revision.","Not signed by the team leader. Ask the team leader for a signed revision.")]
    : state===V2_SIG_INVALID ? [ICON_SHIELD_CHANGED,"s-bad",t("Changed since signing"),asLead("Changed after signing. Ask {NAME} for a new revision.","Changed after signing. Ask the team leader for a new revision.")]
    : [ICON_SHIELD_NONE,"s-none",t("Unknown signature"),t("This computer does not recognise the signature.")];
  return '<span class="ec-key '+cls+'" role="img" data-trust="'+esc(state)+'" aria-label="'+esc(label)+'" tabindex="0" data-tip="'+esc(tip)+'"'
    +(state===V2_SIG_VALID && !author ?' data-tip-disc="1"':'')+'>'+icon+'</span>';
}
/* The offer's line. Unsigned is said there where it undoes a signature the desk now has, and wherever a team leader is pinned (`led`). */
function trustOfferLine(state,updating,led){
  if(state===V2_SIG_INVALID) return t("This file has changed since it was signed.");
  if(state===V2_SIG_UNKNOWN) return t("This file is signed with a key this computer does not know.");
  if(state===V2_SIG_NONE && updating && heldCatalogTrust()===V2_SIG_VALID)
    return t("The catalog loaded now is signed, and this revision is not.");
  if(state===V2_SIG_NONE && led) return t("Not signed by the team leader. Ask the team leader for a signed revision.");
  return "";
}

/* False only once the leads are known: before that a file of the held catalog may be the writer's, and is judged when it verifies. */
function handsMayDiffer(id){ return trustLeadRows===null || heldChangedHands(id); }
export {
  heldPrintKnown,
  catalogTrust,
  trustSettled,
  whenTrusted,
  trustPrint,
  trustLed,
  AUTHOR_PRINT,
  keyPrintOf,
  recordCatalogTrust,
  heldCatalogTrust,
  heldCatalogSigner,
  heldCatalogPrint,
  signedAsHeld,
  signedByLead,
  heldChangedHands,
  handsMayDiffer,
  signedByWriter,
  leadsAsked,
  heldFromLead,
  recheckHeldTrust,
  settleHeldTrust,
  settleHeldTrustWithin,
  rearmTrustRecheck,
  trustMarkHtml,
  trustOfferLine
};
