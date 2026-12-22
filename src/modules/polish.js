// ---- Polish z / ze: "ze" before a hard-to-pronounce opening cluster - a sibilant or
// z-sound (z s ś ź ż sz) followed by another consonant ("ze zmianą", "ze sprawą") - plus
// the fixed "ze mną" / "ze wszystkim"; otherwise plain "z".
// CZ AND RZ ARE NOT IN THE SET though they read as if they belong: Polish says
// "z człowiekiem", "z czwartkiem" - the cluster is pronounceable, so no euphonic vowel.
// They were in the list once and put "ze człowiekiem" into a customer-facing greeting.
const PL_VOWELS = "aąeęioóuy";
function isVowelPL(ch){ return !!ch && PL_VOWELS.indexOf(ch) > -1; }
/* The tags that end a line or a block, by name: what a z reads across stops at one (zForm, and the look in intent-text.js). */
const BLOCK_TAGS="br|p|div|li|ul|ol|tr|td|th|h[1-6]|hr|table|blockquote";
const BLOCK_TAG_RE=new RegExp("<\\/?(?:"+BLOCK_TAGS+")\\b[^<>]*>","gi");
function zForm(phrase){
  // Markup, a quote mark or a bracket opening the clause is not the sound the preposition meets. An inline tag
  // sits inside a word and splits nothing; a line or block tag ends one.
  const w = String(phrase||"").replace(BLOCK_TAG_RE," ")
    .replace(/<[^<>]*>/g,"").trim().toLowerCase().replace(/^[^\p{L}]+/u,""); /* plant:fc-z-tag-word */
  if(!w) return "z";
  if(/^mn(ą|ie)(?!\p{L})/u.test(w)) return "ze";   // ze mną, ze mnie; not "z mniejszym"
  if(/^sobą(?!\p{L})/u.test(w)) return "ze";       // ze sobą; not "z sobotą"
  if(/^ws/.test(w) && w[2] && !isVowelPL(w[2])) return "ze";   // ze wszystkim, ze wstępem, ze wschodem
  if(/^wz/.test(w)) return "ze";              // ze wzorem, ze względu
  if(/^sz/.test(w))         return isVowelPL(w[2]) ? "z" : "ze";
  if(/^[szżźś]/.test(w))   return isVowelPL(w[1]) ? "z" : "ze";
  return "z";
}

// ---- Polish first names in the vocative and the genitive. Nominative address reads wrong, glaringly
// so for female names ("Dzień dobry, Anno", never Anna); for a man it reads colloquial rather than wrong.
// Order: a title -> the customer's gender -> the Polish letters -> the table -> the rules.
/* ONE TABLE OF EXCEPTIONS, name:vocative:genitive. A name is here only where the rules get one case or
   both wrong, and both forms are always written, the regular one too. Re-listing a name the rules derive
   would MASK a broken rule: the common names would keep working from the table while the rare ones failed.
   Check the rules before adding. */
const PL_NAME_FORMS = [
// -nia is ambiguous (Ania -> Aniu, Melania -> Melanio), and -la carries no marker of a diminutive.
"Ania:Aniu:Ani Hania:Haniu:Hani Renia:Reniu:Reni Sonia:Soniu:Soni Tania:Taniu:Tani",
"Mania:Maniu:Mani Frania:Franiu:Frani Bronia:Broniu:Broni Genia:Geniu:Geni Dunia:Duniu:Duni Monia:Moniu:Moni Zenia:Zeniu:Zeni",
"Ola:Olu:Oli Ula:Ulu:Uli Ela:Elu:Eli Ala:Alu:Ali Jola:Jolu:Joli Pola:Polu:Poli Nela:Nelu:Neli",
// The rules give Leonia one syllable too few, and Lea the -y of a longer name.
"Leonia:Leonio:Leonii Lea:Leo:Lei",
// The fleeting e that drops out, the -iec stem, and the -o of the traditional -n- stems.
"Paweł:Pawle:Pawła Gaweł:Gawle:Gawła Lew:Lwie:Lwa Aleksander:Aleksandrze:Aleksandra Kacper:Kacprze:Kacpra",
"Kasper:Kasprze:Kaspra Sylwester:Sylwestrze:Sylwestra Wawrzyniec:Wawrzyńcze:Wawrzyńca",
"Mieszko:Mieszku:Mieszka Bruno:Bruno:Brunona Iwo:Iwo:Iwona Hugo:Hugo:Hugona Otto:Otto:Ottona",
// Men's -y and -i: the vocative is the name, the genitive adjectival (-ego, -iego).
"Jerzy:Jerzy:Jerzego Antoni:Antoni:Antoniego Ignacy:Ignacy:Ignacego Cezary:Cezary:Cezarego Ksawery:Ksawery:Ksawerego",
"Maurycy:Maurycy:Maurycego Wincenty:Wincenty:Wincentego Hilary:Hilary:Hilarego Alojzy:Alojzy:Alojzego",
"Ambroży:Ambroży:Ambrożego Dionizy:Dionizy:Dionizego Jeremi:Jeremi:Jeremiego Marceli:Marceli:Marcelego Walenty:Walenty:Walentego",
"Aleksy:Aleksy:Aleksego Bazyli:Bazyli:Bazylego Bonifacy:Bonifacy:Bonifacego Eustachy:Eustachy:Eustachego Horacy:Horacy:Horacego",
"Konstanty:Konstanty:Konstantego Pankracy:Pankracy:Pankracego Atanazy:Atanazy:Atanazego Walery:Walery:Walerego",
"Makary:Makary:Makarego Gerwazy:Gerwazy:Gerwazego",
// Diminutives in -tia and -tya take -u and -i; Anastasia is a full name.
"Kostia:Kostiu:Kosti Kostya:Kostiu:Kosti Mitia:Mitiu:Miti Mitya:Mitiu:Miti Petia:Petiu:Peti Petya:Petiu:Peti",
"Katia:Katiu:Kati Katya:Katiu:Kati Anastasia:Anastasio:Anastasii",
// Men's diminutives in -io, listed so that a foreign -io name stays as typed.
"Henio:Heniu:Henia Józio:Józiu:Józia Kazio:Kaziu:Kazia Stasio:Stasiu:Stasia Zbysio:Zbysiu:Zbysia Rysio:Rysiu:Rysia",
"Zdzisio:Zdzisiu:Zdzisia Edzio:Edziu:Edzia Franio:Franiu:Frania Władzio:Władziu:Władzia Tadzio:Tadziu:Tadzia",
"Grzesio:Grzesiu:Grzesia Jasio:Jasiu:Jasia Lesio:Lesiu:Lesia Gucio:Guciu:Gucia",
// Women's names ending in a consonant, and Coco: not declined, whatever the gender the desk holds.
"Abigail:Abigail:Abigail Ingrid:Ingrid:Ingrid Carmen:Carmen:Carmen Miriam:Miriam:Miriam Ruth:Ruth:Ruth Rut:Rut:Rut",
"Rachel:Rachel:Rachel Agnes:Agnes:Agnes Karin:Karin:Karin Kirsten:Kirsten:Kirsten Elizabeth:Elizabeth:Elizabeth",
"Judith:Judith:Judith Edith:Edith:Edith Megan:Megan:Megan Karen:Karen:Karen Ellen:Ellen:Ellen Helen:Helen:Helen",
"Dolores:Dolores:Dolores Mercedes:Mercedes:Mercedes Doris:Doris:Doris Iris:Iris:Iris Gladys:Gladys:Gladys",
"Inés:Inés:Inés Ines:Ines:Ines Nel:Nel:Nel Coco:Coco:Coco"
].join(" ");
/* More women's names ending in a consonant, from several languages: the rules would decline most as men's. They are
   read unless the desk says the person is a man: a man typed Carol is declined. Róisín, Belén and Ayşegül are also
   listed as typed without their accents, as Ines is. */
const PL_WOMEN_FORMS = [
"Astrid:Astrid:Astrid Sigrid:Sigrid:Sigrid Solveig:Solveig:Solveig Ragnhild:Ragnhild:Ragnhild", /* plant:pl-women */
"Gunhild:Gunhild:Gunhild Gudrun:Gudrun:Gudrun Margit:Margit:Margit Ingeborg:Ingeborg:Ingeborg",
"Hildegard:Hildegard:Hildegard Adelheid:Adelheid:Adelheid Gertrud:Gertrud:Gertrud Waltraud:Waltraud:Waltraud",
"Irmgard:Irmgard:Irmgard Liesel:Liesel:Liesel Gretel:Gretel:Gretel Annelies:Annelies:Annelies Ann:Ann:Ann",
"Lynn:Lynn:Lynn Gwen:Gwen:Gwen Gwendolyn:Gwendolyn:Gwendolyn Evelyn:Evelyn:Evelyn Jocelyn:Jocelyn:Jocelyn",
"Madison:Madison:Madison Allison:Allison:Allison Lauren:Lauren:Lauren Shannon:Shannon:Shannon",
"Sharon:Sharon:Sharon Kathryn:Kathryn:Kathryn Caitlin:Caitlin:Caitlin Eileen:Eileen:Eileen",
"Maureen:Maureen:Maureen Kathleen:Kathleen:Kathleen Colleen:Colleen:Colleen Doreen:Doreen:Doreen",
"Noreen:Noreen:Noreen Janet:Janet:Janet Margaret:Margaret:Margaret Harriet:Harriet:Harriet",
"Bridget:Bridget:Bridget Scarlett:Scarlett:Scarlett Violet:Violet:Violet Isabel:Isabel:Isabel",
"Annabel:Annabel:Annabel Mabel:Mabel:Mabel Muriel:Muriel:Muriel Ethel:Ethel:Ethel Hazel:Hazel:Hazel",
"Pearl:Pearl:Pearl Fern:Fern:Fern Dawn:Dawn:Dawn Faith:Faith:Faith Beth:Beth:Beth Eleanor:Eleanor:Eleanor",
"Carol:Carol:Carol Siobhan:Siobhan:Siobhan Niamh:Niamh:Niamh Aisling:Aisling:Aisling Róisín:Róisín:Róisín",
"Roisin:Roisin:Roisin Esther:Esther:Esther Ester:Ester:Ester Tamar:Tamar:Tamar Yael:Yael:Yael",
"Ayelet:Ayelet:Ayelet Orit:Orit:Orit Shulamit:Shulamit:Shulamit Shir:Shir:Shir Yasmin:Yasmin:Yasmin",
"Jasmin:Jasmin:Jasmin Nour:Nour:Nour Nur:Nur:Nur Mariam:Mariam:Mariam Meryem:Meryem:Meryem Hannah:Hannah:Hannah",
"Sarah:Sarah:Sarah Leah:Leah:Leah Deborah:Deborah:Deborah Elif:Elif:Elif Zeynep:Zeynep:Zeynep Aylin:Aylin:Aylin",
"Gül:Gül:Gül Ayşegül:Ayşegül:Ayşegül Aysegul:Aysegul:Aysegul Dilek:Dilek:Dilek Pilar:Pilar:Pilar",
"Belén:Belén:Belén Belen:Belen:Belen Raquel:Raquel:Raquel Maribel:Maribel:Maribel"
].join(" ");
/* An entry without both forms is skipped here and refused by the harness. */
function plNameTable(forms){
  const out={};
  forms.split(/\s+/).forEach(e=>{ const f=e.split(":"); if(f.length===3 && f[1] && f[2]) out[f[0].toLowerCase()]=[f[1],f[2]]; });
  return out;
}
const PL_NAMES=plNameTable(PL_NAME_FORMS);
const PL_WOMEN=plNameTable(PL_WOMEN_FORMS);
function plNameHit(n,gender){
  return PL_NAMES[n.toLowerCase()] || (gender!=="m" ? PL_WOMEN[n.toLowerCase()] : undefined); /* plant:pl-women-m */
}
/* ---- A POLISH NAME TYPED WITH PLAIN LETTERS (l for ł, o for ó) IS THAT NAME. The names: every first name
   carrying a Polish letter that the PESEL register's first-name lists (dane.gov.pl, CC0 1.0) give to at
   least 2,000 living people, and the table's own. */
const PL_PLAIN_OF={"ą":"a","ć":"c","ę":"e","ł":"l","ń":"n","ó":"o","ś":"s","ź":"z","ż":"z"};
function plFold(s){ return String(s).replace(/[ąćęłńóśźż]/g,c=>PL_PLAIN_OF[c]); }
const PL_LETTERED="Paweł Michał Łukasz Stanisław Rafał Józef Jarosław Sławomir Mirosław Przemysław Mikołaj "
  +"Wiesław Bartłomiej Radosław Zdzisław Mieczysław Miłosz Władysław Czesław Bogusław Włodzimierz Błażej "
  +"Wacław Bronisław Bolesław Jędrzej Lesław Bogumił "
  +"Małgorzata Elżbieta Grażyna Bożena Wiesława Stanisława Mirosława Bogumiła Łucja Bogusława Józefa "
  +"Czesława Władysława Róża Żaneta Zdzisława Bronisława Andżelika Bożenna Mieczysława Ludmiła Wacława "
  +"Sławomira Jaśmina "
  +"Gaweł Ambroży Józio Władzio";
function plLetteredTable(list){
  const out={};
  list.split(/\s+/).forEach(n=>{ if(n) out[plFold(n.toLowerCase())]=n.toLowerCase(); });
  return out;
}
const PL_LETTERED_BY_PLAIN=plLetteredTable(PL_LETTERED);
/* A plain spelling that is a name of its own, in those lists at that count or in use beside the lettered
   one: the typing stands. */
const PL_PLAIN_NAMES=new Set("lucja jasmina".split(" "));
/* Titles, forms of address and placeholders typed in place of a name: neither declined nor restored. Whole
   word, case aside, and held without Polish letters so that Gosc is Gość. A surname is not here, and
   neither is Pan: typed before a surname it is the first word, and the address declines it. */
const PL_VOC_EXEMPT=new Set("mr mrs ms miss mx dr sir madam madame guest customer client visitor anonymous user gosc klient klientka anonim uzytkownik pani".split(" "));
function softEkStem(n){
  return n.slice(0,-2)
    .replace(/si$/i,"ś").replace(/ci$/i,"ć")
    .replace(/ni$/i,"ń").replace(/zi$/i,"ź");
}
/* A woman's name ending in a consonant is not declined. The gender is the one the desk holds, read from
   the first name or set by the agent's glyph; a caller that gives none keeps the name-led rules. */
function plKeepsTyped(n,gender){
  return gender==="f" && /\p{L}$/u.test(n) && !isVowelPL(n.slice(-1).toLowerCase());
}
/* The first name with its Polish letters where it was typed with plain ones, in the case it was typed in;
   any other spelling, and a letter that is neither the name's nor its plain one, as typed. */
function plFirstName(name,gender){
  const n=String(name||"").trim(), low=n.toLowerCase();
  if(n.indexOf("-")>-1) return plEachPart(n,p=>plFirstName(p,gender)); /* plant:pl-hyphen-first */
  if(!n || low.length!==n.length || plKeepsTyped(n,gender)) return n;
  if(PL_PLAIN_NAMES.has(low)) return n; /* plant:pl-plain */
  const want=PL_LETTERED_BY_PLAIN[plFold(low)];
  if(!want) return n;
  let out="";
  for(let i=0;i<low.length;i++){
    if(low[i]!==want[i] && low[i]!==PL_PLAIN_OF[want[i]]) return n;
    out+=n[i]!==low[i] ? want[i].toUpperCase() : want[i];
  }
  return out;
}
/* A hyphened name declines and takes its letters part by part, every part with the one gender. */
function plEachPart(n,f){ return n.split("-").map(f).join("-"); }
/* What both cases decline: null where the name stays as typed, else the name with its Polish letters. */
function plDeclinable(typed,gender){
  if(PL_VOC_EXEMPT.has(plFold(typed.toLowerCase()))) return null; /* plant:pl-exempt */
  if(plKeepsTyped(typed,gender)) return null; /* plant:pl-gender */
  return plFirstName(typed); /* plant:pl-letters */
}
function plVocative(name,gender){
  const typed=String(name||"").trim();
  /* A title before a surname, or a surname with its particle: only Pan changes, and not one joined to another. */
  if(/\s/.test(typed)) return typed.replace(/^Pan (?!(?:i|oraz) |[&+\/])/,"Panie ");
  if(typed.indexOf("-")>-1) return plEachPart(typed,p=>plVocative(p,gender)); /* plant:pl-hyphen-voc */
  const n=typed ? plDeclinable(typed,gender) : null;
  if(n==null) return typed;
  const hit=plNameHit(n,gender);
  return hit ? hit[0] : plVocativeRule(n);
}
function plVocativeRule(n){
  /* -ek -> -ku is reliable for the whole class; the softening step is what a naive suffix
     swap gets wrong - si/ci/ni/zi collapse before the ending, so Grzesiek is Grześku and
     not "Grzesiku". */
  if(/ek$/i.test(n) && n.length>3) return softEkStem(n)+"ku";

  /* -sia/-zia/-cia are diminutive endings and take -u; -cja/-zja are FULL names and want
     -o (Patrycjo, Alicjo) - the i and the j are doing real work. -nia is deliberately
     absent: genuinely ambiguous (Ania -> Aniu, Melania -> Melanio) - those sit in the
     table, and the -o default is the safer error: too formal reads neutral, too familiar
     reads presumptuous. */
  if(/(sia|zia|cia)$/i.test(n)) return n.slice(0,-1)+"u";

  // Any name ending in -a, not only a female one: Kuba is masculine and Kubo is right.
  if(n.length>2 && /a$/i.test(n)) return n.slice(0,-1)+"o";

  /* THE MASCULINE RULE, and it is the printed one: the vocative is the locative, -u after a
     soft or velar stem and -ie after a hard one, palatalising as it goes. It runs last, so
     the table and the -a branch decide first. A woman whose name ends in a consonant is kept
     from it by the gender the desk holds, or by the table. */
  if(n.length>2 && /[^aąeęioóuy]$/i.test(n)){
    if(/ś$/i.test(n)) return n.slice(0,-1)+"siu"; /* plant:pl-soft-s */
    if(/(cz|sz|rz|dz|ch|[cjlżźśńćkgh])$/i.test(n)) return n+"u";
    if(/st$/i.test(n)) return n.slice(0,-2)+"ście";
    if(/t$/i.test(n))  return n.slice(0,-1)+"cie";
    if(/d$/i.test(n))  return n.slice(0,-1)+"dzie";
    if(/r$/i.test(n))  return n.slice(0,-1)+"rze";
    if(/ł$/i.test(n)) return n.slice(0,-1)+"le";
    if(/[bfmnpswz]$/i.test(n)) return n+"ie";
  }
  return n;                                                   // a vowel this rule does not decline
}

// ---- Polish genitive for first names: shares exempt titles and -ek softening with plVocative,
// handles -sia/-zia/-cia/-dzia, non-diminutive -ia, -ja, -ka/-ga/-la, general -a, and the same
// consonant set as plVocative (softening final -ś/-ć/-ń/-ź); unsafe endings stay as typed.
/* A consonant + -ia or -ya. Plain -i after -s, -z, -dz (Kasia, Zuzia, Madzia), after -n in a
   name of two syllables (Ania, Sonia) and after -c that follows a consonant (Ewcia); -ii
   everywhere else (Maria, Olivia, Tia, Stefania, Lucia, Letitia). The few names that break
   this are in the table. */
function genitiveIa(n){
  if(!/[^aąeęioóuy](?:ia|ya)$/i.test(n) || (/ya$/i.test(n) && n.length<4)) return null;
  const l=n.toLowerCase(), one=n.slice(0,-2)+"i", two=n.slice(0,-2)+"ii";
  if(/(?:s|z)(?:ia|ya)$/.test(l)) return one;
  if(/n(?:ia|ya)$/.test(l)){
    const syllables=(l.replace(/i(?=[aąeęioóuy])/g,"j").match(/[aąeęioóuy]+/g)||[]).length;
    return syllables<=2 ? one : two;
  }
  if(/c(?:ia|ya)$/.test(l)) return /[^aąeęioóuy]/.test(l.slice(-4,-3)||"a") ? one : two;
  return two;
}
function plGenitive(name,gender){
  const typed=String(name||"").trim();
  if(/\s/.test(typed)) return typed;
  if(typed.indexOf("-")>-1) return plEachPart(typed,p=>plGenitive(p,gender)); /* plant:pl-hyphen-gen */
  const n=typed ? plDeclinable(typed,gender) : null;
  if(n==null) return typed;
  const hit=plNameHit(n,gender);
  return hit ? hit[1] : plGenitiveRule(n);
}
function plGenitiveRule(n){
  if(/ek$/i.test(n) && n.length>3) return softEkStem(n)+"ka";

  const ia=genitiveIa(n);
  if(ia) return ia;
  if(/[aąeęioóuy]ja$/i.test(n)) return n.slice(0,-2)+"i";
  if(/ja$/i.test(n) && n.length>3) return n.slice(0,-1)+"i";
  // A vowel + -ya is a foreign j-sound, written -yi (Maya, Freya, Soraya).
  if(/[aąeęioóuy]ya$/i.test(n)) return n.slice(0,-1)+"i";
  if(n.length>2 && /[kgl]a$/i.test(n)) return n.slice(0,-1)+"i";
  if(/ea$/i.test(n) && n.length>3) return n.slice(0,-1)+"i";
  if(/uca$/i.test(n)) return n;                              // Luca: a man's name, not Lucy
  if(n.length>2 && /a$/i.test(n)) return n.slice(0,-1)+"y";

  /* Masculine -y and -i names are listed, not derived: a suffix rule declines Zachary,
     Rosemary, Gracy and Leoni. */
  // Consonant + -ko is masculine (Bolko, Marko); vowel + -ko is Japanese and female (Yoko, Keiko).
  if(n.length>3 && /[^aeiouyąęó]ko$/i.test(n)) return n.slice(0,-1)+"a";
  // Men's names in -co (Marco, Franco) decline like -ko; women's (Coco) are listed.
  if(n.length>3 && /co$/i.test(n)) return n.slice(0,-1)+"a";

  if(n.length>2 && /[^aąeęioóuy]$/i.test(n)){
    if(/ś$/i.test(n)) return n.slice(0,-1)+"sia";
    if(/ć$/i.test(n)) return n.slice(0,-1)+"cia";
    if(/ń$/i.test(n)) return n.slice(0,-1)+"nia";
    if(/ź$/i.test(n)) return n.slice(0,-1)+"zia";
    if(/(cz|sz|rz|dz|ch|[cjlżkghbfmnpswzdtrłx])$/i.test(n)) return n+"a";
  }
  return n;
}

export {
  BLOCK_TAGS,
  zForm,
  plVocative,
  plGenitive,
  plFirstName
};
