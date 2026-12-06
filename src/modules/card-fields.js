import { CONTENT_LANGS, langColumn } from "./content-model.js";
import { VAR_ADDRESS_PL, VAR_ADDRESS_EN } from "./variables.js";

/* ---- Which language a card speaks: normally the EN/PL toggle decides; a card may
   PIN itself, and then shows that version and resolves every token in it whatever the
   toggle says. For internal comments - English on every desk - which today duplicate
   their English into the Polish field: works for the text, does nothing for the tokens. */
/* ONE TABLE SAYS WHERE EVERY TRANSLATABLE CARD FIELD LIVES, per language. Readers and the
   plumbing both go through it, so adding a language is an entry here rather than a new suffix
   threaded through the export, the importer, the override and the editor. CONTENT_LANGS is the
   declared order and its FIRST entry is primary: the language a card id is derived from, and
   the one a missing translation falls back to. */
const CARD_FIELD_KEY={
  t:    {en:"t",    pl:"tPl"},
  body: {en:"en",   pl:"pl"},
  note: {en:"note", pl:"notePl"}
};
const CARD_TEXT_FIELDS=Object.keys(CARD_FIELD_KEY);
/* Stored on a card, set from the editor, carried by the format - but neither a translation nor
   a boolean flag, so the two loops that handle those both used to miss it. Everything that
   copies a card field must include this list. */
const CARD_PLAIN_FIELDS=["lockLang","addressEn","addressPl"];
/* THE ADVANCED FLAGS, NAMED ONCE, with the box each one lives in. Six sites used to list
   this set by hand and four had drifted, every one of them dropping a different member.
   The id belongs here rather than beside the markup for exactly that reason: a second list
   is a second thing to forget. */
const CARD_FLAG_BOX={alt:"meAlt",seq:"meSeq",firstOnly:"meFirst",paxVoc:"meVoc",
  allIntents:"meAllIntents",intentTop:"meIntentTop"};
const CARD_FLAGS=Object.keys(CARD_FLAG_BOX);
/* The flags with no box in Advanced (the editor's stamp writes commits): carried, compared and exported
   like the others, but a caller that does not hold one has not unticked it (overrideAgainstBase reads them only when carried). */
const CARD_UNBOXED_FLAGS=["commits"];
/* Fields no editor writes yet. A whole entry replaced by a save takes them from the entry it replaces,
   or the save would drop them. Text fields are never carried: an emptied one stays empty. */
const CARD_UNWRITTEN_FIELDS=["retired","from","fromName","fromAt","ext"];
function carryUnwritten(entry,was){
  if(was) CARD_UNWRITTEN_FIELDS.forEach(f=>{ if(was[f]!=null) entry[f]=was[f]; });
  return entry;
}
/* paxVoc is the exception at every site. ABSENT means "follow firstOnly", so it compares by
   EFFECT through paxVocOn() and is stored even when 0 - deleting a false one the way a plain
   flag is deleted would let the fallback switch it back on. */
const CARD_BOOL_FLAGS=CARD_FLAGS.concat(CARD_UNBOXED_FLAGS).filter(f=>f!=="paxVoc");
/* ABSENT MEANS "as it behaved before this existed": the vocative rode on firstOnly, so a
   catalog written without the flag keeps exactly the sentences it had. Present decides for
   itself - including a 0 on a card that also fills the first name only, which is the case
   that had no way to be expressed. */
function paxVocOn(m){
  if(m && m.paxVoc!=null) return !!(+m.paxVoc);
  return !!(m && m.firstOnly);
}
/* THE MANUAL OVERRIDE OF {PAX}: on, the card's form and two boxes decide; off, the catalog's address
   does, Etiuda's own being the first name in the vocative. ABSENT IS DERIVED, as paxVoc is: a form, or
   boxes saying anything else, read as overridden, so a card keeps the sentence it had. */
function paxOwnOn(m){
  if(m && m.paxOwn!=null) return !!(+m.paxOwn);
  return !!m && (!!(m.addressEn || m.addressPl) || !(m.firstOnly && paxVocOn(m)));
}
/* THE FORM A CARD'S OVERRIDE ADDRESSES BY, per grammar language: Studio's choices for a team's
   address bar its first, which here is the name the two boxes shape, written as no form at all. */
const PAX_ADDRESS_KEY={en:"addressEn", pl:"addressPl"};
const PAX_ADDRESS_FORMS={en:VAR_ADDRESS_EN.filter(k=>k!=="first"), pl:VAR_ADDRESS_PL.filter(k=>k!=="first")};
function paxAddressOf(m,L){
  const k=Object.prototype.hasOwnProperty.call(PAX_ADDRESS_KEY,L) ? PAX_ADDRESS_KEY[L] : "";
  const v=(k && m && m[k]!=null) ? String(m[k]) : "";
  return (k && PAX_ADDRESS_FORMS[L].indexOf(v)>-1) ? v : "";
}
/* What the editor's switch shows: a derived override only where the card's text uses {PAX} or {NAME_VOCATIVE}. */
function cardUsesPax(m){
  return !!m && cardFieldKeys("body").concat(cardFieldKeys("note")).some(k=>{
    const s=String(m[k]==null?"":m[k]);
    return s.indexOf("{PAX}")>-1 || s.indexOf("{NAME_VOCATIVE}")>-1;
  });
}
function paxOwnShown(m){
  if(m && m.paxOwn!=null) return !!(+m.paxOwn);
  return paxOwnOn(m) && cardUsesPax(m);
}
/* KEYWORDS ARE NOT A TRANSLATION. A title, a macro and a note each have a VERSION per language;
   the words someone might type to find the card only accumulate. Splitting them asks the editor
   which language a reference code belongs to - a question with no answer - and would have it retyped in
   every tab a new language adds. Search reads one bag either way. */
const CARD_SHARED_FIELDS=["k"];
// A pre-1.0 file spelled the keyword field in full.
const CARD_KEY_ALIAS={k:"keywords"};
// The code's OWN entry or none: the trap is at v2ColKey in catalog-v2.js.
function cardFieldKey(field,l){
  const map=CARD_FIELD_KEY[field];
  if(!map) return "";
  return Object.prototype.hasOwnProperty.call(map,l) ? map[l] : langColumn(field,l);
}
/* Every storage key a field uses, in declared order - for the plumbing that must carry ALL of
   them rather than choose one. */
/* THE CODES DEFAULT TO THE DECLARED SET, and a caller passes its own where it holds a catalog
   that has not been adopted: the importer validates a file before setContentLangs has run, so
   asking the live list there would read the OUTGOING catalog's languages. */
function cardFieldKeys(field,codes){
  return (codes||CONTENT_LANGS).map(l=>cardFieldKey(field,l)).filter(Boolean);
}
function cardStorageKeys(codes){
  const out=[];
  CARD_TEXT_FIELDS.forEach(f=>cardFieldKeys(f,codes).forEach(k=>{ if(out.indexOf(k)<0) out.push(k); }));
  CARD_SHARED_FIELDS.forEach(k=>{ if(out.indexOf(k)<0) out.push(k); });
  return out;
}
/* Written unconditionally by an export and demanded by the importer: both macro languages, and
   the primary title an id is built from. */
function cardRequiredKeys(codes){
  const cs=codes||CONTENT_LANGS;
  return cardFieldKeys("body",cs).concat(cardFieldKey("t",cs[0]));
}

export {
  cardFieldKey,
  cardFieldKeys,
  cardStorageKeys,
  cardRequiredKeys,
  CARD_TEXT_FIELDS,
  CARD_PLAIN_FIELDS,
  CARD_FLAG_BOX,
  CARD_FLAGS,
  CARD_BOOL_FLAGS,
  CARD_UNBOXED_FLAGS,
  carryUnwritten,
  paxVocOn,
  paxOwnOn,
  paxOwnShown,
  cardUsesPax,
  PAX_ADDRESS_KEY,
  PAX_ADDRESS_FORMS,
  paxAddressOf,
  CARD_SHARED_FIELDS,
  CARD_KEY_ALIAS
};
