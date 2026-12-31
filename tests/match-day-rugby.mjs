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

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const tests = [];
const test = (name, fn, only) => tests.push({ name, fn, only });
function assert(cond, msg) { if (!cond) throw new Error(msg || 'assertion failed'); }
const same = (got, want, what) => assert(JSON.stringify(got) === JSON.stringify(want), `${what}: ${JSON.stringify(got)}, not ${JSON.stringify(want)}`);

const ALL = ['Max', 'Leo', 'Ava', 'Sam', 'Noah', 'Mia', 'Eli', 'Zoe', 'Finn', 'Ruby', 'Jack', 'Isla', 'Theo', 'Lily', 'Oscar', 'Emma', 'Hugo', 'Ella', 'Alexander', 'Charlotte', 'Benjamin', 'Tom', 'Kim', 'Bo'];
const measure = (text, size, bold) => [...text].length * size * (bold ? 0.6 : 0.55);      // a little wider than Helvetica
const court = () => { const [, box, inside] = read('match-day/index.html').match(/<svg data-sport="rugby_union" viewBox="([^"]+)"[^>]*>(.*?)<\/svg>/); return { box: box.split(' ').map(Number), inside }; };
const SIZES = { rugby_15: 15, rugby_10: 10, rugby_7: 7 };
// ticks: the names with a tick, or how many of the last ones in the list.
const team = (count, ticks = [], { game = 'rugby_15', time = {}, free = false } = {}) => {
  let s = T.setTime(T.setText(T.setGame(T.fresh(), game), ALL.slice(0, count).join('\n')), time);
  for (const name of typeof ticks === 'number' ? ALL.slice(count - ticks, count) : ticks) s = T.setTrained(s, name, true);
  return free ? T.setUncontested(s, true) : s;
};
// The rule itself, for a state and its whole plan: nobody without a tick in front, a place
// stays empty there only when nobody who is there has one, and nobody is there twice.
const holds = (s, what) => {
  assert(T.isState(s), `${what}: no state`); if (s.uncontested) return;
  for (const [b, x] of [{ court: s.court, bench: s.bench }, ...schedule(s).blocks].entries()) {
    const front = x.court.slice(0, 3), on = x.court.filter(Boolean), out = [...x.court.slice(3).filter(Boolean), ...x.bench]; assert(new Set([...on, ...x.bench]).size === on.length + x.bench.length, `${what}, ${b}: somebody twice`);
    for (const n of front) assert(n === null || T.isTrained(s, n), `${what}, ${b}: ${n} in the front row without a tick`); if (front.includes(null)) assert(!out.some(n => T.isTrained(s, n)), `${what}, ${b}: empty, but ${out.find(n => T.isTrained(s, n))} is there`);
    assert(!x.court.slice(3).includes(null) || !x.bench.length, `${what}, ${b}: an empty place behind the front row`);
  }
};

test('the places: 15 near the ones of the board, 1 to 10 and 1 to 7, the front row first', () => {
  const board = createRequire(import.meta.url)('../src/sports-config.js').getDefaultTokens('rugby_union').filter(t => t.team === 'blue');
  for (const [pos, x, y] of T.spotsOf(team(15))) { const b = board.find(t => t.label === pos).pct; assert(Math.hypot(x - b[0] * 1000, y - b[1] * 600) < 20, pos); }
  for (const [game, n] of Object.entries(SIZES)) { same(T.spotsOf({ game, formation: '' }).map(x => x[0]), Array.from({ length: n }, (_, i) => `${i + 1}`), game); same(T.linesOf({ game, formation: '' }).map(l => l === 'F'), Array.from({ length: n }, (_, i) => i < 3), `${game}: the line`); }
});

test('no tick comes from the app: a new team has none, and three places are empty', () => {
  for (const game of Object.keys(SIZES)) { const s = team(20, [], { game }); same([s.trained, s.uncontested, s.court.slice(0, 3), s.court.slice(3).includes(null), s.bench.length], [undefined, undefined, [null, null, null], false, 20 - SIZES[game] + 3], game); holds(s, game); same(schedule(s).words[0], 'Front row: 3 trained players are missing. Those places stay empty.', 'the words'); }
});

test('every squad, every number of ticks: the front row holds in every block, and the minutes are fair', () => {
  for (const [game, size] of Object.entries(SIZES)) for (let n = 1; n <= 24; n++) for (const k of new Set([0, 1, 2, 3, 4, 5, 6, 9, n].filter(k => k <= n))) {
    const s = team(n, k, { game }), what = `${game}, ${n} players, ${k} ticks`, { blocks, players } = schedule(s); holds(s, what); same(blocks.map(b => b.court.slice(0, 3).filter(x => x === null).length), blocks.map(() => Math.max(0, 3 - k)), `${what}: empty in front`);
    for (const group of [players.filter(p => T.isTrained(s, p.name)), players.filter(p => !T.isTrained(s, p.name))]) if (group.length) { const all = group.map(p => p.total); assert(Math.max(...all) - Math.min(...all) <= s.minutes / (s.changes + 1), `${what}: ${all}`); }
    same(blocks[0].court, s.court, `${what}: the start is the line-up`); assert(blocks.every(b => b.court.filter(Boolean).length === Math.min(size - Math.max(0, 3 - k), n)), `${what}: a place is not used`);
  }
});

test('late, early and not twice: the front row holds also then, and the app says from when somebody is missing', () => {
  let seed = 11; const pick = n => { seed = (seed * 48271) % 2147483647; return seed % n; };
  for (let i = 0; i < 250; i++) {
    const game = Object.keys(SIZES)[pick(3)], n = SIZES[game] + pick(25 - SIZES[game]); let s = team(n, pick(7), { game }); const part = s.minutes / (s.changes + 1);
    for (let j = pick(6); j > 0; j--) { const from = pick(3); s = T.setNote(s, s.names[pick(3) ? n - 1 - pick(Math.min(n, 6)) : pick(n)], [{ from: from * part }, { to: (from + 1) * part }, { noDouble: true }][pick(3)]); } holds(s, `${i}: ${game}, ${n}, ${T.trainedOf(s)} ${JSON.stringify(s.notes)}`);
  }
  const s = T.setNote(team(18, ['Leo', 'Sam', 'Mia']), 'Mia', { to: 25 }); same(schedule(s).words, ["Front row: 1 trained player is missing from 25'. That place stays empty."], 'early'); same(schedule(T.setNote(team(18, ['Leo', 'Sam', 'Mia']), 'Mia', { from: 25 })).words[0], 'Front row: 1 trained player is missing at the start. That place stays empty.', 'late');
});

test('a swap that puts somebody without a tick in front, or leaves an empty place there, changes nothing', () => {
  const s = team(18, ['Leo', 'Sam', 'Mia', 'Eli']), tried = { yes: 0, no: 0 }; same(s.court.slice(0, 3), ['Leo', 'Sam', 'Mia'], 'the start');
  for (let b = 0; b < blocksOf(s); b++) { const x = schedule(s).blocks[b], all = [...x.court.map((name, court) => [name, { court }]), ...x.bench.map((name, bench) => [name, { bench }])]; for (const [one, a] of all) for (const [two, z] of all) if (one !== two) {
    const next = swapInBlock(s, b, a, z), inFront = at => 'court' in at && at.court < 3, wrong = (inFront(a) && !T.isTrained(s, two)) || (inFront(z) && !T.isTrained(s, one)); same(next === s, wrong, `block ${b}: ${one} and ${two}`); if (!wrong) holds(next, `block ${b}: ${one} and ${two}`); tried[wrong ? 'no' : 'yes']++; } }
  assert(tried.yes > 500 && tried.no > 200, JSON.stringify(tried)); const changed = [...s.court]; [changed[0], changed[3]] = [changed[3], changed[0]]; same(T.refusal(s, changed, s.bench), `Not possible: ${s.court[3]} has no tick for the front row.`, 'the reason');
  const two = team(18, ['Leo', 'Sam']), gone = [...two.court]; [gone[0], gone[2]] = [gone[2], gone[0]]; same([T.refusal(two, gone, two.bench), T.isState({ ...two, court: gone })], ['', true], 'the two in other places of the front row'); [gone[1], gone[5]] = [null, 'Sam']; same(T.refusal(two, gone, two.bench), 'Not possible: Sam is needed in the front row.', 'an empty place');
});

test('a tick stays only with the same name: not after a correction, a new list, or one of two Leos less', () => {
  const s = team(16, ['Leo', 'Sam', 'Mia']), text = (from, to) => T.setText(s, s.text.replace(from, to)); same(text('Eli', 'Elias').trained, ['Leo', 'Sam', 'Mia'], 'another name corrected'); for (const [from, to] of [['Leo', 'Leon'], ['Leo', 'Tom'], ['Leo\n', '']]) { const x = text(from, to); same(x.trained, ['Sam', 'Mia'], `${from} is ${to}`); holds(x, to); same(x.court.slice(0, 3).filter(Boolean).sort(), ['Mia', 'Sam'], 'the front row'); }
  let two = T.setText(T.setGame(T.fresh(), 'rugby_15'), ['Leo', 'Leo', ...ALL.slice(2, 16)].join('\n')); two = T.setTrained(two, 'Leo', true); same(T.setText(two, two.text.replace('Leo\n', '')).trained, undefined, 'one Leo less: nobody knows which'); two = T.setTrained(T.setTrained(two, 'Leo', false), 'Leo (2)', true); same([two.trained, T.setText(two, two.text.replace('Leo\n', '')).trained], [['Leo (2)'], undefined], 'the other one');
  same(T.setText(T.setText(s, ''), s.text).trained, undefined, 'the list deleted and typed again'); same(T.setGame(T.setGame(s, '9v9'), 'rugby_15').trained, undefined, 'after another sport'); same(T.setGame(s, 'rugby_7').trained, ['Leo', 'Sam', 'Mia'], 'the same team with seven');
  const edit = swapInBlock(s, 1, { court: 8 }, { court: 9 }), without = settle(edit, T.setTrained(edit, 'Leo', false)); same([edit.edits.length, without.edits.length, without.remade], [1, 0, true], 'a tick less makes the plan again'); holds(without, 'a tick less');
});

test('ticks on and off in any order, sizes and names changed: the state always holds', () => {
  let seed = 5, s = team(17); const pick = n => { seed = (seed * 48271) % 2147483647; return seed % n; };
  for (let i = 0; i < 500; i++) {
    const before = s, name = s.names[pick(s.names.length)], what = pick(8);
    if (what < 4) s = T.setTrained(s, name, !T.isTrained(s, name)); else if (what === 4) s = T.setGame(s, Object.keys(SIZES)[pick(3)]); else if (what === 5) s = T.setText(s, ALL.slice(0, 5 + pick(19)).join('\n')); else if (what === 6) s = T.setUncontested(s, !s.uncontested); else s = swapInBlock(s, pick(2), { court: pick(5) }, { court: 5 + pick(2) });
    s = settle(before, s); holds(s, `step ${i}, ${what}`); same([...s.court.filter(Boolean), ...s.bench].sort(), [...s.names].sort(), `step ${i}: everybody`);
    if (what > 3) assert(T.trainedOf(s).every(n => T.isTrained(before, n)), `step ${i}: a tick from nowhere`);
  }
});

test('uncontested scrums: off at the start, then anybody may stand in front, and it is on the sheet and in the link', () => {
  const s = team(18, [], { free: true }), x = sheetOf(s); same([s.court.includes(null), schedule(s).words, x.uncontested, unpack(pack(x)).uncontested, unpack(pack(sheetOf(team(18)))).uncontested], [false, [], true, true, undefined], 'on'); same(T.setUncontested(s, false).court.slice(0, 3), [null, null, null], 'off again');
  const words = s => drawSheet(sheetOf(s), court(), measure).join('').replace(/<\/text>/g, '\n').replace(/<[^>]*>/g, ''); assert(words(s).includes('Uncontested scrums.') && !words(team(18)).includes('Uncontested'), 'on the sheet'); same([T.setGame(s, '9v9').uncontested, T.isState(T.setGame(s, '9v9'))], [undefined, true], 'football');
});

test('an empty place in the front row is said in words on the sheet and to who opens the link', () => {
  const text = s => drawSheet(unpack(pack(sheetOf(s))), court(), measure).join('').replace(/<\/text>/g, ' ').replace(/<[^>]*>/g, '').replace(/&#39;/g, "'").replace(/\s+/g, ' ');
  for (const game of Object.keys(SIZES)) for (const [k, words] of [[0, '3 trained players are'], [1, '2 trained players are'], [2, '1 trained player is']]) assert(text(team(16, k, { game })).includes(`Front row: ${words} missing. Bench`), `${game}, ${k}: ${text(team(16, k, { game })).slice(-500)}`);
  // Nothing written on the right side goes over the edge of the paper.
  for (const s of [team(16, 0), team(16, 2), T.setNote(team(18, ['Leo', 'Sam', 'Mia']), 'Mia', { to: 25 })]) for (const [, at, words] of drawSheet(sheetOf(s), court(), measure).join('').matchAll(/<text ([^>]*)>(.*?)<\/text>/g)) { const x = +/x="([\d.]+)"/.exec(at)[1], size = +/font-size="([\d.]+)"/.exec(at)[1]; if (/Front row:|missing/.test(words)) assert(x + measure(words, size, /font-weight/.test(at)) <= PAPER.width, `over the edge: ${words}`); }
  assert(text(T.setNote(team(18, ['Leo', 'Sam', 'Mia']), 'Mia', { to: 25 })).includes("Front row: 1 trained player is missing from 25'. Bench"), 'from half-time'); for (const s of [team(16, 3), team(16, 0, { free: true }), T.setGame(team(3), '9v9')]) assert(!text(s).includes('Front row'), 'nobody is missing');
});

test('the ticks are on the own sheet and go to the app, but never into a shared link', () => {
  for (const game of Object.keys(SIZES)) for (const k of [0, 2, 4]) for (const free of [false, true]) {
    const s = team(16, k, { game, free }), x = sheetOf(s), link = pack(x), there = unpack(link), what = `${game} ${k} ${free}`; same([pack(there), there.trained, there.courts], [link, undefined, x.courts], what); same(relabel(x, withoutNames(x.names)).trained, undefined, `${what}: initials`); assert(!readSheet(there).players.some(p => p.notes.length), `${what}: a note`); same(readSheet(x).players.filter(p => p.notes.includes('front row')).length, k, `${what}: own sheet`);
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
  assert(!/\d/.test(box.replace('Check who can play 1, 2 and 3.', '')) && !/World Rugby|RFU|England|Half Game|\bsafe|\blaws?\b/i.test(page.replace(/<style[\s\S]*?<\/style>/g, '').replace(/env\(safe[^)]*\)/g, '')), 'a word that must not be there');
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

const V = '/match-day/?sport=rugby-union', list = n => ALL.slice(0, n).join('\n'), tick = async (p, ...names) => { for (const n of names) await p.check(`#trained input[value="${n}"]`); }, front = p => p.$$eval('#men button', all => all.slice(0, 3).map(e => e.lastChild.textContent));
const step = async (p, to) => { await p.click(`nav [data-go="${to}"]`); await p.waitForFunction(() => document.querySelector('#making').hidden); };

test('step 1: ticks, what is missing, uncontested scrums, undo and reload', async b => {
  const { ctx, p } = await open(b, [390, 664], V); assert(await p.isVisible('#front-box') && !await p.$('#trained input'), 'before the players'); await p.fill('#names', list(18)); same([await p.$$eval('#trained input', all => all.filter(e => e.checked).length), await p.isChecked('#uncontested'), /^Front row: 3 trained players are missing\./.test(await p.textContent('#about-front'))], [0, false, true], 'nothing is ticked'); same([await p.textContent('#who-front'), await p.isVisible('#who-front'), await p.getAttribute('#trained', 'aria-describedby')], ['Check who can play 1, 2 and 3.', true, 'who-front about-front'], 'the line beside the ticks'); await p.check('#uncontested'); assert(!await p.isVisible('#who-front'), 'with uncontested scrums'); await p.click('#undo');
  await tick(p, 'Leo', 'Sam'); same(await p.textContent('#say'), 'Sam: ticked. Front row: 1 trained player is missing.', 'two'); await tick(p, 'Mia'); same(await p.textContent('#say'), 'Mia: ticked. 3 players are ticked.', 'three'); await p.click('#undo'); assert(!await p.isChecked('#trained input[value="Mia"]'), 'undo'); await p.reload(); same(await p.$$eval('#trained input', all => all.filter(e => e.checked).map(e => e.value)), ['Leo', 'Sam'], 'after a reload');
  await p.check('#uncontested'); assert(!await p.isVisible('#trained') && await p.isVisible('#about-uncontested'), 'uncontested'); await step(p, 'line-up'); assert(!(await front(p)).includes(''), 'everybody may stand there'); await step(p, 'match'); await p.uncheck('#uncontested'); await step(p, 'line-up'); same([await front(p), await p.textContent('#say')], [['Leo', 'Sam', ''], 'Front row: 1 trained player is missing.'], 'contested again'); assert(!p.errors.length, p.errors.join()); await ctx.close();
}, 'browser');

test('a swap by hand is refused with the reason, by tap, by drag, and in the plan', async b => {
  const { ctx, p } = await open(b, [390, 844], V); await p.fill('#names', list(18)); await tick(p, 'Leo', 'Sam', 'Mia'); await step(p, 'line-up'); const men = i => p.locator('#men button').nth(i), name = await men(3).locator('b').textContent(), before = await front(p);
  await men(3).click(); await men(0).click(); same([await p.textContent('#say'), await front(p)], [`Not possible: ${name} has no tick for the front row.`, before], 'by tap'); const [a, z] = [await men(3).boundingBox(), await men(1).boundingBox()]; await p.mouse.move(a.x + 20, a.y + 20); await p.mouse.down(); await p.mouse.move(z.x + 30, z.y + 30, { steps: 6 }); await p.mouse.up(); same([await p.textContent('#say'), await front(p)], [`Not possible: ${name} has no tick for the front row.`, before], 'by drag');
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
  for (const [s, words] of [[team(16, 2), 'Front row: 1 trained player is missing. Bench: '], [team(16, 0, { free: true }), 'Uncontested scrums. Bench: '], [team(16, 3), 'Bench: ']]) { const { ctx, p } = await open(b, [320, 568], `/match-day/#m=${pack(sheetOf(s))}`), text = await p.textContent('#shared-bench'); assert(text.startsWith(words), text); assert(!p.errors.length, p.errors.join()); await ctx.close(); }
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
  for (const t of run.filter(t => t.only)) try { await t.fn(b, engine); report(1, `${engine}: ${t.name}`); } catch (e) { report(0, `${engine}: ${t.name}`, e); }
  await b.close();
}
srv.close();
console.log(`\n${ran - bad}/${ran} passed`);
process.exit(bad ? 1 : 0);
