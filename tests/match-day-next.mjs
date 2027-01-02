// Match Day, who starts in the next match: a player who is behind from the last matches
// comes into the start, where it makes the shares fairer and where he can play. The coach
// sees it, can go back, and is asked where nobody knows.
//
// The rules in Node, then the page in Chromium and WebKit.
//
// Run: node tests/match-day-next.mjs [part of a test name]

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import * as T from '../match-day/teams.mjs';
import * as H from '../match-day/past.mjs';
import { inputOf, lengthOf, schedule, secondKeeper } from '../match-day/schedule.mjs';
import { packTeam, unpackTeam } from '../match-day/carry.mjs';
import { tried } from './lib/why.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const tests = [];
const test = (name, fn, only) => tests.push({ name, fn, only });
function assert(cond, msg) { if (!cond) throw new Error(msg || 'assertion failed'); }
const same = (got, want, what) => assert(JSON.stringify(got) === JSON.stringify(want), `${what}: ${JSON.stringify(got)}, not ${JSON.stringify(want)}`);

const ALL = 'Ada Bea Cleo Dia Eve Fay Gia Hana Ida Jo Kim Lou May Nia Ola Pip Quinn Rae Sam Tess'.split(' '), SAT = '2027-01-02', NEXT = '2027-01-09', THIRD = '2027-01-16';
const named = (game, names) => T.setText(T.setGame(T.fresh(), game), names.join('\n')), team = (game, n) => named(game, ALL.slice(0, n));
const mins = s => Object.fromEntries(schedule(s).players.map(p => [p.name, p.total]));
const next = (past, s, names, day, auto = true) => H.withLast(past, T.setText(auto ? H.nextStart(s) : s, names.join('\n')), day);
// How far the one who had least is behind the others, in turns.
function behind(past, s) { const all = H.pastTable(past, T.GAMES[s.game].sport, s.names).rows.filter(r => r.here && r.fair).map(r => r.ahead); return (all.reduce((a, b) => a + b, 0) / all.length - Math.min(...all)) / lengthOf(s); }
function season(game, n, { matches = 3, auto = true, missing = false } = {}) {
  let s = team(game, n), past = H.noPast(), swaps = 0;
  for (let m = 0; m < matches; m++) { const day = `2027-02-0${m + 1}`; if (m) { past = H.nextPast(past); s = next(past, s, ALL.slice(0, n).filter((_, i) => !(missing && i === (m * 3 + n - 2) % n)), day, auto); swaps += H.newInStart(s).on.length; } assert(T.isState(s), 'no state'); past = H.keepPast(past, s, day); }
  return { s, past, swaps, worst: behind(past, s) };
}

// ── The rule ─────────────────────────────────────────────────────────────────
test('the example of netball: ten players, then nine; who sat at the start of the first match is not behind after three', () => {
  let s = team('netball', 10), past = H.keepPast(H.noPast(), s, SAT); same([mins(s).Hana, mins(s).Jo], [20, 20], 'the first match'); const nine = ALL.slice(0, 9);
  for (const [day, auto, want] of [[NEXT, false, 30], [NEXT, true, 40]]) same(mins(next(H.nextPast(past), s, nine, day, auto)).Hana, want, auto ? 'now' : 'before');
  s = next(past = H.nextPast(past), s, nine, NEXT); same([H.newInStart(s), H.whoGetsMore(s, ['Hana'])], [{ on: [['Hana', 'GK']], moves: [], off: ['Ada'] }, { more: ['Hana'], same: [], less: [] }], 'Hana starts'); past = H.keepPast(past, s, NEXT);
  s = next(past = H.nextPast(past), s, nine, THIRD); past = H.keepPast(past, s, THIRD); assert(behind(past, s) < 0.5, `${behind(past, s)} turns behind`);
});
for (const game of ['netball', 'handball', 'lacrosse', '9v9', '7v7', '11v11', '5v5', 'futsal', 'hockey_7v7']) test(`three and six matches, ${game}: odd and even numbers, and with somebody missing nobody is more than one turn behind, and more than three quarters only where it was so before`, () => {
  const size = team(game, 1).court.length; let better = 0;
  for (const more of [1, 2, 3, 4, 5]) for (const missing of [false, true]) if (!missing || more > 1) for (const matches of [3, 6]) { const o = { matches, missing }, now = season(game, size + more, o), old = season(game, size + more, { ...o, auto: false }), what = `${size + more} players, ${matches} matches${missing ? ', one missing' : ''}`;
    assert(now.worst <= 1 && (now.worst <= 0.75 || now.worst <= old.worst + 1e-9), `${what}: ${now.worst.toFixed(2)} turns, before ${old.worst.toFixed(2)}`); if (now.worst < old.worst - 0.2) better++; }
  if (/netball|handball|7v7$/.test(game) && game !== 'hockey_7v7') assert(better, 'it never helps');
});
test('when nobody is behind, or the switch is off, the start and the plan are as they were', () => {
  for (const [game, n] of [['5v5', 10], ['9v9', 13], ['handball', 9]]) { const s = team(game, n), past = H.nextPast(H.keepPast(H.noPast(), s, SAT)), now = H.withLast(past, H.nextStart(s), NEXT); same([now.court, now.bench, now.owed, inputOf(now)], [s.court, s.bench, undefined, inputOf(s)], game); }
  const s = team('7v7', 8), past = H.nextPast(H.setPastMinutes(H.keepPast(H.noPast(), s, SAT), 1, 'Hana', 0)), now = H.withLast(past, H.nextStart(s), NEXT), off = H.shareLast(past, now, NEXT, false); assert(now.court.join() !== s.court.join(), 'nobody moved'); same([off.court, off.bench], [s.court, s.bench], 'off'); same(H.shareLast(past, off, NEXT, true).court, now.court, 'on again'); assert(H.withLast(past, now, NEXT) === now, 'not twice the same');
});
test('the goalkeeper stays in goal, and the one of the second half is not moved into the field', () => {
  for (const changes of [false, true]) for (const game of ['7v7', 'handball', '9v9']) for (const more of [1, 2, 3]) { const s = { ...team(game, team(game, 1).court.length + more), keeperChanges: changes }; let past = H.keepPast(H.noPast(), s, SAT); for (const p of s.bench) past = H.setPastMinutes(past, 1, p, 0);
    const now = H.withLast(H.nextPast(past), H.nextStart(s), NEXT); same([now.court[0], changes && secondKeeper(now)], [s.court[0], changes && secondKeeper(s)], `${game} ${more} ${changes}`); }
});
test('nobody is moved to a place he has not had: that is proposed, and the coach says yes', () => {
  const s = team('netball', 8); let past = H.nextPast(H.keepPast(H.noPast(), s, SAT)); past = { ...past, matches: past.matches.map(({ places, ...m }) => m) };   // kept before this version
  for (const p of s.bench) past = H.setPastMinutes(past, 1, p, 0); const now = H.withLast(past, H.nextStart(s), NEXT), ask = H.proposal(past, now, NEXT); same(now.court, s.court, 'not by itself'); assert(ask?.on === 'Hana' && s.court.includes(ask.off) && T.spotsOf(s)[s.court.indexOf(ask.off)][0] === ask.place, JSON.stringify(ask));
  const yes = H.withLast(past, H.agree(now, ask), NEXT); same([H.newInStart(yes), yes.court.indexOf('Hana'), T.isState(yes)], [{ on: [['Hana', ask.place]], moves: [], off: [ask.off] }, s.court.indexOf(ask.off), true], 'yes'); same([H.proposal(past, T.ownStart(now), NEXT), H.proposal(past, T.madeOwn(now, now), NEXT)], [null, null], 'a line-up of his own is not asked about');
  const no = H.withLast(past, H.refuse(now, ask), NEXT); same([no.court, H.proposal(past, no, NEXT), T.isState(no), unpackTeam(packTeam(no)).starts], [s.court, null, true, no.starts], 'no: nobody is asked about Hana again');
  const later = H.withLast(past, H.nextStart(no), THIRD), again = H.proposal(past, later, THIRD); assert(again && again.place !== ask.place, `the same question a week later: ${JSON.stringify(again)}`);
  const only = { ...past, matches: past.matches.map(m => ({ ...m, places: m.players.map(([n]) => (n === 'Hana' ? ['WD'] : [])) })) }; same(H.withLast(past = only, H.nextStart(s), NEXT).court.indexOf('Hana'), 2, 'to the place she had');
});
test('rugby: nobody without a tick comes into the front row', () => {
  let s = named('rugby_7', ALL.slice(0, 8)); for (const n of ALL.slice(0, 3)) for (const r of ['prop', 'hooker']) s = T.setTick(s, n, r, true); let past = H.keepPast(H.noPast(), s, SAT); past = { ...past, matches: past.matches.map(m => ({ ...m, places: m.players.map(() => ['1', '2', '3', '4', '5', '6', '7']) })) }; for (const p of s.bench) past = H.setPastMinutes(past, 1, p, 0);
  const now = H.withLast(H.nextPast(past), H.nextStart(s), NEXT); same([now.court.slice(0, 3), T.isState(now), H.newInStart(now).on.length > 0], [ALL.slice(0, 3), true, true], 'front row');
});
test('who is missing, a new formation: the coach’s line-up is changed, and the start is found again; his own stays', () => {
  const s = team('7v7', 9), only = s.bench[0]; let past = H.keepPast(H.noPast(), s, SAT); past = H.nextPast(H.setPastMinutes(past, 1, only, 0)); const now = H.withLast(past, H.nextStart(s), NEXT), { on: [[on]], off: [off] } = H.newInStart(now); same(on, only, 'who starts');
  const gone = H.withLast(past, T.setText(now, s.names.filter(n => n !== on).join('\n')), NEXT); same(gone.court, T.setText(s, gone.text).court, `without ${on}`); assert(gone.court.includes(off), `${off} sits for nobody`);
  const other = H.withLast(past, T.setFormation(now, '3-2-1'), NEXT); same(T.oldStart(other).court, T.setFormation(s, '3-2-1').court, 'formation'); same(H.withLast(past, T.setText(now, now.text.replace(on, 'Zoe')), NEXT).names.includes('Zoe'), true, 'another name');
  const at = now.court.indexOf(on), own = T.swap(now, { court: at }, { bench: 1 }); same([own.starts.own, H.withLast(past, own, NEXT).court, H.newInStart(own).on], [true, own.court, []], 'his own'); same(H.withLast(past, T.setText(own, `${own.text}\nZoe`), NEXT).court, own.court, 'his own, with one more');
});

// ── Only this time (Ultron, 1 January) ───────────────────────────────────────
const week = m => `2027-03-${String(m * 7 + 1).padStart(2, '0')}`;
test('"this time" is only this time: every next match begins from the coach’s own line-up, and who starts is said every time', () => {
  for (const [game, n] of [['netball', 9], ['7v7', 8], ['7v7', 9], ['handball', 9]]) { const own = team(game, n); let s = own, past = H.noPast(), changed = 0;
    for (let m = 0; m < 6; m++) { if (m) { past = H.nextPast(past); s = H.withLast(past, H.nextStart(s), week(m)); const { on, moves } = H.newInStart(s), other = s.court.filter((x, i) => x !== own.court[i]); same([T.oldStart(s).court, T.oldStart(s).bench], [own.court, own.bench], `${game} ${n}, match ${m + 1}: his own`); same([...on, ...moves].map(x => x[0]).sort(), other.sort(), `${game} ${n}, match ${m + 1}: who is named`); changed += on.length; } past = H.keepPast(past, s, week(m)); if (!m) past = H.setPastMinutes(past, 1, s.bench[0], 0); }
    assert(changed, `${game} ${n}: nobody was moved, the test says nothing`); }
});
test('who was missing comes back to his own place, also when the name was deleted letter by letter', () => {
  const s = team('netball', 9), past = H.nextPast(H.keepPast(H.noPast(), s, SAT)), begin = H.withLast(past, H.nextStart(s), NEXT), rest = ALL.slice(1, 9).join('\n'); let now = begin;
  for (const word of ['Ad', 'A', '']) now = H.withLast(past, T.setText(now, `${word}\n${rest}`), NEXT); same([now.court.includes('Ada'), H.newInStart(now).on, H.newInStart(now).off, T.isState(now)], [false, [['Hana', 'GK']], [], true], 'without Ada');
  const kept = H.keepPast(past, now, NEXT); let back = H.nextStart(now); for (const word of ['A', 'Ad', 'Ada']) back = H.withLast(H.nextPast(kept), T.setText(back, `${rest}\n${word}`), THIRD); same([back.starts.base.court[0], T.oldStart(back).court], ['Ada', s.court], 'Ada is back'); same(unpackTeam(packTeam(now)).starts, now.starts, 'who is missing comes along into the app');
  const fixed = H.withLast(past, T.setText(begin, begin.text.replace('Ada', 'Adele')), NEXT); same([T.oldStart(fixed).court[0], T.oldStart(H.nextStart(fixed)).court[0]], ['Adele', 'Adele'], 'a name that is corrected');
});
test('what the coach changes himself is his line-up from then on, and who was moved for one match goes back', () => {
  const s = team('netball', 9); let past = H.keepPast(H.noPast(), s, SAT); past = H.nextPast(H.setPastMinutes(past, 1, 'Hana', 0)); const now = H.withLast(past, H.nextStart(s), NEXT), at = now.court.indexOf('Hana'); assert(at >= 0, 'Hana sits');
  const [a, b] = [0, 1, 2, 3, 4, 5, 6].filter(i => now.court[i] === s.court[i]), mine = T.swap(now, { court: a }, { court: b }); same([mine.court[at], H.newInStart(mine).on.map(x => x[0]), H.withLast(past, mine, NEXT).court], ['Hana', H.newInStart(now).on.map(x => x[0]), mine.court], 'in this match'); const next = T.oldStart(H.nextStart(mine)).court, want = [...s.court]; [want[a], want[b]] = [want[b], want[a]]; same(next, want, 'in the next one');
  const hers = T.swap(now, { court: at }, { court: at ? 0 : 3 }); same([T.oldStart(H.nextStart(hers)).court, H.newInStart(hers).on], [hers.court, []], 'he has moved her himself'); const old = T.oldStart(now), back = T.madeOwn(old, old); same([H.withLast(past, back, NEXT).court, T.oldStart(H.nextStart(back)).court], [s.court, s.court], 'the old line-up');
  const others = H.nextStart(T.setText(now, ALL.slice(10, 19).join('\n'))); same([others.starts.base.court, H.newInStart(others).on], [others.court, []], 'another team');
});
test('a third player makes room when both places are known, and all three are named', () => {
  // With eight there are four turns more than three for everybody: Hana and Eve both get one, and Hana only from the start.
  const s = team('netball', 8); let past = H.keepPast(H.noPast(), s, SAT); for (const n of s.names) past = H.setPastMinutes(past, 1, n, { Hana: 0, Eve: 0 }[n] ?? 40); past = H.nextPast({ ...past, matches: past.matches.map(m => ({ ...m, places: m.players.map(([n]) => ({ Hana: ['WA'], Eve: ['WA', 'GK'] }[n] ?? [])) })) });
  const base = T.swap(T.ownStart(s), { court: 4 }, { court: T.spotsOf(s).findIndex(([p]) => p === 'WA') }), now = H.withLast(past, H.nextStart(base), NEXT); const { on, moves, off } = H.newInStart(now); same([on, moves, off], [[['Hana', 'WA']], [['Eve', 'GK']], ['Ada']], 'who is where');
});
test('in one match nobody gets more than one turn above the fair share, and only one plays all of it while one sits twice', () => {
  const wrong = []; let played = 0;
  for (const [game, sizes] of [['netball', [9, 10]], ['7v7', [8, 9, 10]], ['9v9', [11, 12, 13]], ['handball', [9, 10]], ['11v11', [15]]]) for (const size of sizes) for (const kind of ['all there', 'one missing', 'one new', 'one with 10 minutes']) { let s = team(game, size), past = H.noPast();
    for (let m = 0; m < 6; m++) { if (m) { past = H.nextPast(past); const names = ALL.slice(0, size).filter((_, i) => kind !== 'one missing' || m % 2 === 0 || i !== (m * 3) % size); s = H.withLast(past, T.setText(H.nextStart(s), [...names, ...(kind === 'one new' && m > 1 ? ['Zoe'] : [])].join('\n')), week(m)); for (let a; (a = H.proposal(past, s, week(m)));) s = H.withLast(past, H.agree(s, a), week(m)); }
      const turn = lengthOf(s), all = schedule(s).players.filter(p => p.target !== null), whole = s.periods * s.minutes, fair = p => p.share ?? p.target; for (const p of all) { played++; const over = (p.total - fair(p)) / turn, twice = all.filter(x => x.total <= whole - 2 * turn).length; if (over > 1 + 1e-9 || (p.total === whole && fair(p) <= whole - turn + 1e-9 && twice > 1)) wrong.push(`${game} ${size}, ${kind}, match ${m + 1}: ${p.name} ${p.total}, fair ${fair(p).toFixed(1)}, ${twice} sit twice`); }
      past = H.keepPast(past, s, week(m)); if (kind.endsWith('minutes') && (m === 0 || m === 3)) past = H.setPastMinutes(past, past.open, ALL[m + 2], 10); } }
  same(wrong, [], `of ${played}`);
});
test('in all sports nobody gets less than the whole turns of the fair share, and nobody more than one turn above it', () => {
  const wrong = []; let played = 0, limits = 0, seed = 11; const any = k => { seed = seed * 48271 % 2147483647; return seed % k; }, many = [...ALL, 'Uma', 'Vic', 'Wes'];
  for (const game of Object.keys(T.GAMES)) for (const more of [1, 2, 4]) { let s = T.setGame(T.fresh(), game); const size = T.spotsOf(s).length + more; if (size > many.length) continue; s = T.setText(s, many.slice(0, size).join('\n')); if (!H.hasPast(s)) continue; let past = H.noPast(); const front = T.frontOf(s) ? T.sportOf(s).front : [];
    for (const name of front.length ? s.names : []) for (const role of new Set(front)) s = T.setTick(s, name, role, true);
    for (let m = 0; m < 4; m++) { if (m) { past = H.nextPast(past); const gone = m === 2 ? any(size) : -1; s = H.withLast(past, T.setText(H.nextStart(s), many.slice(0, size).filter((_, i) => i !== gone).join('\n')), week(m)); for (let a; (a = H.proposal(past, s, week(m)));) s = H.withLast(past, H.agree(s, a), week(m)); }
      if (s.owed) for (const p of schedule(s).players.filter(x => x.target !== null)) { played++; const fair = (p.share ?? p.target) / lengthOf(s), turns = p.total / lengthOf(s), whole = Math.abs(fair - Math.round(fair)) < 1e-9, least = whole ? Math.round(fair) - 1 : Math.floor(fair); if (turns <= least + 1e-9) limits++; if (turns < least - 1e-9 || turns > fair + 1 + 1e-9) wrong.push(`${game} ${size}, match ${m + 1}: ${p.name} ${turns} turns, fair ${fair.toFixed(2)}`); }
      past = H.keepPast(past, s, week(m)); if (m !== 1) past = H.setPastMinutes(past, past.open, s.names[any(s.names.length)], 5 * any(3)); } }
  same(wrong, [], `of ${played}`); assert(played > 1000 && limits > 100, `${played} players, ${limits} at the limit`);
});
test('the third match of eight in netball: nobody plays half a match where nearly all of it is fair', () => {
  let s = team('netball', 8), past = H.noPast(); for (let m = 0; m < 3; m++) { if (m) { past = H.nextPast(past); s = next(past, s, s.names, week(m)); } const all = Object.values(mins(s)); assert(Math.min(...all) >= 30 || !m, `match ${m + 1}: ${all}`); past = H.keepPast(past, s, week(m)); }
});
test('into the app it comes along, what is broken is refused, and a kept plan stays as it was played', () => {
  const s = team('7v7', 8); let past = H.setPastMinutes(H.keepPast(H.noPast(), s, SAT), 1, 'Hana', 0); const now = H.withLast(H.nextPast(past), H.nextStart(s), NEXT); assert(H.newInStart(now).on.length, 'nobody moved'); const back = unpackTeam(packTeam(now)); same([back.starts, back.court, back.bench], [now.starts, now.court, now.bench], 'team');
  same(H.unpackPast(H.packPast(past, 'football')).matches, past.matches, 'places'); same([{ ...now.starts, base: { court: ['Ada'], bench: [] } }, { ...now.starts, ok: 1 }, null, { base: now.starts.base }, { ...now.starts, base: { ...now.starts.base, bench: ['Ada'] } }, { ...now.starts, quiet: [1] }].map(starts => T.isState({ ...now, starts })), Array(6).fill(false), 'broken');
  const bad = JSON.parse(H.writePast(past)); bad.matches[0].places = 'GK'; same([H.readPast(JSON.stringify(bad)).matches.length, H.readPast(JSON.stringify(bad)).matches[0].places], [1, undefined], 'places that are none');
  past = H.keepPast(H.nextPast(past), now, NEXT); same(H.pastOf(past, now, NEXT), 'kept', 'kept'); assert(H.withLast(H.setPastMinutes(past, 2, 'Ada', 0), now, NEXT) === now, 'the plan that was played has changed');
});
test('a player is only said to get more when this plan gives more than a fair share', () => {
  const s = team('netball', 9), past = H.nextPast(H.keepPast(H.noPast(), team('netball', 10), SAT)), old = next(past, team('netball', 10), ALL.slice(0, 9), NEXT, false); same([H.farBehind(past, old, NEXT), H.whoGetsMore(old, ['Hana'])], [['Hana'], { more: [], same: ['Hana'], less: [] }], 'the old start'); assert(s.names.length === 9, 'nine');
});

// ── The page ─────────────────────────────────────────────────────────────────
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp' };
const srv = http.createServer((q, r) => {
  let p = decodeURIComponent(new URL(q.url, 'http://x').pathname); if (p.endsWith('/')) p += 'index.html';
  const f = path.join(ROOT, p); if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'text/plain' }); fs.createReadStream(f).pipe(r);
}, 'browser');
await new Promise(r => srv.listen(0, '127.0.0.1', r));
const BASE = `http://127.0.0.1:${srv.address().port}`, LAST = 'courtdraw_match_day_last', pw = createRequire(import.meta.url)('playwright');
async function open(b, { size: [width, height] = [390, 664], to = '/match-day/?sport=netball', day = SAT, blocked = false } = {}) {
  const phone = width < 900, ctx = await b.newContext({ viewport: { width, height }, hasTouch: phone, isMobile: phone, serviceWorkers: 'block' });
  await ctx.addInitScript(([no, stop]) => { if (!localStorage.getItem('courtdraw_privacy_choice')) localStorage.setItem('courtdraw_privacy_choice', no); if (stop) { const set = Storage.prototype.setItem; Storage.prototype.setItem = function (k, v) { if (k.endsWith('_last')) throw new DOMException('full', 'QuotaExceededError'); set.call(this, k, v); }; } }, [JSON.stringify({ v: 1, choice: 'no', at: new Date().toISOString() }), blocked]);
  const asked = []; await ctx.route(u => u.origin !== BASE, r => { asked.push(r.request().url()); r.abort(); });
  const p = await ctx.newPage(); p.asked = asked; p.errors = []; p.on('pageerror', e => p.errors.push(e.message)); p.setDefaultTimeout(8000); await p.clock.install({ time: new Date(`${day}T15:00:00`) }); await p.goto(BASE + to); return { ctx, p };
}
const ready = p => p.waitForFunction(() => document.querySelector('#making').hidden && document.querySelectorAll('#changes li').length > 0), plan = async p => { if (p.viewportSize().width < 900) await p.click('.steps [data-go="plan"]'); await ready(p); };
const typed = async (p, n) => { await p.fill('#names', (Array.isArray(n) ? n : ALL.slice(0, n)).join('\n')); await plan(p); }, said = p => p.textContent('#say'), stored = p => p.evaluate(k => JSON.parse(localStorage.getItem(k)), LAST), on = (p, day) => p.clock.setFixedTime(new Date(`${day}T15:00:00`));
const table = p => p.$$eval('#past-table tbody tr:not(.fix)', all => all.map(tr => [...tr.children].map(x => (x.tagName === 'TH' ? x.querySelector('span').textContent : x.textContent)).join(' '))), keepButtons = async p => [await p.isVisible('#keep-match') ? await p.textContent('#keep-match') : '', await p.isVisible('#next-match')];

const nine = ALL.slice(0, 9), LINE = 'Hana starts as GK this time, Ada is on the bench.', starters = p => p.$$eval('#men button b', all => all.map(b => b.textContent)), to = (p, step) => (p.viewportSize().width < 900 ? p.click(`.steps [data-go="${step}"]`) : null);
const hana = p => p.$$eval('#minutes-of li', all => all.map(li => [li.querySelector('.name').firstChild.textContent, parseFloat(li.querySelector('.min').textContent)]).find(x => x[0] === 'Hana')[1]);
async function second(b, o) { const x = await open(b, o), { p } = x; await typed(p, ALL.slice(0, 10)); await p.click('#keep-match'); await on(p, NEXT); return x; }
test('the next match without Jo: the page says who starts, in the line-up and in the plan, and there is a way back', async b => {
  for (const size of [[390, 664], [1280, 800]]) { const { ctx, p } = await second(b, { size }), wide = size[0] > 900; await p.click('#next-match'); await p.fill('#names', nine.join('\n')); assert((await said(p)).includes(LINE), `said: ${await said(p)}`);
    if (!wide) { await to(p, 'line-up'); same([await p.textContent('#start-words'), await p.textContent('#start-old')], [LINE, 'My line-up'], 'in the line-up'); } assert((await starters(p))[0] === 'Hana', 'the line-up'); await plan(p); same([await p.textContent('#start-words'), await p.textContent('#even-words'), await hana(p), await p.isVisible('#can-yes')], [`${LINE} Change it in ${wide ? 'the line-up' : 'step 2'}.`, 'Less so far: Hana. They get more where it fits.', 40, false], 'in the plan');
    await p.click('#start-old'); await ready(p); same([await p.isVisible('#start-box'), await hana(p), await p.textContent('#even-words')], [false, 30, 'Less so far: Hana. Hana gets the same as the others this time.'], 'the old line-up'); assert((await starters(p))[0] === 'Ada' || !wide, 'Ada starts'); assert(await p.evaluate(() => document.activeElement.id === 'even-on'), 'where the keyboard is');
    await p.click('#undo'); await ready(p); same([(await p.textContent('#start-words')).startsWith(LINE), await hana(p), await p.textContent('#start-old')], [true, 40, 'Back to my line-up'], 'undo'); await p.reload(); await ready(p); same([await p.isVisible('#start-words'), await hana(p)], [true, 40], 'after a reload');
    await p.uncheck('#even-on'); await ready(p); same([await p.isVisible('#start-box'), await hana(p)], [false, 30], 'the switch is off'); await p.check('#even-on'); await ready(p); same(await hana(p), 40, 'on again'); await p.click('#keep-match'); same(await p.isVisible('#start-box'), false, 'a match that was played'); same(p.errors, [], 'errors'); await ctx.close(); }
}, 'browser');
test('the coach moves somebody: the line-up is his own, and nothing is changed in it any more', async b => {
  const { ctx, p } = await second(b); await p.click('#next-match'); await p.fill('#names', nine.join('\n')); await to(p, 'line-up'); await p.click('#men button >> nth=0'); await p.click('#bench button >> nth=0'); const own = await starters(p); same(await p.isVisible('#start-box'), false, 'the line'); await to(p, 'match'); await p.fill('#names', [...nine, 'Zoe'].join('\n')); await to(p, 'line-up'); same(await starters(p), own, 'his own'); await ctx.close();
}, 'browser');
test('the next week without the button: another list is the next match too', async b => {
  const { ctx, p } = await second(b); await p.reload(); await to(p, 'match'); await p.fill('#names', nine.join('\n')); await plan(p); same([await p.textContent('#start-words'), await hana(p)], [`${LINE} Change it in step 2.`, 40], 'without the button'); await ctx.close();
}, 'browser');
test('where nobody knows if she can play there, the page asks, and does it after a yes', async b => {
  const { ctx, p } = await second(b); await p.evaluate(k => { const x = JSON.parse(localStorage.getItem(k)); for (const m of x.matches) delete m.places; localStorage.setItem(k, JSON.stringify(x)); }, LAST); await p.reload(); await p.click('#next-match'); await p.fill('#names', nine.join('\n')); await plan(p); same([await p.textContent('#can-words'), await p.textContent('#even-words'), await p.textContent('#can-yes'), await p.textContent('#can-no')], ['Can Hana start as GK? Then the minutes are fairer.', '', 'Yes', 'No'], 'the question');
  const [yes, no] = [await p.locator('#can-yes').boundingBox(), await p.locator('#can-no').boundingBox()]; assert(yes.y === no.y && yes.x + yes.width <= no.x && Math.min(yes.height, no.height, yes.width, no.width) >= 44, JSON.stringify([yes, no]));
  same([await p.isVisible('#start-words'), await hana(p)], [false, 30], 'nothing is done yet'); await p.click('#can-no'); await ready(p); same([await p.isVisible('#start-box'), await hana(p), await said(p), await p.textContent('#even-words')], [false, 30, 'The start stays as it is.', 'Less so far: Hana. Hana gets the same as the others this time.'], 'after the no'); await p.click('#undo'); await ready(p); await p.click('#can-yes'); await ready(p); same([await p.textContent('#start-words'), await hana(p), await p.isVisible('#can-yes')], [`${LINE} Change it in step 2.`, 40, false], 'after the yes'); await p.click('#undo'); await ready(p); same([await p.isVisible('#can-yes'), await hana(p)], [true, 30], 'undo'); same(p.errors, [], 'errors'); await ctx.close();
}, 'browser');
test('who is more than two turns behind catches up step by step, and the page says so', async b => {
  const { ctx, p } = await open(b), words = async minutes => { await p.evaluate(([k, all]) => { const x = JSON.parse(localStorage.getItem(k)); for (const one of x.matches[0].players) if (one[0] in all) one[1] = all[one[0]]; localStorage.setItem(k, JSON.stringify(x)); }, [LAST, minutes]); await p.reload(); await plan(p); return p.textContent('#even-words'); };
  await typed(p, 10); await p.click('#keep-match'); await on(p, NEXT); await p.click('#next-match'); await plan(p); assert(!/step by step/.test(await p.textContent('#even-words')), 'nobody is far behind');
  const full = Object.fromEntries(ALL.slice(0, 10).map(n => [n, 35])); same(await words({ ...full, Bea: 0, Cleo: 0 }), 'Less so far: Bea, Cleo. Bea and Cleo catch up step by step over the next matches.', 'two'); assert((await words({ ...full, Cleo: 31, Bea: 0 })).endsWith(' Bea catches up step by step over the next matches.'), await p.textContent('#even-words')); await p.uncheck('#even-on'); await ready(p); same(await p.textContent('#even-words'), 'Now this match is fair by itself.', 'the switch is off'); same(p.errors, [], 'errors'); await ctx.close();
}, 'browser');
test('in the browser: the match after the next begins from the old line-up again, and a player who is taken out is not the end of the sentence', async b => {
  const { ctx, p } = await second(b); await p.click('#next-match'); await p.fill('#names', nine.join('\n')); await plan(p); await p.click('#keep-match'); await on(p, THIRD); await p.click('#next-match'); await to(p, 'line-up'); const line = await p.isVisible('#start-box') ? await p.textContent('#start-words') : '', men = await starters(p); assert(men[0] === 'Ada' ? !line.includes(' GK') : / as GK/.test(line), `${men[0]} in goal, and the page says: ${line}`);
  await to(p, 'match'); await p.fill('#names', nine.slice(1).join('\n')); assert(/^Hana starts as GK this time\.$/.test((await said(p)).replace(/^.*?(?=Hana)/, '')), await said(p)); await to(p, 'line-up'); same([await p.textContent('#start-words'), await p.isVisible('#start-old')], ['Hana starts as GK this time.', false], 'without Ada'); same(await p.evaluate(() => [...document.querySelectorAll('[id]')].map(e => e.id).filter((id, i, all) => all.indexOf(id) !== i)), [], 'two things with one name'); same(p.errors, [], 'errors'); await ctx.close();
}, 'browser');
test('it fits: 320, a folded Duo, iPad and computer, long names, large text', async b => {
  for (const [size, font] of [[[320, 568], 100], [[320, 568], 150], [[540, 720], 100], [[820, 1106], 100], [[1280, 800], 100]]) { const { ctx, p } = await open(b, { size }), long = ALL.slice(0, 10).map(n => `${n} Featherstonehaugh-Smith`.slice(0, 30)); if (font > 100) await p.addStyleTag({ content: `html { font-size: ${font}% }` });
    await typed(p, long); await p.click('#keep-match'); await on(p, NEXT); await p.click('#next-match'); await p.fill('#names', long.slice(0, 9).join('\n')); if (font > 100) await p.addStyleTag({ content: `html { font-size: ${font}% }` });
    for (const step of ['line-up', 'plan']) { await to(p, step); if (step === 'plan') await ready(p); const r = await p.evaluate(() => ({ seen: (() => { const rgb = c => c.match(/[\d.]+/g).map(Number), light = c => { const [r, g, b] = rgb(c).map(v => (v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * b; }, b = document.querySelector('#start-old'); let box = b; while (box && (rgb(getComputedStyle(box).backgroundColor)[3] ?? 1) === 0) box = box.parentElement; const [x, y] = [light(getComputedStyle(b).color), light(box ? getComputedStyle(box).backgroundColor : 'rgb(10, 22, 40)')].sort((m, n) => n - m); return Math.round((x + 0.05) / (y + 0.05) * 10) / 10; })(), wide: document.documentElement.scrollWidth > innerWidth + 1, b: [...document.querySelectorAll('#start-box button')].filter(e => e.offsetParent).map(e => { const r = e.getBoundingClientRect(); return r.height >= 43.5 && r.left >= 0 && r.right <= innerWidth + 0.5; }) })); same([r.wide, r.b, r.seen >= 4.5], [false, [true], true], `${size} ${font} ${step}, contrast ${r.seen}`); } await ctx.close(); }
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
