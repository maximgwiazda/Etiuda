/* The tray helper, close policy, first close note, login item, and jump list.
 *
 *   node tests/tray.mjs
 *
 * Everything the helper touches in Electron is injected so this gate runs in bare node.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { shellText, fileOf } from "./shell-code.cjs";

const PLANTS_OFF = process.env.ETIUDA_PLANTS === "off";
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const CJS_PATH = path.join(ROOT, "shell", "tray.cjs");
const nodeRequire = createRequire(import.meta.url);

let checks = 0, failed = 0;
function check(ok, what) {
  checks++;
  if (ok) {
    console.log("  ok   " + what);
  } else {
    failed++;
    console.log("  FAIL " + what);
  }
}

function makeFakeElectron() {
  const fakeApp = {
    _appUserModelId: null,
    _loginItemSettings: null,
    _jumpList: null,
    setAppUserModelId(id) {
      this._appUserModelId = id;
    },
    setLoginItemSettings(settings) {
      this._loginItemSettings = settings;
    },
    setJumpList(categories) {
      this._jumpList = categories;
    },
  };

  class FakeNotification {
    constructor(opts) {
      this.opts = opts;
      this.shown = false;
      this._handlers = {};
    }
    on(event, handler) {
      this._handlers[event] = handler;
      return this;
    }
    show() {
      this.shown = true;
    }
    click() {
      if (this._handlers.click) this._handlers.click();
    }
  }

  const FakeMenu = {
    buildFromTemplate(template) {
      return { template, items: template };
    },
  };

  class FakeTray {
    constructor(icon) {
      this.icon = icon;
      this.toolTip = null;
      this.contextMenu = null;
      this._handlers = {};
    }
    setToolTip(tip) {
      this.toolTip = tip;
    }
    setContextMenu(menu) {
      this.contextMenu = menu;
    }
    on(event, handler) {
      this._handlers[event] = handler;
      return this;
    }
    click() {
      if (this._handlers.click) this._handlers.click();
    }
  }

  return {
    app: fakeApp,
    Notification: FakeNotification,
    Menu: FakeMenu,
    Tray: FakeTray,
  };
}

async function run() {
  let trayMod;
  try {
    trayMod = nodeRequire(CJS_PATH);
  } catch (err) {
    check(false, "load shell/tray.cjs: " + (err && err.message));
    console.log("\n#counts checks=" + checks + " failures=" + failed);
    process.exit(1);
  }

  const {
    decideClose,
    APP_IDS,
    setAppUserModelId,
    notifyFirstClose,
    showNotification,
    buildLoginItemSettings,
    setLoginItemSettings,
    buildTrayMenuTemplate,
    createTray,
    buildJumpList,
    setJumpList,
    pickBadge,
    TOAST_BUTTONS_SUPPORTED,
    TOAST_BUTTON_PROBE,
  } = trayMod;

  /* 1. Close policy table: hide, quit, and every never-hide case */
  check(decideClose({ stayInTray: false }) === "quit", "close policy: default (stayInTray false) quits");
  check(decideClose({}) === "quit", "close policy: empty options quits");
  check(decideClose(null) === "quit", "close policy: null options quits");
  check(decideClose({ stayInTray: true }) === "hide", "close policy: stayInTray true hides");

  /* Never-hide inputs under their one name quit with stayInTray on */
  check(decideClose({ stayInTray: true, etiudaInstallerClose: true }) === "quit",
    "close policy: etiudaInstallerClose quits with stayInTray on");
  check(decideClose({ stayInTray: true, sessionEnd: true }) === "quit",
    "close policy: sessionEnd quits with stayInTray on");
  check(decideClose({ stayInTray: true, quitting: true }) === "quit",
    "close policy: quitting quits with stayInTray on");
  check(decideClose({ stayInTray: true, refusalClose: true }) === "quit",
    "close policy: refusalClose quits with stayInTray on");
  check(decideClose({ stayInTray: true, placedWindow: true }) === "quit",
    "close policy: placedWindow quits with stayInTray on");

  /* An unknown key throws so a misspelt key cannot fall through and hide */
  let unknownThrew = false;
  try {
    decideClose({ stayInTray: true, unknownKey: true });
  } catch {
    unknownThrew = true;
  }
  check(unknownThrew === true, "close policy: an unknown key throws");

  let misspeltThrew = false;
  try {
    decideClose({ stayInTray: true, updateClose: true });
  } catch {
    misspeltThrew = true;
  }
  check(misspeltThrew === true, "close policy: misspelt alias updateClose throws");

  /* 2. First-close note once: says sentence once and remembers */
  {
    const fake = makeFakeElectron();
    let toldValue = false;
    let clickCount = 0;
    const res1 = notifyFirstClose({
      electron: fake,
      appId: APP_IDS.desktop,
      told: toldValue,
      setTold: (val) => { toldValue = val; },
      title: "First Close Title",
      body: "First Close Body",
      onClick: () => { clickCount++; },
    });
    check(res1 && res1.shown === true, "first-close shows toast when told is false");
    check(toldValue === true, "first-close records told as true");
    check(fake.app._appUserModelId === APP_IDS.desktop, "first-close sets AUMID before showing");
    check(res1.notification && res1.notification.shown === true, "notification shown flag is true");
    check(res1.notification.opts.actions === undefined || res1.notification.opts.actions.length === 0,
      "first-close toast carries no action buttons (question 9)");

    res1.notification.click();
    check(clickCount === 1, "first-close toast click handler fires");

    /* Second attempt when told is true */
    const res2 = notifyFirstClose({
      electron: fake,
      appId: APP_IDS.desktop,
      told: toldValue,
      setTold: () => { check(false, "setTold should not be called again"); },
      title: "First Close Title",
      body: "First Close Body",
    });
    check(res2 === null || (res2 && res2.shown === false), "first-close does not show again when told is true");

    /* Leg: no Notification, told stays false */
    let toldNoNotif = false;
    const resNoNotif = notifyFirstClose({
      electron: {},
      told: toldNoNotif,
      setTold: (val) => { toldNoNotif = val; },
      title: "First Close Title",
      body: "First Close Body",
    });
    check(resNoNotif === null, "first-close returns null when electron has no Notification");
    check(toldNoNotif === false, "no Notification, told stays false");
  }

  /* 3. Login item and its arguments */
  {
    const enabledSettings = buildLoginItemSettings(true);
    check(enabledSettings.openAtLogin === true, "login item enabled sets openAtLogin true");
    check(Array.isArray(enabledSettings.args) && enabledSettings.args.includes("--hidden"),
      "login item args include --hidden when enabled");

    const disabledSettings = buildLoginItemSettings(false);
    check(disabledSettings.openAtLogin === false, "login item disabled sets openAtLogin false");
    /* Under this desk's own name, never Electron's default id, which follows an AppUserModelId the desk sets only when a
       notification shows. */
    check(enabledSettings.name === "app.etiuda.desktop" && disabledSettings.name === "app.etiuda.desktop"
      && buildLoginItemSettings(false, { name: "electron.app.Etiuda" }).name === "electron.app.Etiuda",
      "login item is written under the desk's own name, app.etiuda.desktop, unless another is named");

    const fake = makeFakeElectron();
    setLoginItemSettings(fake.app, true);
    check(fake.app._loginItemSettings && fake.app._loginItemSettings.openAtLogin === true
      && fake.app._loginItemSettings.args.includes("--hidden"),
      "setLoginItemSettings applies settings to electron app");
  }

  /* 4. App ID (AUMID) and notifications */
  {
    check(APP_IDS.desktop === "app.etiuda.desktop", "desktop appId is app.etiuda.desktop");
    check(APP_IDS.studio === "app.etiuda.studio", "studio appId is app.etiuda.studio");

    const fake = makeFakeElectron();
    setAppUserModelId(fake.app, APP_IDS.studio);
    check(fake.app._appUserModelId === APP_IDS.studio, "setAppUserModelId sets app ID on app");

    /* General notification wrapper sets AUMID and opens on click with no buttons */
    const fake2 = makeFakeElectron();
    let clicked = false;
    const notif = showNotification({
      electron: fake2,
      appId: APP_IDS.desktop,
      title: "Update",
      body: "Edition published",
      onClick: () => { clicked = true; },
    });
    check(fake2.app._appUserModelId === APP_IDS.desktop, "showNotification sets AUMID before toast");
    check(notif && notif.shown === true, "showNotification shows toast");
    check(notif.opts.actions === undefined || notif.opts.actions.length === 0,
      "toast carries no buttons");
    notif.click();
    check(clicked === true, "toast click triggers onClick callback");
  }

  /* 5. Menu: Open, Quit, and click */
  {
    let opened = false, quitted = false, customClicked = false;
    const template = buildTrayMenuTemplate({
      openLabel: "Open Etiuda Desk",
      onOpen: () => { opened = true; },
      quitLabel: "Quit Etiuda Desk",
      onQuit: () => { quitted = true; },
      items: [
        { label: "Settings", click: () => { customClicked = true; } },
      ],
    });

    check(Array.isArray(template) && template.length === 4, "tray menu template has 4 items (open, item, sep, quit)");
    check(template[0].label === "Open Etiuda Desk", "first item is openLabel");
    check(template[template.length - 1].label === "Quit Etiuda Desk", "last item is quitLabel");

    template[0].click();
    check(opened === true, "openLabel click fires onOpen");
    template[template.length - 1].click();
    check(quitted === true, "quitLabel click fires onQuit");

    const fake = makeFakeElectron();
    let trayClicked = false;
    const tray = createTray({
      electronTray: fake.Tray,
      electronMenu: fake.Menu,
      icon: "tray.ico",
      tooltip: "Etiuda",
      openLabel: "Open Etiuda Desk",
      onOpen: () => {},
      quitLabel: "Quit Etiuda Desk",
      onQuit: () => {},
      onClick: () => { trayClicked = true; },
    });

    check(tray.icon === "tray.ico", "tray icon is set");
    check(tray.toolTip === "Etiuda", "tray tooltip is set");
    check(tray.contextMenu !== null, "tray context menu is set");
    tray.click();
    check(trayClicked === true, "tray left click fires onClick");
  }

  /* 6. Jump list builder */
  {
    const tasks = [
      { title: "New tab", args: "--new-tab" },
      { title: "Library", args: "--library" },
    ];
    const recent = [
      { title: "Catalog 1", path: "C:\\cats\\1.ec" },
      { title: "Catalog 2", path: "C:\\cats\\2.ec" },
      { title: "Catalog 3", path: "C:\\cats\\3.ec" },
      { title: "Catalog 4", path: "C:\\cats\\4.ec" },
      { title: "Catalog 5", path: "C:\\cats\\5.ec" },
      { title: "Catalog 6", path: "C:\\cats\\6.ec" },
    ];
    const categories = buildJumpList({
      tasks,
      recent,
      recentCategoryName: "Recent catalogs",
      execPath: "C:\\app\\etiuda.exe",
    });

    check(Array.isArray(categories) && categories.length === 2, "jump list has tasks and recent categories");
    const taskCat = categories.find((c) => c.type === "tasks");
    const recentCat = categories.find((c) => c.type === "custom");
    check(taskCat && taskCat.items.length === 2, "tasks category holds the 2 given tasks");
    check(taskCat.items[0].title === "New tab" && taskCat.items[0].args === "--new-tab", "task item preserved");
    check(taskCat.items[0].program === "C:\\app\\etiuda.exe", "task item program set to execPath");
    check(recentCat && recentCat.name === "Recent catalogs", "recent category name matches");
    check(recentCat && recentCat.items.length === 5, "recent category capped at 5 files maximum");

    const fake = makeFakeElectron();
    setJumpList(fake.app, { tasks, recent, recentCategoryName: "Recent catalogs" });
    check(fake.app._jumpList !== null, "setJumpList sets jump list on electron app");
  }

  /* 7. Badge icon pick: 0, 1, 9, 10 */
  check(pickBadge(0) === null, "badge pick 0 returns null (no badge)");
  check(pickBadge(-1) === null, "badge pick negative returns null");
  check(pickBadge(1) === "1", "badge pick 1 returns '1'");
  check(pickBadge(9) === "9", "badge pick 9 returns '9'");
  check(pickBadge(10) === "9+", "badge pick 10 returns '9+'");
  check(pickBadge(15) === "9+", "badge pick > 10 returns '9+'");

  /* 8. Toast-button probe result recorded */
  check(TOAST_BUTTONS_SUPPORTED === false, "toast buttons supported recorded as false");
  check(TOAST_BUTTON_PROBE && typeof TOAST_BUTTON_PROBE.reason === "string"
    && TOAST_BUTTON_PROBE.reason.length > 0,
    "toast-button probe result recorded with explanation");

  /* 1110tr1. Quit's toast and the first-close notice name what actually quits. */
  {
    const mainSrc = shellText(ROOT);
    const settingsSrc = fs.readFileSync(path.join(ROOT, "src", "modules", "settings.js"), "utf8");
    const langSrc = fs.readFileSync(path.join(ROOT, "src", "modules", "ui-lang.js"), "utf8");
    const bodies = [...mainSrc.matchAll(/trayKeepsBody:\s*"([^"]*)"/g)].map(m => m[1]);
    const noticeEn = "Its shortcut still works and the team's updates still arrive. To quit, right-click the tray icon and choose Quit Etiuda Desk; Settings, under General, can make closing the window quit instead.";
    const noticePl = "Skrót nadal działa, a aktualizacje od zespołu wciąż docierają. Program zamyka pozycja Zakończ Etiudę Desk w menu ikony zasobnika; w Ustawieniach, w części Ogólne, można ustawić, by zamknięcie okna kończyło działanie.";
    const toastEn = "Closing the window will quit Etiuda Desk.";
    const toastPl = "Zamknięcie okna zakończy działanie Etiudy Desk.";
    const toastWired = settingsSrc.includes('toast(quit?t("' + toastEn + '"):t("Stay in the tray"))');
    const pair = langSrc.includes('"' + toastEn + '":"' + toastPl + '"');
    const iconQuits = /tray icon quits|z ikony w zasobniku/.test(bodies.join("\n"));
    check(bodies[0] === noticeEn && bodies[1] === noticePl && !iconQuits && toastWired && pair,
      "1110tr1 the first-close notice names the Quit Etiuda row, in English and in Polish, and Quit's toast says the window will quit when it closes"
      + " (" + JSON.stringify(bodies[0]) + " / " + JSON.stringify(bodies[1]) + ", toast " + toastWired + "/" + pair + ")");
  }

  /* 9. Planted removal of --update-close rule in a scratch copy */
  {
    const originalSrc = fs.readFileSync(CJS_PATH, "utf8");
    const marker = "/* plant:update-close */";
    check(originalSrc.includes(marker), "tray.cjs contains plant:update-close marker");

    const scratchDir = fs.mkdtempSync(path.join(os.tmpdir(), "etiuda-tray-plant-"));
    const scratchFile = path.join(scratchDir, "tray.cjs");
    try {
      const lines = originalSrc.split("\n");
      const idx = lines.findIndex((l) => l.includes(marker));
      check(idx >= 0, "found plant:update-close line index: " + idx);

      lines.splice(idx, 1);
      fs.writeFileSync(scratchFile, lines.join("\n"), "utf8");

      const scratchMod = nodeRequire(scratchFile);
      const mutatedDecision = scratchMod.decideClose({ stayInTray: true, etiudaInstallerClose: true });
      check(mutatedDecision === "hide",
        "planted removal of update-close rule turns decideClose({ stayInTray: true, etiudaInstallerClose: true }) to 'hide'");
    } finally {
      try {
        fs.rmSync(scratchDir, { recursive: true, force: true });
      } catch {}
    }
  }

  /* 10. THE FIRST-CLOSE TRACE (shell/main.js firstCloseTraced, trayToastTrace, trayTraceWrite), read from main.js and run
     with this tray.cjs and stand-ins for Electron's Notification, each boot a fresh process over a scratch user-data folder:
     one line per attempt naming each outcome, and the same calls reaching Electron as the untraced close makes. Each outcome's
     line carrying a plant tag is cut in memory and the same reading made again. */
  {
    const mainText = shellText(ROOT);
    const fnOf = (src, name) => {
      const head = new RegExp("^function " + name + "\\(", "m");
      src = fileOf(src, t => head.test(t), "function " + name);
      const at = src.search(head);
      const end = at < 0 ? -1 : src.indexOf("\n}", at);
      return end < 0 ? "" : src.slice(at, end + 2);
    };
    const SHOW_ERR = "the toast could not be made\nsecond line", SHOW_REFUSED = "show refused: C:\\Users\\Someone\\AppData\\icon.png", WINDOWS_SAID = "0x80070490 element not found";
    /* kind: shows, unsupported, ctor-throws, show-throws, words-throw; harness: the marker's answer; closes: how many */
    const boot = (src, kind, harness, closes, traced) => {
      const ud = fs.mkdtempSync(path.join(os.tmpdir(), "etiuda-tray-trace-"));
      const rec = { supportedAsked: 0, aumid: [], made: [], shown: 0, clicks: 0, told: false, threw: [] };
      let lastNote = null;
      class FakeNote {
        constructor(opts) {
          if (kind === "ctor-throws") throw new Error(SHOW_ERR);
          rec.made.push(JSON.stringify(opts));
          this.handlers = {};
          lastNote = this;
        }
        static isSupported() { rec.supportedAsked++; return kind !== "unsupported"; }
        on(ev, fn) { (this.handlers[ev] = this.handlers[ev] || []).push(fn); if (ev === "click") rec.clicks++; return this; }
        emit(ev, ...a) { for (const fn of this.handlers[ev] || []) fn(...a); }
        show() { if (kind === "show-throws") throw new Error(SHOW_REFUSED); rec.shown++; }
      }
      const fakeApp = { getPath: () => ud, getName: () => "etiuda", setAppUserModelId: (id) => { rec.aumid.push(id); } };
      const consts = (src.match(/^const TRAY_TRACE_FILE[^\n]*\n^const trayTraceState[^\n]*$/m) || [""])[0];
      const body = [consts, "let trayNoticeTold = false;", fnOf(src, "legacyLoginName"), fnOf(src, "deskAppId"), fnOf(src, "notifyFirstClose"),
        fnOf(src, "maybeFirstClose"), fnOf(src, "firstCloseTraced"), fnOf(src, "trayToastTrace"), fnOf(src, "trayTraceWrite"),
        "return { close: " + (traced ? "firstCloseTraced" : "maybeFirstClose") + ", told: () => trayNoticeTold };"].join("\n");
      let lines = [], why = "";
      try {
        const made = new Function("fs", "path", "app", "Notification", "harnessLaunch", "notifyFirstCloseOf", "trayWords", "showDesk",
          "APP_IDS", "testIdentityAppId", body)(fs, path, fakeApp, FakeNote, () => harness, trayMod.notifyFirstClose,
          () => { if (kind === "words-throw") throw new Error("words unread"); return { trayKeepsRunning: "Title", trayKeepsBody: "Body" }; },
          () => {}, APP_IDS, () => "");
        for (let i = 0; i < closes; i++) {
          try { made.close({}); } catch (e) { rec.threw.push(e.message); }
          if (i === 0 && lastNote && kind === "shows") lastNote.emit("failed", {}, WINDOWS_SAID);
          if (i === 0 && lastNote && kind === "shows-ok") lastNote.emit("show", {});
        }
        rec.told = made.told();
        const at = path.join(ud, "tray-trace.txt");
        lines = fs.existsSync(at) ? fs.readFileSync(at, "utf8").split("\n").filter(Boolean) : [];
      } catch (e) {
        why = String(e && e.message || e).split("\n")[0];
      } finally {
        fs.rmSync(ud, { recursive: true, force: true });
      }
      return { rec, lines, why };
    };
    const STAMP = "^\\d{4}-\\d\\d-\\d\\dT\\d\\d:\\d\\d:\\d\\d\\.\\d{3}Z first close: ";
    const reads = (src) => ({
      shows: boot(src, "shows", false, 2, true),
      showsOk: boot(src, "shows-ok", false, 1, true),
      unsupported: boot(src, "unsupported", false, 1, true),
      ctorThrows: boot(src, "ctor-throws", false, 1, true),
      showThrows: boot(src, "show-throws", false, 1, true),
      harness: boot(src, "shows", true, 1, true),
      wordsThrow: boot(src, "words-throw", false, 1, true),
      capped: boot(src, "unsupported", false, 10, true),
    });
    const r = reads(mainText);
    const say = (x) => JSON.stringify(x.lines) + (x.why ? " (" + x.why + ")" : "");
    check(r.shows.lines.length === 2
      && new RegExp(STAMP + "isSupported=true aumid=app\\.etiuda\\.desktop \\(this attempt set it\\) harnessLaunch=false outcome=shown$").test(r.shows.lines[0])
      && /Z first close, Windows: failed: 0x80070490 element not found$/.test(r.shows.lines[1]) && r.shows.rec.shown === 1 && r.shows.rec.told
      && r.showsOk.lines.length === 2 && /Z first close, Windows: shown$/.test(r.showsOk.lines[1]),
      "ft1 a toast that shows: one line naming isSupported=true, the app id this attempt set, harnessLaunch=false and outcome=shown; "
      + "Windows's failed or shown event on a line of its own; the second close, told, writes nothing: " + say(r.shows) + " " + say(r.showsOk));
    check(r.unsupported.lines.length === 1
      && new RegExp(STAMP + "isSupported=false aumid=electron\\.app\\.etiuda \\(Electron's default, unless another toast set one\\) harnessLaunch=false outcome=not supported$").test(r.unsupported.lines[0]),
      "ft2 Notification.isSupported() false: the line says not supported and the app id in force is Electron's default: " + say(r.unsupported));
    check(r.ctorThrows.lines.length === 1
      && new RegExp(STAMP + "isSupported=true aumid=app\\.etiuda\\.desktop \\(this attempt set it\\) harnessLaunch=false outcome=thrown: the toast could not be made$").test(r.ctorThrows.lines[0]),
      "ft3 the Notification made to throw: the line says thrown with the message's first line, which tray.cjs swallows: " + say(r.ctorThrows));
    check(r.showThrows.lines.length === 1 && /outcome=thrown: show refused: %USERPROFILE%\\AppData\\icon\.png$/.test(r.showThrows.lines[0]),
      "ft4 show() made to throw: the line says thrown with its message, the user's own folder named %USERPROFILE%: " + say(r.showThrows));
    check(r.harness.lines.length === 1 && r.harness.rec.made.length === 0
      && new RegExp(STAMP + "isSupported=not asked aumid=electron\\.app\\.etiuda .* harnessLaunch=true outcome=not attempted \\(harnessLaunch\\)$").test(r.harness.lines[0]),
      "ft5 a harness launch: no toast made and nothing asked of Notification, and the line says harnessLaunch=true, not attempted: " + say(r.harness));
    check(r.wordsThrow.lines.length === 1 && /outcome=thrown: words unread$/.test(r.wordsThrow.lines[0])
      && r.wordsThrow.rec.threw.join() === "words unread",
      "ft6 a throw before tray.cjs is reached: the line says thrown: words unread, and the throw still reaches the close as before: " + say(r.wordsThrow));
    check(r.capped.lines.length === 6, "ft7 ten closes that never show write six lines a run, no more: " + r.capped.lines.length);
    /* the control: the same calls reach Electron with the trace and without it */
    const diffs = (src) => { const same = [];
    for (const [kind, harness, closes] of [["shows", false, 2], ["unsupported", false, 1], ["ctor-throws", false, 1], ["show-throws", false, 1],
      ["shows", true, 1], ["words-throw", false, 1]]) {
      const a = boot(src, kind, harness, closes, true).rec, b = boot(src, kind, harness, closes, false).rec;
      const key = (x) => JSON.stringify([x.supportedAsked, x.aumid, x.made, x.shown, x.clicks, x.told, x.threw]);
      if (key(a) !== key(b)) same.push(kind + (harness ? " (harness)" : "") + ": traced " + key(a) + " untraced " + key(b));
    }
    return same; };
    const same = diffs(mainText);
    check(same.length === 0, "ft8 no change of behaviour: isSupported asked, the app id set, the toast made, shown, its click wired, told "
      + "and any throw are the same with the trace and without it, in all six cases" + (same.length ? ": " + same.join("; ") : ""));
    /* The inline plant proofs ft9 to ft13 honour ETIUDA_PLANTS=off (plant-hold's pk-off), named as not run. */
    if (PLANTS_OFF) console.log("  NOT RUN ft9 to ft13, the trace's plant proofs (ETIUDA_PLANTS=off)");
    else {
      for (const [tag, id, pick, was] of [["trace-shown", "ft9", "shows", /outcome=shown$/], ["trace-unsupported", "ft10", "unsupported", /outcome=not supported$/],
        ["trace-thrown", "ft11", "ctorThrows", /outcome=thrown: the toast could not be made$/], ["trace-caught", "ft12", "wordsThrow", /outcome=thrown: words unread$/]]) {
        const cut = mainText.split("\n").filter((l) => l.indexOf("plant:" + tag) < 0).join("\n");
        const lifted = reads(cut)[pick];
        check(mainText.indexOf("plant:" + tag) > -1 && !(lifted.lines[0] && was.test(lifted.lines[0])),
          id + " control: cutting plant:" + tag + " takes that outcome from the line: " + say(lifted));
      }
      const swallowed = mainText.replace("return show.apply(n, arguments);", "return undefined;");
      const seenBroken = swallowed !== mainText ? diffs(swallowed) : [];
      check(seenBroken.length > 0, "ft13 control: a stand-in whose show() no longer reaches Electron's is caught by ft8: " + seenBroken.length + " case(s) differ");
    }
  }

  /* 11. THE TRAY BUBBLE (board 1016 (10)): the desk's own blue bubble at the first close of a start, in place of Windows's
     notification. Its place is the pure bubblePlace in tray.cjs; once per start, the Off the bubble's own button sets, the
     window that takes no focus and the Settings row are read from shell/main.js, the engine and the preload. */
  {
    const bp = trayMod.bubblePlace;
    const disp = { bounds: { x: 0, y: 0, width: 1920, height: 1080 }, workArea: { x: 0, y: 0, width: 1920, height: 1040 } };
    const size = { width: 360, height: 150 };
    const at = (bounds) => (typeof bp === "function" ? bp({ bounds: bounds, display: disp, size: size }) : null);
    const a = at({ x: 1700, y: 1040, width: 24, height: 40 });
    check(!!a && a.side === "above" && a.x === 1532 && a.y === 880 && a.tip === 180,
      "tb1 a tray icon on the bottom taskbar: the bubble stands just above it, centred on the icon, its pointer on the icon: " + JSON.stringify(a));
    const e = at({ x: 1900, y: 1040, width: 24, height: 40 });
    check(!!e && e.side === "above" && e.x === 1552 && e.tip === 340,
      "tb2 an icon at the screen's edge: the bubble keeps 8 px inside the work area and the pointer stays on the bubble's own edge: " + JSON.stringify(e));
    const none = [["zero bounds", { x: 0, y: 0, width: 0, height: 0 }], ["no bounds", undefined], ["empty object", {}], ["not a number", { x: NaN, y: 1, width: 24, height: 24 }],
      ["overflow flyout, inside the work area", { x: 1600, y: 900, width: 24, height: 24 }]].map(([n, b]) => [n, at(b)]);
    check(none.every(([, r]) => r && r.side === "none" && r.tip === null && r.x === 1548 && r.y === 878),
      "tb3 bounds empty, zero, unreadable or in the hidden overflow: the bubble stands at the bottom corner by the notification area, with no pointer: "
      + JSON.stringify(none));

    const mainText = shellText(ROOT);
    const fnOf = (src, name) => {
      const head = new RegExp("^function " + name + "\\(", "m");
      src = fileOf(src, t => head.test(t), "function " + name);
      const at2 = src.search(head);
      const end = at2 < 0 ? -1 : src.indexOf("\n}", at2);
      return end < 0 ? "" : src.slice(at2, end + 2);
    };
    /* kind: on, off, bubble-false, bubble-throws; harness: the marker's answer */
    const noteRun = (src, kind, harness, closes) => {
      const log = { bubble: 0, traced: 0 };
      const body = ["let trayNoticeTold = false;", fnOf(src, "firstCloseNote"),
        "return { close: firstCloseNote, told: () => trayNoticeTold };"].join("\n");
      let made, why = "";
      try {
        made = new Function("bubbleOn", "harnessLaunch", "showTrayBubble", "firstCloseTraced", body)(
          () => kind !== "off", () => harness,
          () => { log.bubble++; if (kind === "bubble-throws") throw new Error("no window"); return kind !== "bubble-false"; },
          () => { log.traced++; return null; });
        for (let i = 0; i < closes; i++) made.close({});
      } catch (err) { why = String(err && err.message || err); }
      return { log: log, told: made ? made.told() : null, why: why };
    };
    const noteReads = (src) => ({
      on: noteRun(src, "on", false, 3), off: noteRun(src, "off", false, 2), no: noteRun(src, "bubble-false", false, 1),
      throws: noteRun(src, "bubble-throws", false, 1), harness: noteRun(src, "on", true, 1),
    });
    const n = noteReads(mainText);
    const nsay = (x) => JSON.stringify(x);
    check(n.on.log.bubble === 1 && n.on.log.traced === 0 && n.on.told === true,
      "tb4 three closes in one start: the bubble is shown once, Windows's notification never, and the start is told: " + nsay(n.on));
    check(n.off.log.bubble === 0 && n.off.log.traced === 0 && n.off.told === true,
      "tb5 with the bubble's flag off in the place file (Don't show again), nothing is shown at the close, bubble or Windows notification: " + nsay(n.off));
    check(n.no.log.bubble === 1 && n.no.log.traced === 1 && n.throws.log.traced === 1 && n.throws.why === "",
      "tb6 a bubble that cannot be made (answers false or throws) leaves the close to the Windows notification once: " + nsay([n.no, n.throws]));
    check(n.harness.log.bubble === 0 && n.harness.log.traced === 1,
      "tb7 a harness launch makes no bubble window: " + nsay(n.harness));

    /* The setting and the bubble's own buttons */
    const actRun = (src, go, on) => {
      const patches = [], shown = [], hid = [];
      const body = [fnOf(src, "bubbleOn"), fnOf(src, "bubbleAct"), "return { on: bubbleOn, act: bubbleAct };"].join("\n");
      let made;
      try { made = new Function("readWindowMeta", "patchWindowMeta", "showDesk", "deskWindow", "hideTrayBubble", body)(
        () => (on === undefined ? {} : { trayBubble: on, trayNotes: false }), (x) => patches.push(JSON.stringify(x)), () => shown.push(1), () => null, () => hid.push(1)); }
      catch (err) { return { on: null, patches: [], shown: 0, hid: 0, why: String(err && err.message || err) }; }
      if (go) made.act(go);
      return { on: made.on(), patches: patches, shown: shown.length, hid: hid.length };
    };
    const ar = (src) => ({ none: actRun(src, "", undefined), offKey: actRun(src, "", false), ok: actRun(src, "ok", undefined), off: actRun(src, "off", undefined),
      open: actRun(src, "open", undefined), junk: actRun(src, "later", undefined) });
    const r = ar(mainText);
    check(r.none.on === true && r.offKey.on === false,
      "tb8 the bubble is on by default and off only where the place file says trayBubble false, whatever the notifications' master switch holds: " + nsay([r.none, r.offKey]));
    check(r.ok.patches.length === 0 && r.ok.hid === 1 && r.ok.shown === 0
      && r.off.patches.join() === '{"trayBubble":false}' && r.off.hid === 1 && r.off.shown === 0
      && r.open.patches.length === 0 && r.open.hid === 1 && r.open.shown === 1 && r.junk.hid === 0 && r.junk.patches.length === 0,
      "tb9 OK closes it and writes nothing; Don't show again writes trayBubble false and closes it; its text opens Etiuda; any other word does nothing: " + nsay(r));

    const sb = fnOf(mainText, "showTrayBubble");
    check(sb.length > 0 && /focusable:\s*false/.test(sb) && /showInactive\(\)/.test(sb) && !/\.focus\(/.test(sb) && !/\.show\(\)/.test(sb)
      && /getBounds\(/.test(sb) && !/globalShortcut/.test(sb) && !/globalShortcut/.test(fnOf(mainText, "hideTrayBubble")) && /setTimeout\(/.test(sb),
      "tb10 the bubble's window is not focusable and is shown inactive, never focused; it reads the tray's bounds, registers no global shortcut, so Esc stays with the program in front, and closes by itself");

    const settingsSrc = fs.readFileSync(path.join(ROOT, "src", "modules", "settings.js"), "utf8");
    const langSrc = fs.readFileSync(path.join(ROOT, "src", "modules", "ui-lang.js"), "utf8");
    const preloadSrc = fs.readFileSync(path.join(ROOT, "shell", "preload.js"), "utf8");
    /* MOVED: Settings no longer carries a row for the bubble. Was: "tb11 Settings, General has the row Say so at the first close (On or Off) in
       both languages, wired through the preload to the place file". The bubble's own Don't show again is the one control, the place file's
       trayBubble flag is what it writes, and Reset defaults still turns the flag back on through the same preload and routes. */
    const gone = ["Say so at the first close", "Once each start, a blue bubble over the tray icon says Etiuda Desk keeps running there. Don't show again in the bubble turns this off."];
    const resetAt = settingsSrc.indexOf("function resetAllSettings");
    const resetBody = resetAt < 0 ? "" : settingsSrc.slice(resetAt, resetAt + 6000);
    check(!settingsSrc.includes('row("firstclose"') && !settingsSrc.includes('seg==="firstclose"') && gone.every(w => !settingsSrc.includes(w) && !langSrc.includes('"' + w + '"'))
      && /setTrayBubble\(true\)/.test(resetBody) && /setTrayBubble\(bubbleWas\)/.test(resetBody)
      && /setTrayBubble:[^\n]*etiuda:tray-bubble-set/.test(preloadSrc) && /trayBubbleState:[^\n]*etiuda:tray-bubble-state/.test(preloadSrc)
      && /ipcMain\.on\("etiuda:tray-bubble-set"/.test(mainText) && /ipcMain\.on\("etiuda:tray-bubble-state"/.test(mainText),
      "tb11 Settings has no row for the first-close bubble, in either language, and Reset defaults still sets and restores its flag through the preload to the place file");
    const wordsEn = ["Its shortcut still works and the team's updates still arrive. To quit, right-click its icon here and choose Quit Etiuda Desk.", "Don't show again"];
    const wordsPl = ["Skrót nadal działa, a aktualizacje od zespołu wciąż docierają. Aby zamknąć program, należy kliknąć tę ikonę prawym przyciskiem i wybrać Zakończ Etiudę Desk.", "Nie pokazuj więcej"];
    check(wordsEn.every(w => mainText.includes('"' + w + '"')) && wordsPl.every(w => mainText.includes('"' + w + '"')),
      "tb12 the bubble's body and its quiet button are the copywriter's words, English and Polish");

    const goOf = (src) => { try { return new Function(fnOf(src, "bubbleGo") + "\nreturn bubbleGo;")(); } catch (err) { return () => "threw: " + err.message; } };
    const go = goOf(mainText);
    const gos = ["bubble:ok", "bubble:off", "bubble:open", "bubble:evil", "bubble:ok ", "https://example.com/", "file:///c:/x", "", undefined, "BUBBLE:OK"].map((u) => go(u));
    check(JSON.stringify(gos) === JSON.stringify(["ok", "off", "open", "", "", "", "", "", "", ""]),
      "tb17 a press in the bubble is a link that is caught and never followed: only bubble:ok, bubble:off and bubble:open mean anything, any other address means nothing: " + JSON.stringify(gos));
    const doc = fnOf(mainText, "bubbleDoc");
    check(doc.length > 0 && !/<script/i.test(doc) && /href=\\?"bubble:off/.test(doc) && /href=\\?"bubble:ok/.test(doc) && /href=\\?"bubble:open/.test(doc)
      && !/preload/.test(sb) && /will-navigate/.test(sb) && /bubbleGo\(/.test(sb),
      "tb18 the bubble's page holds no script and its window no preload: its three presses are links the shell catches on navigation (the Don't show again button, OK, and the text)");

    /* the plants: each deciding line cut in memory, the reading made again */
    if (PLANTS_OFF) console.log("  NOT RUN tb13 to tb16, the bubble's plant proofs (ETIUDA_PLANTS=off)");
    else {
      const cutOf = (tag) => mainText.split("\n").filter((l) => l.indexOf("plant:" + tag) < 0).join("\n");
      const p1 = noteReads(cutOf("bubble-off")), p2 = noteReads(cutOf("bubble-once")), p3 = ar(cutOf("bubble-key")), p4 = ar(cutOf("bubble-off-write"));
      check(mainText.includes("plant:bubble-off") && p1.off.log.bubble > 0, "tb13 control: cutting plant:bubble-off shows the bubble with the setting Off: " + nsay(p1.off));
      check(mainText.includes("plant:bubble-once") && p2.on.log.bubble > 1, "tb14 control: cutting plant:bubble-once shows it at every close: " + nsay(p2.on));
      check(mainText.includes("plant:bubble-key") && p3.offKey.on !== false, "tb15 control: cutting plant:bubble-key leaves the bubble on after Off is written: " + nsay(p3.offKey));
      check(mainText.includes("plant:bubble-off-write") && p4.off.patches.join() !== '{"trayBubble":false}', "tb16 control: cutting plant:bubble-off-write leaves Don't show again writing nothing: " + nsay(p4.off));
    }
  }

  /* 12. THE TRAY THAT IS NOT SHOWN: on Linux an icon shows only where a StatusNotifier host runs, and Electron makes a
     tray whether or not one does, so a close into it could strand the person. The shell's own trayShown, trayHostShown
     and readQuitOnClose, run with the platform and the bus's answer stood in, then decideClose: Linux with no host, or
     no answer to be had, quits; Linux with a host stays; Windows stays and asks nothing. Settings shows the same. */
  {
    const mainText = shellText(ROOT);
    const fnOf = (src, name) => {
      const head = new RegExp("^function " + name + "\\(", "m");
      try { src = fileOf(src, t => head.test(t), "function " + name); } catch { return ""; }
      const at = src.search(head);
      const end = at < 0 ? -1 : src.indexOf("\n}", at);
      return end < 0 ? "" : src.slice(at, end + 2);
    };
    const NO_BUS = new Error("no session bus");
    const closeOf = (src, platform, answer) => {
      let asked = 0;
      try {
        const read = new Function("process", "trayHostAnswers", [
          "let deskKeys = {};", "const readDesk = () => ({});", "const QUIT_ON_CLOSE_KEY = \"eQuitOnClose\";",
          "let quitOnClose = false;", "let quitOnCloseKnown = false;", "let trayHostSeen = null;",
          fnOf(src, "trayShown"), fnOf(src, "trayHostShown"), fnOf(src, "readQuitOnClose"), "return readQuitOnClose;"].join("\n"))(
          { platform }, () => { asked++; if (answer === NO_BUS) throw NO_BUS; return answer; });
        return { decision: trayMod.decideClose({ stayInTray: !read() }), asked };
      } catch (err) { return { decision: "threw: " + err.message, asked }; }
    };
    const say = (r) => JSON.stringify(r);
    const lin0 = closeOf(mainText, "linux", false), lin1 = closeOf(mainText, "linux", true), linX = closeOf(mainText, "linux", NO_BUS);
    const win = closeOf(mainText, "win32", false);
    check(lin0.decision === "quit" && lin0.asked === 1, "th1 on Linux with no tray host on the session bus a close quits, as Quit on close would: " + say(lin0));
    check(lin1.decision === "hide" && lin1.asked === 1, "th2 on Linux with a tray host a close stays in the tray, as today: " + say(lin1));
    check(linX.decision === "quit", "th3 on Linux where the bus cannot be asked a close quits: " + say(linX));
    check(win.decision === "hide" && win.asked === 0, "th4 CONTROL: on Windows a close stays in the tray and the bus is asked nothing: " + say(win));
    const ens = fnOf(mainText, "ensureTray"), settingsSrc = fs.readFileSync(path.join(ROOT, "src", "modules", "settings.js"), "utf8");
    const preloadSrc = fs.readFileSync(path.join(ROOT, "shell", "preload.js"), "utf8");
    check(/deskTray = createTray\([\s\S]*?\);\s*trayHostShown\(true\);/.test(ens) && /trayHostShown\(true\);\s*createWindow\(\);/.test(mainText)
      && /trayHostShown\(\) \? \{\} : \{ trayShown: false \}/.test(mainText) && preloadSrc.includes("host.trayShown === false ? { trayShown: false } : {}")
      && settingsSrc.includes('lsGet("eQuitOnClose")==="1" || host.trayShown===false'),
      "th5 the host is asked at start and again when the tray is made, and a Linux with none shows Quit in Settings through the preload");
    /* A start with --hidden (the login item's) shows no window only where the tray shows; with no host it opens visible. */
    const hiddenOf = (src, platform, answer) => {
      let asked = 0;
      try {
        const hid = new Function("process", "trayHostAnswers", ["let trayHostSeen = null;",
          fnOf(src, "trayShown"), fnOf(src, "trayHostShown"), fnOf(src, "launchHidden"), "return launchHidden;"].join("\n"))(
          { platform, argv: ["etiuda", "--hidden"] }, () => { asked++; return answer; });
        return { hidden: hid(), asked };
      } catch (err) { return { hidden: "threw: " + err.message, asked }; }
    };
    const hid0 = hiddenOf(mainText, "linux", false), hid1 = hiddenOf(mainText, "linux", true), hidW = hiddenOf(mainText, "win32", false);
    check(hid0.hidden === false, "th9 on Linux with no tray host a start with --hidden opens its window: " + say(hid0));
    check(hid1.hidden === true, "th10 on Linux with a tray host a start with --hidden stays hidden: " + say(hid1));
    check(hidW.hidden === true && hidW.asked === 0, "th11 CONTROL: on Windows a start with --hidden stays hidden and the bus is asked nothing: " + say(hidW));
    check(/function trayHostAnswers\(\) \{\s*return \/\^\\s\*boolean true\\s\*\$\/\.test\(busAsk\(/.test(fnOf(mainText, "trayHostAnswers")),
      "th12 the shell's answer is the session bus's, the fourth ruled question (tests/shell-office.mjs 14i)");
    if (!PLANTS_OFF) {
      const cutH = mainText.split("\n").filter((l) => l.indexOf("plant:hidden-tray") < 0).join("\n"), p4 = hiddenOf(cutH, "linux", false);
      check(mainText.includes("plant:hidden-tray") && p4.hidden === true, "th13 control: cutting plant:hidden-tray starts hidden into a tray Linux does not show: " + say(p4));
    }
    if (PLANTS_OFF) console.log("  NOT RUN th6 to th8 and th13, the tray host's plant proofs (ETIUDA_PLANTS=off)");
    else {
      const cutOf = (tag) => mainText.split("\n").filter((l) => l.indexOf("plant:" + tag) < 0).join("\n");
      const p1 = closeOf(cutOf("tray-host-quit"), "linux", false), p2 = closeOf(cutOf("tray-shown-host"), "linux", true), p3 = closeOf(cutOf("tray-shown-platform"), "win32", false);
      check(mainText.includes("plant:tray-host-quit") && p1.decision === "hide", "th6 control: cutting plant:tray-host-quit hides into a tray Linux does not show: " + say(p1));
      check(mainText.includes("plant:tray-shown-host") && p2.decision === "quit", "th7 control: cutting plant:tray-shown-host quits where a host answers: " + say(p2));
      check(mainText.includes("plant:tray-shown-platform") && (p3.decision !== "hide" || p3.asked > 0), "th8 control: cutting plant:tray-shown-platform asks the bus on Windows: " + say(p3));
    }
  }

  /* 13. START ON SIGNING IN, LINUX (tray.cjs setLinuxAutostart, linuxAutostartOn; main.js's two handlers). The platform, the
     environment and the home are injected, and XDG_CONFIG_HOME is a scratch folder under this tree, so no real home is touched.
     Each deciding line carrying a plant tag is cut in memory and the same legs run again: each cut turns its leg red. */
  {
    const mainText = shellText(ROOT);
    const scratchRoot = path.join(ROOT, "scratch");
    fs.mkdirSync(scratchRoot, { recursive: true });
    const mk = (label) => fs.mkdtempSync(path.join(scratchRoot, "autostart-" + label + "-"));
    const traySrc = fs.readFileSync(CJS_PATH, "utf8");
    const cut = (tag) => {
      const src = traySrc.split("\n").filter((l) => l.indexOf("plant:" + tag) < 0).join("\n");
      const m = { exports: {} };
      new Function("require", "module", "exports", src)(nodeRequire, m, m.exports);
      return m.exports;
    };
    const fnOf = (src, name) => {
      const head = new RegExp("^function " + name + "\\(", "m");
      src = fileOf(src, t => head.test(t), "function " + name);
      const at = src.search(head);
      const end = at < 0 ? -1 : src.indexOf("\n}", at);
      return end < 0 ? "" : src.slice(at, end + 2);
    };
    const guard = (f) => { try { return f() === true; } catch { return false; } };
    const WANT = "[Desktop Entry]\nType=Application\nName=Etiuda Desk\nExec=/opt/Etiuda/etiuda --hidden\nX-GNOME-Autostart-enabled=true\n";
    const legs = (T) => {
      const x = mk("xdg"), home = mk("home");
      const dir = path.join(x, "autostart"), file = path.join(dir, "etiuda.desktop");
      const base = { platform: "linux", env: { XDG_CONFIG_HOME: x }, home, execPath: "/opt/Etiuda/etiuda" };
      const out = {};
      out.written = guard(() => { T.setLinuxAutostart(true, base); return fs.readFileSync(file, "utf8") === WANT; });
      out.state = guard(() => T.linuxAutostartOn(base) === true
        && T.linuxAutostartOn(Object.assign({}, base, { execPath: "/opt/Elsewhere/etiuda" })) === false);
      out.removed = guard(() => {
        const mine = path.join(dir, "other.desktop");
        fs.writeFileSync(mine, "[Desktop Entry]\nName=Other\n");
        T.setLinuxAutostart(false, base);
        const gone = !fs.existsSync(file) && fs.existsSync(mine) && T.linuxAutostartOn(base) === false;
        T.setLinuxAutostart(false, base);
        return gone;
      });
      out.other = guard(() => {
        const theirs = "[Desktop Entry]\nType=Application\nName=Etiuda\nExec=/usr/bin/etiuda --hidden\nX-GNOME-Autostart-enabled=true\n";
        fs.writeFileSync(file, theirs);
        T.setLinuxAutostart(false, base);
        return fs.readFileSync(file, "utf8") === theirs && T.linuxAutostartOn(base) === false;
      });
      out.disabled = guard(() => {
        const ours = (extra) => WANT.replace("X-GNOME-Autostart-enabled=true", extra);
        const reads = [ours("Hidden=true"), ours("X-GNOME-Autostart-enabled=false"), WANT + "Hidden=true\n"].map((t) => {
          fs.writeFileSync(file, t);
          return T.linuxAutostartOn(base);
        });
        fs.writeFileSync(file, WANT + "Hidden=true\n");
        T.setLinuxAutostart(true, base);
        return reads.every((r) => r === false) && fs.readFileSync(file, "utf8") === WANT && T.linuxAutostartOn(base) === true;
      });
      out.appimage = guard(() => {
        const env = { XDG_CONFIG_HOME: x, APPIMAGE: "/home/me/My Apps/Etiuda-1.AppImage" };
        T.setLinuxAutostart(true, Object.assign({}, base, { env }));
        const line = fs.readFileSync(file, "utf8").split("\n").find((l) => l.startsWith("Exec="));
        return line === 'Exec="/home/me/My Apps/Etiuda-1.AppImage" --hidden'
          && T.linuxAutostartOn(Object.assign({}, base, { env })) === true;
      });
      out.platform = guard(() => {
        const y = mk("xdgwin"), env = { XDG_CONFIG_HOME: y };
        const w = T.setLinuxAutostart(true, { platform: "win32", env, home, execPath: "C:\\Etiuda\\Etiuda.exe" });
        const d = T.setLinuxAutostart(true, { platform: "darwin", env, home, execPath: "/x" });
        return w === null && d === null && !fs.existsSync(path.join(y, "autostart"))
          && T.linuxAutostartOn({ platform: "win32", env: { XDG_CONFIG_HOME: x }, home, execPath: "/opt/Etiuda/etiuda" }) === false;
      });
      return out;
    };
    const real = legs(trayMod);
    check(real.written, "ub1 linux on: etiuda.desktop is written under XDG_CONFIG_HOME/autostart with Type, Name, Exec (the program, then --hidden as Windows writes) and X-GNOME-Autostart-enabled");
    check(real.state, "ub2 the state reads back: on while the file's Exec names this program, off when it names another");
    check(real.removed, "ub3 linux off: the file is removed, a neighbour in the folder stays, and a second removal throws nothing");
    check(real.other, "ub4b Off leaves a file whose Exec names another program of the account, and the state reads off for this one");
    check(real.disabled, "ub4c the state reads off while the file holds Hidden=true or X-GNOME-Autostart-enabled=false, and On rewrites the file whole, clearing them");
    check(real.appimage, "ub4 with APPIMAGE set the Exec is the AppImage's path, quoted for its spaces, and the state reads it");
    check(real.platform, "ub5 win32 and any other platform write nothing, make no folder and read off");

    const fallbackHome = mk("home2");
    trayMod.setLinuxAutostart(true, { platform: "linux", env: {}, home: fallbackHome, execPath: "/opt/Etiuda/etiuda" });
    trayMod.setLinuxAutostart(true, { platform: "linux", env: { XDG_CONFIG_HOME: "relative/dir" }, home: fallbackHome, execPath: "/opt/Etiuda/etiuda", file: "studio", name: "Etiuda Studio" });
    const homeDir = path.join(fallbackHome, ".config", "autostart");
    check(fs.readFileSync(path.join(homeDir, "etiuda.desktop"), "utf8") === WANT
      && fs.readFileSync(path.join(homeDir, "etiuda-studio.desktop"), "utf8").includes("\nName=Etiuda Studio\n")
      && !fs.existsSync(path.resolve("relative")),
      "ub6 with no XDG_CONFIG_HOME, or a relative one, the file goes to home/.config/autostart, and Studio's file is etiuda-studio.desktop");
    const odd = trayMod.buildAutostartFile({ name: "Etiuda", exe: "/opt/a b/$x\"y%z", args: ["--hidden"] });
    check(odd.includes('Exec="/opt/a b/\\$x\\"y%%z" --hidden\n'),
      "ub7 an Exec path with spaces, a dollar, a quote or a percent is quoted and escaped, never read as a field code");

    /* the win32 login item is as it was, and main.js keeps its win32 branch beside the new Linux one */
    const handler = (name) => { const at = mainText.indexOf('ipcMain.on("' + name + '"'); return at < 0 ? "" : mainText.slice(at, at + 1400); };
    const setH = handler("etiuda:login-item-set"), stateH = handler("etiuda:login-item-state");
    check(buildLoginItemSettings(true).args.join() === "--hidden" && buildLoginItemSettings(true).name === "app.etiuda.desktop"
      && /process\.platform === "linux"\) \{\s*try \{ setStartOnLinux\(!!on\)/.test(setH)
      && /if \(process\.platform !== "win32"\) return;\s*try \{ setStartWithWindows\(!!on\); \}/.test(setH)
      && /process\.platform === "linux"\)[\s\S]*linuxAutostartOn\(\{ file: "desktop" \}\)/.test(stateH)
      && /process\.platform !== "win32"\) \{ e\.returnValue = \{ openAtLogin: false \}/.test(stateH),
      "ub8 win32 unchanged: the login item still names app.etiuda.desktop with --hidden, and main.js routes win32 to setStartWithWindows beside a Linux branch to the file");

    const startFn = (harness) => {
      const calls = [];
      const f = new Function("harnessLaunch", "setLinuxAutostartOf", fnOf(mainText, "setStartOnLinux") + "\nreturn setStartOnLinux;")(
        () => harness, (on, o) => { calls.push([on, o]); return "wrote"; });
      return { f, calls };
    };
    const hOn = startFn(true), hOff = startFn(false);
    hOn.f(true); hOff.f(true);
    check(hOn.calls.length === 0 && hOff.calls.length === 1 && hOff.calls[0][0] === true
      && hOff.calls[0][1].file === "desktop" && hOff.calls[0][1].name === "Etiuda Desk",
      "ub9 a harness launch writes no autostart file; a person's start writes the desk's own (etiuda.desktop, named Etiuda Desk)");

    const settingsText = fs.readFileSync(path.join(ROOT, "src", "modules", "settings.js"), "utf8");
    const langText = fs.readFileSync(path.join(ROOT, "src", "modules", "ui-lang.js"), "utf8");
    check(/plat==="win32" \|\| plat==="linux"/.test(settingsText) && settingsText.includes('t("Start on signing in")')
      && settingsText.includes('t("Etiuda Desk opens each time this account signs in to the desktop.")')
      && settingsText.includes('t("Start with Windows")')
      && langText.includes('"Start on signing in":"Uruchamiaj po zalogowaniu"')
      && langText.includes('"Etiuda Desk opens each time this account signs in to the desktop.":"Etiuda Desk otwiera się przy każdym logowaniu na to konto."'),
      "ub10 Settings draws the row on Linux with its two words and their Polish twins, and Windows keeps Start with Windows");

    if (PLANTS_OFF) console.log("  NOT RUN ub11 to ub18, the autostart plant proofs (ETIUDA_PLANTS=off)");
    else {
      const po = legs(cut("autostart-own")), pd = legs(cut("autostart-disabled")), pw = legs(cut("autostart-write")), pr = legs(cut("autostart-remove")), ps = legs(cut("autostart-state")),
        pa = legs(cut("autostart-appimage")), pp = legs(cut("autostart-platform"));
      check(traySrc.includes("plant:autostart-own") && !po.other, "ub17 control: cutting plant:autostart-own lets Off remove another program's file");
      check(traySrc.includes("plant:autostart-disabled") && !pd.disabled, "ub18 control: cutting plant:autostart-disabled reads a disabled entry as on");
      check(traySrc.includes("plant:autostart-write") && !pw.written, "ub11 control: cutting plant:autostart-write leaves no file written");
      check(traySrc.includes("plant:autostart-remove") && !pr.removed, "ub12 control: cutting plant:autostart-remove leaves the file after Off");
      check(traySrc.includes("plant:autostart-state") && !ps.state, "ub13 control: cutting plant:autostart-state makes the state read nothing");
      check(traySrc.includes("plant:autostart-appimage") && !pa.appimage, "ub14 control: cutting plant:autostart-appimage loses the AppImage path");
      check(traySrc.includes("plant:autostart-platform") && !pp.platform, "ub15 control: cutting plant:autostart-platform writes the file on win32");
      const hp = mainText.split("\n").filter((l) => l.indexOf("plant:harness-login-linux") < 0).join("\n");
      const hpFn = new Function("harnessLaunch", "setLinuxAutostartOf", fnOf(hp, "setStartOnLinux") + "\nreturn setStartOnLinux;");
      let wrote = 0; hpFn(() => true, () => { wrote++; })(true);
      check(mainText.includes("plant:harness-login-linux") && wrote === 1, "ub16 control: cutting plant:harness-login-linux writes the file under a harness launch");
    }
  }

  console.log("\n#counts checks=" + checks + " failures=" + failed);
  process.exit(failed ? 1 : 0);
}

run();
