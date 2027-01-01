// A training session for somebody who does not build one: the example that a visitor without Pro
// can run, what an assistant reads on the first screen of a session by link, why a play stands
// still there, two buttons with two names, and one line at the end.
//
// The real app and the real pages of the plays in Chromium and WebKit, Firebase replaced by a stub.
//
// Run: node tests/session-example.mjs [part of a test name]

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { attempt } from './lib/why.mjs';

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
const same = (a, b, what) => assert(JSON.stringify(a) === JSON.stringify(b), `${what}: ${JSON.stringify(a)}, not ${JSON.stringify(b)}`);

let browser;
const SCREENS = {
  'smallest phone': [320, 568], iPhone: [390, 664], 'Android phone': [412, 780], iPad: [820, 1106], 'iPad on its side': [1180, 746], Duo: [951, 586], 'Duo, older': [938, 660],
  'iPhone on its side': [750, 343], 'smallest phone on its side': [568, 320], computer: [1440, 900], laptop: [1366, 768], 'low window': [1280, 620],
};
// Two plays of the coach's own, and a session from before with both of them.
const own = (id, name, courtId) => ({ id, name, courtId, tags: '', notes: '', positions: 2, ts: id, objects: [{ type: 'arrow', color: '#fbbf24', lineWidth: 4, points: [[300, 300], [500, 200]] }],
  tokens: [{ team: 'blue', label: '1', pct: [0.3, 0.5] }, { team: 'red', label: '2', pct: [0.5, 0.4] }] });
const PLAYS = [own(11, 'Thumbs up', 'basketball_half'), own(12, 'Serve and stay', 'tennis_singles')];
const OLD = { id: 5, name: 'Monday', plays: [{ tacticId: 11, duration: 10 }, { tacticId: 12, duration: 0 }], ts: 1000 };
async function open(size = 'computer', { address = '/app?court=basketball_half', plan = 'isPro', theme = 'dark', sessions = [], storage = {}, before = () => {} } = {}) {
  const [width, height] = SCREENS[size], touch = !/computer|laptop|window/.test(size);
  const ctx = await browser.newContext({ viewport: { width, height }, hasTouch: touch, isMobile: touch, serviceWorkers: 'block' });
  await ctx.addInitScript(s => { for (const [k, v] of Object.entries(s)) if (localStorage.getItem(k) === null) localStorage.setItem(k, v); },
    { courtdraw_privacy_choice: JSON.stringify({ v: 1, choice: 'no', at: new Date().toISOString() }), cd_welcomed: '1', pwa_banner_dismissed: '1', cd_board_hint: '1', courtdraw_theme: theme,
      courtdraw_tactics_guest: JSON.stringify(PLAYS), courtdraw_sessions_guest: JSON.stringify(sessions), ...storage });
  await ctx.route(u => u.origin !== BASE, r => r.abort());
  await ctx.route('https://www.gstatic.com/firebasejs/**', r => r.fulfill({ contentType: 'text/javascript', body: FIREBASE, headers: { 'access-control-allow-origin': '*' } }));
  await ctx.route(/\/(api|\.netlify\/functions)\//, r => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ plays: [], total: 0 }) }));
  await ctx.addInitScript(() => { window.locks = []; Object.defineProperty(navigator, 'wakeLock', { configurable: true, value: { request: async kind => { const l = new EventTarget(); l.kind = kind; l.released = false; l.release = async () => { l.released = true; }; locks.push(l); return l; } } }); });
  await before(ctx); const page = await ctx.newPage(); page.setDefaultTimeout(8000); page.wrong = []; page.asked = []; page.on('pageerror', e => page.wrong.push(e.message)); page.on('request', r => page.asked.push(new URL(r.url()).pathname));
  page.plan = plan; await page.goto(BASE + address); await started(page);
  return { ctx, page };
}
async function started(page) {
  await page.waitForFunction(() => document.querySelector('.player-token') && window.__signInKnown); await page.waitForTimeout(150);
  await page.evaluate(p => { if (p) state[p] = true; }, page.plan);
}
const again = async (page, address = '/app?court=basketball_half') => { await page.goto(BASE + address); await started(page); };
const press = (page, q) => (typeof q === 'string' ? page.locator(q) : q)[page.viewportSize().width > 1200 ? 'click' : 'tap']();
const start = async (page, n = 0) => { await list(page); await press(page, page.locator('[title="Start session"]').nth(n)); await page.locator('#session-run.open').waitFor(); };
const list = async page => { await page.evaluate(() => openSessionBuilder()); await page.locator('#modal-session.open').waitFor(); };

const steps = { ...own(13, 'Give and move', 'basketball_half'), phases: [0.3, 0.6, 0.45].map(x => ({ objects: [], tokens: [{ team: 'blue', label: '1', pct: [x, 0.5] }, { team: 'red', label: '2', pct: [0.5, 0.4] }, { team: 'ball', label: '', pct: [x + 0.02, 0.5] }] })) };
const FULL = { id: 9, name: 'Tuesday U14', target: 45, ts: 9, plays: [{ libraryId: 'basketball_flex', duration: 10, note: 'Slowly first' }, { kind: 'water', name: 'Water break', duration: 2 }, { tacticId: 13, duration: 0 }, { tacticId: 11, duration: 8 }, { kind: 'game', name: 'First to 7', duration: 10, note: 'Losers fetch the balls' }] };
const opened = (size, o = {}) => open(size, { sessions: [FULL], storage: { courtdraw_tactics_guest: JSON.stringify([...PLAYS, steps]), ...o.storage }, ...o, ...(o.storage && { storage: { courtdraw_tactics_guest: JSON.stringify([...PLAYS, steps]), ...o.storage } }) });
const says = page => page.evaluate(() => { const t = q => document.querySelector('#session-run ' + q)?.textContent.trim(); return { at: t('.sr-at'), name: t('.sr-name'), note: t('.sr-note'), clock: t('.sr-clock'), next: t('.sr-next small') }; });
const next = page => press(page, '.sr-next'), back = page => press(page, '.sr-back');
const drawn = page => page.waitForFunction(() => document.querySelector('.sr-stage svg, .sr-stage canvas'));
const board = page => page.evaluate(() => JSON.stringify([wholeBoard(), state.courtId, boardIsUnsaved()]));
const at = (n, spent = [], ts = FULL.ts, t = Date.now()) => ({ courtdraw_session_run_guest: JSON.stringify({ id: 9, ts, at: n, spent, since: null, t }) });

// What a coach sends: a link that was made in the app of the coach.
async function linkOf(sessions = [FULL], o = {}) {
  const { ctx, page } = await opened('computer', { sessions, ...o }); await page.evaluate(() => { navigator.clipboard.writeText = async t => { window.copied = t; }; }); await list(page);
  await press(page, page.locator('[title="Share by link"]').first()); await page.waitForFunction(() => window.copied || document.querySelector('#toast')?.textContent); const said = await page.locator('#toast').textContent(), link = await page.evaluate(() => window.copied || ''), asked = page.asked.slice(); await ctx.close();
  return { link: link.replace(BASE, ''), said, asked };
}
// Somebody else: no account, no switch, no plays.
const NOBODY = { plan: '', sessions: [], storage: { courtdraw_tactics_guest: '[]' } };
async function visit(size, link, o = {}) { const v = await open(size, { ...NOBODY, address: link, ...o, storage: { ...NOBODY.storage, ...o.storage } }); await v.page.locator('#session-cover.open').waitFor(); return v; }
const cover = page => page.evaluate(() => { const c = document.getElementById('session-cover'), t = (e, q) => e.querySelector(q)?.textContent.trim() || ''; return { name: t(c, 'h2'), sum: t(c, '.sc-sum'), blocks: [...c.querySelectorAll('.sc-list li')].map(l => [t(l, '.sc-name'), t(l, '.sc-min'), t(l, '.sc-note')]) }; });
const go = async page => { await press(page, '.sc-start'); await page.locator('#session-run.open').waitFor(); };
const linkWith = data => '/app#session=j' + Buffer.from(typeof data === 'string' ? data : JSON.stringify(data)).toString('base64url');

// ── The example ──
const HERE = court => ({ ...NOBODY, address: `/app?court=${court}` });
const preview = async page => { await page.evaluate(() => openSessionBuilder()); await page.locator('#modal-feature-preview.open').waitFor(); };
const example = async page => { await preview(page); await press(page, page.getByRole('button', { name: 'Try an example' })); await page.locator('#session-run.open').waitFor(); };
const runsNow = page => page.waitForFunction(() => /Pause play/.test(document.querySelector('.sr-play').textContent) && document.querySelector('.sr-stage svg [data-t]'));
const done = page => page.locator('.sr-done').innerText();

test('without Pro, "Try an example" is the large button of the window under Sessions, and "See pricing" a quiet one under it', async () => {
  for (const size of ['smallest phone', 'iPhone', 'iPad', 'smallest phone on its side', 'computer', 'laptop', 'low window']) for (const theme of ['dark', 'light']) {
    const { ctx, page } = await open(size, { ...HERE('basketball_half'), theme }); await preview(page); const b = page.getByRole('button', { name: 'Try an example' }), see = page.getByRole('button', { name: 'See pricing' });
    await see.scrollIntoViewIfNeeded(); const [x, y] = [await b.boundingBox(), await see.boundingBox()]; assert(x && y && x.height >= 43.5 && y.height >= 43.5 && x.width >= y.width && y.y >= x.y + x.height + 1, `${size}: ${JSON.stringify([x, y])}`); same(await Promise.all([b, see].map(q => q.evaluate(e => getComputedStyle(e).backgroundColor === 'rgba(0, 0, 0, 0)'))), [false, true], `${size}: loud`);
    if (!/side/.test(size)) assert(await page.evaluate(() => { const f = document.querySelector('.fp-body'); return f.scrollHeight <= f.clientHeight + 1; }), `${size}: the window has to be scrolled`); same(page.wrong, [], 'errors'); await ctx.close();
  }
  const o = await open('iPhone', HERE('basketball_half')); await preview(o.page); await o.page.evaluate(() => { closeModal('modal-feature-preview'); showFeaturePreview('animation'); }); same(await o.page.locator('.fp-body button:visible:not(.fp-play)').allInnerTexts(), ['See pricing →'], 'under another preview'); await press(o.page, o.page.getByRole('button', { name: 'See pricing' })); await o.page.locator('#modal-paywall.open').waitFor(); await o.ctx.close();
  const q = await open('iPhone', HERE('basketball_half')); await preview(q.page); await press(q.page, q.page.getByRole('button', { name: 'See pricing' })); await q.page.locator('#modal-paywall.open').waitFor(); assert(!/Now make your own/.test(await q.page.locator('#paywall-reason').innerText()), 'they have made nothing yet'); await q.ctx.close();
});
test('the example: a warm-up, two plays that move for free, a game, with minutes and notes, on the screen of a session', async () => {
  const { ctx, page } = await open('iPhone', HERE('basketball_half')); await example(page); let s = await says(page); same([s.at, s.name, s.clock.length > 3, s.note.length > 10], ['1 of 4', 'Warm-up', true, true], 'first'); assert(await page.locator('.sr-words .sr-clock').count(), 'the large minutes');
  for (const n of [2, 3]) { await next(page); await runsNow(page); s = await says(page); same(s.at, `${n} of 4`, 'block'); assert(!await page.locator('.sr-pro').isVisible(), 'it speaks of Pro'); }
  await next(page); s = await says(page); same([s.at, s.name], ['4 of 4', 'Game'], 'last'); same(page.wrong, [], 'errors'); await ctx.close();
});
test('it shows the sport of the court, and only plays that move for free', async () => {
  const courts = [['basketball_full', 'Basketball'], ['football_full', 'Football'], ['tennis_singles', 'Tennis'], ['futsal', 'Futsal'], ['volleyball', 'Volleyball'], ['ice_hockey', 'Ice Hockey'], ['whiteboard', 'Basketball'], ['squash', 'Basketball']];
  const { ctx, page } = await open('computer', HERE('basketball_half')); await preview(page); await page.waitForFunction(() => window.sessionRun);
  for (const [court, sport] of courts) { const x = await page.evaluate(c => { state.courtId = c; const s = sessionExample(); return { name: s.name, plays: s.plays.filter(p => p.libraryId).map(p => [_libraryPlays().find(l => l.id === p.libraryId).sport, stepsOf(p.libraryId).free, !!stepsOf(p.libraryId).inApp, p.libraryId]), kinds: s.plays.filter(p => p.kind).map(p => p.kind) }; }, court);
    assert(x.plays.length === 2 || sport === 'Volleyball' && x.plays.length === 1, `${court}: ${JSON.stringify(x.plays)}`); assert(x.plays.every(p => p[0].startsWith(sport) && p[1] && p[2]), `${court}: ${JSON.stringify(x.plays)}`); same(x.kinds, ['warmup', 'game'], court); assert(x.name.includes(x.plays[0][0]), `${court}: ${x.name}`); }
  await ctx.close();
});
test('at its end: "Make your own training" leads straight to the prices, not to the same window again', async () => {
  const { ctx, page } = await open('iPhone', HERE('basketball_half')); await page.evaluate(() => { window.asked = []; const o = openPaywall; openPaywall = (...a) => { asked.push(a[1]); return o(...a); }; }); await example(page); for (let i = 0; i < 4; i++) await next(page);
  same(await done(page), 'Done: 4 blocks, 45 minutes', 'the line'); assert(!await page.locator('.sr-play').isVisible() && !await page.locator('.sr-clock').isVisible(), 'a button without a play'); same(await page.locator('.sr-next').innerText(), 'Make your own training', 'button');
  await back(page); same((await says(page)).at, '4 of 4', 'back'); await next(page); await next(page); await page.locator('#modal-paywall.open').waitFor(); assert(!await page.locator('#session-run.open, #modal-feature-preview.open').count(), 'two are open'); same((await page.locator('#paywall-reason').innerText()).replace(/\s/g, ' '), 'Now make your own. Free for 7 days, €0 today.', 'the line'); assert(!await page.evaluate(() => history.state?.sessionRun), 'a step too many for the back gesture');
  same(await page.locator('#paywall-hero-title').innerText(), 'Plan Your Training Sessions', 'the paywall'); same(await page.evaluate(() => asked), ['session_example'], 'source'); same(page.wrong, [], 'errors'); await ctx.close();
});
test('nothing of the example is kept, no right is given, and the own board is as it was', async () => {
  const { ctx, page } = await open('iPhone', HERE('basketball_half')); await page.evaluate(() => { state.objects.push({ type: 'line', color: '#fff', lineWidth: 4, points: [[100, 100], [300, 300]] }); saveCurrentPhase(); syncCanvas(); });
  const look = () => page.evaluate(() => JSON.stringify([wholeBoard(), state.courtId, state.freeCourt || '', state.isPro, state.isClub, state.savedSessions, Object.keys(localStorage).filter(k => /session|tactic/.test(k)).map(k => [k, localStorage[k]])])), before = await look();
  await example(page); await next(page); await runsNow(page); same(await look(), before, 'while it runs'); await press(page, '.sr-exit'); await page.waitForFunction(() => !document.querySelector('#session-run.open')); same(await look(), before, 'after Exit'); assert(!await page.locator('.modal-backdrop.open').count(), 'Exit leads to the board');
  await example(page); same((await says(page)).at, '1 of 4', 'it goes on where it was'); for (let i = 0; i < 4; i++) await next(page); await press(page, '.sr-exit'); same(await look(), before, 'after the end'); same(page.wrong, [], 'errors'); await ctx.close();
});
test('without internet the example still opens, or says that it did not', async () => {
  const { ctx, page } = await open('iPhone', HERE('basketball_half')); await ctx.route(/\/src\/session/, r => r.abort()); await preview(page); await press(page, page.getByRole('button', { name: 'Try an example' })); await page.waitForFunction(() => /did not load/.test(document.getElementById('toast').textContent)); same(page.wrong, [], 'errors'); await ctx.close();
  const s = await open('iPhone', HERE('basketball_half')); await s.ctx.route(/\/src\/session-run/, async r => { await new Promise(d => setTimeout(d, 1500)); r.continue(); }); await example(s.page); await s.ctx.close();   // a slow connection: it waits
});
test('the example is counted as a button, with consent only as everything', async () => {
  const { ctx, page } = await open('computer', HERE('basketball_half')); await page.evaluate(() => { window.sent = []; gtag = (...a) => sent.push(a); }); await example(page); same(await page.evaluate(() => sent.filter(s => s[1] === 'button_use').map(s => s[2].button)), ['session_example'], 'events'); await ctx.close();
});

// ── A session by link ──
test('the first screen says who sent it, above the list', async () => {
  const { link } = await linkOf(); for (const size of ['smallest phone', 'iPhone', 'smallest phone on its side', 'iPad', 'computer']) { const { ctx, page } = await visit(size, link); const f = page.locator('.sc-from'); same(await f.innerText(), 'Your coach sent you this training', size);
    const [a, b, c] = [await f.boundingBox(), await page.locator('.sc-list').boundingBox(), await page.locator('.sc-close').boundingBox()]; assert(a.x + a.width <= SCREENS[size][0] && a.x + a.width <= c.x + 1 && (a.y + a.height <= b.y || /side/.test(size)), `${size}: ${JSON.stringify([a, b, c])}`); same(page.wrong, [], 'errors'); await ctx.close(); }
});
test('a play that stands still for want of Pro says so, in the place of its button', async () => {
  const { link } = await linkOf([{ ...FULL, plays: [FULL.plays[0], { libraryId: 'basketball_pick_and_roll', duration: 5 }, FULL.plays[3], FULL.plays[1]] }]);
  for (const size of ['smallest phone', 'iPhone', 'smallest phone on its side', 'iPad']) { const { ctx, page } = await visit(size, link); await go(page); const p = page.locator('.sr-pro'); await p.waitFor(); same(await p.innerText(), 'This play moves with Pro', size);
    const bad = await page.evaluate(() => { const r = q => document.querySelector(q).getBoundingClientRect(), a = r('.sr-pro'); return ['.sr-exit', '.sr-at', '.sr-of', '.sr-stage'].filter(q => { const b = r(q); return b.width && a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1; }).concat(a.right > innerWidth || a.left < 0 ? 'outside' : []).join(); }); assert(!bad, `${size}: over ${bad}`);
    for (const what of ['a free play', 'an own play', 'a break']) { await next(page); await page.waitForTimeout(400); assert(!await p.isVisible(), `${size}: ${what}`); } same(page.wrong, [], 'errors'); await ctx.close(); }
  for (const plan of ['isPro', 'isClub']) { const { ctx, page } = await visit('iPhone', link, { plan }); await go(page); await page.locator('.sr-stage svg [data-t]').first().waitFor(); assert(!await page.locator('.sr-pro').isVisible(), plan); await ctx.close(); }
  const c = await opened('iPhone'); await start(c.page); await c.page.locator('.sr-stage svg [data-t]').first().waitFor(); assert(!await c.page.locator('.sr-pro').isVisible(), 'the coach'); await c.ctx.close();
});

// ── Two buttons, two names, one end ──
test('"Pause play" and "Pause clock": what each stops, to see and to hear', async () => {
  for (const size of ['smallest phone', 'iPhone', 'smallest phone on its side', 'iPhone on its side', 'iPad', 'computer']) { const { ctx, page } = await opened(size); await start(page); await runsNow(page);
    const words = () => page.evaluate(() => { const c = document.querySelector('.sr-clock'), p = document.querySelector('.sr-play'), w = getComputedStyle(c, '::before').content; return [p.textContent.replace(/[^a-z ]/gi, '').trim(), w.replace(/[^a-z ]/gi, '').trim(), c.getAttribute('aria-label').split(',')[0]]; });
    same(await words(), ['Pause play', 'Pause clock', 'Pause clock'], size); await press(page, '.sr-play'); await press(page, '.sr-clock'); same(await words(), ['Play', 'Start clock', 'Start clock'], size);
    const bad = await page.evaluate(() => [...document.querySelectorAll('.sr-clock, .sr-play, .sr-exit')].filter(b => b.scrollWidth > b.clientWidth + 1 || b.getBoundingClientRect().height > 66 || b.getBoundingClientRect().right > innerWidth).map(b => b.className).join()); assert(!bad, `${size}: ${bad}`); await ctx.close(); }
  for (const size of ['smallest phone', 'iPad', 'Duo']) { const { ctx, page } = await opened(size, { storage: at(2) }); await start(page); await drawn(page); await page.locator('.sr-anew').waitFor({ state: 'visible' }); await back(page); await back(page); const h = await page.evaluate(() => { document.querySelector('.sr-anew').hidden = false; const t = document.querySelector('.sr-text').getBoundingClientRect(), s = document.querySelector('.sr-anew').getBoundingClientRect(); return [t.bottom, s.bottom]; }); assert(h[1] <= h[0] + .5, `${size}: "From the start" sticks out: ${h}`); await ctx.close(); }
  const { ctx, page } = await opened('iPhone', { storage: at(4) }); await start(page); same(await page.evaluate(() => getComputedStyle(document.querySelector('.sr-words .sr-clock'), '::before').content.replace(/[^a-z ]/gi, '').trim()), 'Pause clock', 'the large minutes'); await ctx.close();
});
test('at the end one line says what was done: the blocks, and the minutes that really ran', async () => {
  for (const [spent, line] of [[[600000, 120000, 300000, 480000, 300000], 'Done: 5 blocks, 30 minutes'], [[61000], 'Done: 5 blocks, 1 minute'], [[], 'Done: 5 blocks']]) { const { ctx, page } = await opened('iPhone', { storage: at(4, spent) }); await start(page); await next(page); same(await done(page), line, JSON.stringify(spent)); same(await page.locator('.sr-next').innerText(), 'Close', 'button');
    assert(await page.evaluate(() => locks.every(l => l.released)), 'the screen stays awake at the end'); assert(await page.evaluate(() => localStorage.getItem('courtdraw_session_run_guest') === null), 'it would go on at its end'); await next(page); await page.waitForFunction(() => !document.querySelector('#session-run.open')); same(page.wrong, [], 'errors'); await ctx.close(); }
  for (const size of Object.keys(SCREENS)) { const { ctx, page } = await opened(size, { storage: at(4, [600000, 120000, 300000, 480000, 300000]) }); await start(page); await next(page); const r = await page.locator('.sr-done').boundingBox(), b = await page.locator('.sr-next').boundingBox(); assert(r.x >= 0 && r.x + r.width <= SCREENS[size][0] && r.y >= 0 && r.y + r.height <= SCREENS[size][1] && b.y + b.height <= SCREENS[size][1], `${size}: ${JSON.stringify([r, b])}`); await ctx.close(); }
  const k = await opened('computer', { storage: at(4) }); await start(k.page); await next(k.page); await k.page.keyboard.press('ArrowRight'); same(await k.page.locator('.sr-done').count(), 1, 'the arrow key closes it'); await k.page.keyboard.press('ArrowLeft'); same((await says(k.page)).at, '5 of 5', 'back with the key'); await k.page.waitForFunction(() => locks.some(l => !l.released)); await k.ctx.close();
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
      const wrong = await attempt(t, engine, browser);
      if (wrong) { console.log(`  ✗ [${engine}] ${t.name}\n      ${wrong}`); failed++; } else { console.log(`  ✓ [${engine}] ${t.name}`); passed++; }
    }
  }));
  await browser.close();
}
srv.close();
console.log(`\n${passed}/${passed + failed} passed`);
process.exit(failed ? 1 : 0);
