import { lsGet, lsSet, lsDel, eSaveWhy } from "./storage.js";
import { markCut } from "./cut-text.js";
import { $ } from "./dom.js";
import { esc } from "./esc.js";
import { cutLeaves, dismissNode, mgReduceMotion, M_MS } from "./motion.js";
import { ICON_LINT_WARNING, ICON_STAMP, ICON_X } from "./icons.js";

/* ---- UI LANGUAGE ------------------------------------------------------------------------
   The CHROME's language, not the CONTENT's: the EN|PL switch decides what is copied to
   the passenger, this decides what the buttons say - deliberately independent, since
   tying them would break the per-tab content switch.
   ONE RULE MAKES THE REST POSSIBLE: a missing key falls back to English - never blank,
   never the key name - so a half-translated build is honest rather than broken. Do not
   "fix" a missing string by inventing Polish here; leave it and it reads English.
   Impersonal register on purpose ("Zapisano", never "Zapisalem") - the -lem/-lam problem
   stays confined to catalog macros, where the author's own voice belongs. PAX, INTENT,
   ROLE, AGENT stay untranslated (desk jargon), and so does the Maintenance panel (a
   rescue room, not a settings room). */
/* A REGISTRY, not a pair - more languages are expected, so nothing may care how many
   there are. Adding one = one object + one UI_LANGS row; every lookup goes through t(),
   every miss reads English. The Settings control is a SELECT for the same reason: a
   sliding switch stops being one at seven choices. */
const UI_LANGS=[
  {code:"en", label:"English"},
  {code:"pl", label:"Polski"}
];
const UI_STRINGS={};
UI_STRINGS.pl={
  "Fold this group away":"Zwiń tę grupę",
  "Show these replies":"Pokaż te odpowiedzi",
  "Fold this reply":"Zwiń tę odpowiedź",
  "Unfold this reply":"Rozwiń tę odpowiedź",
  "Matching your scenario":"Pasujące do sytuacji",
  "Settings reset":"Przywrócono ustawienia domyślne",
  "Restores every setting on this screen to its default.":"Przywraca domyślne wartości wszystkich ustawień na tym ekranie.",
  "Automatic":"Automatycznie",
  /* The colour names, the designer's. */
  "Blue":"Niebieski",
  "Orange":"Pomarańczowy",
  "Green":"Zielony",
  "Red":"Czerwony",
  "Violet":"Fioletowy",
  "Pink":"Różowy",
  "Magenta":"Magenta",
  "Cyan":"Cyjan",
  /* The category icons' names, the designer's. */
  "icon␟Note":"Nuta",
  "Two notes":"Dwie nuty",
  "Sharp":"Krzyżyk",
  "Flat":"Bemol",
  "Natural":"Kasownik",
  "Fermata":"Fermata",
  "Staff":"Pięciolinia",
  "Tuning fork":"Kamerton",
  "Speech bubble":"Dymek",
  "Shield":"Tarcza",
  "Pause":"Pauza",
  "Clock":"Zegar",
  "Tick":"Znacznik",
  "Identity card":"Dowód osobisty",
  "Link":"Ogniwo",
  "Split":"Rozwidlenie",
  "Plane":"Samolot",
  "Back arrow":"Strzałka wstecz",
  "Payment card":"Karta płatnicza",
  "Arrow out":"Strzałka na zewnątrz",
  "Lightning":"Błyskawica",
  "Document":"Dokument",
  "Bag":"Torba",
  "icon␟Seat":"Fotel",
  "Person":"Osoba",
  "Child":"Dziecko",
  "Calendar":"Kalendarz",
  "Ticket":"Bilet",
  "Wheelchair":"Wózek inwalidzki",
  "Two circles":"Dwa koła",
  "Gift":"Prezent",
  "Lock":"Kłódka",
  "Car":"Samochód",
  "Heart":"Serce",
  "Sticky note":"Karteczka",
  "Star":"Gwiazdka",
  "Cat":"Kot",
  "Paw":"Łapa",
  "Fish":"Ryba",
  "Parcel":"Paczka",
  "Truck":"Ciężarówka",
  "Broken":"Stłuczone",
  "Receipt":"Paragon",
  "Brush":"Pędzel",
  "Cup":"Filiżanka",
  "maintenance␟hidden":"ukryte",
  "maintenance␟starred":"ulubione",
  "maintenance␟edited":"zmienione",
  "maintenance␟yours":"własne",
  "maintenance␟replies":"odpowiedzi",
  "maintenance␟scenarios":"sytuacje",
  "maintenance␟content languages":"języki treści",
  "maintenance␟replies in one language":"odpowiedzi w jednym języku",
  "maintenance␟scroll region":"obszar przewijania",
  "maintenance␟locked open":"otwarte na stałe",
  "maintenance␟nothing":"nic",
  "maintenance␟categories renamed":"zmienione nazwy kategorii",
  "maintenance␟list width":"szerokość listy",
  "maintenance␟Catalog file":"Plik katalogu",
  "maintenance␟file":"plik",
  "maintenance␟copy":"kopia",
  "maintenance␟folder":"folder",
  "maintenance␟id":"identyfikator",
  "maintenance␟signature":"podpis",
  "maintenance␟the chosen catalog folder's":"z folderu z plikami katalogów wybranego w Ustawieniach",
  "maintenance␟the program's own":"dołączona do programu",
  "maintenance␟found beside the program":"znaleziona obok programu",
  "maintenance␟inside the program":"wewnątrz programu",
  "maintenance␟a file opened by hand":"plik otwarty ręcznie",
  "maintenance␟(none loaded)":"(nie wczytano)",
  "maintenance␟signed":"podpisany",
  "maintenance␟unsigned":"niepodpisany",
  "maintenance␟changed since signed":"zmieniony po podpisaniu",
  "maintenance␟key not known here":"klucz nieznany temu komputerowi",
  "maintenance␟Desk":"Stanowisko",
  "maintenance␟catalog folder":"folder z plikami katalogów",
  "maintenance␟tour":"przewodnik",
  "maintenance␟under way":"w toku",
  "maintenance␟offered at the next start":"zaproponowany przy następnym uruchomieniu",
  "maintenance␟seen or declined":"obejrzany lub odrzucony",
  "maintenance␟this start":"to uruchomienie",
  "maintenance␟after a crash":"po awarii",
  "maintenance␟last crash":"ostatnia awaria",
  "maintenance␟browser storage":"pamięć przeglądarki",
  "maintenance␟session storage":"pamięć sesji",
  "maintenance␟saved under":"zapisywane pod",
  "maintenance␟screen scaling":"skalowanie ekranu",
  "maintenance␟background blur":"rozmycie tła",
  "maintenance␟high contrast colours":"kolory o wysokim kontraście",
  "maintenance␟{LIST} (primary {LANG})":"{LIST} (główny: {LANG})",
  "maintenance␟≤640 tight fills":"≤640 ciaśniejsze wypełnienia",
  "maintenance␟≤560 strip clipped":"≤560 przycięty pasek",
  "maintenance␟desktop":"pełny układ",
  "maintenance␟{H} of {S} from y {Y}":"{H} z {S} od y {Y}",
  "maintenance␟{W}px  (fits {N} at {F}px)":"{W}px  (mieści {N} po {F}px)",
  "maintenance␟{P}px  ({O}px past the reading cap)":"{P}px  ({O}px ponad szerokość czytania)",
  "maintenance␟{N} KB in {K} keys":"{N} KB, kluczy: {K}",
  "maintenance␟{N} copies, {D} days":"kopie: {N}, dni: {D}",
  "maintenance␟{N} copies, {D} days since {DATE}":"kopie: {N}, dni: {D}, od {DATE}",
  "maintenance␟restored from {DATE}":"przywrócona z {DATE}",
  "maintenance␟supported":"obsługiwane",
  "maintenance␟NOT SUPPORTED":"NIEOBSŁUGIWANE",
  "maintenance␟on (system)":"wł. (system)",
  "maintenance␟on (system, and Animations off)":"wł. (system, a Animacje wyłączone)",
  "maintenance␟on (Animations off)":"wł. (Animacje wyłączone)",
  "maintenance␟{N}px window (met)":"okno {N}px (spełniony)",
  "maintenance␟{N}px window (not met - panel auto-hides)":"okno {N}px (niespełniony, panel chowa się sam)",
  "maintenance␟ordinary":"zwykłe",
  "maintenance␟desk backup":"kopia zapasowa danych",
  "maintenance␟not needed":"niepotrzebna",
  "maintenance␟statistics":"statystyki",
  "Columns":"Kolumny",
  "Auto":"Auto",
  "How many columns of replies to show. Auto fits as many as the window has room for.":"Liczba kolumn z odpowiedziami. Auto pokazuje tyle, ile zmieści okno.",
  "Always a single column":"Zawsze jedna kolumna",
  "Always two columns, however wide the window is":"Zawsze dwie kolumny, niezależnie od szerokości okna",
  "As many as fit without making a column too narrow to read":"Tyle kolumn, ile zmieści okno, a każda wciąż wygodna do czytania",
  "Columns fit the window":"Kolumny dopasowane do okna",
  "Single column":"Jedna kolumna",
  "Two columns":"Dwie kolumny",
  "maintenance␟Layout":"Układ",
  "maintenance␟window":"okno",
  "maintenance␟columns":"kolumny",
  "maintenance␟reply / text width":"szerokość odpowiedzi / tekstu",
  "maintenance␟right padding":"prawy margines wewnętrzny",
  "your initials":"Twoje inicjały",
  "greeting":"powitanie",
  "action":"czynność",
  "time of day":"pora dnia",
  "Scenario panel locked - open, and fixed width":"Panel sytuacji zablokowany: zawsze otwarty, o stałej szerokości",
  "Scenario panel locked off - hold Ctrl to show it":"Panel sytuacji ukryty na stałe; pokazuje się po przytrzymaniu Ctrl",
  "Scenario panel unlocked - may auto-hide, width draggable":"Panel sytuacji odblokowany: może się chować, a jego szerokość można zmieniać przeciąganiem",
  "Scenario panel unlocked - hover the left edge to show it":"Panel sytuacji odblokowany: pokazuje się po najechaniu na lewą krawędź",
  "Unlock - let the panel appear again when you hover the left edge":"Odblokuj: panel znów pokaże się po najechaniu na lewą krawędź",
  "Unlock - allow auto-hide on narrow windows, and allow the width to be dragged":"Odblokuj: w wąskich oknach panel będzie się chował, a jego szerokość da się zmieniać przeciąganiem",
  "Lock - stop the panel appearing on hover (Ctrl still shows it)":"Zablokuj: panel pokaże się tylko po przytrzymaniu Ctrl, nie po najechaniu",
  "Hide the category bar ({KEY} to show it)":"Ukryj pasek kategorii ({KEY} pokazuje go, gdy jest ukryty)",
  "Show the category bar under the header.":"Pokaż pasek kategorii pod nagłówkiem.",
  "customer's name":"imię klienta",
  "Role":"Rola",
  "Create a reply":"Utwórz odpowiedź",
  "Create a reply in {CAT}":"Utwórz odpowiedź w kategorii {CAT}",
  "No reply matches this search. Esc closes this window.":"Żadna odpowiedź nie pasuje do wyszukiwania. Esc zamyka to okno.",
  "The words you selected. Type to change them.":"Zaznaczone słowa. Można je zmienić, pisząc.",
  "Your own words?":"Własne słowa?",
  "Fix spelling":"Popraw pisownię",
  "Shorter":"Krócej",
  "Friendlier":"Przyjaźniej",
  "More compassionate":"Bardziej empatycznie",
  "More formal":"Bardziej oficjalnie",
  "More natural":"Bardziej naturalnie",
  "Translate":"Przetłumacz",
  "Original text":"Tekst pierwotny",
  "Sent to {ADDRESS}: only the text and the instruction. Read the result before you send it.":"Do {ADDRESS} trafiły tylko tekst i polecenie. Wynik należy przeczytać przed wysłaniem.",
  "Enter puts it in place of your selection":"Enter wstawia go w miejsce zaznaczenia",
  "Back to the replies":"Wróć do odpowiedzi",
  "Waiting for the service at {ADDRESS}…":"Oczekiwanie na usługę pod adresem {ADDRESS}…",
  "Paraphrase":"Sparafrazuj",
  "Or say how, then Enter":"Albo opis zmiany, potem Enter",
  "The result lost a name this reply fills in, or one of its steps, so it is not shown. The reply is as it was; another try may keep them.":"W wyniku zabrakło nazwy, którą odpowiedź wypełnia, albo jednego z jej kroków, więc nie został pokazany. Ta odpowiedź pozostała bez zmian; kolejna próba może je zachować.",
  "The service at {ADDRESS} did not answer in time. Your words are as you wrote them.":"Usługa pod adresem {ADDRESS} nie odpowiedziała na czas. Zaznaczony tekst pozostał bez zmian.",
  "The service at {ADDRESS} did not answer in time. The reply is as it was.":"Usługa pod adresem {ADDRESS} nie przysłała wyniku na czas. Ta odpowiedź pozostała bez zmian.",
  "The service at {ADDRESS} is busy; a later try may go through. Your words are as you wrote them.":"Usługa pod adresem {ADDRESS} jest zajęta; późniejsza próba może się udać. Zaznaczony tekst pozostał bez zmian.",
  "The service at {ADDRESS} is busy; a later try may go through. The reply is as it was.":"Usługa pod adresem {ADDRESS} jest zajęta; późniejsza próba może się udać. Ta odpowiedź pozostała bez zmian.",
  "No result came back from {ADDRESS}. Your words are as you wrote them.":"Z adresu {ADDRESS} nie nadszedł wynik. Zaznaczony tekst pozostał bez zmian.",
  "No result came back from {ADDRESS}. The reply is as it was.":"Z adresu {ADDRESS} nie nadszedł wynik. Ta odpowiedź pozostała bez zmian.",
  "The service at {ADDRESS} failed three times in a row, so Etiuda Desk waits before asking it again; nothing was sent. Your words are as you wrote them.":"Usługa pod adresem {ADDRESS} zawiodła trzy razy z rzędu, więc Etiuda Desk odczeka, zanim znów się do niej zwróci; nic nie zostało wysłane. Zaznaczony tekst pozostał bez zmian.",
  "The service at {ADDRESS} failed three times in a row, so Etiuda Desk waits before asking it again; nothing was sent. The reply is as it was.":"Usługa pod adresem {ADDRESS} zawiodła trzy razy z rzędu, więc Etiuda Desk odczeka, zanim znów się do niej zwróci; nic nie zostało wysłane. Ta odpowiedź pozostała bez zmian.",
  "These words are over 4000 characters, more than can be sent, so nothing was sent. Your words are as you wrote them.":"Tekst ma ponad 4000 znaków, więcej, niż można wysłać, więc nic nie zostało wysłane. Zaznaczony tekst pozostał bez zmian.",
  "These words are over 4000 characters, more than can be sent, so nothing was sent. The reply is as it was.":"Tekst ma ponad 4000 znaków, więcej, niż można wysłać, więc nic nie zostało wysłane. Ta odpowiedź pozostała bez zmian.",
  "Paraphrasing and translation are turned off on this computer, so nothing was sent. Your words are as you wrote them.":"Parafrazowanie i tłumaczenie są wyłączone na tym komputerze, więc nic nie zostało wysłane. Zaznaczony tekst pozostał bez zmian.",
  "Paraphrasing and translation are turned off on this computer, so nothing was sent. The reply is as it was.":"Parafrazowanie i tłumaczenie są wyłączone na tym komputerze, więc nic nie zostało wysłane. Ta odpowiedź pozostała bez zmian.",
  "The organisation's model is no longer set, so nothing was sent. Your words are as you wrote them.":"Model organizacji nie jest już ustawiony, więc nic nie zostało wysłane. Zaznaczony tekst pozostał bez zmian.",
  "The organisation's model is no longer set, so nothing was sent. The reply is as it was.":"Model organizacji nie jest już ustawiony, więc nic nie zostało wysłane. Ta odpowiedź pozostała bez zmian.",
  "Paraphrasing and translation are not available just now, so nothing was sent. Your words are as you wrote them.":"Parafrazowanie i tłumaczenie są teraz niedostępne, więc nic nie zostało wysłane. Zaznaczony tekst pozostał bez zmian.",
  "Paraphrasing and translation are not available just now, so nothing was sent. The reply is as it was.":"Parafrazowanie i tłumaczenie są teraz niedostępne, więc nic nie zostało wysłane. Ta odpowiedź pozostała bez zmian.",
  "The result came back empty, so it is not shown. The reply is as it was; another try may do better.":"Wynik nadszedł pusty, więc nie został pokazany. Ta odpowiedź pozostała bez zmian; kolejna próba może się udać.",
  "One of this reply's alternatives came back with no words, so the result is not shown. The reply is as it was; another try may do better.":"Jeden z wariantów odpowiedzi wrócił bez treści, więc wynik nie został pokazany. Ta odpowiedź pozostała bez zmian; kolejna próba może się udać.",
  "Paraphrasing and translation":"Parafrazowanie i tłumaczenie",
  "Paraphrase on a reply and Your own words? in Quick replies send the text and the instruction to the organisation's model at {ADDRESS}, only when pressed. Turned off, they are hidden and nothing is sent.":"Przycisk Sparafrazuj przy odpowiedzi i Własne słowa? w Szybkich odpowiedziach wysyłają tekst i polecenie do modelu organizacji pod adresem {ADDRESS}, tylko po kliknięciu. Po wyłączeniu są ukryte i nic nie jest wysyłane.",
  "Press":"Skrót",
  "{KEY} clears the search.":"{KEY} czyści wyszukiwanie.",
  "No reply for {WHAT}":"Brak odpowiedzi: {WHAT}",
  "{COUNT} for {WHAT}":"{COUNT}: {WHAT}",
  // placeholder: the line below, the sentence over a chosen category
  "{COUNT} in {WHAT}":"{COUNT}: {WHAT}",
  "Etiuda Desk is ready for its first replies.":"Etiuda Desk czeka na pierwsze odpowiedzi.",
  "Most people answer from their team's catalog. Joining the team brings it to this desk, with every update after.":"Większość osób odpowiada z katalogu swojego zespołu. Po dołączeniu do zespołu katalog trafia na to stanowisko, a z nim każda kolejna aktualizacja.",
  "Join your team":"Dołącz do zespołu",
  "No invitation yet? The team leader sends one.":"Nie ma jeszcze zaproszenia? Wysyła je lider zespołu.",
  "Working on your own?":"Praca bez zespołu?",
  "Catalog files":"Pliki katalogów",
  "Newer":"Nowszy",
  "Written after the catalog you have":"Zapisany później niż wczytany katalog",
  "Open this folder":"Otwórz ten folder",
  "Change folder…":"Zmień folder…",
  "Catalog files are read from {PATH}":"Pliki katalogów są wczytywane z folderu {PATH}",
  "Open folder":"Otwórz folder",
  "In use":"W użyciu",
  "Published by the team leader. The whole team uses the same revision.":"Publikuje lider zespołu. Cały zespół korzysta z tej samej wersji.",
  "{TEAM}, led by {LEAD}: everyone on the team works from the same revision.":"{TEAM}, prowadzi {LEAD}: cały zespół pracuje na tej samej wersji.",
  "{LEAD}'s team: everyone on the team works from the same revision.":"Zespół, który prowadzi {LEAD}: wszyscy pracują na tej samej wersji.",
  "{TEAM}: everyone on the team works from the same revision.":"{TEAM}: cały zespół pracuje na tej samej wersji.",
  "Your own; one marked Private is never sent to the team.":"Własne; katalog oznaczony jako Prywatny nigdy nie trafia do zespołu.",
  "Signed by the team leader":"Podpis lidera zespołu",
  "Signed by its author":"Podpis autora",
  "Signed by its author. The team leader has accepted this catalog.":"Podpis autora. Lider zespołu przyjął ten katalog.",
  "Not signed":"Bez podpisu",
  "Teams":"Zespoły",
  "The team is paused.":"Zespół jest wstrzymany.",
  "This team has ended. Its members were moved to another team leader.":"Ten zespół został rozwiązany. Jego członków przeniesiono do innego lidera zespołu.",
  "This team now has another team leader, but the organisation's IT policy keeps this computer with the previous one. The organisation's IT department can change that.":"Zespół ma teraz innego lidera zespołu, ale zasady IT organizacji zatrzymują ten komputer przy poprzednim. Zmienić to może dział IT organizacji.",
  "This team now has another team leader, who has not admitted this computer yet. Ask the new team leader to admit it.":"Zespół ma teraz innego lidera zespołu, a ten komputer nie został jeszcze przyjęty. Należy poprosić nowego lidera zespołu o przyjęcie.",
  "Signed by {DESK}. Only that team member can change this file.":"Podpis: {DESK}. Ten plik może zmienić tylko ten członek zespołu.",
  "This file is not signed by the team leader.":"Ten plik nie jest podpisany przez lidera zespołu.",
  "Catalog files in {FOLDER} appear here.":"Tu pojawiają się pliki katalogów z folderu {FOLDER}.",
  "Signed by {NAME}, the team leader":"Podpis lidera zespołu: {NAME}",
  "Not signed by the team leader. Ask {NAME} for a signed revision.":"Brak podpisu lidera zespołu. Podpisaną wersję może przekazać lider zespołu: {NAME}.",
  "Not signed by the team leader. Ask the team leader for a signed revision.":"Brak podpisu lidera zespołu. Należy poprosić lidera zespołu o podpisaną wersję.",
  "Changed after signing. Ask {NAME} for a new revision.":"Zmieniono po podpisaniu. Nową wersję może przekazać lider zespołu: {NAME}.",
  "Changed after signing. Ask the team leader for a new revision.":"Zmieniono po podpisaniu. Należy poprosić lidera zespołu o nową wersję.",
  "Changed since signing":"Zmieniony po podpisaniu",
  "Unknown signature":"Nieznany podpis",
  "This computer does not recognise the signature.":"Ten komputer nie rozpoznaje podpisu.",
  "Eject":"Odłącz",
  "Load":"Wczytaj",
  "Remove from list":"Usuń z listy",
  "Takes this catalog off this desk's list. The file it came from stays where it is, and the edits made here are kept.":"Usuwa ten katalog z listy na tym stanowisku. Plik, z którego pochodzi, zostaje na swoim miejscu, a zmiany wprowadzone tutaj są zachowane.",
  "Choose the folder Etiuda Desk reads catalog files from":"Wybierz folder, z którego Etiuda Desk czyta pliki katalogów",
  "That setting could not be saved.":"Nie udało się zapisać tego ustawienia.",
  "That folder is inside Etiuda Desk's program folder, which an uninstall deletes, so nothing was changed.":"Ten folder leży w folderze programu Etiuda Desk, który znika przy odinstalowaniu, więc niczego nie zmieniono.",
  "That folder is inside Etiuda Desk's data folder, which an uninstall can delete, so nothing was changed.":"Ten folder leży w folderze danych programu Etiuda Desk, który może zniknąć przy odinstalowaniu, więc niczego nie zmieniono.",
  "Not saved. The disk is full.":"Nie zapisano. Dysk jest pełny.",
  "Not saved. There is no permission to write the settings file.":"Nie zapisano. Brak uprawnień do zapisu pliku ustawień.",
  "Not saved. The settings file is in use by another program.":"Nie zapisano. Plik ustawień jest używany przez inny program.",
  "It will be on again when Etiuda Desk next starts.":"Przy następnym uruchomieniu Etiudy Desk ustawienie będzie znowu włączone.",
  "{FILE} is not a catalog file Etiuda can read.":"{FILE} nie jest plikiem katalogu, który Etiuda potrafi odczytać.",
  "It holds no list of replies.":"Nie zawiera listy odpowiedzi.",
  "It holds no replies.":"Nie zawiera żadnej odpowiedzi.",
  "No replies":"Nie zawiera odpowiedzi",
  "Reply {N} cannot be read.":"Nie da się odczytać odpowiedzi {N}.",
  "Reply {N} has no title.":"Odpowiedź {N} nie ma tytułu.",
  "Reply {N} (\"{TITLE}\") has no text in {LANG}, the primary language.":"Odpowiedź {N} (\"{TITLE}\") nie ma treści w języku głównym ({LANG}).",
  "{OLD} is no longer a variable; {NEW} takes its place.":"{OLD} nie jest już zmienną; zastępuje ją {NEW}.",
  "This reply uses {OLD}, which Etiuda no longer fills, so it cannot be kept as it is. Decline it, and ask {NAME}, who shared it, to mend it and share it again.":"Ta odpowiedź zawiera {OLD}, której Etiuda już nie wypełnia, więc nie można jej zachować w tej postaci. Należy ją odrzucić i poprosić osobę, która ją udostępniła ({NAME}), o poprawienie i ponowne udostępnienie.",
  "This reply uses {OLD}, which Etiuda no longer fills, so it cannot be kept as it is. Decline it, and ask the person who shared it to mend it and share it again.":"Ta odpowiedź zawiera {OLD}, której Etiuda już nie wypełnia, więc nie można jej zachować w tej postaci. Należy ją odrzucić i poprosić osobę, która ją udostępniła, o poprawienie i ponowne udostępnienie.",
  "{OLD} is no longer a variable. Outside Polish nothing takes its place, so delete it.":"{OLD} nie jest już zmienną. Poza polskim nic jej nie zastępuje, więc należy ją usunąć.",
  "This revision needs Etiuda Desk {VERSION} or newer, so it is kept but not used yet, and the one in use stays as it is. Once a newer Etiuda Desk is installed, it is offered here.":"Ta wersja wymaga Etiudy Desk {VERSION} lub nowszej, więc została zachowana, ale nie jest jeszcze używana, a obecna działa dalej bez zmian. Pojawi się tutaj po zainstalowaniu nowszej Etiudy Desk.",
  "{FILE} could not be read.":"Nie udało się odczytać pliku {FILE}.",
  "This computer has no permission to read {FILE}. A copy in a readable folder, such as Documents, can be chosen instead.":"Brak uprawnień do odczytu pliku {FILE}. Można wybrać kopię z dostępnego folderu, na przykład z Dokumentów.",
  "{FILE} is no longer where it was. Choose it again from its new place.":"Pliku {FILE} nie ma już w tym miejscu. Należy wybrać go ponownie z nowej lokalizacji.",
  "{FILE} is open in another program. Close it there, then choose it again.":"Plik {FILE} jest otwarty w innym programie. Należy go tam zamknąć i wybrać ponownie.",
  "{FILE} is empty, so nothing was loaded.":"Plik {FILE} jest pusty, więc nic nie wczytano.",
  "{FILE} could not be read from the disk ({CODE}). Try again when the disk is available, or choose a copy from elsewhere.":"Nie udało się odczytać pliku {FILE} z dysku ({CODE}). Można spróbować ponownie, gdy dysk będzie dostępny, albo wybrać kopię z innego miejsca.",
  "The catalog folder cannot be reached from this computer. Connect the network drive or start the program that syncs it, then open it again.":"Folder katalogów jest niedostępny z tego komputera. Należy podłączyć dysk sieciowy albo uruchomić program, który go synchronizuje, a potem otworzyć go ponownie.",
  "Settings names a file where the catalog folder should be, so nothing was opened. The folder can be chosen again from the Library.":"W Ustawieniach wskazano plik tam, gdzie powinien być folder z plikami katalogów, więc niczego nie otwarto. Folder można wybrać ponownie w Bibliotece.",
  "This computer did not open the catalog folder just now. Clicking the link again tries again.":"Ten komputer nie otworzył teraz folderu z plikami katalogów. Można spróbować ponownie, klikając ten sam link.",
  "{FILE} could not be saved.":"Nie udało się zapisać pliku {FILE}.",
  "Nothing was saved: the work on this computer belongs to another account.":"Niczego nie zapisano: praca na tym komputerze należy do innego konta.",
  "In the reply \"{TITLE}\", the line {LINE} is in square brackets but does not mark a step or an alternative, so it will be shown as text.":"W odpowiedzi \"{TITLE}\" wiersz {LINE} jest w nawiasach kwadratowych, ale nie oznacza kroku ani wariantu, więc będzie widoczny jako tekst.",
  "The line {LINE} marks a step or an alternative, and this reply is a single text. Change or remove that line.":"Wiersz {LINE} oznacza krok albo wariant, a ta odpowiedź to jeden tekst. Należy zmienić albo usunąć ten wiersz.",
  "Other such lines: {N}.":"Inne takie wiersze: {N}.",
  "{FILE} was saved, but not every reply is in it. The replies are still on this desk, so export them again.":"Plik {FILE} zapisano, ale nie ma w nim wszystkich odpowiedzi. Nadal są na tym stanowisku, więc należy wyeksportować je ponownie.",
  "Add a reply to {CAT}":"Dodaj odpowiedź do kategorii {CAT}",
  "Clear search text":"Wyczyść tekst wyszukiwania",
  "not linked to your scenario":"niepowiązane z wybraną sytuacją",
  "also mentions your search":"zawierają też szukane słowa",
  "Close in meaning":"Bliskie znaczeniem",
  "A search ranks the replies by relevance; clear it to order them yourself":"Wyszukiwanie porządkuje odpowiedzi według trafności; po jego wyczyszczeniu kolejność można ustawić ręcznie",
  "Drag header to reorder within the same highlight group":"Przeciąganie nagłówka zmienia kolejność wśród odpowiedzi o tym samym wyróżnieniu",
  "Drag header to reorder within the same highlight group; same category only":"Przeciąganie nagłówka zmienia kolejność wśród odpowiedzi o tym samym wyróżnieniu i w tej samej kategorii",
  "{N} hidden":"ukrytych: {N}",
  "none":"brak",
  "steps":"kroki",
  "alt":"alt",
  "first name":"imię",
  "every scenario":"wszystkie sytuacje",
  "top":"góra",
  "nothing set":"nic nie ustawiono",
  "Unnamed catalog":"Katalog bez nazwy",
  "Team catalogs":"Katalogi zespołowe",
  "Personal catalogs":"Katalogi osobiste",
  "Made from your own {TITLE} by {LEAD}":"Powstał z własnego katalogu {TITLE}; publikuje {LEAD}",
  "Made from your own {TITLE}":"Powstał z własnego katalogu {TITLE}",
  "Collapse":"Zwiń",
  "Expand":"Rozwiń",
  "Supporting category, relevant regardless of the scenario":"Kategoria wspierająca, przydatna niezależnie od wybranej sytuacji",
  "Make this a supporting category, relevant regardless of the scenario":"Ustaw jako kategorię wspierającą, przydatną niezależnie od wybranej sytuacji",
  "Un-hide every hidden reply":"Pokaż wszystkie ukryte odpowiedzi",
  "Un-hide every hidden scenario":"Pokaż wszystkie ukryte sytuacje",
  "Nothing is hidden":"Nic nie jest ukryte",
  "Engine":"Silnik",
  "Catalog":"Katalog",
  "Catalogs":"Katalogi",
  "Revision":"Wersja",
  "Contents":"Zawartość",
  "Sharing":"Udostępnianie",
  "The catalog in use, and the others this desk holds.":"Katalog w użyciu i pozostałe, które ma to stanowisko.",
  "On this computer":"Na tym komputerze",
  "Catalog folder":"Folder katalogów",
  "No catalog here yet":"Nie ma tu jeszcze żadnego katalogu",
  "Storage":"Pamięć",
  "Display":"Wyświetlanie",
  "Changes on this desk":"Zmiany na tym stanowisku",
  "version":"wersja",
  "running from":"uruchomiona z",
  "running in":"uruchomiona w",
  "showing":"pokazywane",
  "unknown":"nieznana",
  "local memory used":"użyta pamięć lokalna",
  "theme":"motyw",
  "date":"data",
  "rev":"wersja",
  "replies / texts":"odpowiedzi / teksty",
  "scenarios / categories":"sytuacje / kategorie",
  "layout rungs":"szczeble układu",
  "reduced motion":"ograniczone animacje",
  "state":"stan",
  "panel width cap":"limit szerokości panelu",
  "dock threshold":"próg dokowania",
  "shortcuts rebound":"zmienione skróty",
  "tabs":"rozmowy",
  "sample untouched":"przykładowy katalog bez zmian",
  "blur effects":"efekty rozmycia",
  "on":"wł.",
  "off":"wył.",
  "yes":"tak",
  "no":"nie",
  "dark (system)":"ciemny (systemowy)",
  "light (system)":"jasny (systemowy)",
  "dark (chosen)":"ciemny (wybrany)",
  "light (chosen)":"jasny (wybrany)",
  "docked":"zadokowany",
  "hidden / overlay":"ukryty / nakładka",
  "off (system)":"wył. (system)",
  "(none loaded)":"(nie wczytano)",
  "system":"systemowy",
  "unavailable":"niedostępne",
  "IN-MEMORY ONLY - edits last only until this tab closes":"TYLKO W PAMIĘCI: zmiany zostają do zamknięcia tej karty przeglądarki",
  "IN-MEMORY ONLY":"TYLKO W PAMIĘCI",
  "host":"środowisko",
  "desktop app":"aplikacja na komputer",
  "browser":"przeglądarka",
  "desk file":"plik z danymi",
  "last saved":"ostatni zapis",
  "not saved since":"brak zapisu od",
  "ACTIVE":"AKTYWNE",
  "Tab":"Rozmowa",
  "STEP":"KROK",
  "step":"krok",
  "Ready to paste: {TITLE}, {WHAT}":"Gotowe do wklejenia: {TITLE}, {WHAT}",
  "A commitment, ready to paste: {TITLE}, {WHAT}":"Gotowe do wklejenia zobowiązanie: {TITLE}, {WHAT}",
  "Copied: paste it into the chat with Ctrl+V. Next time, {KEYS} opens Quick replies over any window and pastes the one chosen.":"Skopiowano: odpowiedź można wkleić w czacie skrótem Ctrl+V. Następnym razem {KEYS} otworzy Szybkie odpowiedzi nad dowolnym oknem i wklei wybraną.",
  "All":"Wszystkie",
  "replies":"odpowiedzi",
  "categories":"kategorie",
  "scenario":"sytuacja",
  "copy":"kopiuj",
  "facts":"fakty",
  "rail":"panel",
  "clear":"wyczyść",
  "Clear tab fields":"Wyczyść pola rozmowy",
  "Close tab":"Zamknij rozmowę",
  "Clear tab":"Wyczyść rozmowę",
  "Add tab":"Dodaj rozmowę",
  "and":"i",
  "Searched for":"Szukano",
  "you typed":"wpisano",
  "Toggle theme":"Przełącz motyw",
  "Switch language":"Przełącz język odpowiedzi",
  "Linked":"Powiązana",
  "In a supporting category, relevant regardless of the scenario":"W kategorii wspierającej, przydatna niezależnie od wybranej sytuacji",
  "Also helps":"Także przydatna",
  "fav":"fav",
  "mod":"mod",
  "Put this reply away: it greys out at the foot of this category and loses its star":"Odłóż tę odpowiedź: trafi, wyszarzona, na koniec swojej kategorii i straci gwiazdkę",
  "Put this reply away: it greys out at the foot of this category":"Odłóż tę odpowiedź: trafi, wyszarzona, na koniec swojej kategorii",
  "Put this reply away":"Odłóż tę odpowiedź",
  "Changed or added by you, not what the catalog shipped":"Zmienione lub dodane na tym komputerze, nie z katalogu",
  "Add a scenario":"Dodaj sytuację",
  "Remove from Favourites":"Usuń z Ulubionych",
  "Add to Favourites":"Dodaj do Ulubionych",
  "Lock - keep the panel docked on narrow windows, and fix its width":"Zablokuj: panel zostanie zadokowany także w wąskich oknach, ze stałą szerokością",
  "Unlock the scenario panel":"Odblokuj panel sytuacji",
  "Lock the scenario panel open and fix its width":"Zablokuj panel sytuacji w pozycji otwartej, ze stałą szerokością",
  "Hold Ctrl":"Przytrzymany Ctrl",
  "Hold Ctrl to show scenarios":"Przytrzymany Ctrl pokazuje sytuacje",
  "English":"English",
  "Polski":"Polski",
  "Etiuda Source-Available Licence 1.0":"Etiuda Source-Available Licence 1.0",
  "Created by Max Gwiazda © {YEAR}":"Autorstwa Maksa Gwiazdy © {YEAR}",
  "Finish":"Zakończ",
  "Welcome to Etiuda Desk":"Witamy w Etiudzie Desk",
  "Conversations":"Rozmowy",
  "Customer name and role":"Imię klienta i rola",
  "The category bar":"Pasek kategorii",
  "Scenario panel":"Panel sytuacji",
  "A reply's buttons":"Przyciski odpowiedzi",
  "A reply of your own":"Własna odpowiedź",
  "The reply editor":"Edytor odpowiedzi",
  "English / Polish":"Angielski / polski",
  "Light and dark":"Jasny i ciemny",
  "Ready for the first customer":"Gotowe na pierwszego klienta",
  "Ready to practise":"Gotowe do ćwiczeń",
  "Categories & replies":"Kategorie i odpowiedzi",
  "Scenario":"Sytuacja",
  "Scenarios":"Sytuacje",
  "Roles":"Role",
  "Catalog & data":"Katalog i dane",
  "Search the library":"Szukaj w Bibliotece",
  "Each category with its replies, its place in the order, and whether it supports every scenario.":"Każda kategoria z odpowiedziami, jej miejsce w kolejności i to, czy wspiera każdą sytuację.",
  "Favourites first, hidden scenarios at the foot.":"Najpierw ulubione, ukryte sytuacje na końcu.",
  "Scenarios: {N}.":"Sytuacje: {N}.",
  "Replies in this category: {N}":"Odpowiedzi w tej kategorii: {N}",
  "Nothing in the Library matches this search.":"Nic w Bibliotece nie pasuje do tego wyszukiwania.",
  "Beside each, the replies linked to it.":"Przy każdej widać powiązane z nią odpowiedzi.",
  "Linked replies":"Powiązane odpowiedzi",
  "no replies yet":"jeszcze bez odpowiedzi",
  "Linked replies: {N}":"Powiązane odpowiedzi: {N}",
  "Opens with":"Początek",
  "Languages":"Języki",
  "Sent, 30 days":"Wysłane, 30 dni",
  "Source":"Źródło",
  "Date modified":"Data zmiany",
  "catalog":"katalog",
  "changed here":"zmieniona tu",
  "one":"jedna",
  "{N} alternatives":"warianty: {N}",
  "{N} steps":"kroki: {N}",
  "Sorts the replies inside each category by this column":"Sortuje odpowiedzi w każdej kategorii według tej kolumny",
  "Sorted by {COLUMN}, {WAY}. A third click on the heading brings back the catalog's order, and dragging with it.":"Posortowano według kolumny {COLUMN}, {WAY}. Trzecie kliknięcie nagłówka przywraca kolejność z katalogu, a z nią przeciąganie.",
  "ascending":"rosnąco",
  "descending":"malejąco",
  "The roles the wheel offers, in this order. Dragging a role moves it.":"Role do wyboru na pokrętle, w tej kolejności. Przeciągnięcie roli zmienia jej miejsce.",
  "Add a name":"Dodaj nazwę",
  "Enter adds it; commas between names add several":"Enter dodaje; kilka nazw rozdziela się przecinkami",
  "Take {NAME} off the wheel":"Usuń {NAME} z pokrętła",
  "Move {NAME}":"Przesuń {NAME}",
  "Move up":"Przesuń wyżej",
  "Move down":"Przesuń niżej",
  "Taken off the wheel: {NAME}.":"Usunięto z pokrętła: {NAME}.",
  "On the wheel":"Na pokrętle",
  "How it reads":"Jak to brzmi",
  "Replies that use the role: {N}":"Odpowiedzi z rolą: {N}",
  "No reply uses the role yet.":"Żadna odpowiedź nie używa jeszcze roli.",
  "Opens this reply's editor":"Otwiera edycję tej odpowiedzi",
  "The catalog in use on this desk, and loading another catalog file.":"Katalog używany na tym stanowisku i wczytanie innego pliku katalogu.",
  "Health":"Stan",
  "Engine and display":"Silnik i ekran",
  "What runs Etiuda Desk here, and what the screen offers it.":"Co uruchamia tu Etiudę Desk i co daje jej ekran.",
  "The catalog in use, and the file it came from.":"Używany katalog i plik, z którego pochodzi.",
  "Storage and desk":"Pamięć i stanowisko",
  "Where the desk keeps its memory, and its own state.":"Gdzie stanowisko przechowuje swoją pamięć i własny stan.",
  "Layout and scenario panel":"Układ i panel sytuacji",
  "How the window is laid out, and the scenario panel.":"Układ okna i panel sytuacji.",
  "Content":"Zawartość",
  "Category":"Kategoria",
  "Advanced":"Zaawansowane",
  "Favourites":"Ulubione",
  "Sample catalog":"Przykładowy katalog",
  "Evaluation copy published without a licence. Ask the team leader for a licensed revision.":"Egzemplarz próbny opublikowany bez licencji. Należy poprosić lidera zespołu o wersję objętą licencją.",
  "Published from a Studio version its licence does not cover. Ask the team leader for a licensed revision.":"Opublikowano w Studiu, którego licencja nie obejmuje. Należy poprosić lidera zespołu o wersję objętą licencją.",
  "the version on this computer":"wersja na tym komputerze",
  "Built on {DATE}":"z {DATE}",
  "New in this version":"Co nowego w tej wersji",
  "The team's catalog in revisions.":"Nowe wersje katalogu.",
  "When the team leader publishes a new revision, it loads between conversations, never during one, and the desk then shows what changed.":"Gdy lider zespołu opublikuje nową wersję, wczytuje się ona między rozmowami, nigdy w trakcie rozmowy, a stanowisko pokazuje potem, co się zmieniło.",
  "Signed by the team leader.":"Podpis lidera zespołu.",
  "Etiuda Desk checks the team leader's signature on every revision and marks a file changed after signing.":"Etiuda Desk sprawdza podpis lidera zespołu na każdej wersji i oznacza plik zmieniony po podpisaniu.",
  "Next replies.":"Kolejne odpowiedzi.",
  "Space shows the next replies in the conversation in front: the last reply sent, whole, and what can follow it. Space again brings the replies back.":"Spacja pokazuje kolejne odpowiedzi w bieżącej rozmowie: ostatnią wysłaną odpowiedź w całości i to, co może po niej nastąpić. Ponowna spacja przywraca listę odpowiedzi.",
  "Next replies on {KEY1} to {KEY4}.":"Kolejne odpowiedzi pod {KEY1} do {KEY4}.",
  "After each reply sent, up to four that can follow wait one key each: the catalog's own first, then those this desk has learnt.":"Po każdej wysłanej odpowiedzi czekają do czterech kolejnych, każda pod własnym klawiszem: najpierw te z katalogu, potem te z praktyki tego stanowiska.",
  "Etiuda End-User Licence Agreement":"Umowa licencyjna Etiudy",
  "Read the licence":"Przeczytaj umowę",
  "about␟Back":"Wróć",
  "Toggle language":"Przełącz język",
  "Next tab":"Następna rozmowa",
  "Previous tab":"Poprzednia rozmowa",
  "New tab":"Nowa rozmowa",
  "New chat":"Nowa rozmowa",
  "Rename tab":"Zmień nazwę rozmowy",
  "Tab name":"Nazwa rozmowy",
  "Use the automatic name":"Przywróć nazwę automatyczną",
  "Names the tab after the customer's first name, or New chat while there is none.":"Nadaje rozmowie imię klienta, a dopóki go nie ma, nazwę Nowa rozmowa.",
  "Open the Menu":"Otwórz Menu",
  "Name customers see":"Imię widoczne dla klientów",
  "Checking…":"Sprawdzanie…",
  "Checked":"Sprawdzono",
  "Personal":"Osobiste",
  "Later":"Później",
  "Etiuda Desk {VERSION} is available":"Dostępna jest nowa wersja Etiudy Desk: {VERSION}",
  "See what's new":"Co nowego",
  "Opens the page of this release":"Otwiera stronę tej wersji programu",
  "A newer Etiuda Desk is available: {VERSION}":"Dostępna jest nowsza Etiuda Desk: {VERSION}",
  "This version: {VERSION}":"Ta wersja: {VERSION}",
  "Newest available: {VERSION}":"Najnowsza dostępna: {VERSION}",
  "This is the newest version.":"To najnowsza wersja.",
  "No version newer than this build has been published.":"Nie opublikowano wersji nowszej niż ta.",
  "Whether a newer version exists could not be checked just now.":"Nie udało się teraz sprawdzić, czy jest nowsza wersja.",
  "Go to the customer's name":"Przejdź do imienia klienta",
  "Toggle scenario panel":"Przełącz panel sytuacji",
  "Clear scenario":"Wyczyść sytuację",
  "Clear the scenario":"Wyczyść sytuację",
  "Internal note":"Notatka wewnętrzna",
  "This category is empty.":"Ta kategoria jest pusta.",
  "to create a reply here.":"tworzy tu odpowiedź.",
  "New reply":"Nowa odpowiedź",
  "Open the editor for a new reply, in the chosen category":"Otwiera edytor nowej odpowiedzi w wybranej kategorii",
  "Clear the chosen scenarios ({N})":"Wyczyść wybrane sytuacje ({N})",
  "Reveal / expand categories":"Pokaż / rozwiń kategorie",
  "Maintenance panel":"Panel konserwacji",
  "new key":"nowy skrót",
  "Rename":"Zmień nazwę",
  "Rename the focused reply, scenario or category":"Zmienia nazwę zaznaczonej odpowiedzi, sytuacji lub kategorii",
  "Select search text":"Zaznacz tekst wyszukiwania",
  "Customer's gender":"Płeć klienta",
  "male, read from the name":"męska, odczytana z imienia",
  "female, read from the name":"żeńska, odczytana z imienia",
  "nonbinary, as the name leaves it open":"niebinarna, bo imię tego nie rozstrzyga",
  "nonbinary, until a name is typed":"niebinarna, do czasu wpisania imienia",
  "male, set by hand":"męska, ustawiona ręcznie",
  "female, set by hand":"żeńska, ustawiona ręcznie",
  "nonbinary, set by hand":"niebinarna, ustawiona ręcznie",
  "Gender, read from the name. A click or the wheel changes it.":"Płeć odczytana z imienia. Kliknięcie lub kółko myszy ją zmienia.",
  "Gender, nonbinary while the name leaves it open. A click or the wheel changes it.":"Płeć niebinarna, dopóki imię tego nie rozstrzyga. Kliknięcie lub kółko myszy ją zmienia.",
  "Gender, set by hand. A new name is read afresh.":"Płeć ustawiona ręcznie. Nowe imię zostanie odczytane od nowa.",
  "gender":"płeć",
  "Reply above":"Odpowiedź wyżej",
  "Reply below":"Odpowiedź niżej",
  "Previous category":"Poprzednia kategoria",
  "Next category":"Następna kategoria",
  "Top of the list":"Początek listy",
  "Bottom of the list":"Koniec listy",
  "First category":"Pierwsza kategoria",
  "Last category":"Ostatnia kategoria",
  "Copy focused reply":"Kopiuj zaznaczoną odpowiedź",
  "Copy next language":"Kopiuj w następnym języku",
  "Escape / clear":"Escape / wyczyść",
  "Switch the replies to the next language":"Przełącza odpowiedzi na następny język",
  "Switch to the next tab, round to the first after the last":"Przełącza na następną rozmowę, a po ostatniej wraca do pierwszej",
  "Switch to the previous tab, round to the last after the first":"Przełącza na poprzednią rozmowę, a po pierwszej wraca do ostatniej",
  "Open a tab for a new customer":"Otwiera rozmowę dla nowego klienta",
  "Open or close quick facts":"Otwiera lub zamyka szybkie fakty",
  "Open or close the Menu, from anywhere on the screen":"Otwiera lub zamyka Menu, z dowolnego miejsca na ekranie",
  "Puts the cursor in the customer's name field.":"Ustawia kursor w polu imienia klienta.",
  "Move the cursor to the role wheel":"Przenosi kursor do pokrętła roli",
  "Show or hide the left scenario list":"Pokazuje lub ukrywa lewą listę sytuacji",
  "Category bar":"Pasek kategorii",
  "Show or hide the category bar":"Pokazuje lub ukrywa pasek kategorii",
  "Deselect every chosen scenario":"Odznacza wszystkie wybrane sytuacje",
  "Clear the category filter":"Czyści filtr kategorii",
  "Hold Ctrl (Cmd on Mac): show the category bar when hidden, or expand it past two rows":"Przytrzymanie Ctrl (Cmd na Macu) pokazuje ukryty pasek kategorii lub rozwija go poza dwa rzędy",
  "Readings about this machine, and rescue switches":"Odczyty o tym komputerze i przełączniki ratunkowe",
  "Select everything in the search box, without clicking into it first":"Zaznacza całą treść pola wyszukiwania bez klikania w nie",
  "Move focus to the previous alternative, step or reply":"Przenosi kursor na poprzedni wariant, krok albo odpowiedź",
  "Move focus to the next alternative, step or reply":"Przenosi kursor na następny wariant, krok albo odpowiedź",
  "Select the previous category (All, then the categories)":"Wybiera poprzednią kategorię (Wszystkie, potem kategorie)",
  "Select the next category (All, then the categories)":"Wybiera następną kategorię (Wszystkie, potem kategorie)",
  "Move the mark to the top of its list, then across to the other one":"Przenosi zaznaczenie na początek bieżącej listy, a kolejne naciśnięcie na drugą listę",
  "Move the mark to the bottom of its list, then across to the other one":"Przenosi zaznaczenie na koniec bieżącej listy, a kolejne naciśnięcie na drugą listę",
  "Select the first category, skipping All and any the search has emptied":"Wybiera pierwszą kategorię, pomijając Wszystkie i te opróżnione przez wyszukiwanie",
  "Select the last category, skipping any the search has emptied":"Wybiera ostatnią kategorię, pomijając te opróżnione przez wyszukiwanie",
  "Copy the focused text in the active language":"Kopiuje zaznaczony tekst w aktywnym języku",
  "Copy the focused text in the next language":"Kopiuje zaznaczony tekst w następnym języku",
  "Closes or clears one thing per press: panels, then search, then scenarios, then all tabs":"Każde naciśnięcie zamyka lub czyści jedną rzecz: panele, wyszukiwanie, sytuacje, a na końcu wszystkie rozmowy",
  "Panel is locked open (always docked). Hide turns it off entirely.":"Panel jest zablokowany w pozycji otwartej, zawsze zadokowany. Przycisk Ukryj wyłącza go całkowicie.",
  "Show the scenario panel on wide windows. On narrow windows it stays hidden until the pointer reaches the left edge or Ctrl is held. The lock at the top of the panel keeps it open.":"Pokazuj panel sytuacji w szerokich oknach. W wąskich oknach panel pozostaje ukryty, dopóki wskaźnik nie dotknie lewej krawędzi albo nie zostanie przytrzymany Ctrl. Blokada na górze panelu utrzymuje go otwartym.",
  "Scenario panel off. Hold Ctrl to show the scenario list as an overlay.":"Panel sytuacji wyłączony. Przytrzymany Ctrl pokazuje listę sytuacji nad odpowiedziami.",
  "Polish replies - switch to English":"Odpowiedzi po polsku (przełącz na angielski)",
  "{LANG} replies - switch to {NEXT}":"Odpowiedzi: {LANG} (przełącz na {NEXT})",
  "English replies - switch to Polish":"Odpowiedzi po angielsku (przełącz na polski)",
  "Click to filter · Ctrl+click to add/remove · drag to reorder":"Kliknięcie filtruje · Ctrl+kliknięcie dodaje lub usuwa · przeciąganie zmienia kolejność",
  "Green ring: holds a reply linked to the chosen scenario":"Zielona obwódka: zawiera odpowiedź powiązaną z wybraną sytuacją",
  "Blue ring: a supporting category":"Niebieska obwódka: kategoria wspierająca",
  "Older catalog file found":"Znaleziono starszy plik katalogu",
  "Load it anyway":"Wczytaj mimo to",
  "This revision is older than the one in use on this desk, so some of its replies may be out of date.":"Ta wersja jest starsza niż używana tutaj, więc część odpowiedzi może być nieaktualna.",
  "By its own revision number, this file is older than the catalog in use on this desk.":"Według własnego numeru wersji ten plik jest starszy niż katalog używany na tym stanowisku.",
  "Open the older revision":"Otwórz starszą wersję",
  "Keep the newer one":"Zostaw nowszą",
  "This file comes from outside the team.":"Ten plik pochodzi spoza zespołu.",
  "Updated catalog file found":"Jest nowszy plik katalogu",
  "That file matches the catalog you already have.":"Ten plik jest taki sam jak wczytany katalog.",
  "Your own replies and edits are kept.":"Własne odpowiedzi i zmiany zostają.",
  "Load the new revision":"Wczytaj nową wersję",
  "You have {E}.":"Wczytane: {E}.",
  "You have rev {R}.":"Wczytane: wersja {R}.",
  "rev {R}":"wersja {R}",
  "Note for this revision":"Notatka do tej wersji",
  "{N} changed":"{N} zmieniona",
  "few␟{N} changed":"{N} zmienione",
  "many␟{N} changed":"{N} zmienionych",
  "{N} new":"{N} nowa",
  "few␟{N} new":"{N} nowe",
  "many␟{N} new":"{N} nowych",
  "{N} restored":"{N} przywrócona",
  "few␟{N} restored":"{N} przywrócone",
  "many␟{N} restored":"{N} przywróconych",
  "{N} retired":"{N} wycofana",
  "few␟{N} retired":"{N} wycofane",
  "many␟{N} retired":"{N} wycofanych",
  "{N} removed":"{N} usunięta",
  "few␟{N} removed":"{N} usunięte",
  "many␟{N} removed":"{N} usuniętych",
  "changed":"zmieniona",
  "new":"nowa",
  "restored":"przywrócona",
  "retired":"wycofana",
  "removed":"usunięta",
  "you have your own version":"jest własna wersja",
  "the team's new text":"nowa treść zespołu",
  "now commits the firm":"teraz zobowiązuje firmę",
  "no longer commits the firm":"już nie zobowiązuje firmy",
  "commits the firm in new words":"zobowiązuje firmę w nowym brzmieniu",
  "commits the firm":"zobowiązuje firmę",
  "It comes back with your star and your edits.":"Wróci z gwiazdką i własnymi zmianami.",
  "and {N} more":"i {N} więcej",
  "Show the differences":"Pokaż różnice",
  "What is new in revision {E}":"Co nowego w wersji {E}",
  "What is new in rev {R}":"Co nowego w wersji {R}",
  "Was":"Było",
  "Becomes":"Będzie",
  "Your version":"Własna wersja",
  "Text":"Treść",
  "Keep mine":"Zostaw moją",
  "Take the new text":"Weź nową treść",
  "Take the text of rev {R}":"Weź treść z wersji {R}",
  "Not in rev {R}":"Brak w wersji {R}",
  "Withdrawn":"Wycofane",
  "You have reworded":"Z własną treścią",
  "You use":"Używane",
  "Others":"Pozostałe",
  "New":"Nowe",
  "not in rev {R}":"brak w wersji {R}",
  "It differs from yours in {N} reply.":"Liczba odpowiedzi różnych od obecnych: {N}.",
  "It differs from yours in {N} replies.":"Liczba odpowiedzi różnych od obecnych: {N}.",
  "few␟It differs from yours in {N} replies.":"Liczba odpowiedzi różnych od obecnych: {N}.",
  "many␟It differs from yours in {N} replies.":"Liczba odpowiedzi różnych od obecnych: {N}.",
  "It changes {N} reply":"Zmienia {N} odpowiedź",
  "It changes {N} replies":"Zmienia {N} odpowiedzi",
  "few␟It changes {N} replies":"Zmienia {N} odpowiedzi",
  "many␟It changes {N} replies":"Zmienia {N} odpowiedzi",
  ", {M} of them in use here.":", w tym używane: {M}.",
  ", in":", w folderze",
  "You have rev {R} from {DATE}.":"W użyciu: wersja {R} z {DATE}.",
  "Older than yours: rev {R}":"Starsza od obecnej: wersja {R}",
  "Rev {R} is ready to load":"Wersja {R} jest gotowa do wczytania",
  "Load rev {R}":"Wczytaj wersję {R}",
  "Keep rev {R}":"Zostaw wersję {R}",
  "Compare the texts":"Porównaj treść",
  "Rev {R} loaded":"Wczytano wersję {R}",
  "Rev {R} loaded: {N} reply you use has changed":"Wczytano wersję {R}: zmieniła się {N} używana odpowiedź",
  "Rev {R} loaded: {N} replies you use have changed":"Wczytano wersję {R}: zmieniło się {N} używanych odpowiedzi",
  "few␟Rev {R} loaded: {N} replies you use have changed":"Wczytano wersję {R}: zmieniły się {N} używane odpowiedzi",
  "many␟Rev {R} loaded: {N} replies you use have changed":"Wczytano wersję {R}: zmieniło się {N} używanych odpowiedzi",
  "Rev {R} loaded: {N} reply you use is withdrawn":"Wczytano wersję {R}: wycofana jest {N} używana odpowiedź",
  "Rev {R} loaded: {N} replies you use are withdrawn":"Wczytano wersję {R}: wycofanych jest {N} używanych odpowiedzi",
  "few␟Rev {R} loaded: {N} replies you use are withdrawn":"Wczytano wersję {R}: wycofane są {N} używane odpowiedzi",
  "many␟Rev {R} loaded: {N} replies you use are withdrawn":"Wczytano wersję {R}: wycofanych jest {N} używanych odpowiedzi",
  "Rev {R} loaded: {N} reply has changed":"Wczytano wersję {R}: zmieniła się {N} odpowiedź",
  "Rev {R} loaded: {N} replies have changed":"Wczytano wersję {R}: zmieniło się {N} odpowiedzi",
  "few␟Rev {R} loaded: {N} replies have changed":"Wczytano wersję {R}: zmieniły się {N} odpowiedzi",
  "many␟Rev {R} loaded: {N} replies have changed":"Wczytano wersję {R}: zmieniło się {N} odpowiedzi",
  "From {NAME}, {DATE}":"Od: {NAME}, {DATE}",
  "From {NAME}":"Od: {NAME}",
  "withdrawn":"wycofana",
  "Your own wording stays in use.":"W użyciu zostaje własna treść.",
  "Withdrawn, and used here: {NAMES}.":"Wycofane, a używane: {NAMES}.",
  "Removed replies you had flagged: {NAMES}.":"Usunięte odpowiedzi zgłoszone przez Ciebie: {NAMES}.",
  "{N} edit":"zmiany: {N}",
  "{N} edits":"zmiany: {N}",
  "few␟{N} edits":"zmiany: {N}",
  "many␟{N} edits":"zmiany: {N}",
  "{N} reply of your own":"własne odpowiedzi: {N}",
  "{N} replies of your own":"własne odpowiedzi: {N}",
  "few␟{N} replies of your own":"własne odpowiedzi: {N}",
  "many␟{N} replies of your own":"własne odpowiedzi: {N}",
  "Kept: {WHAT}":"Zachowane {WHAT}",
  "Show all: {N}":"Pokaż wszystkie: {N}",
  "Compare with yours: {N}":"Porównaj z własną treścią: {N}",
  "Load now":"Wczytaj teraz",
  "Rev {R} loads after this conversation":"Wersja {R} wczyta się po tej rozmowie",
  "Rev {R} loads when no conversation is open: {N} are":"Wersja {R} wczyta się, gdy nie będzie otwartych rozmów. Teraz: {N}",
  "It changes no reply.":"Nie zmienia żadnej odpowiedzi.",
  "It changes {N} reply you use":"Zmienia {N} używaną odpowiedź",
  "It changes {N} replies you use":"Zmienia {N} używanych odpowiedzi",
  "few␟It changes {N} replies you use":"Zmienia {N} używane odpowiedzi",
  "many␟It changes {N} replies you use":"Zmienia {N} używanych odpowiedzi",
  ", {M} in all.":", a łącznie {M}.",
  "It changes {N} reply, none of them one you use.":"Zmienia odpowiedzi: {N}, żadnej z używanych.",
  "It changes {N} replies, none of them one you use.":"Zmienia odpowiedzi: {N}, żadnej z używanych.",
  "few␟It changes {N} replies, none of them one you use.":"Zmienia odpowiedzi: {N}, żadnej z używanych.",
  "many␟It changes {N} replies, none of them one you use.":"Zmienia odpowiedzi: {N}, żadnej z używanych.",
  "Rev {R} stays in use.":"W użyciu zostaje wersja {R}.",
  "The next revision needs Etiuda Desk {VERSION}":"Następna wersja katalogu wymaga Etiudy Desk {VERSION}",
  "The next one loads by itself after Etiuda Desk is updated.":"Następna wczyta się sama po aktualizacji Etiudy Desk.",
  "Updates are paused":"Aktualizacje są wstrzymane",
  "The team's signature cannot be trusted.":"Podpis zespołu nie jest wiarygodny.",
  "Notify the team leader, {NAME}.":"Należy powiadomić lidera zespołu: {NAME}.",
  "The team leader, {NAME}, has been notified.":"Powiadomiono lidera zespołu: {NAME}.",
  "update needed":"wymaga aktualizacji",
  "updates paused":"aktualizacje wstrzymane",
  "Rev {R} is waiting. Show what it changes":"Wersja {R} czeka. Pokaż, co zmienia",
  "Rev {R} is waiting to be loaded. Show it":"Wersja {R} czeka na wczytanie. Pokaż",
  "Show what changed in rev {R}":"Pokaż, co zmieniła wersja {R}",
  "Rev {R} loaded. No reply you use has changed.":"Wczytano wersję {R}. Używane odpowiedzi są bez zmian.",
  "Rev {R} loaded. No reply has changed.":"Wczytano wersję {R}. Odpowiedzi są bez zmian.",
  "Rev {R}, {DATE}":"Wersja {R}, {DATE}",
  "{N} reply changed":"zmienione: {N}",
  "{N} replies changed":"zmienione: {N}",
  "few␟{N} replies changed":"zmienione: {N}",
  "many␟{N} replies changed":"zmienione: {N}",
  "{N} reply added":"dodane: {N}",
  "{N} replies added":"dodane: {N}",
  "few␟{N} replies added":"dodane: {N}",
  "many␟{N} replies added":"dodane: {N}",
  "{N} reply changed or added":"zmienione lub dodane: {N}",
  "{N} replies changed or added":"zmienione lub dodane: {N}",
  "few␟{N} replies changed or added":"zmienione lub dodane: {N}",
  "many␟{N} replies changed or added":"zmienione lub dodane: {N}",
  "{N} you use":"używane: {N}",
  "few␟{N} you use":"używane: {N}",
  "many␟{N} you use":"używane: {N}",
  "{N} you have reworded":"z własną treścią: {N}",
  "few␟{N} you have reworded":"z własną treścią: {N}",
  "many␟{N} you have reworded":"z własną treścią: {N}",
  "{N} withdrawn":"wycofane: {N}",
  "few␟{N} withdrawn":"wycofane: {N}",
  "many␟{N} withdrawn":"wycofane: {N}",
  "Your own wording of it is now a reply of your own.":"Własna treść jest teraz własną odpowiedzią.",
  "Changed in rev {R}. Your own wording is in use.":"Zmiana w wersji {R}. W użyciu jest własna treść.",
  "Changed by the team. Your own wording is in use.":"Zmienione przez zespół. W użyciu jest własna treść.",
  "The team's text is in use: {TITLE}":"W użyciu jest treść zespołu: {TITLE}",
  "Your own wording stays in use: {TITLE}":"W użyciu zostaje własna treść: {TITLE}",
  "Revision {E} is waiting to be loaded. The offer is under the catalog's name.":"Wersja {E} czeka na wczytanie. Propozycja jest pod nazwą katalogu.",
  "Rev {R} is waiting to be loaded. The offer is under the catalog's name.":"Wersja {R} czeka na wczytanie. Propozycja jest pod nazwą katalogu.",
  "Note from the team leader":"Notatka od lidera zespołu",
  "Changed in revision {E}":"Zmieniona w wersji {E}",
  "Changed in rev {R}":"Zmieniona w wersji {R}",
  "New in revision {E}":"Nowa w wersji {E}",
  "New in rev {R}":"Nowa w wersji {R}",
  "Changes in {E}":"Zmiany w {E}",
  "Changes in rev {R}":"Zmiany w wersji {R}",
  "Only the replies changed or added in revision {E}":"Tylko odpowiedzi zmienione lub dodane w wersji {E}",
  "Only the replies rev {R} changed or added":"Tylko odpowiedzi zmienione lub dodane w wersji {R}",
  "Replies changed or added in revision {E}: {N}.":"Odpowiedzi zmienione lub dodane w wersji {E}: {N}.",
  "Replies rev {R} changed or added: {N}.":"Odpowiedzi zmienione lub dodane w wersji {R}: {N}.",
  "before:":"wcześniej:",
  "now:":"teraz:",
  "Load catalog file?":"Wczytać plik katalogu?",
  "Replace catalog?":"Zastąpić katalog?",
  "Located as {FILE}.":"Znaleziony jako {FILE}.",
  "Located as {FILE} in {FOLDER}.":"Znaleziony jako {FILE} w {FOLDER}.",
  "{FILE} comes with Etiuda Desk.":"{FILE} jest dołączony do Etiudy Desk.",
  "Reply added":"Dodano odpowiedź",
  "Reply saved":"Zapisano odpowiedź",
  "Scenario added":"Dodano sytuację",
  "Scenario saved":"Zapisano sytuację",
  "Scenario shown again":"Sytuacja pokazana ponownie",
  "Scenario hidden - greyed and moved to the bottom":"Ukryto sytuację: jest wyszarzona na dole listy",
  "Put away - greyed at the foot of its category":"Odłożono odpowiedź: jest wyszarzona na końcu swojej kategorii",
  "Put away - greyed at the foot of its category, unfavourited":"Odłożono odpowiedź: jest wyszarzona na końcu swojej kategorii i nie ma już gwiazdki",
  "1 reply shown again":"1 odpowiedź pokazana ponownie",
  "{N} replies shown again":"Odpowiedzi pokazane ponownie: {N}",
  "1 scenario shown again":"1 sytuacja pokazana ponownie",
  "{N} scenarios shown again":"Sytuacje pokazane ponownie: {N}",
  "Categories shown":"Kategorie pokazane",
  "Categories hidden":"Kategorie ukryte",
  "Scenario panel shown":"Panel sytuacji pokazany",
  "Scenario panel hidden":"Panel sytuacji ukryty",
  "Quick facts saved":"Zapisano szybkie fakty",
  "Quick facts match built-in default":"Szybkie fakty zgodne z wbudowanymi",
  "Quick facts are yours to write.\n\nThe pencil above opens them for editing:\nfees, deadlines, links, anything used often.\n\nA catalog can bring its own,\nand loading it replaces what is here.\n\nWhat is typed here stays on this computer.":"Szybkie fakty można uzupełnić samodzielnie.\n\nOłówek powyżej otwiera je do edycji:\nopłaty, terminy, linki, wszystko, czego często się używa.\n\nKatalog może zawierać własne,\na jego wczytanie zastępuje to, co jest tutaj.\n\nTo, co się tu wpisze, zostaje na tym komputerze.",
  "Quick facts are yours to write.\n\nThe pencil above opens them for editing:\nfees, deadlines, links, anything used often.\n\nA catalog can bring its own,\nand loading it replaces what is here.\n\nWhat is typed here stays in this browser.":"Szybkie fakty można uzupełnić samodzielnie.\n\nOłówek powyżej otwiera je do edycji:\nopłaty, terminy, linki, wszystko, czego często się używa.\n\nKatalog może zawierać własne,\na jego wczytanie zastępuje to, co jest tutaj.\n\nTo, co się tu wpisze, zostaje w tej przeglądarce.",
  "is now a supporting category":"jest teraz kategorią wspierającą",
  "is an ordinary category":"jest zwykłą kategorią",
  "No {LANG} version for this reply":"Ta odpowiedź nie ma jeszcze wersji {LANG}",
  "Step {N} has no {LANG} text, so nothing was copied.":"Krok {N} nie ma tekstu {LANG}, więc niczego nie skopiowano.",
  "Alternative {N} has no {LANG} text, so nothing was copied.":"Wariant {N} nie ma tekstu {LANG}, więc niczego nie skopiowano.",
  "The replies have changed, so nothing was copied. The list is now up to date.":"Odpowiedzi się zmieniły, więc niczego nie skopiowano. Lista jest już aktualna.",
  "switch to {LANG} to use it":"przełącz na {LANG}, aby jej użyć",
  "Scenario: {NAME}":"Sytuacja: {NAME}",
  "Scenarios: {NAMES}":"Sytuacje: {NAMES}",
  "Changes every label in Etiuda Desk, never the replies themselves":"Zmienia napisy na przyciskach i w menu Etiudy Desk, nigdy treść odpowiedzi",
  "Rebind any key combo. The keys the app itself needs are listed as fixed.":"Każdy skrót można zmienić. Klawisze potrzebne samej Etiudzie Desk są oznaczone jako stałe.",
  "Always the light palette, whatever the computer asks for":"Zawsze jasna paleta, niezależnie od ustawień komputera",
  "Always the dark palette, whatever the computer asks for":"Zawsze ciemna paleta, niezależnie od ustawień komputera",
  "Follows your computer's light or dark setting, and changes with it":"Zgodnie z jasnym lub ciemnym motywem komputera, także po jego zmianie",
  "All animations":"Wszystkie animacje",
  "Every change appears at once, without animation":"Każda zmiana pojawia się od razu, bez animacji",
  "The panel is docked at any window width":"Panel jest zadokowany przy każdej szerokości okna",
  "The panel hides itself when the window gets narrow":"Panel chowa się, gdy okno staje się wąskie",
  "Click, then press the new combination":"Po kliknięciu należy nacisnąć nową kombinację klawiszy",
  "Press keys…":"Czeka na klawisze…",
  "Fixed keys":"Klawisze stałe",
  "From any program":"Z dowolnego programu", /* words: placeholder */
  "Every day":"Na co dzień", /* words: placeholder */
  "Tabs and the customer":"Rozmowy i klient", /* words: placeholder */
  "Finding a reply":"Szukanie odpowiedzi", /* words: placeholder */
  "Editing the catalog":"Edycja katalogu", /* words: placeholder */
  "Panels and size":"Panele i rozmiar",
  "Team and seat":"Zespół i miejsce", /* words: placeholder */
  "Buying":"Zakup", /* words: placeholder */
  "These keys cannot be changed.":"Tych klawiszy nie można zmienić.",
  "Zoom in":"Powiększ",
  "Zoom out":"Pomniejsz",
  "Default size":"Rozmiar domyślny",
  "Ctrl with the mouse wheel also changes the size.":"Rozmiar zmienia też Ctrl z kółkiem myszy.",
  "Keep current":"Zachowaj obecny",
  "Load it":"Wczytaj",
  "Load catalog file":"Wczytaj plik katalogu",
  "Show all hidden":"Pokaż wszystkie ukryte",
  "toggles":"przełącza",
  "Library":"Biblioteka",
  "Maintenance":"Konserwacja",
  "Maintenance can open once the edit in progress is saved or cancelled.":"Konserwację można otworzyć po zapisaniu lub anulowaniu bieżącej edycji.",
  "Moved to":"Przeniesiono do",
  "Reply reset":"Przywrócono odpowiedź z katalogu",
  "Edit, hide or restore every reply, scenario and category":"Edycja, ukrywanie i przywracanie odpowiedzi, sytuacji i kategorii",
  "Add a category":"Dodaj kategorię",
  "New category":"Nowa kategoria",
  "New category…":"Nowa kategoria…",
  "New category name":"Nazwa nowej kategorii",
  "Create a new category":"Utwórz nową kategorię",
  "Move or delete replies in this category first":"Kategorię można usunąć, gdy jej odpowiedzi zostaną przeniesione albo usunięte",
  "Move or delete the replies in this category first":"Kategorię można usunąć, gdy jej odpowiedzi zostaną przeniesione albo usunięte",
  "Move or delete its replies first: {N}.":"Najpierw należy przenieść albo usunąć jej odpowiedzi:\u00a0{N}.",
  "Delete reply":"Usuń odpowiedź",
  /* The copywriter's words, for the Library's Delete and the editors' alike, this and "Delete this intent" */
  "Delete this reply":"Usuń tę odpowiedź",
  "New scenario":"Nowa sytuacja",
  "New scenario…":"Nowa sytuacja…",
  "Create a custom scenario":"Utwórz własną sytuację",
  "Write a new scenario":"Napisz nową sytuację",
  "Delete this scenario":"Usuń tę sytuację",
  "Export…":"Eksportuj…",
  "Clear local changes":"Wyczyść zmiany lokalne",
  "Clear content changes":"Wyczyść zmiany treści",
  "This removes the catalogs in Etiuda Desk's own folder, the team, settings, conversations and changes from this computer.":"Z tego komputera znikną katalogi z własnego folderu Etiudy Desk, zespół, ustawienia, rozmowy i zmiany.",
  "Your synced changes, catalogs and settings come back when this account signs in again with sync on. Conversations do not.":"Zsynchronizowane zmiany, katalogi i ustawienia wrócą, gdy to konto zaloguje się ponownie z włączoną synchronizacją. Rozmowy nie wrócą.",
  "Anything not in the synced copy, such as changes made since sync was turned off, will be lost.":"Wszystko, czego nie ma w zsynchronizowanej kopii, na przykład zmiany wprowadzone po wyłączeniu synchronizacji, zostanie utracone.",
  "This cannot be undone.":"Tego nie można cofnąć.",
  "Some changes or catalogs could not be synced and will be lost. Confirm resets anyway.":"Niektórych zmian lub katalogów nie udało się zsynchronizować i zostaną utracone. Potwierdź wykona reset mimo to.",
  "Etiuda Desk could not check whether everything is synced, and anything that is not will be lost. Confirm resets anyway.":"Etiuda Desk nie mogła sprawdzić, czy wszystko jest zsynchronizowane, a to, co nie jest, zostanie utracone. Potwierdź wykona reset mimo to.",
  "Catalog files in other folders are kept.":"Pliki katalogów w innych folderach zostają.",
  "This computer is signed out, and the account keeps its seat.":"Ten komputer zostanie wylogowany, a konto zachowa miejsce w licencji.",
  "Other accounts' work on this computer is kept.":"Praca innych kont na tym komputerze zostaje.",
  "The synced copy is kept while this account has a seat and for 90 days after it, or for 30 days after a trial. It comes back when the account signs in with a seat and sync on.":"Zsynchronizowana kopia jest przechowywana, dopóki konto ma miejsce w licencji, i przez 90 dni potem, a po okresie próbnym przez 30 dni. Wraca, gdy konto zaloguje się z miejscem w licencji i włączoną synchronizacją.",
  "Your edits, own replies and scenarios, stars and order in every catalog are removed from all your synced computers. Undo works until Etiuda Desk closes here.":"Własne zmiany, odpowiedzi i sytuacje, gwiazdki i kolejność we wszystkich katalogach znikną ze wszystkich synchronizowanych komputerów. Cofnięcie działa do zamknięcia Etiudy Desk na tym komputerze.",
  "Your edits, own replies and scenarios, stars and order in every catalog are removed here now, and from your other computers when sync is turned on again. Undo works until Etiuda Desk closes here.":"Własne zmiany, odpowiedzi i sytuacje, gwiazdki i kolejność we wszystkich katalogach znikną tutaj od razu, a z pozostałych komputerów po ponownym włączeniu synchronizacji. Cofnięcie działa do zamknięcia Etiudy Desk na tym komputerze.",
  "Your edits, own replies and scenarios, stars and order in every catalog are removed from this computer. Undo works until Etiuda Desk closes.":"Własne zmiany, odpowiedzi i sytuacje, gwiazdki i kolejność we wszystkich katalogach znikną z tego komputera. Cofnięcie działa do zamknięcia Etiudy Desk.",
  "Hidden replies and changes to categories, roles and variables are removed too. Every catalog returns to its delivered state. Replies made without a catalog are removed as well.":"Znikną też ukrycia odpowiedzi oraz zmiany kategorii, ról i zmiennych. Każdy katalog wróci do stanu, w jakim go dostarczono. Znikną także odpowiedzi utworzone bez katalogu.",
  "Flags are cleared on this computer only.":"Zgłoszenia są usuwane tylko na tym komputerze.",
  "Flags are cleared too.":"Zgłoszenia też zostaną usunięte.",
  "A computer now offline clears them when it next connects.":"Komputer bez połączenia usunie je, gdy połączy się ponownie.",
  "The changes shared with the team leader are removed too, including any not yet reviewed.":"Znikną też zmiany przekazane liderowi zespołu, także te jeszcze nieprzejrzane.",
  "Removes your changes to the content here now, and from your other computers when sync is turned on again.":"Usuwa zmiany treści na tym komputerze od razu, a na pozostałych po ponownym włączeniu synchronizacji.",
  "Until Etiuda Desk closes here, these changes can be brought back, and then your other computers keep theirs; after that, the catalog stays as delivered.":"Do zamknięcia Etiudy Desk na tym komputerze można przywrócić te zmiany, a pozostałe komputery zachowają wtedy swoje; potem katalog pozostaje taki, jak go dostarczono.",
  "Clear content changes?":"Wyczyścić zmiany treści?",
  "Content changes cleared":"Wyczyszczono zmiany treści",
  "Bring back content changes":"Przywróć zmiany treści",
  "Removes your changes to the content from all your computers that sync, so the catalog reads as delivered.":"Usuwa zmiany treści ze wszystkich komputerów synchronizowanych z tym kontem, więc katalog wygląda tak, jak go dostarczono.",
  "Until Etiuda Desk closes here, these changes can be brought back on all your computers that sync; after that, the catalog stays as delivered.":"Do zamknięcia Etiudy Desk na tym komputerze można przywrócić te zmiany na wszystkich synchronizowanych komputerach; potem katalog pozostaje taki, jak go dostarczono.",
  "Bring back local changes":"Przywróć zmiany lokalne",
  "These changes stay on this desk until Etiuda Desk closes; when it opens again, the catalog is as delivered.":"Zmiany zostają na tym stanowisku do zamknięcia Etiudy Desk; po ponownym uruchomieniu katalog jest taki, jak został dostarczony.",
  "Removes every change made to the content on this computer, so the catalog reads as delivered.":"Usuwa wszystkie zmiany treści wprowadzone na tym komputerze, więc katalog wygląda tak, jak go dostarczono.",
  "Clear local changes?":"Wyczyścić zmiany lokalne?",
  "Eject catalog":"Odłącz katalog",
  "Catalog ejected":"Odłączono katalog",
  "Catalog ejected. Conversations closed: {N}.":"Odłączono katalog. Zamknięte rozmowy: {N}.",
  "Show in folder":"Pokaż w folderze",
  "Copy the path":"Kopiuj ścieżkę",
  "Delete {FILE}?":"Usunąć {FILE}?",
  "The file goes to the Recycle Bin.":"Plik trafi do Kosza.",
  "The file goes to the Trash.":"Plik trafi do Kosza.",
  "It is ejected first, and the file goes to the Recycle Bin.":"Najpierw zostanie odłączony, a plik trafi do Kosza.",
  "It is ejected first, and the file goes to the Trash.":"Najpierw zostanie odłączony, a plik trafi do Kosza.",
  "The changes made to it on this desk are kept, and come back if the catalog is loaded again.":"Zmiany wprowadzone w nim na tym stanowisku zostają i wrócą po ponownym wczytaniu katalogu.",
  "{FILE} is in the Recycle Bin.":"{FILE} jest w Koszu.",
  "{FILE} is in the Trash.":"{FILE} jest w Koszu.",
  "{FILE} could not be moved to the Recycle Bin, so it stays where it is.":"Nie udało się przenieść pliku {FILE} do Kosza, więc został na miejscu.",
  "{FILE} could not be moved to the Trash, so it stays where it is.":"Nie udało się przenieść pliku {FILE} do Kosza, więc został na miejscu.",
  "{TITLE} is off the list; its file is untouched.":"Katalog {TITLE} usunięto z listy; jego plik pozostaje bez zmian.",
  "Removed from the list; the file is untouched.":"Usunięto z listy; plik pozostaje bez zmian.",
  "Local changes cleared":"Wyczyszczono zmiany lokalne",
  "Load anyway":"Wczytaj mimo to",
  "Previous":"Poprzedni",
  /* Qualified because the tour already owns a plain "Next" and calls it Dalej; Previous has
     no such clash, so it stays plain rather than being qualified for symmetry alone. */
  "editor␟Next":"Następny",
  "Editor: previous":"Edytor: poprzedni",
  "Editor: next":"Edytor: następny",
  "In an editor: open the one before it":"W edytorze: otwiera poprzednią pozycję",
  "In an editor: open the one after it":"W edytorze: otwiera następną pozycję",
  "Editor: previous language":"Edytor: poprzedni język",
  "Switch between the desk and the editor":"Przełącz między odpowiedziami a edytorem",
  "A newer revision changed this reply while it was open. Save keeps what is written here, and Reset takes the new revision's.":"Nowa wersja zmieniła tę odpowiedź, gdy była otwarta. Zapisz zachowa to, co jest tutaj, a Przywróć weźmie treść z nowej wersji.",
  "This reply is no longer in the catalog, so nothing here can be saved. The text can still be copied.":"Tej odpowiedzi nie ma już w katalogu, więc niczego tu nie da się zapisać. Tekst można nadal skopiować.",
  "This reply is no longer in the catalog. Create adds it as your own.":"Tej odpowiedzi nie ma już w katalogu. Utwórz doda ją jako własną.",
  "This reply changed elsewhere while it was open. Save keeps what is written here; Cancel leaves the change made there.":"Ta odpowiedź zmieniła się gdzie indziej, gdy była otwarta. Zapisz zachowa to, co jest tutaj; Anuluj zostawi tamtą zmianę.",
  "A newer revision changed this scenario while it was open. Save keeps what is written here, and Reset takes the new revision's.":"Nowa wersja zmieniła tę sytuację, gdy była otwarta. Zapisz zachowa to, co jest tutaj, a Przywróć weźmie treść z nowej wersji.",
  "This scenario is no longer in the catalog, so nothing here can be saved. The text can still be copied.":"Tej sytuacji nie ma już w katalogu, więc niczego tu nie da się zapisać. Tekst można nadal skopiować.",
  "This scenario is no longer in the catalog. Create adds it as your own.":"Tej sytuacji nie ma już w katalogu. Utwórz doda ją jako własną.",
  "This scenario changed elsewhere while it was open. Save keeps what is written here; Cancel leaves the change made there.":"Ta sytuacja zmieniła się gdzie indziej, gdy była otwarta. Zapisz zachowa to, co jest tutaj; Anuluj zostawi tamtą zmianę.",
  "A newer revision changed this category while it was open. Save keeps what is written here, and Reset takes the new revision's.":"Nowa wersja zmieniła tę kategorię, gdy była otwarta. Zapisz zachowa to, co jest tutaj, a Przywróć weźmie treść z nowej wersji.",
  "This category is no longer in the catalog, so nothing here can be saved. The text can still be copied.":"Tej kategorii nie ma już w katalogu, więc niczego tu nie da się zapisać. Tekst można nadal skopiować.",
  "This category is no longer in the catalog. Create adds it as your own.":"Tej kategorii nie ma już w katalogu. Utwórz doda ją jako własną.",
  "This category changed elsewhere while it was open. Save keeps what is written here; Cancel leaves the change made there.":"Ta kategoria zmieniła się gdzie indziej, gdy była otwarta. Zapisz zachowa to, co jest tutaj; Anuluj zostawi tamtą zmianę.",
  "Moves the keyboard between the replies and an open editor":"Przenosi klawiaturę między odpowiedziami a otwartym edytorem",
  "Editor: next language":"Edytor: następny język",
  "In an editor: the language tab before this one":"W edytorze: poprzedni język",
  "In an editor: the language tab after this one":"W edytorze: następny język",
  "Switch the language being edited":"Przełącz edytowany język",
  "Edited replies this catalog does not have are kept as your own: {CARDS}.":"Zmienione odpowiedzi, których ten katalog nie ma, zostają jako własne: {CARDS}.",
  "Starred replies this catalog does not have are off your list: {CARDS}.":"Odpowiedzi z gwiazdką, których ten katalog nie ma, znikają z listy: {CARDS}.",
  "Save everything loaded now as a catalog file, your edits merged in":"Zapisuje wszystko, co wczytane, jako plik katalogu, razem z własnymi zmianami",
  "Load a catalog file from disk: it is read as data, never executed. It replaces what is loaded now, and nothing on disk changes.":"Wczytuje plik katalogu z dysku jako same dane, bez uruchamiania czegokolwiek. Zastępuje obecny katalog, a pliki na dysku zostają bez zmian.",
  "Reset Etiuda Desk":"Zresetuj Etiudę Desk",
  "Returns this desk to a fresh install. It signs this computer out first, so it will need to sign in again.":"Przywraca stanowisko do stanu po świeżej instalacji. Najpierw wylogowuje ten komputer, więc potem trzeba będzie zalogować się ponownie.",
  "Reset Etiuda Desk?":"Zresetować Etiudę Desk?",
  "Nothing was reset: another account's work is still in place on this computer, and a reset now would delete it. Etiuda Desk tries to put it aside each time it starts, so restarting it and resetting again may work.":"Niczego nie zresetowano: na tym komputerze nadal jest praca innego konta, a reset by ją teraz usunął. Etiuda Desk próbuje ją odłożyć przy każdym uruchomieniu, więc może pomóc ponowne uruchomienie programu i ponowny reset.",
  "The account's list of synced computers has just changed, so this computer is still on it and nothing was removed. Try again.":"Lista synchronizowanych komputerów tego konta właśnie się zmieniła, więc ten komputer nadal na niej jest i niczego nie usunięto. Wystarczy spróbować ponownie.",
  "Sending the latest changes…":"Wysyłanie najnowszych zmian…",
  "Type RESET to confirm.":"Do potwierdzenia trzeba wpisać RESET.",
  "Etiuda Desk is starting again as freshly installed.":"Etiuda Desk uruchamia się ponownie jak po świeżej instalacji.",
  "The reset of Etiuda Desk did not finish. A file is perhaps in use by another program: {PATH}.":"Reset Etiudy Desk nie został dokończony. Być może pliku używa inny program: {PATH}.",
  "The reset of Etiuda Desk did not finish. Could not be removed, perhaps in use by another program or an open folder: {PATH}.":"Reset Etiudy Desk nie został dokończony. Nie udało się usunąć elementów, których być może używa inny program albo otwarty folder: {PATH}.",
  "Trying again finishes it once the file is no longer in use; stopping it keeps this desk as it is now.":"Ponowna próba dokończy reset, gdy plik nie będzie już używany; przerwanie zostawi stanowisko w obecnym stanie.",
  "Trying again finishes it once they are closed; stopping it keeps this desk as it is now.":"Ponowna próba dokończy reset po ich zamknięciu; przerwanie zostawi stanowisko w obecnym stanie.",
  "Try again":"Spróbuj ponownie",
  "Stop the reset":"Przerwij reset",
  "Edit reply":"Edytuj odpowiedź",
  "Edit this scenario":"Edytuj tę sytuację",
  "hold Ctrl to edit, Shift to hide":"przytrzymany Ctrl edytuje, Shift ukrywa",
  "Edit scenario":"Edytuj sytuację",
  "Edit this category":"Edytuj tę kategorię",
  "Edit this category's names, icon and colour":"Edytuj nazwy, ikonę i kolor tej kategorii",
  "hold Ctrl to edit it":"przytrzymaj Ctrl, aby edytować",
  "Delete category":"Usuń kategorię",
  "Discard your changes and restore the catalog's category.":"Odrzuca zmiany i przywraca kategorię z katalogu.",
  "Nothing to discard - this matches the catalog.":"Wszystko jest zgodne z katalogiem.",
  "This is yours, so the catalog has no version to restore.":"To własna pozycja, więc katalog nie ma jej wersji do przywrócenia.",
  "Category reset":"Przywrócono kategorię z katalogu",
  "Delete this empty category":"Usuń tę pustą kategorię",
  "Edit category":"Edytuj kategorię",
  "Title":"Tytuł",
  "Icon":"Ikona",
  "Colour":"Kolor",
  "the greeting for the time of day":"powitanie dobrane do pory dnia",
  "the customer's name":"imię klienta",
  "the customer's first name, as written":"imię klienta bez odmiany",
  "the customer's full name":"imię i nazwisko klienta",
  "the name customers see":"nazwa, którą widzą klienci",
  "the initials of the name customers see":"inicjały nazwy, którą widzą klienci",
  "the role of the person on the chat":"rola osoby na czacie",
  "the chosen scenario, worded for a sentence":"wybrana sytuacja, w formie do zdania",
  "what was done, for internal comments":"co zostało zrobione, do komentarzy wewnętrznych",
  "the chosen scenario's name":"nazwa wybranej sytuacji",
  "words chosen by the time of day":"słowa dobrane do pory dnia",
  "filled by this catalog":"wypełnia je katalog",
  "words chosen by the customer's gender":"słowa dobrane do płci klienta",
  "In this catalog, for example:":"W tym katalogu na przykład:",
  "Now:":"Teraz:",
  "For example:":"Na przykład:",
  "For a customer named Anna Nowak:":"Gdy klientka nazywa się Anna Nowak:",
  "On this desk:":"Na tym stanowisku:",
  "Its options:":"Do wyboru:",
  "Write a plain z before it in Polish; Etiuda turns it into ze where needed.":"Wystarczy przed nią samo z: Etiuda sama zmieni je na ze, gdy trzeba.",
  "A scenario with no wording for a sentence puts its name here.":"Sytuacja bez formy do zdania wstawi tu swoją nazwę.",
  "A scenario with no name puts its wording for a sentence here.":"Sytuacja bez nazwy wstawi tu formę do zdania.",
  "Perhaps {SUGGESTED}, {WHAT}?":"Może chodzi o {SUGGESTED}, czyli {WHAT}?",
  "{TOKEN} is not a variable this catalog fills, so the customer would see it as typed, braces and all.":"Zmiennej {TOKEN} katalog nie wypełnia, więc klient zobaczyłby ją dosłownie, razem z nawiasami.",
  "{TOKEN} goes out exactly as typed":"{TOKEN} trafi do klienta dosłownie",
  "This catalog fills no variable by that name.":"Katalog nie ma zmiennej o tej nazwie.",
  "Change it to {SUGGESTED}":"Zamień na {SUGGESTED}",
  "Leave it as it is":"Zostaw tak, jak jest",
  "{TAB} still has the earlier text":"W karcie {TAB} jest jeszcze dawny tekst",
  "Copied in that language, the reply goes out as it was before this edit.":"Skopiowana w tym języku odpowiedź wyjdzie w dawnej postaci, bez tej zmiany.",
  "Open {TAB}":"Otwórz {TAB}",
  "{AT} of {ALL} · F8: next":"{AT} z {ALL} · F8: następna",
  "Changed to {SUGGESTED}. Still to answer: {N}. F8: next":"Zamieniono na {SUGGESTED}. Do rozstrzygnięcia: {N}. F8: następna",
  "Left as it is. Still to answer: {N}. F8: next":"Zostawiono bez zmian. Do rozstrzygnięcia: {N}. F8: następna",
  "Every finding is answered.":"Wszystkie uwagi są rozstrzygnięte.",
  "Finding: {HEADING}":"Uwaga: {HEADING}",
  "Finding {AT} of {ALL}: {HEADING}":"Uwaga {AT} z {ALL}: {HEADING}",
  "In a sentence":"W zdaniu, po \"z\"",
  "In the internal comment":"W komentarzu wewnętrznym",
  "Write the nominative or the instrumental":"Wpisz mianownik albo narzędnik",
  "Category name":"Nazwa kategorii",
  "Name":"Nazwa",
  "Editing":"Edycja",
  "Keywords":"S\u0142owa kluczowe",
  "1 word":"1 s\u0142owo",
  "{N} words":"s\u0142\u00f3w: {N}",
  "extra words for search":"dodatkowe słowa do wyszukiwania",
  "Sections":"Części",
  "What the team will look for":"Tego będzie szukać zespół",
  "Never sent to the customer":"Nigdy nie trafia do klienta",
  "Note for the team":"Notatka dla zespołu",
  "Write as the customer should read it":"Tak, jak ma to przeczytać klient",
  "Insert variable":"Wstaw zmienną",
  "Alternatives":"Warianty",
  "Steps":"Kroki",
  "Add an alternative":"Dodaj wariant",
  "Add a step":"Dodaj krok",
  "Its name":"Nazwa",
  "What this one is for":"Do czego służy",
  "Remove":"Usuń",
  "Alternative {N}":"Wariant {N}",
  "Step {N}":"Krok {N}",
  "As it goes to {NAME}":"Tak dotrze: {NAME}",
  "As it goes to the customer":"Tak dotrze do klienta",
  "alternative {AT} of {ALL}":"wariant {AT} z {ALL}",
  "The reply shows here as it is written.":"Tu widać odpowiedź w trakcie pisania.",
  "Where the reply stands among the others.":"Miejsce odpowiedzi wśród innych.",
  "What the customer writes about. The reply is offered under each one ticked.":"O czym pisze klient. Odpowiedź pojawia się przy każdej zaznaczonej.",
  "Offered after this one, in this order. The first four have a key.":"Podpowiadane po tej odpowiedzi, w tej kolejności. Cztery pierwsze mają klawisz.",
  "Words an agent might search for that are not in the reply itself.":"Słowa, których można szukać, a których nie ma w samej odpowiedzi.",
  "Layout and language":"Układ i język",
  "One text":"Jeden tekst",
  "One press copies all of it.":"Jedno naciśnięcie kopiuje całość.",
  "Several ways to say it. The agent picks one.":"Kilka sposobów. Konsultant wybiera jeden.",
  "Sent one after another. Each press copies the next.":"Wysyłane po kolei. Każde naciśnięcie kopiuje następny.",
  "Language":"Język",
  "The conversation's":"Język rozmowy",
  "As every other reply.":"Tak jak pozostałe odpowiedzi.",
  "Always {L}":"Zawsze {L}",
  "always {L}":"zawsze {L}",
  "one text":"jeden tekst",
  "steps, {N}":"kroki, {N}",
  "alternatives, {N}":"warianty, {N}",
  "No {L} text":"Brak tekstu: {L}",
  "not written yet":"brak tekstu",
  "none yet":"jeszcze brak",
  "Not saved yet":"Jeszcze niezapisane",
  "Saved":"Zapisano",
  "Create":"Utwórz",
  "Left empty, a language shows the first one's name.":"Puste pole pokazuje nazwę z pierwszego języka.",
  "Its replies suit every scenario: a greeting, a goodbye.":"Jej odpowiedzi pasują do każdej sytuacji: powitanie, pożegnanie.",
  "not named yet":"jeszcze bez nazwy",
  "own icon":"własna ikona",
  "automatic":"automatyczny",
  "Required":"Wymagane",
  "Delete this category":"Usuń tę kategorię",
  "Names":"Nazwy",
  "Names the scenario in the list. It fills {SCENARIO_NOMINATIVE}.":"Nazwa sytuacji na liście. Wypełnia {SCENARIO_NOMINATIVE}.",
  "Reads after \"help with\". It fills {SCENARIO_INSTRUMENTAL}.":"Czyta się po słowach \"pomoc z\". Wypełnia {SCENARIO_INSTRUMENTAL}.",
  "What was done, for an internal comment. It fills {ACTION}.":"Co zrobiono, do komentarza wewnętrznego. Wypełnia {ACTION}.",
  "Offered when this scenario is chosen. A press opens the reply's editor.":"Podpowiadane po wybraniu tej sytuacji. Naciśnięcie otwiera edytor odpowiedzi.",
  "No reply is linked yet. A reply is linked in its own editor, under Scenarios.":"Brak powiązanych odpowiedzi. Odpowiedź łączy się z sytuacją w edytorze odpowiedzi, w części Sytuacje.",
  "Required here or in the next field":"Wymagane tu lub w następnym polu",
  "Search scenarios":"Szukaj sytuacji",
  "No scenario has that name.":"Żadna sytuacja nie ma takiej nazwy.",
  "Add a reply: search by its title":"Dodaj odpowiedź: szukaj po tytule",
  "No reply has that title.":"Żadna odpowiedź nie ma takiego tytułu.",
  "Something is missing":"Czegoś brakuje",
  "Alternative removed":"Usunięto wariant",
  "Step removed":"Usunięto krok",
  "A category with this name already exists.":"Kategoria o tej nazwie już istnieje.",
  "Note":"Notatka",
  "Save changes":"Zapisz zmiany",
  "Discard changes":"Odrzuć zmiany",
  "Close without saving any change":"Zamknij bez zapisywania zmian",
  "Save this reply on this computer":"Zapisz tę odpowiedź na tym komputerze",
  "Save this scenario on this computer":"Zapisz tę sytuację na tym komputerze",
  "Discard your edits and restore the catalog wording.":"Odrzuca zmiany i przywraca treść z katalogu.",
  "Restore built-in quick facts":"Przywróć wbudowane szybkie fakty",
  "{KEY} is fixed and keeps its own meaning":"{KEY} to klawisz stały i zachowuje swoje znaczenie",
  "Saved {KEY}":"Zapisano {KEY}",
  "Saved {KEYS}. {COMMAND} has no shortcut now.":"Zapisano {KEYS}. Polecenie \"{COMMAND}\" nie ma teraz skrótu.",
  "Saved {KEYS}. {COMMAND} is back to {KEY}.":"Zapisano {KEYS}. Polecenie \"{COMMAND}\" ma znów skrót {KEY}.",
  "{KEY} is needed for typing, so it cannot be a shortcut, and nothing was changed. An F key, or a combination with Ctrl or Alt, will do.":"{KEY} jest potrzebny do pisania, więc nie może być skrótem, i nic nie zmieniono. Można wybrać klawisz F albo połączenie z Ctrl lub Alt.",
  "This key is needed for typing, so it cannot be a shortcut, and nothing was changed. An F key, or a combination with Ctrl or Alt, will do.":"Ten klawisz jest potrzebny do pisania, więc nie może być skrótem, i nic nie zmieniono. Można wybrać klawisz F albo połączenie z Ctrl lub Alt.",
  "{N} reply":"{N} odpowiedź",
  "{N} replies":"{N} odpowiedzi",
  "few␟{N} replies":"{N} odpowiedzi",
  "many␟{N} replies":"{N} odpowiedzi",
  "{N} text":"{N} tekst",
  "{N} texts":"{N} tekstów",
  "few␟{N} texts":"{N} teksty",
  "many␟{N} texts":"{N} tekstów",
  "{N} scenario":"{N} sytuacja",
  "{N} scenarios":"{N} sytuacji",
  "few␟{N} scenarios":"{N} sytuacje",
  "many␟{N} scenarios":"{N} sytuacji",
  "{N} category":"{N} kategoria",
  "{N} categories":"{N} kategorii",
  "few␟{N} categories":"{N} kategorie",
  "many␟{N} categories":"{N} kategorii",
  "{N} reply awaiting {LANG}":"{N} odpowiedź czeka na {LANG}",
  "{N} replies awaiting {LANG}":"{N} odpowiedzi czeka na {LANG}",
  "few␟{N} replies awaiting {LANG}":"{N} odpowiedzi czekają na {LANG}",
  "many␟{N} replies awaiting {LANG}":"{N} odpowiedzi czeka na {LANG}",
  "Copied {N} time on this computer":"Skopiowano {N} raz na tym komputerze",
  "Copied {N} times on this computer":"Skopiowano {N} razy na tym komputerze",
  "few␟Copied {N} times on this computer":"Skopiowano {N} razy na tym komputerze",
  "many␟Copied {N} times on this computer":"Skopiowano {N} razy na tym komputerze",
  "Copied {N} time in this browser":"Skopiowano {N} raz w tej przeglądarce",
  "Copied {N} times in this browser":"Skopiowano {N} razy w tej przeglądarce",
  "few␟Copied {N} times in this browser":"Skopiowano {N} razy w tej przeglądarce",
  "many␟Copied {N} times in this browser":"Skopiowano {N} razy w tej przeglądarce",
  "{CARDS} · {MACROS} · {INTENTS} · {CATEGORIES}":"{CARDS} · {MACROS} · {INTENTS} · {CATEGORIES}",
  "{MACROS} in {CARDS}, {CATEGORIES}":"{MACROS}, {CARDS}, {CATEGORIES}",
  "Exported {FILE} with {MACROS} in {CARDS}":"Wyeksportowano {FILE}: {MACROS}, {CARDS}",
  "Reply deleted":"Usunięto odpowiedź",
  "Undo":"Cofnij",
  "Take back what was just done, while its Undo button is on screen":"Cofa to, co przed chwilą zrobiono, dopóki widać przycisk Cofnij",
  "Changes not saved":"Nie zapisano zmian",
  "The team changed Quick facts you had edited. Your lines are kept under theirs.":"Zespół zmienił szybkie fakty edytowane na tym stanowisku. Własne wiersze są pod wierszami zespołu.",
  "The replies made without a catalog are kept. They come back when the catalog is ejected.":"Odpowiedzi utworzone bez katalogu zostają. Wrócą po odłączeniu katalogu.",
  "The scenarios made without a catalog are kept. They come back when the catalog is ejected.":"Sytuacje utworzone bez katalogu zostają. Wrócą po odłączeniu katalogu.",
  "The replies and scenarios made without a catalog are kept. They come back when the catalog is ejected.":"Odpowiedzi i sytuacje utworzone bez katalogu zostają. Wrócą po odłączeniu katalogu.",
  "Category added":"Dodano kategorię",
  "Category deleted":"Usunięto kategorię",
  "Category updated":"Zapisano zmiany w kategorii",
  "Scenario deleted":"Usunięto sytuację",
  "Scenario reset":"Przywrócono sytuację z katalogu",
  "Scenario not found":"Nie znaleziono sytuacji",
  "Scenario order reset":"Przywrócono kolejność sytuacji",
  "Scenario panel width reset":"Przywrócono szerokość panelu sytuacji",
  "Shown again":"Pokazano ponownie",
  "Tab cleared":"Wyczyszczono rozmowę",
  "Copy":"Kopiuj",
  "Copy the {LANG} version":"Kopiuj wersję {LANG}",
  "Show the note":"Pokaż notatkę",
  "Fold every group":"Zwiń wszystkie grupy",
  "Unfold every group":"Rozwiń wszystkie grupy",
  "Pick this scenario":"Wybierz tę sytuację",
  "Drop this scenario":"Odznacz tę sytuację",
  "Pick it with the others":"Dodaj ją do wybranych",
  "Show only this category":"Pokaż tylko tę kategorię",
  "Show every category":"Pokaż wszystkie kategorie",
  "Add it to the filter":"Dodaj ją do filtra",
  "Take it out of the filter":"Usuń ją z filtra",
  "Close this tab":"Zamknij tę rozmowę",
  "Close the other tabs":"Zamknij pozostałe rozmowy",
  "Reopen the last closed tab":"Przywróć ostatnio zamkniętą rozmowę",
  "Quit Etiuda Desk":"Zakończ Etiudę Desk",
  "Close Etiuda Desk?":"Zamknąć Etiudę Desk?",
  "Quit Etiuda Desk?":"Zakończyć Etiudę Desk?",
  "Quit ##button":"Zakończ",
  "A conversation in progress will be lost.":"Trwająca rozmowa zostanie utracona.",
  "Conversations in progress will be lost: {N}.":"Trwające rozmowy zostaną utracone: {N}.",
  "Unsaved changes in the open editor will be lost.":"Niezapisane zmiany w otwartym edytorze zostaną utracone.",
  "Unsaved changes in {N} editors will be lost.":"Niezapisane zmiany w {N} edytorach zostaną utracone.",
  "Ends Etiuda Desk completely, not to the tray":"Kończy działanie Etiudy Desk całkowicie, bez chowania do zasobnika",
  "Copy the report: counts and environment only, never your content":"Skopiuj raport: tylko liczby i dane o środowisku, nigdy treść odpowiedzi",
  "All tabs closed":"Zamknięto wszystkie rozmowy",
  "Press Esc again to close all tabs":"Ponowne naciśnięcie Esc zamknie wszystkie rozmowy",
  "No scenario chosen":"Nie wybrano sytuacji",
  "Press the new shortcut (Esc to cancel, Ctrl+Backspace for the default)":"Oczekiwanie na nowy skrót (Esc anuluje, Ctrl+Backspace przywraca domyślny)",
  "Built-in quick facts restored":"Przywrócono wbudowane szybkie fakty",
  "Selecting the text on the reply and pressing Ctrl+C copies this one; the browser kept the clipboard closed.":"Ten tekst można skopiować, zaznaczając go w odpowiedzi i naciskając Ctrl+C; przeglądarka nie dała dostępu do schowka.",
  "Selecting the text on the reply and pressing Ctrl+C copies this one; the clipboard would not take it just now.":"Ten tekst można skopiować, zaznaczając go w odpowiedzi i naciskając Ctrl+C; schowek tym razem go nie przyjął.",
  "Export is ready once the catalog holds a reply.":"Eksport będzie możliwy, gdy w katalogu pojawią się odpowiedzi.",
  "Changes since {TIME} are not saved.":"Zmiany od {TIME} nie są zapisane.",
  "Etiuda Desk cannot write {FILE}, so they last only until it closes. The next save that succeeds writes them all.":"Etiuda Desk nie może zapisać pliku {FILE}, więc zmiany przetrwają tylko do jej zamknięcia. Pierwszy udany zapis utrwali je wszystkie.",
  "This browser is refusing to store them, perhaps because its storage is full, so they last only until this tab closes.":"Przeglądarka nie przyjmuje ich do pamięci, być może z braku miejsca, więc przetrwają tylko do zamknięcia tej karty.",
  "Your changes are saved again.":"Zmiany są już bezpiecznie zapisane.",
  "Changes made on another computer have arrived.":"Dotarły zmiany z innego komputera.",
  "Etiuda Desk could not read its saved file.":"Etiuda Desk nie mogła odczytać swojego pliku z zapisanymi danymi.",
  "The file is kept unchanged at {FILE}, and Etiuda Desk has opened the copy saved {TIME}.":"Plik został odłożony bez zmian jako {FILE}, a Etiuda Desk otworzyła kopię zapisaną {TIME}.",
  "The file is kept unchanged at {FILE}, and Etiuda Desk has started afresh.":"Plik został odłożony bez zmian jako {FILE}, a Etiuda Desk zaczęła od nowa.",
  "Only the note of what to bring back from last time could not be read; everything else opened as it was. The unreadable copy is kept at {FILE}.":"Nie udało się odczytać jedynie zapisu tego, co przywrócić z poprzedniej sesji; wszystko inne otwarto bez zmian. Nieczytelna kopia jest w pliku {FILE}.",
  "This desk's settings were saved by Etiuda Desk {VERSION} or newer, so this version leaves them untouched and does not start over.":"Ustawienia tego stanowiska zapisała Etiuda Desk w wersji {VERSION} lub nowszej, więc ta wersja zostawia je nietknięte i nie zaczyna od nowa.",
  "Installing Etiuda Desk {VERSION} or newer opens them as they were.":"Po zainstalowaniu Etiudy Desk w wersji {VERSION} lub nowszej otworzą się bez zmian.",
  "This desk's settings were saved by a newer Etiuda Desk, so this version leaves them untouched and does not start over.":"Ustawienia tego stanowiska zapisała nowsza wersja Etiudy Desk, więc ta wersja zostawia je nietknięte i nie zaczyna od nowa.",
  "Installing the newest Etiuda Desk opens them as they were.":"Po zainstalowaniu najnowszej wersji Etiudy Desk otworzą się bez zmian.",
  "Could not save the catalog, perhaps because the browser's storage is full.":"Nie udało się zapisać katalogu; możliwe, że pamięć przeglądarki jest pełna.",
  "Could not save the catalog file, because Etiuda Desk cannot write {FILE}.":"Nie udało się zapisać pliku katalogu: Etiuda Desk nie może zapisywać do {FILE}.",
  "This browser is not storing anything, so a catalog cannot be kept here":"Ta przeglądarka niczego nie zapisuje, więc nie można tu zachować katalogu",
  "Copy report":"Kopiuj raport",
  "Link copied":"Skopiowano link",
  "Report copied":"Skopiowano raport",
  "Nothing here yet.":"Jeszcze nic tu nie ma.",
  "Empty.":"Pusto.",
  "No categories.":"Brak kategorii.",
  "No scenarios.":"Brak sytuacji.",
  "No scenarios available.":"Brak dostępnych sytuacji.",
  "No category":"Bez kategorii",
  "This version of Etiuda Desk, what is new in it, and its licence":"Ta wersja Etiudy Desk, jej nowości i licencja",
  "Interface language, appearance and keyboard shortcuts":"Język interfejsu, wygląd i skróty klawiszowe",
  "Hide the category bar until Ctrl is held":"Ukryj pasek kategorii do czasu przytrzymania Ctrl",
  "Hide the scenario panel; its chips then appear on the first reply that fills in the scenario":"Ukryj panel sytuacji; przyciski sytuacji pojawią się wtedy na pierwszej odpowiedzi, do której trafia sytuacja",
  "your name":"Twoje imię",
  "customer's name (genitive)":"imię klienta (dopełniacz)",
  "customer's name (nominative)":"imię klienta (mianownik)",
  "No scenarios yet.":"Nie ma jeszcze żadnych sytuacji.",
  "Search scenarios and replies":"Wyszukiwanie sytuacji i odpowiedzi",
  "Search":"Szukaj",
  "One search: scenarios rank in the panel, replies filter below":"Jedno wyszukiwanie: sytuacje szeregują się w panelu, a odpowiedzi poniżej są filtrowane",
  "<kbd>Enter</kbd> to choose<span class='ph-dot'>·</span><kbd>Ctrl</kbd>+<kbd>Enter</kbd> for several":"<kbd>Enter</kbd> wybiera<span class='ph-dot'>·</span><kbd>Ctrl</kbd>+<kbd>Enter</kbd> wybiera kilka",

  "EN":"EN",
  "PL":"PL",
  "Etiuda Desk":"Etiuda Desk",
  "Etiuda catalog file":"Plik katalogu Etiudy",
  "Ready replies, beside any chat":"Gotowe odpowiedzi, obok każdego czatu",
  "Menu":"Menu",
  "Replies, the scenario panel and the category bar":"Odpowiedzi, panel sytuacji i pasek kategorii",
  "More tools":"Więcej narzędzi",
  "The tools this window is too narrow to show":"Narzędzia, na które to okno jest za wąskie",
  "Quick facts":"Szybkie fakty",
  "Fees, deadlines and limits":"Opłaty, terminy i limity",
  "Switch between the light and dark themes":"Przełącz między motywem jasnym a ciemnym",
  "Switch reply language":"Przełącz język odpowiedzi",
  "The language the replies are shown in, kept per tab":"Język, w którym pokazywane są odpowiedzi, osobno dla każdej rozmowy",
  "Show English replies":"Pokaż odpowiedzi po angielsku",
  "Show Polish replies":"Pokaż odpowiedzi po polsku",
  "Show {LANG} replies":"Pokaż odpowiedzi: {LANG}",
  "English replies":"Odpowiedzi po angielsku",
  "Polish replies":"Odpowiedzi po polsku",
  "{LANG} replies":"Odpowiedzi: {LANG}",
  "Showing {LANG} replies; click or press {KEY} for {NEXT}":"Widoczne odpowiedzi: {LANG}; kliknięcie albo {KEY} przełącza na {NEXT}",
  "Showing English replies; click or press {KEY} for Polish":"Widoczne odpowiedzi po angielsku; kliknięcie albo {KEY} przełącza na polski",
  "Showing Polish replies; click or press {KEY} for English":"Widoczne odpowiedzi po polsku; kliknięcie albo {KEY} przełącza na angielski",
  "Scroll tabs left":"Przewiń rozmowy w lewo",
  "Scroll tabs right":"Przewiń rozmowy w prawo",
  "Open tabs":"Otwarte karty",
  "All open tabs":"Wszystkie otwarte karty",
  "One tab for each customer, each with its own name, scenario, role and categories":"Osobna rozmowa dla każdego klienta, z własnym imieniem, sytuacją, rolą i kategoriami",
  "Click to switch, or drag to reorder":"Kliknięcie przełącza, przeciąganie zmienia kolejność",
  "The name customers see, and the language Etiuda Desk's own buttons and menus are written in":"Nazwa, którą widzą klienci, i język przycisków oraz menu samej Etiudy Desk",
  "The customer's name as the chat gives it. Replies use the first name.":"Imię i nazwisko klienta w postaci z czatu. W odpowiedziach używane jest samo imię.",
  "role":"rola",
  "The role of the person on the chat, for internal comments":"Rola osoby na czacie, do komentarzy wewnętrznych",
  "Scenario list":"Lista sytuacji",
  "Click to pick, again to clear, and hold Ctrl for several":"Kliknięcie wybiera, ponowne odznacza; z Ctrl można wybrać kilka",
  "Scenario:":"Sytuacja:",
  "Clear":"Wyczyść",
  "Clear customer's name":"Wyczyść imię klienta",
  "Clear scenarios":"Wyczyść sytuacje",
  "Clear all selected scenarios":"Wyczyść wszystkie wybrane sytuacje",
  "All categories":"Wszystkie kategorie",
  "Show all categories; double-click to reset their order":"Pokazuje wszystkie kategorie; dwukrotne kliknięcie przywraca ich kolejność",
  "Filter by category; a green ring marks one that relates to the chosen scenario":"Filtruj według kategorii; zielona obwódka oznacza kategorię powiązaną z wybraną sytuacją",
  "Filter by category; a green ring marks one that relates to the chosen scenario; {KEY} to show every row":"Filtruj według kategorii; zielona obwódka oznacza kategorię powiązaną z wybraną sytuacją, a {KEY} pokazuje wszystkie rzędy",
  "Supporting category":"Kategoria wspierająca",
  "Linked to the selected scenario":"Powiązana z wybraną sytuacją",
  "Hover here or hold Ctrl to show the scenario panel":"Najechanie tutaj lub przytrzymany Ctrl pokazuje panel sytuacji",
  "Keep the panel docked even on a narrow window":"Utrzymuje panel zadokowany nawet przy wąskim oknie",
  "Lock the scenario panel open":"Zablokuj panel sytuacji",
  "Double-click to reset the scenario order":"Dwukrotne kliknięcie przywraca kolejność sytuacji",
  "Drag to reorder":"Przeciągnij, aby zmienić kolejność",
  "Drag to reorder, or onto a category to move it there":"Przeciągnięcie zmienia kolejność, a upuszczenie na kategorii przenosi tam odpowiedź.",
  "Dragging waits for the catalog's order: a third click on the sorted heading brings it back.":"Przeciąganie wraca razem z kolejnością z katalogu, którą przywraca trzecie kliknięcie posortowanego nagłówka.",
  "Click to copy":"Kliknięcie kopiuje",
  "Click to copy full URL":"Kliknięcie kopiuje pełny adres",
  "Click to copy the address":"Kliknięcie kopiuje adres",
  "Click to copy, or drag to reorder these":"Kliknięcie kopiuje, przeciąganie zmienia kolejność",

  "Show this reply again":"Pokaż tę odpowiedź ponownie",
  "Hide this scenario":"Ukryj tę sytuację",
  "Hide this scenario: it greys out and drops to the bottom":"Ukryj tę sytuację: trafi, wyszarzona, na koniec listy",
  "Show this scenario again":"Pokaż tę sytuację ponownie",
  "Favourite":"Ulubiona",
  "Edit this reply":"Edytuj tę odpowiedź",
  "Open the full editor":"Otwórz pełny edytor",
  "Edit quick facts":"Edytuj szybkie fakty",
  "Edit quick facts text":"Edytuj treść szybkich faktów",
  "Close this screen":"Zamknij ten ekran",
  "Close this editor":"Zamknij ten edytor",
  "Minimise this editor":"Zminimalizuj ten edytor",
  "Bring back the minimised editor":"Przywróć zminimalizowany edytor",
  "Bring back the minimised editors":"Przywróć zminimalizowane edytory",
  "Choose a minimised editor":"Wybierz zminimalizowany edytor",
  "Its unsaved changes are kept":"Jego niezapisane zmiany są zachowane",
  "Unsaved changes in them are kept":"Niezapisane zmiany w nich są zachowane",
  "Back":"Wstecz",
  "Next":"Dalej",
  "Done":"Gotowe",
  "This looks wrong":"Coś się nie zgadza",
  "Sent to the team leader":"Przekazano liderowi zespołu",
  "Take it back":"Wycofaj",
  "With the team leader":"U lidera zespołu",
  "Waiting to be sent":"Czeka na wysłanie",
  "Add a note":"Dodaj notatkę",
  "{NAME} shared a reply with you":"{NAME} udostępnia odpowiedź",
  "1 of {N}":"1 z {N}",
  "Shared with you: {N}":"Udostępnione: {N}",
  "Keep as my own":"Zachowaj jako własną",
  "Not kept: it could not be saved on this computer.":"Nie zachowano: nie udało się zapisać na tym komputerze.",
  "Kept as your own: {TITLE}":"Zachowano jako własną: {TITLE}",
  "Declined: {TITLE}":"Odrzucono: {TITLE}",
  "Each person gets a copy to keep or decline.":"Każda osoba dostaje kopię, którą zachowa albo odrzuci.",
  "Nobody by this name":"Nie ma takiej osoby",
  "Add a line (optional)":"Dodaj wiadomość (nieobowiązkowo)",
  "Send to {N}":"Wyślij do {N}",
  "Sending…":"Wysyłanie…",
  "Send":"Wyślij",
  "Sent":"Wysłano",
  "Has too many shared replies waiting":"Ma za dużo oczekujących odpowiedzi",
  "No longer on the team":"Nie jest już w zespole",
  "Not sent: no connection":"Nie wysłano: brak połączenia",
  "Paraphrase this reply":"Sparafrazuj tę odpowiedź",
  "Or say how":"Albo własnymi słowami",
  "Go":"Dalej",
  "As described":"Zgodnie z opisem",
  "Making it shorter…":"Skracanie…",
  "Making it friendlier…":"Dodawanie życzliwości…",
  "Making it more natural…":"Szukanie naturalnych słów…",
  "Making it more compassionate…":"Dodawanie empatii…",
  "Making it more formal…":"Szukanie oficjalnych słów…",
  "Rewriting it as described…":"Zmiana zgodnie z opisem…",
  "not saved":"niezapisane",
  "Another try":"Jeszcze raz",
  "Saved as your wording: {TITLE}":"Zapisano własną treść: {TITLE}",
  "Too long to paraphrase: the limit is 4000 characters.":"Tekst jest za długi do sparafrazowania. Limit to 4000 znaków.",
  "The paraphrasing service is busy. Try again in a moment.":"Usługa parafrazowania jest zajęta. Można spróbować za chwilę.",
  "The result lost a name or a part of the reply, so it is not shown.":"Wynik zgubił imię albo część odpowiedzi, więc nie jest pokazany.",
  "Paraphrasing is not available now.":"Parafrazowanie jest teraz niedostępne.",
  "The paraphrasing service did not answer.":"Usługa parafrazowania nie odpowiedziała.",
  "Note to the team leader":"Notatka do lidera zespołu",
  "The answer is shown under the reply.":"Wynik zgłoszenia pojawi się pod tą odpowiedzią.",
  "What looks wrong? (optional)":"Co się nie zgadza? (nieobowiązkowo)",
  "Taken back from the team leader":"Wycofano od lidera zespołu",
  "Not sent: 100 of your flags still wait for an answer.":"Nie wysłano: 100 zgłoszeń czeka jeszcze na odpowiedź.",
  "Not sent: the flag could not be saved on this computer.":"Nie wysłano: nie udało się zapisać zgłoszenia na tym komputerze.",
  "The note was not saved: this computer refused it. The flag itself was sent.":"Nie zapisano notatki na tym komputerze. Samo zgłoszenie zostało wysłane.",
  "The note was not sent: the team leader has already answered.":"Nie wysłano notatki: lider zespołu już odpowiedział.",
  "Change the note":"Zmień notatkę",
  "The team leader has corrected this reply.":"Lider zespołu poprawił tę odpowiedź.",
  "The catalog's author has changed this reply.":"Autor katalogu zmienił tę odpowiedź.",
  "The team leader has looked and left it as it is.":"Lider zespołu sprawdził i zostawił bez zmian.",
  "The catalog's author has looked and left it as it is.":"Autor katalogu sprawdził i zostawił bez zmian.",
  "The team leader has passed this on to the catalog's author.":"Lider zespołu przekazał to autorowi katalogu.",
  "The team no longer uses this catalog, so this will not be answered.":"Zespół nie korzysta już z tego katalogu, więc nie będzie odpowiedzi.",
  "The change could not be saved on this computer, so the flag was not withdrawn. If it was already sent, the team leader still sees it.":"Nie udało się zapisać zmiany na tym komputerze, więc zgłoszenia nie wycofano. Jeśli zostało już wysłane, lider zespołu nadal je widzi.",
  "Save":"Zapisz",
  "Cancel":"Anuluj",
  "Delete":"Usuń",
  "Reset":"Przywróć",
  "Export":"Eksportuj",
  "Not now":"Nie teraz",
  "Welcome":"Witamy",
  "Skip tour":"Pomiń przewodnik",
  "Library…":"Biblioteka…",
  "Settings…":"Ustawienia…",
  "Show tour…":"Pokaż przewodnik…",
  "Continue the tour ({N} of {OF})":"Wróć do przewodnika (krok {N} z {OF})",
  "tour␟{N} of {OF}":"{N}\u00a0z\u00a0{OF}",
  "Step {N} of {OF}":"Krok\u00a0{N}\u00a0z\u00a0{OF}",
  "About Etiuda Desk":"O Etiudzie Desk",
  "Hide scenario panel":"Ukryj panel sytuacji",
  "Show scenario panel":"Pokaż panel sytuacji",
  "Hide categories":"Ukryj kategorie",
  "Show categories":"Pokaż kategorie",
  "Settings":"Ustawienia",
  "AI":"AI",
  "The built-in model is not available on this computer.":"Wbudowany model nie jest dostępny na tym komputerze.",
  "Suggestions and search by meaning":"Propozycje i wyszukiwanie według znaczenia",
  "{HOST} cannot be reached, so the built-in model ranks on this computer.":"Nie udało się połączyć z {HOST}, więc kolejność ustala model wbudowany na tym komputerze.",
  "{HOST} cannot be reached, so search and suggestions match words only.":"Nie udało się połączyć z {HOST}, więc wyszukiwanie i propozycje dopasowują tylko słowa.",
  "{HOST} is refusing the requests, so the built-in model ranks on this computer.":"{HOST} odrzuca zapytania, więc kolejność ustala model wbudowany na tym komputerze.",
  "{HOST} is refusing the requests, so search and suggestions match words only.":"{HOST} odrzuca zapytania, więc wyszukiwanie i propozycje dopasowują tylko słowa.",
  "The model that suggests scenarios and searches by meaning, and what it does on this computer.":"Model, który proponuje sytuacje i szuka według znaczenia, oraz to, co robi na tym komputerze.",
  "Uses":"Zastosowania",
  "Runs":"Działa",
  "Does":"Robi",
  "Switched off":"Wyłączony",
  "Ready, on this computer":"Gotowy, na tym komputerze",
  "Ready, at {HOST}":"Gotowy, pod adresem {HOST}",
  "{N} million":"{N} mln",
  "{BITS}-bit, {PARAMS} parameters, built into Etiuda Desk":"{BITS}-bitowy, {PARAMS} parametrów, wbudowany w Etiudę Desk",
  "{MAKER}. Converted for Etiuda Desk on {DATE}.":"{MAKER}. Przekonwertowany dla Etiudy Desk: {DATE}.",
  "The model runs on this computer's processor.":"Model działa na procesorze tego komputera.",
  "{SIZE}, inside the installer":"{SIZE}, w instalatorze",
  "{N}+ languages, English and Polish among them":"Ponad {N} języków, w tym angielski i polski",
  "Ranks by meaning. Writes no text.":"Układa według znaczenia. Nie pisze tekstu.",
  "{SERVICE}, the organisation's own service":"{SERVICE}, usługa własna organizacji",
  "At {HOST}, not on this computer.":"Pod adresem {HOST}, nie na tym komputerze.",
  "Every setting at its default.":"Wszystkie ustawienia mają wartości domyślne.",
  "Preparing the catalog for search by meaning; word search works meanwhile.":"Trwa przygotowanie katalogu do wyszukiwania według znaczenia; w tym czasie działa wyszukiwanie po słowach.",
  "Off, it matches words only.":"Wyłączone dopasowuje tylko słowa.",
  /* The organisation's model (board 992): the copywriter's words, but for the lines marked as placeholders. */
  "The model that ranks search and suggestions":"Model, który ustala kolejność wyszukiwania i propozycji",
  "Suggestions and search by meaning are off.":"Propozycje i wyszukiwanie według znaczenia są wyłączone.",
  "Suggestions and search send text to {HOST}, as the organisation has set.":"Propozycje i wyszukiwanie wysyłają tekst do {HOST}, zgodnie z ustawieniem organizacji.",
  "Suggestions and search work on this computer.":"Propozycje i wyszukiwanie działają na tym komputerze.",
  "Group Policy names an AI service setting Etiuda Desk cannot use, so it is ignored: {NAME}":"Zasady grupy ustawiają dla usługi AI wartość, której Etiuda Desk nie może użyć, więc zostaje pominięta: {NAME}",
  "Another OpenAI-compatible service":"Usługa zgodna z OpenAI",
  "Model":"Model",
  "Key":"Klucz",
  "organisation's model too slow to reorder":"model organizacji zbyt wolny, by zmieniać kolejność",
  "{HOST} usually takes more than 4 seconds to answer, too long to reorder a list already being read, so the built-in model's order stands, and the desk still sends one query a minute to {HOST}.":"{HOST} na ogół odpowiada dłużej niż 4 sekundy, za długo, by zmieniać kolejność listy, która jest już czytana, więc zostaje kolejność modelu wbudowanego, a stanowisko nadal wysyła do {HOST} jedno zapytanie na minutę.",
  "{HOST} usually takes more than 4 seconds to answer, too long to reorder a list already being read, so the word matches' order stands, and the desk still sends one query a minute to {HOST}.":"{HOST} na ogół odpowiada dłużej niż 4 sekundy, za długo, by zmieniać kolejność listy, która jest już czytana, więc zostaje kolejność dopasowań słów, a stanowisko nadal wysyła do {HOST} jedno zapytanie na minutę.",
  "The organisation has set an AI service key without naming the service, so it cannot be used. Its IT department can name it.":"Organizacja ustawiła klucz usługi AI bez wskazania usługi, więc nie można z niej korzystać. Może ją wskazać dział IT organizacji.",
  "organisation's model":"model organizacji",
  "The organisation's model at {HOST} ranks the search and the suggestions. The search text, the selected message the suggestions are made from, and up to 12 short pieces of the replies being ranked are sent there.":"Model organizacji pod adresem {HOST} ustala kolejność wyszukiwania i propozycji. Trafia tam tekst wyszukiwania, zaznaczona wiadomość, z której powstają propozycje, i najwyżej 12 krótkich fragmentów porządkowanych odpowiedzi.",
  "At your press, the text to paraphrase, correct or translate and the instruction go there too.":"Po kliknięciu trafiają tam też tekst do sparafrazowania, poprawienia albo przetłumaczenia i polecenie.",
  "organisation's model not answering, built-in model ranking":"model organizacji nie odpowiada, kolejność ustala model wbudowany",
  "{HOST} has not answered three times in a row, so the built-in model ranks on this computer, sending nothing, and the desk asks {HOST} again in a minute.":"{HOST} nie odpowiedział trzy razy z rzędu, więc kolejność ustala model wbudowany na tym komputerze, niczego nie wysyłając, a stanowisko zapyta {HOST} ponownie za minutę.",
  "organisation's model not answering, word matches only":"model organizacji nie odpowiada, tylko dopasowanie słów",
  "{HOST} has not answered three times in a row, so the search matches words alone, and the desk asks {HOST} again in a minute.":"{HOST} nie odpowiedział trzy razy z rzędu, więc wyszukiwanie dopasowuje tylko słowa, a stanowisko zapyta {HOST} ponownie za minutę.",
  // placeholder: the copywriter's, this line, which her words do not cover
  "General":"Ogólne",
  "Notifications":"Powiadomienia",
  "Notifications from Etiuda Desk, also while its window is closed.":"Powiadomienia od Etiudy Desk, także gdy jej okno jest zamknięte.",
  "A new catalog arrives from the team":"Od zespołu przychodzi nowy katalog",
  "Show what changed":"Pokaż zmiany",
  "A new catalog from {LEAD}":"Nowy katalog od lidera zespołu: {LEAD}",
  "A new catalog from the team leader":"Nowy katalog od lidera zespołu",
  "{CATALOG} is in the Library, ready to open.":"{CATALOG} jest w Bibliotece i można go otworzyć.",
  "About":"O programie",
  "Search settings":"Szukaj w ustawieniach",
  "All settings":"Wszystkie ustawienia",
  "Every setting Etiuda Desk has, on one page.":"Wszystkie ustawienia Etiudy Desk na jednej stronie.",
  "All sections":"Wszystkie sekcje",
  "Every section of the Library, on one page.":"Wszystkie sekcje Biblioteki na jednej stronie.",
  "As the desk will look":"Tak będzie wyglądać stanowisko",
  "A drawing that follows these settings as they change.":"Rysunek zmienia się razem z tymi ustawieniami.",
  "Opens this section alone":"Otwiera tylko tę sekcję",
  "Needs a team":"Wymaga zespołu",
  "Needs a catalog":"Wymaga katalogu",
  "No setting matches this search.":"Żadne ustawienie nie pasuje do tego wyszukiwania.",
  "Search maintenance":"Szukaj w Konserwacji",
  "Nothing in Maintenance matches this search.":"Nic w Konserwacji nie pasuje do tego wyszukiwania.",
  "Open":"Otwórz",
  "Starting and closing":"Uruchamianie i zamykanie",
  "Start with Windows":"Uruchamiaj razem z systemem Windows",
  "Etiuda Desk starts in the tray when this Windows account signs in.":"Etiuda Desk uruchamia się w zasobniku po zalogowaniu do tego konta Windows.",
  "Start on signing in":"Uruchamiaj po zalogowaniu",
  "Etiuda Desk opens each time this account signs in to the desktop.":"Etiuda Desk otwiera się przy każdym logowaniu na to konto.",
  "When the window closes":"Po zamknięciu okna",
  "Stay in the tray":"Zostaje w zasobniku",
  "Quit":"Kończy działanie",
  "Closing the window will quit Etiuda Desk.":"Zamknięcie okna zakończy działanie Etiudy Desk.",
  "In the tray, Etiuda Desk still answers its shortcut and shows notifications.":"W zasobniku Etiuda Desk nadal reaguje na swój skrót i pokazuje powiadomienia.",
  "The app's appearance and animations.":"Wygląd i animacje programu.",
  "Every shortcut, and how to change it.":"Wszystkie skróty i sposób ich zmiany.",
  "What the app tells you, also while its window is closed.":"O czym program powiadamia, także gdy jego okno jest zamknięte.",
  "The team this desk is on, and how its changes reach the team.":"Zespół tego stanowiska i sposób, w jaki jego zmiany trafiają do zespołu.",
  "Putting settings back, and what the app keeps on this computer.":"Przywracanie ustawień i to, co program przechowuje na tym komputerze.",
  "The version, what is new in it, and the licence.":"Wersja, jej nowości i licencja.",
  "A shortcut can be an F key or a combination with Ctrl or Alt. Keys used for typing cannot be shortcuts, and the keys Etiuda Desk needs are marked as fixed.":"Skrótem może być klawisz F albo połączenie z Ctrl lub Alt. Klawisze używane do pisania nie mogą być skrótami, a klawisze potrzebne Etiudzie Desk są oznaczone jako stałe.",
  "Restores every setting to its default.":"Przywraca domyślne wartości wszystkich ustawień.",
  "Computer details and recovery tools.":"Dane komputera i narzędzia naprawcze.",
  "Readings":"Odczyty",
  "Last start":"Ostatnie uruchomienie",
  "Last crash":"Ostatnia awaria",
  "Saving":"Zapisywanie",
  "saved {TIME}":"zapisano {TIME}",
  "servers reachable":"serwery osiągalne",
  "servers out of reach":"serwery nieosiągalne",
  "synced {TIME}":"zsynchronizowano {TIME}",
  "The language of the buttons and menus, not of the replies: those follow EN|PL in the header":"Język przycisków i menu, nie odpowiedzi: ich język zmienia przełącznik EN|PL w nagłówku",
  "Appearance":"Wygląd",
  "Theme":"Motyw",
  "Light":"Jasny",
  "Dark":"Ciemny",
  "System":"Systemowy",
  "System follows your computer's own setting.":"Systemowy: zgodnie z ustawieniem tego komputera.",
  "Animations":"Animacje",
  "Size":"Rozmiar",
  "The size of everything in Etiuda Desk.":"Rozmiar wszystkich elementów Etiudy Desk.",
  "Default (Ctrl+0)":"Domyślny (Ctrl+0)",
  "Transitions, slides, and the replies re-sorting themselves. Switches itself off when your system asks for reduced motion.":"Przejścia, przesunięcia i przestawianie się odpowiedzi. Ustawienie wyłącza się samo, gdy system prosi o ograniczenie ruchu.",
  "Keyboard shortcuts":"Skróty klawiszowe",
  "Back to the default":"Przywrócono domyślny skrót",
  "Type a word to find a reply":"Tu można wpisać słowo z szukanej odpowiedzi",
  "Replies":"Odpowiedzi",
  "Texts":"Teksty",
  "The reply copied last":"Ostatnio skopiowana odpowiedź",
  "Texts: {N}":"Teksty: {N}",
  "Texts: {SHOWN} of {N}":"Teksty: {SHOWN} z {N}",
  "Etiuda fills the reply in for this conversation":"Etiuda dopasuje odpowiedź do tej rozmowy",
  "Click to switch replies to the next language":"Kliknięcie przełącza odpowiedzi na następny język",
  "{KEY} takes it":"{KEY} wybiera",
  "{KEY}: {LANG}":"{KEY}: {LANG}",
  "{KEY} closes":"{KEY} zamyka",
  "Pasted":"Wklejono",
  "Copied, press Ctrl+V":"Skopiowano: Ctrl+V wklei odpowiedź",
  "{KEYS} belongs to another program just now.":"{KEYS} należy teraz do innego programu.",
  "A combination of Etiuda Desk's own, chosen in Settings, opens Quick replies over any window.":"Własna kombinacja Etiudy Desk, wybrana w Ustawieniach, otwiera Szybkie odpowiedzi nad dowolnym oknem.",
  "Choose a combination":"Wybierz kombinację",
  "The replies beside the pointer, over any program: {KEYS} brings them from anywhere, and Settings is where the combination is changed.":"Odpowiedzi obok wskaźnika, nad każdym programem: kombinacja {KEYS} przywołuje je z dowolnego miejsca, a zmienić ją można w Ustawieniach.",
  "The replies beside the pointer, over any program; a combination that brings them from anywhere is chosen in Settings.":"Odpowiedzi obok wskaźnika, nad każdym programem; kombinację, która przywoła je z dowolnego miejsca, wybiera się w Ustawieniach.",
  "A conversation":"Rozmowa",
  "The next steps are about a conversation. Click a conversation's tab to carry on.":"Kolejne kroki dotyczą rozmowy. Proszę kliknąć kartę rozmowy, aby przejść dalej.",
  "Quick replies":"Szybkie odpowiedzi",
  "A word finds the reply. <kbd>Enter</kbd> copies it, and pastes it into the window you were in wherever Windows allows. <kbd>Esc</kbd> closes Quick replies.":"Słowo wyszukuje odpowiedź. <kbd>Enter</kbd> kopiuje odpowiedź i wkleja ją do poprzedniego okna, jeśli Windows na to pozwala. <kbd>Esc</kbd> zamyka Szybkie odpowiedzi.",
  "{KEY} opens Quick replies over any program, beside the pointer. To try it, press {KEY} or click <b>Quick replies</b> here.":"{KEY} otwiera Szybkie odpowiedzi nad każdym programem, obok wskaźnika. Aby spróbować, proszę nacisnąć {KEY} albo kliknąć tu <b>Szybkie odpowiedzi</b>.",
  "Suggested scenarios":"Proponowane sytuacje",
  "{KEY}: numbers":"{KEY}: numery",
  "Alt+1 to Alt+5 show a scenario's replies":"Alt+1 do Alt+5 pokazują odpowiedzi danej sytuacji",
  "Scenarios suggested from the text selected before Quick replies opened. None is chosen until one is clicked.":"Sytuacje zaproponowane na podstawie tekstu zaznaczonego przed otwarciem Szybkich odpowiedzi. Żadna nie jest wybrana, dopóki się jej nie kliknie.",
  "Opens Quick replies over any program":"Otwiera Szybkie odpowiedzi nad dowolnym programem",
  "This desktop does not let programs set their own shortcuts, so {KEYS} could not be set. A shortcut can be set in the system Settings, under Keyboard, View and Customize Shortcuts, Custom Shortcuts, then Add Shortcut, with this command:":"Ten pulpit nie pozwala programom ustawiać własnych skrótów, więc nie udało się ustawić {KEYS}. Skrót można ustawić w Ustawieniach systemu: Klawiatura, Wyświetl i dostosuj skróty, Niestandardowe skróty, a potem Dodaj skrót, z tym poleceniem:",
  "Another program uses this combination. Choose another.":"Tej kombinacji używa inny program. Należy wybrać inną.",
  "{KEYS} is used by another program. Choose another combination.":"Kombinacji {KEYS} używa inny program. Należy wybrać inną.",
  "Browsers and chat tools use most combinations like {KEYS}. Ctrl+Shift with Space or a function key is free.":"Przeglądarki i czaty używają większości kombinacji takich jak {KEYS}. Ctrl+Shift ze spacją lub klawiszem funkcyjnym jest wolne.",
  "{KEYS} types accented letters on many keyboards. Ctrl+Shift with Space or a function key is free.":"{KEYS} wpisuje na wielu klawiaturach litery z ogonkami. Ctrl+Shift ze spacją lub klawiszem funkcyjnym jest wolne.",
  "{KEYS} alone is needed for typing. Add Ctrl or Alt.":"Samo {KEYS} służy do pisania. Należy dodać Ctrl lub Alt.",
  "Windows reserves {KEYS}. Ctrl+Shift with Space or a function key is free.":"Windows rezerwuje {KEYS} dla siebie. Ctrl+Shift ze spacją lub klawiszem funkcyjnym jest wolne.",
  "Etiuda Desk takes a letter, a digit, Space or a function key, with Ctrl, Alt or Shift.":"Etiuda Desk przyjmuje literę, cyfrę, spację lub klawisz funkcyjny, z Ctrl, Alt lub Shift.",
  "Press the new combination (Esc to cancel, Backspace for the default, Delete for none)":"Czeka na nową kombinację (Esc anuluje, Backspace przywraca domyślną, Delete wyłącza)",
  "The hotkey is off":"Skrót jest wyłączony",
  "Reset defaults":"Przywróć domyślne",
  "Layout":"Układ",
  "Lock the scenario panel":"Zablokuj panel sytuacji",
  "Keep it docked even when the window is narrow, instead of letting it hide itself.":"Panel zostaje zadokowany także przy wąskim oknie, zamiast chować się sam.",
  "On":"Wł.",
  "Off":"Wył.",
  "Close":"Zamknij",
  "Minimise":"Minimalizuj",
  "Maximise":"Maksymalizuj",
  "Restore":"Przywróć",
  "Interface language":"Język interfejsu",
  "Theme follows the system":"Motyw zgodny z systemem",
  "Animations reduced":"Animacje ograniczone",
  "Animations on":"Animacje włączone",
  "How should your replies be signed?":"Jak podpisywać odpowiedzi?",
  "Customers see it in replies that introduce the agent. It can be changed at any time in Settings.":"Klienci widzą je w odpowiedziach, w których konsultant się przedstawia. Zmienić je można w każdej chwili w Ustawieniach.",
  "for instance, Kate":"na przykład Kasia",
  "Kate":"Kasia",
  "Sign with this":"Podpisz",
  "The network proxy asks for a sign-in":"Serwer proxy w sieci prosi o zalogowanie",
  "The proxy asked again, so the user name or password may need another look.":"Serwer proxy zapytał ponownie, więc nazwę użytkownika lub hasło warto sprawdzić jeszcze raz.",
  "User name":"Nazwa użytkownika",
  "Password":"Hasło",
  "Beside the customer's name there is now a wheel: it sets the role of the person on the chat, for internal comments.":"Obok imienia klienta jest teraz pokrętło: ustawia się nim rolę osoby na czacie, do komentarzy wewnętrznych.",
  "Not ready: {TITLE} needs a role, and none is chosen yet. Choose one beside the customer's name, then copy again.":"Jeszcze nie gotowe: odpowiedź {TITLE} potrzebuje roli, a żadna nie jest wybrana. Należy wybrać ją obok imienia klienta i skopiować ponownie.",
  "Not ready: {TITLE} needs a greeting in {LANG}, and the catalog has none. Edit the reply, then copy again.":"Jeszcze nie gotowe: odpowiedź {TITLE} potrzebuje powitania w\u00a0wersji {LANG}, a\u00a0w\u00a0katalogu żadnego nie ma. Należy poprawić odpowiedź i\u00a0skopiować ponownie.",
  "Not ready: {TITLE} needs an action in {LANG}, and the chosen scenario has none. Edit the reply, then copy again.":"Jeszcze nie gotowe: odpowiedź {TITLE} potrzebuje czynności w\u00a0wersji {LANG}, a\u00a0wybrana sytuacja żadnej nie ma. Należy poprawić odpowiedź i\u00a0skopiować ponownie.",
  "Not ready: {TITLE} needs an action in {LANG}, and the catalog has none. Edit the reply, then copy again.":"Jeszcze nie gotowe: odpowiedź {TITLE} potrzebuje czynności w\u00a0wersji {LANG}, a\u00a0w\u00a0katalogu żadnej nie ma. Należy poprawić odpowiedź i\u00a0skopiować ponownie.",
  "Not ready: {TITLE} has nothing to copy in {LANG}. Edit the reply, then copy again.":"Jeszcze nie gotowe: w\u00a0odpowiedzi {TITLE} nie ma nic do skopiowania w\u00a0wersji {LANG}. Należy poprawić odpowiedź i\u00a0skopiować ponownie.",
  "Not ready: {TITLE} needs a scenario, and none is chosen yet. Choose one, then copy again.":"Jeszcze nie gotowe: odpowiedź {TITLE} potrzebuje sytuacji, a żadna nie jest wybrana. Należy ją wybrać i skopiować ponownie.",
  "Not ready: {TITLE} needs a scenario in {LANG}, and the chosen one has no {LANG} words. Choose another, then copy again.":"Jeszcze nie gotowe: odpowiedź {TITLE} potrzebuje nazwy sytuacji w wersji {LANG}, a wybrana sytuacja jej nie ma. Należy wybrać inną i skopiować ponownie.",
  // placeholder: the three lines below, which the copywriter's words do not cover
  "Not ready: {TITLE} needs the customer's name, and none is typed yet. Type it, then copy again.":"Jeszcze nie gotowe: odpowiedź {TITLE} potrzebuje imienia klienta, a żadne nie jest wpisane. Należy je wpisać i skopiować ponownie.",
  "Not ready: {TITLE} needs the customer's gender, and it is still open. Choose it beside the customer's name, then copy again.":"Jeszcze nie gotowe: odpowiedź {TITLE} potrzebuje płci klienta, a nie jest ona jeszcze wybrana. Należy wybrać ją obok imienia klienta i skopiować ponownie.",
  "Not ready: {TITLE} needs your name, and none is set yet. Set it in Settings, then copy again.":"Jeszcze nie gotowe: odpowiedź {TITLE} potrzebuje imienia do podpisu, a żadne nie jest ustawione. Należy wpisać je w Ustawieniach i skopiować ponownie.",
  "No catalog loaded":"Nie wczytano katalogu",
  "Test service":"Usługa testowa",
  "The tour of Etiuda Desk's controls, one at a time":"Przewodnik po Etiudzie Desk, krok po kroku",
  "The tour waits in the Menu, under Show tour…":"Przewodnik czeka w Menu, pod Pokaż przewodnik…",
  "First, the name customers see. Replies that introduce you use it. It can be changed at any time in Settings, under Account.":"Na początek imię, które widzą klienci. Wstawia je każda odpowiedź, w której konsultant się przedstawia. Można je zmienić w każdej chwili w Ustawieniach, w części Konto.",
  "A catalog of replies":"Katalog odpowiedzi",
  "Replies come in a catalog. Click <b>Next</b> to open the practice catalog in {FOLDER} and try Etiuda Desk before your team's own arrives, or <b>Load catalog file</b> to choose another.":"Odpowiedzi są w katalogu. Proszę kliknąć <b>Dalej</b>, aby otworzyć przykładowy katalog z folderu {FOLDER} i wypróbować Etiudę Desk, zanim dotrze katalog zespołu, albo <b>Wczytaj plik katalogu</b>, aby wybrać inny.",
  "Replies come in a catalog. Click <b>Next</b> to open {FILE} in {FOLDER}, or <b>Load catalog file</b> to choose another.":"Gotowe odpowiedzi przynosi katalog. Proszę kliknąć <b>Dalej</b>, aby otworzyć {FILE} z folderu {FOLDER}, albo <b>Wczytaj plik katalogu</b>, żeby wybrać inny.",
  "Replies are stored in a catalog. Select <b>Load catalog file</b> and choose a catalog file. <b>Next</b> is available once a catalog is loaded.":"Gotowe odpowiedzi są zapisane w katalogu. Należy kliknąć <b>Wczytaj plik katalogu</b> i wybrać plik katalogu. Przycisk <b>Dalej</b> będzie aktywny po wczytaniu katalogu.",
  "Replies are stored in a catalog. Select <b>Load catalog file</b> and choose the file. <b>Next</b> is available once a catalog is loaded. The catalog stays in this browser for the next visit.":"Gotowe odpowiedzi są zapisane w katalogu. Należy kliknąć <b>Wczytaj plik katalogu</b> i wybrać plik. Przycisk <b>Dalej</b> będzie aktywny po wczytaniu katalogu. Katalog pozostanie w tej przeglądarce do następnej wizyty.",
  "comes with Etiuda Desk":"dołączony do Etiudy Desk",
  "This file has changed since it was signed.":"Ten plik zmienił się od czasu podpisania.",
  "This file is signed with a key this computer does not know.":"Ten plik podpisano kluczem, którego nie zna ten komputer.",
  "The catalog loaded now is signed, and this revision is not.":"Wczytany teraz katalog jest podpisany, a ta wersja nie.",
  "The customer's name goes here as the chat gives it, surname and capitals included, and every reply greets them by first name, in Polish in the vocative (ANNA KOWALSKA becomes <b>Anno</b>). The wheel beside it sets the role of the person on the chat, for internal comments.":"Tu wkleja się imię klienta prosto z czatu, z nazwiskiem i wielkimi literami, a każda odpowiedź zwraca się do tej osoby po imieniu, po polsku w wołaczu (ANNA KOWALSKA zamienia się w <b>Anno</b>). Pokrętło obok ustawia rolę osoby na czacie, do komentarzy wewnętrznych.",
  "The customer's name":"Imię klienta",
  "The customer's name goes here as the chat gives it, surname and capitals included, and every reply greets them by first name, in Polish in the vocative (ANNA KOWALSKA becomes <b>Anno</b>).":"Tu wkleja się imię klienta prosto z czatu, z nazwiskiem i wielkimi literami, a każda odpowiedź zwraca się do tej osoby po imieniu, po polsku w wołaczu (ANNA KOWALSKA zamienia się w <b>Anno</b>).",
  "A word near what the customer means, such as 'refund', is enough: the scenarios on the left rank themselves and the replies narrow to match, in every language. <kbd>Enter</kbd> picks the marked scenario, and <kbd>Esc</kbd> clears the box.":"Wystarczy słowo bliskie temu, o co pyta klient, na przykład 'zwrot': sytuacje po lewej ułożą się według trafności, a odpowiedzi zawężą do pasujących, w każdym języku. <kbd>Enter</kbd> wybiera zaznaczoną sytuację, a <kbd>Esc</kbd> czyści pole.",
  "A scenario names what the customer has come about. A click on one brings its replies forward, ringed <b class=\"t-go\">green</b>, with its words filling <span class=\"fillmiss\">scenario</span> wherever a reply uses it. <kbd>Ctrl</kbd>+click picks several, and the star keeps the ones used most at the top.":"Sytuacja mówi, z czym klient przychodzi. Kliknięcie którejś wysuwa jej odpowiedzi do przodu, obwiedzione na <b class=\"t-go\">zielono</b>, a jej słowa trafiają wszędzie tam, gdzie w odpowiedzi stoi <span class=\"fillmiss\">sytuacja</span>. <kbd>Ctrl</kbd>+kliknięcie wybiera kilka, a gwiazdka trzyma na górze te używane najczęściej.",
  "A click on a reply copies the whole of it, greeting, name and signature filled in, ready to paste into the chat. A reply marked <b>1/2</b> or <b>STEP 1/3</b> holds several alternatives or steps, each copied on its own. <kbd>↑</kbd> <kbd>↓</kbd> and <kbd>Enter</kbd> do the same from the keyboard.":"Kliknięcie odpowiedzi kopiuje ją w całości, z powitaniem, imieniem i podpisem, gotową do wklejenia w czacie. Odpowiedź z oznaczeniem <b>1/2</b> albo <b>KROK 1/3</b> mieści kilka wariantów albo kroków, a każdy kopiuje się osobno. Z klawiatury to samo robią <kbd>↑</kbd> <kbd>↓</kbd> i <kbd>Enter</kbd>.",
  "These replies are examples to practise with, not for a live chat.":"Te odpowiedzi to przykłady do ćwiczeń, nie do prawdziwej rozmowy.",
  "Before the first customer, load your team's catalog.":"Przed pierwszym klientem trzeba wczytać katalog zespołu.",
  "A click on a category shows only its replies, and <kbd>Ctrl</kbd>+click keeps several. A <b class=\"t-go\">green</b> ring marks one holding a reply for the chosen scenario, and a <b class=\"t-acc\">blue</b> one a supporting category, useful for any question.":"Kliknięcie kategorii zostawia tylko jej odpowiedzi, a <kbd>Ctrl</kbd>+kliknięcie pozwala wybrać kilka. <b class=\"t-go\">Zielona</b> obwódka oznacza kategorię z odpowiedzią dla wybranej sytuacji, a <b class=\"t-acc\">niebieska</b> kategorię wspierającą, przydatną przy każdym pytaniu.",
  "Each customer on the chat gets a tab of their own here, with their name, scenario and language, so a reply never carries the wrong name. <b>+</b> or {NEW} opens another conversation, {KEY} moves to the next and {PREV} to the one before.":"Każdy klient na czacie ma tu osobną rozmowę, z własnym imieniem, sytuacją i językiem, więc żadna odpowiedź nie trafi do klienta z cudzym imieniem. Kolejną rozmowę otwiera <b>+</b> albo skrót {NEW}, {KEY} przechodzi do następnej, a {PREV} do poprzedniej.",
  "Replies in this conversation follow the language chosen here, so each customer is answered in their own. {KEY} switches it from anywhere.":"Odpowiedzi w tej rozmowie idą w języku wybranym tutaj, więc każdy klient dostaje odpowiedź w swoim. {KEY} przełącza język z dowolnego miejsca.",
  "The star lifts a reply to the top of its category, and under <span class=\"t-pill\"><span data-icon=\"all\"></span>All</span> into <b class=\"t-fav\"><span data-icon=\"star\"></span>Favourites</b>.<br>The chevron folds it to its title and unfolds it again.<br>The pencil opens it for editing, and <b>Reset</b> in the editor brings back the catalog's own words.<br>Click the pencil on this reply.":"Gwiazdka przenosi odpowiedź na początek jej kategorii, a w widoku <span class=\"t-pill\"><span data-icon=\"all\"></span>Wszystkie</span> do <b class=\"t-fav\"><span data-icon=\"star\"></span>Ulubionych</b>.<br>Strzałka zwija ją do samego tytułu i ponownie rozwija.<br>Ołówek otwiera ją do poprawek, a <b>Przywróć</b> w edytorze wraca do treści z katalogu.<br>Proszę kliknąć ołówek na tej odpowiedzi.",
  "<span class=\"t-sec\">Content</span> holds the text in every language and the internal note; the folds below hold the keywords, the category, the linked scenarios, the next replies and the advanced settings. <b>Cancel</b> leaves everything as it was.":"<span class=\"t-sec\">Zawartość</span> to treść w każdym języku i notatka wewnętrzna; w zwiniętych sekcjach poniżej są słowa kluczowe, kategoria, powiązane sytuacje, kolejne odpowiedzi i ustawienia zaawansowane. <b>Anuluj</b> zostawia wszystko bez zmian.",
  "Click <b>+</b> to write a reply of your own, in the category open now or in any other chosen in the editor.":"Proszę kliknąć <b>+</b>, żeby napisać własną odpowiedź: trafi do otwartej teraz kategorii albo do innej, wybranej w edytorze.",
  "A new reply":"Nowa odpowiedź",
  "A blank reply: the text in every language, a title and a category. <b>Create</b> keeps it, and <b>Cancel</b> leaves nothing behind.":"Pusta odpowiedź: treść w każdym języku, tytuł i kategoria. <b>Utwórz</b> zachowuje odpowiedź, a <b>Anuluj</b> nie zostawia po niej śladu.",
  "A click on a link copies it whole. The text can be edited and stays on this computer.":"Kliknięcie linku kopiuje cały adres. Treść można zmieniać i pozostaje ona na tym komputerze.",
  "A click on a link copies it whole. The text can be edited and stays in this browser.":"Kliknięcie linku kopiuje cały adres. Treść można zmieniać i pozostaje ona w tej przeglądarce.",
  "Click <b>Quick facts</b> to open the links and figures worth having to hand.":"Proszę otworzyć <b>Szybkie fakty</b>: linki i liczby, które warto mieć pod ręką w rozmowie.",
  "Close them when ready, with the same button or a click outside, and the tour carries on.":"Kiedy wszystko jasne, proszę je zamknąć tym samym przyciskiem albo kliknięciem obok, a przewodnik poprowadzi dalej.",
  "This switches between light and dark. Etiuda Desk follows the system until the first click, and keeps the choice from then on.":"Ten przycisk zmienia motyw z jasnego na ciemny i z powrotem. Do pierwszego kliknięcia Etiuda Desk stosuje ustawienie systemu, a potem pamięta wybór.",
  "Everything that is not a reply: the Library, Settings, the panels' switches, and this tour again under <b>Show tour…</b>.":"Wszystko, co nie jest odpowiedzią: Biblioteka, Ustawienia, przełączniki paneli i ten przewodnik, pod <b>Pokaż przewodnik…</b>.",
  "Click <b>Menu</b>: the rest of Etiuda Desk opens from there.":"Proszę kliknąć <b>Menu</b>: stamtąd otwiera się cała reszta Etiudy Desk.",
  "Click <b>Library</b> in the Menu: the whole catalog is there.":"Cały katalog jest w <b>Bibliotece</b>; proszę ją otworzyć z Menu.",
  "The Library has a tab of its own, beside the conversations. The whole catalog is here.":"Biblioteka ma własną kartę, obok rozmów. Jest w niej cały katalog.",
  "Its parts are on the left: <b>Categories & replies</b>, <b>Scenarios</b>, <b>Roles</b> and <b>Catalog & data</b>, where a catalog is loaded and your own improvements go out as a file for whoever keeps the wording.":"Jej części są po lewej: <b>Kategorie i odpowiedzi</b>, <b>Sytuacje</b>, <b>Role</b> oraz <b>Katalog i dane</b>, gdzie wczytuje się katalog i skąd wysyła się własne poprawki, jako plik dla osoby, która dba o treść.",
  "A click on a row opens it, to edit, hide or move.":"Kliknięcie wiersza otwiera go do edycji, ukrycia albo przeniesienia.",
  "Settings has a tab of its own too. Nothing here touches a reply.":"Ustawienia też mają własną kartę. Nic tutaj nie zmienia odpowiedzi.",
  "The parts are on the left: your name is under <b>Account</b>, the language under <b>General</b>, the look under <b>Appearance</b>, and every shortcut, Quick replies' included, under <b>Keyboard shortcuts</b>.":"Części są po lewej: imię jest w <b>Koncie</b>, język w <b>Ogólnych</b>, wygląd aplikacji w <b>Wyglądzie</b>, a wszystkie skróty, także do Szybkich odpowiedzi, w <b>Skrótach klawiszowych</b>.",
  "One more tab: open the <span data-icon=\"settings\"></span> Menu again and click <b>Settings</b>.":"Jeszcze jedna karta: należy znów otworzyć <span data-icon=\"settings\"></span> Menu i wybrać <b>Ustawienia</b>.",
  "It opens in a tab of its own, and the tour goes there with it.":"Otworzy się we własnej karcie, a przewodnik przejdzie tam razem z nią.",
  "Once the window is open, the tour goes inside with it.":"Po otwarciu okna przewodnik zajrzy do środka.",
  "The tour carries on once this window is closed.":"Przewodnik ruszy dalej, gdy to okno się zamknie.",
  "That is the whole tour. <b>Show tour…</b> in the <span data-icon=\"settings\"></span> Menu brings it back, and <b>Settings</b> lists every shortcut.":"To cały przewodnik. <b>Pokaż przewodnik…</b> w <span data-icon=\"settings\"></span> Menu otwiera go ponownie, a wszystkie skróty są w <b>Ustawieniach</b>.",
  "Load catalog file…":"Wczytaj plik katalogu…",
  "Saved copies…":"Zapisane kopie…",
  "Saved copies":"Zapisane kopie",
  "No copies yet.":"Nie ma jeszcze żadnych kopii.",
  "Each catalog file this desk opens or saves leaves a copy here, kept for 30 days.":"Każdy plik katalogu, który to stanowisko otwiera lub zapisuje, zostawia tu kopię, przechowywaną przez 30 dni.",
  "This desk's own file":"Własny plik tego stanowiska",
  "Current":"Aktualna",
  "Saved on this desk":"Zapisana na tym stanowisku",
  "Open this copy":"Otwórz tę kopię",
  "Put back":"Przywróć",
  "Put this version back in the catalog folder, in place of the file there now":"Przywraca tę wersję do folderu z plikami katalogów w miejsce obecnego pliku",
  /* words: placeholder */
  "{FILE} as it was on {WHEN}, kept on this desk.":"{FILE} w stanie z {WHEN}, zachowany na tym stanowisku.",
  "{FILE} could not be put back in the catalog folder. The version stays here, ready to try again.":"Nie udało się przywrócić pliku {FILE} do folderu katalogów. Ta wersja zostaje tutaj i można spróbować ponownie.",
  "Version put back":"Przywrócono wersję",
  /* words: placeholder */
  "{FILE} is sealed for its team":"{FILE} jest zapieczętowany dla swojego zespołu",
  "this desk":"to stanowisko",
  "Waiting for the team leader to accept this desk.":"Oczekiwanie na przyjęcie stanowiska przez lidera zespołu.",
  "This catalog belongs to a team. It opens here automatically once this desk joins at the team leader's invitation.":"Ten katalog należy do zespołu. Otworzy się tu automatycznie, gdy stanowisko dołączy na zaproszenie lidera zespołu.",
  "This catalog belongs to a team. Once this desk joins at the team leader's invitation, Etiuda Desk asks whether to load it.":"Ten katalog należy do zespołu. Gdy stanowisko dołączy na zaproszenie lidera zespołu, Etiuda Desk zapyta, czy go wczytać.",
  "Ask to join":"Poproś o dołączenie",
  "Join a team":"Dołącz do zespołu",
  "Join this team?":"Dołączyć do tego zespołu?",
  "Join {TEAM}?":"Dołączyć do zespołu {TEAM}?",
  "{LEAD} invites this account.":"{LEAD} zaprasza to konto.",
  "{LEAD} invites this account to their team.":"{LEAD} zaprasza to konto do swojego zespołu.",
  "This account is invited.":"To konto otrzymało zaproszenie.",
  "The team and its team leader are shown once the team leader confirms this account's address.":"Zespół i jego lider zostaną pokazani po potwierdzeniu adresu tego konta przez lidera zespołu.",
  "What {LEAD} will see":"Co zobaczy lider zespołu",
  "What the team leader will see":"Co zobaczy lider zespołu",
  "Every catalog this desk uses, with its content and changes, for the team leader to copy":"Każdy katalog używany na tym stanowisku wraz z treścią i zmianami, do skopiowania przez lidera zespołu",
  "This desk by name. How it uses each team catalog, unless the organisation shows figures for the whole team only":"To stanowisko z\u00a0imieniem konsultanta. Sposób korzystania z\u00a0każdego katalogu zespołowego, chyba że organizacja pokazuje tylko wyniki całego zespołu",
  "Nothing of a catalog marked Private, not even that it is used":"Nic z katalogu oznaczonego jako Prywatny, nawet tego, że jest używany",
  "Everything the team leader can see":"Wszystko, co widzi lider zespołu",
  "Show less":"Zwiń",
  "The team leader":"Lider zespołu",
  "{LEAD} sees every catalog this desk uses, its content included, and this desk's changes to it: personal catalogs as well as team catalogs.":"Lider zespołu widzi każdy katalog używany na tym stanowisku, razem z treścią, i zmiany wprowadzone w nim tutaj: zarówno katalogi osobiste, jak i zespołowe.",
  "The team leader's Studio can copy any of them at any time, without asking here. A team catalog's copy is encrypted for the team, a personal catalog's for the team leader alone.":"Studio lidera zespołu może w każdej chwili skopiować każdy z nich bez pytania na tym stanowisku. Kopia katalogu zespołowego jest szyfrowana dla zespołu, a osobistego tylko dla lidera zespołu.",
  "The team leader's Studio lists this desk by name, with its catalog, revision and reporting period, and when it was last seen. A Private catalog is not shown. The desk stays listed after it stops reporting.":"Studio lidera zespołu pokazuje to stanowisko z\u00a0imieniem konsultanta, wraz z\u00a0katalogiem, wersją i\u00a0okresem zliczania, a\u00a0także to, kiedy ostatnio było online. Katalog Prywatny nie jest pokazywany. Stanowisko pozostaje na liście także wtedy, gdy przestaje się zgłaszać.",
  "Its usage counts are encrypted for the team leader: how often each reply is used, in which languages and on which day last, which follows which, the scenarios chosen, and how many searches find nothing. The team leader sees them for any days chosen since joining, for the whole team, and for each person, all their computers together, unless the organisation shows figures for the whole team only. They come from team catalogs and copies made from them, none from a Private catalog.":"Liczby użycia są szyfrowane dla lidera zespołu: jak często używana jest każda odpowiedź, w\u00a0jakich językach i\u00a0którego dnia ostatnio, która następuje po której, jakie sytuacje wybierano i\u00a0ile wyszukiwań nic nie znalazło. Lider widzi je za dowolnie wybrane dni od dołączenia, dla całego zespołu, a\u00a0także dla każdej osoby, łącznie ze wszystkich jej komputerów, chyba że organizacja pokazuje tylko wyniki całego zespołu. Dotyczą katalogów zespołowych i\u00a0utworzonych z\u00a0nich kopii, z\u00a0wyjątkiem katalogów Prywatnych.",
  "Private hides this catalog from the team leader.":"Oznaczenie Prywatny ukrywa ten katalog przed liderem zespołu.",
  "Otherwise the team leader sees its name and whether it is in use, and can take a copy without asking.":"Bez niego lider zespołu widzi nazwę katalogu i to, czy jest używany, a także może bez pytania pobrać jego kopię.",
  "This desk left {TEAM} on {DATE}. Join it again?":"To stanowisko opuściło zespół {TEAM} dnia {DATE}. Dołączyć ponownie?",
  "Load another catalog file":"Wczytaj inny plik katalogu",
  "Joining {TEAM}":"Dołączanie do zespołu {TEAM}",
  /* An administrator's order, the copywriter's words. */
  "Added to {TEAM}":"Dodano do zespołu {TEAM}",
  "By an administrator. Its catalog arrives once {LEADER}'s Studio lets this computer in.":"Zmiany dokonał administrator. Katalog zespołu pojawi się, gdy Studio lidera ({LEADER}) przyjmie ten komputer.",
  "Moved to {NEW}":"Przeniesiono do zespołu {NEW}",
  "By an administrator. {OLD} stays in use until {NEW}'s catalog arrives.":"Zmiany dokonał administrator. Do czasu pojawienia się katalogu zespołu {NEW} w użyciu pozostaje {OLD}.",
  /* A team this account leads itself, offered on a desk of its own that is not on it. */
  "Your team":"Własny zespół",
  "Your teams":"Własne zespoły",
  "This account leads {TEAM}.":"Z tego konta prowadzony jest zespół {TEAM}.",
  "This account leads a team.":"Z tego konta prowadzony jest zespół.",
  "Joining {NEW} takes this desk off {OLD}, whose catalog stays in use until {NEW}'s arrives.":"Dołączenie do zespołu {NEW} oznacza odejście z zespołu {OLD}. Jego katalog pozostaje w użyciu do czasu pojawienia się katalogu zespołu {NEW}.",
  "Joining {NEW} takes this desk off its present team, whose catalog stays in use until {NEW}'s arrives.":"Dołączenie do zespołu {NEW} oznacza odejście z obecnego zespołu. Jego katalog pozostaje w użyciu do czasu pojawienia się katalogu zespołu {NEW}.",
  "Joining your own team takes this desk off {OLD}, whose catalog stays in use until your team's arrives.":"Dołączenie do własnego zespołu oznacza odejście z zespołu {OLD}. Jego katalog pozostaje w użyciu do czasu pojawienia się katalogu własnego zespołu.",
  "Joining your own team takes this desk off its present team, whose catalog stays in use until your team's arrives.":"Dołączenie do własnego zespołu oznacza odejście z obecnego zespołu. Jego katalog pozostaje w użyciu do czasu pojawienia się katalogu własnego zespołu.",
  "Joining {NEW} takes you off {OLD} on all your computers.":"Dołączenie do zespołu {NEW} oznacza opuszczenie zespołu {OLD} na wszystkich komputerach tego konta.",
  "Joining {NEW} takes you off your current team on all your computers.":"Dołączenie do zespołu {NEW} oznacza opuszczenie obecnego zespołu na wszystkich komputerach tego konta.",
  "Joining your own team takes you off {OLD} on all your computers.":"Dołączenie do własnego zespołu oznacza opuszczenie zespołu {OLD} na wszystkich komputerach tego konta.",
  "Joining your own team takes you off your current team on all your computers.":"Dołączenie do własnego zespołu oznacza opuszczenie obecnego zespołu na wszystkich komputerach tego konta.",
  /* An invitation whose Join moves the person, the designer's words. */
  "This account is on {OLD}, led by {OLDLEAD}. Joining {NEW} takes it off {OLD}, whose catalog stays in use until {NEW}'s arrives.":"To konto należy do zespołu {OLD} (prowadzi: {OLDLEAD}). Dołączenie do zespołu {NEW} oznacza odejście z zespołu {OLD}. Jego katalog pozostaje w użyciu do czasu pojawienia się katalogu zespołu {NEW}.",
  "This account is on {OLD}. Joining {NEW} takes it off {OLD}, whose catalog stays in use until {NEW}'s arrives.":"To konto należy do zespołu {OLD}. Dołączenie do zespołu {NEW} oznacza odejście z zespołu {OLD}. Jego katalog pozostaje w użyciu do czasu pojawienia się katalogu zespołu {NEW}.",
  "This account is on {OLDLEAD}'s team. Joining {NEW} takes it off that team, whose catalog stays in use until {NEW}'s arrives.":"To konto należy do zespołu, który prowadzi {OLDLEAD}. Dołączenie do zespołu {NEW} oznacza odejście z tamtego zespołu. Jego katalog pozostaje w użyciu do czasu pojawienia się katalogu zespołu {NEW}.",
  "This account is on another team. Joining {NEW} takes it off that team, whose catalog stays in use until {NEW}'s arrives.":"To konto należy do innego zespołu. Dołączenie do zespołu {NEW} oznacza odejście z tamtego zespołu. Jego katalog pozostaje w użyciu do czasu pojawienia się katalogu zespołu {NEW}.",
  "This account is on {OLD}, led by {OLDLEAD}. Joining the new team takes it off {OLD}, whose catalog stays in use until the new team's arrives.":"To konto należy do zespołu {OLD} (prowadzi: {OLDLEAD}). Dołączenie do nowego zespołu oznacza odejście z zespołu {OLD}. Jego katalog pozostaje w użyciu do czasu pojawienia się katalogu nowego zespołu.",
  "This account is on {OLD}. Joining the new team takes it off {OLD}, whose catalog stays in use until the new team's arrives.":"To konto należy do zespołu {OLD}. Dołączenie do nowego zespołu oznacza odejście z zespołu {OLD}. Jego katalog pozostaje w użyciu do czasu pojawienia się katalogu nowego zespołu.",
  "This account is on {OLDLEAD}'s team. Joining the new team takes it off that team, whose catalog stays in use until the new team's arrives.":"To konto należy do zespołu, który prowadzi {OLDLEAD}. Dołączenie do nowego zespołu oznacza odejście z tamtego zespołu. Jego katalog pozostaje w użyciu do czasu pojawienia się katalogu nowego zespołu.",
  "This account is on another team. Joining the new team takes it off that team, whose catalog stays in use until the new team's arrives.":"To konto należy do innego zespołu. Dołączenie do nowego zespołu oznacza odejście z tamtego zespołu. Jego katalog pozostaje w użyciu do czasu pojawienia się katalogu nowego zespołu.",
  "{OLD} stays in use until {NEW}'s catalog arrives.":"Do czasu pojawienia się katalogu zespołu {NEW} w użyciu pozostaje {OLD}.",
  "{OLD} stays in use until the new team's catalog arrives.":"Do czasu pojawienia się katalogu nowego zespołu w użyciu pozostaje {OLD}.",
  "joining":"dołączanie",
  "The catalog arrives once {LEADER}'s Studio lets this computer in.":"Katalog pojawi się, gdy Studio lidera ({LEADER}) przyjmie ten komputer.",
  "Leaving: stays in use until {NEW}'s catalog arrives.":"Odejście z zespołu: katalog pozostaje w użyciu do czasu pojawienia się katalogu zespołu {NEW}.",
  "no longer updated":"bez aktualizacji",
  "No longer on this team. Stays in use as it is, with no new revisions.":"Już poza tym zespołem. Katalog pozostaje w użyciu w obecnej postaci, bez nowych wersji.",
  "No longer on this team. Kept as it was until it is removed from the list.":"Już poza tym zespołem. Katalog pozostaje w dotychczasowej postaci do czasu usunięcia go z listy.",
  "{TEAM} is in use":"W użyciu jest katalog zespołu {TEAM}",
  "This computer joined the team.":"Ten komputer dołączył do zespołu.",
  /* Where no name of the team or of who leads it is kept. */
  "Added to a team":"Dodano do zespołu",
  "Moved to another team":"Przeniesiono do innego zespołu",
  "By an administrator. {OLD} stays in use until the new team's catalog arrives.":"Zmiany dokonał administrator. Do czasu pojawienia się katalogu nowego zespołu w użyciu pozostaje {OLD}.",
  "The current catalog":"obecny katalog",
  "The team's catalog is in use":"W użyciu jest katalog zespołu",
  "Leaving: stays in use until the new team's catalog arrives.":"Odejście z zespołu: katalog pozostaje w użyciu do czasu pojawienia się katalogu nowego zespołu.",
  "New team":"Nowy zespół",
  "Joining a team":"Dołączanie do zespołu",
  "By an administrator. Its catalog arrives once the team leader's Studio lets this computer in.":"Zmiany dokonał administrator. Katalog zespołu pojawi się, gdy Studio lidera przyjmie ten komputer.",
  "The catalog arrives once the team leader's Studio lets this computer in.":"Katalog pojawi się, gdy Studio lidera przyjmie ten komputer.",
  "{TITLE} is off the list. The team no longer sends it to this computer.":"Katalog {TITLE} usunięto z listy. Zespół nie przesyła go już na ten komputer.",
  "The catalog is off the list. The team no longer sends it to this computer.":"Katalog usunięto z listy. Zespół nie przesyła go już na ten komputer.",
  "The catalog stays in use as it is, with no new revisions.":"Katalog pozostaje w użyciu w obecnej postaci, bez nowych wersji.",
  "Joining the team":"Dołączanie do zespołu",
  "The team's catalog is ready to use. What this computer sends to the team leader waits here until the leader's Studio is next open.":"Katalog zespołu jest gotowy do użycia. To, co ten komputer wysyła do lidera zespołu, poczeka tutaj do najbliższego otwarcia Studia lidera.",
  "Waiting for the team leader to accept this desk. The team's catalog then opens automatically.":"Oczekiwanie na przyjęcie stanowiska przez lidera zespołu. Katalog zespołu otworzy się wtedy automatycznie.",
  "Waiting for the team leader to accept this desk. Etiuda Desk will then ask whether to load the team's catalog.":"Oczekiwanie na przyjęcie stanowiska przez lidera zespołu. Etiuda Desk zapyta wtedy, czy wczytać katalog zespołu.",
  "Team":"Zespół",
  "the team leader":"lidera zespołu",
  "{NAME}, asked {WHEN}":"{NAME}, prośba {WHEN}",
  "Cancel the request":"Wycofaj prośbę",
  "Request declined by the team leader":"Prośba odrzucona przez lidera zespołu",
  "Hide":"Ukryj",
  "{FILE} was not saved: the team's catalog leaves this desk only sealed, and this desk cannot seal for the team now.":"Nie zapisano pliku {FILE}: katalog zespołu opuszcza to stanowisko tylko zapieczętowany, a to stanowisko nie może teraz pieczętować dla zespołu.",
  "Exported {FILE}, sealed for its team, with {MACROS} in {CARDS}":"Wyeksportowano {FILE}, zapieczętowany dla zespołu: {MACROS}, {CARDS}",
  /* A team's default name until it is renamed, where it stands alone; inside a Polish sentence only the leader's name is said (team-join.js teamSaid). */
  "{LEAD}'s team":"Zespół: {LEAD}",
  "Leave this team":"Opuść ten zespół",
  // One team at a time: an invitation opened on a desk already on a team asks to leave it first. Placeholders for the copywriter.
  "Confirm":"Potwierdź",
  // The sign-in (board 980): the copywriter's words.
  "Account":"Konto",
  "The language, and how Etiuda Desk starts and closes.":"Język oraz sposób uruchamiania i zamykania Etiudy Desk.",
  "Sign in":"Zaloguj się",
  "Sign in with Microsoft":"Zaloguj się kontem Microsoft",
  "Sign in with Google":"Zaloguj się kontem Google",
  "Microsoft: a work, school or personal account. Google: a Workspace or personal account.":"Microsoft: konto służbowe, szkolne lub osobiste. Google: konto Workspace lub osobiste.",
  "Sign in to Etiuda Desk":"Logowanie do Etiudy Desk",
  "Sign in with a work or personal account to use its licence or start a 14-day trial.":"Logowanie kontem służbowym lub osobistym daje dostęp do jego licencji albo rozpoczyna 14-dniowy okres próbny.",
  "One person, on up to three computers.":"Jedna osoba, najwyżej na trzech komputerach.",
  "What signing in does":"Co daje logowanie",
  "The licence's owner and administrators, and the leader of a team this account joins or asks to join, see its name, email address and picture. Other team leaders and people on the same team see the name only.":"Imię, nazwisko, adres e-mail i zdjęcie z tego konta widzą właściciel i administratorzy licencji oraz lider zespołu, do którego konto należy lub prosi o przyjęcie. Pozostali liderzy i osoby z tego samego zespołu widzą tylko imię i nazwisko.",
  "If the account has no licence, signing in starts a 14-day trial.":"Jeśli konto nie ma licencji, logowanie rozpoczyna 14-dniowy okres próbny.",
  "A team leader's invitation appears here. If the account is already on a team, its catalog opens automatically.":"Tutaj pojawia się zaproszenie od lidera zespołu. Jeśli konto należy już do zespołu, katalog zespołu otworzy się automatycznie.",
  "A team leader's invitation appears here. If the account is already on a team, Etiuda Desk asks whether to load its catalog.":"Tutaj pojawia się zaproszenie od lidera zespołu. Jeśli konto należy już do zespołu, Etiuda Desk zapyta, czy wczytać katalog zespołu.",
  "The licence works on up to three computers signed in to this account. Signing out on one makes its place available.":"Licencja działa na najwyżej trzech komputerach zalogowanych na to konto. Wylogowanie na jednym z nich zwalnia jego miejsce.",
  "Sign in with a work Microsoft account. The organisation's IT department decides who uses Etiuda.":"Należy zalogować się służbowym kontem Microsoft. O tym, kto korzysta z Etiudy, decyduje dział IT organizacji.",
  "One person, up to three computers. Shared computers count as one.":"Jedna osoba, najwyżej trzy komputery. Komputery współdzielone liczą się jako jeden.",
  "The organisation's Etiuda administrator and the leader of a team you join or ask to join see your name, work address and picture. Other team leaders and people on your team see the name only. Without a role or team, all three are deleted 30 days after the last sign-in.":"Imię, nazwisko, adres służbowy i zdjęcie widzą administrator Etiudy w organizacji i lider zespołu, do którego konto należy lub prosi o przyjęcie. Pozostali liderzy i osoby z tego samego zespołu widzą tylko imię i nazwisko. Bez roli i zespołu dane są usuwane 30 dni po ostatnim logowaniu.",
  "The organisation holds the licence. Its IT department gives access by assigning an Etiuda role.":"Licencja należy do organizacji. Dostęp nadaje jej dział IT, przypisując kontu rolę Etiudy.",
  "The licence works on up to three computers signed in to this account. Shared computers count as one. Signing out on one makes its place available.":"Licencja działa na najwyżej trzech komputerach zalogowanych na to konto. Komputery współdzielone liczą się jako jeden. Wylogowanie na jednym z nich zwalnia jego miejsce.",
  "A work, school or personal account.":"Konto służbowe, szkolne lub osobiste.",
  "Etiuda Desk completes the sign-in once the account is chosen.":"Po wybraniu konta Etiuda Desk zakończy logowanie.",
  "The browser opens the sign-in page.":"W przeglądarce otwiera się strona logowania.",
  "The account is chosen there.":"Tam wybiera się konto.",
  "Etiuda Desk completes the sign-in.":"Etiuda Desk kończy logowanie.",
  "{PROVIDER} sign-in did not complete.":"Logowanie kontem {PROVIDER} nie powiodło się.",
  "Cannot reach the sign-in service.":"Nie można połączyć się z usługą logowania.",
  "This computer's clock is more than five minutes wrong. Correct it and try again.":"Zegar tego komputera różni się o ponad pięć minut. Należy go poprawić i spróbować ponownie.",
  "Your organisation has not assigned this account an Etiuda role, so it cannot sign in here.":"Organizacja nie przypisała temu kontu roli Etiudy, więc nie może się ono tu zalogować.",
  "Your IT department can assign one.":"Rolę może przypisać dział IT organizacji.",
  "Signed in. No seat is free on the organisation's licence. Access begins automatically when one is free.":"Zalogowano. Licencja organizacji nie ma wolnego miejsca. Dostęp włączy się automatycznie, gdy miejsce się zwolni.",
  "Etiuda Desk stopped on {DATE}: {WHY}. A licence, a purchase or a team leader's invitation restores it.":"Etiuda Desk zatrzymała się {DATE}: {WHY}. Działanie przywróci licencja, zakup albo zaproszenie od lidera zespołu.",
  "Etiuda Desk stopped: {WHY}. A licence, a purchase or a team leader's invitation restores it.":"Etiuda Desk zatrzymała się: {WHY}. Działanie przywróci licencja, zakup albo zaproszenie od lidera zespołu.",
  "The licence for this account ended on {DATE}. A purchase or a team leader's invitation restores Etiuda Desk.":"Licencja tego konta wygasła {DATE}. Etiudę Desk przywróci zakup albo zaproszenie od lidera zespołu.",
  "Buy a licence":"Kup licencję",
  "The signed-in account and its licence.":"Zalogowane konto i jego licencja.",
  "This account's licence":"Licencja tego konta",
  "Etiuda Desk on this computer":"Etiuda Desk na tym komputerze",
  "Licence paid until {ENDS}":"Licencja opłacona do {ENDS}",
  "Team's licence":"Licencja zespołu",
  "The paid time has ended. Without a renewal, Etiuda Desk works until {DATE}.":"Opłacony czas minął. Bez odnowienia licencji Etiuda Desk działa do {DATE}.",
  "Team's licence, until {ENDS}":"Licencja zespołu, do {ENDS}",
  "Trial, until {DATE}":"Okres próbny, do {DATE}",
  "Computers with Desk":"Komputery z Etiudą Desk",
  "A fourth computer takes the place of the one unused longest.":"Czwarty komputer zajmuje miejsce tego, który najdłużej nie był używany.",
  "{N} of {OF}":"{N} z {OF}",
  "Up to three":"Najwyżej trzy",
  "{TEAM}, led by {LEAD}":"{TEAM}, prowadzi {LEAD}",
  "Signed in. Access begins automatically when a seat on the licence is free.":"Zalogowano. Dostęp włączy się automatycznie, gdy zwolni się miejsce w licencji.",
  "Your organisation gave this account its licence and decides who uses Etiuda on this computer.":"Licencję przydzieliła temu kontu organizacja i to ona decyduje, kto korzysta z Etiudy na tym komputerze.",
  "Sign in to use your licence on this computer.":"Aby korzystać z licencji na tym komputerze, należy się zalogować.",
  "Finish signing in in the browser":"Logowanie trzeba dokończyć w przeglądarce",
  "The {PROVIDER} sign-in page is open in the browser. Etiuda Desk completes the sign-in once the account is chosen there.":"Strona logowania {PROVIDER} jest otwarta w przeglądarce. Etiuda Desk zakończy logowanie po wybraniu tam konta.",
  "Waiting for {PROVIDER}…":"Oczekiwanie na {PROVIDER}…",
  "Open the browser again":"Otwórz przeglądarkę ponownie",
  "Signed in with {PROVIDER}":"Zalogowano kontem {PROVIDER}",
  "Account settings":"Ustawienia konta",
  "Working without a team":"Praca bez zespołu",
  "Etiuda Desk works with the catalogs on this computer.":"Etiuda Desk korzysta z\u00a0katalogów na tym komputerze.",
  "No team yet. Etiuda Desk works with the catalogs on this computer.":"Jeszcze bez zespołu. Etiuda Desk korzysta z\u00a0katalogów na tym komputerze.",
  "A team on this licence":"Zespół w tej licencji",
  "This licence has a team. If the team leader has accepted this account before, a request to join adds this computer as soon as the team leader's Studio receives it. Otherwise the team leader can send an invitation.":"Ta licencja ma zespół. Jeśli to konto zostało już wcześniej przyjęte przez lidera zespołu, prośba o dołączenie doda ten komputer, gdy tylko Studio lidera zespołu ją otrzyma. W przeciwnym razie lider zespołu może wysłać zaproszenie.",
  "This team is no longer offered here, or this computer is already in a team, so nothing was sent.":"Ten zespół nie jest już tu proponowany albo ten komputer należy już do zespołu, więc nic nie wysłano.",
  "The team did not admit this computer. Its team leader can send an invitation instead.":"Zespół nie przyjął tego komputera. Jego lider zespołu może zamiast tego wysłać zaproszenie.",
  "No team has accepted this account yet. Once a team leader accepts it, Etiuda Desk asks whether to load the team's catalog.":"To konto nie zostało jeszcze przyjęte do żadnego zespołu. Po przyjęciu przez lidera zespołu Etiuda Desk zapyta, czy wczytać katalog zespołu.",
  "Signed in. No team has accepted this account yet. Once a team leader accepts it, Etiuda Desk asks whether to load the team's catalog.":"Zalogowano. To konto nie zostało jeszcze przyjęte do żadnego zespołu. Po przyjęciu przez lidera zespołu Etiuda Desk zapyta, czy wczytać katalog zespołu.",
  "No team has accepted this account yet. The catalog opens automatically once a team leader accepts it.":"To konto nie zostało jeszcze przyjęte do żadnego zespołu. Katalog otworzy się automatycznie po przyjęciu przez lidera zespołu.",
  "Signed in. No team has accepted this account yet. The catalog opens automatically once a team leader accepts it.":"Zalogowano. To konto nie zostało jeszcze przyjęte do żadnego zespołu. Katalog otworzy się automatycznie po przyjęciu przez lidera zespołu.",
  "Invitation":"Zaproszenie",
  "Join":"Dołącz",
  "{LEAD} invites this account to join {TEAM}.":"{LEAD} zaprasza to konto do zespołu {TEAM}.",
  "This account is invited to join a team.":"To konto otrzymało zaproszenie do zespołu.",
  "Open until {DATE}.":"Zaproszenie ważne do {DATE}.",
  "Request accepted":"Prośba przyjęta",
  "Request to join":"Prośba o dołączenie",
  "{LEAD} has accepted this account's request.":"Prośba tego konta została przyjęta przez lidera zespołu: {LEAD}.",
  "The team leader has accepted this account's request.":"Prośba tego konta została przyjęta przez lidera zespołu.",
  "This request needs the licence owner's approval: {OWNER}. Select Join to send it.":"Ta prośba wymaga zgody właściciela licencji: {OWNER}. Aby ją wysłać, należy wybrać Dołącz.",
  "This request needs the licence owner's approval. Select Join to send it.":"Ta prośba wymaga zgody właściciela licencji. Aby ją wysłać, należy wybrać Dołącz.",
  "The request to join now waits for the licence owner.":"Prośba o dołączenie czeka teraz na odpowiedź właściciela licencji.",
  "The time to join ended on {DATE}.":"Czas na dołączenie minął dnia {DATE}.",
  "{LEAD} has accepted the request to join {TEAM}.":"Prośba o dołączenie została przyjęta. Zespół: {TEAM}, prowadzi: {LEAD}.",
  "The team leader has accepted the request to join {TEAM}.":"Prośba o dołączenie została przyjęta przez lidera zespołu. Zespół: {TEAM}.",
  "Join by {DATE}.":"Dołączyć można do {DATE}.",
  "The time to join {TEAM} ended on {DATE}.":"Czas na dołączenie minął dnia {DATE}. Zespół: {TEAM}.",
  "The time to join has ended. Ask the team leader for an invitation.":"Czas na dołączenie minął. Należy poprosić lidera zespołu o zaproszenie.",
  "This request is no longer accepted and waits for an answer again.":"Ta prośba nie jest już przyjęta i ponownie czeka na odpowiedź.",
  "The team leader refused the join. Ask the team leader for an invitation.":"Dołączenie zostało odrzucone przez lidera zespołu. Należy poprosić lidera zespołu o zaproszenie.",
  "This invitation could not be accepted. Ask the team leader for a new one.":"Nie udało się przyjąć zaproszenia. Należy poprosić lidera zespołu o nowe.",
  "This account cannot join this team. Nothing was changed.":"To konto nie może dołączyć do tego zespołu. Nic się nie zmieniło.",
  "Sign in again, then select Join.":"Należy zalogować się ponownie, a potem wybrać Dołącz.",
  "This account was removed from this team's licence, so it cannot join the team. The licence's owner or an administrator can add it again.":"To konto zostało usunięte z licencji tego zespołu, więc nie może do niego dołączyć. Ponownie dodać je może właściciel licencji lub administrator.",
  "No seat is free on this licence. Select Join again when one is free.":"W tej licencji nie ma wolnego miejsca. Należy ponownie wybrać Dołącz, gdy miejsce się zwolni.",
  "Check now":"Sprawdź teraz",
  "Licence":"Licencja",
  "The order page opens in the browser, and the licence bought there is this account's.":"Strona zamówienia otworzy się w przeglądarce, a kupiona tam licencja będzie należeć do tego konta.",
  "A licence is bought for the signed-in account. Sign in first.":"Licencję kupuje się dla zalogowanego konta. Najpierw należy się zalogować.",
  "Buy":"Kup",
  "A team leader's invitation gives a seat and appears here.":"Miejsce w licencji daje zaproszenie od lidera zespołu, które pojawi się tutaj.",
  "This account already pays for a licence, so this opens its subscription at {PROVIDER}, where seats for team members are added.":"To konto już płaci za licencję, więc ten przycisk otwiera jej subskrypcję w serwisie {PROVIDER}, gdzie dodaje się miejsca dla członków zespołu.",
  "Add seats…":"Dodaj miejsca…",
  "The licence is paid until {DATE}, on the previous owner's account.":"Licencja jest opłacona do {DATE} z konta poprzedniego właściciela.",
  "This account already pays for a licence, so a second one cannot be bought.":"To konto już płaci za licencję, więc nie można kupić drugiej.",
  "A second payment from this account, of {DATE}, is held: the licence it already pays for takes more seats at {PROVIDER} instead, and the second payment is refunded.":"Druga płatność z tego konta, z {DATE}, jest wstrzymana: licencja, za którą to konto już płaci, przyjmuje dodatkowe miejsca w serwisie {PROVIDER}, a druga płatność zostanie zwrócona.",
  "A payment from this account, of {DATE}, is under manual review, because its organisation already holds a licence. It will be refunded or attached to that licence.":"Płatność z tego konta z {DATE} czeka na ręczne sprawdzenie, ponieważ organizacja ma już licencję. Zostanie zwrócona albo przypisana do tej licencji.",
  "A payment from this account, of {DATE}, is under manual review. It will be refunded or attached to a licence.":"Płatność z tego konta z {DATE} czeka na ręczne sprawdzenie. Zostanie zwrócona albo przypisana do licencji.",
  "{PROVIDER} has not yet confirmed the payment of {DATE}. The licence starts once it does.":"{PROVIDER} nie potwierdził jeszcze płatności z {DATE}. Licencja zacznie obowiązywać po potwierdzeniu.",
  "Payment":"Płatność",
  "The sign-in service could not be reached.":"Nie udało się połączyć z usługą logowania.",
  "This computer's clock is more than five minutes out, so the sign-in service did not take the request.":"Zegar tego komputera różni się o ponad pięć minut, więc usługa logowania nie przyjęła prośby.",
  "Nothing changed. Once the clock is right, try again.":"Nic nie zmieniono. Gdy zegar będzie ustawiony dobrze, można spróbować ponownie.",
  "It renews by itself once this computer's clock is right; the clock is more than five minutes out.":"Odnowi się samo, gdy zegar tego komputera będzie ustawiony dobrze; teraz różni się o ponad pięć minut.",
  "Signed out. This computer's clock is more than five minutes wrong. Correcting it completes the sign-out.":"Wylogowano. Zegar tego komputera różni się o ponad pięć minut. Po jego poprawieniu wylogowanie zostanie dokończone.",
  "this computer's clock is more than five minutes out":"zegar tego komputera różni się o ponad pięć minut",
  "Nothing changed: this computer is not signed in.":"Nic się nie zmieniło: ten komputer nie jest zalogowany.",
  "{TEAM} has no free seat just now.":"Zespół {TEAM} nie ma teraz wolnego miejsca.",
  "Signed in. This computer takes a seat automatically when one is free. Team leader: {LEAD}.":"Zalogowano. Ten komputer automatycznie zajmie miejsce, gdy któreś się zwolni. Lider zespołu: {LEAD}.",
  "This account is signed in on three computers already.":"To konto jest już zalogowane na trzech komputerach.",
  "A seat holds three computers. Signing out on one of the others makes its place available, and this computer checks again by itself.":"Miejsce w licencji obejmuje trzy komputery. Wylogowanie się na jednym z pozostałych zwolni jego miejsce, a ten komputer sam sprawdzi ponownie.",
  "The sign-in service did not accept this account's sign-in.":"Usługa logowania nie przyjęła logowania tego konta.",
  "Sign in again to resolve this.":"Aby to rozwiązać, należy zalogować się ponownie.",
  "The new sign-in did not finish.":"Nowe logowanie nie dobiegło końca.",
  "This computer stays signed in with the account it had. {REASON}":"Ten komputer pozostaje zalogowany kontem, którego używał. {REASON}",
  "Signed out. Sign in once the service is available.":"Wylogowano. Zalogowanie będzie możliwe, gdy usługa stanie się dostępna.",
  "The sign-in service did not confirm the change of account.":"Usługa logowania nie potwierdziła zmiany konta.",
  "This account is already in use on three computers.":"To konto działa już na trzech komputerach.",
  "This account has no Etiuda role in its organisation, so it holds no seat.":"To konto nie ma w swojej organizacji żadnej roli w Etiudzie, więc nie zajmuje miejsca w licencji.",
  "Its IT department can assign one.":"Może ją przydzielić dział IT organizacji.",
  "The organisation holds the Etiuda licence for this account.":"Licencja Etiudy dla tego konta należy do organizacji.",
  "Your organisation's licence follows the roles its IT department assigns, and this account has none, so it keeps its seat on the licence bought before.":"Licencja organizacji wynika z ról przydzielanych przez jej dział IT, a to konto nie ma żadnej, więc zachowuje miejsce w licencji kupionej wcześniej.",
  "The organisation has given this account a role, so it takes a seat on the organisation's licence as soon as one is free. The licence bought before is not used meanwhile.":"Organizacja przydzieliła temu kontu rolę, więc zajmie ono miejsce w licencji organizacji, gdy tylko jakieś się zwolni. Licencja kupiona wcześniej nie jest w tym czasie używana.",
  "Sign out on one of them, then select Try again. A computer unused for 30 days also gives up its place.":"Należy wylogować się na jednym z nich, a potem wybrać Spróbuj ponownie. Komputer nieużywany przez 30 dni również zwalnia miejsce.",
  "This account's organisation has not allowed Etiuda at its sign-in provider.":"Organizacja tego konta nie dopuściła Etiudy u swojego dostawcy logowania.",
  "Your organisation no longer gives this account access to Etiuda.":"Organizacja nie przyznaje już temu kontu dostępu do Etiudy.",
  "This desk keeps its catalog and works with it as before, but new revisions from the team no longer reach it. The organisation's IT department can give access again.":"To stanowisko zachowuje swój katalog i działa z nim jak dotąd, ale nowe wersje od zespołu już do niego nie trafiają. Dostęp może przywrócić dział IT organizacji.",
  "This desk keeps its catalog and works with it as before, but new revisions from the team no longer reach it. To ask for access: {CONTACT}.":"To stanowisko zachowuje swój katalog i działa z nim jak dotąd, ale nowe wersje od zespołu już do niego nie trafiają. W sprawie dostępu: {CONTACT}.",
  "This account's sign-in needs renewing.":"Logowanie tego konta wymaga odnowienia.",
  "This desk keeps its catalog and works with it as before. Signing in again, under Account, brings the team's new revisions back.":"To stanowisko zachowuje swój katalog i działa z nim jak dotąd. Po ponownym zalogowaniu się w części Konto nowe wersje od zespołu znów zaczną docierać.",
  "Its IT department can allow it; another account can be used meanwhile.":"Może to zmienić jej dział IT; do tego czasu można użyć innego konta.",
  "To ask for access: {CONTACT}. Another account can be used meanwhile.":"W sprawie dostępu: {CONTACT}. Do tego czasu można użyć innego konta.",
  "No Etiuda licence has a seat for this account.":"Żadna licencja Etiudy nie ma miejsca dla tego konta.",
  "Signed in. A seat needs a team leader's invitation by email, or a purchase. Another account can be used instead.":"Zalogowano. Miejsce w licencji wymaga zaproszenia od lidera zespołu na adres e-mail albo zakupu. Można też użyć innego konta.",
  "Signed in. A seat needs a team leader's invitation by email. Another account can be used instead.":"Zalogowano. Miejsce w licencji wymaga zaproszenia od lidera zespołu na adres e-mail. Można też użyć innego konta.",
  "The sign-in service cannot be reached just now.":"Usługa logowania jest teraz nieosiągalna.",
  "The folder cannot be reached just now.":"Folder jest teraz niedostępny.",
  "Etiuda Desk keeps working with the catalog it has. Last checked {WHEN}.":"Etiuda Desk działa dalej na katalogu, który już ma. Ostatnie sprawdzenie: {WHEN}.",
  "service not reached just now":"usługa chwilowo nieosiągalna",
  "Use another account":"Użyj innego konta",
  "Switch account":"Zmień konto", /* words: placeholder for the copywriter; the account card only, the door keeps Use another account */
  "Not signed in":"Bez logowania",
  /* words: copywriter and product designer, a managed computer (decision 49) */
  "Your organisation has not given this account access to Etiuda.":"Organizacja nie przyznała temu kontu dostępu do Etiudy.",
  "Its IT department can: asking them to assign the account is enough.":"Może to zrobić jej dział IT: wystarczy poprosić o przypisanie konta.",
  "To ask for access: {CONTACT}.":"W sprawie dostępu: {CONTACT}.",
  "This computer's profile did not keep this desk's key.":"Profil na tym komputerze nie zachował klucza tego stanowiska.",
  "The organisation's IT department can have the profile keep it.":"Dział IT organizacji może sprawić, że profil będzie go zachowywał.",
  "Only signing in waits.":"Czeka tylko logowanie.",
  "The rest of Etiuda Desk is available.":"Pozostała część Etiudy Desk jest dostępna.",
  "Etiuda Desk keeps working with the catalog it has.":"Etiuda Desk działa dalej na katalogu, który już ma.",
  /* The desk waits for machine policy to be read, or machine policy names another lead. */
  "Waiting for the organisation's settings":"Oczekiwanie na ustawienia organizacji",
  "Signing in is not possible yet: this Windows account is not allowed to read the organisation's settings for Etiuda. The computer's administrator can allow it.":"Logowanie nie jest jeszcze możliwe: to konto Windows nie ma prawa odczytu ustawień organizacji dla Etiudy. Może je nadać administrator komputera.",
  "The organisation's settings for Etiuda could not be read on this computer.":"Na tym komputerze nie udało się odczytać ustawień organizacji dla Etiudy.",
  "Etiuda Desk could not yet read what the organisation's IT set for this computer, so signing in waits. It keeps trying automatically.":"Etiuda Desk nie mogła jeszcze odczytać tego, co dział IT organizacji ustawił dla tego komputera, więc logowanie czeka. Próby są ponawiane automatycznie.",
  "Your organisation has assigned this computer to a different team leader. Contact: {CONTACT}.":"Organizacja przypisała ten komputer do innego lidera zespołu. Kontakt: {CONTACT}.",
  "Your organisation has assigned this computer to a different team leader. Contact your IT department.":"Organizacja przypisała ten komputer do innego lidera zespołu. Należy skontaktować się z działem IT.",
  /* Another account refused on a managed computer. */
  "This computer stays with the account it has.":"Ten komputer zostaje przy koncie, które już ma.",
  "Your organisation manages the accounts on this computer, so another account cannot sign in here; nothing changed. To ask about it: {CONTACT}.":"Organizacja zarządza kontami na tym komputerze, więc nie można się tu zalogować innym kontem; nic się nie zmieniło. W tej sprawie: {CONTACT}.",
  "Your organisation manages the accounts on this computer, so another account cannot sign in here; nothing changed. The organisation's IT department decides which account is used here.":"Organizacja zarządza kontami na tym komputerze, więc nie można się tu zalogować innym kontem; nic się nie zmieniło. O tym, jakie konto jest tu używane, decyduje dział IT organizacji.",
  "Managed by your organisation.":"Zarządzane przez organizację.",
  "Sign-in is not available on this computer. The organisation's IT department decides this.":"Logowanie nie jest dostępne na tym komputerze. Decyduje o tym dział IT organizacji.",
  "Sign-in is not available on this computer. Contact: {CONTACT}.":"Logowanie nie jest dostępne na tym komputerze. Kontakt: {CONTACT}.",
  "Your organisation gave this account its seat on this desk. Its IT department decides who uses Etiuda here, and with which account.":"Miejsce w licencji na tym stanowisku przydzieliła temu kontu organizacja. O tym, kto i jakim kontem korzysta tu z Etiudy, decyduje jej dział IT.",
  "Seat held · checked {WHEN}":"Miejsce zajęte · sprawdzono {WHEN}",
  "A shared computer: another person may sign in here, with an account of your organisation.":"Wspólny komputer: może się tu zalogować inna osoba, kontem organizacji.",
  "Set by your organisation":"Ustawione przez organizację",
  "Sync across computers":"Synchronizacja między komputerami",
  "This computer only":"Tylko na tym komputerze",
  "The synced copy on our service is deleted, and so is its key. Each computer keeps what it has. A computer signed in later starts without it, unless another computer still syncs. A reply deleted while sync is off may come back once sync is on again. If it does, delete it once more.":"Zsynchronizowana kopia w naszej usłudze zostanie usunięta, a razem z nią jej klucz. Każdy komputer zachowa to, co ma. Komputer zalogowany później zacznie bez niej, chyba że inny komputer nadal ją synchronizuje. Odpowiedź usunięta przy wyłączonej synchronizacji może wrócić po jej ponownym włączeniu. Wtedy wystarczy usunąć ją jeszcze raz.",
  "Account sync did not complete. Etiuda Desk retries on next start and daily.":"Synchronizacja konta nie została ukończona. Ponowna próba nastąpi przy następnym uruchomieniu i codziennie.",
  "A team leader can invite this account by its email address. The invitation appears here.":"Lider zespołu może zaprosić to konto na jego adres e-mail. Zaproszenie pojawi się tutaj.",
  "Syncing":"Synchronizacja działa",
  "Not syncing":"Synchronizacja nie działa",
  "Details":"Szczegóły",
  "Delete the synced copy":"Usuń zsynchronizowaną kopię",
  "Delete the synced copy?":"Usunąć zsynchronizowaną kopię?",
  "The sign-in is checked at etiuda.dev.":"Logowanie jest sprawdzane na etiuda.dev.",
  "Off everywhere. The synced copy is deleted as soon as this computer reaches our service.":"Wyłączona wszędzie. Zsynchronizowana kopia zostanie usunięta, gdy tylko ten komputer połączy się z naszą usługą.",
  "Off on this computer, but not yet everywhere: {CAUSE}, so your other computers have not been told. Etiuda Desk tries again by itself.":"Wyłączona na tym komputerze, ale jeszcze nie wszędzie: {CAUSE}, więc pozostałe komputery nie dostały tej informacji. Etiuda Desk sama ponowi próbę.",
  "your {PROVIDER} account is not signed in here or could not be reached":"konto {PROVIDER} nie jest tu zalogowane albo jest nieosiągalne",
  "Off on this computer. To end sync on your other computers too, sign in again in the browser.":"Wyłączona na tym komputerze. Aby zakończyć synchronizację także na pozostałych komputerach, należy zalogować się ponownie w przeglądarce.",
  "Sync starts after you sign in again in the browser. Changes made here meanwhile are kept, and are sent then.":"Synchronizacja ruszy po ponownym zalogowaniu się w przeglądarce. Zmiany wprowadzone tu w tym czasie zostają i zostaną wtedy wysłane.",
  "The keys to your synced copy were replaced on another computer. Sign in again in the browser to go on syncing. Changes made here that were not yet sent are kept, and are sent afterwards.":"Klucze do zsynchronizowanej kopii zostały wymienione na innym komputerze. Aby synchronizacja działała dalej, należy zalogować się ponownie w przeglądarce. Zmiany wprowadzone tutaj, a jeszcze niewysłane, zostają i zostaną wysłane po zalogowaniu.",
  "Changed on two computers. The newer change is in use.":"Zmieniono na dwóch komputerach. W użyciu jest nowsza zmiana.",
  "Use the other version":"Użyj drugiej wersji",
  "Use the newer version":"Użyj nowszej wersji",
  "Changed on two computers.":"Zmieniono na dwóch komputerach.",
  "Older version in use":"W\u00a0użyciu jest starsza wersja",
  "Using it removes the reply.":"Druga wersja usunie odpowiedź.",
  "Using it removes the scenario.":"Druga wersja usunie sytuację.",
  "Using it removes the category.":"Druga wersja usunie kategorię.",
  "Using it removes the catalog.":"Druga wersja usunie katalog.",
  "The other version could not be used.":"Nie udało się użyć drugiej wersji.",
  "Other changes":"Inne zmiany",
  "Catalog: {CATALOG}":"Katalog: {CATALOG}",
  "The order of replies":"Kolejność odpowiedzi",
  "The order of categories":"Kolejność kategorii",
  "The order of scenarios":"Kolejność sytuacji",
  "Your catalogs, edits and settings now follow you to every computer you sign in on. You can turn this off in Account.":"Własne katalogi, zmiany i ustawienia będą teraz dostępne na każdym komputerze, na którym nastąpi zalogowanie. Można to wyłączyć w Koncie.",
  "Not available on this account: {REASON}.":"Niedostępna na tym koncie: {REASON}.",
  "Sync across computers is not available on this account: {REASON}.":"Synchronizacja między komputerami jest niedostępna na tym koncie: {REASON}.",
  "this computer cannot keep it locked for this Windows account":"ten komputer nie może przechowywać jej zamkniętej dla tego konta Windows",
  "Your organisation has not turned this on.":"Organizacja nie włączyła tej funkcji.",
  "Paused since {DATE}. It resumes when this computer reaches our service.":"Wstrzymana od {DATE}. Zostanie wznowiona, gdy komputer połączy się z naszą usługą.",
  "Sync is full, so new changes stay on this computer until something is removed.":"Miejsce na synchronizację jest pełne, więc nowe zmiany zostają na tym komputerze, dopóki czegoś się nie usunie.",
  "Sync paused until this account holds a seat.":"Synchronizacja wstrzymana do czasu uzyskania miejsca w licencji.",
  "This computer no longer syncs: this account syncs at most 64 computers, and this one had gone longest without use. What it already holds stays readable here. Turning sync on here again brings it back, though another computer may then stop syncing the same way.":"Ten komputer już się nie synchronizuje: konto synchronizuje najwyżej 64 komputery, a ten był najdłużej nieużywany. To, co już na nim jest, pozostaje tu czytelne. Ponowne włączenie synchronizacji tutaj przywraca go, choć inny komputer może wtedy w ten sam sposób przestać się synchronizować.",
  "This computer no longer syncs: sync was turned off for it on another of this account's computers. What it already holds stays readable here. Turning sync on here again brings it back.":"Ten komputer już się nie synchronizuje: synchronizację dla niego wyłączono na innym komputerze tego konta. To, co już na nim jest, pozostaje tu czytelne. Ponowne włączenie synchronizacji tutaj przywraca go.",
  "this computer cannot reach our service":"ten komputer nie może połączyć się z naszą usługą",
  "our service is busy":"nasza usługa jest teraz zajęta",
  "our service turned down this computer's last request":"nasza usługa odrzuciła ostatnią prośbę tego komputera",
  "Sync paused: {REASON}. Retries automatically.":"Synchronizacja wstrzymana: {REASON}. Ponowna próba nastąpi automatycznie.",
  "Sync paused: {REASON}. Retries at {TIME}.":"Synchronizacja wstrzymana: {REASON}. Ponowna próba nastąpi o {TIME}.",
  "Sync paused: {REASON}. Retries on next start and daily.":"Synchronizacja wstrzymana: {REASON}. Ponowna próba nastąpi przy następnym uruchomieniu i codziennie.",
  "Sync paused while sign-in is refused.":"Synchronizacja wstrzymana z powodu odrzuconego logowania.",
  "Turned off everywhere from another computer. Your organisation keeps sync on for this computer, so a new synced copy starts from what is on it.":"Wyłączona wszędzie z innego komputera. Organizacja utrzymuje synchronizację na tym komputerze, więc nowa zsynchronizowana kopia powstaje z jego zawartości.",
  "Not connected yet. Sync starts once this computer reaches our service.":"Jeszcze bez połączenia. Synchronizacja ruszy, gdy komputer połączy się z naszą usługą.",
  "Sync paused while offline. Resumes when connected.":"Synchronizacja wstrzymana z powodu braku połączenia. Zostanie wznowiona po połączeniu.",
  "Sign-in":"Logowanie",
  "{PROVIDER} · work accounts of the organisation":"{PROVIDER} · konta służbowe organizacji",
  "{PROVIDER} · work accounts":"{PROVIDER} · konta służbowe",
  "{PROVIDER} · accounts the organisation allows":"{PROVIDER} · konta dopuszczone przez organizację",
  /* words: copywriter */
  "Withdrawing the request to join":"Wycofywanie prośby o dołączenie",
  "The team cannot take more requests now. This computer will ask again.":"Zespół nie przyjmuje teraz więcej próśb. Ten komputer ponowi prośbę.",
  "Signed out.":"Wylogowano.",
  "Preview only.":"Tylko podgląd.",
  "Sign-in is not set up yet, so nothing here is sent.":"Logowanie nie jest jeszcze uruchomione, więc nic stąd nie zostanie wysłane.",
  "Sign-in is not set up yet, so nothing was sent. This is a preview.":"Logowanie nie jest jeszcze uruchomione, więc nic nie wysłano. To tylko podgląd.",
  "Copied":"Skopiowano",
  "Browser did not open?":"Przeglądarka się nie otworzyła?",
  "Paste this link into a browser on this computer.":"Link można wkleić w przeglądarkę na tym komputerze.",
  "Signing in needs a keyring, and none is open on this computer.":"Logowanie wymaga magazynu kluczy, a na tym komputerze żaden nie jest otwarty.",
  "Installing or unlocking GNOME Keyring or KDE Wallet, then reopening Etiuda Desk, lets this computer sign in.":"Po zainstalowaniu lub odblokowaniu GNOME Keyring albo Portfela KDE i ponownym otwarciu Etiudy Desk ten komputer będzie mógł się zalogować.",
  "Installing or unlocking GNOME Keyring or KDE Wallet, then reopening Etiuda Desk, makes it available.":"Po zainstalowaniu lub odblokowaniu GNOME Keyring albo Portfela KDE i ponownym otwarciu programu będzie to możliwe.",
  "No keyring is open on this computer, so the sign-in is not kept and each renewal asks for it again.":"Na tym komputerze nie jest otwarty żaden magazyn kluczy, więc logowanie nie jest zachowywane i każde odnowienie wymaga ponownego logowania.",
  "Installing or unlocking GNOME Keyring or KDE Wallet, then reopening Etiuda Desk, keeps it.":"Po zainstalowaniu lub odblokowaniu GNOME Keyring albo Portfela KDE i ponownym otwarciu programu logowanie będzie zachowywane.",
  "A team key needs a keyring to be kept, and none is open on this computer.":"Przechowanie klucza zespołu wymaga magazynu kluczy, a na tym komputerze żaden nie jest otwarty.",
  "Taking your catalogs, edits and settings to your other computers needs a keyring, and none is open on this computer.":"Przenoszenie własnych katalogów, zmian i ustawień na inne komputery wymaga magazynu kluczy, a na tym komputerze żaden nie jest otwarty.",
  "What happens":"Co się stanie",
  "The browser opens the sign-in page":"W przeglądarce otwiera się strona logowania",
  "You choose your account there":"Tam wybiera się konto",
  "Etiuda Desk carries on here by itself":"Etiuda Desk sama przechodzi dalej",
  "Signing in":"Logowanie",
  "The desk opens as it is, and Sign in stays in the bar at the top for later.":"Stanowisko otworzy się bez zmian, a przycisk Zaloguj się zostaje na pasku u góry na później.",
  "Led by {LEAD}":"Prowadzi {LEAD}",
  "No team yet":"Jeszcze bez zespołu",
  "Seat":"Miejsce w licencji",
  "On up to three computers; this is one of them.":"Na najwyżej trzech komputerach; to jeden z nich.",
  "Last checked":"Ostatnie sprawdzenie",
  "Sign out":"Wyloguj się",
  "Signing out…":"Wylogowywanie…",
  "Unsent changes stay on this computer and are sent when this account signs in here again.":"Niewysłane zmiany pozostaną na tym komputerze i\u00a0zostaną wysłane po ponownym zalogowaniu się tutaj na to konto.",
  "Changes on this computer may not have reached your other computers yet.":"Zmiany z\u00a0tego komputera mogły jeszcze nie dotrzeć na pozostałe komputery.",
  "{N} change has not been sent to the team leader yet.":"{N} zmiana nie została jeszcze wysłana do lidera zespołu.",
  "few␟{N} changes have not been sent to the team leader yet.":"{N} zmiany nie zostały jeszcze wysłane do lidera zespołu.",
  "many␟{N} changes have not been sent to the team leader yet.":"{N} zmian nie zostało jeszcze wysłanych do lidera zespołu.",
  "{N} changes have not been sent to the team leader yet.":"{N} zmian nie zostało jeszcze wysłanych do lidera zespołu.",
  "{N} change has not been sent to your other computers yet.":"{N} zmiana nie została jeszcze wysłana na pozostałe komputery.",
  "few␟{N} changes have not been sent to your other computers yet.":"{N} zmiany nie zostały jeszcze wysłane na pozostałe komputery.",
  "many␟{N} changes have not been sent to your other computers yet.":"{N} zmian nie zostało jeszcze wysłanych na pozostałe komputery.",
  "{N} changes have not been sent to your other computers yet.":"{N} zmian nie zostało jeszcze wysłanych na pozostałe komputery.",
  "few␟{N} changes have not been sent to the team leader or your other computers yet.":"{N} zmiany nie zostały jeszcze wysłane do lidera zespołu ani na pozostałe komputery.",
  "many␟{N} changes have not been sent to the team leader or your other computers yet.":"{N} zmian nie zostało jeszcze wysłanych do lidera zespołu ani na pozostałe komputery.",
  "{N} changes have not been sent to the team leader or your other computers yet.":"{N} zmian nie zostało jeszcze wysłanych do lidera zespołu ani na pozostałe komputery.",
  "This desk signs in with a Microsoft or Google account to hold its seat. The sign-in is checked at etiuda.dev. The licence service keeps the account's name, address and picture. The licence's owner and administrators, and the leader of a team this account joins or asks to join, see all three. Other team leaders and people on the same team see the name only.":"To stanowisko loguje się kontem Microsoft lub Google, aby zajmować miejsce w licencji. Logowanie jest sprawdzane na etiuda.dev. Usługa licencji przechowuje imię, nazwisko, adres e-mail i zdjęcie z tego konta. Widzą je właściciel i administratorzy licencji oraz lider zespołu, do którego konto należy lub prosi o przyjęcie. Pozostali liderzy i osoby z tego samego zespołu widzą tylko imię i nazwisko.",
  "This desk signs in with a Microsoft or Google account to hold its seat. The sign-in is checked at etiuda.dev. The licence's owner and administrators, and the leader of a team this account joins or asks to join, see the account's name, address and picture. Other team leaders and people on the same team see the name only.":"To stanowisko loguje się kontem Microsoft lub Google, aby zajmować miejsce w licencji. Logowanie jest sprawdzane na etiuda.dev. Imię, nazwisko, adres e-mail i zdjęcie z tego konta widzą właściciel i administratorzy licencji oraz lider zespołu, do którego konto należy lub prosi o przyjęcie. Pozostali liderzy i osoby z tego samego zespołu widzą tylko imię i nazwisko.",
  "After signing out, open conversations stay on this computer, encrypted, for 30 days, and come back if this account signs in here in that time.":"Po wylogowaniu otwarte rozmowy zostają na tym komputerze w postaci zaszyfrowanej przez 30 dni i wracają, jeśli to konto zaloguje się tu w tym czasie.",
  "This computer cannot encrypt open conversations. After signing out, they are lost when Etiuda Desk quits or another account signs in.":"Ten komputer nie może zaszyfrować otwartych rozmów. Po wylogowaniu zostaną utracone, gdy Etiuda Desk zakończy działanie albo zaloguje się inne konto.",
  "Open conversations left on this computer were removed on {DATE}, because they are kept for 30 days. Nothing else was removed.":"Otwarte rozmowy pozostawione na tym komputerze usunięto {DATE}, ponieważ są przechowywane przez 30 dni. Niczego innego nie usunięto.",
  "No seat is free on the organisation's licence just now.":"W licencji organizacji nie ma teraz wolnego miejsca.",
  // The copywriter's, the four lines below
  "The organisation's Etiuda licence gives a seat to each person its team leaders add.":"Licencja Etiudy tej organizacji daje miejsce każdej osobie dodanej przez jej liderów zespołów.",
  "The team leader invites this account by its email address. The invitation appears here.":"Lider zespołu zaprasza to konto na jego adres e-mail. Zaproszenie pojawi się tutaj.",
  "Address not verified by {PROVIDER}. The team leader confirms it next: {LEAD}. This computer then takes its seat automatically.":"Adres nie został potwierdzony przez {PROVIDER}. Teraz potwierdza go lider zespołu: {LEAD}. Potem ten komputer automatycznie zajmie miejsce.",
  "This account is invited to join {TEAM} by its team leader.":"Lider zespołu {TEAM} zaprasza to konto do zespołu.",
  "Address not verified by {PROVIDER}. The team leader confirms it next. This computer then takes its seat automatically.":"Adres nie został potwierdzony przez {PROVIDER}. Teraz potwierdza go lider zespołu. Potem ten komputer automatycznie zajmie miejsce.",
  "This account's own trial is running.":"Trwa własny okres próbny tego konta.",
  "Trial until {DATE}. A team leader can add this account at any time.":"Okres próbny do {DATE}. Lider zespołu może dodać to konto w dowolnej chwili.",
  "Signed in. This computer takes a seat automatically when one is free.":"Zalogowano. Ten komputer automatycznie zajmie miejsce, gdy któreś się zwolni.",
  "This desk's seat is due for renewal.":"Miejsce w licencji dla tego stanowiska czeka na odnowienie.",
  "It renews automatically when the sign-in service next answers.":"Odnowi się automatycznie, gdy usługa logowania znów odpowie.",
  "This computer could not renew its sign-in by itself.":"Ten komputer nie zdołał sam odnowić logowania.",
  "Signing in again renews it.":"Ponowne zalogowanie je odnowi.",
  "The sign-in did not finish.":"Logowanie nie zostało dokończone.",
  "Nothing changed, and signing in can be tried again.":"Nic się nie zmieniło, a logowanie można ponowić.",
  "This account will leave the team on all its computers. The team's catalogs stay on them, with no new revisions.":"To konto opuści zespół na wszystkich swoich komputerach. Katalogi zespołu pozostaną na nich, ale bez nowych wersji.",
  "This account left {TEAM}.":"To konto opuściło zespół: {TEAM}.",
  "This account left a team led by {LEAD}.":"To konto opuściło zespół, który prowadzi {LEAD}.",
  "This account left a team.":"To konto opuściło zespół.",
  "The team leader decides on a request to join again.":"O ponownym dołączeniu decyduje lider zespołu.",
  "The request to join again was declined.":"Prośba o ponowne dołączenie została odrzucona.",
  "The request to join again is waiting for the team leader.":"Prośba o ponowne dołączenie czeka na decyzję lidera zespołu.",
  "This desk will leave the team. Its catalogs stay here, with no new revisions.":"To stanowisko opuści zespół. Katalogi zespołu zostaną tutaj, bez nowych wersji.",
  "This desk has not left the team.":"To stanowisko nie opuściło zespołu.",
  "This desk left this team on {DATE}. Join it again?":"To stanowisko opuściło ten zespół {DATE}. Dołączyć do niego ponownie?",
  "This team no longer includes this desk.":"To stanowisko nie należy już do tego zespołu.",
  "The organisation's IT sets this desk's team.":"Zespół tego stanowiska ustawia dział IT organizacji.",
  "The team no longer includes this desk":"To stanowisko nie należy już do zespołu",
  "{TEAM} no longer includes this desk":"To stanowisko nie należy już do zespołu {TEAM}",
  "The catalog opens automatically once the team leader accepts this desk again.":"Katalog otworzy się automatycznie, gdy lider zespołu ponownie przyjmie to stanowisko.",
  "The team's catalog is listed in the Library once the team leader accepts this desk again.":"Katalog zespołu pojawi się na liście w\u00a0Bibliotece, gdy lider zespołu ponownie przyjmie to stanowisko.",
  /* The copywriter's words. */
  "This desk is no longer a member of the team. Ask the team leader to admit it again.":"To stanowisko nie należy już do zespołu. Należy poprosić lidera zespołu o ponowne przyjęcie.",
  /* The copywriter's words. */
  /* The copywriter's words. */
  "Withdrawing the request. The team leader may still see it for a short time.":"Trwa wycofywanie prośby. Lider zespołu może ją jeszcze przez chwilę widzieć.",
  /* The copywriter's words. */
  /* The copywriter's words. */
  "The request is withdrawn once the team's licence is renewed. Until then the team leader may still see it.":"Prośba zostanie wycofana po odnowieniu licencji zespołu. Do tego czasu lider zespołu może ją jeszcze widzieć.",
  /* The copywriter's words. */
  "This desk has left the team and keeps nothing the invitation gave it.":"To stanowisko opuściło zespół i nie ma już niczego, co dało mu zaproszenie.",
  "Its request is being withdrawn. The team leader may still see it for a short time.":"Prośba jest wycofywana. Lider zespołu może ją jeszcze przez chwilę widzieć.",
  "Its request is withdrawn once the team's licence is renewed. Until then the team leader may still see it.":"Prośba zostanie wycofana po odnowieniu licencji zespołu. Do tego czasu lider zespołu może ją jeszcze widzieć.",
  "Its request is withdrawn, and the team leader no longer sees it.":"Prośba została wycofana i lider zespołu już jej nie widzi.",
  /* The copywriter's words. */
  "Its request could not be withdrawn. The team leader may still see it until it expires.":"Nie udało się wycofać prośby. Lider zespołu może ją widzieć do czasu jej wygaśnięcia.",
  "To join, a new invitation from the team leader is needed.":"Aby dołączyć, potrzebne jest nowe zaproszenie od lidera zespołu.",
  /* The copywriter's words. */
  /* The copywriter's words (board 1014): joining, already on a team, Team catalog, and Private mark. */
  "Team catalog":"Katalog zespołowy",
  "Private":"Prywatny",
  "The team leader sees nothing of this catalog: its name, revision, content, the changes made here, or that it is used. Marking it Private withdraws what this desk shared of it. What the team leader's Studio already received stays there.":"Lider zespołu nie widzi niczego z tego katalogu: nazwy, wersji, treści, zmian wprowadzonych na tym stanowisku ani tego, że jest tu używany. Oznaczenie jako Prywatny wycofuje to, co stanowisko z niego udostępniło. To, co Studio lidera zespołu już otrzymało, pozostaje w Studiu.",
  "This catalog is no longer private: the team leader can now see it, its content and this desk's changes to it.":"Ten katalog nie jest już prywatny: lider zespołu może teraz widzieć ten katalog, jego treść i zmiany wprowadzone w nim na tym stanowisku.",
  "Newest revision {E}, published {WHEN}. Team message: {AGE}.":"Najnowsza wersja {E}, opublikowana {WHEN}. Wiadomość zespołu: {AGE}.",
  "No revision is published for this team yet. The first opens here automatically.":"Ten zespół nie ma jeszcze opublikowanej wersji. Pierwsza otworzy się tu automatycznie.",
  "No revision is published for this team yet. When the first one is published, Etiuda Desk will ask whether to load it.":"Ten zespół nie ma jeszcze opublikowanej wersji. Gdy pojawi się pierwsza, Etiuda Desk zapyta, czy ją wczytać.",
  /* The copywriter's words, board 989: a network that refuses the relay's push socket, on the team's row and its hover. */
  "On this network the team's updates arrive about once a minute, not live.":"W tej sieci aktualizacje zespołu docierają mniej więcej co minutę, a nie na bieżąco.",
  "This network blocks the live connection. Etiuda Desk checks for updates about once a minute instead.":"Ta sieć blokuje połączenie na żywo. Etiuda Desk sprawdza aktualizacje mniej więcej co minutę.",
  /* The copywriter's words, a team file naming a relay this build does not use: one sentence and the next, on the row whole. */
  "This team uses a service this version of Etiuda Desk does not support, so this desk no longer receives its updates.":"Ten zespół korzysta z usługi, której ta wersja Etiudy Desk nie obsługuje, więc stanowisko nie otrzymuje już aktualizacji zespołu.",
  "{TEAM} uses a service this version of Etiuda Desk does not support, so this desk no longer receives its updates.":"Zespół {TEAM} korzysta z usługi, której ta wersja Etiudy Desk nie obsługuje, więc stanowisko nie otrzymuje już aktualizacji zespołu.",
  "Ask the team leader for a new invitation.":"Należy poprosić lidera zespołu o nowe zaproszenie.",
  "Another catalog of the team has a newer revision.":"Inny katalog zespołu ma nowszą wersję.",
  "Other catalogs of the team with a newer revision: {N}.":"Inne katalogi zespołu z nowszą wersją: {N}.",
  "At the request of the team leader's Studio, a copy of the catalog in use here was sent to the team.":"Na prośbę Studia lidera zespołu przesłano zespołowi kopię katalogu używanego na tym stanowisku.",
  "At the request of the team leader's Studio, a copy of the catalog in use here was sent to the team leader alone.":"Na prośbę Studia lidera zespołu przesłano kopię katalogu używanego na tym stanowisku wyłącznie liderowi zespołu.",
  /* The copywriter's words: said where a catalog is marked private or the lead's switch goes off. */
  "The copy of this catalog shared with the team has been withdrawn. What the team leader has already opened cannot be withdrawn.":"Kopia tego katalogu udostępniona zespołowi została wycofana. Tego, co zostało już otwarte przez lidera zespołu, nie można wycofać.",
  /* The copywriter's words: the copy the relay channel kept beside the team's edition. */
  "{FILE} was not sent to the team: the team's revision had changed in the meantime, from another computer or from an earlier send of this one. It is kept beside the catalog in the team's folder on this computer, and can be opened and published again if it is the revision wanted.":"Pliku {FILE} nie wysłano zespołowi: wersja zespołu zmieniła się w międzyczasie, z innego komputera albo po wcześniejszym wysłaniu z tego. Plik zostaje obok katalogu w folderze zespołu na tym komputerze; można go otworzyć i opublikować ponownie, jeśli to właściwa wersja.",
  "More files kept the same way: {N}.":"Więcej plików zachowanych w ten sam sposób: {N}.",
  /* The copywriter's words */
  "Notify the team leader.":"Należy powiadomić lidera zespołu.",
  "The team's keys were replaced while this computer was away, so it can no longer open the team's catalog.":"Klucze zespołu zostały wymienione, gdy ten komputer był nieobecny, więc nie może on już otworzyć katalogu zespołu.",
  "Sign in again in the browser to get the new ones. The team leader needs to do nothing. Until then it shows the last revision it received.":"Aby otrzymać nowe, należy zalogować się ponownie w przeglądarce. Lider zespołu nie musi nic robić. Do tego czasu pokazuje ostatnią otrzymaną wersję.",
  "This team's changes need a newer version of Etiuda Desk.":"Zmiany w tym zespole wymagają nowszej wersji Etiudy Desk.",
  "They will arrive after the update.":"Dotrą po aktualizacji.",
  "Next replies":"Kolejne odpowiedzi",
  "Commits the firm":"Zobowiązuje firmę",
  "Does not commit the firm":"Nie zobowiązuje firmy",
  "Commitment":"Zobowiązanie",
  "Commitment: the firm is bound by this.":"Zobowiązanie: firma jest do tego zobowiązana wobec klienta.",
  "the catalog's":"z katalogu",
  "yours":"własna",
  "yours; the catalog's has changed":"własna; lista z katalogu się zmieniła",
  "added":"dodana",
  "Take it off the list":"Usuń z listy",
  "Your list":"Własna lista",
  "Replaces the catalog's on this desk, and travels in your exports.":"Zastępuje listę z katalogu na tym stanowisku i trafia do eksportów.",
  "Back to the catalog's":"Wróć do listy z katalogu",
  "The catalog's list":"Lista z katalogu",
  "Change anything and this reply follows your own list instead.":"Po każdej zmianie ta odpowiedź będzie korzystać z własnej listy.",
  "The catalog's list has changed since you made yours: {LIST}":"Lista z katalogu zmieniła się od utworzenia własnej: {LIST}",
  "The catalog's list: {LIST}":"Lista z katalogu: {LIST}",
  "Add a reply":"Dodaj odpowiedź",
  "Yours, not the catalog's.":"Pieczątka własna, nie z katalogu.",
  "The catalog does not stamp this reply; your desk and your exports will.":"Katalog nie oznacza tej odpowiedzi pieczątką; to stanowisko i jego eksporty tak.",
  "The catalog stamps this reply.":"Katalog oznacza tę odpowiedź pieczątką.",
  "The stamp is hidden on this desk. Reset shows it again.":"Pieczątka jest ukryta na tym stanowisku. Przywróć pokazuje ją ponownie.",
  "Next after":"Po odpowiedzi:",
  "Next reply 1":"Kolejna odpowiedź 1",
  "Next reply 2":"Kolejna odpowiedź 2",
  "Next reply 3":"Kolejna odpowiedź 3",
  "Next reply 4":"Kolejna odpowiedź 4",
  "Copy the first of the replies offered after the last one sent":"Kopiuje pierwszą odpowiedź proponowaną po ostatnio wysłanej",
  "Copy the second of the replies offered after the last one sent":"Kopiuje drugą odpowiedź proponowaną po ostatnio wysłanej",
  "Copy the third of the replies offered after the last one sent":"Kopiuje trzecią odpowiedź proponowaną po ostatnio wysłanej",
  "Copy the fourth of the replies offered after the last one sent":"Kopiuje czwartą odpowiedź proponowaną po ostatnio wysłanej",
  "Show the next replies":"Pokaż kolejne odpowiedzi",
  "This conversation":"Ta rozmowa",
  "{KEY} back to the replies":"{KEY}: powrót do odpowiedzi",
  "The last reply sent appears here, with what can follow it":"Tu pojawi się ostatnia wysłana odpowiedź i to, co może po niej nastąpić",
  "Now":"Teraz",
  "then":"potem",
  "To choose from next: {N}.":"Dalej do wyboru: {N}.",
  "Replies or next replies":"Odpowiedzi albo kolejne odpowiedzi",
  "Switch between the replies and the next replies while nothing is being typed":"Przełącza między listą odpowiedzi a kolejnymi odpowiedziami, gdy nic nie jest wpisywane",
  "{NAME}, a team member":"Członek zespołu: {NAME}",
  "A team member":"Członek zespołu",
  "See what changed":"Zobacz zmiany",
  "A catalog of its own":"Osobny katalog",
  "Your edits are with the team":"Własne zmiany są już u zespołu",
  "Your edits are saved on this computer and sent to the team when it can receive them. To send them now, Export saves them as a catalog file for the team leader.":"Zmiany są zapisane na tym komputerze i zostaną wysłane do zespołu, gdy będzie mógł je przyjąć. Aby przekazać je od razu, Eksportuj zapisze je w pliku katalogu dla lidera zespołu.",
  "Your edits are saved on this computer.":"Zmiany są zapisane na tym komputerze.",
  "Your own replies":"Własne odpowiedzi",
  "Your edits to it come back when it is loaded again":"Własne zmiany w tym katalogu wrócą po jego ponownym wczytaniu",
  "In the team's revision":"W wersji zespołu",
  "At {DESK}":"{DESK}",
  "Back to the Library":"Wróć do Biblioteki",
  "Take this text":"Przejmij tę treść",
  "Now in your edits":"Już we własnych zmianach",
  "Now in {CAT}":"Już w kategorii {CAT}",
  "Give it back":"Oddaj odpowiedź",
  "Drag it onto one of your categories, or press Enter to choose one":"Odpowiedź można przeciągnąć na jedną ze swoich kategorii albo wybrać kategorię z listy po naciśnięciu Enter",
  "Find a category":"Znajdź kategorię",
  "a category's name":"nazwa kategorii",
  "Add {CAT} as a category of this desk":"Dodaj {CAT} jako kategorię tego stanowiska",
  "Drop it on one of your categories.":"Odpowiedź należy upuścić na jednej z własnych kategorii.",
  "Drop it on one of your categories, or on + to add {CAT}.":"Odpowiedź należy upuścić na jednej z własnych kategorii albo na +, aby dodać kategorię {CAT}.",
  "That team member's replies match the team's revision.":"Odpowiedzi tego członka zespołu są takie same jak w wersji zespołu.",
  "The name on this desk":"Imię na tym stanowisku",
  "{NAME} comes from your account: the first name and the first letter of the surname. Replies that sign with your name use it. It can be changed here at any time.":"{NAME} pochodzi z konta: to imię i pierwsza litera nazwiska. Ta nazwa trafia do odpowiedzi podpisywanych imieniem. Można ją zmienić tutaj w dowolnej chwili.",
  "{NAME} is the name on your account. Replies that sign with your name use it. It can be changed here at any time.":"{NAME} to nazwa z konta. Trafia do odpowiedzi podpisywanych imieniem. Można ją zmienić tutaj w dowolnej chwili.",
  "Etiuda Desk starts with a sign-in.":"Etiuda Desk zaczyna się od zalogowania.",
  "Sign in with Microsoft or Google to use the team's seat, if this account is already accepted, or to start a 14-day trial. A team leader's invitation appears here.":"Należy zalogować się kontem Microsoft lub Google, aby korzystać z miejsca w zespole, jeśli to konto zostało już przyjęte, albo rozpocząć 14-dniowy okres próbny. Tutaj pojawi się zaproszenie od lidera zespołu.",
  "Signing in needs an internet connection. The buttons appear here by themselves once this computer is online.":"Logowanie wymaga połączenia z internetem. Przyciski pojawią się tu same, gdy komputer będzie online.",
  "The request to join is waiting.":"Prośba o dołączenie czeka.",
  "Trial ended on {DESK_END}. Catalogs open again once the team leader accepts the request: {LEAD}.":"Okres próbny zakończył się {DESK_END}. Katalogi otworzą się ponownie po przyjęciu prośby przez lidera zespołu: {LEAD}.",
  "The requests to join are waiting.":"Prośby o dołączenie czekają.",
  "Trial ended on {DESK_END}. Catalogs open again once one of these team leaders accepts a request: {LEADS}.":"Okres próbny zakończył się {DESK_END}. Katalogi otworzą się ponownie, gdy jeden z tych liderów zespołów przyjmie prośbę: {LEADS}.",
  "Trial, day {N} of 14. Requests to join wait for one of these team leaders: {LEADS}.":"Okres próbny, dzień {N} z 14. Prośby o dołączenie czekają na odpowiedź jednego z liderów zespołów: {LEADS}.",
  "Trial ended on {DESK_END}. Catalogs open again once the team leader accepts the request.":"Okres próbny zakończył się {DESK_END}. Katalogi otworzą się ponownie po przyjęciu prośby przez lidera zespołu.",
  "Catalogs open once the team leader accepts the request: {LEAD}.":"Katalogi otworzą się po przyjęciu prośby przez lidera zespołu: {LEAD}.",
  "Catalogs open once the team leader accepts the request.":"Katalogi otworzą się po przyjęciu prośby przez lidera zespołu.",
  "Catalogs open once one of these team leaders accepts a request: {LEADS}.":"Katalogi otworzą się, gdy jeden z tych liderów zespołów przyjmie prośbę: {LEADS}.",
  "The trial ended on {DESK_END}. This account's organisation has an Etiuda licence, so a team leader can add this account. Buying a licence also opens the catalogs.":"Okres próbny zakończył się {DESK_END}. Organizacja tego konta ma licencję Etiudy, więc lider zespołu może dodać to konto. Katalogi otworzą się też po zakupie licencji.",
  "The trial ended on {DESK_END}. Buying a licence opens the catalogs again.":"Okres próbny zakończył się {DESK_END}. Katalogi otworzą się ponownie po zakupie licencji.",
  "This account's seat ended on {ENDED}.":"Miejsce tego konta w licencji wygasło {ENDED}.",
  "Etiuda Desk works on this computer until {DATE}, then stops. A purchase, or a team leader adding this account, restores the seat.":"Etiuda Desk działa na tym komputerze do {DATE}, a potem się zatrzyma. Miejsce przywróci zakup albo dodanie tego konta przez lidera zespołu.",
  "Seat ended {ENDED} · Etiuda Desk stops {DATE}":"Miejsce wygasło {ENDED} · Etiuda Desk zatrzyma się {DATE}",
  "This account's seat has ended; Etiuda Desk stops on {DATE}.":"Miejsce tego konta wygasło; Etiuda Desk zatrzyma się {DATE}.",
  /* A seat taken back: the copywriter's words. */
  "This account's seat on the team has been taken back.":"Miejsce tego konta w zespole zostało odebrane.",
  /* Signed out everywhere by an administrator: the designer's words. */
  "An administrator has signed this account out everywhere.":"To konto zostało wylogowane wszędzie przez administratora.",
  "Sign in again to continue.":"Aby kontynuować, należy zalogować się ponownie.",
  /* Removed from the licence by its owner or an administrator: the designer's words. */
  "This account was removed from this licence, so Etiuda Desk cannot be used with it.":"To konto zostało usunięte z tej licencji, więc nie można z nim korzystać z Etiudy Desk.",
  "The licence's owner or an administrator can add it again. Your work stays on this computer.":"Ponownie dodać je może właściciel licencji lub administrator. Praca zostaje na tym komputerze.",
  "Signed out by a newer sign-in":"Wylogowano po nowszym logowaniu",
  "This account signed in on another computer. Sign in again to use Etiuda Desk here.":"To konto zalogowało się na innym komputerze. Aby korzystać tu z Etiudy Desk, należy zalogować się ponownie.",
  "Ask the team leader for a new invitation to this email address, then sign in again.":"Należy poprosić lidera zespołu o nowe zaproszenie na ten adres e-mail, a następnie zalogować się ponownie.",
  "Sign in again":"Zaloguj się ponownie",
  "The sign-in has not been checked since {DATE}.":"Od {DATE} nie można było sprawdzić logowania.",
  "Connect to the internet, or sign in again.":"Potrzebne jest połączenie z internetem albo ponowne zalogowanie.",
  "Etiuda Desk has stopped on this computer.":"Etiuda Desk zatrzymała się na tym komputerze.",
  "Etiuda Desk stopped on {DATE}: {WHY}. Sign in with an account that has a seat, buy a licence, or ask a team leader to add this account.":"Etiuda Desk zatrzymała się {DATE}: {WHY}. Należy zalogować się kontem z miejscem w licencji, kupić licencję albo poprosić lidera zespołu o dodanie tego konta.",
  "its trial ended":"skończył się jej okres próbny",
  "the licence ended":"wygasła licencja",
  "the seat on the team {LEAD} leads ended":"wygasło miejsce w zespole, który prowadzi {LEAD}",
  "the seat on the team ended":"wygasło miejsce w zespole",
  "the organisation's licence no longer gives this account a seat":"licencja organizacji nie daje już temu kontu miejsca",
  "Trial · until {DATE}":"Okres próbny · do {DATE}",
  "This account now works on its own licence and has left {TEAM}. Ending that licence's subscription returns it to {TEAM} while the team's trial lasts.":"To konto działa teraz na własnej licencji i opuściło zespół {TEAM}. Zakończenie subskrypcji tej licencji przywraca je do zespołu {TEAM}, dopóki trwa okres próbny zespołu.",
  "This account now works on its own licence and has left the team it was on. Ending that licence's subscription returns it to that team while the team's trial lasts.":"To konto działa teraz na własnej licencji i opuściło zespół, w którym było. Zakończenie subskrypcji tej licencji przywraca je do tego zespołu, dopóki trwa jego okres próbny.",
  "Trial, day {N} of 14":"Okres próbny, dzień {N} z 14",
  "The trial this account had a seat on has ended, and the licence bought after it has no free seat for this account.":"Okres próbny, w którym to konto miało miejsce, zakończył się, a w kupionej potem licencji nie ma dla niego wolnego miejsca.",
  "The licence's owner or an administrator can add seats or admit you again. Your work stays on this computer.":"Właściciel licencji albo administrator może dodać miejsca lub ponownie przyjąć to konto. Praca zostaje na tym komputerze.",
  "This account's one trial covers both Etiuda Desk and Etiuda Studio.":"Jeden okres próbny tego konta obejmuje zarówno Etiudę Desk, jak i Etiudę Studio.",
  "Licence · paid until {ENDS}":"Licencja · opłacona do {ENDS}",
  "Team's licence · until {ENDS}":"Licencja zespołu · do {ENDS}",
  "A seat on the team {TEAM}; it renews by itself.":"Miejsce w zespole: {TEAM}; odnawia się samo.",
  "A seat on a team; it renews by itself.":"Miejsce w zespole; odnawia się samo.",
  "Trial, day {N} of 14. The request to join waits for the team leader: {LEAD}.":"Okres próbny, dzień {N} z 14. Prośba o dołączenie czeka na odpowiedź lidera zespołu: {LEAD}.",
  "Trial, day {N} of 14. The request to join waits for the team leader.":"Okres próbny, dzień {N} z 14. Prośba o dołączenie czeka na odpowiedź lidera zespołu.",
  "This account has a seat on its organisation's licence.":"To konto ma miejsce w licencji swojej organizacji.",
  "It renews by itself; the licence runs until {ENDS}.":"Odnawia się samo; licencja obowiązuje do {ENDS}.",
  "Save your own work as files…":"Zapisz własną pracę jako pliki…",
  "What this account made here can still be saved as files, in a folder of your choice: its own replies, its edits to a catalog's replies, and the flags it raised. Catalogs themselves are not saved.":"To, co powstało tu na tym koncie, można jeszcze zapisać jako pliki w wybranym folderze: własne odpowiedzi, zmiany w odpowiedziach katalogu i zgłoszenia. Same katalogi nie są zapisywane.",
  "This build of Etiuda Desk cannot sign in.":"Ta wersja Etiudy Desk nie umożliwia logowania.",
  "It was made without a way to sign in, so no catalog opens here.":"Zbudowano ją bez możliwości logowania, więc żaden katalog się tu nie otwiera.",
  "Etiuda Desk works on the computer, as a desktop app.":"Etiuda Desk działa jako aplikacja na komputer.",
  "In a browser, no catalog opens.":"W przeglądarce żaden katalog się nie otwiera.",
  "This computer cannot keep a sign-in, so Etiuda Desk asks for one again when the seat renews, at most every thirty days.":"Ten komputer nie może przechować logowania, więc Etiuda Desk poprosi o nie ponownie przy odnowieniu miejsca, najwyżej co trzydzieści dni.",
  "There is nothing of yours here to save: no replies of your own, no edits and no flags.":"Nie ma tu nic do zapisania: żadnych własnych odpowiedzi, zmian ani zgłoszeń.",
  "Saving to files works only in the desktop app.":"Zapis do plików działa tylko w aplikacji na komputer.",
  "What was typed is kept. It comes back when that catalog is loaded again.":"Wpisany tekst zostaje zachowany. Wróci po ponownym wczytaniu tamtego katalogu.",
  "What was typed is kept. It comes back when the catalog is ejected.":"Wpisany tekst zostaje zachowany. Wróci po odłączeniu katalogu.",
  "These cannot be saved as files: {LIST}.":"Nie da się zapisać jako plików: {LIST}.",
  "They stay on this computer and come back when Etiuda Desk works for this account again.":"Zostają na tym komputerze i wrócą, gdy Etiuda Desk znów będzie działać z tym kontem.",
  "favourites and order":"ulubione i kolejność",
  "scenarios":"sytuacje",
  "roles":"role",
  "deleted replies":"usunięte odpowiedzi",
  "Files saved in {FOLDER}: {N}.":"Pliki zapisane w folderze {FOLDER}: {N}.",
  "Share with a team member…":"Udostępnij osobie z zespołu…",
  "Share with…":"Udostępnij…",
  "Share this reply":"Udostępnij tę odpowiedź",
  "Find a team member":"Znajdź osobę z zespołu",
  "Shared with {NAMES}.":"Udostępniono: {NAMES}.",
  "Decline":"Odrzuć",
  "from {NAME}":"nadawca: {NAME}",
  "kept · {NAME}":"zachowana · {NAME}",
  "kept · {N}":"zachowana · {N}",
  "Kept: {NAME}, {DATE}":"Zachowano: {NAME}, {DATE}",
  "Shared by {NAME} on {DATE}. This copy belongs to this desk, and changes to it stay here.":"Udostępnienie: {NAME}, {DATE}. Ta kopia należy do tego stanowiska, a zmiany w niej zostają tutaj.",
  "Sent to {NAMES}":"Wysłano: {NAMES}",
  "This reply is too large to share, so nothing was sent.":"Ta odpowiedź jest za duża, by ją udostępnić, więc nic nie wysłano.",
  "This desk has no current seat, so nothing was sent; sharing works again once it has one.":"To stanowisko nie ma teraz ważnego miejsca w licencji, więc nic nie wysłano; udostępnianie zadziała ponownie, gdy je odzyska.",
  "This reply could not be shared just now.":"Nie udało się teraz udostępnić tej odpowiedzi.",
  /* words: placeholder */
  "This catalog is private, so this reply stays on this desk.":"Ten katalog jest prywatny, więc ta odpowiedź zostaje na tym stanowisku.",
  "This reply could not be kept just now.":"Nie udało się teraz zachować tej odpowiedzi."
};
// Is this a language this build carries? The table itself stays private to this file.
function uiLangKnown(l){ return !!(l && UI_STRINGS[l]); }
/* THE SYSTEM'S LANGUAGE WHERE NOTHING IS STORED: the browser's own list, which a shell takes from
   the Windows display language, first code this build has words for. A stored choice always wins,
   English included, so choosing English on a Polish Windows is kept. */
function systemUiLang(){
  let list=[];
  try{ list=(navigator.languages&&navigator.languages.length)?navigator.languages:[navigator.language]; }catch(e){}
  for(const tag of list){
    const code=String(tag||"").toLowerCase().split("-")[0];
    if(code==="en" || uiLangKnown(code)) return code;
  }
  return "en";
}
function uiLang(){
  const l=lsGet("eUiLang");
  if(l==="en" || uiLangKnown(l)) return l;
  return systemUiLang();                        // nothing stored, or a retired code
}
/** English is the source text, so it IS the fallback - a missing key reads English, never
 *  blank and never the key name. That rule is what lets a language ship half-translated: the
 *  gaps read English rather than breaking, so a new language can land a section at a time. */
/* KEYED BY THE ENGLISH SOURCE, not symbolic names: the fallback IS the key, so a miss
   cannot render blank or leak "menu.library" to a passenger, and adding a language is
   filling in a column. The cost - editing English orphans its translation - is exactly
   what i18n-scan.js reports, loudly rather than silently. */
function t(en){
  const tab=UI_STRINGS[uiLang()];
  /* A key may end " ##word" to tell two Polish words of one English word apart; the English never shows it. */
  return (tab && tab[en]!=null) ? tab[en] : en.replace(/ ##\w+$/,"");
}
/* A language's name in the interface language with its first letter capitalised, the code in capitals where the browser has no name
   for it. The Quick replies window draws the same rule from its own page (shell/picker-host.cjs rwName). */
function langName(code, ui){
  const c=String(code==null?"":code), u=ui||uiLang();
  let n="";
  try{ n=new Intl.DisplayNames([u],{type:"language",fallback:"none"}).of(c)||""; }catch(e){ n=""; }
  return n ? n.charAt(0).toLocaleUpperCase(u)+n.slice(1) : c.toUpperCase();
}
/* AN ACT THAT CAN BE UNDONE HAPPENS AT ONCE, and this toast offers the way back: the toast's green pill at the foot of
   the window, over any dialog, until another act replaces it or UNDO_MS passes. A caller that has not done the act yet
   passes `lapse`. It runs when this offer ends without Undo: the wait, Escape, or a later act taking the toast. `undo`
   is the way back, and it does not run `lapse`. `from` is accepted from callers and no longer places anything.
   `said` is a key, or a function where the sentence is composed, so a change of language can say it again. */
const UNDO_MS=10000;
/* The key the button names, the fixed "undo" row of SC_DEFS as formatActionChord spells it. */
const UNDO_KEY="Ctrl+Z";
let undoTimer=0, undoTake=null, undoLapse=null, undoTyped=false, undoShut=null;
/* A field typed in since the bubble came (keydown.js reports it): its Ctrl+Z is then its own typing's. */
function noteUndoTyping(){ undoTyped=true; }
function offerUndo(said, undo, lapse, from){
  const was=$("#eUndo"); if(was) was.remove();
  clearTimeout(undoTimer);
  const prev=undoLapse;
  undoLapse=null; undoTake=null;
  if(typeof prev==="function") prev();
  const el=document.createElement("div");
  el.className="e-undo e-undo-toast";
  el.id="eUndo";
  el.setAttribute("role","status");
  const words=()=>typeof said==="function" ? said() : t(said);
  el.innerHTML='<p>'+esc(words())+'</p>'
    +'<div class="tour-actions"><button type="button" class="btn primary" id="eUndoBtn" aria-label="'+esc(t("Undo"))
    +'" aria-keyshortcuts="Control+Z">'+esc(t("Undo"))+'<kbd>'+esc(UNDO_KEY)+'</kbd></button>'
    +'<button type="button" class="e-undo-x" id="eUndoX" aria-label="'+esc(t("Close"))+'" title="'+esc(t("Close"))+'">'+ICON_X+'</button></div>';
  cutLeaves();
  document.body.appendChild(el);
  placeToast(el);
  const tEl=$("#toast");
  if(tEl && tEl.classList.contains("show")) placeToast(tEl);
  /* Words alone are replaced: the two buttons stay the same elements, with what they do. */
  el.eSay=()=>{
    el.querySelector("p").textContent=words();
    const go=el.querySelector("#eUndoBtn"), x=el.querySelector("#eUndoX");
    go.firstChild.textContent=t("Undo");
    go.setAttribute("aria-label",t("Undo"));
    x.setAttribute("aria-label",t("Close"));
    x.setAttribute("title",t("Close"));
    placeToast(el);
  };
  const onLapse=typeof lapse==="function"?lapse:null;
  const close=kept=>{
    clearTimeout(undoTimer);
    if(undoTake===take) undoTake=null;
    if(undoShut===shut) undoShut=null;
    const end=undoLapse;
    if(end===onLapse) undoLapse=null;
    dismissNode(el);
    if(!kept && end===onLapse && onLapse) onLapse();
  };
  const take=()=>{ close(true); undo(); };
  /* THE CLOSE CONTROL AND ESCAPE DISMISS THE OFFER: it lapses as the wait does, and never runs the undo. */
  const shut=()=>close(false);
  undoTake=take; undoLapse=onLapse; undoTyped=false; undoShut=shut;
  el.querySelector("#eUndoBtn").onclick=take;
  const shutBtn=el.querySelector("#eUndoX");
  if(shutBtn) shutBtn.onclick=shut;
  el.addEventListener("keydown",e=>{
    if(e.key!=="Escape") return;
    e.preventDefault(); e.stopPropagation(); close(false);
  });
  /* THE WAIT HOLDS while the pointer or the focus is on the toast, so an Undo being reached for never lapses under it;
     leaving gives it the whole wait again. */
  let held=0;
  const wait=()=>{ clearTimeout(undoTimer); undoTimer=setTimeout(()=>close(false),UNDO_MS); };
  const hold=d=>{ held=Math.max(0,held+d); if(held) clearTimeout(undoTimer); else if(undoShut===shut) wait(); };
  el.addEventListener("pointerenter",()=>hold(1));
  el.addEventListener("pointerleave",()=>hold(-1));
  el.addEventListener("focusin",()=>hold(1));
  el.addEventListener("focusout",()=>hold(-1));
  wait();
}
/* ESCAPE'S LAST RUNG BEFORE THE DESK'S OWN: a standing, showing Undo bubble is dismissed, never taken. True where it was. */
function dismissStandingUndo(){
  const el=document.getElementById("eUndo");
  if(!undoShut || !el || el.hidden) return false;
  undoShut();
  return true;
}
/* CTRL+Z TAKES THE STANDING UNDO: true where it did. Nothing where none stands or a question hides it, and nothing
   from a field typed in since the bubble came, whose key it then is. */
function takeStandingUndo(inField){
  const el=document.getElementById("eUndo");
  if(!undoTake || !el || el.hidden || (inField && undoTyped)) return false;
  undoTake();
  return true;
}
let tt;
const TOAST_MS=1700;
// The one toast that asks for an action (mark.js) holds this long; every other, TOAST_MS.
const TOAST_HAND_MS=6000;
// A refusal holds longer: it is read to the end, and it names what to do next.
const TOAST_REFUSAL_MS=5000;
var toastSerial=0;
let toastSwap=0;
/* A toast arriving while an Undo stands rises above it, so the two never cover each other. */
function placeToast(el){
  let lift=0;
  const u=el.id==="toast" ? document.getElementById("eUndo") : null;
  if(u && !u.hidden && u.classList.contains("e-undo-toast")){
    const ur=u.getBoundingClientRect();
    if(ur.height) lift=Math.max(lift, Math.round(innerHeight-ur.top));
  }
  el.style.bottom=lift ? (lift+8)+"px" : "";
}
/* What a toast holds, given its words already translated: null where they are plain text. A copy of a
   card that commits the firm says so beside them, in the same words on every card. */
function toastHtml(m, refusal, stamped){
  if(refusal) return ICON_LINT_WARNING+'<span>'+esc(m)+'</span>';
  if(stamped) return '<span>'+esc(m)+'</span><span class="t-stamp">'+ICON_STAMP+esc(t("Commits the firm"))+'</span>';
  return null;
}
function toastDurationMs(m, ms, stamped){
  const len=String(m||"").trim().length+(stamped?t("Commits the firm").length+2:0);
  const byLen=Math.max(TOAST_MS, Math.round(900+len*55));
  return Math.max(+ms||0, byLen);
}
function toast(m, ms, refusal, stamped){
  toastSerial++;
  /* Every message the app speaks passes through here, so this is the one place a toast needs
     translating - not fifty call sites. */
  m=t(m);
  const el=$("#toast");
  const put=()=>{
    el.classList.remove("swap");
    el.classList.toggle("refusal",!!refusal);
    el.classList.toggle("stamped",!refusal && !!stamped);
    const html=toastHtml(m, refusal, stamped);
    if(html==null) el.textContent=m; else el.innerHTML=html;
    placeToast(el); markCut(el); el.classList.add("show");
  };
  /* A TOAST ARRIVING OVER ONE THAT SHOWS dips out on the dismiss tier and comes back with its new
     words, rather than rewriting them in place and snapping the pill to its new width. */
  const dip=el.classList.contains("show") && !mgReduceMotion();
  clearTimeout(tt); clearTimeout(toastSwap);
  if(dip){ el.classList.add("swap"); toastSwap=setTimeout(put,M_MS.dismiss); }
  else put();
  tt=setTimeout(()=>el.classList.remove("show"),toastDurationMs(m,ms,stamped)+(dip?M_MS.dismiss:0));
}
/* A message another surface is about to replace: an Undo offer does not take the toast's place by itself. */
function hideToast(){
  clearTimeout(tt); clearTimeout(toastSwap);
  const el=$("#toast");
  if(el) el.classList.remove("show","swap");
}
/* Said once the desk has started again, after any toast already up: the load's and the boot's speak at the same moment. */
function sayAfterLoad(words){
  const speak=()=>{
    const el=document.getElementById("toast");
    if(el && el.classList.contains("show")) return setTimeout(speak,400);
    toast(words);
  };
  setTimeout(speak,1400);
}
/* A REFUSAL IS NOT A CONFIRMATION: its own ground and the warning glyph, and a longer life. */
function toastRefusal(m){ toast(m, TOAST_REFUSAL_MS, true); }
/* What a setting that could not be saved says, from the shell's cause (storage.js eSaveWhy). */
function unsavedWords(why,untilRestart){
  const said=why==="full" ? t("Not saved. The disk is full.")
    : why==="denied" ? t("Not saved. There is no permission to write the settings file.")
    : why==="held" ? t("Not saved. The settings file is in use by another program.")
    : t("That setting could not be saved.");
  return untilRestart ? said+" "+t("It will be on again when Etiuda Desk next starts.") : said;
}
function toastUnsaved(){ toastRefusal(unsavedWords(eSaveWhy())); }
/* TRANSLATE AT THE SINKS, not at 200 call sites: an attribute in markup, a chrome
   element's text, or a toast. SCOPED TO CHROME - the card list, the panel's rows and the
   facts panel hold CATALOG content, the customer's, never touched by a UI language; that
   is also why nothing here walks `document`. */
/* ONE ENGLISH WORD, TWO MEANINGS ("first name": the agent's own, and a card's customer token cut
   down to one). tc() tries a context-qualified key first, falls back to the plain one - a
   language pays nothing until it needs it. The separator is U+241F, which cannot occur in
   UI text, so a context key can never collide with a real one. */
const T_CTX="\u241f";
function tc(ctx,en){
  const tab=UI_STRINGS[uiLang()];
  if(tab){ const v=tab[ctx+T_CTX+en]; if(v!=null) return v; }
  return t(en);
}
/* POLISH COUNTS A NOUN THREE WAYS where English counts two: 1 karta, 2 karty, 5 kart, with the
   teens taking the last of those. The two plural forms are context keys on the plural, so a
   language holding one plural answers the same call with one string.
   EVERY NOUN KEY BELOW CARRIES A NON-BREAKING SPACE, invisible here: a count must not be left
   at the end of a line with its noun starting the next. */
function counted(n,one,many){
  if(n===1) return t(one).replace("{N}",n);
  const ten=n%10, hundred=n%100;
  const few = ten>=2 && ten<=4 && !(hundred>=12 && hundred<=14);
  return tc(few?"few":"many", many).replace("{N}",n);
}
/* ONE PLACE HOLDS THE NOUNS, and each screen brings its own key holding only their order and
   what sits between them - which is how a language that would not order them this way, or would
   not use the same preposition, says so. A count of nothing simply leaves its slot unmentioned. */
function catalogCountsLine(key,cardN,macroN,intentN,catN){
  return t(key)
    .replace("{CARDS}",counted(cardN,"{N} reply","{N} replies"))
    .replace("{MACROS}",counted(macroN,"{N} text","{N} texts"))
    .replace("{INTENTS}",counted(intentN,"{N} scenario","{N} scenarios"))
    .replace("{CATEGORIES}",counted(catN,"{N} category","{N} categories"));
}
/* THE AWAITING COUNT IN THE SAME REGISTER, and a key of its own because it carries a language as
   well as a number. The noun is still replies, deliberately: the number is a SUBSET of the count
   beside it, and dropping it left Polish a bare numeral with no subject. {LANG} IS THE CODE IN
   CAPITALS, the way the engine names a language a card has no version in ("No {LANG} version for
   this card"); an endonym belongs to a switcher, where a language is chosen rather than reported.
   Both spaces round it are no-break, for the reason written over the nouns above. */
function catalogAwaitingLine(n,lang){
  return counted(n,"{N} reply awaiting {LANG}","{N} replies awaiting {LANG}")
    .split("{LANG}").join(String(lang||"").toUpperCase());
}
/* THE ONE FORM A DATE TAKES ON SCREEN: day and short month ("21 Dec", "21 gru"), the year added only for another year than `now`'s,
   and the time after a comma where `time` asks. Today and yesterday are dates like any other, never a word. The month is Intl's own
   form for the day-and-month case, so Polish keeps its genitive short forms. `utc` reads a calendar day written in UTC. Empty for no
   date. A file written for a machine keeps its sortable date and does not come here. */
const DATE_FORMATS={};
function dateWords(at, o){
  o=o||{};
  const ms=at instanceof Date ? at.getTime() : typeof at==="string" ? Date.parse(at) : +at;
  if(!ms || !Number.isFinite(ms)) return "";
  const lang=(o.lang||uiLang())==="pl" ? "pl" : "en", utc=o.utc===true, key=lang+(utc?"u":"");
  const d=new Date(ms), now=new Date(o.now>0 ? o.now : Date.now());
  if(isNaN(d.getTime())) return "";
  const f=DATE_FORMATS[key] || (DATE_FORMATS[key]=new Intl.DateTimeFormat(lang==="pl" ? "pl-PL" : "en-US",{day:"numeric", month:"short", timeZone:utc ? "UTC" : undefined}));
  const parts=f.formatToParts(d), part=n=>(parts.find(x=>x.type===n)||{}).value||"";
  const year=utc ? d.getUTCFullYear() : d.getFullYear(), same=year===(utc ? now.getUTCFullYear() : now.getFullYear());
  let out=part("day")+" "+part("month")+(same ? "" : " "+year);
  if(o.time){
    const p=v=>String(v).padStart(2,"0");
    out+=", "+(utc ? p(d.getUTCHours())+":"+p(d.getUTCMinutes()) : p(d.getHours())+":"+p(d.getMinutes()));
  }
  return out;
}
/* An edition written as a day ("2026-09-20", a letter after it allowed) is shown as that day, the letter dropped because the rev tells
   two editions of one day apart; any other name as it is. Display only: the catalog keeps what it was given. */
function editionDay(e){
  const s=String(e==null?"":e), m=/^(\d{4})-(\d\d)-(\d\d)[a-z]?$/.exec(s);
  if(!m) return s;
  const at=Date.UTC(+m[1],+m[2]-1,+m[3]);
  return new Date(at).getUTCMonth()===+m[2]-1 ? dateWords(at,{utc:true}) : s;
}
const I18N_ATTRS=["title","aria-label","placeholder"];
/* data-i18n-skip marks CATALOG text - an intent clause, a card title, a category name.
   The sweep neither translates nor descends into them, which lets it cover regions mixing
   engine words with the employer's; without it an intent named exactly like a UI string
   would be silently rewritten. */
const TW_SHOW_ELEMENT=1, TW_FILTER_ACCEPT=1, TW_FILTER_REJECT=2;
function translateTree(root){
  /* NOT "return early on English". Every node this touched remembers its English source, and
     t() on English hands that source straight back - so running the sweep is exactly how the
     English is put back. Returning early meant a language could be entered and never left. */
  if(!root || root.nodeType!==1) return 0;
  /* A stand-in with no nodeType is not an element, and the old list was empty for it too. */
  const marked=el=>!!(el && el.nodeType===1 && el.hasAttribute && el.hasAttribute("data-i18n-skip"));
  /* Born on the root, the walker only filters the nodes it moves to. A marked root is refused
     before the walk, or its children would be entered. */
  if(marked(root)) return 0;
  /* A root inside a marked ancestor is refused too, as the old sweep's closest() refused it. */
  if(typeof root.closest==="function" && root.closest("[data-i18n-skip]")) return 0;
  const doc=root.ownerDocument || (typeof document!=="undefined" ? document : null);
  let visited=0;
  const one=el=>{
    /* Count every element the walker returned. A marked one in the count means the walk entered
       a skipped subtree; the filter's reject is what keeps it out. */
    visited++;
    if(marked(el)) return;
    I18N_ATTRS.forEach(a=>{
      const v=el.getAttribute && el.getAttribute(a);
      if(!v) return;
      /* The ORIGINAL English is remembered on the element, so switching back - or switching to a
         third language - translates from the source rather than from the last translation. */
      const src=el.getAttribute("data-i18n-"+a) || v;
      const out=t(src);
      if(out!==v){ el.setAttribute("data-i18n-"+a, src); el.setAttribute(a, out); }
    });
    /* Text only where the element holds nothing but text: a button, a label, a heading. Anything
       with element children is left alone, because replacing its text would delete them. */
    if(!(el.classList && (el.classList.contains("e-dot-hug") || el.classList.contains("e-dot-t"))) && el.children && el.children.length===0 && el.textContent && el.textContent.trim()){
      const src=el.getAttribute("data-i18n-text") || el.textContent.trim();
      const out=t(src);
      if(out!==el.textContent.trim()){ el.setAttribute("data-i18n-text", src); el.textContent=out; }
    }
    /* An element WITH children still has text of its own between them - halves a leaf rule
       can never reach - so each direct text node is swapped in place, the elements left
       where they were. A text node cannot carry an attribute, so it remembers its own
       original on itself. */
    else if(el.childNodes){
      Array.prototype.forEach.call(el.childNodes, n=>{
        if(n.nodeType!==3 || !n.nodeValue || !n.nodeValue.trim()) return;
        const raw=n.nodeValue, txt=raw.trim();
        const src=n.eI18nSrc || txt;
        const out=t(src);
        if(out!==txt){ n.eI18nSrc=src; n.nodeValue=raw.replace(txt, out); }
      });
    }
  };
  one(root);
  if(doc && typeof doc.createTreeWalker==="function"){
    const walker=doc.createTreeWalker(root, TW_SHOW_ELEMENT, {acceptNode:node=>marked(node)?TW_FILTER_REJECT:TW_FILTER_ACCEPT});
    for(let node=walker.nextNode(); node; node=walker.nextNode()) one(node);
    hugDottedGround(root);
    return visited;
  }
  /* A document with no walker (a test's stand-in; every page the desk draws has one): the same walk by hand, the same
     elements in the same order, a marked element and everything under it left out. */
  const down=el=>{ Array.prototype.forEach.call(el.children || [], c=>{ if(c && c.nodeType===1 && !marked(c)){ one(c); down(c); } }); };
  down(root);
  hugDottedGround(root);
  return visited;
}
/* GROUND-RULE HUGGER: finds every visible element standing directly on a dotted ground (nothing
   opaque between it and the dots), never by a list of text class names, and moves its inline
   words into an inline .e-dot-hug span so cleared pixels hug every line and never wipe beside a
   short line. Existing nodes are moved rather than rewritten, keeping all text-node handles.
   A card is not entered: nothing inside it stands on the dots. */
const DG_CTRL_SEL="button,a,input,select,textarea,.chip,kbd,.btn,.seg,[role=button],.cell-chip,.count";
const DG_PRESS_SEL="a[href],button,input,select,textarea,summary,[role=button],[tabindex]";
function dgAlpha(c){
  if(!c || c==="transparent") return 0;
  let m=c.match(/\/\s*([\d.]+%?)\s*\)/);
  if(m) return m[1].endsWith("%") ? parseFloat(m[1])/100 : parseFloat(m[1]);
  m=c.match(/^rgba\(([^)]+)\)/);
  if(m) return parseFloat(m[1].split(",")[3]);
  return 1;
}
function dgTargets(root){
  const out=[];
  if(!root || root.nodeType!==1) return out;
  const closest=typeof root.closest==="function" ? root.closest.bind(root) : null;
  const sx=closest && closest(".sx-page");
  if(sx){ out.push({ground:sx, start:root}); return out; }
  const main=closest && closest(".stage > .scroller main");
  if(main){ out.push({ground:main, start:root}); return out; }
  const fs=closest && closest(".fs-left");
  if(fs){ out.push({ground:fs, start:root}); return out; }
  if(typeof root.querySelectorAll==="function"){
    root.querySelectorAll(".sx-page").forEach(p=>out.push({ground:p, start:p}));
    root.querySelectorAll(".stage > .scroller main").forEach(m=>out.push({ground:m, start:m}));
    root.querySelectorAll(".fs-left").forEach(f=>out.push({ground:f, start:f}));
  }
  return out;
}
function dgTrimRun(run){
  while(run.length && ((run[0].nodeType===3 && (!run[0].nodeValue || !run[0].nodeValue.trim())) || (run[0].nodeType===1 && run[0].tagName==="BR"))) run.shift();
  while(run.length && ((run[run.length-1].nodeType===3 && (!run[run.length-1].nodeValue || !run[run.length-1].nodeValue.trim())) || (run[run.length-1].nodeType===1 && run[run.length-1].tagName==="BR"))) run.pop();
  return run;
}
function dgRunHasWords(run){
  for(let i=0;i<run.length;i++){
    const n=run[i];
    if(n.nodeType===3 && n.nodeValue && n.nodeValue.trim()) return true;
    if(n.nodeType===1 && n.textContent && n.textContent.trim()) return true;
  }
  return false;
}
/* New words for an element that may already wear a patch: written into the patch's own words box, so the patch stands
   and nothing is drawn again. An element with no patch, or emptied, takes the words plainly and the next pass hugs it. */
function setGroundText(el, s){
  if(!el) return;
  s=String(s==null?"":s);
  const k=el.children, w=s && k && k.length===1 && k[0].classList && k[0].classList.contains("e-dot-hug") ? k[0].querySelector(":scope>.e-dot-t") : null;
  if(w && w.childNodes.length<=1){ if(w.textContent!==s) w.textContent=s; return; }
  if(el.textContent!==s) el.textContent=s;
}
function hugDottedGround(root){
  hugDottedGround.cardIn=0;
  if(!root || root.nodeType!==1 || typeof getComputedStyle!=="function") return 0;
  const doc=root.ownerDocument || (typeof document!=="undefined" ? document : null);
  if(!doc) return 0;
  const targets=dgTargets(root);
  if(!targets.length) return 0;
  /* Two-phase Read then Write: collecting every style/wrap decision before mutating the DOM
     avoids interleaved style-recalc thrashing on large trees like Library with full catalogs. */
  const wraps=[], icons=[], inlineCtrls=[], blockCtrls=[];
  let cardIn=0;
  targets.forEach(({ground, start})=>{
    if(start!==ground){
      for(let p=start.parentElement; p && p!==ground; p=p.parentElement){
        if(p.classList && p.classList.contains("card")) return;
        if(dgAlpha(getComputedStyle(p).backgroundColor)>=0.95) return;
      }
    }
    const visit=el=>{
      if(!el || el.nodeType!==1 || el.hidden || el.hasAttribute("data-dg")) return;
      /* A card is its own ground. The line the plant removes: without it the walk enters the cards. */
      if(el.classList && el.classList.contains("card")) return;
      if(typeof el.closest==="function" && el.closest(".card")) cardIn++;
      if(el.classList && el.classList.contains("e-dot-hug")) return;
      const cs=getComputedStyle(el);
      if(cs.display==="none") return;
      if(cs.clip==="rect(0px, 0px, 0px, 0px)" || cs.clipPath==="inset(50%)") return;
      const bgAlpha=dgAlpha(cs.backgroundColor);
      const elOp=parseFloat(cs.opacity);
      const effBg=bgAlpha * (Number.isNaN(elOp) ? 1 : elOp);
      if(el!==ground){
        const tag=(el.tagName||"").toUpperCase();
        if(tag==="SVG" || tag==="IMG"){
          if(effBg<0.95 && el.classList) icons.push(el);
          return;
        }
        if(effBg>=0.95) return;
        if(typeof el.matches==="function" && el.matches(DG_CTRL_SEL)){
          if(cs.display==="inline") inlineCtrls.push(el);
          else blockCtrls.push(el);
          return;
        }
      }
      const isFlex=/flex|grid/.test(cs.display);
      const kids=el.childNodes;
      if(!kids || !kids.length) return;
      if(isFlex || el===ground){
        for(let i=0;i<kids.length;i++){
          const k=kids[i];
          if(k.nodeType===3 && k.nodeValue && k.nodeValue.trim()){
            if(el!==ground){
              const run=dgTrimRun([k]);
              if(run.length && dgRunHasWords(run)) wraps.push({parent:el, run, insideFlex:isFlex});
            }
          }else if(k.nodeType===1){
            visit(k);
          }
        }
        return;
      }
      let run=[];
      const flush=()=>{
        if(run.length){
          const trimmed=dgTrimRun(run.slice());
          if(trimmed.length && dgRunHasWords(trimmed)) wraps.push({parent:el, run:trimmed, insideFlex:false});
          run=[];
        }
      };
      for(let i=0;i<kids.length;i++){
        const k=kids[i];
        if(k.nodeType===3){
          run.push(k);
          continue;
        }
        if(k.nodeType!==1) continue;
        if(k.hidden) continue;
        const ktag=(k.tagName||"").toUpperCase();
        if(ktag==="BR"){ run.push(k); continue; }
        const kcs=getComputedStyle(k);
        if(kcs.display==="none") continue;
        const ka=dgAlpha(kcs.backgroundColor);
        const isFlow=(kcs.display==="inline" || kcs.display==="inline-block")
          && ktag!=="SVG" && ktag!=="IMG"
          && !(typeof k.matches==="function" && k.matches("input,select,textarea,button,.btn,.seg"))
          && !(k.classList && k.classList.contains("e-dot-hug"))
          && ka<0.95;
        if(isFlow){
          run.push(k);
        }else{
          flush();
          visit(k);
        }
      }
      flush();
    };
    visit(start);
  });
  hugDottedGround.cardIn=cardIn;
  /* Classes only. An inline ground beats hover, and a colour read off the screen stays after the theme changes. */
  let wrapped=0;
  for(let i=0;i<icons.length;i++){ if(!icons[i].classList.contains("e-dot-ic")) icons[i].classList.add("e-dot-ic"); }
  for(let i=0;i<inlineCtrls.length;i++){ if(!inlineCtrls[i].classList.contains("e-dot-hug")){ inlineCtrls[i].classList.add("e-dot-hug"); wrapped++; } }
  for(let i=0;i<blockCtrls.length;i++){
    const el=blockCtrls[i];
    if(!el.classList.contains("e-dot-ctrl")){ el.classList.add("e-dot-ctrl"); wrapped++; }
  }
  for(let i=0;i<wraps.length;i++){
    const {parent, run, insideFlex}=wraps[i];
    if(!run[0] || !run[0].parentNode) continue;
    if(parent.hasAttribute && parent.hasAttribute("data-i18n-text")){
      const src=parent.getAttribute("data-i18n-text");
      for(let j=0;j<run.length;j++){
        if(run[j].nodeType===3 && run[j].nodeValue && run[j].nodeValue.trim()){
          if(!run[j].eI18nSrc) run[j].eI18nSrc=src;
          break;
        }
      }
      parent.removeAttribute("data-i18n-text");
    }
    const hug=doc.createElement("span");
    hug.className="e-dot-hug";
    const outer=insideFlex ? doc.createElement("span") : hug;
    if(insideFlex){ outer.className="e-dot-flex"; outer.appendChild(hug); }
    run[0].parentNode.insertBefore(outer, run[0]);
    /* the words in a box of their own, above the patch (template.html, .e-dot-t) */
    const words=doc.createElement("span");
    words.className="e-dot-t";
    hug.appendChild(words);
    for(let j=0;j<run.length;j++) words.appendChild(run[j]);
    /* A patch lies below the page's blocks, and so would a link carried into it: the block that holds the words is hit first and takes the
       press. Words holding a link or control therefore lift that block into a stacking context of its own (template.html, .e-dot-lift). */
    if(words.querySelector(DG_PRESS_SEL)){ const lift=insideFlex ? outer : parent; if(!lift.classList.contains("e-dot-lift")) lift.classList.add("e-dot-lift"); }
    wrapped++;
  }
  /* each patch lies BELOW the one before it in its ground, so a patch's spread never covers the words of the block above it (a heading's
     descenders reach to its foot): numbered by document order over the whole ground at every pass, so the same screen numbers the same */
  const grounds=[];
  targets.forEach(({ground})=>{ if(grounds.indexOf(ground)<0) grounds.push(ground); });
  grounds.forEach(ground=>{
    const ws=ground.querySelectorAll(".e-dot-hug > .e-dot-t");
    /* Inside a lifted block the patches count down to 0, never below it: a patch under 0 lies below the block's own box, which then takes
       the press in the desk's window. The block's isolation keeps them from rising over anything outside it. */
    const inLift=new Map(), lifted=[];
    for(let i=0;i<ws.length;i++){
      const lift=ws[i].parentNode.closest(".e-dot-lift");
      lifted.push(lift);
      if(lift) inLift.set(lift,(inLift.get(lift)||0)+1);
    }
    for(let i=0;i<ws.length;i++){
      const hug=ws[i].parentNode, lift=lifted[i];
      let z=String(-1-i);
      if(lift){ const left=inLift.get(lift)-1; inLift.set(lift,left); z=String(left); }
      if(hug.style.zIndex!==z) hug.style.zIndex=z;
    }
  });
  return wrapped;
}
/** The app's own furniture, never the catalog's content. */
function translateChrome(){
  /* #intentRail carries the engine's own labels AND the catalog's intent clauses; the
     clauses are marked data-i18n-skip where they are written, so the sweep is safe here. */
  ["header","#settingsMenu","#modalCard","#screenHost","#tourRoot",
   "#intentRail","#sampleMark","#railHit","#eTestBand"].forEach(sel=>{
    const el=document.querySelector(sel);
    if(el) translateTree(el);
  });
}
/* The standing offer, said in the language now in use. The sweep above leaves bubbles alone. */
function undoRelang(){
  const el=document.getElementById("eUndo");
  if(el && el.eSay) el.eSay();
}

export {
  UI_LANGS,
  uiLangKnown,
  uiLang,
  systemUiLang,
  t,
  langName,
  offerUndo,
  takeStandingUndo,
  dismissStandingUndo,
  noteUndoTyping,
  tc,
  counted,
  catalogCountsLine,
  catalogAwaitingLine,
  dateWords,
  editionDay,
  translateTree,
  translateChrome,
  undoRelang,
  hugDottedGround,
  setGroundText,
  toast,
  hideToast,
  toastHtml,
  toastRefusal,
  unsavedWords,
  toastUnsaved,
  sayAfterLoad,
  TOAST_MS,
  TOAST_HAND_MS,
  toastSerial
};
