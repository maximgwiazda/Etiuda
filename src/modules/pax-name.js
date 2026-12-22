/* THE CUSTOMER'S NAME AS THE ENGINE WRITES IT, in one place because two readers must agree on it: a reply's {NAME_VOCATIVE} fill
   and the tab that names the conversation. A leaf that imports nothing, so either may import it without joining a cycle.
   (The vocative a Polish reply declines the first name into is the fill's, since it depends on the card's language;
   the tab names the person, so it carries the name as the chat gave it, written once, in capitals as a name is.) */

/* Held once, for the two functions below. "p." counts in lower case alone, a capital P. being an initial. */
const PAX_TITLE=/^(?:mr|mrs|ms|miss|mstr|mx|dr|prof|sir|madam|pan|pani|mgr|inż)\.?$/i;
const PAX_PARTICLE=/^(?:de|del|della|da|di|du|van|von|der|den|ten|ter|la|le)$/i;
/* A name typed in one case is set right whole; in a mixed one only its shouted or uncapitalised words are, so McDonald
   and van der Berg stay as typed. SURNAME/FIRST TITLE and SURNAME, FIRST read first name first, unless both sides of
   the comma are several words, which may be two people. A leading title is dropped where two words follow it. */
function formatPaxName(raw){
  let s=String(raw||"").trim().replace(/\s+/g," ").replace(/ ?,$/,"");
  const title=w=>w==="p." || PAX_TITLE.test(w);
  const suffix=/^(?:jr|sr|jnr|snr|ii|iii|iv|md|phd)\.?$/i;
  const booked=/^([^\/\d]+?) ?\/ ?([^\/\d]+)$/.exec(s), listed=/^([^,\/\d]+?) ?, ?([^,\/\d]+)$/.exec(s);
  if(booked){
    const given=booked[2].split(" ");
    const titled=given.length>1 && title(given[given.length-1]);
    if(titled) given.pop();
    if(titled || s===s.toUpperCase()) s=given.join(" ")+" "+booked[1];
  }else if(listed && (/^\S+$|^(?:van|von|de|del|da|di) /i.test(listed[1]) || !listed[2].includes(" "))){
    const given=listed[2].split(" ");
    if(given.length>1 && title(given[given.length-1])) given.pop();
    s=suffix.test(listed[2]) ? listed[1]+" "+listed[2] : given.join(" ")+" "+listed[1];
  }
  const words=s.split(" ").filter(Boolean);
  while(words.length>2 && title(words[0])) words.shift();
  const oneCase=w=>w===w.toUpperCase() || w===w.toLowerCase();
  const whole=oneCase(words.join(" "));
  return words.map(w=>{
    if(/^(ii|iii|iv)$/i.test(w)) return w.toUpperCase();
    if(!whole && (!oneCase(w) || (w===w.toLowerCase() && (PAX_PARTICLE.test(w) || w==="y")))) return w;
    return w.split("-").map(p=>
      (p.charAt(0).toUpperCase()+p.slice(1).toLowerCase())
        .replace(/(^\p{L}['’]|\.)(\p{L})/gu, (_,lead,c)=>lead+c.toUpperCase())
    ).join("-");
  }).join(" ");
}
/* EVERYTHING AFTER THE FIRST NAME, less Jr and its like, an initial and a known second given name. Where this cannot
   tell, the word is kept: a given name too many still carries the surname, a surname word dropped names somebody else. */
const SECOND_GIVEN=new Set(("maria marie mary anna ann anne jane elizabeth louise rose grace ewa zofia john paul peter james "
  +"michael lee jan piotr paweł andrzej józef jose josé juan luis jean pierre").split(" "));
function paxSurname(full){
  const first=paxFirstName(full);
  if(first.includes(" ") && PAX_PARTICLE.test(first.split(" ")[0])) return first;
  const words=String(full||"").split(" ").slice(1).map(w=>w.replace(/,+$/,"")).filter(Boolean);
  while(words.length && /^(jr|sr|jnr|snr|ii|iii|iv)\.?$/i.test(words[words.length-1])) words.pop();
  while(words.length>1 && (/^\p{L}\.?$/u.test(words[0]) || SECOND_GIVEN.has(words[0].toLowerCase()))) words.shift();
  return words.join(" ");
}
/* What a reply calls the customer, "" for no name: the first word, or the whole name where it opens with a surname's
   particle or is a title before one word. */
function paxFirstName(raw){
  const words=formatPaxName(raw).split(" ");
  const surnameAlone=words.length>1 && PAX_PARTICLE.test(words[0]) && (words[0]===words[0].toLowerCase() || PAX_PARTICLE.test(words[1]));
  const titled=words.length===2 && (words[0]==="p." || PAX_TITLE.test(words[0]));
  return surnameAlone || titled ? words.join(" ") : (words[0]||"").replace(/[,;]+$/,"");
}
export { formatPaxName, paxFirstName, paxSurname };
