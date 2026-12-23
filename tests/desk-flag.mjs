/* "THIS LOOKS WRONG" ON THE DESK: the card's own button, its blue bubble and the line under the reply.
 *
 *   node tests/desk-flag.mjs [--engine <file>]
 *
 * Headless Chrome on the built engine page and the shipped sample catalog. The shell's half of the flag is stood in by a host
 * answering branchReach, so an offered desk and a desk where no flag can be made are both shown. In English light, English dark,
 * Polish light and Polish dark, as the eye finds it:
 *   f1  offered: the button on every card on screen, second after edit; not offered: no card has it, and the row of buttons
 *       closes over the place it would take
 *   f2  one click: the flag stands before the bubble is put on the page; the bubble's words are the copywriter's, it hangs
 *       below the reply's words, and its words do not select
 *   f3  the note is saved however the bubble is left: Enter, Esc, Done, a press elsewhere, the card's own button, another
 *       conversation, another card's bubble, and typing kept over a restart; a break or a tab is a space; a note the computer
 *       refuses is said; the one press that leaves it still copies; Take it back removes the flag with an Undo that brings it back with its note
 *   f4  sent: the button lit, and under the reply one line with the note, Change the note and Take it back; a click on the lit
 *       button opens the note again
 *   f5  answered, each outcome: the line says so until it is closed; a card the edition took away shows nothing
 *   f6  an answer arriving with an edition while the page is open changes the line with no reload and PAX left as typed
 *   f7  nothing of this in the top bar
 *   f8  the keyboard: Tab from edit reaches the button, Enter sends and opens, Esc closes and gives the focus back
 *   f9  the 101st press and a write refused: nothing sent, a refusal said in the copywriter's words, no bubble; a flag taken back
 *       or answered leaves the count of a hundred
 * Inline plant proofs in scratch copies of the page: the bubble shown before the flag is sent turns f2 red, a greyed button
 * drawn where no flag can be made turns f1 red, a note dropped on a press elsewhere turns f3 red, an answer's line that stays
 * after it was closed turns f5 red, and the button pressed while its bubble stands acting on the flag turns f3 red; each is
 * skipped with a NOT RUN line when ETIUDA_PLANTS=off. With DESK_FLAG_STILLS naming a folder, stills of each state are written
 * there, and nowhere otherwise.
 *
 * Exit code is the number of failed checks; 78 when the run could not complete.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const E = require("./engine.js");
const { seatPage } = require("./seat-page.js");
const puppeteer = require("puppeteer-core");

const PRIO = E.belowNormal();
console.log("       this run at " + (PRIO.below ? "below-normal" : "priority " + PRIO.priority) + " priority");

const PLANTS_OFF = process.env.ETIUDA_PLANTS === "off";
const STILLS = process.env.DESK_FLAG_STILLS ? path.resolve(process.env.DESK_FLAG_STILLS) : "";
const EXPECTED = 154;
let fails = 0, checks = 0, notRun = 0;
const check = (ok, what, detail) => {
  checks++;
  console.log((ok ? "  ok   " : "  FAIL ") + what + (!ok && detail !== undefined ? ": " + JSON.stringify(detail) : ""));
  if (!ok) fails++;
};
const skip = (what) => { notRun++; console.log("  NOT RUN " + what); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const argv = process.argv.slice(2);
const at = argv.indexOf("--engine");
const ENGINE = at >= 0 ? path.resolve(argv[at + 1]) : E.ENGINE_PATH;

const WORDS = {
  en: { button: "This looks wrong", title: "Sent to the team leader", again: "Note to the team leader",
    line: "The answer is shown under the reply.", hint: "What looks wrong? (optional)", back: "Take it back", done: "Done",
    sent: "With the team leader", add: "Add a note", change: "Change the note", kept: "The team leader has looked and left it as it is.",
    changed: "The team leader has corrected this reply.", author: "The catalog's author has changed this reply.", passed: "The team leader has passed this on to the catalog's author.", authorKept: "The catalog's author has looked and left it as it is.", unlisted: "The team no longer uses this catalog, so this will not be answered.", taken: "Taken back from the team leader",
    refused: "The note was not saved: this computer refused it. The flag itself was sent.",
    full: "Not sent: 100 of your flags still wait for an answer.", unwritten: "Not sent: the flag could not be saved on this computer." },
  pl: { button: "Coś się nie zgadza", title: "Przekazano liderowi zespołu", again: "Notatka do lidera zespołu",
    line: "Wynik zgłoszenia pojawi się pod tą odpowiedzią.", hint: "Co się nie zgadza? (nieobowiązkowo)", back: "Wycofaj", done: "Gotowe",
    sent: "U lidera zespołu", add: "Dodaj notatkę", change: "Zmień notatkę", kept: "Lider zespołu sprawdził i zostawił bez zmian.",
    changed: "Lider zespołu poprawił tę odpowiedź.", author: "Autor katalogu zmienił tę odpowiedź.", passed: "Lider zespołu przekazał to autorowi katalogu.", authorKept: "Autor katalogu sprawdził i zostawił bez zmian.", unlisted: "Zespół nie korzysta już z tego katalogu, więc nie będzie odpowiedzi.", taken: "Wycofano od lidera zespołu",
    refused: "Nie zapisano notatki na tym komputerze. Samo zgłoszenie zostało wysłane.",
    full: "Nie wysłano: 100 zgłoszeń czeka jeszcze na odpowiedź.", unwritten: "Nie wysłano: nie udało się zapisać zgłoszenia na tym komputerze." },
};
const CARD = "c-opening-the-order-in-hand";
const LONG = "c-opening-a-familiar-name";

/* The sample, with one title long enough that the name must give way to the mark. Invented words. */
const SAMPLE = JSON.parse(fs.readFileSync(path.join(E.ROOT, "shell", "sample-catalog.ec"), "utf8"));
const longCard = SAMPLE.cards.find((c) => c.id === LONG);
longCard.title = { en: "Opening, a familiar name returning after a long while with the order still open and the parcel on its way home",
  pl: "Powitanie, ponowna rozmowa po długiej przerwie, gdy zamówienie jest wciąż otwarte, a paczka dopiero jedzie do domu" };
const CATALOG = JSON.stringify(SAMPLE);

const lab = fs.mkdtempSync(path.join(os.tmpdir(), "etiuda-desk-flag-"));
const copyFiles = (dir, htmlText) => {
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "etiuda.html"), htmlText);
  return "file:///" + path.join(dir, "etiuda.html").replace(/\\/g, "/");
};
const RAW = fs.readFileSync(ENGINE, "utf8");
const url = copyFiles(path.join(lab, "page"), RAW);
let browser = null;

async function boot(pageUrl, { lang = "en", theme = "light", offered = true } = {}) {
  /* A context of its own, so no page inherits the storage an earlier one left. */
  const ctx = await browser.createBrowserContext();
  const p = await ctx.newPage();
  p.__ctx = ctx;
  p.on("dialog", (d) => { d.dismiss().catch(() => {}); });
  p.on("pageerror", (e) => console.log("       page error: " + String(e && e.message || e).split("\n")[0]));
  await p.setViewport({ width: 1280, height: 860, deviceScaleFactor: 1 });
  await p.emulateMediaFeatures([{ name: "prefers-reduced-motion", value: "reduce" }]);
  await p.evaluateOnNewDocument((lang, theme, offered) => {
    try {
      for (const [k, v] of [["eTourDone_v3", "1"], ["eTourInvite_v3", "1"], ["eAgent", "Bench Agent"], ["eNameAsked", "1"], ["eFirstSigninSeen", "1"],
        ["eTheme", theme], ["eUiLang", lang], ["eStill", "1"], ["eMotionOff", "1"]]) localStorage.setItem(k, v);
    } catch (e) {}
    /* The shell's half, stood in: a desk with a key, a file it may write, and whether a flag made now would reach a lead. */
    window.__flagWrites = [];
    window.__clip = [];
    try { Object.defineProperty(navigator, "clipboard", { value: { writeText: async (s) => { window.__clip.push(s); } }, configurable: true }); } catch (e) {}
    window.E_HOST = {
      onPickAsk() {},
      branchIdentity: () => Promise.resolve({ id: "0123456789abcdef", key: "k".repeat(43), box: "b".repeat(43) }),
      writeBranch: (stem, text) => { window.__flagWrites.push(String(stem)); return Promise.resolve({ ok: true }); },
      branchReach: () => offered,
      teamSaid: () => window.__teamSaid || null,
      onTeamSaid: (fn) => { window.__teamMoved = fn; },
    };
    window.__booted = 1;
  }, lang, theme, offered);
  await seatPage(p);
  await E.seedCatalog(p, CATALOG);
  await p.goto(pageUrl, { waitUntil: "load", timeout: 60000 });
  await p.waitForFunction(() => !!document.getElementById("ecYes") || document.querySelectorAll("#list .card").length > 0, { timeout: 30000 });
  if (await p.$("#ecYes")) await p.click("#ecYes");
  await p.waitForFunction(() => document.querySelectorAll("#list .card").length > 0 && !document.getElementById("ecYes")
    && !document.querySelector(".e-launch-veil"), { timeout: 30000 });
  await p.evaluate(() => {
    document.documentElement.classList.add("e-still");
    document.querySelectorAll("body > .bub").forEach((b) => b.remove());
    const t = document.getElementById("toast"); if (t) t.style.display = "none";
  });
  await p.evaluate(MEASURE);
  await sleep(200);
  return p;
}
const closePage = (p) => Promise.race([p.close().then(() => p.__ctx.close()).catch(() => {}), sleep(5000)]);

/* In the page: the pointer's point against the control's box (as tests/desk-bubbles-origin.mjs measures it), and the
   record of what the flag was at the moment its bubble was put on the page. */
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
  const ok=shown && perp>=-2 && perp<=11 && along>=lo-0.5 && along<=hi+0.5 && c.width>4;
  return {ok:ok, shown:shown, side:side, perp:Math.round(perp*10)/10, along:Math.round(along), span:[Math.round(lo),Math.round(hi)]};
};
window.__shown=[];
if(!window.__appendHooked){
  window.__appendHooked=1;
  const note=n=>{ if(n && n.nodeType===1 && n.classList.contains("e-flag-bub")) window.__shown.push(JSON.stringify(cardFlag(window.__fid||""))); };
  const ap=Node.prototype.appendChild, apn=Element.prototype.append;
  Node.prototype.appendChild=function(n){ note(n); return ap.call(this,n); };
  Element.prototype.append=function(...ns){ ns.forEach(note); return apn.apply(this,ns); };
}`;

const cardSel = (id) => '#list .card[data-id="' + id + '"]';
const btnSel = (id) => cardSel(id) + ' > .chead .cacts [data-act="flag"]';
const lineSel = (id) => cardSel(id) + " > .e-line";
const txtSel = (id) => cardSel(id) + " > .txt";
const BUB = "body > .e-flag-bub";

async function toCard(p, id) {
  await p.evaluate((sel) => { const c = document.querySelector(sel); if (c) c.scrollIntoView({ block: "center" }); }, cardSel(id));
  await sleep(150);
  await p.hover(cardSel(id) + " > .chead .ctitle");
  await sleep(120);
}
async function rest(p) { await p.mouse.move(2, 600); await sleep(120); }
async function clickFlag(p, id) {
  await toCard(p, id);
  await p.evaluate((id) => { window.__fid = id; window.__shown = []; }, id);
  await p.click(btnSel(id));
  await sleep(250);
}
/* The line under the reply: what it says and what it offers, or null where there is none. */
const lineNow = (p, id) => p.evaluate((sel) => {
  const l = document.querySelector(sel);
  if (!l || !l.getClientRects().length) return null;
  return { say: l.querySelector(".e-line-say").textContent.trim(), acts: [...l.querySelectorAll("[data-line]")].map((b) => b.getAttribute("data-line")),
    words: [...l.querySelectorAll(".e-line-t")].map((b) => b.textContent.trim()), shown: l.getClientRects().length };
}, lineSel(id));
const toastNow = (p) => p.evaluate(() => { const t = document.getElementById("toast"); return t && t.classList.contains("show") ? { say: t.textContent.trim(), refusal: t.classList.contains("refusal") } : null; });
/* No flag on the card, drawn again. */
async function clear(p, id) {
  await p.evaluate((id) => {
    try { closeFlagBubbles(); } catch (e) {}
    unflagCard(id); try { flagSeen(id); } catch (e) {}
    hooks.render();
  }, id);
  await sleep(120);
}
const bubNow = (p) => p.evaluate((sel) => {
  const b = document.querySelector(sel);
  if (!b || !b.isConnected) return null;
  const q = (s) => { const e = b.querySelector(s); return e ? e.textContent.trim() : null; };
  const inp = b.querySelector("input");
  return { title: q("h3"), line: q("p"), hint: inp ? inp.placeholder : null, value: inp ? inp.value : null,
    back: q('[data-flag="back"]'), done: q('[data-flag="done"]'), sel: getComputedStyle(b.querySelector("p")).userSelect };
}, BUB);
const flagOf = (p, id) => p.evaluate((id) => cardFlag(id), id);
/* A point on the page with nothing to press under it. */
const emptyPoint = (p) => p.evaluate(() => {
  const busy = "button,a,input,textarea,select,[role],[tabindex],.card,.txt,.list-sep,header,.fab,.bub,label,code,.pill";
  for (let y = innerHeight - 30; y > 200; y -= 40) for (let x = innerWidth - 20; x > innerWidth / 2; x -= 40) {
    const el = document.elementFromPoint(x, y);
    if (el && !el.closest(busy)) return { x, y, tag: el.tagName + (el.id ? "#" + el.id : "") };
  }
  return null;
});
/* An edition of the same catalog arriving: built from the catalog in use, `edit` applied, taken as a take takes it. */
const takeEdition = (p, catalog, edit) => p.evaluate((text, editSrc, id) => {
  const doc = JSON.parse(text);
  doc.rev = (+doc.rev || 1) + 1 + Math.floor(Math.random() * 1000);
  const f = (flagFileList().find((x) => x.card === id) || {}).r;
  new Function("doc", "f", "id", editSrc)(doc, f ? flagDigest(f) : "", id);
  return activateCatalog(parseCatalogFile(JSON.stringify(doc)), { from: "edition.ec" });
}, catalog, edit, CARD);
const EDIT_KEPT = 'doc.answered=[{f:f,o:"kept"}];';
const EDIT_CHANGED = 'const c=doc.cards.find(x=>x.id===id); c.body={en:c.body.en+" Of course.", pl:c.body.pl+" Oczywiście."};';
const EDIT_GONE = 'doc.cards=doc.cards.filter(x=>x.id!==id);';

async function still(p, name, sels) {
  if (!STILLS) return;
  const r = await p.evaluate((sels) => {
    let a = null;
    for (const s of sels) {
      const e = document.querySelector(s); if (!e || !e.getClientRects().length) continue;
      const b = e.getBoundingClientRect();
      a = a ? { l: Math.min(a.l, b.left), t: Math.min(a.t, b.top), r: Math.max(a.r, b.right), b: Math.max(a.b, b.bottom) } : { l: b.left, t: b.top, r: b.right, b: b.bottom };
    }
    if (!a) return null;
    const m = 24, l = Math.max(0, a.l - m), t = Math.max(0, a.t - m);
    return { x: l, y: t, width: Math.min(innerWidth, a.r + m) - l, height: Math.min(innerHeight, a.b + m) - t };
  }, sels);
  if (!r) return;
  fs.mkdirSync(STILLS, { recursive: true });
  await p.screenshot({ path: path.join(STILLS, name + ".png"), clip: r, captureBeyondViewport: false });
}

/* One offered desk, every state. */
async function runOffered(pageUrl, lang, theme) {
  const W = WORDS[lang], tag = lang + " " + theme + ": ";
  const p = await boot(pageUrl, { lang, theme, offered: true });
  try {
    const topBar = [];
    const noTopBar = async (when) => {
      const n = await p.evaluate(() => document.querySelectorAll('header [data-act="flag"], header .e-line, header .flag-btn, header .e-flag-bub').length);
      if (n) topBar.push(when + ": " + n);
    };
    await noTopBar("at rest");

    /* f1 */
    const f1 = await p.evaluate(() => [...document.querySelectorAll("#list .card[data-id]")].filter((c) => c.getClientRects().length).map((c) => {
      const acts = [...c.querySelectorAll(":scope > .chead .cacts button")].map((b) => b.getAttribute("data-act"));
      return { id: c.dataset.id, ok: acts.indexOf("flag") >= 1 && acts.indexOf("flag") === acts.indexOf("edit") + 1, acts };
    }));
    const label = await p.evaluate((s) => { const b = document.querySelector(s); return b && [b.title, b.getAttribute("aria-label")]; }, btnSel(CARD));
    check(f1.length > 3 && f1.every((x) => x.ok) && !!label && label[0] === W.button && label[1] === W.button,
      tag + "f1 the button, named in the copywriter's words, is on every card drawn (" + f1.length + "), second after edit",
      { label, bad: f1.filter((x) => !x.ok).slice(0, 3) });

    /* f2 */
    await clickFlag(p, CARD);
    const order = await p.evaluate(() => window.__shown.slice());
    const b2 = await bubNow(p);
    check(order.length >= 1 && /"state":"sent"/.test(order[0]) && b2, tag + "f2 the flag stands before its bubble is on the page", { order, bubble: !!b2 });
    check(!!b2 && b2.title === W.title && b2.line === W.line && b2.hint === W.hint && b2.back === W.back && b2.done === W.done,
      tag + "f2 the bubble's words are the copywriter's", b2);
    const hang = await p.evaluate((b, s) => {
      const bub = document.querySelector(b), txt = document.querySelector(s);
      return Object.assign(window.__bubAt(bub, txt), { clear: bub.getBoundingClientRect().top >= txt.getBoundingClientRect().bottom - 1 });
    }, BUB, txtSel(CARD));
    await noTopBar("bubble open");
    await still(p, lang + "-" + theme + "-1-sent-bubble", [BUB, cardSel(CARD)]);
    check(!!hang.ok && hang.clear && hang.side === "below", tag + "f2 the bubble hangs below the reply's words and covers none of them", hang);
    const unsel = await p.evaluate((b) => ({ bub: getComputedStyle(document.querySelector(b + " h3")).userSelect, line: getComputedStyle(document.querySelector(b + " p")).userSelect }), BUB);
    check(unsel.bub === "none" && unsel.line === "none", tag + "f2 the bubble's words do not select", unsel);
    await p.keyboard.press("Escape");
    await sleep(150);

    /* f3 the note, saved however the bubble is left */
    const closes = [];
    for (const how of ["Enter", "Escape", "done", "outside", "button", "tab", "another"]) {
      await clear(p, CARD);
      await clear(p, LONG);
      await clickFlag(p, CARD);
      const open = !!(await bubNow(p));
      await p.keyboard.type("Note kept by " + how);
      if (how === "Enter" || how === "Escape") await p.keyboard.press(how);
      else if (how === "done") await p.click(BUB + ' [data-flag="done"]');
      else if (how === "button") await p.click(btnSel(CARD));
      else if (how === "outside") { const pt = await emptyPoint(p); if (pt) await p.mouse.click(pt.x, pt.y); else closes.push({ how, why: "no empty point" }); }
      else if (how === "tab") { await p.evaluate(() => addTab()); }
      else { await toCard(p, LONG); await p.click(btnSel(LONG)); }
      await sleep(250);
      const after = { how, open, flag: await flagOf(p, CARD), bubble: !!(await bubNow(p)) };
      closes.push(after);
      if (how === "another") { await p.keyboard.press("Escape"); await sleep(150); }
      if (how === "tab") { await p.evaluate(() => closeActiveTab()); await sleep(250); }
      check(open && after.flag && after.flag.state === "sent" && after.flag.note === "Note kept by " + how && (how === "another" || !after.bubble),
        tag + "f3 the note is saved where the bubble is left by " + how, after);
    }
    if (lang === "en" && theme === "light") {
      await clear(p, CARD);
      await clickFlag(p, CARD);
      await p.keyboard.type("Copy after this");
      await p.evaluate(() => { window.__clip.length = 0; });
      await p.click(txtSel(CARD));
      await sleep(300);
      const pressed = { clip: await p.evaluate(() => window.__clip.length), note: (await flagOf(p, CARD) || {}).note, bubble: !!(await bubNow(p)),
        marked: await p.evaluate((sel) => document.querySelector(sel).classList.contains("just-picked"), txtSel(CARD)) };
      check(pressed.clip === 1 && pressed.note === "Copy after this" && !pressed.bubble && pressed.marked,
        tag + "f3 the one press that leaves the note also copies the reply pressed, and the reply shows it", pressed);
    }
    /* A restart takes the page away with the bubble standing: what is typed goes aside and is written when it comes back. */
    await clear(p, CARD);
    await clickFlag(p, CARD);
    await p.keyboard.type("Kept over a restart");
    const aside = await p.evaluate(() => heldTyping().flag);
    await sleep(500);
    const inSession = await p.evaluate(() => { const s = JSON.parse(sessionStorage.getItem("eSessionTabs") || "null"); return s && s.typing && s.typing.flag; });
    const given = await p.evaluate((id, t) => {
      const before = cardFlag(id).note;
      document.querySelector("body > .e-flag-bub").remove();
      typingBack({ editors: [], facts: {}, flag: t });
      return { before, after: cardFlag(id).note };
    }, CARD, aside);
    check(!!aside && aside.card === CARD && aside.note === "Kept over a restart" && !!inSession && inSession.note === "Kept over a restart"
      && given.before === "" && given.after === "Kept over a restart", tag + "f3 typing not saved is kept in the session and written when the page comes back", { aside, inSession, given });
    /* A break or a tab, which the flag cannot keep, is a space; a note the computer refuses is said. */
    await clear(p, CARD);
    await clickFlag(p, CARD);
    await p.evaluate((b) => { const i = document.querySelector(b + " input"); i.value = "one" + String.fromCharCode(9) + "two"; }, BUB);
    await p.keyboard.press("Enter");
    await sleep(200);
    const spaced = (await flagOf(p, CARD) || {}).note;
    check(spaced === "one two", tag + "f3 a tab typed in the note is kept as a space", { spaced });
    await clear(p, CARD);
    await clickFlag(p, CARD);
    await p.keyboard.type("Refused note");
    await p.evaluate(() => { const s = Storage.prototype.setItem; window.__unrefuse = () => { Storage.prototype.setItem = s; };
      Storage.prototype.setItem = function (k, v) { if (/Flags$/.test(k)) throw new Error("full"); return s.call(this, k, v); }; });
    await p.keyboard.press("Enter");
    await sleep(200);
    const refusedSaid = await toastNow(p);
    await p.evaluate(() => window.__unrefuse());
    check(!!refusedSaid && refusedSaid.say === W.refused && refusedSaid.refusal && (await flagOf(p, CARD)).note === "",
      tag + "f3 a note this computer refuses is said, and the flag stands", refusedSaid);

    /* Take it back, from the bubble, and its Undo */
    await clear(p, CARD);
    await clickFlag(p, CARD);
    await p.keyboard.type("Why it went");
    await p.click(BUB + ' [data-flag="back"]');
    await sleep(250);
    const back = { bubble: !!(await bubNow(p)), flag: await flagOf(p, CARD), line: await lineNow(p, CARD),
      said: await p.evaluate(() => { const u = document.querySelector("#eUndo p"); return u && u.textContent.trim(); }) };
    check(!back.bubble && back.flag === null && !back.line && back.said === W.taken, tag + "f3 Take it back removes the flag and closes, and says so with Undo", back);
    await p.click("#eUndoBtn");
    await sleep(250);
    const undone = await flagOf(p, CARD);
    check(!!undone && undone.state === "sent" && undone.note === "Why it went", tag + "f3 Undo flags the reply again with the note typed", undone);

    /* f4 */
    await toCard(p, CARD);
    const f4 = await p.evaluate((b, card) => {
      const btn = document.querySelector(b), line = document.querySelector(card + " > .e-line"), txt = document.querySelector(card + " > .txt");
      return { lit: btn.classList.contains("on") && btn.getAttribute("aria-pressed") === "true", edge: getComputedStyle(btn).boxShadow,
        under: !!line && !!txt && line.getBoundingClientRect().top >= txt.getBoundingClientRect().bottom, inHead: !!document.querySelector(card + " > .chead .cflag") };
    }, btnSel(CARD), cardSel(CARD));
    const l4 = await lineNow(p, CARD);
    await still(p, lang + "-" + theme + "-2-sent-lit-and-line", [cardSel(CARD)]);
    check(!!f4.lit && /217, 138, 31/.test(f4.edge || "") && f4.under && !f4.inHead, tag + "f4 the button is lit amber and the line stands under the reply, not beside the title", f4);
    check(!!l4 && l4.say.indexOf(W.sent + ": ") === 0 && l4.say.indexOf("Why it went") > 0 && l4.acts.join() === "note,unflag"
      && l4.words.join("|") === W.change + "|" + W.back, tag + "f4 the line says where the reply is, with the note, and offers Change the note and Take it back", l4);
    await p.click(btnSel(CARD));
    await sleep(200);
    const again = await bubNow(p);
    check(!!again && again.title === W.again && again.value === "Why it went" && (await flagOf(p, CARD)).state === "sent",
      tag + "f4 a click on the lit button opens the note again and takes nothing back", again);
    await p.keyboard.press("Escape");
    await sleep(150);
    await p.click(lineSel(CARD) + ' [data-line="unflag"]');
    await sleep(250);
    const gone4 = { flag: await flagOf(p, CARD), line: await lineNow(p, CARD) };
    await p.click("#eUndoBtn");
    await sleep(250);
    const back4 = await flagOf(p, CARD);
    check(gone4.flag === null && !gone4.line && !!back4 && back4.note === "Why it went", tag + "f4 the line's Take it back removes the flag, and Undo brings it back", { gone4, back4 });
    await clear(p, CARD);
    await clickFlag(p, CARD);
    await p.keyboard.press("Escape");
    const bare = await lineNow(p, CARD);
    check(!!bare && bare.say === W.sent && bare.words[0] === W.add, tag + "f4 a flag with no note offers Add a note", bare);

    /* f6, and f5 kept: the answer arrives with an edition while PAX holds what the agent typed. */
    await p.evaluate(() => { window.__sameDoc = 1; });
    await p.click("#pax", { clickCount: 3 });
    await p.keyboard.type("Ann Lee");
    const taken = await takeEdition(p, CATALOG, EDIT_KEPT);
    await sleep(300);
    const f6 = await lineNow(p, CARD);
    const same = await p.evaluate(() => ({ sameDoc: window.__sameDoc === 1, pax: document.getElementById("pax").value }));
    await noTopBar("answered");
    check(same.sameDoc && same.pax === "Ann Lee" && !!f6 && f6.say === W.kept && f6.acts.join() === "seen",
      tag + "f6 an answer arriving with an edition turns the line into the outcome, with no reload and PAX as typed", { f6, same, taken });
    await toCard(p, CARD);
    await still(p, lang + "-" + theme + "-3-answered-line", [cardSel(CARD)]);
    await p.click(lineSel(CARD) + ' [data-line="seen"]');
    await sleep(250);
    const goneAfter = (sel) => p.evaluate((m, b) => ({ line: !!document.querySelector(m), lit: !!document.querySelector(b + ".on") }), lineSel(CARD), btnSel(CARD));
    const k2 = await goneAfter();
    check(!k2.line && !k2.lit && (await flagOf(p, CARD)) === null, tag + "f5 kept: once closed, the line and the lit button are gone", k2);

    /* f5 where somebody else writes the catalog: the answer comes in the team's file with no edition, and a change of the words is its author's. */
    await p.evaluate((id, cat) => { flagCard(id); const f = flagFileList().find((x) => x.card === id); const said = (o) => { window.__teamSaid = { leads: ["k-lead"], catalogs: [cat], answers: o ? [{ catalog: cat, f: flagDigest(f.r), o }] : [] }; window.__teamMoved(); }; window.__said = said; said("passed"); }, CARD, SAMPLE.id);
    await sleep(300);
    const with5 = await lineNow(p, CARD);
    check(!!with5 && with5.say === W.passed && with5.acts.join() === "unflag", tag + "f5 passed on to the author: the line says so, and it can still be taken back", with5);
    await p.evaluate(() => window.__said("kept"));
    await sleep(300);
    const said5 = await lineNow(p, CARD);
    check(!!said5 && said5.say === W.kept && said5.acts.join() === "seen", tag + "f5 the leader's answer arriving in the team's file alone turns the line into the outcome", said5);
    const ends5 = {};
    for (const [o, want] of [["left", W.authorKept], ["", W.unlisted]]) {
      await p.evaluate((id, cat, how) => { flagSeen(id); flagCard(id); const f = flagFileList().find((x) => x.card === id); window.__teamSaid = { leads: ["k-lead"], catalogs: how ? [cat] : [], answers: how ? [{ catalog: cat, f: flagDigest(f.r), o: how }] : [] }; window.__teamMoved(); }, CARD, SAMPLE.id, o);
      await sleep(300);
      const l = await lineNow(p, CARD);
      if (!l || l.say !== want || l.acts.join() !== "seen") ends5[o || "unlisted"] = l;
    }
    await p.evaluate((id, cat) => { flagSeen(id); window.__teamSaid = { leads: ["k-lead"], catalogs: [cat], answers: [] }; flagCard(id); }, CARD, SAMPLE.id);
    await takeEdition(p, CATALOG, EDIT_CHANGED + 'doc.sig={alg:"Ed25519",keyId:"k-writer",value:"0"};');
    await sleep(300);
    const by5 = await lineNow(p, CARD);
    check(!!by5 && by5.say === W.author, tag + "f5 changed by an edition its author signed: the line says who", by5);
    check(!Object.keys(ends5).length, tag + "f5 left as it is by the author, and a catalog the team no longer uses: each line says which", ends5);
    await p.evaluate((id) => { flagSeen(id); window.__teamSaid = null; }, CARD);
    await takeEdition(p, CATALOG, "");
    await sleep(300);

    /* f5 changed. */
    await p.evaluate((id) => flagCard(id), CARD);
    await takeEdition(p, CATALOG, EDIT_CHANGED);
    await sleep(300);
    const c1 = await lineNow(p, CARD);
    check(!!c1 && c1.say === W.changed, tag + "f5 changed: the line says the reply was corrected", c1);
    await toCard(p, CARD);
    await p.click(btnSel(CARD));
    await sleep(250);
    const a2 = { flag: await flagOf(p, CARD), bubble: (await bubNow(p) || {}).title };
    check(!!a2.flag && a2.flag.state === "sent" && a2.bubble === W.title, tag + "f5 the button on an answered reply flags it anew", a2);
    await p.keyboard.press("Escape");
    await sleep(150);

    /* f8 the keyboard. */
    await clear(p, CARD);
    await rest(p);
    await p.evaluate((card) => { document.querySelector(card + ' > .chead .cacts [data-act="edit"]').focus(); }, cardSel(CARD));
    await p.keyboard.press("Tab");
    const kb1 = await p.evaluate(() => document.activeElement && document.activeElement.getAttribute("data-act"));
    await p.evaluate((id) => { window.__fid = id; window.__shown = []; }, CARD);
    await p.keyboard.press("Enter");
    await sleep(250);
    const kb2 = { bubble: !!(await bubNow(p)), flag: await flagOf(p, CARD) };
    await p.keyboard.press("Escape");
    await sleep(200);
    const kb3 = await p.evaluate(() => ({ bubble: !!document.querySelector("body > .e-flag-bub"), focus: document.activeElement && document.activeElement.getAttribute("data-act") }));
    check(kb1 === "flag" && kb2.bubble && kb2.flag && kb2.flag.state === "sent" && !kb3.bubble && kb3.focus === "flag",
      tag + "f8 Tab from edit reaches the button, Enter sends and opens, Esc closes and gives the focus back", { kb1, kb2, kb3 });

    /* f9 the 101st press: a hundred other cards flagged, the card's own press is not sent and the desk says so. */
    await clear(p, CARD);
    const hundred = await p.evaluate((id) => {
      const ids = [...document.querySelectorAll("#list .card[data-id]")].map((c) => c.dataset.id).filter((x) => x !== id).slice(0, 100);
      ids.forEach((x) => flagCard(x));
      return { ids, n: flagFileList().length };
    }, CARD);
    await toCard(p, CARD);
    await p.click(btnSel(CARD));
    await sleep(250);
    const full = { said: await toastNow(p), bubble: !!(await bubNow(p)), flag: await flagOf(p, CARD),
      lit: await p.evaluate((b) => !!document.querySelector(b + ".on"), btnSel(CARD)) };
    check(hundred.n === 100 && !!full.said && full.said.say === W.full && full.said.refusal && !full.bubble && full.flag === null && !full.lit,
      tag + "f9 the 101st press sends nothing and the desk refuses it in the copywriter's words, with no bubble", { n: hundred.n, full });
    /* "Room comes back as the lead answers": true only while a flag taken back and a flag answered each leave the count. */
    const room = await p.evaluate((ids, id) => {
      unflagCard(ids[0]);
      const r = flagCard(id); const ok = !!(r && r.card === id);
      unflagCard(id); flagCard(ids[0]);
      return { freed: ok, n: flagFileList().length };
    }, hundred.ids, CARD);
    const answerSrc = 'const r=(flagFileList().find(x=>x.card==="' + hundred.ids[1] + '")||{}).r; doc.answered=[{f:flagDigest(r),o:"kept"}];';
    await takeEdition(p, CATALOG, answerSrc);
    await sleep(300);
    const ans = await p.evaluate((ids, id) => {
      const before = flagFileList().length;
      const r = flagCard(id); const ok = !!(r && r.card === id);
      unflagCard(id);
      ids.forEach((x) => { unflagCard(x); flagSeen(x); });
      return { before, freed: ok, after: flagFileList().length };
    }, hundred.ids, CARD);
    await sleep(200);
    check(room.freed && room.n === 100 && ans.before === 99 && ans.freed && ans.after === 0,
      tag + "f9 a flag taken back and a flag answered each free a place among the hundred", { room, ans });
    await p.evaluate(() => { const s = Storage.prototype.setItem; window.__unrefuse = () => { Storage.prototype.setItem = s; };
      Storage.prototype.setItem = function (k, v) { if (/Flags$/.test(k)) throw new Error("full"); return s.call(this, k, v); }; });
    await toCard(p, CARD);
    await p.click(btnSel(CARD));
    await sleep(250);
    const unwritten = { said: await toastNow(p), bubble: !!(await bubNow(p)), flag: await flagOf(p, CARD) };
    await p.evaluate(() => window.__unrefuse());
    check(!!unwritten.said && unwritten.said.say === W.unwritten && !unwritten.bubble && unwritten.flag === null,
      tag + "f9 a flag this computer cannot write is refused in words, with no bubble", unwritten);

    /* f5 gone, last: the card leaves the catalog. */
    await takeEdition(p, CATALOG, EDIT_GONE);
    await sleep(400);
    const g = await p.evaluate((id) => ({ card: !!document.querySelector('#list .card[data-id="' + id + '"]'), lines: document.querySelectorAll("#list .e-line").length,
      flag: cardFlag(id), ended: flagEndedIds() }), CARD);
    check(!g.card && g.lines === 0 && g.flag === null && g.ended.indexOf(CARD) < 0, tag + "f5 gone: nothing shows, and the outcome is told as seen", g);

    check(!topBar.length, tag + "f7 nothing of the flag is in the top bar", topBar);
  } finally { await closePage(p); }
}

/* A desk where no flag can be made: no button, and the row closes over its place. */
async function noButton(p) {
  await toCard(p, CARD);
  return p.evaluate((card) => {
    const any = document.querySelectorAll('[data-act="flag"], .flag-btn, .e-line').length;
    const acts = document.querySelector(card + " > .chead .cacts"), ed = acts && acts.querySelector('[data-act="edit"]'), next = ed && ed.nextElementSibling;
    const gap = ed && next ? Math.round((next.getBoundingClientRect().left - ed.getBoundingClientRect().right) * 10) / 10 : null;
    const flexGap = acts ? parseFloat(getComputedStyle(acts).columnGap) || 0 : null;
    return { any, next: next && next.getAttribute("data-act"), gap, flexGap, ok: any === 0 && !!next && next.getAttribute("data-act") === "fold" && Math.abs(gap - flexGap) <= 0.5 };
  }, cardSel(CARD));
}

try {
  browser = await puppeteer.launch({ executablePath: E.browserPath("chrome"), headless: true, args: ["--hide-scrollbars"], protocolTimeout: 120000 });
  for (const [lang, theme] of [["en", "light"], ["en", "dark"], ["pl", "light"], ["pl", "dark"]]) {
    await runOffered(url, lang, theme);
    const p = await boot(url, { lang, theme, offered: false });
    try {
      const r = await noButton(p);
      await still(p, lang + "-" + theme + "-0-not-offered", [cardSel(CARD) + " > .chead"]);
      check(r.ok, lang + " " + theme + ": f1 not offered: no card has the button, and the row closes over its place", r);
    } finally { await closePage(p); }
  }

  /* The plants, each in a scratch copy of the page. */
  const plant = (name, re, to) => {
    const m = RAW.match(re);
    const n = RAW.split(m ? m[0] : "\u0000").length - 1;
    return n === 1 ? copyFiles(path.join(lab, name), RAW.replace(re, to)) : null;
  };
  if (PLANTS_OFF) {
    skip("plant:flag-bubble-first the bubble shown before the flag is sent turns f2 red (ETIUDA_PLANTS=off)");
    skip("plant:flag-greyed a greyed button drawn where no flag can be made turns f1 red (ETIUDA_PLANTS=off)");
    skip("plant:flag-note-dropped a note dropped on a press elsewhere turns f3 red (ETIUDA_PLANTS=off)");
    skip("plant:flag-line-stays an answer's line that stays after it was closed turns f5 red (ETIUDA_PLANTS=off)");
    skip("plant:flag-own-press the button pressed while its bubble stands acting on the flag turns f3 red (ETIUDA_PLANTS=off)");
  } else {
    const u1 = plant("plant-first", /const (\w+) = flagCard\((\w+)\);(\s+if \(!\1 \|\| \1\.refused\))/, "showFlagNote($2);\n    const $1 = flagCard($2);$3");
    let red1 = null;
    if (u1) {
      const p = await boot(u1, { offered: true });
      try { await clickFlag(p, CARD); red1 = await p.evaluate(() => window.__shown.slice()); } finally { await closePage(p); }
    }
    check(!!u1 && !!red1 && red1.length >= 1 && !/"state":"sent"/.test(red1[0]), "plant:flag-bubble-first the bubble shown before the flag is sent turns f2 red", { located: !!u1, red1 });
    const u2 = plant("plant-greyed", /if \(!flagOfferedNow\(\)\) return "";/,
      "if (!flagOfferedNow()) return '<button type=\"button\" class=\"flag-btn\" data-act=\"flag\" disabled style=\"opacity:.4\"><svg class=\"ic\" viewBox=\"0 0 20 20\"></svg></button>';");
    let red2 = null;
    if (u2) { const p = await boot(u2, { offered: false }); try { red2 = await noButton(p); } finally { await closePage(p); } }
    check(!!u2 && !!red2 && !red2.ok, "plant:flag-greyed a greyed button drawn where no flag can be made turns f1 red", { located: !!u2, red2 });
    const u3 = plant("plant-stays", /flagSeen\(id\);(\s+)hooks\.render\(\);/, "$1hooks.render();");
    let red3 = null;
    if (u3) {
      const p = await boot(u3, { offered: true });
      try {
        await clickFlag(p, CARD);
        await p.keyboard.press("Escape");
        await takeEdition(p, CATALOG, EDIT_KEPT);
        await sleep(300);
        await toCard(p, CARD);
        await p.click(lineSel(CARD) + ' [data-line="seen"]');
        await sleep(200);
        red3 = await p.evaluate((m) => !!document.querySelector(m), lineSel(CARD));
      } finally { await closePage(p); }
    }
    check(!!u3 && red3 === true, "plant:flag-line-stays an answer's line that stays after it was closed turns f5 red", { located: !!u3, red3 });
    const u4 = plant("plant-own", /if \(closeOpen && sentOpen === id\)/, "if (false)");
    let red4 = null;
    if (u4) {
      const p = await boot(u4, { offered: true });
      try {
        await clickFlag(p, CARD);
        await p.evaluate((b) => document.querySelector(b).focus(), btnSel(CARD));
        await p.keyboard.press("Enter");
        await sleep(250);
        const fl = await flagOf(p, CARD);
        red4 = { bubble: !!(await bubNow(p)), sent: !!(fl && fl.state === "sent") };
      } finally { await closePage(p); }
    }
    const u5 = plant("plant-note", /if \(!back\) saveFlagNote\(id, note\.value, f\.note, pressing\);/, "");
    let red5 = null;
    if (u5) {
      const p = await boot(u5, { offered: true });
      try {
        await clickFlag(p, CARD);
        await p.keyboard.type("Dropped");
        const pt = await emptyPoint(p); if (pt) await p.mouse.click(pt.x, pt.y);
        await sleep(200);
        red5 = await flagOf(p, CARD);
      } finally { await closePage(p); }
    }
    check(!!u5 && !!red5 && red5.note === "", "plant:flag-note-dropped a note dropped on a press elsewhere turns f3 red", { located: !!u5, red5 });
    check(!!u4 && !!red4 && !(red4.sent && !red4.bubble), "plant:flag-own-press the button pressed while its bubble stands acting on the flag turns f3 red", { located: !!u4, red4 });
  }
} catch (e) {
  check(false, "run crashed: " + (e && e.stack ? e.stack.split("\n").slice(0, 3).join(" | ") : e));
} finally {
  if (browser) await browser.close();
  try { fs.rmSync(lab, { recursive: true, force: true }); } catch (e) {}
}

const want = EXPECTED - (PLANTS_OFF ? 5 : 0);
console.log("RESULT checks=" + checks + " failed=" + fails + (notRun ? " notRun=" + notRun : ""));
console.log("#counts checks=" + checks + " skipped=" + notRun + " failed=" + fails + " expected=" + want);
process.exit(fails || checks !== want ? 1 : 0);
