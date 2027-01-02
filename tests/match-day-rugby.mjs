// Match Day: rugby union, with 15, 10 and 7. In the front row stand only players with
// the tick of the coach, in every plan, after every swap and every change of the list.
// First the rules without a page, then the real page in Chromium and WebKit.
//
// Run: node tests/match-day-rugby.mjs [part of a test name]

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import * as T from '../match-day/teams.mjs';
import { packTeam, unpackTeam } from '../match-day/carry.mjs';
import { blocksOf, schedule, settle, swapInBlock } from '../match-day/schedule.mjs';
import { PAPER, asSvg, drawSheet, pack, readSheet, relabel, sheetOf, unpack, withoutNames } from '../match-day/sheet.mjs';
import { tried } from './lib/why.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const tests = [];
const test = (name, fn, only) => tests.push({ name, fn, only });
function assert(cond, msg) { if (!cond) throw new Error(msg || 'assertion failed'); }
const same = (got, want, what) => assert(JSON.stringify(got) === JSON.stringify(want), `${what}: ${JSON.stringify(got)}, not ${JSON.stringify(want)}`);

const ALL = ['Max', 'Leo', 'Ava', 'Sam', 'Noah', 'Mia', 'Eli', 'Zoe', 'Finn', 'Ruby', 'Jack', 'Isla', 'Theo', 'Lily', 'Oscar', 'Emma', 'Hugo', 'Ella', 'Alexander', 'Charlotte', 'Benjamin', 'Tom', 'Kim', 'Bo'];
const measure = (text, size, bold) => [...text].length * size * (bold ? 0.6 : 0.55);      // a little wider than Helvetica
const court = () => { const [, box, inside] = read('match-day/index.html').match(/<svg data-sport="rugby_union" viewBox="([^"]+)"[^>]*>(.*?)<\/svg>/); return { box: box.split(' ').map(Number), inside }; };
const isTrained = (s, name) => T.rolesOf(s, name).length > 0, ROLE = ['prop', 'hooker', 'prop'];
const SIZES = { rugby_15: 15, rugby_10: 10, rugby_7: 7 };
// ticks: the names with a tick, or how many of the last ones in the list.
const ticked = (s, name, role = 'both', yes = true) => (role === 'both' ? ['prop', 'hooker'] : [role]).reduce((x, r) => T.setTick(x, name, r, yes), s);
const team = (count, ticks = [], { game = 'rugby_15', time = {}, free = false, role = 'both' } = {}) => {
  let s = T.setTime(T.setText(T.setGame(T.fresh(), game), ALL.slice(0, count).join('\n')), time);
  for (const name of typeof ticks === 'number' ? ALL.slice(count - ticks, count) : ticks) s = ticked(s, name, role);
  return free ? T.setUncontested(s, true) : s;
};
// The rule itself, for a state and its whole plan: nobody without a tick in front, a place
// stays empty there only when nobody who is there has one, and nobody is there twice.
// How many of the three places these players can fill, tried in every way.
const most = (s, who) => { const can = who.map(n => T.rolesOf(s, n)).filter(r => r.length); let top = 0; (function go(i, used, k) { top = Math.max(top, k); if (i < 3 && top < 3) { go(i + 1, used, k); can.forEach((r, j) => { if (!used.includes(j) && r.includes(ROLE[i])) go(i + 1, [...used, j], k + 1); }); } })(0, [], 0); return top; };
const holds = (s, what) => {
  assert(T.isState(s), `${what}: no state`); if (s.uncontested) return;
  for (const [b, x] of [{ court: s.court, bench: s.bench }, ...schedule(s).blocks].entries()) {
    const front = x.court.slice(0, 3), on = x.court.filter(Boolean), out = [...x.court.slice(3).filter(Boolean), ...x.bench]; assert(new Set([...on, ...x.bench]).size === on.length + x.bench.length, `${what}, ${b}: somebody twice`);
    front.forEach((n, i) => assert(n === null || T.rolesOf(s, n).includes(ROLE[i]), `${what}, ${b}: ${n} at ${i + 1}, ticked: ${T.rolesOf(s, n).join() || 'nothing'}`)); same(front.filter(Boolean).length, most(s, [...on, ...x.bench]), `${what}, ${b}: how many stand in front`);
    assert(!x.court.slice(3).includes(null) || !x.bench.length, `${what}, ${b}: an empty place behind the front row`);
  }
};

test('the places: 15 near the ones of the board, 1 to 10 and 1 to 7, the front row first', () => {
  const board = createRequire(import.meta.url)('../src/sports-config.js').getDefaultTokens('rugby_union').filter(t => t.team === 'blue');
  for (const [pos, x, y] of T.spotsOf(team(15))) { const b = board.find(t => t.label === pos).pct; assert(Math.hypot(x - b[0] * 1000, y - b[1] * 600) < 20, pos); }
  for (const [game, n] of Object.entries(SIZES)) { same(T.spotsOf({ game, formation: '' }).map(x => x[0]), Array.from({ length: n }, (_, i) => `${i + 1}`), game); same(T.linesOf({ game, formation: '' }).slice(0, 4).join(''), n > 7 ? 'RHRP' : 'RHRB', `${game}: the line`); }
});

test('no tick comes from the app: a new team has none, and three places are empty', () => {
  for (const game of Object.keys(SIZES)) { const s = team(20, [], { game }); same([s.trained, s.uncontested, s.court.slice(0, 3), s.court.slice(3).includes(null), s.bench.length], [undefined, undefined, [null, null, null], false, 20 - SIZES[game] + 3], game); holds(s, game); same(schedule(s).words[0], 'Front row: 2 props and 1 hooker are missing. Those places stay empty. Tick 3 more players, or choose Uncontested scrums.', 'the words'); }
});

// ── The two faults of the first evening ──────────────────────────────────────
const SHIRTS = n => Array.from({ length: n }, (_, i) => `N${i + 1}`), typed = (n, game = 'rugby_15') => T.setText(T.setGame(T.fresh(), game), SHIRTS(n).join('\n')), at = (s, from, to) => s.court.slice(from - 1, to).map(n => n ?? '-').join(' ');

test('as typed: name n stands at shirt n, from the start and after each tick, and with uncontested scrums', () => {
  let s = typed(22); const rest = SHIRTS(15).slice(3).join(' '); same([at(s, 1, 3), at(s, 4, 15), s.bench], ['- - -', rest, ['N1', 'N2', 'N3', ...SHIRTS(22).slice(15)]], 'before any tick');
  for (const [name, role, front] of [['N1', 'prop', 'N1 - -'], ['N2', 'hooker', 'N1 N2 -'], ['N3', 'prop', 'N1 N2 N3'], ['N16', 'prop', 'N1 N2 N3'], ['N17', 'hooker', 'N1 N2 N3']]) { s = T.setTick(s, name, role, true); same([at(s, 1, 3), at(s, 4, 15)], [front, rest], `${name} ${role}`); }
  const free = T.setUncontested(s, true); same([free.court, free.bench], [SHIRTS(15), SHIRTS(22).slice(15)], 'uncontested'); same(T.setUncontested(free, false), s, 'contested again'); same(T.setUncontested(typed(22), true).court, SHIRTS(15), 'uncontested without a tick');
  s = T.setTick(s, 'N3', 'prop', false); same([at(s, 1, 3), at(s, 4, 15), s.bench[0]], ['N1 N2 N16', rest, 'N3'], 'N3 has no tick: N16 comes, nobody else moves'); s = T.setTick(s, 'N16', 'prop', false); same(at(s, 1, 15), `N1 N2 - ${rest}`, 'nobody is there'); s = T.setTick(s, 'N8', 'prop', true); same(at(s, 1, 15), `N1 N2 N8 ${rest.replace('N8', 'N3')}`, 'N8 goes in front, N3 to 8');
});

test('as typed, all sizes, 13 to 23 players, any ticks in any order: only who must stand elsewhere does', () => {
  let seed = 23; const pick = n => { seed = (seed * 48271) % 2147483647; return seed % n; };
  for (const [game, size] of Object.entries(SIZES)) for (let n = 13; n <= 23; n++) for (let i = 0; i < 12; i++) {
    let s = typed(n, game); const what = `${game}, ${n}, ${i}`, all = [];
    for (let k = 1 + pick(9); k > 0; k--) { const t = [`N${1 + pick(pick(2) ? 3 : n)}`, ['prop', 'hooker'][pick(2)], pick(5) > 0]; all.push(t); s = T.setTick(s, ...t); holds(s, what); }
    const front = s.court.slice(0, 3), away = s.names.filter((name, j) => j > 2 && j < size && s.court[j] !== name); assert(away.every(name => front.includes(name)), `${what}: ${away} moved without need: ${s.court}`);
    // Nobody leaves shirt 4 or higher when somebody beside the pitch could have come.
    for (const name of away) assert(!s.bench.some(x => T.rolesOf(s, x).includes(ROLE[front.indexOf(name)])), `${what}: ${name} for nothing`);
    front.forEach((name, j) => { const own = `N${j + 1}`; if (T.rolesOf(s, own).includes(ROLE[j])) assert(name === own || front.includes(own), `${what}: ${own} is not at ${j + 1}`); });
    const other = all.reduceRight((x, [name]) => T.rolesOf(s, name).reduce((y, r) => T.setTick(y, name, r, true), x), typed(n, game)); same([other.court, other.bench], [s.court, s.bench], `${what}: the order of the ticks`); const free = T.setUncontested(s, true), plain = SHIRTS(n).slice(0, size); same([free.court.filter(Boolean).sort(), T.setUncontested(free, false)], [[...plain].sort(), s], `${what}: uncontested, the same players`); if (!plain.some((name, j) => j > 2 && T.rolesOf(s, name).length)) same(free.court.filter((name, j) => j > 2 && name !== null && name !== plain[j] && !T.rolesOf(s, name).length), [], `${what}: nobody moves for nothing`);
  }
});

test('once the coach has moved somebody his line-up stays, and a tick changes only what must change', () => {
  let s = ticked(ticked(ticked(typed(22), 'N1', 'prop'), 'N2', 'hooker'), 'N3', 'prop'); s = T.swap(s, { court: 9 }, { court: 12 }); const own = [...s.court]; same([own[9], own[12]], ['N13', 'N10'], 'his swap');
  for (const [name, role] of [['N16', 'prop'], ['N17', 'hooker'], ['N5', 'prop'], ['N1', 'hooker']]) { s = T.setTick(s, name, role, true); same(s.court, own, `${name} ${role}: nothing moves`); }
  s = T.setTick(s, 'N3', 'prop', false); same(s.court, own.map(n => (n === 'N3' ? 'N16' : n)), 'only the place of N3'); same(s.bench[0], 'N3', 'N3 waits'); s = T.setText(s, `${s.text}\nNew`); same([s.court[9], s.court[12], s.bench.at(-1)], ['N13', 'N10', 'New'], 'a new name goes to the bench'); const free = T.setUncontested(s, true); same(free.court, s.court, 'uncontested: his line-up stays'); same(T.setUncontested(free, false).court, s.court, 'and back');
});

test('the list: typed letter by letter, a name in the middle, another size, another sport and back', () => {
  let s = T.setGame(T.fresh(), 'rugby_15'); const text = SHIRTS(18).join('\n'); for (let i = 1; i <= text.length; i++) s = T.setText(s, text.slice(0, i)); same([s.court, s.bench], [typed(18).court, typed(18).bench], 'letter by letter'); s = T.setText(s, text.replace('N7', 'Tom\nN7')); same([s.court[6], s.court[7]], ['Tom', 'N7'], 'one more in the middle');
  const ticks = ticked(ticked(typed(18), 'N1', 'prop'), 'N2', 'hooker'); for (const [game, size] of Object.entries(SIZES)) same(at(T.setGame(ticks, game), 1, size), `N1 N2 - ${SHIRTS(size).slice(3).join(' ')}`, game);
  same(T.setGame(typed(18), '9v9').court, SHIRTS(9), 'to football'); same(T.setGame(T.setGame(typed(18), '9v9'), 'rugby_15').court, typed(18).court, 'and back');
});

test('a prop is never at 2 and a hooker never at 1 or 3: the example, and every squad with late, early and swaps', () => {
  let s = typed(22); for (const [name, role] of [['N1', 'prop'], ['N2', 'hooker'], ['N3', 'prop'], ['N16', 'prop'], ['N17', 'hooker']]) s = T.setTick(s, name, role, true);
  const fronts = schedule(s).blocks.map(b => b.court.slice(0, 3)); assert(fronts.every(f => ['N2', 'N17'].includes(f[1]) && [f[0], f[2]].every(n => ['N1', 'N3', 'N16'].includes(n))), JSON.stringify(fronts)); assert(new Set(fronts.map(f => f[1])).size === 2, 'both hookers play');
  let seed = 7, changed = 0; const pick = n => { seed = (seed * 48271) % 2147483647; return seed % n; };
  for (const game of Object.keys(SIZES)) for (let n = 13; n <= 23; n++) for (let i = 0; i < 6; i++) {
    s = typed(n, game); for (const name of s.names) if (pick(3) === 0) s = ticked(s, name, ['prop', 'hooker', 'both'][pick(3)]); const part = s.minutes / (s.changes + 1), what = `${game}, ${n}, ${i}`; holds(s, what);
    for (let j = pick(4); j > 0; j--) s = T.setNote(s, s.names[pick(n)], pick(2) ? { from: (1 + pick(2)) * part } : { to: (1 + pick(3)) * part }); holds(s, `${what}, late and early`);
    for (let j = 0; j < 12; j++) { const b = pick(blocksOf(s)), x = schedule(s).blocks[b], next = swapInBlock(s, b, { court: pick(3) }, pick(2) && x.bench.length ? { bench: pick(x.bench.length) } : { court: 3 + pick(4) }); if (next !== s) changed++; s = next; holds(s, `${what}, swap ${j}`); }
  }
  assert(changed > 200, `${changed} swaps`);
});

test('the line says which one is missing', () => {
  const say = (list, note = x => x) => schedule(note(list.reduce((s, [name, role]) => T.setTick(s, name, role, true), typed(22)))).words[0] ?? '', P1 = ['N1', 'prop'], H = ['N2', 'hooker'], P3 = ['N3', 'prop'];
  same([say([]), say([P1, P3]), say([P1, H]), say([H]), say([P1]), say([P1, H, P3])], ['Front row: 2 props and 1 hooker are missing. Those places stay empty. Tick 3 more players, or choose Uncontested scrums.', 'Front row: 1 hooker is missing. That place stays empty. Tick one more player, or choose Uncontested scrums.', 'Front row: 1 prop is missing. That place stays empty. Tick one more player, or choose Uncontested scrums.', 'Front row: 2 props are missing. Those places stay empty. Tick 2 more players, or choose Uncontested scrums.', 'Front row: 1 prop and 1 hooker are missing. Those places stay empty. Tick 2 more players, or choose Uncontested scrums.', ''], 'words');
  same(say([P1, H, P3], s => T.setNote(s, 'N2', { to: 25 })), "Front row: 1 hooker is missing from 25'. That place stays empty. Tick one more player, or choose Uncontested scrums.", 'the hooker leaves'); same(say([P1, H, P3], s => T.setNote(T.setNote(s, 'N2', { from: 25 }), 'N3', { to: 25 })), "Front row: 1 prop is missing from 25', 1 hooker is missing at the start. That place stays empty. Tick one more player, or choose Uncontested scrums.", 'one after the other');
});

test('what was saved or sent with the one tick of before opens as both', () => {
  const s = ticked(ticked(ticked(typed(18), 'N1'), 'N2'), 'N3'), old = { ...s, trained: ['N1', 'N2', 'N3'], court: ['N1', 'N2', 'N3', 'N13', 'N14', 'N15', ...SHIRTS(12).slice(3)], bench: ['N16', 'N17', 'N18'] }; same([Object.keys(s).filter(k => /only/.test(k)), T.isState(T.complete(old)), T.rolesOf(old, 'N2')], [[], true, ['prop', 'hooker']], 'saved'); holds(old, 'old');
  // As text, written by the version of the first evening: its last two parts are the ticks and the scrums.
  const parts = [1, 'rugby_15', '', old.names, 0, old.court.map(n => old.names.indexOf(n)), [15, 16, 17], [2, 25, 1], 0, -1, [], [], 0, [0, 1, 2], 0], there = unpackTeam(btoa(JSON.stringify(parts)).replace(/=+$/, '')); same([there.court, there.names.map(n => T.rolesOf(there, n).length)], [old.court, old.names.map((_, i) => (i < 3 ? 2 : 0))], 'to the app');
  let one = typed(18); for (const [name, role] of [['N1', 'prop'], ['N2', 'hooker'], ['N3', 'prop'], ['N17', 'hooker'], ['N17', 'prop']]) one = T.setTick(one, name, role, true); same(Object.entries(unpackTeam(packTeam(one))).sort(), Object.entries(one).sort(), 'prop, hooker and both to the app'); same([one.onlyProp, one.onlyHooker], [['N1', 'N3'], ['N2']], 'who has only one'); for (const bad of [{ onlyProp: [] }, { onlyProp: ['N9'] }, { onlyProp: ['N2'] }, { onlyHooker: ['N2', 'N2'] }]) assert(!T.isState({ ...one, ...bad }), JSON.stringify(bad));
});

test('every squad, every number of ticks: the front row holds in every block, and the minutes are fair', () => {
  for (const [game, size] of Object.entries(SIZES)) for (let n = 1; n <= 24; n++) for (const k of new Set([0, 1, 2, 3, 4, 5, 6, 9, n].filter(k => k <= n))) {
    const s = team(n, k, { game }), what = `${game}, ${n} players, ${k} ticks`, { blocks, players } = schedule(s); holds(s, what); same(blocks.map(b => b.court.slice(0, 3).filter(x => x === null).length), blocks.map(() => Math.max(0, 3 - k)), `${what}: empty in front`);
    for (const group of [players.filter(p => isTrained(s, p.name)), players.filter(p => !isTrained(s, p.name))]) if (group.length) { const all = group.map(p => p.total); assert(Math.max(...all) - Math.min(...all) <= s.minutes / (s.changes + 1), `${what}: ${all}`); }
    same(blocks[0].court, s.court, `${what}: the start is the line-up`); assert(blocks.every(b => b.court.filter(Boolean).length === Math.min(size - Math.max(0, 3 - k), n)), `${what}: a place is not used`);
  }
});

test('late, early and not twice: the front row holds also then, and the app says from when somebody is missing', () => {
  let seed = 11; const pick = n => { seed = (seed * 48271) % 2147483647; return seed % n; };
  for (let i = 0; i < 250; i++) {
    const game = Object.keys(SIZES)[pick(3)], n = SIZES[game] + pick(25 - SIZES[game]); let s = team(n, pick(7), { game }); const part = s.minutes / (s.changes + 1);
    for (let j = pick(6); j > 0; j--) { const from = pick(3); s = T.setNote(s, s.names[pick(3) ? n - 1 - pick(Math.min(n, 6)) : pick(n)], [{ from: from * part }, { to: (from + 1) * part }, { noDouble: true }][pick(3)]); } holds(s, `${i}: ${game}, ${n}, ${T.trainedOf(s)} ${JSON.stringify(s.notes)}`);
  }
  const s = T.setNote(team(18, ['Leo', 'Sam', 'Mia']), 'Mia', { to: 25 }); same(schedule(s).words, ["Front row: 1 prop is missing from 25'. That place stays empty. Tick one more player, or choose Uncontested scrums."], 'early'); same(schedule(T.setNote(team(18, ['Leo', 'Sam', 'Mia']), 'Mia', { from: 25 })).words[0], 'Front row: 1 prop is missing at the start. That place stays empty. Tick one more player, or choose Uncontested scrums.', 'late');
});

test('a swap that puts somebody without a tick in front, or leaves an empty place there, changes nothing', () => {
  const s = team(18, ['Leo', 'Sam', 'Mia', 'Eli']), tried = { yes: 0, no: 0 }; same(s.court.slice(0, 3), ['Sam', 'Leo', 'Mia'], 'the start');
  for (let b = 0; b < blocksOf(s); b++) { const x = schedule(s).blocks[b], all = [...x.court.map((name, court) => [name, { court }]), ...x.bench.map((name, bench) => [name, { bench }])]; for (const [one, a] of all) for (const [two, z] of all) if (one !== two) {
    const next = swapInBlock(s, b, a, z), inFront = at => 'court' in at && at.court < 3, wrong = (inFront(a) && !isTrained(s, two)) || (inFront(z) && !isTrained(s, one)); same(next === s, wrong, `block ${b}: ${one} and ${two}`); if (!wrong) holds(next, `block ${b}: ${one} and ${two}`); tried[wrong ? 'no' : 'yes']++; } }
  assert(tried.yes > 500 && tried.no > 200, JSON.stringify(tried)); const changed = [...s.court]; [changed[0], changed[3]] = [changed[3], changed[0]]; same(T.refusal(s, changed, s.bench), `Not possible: ${s.court[3]} has no tick as prop.`, 'the reason');
  const two = team(18, ['Leo', 'Sam']), gone = [...two.court]; [gone[0], gone[2]] = [gone[2], gone[0]]; same([T.refusal(two, gone, two.bench), T.isState({ ...two, court: gone })], ['', true], 'the two in other places of the front row'); const own = gone.indexOf('Sam'); [gone[own], gone[5]] = [gone[5], 'Sam']; gone[own] = null; same(T.refusal(two, gone, two.bench), 'Not possible: Sam is needed in the front row.', 'an empty place');
});

test('a tick stays only with the same name: not after a correction, a new list, or one of two Leos less', () => {
  const s = team(16, ['Leo', 'Sam', 'Mia']), text = (from, to) => T.setText(s, s.text.replace(from, to)); same(text('Eli', 'Elias').trained, ['Leo', 'Sam', 'Mia'], 'another name corrected'); for (const [from, to] of [['Leo', 'Leon'], ['Leo', 'Tom'], ['Leo\n', '']]) { const x = text(from, to); same(x.trained, ['Sam', 'Mia'], `${from} is ${to}`); holds(x, to); same(x.court.slice(0, 3).filter(Boolean).sort(), ['Mia', 'Sam'], 'the front row'); }
  let two = T.setText(T.setGame(T.fresh(), 'rugby_15'), ['Leo', 'Leo', ...ALL.slice(2, 16)].join('\n')); two = ticked(two, 'Leo'); same(T.setText(two, two.text.replace('Leo\n', '')).trained, undefined, 'one Leo less: nobody knows which'); two = ticked(ticked(two, 'Leo', 'both', false), 'Leo (2)'); same([two.trained, T.setText(two, two.text.replace('Leo\n', '')).trained], [['Leo (2)'], undefined], 'the other one');
  same(T.setText(T.setText(s, ''), s.text).trained, undefined, 'the list deleted and typed again'); same(T.setGame(T.setGame(s, '9v9'), 'rugby_15').trained, undefined, 'after another sport'); same(T.setGame(s, 'rugby_7').trained, ['Leo', 'Sam', 'Mia'], 'the same team with seven');
  const edit = swapInBlock(s, 1, { court: 8 }, { court: 9 }), without = settle(edit, ticked(edit, 'Leo', 'both', false)); same([edit.edits.length, without.edits.length, without.remade], [1, 0, true], 'a tick less makes the plan again'); holds(without, 'a tick less');
});

test('ticks on and off in any order, sizes and names changed: the state always holds', () => {
  let seed = 5, s = team(17); const pick = n => { seed = (seed * 48271) % 2147483647; return seed % n; };
  for (let i = 0; i < 500; i++) {
    const before = s, name = s.names[pick(s.names.length)], what = pick(8);
    if (what < 4) s = T.setTick(s, name, ['prop', 'hooker'][pick(2)], pick(3) > 0); else if (what === 4) s = T.setGame(s, Object.keys(SIZES)[pick(3)]); else if (what === 5) s = T.setText(s, ALL.slice(0, 5 + pick(19)).join('\n')); else if (what === 6) s = T.setUncontested(s, !s.uncontested); else s = swapInBlock(s, pick(2), { court: pick(5) }, { court: 5 + pick(2) });
    s = settle(before, s); holds(s, `step ${i}, ${what}`); same([...s.court.filter(Boolean), ...s.bench].sort(), [...s.names].sort(), `step ${i}: everybody`);
    if (what > 3) assert(T.trainedOf(s).every(n => isTrained(before, n)), `step ${i}: a tick from nowhere`);
  }
});

test('uncontested scrums: off at the start, then anybody may stand in front, and it is on the sheet and in the link', () => {
  const s = team(18, [], { free: true }), x = sheetOf(s); same([s.court.includes(null), schedule(s).words, x.uncontested, unpack(pack(x)).uncontested, unpack(pack(sheetOf(team(18)))).uncontested], [false, [], true, true, undefined], 'on'); same(T.setUncontested(s, false).court.slice(0, 3), [null, null, null], 'off again');
  const words = s => drawSheet(sheetOf(s), court(), measure).join('').replace(/<\/text>/g, '\n').replace(/<[^>]*>/g, ''); assert(words(s).includes('Uncontested scrums.') && !words(team(18)).includes('Uncontested'), 'on the sheet'); same([T.setGame(s, '9v9').uncontested, T.isState(T.setGame(s, '9v9'))], [undefined, true], 'football');
});

// How many of the three places are taken by somebody who can play there.
const right = (s, court) => court.slice(0, 3).filter((n, i) => n !== null && T.rolesOf(s, n).includes(ROLE[i])).length;
test('uncontested scrums: who has a tick stands in front first, from the start and when coming on, and the minutes stay the same', () => {
  let s = T.setUncontested(T.setTick(typed(22), 'N6', 'hooker', true), true); same(s.court, SHIRTS(15).map(n => ({ N2: 'N6', N6: 'N2' }[n] ?? n)), 'the hooker is at 2, and only two have moved'); same(schedule(s).blocks[0].court, s.court, 'the start is the line-up');
  let seed = 5, helped = 0; const pick = n => { seed = (seed * 48271) % 2147483647; return seed % n; };
  for (let i = 0; i < 400; i++) {
    const [game, size] = Object.entries(SIZES)[pick(3)], n = size - 1 + pick(25 - size); s = typed(n, game); for (let k = pick(8); k > 0; k--) s = T.setTick(s, `N${1 + pick(n)}`, ['prop', 'hooker'][pick(2)], true);
    if (pick(3) === 0) s = T.setNote(s, `N${1 + pick(n)}`, { from: s.minutes / (s.changes + 1) }); s = T.setUncontested(s, true); const { trained, onlyProp, onlyHooker, ...none } = s, what = `${i}: ${game}, ${n}, ${T.trainedOf(s)}`, now = schedule(s), was = schedule({ ...none, court: s.court }); assert(T.isState(s), what);
    same(now.players.map(p => p.total), was.players.map(p => p.total), `${what}: the minutes`); now.blocks.forEach((b, j) => { const on = b.court.filter(Boolean); same([...on].sort(), was.blocks[j].court.filter(Boolean).sort(), `${what}, ${j}: who plays`); same(right(s, b.court), most(s, on), `${what}, ${j}: ${b.court}`); helped += right(s, b.court) > right(s, was.blocks[j].court); });
    if (!T.trainedOf(s).length) same(now.blocks.map(b => b.court), was.blocks.map(b => b.court), `${what}: without a tick nothing changes`);
  }
  assert(helped > 100, `only ${helped}`);
});

test('uncontested scrums: what the coach puts elsewhere by hand stays, also what was saved before', () => {
  let s = T.setUncontested(T.setTick(T.setTick(typed(17), 'N2', 'hooker', true), 'N17', 'hooker', true), true); same(s.court.slice(0, 6), SHIRTS(6), 'the start'); s = swapInBlock(s, 0, { court: 1 }, { court: 5 }); same([s.court[1], s.court[5], T.isState(s)], ['N6', 'N2', true], 'by hand'); s = T.setText(s, `${s.text}\nNew`); same([s.court[1], s.court[5]], ['N6', 'N2'], 'a new name');
  for (const { court } of schedule(s).blocks) if (court[1] === 'N6' && court.includes('N2')) same(court.indexOf('N2'), 5, 'as long as both play, they stay'); assert(schedule(s).blocks.every(b => !b.court.includes('N17') || !b.court.includes('N6') || b.court.includes('N2') || b.court[1] === 'N17'), 'who comes on with a tick stands in front');
  const last = schedule(s).blocks.length - 1, court = schedule(s).blocks[last].court, own = swapInBlock(s, last, { court: 1 }, { court: 9 }); same([schedule(own).blocks[last].court[1], schedule(own).blocks[last].court[9]], [court[9], court[1]], 'a block by hand'); same(swapInBlock(own, last, { court: 1 }, { court: 9 }).edits, [], 'and back');
});

test('an empty place in the front row is said in words on the sheet and to who opens the link', () => {
  const text = s => drawSheet(unpack(pack(sheetOf(s))), court(), measure).join('').replace(/<\/text>/g, ' ').replace(/<[^>]*>/g, '').replace(/&#39;/g, "'").replace(/\s+/g, ' ');
  for (const game of Object.keys(SIZES)) for (const [k, words] of [[0, '2 props and 1 hooker are'], [1, '1 prop and 1 hooker are'], [2, '1 hooker is']]) assert(text(team(16, k, { game })).includes(`Front row: ${words} missing. Bench`), `${game}, ${k}: ${text(team(16, k, { game })).slice(-500)}`);
  // Nothing written on the right side goes over the edge of the paper.
  for (const s of [team(16, 0), team(16, 2), T.setNote(team(18, ['Leo', 'Sam', 'Mia']), 'Mia', { to: 25 })]) for (const [, at, words] of drawSheet(sheetOf(s), court(), measure).join('').matchAll(/<text ([^>]*)>(.*?)<\/text>/g)) { const x = +/x="([\d.]+)"/.exec(at)[1], size = +/font-size="([\d.]+)"/.exec(at)[1]; if (/Front row:|missing/.test(words)) assert(x + measure(words, size, /font-weight/.test(at)) <= PAPER.width, `over the edge: ${words}`); }
  assert(text(T.setNote(team(18, ['Leo', 'Sam', 'Mia']), 'Mia', { to: 25 })).includes("Front row: 1 prop is missing from 25'. Bench"), 'from half-time'); for (const s of [team(16, 3), team(16, 0, { free: true }), T.setGame(team(3), '9v9')]) assert(!text(s).includes('Front row'), 'nobody is missing');
});

test('the ticks are on the own sheet and go to the app, but never into a shared link', () => {
  for (const game of Object.keys(SIZES)) for (const k of [0, 2, 4]) for (const free of [false, true]) {
    const s = team(16, k, { game, free }), x = sheetOf(s), link = pack(x), there = unpack(link), what = `${game} ${k} ${free}`; same([pack(there), there.trained, there.courts], [link, undefined, x.courts], what); same(relabel(x, withoutNames(x.names)).trained, undefined, `${what}: initials`); assert(!readSheet(there).players.some(p => p.notes.length), `${what}: a note`); same(readSheet(x).players.filter(p => p.notes.includes('prop and hooker')).length, k, `${what}: own sheet`);
    const app = unpackTeam(packTeam(s)); same([app.trained, app.uncontested, app.court], [s.trained, s.uncontested, s.court], `${what}: to the app`); for (const cut of [link.slice(0, -1), link.slice(0, 20), link.slice(1)]) same(unpack(cut), null, 'cut');
  }
  const s = team(16, 3); for (const bad of [{ ...s, trained: ['Nobody'] }, { ...s, trained: [] }, { ...s, trained: ['Leo', 'Leo'] }, { ...s, uncontested: false }, { ...s, trained: undefined, court: s.court }, { ...T.setGame(s, '9v9'), trained: ['Leo'] }, { ...s, court: [s.court[3], s.court[1], s.court[2], s.court[0], ...s.court.slice(4)] }]) assert(!T.isState(bad), JSON.stringify(bad).slice(0, 160));
});

test('the sheet: one page, the names have room, and less than half of the match is said without a rule', () => {
  for (const game of Object.keys(SIZES)) for (let n = 1; n <= 24; n++) for (const free of [false, true]) same(drawSheet(sheetOf(team(n, Math.min(n, 4), { game, free })), court(), measure).length, 1, `${game}, ${n}`);
  for (const game of Object.keys(SIZES)) { const s = team(15, 4, { game }); T.spotsOf(s).forEach((spot, i) => assert(T.roomFor(s, i) > 17, `${game}, ${spot[0]}: ${T.roomFor(s, i)}`)); }
  same(schedule(team(16, 4, { game: 'rugby_7' })).words, ['8 players play less than half of the match.'].slice(0, schedule(team(16, 4, { game: 'rugby_7' })).words.length), 'many'); same(schedule(T.setNote(team(18, 4), 'Max', { from: 37.5 })).words, [], 'late is not too little'); same(schedule(T.setText(T.setGame(T.fresh(), 'handball'), ALL.slice(0, 20).join('\n'))).words, [], 'other sports do not say it');
});

test('no number as a rule, no country, nothing about safe or allowed by law, anywhere on the page', () => {
  const page = read('match-day/index.html'), box = page.match(/id="front-box"[\s\S]*?<\/fieldset>/)[0].replace(/<[^>]*>/g, ' '); for (const w of ['Only when the referee or your competition says so.', 'Check how many front-row players your competition asks for.', 'Your competition’s rules come first.']) assert(box.includes(w), w);
  assert(box.includes('Check who can play prop (1 and 3) and who can play hooker (2).') && !/\d/.test(box.replace('(1 and 3)', '').replace('(2)', '')) && !/World Rugby|RFU|England|Half Game|\bsafe|\blaws?\b/i.test(page.replace(/<style[\s\S]*?<\/style>/g, '').replace(/env\(safe[^)]*\)/g, '')), 'a word that must not be there');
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
async function open(b, [width, height] = [390, 664], to = '/match-day/') {
  const phone = width < 900, ctx = await b.newContext({ viewport: { width, height }, hasTouch: phone, isMobile: phone, serviceWorkers: 'block' });
  await ctx.addInitScript(no => { if (!localStorage.getItem('courtdraw_privacy_choice')) localStorage.setItem('courtdraw_privacy_choice', no); }, JSON.stringify({ v: 1, choice: 'no', at: new Date().toISOString() }));
  await ctx.route(u => u.origin !== BASE, r => r.abort());
  const p = await ctx.newPage(); p.errors = []; p.on('pageerror', e => p.errors.push(e.message)); p.setDefaultTimeout(8000); await p.goto(BASE + to); return { ctx, p };
}

const V = '/match-day/?sport=rugby-union', list = n => ALL.slice(0, n).join('\n'), box = (name, role) => `#trained input[value="${name}"][data-role="${role}"]`, tick = async (p, ...names) => { for (const n of names) for (const role of ['prop', 'hooker']) await p.check(box(n, role)); }, front = p => p.$$eval('#men button', all => all.slice(0, 3).map(e => e.lastChild.textContent));
const step = async (p, to) => { await p.click(`nav [data-go="${to}"]`); await p.waitForFunction(() => document.querySelector('#making').hidden); };

test('step 1: ticks, what is missing, uncontested scrums, undo and reload', async b => {
  const { ctx, p } = await open(b, [390, 664], V); assert(await p.isVisible('#front-box') && !await p.$('#trained input'), 'before the players'); await p.fill('#names', list(18)); same([await p.$$eval('#trained input', all => all.filter(e => e.checked).length), await p.isChecked('#uncontested'), /^Front row: 2 props and 1 hooker are missing\./.test(await p.textContent('#about-front'))], [0, false, true], 'nothing is ticked');
  await tick(p, 'Leo', 'Sam'); same(await p.textContent('#say'), 'Sam: hooker. Front row: 1 prop is missing.', 'two'); await p.check(box('Mia', 'prop')); same([await p.textContent('#say'), await p.textContent('#about-front')], ['Mia: prop. 3 can play prop, 2 can play hooker.', '3 can play prop, 2 can play hooker. Only you set a tick.'], 'three'); await p.click('#undo'); assert(!await p.isChecked(box('Mia', 'prop')), 'undo'); await p.reload(); same(await p.$$eval('#trained input', all => all.filter(e => e.checked).map(e => `${e.value} ${e.dataset.role}`)), ['Leo prop', 'Leo hooker', 'Sam prop', 'Sam hooker'], 'after a reload');
  await p.check('#uncontested'); assert(!await p.isVisible('#trained') && await p.isVisible('#about-uncontested'), 'uncontested'); await step(p, 'line-up'); assert(!(await front(p)).includes(''), 'everybody may stand there'); await step(p, 'match'); await p.uncheck('#uncontested'); await step(p, 'line-up'); same([await front(p), await p.textContent('#say')], [['Sam', 'Leo', ''], 'Front row: 1 prop is missing.'], 'contested again'); assert(!p.errors.length, p.errors.join()); await ctx.close();
}, 'browser');

test('a swap by hand is refused with the reason, by tap, by drag, and in the plan', async b => {
  const { ctx, p } = await open(b, [390, 844], V); await p.fill('#names', list(18)); await tick(p, 'Leo', 'Sam', 'Mia'); await step(p, 'line-up'); const men = i => p.locator('#men button').nth(i), name = await men(3).locator('b').textContent(), before = await front(p);
  await men(3).click(); await men(0).click(); same([await p.textContent('#say'), await front(p)], [`Not possible: ${name} has no tick as prop.`, before], 'by tap'); const [a, z] = [await men(3).boundingBox(), await men(1).boundingBox()]; await p.mouse.move(a.x + 20, a.y + 20); await p.mouse.down(); await p.mouse.move(z.x + 30, z.y + 30, { steps: 6 }); await p.mouse.up(); same([await p.textContent('#say'), await front(p)], [`Not possible: ${name} has no tick as hooker.`, before], 'by drag');
  await p.locator('#bench button').first().click(); await men(2).click(); assert(/^Not possible: .* has no tick/.test(await p.textContent('#say')), 'from the bench'); await men(0).click(); await men(1).click(); same(await front(p), [before[1], before[0], before[2]], 'two with a tick');
  await step(p, 'plan'); await p.click('#changes li:nth-child(2) .row'); await p.locator('#plan-bench button').first().click(); await p.locator('#plan-men button').nth(0).click(); assert(/^Not possible: .* has no tick/.test(await p.textContent('#say')) && !await p.isVisible('#back-to-fair'), 'in the plan'); assert(!p.errors.length, p.errors.join()); await ctx.close();
}, 'browser');

test('from the players to the paper on a small phone, all three sizes: one page, link without ticks, everything fits', async (b, engine) => {
  for (const [game, n] of [['rugby_15', 22], ['rugby_10', 14], ['rugby_7', 12]]) {
    const { ctx, p } = await open(b, [320, 568], V); await p.check(`[name="size"][value="${game}"]`); await p.fill('#names', list(n)); await tick(p, 'Leo', 'Sam', 'Mia', 'Eli');
    const fits = async what => same(await p.evaluate(() => [document.documentElement.scrollWidth <= innerWidth, [...document.querySelectorAll('button, select, .check, .ticks label')].filter(e => e.offsetParent && e.getBoundingClientRect().height < 43.5 && !e.closest('header')).map(e => e.id || e.className)]), [true, []], `${game}, ${what}`);
    await fits('match'); await step(p, 'line-up'); await fits('line-up'); await step(p, 'plan'); await fits('plan'); if (engine === 'chromium') same(((await p.pdf({ format: 'Letter' })).toString('latin1').match(/\/Type\s*\/Page\b/g) || []).length, 1, `${game}: pages`);
    await p.evaluate(() => { navigator.share = async x => { window.sent = x.url; }; }); await p.click('#share'); await p.click('#with-names'); await p.waitForFunction(() => window.sent); const link = await p.evaluate(() => window.sent), other = await open(b, [320, 568], link.slice(link.indexOf('/match-day/')));
    same([await other.p.textContent('#shared-title'), await other.p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), /front row|✓|Front row/.test(await other.p.textContent('#shared'))], [{ rugby_15: 'Rugby union, 2 × 25 minutes', rugby_10: 'Rugby tens, 2 × 10 minutes', rugby_7: 'Rugby sevens, 2 × 7 minutes' }[game], true, false], `${game}: the link`); assert(!p.errors.length && !other.p.errors.length, [...p.errors, ...other.p.errors].join()); await other.ctx.close(); await ctx.close();
  }
}, 'browser');

test('who opens a link reads that somebody is missing in the front row', async b => {
  for (const [s, words] of [[team(16, 2), 'Front row: 1 hooker is missing. Bench: '], [team(16, 0, { free: true }), 'Uncontested scrums. Bench: '], [team(16, 3), 'Bench: ']]) { const { ctx, p } = await open(b, [320, 568], `/match-day/#m=${pack(sheetOf(s))}`), text = await p.textContent('#shared-bench'); assert(text.startsWith(words), text); assert(!p.errors.length, p.errors.join()); await ctx.close(); }
}, 'browser');

test('prop and hooker on the page: only the ticked place, the reason after a swap, and each button has room and a name', async b => {
  for (const width of [320, 390, 820, 1280]) {
    const { ctx, p } = await open(b, [width, 800], V); await p.fill('#names', ['Bartholomew Featherstonehaugh', ...list(23).split('\n').slice(1)].join('\n')); for (const [n, r] of [['Leo', 'hooker'], ['Ava', 'prop'], ['Sam', 'prop']]) await p.check(box(n, r));
    const all = await p.$$eval('#trained label', all => all.map(e => { const { left, right, height, width } = e.getBoundingClientRect(), row = e.parentNode.firstChild.getBoundingClientRect(); return left >= row.right && right <= innerWidth && height >= 43.5 && width >= 43.5; })); same([all.length, all.every(Boolean), await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth)], [46, true, true], `${width}: room`);
    assert(await p.getByRole('group', { name: 'Leo', exact: true }).getByRole('checkbox', { name: 'Hooker' }).isChecked(), 'for a screen reader'); if (width < 900) await step(p, 'line-up'); same(await front(p), ['Sam', 'Leo', 'Ava'], `${width}: the front row`);
    await p.locator('#men button').nth(0).click(); await p.locator('#men button').nth(1).click(); assert(/^Not possible: (Leo|Sam) has no tick as (prop|hooker)\.$/.test(await p.textContent('#say')), await p.textContent('#say')); assert(/, hooker$/.test(await p.locator('#men button').nth(1).getAttribute('aria-label')), 'the name of the button'); await ctx.close(); }
  for (const [width, large] of [[320], [320, true], [390], [540], [820], [1280]]) {
    const { ctx, p } = await open(b, [width, 800], V); if (large) await p.addStyleTag({ content: 'html { font-size: 150%; }' }); await p.fill('#names', ['Bartholomew Featherstonehaugh', ...list(23).split('\n').slice(1)].join('\n')); for (const [n, r] of [['Leo', 'hooker'], ['Sam', 'prop'], ['Bartholomew Featherstonehaugh', 'prop'], ['Bartholomew Featherstonehaugh', 'hooker'], ['Hugo', 'prop'], ['Alexander', 'hooker'], ['Alexander', 'prop']]) await p.check(box(n, r)); if (width < 900) await step(p, 'line-up');
    const marks = await p.$$eval('#line-up .ticked', all => all.map(e => { const on = !!e.closest('#men'), [i, b] = e.children, s = getComputedStyle(on ? i : e, '::after'), c = e.getBoundingClientRect(), r = b.getBoundingClientRect(); return [b.textContent.split(' ')[0], s.content.replace(/"/g, ''), parseFloat(s.fontSize) >= 11, on || r.right + parseFloat(s.width) <= c.right, c.left >= 0 && c.right <= innerWidth]; }));
    same(marks.sort(), [['Alexander', 'P H', true, true, true], ['Bartholomew', 'P H', true, true, true], ['Hugo', 'P', true, true, true], ['Leo', 'H', true, true, true], ['Sam', 'P', true, true, true]], `${width}: the letters`); same([await p.$$eval('#men button, #bench button', all => all.filter(e => !e.matches('.ticked') && /P|H/.test(getComputedStyle(e, '::after').content + getComputedStyle(e.firstChild, '::after').content)).length), await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth)], [0, true], `${width}: only with a tick`); assert(!p.errors.length, p.errors.join()); await ctx.close();
  }
}, 'browser');

test('football knows nothing of a front row', async b => {
  const { ctx, p } = await open(b, [390, 664], V); await p.fill('#names', list(14)); await tick(p, 'Leo'); await p.check('[name="sport"][value="football"]'); assert(!await p.isVisible('#front-box'), 'the box'); await step(p, 'line-up'); same([(await front(p)).includes(''), await p.$$eval('.ticked', all => all.length), await p.textContent('#say')], [false, 0, 'Tap two to swap, or drag.'], 'the line-up'); assert(!p.errors.length, p.errors.join()); await ctx.close();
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
