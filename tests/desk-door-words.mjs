/* Desk door words, states, band, dot, panel and Settings' Account (piece B-3b).
 * Bare node, no window, no browser, no fixtures: imports src/modules/signin.js and settings.js
 * directly against invented people, teams and dates, in English and Polish.
 *
 *   node tests/desk-door-words.mjs        exit code is the number of failed checks, capped at 63
 */
process.removeAllListeners("warning");
process.on("warning", () => {});

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const MOD_DIR = pathToFileURL(path.join(ROOT, "src", "modules")).href + "/";
const SIGNIN_PATH = path.join(ROOT, "src", "modules", "signin.js");
const SETTINGS_PATH = path.join(ROOT, "src", "modules", "settings.js");
const TEMPLATE_PATH = path.join(ROOT, "src", "template.html");
const PLANTS_OFF = process.env.ETIUDA_PLANTS === "off";

const CHECKS = 60, PLANTS = 69; /* + dd85 and dd86 (the day a licence is paid to); - dd32 and ddp18 (the offline sentence has no glyph); - ddp24n (the month is no door decision now); + dd78, dd79 and ddp70 to ddp76 (a trial's ended seat the licence bought after it had no room for); - dd39, dd40 and ddp31 (two trials' words struck); + ddp66 (one trial, either key); was: 46 and 47; the sign-in screens as designed: + 8 checks (dd70 to dd77), + 17 plants (ddp34 to ddp39, ddp44 to ddp54) */
const EXPECTED = CHECKS + (PLANTS_OFF ? 0 : PLANTS);

let asserted = 0, failed = 0;
function check(ok, line) {
  asserted++;
  if (ok) console.log("  ok   " + line);
  else { failed++; console.log("  FAIL " + line); }
}

const storage = await import(MOD_DIR + "storage.js");
const P = await import(MOD_DIR + "signin.js");
const SET = await import(MOD_DIR + "settings.js");
const TJ = await import(MOD_DIR + "team-join.js");
/* A sentence of the string table in a named language, read as the interface reads it. */
const UL = await import(MOD_DIR + "ui-lang.js");
const tIn = (lang, key) => {
  const was = storage.lsGet("eUiLang");
  storage.lsSet("eUiLang", lang);
  try { return UL.t(key); } finally { if (was == null) storage.lsDel("eUiLang"); else storage.lsSet("eUiLang", was); }
};
const { hooks } = await import(MOD_DIR + "hooks.js");

const CODE = "M2HXC7RK9BTE5VQD";
const LEAD = "Jan Kowalski";
const TEAM_NAME = "Mirabelka";
const T_NOW = Date.UTC(2026, 10, 18, 12, 0, 0);
const T_ENDED = Date.UTC(2026, 10, 17, 12, 0, 0);
const T_DESK_END = Date.UTC(2026, 11, 1, 12, 0, 0);
const T_STUDIO_END = Date.UTC(2026, 11, 9, 12, 0, 0);
const T_UNTIL = Date.UTC(2026, 11, 17, 12, 0, 0);
const T_ENDS = Date.UTC(2027, 10, 17, 12, 0, 0);

/* The oracle's own month tables, never Intl; the year follows only where it is not the desk's clock's year. */
const MONTHS = { en: ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"],
  pl: ["sty", "lut", "mar", "kwi", "maj", "cze", "lip", "sie", "wrz", "paź", "lis", "gru"] };
const dayOf = (at, lang) => {
  const d = new Date(at);
  return d.getDate() + " " + MONTHS[lang === "pl" ? "pl" : "en"][d.getMonth()] + (d.getFullYear() === new Date(T_NOW).getFullYear() ? "" : " " + d.getFullYear());
};
const textOf = html => String(html || "")
  .replace(/<[^>]*>/g, " ")
  .replace(/&#39;/g, "'")
  .replace(/&quot;/g, '"')
  .replace(/&lt;/g, "<")
  .replace(/&gt;/g, ">")
  .replace(/&amp;/g, "&")
  .replace(/\s+/g, " ")
  .trim();

const footOf = html => { const m = String(html || "").match(/<p class="sgn-ft">([\s\S]*?)<\/p>/); return m ? textOf(m[1]) : null; };

function hostOn(signinObj, opts) {
  const o = opts || {};
  /* Moved with the team's name (tests/team-name.mjs): the row's `team` is the team's id and its name is `name`, signed into the team file.
     It said: [{ team: TEAM_NAME, lead: LEAD, removed: false }], which read the id as the name. */
  const leads = o.noTeam ? [] : [{ team: "t-0123456789abcdef", name: TEAM_NAME, lead: LEAD, removed: false }];
  storage.lsSet("eAgent", o.name === undefined ? "Ada Lis" : o.name);
  globalThis.window = {
    E_HOST: o.plainBrowser ? undefined : {
      signinState: () => signinObj,
      buyState: () => ({ offer: o.noOrder ? false : true }),
      storeState: () => ({ shown: false })
    }
  };
  if (o.plainBrowser) delete globalThis.window.E_HOST;
  if (typeof hooks.render !== "function") hooks.render = () => {};
  TJ.joinTook({ leads: leads });
}
function hostOff() {
  try { TJ.joinTook({ leads: [] }); } catch (e) { /* the team is already clear */ }
  delete globalThis.window;
  storage.lsDel("eAgent");
  storage.lsSet("eUiLang", "en");
}

/* Expected copy literals directly from the copywriter's words files. */
const W = {
  en: {
    h1: "Etiuda Desk starts with a sign-in.",
    /* Board 1017 moved l1, EN and PL: it once said "where its lead has admitted this account". */
    l1: "Sign in with Microsoft or Google to use the team's seat, if this account is already accepted, or to start a 14-day trial. A team leader's invitation appears here.",
    l1o: "Signing in needs an internet connection. The buttons appear here by themselves once this computer is online.",
    h2: "The request to join is waiting.",
    l2: (d) => `Trial ended on ${d}. Catalogs open again once the team leader accepts the request: ${LEAD}.`,
    l3: (d) => `The trial ended on ${d}. This account's organisation has an Etiuda licence, so a team leader can add this account. Buying a licence also opens the catalogs.`,
    l3b: (d) => `The trial ended on ${d}. Buying a licence opens the catalogs again.`,
    h4: (e) => `This account's seat ended on ${e}.`,
    l4: (d) => `Etiuda Desk works on this computer until ${d}, then stops. A purchase, or a team leader adding this account, restores the seat.`,
    band4: (e, d) => `Seat ended ${e} · Etiuda Desk stops ${d}`,
    tip4: (d) => `This account's seat has ended; Etiuda Desk stops on ${d}.`,
    h5: "Etiuda Desk has stopped on this computer.",
    l5: (d, why) => `Etiuda Desk stopped on ${d}: ${why}. Sign in with an account that has a seat, buy a licence, or ask a team leader to add this account.`,
    why5: {
      "trial": "its trial ended",
      "studio-trial": "its trial ended",
      "own": "the licence ended",
      "team": `the seat on the team ${LEAD} leads ended`,
      "org": "the organisation's licence no longer gives this account a seat"
    },
    w6: {
      "trial": (n, d) => [`Trial · until ${d}`, `Trial, day ${n} of 14`, true], /* was: `Etiuda's own trial, day ${n} of 14.` */
      "trial-wait": (n, d) => [`Trial · until ${d}`, tIn("en", "Trial, day {N} of 14. The request to join waits for the team leader: {LEAD}.").split("{N}").join(n).split("{LEAD}").join(LEAD), true],
      "studio-trial": (d, s) => [`Trial · until ${s}`, `This account's one trial covers both Etiuda Desk and Etiuda Studio.`, true],
      "own": (e) => [`Licence · paid until ${e}`, ``, true], /* was: `Own licence` under the name as well */
      "team": (e) => [`Team's licence · until ${e}`, `A seat on the team ${TEAM_NAME}; it renews by itself.`, true], /* was: ...it renews by itself, and the team's licence runs until ${e}. */
      "org": (e) => ["This account has a seat on its organisation's licence.", `It renews by itself; the licence runs until ${e}.`, false]
    },
    seat: "Seat",
    aBtn: "Save your own work as files…",
    aCap: "What this account made here can still be saved as files, in a folder of your choice: its own replies, its edits to a catalog's replies, and the flags it raised. Catalogs themselves are not saved.",
    bH: "This build of Etiuda Desk cannot sign in.",
    bL: "It was made without a way to sign in, so no catalog opens here.",
    cH: "Etiuda Desk works on the computer, as a desktop app.",
    cL: "In a browser, no catalog opens.",
    dL: "This computer cannot keep a sign-in, so Etiuda Desk asks for one again when the seat renews, at most every thirty days.",
    privDoor: "This desk signs in with a Microsoft or Google account to hold its seat. The sign-in is checked at etiuda.dev. The licence's owner and administrators, and the leader of a team this account joins or asks to join, see the account's name, address and picture. Other team leaders and people on the same team see the name only.",
    privAcct: "This desk signs in with a Microsoft or Google account to hold its seat. The sign-in is checked at etiuda.dev. The licence service keeps the account's name, address and picture. The licence's owner and administrators, and the leader of a team this account joins or asks to join, see all three. Other team leaders and people on the same team see the name only.",
    ask: `Ask ${LEAD}`,
    buy: "Buy",
    check: "Check now",
    another: "Use another account",
    out: "Sign out",
    acctSet: "Account settings",
    teamRow: "Team",
    ledBy: `Led by ${LEAD}`,
    gone: ["Not now", "The desk opens as it is, and Sign in stays in the bar at the top for later.", "Etiuda for personal use, outside work, needs no sign-in.", "The team's lead sees no name or address from the account.", "Held by this account"]
  },
  pl: {
    h1: "Etiuda Desk zaczyna się od zalogowania.",
    l1: "Należy zalogować się kontem Microsoft lub Google, aby korzystać z miejsca w zespole, jeśli to konto zostało już przyjęte, albo rozpocząć 14-dniowy okres próbny. Tutaj pojawi się zaproszenie od lidera zespołu.",
    l1o: "Logowanie wymaga połączenia z internetem. Przyciski pojawią się tu same, gdy komputer będzie online.",
    h2: "Prośba o dołączenie czeka.",
    l2: (d) => `Okres próbny zakończył się ${d}. Katalogi otworzą się ponownie po przyjęciu prośby przez lidera zespołu: ${LEAD}.`,
    l3: (d) => `Okres próbny zakończył się ${d}. Organizacja tego konta ma licencję Etiudy, więc lider zespołu może dodać to konto. Katalogi otworzą się też po zakupie licencji.`,
    l3b: (d) => `Okres próbny zakończył się ${d}. Katalogi otworzą się ponownie po zakupie licencji.`,
    h4: (e) => `Miejsce tego konta w licencji wygasło ${e}.`,
    l4: (d) => `Etiuda Desk działa na tym komputerze do ${d}, a potem się zatrzyma. Miejsce przywróci zakup albo dodanie tego konta przez lidera zespołu.`,
    band4: (e, d) => `Miejsce wygasło ${e} · Etiuda Desk zatrzyma się ${d}`,
    tip4: (d) => `Miejsce tego konta wygasło; Etiuda Desk zatrzyma się ${d}.`,
    h5: "Etiuda Desk zatrzymała się na tym komputerze.",
    l5: (d, why) => `Etiuda Desk zatrzymała się ${d}: ${why}. Należy zalogować się kontem z miejscem w licencji, kupić licencję albo poprosić lidera zespołu o dodanie tego konta.`,
    why5: {
      "trial": "skończył się jej okres próbny",
      "studio-trial": "skończył się jej okres próbny",
      "own": "wygasła licencja",
      "team": `wygasło miejsce w zespole, który prowadzi ${LEAD}`,
      "org": "licencja organizacji nie daje już temu kontu miejsca"
    },
    w6: {
      "trial": (n, d) => [`Okres próbny · do ${d}`, `Okres próbny, dzień ${n} z 14`, true], /* was: `Własny okres próbny Etiudy, dzień ${n} z 14.` */
      "trial-wait": (n, d) => [`Okres próbny · do ${d}`, tIn("pl", "Trial, day {N} of 14. The request to join waits for the team leader: {LEAD}.").split("{N}").join(n).split("{LEAD}").join(LEAD), true],
      "studio-trial": (d, s) => [`Okres próbny · do ${s}`, `Jeden okres próbny tego konta obejmuje zarówno Etiudę Desk, jak i Etiudę Studio.`, true],
      "own": (e) => [`Licencja · opłacona do ${e}`, ``, true], /* was: `Własna licencja` under the name as well */
      "team": (e) => [`Licencja zespołu · do ${e}`, `Miejsce w zespole: ${TEAM_NAME}; odnawia się samo.`, true], /* was: ...odnawia się samo, a licencja zespołu obowiązuje do ${e}. */
      "org": (e) => ["To konto ma miejsce w licencji swojej organizacji.", `Odnawia się samo; licencja obowiązuje do ${e}.`, false]
    },
    seat: "Miejsce w licencji",
    aBtn: "Zapisz własną pracę jako pliki…",
    aCap: "To, co powstało tu na tym koncie, można jeszcze zapisać jako pliki w wybranym folderze: własne odpowiedzi, zmiany w odpowiedziach katalogu i zgłoszenia. Same katalogi nie są zapisywane.",
    bH: "Ta wersja Etiudy Desk nie umożliwia logowania.",
    bL: "Zbudowano ją bez możliwości logowania, więc żaden katalog się tu nie otwiera.",
    cH: "Etiuda Desk działa jako aplikacja na komputer.",
    cL: "W przeglądarce żaden katalog się nie otwiera.",
    dL: "Ten komputer nie może przechować logowania, więc Etiuda Desk poprosi o nie ponownie przy odnowieniu miejsca, najwyżej co trzydzieści dni.",
    privDoor: "To stanowisko loguje się kontem Microsoft lub Google, aby zajmować miejsce w licencji. Logowanie jest sprawdzane na etiuda.dev. Imię, nazwisko, adres e-mail i zdjęcie z tego konta widzą właściciel i administratorzy licencji oraz lider zespołu, do którego konto należy lub prosi o przyjęcie. Pozostali liderzy i osoby z tego samego zespołu widzą tylko imię i nazwisko.",
    privAcct: "To stanowisko loguje się kontem Microsoft lub Google, aby zajmować miejsce w licencji. Logowanie jest sprawdzane na etiuda.dev. Usługa licencji przechowuje imię, nazwisko, adres e-mail i zdjęcie z tego konta. Widzą je właściciel i administratorzy licencji oraz lider zespołu, do którego konto należy lub prosi o przyjęcie. Pozostali liderzy i osoby z tego samego zespołu widzą tylko imię i nazwisko.",
    ask: `Poproś: ${LEAD}`,
    buy: "Kup",
    check: "Sprawdź teraz",
    another: "Użyj innego konta",
    out: "Wyloguj się",
    acctSet: "Ustawienia konta",
    teamRow: "Zespół",
    ledBy: `Prowadzi ${LEAD}`,
    gone: ["Nie teraz", "Stanowisko otworzy się bez zmian, a przycisk Zaloguj się zostaje na pasku u góry na później.", "Etiuda do użytku prywatnego, poza pracą, nie wymaga logowania.", "Lider zespołu nie widzi imienia, nazwiska ani adresu z tego konta.", "Przypisane do tego konta"]
  }
};

/* THE SIGN-IN SCREENS AS DESIGNED (the handoff of the sign-in doors; the copywriter's second pass): one line in ink under the heading, the
   rule, the press that opens what signing in does, and on the right only what the moment needs. */
const DZ = {
  en: {
    head: "Sign in to Etiuda Desk",
    line: "Sign in with a work or personal account to use its licence or start a 14-day trial.",
    rule: "One person, on up to three computers.",
    more: "What signing in does",
    /* Moved: fifth point ("The licence works on up to three computers signed in to this account. Signing out on one makes its place available.") cut so the limit is said once in the rule line above. */
    points: ["The sign-in is checked at etiuda.dev.",
      "The licence's owner and administrators, and the leader of a team this account joins or asks to join, see its name, email address and picture. Other team leaders and people on the same team see the name only.",
      "If the account has no licence, signing in starts a 14-day trial.",
      "A team leader's invitation appears here. If the account is already on a team, its catalog opens automatically."],
    mLine: "Sign in with a work Microsoft account. The organisation's IT department decides who uses Etiuda.",
    mRule: "One person, up to three computers. Shared computers count as one.",
    /* Moved: fourth point ("The licence works on up to three computers signed in to this account. Shared computers count as one. Signing out on one makes its place available.") cut so the limit is said once in the rule line above. */
    mPoints: ["The sign-in is checked at etiuda.dev.",
      "The organisation's Etiuda administrator and the leader of a team you join or ask to join see your name, work address and picture. Other team leaders and people on your team see the name only. Without a role or team, all three are deleted 30 days after the last sign-in.",
      "The organisation holds the licence. Its IT department gives access by assigning an Etiuda role."],
    cap: "A work, school or personal account.",
    refused: "Microsoft sign-in did not complete.",
    unreached: "Cannot reach the sign-in service.",
    clock: "This computer's clock is more than five minutes wrong. Correct it and try again.",
    noRole: "Your organisation has not assigned this account an Etiuda role, so it cannot sign in here. Your IT department can assign one.",
    full: "Signed in. No seat is free on the organisation's licence. Access begins automatically when one is free.",
    ended: d => `The licence for this account ended on ${d}. A purchase or a team leader's invitation restores Etiuda Desk.`,
    stopped: (d, why) => `Etiuda Desk stopped on ${d}: ${why}. A licence, a purchase or a team leader's invitation restores it.`,
    buy: "Buy a licence",
    gives: "Etiuda Desk on this computer",
    trial: d => `Trial, until ${d}`, team: e => `Team's licence, until ${e}`, own: e => `Licence paid until ${e}`,
    comps: "Computers with Desk", compsTip: "A fourth computer takes the place of the one unused longest.", count: (n, of) => `${n} of ${of}`, upTo: "Up to three",
    onTeam: `${TEAM_NAME}, led by ${LEAD}`,
    managedGives: "Your organisation gave this account its licence and decides who uses Etiuda on this computer."
  },
  pl: {
    head: "Logowanie do Etiudy Desk",
    line: "Logowanie kontem służbowym lub osobistym daje dostęp do jego licencji albo rozpoczyna 14-dniowy okres próbny.",
    rule: "Jedna osoba, najwyżej na trzech komputerach.",
    more: "Co daje logowanie",
    /* Moved: fifth point ("Licencja działa na najwyżej trzech komputerach zalogowanych na to konto. Wylogowanie na jednym z nich zwalnia jego miejsce.") cut so the limit is said once. */
    points: ["Logowanie jest sprawdzane na etiuda.dev.",
      "Imię, nazwisko, adres e-mail i zdjęcie z tego konta widzą właściciel i administratorzy licencji oraz lider zespołu, do którego konto należy lub prosi o przyjęcie. Pozostali liderzy i osoby z tego samego zespołu widzą tylko imię i nazwisko.",
      "Jeśli konto nie ma licencji, logowanie rozpoczyna 14-dniowy okres próbny.",
      "Tutaj pojawia się zaproszenie od lidera zespołu. Jeśli konto należy już do zespołu, katalog zespołu otworzy się automatycznie."],
    mLine: "Należy zalogować się służbowym kontem Microsoft. O tym, kto korzysta z Etiudy, decyduje dział IT organizacji.",
    mRule: "Jedna osoba, najwyżej trzy komputery. Komputery współdzielone liczą się jako jeden.",
    /* Moved: fourth point ("Licencja działa na najwyżej trzech komputerach zalogowanych na to konto. Komputery współdzielone liczą się jako jeden. Wylogowanie na jednym z nich zwalnia jego miejsce.") cut so the limit is said once. */
    mPoints: ["Logowanie jest sprawdzane na etiuda.dev.",
      "Imię, nazwisko, adres służbowy i zdjęcie widzą administrator Etiudy w organizacji i lider zespołu, do którego konto należy lub prosi o przyjęcie. Pozostali liderzy i osoby z tego samego zespołu widzą tylko imię i nazwisko. Bez roli i zespołu dane są usuwane 30 dni po ostatnim logowaniu.",
      "Licencja należy do organizacji. Dostęp nadaje jej dział IT, przypisując kontu rolę Etiudy."],
    cap: "Konto służbowe, szkolne lub osobiste.",
    refused: "Logowanie kontem Microsoft nie powiodło się.",
    unreached: "Nie można połączyć się z usługą logowania.",
    clock: "Zegar tego komputera różni się o ponad pięć minut. Należy go poprawić i spróbować ponownie.",
    noRole: "Organizacja nie przypisała temu kontu roli Etiudy, więc nie może się ono tu zalogować. Rolę może przypisać dział IT organizacji.",
    full: "Zalogowano. Licencja organizacji nie ma wolnego miejsca. Dostęp włączy się automatycznie, gdy miejsce się zwolni.",
    ended: d => `Licencja tego konta wygasła ${d}. Etiudę Desk przywróci zakup albo zaproszenie od lidera zespołu.`,
    stopped: (d, why) => `Etiuda Desk zatrzymała się ${d}: ${why}. Działanie przywróci licencja, zakup albo zaproszenie od lidera zespołu.`,
    buy: "Kup licencję",
    gives: "Etiuda Desk na tym komputerze",
    trial: d => `Okres próbny, do ${d}`, team: e => `Licencja zespołu, do ${e}`, own: e => `Licencja opłacona do ${e}`,
    comps: "Komputery z Etiudą Desk", compsTip: "Czwarty komputer zajmuje miejsce tego, który najdłużej nie był używany.", count: (n, of) => `${n} z ${of}`, upTo: "Najwyżej trzy",
    onTeam: `${TEAM_NAME}, prowadzi ${LEAD}`,
    managedGives: "Licencję przydzieliła temu kontu organizacja i to ona decyduje, kto korzysta z Etiudy na tym komputerze."
  }
};
/* The left column at a first sign-in, its five points (four on a managed computer) in the list the press opens. */
const leftFirstOk = (html, lang, managed) => {
  const d = DZ[lang], txt = textOf(html), pts = managed ? d.mPoints : d.points;
  return html.includes('<h1 id="fsHeading">' + d.head + "</h1>") && txt.includes(managed ? d.mLine : d.line) && html.includes('class="dz-rule"')
    && txt.includes(managed ? d.mRule : d.rule) && /<button type="button" class="dz-more" data-door-more aria-expanded="false"/.test(html) && txt.includes(d.more)
    && html.includes('<ul class="dz-full" id="fsMore" hidden>') && pts.every(p => html.includes("<li>" + p.replace(/'/g, "&#39;") + "</li>"))
    && (html.match(/<li>/g) || []).length === pts.length;
};
const provsOn = (html, ids) => {
  const got = [...String(html).matchAll(/<button type="button" class="sgn-p ([a-z]+)" data-e-open="signin"/g)].map(m => m[1]);
  return got.join() === ids.join() && !/class="sgn-p[^"]*"[^>]*disabled/.test(html);
};

const VIEWS = {
  none: { offered: ["microsoft", "google"], signedIn: "", registered: false },
  first: { offered: ["microsoft", "google"], signedIn: "", online: true, registered: true },
  firstOffline: { offered: ["microsoft", "google"], signedIn: "", online: false, registered: true },
  waiting: { offered: ["microsoft", "google"], signedIn: "microsoft", code: CODE, works: false, askLead: true, now: T_NOW, holding: { on: "trial", ends: T_DESK_END }, trials: { desk: T_DESK_END } },
  trialOverOrg: { offered: ["microsoft", "google"], signedIn: "microsoft", code: CODE, works: false, licenceManaged: true, now: T_NOW, holding: { on: "trial", ends: T_DESK_END }, trials: { desk: T_DESK_END } },
  trialOver: { offered: ["microsoft", "google"], signedIn: "microsoft", code: CODE, works: false, now: T_NOW, holding: { on: "trial", ends: T_DESK_END }, trials: { desk: T_DESK_END } },
  ended: { offered: ["microsoft", "google"], signedIn: "microsoft", code: CODE, works: true, now: T_NOW, ended: T_ENDED, until: T_UNTIL, holding: { on: "team", ends: T_ENDS, lead: LEAD } },
  stopped: (on) => ({
    offered: ["microsoft", "google"], signedIn: "microsoft", code: CODE, works: false, now: T_NOW,
    stoppedAt: T_UNTIL, ended: on === "trial" ? T_ENDED : 0,
    licenceManaged: on === "org",
    holding: Object.assign({ on, ends: on === "trial" ? T_DESK_END : on === "studio-trial" ? T_STUDIO_END : T_UNTIL }, on === "team" ? { lead: LEAD } : {})
  }),
  /* The certificate ran out after the last check while the seat's own end is far off: nothing has ended. */
  unchecked: (on, extra) => Object.assign({ offered: ["microsoft", "google"], signedIn: "microsoft", code: CODE, works: false, now: T_UNTIL + 86400000,
    at: T_NOW, stoppedAt: T_UNTIL, reached: false, online: false, seat: "lapsed", holding: Object.assign({ on, ends: T_ENDS }, on === "team" ? { lead: LEAD } : {}) }, extra || {}),
  working: (on, extra) => Object.assign({
    offered: ["microsoft", "google"], signedIn: "microsoft", code: CODE, works: true, now: T_NOW,
    trials: on === "studio-trial" ? { studio: T_STUDIO_END } : on === "trial" ? { desk: T_DESK_END } : null,
    holding: Object.assign({ on, ends: on === "trial" ? T_DESK_END : on === "studio-trial" ? T_STUDIO_END : T_ENDS }, on === "team" ? { lead: LEAD } : {})
  }, extra || {})
};

const CASES = {};

/* 1. Seam: deskDoorState(view) returns one value from the closed set and the facts the words need. */
CASES.seam = (pg = P) => {
  if (typeof pg.deskDoorState !== "function") return false;
  hostOn(VIEWS.ended);
  try {
    const s = (v, opts) => pg.deskDoorState(pg.signinRead(v), opts);
    const closed = new Set(["none", "first", "first-offline", "waiting", "trial-over-org", "trial-over", "ended", "stopped", "working"]);
    const keys = ["state", "lead", "deskEnd", "studioEnd", "ended", "until", "stoppedAt", "why", "seatOn", "ends", "day", "waitingOnLead", "orgLicence"];
    const got = [
      s(VIEWS.none),
      s(VIEWS.first),
      s(VIEWS.firstOffline),
      s(VIEWS.waiting),
      s(VIEWS.trialOverOrg),
      s(VIEWS.trialOver),
      s(VIEWS.ended),
      s(VIEWS.stopped("team")),
      s(VIEWS.working("trial"))
    ];
    const statesOk = got.map(x => x.state).join() === "none,first,first-offline,waiting,trial-over-org,trial-over,ended,stopped,working";
    const closedOk = got.every(x => closed.has(x.state) && keys.every(k => k in x));
    const factsOk = got[6].ended === T_ENDED && got[6].until === T_UNTIL && got[6].lead === LEAD
      && got[7].stoppedAt === T_UNTIL && got[7].why === "team"
      && got[8].seatOn === "trial" && got[8].day === 1 && got[8].deskEnd === T_DESK_END;
    return statesOk && closedOk && factsOk;
  } finally { hostOff(); }
};

/* 1b. Seam shape and gate body (B-3a1): exact same keys and types across all states. Waiting and both trial-over
   states come before stopped where their fields hold, on a view whose stoppedAt the shell has set. Stopped is
   !works with stoppedAt > 0 where those fields do not. Trials-ended with null holding maps to trial-over,
   trial-over-org or waiting. Busy and refusal map to none. */
CASES.seamShape = (pg = P) => {
  if (typeof pg.deskDoorState !== "function" || typeof pg.deskWorks !== "function") return false;
  const expectedTypes = {
    day: "number", deskEnd: "number", ended: "number", ends: "number", lead: "string", now: "number",
    online: "boolean", orgLicence: "boolean", seatOn: "string", state: "string", stoppedAt: "number",
    studioEnd: "number", trialEnd: "number", until: "number", waitingOnLead: "boolean", askedMany: "string", why: "string",
    /* Whether a freed seat ended with Sign out everywhere (deskDoorLines says the administrator's line); false in every other state. */
    out: "boolean",
    /* Whether a freed seat ended with the person's removal from the licence (deskDoorLines says the designer's removal words); false in every other state. */
    removed: "boolean",
    /* The refusal "trial-full": the licence bought after the person's trial has no seat for them (deskDoorLines says the designer's lines). */
    trialFull: "boolean",
    /* When the service last answered (deskDoorLines says since when a sign-in was not checked). */
    at: "number",
    /* The day the words name, the one a licence is paid to where the service sent it, and whether it has passed with the end still ahead. */
    paid: "number", grace: "boolean"
  };
  const expectedKeys = Object.keys(expectedTypes).sort().join();
  hostOn(VIEWS.ended);
  try {
    const s = v => pg.deskDoorState(pg.signinRead(v));
    const all = [VIEWS.none, VIEWS.first, VIEWS.firstOffline, VIEWS.waiting, VIEWS.trialOverOrg, VIEWS.trialOver,
      VIEWS.ended, VIEWS.stopped("team"), VIEWS.working("trial")].map(s);
    const shapesOk = all.every(x => Object.keys(x).sort().join() === expectedKeys
      && Object.keys(expectedTypes).every(k => typeof x[k] === expectedTypes[k]));
    const stoppedPlain = s({ offered: ["microsoft"], signedIn: "microsoft", code: CODE, works: false, stoppedAt: T_UNTIL }).state === "stopped";
    const noCompoundTeam = s({ offered: ["microsoft"], signedIn: "microsoft", code: CODE, works: false, stoppedAt: 0, holding: { on: "team", ends: T_ENDS } }).state === "stopped";
    const noCompoundEnded = s({ offered: ["microsoft"], signedIn: "microsoft", code: CODE, works: false, stoppedAt: 0, ended: T_ENDED }).state === "stopped";
    /* The shell sets stoppedAt on every seated desk that does not work (shell/main.js signinViewOf). */
    const trialsOnly = { offered: ["microsoft"], signedIn: "microsoft", code: CODE, works: false, stoppedAt: T_UNTIL, now: T_NOW, trials: { desk: T_DESK_END } };
    const trialSeat = { holding: { on: "trial", ends: T_DESK_END } };
    const trialsEndedOk = s(trialsOnly).state === "trial-over"
      && s(Object.assign({}, trialsOnly, { licenceManaged: true })).state === "trial-over-org"
      && s(Object.assign({}, trialsOnly, { askLead: true })).state === "waiting"
      && s(Object.assign({}, trialsOnly, trialSeat, { askLead: true })).state === "waiting"
      && s(Object.assign({}, trialsOnly, trialSeat)).state === "stopped";
    /* A person has one trial: named by Studio's key alone, its end is the trial's end, its ending the trial's, its day in the lines. */
    const oneTrial = Object.assign({}, trialsOnly, { trials: { studio: T_DESK_END } }), oneWait = s(Object.assign({}, oneTrial, { askLead: true }));
    const oneTrialOk = s(oneTrial).state === "trial-over" && s(oneTrial).trialEnd === T_DESK_END && oneWait.state === "waiting"
      && pg.deskDoorLines(oneWait)[1].includes(" " + pg.doorDay(T_DESK_END, T_NOW) + ".") && pg.deskDoorLines(s(oneTrial))[1].includes(" " + pg.doorDay(T_DESK_END, T_NOW) + ".");
    const busyRefusedOk = s(Object.assign({}, VIEWS.first, { busy: "microsoft" })).state === "none"
      && s(Object.assign({}, VIEWS.first, { said: "unreached" })).state === "none";
    return shapesOk && stoppedPlain && noCompoundTeam && noCompoundEnded && trialsEndedOk && oneTrialOk && busyRefusedOk;
  } finally {
    hostOff();
  }
};

/* 1c. review 51 B2: deskDoorState must not answer "none" while the gate is due (waiting, full, no licence, and signin.json
   marked by another key while a team seat is held). Side-step: paintFirstSignin never draws the retired "Sign in to Etiuda"
   fallback for any signed-in non-working view, and other held seat kinds marked by another key map to stopped too. */
CASES.doorNotNoneWhenDue = (pg = P) => {
  const s = v => pg.deskDoorState(pg.signinRead(v));
  const waiting = { offered: ["microsoft", "google"], signedIn: "microsoft", code: CODE, works: false, refused: "waiting" };
  const full = { offered: ["microsoft", "google"], signedIn: "microsoft", code: CODE, works: false, refused: "full" };
  const noLic = { offered: ["microsoft", "google"], signedIn: "microsoft", code: CODE, works: false, refused: "" };
  const noLicSaid = { offered: ["microsoft", "google"], signedIn: "microsoft", code: CODE, works: false, refused: "nolicence" };
  const askNoTrial = { offered: ["microsoft", "google"], signedIn: "microsoft", code: CODE, works: false, askLead: true };
  const otherKeyTeam = { offered: ["microsoft", "google"], signedIn: "microsoft", code: "", works: false, stoppedAt: 0, holding: { on: "team", ends: T_ENDS, lead: LEAD } };
  const otherKeyOwn = { offered: ["microsoft", "google"], signedIn: "microsoft", code: "", works: false, stoppedAt: 0, holding: { on: "own", ends: T_ENDS } };

  hostOn(waiting);
  const hadDoc = "document" in globalThis, prevDoc = globalThis.document;
  try {
    const dueStatesOk = [waiting, full, noLic, noLicSaid, askNoTrial, otherKeyTeam, otherKeyOwn].every(v => {
      const rv = pg.signinRead(v), ds = s(rv), html = pg.firstSigninHtml(rv);
      return pg.firstSigninDue(rv) === true && ds.state !== "none" && html.length > 0 && !html.includes("Your seat belongs to your account") && !html.includes(">Signing in<"); /* was: && !html.includes("Sign in to Etiuda"), the retired fallback's heading, which every door now carries */
    });
    const waitKindOk = s(waiting).state === "waiting" && s(full).state === "waiting" && s(askNoTrial).state === "waiting";
    const stopKindOk = s(noLic).state === "stopped" && s(noLicSaid).state === "stopped"
      && s(otherKeyTeam).state === "stopped" && s(otherKeyOwn).state === "stopped"
      && pg.firstSigninHtml(pg.signinRead(otherKeyTeam)).includes("data-door-save")
      && pg.firstSigninHtml(pg.signinRead(otherKeyTeam)).includes(LEAD);

    /* Side-step: paintFirstSignin on DOM stand-in draws doorLaterHtml (not the retired fallback) for waiting, full, noLic, C2.5a. */
    const classes = new Set();
    const fsEl = { hidden: true, innerHTML: "", setAttribute() {}, contains: () => false, querySelector: () => null };
    globalThis.document = {
      body: { classList: { add: c => classes.add(c), remove: c => classes.delete(c), contains: c => classes.has(c) } },
      activeElement: null,
      querySelector: sel => (sel === "#firstSignin" ? fsEl : null)
    };
    let paintedOk = true;
    for (const v of [waiting, full, noLic, otherKeyTeam]) {
      hostOn(v);
      pg.signinNow();
      pg.bootFirstSignin();
      if (!pg.firstSigninOpenNow() || fsEl.innerHTML.includes("Your seat belongs to your account") || fsEl.innerHTML.includes(">Signing in<") || !fsEl.innerHTML.length) paintedOk = false; /* was: fsEl.innerHTML.includes("Sign in to Etiuda") */
    }
    return dueStatesOk && waitKindOk && stopKindOk && paintedOk;
  } finally {
    if (!hadDoc) delete globalThis.document; else globalThis.document = prevDoc;
    hostOff();
  }
};

function doorHtml(pg, v, lang, opts) {
  storage.lsSet("eUiLang", lang);
  hostOn(v, opts);
  try {
    if (typeof pg.firstSigninHtml !== "function") return "";
    return pg.firstSigninHtml(pg.signinRead(v), opts);
  } finally { hostOff(); }
}

function panelHtml(pg, v, lang, opts) {
  storage.lsSet("eUiLang", lang);
  hostOn(v, opts);
  try {
    const d = pg.signinDoor(pg.signinRead(v));
    return d ? pg.signinPanelHtml(d) : "";
  } finally { hostOff(); }
}

function bandInfo(pg, v, lang, opts) {
  storage.lsSet("eUiLang", lang);
  hostOn(v, opts);
  try {
    if (typeof pg.doorBandState !== "function") return null;
    return pg.doorBandState(pg.signinRead(v));
  } finally { hostOff(); }
}

function acctHtml(set, v, lang, opts) {
  storage.lsSet("eUiLang", lang);
  hostOn(v, opts);
  /* settingsPageHtml builds every section. Appearance reads document.body, and the column floor reads getComputedStyle. A node leg has neither. */
  const hadDoc = "document" in globalThis, prevDoc = globalThis.document;
  const hadStyle = "getComputedStyle" in globalThis, prevStyle = globalThis.getComputedStyle;
  if (!hadDoc) globalThis.document = { body: { classList: { contains: () => false } }, documentElement: {} };
  if (!hadStyle) globalThis.getComputedStyle = () => ({ fontSize: "16px", getPropertyValue: () => "" });
  try {
    return set.settingsPageHtml("account", "");
  } finally {
    if (!hadDoc) delete globalThis.document; else globalThis.document = prevDoc;
    if (!hadStyle) delete globalThis.getComputedStyle; else globalThis.getComputedStyle = prevStyle;
    hostOff();
  }
}

/* 2. State 1 ("first"), as designed: the heading, the one line, the rule and the press with its five points (was: row 1 heading/line, the
   steps, the foot and the short privacy line); on the right the providers and the line naming account kinds, and sentence (d), the quiet line on a
   computer that cannot keep a sign-in, under them; the gone words absent, and no Not now. */
for (const lang of ["en", "pl"]) {
  CASES["state1_" + lang] = (pg = P) => {
    const html = doorHtml(pg, VIEWS.first, lang);
    const txt = textOf(html);
    const w = W[lang], d = DZ[lang];
    const oldGone = !txt.includes(w.h1) && !txt.includes(w.l1) && !txt.includes(w.privDoor) && !html.includes("fs-steps") && !html.includes("fs-foot") && !html.includes("fs-rh");
    const hasProvs = provsOn(html, ["microsoft", "google"]) && txt.includes(d.cap);
    const goneAbsent = w.gone.every(g => !txt.includes(g));
    const noSkip = !html.includes("firstSigninSkip") && !html.includes("fs-skip") && !html.includes("fs-right-note");
    const keyringHtml = doorHtml(pg, Object.assign({}, VIEWS.first, { keeps: false }), lang);
    const hasD = textOf(keyringHtml).includes(w.dL) && keyringHtml.indexOf(w.dL) > keyringHtml.indexOf("sgn-provs") && !html.includes(w.dL);
    return leftFirstOk(html, lang, false) && oldGone && hasProvs && goneAbsent && noSkip && hasD;
  };
}

/* 3. State 1o ("first-offline"): the dashed box with its glyph and row 1o text in place of the providers, the left column as at a first sign-in
   (was: row 1's heading and line, and the privacy line still present). */
for (const lang of ["en", "pl"]) {
  CASES["state1o_" + lang] = (pg = P) => {
    const html = doorHtml(pg, VIEWS.firstOffline, lang);
    const txt = textOf(html);
    const w = W[lang];
    return leftFirstOk(html, lang, false) && txt.includes(w.l1o) && !txt.includes(w.privDoor)
      && html.includes("door-off") && !html.includes("sgn-provs") && !html.includes("firstSigninSkip");
  };
}

/* 4. Sentences (b) and (c): left side heading & line, no steps/foot, empty right side. */
CASES.sentencesBC = (pg = P) => {
  for (const lang of ["en", "pl"]) {
    const w = W[lang];
    const bHtml = doorHtml(pg, { offered: [], signedIn: "", registered: false }, lang, { doorKind: "no-signin" });
    const cHtml = doorHtml(pg, { offered: [], signedIn: "", registered: false }, lang, { doorKind: "browser", plainBrowser: true });
    const bTxt = textOf(bHtml), cTxt = textOf(cHtml);
    const rightEmpty = h => /<div class="fs-right"><div class="fs-right-in"><\/div><\/div>/.test(h);
    if (!bTxt.includes(w.bH) || !bTxt.includes(w.bL) || bHtml.includes("fs-steps") || bHtml.includes("fs-foot") || !rightEmpty(bHtml)) return false;
    if (!cTxt.includes(w.cH) || !cTxt.includes(w.cL) || cHtml.includes("fs-steps") || cHtml.includes("fs-foot") || !rightEmpty(cHtml)) return false;
  }
  return true;
};

/* 5. State 2 ("waiting"): the heading as at a first sign-in and row 2's heading and line as its one line (was: row 2 as heading and line), no
   steps, foot, rule or press, Check now filled, Buy a licence plain, Use another account and Sign out as text presses, no way out. */
for (const lang of ["en", "pl"]) {
  CASES["state2_" + lang] = (pg = P) => {
    const html = doorHtml(pg, VIEWS.waiting, lang);
    const txt = textOf(html);
    const w = W[lang], d = DZ[lang];
    const dEnd = dayOf(T_DESK_END, lang);
    const checkFilled = new RegExp(`class="btn primary"[^>]*>${w.check}<`).test(html);
    const buyPlain = new RegExp(`class="btn"[^>]*>${d.buy}<`).test(html);
    const quiet = html.includes("door-text") && txt.includes(w.another) && txt.includes(w.out);
    return html.includes('<h1 id="fsHeading">' + d.head + "</h1>") && txt.includes(w.h2 + " " + w.l2(dEnd))
      && !html.includes("fs-steps") && !html.includes("fs-foot") && !html.includes("fs-rh") && !html.includes("dz-rule") && !html.includes("dz-more")
      && checkFilled && buyPlain && quiet && !html.includes("data-door-save");
  };
}

/* 5b. The door names whom an open join request waits on, as the service's answer gave it (the view's `asked`): one lead as the
   team's lead is told, several in one line with the plural heading, none as before; both languages. */
CASES.askedDoor = (pg = P) => {
  const noTeam = { noTeam: true };
  const asks = names => Object.assign({}, VIEWS.waiting, { asked: names });
  const one = ["Anna Nowak"], two = ["Anna Nowak", "Piotr Zieliński"];
  for (const lang of ["en", "pl"]) {
    const w = W[lang], dEnd = dayOf(T_DESK_END, lang);
    const lineOne = lang === "en" ? `Trial ended on ${dEnd}. Catalogs open again once the team leader accepts the request: ${one[0]}.`
      : `Okres próbny zakończył się ${dEnd}. Katalogi otworzą się ponownie po przyjęciu prośby przez lidera zespołu: ${one[0]}.`;
    const lineTwo = lang === "en" ? `Trial ended on ${dEnd}. Catalogs open again once one of these team leaders accepts a request: ${two.join(", ")}.`
      : `Okres próbny zakończył się ${dEnd}. Katalogi otworzą się ponownie, gdy jeden z tych liderów zespołów przyjmie prośbę: ${two.join(", ")}.`;
    const headTwo = lang === "en" ? "The requests to join are waiting." : "Prośby o dołączenie czekają.";
    const bare = lang === "en" ? `Trial ended on ${dEnd}. Catalogs open again once the team leader accepts the request.`
      : `Okres próbny zakończył się ${dEnd}. Katalogi otworzą się ponownie po przyjęciu prośby przez lidera zespołu.`;
    const tOne = textOf(doorHtml(pg, asks(one), lang, noTeam)), tTwo = textOf(doorHtml(pg, asks(two), lang, noTeam));
    const tNone = textOf(doorHtml(pg, VIEWS.waiting, lang, noTeam)), tNoneList = textOf(doorHtml(pg, asks([]), lang, noTeam));
    if (!(tOne.includes(w.h2) && tOne.includes(lineOne))) return false;
    if (!(tTwo.includes(headTwo) && tTwo.includes(lineTwo) && !tTwo.includes(w.h2))) return false;
    if (!(tNone.includes(w.h2) && tNone.includes(bare) && tNoneList.includes(bare))) return false;
  }
  return true;
};

/* 5c. A trial's ended seat that the licence bought after it had no room for: the refusal "trial-full" is the wait's own state, and the door and
   the panel say the designer's sentence instead of the request to join; the Account tile says it too; an unknown future refusal is read as before. */
const TF_LINES = {
  en: ["The trial this account had a seat on has ended, and the licence bought after it has no free seat for this account.",
    "The licence's owner or an administrator can add seats or admit you again. Your work stays on this computer."],
  pl: ["Okres próbny, w którym to konto miało miejsce, zakończył się, a w kupionej potem licencji nie ma dla niego wolnego miejsca.",
    "Właściciel licencji albo administrator może dodać miejsca lub ponownie przyjąć to konto. Praca zostaje na tym komputerze."]
};
const TF_VIEW = Object.assign({}, VIEWS.waiting, { askLead: false, refused: "trial-full" });
CASES.trialFullDoor = (pg = P) => {
  const noTeam = { noTeam: true };
  const state = pg.deskDoorState(pg.signinRead(TF_VIEW));
  if (state.state !== "waiting" || state.trialFull !== true) return false;
  const plain = pg.deskDoorState(pg.signinRead(VIEWS.waiting));
  if (plain.trialFull !== false || pg.deskDoorState(pg.signinRead(Object.assign({}, TF_VIEW, { refused: "waiting" }))).trialFull !== false) return false;
  for (const lang of ["en", "pl"]) {
    const want = TF_LINES[lang].join(" ");
    const lines = (storage.lsSet("eUiLang", lang), pg.deskDoorLines(state));
    if (lines.join(" ") !== want) return false;
    const door = textOf(doorHtml(pg, TF_VIEW, lang, noTeam));
    if (!door.includes(want) || door.includes(W[lang].h2)) { return false; }
    const working = Object.assign({}, TF_VIEW, { works: true, holding: undefined });
    const panel = textOf(panelHtml(pg, working, lang, noTeam));
    if (!panel.includes(TF_LINES[lang][0]) || !panel.includes(TF_LINES[lang][1])) return false;
  }
  storage.lsSet("eUiLang", "en");
  /* A refusal this build does not know is told as any refusal of a renewal is: the same door as with none, the panel's generic line. */
  const odd = Object.assign({}, VIEWS.waiting, { refused: "trial-future" });
  return doorHtml(pg, odd, "en", noTeam) === doorHtml(pg, VIEWS.waiting, "en", noTeam)
    && textOf(panelHtml(pg, odd, "en", noTeam)).includes("The sign-in service did not accept this account's sign-in.")
    && !textOf(doorHtml(pg, odd, "en", noTeam)).includes(TF_LINES.en[0]) && !textOf(panelHtml(pg, odd, "en", noTeam)).includes(TF_LINES.en[0]);
};
CASES.trialFullAccount = (set = SET) => {
  const tile = (v, lang) => textOf(acctHtml(set, v, lang));
  for (const lang of ["en", "pl"]) {
    const got = tile(TF_VIEW, lang);
    if (!got.includes(TF_LINES[lang].join(" "))) return false;
  }
  const odd = tile(Object.assign({}, VIEWS.waiting, { refused: "trial-future" }), "en");
  return !odd.includes(TF_LINES.en[0]) && tile(Object.assign({}, VIEWS.waiting, { refused: "waiting" }), "en").includes("Signed in. Access begins automatically when a seat on the licence is free.");
};

/* 6. State 3 ("trial-over-org") and State 3b ("trial-over"): row 3/3b's heading and line as the one line, Buy a licence filled and Check now
   beside it (was: Buy filled, Check now among the quiet presses), Use another account and Sign out quiet, the rule and way out (sentence a). */
for (const lang of ["en", "pl"]) {
  const later = (html, w, d) => {
    const txt = textOf(html);
    const buyFilled = new RegExp(`class="btn primary"[^>]*>${d.buy}<`).test(html);
    const checkPlain = new RegExp(`class="btn"[^>]*>${w.check}<`).test(html);
    const quiet = html.includes("door-text") && txt.includes(w.another) && txt.includes(w.out);
    const wayOut = html.includes("data-door-save") && html.includes("door-out") && txt.includes(w.aBtn) && txt.includes(w.aCap);
    return html.includes('<h1 id="fsHeading">' + d.head + "</h1>") && !html.includes("fs-steps") && !html.includes("fs-foot") && !html.includes("dz-more")
      && buyFilled && checkPlain && !txt.includes(w.ask) && quiet && wayOut;
  };
  CASES["state3_" + lang] = (pg = P) => {
    const html = doorHtml(pg, VIEWS.trialOverOrg, lang), w = W[lang];
    return textOf(html).includes(w.l3(dayOf(T_DESK_END, lang))) && later(html, w, DZ[lang]);
  };
  CASES["state3b_" + lang] = (pg = P) => {
    const html = doorHtml(pg, VIEWS.trialOver, lang), w = W[lang];
    return textOf(html).includes(w.l3b(dayOf(T_DESK_END, lang))) && !textOf(html).includes(w.l3(dayOf(T_DESK_END, lang))) && later(html, w, DZ[lang]);
  };
}

/* 7. State 5 ("stopped"), in the copywriter's one line: an own licence ended says so with its day; every other {WHY} says Etiuda stopped and
   why (was: row 5's heading "Etiuda Desk has stopped on this computer." and its line); Buy a licence filled, quiet presses, way out. */
for (const lang of ["en", "pl"]) {
  CASES["state5_" + lang] = (pg = P) => {
    const w = W[lang], d = DZ[lang];
    const dStop = dayOf(T_UNTIL, lang);
    for (const on of ["trial", "studio-trial", "own", "team", "org"]) {
      const html = doorHtml(pg, VIEWS.stopped(on), lang);
      const txt = textOf(html);
      const line = on === "own" ? d.ended(dStop) : d.stopped(dStop, w.why5[on]);
      const filledOk = new RegExp(`class="btn primary"[^>]*>${d.buy}<`).test(html);
      const wayOut = html.includes("data-door-save") && txt.includes(w.aBtn) && txt.includes(w.aCap);
      if (txt.includes(w.h5) || !txt.includes(line) || !filledOk || !wayOut || html.includes("fs-steps")) return false;
    }
    return true;
  };
}

/* 8. State 4 ("ended") band, dot, tooltip, no door, and panel. */
for (const lang of ["en", "pl"]) {
  CASES["state4_" + lang] = (pg = P) => {
    const w = W[lang];
    const eStr = dayOf(T_ENDED, lang), uStr = dayOf(T_UNTIL, lang);
    const noDoor = doorHtml(pg, VIEWS.ended, lang) === "";
    const band = bandInfo(pg, VIEWS.ended, lang);
    const bandOk = !!band && band.shown === true && band.dot === true && band.text === w.band4(eStr, uStr) && band.tip === w.tip4(uStr);
    const pHtml = panelHtml(pg, VIEWS.ended, lang);
    const pTxt = textOf(pHtml);
    const hasBtns = new RegExp(`class="btn primary"[^>]*>${w.check}<`).test(pHtml) && pTxt.includes(w.buy) && pTxt.includes(w.acctSet) && !pTxt.includes(w.ask);
    const noOrgPanel = panelHtml(pg, Object.assign({}, VIEWS.ended, { holding: { on: "own", ends: T_ENDS } }), lang, { noTeam: true });
    const noOrgBtns = new RegExp(`class="btn primary"[^>]*>${w.check}<`).test(noOrgPanel) && textOf(noOrgPanel).includes(w.buy) && textOf(noOrgPanel).includes(w.acctSet);
    return noDoor && bandOk && pTxt.includes(w.h4(eStr)) && pTxt.includes(w.l4(uStr)) && hasBtns && noOrgBtns;
  };
}

/* 9. State 6 ("working") panel: no band, no dot, all 6 seat variants match words files. */
for (const lang of ["en", "pl"]) {
  CASES["state6_" + lang] = (pg = P) => {
    const w = W[lang];
    const dStr = dayOf(T_DESK_END, lang), sStr = dayOf(T_STUDIO_END, lang), eStr = dayOf(T_ENDS, lang);
    const variants = [
      ["trial", VIEWS.working("trial"), w.w6["trial"](1, dStr)],
      ["trial-wait", VIEWS.working("trial", { askLead: true }), w.w6["trial-wait"](1, dStr)],
      ["studio-trial", VIEWS.working("studio-trial"), w.w6["studio-trial"](dStr, sStr)],
      ["own", VIEWS.working("own"), w.w6["own"](eStr)],
      ["team", VIEWS.working("team"), w.w6["team"](eStr)],
      ["org", VIEWS.working("org"), w.w6["org"](eStr)]
    ];
    for (const [, v, pair] of variants) {
      const band = bandInfo(pg, v, lang);
      if (!band || band.shown !== false || band.dot !== false) return false;
      const pHtml = panelHtml(pg, v, lang);
      const pTxt = textOf(pHtml);
      if (!pTxt.includes(pair[1]) || !pTxt.includes(w.check) || !pTxt.includes(w.acctSet)) return false;
      if (pHtml.includes("sgn-code")) return false;
      if (!pair[1] && pHtml.includes("sgn-lede")) return false;
      /* A family seat is told by its short form in the foot and its line, with no heading; the organisation's keeps its heading and has no foot. */
      if (pair[2]) {
        if (footOf(pHtml) !== pair[0] || pHtml.includes("<h4>")) return false;
      } else if (!pTxt.includes(pair[0]) || pHtml.includes("sgn-ft")) return false;
    }
    return true;
  };
}

/* 10. Settings' Account: the before-sign-in privacy; What this account gives (was: Team and seat), its first tile Etiuda Desk on this computer
   (was: Seat) with the ended state's two lines as its words and the dot, each working seat's value (the trial's, the team's and the own licence's
   in the copywriter's words; Studio's trial and the organisation's as before), Team as "{TEAM}, led by {LEAD}" (was: the team's name, and
   "Led by {LEAD}" under the label), and no "Held by this account". */
for (const lang of ["en", "pl"]) {
  CASES["account_" + lang] = (set = SET) => {
    const w = W[lang], d = DZ[lang];
    const eStr = dayOf(T_ENDED, lang), uStr = dayOf(T_UNTIL, lang), dStr = dayOf(T_DESK_END, lang), sStr = dayOf(T_STUDIO_END, lang), endsStr = dayOf(T_ENDS, lang);
    const beforeHtml = acctHtml(set, VIEWS.first, lang);
    const beforeTxt = textOf(beforeHtml);
    if (!beforeTxt.includes(w.privAcct) || w.gone.some(g => beforeTxt.includes(g))) return false;
    const tile = (h, key) => { const m = h.match(new RegExp('<div class="set-row" data-row="' + key + '">([\\s\\S]*?)<div class="set-ctl">([\\s\\S]*?)</div></div>')); return m ? { label: textOf(m[1]), ctl: textOf(m[2]), raw: m[1] } : null; };
    const a4Html = acctHtml(set, VIEWS.ended, lang);
    const a4 = tile(a4Html, "seat"), team4 = tile(a4Html, "team");
    if (!a4 || a4.label !== d.gives + " " + w.h4(eStr) + " " + w.l4(uStr) || a4.ctl !== "" || !a4.raw.includes("door-seat-dot")) return false;
    /* the team's own name stands in a span of its own, so the words read it with a space before the comma */
    if (!team4 || team4.ctl.replace(/ ,/g, ",") !== d.onTeam || !a4Html.includes("<h3>" + (lang === "pl" ? "Licencja tego konta" : "This account&#39;s licence") + "</h3>")) return false;
    if (w.gone.some(g => textOf(a4Html).includes(g))) return false;
    const variants = [
      [VIEWS.working("trial"), "", d.trial(dStr)],
      [VIEWS.working("trial", { askLead: true }), w.w6["trial-wait"](1, dStr)[1], d.trial(dStr)],
      [VIEWS.working("studio-trial"), w.w6["studio-trial"](dStr, sStr)[1], w.w6["studio-trial"](dStr, sStr)[0]],
      [VIEWS.working("own"), "", d.own(endsStr)],
      [VIEWS.working("team"), "", d.team(endsStr)],
      [VIEWS.working("org"), w.w6["org"](endsStr)[0] + " " + w.w6["org"](endsStr)[1], ""]
    ];
    for (const [v, hint, value] of variants) {
      const h = acctHtml(set, v, lang), g = tile(h, "seat");
      if (!g || g.label !== (d.gives + " " + hint).trim() || g.ctl !== value || h.includes("door-seat-dot") || w.gone.some(x => textOf(h).includes(x))) return false;
    }
    return true;
  };
}

/* What this account gives, Computers: the service's count beside the seat ("{N} of 3"), else the rule ("Up to three"); the first tile on a
   managed computer says who gave the licence, the card offers no other account there, and no Buying is drawn. */
for (const lang of ["en", "pl"]) {
  CASES["computers_" + lang] = (set = SET) => {
    const d = DZ[lang];
    const ctl = (h, key) => { const m = h.match(new RegExp('<div class="set-row"[^>]*? data-row="' + key + '"[^>]*>[\\s\\S]*?<div class="set-ctl">([\\s\\S]*?)</div></div>')); return m ? textOf(m[1]) : null; };
    /* The tile names the programme it counts, and its hover says what a fourth computer does. */
    const tile = h => { const m = h.match(/<div class="set-row"[^>]*? data-row="computers"[^>]*>[\s\S]*?<div class="set-label">([\s\S]*?)<\/div>/); const a = h.match(/<div class="set-row"[^>]*? data-row="computers"[^>]*? title="([^"]*)"/); return m ? [textOf(m[1]), a ? textOf(a[1]) : null] : null; };
    const counted = acctHtml(set, VIEWS.working("own", { computers: { held: 2, of: 3 } }), lang);
    const bare = acctHtml(set, VIEWS.working("own"), lang);
    const odd = acctHtml(set, VIEWS.working("own", { computers: { held: 4, of: 3 } }), lang);
    const mgd = acctHtml(set, VIEWS.working("org", { managed: { on: true, provider: "microsoft", personal: false, shared: true }, licenceManaged: true, offered: ["microsoft"] }), lang);
    const seat = mgd.match(/<div class="set-row" data-row="seat">([\s\S]*?)<div class="set-ctl">/);
    const named = [counted, bare, odd, mgd].every(h => { const t = tile(h); return !!t && t[0] === d.comps && t[1] === d.compsTip; });
    return named && ctl(counted, "computers") === d.count(2, 3) && ctl(bare, "computers") === d.upTo && ctl(odd, "computers") === d.upTo
      && !!seat && textOf(seat[1]).includes(d.managedGives) && ctl(mgd, "computers") === d.upTo
      && !mgd.includes('data-signin-act="another"') && mgd.includes('data-signin-act="out"') && !/data-e-open="buy"/.test(mgd)
      && counted.includes('data-signin-act="another"');
  };
}

function cssText(src) {
  return typeof src === "string" ? src : fs.readFileSync(TEMPLATE_PATH, "utf8");
}

/* 11. Template CSS: exact band, dot, the sentence over or in place of the buttons, and way-out measures. */
CASES.css = (src) => {
  const tpl = cssText(src);
  return /\.door-band\{[^}]*height:30px[^}]*padding:0 16px[^}]*#d98a1f 14%[^}]*#d98a1f 32%/.test(tpl)
    && /\.door-band-dot\{[^}]*width:8px;height:8px;[^}]*#d98a1f/.test(tpl)
    && /\.door-btn-dot\{[^}]*right:-2px;top:-2px;width:8px;height:8px;[^}]*#d98a1f;box-shadow:0 0 0 2px/.test(tpl)
    && /\.door-seat-dot\{[^}]*left:-14px;top:7px;width:8px;height:8px;[^}]*#d98a1f/.test(tpl)
    && /\.door-off\{margin:0 0 20px;max-width:460px;font:14px\/1\.5 var\(--sans\);color:var\(--dim\)\}/.test(tpl)
    && /\.door-out\{[^}]*margin-top:18px;padding-top:18px;border-top:1px solid var\(--line\)/.test(tpl);
};

/* State 4's panel: the way on and Buy on one row, Check now and Account settings on the next. */
CASES.panelRows = (pg = P) => {
  const split = (html) => {
    const on = String(html || "").match(/<div class="door-on-row">([\s\S]*?)<\/div>/);
    const rest = String(html || "").match(/<div class="sgn-acts">([\s\S]*?)<\/div>/);
    return { on: on && on[1], rest: rest && rest[1] };
  };
  const ask = split(panelHtml(pg, VIEWS.ended, "en"));
  const own = split(panelHtml(pg, Object.assign({}, VIEWS.ended, { holding: { on: "own", ends: T_ENDS } }), "en", { noTeam: true }));
  const work = panelHtml(pg, VIEWS.working("own"), "en");
  if (!ask.on || !ask.rest || !own.on || !own.rest) return false;
  /* A team's lead on the panel no longer changes the rows: there is no Ask press, so it reads as the one without a team. */
  const askOk = ask.on.includes('class="btn primary"') && ask.on.includes(">Check now<") && ask.on.includes(">Buy<")
    && ask.on.indexOf("Ask ") < 0 && ask.on.indexOf("Account settings") < 0
    && ask.rest.includes(">Account settings<") && ask.rest.indexOf("Check now") < 0
    && ask.rest.indexOf("btn primary") < 0 && ask.rest.indexOf(">Buy<") < 0;
  const ownOk = own.on.includes('class="btn primary"') && own.on.includes(">Check now<") && own.on.includes(">Buy<")
    && own.on.indexOf("Account settings") < 0
    && own.rest.includes(">Account settings<") && own.rest.indexOf("Check now") < 0 && own.rest.indexOf(">Buy<") < 0;
  return askOk && ownOk && work.indexOf("door-on-row") < 0 && work.includes('class="sgn-acts"')
    && cssText().includes(".door-on-row{display:flex;gap:8px;flex-wrap:nowrap;");
};

/* No lead's name: the five forms the words file already holds. A named lead keeps the named sentence. */
CASES.noName = (pg = P) => {
  const opt = { noTeam: true };
  const en2 = textOf(doorHtml(pg, VIEWS.waiting, "en", opt));
  const pl2 = textOf(doorHtml(pg, VIEWS.waiting, "pl", opt));
  const en3 = doorHtml(pg, VIEWS.trialOverOrg, "en", opt);
  const pl3 = doorHtml(pg, VIEWS.trialOverOrg, "pl", opt);
  const stoppedTeam = Object.assign({}, VIEWS.stopped("team"), { holding: { on: "team", ends: T_UNTIL } });
  const en5 = textOf(doorHtml(pg, stoppedTeam, "en", opt));
  const pl5 = textOf(doorHtml(pg, stoppedTeam, "pl", opt));
  const en6 = textOf(panelHtml(pg, VIEWS.working("trial", { askLead: true }), "en", opt));
  const pl6 = textOf(panelHtml(pg, VIEWS.working("trial", { askLead: true }), "pl", opt));
  const seat = Object.assign({}, VIEWS.working("team"), { holding: { on: "team", ends: T_ENDS } });
  const enTeam = textOf(panelHtml(pg, seat, "en", opt));
  const plTeam = textOf(panelHtml(pg, seat, "pl", opt));
  const ended = Object.assign({}, VIEWS.ended, { holding: { on: "team", ends: T_ENDS } });
  const en4 = panelHtml(pg, ended, "en", opt);
  const pl4 = panelHtml(pg, ended, "pl", opt);
  const ask = "Ask a team's lead\u2026";
  const askPl = "Popro\u015b lidera zespo\u0142u\u2026";
  return en2.includes("once the team leader accepts the request.") && en2.indexOf("accepts the request:") < 0
    && pl2.includes("po przyj\u0119ciu pro\u015bby przez lidera zespo\u0142u") && pl2.indexOf("lidera zespo\u0142u:") < 0
    && !textOf(en3).includes(ask) && en3.indexOf(">Ask <") < 0
    && !textOf(pl3).includes(askPl) && pl3.indexOf(">Popro\u015b: <") < 0
    && !textOf(en4).includes(ask) && !textOf(pl4).includes(askPl)
    && en5.includes("the seat on the team ended") && en5.indexOf("leads ended") < 0
    && pl5.includes("wygas\u0142o miejsce w zespole") && pl5.indexOf("kt\u00f3ry prowadzi") < 0
    && en6.includes("waits for the team leader.") && en6.indexOf("team leader:") < 0
    && pl6.includes("czeka na odpowied\u017a lidera zespo\u0142u") && pl6.indexOf("lidera zespo\u0142u:") < 0
    && enTeam.includes("A seat on a team; it renews by itself") && enTeam.indexOf("on the team") < 0
    && plTeam.includes("Miejsce w zespole; odnawia si\u0119 samo") && plTeam.indexOf("zespole:") < 0;
};

/* Door lines and the panel say a day alike, day and short month, and a date in another year keeps the year. */
CASES.doorDates = (pg = P) => {
  const en2 = textOf(doorHtml(pg, VIEWS.waiting, "en"));
  const pl2 = textOf(doorHtml(pg, VIEWS.waiting, "pl"));
  const en6 = textOf(panelHtml(pg, VIEWS.working("own"), "en"));
  const pl6 = textOf(panelHtml(pg, VIEWS.working("own"), "pl"));
  const band = bandInfo(pg, VIEWS.ended, "en");
  return en2.includes("1 Dec") && !en2.includes("1 December")
    && pl2.includes("1 gru") && !pl2.includes("1 grudnia")
    && en6.includes("17 Nov 2027") && !en6.includes("17 November")
    && pl6.includes("17 lis 2027")
    && !!band && band.text.includes("17 Nov") && band.text.includes("17 Dec")
    && band.text.indexOf("2026") < 0 && band.text.indexOf("2027") < 0;
};

/* The band keeps the sheet's 30px. A flex child otherwise shrinks to its text, which measured 18px. */
CASES.bandFixed = (src) => {
  const tpl = cssText(src);
  return tpl.includes(".door-band{display:flex;align-items:center;gap:8px;box-sizing:border-box;width:100%;flex:0 0 30px;min-height:30px;height:30px;");
};

/* The way on is filled accent, and stays filled when focused: the ring is the page's own outline, outside the press. */
CASES.wayOn = (src) => {
  const tpl = cssText(src);
  const i = tpl.indexOf(".door-acts .btn.primary:focus-visible,");
  if (i < 0) return false;
  const block = tpl.slice(i, i + 460);
  /* was: the block ended in '.sgn-panel[data-moment="ended"] .btn.primary:focus-visible{...}'; the ended moment's panel is the account bubble now, whose way on is the bubble's white button, so the block ends at the door's own hover */
  return block.includes(".door-acts .btn.primary:hover{background:var(--accent);color:#fff;border-color:var(--accent)}")
    && block.includes(".door-acts .btn.primary:hover")
    && block.indexOf("outline") < 0;
};

/* Licence line, one family (board 1011). The short form the Seat row carries as its value and the panel as its foot, for the
   cases the desk can tell: own trial (A), Studio's trial (B), own licence (C), a team's seat (D). The fifth, a team's seat
   with the person's own licence kept aside (E), is not in what the service sends, so the team's seat shows D. */
const SHORT = {
  en: { trial: d => `Trial · until ${d}`, studio: s => `Trial · until ${s}`, own: e => `Licence · paid until ${e}`, team: e => `Team's licence · until ${e}` },
  pl: { trial: d => `Okres próbny · do ${d}`, studio: s => `Okres próbny · do ${s}`, own: e => `Licencja · opłacona do ${e}`, team: e => `Licencja zespołu · do ${e}` }
};
for (const lang of ["en", "pl"]) {
  CASES["seatFamily_" + lang] = (pg = P) => {
    if (typeof pg.deskSeatShort !== "function") return false;
    const sh = SHORT[lang];
    const dStr = dayOf(T_DESK_END, lang), sStr = dayOf(T_STUDIO_END, lang), eStr = dayOf(T_ENDS, lang);
    const short = (v, opts) => {
      storage.lsSet("eUiLang", lang);
      hostOn(v, opts);
      try { return pg.deskSeatShort(pg.deskDoorState(pg.signinRead(v))); } finally { hostOff(); }
    };
    const keptAside = Object.assign({}, VIEWS.working("team"), { deskOnly: true, licenceManaged: true, cause: "own-licence" });
    return short(VIEWS.working("trial")) === sh.trial(dStr)
      && short(VIEWS.working("trial", { askLead: true })) === sh.trial(dStr)
      && short(VIEWS.working("studio-trial")) === sh.studio(sStr)
      && short(VIEWS.working("own")) === sh.own(eStr)
      && short(VIEWS.working("team")) === sh.team(eStr)
      && short(VIEWS.working("team"), { noTeam: true }) === sh.team(eStr)
      && short(keptAside) === sh.team(eStr)
      && short(VIEWS.working("org")) === ""
      && short(VIEWS.ended) === "" && short(VIEWS.waiting) === "" && short(VIEWS.trialOver) === "" && short(VIEWS.stopped("own")) === "";
  };
}
/* A person's own licence with no end date is named alone, in the panel's foot and on Account's tile: no "paid until" before nothing. */
CASES.noEnd = (set = SET, pg = P) => [["en", "Licence"], ["pl", "Licencja"]].every(([lang, word]) => {
  const v = Object.assign({}, VIEWS.working("own"), { holding: { on: "own", ends: 0 } });
  storage.lsSet("eUiLang", lang);
  hostOn(v);
  let foot;
  try { foot = pg.deskSeatShort(pg.deskDoorState(pg.signinRead(v))); } finally { hostOff(); }
  const tile = acctHtml(set, v, lang).match(/<div class="set-row" data-row="seat">[\s\S]*?<div class="set-ctl">([\s\S]*?)<\/div><\/div>/);
  return foot === word && !!tile && textOf(tile[1]) === word;
});
/* THE DAY A LICENCE IS PAID TO, sent beside its end: while it runs every form names that day alone and nothing names the end, on the day itself too;
   once it has passed the forms name no day and the one sentence names the end, on an account's own licence, a team's, an organisation's and a managed
   one's; past the end, and where no paid day was sent, nothing of it is said. */
const PAID = {
  en: { day: "3 Nov 2027", own: "Licence paid until 3 Nov 2027", team: "Team's licence, until 3 Nov 2027", org: "It renews by itself; the licence runs until 3 Nov 2027.", bare: ["Licence", "Team's licence"],
    over: d => `The paid time has ended. Without a renewal, Etiuda Desk works until ${d}.` },
  pl: { day: "3 lis 2027", own: "Licencja opłacona do 3 lis 2027", team: "Licencja zespołu, do 3 lis 2027", org: "Odnawia się samo; licencja obowiązuje do 3 lis 2027.", bare: ["Licencja", "Licencja zespołu"],
    over: d => `Opłacony czas minął. Bez odnowienia licencji Etiuda Desk działa do ${d}.` }
};
for (const lang of ["en", "pl"]) {
  CASES["paidDay_" + lang] = (set = SET, pg = P) => {
    const W = PAID[lang], end = dayOf(T_ENDS, lang);
    const seen = (on, now, extra) => {
      const w = VIEWS.working(on), v = Object.assign({}, w, { now, holding: Object.assign({}, w.holding, { paidDay: "2027-11-03" }) }, extra || {});
      /* The oracle's days carry the year of T_NOW's clock, so a day of the clock's own year is read without it. */
      const html = acctHtml(set, v, lang), row = (/<div class="set-row" data-row="seat">[\s\S]*?<div class="set-ctl">[\s\S]*?<\/div><\/div>/.exec(html) || [""])[0], panel = panelHtml(pg, v, lang);
      return { row: textOf(row), panel: textOf(panel), foot: footOf(panel) };
    };
    const short = s => s.split(" 2027").join(""), last = new Date(2027, 10, 3, 23, 59).getTime(), next = new Date(2027, 10, 4, 0, 0).getTime();
    const runs = ["own", "team"].every(on => { const a = seen(on, T_NOW), b = seen(on, last);
      return a.row.includes(W[on]) && b.row.includes(short(W[on])) && a.foot.endsWith(W.day) && ![a.row, a.panel].some(x => x.includes(end)) && ![b.row, b.panel].some(x => x.includes(short(end))); });
    const org = seen("org", T_NOW), said = W.over(short(end));
    const over = ["own", "team", "org"].every((on, i) => { const g = seen(on, next); return g.row.includes(said) && g.panel.includes(said) && !g.row.includes(short(W.day)) && !g.panel.includes(short(W.day)) && (i > 1 || g.foot === W.bare[i]); });
    const managed = seen("org", next, { licenceManaged: true }), past = seen("own", T_ENDS), head = said.split(". ")[0];
    return runs && org.panel.includes(W.org) && over && managed.row.includes(said) && !past.row.includes(head) && !past.panel.includes(head);
  };
}
/* The person's one trial, taken on by Studio, told with or without its end: the short form takes the seat's end, and the line says no day. */
for (const lang of ["en", "pl"]) {
  CASES["studioNoDeskEnd_" + lang] = (pg = P) => {
    const sStr = dayOf(T_STUDIO_END, lang);
    const v = VIEWS.working("studio-trial");
    const noTrials = Object.assign({}, v, { trials: null });
    const html = panelHtml(pg, v, lang), txt = textOf(html);
    const plainHtml = panelHtml(pg, noTrials, lang), plain = textOf(plainHtml);
    const line = lang === "pl" ? `Jeden okres próbny tego konta obejmuje zarówno Etiudę Desk, jak i Etiudę Studio.` : `This account's one trial covers both Etiuda Desk and Etiuda Studio.`;
    return footOf(html) === SHORT[lang].studio(sStr) && txt.includes(line)
      && txt.indexOf("ended on") < 0 && txt.indexOf("skończyły") < 0
      && plain.includes(line) && footOf(plainHtml) === SHORT[lang].studio(sStr);
  };
}
/* The count is read as the shell hands it, and nothing that cannot be a count of the account's computers is kept. */
CASES.readComputers = (pg = P) => {
  const r = c => pg.signinRead(Object.assign({}, VIEWS.working("own"), { computers: c })).computers;
  const ok = r({ held: 2, of: 3 });
  return !!ok && ok.held === 2 && ok.of === 3 && r({ held: 4, of: 3 }) === null && r({ held: -1, of: 3 }) === null && r({ held: 1, of: 0 }) === null
    && r({ held: 1.5, of: 3 }) === null && r("2 of 3") === null && r(undefined) === null
    && pg.signinRead(Object.assign({}, VIEWS.first, { computers: { held: 1, of: 3 } })).computers === null;
};

/* THE LEG THAT MATTERS (the handoff's tests): in every refusal, not-reached and wrong-clock moment the providers' buttons stand under the
   sentence, present and enabled, both of them, or the one a managed computer is pinned to, or none where policy offers none; and no
   connection draws no buttons. Each sentence is the copywriter's, the general refusal naming the provider pressed. */
for (const lang of ["en", "pl"]) {
  CASES["failMoments_" + lang] = (pg = P) => {
    const d = DZ[lang], mgd = { on: true, provider: "microsoft", personal: false };
    const at = (said, extra) => doorHtml(pg, Object.assign({}, VIEWS.first, { said }, extra || {}), lang);
    const both = ["microsoft", "google"];
    /* Moved: "desks" removed (newest sign-in wins; a fourth computer is no longer refused). */
    const fails = ["stale", "unreached", "signin-unreached", "signin-timeout", "signin-browser", "token", "signin", "signin-refused", "signin-state", "signin-none", "no-role", "signin-notallowed", "signin-notassigned", "signin-tenant"];
    for (const r of fails) {
      const h = at(r);
      if (!provsOn(h, both) || !h.includes('class="door-off"') || h.indexOf("door-off") > h.indexOf("sgn-provs") || !leftFirstOk(h, lang, false)) return false;
      const m = at(r, { offered: ["microsoft"], managed: mgd });
      if (!provsOn(m, ["microsoft"]) || !leftFirstOk(m, lang, true)) return false;
      if (provsOn(at(r, { offered: [], managed: mgd }), ["microsoft"]) || at(r, { offered: [], managed: mgd }).includes("sgn-p ")) return false;
    }
    if (!textOf(at("stale")).includes(d.clock) || !textOf(at("signin-unreached")).includes(d.unreached) || !textOf(at("no-role")).includes(d.noRole)
      || !textOf(at("signin-notassigned", { offered: ["microsoft"], managed: mgd })).includes(d.noRole)) return false;
    /* The press names the provider; the host here answers nothing, so the press changes nothing else. */
    hostOn(VIEWS.first); try { pg.signinStart("microsoft"); } finally { hostOff(); }
    const general = textOf(at("signin-refused"));
    const offline = doorHtml(pg, VIEWS.firstOffline, lang);
    return general.includes(d.refused) && offline.indexOf("sgn-p ") < 0 && offline.includes('class="door-off"');
  };
}

/* A managed computer before anyone signs in: its own line, rule and four points, the one pinned button, and no promise of a trial; a role but the
   licence full is a later run whose one line is the copywriter's, Check now beside who signed in, nothing to buy, try or switch. */
for (const lang of ["en", "pl"]) {
  CASES["managedDoor_" + lang] = (pg = P) => {
    const d = DZ[lang], mgd = { on: true, provider: "microsoft", personal: false };
    const first = doorHtml(pg, Object.assign({}, VIEWS.first, { offered: ["microsoft"], managed: mgd }), lang);
    const trialWord = lang === "pl" ? "czternastodniowy" : "fourteen-day";
    const full = doorHtml(pg, { offered: ["microsoft"], signedIn: "microsoft", code: CODE, works: false, refused: "waiting", managed: mgd, licenceManaged: true }, lang, { noTeam: true });
    return leftFirstOk(first, lang, true) && provsOn(first, ["microsoft"]) && !textOf(first).includes(trialWord) && !textOf(first).includes(d.cap)
      && textOf(full).includes(d.full) && new RegExp(`class="btn primary"[^>]*>${W[lang].check}<`).test(full)
      && !/data-e-open="buy"/.test(full) && !full.includes('data-signin-act="another"') && !full.includes("data-door-save") && !full.includes("door-nobuy");
  };
}

/* The door's frame: both columns anchored from the top, the one line in ink, and no catalog named in the title bar while the door stands. */
CASES.doorFrame = (src) => {
  const tpl = cssText(src);
  return tpl.includes("#firstSignin .fs-left{padding-top:calc(60px + max(24px,50vh - 250px))} /* plant:door-anchor */")
    && tpl.includes("#firstSignin .fs-right{padding-top:calc(60px + max(96px,50vh - 178px))}")
    && tpl.includes("#firstSignin .fs-lede{color:var(--ink)} /* plant:door-lede-ink */")
    && tpl.includes("body.e-first-signin #catNow{visibility:hidden} /* plant:door-no-catalog */")
    && tpl.includes(".dz-full[hidden]{display:none}");
};

/* Nothing of the family where no case holds: the ended, waiting and trial-over panels carry no short-form foot, and the organisation's seat keeps its heading with an empty value. */
CASES.noFamilyElsewhere = (pg = P) => {
  for (const lang of ["en", "pl"]) {
    for (const v of [VIEWS.ended, VIEWS.waiting, VIEWS.trialOver, VIEWS.working("org")]) {
      if (panelHtml(pg, v, lang).includes("sgn-ft")) return false;
    }
    const org = acctHtml(SET, VIEWS.working("org"), lang);
    if (!/<div class="set-row" data-row="seat">[\s\S]*?<div class="set-ctl"><\/div><\/div>/.test(org) || org.includes('sgn-val">' + SHORT[lang].team(dayOf(T_ENDS, lang)))) return false;
  }
  return true;
};

/* No press the desk cannot answer (class B, 22 November 2026). The service's ask route is not what a lead's Roster reads under
   Asking to join, and the desk holds the leads' names, not the pseudonyms the route names them by, so the door draws no "Ask {LEAD}"
   and no "Ask a team's lead…" in any state, door or panel, in either language. Every state is swept: a button that does
   nothing is the fault, wherever it stands. */
const ASK_VIEWS = () => [VIEWS.none, VIEWS.first, VIEWS.waiting, VIEWS.trialOverOrg, VIEWS.trialOver, VIEWS.ended,
  Object.assign({}, VIEWS.ended, { holding: { on: "org", ends: T_ENDS } }),
  ...["trial", "studio-trial", "own", "team", "org"].map(on => VIEWS.stopped(on)),
  ...["trial", "studio-trial", "own", "team", "org"].map(on => VIEWS.working(on))];
const askPressIn = (html) => /data-signin-act="ask"/.test(html) || /Ask a team's lead|Ask Jan Kowalski|Poproś lidera zespołu|Poproś: Jan Kowalski/.test(textOf(html).replace(/&hellip;/g, "…"));
CASES.noAskDoor = (pg = P) => {
  for (const lang of ["en", "pl"]) for (const noTeam of [false, true]) for (const v of ASK_VIEWS()) {
    if (askPressIn(doorHtml(pg, v, lang, { noTeam }))) return false;
  }
  const en = doorHtml(pg, VIEWS.trialOverOrg, "en");
  return new RegExp(`class="btn primary"[^>]*>${DZ.en.buy}<`).test(en) && textOf(en).includes(W.en.check); /* was: W.en.buy, "Buy"; the door says "Buy a licence" */
};
CASES.noAskPanel = (pg = P) => {
  for (const lang of ["en", "pl"]) for (const noTeam of [false, true]) for (const v of ASK_VIEWS()) {
    if (askPressIn(panelHtml(pg, v, lang, { noTeam }))) return false;
  }
  const en = panelHtml(pg, VIEWS.ended, "en");
  return new RegExp(`class="btn primary"[^>]*>${W.en.check}<`).test(en) && textOf(en).includes(W.en.buy) && textOf(en).includes(W.en.acctSet);
};

/* Buy follows the order page. Where none is set (tonight every build) the door and the ended panel draw no
   Buy, in any state and either language, and the copywriter's one sentence stands in its place where the person has no seat (the door's
   states and the ended panel); where one is set Buy draws as before and the sentence is not there. */
/* Board 1017 moved this: it once said an invitation from the lead brings the seat and Check now looks again. */
const NOBUY = { en: "A team leader's invitation gives a seat and appears here.",
  pl: "Miejsce w licencji daje zaproszenie od lidera zespołu, które pojawi się tutaj." };
const buyIn = (html) => /data-e-open="buy"/.test(html) || />(Buy|Kup)</.test(html);
const buyHolds = (pg, render, later) => {
  for (const lang of ["en", "pl"]) for (const noTeam of [false, true]) for (const v of ASK_VIEWS()) {
    const withPage = render(pg, v, lang, { noTeam }), without = render(pg, v, lang, { noTeam, noOrder: true });
    const isLater = later(withPage);
    if (buyIn(without) || textOf(withPage).includes(NOBUY[lang])) return false;
    if (textOf(without).includes(NOBUY[lang]) !== isLater) return false;
    if (isLater && !buyIn(withPage)) return false;
  }
  return true;
};
CASES.noBuyDoor = (pg = P) => buyHolds(pg, doorHtml, (h) => h.includes("door-text"));
CASES.noBuyPanel = (pg = P) => buyHolds(pg, panelHtml, (h) => h.includes("door-on-row"));

/* A desk that could not check the sign-in says since when, and offers to sign in again or check now: never ended, never a purchase. */
const UNCHECKED = { en: ["The sign-in has not been checked since ", "Connect to the internet, or sign in again.", "Sign in again", "Check now"],
  pl: ["nie można było sprawdzić logowania.", "Potrzebne jest połączenie z internetem albo ponowne zalogowanie.", "Zaloguj się ponownie", "Sprawdź teraz"] };
CASES.unchecked = (pg = P) => {
  for (const lang of ["en", "pl"]) for (const on of ["own", "team", "org"]) {
    const w = UNCHECKED[lang], v = VIEWS.unchecked(on), html = doorHtml(pg, v, lang), txt = textOf(html);
    const since = lang === "en" ? w[0] + dayOf(T_NOW, lang) + "." : "Od " + dayOf(T_NOW, lang) + " " + w[0];
    if (!txt.includes(since) || !txt.includes(w[1])) return false;
    if (!new RegExp('class="btn primary" data-signin-act="another">' + w[2] + "<").test(html)) return false;
    if (!new RegExp('class="btn" data-signin-act="check">' + w[3] + "<").test(html)) return false;
    if (/data-e-open="buy"|wygas|ended|stopped on|zatrzyma|door-nobuy/.test(html) || !html.includes("data-door-save")) return false;
    /* What the service itself refused, and a licence that did end, are said as before. */
    for (const other of [{ ended: T_ENDED }, { holding: { on, ends: T_UNTIL } }, { refused: "removed" }, { seat: "none" }]) {
      if (textOf(doorHtml(pg, VIEWS.unchecked(on, other), lang)).includes(w[1])) return false;
    }
  }
  return true;
};

/* A seat refused with no request sent waits on nobody, and no sentence is drawn around a date that is not there. */
const UNASKED = { en: { full: "Signed in. No seat is free on the organisation's licence. Access begins automatically when one is free.", none: "No Etiuda licence has a seat for this account.", bad: /request to join|Trial ended|stopped on|stopped:? \./ },
  pl: { full: "Zalogowano. Licencja organizacji nie ma wolnego miejsca. Dostęp włączy się automatycznie, gdy miejsce się zwolni.", none: "Żadna licencja Etiudy nie ma miejsca dla tego konta.", bad: /o dołączenie|zakończył się|zatrzymała się/ } };
CASES.undated = (pg = P) => {
  const base = { offered: ["microsoft", "google"], signedIn: "microsoft", code: CODE, works: false, now: T_NOW };
  for (const lang of ["en", "pl"]) {
    const w = UNASKED[lang], text = v => textOf(doorHtml(pg, Object.assign({}, base, v), lang));
    for (const refused of ["waiting", "full"]) {
      const t = text({ refused });
      if (!t.includes(w.full) || w.bad.test(t)) return false;
    }
    const none = text({ refused: "" });
    if (!none.includes(w.none) || w.bad.test(none)) return false;
    /* A request with no trial behind it is said without the trial, and a stop with no date without one. */
    const asked = text({ askLead: true }), team = text({ holding: { on: "team", ends: T_ENDS, lead: LEAD } });
    if (/Trial ended|zakończył się/.test(asked) || !team.includes(LEAD) || /stopped on|zatrzymała się :|\bon :/.test(team)) return false;
  }
  return true;
};

/* A door to a team the desk knows says the team and its leader; only a team it never knew is told by its relay and its lead's print. */
CASES.doorNamed = (pg = P) => {
  const PRINT = "0123456789abcdef", door = over => Object.assign({ n: 0, host: "relay.example.test", print: PRINT }, over);
  const view = d => ({ offered: ["microsoft"], signedIn: "microsoft", code: CODE, seat: "held", reached: true, keeps: true, doors: [d] });
  const want = { en: "Front desk, led by " + LEAD, pl: "Front desk, prowadzi " + LEAD };
  for (const lang of ["en", "pl"]) {
    const known = panelHtml(pg, view(door({ name: "Front desk", leadName: LEAD })), lang, { noTeam: true }), txt = textOf(known).replace(/\s+,/g, ",").replace(/\s+/g, " ");
    if (!txt.includes(want[lang]) || known.includes(PRINT) || known.includes("relay.example.test")) return false;
    const unnamed = panelHtml(pg, view(door({ leadName: LEAD })), lang, { noTeam: true });
    if (!textOf(unnamed).includes(LEAD) || unnamed.includes(PRINT)) return false;
    const never = panelHtml(pg, view(door({})), lang, { noTeam: true });
    if (!never.includes(PRINT) || !never.includes("relay.example.test")) return false;
  }
  return true;
};

/* Run all checks. */
/* Where the view says `ask` no check renews the sign-in: the door says so and offers the sign-in, filled, in place of Check now. A seat
   replaced says its own. */
CASES.askDoor = (pg = P) => [["en", "This computer could not renew its sign-in by itself. Signing in again renews it.", "Sign in again"],
  ["pl", "Ten komputer nie zdołał sam odnowić logowania. Ponowne zalogowanie je odnowi.", "Zaloguj się ponownie"]].every(([lang, line, again]) => {
  const managed = { offered: ["microsoft"], signedIn: "microsoft", code: CODE, works: false, refused: "waiting", managed: { on: true, provider: "microsoft" }, licenceManaged: true };
  const stood = [VIEWS.waiting, VIEWS.trialOver, VIEWS.trialOverOrg, VIEWS.stopped("own"), VIEWS.unchecked("own"), managed].every(base => {
    const html = doorHtml(pg, Object.assign({}, base, { ask: true }), lang, { noTeam: true });
    return textOf(html).includes(line) && html.includes('class="btn primary" data-signin-act="another">' + again + "<")
      && (html.match(/data-signin-act="another"/g) || []).length === 1 && (html.match(/btn primary/g) || []).length === 1
      && !html.includes('data-signin-act="check"') && !html.includes("door-nobuy");
  });
  const replaced = { offered: ["microsoft"], signedIn: "microsoft", code: CODE, works: false, seat: "none", refused: "replaced", now: T_NOW };
  return stood && !textOf(doorHtml(pg, Object.assign({}, replaced, { ask: true }), lang)).includes(line);
});
const RUN_LIST = [
  ["dd1", "seam", "deskDoorState(view) returns the closed state set and all word facts"],
  ["dd2", "state1_en", "State 1 (EN): the heading, the one line, the rule and the press with its five points, the providers and the account-kinds line, sentence (d) under the buttons, removed words absent (was: row 1 heading/line, steps, foot, short privacy, sentence (d), removed words absent)"],
  ["dd3", "state1_pl", "State 1 (PL): the heading, the one line, the rule and the press with its five points, the providers and the account-kinds line, sentence (d) under the buttons, removed words absent (was: row 1 heading/line, steps, foot, short privacy, sentence (d), removed words absent)"],
  ["dd4", "state1o_en", "State 1o (EN): dashed offline box with row 1o text in place of providers, the first sign-in's left column (was: and row 1's heading and line)"],
  ["dd5", "state1o_pl", "State 1o (PL): dashed offline box with row 1o text in place of providers, the first sign-in's left column (was: and row 1's heading and line)"],
  ["dd6", "sentencesBC", "Sentences (b) and (c) (EN & PL): left heading and line, no steps/foot, empty right side"],
  ["dd7", "state2_en", "State 2 (EN): the waiting heading and line as the one line under Sign in to Etiuda Desk, Check now filled, Buy a licence plain, quiet text presses, no way out (was: waiting heading/line, Check now filled, Buy plain, quiet text presses, no way out)"],
  ["dd8", "state2_pl", "State 2 (PL): the waiting heading and line as the one line under Sign in to Etiuda Desk, Check now filled, Buy a licence plain, quiet text presses, no way out (was: waiting heading/line, Check now filled, Buy plain, quiet text presses, no way out)"],
  ["dd9", "state3_en", "State 3 (EN): trial over (org) as the one line, Buy a licence filled and Check now beside it, no Ask press, quiet presses, way out (a) (was: Buy filled and no Ask press, quiet presses, way out (a))"],
  ["dd10", "state3_pl", "State 3 (PL): trial over (org) as the one line, Buy a licence filled and Check now beside it, no Ask press, quiet presses, way out (a) (was: Buy filled and no Ask press, quiet presses, way out (a))"],
  ["dd11", "state3b_en", "State 3b (EN): trial over (no org) as the one line, Buy a licence filled and Check now beside it, quiet presses, way out (a) (was: Buy filled, quiet presses, way out (a))"],
  ["dd12", "state3b_pl", "State 3b (PL): trial over (no org) as the one line, Buy a licence filled and Check now beside it, quiet presses, way out (a) (was: Buy filled, quiet presses, way out (a))"],
  ["dd13", "state5_en", "State 5 (EN): stopped in the copywriter's one line, an own licence's end said as such, all five {WHY} values, Buy a licence filled, way out (a) (was: stopped with all five {WHY} values, filled press, way out (a))"],
  ["dd14", "state5_pl", "State 5 (PL): stopped in the copywriter's one line, an own licence's end said as such, all five {WHY} values, Buy a licence filled, way out (a) (was: stopped with all five {WHY} values, filled press, way out (a))"],
  ["dd15", "state4_en", "State 4 (EN): no door, band text, dot tooltip, panel heading/line and presses"],
  ["dd16", "state4_pl", "State 4 (PL): no door, band text, dot tooltip, panel heading/line and presses"],
  ["dd17", "state6_en", "State 6 (EN): no band/dot, panel two lines for all six seat variants"],
  ["dd18", "state6_pl", "State 6 (PL): no band/dot, panel two lines for all six seat variants"],
  ["dd19", "account_en", "Settings Account (EN): full before-signin privacy, What this account gives, its Etiuda Desk on this computer tile with state 4's lines and dot and each state 6 seat's value, Team as {TEAM}, led by {LEAD}, no Held by this account (was: state 4 Seat row + dot, state 6 Seat rows)"],
  ["dd20", "account_pl", "Settings Account (PL): full before-signin privacy, What this account gives, its Etiuda Desk on this computer tile with state 4's lines and dot and each state 6 seat's value, Team as {TEAM}, led by {LEAD}, no Held by this account (was: state 4 Seat row + dot, state 6 Seat rows)"],
  ["dd70", "computers_en", "Account (EN): Computers reads the service's count as {N} of 3, the rule where it names none or a count that cannot be; on a managed computer the first tile says who gave the licence, no other account and no Buying"],
  ["dd71", "computers_pl", "Account (PL): Computers reads the service's count as {N} z 3, the rule where it names none or a count that cannot be; on a managed computer the first tile says who gave the licence, no other account and no Buying"],
  ["dd72", "failMoments_en", "door (EN), the leg that matters: every refusal, not-reached and wrong-clock moment draws its sentence above both providers' buttons, present and enabled, the one pinned button on a managed computer and none where policy offers none; no connection draws none; the general refusal names the provider pressed"],
  ["dd73", "failMoments_pl", "door (PL), the leg that matters: every refusal, not-reached and wrong-clock moment draws its sentence above both providers' buttons, present and enabled, the one pinned button on a managed computer and none where policy offers none; no connection draws none; the general refusal names the provider pressed"],
  ["dd74", "managedDoor_en", "door (EN), a managed computer: its line, rule and four points, the pinned button alone, no trial promised; the licence full said in the copywriter's line with Check now and nothing to buy, try or switch"],
  ["dd75", "managedDoor_pl", "door (PL), a managed computer: its line, rule and four points, the pinned button alone, no trial promised; the licence full said in the copywriter's line with Check now and nothing to buy, try or switch"],
  ["dd77", "readComputers", "the page keeps the service's count of the account's computers only as whole numbers, held at most of, and only while signed in"],
  ["dd76", "doorFrame", "the door's columns anchored from the top, the one line in ink, and no catalog in the title bar while the door stands"],
  ["dd21", "css", "template.html holds exact band, dot, the one sentence and way-out CSS measures"],
  ["dd27", "wayOn", "the way on is filled var(--accent) with white text and an accent border, and the fill is restated on hover and focus"],
  ["dd28", "bandFixed", "the band is flex 0 0 30px with a 30px minimum, so it cannot shrink to its text"],
  ["dd29", "doorDates", "door lines use the short month, and a date in another year keeps the year"],
  ["dd30", "noName", "an unknown lead uses the words file's no-name forms, in English and Polish, and draws no blank"],
  ["dd31", "panelRows", "state 4 puts the way on and Buy on one row, then Check now and Account settings on the next"],
  ["dd33", "seamShape", "B-3a1 seam: same keys and types; waiting and both trial-over states come before stopped where their fields hold, on the stoppedAt the shell sends; stopped is !works with stoppedAt > 0 where those fields do not; trials-ended, busy and refusal map cleanly"],
  ["dd35", "seatFamily_en", "licence line (EN): the short form for an own trial, Studio's trial, an own licence and a team's seat; a team's seat with a kept licence is told as the team's, as the service sends nothing more; none elsewhere"],
  ["dd36", "seatFamily_pl", "licence line (PL): the short form for an own trial, Studio's trial, an own licence and a team's seat; a team's seat with a kept licence is told as the team's, as the service sends nothing more; none elsewhere"],
  ["dd37", "studioNoDeskEnd_en", "licence line (EN): the one trial taken on by Studio, told with or without its end, draws the seat's end and no day in its line"],
  ["dd38", "studioNoDeskEnd_pl", "licence line (PL): the one trial taken on by Studio, told with or without its end, draws the seat's end and no day in its line"],
  ["dd42", "askedDoor", "door (EN & PL): a person held at the door whose sign-in carried open join requests sees whom each waits on, one lead as the team's lead is told, several in one line with the plural heading, none as before"],
  ["dd60", "noAskDoor", "door (EN & PL), every state: no Ask press that nothing answers, Buy a licence filled where Ask stood (an order page set) (was: Buy filled)"],
  ["dd61", "noAskPanel", "panel (EN & PL), every state: no Ask press that nothing answers, Check now filled and Buy beside it on the ended panel (an order page set)"],
  ["dd62", "noBuyDoor", "door (EN & PL), every state: no Buy where no order page is set, the copywriter's sentence in its place where there is no seat, Buy as before where one is set"],
  ["dd63", "noBuyPanel", "panel (EN & PL), every state: no Buy where no order page is set, the copywriter's sentence on the ended panel, Buy as before where one is set"],
  ["dd41", "noFamilyElsewhere", "licence line: the ended, waiting, trial-over and organisation panels carry no short-form foot, and the organisation's Seat row keeps an empty value"],
  ["dd78", "trialFullDoor", "door and panel (EN & PL): the refusal trial-full is the waiting state with the designer's sentence in place of the request to join, deskDoorState marks it, and a refusal this build does not know is told as before"],
  ["dd79", "trialFullAccount", "Account (EN & PL): the Etiuda Desk on this computer tile says the designer's sentence for trial-full, the wait's own words for waiting, and nothing new for an unknown refusal"],
  ["dd80", "unchecked", "door (EN & PL): a certificate that ran out while the seat's own end is later says since when the sign-in was not checked, with Sign in again and Check now, never ended and never a purchase"],
  ["dd81", "undated", "door (EN & PL): a seat refused with no request sent is said as no free seat, a company with no running licence as no seat for the account, and no sentence stands around a trial or a stop that has no date"],
  ["dd82", "doorNamed", "panel (EN & PL): a door to a team the desk knows says its name and its leader, with no host and no print; a team it never knew keeps both"],
  ["dd83", "noEnd", "licence line (EN & PL): an own licence with no end date is named alone, in the panel's foot and on Account's tile"],
  ["dd85", "paidDay_en", "a licence's paid day (EN): named alone while it runs, the end in the one sentence once it has passed, on the panel and Account's tile"],
  ["dd86", "paidDay_pl", "a licence's paid day (PL): named alone while it runs, the end in the one sentence once it has passed, on the panel and Account's tile"],
  ["dd84", "askDoor", "door (EN & PL): where the view asks for the person's sign-in again the door says so and offers Sign in again, filled, with no Check now; a seat replaced keeps its own words"],
  ["dd34", "doorNotNoneWhenDue", "review 51 B2: deskDoorState never answers none while signed in and due (waiting, full, no licence, team seat marked by another key), and paintFirstSignin never draws the retired fallback (its old left column and Signing in; was: the Sign in to Etiuda heading, which every door now carries)"],
];

/* Verify CHECKS matches the 21 named entries (plus 5 extra state-1..6 parity checks? Keep CHECKS exact). */
for (const [id, name, desc] of RUN_LIST) {
  let ok = false;
  try { ok = !!CASES[name](); } catch (e) { ok = false; }
  check(ok, id + " " + desc);
}
/* Five additional cross-checks to confirm no state leaks wrong controls or words. */
check((() => { try { return doorHtml(P, VIEWS.trialOver, "en").includes("data-door-save") && doorHtml(P, VIEWS.first, "en").includes("sgn-provs") && !doorHtml(P, VIEWS.waiting, "en").includes("data-door-save") && !doorHtml(P, VIEWS.first, "en").includes("data-door-save"); } catch { return false; } })(),
  "dd22 way-out button appears only on states 3, 3b and 5");
check((() => { try { return doorHtml(P, VIEWS.trialOver, "en").includes('data-door-save') && !doorHtml(P, Object.assign({}, VIEWS.trialOver, { others: true }), "en").includes("data-door-save"); } catch { return false; } })(),
  "dd23 way-out Save button stands on an ended trial's door, and not where another account's work is still in place");
check((() => { try { return !fs.readFileSync(SIGNIN_PATH, "utf8").includes("The team's lead sees no name or address") && !fs.readFileSync(SETTINGS_PATH, "utf8").includes("Held by this account"); } catch { return false; } })(),
  "dd24 retired untrue privacy sentence and Held by this account absent from signin.js and settings.js");
check((() => { try { const s = fs.readFileSync(SIGNIN_PATH, "utf8"); return (s.match(/B-3a feeds this/g) || []).length >= 2; } catch { return false; } })(),
  "dd25 deskDoorState marks closest-field fallbacks with B-3a feeds this");
check((() => {
  const was = hooks.saveOwnWork;
  try {
    const act = (/data-door-save data-signin-act="([^"]*)"/.exec(doorHtml(P, VIEWS.trialOver, "en")) || [])[1];
    let saved = 0, click = null;
    hooks.saveOwnWork = () => { saved++; };
    P.signinClicks({ addEventListener: (k, fn) => { click = fn; } });
    const b = { dataset: { signinAct: act }, hasAttribute: () => false };
    click({ target: { closest: q => (q === "button" ? b : null) } });
    return act === "save-own" && saved === 1;
  } catch { return false; } finally { hooks.saveOwnWork = was; }
})(), "dd26 a press on Save your own work as files saves the person's own work");

/* ---- Plants: swapping each tagged line in memory turns its check red. ---- */
async function plantedMod(filePath, swap) {
  const src = fs.readFileSync(filePath, "utf8");
  if (src.split(swap[0]).length !== 2) throw new Error("plant anchor not unique in " + path.basename(filePath) + ": " + swap[0]);
  const modSrc = src.replace(swap[0], swap[1]).replace(/from "\.\//g, 'from "' + MOD_DIR);
  return import("data:text/javascript;base64," + Buffer.from(modSrc, "utf8").toString("base64"));
}

async function plant(id, filePath, swap, caseName, extraArg) {
  let red = false, why = "";
  try {
    const mod = await plantedMod(filePath, swap);
    red = !(await CASES[caseName](mod, extraArg));
  } catch (e) { why = e.message; }
  check(red, id + " plant " + swap[0].trim().slice(0, 56) + " turns " + caseName + " red" + (why ? " (" + why + ")" : ""));
}

function plantText(id, filePath, swap, caseName) {
  let red = false, why = "";
  try {
    const src = fs.readFileSync(filePath, "utf8");
    if (src.split(swap[0]).length !== 2) throw new Error("plant anchor not unique");
    red = !CASES[caseName](src.replace(swap[0], swap[1]));
  } catch (e) { why = e.message; }
  check(red, id + " plant " + swap[0].trim().slice(0, 56) + " turns " + caseName + " red" + (why ? " (" + why + ")" : ""));
}

if (!PLANTS_OFF) {
  await plant("ddp1", SIGNIN_PATH,
    ["if(works && v.ended>0) state=\"ended\"; /* plant:door-state-ended */", "if(false) state=\"ended\";"],
    "seam");
  await plant("ddp2", SIGNIN_PATH,
    ["else if(!works && v.signedIn) state=\"stopped\"; /* plant:door-state-stopped */", "else if(false) state=\"stopped\";"],
    "seam");
  await plant("ddp3", SIGNIN_PATH,
    ["else if(!works && v.signedIn && waitingOnLead && (trialOver || (!seatOn && !(v.stoppedAt>0)))) state=\"waiting\"; /* plant:door-state-waiting */", "else if(false) state=\"waiting\";"],
    "seam");
  await plant("ddp4", SIGNIN_PATH,
    ["else if(!works && !v.signedIn && !v.busy && FAIL_FIRST.indexOf(v.said)<0 && v.offered.length && v.registered && !v.online && !signinWaiting(v) && !signinStranded(v)) state=\"first-offline\"; /* plant:door-first-offline */", "else if(false) state=\"first-offline\";"],
    "seam"); /* was: on state1o_en; the door draws the offline box from the network's absence too, so the state is held where it is read */
  await plant("ddp20", SIGNIN_PATH,
    ["const trialOver=seatOn===\"trial\" || (!seatOn && trialEnd>0); /* plant:door-trial-over */", "const trialOver=seatOn===\"trial\";"],
    "seamShape");
  await plant("ddp66", SIGNIN_PATH,
    ["const trialEnd=deskEnd||studioEnd; /* plant:door-one-trial */", "const trialEnd=deskEnd;"],
    "seamShape");
  await plant("ddp21", SIGNIN_PATH,
    ["else if(!works && v.signedIn && waitingOnLead && (trialOver || (!seatOn && !(v.stoppedAt>0)))) state=\"waiting\"; /* plant:door-state-waiting */\n  else if(!works && v.signedIn && trialOpen && orgLicence) state=\"trial-over-org\";\n  else if(!works && v.signedIn && trialOpen) state=\"trial-over\";\n  else if(!works && v.signedIn) state=\"stopped\"; /* plant:door-state-stopped */",
     "else if(!works && v.signedIn) state=\"stopped\"; /* plant:door-state-stopped */\n  else if(!works && v.signedIn && waitingOnLead && (trialOver || (!seatOn && !(v.stoppedAt>0)))) state=\"waiting\"; /* plant:door-state-waiting */\n  else if(!works && v.signedIn && trialOpen && orgLicence) state=\"trial-over-org\";\n  else if(!works && v.signedIn && trialOpen) state=\"trial-over\";"],
    "seamShape");
  await plant("ddp23", SIGNIN_PATH,
    ["const waitingOnLead=!!(v.askLead || signinNoSeat(v) || v.joinWait); /* B-3a feeds this */ /* plant:door-waiting-noseat */", "const waitingOnLead=!!(v.askLead || v.joinWait); /* B-3a feeds this */"],
    "doorNotNoneWhenDue");
  await plant("ddp24", SIGNIN_PATH,
    ["else if(!works && v.signedIn && waitingOnLead && (trialOver || (!seatOn && !(v.stoppedAt>0)))) state=\"waiting\"; /* plant:door-state-waiting */", "else if(!works && v.signedIn && waitingOnLead && trialOver) state=\"waiting\";"],
    "doorNotNoneWhenDue");
  await plant("ddp25", SIGNIN_PATH,
    ["else if(!works && v.signedIn) state=\"stopped\"; /* plant:door-state-stopped */", "else if(!works && v.signedIn && v.stoppedAt>0) state=\"stopped\";"],
    "doorNotNoneWhenDue");
  await plant("ddp22", SIGNIN_PATH,
    ["const trialOpen=trialOver && !(seatOn && v.stoppedAt>0); /* plant:door-trial-open */", "const trialOpen=trialOver;"],
    "state5_en");
  /* was: ddp5 planted plant:door-no-skip (showSkip=true) on state1_en; the door draws no Not now anywhere, and that line is gone. */
  await plant("ddp5", SIGNIN_PATH,
    ["+(v.keeps===false ? '<p class=\"sgn-cap\" data-door-keeps>'", "+(true ? '<p class=\"sgn-cap\" data-door-keeps>'"],
    "state1_en");
  await plant("ddp6", SIGNIN_PATH,
    ["const wayOut=out ? '<div class=\"door-out\">", "const wayOut=false ? '<div class=\"door-out\">"],
    "state3_en");
  await plant("ddp7", SIGNIN_PATH,
    ["if(ds.state!==\"ended\") return {shown:false, dot:false, text:\"\", tip:\"\"}; /* plant:door-band-ended */", "return {shown:false, dot:false, text:\"\", tip:\"\"};"],
    "state4_en");
  await plant("ddp8", SIGNIN_PATH,
    ["if(ds.state===\"working\") return {moment:\"working\", ident, heading:pair[0], line:pair[1], foot:deskSeatShort(ds), acts:[{act:\"check\", label:t(\"Check now\")}, acct]}; /* plant:door-panel-working */", "if(false) return {};"],
    "state6_en");
  /* was: ddp9 planted plant:door-privacy-short on state1_en; the privacy line is the press's second point now. */
  await plant("ddp9", SIGNIN_PATH,
    ["      : t(\"Sign in with a work or personal account to use its licence or start a 14-day trial.\"))+'</p>' /* plant:door-line-managed */", "      : t(\"Sign in with a work Microsoft account. The organisation's IT department decides who uses Etiuda.\"))+'</p>'"],
    "state1_en");
  await plant("ddp10", SETTINGS_PATH,
    ["if(ds.state===\"working\"){ /* plant:account-seat-state */", "if(false){"],
    "account_en");
  await plant("ddp11", SETTINGS_PATH,
    ["r.dot=true; return r; } /* plant:account-seat-dot */", "return r; }"],
    "account_en");
  await plant("ddp12", SETTINGS_PATH,
    ["+'<p class=\"sgn-cap\">'+esc(t(\"This desk signs in with a Microsoft or Google account to hold its seat. The sign-in is checked at etiuda.dev. The licence service keeps the account's name, address and picture. The licence's owner and administrators, and the leader of a team this account joins or asks to join, see all three. Other team leaders and people on the same team see the name only.\"))+'</p></div>'; /* plant:account-privacy-full */", "+'<p class=\"sgn-cap\">'+esc(t(\"This desk signs in with a Microsoft or Google account to hold its seat, and has the sign-in checked at etiuda.dev.\"))+'</p></div>';"],
    "account_en");
  await plant("ddp17", SIGNIN_PATH,
    ["if(d.moment===\"ended\") h+=signinEndedActsHtml(d.acts); /* plant:door-panel-rows */", "if(false) h+=signinEndedActsHtml(d.acts); /* plant:door-panel-rows */"],
    "panelRows");
  await plant("ddp60", SIGNIN_PATH,
    ["  if(checkFilled) acts+=doorPress(t(\"Check now\"), true, \"check\");", "  if(ds.state===\"trial-over-org\") acts+=doorPress(t(\"Ask a team's lead…\"), true, \"ask\"); if(checkFilled) acts+=doorPress(t(\"Check now\"), true, \"check\");"],
    "noAskDoor");
  await plant("ddp62", SIGNIN_PATH,
    ["    if(buyOffered()) acts+=doorPress(t(\"Buy a licence\"), !checkFilled, \"buy\"); /* plant:door-buy-order */", "    if(true) acts+=doorPress(t(\"Buy a licence\"), !checkFilled, \"buy\");"],
    "noBuyDoor");
  await plant("ddp63", SIGNIN_PATH,
    ["  const note=asks || buyOffered() || managedFull || freed || replaced || unchecked ? \"\" : '<p class=\"sgn-cap door-nobuy\">'", "  const note=true ? \"\" : '<p class=\"sgn-cap door-nobuy\">'"],
    "noBuyDoor");
  await plant("ddp64", SIGNIN_PATH,
    ["const acts=[{act:\"check\", label:t(\"Check now\"), solid:true}].concat(buyOffered() ? [{act:\"buy\", label:t(\"Buy\")}] : [], [acct]); /* plant:panel-buy-order */", "const acts=[{act:\"check\", label:t(\"Check now\"), solid:true}, {act:\"buy\", label:t(\"Buy\")}, acct];"],
    "noBuyPanel");
  await plant("ddp65", SIGNIN_PATH,
    ["nobuy:buyOffered() ? \"\" : t(\"A team leader's invitation gives a seat and appears here.\"), /* plant:panel-nobuy-line */", "nobuy:\"\","],
    "noBuyPanel");
  await plant("ddp61", SIGNIN_PATH,
    ["const acts=[{act:\"check\", label:t(\"Check now\"), solid:true}].concat(buyOffered() ? [{act:\"buy\", label:t(\"Buy\")}] : [], [acct]); /* plant:panel-buy-order */", "const acts=[{act:\"ask\", label:t(\"Ask a team's lead…\"), solid:true}, {act:\"check\", label:t(\"Check now\")}, acct];"],
    "noAskPanel");
  await plant("ddp15", SIGNIN_PATH,
    ["function doorDay(at, now){ return dateWords(at, {now:now}); } /* plant:door-day-year */", "function doorDay(at, now){ return dateWords(at, {now:at}); } /* plant:door-day-year */"],
    "doorDates");
  /* The no-name forms: each ternary on the lead's name, put back to the named sentence alone. The named sentences end in
     ": {LEAD}.", so a named sentence drawn with no name shows as "...: ." and the checks look for the colon. */
  await plant("ddp20n", SIGNIN_PATH,
    ["if(on===\"team\") return lead ? named(", "if(on===\"team\") return true ? named("],
    "noName");
  await plant("ddp21n", SIGNIN_PATH,
    ["    lead ? fill(trial ? t(\"Trial ended on {DESK_END}. Catalogs open again once the team leader accepts the request: {LEAD}", "    true ? fill(trial ? t(\"Trial ended on {DESK_END}. Catalogs open again once the team leader accepts the request: {LEAD}"],
    "noName");
  await plant("ddp22n", SIGNIN_PATH,
    ["return [\"\", teamName ? fill(t(\"A seat on the team {TEAM}; it renews by itself.\")", "return [\"\", true ? fill(t(\"A seat on the team {TEAM}; it renews by itself.\")"],
    "noName");
  await plant("ddp23n", SIGNIN_PATH,
    ["    lead ? fill(t(\"Trial, day {N} of 14. The request to join waits for the team leader: {LEAD}", "    true ? fill(t(\"Trial, day {N} of 14. The request to join waits for the team leader: {LEAD}"],
    "noName");
  await plant("ddp26", SIGNIN_PATH,
    ["if(ds.seatOn===\"trial\") return named(t(\"Trial \u00b7 until {DATE}\"),\"{DATE}\",day(ds.deskEnd)); /* plant:seat-short-trial */", "if(false) return \"\";"],
    "seatFamily_en");
  await plant("ddp27", SIGNIN_PATH,
    ["if(ds.seatOn===\"studio-trial\") return named(t(\"Trial \u00b7 until {DATE}\"),\"{DATE}\",day(ds.studioEnd||ds.ends)); /* plant:seat-short-studio */", "if(false) return \"\";"],
    "seatFamily_en");
  await plant("ddp28", SIGNIN_PATH,
    ["if(ds.seatOn===\"own\") return named(t(\"Licence \u00b7 paid until {ENDS}\"),\"{ENDS}\",day(ds.paid)); /* plant:seat-short-own */", "if(false) return \"\";"],
    "seatFamily_pl");
  await plant("ddp29", SIGNIN_PATH,
    ["if(ds.seatOn===\"team\") return named(t(\"Team's licence \u00b7 until {ENDS}\"),\"{ENDS}\",day(ds.paid)); /* plant:seat-short-team */", "if(false) return \"\";"],
    "seatFamily_pl");
  await plant("ddp30", SIGNIN_PATH,
    ["day(ds.studioEnd||ds.ends)", "day(ds.studioEnd)"],
    "studioNoDeskEnd_en");
  /* was: ddp32 and ddp33 planted the Seat row's value and title (plant:account-seat-short, plant:account-seat-title); the tile says each seat by its own line. */
  await plant("ddp32", SETTINGS_PATH,
    ["val(acctFill(t(\"Trial, until {DATE}\"),\"{DATE}\",day(ds.deskEnd)))); /* plant:gives-trial */", "\"\");"],
    "account_en");
  await plant("ddp33", SETTINGS_PATH,
    ["val(acctFill(t(\"Licence paid until {ENDS}\"),\"{ENDS}\",day(ds.paid)))); /* plant:gives-own */", "val(acctFill(t(\"Team's licence, until {ENDS}\"),\"{ENDS}\",day(ds.paid))));"],
    "account_pl");
  await plant("ddp34", SETTINGS_PATH,
    ["val(acctFill(t(\"Team's licence, until {ENDS}\"),\"{ENDS}\",day(ds.paid)))); /* plant:gives-team */", "\"\");"],
    "account_en");
  await plant("ddp35", SETTINGS_PATH,
    ["if(managed) return row(\"seat\",\"app\",label,t(\"Your organisation gave this account its licence and decides who uses Etiuda on this computer.\"),\"\"); /* plant:gives-managed */", "if(false) return null;"],
    "computers_en");
  await plant("ddp36", SETTINGS_PATH,
    ["c ? acctFill(acctFill(t(\"{N} of {OF}\"),\"{N}\",String(c.held)),\"{OF}\",String(c.of)) : t(\"Up to three\"))+'</span>'); /* plant:computers-tile */", "t(\"Up to three\"))+'</span>');"],
    "computers_en");
  await plant("ddp37", SIGNIN_PATH,
    ["      && o.computers.held>=0 && o.computers.held<=o.computers.of ? {held:o.computers.held, of:o.computers.of} : null, /* plant:read-computers */", "      ? {held:o.computers.held, of:o.computers.of} : null,"],
    "readComputers"); /* was: on computers_pl, which reads Settings' own import of signin.js and so cannot see a planted copy */
  await plant("ddp38", SETTINGS_PATH,
    ["+(managed ? '' : '<button type=\"button\" class=\"btn\" data-signin-act=\"another\">'", "+(false ? '' : '<button type=\"button\" class=\"btn\" data-signin-act=\"another\">'"],
    "computers_en");
  await plant("ddp39", SIGNIN_PATH,
    ["right=doorNoteHtml(doorRefusedLine(v))+signinPreviewHtml(v)+doorProvidersHtml(v); /* plant:door-refused-providers */", "right=doorNoteHtml(doorRefusedLine(v))+signinPreviewHtml(v);"],
    "failMoments_en");
  await plant("ddp44", SIGNIN_PATH,
    ["if(!v.signedIn && signinShown(v)) return doorFirstHtml(v, ds); /* plant:door-first-moments */", "if(false) return \"\";"],
    "failMoments_pl");
  await plant("ddp45", SIGNIN_PATH,
    ["if(r===\"stale\") return t(\"This computer's clock is more than five minutes wrong. Correct it and try again.\"); /* plant:door-clock-line */", "if(false) return \"\";"],
    "failMoments_en");
  await plant("ddp46", SIGNIN_PATH,
    ["return t(\"Cannot reach the sign-in service.\"); /* plant:door-unreached-line */", "return \"\";"],
    "failMoments_en");
  await plant("ddp47", SIGNIN_PATH,
    ["if(r===\"no-role\" || (r===\"signin-notassigned\" && signinManaged(v))){ /* plant:door-no-role-line */", "if(r===\"no-role\"){"],
    "failMoments_pl");
  await plant("ddp48", SIGNIN_PATH,
    ["if(DOOR_GENERAL.indexOf(r)>=0 && SIGNIN_NAMES[signinTried]) return", "if(false) return"],
    "failMoments_en");
  await plant("ddp49", SIGNIN_PATH,
    ["if(signinNoSeat(v) && (signinManaged(v) || v.licenceManaged)) /* plant:door-managed-full */", "if(false)"],
    "managedDoor_en");
  await plant("ddp50", SIGNIN_PATH,
    ["if(ds.state===\"stopped\" && ds.why===\"own\") return", "if(false) return"],
    "state5_en");
  await plant("ddp51", SIGNIN_PATH,
    ["if(ds.state===\"stopped\") return named(named(t(\"Etiuda Desk stopped", "if(false) return named(named(t(\"Etiuda Desk stopped"],
    "state5_pl");
  plantText("ddp52", TEMPLATE_PATH,
    ["#firstSignin .fs-lede{color:var(--ink)} /* plant:door-lede-ink */", "#firstSignin .fs-lede{color:var(--dim)} /* plant:door-lede-ink */"],
    "doorFrame");
  plantText("ddp53", TEMPLATE_PATH,
    ["body.e-first-signin #catNow{visibility:hidden} /* plant:door-no-catalog */", "body.e-first-signin #catNow{} /* plant:door-no-catalog */"],
    "doorFrame");
  plantText("ddp54", TEMPLATE_PATH,
    ["#firstSignin .fs-left{padding-top:calc(60px + max(24px,50vh - 250px))} /* plant:door-anchor */", "#firstSignin .fs-left{} /* plant:door-anchor */"],
    "doorFrame");
  await plant("ddp40", SIGNIN_PATH,
    ["(asked.length===1 ? asked[0] : \"\"); /* plant:door-asked-lead */", "\"\";"],
    "askedDoor");
  await plant("ddp41", SIGNIN_PATH,
    ["asked.length>1 ? asked.join(\", \") : \"\"; /* plant:door-asked-many */", "asked.length>1 ? asked[0] : \"\";"],
    "askedDoor");
  await plant("ddp42", SIGNIN_PATH,
    ["return [t(\"The requests to join are waiting.\"), /* plant:door-asked-head */", "return [t(\"The request to join is waiting.\"),"],
    "askedDoor");
  await plant("ddp43", SIGNIN_PATH,
    ["asked: signedIn && Array.isArray(o.asked) ? o.asked.filter(n=>typeof n===\"string\" && n && n.length<=120).slice(0,8) : [], /* plant:read-asked */", "asked: [],"],
    "askedDoor");
  await plant("ddp70", SIGNIN_PATH,
    ["trialFull:v.refused===\"trial-full\", /* plant:door-state-trial-full */", "trialFull:false,"],
    "trialFullDoor");
  await plant("ddp71", SIGNIN_PATH,
    ["  if(ds.state===\"waiting\" && ds.trialFull) return signinTrialFullWords(); /* plant:door-lines-trial-full */\n", ""],
    "trialFullDoor");
  await plant("ddp72", SIGNIN_PATH,
    ["    case \"trial-full\": /* plant:trial-full-say */\n      return signinTrialFullWords();\n", ""],
    "trialFullDoor");
  await plant("ddp73", SIGNIN_PATH,
    ["return v.refused===\"waiting\" || v.refused===\"full\" || v.refused===\"trial-full\"; } /* plant:no-seat */", "return v.refused===\"waiting\" || v.refused===\"full\"; } /* plant:no-seat */"],
    "trialFullDoor");
  await plant("ddp74", SETTINGS_PATH,
    ["  if(v.refused===\"trial-full\") return row(\"seat\",\"app\",label,join(signinSay(\"trial-full\", v)),\"\"); /* plant:gives-trial-full */\n", ""],
    "trialFullAccount");
  await plant("ddp75", SIGNIN_PATH,
    ["  return [t(\"The trial this account had a seat on has ended, and the licence bought after it has no free seat for this account.\"),", "  return [t(\"The trial this account had a seat on has ended.\"),"],
    "trialFullDoor");
  await plant("ddp76", SIGNIN_PATH,
    ["    t(\"The licence's owner or an administrator can add seats or admit you again. Your work stays on this computer.\")];", "    \"\"];"],
    "trialFullDoor");
  plantText("ddp19", TEMPLATE_PATH,
    [".door-out{margin-top:18px;padding-top:18px;border-top:1px solid var(--line)} /* plant:door-out-gap */", ".door-out{margin-top:22px;padding-top:18px;border-top:1px solid var(--line)} /* plant:door-out-gap */"],
    "css");
  plantText("ddp14", TEMPLATE_PATH,
    ["flex:0 0 30px;min-height:30px;height:30px;/* plant:door-band-fixed */", "height:30px;/* plant:door-band-fixed */"],
    "bandFixed");
  plantText("ddp13", TEMPLATE_PATH,
    ["{background:var(--accent);color:#fff;border-color:var(--accent)} /* plant:door-on-fill */", "{background:var(--btn-rest)} /* plant:door-on-fill */"],
    "wayOn");
}

console.log("#counts checks=" + asserted + " skipped=0 failed=" + failed + " expected=" + EXPECTED);
if (asserted < EXPECTED) {
  console.log("SUITE DID NOT COMPLETE: " + asserted + " of " + EXPECTED + " checks ran");
  process.exit(78);
}
console.log("\n" + asserted + " checks, " + failed + " failed");
process.exit(Math.min(63, failed));
