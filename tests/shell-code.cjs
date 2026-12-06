/* THE SHELL'S CODE AS shell/main.js LOADS IT, for the legs that run, plant in, slice or scan the shell by file name.
 * main.js loads a part beside it as require(path.join(__dirname, "<part>.cjs")), and a part may load another the same way.
 *
 *   shellParts(dir)                the parts, in the order first required, by name ("tray.cjs"); dir is the tree, its
 *                                  shell folder or that folder's main.js, here and in shellText and shellWrite
 *   shellText(dir)                 the shell's code as one text: main.js as it stands, then each part under a
 *                                  "//@shell-file <name>" line, then a "//@shell-end" line; main.js alone where it has no part
 *   shellFiles(text)               [[name, text]] split back out of such a text, main.js first; text a leg appended
 *                                  after the end line is main.js's, as it would be appended to main.js alone
 *   shellJoin(files)               shellText's form of [[name, text]], main.js first: shellFiles undone
 *   shellMain(text)                main.js's own text out of it
 *   shellRequire(req, dir, text, { console, native })
 *                                  req, except that a part beside main.js in dir is run from text (or else the disk)
 *                                  through the same returned require, with the given console, once per require made;
 *                                  a part named in native is left to req, as Node would load it
 *   shellWrite(dir, text)          writes each file of text whose bytes differ on disk, and returns their names
 *   holderOf(text, has, what)      main.js where it holds `has` (a string or a test), else the one part that does
 *   fileOf(text, has, what)        that file's text
 *   declOf(text, name)             holderOf for the declaration of a function, class or binding called name
 *   markHolder(text, mark)         the one file holding plant:<mark>
 *   sectionOf(text, head, stops)   the section that starts at head, in the one file holding it (below)
 *   withoutSections(text, heads, stops)
 *                                  the shell's code as one plain text, no file lines, with each of those sections cut out
 *                                  and the names the files holding them only pass on (below)
 *
 * A SECTION TRAVELS WITH ITS LINES. It starts at its head, a banner ("/* ---- ") or a line a leg names inside one, and runs to
 * the first after it, in the same file, of: the next banner, one of the leg's stops (its other heads among them), or the end of
 * that file's own code, a column-0 `return` or `module.exports`. A leg that cuts a stretch of the shell names it as heads in
 * order and joins their sections with a line feed, so the stretch is read the same whether its sections sit in main.js, whole
 * in one part, or across several. Each stop must be in the shell's code, so a head or a stop that has gone fails the leg.
 *
 * WHAT A FILE HOLDING A SECTION ONLY PASSES ON is a bare name in its export list (a column-0 `return {` or
 * `module.exports = {`), its factory's own name, a bare name in the factory's destructured parameters, a bare name in the
 * destructuring or the object argument of the statement that requires it, and that statement's require call.
 * withoutSections drops those alone; a renamed name (`a: b`), a default, a call or any other expression stays in the text.
 *
 * Each throws, naming the files: a part not on disk, a text or a declaration in no file or in more than one part, a mark in
 * no file, a section's head in no file or in more than one. shellText also throws for any plant mark held by more than one
 * file, since a plant could not tell which. */
"use strict";
const fs = require("node:fs");
const path = require("node:path");

const HEAD = "main.js";
const LINE = "//@shell-file ";
const END = "//@shell-end";
const PART = /require\(\s*path\.join\(\s*__dirname\s*,\s*["']([\w.-]+\.cjs)["']\s*\)\s*\)/g;
const SPLIT = /^\/\/@shell-file ([^\s]+)\r?\n/gm;
const ENDLINE = /^\/\/@shell-end(?:\r?\n|$)/gm;
const MARK = /plant:([a-zA-Z0-9_-]+)/g;

function shellDir(dir, writing) {
  const d = path.resolve(dir);
  if (path.basename(d) === HEAD && !(fs.existsSync(d) && fs.statSync(d).isDirectory())) return path.dirname(d);
  if (fs.existsSync(path.join(d, HEAD))) return d;
  if (fs.existsSync(path.join(d, "shell", HEAD))) return path.join(d, "shell");
  if (writing) return d;
  throw new Error("shell-code: no " + HEAD + " in " + d + " or its shell folder");
}

function partsIn(text) {
  const out = [];
  PART.lastIndex = 0;
  for (let m; (m = PART.exec(String(text)));) if (out.indexOf(m[1]) < 0) out.push(m[1]);
  return out;
}

/* The parts reached from main's text, each read by readPart, in the order first required. */
function reach(mainText, readPart) {
  const out = [];
  const queue = partsIn(mainText);
  while (queue.length) {
    const name = queue.shift();
    if (name === HEAD || out.indexOf(name) >= 0) continue;
    out.push(name);
    for (const next of partsIn(readPart(name))) queue.push(next);
  }
  return out;
}

function diskPart(dir) {
  return (name) => {
    const file = path.join(dir, name);
    if (!fs.existsSync(file)) throw new Error("shell-code: " + HEAD + " requires " + name + ", not on disk in " + dir);
    return fs.readFileSync(file, "utf8");
  };
}

function shellParts(dir) {
  const d = shellDir(dir);
  return reach(fs.readFileSync(path.join(d, HEAD), "utf8"), diskPart(d));
}

/* One line feed before each file line and before the end line is the join's own, and is dropped again here. */
const unjoin = (s) => (s.endsWith("\n") ? s.slice(0, -1) : s);

function shellFiles(text) {
  const t = String(text);
  const heads = [];
  SPLIT.lastIndex = 0;
  for (let m; (m = SPLIT.exec(t));) heads.push({ name: m[1], at: m.index, body: m.index + m[0].length });
  if (!heads.length) return [[HEAD, t]];
  ENDLINE.lastIndex = heads[heads.length - 1].body;
  const end = ENDLINE.exec(t);
  if (!end) throw new Error("shell-code: a shell text has parts and no " + END + " line");
  const out = [[HEAD, unjoin(t.slice(0, heads[0].at)) + t.slice(end.index + end[0].length)]];
  for (let i = 0; i < heads.length; i++) {
    const stop = i + 1 < heads.length ? heads[i + 1].at : end.index;
    out.push([heads[i].name, unjoin(t.slice(heads[i].body, stop))]);
  }
  const names = out.map(([n]) => n);
  if (names.some((n, i) => names.indexOf(n) !== i)) throw new Error("shell-code: a shell text holds a file twice: " + names.join(", "));
  return out;
}

function shellMain(text) {
  return shellFiles(text)[0][1];
}

function marksTwice(files) {
  const where = new Map();
  for (const [name, text] of files) {
    MARK.lastIndex = 0;
    for (let m; (m = MARK.exec(text));) {
      if (!where.has(m[1])) where.set(m[1], []);
      if (where.get(m[1]).indexOf(name) < 0) where.get(m[1]).push(name);
    }
  }
  return [...where].filter(([, names]) => names.length > 1);
}

function shellText(dir) {
  const d = shellDir(dir);
  const main = fs.readFileSync(path.join(d, HEAD), "utf8");
  const read = diskPart(d);
  const files = [[HEAD, main]].concat(reach(main, read).map((name) => [name, read(name)]));
  const twice = marksTwice(files);
  if (twice.length) {
    throw new Error("shell-code: " + twice.map(([tag, names]) => "plant:" + tag + " is in " + names.join(", ")).join("; ")
      + ": one file of the shell's code must hold each mark");
  }
  return shellJoin(files);
}

function shellJoin(files) {
  if (files.length === 1) return files[0][1];
  return files[0][1] + files.slice(1).map(([name, text]) => "\n" + LINE + name + "\n" + text).join("") + "\n" + END + "\n";
}

function same(a, b) {
  return process.platform === "win32" ? a.toLowerCase() === b.toLowerCase() : a === b;
}

function shellRequire(req, dir, text, opts) {
  const base = path.resolve(dir);
  const files = text == null ? null : shellFiles(text);
  const given = new Map(files ? files.slice(1) : []);
  const read = (name) => (given.has(name) ? given.get(name) : diskPart(base)(name));
  let served = null;
  const isPart = (name) => {
    if (given.size) return given.has(name);
    if (!served) served = reach(files ? files[0][1] : read(HEAD), read);
    return served.indexOf(name) >= 0;
  };
  const con = opts && opts.console ? opts.console : console;
  const native = new Set((opts && opts.native) || []);
  const cache = new Map();
  const wrapped = (n) => {
    const abs = typeof n === "string" && path.isAbsolute(n) ? path.resolve(n) : null;
    const name = abs && same(path.dirname(abs), base) ? path.basename(abs) : null;
    if (!name || name === HEAD || native.has(name) || !isPart(name)) return req(n);
    if (cache.has(name)) return cache.get(name).exports;
    const mod = { exports: {} };
    cache.set(name, mod);
    new Function("require", "module", "exports", "__dirname", "__filename", "console", read(name))(wrapped, mod, mod.exports, base, abs, con);
    return mod.exports;
  };
  return wrapped;
}

function shellWrite(dir, text) {
  const d = shellDir(dir, true);
  const out = [];
  for (const [name, body] of shellFiles(text)) {
    const file = path.join(d, name);
    let now = null;
    try { now = fs.readFileSync(file, "utf8"); } catch (e) { now = null; }
    if (now === body) continue;
    fs.writeFileSync(file, body);
    out.push(name);
  }
  return out;
}

function holderOf(text, has, what) {
  const files = shellFiles(text);
  const test = typeof has === "function" ? has : (t) => t.indexOf(has) >= 0;
  if (test(files[0][1])) return HEAD;
  const holders = files.slice(1).filter(([, t]) => test(t)).map(([n]) => n);
  if (holders.length !== 1) {
    const label = what || (typeof has === "string" ? JSON.stringify(has.slice(0, 80)) : "the text");
    throw new Error(label + " is not in " + HEAD + ", and is in " + (holders.length ? holders.join(", ") : "none")
      + " of the parts it requires, not one");
  }
  return holders[0];
}

function fileOf(text, has, what) {
  const name = holderOf(text, has, what);
  return shellFiles(text).find(([n]) => n === name)[1];
}

function declOf(text, name) {
  const n = String(name).replace(/[$]/g, "\\$");
  const re = new RegExp("(?:^|[^\\w$.])(?:(?:async\\s+)?function\\s*\\*?\\s*" + n + "\\s*\\(|(?:const|let|var|class)\\s+" + n + "(?![\\w$]))");
  return holderOf(text, (t) => re.test(t), "the declaration of " + name);
}

function markHolder(text, mark) {
  const tag = String(mark).replace(/^plant:/, "");
  const re = new RegExp("plant:" + tag.replace(/-/g, "\\-") + "(?![A-Za-z0-9_-])");
  const holders = shellFiles(text).filter(([, t]) => re.test(t)).map(([n]) => n);
  if (holders.length !== 1) {
    throw new Error("plant:" + tag + " is in " + (holders.length ? holders.join(", ") : "none")
      + " of " + HEAD + " and the parts it requires, not one");
  }
  return holders[0];
}

const BANNER = "\n/* ---- ";
const OWN_END = /\n(?:return\b|module\.exports\b)/g;

/* Where the section at head lies: { name, from, to } in shellFiles(text)'s file of that name. */
function sectionAt(files, head, stops) {
  const holders = files.filter(([, t]) => t.indexOf(head) >= 0).map(([n]) => n);
  if (holders.length !== 1) {
    throw new Error("the section " + JSON.stringify(head.slice(0, 80)) + " is in " + (holders.length ? holders.join(", ") : "none")
      + " of " + HEAD + " and the parts it requires, not one");
  }
  for (const s of stops || []) {
    if (!files.some(([, t]) => t.indexOf(s) >= 0)) throw new Error("the stop " + JSON.stringify(s.slice(0, 80)) + " is in no file of the shell's code");
  }
  const name = holders[0];
  const t = files.find(([n]) => n === name)[1];
  const from = t.indexOf(head);
  if (t.indexOf(head, from + 1) >= 0) throw new Error("the section " + JSON.stringify(head.slice(0, 80)) + " is in " + name + " more than once");
  let to = t.length;
  const near = (i) => { if (i > from && i < to) to = i; };
  near(t.indexOf(BANNER, from + 1));
  for (const s of stops || []) near(t.indexOf(s, from + 1));
  OWN_END.lastIndex = from + 1;
  const own = OWN_END.exec(t);
  if (own) near(own.index);
  return { name, from, to };
}

function sectionOf(text, head, stops) {
  const files = shellFiles(text);
  const at = sectionAt(files, head, stops);
  return files.find(([n]) => n === at.name)[1].slice(at.from, at.to);
}

/* A list's bare names dropped, every other item kept as written. */
function bareOut(list) {
  return list.split(",").map((item) => (/^\s*[A-Za-z_$][\w$]*\s*$/.test(item) ? "" : item)).join(",");
}

function withoutSections(text, heads, stops) {
  const files = shellFiles(text);
  const cuts = heads.map((h) => sectionAt(files, h, stops));
  const holders = [...new Set(cuts.map((c) => c.name))].filter((n) => n !== HEAD);
  const out = files.map(([name, body]) => {
    let t = body;
    for (const c of cuts.filter((x) => x.name === name).sort((a, b) => b.from - a.from)) t = t.slice(0, c.from) + t.slice(c.to);
    if (holders.indexOf(name) >= 0) {
      t = t.replace(/^(module\.exports\s*=\s*(?:async\s+)?function)\s*[\w$]*\s*\(/m, "$1 (");
      t = t.replace(/^(module\.exports\s*=\s*(?:async\s+)?function \(\s*\{)([^}]*)\}/m, (m, a, list) => a + bareOut(list) + "}");
      /* Only the part's own export list, the last column-0 return or module.exports in it: an earlier one keeps its names. */
      const lists = [...t.matchAll(/^((?:return|module\.exports\s*=)\s*\{)([^}]*)\}/gm)], last = lists[lists.length - 1];
      if (last) t = t.slice(0, last.index) + last[1] + bareOut(last[2]) + "}" + t.slice(last.index + last[0].length);
    }
    for (const part of holders) {
      const lit = part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const req = new RegExp("^((?:const|let|var)\\s*\\{)([^}]*)(\\}\\s*=\\s*require\\(\\s*path\\.join\\(\\s*__dirname\\s*,\\s*[\"']" + lit
        + "[\"']\\s*\\)\\s*\\))(?:(\\s*\\(\\s*\\{)([^}]*)\\})?", "gm");
      t = t.replace(req, (m, a, names, b, c, args) => a + bareOut(names) + "} = " + (c === undefined ? "" : c + bareOut(args) + "}"));
    }
    return [name, t];
  });
  return out.map(([, t]) => t).join("\n");
}

module.exports.HEAD = HEAD;
module.exports.shellParts = shellParts;
module.exports.shellText = shellText;
module.exports.shellFiles = shellFiles;
module.exports.shellJoin = shellJoin;
module.exports.shellMain = shellMain;
module.exports.shellRequire = shellRequire;
module.exports.shellWrite = shellWrite;
module.exports.holderOf = holderOf;
module.exports.fileOf = fileOf;
module.exports.declOf = declOf;
module.exports.markHolder = markHolder;
module.exports.sectionOf = sectionOf;
module.exports.withoutSections = withoutSections;
