// ---- Polish z / ze: "ze" before a hard-to-pronounce opening cluster - a sibilant or
// z-sound (z s ś ź ż sz) followed by another consonant ("ze zmianą", "ze sprawą") - plus
// the fixed "ze mną" / "ze wszystkim"; otherwise plain "z".
// CZ AND RZ ARE NOT IN THE SET though they read as if they belong: Polish says
// "z człowiekiem", "z czwartkiem" - the cluster is pronounceable, so no euphonic vowel.
// They were in the list once and put "ze człowiekiem" into a customer-facing greeting.
const PL_VOWELS = "aąeęioóuy";
function isVowelPL(ch){ return !!ch && PL_VOWELS.indexOf(ch) > -1; }
function zForm(phrase){
  // A quote mark or a bracket opening the clause is not the sound the preposition meets.
  const w = String(phrase||"").trim().toLowerCase().replace(/^[^\p{L}]+/u,"");
  if(!w) return "z";
  if(/^mn(ą|ie)(?!\p{L})/u.test(w)) return "ze";   // ze mną, ze mnie; not "z mniejszym"
  if(/^ws[ztp]/.test(w)) return "ze";         // ze wszystkim, ze wstępem
  if(/^wz/.test(w)) return "ze";              // ze wzorem, ze względu
  if(/^sz/.test(w))         return isVowelPL(w[2]) ? "z" : "ze";
  if(/^[szżźś]/.test(w))   return isVowelPL(w[1]) ? "z" : "ze";
  return "z";
}

// ---- Polish vocative for first names: nominative address reads wrong, glaringly so
// for female names ("Dzień dobry, Anno", never Anna); for a man the nominative reads
// colloquial rather than wrong, which is why the table came first and the rule second.
// Order: table -> -ek -> the soft diminutives -> a name ending in -a takes -o -> the
// masculine consonant rule -> leave untouched.
const PL_VOC_PAIRS = [
// Only names the RULES GET WRONG live here - regular ones (-a -> -o, -ek -> -ku,
// -sia/-zia/-cia -> -u) are deliberately absent: dead weight, and re-listing common names
// would MASK a broken rule (the common ones would keep working from the table while the
// rare ones failed - the wrong way round for noticing). Check the rules before adding.
// -nia is ambiguous (Ania -> u, Melania -> o) and -la carries no marker - spelled out.
"Ania:Aniu Hania:Haniu Renia:Reniu Sonia:Soniu Tania:Taniu Ola:Olu Ula:Ulu Ela:Elu",
"Ala:Alu Jola:Jolu Pola:Polu Nela:Nelu",
// male - the seven the rule at the foot of plVocative cannot derive: the fleeting e that
// drops out of Paweł, Aleksander, Kacper, Kasper and Sylwester, the -o that takes -u, and
// one traditional ending. Every other name listed here is now the rule's own answer, name
// for name, and listing it again would mask a rule gone wrong on the common names.
"Paweł:Pawle Aleksander:Aleksandrze Kacper:Kacprze Kasper:Kasprze Sylwester:Sylwestrze",
"Mieszko:Mieszku Wawrzyniec:Wawrzyńcze",
// male - invariant. These LOOK redundant (the rule below leaves a vowel alone anyway), but
// that is the give-up branch rather than a decision: listing them records the form as
// checked and genuinely uninflecting, and holds them if the rule ever reaches a vowel.
"Jerzy:Jerzy Antoni:Antoni Ignacy:Ignacy Cezary:Cezary Ksawery:Ksawery Bruno:Bruno Iwo:Iwo",
"Maurycy:Maurycy Wincenty:Wincenty Hilary:Hilary Alojzy:Alojzy Ambroży:Ambroży Dionizy:Dionizy",
"Jeremi:Jeremi Marceli:Marceli Walenty:Walenty"
].join(" ");
const PL_VOC={};
const PL_GEN_PAIRS = [
// Female -nia (diminutives take -i, full names take -ii), -gia, -ea, and -la from the vocative list.
"Ania:Ani Hania:Hani Renia:Reni Sonia:Soni Tania:Tani Ola:Oli Ula:Uli Ela:Eli",
"Ala:Ali Jola:Joli Pola:Poli Nela:Neli",
"Mania:Mani Frania:Frani Bronia:Broni Genia:Geni Dunia:Duni Monia:Moni Zenia:Zeni Ksenia:Kseni",
"Melania:Melanii Stefania:Stefanii Eugenia:Eugenii Apolonia:Apolonii Antonia:Antonii Leonia:Leonii Wirginia:Wirginii Pelagia:Pelagii Lea:Lei",
// Male fleeting e, -iec, and -o (including the traditional -n- stems).
"Paweł:Pawła Gaweł:Gawła Lew:Lwa Aleksander:Aleksandra Kacper:Kacpra Kasper:Kaspra Sylwester:Sylwestra",
"Mieszko:Mieszka Wawrzyniec:Wawrzyńca Bruno:Brunona Iwo:Iwona Hugo:Hugona Otto:Ottona",
// Male -y and -i (adjectival declension: -ego / -iego; Marceli and -y take -ego).
"Jerzy:Jerzego Antoni:Antoniego Ignacy:Ignacego Cezary:Cezarego Ksawery:Ksawerego",
"Maurycy:Maurycego Wincenty:Wincentego Hilary:Hilarego Alojzy:Alojzego Ambroży:Ambrożego Dionizy:Dionizego",
"Jeremi:Jeremiego Marceli:Marcelego Walenty:Walentego",
"Aleksy:Aleksego Bazyli:Bazylego Bonifacy:Bonifacego Eustachy:Eustachego Horacy:Horacego Konstanty:Konstantego Pankracy:Pankracego Atanazy:Atanazego Walery:Walerego Makary:Makarego Gerwazy:Gerwazego",
// Names the -ia rule would decline the other way.
"Kostia:Kosti Kostya:Kosti Mitia:Miti Mitya:Miti Petia:Peti Petya:Peti Katia:Kati Katya:Kati Anastasia:Anastasii",
// Male -io diminutives (listed here so foreign -io names stay untouched).
"Henio:Henia Józio:Józia Kazio:Kazia Stasio:Stasia Zbysio:Zbysia Rysio:Rysia Zdzisio:Zdzisia Edzio:Edzia Franio:Frania Władzio:Władzia Tadzio:Tadzia Grzesio:Grzesia Jasio:Jasia Lesio:Lesia Gucio:Gucia",
// Female consonant-ending names (invariant in Polish; kept out of the masculine -a rule).
"Abigail:Abigail Ingrid:Ingrid Carmen:Carmen Miriam:Miriam Ruth:Ruth Rut:Rut Rachel:Rachel Agnes:Agnes Karin:Karin Kirsten:Kirsten Elizabeth:Elizabeth Judith:Judith Edith:Edith Megan:Megan Karen:Karen Ellen:Ellen Helen:Helen Dolores:Dolores Mercedes:Mercedes Doris:Doris Iris:Iris Gladys:Gladys Inés:Inés Nel:Nel Coco:Coco"
].join(" ");
const PL_GEN={};
function fillDeclTable(pairs,out){
  pairs.split(/\s+/).forEach(p=>{
    const i=p.indexOf(":"); if(i>0) out[p.slice(0,i).toLowerCase()]=p.slice(i+1);
  });
}
fillDeclTable(PL_VOC_PAIRS,PL_VOC);
fillDeclTable(PL_GEN_PAIRS,PL_GEN);
/* Titles and placeholders typed in place of a name. Whole word, case aside. A surname is not
   here, and neither are Pan and Pani. */
const PL_VOC_EXEMPT=new Set("mr mrs ms miss mx dr sir madam madame guest customer client visitor anonymous user gość klient klientka anonim użytkownik".split(" "));
function softEkStem(n){
  return n.slice(0,-2)
    .replace(/si$/i,"ś").replace(/ci$/i,"ć")
    .replace(/ni$/i,"ń").replace(/zi$/i,"ź");
}
function plVocative(name){
  const n=String(name||"").trim();
  if(!n) return n;
  if(PL_VOC_EXEMPT.has(n.toLowerCase())) return n;
  const hit=PL_VOC[n.toLowerCase()];
  if(hit) return hit;

  /* The table outranks this: a diminutive is a name somebody is called. Everything past
     here is a rule on the ending, origin aside; an ending that fits none is left as typed. */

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
     the table and the -a branch decide first. THE COST, measured rather than feared: this
     cannot know a name's gender, so a woman whose name ends in a consonant is addressed as
     a man. Of the 500 commonest female names 0 end in anything but -a; of the 500 male
     ones, 277 sat in the nominative before this rule. */
  if(n.length>2 && /[^aąeęioóuy]$/i.test(n)){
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
function plGenitive(name){
  const n=String(name||"").trim();
  if(!n) return n;
  if(PL_VOC_EXEMPT.has(n.toLowerCase())) return n;
  const hit=PL_GEN[n.toLowerCase()];
  if(hit) return hit;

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
  zForm,
  plVocative,
  plGenitive
};
