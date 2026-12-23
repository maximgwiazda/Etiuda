# The harness

The tooling that judges the engine. It lives here because it kept living nowhere: three times in
two days a repair to it existed only in an ignored file on one disk, and a harness one disk from
gone is not an acceptance test.

Everything here runs against `engine/etiuda.html` and `src/`.

## Running it

    node tests/engine-selftest.js                    no fixtures, no browser
    node tests/text-scan-selftest.js                 no fixtures, builds a toy tree twice
    node tests/i18n-scan.js                          no fixtures
    node tests/pl-diacritics.js                     no fixtures, a dropped Polish diacritic
    node tests/words-renamed.mjs                    no fixtures, no shown string of the page or the shell says card or intent outside its allowlist, and every literal call-site key is in the table
    node tests/deadcode.js                           no fixtures
    node tests/css-layers.js                         no fixtures, the cascade layers
    node tests/fade-off.mjs                          no fixtures, cut text fades and nothing ends in an ellipsis: the sheet has no ellipsis or clamp and every one-line clip is measured or named, no code cuts with dots, and the cut pass marks a side and a foot on laid-out numbers, each with its control
    node tests/motion-tokens.js                      no fixtures, the motion tiers and the quiet switch
    node tests/theme-switch.mjs                      no fixtures, the theme lands at once as Studio's does: no crossfade or transition cut left in the sheet, a press puts data-theme on the root in its own task with no view transition and no waited write, and a second press straight after is taken (952a, 952b)
    node tests/kin-contrast.mjs                      no fixtures, the desk's blue in the four token blocks as drawn (kc1), the ratios it keeps (kc2), the bubbles' fill (kc3) and no retired blue in shell/*.js (kc4)
    node tests/build-fresh.mjs                       no fixtures, builds in a scratch copy
    node tests/catalog-routes.mjs                     no fixtures, the two catalog routes
    node tests/module-calls.mjs                       no fixtures, the modules CALLED
    node tests/tab-focus.mjs                          no fixtures, Tab walks the main screen, Ctrl+Tab and Ctrl+T move the conversations, the middle button closes one, covers and dialogs keep their own Tab
    node tests/library-tab.mjs                        no fixtures, the desk's Library as a screen tab: the Menu opens it named Library, a second open fronts it, an editor closes back onto it, Earlier versions is a page in it with Back, a restart in place comes back on it; two plants lifted in a scratch copy; L20 a card titled Settings and a category named Library keep those words through an interface-language switch, and lifting the card title's skip mark turns it red
    node tests/desk-orders-page.mjs                   no fixtures, an administrator's orders on the built page: added, moved and taken off, each bubble and Library row in both languages, the new team's catalog loading between conversations and never without the old one kept (op1 to op8), Chrome
    node tests/screen-switch.mjs                      no fixtures, leaving Settings, Maintenance or the Library restyles what a conversation switch restyles, counted from the trace, its time to paint printed; the stage undisplayed under a screen is its control
    node tests/pills-screen-pin.mjs                   no fixtures, Hide categories and Show categories pressed with a screen in front leave no inline height on the pill bar's slot once the screen is closed, and it reserves its room again; lifting the clearing line is its plant
    node tests/library-switch.mjs                     no fixtures, fronting the Library from a conversation or Settings, and pressing each of its sections, draws at most 1000 elements, counted by marking what the screen shows, over the shipped sample of a real catalog's size, its time to paint printed beside Settings'; the Library drawn afresh is its control, and a card starred while it was away shows when it is fronted again
    node tests/strip-redraw.mjs                       no fixtures, a conversation switch with Settings and the Library in the strip moves the mark and rebuilds the strip 0 times, as with no screen tab; a new conversation rebuilding it is the control (sr1 to sr3), Chrome
    node tests/desk-ipc.mjs                           no fixtures, the desk's write path, shell stubbed
    node tests/desk-ipc.mjs, legs 77a to 82h          no fixtures, the desk's own signed file under desks/<branch id>/: key pair, name, retry of a held write, a replaced pair, the edition kept past a removal, the category fields, a catalog taken while the identity is asked (78k), a catalog made from nothing on the empty desk (82)
    node tests/catalog-history.mjs                    no fixtures, the desk's hidden backups: a catalog it reads or writes kept once per content beside desk.json and never in the catalog folder, a colleague's file not kept, 30 days from last seen with the newest of each file kept longer, the list, the open and the putting back, never for a signed or sealed catalog nor over one, and an index that will not read losing nothing; the page's grouping imported from src/modules/catalog-history.js
    node tests/catalog-folder.mjs                     no fixtures, the person's own catalog folder: a catalog opened from elsewhere copied in once by its bytes, a name taken numbered, Export opening there, and Delete to the Recycle Bin, refused for the shipped sample, a team's catalog and the catalog in use; shell stubbed
    node tests/shared-file-gone.mjs                   no fixtures, a put-back writes only over a catalog file this desk wrote: the bridge offers the history's verbs and no shared read or write, a put-back over bytes this desk did not write leaves the shared file byte for byte (another desk's lock file beside it is left as it was), and over bytes it wrote it goes in place with its Undo and takes no lock
    node tests/team-name.mjs                          no fixtures, a team's name signed into the team file: the engine's rule (1 to 60 code points, single spaces, no control, line-breaking, invisible or filler character, at most two combining marks on a character, at least one letter or digit) and the shell's copy alike over every case, a named file read and verified in both, the desk's row taking a name, a rename at the next rev and a file without one, a name past the rule or changed after signing never shown, desk.json keeping it; Settings' team row, Account and the Library naming the team with its lead beside it, escaped and its own name left untranslated, the Seat line naming the team by its name and never its id, the relay-elsewhere line and notes, the note for a team held at a folder and the join card of a desk left off the roster naming the team, and a long unbroken name wrapping inside its row, English and Polish; twenty-four plants
    node tests/team-off.mjs                           no fixtures, what only works on a team stands greyed on a desk with none and live in one: Settings' Teams section (rail entry, page heading and lede, block on the one page), the two team notification rows and the Library row's Private switch, each present, faded, inert and titled, with the same markup either way
    node tests/settings-grouped.mjs                   no fixtures, Settings' Keyboard shortcuts and Account grouped and nothing removed: the 39 shortcuts in five task groups (each once, the fixed keys in their task with one greyed key and the fixed keys' line after the last group, a search keeping only the groups it finds a row in); Account signed in with the name inside the identity card, the state (team, seat, sync, last checked) under one heading and buying under another, signed out as it was, the name still found by search, the headings Polish in Polish, and each of three decision lines lifted from a copy
    node tests/desk-growth.mjs                        no fixtures, a desk of 300 days: a count or a resize sends only what changed
    node tests/shell-office.mjs                       no fixtures, the shell against a busy file, a refused catalog, a folder that does not answer
    node tests/hpke.mjs                               no fixtures, the shell's HPKE held to RFC 9180 appendix A.1.1 byte for byte, its refusals, and a one-byte label mutation that must miss; then the sealed envelope, AES-256-GCM under the team key, and what must not open it; then the team key wrapped for one desk, bound to its team, epoch and desk id
    node tests/relay-blob.mjs                         no fixtures, the relay's blob rules in shell/relay/blob.cjs held to relay/test/target-contract.md: the associated data, the frame and a round trip at each size step's edge, a blob moved to another id, team, epoch, counter or supersedes that does not open, the upload signature apart from the desk file's BRANCH_PREFIX, the counter and rev floors, every bad path refused before anything is written, the writer's place, the limits, the reasons word for word, and no throw on hostile input
    node tests/relay-unit.mjs                         no fixtures, the relay of relay/ driven in memory over relay/test/stand-ins.cjs with no Workers runtime: each endpoint's success and each of its refusals in the contract's words, nothing served without a live session, sessions ending at 30 minutes, a withdrawn key losing its session and its socket at once, an invitation's one small upload, a superseded blob dropped, a deletion record kept 30 days and then refused, every limit, an upload judged again after the bucket's write, and no path, body or team name kept; the attacks of relay/test/attacks.mjs reach the same relay through relay/test/targets/relay-product.cjs
    node tests/relay-route-walk.mjs                   no fixtures, every relay route a person's store uses, walked with the shell's own relayRequest, relayConnect and store relay calls sliced from shell/main.js over store.cjs, sync.cjs and channel.cjs and the relay in memory, every request, answer and socket frame recorded: a look, a second computer, edits, On, the cap, This computer off, Turn off everywhere and On again, a sign-out and four untrusted key files; no canary (a catalog's text and name, a setting, the account's email, sub and name, the folder token, each store's K and S, a machine path, the host) in any byte in any of nine encodings, each body and answer to its route's fields, every blob sealed (size step, no plaintext mark, entropy and chi-square), every stored row to its kind's fields, paths of ids and no identifying header, nothing sent where signinDoorAddressOk refuses; six plants (K in the enrol body, the folder token in a header, an unsealed blob, an extra enrol field, the email in the certificate, an untrusted address) each turn their check red. Not walked: wrap (a team invitation's channel), and devices and states, which no desk code asks
    node tests/team-desk.mjs                          no fixtures, the desk opens a sealed catalog: the lead's key pinned from the ring or at the first admission, a team file under another key trusted for nothing unless a chain of handovers the pinned key began names it, which then moves the pin, a missing, self-signed, foreign, misdirected or altered handover moving nothing, every epoch's key kept, and an opened catalog judged as its unsealed twin, another catalog's envelope and an older edition's included; the desk's own file of such a catalog sealed under the newest key it keeps for the one team whose envelope held the edition it grew from, where that team's file in the folder written to lists the catalog; a second team's catalog of the same id, a planted or fresh team file, an edition held while the folder moves to another team's share, or one edition sealed for two teams moving nothing, and the file held where no such team or key can be had, or where that team file leaves the desk off its roster at an epoch newer than any key it keeps; an export made from such a catalog written sealed for the folder's own team when that team held the pin, or as the page sent it where that team's file says exportsSealed false, refused where it cannot be sealed, and any other export as the page sent it
    node tests/team-join.mjs                          no fixtures, a desk joining the team of a sealed catalog by a relay invitation, the link or an invitation to the person's address: the request genuine under its own prefix, its proof and commitment, and no secret written; refused where the desk pins the team under another key, and under a machine policy naming another lead; the lead a desk pinned named by the print of its public half, never its keyId, with no record of a key shown and no key step on the page (the key comparison, its two answers and the refusal of a forgotten lead are gone); a left team's pin and keys gone; the page's confirm (the link's, with no check code and no paste box), its wait and its refusals in English and Polish, the lead's pause, the withdrawal after Leave this team, the relay's refusals, the desk's team rows (no relay host, no key) and the Library (no relay row), and each plant lifted from a copy
    node tests/folder-removed-sweep.mjs               no fixtures, nothing of the folder team or the shared catalog file is left in the shipped sources, the built page, the README or the chain: ten rules read the concepts by the words they went under, every hit outside a named allowance fails, and an allowance that matches nothing fails too
    node tests/drive-join.mjs                         no fixtures, the Drive place rules Studio's pin slices, found however Drive is installed, the registry only read and each guard lifted from a copy of the shell: what a place stores, DefaultMountPoint's forms, the look's bound and its mapped letters, and every other kind's candidates as before
    node tests/off-windows-selftest.cjs               no fixtures, the stand-aside helper tests/off-windows.cjs: every leg file requiring it named, its decision the platform alone, a faked platform on Windows refused, and plant:off-windows lifted in a scratch copy throwing on Windows and turning tests/drive-join.mjs red rather than aside
    node tests/member-core.mjs                        no fixtures, the member core sliced out of shell/main.js and evaluated with crypto and Buffer alone, as a second program will slice it: the request a member writes and what heeding a team file decides, the invitation's proof, and the invitation reader's relay shape, hidden characters and lengths, with a folder invitation refused; the Drive place rules (kept for Studio's pin until its next folder piece) and the record reader
    node tests/join-policy.mjs                        no fixtures, the policy door: a folder and a lead key from machine policy, read from reg.exe's UTF-16 export of the one key once a run whatever the language, good values taken letter for letter and bad ones said and ignored whole, a read holding anything reg does not write used not at all, the policy pin ahead of the ring, the first wrap and a pin kept for another key, no policy leaving heeding unchanged, the template parsed and matched to the ADMX one for one with no setting nothing reads, its folder copied beside the Windows installer's files, and the shell's catalog folder and heeding driven whole beside a stand-in reg.exe that never runs the real one
    node tests/allusers-folder.mjs                    no fixtures, an all-users install into a folder ordinary users can change: the installer's reading by SID, its mask, flag, entry types and SIDs read out of shell/installer/allusers-folder.nsh, over DACLs recorded on a Windows naming its groups in Polish and stand-in listings of a domain-joined machine, Domain Users matched by the shape of its SID, a folder that cannot be read told apart with a sentence of its own, and a reading by name missing each writable folder there; the folder page's leave function patched in, for all-users installs outside Program Files only, one Yes and No box that never refuses, silent Yes; a silent all-users run judged by the same reading in etiudaStageBegin and refused with 27 where the page would ask; the administrator's line in README.md and beside the policy template; nine plants
    node tests/sbom.mjs                               no fixtures, the software bill of materials: the tool, and the release leaving one beside the installer
    node tests/pick.mjs                               no fixtures, the picker over the chat: the desk's answers, the preload and the shell, electron stubbed
    node tests/copy-routes.mjs                        no fixtures, the copy routes over a stand-in document: a brace copied as written with nothing asked, the card's stamp in the toast on every route, and the action button's replies and dock
    node tests/about.mjs                              no fixtures, the About as built: engine/etiuda.html's own script in a vm, every screen read back against the copywriter's rows in both languages, the build's day, and the agreement opened from the installer's text with no network
    node tests/catalog-trust.mjs                      no fixtures, a catalog's signature as the desk reads it, shell stubbed
    node tests/catalog-trust-desk.mjs                 no fixtures, the desk's own load path saying that signature, one process per launch
    node tests/catalog-trust-desk.mjs, legs 73a to 73e no fixtures, an empty desk that made a catalog from nothing offered the lead's import of it by its lineage
    node tests/catalog-trust-desk.mjs, legs 78a to 78d no fixtures, a joined desk's signature read from its pinned lead: valid, and shown as the team leader's gold shield, for the lead's file with no ring beside it, not valid for a file and a ring put on the share under another key, and a desk outside any team reading the ring as before (the row's state is the wrapper's, the shield is drawn on a team's rows)
    node tests/catalog-trust-desk.mjs, legs 79c to 79g no fixtures, the catalog in use answering to the pinned lead at every load, a signature the shell would not verify never valid, and no mark printing a key
    node tests/catalog-trust-desk.mjs, legs 80a and 81a no fixtures, the boot's offer made again where the held signature is lowered on the first launch after a pin, and the Library drawn when the host never answers
    node tests/catalog-trust-desk.mjs, legs 82a to 82j no fixtures, a joined desk loading its pinned lead's next revision with nothing asked, only between conversations, with the sign-in door, a tour, the timeline, a question or an Undo each holding it, or at once on a press of the waiting dot, judged again at the press, told once with what it brought, the agent's own edit kept; a file from outside the team, an unsigned one, an older one and one whose signature fails asked about or held back as before, and a desk whose leader was replaced loading nothing; eight plants
    node tests/token-canary.mjs                       no fixtures, TOKEN_CANARY held to fill()
    node tests/variables.mjs                          no fixtures, a catalog's variables, the gender glyph, the three names and {NAME}, a card's own name fields kept and read by nothing; git for leg 9
    node tests/fill-context.mjs                       no fixtures, fill() given its context in bare node with no document, and the desk's text held against 9a5fba55 out of git
    node tests/first-hour-small.mjs                   no fixtures, two small things a first hour showed, each driven on the module it was seen on: the empty desk's starter category, a conversation tab's name
    node tests/desk-role-edition.mjs                  no fixtures, a new desk tab takes the front tab's role and a catalog with one role fills it, in every route that makes a tab, over the real tabs, role drum and agent modules; a role alone is not work where it is the one role; the + button's title lists nothing a new tab clears; between conversations, the gap a revision may load in: no conversation holding work, no screen in front, no dialog or editor open, no tab's name being typed and no list of open tabs standing; ten plants
    node tests/desk-bubbles-dismiss.mjs               no fixtures, headless Chrome on the built page and the sample catalog, real presses: the card margin's warning bubble goes on a press on another field or the window losing the focus and keeps the wave, the quiet line and the F8 count, a press in the bubble or on its buttons keeps it, F8 or the caret back on a marked word brings it back; a bubble hung from a card's button, the Library or Maintenance goes when its screen or card goes, the questions the window holds stay, and every call of hangBubble passes leave or is named window-level; eleven plants
    node tests/desk-token-bubble.mjs                  no fixtures, headless Chrome on the built page and the sample catalog, real pointer moves and keys: in the card editor's reply box a chip's blue bubble opens after the pointer rests 400 ms or on F1 at the caret, never on typing or the caret, closes on a key, Escape, a scroll or the pointer leaving, never takes the focus, and says what the token fills with the catalog's example (the chosen scenario first) and the scenario pair's lines; the Polish one-letter binding helper called, and a card's note bound in Polish; eight plants
    node tests/tray-bubble-width.mjs                  no fixtures, the tray bubble's own page laid out in headless Chrome and measured by the shell's bubbleMeasure, and showTrayBubble run over stand-ins: the width follows the text between a floor and a ceiling with nothing overflowing, the window is made at the width the page answered and the pointer is moved to match; one plant
    node tests/desk-reply-wrap.mjs                    no fixtures, headless Chrome on the built page and the sample catalog with scrollbars shown: in the card editor's Reply box the chips layer and the box under it break every line at the same word and lay out one line width, at 110% and 90% through widths a fraction of a pixel apart with the box scrolling, at 100%, and with a short reply; one plant
    node tests/bubble-action-labels.mjs               no fixtures, the source read: no action button in a module that hangs a bubble repeats the label of an ellipsis-ended control, English or Polish; its matcher shown on invented sources
    node tests/desk-corner-tabs.mjs                   no fixtures, headless Chrome on the built page and the sample catalog, real presses: the minimised editors' button shows and is reached on every tab, and brings back an editor minimised in the Library; Clear intents and Next replies have no box on a screen; New card shows in the Library only among the screens and files into the one category open there; the corner covers no button, input or link of a screen at three sizes down to 546 px; the tour takes a corner button over a screen as a target; seven plants
    node tests/linux-package.mjs                      no fixtures, the Ubuntu desk's .deb as tools/package-linux.mjs judges it, on planted trees
    node tests/test.js                               sections 1 to 3 without fixtures
    The window legs tests/catalog-watch.js, tests/shell-smoke.js and tests/reinstall.js read tests/fixtures/invented when ETIUDA_FIXTURES is unset: an invented catalog and the tree's earlier sample, made by tools/ci-catalog.mjs. A folder the variable names wins.
    ETIUDA_FIXTURES=<folder> node tests/test.js      all five sections
    ETIUDA_FIXTURES=<folder> node tests/smoke.js     the acceptance run, Chrome
    ETIUDA_FIXTURES=<folder> node tests/smoke.js firefox
    ETIUDA_FIXTURES=<folder> node tests/motion.js    the motion legs alone, at 100, 125 and 150 per cent, which smoke also runs
    ETIUDA_FIXTURES=<folder> node tests/badge-room.js  no line of a macro's text runs under its STEP or EN badge, both languages, six widths (br1 to br4), Chrome, which smoke also runs
    node tests/csp.js                                the policy, two unpackaged Electrons
    node tests/desk.js                               the desk in a file, an unpackaged Electron
    node tests/dot-field-desk.js                     the dot field in the desk's own window: where it stands and that it stands still, an unpackaged Electron
    node tests/opening-frame.js                      the desk's first frame is the opening's ground in the desk's theme, read from the frame itself in an unpackaged Electron, against the system's theme and a quiet desk
    ETIUDA_FIXTURES=<folder> node tests/glass-rim.js  the glass rim on a macro, the panels, the menus, Quick facts, the pill bar and a dialog: painted in dark, absent in light, a line of light falling from above (brightest at the top, dimmest at the foot), Chrome
    ETIUDA_FIXTURES=<folder> node tests/catalog-watch.js  the watched catalog, one app run
    node tests/pick-desk.js                          the picker over a real window: it takes the foreground and presses keys, so by hand, nobody at the keyboard. node tests/pick-desk.js --guards proves the desk guards on stand-ins and opens nothing
    node tests/swap.mjs                              the desk changed in place held to a fresh start, Chrome, no fixtures; npm run swap, in npm run gates and the release
    node tests/theme-fade.mjs                        every category, then the theme: the page lives and its window is painted in the theme asked for, read from screenshots by area against each theme's palette from a fresh start, no press opens a view transition or cuts the controls' transitions, and a second press 60 ms after the first is taken (tf1 to tf3), Chrome, no fixtures
    ETIUDA_FIXTURES=<folder> node tests/theme-presses.mjs  10 of 10 presses reach the screen at 80 and 150 ms, worst press-to-frame under 50 ms, Chrome
    node tests/theme-roll.mjs                        no frame-to-frame jump of the theme glyph as seen beyond what a smooth 300 ms turn makes, across single presses and runs at 80 and 150 ms, Chrome
    ETIUDA_FIXTURES=<folder> node tests/shell-smoke.js   the PACKAGED app, Windows only
    ETIUDA_FIXTURES=<folder> node tests/reinstall.js     install, use, uninstall, install again

`npm test` runs every command in `package.json`'s `test` script, in order, and stops at the first that fails;
`npm pkg get scripts.test` prints them (48 at e994d95). This file does not repeat the list, which went stale here
once (23 commands unnamed by 2026-10-13): the script is the source. The first command refuses while
`.plant-hold/` holds a mark, and it prints how to put the named file back. It also records the sha256
of every tracked file, with a one-time id. Both `test` and `split-guard` end with `node tests/plant-compare.mjs`,
which names each tracked file whose sha256 changed. The compare spends that id, and a second compare
with no new record is refused. None of them needs a fixture or a browser.
`test.js` runs without `ETIUDA_FIXTURES` and reports the sections that need one as NOT RUN, so its exit 0 there is
not the whole suite. `npm run smoke` needs both.

`css-dead.js`, `ghosts.js` and `storage-keys.js` are reports rather than gates: they print and
exit 0, and a human reads the list. `i18n-scan.js` is a gate and exits non-zero when a language
is incomplete, when its table cannot be parsed, or when it can find no table at all.

## What a passing check is worth, measured

On 2026-09-21 every exported function declaration in `src/modules` was replaced by a no-op, one
module at a time, and the artefact rebuilt each time (`tools/ablate.mjs`). **Seven of ninety-eight
modules could be switched off without `npm test` + `npm run split-guard` noticing anything, and
all seven were caught by `catalog-routes.mjs` alone.** With all 568 functions no-oped at once, 33
of the chain's 34 steps stayed green and `test.js` still reported `legs=265 failed=0`.

That is not a fault in the legs. `test.js` reads `src/` as text and re-evaluates a declaration
sliced out of it, so it tests a copy; the split-guard family loads the whole graph in bare node
and proves no cycle bites, which is loading and not calling. **Nothing in the chain called a
module and compared an answer.** `module-calls.mjs` is that reading, and the same sweep run
against it notices **44 of the 98** where the whole chain notices 7, with a matched identity
control reddening none of the 98.

## Which file a check reads, and why it is two files

`engine/etiuda.html` is built from `src/` by `tools/build.mjs`, and esbuild reprints every module
it bundles. The reprint is faithful as a program and unfaithful as text: a top-level `const` comes
back as `var`, comments are gone, and no declaration keeps its source spelling by contract. A
harness that slices declarations out of the artefact by their exact source text therefore stops
matching the moment a region moves into `src/modules/`, and the scans that read the file as prose
start reading generated prose.

So the rule is:

| The check reads the engine as | It reads |
|---|---|
| text - declarations, comments, strings, scans | `src/`, through `E.sourceDoc()` |
| a document - does it parse, do the CSS rules agree, does a browser like it | `engine/etiuda.html` |

`E.sourceDoc()` is the document as written: `src/template.html` with the app script's anchor
replaced by the modules, the entry and `src/monolith.js`. It is the same shape as the artefact,
so every scan applies to it unchanged, and `at()` turns an offset back into `src/<file>:<line>`,
which the artefact could never say.

**And here is every instrument in this folder under that rule, one line each.** The rule was
written before all of it obeyed: until 2026-09-13 four of the five text scans still read the
artefact, which is board item 253. A table nobody can check against the files is a wish, so the
third column is how to check this one.

| Instrument | Reads | Why that, and not the other |
|---|---|---|
| `i18n-scan.js` | `src/` | every rule is a text rule over JS as written, and the `UI_STRINGS` tables are found by their spelling |
| `pl-diacritics.js` | `src/`, `shell/` | the fault is a WORD, and the artefact carries no shell and no file a person can edit; board item 386 |
| `words-renamed.mjs` | `engine/etiuda.html`, `src/`, `shell/` | what a person reads is the built table and markup, and the shell's own strings as written; a call site's key is JS as written |
| `deadcode.js` | `src/` | a declaration esbuild reprints indented inside the iife is a declaration a column-anchored census cannot see |
| `ghosts.js` | `src/` | comments **are** its subject and esbuild deletes every comment in every module |
| `storage-keys.js` | `src/` | a call site is JS, and an artefact line number names no file anyone can open |
| `css-layers.js` | `src/` | it judges the sheet as WRITTEN, layer by layer; the artefact carries the same bytes but no file and line a person can edit |
| `motion-tokens.js` | `src/` | a duration is judged where it is written, in the sheet and in a module's inline transition; the artefact has neither file nor line |
| `css-dead.js` | `src/` | the stylesheet half is identical either way, but the evidence half is JS, and a report saying "delete this rule" must name a file that survives the next build |
| `test.js` sections 1, 3, 4, 5 as text | `src/` | `sourceText()`, `sourceAt()`, `sourceAtLine()` |
| `test.js` syntax, stacking, dark palettes | artefact | "does the shipped file parse" and "do these CSS rules agree" are questions about the shipped file |
| `test.js` `[2b/5]` | both | it is the tie: head, monolith and tail must reach the artefact byte for byte |
| `engine-selftest.js` | artefact | it asserts the engine is at `engine/etiuda.html` |
| `build-fresh.mjs` | both | it runs the real build and compares, which is the only thing that can speak for the bundle |
| `catalog-routes.mjs` | `src/` modules, RUN | the only two catalogs worth comparing are the ones the modules themselves build, so it loads them through node and calls both readers, and since board 834 drives the route out too: `exportCatalog()` end to end over a stand-in document and save dialog; legs 25 to 37 put three editions over one layer through the real carry, rebuild and export, for a retired card: out of the list, its star, edit, counts and place kept, back whole, and written flagged in the export |
| `module-calls.mjs` | `src/` modules, RUN | a text reading cannot say the code is reached; this one imports each module through node's own loader and compares an answer, which is the only reading that dies when the module does |
| `catalog-trust-desk.mjs` | `src/` modules and `shell/`, RUN | the claim is that the desk still calls the verifier and still says its answer, which only running the boot's and the Library's own calls can show; what it reads is the markup they rendered, which is also where an offer answered Yes is seen to be down before the desk starts again |
| `catalog-history.mjs` | `shell/` and `src/` modules, RUN | the backups are kept, pruned and put back by the shell, so it runs `shell/main.js` under a stubbed electron over temp folders and reads the bytes on disk; the rows the Library shows are the page's, so `catalog-history.js` is imported and called rather than read |
| `shared-file-gone.mjs` | `shell/` and `src/` modules, RUN | the shell under a stubbed electron and the bridge are run: the bridge's verbs are listed, and a put-back is asked of the shell over a file the desk only read and over one it wrote, beside another desk's lock file, which must be left as it was; the page's half (the Settings row, the one notice) is in `module-calls.mjs` and `desk-growth.mjs` |
| `team-off.mjs` | `src/` modules and the sheet, RUN | the claim is a presence, so it is read as drawn: the section list, the notifications page, the teams page and the Library row's switch are built over a host that answers no team and over one that answers a lead, and each control must be present, faded, disabled and titled in the first and live, with the same box, in the second; the sheet must carry the designer's rules and none that sizes a box; each of the three decision lines carries a plant, and lifting it turns its own check red |
| `settings-grouped.mjs` | `src/` modules, RUN | the claim is a grouping of what was already there, so it is read as drawn: the shortcuts list is drawn and its ids counted against SC_DEFS (each in exactly one group), and Account is drawn over a host answering a signed-in desk on a team and a signed-out one, its row keys compared with the six it drew before; three plants each turn their check red |
| `folder-removed-sweep.mjs` | the shipped sources, the built page, the README and the chain, READ | the claim is an absence of a concept, so it is read by the words the concept went under, not by one name: the rules are proved to find their own planted lines, every hit outside a named allowance (a relay team's mirror, a team held at a folder, the Drive place rules Studio still slices, a note of what was retired) fails, an allowance that matches nothing fails, and every leg the chain and the command list name is a file |
| `token-canary.mjs` | `src/` modules, RUN, and `sourceDoc()` | it calls `fill()` and compares what it takes with the canary as its two readers read it; the source is read only as a list of candidate names |
| `variables.mjs` | `src/` modules, RUN, and the same modules at e3fe06b out of git | a rule and a card are read through the evaluator and `fill()` themselves; whether a catalog without variables copies what it copied before is a comparison with the code before, which only that code can answer |
| `fill-context.mjs` | `src/` modules, RUN, and the same modules at 9a5fba55 out of git | fill() is called with a context record and no document, no storage and the real clock, and its words are written out by hand; that the desk's own text did not move is a comparison with the code before, which only that code can answer |
| `first-hour-small.mjs` | `src/` modules, RUN | the starter category and a tab's name are read off the modules that draw them; each has a control and a plant that puts the deciding line back in a scratch copy |
| `desk-role-edition.mjs` | `src/` modules, RUN | the claim is a behaviour of the tab strip, so the real tabs, role drum and agent modules are called over a small fake page and the tab, the hidden role value and the drum are read back; the one-role and several-role catalogs are two stock lists; each deciding line carries a plant put back in a scratch copy |
| `desk-revision.mjs` | headless Chrome, the built engine | a new revision arriving: the agent's own wording stays in use with the new text under it, over a restart, a second revision and a withdrawal; both answers and their Undo |
| `desk-bubbles-dismiss.mjs` | `src/` modules and the built page, RUN | the claim is behaviour under a press and a change of view, so real presses are made on the built page (the margin's box and another field, a card's button, the Library, Maintenance, Settings) and what stands is read back; each deciding line is lifted or put back in a rebuilt page and its check goes red |
| `desk-token-bubble.mjs` | `src/modules/token-bubble.js`, `card-margin.js`, `note-pane.js`, `pl-bind.js` and the built page, RUN | the claim is behaviour under the pointer and the keyboard, so the pointer rests on real chips and real keys are pressed on the built page, and the bubble's lines are read back in both interfaces and both tabs; the helper is called in node; each deciding line is lifted in a rebuilt page and its check goes red |
| `tray-bubble-width.mjs` | `shell/main.js`, RUN | the claim is a width that follows the text, so the bubble's page is laid out and measured in Chrome with the shell's own function and the window's bounds are read off showTrayBubble over stand-ins; the sizing line fixed at the ceiling turns the narrow-text check red |
| `desk-reply-wrap.mjs` | `src/modules/card-margin.js`, `src/template.html` and the built page, RUN | the claim is that the selection lies on the words seen, so both layers are laid out in Chrome at a zoom that leaves the scrollbar a fraction of a pixel, each word's line read from each, and the lines' widths compared; the shared scrollbar lane lifted turns the line and width checks red |
| `bubble-action-labels.mjs` | `src/modules/` button labels and the Polish table, READ | the claim is a rule over every bubble built later, so every dictionary key between `<button` and `</button>` in a bubble module is set against the ellipsis-ended labels of all modules, in both languages; the matcher is run over invented sources, which is the failure path (a bubble whose action repeats its opener turns t2 red; an opener without an ellipsis is not seen) |
| `desk-corner-tabs.mjs` | `src/` modules and the built page, RUN | the claim is what the corner offers and covers on each tab, so the tabs are fronted as a person fronts them and the buttons' boxes, a press at their centre and every control's box under the corner are read back; each deciding line is put back in a rebuilt page and its check goes red |
| `smoke.js` | artefact | a browser opens the file that ships |
| `text-scan-selftest.js` | a toy tree | it proves the five rows above that say `src/` |

Check it in a minute: `grep -n "engineSource()\|sourceDoc()" tests/*.js`. Every `engineSource()`
there should be on a line this table calls an artefact reading.

### What made those four move, measured

Not argued. `tests/text-scan-selftest.js` builds a toy tree twice from one region of text - once
with the region at the end of `src/monolith.js`, once with the identical text in
`src/modules/region.js` - using this project's own esbuild options, and runs each scan over three
readings: `src/`, the artefact, and a doctored `sourceDoc()` with `src/modules/` left out. What it
found, and now holds:

- **`ghosts.js` was not quieter against the artefact, it was blind.** The bundler deletes module
  comments, so one ghost token reported while the region sat in the monolith reported as zero the
  moment the same text moved into a module.
- **`i18n-scan.js` turned green.** A table written `UI_STRINGS.pl={` comes back `UI_STRINGS.pl = {`
  and closed `  };` rather than `};`; the parser matched both literally, found no table, printed
  `No UI_STRINGS tables found` and **exited 0**. Two things changed with the subject: the spelling
  is now matched loosely, because requiring one spelling was an undeclared formatting contract on
  the source, and finding no table at all is now a failure.
- **`storage-keys.js` lost no key and every place.** Strings survive the reprint, so the key map
  was right; but one source line holding `lsGet("pbThing"); lsSet("pbThing", 1);` comes back as
  two lines of a generated file, and neither is a line anyone can open.
- **`css-dead.js` lost nothing at all**, and case 21 asserts that the two readings still agree, so
  that if they ever stop somebody finds out why. It moved for the place and for the subject.

The cases that matter most are 9 to 12: the same four scans over the reading with `src/modules/`
omitted, where every needle must vanish. Without them cases 5 to 8 would prove only that the
scans print something.

**What this does not answer** is whether the build dropped something `src/` has. That is a build
question: `build-fresh.mjs` and `tools/split-guard/` own it, and a name reached only through
`window[...]` is exactly `--scan`'s first rule.

**The two readings are tied together rather than trusted.** The artefact is
`head + bundle + monolith + tail`; three of those four are copied in verbatim, so `[2b/5]` of
`test.js` proves them equal by position in a millisecond. The fourth is the bundle, and only a
build can speak for it, which is `tests/build-fresh.mjs`: in a scratch copy of the tree it builds
twice and holds the two byte for byte the same, holds the outputs to the build's record, and while
they are tracked holds the committed bytes to the build. A hand edit to `engine/etiuda.html` is
discarded by the next build, and between them these two say so out loud.

**No leg reads a page that is not this source's.** `ensureOutputs()` in `engine.js` asks the build's
own `outputsCurrent()` and builds when the record says no, once per process and under a lock beside
the record; `enginePath()`, `E.ENGINE_PATH` and `runFolder()` all pass through it, and a leg that
names the page by a path of its own calls it first. `tools/gate-run.mjs` builds once before its
gates, so its legs build nothing. `build-fresh.mjs` proves both with the outputs deleted.

## The contracts a rename must not touch

`[3g/5]` of `test.js` holds the contracts a mechanical pass over names must not break, each
invisible to every other instrument here:

- **The global that arrives from outside.** The desk's preload sets `window.E_CATALOG` to the
  catalog's parsed document before the engine's first script runs, from a file this engine does
  not own. Rename either end and a catalog silently stops loading. The check asserts the
  contract inside the declaration that carries it, with comments blanked and strings kept.
- **The storage prefix, and the shape it makes.** `E_NS` is evaluated with nothing in
  scope and must answer `"e"`; a catalog's layer prefix is `"e<hash>~"`. The sweep
  is then checked as a shape rather than a letter, in the two copies that cannot be one:
  `E_KEY_RE` in `storage.js` and the literal in the boot script, which imports nothing. They
  must be the same text, and the shape is RUN over four keys this engine writes and five it does
  not, because on `file://` every local page shares one storage area and a bare `e` would sweep
  a neighbour. Move one without the other and the app comes up empty and correct.
Each of these was proved by rejection before it was kept: a mutation of each fails the run. The
old-key check, the interface-string digest and the comment budget were retired on 2026-11-11 by the harness audit:
each could go red only on a deliberate change.

## The instruments that are not here

The structural gates live in `tools/` and have their own self-tests: `split-guard/guard.mjs` for
a name that no longer reaches across a module boundary, `split-guard/bridge.mjs` for a name that
reaches the monolith as a stale copy rather than a live binding, `split-guard/cycles.mjs` for a
load-time cycle the bundler would turn into a silent `undefined`, `split-guard/cycle-bounds.mjs`
for the three bounds the import cycle is allowed to grow under, `same-program.mjs` for whether a
rewrite is the same program. `bundler-probe/constraints.mjs`, which held facts about the bundler,
was retired on 2026-11-11 by the harness audit.
`npm run split-guard` runs every self-test, then the gates themselves against `src/`. The count that stood here said four self-tests when there were
six, so read the script in `package.json` instead: it is one line and it cannot go stale.
`npm test` runs the cycle bounds too, next to the sentinel.

### The three bounds on the import cycle

    node tools/split-guard/cycle-bounds.mjs
    node tools/split-guard/cycle-bounds.mjs --against 56b87df
    node tools/split-guard/cycle-bounds.mjs --no-jump

The rule lets the closure-only import cycle grow as the extraction
finishes, under three bounds: exactly one component, never a second even of two; the raw-load
bite test clean at every commit, which is `cycles.mjs` and is not repeated here; and a cut whose
membership delta is tens refused or rerouted. This gate holds the third, and the property
underneath all of them (the first, one component, was retired on 2026-11-11 by the harness audit;
`cycles.mjs` still catches the load-time read that makes a cycle harmful): **nothing in a member runs at load.**

That property is two checks, because one of them is not what a line rule can say.

- **A1, no bare executable statement** at a member's top level. `foo();`, `try{`, an IIFE.
- **A2, no top-level evaluation that reads a binding imported from another member** of the same
  component. `const TAB_EASE = E_EASE;` is a declaration under A1 and under every line rule
  written for this, and it is exactly the load-time cycle the whole gate exists for. Bundled it
  reads `undefined` in silence; unbundled it throws, but only in the evaluation order that
  happens to put the reader first. Planted in one direction on 2026-09-14 the bite test caught
  it; planted in the other, the same fault, the bite test was clean and A2 was not.

Both are read from a walk of the top-level statements rather than from column-0 lines, because
an indented call is at no column a line rule looks at, `letters=1;` begins with `let`, and a
closing `};` is not a statement at all. The self-test carries each of those three as a case.

The third bound prints a **note** and does not fail. The delta, the baseline revision and the
joining files are named, and a person applies the rule to them. A per-commit delta is
evaded by splitting one cut over two commits, and a legitimate reroute may pass through a wide
intermediate commit, so failing on it would block work the ruling allows while not catching the
shape it forbids. The absolute membership is printed beside the delta, because four commits of
`+5` are what a per-commit rule would miss.

There is a fourth bound since board 328, and it does fail: **a CEILING on the membership.** The
ring was 67 members on 2026-09-14 and was cut to nothing; the constant at the head of the file
records where it was left, and a tree above it fails. The jump note alone could not hold that,
because a ring that grows by four at a time never trips it. While the constant was above zero the
instruction was to lower it whenever a cut landed, and the leg said which number to write.

**It now stands at 0, and three things follow that a reader should not have to derive.** The bound
is no longer a cap on how large one cycle may be; it refuses any cycle at all, including a module
that imports itself, which Tarjan here reports as a component of one. The lowering instruction is
spent: the branch that prints it is `members < CEILING`, and a membership below zero is not a
thing, so that line can never appear again and 0 is where the ratchet ends. And the three bounds
above it are now **vacuous**: they iterate over the members of the component and there are none, so
they print `ok` having measured nothing, and a gate table quoting those three lines as evidence is
quoting an empty loop. They are kept because they are what will speak the moment a cycle comes
back, not because they say anything today.

Proved both ways on 2026-09-14, and the second way is the one that matters. Giving the graph one
edge back - `motion.js` importing a name from `cut-text.js`, which already imports `motion.js` -
takes the leg to `FAIL 2 members` and exit 1 while the component bound above it still prints
`ok 1 component(s)`, so the ceiling is what is doing the work and not its neighbour. The same
planted tree, read by the blob at `6da8d06` where the constant was 26, prints a `note` and exits 0.

**What the ceiling does not cover is now larger than what it covers**, because the ring was cut by
moving calls off the import graph and onto a registry. The three legs below are what read that
registry and the order it is filled in.

The baseline is `HEAD~1` when `src/` is clean and `HEAD` when it is not, or whatever `--against`
names. The tree at that revision is materialised from git into a temporary directory and read by
the same graph builder as the working tree, so the two sides cannot disagree about method.

One control runs on every invocation: the import census this gate builds is diffed **both ways**
against esbuild's own graph, 463 edges over 76 files at `365753f`. A2 is an intersection with
that census, so a census that silently parsed nothing would make the leg vacuous while it
printed `ok`. A count would not have caught that; a set diff does.

Exit 0 clean, 1 a bound failed, 3 the scan could not see, which is not a pass.

### The hooks guard: the valve is on no graph

    node tools/split-guard/hooks-guard.mjs
    node tools/split-guard/hooks-selftest.mjs

`src/modules/hooks.js` is the one-way valve board 328 cut the ring with. A low module that wants
an app-level action no longer imports its home; it calls `hooks.name()`, and `wireHooks` fills
every slot as the first statement of `boot()`. That is a good remedy, and it has a cost this
folder has to carry: those calls are not imports, so **`cycle-bounds` cannot see one of them**. A
cycle of calls can exist with the import graph at zero, and eight edges that used to be visible
stopped being visible on the day the ring reached nothing.

This leg reads the registry itself. Three bounds (a fourth, every slot looked up, and a fifth, `hooks.js` importing
nothing, were retired on 2026-11-11 by the harness audit):

| bound | what it refuses | why the runtime does not already refuse it |
|---|---|---|
| SLOTS against the `wireHooks` literal, diffed **both ways** | a slot declared and unfilled, a key filled and undeclared, a key filled twice | `wireHooks` throws on both, but only when boot runs; a scan says so without a browser |
| every value is `namespace.member`, and the module exports the member | `shed.shedSnapp` | it is `undefined`, and `undefined` reaches the type check only if boot is reached |
| every `hooks.X` anywhere in `src/` names a declared slot | `hooks.typo()` | **nothing refuses this.** The object is frozen with a null prototype, so the lookup is `undefined` and stays silent until the day that line runs |

It exits **3**, which is not a pass, where it cannot see. A module that binds the import under
another name is a note and is still read correctly, because the scan follows the local binding
rather than the word; but `hooks[expr]` with a computed key, an unparsable literal, or an import
form it does not recognise stop the leg rather than pass it.

Check it in a minute: `node tools/split-guard/hooks-selftest.mjs` is 49/49, and every case marked
`(grep)` there is one where a plain grep for the word gives the other answer.

### The boot order, which no gate had ever read

    node tools/split-guard/boot-order.mjs
    node tools/split-guard/boot-order.mjs --write
    node tools/split-guard/boot-order-selftest.mjs

`boot()` in `src/main.js` is 82 top-level statements, and the comment above it says the order IS
the contract: a listener registered earlier runs earlier, and more than one line reads what an
earlier one wrote. Nothing in this folder held an opinion about what that order was, so a statement
moved, added or dropped changed the start-up sequence with every instrument green.

The order was declared in `tools/split-guard/boot-order.list` and the leg refused a tree that departed
from it; that check was retired on 2026-11-11 by the harness audit, since only a deliberate reorder could turn it red. The text
below records how it read the order. **A step is not the source text**, and that is the whole
design: it is the callee path of the statement, with its first argument where there is one and a
shape tag where the statement is not a plain call. So `try{ if(storage.lsGet("eMotionOff")) ... }`
is `try:storage.lsGet("eMotionOff")`, and statements that read a stored flag are told
apart by the key each reads rather than by where each sits. A re-wrap or a rewritten comment must
not be a finding and a reorder must be; the self-test carries both directions, and the negative
one caught a real defect in the first cut of the leg.

The remedy for a change that was meant is `--write` and a sentence in the commit message. That is
the point rather than a nuisance: the diff on that file is where somebody has to say out loud that
the app's start-up order changed.

One bound is checked outside the list: `wireHooks` is the first statement of `boot()`. A slot
called before it is filled is `undefined`, so that single ordering fact carries the whole valve.

### The bridge guard, and why it holds no list of names

    node tools/split-guard/bridge.mjs

`src/main.js` hands the monolith its module names twice over and the two halves are not the same
promise. `Object.assign(globalThis, ...)` **copies** each export once, at load. That is right for
a name nothing ever reassigns and wrong for a name its own module replaces later: the global keeps
the load-time value for ever. One `Object.defineProperty(globalThis, "NAME", { get: () => ns.NAME })`
per such name is the repair, and a missing one is silent - measured twice on 2026-09-13, with the
two `columns` accessors deleted and then the three `shortcuts` ones, this suite reporting 119 of
119 both times while a browser read `colLastN` 0 and `colAvailW` 0 against 3 and 1476, and
`scReady` false with both chord maps empty against 29 keys.

The gate derives the requirement rather than keeping a list of the thirteen:

> An exported name written anywhere **below its module's own top level** needs an accessor,
> because the copy `Object.assign` takes is taken after the top level has run and before anything
> below it can run.

Brace depth over source with comments, strings and regex literals masked is how "below the top
level" is decided, and it over-approximates - a write inside a top-level `if` counts too. That
direction is deliberate: a false positive costs one harmless line in `src/main.js`, a false
negative costs a wrong reading on screen with a green suite.

**Why not a runtime check that reads the names back out of a booted page.** Because it is
coverage-dependent and nothing checks the coverage. Measured on 2026-09-13 with all thirteen
accessors deleted and a probe bundle exposing the live module namespaces beside the globals: a
page left at `load` with the adoption dialog unanswered sees **6 of 13** diverge; the same page
driven the way `smoke.js` boots it sees **12 of 13**. The thirteenth is `eSpellFix`, which
diverges only once a misspelled search has run. The static rule sees all thirteen in a fifth of a
second with no browser and no fixture.

That probe is committed, as `split-guard/bridge-live.mjs`, and wired into no script. It builds an
entry that imports `src/main.js` and then every module a second time, hangs the namespace objects
on `__NS`, boots the page through the same adoption walk `smoke.js` uses and compares
`globalThis[name]` with the live binding by `Object.is`. It is how the gate's text rules are
checked against the running program, and it is the only thing here that would see a write which
reaches a binding without naming it.

`bridge-selftest.mjs` proves it by rejection, thirty-two cases: the two measured deletions in the
small, an accessor that names a name its module does not export, one that names the wrong module,
one that binds a different name, a newly reassigned export nobody has written down anywhere, the
release direction where a name that stops changing becomes a note, the four write forms including
a destructuring target that names no operator, and four shapes that must **not** fire - a property
write, an equality test, a shadowed local and a write at the module top level.

### The split guard is two instruments, and they answer different questions

    node tools/split-guard/guard.mjs
    node tools/split-guard/guard.mjs --scan src/main.js src/monolith.js src/modules/*.js

The first is **the sentinel**. It defines every name the source declares to `__PB_UNBOUND_<name>`
and lets esbuild's own scope analysis decide where that substitution lands: `define` is skipped
wherever the identifier is bound, by an import, a declaration or a parameter, so a sentinel
surviving into the bundle is by construction a reference that resolved to nothing local. It is
exhaustive over code paths, which no browser suite can be.

The second is **`--scan`**, two text rules over whatever files are named: a name reached through
`window[...]`, and a name declared at the top level of two modules. It takes its files
positionally and refuses an empty set. It says nothing whatever about bindings, so a report
quoting `0 dynamic global lookups, 0 duplicated top-level names, 0 global writes` is quoting
`--scan` and has not run the sentinel.

**The sentinel's verdicts are partitioned, and only one half is a failure.**

| Where the name is declared | Verdict | Why |
|---|---|---|
| the top level of `src/monolith.js` | `note`, exit unaffected | the monolith is spliced into the same `<script>` as the bundle's iife and at its top level, so the free reference resolves to its live binding |
| the top level of another module | `FAIL`, counted in the exit code | a module binding is reachable only by importing it; what makes such a reference work today is `src/main.js`'s `Object.assign` bridge, which copies a value once and goes stale the moment the declaring module reassigns it |

The exit code is the number of failures, so zero means every module holds the names it uses.
A refusal exits 78 and prints no tally, the same convention the smoke run keeps.

Both halves are proved by rejection in `selftest.mjs`, cases 22 to 33: one tree where the name is
still in the monolith, which must come back `note` and exit 0, and the same tree with the name
moved into a module it does not import, which must come back `FAIL` and exit 1.

**The names come from `src/`, never from `engine/etiuda.html`.** esbuild reprints a module's
declarations indented, inside the iife, where the census cannot see them, so an artefact-sourced
name list loses a name at the exact moment it moves into a module: measured by doing the
extraction, the forgotten reference stopped being reported and the run went from 17 findings to
16. A gate that grows quieter as the hazard arrives is worse than no gate.

What the sentinel does not see is a name deleted from `src/` altogether. The names it defines are
the names the source declares, so such a name takes its own sentinel with it. That class wants a
free-identifier census against a list of host globals, which is a different instrument.

## The motion tiers, and the switch that stills them

`tests/motion-tokens.js`, well under a second, no browser, no fixtures, in `npm test`.

Every duration the sheet runs is a `--m-*` tier (`--m-tone`, `--m-move` and the rest, on `:root` in
the bubble span, so Studio receives them through the pin), and `html.e-still` zeroes every tier and
halts every keyframe. The gate fails on a rule keyed on `prefers-reduced-motion` alone, on a time
literal in a `transition` or `animation` declaration or in a custom property outside `--m-*`, on a
module writing a literal into an inline transition or an `animate()` duration, on a module other
than `motion.js` reading the system's query, on a smooth scroll that does not ask the switch, on a
tier the switch does not zero, and on the sheet's tiers and `motion.js`'s `M_MS` disagreeing. There
is no allowlist. Seventeen controls run first, each
a planted sheet or script the gate must refuse or pass; a control that does not fire exits 3.

What it is blind to: a duration computed at run time (`rail-list.js` scales a far row's travel from
the move tier), a timer that waits out a transition, and whether a surface actually animates. The
last is measured in a browser, with `document.getAnimations()`, not here.

## The cascade layers, which no gate had ever read

`tests/css-layers.js`, 0.4 s, no browser, no fixtures, in `npm test`. Board item 358.

Since spec 11.6 the sheet opens `@layer base, components, states, overrides`, and from that line
on a rule's LAYER, not its specificity, decides most contests. Moving a block from one layer to
another is a two-character edit with the reach of a redesign, and nothing here held an opinion
about it: the instrument that judged the first such commit was a computed-style fingerprint, and
a fingerprint reads one document in one state, so `:hover`, `:focus`, `[open]`, a class the engine
toggles and any surface that is not open are all invisible to it.

**The method.** Parse the sheet into declarations and take every PAIR of declarations of one
property. Judge each pair twice: once as if there were no layers at all, importance then
specificity then source order; once under the declared order, importance then layer rank with
importance reversing it, then specificity, then source order. Same winner both ways and the pair
cannot matter. A different winner is a FLIP, and the layer order alone decided it.

**What it fails on.** Not a flip - most flips are between rules that could never land on one box.
It fails on a flip whose two SUBJECT COMPOUNDS share a class or an id, which is the shape in which
one element can wear both rules. On the sheet as it stands that reads

    193 flips, 10 of them the same value on both sides, 0 between selectors that can meet

so the gate needs no allowlist and nothing to keep honest. The narrowing has a named hole:
`.fab{transition:none}` against `button{transition:...}` can meet on a real box and shares no
name, and this gate will not see it. That hole is what buys a gate with no browser, no document
and no list of exceptions.

**The controls run on every invocation**, because a gate that has never rejected anything has not
been tested. Control A plants a real reversal into the real sheet: it finds a live `base`
declaration whose selector is more specific than its own subject compound, re-declares that
subject in `states` with a different value, and requires the new offenders to be exactly the pairs
the plant is in, with the seed among them. Control B takes the plant away and requires the count
back. Controls C to F are six-line synthetic sheets for the shapes the real sheet has none of:
that an `!important` in `base` beats an `!important` in `overrides`, that it does not beat an
ordinary rule that way, that an unlayered rule is seen as unlayered, and that a pair with the same
value on both sides is not a finding. If any control does not fire the run exits 3, which is not
a pass.

**What it is worth, measured against a real answer key.** The `states` family
that was built and withdrawn is the only large layer move this sheet has seen. Re-layering
every rule whose subject carries a state pseudo-class (248 declarations, by `:hover`,
`:focus`, `:focus-visible`, `:focus-within`, `:active`, `:checked`, `:disabled`, `[open]` and
`[disabled]` over the subject compound) gives 8838 flips and **109 offending pairs**, and among
them are the reversals he found by hand: the tour's and the modal's primary buttons under
`.btn:not([disabled]):hover` (13 pairs), the two pill hints under `.pill:hover` and `.pill.on`
(3 pairs), `.rail-fav.on` under `.rail-fav:hover`, and `.cat-chip.on` under `.cat-chip:hover`.
So the gate would have stopped that commit at the door, and the sheet as committed reads 0.

**When it fires, widening this file is the wrong repair.** A flip between two rules that can meet
changes what somebody sees, so it is either a mistake or a decision about appearance, and the
second one is the owner's. If a deliberate flip ever lands, the honest shape is a declared list
written then, with a check that refuses an entry matching nothing; an allowlist keyed by a name
goes stale in silence, and an empty one written today would have nothing keeping it honest.

## No launch of the shell on the real desk

Board item 467. On 2026-09-17 a run of `tests/reinstall.js` parked this machine's desk files
aside and two of them were back in the profile seconds later, written by another lab's launch.
Every launcher here already aimed at a folder of its own, which is why nothing caught the one
that did not: the rule was in five comments and enforced nowhere.

So every launch goes through `E.shellLaunch(who, exe, args, options)`, which refuses rather than
spawns and names the caller. It asks for two different folders: a `--user-data-dir` that is not
this machine's own profile, and a catalog folder confined either by the `eCatalogFolder` pin
(`E.pinCatalogFolder`) or by `ETIUDA_TEST_DOCUMENTS` pointed at a lab, because since 2026-09-15
the shell reads the catalog folder **before** the user-data folder. One exemption exists,
`ownsDesk`, and `tests/reinstall.js` is the only file that takes it: the real profile is its
subject.

The refusals are proved in `tests/engine-selftest.js` 21a to 21g (21h is the debugging switch below), driven against node as a
stand-in for the shell: each writes a marker file when it runs, so a refusal that fired after the
spawn would be caught rather than read as a refusal. Case 22 counts the call sites off the tree
and fails on a launcher that calls `spawn` itself; 22b counts the exemptions and holds that count
at two.

### The desk lock

`tests/reinstall.js` is the one instrument that borrows the real profile: it parks the desk files
aside, drives the installed app on them and puts them back. While it does, no other lab may
launch. `E.takeDeskLock(who)` writes a file under the scratch root carrying the pid, the holder's
name and the time; `E.shellLaunch` reads it and refuses every launch by any other process,
naming the holder. `ownsDesk` is accepted only from the process holding it, so the exemption
cannot be taken beside another lab.

A lock whose holder is gone is **broken by the next taker with a line saying so**, so a run that
died does not wedge the harness until somebody deletes a file by hand. Its one hole is written
down where it lives: a recycled pid reads as a live holder, and the cost of that is a refusal
nobody needed. Cases 23 to 23f prove all of it, with a real process as the holder rather than a
lock file written by hand.

### The window wall

A test opens an Electron window only when its command carries `ETIUDA_WINDOWS` set to today's
date, the form `ETIUDA_PUSH` takes for a push: `ETIUDA_WINDOWS=$(date +%F) npm run desk`. A run
that opens windows is argued before it starts, so a chain or a search of `tests/` that reaches a
window gate meets a refusal, exit 78, rather than windows. The wall stands in two places: at the
top of every gate with a launch site (`E.windowWall`, before it builds, waits or leases anything)
and inside `E.shellLaunchRefusal`, after every other refusal, so a launch that slips past the first
still meets it. A refusal prints `#refused window-wall`, and `tools/gate-run.mjs` records the step
with `refused` set and sums the run up as refused rather than failed. `npm test` and
`npm run split-guard` open no window and need no variable.

Cases 21k to 21l and 22c to 22e prove it with the stand-in: refused without the variable and with
yesterday's date, the day local rather than UTC, every launch-site file calling the wall itself,
the fast chains free of launch sites, and the variable named only in `tests/engine.js`.

## The shell, which no browser run can reach

`npm run smoke` drives `engine/etiuda.html` in a browser, where `window.E_HOST` is absent, the
desk is the renderer's own localStorage and there is no content security policy at all. Three
quarters of what the desktop build does is therefore invisible to it, and spec 11.2 named that
hole: **nothing in the harness drove the packaged app**. `tests/csp.js` and `tests/desk.js` do
start Electron, but on a throwaway folder of loose files, and that is not the delivery.

    ETIUDA_FIXTURES=<folder> npm run shell-smoke
    ETIUDA_FIXTURES=<folder> node tests/shell-smoke.js --keep

`shell-smoke.js` builds the real thing. `electron-builder --win --dir` into a temp lab, which
costs about 7 seconds because the electron binaries are already in `node_modules`, and then
drives `win-unpacked/Etiuda Desk.exe` over `--remote-debugging-port` with `--user-data-dir` pointed
inside the lab, so no catalog and no desk of the machine it runs on is in reach. The asar is
five files and 900 KB, so a variant of the app costs a repack rather than a rebuild: that is what
makes a control per leg affordable. Thirty-four checks and fifteen launches, about 120
seconds, both counted by `grep -c` over the file for `  check(` and `await launch(`.

What it proves, and what fails when it should:

| leg | the claim | the control that reddens it |
|-----|-----------|------------------------------|
| 0 | the asar holds the eight allowlisted files and the engine inside it is the engine in the tree | a ninth file in the asar, and one byte edited into the artefact |
| 1 | the window is frameless, the band is the top bar at y0, the three controls are drawn | a variant whose `shell/main.js` says `frame: true`, and a variant with the three controls cut out of the served artefact |
| 2 | the fixture's card count reaches the page and the screen | a launch on an empty user-data folder: no catalog, no offer, no cards |
| 3 | a key written through Settings lands in `desk.json` and survives a relaunch | the key is read off the disk before the drive as well as after |
| 4 | a seeded 1.16.7 desk is carried on the first launch and not again | a third launch with the marker deleted, where the copies do come back |
| 5 | a pin that does not match the artefact refuses it | the same app on the good pin, where nothing is refused |
| 6 | a script planted in the packaged artefact does not run | the same plant with the pin extended to name its hash, where it does |

**It is beside `npm run smoke`, not inside `npm test`**, and the reasons are four. It needs
`ETIUDA_FIXTURES`, and `npm test` is the leg that runs without one. It costs 110 seconds and
writes a 250 MB unpacked application into the temp folder, against a suite meant to be cheap
enough to run on every commit. It is Windows only: the frameless measurement is `GetWindowRect`
against `ClientToScreen`, and the package is an x64 NSIS build. And it needs a working Electron,
which `npm test` deliberately does not. It belongs with `csp`, `desk` and `smoke`, and since
2026-09-14 it is **gate 7 of `tools/release.mjs`** beside them: board 356 is the argument, where
the packaged app could not load a catalog at all and every gate in that sequence was green over
it, twice, because nothing in the sequence had ever started the built application. A release run
is about 115 s longer for it. The gate's own control is `ETIUDA_SHELL_APP=<anything> node
tools/release.mjs`, which makes shell-smoke refuse and must stop the run at gate 7 with exit 7.

## The dot field in the desk's window

    node tests/dot-field-desk.js           npm run dot-field-desk, in the release's shell gate

One launch of the shell, unpackaged, on a throwaway app with the tree's sample catalog taken through the offer. The window is shown without focus and stands on no display (the flag's second value), because a window nobody showed cannot be photographed. Seven checks, about 25 s. Stillness is read from the screencast's frames, the compositor's own output, through a real wheel scroll: the rows of a strip in the gap between two card columns must be the same in every frame, and the control paints the same field on the list, where it scrolls, and must differ. Extent is read as in `smoke.js`, in the window: strips left, right, above and below the cards' column, in four states, differ from their field-off twins only inside the column. It has gone red under four planted faults: the field also on the scroller (extent), the field riding the cards (stillness), no field (both controls) and the old field on main (extent, at the window's bottom edge). It did not go red on the old `background-attachment: fixed` field in stillness: that field stands still in this window, so the desk's failure needs something an off-display window lacks, and a glance at the desk after a change to the field is still the oracle for it.

## The glass rim

    ETIUDA_FIXTURES=<folder> node tests/glass-rim.js    npm run glass-rim

One headless Chrome on the engine and the fixtures' catalog, twenty-four checks, about 90 s, in the release's acceptance run beside smoke. Computed style says the ring is painted and the old bevel is off, on all macros and an open Settings dialog in dark, and that none of it paints in light; the docked intent rail stands on the ground and paints neither ring nor lift in either theme (9gr3, 9gr6). The eye's part is pixels, on three lone slabs (the card's only macro, the first reply, not a tucked deck reply, in the first column, wholly in the window once centred): the shortest of at least 70 px, the lower median and the tallest that fits. At a device pixel ratio of 1 or of 2 the centred top is then moved by its fractional part so the top is a whole CSS pixel: the scroller takes that part where it can keep it, and at a ratio of 1 the card's top margin takes it, because a half pixel of scroll is rounded away. At 1.25 and 1.5 the box stays where it landed. Each is photographed whole at 1:1 and its edge read at 30 px from the top-left and bottom-right corners along the edge and down the side, each less the edge's resting level; the top must be at least 50 and four times the side, the bottom likewise, and the line must hold at 120 px and at the middle of the top, on all three. Its controls are in the same launch, on those three: the first pass's gradient (360 x 58, peak .92) must read a peak the new one is at most three quarters of (on the median), the first draft's round 240 x 96 catch gives a ratio under two thirds, and light reads no lift. Red on the engine before the change (the peak check), and under three planted faults: the sides lit, the bottom catch moved to the top, the peak back at .92. Thickness is read as brightness at both ends of the top and of the bottom (30 px in from each corner): an edge's dimmer end holds at least 60 per cent of its brighter (9gr12), and the top reads as the bottom does end for end within 8 per cent (9gr13), on all three; the previous pass's gradient (9e44127) is injected in the same launch as the control (9GR12) and must fail both, on all three. At 1.25 and 1.5 (a 125 and 150 per cent display) the ring is a real 1px border, which snaps to whole device pixels where the old masked ring split over two rows, differently at the top and the bottom, and only where an edge lands between device pixels: each ratio gets its own headless Chrome with --force-device-scale-factor (an emulated ratio does not snap borders as a display does). The slab is the lone one whose centred top or bottom, times that ratio, has a fractional part nearest a half. It is photographed whole at the device's pixels, and at both ends and the middle of the top and of the bottom the line must be one row and as wide as the other within 0.1 CSS px (9gr14, 9gr15). 9gr14 also reads that line at ratios 1 and 2, on the slab chosen by the 1.25 rule, with that slab's top moved onto a whole CSS pixel. The 1.25 and 1.5 reads are left on the half device pixel. eacc361's masked ring is injected in the same launch as the control (9GR14, 9GR15) and must read the top and the bottom apart.

The other raised surfaces wear the same ring inside their border, and the old bevel is off: the menus, Quick facts, the opened pill bar and the intent panel peeking over a narrow window; small controls (a pill, a button, the add button, the toast) do not. Each is opened in a launch of its own and read twice: computed style says the ring is painted and the bevel's bright top line is gone (9gr16), and pixels say the right end of the bottom edge, 30 px in, is at least 40 levels brighter than the row 9 px inside it (9gr17; a box off the pixel grid ends between two rows, so the ring is the brightest of the last three). The old look (the ring hidden, the bevel back) is injected in the same launch as the control (9GR17) and must read under 20 and at least 40 below. In light none of them paints the ring and Quick facts keeps its bevel (9gr18), and the small controls paint no ring in dark (9gr19). A click passes through the rings: the centre of a leaf inside a macro, a dialog and those four is hit-tested and must resolve inside the surface and not to it (9gr20); with pointer events given back to all six rings every one reads the surface itself.

Since the dark rim became one vertical gradient, light falling from above (.22 at the top, .09 at 16px, .07 from 16px above the foot, .04 at the foot, the same left and right), the leg's numbers above are the old rim's and the leg's own comments hold the new ones with the old beside each: the top reads 20 above the side's level (was 50), the foot 4 to 20 under it (was a fifth of the top), the surfaces' foot lifts 15 (was 20) and the old look must read under 15 and 6 below (was under 20 and 12 below). The row reads at 1, 1.25, 1.5 and 2 inject the whole ring at the top's .22, since the foot's .04 cannot be read as a line. The light checks (9gr6, 9gr7, 9gr18) are unchanged.

## The category bar, hidden and shown

    ETIUDA_FIXTURES=<folder> node tests/pills-toggle.mjs [--toggles n] [--seed n]    npm run pills-toggle, in the node chain, a visual leg

One headless Chrome on the engine and the fixtures' sample catalog, docked, two intents chosen. The menu's Hide categories / Show categories control is pressed in chains of 2, 4 or 6 presses at eight window widths (the bar in two rows, and past two, clipped to two), with gaps from none to past a transition's length, and the settled page is read: no pill's box meets an intent, a card or a header element, the bar is topmost at its pills, the rail's top is the header's foot plus 8, and the glide leaves no translate, no clone, no inline style on the slot. A second part presses the real menu with the real pointer and rests the pointer on a pill. A planted rail under the bar is the control. Written for a desk seen once with the intents drawn over the pills; the default is about 60 presses, and 1000 presses found nothing. `--toggles 1000` is the hunt.

## The intent rail on the ground

    ETIUDA_FIXTURES=<folder> node tests/rail-ground.mjs    npm run rail-ground, in the node chain

One headless Chrome on the engine and the fixtures' sample catalog, docked at 1600 x 1000 with two intents chosen, fourteen checks, about 45 s. What the eye sees is read as area, from photographs, in light and dark. 1a: the rail's area outside its rows and its head, from the window's edge to two pixels short of where the dot field begins and from under the header to the window's foot, is the header's own ground (within 2 levels a channel) over at least 97 per cent; the panel the rail used to be read 17 per cent in light and 0 in dark. 2a: each chosen row keeps the panel's computed mint, green name, check and green mark, the mint covers at least 75 per cent of the row's box (83 and 81 on the panel, 85 and 83 on the column), and both rows show one above the other inside the rail. 3a: a theme press starts no transition anywhere in the rail, and 3b: in the press's own task the rail's ground is the header's new ground. 4a: a real click on the lock's glyph locks the rail, plays the lock's turn and raises no page error; the glyph is redrawn by the toggle, which left the handler holding a detached target. 5a: with the cards scrolled, the column's 12px strip under the header is still the ground over at least 97 per cent, so the header's scrolled shadow (light) or hairline (dark) does not cross it; it read 0 and 92 per cent before the shadow moved to the column's edge. 5b: over the cards that shadow still falls, the 3px strip under the header differing by at least 2 levels on average from the same photograph with the header's shadows taken out (12.5 in light, 5.6 in dark). Controls in the same launch: a panel painted back behind the rows (1A), the chosen row greyed and without its mint (2A), the hold sheet taken out (3A, 80 transitions). Red before the change at 1a in both themes and 3b, and before the second change at 5a in both themes and 4a.

## Web addresses leave only for a click

    node tests/links.js                    npm run links, in npm run gates and the release's shell gate

An http(s) address reaches the default browser only when the agent clicked the link that names it.
The preload tells the shell, synchronously and during the click, which link a trusted click landed
on; the shell hands out only that address, once, within `LINK_CLICK_MS`. One launch on a throwaway
app whose copy of `shell/main.js` has its one `shell.openExternal` call replaced by a line on
stdout, so no leg can open a browser, and the run refuses unless the two shell files hold exactly
one such call. Ten legs: window.open, a location change and a synthetic click by script hand
nothing; a real click, a target=_blank click, Enter and a middle click hand their address; the same
address by script straight after, a click the page diverts elsewhere, and the clicked address after
the window hand nothing. About 10 s. Each leg has gone red: legs a, b, c, e, i and j on the shell
before this gate existed, and each leg under a fault planted in the shell (the trusted check cut,
the listener cut, the middle click unheard, the click not spent, the address not matched, the click
never stale).

The desk is seated before the legs through the shell's own sign-in lab (`tests/seat-shell.mjs`: a
loopback service on 127.0.0.1 answering the lab provider's token and signin/desk with certificates
under a per-run root, the door's Lab button pressed by a trusted click, the stub's line for the
authorize address followed as a browser would), because an unseated desk shows the first sign-in
door, which swallows every key aimed outside it. g0, before the seat, presses Enter on the same
focused link with the door standing and hands nothing; with the seat withheld by a plant, g went red
(17 checks, 2 failed: the seat and g).

## Whether a build can be sold, which no other gate asks

    node tests/sellable.mjs
    node tools/release.mjs --customer        the customer's questions asked of a preview tree

Every other gate proves that a build is what the tree says. `tools/sellable.mjs` asks whether it
can be put in front of a customer, and `tools/release.mjs` asks it twice: at gate 2, before any
test or build, and at the signature gate after the build. **A customer build is told from a
preview by its version**, which is what the customer sees: a bare x.y.z with a major of 1 or more
is a customer's; a prerelease part (`2.0.0-dev`) or a major of 0 is a preview. A customer build is
refused while the version is a preview's, while any licence page in `shell/` carries a bracketed
placeholder, while no certificate is configured, and after the build unless the installer and
every PE file in `win-unpacked` (by name .exe, .dll or .node, or by its header) read Authenticode
Valid with a timestamp, each named by its path inside the app, and signed by our publisher (the
program's) or by a maker on `MAKERS` (Microsoft today), whose own signature the build keeps; the program itself
is never a maker's, and where the configuration names our publisher (publisherName, a subject, a thumbprint, the
eSigner record) it is that one. A preview packages as it
always did, is told what would stop it, and is refused only when a certificate WAS configured and
the result is not Valid. `--customer` asks the questions of any version; nothing skips them.

`tests/sellable.mjs` holds it without packaging: planted licence pages both ways, the real
`electron-builder.js` under each signing route's variables (a `.pfx` by `ETIUDA_CERT`, a store or
token certificate by `ETIUDA_CERT_SHA1` or `ETIUDA_CERT_SUBJECT`, Artifact Signing by the four
`ETIUDA_SIGNING_*`) and its refusal of two routes or half of one, `signingConfigured` judged
against electron-builder's own schema and signing path on sixteen planted blocks, with the
function as it stood before the token routes as the control, Windows' own reading of a signed tool, of a
copy with one byte changed (HashMismatch) and of an unsigned one, the signature gate whole on
those files, and the release itself driven in a throwaway repository to its second gate, where
exit 2 is a stop and exit 3 (gate 3 finding no name list in the lab) is a pass. The uninstaller
is not read, since it is sealed inside the installer. 29 checks, about 6 s.

`tests/sign-all.mjs` holds that the build signs every such file its maker has not and the gate reads every one:
electron-builder's own copier and `signApp`, given the real `electron-builder.js` and a certificate and sealed
against any process or network, hand their signer each PE file of an app laid out as Electron's dist and the
config's extra resources (the DLLs by `signExts`, the caret helper copied as a folder, the model's runtime) except
those that already read Valid, which the config's `afterExtract` door keeps from it (a Microsoft-signed DLL is
never handed; with no certificate the door reads nothing); and the gate, through its replaceable reader, names one
unsigned DLL, top-level or nested, passes ours and Microsoft's, names one signed by a publisher not on the list,
refuses a program a maker signed and one not by the publisher the configuration names, tells a preview, reads a PE
under another name and refuses a file left unanswered. Ten plants, each lifted in a copy: `sign-exts`, `sign-caret`,
`sign-keep`, `sign-walk`, `sign-unread`, `sign-header`, `sign-unsigned`, `sign-publisher`, `sign-own-maker`,
`sign-own-named`. 18 checks.

## The shell's proxy switch, and how it is proved in two places

The shell reads Windows proxy and Connections keys with the reg tool before ready: machine policy
(ProxySettingsPerUser), then either the user's or machine's Internet Settings and Connections. A setup
script or a proxy server named in the active key is followed. Where none is named, the Connections flags
decide: direct only (0x01) asks for `no-proxy-server`, so an idle desk does no proxy discovery and no IPv6
reachability probe; automatic detection (0x09) or a failed read leaves Chromium's resolver. The probe
still fires on the first hostname lookup. `tests/shell-office.mjs` leg 6 reads the switches the real
`shell/main.js` sets, with electron stubbed and the keys planted, never read from the machine: the server,
the script, the quiet answers, a per-machine server under policy, DefaultConnectionSettings flags 0x09
and 0x01, a failed read leaving the resolver, and none once the line is cut out of a copy; 6v to 6y add
a proxy named in the policy key itself, a leftover script beside a server, and Windows read again after
the start when a call fails or the desk wakes, its change handed to the session (6P, five plants). That leg
proves the switch is set; only Electron can prove what Chromium then does. `tests/desk.js` runs C and D
do that, each on a profile of its own with `--log-net-log`: C is the shell with the line cut out and
must show discovery, and D, the shipped shell: where automatic detection is left to Chromium (0x09), D
discovers too; where proxies are off (0x01), D shows none. Where C shows none, the leg is NOT RUN. A net log
is complete only at a clean close, so the window is closed through the debugging port and the log must parse
whole and hold events.

## A window reopened maximised

`maximize()` shows a hidden window at once with the frame `ready-to-show` waited for, so a window
built at its restored size showed that frame over part of a maximised window, the rest clear, until
the page laid out again. `tests/shell-office.mjs` leg 15 builds the desk's window on a recording
stand-in: built at the work area and maximised there (15a, red on the shell before the change), the
restored rectangle kept when closed maximised (15b), given back at the first restore (15c), and a
snap left where it lands (15d). 15b to 15d each went red once under a planted fault: the held
rectangle not passed at close, the restore handler unregistered, the built-size test removed. What
Windows then paints is the eye's, at the next install. 15e: the page is told `etiuda:shown` once
ready-to-show has shown the window, maximised or restored, and never before, so the opening waits for a
window on screen (red on the shell before the change; lifting `plant:shown-told` turns it red).

## The debugging switches of an installed desk

The fuses do not reach Chromium's `--remote-debugging-port` or `--remote-debugging-pipe`, and
either one drives the window. So `shell/main.js`, run from inside `app.asar`, removes both before
ready and takes no `ETIUDA_TEST_*` variable and no `ETIUDA_SIGNIN_PREVIEW`, unless the `package.json` inside that asar says
`etiudaTestDoor` (`testDoorBuild`). No variable of the environment opens it. Only the harness's
packing writes the mark (`tools/test-door.cjs`): `electron-builder --config
tools/electron-builder-door.cjs` (`shell-smoke.js`, and `tools/package-linux.mjs --test-door` for the
Linux legs), the installer legs' `tools/electron-builder-test.cjs`, and `markedCopy`, a copy of a
build already made (`packaged-start.js`, whose subject is the release's own files).
`tools/sellable.mjs testBuildProblems` refuses a package carrying it. A run from a checkout keeps the
door (`tools/signin-preview.cmd` and `.sh` start one). `E.shellLaunch` refuses, against a package
with no mark, a launch that relies on `ETIUDA_TEST_DOCUMENTS`, which would read the real Documents,
or on `ETIUDA_TEST_OFFSCREEN` without `--hidden`, which would put a window on the screen.
`tests/shell-office.mjs` leg 8 loads the shell from a checkout, from a release's `app.asar` and from
a marked one. `tests/engine-selftest.js` 21h to 21j hold the launcher, and `tests/sellable.mjs` 9i to
9k the refusal. What Chromium then does was measured once, outside the harness, on a windowless Electron
44.3.0 and 44.4.5: removed before ready, neither switch opens an endpoint. `tests/shell-smoke.js` 6d to 6f hold that on the real packaged exe: the lab's build with the mark taken out
leaves no `DevToolsActivePort` in its own user-data folder, with the mark the port opens (6e), and with
the shell's door test edited out of a copy of the asar it opens without the mark (6f).

## The software bill of materials, per release

    node tests/sbom.mjs
    node tools/sbom.mjs --out <file> [--root <dir>] [--app <win-unpacked>] [--installer <exe>]

`tools/sbom.mjs` writes a CycloneDX 1.5 JSON document: the desk at `E_VERSION`, Electron as a
framework component, and the production npm packages with their licences and the edges node would
load. Given `--app` it reads `resources/app.asar` and refuses, writing nothing, unless the list and
the archive hold the same packages both ways. Given `--installer` it carries that file's SHA-256.
The document names no folder of the machine that built it. `tools/release.mjs --package` writes it
beside the installer as `<installer>-sbom.cdx.json` at the installer gate, removing an earlier
run's first, and a refusal stops the run at gate 9.

`tests/sbom.mjs` holds it without packaging: this tree, a dependency added and everything it pulls
in, a synthetic tree of frozen expected versions (nested, scoped, dev and optional), a declared
package that is not installed, the archive held both ways on the desk's own eight-file shape, the
installer's hash against a frozen literal, and the release driven in a throwaway repository with a
stub package step, once whole and once with a contradiction. 29 checks by the run's own `#counts`
line, about 15 s. The desk declares no production dependency today, so the list holds Electron
alone until one is added.

## The fuses, read out of the program rather than the config

    node tests/fuses.mjs
    node tools/fuses.mjs <Etiuda Desk.exe>        one program's fuses against what electron-builder.js asks

`test.js` [2f/5] holds `electronFuses` in `electron-builder.js` and cannot see a binary, so a
program that lost a fuse on the way to `Etiuda Desk.exe` stayed green there: a copy of a packaged
program with `runAsNode` turned back on went through `tools/package.mjs` with exit 0 (2026-09-29).
`npm run package` now reads the fuse wire back out of `win-unpacked/Etiuda Desk.exe` with
`@electron/fuses` and exits 1 on any difference, on a missing program and on an empty ask, so the
release gate stops at its installer gate through it. The installed copy is not read: the
installer packs `win-unpacked` after the flip.

`fuses.mjs` holds it without packaging: the stock Electron binary as the control, which reads
wrong on the four fuses it ships the other way; its wire lifted into a small file and flipped as
electron-builder flips it, with each fuse turned back alone; a program holding two fuse blocks,
which is refused rather than read at the first; the packaging step's question of planted dist
folders; and, on Windows, `tools/package.mjs` itself in a lab whose `electron-builder` plants the
program. Since the model guard the lab also holds that an installer pack with no model and no `ETIUDA_PACK_WITHOUT_MODEL=1` is refused before electron-builder runs (5e), says it ships without the model with the variable (5f), and `plant:model-guard-pack` lifted turns 5e red (5g). 19 checks, about 10 s; off Windows the lab checks say NOT RUN. 7a and 7b hold the marked copy of a build (`tools/test-door.cjs markedCopy`), 22 checks in all.

## The Ubuntu desk: a .deb and an AppImage

    npm run package:linux                     the build, then both packages into dist/ or $ETIUDA_DIST, refused unless judged
    node tests/linux-package.mjs              no fixtures, no packaging: the judge on planted trees, and the icons
    ETIUDA_WINDOWS=$(date +%F) xvfb-run -a -s "-screen 0 1280x900x24" node tests/linux-desk.js <program> [--shot <file.png>]

`tools/package-linux.mjs` is the Linux twin of `tools/package.mjs` and leaves the Windows one alone.
It refuses unless a fresh `.deb` and `.AppImage` are in the folder, the program in `linux-unpacked`
carries its fuses, and the unpacked `.deb` holds the AppArmor profile allowing `userns` for
`/opt/Etiuda Desk/etiuda` (Ubuntu 24.04 refuses Chromium's sandbox a user namespace without one), the
`chrome-sandbox` beside it (made SUID by the after-install only where no user namespace works), a `.desktop` entry that names `application/x-etiuda-catalog` and
hands the program its file, the MIME file giving that type to `*.ec`, and no updater's file.
`linux-package.mjs` holds that judge with each of those taken out alone, 24 checks, under 1 s; it
runs in `npm test` on both platforms. Since the model guard it is 31 checks: the builder's hook refuses an installer pack (a .deb, an AppImage or the Windows installer) with no model and no `ETIUDA_PACK_WITHOUT_MODEL=1`, packs it with the variable and says so, and leaves a `--dir` pack alone, and `plant:model-guard-hook` and `plant:model-guard-linux` each turn their check red. The Linux block also copies the output folder's `.embed` into
`resources/embed`, the same place the Windows block copies and the place the shell reads once installed.

`linux-desk.js` is a window gate and runs by hand on a Linux machine, never as root: `<program>` is
`/opt/Etiuda Desk/etiuda` after `apt install ./etiuda-desk_<version>_amd64.deb`, or the AppImage, either built with
`node tools/package-linux.mjs --test-door` (the same holds for `linux-keyring.js`). It launches
through `E.shellLaunch`, so the window wall and the lab rules hold, with Documents moved into the lab,
and reads the result off the display and `/proc`: the window paints (distinct colours over every
pixel of an `xwd` capture), the first run puts the shipped sample in Documents/Etiuda, no process
carries `--no-sandbox` and every renderer lives in a user or PID namespace the browser does not,
with a `--no-sandbox` launch as the control; the hotkey registers; the window's
class is the installed entry's `StartupWMClass`; and the net log names no web address. A package
cannot be seated (the shell reads `ETIUDA_SIGNIN_LAB` only unpackaged), and a desk with no sign-in
answers the hotkey with the door, so there 4b, the picker on the package, says NOT RUN. Leg 9 holds
the picker instead on the tree's own shell, launched unpackaged by the tree's Electron and seated by
`tests/seat-shell.mjs`: with the count of its own windows as the control, Ctrl+Shift+Space and a
second start with `--pick` each show one more window named Etiuda and a second of each takes it
away. It needs `npm ci` on the Linux machine. 23 checks. Where the kernel runs no
AppArmor it says the profile was NOT RUN.

## The mark's path

    node tests/mark-path.mjs                  no fixtures, no browser

The header tile, the tab icon and the About tile each carry the mark's path. `tests/mark-path.mjs`
holds those three, and any other path of 500 characters or more in `src/` or `shell/`, to the path
in `tests/mark-path.json`. That file names the commit the path was taken from. `ETIUDA_MARK_SET`,
when it names a checkout, is read at that commit and a fixture that disagrees is refused. With the
variable unset the checkout is not read. Four checks, well under a second, in `npm test`.

`tests/test.js` `[2c/5]` holds `shell/etiuda.ico` to the hash and the frame list of the icon.
The frames are 16, 20, 24, 30, 32, 36, 40, 48, 60, 64, 72, 80, 96, 128 and 256.

## The reinstall-survival loop, which is the only thing here that installs anything

    ETIUDA_FIXTURES=<folder> npm run reinstall
    ETIUDA_SETUP_EXE=<setup.exe> ETIUDA_FIXTURES=<folder> node tests/reinstall.js
    ETIUDA_FIXTURES=<folder> node tests/reinstall.js --keep

`shell-smoke.js` drives `win-unpacked`, which is what electron-builder makes on the way to an
installer and not what anybody receives. `reinstall.js` drives the installer: `setup.exe /S
/D=<scratch folder>`, then the installed `Etiuda.exe`, then `Uninstall Etiuda.exe /S`, then the
installer again. **Twenty-nine checks, three launches, about 50 seconds** on top of whatever built
the installer, counted by `grep -c "  check("` and `grep -c "await launch("` over the file. With
`ETIUDA_SETUP_EXE` it builds nothing; without it, `electron-builder --win` into the lab first,
about 28 seconds.

What it establishes: that a desk written through the running app survives an uninstall byte for
byte, that the reinstalled app finds it and puts the stored catalog back on screen with no
catalog file anywhere on the disk, and that the uninstall takes the install folder, the HKCU
uninstall key, the Start Menu shortcut and the Desktop shortcut with it. Each absence is a check
and each has the same control: check 1b read all three back after the install and required one
new entry in each, so an absence is a removal rather than a thing that was never made.

**It borrows this machine's own user-data folder, which nothing else in the harness does.**
Measured 2026-09-14: Electron ignores the `APPDATA` environment variable, so there is no scratch
profile to be had by environment. With `--user-data-dir` pointed into a lab the desk would land
somewhere the uninstaller could not reach if it tried, and every survival check would pass for
the wrong reason. So the run renames every `desk*.json` and `*.ec` it finds in the real folder
into `qa-parked` beside them, works in the emptied folder, and renames them back in the finally
and again from a `process.on("exit")` handler, because a `process.exit` leaves a finally unrun.
Check 6d reads the listing back against the one taken at the start, and a lock file refuses a
second run while one is in flight.

Two things it measured that are the product's behaviour rather than the harness's, asserted as
measurements so that a change to either reddens:

- **an install caches a whole copy of the installer** at `%LOCALAPPDATA%\etiuda-updater\installer.exe`,
  111,516,900 bytes at 2.0.0-dev, **and the uninstall does not remove it** (checks 1d and 3g);
- **the uninstall registry key carries no `InstallLocation`**, only `UninstallString`,
  `QuietUninstallString` and `DisplayIcon`, which is why check 1b reads the second of those.

The control for the survival checks is the product's own switch. The uninstaller takes
`--delete-app-data`, which is what `nsis.deleteAppDataOnUninstall` would set for every customer;
a copy of the file passing it went **5 red of 29, exactly 3f, 4a, 4c, 4d and 4e** and nothing
else. That flag removes the user-data folder whole, parked files included, so copy the folder
aside before running it again.

Since 2026-09-14 it is **the gate after the installer's build in `tools/release.mjs`**, driving
the file that gate has just made rather than building a second one, which is what keeps it
affordable there.

**Two traps in driving Electron, both measured 2026-09-14 and both costly.** `puppeteer.connect()`
emulates an 800x600 viewport unless it is given `defaultViewport: null`; without it every reading
is taken at 800 px wide while the window is 1280, which is a different rung of the header's shed
ladder, and every Electron reading this harness had taken before that date was taken that way.
And `@electron/asar` caches an archive's header by path, so a read-back after a repack answers
with the previous archive's offsets unless `uncacheAll()` is called.

**A healthy boot of the packaged app logs no console error.** The page asks for no script by
address, so a leg counting console errors over the shell expects none.

**What a run leaves behind is a check, not a hope.** `tests/csp.js` and `tests/desk.js` both
ended in `try { fs.rmSync(lab, ...) } catch {}` and both left their throwaway Chromium profile in
`%TEMP%`: five of them there on 2026-09-14, 26 KB to 1.9 MB each, because Windows keeps a handle
on a profile for a moment after the process that held it is gone and the catch swallowed the
refusal. `E.removeLab(dir)` retries twelve times at 250 ms and RETURNS whether the folder is gone,
and both files now spend that answer as their last check. Its control is case 19 of
`tests/engine-selftest.js`, which parks another process inside the folder - an open file handle of
node's own does not block a removal, measured, and the first version of the case passed for that
wrong reason - and requires a false, then removes the process and requires a true. **That first
arm is a Windows semantic and skips on any other platform**, saying so in the log and counted
apart from the passes: POSIX removes a directory a live process is standing in, so there the arm
would pass without ever having been able to fail. Measured 2026-09-15: it failed on the Linux
cloud container on an untouched `dev` worktree, and `npm test` stopped there, so the twelve
scripts behind it had never run in that environment at all.

**And gone is not the same as stays gone.** Four hours after the first half of that landed, a csp
lab was removed, the check said so and passed, and a folder of the same name holding 13 profile
files was in `%TEMP%` afterwards with its files written in the four seconds AFTER the removal:
`taskkill /T` takes the tree it can see, and a Chromium helper that outlives it by a moment writes
its profile back. So `removeLab` does not answer until the folder has been gone for 600 ms, and
removes it again if it comes back inside that window. Case 19b is the control - a process that
recreates the folder 400 ms after it is removed - and it separates: with the settle wait it reads
ok, with the wait set to zero the same case reads FAIL, measured both ways.


**Every Electron reading is taken at the window's own size, and this is a check.**
`puppeteer.connect()` emulates an 800x600 viewport **at devicePixelRatio 1** unless it is given
`defaultViewport: null`, so until 2026-09-14 every reading `tests/csp.js` and `tests/desk.js` ever
took was of a document 800 px wide on a machine whose window is 1282x882 at ratio 1.25 - a
different rung of the header's shed ladder, and a different raster. All three Electron
instruments now pass `defaultViewport: null` and each one checks it: the gap between the page's
box and the window's outer box is 14 by 7 here and 496 by 289 under the emulation, so the check
needs no machine-specific number. Driven both ways, it reads green and red. Nothing in `desk.js`
moved when the width did, 31 of 31 at either size, which is worth saying because it is what makes
the old numbers still good.

### The pin has two hashes and they fail differently

`tests/csp.js`, ten checks, about 10 s, two Electron launches, no fixtures.

`engine/etiuda.csp.json` names two script hashes and the shell puts both into the policy it
serves. Hash 1 is the app: if it goes stale the window is blank, because the engine is that one
script, and nothing can miss it. **Hash 0 is the boot guard**, the inline script at the head of
the template - the `#reset` escape hatch, the header shape restored before the first paint, the
retry counter and the plain-HTML banner that speaks when the store is unusable. If hash 0 goes
stale **the app boots normally and that whole rescue layer is silently gone.** The shell says
nothing, the console carries one refusal, and a person sees a working application.

Until 2026-09-14 check 2 claimed to prove "Chromium accepted both pinned hashes" and its marker
for the boot guard having run was `window.eCarryOldKeys`, which lives in the app bundle's storage
module and reaches the page through the bridge. That is hash 1 asked twice. Driven under a staled
hash 0 the marker reads "a function" and the check stays green, measured 2026-09-14. The marker is
now `window.E_BOOT_OK`, the one global the boot guard defines and the app calls rather than
replaces, so it answers for hash 0 alone.

**The control is a second launch of the same lab with hash 0 staled by one character**, and it
requires exactly what the fault is: the app boots, `E_VERSION` is a string, `e-host` is set, and
`E_BOOT_OK` is undefined. The stale hash is built by hashing the artefact's own first inline
script in this file - a second implementation of the build's sum - and the run refuses to start if
that hash is not hash 0 of the pin, so the map of the pin cannot go stale in silence. The second
control check reads Chromium's refusal back and requires it to quote that same hash, so check 2 is
red for the policy's doing rather than for a broken script.

**The third failure mode is a pin that cannot be read at all**, either because it will not parse
or because it is not a pin this version recognises. Until 2026-09-14 both were answered by serving
the engine under `script-src 'none'`, which is a window with nothing in it and one line on a
stderr nobody has: the policy was right and the person had no way to know what had happened. The
shell now serves a refusal document in the engine's place, in the shape of the engine's own rescue
banner, in both languages, naming the file it could not read and the reason it could not. It
carries no script, so the policy over it stays as strict as the one it replaces. `shell-smoke.js`
drives both branches, 5d and 5e, against the good pin as the control.

## Where the content comes from

A catalog is somebody's content and this repository is public, so no catalog is here and none
ever will be. `ETIUDA_FIXTURES` names a folder outside this tree:

| File | What it is |
|------|------------|
| `etiuda-catalog.ec` | the catalog, a format 2 document: the browser legs boot against it (`catalogV2`), section 4's linter reads it, and the shell reads it out of the user-data folder (`catalogEc`) |
| `search-eval.js` | the search evaluation cases for `test.js` section 5 |

**The sample is not in that folder; it is read from this tree** (since 2026-09-25, `TREE_FILE` in
`engine.js`). It ships from here, so it is not content this repository must not hold, and a copy of
it in one folder shared by every branch goes stale the first time a branch changes it, which is how
every gate came to read the letters set on the night the engine shipped Mirabelka. `sampleEc` is
`shell/sample-catalog.ec`, the second catalog `shell-smoke.js` and `catalog-watch.js` need; `sampleV2`
is the same document, which a run folder holds beside the page as `sample-catalog.ec` for a leg to
read and hand over; `sample` is `v1/sample-catalog.js`. Case 32 of `engine-selftest.js` holds all
three to the shipped bytes. The `sample-*` files still in the fixtures folder serve branches older
than that change.

**A catalog reaches a browser leg's page one way: `E.seedCatalog(page, catalog)`.** It is the
desk's own way, the preload's: the catalog's JSON is parsed into `window.E_CATALOG` before the
engine's first script runs (puppeteer's `evaluateOnNewDocument`). No leg writes a catalog beside
the page, because the page loads none from there. A run folder holds the
catalog key's text as `catalog` and hands it over with `seed(page)`; a non-catalog key, such as
`sampleV2`, is written beside the engine under its `SIBLING_AS` name. A document or an object is
taken, and JSON inside a script is refused, as the desk refuses it (case 32d).

**A file dialog reaches a browser leg's page one way: `tests/catalog-host.js`.** Load and Export
on a page with no shell go through the host's three catalog members, `pickCatalogFile`,
`chooseCatalogSave` and `writeCatalogSave`, stood in for around the act and taken away after; the
browser's own pickers and IndexedDB are never the route. `tools/browser-fallback-stub.cjs`,
loaded through `NODE_OPTIONS=--require`, makes the three browser routes throw on every object and
every puppeteer page of a run, so a run with it on shows which legs still lean on one.

The harness never copies any of them into this tree. `engine.js` builds a run folder in the
system temp directory, puts the engine and the fixtures in it together, and removes it
afterwards. A fixtures
folder that resolves inside this repository is refused: the ignore file here is a blocklist held
up by a filename convention, and content kept in the tree is one forced add from publication.

There is no default and no search path. A harness that quietly finds a catalog somewhere is a
harness that can quietly find the wrong one.

## What a run says

A completed smoke run exits with the number of failed checks, so zero means every check passed.
**A run that could not start, or that stopped part way, exits 78 and says `SUITE DID NOT
COMPLETE`.** That number exists because of a real reading: with the catalog absent, `smoke.js`
used to die at the seventh intent row after 70 of its 119 checks, printing no failure and no
tally, and a caller reading the log saw seventy passes and nothing else.

So read the last line, not the count. A count without a verdict beside it is not a result.

**And since 2026-09-14 the count itself is declared.** A section that throws takes the rest of
its checks with it: the catch writes one FAIL and the foot of the log reads "159/160 checks
passed", which is a number that looks like a result and is really a different suite. That is
what the public-first-run flake produced, and the tell was the total - 160 where 163 was normal -
which nothing in the file was watching. `EXPECTED` at the head of `smoke.js` declares the number,
the run says `THE RUN IS NOT THE SUITE` when the count is not that number in either direction,
and it exits 78 rather than 0. The remedy for a legitimate change is that one line, written
deliberately. Chrome only: Firefox has never been counted here, and that run says out loud that
it has no declared number rather than pretending to one.

**The flake itself was a race with a navigation the instrument never mentioned.** Adopting the
sample ends in `location.reload()` - a catalog arrives on a clean desk, so the per-tab state has
to go - and the leg clicked through an `evaluate` and then went on driving whatever frame it had.
The reload is now waited for and the wait is a check of its own, every step of the leg names
itself, and the catch prints the step and the first line of the stack, because a flake nobody can
place is a flake nobody can fix.

## Fixtures are invented

A test catalog trimmed down from a real one is a real one with fewer rows. `sample-catalog.js`
is written from nothing and is the format's worked example.

## The 1.x scripts still at the root

`test.js`, `smoke.js` and their neighbours also sit at the root of this tree, ignored by git.
They are 1.x leftovers and they are not the harness. Run what is
in this folder.

## The rules file a fresh clone arrives without

`CLAUDE.md` at the root is not part of this repository. It is copied in from its source, which
is kept privately outside this tree and is where it is edited, and `.gitignore` holds it back so
that the copy stays a copy. It is never committed and never `git add`ed, here or anywhere.

So a fresh clone has no copy, and the way to a current one is to ask for it. Writing a fresh one
from what the tree seems to imply is the failure this paragraph exists to prevent.

## Two harnesses, not one: Windows and Linux

Board item 613. Of the 71 leaf gates the two trees run, 41 run on Linux unchanged, 24 want a
small change, and 6 are Windows by nature because their subject is NSIS, HKCU, Authenticode, the
Start Menu or a `*-setup.exe`. So the honest shape is two harnesses rather than one: Linux proves
the application, Windows keeps proving the installer and the shell's own guards.

**The danger is not the gate that fails on Linux, which is loud. It is the reader who takes a
green Linux run for a green run.** So the list of what such a run has not looked at lives in
`tests/engine.js` as `NOT_PROVED_OFF_WINDOWS`, and `E.suiteVerdict` prints it at the verdict of
every run that is not on Windows, where the reading is actually being done. A document nobody
opens at that moment is not a guard. Case 28e of `engine-selftest.js` drives it.

Three helpers now have a non-Windows arm, and cases 28a to 28f drive each of them under a
patched `process.platform`:

- `E.killTree(pid)`, one place rather than six: on Windows the launch and its real descendants
  (`E.launchTree` over `Win32_Process`, a child taken only if created after its parent) each killed
  by pid with `process.kill` (0.1 ms a pid, where a `taskkill` process was 197 ms) and never with
  `/T`, which follows `ParentProcessId` alone and takes a process whose dead parent's pid was reused;
  `SIGKILL` to the one pid elsewhere, which is all a pid can promise where nothing was spawned
  detached. Selftest 28g to 28n hold it, 28m and 28n by a spy on every door and on `process.kill`.
- `E.offscreenVerdict`, which off Windows is NOT RUN rather than a failed check: the helper is
  PowerShell and user32 and was never able to look, and a gate red for its platform teaches a
  reader to ignore it.
- `tools/release.mjs`'s name scan, which quotes the hook's path only where a shell will eat the
  quotes.

**What case 28 proves and what it does not.** It proves the branch is taken and says what it
says. It does not prove the branch works on Linux: a display, a real SIGKILL and `/proc` are the
questions, and none of them is asked on this desk. A report citing case 28 says so.

**And the not-run is a count, board item 628.** Printing `  NOT RUN` is not recording it: a line
neither counter reads leaves the run one check shorter than the same run on Windows, and
`tools/gate-run.mjs` then writes two greens that are not the same green. So `E.offscreenCheck`
is the one copy of the rule the four Electron gates share - a check on Windows, an entry in the
gate's own `notRun` list off it - and each of those gates declares `#counts checks= failed=
notRun=` beside its tally. Cases 29a and 29b drive both arms of the real helper.

**And since board item 629 there is a job to say it to.** `.github/workflows/gates.yml` runs the
same four commands on `ubuntu-latest` as on `windows-latest`. The list has one body,
`E.offWindowsNotice()`, empty on Windows and printed by `E.suiteVerdict` for the two drivers that
tally checks and by `tests/test.js` at its own verdict, because `tests/test.js` is the gate of
that chain a reader actually reads and it tallies nothing. `tools/job-summary.mjs` copies it into
the job summary and REFUSES when it is missing, when its header outnumbers the lines under it, or
when a Windows log carries it: a summary that quietly lost what the run did not check is the shape
of an early victory. Cases 30a to 30n drive the real gate, the real tool, four mutations of a real
log and the workflow's shape.

**And the log it reads is the CHAIN's, not one gate's.** Run 39's linux job was green at `npm
test` and red at the summary step, saying the notice had 7 things and no lines under it while the
notice sat in the log intact: `npm test` is 21 gates into one `tee`, and case 25b of
`tests/engine-selftest.js` prints `E.suiteVerdict`'s lines as JSON, so off Windows a passing check
hundreds of lines above the notice CONTAINS the notice's header. The header pattern is anchored to
a whole line since, and a check line that merely says `NOT RUN` is no longer listed as a
stand-down. Cases 30j, 30k, 30m and 30n; every case before them drove the tool against one gate's
output, which is why a log shaped like the runner's had never been put in front of it.

**What a patched platform can and cannot say, measured 2026-09-20 at `f8bc632`.** All 34 steps of
the two chains were run twice, the second time under `node -r <preload>` setting
`process.platform` to `linux`. 27 behaved identically; 7 died inside esbuild's platform-specific
binary, which is the patch rather than Linux, since a runner's `npm ci` fetches the right one; and
one - case 25 - was a real fault, having asserted that a clean verdict says nothing extra, which is
false anywhere but Windows. A child spawned by a patched parent is NOT patched, which is the whole
of case 21b's failure under that sweep and not a finding about Linux.

## The port table, board items 568 and 628

**A fixed debugging port is not a failed connect.** The second Electron logs "address in use"
and runs on with no endpoint, so `puppeteer.connect` reaches the FIRST run's window and the
driver measures another run's application. Measured on 2026-09-20 with two concurrent runs of
`tests/csp.js` at 9422: the second died on a detached frame after 2 checks, and the first went
red counting three inline refusals where two were expected and four sibling refusals where two
were expected. Both runs were wrong and only one of them was loud.

**One shared base cannot fix it**, which is why 568 left four gates behind: every gate of one run
would start from the same number and collide with its neighbour instead of with its twin. So the
allocation is a table in `tests/engine.js`, `E.portBlock(gate)` is the only door to it, and
`ETIUDA_PORT_SHIFT` - a whole number of ports added to every gate's own base - is the only knob.
It replaced `ETIUDA_PORT_BASE`, which moved one gate of five.

| gate | block |
|---|---|
| `tests/csp.js` | 9420-9423 |
| `tests/desk.js` | 9424-9427 |
| `tests/catalog-watch.js` | 9428-9431 |
| `tests/shell-smoke.js` | 9460-9539 |
| `tests/reinstall.js` | 9560-9599 |

The table is checked rather than trusted, at every call: a row overlapping another refuses, and a
gate that is not in the table refuses, so the next Electron gate cannot quietly pick a number the
way these five did. A block is what the gate may count up through rather than what it uses today,
and the two gates that launch many shells say at the end which of their block they used, so a row
is widened on a measurement. A shift is 0 or at least the table's span, because a value in between puts
one run's block inside another run's. Each gate also leases `ports:<base>` through the channel
568 built, at load, before it builds anything.

**Proved by two concurrent runs rather than argued.** With the lease command set and the same
shift, the second run refused in 454 ms with exit 78 naming the holder; with shifts 0 and 200,
both runs finished 14 checks with 0 failed, where the fixed port gave 2 failed and an incomplete.

## The sentences a wording batch moved

`tests/fixtures/words-moved.json` holds, for the team leader and register batch, each sentence the desk's string table
and its call sites changed, the present one beside the one it became, in English and Polish, with the shell, relay,
installer, licence and policy sentences of the same batch listed apart. The legs that held an old sentence now hold the new
one; no leg reads this file, it is the record, so a leg that still holds an old sentence is found by searching the file's old
column.
