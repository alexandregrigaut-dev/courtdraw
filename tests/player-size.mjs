// How big the players are on a phone, and which of them a finger takes.
//
// The real page in Chromium and WebKit, Firebase replaced by a stub.
//
// Run: node tests/player-size.mjs [part of a test name]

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
const SIZES = { phone: { width: 390, height: 760 }, 'phone sideways': { width: 760, height: 390 }, computer: { width: 1280, height: 760 } };
const ANSWERED = { courtdraw_privacy_choice: JSON.stringify({ v: 1, choice: 'no', at: new Date().toISOString() }) };
async function open(address, size, storage = {}) {
  const phone = size !== 'computer', ctx = await browser.newContext({ viewport: SIZES[size], screen: SIZES[size], hasTouch: phone, isMobile: phone, serviceWorkers: 'block' });
  await ctx.addInitScript(s => { for (const [k, v] of Object.entries(s)) if (localStorage.getItem(k) === null) localStorage.setItem(k, v); }, { pwa_banner_dismissed: '1', ...storage });
  await ctx.route(u => u.origin !== BASE, r => r.abort());
  await ctx.route('https://www.gstatic.com/firebasejs/**', r => r.fulfill({ contentType: 'text/javascript', body: FIREBASE, headers: { 'access-control-allow-origin': '*' } }));
  await ctx.route(/\/(api|\.netlify\/functions)\//, r => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ plays: PLAYS, total: PLAYS.length }) }));
  const page = await ctx.newPage(); page.setDefaultTimeout(8000);
  const go = async to => {
    await page.goto(BASE + to);
    await page.waitForFunction(() => document.querySelector('.player-token'));
    await page.evaluate(() => { window.said = []; const t = showToast; showToast = (m, ...x) => { said.push(m); t(m, ...x); }; });
  };
  await go(address);
  return { ctx, page, go };
}
const READY = { ...ANSWERED, cd_welcomed: '1', courtdraw_free_court: 'football_full' };
// A place on the board, as a point of the screen: the board is turned on an upright phone.
const at = (page, x, y) => page.evaluate(([x, y]) => { const r = canvas.getBoundingClientRect(); return state.portraitRotated ? [r.x + r.width * (1 - y), r.y + r.height * x] : [r.x + r.width * x, r.y + r.height * y]; }, [x, y]);
async function pull(page, from, to, how = {}) {
  await page.mouse.move(...await at(page, ...from)); await page.mouse.down();
  await page.mouse.move(...await at(page, ...to), { steps: 6 });
  if (!how.hold) await page.mouse.up();
}
const drawn = page => page.evaluate(() => [...document.querySelectorAll('.player-token:not(.ball-token)')].map(e => { const b = e.getBoundingClientRect(); const s = document.createRange(); s.selectNodeContents(e); const t = s.getBoundingClientRect(), up = document.body.classList.contains('portrait-mode');
  return { label: e.textContent, w: b.width, text: Math.max(t.width, t.height), font: parseFloat(getComputedStyle(e).fontSize), x: b.x + b.width / 2, y: b.y + b.height / 2 }; }));
const COURT = { football_full: 24, volleyball: 28, handball: 28, tennis_singles: null, basketball_half: null };

for (const size of ['phone', 'phone sideways', 'computer']) test(`${size}: the more players a team has, the smaller they are drawn`, async () => {
  const usual = 32;
  for (const [court, small] of Object.entries(COURT)) {
    const { ctx, page } = await open(`/app?court=${court}`, size, { ...READY, courtdraw_free_court: court }); await page.waitForTimeout(500);
    const all = await drawn(page), per = await page.evaluate(() => Math.max(...['blue', 'red'].map(t => state.tokenPositions.filter(p => p.team === t).length)));
    const want = size === 'computer' ? usual : per > 7 ? 24 : per > 4 ? 28 : usual;
    if (small && size !== 'computer') assert(want === small, `${court}: ${per} a team`);
    assert(all.every(t => Math.abs(t.w - want) < 1), `${court}, ${per} a team: ${all[0].w} px, wanted ${want}`);
    assert(all.every(t => t.font >= 8 && t.text <= t.w - 2), `${court}: a label is too small or does not fit: ${JSON.stringify(all.find(t => t.font < 8 || t.text > t.w - 2))}`);
    await ctx.close();
  }
});

test('at 390 px every one of the 22 can be seen, and names of three and four letters fit', async () => {
  const { ctx, page } = await open('/app?court=football_full', 'phone', READY); await page.waitForTimeout(500);
  const all = await drawn(page); let near = 99;
  all.forEach((a, i) => all.slice(i + 1).forEach(b => { near = Math.min(near, Math.hypot(a.x - b.x, a.y - b.y)); }));
  assert(near >= 20, `two players are ${near.toFixed(1)} px apart`);
  await page.evaluate(() => { state.tokenPositions[0].label = 'RCB'; state.tokenPositions[1].label = 'WM10'; renderTokensFromState(); });
  const [a, b] = await drawn(page); assert(a.text <= a.w - 2 && b.text <= b.w, `${JSON.stringify([a, b])}`);
  await ctx.close();
});

test('a player joining or leaving changes the size at once', async () => {
  const { ctx, page } = await open('/app?court=volleyball', 'phone', { ...READY, courtdraw_free_court: 'volleyball' }); await page.waitForTimeout(500);
  const w = async () => Math.round((await drawn(page))[0].w);
  const steps = [await w()];
  await page.evaluate(() => { for (let i = 0; i < 4; i++) addPlayer(); }); steps.push(await w());
  await page.evaluate(() => { while (state.tokenPositions.length > 9) removePlayer(0); }); steps.push(await w());
  await page.evaluate(() => { while (state.tokenPositions.length > 6) removePlayer(0); while (state.tokenPositions.filter(t => t.team === 'red').length > 4) removePlayer(state.tokenPositions.findIndex(t => t.team === 'red')); }); steps.push(await w());
  assert(steps[0] === 28 && steps[1] === 24 && steps.at(-1) === 32, steps.join());
  await ctx.close();
});

test('a finger beside a player takes the nearest one', async () => {
  const { ctx, page } = await open('/app?court=football_full', 'phone', READY); await page.waitForTimeout(500);
  await page.evaluate(() => { state.tokenPositions = [{ team: 'blue', label: 'A', pct: [.5, .5] }, { team: 'blue', label: 'B', pct: [.5, .5] }, ...state.tokenPositions.slice(2)]; const { width, height } = canvas.getBoundingClientRect(); state.tokenPositions[1].pct = [.5 + 26 / height, .5]; renderTokensFromState(); });
  const all = (await drawn(page)).slice(0, 2), from = JSON.stringify(await page.evaluate(() => state.tokenPositions.slice(0, 2)));
  // 11 px from A on the side of B, where the area of B lies on top; then 18 px beside A, where nothing is drawn.
  for (const [dx, dy, who] of [[0, 11, 0], [0, 15, 1], [-18, 0, 0]]) {
    await page.mouse.move(all[0].x + dx, all[0].y + dy); await page.mouse.down(); await page.mouse.move(all[0].x + dx - 40, all[0].y + dy + 5, { steps: 4 }); await page.mouse.up();
    const got = await page.evaluate(f => { const was = JSON.parse(f), moved = [0, 1].filter(i => String(was[i].pct) !== String(state.tokenPositions[i].pct)); state.tokenPositions.splice(0, 2, ...was); renderTokensFromState(); return moved.join(); }, from);
    assert(got === String(who), `${dx},${dy}: moved "${got}", wanted ${who}`);
  }
  await page.mouse.move(all[0].x - 24, all[0].y); await page.evaluate(() => setTool('arrow')); await page.mouse.down(); await page.mouse.move(all[0].x - 70, all[0].y - 20, { steps: 4 }); await page.mouse.up();
  assert(await page.evaluate(() => state.objects.length) === 1, 'no room to draw between the players');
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
