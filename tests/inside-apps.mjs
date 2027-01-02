// Inside Facebook and Instagram a link opens in a browser of their own: what is saved there
// is never seen by Safari or Chrome. After saving, the app says so and offers two ways out.
//
// The real app in Chromium and WebKit, Firebase replaced by a stub.
//
// Run: node tests/inside-apps.mjs [part of a test name]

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
const same = (got, want, what) => assert(JSON.stringify(got) === JSON.stringify(want), `${what}: ${JSON.stringify(got)}`);

let browser;
const SCREENS = { 'smallest phone': [320, 568], iPhone: [390, 664], 'in an app': [390, 560], iPad: [820, 1180], computer: [1440, 900], 'phone on its side': [750, 343] };
async function open(size, address, { still = false, js = true, choice = 'no', storage = {}, theme = 'dark', plan = '', ua, before } = {}) {
  const [width, height] = SCREENS[size], touch = size !== 'computer';
  const ctx = await browser.newContext({ viewport: { width, height }, hasTouch: touch, isMobile: touch, serviceWorkers: 'block', userAgent: ua, reducedMotion: still ? 'reduce' : 'no-preference', javaScriptEnabled: js });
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

const SAFARI = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko)';
const APPS = { Facebook: `${SAFARI} Mobile/15E148 [FBAN/FBIOS;FBAV/490.0.0.0;FBDV/iPhone15,2]`, Instagram: `${SAFARI} Mobile/15E148 Instagram 350.0.0.0 (iPhone15,2; iOS 18_5)` }, PHONE = `${SAFARI} Version/18.5 Mobile/15E148 Safari/604.1`;
const SAYS = 'Saved, but only inside this app. Send yourself the link, or make a free account.';
const TRAINING = JSON.stringify([{ id: 7, ts: 7, name: 'Tuesday', plays: [{ kind: 'warmup', name: 'Warm-up', duration: 10 }] }]);
const save = page => page.evaluate(() => { document.getElementById('tactic-name-input').value = 'A play ' + state.savedTactics.length; saveTactic(); });
const clean = t => t.replace(/\s+/g, ' ').trim();
const inView = (page, q) => page.locator(q).evaluateAll(l => l.length > 0 && l.every(e => { const r = e.getBoundingClientRect(), on = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight && e.contains(on); }));

for (const [app, ua] of Object.entries(APPS)) test(`${app}: after every new play it says that it is only in there, with Share and Sign in`, async () => {
  const { ctx, page } = await open('in an app', '/app?court=basketball_half', { ua });
  for (const n of [1, 2]) { await save(page); await page.locator('#toast.upgrade-toast.show').waitFor(); await page.waitForTimeout(300); same([clean(await page.innerText('.upgrade-toast-msg')), (await page.locator('#toast .toast-cta').allInnerTexts()).map(clean), await inView(page, '#toast .toast-cta')], [SAYS, ['Share', 'Sign in'], true], `play ${n}`);
    const [b, t] = await page.evaluate(() => ['#toast .toast-cta', '#toast'].map(q => getComputedStyle(document.querySelector(q)).backgroundColor)); assert(b !== t, 'Share does not look like a button'); await page.click('#toast-dismiss-btn'); }
  await save(page); await page.locator('#toast.upgrade-toast.show').waitFor(); await page.evaluate(() => { window.shareLink = () => { window.sharedNow = true; }; }); await page.locator('#toast .toast-cta', { hasText: 'Share' }).tap(); same(await page.evaluate(() => [!!window.sharedNow, document.getElementById('toast').classList.contains('show')]), [true, false], 'Share');
  same(page.wrong, [], 'errors'); await ctx.close();
});
test('"Sign in" leads to the sign-in page and back to this board', async () => {
  const { ctx, page } = await open('in an app', '/app?court=basketball_half', { ua: APPS.Instagram }); await save(page); await page.locator('#toast .toast-cta', { hasText: 'Sign in' }).tap(); await page.waitForURL(/login(\.html)?\?next=.*basketball_half/); await ctx.close();
});
for (const [app, ua] of Object.entries(APPS)) test(`${app}: a training that is saved says the same, and its Share sends the link`, async () => {
  const { ctx, page } = await open('in an app', '/app?court=basketball_half', { ua, storage: { courtdraw_sessions_guest: TRAINING } }); await page.evaluate(() => openSessionBuilder()); await page.locator('.session-row').waitFor();
  same([clean(await page.innerText('.session-free')), (await page.locator('.session-inside button').allInnerTexts()).map(clean)], [`Your free training. Change it as often as you like. ${SAYS}`, ['Share', 'Sign in']], 'the words'); for (const b of await page.locator('.session-inside button').all()) assert((await b.boundingBox()).height >= 44, 'small');
  await page.evaluate(() => { window.links = []; navigator.share = async d => { links.push(d.url); }; Object.defineProperty(navigator, 'clipboard', { value: { writeText: async t => { links.push(t); } } }); }); await page.waitForFunction(() => window.sessionShare); await page.waitForTimeout(300); await page.locator('.session-inside button', { hasText: 'Share' }).tap(); await page.waitForFunction(() => window.links.length === 1); assert(/#session=/.test(await page.evaluate(() => links[0])), 'the link'); same(page.wrong, [], 'errors'); await ctx.close();
});
test('on the smallest phone the message is on the screen from edge to edge, in an app and in the browser', async () => {
  for (const ua of [APPS.Instagram, PHONE]) { const { ctx, page } = await open('smallest phone', '/app?court=basketball_half', { ua }); await save(page); await page.locator('#toast.upgrade-toast.show').waitFor(); await page.waitForTimeout(300);
    const at = await page.evaluate(() => { const t = document.getElementById('toast').getBoundingClientRect(); return [t.left >= 8, t.right <= innerWidth - 8, [...document.querySelectorAll('#toast *')].filter(e => { const b = e.getBoundingClientRect(); return b.left < t.left || b.right > t.right || e.scrollWidth > e.clientWidth + 1 && e.clientWidth; }).map(e => e.className)]; }); same(at, [true, true, []], 'the message'); same(await inView(page, '#toast button'), true, 'its buttons'); await ctx.close(); }
});
test('in the browser of the phone nothing of it is said', async () => {
  const { ctx, page } = await open('in an app', '/app?court=basketball_half', { ua: PHONE, storage: { courtdraw_sessions_guest: TRAINING } }); await save(page); await page.locator('#toast.upgrade-toast.show').waitFor(); same([clean(await page.innerText('.upgrade-toast-msg')), await page.locator('#toast .toast-cta').count()], ['Saved on this device. A free account keeps your plays on every device.', 1], 'a play');
  await page.evaluate(() => openSessionBuilder()); await page.locator('.session-row').waitFor(); same([clean(await page.innerText('.session-free')), await page.locator('.session-inside').count()], ['Your free training. Change it as often as you like. It is kept on this device.', 0], 'a training'); await ctx.close();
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
