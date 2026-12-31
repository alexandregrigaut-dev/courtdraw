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
  turns(wanted).forEach((x, i) => { const page = texts(all[i + 1]), words = page.map(t => t.text); for (const w of [`Rotations, set${x.sets.length > 1 ? 's' : ''} ${x.sets.join(' and ')}`, 'S is the setter, Dana.', 'L is the libero, Gus.', ...x.courts.map(c => c.head), ...x.courts.map(c => c.said).filter(Boolean), ...x.courts.flatMap(names)]) assert(words.some(t => t.includes(w)), `"${w}" is not on page ${i + 2}: ${words.join(' | ')}`); });
  same(all.length, 1 + turns(wanted).length, 'pages');
});
test('on paper: names of the rotations have 10 points or more, stay in their place, and everything is on the page; also long names and 4v4', () => {
  for (const [game, formation] of [['volleyball'], ['volleyball_4v4', 'Diamond'], ['volleyball_4v4', 'Square']]) for (const pairs of [0, 1]) for (const count of [6, 9, 14]) {
    let s = team(count, { game, formation, pairs, setters: ['Dana'], rotations: true }); s = T.swap(s, { court: 0 }, count === 14 ? { bench: s.bench.indexOf('Alexander') } : { court: 1 }); s = T.swap(s, { court: 2 }, count === 14 ? { bench: s.bench.indexOf('Charlotte') } : { court: 1 }); const x = turns(s), pages = drawSheet(sheetOf(s), court(), measure).slice(-x.length), what = `${game} ${formation} ${pairs} ${count}`;
    pages.forEach((page, i) => { const list = texts(page); for (const t of list) { const wide = measure(t.text, t.size, t.bold), left = t.end === 'end' ? t.x - wide : t.end === 'middle' ? t.x - wide / 2 : t.x; assert(left > -0.5 && left + wide < PAPER.width + 0.5 && t.y > 5 && t.y < PAPER.height, `${what}: ${t.text}`); }
      for (const c of x[i].courts) for (const n of names(c)) { const mine = list.filter(t => t.bold && t.end === 'middle' && t.size !== 9.5 && (t.text === n || (t.text.endsWith('…') && n.startsWith(t.text.slice(0, -1))))); assert(mine.length === x[i].courts.length && mine.every(t => t.size >= 10), `${what}: ${n}, ${mine.map(t => t.size)}`); }
      for (const a of list) for (const b of list) if (a !== b && Math.abs(a.y - b.y) < 6 && !(a.end || b.end) && a.x < b.x) assert(a.x + measure(a.text, a.size, a.bold) <= b.x + 0.5, `${what}: ${a.text} on ${b.text}`); });
  }
  const page = drawSheet(sheetOf(T.withTurns(T.setText(team(6), 'A<b>\nB&c\nC\nD\nE\nF'), { rotations: true })), court(), measure).at(-1); assert(!page.includes('<b>') && page.includes('A&#60;b&#62;'), 'a name is code'); assert(![...page.matchAll(/(?:fill|stroke)="(#[^"]+)"/g)].some(m => !['#000', '#fff'].includes(m[1])), 'a colour');
});

const only = process.argv[2];
let bad = 0, ran = 0;
const run = tests.filter(t => !only || t.name.includes(only));
const report = (ok, name, e) => { ran++; if (!ok) bad++; console.log(`${ok ? '  ✓' : '  ✗'} ${name}${ok ? '' : '\n      ' + e.message.split('\n').slice(0, 3).join(' ').slice(0, 600)}`); };
for (const t of run.filter(t => !t.only)) try { await t.fn(); report(1, t.name); } catch (e) { report(0, t.name, e); }
process.exit(bad ? 1 : 0);
