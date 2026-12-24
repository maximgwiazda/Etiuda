/* Sync across computers, its moments on the desk (design 14.12, additions 7 and 8).
 *
 *   node tests/desk-sync-moments.mjs
 *
 * Headless Chrome on the built engine page and the shipped sample, under a stand-in host that answers the sign-in and the store's
 * view as the shell would (shell/sync/store.cjs storeRow), and keeps what was said; node for the shell's pure halves.
 *   c8p the conflict's notice names each reply the sync kept a version of, a button on each that takes it and then says which is in use, a long name cut by a fade
 *   c8q every version kept has its line, in a list that scrolls
 *   c8r a refused press, a removal, a catalog not loaded and a category each say so, a link stands with its reply, what has no name has no button
 *   c8t a version chosen on another computer is not said to be the newer one
 *   c9a the first sign-in that made the store: one bubble, from the account button, in the copywriter's words, asking nothing; told
 *       to the shell once; never again, after more views or after Dismiss
 *   c9b the same while the account panel is open: nothing until the panel closes, then the one bubble
 *   c9c a second computer, and a desk that has said it already: no bubble
 *   c9h the first sign-in under a policy holding the switch: the first sentence alone
 *   c9d firstSay: "on" only at the first look with sync on that made the store
 *   m1  the Account row in its three states, the reason behind a press, the switch only where it acts, held by policy fixed with its lock
 *   m2  Off is this computer, at once and with no bubble; Delete the synced copy asks once (Delete, Cancel filled and last) and goes to the
 *       shell as everywhere; Escape and Cancel change nothing; On goes at once, unasked
 *   m6  a row waiting for a sign-in in the browser carries Sign in again beside its reason, which opens the account's own sign-in
 *   m3  the row, the reason and the confirmation in Polish
 *   r1  storeRow's line for each state
 *   c9e no question about whose the desk is, wherever it might have stood: the account button, the row, a view that waits
 *   c9f the set-aside that did not finish: the row says Not syncing, its reason behind the press, no button to decide anything
 *   RETIRED (the owner dropped the set-aside notice): c9g, the second c9h (beside #eSyncChoiceNote), c9i, c9j, c9k, and plants p c9g, p c9i, p c9j, p c9k
 *   c9s an aside "start" or "kept" shows no bubble and tells the shell it was handled (storeSaid called)
 * Plants: the page's word to the shell that it showed the bubble taken out (c9a red: said again after Dismiss); firstSay saying at a
 * look that did not make the store (c9d red).
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import { createRequire } from "node:module";
/* A day of this year carries no year; one of another does. */
const Y26 = new Date().getFullYear() === 2026 ? "" : " 2026";
const require = createRequire(import.meta.url);
const E = require("./engine.js");
const { seatedView } = require("./seat-page.js");
const puppeteer = require("puppeteer-core");

const PRIO = E.belowNormal();
console.log("       this run at " + (PRIO.below ? "below-normal" : "priority " + PRIO.priority) + " priority");

let fails = 0, checks = 0, skipped = 0;
const check = (ok, what, detail) => {
  checks++;
  console.log((ok ? "  ok   " : "  FAIL ") + what + (ok || detail === undefined ? "" : ": " + JSON.stringify(detail)));
  if (!ok) fails++;
};
const skip = what => { skipped++; console.log("  SKIP " + what); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const EXPECTED = 50;
const PLANTS_OFF = process.env.ETIUDA_PLANTS === "off";
const STORE = path.join(E.ROOT, "shell", "sync", "store.cjs");
const sha = f => crypto.createHash("sha256").update(fs.readFileSync(f)).digest("hex");

const lab = fs.mkdtempSync(path.join(os.tmpdir(), "etiuda-sync-moments-"));
const PAGE = fs.readFileSync(E.ENGINE_PATH, "utf8");
fs.writeFileSync(path.join(lab, "etiuda.html"), PAGE);
const SEED_CATALOG = fs.readFileSync(path.join(E.ROOT, "shell", "sample-catalog.ec"), "utf8");
const urlOf = name => "file:///" + path.join(lab, name).replace(/\\/g, "/");
let browser = null;

const KEYRING_PL = "Przenoszenie własnych katalogów, zmian i ustawień na inne komputery wymaga magazynu kluczy, a na tym komputerze żaden nie jest otwarty. "
  + "Po zainstalowaniu lub odblokowaniu GNOME Keyring albo Portfela KDE i ponownym otwarciu programu będzie to możliwe.";
const SAID_EN = "Your catalogs, edits and settings now follow you to every computer you sign in on. You can turn this off in Account.";
const ON = { shown: true, line: "on", on: true, held: false, why: "", since: 0, say: "" };

async function boot({ lang = "en", theme = "light", page: name = "etiuda.html", view = ON, width = 1280, height = 860 } = {}) {
  const page = await browser.newPage();
  await page.setViewport({ width, height, deviceScaleFactor: 1 });
  const seat = seatedView({ offered: ["microsoft", "google"], signedIn: "microsoft" });
  await page.evaluateOnNewDocument((lang, theme, view, seat) => {
    try {
      for (const [k, v] of [["eTourDone_v3", "1"], ["eTourInvite_v3", "1"], ["eFirstSigninSeen", "1"], ["eAgent", "Bench Agent"], ["eNameAsked", "1"],
        ["eTheme", theme], ["eUiLang", lang], ["eStill", "1"], ["eRail", "1"]]) localStorage.setItem(k, v);
    } catch (e) {}
    /* The shell's store as the page sees it: the view, what was said, the switch's presses. */
    window.__st = { view: view, said: 0, sets: [], openAsideCalls: [], openAsideResult: true, tell: null };
    window.__sgn = Object.assign({}, seat);
    window.E_HOST = {
      signinState: () => window.__sgn,
      onSignin: fn => { window.__sgnTell = fn; },
      storeState: () => window.__st.view,
      storeSaid: () => { window.__st.said++; window.__st.view = Object.assign({}, window.__st.view, { say: "", aside: "" }); },
      storeOpened: drawn => { window.__st.opened = (window.__st.opened || 0) + 1; window.__st.drawn = drawn; },
      catalogFiles: async () => window.__st.files || [],
      storeKept: () => JSON.parse(JSON.stringify(window.__st.kept || [])),
      /* The shell's answer to a press: the version it replaced is the one listed from now. */
      storeOther: (item, by, t) => { (window.__st.others = window.__st.others || []).push([item, by, t]); if (window.__st.refuse) return false;
        (window.__st.kept || []).forEach(v => { if (v.item === item) { v.t = t + 1; v.newer = !v.newer; v.older = v.newer; } }); return true; },
      storeSet: async w => { window.__st.sets.push(w); return null; },
      openSetAside: async (...args) => { window.__st.openAsideCalls.push(args); return window.__st.openAsideResult; },
      signIn: async id => { window.__st.sets.push("signin:" + id); return null; },
      onStore: fn => { window.__st.tell = fn; },
    };
  }, lang, theme, view, seat);
  await E.seedCatalog(page, SEED_CATALOG);
  await page.goto(urlOf(name), { waitUntil: "load", timeout: 60000 });
  await page.waitForFunction(() => !!document.getElementById("ecYes") || document.querySelectorAll("#list .card").length > 0, { timeout: 30000 });
  if (await page.$("#ecYes")) await page.click("#ecYes");
  await page.waitForFunction(() => document.querySelectorAll("#list .card").length > 0 && !document.getElementById("ecYes")
    && !document.querySelector(".e-launch-veil"), { timeout: 30000 });
  await page.evaluate(() => { document.documentElement.classList.add("e-still"); });
  await page.evaluate(MEASURE);
  return page;
}

/* The measure of desk-bubbles-origin: the pointer's point within the control's span, no further than the gap from its edge. */
const MEASURE = String.raw`window.__bubAt = function(bub, ctl){
  if(!bub) return {why:"no bubble"};
  const side=bub.getAttribute("data-side");
  const tip=bub.querySelector(":scope > .bub-tip");
  if(!tip || !tip.getClientRects().length) return {why:"no pointer", side:side};
  if(!ctl || !ctl.getClientRects().length) return {why:"no control on screen", side:side};
  const t=tip.getBoundingClientRect(), c=ctl.getBoundingClientRect();
  let perp, along, lo, hi;
  if(side==="below"){ perp=t.top-c.bottom; along=t.left+t.width/2; lo=c.left; hi=c.right; }
  else if(side==="above"){ perp=c.top-t.bottom; along=t.left+t.width/2; lo=c.left; hi=c.right; }
  else if(side==="right"){ perp=t.left-c.right; along=t.top+t.height/2; lo=c.top; hi=c.bottom; }
  else if(side==="left"){ perp=c.left-t.right; along=t.top+t.height/2; lo=c.top; hi=c.bottom; }
  else return {why:"side "+side};
  const b=bub.getBoundingClientRect(), shown=b.top>=-1 && b.left>=-1 && b.bottom<=innerHeight+1 && b.right<=innerWidth+1;
  return {ok:shown && perp>=-2 && perp<=11 && along>=lo-0.5 && along<=hi+0.5, side:side, perp:Math.round(perp*10)/10};
};
window.__shown = function(){
  return [...document.querySelectorAll(".bub")].filter(b=>b.getClientRects().length && !b.closest("#tourRoot") && !b.closest(".e-gone"))
    .map(b=>b.id||b.className);
};`;

/* What the page shows after the store's view `view` is told; `tells` times. */
async function tell(page, view, tells = 1) {
  await page.evaluate((view, tells) => { if (view) window.__st.view = view; for (let i = 0; i < tells; i++) window.__st.tell && window.__st.tell(); }, view, tells);
  await sleep(450);
  return page.evaluate(() => {
    const b = document.getElementById("eSyncSaid");
    const modal = !!document.querySelector("dialog[open], .modal.on, #modal:not([hidden])");
    return { shown: window.__shown(), said: window.__st.said, modal, text: b ? b.textContent.replace(/Close$/, "").trim() : "",
      buttons: b ? [...b.querySelectorAll("button")].map(x => x.textContent) : [], fields: b ? b.querySelectorAll("input,select,textarea").length : 0,
      bold: b ? b.querySelectorAll("b,strong").length : 0, weight: b ? getComputedStyle(b.querySelector("p")).fontWeight : "",
      at: b ? window.__bubAt(b, document.getElementById("signinBtn")) : null };
  });
}

/* The Account row as drawn: its title, the state it says, whether a press opens its reason, the control beside it and whether the delete
   button stands there. */
const rowOf = page => page.evaluate(() => {
  const r = document.querySelector('#setBody [data-row="sync"]');
  if (!r) return null;
  const ctl = r.querySelector(".set-ctl"), btns = [...r.querySelectorAll(".set-seg button")], acts = [...ctl.querySelectorAll("button:not(.set-seg button)")];
  const st = r.querySelector(".sx-state"), why = r.querySelector('[data-sync-act="why"]');
  return { title: (r.querySelector(".set-label") || {}).firstChild ? r.querySelector(".set-label").firstChild.textContent : "", state: st ? st.textContent : "", kind: st ? st.dataset.syncState : "",
    why: !!why, whyLabel: why ? why.textContent : "", del: !!r.querySelector('[data-sync-act="delete"]'), delLabel: (r.querySelector('[data-sync-act="delete"]') || {}).textContent || "",
    delPlace: (() => { const d = r.querySelector('[data-sync-act="delete"]'); if (!d) return ""; const sr = st.getBoundingClientRect(), dr = d.getBoundingClientRect(), look = e => { const c = getComputedStyle(e); return [c.fontSize, c.fontWeight, c.color, c.textDecorationLine, c.backgroundColor, c.borderTopWidth].join(" "); };
      return (r.querySelector(".set-ctl").contains(d) ? "in the control" : dr.top >= sr.bottom - 1 ? "under the state" : "beside the state") + (why && look(d) !== look(why) ? ", not Details' look" : d.tagName === "BUTTON" && d.classList.contains("btn") ? ", a full button" : ""); })(),
    ctl: !btns.length ? (acts.length ? "button:" + acts.map(b => b.textContent).join("|") : "none") : btns.every(b => b.disabled) && r.querySelector(".sgn-lock") ? "fixed" : btns.some(b => b.disabled) ? "half" : "switch",
    on: (r.querySelector(".set-seg button.on") || {}).textContent || "" };
});
/* The reason behind the press: the bubble's text and whether its pointer is on the button, read after pressing it; the press again takes it away. */
async function whyOf(page) {
  await page.evaluate(() => document.querySelector('#setBody [data-sync-act="why"]').click());
  await sleep(220);
  const got = await page.evaluate(() => {
    const b = document.getElementById("eSyncWhy"), btn = document.querySelector('#setBody [data-sync-act="why"]');
    return { text: b ? b.querySelector("p").textContent : null, at: b ? window.__bubAt(b, btn) : null, weight: b ? getComputedStyle(b.querySelector("p")).fontWeight : "", bold: b ? b.querySelectorAll("b,strong").length : 0,
      pressed: btn ? btn.getAttribute("aria-expanded") : "" };
  });
  await page.evaluate(() => document.querySelector('#setBody [data-sync-act="why"]').click());
  await sleep(120);
  got.gone = await page.evaluate(() => !document.getElementById("eSyncWhy"));
  return got;
}
/* The row where sync is not running: [what, view, the reason English, the reason Polish, control, provider]; the reason is behind the press and
   "" where the state says it all; {TIME} is read from the page's own clock. */
const AT = Date.UTC(2026, 10, 16, 13, 7, 41);
const TRUE_LINES = [
  ["a try set, the service not reached", { line: "again", why: "unreached", at: AT }, "Sync paused: this computer cannot reach our service. Retries at {TIME}.",
    "Synchronizacja wstrzymana: ten komputer nie może połączyć się z naszą usługą. Ponowna próba nastąpi o {TIME}.", "switch"],
  ["a try set, the relay not reached", { line: "again", why: "relay", at: AT }, "Sync paused: this computer cannot reach our service. Retries at {TIME}.",
    "Synchronizacja wstrzymana: ten komputer nie może połączyć się z naszą usługą. Ponowna próba nastąpi o {TIME}.", "switch"],
  ["a try set, the service busy", { line: "again", why: "rate", at: AT }, "Sync paused: our service is busy. Retries at {TIME}.",
    "Synchronizacja wstrzymana: nasza usługa jest teraz zajęta. Ponowna próba nastąpi o {TIME}.", "switch"],
  ["a try set, its time not told", { line: "again", why: "unreached" }, "Sync paused: this computer cannot reach our service. Retries automatically.",
    "Synchronizacja wstrzymana: ten komputer nie może połączyć się z naszą usługą. Ponowna próba nastąpi automatycznie.", "switch"],
  ["the tries spent, the service busy", { line: "spent", why: "rate" }, "Sync paused: our service is busy. Retries on next start and daily.",
    "Synchronizacja wstrzymana: nasza usługa jest teraz zajęta. Ponowna próba nastąpi przy następnym uruchomieniu i codziennie.", "switch"],
  ["a new store under policy", { line: "anew", held: true }, "Turned off everywhere from another computer. Your organisation keeps sync on for this computer, so a new synced copy starts from what is on it.",
    "Wyłączona wszędzie z innego komputera. Organizacja utrzymuje synchronizację na tym komputerze, więc nowa zsynchronizowana kopia powstaje z jego zawartości.", "fixed"],
  ["signing in refused", { line: "signin-refused" }, "Sync paused while sign-in is refused.",
    "Synchronizacja wstrzymana z powodu odrzuconego logowania.", "switch"],
  ["a lapse under three days", { line: "lapsed" }, "Sync paused while offline. Resumes when connected.",
    "Synchronizacja wstrzymana z powodu braku połączenia. Zostanie wznowiona po połączeniu.", "switch"],
  ["the dated pause", { line: "paused", since: Date.UTC(2026, 10, 11, 12) }, "Paused since 11 Nov" + Y26 + ". It resumes when this computer reaches our service.",
    "Wstrzymana od 11 lis" + Y26 + ". Zostanie wznowiona, gdy komputer połączy się z naszą usługą.", "switch"],
  ["a look running, the first", { line: "first" }, "", "", "switch"],
  ["a look running, after one had sync on", { line: "checking" }, "", "", "switch"],
  ["no look yet in this run", { line: "unconnected" }, "Not connected yet. Sync starts once this computer reaches our service.",
    "Jeszcze bez połączenia. Synchronizacja ruszy, gdy komputer połączy się z naszą usługą.", "switch"],
  ["no look yet in this run, one had sync on before", { line: "resuming" }, "", "", "switch"],
  ...[["signin", "a fresh sign-in"], ["store", "the store"], ["relay", "the relay"]].map(([why, by]) => ["refused for " + by, { line: "refused", why },
    "Sync paused: our service turned down this computer's last request. Retries on next start and daily.",
    "Synchronizacja wstrzymana: nasza usługa odrzuciła ostatnią prośbę tego komputera. Ponowna próba nastąpi przy następnym uruchomieniu i codziennie.", "switch"]),
  ["unavailable, nothing sealed on this computer", { line: "unavailable", why: "" }, "Not available on this account: this computer cannot keep it locked for this Windows account.",
    "Niedostępna na tym koncie: ten komputer nie może przechowywać jej zamkniętej dla tego konta Windows.", "none"],
];
/* m4: every row of TRUE_LINES drawn in English (light) and Polish (dark); answers what differed. Each says Not syncing (Syncing for a look
   running or a new store under policy), its reason behind the press where it has one, and offers the delete only beside an On switch. */
async function trueLines(pageName) {
  const bad = [];
  for (const [lang, theme] of [["en", "light"], ["pl", "dark"]]) {
    const page = await boot({ page: pageName, lang, theme, view: ON });
    try {
      for (const [name, part, en, pl, ctl, provider] of TRUE_LINES) {
        const view = Object.assign({}, ON, part);
        const time = await page.evaluate((v, p, lang) => {
          window.__sgn.signedIn = p; window.__st.view = v; openSettings("account");
          return v.at ? new Date(v.at).toLocaleTimeString(lang === "pl" ? "pl-PL" : "en-GB", { hour: "2-digit", minute: "2-digit" }) : "";
        }, view, provider || "microsoft", lang);
        await sleep(120);
        const r = await rowOf(page), want = (lang === "pl" ? pl : en).split("{TIME}").join(time);
        const title = lang === "pl" ? "Synchronizacja między komputerami" : "Sync across computers";
        const kind = ["first", "checking", "resuming", "anew"].indexOf(part.line) >= 0 ? "syncing" : "stopped";
        const words = lang === "pl" ? (kind === "syncing" ? "Synchronizacja działa" : "Synchronizacja nie działa") : (kind === "syncing" ? "Syncing" : "Not syncing");
        const got = r && r.why ? (await whyOf(page)).text : "";
        if (!r || r.title !== title || r.kind !== kind || r.state !== words || r.why !== !!want || got !== (want || "") || r.ctl !== ctl) bad.push({ lang, name, got: r && { state: r.state, why: got, ctl: r.ctl }, want });
      }
    } finally { await page.close(); }
  }
  return bad;
}

/* What the row says where it waits for a sign-in in the browser: the keys held back, an Off not yet everywhere, the keys replaced elsewhere. */
const AGAIN_SAID = {
  "refused/browser": { en: "Sync starts after you sign in again in the browser. Changes made here meanwhile are kept, and are sent then.",
    pl: "Synchronizacja ruszy po ponownym zalogowaniu się w przeglądarce. Zmiany wprowadzone tu w tym czasie zostają i zostaną wtedy wysłane." },
  "marking/browser": { en: "Off on this computer. To end sync on your other computers too, sign in again in the browser.",
    pl: "Wyłączona na tym komputerze. Aby zakończyć synchronizację także na pozostałych komputerach, należy zalogować się ponownie w przeglądarce." },
  "refused/replaced": { en: "The keys to your synced copy were replaced on another computer. Sign in again in the browser to go on syncing. Changes made here that were not yet sent are kept, and are sent afterwards.",
    pl: "Klucze do zsynchronizowanej kopii zostały wymienione na innym komputerze. Aby synchronizacja działała dalej, należy zalogować się ponownie w przeglądarce. Zmiany wprowadzone tutaj, a jeszcze niewysłane, zostają i zostaną wysłane po zalogowaniu." },
};
/* m6, answering what differed: each line that waits for a sign-in in the browser, its button, and one press. */
async function againRow(pageName) {
  const bad = [];
  for (const [lang, theme, label] of [["en", "light", "Sign in again"], ["pl", "dark", "Zaloguj się ponownie"]]) for (const part of [{ line: "refused" }, { line: "marking", on: false }, { line: "refused", why: "replaced" }]) {
    const page = await boot({ page: pageName, lang, theme, view: Object.assign({}, ON, { why: "browser" }, part) });
    try {
      const read = () => page.evaluate(() => {
        const b = document.querySelector('#setBody [data-row="sync"] [data-e-open="signin"]');
        return { label: b ? b.textContent : "", provider: b ? b.getAttribute("data-e-provider") : "", sets: window.__st.sets.slice() };
      });
      await page.evaluate(() => openSettings("account"));
      await sleep(150);
      const shown = await read(), r = await rowOf(page), reason = r && r.why ? (await whyOf(page)).text : "";
      await page.evaluate(() => document.querySelector('#setBody [data-row="sync"] [data-e-open="signin"]').click());
      await sleep(150);
      const pressed = await read();
      await page.evaluate(v => { window.__st.view = v; openSettings("account"); }, Object.assign({}, ON, part, { why: part.line === "marking" ? "unreached" : "relay" }));
      await sleep(150);
      const other = await read();
      if (shown.label !== label || shown.provider !== "microsoft" || shown.sets.length || !reason || reason !== AGAIN_SAID[part.line + "/" + (part.why || "browser")][lang] || pressed.sets.join() !== "signin:microsoft" || other.label) bad.push({ lang, part, shown, reason, pressed, other });
    } finally { await page.close(); }
  }
  return bad;
}

/* c9h: the same first sign-in where policy holds the switch: the line's first sentence alone, nothing said of turning it off. */
async function firstSigninHeld(pageName) {
  const page = await boot({ page: pageName, view: Object.assign({}, ON, { held: true }) });
  try {
    const one = await tell(page, Object.assign({}, ON, { held: true, say: "on" }));
    const want = SAID_EN.slice(0, SAID_EN.indexOf(". ") + 1);
    if (one.shown.length !== 1 || one.text !== want) return "words: " + JSON.stringify(one.text);
    return "";
  } finally { await page.close(); }
}
/* c9a: the first sign-in. Answers what went wrong, or "" where all held. */
async function firstSignin(pageName) {
  const page = await boot({ page: pageName, view: ON });
  try {
    const before = await tell(page, null);
    if (before.shown.length) return "a bubble before anything was said: " + before.shown.join(",");
    const one = await tell(page, Object.assign({}, ON, { say: "on" }));
    if (one.shown.length !== 1 || one.shown[0] !== "eSyncSaid") return "not one bubble: " + JSON.stringify(one.shown);
    if (!one.at || !one.at.ok) return "not from the account button: " + JSON.stringify(one.at);
    if (one.text !== SAID_EN) return "words: " + one.text;
    if (one.bold || Number(one.weight) >= 600) return "bold: " + JSON.stringify({ bold: one.bold, weight: one.weight });
    if (one.fields || one.buttons.length !== 1 || one.buttons[0] !== "Close" || one.modal) return "asks something: " + JSON.stringify(one);
    const more = await tell(page, null, 2);
    if (more.shown.length !== 1 || more.said !== 1) return "after two more views: " + JSON.stringify({ shown: more.shown, said: more.said });
    await page.evaluate(() => document.querySelector("#eSyncSaid button").click());
    const after = await tell(page, null, 2);
    if (after.shown.length) return "said again after Dismiss: " + JSON.stringify(after.shown);
    return "";
  } finally { await page.close(); }
}

async function main() {
  browser = await puppeteer.launch({ executablePath: E.browserPath("chrome"), headless: true, args: ["--hide-scrollbars"], protocolTimeout: 120000 });

  const c9h = await firstSigninHeld("etiuda.html");
  check(!c9h, "c9h the first sign-in where policy holds the switch: the copywriter's first sentence alone, nothing of turning it off", c9h || undefined);
  const c9a = await firstSignin("etiuda.html");
  check(!c9a, "c9a the first sign-in that made the store: one bubble from the account button in the copywriter's words, asking nothing, told once, never again", c9a || undefined);

  /* c9b: the account panel open when the look answers. */
  {
    const page = await boot({ view: ON });
    await page.click("#signinBtn");
    await sleep(200);
    const open = await tell(page, Object.assign({}, ON, { say: "on" }));
    await page.click("#signinBtn");
    await sleep(100);
    const closed = await tell(page, null);
    await page.close();
    const ok = !open.shown.includes("eSyncSaid") && closed.shown.length === 1 && closed.shown[0] === "eSyncSaid" && closed.at && closed.at.ok && closed.said === 1;
    check(ok, "c9b with the account panel open, nothing until it closes, then the one bubble from the button", ok ? undefined : { open: open.shown, closed });
  }

  /* c9c: a second computer, and a start after it was said. */
  {
    const page = await boot({ view: ON });
    const second = await tell(page, ON, 3);
    await page.close();
    check(!second.shown.length && second.said === 0, "c9c a second computer (nothing to say) shows no bubble", second);
  }

  /* c9d: firstSay, the shell's half. */
  const firstSayHolds = ST => {
    const a = ST.firstSay(false, { state: "on", made: true }), b = ST.firstSay(false, { state: "on", made: false });
    const c = ST.firstSay(true, { state: "on", made: true }), d = ST.firstSay(false, { state: "unavailable", why: "keyring" });
    return a.say === "on" && a.told === true && b.say === "" && b.told === true && c.say === "" && d.say === "" && d.told === false;
  };
  const ST = require(STORE);
  check(firstSayHolds(ST), "c9d firstSay says \"on\" only at the first look with sync on that made the store");

  /* m1: the row in its three states, for each line of the shell: [what, view, the state said, the reason behind the press or "", the control, whether
     the delete button stands there]. */
  const LINES = [
    ["on", ON, "Syncing", "", "switch", true],
    ["a look running, the first", { ...ON, line: "first" }, "Syncing", "", "switch", false],
    ["a look running, after one had sync on", { ...ON, line: "checking" }, "Syncing", "", "switch", true],
    ["no look yet, one had sync on before", { ...ON, line: "resuming" }, "Syncing", "", "switch", true],
    ["off", { ...ON, line: "off", on: false }, "This computer only", "", "switch", false],
    ["off everywhere, the end still owed", { ...ON, line: "ending", on: false }, "This computer only", "Off everywhere. The synced copy is deleted as soon as this computer reaches our service.", "switch", false],
    ["off here, the mark not yet written", { ...ON, line: "marking", on: false, why: "refused" }, "This computer only", "Off on this computer, but not yet everywhere: our service turned down this computer's last request, so your other computers have not been told. Etiuda Desk tries again by itself.", "switch", false],
    ["org-off", { ...ON, line: "org-off", on: false, held: true, say: "" }, "This computer only", "Your organisation has not turned this on.", "none", false],
    ["unavailable, nothing sealed on this computer", { ...ON, line: "unavailable", why: "" }, "Not syncing", "Not available on this account: this computer cannot keep it locked for this Windows account.", "none", false],
    ["taken off the account's list", { ...ON, line: "removed", on: false, why: "other" }, "Not syncing", "This computer no longer syncs: sync was turned off for it on another of this account's computers. What it already holds stays readable here. Turning sync on here again brings it back.", "switch", false],
    ["the set-aside did not finish", { ...ON, line: "ask", on: false }, "Not syncing", "Account sync did not complete. Etiuda Desk retries on next start and daily.", "none", false],
    ["conflict", { ...ON, line: "conflict" }, "Syncing", "Changed on two computers. The newer change is in use.", "switch", true],
    ["paused", { ...ON, line: "paused", since: Date.UTC(2026, 10, 11, 12) }, "Not syncing", "Paused since 11 Nov" + Y26 + ". It resumes when this computer reaches our service.", "switch", true],
    ["the store's room full", { ...ON, line: "full" }, "Not syncing", "Sync is full, so new changes stay on this computer until something is removed.", "switch", true],
    ["no seat", { ...ON, line: "noseat" }, "Not syncing", "Sync paused until this account holds a seat.", "switch", true],
    ["held on", { ...ON, held: true }, "Syncing", "", "fixed", false],
  ];
  const rowStates = async pageName => {
    const page = await boot({ page: pageName, view: ON });
    const bad = [];
    for (const [name, view, state, reason, ctl, del] of LINES) {
      await page.evaluate(v => { window.__st.view = v; openSettings("account"); }, view);
      await sleep(120);
      const r = await rowOf(page);
      const got = r && r.why ? await whyOf(page) : null;
      if (!r || r.title !== "Sync across computers" || r.state !== state || r.why !== !!reason || r.ctl !== ctl || r.del !== del || (del && r.delPlace !== "under the state") || (ctl === "switch" && r.on !== (view.on ? "On" : "Off"))
        || (reason && (!got || got.text !== reason || !got.at || !got.at.ok || !got.gone || got.bold || got.pressed !== "true"))) bad.push({ name, r, got });
    }
    /* Signed out: no row. */
    await page.evaluate(() => { window.__st.view = { shown: false }; openSettings("account"); });
    await sleep(120);
    if (await rowOf(page)) bad.push({ name: "not shown", r: "a row" });
    await page.close();
    return bad;
  };
  {
    const bad = await rowStates("etiuda.html");
    check(!bad.length, "m1 the row in three states (Syncing, Not syncing, This computer only), the reason behind a press in the regular weight under a pointer on its button, the switch only where it acts, the delete a quiet text act under the state line in Details' look and only while syncing, fixed with the lock where policy holds it", bad.length ? bad : undefined);

    /* m2: Off is this computer, at once; the delete asks once. */
    const page = await boot({ view: ON });
    const open = async () => {
      await page.evaluate(() => { window.__st.view = { shown: true, line: "on", on: true, held: false, why: "", since: 0, say: "" }; openSettings("account"); });
      await sleep(150);
    };
    const m2bad = [];
    await open();
    await page.evaluate(() => document.querySelector('#setBody .set-seg[data-seg="sync"] button[data-val="off"]').click());
    await sleep(300);
    const off = await page.evaluate(() => ({ bubbles: window.__shown(), sets: window.__st.sets.slice() }));
    if (off.bubbles.length || JSON.stringify(off.sets) !== JSON.stringify(["here"])) m2bad.push({ off });
    await page.evaluate(() => { window.__st.sets.length = 0; });
    await open();
    await page.evaluate(() => document.querySelector('#setBody [data-sync-act="delete"]').click());
    await sleep(450);
    const ask = async () => page.evaluate(() => {
      const b = document.getElementById("eSyncDelete"), ctl = document.querySelector('#setBody [data-sync-act="delete"]');
      return { b: !!b, at: b ? window.__bubAt(b, ctl) : null, title: b ? b.querySelector("h3").textContent : "", text: b ? b.querySelector("p").textContent : "", weight: b ? getComputedStyle(b.querySelector("p")).fontWeight : "",
        buttons: b ? [...b.querySelectorAll(".tour-actions button")].map(x => x.textContent + (x.classList.contains("primary") ? "*" : "")) : [], focus: document.activeElement && document.activeElement.id,
        on: (document.querySelector('#setBody .set-seg[data-seg="sync"] button.on') || {}).textContent, sets: window.__st.sets.slice() };
    });
    const a = await ask();
    if (!a.b || !a.at || !a.at.ok || a.title !== "Delete the synced copy?" || a.text !== "The synced copy on our service is deleted, and so is its key. Each computer keeps what it has. A computer signed in later starts without it, unless another computer still syncs. A reply deleted while sync is off may come back once sync is on again. If it does, delete it once more."
      || JSON.stringify(a.buttons) !== JSON.stringify(["Confirm", "Cancel*"]) || a.focus !== "eSyncStay" || a.on !== "On" || a.sets.length || a.weight === "700") m2bad.push({ asked: a });
    await page.keyboard.press("Escape");
    await sleep(200);
    const esc = await ask();
    if (esc.b || esc.on !== "On" || esc.sets.length) m2bad.push({ escape: esc });
    await page.evaluate(() => document.querySelector('#setBody [data-sync-act="delete"]').click());
    await sleep(300);
    await page.evaluate(() => document.getElementById("eSyncStay").click());
    await sleep(150);
    const cancel = await ask();
    if (cancel.b || cancel.sets.length) m2bad.push({ cancel });
    await page.evaluate(() => document.querySelector('#setBody [data-sync-act="delete"]').click());
    await sleep(300);
    await page.evaluate(() => document.getElementById("eSyncDel").click());
    await sleep(200);
    const gone = await ask();
    if (gone.b || JSON.stringify(gone.sets) !== JSON.stringify(["everywhere"])) m2bad.push({ delete: gone });
    await page.evaluate(() => { window.__st.sets.length = 0; window.__st.view = Object.assign({}, window.__st.view, { line: "off", on: false }); openSettings("account"); });
    await sleep(150);
    const noDel = await page.evaluate(() => !document.querySelector('#setBody [data-sync-act="delete"]'));
    await page.evaluate(() => document.querySelector('#setBody .set-seg[data-seg="sync"] button[data-val="on"]').click());
    await sleep(300);
    const sets = await page.evaluate(() => ({ sets: window.__st.sets.slice(), b: window.__shown().length > 0 }));
    if (!noDel || sets.sets.join() !== "on" || sets.b) m2bad.push({ presses: sets, noDel });
    await page.close();
    check(!m2bad.length, "m2 Off is this computer, at once, with no bubble; Delete the synced copy asks once (Delete, Cancel filled and last), Escape and Cancel change nothing, Delete reaches the shell as everywhere; On reaches it at once", m2bad.length ? m2bad : undefined);
  }

  /* m3: Polish. */
  {
    const page = await boot({ lang: "pl", theme: "dark", view: ON });
    await page.evaluate(() => { window.__st.view = { shown: true, line: "unavailable", on: true, held: false, why: "", since: 0, say: "" }; openSettings("account"); });
    await sleep(150);
    const r1 = await rowOf(page), w1 = r1 && r1.why ? await whyOf(page) : null;
    await page.evaluate(() => { window.__st.view = { shown: true, line: "on", on: true, held: false, why: "", since: 0, say: "" }; openSettings("account"); });
    await sleep(150);
    const r2 = await rowOf(page);
    await page.evaluate(() => document.querySelector('#setBody [data-sync-act="delete"]').click());
    await sleep(400);
    const q = await page.evaluate(() => { const b = document.getElementById("eSyncDelete"); return b ? [b.querySelector("h3").textContent, b.querySelector("p").textContent, ...[...b.querySelectorAll("button")].map(x => x.textContent)] : []; });
    const said = await tell(page, { shown: true, line: "on", on: true, held: false, why: "", since: 0, say: "on" });
    await page.evaluate(() => { const b = document.getElementById("eSyncSaid"); if (b) b.remove(); });
    const alone = await tell(page, { shown: true, line: "unavailable", on: true, held: false, why: "keyring", since: 0, say: "keyring" });
    await page.close();
    const want = ["Usunąć zsynchronizowaną kopię?", "Zsynchronizowana kopia w naszej usłudze zostanie usunięta, a razem z nią jej klucz. Każdy komputer zachowa to, co ma. Komputer zalogowany później zacznie bez niej, chyba że inny komputer nadal ją synchronizuje. Odpowiedź usunięta przy wyłączonej synchronizacji może wrócić po jej ponownym włączeniu. Wtedy wystarczy usunąć ją jeszcze raz.", "Potwierdź", "Anuluj"];
    const ok = r1 && r1.title === "Synchronizacja między komputerami" && r1.state === "Synchronizacja nie działa" && r1.whyLabel === "Szczegóły"
      && w1 && w1.text === "Niedostępna na tym koncie: ten komputer nie może przechowywać jej zamkniętej dla tego konta Windows."
      && r2 && r2.state === "Synchronizacja działa" && !r2.why && r2.delLabel === "Usuń zsynchronizowaną kopię"
      && JSON.stringify(q) === JSON.stringify(want)
      && said.text.replace(/Zamknij$/, "").trim() === "Własne katalogi, zmiany i ustawienia będą teraz dostępne na każdym komputerze, na którym nastąpi zalogowanie. Można to wyłączyć w Koncie."
      && alone.text.replace(/Zamknij$/, "").trim() === KEYRING_PL;
    check(ok, "m3 the row, its reason, the confirmation and both bubbles (said once, and not available standing alone) in Polish", ok ? undefined : { r1, w1, r2, q, said: said.text, alone: alone.text });
  }

  /* m4: the row's true lines where sync is not running, each in the copywriter's words in English and Polish, {TIME} the page's own clock
     reading of the try's time; with the switch, or what stands in its place. */
  const m4 = await trueLines("etiuda.html");
  check(!m4.length, "m4 the row where sync is not running, in English and Polish: its state, its reason behind the press, the switch or its stand-in beside each", m4.length ? m4 : undefined);

  /* m6: the row waits for a sign-in in the browser: Sign in again stands under its state, in English and Polish, and one press asks the shell for
     that sign-in with the account's own provider; a row that waits for anything else carries none. */
  const m6 = await againRow("etiuda.html");
  check(!m6.length, "m6 a row waiting for a sign-in in the browser, sync paused or an Off not yet everywhere: Sign in again (EN, PL), nothing asked on showing, one press opening the account's sign-in, and no such button on any other reason", m6.length ? m6 : undefined);

  /* c9e: no question about whose the desk is, wherever it might have stood: nothing on the account button, in either language, with the
     account panel shut or open, and no Decide button on the row; a desk that waits (the set-aside did not finish) shows no bubble at all. */
  const ASK = { shown: true, line: "ask", on: false, held: false, why: "", since: 0, say: "" };
  {
    const bad = [];
    for (const [lang, theme, noun] of [["en", "light", "Decide…"], ["pl", "dark", "Zdecyduj…"]]) {
      const page = await boot({ lang, theme, view: ON });
      try {
        await tell(page, ASK, 2);
        const bubbles = await page.evaluate(() => window.__shown());
        const asked = await page.evaluate(() => !!document.getElementById("eSyncWhose") || /Is what is on this desk yours|należy do tego konta/.test(document.body.textContent));
        await page.evaluate(() => openSettings("account"));
        await sleep(150);
        const row = await page.evaluate(noun => { const r = document.querySelector('#setBody [data-row="sync"]');
          return r ? { decide: !!r.querySelector('[data-sync-act="decide"]') || [...r.querySelectorAll("button")].some(b => b.textContent === noun), seg: !!r.querySelector(".set-seg") } : null; }, noun);
        if (bubbles.length || asked || !row || row.decide || row.seg) bad.push({ lang, bubbles, asked, row });
      } finally { await page.close(); }
    }
    check(!bad.length, "c9e no question about whose the desk is: no bubble from the account button, no Decide button, no switch while the set-aside waits (EN & PL)", bad.length ? bad : undefined);
  }

  /* c9f: the set-aside that did not finish ("ask" now means that): the row says Not syncing, the reason is behind the press (EN light & PL dark),
     Escape closes it, and nothing on the row answers anything. */
  {
    const bad = [];
    for (const [lang, theme, state, reason] of [
      ["en", "light", "Not syncing", "Account sync did not complete. Etiuda Desk retries on next start and daily."],
      ["pl", "dark", "Synchronizacja nie działa", "Synchronizacja konta nie została ukończona. Ponowna próba nastąpi przy następnym uruchomieniu i codziennie."]]) {
      const page = await boot({ lang, theme, view: ASK });
      try {
        await page.evaluate(() => openSettings("account"));
        await sleep(150);
        const row = await rowOf(page);
        await page.evaluate(() => document.querySelector('#setBody [data-sync-act="why"]').click());
        await sleep(250);
        const open = await page.evaluate(() => { const b = document.getElementById("eSyncWhy"); return b ? b.querySelector("p").textContent : null; });
        await page.keyboard.press("Escape");
        await sleep(200);
        const shut = await page.evaluate(() => ({ b: !!document.getElementById("eSyncWhy"), settings: !!document.getElementById("setBody"), answers: window.__st.sets.length }));
        if (!row || row.state !== state || !row.why || row.ctl !== "none" || row.del || open !== reason || shut.b || shut.answers) bad.push({ lang, row, open, shut });
      } finally { await page.close(); }
    }
    check(!bad.length, "c9f the set-aside that did not finish: the row says Not syncing, its reason behind the press, Escape closes it, no control answers anything (EN & PL)", bad.length ? bad : undefined);
  }

  /* RETIRED (the owner dropped the set-aside notice): c9g, the second c9h (beside #eSyncChoiceNote), c9i, c9j, c9k. */

  /* c9s: an aside "start" or "kept" shows no bubble and tells the shell it was handled (storeSaid called). */
  {
    const bad = [];
    for (const [aside, lang, theme] of [["start", "en", "light"], ["kept", "pl", "dark"]]) {
      const p = await boot({ lang, theme, view: ON });
      try {
        await tell(p, Object.assign({}, ON, { aside }));
        const got = await p.evaluate(() => ({
          shown: window.__shown(),
          note: !!document.getElementById("eSyncChoiceNote"),
          said: window.__st.said,
        }));
        if (got.shown.length || got.note || got.said !== 1) bad.push({ aside, lang, got });
      } finally { await p.close(); }
    }
    check(!bad.length, "c9s an aside start or kept shows no bubble and tells the shell it was handled (storeSaid called)", bad.length ? bad : undefined);
  }

  /* c8p, c8q and c8r: the lines under the conflict's sentence, from the versions the shell lists. */
  const noticeOf = async (make, arg, lang) => {
    const p = await boot({ lang, view: Object.assign({}, ON, { line: "conflict" }) });
    const made = await p.evaluate("(" + make + ")(" + JSON.stringify(arg === undefined ? null : arg) + ")");
    await p.evaluate(() => openSettings("account"));
    await sleep(120);
    await p.click('#setBody [data-sync-act="why"]');
    await sleep(350);
    const read = () => p.evaluate(() => {
      const b = document.getElementById("eSyncWhy");
      if (!b) return null;
      const ul = b.querySelector(".e-sync-kept");
      return { head: b.querySelector("p").textContent, names: [...b.querySelectorAll(".e-sync-name")].map(n => n.textContent), buttons: [...b.querySelectorAll("li button")].map(x => x.innerText.trim()),
        widths: [...new Set([...b.querySelectorAll("li button")].map(x => Math.round(x.getBoundingClientRect().width)))],
        notes: [...b.querySelectorAll("li")].map(li => [...li.querySelectorAll(".e-sync-note")].map(n => n.textContent).join(" | ")),
        cut: (b.querySelector(".e-sync-name") || { classList: { contains: () => false } }).classList.contains("is-cut"),
        scrolls: !!ul && ul.scrollHeight > ul.clientHeight + 1, fades: !!ul && ul.classList.contains("eh-more"),
        others: window.__st.others || [], opened: window.__st.opened || 0 };
    });
    return { p, made, read };
  };
  const replies = n => {
    const ids = cards.slice(0, n).map(c => c.id), at = "k:" + eLayer() + "Pack#";
    window.__st.kept = ids.map((id, i) => ({ item: at + "overrides/" + id, by: "k-a", t: 10 + i, value: JSON.stringify({ en: "older" }) }));
    findCard(ids[0]).t = "A title long enough to run well past the width that any bubble of this program is ever given on screen";
    return ids.map(id => cardTitle(findCard(id)));
  };
  const USE = "Use the other version", BACK = "Use the newer version", SAID = "Changed on two computers. The newer change is in use.";
  {
    const { p, made: names, read } = await noticeOf(String(replies), 2);
    const shown = await read();
    let pressed = null, twice = null;
    if (shown && shown.buttons.length === 2) {
      const at = "#eSyncWhy li:nth-child(2) button";
      await p.click(at); await sleep(200); pressed = await read();
      await p.click(at, { count: 2 }); await sleep(200); twice = await read();
    }
    await p.close();
    const ts = o => (o ? o.others.map(x => x[2]).join() : "");
    check(!!shown && JSON.stringify(shown.names) === JSON.stringify(names) && shown.buttons.join() === USE + "," + USE && shown.cut && shown.head.startsWith(SAID) && shown.notes.join("") === ""
      && ts(pressed) === "11" && pressed.buttons.join() === USE + "," + BACK && pressed.notes[1] === "Older version in use" && pressed.notes[0] === "" && pressed.head === "Changed on two computers."
      && ts(twice) === "11,12" && twice.buttons.join() === USE + "," + USE && twice.notes[1] === "" && twice.head.startsWith(SAID)
      && shown.widths.length === 1 && String(pressed.widths) === String(shown.widths) && String(twice.widths) === String(shown.widths),
      "c8p the conflict's notice names each reply with its own button, a long name cut by a fade; a press takes that one's version, the line says the older is in use and offers the newer, no button changing width; a double click presses once", { shown, pressed, twice });
  }
  {
    const many = await noticeOf(String(replies), 14), got = await many.read();
    await many.p.close();
    check(!!got && got.names.length === 14 && got.buttons.length === 14 && got.scrolls && got.fades,
      "c8q fourteen replies each have their line and button, in a list that scrolls and fades while more is below", got && { names: got.names.length, buttons: got.buttons.length, scrolls: got.scrolls, fades: got.fades });
  }
  {
    const { p, made, read } = await noticeOf(String(() => {
      const c = cards[0], away = eNsFor("away-id"), at = "k:" + eLayer();
      pack.customCats.uc_free = "Free shelf"; applyCatsToGlobal();
      window.__st.files = [{ id: "away-id", name: "billing.ec" }];
      window.__st.kept = [
        { item: at + "Pack#custom[]" + c.id, by: "k-a", t: 1, value: null, removed: true },
        { item: "k:" + away + "Pack#overrides/away-card", by: "k-a", t: 2, value: JSON.stringify(Object.assign({}, c, { id: "away-card" })) },
        { item: at + "LinksAside#" + c.id, by: "k-a", t: 3, value: "[]" },
        { item: at + "Pack#cat/" + c.c, by: "k-a", t: 4, value: JSON.stringify({ removedCats: true }) },
        { item: at + "Pack#cat/uc_free", by: "k-a", t: 5, value: null, removed: true },
        { item: at + "Pack#cat/uc_x", by: "k-a", t: 6, value: JSON.stringify({ customCats: "Returns desk" }) },
        { item: at + "RequestsAside", by: "k-a", t: 7, value: "[]" },
      ];
      return [cardTitle(c), CATS[c.c]];
    }));
    await sleep(200);
    const shown = await read();
    let refused = null, gone = null, cat = null;
    await p.evaluate(() => { window.__st.refuse = true; });
    await p.click("#eSyncWhy li:nth-child(1) button"); await sleep(200);
    refused = await read();
    await p.evaluate(() => { window.__st.kept = window.__st.kept.filter(v => v.t !== 1 && v.t !== 3); });
    await p.click("#eSyncWhy li:nth-child(1) button"); await sleep(200);
    gone = await read();
    /* A reply filed in the free category while the notice stands: the press finds it and writes nothing. */
    await p.evaluate(() => { window.__st.refuse = false; window.__st.others = []; cardCounts.uc_free = 1; });
    if (await p.$("#eSyncWhy li:nth-child(4) button")) { await p.click("#eSyncWhy li:nth-child(4) button"); await sleep(200); }
    const late = await read();
    const lateOthers = await p.evaluate(() => (window.__st.others || []).length);
    if (await p.$("#eSyncWhy li:nth-child(5) button")) { await p.click("#eSyncWhy li:nth-child(5) button"); await sleep(200); }
    cat = await p.evaluate(() => (window.__st.others || []).map(x => String(x[0]).split("#")[1]).join());
    cat = [lateOthers, late.buttons.length, late.notes[3], cat];
    await p.keyboard.press("Escape"); await sleep(150);
    const drawn = await p.evaluate(() => [...new Set((window.__st.drawn || []).map(v => v.t))].sort().join());
    await p.close();
    const NO = "The other version could not be used.", RM = "Using it removes the reply.", RMC = "Using it removes the category.";
    check(!!shown && JSON.stringify(shown.names) === JSON.stringify([made[0], made[0], made[1], "Free shelf", "Returns desk", "Other changes"])
      && JSON.stringify(shown.notes) === JSON.stringify([RM, "Catalog: billing.ec", "", RMC, "", ""]) && shown.buttons.length === 4
      && refused.notes[0] === RM + " | " + NO && refused.buttons.length === 4 && refused.head.startsWith(SAID)
      && gone.notes[0] === NO && gone.buttons.length === 3 && JSON.stringify(cat) === JSON.stringify([0, 2, "", "cat/uc_x"]) && drawn === "1,2,3,4,5,6,7",
      "c8r a removal of a reply or a category says so, a category a reply stands in has no button, also when the reply arrives before the press; a reply of a catalog not loaded is named with its catalog, a link stands with its reply, what has no name has one line and no button; a refused press says so; closing tells what was drawn", { made, shown, refused, gone, cat, drawn });
  }
  {
    const chosen = () => {
      const at = "k:" + eLayer() + "Pack#";
      pack.customCats.uc_free = "Free shelf"; applyCatsToGlobal();
      window.__st.kept = [{ item: at + "overrides/" + cards[0].id, by: "k-a", t: 1, value: "{}", older: true, elsewhere: true },
        { item: at + "cat/uc_free", by: "k-a", t: 2, value: null, removed: true }];
    };
    const got = [];
    for (const lang of ["en", "pl"]) {
      const { p, read } = await noticeOf(String(chosen), null, lang);
      got.push(await read());
      await p.close();
    }
    const newest = await noticeOf(String(() => { window.__st.kept = [{ item: "k:" + eLayer() + "Pack#overrides/" + cards[0].id, by: "k-a", t: 1, value: "{}", elsewhere: true }]; }));
    got.push(await newest.read());
    await newest.p.close();
    const [en, pl, back] = got;
    check(!!en && en.head === "Changed on two computers." && JSON.stringify(en.notes) === JSON.stringify(["Older version in use", "Using it removes the category."])
      && !!pl && pl.head === "Zmieniono na dwóch komputerach." && JSON.stringify(pl.notes) === JSON.stringify(["W\u00a0użyciu jest starsza wersja", "Druga wersja usunie kategorię."])
      && !!back && back.head === "Changed on two computers." && back.notes.join("") === "",
      "c8t a version chosen on another computer is not said to be the newer one, and its line says where the older is in use, in English and Polish", got.map(g => g && [g.head, g.notes]));
  }

  /* c8o: the conflict's notice ends once opened and closed. Account painted with the row on, or with the conflict row painted and its reason not opened, tells
     the shell nothing; pressing the row's Details for the conflict tells it once, by its no-argument call. */
  const checkOpened = async name => {
    const p = await boot({ page: name, view: ON });
    try {
      await p.evaluate(() => openSettings("account"));
      await sleep(120);
      const quiet = await p.evaluate(() => window.__st.opened || 0);
      await p.evaluate(() => { window.__st.view = { shown: true, line: "conflict", on: true, held: false, why: "", since: 0, say: "" }; openSettings("account"); });
      await sleep(120);
      const painted = await p.evaluate(() => window.__st.opened || 0);
      await p.click('#setBody [data-sync-act="why"]');
      await sleep(220);
      const w = { text: await p.evaluate(() => (document.querySelector("#eSyncWhy p") || {}).textContent || "") };
      await tell(p, null);
      const open = await p.evaluate(() => window.__st.opened || 0);
      await p.keyboard.press("Escape");
      await sleep(120);
      const told = await p.evaluate(() => window.__st.opened || 0);
      return { quiet, painted, why: w.text, open, told, ok: quiet === 0 && painted === 0 && w.text.startsWith("Changed on two computers. The newer change is in use.") && open === 0 && told === 1 };
    } finally { await p.close(); }
  };
  {
    const r = await checkOpened("etiuda.html");
    check(r.ok, "c8o the conflict's notice is told to the shell as opened once, when it is closed; the row painted, the notice standing or painted again, nothing", r.ok ? undefined : r);
  }

  /* r1: storeRow, and roomNext. */
  const rowBad = ST => {
    const now = Date.UTC(2026, 10, 20), D = 24 * 3600 * 1000;
    const row = o => ST.storeRow(Object.assign({ provider: "microsoft", pol: { on: true, held: false }, look: { state: "on" }, ever: true, until: now + D, now, signinRefused: false, conflicts: 0, say: "" }, o));
    const cases = [
      [row({ provider: "" }).shown === false, "signed out"],
      [row({ provider: "lab" }).shown === false, "a provider of another kind"],
      [row({}).line === "on", "on"],
      [row({ pol: { on: false, held: false } }).line === "off", "turned off"],
      [row({ pol: { on: false, held: true } }).line === "org-off", "policy off"],
      [row({ pol: { on: false, held: false }, owed: true }).line === "ending" && row({ pol: { on: false, held: true }, owed: true }).line === "org-off", "off everywhere, the end owed"],
      [(r => r.line === "spent" && r.why === "offline" && !r.at && r.on === true)(row({ look: { state: "unavailable", why: "offline" } })), "no answer, no try set: spent, its reason"],
      [(r => r.line === "again" && r.why === "offline" && r.at === now + 60e3)(row({ look: { state: "unavailable", why: "offline" }, again: now + 60e3 })), "no answer, a try set: again, its reason and time"],
      [["unreached", "relay", "rate"].every(why => (r => r.line === "again" && r.why === why && r.at === now + 120e3)(row({ look: { state: "paused", why }, again: now + 120e3 }))
        && row({ look: { state: "paused", why } }).line === "spent"), "the service or the relay not reached, or busy: again while a try is set, else spent"],
      [[["signin", "signin"], ["store", "store"], ["seat-lapsed", "relay"], ["bad-signature", "relay"], ["unavailable", "relay"]].every(([why, told]) => (r => r.line === "refused" && r.why === told && !r.at && r.on === true)(row({ look: { state: "paused", why }, again: 0 }))),
        "refused by the service or the relay: refused, the relay's own reason told only as relay"],
      [(r => r.line === "first" && r.on === true)(row({ looking: true, ever: false, look: null, until: 0 })), "a look running, none had sync on here before: first"],
      [(r => r.line === "anew" && r.held === true && r.on === true)(row({ pol: { on: true, held: true }, anew: true })) && row({ anew: true, looking: true, look: null }).line === "anew"
        && row({ anew: true, look: { state: "paused", why: "unreached" } }).line === "spent", "a new store made over an ended mark under policy: anew while its look runs or is on, not once a look fails"],
      [row({ looking: true }).line === "checking" && row({ looking: true, look: { state: "paused", why: "unreached" } }).line === "checking", "a look running, one had sync on before: checking"],
      [row({ look: null, ever: false, until: 0 }).line === "unconnected" && row({ look: null, ever: false }).line === "unconnected" && row({ look: null }).line === "resuming" && row({ look: null, ever: true, until: 0 }).line === "resuming",
        "no look yet in this run: unconnected where none had sync on here, resuming where one had"],
      [row({ look: null, until: now - 4 * D }).line === "paused", "no look yet in this run, the certificate lapsed three days or more: the dated pause"],
      [row({ look: { state: "unavailable", why: "keyring" } }).why === "keyring", "no keyring"],
      [[["browser", "browser"], ["signin", "signin"]].every(([why, told]) => (r => r.line === "refused" && r.why === told && r.on === true)(row({ look: { state: "paused", why } }))) && row({ pol: { on: false, held: false }, marked: "browser" }).why === "browser",
        "the keys waiting for a sign-in in the browser: said as that, sync on or an Off not yet everywhere"],
      [row({ conflicts: 2 }).line === "conflict", "a conflict"],
      [row({ until: now - 2 * D }).line === "lapsed" && row({ until: now - 2 * D, look: null }).line === "lapsed", "a lapse under three days: lapsed, after a look or before one"],
      [row({ until: now - 3 * D }).line === "paused" && row({ until: now - 3 * D }).since === now - 3 * D, "paused three days"],
      [row({ until: now - 4 * D, signinRefused: true }).line === "signin-refused" && row({ signinRefused: true, look: null }).line === "signin-refused"
        && row({ signinRefused: true, look: { state: "unavailable", why: "offline" } }).line === "signin-refused", "signing in refused, no look on a current certificate: signin-refused"],
      [row({ signinRefused: true }).line === "on", "signing in refused, the look on and its certificate current: sync runs on it"],
      [row({ say: "on" }).say === "on" && row({ pol: { on: false, held: false }, say: "on" }).say === "", "the say rides on, never off"],
      [(r => r.line === "noseat" && r.on === true)(row({ seatless: true, signinRefused: true, until: now - 4 * D, conflicts: 1 })), "no seat: said over a conflict and a lapse, the switch on"],
      [row({ seatless: true, look: { state: "unavailable", why: "keyring" } }).line === "unavailable" && row({ seatless: true, pol: { on: false, held: false } }).line === "off", "no seat: under a computer that keeps nothing and the person's own off"],
      [(r => r.line === "full" && r.on === true)(row({ full: true })), "the store's room full, the switch on"],
      [row({ full: true, conflicts: 1 }).line === "full" && row({ full: true, until: now - 3 * D }).line === "paused" && row({ full: true, pol: { on: false, held: false } }).line === "off", "full: over a conflict, under a pause and off"],
      [row({ conflicts: 1, until: now - 3 * D }).line === "paused" && row({ conflicts: 1, until: now - 2 * D }).line === "lapsed", "a conflict: under a pause of any length"],
      [((r) => r.line === "ask" && r.on === false && r.held === false && !("askNow" in r))(row({ ask: true, pol: { on: false, held: false } })), "ask: the set-aside did not finish, even with person off, and no question to answer"],
      [row({ ask: true, pol: { on: false, held: true } }).line === "org-off", "ask: under policy off"],
      [ST.roomNext(false, "team-size") === true && ST.roomNext(true, "rate") === true && ST.roomNext(false, "rate") === false && ST.roomNext(true, "") === false, "roomNext: full at team-size, empty at a taken write, else as it was"],
    ];
    return cases.filter(c => !c[0]).map(c => c[1]);
  };
  {
    const bad = rowBad(ST);
    check(!bad.length, "r1 storeRow's line for each state, and the store's room", bad.length ? bad : undefined);
  }
  /* r2: the order the lines are said in, each pair as [what, the state with both, the line said, the same without the first, the line then
     said]; the copywriter's rule among them, that while sync is stopped the stopped line is said over a conflict or the room full. */
  const orderBad = ST => {
    const now = Date.UTC(2026, 10, 20), D = 24 * 3600 * 1000;
    const row = o => ST.storeRow(Object.assign({ provider: "microsoft", pol: { on: true, held: false }, look: { state: "on" }, ever: true, until: now + D, now, signinRefused: false, conflicts: 0, say: "" }, o));
    const offline = { look: { state: "unavailable", why: "offline" } }, again = Object.assign({ again: now + 60e3 }, offline);
    const pairs = [
      ["the person's off over a passing failure", Object.assign({ pol: { on: false, held: false } }, again), "off", again, "again"],
      ["no seat over a passing failure", Object.assign({ seatless: true }, again), "noseat", again, "again"],
      ["a passing failure over a conflict", Object.assign({ conflicts: 2 }, again), "again", { conflicts: 2 }, "conflict"],
      ["a passing failure over the room full", Object.assign({ full: true }, again), "again", { full: true }, "full"],
      ["spent over a conflict", Object.assign({ conflicts: 2 }, offline), "spent", { conflicts: 2 }, "conflict"],
      ["spent over the room full", Object.assign({ full: true }, offline), "spent", { full: true }, "full"],
      ["a passing failure over the dated pause", Object.assign({ until: now - 4 * D }, again), "again", { until: now - 4 * D }, "paused"],
      ["no seat over a new store under policy", { seatless: true, anew: true }, "noseat", { anew: true }, "anew"],
      ["a new store under policy over a look running", { anew: true, looking: true }, "anew", { looking: true }, "checking"],
      ["a conflict over a new store under policy", { anew: true, conflicts: 1 }, "conflict", { anew: true }, "anew"],
      ["the room full over a new store under policy", { anew: true, full: true }, "full", { anew: true }, "anew"],
      ["a lapse over a new store under policy", { anew: true, until: now - D }, "lapsed", { anew: true }, "anew"],
      ["a refused sign-in over a new store under policy", { anew: true, signinRefused: true, look: null }, "signin-refused", { anew: true, looking: true, look: null }, "anew"],
      ["a passing failure over a new store under policy", Object.assign({ anew: true }, again), "again", { anew: true }, "anew"],
      ["no seat over a look running", { seatless: true, looking: true }, "noseat", { looking: true }, "checking"],
      ["a look running over a passing failure", Object.assign({ looking: true }, again), "checking", again, "again"],
      ["a look running over a refusal", { looking: true, look: { state: "paused", why: "store" } }, "checking", { look: { state: "paused", why: "store" } }, "refused"],
      ["a look running over a conflict", { looking: true, conflicts: 1 }, "checking", { conflicts: 1 }, "conflict"],
      ["the dated pause over no look yet", { look: null, until: now - 4 * D }, "paused", { look: null }, "resuming"],
      ["no look yet over a conflict", { look: null, conflicts: 1 }, "resuming", { conflicts: 1 }, "conflict"],
      ["a look running over a refused sign-in", { looking: true, signinRefused: true, look: null }, "checking", { signinRefused: true, look: null }, "signin-refused"],
      ["a refused sign-in over a passing failure", Object.assign({ signinRefused: true }, again), "signin-refused", again, "again"],
      ["a refused sign-in over a refusal", { signinRefused: true, look: { state: "paused", why: "signin" } }, "signin-refused", { look: { state: "paused", why: "signin" } }, "refused"],
      ["a lapse over a conflict", { until: now - D, conflicts: 1 }, "lapsed", { conflicts: 1 }, "conflict"],
      ["a lapse over the room full", { until: now - D, full: true }, "lapsed", { full: true }, "full"],
      ["a lapse over no look yet", { until: now - D, look: null }, "lapsed", { look: null }, "resuming"],
      ["a passing failure over a lapse", Object.assign({ until: now - D }, again), "again", { until: now - D }, "lapsed"],
      ["no seat over a refusal", { seatless: true, look: { state: "paused", why: "store" } }, "noseat", { look: { state: "paused", why: "store" } }, "refused"],
      ["a refusal over a conflict", { conflicts: 1, look: { state: "paused", why: "signin" } }, "refused", { conflicts: 1 }, "conflict"],
      ["a refusal over the room full", { full: true, look: { state: "paused", why: "seat-lapsed" } }, "refused", { full: true }, "full"],
      ["a refusal over the dated pause", { until: now - 4 * D, look: { state: "paused", why: "store" } }, "refused", { until: now - 4 * D }, "paused"],
    ];
    return pairs.filter(([, both, top, rest, next]) => row(both).line !== top || row(rest).line !== next).map(([what, both, , rest]) => what + ": " + row(both).line + " then " + row(rest).line);
  };
  {
    const bad = orderBad(ST);
    check(!bad.length, "r2 the lines' order, the stopped line said over a conflict and the room full", bad.length ? bad : undefined);
  }
  /* The row's lines, each lifted or moved in a copy of store.cjs, turn r1 red; the product file is never written. */
  for (const [tag, what] of [["row-ask", "the hold's question read as off"], ["row-noseat", "no seat read as on"], ["row-full", "the room full read as on"],
    ["row-conflict", "the conflict said first, over a pause and the room full"], ["row-passing", "a passing failure read as on"], ["row-refused", "a refusal read as on"], ["row-looking", "a look running read as on"],
    ["row-unconnected", "no look yet read as on"], ["row-resuming", "no look yet, after sync ran here, read as never connected"], ["row-no-date", "no certificate's end read as the first of January"],
    ["row-signin-refused", "a refused sign-in read as on"], ["row-lapsed", "a lapse under three days read as on"],
    ["row-anew", "a new store under policy read as on"]]) {
    const line = "p r1 " + tag + " lifted in a copy of store.cjs turns r1 red (" + what + "), and the product file is never written";
    if (PLANTS_OFF) { skip(line); continue; }
    const before = sha(STORE), text = fs.readFileSync(STORE, "utf8"), lines = text.split("\n"), at = lines.findIndex(l => l.indexOf("/* plant:" + tag + " */") >= 0);
    let red = false, detail = "the plant's anchor is absent";
    if (at >= 0) {
      if (tag === "row-full") lines[at] = lines[at].replace('o.full === true ? "full" : ', '');
      else if (tag === "row-no-date") lines[at] = lines[at].replace("Number(o.until) > 0 ? pausedLine({ until: o.until }, o.now, o.signinRefused) : null", "pausedLine({ until: o.until }, o.now, o.signinRefused)");
      else if (tag === "row-anew") lines[at] = lines[at].replace('o.anew === true && !!look && look.state === "on" ? "anew" : "on"', '"on"');
      else if (tag === "row-conflict") { const moved = lines.splice(at, 1)[0].replace(" && o.full !== true", ""); lines.splice(lines.findIndex(l => l.indexOf("const p = pausedLine(") >= 0), 0, moved); }
      else lines.splice(at, 1);
      const dir = path.join(lab, "store-plant-" + tag);
      fs.mkdirSync(dir);
      fs.writeFileSync(path.join(dir, "store.cjs"), lines.join("\n"));
      try { red = rowBad(require(path.join(dir, "store.cjs"))).length > 0; } catch (e) { red = true; }
      detail = red ? "red" : "still held";
    }
    check(red && sha(STORE) === before, line, detail);
  }

  /* The plants. */
  if (PLANTS_OFF) skip("p c9h the policy's case taken out of the said line turns c9h red");
  else {
    const from = 'const tail = i < 0 || s.say === "on" && s.held === true ? "" : " " + words.slice(i + 2);';
    const n = PAGE.split(from).length - 1;
    let detail = "the plant's anchor is there " + n + " times";
    if (n === 1) {
      fs.writeFileSync(path.join(lab, "planted-held.html"), PAGE.split(from).join('const tail = i < 0 ? "" : " " + words.slice(i + 2);'));
      const r = await firstSigninHeld("planted-held.html");
      detail = r ? "red: " + r : "still held";
      check(!c9h && !!r, "p c9h the policy's case taken out of the said line turns c9h red", detail);
    } else check(false, "p c9h the policy's case taken out of the said line turns c9h red", detail);
  }
  if (PLANTS_OFF) skip("p r2 a new store under policy said over a conflict turns r2 red");
  else {
    const before = sha(STORE), lines = fs.readFileSync(STORE, "utf8").split("\n"), at = lines.findIndex(l => l.indexOf("/* plant:row-conflict */") >= 0);
    let red = false;
    if (at >= 0) {
      lines.splice(at, 0, '  if (o.anew === true && look && look.state === "on") return Object.assign(base, { line: "anew" });');
      const dir = path.join(lab, "store-plant-anew-first");
      fs.mkdirSync(dir);
      fs.writeFileSync(path.join(dir, "store.cjs"), lines.join("\n"));
      try { red = orderBad(require(path.join(dir, "store.cjs"))).length > 0; } catch (e) { red = true; }
    }
    check(red && sha(STORE) === before, "p r2 a new store under policy said over a conflict turns r2 red", red ? "red" : "still held");
  }
  const PAGE_PLANT = [") h.storeSaid();", ") void 0;"];
  if (PLANTS_OFF) skip("p c9a the page's word that it showed the bubble taken out turns c9a red");
  else {
    const n = PAGE.split(PAGE_PLANT[0]).length - 1;
    let detail = "the plant's anchor is there " + n + " times";
    if (n === 1) {
      fs.writeFileSync(path.join(lab, "planted.html"), PAGE.split(PAGE_PLANT[0]).join(PAGE_PLANT[1]));
      const r = await firstSignin("planted.html");
      detail = r ? "red: " + r : "still held";
      check(!c9a && !!r && /said again|after two more/.test(r), "p c9a the page's word that it showed the bubble taken out turns c9a red", detail);
    } else check(false, "p c9a the page's word that it showed the bubble taken out turns c9a red", detail);
  }
  /* RETIRED (the owner dropped the set-aside notice): p c9g, p c9i, p c9j, p c9k. */
  if (PLANTS_OFF) skip("p m2 the confirmation's second sentence taken out of the page turns m2 red");
  else {
    const Q_PLANT = [" A computer signed in later starts without it, unless another computer still syncs. A reply deleted while sync is off may come back once sync is on again. If it does, delete it once more.\"))", " A reply deleted while sync is off may come back once sync is on again. If it does, delete it once more.\"))"];
    const n = PAGE.split(Q_PLANT[0]).length - 1;
    let detail = "the plant's anchor is there " + n + " times";
    if (n === 1) {
      fs.writeFileSync(path.join(lab, "planted-question.html"), PAGE.split(Q_PLANT[0]).join(Q_PLANT[1]));
      const p = await boot({ page: "planted-question.html", view: ON });
      let text = "";
      try {
        await p.evaluate(() => openSettings("account"));
        await sleep(150);
        await p.evaluate(() => document.querySelector('#setBody [data-sync-act="delete"]').click());
        await sleep(400);
        text = await p.evaluate(() => { const b = document.getElementById("eSyncDelete"); return b ? b.querySelector("p").textContent : ""; });
      } finally { await p.close(); }
      const red = text !== "The synced copy on our service is deleted, and so is its key. Each computer keeps what it has. A computer signed in later starts without it, unless another computer still syncs. A reply deleted while sync is off may come back once sync is on again. If it does, delete it once more.";
      detail = red ? "red: " + text : "still held";
      check(red, "p m2 the confirmation's second sentence taken out of the page turns m2 red", detail);
    } else check(false, "p m2 the confirmation's second sentence taken out of the page turns m2 red", detail);
  }
  /* The row's three states, each guard put in another form in a copy of the built page, turn m1 red. */
  for (const [tag, from, to, what] of [
    ["line", ".set-label small .sx-line{display:block;margin-top:2px}", ".set-label small .sx-line{display:inline}", "the delete act beside the state, not under it"],
    ["state", 'return s.on === true && SYNC_RUNNING.indexOf(s.line) >= 0 ? "syncing" : "stopped";', 'return "syncing";', "every state not off said as syncing"],
    ["reason", "(reason ? ' <button type=\"button\" class=\"sx-why\"", "(false ? ' <button type=\"button\" class=\"sx-why\"", "no press for the reason"],
    ["delete", 'const canDelete = s.on === true && !s.held && s.line !== "unavailable" && s.line !== "first" && s.line !== "unconnected";', "const canDelete = true;", "the delete offered beside every switch"],
  ]) {
    const line = "p m1 " + tag + " in a copy of the built page turns m1 red (" + what + ")";
    if (PLANTS_OFF) { skip(line); continue; }
    const n = PAGE.split(from).length - 1;
    let detail = "the plant's anchor is there " + n + " times";
    if (n === 1) {
      fs.writeFileSync(path.join(lab, "planted-m1-" + tag + ".html"), PAGE.split(from).join(to));
      const bad = await rowStates("planted-m1-" + tag + ".html");
      detail = bad.length ? "red: " + JSON.stringify(bad[0]).slice(0, 200) : "still held";
      check(bad.length > 0, line, detail);
    } else check(false, line, detail);
  }
  if (PLANTS_OFF) skip("p c8o the page's word that the conflict line was opened taken out turns c8o red");
  else {
    const OPENED_PLANT = ["syncOpened(syncDrawn);", "void 0;"];
    const n = PAGE.split(OPENED_PLANT[0]).length - 1;
    let detail = "the plant's anchor is there " + n + " times";
    if (n === 1) {
      fs.writeFileSync(path.join(lab, "planted-opened.html"), PAGE.split(OPENED_PLANT[0]).join(OPENED_PLANT[1]));
      const r = await checkOpened("planted-opened.html");
      detail = !r.ok ? "red: " + JSON.stringify(r) : "still held";
      check(!r.ok, "p c8o the page's word that the conflict line was opened taken out turns c8o red", detail);
    } else check(false, "p c8o the page's word that the conflict line was opened taken out turns c8o red", detail);
  }
  /* A page plant on the row's true lines: `from` once in the built page, put in another form, turns m4 red. */
  const truePlant = async (tag, from, to, what) => {
    const line = "p m4 " + tag + " in a copy of the built page turns m4 red (" + what + ")";
    if (PLANTS_OFF) { skip(line); return; }
    const n = PAGE.split(from).length - 1;
    let detail = "the plant's anchor is there " + n + " times";
    if (n === 1) {
      fs.writeFileSync(path.join(lab, "planted-" + tag + ".html"), PAGE.split(from).join(to));
      const bad = await trueLines("planted-" + tag + ".html");
      detail = bad.length ? "red: " + JSON.stringify(bad[0]) : "still held";
      check(!m4.length && bad.length > 0, line, detail);
    } else check(false, line, detail);
  };
  if (PLANTS_OFF) skip("p m6 the button left off a row that waits for the browser turns m6 red");
  else {
    const AGAIN_PLANT = ["(syncWantsSignin(s) ? ", "(false ? "];
    const n = PAGE.split(AGAIN_PLANT[0]).length - 1;
    let detail = "the plant's anchor is there " + n + " times";
    if (n === 1) {
      fs.writeFileSync(path.join(lab, "planted-again.html"), PAGE.split(AGAIN_PLANT[0]).join(AGAIN_PLANT[1]));
      let bad = [];
      try { bad = await againRow("planted-again.html"); } catch (e) { bad = [String(e && e.message)]; }
      detail = bad.length ? "red: " + JSON.stringify(bad[0]) : "still held";
      check(!m6.length && bad.length > 0, "p m6 the button left off a row that waits for the browser turns m6 red", detail);
    } else check(false, "p m6 the button left off a row that waits for the browser turns m6 red", detail);
  }
  await truePlant("anew", 'if (s.line === "anew") return t(', 'if (false) return t(', "a new store under policy said as sync on");
  await truePlant("signin-refused", 'if (s.line === "signin-refused") return t(', 'if (false) return t(', "a refused sign-in said as sync on");
  await truePlant("refused", 'if (s.line === "again" || s.line === "spent" || s.line === "refused") return', 'if (s.line === "again" || s.line === "spent") return', "a refusal said as sync on");
  await truePlant("refused-clause", 'if (refused) return t(', 'if (false) return t(', "a refusal's clause lost, its line saying a passing failure's reason");
  await truePlant("lapsed", 'if (s.line === "lapsed") return t(', 'if (false) return t(', "a lapse said as sync on");
  await truePlant("passing", 'if (s.line === "again" || s.line === "spent" || s.line === "refused") return', 'if (s.line === "refused") return', "a passing failure said as sync on");
  if (PLANTS_OFF) skip("p c9d firstSay saying at a look that did not make the store turns c9d red");
  else {
    const before = sha(STORE), text = fs.readFileSync(STORE, "utf8"), from = 'say: look.made === true ? "on" : "", told: true }; /* plant:first-say */';
    let red = false, detail = "the plant's anchor is absent";
    if (text.split(from).length === 2) {
      const dir = path.join(lab, "store-plant");
      fs.mkdirSync(dir);
      fs.writeFileSync(path.join(dir, "store.cjs"), text.split(from).join('say: "on", told: true }; /* plant:first-say */'));
      try { red = !firstSayHolds(require(path.join(dir, "store.cjs"))); } catch (e) { red = true; }
      detail = red ? "red" : "still held";
    }
    check(red && sha(STORE) === before, "p c9d firstSay saying at a look that did not make the store turns c9d red, and the product file is never written", detail);
  }
}

try { await main(); }
catch (e) { check(false, "run crashed: " + (e && e.stack ? e.stack : e)); }
finally {
  if (browser) await browser.close();
  try { fs.rmSync(lab, { recursive: true, force: true }); } catch (e) {}
}
console.log("#counts checks=" + checks + " skipped=" + skipped + " failed=" + fails + " expected=" + EXPECTED);
console.log("RESULT checks=" + checks + " failed=" + fails);
process.exit(fails || checks + skipped !== EXPECTED ? 1 : 0);
