/* POLISH ONE-LETTER WORDS STAY WITH THE WORD AFTER THEM: a, i, o, u, w and z, capitals too, take a no-break space
   wherever Polish is set in a bubble, a note or a field hint, so no line ends on one. Applied where the words are
   drawn and never in the string table, and only to text known to be Polish: English "a" is an article. */
const PL_BIND=/(?<=^|[\s(„])([aiouwzAIOUWZ]) (?=\S)/g;
const PL_BIND_HTML=/(<[^>]*>)|(?<=^|[\s(„>])([aiouwzAIOUWZ]) (?=\S)/g;
/** Plain text: every one-letter word followed by one plain space and a word is bound to it. */
function plBind(s){
  return String(s==null?"":s).replace(PL_BIND,"$1\u00a0");
}
/** Markup: the same, read in the text between tags only, so a tag's attributes are left as written. */
function plBindHtml(h){
  return String(h==null?"":h).replace(PL_BIND_HTML,(all,tag,letter)=>tag ? tag : letter+"\u00a0");
}
export {
  plBind,
  plBindHtml
};
