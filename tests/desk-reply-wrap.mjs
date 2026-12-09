/* THE REPLY BOX'S TWO LAYERS WRAP AS ONE: in the card editor the chips layer draws the words and the box under it keeps the
 * caret and the selection, so a line that breaks at a different character in each puts the selection beside the words seen.
 *
 *   node tests/desk-reply-wrap.mjs      exit code is the number of failed checks, capped at 63
 *   ETIUDA_PLANTS=off node ...          the plant proof is NOT RUN
 *
 * Headless Chrome on the built page and the shipped sample catalog, scrollbars shown. A long reply of alternatives, a variable
 * in each, so the box scrolls; the page is zoomed, so the scrollbar is not a whole number of pixels, and the editor is
 * stepped through widths a fraction of a pixel apart. The box's own lines are read from a twin box of the same style and
 * width, by where each word lands as the text grows; the chips layer's from where each word is drawn.
 *   w1  at 110% and at 90%, every word sits on the same line in both, at each width
 *   w2  at both, the two layers' lines are one width, to a hundredth of a pixel
 *   w3  at 100%, both again
 *   w4  with a short reply that does not scroll, both again
 *   w5  the leg read what it claims: the box scrolls, its scrollbar is shown and is a fraction off a whole pixel at 110%,
 *       the chips layer is visible and draws a chip for each variable
 *   p1  lifting plant:me-lane turns w1 and w2 red
 * No content: the words are invented here.
 */
process.removeAllListeners("warning");
process.on("warning", () => {});

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import * as esbuild from "esbuild";
import { OPTIONS } from "../tools/bundler-probe/build.mjs";
import puppeteer from "puppeteer-core";

const require = createRequire(import.meta.url);
const E = require("./engine.js");
const { seatPage } = require("./seat-page.js");
E.ensureOutputs();

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const ENGINE_URL = "file:///" + path.join(ROOT, "engine", "etiuda.html").split(path.sep).join("/");
const PLANTS_OFF = process.env.ETIUDA_PLANTS === "off";
const EXPECTED = 5 + 1;
const sleep = ms => new Promise(r => setTimeout(r, ms));

let asserted = 0, failed = 0, skipped = 0;
function check(ok, line, detail) {
  asserted++;
  if (ok) console.log("  ok   " + line);
  else {
    failed++;
    console.log("  FAIL " + line + (detail !== undefined ? " :: " + JSON.stringify(detail) : ""));
  }
}
function notRun(line) {
  skipped++;
  console.log("  NOT RUN " + line);
}

/* The engine built again with one marked line of the template taken out; false where no line is marked. */
async function buildLifted(tag, outPath) {
  const lines = fs.readFileSync(path.join(ROOT, "src", "template.html"), "utf8").split("\n");
  const whole = new RegExp("plant:" + tag + "(?![A-Za-z0-9_-])");
  const at = lines.findIndex(l => whole.test(l));
  if (at < 0) return false;
  lines.splice(at, 1);
  const built = await esbuild.build({ ...OPTIONS, entryPoints: [path.join(ROOT, "src", "main.js")] });
  const js = built.outputFiles[0].text.split('"@E_BUILT@"').join(JSON.stringify(new Date().toISOString().slice(0, 10))).split('"@EULA_EN@"').join('""').split('"@EULA_PL@"').join('""');
  fs.writeFileSync(outPath, lines.join("\n").replace("/*@APP*/\n", () => js), "utf8");
  return true;
}

/* Each alternative a different turn of the same phrases, so its lines end with different room to spare. */
const PARTS = ["thank you for writing about the parcel", "that wandered off between the river and the hills", "on its way to you",
  "we traced the route it took", "and found the depot where it rested", "longer than it should have", "a courier brings it by Thursday",
  "and the delivery fee is returned in full", "if the box arrives dented keep a photograph", "so that the claim is settled quickly"];
const ALT = i => "{GREET} {NAME}, " + PARTS.slice(i * 3 % 10).concat(PARTS.slice(0, i * 3 % 10)).slice(0, 7 + i % 3).join(", ") + ".";
const LONG = [0, 1, 2, 3, 4, 5, 6, 7].map(ALT).join("\n\n");
const SHORT = ALT(0);
const SAMPLE = JSON.parse(fs.readFileSync(path.join(E.ROOT, "shell", "sample-catalog.ec"), "utf8"));
SAMPLE.cards[0].body.en = LONG;
SAMPLE.cards[1].body.en = SHORT;

/* A desk page with the sample catalog taken, zoomed by `zoom`, the editor open on card `n`. */
async function editorPage(browser, url, zoom, n) {
  const ctx = await browser.createBrowserContext();
  const page = await ctx.newPage();
  await page.setViewport({ width: 1280, height: 860, deviceScaleFactor: 1 });
  await page.emulateMediaFeatures([{ name: "prefers-reduced-motion", value: "reduce" }]);
  await page.evaluateOnNewDocument(() => {
    let desk = { eTourDone_v3: "1", eTourInvite_v3: "1", eFirstSigninSeen: "1", eAgent: "Bench Agent", eNameAsked: "1", eTheme: "light", eUiLang: "en", eStill: "1", eRail: "1" };
    window.E_HOST = {
      deskRead: () => JSON.stringify(desk), deskSave: t => { desk = JSON.parse(t); return true; }, deskWrite: t => { desk = JSON.parse(t); return Promise.resolve(true); },
      deskPatch: (t, now) => { const p = JSON.parse(t); Object.keys(p).forEach(k => { if (p[k] === null) delete desk[k]; else desk[k] = p[k]; }); return now ? true : Promise.resolve(true); },
      onDeskSynced: () => {}
    };
  });
  await seatPage(page);
  await E.seedCatalog(page, SAMPLE);
  await page.goto(url, { waitUntil: "load", timeout: 60000 });
  await page.waitForFunction(() => !!document.getElementById("ecYes") || document.querySelectorAll("#list .card").length > 0, { timeout: 30000 });
  if (await page.$("#ecYes")) { await page.click("#ecYes"); await page.waitForNavigation({ waitUntil: "load", timeout: 15000 }).catch(() => null); }
  await page.waitForFunction(() => document.querySelectorAll("#list .card").length > 0 && !document.getElementById("ecYes") && !document.querySelector(".e-launch-veil"), { timeout: 30000 });
  await page.evaluate(z => { document.documentElement.classList.add("e-still"); document.documentElement.style.zoom = z; }, String(zoom));
  await page.evaluate(id => openCardEditor(id), SAMPLE.cards[n].id);
  await page.waitForFunction(() => !!document.getElementById("meSave"), { timeout: 10000 });
  await sleep(400);
  return { ctx, page };
}

/* Both layers read at one editor width. Rects are in zoomed pixels and styles in the page's own, so `k` turns one into the other. */
const readLayers = (page, width) => page.evaluate(width => {
  document.getElementById("modalCard").style.maxWidth = width + "px";
  const ta = [...document.querySelectorAll('#modalCard textarea[id^="me_body_"]')].find(x => x.closest(".lang-pane.on"));
  const mir = ta.nextElementSibling, text = ta.value, cs = getComputedStyle(ta), ms = getComputedStyle(mir);
  const k = ta.getBoundingClientRect().width / parseFloat(cs.width), lh = parseFloat(cs.lineHeight), px = v => parseFloat(v);
  const words = [];
  text.replace(/\S+/g, (w, at) => { words.push([at, at + w.length]); return w; });
  /* the box's lines: a twin of its style and width, a word's line being the line count once the text reaches its end */
  const twin = document.createElement("textarea");
  for (const p of cs) twin.style.setProperty(p, cs.getPropertyValue(p));
  Object.assign(twin.style, { position: "absolute", left: "0", top: "0", height: "0px", minHeight: "0", maxHeight: "none", visibility: "hidden",
    overflowY: ta.scrollHeight > ta.clientHeight ? "scroll" : "hidden" });
  ta.parentNode.appendChild(twin);
  const pad = px(cs.paddingTop) + px(cs.paddingBottom);
  const boxLine = words.map(([, end]) => { twin.value = text.slice(0, end); return Math.round((twin.scrollHeight - pad) / lh) - 1; });
  twin.remove();
  /* the scrollbar's own thickness, from a scrolling block of the same style beside the box */
  const bar = document.createElement("div");
  bar.style.cssText = "position:absolute;left:0;top:0;width:200px;height:20px;overflow-y:scroll;visibility:hidden";
  bar.innerHTML = "<div style=\"height:40px\"></div>";
  ta.parentNode.appendChild(bar);
  const lane = 200 - bar.firstChild.getBoundingClientRect().width / k;
  bar.remove();
  /* the chips layer's lines: where each word's first character is drawn */
  const mr = mir.getBoundingClientRect(), top0 = mr.top + k * (px(ms.borderTopWidth) + px(ms.paddingTop) - mir.scrollTop);
  const nodes = [], walk = document.createTreeWalker(mir, NodeFilter.SHOW_TEXT);
  for (let n, off = 0; (n = walk.nextNode()); off += n.length) nodes.push([n, off]);
  const nodeAt = i => { for (let j = nodes.length - 1; j >= 0; j--) if (nodes[j][1] <= i) return [nodes[j][0], i - nodes[j][1]]; return null; };
  const drawnLine = words.map(([at]) => {
    const hit = nodeAt(at), r = document.createRange();
    r.setStart(hit[0], hit[1]); r.setEnd(hit[0], hit[1] + 1);
    return Math.round((r.getClientRects()[0].top - top0) / (lh * k));
  });
  const off = words.map((w, i) => [text.slice(w[0], w[1]), boxLine[i], drawnLine[i]]).filter(x => x[1] !== x[2]);
  /* the lines' widths: the box's from its own edges less the lane it keeps, the chips layer's from a block laid in it */
  const scrolls = ta.scrollHeight > ta.clientHeight;
  const boxWidth = ta.getBoundingClientRect().width / k - px(cs.borderLeftWidth) - px(cs.borderRightWidth) - px(cs.paddingLeft) - px(cs.paddingRight) - (scrolls || cs.scrollbarGutter === "stable" ? lane : 0);
  const probe = document.createElement("div");
  probe.style.height = "0";
  mir.appendChild(probe);
  const drawnWidth = probe.getBoundingClientRect().width / k;
  probe.remove();
  return {
    width: cs.width, scrolls, lane, words: words.length, off: off.length, first: off[0] || null, boxWidth, drawnWidth,
    shown: getComputedStyle(mir).visibility === "visible" && ta.classList.contains("me-chipped"), chips: mir.querySelectorAll(".me-chip").length
  };
}, width);

/* One page, `steps` editor widths from `from`, each `by` apart. */
async function sweep(browser, url, zoom, n, from, by, steps) {
  const { ctx, page } = await editorPage(browser, url, zoom, n);
  const rows = [];
  try {
    for (let s = 0; s < steps; s++) { rows.push(await readLayers(page, from + s * by)); await sleep(30); }
  } finally { await ctx.close(); }
  return rows;
}
const wraps = rows => rows.length > 0 && rows.every(r => r.off === 0);
const oneWidth = rows => rows.length > 0 && rows.every(r => Math.abs(r.boxWidth - r.drawnWidth) < 0.01);
const worst = rows => rows.filter(r => r.off).concat(rows.filter(r => !r.off && Math.abs(r.boxWidth - r.drawnWidth) >= 0.01)).slice(0, 2)
  .map(r => ({ width: r.width, off: r.off, first: r.first, box: +r.boxWidth.toFixed(3), drawn: +r.drawnWidth.toFixed(3) }));

let browser = null;
const plantLab = PLANTS_OFF ? "" : fs.mkdtempSync(path.join(os.tmpdir(), "etiuda-reply-wrap-plant-"));

try {
  browser = await puppeteer.launch({ executablePath: E.browserPath("chrome"), headless: "new", ignoreDefaultArgs: ["--hide-scrollbars"], args: ["--no-sandbox", "--disable-gpu", "--disable-dev-shm-usage"] });

  const z110 = await sweep(browser, ENGINE_URL, 1.1, 0, 520, 0.37, 48), z90 = await sweep(browser, ENGINE_URL, 0.9, 0, 520, 0.41, 32);
  check(wraps(z110) && wraps(z90), "w1 at 110% and at 90%, with the box scrolling, every word sits on the same line in the box and in the chips layer, at each of "
    + (z110.length + z90.length) + " widths", { z110: worst(z110), z90: worst(z90) });
  check(oneWidth(z110) && oneWidth(z90), "w2 at 110% and at 90%, the box's lines and the chips layer's are one width, to a hundredth of a pixel", { z110: worst(z110), z90: worst(z90) });
  const z100 = await sweep(browser, ENGINE_URL, 1, 0, 520, 0.5, 6);
  check(wraps(z100) && oneWidth(z100), "w3 at 100%, the same lines and the same width", worst(z100));
  const short = await sweep(browser, ENGINE_URL, 1.1, 1, 520, 0.37, 6);
  check(wraps(short) && oneWidth(short) && short.every(r => !r.scrolls),
    "w4 with a short reply that does not scroll, at 110%, the same lines and the same width", { short: worst(short), scrolls: short.map(r => r.scrolls) });
  const r0 = z110[0] || {};
  check(z110.concat(z90).every(r => r.scrolls && r.shown && r.chips === 16 && r.words > 300) && r0.lane > 1 && Math.abs(r0.lane - Math.round(r0.lane)) > 0.01,
    "w5 the leg read what it claims: the box scrolls, its scrollbar is shown and a fraction off a whole pixel at 110%, the chips layer is visible with a chip for each variable",
    { scrolls: r0.scrolls, shown: r0.shown, chips: r0.chips, words: r0.words, lane: r0.lane });

  if (PLANTS_OFF) notRun("p1 lifting plant:me-lane turns w1 and w2 red (ETIUDA_PLANTS=off)");
  else {
    const out = path.join(plantLab, "me-lane.html");
    let red = false;
    try {
      if (await buildLifted("me-lane", out)) {
        const rows = await sweep(browser, "file:///" + out.split(path.sep).join("/"), 1.1, 0, 520, 0.37, 8);
        red = !wraps(rows) && !oneWidth(rows);
      }
    } catch { red = false; }
    check(red, "p1 lifting plant:me-lane turns w1 and w2 red");
  }
} catch (e) {
  check(false, "run crashed: " + (e && e.stack ? e.stack.split("\n").slice(0, 3).join(" | ") : e));
} finally {
  if (plantLab) try { fs.rmSync(plantLab, { recursive: true, force: true }); } catch (_) {}
  if (browser) await browser.close();
}

console.log("#counts checks=" + asserted + " skipped=" + skipped + " failed=" + failed + " expected=" + EXPECTED);
if (asserted + skipped < EXPECTED) {
  console.log("SUITE DID NOT COMPLETE: " + (asserted + skipped) + " of " + EXPECTED + " checks ran");
  process.exit(78);
}
console.log("\n" + asserted + " checks, " + failed + " failed");
process.exit(Math.min(63, failed));
