"use strict";

const { contextBridge, ipcRenderer, webUtils } = require("electron");

/* What a reword hands the shell: act, words, how and to, each a string, and nothing else of the page's. */
/* The sign-in view as the page is handed it: never the sign-in code, which the shell alone hands to Buy (board 1017). */
const pageView = (v) => { if (!v || typeof v !== "object") return v; const o = Object.assign({}, v); delete o.code; /* plant:page-view-code */ return o; };
const rewordOf = (o) => { const v = o && typeof o === "object" ? o : {}, s = k => (typeof v[k] === "string" ? v[k] : ""); return { act: s("act"), words: s("words"), how: s("how"), to: s("to") }; };
/* THE PICKER'S WINDOW is told so by the shell on its command line, and gets its own eight verbs and
   nothing of the desk's; main answers them only from that window, and the desk's only from the desk. */
const PICKER = typeof process !== "undefined" && Array.isArray(process.argv) && process.argv.indexOf("--etiuda-picker") > -1;
if (PICKER) {
  contextBridge.exposeInMainWorld("E_PICK", {
    find: (q) => ipcRenderer.invoke("etiuda:pick-find", String(q || "")).then(v => String(v || "null")),
    who: (name, q) => ipcRenderer.invoke("etiuda:pick-who", String(name || ""), String(q || "")).then(v => String(v || "null")),
    tab: (id) => ipcRenderer.invoke("etiuda:pick-tab", String(id || "")).then(v => String(v || "null")),
    lang: () => ipcRenderer.invoke("etiuda:pick-lang").then(v => String(v || "null")),
    copy: (what) => ipcRenderer.invoke("etiuda:pick-copy", String(what || "")),
    takeSuggest: (id, multi) => ipcRenderer.invoke("etiuda:pick-intent", String(id || ""), multi ? 1 : 0).then(v => String(v || "null")),
    rowsOf: (id) => ipcRenderer.invoke("etiuda:pick-rows", String(id || "")).then(v => String(v || "null")),
    /* A reword of the words in the box, the four strings alone, answered {ok, text} or {ok, why}; and Enter's put of its result. */
    reword: (o) => ipcRenderer.invoke("etiuda:pick-reword", rewordOf(o)),
    put: () => ipcRenderer.invoke("etiuda:pick-put"),
    grow: () => ipcRenderer.send("etiuda:pick-grow"),
    /* A bubble of the row asks the window to grow for it, and to shrink back: only numbers, and the one verb. */
    bubble: (o) => { const v = o && typeof o === "object" ? o : {}, n = k => Number(v[k]) || 0; return ipcRenderer.invoke("etiuda:pick-bubble", v.op === "close" ? { op: "close" } : { op: "open", rowTop: n("rowTop"), rowBottom: n("rowBottom"), h: n("h") }); },
    close: () => ipcRenderer.send("etiuda:pick-close"),
    ready: (add) => ipcRenderer.send("etiuda:pick-ready", Number(add) || 0),
    tour: (go) => ipcRenderer.send("etiuda:pick-tour", String(go || "")),
    onOpen: (fn) => ipcRenderer.on("etiuda:pick-open", (_e, text) => fn(String(text || ""))),
  });
}

/* THE CLICK THAT LETS A WEB ADDRESS OUT: see linkClicked in main.js. Registered here, before any
   page script, so it hears every click first; the page can neither forge isTrusted nor reach this
   world. A link opened by a script, even from inside a click, is not a link clicked. */
if (!PICKER && typeof window !== "undefined" && typeof window.addEventListener === "function") {
  const clicked = (e) => {
    if (!e.isTrusted || (e.type === "auxclick" && e.button !== 1)) return;
    const at = e.composedPath().find(n => n && (n.localName === "a" || n.localName === "area"));
    const href = at && typeof at.href === "string" ? at.href : "";
    if (/^https?:/i.test(href)) ipcRenderer.sendSync("etiuda:link-click", href);
    /* The release page's button names no address: main takes the one its signed version note holds. */
    else if (e.type === "click" && e.composedPath().some(n => n && n.dataset && n.dataset.eOpen === "update")) ipcRenderer.sendSync("etiuda:update-click");
    /* Buy names no address either: main builds the order page's (shell/main.js orderAddress). */
    else if (e.type === "click" && e.composedPath().some(n => n && n.dataset && n.dataset.eOpen === "buy")) ipcRenderer.sendSync("etiuda:buy-click");
    /* A sign-in button names its provider; main opens the provider's page only after a click on one. */
    else if (e.type === "click") {
      const b = e.composedPath().find(n => n && n.dataset && n.dataset.eOpen === "signin");
      if (b) ipcRenderer.sendSync("etiuda:signin-click", String(b.dataset.eProvider || ""));
    }
  };
  window.addEventListener("click", clicked, true);
  window.addEventListener("auxclick", clicked, true);
}

/* The engine reads window.E_CATALOG while it boots, so the value has to be there before its
   first script runs. A preload is the only code early enough, and a synchronous request the
   only one that answers in time. */
const json = PICKER ? null : ipcRenderer.sendSync("etiuda:catalog");

/* The engine reads window.E_HOST at boot to decide whether it is drawing its own window
   controls and whether to leave the band's pixels to a backdrop. Absent in a browser, which is
   the whole test: nothing in the engine asks what platform it is on. */
const host = PICKER ? {} : ipcRenderer.sendSync("etiuda:host");
const sessionCache = new Map(host && host.session ? Object.entries(host.session) : []);
if (!PICKER) contextBridge.exposeInMainWorld("E_HOST", {
  platform: host.platform,
  backdrop: host.backdrop,
  /* True only in a test service build (the shell's etiuda:host); the page then draws its band. */
  testService: host.testService === true,
  /* Present only where no tray shows (the shell's trayHostShown): Settings then shows Quit for a close. */
  ...(host.trayShown === false ? { trayShown: false } : {}),
  maximized: host.maximized,
  /* When this account's conversations, kept too long, were removed, until the page says it was seen; the word to put down those the page
     still holds; and whether this computer can seal them at all, undefined where the shell cannot say. */
  tabsRemoved: () => ipcRenderer.sendSync("etiuda:tabs-removed"),
  onTabsDrop: (fn) => ipcRenderer.on("etiuda:tabs-drop", () => fn()),
  tabsRemovedSeen: () => ipcRenderer.send("etiuda:tabs-removed-seen"),
  tabsSealed: host.tabsSealed,
  minimize: () => ipcRenderer.send("etiuda:window", "minimize"),
  maximize: () => ipcRenderer.send("etiuda:window", "maximize"),
  close: () => ipcRenderer.send("etiuda:window", "close"),
  quit: () => ipcRenderer.send("etiuda:window", "quit"),
  /* The shell asks before the window closes, and the page answers: "none", "asked", then "close" or "stay". */
  onAskClose: (fn) => ipcRenderer.on("etiuda:ask-close", (_e, how) => fn(how)),
  closeAnswer: (a) => ipcRenderer.send("etiuda:close-answer", String(a || "")),
  onMaximized: (fn) => ipcRenderer.on("etiuda:maximized", (_e, v) => fn(!!v)),
  /* Whether the window was on screen when this load asked, and the word that it is now. */
  shown: !!host.shown,
  onShown: (fn) => ipcRenderer.on("etiuda:shown", () => fn()),
  /* Ctrl+Tab, forwarded by the shell because the page keydown may not see it. shift is the previous tab. */
  onTabChord: (fn) => ipcRenderer.on("etiuda:tab-chord", (_e, v) => fn(!!(v && v.shift))),
  /* The Windows accent, or "" where the desk does not ask for accented title bars. Both the
     value at boot and the changes after it, since either can move while Etiuda is open. */
  accent: host.accent,
  onAccent: (fn) => ipcRenderer.on("etiuda:accent", (_e, v) => fn(String(v || ""))),
  /* Where catalogs are read from, and which file this load got. Read at boot and never again:
     accepting a catalog reloads the document, so a stale answer cannot outlive the fact. The
     folder Settings is showing comes from the desk key instead, which is live. */
  catalogFolder: host.catalogFolder,
  catalogFile: host.catalogFile,
  catalogIn: host.catalogIn,
  /* True where that file is one Etiuda ships, whose folder is never named. */
  catalogBuiltIn: !!host.catalogBuiltIn,
  catalogMtime: host.catalogMtime,
  /* True when that file is the one this copy was opened with rather than the folder's newest. */
  openedWith: host.openedWith,
  /* True once, on the load the shell made after the page stopped. */
  recovering: !!host.recovering,
  /* {reason, exitCode, at} of the last time this page stopped, or null. */
  lostPage: host.lostPage || null,
  /* The engine refused the file named: {json, file, in, builtIn, mtime} for the next one the
     shell would read, or null. Synchronous, because the engine asks while it boots. */
  catalogRefused: (name) => ipcRenderer.sendSync("etiuda:catalog-refused", String(name || "")),
  /* The folder's own listing and one file out of it, both asked for after boot: Settings shows
     what is there now, and the folder may have moved since this load began. */
  catalogFiles: () => ipcRenderer.invoke("etiuda:catalog-files"),
  openCatalogFolder: () => ipcRenderer.invoke("etiuda:open-catalog-folder"),
  /* A file of the folder to the Recycle Bin, by its name: {ok} or {ok:false, reason}. `eject` lets the catalog in use go. */
  /* Show in folder ("show") or Copy the path ("copy") for a file of the folder, by its name: {ok} or {ok:false, reason}. */
  catalogFileAct: (name, act) => ipcRenderer.invoke("etiuda:catalog-file-act", String(name || ""), String(act || "")),
  deleteCatalogFile: (name, eject) => ipcRenderer.invoke("etiuda:catalog-delete", String(name || ""), eject === true),
  /* The listing again, sent by the shell once at boot and whenever the files in it change place, id, edition or hash. */
  onCatalogListing: (fn) => ipcRenderer.on("etiuda:catalog-listing", (_e, rows) => fn(Array.isArray(rows) ? rows : [])),
  /* The ring beside the catalogs as text, read afresh each time the page verifies a signature. */
  catalogRing: () => ipcRenderer.invoke("etiuda:catalog-ring"),
  /* The leads this desk has pinned, [{keyId, public}], which decide the page's key where there are any. */
  catalogLeads: () => ipcRenderer.invoke("etiuda:catalog-leads"),
  /* The team's adoptions naming this desk, [{catalog, desk, original}], from the trusted team file. */
  catalogAdopted: () => ipcRenderer.invoke("etiuda:catalog-adopted"),
  /* `asked` is a Load the person chose. The shell then hands the bytes of a lower rev, and the page decides.
     `offer` is a read the page means to offer nobody having asked, which a pinned lead must have signed. */
  readCatalogFile: (name, desk, asked, offer) => ipcRenderer.invoke("etiuda:catalog-read", String(name || ""), desk ? String(desk) : "",
    !!asked, !!offer),
  /* The pin of the catalog the agent just took, and the catalog text when the page sends it with the pin. */
  catalogTaken: (pin, text) => ipcRenderer.send("etiuda:catalog-taken", String(pin || ""), text == null ? "" : String(text)),
  /* The pin of a catalog whose offer the agent declined. */
  catalogDeclined: (pin) => ipcRenderer.send("etiuda:catalog-declined", String(pin || "")),
  /* The page put the catalog down. Synchronous, because the page restarts as soon as this returns
     and the shell has to have dropped the copy before that restart reads it back. */
  catalogEject: () => ipcRenderer.sendSync("etiuda:catalog-eject"),
  /* The caption is the page's, because the shell has no t(). Async, unlike the desk: a modal
     the person is standing in front of must not hold the renderer's thread. */
  pickCatalogFolder: (title) => ipcRenderer.invoke("etiuda:pick-catalog-folder", String(title || "")),
  /* Import catalog's dialog. Answers {name,text} for a file the person chose, null for a
     dialog they closed, and an empty text for one that would not read: the page decides what
     to say about each, because the caption and every message are the page's. A desk file whose
     writer is off the roster also carries notOnTeam, as an asked catalog-read does. */
  pickCatalogFile: (title, label) =>
    ipcRenderer.invoke("etiuda:pick-catalog-file", String(title || ""), String(label || "")),
  /* The desk, as text in both directions. An object across the bridge would arrive as a proxy,
     the same reason the catalog is parsed in the page's own world below. The read and deskSave
     are synchronous: the engine reads its whole desk before its first key, and deskSave is for
     the write that must be on the disk before it returns. deskWrite is every other one. */
  deskRead: () => ipcRenderer.sendSync("etiuda:desk"),
  /* The tabs' session, held by the app in memory and never written: get, set, del or clear, as text.
     Cached in preload memory and synced asynchronously to main with no sendSync. */
  session: (op, key, value) => {
    const o = String(op || "");
    const k = String(key || "");
    if (o === "get") return sessionCache.has(k) ? sessionCache.get(k) : null;
    if (o === "set") {
      const v = value === undefined ? null : String(value);
      if (typeof v !== "string") return null;
      sessionCache.set(k, v);
      ipcRenderer.send("etiuda:session", o, k, v);
      return true;
    }
    if (o === "del") {
      sessionCache.delete(k);
      ipcRenderer.send("etiuda:session", o, k);
      return true;
    }
    if (o === "clear") {
      sessionCache.clear();
      ipcRenderer.send("etiuda:session", o, k);
      return true;
    }
    return null;
  },
  deskSave: (text) => ipcRenderer.sendSync("etiuda:desk-save", text),
  deskWrite: (text) => ipcRenderer.invoke("etiuda:desk-write", text),
  /* Only the keys this load changed, null for one it deleted; `now` waits for the disk as deskSave does; `took` the tells taken, by key. */
  deskPatch: (text, now, took) => (now ? ipcRenderer.sendSync("etiuda:desk-patch-save", text, typeof took === "string" ? took : "")
    : ipcRenderer.invoke("etiuda:desk-patch", text, typeof took === "string" ? took : "")),
  /* The keys the store's sync put on the desk behind the page, as a patch in text, and the tell's number. */
  onDeskSynced: (fn) => ipcRenderer.on("etiuda:desk-synced", (_e, text, n) => { try { fn(String(text || ""), Number.isSafeInteger(n) ? n : 0); } catch { /* the page has gone */ } }),
  /* Where the desk is, and the files it refused and kept aside, as text like the desk itself. */
  deskFile: host.deskFile,
  /* The home folder, so a path the page shows can be written %USERPROFILE% rather than by name. */
  home: host.home,
  /* Why the last write of a setting was refused, taken as it is read: "full", "denied", "held", "other" or "". */
  saveWhy: () => ipcRenderer.sendSync("etiuda:save-why"),
  deskRefused: () => ipcRenderer.sendSync("etiuda:desk-refused"),
  deskRefusedSeen: kept => ipcRenderer.send("etiuda:desk-refused-seen", String(kept || "")),
  /* A desk a later Etiuda saved, which this one leaves alone: {app, schema} as text, or "". */
  deskNewer: () => ipcRenderer.sendSync("etiuda:desk-newer"),
  /* A refused file somebody double-clicked, {name, why}, answered once. */
  openedRefused: host.openedRefused || null,
  /* An edition in the folder that waits for a newer Etiuda, {name, version}: at boot, and each time the host finds another. */
  catalogNewer: host.catalogNewer || null,
  onCatalogNewer: (fn) => ipcRenderer.on("etiuda:catalog-newer",
    (_e, v) => fn(v && typeof v === "object" ? { name: String(v.name || ""), version: String(v.version || "") } : null)),
  /* Export's dialog, then the write to what was chosen: {name} or null for a dialog closed, then
     {name, ok, sealed, back} once written or refused, `back` the text read again from the disk. `from` is the catalog the export was made from, {id, sha}. */
  chooseCatalogSave: (title, name, label) => ipcRenderer.invoke("etiuda:choose-catalog-save",
    String(title || ""), String(name || ""), String(label || "")),
  writeCatalogSave: (text, from) => ipcRenderer.invoke("etiuda:write-catalog-save", String(text || ""),
    from && typeof from === "object" ? { id: String(from.id || ""), sha: String(from.sha || "") } : null),
  chooseOwnSave: (title) => ipcRenderer.invoke("etiuda:choose-own-save", String(title || "")),
  writeOwnSave: (name, text) => ipcRenderer.invoke("etiuda:write-own-save", String(name || ""), String(text || "")),
  endOwnSave: () => ipcRenderer.invoke("etiuda:end-own-save"),
  /* The watched file, spec 11.5. Text, like the desk and for the same reason, and parsed by the
     engine's own reader: the shell has already refused anything that is not a format 2 catalog,
     and two parsers agreeing is what keeps a file the shell accepts a file the engine accepts. */
  onCatalogFile: (fn) => ipcRenderer.on("etiuda:catalog-file",
    (_e, text, name, where, asked, why, builtIn, notOnTeam, code) =>
      fn(String(text), String(name || ""), String(where || ""), !!asked, String(why || ""), !!builtIn,
        notOnTeam === "off-roster" ? "off-roster" : "",
        code === "empty" || (typeof code === "string" && /^[A-Z][A-Z0-9]{1,15}$/.test(code)) ? code : "")),
  /* A catalog dropped on the window, handed over by the path its File has on disk and offered as
     a double-clicked file is. False where the File has no path, and the page reads it instead. */
  offerDropped: (file) => {
    let at = "";
    try { at = webUtils.getPathForFile(file); } catch { /* not a file from the disk */ }
    if (!at) return false;
    ipcRenderer.send("etiuda:offer-dropped", at);
    return true;
  },
  writeStats: (text, askId) => ipcRenderer.invoke("etiuda:stats-write", String(text || ""),
    typeof askId === "string" ? askId : ""),
  /* Closing sends the counts past the two-minute pace. The ordinary flush stays on writeStats. */
  closeStats: (text) => ipcRenderer.invoke("etiuda:stats-close", String(text || "")),
  /* The desk's branch: {id, key, box}, the public halves only, or null where no key can be kept; and the
     desk's own catalog file by its stem, an empty text taking it away. Nothing here hands out a key. */
  branchIdentity: (make) => ipcRenderer.invoke("etiuda:branch-identity", make === false ? false : true),
  writeBranch: (stem, text, marks) => ipcRenderer.invoke("etiuda:branch-write", String(stem || ""), String(text || ""), marks || null),
  /* Whether a flag made now would reach a lead. No argument: the shell holds the catalog in use. */
  branchReach: () => ipcRenderer.sendSync("etiuda:branch-reach"),
  /* What the team's leader answered about catalogs somebody else writes, and which those are; onTeamSaid when that has changed. */
  teamSaid: () => ipcRenderer.sendSync("etiuda:team-said"),
  onTeamSaid: (fn) => ipcRenderer.on("etiuda:team-said", () => { try { fn(); } catch { /* the page has gone */ } }),
  /* The desk's earlier versions of its catalogs: the list, {name, text} for one, and putting one back in the catalog
     folder, answered {ok, replaced}. A version is its hash and the file it was kept for. */
  historyList: () => ipcRenderer.invoke("etiuda:history-list"),
  historyRead: (sha, file) => ipcRenderer.invoke("etiuda:history-read", String(sha || ""), String(file || "")),
  historyPut: (sha, file) => ipcRenderer.invoke("etiuda:history-put", String(sha || ""), String(file || "")),
  /* The join a sealed catalog in the folder belongs to: "state" or "cancel", each answered {sealed, join, joined}; and that answer
     again whenever it changes.
     "share-to", "share-inbox", "share-keep" and "share-drop" carry desk-to-desk card sharing on a sealed relay team. */
  teamJoin: (op, file, name, note) => ipcRenderer.invoke("etiuda:team-join", String(op || ""), String(file || ""), String(name || ""),
    String(note || "")),
  onTeamJoin: (fn) => ipcRenderer.on("etiuda:team-join", (_e, v) => fn(v && typeof v === "object" ? v : {})),
  /* The shell has sent the lead a copy of the catalog in use. The page says so; nothing here asks the agent. */
  onCatalogCopy: (fn) => ipcRenderer.on("etiuda:catalog-copy", (_e, m) => { try { fn({ lead: !!(m && m.lead === true) }); } catch { /* the page has gone */ } }),
  onStatsAsk: (fn) => ipcRenderer.on("etiuda:stats-ask", (_e, req) => fn(req && typeof req === "object" ? req : {})),
  /* The page's own copy, written and read back by the shell: true once the clipboard holds it. */
  copyText: (text) => ipcRenderer.invoke("etiuda:copy-text", String(text || "")),
  /* The picker's questions, answered by the page as JSON text: what to show, what a query finds, and
     the text a copy puts on the clipboard, which the shell writes. */
  onPickAsk: (fn) => ipcRenderer.on("etiuda:pick-ask", (_e, n, op, arg) => {
    let out = "null";
    try { out = String(fn(String(op || ""), String(arg || ""))); } catch { out = "null"; }
    ipcRenderer.send("etiuda:pick-answer", n, out);
  }),
  /* The hotkey Settings shows: {accel, held, taken} now, a combination tried as {ok, why}, and the
     one held paused while Settings listens for keys. */
  hotkeyState: () => ipcRenderer.sendSync("etiuda:hotkey-state"),
  setHotkey: (accel) => ipcRenderer.invoke("etiuda:hotkey-set", String(accel || "")),
  pauseHotkey: (on) => ipcRenderer.send("etiuda:hotkey-hold", !!on),
  /* The embedded model: {model} says whether this desk carries it, and the switch is told to the shell as it moves. */
  aiState: () => ipcRenderer.sendSync("etiuda:ai-state"),
  setAi: (on) => ipcRenderer.send("etiuda:ai-set", !!on),
  /* The person's own switch for rewording, on this computer alone: aiState says whether it is on (rewordOn) and the address a reword would go to (rewordAt). */
  setReword: (on) => ipcRenderer.sendSync("etiuda:reword-set", !!on),
  /* The organisation's model in Settings: what is in force, never the key; and each re-order's outcome as the shell reports
     it on an event of its own, {ranking, failures, pausedUntil, slow, why}, slow while the service usually answers too late
     to reorder, why "" or the last failure as "unreached" or "refused". */
  deskAiSettings: () => ipcRenderer.sendSync("etiuda:desk-ai-settings"),
  /* A card's reword: the four strings alone, answered {ok, text} or {ok, why}. */
  reword: (o) => ipcRenderer.invoke("etiuda:desk-reword", rewordOf(o)),
  /* Whether the picker stands on screen, said at each show and hide: its rows were made from the catalog held then. */
  onPickStanding: (fn) => ipcRenderer.on("etiuda:pick-standing", (_e, on) => { try { fn(on === true); } catch { /* the page has gone */ } }),
  onAiRanking: (fn) => ipcRenderer.on("etiuda:ai-ranking", (_e, v) => {
    const s = v && typeof v === "object" ? v : {};
    try {
      fn({ ranking: s.ranking === "organisation" ? "organisation" : "builtin", failures: Number.isInteger(s.failures) && s.failures > 0 ? s.failures : 0,
        pausedUntil: typeof s.pausedUntil === "number" && isFinite(s.pausedUntil) ? s.pausedUntil : 0,
        slow: s.slow === true, why: s.why === "unreached" || s.why === "refused" ? s.why : "" });
    } catch { /* the page has gone */ }
  }),
  /* The main search's own switch, the passages it should embed, and the ranking of one query. */
  setSearchAi: (on) => ipcRenderer.send("etiuda:search-set", !!on),
  searchPrepare: (rows) => ipcRenderer.invoke("etiuda:search-prepare", Array.isArray(rows) ? rows : []),
  searchRank: (text) => ipcRenderer.invoke("etiuda:search-rank", String(text || "")),
  /* The picker opened from the desk itself, by the pointer, as the hotkey opens it. */
  openPicker: () => ipcRenderer.send("etiuda:pick-show"),
  /* Start with Windows, quit on close, and the tray's notification switch. The login item is read
     back from Windows. The page stores quit on close itself and tells the shell, so a close before
     the next read still follows the row. */
  setLoginItem: (on) => ipcRenderer.send("etiuda:login-item-set", !!on),
  loginItemState: () => ipcRenderer.sendSync("etiuda:login-item-state"),
  setClosePolicy: (quit) => ipcRenderer.send("etiuda:close-policy-set", !!quit),
  setTrayNotes: (on) => ipcRenderer.send("etiuda:tray-notes-set", !!on),
  trayNotesState: () => ipcRenderer.sendSync("etiuda:tray-notes-state"),
  setTrayBubble: (on) => ipcRenderer.send("etiuda:tray-bubble-set", !!on),
  trayBubbleState: () => ipcRenderer.sendSync("etiuda:tray-bubble-state"),
  /* The size of everything: {steps, percent}, asked, set to a step's percent (the shell snaps anything else), and heard when a key moves it. */
  sizeState: () => ipcRenderer.sendSync("etiuda:size-state"),
  sizeSet: (pct) => ipcRenderer.sendSync("etiuda:size-set", Number(pct)),
  onSize: (fn) => ipcRenderer.on("etiuda:size", (_e, v) => { try { fn(Number(v)); } catch { /* the page has gone */ } }),
  notify: (opts) => ipcRenderer.send("etiuda:notify", opts),
  onTrayGo: (fn) => ipcRenderer.on("etiuda:tray-go", (_e, kind) => { try { fn(String(kind || "")); } catch { /* the page has gone */ } }),
  /* The version note: {offer, look} now and after each look, and the release page opened by the shell from the note it kept. */
  updateState: () => ipcRenderer.sendSync("etiuda:update-state"),
  onUpdate: (fn) => ipcRenderer.on("etiuda:update", (_e, v) => { try { fn(v && typeof v === "object" ? v : {}); } catch { /* the page has gone */ } }),
  openUpdatePage: () => ipcRenderer.invoke("etiuda:update-open"),
  /* The person's own sign-in (board 980): the providers offered and how it stands, never a token or a name. */
  signinState: () => pageView(ipcRenderer.sendSync("etiuda:signin-state")),
  signIn: (provider) => ipcRenderer.invoke("etiuda:signin", String(provider || "")).then(pageView),
  signinStop: () => ipcRenderer.invoke("etiuda:signin-stop"),
  signinOut: now => ipcRenderer.invoke("etiuda:signin-out", now === "look" ? now : now === true).then(pageView),
  /* A join at the door the person pressed among those the sign-in handed (board 980, the door-finding), by its place in the list. */
  signinDoor: (n) => ipcRenderer.invoke("etiuda:signin-door", n),
  signinCheck: () => ipcRenderer.invoke("etiuda:signin-check").then(pageView),
  signinLeftSeen: (ats) => ipcRenderer.sendSync("etiuda:signin-left-seen", Array.isArray(ats) ? ats.filter(Number.isSafeInteger).slice(0, 5) : []),
  /* Join, the one press on a lead's invitation to this account's address, by its place in the list: {joined} or {refused}. */
  signinJoin: (n) => ipcRenderer.invoke("etiuda:signin-join", n).then(pageView),
  /* Join on a team this account leads itself, by its place in the list (`own`): {joined} or {refused}. */
  signinOwn: (n) => ipcRenderer.invoke("etiuda:signin-own", n).then(pageView),
  /* The request to join again a team this account left, by its place in the list (`again`): {joined: "waiting"} or {refused}. */
  signinRejoin: (n) => ipcRenderer.invoke("etiuda:signin-rejoin", n).then(pageView),
  signinAgain: () => ipcRenderer.invoke("etiuda:signin-again"),
  /* Buy, where the shell names an order page: {offer} now, and the page opened by the shell for a click on it. */
  buyState: () => ipcRenderer.sendSync("etiuda:buy-state"),
  openBuyPage: () => ipcRenderer.invoke("etiuda:buy-open"),
  /* Sync across computers: the Account row's view (shell/sync/store.cjs storeRow), its switch, and the one thing said, told shown. */
  storeState: () => ipcRenderer.sendSync("etiuda:store-state"),
  storeSet: (what) => ipcRenderer.invoke("etiuda:store-set", String(what || "")),
  storeSaid: () => ipcRenderer.sendSync("etiuda:store-said"),
  storeOpened: drawn => ipcRenderer.sendSync("etiuda:store-opened", drawn),
  storeKept: () => ipcRenderer.sendSync("etiuda:store-kept"),
  storeOther: (item, by, t) => ipcRenderer.sendSync("etiuda:store-other", String(item), String(by), Number(t)),
  onStore: (fn) => ipcRenderer.on("etiuda:store", () => { try { fn(); } catch { /* the page has gone */ } }),
  onSignin: (fn) => ipcRenderer.on("etiuda:signin", (_e, v) => { try { fn(v && typeof v === "object" ? pageView(v) : {}); } catch { /* the page has gone */ } }),
  /* A proxy's question for a user name and password, as {id, host, port, again}, and the page's answer to it by id;
     an empty user name is "Not now". The answer is handed to the shell and kept nowhere on this side. */
  onProxyAsk: (fn) => ipcRenderer.on("etiuda:proxy-ask", (_e, v) => {
    const q = v && typeof v === "object" ? v : {};
    const ask = { id: Number.isInteger(q.id) && q.id > 0 ? q.id : 0, host: typeof q.host === "string" ? q.host : "", port: Number.isInteger(q.port) && q.port > 0 && q.port < 65536 ? q.port : 0, again: q.again === true }; /* plant:proxy-ask-clean */
    try { fn(ask); } catch { /* the page has gone */ }
  }),
  proxyAnswer: (id, username, password) => ipcRenderer.invoke("etiuda:proxy-answer", Number(id) || 0, String(username == null ? "" : username), String(password == null ? "" : password)), /* plant:proxy-answer-strings */
  /* Returns this desk to a fresh install. The shell does the work on the next start. `read`: the person has read that what is not synced
     will be lost. Before it, resetSend sends what waits and answers {waits}: "" nothing, "some", or "unknown" where the desk cannot tell. */
  resetDesk: (read) => ipcRenderer.invoke("etiuda:desk-reset", read === true),
  resetSend: () => ipcRenderer.invoke("etiuda:reset-send"),
  resetKeeps: () => ipcRenderer.sendSync("etiuda:reset-keeps") === true,
  /* A reset that could not finish. The page asks to try again, or to stop and keep the desk. */
  onResetUnfinished: (fn) => ipcRenderer.on("etiuda:reset-unfinished", (_e, v) => {
    try { fn(v && typeof v === "object" ? v : {}); } catch { /* the page has gone */ }
  }),
  retryReset: () => ipcRenderer.invoke("etiuda:reset-retry"),
  stopReset: () => ipcRenderer.invoke("etiuda:reset-stop"),
});

if (json) {
  /* Parsed in the page's own world so the engine receives an ordinary object. Handed across
     the bridge instead, it would arrive as a proxy the engine cannot copy or extend. */
  contextBridge.executeInMainWorld({
    func: (text) => { window.E_CATALOG = JSON.parse(text); },
    args: [json],
  });
}
