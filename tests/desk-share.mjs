/* SHARING A CARD WITH A NAMED TEAMMATE: the card's Share button, menu row, picker bubble, refusals and Try again,
 * a shared reply's bubble from the account button with its mark, Keep as my own / Later / Decline and their Undo, "from" mark,
 * and desk-file write on a never-edited desk.
 *
 *   node tests/desk-share.mjs [--engine <file>]
 *
 * Headless Chrome on the built engine page with a mocked E_HOST answering teamJoin, branchIdentity and writeBranch.
 * Exit code is the number of failed checks; 78 when the run could not complete.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const E = require("./engine.js");
const puppeteer = require("puppeteer-core");
const { seatPage } = require("./seat-page.js");

const PRIO = E.belowNormal();
console.log("       this run at " + (PRIO.below ? "below-normal" : "priority " + PRIO.priority) + " priority");

const PLANTS_OFF = process.env.ETIUDA_PLANTS === "off";
const EXPECTED = 56;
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
  en: {
    tip: "Share with a team member…",
    menu: "Share with…",
    heading: "Share this reply",
    sub: "Each person gets a copy to keep or decline.",
    find: "Find a team member",
    noteHint: "Add a line (optional)",
    cancel: "Cancel",
    send: "Send to 2",
    toast: "Shared with Ewa Nowak and Tom Lis.",
    arriving: "Ewa Nowak shared a reply with you",
    markTitle: "Shared with you: 2",
    keptOffer: "Kept as your own: Shared title",
    declinedOffer: "Declined: Second shared",
    later: "Later",
    decline: "Decline",
    keep: "Keep as my own",
    fromMark: "from Ewa Nowak",
    tooLarge: "This reply is too large to share, so nothing was sent.",
    seatLapsed: "This desk has no current seat, so nothing was sent; sharing works again once it has one.",
    sentTo: "Sent to Ewa Nowak",
    notOnTeamTag: "No longer on the team",
    tooManyTag: "Has too many shared replies waiting",
    failedTag: "Not sent: no connection",
    close: "Close",
    again: "Try again",
    sentTwo: "Sent to Ewa Nowak and Tom Lis",
    keptOne: "kept · Tom Lis",
    keptTwo: "kept · 2",
    keptTipLabel: "Kept: ",
  },
  pl: {
    tip: "Udostępnij osobie z zespołu…",
    menu: "Udostępnij…",
    heading: "Udostępnij tę odpowiedź",
    sub: "Każda osoba dostaje kopię, którą zachowa albo odrzuci.",
    find: "Znajdź osobę z zespołu",
    noteHint: "Dodaj wiadomość (nieobowiązkowo)",
    cancel: "Anuluj",
    send: "Wyślij do 2",
    toast: "Udostępniono: Ewa Nowak i Tom Lis.",
    arriving: "Ewa Nowak udostępnia odpowiedź",
    markTitle: "Udostępnione: 2",
    keptOffer: "Zachowano jako własną: Wspólny tytuł",
    declinedOffer: "Odrzucono: Druga karta",
    later: "Później",
    decline: "Odrzuć",
    keep: "Zachowaj jako własną",
    fromMark: "nadawca: Ewa Nowak",
    tooLarge: "Ta odpowiedź jest za duża, by ją udostępnić, więc nic nie wysłano.",
    seatLapsed: "To stanowisko nie ma teraz ważnego miejsca w licencji, więc nic nie wysłano; udostępnianie zadziała ponownie, gdy je odzyska.",
    sentTo: "Wysłano: Ewa Nowak",
    notOnTeamTag: "Nie jest już w zespole",
    tooManyTag: "Ma za dużo oczekujących odpowiedzi",
    failedTag: "Nie wysłano: brak połączenia",
    close: "Zamknij",
    again: "Spróbuj ponownie",
    sentTwo: "Wysłano: Ewa Nowak i Tom Lis",
    keptOne: "zachowana · Tom Lis",
    keptTwo: "zachowana · 2",
    keptTipLabel: "Zachowano: ",
  },
};

const SAMPLE = JSON.parse(fs.readFileSync(path.join(E.ROOT, "shell", "sample-catalog.ec"), "utf8"));
const CATALOG = JSON.stringify(SAMPLE);
const FIRST_ID = SAMPLE.cards[0].id;
const SECOND_ID = SAMPLE.cards[1].id;
const FIRST_SHELF = SAMPLE.cards[0].shelf;

const lab = fs.mkdtempSync(path.join(os.tmpdir(), "etiuda-desk-share-"));
const copyFiles = (dir, htmlText) => {
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "etiuda.html"), htmlText);
  return "file:///" + path.join(dir, "etiuda.html").replace(/\\/g, "/");
};
const RAW = fs.readFileSync(ENGINE, "utf8");
const url = copyFiles(path.join(lab, "page"), RAW);
let browser = null;

async function boot(pageUrl, { lang = "en", theme = "light", onTeam = true, inbox = [], kept = null, off = false } = {}) {
  const ctx = await browser.createBrowserContext();
  const p = await ctx.newPage();
  p.__ctx = ctx;
  p.on("dialog", (d) => { d.dismiss().catch(() => {}); });
  p.on("pageerror", (e) => console.log("       page error: " + String(e && e.message || e).split("\n")[0]));
  await p.setViewport({ width: 1280, height: 860, deviceScaleFactor: 1 });
  await p.emulateMediaFeatures([{ name: "prefers-reduced-motion", value: "reduce" }]);
  await p.evaluateOnNewDocument((lang, theme, onTeam, inbox, kept, off) => {
    try {
      for (const [k, v] of [["eTourDone_v3", "1"], ["eTourInvite_v3", "1"], ["eAgent", "Bench Agent"], ["eNameAsked", "1"], ["eFirstSigninSeen", "1"],
        ["eTheme", theme], ["eUiLang", lang], ["eStill", "1"], ["eMotionOff", "1"]]) localStorage.setItem(k, v);
    } catch (e) {}
    window.__writes = [];
    window.__calls = [];
    window.__shareMode = "ok";
    window.__keepMode = "ok";
    window.__inbox = JSON.parse(JSON.stringify(inbox));
    window.__joinCb = null;
    const shareState = onTeam ? {
      team: "t-0123456789abcdef",
      teammates: [
        { id: "k-1111111111111111", name: "Ewa Nowak" },
        { id: "k-2222222222222222", name: "Tom Lis" },
        { id: "k-3333333333333333", name: "Zofia Kamińska" },
      ],
    } : null;
    if (shareState && kept) shareState.kept = JSON.parse(JSON.stringify(kept));
    if (shareState && off) shareState.off = true;
    window.__keptCalls = [];
    window.__shareState = shareState;
    window.E_HOST = {
      onPickAsk() {},
      branchIdentity: () => Promise.resolve({ id: "k-9999999999999999", key: "a".repeat(64), box: "b".repeat(64) }),
      writeBranch: (stem, text) => {
        window.__writes.push({ stem: String(stem), text: String(text || ""), doc: text ? JSON.parse(text) : null });
        return Promise.resolve({ ok: true, rev: window.__writes.length });
      },
      branchReach: () => false,
      signinState: () => ({ offered: ["google"], signedIn: "google", seat: "held", reached: true }),
      onTeamJoin: (fn) => { window.__joinCb = fn; },
      teamJoin: (op, a, b, c) => {
        window.__calls.push({ op, a, b, c });
        if (op === "state" || op === "held") return Promise.resolve({ sealed: null, join: null, leads: [], share: window.__shareState });
        if (op === "share-to") {
          if (window.__shareMode === "too-large") return Promise.resolve({ ok: false, reason: "too-large" });
          if (window.__shareMode === "seat-lapsed") return Promise.resolve({ ok: false, reason: "seat-lapsed" });
          if (window.__shareMode === "mixed") {
            if (a === "k-2222222222222222") return Promise.resolve({ ok: false, reason: "not-on-team" });
            if (a === "k-3333333333333333") return Promise.resolve({ ok: false, reason: "recipient-full" });
          }
          if (window.__shareMode === "drop") {
            if (a === "k-2222222222222222") return Promise.resolve({ ok: false, reason: "network" });
            if (a === "k-3333333333333333") return Promise.resolve({ ok: false, reason: "recipient-full" });
          }
          return Promise.resolve({ ok: true, id: "b".repeat(32) });
        }
        if (op === "share-inbox") return Promise.resolve({ ok: true, items: window.__inbox.slice() });
        if (op === "share-keep") {
          if (window.__keepMode === "already") return Promise.resolve({ ok: false, already: true, reason: "reply: this reply is already kept in that catalog" });
          if (window.__keepMode === "refuse") return Promise.resolve({ ok: false, reason: "reply: its category is not one this catalog has, so it has nowhere to sit" });
          const parsed = JSON.parse(a);
          const card = JSON.parse(parsed.card);
          const mine = Object.assign({}, card, { id: card.id + "-kept", from: { desk: parsed.from, card: card.id } });
          return Promise.resolve({ ok: true, card: mine });
        }
        if (op === "share-kept") {
          window.__keptCalls.push({ a, b, writes: window.__writes.length, after: window.__calls.map((x) => x.op).slice(0, -1) });
          return Promise.resolve({ ok: true });
        }
        if (op === "share-drop") {
          if (window.__dropMode === "offline") return Promise.resolve({ ok: false, reason: "network" });
          window.__inbox = window.__inbox.filter((x) => x.id !== a);
          return Promise.resolve({ ok: true });
        }
        return Promise.resolve({ ok: true });
      },
    };
  }, lang, theme, onTeam, inbox, kept, off);
  await seatPage(p);
  await E.seedCatalog(p, CATALOG);
  await p.goto(pageUrl, { waitUntil: "load", timeout: 60000 });
  await p.waitForFunction(() => !!document.getElementById("ecYes") || document.querySelectorAll("#list .card").length > 0, { timeout: 30000 });
  if (await p.$("#ecYes")) await p.click("#ecYes");
  await p.waitForFunction(() => document.querySelectorAll("#list .card").length > 0 && !document.getElementById("ecYes")
    && !document.querySelector(".e-launch-veil"), { timeout: 30000 });
  await p.evaluate(() => {
    document.documentElement.classList.add("e-still");
  });
  await sleep(150);
  return p;
}
const closePage = (p) => Promise.race([p.close().then(() => p.__ctx.close()).catch(() => {}), sleep(5000)]);

try {
  browser = await puppeteer.launch({ executablePath: E.browserPath("chrome"), headless: true, args: ["--hide-scrollbars"], protocolTimeout: 120000 });

  /* 1. Off-team: no share button and no Share with… menu row, even on custom card */
  {
    const p = await boot(url, { onTeam: false });
    await p.evaluate((shelf) => {
      pack.custom.push({ id: "u:own-off", c: shelf, t: "Own", en: "Own body." });
      savePack();
      rebuildCards();
    }, FIRST_SHELF);
    const got = await p.evaluate(() => {
      const el = document.querySelector('.card[data-id="u:own-off"] .txt[data-v]');
      el.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true, clientX: 50, clientY: 50 }));
      const items = [...document.querySelectorAll('.e-ctx [role="menuitem"]')].map((b) => b.textContent.trim());
      if (typeof closeCtxMenu === "function") closeCtxMenu(false);
      return {
        btns: document.querySelectorAll('.card .cacts button[data-act="share"]').length,
        menuHas: items.some((x) => /Share/i.test(x)),
      };
    });
    check(got.btns === 0 && !got.menuHas, "1013u1 off-team shows no Share button and no Share menu row", got);
    await closePage(p);
  }

  /* 2. On team: Share button & menu row appear ONLY on own or changed (mod) cards, right after Edit */
  for (const [lang, theme] of [["en", "light"], ["pl", "dark"]]) {
    const W = WORDS[lang];
    const p = await boot(url, { lang, theme, onTeam: true });
    await p.evaluate((fid, shelf) => {
      pack.custom.push({ id: "u:own-1", c: shelf, t: "Own reply", en: "Own text.", pl: "Własny tekst." });
      pack.overrides[fid] = { t: "Edited catalog card" };
      savePack();
      rebuildCards();
    }, FIRST_ID, FIRST_SHELF);
    const res = await p.evaluate((fid, sid) => {
      const actsOf = (id) => [...document.querySelectorAll('.card[data-id="' + id + '"] .cacts button')].map((b) => b.getAttribute("data-act"));
      const menuOf = (id) => {
        const el = document.querySelector('.card[data-id="' + id + '"] .txt[data-v]');
        el.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true, clientX: 50, clientY: 50 }));
        const out = [...document.querySelectorAll('.e-ctx [role="menuitem"]')].map((b) => (b.querySelector("span") || b).textContent.trim());
        if (typeof closeCtxMenu === "function") closeCtxMenu(false);
        return out;
      };
      const b = document.querySelector('.card[data-id="u:own-1"] .cacts button[data-act="share"]');
      return {
        ownActs: actsOf("u:own-1"),
        ovActs: actsOf(fid),
        baseActs: actsOf(sid),
        ownMenu: menuOf("u:own-1"),
        baseMenu: menuOf(sid),
        tip: b ? b.getAttribute("title") : "",
      };
    }, FIRST_ID, SECOND_ID);
    const afterEdit = (arr) => arr.indexOf("edit") >= 0 && arr.indexOf("share") === arr.indexOf("edit") + 1;
    check(afterEdit(res.ownActs) && afterEdit(res.ovActs) && res.baseActs.indexOf("share") < 0
      && res.ownMenu.indexOf(W.menu) >= 0 && res.baseMenu.indexOf(W.menu) < 0 && res.tip === W.tip,
      "1013u2 (" + lang + "/" + theme + ") Share button after Edit and menu row appear only on own/changed cards", res);

    /* 3. Picker bubble, search filter, whole-send refusals keeping bubble & typed note, 2r per-person refusals, and toast on send */
    await p.hover('.card[data-id="u:own-1"]');
    await p.click('.card[data-id="u:own-1"] .cacts button[data-act="share"]');
    await p.waitForSelector(".e-share-bub", { timeout: 5000 });
    const openInfo = await p.evaluate(() => {
      const b = document.querySelector(".e-share-bub");
      const rows = [...b.querySelectorAll(".e-share-row")].map((r) => r.textContent.trim());
      return {
        w: Math.round(b.getBoundingClientRect().width),
        h: (b.querySelector("h3") || {}).textContent || "",
        sub: (b.querySelector(".e-share-sub") || {}).textContent || "",
        findPh: (b.querySelector(".e-share-find") || {}).placeholder || "",
        notePh: (b.querySelector(".e-share-note") || {}).placeholder || "",
        rows,
      };
    });
    check(openInfo.w === 372 && openInfo.h === W.heading && openInfo.sub === W.sub
      && openInfo.findPh === "" && openInfo.notePh === W.noteHint
      && openInfo.rows.length === 3 && openInfo.rows.every((r) => !/9999/.test(r)),
      "1013u3 (" + lang + ") Share bubble carries the copywriter's words and the newest roster only, with no search for three", openInfo);

    /* Filter, tick two, type note, trigger too-large then seat-lapsed refusal */
    await p.type(".e-share-note", "Keep this handy");
    const mateRow = (i) => '.e-share-row[data-mate="k-' + String(i).repeat(16) + '"]';
    await p.click(mateRow(1));
    await p.click(mateRow(2));
    const sendTxt = await p.$eval('.e-share-bub [data-share="send"]', (b) => b.textContent.trim());
    await p.evaluate(() => { window.__shareMode = "too-large"; });
    await p.click('.e-share-bub [data-share="send"]');
    await sleep(60);
    const largeState = await p.evaluate(() => ({
      stillOpen: !!document.querySelector(".e-share-bub"),
      note: (document.querySelector(".e-share-note") || {}).value || "",
      why: (document.querySelector(".e-share-why") || {}).textContent || "",
      checked: document.querySelectorAll('.e-share-row[aria-checked="true"]').length,
    }));
    await p.evaluate(() => { window.__shareMode = "seat-lapsed"; });
    await p.click('.e-share-bub [data-share="send"]');
    await sleep(60);
    const seatWhy = await p.$eval(".e-share-why", (e) => e.textContent);
    check(sendTxt === W.send && largeState.stillOpen && largeState.note === "Keep this handy"
      && largeState.checked === 2 && largeState.why === W.tooLarge && seatWhy === W.seatLapsed,
      "1013u4 (" + lang + ") whole-send refusals keep bubble, ticks and note with exact words", { sendTxt, largeState, seatWhy });

    /* Per-person refusals (mixed): Ewa succeeds, Tom not-on-team, Zofia too many waiting */
    const shareNow = () => p.evaluate(() => ({
      h: (document.querySelector(".e-share-bub h3") || {}).textContent || "",
      rows: [...document.querySelectorAll(".e-share-bub .e-share-row")].map((r) => ({ name: r.querySelector(".e-share-name").textContent,
        said: (r.querySelector("small") || {}).textContent || "", ticked: r.getAttribute("aria-checked") === "true", off: r.disabled })),
      send: (document.querySelector('.e-share-bub [data-share="send"]') || {}).textContent || "",
      sendOff: (document.querySelector('.e-share-bub [data-share="send"]') || {}).disabled,
      cancel: (document.querySelector('.e-share-bub [data-share="cancel"]') || {}).textContent || "",
    }));
    await p.click(mateRow(3));
    await p.evaluate(() => { window.__shareMode = "mixed"; });
    await p.click('.e-share-bub [data-share="send"]');
    await sleep(80);
    const r2 = await shareNow();
    check(r2.h === W.sentTo && r2.rows.map((r) => r.said).join("|") === ["" + (lang === "pl" ? "Wysłano" : "Sent"), W.notOnTeamTag, W.tooManyTag].join("|")
      && r2.rows.every((r) => r.off && !r.ticked) && r2.sendOff && r2.send === W.again && r2.cancel === W.close,
      "1013u5 (" + lang + ") each person refused is named with the reason, nobody left to send to again", r2);
    await p.click('.e-share-bub [data-share="cancel"]');
    await sleep(60);

    /* Try again sends to those who did not get it, and to nobody else */
    const openShare = async () => {
      await p.hover('.card[data-id="u:own-1"]');
      await p.click('.card[data-id="u:own-1"] .cacts button[data-act="share"]');
      await p.waitForSelector(".e-share-bub", { timeout: 5000 });
    };
    await openShare();
    for (const i of [1, 2, 3]) await p.click(mateRow(i));
    await p.evaluate(() => { window.__shareMode = "drop"; });
    await p.click('.e-share-bub [data-share="send"]');
    await sleep(80);
    const failed = await shareNow();
    await p.evaluate(() => { window.__shareMode = "ok"; window.__calls.length = 0; });
    await p.click('.e-share-bub [data-share="send"]');
    await sleep(80);
    const retried = await shareNow();
    const asked = await p.evaluate(() => window.__calls.filter((c) => c.op === "share-to").map((c) => c.a));
    check(failed.rows.filter((r) => r.ticked).map((r) => r.name).join() === "Tom Lis" && failed.rows[1].said === W.failedTag && failed.send === W.again && !failed.sendOff
      && asked.join() === "k-2222222222222222" && retried.h === W.sentTwo && retried.sendOff,
      "1013u5b (" + lang + ") who did not get it stays ticked with the reason, and Try again sends to them alone", { failed, asked, retried });
    await p.click('.e-share-bub [data-share="cancel"]');
    await sleep(60);

    /* Clean send -> closes bubble + shows toast */
    await p.hover('.card[data-id="u:own-1"]');
    await p.click('.card[data-id="u:own-1"] .cacts button[data-act="share"]');
    await p.waitForSelector(".e-share-bub", { timeout: 5000 });
    await p.evaluate(() => { window.__shareMode = "ok"; });
    await p.click(mateRow(1));
    await p.click(mateRow(2));
    await p.click('.e-share-bub [data-share="send"]');
    await sleep(80);
    const sentState = await p.evaluate(() => ({
      closed: !document.querySelector(".e-share-bub"),
      toast: (document.getElementById("toast") || {}).textContent || "",
    }));
    check(sentState.closed && sentState.toast === W.toast, "1013u6 (" + lang + ") clean send closes bubble and shows toast", sentState);
    await closePage(p);
  }

  /* 4. Recipient (never-edited desk!): arriving row + bubble, Later/Show, Keep verdict-first + refusal writes nothing, Keep adds with from + survives later page edit, Decline removes */
  for (const lang of ["en", "pl"]) {
    const W = WORDS[lang];
    const inbox = [
      {
        id: "a".repeat(32),
        from: "k-1111111111111111",
        fromName: "Ewa Nowak",
        team: "t-0123456789abcdef",
        note: "This calmed two customers today.",
        card: { id: "u:shared-ewa", shelf: FIRST_SHELF, bodyShape: "plain", title: { en: "Shared title", pl: "Wspólny tytuł" }, body: { en: "Shared body.", pl: "Wspólna treść." } },
      },
      {
        id: "c".repeat(32),
        from: "k-2222222222222222",
        fromName: "Tom Lis",
        team: "t-0123456789abcdef",
        note: "",
        card: { id: "u:shared-tom", shelf: FIRST_SHELF, bodyShape: "plain", title: { en: "Second shared", pl: "Druga karta" }, body: { en: "Second body.", pl: "Druga treść." } },
      },
    ];
    const p = await boot(url, { lang, onTeam: true, inbox });
    await p.waitForSelector(".e-share-in-bub", { timeout: 5000 });
    const arrState = await p.evaluate(() => {
      const bub = document.querySelector(".e-share-in-bub"), btn = document.getElementById("signinBtn");
      const b = bub.getBoundingClientRect(), a = btn.getBoundingClientRect(), tip = bub.querySelector(".bub-tip").getBoundingClientRect(), cx = tip.left + tip.width / 2;
      return {
        onPage: !!document.querySelector("#list #eShareRow, #list .e-share-in-bub"),
        fromButton: cx >= a.left - 1 && cx <= a.right + 1 && b.top >= a.bottom - 1,
        mark: !!btn.querySelector(".share-dot"), title: btn.title,
        h: (bub.querySelector("h3") || {}).textContent || "",
        preview: (bub.querySelector(".e-share-preview") || {}).textContent || "",
        count: (bub.querySelector(".e-share-in-n") || {}).textContent || "",
        later: (bub.querySelector('[data-share-in="later"]') || {}).textContent || "",
        decline: (bub.querySelector('[data-share-in="decline"]') || {}).textContent || "",
        keep: (bub.querySelector('[data-share-in="keep"]') || {}).textContent || "",
      };
    });
    check(!arrState.onPage && arrState.fromButton && arrState.mark && arrState.title === W.markTitle
      && arrState.h === W.arriving && arrState.preview.indexOf(lang === "pl" ? "Wspólna treść." : "Shared body.") >= 0 && arrState.count === (lang === "pl" ? "1 z 2" : "1 of 2")
      && arrState.later === W.later && arrState.decline === W.decline && arrState.keep === W.keep,
      "1013u7 (" + lang + ") an arriving reply is a bubble from the account button with a mark on it and nothing on the page", arrState);

    /* Later closes the bubble and leaves the mark; the button's press shows it again */
    await p.click('.e-share-in-bub [data-share-in="later"]');
    await sleep(600);
    const laterState = await p.evaluate(() => ({
      bubClosed: !document.querySelector(".e-share-in-bub:not(.e-gone)"),
      mark: !!document.querySelector("#signinBtn .share-dot"),
    }));
    await p.click("#signinBtn");
    await p.waitForSelector(".e-share-in-bub:not(.e-gone)", { timeout: 5000 });
    const reShown = await p.evaluate(() => !document.getElementById("signinPanel"));

    /* Keep verdict refusal writes nothing */
    await p.evaluate(() => { window.__keepMode = "refuse"; window.__writes.length = 0; });
    await p.click('.e-share-in-bub [data-share-in="keep"]');
    await sleep(80);
    const refuseState = await p.evaluate(() => ({
      customLen: (pack.custom || []).length,
      writes: window.__writes.filter((w) => w.text).length,
      why: (document.querySelector(".e-share-in-why") || {}).textContent || "",
      stillInbox: window.__inbox.length,
    }));
    check(laterState.bubClosed && laterState.mark && reShown
      && refuseState.customLen === 0 && refuseState.writes === 0 && !!refuseState.why && refuseState.stillInbox === 2,
      "1013u8 (" + lang + ") Later leaves the mark, the button shows the reply again, and a refused Keep writes nothing and keeps the reply", { laterState, reShown, refuseState });

    /* Keep yes on never-edited desk -> adds the reply with its from mark, writes the desk branch carrying it, shows the next one */
    await p.evaluate(() => { window.__keepMode = "ok"; });
    await p.click('.e-share-in-bub [data-share-in="keep"]');
    await sleep(120);
    const keptNow = () => p.evaluate(() => {
      const keptCard = (pack.custom || []).find((c) => c && c.id === "u:shared-ewa-kept");
      const badge = document.querySelector('.card[data-id="u:shared-ewa-kept"] .cbadge.from');
      const lastWrite = window.__writes[window.__writes.length - 1];
      const writtenCard = lastWrite && lastWrite.doc && lastWrite.doc.cards && lastWrite.doc.cards.find((c) => c.id === "u:shared-ewa-kept");
      return {
        keptFrom: keptCard && keptCard.from,
        badgeTxt: badge ? badge.textContent.trim() : "",
        badgeTip: badge ? badge.getAttribute("title") || "" : "",
        writtenFrom: writtenCard && writtenCard.from,
        head: (document.querySelector(".e-share-in-bub:not(.e-gone) h3") || {}).textContent || "",
        offer: (document.querySelector("#eUndo p") || {}).textContent || "",
        told: window.__calls.filter((c) => c.op === "share-drop" || c.op === "share-kept").length,
      };
    });
    const keptState = await keptNow();
    check(!!keptState.keptFrom && keptState.keptFrom.desk === "k-1111111111111111" && keptState.keptFrom.card === "u:shared-ewa"
      && keptState.badgeTxt === W.fromMark && keptState.badgeTip.indexOf("Ewa Nowak") >= 0
      && !!keptState.writtenFrom && keptState.writtenFrom.desk === "k-1111111111111111"
      && keptState.offer === W.keptOffer && keptState.told === 0 && keptState.head.indexOf("Tom Lis") >= 0,
      "1013u9 (" + lang + ") Keep as my own asks the verdict first, adds the reply with its from mark, writes the branch, offers Undo and shows the next, telling the service nothing yet", keptState);

    /* Undo takes the kept reply back and shows it again */
    await p.click("#eUndoBtn");
    await sleep(200);
    const undone = await keptNow();
    check(!undone.keptFrom && !undone.writtenFrom && undone.head === W.arriving && undone.told === 0,
      "1013u9b (" + lang + ") its Undo takes the reply off the desk and its file and shows it in the bubble again", undone);
    await p.click('.e-share-in-bub [data-share-in="keep"]');
    await sleep(120);

    /* Decline, its Undo, and Decline again left to pass */
    await p.click('.e-share-in-bub [data-share-in="decline"]');
    await sleep(120);
    const decNow = () => p.evaluate(() => ({
      mark: !!document.querySelector("#signinBtn .share-dot"),
      bubGone: !document.querySelector(".e-share-in-bub:not(.e-gone)"),
      head: (document.querySelector(".e-share-in-bub:not(.e-gone) h3") || {}).textContent || "",
      offer: (document.querySelector("#eUndo p") || {}).textContent || "",
      inboxLen: window.__inbox.length,
    }));
    const declined = await decNow();
    await p.click("#eUndoBtn");
    await sleep(200);
    const undec = await decNow();
    check(declined.offer === W.declinedOffer && declined.bubGone && !declined.mark && declined.inboxLen === 1 && undec.head.indexOf("Tom Lis") >= 0 && undec.mark && undec.inboxLen === 1,
      "1013u10b (" + lang + ") Decline offers Undo, which brings the reply back into the bubble; the service is not told meanwhile", { declined, undec });
    await p.click('.e-share-in-bub [data-share-in="decline"]');
    await sleep(120);
    await p.click("#eUndoX");
    await sleep(120);
    const decState = await decNow();

    /* Later page edit on another card -> kept card survives in pack.custom AND branch write with from! */
    await p.evaluate((sid) => {
      window.__writes.length = 0;
      pack.overrides[sid] = { t: "Edited another card" };
      savePack([sid]);
      rebuildCards();
      return writeDeskBranch();
    }, SECOND_ID);
    await sleep(60);
    const afterEdit = await p.evaluate(() => {
      const keptCard = (pack.custom || []).find((c) => c && c.id === "u:shared-ewa-kept");
      const lastWrite = window.__writes[window.__writes.length - 1];
      const writtenCard = lastWrite && lastWrite.doc && lastWrite.doc.cards && lastWrite.doc.cards.find((c) => c.id === "u:shared-ewa-kept");
      return { customFrom: keptCard && keptCard.from, writtenFrom: writtenCard && writtenCard.from };
    });
    check(!decState.mark && decState.bubGone && decState.inboxLen === 0
      && !!afterEdit.customFrom && afterEdit.customFrom.desk === "k-1111111111111111"
      && !!afterEdit.writtenFrom && afterEdit.writtenFrom.desk === "k-1111111111111111",
      "1013u10 (" + lang + ") a Decline left to pass is told the service and clears the mark, and the kept reply survives a later edit with from", { decState, afterEdit });
    await closePage(p);
  }

  /* 4b. The sender's "kept" mark (board 1013, piece 5), and the receipt a Keep sends */
  for (const lang of ["en", "pl"]) {
    const W = WORDS[lang];
    const T1 = "2026-11-18T10:00:00.000Z", T2 = "2026-11-19T09:30:00.000Z";
    const oneKept = { "u:own-k": [{ id: "k-2222222222222222", name: "Tom Lis", at: T1 }] };
    const twoKept = { "u:own-k": [{ id: "k-2222222222222222", name: "Tom Lis", at: T1 }, { id: "k-1111111111111111", name: "Ewa Nowak", at: T2 }] };
    const markOf = (p) => p.evaluate(() => {
      const b = document.querySelector('.card[data-id="u:own-k"] .cbadge.kept');
      return { txt: b ? b.textContent.trim() : "", tip: b ? b.getAttribute("title") || "" : "", n: document.querySelectorAll('.card[data-id="u:own-k"] .cbadge.kept').length };
    });
    const addOwn = (p) => p.evaluate((shelf) => {
      pack.custom.push({ id: "u:own-k", c: shelf, t: "Own kept", en: "Own body." });
      savePack();
      rebuildCards();
    }, FIRST_SHELF);
    /* The page's one form for a day, from the oracle's own month tables: no year in this year. */
    const dateOf = async (p, iso) => { const d = new Date(iso);
      const months = lang === "pl" ? ["sty", "lut", "mar", "kwi", "maj", "cze", "lip", "sie", "wrz", "paź", "lis", "gru"]
        : ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
      return d.getDate() + " " + months[d.getMonth()] + (d.getFullYear() === new Date().getFullYear() ? "" : " " + d.getFullYear()); };
    {
      const p = await boot(url, { lang, onTeam: true, kept: oneKept });
      await addOwn(p);
      await sleep(80);
      const m1 = await markOf(p);
      const d1 = await dateOf(p, T1);
      check(m1.n === 1 && m1.txt === W.keptOne && m1.tip === W.keptTipLabel + "Tom Lis, " + d1,
        "1013k1 (" + lang + ") one keeper: the card wears the sheet's mark with that person's name and a tooltip of one line", { m1, d1 });
      await p.reload({ waitUntil: "load" });
      await p.waitForFunction(() => document.querySelectorAll("#list .card").length > 0, { timeout: 30000 });
      await addOwn(p);
      await sleep(150);
      const m3 = await markOf(p);
      check(m3.n === 1 && m3.txt === W.keptOne,
        "1013k3 (" + lang + ") after a restart the page asks the shell again and the mark is back, from the desk's record and not the page's", { m3 });
      await closePage(p);
    }
    {
      const p = await boot(url, { lang, onTeam: true, kept: twoKept });
      await addOwn(p);
      await sleep(80);
      const m2 = await markOf(p);
      const d1 = await dateOf(p, T1), d2 = await dateOf(p, T2);
      check(m2.n === 1 && m2.txt === W.keptTwo && m2.tip === W.keptTipLabel + "Tom Lis, " + d1 + "\n" + W.keptTipLabel + "Ewa Nowak, " + d2,
        "1013k2 (" + lang + ") several keepers: the mark counts them and the tooltip has one line per person", { m2, d1, d2 });
      await closePage(p);
    }
    {
      const mk = (id, from, name) => ({ id, from, fromName: name, team: "t-0123456789abcdef", note: "",
        card: { id: "u:shared-r", shelf: FIRST_SHELF, bodyShape: "plain", title: { en: "R" }, body: { en: "Body." } } });
      const p = await boot(url, { lang, onTeam: true, inbox: [mk("a".repeat(32), "k-1111111111111111", "Ewa Nowak")] });
      await p.waitForSelector(".e-share-in-bub", { timeout: 5000 });
      await p.click('.e-share-in-bub [data-share-in="keep"]');
      await sleep(150);
      await p.click("#eUndoX");
      await sleep(120);
      const kept = await p.evaluate(() => window.__keptCalls.slice());
      const p2 = await boot(url, { lang, onTeam: true, inbox: [mk("c".repeat(32), "k-2222222222222222", "Tom Lis")] });
      await p2.waitForSelector(".e-share-in-bub", { timeout: 5000 });
      await p2.click('.e-share-in-bub [data-share-in="decline"]');
      await sleep(120);
      await p2.click("#eUndoX");
      await sleep(120);
      const declined = await p2.evaluate(() => ({ kept: window.__keptCalls.length, ops: window.__calls.map((c) => c.op) }));
      check(kept.length === 1 && kept[0].a === "k-1111111111111111" && kept[0].b === "u:shared-r" && kept[0].writes >= 1
        && kept[0].after.indexOf("share-keep") >= 0 && kept[0].after.indexOf("share-drop") < 0
        && declined.kept === 0 && declined.ops.indexOf("share-drop") >= 0,
        "1013k4 (" + lang + ") a Keep whose Undo has passed sends one receipt naming the sender and the card after the page's own write, and a decline sends none", { kept, declined });
      await closePage(p);
      await closePage(p2);
    }
    /* A quit while Keep's Undo stands: the reply is offered again at the next start, and Keep finds it held. */
    if (lang === "en") {
      const item = [{ id: "e".repeat(32), from: "k-1111111111111111", fromName: "Ewa Nowak", team: "t-0123456789abcdef", note: "",
        card: { id: "u:shared-r", shelf: FIRST_SHELF, bodyShape: "plain", title: { en: "R" }, body: { en: "Body." } } }];
      const held = (p) => p.evaluate(() => ({ copies: (pack.custom || []).filter((c) => c && c.from && c.from.card === "u:shared-r").length,
        told: window.__calls.filter((c) => c.op === "share-kept" || c.op === "share-drop").map((c) => c.op), bub: !!document.querySelector(".e-share-in-bub") }));
      const keepIt = async (p) => { await p.waitForSelector(".e-share-in-bub", { timeout: 8000 }); await p.click('.e-share-in-bub [data-share-in="keep"]'); await sleep(200); };
      const p = await boot(url, { lang, onTeam: true, inbox: item });
      await keepIt(p);
      await p.reload({ waitUntil: "load" });
      await keepIt(p);
      const again = await held(p);
      const p2 = await boot(url, { lang, onTeam: true, inbox: item });
      await p2.evaluate(() => { window.__keepMode = "already"; });
      await keepIt(p2);
      const shell = await held(p2);
      const told = (x) => x.told.join() === "share-kept,share-drop" && !x.bub;
      check(again.copies === 1 && told(again) && shell.copies === 0 && !shell.told.length && shell.bub,
        "1013al2 (" + lang + ") a reply kept before a quit is not kept twice: the sender is told and the item dropped; the shell's word alone, with no such reply here, keeps the item and tells nobody", { again, shell });
      await closePage(p);
      await closePage(p2);
    }
    /* The sender corrects a reply already kept and shares it again: what the bubble shows is what Keep keeps. */
    if (lang === "en") {
      const p = await boot(url, { lang, onTeam: true, inbox: [{ id: "f".repeat(32), from: "k-1111111111111111", fromName: "Ewa Nowak", team: "t-0123456789abcdef", note: "",
        card: { id: "u:shared-r", shelf: FIRST_SHELF, bodyShape: "plain", title: { en: "R" }, body: { en: "Body.", pl: "Treść poprawiona." } } }] });
      await p.waitForSelector(".e-share-in-bub", { timeout: 8000 });
      await p.evaluate((shelf) => {
        pack.custom.push({ id: "u:shared-r-kept", c: shelf, t: "R", en: "Body.", pl: "Treść.", from: { desk: "k-1111111111111111", card: "u:shared-r" } });
        savePack();
        rebuildCards();
      }, FIRST_SHELF);
      await p.click('.e-share-in-bub [data-share-in="keep"]');
      await sleep(200);
      const both = await p.evaluate(() => ({ mine: (pack.custom || []).filter((c) => c && c.from && c.from.card === "u:shared-r").map((c) => ({ id: c.id, pl: c.pl })), undo: !!document.getElementById("eUndo") }));
      check(both.mine.length === 2 && both.mine[0].pl === "Treść." && both.mine[1].pl === "Treść poprawiona." && both.mine[0].id !== both.mine[1].id && both.undo,
        "1013al3 (" + lang + ") a kept reply shared again with new words in one language is kept as a second reply of its own, with its Undo", both);
      await closePage(p);
    }
  }

  /* 4b. The lead's switch (board 1013, piece 6): off draws no Share anywhere; waiting and kept cards stay; on restores it. */
  {
    const inboxW = [{
      id: "d".repeat(32), from: "k-1111111111111111", fromName: "Ewa Nowak", team: "t-0123456789abcdef", note: "",
      card: { id: "u:shared-sw", shelf: FIRST_SHELF, bodyShape: "plain", title: { en: "Waiting while off" }, body: { en: "Waiting body." } },
    }];
    const p = await boot(url, { onTeam: true, off: true, inbox: inboxW });
    await p.evaluate((shelf) => {
      pack.custom.push({ id: "u:own-sw", c: shelf, t: "Own", en: "Own body." });
      pack.custom.push({ id: "u:kept-sw", c: shelf, t: "Kept", en: "Kept body.", from: { desk: "k-1111111111111111", card: "u:orig" } });
      savePack();
      rebuildCards();
    }, FIRST_SHELF);
    const swView = () => p.evaluate(() => {
      const el = document.querySelector('.card[data-id="u:own-sw"] .txt[data-v]');
      el.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true, clientX: 50, clientY: 50 }));
      const items = [...document.querySelectorAll('.e-ctx [role="menuitem"]')].map((b) => b.textContent.trim());
      if (typeof closeCtxMenu === "function") closeCtxMenu(false);
      return {
        btns: document.querySelectorAll('.card .cacts button[data-act="share"]').length,
        menuHas: items.some((x) => /Share/i.test(x)),
        row: !!document.querySelector("#signinBtn .share-dot"),
        bub: !!document.querySelector(".e-share-in-bub"),
        keptBadge: !!document.querySelector('.card[data-id="u:kept-sw"] .cbadge.from'),
      };
    });
    await p.waitForSelector(".e-share-in-bub", { timeout: 5000 });
    const offView = await swView();
    check(offView.btns === 0 && !offView.menuHas,
      "1013sw5 while the team's sharing is off a card draws no Share button and its menu offers no Share row", offView);
    check(offView.row && offView.bub && offView.keptBadge,
      "1013sw6 while sharing is off a reply already waiting keeps its mark and bubble, and a card already kept keeps its from mark", offView);
    await p.click('.e-share-in-bub [data-share-in="keep"]');
    await sleep(120);
    const keptOff = await p.evaluate(() => ({ kept: (window.__calls || []).some((c) => c.op === "share-keep"), card: !!(pack.custom || []).find((c) => c && c.id === "u:shared-sw-kept") }));
    await p.evaluate(() => { const st = Object.assign({}, window.__shareState); delete st.off; window.__shareState = st; window.__joinCb({ sealed: null, join: null, leads: [], share: st }); });
    await sleep(120);
    const onView = await swView();
    check(keptOff.kept && keptOff.card && onView.btns >= 1 && onView.menuHas,
      "1013sw7 Keep still works while off, and when the switch comes back on the Share button and menu row are drawn again", { keptOff, onView });
    await closePage(p);
  }

  /* 4b. Keep refused for a former spelling: one line sends the receiver to Decline and to the sender, named where the item names them;
     nothing is kept or written. The first item names its sender, the second does not. */
  const KEEP_REFUSED = {
    en: ["This reply uses {Z}, which Etiuda no longer fills, so it cannot be kept as it is. Decline it, and ask Ewa Nowak, who shared it, to mend it and share it again.",
      "This reply uses {TOPIC}, which Etiuda no longer fills, so it cannot be kept as it is. Decline it, and ask the person who shared it to mend it and share it again."],
    pl: ["Ta odpowiedź zawiera {Z}, której Etiuda już nie wypełnia, więc nie można jej zachować w tej postaci. Należy ją odrzucić i poprosić osobę, która ją udostępniła (Ewa Nowak), o poprawienie i ponowne udostępnienie.",
      "Ta odpowiedź zawiera {TOPIC}, której Etiuda już nie wypełnia, więc nie można jej zachować w tej postaci. Należy ją odrzucić i poprosić osobę, która ją udostępniła, o poprawienie i ponowne udostępnienie."],
  };
  const retiredInbox = () => [
    { id: "e".repeat(32), from: "k-1111111111111111", fromName: "Ewa Nowak", team: "t-0123456789abcdef", note: "",
      card: { id: "u:shared-old", shelf: FIRST_SHELF, bodyShape: "plain", title: { en: "Old" }, body: { en: "Hello {Z} you." } } },
    { id: "f".repeat(32), from: "k-2222222222222222", team: "t-0123456789abcdef", note: "",
      card: { id: "u:shared-old2", shelf: FIRST_SHELF, bodyShape: "plain", title: { en: "Old two" }, body: { en: "On {TOPIC}." } } },
  ];
  const keepRefused = async (pageUrl, lang, n = 2) => {
    const p = await boot(pageUrl, { lang, onTeam: true, inbox: retiredInbox() });
    try {
      const said = [];
      for (let i = 0; i < n; i++) {
        await p.waitForSelector(".e-share-in-bub", { timeout: 5000 });
        await p.evaluate(() => { window.__writes.length = 0; });
        await p.click('.e-share-in-bub [data-share-in="keep"]');
        await p.waitForFunction(() => !!(document.querySelector(".e-share-in-why") || {}).textContent || (pack.custom || []).length > 0, { timeout: 5000 }).catch(() => {});
        said.push(await p.evaluate(() => ({ why: (document.querySelector(".e-share-in-why") || {}).textContent || "",
          kept: (pack.custom || []).length, writes: window.__writes.filter((w) => w.text).length })));
        if (i + 1 < n) await p.click('.e-share-in-bub [data-share-in="decline"]');
      }
      return said;
    } finally { await closePage(p); }
  };
  for (const lang of ["en", "pl"]) {
    const said = await keepRefused(url, lang);
    check(said.length === 2 && said.every((x, i) => x.why === KEEP_REFUSED[lang][i] && x.kept === 0 && x.writes === 0),
      "1013ur (" + lang + ") Keep on a reply writing a former spelling keeps nothing and says one line: Decline it and ask its sender, by name where the item names them", said);
  }

  /* A Decline the service never heard of: the reply is not offered again, and is let go when the service answers. */
  {
    const one = retiredInbox().slice(0, 1);
    const p = await boot(url, { onTeam: true, inbox: one });
    try {
      await p.waitForSelector(".e-share-in-bub", { timeout: 5000 });
      await p.evaluate(() => { window.__dropMode = "offline"; });
      await p.click('.e-share-in-bub [data-share-in="decline"]');
      await p.click("#eUndoX");
      await p.waitForFunction(() => window.__calls.some((c) => c.op === "share-drop"), { timeout: 5000 });
      await p.reload({ waitUntil: "load", timeout: 60000 });
      await p.waitForFunction(() => !!document.querySelector(".e-share-in-bub") || (!!window.__calls && window.__calls.some((c) => c.op === "share-drop")), { timeout: 30000 }).catch(() => {});
      const again = await p.evaluate(() => ({ offered: !!document.querySelector(".e-share-in-bub"), dropped: window.__calls.filter((c) => c.op === "share-drop").map((c) => c.a) }));
      check(!again.offered && again.dropped.join() === one[0].id, "a declined reply the service was not told of is not offered again, and is dropped at the next start", again);
    } finally { await closePage(p); }
  }

  /* 4c. A shared reply with next links: Keep carries the ones the recipient's catalog has and drops the rest; a Keep that fails leaves
     the buttons usable and says the one line. */
  const nextInbox = () => [{ id: "a".repeat(32), from: "k-1111111111111111", fromName: "Ewa Nowak", team: "t-0123456789abcdef", note: "",
    card: { id: "u:shared-nx", shelf: FIRST_SHELF, bodyShape: "plain", title: { en: "Linked" }, body: { en: "Body." },
      next: [{ to: FIRST_ID }, { to: "u:not-here" }] } }];
  const keepNext = async (pageUrl, inbox) => {
    const p = await boot(pageUrl, { onTeam: true, inbox });
    try {
      await p.waitForSelector(".e-share-in-bub", { timeout: 5000 });
      await p.click('.e-share-in-bub [data-share-in="keep"]');
      await sleep(250);
      return await p.evaluate(() => {
        const c = (pack.custom || []).find((x) => x && x.id === "u:shared-nx-kept");
        return { kept: !!c, next: c && Array.isArray(c.next) ? c.next.map((e) => e.to) : null,
          off: [...document.querySelectorAll('.e-share-in-bub [data-share-in]')].map((b) => b.disabled),
          why: (document.querySelector(".e-share-in-why") || {}).textContent || "" };
      });
    } finally { await closePage(p); }
  };
  const nextKept = await keepNext(url, nextInbox());
  check(nextKept.kept && JSON.stringify(nextKept.next) === JSON.stringify([FIRST_ID]),
    "1013nx Keep on a reply with next links keeps it with the links its recipient's catalog has and drops the rest", nextKept);
  const noBody = nextInbox(); noBody[0].card.body = { en: "" };
  const nextFailed = await keepNext(url, noBody);
  check(!nextFailed.kept && nextFailed.off.length === 3 && nextFailed.off.every((x) => x === false) && nextFailed.why === "This reply could not be kept just now.",
    "1013nf a Keep the page cannot make leaves Later, Decline and Keep usable and says the one line", nextFailed);

  /* 4d. A Keep whose save is refused keeps nothing: the reply stays in the inbox, is not in the desk's replies, and Keep is usable again. */
  const keepRefusedWrite = async (pageUrl) => {
    const p = await boot(pageUrl, { onTeam: true, inbox: nextInbox() });
    try {
      await p.waitForSelector(".e-share-in-bub", { timeout: 5000 });
      await p.evaluate(() => {
        const real = Storage.prototype.setItem;
        Storage.prototype.setItem = function (k, v) { if (/Pack/.test(String(k))) throw new Error("full"); return real.apply(this, arguments); };
      });
      await p.click('.e-share-in-bub [data-share-in="keep"]');
      await sleep(300);
      return await p.evaluate(() => ({
        inReplies: (pack.custom || []).some((x) => x && x.id === "u:shared-nx-kept"),
        stillAsked: !!document.querySelector(".e-share-in-bub"),
        dropped: window.__calls.some((c) => c.op === "share-drop"),
        off: [...document.querySelectorAll('.e-share-in-bub [data-share-in]')].map((b) => b.disabled),
        why: (document.querySelector(".e-share-in-why") || {}).textContent || "" }));
    } finally { await closePage(p); }
  };
  const refusedKeep = await keepRefusedWrite(url);
  check(!refusedKeep.inReplies && refusedKeep.stillAsked && !refusedKeep.dropped && refusedKeep.off.every((x) => x === false) && refusedKeep.why === "Not kept: it could not be saved on this computer.",
    "1013ks a Keep whose write is refused leaves the reply in the inbox and out of the desk's replies, says the one line and leaves the buttons usable", refusedKeep);

  /* 4e. Never beside another: while an Undo line or a bubble can be seen it waits, and opens once they are gone. */
  {
    const p = await boot(url, { onTeam: true });
    await p.evaluate((items) => {
      window.offerUndo("Something done", () => {});
      const b = document.createElement("div");
      b.className = "bub"; b.id = "otherBub"; b.setAttribute("role", "status"); b.textContent = "Another";
      b.style.cssText = "position:fixed;left:8px;bottom:8px;width:80px;height:30px";
      document.body.appendChild(b);
      window.__inbox = items;
      const st = Object.assign({}, window.__shareState, { inbox: 1 });
      window.__shareState = st;
      window.__joinCb({ sealed: null, join: null, leads: [], share: st });
    }, nextInbox());
    const seen = () => p.evaluate(() => ({ bub: !!document.querySelector(".e-share-in-bub:not(.e-gone)"), mark: !!document.querySelector("#signinBtn .share-dot") }));
    await sleep(900);
    const both = await seen();
    await p.click("#eUndoX");
    await sleep(900);
    const bubbleOnly = await seen();
    await p.evaluate(() => document.getElementById("otherBub").remove());
    await sleep(900);
    const clear = await seen();
    check(!both.bub && both.mark && !bubbleOnly.bub && clear.bub,
      "1013al a shared reply's bubble waits while an Undo line or another bubble can be seen, its mark on the button, and opens once they are gone", { both, bubbleOnly, clear });
    await p.click("#signinBtn");
    await sleep(200);
    const pressed = await p.evaluate(() => ({ bub: !!document.querySelector(".e-share-in-bub:not(.e-gone)"), account: !!document.getElementById("signinPanel") }));
    check(!pressed.bub && pressed.account, "1013ab a press on the button while the reply is up closes it and opens the account", pressed);
    await closePage(p);
  }

  /* The three name filters fold accents, as the search does: a plain "lukasz" or "lodz" finds the name written with its letters. */
  {
    const p = await boot(url, { onTeam: true });
    await p.evaluate((shelf) => {
      pack.custom.push({ id: "u:own-fold", c: shelf, t: "Own", en: "Own body." });
      savePack();
      rebuildCards();
      for (let i = 0; i < 6; i++) window.__shareState.teammates.push({ id: "k-" + String(i + 4).repeat(16), name: i ? "Mate " + i : "Łukasz Żak" });
      const st = Object.assign({}, window.__shareState);
      window.__joinCb({ sealed: null, join: null, leads: [], share: st });
    }, FIRST_SHELF);
    await p.hover('.card[data-id="u:own-fold"]');
    await p.click('.card[data-id="u:own-fold"] .cacts button[data-act="share"]');
    await p.waitForSelector(".e-share-find", { timeout: 5000 });
    await p.type(".e-share-find", "lukasz");
    const got = await p.evaluate(() => {
      const mates = [...document.querySelectorAll(".e-share-name")].map((n) => n.textContent);
      const root = document.createElement("div");
      root.innerHTML = '<input id="meFindScn" value="lodz"><div id="meIntents"><label class="me-tick"><span class="ip-t">Łódź</span></label></div><p id="meNoScn" hidden></p>';
      meFindScenario(root);
      CATS.zzfold = "Łódź";
      catOrder.push("zzfold");
      const cats = lkOptions({ cards: [], categories: {} }, { id: "none" }, "lodz").map((o) => o.to);
      catOrder.pop();
      delete CATS.zzfold;
      return { mates, scenario: !root.querySelector(".me-tick").hidden, cats };
    });
    check(got.mates.join() === "Łukasz Żak" && got.scenario && got.cats.indexOf("zzfold") >= 0,
      "the teammate, scenario and category filters find a name by its letters without their accents", got);
    await closePage(p);
  }

  /* 5. Plants on the page's deciding lines (inline on scratch copy of built page, never touching src/) */
  if (PLANTS_OFF) {
    skip("1013up1 lifting plant:share-verdict-first adds card when verdict refuses");
    skip("1013up2 lifting plant:share-own-only draws share button on catalog cards");
    skip("1013sw8 lifting plant:share-off-page draws Share while the switch is off");
    skip("1013kp1 lifting the several-keepers count shows one name");
    skip("1013kp2 moving the receipt before the write sends it with nothing written");
    skip("1013urp lifting plant:share-keep-refusal keeps a reply writing a former spelling");
    skip("1013nxp lifting the carried-links filter keeps a link to a reply the recipient lacks");
    skip("1013nfp lifting the failed-keep catch leaves the buttons disabled");
    skip("1013ksp lifting the save check keeps and drops a reply whose write was refused");
  } else {
    const plant = (tag, re, rep) => {
      const m = RAW.match(re);
      if (!m) return null;
      return copyFiles(path.join(lab, "plant-" + tag), RAW.replace(re, rep));
    };
    const u1 = plant("verdict-first", /const res = await shareKeepCard\(opened, catalogId\);/, "const res = { ok: true, card: Object.assign({}, cur.card, { from: { desk: cur.from, card: cur.card.id } }) };");
    let red1 = null;
    if (u1) {
      const inbox = [{
        id: "a".repeat(32), from: "k-1111111111111111", fromName: "Ewa Nowak", team: "t-0123456789abcdef",
        note: "", card: { id: "u:shared-p1", shelf: FIRST_SHELF, bodyShape: "plain", title: { en: "P1" }, body: { en: "Body." } },
      }];
      const p = await boot(u1, { onTeam: true, inbox });
      try {
        await p.waitForSelector(".e-share-in-bub", { timeout: 5000 });
        await p.evaluate(() => { window.__keepMode = "refuse"; });
        await p.click('.e-share-in-bub [data-share-in="keep"]');
        await sleep(80);
        red1 = await p.evaluate(() => (pack.custom || []).length);
      } finally { await closePage(p); }
    }
    check(!!u1 && red1 > 0, "1013up1 lifting verdict-first guard adds custom card even when verdict refuses", { located: !!u1, red1 });

    const u2 = plant("own-only", /function cardIsShareable\(m\) \{[^}]+\}/, "function cardIsShareable(m) { return !!m; }");
    let red2 = null;
    if (u2) {
      const p = await boot(u2, { onTeam: true });
      try {
        red2 = await p.evaluate((sid) => !!document.querySelector('.card[data-id="' + sid + '"] .cacts button[data-act="share"]'), SECOND_ID);
      } finally { await closePage(p); }
    }
    check(!!u2 && red2 === true, "1013up2 lifting own-only guard draws share button on unmodified catalog cards", { located: !!u2, red2 });

    const k1 = plant("kept-count", /const one = list\d*\.length === 1;/, "const one = true;");
    let redK1 = null;
    if (k1) {
      const p = await boot(k1, { onTeam: true, kept: { "u:own-k": [{ id: "k-2222222222222222", name: "Tom Lis", at: "2026-11-18T10:00:00.000Z" }, { id: "k-1111111111111111", name: "Ewa Nowak", at: "2026-11-19T09:30:00.000Z" }] } });
      try {
        await p.evaluate((shelf) => { pack.custom.push({ id: "u:own-k", c: shelf, t: "Own kept", en: "Own body." }); savePack(); rebuildCards(); }, FIRST_SHELF);
        await sleep(80);
        redK1 = await p.evaluate(() => { const b = document.querySelector('.card[data-id="u:own-k"] .cbadge.kept'); return b ? b.textContent.trim() : ""; });
      } finally { await closePage(p); }
    }
    check(!!k1 && redK1 !== "kept · 2", "1013kp1 lifting the several-keepers count shows one name where two kept", { located: !!k1, redK1 });

    const k2 = plant("kept-order", /const res = await shareKeepCard\(opened, catalogId\);/, "shareKeptNote(cur.from, cur.card.id); const res = await shareKeepCard(opened, catalogId);");
    let redK2 = null;
    if (k2) {
      const inbox = [{ id: "a".repeat(32), from: "k-1111111111111111", fromName: "Ewa Nowak", team: "t-0123456789abcdef", note: "",
        card: { id: "u:shared-k2", shelf: FIRST_SHELF, bodyShape: "plain", title: { en: "K2" }, body: { en: "Body." } } }];
      const p = await boot(k2, { onTeam: true, inbox });
      try {
        await p.waitForSelector(".e-share-in-bub", { timeout: 5000 });
        await p.click('.e-share-in-bub [data-share-in="keep"]');
        await sleep(150);
        redK2 = await p.evaluate(() => window.__keptCalls.map((c) => c.writes));
      } finally { await closePage(p); }
    }
    check(!!k2 && Array.isArray(redK2) && redK2.length > 0 && redK2[0] === 0, "1013kp2 moving the receipt before the write sends it with nothing written", { located: !!k2, redK2 });

    const u3 = plant("share-off-page", /function shareOfferedNow\(\)\s*\{[^}]+\}/, "function shareOfferedNow() { return !!teamShareState(); }");
    let red3 = null;
    if (u3) {
      const p = await boot(u3, { onTeam: true, off: true });
      try {
        await p.evaluate((shelf) => { pack.custom.push({ id: "u:own-p3", c: shelf, t: "Own", en: "Own body." }); savePack(); rebuildCards(); }, FIRST_SHELF);
        red3 = await p.evaluate(() => !!document.querySelector('.card[data-id="u:own-p3"] .cacts button[data-act="share"]'));
      } finally { await closePage(p); }
    }
    check(!!u3 && red3 === true, "1013sw8 lifting the page's off guard draws the Share button while the switch is off", { located: !!u3, red3 });

    const ur = plant("keep-refusal", /sharedReplyRefusal\(cur\.card, cur\.fromName\)/, "\"\"");
    const redUr = ur ? await keepRefused(ur, "en", 1) : null;
    check(!!ur && !!redUr && redUr[0].why === "" && redUr[0].kept > 0, "1013urp lifting plant:share-keep-refusal keeps a reply writing a former spelling", { located: !!ur, redUr });

    const nxp = plant("carried-links", /const carried = sentNext\.filter\([^;]*\);/, "const carried = sentNext;");
    const redNx = nxp ? await keepNext(nxp, nextInbox()) : null;
    check(!!nxp && !!redNx && JSON.stringify(redNx.next) !== JSON.stringify([FIRST_ID]), "1013nxp lifting the carried-links filter keeps a link to a reply the recipient lacks", { located: !!nxp, redNx });
    const nfp = plant("failed-keep", /back = await keepShared\(cur, say\);\s*\} catch \(_\) \{/, "back = await keepShared(cur, say); } catch (_) { throw _;");
    const ksp = plant("save-checked", /if \(saved === false \|\| eSaveTrouble\(\)\) \{/, "if (false) {");
    const redKs = ksp ? await keepRefusedWrite(ksp) : null;
    check(!!ksp && !!redKs && (redKs.inReplies || redKs.dropped), "1013ksp lifting the save check keeps and drops a reply whose write was refused", { located: !!ksp, redKs });
    const noBodyP = nextInbox(); noBodyP[0].card.body = { en: "" };
    const redNf = nfp ? await keepNext(nfp, noBodyP) : null;
    check(!!nfp && !!redNf && redNf.off.some((x) => x === true), "1013nfp lifting the failed-keep catch leaves the buttons disabled", { located: !!nfp, redNf });
  }
} finally {
  if (browser) await Promise.race([browser.close().catch(() => {}), sleep(5000)]);
  fs.rmSync(lab, { recursive: true, force: true });
}

console.log("#counts checks=" + checks + " skipped=" + notRun + " failed=" + fails + " expected=" + EXPECTED);
if (checks + notRun < EXPECTED) {
  console.log("SUITE DID NOT COMPLETE: " + (checks + notRun) + " of " + EXPECTED + " checks ran");
  process.exit(78);
}
console.log(fails ? "  RESULT: FAIL " + fails + " of " + checks : "  RESULT: ok " + checks + " check(s)");
process.exit(Math.min(fails, 63));
