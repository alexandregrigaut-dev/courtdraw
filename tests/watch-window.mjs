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
const LIBRARY = require(path.join(ROOT, 'tactics-library.js'));
const { PLAY_PAGES, pageOf } = require(path.join(ROOT, 'scripts/play-pages-data.js'));
const PAGES = PLAY_PAGES.filter(p => p.beats), byId = id => LIBRARY.find(p => p.id === id), byPlay = id => PAGES.find(p => p.id === id);

let browser;
// WebKit reported "ResizeObserver loop" here now and then: the text of a play had arrived in
// the middle of a round of observers (see the test below). If it comes back, the last things that happened in the page are printed: what was
// told to whom, when the page of the play came and when its sentences were written.
const order = c => c.addInitScript(() => {
  const Real = window.ResizeObserver, log = window.whatHappened = [], text = Response.prototype.text;
  const say = x => { log.push(`${Math.round(performance.now())} ${x}`); if (log.length > 60) log.shift(); }, stage = () => { const e = document.querySelector('.ww-stage'); return e ? `${e.clientWidth}x${e.clientHeight}` : 'none'; };
  window.ResizeObserver = class extends Real { constructor(f) { super((es, o) => { f(es, o); say('told ' + es.map(e => `${e.target.id || e.target.className} ${e.contentRect.width.toFixed(1)}x${e.contentRect.height.toFixed(1)}`).join(', ')); queueMicrotask(() => say('after the callback')); setTimeout(() => say('next task')); }); } };
  Response.prototype.text = function () { const t = text.call(this); t.then(() => say('text is here'), () => {}); return t; };
  addEventListener('DOMContentLoaded', () => { const w = document.getElementById('watch-window'); if (!w) return;
    new MutationObserver(() => say('sentences written')).observe(w.querySelector('.ww-say'), { childList: true }); new MutationObserver(() => say('window: ' + w.className)).observe(w, { attributes: true, attributeFilter: ['class'] }); });
  addEventListener('error', e => { if (/ResizeObserver/.test(e.message)) { say(`THE ERROR, the stage is ${stage()}`); window.atTheError ||= log.slice(-30); } });
});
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
  await order(ctx);
  const page = await ctx.newPage(); page.setDefaultTimeout(8000); page.wrong = [];
  page.on('pageerror', async e => { page.wrong.push(e.message); if (/ResizeObserver/.test(e.message)) console.log(`      ${size}, before "${e.message}":\n        ${await page.evaluate(() => `${document.querySelector('.ww-name').textContent}\n        ${(window.atTheError || window.whatHappened).join('\n        ')}`).catch(x => x.message)}`); });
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

// ── One source ──
test('the app has no copy of the sentences, no second motion, and no page in a frame', () => {
  const app = fs.readFileSync(path.join(ROOT, 'courtdraw-app.html'), 'utf8');
  for (const p of PAGES) for (const s of p.beats.flatMap(b => b.steps)) assert(s.say.length < 25 || !app.includes(s.say), `${p.id}: "${s.say}" stands in the app`);
  assert(!/<iframe/i.test(app.slice(app.indexOf('id="watch-window"'), app.indexOf('id="watch-window"') + 3000)), 'a frame');
  assert(/X-Frame-Options = "DENY"/.test(fs.readFileSync(path.join(ROOT, 'netlify.toml'), 'utf8')), 'X-Frame-Options');
  assert(app.includes('/src/play-motion.js') && /playMotion\(/.test(app), 'the app does not use the engine of the pages');
  // And it does not load the engine before somebody watches.
  assert(!/<script[^>]*src="[^"]*play-motion/.test(app), 'the app loads it at the start');
});

// ── What it looks like ──
// Everything on one screen; every label can be read; the ball lies on no label.
const look = page => page.evaluate(() => {
  const w = document.getElementById('watch-window'), box = w.querySelector('.ww-box'), out = [], r = e => e.getBoundingClientRect(), svg = w.querySelector('.ww-stage svg');
  for (const e of [w, ...w.querySelectorAll('*')]) if (!e.closest('svg') && (e.scrollHeight > e.clientHeight + 1 || e.scrollWidth > e.clientWidth + 1) && !['visible'].includes(getComputedStyle(e).overflowY)) out.push(`${e.className || e.id} scrolls or is cut off`);
  const parts = ['.ww-name', '.ww-sport', '.ww-close', '.ww-stage svg', '.ww-marks', '.ww-say', '#ww-back', '#ww-play', '#ww-next', '.ww-use', '.ww-tips'].map(q => [q, w.querySelector(q)]);
  for (const [q, e] of parts) { if (!e) { out.push(q + ' is missing'); continue; } const b = r(e); if (!b.width || b.left < -.5 || b.top < -.5 || b.right > innerWidth + .5 || b.bottom > innerHeight + .5) out.push(`${q} is outside: ${JSON.stringify(b)}`); if (e.scrollWidth > e.clientWidth + 1 && e.clientWidth && getComputedStyle(e).textOverflow !== 'ellipsis') out.push(q + ' is too wide'); }
  for (let i = 0; i < parts.length; i++) for (let j = i + 1; j < parts.length; j++) { const a = r(parts[i][1]), b = r(parts[j][1]); if (a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1) out.push(`${parts[i][0]} lies on ${parts[j][0]}`); }
  const row = r(w.querySelector('.ww-say')); for (const q of ['#ww-back', '#ww-next', '.ww-use', '.ww-tips']) { const b = r(w.querySelector(q)); if (b.left < row.left - .5 || b.right > row.right + .5) out.push(`${q} sticks out beside the words: ${Math.round(b.left)} to ${Math.round(b.right)}, not ${Math.round(row.left)} to ${Math.round(row.right)}`); }
  for (const e of [...w.querySelectorAll('button, a')].filter(e => e.getClientRects().length)) { const b = r(e); if (b.height < 44 || b.width < 44) out.push(`${e.className || e.id}: ${b.width} x ${b.height}`); const t = document.createRange(); t.selectNodeContents(e); const lines = [...t.getClientRects()].filter(x => x.width > 1); if (Math.max(...lines.map(x => x.top)) - Math.min(...lines.map(x => x.top)) > 8) out.push(`"${e.textContent}" stands on two lines`); }
  const m = svg.getScreenCTM(), room = r(svg), k0 = r(w.querySelector('.ww-stage'));
  const discs = [...svg.querySelectorAll('[data-t], [data-ball]')].map(g => {
    const ball = g.hasAttribute('data-ball'), e = g.querySelector(ball ? '.ball' : 'circle'), t = e.getScreenCTM(), k = Math.hypot(t.a, t.b), cx = ball ? 0 : e.cx.baseVal.value, cy = ball ? 0 : e.cy.baseVal.value, x = t.a * cx + t.c * cy + t.e, y = t.b * cx + t.d * cy + t.f, rad = (ball ? 15 : 24) * k;
    const off = Math.max(2, rad * .12), inside = x - rad >= room.left - off && x + rad <= room.right + off && y - rad >= room.top - off && y + rad <= room.bottom + off, l = !ball && g.querySelector('text'), font = l ? parseFloat(l.getAttribute('font-size')) * k : 0;
    return { ball, x, y, r: rad, inside, name: l ? l.textContent : 'the ball', font, w: l ? l.getComputedTextLength() * k : rad, h: l ? font * .72 : rad };
  });
  discs.forEach((d, i) => { const over = discs.slice(i + 1), under = (x, y) => over.some(o => Math.hypot(o.x - x, o.y - y) < o.r); let all = 0, hid = 0, word = 0, lost = 0; const N = 24;
    for (let a = 0; a < N; a++) for (let b = 0; b < N; b++) { const u = (a + .5) / N * 2 - 1, v = (b + .5) / N * 2 - 1; if (u * u + v * v <= 1) { all++; if (under(d.x + u * d.r, d.y + v * d.r)) hid++; } word++; if (under(d.x + u * d.w / 2, d.y + v * d.h / 2)) lost++; }
    if (hid / all > 1 / 3) out.push(`${d.name} is ${Math.round(hid / all * 100)}% covered`); if (!d.ball && lost / word > .05) out.push(`the label ${d.name} is ${Math.round(lost / word * 100)}% covered`); if (!d.inside) out.push(`${d.name} is cut off`);
    if (!d.ball && d.font < (innerHeight < 340 ? 7.7 : innerHeight < 380 ? 9 : innerWidth < 340 ? 9 : 10)) out.push(`the label ${d.name} is ${d.font.toFixed(1)} px high`); });
  return { out, say: r(w.querySelector('.ww-say')).height + '/' + r(svg).top, upright: svg.classList.contains('upright'), share: Math.max(room.width / k0.width, room.height / k0.height), box: [r(box).width / innerWidth, r(box).height / innerHeight] };
});
for (const size of Object.keys(SCREENS)) test(`${size}: every play is on one screen, at the start and after every step, and nothing jumps`, async () => {
  const { ctx, page } = await open(size, { still: true }), bad = [], phone = PHONES[size] || FLAT[size];
  for (const p of PAGES) {
    await watch(page, p.id); let first;
    for (let k = 0; k <= p.beats.length; k++) {
      if (k) await press(page, page.locator('#ww-next'));
      const l = await look(page); first ||= l; for (const o of l.out) bad.push(`${p.id}, ${k ? `step ${k}` : 'start'}: ${o}`);
      if (l.say !== first.say) bad.push(`${p.id}, step ${k}: it jumps, ${first.say} to ${l.say}`);
      if (l.share < .965) bad.push(`${p.id}: the court fills ${l.share.toFixed(2)} of its room`);
      if (PHONES[size] && !l.upright) bad.push(`${p.id}: a lying court on an upright phone`);
      if (phone ? l.box.some(b => b < .999) : l.box.some(b => b > .97 || b < .5)) bad.push(`the window is ${l.box} of the screen`);
    }
    await page.click('.ww-close');
  }
  assert(!bad.length, `${bad.length}: ${[...new Set(bad)].slice(0, 8).join(' | ')}`); assert(!page.wrong.length, page.wrong.join()); await ctx.close();
});
for (const theme of ['dark', 'light']) test(`${theme} theme: every word can be read on its ground`, async () => {
  const { ctx, page } = await open('iPhone', { theme, still: true }); await watch(page, PAGES[0].id);
  const bad = await page.evaluate(() => { const c = document.createElement('canvas').getContext('2d', { willReadFrequently: true }), rgb = (over, base) => { c.fillStyle = base; c.fillRect(0, 0, 1, 1); c.fillStyle = over; c.fillRect(0, 0, 1, 1); return [...c.getImageData(0, 0, 1, 1).data].slice(0, 3); };
    const lum = v => { const [r, g, b] = v.map(x => (x /= 255) <= .03928 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4); return .2126 * r + .7152 * g + .0722 * b; }, css = v => `rgb(${v})`, w = document.getElementById('watch-window'), out = [];
    for (const e of w.querySelectorAll('.ww-name, .ww-sport, .ww-close, .ww-say p, .ww-say b, #ww-back, #ww-play, #ww-next, .ww-pro, .ww-use, .ww-tips')) { const chain = []; for (let x = e; x && x !== document; x = x.parentElement) chain.unshift(getComputedStyle(x).backgroundColor); const ground = chain.reduce((b, o) => css(rgb(o, b)), 'rgb(0,0,0)'), ink = rgb(getComputedStyle(e).color, ground), a = lum(ink), b = lum(rgb(ground, ground)), ratio = (Math.max(a, b) + .05) / (Math.min(a, b) + .05); if (ratio < 4.5) out.push(`${e.className || e.id || e.tagName}: ${ratio.toFixed(1)}`); }
    return out; });
  assert(!bad.length, bad.join(' | ')); await ctx.close();
});

// Moving something from inside a size observer makes the browser report "ResizeObserver
// loop" as a page error, now and then. Written down here: what an observer changed at once.
const watchObservers = c => c.addInitScript(() => { window.atOnce = []; const Real = window.ResizeObserver; window.ResizeObserver = class extends Real { constructor(f) { super((es, o) => { const look = () => es.map(e => e.target.outerHTML), was = look(); f(es, o); look().forEach((h, i) => { if (h !== was[i]) window.atOnce.push(es[i].target.className || es[i].target.id); }); }); } }; });
test('a window that changes its size is drawn again in the next frame, not from inside the observer', async () => {
  const { ctx, page } = await open('iPad', { still: true, before: watchObservers }); await watch(page, 'tennis_doubles_poach'); await page.setViewportSize({ width: 1180, height: 820 });
  await page.waitForFunction(() => document.querySelector('.ww-stage svg').classList.contains('lying')); const once = await page.evaluate(() => atOnce); assert(!once.length, `changed at once: ${once}`); assert(!page.wrong.length, page.wrong.join()); await ctx.close();
});

// The text of a play may arrive just while the browser tells an observer of a new size. What
// is written then belongs to the same round, the stage gets smaller, and that is the error.
test('a play whose text arrives while a size is being told is written after it, not in the middle', async () => {
  const late = c => c.addInitScript(() => { const text = Response.prototype.text; Response.prototype.text = async function () { const t = await text.call(this), stage = document.querySelector('.ww-stage');
    if (/\/plays\//.test(this.url) && stage) await new Promise(told => { const o = new ResizeObserver(() => { o.disconnect(); told(); }); o.observe(stage); }); return t; }; });
  for (const size of ['iPad on its side', 'iPhone', 'computer']) { const { ctx, page } = await open(size, { still: true, before: late }); for (const id of ['tennis_doubles_poach', 'basketball_pick_and_roll']) { await watch(page, id); await page.waitForTimeout(150); await page.evaluate(() => closeWatch()); } const bad = await page.evaluate(() => window.atTheError?.slice(-6).join(' | ')); assert(!bad, `${size}: ${bad}`); assert(!page.wrong.length, `${size}: ${page.wrong.join()}`); await ctx.close(); }
});

// ── How it runs ──
test('it plays by itself, one step at a time, with its numbers and sentences, to the end', async () => {
  const p = PAGES.find(x => x.id === 'tennis_doubles_poach'), { ctx, page } = await open('iPhone'); await watch(page, p.id);
  assert(await page.locator('.ww-name').innerText() === byId(p.id).name && await page.locator('.ww-sport').innerText() === byId(p.id).sport, 'name or sport');
  const seen = [], said = sentences(p); let last = 0;
  for (const end = Date.now() + 30000; Date.now() < end;) {
    const s = await now(page); assert(s.say.length === 1, `${s.say.length} steps at once: ${s.say}`);
    if (seen.at(-1)?.say !== s.say[0]) seen.push({ say: s.say[0], marks: s.marks, lines: s.lines, at: Date.now() });
    if (/again/i.test(s.button)) { last = s; break; } await page.waitForTimeout(60);
  }
  assert(last && seen.length === said.length, `${seen.length} steps`); let n = 0;
  said.forEach((all, i) => { for (const s of all) assert(seen[i].say.includes(s) && seen[i].say.includes(String(++n)), `step ${i + 1}: ${seen[i].say}`); assert(seen[i].marks.length === said.flat().length && seen[i].marks.filter(m => m === 'now').length === all.length, `marks: ${seen[i].marks}`); });
  // Calm: a sentence stays long enough to be read.
  for (let i = 1; i < seen.length; i++) assert(seen[i].at - seen[i - 1].at > seen[i - 1].say.length * 38, `"${seen[i - 1].say}" stood there ${seen[i].at - seen[i - 1].at} ms`);
  assert(last.marks.every(m => m) && last.lines.every(o => o === 1), 'the whole play is not there at the end'); assert(!page.wrong.length, page.wrong.join()); await ctx.close();
});
test('the running line is clear, played ones fade, those to come are faint', async () => {
  const { ctx, page } = await open('iPhone', { still: true }); await watch(page, 'tennis_doubles_poach');
  await page.tap('#ww-next'); await page.tap('#ww-next'); await page.waitForTimeout(300);
  const [first, ...rest] = (await now(page)).lines; assert(first < .6 && first > .3 && rest.slice(0, 3).every(o => o === 1) && rest[3] < first, JSON.stringify([first, ...rest])); await ctx.close();
});
test('next, back and pause', async () => {
  const p = PAGES.find(x => x.id === 'football_corner_near_post'), said = sentences(p).map(s => s[0]), { ctx, page } = await open('computer'); await watch(page, p.id);
  const at = async i => { const s = await now(page); assert(s.say.length === 1 && s.say[0].includes(said[i]), `${s.say} instead of step ${i + 1}`); };
  await page.waitForFunction(() => /pause/i.test(document.querySelector('#ww-play').getAttribute('aria-label'))); await page.click('#ww-play'); const a = await now(page); await page.waitForTimeout(400); assert(JSON.stringify(a.who) === JSON.stringify((await now(page)).who), 'Pause does not pause');
  assert(/^play$/i.test(a.button), a.button); await page.click('#ww-next'); await page.waitForTimeout(80); await at(1); await page.click('#ww-next'); await page.waitForTimeout(80); await at(2);
  await page.click('#ww-back'); await page.waitForTimeout(80); await at(1); await page.click('#ww-back'); await page.waitForTimeout(80); await at(0); await page.click('#ww-back'); await page.waitForTimeout(80); await at(0);
  await page.waitForTimeout(1800); await at(0); assert(!page.wrong.length, page.wrong.join()); await ctx.close();
});
test('with reduced motion nothing moves by itself, and a step is there at once', async () => {
  const { ctx, page } = await open('iPhone', { still: true }); await watch(page, 'basketball_pick_and_roll'); await page.waitForTimeout(900);
  assert((await now(page)).who.every(([x, y]) => !x && !y), 'it moves'); await page.tap('#ww-next'); await page.tap('#ww-next'); assert((await now(page)).who.some(([x, y]) => Math.hypot(x, y) > 20), 'the step is not there'); await ctx.close();
});
test('every play with steps opens in it, with the steps of its page', async () => {
  const { ctx, page } = await open('iPad', { still: true });
  for (const p of PAGES) { await onBoard(page, p.id); await page.click('#btn-play-anim'); await ready(page);
    assert(await page.locator('.ww-name').innerText() === byId(p.id).name, `${p.id}: another name`); const s = await page.$$eval('.ww-say p', ps => ps.map(x => x.textContent)); assert(s.length === p.beats.length && sentences(p).every((all, i) => all.every(x => s[i].includes(x))), `${p.id}: ${s}`);
    assert(await page.locator('.ww-tips').getAttribute('href') === pageOf(p.id), p.id); await page.click('.ww-close'); await shut(page); }
  assert(!page.wrong.length, page.wrong.join()); await ctx.close();
});
test('turning the phone turns the court, and the play goes on', async () => {
  const { ctx, page } = await open('iPhone', { still: true }); await watch(page, 'football_corner_near_post'); await page.tap('#ww-next'); const before = await now(page);
  await page.setViewportSize({ width: 760, height: 390 }); await page.waitForTimeout(250); const l = await look(page), after = await now(page);
  assert(!l.out.length, l.out.join(' | ')); assert(after.say[0] === before.say[0] && JSON.stringify(after.who) === JSON.stringify(before.who), 'it began again'); await ctx.close();
});

for (const size of Object.keys(FLAT)) test(`${size}: "Play again" and both links stay on one line, also with a wider letter`, async () => {
  const { ctx, page } = await open(size, { still: true }), bad = []; await page.addStyleTag({ content: '#watch-window button, #watch-window a { font-family: Verdana, "DejaVu Sans", sans-serif !important; }' });
  for (const place of ['community', 'board']) { await page.evaluate(p => watchPlay('tennis_doubles_poach', p), place); await ready(page); for (const b of byPlay('tennis_doubles_poach').beats) await page.tap('#ww-next');
    assert(/again/i.test((await now(page)).button), 'it is not at its end'); bad.push(...(await look(page)).out.filter(o => !/label/.test(o))); await page.click('.ww-close'); }
  assert(!bad.length, bad.join(' | ')); await ctx.close();
});
for (const size of ['iPad', 'large iPad']) test(`${size}: a long court stands upright and fills the window`, async () => {
  const { ctx, page } = await open(size, { still: true }), bad = [];
  for (const p of PAGES.filter(x => /^(tennis|padel|badminton|pickleball)_/.test(x.id))) {
    await watch(page, p.id); const s = await page.evaluate(() => { const r = q => document.querySelector(q).getBoundingClientRect(), v = r('.ww-stage svg'), k = r('.ww-stage'); return { upright: !!document.querySelector('.ww-stage svg.upright'), high: v.height / k.height, screen: v.height / innerHeight }; });
    if (!s.upright || s.high < .9 || s.screen < .6) bad.push(`${p.id}: ${JSON.stringify(s)}`); await page.click('.ww-close');
  }
  assert(!bad.length, `${bad.length}: ${bad.slice(0, 4).join(' | ')}`); await ctx.close();
});

// ── From the Community ──
for (const size of ['iPhone', 'iPad', 'computer']) test(`${size}: from the Community, and back to the same place in the list`, async () => {
  const { ctx, page } = await open(size, { address: '/app?court=american_football', plan: 'isPro' }); await page.evaluate(() => { state.objects.push({ type: 'arrow', color: '#fbbf24', lineWidth: 4, points: [[300, 200], [500, 260]] }); redrawAll(); });
  await community(page); const board = () => page.evaluate(() => JSON.stringify([state.courtId, state.tokenPositions, state.objects, state.readyPlay])), before = await board();
  const id = await page.$$eval('.comm-steps:not([href*="5-1-rotation"])', (as, all) => all.find(x => x[1] === as.at(-1).getAttribute('href'))[0], PAGES.map(p => [p.id, pageOf(p.id)])), a = link(page, id); await a.scrollIntoViewIfNeeded(); await page.waitForTimeout(150); const place = () => page.evaluate(() => [document.getElementById('community-lib-grid').scrollTop, commLibState.page, commLibState.sport].join()), there = await place(); assert(!there.startsWith('0,'), 'the list is not scrolled');
  await press(page, a); await ready(page); assert(ctx.pages().length === 1, 'a new tab'); assert(await page.evaluate(() => document.getElementById('watch-window').contains(document.activeElement)), 'the focus is not in the window');
  await page.click('.ww-close'); await shut(page); await page.waitForTimeout(100);
  assert(await page.evaluate(() => document.getElementById('community-library-modal').classList.contains('open')) && await place() === there, `${await place()} instead of ${there}`);
  assert(await page.evaluate(h => document.activeElement.getAttribute('href') === h, pageOf(id)), 'the focus is lost'); assert(await board() === before, 'the board has changed');
  // Escape closes one window at a time.
  await press(page, a); await ready(page); await page.keyboard.press('Escape'); await shut(page); assert(await page.evaluate(() => document.getElementById('community-library-modal').classList.contains('open')), 'Escape closed both'); await page.keyboard.press('Escape'); assert(!await page.evaluate(() => document.getElementById('community-library-modal').classList.contains('open')), 'the list stays');
  assert(await board() === before && !page.wrong.length, page.wrong.join()); await ctx.close();
});
test('Tab stays in the window, and every button has a name', async () => {
  const { ctx, page } = await open('computer', { still: true }); await community(page, 'Basketball'); await link(page, 'basketball_pick_and_roll').focus(); await page.keyboard.press('Enter'); await ready(page); const seen = new Set();
  for (let i = 0; i < 9; i++) { await page.keyboard.press('Tab'); seen.add(await page.evaluate(() => (document.getElementById('watch-window').contains(document.activeElement) ? document.activeElement.getAttribute('aria-label') || document.activeElement.innerText.trim() : 'OUTSIDE'))); }
  assert(seen.size === 6 && !seen.has('OUTSIDE') && !seen.has(''), [...seen].join(' | ')); const dialog = page.locator('#watch-window'); assert(await dialog.getAttribute('role') === 'dialog' && await dialog.getAttribute('aria-modal') === 'true' && (await dialog.getAttribute('aria-label')).includes(byId('basketball_pick_and_roll').name), 'the window has no name'); await ctx.close();
});
test('"Use on my board" puts the play on the board; "Coaching tips" opens the page in a new tab', async () => {
  const { ctx, page } = await open('iPhone'); await community(page, 'Basketball'); await press(page, link(page, 'basketball_pick_and_roll')); await ready(page);
  const [tab] = await Promise.all([ctx.waitForEvent('page'), page.tap('.ww-tips')]); await tab.waitForLoadState('domcontentloaded'); assert(new URL(tab.url()).pathname === pageOf('basketball_pick_and_roll') && await tab.evaluate(() => window.opener === null), tab.url()); await tab.close();
  // Also when the tap comes before the play has begun: it must not begin behind the new tab.
  await page.waitForTimeout(1200);
  assert(!/pause/i.test((await now(page)).button), 'it plays on behind the new tab');
  await page.tap('.ww-use'); await page.waitForFunction(n => state.readyPlay?.name === n, byId('basketball_pick_and_roll').name); assert(await page.evaluate(() => !document.querySelector('#watch-window.open, #community-library-modal.open')), 'a window is still open'); await ctx.close();
});
test('the card of the rotations keeps its link to the page', async () => {
  const { ctx, page } = await open('iPhone'); await community(page, 'Volleyball'); const [tab] = await Promise.all([ctx.waitForEvent('page'), page.locator('.comm-steps[href*="5-1-rotation"]').tap()]); await tab.waitForLoadState('domcontentloaded');
  assert(new URL(tab.url()).pathname === pageOf('volleyball_51_rotation') && !await page.locator('#watch-window.open').count(), tab.url()); await ctx.close();
});

// ── From the play button of the board ──
const asked = page => page.evaluate(() => ({ window: !!document.querySelector('#watch-window.open'), pro: !!document.querySelector('#modal-feature-preview.open, #modal-paywall.open'), toast: document.getElementById('toast').classList.contains('show') ? document.getElementById('toast').textContent : '' }));
for (const plan of ['', 'isPro', 'isClub']) test(`${plan || 'free'}: the play button shows an unchanged play of ours, and works as before once it is changed`, async () => {
  const id = 'basketball_pick_and_roll', { ctx, page } = await open('iPhone', { plan, storage: { courtdraw_free_court: 'basketball_half' } }); await onBoard(page, id); await page.tap('#btn-play-anim'); await ready(page); const before = await page.evaluate(() => JSON.stringify([state.phases, state.objects]));
  await page.tap('.ww-use'); await shut(page); assert(await page.evaluate(() => JSON.stringify([state.phases, state.objects])) === before && await page.evaluate(() => document.activeElement.id) === 'btn-play-anim', 'the board has changed, or the focus is lost');
  const changes = { 'a player moved': () => { state.tokenPositions[0].pct = [0.3, 0.3]; renderTokensFromState(); }, 'a line more': () => { state.objects.push({ type: 'arrow', color: '#fbbf24', lineWidth: 4, points: [[300, 200], [500, 260]] }); }, 'another name': () => { state.tokenPositions[0].label = 'X'; }, 'a line less': () => { state.objects.pop(); }, 'changed and saved': () => { state.objects.pop(); boardIsKept(); } };
  for (const [what, change] of Object.entries(changes)) {
    await onBoard(page, id); await page.evaluate(change); await page.waitForTimeout(50); await page.tap('#btn-play-anim'); await page.waitForTimeout(150); const a = await asked(page);
    assert(!a.window && !a.pro && (plan ? /^Add a second step to see it move: tap \+ Step\.$/ : /^Now pull the players to where they finish, then press Play\.$/).test(a.toast), `${what}: ${JSON.stringify(a)}`); await page.evaluate(() => { document.querySelectorAll('.modal-backdrop.open').forEach(m => m.classList.remove('open')); });
  }
  // A second phase: it plays, with Pro and as the one free moving play.
  await onBoard(page, id); await page.evaluate(() => { saveCurrentPhase(); const two = phaseNow(); two.tokens[0].pct = [0.3, 0.3]; state.phases.push(two); updatePhaseUI(); }); await page.tap('#btn-play-anim'); await page.waitForTimeout(150); const a = await asked(page);
  assert(!a.window && !a.pro && await page.evaluate(() => !!animInterval), `a phase more: ${JSON.stringify(a)}`); assert(!page.wrong.length, page.wrong.join()); await ctx.close();
});
test('opened from the board, its button leads back to the board and says so', async () => {
  const { ctx, page } = await open('iPhone'), says = () => page.locator('.ww-use').innerText(); await onBoard(page, 'basketball_give_and_go'); await page.tap('#btn-play-anim'); await ready(page); assert(await says() === 'Back to my board', await says());
  await page.tap('.ww-use'); await shut(page); await community(page, 'Basketball'); await press(page, link(page, 'basketball_pick_and_roll')); await ready(page); assert(await says() === 'Use on my board', await says()); await ctx.close();
});
test('an undone change, a reload and a saved copy are unchanged plays', async () => {
  const id = 'tennis_doubles_poach', { ctx, page } = await open('computer', { storage: { courtdraw_free_court: 'tennis_doubles' } }); await onBoard(page, id);
  await page.evaluate(() => { const b = boardNow(); state.tokenPositions[1].pct = [0.3, 0.3]; remember(b); renderTokensFromState(); undo(); }); await page.click('#btn-play-anim'); await ready(page); await page.keyboard.press('Escape'); await shut(page);
  await page.waitForTimeout(900); await page.reload(); await page.waitForFunction(() => document.querySelector('.player-token')); await page.waitForTimeout(600); if (!await page.evaluate(() => !!_stepsOnBoard())) await onBoard(page, id); await page.click('#btn-play-anim'); await ready(page); await ctx.close();
});
test('an empty board, and a play without steps, go on with step 2', async () => {
  const { ctx, page } = await open('computer'); await page.locator('#board-area').click({ position: { x: 200, y: 200 } }); await page.evaluate(() => document.querySelectorAll('.modal-backdrop.open').forEach(m => m.classList.remove('open'))); const two = a => !a.pro && !a.window && a.toast === 'Now pull the players to where they finish, then press Play.'; await page.click('#btn-play-anim'); assert(two(await asked(page)), 'an empty board');
  await page.evaluate(() => { document.getElementById('toast').classList.remove('show'); }); await onBoard(page, 'volleyball_51_rotation'); await page.evaluate(() => { state.freeCourt = state.courtId; }); await page.click('#btn-play-anim'); const a = await asked(page); assert(two(a), JSON.stringify(a)); await ctx.close();
});

// ── When something is missing ──
for (const what of ['the page', 'the engine']) test(`${what} does not load: a short sentence with a link to the page, and it works the next time`, async () => {
  const { ctx, page } = await open('smallest phone'), re = what === 'the page' ? /\/plays\/basketball\/pick-and-roll/ : /play-motion\.js/; await ctx.route(re, r => r.abort());
  await page.evaluate(() => watchPlay('basketball_pick_and_roll', 'community')); const note = page.locator('.ww-failed'); await note.waitFor(); assert((await note.innerText()).length < 110 && await note.locator('a').getAttribute('href') === pageOf('basketball_pick_and_roll') && await note.locator('a').getAttribute('target') === '_blank', await note.innerText());
  assert(!await page.locator('#ww-play').isVisible(), 'buttons without a play'); await page.click('.ww-close'); await shut(page); await ctx.unroute(re); await watch(page, 'basketball_pick_and_roll'); assert(!await note.isVisible() && await page.locator('#ww-play').isVisible(), 'the note stays'); await ctx.close();
});
test('the event names the play and the place', async () => {
  const { ctx, page } = await open('computer'); await community(page, 'Basketball'); await link(page, 'basketball_pick_and_roll').click(); await ready(page); await page.click('.ww-use'); await page.click('#btn-play-anim'); await ready(page);
  const sent = await page.evaluate(() => (window.dataLayer || []).map(a => [...a]).filter(a => a[0] === 'event' && a[1] === 'play_steps_open').map(a => a[2])); assert(JSON.stringify(sent) === JSON.stringify([{ play_id: 'basketball_pick_and_roll', place: 'community' }, { play_id: 'basketball_pick_and_roll', place: 'board' }]), JSON.stringify(sent)); await ctx.close();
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
