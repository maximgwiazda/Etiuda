/* The desk's one mechanism for named tabs (boards 965, 967, 969).
 * Screen tabs sit beside conversations in the band's strip.
 * screens holds string IDs; screenOn holds active screen ID.
 * body.screen-on reveals #screenHost and suppresses conversation shortcuts.
 * eSessionTabs and the sealed tab payload hold conversations only. */

const REGISTRY = {};

export const screens = [];
export let screenOn = "";
let prevTabId = null;

let onScreenChange = null;
let onScreenReturn = null;
let onFindSync = null;

export function registerScreen(id, def) {
  REGISTRY[id] = def;
}

export function getScreenDef(id) {
  return REGISTRY[id] || null;
}

export function wireScreenTabsChange(fn) {
  onScreenChange = fn;
}

export function wireScreenTabsReturn(fn) {
  onScreenReturn = fn;
}

/* A screen that searches registers find: { words(), query(), set(q), forget() }. The bar in the header is its one
   field: set() takes the words typed and paints the page, query() is what the bar shows when the tab is fronted. */
export function screenFind(id = screenOn) {
  const def = id ? REGISTRY[id] : null;
  return def && def.find ? def.find : null;
}

export function wireScreenFind(fn) {
  onFindSync = fn;
}

/* Called by a screen that dropped its own words, a section chosen on the left, so the bar empties with it. */
export function screenFindChanged() {
  if (onFindSync) onFindSync();
}

function forgetFind(id) {
  const f = screenFind(id);
  if (f && typeof f.forget === "function") f.forget();
}

export function setPrevTabId(id) {
  if (id && !screens.includes(id)) prevTabId = id;
}

export function isScreenOn() {
  return Boolean(screenOn);
}

export function openScreenTab(id) {
  if (!screens.includes(id)) {
    screens.push(id);
  }
  frontScreenTab(id);
}

export function frontScreenTab(id) {
  screenOn = id;
  if (typeof document !== "undefined" && document.body && document.body.classList) {
    document.body.classList.add("screen-on");
  }
  renderScreenHost(id);
  if (onScreenChange) onScreenChange();
}

export function closeScreenTab(id) {
  const idx = screens.indexOf(id);
  if (idx >= 0) screens.splice(idx, 1);
  forgetFind(id);
  if (screenOn === id) {
    screenOn = "";
    if (typeof document !== "undefined" && document.body && document.body.classList) {
      document.body.classList.remove("screen-on");
    }
    const sh = typeof document !== "undefined" ? document.getElementById("screenHost") : null;
    if (sh) {
      sh.innerHTML = "";
      sh.hidden = true;
    }
    if (onScreenReturn) onScreenReturn(prevTabId);
  }
  if (onScreenChange) onScreenChange();
}

export function dropScreenTab(id) {
  const idx = screens.indexOf(id);
  if (idx >= 0) screens.splice(idx, 1);
  forgetFind(id);
  if (screenOn === id) {
    screenOn = "";
    if (typeof document !== "undefined" && document.body && document.body.classList) {
      document.body.classList.remove("screen-on");
    }
    const sh = typeof document !== "undefined" ? document.getElementById("screenHost") : null;
    if (sh) {
      sh.innerHTML = "";
      sh.hidden = true;
    }
  }
}

export function clearScreenOn(returnTab = true) {
  const wasScreen = Boolean(screenOn);
  screenOn = "";
  if (typeof document !== "undefined" && document.body && document.body.classList) {
    document.body.classList.remove("screen-on");
  }
  const sh = typeof document !== "undefined" ? document.getElementById("screenHost") : null;
  if (sh) {
    sh.innerHTML = "";
    sh.hidden = true;
  }
  if (wasScreen && returnTab && onScreenReturn) onScreenReturn(prevTabId);
  if (onScreenChange) onScreenChange();
}

function renderScreenHost(id) {
  const sh = typeof document !== "undefined" ? document.getElementById("screenHost") : null;
  if (!sh) return;
  sh.hidden = false;
  const def = REGISTRY[id];
  if (def && typeof def.render === "function") {
    def.render(sh, () => closeScreenTab(id));
  }
}
