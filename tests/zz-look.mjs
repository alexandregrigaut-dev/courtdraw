// Sharing a play by link is free, for the play on the court they may use.
//
// More than one phase, and playing it as an animation, stay Pro. On a phone the
// link goes to the phone's own share sheet, elsewhere to the clipboard. The page
// a link opens leads to an empty board of the same sport, without an account.
//
// The real pages in Chromium and WebKit, Firebase replaced by a stub.
//
// Run: node tests/free-share.mjs [part of a test name]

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
process.env.PUBLIC_URL = 'https://courtdraw.app';
const { handler: sharePage } = require(path.join(ROOT, 'netlify/functions/share-page.js'));
// /app and /s are what netlify.toml makes of them.
const srv = http.createServer(async (q, r) => {
  const u = new URL(q.url, 'http://x');
  if (u.pathname === '/s') {
    const page = await sharePage({ httpMethod: 'GET', queryStringParameters: Object.fromEntries(u.searchParams) });
    r.writeHead(page.statusCode, page.headers); return r.end(page.body);
  }
  const f = path.join(ROOT, u.pathname === '/app' ? 'courtdraw-app.html' : decodeURIComponent(u.pathname));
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
const answer = choice => JSON.stringify({ v: 1, choice, at: new Date().toISOString() });
const KNOWN = { cd_welcomed: '1', courtdraw_free_court: 'futsal', pwa_banner_dismissed: '1' };
const PHONE = [390, 760], COMPUTER = [1280, 760];

let browser;
// `share` is what the phone's share sheet does: 'sent', 'none' (there is no
// share sheet) or the name of the error it ends with. `clipboard` likewise.
async function open(size, address = '/app', { storage = KNOWN, share = 'sent', clipboard = 'copied', ready = true } = {}) {
  const phone = Math.min(...size) < 600;
  const ctx = await browser.newContext({ viewport: { width: size[0], height: size[1] }, hasTouch: phone, isMobile: phone, serviceWorkers: 'block' });
  await ctx.addInitScript(({ storage, share, clipboard }) => {
    for (const [k, v] of Object.entries(storage)) if (localStorage.getItem(k) === null) localStorage.setItem(k, v);
    window.shared = []; window.copied = []; window.inTap = [];
    const fail = name => Promise.reject(new DOMException('', name));
    Object.defineProperty(navigator, 'share', { configurable: true, value: share === 'none' ? undefined : (d) => {
      window.inTap.push(window.tapping === true); window.shared.push(d); return share === 'sent' ? Promise.resolve() : fail(share); } });
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: clipboard === 'none' ? undefined
      : { writeText: (t) => { window.copied.push(t); return clipboard === 'copied' ? Promise.resolve() : fail(clipboard); } } });
  }, { storage: { courtdraw_privacy_choice: answer('no'), ...storage }, share, clipboard });
  await ctx.route(u => u.origin !== BASE, r => r.abort());
  await ctx.route('https://www.gstatic.com/firebasejs/**', r => r.fulfill({ contentType: 'text/javascript', body: FIREBASE, headers: { 'access-control-allow-origin': '*' } }));
  await ctx.route(/\/(api|\.netlify\/functions)\//, r => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ plays: [], total: 0 }) }));
  const page = await ctx.newPage();
  await page.goto(BASE + address);
  if (ready) await appReady(page);
  return { ctx, page };
}
async function appReady(page) {
  page.setDefaultTimeout(8000);
  await page.waitForFunction(() => window._showPtChrome && (document.querySelector('.player-token') || state.courtId === 'whiteboard'));
  await page.waitForTimeout(300);
}
const plan = (page, p) => page.evaluate((p) => __updatePro(p !== 'free', p === 'club'), p);
// The button is pressed by a script, because the bars may be hidden; tapping is
// true only while the press lasts, which is as long as Safari allows a share.
async function tapShare(page) {
  await page.evaluate(() => { window.tapping = true; document.getElementById('btn-share').click(); window.tapping = false; });
  await page.waitForTimeout(150);
}
const events = (page, name) => page.evaluate((name) => [...dataLayer].map(a => [...a]).filter(a => a[0] === 'event' && a[1] === name).map(a => a[2]), name);
const toast = page => page.evaluate(() => { const t = document.getElementById('toast'); return t.classList.contains('show') ? t.innerText.replace(/\s+/g, ' ').trim() : ''; });
const isOpen = (page, id) => page.evaluate((id) => document.getElementById(id).classList.contains('open'), id);
const read = (page, list) => page.evaluate((l) => window[l], list);
async function draw(page) {
  await page.evaluate(() => {
    const r = canvas.getBoundingClientRect(), at = (type, x, y) => canvas.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, pointerId: 1, isPrimary: true, clientX: r.left + r.width * x, clientY: r.top + r.height * y }));
    canvas.setPointerCapture = () => {};
    state.tool = 'arrow'; at('pointerdown', .3, .3); at('pointermove', .5, .5); at('pointerup', .6, .6);
  });
}
const encode = play => Buffer.from(encodeURIComponent(JSON.stringify(play)), 'latin1').toString('base64');
const TOKENS = [{ team: 'blue', label: '7', pct: [0.3, 0.4] }, { team: 'red', label: '9', pct: [0.98, 0.5] }, { team: 'red', label: '4', pct: [0.5, 0.98] }];
const PLAY = { courtId: 'padel', objects: [{ type: 'arrow', color: '#ffffff', lineWidth: 3, points: [[120, 90], [640, 420]] }], tokens: TOKENS };
const LINK = '/s?p=' + encodeURIComponent(encode(PLAY));
const LINE = 'Link ready. With Pro your play moves, phase by phase.', COPIED = 'Link copied, paste it anywhere. With Pro your play moves, phase by phase.';

// ── Who may share what ───────────────────────────────────────────────────────

// Temporary: what blocks the tap on "Send a link" in WebKit now and then? Taken out again before the merge.
for (let n = 1; n <= 60; n++) test('look ' + n, async () => {
  const { ctx, page } = await open(PHONE), told = []; page.on('console', m => told.push(m.text().slice(0, 120))); page.on('pageerror', e => told.push('ERROR ' + e.message.slice(0, 200)));
  await page.evaluate(() => { window.LOG = []; const t0 = performance.now(); new MutationObserver(l => l.forEach(m => m.target.matches('.modal-backdrop, #toast, #pwa-ios-modal') && LOG.push(Math.round(performance.now() - t0) + ' ' + m.target.id + ' ' + m.target.className))).observe(document.body, { subtree: true, attributes: true, attributeFilter: ['class'] }); for (const t of ['pointerdown', 'mouseup', 'click']) addEventListener(t, e => LOG.push(Math.round(performance.now() - t0) + ' ' + t + ' on ' + (e.target.id || e.target.className || e.target.tagName)), true); });
  try {
  
  await page.evaluate(() => { state.phases.push(JSON.parse(JSON.stringify(state.phases[0]))); updatePhaseUI(); });
  await tapShare(page); await page.locator('.share-way', { hasText: 'Send a link' }).click();
  assert(await isOpen(page, 'modal-paywall') && !(await read(page, 'shared')).length && !(await read(page, 'copied')).length, 'shared for free');
  assert(/more than one phase/i.test(await page.textContent('#paywall-reason')), 'it does not say why');
  assert((await events(page, 'paywall_shown'))[0].source === 'share_phases');
  await page.evaluate(() => { closeModal('modal-paywall'); toggleAnimation(); });
  assert(await isOpen(page, 'modal-feature-preview'), 'the animation is free');
  await page.evaluate(() => { closeModal('modal-feature-preview'); addPhase(); });
  assert(await isOpen(page, 'modal-feature-preview') && await page.evaluate(() => state.phases.length) === 2, 'adding a phase is free');
  await page.evaluate(() => closeModal('modal-feature-preview')); await plan(page, 'club'); await tapShare(page); await page.locator('.share-way', { hasText: 'Send a link' }).click();
  assert((await read(page, 'shared')).length === 1, 'Club cannot share it');
  await ctx.close();  } catch (e) {
    const seen = await page.evaluate(() => { const b = document.getElementById('share-as-link'), r = b.getBoundingClientRect(), at = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return JSON.stringify({ steps: state.phases?.length, court: state.courtId, club: state.isClub, box: [r.x, r.y, r.width, r.height].map(Math.round), inner: [innerWidth, innerHeight], at: at && (at.id || at.className || at.tagName), open: [...document.querySelectorAll('.modal-backdrop.open')].map(m => m.id), LOG }); }).catch(x => 'no page: ' + x.message);
    throw new Error((String(e.message).slice(0, 1500) + ' || ' + seen + ' || ' + told.join(' ; ')).replace(/\n/g, ' / '));
  }
  await ctx.close();
});
let passed = 0, failed = 0;
const wanted = tests.filter(t => t.name.toLowerCase().includes((process.argv[2] || '').toLowerCase()));
for (const engine of process.env.CI ? ['webkit'] : ['chromium']) {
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
process.exit(process.env.CI ? 1 : failed ? 1 : 0)   // red on purpose, so that everything is printed;
