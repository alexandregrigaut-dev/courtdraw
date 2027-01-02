// Match Day: volleyball, which is planned in sets and not in minutes. First the
// rules without a page, then the real page in Chromium and WebKit.
//
// Run: node tests/match-day-volleyball.mjs [part of a test name]

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import * as T from '../match-day/teams.mjs';
import { packTeam, unpackTeam } from '../match-day/carry.mjs';
import { blocksOf, longTime, schedule, shortTime, sureOf, swapInBlock } from '../match-day/schedule.mjs';
import { asSvg, drawSheet, pack, readSheet, relabel, sheetOf, unpack, withoutNames } from '../match-day/sheet.mjs';
import { tried } from './lib/why.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const tests = [];
const test = (name, fn, only) => tests.push({ name, fn, only });
function assert(cond, msg) { if (!cond) throw new Error(msg || 'assertion failed'); }
const same = (got, want, what) => assert(JSON.stringify(got) === JSON.stringify(want), `${what}: ${JSON.stringify(got)}, not ${JSON.stringify(want)}`);

const ALL = ['Max', 'Leo', 'Ava', 'Sam', 'Noah', 'Mia', 'Eli', 'Zoe', 'Finn', 'Ruby', 'Jack', 'Isla', 'Theo', 'Lily', 'Oscar', 'Emma', 'Hugo', 'Ella', 'Alexander', 'Charlotte', 'Benjamin', 'Tom', 'Kim', 'Bo'];
const measure = (text, size, bold) => [...text].length * size * (bold ? 0.6 : 0.55);      // a little wider than Helvetica
const court = () => { const [, box, inside] = read('match-day/index.html').match(/<svg data-sport="volleyball" viewBox="([^"]+)"[^>]*>(.*?)<\/svg>/); return { box: box.split(' ').map(Number), inside }; };
const team = (count, { sets = 3, pairs = 0, all = false, game = 'volleyball', liberos = [] } = {}) => {
  let s = T.setTime(T.setText(T.setGame(T.fresh(), game), ALL.slice(0, count).join('\n')), { periods: sets, changes: pairs });
  s = T.setAllSets(s, all); return liberos.length ? T.setLiberos(s, liberos) : s;
};
const EVERY = [3, 5].flatMap(sets => [0, 1].flatMap(pairs => [false, true].map(all => ({ sets, pairs, all }))));
const playedIn = (blocks, name) => blocks.filter(b => b.court.includes(name)).length;

test('P1 to P6 stand where the board has them, in the order in which they serve; 4v4 as a diamond or a square', () => {
  const board = createRequire(import.meta.url)('../src/sports-config.js').getDefaultTokens('volleyball').filter(t => t.team === 'blue');
  const spots = T.spotsOf(team(6)); same(spots.map(x => x[0]), ['P1', 'P2', 'P3', 'P4', 'P5', 'P6'], 'the order');
  for (const [label, x, y] of spots) same(board.find(t => t.label === label).pct.map((n, i) => Math.round(n * (i ? 600 : 1000))), [x, y], label);
  // From above, with the net at the top: P1 at the back on the right, and the others against the clock.
  const at = Object.fromEntries(spots.map(x => [x[0], T.onPage('volleyball', x)])); assert(at.P1.left > 70 && at.P1.top > 60 && at.P2.left > 70 && at.P2.top < 40 && at.P4.left < 30 && at.P4.top < 40 && at.P5.left < 30 && at.P5.top > 60, JSON.stringify(at));
  same(Object.keys(T.GAMES.volleyball_4v4.formations), ['Diamond', 'Square'], '4v4'); for (const f of ['Diamond', 'Square']) same(T.spotsOf({ game: 'volleyball_4v4', formation: f }).map(x => x[0]), ['P1', 'P2', 'P3', 'P4'], f);
  const six = team(10), four = T.setGame(six, 'volleyball_4v4'); same([four.court, T.isState(four), T.setGame(four, 'volleyball').court.slice(0, 4)], [ALL.slice(0, 4), true, ALL.slice(0, 4)], 'from 6 to 4 and back');
});

test('only sets that are certain are shared: two in best of 3, three in best of 5, all when all are played', () => {
  for (const o of EVERY) { const s = team(9, o); same([sureOf(s) / (o.pairs + 1), blocksOf(s) / (o.pairs + 1)], [o.all ? o.sets : (o.sets + 1) / 2, o.sets], JSON.stringify(o)); }
  for (const game of ['volleyball', 'volleyball_4v4']) for (const o of EVERY) for (let n = 4; n <= 16; n++) {
    const s = team(n, { ...o, game }), what = `${game} ${n} ${JSON.stringify(o)}`, { blocks, players } = schedule(s), sure = blocks.slice(0, sureOf(s)), done = players.map(p => playedIn(sure, p.name));
    assert(T.isState(s), what); same(blocks.length, blocksOf(s), what); assert(Math.max(...done) - Math.min(...done) <= 1, `${what}: ${done}`); same(players.map(p => p.total * (o.pairs + 1)), done, `${what}: the numbers`);
    // Of a set that may not be played nobody gets a second one before all have had theirs.
    const whole = players.map(p => playedIn(blocks, p.name)); assert(Math.max(...whole) - Math.min(...whole) <= 1, `${what}, with all sets: ${whole}`);
  }
});

test('in the middle of a set nobody changes the place, and who comes in takes that of the one who goes out', () => {
  const holds = (s, what) => { const { blocks } = schedule(s); blocks.forEach((x, b) => { if (b % 2) { const before = blocks[b - 1].court; before.forEach((p, i) => { if (x.court.includes(p)) same(x.court.indexOf(p), i, `${what}, block ${b}: ${p}`); }); same(x.pairs.map(q => [q.name, q.out]), x.court.flatMap((p, i) => (p === before[i] ? [] : [[p, before[i]]])), `${what}: the pairs`); same(x.moves, [], what); } }); };
  for (let n = 6; n <= 16; n++) for (const sets of [3, 5]) holds(team(n, { sets, pairs: 1 }), `${n}, ${sets}`);
  // Also after the coach has changed one half.
  let s = team(9, { pairs: 1 }), before = schedule(s); s = swapInBlock(s, 1, { court: 0 }, { bench: 0 }); holds(s, 'an edit in the middle'); assert(T.isState(s) && s.edits.length === 1 && JSON.stringify(schedule(s).blocks[1].court) !== JSON.stringify(before.blocks[1].court), 'nothing happened');
  s = swapInBlock(s, 2, { court: 0 }, { court: 3 }); holds(s, 'two places at the start of a set'); same(s.edits.length, 2, 'both');
  same(swapInBlock(s, 1, { court: 0 }, { court: 3 }), s, 'two on the court cannot change places within a set');
});

test('the libero: up to two, neither on the court nor on the bench, outside the fair share', () => {
  const s = team(10, { liberos: ['Max', 'Eli'] }), { blocks, players } = schedule(s); same([s.court, s.bench, T.isState(s)], [['Zoe', 'Leo', 'Ava', 'Sam', 'Noah', 'Mia'], ['Finn', 'Ruby'], true], 'the line-up');
  assert(blocks.every(b => !b.court.includes('Max') && !b.bench.includes('Max') && !b.court.includes('Eli')), 'a libero in the plan'); same(players.filter(p => p.libero).map(p => [p.name, p.total, p.target]), [['Max', 0, null], ['Eli', 0, null]], 'the numbers');
  same([T.setLiberos(s, []).liberos, T.setLiberos(s, []).bench], [undefined, ['Finn', 'Ruby', 'Max', 'Eli']], 'none again'); same(T.setLiberos(s, ['Eli']).liberos, ['Eli'], 'one');
  same(T.liberosOf(T.setText(s, ALL.slice(0, 10).join('\n').replace('Max', 'Maxi'))), ['Maxi', 'Eli'], 'a name corrected'); same(T.liberosOf(T.setText(s, ALL.slice(1, 10).join('\n'))), ['Eli'], 'a name deleted');
  for (const game of ['volleyball_4v4', '9v9', 'netball']) { const x = T.setGame(s, game); same([T.liberosOf(x), T.isState(x), [...x.court.filter(Boolean), ...x.bench].length], [[], true, 10], game); }
  for (const bad of [{ ...s, liberos: ['Max', 'Nobody'] }, { ...s, liberos: [] }, { ...s, liberos: ['Max', 'Max'] }, { ...s, liberos: 'Max' }, { ...T.setGame(s, '9v9'), liberos: ['Max'] }, { ...s, allSets: false }, { ...T.setGame(s, '9v9'), allSets: true }, { ...s, minutes: 25 }, { ...s, periods: 4 }, { ...s, changes: 2 }]) assert(!T.isState(bad), JSON.stringify(bad).slice(0, 200));
});

test('from volleyball to another sport and back: the usual time of each, and nobody comes "at 13 points" in football', () => {
  let s = T.setNote(T.setNote(team(12, { sets: 5, pairs: 1, all: true }), 'Leo', { from: 1.5 }), 'Ava', { noDouble: true }); assert(T.isState(s), 'the start');
  const f = T.setGame(s, '9v9'); same([f.periods, f.minutes, f.changes, f.allSets, f.notes], [2, 30, 2, undefined, [{ name: 'Ava', from: 0, to: null, noDouble: true }]], 'football'); assert(T.isState(f), 'football');
  s = T.setGame(T.setNote(f, 'Leo', { from: 20 }), 'volleyball'); same([s.periods, s.minutes, s.changes, s.notes.length, T.isState(s)], [3, 1, 0, 1, true], 'volleyball');
  same(T.setGame(T.setTime(s, { periods: 5 }), 'volleyball_4v4').periods, 5, '4v4 keeps the sets');
});

test('late, early and not twice, in sets', () => {
  const s = T.setNote(T.setNote(team(8, { sets: 5 }), 'Leo', { from: 1 }), 'Zoe', { to: 2 }), { blocks, players } = schedule(s); assert(!blocks[0].court.includes('Leo') && blocks.slice(2).every(b => !b.court.includes('Zoe') && !b.bench.includes('Zoe')), 'there when not there');
  same(readSheet(sheetOf(s)).players.filter(p => p.notes.length).map(p => [p.name, p.notes]), [['Leo', ['from set 2']], ['Zoe', ['until set 3']]], 'on the sheet'); assert(players.every(p => p.total >= 1), 'somebody never plays');
  for (const sets of [3, 5]) { const x = T.setNote(team(11, { sets }), 'Jack', { noDouble: true }), b = schedule(x).blocks; assert(b.every((c, i) => !i || c.court.includes('Jack') || b[i - 1].court.includes('Jack')), `${sets} sets: twice`); }
  same([0, 1, 2, 5].map(b => [longTime(team(9, { pairs: 1 }), b), shortTime(team(9, { pairs: 1 }), b)]), [['Set 1', 'set 1'], ['Set 1, at 13 points', 'set 1 at 13 points'], ['Set 2', 'set 2'], ['Set 3, at 8 points', 'set 3 at 8 points']], 'the words');
});

test('the words of the plan speak of sets, not of minutes', () => {
  let s = team(9); const b = schedule(s).blocks[1]; s = swapInBlock(s, 1, { court: b.court.indexOf(b.court.find(n => schedule(s).players.find(p => p.name === n).total === 1)) }, { bench: 0 });
  const { words } = schedule(s); assert(words.length && words.every(w => !/minute/.test(w)) && words.some(w => /\bsets?\b/.test(w)), JSON.stringify(words));
  same(schedule(team(5)).words, ['You are one player short: a spot stays empty.'], 'one short');
});

test('the link and the way to the app carry sets, pairs, libero and "all sets"; a cut link opens nothing', () => {
  for (const game of ['volleyball', 'volleyball_4v4']) for (const o of EVERY) for (const liberos of game === 'volleyball' ? [[], ['Eli'], ['Max', 'Zoe']] : [[]]) {
    const s = T.setNote(team(12, { ...o, game, liberos }), 'Ruby', { from: 1 }), x = sheetOf(s), link = pack(x), what = `${game} ${JSON.stringify(o)} ${liberos}`; same([pack(unpack(link)), readSheet(unpack(link))], [link, readSheet(x)], what); assert('MNOP'.includes(link[0]), `${what}: ${link[0]}`);
    const hidden = relabel(x, withoutNames(x.names)); same(readSheet(unpack(pack(hidden))), readSheet(hidden), `${what}, initials`); assert(!/Max|Zoe|Eli/.test(JSON.stringify(hidden)), 'a name');
    const there = unpackTeam(packTeam(s)); same([packTeam(there), T.liberosOf(there), !!there.allSets, schedule(there)], [packTeam(s), liberos, o.all, schedule(s)], `${what}: to the app`); for (const cut of [link.slice(0, -1), link.slice(0, 20), link.slice(1)]) same(unpack(cut), null, 'cut');
  }
});

test('the sheet: who starts each set and who is on the bench, who serves first, and one page', () => {
  const words = pages => pages.join('').replace(/<\/text>/g, '\n').replace(/<[^>]*>/g, ''), draw = s => drawSheet(sheetOf(s), court(), measure);
  for (const sets of [3, 5]) for (const pairs of [0, 1]) for (let n = 6; n <= 14; n++) if (sets === 3 || !pairs || n <= 8) same(draw(team(n, { sets, pairs })).length, 1, `${n} players, ${sets} sets, pairs ${pairs}`);
  const s = team(10, { liberos: ['Max'], sets: 5, pairs: 1 }), text = words(draw(s)), x = readSheet(sheetOf(s)); same(x.title, 'Volleyball, best of 5 sets', 'the title'); same(readSheet(sheetOf(team(9, { all: true, game: 'volleyball_4v4' }))).title, 'Volleyball 4v4, Diamond, 3 sets', 'the title of 4v4');
  for (const w of ['Set 1', 'Set 5', 'if played', 'at 13', 'at 8', 'BENCH', 'We serve first: P1 serves.', 'They serve first: P2 serves.', 'Libero', '3 of 5']) assert(text.includes(w), `"${w}" is not there:\n${text}`); assert(!/minute/i.test(text), 'minutes');
  assert(x.blocks.filter((_, b) => b % 2 === 0).every(b => b.six.length === 6 && b.bench.length === 3), 'six and the bench'); assert(!words(draw(team(9, { all: true }))).includes('if played'), 'all sets are played');
  for (const size of [...asSvg(draw(team(14, { sets: 5, pairs: 1 })), '').matchAll(/font-size="([\d.]+)"/g)].map(m => +m[1])) assert(size >= 5, `${size}`);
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

const V = '/match-day/?sport=volleyball', list = n => ALL.slice(0, n).join('\n'), lines = p => p.$$eval('#changes li', all => all.map(e => e.querySelector('.row').textContent.replace(/\s+/g, ' ').trim()));
const plan = async p => { await p.click('#bar [data-go="plan"]'); await p.waitForFunction(() => document.querySelector('#making').hidden && document.querySelectorAll('#changes li').length > 2); };

test('sets in place of minutes: best of 3 or 5, all played, pairs, libero, and undo', async b => {
  const { ctx, p } = await open(b, [390, 664], V); same([await p.isVisible('#time-box'), await p.isVisible('#sets-box'), await p.isVisible('#libero-box'), await p.isVisible('#keeper-box')], [false, true, false, false], 'what is there'); same([await p.isChecked('#every-set'), await p.isChecked('#pairs')], [false, false], 'both begin off');
  await p.fill('#names', list(10)); assert(await p.isVisible('#libero-box') && !await p.isVisible('#libero-2'), 'the libero'); same(await p.textContent('#about-sets'), '2 sets are certain and shared fairly. Set 3 goes first to those who have played least.', 'in words');
  await p.check('[name="sets"][value="5"]'); same(await p.textContent('#say'), '3 sets are certain and shared fairly. Sets 4 and 5 go first to those who have played least.', 'best of 5'); await p.check('#every-set'); same([await p.textContent('#about-sets'), await p.$$eval('[name="sets"]', all => all.map(e => e.nextSibling.textContent))], ['All 5 sets are shared fairly.', ['3 sets', '5 sets']], 'all are played');
  await p.click('#undo'); same([await p.isChecked('#every-set'), await p.$eval('[name="sets"]:checked', e => e.nextSibling.textContent)], [false, 'Best of 5'], 'undo'); await p.click('#undo');
  await p.selectOption('#libero-1', 'Max'); assert(await p.isVisible('#libero-2') && !(await p.$$eval('#libero-2 option', all => all.map(e => e.value))).includes('Max'), 'the second one'); await p.selectOption('#libero-2', 'Leo'); await p.reload(); same([await p.inputValue('#libero-1'), await p.inputValue('#libero-2')], ['Max', 'Leo'], 'after a reload'); await p.selectOption('#libero-1', ''); same([await p.inputValue('#libero-1'), await p.inputValue('#libero-2')], ['Leo', ''], 'one goes');
  assert(!p.errors.length, p.errors.join()); await ctx.close();
}, 'browser');

test('the plan: who starts each set and who is on the bench; pairs in the middle; the numbers are sets', async b => {
  const { ctx, p } = await open(b, [390, 664], V); await p.fill('#names', list(10)); await p.selectOption('#libero-1', 'Max'); await p.check('#pairs'); await p.click('#bar [data-go="line-up"]'); assert(/P2 is your first server/.test(await p.textContent('#serve')) && await p.isVisible('#serve'), 'who serves first');
  await plan(p); const all = await lines(p); same(all.length, 6, 'rows'); assert(/^Set 1 ?ON ?Eli P1, .*P6 ?BENCH ?Zoe, Finn, Ruby ?Libero: Max$/.test(all[0]), all[0]); same(all.map(t => /Libero: Max$/.test(t)), [true, false, true, false, true, false], 'the libero in every set'); await p.click('.steps [data-go="line-up"]'); same([await p.textContent('#line-up .libero-line'), await p.isVisible('#line-up .libero-line')], ['Libero: Max', true], 'below the court'); await plan(p); assert(/^at 13 points ?IN ?\w+ for \w+/.test(all[1]), all[1]); assert(/^Set 3 if played/.test(all[4]) && /^at 8 points/.test(all[5]), all[4]);
  assert(await p.$$eval('#changes .line > i', all => all.every(e => (!e.textContent || e.offsetWidth > 20) && e.scrollWidth <= e.offsetWidth + 1)), 'a word is cut'); same(await p.textContent('#h-minutes'), 'Sets (2 of 3 are certain)', 'the heading'); same(await p.$eval('[data-player="Max"]', e => [e.disabled, e.textContent]), [true, 'MaxLibero'], 'the libero');
  assert(await p.$$eval('#minutes-of .row', all => all.every(e => !/minute/.test(e.getAttribute('aria-label')))), 'minutes'); await p.click('#changes li:nth-child(2) .row'); await p.click('#plan-men button:nth-child(1)'); await p.click('#plan-men button:nth-child(2)'); assert(/^Within a set nobody changes the place/.test(await p.textContent('#say')), await p.textContent('#say'));
  await p.click('#plan-men button:nth-child(2)'); await p.click('#plan-bench button'); assert(await p.isVisible('#back-to-fair') && /Changed by you/.test((await lines(p))[1]), 'an edit'); await p.click('[data-player="Leo"]'); same(await p.$$eval('#comes option', all => all.map(e => e.textContent)), ['At the start', 'Set 1, at 13 points', 'Set 2', 'Set 2, at 13 points', 'Set 3', 'Set 3, at 8 points'], 'comes');
  assert(!p.errors.length, p.errors.join()); await ctx.close();
}, 'browser');

test('from the players to the paper, 6v6 and 4v4: one page, link with initials, and everything fits on a small phone', async (b, engine) => {
  for (const [size, n] of [['volleyball', 12], ['volleyball_4v4', 7]]) {
    const { ctx, p } = await open(b, [320, 568], V); await p.check(`[name="size"][value="${size}"]`); await p.fill('#names', list(n)); await p.check('#pairs');
    const fits = async what => same(await p.evaluate(() => [document.documentElement.scrollWidth <= innerWidth, [...document.querySelectorAll('button, select, .check')].filter(e => e.offsetParent && e.getBoundingClientRect().height < 43.5 && !e.closest('header')).map(e => e.id || e.className)]), [true, []], `${size}, ${what}`);
    await fits('match'); await p.click('#bar [data-go="line-up"]'); await fits('line-up'); await plan(p); await fits('plan');
    if (engine === 'chromium') same(((await p.pdf({ format: 'Letter' })).toString('latin1').match(/\/Type\s*\/Page\b/g) || []).length, 1, `${size}: pages`);
    await p.evaluate(() => { navigator.share = async x => { window.sent = x.url; }; }); await p.click('#share'); await p.click('#no-names'); await p.waitForFunction(() => window.sent); const link = await p.evaluate(() => window.sent), other = await open(b, [320, 568], link.slice(link.indexOf('/match-day/')));
    same([await other.p.textContent('#shared-title'), await other.p.textContent('#h-shared-start'), await other.p.$$eval('#shared-changes li', all => all.length), await other.p.textContent('#h-shared-minutes'), await other.p.evaluate(() => document.documentElement.scrollWidth <= innerWidth)], [size === 'volleyball' ? 'Volleyball, best of 3 sets' : 'Volleyball 4v4, Diamond, best of 3 sets', 'Set 1', 6, 'Sets (2 of 3 are certain)', true], `${size}: the link`);
    assert(/^We serve first: P1 serves/.test(await other.p.textContent('#shared-bench')) && !/Max|Charlotte/.test(await other.p.textContent('#shared')), 'the words of the link'); assert(!p.errors.length && !other.p.errors.length, [...p.errors, ...other.p.errors].join()); await other.ctx.close(); await ctx.close();
  }
}, 'browser');

test('other sports see nothing of this: no sets in football, and back from volleyball the minutes are there again', async b => {
  const { ctx, p } = await open(b, [390, 664], V); await p.fill('#names', list(12)); await p.check('#pairs'); await p.selectOption('#libero-1', 'Max'); await p.check('[name="sport"][value="football"]'); same([await p.isVisible('#time-box'), await p.isVisible('#sets-box'), await p.isVisible('#libero-box'), await p.inputValue('#periods'), await p.inputValue('#minutes')], [true, false, false, '2', '30'], 'football');
  await p.click('#bar [data-go="line-up"]'); assert(!await p.isVisible('#serve'), 'a serve in football'); await plan(p); same([await p.textContent('#h-minutes'), await p.$eval('#changes', e => e.className), (await lines(p))[0].startsWith('Start')], ['Minutes', '', true], 'the plan'); assert(!p.errors.length, p.errors.join()); await ctx.close();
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
