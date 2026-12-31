// The window in the app that shows a ready-made play moving, one step at a time:
// from "Watch it step by step" in the Community, and from the play button of the
// board while such a play is open and unchanged.
//
// The real app and the real pages in Chromium and WebKit, Firebase replaced by a stub.
//
// Run: node tests/watch-window.mjs [part of a test name]

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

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
const LIBRARY = require(path.join(ROOT, 'tactics-library.js'));
const { PLAY_PAGES, pageOf } = require(path.join(ROOT, 'scripts/play-pages-data.js'));
const PAGES = PLAY_PAGES.filter(p => p.beats), byId = id => LIBRARY.find(p => p.id === id), byPlay = id => PAGES.find(p => p.id === id);

let browser;
const PHONES = { 'smallest phone': [320, 568], 'small iPhone': [375, 600], iPhone: [390, 760] };
const TABLES = { iPad: [820, 1180], 'large iPad': [1024, 1366], 'iPad on its side': [1180, 820] };
const FLAT = { 'smallest phone on its side': [568, 320], 'iPhone on its side': [750, 343], 'Android phone on its side': [880, 412] };
const SCREENS = { ...PHONES, ...TABLES, computer: [1440, 900], ...FLAT };
async function open(size = 'computer', { address = '/app', still = false, storage = {}, theme = 'dark', plan = '', before } = {}) {
  const [width, height] = SCREENS[size], touch = size !== 'computer';
  const ctx = await browser.newContext({ viewport: { width, height }, hasTouch: touch, isMobile: touch, serviceWorkers: 'block', reducedMotion: still ? 'reduce' : 'no-preference' });
  await ctx.addInitScript(s => { for (const [k, v] of Object.entries(s)) if (localStorage.getItem(k) === null) localStorage.setItem(k, v); },
    { courtdraw_privacy_choice: JSON.stringify({ v: 1, choice: 'no', at: new Date().toISOString() }), cd_welcomed: '1', pwa_banner_dismissed: '1', courtdraw_free_court: 'american_football', ...storage });
  await ctx.route(u => u.origin !== BASE, r => r.abort());
  await ctx.route('https://www.gstatic.com/firebasejs/**', r => r.fulfill({ contentType: 'text/javascript', body: FIREBASE, headers: { 'access-control-allow-origin': '*' } }));
  await ctx.route(/\/(api|\.netlify\/functions)\//, r => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ plays: [], total: 0 }) }));
  if (before) await before(ctx);
  const page = await ctx.newPage(); page.setDefaultTimeout(8000); page.wrong = []; page.on('pageerror', e => page.wrong.push(e.message));
  await page.goto(BASE + address); await page.waitForFunction(() => document.querySelector('.player-token'));
  await page.evaluate(([t, p]) => { document.documentElement.setAttribute('data-theme', t); if (p) state[window.itsPlan = p] = true; }, [theme, plan]);
  return { ctx, page };
}
const press = (page, l) => (page.viewportSize().width === 1440 ? l.click() : l.tap());
const ready = page => page.waitForFunction(() => document.querySelector('#watch-window.open .ww-stage svg'));
const shut = page => page.waitForFunction(() => !document.querySelector('#watch-window').classList.contains('open'));
// Two plays in every sport move for everybody, the others with Pro: two-free-plays.mjs.
const may = (page, id) => page.evaluate(i => { if (!window.itsPlan) state.isPro = !!stepsOf(i)?.inApp && !stepsOf(i).free; }, id);
const onBoard = async (page, id) => { await may(page, id); await page.evaluate(i => loadCommunityPlay(_libraryPlays().find(p => p.id === i)), id); };
const watch = async (page, id) => { await may(page, id); await page.evaluate(i => watchPlay(i, 'community'), id); await ready(page); };
async function community(page, sport = 'All') {
  await page.evaluate(() => openCommunityLibrary()); await page.waitForFunction(() => window.__communityPlays);
  await page.waitForTimeout(150); await page.evaluate(s => { commLibState.sport = s; commLibState.page = 0; renderCommunityGrid(); }, sport);
}
const link = (page, id) => page.locator(`.comm-steps[href="${pageOf(id)}"]`);
// What the window shows now.
const now = page => page.evaluate(() => {
  const w = document.getElementById('watch-window'), svg = w.querySelector('.ww-stage svg'), shift = g => { const m = (g.getAttribute('transform') || '').match(/translate\(([-\d.]+)[ ,]([-\d.]+)/); return m ? [Number(m[1]), Number(m[2])] : [0, 0]; };
  return { say: [...w.querySelectorAll('.ww-say p')].filter(p => getComputedStyle(p).visibility === 'visible').map(p => p.innerText.replace(/\s+/g, ' ').trim()),
    marks: [...w.querySelectorAll('.ww-marks i')].map(i => (i.classList.contains('now') ? 'now' : i.classList.contains('was') ? 'was' : '')), who: [...svg.querySelectorAll('[data-t]')].sort((a, b) => a.dataset.t - b.dataset.t).map(shift),
    lines: [...svg.querySelectorAll('[data-a]')].map(a => Number(a.style.opacity || 1)), button: w.querySelector('#ww-play').getAttribute('aria-label') };
});
const sentences = p => p.beats.map(b => b.steps.map(s => s.say));


// TEMPORARY. Which element has another size than the one it was last told about,
// at the moment the browser writes "ResizeObserver loop"?
const spy = c => c.addInitScript(() => {
  const Real = window.ResizeObserver, all = [], log = window.roLog = [], t = () => Math.round(performance.now());
  const who = e => (e.id ? '#' + e.id : '.' + String(e.className.baseVal ?? e.className).split(' ')[0]);
  const inner = e => { const c = getComputedStyle(e); return c.display === 'none' ? '0x0' : `${(parseFloat(c.width) || 0).toFixed(3)}x${(parseFloat(c.height) || 0).toFixed(3)}`; };
  let now = null;
  for (const name of ['requestAnimationFrame', 'setTimeout']) { const f = window[name]; window[name] = (g, ...r) => f.call(window, typeof g === 'function' ? (...a) => { const was = now; now = name; try { return g(...a); } finally { now = was; } } : g, ...r); }
  window.ResizeObserver = class extends Real {
    constructor(f) { const from = (new Error().stack || '').split('\n').slice(1, 3).join(' < ').replace(/https?:\/\/[^/]+/g, '');
      super((es, o) => { for (const e of es) { const m = all.find(x => x.o === o && x.e === e.target); if (m) m.told = `${e.contentRect.width.toFixed(3)}x${e.contentRect.height.toFixed(3)}`; }
        const before = all.map(m => inner(m.e)); f(es, o); const after = all.map(m => inner(m.e));
        log.push(`${t()} told ${es.map(e => `${who(e.target)} ${e.contentRect.width.toFixed(1)}x${e.contentRect.height.toFixed(1)}`).join(', ')}${before.some((b, i) => b !== after[i]) ? ' CHANGED AT ONCE ' + all.filter((m, i) => before[i] !== after[i]).map(m => who(m.e)).join() : ''}`); if (log.length > 400) log.shift(); });
      this.from = from; }
    observe(e, ...r) { all.push({ o: this, e, told: 'never', from: this.from }); super.observe(e, ...r); }
  };
  window.addEventListener('error', ev => { if (!/ResizeObserver/.test(ev.message)) return;
    (window.roFound ||= []).push(JSON.stringify({ at: t(), fonts: document.fonts.status, state: document.readyState, differs: all.map(m => ({ who: who(m.e), told: m.told, is: inner(m.e), from: m.from })).filter(m => m.told !== m.is), told: log.slice(-12) })); });
});
let errors = 0, opened = 0;
const once = async size => { const { ctx, page } = await open(size, { still: true, before: spy }); opened++; let doing = 'the start'; const seen = new Set();
  const see = async () => { for (const f of await page.evaluate(() => window.roFound || [])) if (!seen.has(f)) { seen.add(f); errors++; console.log(`FOUND ${size}, ${doing}: ${f}`); } };
  await see();
  for (const p of PAGES) { doing = p.id; await watch(page, p.id); await see(); for (let k = 1; k <= p.beats.length; k++) { doing = `${p.id} ${k}`; await press(page, page.locator('#ww-next')); await see(); } doing = `${p.id} shut`; await page.click('.ww-close'); await see(); }
  const other = page.wrong.filter(w => !/ResizeObserver/.test(w)); console.log(`${size}: ${seen.size} found, ${page.wrong.length} page errors ${other.join()}`); await ctx.close(); };
browser = await pw[process.env.ENGINES || 'webkit'].launch(); const until = Date.now() + Number(process.env.FOR || 660) * 1000, sizes = ['large iPad', 'iPad', 'iPad on its side'];
await Promise.all([0, 1, 2].map(async i => { for (let n = i; Date.now() < until; n++) try { await once(sizes[n % 3]); } catch (e) { console.log('! ' + String(e.message).split('\n')[0]); } }));
await browser.close(); srv.close(); console.log(`${opened} runs, ${errors} found`); process.exit(1);   // red on purpose: a look, not a test
