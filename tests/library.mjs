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
const TEAM = { sport: 'American Football', courtId: 'american_football', authorName: 'CourtDraw Team', objects: [], phases: [], currentPhase: 0, saveCount: 0,
  tokens: [{ team: 'blue', label: 'QB', pct: [0.4, 0.5] }, { team: 'ball', label: '', pct: [0.5, 0.5] }] };
// The public list holds two plays that are also in the app, and one by a coach.
const builtIn = [...fs.readFileSync(path.join(ROOT, 'tactics-library.js'), 'utf8').matchAll(/^\s*\{?\s*id:\s*['"]([\w-]+)['"]/gm)].map(m => m[1]);
const PLAYS = [{ ...TEAM, id: builtIn[0], name: 'Public one' }, { ...TEAM, id: builtIn[1], name: 'Public two', sport: 'Netball', courtId: 'netball' },
  { ...TEAM, id: 'coach-play', name: 'By a coach', authorName: 'coach_anna', sport: 'Table Tennis', courtId: 'table_tennis' }];

let browser;
async function open(address, storage = {}) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 760 }, serviceWorkers: 'block' });
  await ctx.addInitScript(s => { for (const [k, v] of Object.entries(s)) if (localStorage.getItem(k) === null) localStorage.setItem(k, v); },
    { courtdraw_privacy_choice: JSON.stringify({ v: 1, choice: 'no', at: new Date().toISOString() }), cd_welcomed: '1', pwa_banner_dismissed: '1', courtdraw_free_court: 'american_football', ...storage });
  await ctx.route(u => u.origin !== BASE, r => r.abort());
  await ctx.route('https://www.gstatic.com/firebasejs/**', r => r.fulfill({ contentType: 'text/javascript', body: FIREBASE, headers: { 'access-control-allow-origin': '*' } }));
  await ctx.route(/\/(api|\.netlify\/functions)\//, r => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ plays: PLAYS, total: PLAYS.length }) }));
  const page = await ctx.newPage(); page.setDefaultTimeout(8000);
  await page.goto(BASE + address);
  if (address === '/app') await page.waitForFunction(() => document.querySelector('.player-token'));
  return { ctx, page };
}

test('the library in the app has every play once', async () => {
  const { ctx, page } = await open('/app');
  await page.evaluate(() => openCommunityLibrary());
  await page.waitForFunction(() => window.__communityPlays && window.__communityPlays.length);
  const ids = await page.evaluate(() => _getCommCurrentPlays().map(t => t.id));
  const twice = ids.filter((id, i) => ids.indexOf(id) !== i);
  assert(!twice.length, `twice: ${twice}`);
  assert(ids.length === builtIn.length + 1 && builtIn.length > 50, `${ids.length} plays, ${builtIn.length} of them built in`);
  await ctx.close();
});

test('CourtDraw Team is a plain name, a coach is a link', async () => {
  const { ctx, page } = await open('/app');
  await page.evaluate(() => openCommunityLibrary());
  await page.waitForFunction(() => document.querySelectorAll('.comm-card').length > 2 && window.__communityPlays?.length);
  await page.waitForTimeout(200);
  await page.evaluate(() => { commLibState.sport = 'All'; renderCommunityGrid(); });
  const who = name => page.locator('.comm-card', { hasText: name }).locator('.comm-author').evaluate(e => [e.tagName, e.textContent]);
  assert(String(await who('Public one')) === 'DIV,CourtDraw Team', await who('Public one'));
  assert(String(await who('By a coach')) === 'A,@coach_anna', await who('By a coach'));
  await ctx.close();
});

test('the public library: the ball of the sport, the name without @, no program code', async () => {
  const { ctx, page } = await open('/community');
  await page.waitForSelector('.filter-pill[data-sport="Netball"]');
  await page.locator('.filter-pill[data-sport="all"]').click();
  const card = name => page.locator('.play-card', { hasText: name });
  const sport = async name => (await card(name).locator('.play-card-sport').textContent()).trim();
  assert(await sport('Public one') === '\u{1F3C8} American Football', await sport('Public one'));
  assert(await sport('Public two') === '\u{1F3D0} Netball', await sport('Public two'));
  assert(await sport('By a coach') === '\u{1F3D3} Table Tennis', await sport('By a coach'));
  assert(await card('Public one').locator('.play-card-author').textContent() === 'by CourtDraw Team', await card('Public one').locator('.play-card-author').textContent());
  assert(await card('By a coach').locator('.play-card-author').textContent() === 'by @coach_anna', 'the coach');
  const text = await page.locator('body').innerText();
  assert(!/\$\{|Array\.from/.test(text), 'program code on the page');
  // One player, one ball, a line every five yards.
  const svg = card('Public one').locator('svg');
  assert(await svg.locator('circle[fill="#60a5fa"]').count() === 1, 'the ball is drawn as a player');
  assert(await svg.locator('line').count() > 20, 'no yard lines');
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
      try { await t.fn(); console.log(`  ✓ [${engine}] ${t.name}`); passed++; }
      catch (e) { console.log(`  ✗ [${engine}] ${t.name}\n      ${String(e.message).split('\n')[0]}`); failed++; }
    }
  }));
  await browser.close();
}
srv.close();
console.log(`\n${passed}/${passed + failed} passed`);
process.exit(failed ? 1 : 0);
