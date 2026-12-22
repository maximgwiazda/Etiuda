/* THE CUSTOMER'S NAME AS THE ENGINE WRITES IT, in one place because two readers must agree on it: a reply's {NAME_VOCATIVE} fill
   and the tab that names the conversation. A leaf that imports nothing, so either may import it without joining a cycle.
   (The vocative a Polish reply declines the first name into is the fill's, since it depends on the card's language;
   the tab names the person, so it carries the name as the chat gave it, written once, in capitals as a name is.) */

/* CAPITALS ARE CHANGED ONLY WHERE THE WHOLE NAME WAS TYPED IN ONE CASE, so McDonald and van der Berg stay as typed.
   A booking's SURNAME/FIRST TITLE, shouted or titled, is read first name first and without the title. */
function formatPaxName(raw){
  let s=String(raw||"").trim().replace(/\s+/g," ");
  const booked=/^([^\/\d]+?) ?\/ ?([^\/\d]+)$/.exec(s);
  if(booked){
    const given=booked[2].split(" ");
    const titled=given.length>1 && /^(mr|mrs|ms|miss|mstr|mx|dr)\.?$/i.test(given[given.length-1]);
    if(titled) given.pop();
    if(titled || s===s.toUpperCase()) s=given.join(" ")+" "+booked[1];
  }
  if(s!==s.toUpperCase() && s!==s.toLowerCase()) return s;
  return s.split(" ").filter(Boolean).map(w=>
    /^(ii|iii|iv)$/i.test(w) ? w.toUpperCase() : w.split("-").map(p=>
      (p.charAt(0).toUpperCase()+p.slice(1).toLowerCase())
        .replace(/^(\p{L}['’])(\p{L})/u, (_,lead,c)=>lead+c.toUpperCase())
    ).join("-")
  ).join(" ");
}
/* EVERYTHING AFTER THE FIRST NAME, less Jr and its like, an initial and a known second given name. Where this cannot
   tell, the word is kept: a given name too many still carries the surname, a surname word dropped names somebody else. */
const SECOND_GIVEN=new Set(("maria marie mary anna ann anne jane elizabeth louise rose grace ewa zofia john paul peter james "
  +"michael lee jan piotr paweł andrzej józef jose josé juan luis jean pierre").split(" "));
function paxSurname(full){
  const words=String(full||"").split(" ").slice(1).map(w=>w.replace(/,+$/,"")).filter(Boolean);
  while(words.length && /^(jr|sr|jnr|snr|ii|iii|iv)\.?$/i.test(words[words.length-1])) words.pop();
  while(words.length>1 && (/^\p{L}\.?$/u.test(words[0]) || SECOND_GIVEN.has(words[0].toLowerCase()))) words.shift();
  return words.join(" ");
}
/* The first name alone, shaped as formatPaxName shapes it; "" for no name. */
function paxFirstName(raw){ return formatPaxName(raw).split(" ")[0]||""; }
export { formatPaxName, paxFirstName, paxSurname };
