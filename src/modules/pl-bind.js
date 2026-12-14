/* POLISH ONE-LETTER WORDS STAY WITH THE WORD AFTER THEM: a, i, o, u, w and z, capitals too, take a no-break space
   wherever Polish is set in a bubble, a note or a field hint, so no line ends on one. Applied where the words are
   drawn and never in the string table, and only to text known to be Polish: English "a" is an article. */
const PL_BIND=/(?<=^|[\s(„])([aiouwzAIOUWZ]) (?=\S)/g;
/* Left whole, in this order: a <code> element, which shows a token exactly as typed; an element marked as another
   language (lang other than pl), which is not Polish; any other tag, whose attributes are not text. */
const PL_BIND_HTML=/(<code\b[^>]*>[\s\S]*?<\/code>|<([a-zA-Z][a-zA-Z0-9]*)\b[^>]*\slang="(?!pl")[^"]*"[^>]*>[\s\S]*?<\/\2>|<[^>]*>)|(?<=^|[\s(„>])([aiouwzAIOUWZ]) (?=\S)/g;
/** Plain text: every one-letter word followed by one plain space and a word is bound to it. */
function plBind(s){
  return String(s==null?"":s).replace(PL_BIND,"$1\u00a0");
}
/** Markup: the same, read in the Polish text between tags only. */
function plBindHtml(h){
  return String(h==null?"":h).replace(PL_BIND_HTML,(all,kept,name,letter)=>kept ? kept : letter+"\u00a0");
}
export {
  plBind,
  plBindHtml
};
