import { CONTENT_LANGS, langColumn } from "./content-model.js";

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
/* Stored on a card and carried by the format - but neither a translation nor a boolean flag, so
   the two loops that handle those both used to miss it. Everything that copies a card field must
   include this list. */
const CARD_PLAIN_FIELDS=["lockLang","addressEn","addressPl"];
/* THE ADVANCED FLAGS, NAMED ONCE, with the box each one lives in. Six sites used to list
   this set by hand and four had drifted, every one of them dropping a different member.
   The id belongs here rather than beside the markup for exactly that reason: a second list
   is a second thing to forget. */
const CARD_FLAG_BOX={alt:"meAlt",seq:"meSeq",allIntents:"meAllIntents",intentTop:"meIntentTop"};
const CARD_FLAGS=Object.keys(CARD_FLAG_BOX);
/* The flags with no box in Advanced (the editor's stamp writes commits; firstOnly is a name field below): carried, compared
   and exported like the others, but a caller that does not hold one has not unticked it (overrideAgainstBase reads them only when carried). */
const CARD_UNBOXED_FLAGS=["commits","firstOnly"];
/* Fields no editor writes yet. A whole entry replaced by a save takes them from the entry it replaces,
   or the save would drop them. Text fields are never carried: an emptied one stays empty. */
const CARD_UNWRITTEN_FIELDS=["retired","from","fromName","fromAt","ext"];
function carryUnwritten(entry,was){
  if(was) CARD_UNWRITTEN_FIELDS.forEach(f=>{ if(was[f]!=null) entry[f]=was[f]; });
  return entry;
}
/* THE FORM OF THE CUSTOMER'S NAME A CARD ONCE SET FOR ITSELF. No fill reads these and no editor writes them:
   {PAX} and {NAME_VOCATIVE} follow the catalog's address alone. A save carries them as the card holds them. */
const CARD_NAME_FIELDS=["firstOnly","paxVoc","paxOwn","addressEn","addressPl"];
function carryNameFields(entry,m){
  if(m) CARD_NAME_FIELDS.forEach(f=>{ if(m[f]!=null && m[f]!=="") entry[f]=m[f]; });
  return entry;
}
/* paxVoc is the exception: ABSENT means "follow firstOnly", so an override compares it by EFFECT
   through paxVocOn() and it is never swept as a plain flag is, or the fallback would turn it back on. */
const CARD_BOOL_FLAGS=CARD_FLAGS.concat(CARD_UNBOXED_FLAGS);
function paxVocOn(m){
  if(m && m.paxVoc!=null) return !!(+m.paxVoc);
  return !!(m && m.firstOnly);
}
/* paxOwn the same: ABSENT IS DERIVED from the other name fields, so an override compares it by effect. */
function paxOwnOn(m){
  if(m && m.paxOwn!=null) return !!(+m.paxOwn);
  return !!m && (!!(m.addressEn || m.addressPl) || !(m.firstOnly && paxVocOn(m)));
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
  CARD_NAME_FIELDS,
  carryNameFields,
  paxVocOn,
  paxOwnOn,
  CARD_SHARED_FIELDS,
  CARD_KEY_ALIAS
};
