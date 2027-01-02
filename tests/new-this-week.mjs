// New plays every week: the row "New this week" in the Plays window of the app and on
// /plays/, "New" on a play for 14 days, and the line that asks for a missing play.
//
// The real pages in Chromium and WebKit, Firebase replaced by a stub.
//
// Run: node tests/new-this-week.mjs [part of a test name]

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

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
const ROOT = process.env.ROOT || path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const tests = [];
const test = (name, fn) => tests.push({ name, fn });
function assert(cond, msg) { if (!cond) throw new Error(msg || 'assertion failed'); }

const MIME = { '.html':'text/html', '.js':'text/javascript', '.css':'text/css', '.json':'application/json', '.svg':'image/svg+xml', '.png':'image/png' };
const srv = http.createServer(async (q, r) => {
  const u = new URL(q.url, 'http://x');
  const f = path.join(ROOT, ({ '/app': 'courtdraw-app.html', '/community': 'community.html' })[u.pathname] || decodeURIComponent(u.pathname).replace(/\/$/, '/index.html'));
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
const LIBRARY = require(path.join(ROOT, 'tactics-library.js'));
// What the server sends: the plays of coaches.
const COACH = { id: 'coach-play', name: 'By a coach', authorName: 'coach_anna', sport: 'Table Tennis', courtId: 'table_tennis', objects: [], phases: [], currentPhase: 0, saveCount: 0,
  tokens: [{ team: 'blue', label: 'QB', pct: [0.4, 0.5] }, { team: 'ball', label: '', pct: [0.5, 0.5] }] };
// One coach uses the id of a play of ours: it is still a play of a coach.
const PLAYS = [COACH, { ...COACH, id: 'basketball_pick_and_roll', name: 'Horns of a coach' }];
const { PLAY_PAGES, pageOf } = require(path.join(ROOT, 'scripts/play-pages-data.js'));

let browser;
const SCREENS = { iPhone: [390, 664, true], 'Android phone': [412, 785, true], 'small phone': [360, 640, true], 'phone on its side': [750, 343, true], iPad: [820, 1106, true], computer: [1440, 900, false] };
async function open(address, { size = 'computer', storage = {}, now = '2027-01-22T12:00:00Z', days = DAYS } = {}) {
  const [width, height, touch] = SCREENS[size];
  const ctx = await browser.newContext({ viewport: { width, height }, hasTouch: touch, isMobile: touch, serviceWorkers: 'block' });
  await ctx.addInitScript(s => { for (const [k, v] of Object.entries(s)) if (localStorage.getItem(k) === null) localStorage.setItem(k, v); },
    { courtdraw_privacy_choice: JSON.stringify({ v: 1, choice: 'no', at: new Date().toISOString() }), cd_welcomed: '1', pwa_banner_dismissed: '1', courtdraw_free_court: 'american_football', ...storage });
  await ctx.route(u => u.origin !== BASE, r => r.abort());
  await ctx.route('https://www.gstatic.com/firebasejs/**', r => r.fulfill({ contentType: 'text/javascript', body: FIREBASE, headers: { 'access-control-allow-origin': '*' } }));
  await ctx.route(/\/(api|\.netlify\/functions)\//, r => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ plays: PLAYS, total: PLAYS.length }) }));
  await ctx.route(/\/tactics-library\.js/, async r => r.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(path.join(ROOT, 'tactics-library.js'), 'utf8') + `\nObject.keys(PLAY_DAYS).forEach(k => delete PLAY_DAYS[k]); Object.assign(PLAY_DAYS, ${JSON.stringify(days)});` }));
  const page = await ctx.newPage(); page.setDefaultTimeout(8000);
  await page.clock.setFixedTime(new Date(now)); await page.goto(BASE + address);
  await page.waitForFunction(() => document.querySelector('.player-token'));
  return { ctx, page };
}
// The Community of the app, with the plays of one sport.
async function community(page, sport = 'All') {
  await page.evaluate(() => openCommunityLibrary());
  await page.waitForFunction(() => window.__communityPlays?.length);
  await page.waitForTimeout(250);
  await page.evaluate(s => { commLibState.sport = s; commLibState.page = 0; renderCommunityGrid(); }, sport);
}

// Three plays of this Thursday, two of the one before, one that is older.
const DAYS = { basketball_flex: '2027-01-21', amfootball_screen_pass: '2027-01-21', tennis_doubles_poach: '2027-01-21', football_overlap_left: '2027-01-14', amfootball_double_slants: '2027-01-14', basketball_horns: '2027-01-07' };
const nameOf = id => LIBRARY.find(p => p.id === id).name, sportOf = id => LIBRARY.find(p => p.id === id).sport;
const rowOf = page => page.evaluate(() => { const r = document.querySelector('#community-lib-grid .comm-new'); return r && { first: r.parentNode.firstElementChild === r, head: r.querySelector('h3').textContent, cards: [...r.querySelectorAll('.comm-card')].map(c => c.querySelector('.comm-card-name').textContent), sports: [...r.querySelectorAll('.comm-sport-badge')].map(b => b.textContent), fresh: r.querySelectorAll('.comm-fresh').length }; });

test('the library knows the day of a new play, and for how long it is new', () => {
  for (const id of Object.keys(DAYS)) assert(LIBRARY.some(p => p.id === id), `${id} is not in the library any more: take another one here`);
  const win = {}; new Function('window', 'module', fs.readFileSync(path.join(ROOT, 'tactics-library.js'), 'utf8') + "\nObject.assign(PLAY_DAYS, { a: '2027-01-21' }); window.days = PLAY_DAYS;")(win, undefined);
  const at = t => win.playAge('a', Date.parse(t)); assert(at('2027-01-21T11:00:00Z') < 1 && at('2027-02-03T23:00:00Z') < 14 && at('2027-02-04T01:00:00Z') >= 14 && win.playAge('b') === Infinity, 'the age');
  const { PLAY_PAGES } = require(path.join(ROOT, 'scripts/play-pages-data.js')); delete win.days.a; assert(JSON.stringify(win.days) === JSON.stringify(Object.fromEntries(PLAY_PAGES.filter(p => p.since).map(p => [p.id, p.since]))), 'not the days of the data');
});

test('app: the newest plays stand in a row at the top, the sport of the coach first, with the way to see them', async () => {
  const { ctx, page } = await open('/app'); await community(page, 'American Football'); let r = await rowOf(page);
  assert(r && r.first && r.head === 'New this week' && r.cards.length === 3 && r.cards[0] === nameOf('amfootball_screen_pass') && r.fresh === 3, JSON.stringify(r));
  await page.evaluate(() => commSelectSport('Tennis')); r = await rowOf(page); assert(r.sports[0] === 'Tennis' && r.cards.length === 3, `tennis chosen: ${r.sports}`);
  await page.evaluate(() => commSelectSport('All')); r = await rowOf(page); assert(r.sports[0] === 'American Football', `all sports, on the court of American football: ${r.sports}`);
  // Free coaches see them as drawings; moving is Pro.
  const link = page.locator('.comm-new .comm-steps').first(); assert(/part of Pro/.test(await link.getAttribute('aria-label')) && await link.locator('b.pro').isVisible(), 'it does not say Pro');
  await link.click(); await page.locator('#modal-paywall.open').waitFor(); assert((await page.locator('#paywall-hero-title').textContent()).includes(nameOf('amfootball_screen_pass')), 'another play'); await ctx.close();
});
test('app: a tap on a card of the row opens exactly this play, and so does one in the list under it', async () => {
  const { ctx, page } = await open('/app');
  const opened = async card => { await community(page); await page.evaluate(() => { window.__got = null; window.loadCommunityPlay = t => { window.__got = t.id; }; }); const name = await card.locator('.comm-card-name').textContent(); await card.locator('.comm-card-open').click({ position: { x: 20, y: 12 } }); await page.waitForFunction(() => window.__got); const id = await page.evaluate(() => window.__got); assert(nameOf(id) === name, `${name}: it opened ${id}`); };
  await opened(page.locator('.comm-new .comm-card').nth(1)); await opened(page.locator('#community-lib-grid > .comm-card').nth(3)); await ctx.close();
});
test('app: "New" stands on a play for 14 days, in the list too', async () => {
  for (const [now, head, fresh] of [['2027-01-21T12:00:00Z', 'New this week', ['amfootball_double_slants', 'amfootball_screen_pass']], ['2027-01-30T12:00:00Z', 'New plays', ['amfootball_screen_pass']], ['2027-02-05T12:00:00Z', null, []]]) {
    const { ctx, page } = await open('/app', { now }); await community(page, 'American Football'); const r = await rowOf(page); assert((r?.head || null) === head, `${now}: ${JSON.stringify(r)}`);
    const seen = await page.$$eval('#community-lib-grid > .comm-card', cs => cs.filter(c => c.querySelector('.comm-fresh')).map(c => c.querySelector('.comm-card-name').textContent)); assert(seen.sort().join() === fresh.map(nameOf).sort().join(), `${now}: ${seen}`); await ctx.close();
  }
});
test('app: no row without new plays, on the next pages, in a chosen kind, or in the plays of the club', async () => {
  const none = await open('/app', { days: {} }); await community(none.page); assert(!await rowOf(none.page) && !await none.page.locator('.comm-fresh').count(), 'without new plays'); await none.ctx.close();
  const { ctx, page } = await open('/app'); await community(page); assert(await rowOf(page), 'no row at all');
  for (const [what, set] of [['page 2', 'commLibState.page = 1'], ['a kind', "commLibState.page = 0; commLibState.filter = 'Offense'"], ['trending', "commLibState.filter = 'All'; commLibState.sort = 'trending'"], ['the club', "commLibState.sort = 'recent'; commLibState.tab = 'club'; _commClubPlays = []"]]) { await page.evaluate(s => { (0, eval)(s); renderCommunityGrid(); }, set); assert(!await rowOf(page), what); }
  await ctx.close();
});
for (const size of Object.keys(SCREENS)) test(`app, ${size}: the row is one line of cards to push sideways, and the list begins under it`, async () => {
  const { ctx, page } = await open('/app', { size }); await community(page, 'Basketball');
  const s = await page.evaluate(() => { const grid = document.getElementById('community-lib-grid'), row = grid.querySelector('.comm-new'), box = e => e.getBoundingClientRect(), cards = [...row.querySelectorAll('.comm-card')].map(box), g = box(grid), next = box(grid.querySelector(':scope > .comm-card'));
    return { line: new Set(cards.map(c => Math.round(c.top))).size, same: new Set(cards.map(c => Math.round(c.height))).size, high: box(row).height, wide: grid.scrollWidth - grid.clientWidth, links: Math.min(...[...row.querySelectorAll('.comm-steps')].map(a => box(a).height)), under: next.top >= box(row).bottom - 1, seen: g.bottom - next.top, out: [...row.querySelectorAll('.comm-card-name, .comm-steps, .comm-card-badges')].filter(e => { const c = box(e.closest('.comm-card')), r = box(e); return r.right > c.right + 1 || r.bottom > c.bottom + 1; }).length }; });
  assert(s.line === 1 && s.same === 1 && s.wide <= 0 && s.links >= 44 && s.under && !s.out && s.high <= 190, JSON.stringify(s)); if (size !== 'phone on its side') assert(s.seen > 60, `the list is not in sight: ${JSON.stringify(s)}`); await ctx.close();
});

const mail = sport => `mailto:hello@courtdraw.app?subject=${encodeURIComponent(`A play is missing${sport ? `: ${sport}` : ''}`)}`;
test('the line at the end has the sport in the e-mail: in the app the one of the list, on /plays/ the chosen one', async () => {
  const { ctx, page } = await open('/app'), line = page.locator('.comm-missing'), end = s => page.evaluate(x => { commLibState.sport = x; commLibState.page = 99; renderCommunityGrid(); }, s);
  await community(page); await end('Water Polo'); assert((await line.innerText()).trim() === 'Missing a play? Tell us.' && await line.locator('a').getAttribute('href') === mail('Water Polo'), await line.innerHTML());
  await end('All'); assert(await line.locator('a').getAttribute('href') === mail('American Football'), 'all sports: the one of the court'); await ctx.close();
  const web = await open('/app'); await web.page.goto(BASE + '/plays/'); const a = web.page.locator('main a[href^="mailto:"]'); assert(await a.getAttribute('href') === mail(), 'no sport chosen'); await web.page.selectOption('#pl-sport', 'beach-soccer'); assert(await a.getAttribute('href') === mail('Beach Soccer'), await a.getAttribute('href')); await web.ctx.close();
});

// /plays/ as the script writes it when there are new plays.
const LISTED = await (async () => { const { PLAY_PAGES } = require(path.join(ROOT, 'scripts/play-pages-data.js')), was = PLAY_PAGES.map(p => p.since); PLAY_PAGES.forEach(p => { if (DAYS[p.id]) p.since = DAYS[p.id]; else delete p.since; });
  const { playPages } = await import(path.join(ROOT, 'scripts/play-pages.mjs')), html = Object.fromEntries(playPages(ROOT, fs.readFileSync(path.join(ROOT, 'squash-tactics-board/index.html'), 'utf8')))['plays/index.html']; PLAY_PAGES.forEach((p, i) => { if (was[i]) p.since = was[i]; else delete p.since; }); return html; })();
const list = async (now, size = 'computer', js = true) => { const [width, height, touch] = SCREENS[size], ctx = await browser.newContext({ viewport: { width, height }, hasTouch: touch, isMobile: touch, serviceWorkers: 'block', javaScriptEnabled: js }), page = await ctx.newPage(); page.setDefaultTimeout(8000); await ctx.route(u => u.origin !== BASE, r => r.abort()); await ctx.route(BASE + '/plays/', r => r.fulfill({ contentType: 'text/html', body: LISTED })); if (js) await page.clock.setFixedTime(new Date(now)); await page.goto(BASE + '/plays/'); return { ctx, page }; };
test('/plays/: the same row with its date, above the list, and "New" on the plays of 14 days', async () => {
  for (const [now, head, fresh] of [['2027-01-22T12:00:00Z', 'New this week', 5], ['2027-01-30T12:00:00Z', 'New plays', 3], ['2027-02-05T12:00:00Z', null, 0]]) {
    const { ctx, page } = await list(now), s = await page.evaluate(() => { const r = document.querySelector('.pl-fresh'); return { head: r?.querySelector('h2').textContent || null, day: r?.querySelector('time').textContent, at: r?.querySelector('time').getAttribute('datetime'), cards: r ? [...r.querySelectorAll('.play-card-name a')].map(a => a.textContent).sort().join() : '', over: r ? r.getBoundingClientRect().bottom <= document.querySelector('.pl-list').getBoundingClientRect().top : true, fresh: document.querySelectorAll('.pl-list .pl-new').length }; });
    assert(s.head === head && s.fresh === fresh && s.over && (!head || (s.day === '21 January 2027' && s.at === '2027-01-21' && s.cards === ['basketball_flex', 'amfootball_screen_pass', 'tennis_doubles_poach'].map(nameOf).sort().join())), `${now}: ${JSON.stringify(s)}`); await ctx.close();
  }
  const { ctx, page } = await list(null, 'computer', false); assert(await page.locator('.pl-fresh .play-card').count() === 3, 'without JavaScript'); await ctx.close();
});
test('/plays/: a chosen sport counts for the row too, and nothing has to be pushed sideways but the row', async () => {
  for (const size of ['small phone', 'iPad', 'computer']) {
    const { ctx, page } = await list('2027-01-22T12:00:00Z', size); await page.selectOption('#pl-sport', 'tennis'); assert(await page.locator('.pl-fresh .play-card:visible').count() === 1, 'tennis'); await page.selectOption('#pl-sport', 'squash'); assert(!await page.locator('.pl-fresh').isVisible(), 'an empty row'); await page.selectOption('#pl-sport', '');
    const s = await page.evaluate(() => ({ wide: document.documentElement.scrollWidth - innerWidth, tops: new Set([...document.querySelectorAll('.pl-fresh .play-card')].map(c => Math.round(c.getBoundingClientRect().top))).size, high: document.querySelector('.pl-fresh').getBoundingClientRect().height })); assert(s.wide <= 0 && s.tops === 1 && s.high < (size === 'small phone' ? 260 : 480), `${size}: ${JSON.stringify(s)}`); await ctx.close();
  }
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
      try { await t.fn(); console.log(`  ✓ [${engine}] ${t.name}`); passed++; }
      catch (e) { console.log(`  ✗ [${engine}] ${t.name}\n      ${String(e.message).split('\n')[0]}`); failed++; }
    }
  }));
  await browser.close();
}
srv.close();
console.log(`\n${passed}/${passed + failed} passed`);
process.exit(failed ? 1 : 0);
