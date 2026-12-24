/* THE CUSTOMER'S NAME AS THE ENGINE WRITES IT, in one place because two readers must agree on it: a reply's {NAME_VOCATIVE} fill
   and the tab that names the conversation. A leaf that imports nothing, so either may import it without joining a cycle.
   (The vocative a Polish reply declines the first name into is the fill's, since it depends on the card's language;
   the tab names the person, so it carries the name as the chat gave it, written once, in capitals as a name is.) */

/* Held once, for the two functions below. "p." counts in lower case alone, a capital P. being an initial. */
/* "Hr." counts with its full stop alone, so no bare two letters of a name are read as a title. */
const PAX_TITLE=/^(?:(?:mr|mrs|ms|miss|mstr|mx|dr|prof|sir|madam|pan|pana|panu|panem|panie|pani|panią|panna|panny|pannie|pannę|panną|panno|mgr|inż|frau|herr|пан|пані)\.?|hr\.)$/i;
/* The titles that say a gender, Polish ones in their cases; the rest of PAX_TITLE says none. */
const PAX_FEMALE=/^(?:(?:mrs|ms|miss|madam|pani|panią|panna|panny|pannie|pannę|panną|panno|frau|пані)\.?)$/i;
const PAX_MALE=/^(?:(?:mr|mstr|sir|pan|pana|panu|panem|panie|herr|пан)\.?|hr\.)$/i;
const PAX_PARTICLE=/^(?:de|del|della|da|di|du|van|von|der|den|ten|ter|la|le)$/i;
/* Two titles joined, or the word for a couple: such a name is kept whole, its second title and all. */
const PAX_PAIR=/^(?:(?:mr|mrs|ms|miss|mstr|mx|dr|prof|sir|madam|pan|pana|panu|panem|panie|pani|panią|panna|frau|herr)\.?(?: (?:and|i|oraz|und) | ?[&+\/] ?)(?:mr|mrs|ms|miss|mstr|mx|dr|prof|sir|madam|pan|pana|panu|panem|panie|pani|panią|panna|frau|herr)\.?|państwo|państwa|państwu|państwem)(?= |$)/i;
/* A name typed in one case is set right whole; in a mixed one only its shouted or uncapitalised words are, so McDonald
   and van der Berg stay as typed. SURNAME/FIRST TITLE and SURNAME, FIRST read first name first, unless both sides of
   the comma are several words, which may be two people. A leading title is dropped where two words follow it. */
function formatPaxName(raw){
  let s=String(raw||"").trim().replace(/\s+/g," ").replace(/ ?,$/,"");
  const title=w=>w==="p." || PAX_TITLE.test(w);
  const suffix=/^(?:jr|sr|jnr|snr|ii|iii|iv|md|phd)\.?$/i;
  const pair=PAX_PAIR.test(s);
  const booked=!pair && /^([^\/\d]+?) ?\/ ?([^\/\d]+)$/.exec(s), listed=!pair && /^([^,\/\d]+?) ?, ?([^,\/\d]+)$/.exec(s);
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
  while(!pair && words.length>2 && title(words[0])) words.shift();
  const oneCase=w=>w===w.toUpperCase() || w===w.toLowerCase();
  const whole=oneCase(words.join(" "));
  return words.map(w=>{
    if(w==="p.") return w;
    if(pair && /^(?:and|i|oraz|und)$/i.test(w)) return w.toLowerCase();
    if(/^(ii|iii|iv)$/i.test(w)) return w.toUpperCase();
    if(!whole && (!oneCase(w) || (w===w.toLowerCase() && (PAX_PARTICLE.test(w) || w==="y")))) return w;
    return w.split(pair ? /([-\/])/ : /(-)/).map(p=>
      (p.charAt(0).toUpperCase()+p.slice(1).toLowerCase())
        .replace(/(^\p{L}['’]|\.)(\p{L})/gu, (_,lead,c)=>lead+c.toUpperCase())
    ).join("");
  }).join(" ");
}
/* EVERYTHING AFTER THE FIRST NAME, less Jr and its like, an initial and a known second given name. Where this cannot
   tell, the word is kept: a given name too many still carries the surname, a surname word dropped names somebody else. */
const SECOND_GIVEN=new Set(("maria marie mary anna ann anne jane elizabeth louise rose grace ewa zofia john paul peter james "
  +"michael lee jan piotr paweł andrzej józef jose josé juan luis jean pierre").split(" "));
function paxSurname(full){
  const first=paxFirstName(full);
  if(PAX_PAIR.test(first)){
    const said=first.split(" ");
    let at=said.length;
    while(at && !PAX_TITLE.test(said[at-1]) && !PAX_PAIR.test(said[at-1])) at--;
    return said.slice(at).join(" ");
  }
  if(first.includes(" ") && PAX_PARTICLE.test(first.split(" ")[0])) return first;
  const words=String(full||"").split(" ").slice(1).map(w=>w.replace(/,+$/,"")).filter(Boolean);
  while(words.length && /^(jr|sr|jnr|snr|ii|iii|iv)\.?$/i.test(words[words.length-1])) words.pop();
  while(words.length>1 && (/^\p{L}\.?$/u.test(words[0]) || SECOND_GIVEN.has(words[0].toLowerCase()))) words.shift();
  return words.join(" ");
}
/* What a reply calls the customer, "" for no name: the first word, or the whole name where it opens with a surname's
   particle, is a title before one word, or names a couple. */
function paxFirstName(raw){
  const words=formatPaxName(raw).split(" ");
  const surnameAlone=words.length>1 && PAX_PARTICLE.test(words[0]) && (words[0]===words[0].toLowerCase() || PAX_PARTICLE.test(words[1]));
  const titled=words.length===2 && (words[0]==="p." || PAX_TITLE.test(words[0]));
  return surnameAlone || titled || PAX_PAIR.test(words.join(" ")) ? words.join(" ") : (words[0]||"").replace(/[,;]+$/,"");
}
/* The gender a title says, "" where none does: a leading title, or the one after a booking's or a listed given name.
   A couple is "n", which no name is then read over. After a comma that may part two people, the second is not read. */
function paxTitleGender(raw){
  if(PAX_PAIR.test(String(raw||"").trim().replace(/\s+/g," "))) return "n";
  const parts=String(raw||"").trim().split(/[\/,]/).map(p=>p.trim().split(/\s+/));
  const one=parts.length===2 && (String(raw).includes("/") || parts[0].length===1 || parts[1].length===1 || PAX_PARTICLE.test(parts[0][0]));
  /* One word alone before the comma or slash is the surname, however it reads. */
  const surname=parts.length===2 && parts[0].length===1 ? parts[0] : null;
  const read=one ? parts : parts.slice(0,1), titles=[];
  for(const words of read) if(words!==surname) for(const w of words){ if(!PAX_TITLE.test(w)) break; titles.push(w); }
  if(one) titles.push(parts[1][parts[1].length-1]);
  const said=titles.find(w=>PAX_FEMALE.test(w) || PAX_MALE.test(w));
  return said ? (PAX_FEMALE.test(said) ? "f" : "m") : "";
}
/* A name as paxFirstName gives it, past a title kept in it, for reading a gender from. */
function paxUntitled(name){
  const words=String(name||"").split(" ");
  return words.length>1 && PAX_TITLE.test(words[0]) ? words.slice(1).join(" ") : String(name||"");
}
/* The name without the Pan, Pani, Mr, Ms or "p." it was typed with, and whether it is a name of two, kept as it is. */
function paxSaidOff(name){
  const words=String(name||"").split(" ");
  return words.length>1 && (words[0]==="p." || PAX_FEMALE.test(words[0]) || PAX_MALE.test(words[0])) ? words.slice(1).join(" ") : String(name||"");
}
function paxCouple(name){ return PAX_PAIR.test(String(name||"")); }
export { formatPaxName, paxCouple, paxFirstName, paxSaidOff, paxSurname, paxTitleGender, paxUntitled };
