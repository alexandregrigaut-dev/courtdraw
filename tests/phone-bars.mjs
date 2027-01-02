// The bars on a phone: open until the person closes them, then the three dots.
//
// They used to hide themselves 2.5 seconds after the page opened and 3 seconds
// after each use, so a new coach was left with the court and two small buttons.
// Now they stay, the board makes room for them, and one tap on Hide closes them.
// Tablets, computers and shared boards keep the bars that hide themselves.
//
// The real page in Chromium and WebKit, Firebase replaced by a stub.
//
// Run: node tests/phone-bars.mjs [part of a test name]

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
const KNOWN = { cd_welcomed: '1', courtdraw_free_court: 'football_full', pwa_banner_dismissed: '1', courtdraw_matchday_dismissed: '1' };   // with a card the board starts lower: tests/phone-board.mjs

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
async function ready(size, storage, options) {
  const o = await open(size, storage, options);
  await closeAll(o.page); await o.page.waitForTimeout(350);
  await o.page.evaluate(() => {
    // Everybody on the edges and in the corners, then: who is under something,
    // and who is cut off by the edge of the board?
    window.onTheEdges = () => {
      const at = [[0, 0], [0, 1], [1, 0], [1, 1], [0, 0.5], [0.5, 0], [0.5, 1], [1, 0.5]];
      state.tokenPositions.forEach((t, i) => { t.pct = at[i % at.length]; }); renderTokensFromState();   // as when a play is opened
      return hiddenPlayers();
    };
    window.hiddenPlayers = () => {
      const over = ['app-header', 'phase-bar', 'toolbar', 'toolbar-pin-btn', 'pwa-banner', 'mc-card', 'trial-banner', 'pc-bar'].map(id => document.getElementById(id)).filter(e => e && e.offsetHeight && getComputedStyle(e).visibility === 'visible').map(e => [e.id, e.getBoundingClientRect()]);
      const board = document.getElementById('board-area').getBoundingClientRect(), out = [];
      for (const t of document.querySelectorAll('.player-token')) {
        const b = t.getBoundingClientRect(), who = t.textContent.trim() || 'ball';
        for (const [id, r] of over) if (b.bottom > r.top + 0.5 && b.top < r.bottom - 0.5 && b.right > r.left && b.left < r.right) out.push(`${who} under ${id}`);
        if (b.top < board.top - 0.5 || b.bottom > board.bottom + 0.5) out.push(`${who} cut off`);
      }
      return [...new Set(out)].join(', ');
    };
  });
  return o;
}
const BARS = ['#app-header', '#phase-bar', '#toolbar'];
const TOOLS = ['#btn-undo', '#btn-save', '#toolbar [data-tool="arrow"]', '#toolbar-pin-btn'];
// What is wrong with the open bars: off screen, or a button that something covers?
const barsWrong = (page) => page.evaluate(([bars, tools]) => {
  for (const s of bars) { const b = document.querySelector(s).getBoundingClientRect(); if (b.top < -1 || b.bottom > innerHeight + 1) return `${s} is off screen`; }
  for (const s of tools) {
    const e = document.querySelector(s), b = e.getBoundingClientRect(), t = document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2);
    if (!t || !(t === e || e.contains(t))) return `${s} is covered by ${t && (t.id || t.className || t.tagName)}`;
  }
  return '';
}, [BARS, TOOLS]);
// The clean court: no bar on screen, the board over all of it, the three dots there.
const cleanWrong = (page) => page.evaluate((bars) => {
  for (const s of bars) { const b = document.querySelector(s).getBoundingClientRect(); if (b.bottom > 1 && b.top < innerHeight - 1) return `${s} is on screen`; }
  const b = document.getElementById('board-area').getBoundingClientRect();
  if (b.top > 0.5 || b.bottom < innerHeight - 0.5) return `the board goes from ${b.top} to ${b.bottom}`;
  for (const id of ['pt-top-hint', 'pt-bottom-hint']) {
    const r = document.getElementById(id).getBoundingClientRect(), t = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
    if (t?.id !== id) return `${id} cannot be tapped`;
  }
  return '';
}, BARS);
async function tap(page, sel) {
  const b = await page.locator(sel).boundingBox();
  await page.evaluate(() => { window.__came = []; if (!window.__listens) for (const t of ['touchstart', 'click']) addEventListener(t, () => window.__came.push(t), true); window.__listens = true; });
  // A tap that the browser never gave to the page says nothing about the page:
  // once more. A touch that came and did nothing is a fault, and is not repeated.
  for (let i = 0; i < 2; i++) {
    await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2);
    await page.waitForTimeout(450);
    if (await page.evaluate(() => window.__came.length)) return;
    console.log(`      (the browser did not deliver a tap on ${sel})`);
  }
}
const label = (page) => page.evaluate(() => document.getElementById('toolbar-pin-label').textContent);
const LONGER = 3600;   // than any of the old timers

const PHONES = [[320, 640], [375, 667], [390, 760], [430, 932]], SIDEWAYS = [[568, 320], [667, 375], [844, 390]];

test('first visit: the bars are there when the welcome and the sport picker close, and stay', async () => {
  for (const size of [[390, 760], [375, 667], [844, 390]]) {
    const { ctx, page } = await open(size, {});
    await page.waitForSelector('#modal-welcome.open');
    await page.waitForTimeout(2800);              // they used to go while the window still covered them
    await page.click('#modal-welcome .welcome-cta');
    await page.waitForSelector('#modal-court-picker.open');
    await page.locator('#court-grid-container .court-card').first().click();
    await page.waitForFunction(() => !document.querySelector('.modal-backdrop.open'));
    await page.waitForTimeout(400);
    assert(!(await barsWrong(page)), `${size}: ${await barsWrong(page)}`);
    await tap(page, '#toolbar [data-tool="eraser"]');   // in sight on every phone
    await page.waitForTimeout(LONGER);
    assert(!(await barsWrong(page)), `${size}, a few seconds after a tool: ${await barsWrong(page)}`);
    assert(await page.evaluate(() => localStorage.getItem('toolbar_pinned')) === null, `${size}: a choice was stored for them`);
    await ctx.close();
  }
});

test('one tap on Hide closes them at once, and that is remembered', async () => {
  for (const size of [[320, 640], [390, 760], [844, 390]]) {
    const { ctx, page } = await ready(size);
    assert(/^Hide$/.test(await label(page)), `${size}: the button says ${await label(page)}`);
    await tap(page, '#toolbar-pin-btn');
    // Closed at once, not by a timer; a busy machine may draw the slide late.
    assert(await page.evaluate(() => !/(pt|ls)-chrome-visible/.test(document.body.className)), `${size}: still open after the tap`);
    await page.waitForFunction(() => !document.getElementById('app-header').getAnimations().length);
    assert(!(await cleanWrong(page)), `${size}: ${await cleanWrong(page)}`);
    // The next visit starts clean, with no bars passing by in any frame.
    await ctx.addInitScript(() => {
      window.__flash = '';
      (function look() {
        for (const id of ['app-header', 'phase-bar', 'toolbar']) {
          const e = document.getElementById(id), b = e && e.getBoundingClientRect();
          if (b && b.height && b.bottom > 1 && b.top < innerHeight - 1 && getComputedStyle(e).visibility === 'visible') window.__flash = window.__flash || `${id}, ${document.readyState}`;
        }
        requestAnimationFrame(look);
      })();
    });
    await page.reload(); await page.waitForFunction(() => document.querySelector('.player-token') && window._showPtChrome); await page.waitForTimeout(600);
    const flash = await page.evaluate(() => window.__flash);
    assert(!flash, `${size}: the bars came by (${flash})`);
    assert(!(await cleanWrong(page)), `${size}, next time: ${await cleanWrong(page)}`);
    // ...and the dots still open them.
    await tap(page, '#pt-bottom-hint');
    await page.waitForFunction(() => !document.getElementById('app-header').getAnimations().length);
    assert(!(await barsWrong(page)), `${size}, the dots next time: ${await barsWrong(page)}`);
    await ctx.close();
  }
});

test('the three dots open them, they stay, and that is remembered too', async () => {
  for (const size of [[390, 760], [844, 390]]) for (const dots of ['#pt-top-hint', '#pt-bottom-hint']) {
    const { ctx, page } = await ready(size, { ...KNOWN, toolbar_pinned: '0' });
    assert(!(await cleanWrong(page)), `${size}: ${await cleanWrong(page)}`);
    await tap(page, dots);
    await page.waitForTimeout(LONGER);
    assert(!(await barsWrong(page)), `${size} ${dots}: ${await barsWrong(page)} (after ${await page.evaluate(() => window.__came)})`);
    await page.reload(); await page.waitForFunction(() => document.querySelector('.player-token') && window._showPtChrome); await page.waitForTimeout(600);
    assert(!(await barsWrong(page)), `${size} ${dots}, next time: ${await barsWrong(page)}`);
    await ctx.close();
  }
});

test('no player and no ball is under the open bars, wherever they stand', async () => {
  for (const size of [...PHONES, ...SIDEWAYS]) {
    const { ctx, page } = await ready(size);
    for (const court of ['football_full', 'basketball_full', 'padel']) {
      await page.evaluate((c) => { state.isPro = true; switchCourt(c, false); }, court); await page.waitForTimeout(350);
      let u = await page.evaluate(() => hiddenPlayers()); assert(!u, `${size} ${court}: ${u}`);
      u = await page.evaluate(() => onTheEdges()); assert(!u, `${size} ${court}, on the edges: ${u}`);
    }
    const open = await page.evaluate(() => canvasW);
    await tap(page, '#toolbar-pin-btn');
    assert(await page.evaluate(() => canvasW) > open, `${size}: the board did not take the space back`);
    await ctx.close();
  }
});

test('nor under a notice, the cookie question or the install banner, and none of those covers a tool', async () => {
  for (const size of [[390, 760], [375, 667], [844, 390], [820, 1180]]) {
    const { ctx, page } = await ready(size, { ...KNOWN, pwa_banner_dismissed: null, cd_guest_note: '1' }, { iphone: true });   // the note about an account comes before the banner
    const check = async (what, tools = true) => {
      if (tools) assert(!(await barsWrong(page)), `${size}, ${what}: ${await barsWrong(page)}`);
      const u = await page.evaluate(() => onTheEdges()); assert(!u, `${size}, ${what}: ${u} ${await page.evaluate(() => `room below ${_barBottom}, banner ${_bannerHeight}`)}`);
    };
    await page.evaluate(() => saveTactic());   // it comes after a saved play
    await page.waitForFunction(() => document.getElementById('pwa-banner').classList.contains('visible'));
    await page.waitForTimeout(700);
    // It slides in and rises above its place for a moment: look when it stands still.
    await page.waitForFunction(() => !document.getElementById('pwa-banner').getAnimations().length);
    assert(await page.isVisible('#pwa-banner'), `${size}: no install banner to test with`);
    await check('install banner');
    await page.click('#pwa-banner-close'); await page.waitForTimeout(700);
    for (const notice of ['mc-card', 'trial-banner']) {
      await page.evaluate((id) => { if (id === 'trial-banner') document.getElementById('trial-banner-text').textContent = 'Your Pro trial ends tomorrow, then €6 will be charged. Cancel before then and nothing is charged.'; document.getElementById(id).classList.add('show'); layoutTopStrip(); }, notice);
      await page.waitForTimeout(300);
      assert(await page.isVisible('#' + notice), `${size}: ${notice} is not shown`);
      // The end-of-trial message lies over the top bar until it is closed, as before.
      await check(notice, notice !== 'trial-banner');
      await page.evaluate((id) => { document.getElementById(id).classList.remove('show'); layoutTopStrip(); }, notice);
    }
    await page.evaluate(() => openCookieSettings()); await page.waitForTimeout(400);
    assert(await page.isVisible('#pc-bar'), `${size}: no cookie question to test with`);
    await check('cookie question');
    await ctx.close();
  }
});

test('the board fits between them above the bar at the bottom of an iPhone', async () => {
  for (const [size, bottom, top] of [[[390, 760], 34, 47], [[844, 390], 21, 0]]) {
    const { ctx, page } = await ready(size);
    const cdp = await ctx.newCDPSession(page);
    await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: { bottom, top } });
    await page.setViewportSize({ width: size[0], height: size[1] - 1 }); await page.waitForTimeout(400);
    assert(!(await barsWrong(page)), `${size}: ${await barsWrong(page)}`);
    const u = await page.evaluate(() => onTheEdges()); assert(!u, `${size}: ${u}`);
    await ctx.close();
  }
}, 'chromium');

test('drawing and pinching land under the finger while they are open', async () => {
  for (const size of [[390, 760], [844, 390]]) {
    const { ctx, page } = await ready(size);
    await page.addStyleTag({ content: '.player-token{pointer-events:none!important}' });
    const b = await page.locator('#drawing-canvas').boundingBox();
    const from = [b.x + b.width * 0.3, b.y + b.height * 0.3], to = [b.x + b.width * 0.6, b.y + b.height * 0.7];
    await page.mouse.move(...from); await page.mouse.down(); await page.mouse.move((from[0] + to[0]) / 2, (from[1] + to[1]) / 2, { steps: 4 }); await page.mouse.move(...to, { steps: 4 }); await page.mouse.up();
    const off = await page.evaluate((to) => {
      const p = state.objects[0].points.at(-1), r = canvas.getBoundingClientRect(), up = state.portraitRotated;
      const x = up ? r.right - p[1] / 600 * r.width : r.left + p[0] / 1000 * r.width, y = up ? r.top + p[0] / 1000 * r.height : r.top + p[1] / 600 * r.height;
      return Math.hypot(x - to[0], y - to[1]);
    }, to);
    assert(off < 6, `${size}: the arrow ends ${off.toFixed(1)} px from the finger`);
    const slip = await page.evaluate(() => {
      const el = document.getElementById('court-container'), r0 = canvas.getBoundingClientRect();
      const cx = r0.x + r0.width * 0.45, cy = r0.y + r0.height * 0.4;
      const fire = (type, d) => { const ts = [-d, d].map((k, i) => new Touch({ identifier: i, target: el, clientX: cx + k, clientY: cy })); el.dispatchEvent(new TouchEvent(type, { touches: ts, targetTouches: ts, changedTouches: ts, bubbles: true, cancelable: true })); };
      fire('touchstart', 40); fire('touchmove', 80);
      const r1 = canvas.getBoundingClientRect();
      return [state.zoom, Math.hypot(r1.x + r1.width * 0.45 - cx, r1.y + r1.height * 0.4 - cy)];
    });
    assert(Math.abs(slip[0] - 2) < 0.001 && slip[1] < 2, `${size}: zoom ${slip[0]}, the point under the fingers moved ${slip[1].toFixed(1)} px`);
    await ctx.close();
  }
}, 'chromium');

test('whoever pinned them starts with them open, whoever unpinned them starts with the clean court', async () => {
  for (const size of [[390, 760], [844, 390]]) for (const pinned of ['1', '0']) {
    const { ctx, page } = await ready(size, { ...KNOWN, toolbar_pinned: pinned });
    await page.waitForTimeout(LONGER);
    const r = pinned === '1' ? await barsWrong(page) : await cleanWrong(page);
    assert(!r, `${size}, ${pinned}: ${r}`);
    assert(await page.evaluate(() => localStorage.getItem('toolbar_pinned')) === pinned, `${size}, ${pinned}: the setting changed`);
    await ctx.close();
  }
});

test('with the bars closed, drawing near an edge does not open them', async () => {
  const { ctx, page } = await ready([844, 390], { ...KNOWN, toolbar_pinned: '0' });
  for (const y of [8, 382]) { await page.touchscreen.tap(300, y); await page.waitForTimeout(300); }
  assert(!(await cleanWrong(page)), await cleanWrong(page));
  await ctx.close();
});

// The bars slide after the phone is turned, and a slow machine needs a second for it: what counts is where they end.
const settled = async (wrong, page) => { const until = Date.now() + 5000; let w; while ((w = await wrong(page)) && Date.now() < until) await page.waitForTimeout(100); return w; };
test('turning the phone keeps them open or closed, and the board fits', async () => {
  const { ctx, page } = await ready([390, 760]);
  for (const [w, h] of [[760, 390], [390, 760]]) {
    await page.setViewportSize({ width: w, height: h }); await page.waitForTimeout(600);
    const wrong = await settled(barsWrong, page); assert(!wrong, `open, ${w}x${h}: ${wrong}`);
    const u = await page.evaluate(() => onTheEdges()); assert(!u, `${w}x${h}: ${u}`);
  }
  await tap(page, '#toolbar-pin-btn');
  for (const [w, h] of [[760, 390], [390, 760]]) {
    await page.setViewportSize({ width: w, height: h }); await page.waitForTimeout(600);
    const wrong = await settled(cleanWrong, page); assert(!wrong, `closed, ${w}x${h}: ${wrong}`);
  }
  await ctx.close();
});

const SHARED = '#s=' + Buffer.from(encodeURIComponent(JSON.stringify({ courtId: 'padel', objects: [], tokens: [{ id: 't1', type: 'player', team: 'blue', label: 'A1', pct: [0.5, 0.5] }] }))).toString('base64');
test('a shared board keeps the bars that hide themselves', async () => {
  for (const size of [[390, 760], [844, 390]]) for (const stored of [null, '0']) {
    const { ctx, page } = await open(size, { ...KNOWN, toolbar_pinned: stored }, { hash: SHARED });
    const where = `${size}, stored ${stored}`;
    assert(await page.evaluate(() => document.body.classList.contains('share-view')), `${where}: not a shared board`);
    assert(await page.evaluate(() => !document.body.classList.contains('toolbar-pinned')), `${where}: the bars start pinned`);
    assert(await label(page) === 'Keep open', `${where}: the button says ${await label(page)}`);
    assert(await page.evaluate(() => getComputedStyle(document.getElementById('toolbar')).visibility) === 'visible', `${where}: the bars are not drawn`);
    // The board does not make room for the bars, only for the invitation below it.
    const board = () => page.evaluate(() => { const b = document.getElementById('board-area').getBoundingClientRect(), f = document.getElementById('share-footer').getBoundingClientRect(); return Math.abs(b.top) < 1 && Math.abs(b.bottom - f.top) < 1 && Math.abs(f.bottom - innerHeight) < 1; });
    assert(await board(), `${where}: the board makes room for the bars`);
    await page.waitForTimeout(LONGER);
    assert(await page.evaluate(() => document.getElementById('toolbar').getBoundingClientRect().top >= innerHeight), `${where}: the bars are still there`);
    assert(await board(), `${where}: the board is not whole`);
    await page.touchscreen.tap(...await page.evaluate(() => { const b = document.getElementById('pt-bottom-hint').getBoundingClientRect(); return [b.x + b.width / 2, b.y + b.height / 2]; }));
    await page.waitForTimeout(LONGER + 400);
    assert(await page.evaluate(() => document.getElementById('toolbar').getBoundingClientRect().top >= innerHeight), `${where}: opened with the dots, the bars stay`);
    assert(await page.evaluate(() => localStorage.getItem('toolbar_pinned')) === stored, `${where}: their own choice changed`);
    await ctx.close();
  }
});

test('a link that ends up in the address does not change the bars of the one who shares', async () => {
  for (const size of [[390, 760], [844, 390]]) {
    const { ctx, page } = await ready(size, { ...KNOWN, cd_follow_line: '1' });   // with that line the board starts lower: tests/follow-links.mjs
    await page.evaluate(() => {
      Object.defineProperty(navigator, 'share', { value: undefined, configurable: true });
      Object.defineProperty(navigator, 'clipboard', { value: { writeText: () => Promise.reject(new Error('no')) }, configurable: true });
      shareBoard();
    });
    await page.waitForFunction(() => location.hash.startsWith('#s='));
    await tap(page, '#toolbar [data-tool="eraser"]');   // in sight on every phone
    await page.waitForTimeout(LONGER);
    assert(!(await barsWrong(page)), `${size}: ${await barsWrong(page)}`);
    await tap(page, '#toolbar-pin-btn');
    await page.waitForFunction(() => !document.getElementById('app-header').getAnimations().length);
    assert(!(await cleanWrong(page)), `${size}, after Hide: ${await cleanWrong(page)}`);
    await tap(page, '#pt-bottom-hint');
    await page.waitForTimeout(LONGER);
    assert(!(await barsWrong(page)), `${size}, after the dots: ${await barsWrong(page)}`);
    await ctx.close();
  }
});

test('the full screen of a club has everything but the strip of the steps, and the bars are back after it', async () => {
  for (const size of [[390, 760], [844, 390]]) {
    const { ctx, page } = await ready(size);
    await page.evaluate(() => { state.isClub = true; state.phases.push(structuredClone(state.phases[0])); updatePhaseUI(); document.documentElement.requestFullscreen = undefined; document.documentElement.webkitRequestFullscreen = undefined; enterPresentation(); }); await page.waitForTimeout(300);
    const r = await page.evaluate(() => { const b = document.getElementById('board-area').getBoundingClientRect(), s = document.getElementById('presentation-overlay').getBoundingClientRect(); return [b.left, b.top, Math.max(s.top - b.bottom, s.left - b.right), s.right, s.bottom, document.getElementById('toolbar').offsetHeight].join(); });
    assert(r === `0,0,0,${size},0`, `${size}: ${r}`);
    await page.evaluate(() => exitPresentation()); await page.waitForTimeout(400);
    assert(!(await barsWrong(page)), `${size}: ${await barsWrong(page)}`);
    await ctx.close();
  }
});

// iPads, an Android tablet, and a tablet that shows two apps side by side.
const TABLETS = [[[768, 1024]], [[820, 1180]], [[600, 960]], [[1024, 1366]], [[507, 1000], { screen: { width: 1024, height: 1366 } }]];

test('an upright tablet starts with them open, the board fits between them, and they stay', async () => {
  for (const [size, options] of TABLETS) {
    const { ctx, page } = await ready(size, KNOWN, options);
    await page.waitForTimeout(LONGER);
    assert(!(await barsWrong(page)), `${size}: ${await barsWrong(page)}`);
    assert(await label(page) === 'Hide', `${size}: the button says ${await label(page)}`);
    for (const court of ['football_full', 'padel']) {
      await page.evaluate(c => { state.isPro = true; switchCourt(c, false); }, court); await page.waitForTimeout(350);
      const u = await page.evaluate(() => hiddenPlayers() || onTheEdges()); assert(!u, `${size} ${court}: ${u}`);
    }
    await ctx.close();
  }
});

test('on an upright tablet Hide closes them, the dots open them, and both are remembered', async () => {
  for (const [size, options] of [TABLETS[1], TABLETS[2]]) {
    const { ctx, page } = await ready(size, KNOWN, options);
    const again = async () => { await page.reload(); await page.waitForFunction(() => document.querySelector('.player-token') && window._showPtChrome); await page.waitForTimeout(600); };
    await tap(page, '#toolbar-pin-btn');
    assert(!(await cleanWrong(page)), `${size}, Hide: ${await cleanWrong(page)}`);
    await again(); assert(!(await cleanWrong(page)), `${size}, closed, next time: ${await cleanWrong(page)}`);
    await tap(page, '#pt-bottom-hint'); await page.waitForTimeout(LONGER);
    assert(!(await barsWrong(page)), `${size}, the dots: ${await barsWrong(page)}`);
    await again(); assert(!(await barsWrong(page)), `${size}, open, next time: ${await barsWrong(page)}`);
    await ctx.close();
  }
});

test('turning a tablet: upright the bars follow the choice, on its side it is as before', async () => {
  for (const stored of [null, '0']) {
    const { ctx, page } = await ready([1180, 820], { ...KNOWN, toolbar_pinned: stored });
    const turn = async (w, h) => { await page.setViewportSize({ width: w, height: h }); await page.waitForTimeout(700); };
    const side = () => page.evaluate(() => { const b = document.getElementById('app-header').getBoundingClientRect(), t = document.getElementById('toolbar').getBoundingClientRect();
      return b.top >= -1 && t.bottom <= innerHeight + 1 && !document.body.classList.contains('bars-fit') && !document.body.classList.contains('toolbar-pinned'); });
    assert(await side(), `${stored}: on its side`);
    for (let i = 0; i < 2; i++) {
      await turn(820, 1180);
      const r = stored === '0' ? await cleanWrong(page) : await barsWrong(page); assert(!r, `${stored}, upright: ${r}`);
      await turn(1180, 820); assert(await side(), `${stored}: on its side again`);
    }
    await ctx.close();
  }
});

test('a shared play on a tablet, and a narrow window on a computer, keep the bars that hide themselves', async () => {
  const { ctx, page } = await open([820, 1180], KNOWN, { hash: SHARED });
  await page.waitForTimeout(LONGER);
  assert(await label(page) === 'Keep open' && await page.evaluate(() => document.getElementById('toolbar').getBoundingClientRect().top >= innerHeight), 'the bars of a shared play stay');
  await ctx.close();
  for (const [size, options] of [[[390, 760], { touch: false, screen: { width: 1440, height: 900 } }], [[820, 1180], { touch: false, screen: { width: 1440, height: 1200 } }]]) {
    const { ctx, page } = await open(size, KNOWN, options); await closeAll(page);
    assert(await label(page) === 'Keep open', `${size}: the button says ${await label(page)}`);
    const whole = await page.evaluate(() => Math.round(document.getElementById('board-area').getBoundingClientRect().height) === innerHeight);
    assert(whole, `${size}: the board makes room`);
    await page.waitForTimeout(LONGER);
    assert(await page.evaluate(() => document.getElementById('toolbar').getBoundingClientRect().top >= innerHeight), `${size}: the bars are still there`);
    await page.click('#pt-bottom-hint'); await page.waitForTimeout(300); await page.click('#toolbar-pin-btn');
    assert(await label(page) === 'Pinned', `${size}: the button says ${await label(page)}`);
    await ctx.close();
  }
  for (const size of [[1024, 768], [1280, 760]]) {
    const { ctx, page } = await open(size, KNOWN, { touch: size[0] < 1200 }); await closeAll(page);
    assert(await page.evaluate(() => !document.body.classList.contains('bars-fit') && !document.body.classList.contains('toolbar-pinned')), `${size}: changed`);
    await ctx.close();
  }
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
  // Most of the time goes into waiting to see that the bars stay, so three at once.
  const queue = [...mine];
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
