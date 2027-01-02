// Match Day: the rotations of a volleyball set, with setter and libero. First the
// rules without a page, then the real page in Chromium and WebKit.
//
// Run: node tests/match-day-rotations.mjs [part of a test name]

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import * as T from '../match-day/teams.mjs';
import { packTeam, unpackTeam } from '../match-day/carry.mjs';
import { rotationsOf } from '../match-day/rotations.mjs';
import { schedule } from '../match-day/schedule.mjs';
import { PAPER, asSvg, drawSheet, pack, readSheet, relabel, sheetOf, unpack, withoutNames } from '../match-day/sheet.mjs';
import { tried } from './lib/why.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const tests = [];
const test = (name, fn, only) => tests.push({ name, fn, only });
function assert(cond, msg) { if (!cond) throw new Error(msg || 'assertion failed'); }
const same = (got, want, what) => assert(JSON.stringify(got) === JSON.stringify(want), `${what}: ${JSON.stringify(got)}, not ${JSON.stringify(want)}`);

const ALL = ['Ana', 'Bea', 'Cleo', 'Dana', 'Ella', 'Finn', 'Gus', 'Hana', 'Ivy', 'Jo', 'Kai', 'Leo', 'Alexander', 'Charlotte'];
const measure = (text, size, bold) => [...text].length * size * (bold ? 0.6 : 0.55);
const court = () => { const [, box, inside] = read('match-day/index.html').match(/<svg data-sport="volleyball" viewBox="([^"]+)"[^>]*>(.*?)<\/svg>/); return { box: box.split(' ').map(Number), inside }; };
const team = (count, { game = 'volleyball', sets = 3, pairs = 0, liberos = [], formation, ...more } = {}) => {
  let s = T.setTime(T.setText(T.setGame(T.fresh(), game), ALL.slice(0, count).join('\n')), { periods: sets, changes: pairs });
  if (formation) s = T.setFormation(s, formation); if (liberos.length) s = T.setLiberos(s, liberos);
  return T.withTurns(s, more);
};
const turns = s => rotationsOf({ ...s, courts: schedule(s).blocks.map(b => b.court) });
const names = c => c.spots.map(p => p.name), at = (c, pos) => c.spots.find(p => p.pos === pos);

test('everybody moves one place with each rotation, P2 becomes the server, and after six all stand as at the start', () => {
  const [first] = turns(team(6)); same(first.courts.map(names), [
    ['Ana', 'Bea', 'Cleo', 'Dana', 'Ella', 'Finn'], ['Bea', 'Cleo', 'Dana', 'Ella', 'Finn', 'Ana'], ['Cleo', 'Dana', 'Ella', 'Finn', 'Ana', 'Bea'],
    ['Dana', 'Ella', 'Finn', 'Ana', 'Bea', 'Cleo'], ['Ella', 'Finn', 'Ana', 'Bea', 'Cleo', 'Dana'], ['Finn', 'Ana', 'Bea', 'Cleo', 'Dana', 'Ella']], 'P1 to P6');
  same(first.courts.map(c => c.head), [1, 2, 3, 4, 5, 6].map(n => `Rotation ${n}`), 'the headings'); same(first.courts.map(c => c.spots.filter(p => p.serves).map(p => [p.pos, p.name])), ['Ana', 'Bea', 'Cleo', 'Dana', 'Ella', 'Finn'].map(n => [['P1', n]]), 'who serves');
  // The way round: from 1 to 6, 6 to 5, 5 to 4, 4 to 3, 3 to 2, and 2 to 1.
  const way = { P1: 'P6', P6: 'P5', P5: 'P4', P4: 'P3', P3: 'P2', P2: 'P1' }; first.courts.forEach((c, k) => { for (const p of c.spots) same(first.courts[(k + 1) % 6].spots.find(q => q.name === p.name).pos, way[p.pos], `${p.name} after rotation ${k + 1}`); });
  same([first.setter, first.libero, first.courts.every(c => !c.note && !c.said && c.spots.every(p => !p.setter && !p.libero))], [null, null, true], 'nothing chosen, nothing said');
});

test('4v4 has four rotations, as a diamond and as a square', () => {
  for (const formation of ['Diamond', 'Square']) { const [x] = turns(team(6, { game: 'volleyball_4v4', formation })); same(x.courts.map(names), [['Ana', 'Bea', 'Cleo', 'Dana'], ['Bea', 'Cleo', 'Dana', 'Ana'], ['Cleo', 'Dana', 'Ana', 'Bea'], ['Dana', 'Ana', 'Bea', 'Cleo']], formation); same(x.rows, formation === 'Diamond' ? [['P4', 'P3', 'P2'], ['P1']] : [['P3', 'P2'], ['P4', 'P1']], `${formation}: the rows`); }
  same(turns(team(6))[0].rows, [['P4', 'P3', 'P2'], ['P5', 'P6', 'P1']], '6v6: the rows, with the net at the top');
});

test('one page for sets with the same six in the same places, and one more for each other six', () => {
  same(turns(team(6)).map(x => x.sets), [[1, 2, 3]], 'nobody on the bench'); const ten = turns(team(10)); same(ten.flatMap(x => x.sets).sort(), [1, 2, 3], 'every set once'); assert(ten.length > 1, 'different sixes');
  for (const x of ten) same(names(x.courts[0]), schedule(team(10)).blocks[x.sets[0] - 1].court, `set ${x.sets}`);
  const s = team(9, { pairs: 1 }), all = turns(s), { blocks } = schedule(s); same(all.length, 3, 'with pairs'); all.forEach((x, i) => { same(x.pairs, blocks[2 * i + 1].pairs.map(p => [p.name, p.out]), `set ${i + 1}`); assert(new RegExp(`^At ${i === 2 ? 8 : 13} points: \\w+ for \\w+`).test(x.words.at(-1)) && /same place/.test(x.words.at(-1)), x.words.at(-1)); });
  same(turns(T.setText(team(6), '')).length, 0, 'no players');
});

test('the setter: marked on every court, in words where the setter stands, and the rotations can begin with P1', () => {
  let s = team(6, { setters: ['Dana'] }), [x] = turns(s); same([x.setter, x.courts.map(c => c.note)], ['Dana', ['P4', 'P3', 'P2', 'P1', 'P6', 'P5'].map(p => `Setter in ${p}`)], 'as they come'); assert(x.courts.every(c => c.spots.filter(p => p.setter).map(p => p.name).join() === 'Dana'), 'marked');
  s = T.withTurns(s, { bySetter: true }); [x] = turns(s); same(x.courts.map(c => c.head), ['P1', 'P6', 'P5', 'P4', 'P3', 'P2'].map(p => `Setter in ${p}`), 'by setter'); same(x.courts.map(c => c.note), ['', '', '', 'The set starts here', '', ''], 'the start'); assert(x.courts.every((c, i) => c.spots.find(p => p.setter).pos === ['P1', 'P6', 'P5', 'P4', 'P3', 'P2'][i]), 'the places'); same(names(x.courts[3]), ['Ana', 'Bea', 'Cleo', 'Dana', 'Ella', 'Finn'], 'the line-up');
  // Without a setter in this set it begins as usual.
  same(turns(team(6, { bySetter: true }))[0].courts.map(c => c.head)[0], 'Rotation 1', 'nobody chosen');
  // Another one in a set where the first one sits; when both play, the one chosen last.
  let two = T.chooseFor(team(10), 'setters', schedule(team(10)).blocks[0].court, 'Ana'); const six = schedule(two).blocks[2].court, other = six.find(n => n !== 'Ana'); two = T.chooseFor(two, 'setters', six, other); same(turns(two).find(y => y.sets.includes(3)).setter, other, 'the last choice'); assert(two.setters.includes('Ana') && two.setters[0] === other, 'both are kept'); same(T.chooseFor(two, 'setters', six, null).setters?.some(n => six.includes(n)) ?? false, false, 'nobody in this set');
});

test('the libero comes in for those the coach has ticked, in the back row only, and does not serve', () => {
  const s = team(7, { liberos: ['Gus'], relieved: ['Cleo', 'Finn'] }), [x] = turns(s);
  same(x.courts.map(c => c.spots.filter(p => p.libero).map(p => [p.pos, p.name, p.for])), [[['P6', 'Gus', 'Finn']], [['P5', 'Gus', 'Finn']], [], [['P6', 'Gus', 'Cleo']], [['P5', 'Gus', 'Cleo']], []], 'where'); same(x.courts.map(c => c.said), ['Gus is in for Finn.', 'Gus is in for Finn.', 'Cleo serves, then Gus comes in.', 'Gus is in for Cleo.', 'Gus is in for Cleo.', 'Finn serves, then Gus comes in.'], 'in words');
  for (const c of x.courts) { same(new Set(names(c)).size, 6, 'somebody twice'); assert(!['P2', 'P3', 'P4'].some(p => at(c, p).libero), 'a libero at the net'); assert(c.spots.find(p => p.serves).name !== 'Gus', 'the libero serves'); }
  // Where the rules allow it, for one of them: the coach says so.
  const [y] = turns(T.withTurns(s, { servedFor: ['Cleo'] })); same(y.courts.map(c => c.said), ['Gus is in for Finn.', 'Gus is in for Finn.', 'Gus serves for Cleo.', 'Gus is in for Cleo.', 'Gus is in for Cleo.', 'Finn serves, then Gus comes in.'], 'serves for one'); same(y.courts[2].spots[0], { pos: 'P1', name: 'Gus', serves: true, setter: false, libero: true, for: 'Cleo' }, 'the server');
  // Without a tick the six starters stand there, and the page says why.
  const [z] = turns(team(7, { liberos: ['Gus'] })); assert(z.courts.every(c => !c.said && !names(c).includes('Gus')), 'without a tick'); assert(!z.words.length, 'the paper is quiet');
});

test('never two liberos at once: with two ticked side by side the one who came to the back first, and the coach is told', () => {
  const [x] = turns(team(7, { liberos: ['Gus'], relieved: ['Bea', 'Cleo'] })); for (const c of x.courts) assert(c.spots.filter(p => p.libero).length < 2 && new Set(names(c)).size === 6, JSON.stringify(c)); same(x.words, ['Bea and Cleo are in the back row together in some rotations. The libero can only be in for one of them.'], 'the words');
  same(x.courts[3].spots.filter(p => p.libero || p.name === 'Bea' || p.name === 'Cleo').map(p => [p.pos, p.name, p.for]), [['P5', 'Gus', 'Bea'], ['P6', 'Cleo', undefined]], 'Bea came first');
  same(turns(team(7, { liberos: ['Gus'], relieved: ['Cleo', 'Finn'] }))[0].words, [], 'opposite each other');
  const [two] = turns(team(8, { liberos: ['Gus', 'Hana'], relieved: ['Cleo', 'Finn'] })); assert(two.courts[0].spots.some(p => p.name === 'Gus') && !two.courts.some(c => names(c).includes('Hana')), 'the first one is drawn'); same(two.words, ['Two liberos: Gus is drawn, Hana can take the same places.'], 'the second one');
});

test('the choices follow the team: names, liberos, another sport; and a state that is not ours is refused', () => {
  const s = team(10, { liberos: ['Gus'], setters: ['Dana'], relieved: ['Cleo', 'Finn'], servedFor: ['Finn'], bySetter: true, rotations: true }); assert(T.isState(s), 'the state');
  const keys = x => ['setters', 'relieved', 'servedFor', 'bySetter', 'rotations'].map(k => x[k]); same(keys(T.setText(s, s.text.replace('Finn', 'Finley'))), [['Dana'], ['Cleo', 'Finley'], ['Finley'], true, true], 'a name corrected'); same(keys(T.setText(s, s.text.replace('Finn\n', ''))), [['Dana'], ['Cleo'], undefined, true, true], 'a name deleted');
  same(keys(T.setLiberos(s, ['Cleo'])), [['Dana'], ['Finn'], ['Finn'], true, true], 'one of them is the libero'); same(keys(T.setLiberos(s, [])), [['Dana'], undefined, undefined, true, true], 'no libero'); same(keys(T.setGame(s, 'volleyball_4v4')), [['Dana'], undefined, undefined, true, true], '4v4'); same(keys(T.setGame(s, '9v9')), Array(5).fill(undefined), 'football');
  for (const g of ['volleyball_4v4', '9v9']) assert(T.isState(T.setGame(s, g)), g); same(T.withTurns(s, { relieved: [] }).servedFor, undefined, 'nobody to serve for');
  for (const bad of [{ setters: ['Nobody'] }, { setters: [] }, { setters: ['Gus'] }, { relieved: ['Gus'] }, { relieved: ['Cleo', 'Cleo'] }, { servedFor: ['Dana'] }, { bySetter: false }, { rotations: 1 }, { setters: 'Dana' }]) assert(!T.isState({ ...s, ...bad }), JSON.stringify(bad)); assert(!T.isState({ ...T.setGame(s, '9v9'), rotations: true }), 'football with rotations');
  // Nothing of it changes who plays when.
  same(schedule(s).blocks, schedule(team(10, { liberos: ['Gus'] })).blocks, 'the plan');
});

test('the link: as before without rotations, to the last letter; with them it carries setter and libero, and initials for names', () => {
  const plain = team(10, { liberos: ['Gus'] }), chosen = T.withTurns(plain, { setters: ['Dana'], relieved: ['Cleo', 'Finn'], servedFor: ['Finn'], bySetter: true }); same(pack(sheetOf(chosen)), pack(sheetOf(plain)), 'not on the sheet, not in the link');
  for (const more of [{}, { setters: ['Dana'] }, { setters: ['Dana', 'Ana'], relieved: ['Cleo', 'Finn'], servedFor: ['Finn'], bySetter: true }]) for (const pairs of [0, 1]) for (const game of ['volleyball', 'volleyball_4v4']) {
    const s = T.setNote(team(10, { game, pairs, liberos: game === 'volleyball' ? ['Gus'] : [], ...more, rotations: true }), 'Ivy', { from: 1 }), x = sheetOf(s), link = pack(x), back = unpack(link), what = `${game} ${pairs} ${JSON.stringify(more)}`; assert(back?.rotations, what); same([rotationsOf(back), readSheet(back), pack(back)], [rotationsOf(x), readSheet(x), link], what);
    const hidden = relabel(x, withoutNames(x.names)); same(rotationsOf(unpack(pack(hidden))), rotationsOf(hidden), `${what}, initials`); assert(!/Dana|Cleo|Finn|Gus/.test(JSON.stringify(hidden)), 'a name'); for (const cut of [link.slice(0, -1), link.slice(0, 20), link.slice(1)]) same(unpack(cut), null, 'cut');
    const there = unpackTeam(packTeam(s)); same([packTeam(there), turns(there), there.rotations], [packTeam(s), turns(s), true], `${what}: to the app`);
  }
  const old = team(10, { liberos: ['Gus'] }); same(unpackTeam(packTeam(old)).setters, undefined, 'without'); same(JSON.parse(Buffer.from(packTeam(old), 'base64url').toString()).length, 15, 'the way to the app is as it was');
});

const texts = page => [...page.matchAll(/<text (?:xml:space="preserve" )?x="([\d.-]+)" y="([\d.-]+)" font-size="([\d.]+)"( font-weight="700")?(?: text-anchor="(\w+)")?[^>]*>([^<]*)</g)].map(m => ({ x: +m[1], y: +m[2], size: +m[3], bold: !!m[4], end: m[5] ?? '', text: m[6] }));
test('on paper: only when the coach wants it, the first sheet stays as it is, and one sheet for each six', () => {
  const plain = team(10, { liberos: ['Gus'], setters: ['Dana'], relieved: ['Cleo', 'Finn'] }), wanted = T.withTurns(plain, { rotations: true }), draw = (s, o) => drawSheet(sheetOf(s), court(), measure, o), one = draw(plain), all = draw(wanted);
  same([one.length, all.length, all[0] === one[0]], [1, 1 + turns(wanted).length, true], 'the pages'); same(draw(wanted, { toFill: true })[0], draw(plain, { toFill: true })[0], 'with lines to fill');
  turns(wanted).forEach((x, i) => { const page = texts(all[i + 1]), words = page.map(t => t.text); for (const w of [`Rotations, set${x.sets.length > 1 ? 's' : ''} ${x.sets.join(' and ')}`, ...(x.setter ? ['S is the setter, Dana.'] : []), 'L is the libero, Gus.', ...x.courts.map(c => c.head), ...x.courts.map(c => c.said).filter(Boolean), ...x.courts.flatMap(names)]) assert(words.some(t => t.includes(w)), `"${w}" is not on page ${i + 2}: ${words.join(' | ')}`); });
  same(all.length, 1 + turns(wanted).length, 'pages');
});
test('on paper: names of the rotations have 10 points or more, stay in their place, and everything is on the page; also long names and 4v4', () => {
  for (const [game, formation] of [['volleyball'], ['volleyball_4v4', 'Diamond'], ['volleyball_4v4', 'Square']]) for (const pairs of [0, 1]) for (const count of [6, 9, 14]) {
    let s = team(count, { game, formation, pairs, setters: ['Dana'], rotations: true }); s = T.swap(s, { court: 0 }, count === 14 ? { bench: s.bench.indexOf('Alexander') } : { court: 1 }); s = T.swap(s, { court: 2 }, count === 14 ? { bench: s.bench.indexOf('Charlotte') } : { court: 1 }); const x = turns(s), pages = drawSheet(sheetOf(s), court(), measure).slice(-x.length), what = `${game} ${formation} ${pairs} ${count}`;
    pages.forEach((page, i) => { const list = texts(page); for (const t of list) { const wide = measure(t.text, t.size, t.bold), left = t.end === 'end' ? t.x - wide : t.end === 'middle' ? t.x - wide / 2 : t.x; assert(left > -0.5 && left + wide < PAPER.width + 0.5 && t.y > 5 && t.y < PAPER.height, `${what}: ${t.text}`); }
      for (const c of x[i].courts) for (const n of names(c)) { const mine = list.filter(t => t.bold && t.end === 'middle' && !/^P\d/.test(t.text) && (t.text === n || (t.text.endsWith('…') && n.startsWith(t.text.slice(0, -1))))); assert(mine.length === x[i].courts.length && mine.every(t => t.size >= 10), `${what}: ${n}, ${mine.map(t => t.size)}`); }
      for (const a of list) for (const b of list) if (a !== b && Math.abs(a.y - b.y) < 6 && !(a.end || b.end) && a.x < b.x) assert(a.x + measure(a.text, a.size, a.bold) <= b.x + 0.5, `${what}: ${a.text} on ${b.text}`); });
  }
  const page = drawSheet(sheetOf(T.withTurns(T.setText(team(6), 'A<b>\nB&c\nC\nD\nE\nF'), { rotations: true })), court(), measure).at(-1); assert(!page.includes('<b>') && page.includes('A&#60;b&#62;'), 'a name is code'); assert(![...page.matchAll(/(?:fill|stroke)="(#[^"]+)"/g)].some(m => !['#000', '#fff'].includes(m[1])), 'a colour');
});

// ── The page ─────────────────────────────────────────────────────────────────
const require = createRequire(import.meta.url);
function loadPlaywright() {
  for (const id of ['playwright', 'playwright-core', '/opt/node-tools/node_modules/playwright/index.js', '/opt/node22/lib/node_modules/playwright/index.js']) try { return require(id); } catch { /* try next */ }
  throw new Error('Playwright not found. Install it:  npm i -g playwright');
}
const pw = loadPlaywright(), MIME = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png' };
const srv = http.createServer((q, r) => {
  let p = decodeURIComponent(new URL(q.url, 'http://x').pathname); if (p.endsWith('/')) p += 'index.html';
  const f = path.join(ROOT, p); if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'text/plain' }); fs.createReadStream(f).pipe(r);
});
await new Promise(r => srv.listen(0, '127.0.0.1', r));
const BASE = `http://127.0.0.1:${srv.address().port}`;
async function open(b, [width, height] = [390, 664], to = '/match-day/?sport=volleyball') {
  const phone = width < 900, ctx = await b.newContext({ viewport: { width, height }, hasTouch: phone, isMobile: phone, serviceWorkers: 'block' });
  await ctx.addInitScript(no => { if (!localStorage.getItem('courtdraw_privacy_choice')) localStorage.setItem('courtdraw_privacy_choice', no); }, JSON.stringify({ v: 1, choice: 'no', at: new Date().toISOString() }));
  await ctx.route(u => u.origin !== BASE, r => r.abort());
  const p = await ctx.newPage(); p.errors = []; p.on('pageerror', e => p.errors.push(e.message)); p.setDefaultTimeout(8000); await p.goto(BASE + to); return { ctx, p };
}
const planOf = async (p, n, libero) => { await p.fill('#names', ALL.slice(0, n).join('\n')); if (libero) await p.selectOption('#libero-1', libero); if (p.viewportSize().width < 900) await p.click('.steps [data-go="plan"]'); await p.waitForFunction(() => document.querySelector('#making').hidden && document.querySelectorAll('#changes .to-turns').length > 0); };
const board = (p, k, box = '#turns') => p.$eval(`${box} figure:nth-child(${k})`, e => [e.querySelector('figcaption b').textContent, e.querySelector('figcaption small')?.textContent ?? '', [...e.querySelectorAll('li')].map(li => li.textContent.replace(/\s+/g, ' ').trim()), e.querySelector(':scope > p')?.textContent ?? '']);

test('each set opens its rotations: setter, libero, what is ticked counts at once, undo and reload', async b => {
  const { ctx, p } = await open(b); await planOf(p, 10, 'Gus'); same(await p.$$eval('.to-turns', all => all.map(e => [e.textContent, e.getAttribute('aria-label'), e.getAttribute('aria-expanded')])), [1, 2, 3].map(n => ['Rotations', `Rotations, set ${n}`, 'false']), 'the buttons'); assert(!await p.isVisible('#turns-panel'), 'open at the start');
  await p.click('[data-turns="0"]'); same([await p.$$eval('#turns figure', all => all.length), await board(p, 2)], [6, ['Rotation 2', '', ['P1 serves Bea', 'P2 Cleo', 'P3 Dana', 'P4 Ella', 'P5 Finn', 'P6 Ana'], '']], 'the starters'); same([await p.isVisible('#begin'), await p.isVisible('#served-box'), await p.isVisible('#no-libero'), await p.isChecked('#rotations')], [false, false, false, false], 'what is not there yet');
  await p.selectOption('#setter', 'Dana'); same([(await board(p, 1)).slice(0, 2), await p.textContent('#say')], [['Rotation 1', 'Setter in P4'], 'Dana is the setter.'], 'the setter'); await p.check('[name="begin"][value="setter"]'); same([(await board(p, 1)).slice(0, 3), (await board(p, 4)).slice(0, 2)], [['Setter in P1', '', ['P1 serves S Dana', 'P2 Ella', 'P3 Finn', 'P4 Ana', 'P5 Bea', 'P6 Cleo']], ['Setter in P4', 'The set starts here']], 'by setter'); await p.check('[name="begin"][value="start"]');
  same([await p.textContent('#relieved-words'), await p.$$eval('#relieved input', all => all.map(e => e.value))], ['In the back row Gus comes in for', ['Ana', 'Bea', 'Cleo', 'Dana', 'Ella', 'Finn']], 'only the six'); await p.check('#relieved [value="Cleo"]'); await p.check('#relieved [value="Finn"]'); same([await board(p, 1), (await board(p, 3))[3], await p.textContent('#turn-marks')], [['Rotation 1', 'Setter in P4', ['P1 serves Ana', 'P2 Bea', 'P3 Cleo', 'P4 S Dana', 'P5 Ella', 'P6 L Gus'], 'Gus is in for Finn.'], 'Cleo serves, then Gus comes in.', 'S is the setter, Dana. L is the libero, Gus. The dark place serves.'], 'the libero');
  await p.selectOption('#served', 'Cleo'); same((await board(p, 3))[3], 'Gus serves for Cleo.', 'the serve'); await p.click('#undo'); same([(await board(p, 3))[3], await p.inputValue('#served')], ['Cleo serves, then Gus comes in.', ''], 'undo');
  const plan = await p.$$eval('#changes .row', all => all.map(e => e.textContent)); await p.click('[data-turns="1"]'); same([await p.$$eval('#changes > li', all => all.map(e => !!e.querySelector('#turns-panel'))), await p.getAttribute('[data-turns="0"]', 'aria-expanded')], [[false, true, false], 'false'], 'one at a time'); await p.click('#changes li:nth-child(2) .row'); same([await p.isVisible('#turns-panel'), await p.isVisible('#block-panel')], [false, true], 'the court to swap'); same(await p.$$eval('#changes .row', all => all.map(e => e.textContent)), plan, 'who plays when');
  await p.reload(); await p.waitForFunction(() => document.querySelectorAll('.to-turns').length); await p.click('[data-turns="0"]'); same([await p.inputValue('#setter'), await p.$$eval('#relieved :checked', all => all.map(e => e.value))], ['Dana', ['Cleo', 'Finn']], 'after a reload'); assert(!p.errors.length, p.errors.join()); await ctx.close();
}, 'browser');

test('with the keyboard, without a libero, in pairs, and gone in other sports', async b => {
  const { ctx, p } = await open(b, [1280, 800]); await planOf(p, 9); await p.check('#pairs'); await p.waitForFunction(() => document.querySelectorAll('#changes li').length === 6); same(await p.$$eval('#changes li', all => all.map(e => !!e.querySelector('.to-turns'))), [true, false, true, false, true, false], 'only where a set starts');
  await p.focus('[data-turns="2"]'); await p.keyboard.press('Enter'); assert(await p.isVisible('#turns') && await p.isVisible('#no-libero') && !await p.isVisible('#relieved-box'), 'without a libero'); assert(/^At 13 points: \w+ for \w+/.test(await p.textContent('#turn-words')), await p.textContent('#turn-words')); same(await p.evaluate(() => document.activeElement.dataset.turns), '2', 'the focus');
  await p.keyboard.press('Tab'); same(await p.evaluate(() => document.activeElement.id), 'setter', 'the next place'); const six = await p.$$eval('#setter option', all => all.map(e => e.textContent)); same(six.length, 7, 'nobody or one of six');
  await p.uncheck('#pairs'); await p.check('[name="sport"][value="football"]'); await p.waitForFunction(() => document.querySelector('#making').hidden); same([await p.$$eval('.to-turns', all => all.length), await p.isVisible('#turns-panel')], [0, false], 'football'); assert(!p.errors.length, p.errors.join()); await ctx.close();
}, 'browser');

test('print, picture and link have the rotations only when the coach adds them; the link hides the names here too', async (b, engine) => {
  const { ctx, p } = await open(b); await planOf(p, 10, 'Gus'); const pages = async format => ((await p.pdf({ format })).toString('latin1').match(/\/Type\s*\/Page\b/g) || []).length; if (engine === 'chromium') same(await pages('A4'), 1, 'before'); await p.click('[data-turns="0"]'); await p.selectOption('#setter', 'Dana'); await p.check('#relieved [value="Cleo"]'); await p.check('#rotations'); same(await p.textContent('#say'), 'The sheet has a page with the rotations of each set.', 'in words');
  if (engine === 'chromium') for (const f of ['A4', 'Letter']) same(await pages(f), 4, f);
  await p.evaluate(() => { const real = HTMLCanvasElement.prototype.toBlob; HTMLCanvasElement.prototype.toBlob = function (done, ...rest) { window.size = [this.width, this.height]; return real.call(this, done, ...rest); }; navigator.canShare = () => true; navigator.share = async x => { if (x.url) window.sent = x.url; else window.file = x.files[0].size; }; }); await p.click('#picture'); await p.waitForFunction(() => window.file); const [w, h] = await p.evaluate(() => window.size); assert(h > 3 * w && w * h <= 16.7e6, `${w} x ${h}`);
  await p.click('#share'); await p.click('#no-names'); await p.waitForFunction(() => window.sent); const link = await p.evaluate(() => window.sent), other = await open(b, [320, 568], link.slice(link.indexOf('/match-day/'))), q = other.p; same(await q.$$eval('#shared-turns h3', all => all.map(e => e.textContent)), ['Rotations, set 1', 'Rotations, set 2', 'Rotations, set 3'], 'the sets'); same(await q.$$eval('#shared-turns figure', all => all.length), 18, 'the courts');
  assert(!/Dana|Cleo|Gus/.test(await q.textContent('#shared')) && /S is the setter/.test(await q.textContent('#shared-turns')), 'names in the link'); assert(await q.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'too wide'); if (engine === 'chromium') same(((await q.pdf({ format: 'A4' })).toString('latin1').match(/\/Type\s*\/Page\b/g) || []).length, 4, 'the paper of the link'); assert(!p.errors.length && !q.errors.length, [...p.errors, ...q.errors].join()); await other.ctx.close(); await ctx.close();
}, 'browser');

test('a name of up to eight letters stays in one line, on the plan and in the link; on a narrow phone one large court in a row, on a computer two', async b => {
  const LONG = ['Emma', 'Mohammed', 'Gwendoly', 'Samantha', 'William', 'Hannah', 'Charlotte', 'Michelle', 'Maximiliane', 'Jo'], SHORT = ['Emma', 'Wendy', 'Maria', 'Dana', 'Ella', 'Finn', 'Gus', 'Hana', 'Ivy', 'Jo'];
  const look = (p, box) => p.$eval(box, e => ({ columns: getComputedStyle(e).gridTemplateColumns.split(' ').length, broken: [...new Set([...e.querySelectorAll('li b')].filter(x => { const r = document.createRange(); r.selectNodeContents(x); return new Set([...r.getClientRects()].map(c => Math.round(c.top))).size > 1 && [...x.textContent].length <= 8; }).map(x => x.textContent))], small: Math.min(...[...e.querySelectorAll('li b')].map(x => parseFloat(getComputedStyle(x).fontSize))), wide: document.documentElement.scrollWidth - innerWidth }));
  for (const [w, big] of [[320], [320, true], [360], [375], [390], [390, true], [430], [540], [820], [1280], [1440]]) for (const names of [LONG, SHORT]) {
    const { ctx, p } = await open(b, [w, 800]), what = `${w}${big ? ' large' : ''}, ${names[1]}`; if (big) await p.addStyleTag({ content: 'html { font-size: 150%; }' }); await p.fill('#names', names.join('\n')); await p.selectOption('#libero-1', 'Jo'); if (w < 900) await p.click('.steps [data-go="plan"]'); await p.waitForFunction(() => document.querySelector('#making').hidden && document.querySelector('.to-turns')); await p.click('.to-turns'); await p.evaluate(() => document.fonts.ready);
    const x = await look(p, '#turns'); same([x.broken, x.wide], [[], 0], what); assert(x.small >= 12, `${what}: ${x.small}px`); if (w < 390 || (w < 500 && names === LONG)) same(x.columns, 1, `${what}: columns`); if ((w === 390 && !big && names === SHORT) || (w >= 1280 && names === LONG)) same(x.columns, 2, `${what}: columns`);
    if (w < 400 && !big && names === LONG) { await p.check('#rotations'); await p.evaluate(() => { navigator.canShare = () => true; navigator.share = async x => { window.sent = x.url; }; }); await p.click('#share'); await p.click('#with-names'); await p.waitForFunction(() => window.sent); const link = await p.evaluate(() => window.sent), q = await ctx.newPage(); await q.goto(BASE + link.slice(link.indexOf('/match-day/'))); const y = await look(q, '#shared-turns .turns'); same([y.broken, y.columns, y.wide], [[], 1, 0], `${what}: the link`); }
    assert(!p.errors.length, p.errors.join()); await ctx.close();
  }
}, 'browser');

test('phones, tablet, computer, the open Duo and large text: nothing too wide, no name out of its place, everything large enough for a finger', async b => {
  for (const [w, h, big, game] of [[320, 568], [320, 568, true], [390, 664], [540, 720], [820, 1180], [1280, 800], [320, 568, false, 'volleyball_4v4'], [390, 664, true, 'volleyball_4v4']]) {
    const { ctx, p } = await open(b, [w, h]), what = `${w} ${big ? 'large ' : ''}${game ?? ''}`; if (big) await p.addStyleTag({ content: 'html { font-size: 150%; }' }); if (game) await p.check(`[name="size"][value="${game}"]`);
    await p.fill('#names', [...ALL.slice(-2), ...ALL.slice(0, 8)].join('\n')); if (!game) await p.selectOption('#libero-1', 'Gus'); if (w < 900) await p.click('.steps [data-go="plan"]'); await p.waitForFunction(() => document.querySelector('#making').hidden && document.querySelector('.to-turns')); await p.click('.to-turns'); await p.selectOption('#setter', 'Charlotte'); if (!game) for (const n of ['Alexander', 'Bea']) await p.check(`#relieved [value="${n}"]`);
    const seen = await p.evaluate(() => ({ wide: document.documentElement.scrollWidth - innerWidth, small: [...document.querySelectorAll('#turns-panel select, #turns-panel label:not(.sub), .to-turns')].filter(e => e.offsetParent && e.getBoundingClientRect().height < 43.5).map(e => e.textContent), out: [...document.querySelectorAll('#turns li')].filter(li => { const a = li.getBoundingClientRect(); return [...li.querySelectorAll('small, i, b')].flatMap(c => [...c.childNodes].filter(n => n.nodeType === 3)).some(c => { const r = document.createRange(); r.selectNodeContents(c); return [...r.getClientRects()].some(x => x.width > 1 && (x.left < a.left - 1 || x.right > a.right + 1 || x.bottom > a.bottom + 1)); }); }).map(li => li.textContent), columns: getComputedStyle(document.querySelector('#turns')).gridTemplateColumns.split(' ').length }));
    same([seen.wide, seen.small, seen.out], [0, [], []], what); assert(w < 400 ? seen.columns === 1 : seen.columns <= 3, `${what}: ${seen.columns} columns`); assert(!p.errors.length, p.errors.join()); await ctx.close();
  }
}, 'browser');

const only = process.argv[2];
let bad = 0, ran = 0;
const run = tests.filter(t => !only || t.name.includes(only));
const report = (ok, name, e) => { ran++; if (!ok) bad++; console.log(`${ok ? '  ✓' : '  ✗'} ${name}${ok ? '' : '\n      ' + e.message.split('\n').slice(0, 3).join(' ').slice(0, 600)}`); };
for (const t of run.filter(t => !t.only)) try { await t.fn(); report(1, t.name); } catch (e) { report(0, t.name, e); }
for (const engine of run.some(t => t.only) ? (process.env.ENGINES || 'chromium,webkit').split(',') : []) {
  let b;
  try { b = await pw[engine].launch(); } catch (e) { if (process.env.CI) { report(0, engine, e); } else console.log(`  – ${engine} is not here`); continue; }
  for (const t of run.filter(t => t.only)) try { await tried(t, engine, b, b, engine); report(1, `${engine}: ${t.name}`); } catch (e) { report(0, `${engine}: ${t.name}`, e); }
  await b.close();
}
srv.close();
console.log(`\n${ran - bad}/${ran} passed`);
process.exit(bad ? 1 : 0);
