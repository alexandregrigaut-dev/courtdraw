// Match Day: ice hockey, and floorball when the coach wants it by lines. Lines and
// pairs take turns, so there is no plan by the clock. First the rules without a
// page, then the real page in Chromium and WebKit.
//
// Run: node tests/match-day-lines.mjs [part of a test name]

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import * as T from '../match-day/teams.mjs';
import * as L from '../match-day/lines.mjs';
import { packTeam, unpackTeam } from '../match-day/carry.mjs';
import { backToFair, schedule, settle, swapInBlock } from '../match-day/schedule.mjs';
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
const court = () => { const [, box, inside] = read('match-day/index.html').match(/<svg data-sport="ice_hockey" viewBox="([^"]+)"[^>]*>(.*?)<\/svg>/); return { box: box.split(' ').map(Number), inside }; };
// count: the players with the goalkeeper.
const team = (count, { share = false, periods = 3, minutes = 15, changes = false, lines = null, game = 'ice_hockey' } = {}) => {
  let s = T.setTime(T.setText(T.setByLines(T.setGame(T.fresh(), game), true), ALL.slice(0, count).join('\n')), { periods, minutes });
  s = { ...s, keeperChanges: changes }; return { ...s, units: { ...s.units, share, count: lines } };
};
const EVERY = [1, 2, 3, 4].flatMap(periods => [false, true].flatMap(share => [false, true].map(changes => ({ periods, share, changes }))));

test('the places are those of the board, and the start is 3 x 15 with the same lines all match', () => {
  const board = createRequire(import.meta.url)('../src/sports-config.js').getDefaultTokens('ice_hockey').filter(t => t.team === 'blue'), s = team(14), spots = T.spotsOf(s);
  same(spots.map(x => x[0]), ['GK', 'LD', 'RD', 'LW', 'C', 'RW'], 'the order'); for (const [label, x, y] of spots) same(board.find(t => t.label === label).pct.map((n, i) => Math.round(n * (i ? 600 : 1000))), [x, y], label);
  const fresh = T.setGame(T.fresh(), 'ice_hockey'); same([fresh.periods, fresh.minutes, fresh.units], [3, 15, { count: null, share: false, own: [] }], 'the start'); assert(T.isState(fresh) && T.isState(s), 'a state');
  same(T.setGame(T.fresh(), 'floorball').units, undefined, 'floorball begins by minutes, as before');
});

test('how many lines and pairs: two lines for 7 to 10 skaters, three from 11, four from 16, and nobody without a line', () => {
  same([5, 6, 7, 9, 10, 11, 13, 14, 15, 16, 18, 19, 20].map(n => L.suggested(n).join('+')), ['1+1', '2+1', '2+2', '2+2', '2+2', '3+2', '3+2', '3+3', '3+3', '4+3', '4+3', '4+4', '4+4'], 'what fits');
  for (let n = 5; n <= 20; n++) for (const lines of [null, ...L.possibleCounts(n)]) {
    const s = team(n + 1, { lines }), what = `${n} skaters, ${lines}`, x = L.readLines(s, L.lineSheet(s))[0], all = x.units.flatMap(u => u.players.map(p => p.name)); assert(T.isState(s), what);
    same([...all, ...x.over].sort(), ALL.slice(1, n + 1).sort(), `${what}: everybody once`); if (!lines) same(x.over, [], `${what}: no line`);
    for (const u of x.units) { same(u.players.length + u.open.length, u.back ? 2 : 3, `${what}: a full ${u.back ? 'pair' : 'line'}`); assert(u.players.length >= (u.back || n < 7 ? 1 : 2), `${what}: almost nobody`); for (const o of u.open) assert(o.by.length && !o.by.some(p => u.players.some(q => q.name === p)), `${what}: by turns ${o.by}`); }
  }
  // The coach chooses one number, and the other stays or goes to the nearest that works.
  const s = team(14); same(L.countOf(L.chooseCount(s, 0, 2)), [2, 2], 'two lines'); same(L.chooseCount(L.chooseCount(s, 0, 2), 0, 3).units.count, null, 'back to what fits is not kept'); same(L.countOf(T.setText(L.chooseCount(s, 1, 4), ALL.slice(0, 7).join('\n'))), [2, 1], 'a number that does not work any more');
});

test('teams of 9 and 10 skaters, and with two lines only', () => {
  const nine = team(10), [x] = L.readLines(nine, L.lineSheet(nine)); same(x.units.map(u => [u.players.map(p => p.name).join(' '), u.open.map(o => `${o.pos}: ${o.by.join(' ')}`).join()]), [['Sam Noah Mia', ''], ['Eli Zoe', 'RW: Sam Noah Mia'], ['Leo Ava', ''], ['Finn Ruby', '']], '9 skaters');
  same([L.gapOf(nine, false), L.gapOf(nine, true), L.gapOf(team(11), false)], [7.5, 0, 0], 'the difference'); same(L.shareWords(nine), 'Largest difference now: 7½ minutes. Shared: 0 minutes.', 'in words'); for (const share of [false, true]) same(L.shareWords(team(11, { share })), 'Everybody already plays the same time.', '10 skaters');
});

test('sharing: everybody has one place in each period, and the difference is never larger and mostly much smaller', () => {
  for (const o of EVERY.filter(o => o.share)) for (let n = 7; n <= 24; n++) {
    const s = team(n, o), what = `${n} ${JSON.stringify(o)}`, sheet = L.lineSheet(s), before = L.gapOf(s, false), after = L.gapOf(s, true); same(sheet.orders.length, o.periods < 2 ? 1 : o.periods, what); assert(after <= before, `${what}: ${before} and ${after}`);
    for (const order of sheet.orders) same([...order].sort(), [...sheet.orders[0]].sort(), what); same(sheet.orders[0], L.skatersOf(s), `${what}: period 1 is what the coach has set`);
    const ice = [...L.iceOf(s, sheet).values()], places = 5 - (sheet.orders[0].length < 5 ? 5 - sheet.orders[0].length : 0); assert(Math.abs(ice.reduce((a, b) => a + b, 0) - places) < 1e-9, `${what}: five on the ice`);
  }
  for (const [n, most] of [[14, 2.5], [13, 2.5], [12, 1.5], [10, 0], [9, 2.5], [8, 4]]) assert(L.gapOf(team(n), true) <= most, `${n} players: ${L.gapOf(team(n), true)}`);
  same(L.shareWords(team(14)), 'Largest difference now: 7½ minutes. Shared: 2½ minutes.', 'before'); same(L.shareWords(team(14, { share: true })), 'Largest difference now: 2½ minutes. With the same lines all match: 7½ minutes.', 'after');
});

test('who stays in a line keeps the place in it, and only who is new there is marked', () => {
  for (let n = 9; n <= 21; n++) { const s = team(n, { share: true }), all = L.readLines(s, L.lineSheet(s)); all.slice(1).forEach((x, p) => x.units.forEach(u => { const was = all[p].units.find(q => q.back === u.back && q.line === u.line); for (const m of u.players) { const old = was.players.find(q => q.name === m.name); same(m.moved, !old, `${n}: ${m.name}`); if (old) same(m.pos, old.pos, `${n}: the place of ${m.name}`); } })); }
});

test('the goalkeeper: stays, or changes in the middle, and the other one is in no line', () => {
  const s = team(14, { changes: true }), x = readSheet(sheetOf(s)); same([L.otherKeeper(s), L.skatersOf(s).length, L.halfOf(3), L.halfOf(2), L.halfOf(4), L.halfOf(1)], ['Lily', 12, 'the middle of period 2', 'period 2', 'period 3', 'the middle of the match'], 'who and when');
  same(x.players.filter(p => p.keeper).map(p => [p.name, p.total]), [['Max', 22.5], ['Lily', 22.5]], 'the minutes'); assert(!x.blocks.some(b => b.unit.players.some(p => p.name === 'Lily' || p.name === 'Max')), 'a goalkeeper in a line');
  const chosen = { ...s, second: 'Sam' }; same([L.otherKeeper(chosen), L.skatersOf(chosen).includes('Sam'), L.lineUp(chosen).places.at(-1)], ['Sam', false, { name: 'Sam', place: 'Goal, later', first: true }], 'chosen'); const back = L.changePlaces(chosen, 'Sam', 'Eli'); same([L.otherKeeper(back), T.isState(back)], ['Eli', true], 'swapped');
});

test('a swap: for the whole match, or in one period; it stays until the team changes', () => {
  const s = team(14), line2 = schedule(s).blocks[1], one = swapInBlock(s, 1, { court: line2.court.indexOf('Eli') }, { bench: line2.bench.indexOf('Sam') }); assert(schedule(one).blocks[0].unit.players[0].name === 'Eli' && schedule(one).blocks[1].unit.players[0].name === 'Sam' && T.isState(one), 'in all periods');
  const f = team(14, { share: true }), b = schedule(f).blocks.findIndex(x => x.period === 1), x = schedule(f).blocks[b], a = x.unit.players[0].name, z = x.places[0].name, own = swapInBlock(f, b, { court: x.court.indexOf(a) }, { bench: 0 }), now = schedule(own).blocks;
  same([now[b].unit.players[0].name, now[b].edited, now.filter(q => q.edited).length, own.units.own.length, T.isState(own)], [z, true, 1, 1, true], 'period 2'); same(now.filter(q => q.period !== 1).map(q => q.court), schedule(f).blocks.filter(q => q.period !== 1).map(q => q.court), 'the others stay'); same(sheetOf(backToFair(own)), sheetOf(f), 'back');
  same(settle(own, T.setText(own, own.text.replace('Eli', 'Elias'))).units.own.length, 1, 'a name corrected'); const less = settle(own, T.setText(own, ALL.slice(0, 13).join('\n'))); same([less.units.own.length, less.remade, T.isState(less)], [0, true, true], 'a player less'); same(swapInBlock(f, b, { court: 0 }, { bench: 0 }), f, 'the goalkeeper only in the line-up');
});

test('floorball: by minutes as before, by lines when the coach wants it, and back without a loss', () => {
  const s = T.setText(T.setGame(T.fresh(), 'floorball'), ALL.slice(0, 12).join('\n')), by = T.setByLines(s, true); same(T.setByLines(by, false), s, 'back'); assert(T.isState(by), 'a state'); same([readSheet(sheetOf(s)).title, readSheet(sheetOf(by)).title], ['Floorball, 3 × 15 minutes', 'Floorball, 3 × 15 minutes, by lines'], 'the title');
  assert(pack(sheetOf(s))[0] !== pack(sheetOf(by))[0], 'two kinds of link'); for (const game of ['9v9', 'volleyball', 'floorball', '5v5']) { const x = T.setGame(team(12), game); same([x.units, T.isState(x), [...x.court.filter(Boolean), ...x.bench].length], [undefined, true, 12], game); }
  const own = L.lineSheet(team(12)).orders[0];
  for (const bad of [{ ...s, units: { share: false, own: [] } }, { ...T.setGame(s, '9v9'), units: by.units }, { ...by, units: { count: [5, 2], share: false, own: [] } }, { ...by, units: { count: null, share: 1, own: [] } }, { ...by, units: { count: null, share: true, own: [{ period: 1, order: ['Nobody'] }] } }, { ...by, units: null }]) assert(!T.isState(bad), JSON.stringify(bad.units));
  const { units, ...without } = team(12); assert(units && own.length === 11 && !T.isState(without), 'ice hockey is always by lines');
});

test('the link and the way to the app carry lines, goalkeepers and changes of the coach; a cut link opens nothing', () => {
  for (const game of ['ice_hockey', 'floorball']) for (const o of EVERY) for (const n of [1, 2, 5, 6, 10, 14, 19, 24]) {
    const s = team(n, { ...o, game }), x = sheetOf(s), link = pack(x), what = `${game} ${n} ${JSON.stringify(o)}`; assert(unpack(link), what); same([pack(unpack(link)), readSheet(unpack(link))], [link, readSheet(x)], what); assert('QRST'.includes(link[0]), `${what}: ${link[0]}`);
    const hidden = relabel(x, withoutNames(x.names)); same(readSheet(unpack(pack(hidden))), readSheet(hidden), `${what}, initials`); assert(!/Max|Zoe|Eli/.test(JSON.stringify(hidden)), 'a name'); same(sheetOf(unpackTeam(packTeam(s))), x, `${what}: to the app`); for (const cut of [link.slice(0, -1), link.slice(0, 14), link.slice(1)]) same(unpack(cut), null, 'cut');
  }
  const f = team(14, { share: true }), own = swapInBlock(f, 6, { court: 3 }, { bench: 0 }); same([own.units.own.length, unpackTeam(packTeam(own)).units, readSheet(unpack(pack(sheetOf(own))))], [1, own.units, readSheet(sheetOf(own))], 'an edit');
});

test('no period differs: the lines are on the sheet once, for all periods, and on the plan three times', () => {
  const words = s => drawSheet(sheetOf(s), court(), measure).join('').replace(/<\/text>/g, '\n').replace(/<[^>]*>/g, ''), times = (s, w) => words(s).split(w).length - 1, s = team(16, { share: true });
  same([times(s, 'All periods'), times(s, 'Period'), times(s, 'Line 2'), readSheet(sheetOf(s)).blocks.length, schedule(s).blocks.length, readSheet(unpack(pack(sheetOf(s)))).blocks.length], [1, 0, 1, 6, 18, 6], '15 skaters'); same([times(team(16), 'All periods'), times(team(14, { share: true }), 'All periods')], [0, 0], 'the same lines all match, and lines that differ');
  // Two who change places within one line, in one period: that is a difference too.
  const x = schedule(s).blocks[6], own = swapInBlock(s, 6, { court: x.court.indexOf('Sam') }, { court: x.court.indexOf('Noah') }); same([times(own, 'All periods'), times(own, 'Period 2, new places in bold'), schedule(own).blocks[6].unit.players.map(p => [p.name, p.moved])], [0, 1, [['Noah', true], ['Sam', true], ['Mia', false]]], 'within a line');
});

test('a link from today opens the same sheet for ever: the lines are in it, and are not made again', () => {
  const x = unpack('Q8GelKD6giGQpjoSESEnMUZEJCIxyjImsLwFJjK3hSC7MIUpsLaFJzewtAUmtLCFIrY0hS03soUjNLc3BSk6sTyff'); same([x.game, x.periods, x.minutes, x.lines.count, x.lines.forwards, x.lines.keeper, x.lines.orders.length, x.lines.orders[0].join(' ')], ['ice_hockey', 3, 15, [2, 2], 5, 'Max', 3, 'Leo Ava Sam Noah Mia Eli Zoe Finn Ruby'], 'the sheet');
});

test('the sheet: one page for every team up to 20 players, names never below 14 pt', () => {
  const words = pages => pages.join('').replace(/<\/text>/g, '\n').replace(/<[^>]*>/g, ''), draw = s => drawSheet(sheetOf(s), court(), measure), two = [];
  for (const o of EVERY) for (let n = 1; n <= 24; n++) { const s = team(n, o), pages = draw(s); if (pages.length > 1) two.push(`${n} ${JSON.stringify(o)}`); for (const [, size, text] of pages.join('').matchAll(/<text[^>]*font-size="([\d.]+)"[^>]*>(Line|Pair) \d(?! and)/g)) assert(+size >= 14, `${n}: ${text} ${size}`); }
  same(two.filter(x => parseInt(x, 10) <= 20 && !/"periods":4/.test(x)), [], 'two pages');
  const text = words(draw(team(14, { share: true, changes: true }))); for (const w of ['Ice hockey, 3 × 15 minutes', 'Line 1', 'Line 3', 'Pair 2', 'Period 3, new places in bold', 'In goal: Max', 'From the middle of period 2: Lily', '3 lines and 2 pairs take turns.', 'Minutes, about']) assert(text.replace(/\n/g, ' ').includes(w), `"${w}" is not there:\n${text}`);
  assert(!/Changes|Bench|BENCH|best line/.test(text), 'a word of another sport'); assert(!words(draw(team(14))).includes('Period'), 'periods with the same lines'); assert(words(draw(team(10))).includes('RW by turns:') && words(draw(team(10))).replace(/\n/g, ' ').includes('By turns: who comes in stays on for a second turn.'), 'by turns'); assert(!words(draw(team(16))).includes('second turn'), 'nobody stays on'); assert(/In no line: \w+/.test(words(draw(team(16, { lines: [2, 2] })))), 'who is over'); same(schedule(team(12, { lines: [2, 2] })).words, ['Isla is in no line. Choose more lines or pairs in step 1.'], 'and on the page');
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

const V = '/match-day/?sport=ice_hockey', list = n => ALL.slice(0, n).join('\n'), rows = p => p.$$eval('#changes li', all => all.map(e => e.querySelector('.row').textContent.replace(/\s+/g, ' ').trim())), heads = p => p.$$eval('#changes li', all => all.map(e => e.dataset.head).filter(Boolean));
const plan = async p => { await p.click('nav [data-go="plan"]'); await p.waitForFunction(() => document.querySelector('#making').hidden && document.querySelectorAll('#changes li').length > 1); };
const seen = (p, ...ids) => Promise.all(ids.map(id => p.isVisible(`#${id}`)));

test('step 1: lines come by themselves, and one line says what equal time would change, one tap away', async b => {
  const { ctx, p } = await open(b, [390, 664], V); same(await seen(p, 'time-box', 'changes-box', 'lines-box', 'count-box', 'share-box', 'kind-box', 'keeper-box'), [true, false, true, false, false, false, false], 'without players'); await p.fill('#names', list(14));
  same([...await seen(p, 'count-box', 'share-box', 'keeper-box'), await p.textContent('#fit'), await p.textContent('#about-share'), await p.isChecked('[name="equal"][value="same"]')], [true, true, true, '13 skaters: 3 lines and 2 pairs fit best.', 'Largest difference now: 7½ minutes. Shared: 2½ minutes.', true], '14 players');
  await p.check('[name="equal"][value="equal"]'); same(await p.textContent('#say'), 'Largest difference now: 2½ minutes. With the same lines all match: 7½ minutes.', 'shared'); await p.click('#undo'); assert(await p.isChecked('[name="equal"][value="same"]'), 'undo');
  await p.check('[name="lines"][value="2"]'); same([await p.textContent('#say'), await p.isChecked('[name="defenders"][value="2"]')], ['2 lines and 2 pairs.', true], 'two lines'); await p.check('[name="keeper"][value="changes"]'); same([await p.textContent('#second-words'), await p.inputValue('#second')], ['In goal from the middle of period 2', 'Lily'], 'the other goalkeeper');
  await p.reload(); assert(await p.isChecked('[name="lines"][value="2"]') && await p.isChecked('[name="keeper"][value="changes"]'), 'after a reload'); assert(!p.errors.length, p.errors.join()); await ctx.close();
}, 'browser');

test('line-up and plan: tap two of any lines, a spot by turns, one period, back, and no tap on the minutes', async b => {
  const { ctx, p } = await open(b, [390, 664], V); await p.fill('#names', list(10)); await p.click('#bar [data-go="line-up"]'); const bench = () => p.$$eval('#bench button', all => all.map(e => e.textContent)); same(await bench(), ['Line 2 LWEli', 'Line 2 CZoe', 'Pair 2 LDFinn', 'Pair 2 RDRuby'], 'the other lines');
  await p.click('#bench button:nth-child(1)'); await p.click('#bench button:nth-child(3)'); same([await p.textContent('#say'), (await bench())[0]], ['Eli and Finn swapped.', 'Line 2 LWFinn'], 'two of other lines'); await p.click('#undo'); await p.click('#men button:nth-child(1)'); await p.click('#bench button:nth-child(1)'); same(await p.$eval('#men button', e => e.textContent), 'GKEli', 'in goal'); await p.click('#undo');
  await plan(p); same([(await rows(p)).length, (await rows(p))[1], await heads(p), await p.textContent('#h-minutes')], [4, 'Line 2Eli LW, Zoe C RW by turns: Sam, Noah, Mia. Each of them stays on for a second turn.', [], 'Minutes, about'], 'the same lines'); await p.click('#changes li:nth-child(2) .row'); assert(await p.isVisible('#is-line-up'), 'the line-up'); await p.click('#plan-men .turns'); await p.click('#plan-men button:nth-child(2)'); same(await p.textContent('#say'), 'Players of the other lines take this spot by turns.', 'by turns');
  assert(await p.$$eval('#minutes-of .row', all => all.length === 10 && all.every(e => e.disabled)), 'the minutes'); await p.click('nav [data-go="match"]'); await p.check('[name="equal"][value="equal"]'); await plan(p); same(await heads(p), ['Period 1', 'Period 2, new places in bold', 'Period 3, new places in bold'], 'three periods');
  await p.click('#changes li:nth-child(5) .row'); assert(!await p.isVisible('#is-line-up'), 'not the line-up'); await p.click('#plan-men button:nth-child(4)'); await p.click('#plan-bench button:nth-child(1)'); assert(/swapped\.$/.test(await p.textContent('#say')) && /Changed by you$/.test((await rows(p))[4]) && await p.isVisible('#back-to-fair'), 'an edit'); await p.click('#back-to-fair'); assert(!/Changed by you/.test((await rows(p)).join()), 'back'); assert(!p.errors.length, p.errors.join()); await ctx.close();
}, 'browser');

test('from the players to the paper on a small phone: one page, link with initials, everything fits', async (b, engine) => {
  for (const [sport, n] of [['ice_hockey', 17], ['floorball', 12]]) {
    const { ctx, p } = await open(b, [320, 568], `/match-day/?sport=${sport}`); await p.fill('#names', list(n)); if (sport === 'floorball') { assert(await p.isVisible('#changes-box'), 'by minutes first'); await p.check('[name="kind"][value="lines"]'); assert(!await p.isVisible('#changes-box'), 'by lines'); } await p.check('[name="equal"][value="equal"]');
    const fits = async what => same(await p.evaluate(() => [document.documentElement.scrollWidth <= innerWidth, [...document.querySelectorAll('button, select')].filter(e => e.offsetParent && e.getBoundingClientRect().height < 43.5 && !e.closest('header')).map(e => e.id || e.className), [...document.querySelectorAll('.choice span, .bench i')].filter(e => e.offsetParent && e.scrollWidth > e.clientWidth + 1).map(e => e.textContent)]), [true, [], []], `${sport}, ${what}`);
    await fits('match'); await p.click('#bar [data-go="line-up"]'); await fits('line-up'); await plan(p); await fits('plan'); if (engine === 'chromium') same(((await p.pdf({ format: 'Letter' })).toString('latin1').match(/\/Type\s*\/Page\b/g) || []).length, 1, `${sport}: pages`);
    await p.evaluate(() => { navigator.share = async x => { window.sent = x.url; }; }); await p.click('#share'); await p.click('#no-names'); await p.waitForFunction(() => window.sent); const link = await p.evaluate(() => window.sent), other = await open(b, [320, 568], link.slice(link.indexOf('/match-day/')));
    same([await other.p.textContent('#shared-title'), await other.p.textContent('#h-shared-start'), await other.p.textContent('#h-shared-changes'), await other.p.$$eval('#shared-changes li', all => all.length), await other.p.evaluate(() => document.documentElement.scrollWidth <= innerWidth)], [sport === 'floorball' ? 'Floorball, 3 × 15 minutes, by lines' : 'Ice hockey, 3 × 15 minutes', 'Line 1 and pair 1', 'Lines', sport === 'floorball' ? 15 : 21, true], `${sport}: the link`);
    assert(/^In goal: M/.test(await other.p.textContent('#shared-bench')) && !/Max|Charlotte/.test(await other.p.textContent('#shared')), 'the words of the link'); assert(!p.errors.length && !other.p.errors.length, [...p.errors, ...other.p.errors].join()); await other.ctx.close(); await ctx.close();
  }
}, 'browser');

test('few players, an empty goal, and back to football: nothing of lines stays', async b => {
  const { ctx, p } = await open(b, [390, 664], V); for (const n of [1, 2, 4, 5, 6]) { await p.fill('#names', list(n)); await p.click('#bar [data-go="line-up"]'); await p.click('#bar [data-go="plan"]'); await p.waitForFunction(() => document.querySelector('#making').hidden); assert((await rows(p)).length > 0, `${n} players`); await p.click('nav [data-go="match"]'); }
  await p.fill('#names', list(4)); await p.click('#bar [data-go="line-up"]'); await p.click('#men button:nth-child(1)'); await p.click('#men button:nth-child(6)'); same([await p.textContent('#say'), await p.$eval('#men button', e => e.getAttribute('aria-label'))], ['Max has a new spot.', 'Empty spot, GK'], 'nobody in goal');
  await p.click('nav [data-go="match"]'); await p.fill('#names', list(12)); await p.check('[name="sport"][value="football"]'); same(await seen(p, 'lines-box', 'changes-box', 'kind-box'), [false, true, false], 'football'); await p.click('#bar [data-go="line-up"]'); same([await p.textContent('#h-bench'), await p.$eval('#bench', e => e.className), await p.$eval('#bench button', e => e.textContent.length < 12)], ['On the bench', 'bench', true], 'the bench');
  await plan(p); same([await p.textContent('#h-minutes'), await heads(p), (await rows(p))[0].startsWith('Start')], ['Minutes', [], true], 'the plan'); await p.click('#minutes-of .row'); assert(await p.isVisible('#comes'), 'late and early'); assert(!p.errors.length, p.errors.join()); await ctx.close();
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
