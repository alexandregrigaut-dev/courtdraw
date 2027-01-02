// Match Day, /match-day/: the sheet on paper, as a picture and as a link, the way
// to the board, ?sport= and what is counted. First the link and the drawing
// without a page, then the real page in Chromium and WebKit.
//
// Run: node tests/match-day-sheet.mjs [part of a test name]

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { GAMES, SPORTS, MOST, fresh, setFormation, setGame, setNote, setText, setTime } from '../match-day/teams.mjs';
import { possibleChanges } from '../match-day/plan.mjs';
import { schedule, swapInBlock } from '../match-day/schedule.mjs';
import { PAPER, asSvg, clubOf, drawSheet, pack, readSheet, relabel, sheetOf, unpack, withoutNames } from '../match-day/sheet.mjs';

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
const sorted = x => JSON.stringify(x, (k, v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort()) : v));
const same = (got, want, what) => assert(sorted(got) === sorted(want), `${what}: ${sorted(got)}, not ${sorted(want)}`);

const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png' };
const srv = http.createServer((q, r) => {
  let p = decodeURIComponent(new URL(q.url, 'http://x').pathname); if (p.endsWith('/')) p += 'index.html';
  if (p === '/app') { r.writeHead(200, { 'content-type': 'text/html' }); return r.end('<title>board</title>'); }
  const f = path.join(ROOT, p);
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'text/plain' }); fs.createReadStream(f).pipe(r);
});
await new Promise(r => srv.listen(0, '127.0.0.1', r));
const BASE = `http://127.0.0.1:${srv.address().port}`;
const ALL = ['Max', 'Leo', 'Ava', 'Sam', 'Noah', 'Mia', 'Eli', 'Zoe', 'Finn', 'Ruby', 'Jack', 'Isla', 'Theo', 'Lily', 'Oscar', 'Emma', 'Hugo', 'Ella', 'Alexander', 'Charlotte', 'Benjamin', 'Tom', 'Kim', 'Bo'];
const team = (game, count, [periods, minutes, changes], names = ALL) => setTime(setText(setGame(fresh(), game), names.slice(0, count).join('\n')), { periods, minutes, changes });
const page = read('match-day/index.html'), court = sport => { const [, box, inside] = page.match(new RegExp(`<svg data-sport="${sport}" viewBox="([^"]+)"[^>]*>(.*?)</svg>`)); return { box: box.split(' ').map(Number), inside }; };
const measure = (text, size, bold) => [...text].length * size * (bold ? 0.6 : 0.55);      // a little wider than Helvetica
const drawn = x => drawSheet(x, court(GAMES[x.game].sport), measure);
const texts = svg => [...svg.matchAll(/<text(?: xml:space="preserve")? x="([-\d.]+)" y="([-\d.]+)" font-size="([\d.]+)"([^>]*)>([^<]*)</g)].map(([, x, y, size, more, text]) => ({ x: +x, y: +y, size: +size, bold: /700/.test(more), end: /end"/.test(more), middle: /middle/.test(more), text }));

// ── The link ─────────────────────────────────────────────────────────────────
test('a link gives back the same sheet: every game, late players, edits, empty spots, odd names', () => {
  let seed = 7; const pick = n => { seed = (seed * 48271) % 2147483647; return seed % n; };
  for (let i = 0; i < 150; i++) {
    const game = Object.keys(GAMES)[i % Object.keys(GAMES).length], count = 1 + pick(MOST), periods = 1 + pick(4), minutes = 4 + pick(40), can = possibleChanges(periods, minutes);
    let s = team(game, count, [periods, minutes, can[pick(can.length)]], pick(3) ? ALL : ['7 Zoé', 'Árpád', '李雷', '👟 Bo', 'O\'Neil', 'Leo', 'Leo', '<b>', ...ALL]);
    { const all = Object.keys(GAMES[game].formations); s = setFormation(s, all[pick(all.length)]); }
    if (pick(2)) s = setNote(s, s.names[pick(s.names.length)], { from: s.minutes / (s.changes + 1) }); if (pick(2)) s = setNote(s, s.names[pick(s.names.length)], { to: s.minutes });
    const blocks = schedule(s).blocks; if (blocks.length > 1 && blocks[1].bench.length) s = swapInBlock(s, 1, { court: 1 }, { bench: 0 });
    const x = sheetOf(s); same(unpack(pack(x)), x, `${game}, ${count} players`); if (!x.lines) same(x.courts, schedule(s).blocks.map(b => b.court), 'what the coach saw'); else same(readSheet(x).blocks.map(b => b.court), schedule(s).blocks.slice(0, readSheet(x).blocks.length).map(b => b.court), 'the lines the coach saw');
    const short = relabel(x, withoutNames(x.names)); same(unpack(pack(short)), short, 'without names'); same(readSheet(short).players.map(p => p.total), readSheet(x).players.map(p => p.total), 'the same minutes');
  }
});
test('18 players and 8 blocks: short enough for every messenger, in letters they leave alone', () => {
  const x = sheetOf(team('11v11', 18, [4, 20, 1])); same(x.courts.length, 8, 'blocks'); const long = `https://courtdraw.app/match-day/#m=${pack(x)}`, short = `https://courtdraw.app/match-day/#m=${pack(relabel(x, withoutNames(x.names)))}`;
  assert(short.length < 200 && long.length < 260, `${short.length} and ${long.length}`); for (const l of [short, long]) assert(/#m=[\w-]+[a-z0-9]$/.test(l), l);
  const most = sheetOf(team('11v11', 24, [4, 40, 3], Array.from({ length: 24 }, (_, i) => `${i}${'Maximilian-Alexander Montgomery'}`.slice(0, 30)))); assert(pack(most).length < 1500, `the longest: ${pack(most).length}`); same(unpack(pack(most)), most, 'the longest');
});
test('a link from today opens the same sheet for ever', () => {
  const x = unpack('FAnkwAAiGQpjoAkQyKWdAEhGVSzIAkQykWdAEhGoizIAkIlFWY5uFJgUghSmFJwUmhSKFLQUjBSkFJQUkgpw');
  same([x.game, x.formation, x.periods, x.minutes, x.changes, x.names.join(' '), x.courts[0].join(' ')], ['9v9', '3-2-3', 2, 30, 2, '7 L A S N M E Z F R J I', '7 L A S N M E Z F'], 'the sheet');
  same(Object.entries(GAMES).map(([g, { formations }]) => `${g}: ${Object.keys(formations).join(' ')}`), ['5v5: ', '7v7: 2-3-1 3-2-1 2-2-2 2-1-2-1', '9v9: 3-2-3 3-3-2 3-4-1 2-4-2', '11v11: 4-3-3 4-4-2 4-2-3-1 3-5-2 4-1-4-1 5-3-2', 'football_5v5: 1-2-1 2-2 2-1-1', 'futsal: 1-2-1 2-2 1-3 3-1', 'handball: ', 'netball: ', 'hockey_11v11: 4-3-3 4-4-2 3-4-3 3-3-3-1', 'hockey_7v7: 2-3-1 3-2-1 2-2-2', 'lacrosse: ', 'water_polo: ', 'floorball: ', 'volleyball: ', 'volleyball_4v4: Diamond Square', 'ice_hockey: ', 'rugby_15: ', 'rugby_10: ', 'rugby_7: '], 'new ones go to the end');
});
test('a link that is cut short, changed or made up opens nothing', () => {
  const good = pack(sheetOf(team('9v9', 12, [2, 30, 2])));
  for (let i = 0; i < good.length; i++) { assert(unpack(good.slice(0, i)) === null, `cut at ${i}`); assert(unpack(good.slice(0, i) + (good[i] === 'A' ? 'B' : 'A') + good.slice(i + 1)) === null, `changed at ${i}`); }
  for (const bad of ['', 'x', '%', 'A'.repeat(5000), `${good} `, `${good}.`, '<script>']) assert(unpack(bad) === null, bad);
  // With the right two letters at the end, but nonsense inside.
  const sum = text => { let h = 7; for (const c of text) h = (h * 31 + c.charCodeAt(0)) % 1296; return h.toString(36).padStart(2, '0'); }; let seed = 3, opened = 0;
  for (let i = 0; i < 4000; i++) { let text = good.slice(0, -2); for (let k = 0; k < 1 + i % 3; k++) { seed = (seed * 48271) % 2147483647; const at = seed % text.length; text = text.slice(0, at) + 'ABCDEFGHabcdefgh0189-_'[seed % 22] + text.slice(at + 1); } const x = unpack(text + sum(text)); if (x) { opened++; readSheet(x); drawn(x); } }
  assert(opened > 100 && opened < 4000, `${opened} opened`);
});
test('without names: a shirt number or initials, all different, and nothing else of a name', () => {
  same(withoutNames(['7 Leo', 'Mia', 'Max', 'Mary Ann', 'Jean-Luc', '12', '7 Sam', '7', 'zoé', 'O\'Neil', '👟', 'Leo (2)', 'Leo']), ['7', 'Mi', 'Ma', 'MA', 'JL', '12', '7 (2)', '7 (3)', 'Z', 'ON', '?', 'Le', 'Le2'], 'labels');
  same(withoutNames(['Anna', 'Ali', 'Bea', 'Mary Ann', 'Mia Adams', 'Zoé', 'Zara']), ['An', 'Al', 'B', 'MaA', 'MiA', 'Zo', 'Za'], 'two with the same letter');
  // A whole name never goes out, also a short one, and nobody gets the name of another.
  for (const names of [['Al', 'Ali'], ['Bo', 'Bob', 'Ben'], ['Jo', 'Jo Ann', 'JO B'], ['Li', 'Lia', 'Liam', 'li'], ALL]) { const all = withoutNames(names); assert(new Set(all).size === names.length && all.every(l => !names.some(n => n.toLowerCase() === l.toLowerCase())), `${names}: ${all}`); }
});

// ── The drawing ──────────────────────────────────────────────────────────────
test('usual teams: one page, 14 points or more for times and names, nothing outside', () => {
  for (const [game, count, time] of [['9v9', 12, [2, 30, 2]], ['9v9', 14, [2, 30, 2]], ['7v7', 10, [2, 25, 1]], ['7v7', 11, [4, 12, 1]], ['11v11', 16, [2, 40, 1]], ['11v11', 18, [2, 40, 3]], ['11v11', 18, [4, 20, 1]], ['5v5', 9, [4, 8, 1]], ['5v5', 12, [4, 10, 1]], ['5v5', 10, [2, 20, 3]], ['5v5', 8, [4, 6, 1]],
    ...Object.entries(GAMES).slice(4).flatMap(([game, { time, formations }]) => [2, 5].map(more => [game, Object.values(formations)[0].length + more, time])), ['lacrosse', 20, [4, 10, 1]], ['netball', 12, [4, 15, 0]]]) {
    const x = sheetOf(team(game, count, time)), pages = drawn(x), what = `${game}, ${count} players, ${time}`; same(pages.length, 1, what); check(pages, x, what);
  }
});
test('up to 24 players in every sport: names and minutes have 9 points or more, everybody is there, and nothing overlaps', () => {
  for (const [game, { formations, time }] of Object.entries(GAMES)) for (let count = Object.values(formations)[0].length; count <= 24; count += 3) {
    const x = sheetOf(team(game, count, time)), what = `${game}, ${count} players`, pages = drawSheet(x, court(GAMES[game].sport), measure), list = texts(pages[0]), from = list.findIndex(t => /^(Minutes|Sets)/.test(t.text) && t.y > 200), rows = list.slice(from + 1, -1);
    assert(from > 0 && rows.every(t => t.size >= 9), `${what}: ${rows.filter(t => t.size < 9).map(t => `${t.text} ${t.size}`)}`); for (const { name } of readSheet(x).players) assert(rows.some(t => t.text === name || (t.text.endsWith('…') && name.startsWith(t.text.slice(0, -1)))), `${what}: ${name} is missing`);
    for (const a of rows) for (const b of rows) if (a !== b && a.y === b.y && !a.end && b.end && b.x > a.x && !rows.some(c => c.y === a.y && c.x > a.x && c.x < b.x && !c.end)) assert(a.x + measure(a.text, a.size, false) <= b.x - measure(b.text, b.size, b.bold) + 0.5, `${what}: ${a.text} on ${b.text}`);
    const lowest = Math.max(...list.slice(0, from).filter(t => !/ page 2\.$/.test(t.text)).map(t => t.y)); if (list[from].x === 0) assert(lowest < list[from].y - 10, `${what}: the minutes on ${lowest}`);
  }
});
test('on paper there are lines for the team, the opponent and the date, only while it stays one page', () => {
  let without = 0; for (const [game, { formations, time }] of Object.entries(GAMES)) for (const more of [2, 6, 12]) for (const changes of [time[2], SPORTS[GAMES[game].sport].sets ? 1 : 3]) {
    const count = Math.min(24, Object.values(formations)[0].length + more), x = sheetOf(team(game, count, [time[0], time[1], changes])), at = court(GAMES[game].sport), plain = drawSheet(x, at, measure), paper = drawSheet(x, at, measure, { toFill: true }), what = `${game}, ${count} players`; same(paper.length, plain.length, what);
    assert(!plain.join('').includes('Opponent'), 'on the picture'); const there = ['Team', 'Opponent', 'Date'].filter(w => texts(paper[0]).some(t => t.text === w)).length; assert(there === 3 || (there === 0 && same(paper, plain, what) === undefined), what); if (!there) without++; else check(paper, x, what);
  }
  assert(without, 'always there, also on two pages');
});
test('very many changes go on on a second page, never in small type; long names are cut', () => {
  const long = ALL.map((n, i) => `${i} ${n}-Bartholomew Montgomery`);
  for (const [game, count, time, names] of [['11v11', 24, [4, 40, 3]], ['9v9', 24, [4, 20, 3], long], ['5v5', 24, [4, 12, 3], long], ['11v11', 18, [2, 45, 2], long]]) { const x = sheetOf(team(game, count, time, names)); check(drawn(x), x, `${game}, ${count} players`); }
  same(drawn(sheetOf(team('11v11', 11, [2, 40, 1]))).join('').includes('Nobody changes.'), true, 'eleven players'); assert(drawn(sheetOf(team('9v9', 3, [2, 30, 1]))).length === 1, 'three players');
  const late = sheetOf(setNote(team('5v5', 9, [4, 8, 1]), 'Eli', { from: 12, to: 28 })); assert(drawn(late)[0].includes('from Q2 4:00, until Q4 4:00'), 'late and early');
});
// ── A club ── its name and logo in a band along the lower edge, on paper only
const DOT = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAoAAAAFCAIAAADzBuo/AAAAFElEQVR4nGOU9bvBgBsw4ZGjtTQAw/IBTUsfZvkAAAAASUVORK5CYII=', CLUB = { uid: 'u1', clubName: 'Riverside Sports Club', logoUrl: DOT };
test('a club: the usual teams still have one page, and the band covers nothing', () => {
  const club = clubOf(CLUB), edge = PAPER.height - 28;
  for (const [game, { formations, time }] of Object.entries(GAMES)) for (const more of [2, 5]) for (const toFill of [false, true]) {
    const count = Object.values(formations)[0].length + more, x = sheetOf(team(game, count, time)), pages = drawSheet(x, court(GAMES[game].sport), measure, { club, toFill }), what = `${game}, ${count} players`; same(pages.length, 1, what);
    const [sheet, band] = pages[0].split('<g class="club">'); check([sheet], x, what); same(texts(band).map(t => t.text), ['Riverside Sports Club'], what); assert(band.includes(`href="${DOT}"`), 'the logo');
    for (const t of texts(sheet)) assert(t.y <= edge, `${what}: "${t.text}" on ${t.y}`); for (const [, y] of sheet.matchAll(/<path d="M[-\d.]+ ([\d.]+)H/g)) assert(+y <= edge, `${what}: a line on ${y}`);
  }
  const long = drawSheet(sheetOf(team('11v11', 24, [4, 40, 3])), court('football'), measure, { club }); assert(long.length > 1 && long.every(p => p.split('<g class="club">').length === 2), 'on every page');
  const name = texts(drawSheet(sheetOf(team('9v9', 12, [2, 30, 2])), court('football'), measure, { club: clubOf({ ...CLUB, clubName: 'The Very Long Name of a Sports Club '.repeat(4) }) })[0].split('<g class="club">')[1])[0].text; assert(name.endsWith('…') && measure(name, 12, true) < PAPER.width - 150, name);
});
test('a club: only what the board keeps for an account counts, nothing is fetched, and a name is never code', () => {
  for (const look of [null, undefined, 7, {}, [], { ...CLUB, uid: '' }, { uid: 'u1' }, { uid: 'u1', clubName: '  ', logoUrl: null }, { uid: 'u1', clubName: 5, logoUrl: 'https://example.com/a.png' }]) same(clubOf(look), null, JSON.stringify(look));
  for (const logoUrl of ['https://example.com/a.png', '//example.com/a.png', 'data:text/html;base64,AAAA', `${DOT}" onload="x`, 'javascript:x', 5]) same(clubOf({ ...CLUB, logoUrl }), { name: 'Riverside Sports Club', logo: '' }, String(logoUrl));
  const x = sheetOf(team('9v9', 12, [2, 30, 2])), band = drawSheet(x, court('football'), measure, { club: clubOf({ uid: 'u1', clubName: '<img src=x onerror=1>' }) })[0].split('<g class="club">')[1]; assert(!/<img|<image/.test(band), band);
  same(drawSheet(x, court('football'), measure, { club: null }), drawn(x), 'without a club');
});
function check(pages, x, what) {
  const { blocks } = readSheet(x), side = PAPER.width - 190, all = pages.map(texts);
  all.forEach((list, i) => { for (const t of list) { const wide = measure(t.text, t.size, t.bold); assert(t.y <= PAPER.height && t.y > 0 && t.x >= 0 && (t.end || t.x + (t.middle ? wide / 2 : wide) <= PAPER.width + 1), `${what}: "${t.text}" is outside: ${JSON.stringify(t)}`); } });
  // A time or name of the changes: left of the start, below the headings.
  // With many players the minutes stand below everything, from one side to the other.
  const below = pages.map((_, i) => all[i].find(t => /^(Minutes|Sets \(|Sets$)/.test(t.text) && t.x === 0 && t.y > 90)?.y ?? PAPER.height);
  const changes = all.flatMap((list, i) => list.filter(t => t.y > (list.some(o => o.text === 'Opponent') ? 76 : 50) && t.y < Math.min(below[i], PAPER.height - 16) && (i || t.x < side)));
  for (const b of blocks.slice(1)) for (const part of b.time.filter(Boolean)) if (pages[0].includes('IN<')) assert(changes.some(t => t.size >= 14 && t.text === part.replace("'", '&#39;')), `${what}: ${part}`);
  const small = changes.filter(t => t.size < 14 && !/^(IN|OUT|MOVE|ON|BENCH|,| [A-Z]{1,3}\d?,?| \d{1,2},?)$/.test(t.text)); assert(!small.length, `${what}: small: ${small.map(t => t.text)}`);
  if (pages.length === 1) for (const t of changes) assert(t.x + measure(t.text, t.size, t.bold) <= side - 5, `${what}: "${t.text}" runs into the court`);
}
test('black and white, and a name is never code', () => {
  const x = sheetOf(team('9v9', 12, [2, 30, 2], ['<img src=x onerror=1>', '"&\'', 'a\u0007b', ...ALL])), svg = asSvg(drawn(x), 'Match Day', { margin: 20, scale: 2 });
  same([...new Set([...svg.matchAll(/(?:fill|stroke)="([^"]+)"/g)].map(m => m[1]))].sort(), ['#000', '#fff', 'none'], 'the colors'); assert(!/<img|\u0007|onerror=1>/.test(svg), 'not escaped');
});
test('the words for Google, and for people below the tool', () => {
  const about = page.match(/<section id="about"[\s\S]*?<p>([\s\S]*?)<\/p>/)[1].split(/\s+/).length; assert(about <= 60, `${about} words`);
  const title = page.match(/<title>(.*)<\/title>/)[1].replace('&amp;', '&'), description = page.match(/name="description" content="([^"]*)"/)[1]; assert(title.length <= 60 && description.length <= 155, `${title.length}, ${description.length}`);
  const png = fs.readFileSync(path.join(ROOT, 'match-day/share.png')); same([page.includes('og:image" content="https://courtdraw.app/match-day/share.png"'), png.readUInt32BE(16), png.readUInt32BE(20), png.length < 300000], [true, 1200, 630, true], 'the sharing picture');
  assert(!page.includes('property="og:url"'), 'og:url would take the sheet out of a shared link'); assert(/<p id="also">Also free: <a href="\/match-chart">Match Chart, for tennis matches<\/a><\/p>/.test(page), 'Match Chart');
  assert(page.indexOf("location.hash") < page.indexOf('/src/privacy-choice.js'), 'the sheet leaves the address first');
});

// ── The page ─────────────────────────────────────────────────────────────────
const answer = choice => ({ courtdraw_privacy_choice: JSON.stringify({ v: 1, choice, at: new Date().toISOString() }) });
async function open(b, { size = [390, 844], choice = 'no', to = '/match-day/', init, storage = {} } = {}) {
  const phone = size[0] < 900, ctx = await b.newContext({ viewport: { width: size[0], height: size[1] }, hasTouch: phone, isMobile: phone, serviceWorkers: 'block', acceptDownloads: true });
  await ctx.addInitScript(s => { for (const k in s) if (localStorage.getItem(k) === null) localStorage.setItem(k, s[k]); }, { ...(choice ? answer(choice) : {}), ...storage });
  // What the browser would share or copy.
  await ctx.addInitScript(() => { window.shared = []; const fake = (o, k, v) => Object.defineProperty(o, k, { value: v, configurable: true, writable: true }); fake(navigator, 'share', async x => { window.shared.push(x.files ? { file: x.files[0].name, type: x.files[0].type, size: x.files[0].size } : x); }); fake(navigator, 'canShare', () => true); fake(navigator, 'clipboard', { writeText: async t => { window.shared.push({ copied: t }); } }); });
  if (init) await ctx.addInitScript(init);
  const p = await ctx.newPage(); p.errors = []; p.asked = []; p.setDefaultTimeout(8000);
  p.on('pageerror', e => p.errors.push(e.message)); p.on('request', r => p.asked.push(r.url() + (r.postData() || '')));
  await ctx.route(u => u.origin !== BASE, r => r.abort()); await p.goto(BASE + to);
  return { ctx, p };
}
async function plan(b, options = {}, names = ['7 Max', ...ALL.slice(1, 12)]) { const x = await open(b, options); await x.p.fill('#names', names.join('\n')); if (!options.size || options.size[0] < 900) { await x.p.click('#bar [data-go="line-up"]'); await x.p.click('#bar [data-go="plan"]'); } await x.p.waitForSelector('#changes .row'); return x; }
const last = p => p.evaluate(() => window.shared.at(-1)), say = p => p.textContent('#say'), rows = (p, list) => p.$$eval(`${list} .row`, all => all.map(x => x.textContent));
const link = async (p, how) => { await p.click('#share'); await p.click(how); await p.waitForFunction(() => window.shared.length); const x = await last(p); await p.evaluate(() => { window.shared = []; }); return x.url ?? x.copied; };

test('share: asked each time, initials unless the coach chooses names', async b => {
  const { ctx, p } = await plan(b); assert(!await p.isVisible('#ask-names'), 'asked too early');
  await p.click('#share'); assert(await p.isVisible('#ask-names') && !await p.isVisible('#print'), 'not asked'); same([await p.textContent('#no-names'), await p.evaluate(() => document.activeElement.id)], ['No names', 'no-names'], 'the safe answer first'); await p.keyboard.press('Escape'); same([await p.isVisible('#ask-names'), await p.evaluate(() => [document.activeElement.id, window.shared.length])], [false, ['share', 0]], 'Escape');
  const short = await link(p, '#no-names'), x = unpack(short.split('#m=')[1]); same(x.names, ['7', 'L', 'A', 'S', 'N', 'M', 'E', 'Z', 'F', 'R', 'J', 'I'], 'no names in it'); assert(short.startsWith(`${BASE}/match-day/#m=`), short);
  await p.click('#share'); assert(await p.isVisible('#ask-names'), 'asked again'); await p.click('#no-share'); same(unpack((await link(p, '#with-names')).split('#m=')[1]).names[1], 'Leo', 'with names');
  await p.evaluate(() => { navigator.share = undefined; }); await link(p, '#no-names'); same(await say(p), 'The link is copied.', 'no share sheet'); await p.evaluate(() => { navigator.clipboard.writeText = async () => { throw new Error('no'); }; }); await p.click('#share'); await p.click('#no-names'); await p.waitForSelector('#link:visible'); assert((await p.inputValue('#link')).includes('#m='), 'to copy by hand');
  await p.evaluate(() => { window.shared = []; navigator.share = async () => { throw new DOMException('', 'AbortError'); }; }); await p.click('#share'); await p.click('#no-names'); await p.waitForTimeout(50); same(await p.evaluate(() => window.shared.length), 0, 'closed by the coach: nothing is copied'); assert(!p.errors.length, p.errors.join()); await ctx.close();
}, 'browser');

test('who opens the link reads the sheet; the team kept there stays; nothing of it is sent', async b => {
  const one = await plan(b), want = await rows(one.p, '#changes'), url = (await link(one.p, '#with-names')).replace(BASE, ''); await one.ctx.close();
  const two = await plan(b, { choice: 'yes' }, ['Quentin', 'Zebulon', 'Rosa']), { p, ctx } = two, kept = await p.evaluate(() => localStorage.getItem('courtdraw_match_day')); p.asked.length = 0; await p.goto(BASE + url); await p.waitForSelector('#shared-changes .row'); await p.reload();
  // The second time only the end of the address changes.
  await p.evaluate(u => { location.href = u; }, url); await p.waitForFunction(() => !location.hash && document.querySelector('#shared-changes .row'));
  same([await rows(p, '#shared-changes'), new URL(p.url()).pathname + new URL(p.url()).hash], [want.slice(1), '/match-day/'], 'the changes, and the address'); same([await p.textContent('#shared-title'), await p.locator('#shared-men > div').count(), await p.textContent('#shared-bench')], ['9v9, 3-2-3, 2 × 30 minutes', 9, 'Bench: Ruby, Jack, Isla'], 'the start');
  same(await p.$$eval('main button, main a, main input, main select, main textarea, #bar button, #undo, #also a', all => all.filter(e => e.offsetParent).map(e => e.textContent)), ['Make your own'], 'one button'); await p.keyboard.press('Control+z'); await p.reload(); assert(await p.isVisible('#shared-changes .row'), 'gone after a reload');
  same(await p.evaluate(() => localStorage.getItem('courtdraw_match_day')), kept, 'the kept team'); const sent = p.asked.join() + await p.evaluate(() => JSON.stringify([...window.dataLayer].map(a => [...a]))); assert(sent.includes('googletagmanager') && !/#m=|Leo|FAnk|match_day/.test(sent), 'something has left the page');
  await p.click('#shared a'); await p.waitForFunction(() => document.body && !document.body.dataset.shared); assert((await p.inputValue('#names')).includes('Quentin'), 'back to their own team'); await p.goBack(); await p.waitForFunction(() => document.body?.dataset.shared); await p.goForward(); await p.waitForFunction(() => document.body && !document.body.dataset.shared && document.querySelector('#names').value); assert(!p.errors.length, p.errors.join()); await ctx.close();
}, 'browser');

test('a broken link says so, and a name in a link is never code', async b => {
  const { ctx, p } = await open(b, { to: '/match-day/#m=FAnkwAAiGQ' }); assert(await p.isVisible('#broken') && await p.isVisible('#shared a') && !await p.isVisible('#shared-sheet'), 'broken');
  const x = sheetOf(team('9v9', 12, [2, 30, 2], ['<img src=x onerror=window.bad=1>', ...ALL])); await p.goto(`${BASE}/match-day/?a=1#m=${pack({ ...x })}`); await p.waitForSelector('#shared-changes .row'); await p.evaluate(() => dispatchEvent(new Event('beforeprint'))); await p.waitForTimeout(150);
  same([await p.locator('#shared img, #paper img').count(), await p.evaluate(() => window.bad ?? null), new URL(p.url()).search], [0, null, '?a=1'], 'code'); assert(await p.locator('#paper > svg').count() === 1 && !p.errors.length, p.errors.join()); await ctx.close();
}, 'browser');

test('print: one page on A4 and on US Letter, and the page is as it was afterwards', async (b, engine) => {
  const { ctx, p } = await plan(b, { init: () => { window.print = () => { window.printed = (window.printed || 0) + 1; dispatchEvent(new Event('beforeprint')); window.onPaper = document.querySelector('#paper').textContent; dispatchEvent(new Event('afterprint')); }; } });
  await p.click('#print'); same(await p.evaluate(() => [window.printed, /Team.*Opponent.*Date.*10'.*Ruby.*Minutes.*Leo/s.test(window.onPaper), document.querySelector('#paper').children.length, document.body.classList.contains('on-paper')]), [1, true, 0, false], 'the button');
  await p.emulateMedia({ media: 'print' }); await p.evaluate(() => dispatchEvent(new Event('beforeprint'))); same(await p.$$eval('body > *', all => all.filter(e => e.offsetParent || e.getClientRects().length).map(e => e.id)), ['paper'], 'only the sheet');
  // As wide as it is drawn, so that 14 points stay 14 points.
  await p.setViewportSize({ width: 740, height: 1000 }); const wide = await p.$eval('#paper > svg', e => e.getBoundingClientRect().width); assert(Math.abs(wide * 0.75 - PAPER.width) < 1, `${wide * 0.75} points`); await p.evaluate(() => dispatchEvent(new Event('afterprint'))); await p.emulateMedia({ media: null });
  if (engine === 'chromium') for (const format of ['A4', 'Letter']) { const pdf = (await p.pdf({ format })).toString('latin1'); same((pdf.match(/\/Type\s*\/Page\b/g) || []).length, 1, `pages on ${format}`); }
  assert(await p.isVisible('#changes') && !p.errors.length, p.errors.join()); await ctx.close();
}, 'browser');

test('print for a club: name and logo on paper, and on nothing that goes out; without a club all is as before', async (b, engine) => {
  const paper = p => p.evaluate(() => { dispatchEvent(new Event('beforeprint')); const g = document.querySelector('#paper .club'), i = g?.querySelector('image'), got = [document.querySelectorAll('#paper .club').length, g?.textContent ?? '', i ? [i.getAttribute('x'), i.getAttribute('width'), i.getAttribute('height')].join() : '']; dispatchEvent(new Event('afterprint')); return got; });
  const { ctx, p } = await plan(b, { storage: { courtdraw_club_look: JSON.stringify({ ...CLUB, owner: false }) } }); await p.waitForTimeout(200); same(await paper(p), [1, 'Riverside Sports Club', '8.67,36.4,18.2'], 'the club, the logo twice as wide as high');
  assert(!(await p.evaluate(() => document.body.innerText)).includes('Riverside'), 'on the page'); const url = await link(p, '#with-names'); assert(/#m=./.test(url) && !JSON.stringify(unpack(url.split('#m=')[1])).includes('Riverside') && !p.asked.some(a => /Riverside|u1"|club/i.test(a)), 'it went out');
  if (engine === 'chromium') for (const format of ['A4', 'Letter']) { const pdf = (await p.pdf({ format })).toString('latin1'); same([(pdf.match(/\/Type\s*\/Page\b/g) || []).length, /\/Subtype\s*\/Image/.test(pdf)], [1, true], `a page with the logo on ${format}`); }
  // The club is gone: the board takes the look away.
  await p.evaluate(() => localStorage.removeItem('courtdraw_club_look')); same(await paper(p), [0, '', ''], 'no club any more'); assert(!p.errors.length, p.errors.join()); await ctx.close();
  for (const look of ['', '{', 'null', '{"uid":"u1"}']) { const x = await plan(b, { storage: { courtdraw_club_look: look } }); same(await paper(x.p), [0, '', ''], `kept: ${look}`); assert(!x.p.errors.length, x.p.errors.join()); await x.ctx.close(); }
}, 'browser');

// An iPhone does not take the margins of the page: it has its own, with a line of
// its own above and below, and draws the sheet a little larger. Measured on US
// Letter: 0.5 inch above, 1.36 below, 0.63 at the sides, and 1.026 times as large.
test('print on an iPhone: one page on US Letter and A4, with room to spare, and 14 points stay 14 points', async (b, engine) => {
  if (engine !== 'chromium') return;      // only Chromium makes a PDF
  for (const [what, x] of [['7v7, 11 players', team('7v7', 11, [2, 25, 2])], ['11v11, 18 players', team('11v11', 18, [2, 40, 1])], ['basketball, 10 players, 8 blocks', team('5v5', 10, [4, 8, 1])]]) {
    const { ctx, p } = await open(b, { to: `/match-day/#m=${pack(sheetOf(x))}` }); await p.waitForSelector('#shared-minutes .row');
    for (const [format, [top, side, bottom], larger] of [['Letter', [0.5, 0.63, 1.36], 1.03], ['Letter', [0.85, 0.6, 0.85], 1], ['A4', [0.85, 0.6, 0.85], 1]]) {
      const style = await p.addStyleTag({ content: `@media print { @page { margin: ${top}in ${side}in ${bottom}in !important; } #paper > svg { width: ${PAPER.width * larger}pt !important; max-width: none !important; } }` });
      const pdf = (await p.pdf({ format, preferCSSPageSize: false, margin: { top: `${top}in`, bottom: `${bottom}in`, left: `${side}in`, right: `${side}in` } })).toString('latin1'); same((pdf.match(/\/Type\s*\/Page\b/g) || []).length, 1, `${what}, pages on ${format}, ${larger} times as large`);
      const [wide, high] = format === 'A4' ? [595, 842] : [612, 792]; assert(PAPER.width * larger <= wide - 2 * side * 72 + 0.5 && PAPER.height * larger <= (high - (top + bottom) * 72) * 0.95, `${PAPER.width} x ${PAPER.height} leaves no room on ${format}`);
      await style.evaluate(e => e.remove());
    }
    await p.emulateMedia({ media: 'print' }); await p.evaluate(() => dispatchEvent(new Event('beforeprint')));
    const [page, drawing] = await p.evaluate(() => [document.documentElement.getBoundingClientRect().height, document.querySelector('#paper > svg').getBoundingClientRect().height]); assert(Math.abs(page - drawing) < 1, `${what}: the page is ${page} high, the drawing ${drawing}`);
    await ctx.close();
  }
}, 'browser');

test('a picture of the same sheet: the share sheet on a phone, a download on a computer', async b => {
  const phone = await plan(b); await phone.p.click('#picture'); await phone.p.waitForFunction(() => window.shared.length); const x = await last(phone.p); assert(x.file === 'match-day.png' && x.type === 'image/png' && x.size > 40000, JSON.stringify(x)); await phone.ctx.close();
  const { ctx, p } = await plan(b, { size: [1280, 900] }); const [file] = await Promise.all([p.waitForEvent('download'), p.click('#picture')]); same(file.suggestedFilename(), 'match-day.png', 'the name'); const png = fs.readFileSync(await file.path());
  const seen = await p.evaluate(async data => { const i = new Image(); i.src = `data:image/png;base64,${data}`; await i.decode(); const c = document.createElement('canvas'), g = c.getContext('2d'); c.width = i.width; c.height = i.height; g.drawImage(i, 0, 0); const dark = (x, y, w, h) => { const d = g.getImageData(x, y, w, h).data; let n = 0; for (let k = 0; k < d.length; k += 4) if (d[k] < 90 && d[k + 3] === 255) n++; return n / (w * h); }; return [i.width, i.height, dark(78, 240, 900, 900), dark(1070, 240, 600, 700), g.getImageData(2, 2, 1, 1).data.join()]; }, png.toString('base64'));
  assert(seen[0] === (PAPER.width + 52) * 3 && seen[1] === (PAPER.height + 52) * 3 && seen[2] > 0.02 && seen[3] > 0.02 && seen[4] === '255,255,255,255', `size, changes, court, paper: ${seen}`); assert(!p.errors.length, p.errors.join()); await ctx.close();
}, 'browser');

test('to the board: this court and these positions, and no name', async b => {
  for (const [to, courtId, spots, name] of [['/match-day/', 'football_full', 9, '9v9, 3-2-3'], ['/match-day/?sport=basketball', 'basketball_half', 5, 'Basketball 5v5']]) {
    const { ctx, p } = await plan(b, { to }); await p.click('#to-board'); await p.waitForURL('**/app?loadplay=1'); const text = await p.evaluate(() => sessionStorage.getItem('courtdraw_queued_play')), x = JSON.parse(text);
    same([x.courtId, x.tokens.length, x.name, x.tokens.every(t => t.team === 'blue' && t.pct.every(n => n > 0 && n < 1))], [courtId, spots, name, true], 'the play'); assert(!/Leo|Max|Ruby/.test(text + p.url()), 'a name'); await ctx.close();
  }
}, 'browser');

test('?sport= chooses the sport while there are no players, and leaves the address; the rest stays', async b => {
  const { ctx, p } = await open(b, { to: '/match-day/?utm_source=x&sport=basketball&gclid=1' }), sport = () => p.$eval('[name="sport"]:checked', e => e.value); same([await sport(), new URL(p.url()).search], ['basketball', '?utm_source=x&gclid=1'], 'basketball'); await p.reload(); same(await sport(), 'basketball', 'after a reload'); assert(await p.isDisabled('#undo'), 'nothing to undo');
  await p.goto(`${BASE}/match-day/?sport=curling`); same([await sport(), new URL(p.url()).search], ['basketball', ''], 'another word'); await p.goto(`${BASE}/match-day/?sport=football`); same(await sport(), 'football', 'no players yet'); await p.fill('#names', 'Leo\nMia'); await p.goto(`${BASE}/match-day/?sport=basketball`); same([await sport(), await p.textContent('#count'), new URL(p.url()).search], ['football', '2', ''], 'a kept team stays');
  // It is asked about, and the coach decides: on the site and in the app.
  assert(await p.isVisible('#other-sport'), 'no question'); same([await p.textContent('#other-words'), await p.textContent('#other-yes')], ['Your team here is set up for Football / Soccer. Change it to basketball? The players stay. Undo brings the old line-up back.', 'Change to basketball'], 'the question'); await p.click('#other-no'); same([await sport(), await p.isVisible('#other-sport')], ['football', false], 'no'); await p.reload(); assert(!await p.isVisible('#other-sport'), 'asks again');
  for (const to of ['/match-day/?sport=rugby_union', '/match-day/app/?sport=volleyball']) { await p.goto(BASE + to); await p.click('#other-yes'); same([await sport(), await p.inputValue('#names')], [to.split('=')[1], 'Leo\nMia'], to); } await p.goto(`${BASE}/match-day/?sport=volleyball`); assert(!await p.isVisible('#other-sport'), 'the same sport'); assert(!p.errors.length, p.errors.join()); await ctx.close();
}, 'browser');

test('counted only after "Accept", with the sport and nothing else', async b => {
  const events = p => p.evaluate(() => [...window.dataLayer].filter(a => a[0] === 'event').map(a => [a[1], a[2]])), all = async p => { await p.evaluate(() => { window.print = () => {}; document.addEventListener('click', e => { if (e.target.id === 'to-board') e.preventDefault(); }); }); await p.click('#print'); await p.click('#picture'); await p.waitForFunction(() => window.shared.length); await p.evaluate(() => { window.shared = []; }); await link(p, '#with-names'); await p.click('#to-board'); };
  for (const choice of ['no', null]) { const { ctx, p } = await plan(b, { choice }); await all(p); same([await events(p), p.asked.filter(u => /google-analytics|googletagmanager|facebook/.test(u))], [[], []], `answer: ${choice}`); await ctx.close(); }
  for (const [to, sport] of [['/match-day/', 'football'], ['/match-day/?sport=basketball', 'basketball']]) { const { ctx, p } = await plan(b, { choice: 'yes', to }); await p.click('.steps [data-go="line-up"]'); await p.click('.steps [data-go="plan"]'); await all(p); same(await events(p), ['plan', 'print', 'picture', 'share', 'board'].map(x => [`match_day_${x}`, { sport }]), 'the counts'); await ctx.close(); }
}, 'browser');

test('small phones, large text and a computer: the shared page and the question fit, and fingers can hit', async b => {
  const x = sheetOf(setNote(team('11v11', 18, [4, 20, 1], ['Maximilian-Alexander Montgomery', ...ALL]), 'Leo', { from: 20 })), to = `/match-day/#m=${pack(x)}`;
  for (const [size, big] of [[[320, 568]], [[320, 568], true], [[390, 844]], [[900, 700]], [[1280, 900]]]) {
    const what = `${size}${big ? ', large text' : ''}`, { ctx, p } = await open(b, { size, to }), wide = () => p.evaluate(() => document.documentElement.scrollWidth - innerWidth), large = async () => { if (big) await p.addStyleTag({ content: 'html{font-size:200%}' }); }, low = css => p.$$eval(css, all => all.filter(e => e.offsetParent && (e.offsetHeight < 44 || e.offsetWidth < 44)).map(e => e.textContent));
    await large(); assert(await wide() <= 0, `${what}: the shared page is too wide`); same(await low('#shared a, footer a, .top a'), [], `${what}: small`); assert(await p.isVisible('#shared-changes .row') && !await p.isVisible('#bar'), what);
    await p.click('#shared a'); await p.waitForFunction(() => document.body && !document.body.dataset.shared); await large(); await p.fill('#names', x.names.join('\n')); if (size[0] < 900) await p.click('.steps [data-go="plan"]'); await p.waitForSelector('#changes .row'); assert(await wide() <= 0, `${what}: the plan is too wide`); same(await low('#out button, #to-board, #also a'), [], `${what}: small`);
    await p.click('#share'); assert(await wide() <= 0, `${what}: the question is too wide`); same(await low('#out button'), [], `${what}: small`); const high = await p.$eval('#bar', e => e.offsetHeight / innerHeight); assert(high < (big ? 0.5 : 0.25), `${what}: the bar takes ${high}: ${await p.$$eval('#bar *', all => all.filter(e => e.offsetParent).map(e => `${e.id} ${e.offsetTop} ${e.offsetWidth}x${e.offsetHeight}`).join(', '))}`); assert(!p.errors.length, p.errors.join()); await ctx.close();
  }
}, 'browser');

test('the shared page: the minutes stay on the row of the player at every width', async b => {
  const names = ['7 Maximilian-Alexander', 'Leo', 'Charlotte Montgomery', ...ALL.slice(3, 18)], s = { ...team('11v11', 18, [2, 40, 1], names), keeperChanges: true, second: 'Isla' }, x = sheetOf(setNote(s, 'Leo', { from: 20 }));
  assert(readSheet(x).players.some(p => p.goal && !p.keeper) && readSheet(x).players.some(p => p.notes.length), 'nobody with minutes in goal, or late');
  const { ctx, p } = await open(b, { size: [1400, 900], to: `/match-day/#m=${pack(x)}` }); await p.waitForSelector('#shared-minutes .row');
  for (const width of [320, 360, 390, 480, 600, 700, 820, 899, 900, 940, 1000, 1100, 1179, 1180, 1280, 1400]) {
    await p.setViewportSize({ width, height: 900 });
    const off = await p.$$eval('#shared-minutes .row', all => all.flatMap(row => { const box = e => e?.getBoundingClientRect(), r = box(row), name = box(row.querySelector('.name')), bar = box(row.querySelector('.bar')), min = box(row.querySelector('.min')), mid = (min.top + min.bottom) / 2; return min.left >= name.right && mid > name.top && mid < name.bottom + 1 && (!bar || (bar.left >= name.right && bar.right <= min.left && bar.width >= 12 && mid > bar.top - 14 && mid < bar.bottom + 14)) && min.right <= r.right + 1 && name.width >= 60 ? [] : [`${row.textContent}: ${[name, bar, min].map(q => q && [q.left, q.right, q.top, q.bottom].map(Math.round))}`]; }));
    assert(!off.length, `${width}: ${off.length} rows: ${off[0]}`); assert(await p.evaluate(() => document.documentElement.scrollWidth - innerWidth) <= 0, `${width}: too wide`);
  }
  await ctx.close();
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
