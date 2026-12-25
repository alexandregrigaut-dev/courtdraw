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
async function ready(size, storage, options) {
  const o = await open(size, storage, options);
  await closeAll(o.page); await o.page.waitForTimeout(350);
  await o.page.evaluate(() => {
    // Everybody on the edges and in the corners, then: who is under something,
    // and who is cut off by the edge of the board?
    window.onTheEdges = () => {
      const at = [[0, 0], [0, 1], [1, 0], [1, 1], [0, 0.5], [0.5, 0], [0.5, 1], [1, 0.5]];
      state.tokenPositions.forEach((t, i) => { t.pct = at[i % at.length]; }); repositionTokens();
      return hiddenPlayers();
    };
    window.hiddenPlayers = () => {
      const over = ['app-header', 'phase-bar', 'toolbar', 'toolbar-pin-btn', 'pwa-banner', 'terms-notice', 'mc-card', 'trial-banner', 'pc-bar'].map(id => document.getElementById(id)).filter(e => e && e.offsetHeight && getComputedStyle(e).visibility === 'visible').map(e => [e.id, e.getBoundingClientRect()]);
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

const LOG = () => {
  window.__log = []; let last = '';
  (function look() {
    const h = document.getElementById('app-header');
    if (h && document.body) {
      const a = h.getAnimations()[0], b = Math.round(h.getBoundingClientRect().bottom);
      const s = [b, a ? a.playState + '@' + Math.round(a.currentTime ?? -1) : '-', /(pt|ls)-chrome-visible/.test(document.body.className) ? 'open' : 'closed', document.visibilityState].join(' ');
      window.__frames = (window.__frames || 0) + 1;
      if (s !== last) window.__log.push(Math.round(performance.now()) + 'ms f' + window.__frames + ': ' + s); last = s;
    }
    requestAnimationFrame(look);
  })();
};
async function one(engine, stored, name) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 760 }, hasTouch: true, isMobile: true, serviceWorkers: 'block' });
  await ctx.addInitScript((s) => { for (const [k, v] of Object.entries(s)) if (v !== null) localStorage.setItem(k, v); }, { courtdraw_privacy_choice: ANSWERED, ...KNOWN, toolbar_pinned: stored });
  await ctx.addInitScript(LOG);
  await ctx.route(u => u.origin !== BASE, r => r.abort());
  await ctx.route('https://www.gstatic.com/firebasejs/**', r => r.fulfill({ contentType: 'text/javascript', body: FIREBASE, headers: { 'access-control-allow-origin': '*' } }));
  await ctx.route(/\/(api|\.netlify\/functions)\//, r => r.fulfill({ contentType: 'application/json', body: '{"plays":[],"total":0}' }));
  const page = await ctx.newPage();
  await page.goto(BASE + '/courtdraw-app.html');
  await page.waitForFunction(() => document.querySelector('.player-token') && window._showPtChrome);
  await page.waitForTimeout(750);
  let tapped = '';
  if (stored === null) {
    const b = await page.locator('#toolbar-pin-btn').boundingBox();
    tapped = 'tap at ' + await page.evaluate(() => Math.round(performance.now()));
    await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2);
  }
  const at = [];
  for (let i = 0; i < 12; i++) { await page.waitForTimeout(250); at.push(await page.evaluate(() => { const h = document.getElementById('app-header'); return Math.round(performance.now()) + ':' + Math.round(h.getBoundingClientRect().bottom) + '/f' + window.__frames; })); }
  const log = await page.evaluate(() => window.__log);
  console.log(`\n[${engine}] ${name} stored=${stored} ${tapped}\n  asked: ${at.join(' ')}\n  frames: ${log.length > 24 ? [...log.slice(0, 8), '...', ...log.slice(-14)].join('\n          ') : log.join('\n          ')}`);
  await ctx.close();
}
for (const engine of ['webkit', 'chromium']) for (let round = 0; round < 3; round++) {
  browser = await pw[engine].launch();
  await Promise.all([one(engine, null, `round ${round} first`), one(engine, '0', `round ${round} first`), one(engine, null, `round ${round} first-b`)]);
  await one(engine, null, `round ${round} later`); await one(engine, '0', `round ${round} later`);
  await browser.close();
}
srv.close(); process.exit(0);
