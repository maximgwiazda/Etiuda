// The converter is proved by watching it refuse, not by reading it. Every catalog it will ever
// be pointed at is somebody's content, so the cases here are invented from nothing: a trimmed
// real one is a real one with fewer rows.
//
// The case that matters most is the last pair. A round trip that cannot report a difference is
// a round trip that says nothing, so one case corrupts the format 2 file between the two legs
// and requires the comparison to name the path.
//
//   node tools/catalog-v2/selftest.mjs
import { mkdtempSync, writeFileSync, readFileSync, rmSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';
import { runInNewContext } from 'node:vm';
import { toV2 } from './v1-to-v2.mjs';
import { toV1, markersToBody } from './v2-to-v1.mjs';
import { roundTrip, walk, classify as classifyOf, scenarioRoundTripChecks, MARK_LOSS } from './roundtrip.mjs';
import { idOk, contentHash } from './format.mjs';
import { inside as isInside } from './inside.mjs';
import { win32, posix } from 'node:path';

/* Every check, those a plant run makes counted as not run when ETIUDA_PLANTS=off, so a run that lost one is not the suite. */
const EXPECTED = 86;
let pass = 0, fail = 0, notRun = 0;
const check = (name, ok, detail) => {
  (ok ? pass++ : fail++);
  console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${name}${detail ? '  [' + detail + ']' : ''}`);
};
const HERE = dirname(fileURLToPath(import.meta.url));
const NL = String.fromCharCode(10);
const SEP = String.fromCharCode(92);   // a backslash, so no heredoc or editor eats a level

// A plausible small shop, invented. Two of the three category keys are two characters long,
// which is the shape that makes the id prefix load-bearing rather than decorative.
const SHOP = () => ({
  format: 1, kind: 'playbook-catalog', name: 'Lamp Shop', version: '2026-01-09',
  who: ['customer'],
  categories: { op: 'Openers', rt: 'Returns', delivery: 'Delivery' },
  categoriesPl: { op: 'Powitania', rt: 'Zwroty', delivery: 'Dostawa' },
  icons: { op: 'card', rt: 'box' }, colors: { op: 3, rt: 7 },
  roles: { always: ['op'] },
  intents: {
    en: ['a refund', 'a delivery date'],
    pl: ['zwrotem', 'terminem dostawy'],
    cmt: ['refunded the order', 'gave the delivery date'],
    topic: ['the refund', 'the delivery date'],
    topicPl: ['zwrotu', 'terminu dostawy'],
    cat: ['rt', 'delivery']
  },
  facts: 'Free returns within 30 days.',
  cards: [
    { c: 'op', t: 'Warm opening', tPl: 'Cieple powitanie', k: 'hello hi',
      en: 'Good {DAYPART}.' + NL + NL + 'How may I help?', pl: 'Dzien dobry.' },
    { c: 'rt', t: 'Refund steps', tPl: 'Kroki zwrotu', alt: 1, seq: 1, intents: [0],
      en: 'Ask for the order number.' + NL + NL + 'Raise the refund.',
      pl: 'Poproc o numer zamowienia.' + NL + NL + 'Zloz wniosek.', note: 'Check the 30 day window.' },
    { c: 'delivery', t: 'Where is it', alt: 1, intents: [1], allIntents: 1,
      en: 'It is on the way.' + NL + NL + 'It is with the courier.', lockLang: 'en' }
  ]
});

{
  const { catalog: v2, problems } = toV2(SHOP());
  const shelves = v2.tags.filter(t => t.kind === 'shelf');
  const requests = v2.tags.filter(t => t.kind === 'request');
  check('1 a sound catalog converts with nothing to report', problems.length === 0, problems.join('; '));
  check('2 the envelope declares format 2 and the new kind',
    v2.format === 2 && v2.kind === 'etiuda-catalog' && v2.rev === 1, v2.format + ' ' + v2.kind);
  check('3 the id is synthesised from the name alone', v2.id === 'lamp-shop', v2.id);
  check('4 a category becomes a shelf tag, an intent becomes a request tag',
    shelves.length === 3 && requests.length === 2, shelves.length + ' shelves, ' + requests.length + ' requests');
  check('5 every id is 3 to 64 of [a-z0-9-], which a two-character key needs the prefix for',
    v2.tags.every(t => idOk(t.id)) && v2.cards.every(c => idOk(c.id)) && shelves[0].id === 't-op',
    shelves.map(t => t.id.length).join(','));
  check('6 roles.always becomes the supporting flag on the shelf, and only there',
    shelves[0].supporting === true && shelves[1].supporting === undefined, JSON.stringify(shelves.map(t => !!t.supporting)));
  check('7 the icon and the hue travel with the shelf that had them',
    shelves[0].icon === 'card' && shelves[1].hue === 7 && shelves[2].icon === undefined, String(shelves[1].hue));
  check('8 a request carries clause, action and topic as language maps',
    requests[0].clause.en === 'a refund' && requests[0].clause.pl === 'zwrotem'
    && requests[0].action.en === 'refunded the order' && requests[0].topic.pl === 'zwrotu',
    Object.keys(requests[0]).join(','));
  check('9 a request carries no label, because what it shows is its clause',
    requests.every(t => t.label === undefined));
  check('10 a card names exactly one shelf and links requests by id',
    v2.cards[1].shelf === 't-rt' && v2.cards[1].requests.length === 1
    && v2.cards[1].requests[0] === requests[0].id, v2.cards[1].requests.join(','));
  check('11 title, body and note become language maps, and an absent translation stays absent',
    v2.cards[0].title.en === 'Warm opening' && v2.cards[0].title.pl === 'Cieple powitanie'
    && v2.cards[2].title.pl === undefined && v2.cards[1].note.en.length > 0,
    Object.keys(v2.cards[2].title).join(','));
  check('12 alt and seq become bodyShape, three ways',
    v2.cards[0].bodyShape === 'plain' && v2.cards[1].bodyShape === 'steps' && v2.cards[2].bodyShape === 'alts',
    v2.cards.map(c => c.bodyShape).join(','));
  check('13 a plain body keeps its blank line, which format 1 could not give it',
    v2.cards[0].body.en.indexOf(NL + NL) > -1 && v2.cards[0].body.en.indexOf('[') < 0);
  check('14 every block of a shaped body opens with its own marker, the first one included',
    v2.cards[1].body.en.split(NL)[0] === '[step]'
    && (v2.cards[1].body.en.match(/^\[step\]$/gm) || []).length === 2
    && (v2.cards[2].body.en.match(/^\[alt\]$/gm) || []).length === 2,
    JSON.stringify(v2.cards[1].body.en.split(NL)[0]));
  check('15 the language pin travels, and a mark format 2 no longer has does not, its loss declared',
    v2.cards[2].lockLang === 'en' && v2.cards[2].allIntents === undefined && v2.cards[0].lockLang === undefined
    && roundTrip(SHOP()).declared[MARK_LOSS] === 1 && roundTrip(SHOP()).unexpected.length === 0);
  check('16 who becomes role, and facts is carried',
    JSON.stringify(v2.role) === '["customer"]' && v2.facts.length > 0);
  check('16b the sample marks itself in both directions, because the engine reads that mark',
    toV2(Object.assign(SHOP(), { sample: 1 })).catalog.sample === true
    && toV1(toV2(Object.assign(SHOP(), { sample: 1 })).catalog).catalog.sample === 1
    && v2.sample === undefined);
  check('16c the opener role is a declared loss, not a silent one', (() => {
    const withOpener = SHOP();
    withOpener.roles = { always: ['op'], opener: ['rt'] };
    const rr = roundTrip(withOpener);
    return rr.unexpected.length === 0 && rr.declared['roles.opener dropped, that role no longer exists'] === 1;
  })());
  check('17 a date-like version travels into date, and minEngine is stamped',
    v2.date === '2026-01-09' && v2.minEngine === '2.0.0', String(v2.date));
  check('17b an edition letter after the date travels with it, since that is the label a desk reads',
    toV2(Object.assign(SHOP(), { version: '2026-01-09b' })).catalog.date === '2026-01-09b',
    String(toV2(Object.assign(SHOP(), { version: '2026-01-09b' })).catalog.date));
  check('18 the hash is over content, so it changes when a word does', (() => {
    const other = toV2(Object.assign(SHOP(), { facts: 'Free returns within 60 days.' })).catalog;
    return v2.hash.startsWith('djb2:') && other.hash !== v2.hash;
  })(), v2.hash);
}

{
  const noPl = SHOP();
  noPl.categoriesPl = {}; delete noPl.intents.pl; delete noPl.intents.topicPl;
  noPl.cards.forEach(c => { delete c.pl; delete c.tPl; delete c.notePl; });
  noPl.cards[2].lockLang = 'pl';
  const { catalog: v2, problems } = toV2(noPl);
  check('19 a language is declared only where the file actually speaks it',
    JSON.stringify(v2.langs.map(l => l.code)) === '["en"]', v2.langs.map(l => l.code).join('+'));
  check('20 and a card pinning a language nobody declares is a problem, not a silent pin',
    problems.length === 1 && /pins a language/.test(problems[0]) && v2.cards[2].lockLang === undefined,
    problems.join('; '));
  check('21 commentLang defaults to the primary side of the format 1 comment fields',
    toV2(SHOP()).catalog.commentLang === 'en');
}

{
  const clash = SHOP();
  clash.categories['returns'] = 'Returns, again';
  clash.intents.en[0] = 'returns';
  const { problems } = toV2(clash);
  check('22 two things claiming one id is reported rather than merged',
    problems.some(p => /id collision/.test(p)), problems.join('; '));
  /* Two cards with one title claimed one id, and the file this then wrote was one the engine
     refuses whole: a repeated id is not a card lost, it is the catalog lost. */
  const twins = SHOP();
  twins.cards.push({ c: 'op', t: 'Warm opening', en: 'Good day to you.' });
  const tw = toV2(twins);
  const twIds = tw.catalog.cards.map(c => c.id);
  check('22b two cards sharing a category and a title get an id each, and it is reported',
    new Set(twIds).size === twIds.length && twIds.every(idOk)
    && tw.problems.some(p => /id collision at card/.test(p)),
    twIds.length + ' ids, ' + new Set(twIds).size + ' distinct');
  const dangling = SHOP();
  dangling.cards[1].intents = [0, 9];
  check('23 a card link naming no request is reported, with a count',
    toV2(dangling).problems.some(p => /^1 card-to-request link/.test(p)));
  const headless = SHOP();
  headless.cards[0].t = '';
  check('24 a card with no title in the primary language is reported',
    toV2(headless).problems.some(p => /has no title/.test(p)));
}

{
  const r = roundTrip(SHOP());
  check('25 the sound catalog goes forward and back with nothing unexpected',
    r.unexpected.length === 0, r.unexpected.map(d => d.path).join(' '));
  check('26 and the losses it does have are the ones the format chose, counted for the key',
    r.declared['intents.cat dropped, it decided nothing after 1.6.0'] === 1
    && r.declared['card id assigned at conversion, the file carried none it could keep']
       === SHOP().cards.length,
    JSON.stringify(r.declared));
  const back = toV1(r.v2).catalog;
  check('27 a plain body comes back byte for byte', back.cards[0].en === SHOP().cards[0].en);
  check('28 a shaped body comes back with its markers gone and its blocks rejoined',
    back.cards[1].en === SHOP().cards[1].en && back.cards[2].en === SHOP().cards[2].en,
    JSON.stringify(back.cards[1].en.slice(0, 12)));
  check('29 the shelf id gives the category key back, prefix and all',
    JSON.stringify(Object.keys(back.categories)) === JSON.stringify(Object.keys(SHOP().categories)),
    Object.keys(back.categories).join(','));
  check('30 markersToBody drops a labelled marker as readily as a bare one',
    markersToBody('[alt: by post]' + NL + 'One.' + NL + NL + '[alt]' + NL + 'Two.') === 'One.' + NL + NL + 'Two.');
}

{
  const messy = SHOP();
  messy.cards[1].en = 'Ask.' + NL + NL + NL + '   Raise.   ';
  messy.cards[0].id = 'b:op:Warm opening';
  messy.version = 'spring edition';
  const r = roundTrip(messy);
  check('31 block whitespace, an id format 2 cannot hold and a version that is not a date are declared',
    r.unexpected.length === 0
    && r.declared['block whitespace inside a body with alternatives'] === 1
    && r.declared['card id assigned at conversion, the file carried none it could keep'] === 3
    && r.declared['version label not a date, so it did not travel into date'] === 1,
    JSON.stringify(r.declared) + ' ' + r.unexpected.map(d => d.path).join(' '));
}

/* AN ID IS ASSIGNED ONCE AND KEPT, and this is where that is proved rather than asserted. The
   first conversion has nothing but the title to mint from; the way back writes the id onto the
   format 1 card; every conversion after that keeps it, so a retitle moves a title and nothing
   else. Without the last of those, editing one word of a card's title orphaned that card's
   star, its place in the order and every personal edit made against it. */
{
  const first = toV2(SHOP()).catalog;
  const back = toV1(first).catalog;
  check('31b the way back writes each card its id, which format 1 reads as authoritative',
    back.cards.length === first.cards.length && back.cards.every((m, i) => m.id === first.cards[i].id),
    back.cards.map(m => !!m.id).join(','));
  const second = toV2(back).catalog;
  check('31c a second conversion keeps every id rather than minting again',
    JSON.stringify(second.cards.map(c => c.id)) === JSON.stringify(first.cards.map(c => c.id)),
    second.cards.map(c => c.id).join(' '));
  const renamed = JSON.parse(JSON.stringify(back));
  renamed.cards[0].t = 'A different opening';
  const third = toV2(renamed).catalog;
  check('31d CONTROL: retitling a card moves its title and leaves its id where it was',
    third.cards[0].id === first.cards[0].id && third.cards[0].title.en !== first.cards[0].title.en,
    (third.cards[0].id === first.cards[0].id ? 'id held' : 'id moved') + ', title changed '
    + (third.cards[0].title.en !== first.cards[0].title.en));
  const r2 = roundTrip(back);
  check('31e and a catalog that already carries ids declares no minting at all',
    r2.unexpected.length === 0
    && r2.declared['card id assigned at conversion, the file carried none it could keep'] === 0,
    JSON.stringify(r2.declared) + ' ' + r2.unexpected.map(d => d.path).join(' '));
}

// The canary. Three sabotages, each in a different limb, and the comparison must name the path
// of each: a round trip that cannot report a difference is reporting nothing when it is green.
{
  const v1 = SHOP();
  const bent = toV2(v1).catalog;
  bent.cards[1].title.pl = bent.cards[1].title.pl + ' x';
  const d1 = [];
  walk(v1, toV1(bent).catalog, '', d1);
  check('32 a changed word comes back as a path and a value difference',
    d1.some(d => d.path === 'cards[1].tPl' && d.kind === 'value'), d1.map(d => d.path).join(' '));
  const bent2 = toV2(v1).catalog;
  bent2.cards[2].requests = [];
  const d2 = [];
  walk(v1, toV1(bent2).catalog, '', d2);
  check('33 a dropped request link comes back as a difference too',
    d2.some(d => /^cards\[2\]\.intents/.test(d.path)), d2.map(d => d.path).join(' '));
  const bent3 = toV2(v1).catalog;
  bent3.tags = bent3.tags.filter(t => t.id !== 't-rt');
  const d3 = [];
  walk(v1, toV1(bent3).catalog, '', d3);
  check('34 and so does a lost shelf', d3.some(d => /^categories\./.test(d.path)), d3.map(d => d.path).join(' '));
  check('35 the hash refuses to match a catalog that was bent after it was stamped',
    contentHash(bent) !== bent.hash);
}

// The two refusals that protect the only copy of a catalog, driven as commands.
{
  const dir = mkdtempSync(join(tmpdir(), 'catalog-v2-'));
  const src = join(dir, 'in.js');
  writeFileSync(src, 'window.PB_CATALOG = ' + JSON.stringify(SHOP()) + ';' + NL, 'utf8');
  const cli = join(HERE, 'convert.mjs');
  const out = join(dir, 'shop.ec');
  const first = spawnSync(process.execPath, [cli, src, '--out', out], { encoding: 'utf8' });
  check('36 the command converts a wrapped format 1 file and says what it wrote',
    first.status === 0 && existsSync(out) && /3 cards, 3 shelves, 2 requests/.test(first.stdout),
    'exit ' + first.status + ' ' + JSON.stringify(first.stdout.trim().split(NL)[0]));
  const again = spawnSync(process.execPath, [cli, src, '--out', out], { encoding: 'utf8' });
  check('37 and refuses to write over a file that exists, which is where a catalog is lost',
    again.status === 1 && /refusing to write over/.test(again.stderr), 'exit ' + again.status);
  const inside = spawnSync(process.execPath, [cli, src, '--out', join(HERE, 'shop.ec')], { encoding: 'utf8' });
  check('38 and refuses to write anywhere inside this repository, which is public',
    inside.status === 1 && /refusing to write inside this repository/.test(inside.stderr)
    && !existsSync(join(HERE, 'shop.ec')), 'exit ' + inside.status);
  // 38b to 38e: THE GUARD'S OWN QUESTION, asked of both platforms from either one. Leg 38 drives
  // the refusal, and until 2026-09-20 it was the only thing asked - so the guard could be, and
  // was, wrong in both directions at once and still pass it. On the windows-latest runner
  // os.tmpdir() sits on another drive than the checkout, path.relative could not express that
  // step and returned the destination absolute, and the eight legs of this file that write to a
  // scratch folder were all refused as "inside this repository". The flavour argument is what
  // lets a Linux runner ask the Windows question and back.
  check('38b a destination on another drive is outside, which path.relative cannot say by itself',
    isInside('D:' + SEP + 'a' + SEP + 'etiuda', 'D:' + SEP + 'a' + SEP + 'etiuda' + SEP + 'x.ec', win32) === true
    && isInside('D:' + SEP + 'a' + SEP + 'etiuda', 'C:' + SEP + 'Temp' + SEP + 'x.ec', win32) === false
    && isInside('D:' + SEP + 'a' + SEP + 'etiuda', SEP + SEP + 'srv' + SEP + 'share' + SEP + 'x.ec', win32) === false,
    'drive ' + isInside('D:' + SEP + 'a', 'C:' + SEP + 'T' + SEP + 'x', win32) + ', UNC '
    + isInside('D:' + SEP + 'a', SEP + SEP + 's' + SEP + 'h' + SEP + 'x', win32));
  check('38c and a name that BEGINS with two dots is a name and not a step up, on both platforms',
    isInside('D:' + SEP + 'a' + SEP + 'e', 'D:' + SEP + 'a' + SEP + 'e' + SEP + '..catalog.ec', win32) === true
    && isInside('/w/e', '/w/e/..catalog.ec', posix) === true,
    'win32 ' + isInside('D:' + SEP + 'a' + SEP + 'e', 'D:' + SEP + 'a' + SEP + 'e' + SEP + '..c', win32)
    + ', posix ' + isInside('/w/e', '/w/e/..c', posix));
  check('38d THE CONTROL: the ordinary answers are unchanged, so 38b and 38c are the two holes'
    + ' and not a predicate that says yes or no to everything',
    isInside('/w/e', '/w/e', posix) === true && isInside('/w/e', '/w/e/t/x.ec', posix) === true
    && isInside('/w/e', '/w/e-runs/x.ec', posix) === false && isInside('/w/e', '/w/x.ec', posix) === false
    && isInside('/w/e', '/w/e/../x.ec', posix) === false,
    'self true, child true, sibling ' + isInside('/w/e', '/w/e-runs/x.ec', posix)
    + ', parent ' + isInside('/w/e', '/w/x.ec', posix));
  check('38e and the scratch folder the legs above write to is outside this repository by that'
    + ' same test, said here rather than as eight refusals nobody can read',
    isInside(join(HERE, '..', '..'), dir) === false, dir);

  const bad = join(dir, 'bad.js');
  writeFileSync(bad, 'window.PB_CATALOG = {not json;', 'utf8');
  const broken = spawnSync(process.execPath, [cli, bad, '--out', join(dir, 'x.ec')], { encoding: 'utf8' });
  check('39 a file that is not a catalog is refused before anything is written',
    broken.status === 1 && /not a format 1 catalog/.test(broken.stderr), 'exit ' + broken.status);
  const bare = join(dir, 'bare.js');
  writeFileSync(bare, 'window.PB_SAMPLE={' + NL + '  format:1, kind:"playbook-catalog", name:"Bare Shop",' + NL
    + '  categories:{op:"Openers"}, cards:[{c:"op", t:"Hi", en:"Hello."}]};' + NL, 'utf8');
  const refused = spawnSync(process.execPath, [cli, bare, '--out', join(dir, 'b1.ec')], { encoding: 'utf8' });
  check('39b a hand-written file with bare keys is refused until --eval is asked for',
    refused.status === 1 && /needs --eval/.test(refused.stderr), 'exit ' + refused.status);
  const evald = spawnSync(process.execPath, [cli, bare, '--out', join(dir, 'b2.ec'), '--eval'], { encoding: 'utf8' });
  check('39c and converts with it, since the tool is run offline over the owner is own file',
    evald.status === 0 && JSON.parse(readFileSync(join(dir, 'b2.ec'), 'utf8')).cards.length === 1,
    'exit ' + evald.status);
  const rev = spawnSync(process.execPath, [cli, src, '--out', join(dir, 'r.ec'), '--rev', '4'], { encoding: 'utf8' });
  check('40c --rev is how a second edition stops claiming to be the first',
    rev.status === 0 && JSON.parse(readFileSync(join(dir, 'r.ec'), 'utf8')).rev === 4, 'exit ' + rev.status);
  rmSync(dir, { recursive: true, force: true });
}

// Two shapes a hand-edited catalog has that an exported one does not, both met on the first
// real file this tool was pointed at.
{
  const hand = SHOP();
  hand.cards[1].alt = true; hand.cards[1].seq = true;
  hand.roles.always = ['delivery', 'op'];
  const r = roundTrip(hand);
  check('41 a flag written true rather than 1 is the same flag, not a difference',
    !r.unexpected.some(d => /^cards\[1\]\.(alt|seq)$/.test(d.path)), r.unexpected.map(d => d.path).join(' '));
  check('42 roles.always in another order is declared, since the engine reads it as a set',
    r.unexpected.length === 0 && r.declared['roles.always came back in the shelf order, same members'] > 0,
    JSON.stringify(r.declared) + ' ' + r.unexpected.map(d => d.path).join(' '));
  const lost = SHOP();
  lost.roles.always = ['op', 'rt'];
  const bent = toV2(lost).catalog;
  bent.tags.find(t => t.id === 't-rt').supporting = undefined;
  const d = [];
  walk(lost, toV1(bent).catalog, '', d);
  const v = classifyOf(d, lost, toV1(bent).catalog);
  check('43 but a role that did not come back at all is still unexpected',
    v.unexpected.some(x => /^roles\.always/.test(x.path)), v.unexpected.map(x => x.path).join(' '));
}

// The three fields the converter did not carry until 2026-09-17, each of which format 2 holds
// and the hand-written sample beside this tree already used. The last case is the oracle the
// others exist to keep green: the engine's own published format 1 sample, converted whole.
{
  const rich = SHOP();
  rich.commentLang = 'pl';
  rich.greet = { en: ['Good morning', 'Good day', 'Good evening'],
                 pl: ['Dzien dobry', 'Dzien dobry', 'Dobry wieczor'] };
  rich.cards[0].src = 'Written for this test, and read by neither engine.';
  const r = roundTrip(rich);
  const v2 = r.v2, back = r.back;
  check('44 a card keeps the provenance key neither engine reads, out and back',
    v2.cards[0].src === rich.cards[0].src && back.cards[0].src === rich.cards[0].src
    && v2.cards[1].src === undefined,
    JSON.stringify(v2.cards[0].src || null));
  check('45 the greeting table and the comment language are the file own, not this tool own',
    JSON.stringify(v2.greet) === JSON.stringify(rich.greet) && v2.commentLang === 'pl'
    && JSON.stringify(back.greet) === JSON.stringify(rich.greet) && back.commentLang === 'pl'
    && r.unexpected.length === 0,
    v2.commentLang + ' ' + r.unexpected.map(d => d.path).join(' '));
  const bent = SHOP();
  bent.greet = { en: ['Morning', 'Day'], de: ['Guten Morgen', 'Guten Tag', 'Guten Abend'] };
  const bp = toV2(bent);
  check('46 a greeting table the reader would refuse is reported here, and not written',
    bp.problems.some(x => /^greet\.en: wanted 3 phrases/.test(x))
    && bp.problems.some(x => /^greet\.de: a language this catalog does not declare/.test(x))
    && bp.catalog.greet === undefined,
    bp.problems.join('; '));
}

// THE ORACLE, and the whole of board item 487: the format 1 sample this repository publishes,
// through the command, to the file it writes. It carries a provenance key on every card,
// a greeting table and a comment language, and until those three were carried it came back with
// 31 unexpected differences and the tool refused to write anything at all.
{
  const dir = mkdtempSync(join(tmpdir(), 'catalog-v2-sample-'));
  const cli = join(HERE, 'convert.mjs');
  const v1 = join(HERE, '..', '..', 'v1', 'sample-catalog.js');
  const ec = join(dir, 'sample.ec');
  const run = spawnSync(process.execPath, [cli, v1, '--eval', '--out', ec], { encoding: 'utf8' });
  const wrote = run.status === 0 && existsSync(ec);
  const cat = wrote ? JSON.parse(readFileSync(ec, 'utf8')) : { cards: [] };
  const inCtx = { window: {} };
  runInNewContext(readFileSync(v1, 'utf8'), inCtx);
  const had = inCtx.window.PB_SAMPLE || { cards: [] };
  check('47 the published format 1 sample converts with nothing unexpected',
    wrote && /differs nowhere this converter did not choose/.test(run.stdout),
    'exit ' + run.status + ' ' + JSON.stringify((run.stdout + run.stderr).trim().split(NL).slice(-1)[0]));
  check('47b and everything it carries is in what was written: every card, a src wherever the file'
    + ' has one, a greeting table in both languages, a comment language',
    had.cards.length > 0 && cat.cards.length === had.cards.length
    && cat.cards.every((c, i) => !!c.src === !!(had.cards[i] || {}).src)
    && Object.keys(cat.greet || {}).join(',') === 'en,pl' && !!cat.commentLang,
    cat.cards.length + ' cards of ' + had.cards.length + ', ' + cat.cards.filter(c => c.src).length
    + ' with src of ' + had.cards.filter(c => c.src).length);
  rmSync(dir, { recursive: true, force: true });
}

// The installer's sample and the 1.x page's sample are one catalog: the second is toV1 of the
// first, so an edit to either that is not made to both is a difference named here by path.
{
  const shipped = JSON.parse(readFileSync(join(HERE, '..', '..', 'shell', 'sample-catalog.ec'), 'utf8'));
  const page = { window: {} };
  runInNewContext(readFileSync(join(HERE, '..', '..', 'v1', 'sample-catalog.js'), 'utf8'), page);
  const want = toV1(shipped);
  // Format 2 carries no name and the 1.x page's is frozen with it, so the name alone is not compared.
  const d = [];
  walk(want.catalog, page.window.PB_SAMPLE || {}, '', d);
  const named = d.filter(x => x.path === 'name').length;
  d.splice(0, d.length, ...d.filter(x => x.path !== 'name'));
  // A format 1 desk fills {PAX} and none of the explicit names, so toV1 writes those back as {PAX}.
  const newNames = JSON.stringify(page.window.PB_SAMPLE || {}).match(/\{NAME_[A-Z]+\}/g) || [];
  check('48 the 1.x sample is the shipped sample in format 1, and it carries the watermark flag',
    shipped.sample === true && want.problems.length === 0 && d.length === 0 && named === 1 && newNames.length === 0,
    d.length + ' difference(s)' + (d.length ? ': ' + d.slice(0, 4).map(x => x.path + ' ' + x.kind).join(', ') : '')
    + (newNames.length ? ', ' + newNames.length + ' name(s) a 1.x desk does not fill' : ''));

  // plant:v1-names lifted: toV1 leaves the explicit names in place, and 48's comparison must see it.
  if (process.env.ETIUDA_PLANTS === 'off') { notRun++; console.log('  NOT RUN 48p plant:v1-names (ETIUDA_PLANTS=off)'); }
  else {
    const src = readFileSync(join(HERE, 'v2-to-v1.mjs'), 'utf8');
    const lifted = src.replace(/return text\.replace\([^\n]*\/\* plant:v1-names \*\//, 'return text; }')
      .replace(/from "\.\/([a-z0-9-]+\.mjs)"/g, (_, f) => 'from "' + pathToFileURL(join(HERE, f)).href + '"');
    const P = await import('data:text/javascript,' + encodeURIComponent(lifted));
    const dp = [];
    walk(P.toV1(shipped).catalog, page.window.PB_SAMPLE || {}, '', dp);
    const left = dp.filter(x => x.path !== 'name').length;
    check('48p with the names left as written, 48 names the cards that differ', lifted !== src && left > 0,
      left + ' difference(s)');
  }
}

for (const [label, ok] of scenarioRoundTripChecks()) check(label, ok);

const scenarioPlants = [
  ["v2-scenario-preposition", "v1-to-v2.mjs", 0, "  return text"],
  ["v2-scenario-instrumental", "v1-to-v2.mjs", 0, ""],
  ["v2-scenario-nominative", "v1-to-v2.mjs", 0, "    ;"],
  ["v1-scenario-preposition", "v2-to-v1.mjs", 1, "  return text"],
  ["v1-scenario-instrumental", "v2-to-v1.mjs", 1, ""],
  ["v1-scenario-nominative", "v2-to-v1.mjs", 1, "    ;"],
  ["v1-scenario-clause", "v2-to-v1.mjs", 2, "      const col = requests.map(t => str((t[f] || {})[code]));"],
  ["roundtrip-scenario-clause", "roundtrip.mjs", 3, ""],
  ["roundtrip-scenario-preposition", "roundtrip.mjs", 7, ""],
  ["roundtrip-exported", "roundtrip.mjs", 11, ""],
];
for (const [tag, file, leg, line] of scenarioPlants) {
  if (process.env.ETIUDA_PLANTS === "off") { notRun++; console.log("  NOT RUN plant:" + tag + " (ETIUDA_PLANTS=off)"); continue; }
  const src = readFileSync(join(HERE, file), "utf8");
  const lifted = src.split(/\r?\n/).map(s => s.includes("/* plant:" + tag + " */") ? line : s).join("\n")
    .replace(/from "\.\/([a-z0-9-]+\.mjs)"/g, (_, f) => "from " + JSON.stringify(pathToFileURL(join(HERE, f)).href));
  const P = await import("data:text/javascript," + encodeURIComponent(lifted));
  const verdicts = scenarioRoundTripChecks(P.toV2, P.toV1, P.roundTrip, P.classify);
  check("lifting plant:" + tag + " turns \"" + verdicts[leg][0] + "\" red", !verdicts[leg][1]);
}

const declared = pass + fail + notRun === EXPECTED;
console.log('  ' + pass + '/' + (pass + fail) + ' checks passed' + (notRun ? ', ' + notRun + ' not run' : '')
  + (declared ? '' : ', NOT the declared ' + EXPECTED) + (fail ? '  - ' + fail + ' FAILED' : ''));
/* CAPPED AT 63, ballot 4 of the fourth meeting (2026-09-23): an exit code is read modulo 256 by
   bash and by Linux, so a count used as one read 256 failures as success. 63 keeps a small count
   readable and stays below 78, which is NO VERDICT here. */
process.exitCode = Math.min(fail + (declared ? 0 : 1), 63);
