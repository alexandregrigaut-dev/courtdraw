// Match Day: the pages for one sport, like /match-day/volleyball/. Each opens the same
// tool with its sport and has words of its own. The texts are in
// scripts/match-day-sports.mjs. First the files, then the real pages in Chromium and WebKit.
//
// Run: node tests/match-day-pages.mjs [part of a test name]

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { SPORT_PAGES } from '../scripts/match-day-sports.mjs';
import * as T from '../match-day/teams.mjs';
import { schedule } from '../match-day/schedule.mjs';
import { hasPast } from '../match-day/past.mjs';
import { readSheet, sheetOf } from '../match-day/sheet.mjs';
import { tried } from './lib/why.mjs';

const { GAMES, SPORTS } = T, ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const tests = [];
const test = (name, fn, only) => tests.push({ name, fn, only });
function assert(cond, msg) { if (!cond) throw new Error(msg || 'assertion failed'); }
const same = (got, want, what) => assert(JSON.stringify(got) === JSON.stringify(want), `${what}: ${JSON.stringify(got)}, not ${JSON.stringify(want)}`);

const ALL = Object.entries(SPORT_PAGES), HOME = 'https://courtdraw.app', at = slug => `/match-day/${slug}/`, file = slug => `match-day/${slug}/index.html`;
const one = (text, re) => { const all = [...text.matchAll(new RegExp(re, 'g'))]; assert(all.length === 1, `${re}: ${all.length} times`); return all[0][1]; };
const words = html => html.replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
// Each sentence, heading and point; without the last lines, which are the same everywhere.
const sentences = html => html.replace(/<p class="last">[\s\S]*?<\/p>|<figure>[\s\S]*/g, '').split(/<\/(?:h2|p|li)>/).flatMap(x => words(x).split(/(?<=[.?!:])\s+/)).filter(Boolean);
// What coaches call it: in the US ice hockey is just hockey, and rugby union is rugby.
const CALLED = { ice_hockey: 'hockey', rugby_union: 'rugby', football: 'soccer', lacrosse: 'lacrosse' }, called = sport => CALLED[sport] ?? SPORTS[sport].name.toLowerCase();
const about = slug => one(read(file(slug)), '<section id="about"[^>]*>([\\s\\S]*?)</section>');

// ── The files ────────────────────────────────────────────────────────────────
test('each page is itself for Google: own title, description, heading and address, and in the sitemap', () => {
  assert(ALL.length, 'no page'); const seen = new Set(), map = read('sitemap.xml');
  for (const [sport, { slug }] of ALL) {
    const page = read(file(slug)), head = page.slice(0, page.indexOf('</head>')); assert(SPORTS[sport] && /^[a-z-]+$/.test(slug), slug);
    const title = words(one(head, '<title>([^<]*)</title>')), description = words(one(head, '<meta name="description" content="([^"]*)"')), h1 = words(one(page, '<h1[^>]*>([\\s\\S]*?)</h1>'));
    assert(title.length <= 62, `${slug}, title: ${title.length} letters`); assert(description.length >= 90 && description.length <= 160, `${slug}, description: ${description.length} letters`);
    if (!['rugby', 'football'].includes(slug)) assert(description.toLowerCase().includes(SPORTS[sport].name.toLowerCase()), `${slug}: which sport? ${description}`);
    for (const x of [title, description, h1]) { assert(x.toLowerCase().includes(called(sport)), `${slug}, without the sport: ${x}`); assert(!seen.has(x), `twice: ${x}`); seen.add(x); }
    same(one(head, '<link rel="canonical" href="([^"]*)"'), HOME + at(slug), `${slug}: canonical`); assert(!/noindex|property="og:url/.test(head), `${slug}: hidden, or og:url`);
    assert(map.includes(`<loc>${HOME}${at(slug)}</loc>`), `${slug}: not in the sitemap`);
  }
  // One page for football and soccer, and both words in its heading.
  assert(!fs.existsSync(path.join(ROOT, 'match-day/soccer')), 'two pages for one sport'); assert(/Football and Soccer/.test(SPORT_PAGES.football.heading), 'football');
});

test('the words: 100 to 200 of them, free and no account, and no sentence twice', () => {
  const said = new Map();
  for (const [sport, { slug }] of ALL) {
    const text = words(about(slug).replace(/<p class="to-draw">[\s\S]*?<\/p>/g, '')), n = text.split(' ').length; assert(n >= 100 && n <= 200, `${slug}: ${n} words`); assert(/free/i.test(text) && /no account/i.test(text), `${slug}: free, no account`);
    assert(!/kids|guarantee|best |#1|officially|&nbsp;/i.test(text.replace(/best of/gi, '')), `${slug}: ${text}`);
    for (const s of [...sentences(about(slug)), SPORT_PAGES[sport].caption]) { assert(!said.has(s), `${slug} and ${said.get(s)}: ${s}`); said.set(s, slug); }
  }
});

test('below the picture one line leads to the board of the same sport, in words of its own', () => {
  const all = ALL.map(([sport, { slug, board }]) => { const [, href, said] = about(slug).match(/<\/figure>\s*<p class="to-draw"><a href="([^"]+)">([^<]+)<\/a><\/p>/); same([href, said], [`/${board[0]}/`, board[1]], slug); assert(fs.existsSync(path.join(ROOT, board[0], 'index.html')) && board[0].startsWith(sport.replace(/_/g, '-')), `${slug}: ${href}`); assert(/^Draw your .* and send (it|them) to your team$/.test(said), said); return said; });
  assert(new Set(all).size === ALL.length, 'the same words twice'); assert(!/to-draw"/.test(read('match-day/index.html').replace(/<style[\s\S]*?<\/style>/, '')), 'on the main page');
});
// The pages for basketball and football have a box for Match Day, and its button leads there.
const BOXES = ['basketball', 'football'], BACK = ALL.filter(([sport]) => !BOXES.includes(sport));
test('and the board of each of these sports leads back, also when its page is written again', () => {
  for (const [, { slug, board }] of BACK) { const back = f => [...read(f).matchAll(/<p class="match-day-link"[^>]*>Free with it: <a href="([^"]+)"/g)].map(m => m[1]); same(back(`${board[0]}/index.html`), [at(slug)], board[0]); }
  for (const f of ['scripts/generate-seo-pages.js', 'scripts/generate-seo-pages.py']) for (const [, { slug, board }] of BACK) assert(new RegExp(`'${board[0].replace('-tactics-board', '')}': [\\[(]'${slug}', '[^']+'[\\])]`).test(read(f)), `${f}: ${slug}`);
  for (const sport of BOXES) { const page = read(`${sport}-tactics-board/index.html`); assert(!page.includes('match-day-link') && page.split(`href="${at(SPORT_PAGES[sport].slug)}" class="related-link"`).length === 2 && !page.includes('/match-day/?sport='), sport); }
});
test('what the words promise is what the tool does', () => {
  const team = (sport, names = SPORT_PAGES[sport].example.names) => T.setText(T.setGame(T.fresh(), SPORTS[sport].first), names.join('\n')), partsOf = (s, part) => { const all = {}; for (const b of schedule(s).blocks) b.court.forEach((name, i) => { (all[name] ??= new Set()).add(part(i)); }); return Object.values(all).filter(x => x.size > 1).length; };
  const net = team('netball'); same([net.periods, net.changes, partsOf(net, i => GAMES.netball.lines[i])], [4, 0, 0], 'netball: quarters, no change inside, and nobody leaves the own part');
  const ticks = SPORT_PAGES.rugby_union.example; let rugby = team('rugby_union'); for (const role of ['prop', 'hooker']) for (const name of ticks[role]) rugby = T.setTick(rugby, name, role, true); same(partsOf(rugby, i => i < 8), 0, 'rugby: a forward among the backs'); same(rugby.court, ticks.names.slice(0, 15), 'rugby: in shirt order'); assert(schedule(rugby).blocks.every(b => b.court.slice(0, 3).every((n, i) => ticks[SPORTS.rugby_union.front[i]].includes(n))), 'rugby: the front row'); const on = name => schedule(rugby).blocks.map(b => +b.court.includes(name)).join(''); assert(rugby.names.some(n => /10+1/.test(on(n))), 'rugby: nobody comes on again');
  const text = words(read(file('rugby')).replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, '')); for (const w of ['Your competition’s rules come first.', 'This is your own sheet for the bench, not the official form of your union.', 'See how many minutes each player gets.']) assert(text.split(w).length > 1, `rugby: without ${w}`); assert(!/World Rugby|RFU|England|New Zealand|Half Game|less than half|\bleague|\bsafe|\blaws?\b/i.test(text), 'rugby: a word that must not be there');
  // Netball: the numbers on the page, for a team as it is typed.
  const quarters = n => { const all = {}; for (const p of schedule(team('netball', [...'ABCDEFGHIJKL'].slice(0, n))).players) all[p.total / 10] = (all[p.total / 10] ?? 0) + 1; return all; };
  same([8, 9, 10, 11, 12].map(quarters), [{ 3: 4, 4: 4 }, { 3: 8, 4: 1 }, { 2: 2, 3: 8 }, { 2: 5, 3: 6 }, { 2: 8, 3: 4 }], 'netball: quarters for each player');
  { const t = words(about('netball')); assert(/“Keep for next match”/.test(t) && !/does not remember/.test(t) && read(file('netball')).includes('id="keep-match">Keep for next match<') && hasPast(team('netball')), 'netball: the last matches'); }
  const double = (n, ticked) => { let s = team('netball', [...'ABCDEFGHIJKL'].slice(0, n)); if (ticked) for (const name of s.names) s = T.setNote(s, name, { noDouble: true }); const { blocks } = schedule(s); return s.names.filter(x => blocks.some((b, i) => i && !b.court.includes(x) && !blocks[i - 1].court.includes(x))).length > 0; };
  same([8, 9, 10, 11, 12].map(n => [double(n), double(n, true)]), [[false, false], [false, false], [false, false], [true, false], [true, false]], 'netball: two quarters in a row');
  const hockey = T.setTime(team('field_hockey'), { periods: 4, minutes: 15, changes: 1 }), plan = schedule(hockey); same([hockey.periods, hockey.minutes, plan.blocks.every(b => b.court[0] === hockey.court[0]), partsOf(hockey, i => T.linesOf(hockey)[i])], [4, 15, true, 0], 'field hockey: four quarters, the goalkeeper stays, and nobody leaves the own line');
  same(Object.keys(GAMES).filter(g => GAMES[g].sport === 'field_hockey').map(g => GAMES[g].size), ['11v11', '7v7'], 'field hockey: sizes'); for (const f of ['4-3-3', '3-3-3-1']) assert(GAMES.hockey_11v11.formations[f], f);
  // The minutes on the pages for basketball, football, futsal, handball and lacrosse: minutes, then how many players.
  const many = n => Array.from({ length: n }, (_, i) => `P${i + 1}`), plays = (game, n, [periods, minutes, changes], ticked) => { let s = T.setTime(T.setText(T.setGame(T.fresh(), game), many(n).join('\n')), { periods, minutes, changes }); if (ticked) for (const name of s.names) s = T.setNote(s, name, { noDouble: true }); return s; };
  const minutes = s => { const all = {}; for (const p of schedule(s).players) { const k = `${p.keeper ? 'goal ' : ''}${p.total}`; all[k] = (all[k] ?? 0) + 1; } return all; }, sameLine = s => { const { blocks } = schedule(s), lines = T.linesOf(s); return s.names.filter(n => new Set(blocks.filter(b => b.court.includes(n)).map(b => lines[b.court.indexOf(n)])).size > 1).length; };
  const twice = s => { const { blocks } = schedule(s); return s.names.filter(x => blocks.some((b, i) => i && !b.court.includes(x) && !blocks[i - 1].court.includes(x))).length; }, says = (slug, ...all) => { const t = words(about(slug)); for (const w of all) assert(t.includes(w), `${slug}: without ${w}`); };
  same([8, 9, 10, 12].map(n => minutes(plays('5v5', n, [4, 8, 1]))), [{ 20: 8 }, { 16: 5, 20: 4 }, { 16: 10 }, { 12: 8, 16: 4 }], 'basketball: minutes'); same([8, 9, 10].map(n => twice(plays('5v5', n, [4, 8, 1], true))), [0, 0, 0], 'basketball: twice in a row'); same(minutes(plays('5v5', 10, [4, 8, 1], true)), { 16: 10 }, 'basketball: minutes with the tick'); assert(twice(plays('5v5', 10, [4, 8, 1])) > 0, 'basketball: the tick is not needed');
  says('basketball', 'four quarters of 8 minutes', 'Eight players: everybody plays 20 minutes.', 'Nine players: 16 or 20 minutes.', 'Ten players: everybody plays 16.', 'Twelve players: 12 or 16.', 'With up to ten players');
  same([minutes(plays('7v7', 10, [2, 30, 2])), minutes(plays('9v9', 13, [2, 30, 2]))], [{ 40: 9, 'goal 60': 1 }, { 40: 12, 'goal 60': 1 }], 'football: minutes'); same(Object.keys(GAMES).filter(g => GAMES[g].sport === 'football').map(g => GAMES[g].size).sort(), ['11v11', '5v5', '7v7', '9v9'], 'football: sizes'); says('football', 'two halves of 30 minutes', 'nine others play 40 minutes each', 'twelve play 40 minutes each'); { const t = words(about('football')); assert(t.indexOf('7v7') < t.indexOf('9v9') && t.indexOf('9v9') < t.indexOf('11v11'), 'football: 11v11 comes last'); }
  same(minutes(plays('futsal', 9, [2, 20, 3])), { 20: 8, 'goal 40': 1 }, 'futsal: minutes'); same([3, 4].map(c => schedule(plays('futsal', 9, [2, 20, c])).blocks.length), [8, 10], 'futsal: every 5 or every 4 minutes'); for (const f of ['1-2-1', '3-1']) assert(GAMES.futsal.formations[f], f); same(GAMES.futsal.formations['1-2-1'].map(p => p[0]), ['GK', 'FX', 'AL', 'AR', 'PI'], 'futsal: the names of the places'); says('futsal', 'every 5 minutes, or every 4', 'the eight others play 20 minutes each', 'FX, AL, AR and PI');
  same([10, 14].map(n => minutes(plays('handball', n, [2, 30, 2]))), [{ 40: 9, 'goal 60': 1 }, { 20: 3, 30: 10, 'goal 60': 1 }], 'handball: minutes'); same([11, 12, 13, 14].map(n => sameLine(plays('handball', n, [2, 30, 2]))), [0, 0, 0, 0], 'handball: a back on the wing'); says('handball', 'two halves of 30 minutes', 'the nine others 40', 'ten play 30 minutes and three play 20', 'not the official form');
  same([14, 18].map(n => minutes(plays('lacrosse', n, [4, 10, 1]))), [{ 25: 6, 30: 7, 'goal 40': 1 }, { 20: 13, 25: 4, 'goal 40': 1 }], 'lacrosse: minutes'); same(sameLine(plays('lacrosse', 18, [4, 10, 1])), 0, 'lacrosse: a defender in attack'); same(GAMES.lacrosse.lines.join(''), 'GKDDDMMMAAA', 'lacrosse: the lines'); says('lacrosse', 'four quarters of 10 minutes', 'Roster of 14: 25 or 30 minutes each.', 'Roster of 18: 20 or 25.', 'men’s lacrosse', 'not for the women’s game');
  { const men = SPORT_PAGES.lacrosse.example.names, others = Object.entries(SPORT_PAGES).filter(([sport]) => sport !== 'lacrosse').flatMap(([, { example }]) => example.names).filter(n => n !== 'Finn'); same([men.length, men.filter(n => others.includes(n))], [18, []], 'men’s lacrosse: the names of a mixed team'); }
  for (const sport of ['football', 'futsal', 'handball']) assert(T.canChangeKeeper(plays(SPORTS[sport].first, 14, [2, 20, 1])), `${sport}: no second goalkeeper`);
  const ice = readSheet(sheetOf(team('ice_hockey'))).blocks; same(ice.filter(b => b.unit.open.length).map(b => b.unit.open.map(o => o.pos).join()), ['RW'], 'ice hockey: one place by turns');
});

test('the main page keeps its address, counts its sports, and names the others; the app has none of this', () => {
  const main = read('match-day/index.html'), app = read('match-day/app/index.html') + read('match-day/app/install.html');
  same([one(main, '<title>([^<]*)</title>'), one(main, '<link rel="canonical" href="([^"]*)"')], [`Free Substitution Planner for ${Object.keys(SPORTS).length} Team Sports | CourtDraw`, `${HOME}/match-day/`], 'the main page');
  const description = one(main, '<meta name="description" content="([^"]*)"'); assert(description.length <= 160 && ['soccer', 'basketball', 'hockey', 'Free'].every(x => description.includes(x)), description);
  const row = one(main, '<p id="also-for">([\\s\\S]*?)</p>'); same([...row.matchAll(/href="([^"]*)"/g)].map(m => m[1]), ALL.map(([, { slug }]) => at(slug)), 'the row'); assert(words(row).startsWith('Also for: '), row);
  for (const [, { slug }] of ALL) assert(one(read(file(slug)), '<p id="also-for">([\\s\\S]*?)</p>').includes('href="/match-day/"'), `${slug}: no way back`);
  assert(!/id="also-for"|<body[^>]*data-for/.test(app), 'in the app'); assert(!/<body[^>]*data-for/.test(main), 'in the main page'); for (const f of [main, app]) assert(/id="other-sport"[^>]*hidden/.test(f), 'the question about the saved team');
});

test('the same tool on every page, and a picture of a sheet that is there and small', () => {
  const script = f => read(f).match(/<script type="module">[\s\S]*?<\/script>/)[0], style = f => read(f).match(/<style>[\s\S]*?<\/style>/)[0];
  for (const [sport, { slug }] of ALL) {
    assert(script(file(slug)) === script('match-day/index.html') && style(file(slug)) === style('match-day/index.html'), `${slug}: another tool`);
    const img = about(slug).match(/<img [^>]*>/)[0], src = img.match(/src="([^"]*)"/)[1], alt = img.match(/alt="([^"]*)"/)[1], data = fs.readFileSync(path.join(ROOT, src)); assert(src.startsWith(at(slug)) && alt.length > 40 && alt.toLowerCase().includes(called(sport)), img); assert(data.length < 90000, `${src}: ${data.length} bytes`);
    same([data.toString('latin1', 0, 4), data.toString('latin1', 8, 12)], ['RIFF', 'WEBP'], src); assert(/loading="lazy"/.test(img) && /width="\d+" height="\d+"/.test(img), 'the page jumps');
  }
});

// ── The pages ────────────────────────────────────────────────────────────────
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.json': 'application/json' };
const srv = http.createServer((q, r) => {
  let p = decodeURIComponent(new URL(q.url, 'http://x').pathname); if (p.endsWith('/')) p += 'index.html';
  const f = path.join(ROOT, p); if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'text/plain' }); fs.createReadStream(f).pipe(r);
});
await new Promise(r => srv.listen(0, '127.0.0.1', r));
const BASE = `http://127.0.0.1:${srv.address().port}`, KEY = 'courtdraw_match_day', NAMES = ['Max', 'Leo', 'Ava', 'Sam', 'Noah', 'Mia', 'Eli', 'Zoe', 'Finn', 'Ruby', 'Jack', 'Isla'];
async function open(b, to, { size: [width, height] = [390, 664], ctx } = {}) {
  const phone = width < 900, c = ctx ?? await b.newContext({ viewport: { width, height }, hasTouch: phone, isMobile: phone, serviceWorkers: 'block' });
  if (!ctx) { await c.addInitScript(no => { try { if (!localStorage.getItem('courtdraw_privacy_choice')) localStorage.setItem('courtdraw_privacy_choice', no); } catch { /* blocked */ } }, JSON.stringify({ v: 1, choice: 'no', at: new Date().toISOString() })); await c.route(u => u.origin !== BASE, r => r.abort()); }
  const p = await c.newPage(); p.errors = []; p.on('pageerror', e => p.errors.push(e.message)); p.setDefaultTimeout(8000); await p.goto(BASE + to); return { ctx: c, p };
}
const sportOn = p => p.evaluate(() => document.querySelector('[name="sport"]:checked')?.value), kept = p => p.evaluate(k => localStorage.getItem(k), KEY), names = p => p.inputValue('#names');
const sorted = text => Object.entries(JSON.parse(text).state).sort(([a], [b]) => (a < b ? -1 : 1));
const pw = createRequire(import.meta.url)('playwright');

test('a new visitor: the sport is chosen, and names, line-up, plan and link work', async b => {
  for (const [sport, { slug }] of ALL) {
    const { ctx, p } = await open(b, at(slug)); same([await sportOn(p), await p.isVisible('h1'), await p.isVisible('#other-sport'), await names(p)], [sport, true, false, ''], slug); assert(new URL(p.url()).pathname === at(slug) && !new URL(p.url()).search, p.url());
    await p.fill('#names', NAMES.join('\n')); await p.click('#bar [data-go="line-up"]'); assert(await p.isVisible(`#line-up .court svg[data-sport="${sport}"]`), 'the court'); await p.click('#bar [data-go="plan"]'); await p.waitForFunction(() => document.querySelector('#making').hidden && document.querySelectorAll('#changes li').length);
    await p.evaluate(() => { navigator.share = async x => { window.sent = x.url; }; }); await p.click('#share'); await p.click('#no-names'); await p.waitForFunction(() => window.sent); assert((await p.evaluate(() => window.sent)).startsWith(`${BASE}/match-day/#m=`), 'the link has another address');
    await p.reload(); same([await sportOn(p), (await names(p)).split('\n').length, await p.isVisible('#other-sport')], [sport, NAMES.length, false], 'after a reload'); assert(!p.errors.length, p.errors.join()); await ctx.close();
  }
}, 'browser');

test('the first screen says that it is free, in one line, and the button stays in sight', async b => {
  const FREE = 'Free, no account. Type names, get the plan.'; for (const f of ['match-day/index.html', ...ALL.map(([, { slug }]) => file(slug))]) same(one(read(f), '<p class="free">([^<]*)</p>'), FREE, f); for (const f of ['match-day/app/index.html', 'match-day/app/install.html']) assert(!read(f).includes('class="free"'), f);
  for (const to of ['/match-day/', ...ALL.map(([, { slug }]) => at(slug))]) for (const size of [[320, 568], [1280, 800]]) {
    const { ctx, p } = await open(b, to, { size }), got = await p.evaluate(() => { const r = q => document.querySelector(q).getBoundingClientRect(), text = document.createRange(); text.selectNodeContents(document.querySelector('.free')); return { lines: new Set([...text.getClientRects()].map(x => Math.round(x.top))).size, under: r('.free').top >= [...document.querySelectorAll('h1')].at(-1).getBoundingClientRect().bottom - 1, bottom: r('.free').bottom <= r('.sports').top, button: r('#bar .main') }; });
    same([got.lines, got.under, got.bottom], [1, true, true], `${to} ${size}`); if (size[0] < 900) assert(got.button.height >= 44 && got.button.bottom <= size[1], `${to}: the button ends at ${got.button.bottom}`);
    if (size[0] < 900) { await p.fill('#names', NAMES.join('\n')); await p.click('#bar [data-go="line-up"]'); assert(!await p.isVisible('.free'), `${to}: also in step 2`); } await ctx.close();
  }
}, 'browser');
test('netball: a plan made before the ends were kept apart opens as it was', async b => {
  const s = T.setText(T.setGame(T.fresh(), 'netball'), 'Al\nBob\nCam\nDave\nEd\nFred\nGreg\nHal\nIan'), last = async p => { await p.waitForFunction(() => document.querySelector('#making').hidden && document.querySelectorAll('#changes li').length); return (await p.textContent('#changes li:last-child')).replace(/\s+/g, ' '); };
  const { ctx, p } = await open(b, at('netball')); await p.evaluate(([k, v]) => localStorage.setItem(k, v), [KEY, JSON.stringify({ v: 1, state: s, undo: [], step: 'plan' })]);
  for (const time of ['first', 'second']) { await p.reload(); assert(/Al GS/.test(await last(p)), `the ${time} time: ${await last(p)}`); await p.click('.steps [data-go="line-up"]'); await p.click('.steps [data-go="plan"]'); }
  await p.click('.steps [data-go="match"]'); await p.fill('#names', `${s.text}\nJim`); await p.fill('#names', s.text); await p.click('.steps [data-go="plan"]'); assert(!/Al GS/.test(await last(p)), 'the same after a change'); await p.reload(); assert(!/Al GS/.test(await last(p)), 'back after a reload'); assert(!p.errors.length, p.errors.join()); await ctx.close();
}, 'browser');
test('a saved team of another sport stays as it is until the coach says yes, and undo brings it back', async b => {
  const [sport, { slug }] = ALL[0], first = await open(b, '/match-day/'), { ctx } = first; await first.p.fill('#names', NAMES.join('\n')); await first.p.check('[name="size"][value="7v7"]'); const before = await kept(first.p); await first.p.close();
  const { p } = await open(b, at(slug), { ctx }); assert(await p.isVisible('#other-sport'), 'no question'); same([await sportOn(p), await names(p), await kept(p)], ['football', NAMES.join('\n'), before], 'the team'); assert(/Football \/ Soccer/.test(await p.textContent('#other-words')) && (await p.textContent('#other-yes')).toLowerCase().includes(SPORTS[sport].name.toLowerCase()), await p.textContent('#other-sport'));
  await p.click('#other-no'); same([await p.isVisible('#other-sport'), await sportOn(p), await kept(p)], [false, 'football', before], 'no');
  await p.reload(); await p.click('#other-yes'); same([await p.isVisible('#other-sport'), await sportOn(p), await names(p), await p.isVisible('#names')], [false, sport, NAMES.join('\n'), true], 'yes'); same(await p.evaluate(() => document.activeElement.id), 'h-match', 'the keyboard has lost its place');
  await p.click('#undo'); same([await sportOn(p), await p.isChecked('[name="size"][value="7v7"]'), sorted(await kept(p))], ['football', true, sorted(before)], 'undo'); assert(!await p.isVisible('#other-sport'), 'asked again');
  await p.reload(); await p.click('#more-sports'); await p.click('#all-sports [data-sport="handball"]'); assert(!await p.isVisible('#other-sport'), 'still asks about a team that has changed'); await p.reload(); await p.click('#again'); await p.click('#yes'); assert(!await p.isVisible('#other-sport'), 'asks about nobody');
  await p.goto(`${BASE}/match-day/`); assert(!await p.isVisible('#other-sport'), 'on the main page'); assert(!p.errors.length, p.errors.join()); await ctx.close();
}, 'browser');

test('the question comes on every step, and never over a shared sheet', async b => {
  const [, { slug }] = ALL[0], { ctx, p } = await open(b, '/match-day/'); await p.fill('#names', NAMES.join('\n')); await p.click('#bar [data-go="line-up"]'); await p.click('#bar [data-go="plan"]'); await p.click('#share'); await p.evaluate(() => { navigator.share = async x => { window.sent = x.url; }; }); await p.click('#no-names'); await p.waitForFunction(() => window.sent); const link = await p.evaluate(() => window.sent);
  await p.goto(BASE + at(slug)); assert(await p.isVisible('#plan') && await p.isVisible('#other-sport'), 'on the plan'); const x = await open(b, `${at(slug)}${link.slice(link.indexOf('#'))}`, { ctx }); assert(await x.p.isVisible('#shared-title') && !await x.p.isVisible('#other-sport') && !await x.p.isVisible('h1') && !await x.p.isVisible('#also-for'), 'over a shared sheet'); assert(!x.p.errors.length, x.p.errors.join()); await ctx.close();
}, 'browser');

test('it fits: phones, a folded Duo, iPad and computer, also with large text; every link is large enough', async b => {
  for (const [, { slug }] of ALL) for (const [width, height, text] of [[320, 568], [320, 568, 2], [390, 664], [540, 720], [820, 1180], [1280, 800]]) {
    const { ctx, p } = await open(b, at(slug), { size: [width, height] }), what = `${slug}, ${width}${text ? ', large text' : ''}`; if (text) await p.addStyleTag({ content: 'html { font-size: 200%; }' });
    await p.locator('#about img').scrollIntoViewIfNeeded(); await p.waitForFunction(() => document.querySelector('#about img').naturalWidth > 0);
    const got = await p.evaluate(() => ({ wide: document.documentElement.scrollWidth - innerWidth, small: [...document.querySelectorAll('#also-for a, #also a')].filter(a => a.getBoundingClientRect().height < 43.5).map(a => a.textContent), out: [...document.querySelectorAll('h1, #about *')].filter(e => { const r = e.getBoundingClientRect(); return r.width && (r.left < -0.5 || r.right > innerWidth + 0.5); }).map(e => e.tagName), left: ['.top a', 'h1', '#match', '#about h2'].map(q => { const e = document.querySelector(q); return Math.round(e.getBoundingClientRect().left + parseFloat(getComputedStyle(e).paddingLeft)); }), top: document.querySelector('.sports').getBoundingClientRect().top + scrollY, below: document.querySelector('#about').getBoundingClientRect().top >= document.querySelector('#match').getBoundingClientRect().bottom - 1 }));
    same([got.wide <= 0, got.small, got.out, got.below], [true, [], [], true], what); assert(new Set(got.left).size === 1, `${what}: not in one line on the left: ${got.left}`); if (!text) assert(got.top < 300, `${what}: the tool begins at ${got.top}`); await ctx.close();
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
