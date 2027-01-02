// Match Day: "Keep for next match", the last matches on this device, and the table of
// the minutes. First the rules without a page, then the real page in Chromium and WebKit.
//
// Run: node tests/match-day-past.mjs [part of a test name]

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import * as T from '../match-day/teams.mjs';
import * as H from '../match-day/past.mjs';
import { inputOf, lengthOf, schedule, swapInBlock } from '../match-day/schedule.mjs';
import { packTeam, unpackTeam } from '../match-day/carry.mjs';
import { pack, sheetOf, unpack } from '../match-day/sheet.mjs';
import { SPORT_PAGES } from '../scripts/match-day-sports.mjs';
import { tried } from './lib/why.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const tests = [];
const test = (name, fn, only) => tests.push({ name, fn, only });
function assert(cond, msg) { if (!cond) throw new Error(msg || 'assertion failed'); }
const same = (got, want, what) => assert(JSON.stringify(got) === JSON.stringify(want), `${what}: ${JSON.stringify(got)}, not ${JSON.stringify(want)}`);

const ALL = ['Ana', 'Bea', 'Cleo', 'Dana', 'Ella', 'Finn', 'Gus', 'Hana', 'Ivy', 'Jo', 'Kai', 'Leo', 'Alexander', 'Charlotte'], SAT = '2027-01-02', SUN = '2027-01-03', NEXT = '2027-01-09';
const team = (game, n, time) => { const s = T.setText(T.setGame(T.fresh(), game), ALL.slice(0, n).join('\n')); return time ? T.setTime(s, time) : s; };
const swapped = s => { return swapInBlock(s, 1, { court: 1 }, { bench: 0 }); };
const rowOf = (past, sport, names, name) => H.pastTable(past, sport, names).rows.find(r => r.name === name), round = x => Math.round(x * 100) / 100;

// ── The rules ────────────────────────────────────────────────────────────────
test('one match is one entry, however often the coach taps, and a correction changes that one', () => {
  const s = team('5v5', 9), once = H.keepPast(H.noPast(), s, SAT); same([once.matches.length, once.open, once.matches[0].day, once.matches[0].sport, once.matches[0].players.length], [1, 1, SAT, 'basketball', 9], 'the first tap');
  same(H.keepPast(once, s, SAT), once, 'a second tap'); same(H.keepPast(once, s, NEXT), once, 'a second tap, a week later'); same(H.pastOf(once, s, SAT), 'kept', 'what it is');
  const other = swapped(s); same(H.pastOf(once, other, SAT), 'changed', 'after a swap'); const again = H.keepPast(once, other, SAT); same([again.matches.length, again.open], [1, 1], 'kept again'); assert(JSON.stringify(again.matches[0].players) !== JSON.stringify(once.matches[0].players), 'the minutes did not change');
  same(H.keepPast(again, other, SAT), again, 'and a tap more');
});
test('the next match is another entry: on another day with another plan, after "next match", or in another sport', () => {
  const s = team('5v5', 9), past = H.keepPast(H.noPast(), s, SAT); same(H.pastOf(past, swapped(s), SUN), 'new', 'another day, another plan'); same(H.keepPast(past, swapped(s), SUN).matches.map(m => m.day), [SAT, SUN], 'the days');
  const next = H.nextPast(past); same([H.pastOf(next, s, SAT), H.keepPast(next, s, SAT).matches.map(m => [m.id, m.day])], ['new', [[1, SAT], [2, SAT]]], 'two matches on one day'); same([H.pastOf(past, team('7v7', 9), SAT), H.keepPast(past, team('7v7', 9), SAT).matches.map(m => m.sport)], ['new', ['basketball', 'football']], 'another sport');
});
test('what is kept is what the plan says: minutes, fair share, and a goalkeeper who is not counted', () => {
  const s = team('9v9', 14), { players } = H.keepPast(H.noPast(), s, SAT).matches[0]; same(players.map(p => p[1]), schedule(s).players.map(p => p.total), 'minutes'); same(players[0], ['Ana', 60, null], 'in goal'); assert(players.slice(1).every(p => Math.abs(p[2] - 480 / 13) < 1e-9), 'the share');
  const late = H.keepPast(H.noPast(), T.setNote(team('5v5', 9), 'Ivy', { from: 16 }), SAT).matches[0].players; assert(late[8][2] < late[0][2], 'who comes late has a smaller share');
  same([team('volleyball', 10), T.setGame(team('5v5', 12), 'ice_hockey'), T.setByLines(team('floorball', 12), true), team('floorball', 12), team('futsal', 9)].map(H.hasPast), [false, false, false, true, true], 'only by minutes'); same(H.keepPast(H.noPast(), team('volleyball', 10), SAT), H.noPast(), 'in sets'); same(H.keepPast(H.noPast(), team('5v5', 0), SAT), H.noPast(), 'nobody');
});
test('the table: who is ahead and who is behind, over all matches, and together it is nothing', () => {
  let past = H.noPast(); const s = team('5v5', 9), names = s.names; for (const day of [SAT, NEXT]) past = H.keepPast(H.nextPast(past), s, day); const { rows, matches, count } = H.pastTable(past, 'basketball', names); same([rows.map(r => r.name), matches.length, count], [names, 2, 2], 'rows');
  for (const r of rows) { same(r.total, r.cells.reduce((a, c) => a + c.minutes, 0), `${r.name}, total`); same(round(r.ahead), round(r.total - 2 * 160 / 9), `${r.name}, ahead`); } same(round(rows.reduce((a, r) => a + r.ahead, 0)), 0, 'all together');
  const seven = { ...past, matches: Array.from({ length: 7 }, (_, i) => ({ ...past.matches[0], id: i + 1 })) }, t = H.pastTable(seven, 'basketball', names); same([t.matches.map(m => m.id), t.count, t.rows[0].cells.length, t.rows[0].count], [[3, 4, 5, 6, 7], 7, 5, 7], 'five are shown, all count');
});
test('who was not there owes nothing and is owed nothing', () => {
  const past = H.keepPast(H.noPast(), team('5v5', 9), SAT), names = ALL.slice(0, 10), jo = rowOf(past, 'basketball', names, 'Jo'); same([jo.cells, jo.total, jo.count, jo.ahead], [[null], 0, 0, 0], 'not in that match');
  const away = H.setPastAway(past, 1, 'Ivy', true), ivy = rowOf(away, 'basketball', names, 'Ivy'); same([ivy.total, ivy.count, ivy.ahead, ivy.cells[0].away], [0, 0, 0, true], 'ticked'); same(round(H.pastTable(away, 'basketball', names).rows.reduce((a, r) => a + r.ahead, 0)), 0, 'the others share it'); same(H.setPastAway(away, 1, 'Ivy', false), past, 'and back');
});
test('a correction: other minutes for one player; nonsense changes nothing', () => {
  const past = H.keepPast(H.noPast(), team('5v5', 10), SAT), names = ALL.slice(0, 10), less = H.setPastMinutes(past, 1, 'Ana', 8); same([rowOf(less, 'basketball', names, 'Ana').total, rowOf(less, 'basketball', names, 'Bea').total], [8, 16], 'minutes'); assert(rowOf(less, 'basketball', names, 'Ana').ahead < -6, 'behind'); same(H.setPastMinutes(past, 1, 'Ana', 12.4).matches[0].players[0][1], 12.5, 'half minutes');
  for (const x of [-1, NaN, 241, Infinity]) same(H.setPastMinutes(past, 1, 'Ana', x), past, String(x)); same(H.setPastMinutes(past, 9, 'Ana', 3), past, 'another match'); const keeper = rowOf(H.setPastMinutes(H.keepPast(H.noPast(), team('9v9', 12), SAT), 1, 'Ana', 30), 'football', ['Ana'], 'Ana'); same([keeper.total, keeper.ahead, keeper.fair], [30, 0, 0], 'the goalkeeper');
});
test('delete and undo: one match, all of a sport, and the place in the row stays', () => {
  let past = H.noPast(); for (const day of [SAT, SUN, NEXT]) past = H.keepPast(H.nextPast(past), team('5v5', 9), day); past = H.keepPast(past, team('7v7', 9), NEXT); const two = past.matches[1], gone = H.dropPast(past, 2); same([gone.matches.map(m => m.id), gone.open], [[1, 3, 4], 4], 'one'); same(H.putPast(gone, 2, two, past.open), past, 'undo');
  same(H.dropPast(past, 4).open, null, 'the open one'); same(H.forgetPast(past, 'basketball').matches.map(m => m.sport), ['football'], 'all of basketball'); same(H.pastTable(H.forgetPast(past, 'basketball'), 'basketball', ALL).rows, [], 'an empty table');
  let many = H.noPast(); for (let i = 0; i < 45; i++) many = H.keepPast(H.nextPast(many), team('5v5', 6), SAT); same([many.matches.length, many.matches[0].id, many.open], [H.PAST_KEPT, 6, 45], 'the oldest go'); assert(H.writePast({ ...many, matches: many.matches.map(m => ({ ...m, players: H.keepPast(H.noPast(), team('5v5', 14), SAT).matches[0].players })) }).length < 50000, 'too much for the storage');
});
test('two teams of one sport: each sees its own matches; a new team sees what there is', () => {
  let past = H.keepPast(H.noPast(), team('5v5', 7), SAT); const other = T.setText(T.setGame(T.fresh(), '5v5'), ['Pia', 'Quinn', 'Rosa', 'Sam', 'Theo', 'Uma'].join('\n')); past = H.keepPast(H.nextPast(past), other, SAT);
  same([H.pastTable(past, 'basketball', ALL.slice(0, 7)).matches.map(m => m.id), H.pastTable(past, 'basketball', other.names).matches.map(m => m.id), H.pastTable(past, 'basketball', ['Zoe']).matches.map(m => m.id)], [[1], [2], [1, 2]], 'matches'); const t = H.pastTable(past, 'basketball', ['Ana', 'Bea']); same([t.rows.length, t.rows.filter(r => !r.here).map(r => r.name)], [7, ['Cleo', 'Dana', 'Ella', 'Finn', 'Gus']], 'who is not in the team today stands below');
});
test('only what is right is read from the device; names with any letters', () => {
  const s = T.setText(T.setGame(T.fresh(), '5v5'), ['Zoé', '<b>Ö</b>', '12 Ana', '__proto__', 'constructor', '李'].join('\n')), past = H.keepPast(H.noPast(), s, SAT); same(H.readPast(H.writePast(past)), past, 'there and back'); same(H.pastTable(past, 'basketball', s.names).rows.map(r => r.count), [1, 1, 1, 1, 1, 1], 'names');
  for (const x of [null, '', 'x', '[]', '{}', '{"v":2,"matches":[]}', '{"v":1}', '{"v":1,"matches":[null,{},{"id":1}]}']) same(H.readPast(x), H.noPast(), String(x)); const m = past.matches[0];
  for (const bad of [{ id: 0 }, { day: '2027-13-01' }, { day: 'today' }, { sport: 'curling' }, { sport: 'constructor' }, { players: [] }, { players: [['Ana', -1, 2]] }, { players: [['Ana', 1, '2']] }, { players: [['Ana', 1, 2], ['Ana', 1, 2]] }, { players: [['Ana', 1, 2, 5]] }, { mark: 1 }]) same(H.readPast(JSON.stringify({ v: 1, matches: [{ ...m, ...bad }], open: 1 })), H.noPast(), JSON.stringify(bad)); same(H.readPast(JSON.stringify({ v: 1, matches: [m, m], open: 7 })), { matches: [m], open: null }, 'twice');
  same([H.dayOf(new Date(2027, 0, 2, 23, 59)), H.dayWords(SAT), H.dayWords(SAT, true)], [SAT, '2 January', ['2', 'Jan']], 'the day');
});
test('to the app on the home screen: the last ten matches come along, and a broken text is none', () => {
  let past = H.noPast(); for (let i = 0; i < 12; i++) past = H.keepPast(H.nextPast(past), team('9v9', 14), SAT); past = H.setPastAway(past, 12, 'Leo', true); const text = H.packPast(past, 'football'), back = H.unpackPast(text); same([back.matches, back.open], [past.matches.slice(-10), 12], 'there'); assert(/^[\w-]+$/.test(text) && text.length < 6000, `${text.length} letters`); same([H.packPast(past, 'basketball'), H.unpackPast('x'), H.unpackPast(text.slice(0, 90)), H.unpackPast('')], ['', H.noPast(), H.noPast(), H.noPast()], 'nothing');
});

// ── The next plan ────────────────────────────────────────────────────────────
const named = (game, names) => T.setText(T.setGame(T.fresh(), game), names.join('\n'));
const minutesIn = (s, n) => schedule(s).players.find(p => p.name === n).total, gap = list => Math.max(...list) - Math.min(...list);
// A season: each match is planned with what was kept before, kept, and the next one begins.
function season(game, count, { matches = 8, missing = () => [], alone = false } = {}) {
  let past = H.noPast(), inside = 0;
  for (let i = 0; i < matches; i++) {
    const day = `2027-02-${String(i + 1).padStart(2, '0')}`, not = missing(i); let s = named(game, ALL.slice(0, count).filter(n => !not.includes(n))); if (alone) s = H.shareLast(past, s, day, false); s = H.withLast(past, s, day);
    const field = schedule(s).players.filter(p => p.target !== null); inside = Math.max(inside, gap(field.map(p => p.total)) / lengthOf(s)); past = H.nextPast(H.keepPast(past, s, day));
  }
  const rows = H.pastTable(past, T.GAMES[game].sport, ALL.slice(0, count)).rows.filter(r => r.fair); return { past, inside, gap: gap(rows.map(r => r.ahead)) / lengthOf(team(game, count)), rows };
}
test('nothing kept, or the switch is off: every plan is exactly as before', () => {
  for (const [game, n] of [['5v5', 9], ['9v9', 14], ['netball', 10], ['volleyball', 10]]) { const s = team(game, n); assert(H.withLast(H.noPast(), s, SAT) === s && !JSON.stringify(inputOf(s)).includes('owed'), game); }
  const past = season('5v5', 9, { matches: 2 }).past, s = team('5v5', 9), on = H.withLast(past, s, '2027-03-01'), off = H.shareLast(past, on, '2027-03-01', false); assert(on.owed?.length > 0, 'nobody is owed'); same([inputOf(off), off.owed], [inputOf(s), undefined], 'off'); same(H.withLast(past, off, '2027-03-01').owed, undefined, 'stays off'); same(H.shareLast(past, off, '2027-03-01', true), on, 'on again');
});
test('over eight matches the minutes come together, and in one match nobody gets more than one turn extra', () => {
  for (const [game, n, most] of [['5v5', 9, 1.01], ['5v5', 12, 1.26], ['7v7', 10, 1.26], ['9v9', 14, 1.26], ['handball', 14, 1.26], ['netball', 10, 1.26]]) { const with_ = season(game, n), without = season(game, n, { alone: true }); assert(with_.gap <= most && with_.gap < without.gap / 2 && with_.inside <= 2.01 && without.inside <= 1.01, `${game} ${n}: ${[with_.gap, without.gap, with_.inside, without.inside]}`); }
});
test('who was not there is owed nothing, a new player starts at zero, the goalkeeper who stays in is left out', () => {
  let past = H.keepPast(H.noPast(), team('9v9', 14), SAT); past = H.setPastAway(past, 1, 'Ivy', true); const s = H.withLast(H.nextPast(past), team('9v9', 14), NEXT), owed = n => s.owed?.find(x => x[0] === n)?.[1] ?? 0; assert(Math.abs(owed('Ivy')) <= 0.25 && owed('Ana') === 0, JSON.stringify(s.owed)); assert(s.owed.every(([, q]) => Number.isInteger(q * 4) && Math.abs(q) <= 1 && q), 'quarters');
  const far = H.withLast(H.nextPast(H.setPastMinutes(past, 1, 'Bea', 0)), team('9v9', 14), NEXT); same(far.owed.find(x => x[0] === 'Bea')[1], 1, 'at most one turn'); assert(minutesIn(far, 'Bea') > Math.min(...schedule(far).players.map(p => p.total)), 'Bea gets no more');
  assert(!H.withLast(H.nextPast(past), team('9v9', 9), NEXT).owed, 'nobody on the bench'); assert(!H.withLast(H.nextPast(past), team('5v5', 9), NEXT).owed, 'another sport'); same(H.withLast(H.nextPast(past), named('9v9', ALL.map(n => `${n}2`)), NEXT).owed, undefined, 'other spelling');
});
test('only who is at least half a turn behind is named', () => {
  const after = (game, n, matches) => { const { past } = season(game, n, { matches }), s = H.withLast(past, team(game, n), '2027-03-01'); return [H.farBehind(past, s, '2027-03-01').length, s.owed.filter(([, q]) => q > 0).length]; };
  same([after('5v5', 9, 1), after('5v5', 9, 2), after('5v5', 9, 5), after('5v5', 11, 1), after('9v9', 14, 2)], [[0, 5], [1, 1], [0, 7], [4, 4], [0, 8]], 'named, and owed');
  const past = H.nextPast(H.keepPast(H.noPast(), team('5v5', 10), SAT)), named = m => { const p = H.setPastMinutes(past, 1, 'Bea', m); return H.farBehind(p, H.withLast(p, team('5v5', 10), NEXT), NEXT); }; same([named(14), named(13.5)], [[], ['Bea']], 'half a turn is two minutes here');
  const s = H.withLast(past, team('5v5', 10), NEXT); same(H.farBehind(H.setPastMinutes(past, 1, 'Bea', 0), { ...s, alone: true }, NEXT), [], 'the switch is off');
});
test('a kept plan stays as it was played; the table measures with the fair share, not with what was owed', () => {
  let past = H.nextPast(H.keepPast(H.noPast(), team('5v5', 9), SAT)); const s = H.withLast(past, team('5v5', 9), NEXT); past = H.keepPast(past, s, NEXT); same(H.pastOf(past, s, NEXT), 'kept', 'kept'); assert(new Set(past.matches[1].players.map(p => p[2])).size === 1, 'the share has the debt in it');
  const later = H.setPastMinutes(past, 1, 'Ana', 0); assert(H.withLast(later, s, NEXT) === s, 'the plan that was played has changed'); same(H.pastOf(later, { ...s, alone: true }, NEXT), 'kept', 'the switch alone is no other plan'); assert(H.withLast(H.nextPast(later), s, '2027-01-16').owed.find(x => x[0] === 'Ana')[1] === 1, 'the next plan does not see the correction');
});
test('a shared link has nothing of it, the way into the app has, and what is broken is refused', () => {
  const past = season('5v5', 9, { matches: 1 }).past, s = H.withLast(past, team('5v5', 9), '2027-03-01'), link = unpack(pack(sheetOf(s))); assert(!/owed|alone/.test(JSON.stringify([sheetOf(s), link])), 'in the link'); same(link.courts, schedule(s).blocks.map(b => b.court), 'another plan in the link');
  for (const x of [s, { ...s, alone: true }, H.shareLast(past, s, '2027-03-01', false), team('5v5', 9)]) same(JSON.stringify(Object.entries(unpackTeam(packTeam(x))).sort()), JSON.stringify(Object.entries(x).sort()), 'into the app');
  for (const owed of [[], [['Ana', 2]], [['Ana', 0.1]], [['Ana']], 'Ana', [['Ana', 1], ['Ana', 1]], [[1, 1]]]) assert(!T.isState({ ...s, owed }), JSON.stringify(owed)); assert(!T.isState({ ...s, alone: 1 }), 'alone'); assert(T.isState(team('5v5', 9)), 'old');
});

// ── The words ────────────────────────────────────────────────────────────────
test('the privacy text names the kept matches, and nothing of them is in a link or a request', () => {
  assert(read('privacy.html').includes('the line-up, the plan and the minutes of matches you keep stay in your browser. We do not receive them.'), 'the privacy text'); assert(!/past|PAST/.test(read('match-day/sheet.mjs')), 'in the sheet');
  for (const f of ['match-day/index.html', 'match-day/app/index.html', 'match-day/app/install.html', ...Object.values(SPORT_PAGES).map(x => `match-day/${x.slug}/index.html`)]) assert(read(f).includes('id="keep-match"'), f);
});

// ── The page ─────────────────────────────────────────────────────────────────
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp' };
const srv = http.createServer((q, r) => {
  let p = decodeURIComponent(new URL(q.url, 'http://x').pathname); if (p.endsWith('/')) p += 'index.html';
  const f = path.join(ROOT, p); if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'text/plain' }); fs.createReadStream(f).pipe(r);
});
await new Promise(r => srv.listen(0, '127.0.0.1', r));
const BASE = `http://127.0.0.1:${srv.address().port}`, LAST = 'courtdraw_match_day_last', pw = createRequire(import.meta.url)('playwright');
async function open(b, { size: [width, height] = [390, 664], to = '/match-day/?sport=basketball', day = SAT, blocked = false } = {}) {
  const phone = width < 900, ctx = await b.newContext({ viewport: { width, height }, hasTouch: phone, isMobile: phone, serviceWorkers: 'block' });
  await ctx.addInitScript(([no, stop]) => { if (!localStorage.getItem('courtdraw_privacy_choice')) localStorage.setItem('courtdraw_privacy_choice', no); if (stop) { const set = Storage.prototype.setItem; Storage.prototype.setItem = function (k, v) { if (k.endsWith('_last')) throw new DOMException('full', 'QuotaExceededError'); set.call(this, k, v); }; } }, [JSON.stringify({ v: 1, choice: 'no', at: new Date().toISOString() }), blocked]);
  const asked = []; await ctx.route(u => u.origin !== BASE, r => { asked.push(r.request().url()); r.abort(); });
  const p = await ctx.newPage(); p.asked = asked; p.errors = []; p.on('pageerror', e => p.errors.push(e.message)); p.setDefaultTimeout(8000); await p.clock.install({ time: new Date(`${day}T15:00:00`) }); await p.goto(BASE + to); return { ctx, p };
}
const ready = p => p.waitForFunction(() => document.querySelector('#making').hidden && document.querySelectorAll('#changes li').length > 0), plan = async p => { if (p.viewportSize().width < 900) await p.click('.steps [data-go="plan"]'); await ready(p); };
const typed = async (p, n) => { await p.fill('#names', (Array.isArray(n) ? n : ALL.slice(0, n)).join('\n')); await plan(p); }, said = p => p.textContent('#say'), stored = p => p.evaluate(k => JSON.parse(localStorage.getItem(k)), LAST), on = (p, day) => p.clock.setFixedTime(new Date(`${day}T15:00:00`));
const table = p => p.$$eval('#past-table tbody tr:not(.fix)', all => all.map(tr => [...tr.children].map(x => (x.tagName === 'TH' ? x.querySelector('span').textContent : x.textContent)).join(' '))), keepButtons = async p => [await p.isVisible('#keep-match') ? await p.textContent('#keep-match') : '', await p.isVisible('#next-match')];

test('keep, tap twice, correct the plan, keep again: one match; undo takes each step back', async b => {
  const { ctx, p } = await open(b); await typed(p, 9); same([await keepButtons(p), await p.isVisible('#past')], [['Keep for next match', false], false], 'before');
  await p.locator('#keep-match').dblclick(); same([(await stored(p)).matches.length, await p.textContent('#keep-words'), await keepButtons(p), await p.isVisible('#past-table')], [1, 'This match is kept: 2 January.', ['Kept', true], true], 'kept'); const first = await table(p); same([first.length, first[0]], [9, 'Ana 16 −2'], 'the table'); assert(/Another spelling is another player\./.test(await p.textContent('#about-past')), 'the spelling'); same(await p.evaluate(() => document.activeElement.id), 'keep-match', 'the keyboard has lost its place');
  await p.click('#changes li:nth-child(2) .row'); await p.click('#plan-men button:nth-child(1)'); await p.click('#plan-bench button:nth-child(1)'); same([await p.textContent('#keep-words'), await keepButtons(p)], ['You kept this match, and then you changed the plan.', ['Keep the changes', true]], 'changed'); await p.click('#keep-match'); const now = await stored(p); same([now.matches.length, await said(p)], [1, 'The changes are kept. See the last matches below.'], 'again'); assert(JSON.stringify(await table(p)) !== JSON.stringify(first), 'the same minutes');
  await p.click('#undo'); same([await table(p), await said(p)], [first, 'Undone: the changes in the kept match.'], 'undo 1'); await p.click('#undo'); same(await p.textContent('#keep-words'), 'This match is kept: 2 January.', 'undo 2: the swap'); await p.click('#undo'); same([await p.isVisible('#past'), await stored(p), await keepButtons(p)], [false, null, ['Keep for next match', false]], 'undo 3');
  same(p.asked.filter(u => /Ana|Bea/.test(decodeURIComponent(u))), [], 'sent'); assert(!p.errors.length, p.errors.join()); await ctx.close();
}, 'browser');
test('the next match: a fair plan again, nobody late any more, and a second entry, also without the button and after a reload', async b => {
  const { ctx, p } = await open(b); await typed(p, 9); const fair = await p.$$eval('#changes .row', all => all.map(e => e.textContent)); await p.click('[data-player="Ivy"]'); await p.selectOption('#comes', { index: 2 }); await p.check('#no-double'); await ready(p); await p.click('#keep-match'); await on(p, NEXT); await p.reload(); await ready(p); same([await p.textContent('#keep-words'), await p.isVisible('#past'), await p.isVisible('#past-table')], ['This match is kept: 2 January.', true, false], 'a week later');
  await p.click('#next-match'); same([await p.isVisible('#names'), await said(p)], [true, 'The next match. Take out who is not there.'], 'step 1'); await plan(p); assert(!/from|until/.test(await p.textContent('[data-player="Ivy"]')) && /not twice/.test(await p.textContent('[data-player="Ivy"]')), await p.textContent('[data-player="Ivy"]')); await p.click('#keep-match'); same((await stored(p)).matches.map(m => m.day), [SAT, NEXT], 'two matches'); same((await table(p))[0].split(' ').length, 4, 'two columns');
  await p.click('#undo'); await p.click('#undo'); same([(await stored(p)).matches.length, await p.textContent('#keep-words')], [1, 'This match is kept: 2 January.'], 'undo'); await on(p, '2027-01-16'); await p.click('.steps [data-go="match"]'); await p.fill('#names', ALL.slice(0, 8).join('\n')); await plan(p); same(await keepButtons(p), ['Keep for next match', false], 'another day, another team'); await p.click('#keep-match'); same((await stored(p)).matches.map(m => m.players.length), [9, 8], 'and another match'); assert(fair.length && !p.errors.length, p.errors.join()); await ctx.close();
}, 'browser');
test('correct a player: tap, type, half a minute, not there; the keyboard keeps its place, ten taps are one step for undo', async b => {
  const { ctx, p } = await open(b, { size: [1280, 800] }); await typed(p, 10); await p.click('#keep-match'); const before = await table(p); await p.focus('[data-past="Bea"]'); await p.keyboard.press('Enter'); same([await p.getAttribute('[data-past="Bea"]', 'aria-expanded'), await p.evaluate(() => document.activeElement.dataset.past), await p.locator('.fix').count()], ['true', 'Bea', 1], 'open');
  const more = p.locator('.fix button[data-by="1"]'), field = p.locator('.fix .stepper input'); await more.focus(); for (let i = 0; i < 10; i++) await p.keyboard.press('Enter'); same([await field.inputValue(), await p.evaluate(() => document.activeElement.dataset.by), await said(p)], ['26', '1', 'Bea, 2 January: 26 minutes.'], 'ten taps'); assert(/^Bea 26 \+\d/.test((await table(p))[1]), (await table(p))[1]); await p.click('#undo'); same(await table(p), before, 'one undo');
  await field.fill('12,5'); await field.press('Enter'); await field.blur(); same([await said(p), (await table(p))[1].split(' ')[1]], ['Bea, 2 January: 12½ minutes.', '12½'], 'typed'); await field.fill('many'); await field.blur(); same(await field.inputValue(), '12.5', 'a word'); await field.fill('0'); await field.blur(); await p.click('.fix button[data-by="-1"]'); same(await field.inputValue(), '0', 'not below nothing');
  await p.check('.fix input[type="checkbox"]'); same([(await table(p))[1], await field.isDisabled(), await said(p), await p.evaluate(() => document.activeElement.type)], ['Bea – –', true, 'Bea was not there: the match does not count for Bea.', 'checkbox'], 'not there'); await p.uncheck('.fix input[type="checkbox"]'); same((await table(p))[1].split(' ')[1], '0', 'there'); await p.click('[data-past="Bea"]'); same(await p.locator('.fix').count(), 0, 'closed');
  const label = await p.getAttribute('[data-past="Ana"]', 'aria-label'); assert(/^Ana, 16 minutes in 1 match, .*fair share$/.test(label), label); await p.reload(); await ready(p); await p.click('#open-past'); same((await table(p))[1].split(' ')[1], '0', 'after a reload'); assert(!p.errors.length, p.errors.join()); await ctx.close();
}, 'browser');
test('delete one match, with undo, and all of them for good; "Start again" says what stays', async b => {
  const { ctx, p } = await open(b); await typed(p, 9); await p.click('#keep-match'); await on(p, NEXT); await p.click('#next-match'); await plan(p); await p.click('#keep-match'); same(await p.$$eval('#past-list span', all => all.map(e => e.textContent)), ['9 January, 9 players', '2 January, 9 players'], 'the list'); await p.click('#past-list li:nth-child(2) button'); same([(await stored(p)).matches.map(m => m.day), await said(p)], [[NEXT], 'The match of 2 January is deleted. Undo brings it back.'], 'one'); await p.click('#undo'); same((await stored(p)).matches.map(m => m.day), [SAT, NEXT], 'undo');
  await p.click('.steps [data-go="match"]'); await p.click('#again'); assert(/The last matches stay/.test(await p.textContent('#sure-words')), 'what stays'); await p.click('#yes'); same([(await stored(p)).matches.length, await p.inputValue('#names'), await said(p)], [2, '', 'The team is deleted. The last matches are still in step 3.'], 'start again'); await p.click('.steps [data-go="plan"]'); await p.click('#open-past'); same((await table(p)).length, 9, 'without a team the table is there');
  await p.click('#forget'); same([await p.textContent('#forget-words'), await p.evaluate(() => document.activeElement.id)], ['Delete all kept matches in basketball from this device? You cannot undo this.', 'forget-no'], 'the question'); await p.click('#forget-no'); same((await stored(p)).matches.length, 2, 'no'); await p.click('#forget'); await p.click('#forget-yes'); same([await stored(p), await p.isVisible('#past'), await p.isDisabled('#undo')], [null, false, true], 'yes'); assert(!/Ana|Ivy/.test(await p.evaluate(() => JSON.stringify({ ...localStorage }))), 'names are left');
  await p.click('.steps [data-go="match"]'); await p.click('#again'); assert(!/last matches/.test(await p.textContent('#sure-words')), 'nothing stays'); assert(!p.errors.length, p.errors.join()); await ctx.close();
}, 'browser');
test('not in sets and not by lines; a shared sheet has none of it; a full storage says so; a broken one is empty', async b => {
  for (const [sport, n, shown] of [['volleyball', 10, false], ['ice_hockey', 12, false], ['netball', 10, true], ['football', 13, true]]) { const { ctx, p } = await open(b, { to: `/match-day/?sport=${sport}` }); await typed(p, n); same(await p.isVisible('#keep-box'), shown, sport); if (sport === 'football') { await p.click('#keep-match'); same((await table(p))[0], 'Ana 60 –', 'in goal'); } await ctx.close(); }
  const { ctx, p } = await open(b); await typed(p, 9); await p.click('#keep-match'); await p.evaluate(() => { navigator.share = async x => { window.sent = x.url; }; }); await p.click('#share'); await p.click('#with-names'); await p.waitForFunction(() => window.sent); const link = await p.evaluate(() => window.sent), other = await ctx.newPage(); await other.goto(link); assert(await other.isVisible('#shared-title') && !await other.isVisible('#keep-box') && !await other.isVisible('#past'), 'over a shared sheet');
  await p.evaluate(k => localStorage.setItem(k, '{"v":1,"matches":[{"id":1,"day":"<b>"}]}'), LAST); await p.reload(); await ready(p); same([await p.isVisible('#past'), await keepButtons(p)], [false, ['Keep for next match', false]], 'broken'); assert(!p.errors.length, p.errors.join()); await ctx.close();
  const full = await open(b, { blocked: true }); await typed(full.p, 9); await full.p.click('#keep-match'); same([await said(full.p), await keepButtons(full.p), await full.p.isVisible('#past')], ['Your browser blocks storage: nothing was kept.', ['Keep for next match', false], false], 'full'); assert(!full.p.errors.length, full.p.errors.join()); await full.ctx.close();
}, 'browser');
test('the next plan: who had less gets more, the switch, undo, a correction in the table, and a reload', async b => {
  const { ctx, p } = await open(b); await typed(p, 11); const mins = () => p.$$eval('#minutes-of .row', all => Object.fromEntries(all.map(e => [e.dataset.player, parseFloat(e.querySelector('.min').textContent)]))), fair = await mins(); assert(!await p.isVisible('#even-box'), 'without a match'); await p.click('#keep-match'); assert(!await p.isVisible('#even-box'), 'the match itself'); same(await mins(), fair, 'kept');
  await on(p, NEXT); await p.click('#next-match'); await plan(p); const now = await mins(), less = Object.keys(fair).filter(n => fair[n] === Math.min(...Object.values(fair))); same([await p.isChecked('#even-on'), less.every(n => now[n] >= fair[n]), JSON.stringify(now) !== JSON.stringify(fair)], [true, true, true], JSON.stringify([fair, now])); const told = await p.textContent('#even-words'); assert(told.startsWith(`Less so far: ${less[0]}`) && told.endsWith('more where it fits.'), told);
  await p.uncheck('#even-on'); await ready(p); same([await mins(), await p.textContent('#even-words')], [fair, 'Now this match is fair by itself.'], 'off'); await p.reload(); await ready(p); same([await p.isChecked('#even-on'), await mins()], [false, fair], 'off after a reload'); await p.click('#undo'); await ready(p); same([await p.isChecked('#even-on'), await mins()], [true, now], 'undo'); await p.reload(); await ready(p); same(await mins(), now, 'after a reload');
  await p.click('#open-past'); await p.click(`[data-past="${less[0]}"]`); for (let i = 0; i < 12; i++) await p.click('.fix button[data-by="1"]'); await ready(p); assert(!(await p.textContent('#even-words')).includes(less[0]), 'still less'); await p.click('#undo'); await ready(p); same([await mins(), await p.textContent('#even-words')], [now, told], 'twelve taps, one undo');
  await p.click('#keep-match'); same([await mins(), await p.textContent('#keep-words')], [now, 'This match is kept: 9 January.'], 'kept as it was'); assert(!p.errors.length, p.errors.join()); await ctx.close();
  const nine = await open(b); await typed(nine.p, 9); await nine.p.click('#keep-match'); await on(nine.p, NEXT); await nine.p.click('#next-match'); await plan(nine.p); same(await nine.p.textContent('#even-words'), 'So far everybody has had about a fair share.', 'less than half a turn'); await nine.ctx.close();
}, 'browser');
test('two tabs: a match kept in the other one is not lost', async b => {
  const { ctx, p } = await open(b); await typed(p, 9); const two = await ctx.newPage(); two.setDefaultTimeout(8000); await two.goto(`${BASE}/match-day/`); await two.click('.steps [data-go="match"]'); await two.check('[name="sport"][value="football"]'); await two.click('.steps [data-go="plan"]'); await ready(two); await two.click('#keep-match'); await p.click('#keep-match'); same((await stored(p)).matches.map(m => m.sport), ['football', 'basketball'], 'both'); await ctx.close();
}, 'browser');
test('it fits: 320, a folded Duo, iPad and computer, five matches, long names, large text; every button is large enough', async b => {
  const names = ['Alexander', 'Charlotte', 'Maximilian-Alexander', 'Bo', 'Mohammed', 'Wendy', 'Anne-Sophie K', '<b>Zoé</b>', 'Ivy', 'Jo', 'Kai'];
  for (const [width, height, text] of [[320, 568], [320, 568, 2], [360, 640], [390, 664], [540, 720], [820, 1180], [1180, 820], [1440, 900]]) {
    const { ctx, p } = await open(b, { size: [width, height], to: '/match-day/?sport=football', day: '2026-12-05' }), what = `${width}${text ? ', large text' : ''}`; await typed(p, names); await p.fill('#minutes', '25').catch(() => {}); for (const day of ['2026-12-12', '2026-12-19', '2026-12-26', SAT, NEXT, '2027-01-16']) { await on(p, day); if (await p.isVisible('#next-match')) { await p.click('#next-match'); await plan(p); } await p.click('#keep-match'); }
    if (text) await p.addStyleTag({ content: 'html { font-size: 200%; }' }); await p.click('[data-past="Alexander"]'); await p.click('[data-past="Mohammed"]');
    const got = await p.evaluate(screen => ({ wide: document.documentElement.scrollWidth - screen, inside: document.querySelector('#past-scroll').scrollWidth - document.querySelector('#past-scroll').clientWidth, small: [...document.querySelectorAll('#past button, #keep-box button, #past label.check, #even-box label, #past .stepper input')].filter(e => { const r = e.getBoundingClientRect(); return r.width && (r.height < 43.5 || r.width < 43.5); }).map(e => e.textContent || e.tagName), columns: document.querySelectorAll('#past-table thead th').length, bold: document.querySelectorAll('#past-table b b').length, short: ['Alexander', 'Charlotte', 'Mohammed'].filter(n => document.querySelector(`[data-past="${n}"] span`).getClientRects().length > 1) }), width);
    same([got.wide <= 0, text ? true : got.inside <= 0, got.small, got.columns, got.bold, text ? [] : got.short], [true, true, [], 7, 0, []], what); assert(!p.errors.length, p.errors.join()); await ctx.close();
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
