"use strict";
/* The picker's host side, made once by shell/main.js with what it shares, each by name: the hotkey's registration, placement,
   the picker's page and document, the note's document, the selection's facts and their trace, the embedded model's search
   cache, and the organisation's model and reword. The picker's windows, the caret helper and their state stay in main.js. */
module.exports = function pickerHost({
  app, askDesk, crypto, deskAi, deskAiConfig, deskFetch, embedLib, fromEngine, fromPicker, fs, globalShortcut, hidePicker, hotkeyWanted,
  INSTALLED, ipcMain, keepOrgRows, MESSAGE_MAX_CHARS, path, pickerWorks, pickToggle, policyFor, policyFresh, renamePatiently, rewordSwitch,
  utilityProcess, setTimeout
}) {
const HOTKEY_KEY = "eHotkey";
const HOTKEY_DEFAULT = "Control+Shift+Space";
/* WHY A COMBINATION IS REFUSED, or "" for one that may be registered: "shape" for anything but
   Control, Alt and Shift over a letter, a digit, Space or F1 to F24; "altgr" where Control and Alt
   meet, which is AltGr on Windows and types letters on many layouts; "bare" for no Control and no
   Alt; "system" for what Windows answers itself; "used" for the families browsers and chat tools
   answer. F13 to F24 type nothing and no program in either family answers them. Pure. */
function hotkeyRefusal(accel) {
  const parts = String(accel || "").split("+"), key = parts.pop() || "";
  if (parts.some((m, i) => ["Control", "Alt", "Shift"].indexOf(m) < 0 || parts.indexOf(m) !== i)
      || !/^([A-Z0-9]|Space|F([1-9]|1[0-9]|2[0-4]))$/.test(key)) return "shape";
  const has = m => parts.indexOf(m) > -1, ctrl = has("Control"), alt = has("Alt"), shift = has("Shift");
  if (ctrl && alt) return "altgr";
  if (/^F(1[3-9]|2[0-4])$/.test(key)) return "";
  if (!ctrl && !alt) return "bare";
  if (alt && (shift || key === "Space" || key === "F4")) return "system";
  if (/^[A-Z0-9]$/.test(key) && !(ctrl && shift && /^[0-9]$/.test(key))) return "used";
  if (ctrl && !shift && (key === "Space" || /^F/.test(key))) return "used";
  return "";
}
/* WHO REFUSED A COMBINATION the system would not register: "desktop" where the desktop lets no program set its own
   shortcuts (Linux under Wayland), so a shortcut of the system's own calls `etiuda --pick`; "taken" otherwise, where
   another program holds it. Pure: the platform and the session type are given. */
function hotkeyRefusedBy(platform, session) {
  return platform === "linux" && String(session || "").toLowerCase() === "wayland" ? "desktop" : "taken"; /* plant:hotkey-desktop */
}
/* THE COMMAND a shortcut of the system's own calls to open the picker. An AppImage puts nothing on PATH, so where one runs
   (APPIMAGE names its own file) the command is that path, single-quoted where it holds a space or a character a shell reads,
   then --pick. Pure: the environment is given. */
function pickDoorCommand(env) {
  const image = String(env && env.APPIMAGE || "");
  if (!image) return "etiuda --pick"; /* plant:pick-door-appimage */
  return (/^[\w@%+=:,./-]+$/.test(image) ? image : "'" + image.replace(/'/g, "'\\''") + "'") + " --pick";
}
let hotkeyHeld = "";                             // the combination registered now, or ""
let hotkeyTaken = "";                            // the last one the system refused, or ""
let hotkeyBy = "";                               // hotkeyRefusedBy for that refusal, or ""
/* Registers `accel` in place of what is held; true where it is now held. On a refusal what was held
   before is put back, so a combination another program owns never leaves the desk with none. */
function holdHotkey(accel) {
  if (accel === hotkeyHeld) return true;
  const was = hotkeyHeld;
  try {
    if (was) globalShortcut.unregister(was);
    hotkeyHeld = "";
    if (!accel) return true;
    if (globalShortcut.register(accel, pickToggle)) {
      hotkeyHeld = accel;
      hotkeyTaken = "";
      hotkeyBy = "";
      console.log("etiuda: the hotkey " + accel + " is registered");
      return true;
    }
    hotkeyTaken = accel;
    hotkeyBy = hotkeyRefusedBy(process.platform, process.env.XDG_SESSION_TYPE);
    console.error("etiuda: the system refused the hotkey " + accel + (hotkeyBy === "desktop" ? ", since this desktop sets shortcuts itself" : ", which another program holds"));
    if (was && globalShortcut.register(was, pickToggle)) hotkeyHeld = was;
  } catch (e) { console.error("etiuda: the hotkey could not be registered - " + e.message); }
  return false;
}

/* Where the picker opens: below and a little left of the pointer, above it where the work area
   has no room below, and wholly inside that work area. Pure. */
const PICK_SIZE = { width: 600, height: 424 };
/* The reworder alone, on words that can be edited: no list to hold, so a smaller window, taller once a result stands. */
const REWORD_SIZE = { width: 600, height: 264 }, REWORD_TALL = 336;
function pickerPlace(pt, area, size) {
  const w = Math.min(size.width, area.width), h = Math.min(size.height, area.height);
  let x = pt.x - 40, y = pt.y + 18;
  if (y + h > area.y + area.height) y = pt.y - 18 - h;
  x = Math.min(Math.max(x, area.x), area.x + area.width - w);
  y = Math.min(Math.max(y, area.y), area.y + area.height - h);
  return { x: Math.round(x), y: Math.round(y), width: Math.round(w), height: Math.round(h) };
}
/* While the tour's step stands in the picker, the window is taller by its bubble and grows upwards, so the rows stay where
   they opened; held inside the work area. Pure. */
const PICK_TOUR_MAX = 400;
function pickerGrow(at, add, area) {
  const h = Math.min(at.height + add, area.height);
  return { x: at.x, y: Math.max(area.y, at.y + at.height - h), width: at.width, height: h };
}
/* WHERE A BUBBLE OF THE ROW GOES, and how far the window grows for it. `base` is the picker's bounds, `displays` the screen's
   [{workArea, scaleFactor}] in the same units as the bounds, and `g` the page's measures from the window's top, in those units: the row's top and
   bottom, the bubble's height, the gap between button and pointer and the margin kept at the bubble's far edge. The display is the one holding
   most of the window. Under the row whenever the window can grow down far enough inside that display's work area, and only else above it, the window grown up by what
   the room above the row lacks, never past the work area's top. Whole units, so the bounds restored are the bounds taken. Pure. */
function pickerBubblePlan(base, displays, g) {
  let best = null, most = -1;
  (Array.isArray(displays) ? displays : []).forEach(d => {
    const a = d && d.workArea;
    if (!a) return;
    const w = Math.min(base.x + base.width, a.x + a.width) - Math.max(base.x, a.x), h = Math.min(base.y + base.height, a.y + a.height) - Math.max(base.y, a.y);
    const got = w > 0 && h > 0 ? w * h : 0;
    if (got > most) { best = d; most = got; }
  });
  const area = best ? best.workArea : null;
  const down = Math.max(0, Math.ceil(g.rowBottom + g.gap + g.h + g.edge - base.height));
  if (!area || base.y + base.height + down <= area.y + area.height) { /* plant:bubble-plan-below plant:bubble-plan-above */
    return { side: "below", shift: 0, extra: down, bounds: { x: base.x, y: base.y, width: base.width, height: base.height + down } };
  }
  const want = Math.max(0, Math.ceil(g.h + g.gap + g.edge - g.rowTop)), up = Math.max(0, Math.min(want, base.y - area.y));
  return { side: "above", shift: up, extra: up, bounds: { x: base.x, y: base.y - up, width: base.width, height: base.height + up } };
}
/* On Windows the page's own copy puts CRLF on the clipboard (Chromium turns each line feed into
   the platform's pair as it writes), so the picker's copy does the same and the two paste alike. */
function pickClipText(text, platform) {
  const s = String(text == null ? "" : text);
  return platform === "win32" ? s.replace(/\r?\n/g, "\r\n") : s;
}

/* THE PICKER'S PAGE RUNS THIS, NOT THIS PROCESS: it is serialised whole into the document and
   hashed for its policy, so it may close over nothing in this file. Its words, its colours and its
   rows all arrive from the desk's own page through E_PICK. */
function pickPage() {
  const P = window.E_PICK, q = document.getElementById("q"), box = document.getElementById("rows");
  if (!P || !q || !box) return;
  const split = document.getElementById("sp");
  const who = document.getElementById("who"), count = document.getElementById("count"), keys = document.getElementById("keys"), langBtn = document.getElementById("lang");
  let rows = [], last = null, words = {}, chords = {}, at = 0, asked = 0, said = "", note = "", sent = null, closing = false;
  let suggest = [], sgAt = -1, picked = [];
  /* THE WORDS SELECTED on the screen stand in the box as given, and the box counts as at rest while they do: the strip of
     what the shell suggests for them shows, and the rows are the resting list. Typing over them
     makes the box a query like any other. A suggestion is still taken only by the agent. */
  const selNote = document.getElementById("sel");
  let chosen = "";
  /* WHAT WAS TYPED INTO THE BOX AND NOT PASTED, with the paraphrase made of it, held in this window's memory alone for the next
     opening with nothing new selected. `inBox`: the box holds it now; `over` is what stood selected while it was typed. */
  const DRAFT_MS = 10 * 60 * 1000;
  let draft = null, inBox = false, over = "";
  /* The window the shell named for this opening, and the desk's conversation and customer in hand. What was typed comes back only
     where all of them match, and with no window to go by only the typed words do: it may be another customer's. */
  let winAt = "", convAt = "", custAt = "";
  const sameHand = () => !!draft && !!convAt && draft.conv === convAt && draft.cust === custAt;
  const holdDraft = () => {
    if (q.value.trim()) { draft = { text: q.value, over: over, at: Date.now(), rw: null, win: winAt, conv: convAt, cust: custAt }; inBox = true; }
    else if (inBox) { draft = null; inBox = false; }
  };
  const draftDone = () => { if (inBox) { draft = null; inBox = false; } };
  /* Whether the selected words can be edited where they stand: true, false, or null. The window does not show it. */
  let mayEdit = null;
  /* YOUR OWN WORDS, offered by the shell (o.reword, the host it sends to) only while the organisation's model is set and on.
     Words that can be edited open the reworder alone ("only"), words that cannot open the replies alone, and where the helper
     cannot tell, or nothing was selected, it is the foot under the replies ("foot"). A press of an act is the one thing that
     sends; a later press, or Esc, drops an answer still on its way. */
  const rwFoot = document.getElementById("rw"), rwOnly = document.getElementById("rwo"), rwRes = document.getElementById("rwr");
  let reword = null, rwMode = "", rwAt = 0, rwN = 0, rwOn = null, rwWords = "", rwOut = "", rwSaid = "", rwLang = "", rwTo = "", rwBub = "", rwFrom = null, rwBubN = 0, rwAsked = false;
  const rwBubP = document.getElementById("rwp"), rwBubL = document.getElementById("rwl");
  const blank = () => !q.value.trim() || (!!chosen && q.value === chosen); /* plant:pick-selected-rest */
  /* THE KEYSTROKE FILTERS HERE, on the rows the open handed over. The order is the desk's
     search: the same terms, the same tiers, the same lift. An open without that index still
     asks the desk. */
  let bank = null, vocab = [], tally = null, cap = 50, restRows = [], restSaid = "";
  /* WHAT THE DESK HAS ALREADY CHANGED ALWAYS LANDS. `asked` counts every question, and a newer one drops an older list of rows;
     a name, a suggestion taken, a language or a conversation has changed the desk whatever is typed before its answer, so its
     facts land and the box's words are found again in them. `turns` counts the openings and the changes of conversation or
     language, and only a newer one of those drops such an answer. */
  let turns = 0;
  /* NO CHOICE IS TAKEN WHILE THE ROWS SHOWN ARE ONES THE DESK HAS LEFT: from a change of conversation or language, a suggestion
     taken or a copy until its answer, whatever it is. A press meanwhile is refused and not kept, since it would copy a row nobody
     has seen. `waiting` numbers the newest such request, so an older answer ends no newer wait; a name sent begins none. */
  let waiting = 0, waits = 0, copying = 0;
  const wait = (on, changing) => {
    waiting = on;
    box.setAttribute("aria-busy", on ? "true" : "false");
    if (who) who.readOnly = !!on && !!changing;
  };
  const waitFor = changing => { const mine = ++waits; wait(mine, changing); return () => { if (waiting === mine) wait(0); }; };
  const copyOut = () => !!waiting && waiting === copying;
  const FOLD = {
    "ą": "a", "ć": "c", "ę": "e", "ł": "l", "ń": "n", "ó": "o", "ś": "s", "ź": "z", "ż": "z",
    "Ą": "a", "Ć": "c", "Ę": "e", "Ł": "l", "Ń": "n", "Ó": "o", "Ś": "s", "Ź": "z", "Ż": "z",
    "à": "a", "á": "a", "â": "a", "ã": "a", "ä": "a", "å": "a", "è": "e", "é": "e", "ê": "e", "ë": "e",
    "ì": "i", "í": "i", "î": "i", "ï": "i", "ò": "o", "ô": "o", "õ": "o", "ö": "o", "ø": "o",
    "ù": "u", "ú": "u", "û": "u", "ü": "u", "ý": "y", "ÿ": "y", "ñ": "n", "ç": "c",
    "š": "s", "ž": "z", "č": "c", "ř": "r", "ů": "u", "ě": "e", "ť": "t", "ď": "d", "ň": "n",
    "ā": "a", "ē": "e", "ī": "i", "ō": "o", "ū": "u", "æ": "ae", "œ": "oe", "ß": "ss", "đ": "d", "þ": "th",
    "À": "a", "Á": "a", "Â": "a", "Ä": "a", "È": "e", "É": "e", "Ê": "e", "Ë": "e", "Í": "i", "Î": "i",
    "Ò": "o", "Ô": "o", "Ö": "o", "Ù": "u", "Ú": "u", "Ü": "u", "Ñ": "n", "Ç": "c", "Š": "s", "Ž": "z"
  };
  const FOLD_RE = new RegExp("[" + Object.keys(FOLD).join("") + "]", "g");
  const FIELDS = ["title", "keys", "meta", "body"];
  const WEIGHT = { title: 10, keys: 6, meta: 3, body: 1 }; /* plant:pick-weight */
  const Q_EXACT = 3, Q_PREFIX = 2, Q_LOOSE = 1;
  const SAME_FIELD = 1.5, ADJACENT = 8, TITLE_START = 4, PROX = 6;
  const PROX_FIELD = { title: 1, keys: 0.8, meta: 0.6, body: 0.5 };
  const WORD_PREFIX_MIN = 5, WORD_STEM_MIN = 4;
  const fold = s => {
    const t = String(s == null ? "" : s);
    for (let i = 0; i < t.length; i++) if (t.charCodeAt(i) > 127) return t.replace(FOLD_RE, ch => FOLD[ch] || ch);
    return t;
  };
  const sharedPrefixLen = (a, b) => {
    const n = Math.min(a.length, b.length);
    let i = 0;
    while (i < n && a.charCodeAt(i) === b.charCodeAt(i)) i++;
    return i;
  };
  const wordMatchesTerm = (word, term) => {
    if (!word || !term) return false;
    if (word.indexOf(term) === 0) return true;
    if (word.length >= WORD_STEM_MIN && term.indexOf(word) === 0) return true;
    if (term.length < WORD_PREFIX_MIN) return false;
    return sharedPrefixLen(word, term) >= WORD_PREFIX_MIN;
  };
  const editDistance1 = (a, b) => {
    if (a === b) return false;
    const la = a.length, lb = b.length;
    if (Math.abs(la - lb) > 1) return false;
    let i = 0;
    while (i < la && i < lb && a.charCodeAt(i) === b.charCodeAt(i)) i++;
    if (la === lb) {
      if (a.slice(i + 1) === b.slice(i + 1)) return true;
      return a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2);
    }
    return la > lb ? a.slice(i + 1) === b.slice(i) : b.slice(i + 1) === a.slice(i);
  };
  const reaches = term => {
    for (let i = 0; i < vocab.length; i++) {
      const w = vocab[i][0];
      if (w.indexOf(term) !== -1) return true;
      if (wordMatchesTerm(w, term)) return true;
    }
    return false;
  };
  const correctTerm = term => {
    if (term.length < 5 || reaches(term)) return "";
    let fix = "", bestN = 0;
    for (let i = 0; i < vocab.length; i++) {
      const w = vocab[i][0], n = vocab[i][1];
      if (w.length < 5 || !editDistance1(term, w)) continue;
      if (n > bestN) { bestN = n; fix = w; }
    }
    return fix;
  };
  const termsOf = q => {
    const raw = String(q == null ? "" : q).slice(0, 200);
    const t = fold(raw.trim().toLowerCase());
    if (!t) return [];
    return t.split(/\s+/).filter(Boolean).map(term => correctTerm(term) || term);
  };
  const cardMatches = (card, terms) => {
    if (!terms.length) return true;
    const hay = card.hay || "";
    if (terms.every(t => hay.indexOf(t) !== -1)) return true;
    const uniq = card.uniq || [];
    return terms.every(t => hay.indexOf(t) !== -1 || uniq.some(w => wordMatchesTerm(w, t)));
  };
  const termWordQuality = (word, term) => {
    if (word === term) return Q_EXACT;
    if (word.indexOf(term) === 0) return Q_PREFIX;
    if (word.length >= WORD_STEM_MIN && term.indexOf(word) === 0) return Q_PREFIX;
    if (term.length >= WORD_PREFIX_MIN && sharedPrefixLen(word, term) >= WORD_PREFIX_MIN) return Q_PREFIX;
    return wordMatchesTerm(word, term) ? Q_LOOSE : 0;
  };
  const termFieldQuality = (idx, field, term) => {
    const words = (idx.words && idx.words[field]) || [];
    let best = 0;
    for (let i = 0; i < words.length; i++) {
      const qv = termWordQuality(words[i], term);
      if (qv > best) { best = qv; if (best === Q_EXACT) break; }
    }
    const text = (idx.fields && idx.fields[field]) || "";
    if (!best && text.indexOf(term) !== -1) best = Q_LOOSE;
    return best;
  };
  const termPositions = (idx, field, term) => {
    const words = (idx.words && idx.words[field]) || [], out = [];
    for (let i = 0; i < words.length; i++) if (termWordQuality(words[i], term)) out.push(i);
    return out;
  };
  const minWindowSpan = lists => {
    for (let i = 0; i < lists.length; i++) if (!lists[i].length) return -1;
    const ptr = new Array(lists.length).fill(0);
    let best = Infinity;
    for (;;) {
      let lo = Infinity, hi = -Infinity, loIdx = 0;
      for (let i = 0; i < lists.length; i++) {
        const v = lists[i][ptr[i]];
        if (v < lo) { lo = v; loIdx = i; }
        if (v > hi) hi = v;
      }
      const span = hi - lo + 1;
      if (span < best) best = span;
      if (best === lists.length) break;
      ptr[loIdx]++;
      if (ptr[loIdx] >= lists[loIdx].length) break;
    }
    return best === Infinity ? -1 : best;
  };
  const proximityBonus = (idx, terms) => {
    if (!terms || terms.length < 2) return 0;
    let best = 0;
    for (let f = 0; f < FIELDS.length; f++) {
      const field = FIELDS[f];
      const span = minWindowSpan(terms.map(t => termPositions(idx, field, t)));
      if (span < 0) continue;
      const gap = Math.max(0, span - terms.length);
      const v = PROX * (PROX_FIELD[field] || 0.5) / (1 + gap);
      if (v > best) best = v;
    }
    return best;
  };
  const queryScore = (idx, terms) => {
    const fieldHasAll = { title: true, keys: true, meta: true, body: true };
    let score = 0, strong = true;
    for (let i = 0; i < terms.length; i++) {
      const term = terms[i];
      let best = 0, inStrong = false;
      for (let f = 0; f < FIELDS.length; f++) {
        const field = FIELDS[f];
        const qv = termFieldQuality(idx, field, term);
        if (!qv) { fieldHasAll[field] = false; continue; }
        const v = qv * WEIGHT[field];
        if (v > best) best = v;
        if (field !== "body") inStrong = true;
      }
      if (!inStrong) strong = false;
      score += best;
    }
    if (FIELDS.some(f => fieldHasAll[f])) score *= SAME_FIELD;
    score += proximityBonus(idx, terms);
    const title = (idx.fields && idx.fields.title) || "";
    if (terms.length > 1 && title.indexOf(terms.join(" ")) !== -1) score += ADJACENT;
    if (title.indexOf(terms[0]) === 0) score += TITLE_START;
    return { tier: strong ? 0 : 1, score: score };
  };
  const liftByUse = hits => {
    let from = 0;
    while (from < hits.length) {
      const g = hits[from];
      let end = from + 1;
      while (end < hits.length && hits[end].band === g.band && hits[end].tier === g.tier) end++;
      const run = hits.slice(from, end).map((m, i) => ({ m: m, i: i, k: i - (m.lift | 0) }));
      if (run.some(o => o.k !== o.i)) {
        run.sort((a, b) => a.k - b.k || a.i - b.i);
        run.forEach((o, i) => { hits[from + i] = o.m; });
      }
      from = end;
    }
  };
  const pickCountText = (shown, total) => {
    if (!total || !tally) return "";
    const n = String(total);
    return shown < total ? String(tally.shown).split("{SHOWN}").join(String(shown)).split("{N}").join(n) : String(tally.all).split("{N}").join(n);
  };
  const pickQueryRows = q => {
    const terms = termsOf(q);
    if (!terms.length) return { rows: restRows.slice(), count: restSaid };
    const hits = [];
    for (let i = 0; i < bank.length; i++) {
      const card = bank[i];
      if (!cardMatches(card, terms)) continue;
      const sc = queryScore(card, terms);
      const mul = card.favMul == null ? 1 : card.favMul;
      let score = sc.score + (card.aff || 0);
      score *= mul;
      hits.push({ band: card.band | 0, tier: sc.tier, score: score, ord: card.ord | 0, lift: card.lift | 0, rows: card.rows || [] });
    }
    hits.sort((a, b) => a.band - b.band || a.tier - b.tier || b.score - a.score || a.ord - b.ord);
    liftByUse(hits);
    const out = [];
    let total = 0;
    const limit = cap > 0 ? cap : 50;
    for (let i = 0; i < hits.length; i++) {
      const rs = hits[i].rows;
      total += rs.length;
      for (let vi = 0; vi < rs.length && out.length < limit; vi++) out.push(rs[vi]);
    }
    return { rows: out, count: pickCountText(out.length, total) };
  };
  function takeIndex(o, full) {
    if (!o) return;
    if (Array.isArray(o.bank)) {
      bank = o.bank;
      vocab = Array.isArray(o.vocab) ? o.vocab : [];
      tally = o.tally || null;
      cap = (o.cap | 0) > 0 ? (o.cap | 0) : 50;
    } else if (full) {
      bank = null; vocab = []; tally = null;
    }
    if (Array.isArray(o.rest)) { restRows = o.rest; restSaid = o.restCount || ""; }
  }
  const esc = s => String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  /* A reply's words, its empty places marked as the desk marks them (the sentinel pair pick.js sends). */
  const replyWords = x => esc(x).split("\u0003").join('<span class="miss">').split("\u0004").join("</span>");
  const ICON_AGAIN = '<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true" fill="none" stroke="currentColor"'
    + ' stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M13 8a5 5 0 1 1-1.6-3.7"/><path d="M13 2.5v3h-3"/></svg>';
  const ICON_STAMP = '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" focusable="false" fill="none" stroke="currentColor"'
    + ' stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M10.2 12.5l.6-4.2a2.6 2.6 0 1 1 3.4 0l.6 4.2"/>'
    + '<path d="M5 17v-2.5a2 2 0 0 1 2-2h11a2 2 0 0 1 2 2V17z" fill="currentColor"/><path d="M6 20.5h13"/></svg>';
  const ICON_SPARK = '<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true" fill="currentColor"><path d="M8 1.5l1.4 3.9 3.9 1.4-3.9 1.4L8 12.1 6.6 8.2 2.7 6.8l3.9-1.4zM12.8 10.6l.6 1.6 1.6.6-1.6.6-.6 1.6-.6-1.6-1.6-.6 1.6-.6z"/></svg>';
  const favMark = () => '<svg class="fv" ' + (words.fav ? 'role="img" aria-label="' + esc(words.fav) + '"' : 'aria-hidden="true"')
    + ' viewBox="0 0 20 20" width="13" height="13" focusable="false" fill="currentColor">'
    + '<path d="M10 3.3l2.1 4.2 4.7.7-3.4 3.3.8 4.6L10 13.9l-4.2 2.2.8-4.6L3.2 8.2l4.7-.7z"/></svg>';
  const stamp = () => '<span class="st" title="' + esc(words.stamp) + '">' + ICON_STAMP + '</span>';
  /* THE TOUR'S STEP FOR THIS WINDOW, while the desk's tour stands on it: the family's bubble above the search box, its
     pointer on the box's centre, and the room it takes, which the shell adds above the rows. Its words are the desk's;
     only <b> and <kbd> pass as markup. */
  const paintTour = tour => {
    const old = document.getElementById("tour");
    if (old && old.remove) old.remove();
    if (document.body) document.body.style.paddingTop = "";
    if (!tour || !tour.title || !document.createElement || !document.body) return 0;
    const mark = s => esc(s).replace(/&lt;(\/?)(b|kbd)&gt;/g, "<$1$2>");
    const c = document.createElement("div");
    c.id = "tour";
    c.className = "tour-card bub";
    c.setAttribute("data-side", "above");
    c.setAttribute("role", "dialog");
    c.innerHTML = '<div class="tour-head"><h3>' + esc(tour.title) + '</h3><span class="tour-count" aria-hidden="true">' + esc(tour.count)
      + '</span><span class="tour-said">' + esc(tour.said) + '</span></div><p>' + mark(tour.body) + '</p><div class="tour-actions">'
      + '<button type="button" class="tour-skip" data-go="skip">' + esc(tour.skip) + '</button>'
      + '<button type="button" data-go="back">' + esc(tour.back) + '</button>'
      + '<button type="button" class="primary" data-go="next">' + esc(tour.next) + '</button></div><i class="bub-tip" aria-hidden="true"></i>';
    c.addEventListener("mousedown", ev => ev.preventDefault());
    c.addEventListener("click", ev => {
      const b = ev.target && ev.target.closest && ev.target.closest("button[data-go]");
      if (b && typeof P.tour === "function") P.tour(b.getAttribute("data-go"));
    });
    document.body.appendChild(c);
    const GAP = 10, EDGE = 12, h = c.offsetHeight, add = EDGE + h + GAP;
    document.body.style.paddingTop = (8 + add) + "px";
    const r = q.getBoundingClientRect(), w = c.offsetWidth, cx = r.left + r.width / 2;
    const left = Math.max(EDGE, Math.min(cx - w / 2, window.innerWidth - w - EDGE));
    c.style.left = left + "px";
    c.style.top = (r.top - GAP - h) + "px";
    const tip = c.querySelector(".bub-tip");
    if (tip) tip.style.left = (Math.max(22, Math.min(cx - left, w - 22)) - 6) + "px";
    return add;
  };
  /* The replies of the first suggestion, shown as the rows while the selected words stand as given: asked of the desk, which
     answers them and takes nothing. rowsOf names the suggestion they belong to. */
  let rowsOf = "", rowsAsk = 0, took = false;
  const list = () => (blank() && last && !rowsOf)
    ? [Object.assign({ again: true }, last)].concat(rows.filter(r => r.id !== last.id || r.vi !== last.vi)) : rows;
  /* THE MARK STAYS ON ITS REPLY when the list is drawn again under it: `held` is the row it was on. Where that reply has gone it is on none (-1),
     and Enter takes nothing until the person chooses. */
  const stay = held => {
    if (held) at = list().findIndex(r => r.id === held.id && r.vi === held.vi);
    else if (at >= 0) at = 0;
  };
  /* `again`: the suggestion whose replies stand is asked once more, and they stand until its answer; with none, the resting list. */
  function lookRows(again) {
    const first = !!chosen && q.value === chosen && suggest.length > 0 ? suggest[0].id : "";
    if (took || !first || typeof P.rowsOf !== "function") { if (!took && !first) rowsOf = ""; return; }
    if (first === rowsOf && !again) return;
    const mine = ++rowsAsk; /* plant:pick-rows-take */
    Promise.resolve(P.rowsOf(first)).then(text => {
      if (mine !== rowsAsk || !chosen || q.value !== chosen || !suggest.length || suggest[0].id !== first) return;
      let o = {};
      try { o = JSON.parse(text) || {}; } catch (e) { o = {}; }
      const held = list()[at];
      if (!Array.isArray(o.rows) || !o.rows.length) {
        if (again) { rowsOf = ""; findAgain(); stay(held); paint(false); }
        return;
      }
      /* Each row names the suggestion it was drawn under, so its copy is filled as it was seen. */
      rows = o.rows.map(r => Object.assign({}, r, { of: first }));
      said = o.count || "";
      rowsOf = first;
      if (again) stay(held); else { at = 0; box.scrollTop = 0; }
      paint(false);
    });
  }
  /* A CARD OF SEVERAL REPLIES IS ONE GROUP: its title once, over its replies, each named by its tag. The first nine
     rows after the reply copied last carry Ctrl and their digit, and that one Ctrl+0. */
  const same = (a, b) => !!a && !!b && !a.again && !b.again && a.id === b.id;
  /* A NAME TYPED AND NOT YET SENT reaches the desk before anything the desk fills by it: a press on a row or a suggestion
     leaves the focus in the field, so no blur has sent it. The desk answers in the order it is asked, so nothing waits here.
     `again`: sent whatever it is, for the rows its answer brings. */
  function sendName(again) {
    if (!who || closing || typeof P.who !== "function" || (again !== true && (who.hidden || who.value === sent))) return;
    sent = who.value;
    const name = sent, was = q.value, mine = ++asked, turn = turns;
    /* A customer named while the words stand in the box is the one they were typed for. */
    if (inBox && sameHand() && !draft.cust) draft.cust = name;
    custAt = name;
    P.who(name, was).then(text => {
      if (turn !== turns) return;
      let o = {};
      try { o = JSON.parse(text) || {}; } catch (e) { o = {}; }
      const found = Array.isArray(o.rows) ? o.rows : [], held = list()[at];
      takeIndex(o, false);
      if (!Array.isArray(o.rest) && !String(was || "").trim()) { restRows = found.slice(); restSaid = o.count || ""; }
      if ("last" in o) last = o.last || null;
      paintLang(o);
      heldName(o.name, name);
      if (mine !== asked) {
        /* With the selected words still standing, a suggestion was taken since, and its own answer brings the rows. */
        if (!chosen) { findAgain(); stay(held); paint(false); }
        return;
      }
      if (rowsOf && blank() && suggest.length && suggest[0].id === rowsOf) { lookRows(true); return; }
      /* Selected words in the box are no search: behind them stands the resting list. */
      const atRest = blank() && Array.isArray(o.rest);
      rows = atRest ? restRows.slice() : found;
      said = atRest ? restSaid : o.count || "";
      rowsOf = ""; rowsAsk++;
      stay(held);
      paint(false);
      lookRows();
    });
  }
  /* The rows for what the box holds now, from the index in hand; with none, the desk's own answer to the box is on its way. */
  function findAgain() {
    if (!bank) return;
    const found = blank() ? { rows: restRows.slice(), count: restSaid } : pickQueryRows(q.value);
    rows = found.rows;
    said = found.count;
  }
  /* The name the desk answered with, `was` being the one it had been sent by then: one sent or typed since stays in the field. */
  const heldName = (name, was) => {
    if (!who || name == null || sent !== was) return;
    const typed = who.value !== sent;
    sent = String(name);
    if (!typed) who.value = sent;
  };
  function takeSuggest(id, multi) {
    if (waiting || typeof P.takeSuggest !== "function") return;
    sendName();
    const done = waitFor();
    const mine = ++asked, name = sent, turn = turns;
    rowsAsk++;
    Promise.resolve(P.takeSuggest(id, !!multi)).then(text => {
      done();
      if (turn !== turns) return;
      let o = {};
      try { o = JSON.parse(text) || {}; } catch (e) { o = {}; }
      if (!Array.isArray(o.rows)) return;
      took = true; rowsOf = ""; rowsAsk++;
      takeIndex(o, false);
      if (!Array.isArray(o.rest)) { restRows = o.rows.slice(); restSaid = o.count || ""; }
      if (mine === asked) { rows = o.rows; said = o.count || ""; }
      else findAgain();
      if ("last" in o) last = o.last || null;
      if (Array.isArray(o.picked)) picked = o.picked;
      sgAt = -1;
      at = 0;
      box.scrollTop = 0;
      paintLang(o);
      if (who && o.who != null) who.hidden = !o.who;
      heldName(o.name, name);
      paint(false);
    }, done);
  }
  const rwSay = line => String(line || "").split("{ADDRESS}").join(reword ? reword.host : "");
  /* THE ROW OF THREE: Fix spelling acts at once; Paraphrase and Translate each open a bubble of choices from their button. */
  const rwMain = () => [["spelling", words.rwSpelling], ["paraphrase", words.rwParaphrase], ["translate", words.rwTranslate]].filter(a => a[1]);
  const rwTones = () => [["shorter", words.rwShorter], ["friendlier", words.rwFriendlier],
    ["natural", words.rwNatural], /* plant:pick-natural */
    ["compassionate", words.rwCompassionate], ["formal", words.rwFormal]].filter(a => a[1]);
  /* Every language the catalog declares, the conversation's own first. */
  const rwLangList = () => {
    const l = (Array.isArray(words.rwLangs) ? words.rwLangs : []).filter(c => typeof c === "string" && c);
    return l.indexOf(rwLang) > 0 ? [rwLang].concat(l.filter(c => c !== rwLang)) : l; /* plant:pick-lang-first */
  };
  /* A language's name in the interface language, its first letter capitalised, the code in capitals where the browser has no name
     for it (the desk page's langName in ui-lang.js does the same). */
  const rwName = code => {
    const ui = words.lang || "en";
    let n = "";
    try { n = new Intl.DisplayNames([ui], { type: "language", fallback: "none" }).of(code) || ""; } catch (e) { n = ""; }
    return n ? n.charAt(0).toLocaleUpperCase(ui) + n.slice(1) : String(code).toUpperCase(); /* plant:pick-lang-code */
  };
  /* The button of the row an act belongs to: the person's own words are a paraphrase. */
  const rwGroupOf = act => (act === "spelling" ? "spelling" : act === "translate" ? "translate" : act ? "paraphrase" : "");
  const rwLabelOf = act => {
    if (act === "spelling") return words.rwSpelling || "";
    if (act === "translate") return rwTo ? rwName(rwTo) : "";
    const tone = rwTones().filter(a => a[0] === act)[0];
    return tone ? tone[1] : "";
  };
  /* The words an act sends: the selection where the reworder stands alone, else what the box holds at the press. */
  const rwText = () => (rwMode === "only" ? chosen : String(q.value || ""));
  function rwPress(i) {
    const a = rwMain()[i];
    if (!a || !reword || typeof P.reword !== "function" || !rwText().trim()) return;
    rwAt = i;
    if (a[0] === "spelling") rwSend("spelling", "", ""); else rwOpen(a[0]);
  }
  /* One request: an act's, or for "own" the person's words of how; the shell refuses any other act. */
  function rwSend(act, how, to) {
    const text = rwText();
    if (!reword || typeof P.reword !== "function" || !text.trim()) return;
    const mine = ++rwN;
    if (draft) draft.rw = null; /* the shell keeps the last result alone */
    rwShut("from");
    if (act === "own") rwAt = 1;
    rwOn = act; rwTo = to || ""; rwWords = text; rwOut = ""; rwSaid = rwSay(words.rwWait);
    paintRw();
    Promise.resolve(P.reword(act === "own" ? { act: act, words: text, how: how, to: "" } : { act: act, words: text, to: to })).then(r => {
      if (mine !== rwN) return;
      if (r && r.ok === true && typeof r.text === "string" && r.text) {
        rwOut = r.text; rwSaid = rwSay(words.rwAfter);
        if (inBox && sameHand() && draft.text === rwWords) { draft.at = Date.now(); draft.rw = { on: rwOn, to: rwTo, out: rwOut, said: rwSaid }; }
        if (rwMode === "only" && typeof P.grow === "function") P.grow();
      } else {
        rwOn = null; rwOut = "";
        const why = r && r.why;
        rwSaid = rwSay(why === "late" ? words.rwLate : why === "busy" ? words.rwBusy : why === "paused" ? words.rwPaused : why === "toolong" ? words.rwTooLong
          : why === "switch" ? words.rwSwitch : why === "model" ? words.rwModel : why === "unavailable" || why === "refused" || why === "off" ? words.rwUnavail : words.rwNone);
      }
      paintRw();
    }, () => { if (mine === rwN) { rwOn = null; rwSaid = rwSay(words.rwNone); paintRw(); } });
  }
  /* Back to the replies, nothing changed: the result and any answer on its way are let go. */
  function rwBack() {
    if (inBox && draft) draft.rw = null;
    rwN++; rwShut(); rwOn = null; rwOut = ""; rwSaid = ""; rwWords = "";
    paintRw();
    paint(false);
  }
  function rwPut() {
    if (!rwOut || typeof P.put !== "function") return;
    rwN++;
    /* A put the clipboard would not take is said in the foot, the result still standing. */
    Promise.resolve(P.put(rwOut)).then(a => {
      if (a === true || a === "copied") draftDone();
      else if (a && typeof a.say === "string") { note = a.say; paint(); }
    });
  }
  /* Whether the result's place stands where the replies stood: from a press until Esc, a new opening or typing. */
  const rwShowing = () => rwMode === "only" || (rwMode === "foot" && (rwOn !== null || !!rwSaid));
  function rwActsInto(host) {
    const row = host && host.querySelector ? host.querySelector(".rw-acts") : null;
    if (!row) return;
    const acts = rwMain(), keyed = rwMode === "only", group = rwGroupOf(rwOn);
    const held = row.contains && row.contains(document.activeElement) ? document.activeElement.getAttribute("data-kind") : "";
    row.innerHTML = acts.map((a, i) => {
      const pop = a[0] !== "spelling";
      return '<button type="button" data-act="' + i + '" data-kind="' + a[0] + '"' + ((keyed ? i === rwAt : a[0] === group) || rwBub === a[0] ? ' class="on"' : '')
        + (pop ? ' aria-haspopup="true" aria-expanded="' + (rwBub === a[0] ? "true" : "false") + '"' : '')
        + ' aria-pressed="' + (a[0] === group ? "true" : "false") + '">' + (keyed ? '<kbd>Ctrl+' + (i + 1) + '</kbd>' : '') + esc(a[1]) + '</button>';
    }).join("");
    if (held) { const again = row.querySelector('button[data-kind="' + held + '"]'); if (again) again.focus(); }
  }
  const rwHow = rwBubP && rwBubP.querySelector ? rwBubP.querySelector(".rw-how") : null;
  const rwHows = () => (rwHow ? [rwHow] : []);
  const rwOpener = kind => {
    const host = rwMode === "only" ? rwOnly : rwFoot;
    return host && host.querySelector ? host.querySelector('.rw-acts button[data-kind="' + kind + '"]') : null;
  };
  /* THE BUBBLE of Paraphrase or Translate, the family's blue bubble from its button, its pointer on the button's centre. The shell grows
     the window for it (P.bubble) and says on which side: under the row, or above it where the screen has no room below. Without that
     answer it stands under the button where the window has room, above it where it has not. Opening focuses its first choice; it
     closes on a choice, on Esc (focus back on the button) and on anything that takes the focus elsewhere. */
  function rwPlace(el, opener, plan) {
    const GAP = 9, EDGE = 8, r = opener.getBoundingClientRect(), w = el.offsetWidth, h = el.offsetHeight, cx = r.left + r.width / 2;
    const left = Math.max(EDGE, Math.min(cx - w / 2, document.documentElement.clientWidth - w - EDGE));
    const above = plan ? plan.side === "above" : r.bottom + GAP + h + EDGE > window.innerHeight && r.top - GAP - h >= EDGE;
    el.setAttribute("data-side", above ? "above" : "below");
    el.style.left = left + "px";
    el.style.top = (above ? r.top - GAP - h : r.bottom + GAP) + "px";
    const tip = el.querySelector(".bub-tip");
    if (tip) tip.style.left = (Math.max(18, Math.min(cx - left, w - 18)) - 6) + "px";
  }
  function rwOpen(kind) {
    const el = kind === "paraphrase" ? rwBubP : rwBubL;
    if (!el || !reword || !rwMode || !rwOpener(kind)) return;
    if (rwBub === kind) { rwShut("opener"); return; }
    if (!rwBub) {
      const ae = document.activeElement, k = ae && ae.getAttribute ? ae.getAttribute("data-kind") : "";
      rwFrom = k ? { kind: k } : { el: ae };
    } else rwShut();
    const list = kind === "paraphrase" ? rwTones().map(a => [a[0], a[1], ""]) : rwLangList().map(c => ["translate", rwName(c), c]);
    const g = el.querySelector(".rw-g");
    g.className = "rw-g" + (list.length < 2 ? " one" : "");
    g.innerHTML = list.map(a => '<button type="button" data-act="' + esc(a[0]) + '" data-to="' + esc(a[2]) + '">' + esc(a[1]) + '</button>').join("");
    rwBub = kind;
    document.documentElement.classList.add("rwb"); /* plant:pick-hints-hidden */
    el.setAttribute("aria-label", (kind === "paraphrase" ? words.rwParaphrase : words.rwTranslate) || "");
    el.style.visibility = "hidden";
    el.hidden = false;
    paintRw();
    const mine = ++rwBubN, first = g.querySelector("button"), opener = rwOpener(kind);
    const stand = plan => {
      if (mine !== rwBubN || rwBub !== kind) return;
      rwPlace(el, rwOpener(kind), plan);
      el.style.visibility = "";
      if (first) first.focus();
    };
    if (typeof P.bubble !== "function") { stand(null); return; }
    const base = window.innerHeight, row = opener.parentNode.getBoundingClientRect();
    rwAsked = true;
    Promise.resolve(P.bubble({ op: "open", rowTop: row.top, rowBottom: row.bottom, h: el.offsetHeight })).then(plan => {
      if (mine !== rwBubN || rwBub !== kind) return;
      if (!plan || !(plan.extra || plan.shift)) { stand(plan && plan.side ? plan : null); return; }
      document.body.style.height = base + "px";
      document.body.style.marginTop = (plan.shift || 0) + "px";
      document.documentElement.classList.add("grown");
      const grown = () => window.innerHeight >= base + plan.extra - 1;
      if (grown()) { stand(plan); return; }
      const onSize = () => { if (grown()) done(); };
      const done = () => { window.removeEventListener("resize", onSize); clearTimeout(late); stand(plan); };
      const late = setTimeout(done, 150);
      window.addEventListener("resize", onSize);
    }, () => stand(null));
  }
  /* The window back to the size it had: the page's own pin on the content goes, and the shell restores its bounds. */
  function rwUngrow() {
    rwBubN++;
    if (document.body) { document.body.style.height = ""; document.body.style.marginTop = ""; }
    document.documentElement.classList.remove("grown", "rwb");
    if (rwAsked && typeof P.bubble === "function") { rwAsked = false; P.bubble({ op: "close" }); } /* plant:pick-bubble-close */
  }
  /* Closes the bubble; `to` says where the focus goes: "opener" its button, "from" where it stood before the bubble opened. */
  function rwShut(to) {
    if (!rwBub) return;
    const kind = rwBub, el = kind === "paraphrase" ? rwBubP : rwBubL;
    rwBub = "";
    if (el) { el.hidden = true; el.style.visibility = ""; }
    rwUngrow();
    paintRw();
    const back = to === "opener" ? { kind: kind } : to === "from" ? rwFrom : null;
    if (!back) return;
    const target = back.kind ? rwOpener(back.kind) : back.el;
    if (target && target.focus && (target.isConnected !== false)) target.focus();
  }
  let rwHowSent = "";
  function paintRw() {
    const on = !!reword && !!rwMode, showing = on && rwShowing();
    const top = document.getElementById("top"), sg = document.getElementById("sg");
    if (rwBub && !on) { rwBub = ""; [rwBubP, rwBubL].forEach(b => { if (b) b.hidden = true; }); rwUngrow(); }
    if (rwFoot) rwFoot.hidden = !on || rwMode !== "foot";
    if (rwOnly) rwOnly.hidden = !on || rwMode !== "only";
    if (top) top.hidden = rwMode === "only";
    box.hidden = showing;
    if (split) split.hidden = showing;
    if (sg) sg.hidden = showing;
    if (count) count.hidden = showing;
    if (selNote && rwMode === "only") selNote.hidden = true;
    rwHows().forEach(f => { f.hidden = !words.rwHow; f.placeholder = words.rwHow || ""; f.setAttribute("aria-label", words.rwHow || ""); });
    const line = (host, text) => { const el = host && host.querySelector ? host.querySelector(".rw-line") : null; if (el) { el.textContent = text; el.hidden = !text; } };
    const set = (host, sel, text) => { const el = host && host.querySelector ? host.querySelector(sel) : null; if (el) { el.textContent = text; el.hidden = !text; } };
    if (on && rwMode === "foot") {
      set(rwFoot, ".rw-h", words.rwHead || "");
      rwActsInto(rwFoot);
    }
    if (on && rwMode === "only") {
      set(rwOnly, ".rw-lab", words.rwYou || "");
      set(rwOnly, ".rw-words", chosen);
      rwActsInto(rwOnly);
    }
    if (rwRes) {
      const label = rwLabelOf(rwOn);
      rwRes.hidden = !showing || (rwMode === "only" && rwOn === null && !rwSaid);
      set(rwRes, ".rw-lab", rwMode === "foot" ? (words.rwYou || "") : "");
      set(rwRes, ".rw-words", rwMode === "foot" ? (rwWords || rwText()) : "");
      set(rwRes, ".rw-act", rwMode === "foot" ? label : "");
      set(rwRes, ".rw-out", rwOut);
      line(rwRes, rwSaid);
      const out = rwRes.querySelector ? rwRes.querySelector(".rw-out") : null;
      if (out) out.classList.toggle("wait", !rwOut && rwOn !== null);
    }
    legend();
  }
  /* Drawn only while suggestions are on and the query is empty, so an opening with nothing selected adds no element. */
  function paintStrip() {
    const on = suggest.length > 0 && blank();
    const host = document.getElementById ? document.getElementById("sg") : null;
    if (!on) {
      if (host && host.remove) host.remove();
      return;
    }
    let el = host;
    if (!el) {
      if (!document.createElement || !box.parentNode) return;
      el = document.createElement("div");
      el.id = "sg";
      el.setAttribute("role", "group");
      if (words.suggestTip) { el.setAttribute("aria-label", words.suggestTip); el.title = words.suggestTip; }
      const lab = document.createElement("div"), spark = document.createElement("span"), head = document.createElement("span"), keysNote = document.createElement("div");
      lab.className = "sg-lab";
      spark.className = "sg-ic";
      spark.innerHTML = ICON_SPARK;
      lab.appendChild(spark);
      lab.appendChild(head);
      el.appendChild(lab);
      keysNote.className = "sg-hint";
      el.appendChild(keysNote);
      el.addEventListener("mousedown", ev => {
        const b = ev.target && ev.target.closest && ev.target.closest("button");
        if (b) ev.preventDefault();
      });
      el.addEventListener("click", ev => {
        const b = ev.target && ev.target.closest && ev.target.closest("button");
        const id = b && b.getAttribute ? b.getAttribute("data-id") : "";
        if (id) takeSuggest(id, !!(ev.ctrlKey || ev.metaKey));
      });
      box.parentNode.insertBefore(el, box);
    }
    const lab = el.children && el.children[0], note = el.children && el.children[1];
    if (lab && lab.children && lab.children[1]) lab.children[1].textContent = words.suggest || "";
    if (note) { note.textContent = words.suggestKeys || ""; note.hidden = !words.suggestKeys; }
    const old = el.querySelectorAll ? [...el.querySelectorAll("button")] : [];
    old.forEach(b => { if (b.remove) b.remove(); });
    suggest.forEach((s, i) => {
      const b = document.createElement("button");
      b.type = "button";
      b.id = "s" + i;
      const isPicked = picked.indexOf(String(s.id)) > -1;
      const cls = [];
      if (i === sgAt) cls.push("on");
      if (isPicked) cls.push("picked");
      b.className = cls.join(" ");
      b.textContent = s.name || "";
      b.setAttribute("data-id", String(s.id));
      if (i < 5) b.setAttribute("aria-keyshortcuts", "Alt+" + (i + 1));
      b.title = s.name || "";
      b.setAttribute("aria-selected", i === sgAt ? "true" : "false");
      b.setAttribute("aria-pressed", isPicked ? "true" : "false");
      el.appendChild(b);
    });
  }
  const cutMarks = () => box.querySelectorAll(".t,.x").forEach(el => el.classList.toggle("cut", el.scrollWidth > el.clientWidth + 1));
  /* THE DIGITS OF THE NUMBERED ROWS ARE DRAWN WHILE CTRL IS HELD, over the row's left edge and out of its flow, so no reply moves. The
     window's losing focus and a new opening clear it: a Ctrl released while the window was away is never heard. */
  let ctrlOn = false;
  const holdCtrl = on => {
    if (on === ctrlOn) return;
    ctrlOn = on;
    document.documentElement.classList.toggle("ctrl", on);
  };
  if (typeof document.addEventListener === "function") {
    const sync = e => holdCtrl(!!(e && e.ctrlKey)); /* plant:pick-ctrl-hold */
    document.addEventListener("keydown", sync, true);
    document.addEventListener("keyup", sync, true);
  }
  if (typeof window.addEventListener === "function") window.addEventListener("blur", () => holdCtrl(false));
  const paint = keyed => {
    const all = list();
    if (at >= all.length) at = all.length ? all.length - 1 : 0;
    let n = 0;
    const html = all.map((r, i) => {
      const grouped = same(all[i - 1], r) || same(r, all[i + 1]);
      const head = grouped && !same(all[i - 1], r)
        ? '<li class="grp" role="presentation"><span class="t">' + (r.fav ? favMark() : '') + esc(r.t) + '</span>' + (r.commits ? stamp() : '') + '</li>' : '';
      const key = r.again ? "0" : (++n <= 9 ? String(n) : "");
      const replyOn = sgAt < 0 && i === at;
      const cls = (grouped ? ["in"] : []).concat(replyOn ? ["on"] : []);
      return head + '<li role="option" id="r' + i + '" data-i="' + i + '"' + (cls.length ? ' class="' + cls.join(" ") + '"' : '')
        + (replyOn ? ' aria-selected="true"' : ' aria-selected="false"')
        + (r.again ? ' title="' + esc(words.again) + '"' : '') + '>'
        + '<span class="n">' + (key ? '<kbd>' + key + '</kbd>' : '') + '</span>'
        + (grouped ? (r.tag ? '<span class="g">' + esc(r.tag) + '</span>' : '') + '<span class="x">' + replyWords(r.x) + '</span>'
          : '<span class="t">' + (r.fav ? favMark() : '') + (r.again ? ICON_AGAIN : '') + esc(r.t) + '</span>' + (r.commits ? stamp() : '')
            + '<span class="x">' + replyWords(r.x) + '</span>' + (r.tag ? '<span class="g">' + esc(r.tag) + '</span>' : ''))
        + '</li>';
    }).join("");
    const keep = box.scrollTop;
    box.innerHTML = all.length ? html
      : '<li class="none" role="presentation">' + esc(q.value.trim() ? words.none : words.empty) + '</li>';
    box.scrollTop = keep;
    q.setAttribute("aria-activedescendant", sgAt >= 0 ? "s" + sgAt : (all.length && at >= 0 ? "r" + at : ""));
    paintStrip();
    cutMarks();
    /* The count gives way where the foot is short, fading at its right and gone under 40 px; the key hints always stand whole. */
    if (count) {
      count.textContent = note || (all.length ? said : "");
      if (keys && keys.style) keys.style.display = note ? "none" : ""; /* the sentence takes the foot whole */
      const clipped = count.scrollWidth > count.clientWidth + 1;
      if (count.classList) count.classList.toggle("cut", clipped);
      if (count.style) count.style.visibility = clipped && count.clientWidth < 40 ? "hidden" : ""; /* plant:pick-count-gone */
    }
    /* A key that moved the mark brings it into view, and its group's title with it at the top; the pointer's mark
       scrolls nothing. */
    const on = keyed && box.querySelector ? box.querySelector("li.on") : null;
    if (on && on.scrollIntoView) {
      on.scrollIntoView({ block: "nearest" });
      const above = on.previousElementSibling;
      if (above && above.classList.contains("grp") && above.getBoundingClientRect().top < box.getBoundingClientRect().top)
        above.scrollIntoView({ block: "nearest" });
    }
  };
  const take = (r, other) => {
    if (!r || waiting) return;
    note = "";
    const what = r.again ? { last: true } : r.of ? { id: r.id, vi: r.vi, of: r.of } : { id: r.id, vi: r.vi };
    if (r.mark) what.mark = r.mark; /* what the row showed, for the desk to copy that or nothing */
    sendName();
    /* The shell may wait before it asks the desk for the text, so until the answer the conversation, its name and the language stay as they are. */
    const done = waitFor(true);
    copying = waiting;
    /* A copy the desk will not make says why in the foot's count line, which the next opening or keystroke in the box takes back. */
    Promise.resolve(P.copy(JSON.stringify(other ? Object.assign(what, { other: 1 }) : what))).then(a => {
      done();
      if (a === true) draftDone();
      if (a && typeof a.say === "string") { note = a.say; paint(); if (a.changed) sendName(true); }
    }, done);
  };
  /* The keys as they work, under the list: each line holds {KEY} where its key is drawn. */
  const legend = () => {
    if (!keys) return;
    /* While a reword stands, Enter and Esc say what they do there; "Enter" in the line is drawn as its key. */
    const kbdEnter = line => esc(line).replace("Enter", '<kbd>Enter</kbd>');
    if (reword && rwMode && rwShowing()) {
      const act = rwMain()[rwAt];
      const enter = rwOut ? kbdEnter(words.rwEnter || "") : rwMode === "only" && act ? '<kbd>Enter</kbd>' + esc(act[1]) : "";
      const esc2 = rwMode === "only" ? esc(words.keyClose || "").split("{KEY}").join('<kbd>Esc</kbd>') : '<kbd>Esc</kbd>' + esc(words.rwBack || "");
      keys.innerHTML = [enter, esc2].filter(Boolean).map(h => '<span>' + h + '</span>').join("");
      return;
    }
    keys.innerHTML = [["Enter", words.keyCopy], ["Shift+Enter", words.keyOther], ["Ctrl", words.keyNumbers]] /* plant:pick-keys-ctrl */
      .filter(k => k[1]).map(k => '<span>' + esc(k[1]).split("{KEY}:").join('<kbd class="c">' + k[0] + '</kbd>:').split("{KEY}").join('<kbd>' + k[0] + '</kbd>') + '</span>').join(""); /* plant:pick-foot-colon */
  };
  /* The digit a press names, by its code; by its key only where the code is empty, as for a key sent with no scan code. */
  const digitOf = e => {
    const m = /^(Digit|Numpad)([0-9])$/.exec(e.code || "");
    if (m) return m[2];
    return !e.code && /^[0-9]$/.test(e.key || "") ? e.key : "";
  };
  const matchChord = (e, c) => {
    if (!c || (!c.code && !c.key)) return false;
    if (!!e.ctrlKey !== !!c.ctrl) return false;
    if (!!e.altKey !== !!c.alt) return false;
    if (!!e.shiftKey !== !!c.shift) return false;
    if (!!e.metaKey !== !!c.meta) return false;
    if (c.code && e.code && !(/^Numpad/.test(e.code) && !/^Numpad/.test(c.code))) return e.code === c.code;
    const k = String(e.key || "");
    const ek = k.length === 1 ? k.toLowerCase() : k;
    return ek === c.key || k === c.key;
  };
  const matchTab = e => {
    const ids = ["tabNext", "tabPrev", "tabNew"];
    for (let i = 0; i < ids.length; i++) {
      const id = ids[i], list = chords[id];
      if (Array.isArray(list)) {
        for (let j = 0; j < list.length; j++) {
          if (matchChord(e, list[j])) return id;
        }
      }
    }
    return null;
  };
  const paintLang = o => {
    if (o && o.lang) rwLang = String(o.lang);
    if (!langBtn || !o || !o.lang) return;
    langBtn.hidden = (o.langs | 0) < 2;
    langBtn.textContent = String(o.lang).toUpperCase();
  };
  const paintSel = () => {
    if (!selNote) return;
    const on = !!chosen && q.value === chosen;
    selNote.hidden = !on;
    selNote.textContent = on ? (words.selected || "") : "";
  };
  /* `kept`: something was typed or asked since, so the box keeps its words and its focus. */
  const paintOpen = (o, fresh, kept) => {
    if (o.conv != null) convAt = String(o.conv);
    if (o.name != null) custAt = String(o.name);
    if (o.words) {
      words = o.words;
      if (langBtn && words.langTitle) langBtn.title = words.langTitle;
      legend();
    }
    paintLang(o);
    if (who) {
      who.hidden = !o.who;
      who.value = o.name || "";
      sent = who.value;
      closing = false;
    }
    rows = Array.isArray(o.rows) ? o.rows : [];
    said = o.count || "";
    note = "";
    takeIndex(o, true);
    if (!Array.isArray(o.rest)) { restRows = rows.slice(); restSaid = said; }
    last = o.last || null;
    suggest = Array.isArray(o.suggest) ? o.suggest.filter(s => s && s.id) : [];
    picked = Array.isArray(o.picked) ? o.picked : [];
    sgAt = -1;
    rowsOf = ""; rowsAsk++; took = false;
    if (kept) { findAgain(); at = (blank() && last && list().length > 1) ? 1 : 0; }
    else { q.value = chosen; inBox = false; at = (last && list().length > 1) ? 1 : 0; asked++; }
    box.scrollTop = 0;
    paint(false);
    paintSel();
    lookRows(); /* plant:pick-rows-look */
    rwN++; rwShut(); rwOn = null; rwTo = ""; rwOut = ""; rwSaid = ""; rwWords = ""; rwAt = 0; rwHowSent = "";
    rwHows().forEach(f => { f.value = ""; });
    paintRw();
    if (rwMode === "only" && rwOnly) rwOnly.focus();
    else if (fresh && !kept && who && !who.hidden) who.focus();
    else q.focus();
  };
  /* A change of conversation or language, asked of the desk: its answer lands unless a newer one, or an opening, came first. */
  const turnTo = answer => {
    const mine = ++turns, was = ++asked, done = waitFor(true);
    const land = text => {
      done();
      if (mine !== turns) return;
      let o = {};
      try { o = JSON.parse(text) || {}; } catch (_) { o = {}; }
      paintOpen(o, !!o.fresh, was !== asked);
    };
    answer.then(land, () => land("null"));
  };
  const onTabKey = (e, tabId) => {
    e.preventDefault();
    if (typeof P.tab === "function" && !copyOut()) {
      /* The name typed belongs to the conversation in front, so it goes before the switch. */
      sendName();
      turnTo(P.tab(tabId));
    }
  };
  P.onOpen(text => {
    let o = {};
    try { o = JSON.parse(text) || {}; } catch (e) { o = {}; }
    /* A sign-out: what was typed goes. */
    if (o.forget === true) { draft = null; inBox = false; q.value = ""; rwN++; rwOn = null; rwOut = ""; rwSaid = ""; rwWords = ""; return; }
    /* The organisation's order of the strip, after the opening: the strip alone is painted again, so the row under the
       pointer, the scroll and the box stay as the agent left them. */
    if (o.reorder === true) {
      suggest = (Array.isArray(o.suggest) ? o.suggest : []).filter(s => s && s.id);
      if (sgAt >= suggest.length) sgAt = -1;
      paint(false);
      lookRows();
      return;
    }
    const look = o.look || {}, root = document.documentElement;
    Object.keys(look.vars || {}).forEach(k => root.style.setProperty(k, look.vars[k]));
    root.dataset.theme = look.theme || "";
    root.classList.toggle("glass", !!look.glass);
    root.classList.toggle("still", !!look.still);
    holdCtrl(false);
    words = o.words || {};
    chords = o.chords || {};
    chosen = typeof o.selected === "string" ? o.selected : ""; /* plant:pick-selected-box */
    over = chosen;
    winAt = o.win ? String(o.win) : "";
    convAt = ""; custAt = "";
    mayEdit = o.editable === true ? true : o.editable === false ? false : null;
    reword = o.reword && typeof o.reword.host === "string" && o.reword.host ? { host: o.reword.host } : null;
    rwMode = !reword ? "" : chosen && mayEdit === true ? "only" : chosen && mayEdit === false ? "" : "foot"; /* plant:pick-reword-mode */
    root.lang = words.lang || "en";
    q.placeholder = words.search || "";
    if (who) who.placeholder = words.whoHint || "";
    box.setAttribute("aria-label", words.list || "");
    if (who) who.title = words.who || "";
    if (langBtn) langBtn.title = words.langTitle || "";
    legend();
    turns++;
    wait(0);
    paintOpen(o, false);
    if (draft && Date.now() - draft.at >= DRAFT_MS) draft = null;
    if (draft && rwMode !== "only" && (!chosen || chosen === draft.over) && sameHand() && !(draft.win && winAt && draft.win !== winAt)) restoreDraft();
    P.ready(paintTour(o.tour));
  });
  /* The box, its rows and the paraphrase made of it, as they were left. */
  function restoreDraft() {
    chosen = ""; inBox = true; q.value = draft.text;
    paintSel();
    findBox();
    const rw = draft.rw;
    if (rw && rwMode === "foot" && winAt && draft.win === winAt) { rwOn = rw.on; rwTo = rw.to; rwWords = draft.text; rwOut = rw.out; rwSaid = rw.said; paintRw(); }
  }
  q.addEventListener("input", () => {
    note = "";
    rwShut();
    if (rwOn !== null || rwSaid) { rwN++; rwOn = null; rwOut = ""; rwSaid = ""; paintRw(); }
    if (chosen && q.value !== chosen) { chosen = ""; paintSel(); }
    holdDraft();
    findBox();
  });
  /* The rows for what the box now holds. */
  function findBox() {
    rowsOf = ""; rowsAsk++;
    paintStrip();
    if (bank) {
      asked++;
      if (typeof performance !== "undefined" && performance.mark) performance.mark("pick-key-start");
      const found = pickQueryRows(q.value);
      rows = found.rows;
      said = found.count;
      at = 0;
      box.scrollTop = 0;
      paint(false);
      if (typeof performance !== "undefined" && performance.mark && performance.measure) {
        performance.mark("pick-key-frame");
        try { performance.measure("pick-answer", "pick-key-start", "pick-key-frame"); } catch (e) {}
      }
      return;
    }
    const mine = ++asked;
    P.find(q.value).then(text => {
      if (mine !== asked) return;
      let o = {};
      try { o = JSON.parse(text) || {}; } catch (e) { o = {}; }
      rows = Array.isArray(o.rows) ? o.rows : [];
      said = o.count || "";
      at = 0;
      box.scrollTop = 0;
      paint(false);
    });
  }
  q.addEventListener("keydown", e => {
    if (e.key !== "Shift" && e.key !== "Control" && e.key !== "Alt") note = "";
    const tabId = matchTab(e);
    if (tabId) { onTabKey(e, tabId); return; }
    const all = list();
    if (rwMode === "foot" && rwShowing()) {
      if (e.key === "Escape") { e.preventDefault(); rwBack(); return; }
      if (e.key === "Enter") { e.preventDefault(); rwPut(); return; }
      if (e.ctrlKey && digitOf(e)) { e.preventDefault(); return; }
    }
    if (e.key === "Escape") { e.preventDefault(); P.close(); return; }
    if (e.key === "Tab") {
      e.preventDefault();
      const first = rwFoot && !rwFoot.hidden && rwFoot.querySelector ? rwFoot.querySelector(".rw-acts button") : null;
      if (who && !who.hidden) who.focus();
      else if (first) first.focus();
      return;
    }
    if ((e.key === "ArrowLeft" || e.key === "ArrowRight") && sgAt >= 0 && suggest.length > 0 && blank()) {
      e.preventDefault();
      sgAt = (sgAt + (e.key === "ArrowRight" ? 1 : -1) + suggest.length) % suggest.length;
      paint(true);
      return;
    }
    const step = e.key === "ArrowDown" ? 1 : e.key === "ArrowUp" ? -1 : e.key === "PageDown" ? 8 : e.key === "PageUp" ? -8 : 0;
    if (step) {
      e.preventDefault();
      const stripOn = suggest.length > 0 && blank();
      if (sgAt >= 0 && stripOn) {
        if (Math.abs(step) === 1 && step < 0) {
          sgAt = sgAt <= 0 ? suggest.length - 1 : sgAt - 1;
          paint(true);
          return;
        }
        if (Math.abs(step) === 1 && sgAt < suggest.length - 1) {
          sgAt++;
          paint(true);
          return;
        }
        sgAt = -1;
        if (Math.abs(step) === 1) { paint(true); return; }
      } else if (stripOn && step === -1 && at === 0) {
        sgAt = suggest.length - 1;
        paint(true);
        return;
      }
      if (!all.length) return;
      /* The arrows go round; a page stops at either end. */
      if (at < 0 && step === -1) at = 0;
      at = Math.abs(step) === 1 ? (at + step + all.length) % all.length : Math.min(Math.max(at + step, 0), all.length - 1);
      paint(true);
      return;
    }
    if (e.key === "Enter") {
      e.preventDefault();
      if (sgAt >= 0 && suggest[sgAt] && blank()) { takeSuggest(suggest[sgAt].id, !!(e.ctrlKey || e.metaKey)); return; }
      take(all[at], e.shiftKey);
      return;
    }
    const chip = /^[1-5]$/.test(digitOf(e)) ? +digitOf(e) : 0;
    if (chip && e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey && suggest.length > 0 && blank()) { /* plant:pick-chip-alt */
      e.preventDefault();
      if (suggest[chip - 1]) takeSuggest(suggest[chip - 1].id, false);
      return;
    }
    const d = digitOf(e);
    if (d && e.ctrlKey && !e.altKey && !e.metaKey) {
      e.preventDefault();
      if (d === "0") { take(Object.assign({ again: true }, last), e.shiftKey); return; }
      take(all.filter(r => !r.again)[+d - 1], e.shiftKey);
    }
  });
  if (who) {
    who.addEventListener("keydown", e => {
      const tabId = matchTab(e);
      if (tabId) { onTabKey(e, tabId); return; }
      if (e.key === "Escape") { closing = true; e.preventDefault(); P.close(); return; }
      if (e.key === "Tab" || e.key === "Enter") {
        sendName();
        e.preventDefault();
        q.focus();
        return;
      }
    });
    who.addEventListener("blur", sendName);
  }
  if (langBtn) {
    langBtn.addEventListener("click", () => {
      if (typeof P.lang === "function" && !copyOut()) {
        sendName();
        turnTo(P.lang());
      }
    });
  }
  box.addEventListener("mousemove", e => {
    const li = e.target.closest && e.target.closest("li[data-i]");
    if (li && (+li.dataset.i !== at || sgAt >= 0)) { at = +li.dataset.i; sgAt = -1; paint(false); }
  });
  box.addEventListener("mousedown", e => e.preventDefault());
  box.addEventListener("click", e => {
    const li = e.target.closest && e.target.closest("li[data-i]");
    if (li) take(list()[+li.dataset.i], e.shiftKey);
  });
  [rwFoot, rwOnly].forEach(host => {
    if (!host || !host.addEventListener) return;
    host.addEventListener("mousedown", e => { if (e.target.closest && e.target.closest("button")) e.preventDefault(); });
    host.addEventListener("click", e => {
      const b = e.target.closest && e.target.closest("button[data-act]");
      if (b) rwPress(+b.getAttribute("data-act"));
    });
  });
  /* An act's button under the keyboard: Esc and Enter as in the box, Left and Right along the row. Enter puts a result the button's own
     choices made, and otherwise does the button's act. */
  if (rwFoot && rwFoot.addEventListener) rwFoot.addEventListener("keydown", e => {
    const b = e.target.closest && e.target.closest("button[data-act]");
    if (!b) return;
    const all = [...rwFoot.querySelectorAll("button[data-act]")], i = all.indexOf(b);
    if (e.key === "Escape") { e.preventDefault(); if (rwShowing()) { rwBack(); q.focus(); } else P.close(); return; }
    if (e.key === "ArrowLeft" || e.key === "ArrowRight") { e.preventDefault(); all[(i + (e.key === "ArrowRight" ? 1 : all.length - 1)) % all.length].focus(); return; }
    if (e.key === "Enter" && rwOut && rwGroupOf(rwOn) === b.getAttribute("data-kind")) { e.preventDefault(); rwPut(); }
  });
  /* The reworder alone: Enter puts the result the lit button's choices made, or does the lit button's act; Left and Right move the
     light; Ctrl and a digit chooses a button; Esc closes and nothing has changed. */
  if (rwOnly && rwOnly.addEventListener) rwOnly.addEventListener("keydown", e => {
    if (rwMode !== "only") return;
    const acts = rwMain();
    if (e.key === "Escape") { e.preventDefault(); rwN++; P.close(); return; }
    if ((e.key === "ArrowLeft" || e.key === "ArrowRight") && acts.length) {
      e.preventDefault();
      rwAt = (rwAt + (e.key === "ArrowRight" ? 1 : acts.length - 1)) % acts.length;
      paintRw();
      return;
    }
    if (e.key === "Enter") {
      e.preventDefault();
      if (rwOut && acts[rwAt] && rwGroupOf(rwOn) === acts[rwAt][0]) rwPut(); else rwPress(rwAt);
      return;
    }
    const d = digitOf(e);
    if (d && d !== "0" && e.ctrlKey && !e.altKey && !e.metaKey) { e.preventDefault(); if (+d <= acts.length) rwPress(+d - 1); }
  });
  /* The bubbles: a press of a choice is the one thing that sends; the arrows move between the choices by where they stand. */
  [rwBubP, rwBubL].forEach(el => {
    if (!el || !el.addEventListener) return;
    el.addEventListener("mousedown", e => { if (!(e.target.closest && e.target.closest("input"))) e.preventDefault(); });
    el.addEventListener("click", e => {
      const b = e.target.closest && e.target.closest("button[data-act]");
      if (b) rwSend(b.getAttribute("data-act"), "", b.getAttribute("data-to") || "");
    });
    el.addEventListener("focusout", e => { if (rwBub && el === (rwBub === "paraphrase" ? rwBubP : rwBubL) && !el.contains(e.relatedTarget)) rwShut(); });
    el.addEventListener("keydown", e => {
      e.stopPropagation();
      if (e.key === "Escape") { e.preventDefault(); rwShut("opener"); return; }
      const dir = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
      if (!dir) return;
      e.preventDefault();
      const bs = [...el.querySelectorAll(".rw-g button")], at = bs.indexOf(document.activeElement);
      if (at < 0) return;
      const c = bs[at].getBoundingClientRect();
      let best = null, bestD = Infinity;
      bs.forEach((b, i) => {
        if (i === at) return;
        const r = b.getBoundingClientRect(), dx = r.left + r.width / 2 - (c.left + c.width / 2), dy = r.top + r.height / 2 - (c.top + c.height / 2);
        const ok = dir[0] ? Math.abs(dy) < 4 && dx * dir[0] > 0 : dy * dir[1] > 4;
        const d = dir[0] ? Math.abs(dx) : Math.abs(dy) * 1000 + Math.abs(dx);
        if (ok && d < bestD) { best = b; bestD = d; }
      });
      const field = el.querySelector(".rw-how");
      if (best) best.focus();
      else if (dir[1] > 0 && field && !field.hidden) field.focus();
      else if (dir[0]) bs[(at + dir[0] + bs.length) % bs.length].focus();
    });
  });
  /* The person's own words of how, in the Paraphrase bubble: Enter sends them as the "own" act, or puts the result they made while they
     stand unchanged; Up goes back to the choices; Esc closes the bubble. Its keys stay in it. */
  rwHows().forEach(f => f.addEventListener("keydown", e => {
    e.stopPropagation();
    if (e.key === "Escape") { e.preventDefault(); rwShut("opener"); return; }
    if (e.key === "ArrowUp") { e.preventDefault(); const bs = rwBubP.querySelectorAll(".rw-g button"); if (bs.length) bs[bs.length - 1].focus(); return; }
    if (e.key !== "Enter") return;
    e.preventDefault();
    const how = f.value.trim().slice(0, 200);
    if (!how) return;
    if (rwOut && rwOn === "own" && how === rwHowSent) { rwShut("from"); rwPut(); }
    else { rwHowSent = how; rwSend("own", how, ""); }
  }));
}
const PICK_SCRIPT = "(" + pickPage.toString() + ")();";
const PICK_HASH = "'sha256-" + crypto.createHash("sha256").update(PICK_SCRIPT, "utf8").digest("base64") + "'";
/* The picker's document. Its colours are the desk's own, sent at every opening as the values the
   desk's sheet computed, so the fallbacks here are only what a first frame could show. */
function pickerDoc() {
  const HOW_FIELD = '<input class="rw-how" type="text" maxlength="200" autocomplete="off" spellcheck="false" hidden>'; /* plant:pick-how-cap */
  return '<!DOCTYPE html>\n<html lang="en">\n<meta charset="utf-8">\n'
    + '<meta http-equiv="Content-Security-Policy" content="' + policyFor([PICK_HASH]) + '">\n'
    + '<title>Etiuda Desk</title>\n<style>\n'
    + ':root{color-scheme:light;--panel:#fff;--panel-raised:#fff;--ink:#0f172a;--dim:#475569;--line:#e4e8ee;--line-strong:#cbd2dc;'
    + '--accent:#0e67d8;--field:#fdfdfd;--field-line:#e0e4ea;--field-edge:#aab3c0;--radius-sm:8px;'
    + '--intent-type:16.5px;--warn:#c2410c;--fav:#c69a2a;--mono:ui-monospace,Consolas,monospace;'
    + '--sans:"Segoe UI Variable Text","Segoe UI",system-ui,sans-serif}\n'
    + ':root[data-theme=dark]{color-scheme:dark;--fav:#e0b84a}\n'
    + 'html,body{margin:0;height:100%;overflow:hidden;background:var(--panel-raised)}\n'
    + ':root.glass,:root.glass body{background:transparent}\n'
    + ':root.glass body{background:color-mix(in srgb,var(--panel-raised) 78%,transparent)}\n'
    + ':root.rwb #keys{visibility:hidden}\n'
    + ':root.grown{background:var(--panel-raised)}\n:root.glass.grown{background:color-mix(in srgb,var(--panel-raised) 78%,transparent)}\n:root.glass.grown body{background:transparent}\n'
    + 'body{box-sizing:border-box;padding:8px;display:flex;flex-direction:column;gap:6px;color:var(--ink);'
    + 'font:14px/1.35 var(--sans);cursor:default;user-select:none;-webkit-user-select:none}\n'
    + 'input,textarea,[contenteditable="true"],[contenteditable=""],.mono,code,pre,.rw-text{user-select:text;-webkit-user-select:text}\n'
    + '#top{flex:0 0 40px;display:flex;gap:6px;min-width:0}\n'
    + '#q{box-sizing:border-box;flex:1 1 auto;min-width:0;padding:0 12px;border:1px solid var(--field-line);'
    + 'border-bottom-color:var(--field-edge);border-radius:var(--radius-sm);background:var(--field);color:var(--ink);'
    + 'font:var(--intent-type) var(--sans);outline:none}\n'
    + '#q:focus{border-bottom-color:var(--accent);box-shadow:inset 0 -1px 0 var(--accent)}\n'
    + '#who{box-sizing:border-box;flex:0 1 auto;max-width:34%;min-width:0;padding:0 10px;border:1px solid var(--line);'
    + 'border-radius:var(--radius-sm);background:var(--field);color:var(--ink);font-size:13px;outline:none}\n'
    + '#who:focus{border-bottom-color:var(--accent);box-shadow:inset 0 -1px 0 var(--accent)}\n'
    + '#who[hidden]{display:none}\n'
    + '#lang{box-sizing:border-box;flex:0 0 auto;padding:0 8px;border:1px solid var(--line);'
    + 'border-radius:var(--radius-sm);background:var(--field);color:var(--dim);font:600 11px var(--mono);cursor:default;outline:none}\n'
    + '#lang:hover{color:var(--ink);border-color:var(--line-strong)}\n'
    + '#lang:focus{border-bottom-color:var(--accent);box-shadow:inset 0 -1px 0 var(--accent)}\n'
    + '#lang[hidden]{display:none}\n'
    + '#sp{flex:1 1 auto;min-height:0;display:flex;gap:8px}\n'
    + '#sg{flex:0 0 168px;box-sizing:border-box;display:flex;flex-direction:column;gap:2px;min-width:0;padding:2px 8px 0 0;' /* plant:pick-column */
    + 'border-right:1px solid var(--line);overflow-x:hidden;overflow-y:auto;overscroll-behavior:contain;scrollbar-width:thin}\n'
    + '#sg .sg-lab{display:flex;align-items:center;gap:5px;padding:2px 8px 6px;color:var(--accent);font-size:12px}\n'
    + '#sg .sg-ic{display:flex;flex:0 0 auto}\n'
    + '#sg button{box-sizing:border-box;display:block;flex:0 0 auto;width:100%;min-height:30px;margin:0;padding:5px 8px;border:0;'
    + 'border-radius:var(--radius-sm);background:transparent;color:var(--ink);font:600 13px/1.25 var(--sans);text-align:left;'
    + 'overflow-wrap:anywhere;cursor:default}\n'
    + '#sg button::first-letter{text-transform:uppercase}\n'
    + '#sg button:hover{background:color-mix(in srgb,var(--accent) 10%,transparent)}\n'
    + '#sg button.on{background:color-mix(in srgb,var(--accent) 20%,transparent);color:var(--accent)}\n'
    + '#sg button.picked{background:color-mix(in srgb,var(--accent) 15%,transparent);color:var(--accent)}\n'
    + '#sg button.picked.on{background:color-mix(in srgb,var(--accent) 28%,transparent);color:var(--accent)}\n'
    + '#sg .sg-hint{order:9;margin-top:auto;padding:8px;color:var(--dim);font-size:11.5px;line-height:1.35}\n'
    + '#sg ~ #rows li:not(.grp) .t{max-width:52%}\n'
    + '#sel{flex:0 0 auto;padding:0 12px;color:var(--dim);font-size:12px}\n#sel[hidden]{display:none}\n'
    + '#top[hidden],#sp[hidden],#rows[hidden],#count[hidden],#sg[hidden],#rw[hidden],#rwo[hidden],#rwr[hidden],.rw-h[hidden],.rw-lab[hidden],'
    + '.rw-words[hidden],.rw-act[hidden],.rw-out[hidden],.rw-line[hidden]{display:none}\n'
    + '#rwo,#rwr{display:flex;flex-direction:column;gap:6px;min-width:0;padding:6px 10px 0;outline:none}\n'
    + '#rwo{flex:0 0 auto}\n#rwr{flex:1 1 auto;min-height:0;overflow-y:auto}\n'
    + '.rw-lab,.rw-act,.rw-line{color:var(--dim);font-size:12px}\n'
    + '.rw-words{color:var(--ink);font-size:14px;white-space:pre-wrap;overflow-wrap:anywhere;max-height:4.2em;overflow-y:auto}\n'
    + '.rw-out{padding:10px 12px;border-radius:var(--radius-sm);background:color-mix(in srgb,var(--accent) 14%,transparent);'
    + 'color:var(--ink);font-weight:600;white-space:pre-wrap;overflow-wrap:anywhere}\n'
    + '#rw{flex:0 0 auto;display:flex;flex-wrap:wrap;align-items:center;gap:6px 8px;padding:6px 10px 0;border-top:1px solid var(--line);'
    + 'color:var(--dim);font-size:12px}\n'
    + '.rw-acts{display:grid;grid-template-columns:1fr 1fr 1fr;gap:6px}\n'
    + '.rw-acts button{box-sizing:border-box;display:inline-flex;align-items:center;gap:6px;height:28px;margin:0;padding:0 10px;'
    + 'border:1px solid var(--line-strong);border-radius:var(--radius-sm);background:var(--field);color:var(--ink);font:600 12.5px var(--sans);'
    + 'white-space:nowrap;cursor:default;outline:none}\n'
    + '.rw-acts button:hover{border-color:var(--accent)}\n'
    + '.rw-acts button.on{border-color:var(--accent);background:color-mix(in srgb,var(--accent) 14%,transparent);color:var(--accent)}\n'
    + '.rw-acts button:focus-visible{outline:2px solid var(--accent);outline-offset:2px}\n'
    + '.rw-acts kbd{color:var(--dim)}\n'
    + '#rw .rw-acts{flex:1 0 100%}\n'
    + '.rw-how{box-sizing:border-box;min-width:0;height:30px;margin:0;padding:0 10px;border:1px solid var(--line);'
    + 'border-radius:var(--radius-sm);background:var(--field);color:var(--ink);font:13px var(--sans);outline:none}\n'
    + '.rw-how:focus{border-bottom-color:var(--accent);box-shadow:inset 0 -1px 0 var(--accent)}\n'
    + '.rw-how[hidden],.rw-bub[hidden]{display:none}\n'
    + '.rw-bub{width:340px;max-width:calc(100vw - 16px);padding:12px 14px 14px;z-index:2}\n'
    + '.rw-bub[data-side=below]>.bub-tip{top:-6px}\n'
    + '.rw-g{display:grid;grid-template-columns:1fr 1fr;gap:8px}\n.rw-g.one{grid-template-columns:1fr}\n'
    + '.rw-g button:last-child:nth-child(odd){grid-column:1/-1}\n'
    + '.rw-g button{box-sizing:border-box;height:32px;margin:0;padding:0 8px;border:0;border-radius:var(--radius-sm);background:rgba(0,0,0,.18);'
    + 'color:var(--bub-ink);font:600 12.5px var(--sans);white-space:nowrap;cursor:default;outline:none}\n'
    + '.rw-g button:hover{background:rgba(0,0,0,.3)}\n.rw-g button:focus{outline:2px solid var(--bub-ink);outline-offset:-2px}\n'
    + '.rw-bub .rw-how{display:block;width:100%;height:34px;margin:8px 0 0;padding:0 10px;border:0;border-radius:var(--radius-sm);background:#fff;color:#0f172a}\n'
    + '.rw-bub .rw-how::placeholder{color:#64748b;opacity:1}\n'
    + ':root[data-theme=dark] .rw-bub .rw-how{background:var(--field);color:var(--ink)}\n'
    + '#rows{flex:1 1 auto;min-width:0;min-height:0;margin:0;padding:0;list-style:none;overflow-x:hidden;overflow-y:auto;'
    + 'overscroll-behavior:contain;scrollbar-width:thin}\n'
    + '#rows[aria-busy=true]{opacity:.55;transition:opacity .1s linear 120ms}\n' /* the delay keeps a quick answer from flickering */
    + '#rows li{position:relative;display:flex;align-items:center;gap:10px;height:36px;padding:0 10px 0 18px;border-radius:var(--radius-sm);'
    + 'white-space:nowrap;transition:background-color .1s}\n'
    + '#rows li.on{background:color-mix(in srgb,var(--accent) 20%,transparent)}\n'
    + '#rows li.on .t,#rows li.on .n,#rows li.on .g{color:var(--accent)}\n'
    + '#rows li.grp{height:24px;align-items:flex-end;padding-bottom:2px}\n'
    + '#rows li.grp .t{max-width:none}\n'
    + '#rows li.in{padding-left:24px}\n'
    + '.n{display:none;font:10.5px var(--mono);color:var(--dim)}\n' /* plant:pick-ctrl-hide */
    + ':root.ctrl .n{display:flex;position:absolute;left:0;top:50%;transform:translateY(-50%);z-index:1}\n' /* plant:pick-ctrl-over */
    + '.n kbd{padding:0 3px}\n'
    + 'kbd{font:10.5px var(--mono);padding:0 4px;border:1px solid var(--line-strong);border-radius:4px}\n'
    + '.t{flex:0 1 auto;max-width:45%;display:flex;align-items:center;gap:6px;overflow:hidden;font-weight:600}\n'
    + '.t svg{flex:0 0 auto}\n'
    + '.fv{color:var(--fav)}\n'
    + '.x{flex:1 1 0;min-width:0;overflow:hidden;color:var(--dim);font-size:13px}\n'
    + '.x .miss{color:var(--accent);background:var(--accent-soft);border-radius:4px;padding:0 3px}\n'
    + '.cut{-webkit-mask-image:linear-gradient(to right,#000 calc(100% - 28px),transparent);'
    + 'mask-image:linear-gradient(to right,#000 calc(100% - 28px),transparent)}\n'
    + '.st{flex:0 0 auto;display:flex;color:var(--warn)}\n'
    + '.g{flex:0 0 auto;font:10px var(--mono);color:var(--dim)}\n'
    + '#rows li.none{height:auto;padding:14px 12px;color:var(--dim);white-space:normal}\n'
    + 'footer{flex:0 0 auto;display:flex;align-items:center;gap:8px;padding:6px 10px 0;border-top:1px solid var(--line);'
    + 'color:var(--dim);font-size:12px;white-space:nowrap;overflow:hidden}\n'
    + '#count{margin-right:auto;flex:0 1 auto;min-width:0;overflow:hidden}\n#keys{display:flex;flex:0 0 auto;gap:9px}\n#keys kbd{margin-right:4px}\n#keys kbd.c{margin-right:0}\n'
    + ':root{--bub:#2563eb;--bub-ink:#fff;--bub-dim:rgba(255,255,255,.92);--bub-shadow:rgba(37,99,235,.32);--sans-display:var(--sans)}\n'
    + '.bub{position:fixed;box-sizing:border-box;overflow:visible;padding:12px 14px;background:var(--bub);color:var(--bub-ink);'
    + 'border-radius:14px;filter:drop-shadow(0 10px 22px var(--bub-shadow))}\n'
    + '.bub-tip{position:absolute;width:12px;height:12px;background:var(--bub);transform:rotate(45deg);border-radius:2px;pointer-events:none}\n'
    + '.bub[data-side=above]>.bub-tip{bottom:-6px}\n'
    + '.tour-card{width:min(360px,calc(100vw - 24px));line-height:1.5}\n'
    + '.tour-card h3{margin:0 0 6px;font:700 15.5px/1.3 var(--sans-display);letter-spacing:-.2px}\n'
    + '.tour-head{display:flex;align-items:baseline;gap:10px;margin:0 0 6px}\n.tour-card .tour-head h3{flex:1;min-width:0;margin:0}\n'
    + '.tour-count{flex:none;font:12px var(--sans);font-variant-numeric:tabular-nums;white-space:nowrap;color:var(--bub-dim)}\n'
    + '.tour-said{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}\n'
    + '.tour-card p{margin:0 0 10px;font-size:13.5px;line-height:1.5;color:var(--bub-dim);text-wrap:balance}\n'
    + '.tour-card p b{color:var(--bub-ink);font-weight:600}\n'
    + '.tour-card kbd{font:11px var(--mono);border:1px solid color-mix(in srgb,var(--bub-ink) 34%,transparent);border-radius:4px;'
    + 'padding:1px 5px;color:var(--bub-ink);background:color-mix(in srgb,var(--bub-ink) 14%,transparent)}\n'
    + '.tour-actions{display:flex;gap:8px;justify-content:flex-end;align-items:center;margin-top:2px;padding-top:10px;'
    + 'border-top:1px solid rgba(255,255,255,.24)}\n'
    + '.tour-actions button{padding:7px 11px;border:1px solid transparent;border-radius:var(--radius-sm);background:rgba(0,0,0,.14);'
    + 'color:#fff;font:600 13px var(--sans);cursor:default;white-space:nowrap;outline:none}\n'
    + '.tour-actions button:hover,.tour-actions button:focus-visible{background:rgba(0,0,0,.26)}\n'
    + '.tour-actions button.primary{background:#fff;border-color:#fff;color:var(--bub)}\n'
    + '.tour-actions button.primary:hover,.tour-actions button.primary:focus-visible{background:#fff;filter:brightness(.94)}\n'
    + '.tour-actions .tour-skip{margin-right:auto}\n'
    + ':root.still #rows li{transition:none}\n:root.still #rows[aria-busy=true]{transition-duration:0s}\n'
    + '@media (prefers-reduced-motion:reduce){#rows li{transition:none}#rows[aria-busy=true]{transition-duration:0s}}\n'
    + '@media (forced-colors:active){#rows li.on{outline:2px solid Highlight;outline-offset:-2px}'
    + '#q:focus{outline:2px solid Highlight}}\n'
    + '</style>\n'
    + '<div id="top"><input id="q" type="text" role="combobox" aria-expanded="true" aria-controls="rows" aria-autocomplete="list"'
    + ' autocomplete="off" spellcheck="false"><input id="who" type="text" autocomplete="off" spellcheck="false" hidden>'
    + '<button id="lang" type="button" hidden></button></div>\n<div id="sel" hidden></div>\n'
    + '<div id="rwo" tabindex="-1" hidden><div class="rw-lab"></div><div class="rw-words rw-text"></div><div class="rw-acts" role="group"></div></div>\n'
    + '<div id="rwr" role="status" hidden><div class="rw-lab"></div><div class="rw-words rw-text"></div><div class="rw-act"></div>'
    + '<div class="rw-out rw-text"></div><div class="rw-line"></div></div>\n'
    + '<div id="sp"><ul id="rows" role="listbox"></ul></div>\n'
    + '<div id="rw" hidden><span class="rw-h"></span><span class="rw-acts" role="group"></span></div>\n'
    + '<div id="rwp" class="bub rw-bub" role="dialog" hidden><div class="rw-g" role="group"></div>' + HOW_FIELD + '<i class="bub-tip" aria-hidden="true"></i></div>\n'
    + '<div id="rwl" class="bub rw-bub" role="dialog" hidden><div class="rw-g" role="group"></div><i class="bub-tip" aria-hidden="true"></i></div>\n'
    + '<footer><span id="count" aria-live="polite"></span><span id="keys"></span></footer>\n'
    + '<script>' + PICK_SCRIPT + '</script>\n';
}
function pickNoteDoc(text, pasted, said) {
  const look = (said && said.look) || {}, vars = look.vars || {};
  const tokens = Object.keys(vars).filter(k => /^--[\w-]+$/.test(k) && !/[<>{};]/.test(String(vars[k])))
    .map(k => k + ":" + vars[k] + ";").join("");
  const html = String(text).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const icon = pasted ? '<path d="M3.5 8.5l3 3 6-7"/>' : '<rect x="4" y="3" width="8" height="11" rx="1.5"/><path d="M6.5 3V2h3v1"/>';
  return '<!DOCTYPE html>\n<html lang="' + (/^[a-z]{2,3}$/.test(String(said && said.lang)) ? said.lang : "en") + '">\n<meta charset="utf-8">\n'
    + '<meta http-equiv="Content-Security-Policy" content="' + policyFor(["'none'"]) + '">\n'
    + '<title>Etiuda Desk</title>\n<style>\n'
    + ':root{color-scheme:' + (look.theme === "dark" ? "dark" : "light") + ';--panel-raised:#fff;--ink:#0f172a;--line:#e4e8ee;'
    + '--accent:#0e67d8;--radius-sm:8px;--sans:"Segoe UI Variable Text","Segoe UI",system-ui,sans-serif;' + tokens + '}\n'
    + 'html{height:100%;background:transparent}\n'
    + 'body{box-sizing:border-box;height:100%;margin:0;display:flex;align-items:center;gap:8px;padding:0 14px;'
    + 'border:1px solid var(--line);border-radius:var(--radius-sm);background:var(--panel-raised);color:var(--ink);'
    + 'font:600 13.5px var(--sans);white-space:nowrap;overflow:hidden;cursor:default;user-select:none}\n'
    + 'svg{flex:0 0 auto;color:var(--accent)}\n'
    + '</style>\n<body role="status"><svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" fill="none"'
    + ' stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">' + icon + '</svg>' + html + '</body>\n';
}
/* A line that is not one of the five facts is not a selection: the words it might have carried are not used. */
function readSelectionFact(out) {
  const raw = String(out || "");
  const at = raw.indexOf("\n");
  const head = (at < 0 ? raw : raw.slice(0, at)).replace(/\r$/, "");
  let body = at < 0 ? "" : raw.slice(at + 1);
  if (body.length > MESSAGE_MAX_CHARS) body = body.slice(0, MESSAGE_MAX_CHARS);
  if (head === "ro" && body.trim()) return { words: body, editable: false, fact: "read-only", reason: "" }; /* plant:editable-field */
  if (head === "ed" && body.trim()) return { words: body, editable: true, fact: "editable", reason: "" };
  if (head === "u mixed" && body.trim()) return { words: body, editable: null, fact: "unknown", reason: "mixed" };
  if (head === "u unsupported" && body.trim()) return { words: body, editable: null, fact: "unknown", reason: "not supported" };
  if (head === "u contradicted" && body.trim()) return { words: body, editable: null, fact: "unknown", reason: "contradicted" };
  if (head === "ro" || head === "ed" || head === "u mixed" || head === "u unsupported" || head === "u contradicted")
    return { words: "", editable: null, fact: "unknown", reason: "no selection" };
  return { words: "", editable: null, fact: "unknown", reason: "failed" };
}
function pickFactLine(fact, reason) {
  if (fact === "read-only" || fact === "editable") return fact;
  const allowed = reason === "no selection" || reason === "no text pattern" || reason === "not supported" || reason === "mixed" || reason === "contradicted" || reason === "failed" || reason === "timeout" || reason === "refused"; /* plant:editable-trace */
  return "unknown (" + (allowed ? reason : "failed") + ")";
}
/* One line per opening, beside tray-trace.txt: which of the three, and for unknown the reason. Never the words, their
   length, or the window. Two thousand lines a run, and the file at 64 KiB, the same bound as the tray's. */
const PICK_TRACE_FILE = "pick-trace.txt", PICK_TRACE_MAX_BYTES = 64 * 1024, PICK_TRACE_RUN_LINES = 2000;
const pickTraceState = { lines: 0 };
function pickTraceWrite(line) {
  if (pickTraceState.lines >= PICK_TRACE_RUN_LINES) return;
  pickTraceState.lines++;
  try {
    const at = path.join(app.getPath("userData"), PICK_TRACE_FILE);
    let size = 0;
    try { size = fs.statSync(at).size; } catch { size = 0; }
    if (size > PICK_TRACE_MAX_BYTES) {
      const text = fs.readFileSync(at, "utf8"), cut = text.indexOf("\n", text.length - PICK_TRACE_MAX_BYTES / 2);
      fs.writeFileSync(at, cut < 0 ? "" : text.slice(cut + 1));
    }
    fs.appendFileSync(at, line + "\n");
  } catch { /* an unwritten line costs only itself */ }
}
function pickTrace(fact, reason) {
  pickTraceWrite(new Date().toISOString() + " quick reply: " + pickFactLine(fact, reason));
}
const pickAsks = new Map();
/* THE MODEL'S HALF OF THE STRIP. The words decide whether a strip shows; the model, while it is on, carried, checked and
   warm for this catalog, fills that strip with its five instead, if they come within EMBED_BUDGET_MS of the press. */
const EMBED_BUDGET_MS = 250;
const EMBED_WARM_DELAY_MS = 15000;
/* Search passage vectors, in the desk's own user-data folder. The name is the cache key, 64 hex, so a path cannot escape. */
function searchCacheDir() { return path.join(app.getPath("userData"), "search-embed"); }
function searchCacheFile(key) {
  return /^[0-9a-f]{64}$/.test(String(key || "")) ? path.join(searchCacheDir(), String(key) + ".bin") : "";
}
function searchCacheRead(key) {
  const at = searchCacheFile(key);
  if (!at) return null;
  try { return fs.readFileSync(at); } catch (e) { return null; }
}
function searchCacheWrite(key, buf) {
  const at = searchCacheFile(key);
  if (!at || !Buffer.isBuffer(buf)) return;
  fs.mkdirSync(searchCacheDir(), { recursive: true });
  const tmp = at + ".tmp";
  fs.writeFileSync(tmp, buf);
  renamePatiently(tmp, at);
}
function searchCacheEntries() {
  let names = [];
  try { names = fs.readdirSync(searchCacheDir()); } catch (e) { return []; }
  const entries = [];
  for (const name of names) {
    if (!/^[0-9a-f]{64}\.bin$/.test(name)) continue;
    try { entries.push({ name, mtime: fs.statSync(path.join(searchCacheDir(), name)).mtimeMs }); } catch (e) { /* gone already */ }
  }
  return entries;
}
function searchCacheKeys() {
  return searchCacheEntries().sort((a, b) => b.mtime - a.mtime).map(e => e.name.slice(0, 64));
}
function searchCachePrune(keep) {
  if (!embedLib) return;
  for (const name of embedLib.cacheKeep(searchCacheEntries(), keep)) {
    try { fs.unlinkSync(path.join(searchCacheDir(), name)); } catch (e) { /* already gone */ }
  }
}
const embedSuggest = (() => {
  if (!embedLib) return null;
  const base = INSTALLED ? path.join(String(process.resourcesPath || ""), "embed") : "";
  return embedLib.createEmbedSuggest({
    dir: INSTALLED ? path.join(base, "model") : String(process.env.ETIUDA_EMBED_MODEL || ""),
    runtime: INSTALLED ? path.join(base, "runtime") : String(process.env.ETIUDA_EMBED_RUNTIME || ""),
    fork: file => {
      const c = utilityProcess.fork(file, [], { serviceName: "Etiuda Desk suggestions", stdio: "ignore" });
      return { post: m => c.postMessage(m), onMessage: fn => c.on("message", fn), onExit: fn => c.on("exit", fn), kill: () => c.kill() };
    },
    cacheRead: searchCacheRead,
    cacheWrite: searchCacheWrite,
    cachePrune: searchCachePrune,
    cacheKeys: searchCacheKeys
  });
})();
/* The model is warmed for what it embeds, the intents' passages, so a save that leaves every intent's words alone
   (a star, a card edited) re-embeds nothing. */
const embedKeys = new WeakMap();
function passagesKeyOf(profiles) {
  if (!embedLib || !profiles || !Array.isArray(profiles.passages)) return null;
  if (!embedKeys.has(profiles)) embedKeys.set(profiles, embedLib.passagesKey(profiles.passages));
  return embedKeys.get(profiles);
}
function warmSuggest(profiles, on) {
  if (!embedSuggest) return;
  embedSuggest.setOn(on);
  const key = passagesKeyOf(profiles);
  if (on && key) embedSuggest.warm(profiles.passages, key);
}
/* After the page loads, where the hotkey is held and the model is carried, so the first opening finds it warm. */
function warmSuggestSoon() {
  if (!embedSuggest || !hotkeyHeld || !embedSuggest.installed()) return;
  askDesk("suggest-profiles", {}).then(r => {
    if (r) warmSuggest(r.profiles, r.ai !== false);
  }).catch(() => {});
}
function deskAiFetch(u, init) {
  return deskFetch(u, init);
}
/* A send waits for machine policy's facts to be recent (policyFresh): after a quiet spell the first ask starts the look and
   sends nothing, and the asks after it lands send under what it found. */
function deskAiSendConfig() {
  const c = deskAiConfig();
  return c && !policyFresh() ? null : c; /* plant:send-policy-fresh */
}
/* A REWORD AT A PRESS (shell/desk-ai.cjs createReword), from the picker's foot or a card's Reword, under deskAiSendConfig as
   the order is; where only the policy's facts are stale, the press waits for the look briefly rather than send under them. */
const REWORD_POLICY_WAIT_MS = 2000;
function rewordWanted() { return rewordSwitch() === "on"; }
/* Why a press is refused at a door, as the page says it: the person's switch ("switch"), a choice the desk cannot read ("unavailable"),
   or "" where the switch is on. */
function rewordSwitchWhy() { const w = rewordSwitch(); return w === "on" ? "" : w === "off" ? "switch" : "unavailable"; }
async function deskRewordConfig() {
  if (!rewordWanted()) return null; /* plant:reword-switch-send */
  const end = Date.now() + REWORD_POLICY_WAIT_MS;
  for (;;) {
    const c = deskAiSendConfig(); /* plant:reword-config */
    if (c || !deskAiConfig() || Date.now() >= end) return c;
    await new Promise(done => setTimeout(done, 100));
  }
}
/* The codes the catalog in use declares, handed over at each opening: a translation may name only one of them. */
let rewordDeclared = [];
function rewordDeclare(list) { rewordDeclared = Array.isArray(list) ? list.filter(c => typeof c === "string") : []; }
const deskReword = deskAi.createReword({ config: deskRewordConfig, fetch: deskAiFetch, langs: () => rewordDeclared });
/* The four strings a reword reads, and nothing else of what the page sent. */
function rewordArg(a) {
  const o = a && typeof a === "object" ? a : {}, s = k => (typeof o[k] === "string" ? o[k] : "");
  return { act: s("act"), words: s("words"), how: s("how"), to: s("to") };
}
/* The door's own "off" (no configuration to send under at the press) is said as the switch if the choice moved meanwhile; as the model gone
   where no configuration is in force; and as "unavailable" where one is but machine policy's facts are stale, which the person did not do. */
function rewordShown(r) {
  if (!r || r.ok !== false || r.why !== "off") return r;
  return { ok: false, why: rewordSwitchWhy() || (deskAiConfig() ? "unavailable" : "model") };
}
/* The host the screen names, read from the address the request goes to, so the two cannot differ. */
function rewordHost(c) {
  try { return c ? new URL(deskAi.endpointFor(c)).host : ""; } catch { return ""; }
}
/* A card's Reword in the desk's own window: the same door, the same asks. */
ipcMain.handle("etiuda:desk-reword", (e, a) => (fromEngine(e) && rewordWanted() ? deskReword.ask(rewordArg(a)).then(rewordShown) : { ok: false, why: fromEngine(e) ? rewordSwitchWhy() : "refused" })); /* plant:reword-switch-door-desk */
/* The strip's shortlist, the rows it shows first and then the words' others, each by its passages; and the organisation's
   order of it, which the picker takes only if it is still this opening's and the agent has not touched it. */
function orgSuggestRows(shown, scored, profiles) {
  const texts = new Map(((profiles && profiles.passages) || []).map(p => [String(p.id), p.texts || []]));
  const rows = [], seen = new Set();
  for (const r of [].concat(shown || [], scored || [])) {
    const id = String(r && r.id);
    if (!r || seen.has(id) || rows.length >= deskAi.SHORTLIST_MAX) continue;
    seen.add(id);
    rows.push({ id, name: String(r.name || ""), score: r.score, text: (texts.get(id) || []).length ? texts.get(id) : String(r.name || "") });
  }
  return rows;
}

ipcMain.on("etiuda:pick-answer", (e, n, text) => {
  if (!fromEngine(e)) return;
  const done = pickAsks.get(n);
  if (done) done(String(text == null ? "null" : text));
});
ipcMain.on("etiuda:pick-close", (e) => { if (fromPicker(e)) hidePicker(true); });
ipcMain.handle("etiuda:pick-find", (e, q) => {
  if (!fromPicker(e)) return "null";
  if (!pickerWorks()) return '{"rows":[],"count":""}';
  return askDesk("find", { q: String(q || "").slice(0, 200) }).then(v => JSON.stringify(v));
});
ipcMain.handle("etiuda:pick-who", (e, name, q) => {
  if (!fromPicker(e)) return "null";
  if (!pickerWorks()) return '{"rows":[],"count":""}';
  return askDesk("who", { name: String(name || "").slice(0, 100), q: String(q || "").slice(0, 200) }).then(v => JSON.stringify(v));
});
ipcMain.handle("etiuda:pick-tab", (e, id) => {
  if (!fromPicker(e)) return "null";
  if (!pickerWorks()) return '{"rows":[],"count":""}';
  return askDesk("tab", { id: String(id || "").slice(0, 20) }).then(v => JSON.stringify(v));
});
ipcMain.handle("etiuda:pick-lang", (e) => {
  if (!fromPicker(e)) return "null";
  if (!pickerWorks()) return '{"rows":[],"count":""}';
  return askDesk("lang", {}).then(v => JSON.stringify(v));
});
ipcMain.handle("etiuda:pick-intent", (e, id, multi) => {
  if (!fromPicker(e)) return "null";
  return askDesk("suggest-take", { id: String(id || "").slice(0, 80), multi: multi ? 1 : 0 }).then(v => JSON.stringify(v));
});
/* THE REPLIES OF A SUGGESTION, asked for and not taken: the desk answers the rows alone and changes nothing. */
ipcMain.handle("etiuda:pick-rows", (e, id) => {
  if (!fromPicker(e)) return "null";
  if (!pickerWorks()) return '{"rows":[],"count":""}';
  return askDesk("suggest-rows", { id: String(id || "").slice(0, 80) }).then(v => JSON.stringify(v));
});
/* The embedded model's switch as Settings shows it: whether this desk carries the model, whether the organisation's model is
   in force (org), and the person turning it off or on. A sync request from the page; the outcomes go back on etiuda:ai-ranking. */
ipcMain.on("etiuda:ai-state", (e) => {
  const c = fromEngine(e) ? deskAiConfig() : null;
  e.returnValue = fromEngine(e) ? { model: !!(embedSuggest && embedSuggest.installed()), facts: embedLib ? embedLib.modelFacts : null, broken: !!(embedSuggest && ["refused", "failed"].includes(embedSuggest.state().status)), org: !!c, reword: rewordWanted() ? rewordHost(c) : "", rewordAt: rewordHost(c), rewordOn: rewordWanted() } : null; /* plant:reword-switch-state */
});
ipcMain.on("etiuda:ai-set", (e, on) => {
  if (!fromEngine(e) || !embedSuggest) return;
  if (on) { embedSuggest.setOn(true); warmSuggestSoon(); } else embedSuggest.setOn(false);
});
ipcMain.handle("etiuda:search-prepare", (e, rows) => {
  if (!fromEngine(e)) return null;
  keepOrgRows(rows);
  let res = null;
  try { res = embedSuggest ? embedSuggest.prepareSearch(rows) : null; } catch (err) { res = null; }
  /* Where the built-in model cannot prepare, the organisation's model still ranks, so the passages are taken as they are. */
  if (!res || res.skipped) return deskAiConfig() ? { ready: true } : { ready: false, skipped: true };
  return res;
});
/* Settings' row: which combination the desk asks for, whether the system let the desk hold it, and `desktop` where the
   last refusal was the desktop's and nothing is held, so no combination can be: the row then says to set one in the system. */
ipcMain.on("etiuda:hotkey-state", (e) => {
  if (!fromEngine(e)) { e.returnValue = null; return; }
  const want = hotkeyWanted();
  e.returnValue = { accel: want, held: !!want && want === hotkeyHeld, taken: !!want && want === hotkeyTaken,
                   desktop: !!want && !hotkeyHeld && hotkeyBy === "desktop", def: HOTKEY_DEFAULT, door: pickDoorCommand(process.env) };
});
/* A combination tried before the desk stores it: refused by the rule or by Windows, and then the
   one held before stays held; held, and the page stores it, which syncHotkey then finds in place. */
ipcMain.handle("etiuda:hotkey-set", (e, accel) => {
  if (!fromEngine(e)) return { ok: false, why: "shape" };
  const want = String(accel || "");
  const why = want ? hotkeyRefusal(want) : "";
  if (why) return { ok: false, why: why };
  try { globalShortcut.setSuspended(false); } catch { /* not suspended */ }
  return holdHotkey(want) ? { ok: true, why: "" } : { ok: false, why: hotkeyBy || "taken" };
});
/* While Settings listens for a new combination, the one held must not open the picker instead. */
ipcMain.on("etiuda:hotkey-hold", (e, on) => {
  if (!fromEngine(e)) return;
  try { globalShortcut.setSuspended(!!on); } catch (x) { console.error("etiuda: the hotkey could not be paused - " + x.message); }
});

return {
  deskAiFetch, deskAiSendConfig, deskReword, EMBED_BUDGET_MS, EMBED_WARM_DELAY_MS, embedSuggest, holdHotkey, HOTKEY_DEFAULT, HOTKEY_KEY,
  hotkeyRefusal, hotkeyRefusedBy, orgSuggestRows, pickDoorCommand, passagesKeyOf, PICK_SCRIPT, PICK_SIZE, PICK_TOUR_MAX, PICK_TRACE_FILE, PICK_TRACE_MAX_BYTES,
  PICK_TRACE_RUN_LINES, pickAsks, pickClipText, pickerDoc, pickerBubblePlan, pickerGrow, pickerPlace, pickFactLine, pickNoteDoc, pickPage, pickTrace,
  readSelectionFact, REWORD_SIZE, REWORD_TALL, rewordArg, rewordDeclare, rewordHost, rewordShown, rewordSwitchWhy, rewordWanted, warmSuggest,
  warmSuggestSoon
};
};
