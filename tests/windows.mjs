// The windows of the app: every button of every one can be reached on a phone
// held sideways, and Escape closes them, also while typing.
//
// The real page in Chromium and WebKit, Firebase replaced by a stub.
//
// Run: node tests/windows.mjs [part of a test name]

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

const WINDOWS = ['modal-court-picker', 'modal-save-quick', 'modal-library', 'modal-session', 'modal-free-tools', 'modal-follow', 'modal-share', 'modal-pro-upgrade', 'modal-paywall', 'modal-welcome',
  'modal-confirm', 'modal-free-play', 'modal-feature-preview', 'pwa-ios-modal', 'community-library-modal'];
const show = (page, id) => page.evaluate((id) => {
  const own = { 'modal-court-picker': () => openCourtPicker(), 'modal-library': () => openLibrary(), 'modal-paywall': () => openPaywall(), 'modal-free-tools': () => openFreeTools(), 'modal-session': () => openModal(id),
    'modal-feature-preview': () => showFeaturePreview('video', 'Video overlay is a Pro feature.'), 'community-library-modal': () => openCommunityLibrary() }[id];
  own ? own() : document.getElementById(id).classList.contains('modal-backdrop') ? openModal(id) : document.getElementById(id).classList.add('visible');
}, id);
// Brings each button into view the way a finger can, by scrolling only what
// scrolls, and says which ones a tap still misses.
const outOfReach = (page, id) => page.evaluate(async (id) => {
  const win = document.getElementById(id), missed = [], list = [...win.querySelectorAll('button,a[href],input,textarea,select,[onclick]')].filter(e => e.offsetParent && getComputedStyle(e).visibility === 'visible' && e.type !== 'hidden' && !e.matches(':disabled'));
  const scrolls = e => /auto|scroll/.test(getComputedStyle(e).overflowY) && e.scrollHeight > e.clientHeight + 1;
  for (const e of list) {
    for (let p = e.parentElement; p && p !== document.body; p = p.parentElement) if (scrolls(p)) { const a = e.getBoundingClientRect(), b = p.getBoundingClientRect(); p.scrollTop += a.y + a.height / 2 - (b.y + b.height / 2); }
    for (let p = e.parentElement; p && p !== document.body; p = p.parentElement) if (/auto|scroll/.test(getComputedStyle(p).overflowX) && p.scrollWidth > p.clientWidth) { const a = e.getBoundingClientRect(), b = p.getBoundingClientRect(); p.scrollLeft += a.x + a.width / 2 - (b.x + b.width / 2); }
    // From its upper to its lower edge: half a button is not a button.
    const b = e.getBoundingClientRect(), inset = Math.min(4, b.height / 4);
    // The button of a play covers its whole card, and the card's own link lies on
    // its lower edge. In the middle it has to be the button itself.
    const own = (h, i) => e.matches('.comm-card-open') && i !== 1 && h.closest('.comm-steps')?.closest('.comm-card') === e.parentElement;
    const hit = [b.y + inset, b.y + b.height / 2, b.bottom - inset].map(y => document.elementFromPoint(b.x + b.width / 2, y)).find((h, i) => !h || !(e === h || e.contains(h) || h.contains(e) && h.matches('label') || own(h, i)));
    if (hit !== undefined) missed.push(`${e.id || e.textContent.trim().slice(0, 24) || e.className} at ${Math.round(b.y)}-${Math.round(b.bottom)}${hit ? ' under ' + (hit.id || hit.className) : ''}`);
  }
  return { count: list.length, missed };
}, id);

for (const size of [[844, 390], [667, 375], [390, 760], [1280, 760]]) test(`every button of every window can be reached at ${size.join('x')}`, async () => {
  const wrong = [];
  for (const id of WINDOWS) {
    const { ctx, page } = await open(size);
    await page.addStyleTag({ content: '*{animation-duration:0s!important;transition-duration:0s!important}' });
    await show(page, id); await page.waitForTimeout(450);
    const r = await outOfReach(page, id);
    if (!r.count) wrong.push(`${id}: not open`);
    for (const m of r.missed) wrong.push(`${id}: ${m}`);
    await ctx.close();
  }
  assert(!wrong.length, wrong.join(' | '));
});

// A phone on its side is low: the saved plays stand beside the fields to save one, not above them.
const SAVED = n => Array.from({ length: n }, (_, i) => ({ id: i + 1, name: `Play ${i + 1}`, courtId: 'futsal', objects: [], tokens: [], tags: 'U14, corner', notes: 'Second ball on the edge', rating: 4, date: '2026-12-01' }));
const SIDEWAYS = [[951, 586], [938, 660], [932, 430], [844, 390], [750, 343], [667, 375], [568, 320]], PLANS = ['', 'isPro', 'isClub'];
const plays = async (size, plan, n) => { const o = await open(size); await o.page.addStyleTag({ content: '*{animation-duration:0s!important;transition-duration:0s!important}' });
  await o.page.evaluate(([plan, saved]) => { if (plan) state[plan] = true; state.savedTactics = saved; openLibrary(); }, [plan, SAVED(n)]); await o.page.waitForTimeout(250); return o; };
const where = page => page.evaluate(() => { const q = s => { const e = document.querySelector('#modal-library ' + s), b = e.getBoundingClientRect(); return { x: b.x, y: b.y, r: b.right, b: b.bottom, h: b.height, w: b.width }; };
  const list = q('#library-scroll'), hit = e => { const b = e.getBoundingClientRect(); return [b.y + 2, b.bottom - 2].every(y => { const h = document.elementFromPoint(b.x + b.width / 2, y); return e === h || e.contains(h); }); };
  return { list, save: q('.save-bar'), foot: q('.modal-footer'), sheet: q('.modal-sheet'), head: q('.modal-header'), wide: document.querySelector('#modal-library .modal-sheet').scrollWidth - document.querySelector('#modal-library .modal-sheet').clientWidth,
    whole: [...document.querySelectorAll('#library-body .tactic-row')].filter(r => { const b = r.getBoundingClientRect(); return b.y >= list.y - 1 && b.bottom <= list.b + 1; }).length, load: hit(document.querySelector('#library-body .tac-btn.load')), button: hit(document.querySelector('#modal-library .save-new-label')) }; });
for (const plan of PLANS) test(`a phone on its side: the saved plays and Save Play are both there, ${plan || 'free'}`, async () => {
  for (const size of SIDEWAYS) { const { ctx, page } = await plays(size, plan, 8), w = await where(page), at = `${size.join('x')} ${JSON.stringify(w)}`;
    assert(w.whole >= 1 && w.load, `no saved play to see at ${at}`); assert(w.list.h >= size[1] * .4, `a low list at ${at}`); assert(w.button && w.save.b <= w.sheet.b, `Save Play is not there at ${at}`);
    assert(w.list.r <= w.foot.x + 1 && w.list.w >= 200 && w.foot.w >= 200 && w.wide <= 0, `not side by side at ${at}`);
    const r = await outOfReach(page, 'modal-library'); assert(r.count > 15 && !r.missed.length, `${at}: ${r.missed}`); await ctx.close(); }
});
test('a phone on its side without a saved play: it says so beside the fields', async () => {
  for (const plan of ['', 'isPro']) for (const size of SIDEWAYS) { const { ctx, page } = await plays(size, plan, 0); const seen = await page.evaluate(() => { const b = document.querySelector('#library-body h3').getBoundingClientRect(), h = document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2); return h?.matches('#library-body h3'); });
    assert(seen, `${size} ${plan}`); await ctx.close(); }
});
test('upright and on a computer the window stays one under the other', async () => {
  for (const size of [[320, 568], PHONE, [820, 1180], COMPUTER, [586, 951]]) { const { ctx, page } = await plays(size, 'isPro', 8), w = await where(page); assert(w.foot.y >= w.list.b - 1 && Math.abs(w.foot.w - w.list.w) < 2 && w.load, `${size}: ${JSON.stringify(w)}`); await ctx.close(); }
});

test('no window of the app is missing from this list', async () => {
  const { ctx, page } = await open(PHONE);
  const all = await page.evaluate(() => [...document.querySelectorAll('.modal-backdrop')].map(e => e.id));
  assert(all.length > 8 && all.every(id => WINDOWS.includes(id)), `not looked at: ${all.filter(id => !WINDOWS.includes(id))}`);
  await ctx.close();
});

test('Escape closes a window while its text field has the focus', async () => {
  for (const [id, field] of [['modal-save-quick', 'input'], ['modal-library', 'input,textarea'], ['modal-court-picker', 'input']]) {
    const { ctx, page } = await open(COMPUTER);
    await page.evaluate(() => { state.isPro = true; });   // the notes of a play are a field to type in
    await show(page, id); await page.waitForTimeout(300);
    const typed = await page.evaluate(([id, field]) => { const f = [...document.getElementById(id).querySelectorAll(field)].find(e => e.offsetParent && /^(text|search|)$/.test(e.getAttribute('type') || '')); if (f) f.focus(); return !!f && document.activeElement === f; }, [id, field]);
    if (typed) { await page.keyboard.type('abc'); await page.keyboard.press('Escape'); await page.waitForTimeout(150);
      assert(await page.evaluate((id) => !document.getElementById(id).classList.contains('open'), id), `${id} stayed open`); }
    else assert(id === 'modal-court-picker', `${id}: no field to type in`);
    await ctx.close();
  }
});

test('Escape while renaming a player only ends the renaming, and other keys typed in a window do nothing to the board', async () => {
  const { ctx, page } = await open(COMPUTER);
  await page.evaluate(() => renameToken(0, document.querySelector('.player-token'))); await page.keyboard.press('Escape');
  assert(!await page.evaluate(() => document.querySelector('.token-text-input')), 'the field stayed');
  await page.evaluate(() => setTool('arrow')); await show(page, 'modal-save-quick');
  await page.evaluate(() => document.querySelector('#modal-save-quick input').focus());
  const before = await page.evaluate(() => JSON.stringify([state.tool, state.tokenPositions.length])); await page.keyboard.type('savelf12');
  assert(await page.evaluate(() => JSON.stringify([state.tool, state.tokenPositions.length])) === before, 'typing changed the board');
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
