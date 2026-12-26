// Match Day, /match-day/: the list of players and the line-up. First the rules
// without a page (match-day/teams.mjs), then the real page in Chromium and
// WebKit: tapping, dragging, undo, reload, small phones and large text.
// Who plays when is in tests/match-day-plan.mjs.
//
// Run: node tests/match-day.mjs [part of a test name]

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { GAMES, MOST, fresh, isState, parseNames, setFormation, setGame, setText, setTime, swap } from '../match-day/teams.mjs';
import { files } from '../scripts/match-day-page.mjs';
import { FORMATIONS } from '../src/sports-config.js';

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
    assert(spots.length === parseInt(game, 10), `${game} ${name}: ${spots.length}`);
    if (sport === 'football') { assert(spots[0][0] === 'GK' && spots.slice(1).every(p => p[0] !== 'GK'), `${name}: the goalkeeper`); same(name.split('-').reduce((a, x) => a + +x, 1), spots.length, name); }
  }
  const board = Object.fromEntries(FORMATIONS.football_full.map(f => [f.id, f.tokens.filter(t => t.team === 'blue').map(t => [t.label, Math.round(t.pct[0] * 1000), Math.round(t.pct[1] * 600)])]));
  same(GAMES['11v11'].formations, board, '11v11');
  same(GAMES['5v5'].formations[''], FORMATIONS.basketball_half.find(f => f.id === 'man').tokens.filter(t => t.team === 'blue').map(t => [t.label, Math.round(t.pct[0] * 1000), Math.round(t.pct[1] * 600)]), 'basketball');
});

// ── The file ─────────────────────────────────────────────────────────────────
test('the page is up to date, with noindex, and nothing leads to it yet', () => {
  for (const [file, text] of files(ROOT)) assert(read(file) === text, `${file} is old: run node scripts/match-day-page.mjs`);
  const page = read('match-day/index.html');
  assert(/<meta name="robots" content="noindex"/.test(page), 'no noindex'); assert(!/data-meta/.test(page.match(/<script src="\/src\/privacy-choice[^>]*>/)[0]), 'the pixel');
  const all = execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard'], { cwd: ROOT, encoding: 'utf8' }).split('\n').filter(f => /\.(html|xml|txt|toml|js|mjs|json)$/.test(f) && !/^(match-day\/|tests\/|scripts\/match-day-page|node_modules\/)/.test(f) && fs.existsSync(path.join(ROOT, f)));
  same(all.filter(f => /\/match-day(?![\w-])/.test(read(f))), [], 'files with its address');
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
  await p.selectOption('#formation', '3-3-2'); await p.click('.steps [data-go="match"]');
  await p.check('[value="11v11"]'); await p.check('[value="basketball"]');
  await p.fill('#names', ''); same(await p.textContent('#count'), '0', 'the list is deleted');
  await p.reload(); same(await p.inputValue('#names'), '', 'after a reload');
  await undo(); same([await p.inputValue('#names'), await p.textContent('#count')], [TWELVE.join('\n'), '12'], 'the list is back'); same(await say(p), 'Undone: the list of players.', 'what it says');
  await undo(); assert(await p.isChecked('[value="11v11"]') && (await court(p)).length === 11, 'the sport');
  await undo(); assert(await p.isChecked('[value="9v9"]'), 'the number of players'); same([await p.inputValue('#formation'), await court(p)], ['3-3-2', swapped], 'as before');
  await undo(); same(await p.inputValue('#formation'), '3-2-3', 'the formation');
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

const LONG = ['Bartholomew', '10 Maximiliana', ...TWELVE.slice(2), 'Christopher', 'Anastasia', 'Leo', 'Leo'];
test('small phones and large text: nothing too wide, nothing on top of each other, everything large enough for a finger', async b => {
  for (const [size, text] of [[[320, 568], 16], [[320, 568], 24], [[320, 568], 32], [[390, 844], 16], [[390, 844], 32], [[844, 390], 16], [[1280, 800], 16]]) {
    const { ctx, p } = await open(b, size, { storage: size[0] === 320 && text === 16 ? {} : NO }); await p.addStyleTag({ content: `html{font-size:${text}px}` }); await p.fill('#names', LONG.join('\n'));
    const look = where => p.evaluate(where => {
      const box = e => e.getBoundingClientRect(), seen = [...document.querySelectorAll('body button, body select, body textarea, .choice label, header a, footer a')].filter(e => box(e).width && !e.closest('#pc-bar'));
      const cut = seen.filter(e => !e.closest('#men, #bench') && (e.scrollWidth > e.clientWidth + 1 || box(e).left < 0 || box(e).right > innerWidth)).map(e => e.textContent.slice(0, 20));
      const small = seen.filter(e => box(e).height < 44 || box(e).width < 44).map(e => `${e.textContent.slice(0, 20)} ${Math.round(box(e).width)}x${Math.round(box(e).height)}`);
      const men = [...document.querySelectorAll('#men button')].filter(e => box(e).width).map(e => ({ is: e.textContent, ...Object.fromEntries(['left', 'right', 'top', 'bottom'].map(k => [k, Math[k === 'left' || k === 'top' ? 'min' : 'max'](box(e.firstChild)[k], box(e.lastChild)[k])])) }));
      const over = []; men.forEach((x, i) => men.slice(i + 1).forEach(y => { if (Math.min(x.right, y.right) - Math.max(x.left, y.left) > 1 && Math.min(x.bottom, y.bottom) - Math.max(x.top, y.top) > 1) over.push(`${x.is} and ${y.is}`); }));
      return { where, wide: document.documentElement.scrollWidth - innerWidth, cut, small, over, out: men.filter(m => m.left < 0 || m.right > innerWidth).map(m => m.is) };
    }, where);
    const good = r => same([Math.max(0, r.wide), r.cut, r.small, r.over, r.out], [0, [], [], [], []], `${size} text ${text}, ${r.where}: too wide, cut off, too small, on top of each other, outside`);
    good(await look('match')); if (size[0] < 900) await p.click('#bar .main');
    for (const [game, { formations }] of Object.entries(GAMES)) {
      if (size[0] < 900) await p.click('.steps [data-go="match"]');
      await p.check(`[value="${game === '5v5' ? 'basketball' : 'football'}"]`); if (game !== '5v5') await p.check(`[value="${game}"]`);
      if (size[0] < 900) await p.click('.steps [data-go="line-up"]');
      for (const f of Object.keys(formations)) { if (f) await p.selectOption('#formation', f); good(await look(`${game} ${f}`)); }
    }
    assert(!p.errors.length, p.errors.join()); await ctx.close();
  }
}, 'browser');

test('by keyboard: the bar at the bottom never hides what has the focus', async b => {
  const { ctx, p } = await open(b, [320, 568]); await p.focus('#names'); const seen = [];
  for (let i = 0; i < 9; i++) {
    await p.keyboard.press('Tab');
    const [id, bottom, bar] = await p.evaluate(() => { const e = document.activeElement; return [e.id || e.name || e.getAttribute('aria-label'), e.getBoundingClientRect().bottom, e.closest('#bar') ? 1e9 : document.querySelector('#bar').getBoundingClientRect().top]; });
    seen.push(id); assert(bottom <= bar + 1, `${id} is behind the bar: ${bottom}, ${bar}`);
  }
  for (const id of ['periods', 'More minutes', 'changes', 'keeper', 'again']) assert(seen.includes(id), `Tab does not reach ${id}: ${seen}`); await ctx.close();
}, 'browser');

test('a browser that blocks storage: it works, and says that nothing is kept', async b => {
  const { ctx, p } = await open(b, undefined, { init: () => { Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('no', 'SecurityError'); } }); } });
  assert(await p.isVisible('#not-kept'), 'it says nothing'); await p.fill('#names', 'Leo\nMia'); await p.click('#bar .main'); same((await court(p)).slice(0, 2), ['Leo', 'Mia'], 'the line-up'); await p.click('#undo'); same(await court(p).then(c => c[0]), '', 'undo'); assert(!p.errors.length, p.errors.join()); await ctx.close();
}, 'browser');

test('without a connection, from the second visit on', async (b, engine) => {
  const { ctx, p } = await open(b, undefined, { who: engine }); await p.evaluate(() => navigator.serviceWorker.ready); await p.fill('#names', 'Leo\nMia'); await p.waitForFunction(() => navigator.serviceWorker.controller); await p.reload();
  await p.waitForFunction(async () => !!await caches.match('/match-day/')); down.add(engine);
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
  for (const t of run.filter(t => t.only)) try { await t.fn(b, engine); report(1, `${engine}: ${t.name}`); } catch (e) { report(0, `${engine}: ${t.name}`, e); }
  await b.close();
}
srv.close();
console.log(`\n${ran - bad}/${ran} passed`);
process.exit(bad ? 1 : 0);
