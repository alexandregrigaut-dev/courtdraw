// Match Day: every sport. First the two of the beginning, football and basketball,
// which must stay as they were, then what is the same for all, then the real page
// in Chromium and WebKit.
//
// Run: node tests/match-day-sports.mjs [part of a test name]
//      FREEZE=1 prints what the two of the beginning do now

import crypto from 'node:crypto';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import * as T from '../match-day/teams.mjs';
import { packTeam, unpackTeam } from '../match-day/carry.mjs';
import { possibleChanges } from '../match-day/plan.mjs';
import { blocksOf, longTime, schedule, settle, shortTime, swapInBlock, timeOfBlock } from '../match-day/schedule.mjs';
import { PAPER, asSvg, drawSheet, pack, readSheet, relabel, sheetOf, unpack, withoutNames } from '../match-day/sheet.mjs';
import { tried } from './lib/why.mjs';

const { GAMES } = T;
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const tests = [];
const test = (name, fn, only) => tests.push({ name, fn, only });
function assert(cond, msg) { if (!cond) throw new Error(msg || 'assertion failed'); }
const same = (got, want, what) => assert(JSON.stringify(got) === JSON.stringify(want), `${what}: ${JSON.stringify(got)}, not ${JSON.stringify(want)}`);

const ALL = ['Max', 'Leo', 'Ava', 'Sam', 'Noah', 'Mia', 'Eli', 'Zoe', 'Finn', 'Ruby', 'Jack', 'Isla', 'Theo', 'Lily', 'Oscar', 'Emma', 'Hugo', 'Ella', 'Alexander', 'Charlotte', 'Benjamin', 'Tom', 'Kim', 'Bo'];
const measure = (text, size, bold) => [...text].length * size * (bold ? 0.6 : 0.55);      // a little wider than Helvetica
const page = read('match-day/index.html');
const courtOf = game => { const [, box, inside] = page.match(new RegExp(`<svg data-sport="${GAMES[game].sport}" viewBox="([^"]+)"[^>]*>(.*?)</svg>`)); return { box: box.split(' ').map(Number), inside }; };
const team = (game, count, names = ALL) => T.setText(T.setGame(T.fresh(), game), names.slice(0, count).join('\n'));

// ── The two of the beginning ─────────────────────────────────────────────────
const short = x => crypto.createHash('sha256').update(typeof x === 'string' ? x : JSON.stringify(x)).digest('hex').slice(0, 12);
const OLD = { '5v5': [''], '7v7': ['2-3-1', '3-2-1', '2-2-2', '2-1-2-1'], '9v9': ['3-2-3', '3-3-2', '3-4-1', '2-4-2'], '11v11': ['4-3-3', '4-4-2', '4-2-3-1', '3-5-2', '4-1-4-1', '5-3-2'] };
function asBefore() {
  const all = {};
  for (const [game, formations] of Object.entries(OLD)) {
    all[`${game} court`] = short(courtOf(game));
    for (const formation of formations) {
      const x = { game, formation }, spots = T.spotsOf(x), more = spots.length + 4, out = [];
      let s = T.setFormation(team(game, more), formation);
      out.push(spots, T.linesOf(x), spots.map((spot, i) => [T.onPage(game, spot), T.roomFor(x, i), T.onBoard(game, spot, false), T.onBoard(game, spot, true)]), s, T.canChangeKeeper(s));
      for (const [periods, minutes, changes] of [[s.periods, s.minutes, s.changes], [2, 20, 1], [4, 10, 1], [3, 15, 2], [1, 30, 0]]) {
        s = T.setTime({ ...s, changes: 5 }, { periods, minutes, changes }); let u = T.setNote({ ...s, keeperChanges: periods % 2 === 0 }, s.names[3], { from: s.minutes / (s.changes + 1) });
        if (blocksOf(u) > 2 && schedule(u).blocks[2].bench.length) u = swapInBlock(u, 2, { court: 1 }, { bench: 0 });
        const sheet = sheetOf(u), blocks = Array.from({ length: blocksOf(u) }, (_, b) => [timeOfBlock(u, b), longTime(u, b), shortTime(u, b)]);
        out.push(u, blocks, schedule(u), sheet, readSheet(sheet), pack(sheet), pack(relabel(sheet, withoutNames(sheet.names))), packTeam(u), asSvg(drawSheet(sheet, courtOf(game), measure), readSheet(sheet).title));
      }
      all[`${game} ${formation}`.trim()] = short(out);
    }
  }
  let s = team('9v9', 14); const way = []; for (const game of ['11v11', '7v7', '5v5', '9v9', '5v5', '11v11']) { s = T.setGame(s, game); way.push(s); } all['from one to another'] = short(way);
  return all;
}
if (process.env.FREEZE) { console.log(JSON.stringify(asBefore(), null, 2)); process.exit(0); }
// What the code before the other sports did, for each game and formation: places,
// lines, state, plan, times, sheet, link, drawing. Since the initials have two letters when
// two are the same (Mia and Max: Mi and Ma), written new: nothing else was different.
const FROZEN = {
  '5v5 court': 'a875e7d7be8c',
  '5v5': '7ec4c6f9ad4e',
  '7v7 court': 'a36f789d064d',
  '7v7 2-3-1': '4935698b1371',
  '7v7 3-2-1': 'f03bd818a9a4',
  '7v7 2-2-2': 'dd48bc84bee0',
  '7v7 2-1-2-1': 'ede96d86c794',
  '9v9 court': 'a36f789d064d',
  '9v9 3-2-3': '71626467cbcb',
  '9v9 3-3-2': '652fa7e5125b',
  '9v9 3-4-1': 'cfb8187503d6',
  '9v9 2-4-2': '1dc641f7f374',
  '11v11 court': 'a36f789d064d',
  '11v11 4-3-3': '23e177a5a4d5',
  '11v11 4-4-2': '70771ca6a620',
  '11v11 4-2-3-1': '35ffa2bcb912',
  '11v11 3-5-2': '75a3a7b813f3',
  '11v11 4-1-4-1': 'b1e47d1e255c',
  '11v11 5-3-2': '95959e2989a9',
  'from one to another': '9c9200082ff4',
};
test('football and basketball do what they did before the other sports came, to the last letter', () => {
  const now = asBefore(); for (const what in FROZEN) same(now[what], FROZEN[what], what);
});
test('teams and links from before open as before', () => {
  const OLDER = [['5v5', 'WzEsIjV2NSIsIiIsWyI3IExlbyIsIk1pYSIsIlNhbSIsIkVtbWEiLCJOb2FoIiwiTGlseSIsIk1heCIsIlpvZSIsIkZpbm4iLCJSdWJ5IiwiSmFjayIsIklzbGEiLCJUaGVvIl0sMCxbMCwxLDIsMyw0XSxbNSw2LDcsOCw5LDEwLDExLDEyXSxbNCw4LDFdLDAsLTEsW1syLDAsbnVsbCwxXV0sW10sMF0',
    'EBCC0AAiGQx0rYo4ioAFIyGUJbGHSVAAiGQyllQbkCYyt4UmtLCFKbC2hSK2trCFJzewtAUmNLY8hSawvAUtN7KFIzS3NwUpOrE8hSUwsbWFJLm2MIUqNDK3ggm', 'Basketball, 4 × 8 minutes'],
  ['11v11', 'WzEsIjExdjExIiwiNC0zLTMiLFsiNyBMZW8iLCJNaWEiLCJTYW0iLCJFbW1hIiwiTm9haCIsIkxpbHkiLCJNYXgiLCJab2UiLCJGaW5uIiwiUnVieSIsIkphY2siLCJJc2xhIiwiVGhlbyJdLDAsWzAsMSwyLDMsNCw1LDYsNyw4LDksMTBdLFsxMSwxMl0sWzIsNDAsMV0sMCwtMSxbWzIsMCxudWxsLDFdXSxbXSwwXQ',
    'FgqC0AAiGQpjoSoARDWUzEJUAIiLKdiEqAEZFmOxCVG5AmMreFJrSwhSmwtoUitrawhSc3sLQFJjS2PIUmsLwFLTeyhSM0tzcFKTqxPIUlMLG1hSS5tjCFKjQyt42x', '11v11, 4-3-3, 2 × 40 minutes']];
  for (const [game, carried, link, title] of OLDER) { const s = unpackTeam(carried), x = unpack(link); same([s.game, s.names.length, T.isState(s), packTeam(s)], [game, 13, true, carried], 'the team'); same([readSheet(x).title, pack(x), pack(sheetOf(s))], [title, link, link], 'the link'); }
});

// ── Every sport ──────────────────────────────────────────────────────────────
const FIVE = 'IQEoUAAEQyAKIxwBEMgCmGdNYXgKTGVvCkF2YQpTYW0KTm9haApNaWEKRWxpClpvZQ7l';
const NEW = Object.keys(GAMES).slice(4);
test('each game says itself what it is: nothing asks for the name of a sport, or for the letters GK', () => {
  for (const [sport, x] of Object.entries(T.SPORTS)) { assert(typeof x.keeper === 'boolean' && typeof x.down === 'boolean' && [1, 5].includes(x.step) && x.name && GAMES[x.first].sport === sport, sport); assert(createRequire(import.meta.url)('../src/court-svgs.js')[x.court], `${sport}: no court`); }
  for (const f of ['plan', 'schedule', 'sheet', 'page', 'carry']) { const code = read(`match-day/${f}.mjs`).replace(/^\s*\/\/.*$/gm, ''); assert(!/=== '(football|basketball|\w*hockey|netball)'|'GK'/.test(code), `${f}.mjs asks for a sport`); }
  for (const [game, { time: [periods, minutes, changes] }] of Object.entries(GAMES)) assert(possibleChanges(periods, minutes).includes(changes) && T.isState(team(game, 14)), `${game}: the usual time`);
});
test('netball: the goalkeeper and the goal shooter are players like the others, and share the time', () => {
  const s = team('netball', 10), x = schedule(s); assert(x.players.every(p => p.goal === 0 && !p.keeper), 'somebody stays in goal'); same(x.players.reduce((a, p) => a + p.total, 0), 280, 'all minutes');
  assert(Math.max(...x.players.map(p => p.total)) - Math.min(...x.players.map(p => p.total)) <= 10, 'not fair'); assert(new Set(x.blocks.map(b => b.court[0])).size > 1, 'GK plays the whole match');
  same([T.canChangeKeeper(s), x.blocks.map(b => b.time.join(' ').trim())], [false, ['Start', 'Q2 start', 'Q3 start', 'Q4 start']], 'changes between the quarters'); assert(!/in goal/.test(asSvg(drawSheet(sheetOf(s), courtOf('netball'), measure), '')), 'the sheet speaks of a goal');
});
// In netball: who plays in both ends, among those who start in one, and among the others.
const bothEnds = s => {
  const lines = T.linesOf(s), { blocks } = schedule(s), all = s.names.filter(name => ['D', 'A'].every(end => blocks.some(b => lines[b.court.indexOf(name)] === end))), starts = name => ['D', 'A'].includes(lines[blocks[0].court.indexOf(name)]);
  return [all.filter(starts), all.filter(name => !starts(name))];
};
const unfair = s => schedule(s).players.reduce((a, p) => a + (p.total - p.target) ** 2, 0), NINE = ['Al', 'Bob', 'Cam', 'Dave', 'Ed', 'Fred', 'Greg', 'Hal', 'Ian'];
test('netball: who starts in GK or GD never goes to GS or GA, nor the other way round, and the minutes are just as fair', () => {
  for (let n = 8; n <= 12; n++) for (const changes of [0, 1]) for (const ticked of [false, true]) {
    let s = T.setTime(team('netball', n), { changes }); if (ticked) for (const name of s.names) s = T.setNote(s, name, { noDouble: true });
    same(bothEnds(s), [[], []], `${n} players, ${changes} changes, ${ticked}`); same(unfair(s), unfair({ ...s, before: true }), `${n} players, ${changes} changes: the minutes`);
  }
  const late = T.setNote(T.setNote(team('netball', 9, NINE), 'Greg', { from: 10 }), 'Bob', { to: 20 }); same(bothEnds(late)[0], [], 'late and early'); same(unfair(late), unfair({ ...late, before: true }), 'late and early: the minutes');
  // Nobody is left for the other end: then somebody goes there, and no place stays empty.
  let few = team('netball', 8, NINE); for (const name of ['Fred', 'Greg', 'Hal']) few = T.setNote(few, name, { to: 20 }); assert(schedule(few).blocks.every((b, i) => b.court.filter(Boolean).length === (i < 2 ? 7 : 5)), 'an empty place too many');
});
test('netball: a plan from before that rule stays as it was, until the coach changes something', () => {
  const s = team('netball', 9, NINE), old = { ...s, before: true }, WAS = [['Al', 'Bob', 'Cam', 'Dave', 'Ed', 'Fred', 'Greg'], ['Al', 'Hal', 'Cam', 'Dave', 'Ian', 'Fred', 'Greg'], ['Bob', 'Hal', 'Cam', 'Ed', 'Ian', 'Fred', 'Greg'], ['Bob', 'Hal', 'Dave', 'Ed', 'Ian', 'Fred', 'Al']];
  const courts = x => schedule(x).blocks.map(b => b.court), packed = 'WzEsIm5ldGJhbGwiLCIiLFsiQWwiLCJCb2IiLCJDYW0iLCJEYXZlIiwiRWQiLCJGcmVkIiwiR3JlZyIsIkhhbCIsIklhbiJdLDAsWzAsMSwyLDMsNCw1LDZdLFs3LDhdLFs0LDEwLDBdLDAsLTEsW10sW10sMF0';
  same(courts(old), WAS, 'the plan'); same(courts(unpackTeam(packed)), WAS, 'from a link of then'); for (const x of [s, old]) same(courts(unpackTeam(packTeam(x))), courts(x), 'there and back'); assert(JSON.stringify(courts(s)) !== JSON.stringify(WAS), 'the rule does nothing');
  const mine = swapInBlock(old, 2, { court: 2 }, { bench: 0 }); assert(mine.edits.length && mine.before && settle(old, mine).before, 'an edit alone'); const late = settle(mine, T.setNote(mine, 'Ian', { from: 10 })); same([late.before, late.edits, late.remade], [undefined, [], true], 'a player who comes late');
  assert(T.isState(old) && !T.isState({ ...old, before: 1 }) && !T.isState({ ...team('9v9', 12), before: true }) && T.asBefore(team('9v9', 12)).before === undefined, 'for netball alone'); same(settle(old, T.setGame(old, '9v9')).before, undefined, 'another sport');
});
test('with a goalkeeper: he stays, his minutes count apart, and he can change at half-time', () => {
  for (const game of NEW.filter(g => T.SPORTS[GAMES[g].sport].keeper && T.SPORTS[GAMES[g].sport].units !== 'always')) {
    const n = Object.values(GAMES[game].formations)[0].length, s = team(game, n + 3), all = s.periods * s.minutes, x = schedule(s), me = x.players[0]; same([me.name, me.goal, me.keeper], ['Max', all, true], game);
    const rest = x.players.slice(1).map(p => p.total); assert(Math.max(...rest) - Math.min(...rest) <= s.minutes / (s.changes + 1), `${game}: ${rest}`);
    same(T.canChangeKeeper(s), s.periods % 2 === 0, `${game}: half-time`); const y = schedule({ ...s, keeperChanges: true }); same(new Set(y.blocks.map(b => b.court[0])).size, s.periods % 2 ? 1 : 2, `${game}: two in goal`);
  }
});
test('the clock: down in quarters where it does so in the sport, else the minutes of the match', () => {
  const clock = game => schedule(team(game, 14)).blocks.slice(0, 5).map(b => b.time.join(' ').trim());
  same(clock('water_polo'), ['Start', 'Q1 3:00 left', 'Q2 start', 'Q2 3:00 left', 'Q3 start'], 'water polo'); same(clock('lacrosse')[1], 'Q1 5:00 left', 'lacrosse');
  same(clock('floorball'), ['Start', "5'", "10'", "15' period 2", "20'"], 'floorball'); same(clock('handball').slice(0, 4), ['Start', "12½'", "25' half-time", "37½'"], 'handball'); same(clock('hockey_11v11')[3], "30' half-time", 'hockey');
});
test('the new links: a second kind, the old kind only for the first four games, a third one for sets, a fourth one for lines', () => {
  for (const game of Object.keys(GAMES)) { const x = sheetOf(team(game, 13)), link = pack(x); same([pack(unpack(link)), readSheet(unpack(link))], [link, readSheet(x)], game); const kind = T.SPORTS[GAMES[game].sport].sets ? 3 : x.lines ? 4 : Object.keys(GAMES).indexOf(game) < 4 ? 1 : 2; same(Math.floor('ABCDEFGHIJKLMNOPQRST'.indexOf(link[0]) / 4), kind, `${game}: ${link[0]}`); }
});
test('each sheet says which sport it is where the number of players does not', () => {
  same(Object.values(GAMES).map(g => g.title).slice(0, 7), ['Basketball', '7v7', '9v9', '11v11', 'Football 5v5', 'Futsal', 'Handball'], 'the titles'); same(new Set(Object.values(GAMES).map(g => g.title)).size, Object.keys(GAMES).length, 'no title twice');
  // A sheet of the first day with these sports: only its title is new.
  same(readSheet(unpack(FIVE)).title, 'Football 5v5, 1-2-1, 2 × 20 minutes', 'the title'); same(pack(sheetOf(team('football_5v5', 8))), FIVE, 'the link');
});
test('every line-up fits: names have room, and nobody stands on another', () => {
  for (const [game, { formations }] of Object.entries(GAMES)) for (const formation of Object.keys(formations)) {
    const x = { game, formation }, spots = T.spotsOf(x), { view } = T.SPORTS[GAMES[game].sport], whole = view && !view.spread, wide = whole ? 222 : 292, high = wide * (view ? view.height / view.width : 464 / 476);
    spots.forEach((spot, i) => { assert(T.roomFor(x, i) >= 17, `${game} ${formation} ${spot[0]}: ${T.roomFor(x, i)} % for a name`); const me = T.onPage(game, spot);
      spots.slice(0, i).forEach(o => { const a = T.onPage(game, o); assert(Math.abs(a.left - me.left) / 100 * wide >= 40 || Math.abs(a.top - me.top) / 100 * high >= 56, `${game} ${formation}: ${o[0]} and ${spot[0]}`); }); });
  }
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
const chosen = p => p.$eval('[name="sport"]:checked', e => e.value), shownSports = p => p.$$eval('[name="sport"]', all => all.map(e => e.value));
const pick = async (p, sport) => { await p.click('#more-sports'); await p.click(`#all-sports [data-sport="${sport}"]`); };

test('choosing a sport: two taps, one row that never grows, the one used last comes first', async b => {
  const { ctx, p } = await open(b, [320, 568]), top = () => p.$eval('#names', e => Math.round(e.getBoundingClientRect().top)), was = await top();
  same([await shownSports(p), await p.isVisible('#all-sports'), await p.evaluate(() => localStorage.getItem('courtdraw_match_day_sports'))], [['football', 'basketball'], false, null], 'the first visit');
  await p.click('#more-sports'); same(await p.$$eval('#all-sports button:not([hidden])', all => all.map(e => e.textContent)), ['Field hockey', 'Floorball', 'Futsal', 'Handball', 'Ice hockey', 'Men’s lacrosse', 'Netball', 'Rugby union', 'Volleyball', 'Water polo'], 'the others');
  assert(await p.$$eval('#all-sports button:not([hidden])', all => all.every(e => { const r = e.getBoundingClientRect(); return r.height >= 44 && r.width >= 44 && r.bottom <= document.querySelector('#bar').getBoundingClientRect().top; })), 'not all in sight');
  await p.click('#all-sports [data-sport="field_hockey"]'); same([await chosen(p), await shownSports(p), await p.isVisible('#all-sports'), await top()], ['field_hockey', ['field_hockey', 'football'], false, was], 'hockey, and the players are where they were');
  assert(await p.isVisible('label:has([value="hockey_7v7"])') && !await p.isVisible('label:has([value="9v9"])'), 'the sizes of hockey');
  await p.check('[name="sport"][value="football"]'); same(await shownSports(p), ['field_hockey', 'football'], 'nothing jumps under the thumb'); await p.reload(); same([await shownSports(p), await chosen(p)], [['football', 'field_hockey'], 'football'], 'the last one first');
  await pick(p, 'netball'); same([await shownSports(p), await top() < was, await p.isVisible('#sizes'), await p.isVisible('#goal-first')], [['netball', 'football'], true, false, false], 'netball'); await p.click('#undo'); same([await chosen(p), await shownSports(p)], ['football', ['netball', 'football']], 'undo');
  // No word is broken in two.
  for (const s of ['basketball', 'lacrosse', 'floorball']) { await pick(p, s); assert(await p.$$eval('.sports span, .sports button', all => all.every(e => e.scrollWidth <= e.clientWidth + 1 && e.getBoundingClientRect().height < 50)), `${s}: too long`); }
  assert(!p.errors.length, p.errors.join()); await ctx.close();
}, 'browser');

test('"Start again" deletes the team and stays with the sport; the keyboard reaches every sport', async b => {
  const { ctx, p } = await open(b, [1280, 800]); await p.focus('#more-sports'); await p.keyboard.press('Enter'); same(await p.getAttribute('#more-sports', 'aria-expanded'), 'true', 'open'); await p.keyboard.press('Escape'); same([await p.isVisible('#all-sports'), await p.evaluate(() => document.activeElement.id)], [false, 'more-sports'], 'Escape');
  await p.keyboard.press('Enter'); for (let i = 0; i < 4; i++) await p.keyboard.press('Tab'); same(await p.evaluate(() => document.activeElement.textContent), 'Handball', 'Tab'); await p.keyboard.press('Enter'); same([await chosen(p), await p.evaluate(() => document.activeElement.value)], ['handball', 'handball'], 'Enter');
  await p.fill('#names', ALL.slice(0, 12).join('\n')); await p.click('#again'); await p.click('#yes'); same([await chosen(p), await p.inputValue('#names'), await p.evaluate(() => localStorage.getItem('courtdraw_match_day'))], ['handball', '', null], 'empty'); await p.reload(); same(await chosen(p), 'handball', 'after a reload'); await ctx.close();
}, 'browser');

test('?sport= works for every sport, as people write it', async b => {
  const { ctx, p } = await open(b);
  for (const word of [...Object.keys(T.SPORTS), 'field-hockey', 'Water-Polo', 'water%20polo']) { await p.evaluate(() => { for (const k of ['courtdraw_match_day', 'courtdraw_match_day_sports']) localStorage.removeItem(k); }); await p.goto(`${BASE}/match-day/?sport=${word}`); same([await chosen(p), new URL(p.url()).search], [word.toLowerCase().replace(/-|%20/, '_'), ''], word); }
  await p.goto(`${BASE}/match-day/?sport=constructor`); same(await chosen(p), 'water_polo', 'another word'); assert(!p.errors.length, p.errors.join()); await ctx.close();
}, 'browser');

test('from the players to the paper in every new sport: line-up, plan, one page, picture, link', async (b, engine) => {
  await Promise.all([0, 1, 2].map(async k => { for (const game of NEW.filter((_, i) => i % 3 === k)) {
    const { sport, size, title, formations } = GAMES[game], n = Object.values(formations)[0].length, { ctx, p } = await open(b, [390, 664], `/match-day/?sport=${sport}`); if (size) await p.check(`[name="size"][value="${game}"]`);
    await p.fill('#names', ALL.slice(0, n + 4).join('\n')); await p.click('#bar [data-go="line-up"]'); same([await p.$$eval('#men button', all => all.length), await p.$$eval('#line-up .court svg:not([hidden])', all => all.map(e => e.dataset.sport)), await p.isVisible('#formation')], [n, [sport], Object.keys(formations).length > 1], game);
    assert(await p.$eval('#line-up .court', e => e.getBoundingClientRect().bottom <= document.querySelector('#bar').getBoundingClientRect().top), `${game}: the court is behind the bar`);
    await p.click('#bar [data-go="plan"]'); await p.waitForFunction(() => document.querySelector('#making').hidden && document.querySelectorAll('#changes li').length > 2); same(await p.$$eval('.keeper', all => all.length), T.SPORTS[sport].keeper ? 1 : 0, `${game}: in goal`);
    if (engine === 'chromium') { const pdf = (await p.pdf({ format: 'A4' })).toString('latin1'); same((pdf.match(/\/Type\s*\/Page\b/g) || []).length, 1, `${game}: pages`); }
    const [file] = await Promise.all([p.waitForEvent('download'), p.evaluate(() => { Object.defineProperty(navigator, 'canShare', { value: undefined }); document.querySelector('#picture').click(); })]); assert(fs.statSync(await file.path()).size > 30000, `${game}: the picture`);
    await p.evaluate(() => { navigator.share = async x => { window.sent = x.url; }; }); await p.click('#share'); await p.click('#with-names'); await p.waitForFunction(() => window.sent); const link = await p.evaluate(() => window.sent);
    const other = await open(b, [390, 664], link.slice(link.indexOf('/match-day/'))); same([(await other.p.textContent('#shared-title')).startsWith(title), await other.p.$$eval('#shared-men > div', all => all.length), await other.p.$$eval('#shared-court svg:not([hidden])', all => all.map(e => e.dataset.sport))], [true, n, [sport]], `${game}: the link`); same(await other.p.evaluate(() => localStorage.getItem('courtdraw_match_day_sports')), null, 'a link changes nothing here');
    assert(!p.errors.length && !other.p.errors.length, [...p.errors, ...other.p.errors].join()); await other.ctx.close(); await ctx.close();
  } }));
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
