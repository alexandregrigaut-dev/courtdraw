// What a new coach reads in the first ten seconds, in the row under the court: how
// to begin, that the court is theirs with Share and Save beside it, and which court
// is free for them. And the button that lets a play of ours move, and the one
// reminder to save.
//
// The real page in Chromium and WebKit, Firebase replaced by a stub.
//
// Run: node tests/first-ten-seconds.mjs [part of a test name]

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

let browser;
const SIZES = { 'narrowest phone': { width: 320, height: 640 }, phone: { width: 390, height: 760 }, 'small phone': { width: 360, height: 640 }, 'phone sideways': { width: 760, height: 390 }, 'small phone sideways': { width: 640, height: 360 }, tablet: { width: 768, height: 1024 }, computer: { width: 1280, height: 760 } };
const STORED = { courtdraw_privacy_choice: JSON.stringify({ v: 1, choice: 'no', at: new Date().toISOString() }), cd_welcomed: '1' };
const PEN = { type: 'arrow', color: '#ef4444', lineWidth: 3, x1: 100, y1: 100, x2: 400, y2: 100 };
async function open(size, { plan = 'free', court = 'football_full', phases = 0, storage = {}, ...how } = {}) {
  const phone = size !== 'computer', ctx = await browser.newContext({ viewport: SIZES[size], screen: SIZES[size], hasTouch: phone, isMobile: phone, serviceWorkers: 'block', ...how });
  await ctx.addInitScript(s => { for (const [k, v] of Object.entries(s)) if (localStorage.getItem(k) === null) localStorage.setItem(k, v); }, { ...STORED, ...storage });
  await ctx.route(u => u.origin !== BASE, r => r.abort());
  await ctx.route('https://www.gstatic.com/firebasejs/**', r => r.fulfill({ contentType: 'text/javascript', body: FIREBASE, headers: { 'access-control-allow-origin': '*' } }));
  await ctx.route(/\/(api|\.netlify\/functions)\//, r => r.fulfill({ contentType: 'application/json', body: '{"plays":[],"total":0}' }));
  const page = await ctx.newPage(); page.setDefaultTimeout(8000);
  page.wrong = []; page.on('pageerror', e => page.wrong.push(e.message));
  await page.goto(`${BASE}/app?court=${court}`);
  await page.waitForFunction(() => document.querySelector('.player-token') && window.__signInWithGoogleInline);
  await page.waitForTimeout(400);
  await page.evaluate(p => { window.said = []; const t = showToast; showToast = (m, ...x) => { said.push(m); t(m, ...x); }; __updatePro(p !== 'free', p === 'club', p === 'club' ? 'c1' : null, p === 'club' ? 'TC Example' : '', p === 'club', ''); }, plan);
  // Player A goes from the left to the right, one step for every phase; every phase has a line of its own.
  if (phases) await page.evaluate(([n, pen]) => {
    const phase = i => ({ objects: [{ ...pen, y1: 100 + i * 40, y2: 100 + i * 40 }], tokens: [
      { team: 'blue', label: 'A', pct: [.2 + .6 * i / (n - 1), .5] }, { team: 'red', label: 'X', pct: [.5, .2] }, { team: 'ball', label: '', pct: [.2 + .6 * i / (n - 1), .6] }] });
    state.phases = Array.from({ length: n }, (_, i) => phase(i)); state.currentPhase = 0;
    state.objects = structuredClone(state.phases[0].objects); state.tokenPositions = structuredClone(state.phases[0].tokens);
    redrawAll(); renderTokensFromState(); updatePhaseUI();
  }, [phases, PEN]);
  return { ctx, page };
}


// Draws from one place of the court to another with the tool in use.
const draw = (page, [x1, y1] = [300, 250], [x2, y2] = [560, 330]) => page.evaluate(([a, b]) => {
  const at = ([nx, ny]) => { const p = n2c(nx, ny), r = canvas.getBoundingClientRect(); return state.portraitRotated ? { clientX: r.right - ny / 600 * r.width, clientY: r.top + nx / 1000 * r.height } : { clientX: r.left + p.x, clientY: r.top + p.y }; };
  canvas.setPointerCapture = () => {};   // there is no finger with this number
  const fire = (type, p) => canvas.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, pointerId: 7, pointerType: 'mouse', isPrimary: true, button: 0, buttons: 1, ...at(p) }));
  fire('pointerdown', a); for (let i = 1; i <= 6; i++) fire('pointermove', [a[0] + (b[0] - a[0]) * i / 6, a[1] + (b[1] - a[1]) * i / 6]); fire('pointerup', b); return state.objects.at(-1);
}, [[x1, y1], [x2, y2]]);

const HAND = ['narrowest phone', 'small phone', 'phone', 'phone sideways', 'tablet'];
const settle = page => page.waitForTimeout(350);
// The row as a coach sees it: its words, its buttons, and what of it is wrong.
const row = page => page.evaluate(() => {
  const e = document.getElementById('board-strip'); if (!e || !e.checkVisibility({ visibilityProperty: true, opacityProperty: true })) return null;
  const b = q => (typeof q === 'string' ? document.querySelector(q) : q)?.getBoundingClientRect(), r = b(e), over = q => q && q.width && q.left < r.right - 1 && q.right > r.left + 1 && q.top < r.bottom - 1 && q.bottom > r.top + 1, bad = [];
  for (const s of ['#app-header', '#toolbar', '#toolbar-pin-btn']) if (document.querySelector(s).checkVisibility({ visibilityProperty: true }) && over(b(s))) bad.push('over ' + s);
  // The lines of the court; the dark ground round them goes on under the bars.
  const [x1, y1, x2, y2] = courtBox(), c = canvas.getBoundingClientRect(), up = state.portraitRotated, end = up ? c.top + x2 / 1000 * c.height : c.top + y2 / 600 * c.height; if (end > r.top + 1) bad.push(`over the court: ${end} of ${r.top}`);
  if (r.left < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1) bad.push('outside');
  const words = e.querySelector('.bs-words'), w = b(words); if (words.scrollHeight > r.height + 1 || w.right > r.right + 1 || words.scrollWidth > words.clientWidth + 1) bad.push(`the words do not fit: ${words.scrollHeight} of ${r.height}`);
  const buttons = [...e.querySelectorAll('button')]; for (const x of buttons) { const q = b(x), at = document.elementFromPoint(q.x + q.width / 2, q.y + q.height / 2); if (!x.contains(at)) bad.push(`${x.textContent} is covered`); if (q.right > r.right + 1) bad.push(`${x.textContent} sticks out`); }
  return { words: words.textContent.replace(/\s+/g, ' ').trim(), buttons: buttons.map(x => x.textContent.trim()), bad: bad.join(), size: [Math.round(r.width), Math.round(r.height)] };
});
const rowSays = async (page, re, why) => { await page.waitForFunction(s => { const e = document.getElementById('board-strip'); return e && !e.hidden && new RegExp(s).test([...e.children].map(c => c.textContent).join(' ')); }, re.source, { timeout: 4000 }).catch(() => {}); const r = await row(page); assert(r && re.test(r.words), `${why}: ${JSON.stringify(r)}`); assert(!r.bad, `${why}: ${r.bad}`); return r; };
const pull = page => page.evaluate(() => { const before = boardNow(), t = state.tokenPositions.find(t => t.team !== 'ball'); t.pct = [t.pct[0] + .03, t.pct[1]]; renderTokensFromState(); remember(before); });
const court = page => page.evaluate(() => { const r = document.getElementById('court-svg').getBoundingClientRect(); return [r.x, r.y, r.width, r.height].map(Math.round).join(); });
const library = (page, id) => page.evaluate(id => loadCommunityPlay(_libraryPlays().find(t => t.id === id)), id);
const cue = page => page.evaluate(() => { const e = document.getElementById('watch-cue'); if (!e || !e.checkVisibility({ visibilityProperty: true })) return null; const r = e.getBoundingClientRect(); return { words: e.innerText.replace(/\s+/g, ' ').trim(), box: [r.left, r.top, r.right, r.bottom] }; });
const cueComes = async page => { await page.waitForFunction(() => { const e = document.getElementById('watch-cue'); return e && !e.hidden; }, null, { timeout: 4000 }).catch(() => {}); return cue(page); };
const sent = page => page.evaluate(() => { window.events = []; const g = gtag; window.gtag = gtag = (...a) => { events.push(a); g(...a); }; });
const events = (page, name) => page.evaluate(n => events.filter(e => e[1] === n).map(e => e[2]), name);
const leaveAndComeBack = page => page.evaluate(() => { for (const s of ['hidden', 'visible']) { Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => s }); Object.defineProperty(document, 'hidden', { configurable: true, get: () => s === 'hidden' }); document.dispatchEvent(new Event('visibilitychange')); } });
const fine = page => { const w = page.wrong; assert(!w.length, w.join(' | ')); };

test('the first board says what to do in the row under the court, on every phone and tablet, also on a crowded court', async () => {
  for (const size of HAND) for (const c of ['basketball_full', 'futsal', 'rugby_union', 'football_full']) {
    const { ctx, page } = await open(size, { court: c }); await rowSays(page, ['narrowest phone', 'small phone'].includes(size) ? /^Pull a player( to move it\. Start beside one to draw|\. Draw beside one)\.$/ : /^Pull a player to move it\. Start beside one to draw\.$/, `${size}, ${c}`);
    if (c === 'futsal') { await page.evaluate(() => document.getElementById('board-area').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))); await settle(page); assert(!await row(page), `${size}: still there after the first touch`); await page.reload(); await page.waitForFunction(() => document.querySelector('.player-token')); await page.waitForTimeout(600); assert(!await row(page), 'again on the second visit'); }
    fine(page); await ctx.close();
  }
});

test('what it says is true: a pull moves the player, a line that starts beside him draws', async () => {
  const { ctx, page } = await open('phone', { court: 'basketball_full' }), p = await page.locator('.player-token').first().boundingBox(), at = () => page.evaluate(() => JSON.stringify(state.tokenPositions[0].pct) + state.objects.length), before = await at();
  const go = async (x, y, dx, dy) => { await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + dx / 2, y + dy / 2, { steps: 4 }); await page.mouse.move(x + dx, y + dy, { steps: 4 }); await page.mouse.up(); };
  await go(p.x + p.width / 2, p.y + p.height / 2, 30, 24); const moved = await at(); assert(moved !== before && moved.endsWith('0'), `${before} -> ${moved}`);
  const q = await page.locator('.player-token').first().boundingBox(); await go(q.x + q.width + 14, q.y + q.height / 2, 30, 40); assert((await at()).endsWith('1'), await at()); fine(page); await ctx.close();
});

test('after the first arrow "+ Step", Share and Save stand beside the message; nothing is covered and the court does not move', async () => {
  for (const size of [...HAND, 'computer']) for (const c of ['basketball_full', 'handball']) {
    const { ctx, page } = await open(size, { court: c }), was = await court(page); await draw(page); const r = await rowSays(page, /free\./, `${size}, ${c}`);
    assert(r.buttons.join() === '+ Step,Share,Save', r.buttons.join()); assert(await court(page) === was, `${size}: the court moved`); assert(!await page.evaluate(() => document.getElementById('toast').classList.contains('show')), 'also at the top');
    await draw(page, [320, 300], [520, 380]); assert(await row(page), `${size}: the second arrow closes it`); fine(page); await ctx.close();
  }
});

test('it goes away by itself after about eight seconds, and comes only once', async () => {
  const { ctx, page } = await open('phone', { court: 'handball' }); await page.clock.install(); await draw(page); await page.clock.runFor(1500); assert((await row(page))?.buttons.length === 3, 'it did not come'); await page.clock.runFor(6000); assert(await row(page), 'gone too early'); await page.clock.runFor(2500); assert(!await row(page), 'it stays');
  await draw(page, [320, 300], [520, 380]); await page.clock.runFor(3000); assert(!await row(page), 'a second time'); await ctx.close();
});

test('Share and Save do what they say', async () => {
  let o = await open('phone', { court: 'handball' }); await sent(o.page); await draw(o.page); await rowSays(o.page, /free/, 'share'); await o.page.evaluate(() => { window.asked = 0; shareBoard = () => { asked++; }; }); await o.page.locator('#board-strip button', { hasText: 'Share' }).click(); assert(await o.page.evaluate(() => asked) === 1 && !await row(o.page), 'Share'); await o.ctx.close();
  o = await open('narrowest phone', { court: 'handball' }); await sent(o.page); await draw(o.page); await rowSays(o.page, /free/, 'save'); await o.page.locator('#board-strip button', { hasText: 'Save' }).click(); await o.page.locator('#modal-save-quick').waitFor(); assert(!await row(o.page), 'Save'); assert((await events(o.page, 'save_dialog_opened'))[0]?.source === 'message', JSON.stringify(await events(o.page, 'save_dialog_opened'))); await o.ctx.close();
});

// ── Once more, when the hand has rested ──
const three = async page => { for (const y of [200, 300, 400]) { await draw(page, [300, y], [560, y + 60]); await page.clock.runFor(1500); } };
const gone = page => page.clock.runFor(7500);   // the first time is over, ten seconds of rest are not
const AGAIN = /^(Half and full court are |This court is )?[Yy]ours, free\./;
test('after the third arrow the line with Share and Save comes once more when the hand has rested for ten seconds', async () => {
  for (const size of [...HAND, 'computer']) for (const c of ['basketball_half', 'tennis_singles']) {
    const { ctx, page } = await open(size, { court: c }); await page.clock.install(); await sent(page); const box = await court(page); await three(page); await gone(page); assert(!await row(page), `${size}: the first one stays`);
    await draw(page, [320, 320], [500, 420]); await page.clock.runFor(8500); assert(!await row(page), `${size}: too early`); await page.clock.runFor(3000); const r = await row(page); assert(r && AGAIN.test(r.words) && r.buttons.join() === '+ Step,Share,Save' && !r.bad, `${size}, ${c}: ${JSON.stringify(r)}`); assert(await court(page) === box, `${size}: the court moved`);
    await page.clock.runFor(8500); assert(!await row(page), `${size}: it stays`); await draw(page, [320, 260], [500, 300]); await page.clock.runFor(30000); assert(!await row(page), `${size}: a third time`);
    const e = await events(page, 'share_line_again'); assert(e.length === 1 && e[0].objects_count === 4, JSON.stringify(e)); fine(page); await ctx.close();
  }
});
test('not for two arrows, not while they draw or hold the board, and not over a window', async () => {
  const { ctx, page } = await open('phone', { court: 'handball' }); await page.clock.install(); await draw(page); await draw(page, [300, 350], [560, 400]); await gone(page); await page.clock.runFor(30000); assert(!await row(page), 'for two');
  await draw(page, [320, 300], [520, 380]); for (let i = 0; i < 5; i++) { await page.clock.runFor(7000); await draw(page, [300, 200 + i * 40], [500, 240 + i * 40]); assert(!await row(page), 'while they draw'); }
  const finger = type => page.evaluate(t => canvas.dispatchEvent(new PointerEvent(t, { bubbles: true, pointerId: 9, pointerType: 'touch', isPrimary: false })), type);
  await page.clock.runFor(5000); await finger('pointerdown'); await page.clock.runFor(25000); assert(!await row(page), 'a finger is down'); await finger('pointerup'); await page.clock.runFor(5000);
  await page.evaluate(() => openModal('modal-court-picker')); await page.clock.runFor(25000); assert(!await row(page), 'over a window'); await page.evaluate(() => closeModal('modal-court-picker')); await page.clock.runFor(11000); assert(AGAIN.test((await row(page))?.words), 'not after the window'); fine(page); await ctx.close();
});
test('not for who has sent or saved the play or was just reminded, and not on a play of ours', async () => {
  for (const [what, act] of [['saved', () => { openSaveDialog(); quickSaveTactic(); }], ['sent', () => { Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async () => {} } }); shareLink(); }], ['cleared', () => clearBoard()], ['Pro', () => { state.isPro = true; }]]) {
    const { ctx, page } = await open('phone', { court: 'basketball_half' }); await page.clock.install(); await three(page); await gone(page); await page.evaluate(act); await page.clock.runFor(40000); assert(!AGAIN.test((await row(page))?.words || ''), what); await ctx.close();
  }
  const r = await open('phone', { court: 'basketball_half' }); await r.page.clock.install(); await sent(r.page); await three(r.page); await gone(r.page); await leaveAndComeBack(r.page); assert(/^Keep this play/.test((await row(r.page))?.words), 'no reminder'); await r.page.clock.runFor(40000); assert(!(await events(r.page, 'share_line_again')).length, 'after the reminder'); await r.ctx.close();
  const q = await open('phone', { court: 'basketball_half' }); await q.page.clock.install(); for (const y of [200, 300, 400]) await draw(q.page, [300, y], [560, y + 60]); await q.page.clock.runFor(1500); assert(AGAIN.test((await row(q.page))?.words), 'the first time'); await q.page.clock.runFor(40000); assert(!await row(q.page), 'the hand rested while it was there'); await q.ctx.close();
  const { ctx, page } = await open('phone', { court: 'basketball_half' }); await page.clock.install(); await draw(page); await gone(page); await library(page, 'basketball_give_and_go'); await page.clock.runFor(40000); assert(!AGAIN.test((await row(page))?.words || ''), 'a play of ours'); await ctx.close();
});

test('who has just saved or sent the play is not asked to do it', async () => {
  const { ctx, page } = await open('phone', { court: 'padel' }); await page.clock.install(); await page.evaluate(() => { openSaveDialog(); quickSaveTactic(); }); assert(!await row(page), 'the first words are still there'); for (let i = 0; i < 19 && !await row(page); i++) await page.clock.runFor(1000); await rowSays(page, /^This court is yours, free\.$/, 'after a save'); assert(!(await row(page)).buttons.length, 'asked all the same'); await ctx.close();
});

test('a play in steps keeps its row: the message is at the top then, as before', async () => {
  const { ctx, page } = await open('phone', { court: 'handball', phases: 3 }); await page.evaluate(() => { state.isPro = false; claimFreeCourt(); }); await page.waitForTimeout(1300); assert(!await row(page), 'over the steps'); assert(await page.evaluate(() => said.some(s => /^This court is yours, free\. Tap Share/.test(s))), 'nothing is said'); await ctx.close();
});

test('with the bars closed the message does not lie over the court', async () => {
  const { ctx, page } = await open('phone', { court: 'handball' }); await page.evaluate(() => toggleToolbarPin()); await settle(page); await draw(page); await page.waitForTimeout(1300); assert(!await row(page) || await page.evaluate(() => document.getElementById('board-strip').getBoundingClientRect().top >= innerHeight), 'it floats over the court'); await ctx.close();
});

test('on a court that is not theirs they read it before the first touch, and unlock it there', async () => {
  for (const size of [...HAND, 'computer']) {
    const { ctx, page } = await open(size, { court: 'futsal', storage: { courtdraw_free_court: 'basketball_half' } }); const r = await rowSays(page, /^Your free court is Basketball\. Look around, or unlock Futsal\.$/, size); assert(r.buttons.join() === 'unlock Futsal', r.buttons.join());
    await page.locator('#board-strip button').click(); await page.locator('#modal-paywall.open').waitFor(); assert(/Draw on the Futsal Court/.test(await page.locator('#paywall-hero-title').innerText()), 'another window'); fine(page); await ctx.close();
  }
  const { ctx, page } = await open('narrowest phone', { court: 'american_football', storage: { courtdraw_free_court: 'beach_volleyball' } }); await rowSays(page, /Beach Volleyball/, 'long names'); await ctx.close();
});

test('a play of ours on a court that is not theirs keeps its Play button', async () => {
  for (const size of ['phone', 'computer']) { const { ctx, page } = await open(size, { court: 'futsal', storage: { courtdraw_free_court: 'basketball_half' } }); await rowSays(page, /^Your free court is/, 'before'); await library(page, 'futsal_pivot_lay_off'); await page.waitForTimeout(900);
    assert(!await row(page), `${size}: ${JSON.stringify(await row(page))}`); await page.locator('#btn-play-anim').click({ timeout: 3000 }); await page.locator('#watch-window.open').waitFor({ timeout: 5000 }); fine(page); await ctx.close(); }
});

test('that line goes with the first touch, comes again on the next foreign court, and never on their own', async () => {
  const { ctx, page } = await open('phone', { court: 'futsal', storage: { courtdraw_free_court: 'basketball_half' } }); await rowSays(page, /unlock Futsal/, 'futsal'); await page.evaluate(() => document.getElementById('board-area').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))); await settle(page); assert(!await row(page), 'after a touch'); await page.evaluate(() => renderTokensFromState()); await settle(page); assert(!await row(page), 'back on the same court');
  await page.evaluate(() => switchCourt('padel')); await rowSays(page, /unlock Padel/, 'padel'); await page.evaluate(() => switchCourt('basketball_full')); await page.waitForTimeout(700); assert(!await row(page), 'on their own court'); fine(page); await ctx.close();
  for (const plan of ['pro', 'club']) { const o = await open('phone', { court: 'futsal', plan, storage: { courtdraw_free_court: 'basketball_half' } }); await o.page.waitForTimeout(500); assert(!await row(o.page), plan); await o.ctx.close(); }
  const w = await open('phone', { court: 'futsal', storage: { courtdraw_free_court: 'basketball_half' } }); await w.page.evaluate(() => switchCourt('whiteboard')); await w.page.waitForTimeout(700); assert(!await row(w.page), 'the Whiteboard'); await w.ctx.close();
});

test('a play of ours has one button on the court that lets it move; it covers no player, no line and no bar', async () => {
  await Promise.all(['narrowest phone', 'small phone', 'phone', 'tablet', 'phone sideways', 'computer'].map(async size => {
    const { ctx, page } = await open(size, { court: 'basketball_half' }), all = await page.evaluate(() => _libraryPlays().filter(t => stepsOf(t.id)?.inApp).map(t => t.id)), without = [];
    for (const id of all) {
      await library(page, id); await page.waitForTimeout(420); await page.waitForFunction(() => { const e = document.getElementById('board-strip'); return !document.getElementById('watch-cue').hidden || (e?.checkVisibility({ visibilityProperty: true }) && /Watch it move/.test(e.textContent)); }, null, { timeout: 4000 }).catch(() => {}); const c = await cue(page); if (!c) { without.push(id); const r = await row(page); assert(r && !r.bad && r.buttons.join().startsWith('▶ Watch it move'), `${size}, ${id}: no button at all: ${JSON.stringify(r)}`); continue; }
      const bad = await page.evaluate(([l, t, r, b]) => { const hit = q => q.width && q.left < r && q.right > l && q.top < b && q.bottom > t, out = [...document.querySelectorAll('.player-token')].filter(e => hit(e.getBoundingClientRect())).map(e => e.textContent || 'ball');
        for (const s of ['app-header', 'phase-bar', 'toolbar']) { const e = document.getElementById(s); if (e.checkVisibility({ visibilityProperty: true }) && hit(e.getBoundingClientRect())) out.push(s); }
        const k = canvas.getBoundingClientRect(), up = state.portraitRotated, d = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data; let ink = 0; for (let y = 0; y < canvas.height; y += 2) for (let x = 0; x < canvas.width; x += 2) if (d[(y * canvas.width + x) * 4 + 3] > 60) { const u = x / canvas.width, v = y / canvas.height, px = up ? k.right - v * k.width : k.left + u * k.width, py = up ? k.top + u * k.height : k.top + v * k.height; if (px > l && px < r && py > t && py < b) ink++; } if (ink) out.push(`${ink} points of a line`);
        if (l < 0 || r > innerWidth || b - t < 43) out.push('its place or size'); return out.join(); }, c.box); assert(!bad, `${size}, ${id}: over ${bad}`);
    }
    assert(without.length <= all.length * .15, `${size}: no place for ${without.length} of ${all.length}: ${without.join()}`); console.log(`      ${size}: ${all.length - without.length} of ${all.length} plays have it on the court${without.length ? ', in the row under it: ' + without.join() : ''}`); fine(page); await ctx.close();
  }));
});

test('a free play opens the window at once; a Pro play has the mark and opens the Pro window with its name', async () => {
  const { ctx, page } = await open('phone', { court: 'basketball_half' }); await library(page, 'basketball_pick_and_roll'); let c = await cueComes(page); assert(c?.words === '▶ Watch it move', JSON.stringify(c)); await page.locator('#watch-cue').click(); await page.locator('#watch-window.open').waitFor(); await page.evaluate(() => closeWatch());
  await library(page, 'basketball_horns'); await page.waitForFunction(() => /Pro/.test(document.getElementById('watch-cue').innerText)); await page.locator('#watch-cue').click(); await page.locator('#modal-paywall.open').waitFor(); assert(/Watch “.+” Move/.test(await page.locator('#paywall-hero-title').innerText()), 'another window'); fine(page); await ctx.close();
  const p = await open('phone', { court: 'basketball_half', plan: 'pro' }); await library(p.page, 'basketball_horns'); c = await cueComes(p.page); assert(c?.words === '▶ Watch it move', `Pro: ${JSON.stringify(c)}`); await p.ctx.close();
});

test('a play opened by its link has the same button on a computer: the same words, the same window', async () => {
  for (const [width, height] of [[1440, 900], [1366, 640], [1024, 700]]) { const size = `${width}x${height}`;
    const { ctx, page } = await open('computer', { court: 'basketball_half', viewport: { width, height }, screen: { width, height } }); await page.goto(`${BASE}/app?play=basketball_pick_and_roll`); await page.waitForFunction(() => document.querySelector('.player-token')); let c = await cueComes(page); assert(c?.words === '▶ Watch it move', `${size}: ${JSON.stringify(c)}`); await page.locator('#watch-cue').click(); await page.locator('#watch-window.open').waitFor(); await page.evaluate(() => closeWatch());
    await library(page, 'basketball_horns'); await page.waitForFunction(() => /Pro/.test(document.getElementById('watch-cue').innerText)); await page.locator('#watch-cue').click(); await page.locator('#modal-paywall.open').waitFor(); await page.evaluate(() => closeModal('modal-paywall')); await cueComes(page); await draw(page); await page.waitForTimeout(500); assert(!await cue(page), 'after a change'); fine(page); await ctx.close(); }
});

test('without a place on the court the button stands in the row under it, and does the same', async () => {
  const { ctx, page } = await open('narrowest phone', { court: 'tennis_singles' }); await library(page, 'tennis_i_formation'); const r = await rowSays(page, /^Step by step:$/, 'row'); assert(r.buttons.join() === '▶ Watch it move · Pro', r.buttons.join());
  await page.locator('#board-strip button').click(); await page.locator('#modal-paywall.open').waitFor(); await settle(page);   // as long as somebody reads it
  await page.evaluate(() => closeModal('modal-paywall')); await rowSays(page, /^Step by step/, 'after the window'); await draw(page); assert(!/step by step/i.test((await row(page))?.words || ''), 'after a change'); fine(page); await ctx.close();
});

test('the button goes with the first change, comes back with Undo, and is not there on their own play or under a window, on a phone and on a computer', async () => {
  for (const size of ['phone', 'computer']) { const { ctx, page } = await open(size, { court: 'basketball_half' }); assert(!await cue(page), 'on an empty board'); await library(page, 'basketball_pick_and_roll'); assert(await cueComes(page), 'it does not come'); await draw(page); assert(!await cue(page), 'after a change'); await page.evaluate(() => undo()); assert(await cueComes(page), 'Undo');
  await page.evaluate(() => enterPresentation()); await settle(page); assert(!await cue(page), 'on the full screen'); await page.evaluate(() => exitPresentation()); await page.evaluate(() => togglePlayersSheet()); await settle(page); assert(!await cue(page), 'under the Players panel'); fine(page); await ctx.close(); }
});

test('the reminder to save: when they come back with something drawn, once a visit, and not in the middle of drawing', async () => {
  for (const size of ['narrowest phone', 'phone', 'phone sideways', 'computer']) {
    const { ctx, page } = await open(size, { court: 'handball' }); await page.clock.install(); await sent(page); await draw(page); await page.clock.runFor(12000); await leaveAndComeBack(page); assert(!(await events(page, 'save_nudge_shown')).length, 'for one line');
    await draw(page, [320, 300], [520, 380]); await page.clock.runFor(20000); assert(!(await events(page, 'save_nudge_shown')).length, 'while they draw'); await leaveAndComeBack(page); const r = await row(page); assert(r && /^Keep this play\?/.test(r.words) && r.buttons.join() === 'Save it' && !r.bad, `${size}: ${JSON.stringify(r)}`); assert((await events(page, 'save_nudge_shown'))[0].objects_count === 2, 'the number');
    await page.locator('#board-strip button').click(); await page.locator('#modal-save-quick.open').waitFor(); assert((await events(page, 'save_nudge_accepted')).length === 1 && (await events(page, 'save_dialog_opened'))[0].source === 'nudge', 'not counted'); await page.evaluate(() => closeModal('modal-save-quick')); await leaveAndComeBack(page); assert((await events(page, 'save_nudge_shown')).length === 1, 'twice'); fine(page); await ctx.close();
  }
});

test('and when another play takes the place of their drawing: Save it brings it back and asks for a name', async () => {
  const { ctx, page } = await open('phone', { court: 'handball' }); await sent(page); await draw(page); await draw(page, [320, 300], [520, 380]); await library(page, 'handball_fast_break'); await page.locator('#toast.show .toast-save').waitFor(); assert(/Bring it back/.test(await page.locator('#toast').innerText()), 'the way back is gone'); assert((await events(page, 'save_nudge_shown')).length === 1, 'not counted');
  await page.locator('.toast-save').click(); await page.locator('#modal-save-quick.open').waitFor(); assert(await page.evaluate(() => state.objects.length === 2 && state.courtId === 'handball'), 'another board is saved'); await page.evaluate(() => quickSaveTactic()); assert(await page.evaluate(() => state.savedTactics.at(-1).objects.length) === 2, 'not saved'); fine(page); await ctx.close();
  const o = await open('phone', { court: 'handball' }); await draw(o.page); await library(o.page, 'handball_fast_break'); await o.page.locator('#toast.show').waitFor(); assert(!await o.page.locator('.toast-save').count(), 'for one line'); await o.ctx.close();
});

test('no reminder after a share or a save, for a play of ours, or on a shared board', async () => {
  const two = async page => { await draw(page); await draw(page, [320, 300], [520, 380]); };
  let o = await open('phone', { court: 'handball' }); await sent(o.page); await two(o.page); await o.page.evaluate(() => window.dispatchEvent(new Event('cd-play-kept'))); await leaveAndComeBack(o.page); assert(!(await events(o.page, 'save_nudge_shown')).length, 'after a share'); await o.ctx.close();
  o = await open('phone', { court: 'handball' }); await sent(o.page); await library(o.page, 'handball_fast_break'); await settle(o.page); await leaveAndComeBack(o.page); assert(!(await events(o.page, 'save_nudge_shown')).length, 'for a play of ours'); await o.ctx.close();
  o = await open('phone', { court: 'handball' }); await sent(o.page); await two(o.page); await o.page.evaluate(() => document.body.classList.add('share-view')); await leaveAndComeBack(o.page); assert(!(await events(o.page, 'save_nudge_shown')).length, 'on a shared board'); await o.ctx.close();
});

const first = () => new Date(Date.now() + 7 * 86400000).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
// Who makes it, small: read in full, no wider than its window, a place of its own.
const coach = async (page, where) => { const e = page.locator(`#modal-paywall ${where} .pw-made-by`); assert(await e.innerText() === 'CourtDraw is made by a tennis coach.', `${where}: ${await e.innerText()}`); await e.scrollIntoViewIfNeeded(); const bad = await e.evaluate(n => { const r = n.getBoundingClientRect(), s = getComputedStyle(n); return n.querySelector('a') ? 'a link' : r.left < 0 || r.right > innerWidth || n.scrollWidth > n.clientWidth ? 'cut' : parseFloat(s.fontSize) > 12.5 || parseFloat(s.fontSize) < 11 ? s.fontSize : ''; }); assert(!bad, `${where}: ${bad}`); };
test('before Stripe a coach knows: a card, nothing today, the day and the price of the first payment, and how to cancel', async () => {
  for (const size of ['narrowest phone', 'phone', 'computer']) {
    const { ctx, page } = await open(size); await page.evaluate(() => openPaywall('x', 'button')); const note = page.locator('.pw-price-note'); assert(await note.innerText() === `€0 today. The trial starts with a card. Cancel before ${first()} and you pay nothing: account menu, Manage billing. What you saved stays in your account. The payment page shows the price in your currency.`, await note.innerText()); await coach(page, '.pw-sec-row');
    for (const [plan, price] of [['proMonthly', '€6 every month'], ['proYearly', '€49 every year'], ['club', '€99 every year']]) {
      await page.evaluate(p => { openPaywall('x', 'button'); startCheckout(p); }, plan); const says = (await page.locator('#paywall-signin-sub').innerText()).replace(/\s+/g, ' '); assert(says.trim() === `€0 today. ${price} from ${first()}, unless you cancel before. We e-mail you 3 days before. Your board stays as it is.`, says); assert(!/starts a|account starts/i.test(says), says);
      assert(await page.locator('#paywall-signin .pw-signin-title').textContent() === 'Two short steps: your account, then your card', 'the title'); await coach(page, '#paywall-signin');
    }
    fine(page); await ctx.close();
  }
});

test('no page says any more that the account starts the trial', async () => {
  const out = []; const walk = d => { for (const f of fs.readdirSync(path.join(ROOT, d), { withFileTypes: true })) { if (/^(\.|node_modules|tests|match-day)/.test(f.name)) continue; const p = path.join(d, f.name); if (f.isDirectory()) walk(p); else if (/\.html$/.test(f.name) && /creating your account starts|to activate your (<[^>]+>)?7-day/i.test(fs.readFileSync(path.join(ROOT, p), 'utf8'))) out.push(p); } }; walk('.'); assert(!out.length, out.join());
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
