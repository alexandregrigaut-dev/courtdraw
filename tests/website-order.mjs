// The homepage shows what coaches use most first, and the pages of our ads begin with
// a play that moves, like the homepage.
//
// Chromium and WebKit, the pages from this folder.
//
// Run: node tests/website-order.mjs [part of a test name]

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
const { pageOf } = require(path.join(ROOT, 'scripts/play-pages-data.js'));
const PLAYS = require(path.join(ROOT, 'tactics-library.js')), { PLAY_PAGES } = require(path.join(ROOT, 'scripts/play-pages-data.js')), read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const same = (got, want, what) => assert(JSON.stringify(got) === JSON.stringify(want), `${what}: ${JSON.stringify(got)}`);
const CAN = [['Animate Your Own Plays', 'Free'], ['Send a Play by Link', 'Free'], ['Save It as a Video Clip', 'Pro'], ['Draw on Match Video and Photos', 'Pro'], ['Plan a Training Session', 'Free'], ['Print or PDF', 'Pro']];
const ADS = { '/basketball-tactics-board/': ['basketball_pick_and_roll', '/plays/#basketball'], '/football-tactics-board/': ['football_overlap_left', '/plays/#football']};   // the page for PE teachers begins with a drill of a lesson: tests/pe-page.mjs

let browser;
const SCREENS = { 'smallest phone': [320, 568], iPhone: [390, 664], iPad: [820, 1180], computer: [1440, 900], 'phone on its side': [750, 343] };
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
const events = (page, name) => page.evaluate(n => (window.dataLayer || []).map(a => [...a]).filter(a => a[0] === 'event' && a[1] === n).map(a => a[2]), name);

test('the parts of the homepage stand in the order of use, light and dark in turn', async () => {
  const { ctx, page } = await open('computer', '/');
  same(await page.evaluate(() => [...document.querySelectorAll('section.part')].map(s => s.querySelector('h2').textContent)), [`${PLAYS.length} Plays, Step by Step`, 'How It Works', 'What You Can Do With CourtDraw', 'A Tactics Board for 34 Sports', 'Two Free Tools for the Match', 'Free for One Court. Pro for All of Them.', 'One Plan for Your Whole Staff', 'Questions', 'Draw Your First Play'], 'the parts');
  assert(await page.evaluate(() => [...document.querySelectorAll('section.part')].every((s, i, all) => !i || s.classList.contains('dark') !== all[i - 1].classList.contains('dark'))), 'two alike beside each other'); assert(await page.evaluate(() => document.querySelector('.pick').getBoundingClientRect().top < document.getElementById('plays').getBoundingClientRect().top), 'what do you coach'); await ctx.close();
});
test('on a computer five plays of a sport stand three and two, the two in the middle', async () => {
  const count = {}; for (const p of PLAYS) count[p.sport] = (count[p.sport] || 0) + 1;
  const { SPORTS } = require(path.join(ROOT, 'scripts/play-pages-data.js')), tiled = s => /class="play-groups"/.test(read(`${s}-tactics-board/index.html`)), five = Object.keys(SPORTS).filter(s => (tiled(s) ? /class="play-group many of-five"/.test(read(`${s}-tactics-board/index.html`)) : count[SPORTS[s]] === 5)); assert(five.some(tiled) && five.some(s => !tiled(s)), 'no sport with five plays');
  const { ctx, page } = await open('computer', '/'), wrong = [];
  for (const s of five) for (const width of [1440, 1000]) { await page.setViewportSize({ width, height: 900 }); await page.goto(`${BASE}/${s}-tactics-board/`, { waitUntil: 'domcontentloaded' });
    const { all, mid } = await page.evaluate(() => { const grid = document.querySelector('.plays-grid, .of-five .play-tiles'), g = grid.getBoundingClientRect(); return { mid: g.left + g.width / 2, all: [...grid.children].map(c => { const b = c.getBoundingClientRect(); return [Math.round(b.top), b.left, b.right]; }) }; }), rows = [...new Set(all.map(c => c[0]))].map(t => all.filter(c => c[0] === t));
    if (rows.map(r => r.length).join() !== '3,2' || rows.some(r => Math.abs((r[0][1] + r.at(-1)[2]) / 2 - mid) > 1)) wrong.push(`${s} ${width}: ${rows.map(r => r.length)}`); }
  same(wrong, [], 'the cards'); await ctx.close();
});
for (const size of ['smallest phone', 'iPhone', 'iPad', 'computer']) test(`${size}: six things to do, each with a picture of the app and "Free" or "Pro"`, async () => {
  const { ctx, page } = await open(size, '/');  await page.locator('#can').scrollIntoViewIfNeeded(); await page.waitForTimeout(400);
  const got = await page.evaluate(() => [...document.querySelectorAll('#can .thing')].map(c => { const i = c.querySelector('img'), b = c.getBoundingClientRect(), m = c.querySelector('.mark'), s = getComputedStyle(m); return { name: c.querySelector('h3').textContent, mark: m.textContent, seen: m.getClientRects().length > 0 && parseFloat(s.fontSize) >= 12, lazy: i.loading === 'lazy' && i.width > 0 && !!i.getAttribute('height'), src: i.getAttribute('src'), cut: c.scrollWidth > c.clientWidth + 1, t: b.top, h: b.height, w: b.width, l: b.left }; }));
  same(got.map(c => [c.name, c.mark]), CAN, 'the cards'); assert(got.every(c => c.seen && c.lazy && !c.cut), JSON.stringify(got)); for (const c of got) assert(fs.statSync(path.join(ROOT, c.src)).size < 25000, c.src);
  same(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0, 'the page is too wide');
  const row = page.locator('#can .can');
  if (size === 'computer') same(new Set(got.map(c => Math.round(c.t))).size, 2, 'rows');
  if (/phone|Phone/.test(size)) { same(new Set(got.map(c => Math.round(c.t))).size, 1, 'one row to swipe'); assert(got[1].l < SCREENS[size][0] - 20, 'nothing says that there are more'); assert(await page.evaluate(() => document.getElementById('can').offsetHeight) < 480, 'too high'); await row.evaluate(e => { e.scrollLeft = 9999; }); await page.waitForTimeout(300); assert(await row.evaluate(e => e.lastElementChild.getBoundingClientRect().right <= innerWidth), 'the last one'); same([await row.getAttribute('tabindex'), await row.getAttribute('role'), !!await row.getAttribute('aria-label')], ['0', 'group', true], 'with the keyboard'); }
  await ctx.close();
});
test('the address /#features, which our other pages link to, leads to what you can do, and for who is signed in to what follows', async () => {
  for (const size of ['iPhone', 'computer']) {
    const { ctx, page } = await open(size, '/#features', { still: true }); await page.waitForFunction(() => scrollY > 300); await page.waitForTimeout(300);
    const top = q => page.evaluate(q => Math.round(document.querySelector(q).getBoundingClientRect().top), q), at = await top('#can'); assert(at >= 60 && at < 110, `${size}: it starts at ${at}`);
    await page.evaluate(() => { document.querySelectorAll('[data-marketing]').forEach(e => { e.style.display = 'none'; }); location.hash = ''; }); await page.evaluate(() => { location.hash = 'features'; }); assert(await page.evaluate(() => document.getElementById('features').getClientRects().length > 0), `${size}: the place is gone with the sections`); await ctx.close();
  }
});
for (const size of ['smallest phone', 'iPhone', 'phone on its side', 'iPad']) test(`${size}: nothing shines through the open menu`, async () => {
  const { ctx, page } = await open(size, '/', { still: true }); await page.tap('#nav-hamburger'); await page.locator('#nav-mobile-menu').waitFor(); await page.waitForTimeout(400);
  const menu = () => page.locator('#nav-mobile-menu').screenshot(), before = await menu(); assert(before.equals(await menu()), 'two pictures of the same menu are not the same');
  await page.evaluate(() => { document.querySelector('.hero').style.visibility = 'hidden'; document.body.style.background = '#fff'; }); await page.waitForTimeout(200); assert(before.equals(await menu()), 'the page behind it can be seen'); await ctx.close();
});
for (const size of ['smallest phone', 'iPhone', 'iPad', 'computer']) test(`${size}: beside "See All Plays" a link leads to the quiz, and the page gets no longer`, async () => {
  const { ctx, page } = await open(size, '/'), quiz = page.locator('main a[href="/what-would-you-play/"]'); same(await quiz.count(), 1, 'links'); assert(fs.existsSync(path.join(ROOT, 'what-would-you-play/index.html')), 'the quiz');
  const is = await quiz.evaluate(a => { const l = a.getBoundingClientRect(), all = document.querySelector('#plays .btn').getBoundingClientRect(), high = document.documentElement.scrollHeight; a.style.display = 'none'; return { tap: l.height >= 44, beside: l.left >= all.right && l.top >= all.top - 4 && l.bottom <= all.bottom + 4, longer: high - document.documentElement.scrollHeight, first: l.top + scrollY > innerHeight, wide: document.documentElement.scrollWidth - innerWidth }; });
  same(is, { tap: true, beside: true, longer: 0, first: true, wide: 0 }, 'the link'); await ctx.close();
});
test('the Pro list has the order of the paywall and the same things', async () => {
  const { ctx, page } = await open('computer', '/'); same(await page.evaluate(() => [...document.querySelectorAll('#pricing .plan.pro li')].map(l => l.textContent)), ['All 38 courts', `Watch all ${PLAYS.length} plays move, step by step`, 'All your own plays move, up to 5 steps', `Change all ${PLAYS.length} ready-made plays, at least five in every sport`, 'Save a play as a video clip', 'Draw on match video and photos', 'Unlimited training sessions', 'All 20 ready-made PE lessons', 'Unlimited saved plays', 'Pictures without the mark, and PDF'], 'the list'); await ctx.close();
});
for (const [at, [id, more]] of Object.entries(ADS)) {
  test(`${at} begins with a play that moves, with the sentence of the step and the way to more plays`, async () => {
    for (const size of ['smallest phone', 'iPhone', 'iPad', 'computer']) {
      const { ctx, page } = await open(size, at); await page.waitForFunction(() => document.querySelector('.picture.ready')); await page.locator('.device').first().scrollIntoViewIfNeeded(); await page.locator('.hero-say').scrollIntoViewIfNeeded();
      const look = () => page.evaluate(() => { const svg = [...document.querySelectorAll('.picture [data-moves]')].find(s => s.getBoundingClientRect().width), b = e => e.getBoundingClientRect(), now = [...document.querySelectorAll('.hero-say p')].filter(p => getComputedStyle(p).visibility === 'visible'); return { at: [...svg.querySelectorAll('[data-t]')].map(t => t.getAttribute('transform')).join(), now: now.map(p => p.textContent).join('|'), high: document.querySelector('.sp-hero').offsetHeight, small: Math.min(...[...svg.querySelectorAll('[data-t] text')].map(t => b(t).height)), wide: document.documentElement.scrollWidth - innerWidth, over: getComputedStyle(document.getElementById('hero-again')).visibility }; });
      const seen = []; for (let i = 0; i < 60; i++) { const l = await look(); seen.push(l); if (l.over === 'visible') break; await page.waitForTimeout(350); }
      const beats = PLAY_PAGES.find(p => p.id === id).beats; assert(new Set(seen.map(s => s.at)).size > 5, `${size}: it does not move`); same(new Set(seen.map(s => s.now)).size, beats.length, `${size}: sentences`); same(new Set(seen.map(s => s.high)).size, 1, `${size}: it jumps`); same(seen.at(-1).over, 'visible', `${size}: Play again`); assert(seen[0].small >= 10, `${size}: labels ${seen[0].small}`); same(seen[0].wide, 0, `${size}: too wide`);
      const link = page.locator('.under-play a'); same([await link.textContent(), await link.getAttribute('href')], ['More plays, step by step', more], size); assert((await link.boundingBox()).height >= 40, 'a small link'); assert(!page.wrong.length, page.wrong.join()); await ctx.close(); }
  });
  test(`${at}: the sentences are true for the play, and the picture is there without JavaScript`, async () => {
    const text = read(`${at.slice(1)}index.html`), own = [...text.matchAll(/<div class="hero-say">([\s\S]*?)<\/div>/g)][0][1].replace(/<b>\d<\/b> /g, '').match(/<p>[\s\S]*?<\/p>/g).map(p => p.replace(/<[^>]+>/g, '')), beats = PLAY_PAGES.find(p => p.id === id).beats;
    same(own, beats.map(b => b.steps.map(s => s.say).join(' ')), 'the sentences');
    const { ctx, page } = await open('iPhone', at, { js: false }); assert(await page.locator('.device svg.upright').first().isVisible() && !await page.locator('#hero-again').isVisible(), 'without JavaScript'); await ctx.close();
    assert(text.indexOf('play-motion.js') > text.indexOf("addEventListener('load'") && !/<script[^>]*play-motion/.test(text), 'the script comes after the page');
  });
}
test('on a phone the line about the free court stands under the play, as on the homepage; on the page for PE teachers and on larger screens it stands at the button', async () => {
  for (const address of [...Object.keys(ADS), '/pe-teachers/']) for (const size of ['smallest phone', 'iPhone', 'iPad', 'computer']) {
    const { ctx, page } = await open(size, address);
    const o = await page.evaluate(() => { const box = q => { const b = document.querySelector('.ad-hero ' + q).getBoundingClientRect(); return { top: b.top + scrollY, bottom: b.bottom + scrollY, left: b.left, right: b.right }; };
      const links = [...document.querySelectorAll('.ad-hero .btn-primary, .ad-hero .pe-go .btn, .ad-hero .play')].map(a => a.getBoundingClientRect().bottom + scrollY); return { line: box('.under'), device: box('.device'), picture: box('.picture'), above: Math.max(...links), all: document.querySelectorAll('.ad-hero .under').length, wide: document.documentElement.scrollWidth - innerWidth, end: box('.container').bottom }; });
    const what = `${address} ${size}: ${JSON.stringify(o)}`; assert(o.all === 1 && o.wide <= 0, what);
    // For teachers what is free is said directly under the two buttons; on a phone both stand under the drill.
    if (address === '/pe-teachers/') assert(o.line.top >= o.above && o.line.top - o.above < 20 && (/phone/i.test(size) ? o.line.top >= o.device.bottom : o.line.bottom <= o.device.top || o.line.right <= o.device.left), what);
    else if (/phone/i.test(size)) assert(o.line.top >= o.picture.bottom && o.line.bottom <= o.end + 1 && o.device.top - o.above >= 8 && o.device.top - o.above <= 26, what);
    else assert(o.line.top >= o.above && (o.line.bottom <= o.device.top || o.line.right <= o.device.left), what);
    await ctx.close();
  }
});
test('"More plays" opens the list on the sport', async () => {
  for (const [at, sport] of [['/plays/#football', 'football'], ['/plays/#basketball', 'basketball'], ['/plays/', ''], ['/plays/#nothing', '']]) { const { ctx, page } = await open('iPhone', at); await page.waitForTimeout(200); same(await page.evaluate(() => [document.getElementById('pl-sport').value, [...new Set([...document.querySelectorAll('.play-card:not([hidden])')].map(c => c.dataset.sport))].length === 1]), [sport, !!sport], at); await ctx.close(); }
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
