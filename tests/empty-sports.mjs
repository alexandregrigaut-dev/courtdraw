// A court without a ready-made play: one card on top of Plays says that they are on
// the way, and its button leads back to the board. It goes by itself with the first play.
//
// The real app in Chromium and WebKit, Firebase replaced by a stub.
//
// Run: node tests/empty-sports.mjs [part of a test name]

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
const test = (name, fn, only) => tests.push({ name, fn, only });
const LIBRARY = require(path.join(ROOT, 'tactics-library.js'));
function assert(cond, msg) { if (!cond) throw new Error(msg || 'assertion failed'); }

const MIME = { '.html':'text/html', '.js':'text/javascript', '.css':'text/css', '.json':'application/json', '.svg':'image/svg+xml', '.png':'image/png' };
const srv = http.createServer(async (q, r) => {
  const u = new URL(q.url, 'http://x');
  const f = path.join(ROOT, ({ '/app': 'courtdraw-app.html', '/community': 'community.html' })[u.pathname] || decodeURIComponent(u.pathname));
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

const same = (got, want, what) => assert(JSON.stringify(got) === JSON.stringify(want), `${what}: ${JSON.stringify(got)}, not ${JSON.stringify(want)}`);

let browser;
async function open(court, { plays = [], size = [390, 844], plan, library } = {}) {
  const ctx = await browser.newContext({ viewport: { width: size[0], height: size[1] }, serviceWorkers: 'block' });
  await ctx.addInitScript(s => { for (const [k, v] of Object.entries(s)) if (localStorage.getItem(k) === null) localStorage.setItem(k, v); },
    { courtdraw_privacy_choice: JSON.stringify({ v: 1, choice: 'no', at: new Date().toISOString() }), cd_welcomed: '1', pwa_banner_dismissed: '1', courtdraw_free_court: court });
  await ctx.route(u => u.origin !== BASE, r => r.abort());
  await ctx.route('https://www.gstatic.com/firebasejs/**', r => r.fulfill({ contentType: 'text/javascript', body: FIREBASE, headers: { 'access-control-allow-origin': '*' } }));
  await ctx.route(/\/(api|\.netlify\/functions)\//, r => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ plays, total: plays.length }) }));
  if (library) await ctx.route(/\/tactics-library\.js/, library);
  const page = await ctx.newPage(); page.setDefaultTimeout(8000);
  await page.goto(`${BASE}/app?court=${court}`);
  await page.waitForFunction(c => state.courtId === c && document.querySelector('.player-token'), court);
  await page.waitForTimeout(300);
  await page.evaluate(p => { if (p) state[p] = true; window.counted = []; window.gtag = (...x) => { if (/^no_plays/.test(x[1])) counted.push([x[1], x[2].court_id]); }; }, plan);
  return { ctx, page };
}
async function plays(page) {
  await page.evaluate(() => openCommunityLibrary());
  await page.waitForFunction(() => window.__communityPlays);
  await page.waitForTimeout(100);
}
const card = page => page.locator('.comm-soon');
const words = async page => await card(page).count() ? (await card(page).locator('h3, p').allTextContents()).join(' ') : '';
const has = new Set(LIBRARY.map(p => p.courtId));

test('water polo: the card, in our words, above the whole list', async () => {
  const { ctx, page } = await open('water_polo');
  await page.evaluate(() => { delete window.freeOne; });
  await plays(page);
  const said = await words(page);
  assert(said.startsWith('Water polo plays are on the way. The first ones come in January. Until then, draw your own'), said);
  same(await page.evaluate(() => [document.getElementById('community-lib-grid').firstElementChild.className, commLibState.sport, document.querySelectorAll('.comm-card').length > 5]), ['comm-soon', 'All', true], 'the list');
  await ctx.close();
});

test('every court without a play has it, no other court has it, and the whiteboard has none', async () => {
  const { ctx, page } = await open('water_polo');
  await plays(page);
  const all = await page.evaluate(() => COURTS.map(c => { state.courtId = c.id; openCommunityLibrary(); return [c.id, document.querySelector('.comm-soon h3')?.textContent || '']; }));
  for (const [id, title] of all) assert(!!title === (!has.has(id) && id !== 'whiteboard'), `${id}: "${title}"`);
  const t = Object.fromEntries(all);
  for (const [id, title] of [['rugby_league', 'Rugby league plays are on the way.'], ['futsal_mini', 'Futsal mini and 5-a-side plays are on the way.'], ['hurling', 'Hurling and camogie plays are on the way.']]) if (!has.has(id)) same(t[id], title, id);
  await ctx.close();
});

test('a sport whose month is not fixed: "soon"', async () => {
  const { ctx, page } = await open('fistball');
  await plays(page);
  assert((await words(page)).startsWith('Fistball plays are on the way. The first ones come soon. Until then, draw your own'), await words(page));
  await ctx.close();
});

test('the first play of the sport takes the card away by itself: one of ours, and one of a coach', async () => {
  const play = { ...LIBRARY[0], id: 'wp1', sport: 'Water Polo', courtId: 'water_polo', name: 'Umbrella' };
  for (const how of ['ours', 'coach']) {
    const { ctx, page } = await open('water_polo', { plays: how === 'coach' ? [play] : [] });
    if (how === 'ours') await page.evaluate(p => TACTICS_LIBRARY.push(p), play);
    await plays(page);
    same(await card(page).count(), 0, how);
    same(await page.evaluate(() => counted), [], `${how}, counted`);
    await ctx.close();
  }
});

test('"Draw my own play" closes the window, and the next line lands on the board', async () => {
  const { ctx, page } = await open('water_polo');
  await plays(page);
  await card(page).getByRole('button', { name: 'Draw my own play' }).click();
  same(await page.evaluate(() => document.getElementById('community-library-modal').classList.contains('open')), false, 'the window');
  await page.evaluate(() => setTool('arrow'));
  const b = await page.locator('#court-svg, #court-wrapper').first().boundingBox();
  await page.mouse.move(b.x + b.width * .3, b.y + b.height * .35); await page.mouse.down(); await page.mouse.move(b.x + b.width * .6, b.y + b.height * .45, { steps: 5 }); await page.mouse.up();
  await page.waitForFunction(() => state.objects.length === 1);
  await ctx.close();
});

test('another sport, a filter, the next page and the plays of a club: no card there, and it is back with All', async () => {
  const { ctx, page } = await open('water_polo', { plan: 'isClub' });
  await plays(page);
  for (const [what, go] of [['Tennis', () => commSelectSport('Tennis')], ['page 2', () => { commSelectSport('All'); commSetPage(1); }], ['the club', () => communitySelectTab('club')]]) {
    await page.evaluate(go); same(await card(page).count(), 0, what);
  }
  await page.evaluate(() => communitySelectTab('community'));
  same(await card(page).count(), 1, 'All');
  await ctx.close();
});

test('once a play moves for free, the card says so: to a free coach who has not used it, to nobody else', async () => {
  const free = 'Until then, draw your own: one play of yours moves for free.', plain = 'Until then, draw your own, or look at how other sports do it.';
  const { ctx, page } = await open('water_polo');
  const say = (one, plan) => page.evaluate(([one, plan]) => { state.freeCourt = plan === 'another court' ? 'padel' : 'water_polo'; state.isPro = plan === 'isPro'; state.isClub = plan === 'isClub';
    window.freeOne = one === 'not live' ? undefined : () => one; openCommunityLibrary(); return document.querySelector('.comm-soon p').textContent; }, [one, plan]);
  for (const [what, one, plan, want] of [['not live yet', 'not live', '', plain], ['live', null, '', free], ['used', { id: 1 }, '', plain], ['Pro', null, 'isPro', plain], ['Club', null, 'isClub', plain], ['not their court', null, 'another court', plain]])
    assert((await say(one, plan)).endsWith(want), `${what}: ${await say(one, plan)}`);
  await ctx.close();
});

test('on this branch the words fit what the app can do', async () => {
  const { ctx, page } = await open('water_polo');
  await plays(page);
  const live = fs.readFileSync(path.join(ROOT, 'courtdraw-app.html'), 'utf8').includes('id="modal-free-play"');
  same(/one play of yours moves for free/.test(await words(page)), live, 'free moving play');
  await ctx.close();
});

test('counted: the sport once in a visit, and each tap on the button', async () => {
  const { ctx, page } = await open('squash');
  await plays(page); await page.evaluate(() => closeCommunityLibrary()); await plays(page);
  await card(page).getByRole('button').click();
  same(await page.evaluate(() => counted), [['no_plays_yet_shown', 'squash'], ['no_plays_yet_draw', 'squash']], 'counted');
  await ctx.close();
});

test('our own plays did not load: no card that says there are none', async () => {
  const { ctx, page } = await open('water_polo', { library: r => r.abort() });
  await plays(page);
  same(await card(page).count(), 0, 'the card');
  await ctx.close();
});

test('phone, small phone, phone on its side, iPad, computer: whole, readable, and a button for a finger', async () => {
  for (const size of [[390, 844], [320, 568], [844, 390], [820, 1180], [1280, 760]]) {
    const { ctx, page } = await open('futsal_mini', { size });
    await plays(page);
    if (has.has('futsal_mini')) { await ctx.close(); continue; }
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/soon-${size.join('x')}.png` });
    const m = await card(page).evaluate(e => { const b = e.querySelector('button').getBoundingClientRect(), g = e.parentElement.getBoundingClientRect(), c = e.getBoundingClientRect();
      const at = document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2); return { high: b.height, tap: !!at?.closest('.comm-soon button'), wide: Math.round(c.left) >= Math.round(g.left) && Math.round(c.right) <= Math.round(g.right), over: e.scrollWidth > e.clientWidth, first: c.top >= g.top - 1 }; });
    same([m.high >= 44, m.tap, m.wide, m.over, m.first], [true, true, true, false, true], `${size}`);
    await ctx.close();
  }
});

let passed = 0, failed = 0;
const wanted = tests.filter(t => t.name.toLowerCase().includes((process.argv[2] || '').toLowerCase()));
for (const engine of ['chromium', 'webkit']) {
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
