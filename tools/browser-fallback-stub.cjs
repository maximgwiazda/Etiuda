/* THE BROWSER'S OWN FILE ROUTES, MADE TO THROW, for a run that must show it leans on none of them. Loaded into every
   node process of a run through NODE_OPTIONS (--require), it plants on every object and every puppeteer page
   showOpenFilePicker and showSaveFilePicker as functions that throw when called, and indexedDB as a store whose open
   throws; assigning any of the three throws too. A leg that reaches one goes red where it would have read a file.
   Each touch is a line "browser-fallback touched <name>", appended to the file ETIUDA_FALLBACK_LOG names, else
   printed to stderr, so a green run can still say what the product asked for. Electron processes are left alone. */
"use strict";
const fs = require("fs");

if (!process.versions.electron) {
  const LOG = process.env.ETIUDA_FALLBACK_LOG || "";
  const note = (name, where) => {
    const line = "browser-fallback touched " + name + " (" + where + ", pid " + process.pid + ")";
    if (LOG) { try { fs.appendFileSync(LOG, line + "\n", "utf8"); } catch { /* the line is lost, the throw is not */ } }
    else { try { process.stderr.write(line + "\n"); } catch { /* nowhere to say it */ } }
  };
  /* One line per process, so a run with nothing touched can still show the stub was there. */
  if (LOG) { try { fs.appendFileSync(LOG, "browser-fallback armed " + require("path").basename(process.argv[1] || "node") + " (pid " + process.pid + ")\n", "utf8"); } catch { /* unrecorded */ } }
  const planted = name => Object.assign(new Error("planted: " + name + " is a browser fallback"), { name: "NotAllowedError" });
  const picker = name => function () { note(name, "node"); throw planted(name); };
  const store = { open() { note("indexedDB.open", "node"); throw planted("indexedDB"); } };
  const values = { showOpenFilePicker: picker("showOpenFilePicker"), showSaveFilePicker: picker("showSaveFilePicker"), indexedDB: store };
  /* On Object.prototype, so a window a leg builds as a plain object inherits them, and a bare indexedDB reads the
     global. An own property written in an object literal shadows them, which the run's grep is there to rule out. */
  for (const name of Object.keys(values)) {
    Object.defineProperty(Object.prototype, name, {
      configurable: false, enumerable: false,
      get() { return values[name]; },
      set() { note(name + " assigned", "node"); throw planted(name); }
    });
  }

  /* The page's half, run before any script of every document a puppeteer page opens. */
  const inPage = () => {
    /* Through a binding rather than the console, which some legs read as the page's own errors. */
    const touch = n => { try { window.__browserFallbackTouched(n); } catch (e) { /* the binding has not arrived */ } };
    const thrown = n => { const e = new Error("planted: " + n + " is a browser fallback"); e.name = "NotAllowedError"; return e; };
    const fixed = (n, v) => Object.defineProperty(window, n, { configurable: false, enumerable: false,
      get() { return v; }, set() { touch(n + " assigned"); throw thrown(n); } });
    fixed("showOpenFilePicker", function () { touch("showOpenFilePicker"); throw thrown("showOpenFilePicker"); });
    fixed("showSaveFilePicker", function () { touch("showSaveFilePicker"); throw thrown("showSaveFilePicker"); });
    fixed("indexedDB", { open() { touch("indexedDB.open"); throw thrown("indexedDB"); } });
  };
  const armed = new WeakSet();
  const arm = page => {
    if (!page || armed.has(page)) return page;
    armed.add(page);
    return Promise.resolve(page.exposeFunction("__browserFallbackTouched", n => note(String(n), "page")))
      .catch(() => null).then(() => page.evaluateOnNewDocument(inPage)).then(() => page, () => page);
  };
  let P = null;
  try { P = require(require.resolve("puppeteer-core", { paths: [process.cwd(), __dirname] })); } catch { /* no browser in this run */ }
  const Ctx = P && (P.CdpBrowserContext || P.BrowserContext);
  if (Ctx && Ctx.prototype) {
    const newPage = Ctx.prototype.newPage, pages = Ctx.prototype.pages;
    Ctx.prototype.newPage = async function (...a) { return arm(await newPage.apply(this, a)); };
    Ctx.prototype.pages = async function (...a) { const got = await pages.apply(this, a); await Promise.all(got.map(arm)); return got; };
  }
}
