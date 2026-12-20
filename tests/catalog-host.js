/* THE HOST'S CATALOG DIALOGS, STOOD IN FOR. A leg that drives Load or Export on a page with no shell
 * hands the page these three members of window.E_HOST, the shape shell/preload.js gives the desk:
 * pickCatalogFile answers with a file already read, chooseCatalogSave with the name chosen, and
 * writeCatalogSave keeps the text and hands it back as read again from the disk, or `back` where the leg names one. The catalog a page boots with still arrives through
 * window.E_CATALOG (engine.js seedCatalog); this is only the file dialogs.
 *
 * installCatalogHost runs as it stands in node and is handed to page.evaluate whole, so it
 * reaches nothing outside its own body. What it saw is kept on window.__catalogHost; whatever
 * E_HOST held before is merged under it and put back by removeCatalogHost.
 */
"use strict";

function installCatalogHost(o) {
  const w = typeof window !== "undefined" ? window : globalThis;
  const opt = o || {};
  const queue = Array.isArray(opt.picks) ? opt.picks.slice() : [];
  const rec = { offered: [], saved: [], from: [], picks: 0,
                had: Object.prototype.hasOwnProperty.call(w, "E_HOST"), was: w.E_HOST };
  const own = {
    pickCatalogFile: (title, label) => {
      rec.picks++;
      const next = queue.length ? queue.shift() : null;
      return Promise.resolve(next && typeof next === "object" ? { name: String(next.name || ""), text: String(next.text || "") } : null);
    },
    chooseCatalogSave: (title, name, label) => {
      rec.offered.push({ title: String(title), name: String(name), label: String(label) });
      return Promise.resolve(opt.cancelSave ? null : { name: String(opt.saveAs || name) });
    },
    writeCatalogSave: (text, from) => {
      rec.saved.push(String(text));
      rec.from.push(from === undefined ? "undefined" : from);
      const chosen = rec.offered.length ? String(opt.saveAs || rec.offered[rec.offered.length - 1].name) : String(opt.saveAs || "");
      return Promise.resolve({ name: chosen, ok: true, sealed: false, back: opt.back === undefined ? String(text) : String(opt.back) });
    }
  };
  w.E_HOST = Object.assign({}, rec.was && typeof rec.was === "object" ? rec.was : {}, own);
  w.__catalogHost = rec;
  return true;
}

function removeCatalogHost() {
  const w = typeof window !== "undefined" ? window : globalThis;
  const rec = w.__catalogHost;
  if (!rec) return false;
  if (rec.had) w.E_HOST = rec.was; else delete w.E_HOST;
  return true;
}

/* What the stand-in saw, without the host it replaced, so a page hands back plain data. */
function catalogHostSaw() {
  const w = typeof window !== "undefined" ? window : globalThis;
  const rec = w.__catalogHost;
  return rec ? { offered: rec.offered.slice(), saved: rec.saved.slice(), from: rec.from.slice(), picks: rec.picks } : null;
}

module.exports = {
  installCatalogHost, removeCatalogHost, catalogHostSaw,
  onPage: (page, o) => page.evaluate(installCatalogHost, o || {}),
  offPage: page => page.evaluate(removeCatalogHost),
  sawOnPage: page => page.evaluate(catalogHostSaw)
};
