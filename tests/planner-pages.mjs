// The pages for coaches who look for a planner, and the guide "How to Plan a Training
// Session": their words, the trainings in them, the links to them, and every screen.
//
// Chromium and WebKit, the pages from this folder, Firebase replaced by a stub.
//
// Run: node tests/planner-pages.mjs [part of a test name]

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';
import { tried } from './lib/why.mjs';

const require = createRequire(import.meta.url);
function loadPlaywright() {
  for (const id of ['playwright', 'playwright-core', '/opt/node-tools/node_modules/playwright/index.js', '/opt/node22/lib/node_modules/playwright/index.js']) {
    try { return require(id); } catch { /* try next */ }
  }
  throw new Error('Playwright not found. Install it:  npm i -g playwright');
}
const pw = loadPlaywright();
const ROOT = process.env.ROOT || path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const tests = [];
const test = (name, fn) => tests.push({ name, fn });
function assert(cond, msg) { if (!cond) throw new Error(msg || 'assertion failed'); }

const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png' };
const srv = http.createServer(async (q, r) => {
  const u = new URL(q.url, 'http://x');
  const f = path.join(ROOT, u.pathname === '/app' ? 'courtdraw-app.html' : decodeURIComponent(u.pathname).replace(/\/$/, '/index.html'));
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'text/plain' });
  fs.createReadStream(f).pipe(r);
});
await new Promise(r => srv.listen(0, '127.0.0.1', r));
const BASE = `http://127.0.0.1:${srv.address().port}`;

const FIREBASE = `
const none = () => ({});
export const initializeApp = none, getFirestore = none, doc = none, collection = none, arrayUnion = none;
export const getAuth = () => ({ currentUser: null, authStateReady: async () => {} });
export const onAuthStateChanged = (a, cb) => { setTimeout(() => cb(null), 0); return () => {}; };
const later = async () => ({ exists: () => false, data: none, docs: [], forEach() {}, empty: true });
export const getDoc = later, getDocs = later, setDoc = later, deleteDoc = later;
export const signOut = later, signInWithPopup = later, setPersistence = later, updateProfile = later,
  createUserWithEmailAndPassword = later, signInWithEmailAndPassword = later, sendPasswordResetEmail = later;
export const getAdditionalUserInfo = none, browserLocalPersistence = {}, browserSessionPersistence = {};
export class GoogleAuthProvider { setCustomParameters() {} }
`;
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const same = (got, want, what) => assert(JSON.stringify(got) === JSON.stringify(want), `${what}: ${JSON.stringify(got)}`);

let browser;
const SCREENS = { 'smallest phone': [320, 568], iPhone: [390, 664], iPad: [820, 1180], computer: [1440, 900], 'phone on its side': [750, 343], Duo: [951, 586] };
async function open(size, address, { still = false, js = true, choice = 'no', storage = {}, theme = 'dark', plan = '', before } = {}) {
  const [width, height] = SCREENS[size], touch = size !== 'computer';
  const ctx = await browser.newContext({ viewport: { width, height }, hasTouch: touch, isMobile: touch, serviceWorkers: 'block', reducedMotion: still ? 'reduce' : 'no-preference', javaScriptEnabled: js });
  await ctx.addInitScript(s => { for (const [k, v] of Object.entries(s)) if (localStorage.getItem(k) === null) localStorage.setItem(k, v); },
    { courtdraw_privacy_choice: JSON.stringify({ v: 1, choice, at: new Date().toISOString() }), cd_welcomed: '1', pwa_banner_dismissed: '1', courtdraw_free_court: 'basketball_half', ...storage });
  await ctx.route(u => u.origin !== BASE, r => r.abort());
  await ctx.route('https://www.gstatic.com/firebasejs/**', r => r.fulfill({ contentType: 'text/javascript', body: FIREBASE, headers: { 'access-control-allow-origin': '*' } }));
  await ctx.route(/\/(api|\.netlify\/functions)\//, r => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ plays: [], total: 0 }) }));
  if (before) await before(ctx);
  const page = await ctx.newPage(); page.setDefaultTimeout(8000); page.wrong = []; page.on('pageerror', e => page.wrong.push(e.message));
  await page.goto(BASE + address);
  if (address.startsWith('/app')) { await page.waitForFunction(() => document.querySelector('.player-token')); await page.evaluate(([t, p]) => { document.documentElement.setAttribute('data-theme', t); if (p) state[p] = true; }, [theme, plan]); }
  return { ctx, page };
}

const { PAGES, ORDER, GUIDE } = require('../scripts/planner-pages-data.js'), { pageOf, FREE_MOVES } = require('../scripts/play-pages-data.js'), LIBRARY = require('../tactics-library.js');
const TRAININGS = JSON.parse(read('src/example-trainings.json')), ALL = [...PAGES, GUIDE], fileOf = g => `${g.address.slice(1)}index.html`;
const plain = t => t.replace(/<(script|style)[\s\S]*?<\/\1>/g, ' ').replace(/<\/?(?:span|a|strong)\b[^>]*>/g, '').replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&#39;|&rsquo;/g, '’').replace(/&quot;/g, '"').replace(/\u2011/g, '-').replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').trim();
const mainOf = g => read(fileOf(g)).match(/<main>[\s\S]*<\/main>/)[0], dataOf = g => JSON.parse(read(fileOf(g)).match(/ld\+json">([\s\S]*?)<\/script>/)[1])['@graph'];
const cells = row => [...row.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map(m => m[1]), planOf = g => [...mainOf(g).match(/<table class="pp-cards pp-plan"[\s\S]*?<\/table>/)[0].matchAll(/<tr role="row">(<td[\s\S]*?)<\/tr>/g)].map(m => cells(m[1]));

for (const g of ALL) test(`${g.address}: title, description, address and way back`, () => {
  const html = read(fileOf(g)), title = html.match(/<title>([^<]*)/)[1], about = html.match(/name="description" content="([^"]*)/)[1];
  assert(title.length < 60, `title ${title.length}`); assert(about.length < 155, `description ${about.length}`); assert(!/[{}]|\[\[|undefined/.test(title + about + plain(mainOf(g))), 'a place that was not filled');
  for (const mark of ['rel="canonical" href', 'og:url" content']) assert(html.includes(`${mark}="https://courtdraw.app${g.address}"`), mark); same((html.match(/<h1/g) || []).length, 1, 'headlines'); assert(!/noindex/.test(html), 'hidden from Google');
  const crumbs = dataOf(g).find(x => x['@type'] === 'BreadcrumbList').itemListElement; same(crumbs.at(-1).item, `https://courtdraw.app${g.address}`, 'the last step'); same([...html.match(/<ol class="bc-list">[\s\S]*?<\/ol>/)[0].matchAll(/<li>([\s\S]*?)<\/li>/g)].map(m => plain(m[1])), crumbs.map(c => c.name), 'the way');
});
test('the questions are the same for people and for Google', () => {
  for (const g of ALL) { const seen = [...mainOf(g).matchAll(/<div class="faq-item">\s*<h3>([\s\S]*?)<\/h3>\s*<p>([\s\S]*?)<\/p>/g)].map(m => [plain(m[1]), plain(m[2])]);
    same(seen.length, 4, g.address); same(seen, dataOf(g).find(x => x['@type'] === 'FAQPage').mainEntity.map(q => [q.name, q.acceptedAnswer.text]), g.address); }
});
test('the table of every page is the training that the app opens, minute by minute', () => {
  for (const g of ALL) { const t = TRAININGS[g.training], rows = planOf(g); let at = 0; same(rows.length, t.plays.length, `${g.address} parts`);
    t.plays.forEach((b, i) => { const [from, much, part, note] = rows[i], play = b.libraryId && LIBRARY.find(p => p.id === b.libraryId); same([plain(from), plain(much), plain(part).replace(/ Moves free$/, ''), plain(note)], [`${at}`, `${b.duration}`, play ? play.name : b.name, b.note || ''], g.address); at += b.duration;
      if (play) { assert(part.includes(`href="${pageOf(play.id)}"`), `${play.name}: its page`); same(/Moves free/.test(part), FREE_MOVES.includes(play.id), `${play.name}: free or not`); const picture = part.match(/src="([^"]+)"/)[1]; assert(fs.existsSync(path.join(ROOT, picture)), picture); } });
    same(at, t.target, `${g.address} together`); assert(mainOf(g).includes(`href="/app?training=${g.training}"`), `${g.address}: the button`); }
});
test('nobody stands in a line: the groups, the cones and the minute to change them', () => {
  for (const g of ALL) assert(/<\/table>\s*<p>Stop each part one minute early\. You need it to change groups and move the cones\.<\/p>/.test(mainOf(g)), `${g.address}: the minute for the change`);
  const notes = name => TRAININGS[name].plays.map(b => `${b.name || b.libraryId}: ${b.note || ''}`).join('\n'), t = k => plain(mainOf(PAGES.find(p => p.key === k)));
  assert(!/chair/i.test(t('basketball')) && /Two groups of three/.test(notes('basketball-layup')) && /two groups of three/.test(t('basketball')) && t('basketball').includes('Play fast (needs the whole court)') && t('basketball').includes('Beat a zone (from age 12)'), 'basketball');
  assert(/Both wings play at the same time/.test(notes('football-wing')) && /wings, and they take turns|One rests|stops at the penalty spot/.test(t('football')) === false && /arrives at the penalty spot together with the ball/.test(notes('football-wing')), 'football');
  assert(/3-on-3 on two small courts side by side/.test(notes('volleyball-attack')) && !/6-on-6/.test(t('volleyball')) && /No loose balls under the net/.test(notes('volleyball-attack')), 'volleyball'); assert(/Three games of five minutes, with half a minute of rest/.test(notes('futsal-pivot')) && TRAININGS['futsal-pivot'].plays.find(b => b.kind === 'game').duration === 16, 'futsal');
  for (const [name, x] of Object.entries(TRAININGS)) for (const b of x.plays) assert((b.note || '').length <= 300 && (b.name || '').length <= 50, `${name}: longer than the planner allows`);
});
test('the tables with minutes add up', () => {
  const main = PAGES.find(p => p.key === 'main').before.find(x => x.numbers).numbers; main[0].slice(1).forEach((t, i) => same(main.slice(1).reduce((n, r) => n + r[i + 1], 0), parseInt(t, 10), t));
  const three = PAGES.find(p => p.key === 'basketball').own.find(x => x.minutes).table.slice(1), own = TRAININGS['basketball-layup'].plays.filter(b => b.libraryId).reduce((n, b) => n + b.duration, 0); for (const r of three) same(r.slice(1).reduce((n, c) => n + +c.split(', ')[1], 0), own, r[0]);
  const rows = GUIDE.draft.slice(1), last = rows.pop(); same([1, 3].map(i => rows.reduce((n, r) => n + r[i], 0)), [last[1], last[3]], 'the first draft');
  const sent = TRAININGS[GUIDE.training].plays.filter(b => b.duration).map(b => b.duration); same(rows.map(r => r[3]).filter(Boolean), sent, 'the draft leads to the plan');
});
test('the numbers of plays and sports are those of the library', () => {
  const words = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'], sports = new Set(LIBRARY.map(p => p.sport)).size;
  for (const g of PAGES.filter(p => p.sport)) { const n = LIBRARY.filter(p => p.sport === g.sport).length, said = [...plain(mainOf(g)).matchAll(/(?:all|from|and|with) (\w+) (?:basketball|football|volleyball|futsal) (?:plays|moves)/g)].map(m => m[1]); assert(said.length, g.address); for (const w of said) assert(w === `${n}` || w === words[n], `${g.address}: ${w}, the library has ${n}`); }
  for (const g of [PAGES.find(p => p.key === 'main'), GUIDE]) for (const m of plain(mainOf(g)).matchAll(/(\d+) sports/g)) same(+m[1], sports, g.address);
  // the plays that move for everybody: as many in every sport, and the sentences about a training fit its plays
  const free = new Set([...new Set(LIBRARY.map(p => p.sport))].map(s => LIBRARY.filter(p => p.sport === s && FREE_MOVES.includes(p.id)).length)), said = words[[...free][0]]; same(free.size, 1, 'free plays in every sport');
  assert(plain(mainOf(PAGES.find(p => p.key === 'main'))).includes(`; ${said} in each sport move`) && plain(mainOf(PAGES.find(p => p.key === 'futsal'))).includes(`the ${said} free moves play`), `the page does not say ${said}`);
  const moving = key => TRAININGS[PAGES.find(p => p.key === key).training].plays.filter(b => b.libraryId).map(b => FREE_MOVES.includes(b.libraryId)); same(moving('futsal'), [true, true, false], 'futsal: the first two are free'); same(moving('main').filter(Boolean).length, 2, 'tennis: both with a serve are free');
});
test('no word that does not fit the app', () => {
  for (const g of ALL) { const t = plain(mainOf(g)); assert(!/tested on court|drawings? (?:follow|behind)|own plays in steps/i.test(t), `${g.address}: ${t.match(/.{30}(?:tested on court|drawings? (?:follow|behind)|own plays in steps).{10}/i)}`); if (g.key) assert(t.includes('Every ready-made play moves, and all your own plays in up to 5 steps'), `${g.address}: Pro`); }
});
test('what the app calls a training is a training here too; the names people search for stay', () => {
  for (const g of PAGES) { const html = mainOf(g), t = plain(html), says = [...html.matchAll(/class="btn[^>]*>([^<]*)</g)].map(m => m[1]);
    same([...new Set(says)], ['Plan My Free Training', 'Open This Training'], `${g.address}: the buttons`); assert(t.includes('One training is free'), `${g.address}: what is free`);
    same(t.match(/\b(?:one|this|my|the|a second|a new|every|minute) (?:session|practice)s?(?= (?!planner|plan\b))[^.]{0,20}/gi) || [], [], g.address); }
});
test('the pages lead to each other, and the others lead to them', () => {
  for (const g of PAGES) for (const k of ORDER.filter(x => x !== g.key)) assert(mainOf(g).includes(`href="${PAGES.find(p => p.key === k).address}"`), `${g.address} to ${k}`);
  const main = '/training-session-planner/', says = (file, to, words) => assert(new RegExp(`href="${to}"[^>]*>${words.replace('?', '\\?')}<`).test(read(file)), `${file}: ${words}`);
  says('index.html', main, 'Plan a training, free'); says('plays/index.html', main, 'Put these plays into a training'); says('pe-teachers/index.html', main, 'Plan your own lesson'); says('netlify/functions/play-page.js', main, 'Plan a training');
  for (const g of PAGES.filter(p => p.sport)) { const s = g.sport.toLowerCase(); says(`${s}-tactics-board/index.html`, g.address, 'Plan a 60-minute training');
    // A play leads into a training by one line only, the one that takes it along.
    for (const d of fs.readdirSync(path.join(ROOT, 'plays', s))) { const t = mainOf({ address: `/plays/${s}/${d}/` }); same([t.includes(g.address), (t.match(/href="\/app\?training=1&add=/g) || []).length], [false, 1], `plays/${s}/${d}`); } }
  for (const s of ['basketball', 'football']) says(`match-day/${s}/index.html`, PAGES.find(p => p.key === s).address, 'And the training before the match?');
  for (const g of PAGES) { assert(read('sitemap.xml').includes(`<loc>https://courtdraw.app${g.address}</loc>`), `${g.address} in the map`); assert(read('llms.txt').includes(`](https://courtdraw.app${g.address})`), `${g.address} in llms.txt`); assert(read('netlify.toml').includes(`from = "${g.address.slice(0, -1)}"`), `${g.address} without the last stroke`); }
});
test('the lessons and the two guides about drawing a play lead to the planner', () => {
  for (const [f, to, words] of [['lessons/index.html', 'training-session-planner', 'Plan your own lesson'], ['guides/how-to-design-a-football-play/index.html', 'training-session-planner', 'Plan a training'], ['guides/how-to-design-a-basketball-play/index.html', 'basketball-practice-planner', 'Plan a basketball training']])
    same((read(f).match(new RegExp(`href="/${to}/"[^>]*>${words}</a>`, 'g')) || []).length, 1, f);
});
test('every page with a footer has the planner under Product, and no link has the old name of the guide', () => {
  const pages = (dir = '.') => fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true }).flatMap(f => (/^(node_modules|tests|\.)/.test(f.name) ? [] : f.isDirectory() ? pages(path.join(dir, f.name)) : f.name.endsWith('.html') ? [path.join(dir, f.name)] : []));
  for (const f of pages()) { const t = read(f); const foot = t.match(/<footer[\s\S]*<\/footer>/)?.[0] || ''; if (/<a href="\/plays\/">Plays, step by step<\/a>/.test(foot)) same((foot.match(/<li><a href="\/training-session-planner\/">Training planner<\/a><\/li>/g) || []).length, 1, f); assert(!/>(?:How to )?Build a Training Session Plan</.test(t), `${f}: the old name`); }
});

for (const g of ALL) test(`${g.address}: fits every screen, and what you press is large enough`, async () => {
  for (const size of Object.keys(SCREENS)) { const { ctx, page } = await open(size, g.address);
    const bad = await page.evaluate(() => { const W = document.documentElement.clientWidth, out = []; if (document.documentElement.scrollWidth > W) out.push(`${document.documentElement.scrollWidth - W} too wide`);
      for (const e of document.querySelectorAll('main *')) { if (e.closest('svg, thead') || !e.getClientRects().length) continue; const r = e.getBoundingClientRect(); if (r.right > W + 1 || r.left < -1) out.push(`${e.tagName}.${e.className} at ${Math.round(r.right)}`); }
      if (W < 700) for (const a of document.querySelectorAll('main .btn, main .under-play a, .pp-names a, .pp-see')) if (a.getBoundingClientRect().height < 43) out.push(`${a.textContent} is ${Math.round(a.getBoundingClientRect().height)} high`); return out.slice(0, 4); });
    assert(!bad.length && !page.wrong.length, `${size}: ${[...bad, ...page.wrong].join(' | ')}`); await ctx.close(); }
});
test('the first screen of a phone: headline, two sentences, the button, and the play that moves', async () => {
  for (const g of PAGES) { const { ctx, page } = await open('iPhone', g.address); const see = await page.evaluate(() => { const at = q => document.querySelector(q).getBoundingClientRect(); return { button: at('.ad-hero .btn').bottom, device: at('.ad-hero .device').top, high: innerHeight }; });
    assert(see.button < see.high * .7 && see.device < see.high * .75, `${g.address} ${JSON.stringify(see)}`);
    const look = () => page.evaluate(() => document.querySelector('.ad-hero .device svg').innerHTML), first = await look(); let moved = false; await page.evaluate(() => scrollTo(0, 120)); for (let i = 0; i < 40 && !moved; i++) { await page.waitForTimeout(100); moved = (await look()) !== first; } assert(moved, `${g.address}: it stands still`); await ctx.close(); }
});
test('the link to more plays stands in the middle under the picture', async () => {
  for (const size of ['iPhone', 'computer']) for (const g of [PAGES.find(p => p.key === 'main'), PAGES.find(p => p.key === 'basketball'), GUIDE]) { const { ctx, page } = await open(size, g.address);
    const mid = await page.evaluate(() => ['.device', '.under-play a', '.under-play button'].map(q => { const r = document.querySelector(q).getBoundingClientRect(); return r.left + r.width / 2; })); assert(mid.every(x => Math.abs(x - mid[0]) < 2), `${g.address} on ${size}: ${mid}`); await ctx.close(); }
});
test('the play of the guide moves when you reach it', async () => {
  const { ctx, page } = await open('iPhone', GUIDE.address); await page.locator('.device').scrollIntoViewIfNeeded(); await page.evaluate(() => document.querySelector('.device').scrollIntoView({ block: 'center' }));
  const look = () => page.evaluate(() => document.querySelector('.device svg').innerHTML), first = await look(); let moved = false; for (let i = 0; i < 50 && !moved; i++) { await page.waitForTimeout(100); moved = (await look()) !== first; } assert(moved, 'it stands still'); await ctx.close();
});
test('a table on a computer, cards on a phone, and a table for a screen reader on both', async () => {
  for (const size of ['iPhone', 'computer']) for (const g of [PAGES[0], GUIDE]) { const { ctx, page } = await open(size, g.address), card = size === 'iPhone';
    same(await page.locator('.pp-plan').evaluate(t => getComputedStyle(t).display), card ? 'block' : 'table', size); const rows = await page.getByRole('table').last().getByRole('row').count(); assert(rows > 5, `${size}: ${rows} rows`); same(await page.locator('.pp-plan').getByRole('columnheader').count(), 4, 'the heads');
    const says = await page.locator('.pp-plan tbody tr').nth(1).evaluate(r => r.querySelector('.at') && getComputedStyle(r.querySelector('.at'), '::before').content); same(says, card ? '"From minute "' : 'none', size); await ctx.close(); }
});
test('all of it is there without JavaScript', async () => {
  for (const g of ALL) { const { ctx, page } = await open('iPhone', g.address, { js: false }); for (const q of ['h1', '.pp-plan', '.faq-item >> nth=3', 'main .btn >> nth=0', '.device svg.upright']) assert(await page.locator(q).first().isVisible(), `${g.address}: ${q}`); await ctx.close(); }
});
test('"Plan My Free …" opens the builder on the sport of the page', async () => {
  for (const g of PAGES) { const { ctx, page } = await open('iPhone', g.address, { storage: { courtdraw_free_court: '' } }); await page.locator('.ad-hero .btn').tap(); await page.locator('#modal-session.open').waitFor({ timeout: 15000 });
    if (g.court) same(await page.evaluate(() => state.courtId || state.court?.id || state.currentCourt), g.court, g.address); assert(!page.wrong.length, page.wrong.join()); await ctx.close(); }
});
test('"Open This …" opens the training of the page, and it can be changed', async () => {
  for (const g of ALL) { const { ctx, page } = await open('iPhone', g.address); await page.locator(`a[href="/app?training=${g.training}"]`).tap(); await page.getByRole('button', { name: 'Change this training' }).waitFor({ timeout: 15000 });
    assert((await page.evaluate(() => document.body.innerText)).includes('Example training from CourtDraw'), g.address); await ctx.close(); }
});
test('which page and which button somebody used is counted, once', async () => {
  for (const [g, name] of [[PAGES[0], 'futsal'], [GUIDE, 'guide']]) { const { ctx, page } = await open('computer', g.address); await page.evaluate(() => { window.seen = []; window.gtag = (...a) => seen.push(a); document.addEventListener('click', e => e.preventDefault()); });
    for (const b of await page.locator('main .btn').all()) await b.click(); const seen = (await page.evaluate(() => seen)).filter(a => a[1] === 'planner_page_open').map(a => [a[2].page, a[2].button]); same(seen, name === 'guide' ? [['guide', 'planner'], ['guide', 'example'], ['guide', 'planner_below']] : [[name, 'plan'], [name, 'example'], [name, 'plan_below']], g.address); await ctx.close(); }
});

let passed = 0, failed = 0;
const wanted = tests.filter(t => t.name.toLowerCase().includes((process.argv[2] || '').toLowerCase()));
for (const engine of (process.env.ENGINES || 'chromium,webkit').split(',')) {
  try { browser = await pw[engine].launch(); }
  catch (e) {
    // Never silent: a skipped engine must not look like a passing one. In CI
    // it is a failure, because the workflow installs both.
    if (process.env.CI || engine === 'chromium') throw e;
    console.log(`  – WebKit is not installed here: its ${wanted.length} tests did NOT run`);
    continue;
  }
  const queue = [...wanted];
  await Promise.all([1, 2, 3].map(async () => {
    for (let t; (t = queue.shift());) {
      try { await tried(t, engine, browser); console.log(`  ✓ [${engine}] ${t.name}`); passed++; }
      catch (e) { console.log(`  ✗ [${engine}] ${t.name}\n      ${String(e.message).split('\n')[0]}`); failed++; }
    }
  }));
  await browser.close();
}
srv.close();
console.log(`\n${passed}/${passed + failed} passed`);
process.exit(failed ? 1 : 0);
