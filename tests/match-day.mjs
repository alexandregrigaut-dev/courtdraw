// Match Day, /match-day/: the list of players, the line-up and the plan. First
// the rules without a page (teams.mjs, schedule.mjs), then the real page in Chromium and
// WebKit: tapping, dragging, undo, reload, small phones and large text.
// Who plays when is in tests/match-day-plan.mjs.
//
// Run: node tests/match-day.mjs [part of a test name]

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { SPORTS, GAMES, MOST, complete, fresh, isState, linesOf, parseNames, setFormation, setGame, setNote, setText, setTick, setTime, spotsOf, swap } from '../match-day/teams.mjs';
import { backToFair, longTime, minutes, schedule, secondKeeper, settle, shortTime, swapInBlock } from '../match-day/schedule.mjs';
import { files } from '../scripts/match-day-page.mjs';
import { FORMATIONS, getDefaultTokens } from '../src/sports-config.js';
import { tried } from './lib/why.mjs';

const require = createRequire(import.meta.url);
function loadPlaywright() {
  for (const id of ['playwright', 'playwright-core',
                    '/opt/node-tools/node_modules/playwright/index.js',
                    '/opt/node22/lib/node_modules/playwright/index.js']) {
    try { return require(id); } catch { /* try next */ }
  }
  throw new Error('Playwright not found. Install it:  npm i -g playwright');
}
const pw = loadPlaywright();
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const tests = [];
const test = (name, fn, only) => tests.push({ name, fn, only });
function assert(cond, msg) { if (!cond) throw new Error(msg || 'assertion failed'); }
const same = (got, want, what) => assert(JSON.stringify(got) === JSON.stringify(want), `${what}: ${JSON.stringify(got)}, not ${JSON.stringify(want)}`);

const MIME = { '.html':'text/html', '.js':'text/javascript', '.css':'text/css', '.json':'application/json', '.svg':'image/svg+xml', '.png':'image/png' };
const down = new Set();      // visitors without a connection
const srv = http.createServer((q, r) => {
  if (down.has(/who=(\w+)/.exec(q.headers.cookie || '')?.[1])) return q.socket.destroy();
  let p = decodeURIComponent(new URL(q.url, 'http://x').pathname); if (p.endsWith('/')) p += 'index.html';
  const f = path.join(ROOT, p);
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'text/plain' }); fs.createReadStream(f).pipe(r);
});
await new Promise(r => srv.listen(0, '127.0.0.1', r));
const BASE = `http://127.0.0.1:${srv.address().port}`;
const TWELVE = ['Max', 'Leo', 'Ava', 'Sam', 'Noah', 'Mia', 'Eli', 'Zoe', 'Finn', 'Ruby', 'Jack', 'Isla'];

// ── The list ─────────────────────────────────────────────────────────────────
test('a pasted list: lines, commas, numbers, empty lines', () => {
  for (const [text, want] of [
    ['Leo\nMia\n\n  \n Sam ', ['Leo', 'Mia', 'Sam']], ['Leo, Mia,Sam,\r\nZoe;Eli', ['Leo', 'Mia', 'Sam', 'Zoe', 'Eli']],
    ['7 Leo\n#10 Mia\n12. Sam\n4) Zoe\n5 - Eli\n8\tFinn', ['7 Leo', '10 Mia', '12 Sam', '4 Zoe', '5 Eli', '8 Finn']],
    ['7 Leo, 10 Mia, 4 Sam', ['7 Leo', '10 Mia', '4 Sam']], ['7,Leo\n10,Mia', ['7 Leo', '10 Mia']],
    ['4\n5\n#7', ['4', '5', '7']], ['4, 5, 7', ['4', '5', '7']], ['4 5 7 10', ['4', '5', '7', '10']],
    ['1. Leo\n2. Mia\n3. Sam', ['Leo', 'Mia', 'Sam']], ['- Leo\n• Mia\n* Sam', ['Leo', 'Mia', 'Sam']],
    ['Mary  Ann\nJean-Luc\nO\'Neil\nZoé\nÁrpád', ['Mary Ann', 'Jean-Luc', 'O\'Neil', 'Zoé', 'Árpád']], ['', []], [' ,, \n;', []],
    ['x'.repeat(80), ['x'.repeat(30)]], [Array(40).fill('Leo').join('\n'), Array(MOST).fill('Leo')],
  ]) same(parseNames(text), want, JSON.stringify(text));
});

test('who has a place keeps it while the list changes', () => {
  let s = setText(fresh(), TWELVE.join('\n'));
  same([s.court, s.bench], [TWELVE.slice(0, 9), TWELVE.slice(9)], 'in the order of the list');
  s = swap(s, { court: 1 }, { bench: 0 });
  same([s.court[1], s.bench[0]], ['Ruby', 'Leo'], 'swapped');
  const typed = setText(s, TWELVE.join('\n').replace('Ruby', 'Rubyn')); same(typed.court[1], 'Rubyn', 'a name that is corrected');
  const less = setText(s, TWELVE.filter(n => n !== 'Ruby').join('\n')); same([less.court[1], less.bench], ['Leo', ['Jack', 'Isla']], 'who is taken off the list is replaced from the bench');
  const more = setText(s, `${TWELVE.join('\n')}\nKim`); same([more.court, more.bench], [s.court, [...s.bench, 'Kim']], 'a new one goes to the bench');
  const twins = setText(fresh(), 'Leo\nLeo\nMia'); same(twins.court.slice(0, 3), ['Leo', 'Leo (2)', 'Mia'], 'two with one name');
});

test('other sports, sizes and formations keep everybody, and an empty spot means an empty bench', () => {
  let s = setText(fresh(), TWELVE.join('\n'));
  for (const game of ['5v5', '11v11', '7v7', '9v9', '11v11', '5v5']) {
    s = setGame(s, game); assert(isState(s), game);
    for (const f of Object.keys(GAMES[game].formations)) assert(isState(setFormation(s, f)), `${game} ${f}`);
  }
  const few = setText(setGame(fresh(), '7v7'), 'Leo\nMia'); assert(isState(few) && few.court.filter(Boolean).length === 2 && !few.bench.length, 'two players');
  const moved = swap(few, { court: 0 }, { court: 5 }); same([moved.court[0], moved.court[5]], [null, 'Leo'], 'to an empty spot');
  for (const bad of [null, {}, { ...s, game: 'x' }, { ...s, formation: '__proto__x' }, { ...s, bench: [] }, { ...s, minutes: 0 }, { ...s, changes: 5 }, { ...s, periods: 9 }, { ...s, court: [1, 2, 3, 4, 5] }]) assert(!isState(bad), `taken for ours: ${JSON.stringify(bad)}`);
});

test('time: only changes that divide well, and what the coach has set stays', () => {
  const time = s => [s.periods, s.minutes, s.changes]; let s = fresh();
  same(time(s), [2, 30, 2], '9v9'); same(time(setGame(s, '5v5')), [4, 8, 1], 'basketball'); for (const g of Object.keys(GAMES)) assert(isState(setGame(s, g)), `${g}: its usual time`);
  s = setTime(s, { minutes: 35 }); same(time(s), [2, 35, 1], '35 minutes do not divide by 3'); same(time(setGame(s, '11v11')), [2, 35, 1], 'another size');
  same([setTime(s, { minutes: 99 }).minutes, setTime(s, { minutes: 0 }).minutes, setTime(s, { periods: 9 }).periods], [60, 1, 4], 'limits');
  for (let p = 1; p <= 4; p++) for (let m = 1; m <= 60; m++) assert(isState(setTime(fresh(), { periods: p, minutes: m })), `${p} x ${m}`);
});

test('every formation has the right number of players, and 11v11 is the one of the board', () => {
  for (const [game, { sport, formations }] of Object.entries(GAMES)) for (const [name, spots] of Object.entries(formations)) {
    const size = { futsal: 5, handball: 7, netball: 7, lacrosse: 10, water_polo: 7, floorball: 6, volleyball: 6, ice_hockey: 6 }[game] ?? parseInt(game.replace(/^\D*/, ''), 10);
    same([spots.length, linesOf({ game, formation: name }).length], [size, size], `${game} ${name}`);
    if (SPORTS[sport].keeper) assert(spots[0][0] === 'GK' && spots.slice(1).every(p => p[0] !== 'GK'), `${game} ${name}: the goalkeeper`);
    if (/\d/.test(name)) same(name.split('-').reduce((a, x) => a + +x, 1), spots.length, name);
  }
  const board = Object.fromEntries(FORMATIONS.football_full.map(f => [f.id, f.tokens.filter(t => t.team === 'blue').map(t => [t.label, Math.round(t.pct[0] * 1000), Math.round(t.pct[1] * 600)])]));
  same(GAMES['11v11'].formations, board, '11v11');
  // The other sports: the players of the board, who stand where they stand there or near.
  const near = (spots, tokens, what) => { same(spots.map(x => x[0]), tokens.map(t => t.label), `${what}: the players`); spots.forEach(([pos, x, y], i) => assert(Math.hypot(x - tokens[i].pct[0] * 1000, y - tokens[i].pct[1] * 600) < 20, `${what}: ${pos}`)); }, ours = t => t.team === 'blue';
  for (const [game, id] of [['futsal', 'futsal'], ['hockey_11v11', 'field_hockey']]) for (const [name, spots] of Object.entries(GAMES[game].formations)) near(spots, FORMATIONS[id].find(f => f.id === name).tokens.filter(ours), `${game} ${name}`);
  for (const game of ['netball', 'lacrosse', 'water_polo', 'floorball', 'handball', 'ice_hockey']) same(GAMES[game].formations[''].map(x => x[0]).sort(), getDefaultTokens(game).filter(ours).map(t => t.label).sort(), game);
  same(GAMES['5v5'].formations[''], FORMATIONS.basketball_half.find(f => f.id === 'man').tokens.filter(t => t.team === 'blue').map(t => [t.label, Math.round(t.pct[0] * 1000), Math.round(t.pct[1] * 600)]), 'basketball');
});

test('a new formation: the same position, then the same line, then the nearest spot; the goalkeeper stays', () => {
  const s = setText(fresh(), TWELVE.join('\n')), who = x => Object.fromEntries(x.court.map((n, i) => [n, spotsOf(x)[i][0]]));
  const to = setFormation(s, '3-4-1'); same(who(to), { Max: 'GK', Leo: 'LB', Ava: 'CB', Sam: 'RB', Eli: 'LM', Noah: 'CM', Mia: 'CM', Finn: 'RM', Zoe: 'ST' }, '3-2-3 to 3-4-1');
  same(setFormation(to, '3-2-3').court, s.court, 'and back');
  for (const [game, { formations }] of Object.entries(GAMES)) for (const a of Object.keys(formations)) for (const b of Object.keys(formations)) {
    const front = SPORTS[GAMES[game].sport].front?.length ?? 0, one = setFormation(Array.from({ length: front }, (_, i) => `P${i}`).reduce((s, n) => ['prop', 'hooker'].reduce((x, role) => setTick(x, n, role, true), s), setGame(setText(fresh(), Array.from({ length: 14 }, (_, i) => `P${i}`).join('\n')), game)), a), two = setFormation(one, b), is = who(one), now = who(two), la = linesOf(one), lb = linesOf(two);
    same([...two.court].sort(), [...one.court].sort(), `${a} to ${b}: who plays`); same(two.bench, one.bench, `${a} to ${b}: the bench`); same(two.court[0], one.court[0], `${a} to ${b}: goal`);
    const count = (x, pos) => Object.values(x).filter(p => p === pos).length;
    for (const pos of new Set(Object.values(is))) { const kept = one.court.filter(n => is[n] === pos && now[n] === pos).length; assert(kept === Math.min(count(is, pos), count(now, pos)), `${a} to ${b}: only ${kept} stay ${pos}`); }
    // Nobody changes his line while somebody from another line has a place in it.
    for (const l of new Set(la)) { const off = one.court.filter((n, i) => la[i] === l && lb[two.court.indexOf(n)] !== l && now[n] !== is[n]), into = two.court.filter((n, i) => lb[i] === l && la[one.court.indexOf(n)] !== l && now[n] !== is[n]); assert(!(off.length && into.length), `${a} to ${b}: ${off} leave ${l}, ${into} come`); }
  }
  const seven = setGame(s, '7v7'); same([seven.court[0], seven.court.at(-1), [...seven.court, ...seven.bench].sort()], ['Max', 'Zoe', [...TWELVE].sort()], '7v7'); assert(seven.court.every(n => s.court.includes(n)), 'somebody came from the bench');
  const eleven = setGame(s, '11v11'); assert(s.court.every(n => eleven.court.includes(n)) && eleven.court.every(Boolean), '11v11'); same(who(eleven).Zoe, 'ST', 'the striker in 11v11');
  const few = setFormation(setText(fresh(), 'Max\nLeo'), '3-4-1'); same([few.court[0], few.court[1]], ['Max', 'Leo'], 'two players'); assert(isState(few), 'with empty spots');
});

const BASE_TEAM = () => setText(fresh(), TWELVE.join('\n')), total = (s, name) => schedule(s).players.find(p => p.name === name).total;
test('the plan in minutes: the usual team, the goalkeeper apart, one who changes, and late or early players', () => {
  let s = BASE_TEAM(), x = schedule(s); same(x.blocks.map(b => b.time.join(' ').trim()), ['Start', "10'", "20'", "30' half-time", "40'", "50'"], 'the times'); same(x.blocks[0].court, s.court, 'the start');
  same(x.players.filter(p => p.keeper).map(p => [p.name, p.goal]), [['Max', 60]], 'the goalkeeper'); same(x.players.filter(p => !p.keeper).map(p => p.total).sort(), [40, 40, 40, 40, 40, 40, 40, 50, 50, 50, 50], 'the others'); same(x.words, [], 'nothing to say');
  x.blocks.forEach((b, i) => { same([...b.court, ...b.bench].sort(), [...TWELVE].sort(), `block ${i}`); if (i) same(x.blocks[i - 1].court.filter(n => !b.out.includes(n)).concat(b.in.map(p => p.name)).sort(), [...b.court].sort(), `in and out at ${b.minute}`); });
  s = { ...s, keeperChanges: true }; same(secondKeeper(s), 'Ruby', 'the second goalkeeper is from the bench'); x = schedule({ ...s, second: 'Leo' }); same(x.blocks.map(b => b.court[0]), ['Max', 'Max', 'Max', 'Leo', 'Leo', 'Leo'], 'in goal'); assert(!x.players.some(p => p.keeper) && x.players[0].goal === 30 && x.players.every(p => [40, 50].includes(p.total)), 'goal minutes count');
  s = setNote(BASE_TEAM(), 'Isla', { from: 30 }); x = schedule(s); assert(x.blocks.slice(0, 3).every(b => !b.court.includes('Isla') && !b.bench.includes('Isla')) && [20, 30].includes(total(s, 'Isla')), 'late'); same(schedule(setTime(s, { minutes: 35 })).players.at(-1).from, 2, 'another time: from the next change on');
  s = setNote(BASE_TEAM(), 'Max', { to: 30 }); x = schedule(s); assert(x.blocks.every(b => b.court[0]) && x.blocks.slice(3).every(b => !b.court.includes('Max')), 'the goalkeeper leaves: somebody else is in goal');
  { const bb = setGame(BASE_TEAM(), '5v5'), clock = (periods, minutes_, changes) => schedule({ ...setTime(bb, { periods, minutes: minutes_ }), changes }).blocks.map(b => b.time.join(' ').trim());
    same(clock(4, 8, 1), ['Start', 'Q1 4:00 left', 'Q2 start', 'Q2 4:00 left', 'Q3 start', 'Q3 4:00 left', 'Q4 start', 'Q4 4:00 left'], 'quarters'); same(clock(2, 15, 1), ['Start', 'H1 7:30 left', 'H2 start', 'H2 7:30 left'], 'halves'); same(clock(3, 9, 2), ['Start', 'P1 6:00 left', 'P1 3:00 left', 'P2 start', 'P2 6:00 left', 'P2 3:00 left', 'P3 start', 'P3 6:00 left', 'P3 3:00 left'], 'three periods'); same([longTime(bb, 1), longTime(bb, 2), shortTime(bb, 1), shortTime(bb, 2), longTime(BASE_TEAM(), 1)], ['Q1, 4:00 left', 'Q2 start', 'Q1 4:00', 'Q2', "10'"], 'in a list, and beside a name'); } same([minutes(7.5), minutes(0.5), minutes(10), minutes(0)], ['7½', '½', '10', '0'], 'half minutes');
  same(schedule(setText(fresh(), 'Max\nLeo\nMia')).words, ['You are 6 players short: some spots stay empty.'], 'too few'); same(schedule(setNote(setText(fresh(), TWELVE.slice(0, 9).join('\n')), 'Leo', { from: 10 })).words, ['You are one player short: a spot stays empty.'], 'one is late'); schedule(fresh());
});

test('an edit: fairness in plain words, back again, and gone when the plan is made again', () => {
  const s = BASE_TEAM(), fair = schedule(s), on = (x, b, name) => ({ court: schedule(x).blocks[b].court.indexOf(name) }), off = (x, b, name) => ({ bench: schedule(x).blocks[b].bench.indexOf(name) });
  // Somebody with 50 minutes for somebody with 40, in a block where that is possible.
  const [b, rich, poor] = fair.blocks.flatMap((x, i) => (i ? x.bench.filter(n => total(s, n) === 50).flatMap(r => x.court.slice(1).filter(n => total(s, n) === 40).map(p => [i, r, p])) : []))[0];
  const e = swapInBlock(s, b, on(s, b, poor), off(s, b, rich)), x = schedule(e); assert(isState(e), 'not a state');
  same([total(e, rich), total(e, poor), x.blocks.map(y => y.edited).indexOf(true), x.words], [60, 30, b, [`${rich} now plays 30 minutes more than ${poor}.`]], 'after the edit');
  same(schedule(swapInBlock(e, b, on(e, b, rich), off(e, b, poor))).words, [], 'the same swap back'); same(swapInBlock(e, b, on(e, b, rich), off(e, b, poor)).edits, [], 'is no edit'); same(schedule(backToFair(e)).blocks, fair.blocks, 'back to the fair plan');
  const equal = fair.blocks[1].bench.find(n => total(s, n) === 40), high = fair.blocks[1].court.slice(1).find(n => total(s, n) === 50); if (equal && high) same(schedule(swapInBlock(s, 1, on(s, 1, high), off(s, 1, equal))).words, [], 'as fair as before');
  const renamed = settle(e, setText(e, e.text.replace(rich, 'Bo'))); same([renamed.edits.length, schedule(renamed).words, renamed.remade], [1, [`Bo now plays 30 minutes more than ${poor}.`], false], 'a name that is corrected');
  for (const [what, next] of [['formation', setFormation(e, '3-3-2')], ['players', setText(e, `${e.text}\nKim`)], ['time', setTime(e, { minutes: 35 })], ['line-up', swap(e, { court: 1 }, { court: 2 })], ['late', setNote(e, 'Leo', { from: 10 })]]) { const now = settle(e, next); same([now.edits, now.remade], [[], true], what); assert(isState(now), what); }
  const start = swapInBlock(e, 0, { court: 1 }, { bench: 0 }); same([start.court[1], start.bench[0] === 'Leo' || start.bench.includes('Leo'), start.remade], ['Ruby', true, true], 'the start is the line-up');
  const twice = setNote(s, 'Leo', { noDouble: true }), y = schedule(twice); for (let i = 1; i < 6; i++) if (!y.blocks[i].bench.includes('Leo') && (y.blocks[i - 1].bench.includes('Leo'))) { const z = swapInBlock(twice, i, on(twice, i, 'Leo'), { bench: 0 }); assert(schedule(z).words.includes('Leo now sits twice in a row.'), schedule(z).words.join()); }
  const old = { ...s }; for (const k of ['second', 'notes', 'edits', 'remade']) delete old[k]; assert(!isState(old) && isState(complete(old)), 'kept by the page before the plan');
  for (const bad of [{ notes: [{ name: 'Nobody', from: 0, to: null, noDouble: true }] }, { edits: [{ block: 0, court: s.court }] }, { edits: [{ block: 1, court: ['x'] }] }, { edits: [null] }, { second: 'Nobody' }]) assert(!isState({ ...s, ...bad }), `taken for ours: ${JSON.stringify(bad)}`);
});

// ── The file ─────────────────────────────────────────────────────────────────
test('the page is up to date, and search engines may find it', () => {
  for (const [file, text] of files(ROOT)) assert(read(file) === text, `${file} is old: run node scripts/match-day-page.mjs`);
  const page = read('match-day/index.html');
  assert(!/noindex/.test(page) && read('sitemap.xml').includes('<loc>https://courtdraw.app/match-day/</loc>'), 'hidden, or not in the sitemap'); assert(!/data-meta/.test(page.match(/<script src="\/src\/privacy-choice[^>]*>/)[0]), 'the pixel');
});

// ── The page ─────────────────────────────────────────────────────────────────
const NO = { courtdraw_privacy_choice: JSON.stringify({ v: 1, choice: 'no', at: new Date().toISOString() }) };
async function open(b, [width, height] = [390, 844], { storage = NO, before, who, init } = {}) {
  const phone = width < 900, ctx = await b.newContext({ viewport: { width, height }, hasTouch: phone, isMobile: phone, serviceWorkers: who ? 'allow' : 'block' });
  if (who) await ctx.addCookies([{ name: 'who', value: who, url: BASE }]);
  await ctx.addInitScript(s => { try { for (const k in s) if (localStorage.getItem(k) === null) localStorage.setItem(k, s[k]); } catch { /* blocked */ } }, storage);
  if (init) await ctx.addInitScript(init);
  const p = await ctx.newPage(); p.errors = []; p.asked = [];
  p.on('pageerror', e => p.errors.push(e.message)); p.on('request', r => p.asked.push(r.url() + (r.postData() || '')));
  if (!who) await ctx.route(u => u.origin !== BASE, r => r.abort());
  p.setDefaultTimeout(8000);
  if (before) await before(p);
  await p.goto(`${BASE}/match-day/`);
  return { ctx, p };
}
const court = p => p.$$eval('#men button', all => all.map(b => b.lastChild.textContent)), bench = p => p.$$eval('#bench button', all => all.map(b => b.lastChild.textContent));
const man = (p, name) => p.locator('#line-up [data-at]', { has: p.locator(`b:text-is("${name}")`) });
const say = p => p.textContent('#say');
async function lineUp(b, size, options) { const x = await open(b, size, options); await x.p.fill('#names', TWELVE.join('\n')); if (size?.[0] !== 1280) await x.p.click('#bar .main'); return x; }

test('twelve names and one tap: the line-up stands on the court', async b => {
  const { ctx, p } = await open(b);
  await p.fill('#names', TWELVE.join('\n')); same(await p.textContent('#count'), '12', 'the count'); await p.click('#bar .main');
  same([await court(p), await bench(p)], [TWELVE.slice(0, 9), TWELVE.slice(9)], 'the line-up'); assert(await p.isVisible('.court svg[data-sport="football"]') && !await p.isVisible('.court svg[data-sport="basketball"]'), 'the pitch');
  await p.click('.steps [data-go="match"]'); await p.check('[value="basketball"]'); await p.click('#bar .main');
  assert(await p.isVisible('.court svg[data-sport="basketball"]') && !await p.isVisible('#formation') && (await court(p)).length === 5 && (await bench(p)).length === 7, 'basketball');
  assert(!p.errors.length, p.errors.join()); await ctx.close();
}, 'browser');

test('tapping two swaps them: on the court, with the bench, by keyboard, and into an empty spot', async b => {
  const { ctx, p } = await lineUp(b);
  await man(p, 'Leo').tap(); same(await man(p, 'Leo').getAttribute('aria-pressed'), 'true', 'chosen'); assert(/^Leo: now tap/.test(await say(p)), await say(p));
  await man(p, 'Zoe').tap(); same((await court(p)).slice(1, 8), ['Zoe', 'Ava', 'Sam', 'Noah', 'Mia', 'Eli', 'Leo'], 'on the court'); same(await say(p), 'Leo and Zoe swapped.', 'what it says');
  await man(p, 'Jack').tap(); await man(p, 'Max').tap(); same([(await court(p))[0], await bench(p)], ['Jack', ['Ruby', 'Max', 'Isla']], 'with the bench');
  await man(p, 'Ruby').tap(); await man(p, 'Isla').tap(); same([await bench(p), await man(p, 'Isla').getAttribute('aria-pressed')], [['Ruby', 'Max', 'Isla'], 'true'], 'two on the bench: the second one is meant');
  await man(p, 'Isla').tap(); same(await p.locator('[data-at][aria-pressed="true"]').count(), 0, 'a second tap lets go');
  await man(p, 'Ava').focus(); await p.keyboard.press('Enter'); await man(p, 'Ruby').focus(); await p.keyboard.press('Space'); same([(await court(p))[2], (await bench(p))[0]], ['Ruby', 'Ava'], 'by keyboard');
  assert(await p.evaluate(() => document.activeElement.closest('#bench')), 'the keyboard has lost its place');
  await p.click('.steps [data-go="match"]'); await p.fill('#names', 'Leo\nMia'); await p.click('#bar .main');
  await man(p, 'Leo').tap(); await p.locator('#men .empty').last().tap(); same((await court(p)).at(-1), 'Leo', 'to an empty spot'); assert(!p.errors.length, p.errors.join());
  await ctx.close();
}, 'browser');

const middle = async l => { const r = await l.boundingBox(); return [r.x + r.width / 2, r.y + r.height / 2]; };
test('dragging does the same, on a computer', async b => {
  const { ctx, p } = await lineUp(b, [1280, 800]);
  const drag = async (from, to) => { await p.mouse.move(...from); await p.mouse.down(); await p.mouse.move((from[0] + to[0]) / 2, (from[1] + to[1]) / 2, { steps: 4 }); await p.mouse.move(...to, { steps: 4 }); await p.mouse.up(); };
  await drag(await middle(man(p, 'Leo')), await middle(man(p, 'Finn'))); same([(await court(p))[1], (await court(p))[8]], ['Finn', 'Leo'], 'on the court');
  await drag(await middle(man(p, 'Isla')), await middle(man(p, 'Mia'))); same([(await court(p))[5], (await bench(p))[2]], ['Isla', 'Mia'], 'from the bench');
  const was = await court(p); await drag(await middle(man(p, 'Leo')), [20, 300]); same(await court(p), was, 'let go beside the court');
  same(await p.locator('[aria-pressed="true"], .dragged, .over').count(), 0, 'something is still held'); assert(!p.errors.length, p.errors.join()); await ctx.close();
}, 'browser');

test('dragging with a finger: the page stays where it is, and moves along only at the edge', async (b, engine) => {
  if (engine !== 'chromium') {      // fingers can only be played in Chromium; what stops the page is the same rule
    const { ctx, p } = await lineUp(b, [320, 568]); same(await p.$$eval('#line-up [data-at]', all => [...new Set(all.map(x => getComputedStyle(x).touchAction))]), ['none'], 'touch-action'); return ctx.close();
  }
  const { ctx, p } = await lineUp(b, [320, 568]), cdp = await ctx.newCDPSession(p);
  const touch = (type, at) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: at ? [{ x: at[0], y: at[1] }] : [] });
  const from = await middle(man(p, 'Zoe')), to = await middle(man(p, 'Leo'));
  await touch('touchStart', from); for (let i = 1; i <= 8; i++) await touch('touchMove', [from[0] + (to[0] - from[0]) * i / 8, from[1] + (to[1] - from[1]) * i / 8]);
  same(await p.evaluate(() => scrollY), 0, 'the page has moved'); await touch('touchEnd'); await p.waitForFunction(() => document.querySelector('#men button:nth-child(2) b').textContent === 'Zoe');
  const start = await middle(man(p, 'Mia')); await touch('touchStart', start); await touch('touchMove', [start[0], start[1] + 40]); await touch('touchMove', [start[0], 510]);
  await p.waitForFunction(() => scrollY > 60 && document.querySelector('#bench').getBoundingClientRect().bottom < innerHeight - document.querySelector('#bar').offsetHeight);
  const there = await middle(man(p, 'Ruby')); await touch('touchMove', there); await touch('touchEnd');
  await p.waitForFunction(() => document.querySelector('#bench b').textContent === 'Mia'); assert(!p.errors.length, p.errors.join()); await ctx.close();
}, 'browser');

test('undo takes back everything, one step at a time, also after a reload', async b => {
  const { ctx, p } = await lineUp(b), first = await court(p), undo = () => p.click('#undo');
  await man(p, 'Leo').tap(); await man(p, 'Ruby').tap(); const swapped = await court(p);
  await p.selectOption('#formation', '3-3-2'); const moved = await court(p); await p.click('.steps [data-go="match"]');
  await p.check('[value="11v11"]'); await p.check('[value="basketball"]');
  await p.fill('#names', ''); same(await p.textContent('#count'), '0', 'the list is deleted');
  await p.reload(); same(await p.inputValue('#names'), '', 'after a reload');
  await undo(); same([await p.inputValue('#names'), await p.textContent('#count')], [TWELVE.join('\n'), '12'], 'the list is back'); same(await say(p), 'Undone: the list of players.', 'what it says');
  await undo(); assert(await p.isChecked('[value="11v11"]') && (await court(p)).length === 11, 'the sport');
  await undo(); assert(await p.isChecked('[value="9v9"]'), 'the number of players'); same([await p.inputValue('#formation'), await court(p)], ['3-3-2', moved], 'as before');
  await undo(); same([await p.inputValue('#formation'), await court(p)], ['3-2-3', swapped], 'the formation');
  await p.keyboard.press('Control+z'); same(await court(p), first, 'the swap');
  await undo(); same(await p.inputValue('#names'), '', 'the first list'); assert(await p.isDisabled('#undo'), 'there is nothing left'); await ctx.close();
}, 'browser');

test('time and goalkeeper: buttons, typing, what divides, undo and reload', async b => {
  const { ctx, p } = await open(b), can = () => p.$$eval('[name="changes"]', all => all.filter(r => r.parentNode.offsetWidth).map(r => r.value).join('')), now = async () => [await p.inputValue('#periods'), await p.inputValue('#minutes'), await p.locator('[name="changes"]:checked').inputValue(), await p.textContent('#every')];
  same([await now(), await can()], [['2', '30', '2', 'Players change every 10 minutes.'], '012345'], 'at first');
  await p.click('[aria-label="More minutes"]'); same([await now(), await can()], [['2', '35', '1', 'Players change every 17½ minutes.'], '014'], '35 minutes');
  await p.fill('#minutes', '12'); await p.keyboard.press('Tab'); await p.check('[name="changes"][value="3"]'); same(await now(), ['2', '12', '3', 'Players change every 3 minutes.'], 'typed');
  await p.fill('#minutes', 'x'); await p.keyboard.press('Tab'); same((await now())[1], '12', 'not a number');
  await p.check('[value="changes"]'); await p.click('[aria-label="More periods"]'); assert(!await p.isVisible('#keeper-box'), 'three periods have no half-time'); await p.click('[aria-label="More periods"]'); await p.focus('[aria-label="More periods"]'); await p.keyboard.press('Enter');
  same((await now())[0], '4', 'four at most'); assert(await p.isChecked('[value="changes"]'), 'the goalkeeper'); await p.reload(); same([await now(), await p.isChecked('[value="changes"]')], [['4', '12', '3', 'Players change every 3 minutes.'], true], 'after a reload');
  for (let i = 0; i < 6; i++) await p.click('#undo'); same([await now(), await p.isDisabled('#undo')], [['2', '30', '2', 'Players change every 10 minutes.'], true], 'undone'); assert(!p.errors.length, p.errors.join()); await ctx.close();
}, 'browser');

test('writing is one step, and deleting all at once is another', async b => {
  const { ctx, p } = await open(b); await p.click('#names'); await p.keyboard.type('Leo\nMia\nSam');
  await p.keyboard.press('Control+a'); await p.keyboard.press('Backspace'); same(await p.inputValue('#names'), '', 'deleted');
  await p.keyboard.press('Control+z'); same([await p.inputValue('#names'), await court(p).then(c => c.slice(0, 3))], ['Leo\nMia\nSam', ['Leo', 'Mia', 'Sam']], 'the list is back');
  await p.keyboard.press('Control+z'); same(await p.inputValue('#names'), '', 'before the writing'); await ctx.close();
}, 'browser');

test('everything is there after a reload; "Start again" asks first, and then leaves nothing', async b => {
  const { ctx, p } = await lineUp(b); await man(p, 'Leo').tap(); await man(p, 'Isla').tap(); await p.selectOption('#formation', '2-4-2'); const was = [await court(p), await bench(p)];
  await p.reload(); same([await court(p), await bench(p), await p.inputValue('#formation'), await p.inputValue('#names')], [...was, '2-4-2', TWELVE.join('\n')], 'after a reload'); assert(await p.isVisible('.court'), 'on the same step');
  await p.click('.steps [data-go="match"]'); await p.click('#again'); assert(await p.isVisible('#sure') && await p.textContent('#count') === '12', 'it does not ask'); await p.click('#no'); same(await p.textContent('#count'), '12', 'kept');
  await p.click('#again'); await p.click('#yes'); same([await p.inputValue('#names'), await p.textContent('#count'), await p.isDisabled('#undo')], ['', '0', true], 'empty');
  assert(!/Leo|Isla/.test(await p.evaluate(() => JSON.stringify({ ...localStorage }) + JSON.stringify({ ...sessionStorage }))), 'names are left on the device'); await p.reload(); same(await p.textContent('#count'), '0', 'after a reload');
  await p.evaluate(() => localStorage.setItem('courtdraw_match_day', '{"v":1,"state":{"game":"9v9"}}')); await p.reload(); same(await p.textContent('#count'), '0', 'something broken on the device'); assert(!p.errors.length, p.errors.join()); await ctx.close();
}, 'browser');

test('names are never sent, not in the address, and never run as code', async b => {
  const yes = { courtdraw_privacy_choice: JSON.stringify({ v: 1, choice: 'yes', at: new Date().toISOString() }) };
  const { ctx, p } = await open(b, undefined, { storage: yes }); await p.fill('#names', 'Zebulon\n<img src=x onerror=window.bad=1>\nQuentin'); await p.click('#bar .main'); await man(p, 'Zebulon').tap(); await man(p, 'Quentin').tap(); await p.waitForTimeout(300);
  assert(p.asked.some(u => u.includes('googletagmanager')) && !p.asked.some(u => /facebook/.test(u)), 'Analytics after "Accept", and no pixel'); assert(!/zebulon|quentin/i.test(p.asked.join() + p.url() + await p.evaluate(() => JSON.stringify([...window.dataLayer].map(a => [...a])) + document.title)), 'a name has left the page');
  assert(!await p.evaluate(() => window.bad) && !await p.locator('#line-up img').count(), 'a name became code'); await ctx.close();
}, 'browser');

async function plan(b, size, options) { const x = await lineUp(b, size, options); if (size?.[0] !== 1280) await x.p.click('#bar [data-go="plan"]'); await x.p.waitForSelector('#changes .row'); return x; }
const row = (p, i) => p.locator(`#changes > li:nth-child(${i + 1}) > .row`), player = (p, name) => p.locator(`#minutes-of .row[data-player="${name}"]`);
const inBlock = (p, name) => p.locator('#block-panel [data-at]', { has: p.locator(`b:text-is("${name}")`) }), told = p => p.$$eval('#words p', all => all.map(x => x.textContent)), rowsNow = p => p.$$eval('#changes .row', all => all.map(x => x.textContent));
test('the plan: one row for each change, a tap opens the court, an edit is marked, and all edits go back', async b => {
  const { ctx, p } = await plan(b); const fair = await rowsNow(p); same(fair.length, 6, 'the rows'); assert(/^10'IN.+OUT.+/.test(fair[1]) && /^30' half-time/.test(fair[3]), fair.join(' | '));
  assert(await p.evaluate(() => getComputedStyle(document.querySelector('#plan')).backgroundColor) === 'rgb(255, 255, 255)' && parseFloat(await p.$eval('.time-of', e => getComputedStyle(e.closest('ol').children[1].querySelector('.time-of')).fontSize)) >= 26, 'white, with the time in large type');
  assert(!await p.isVisible('#block-panel') && !await p.isVisible('#comes') && await p.locator('#minutes-of .keeper').count() === 1 && /^Max60 in goal/.test(await p.textContent('#minutes-of li:last-child')), 'the goalkeeper is apart');
  await row(p, 1).tap(); assert(await p.isVisible('#plan-men') && await row(p, 1).getAttribute('aria-expanded') === 'true', 'the court'); const out = await p.$$eval('#plan-bench b', all => all.map(x => x.textContent)); same(out.length, 3, 'the bench');
  // Until it is less fair than it was.
  const field = (await p.$$eval('#plan-men b', all => all.map(x => x.textContent))).slice(1), mins = n => player(p, n).locator('.min').textContent().then(Number); let rich, poor;
  for (const n of out) if (await mins(n) === 50) rich = n; for (const n of field) if (await mins(n) === 40) poor = n;
  if (!rich) { rich = out[0]; for (const n of field) if (await mins(n) === 40) poor = n; }
  await inBlock(p, poor).tap(); await inBlock(p, rich).tap(); same([await mins(poor), await p.locator('.edited').count()], [30, 1], 'the minutes, and the mark'); const words = await told(p); assert(words.length === 1 && new RegExp(`now plays \\d+ minutes more than ${poor}\\.`).test(words[0]) && (await say(p)).includes(words[0]), `${words} / ${await say(p)}`);
  await p.reload(); await p.waitForSelector('#changes .row'); same([await told(p), await p.locator('.edited').count()], [words, 1], 'after a reload'); await p.click('#back-to-fair'); same([await rowsNow(p), await p.isVisible('#back-to-fair')], [fair, false], 'back to the fair plan');
  await p.click('#undo'); same(await told(p), words, 'undo brings the edit back'); await row(p, 2).focus(); await p.keyboard.press('Enter'); assert(await row(p, 2).getAttribute('aria-expanded') === 'true' && await p.evaluate(() => document.activeElement.dataset.block === '2'), 'by keyboard'); assert(!p.errors.length, p.errors.join()); await ctx.close();
}, 'browser');

test('the line-up, the players or the time change after an edit: the page says that the plan is new, and undo brings the old one back', async b => {
  const { ctx, p } = await plan(b); await row(p, 1).tap(); await p.locator('#plan-men button').nth(3).tap(); await p.locator('#plan-bench button').first().tap(); const edited = await rowsNow(p); assert(edited.some(x => x.includes('Changed by you')), 'no edit');
  const steps = { 'line-up': async () => { await p.click('.steps [data-go="line-up"]'); await man(p, 'Leo').tap(); await man(p, 'Zoe').tap(); }, players: async () => { await p.click('.steps [data-go="match"]'); await p.fill('#names', `${TWELVE.join('\n')}\nKim`); }, time: async () => { await p.click('.steps [data-go="match"]'); await p.click('[aria-label="More minutes"]'); }, 'a late player': async () => { await player(p, 'Isla').tap(); await p.selectOption('#comes', { index: 2 }); } };
  for (const [what, make] of Object.entries(steps)) {
    await make(); assert(/The plan was made again, without your changes/.test(await say(p)), `${what}: ${await say(p)}`); if (what !== 'a late player') await p.click('.steps [data-go="plan"]');
    await p.waitForFunction(() => !document.querySelector('.edited') && document.querySelector('#making').hidden); assert(await p.isVisible('#remade') && !await p.isVisible('#back-to-fair'), what); await p.click('#undo'); await p.waitForFunction(() => document.querySelector('.edited')); same([await rowsNow(p), await p.isVisible('#remade')], [edited, false], `${what}, undone`);
  }
  await row(p, 0).tap(); await inBlock(p, 'Leo').tap(); await inBlock(p, 'Ruby').tap(); await p.waitForFunction(() => /Ruby/.test(document.querySelector('#changes .row').textContent)); await p.click('.steps [data-go="line-up"]'); same((await court(p))[1], 'Ruby', 'the start is the line-up'); assert(!p.errors.length, p.errors.join()); await ctx.close();
}, 'browser');

test('late, early and not twice are behind a tap on the player; the second goalkeeper; nobody on the bench', async b => {
  const { ctx, p } = await plan(b); assert(!await p.isVisible('#late'), 'the sentence comes too early'); await player(p, 'Isla').tap(); await p.selectOption('#comes', { label: "30'" }); await p.check('#no-double'); await p.waitForFunction(() => document.querySelector('#making').hidden);
  assert(/from 30', not twice in a row/.test(await player(p, 'Isla').textContent()) && await p.isVisible('#late') && [20, 30].includes(+await player(p, 'Isla').locator('.min').textContent()), await player(p, 'Isla').textContent()); same(await p.$$eval('#leaves option', all => all.map(o => o.textContent)), ["40'", "50'", 'At the end'], 'when to leave');
  await p.click('.steps [data-go="match"]'); await p.check('[name="keeper"][value="changes"]'); await p.selectOption('#second', 'Leo'); await p.click('.steps [data-go="plan"]'); await p.waitForFunction(() => /30 in goal/.test(document.querySelector('[data-player="Leo"]').textContent)); same(await p.locator('.keeper').count(), 0, 'nobody is apart');
  await p.click('.steps [data-go="match"]'); await p.check('[name="keeper"][value="stays"]'); await p.fill('#names', TWELVE.slice(0, 9).join('\n')); await p.click('.steps [data-go="plan"]'); await p.waitForFunction(() => document.querySelectorAll('#changes .row').length === 1); assert(await p.isVisible('#nothing-changes'), 'nobody changes'); await p.click('.steps [data-go="match"]'); await p.fill('#names', ''); await p.click('.steps [data-go="plan"]'); assert(await p.isVisible('#no-players') && !await p.isVisible('#changes'), 'without players'); assert(!p.errors.length, p.errors.join()); await ctx.close();
}, 'browser');

test('on a computer the plan follows the line-up', async b => {
  const { ctx, p } = await plan(b, [1280, 800]); const was = await rowsNow(p); await man(p, 'Leo').click(); await man(p, 'Jack').click(); await p.waitForFunction(() => /Jack/.test(document.querySelector('#changes .row').textContent)); assert((await rowsNow(p))[0] !== was[0], 'the start');
  await row(p, 2).click(); await man(p, 'Zoe').click(); await p.locator('#plan-men button').nth(2).click(); same(await p.locator('[aria-pressed="true"]').count(), 1, 'a player of the line-up and one of the plan are not swapped'); assert(!p.errors.length, p.errors.join()); await ctx.close();
}, 'browser');

const LONG = ['Bartholomew', '10 Maximiliana', ...TWELVE.slice(2), 'Christopher', 'Anastasia', 'Leo', 'Leo'];
test('small phones and large text: nothing too wide, nothing on top of each other, everything large enough for a finger', async b => {
  for (const [size, text] of [[[320, 568], 16], [[320, 568], 24], [[320, 568], 32], [[390, 844], 16], [[390, 844], 32], [[844, 390], 16], [[1280, 800], 16]]) {
    const { ctx, p } = await open(b, size, { storage: size[0] === 320 && text === 16 ? {} : NO }); await p.addStyleTag({ content: `html{font-size:${text}px}` }); await p.fill('#names', LONG.join('\n'));
    const look = where => p.evaluate(where => {
      const box = e => e.getBoundingClientRect(), seen = [...document.querySelectorAll('body button, body select, body textarea, .choice label, header a, footer a')].filter(e => box(e).width && !e.closest('#pc-bar'));
      const cut = seen.filter(e => !e.closest('.men, .bench') && (e.scrollWidth > e.clientWidth + 1 || box(e).left < 0 || box(e).right > innerWidth)).map(e => e.textContent.slice(0, 20));
      const small = seen.filter(e => box(e).height < 44 || box(e).width < 44).map(e => `${e.textContent.slice(0, 20)} ${Math.round(box(e).width)}x${Math.round(box(e).height)}`);
      const men = [...document.querySelectorAll('.men button')].filter(e => box(e).width).map(e => ({ is: e.textContent, ...Object.fromEntries(['left', 'right', 'top', 'bottom'].map(k => [k, Math[k === 'left' || k === 'top' ? 'min' : 'max'](box(e.firstChild)[k], box(e.lastChild)[k])])) }));
      const over = []; men.forEach((x, i) => men.slice(i + 1).forEach(y => { if (Math.min(x.right, y.right) - Math.max(x.left, y.left) > 1 && Math.min(x.bottom, y.bottom) - Math.max(x.top, y.top) > 1) over.push(`${x.is} and ${y.is}`); }));
      for (const e of document.querySelectorAll('.line > span, .name')) if (box(e).width && box(e).width < 78 && box(e).height > 1.6 * parseFloat(getComputedStyle(e).lineHeight)) cut.push(`${e.textContent} in ${Math.round(box(e).width)} px`);
      return { where, wide: document.documentElement.scrollWidth - innerWidth, cut, small, over, out: men.filter(m => m.left < 0 || m.right > innerWidth).map(m => m.is) };
    }, where);
    const good = r => same([Math.max(0, r.wide), r.cut, r.small, r.over, r.out], [0, [], [], [], []], `${size} text ${text}, ${r.where}: too wide, cut off, too small, on top of each other, outside`);
    good(await look('match')); if (size[0] < 900) await p.click('#bar .main');
    for (const [game, { formations }] of Object.entries(GAMES)) {
      if (size[0] < 900) await p.click('.steps [data-go="match"]');
      const { sport, size: many } = GAMES[game]; if (await p.locator(`[name="sport"][value="${sport}"]`).count()) await p.check(`[name="sport"][value="${sport}"]`); else { await p.click('#more-sports'); good(await look(`${game}, the other sports`)); await p.click(`#all-sports [data-sport="${sport}"]`); } if (many) await p.check(`[value="${game}"]`);
      if (size[0] < 900) await p.click('.steps [data-go="line-up"]');
      for (const f of Object.keys(formations)) { if (Object.keys(formations).length > 1) await p.selectOption('#formation', f); good(await look(`${game} ${f}`)); }
    }
    // The ticks of rugby, which is the last sport; by lines; then the plan of one that has a bench.
    if (size[0] < 900) await p.click('.steps [data-go="match"]'); await p.locator('#trained input').first().check(); good(await look('the ticks')); await p.check('[name="sport"][value="ice_hockey"]'); await p.check('[name="equal"][value="equal"]'); good(await look('by lines')); if (size[0] < 900) await p.click('.steps [data-go="plan"]'); await p.waitForFunction(() => document.querySelector('#making').hidden); await row(p, 1).click(); good(await look('plan by lines')); await row(p, 1).click();
    if (size[0] < 900) await p.click('.steps [data-go="match"]'); await p.click('#more-sports'); await p.click('#all-sports [data-sport="volleyball"]'); await p.check('[value="volleyball_4v4"]');
    if (size[0] < 900) await p.click('.steps [data-go="plan"]'); await p.waitForFunction(() => document.querySelector('#making').hidden); await row(p, 1).click(); await p.locator('#plan-men button').nth(2).click(); await p.locator('#plan-bench button').first().click(); const bar = await p.$eval('#bar', e => Math.round(e.offsetHeight / innerHeight * 100)); assert(bar <= 60, `${size} text ${text}: the bar with its message covers ${bar}% of the screen`); await p.locator('#minutes-of .row').nth(1).click(); await p.selectOption('#comes', { index: 1 }); await p.waitForFunction(() => document.querySelector('#making').hidden); good(await look('plan'));
    assert(!p.errors.length, p.errors.join()); await ctx.close();
  }
}, 'browser');

test('by keyboard: the bar at the bottom never hides what has the focus', async b => {
  const { ctx, p } = await open(b, [320, 568]); await p.focus('#names'); const seen = [];
  for (let i = 0; i < 9; i++) {
    await p.keyboard.press('Tab');
    const look = () => p.evaluate(() => { const e = document.activeElement; return [e.id || e.name || e.getAttribute('aria-label'), e.getBoundingClientRect().bottom, e.closest('#bar') ? 1e9 : document.querySelector('#bar').getBoundingClientRect().top]; });
    // WebKit scrolls to what has the focus a moment after the key, not with it.
    let [id, bottom, bar] = await look(); for (const end = Date.now() + 2000; bottom > bar + 1 && Date.now() < end; [id, bottom, bar] = await look()) await p.waitForTimeout(20);
    seen.push(id); assert(bottom <= bar + 1, `${id} is behind the bar: ${bottom}, ${bar}`);
  }
  for (const id of ['periods', 'More minutes', 'changes', 'keeper', 'again']) assert(seen.includes(id), `Tab does not reach ${id}: ${seen}`); await ctx.close();
}, 'browser');

test('a browser that blocks storage: it works, and says that nothing is kept', async b => {
  const { ctx, p } = await open(b, undefined, { init: () => { Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('no', 'SecurityError'); } }); } });
  assert(await p.isVisible('#not-kept'), 'it says nothing'); await p.fill('#names', 'Leo\nMia'); await p.click('#bar .main'); same((await court(p)).slice(0, 2), ['Leo', 'Mia'], 'the line-up'); await p.click('#undo'); same(await court(p).then(c => c[0]), '', 'undo'); assert(!p.errors.length, p.errors.join()); await ctx.close();
}, 'browser');

// For a condition with await in it: waitForFunction takes the promise for a yes.
async function until(p, condition) { for (const end = Date.now() + 15000; !await p.evaluate(condition);) { assert(Date.now() < end, `never came: ${condition}`); await p.waitForTimeout(50); } }

test('without a connection, from the second visit on', async (b, engine) => {
  const { ctx, p } = await open(b, undefined, { who: engine }); await p.evaluate(() => navigator.serviceWorker.ready); await p.fill('#names', 'Leo\nMia'); await p.waitForFunction(() => navigator.serviceWorker.controller); await p.reload();
  await until(p, async () => !!await caches.match('/match-day/')); down.add(engine);
  try { await p.reload(); await p.click('#bar .main'); same((await court(p)).slice(0, 2), ['Leo', 'Mia'], 'offline'); } finally { down.delete(engine); } await ctx.close();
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
