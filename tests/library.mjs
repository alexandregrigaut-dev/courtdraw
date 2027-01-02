// The library: every play once, its icon, and who made it. And the plays a coach
// has already saved: a corrected court or line-up does not move them.
//
// The real pages in Chromium and WebKit, Firebase replaced by a stub.
//
// Run: node tests/library.mjs [part of a test name]

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { tried } from './lib/why.mjs';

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
const HAS = require(path.join(ROOT, 'tactics-library.js')).length;      // the plays of the library; the tests add one of a coach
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
const LIBRARY = require(path.join(ROOT, 'tactics-library.js'));
// What the server sends: the plays of coaches.
const COACH = { id: 'coach-play', name: 'By a coach', authorName: 'coach_anna', sport: 'Table Tennis', courtId: 'table_tennis', objects: [], phases: [], currentPhase: 0, saveCount: 0,
  tokens: [{ team: 'blue', label: 'QB', pct: [0.4, 0.5] }, { team: 'ball', label: '', pct: [0.5, 0.5] }] };
const PLAYS = [COACH];

let browser;
async function open(address, storage = {}, answer = {}) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 760 }, serviceWorkers: 'block' });
  await ctx.addInitScript(s => { for (const [k, v] of Object.entries(s)) if (localStorage.getItem(k) === null) localStorage.setItem(k, v); },
    { courtdraw_privacy_choice: JSON.stringify({ v: 1, choice: 'no', at: new Date().toISOString() }), cd_welcomed: '1', pwa_banner_dismissed: '1', courtdraw_free_court: 'american_football', ...storage });
  await ctx.route(u => u.origin !== BASE, r => r.abort());
  await ctx.route('https://www.gstatic.com/firebasejs/**', r => r.fulfill({ contentType: 'text/javascript', body: FIREBASE, headers: { 'access-control-allow-origin': '*' } }));
  await ctx.route(/\/(api|\.netlify\/functions)\//, r => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ plays: PLAYS, total: PLAYS.length }), ...answer }));
  const page = await ctx.newPage(); page.setDefaultTimeout(8000);
  await page.goto(BASE + address);
  if (address.startsWith('/app')) await page.waitForFunction(() => document.querySelector('.player-token'));
  return { ctx, page };
}

test('the library in the app has every play once', async () => {
  const { ctx, page } = await open('/app');
  await page.evaluate(() => openCommunityLibrary());
  await page.waitForFunction(() => window.__communityPlays && window.__communityPlays.length);
  const ids = await page.evaluate(() => _getCommCurrentPlays().map(t => t.id));
  assert(ids.length === HAS + 1 && new Set(ids).size === ids.length, `${ids.length} plays, ${new Set(ids).size} different`);
  await ctx.close();
});

test('the list opens on the sport of the court, also where two names begin the same way', async () => {
  const { ctx, page } = await open('/app');
  const opens = await page.evaluate(() => {
    const own = _getCommCurrentPlays, before = state.courtId, at = id => { state.courtId = id; return sportOfCourt(); }, now = {};
    for (const p of own()) if (!p.author && !/^coach/.test(p.id)) now[p.courtId] = [p.sport, at(p.courtId)];
    _getCommCurrentPlays = () => [...own(), { id: 'x1', sport: 'Rugby League', courtId: 'rugby_league' }, { id: 'x2', sport: '5-a-side', courtId: 'futsal_mini' }];
    const two = [at('rugby_league'), at('futsal_mini'), at('rugby_union'), at('futsal'), at('football_half'), at('badminton_doubles')]; _getCommCurrentPlays = own; state.courtId = before; return { now, two };
  });
  for (const [court, [want, got]] of Object.entries(opens.now)) assert(want === got, `${court} opens ${got}, not ${want}`);
  assert(opens.two.join() === 'Rugby League,5-a-side,Rugby,Futsal,Football,Badminton', opens.two.join());
  await ctx.close();
});

test('CourtDraw Team is a plain name, a coach is a link', async () => {
  const { ctx, page } = await open('/app');
  await page.evaluate(() => openCommunityLibrary());
  await page.waitForFunction(() => document.querySelectorAll('.comm-card').length > 2 && window.__communityPlays?.length);
  await page.waitForTimeout(200);
  await page.evaluate(() => { commLibState.sport = 'All'; renderCommunityGrid(); });
  const who = name => page.locator('.comm-card', { hasText: name }).first().locator('.comm-author').evaluate(e => [e.tagName, e.textContent]);
  assert(String(await who('Give-and-Go')) === 'DIV,CourtDraw Team', await who('Give-and-Go'));
  await page.evaluate(() => { commLibState.page = 99; renderCommunityGrid(); });   // ours come first
  assert(String(await who('By a coach')) === 'A,@coach_anna', await who('By a coach'));
  await ctx.close();
});

test('the public library: every play, the ball of the sport, the name without @, no program code', async () => {
  const { ctx, page } = await open('/community');
  await page.waitForSelector('.filter-pill[data-sport="Netball"]');
  const card = name => page.locator('.play-card').filter({ has: page.getByText(name, { exact: true }) }).first();
  for (const [name, sport] of [['Inside Run', '\u{1F3C8} American Football'], ['Feed the Circle', '\u{1F3D0} Netball'], ['By a coach', '\u{1F3D3} Table Tennis']]) {
    await page.locator(`.filter-pill[data-sport="${sport.slice(3)}"]`).click();
    assert((await card(name).locator('.play-card-sport').textContent()).trim() === sport, `${name}: ${await card(name).locator('.play-card-sport').textContent()}`);
    assert(await card(name).locator('.play-card-author').textContent() === (name === 'By a coach' ? 'by @coach_anna' : 'by CourtDraw Team'), await card(name).locator('.play-card-author').textContent());
  }
  await page.locator('.filter-pill[data-sport="all"]').click();
  while (await page.locator('#load-more-btn').isVisible()) await page.locator('#load-more-btn').click();
  assert(await page.locator('.play-card').count() === HAS + 1, `${await page.locator('.play-card').count()} cards`);
  assert(!/\$\{|Array\.from/.test(await page.locator('body').innerText()), 'program code on the page');
  // Seven of blue, five of red, a line every five yards, an arrowhead on every arrow.
  const svg = card('Inside Run').locator('svg');
  assert(await svg.locator('circle[fill="#60a5fa"]').count() === 7, 'the players');
  assert(await svg.locator('line').count() > 20, 'no yard lines');
  assert(await svg.locator('[marker-end]').count() === 4, 'the arrowheads');
  // A click opens the play itself.
  await card('Inside Run').locator('.play-card-thumb').click();
  await page.waitForURL(/\/app/);
  await page.waitForFunction(() => window.state === undefined ? document.querySelectorAll('.player-token').length === 12 : true);
  await ctx.close();
});

test('the public library shows its own plays when the server does not answer', async () => {
  const { ctx, page } = await open('/community', {}, { status: 500 });
  await page.waitForSelector('.play-card');
  assert(await page.locator('.play-card').count() === 24, `${await page.locator('.play-card').count()} cards`);
  await ctx.close();
});

// What is on the board, and what lies over it.
const board = page => page.evaluate(() => ({ court: state.courtId, players: state.tokenPositions.map(t => [t.team, t.label, ...t.pct]), arrows: state.objects, free: state.freeCourt, search: location.search,
  over: [...document.querySelectorAll('.modal-backdrop.open')].map(e => e.id).join() }));
const NEW = { cd_welcomed: '', courtdraw_free_court: '' };
test('/app?play= opens a play for a new visitor: nothing over it, and no court used up', async () => {
  for (const id of ['basketball_give_and_go', 'icehockey_umbrella']) {
    const { ctx, page } = await open(`/app?play=${id}`, NEW), play = LIBRARY.find(p => p.id === id);
    await page.waitForTimeout(2500);
    const b = await board(page);
    assert(b.court === play.courtId && JSON.stringify(b.arrows) === JSON.stringify(play.objects), `${id}: ${b.court}, ${b.arrows.length} arrows`);
    assert(JSON.stringify(b.players) === JSON.stringify(play.tokens.map(t => [t.team, t.label, ...t.pct])), `${id}: ${JSON.stringify(b.players)}`);
    assert(!b.over, `${id}: under ${b.over}`);
    assert(!b.free && !b.search, `${id}: free court ${b.free}, address ${b.search}`);
    await ctx.close();
  }
});

test('the first line they draw on a play chooses their free court; with a court chosen, drawing on another asks for Pro', async () => {
  const play = LIBRARY.find(p => p.id === 'basketball_give_and_go');
  for (const [own, after, drawn] of [['', 'basketball_half', 1], ['padel', 'padel', 0]]) {
    const { ctx, page } = await open(`/app?play=${play.id}`, { ...NEW, courtdraw_free_court: own });
    await page.waitForFunction(n => state.objects.length === n, play.objects.length);
    await page.waitForTimeout(400);
    await page.evaluate(() => { setTool('arrow'); window.said = []; const t = showToast; showToast = (m, ...x) => { said.push(m); t(m, ...x); }; });
    const box = await page.locator('#drawing-canvas').boundingBox(), xy = (x, y) => [box.x + box.width * x, box.y + box.height * y];
    await page.mouse.move(...xy(.3, .85)); await page.mouse.down(); await page.mouse.move(...xy(.5, .9), { steps: 5 }); await page.mouse.up();
    await page.waitForTimeout(1000);
    if (drawn) await page.waitForFunction(() => /yours/.test(document.getElementById('board-strip').textContent));   // in the row under the court
    const b = await board(page), said = await page.evaluate(() => [...said, document.getElementById('board-strip').textContent].join(' | '));
    assert(b.arrows.length === play.objects.length + drawn && b.free === after, `${own || 'none'}: ${b.arrows.length} arrows, free court ${b.free}`);
    assert(drawn ? /courts? (is|are) yours/.test(said) : /paywall/.test(b.over), `${own || 'none'}: said "${said}", over it ${b.over}`);
    await ctx.close();
  }
});

test('/app?play= opens the play of a coach too, and the library when there is no such play', async () => {
  for (const [id, want] of [['coach-play', 'table_tennis'], ['padel_rulo', null], ['nothing_here', null]]) {
    const { ctx, page } = await open(`/app?play=${id}`);
    await page.waitForTimeout(2500);
    const b = await board(page);
    if (want) assert(b.court === want && !b.over, `${id}: ${b.court} ${b.over}`);
    else assert(b.over === 'community-library-modal' || await page.locator('#community-library-modal.open').count(), `${id}: ${b.over}`);
    await ctx.close();
  }
});

test('an arrow with a bend can be moved, erased, undone and shared', async () => {
  const { ctx, page } = await open('/app?play=basketball_give_and_go', { courtdraw_free_court: 'basketball_half' });
  await page.waitForFunction(() => state.objects.length === 4);
  await page.waitForTimeout(400);
  const box = await page.locator('#drawing-canvas').boundingBox(), xy = (x, y) => [box.x + box.width * x / 1000, box.y + box.height * y / 600];
  // The middle of its first and of its second part, away from the players.
  await page.evaluate(() => setTool('select'));
  await page.mouse.move(...xy(460, 265)); await page.mouse.down(); await page.mouse.move(...xy(460, 295), { steps: 4 }); await page.mouse.up();
  const moved = (await board(page)).arrows[1].points;
  assert(moved.length === 3 && moved.every((p, i) => Math.abs(p[1] - [300, 235, 295][i] - 30) < 3), `moved: ${JSON.stringify(moved)}`);
  await page.evaluate(() => { undo(); setTool('eraser'); });
  await page.mouse.move(...xy(566, 266)); await page.mouse.down(); await page.mouse.up();
  assert((await board(page)).arrows.length === 3, `erased: ${(await board(page)).arrows.length} left`);
  await page.evaluate(() => undo());
  const hash = await page.evaluate(() => { let link = ''; navigator.share = undefined; Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async t => { link = t; } } }); shareBoard(); return new Promise(r => setTimeout(() => r(link), 500)); });
  assert(hash, 'no link');
  await page.goto('about:blank'); await page.goto(BASE + '/app#s=' + new URL(hash).searchParams.get('p'));
  await page.waitForTimeout(1000);
  const b = await board(page);
  assert(b.arrows.some(o => o.points?.length === 3), `shared: ${JSON.stringify(b.arrows).slice(0, 200)}`);
  await ctx.close();
});

// Where the players stood before the line-ups were corrected.
const OLD = [{ team: 'blue', label: 'LT', pct: [0.4, 0.4] }, { team: 'blue', label: 'WR', pct: [0.34, 0.2] }, { team: 'red', label: 'FS', pct: [0.62, 0.62] }, { team: 'ball', label: '', pct: [0.5, 0.5] }];
test('a play saved before the correction opens with every player where it was, in every phase', async () => {
  const later = OLD.map(t => ({ ...t, pct: [t.pct[0] - 0.05, t.pct[1]] }));
  const play = { id: 'mine', name: 'Mine', courtId: 'american_football', objects: [], tokens: OLD, phases: [{ objects: [], tokens: OLD }, { objects: [], tokens: later }], currentPhase: 0, savedAt: 1 };
  const { ctx, page } = await open('/app', { courtdraw_tactics_guest: JSON.stringify([play]) });
  await page.waitForFunction(() => state.savedTactics.length === 1);
  await page.evaluate(() => loadTactic(0));
  await page.waitForTimeout(600);
  const got = await page.evaluate(() => ({ now: state.tokenPositions.map(t => t.pct), phases: state.phases.map(p => p.tokens.map(t => t.pct)), stored: JSON.parse(localStorage.getItem('courtdraw_tactics_guest'))[0].tokens.map(t => t.pct),
    seen: [...document.querySelectorAll('.player-token')].map(e => { const b = e.getBoundingClientRect(), c = canvas.getBoundingClientRect(); return [(b.x + b.width / 2 - c.x) / c.width, (b.y + b.height / 2 - c.y) / c.height]; }) }));
  const same = (a, b) => a.length === b.length && a.every((p, i) => Math.hypot(p[0] - b[i].pct[0], p[1] - b[i].pct[1]) < 0.01);
  assert(same(got.now, OLD) && same(got.seen, OLD), `on the board: ${JSON.stringify(got.now)}, seen ${JSON.stringify(got.seen)}`);
  assert(same(got.phases[0], OLD) && same(got.phases[1], later), 'in the phases'); assert(same(got.stored, OLD), 'in the store');
  await ctx.close();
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
      try { await tried(t, engine, browser); console.log(`  ✓ [${engine}] ${t.name}`); passed++; }
      catch (e) { console.log(`  ✗ [${engine}] ${t.name}\n      ${String(e.message).split('\n')[0]}`); failed++; }
    }
  }));
  await browser.close();
}
srv.close();
console.log(`\n${passed}/${passed + failed} passed`);
process.exit(failed ? 1 : 0);
