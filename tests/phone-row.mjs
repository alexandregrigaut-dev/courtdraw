// The slim row at the bottom of a phone: draw tool, colour, undo, Save, More.
//
// The big bars hide themselves, so a new coach was left with the court and two
// small three-dot buttons. The row stays, and the board makes room for it.
// People who pinned or unpinned the toolbar themselves, shared boards,
// presentation mode, tablets and computers do not get it.
//
// The real page in Chromium and WebKit, Firebase replaced by a stub.
//
// Run: node tests/phone-row.mjs [part of a test name]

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
const srv = http.createServer((q, r) => {
  const f = path.join(ROOT, decodeURIComponent(q.url.split('?')[0]));
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'text/plain' });
  fs.createReadStream(f).pipe(r);
});
await new Promise(r => srv.listen(0, '127.0.0.1', r));
const BASE = `http://127.0.0.1:${srv.address().port}`;

// The code that opens and hides the bars, and the install banner, live in the
// script that loads Firebase, so that has to load.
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
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1';
const ANSWERED = JSON.stringify({ v: 1, choice: 'no', at: new Date().toISOString() });
// Somebody who has been here and closed the install banner.
const KNOWN = { cd_welcomed: '1', courtdraw_free_court: 'football_full', pwa_banner_dismissed: '1' };

let browser;
async function open([width, height], storage = KNOWN, { hash = '', iphone = false, touch = true, screen } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height }, ...(screen && { screen }), hasTouch: touch, isMobile: touch, serviceWorkers: 'block', ...(iphone && { userAgent: IPHONE }) });
  await ctx.addInitScript((s) => { for (const [k, v] of Object.entries(s)) if (v !== null && localStorage.getItem(k) === null) localStorage.setItem(k, v); },
    { courtdraw_privacy_choice: ANSWERED, ...storage });
  await ctx.route(u => u.origin !== BASE, r => r.abort());
  await ctx.route('https://www.gstatic.com/firebasejs/**', r => r.fulfill({ contentType: 'text/javascript', body: FIREBASE, headers: { 'access-control-allow-origin': '*' } }));
  await ctx.route(/\/(api|\.netlify\/functions)\//, r => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ plays: [], total: 0 }) }));
  const page = await ctx.newPage();
  await page.goto(BASE + '/courtdraw-app.html' + hash);
  await page.waitForFunction(() => document.querySelector('.player-token') && window._showPtChrome);
  await page.waitForTimeout(400);
  return { ctx, page };
}
const closeAll = (page) => page.evaluate(() => document.querySelectorAll('.modal-backdrop.open').forEach(m => closeModal(m.id)));
// The bars closed, as they are a few seconds later.
async function barsClosed(page) {
  await page.waitForFunction(() => !document.body.classList.contains(innerWidth > innerHeight ? 'ls-chrome-visible' : 'pt-chrome-visible'), null, { timeout: 6000 });
  await page.waitForTimeout(350);
}
async function ready(size, storage, options) {
  const o = await open(size, storage, options);
  await closeAll(o.page); await barsClosed(o.page);
  return o;
}
const BUTTONS = ['#qr-tool', '#qr-color', '#qr-undo', '#qr-save', '#qr-more'];
const rowShown = (page) => page.evaluate(() => { const e = document.getElementById('quick-row'); return !!(e && e.offsetHeight && getComputedStyle(e).visibility === 'visible'); });
// Each button: on screen, at least 44 by 44, and what a finger would hit.
const wrong = (page) => page.evaluate((sels) => sels.map(s => {
  const e = document.querySelector(s); if (!e) return `${s} is missing`;
  const b = e.getBoundingClientRect();
  if (b.width < 44 || b.height < 44) return `${s} is ${Math.round(b.width)} by ${Math.round(b.height)}`;
  if (b.left < 0 || b.right > innerWidth + 0.5 || b.top < 0 || b.bottom > innerHeight + 0.5) return `${s} is off screen`;
  for (const [x, y] of [[0.5, 0.5], [0.1, 0.1], [0.9, 0.9]]) {
    const t = document.elementFromPoint(b.x + b.width * x, b.y + b.height * y);
    if (!t || !(t === e || e.contains(t))) return `${s} is covered by ${t && (t.id || t.className || t.tagName)}`;
  }
}).filter(Boolean).join(', '), BUTTONS);
// Everybody on the edges and in the corners, then: who is under the row, and
// who is cut off at the bottom of the board?
const onTheEdges = (page) => page.evaluate(() => {
  const at = [[0, 0], [0, 1], [1, 0], [1, 1], [0, 0.5], [0.5, 0], [0.5, 1], [1, 0.5]];
  state.tokenPositions.forEach((t, i) => { t.pct = at[i % at.length]; }); repositionTokens();
  return tokensUnder();
});
const helper = (page) => page.evaluate(() => {
  window.tokensUnder = () => {
    const row = document.getElementById('quick-row').getBoundingClientRect(), banner = document.getElementById('pwa-banner').getBoundingClientRect();
    const board = document.getElementById('board-area').getBoundingClientRect();
    const floor = banner.height && banner.top < innerHeight - 1 ? Math.min(row.top, banner.top) : row.top;
    return [...document.querySelectorAll('.player-token')].filter(e => { const b = e.getBoundingClientRect(); return b.bottom > floor + 0.5 || b.bottom > board.bottom + 0.5; }).map(e => e.textContent.trim() || 'ball');
  };
});
async function draw(page) {
  await page.addStyleTag({ content: '.player-token{pointer-events:none!important}' });
  const b = await page.locator('#drawing-canvas').boundingBox();
  const x = b.x + b.width * 0.4, y = b.y + b.height * 0.4;
  await page.mouse.move(x, y); await page.mouse.down();
  await page.mouse.move(x + 40, y + 40, { steps: 4 }); await page.mouse.move(x + 80, y + 60, { steps: 4 }); await page.mouse.up();
}
const saves = (page) => page.evaluate(() => dataLayer.map(a => [...a]).filter(a => a[1] === 'save_dialog_opened').map(a => a[2]));

const PHONES = [[320, 640], [375, 667], [390, 760], [430, 932]], SIDEWAYS = [[568, 320], [667, 375], [844, 390]];

test('first visit: the row is there when the welcome window closes, and stays', async () => {
  for (const size of [[390, 760], [844, 390]]) {
    const { ctx, page } = await open(size, {});
    await page.waitForSelector('#modal-welcome.open, #modal-court-picker.open');
    await barsClosed(page);                       // they go while the window still covers them
    if (await page.isVisible('#modal-welcome')) await page.click('#modal-welcome .welcome-cta');
    await page.waitForSelector('#modal-court-picker.open');
    await page.locator('#court-grid-container .court-card').first().click();
    await page.waitForFunction(() => !document.querySelector('.modal-backdrop.open'));
    await page.waitForTimeout(300);
    assert(!(await wrong(page)), `${size}: ${await wrong(page)}`);
    await page.waitForTimeout(3500);
    assert(!(await wrong(page)), `${size}, a few seconds later: ${await wrong(page)}`);
    await ctx.close();
  }
});

test('five buttons of at least 44 px, on every phone, both ways up', async () => {
  for (const size of [...PHONES, ...SIDEWAYS]) {
    const { ctx, page } = await ready(size);
    assert(!(await wrong(page)), `${size}: ${await wrong(page)}`);
    const row = await page.evaluate(() => document.getElementById('quick-row').getBoundingClientRect().height);
    assert(row <= 52, `${size}: the row is ${row} px high`);
    assert(!(await page.isVisible('#pt-bottom-hint')), `${size}: the three dots are still at the bottom`);
    assert(await page.isVisible('#pt-top-hint'), `${size}: no way to the top bar`);
    await ctx.close();
  }
});

test('no player and no ball is under the row, wherever they stand', async () => {
  for (const size of [...PHONES, ...SIDEWAYS]) {
    const { ctx, page } = await ready(size); await helper(page);
    for (const court of ['football_full', 'basketball_full', 'padel']) {
      await page.evaluate((c) => { state.isPro = true; switchCourt(c, false); }, court); await page.waitForTimeout(350);
      let u = await page.evaluate(() => tokensUnder()); assert(!u.length, `${size} ${court}: ${u}`);
      u = await onTheEdges(page); assert(!u.length, `${size} ${court}, on the edges: ${u}`);
      const s = await page.evaluate(() => [document.getElementById('board-area').getBoundingClientRect().bottom, document.getElementById('quick-row').getBoundingClientRect().top]);
      assert(s[0] <= s[1] + 0.5, `${size} ${court}: the board ends at ${s[0]}, the row starts at ${s[1]}`);
    }
    await ctx.close();
  }
});

test('nothing at the top or bottom covers the row, and no player is under the install banner', async () => {
  for (const size of [[390, 760], [375, 667], [844, 390]]) {
    const { ctx, page } = await ready(size, { ...KNOWN, pwa_banner_dismissed: null }, { iphone: true }); await helper(page);
    await page.waitForFunction(() => document.getElementById('pwa-banner').classList.contains('visible'));
    await page.waitForTimeout(600);
    assert(await page.isVisible('#pwa-banner'), `${size}: no install banner to test with`);
    assert(!(await wrong(page)), `${size}, install banner: ${await wrong(page)}`);
    let u = await onTheEdges(page); assert(!u.length, `${size}, under the banner: ${u}`);
    // The full toolbar is not under the banner either.
    await page.click('#qr-more'); await page.waitForTimeout(400);
    const t = await page.evaluate(() => { const b = document.getElementById('btn-save').getBoundingClientRect(), e = document.elementFromPoint(b.x + b.width / 2, b.y + 6); return !!e?.closest('#btn-save'); });
    assert(t, `${size}: the banner covers the toolbar`);
    await barsClosed(page);
    const small = await page.evaluate(() => canvasW);
    await page.click('#pwa-banner-close'); await page.waitForTimeout(700);
    assert(await page.evaluate(() => canvasW) >= small, `${size}: the board did not take the space back`);
    for (const notice of ['terms-notice', 'trial-banner']) {
      await page.evaluate((id) => { if (id === 'trial-banner') document.getElementById('trial-banner-text').textContent = 'Your Pro trial ends tomorrow, then €6 will be charged. Cancel before then and nothing is charged.'; document.getElementById(id).classList.add('show'); layoutTopStrip(); }, notice);
      await page.waitForTimeout(250);
      assert(await page.isVisible('#' + notice), `${size}: ${notice} is not shown`);
      assert(!(await wrong(page)), `${size}, ${notice}: ${await wrong(page)}`);
      u = await onTheEdges(page); assert(!u.length, `${size}, ${notice}: ${u}`);
      await page.evaluate((id) => { document.getElementById(id).classList.remove('show'); layoutTopStrip(); }, notice);
    }
    await page.evaluate(() => openCookieSettings()); await page.waitForTimeout(400);
    assert(await page.isVisible('#pc-bar'), `${size}: no cookie question to test with`);
    assert(!(await wrong(page)), `${size}, cookie question: ${await wrong(page)}`);
    u = await onTheEdges(page); assert(!u.length, `${size}, cookie question: ${u}`);
    await ctx.close();
  }
});

test('the row stays above the bar at the bottom of an iPhone', async () => {
  for (const [size, inset] of [[[390, 760], 34], [[844, 390], 21]]) {
    const { ctx, page } = await ready(size); await helper(page);
    const cdp = await ctx.newCDPSession(page);
    await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: { bottom: inset } });
    await page.setViewportSize({ width: size[0], height: size[1] - 1 }); await page.waitForTimeout(400);
    const low = await page.evaluate((s) => Math.max(...s.map(x => document.querySelector(x).getBoundingClientRect().bottom)), BUTTONS);
    assert(low <= size[1] - 1 - inset + 0.5, `${size}: the buttons end at ${low}`);
    assert(!(await wrong(page)), `${size}: ${await wrong(page)}`);
    const u = await onTheEdges(page); assert(!u.length, `${size}: ${u}`);
    await ctx.close();
  }
}, 'chromium');

test('undo is grey until there is something to undo', async () => {
  for (const size of [[390, 760], [844, 390]]) {
    const { ctx, page } = await ready(size);
    const off = () => page.evaluate(() => document.getElementById('qr-undo').disabled);
    assert(await off(), `${size}: not grey on an empty board`);
    await draw(page);
    assert(!(await off()), `${size}: still grey after drawing`);
    await page.click('#qr-undo');
    assert(await page.evaluate(() => state.objects.length) === 0, `${size}: the arrow is still there`);
    assert(await off(), `${size}: not grey again`);
    await ctx.close();
  }
});

test('the draw tool and the colour are chosen from the row and used', async () => {
  for (const size of [[320, 640], [390, 760], [844, 390]]) {
    const { ctx, page } = await ready(size);
    const inside = () => page.evaluate(() => [...document.querySelectorAll('#quick-picker button')].map(b => { const r = b.getBoundingClientRect(); return [r.width >= 44, r.height >= 44, r.left >= 0, r.right <= innerWidth, r.bottom <= document.getElementById('quick-row').getBoundingClientRect().top + 0.5].every(Boolean); }));
    await page.click('#qr-tool');
    let ok = await inside(); assert(ok.length === 10 && ok.every(Boolean), `${size}: tools ${ok}`);
    await page.click('#quick-picker [data-tool="line"]');
    assert(!(await page.isVisible('#quick-picker')), `${size}: the tools stay open`);
    assert(/Line/.test(await page.textContent('#qr-tool')), `${size}: the row says ${await page.textContent('#qr-tool')}`);
    await page.click('#qr-color');
    ok = await inside(); assert(ok.length === 8 && ok.every(Boolean), `${size}: colours ${ok}`);
    await page.click('#quick-picker [data-color="#22c55e"]');
    await draw(page);
    const o = await page.evaluate(() => [state.objects.length, state.objects[0]?.type, state.objects[0]?.color, localStorage.getItem('courtdraw_color')].join());
    assert(o === '1,line,#22c55e,#22c55e', `${size}: ${o}`);
    assert(await page.evaluate(() => document.querySelector('#color-dots .active')?.dataset.color) === '#22c55e', `${size}: the toolbar shows another colour`);
    // A finger on the board closes them, a second tap too.
    await page.click('#qr-tool'); await draw(page);
    assert(!(await page.isVisible('#quick-picker')), `${size}: open while drawing`);
    await page.click('#qr-color'); await page.click('#qr-color');
    assert(!(await page.isVisible('#quick-picker')), `${size}: a second tap does not close it`);
    await ctx.close();
  }
});

test('Save opens the save window and says that it came from the row', async () => {
  const { ctx, page } = await ready([390, 760]);
  await page.click('#qr-save');
  assert(await page.isVisible('#modal-save-quick'), 'no save window');
  await closeAll(page);
  await page.evaluate(() => openSaveDialog());
  const [row, bar] = await saves(page);
  assert(row.placement === 'phone_row' && row.source === 'toolbar' && row.variant === 'quick', JSON.stringify(row));
  assert(!('placement' in bar) && bar.source === 'toolbar', JSON.stringify(bar));
  await ctx.close();
});

test('More opens the full toolbar as before, and the row comes back after it', async () => {
  for (const size of [[390, 760], [844, 390]]) {
    const { ctx, page } = await ready(size);
    const b = await page.locator('#qr-more').boundingBox();
    await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2); await page.waitForTimeout(400);
    for (const sel of ['#toolbar', '#phase-bar', '#app-header']) {
      const r = await page.evaluate((s) => { const e = document.querySelector(s).getBoundingClientRect(); return e.top >= -1 && e.bottom <= innerHeight + 1; }, sel);
      assert(r, `${size}: ${sel} did not open`);
    }
    assert(!(await rowShown(page)), `${size}: the row shows through the toolbar`);
    await barsClosed(page);
    assert(!(await wrong(page)), `${size}: ${await wrong(page)}`);
    // Its other buttons do not open the bars.
    const c = await page.locator('#qr-color').boundingBox();
    await page.touchscreen.tap(c.x + c.width / 2, c.y + c.height / 2); await page.waitForTimeout(300);
    assert(await page.isVisible('#quick-picker') && await rowShown(page), `${size}: a tap on the colour opened the bars`);
    await ctx.close();
  }
});

test('drawing at the bottom of the board does not open the bars', async () => {
  const { ctx, page } = await ready([844, 390]);
  const y = await page.evaluate(() => document.getElementById('quick-row').getBoundingClientRect().top - 6);
  await page.touchscreen.tap(300, y); await page.waitForTimeout(300);
  assert(await rowShown(page), 'the bars opened');
  await ctx.close();
});

test('whoever pinned or unpinned the toolbar keeps the screen they have', async () => {
  for (const size of [[390, 760], [844, 390]]) for (const pinned of ['1', '0']) {
    const { ctx, page } = await open(size, { ...KNOWN, toolbar_pinned: pinned });
    await closeAll(page); await page.waitForTimeout(3300);
    assert(!(await rowShown(page)), `${size}, ${pinned}: the row is shown`);
    const at = await page.evaluate(() => [document.getElementById('board-area').getBoundingClientRect().bottom, document.getElementById('toolbar').getBoundingClientRect().bottom].map(Math.round));
    assert(at[0] === size[1], `${size}, ${pinned}: the board ends at ${at[0]}`);
    assert((at[1] === size[1]) === (pinned === '1'), `${size}, ${pinned}: the toolbar ends at ${at[1]}`);
    if (pinned === '0') assert(await page.isVisible('#pt-bottom-hint'), `${size}: the three dots are gone`);
    await ctx.close();
  }
  // Pinning it now takes the row away at once and gives the board its place.
  const { ctx, page } = await ready([390, 760]);
  await page.click('#qr-more'); await page.waitForTimeout(400); await page.click('#toolbar-pin-btn'); await page.waitForTimeout(300);
  const r = await page.evaluate(() => [document.getElementById('quick-row').offsetHeight, document.getElementById('board-area').getBoundingClientRect().bottom].join());
  assert(r === '0,760', r);
  await ctx.close();
});

test('a shared board and presentation mode stay without it', async () => {
  for (const size of [[390, 760], [844, 390]]) {
    const { ctx, page } = await ready(size);
    const board = () => page.evaluate(() => [document.getElementById('quick-row').offsetHeight, document.getElementById('board-area').getBoundingClientRect().bottom].join());
    await page.evaluate(() => { state.isClub = true; document.documentElement.requestFullscreen = undefined; document.documentElement.webkitRequestFullscreen = undefined; enterPresentation(); }); await page.waitForTimeout(300);
    assert(await board() === `0,${size[1]}`, `${size}, presentation: ${await board()}`);
    await page.evaluate(() => exitPresentation()); await page.waitForTimeout(300);
    assert(await rowShown(page), `${size}: not back after presentation`);
    await page.evaluate(() => { document.body.classList.add('share-view'); syncCanvas(); });
    assert(await board() === `0,${size[1]}`, `${size}, shared: ${await board()}`);
    await ctx.close();
  }
});

test('tablets and computers have no row, a narrow window on a computer neither', async () => {
  for (const [size, options] of [[[768, 1024]], [[1024, 768]], [[744, 1133]], [[1280, 760], { touch: false }], [[390, 760], { touch: false, screen: { width: 1440, height: 900 } }], [[507, 1000], { screen: { width: 1024, height: 1366 } }]]) {
    const { ctx, page } = await open(size, KNOWN, options);
    await closeAll(page); await page.waitForTimeout(300);
    assert(await page.evaluate(() => !!document.getElementById('quick-row')) && !(await rowShown(page)), `${size}: the row is shown`);
    assert(await page.evaluate(() => !document.body.classList.contains('quick-row')), `${size}: the board makes room for it`);
    await ctx.close();
  }
});

test('turning the phone keeps the row, and the board fits', async () => {
  const { ctx, page } = await ready([390, 760]); await helper(page);
  for (const [w, h] of [[760, 390], [390, 760]]) {
    await page.setViewportSize({ width: w, height: h }); await page.waitForTimeout(400); await barsClosed(page);
    assert(!(await wrong(page)), `${w}x${h}: ${await wrong(page)}`);
    const u = await onTheEdges(page); assert(!u.length, `${w}x${h}: ${u}`);
  }
  await ctx.close();
});

let passed = 0, failed = 0;
const wanted = tests.filter(t => t.name.toLowerCase().includes((process.argv[2] || '').toLowerCase()));
for (const engine of ['chromium', 'webkit']) {
  const mine = wanted.filter(t => !t.only || t.only === engine);
  try { browser = await pw[engine].launch(); }
  catch (e) {
    // Never silent: a skipped engine must not look like a passing one. In CI
    // it is a failure, because the workflow installs both.
    if (process.env.CI || engine === 'chromium') throw e;
    console.log(`  – WebKit is not installed here: its ${mine.length} tests did NOT run`);
    continue;
  }
  // Most of the time goes into waiting for the bars to hide, so three at once.
  const queue = [...mine];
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
