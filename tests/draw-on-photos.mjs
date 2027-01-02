// A coach draws on a photo of a match: the photo lies under the lines, not over them.
//
// Chromium and WebKit, the app from this folder, Firebase replaced by a stub.
//
// Run: node tests/draw-on-photos.mjs [part of a test name]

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
// A photo of one colour, a thick line through the middle of the board, and what the screen shows there.
const PHOTO = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="800"><rect width="1200" height="800" fill="#00c800"/></svg>');
const withPhoto = page => page.evaluate(async src => {
  state.isPro = true; const image = new Image(); image.src = src; await image.decode();
  const canvas = Object.assign(document.createElement('canvas'), { width: 1200, height: 800 }); canvas.getContext('2d').drawImage(image, 0, 0);
  const blob = await new Promise(r => canvas.toBlob(r, 'image/png')), files = new DataTransfer(); files.items.add(new File([blob], 'match.png', { type: 'image/png' }));
  const input = document.getElementById('video-file-input'); input.files = files.files; loadMediaFile(input);
  state.tokenPositions = []; document.querySelectorAll('.player-token').forEach(e => e.remove());
  state.objects = [{ type: 'line', color: '#ff0000', lineWidth: 30, points: [[380, 200], [620, 200]] }]; redrawAll();
}, PHOTO).then(() => page.waitForTimeout(500));
const colour = async (page, at) => { const png = await page.screenshot(); return page.evaluate(async ([src, [x, y]]) => { const i = new Image(); i.src = src; await i.decode(); const c = Object.assign(document.createElement('canvas'), { width: i.width, height: i.height }), g = c.getContext('2d'), k = i.width / innerWidth; g.drawImage(i, 0, 0); return [...g.getImageData(Math.round(x * k), Math.round(y * k), 1, 1).data].slice(0, 3); }, [`data:image/png;base64,${png.toString('base64')}`, at]); };
const spot = (page, x, y) => page.evaluate(([x, y]) => { const s = document.getElementById('court-svg'), p = new DOMPoint(x, y).matrixTransform(s.getScreenCTM()); return [p.x, p.y]; }, [x, y]);
const near = (a, b, by) => a.every((v, i) => Math.abs(v - b[i]) <= by);

for (const size of ['iPhone', 'iPad', 'computer']) test(`${size}: a line on a photo has its full colour, and the court shows through the photo as set`, async () => {
  const { ctx, page } = await open(size, '/app?court=football_full'); await withPhoto(page);
  const line = await spot(page, 450, 200), beside = await spot(page, 380, 420), at = async p => colour(page, p);
  assert(near(await at(line), [255, 0, 0], 12), `the line: ${await at(line)}`);
  // Three quarters photo, one quarter court, as before.
  assert(near(await at(beside), [11, 177, 20], 14), `beside it: ${await at(beside)}`);
  await page.evaluate(() => { const o = document.getElementById('video-opacity'); o.value = 100; o.oninput(); }); await page.waitForTimeout(350);
  assert(near(await at(line), [255, 0, 0], 12), `the line on the whole photo: ${await at(line)}`); assert(near(await at(beside), [0, 200, 0], 8), `the whole photo: ${await at(beside)}`);
  await page.evaluate(() => { const o = document.getElementById('video-opacity'); o.value = 10; o.oninput(); }); await page.waitForTimeout(350); assert(near(await at(beside), [40, 115, 71], 16), `hardly any photo: ${await at(beside)}`);
  await page.evaluate(() => closeMedia()); await page.waitForTimeout(450); assert(near(await at(beside), [45, 106, 79], 6), `without the photo: ${await at(beside)}`);
  assert(!page.wrong.length, page.wrong.join()); await ctx.close();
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
