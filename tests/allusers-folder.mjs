/* AN ALL-USERS INSTALL INTO A FOLDER ORDINARY USERS CAN CHANGE IS NEVER UNSEEN: shell/installer/allusers-folder.nsh,
 * inserted before electron-builder's folder page by tools/patch-nsis.cjs (fix 5b).
 *
 *   node tests/allusers-folder.mjs        no fixtures, no makensis, nothing run; exit code is the number of failed checks
 *
 * THE READING, modelled with the constants the installer's text holds, over folders' owners and DACLs recorded on a Windows
 * whose groups are named in Polish, as SDDL (the text form of the binary descriptor the installer reads through
 * GetNamedSecurityInfoW and GetAce) and as icacls prints them, the owner beside. The account's name and SID and the paths are
 * replaced; the mandatory label line icacls adds is left out.
 *   af1 the SID reading decides each recorded case: a folder only the trusted accounts can change, made and not yet made, with
 *       CREATOR OWNER on an inherit-only entry; a folder granting Modify to a named account, explicit and inherited; a folder a
 *       named account owns; CREATOR OWNER on the folder itself; each change right alone granted to a named account, and read and
 *       run alone; the person's own folder; a writable parent, by Users and by a named account; a parent that lets them delete
 *       the folder; files they can change; Program Files, local and over a share; ProgramData; a drive's root; a share they can
 *       write; a per-user install; Domain Users of the machine's domain and of another, a share only Domain Admins and
 *       Enterprise Admins can change, and one a named domain group can change, on stand-in listings of a domain-joined machine
 *       (no real domain SID); a folder that cannot be read, alone and under a parent that lets them delete it; a path with
 *       nothing readable above it
 *   af2 a reading by account name decides every case as af1 over the English names, and asks for each case af1 lets through
 *       over the Polish ones: the control that af1 is red on a name-matching version
 *   af3 the mask, inherit-only flag, entry types and trusted SIDs the model reads out of allusers-folder.nsh are the rights the
 *       brief names, the flag, the allowed types, Administrators, SYSTEM and TrustedInstaller, CREATOR OWNER on an inherit-only
 *       entry alone, and Domain Admins and Enterprise Admins matched by their shape (authority 5, five subauthorities, the first
 *       21, the last 512 or 519) since their SIDs are a domain's own; the owner is read and judged with the entries, and what
 *       was found is kept, SID and right, for the log
 * THE INSTALLER'S TEXT, read and never compiled (tests/nsis-compile.mjs compiles it):
 *   af4 the patched template compiles the check and makes etiudaFolderLeave the folder page's leave function, in the
 *       installer pass alone, and nothing else calls it or the reading
 *   af5 the page's check runs only for an all-users install and outside Program Files (the reading, etiudaFolderJudge); it never
 *       refuses and writes nothing: one box, Yes and No, silent default Yes, No staying on the page, asked where they can change
 *       it or where it cannot be told; its two sentences are the copywriter's in both languages
 *   af6 README.md's Installing silently and shell/policy/readme.txt carry the administrator's line
 *   af7 lifting the all-users condition, the silent default, the No, the Program Files skip, the patch row, the mask, the
 *       Domain Admins RID, the owner's reading, CREATOR OWNER's inherit-only condition or the unreadable folder's box, adding a
 *       trusted SID, or adding a Quit, turns its leg red
 *   af8 a silent all-users run, which shows no page, reads the folder it was given with the same judge in etiudaStageBegin and,
 *       where the page would ask, ends 27 before anything beside the folder is moved or made, its log line naming what was
 *       found; the build refuses to compile without the judge, and README.md lists the code
 *   af9 an all-users install gives the folder it makes (the stage the swap renames to the install folder), and a parent it had
 *       to make, to Administrators, so an account whose token is not split, which owns what it makes, does not leave the next
 *       silent update a folder the judge refuses; a folder that was there keeps its owner. .onInit's SetOutPath $INSTDIR makes
 *       both before any hook, so the parent is this run's by its creation time against the process's start
 *   af10 the computer's own administrators are trusted as owner or entry: the direct members of Administrators, a domain group
 *       among them, and the installer's own account where its token holds Administrators enabled; where the members cannot be
 *       read, that account and the local Administrator (RID 500) alone, noted for the log. A standard account stays refused,
 *       owner or entry, inherited or not
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const nodeRequire = createRequire(path.join(ROOT, "package.json"));
let failed = 0, asserted = 0;
function check(ok, line, detail) {
  asserted++;
  if (ok) console.log("  ok   " + line);
  else { failed++; console.log("  FAIL " + line + (detail ? "\n       " + detail : "")); }
}
const read = rel => { try { return fs.readFileSync(path.join(ROOT, rel), "utf8"); } catch (e) { return ""; } };

/* ---- the model, which reads its mask, flag, entry types and SIDs out of the installer's text ---- */
const NSH = read("shell/installer/allusers-folder.nsh");
const macroOf = (text, name) => {
  const m = new RegExp("^!macro " + name + "\\r?\\n([\\s\\S]*?)^!macroend", "m").exec(text);
  return m ? m[1] : "";
};
const functionOf = (text, name) => {
  const m = new RegExp("^[ \\t]*Function " + name.replace(/\./g, "\\.") + "\\r?\\n([\\s\\S]*?)^[ \\t]*FunctionEnd", "m").exec(text);
  return m ? m[1] : "";
};
/* etiudaFolderAdminsRead, read once a judgement: the SIDs trusted as this computer's administrators, "|SID|SID|", and what trusts them. */
function adminsFrom(macro, trust) {
  const read = functionOf(macro, "etiudaFolderAdminsRead");
  const add = v => new RegExp("StrCpy \\$etiudaFolderAdmins \"\\$etiudaFolderAdmins" + v + "\\|\"").test(read);
  return {
    /* Each SID in the list is trusted, as owner or entry. */
    listed: /\$\{If\} \$3 == "0"\r?\n\s*\$\{StrContains\} \$4 "\|\$2\|" \$etiudaFolderAdmins\r?\n\s*\$\{If\} \$4 != ""\r?\n\s*StrCpy \$3 "1"\r?\n/.test(trust)
      && /^\s*Call etiudaFolderAdminsRead\r?\n/m.test(functionOf(macro, "etiudaFolderJudge")),
    /* The direct members of the group named by S-1-5-32-544, by their SIDs. */
    members: /LookupAccountSidW\(p 0, p r0, w \.r6, /.test(read) && /NetLocalGroupGetMembers\(p 0, w r6, i 0, \*p \.r3, i -1, \*i \.r4, \*i \.r5, p 0\) i \.r2'/.test(read)
      && add("\\$9"),
    /* This process's own account, read from its token, and whether only where that token holds Administrators enabled. */
    self: /GetTokenInformation\(p r3, i 1, p r4, i 512, \*i \.r5\) i \.r1'/.test(read) && add("\\$5"),
    selfOnlyAdmin: /CheckTokenMembership\(p 0, p r0, \*i \.r2\) i \.r1'\r?\n\s*\$\{If\} \$1 <> 0\r?\n\s*\$\{AndIf\} \$2 <> 0\r?\n/.test(read),
    /* Where the members cannot be read: the local Administrator account, RID 500 of this computer's own domain. */
    fallback500: /LookupAccountNameW\(p 0, w r6, p r4, \*i 256, w \.r7, \*i \$\{NSIS_MAX_STRLEN\}, \*i \.r8\) i \.r1'/.test(read) && add("\\$5-500"),
    noted: /StrCpy \$etiudaFolderNote "; [^"]*"/.test(read),
  };
}
function readFrom(text) {
  const def = name => { const m = new RegExp("^!define " + name + " (0x[0-9A-Fa-f]+|\\d+)\\s*$", "m").exec(text); return m ? Number(m[1]) : NaN; };
  const macro = macroOf(text, "etiudaFolderCheck");
  const open = functionOf(macro, "etiudaFolderOpen"), trust = functionOf(macro, "etiudaFolderTrusted");
  const types = /\$\{If\} \$6 = (\d+)\r?\n\s*\$\{OrIf\} \$6 = (\d+)\r?\n/.exec(open);
  /* The trusted SIDs: one ${If} and its ${OrIf}s, each SID compared as text, admitting it outright. */
  const list = /\$\{If\} \$2 == "(S-[^"]+)"((?:\r?\n\s*\$\{OrIf\} \$2 == "S-[^"]+")*)\r?\n\s*StrCpy \$3 "1"\r?\n/.exec(trust);
  const inheritOnlySid = (/\$\{If\} \$2 == "(S-[^"]+)"\r?\n\s*\$\{AndIf\} \$1 <> 0\r?\n\s*StrCpy \$3 "1"\r?\n/.exec(trust) || [])[1] || "";
  /* Domain Admins and Enterprise Admins by shape: five subauthorities, authority 0,0,0,0,0,5, the first subauthority 21, the last the RID. */
  const shape = [/GetSidSubAuthorityCount\(p r0\) p \.r4'\r?\n\s*System::Call '\*\$4\(&i1 \.r4\)'\r?\n\s*\$\{If\} \$4 = 5\r?\n/,
    /GetSidIdentifierAuthority\(p r0\) p \.r4'\r?\n\s*System::Call '\*\$4\(&i4 \.r4, &i1 \.r5, &i1 \.r6\)'/,
    /GetSidSubAuthority\(p r0, i 0\) p \.r1'\r?\n\s*System::Call '\*\$1\(i \.r1\)'\r?\n\s*\$\{If\} \$4 = 0\r?\n\s*\$\{AndIf\} \$5 = 0\r?\n\s*\$\{AndIf\} \$6 = 5\r?\n\s*\$\{AndIf\} \$1 = 21\r?\n/,
    /GetSidSubAuthority\(p r0, i 4\) p \.r1'\r?\n\s*System::Call '\*\$1\(i \.r1\)'\r?\n\s*\$\{If\} \$1 = \$\{ETIUDA_DOMAIN_ADMINS_RID\}\r?\n\s*\$\{OrIf\} \$1 = \$\{ETIUDA_ENTERPRISE_ADMINS_RID\}\r?\n\s*StrCpy \$3 "1"\r?\n/]
    .every(r => r.test(trust));
  return { mask: def("ETIUDA_CHANGE_MASK"), inheritOnly: def("ETIUDA_INHERIT_ONLY"), open, trust, shape,
    domainRids: shape ? [def("ETIUDA_DOMAIN_ADMINS_RID"), def("ETIUDA_ENTERPRISE_ADMINS_RID")] : [],
    /* The owner, read with the DACL and judged as an entry that is not inherit-only would be. */
    owner: /GetNamedSecurityInfoW\(w R0, i 1, i 5, \*p \.r9, p 0, \*p \.r0, p 0, \*p \.r1\)/.test(open)
      && /\bPush \$9\r?\n\s*Push 0\r?\n\s*Call etiudaFolderTrusted\r?\n\s*Pop \$2\r?\n\s*\$\{If\} \$2 != "1"\r?\n\s*StrCpy \$R2 "1"\r?\n/.test(open),
    /* Each entry that applies and holds a right in the mask, judged with its own inherit-only flag, the first refused named. */
    entry: /\bIntPtrOp \$5 \$5 \+ 8\r?\n\s*Push \$5\r?\n\s*Push \$7\r?\n\s*Call etiudaFolderTrusted\r?\n\s*Pop \$2\r?\n\s*\$\{If\} \$2 != "1"\r?\n\s*IntFmt \$8 "0x%08X" \$8\r?\n\s*StrCpy \$etiudaFolderWho "\$R0: \$2 \$8"\r?\n\s*StrCpy \$R2 "1"\r?\n/.test(open),
    unread: /StrCpy \$R2 "\?"\r?\n\s*System::Call 'advapi32::GetNamedSecurityInfoW/.test(open) ? "?" : "1",
    /* WAS: read from etiudaFolderLeave. NOW: the reading is etiudaFolderJudge, which the page and a silent run share. */
    noneAbove: /\$\{If\} \$1 == ""\r?\n\s*StrCpy \$2 "\?"/.test(functionOf(macro, "etiudaFolderJudge")) ? "?" : "1",
    types: types ? [Number(types[1]), Number(types[2])] : [],
    sids: list ? [list[1]].concat([...list[2].matchAll(/"(S-[^"]+)"/g)].map(m => m[1])) : [], inheritOnlySid, admins: adminsFrom(macro, trust) };
}
const FROM = readFrom(NSH);
/* What the brief names: the accounts trusted to change what runs, and the rights that let an account change it. */
const TI = "S-1-5-80-956008885-3418522649-1831038044-1853292631-2271478464";
const TRUSTED = ["S-1-5-32-544", "S-1-5-18", TI], CREATOR_OWNER = "S-1-3-0", DOMAIN_ADMIN_RIDS = [512, 519];
const RIGHTS = { addFile: 0x2, addFolder: 0x4, deleteChild: 0x40, delete: 0x10000, writeDac: 0x40000, writeOwner: 0x80000,
  genericAll: 0x10000000, genericWrite: 0x40000000 };
const CHANGE_MASK = Object.values(RIGHTS).reduce((a, b) => a | b, 0);

/* SDDL as ConvertSecurityDescriptorToStringSecurityDescriptor writes it. Its letters are the directory-service names:
   DC is 0x2, a file's add-file, and DT is 0x40, delete-child; icacls prints those two as WD and DC. */
const SDDL_RIGHTS = { GA: 0x10000000, GR: 0x80000000, GW: 0x40000000, GX: 0x20000000, RC: 0x20000, SD: 0x10000, WD: 0x40000,
  WO: 0x80000, CC: 0x1, DC: 0x2, LC: 0x4, SW: 0x8, RP: 0x10, WP: 0x20, DT: 0x40, LO: 0x80, CR: 0x100, FA: 0x1f01ff };
const SDDL_FLAGS = { OI: 0x1, CI: 0x2, NP: 0x4, IO: 0x8, ID: 0x10, SA: 0x40, FA: 0x80 };
const SDDL_TYPES = { A: 0, D: 1, XA: 9, XD: 10 };
/* A stand-in domain, no real one: SDDL written on a machine of that domain names its groups DU and DA, and Enterprise Admins, of
   the forest's root, by its SID. */
const DOMAIN = "S-1-5-21-1000000001-1000000002-1000000003", OTHER_DOMAIN = "S-1-5-21-2000000001-2000000002-2000000003";
const SDDL_SIDS = { BU: "S-1-5-32-545", AU: "S-1-5-11", WD: "S-1-1-0", IU: "S-1-5-4", BA: "S-1-5-32-544", SY: "S-1-5-18",
  CO: "S-1-3-0", AC: "S-1-15-2-1", SU: "S-1-5-6", DU: DOMAIN + "-513", DA: DOMAIN + "-512" };
const sidOf = (sid, where) => {
  const id = /^S-/.test(sid) ? sid : SDDL_SIDS[sid];
  if (!id) throw new Error("unknown SID abbreviation " + sid + " in " + where);
  return id;
};
function parseSddl(sddl) {
  const owner = /^O:(S-[0-9-]+|[A-Z]{2})/.exec(sddl), dacl = /D:[A-Z]*((?:\([^)]*\))*)/.exec(sddl);
  if (!owner) throw new Error("no owner in " + sddl);
  if (!dacl) throw new Error("no DACL in " + sddl);
  return { owner: sidOf(owner[1], sddl), entries: [...dacl[1].matchAll(/\(([^)]*)\)/g)].map(m => {
    const [type, flags, rights, , , sid] = m[1].split(";");
    const letters = (s, table) => (s.match(/../g) || []).reduce((a, k) => {
      if (!(k in table)) throw new Error("unknown SDDL letter " + k + " in " + m[1]);
      return a | table[k];
    }, 0);
    if (!(type in SDDL_TYPES)) throw new Error("unknown entry type " + type);
    return { type: SDDL_TYPES[type], flags: letters(flags, SDDL_FLAGS),
      mask: /^0x/i.test(rights) ? parseInt(rights, 16) : letters(rights, SDDL_RIGHTS), sid: sidOf(sid, m[1]) };
  }) };
}
/* etiudaFolderTrusted: a SID trusted to change what runs, CREATOR OWNER only on an inherit-only entry. */
const domainAdmin = sid => { const m = /^S-1-5-21-\d+-\d+-\d+-(\d+)$/.exec(sid); return !!m && FROM.domainRids.indexOf(Number(m[1])) > -1; };
/* The computer the judge runs on: its own domain, the account the installer runs as and whether its token holds Administrators
   enabled, and the direct members of Administrators (null where they cannot be read). ME is a standard account of it. */
const LOCAL = "S-1-5-21-1111111111-2222222222-3333333333";
const ME = LOCAL + "-1001", ADMIN_ME = LOCAL + "-1002", OTHER_ADMIN = LOCAL + "-1004", ADMINS_GROUP = "S-1-5-21-1000000001-1000000002-1000000003-1105";
const CTX = { machine: LOCAL, self: ADMIN_ME, selfAdmin: true, members: [LOCAL + "-500", ADMIN_ME, OTHER_ADMIN, ADMINS_GROUP] };
function adminsOf(ctx, from) {
  const a = from.admins, out = [];
  if (a.self && (ctx.selfAdmin || !a.selfOnlyAdmin)) out.push(ctx.self);
  if (ctx.members && a.members) out.push(...ctx.members);
  if (!ctx.members && a.fallback500) out.push(ctx.machine + "-500");
  return a.listed ? out : [];
}
const trustedSid = (sid, inheritOnly, ctx, from) => (from || FROM).sids.indexOf(sid) > -1 || domainAdmin(sid)
  || (inheritOnly && !!(from || FROM).inheritOnlySid && sid === (from || FROM).inheritOnlySid)
  || adminsOf(ctx || CTX, from || FROM).indexOf(sid) > -1;
/* etiudaFolderOpen: "1" where the owner is not trusted, or an allowed entry that applies holds a right in the mask for a SID that is not. */
function openBySid(sddl, mode, ctx, from) {
  const sd = parseSddl(sddl), f = from || FROM;
  if (f.owner && !trustedSid(sd.owner, false, ctx, f)) return "1";
  return sd.entries.some(a => f.types.indexOf(a.type) > -1 && (mode === "any" || !(a.flags & f.inheritOnly))
    && (a.mask & f.mask) && !trustedSid(a.sid, !!(a.flags & f.inheritOnly), ctx, f)) ? "1" : "0";
}
/* The same decision made from icacls's printed lines and the owner by the accounts' English names. */
const NAMES = ["BUILTIN\\Administrators", "NT AUTHORITY\\SYSTEM", "NT SERVICE\\TrustedInstaller"];
const namedTrusted = (name, inheritOnly) => NAMES.indexOf(name) > -1 || /\\(Domain|Enterprise) Admins$/.test(name)
  || (inheritOnly && name === "CREATOR OWNER");
const NAMED_CHANGE = ["F", "M", "W", "D", "DE", "WDAC", "WO", "GA", "GW", "WD", "AD", "DC"];
function openByName(owner, lines, mode) {
  if (!namedTrusted(owner, false)) return "1";
  return lines.some(l => {
    const m = /^(.+?):((?:\([^)]*\))+)$/.exec(l.trim());
    if (!m) throw new Error("not an icacls line: " + l);
    const groups = [...m[2].matchAll(/\(([^)]*)\)/g)].map(g => g[1]), io = groups.indexOf("IO") > -1;
    if (mode !== "any" && io) return false;
    return groups.some(g => g.split(",").some(r => NAMED_CHANGE.indexOf(r) > -1)) && !namedTrusted(m[1], io);
  }) ? "1" : "0";
}

/* etiudaFolderLeave over a tree of recorded folders: "skip", "go", "ask" (they can change it) or "unread" (it cannot be told). */
const PF64 = "C:\\Program Files", PF32 = "C:\\Program Files (x86)", APP = "Etiuda";
const parentOf = p => { const t = p.replace(/\\+$/, ""), i = t.lastIndexOf("\\"); return i < 0 ? "" : t.slice(0, i); };
const asRoot = p => (p.length === 2 && p[1] === ":" ? p + "\\" : p);
function leave(c, reader) {
  if (c.mode !== "all") return "skip";
  let dir = c.instdir.replace(/\\$/, "");
  if (c.instdir.toLowerCase().indexOf(APP.toLowerCase()) < 0) dir += "\\" + APP;
  for (const pf of [PF64, PF32]) {
    if (dir.slice(0, pf.length).toLowerCase() === pf.toLowerCase() && dir[pf.length] === "\\") return "skip";
  }
  const key = p => Object.keys(c.tree).find(k => k.toLowerCase() === asRoot(p).toLowerCase());
  const at = p => { const k = key(p); return k ? reader(c.tree[k]) : null; };
  let level = dir, here = true, steps = 0;
  while (!key(level)) {
    const up = parentOf(level);
    if (!up || up === level || ++steps > 64) { level = ""; break; }
    level = up; here = false;
  }
  let open;
  if (!level) open = FROM.noneAbove;
  else {
    open = at(level)("any");
    if (open !== "1" && here) {
      const up = parentOf(dir), above = up && key(up) ? at(up)("self") : "?";
      if (above !== "0") open = above;
    }
  }
  return open === "1" ? "ask" : open === "?" ? "unread" : "go";
}

/* ---- the recordings ---- */
const PL = { SY: "ZARZĄDZANIE NT\\SYSTEM", BA: "BUILTIN\\Administratorzy", BU: "BUILTIN\\Użytkownicy", CO: "TWÓRCA-WŁAŚCICIEL",
  TI: "NT SERVICE\\TrustedInstaller", ME: "DESK\\person" };
/* A folder only the trusted accounts can change, as icacls lists it, with (I) where its entries are inherited. */
const TRUSTED_PL = inh => [PL.CO + ":" + inh + "(OI)(CI)(IO)(F)", PL.SY + ":" + inh + "(OI)(CI)(F)", PL.BA + ":" + inh + "(OI)(CI)(F)",
  PL.BU + ":" + inh + "(OI)(CI)(RX)"];
const SEALED_PL = [PL.SY + ":(OI)(CI)(F)", PL.BA + ":(OI)(CI)(F)", PL.BU + ":(OI)(CI)(RX)"];
const R = {
  adminOnly: { sddl: "O:BAD:PAI(A;OICIIO;GA;;;CO)(A;OICI;FA;;;SY)(A;OICI;FA;;;BA)(A;OICI;0x1200a9;;;BU)", own: PL.BA, pl: TRUSTED_PL("") },
  adminOnlyChild: { sddl: "O:BAD:AI(A;OICIIOID;GA;;;CO)(A;OICIID;FA;;;SY)(A;OICIID;FA;;;BA)(A;OICIID;0x1200a9;;;BU)", own: PL.BA,
    pl: TRUSTED_PL("(I)") },
  sealedAdmin: { sddl: "O:BAD:PAI(A;OICI;FA;;;SY)(A;OICI;FA;;;BA)(A;OICI;0x1200a9;;;BU)", own: PL.BA, pl: SEALED_PL },
  named: { sddl: `O:BAD:PAI(A;OICI;FA;;;SY)(A;OICI;FA;;;BA)(A;OICI;0x1200a9;;;BU)(A;OICI;0x1301bf;;;${ME})`, own: PL.BA,
    pl: [PL.ME + ":(OI)(CI)(M)"].concat(SEALED_PL) },
  namedChild: { sddl: `O:BAD:AI(A;OICIID;FA;;;SY)(A;OICIID;FA;;;BA)(A;OICIID;0x1200a9;;;BU)(A;OICIID;0x1301bf;;;${ME})`, own: PL.BA,
    pl: [PL.ME + ":(I)(OI)(CI)(M)", PL.SY + ":(I)(OI)(CI)(F)", PL.BA + ":(I)(OI)(CI)(F)", PL.BU + ":(I)(OI)(CI)(RX)"] },
  ownedByPerson: { sddl: `O:${ME}D:PAI(A;OICI;FA;;;SY)(A;OICI;FA;;;BA)(A;OICI;0x1200a9;;;BU)`, own: PL.ME, pl: SEALED_PL },
  creatorOnSelf: { sddl: "O:BAD:PAI(A;OICI;FA;;;CO)(A;OICI;FA;;;SY)(A;OICI;FA;;;BA)(A;OICI;0x1200a9;;;BU)", own: PL.BA,
    pl: [PL.CO + ":(OI)(CI)(F)"].concat(SEALED_PL) },
  readRun: { sddl: `O:BAD:PAI(A;OICI;FA;;;SY)(A;OICI;FA;;;BA)(A;OICI;0x1200a9;;;${ME})`, own: PL.BA,
    pl: [PL.SY + ":(OI)(CI)(F)", PL.BA + ":(OI)(CI)(F)", PL.ME + ":(OI)(CI)(RX)"] },
  personal: { sddl: `O:${ME}D:AI(A;OICIID;FA;;;SY)(A;OICIID;FA;;;BA)(A;OICIID;FA;;;${ME})`, own: PL.ME,
    pl: [PL.SY + ":(I)(OI)(CI)(F)", PL.BA + ":(I)(OI)(CI)(F)", PL.ME + ":(I)(OI)(CI)(F)"] },
  open: { sddl: "O:BAD:AI(A;OICI;0x1301bf;;;BU)(A;OICIID;FA;;;SY)(A;OICIID;FA;;;BA)", own: PL.BA,
    pl: [PL.BU + ":(OI)(CI)(M)", PL.SY + ":(I)(OI)(CI)(F)", PL.BA + ":(I)(OI)(CI)(F)"] },
  deleteChild: { sddl: "O:BAD:PAI(A;;DT;;;AU)(A;OICI;FA;;;SY)(A;OICI;FA;;;BA)(A;OICI;0x1200a9;;;BU)", own: PL.BA,
    pl: ["ZARZĄDZANIE NT\\Użytkownicy uwierzytelnieni:(DC)"].concat(SEALED_PL) },
  filesOpen: { sddl: "O:BAD:PAI(A;OIIO;0x1301bf;;;WD)(A;OICI;FA;;;SY)(A;OICI;FA;;;BA)(A;;0x1200a9;;;BU)", own: PL.BA,
    pl: [PL.BU + ":(RX)", "Wszyscy:(OI)(IO)(M)", PL.BA + ":(OI)(CI)(F)", PL.SY + ":(OI)(CI)(F)"] },
  programFiles: { sddl: `O:${TI}D:PAI(A;OICIIO;GA;;;CO)(A;OICIIO;GA;;;SY)(A;;0x1301bf;;;SY)(A;OICIIO;GA;;;BA)(A;;0x1301bf;;;BA)`
      + `(A;OICIIO;GXGR;;;BU)(A;;0x1200a9;;;BU)(A;CIIO;GA;;;${TI})(A;;FA;;;${TI})(A;;0x1200a9;;;AC)(A;OICIIO;GXGR;;;AC)`
      + "(A;;0x1200a9;;;S-1-15-2-2)(A;OICIIO;GXGR;;;S-1-15-2-2)", own: PL.TI,
    pl: [PL.TI + ":(F)", PL.TI + ":(CI)(IO)(F)", PL.SY + ":(M)", PL.SY + ":(OI)(CI)(IO)(F)", PL.BA + ":(M)", PL.BA + ":(OI)(CI)(IO)(F)",
      PL.BU + ":(RX)", PL.BU + ":(OI)(CI)(IO)(GR,GE)", PL.CO + ":(OI)(CI)(IO)(F)",
      "ZARZĄDZANIE PAKIETEM APLIKACJI\\WSZYSTKIE PAKIETY APLIKACJI:(RX)",
      "ZARZĄDZANIE PAKIETEM APLIKACJI\\WSZYSTKIE PAKIETY APLIKACJI:(OI)(CI)(IO)(GR,GE)",
      "ZARZĄDZANIE PAKIETEM APLIKACJI\\WSZYSTKIE PAKIETY APLIKACJI Z OGRANICZENIAMI:(RX)",
      "ZARZĄDZANIE PAKIETEM APLIKACJI\\WSZYSTKIE PAKIETY APLIKACJI Z OGRANICZENIAMI:(OI)(CI)(IO)(GR,GE)"] },
  programData: { sddl: "O:SYD:PAI(A;OICIIO;GA;;;CO)(A;OICI;FA;;;SY)(A;OICI;FA;;;BA)(A;OICI;0x1200a9;;;BU)(A;CI;DCLCRPCR;;;BU)", own: PL.SY,
    pl: [PL.SY + ":(OI)(CI)(F)", PL.BA + ":(OI)(CI)(F)", PL.CO + ":(OI)(CI)(IO)(F)", PL.BU + ":(OI)(CI)(RX)", PL.BU + ":(CI)(WD,AD,WEA,WA)"] },
  driveRoot: { sddl: "O:SYD:PAI(A;;LC;;;AU)(A;OICIIO;SDGXGWGR;;;AU)(A;OICI;FA;;;SY)(A;OICI;FA;;;BA)(A;OICI;0x1200a9;;;BU)"
      + "(A;;0x1000a1;;;S-1-15-3-65536-1888954469-739942743-1668119174-2468466756-4239452838-1296943325-355587736-700089176)", own: PL.SY,
    pl: [PL.BA + ":(OI)(CI)(F)", PL.SY + ":(OI)(CI)(F)", PL.BU + ":(OI)(CI)(RX)",
      "ZARZĄDZANIE NT\\Użytkownicy uwierzytelnieni:(OI)(CI)(IO)(M)", "ZARZĄDZANIE NT\\Użytkownicy uwierzytelnieni:(AD)",
      "S-1-15-3-65536-1888954469-739942743-1668119174-2468466756-4239452838-1296943325-355587736-700089176:(S,RD,X,RA)"] },
  public: { sddl: "O:SYD:PAI(A;OICIIO;FA;;;CO)(A;;0x1200af;;;S-1-5-3)(A;OICIIO;0x1301ff;;;S-1-5-3)(A;OICIIO;0x1301ff;;;IU)"
      + "(A;;0x1200af;;;IU)(A;OICIIO;0x1301ff;;;SU)(A;;0x1200af;;;SU)(A;OICI;FA;;;SY)(A;OICI;FA;;;BA)", own: PL.SY,
    pl: [PL.BA + ":(OI)(CI)(F)", PL.CO + ":(OI)(CI)(IO)(F)", PL.SY + ":(OI)(CI)(F)",
      "ZARZĄDZANIE NT\\INTERAKTYWNA:(OI)(CI)(IO)(M,DC)", "ZARZĄDZANIE NT\\INTERAKTYWNA:(RX,WD,AD)",
      "ZARZĄDZANIE NT\\USŁUGA:(OI)(CI)(IO)(M,DC)", "ZARZĄDZANIE NT\\USŁUGA:(RX,WD,AD)",
      "ZARZĄDZANIE NT\\WSADOWY:(OI)(CI)(IO)(M,DC)", "ZARZĄDZANIE NT\\WSADOWY:(RX,WD,AD)"] },
  /* Stand-ins for a domain-joined machine's shares, written as that machine's SDDL and icacls would write them. */
  domainShare: { sddl: "O:BAD:PAI(A;OICI;FA;;;SY)(A;OICI;FA;;;BA)(A;OICI;FA;;;DA)(A;OICI;0x1301bf;;;DU)", own: PL.BA,
    pl: [PL.SY + ":(OI)(CI)(F)", PL.BA + ":(OI)(CI)(F)", "EXAMPLE\\Administratorzy domeny:(OI)(CI)(F)",
      "EXAMPLE\\Użytkownicy domeny:(OI)(CI)(M)"] },
  otherDomain: { sddl: `O:BAD:PAI(A;OICI;FA;;;SY)(A;OICI;FA;;;BA)(A;OICI;0x1301bf;;;${OTHER_DOMAIN}-513)`, own: PL.BA,
    pl: [PL.SY + ":(OI)(CI)(F)", PL.BA + ":(OI)(CI)(F)", "OTHER\\Użytkownicy domeny:(OI)(CI)(M)"] },
  domainAdmins: { sddl: `O:DAD:PAI(A;OICI;FA;;;SY)(A;OICI;FA;;;BA)(A;OICI;FA;;;DA)(A;OICI;FA;;;${OTHER_DOMAIN}-519)(A;OICI;0x1200a9;;;DU)`,
    own: "EXAMPLE\\Administratorzy domeny",
    pl: [PL.SY + ":(OI)(CI)(F)", PL.BA + ":(OI)(CI)(F)", "EXAMPLE\\Administratorzy domeny:(OI)(CI)(F)",
      "OTHER\\Administratorzy przedsiębiorstwa:(OI)(CI)(F)", "EXAMPLE\\Użytkownicy domeny:(OI)(CI)(RX)"] },
  domainGroup: { sddl: `O:BAD:PAI(A;OICI;FA;;;SY)(A;OICI;FA;;;BA)(A;OICI;FA;;;DA)(A;OICI;0x1200a9;;;DU)(A;OICI;0x1301bf;;;${DOMAIN}-1104)`,
    own: PL.BA,
    pl: [PL.SY + ":(OI)(CI)(F)", PL.BA + ":(OI)(CI)(F)", "EXAMPLE\\Administratorzy domeny:(OI)(CI)(F)",
      "EXAMPLE\\Użytkownicy domeny:(OI)(CI)(RX)", "EXAMPLE\\Payroll:(OI)(CI)(M)"] },
  /* GetNamedSecurityInfoW refuses (access denied, a share that does not answer). */
  unread: { unreadable: true },
};
/* Each change right alone, granted to a named account on the folder itself, as icacls names it. */
const RIGHT_NAMES = { addFile: "WD", addFolder: "AD", deleteChild: "DC", delete: "DE", writeDac: "WDAC", writeOwner: "WO",
  genericAll: "GA", genericWrite: "GW" };
for (const [k, bit] of Object.entries(RIGHTS)) {
  R["alone-" + k] = { sddl: `O:BAD:PAI(A;OICI;FA;;;SY)(A;OICI;FA;;;BA)(A;;0x${bit.toString(16)};;;${ME})`, own: PL.BA,
    pl: [PL.SY + ":(OI)(CI)(F)", PL.BA + ":(OI)(CI)(F)", PL.ME + ":(" + RIGHT_NAMES[k] + ")"] };
}
/* The same folders as an English Windows names their accounts, the names swapped by the SID each stands for. */
const EN_NAMES = [
  ["ZARZĄDZANIE PAKIETEM APLIKACJI\\WSZYSTKIE PAKIETY APLIKACJI Z OGRANICZENIAMI",
    "APPLICATION PACKAGE AUTHORITY\\ALL RESTRICTED APPLICATION PACKAGES"],
  ["ZARZĄDZANIE PAKIETEM APLIKACJI\\WSZYSTKIE PAKIETY APLIKACJI", "APPLICATION PACKAGE AUTHORITY\\ALL APPLICATION PACKAGES"],
  ["ZARZĄDZANIE NT\\Użytkownicy uwierzytelnieni", "NT AUTHORITY\\Authenticated Users"],
  ["ZARZĄDZANIE NT\\INTERAKTYWNA", "NT AUTHORITY\\INTERACTIVE"], ["ZARZĄDZANIE NT\\USŁUGA", "NT AUTHORITY\\SERVICE"],
  ["ZARZĄDZANIE NT\\WSADOWY", "NT AUTHORITY\\BATCH"], ["ZARZĄDZANIE NT\\SYSTEM", "NT AUTHORITY\\SYSTEM"],
  ["BUILTIN\\Administratorzy", "BUILTIN\\Administrators"], ["BUILTIN\\Użytkownicy", "BUILTIN\\Users"],
  ["TWÓRCA-WŁAŚCICIEL", "CREATOR OWNER"], ["Wszyscy", "Everyone"],
  ["EXAMPLE\\Administratorzy domeny", "EXAMPLE\\Domain Admins"], ["EXAMPLE\\Użytkownicy domeny", "EXAMPLE\\Domain Users"],
  ["OTHER\\Administratorzy przedsiębiorstwa", "OTHER\\Enterprise Admins"], ["OTHER\\Użytkownicy domeny", "OTHER\\Domain Users"]];
const toEn = name => { const n = EN_NAMES.find(([pl]) => pl === name); return n ? n[1] : name; };
for (const r of Object.values(R).filter(r => !r.unreadable)) {
  r.en = r.pl.map(l => { const n = EN_NAMES.find(([pl]) => l.startsWith(pl + ":")); return n ? n[1] + l.slice(n[0].length) : l; });
  r.ownEn = toEn(r.own);
}

const APPS = { "D:\\Apps": R.adminOnly };
const CASES = [
  ["a folder only the trusted accounts can change", { mode: "all", instdir: "D:\\Apps\\Etiuda",
    tree: { ...APPS, "D:\\Apps\\Etiuda": R.adminOnlyChild } }, "go"],
  ["the same, Etiuda not yet made in it", { mode: "all", instdir: "D:\\Apps", tree: APPS }, "go"],
  ["a folder granting Modify to a named account", { mode: "all", instdir: "D:\\Apps\\Etiuda", tree: { ...APPS, "D:\\Apps\\Etiuda": R.named } }, "ask"],
  ["a folder inheriting a named account's Modify", { mode: "all", instdir: "D:\\Named\\Etiuda",
    tree: { "D:\\Named": R.named, "D:\\Named\\Etiuda": R.namedChild } }, "ask"],
  ["a folder a named account may change, Etiuda not yet made in it", { mode: "all", instdir: "D:\\Named", tree: { "D:\\Named": R.named } }, "ask"],
  ["a folder a named account owns", { mode: "all", instdir: "D:\\Apps\\Etiuda", tree: { ...APPS, "D:\\Apps\\Etiuda": R.ownedByPerson } }, "ask"],
  ["CREATOR OWNER on the folder itself", { mode: "all", instdir: "D:\\Apps\\Etiuda", tree: { ...APPS, "D:\\Apps\\Etiuda": R.creatorOnSelf } }, "ask"],
  ...Object.keys(RIGHTS).map(k => [k + " alone granted to a named account", { mode: "all", instdir: "D:\\Apps\\Etiuda",
    tree: { ...APPS, "D:\\Apps\\Etiuda": R["alone-" + k] } }, "ask"]),
  ["read and run alone granted to a named account", { mode: "all", instdir: "D:\\Apps\\Etiuda", tree: { ...APPS, "D:\\Apps\\Etiuda": R.readRun } }, "go"],
  ["the person's own folder", { mode: "all", instdir: "D:\\Tools\\Etiuda", tree: { "D:\\Tools": R.personal, "D:\\Tools\\Etiuda": R.personal } }, "ask"],
  ["a writable parent", { mode: "all", instdir: "D:\\Shared\\Etiuda", tree: { "D:\\Shared": R.open } }, "ask"],
  ["a folder whose parent grants a named account Modify", { mode: "all", instdir: "D:\\Kept\\Etiuda",
    tree: { "D:\\Kept": R.named, "D:\\Kept\\Etiuda": R.sealedAdmin } }, "ask"],
  ["a locked folder whose parent lets them delete it", { mode: "all", instdir: "D:\\Kept\\Etiuda",
    tree: { "D:\\Kept": R.deleteChild, "D:\\Kept\\Etiuda": R.sealedAdmin } }, "ask"],
  ["a folder whose files they can change", { mode: "all", instdir: "D:\\Tools\\Etiuda",
    tree: { "D:\\Tools": R.adminOnly, "D:\\Tools\\Etiuda": R.filesOpen } }, "ask"],
  ["Program Files", { mode: "all", instdir: "C:\\Program Files\\Etiuda", tree: { "C:\\Program Files": R.programFiles } }, "skip"],
  ["Program Files over a share", { mode: "all", instdir: "\\\\server\\c$\\Program Files\\Etiuda",
    tree: { "\\\\server\\c$\\Program Files": R.programFiles } }, "go"],
  ["ProgramData", { mode: "all", instdir: "C:\\ProgramData\\Etiuda", tree: { "C:\\ProgramData": R.programData, "C:\\": R.driveRoot } }, "ask"],
  ["a drive's root", { mode: "all", instdir: "C:\\Etiuda", tree: { "C:\\": R.driveRoot } }, "ask"],
  ["a share they can write", { mode: "all", instdir: "\\\\server\\c$\\Users\\Public\\Etiuda",
    tree: { "\\\\server\\c$\\Users\\Public": R.public } }, "ask"],
  ["a per-user install into a writable folder", { mode: "CurrentUser", instdir: "D:\\Shared\\Etiuda", tree: { "D:\\Shared": R.open } }, "skip"],
  ["a share whose Domain Users can change it", { mode: "all", instdir: "\\\\files\\apps\\Etiuda",
    tree: { "\\\\files\\apps": R.domainShare } }, "ask"],
  ["a share of another domain whose Domain Users can change it", { mode: "all", instdir: "\\\\other\\apps\\Etiuda",
    tree: { "\\\\other\\apps": R.otherDomain } }, "ask"],
  ["a domain share only Domain Admins and Enterprise Admins can change", { mode: "all", instdir: "\\\\files\\admin\\Etiuda",
    tree: { "\\\\files\\admin": R.domainAdmins } }, "go"],
  ["a domain share a named domain group can change", { mode: "all", instdir: "\\\\files\\tools\\Etiuda",
    tree: { "\\\\files\\tools": R.domainGroup } }, "ask"],
  ["a folder whose permissions cannot be read", { mode: "all", instdir: "D:\\Apps\\Etiuda",
    tree: { ...APPS, "D:\\Apps\\Etiuda": R.unread } }, "unread"],
  ["an unreadable folder whose parent lets them delete it", { mode: "all", instdir: "D:\\Kept\\Etiuda",
    tree: { "D:\\Kept": R.deleteChild, "D:\\Kept\\Etiuda": R.unread } }, "ask"],
  ["a path with nothing readable above it", { mode: "all", instdir: "Q:\\Gone\\Etiuda", tree: {} }, "unread"],
];
const bySidIn = (ctx, from) => r => mode => (r.unreadable ? FROM.unread : openBySid(r.sddl, mode, ctx, from));
const bySid = bySidIn(CTX);
const byName = lang => r => mode => (r.unreadable ? "?" : openByName(lang === "en" ? r.ownEn : r.own, r[lang], mode));
const decide = reader => CASES.map(([name, c]) => [name, leave(c, reader)]);
const misses = got => got.filter(([name, d], i) => d !== CASES[i][2]).map(([name, d]) => name + " read " + d);

{
  let got, problems;
  try { got = decide(bySid); problems = misses(got); } catch (e) { problems = ["the model threw: " + e.message]; }
  check(problems.length === 0, "af1 the SID reading decides each recorded case, on a Windows that names its groups in Polish: "
    + CASES.map(([n, , d]) => n + " " + d).join("; "), problems.join("; "));
}
{
  const problems = [];
  try {
    const en = misses(decide(byName("en")));
    if (en.length) problems.push("over the English names it misses " + en.join(", "));
    const pl = decide(byName("pl"));
    const through = CASES.map((c, i) => i).filter(i => CASES[i][2] === "go" && Object.keys(CASES[i][1].tree).length);
    const kept = through.filter(i => pl[i][1] === "go").map(i => CASES[i][0]);
    if (kept.length) problems.push("over the Polish names it still lets through " + kept.join(", "));
    if (!through.length) problems.push("no case let through to refuse");
  } catch (e) { problems.push("the model threw: " + e.message); }
  check(problems.length === 0, "af2 a reading by the accounts' names decides every case as af1 over the English names and asks for each"
    + " case af1 lets through over the Polish names, so af1 run on a name-matching version is red", problems.join("; "));
}

/* ---- the installer's text ---- */
function constantsHeld(text) {
  const problems = [], got = readFrom(text);
  if (got.mask !== CHANGE_MASK) problems.push("the mask is " + got.mask + ", the named rights' " + CHANGE_MASK);
  if (got.inheritOnly !== 0x8) problems.push("inherit-only is " + got.inheritOnly + ", INHERIT_ONLY_ACE being 0x8");
  if (got.sids.join() !== TRUSTED.join()) problems.push("the trusted SIDs read are " + (got.sids.join(", ") || "none"));
  if (got.inheritOnlySid !== CREATOR_OWNER) problems.push("CREATOR OWNER is not trusted on an inherit-only entry alone");
  if ((got.trust.match(/\$2 == "S-/g) || []).length !== TRUSTED.length + 1) problems.push("a SID is compared outside the two conditions read");
  if (got.types.join() !== "0,9") problems.push("the entry types are " + (got.types.join(", ") || "none") + ", not allowed (0) and allowed callback (9)");
  if (!/IntOp \$2 \$8 & \$\{ETIUDA_CHANGE_MASK\}/.test(got.open) || !/IntOp \$7 \$7 & \$\{ETIUDA_INHERIT_ONLY\}/.test(got.open))
    problems.push("the mask or the flag is not what the entry is read against");
  if (!/\$\{If\} \$R1 == "any"\r?\n\s*\$\{OrIf\} \$7 = 0\r?\n\s*\$\{If\} \$2 <> 0\r?\n/.test(got.open))
    problems.push("an entry is not read where it applies (every entry for \"any\", none inherit-only for \"self\") and holds a right in the mask");
  if (!got.owner) problems.push("the owner is not read with the DACL as a file's (1) owner and DACL (5) and judged as an entry");
  if (!got.entry) problems.push("an entry's SID is not judged with its inherit-only flag, or what was refused, SID and right, is not kept");
  if (!got.shape) problems.push("Domain Admins and Enterprise Admins are not matched by their shape");
  if (got.domainRids.join() !== DOMAIN_ADMIN_RIDS.join()) problems.push("the domain RIDs are " + (got.domainRids.join(", ") || "none") + ", not 512 and 519");
  if (got.unread !== "?" || got.noneAbove !== "?") problems.push("a folder that cannot be read is not told apart");
  return problems;
}
check(constantsHeld(NSH).length === 0, "af3 the mask the model reads out of shell/installer/allusers-folder.nsh is the named rights' (0x" + CHANGE_MASK.toString(16)
  + "), the flag inherit-only, the entry types the allowed ones, the trusted SIDs Administrators, SYSTEM and TrustedInstaller, CREATOR"
  + " OWNER on an inherit-only entry alone, Domain Admins and Enterprise Admins by their shape with RIDs 512 and 519, the owner read and"
  + " judged, what was refused kept, and a folder that cannot be read told apart", constantsHeld(NSH).join("; "));

const ROW = ["!ifmacrodef etiudaFolderCheck", "!insertmacro etiudaFolderCheck",
  "!define MUI_PAGE_CUSTOMFUNCTION_LEAVE etiudaFolderLeave", "!endif"];
function patchedPage(assisted) {
  const problems = [];
  const t = assisted.split(/\r?\n/).map(l => l.trim());
  const page = t.indexOf("!insertmacro MUI_PAGE_DIRECTORY");
  if (page < 0 || t.indexOf("!insertmacro MUI_PAGE_DIRECTORY", page + 1) > -1) return ["the folder page is not there once"];
  if (ROW.some((r, k) => t[page - ROW.length + k] !== r)) problems.push("the four lines do not stand just before the folder page");
  if (t[page - ROW.length - 1] !== "!insertmacro skipPageIfUpdated") problems.push("the page's own skip is not just above them");
  const above = t.slice(0, page).join("\n");
  if (!/!ifndef BUILD_UNINSTALLER[\s\S]*!ifdef allowToChangeInstallationDirectory/.test(above)) problems.push("not in the installer pass");
  return problems;
}
function calledOnlyAsLeave(texts) {
  const problems = [];
  for (const [name, text] of texts) {
    if (/\bCall\s+etiudaFolderLeave\b|GetFunctionAddress\s+\S+\s+etiudaFolderLeave\b/.test(text)) problems.push(name + " calls it");
    if (/\bCall\s+etiudaFolderOpen\b/.test(text) && name !== "allusers-folder.nsh") problems.push(name + " calls the reading");
    /* The judge has two callers: the page's leave and a silent run's stage (af8). */
    if (/\bCall\s+etiudaFolderJudge\b/.test(text) && name !== "allusers-folder.nsh" && name !== "shell/installer.nsh") problems.push(name + " calls the judge");
  }
  return problems;
}
{
  let problems = [];
  const work = fs.mkdtempSync(path.join(os.tmpdir(), "allusers-folder-"));
  try {
    const from = path.join(ROOT, "node_modules", "app-builder-lib", "templates", "nsis");
    const to = path.join(work, "node_modules", "app-builder-lib", "templates", "nsis");
    fs.cpSync(from, to, { recursive: true });
    const { applyNsisPatches } = nodeRequire(path.join(ROOT, "tools", "patch-nsis.cjs"));
    const status = applyNsisPatches(work);
    if (!status.applied) problems.push("the patches do not all apply: " + JSON.stringify(status.machineWideMissing));
    const assisted = fs.readFileSync(path.join(to, "assistedInstaller.nsh"), "utf8");
    problems = problems.concat(patchedPage(assisted));
    const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(path.join(d, e.name))
      : /\.(nsh|nsi)$/.test(e.name) ? [[path.relative(to, path.join(d, e.name)), fs.readFileSync(path.join(d, e.name), "utf8")]] : []);
    problems = problems.concat(calledOnlyAsLeave(walk(to).concat([["shell/installer.nsh", read("shell/installer.nsh")],
      ["allusers-folder.nsh", NSH]])));
    const leaveFn = functionOf(macroOf(NSH, "etiudaFolderCheck"), "etiudaFolderLeave");
    if (!leaveFn) problems.push("allusers-folder.nsh's etiudaFolderCheck holds no etiudaFolderLeave");
    const nsh = read("shell/installer.nsh"), inc = nsh.indexOf("\\installer\\allusers-folder.nsh\"");
    if (inc < 0 || inc < nsh.indexOf("!macro customUnInstall")) problems.push("shell/installer.nsh does not include it after its five hooks");
  } catch (e) { problems.push("the templates could not be patched in a copy: " + e.message); }
  finally { try { fs.rmSync(work, { recursive: true, force: true }); } catch (e) { /* the leg's own folder */ } }
  /* WAS: "nothing calls it, so a silent run, which shows no page, proceeds". NOW: a silent all-users run is judged in etiudaStageBegin (af8). */
  check(problems.length === 0, "af4 the patched template compiles the check and makes etiudaFolderLeave the folder page's leave"
    + " function in the installer pass alone, and nothing else calls it or the reading", problems.join("; "));
}

const EN_BOX = "This folder, or the one above it, can be changed by people who are not administrators, and with it what"
  + " ${PRODUCT_NAME} runs for everyone. Program Files, or a folder they cannot change, is safer. Install here anyway?";
const PL_BOX = "Ten folder lub folder nad nim mogą zmieniać osoby bez uprawnień administratora, a wraz z nim to, co ${PRODUCT_NAME}"
  + " uruchamia dla wszystkich. Bezpieczniej w Program Files lub w folderze, którego nie mogą zmieniać. Zainstalować mimo to?";
const EN_UNREAD = "Setup could not tell who can change this folder, or the one above it. Program Files, or a folder only administrators"
  + " can change, is safer. Install here anyway?";
const PL_UNREAD = "Nie udało się ustalić, kto może zmieniać ten folder ani folder nad nim. Bezpieczniej w Program Files lub w folderze,"
  + " który mogą zmieniać tylko administratorzy. Zainstalować mimo to?";
function asksOnly(text) {
  const problems = [];
  const macro = macroOf(text, "etiudaFolderCheck"), fn = functionOf(macro, "etiudaFolderLeave"), judge = functionOf(macro, "etiudaFolderJudge");
  if (!fn) return ["no etiudaFolderLeave"];
  if (!judge || !/\bPush \$0\r?\n\s*Call etiudaFolderJudge\r?\n\s*StrCpy \$2 \$etiudaFolderSaid\b/.test(fn)) problems.push("the page does not read the folder through etiudaFolderJudge");
  const lines = fn.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  const gate = lines.indexOf("${If} $installMode == \"all\"");
  if (gate !== 1 || lines[0] !== "StrCpy $etiudaFolderBack \"0\"") problems.push("the check is not the all-users install's alone");
  const tail = lines.slice(-4).join("\n");
  if (tail !== "${EndIf}\n${If} $etiudaFolderBack == \"1\"\nAbort\n${EndIf}") problems.push("Abort is not only where No was chosen");
  const body = lines.slice(gate + 1, -4);
  if (lines.filter(l => /^(Call|MessageBox|\$\{If\} \$\{Cmd\})/.test(l)).some(l => body.indexOf(l) < 0))
    problems.push("a call or the box stands outside the all-users condition");
  for (const pf of ["$PROGRAMFILES64", "$PROGRAMFILES"]) {
    const skip = new RegExp("StrLen \\$3 \\" + pf + "\\r?\\n\\s*StrCpy \\$4 \\$0 \\$3\\r?\\n\\s*StrCpy \\$1 \\$0 1 \\$3\\r?\\n\\s*"
      + "\\$\\{If\\} \\$4 == \\" + pf + "\\r?\\n\\s*\\$\\{AndIf\\} \\$1 == \"\\\\\"\\r?\\n\\s*StrCpy \\$2 \"skip\"");
    if (!skip.test(judge)) problems.push("no skip under " + pf + " up to a backslash");
  }
  if (!/\$\{If\} \$2 != "skip"/.test(judge) || !/\$\{Else\}\r?\n\s*StrCpy \$2 "0"\r?\n\s*\$\{EndIf\}\r?\n\s*StrCpy \$etiudaFolderSaid \$2/.test(judge))
    problems.push("the reading is not passed over under Program Files, there answering 0");
  const boxes = macro.match(/MessageBox[^\r\n]*/g) || [];
  if (boxes.length !== 1 || !/^[ \t]*\$\{If\} \$2 != "0"\r?\n\s*\$\{If\} \$\{Cmd\} `MessageBox MB_YESNO "\$1" \/SD IDYES IDNO`\r?\n\s*StrCpy \$etiudaFolderBack "1"$/m
    .test(fn)) problems.push("the box is not one Yes and No box, silent Yes, whose No alone goes back: " + boxes.join(" | "));
  const refusal = /^\s*(Quit|SetErrorLevel|Delete|RMDir|Rename|CopyFiles|SetOutPath|Exec|ExecWait|ExecShell|nsExec::\S+|Write\w+|DeleteReg\w+)\b/m
    .exec(macro);
  if (refusal) problems.push("it " + refusal[1]);
  const words = [...fn.matchAll(/StrCpy \$1 "([^"]+)"/g)].map(m => m[1]);
  if (words.join("\n") !== [PL_BOX, EN_BOX, PL_UNREAD, EN_UNREAD].join("\n")
    || !/\$\{If\} \$2 == "1"\r?\n\s*\$\{If\} \$LANGUAGE == 1045\r?\n\s*StrCpy \$1 "Ten folder/.test(fn)
    || !/\$\{ElseIf\} \$2 == "\?"\r?\n\s*\$\{If\} \$LANGUAGE == 1045\r?\n\s*StrCpy \$1 "Nie udało/.test(fn))
    problems.push("the words are not the copywriter's, the warning where they can change it and the other where it cannot be"
      + " told, Polish under 1045 and English otherwise");
  return problems;
}
check(asksOnly(NSH).length === 0, "af5 the check runs only for an all-users install outside Program Files, never refuses and writes"
  + " nothing: one Yes and No box, silent default Yes, No staying on the page, asked where they can change it or where it cannot"
  + " be told, the copywriter's two sentences in both languages",
  asksOnly(NSH).join("; "));

/* WAS: only five broad groups were refused. NOW: anyone not trusted who can change the folder or its parent, or owns either, is refused (af1). */
const ADMIN_EN = "Install for all users into Program Files, or into a folder that only this computer's administrators can change: the "
  + "members of its Administrators group (S-1-5-32-544), a domain group among them included, the administrator who installs, "
  + "SYSTEM (S-1-5-18), TrustedInstaller (its service SID), and Domain Admins and Enterprise Admins (any domain's SIDs ending"
  + " -512 and -519). Its parent folder must be the same, and one of them must own both. The installer refuses any other "
  + "folder, whether a group or a single account could change it, and a folder whose permissions it cannot read. A silent "
  + "install then ends with exit code 27 before anything is copied, and its failure log names the account and the right it "
  + "holds.";
const ADMIN_PL = "Instalację dla wszystkich użytkowników umieszcza się w Program Files albo w folderze, który, tak jak jego folder "
  + "nadrzędny, mogą zmieniać tylko administratorzy tego komputera: członkowie jego grupy Administrators (S-1-5-32-544), w "
  + "tym należąca do niej grupa domenowa, administrator, który instaluje, SYSTEM (S-1-5-18), TrustedInstaller (SID jego "
  + "usługi) oraz Domain Admins i Enterprise Admins (SID-y dowolnej domeny zakończone na -512 i -519), i których właścicielem"
  + " jest jeden z nich. Instalator odrzuca każdy inny folder, niezależnie od tego, czy zmieniać go może grupa, czy "
  + "pojedyncze konto, a także folder, którego uprawnień nie może odczytać. Instalacja w trybie cichym kończy się wtedy kodem"
  + " wyjścia 27, zanim cokolwiek zostanie skopiowane, a jej dziennik błędów wskazuje konto i uprawnienie, które ono ma.";
  + "kodem wyjścia 27, zanim cokolwiek zostanie skopiowane, a jej dziennik błędów wskazuje konto i uprawnienie, które ono ma.";
{
  const problems = [];
  const readme = read("README.md").replace(/\r\n/g, "\n");
  const section = (/^## Installing silently\n([\s\S]*?)^## /m.exec(readme) || [])[1] || "";
  if (section.replace(/\s+/g, " ").indexOf(ADMIN_EN) < 0) problems.push("README.md's Installing silently lacks it");
  const beside = read("shell/policy/readme.txt").replace(/\s+/g, " ");
  if (beside.indexOf(ADMIN_EN) < 0 || beside.indexOf(ADMIN_PL) < 0) problems.push("shell/policy/readme.txt lacks it in both languages");
  check(problems.length === 0, "af6 README.md's Installing silently and shell/policy/readme.txt, beside the policy template, say where"
    + " an all-users install belongs, the readme in English and Polish", problems.join("; "));
}

{
  const problems = [];
  const plant = (from, to) => { if (NSH.split(from).length !== 2) throw new Error("plant anchor not once: " + from); return NSH.replace(from, to); };
  try {
    const p = [
      ["the all-users condition", asksOnly(plant("${If} $installMode == \"all\"", "${If} 1 = 1"))],
      ["the silent default", asksOnly(plant("/SD IDYES IDNO", "/SD IDNO IDNO"))],
      ["the No", asksOnly(plant("/SD IDYES IDNO`", "/SD IDYES IDYES`"))],
      ["the Program Files skip", asksOnly(plant("StrLen $3 $PROGRAMFILES64", "StrLen $3 $PROGRAMFILES32"))],
      ["a Quit", asksOnly(plant("      StrCpy $etiudaFolderBack \"1\"\n", "      StrCpy $etiudaFolderBack \"1\"\n      Quit\n"))],
      ["the mask", constantsHeld(plant("!define ETIUDA_CHANGE_MASK 0x500D0046", "!define ETIUDA_CHANGE_MASK 0x500D0006"))],
      ["the Domain Admins RID", constantsHeld(plant("!define ETIUDA_DOMAIN_ADMINS_RID 512", "!define ETIUDA_DOMAIN_ADMINS_RID 513"))],
      ["the owner's reading", constantsHeld(plant("i 1, i 5, *p .r9,", "i 1, i 4, *p .r9,"))],
      ["CREATOR OWNER's inherit-only condition", constantsHeld(plant("    ${AndIf} $1 <> 0\n", ""))],
      ["a trusted SID added", constantsHeld(plant("    ${OrIf} $2 == \"S-1-5-18\"\n", "    ${OrIf} $2 == \"S-1-5-18\"\n    ${OrIf} $2 == \"S-1-5-32-545\"\n"))],
      ["the unreadable folder's box", asksOnly(plant("${If} $2 != \"0\"", "${If} $2 == \"1\""))],
    ];
    for (const [what, found] of p) if (!found.length) problems.push(what + " stays green");
    const assisted = fs.readFileSync(path.join(ROOT, "node_modules", "app-builder-lib", "templates", "nsis", "assistedInstaller.nsh"), "utf8")
      .split(/\r?\n/).filter(l => ROW.indexOf(l.trim()) < 0).join("\n");
    if (!patchedPage(assisted).length) problems.push("the template without the row stays green");
  } catch (e) { problems.push(e.message); }
  check(problems.length === 0, "af7 lifting the all-users condition, the silent default, the No, the Program Files skip, the patch row,"
    + " the mask, the Domain Admins RID, the owner's reading, CREATOR OWNER's inherit-only condition or the unreadable folder's box,"
    + " adding a trusted SID, or adding a Quit, turns its leg red", problems.join("; "));
}

/* af8: the silent run's refusal, in shell/installer.nsh etiudaStageBegin, read in order. */
const INSTALLER = read("shell/installer.nsh");
function silentRefuses(nsh, folder, readme) {
  const problems = [];
  const m = macroOf(nsh, "etiudaStageBegin"), lines = m.split(/\r?\n/).map(l => l.trim()).filter(l => l && !l.startsWith("#"));
  const at = l => lines.indexOf(l);
  const root = at("SetErrorLevel 20 # plant:code-drive-root"), gate = at("${If} ${Silent}");
  const seq = ["${If} ${Silent}", "${AndIf} $installMode == \"all\"", "Push $etiudaBase", "Call etiudaFolderJudge", "${If} $etiudaFolderSaid != \"0\""];
  if (gate < 0 || seq.some((l, k) => lines[gate + k] !== l)) problems.push("no silent all-users gate reading $etiudaBase through the judge, refusing all but \"0\"");
  else {
    const stop = lines.slice(gate + seq.length, gate + seq.length + 5);
    if (!stop.some(l => /^!insertmacro etiudaFailLog 27 /.test(l)) || stop.indexOf("SetErrorLevel 27") < 0 || stop[stop.indexOf("SetErrorLevel 27") + 1] !== "Quit")
      problems.push("the refusal does not log and end with 27");
    if (!stop.some(l => /^!insertmacro etiudaFailLog 27 "[^"]*\(\$etiudaFolderSaid \$etiudaFolderWho\$etiudaFolderNote\)"/.test(l)))
      problems.push("the refusal's log line does not name what was found ($etiudaFolderWho)");
  }
  const first = lines.findIndex(l => /^(Rename|RMDir|CreateDirectory|!insertmacro etiudaRenameRetry|!insertmacro etiudaRemoveTree|SetOutPath "\$etiudaStage")/.test(l));
  if (!(root > -1 && gate > root && first > gate)) problems.push("the refusal is not after the drive root and before anything is moved or made");
  if (!/!ifndef ETIUDA_FOLDER_JUDGE\r?\n\s*!error /.test(m)) problems.push("the build does not refuse to compile without the judge");
  if (!/\n\s*!define ETIUDA_FOLDER_JUDGE\r?\n!macroend/.test("\n" + macroOf(folder, "etiudaFolderCheck") + "!macroend")) problems.push("the check does not define ETIUDA_FOLDER_JUDGE");
  if (!/^\| 27 \| An all-users install named a folder/m.test(readme)) problems.push("README.md does not list 27");
  return problems;
}
{
  const README = read("README.md");
  const found = silentRefuses(INSTALLER, NSH, README);
  check(found.length === 0, "af8 a silent all-users run reads the folder it was given with the page's judge, after the drive root and before"
    + " anything beside it is moved or made, and where the page would ask it logs what was found and ends 27; the build will not compile without the judge,"
    + " and README.md lists the code", found.join("; "));
  const lifts = [
    ["the unreadable folder let through", INSTALLER.replace("${If} $etiudaFolderSaid != \"0\"", "${If} $etiudaFolderSaid == \"1\"")],
    ["the silent gate", INSTALLER.replace("  ${If} ${Silent}\n  ${AndIf} $installMode == \"all\"\n    Push $etiudaBase", "  ${If} 1 = 0\n  ${AndIf} $installMode == \"all\"\n    Push $etiudaBase")],
    ["the code", INSTALLER.replace("      SetErrorLevel 27\n", "      SetErrorLevel 2\n")],
  ];
  const stay = lifts.filter(([, t]) => t === INSTALLER || !silentRefuses(t, NSH, README).length).map(([w]) => w);
  check(!stay.length, "af8 control: the unreadable folder let through, the silent gate or the code lifted reads red", stay.join(", ") ? "stays green: " + stay.join(", ") : "");
}

const ON_INIT_MAKES = /^Function \.onInit\r?\n(?:(?!^FunctionEnd)[\s\S])*?^\s*SetOutPath \$INSTDIR\s*$/m.test(
  (() => { try { return fs.readFileSync(path.join(ROOT, "node_modules", "app-builder-lib", "templates", "nsis", "installer.nsi"), "utf8"); } catch (e) { return ""; } })());
/* af9: the folders an all-users install makes, read in shell/installer.nsh etiudaStageBegin and etiudaOwnAdmins. The stage, which the
   swap renames to the install folder, and a parent the run had to make are given to Administrators; an un-split token's account
   otherwise owns them, and the update's judge refuses that owner. */
function givesToAdmins(nsh) {
  const m = macroOf(nsh, "etiudaStageBegin"), lines = m.split(/\r?\n/).map(l => l.trim()).filter(l => l && !l.startsWith("#"));
  const at = (l, from) => lines.indexOf(l, from || 0);
  const make = at("CreateDirectory \"$etiudaStage\""), out = at("SetOutPath \"$etiudaStage\"");
  const own = (/^!macro etiudaOwnAdmins PATH\r?\n([\s\S]*?)^!macroend/m.exec(nsh) || [])[1] || "";
  const sets = /System::Call 'advapi32::ConvertStringSidToSidW\(w "S-1-5-32-544", \*p \.R0\) i \.R1'\r?\n\s*\$\{If\} \$R1 <> 0\r?\n\s*System::Call 'advapi32::SetNamedSecurityInfoW\(w "\$\{PATH\}", i 1, i 1, p R0, p 0, p 0, p 0\) i \.R1'/.test(own);
  const noted = at("${GetParent} $etiudaBase $etiudaParentMade");
  /* .onInit's own SetOutPath $INSTDIR (electron-builder's installer.nsi, before any hook) makes the install folder and its parent first,
     so a parent noted by whether it exists is never this run's; it is told by its creation time against this process's start. */
  const byExistence = noted > -1 && noted < make && lines[noted + 1] === "${If} ${FileExists} \"$etiudaParentMade\\*.*\""
    && lines[noted + 2] === "StrCpy $etiudaParentMade \"\"";
  const timed = (/^!macro etiudaMadeThisRun VAR\r?\n([\s\S]*?)^!macroend/m.exec(nsh) || [])[1] || "";
  const byTime = noted > -1 && noted < make && lines[noted + 1] === "!insertmacro etiudaMadeThisRun $etiudaParentMade"
    && /GetProcessTimes\(p -1, \*l \.R0, \*l \.R1, \*l \.R1, \*l \.R1\) i \.R2'/.test(timed)
    && /GetFileAttributesExW\(w "\$\{VAR\}", i 0, p R1\) i \.R3'/.test(timed)
    && /System::Call '\*\$R1\(i, l \.R3\)'\r?\n\s*System::Int64Op \$R3 < \$R0\r?\n\s*Pop \$R3\r?\n/.test(timed)
    && /\$\{If\} \$R3 <> 0\r?\n\s*StrCpy \$\{VAR\} ""\r?\n/.test(timed);
  const parentNoted = byTime || (byExistence && !ON_INIT_MAKES);
  const gate = lines.indexOf("${If} $installMode == \"all\"", make);
  const stage = sets && make > -1 && gate > make && lines[gate + 1] === "!insertmacro etiudaOwnAdmins \"$etiudaStage\"" && gate + 1 < out;
  const parent = stage && parentNoted && lines[gate + 2] === "${If} $etiudaParentMade != \"\""
    && lines[gate + 3] === "!insertmacro etiudaOwnAdmins \"$etiudaParentMade\"" && gate + 3 < out;
  return { stage, parent };
}
/* Installed by one administrator whose token is not split, so what it makes is its own, and updated by another, on a computer whose
   Administrators members cannot be read: there only the updating account and the local Administrator are trusted besides the list. */
const CTX9 = { machine: LOCAL, self: OTHER_ADMIN, selfAdmin: true, members: null };
function updateAfterInstall(nsh) {
  const g = givesToAdmins(nsh), owner = given => (given ? "BA" : ADMIN_ME);
  const fromApps = "D:AI(A;OICIIOID;GA;;;CO)(A;OICIID;FA;;;SY)(A;OICIID;FA;;;BA)(A;OICIID;0x1200a9;;;BU)";
  const fromShare = `D:AI(A;OICIID;FA;;;SY)(A;OICIID;FA;;;BA)(A;OICIID;FA;;;DA)(A;OICIID;FA;;;${OTHER_DOMAIN}-519)(A;OICIID;0x1200a9;;;DU)`;
  const made = (given, dacl) => ({ sddl: "O:" + owner(given) + dacl });
  const cases = [
    ["into a folder only the trusted accounts can change", { mode: "all", instdir: "D:\\Apps\\Etiuda",
      tree: { ...APPS, "D:\\Apps\\Etiuda": made(g.stage, fromApps) } }],
    ["into a parent the install made, on a share only Domain Admins and Enterprise Admins can change", { mode: "all",
      instdir: "\\\\files\\admin\\New\\Etiuda", tree: { "\\\\files\\admin": R.domainAdmins, "\\\\files\\admin\\New": made(g.parent, fromShare),
        "\\\\files\\admin\\New\\Etiuda": made(g.stage, fromShare) } }],
  ];
  /* The install itself was admitted: .onInit had made its folders, the installing administrator's own, trusted as this process's account. */
  const own = dacl => ({ sddl: "O:" + ADMIN_ME + dacl }), installing = { machine: LOCAL, self: ADMIN_ME, selfAdmin: true, members: null };
  const first = [leave({ mode: "all", instdir: "D:\\Apps\\Etiuda", tree: { ...APPS, "D:\\Apps\\Etiuda": own(fromApps) } }, bySidIn(installing)),
    leave({ mode: "all", instdir: "\\\\files\\admin\\New\\Etiuda", tree: { "\\\\files\\admin": R.domainAdmins, "\\\\files\\admin\\New": own(fromShare),
      "\\\\files\\admin\\New\\Etiuda": own(fromShare) } }, bySidIn(installing))];
  return cases.map(([name, c], i) => [name, first[i], leave(c, bySidIn(CTX9))]);
}
{
  let got, problems;
  try { got = updateAfterInstall(INSTALLER); problems = got.filter(([, f, u]) => f !== "go" || u !== "go").map(([n, f, u]) => n + ": install " + f + ", update " + u); }
  catch (e) { problems = ["the model threw: " + e.message]; }
  check(problems.length === 0, "af9 an all-users install by an account whose token is not split gives the folder it makes, and a parent it had to"
    + " make, to Administrators, so a silent all-users update into it by another administrator, where the group's members cannot be read,"
    + " is admitted: " + (got || []).map(([n]) => n).join("; "), problems.join("; "));
  const lifts = [
    ["the stage left to the account", INSTALLER.replace("    !insertmacro etiudaOwnAdmins \"$etiudaStage\"\n", "")],
    ["the parent left to the account", INSTALLER.replace("      !insertmacro etiudaOwnAdmins \"$etiudaParentMade\"\n", "")],
    ["the parent told by whether it exists", INSTALLER.replace("  !insertmacro etiudaMadeThisRun $etiudaParentMade\n",
      "  ${If} ${FileExists} \"$etiudaParentMade\\*.*\"\n    StrCpy $etiudaParentMade \"\"\n  ${EndIf}\n")],
    ["another SID given", INSTALLER.replace("ConvertStringSidToSidW(w \"S-1-5-32-544\", *p .R0)", "ConvertStringSidToSidW(w \"S-1-5-32-545\", *p .R0)")],
  ];
  const stay = lifts.filter(([, t]) => t === INSTALLER || updateAfterInstall(t).every(([, , u]) => u === "go")).map(([w]) => w);
  check(!stay.length, "af9 control: the stage or the parent left to the account, the parent told by whether it exists, or another SID given, reads red", stay.length ? "stays green: " + stay.join(", ") : "");
}

/* af10: the computer's own administrators, as owner or entry: the direct members of Administrators (a domain group among them by its
   SID), and the installer's own account where its token holds Administrators enabled; where the members cannot be read, that account
   and the local Administrator alone. A standard account stays refused, its entries inherited or not. */
const SEALED = "D:PAI(A;OICI;FA;;;SY)(A;OICI;FA;;;BA)(A;OICI;0x1200a9;;;BU)";
const ownedBy = sid => ({ sddl: "O:" + sid + SEALED });
const granted = (sid, inherited) => ({ sddl: "O:BA" + SEALED + "(A;OICI" + (inherited ? "ID" : "") + ";0x1301bf;;;" + sid + ")" });
const UNREAD = { machine: LOCAL, self: ADMIN_ME, selfAdmin: true, members: null };
const NOT_ADMIN = { machine: LOCAL, self: ME, selfAdmin: false, members: CTX.members };
const AF10 = [
  ["a folder owned by the installing administrator's own account", ownedBy(ADMIN_ME), CTX, "go"],
  ["a folder owned by a standard account", ownedBy(ME), CTX, "ask"],
  ["the installing administrator's own account granted Modify", granted(ADMIN_ME), CTX, "go"],
  ["a standard account granted Modify", granted(ME), CTX, "ask"],
  ["a standard account granted Modify by an inherited entry", granted(ME, true), CTX, "ask"],
  ["a folder owned by another member of Administrators", ownedBy(OTHER_ADMIN), CTX, "go"],
  ["a folder owned by a domain group that is a member of Administrators", ownedBy(ADMINS_GROUP), CTX, "go"],
  ["a folder owned by the local Administrator", ownedBy(LOCAL + "-500"), CTX, "go"],
  ["a folder owned by the installing account, its token without Administrators enabled", ownedBy(ME), NOT_ADMIN, "ask"],
  ["members unread: a folder owned by the installing administrator's own account", ownedBy(ADMIN_ME), UNREAD, "go"],
  ["members unread: a folder owned by the local Administrator", ownedBy(LOCAL + "-500"), UNREAD, "go"],
  ["members unread: a folder owned by another member of Administrators", ownedBy(OTHER_ADMIN), UNREAD, "ask"],
  ["members unread: a standard account granted Modify by an inherited entry", granted(ME, true), UNREAD, "ask"],
];
const af10 = text => {
  const from = readFrom(text);
  return AF10.filter(([, r, ctx, want]) => leave({ mode: "all", instdir: "D:\\Apps\\Etiuda", tree: { ...APPS, "D:\\Apps\\Etiuda": r } },
    bySidIn(ctx, from)) !== want).map(([n, , , want]) => n + " is not " + want);
};
{
  let problems;
  try { problems = af10(NSH); } catch (e) { problems = ["the model threw: " + e.message]; }
  if (!readFrom(NSH).admins.noted) problems.push("where the members cannot be read, nothing is noted for the log");
  check(problems.length === 0, "af10 the computer's administrators are trusted as owner or entry and a standard account is not: "
    + AF10.map(([n, , , w]) => n + " " + w).join("; "), problems.join("; "));
  const plant = (from, to) => { if (NSH.split(from).length !== 2) throw new Error("plant anchor not once: " + from); return NSH.replace(from, to); };
  let stay = [];
  try {
    const lifts = [
      ["the list not consulted", plant("${StrContains} $4 \"|$2|\" $etiudaFolderAdmins", "StrCpy $4 \"\"")],
      ["the members not read", plant("StrCpy $etiudaFolderAdmins \"$etiudaFolderAdmins$9|\"", "Nop")],
      ["the installer's own account trusted without Administrators enabled", plant("    ${AndIf} $2 <> 0\n", "")],
      ["the local Administrator not trusted where the members cannot be read", plant("StrCpy $etiudaFolderAdmins \"$etiudaFolderAdmins$5-500|\"", "Nop")],
    ];
    stay = lifts.filter(([, t]) => !af10(t).length).map(([w]) => w);
  } catch (e) { stay = [e.message]; }
  check(!stay.length, "af10 control: the list not consulted, the members not read, the installer's own account trusted without Administrators"
    + " enabled, or the local Administrator dropped where the members cannot be read, reads red", stay.length ? "stays green: " + stay.join(", ") : "");
}

const EXPECTED = 13;
if (asserted !== EXPECTED) { failed++; asserted++; console.log("  FAIL ran " + asserted + " checks, expected " + EXPECTED); }
console.log("#counts checks=" + asserted + " failures=" + failed);
console.log(failed ? "allusers-folder: " + failed + " of " + asserted + " failed" : "allusers-folder: all " + asserted + " passed");
process.exit(Math.min(failed, 63));
