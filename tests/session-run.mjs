// A training session on the court: one block at a time on the whole screen, with the
// play that moves, the note, the minutes that are left, Back and Next.
//
// The real app and the real pages of the plays in Chromium and WebKit, Firebase replaced by a stub.
//
// Run: node tests/session-run.mjs [part of a test name]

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
  'iPhone on its side': [750, 343], 'smallest phone on its side': [568, 320], computer: [1440, 900],
};
// Two plays of the coach's own, and a session from before with both of them.
const own = (id, name, courtId) => ({ id, name, courtId, tags: '', notes: '', positions: 2, ts: id, objects: [{ type: 'arrow', color: '#fbbf24', lineWidth: 4, points: [[300, 300], [500, 200]] }],
  tokens: [{ team: 'blue', label: '1', pct: [0.3, 0.5] }, { team: 'red', label: '2', pct: [0.5, 0.4] }] });
const PLAYS = [own(11, 'Thumbs up', 'basketball_half'), own(12, 'Serve and stay', 'tennis_singles')];
const OLD = { id: 5, name: 'Monday', plays: [{ tacticId: 11, duration: 10 }, { tacticId: 12, duration: 0 }], ts: 1000 };
async function open(size = 'computer', { address = '/app?court=basketball_half', plan = 'isPro', theme = 'dark', sessions = [], storage = {}, before = () => {} } = {}) {
  const [width, height] = SCREENS[size], touch = size !== 'computer';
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
const press = (page, q) => (typeof q === 'string' ? page.locator(q) : q)[page.viewportSize().width === 1440 ? 'click' : 'tap']();
const start = async (page, n = 0) => { await list(page); await press(page, page.locator('[title="Start training"]').nth(n)); await page.locator('#session-run.open').waitFor(); };
const list = async page => { await page.evaluate(() => openSessionBuilder()); await page.locator('#modal-session.open').waitFor(); };

const steps = { ...own(13, 'Give and move', 'basketball_half'), phases: [0.3, 0.6, 0.45].map(x => ({ objects: [], tokens: [{ team: 'blue', label: '1', pct: [x, 0.5] }, { team: 'red', label: '2', pct: [0.5, 0.4] }, { team: 'ball', label: '', pct: [x + 0.02, 0.5] }] })) };
const FULL = { id: 9, name: 'Tuesday U14', target: 45, ts: 9, plays: [{ libraryId: 'basketball_flex', duration: 10, note: 'Slowly first' }, { kind: 'water', name: 'Water break', duration: 2 }, { tacticId: 13, duration: 0 }, { tacticId: 11, duration: 8 }, { kind: 'game', name: 'First to 7', duration: 10, note: 'Losers fetch the balls' }] };
const opened = (size, o = {}) => open(size, { sessions: [FULL], storage: { courtdraw_tactics_guest: JSON.stringify([...PLAYS, steps]), ...o.storage }, ...o, ...(o.storage && { storage: { courtdraw_tactics_guest: JSON.stringify([...PLAYS, steps]), ...o.storage } }) });
const says = page => page.evaluate(() => { const t = q => document.querySelector('#session-run ' + q)?.textContent.trim(); return { at: t('.sr-at'), name: t('.sr-name'), note: t('.sr-note'), clock: t('.sr-clock'), next: t('.sr-next small') }; });
const next = page => press(page, '.sr-next'), back = page => press(page, '.sr-back');
const drawn = page => page.waitForFunction(() => document.querySelector('.sr-stage svg, .sr-stage canvas'));
const board = page => page.evaluate(() => JSON.stringify([wholeBoard(), state.courtId, boardIsUnsaved()]));
const at = (n, spent = [], ts = FULL.ts, t = Date.now()) => ({ courtdraw_session_run_guest: JSON.stringify({ id: 9, ts, at: n, spent, since: null, t }) });

test('one block after the other, with its name, note and minutes, and what comes next', async () => {
  const { ctx, page } = await opened('iPhone'); await start(page); let s = await says(page); same([s.at, s.name, s.note, s.next], ['1 of 5', 'Flex Offense', 'Slowly first', 'Water break'], 'first'); assert(/^(10:00|9:5\d)$/.test(s.clock), s.clock);
  assert(await page.locator('.sr-back').isDisabled(), 'back from the first'); await next(page); s = await says(page); same([s.at, s.name, s.note, s.next], ['2 of 5', 'Water break', '', 'Give and move'], 'second'); assert(!await page.locator('.sr-stage svg, .sr-stage canvas').count(), 'the drawing of the block before');
  await next(page); same((await says(page)).clock, '', 'a block without minutes'); await next(page); await next(page); s = await says(page); same([s.at, s.name, s.note], ['5 of 5', 'First to 7', 'Losers fetch the balls'], 'last'); assert(/Finish/.test(await page.locator('.sr-next').innerText()), 'the last button'); await back(page); same((await says(page)).name, 'Thumbs up', 'back'); same(page.wrong, [], 'errors'); await ctx.close();
});
test('a ready-made play moves by itself with the motion of the play window, and again when asked', async () => {
  const { ctx, page } = await opened('iPhone'); await start(page); await page.locator('.sr-stage svg [data-t]').first().waitFor(); const play = page.locator('.sr-play'); await page.waitForFunction(() => /Pause/.test(document.querySelector('.sr-play').textContent));
  await page.waitForFunction(() => [...document.querySelectorAll('.sr-stage [data-t]')].some(g => !/^translate\(0\.0 0\.0\)$/.test(g.getAttribute('transform')))); await press(page, play); assert(/Play/.test(await play.innerText()), 'not stopped'); const still = () => page.locator('.sr-stage').evaluate(s => s.innerHTML); const a = await still(); await page.waitForTimeout(300); same(a === await still(), true, 'it stands'); assert(page.asked.includes('/src/play-motion.js'), 'another motion'); await ctx.close();
});
test('an own play in steps glides from step to step, one with a single step stands', async () => {
  const { ctx, page } = await opened('iPhone', { storage: at(2) }); await start(page); await drawn(page); const look = () => page.locator('.sr-stage canvas').evaluate(c => c.toDataURL()); await page.waitForFunction(() => /Pause/.test(document.querySelector('.sr-play').textContent)); const a = await look();
  await page.waitForFunction(a => document.querySelector('.sr-stage canvas').toDataURL() !== a, a); await page.waitForFunction(() => /again/.test(document.querySelector('.sr-play').textContent)); await next(page); same((await says(page)).name, 'Thumbs up', 'block'); await drawn(page); assert(!await page.locator('.sr-play').isVisible(), 'a button without a movement'); await ctx.close();
});
// A browser may date a picture a little before the timer that asked for it. The play stopped there for good (seen on GitHub).
test('an own play runs to its end when the first picture is dated before its start', async () => {
  const { ctx, page } = await opened('iPhone', { storage: at(2) });
  await page.evaluate(() => { const ask = window.requestAnimationFrame.bind(window), now = performance.now.bind(performance); let began = 0; performance.now = () => began = now();
    window.requestAnimationFrame = f => ask(t => { const early = began && String(f).includes('animSpeedMs') ? began - 16 : t; if (early !== t) began = 0; f(early); }); });
  await start(page); await drawn(page); await page.waitForFunction(() => /again/.test(document.querySelector('.sr-play').textContent)); same(page.wrong, [], 'errors'); await ctx.close();
});
test('the minutes count down, stop with a tap, go below zero and never move on by themselves', async () => {
  const { ctx, page } = await opened('iPhone', { storage: at(1, [0, 118500]) }); await start(page); assert(/^0:0[12]$/.test((await says(page)).clock), (await says(page)).clock); await page.waitForFunction(() => /^\+0:0[12]$/.test(document.querySelector('.sr-clock').textContent.trim())); same((await says(page)).name, 'Water break', 'it moved on'); assert(await page.locator('.sr-clock.over').count(), 'not marked');
  await press(page, '.sr-clock'); const a = (await says(page)).clock; await page.waitForTimeout(1300); same((await says(page)).clock, a, 'it goes on'); assert(await page.locator('.sr-clock.rests').count(), 'it does not say so'); await press(page, '.sr-clock'); await page.waitForFunction(a => document.querySelector('.sr-clock').textContent.trim() !== a, a); await ctx.close();
});
test('the button of the play and the minutes are apart, and the way to the start is there after an interruption', async () => {
  for (const size of ['smallest phone', 'smallest phone on its side', 'iPhone']) { const { ctx, page } = await opened(size, { sessions: [{ ...FULL, plays: [FULL.plays[1], FULL.plays[0]] }], storage: at(1) }); await start(page); await page.waitForFunction(() => /Pause/.test(document.querySelector('.sr-play').textContent)); const b = await page.evaluate(() => ['.sr-exit', '.sr-at', '.sr-play', '.sr-clock', '.sr-anew'].map(q => { const b = document.querySelector(q).getBoundingClientRect(); return [q, b.left, b.top, b.right, b.bottom]; }));
    b.forEach((x, i) => { assert(x[1] >= 0 && x[3] <= SCREENS[size][0] && x[3] > x[1], `${size}: ${x}`); b.slice(i + 1).forEach(y => assert(!(x[1] < y[3] && y[1] < x[3] && x[2] < y[4] && y[2] < x[4]), `${size}: ${x[0]} over ${y[0]}`)); }); const c = b[3], p = b[2]; assert(Math.max(c[2] - p[4], c[1] - p[3]) > 20, `${size}: beside each other`); await ctx.close(); }
});
// Read from five metres: on a phone digits of about 1 cm or more, on everything as wide as the room allows.
for (const size of Object.keys(SCREENS)) test(`a block without a drawing has its minutes large in the middle, ${size}`, async () => {
  const long = 'Two teams, one ball. The losers fetch the balls. '.repeat(8), { ctx, page } = await opened(size, { sessions: [{ ...FULL, plays: [{ kind: 'warmup', name: 'Warm-up', duration: 10, note: 'In pairs' }, { kind: 'game', name: 'Game', duration: 120, note: long }, { kind: 'talk', name: 'Talk' }, FULL.plays[3]] }] }); await start(page);
  const look = () => page.evaluate(() => { const b = q => { const e = document.querySelector('#session-run ' + q), r = e?.getBoundingClientRect(); return r?.width && getComputedStyle(e).visibility !== 'hidden' ? [r.left, r.top, r.right, r.bottom] : null; }, c = document.querySelector('.sr-clock'), t = document.createRange(); t.selectNodeContents(c); const d = t.getBoundingClientRect();
    return { stage: b('.sr-stage'), icon: b('.sr-icon'), clock: b('.sr-clock'), note: b('.sr-note'), digits: [d.left, d.top, d.right, d.bottom], font: parseFloat(getComputedStyle(c).fontSize), clocks: document.querySelectorAll('#session-run .sr-clock').length, inside: !!c.closest('.sr-stage') }; });
  for (const n of [1, 2]) { const r = await look(), [l, t, R, B] = r.stage, wide = (r.digits[2] - r.digits[0]) / (R - l), high = r.font / (B - t); assert(r.inside && r.clocks === 1, `${n}: ${JSON.stringify(r)}`);
    assert(r.font >= (n === 1 ? 76 : 60) && (wide > 0.8 || high > 0.35), `${n}: ${r.font} px, ${wide} of the width, ${high} of the height`); assert(r.digits[0] >= l && r.digits[2] <= R && Math.abs((r.digits[0] + r.digits[2]) / 2 - (l + R) / 2) < 3, `${n}: not in the middle ${JSON.stringify(r)}`);
    assert(r.icon[1] >= t - 1 && r.icon[3] <= r.clock[1] + 1 && r.clock[3] <= r.note[1] + 1 && r.note[3] <= B + 1 && r.note[3] - r.note[1] > 24, `${n}: one over the other ${JSON.stringify(r)}`); await next(page); }
  same([(await look()).clock, await page.locator('.sr-icon').isVisible()], [null, true], 'a block without minutes'); await next(page); await drawn(page); const r = await look(); assert(!r.inside && r.clocks === 1 && r.font < 40, `beside the drawing: ${JSON.stringify(r)}`); same(page.wrong, [], 'errors'); await ctx.close();
});
test('the large minutes stop with a tap, go below zero, and do not change their size from ten to nine', async () => {
  const { ctx, page } = await opened('iPhone', { sessions: [{ ...FULL, plays: [{ kind: 'game', name: 'Game', duration: 10 }, { kind: 'game', name: 'Again', duration: 1 }] }], storage: at(0, [500, 58500]) }); await start(page); const font = () => page.locator('.sr-clock').evaluate(c => getComputedStyle(c).fontSize), a = await font(); await page.waitForFunction(() => /^9:5/.test(document.querySelector('.sr-clock').textContent)); same(await font(), a, 'its size');
  await press(page, '.sr-clock'); assert(await page.locator('.sr-stage .sr-clock.rests').count(), 'it goes on'); await press(page, '.sr-clock'); await next(page); await page.waitForFunction(() => /^\+0:0/.test(document.querySelector('.sr-stage .sr-clock.over')?.textContent)); await back(page); same((await says(page)).name, 'Game', 'back'); await ctx.close();
});
test('the large minutes follow a phone that is turned', async () => {
  const { ctx, page } = await opened('iPhone', { storage: at(4), before: c => c.addInitScript(() => { Element.prototype.requestFullscreen = Element.prototype.webkitRequestFullscreen = undefined; }) }); await start(page); const font = () => page.locator('.sr-clock').evaluate(c => parseFloat(getComputedStyle(c).fontSize)), a = await font(); await page.setViewportSize({ width: 750, height: 343 }); await page.waitForFunction(a => parseFloat(getComputedStyle(document.querySelector('.sr-clock')).fontSize) !== a, a); const fits = await page.evaluate(() => { const c = document.querySelector('.sr-clock').getBoundingClientRect(), s = document.querySelector('.sr-stage').getBoundingClientRect(); return c.left >= s.left && c.right <= s.right && c.top >= s.top && c.bottom <= s.bottom; }); assert(fits, 'it leaves its place'); await ctx.close();
});
// Moving something from inside a size observer makes the browser report "ResizeObserver
// loop" as a page error, now and then. Written down here: what an observer changed at once.
const watchObservers = c => c.addInitScript(() => { window.atOnce = []; const Real = window.ResizeObserver; window.ResizeObserver = class extends Real { constructor(f) { super((es, o) => { const look = () => es.map(e => e.target.outerHTML), was = look(); f(es, o); look().forEach((h, i) => { if (h !== was[i]) window.atOnce.push(es[i].target.className || es[i].target.id); }); }); } }; });
test('a phone that is turned: the play and the large minutes are drawn again in the next frame, not from inside the observer', async () => {
  for (const n of [0, 2, 4]) { const { ctx, page } = await opened('iPhone', { storage: at(n), before: async c => { await watchObservers(c); await c.addInitScript(() => { Element.prototype.requestFullscreen = Element.prototype.webkitRequestFullscreen = undefined; }); } }); await start(page); if (n < 4) await drawn(page);
    const wide = () => page.evaluate(() => { const e = document.querySelector('.sr-stage :is(svg, canvas, .sr-clock)').getBoundingClientRect(); return Math.round(e.width) + 'x' + Math.round(e.height); }), was = await wide(); await page.setViewportSize({ width: 750, height: 343 });
    await page.waitForFunction(w => { const e = document.querySelector('.sr-stage :is(svg, canvas, .sr-clock)').getBoundingClientRect(); return Math.round(e.width) + 'x' + Math.round(e.height) !== w; }, was); same(await page.evaluate(() => atOnce), [], `block ${n + 1}: changed at once`); same(page.wrong, [], `block ${n + 1}`); await ctx.close(); }
});
test('back to a block: its minutes go on where they were', async () => {
  const { ctx, page } = await opened('iPhone', { storage: at(1, [300000]) }); await start(page); await back(page); assert(/^(5:00|4:5\d)$/.test((await says(page)).clock), (await says(page)).clock); await ctx.close();
});
for (const how of ['Exit', 'the back gesture', 'Escape', 'Finish']) test(`${how} brings the own board back untouched`, async () => {
  const { ctx, page } = await opened(how === 'Escape' ? 'computer' : 'iPhone', how === 'Finish' ? { storage: at(4) } : {}); await page.evaluate(() => { state.objects.push({ type: 'line', color: '#fff', lineWidth: 4, points: [[100, 100], [300, 300]] }); saveCurrentPhase(); syncCanvas(); }); const before = await board(page), length = await page.evaluate(() => history.length);
  await start(page); if (how !== 'Finish') { await next(page); await next(page); await drawn(page); } how === 'Exit' ? await press(page, '.sr-exit') : how === 'Finish' ? (await next(page), await next(page)) : how === 'Escape' ? await page.keyboard.press('Escape') : await page.goBack(); await page.waitForFunction(() => !document.querySelector('#session-run.open'));
  same(await board(page), before, 'the board'); assert(!await page.locator('.modal-backdrop.open').count(), 'a window is open'); await page.waitForFunction(() => !history.state?.sessionRun, null, { timeout: 3000 }).catch(() => { throw new Error('a step too many for the back gesture'); }); assert(await page.evaluate(() => locks.every(l => l.released)), 'the screen stays awake'); assert(new URL(page.url()).pathname === '/app', page.url()); same(page.wrong, [], 'errors'); await ctx.close();
});
test('the end of the full screen is Exit, but not when a call or another app ended it', async () => {
  const { ctx, page } = await opened('Android phone'); await start(page); if (!await page.waitForFunction(() => document.fullscreenElement, null, { timeout: 2000 }).catch(() => null)) return ctx.close();   // no full screen here, as on an iPhone
  const see = v => page.evaluate(v => { Object.defineProperty(document, 'visibilityState', { configurable: true, value: v }); document.dispatchEvent(new Event('visibilitychange')); }, v), end = () => page.evaluate(() => document.exitFullscreen());
  await see('hidden'); await end(); await page.waitForTimeout(200); await see('visible'); await page.waitForTimeout(100); assert(await page.locator('#session-run.open').count(), 'the call ended the session'); await press(page, '.sr-exit'); await page.waitForFunction(() => !document.querySelector('#session-run.open'));
  await start(page); await page.waitForFunction(() => document.fullscreenElement); await page.waitForTimeout(1600); await end(); await page.waitForFunction(() => !document.querySelector('#session-run.open')); await ctx.close();
});
test('the screen stays awake, also after another app was in front', async () => {
  const { ctx, page } = await opened('iPhone'); await start(page); await page.waitForFunction(() => locks.length === 1 && locks[0].kind === 'screen'); await page.evaluate(() => { locks[0].released = true; locks[0].dispatchEvent(new Event('release')); document.dispatchEvent(new Event('visibilitychange')); }); await page.waitForFunction(() => locks.length === 2); await ctx.close();
});
test('the screen stays awake for the whole session, block after block, and sleeps again after it', async () => {
  const { ctx, page } = await opened('iPhone', { before: c => c.clock.install() }); await start(page); await page.waitForFunction(() => locks.length === 1); const awake = async what => same(await page.evaluate(() => locks.map(l => l.released)), [false], what);
  for (let minute = 1; minute <= 8; minute++) { await page.clock.fastForward(60000); await page.clock.runFor(1000); await awake(`after ${minute} minutes without a touch`); } assert(/^1:[45]\d$/.test((await says(page)).clock), `the time did not go by: ${(await says(page)).clock}`);
  for (let i = 2; i <= 5; i++) { await next(page); await page.clock.fastForward(240000); await page.clock.runFor(1000); await awake(`in block ${i}`); } await next(page); await page.waitForFunction(() => locks.every(l => l.released)); same(page.wrong, [], 'errors'); await ctx.close();
});
test('a phone that cannot stay awake runs the session all the same', async () => {
  const { ctx, page } = await opened('iPhone', { before: c => c.addInitScript(() => Object.defineProperty(navigator, 'wakeLock', { value: undefined })) }); await start(page); await next(page); same((await says(page)).name, 'Water break', 'block'); same(page.wrong, [], 'errors'); await ctx.close();
});
test('a session that was interrupted goes on at its block, and starts anew when asked, finished, changed or old', async () => {
  const { ctx, page } = await opened('iPhone'); await start(page); await next(page); await page.reload(); await started(page); await start(page); same((await says(page)).at, '2 of 5', 'after a reload'); await press(page, page.getByRole('button', { name: 'From the start' })); same((await says(page)).at, '1 of 5', 'from the start'); assert(/^(10:00|9:5\d)$/.test((await says(page)).clock), 'the old minutes'); await ctx.close();
  for (const [what, storage] of [['changed', at(3, [], 5)], ['old', at(3, [], 9, Date.now() - 5 * 3600e3)]]) { const b = await opened('iPhone', { storage }); await start(b.page); same((await says(b.page)).at, '1 of 5', what); await b.ctx.close(); }
  const c = await opened('iPhone', { storage: at(4) }); await start(c.page); await next(c.page); await next(c.page); await start(c.page); same((await says(c.page)).at, '1 of 5', 'finished'); await c.ctx.close();
});
test('without internet: the plays move that were there at the start, the others are drawings', async () => {
  const { ctx, page } = await opened('iPhone', { sessions: [{ ...FULL, plays: [{ kind: 'talk', name: 'Talk', duration: 1 }, FULL.plays[0], { libraryId: 'basketball_pick_and_roll', duration: 5 }] }], before: c => c.route(/\/plays\/basketball\/pick-and-roll/, r => r.abort()) });
  await start(page); await page.waitForResponse(/\/plays\/basketball\/flex/).catch(() => {}); await page.waitForTimeout(400); await ctx.setOffline(true); await next(page); await page.locator('.sr-stage svg [data-t]').first().waitFor(); await next(page); await page.locator('.sr-stage canvas').waitFor(); assert(!await page.locator('.sr-play').isVisible(), 'a button that does nothing'); await ctx.setOffline(false); await ctx.close();
});
test('a play that was deleted says so, and the session goes on', async () => {
  const { ctx, page } = await opened('iPhone', { sessions: [{ ...OLD, plays: [{ tacticId: 99, duration: 5 }, OLD.plays[0]] }] }); await start(page); same((await says(page)).name, '(deleted play)', 'name'); await next(page); same((await says(page)).name, 'Thumbs up', 'next'); same(page.wrong, [], 'errors'); await ctx.close();
});
test('the arrow keys go through the session and the board does not hear them', async () => {
  const { ctx, page } = await opened('computer'); const tool = () => page.evaluate(() => JSON.stringify([state.tool, state.color])), before = await board(page), had = await tool(); await start(page); await page.keyboard.press('ArrowRight'); same((await says(page)).at, '2 of 5', 'right'); await page.keyboard.press('ArrowLeft'); same((await says(page)).at, '1 of 5', 'left'); await page.keyboard.press('e'); await page.keyboard.press('1'); await page.keyboard.press('Escape'); same(await board(page), before, 'the board'); same(await tool(), had, 'the tool'); await ctx.close();
});
test('the PDF is one tap away in the list', async () => {
  const { ctx, page } = await opened('computer'); await list(page); const [sheet] = await Promise.all([ctx.waitForEvent('page'), page.click('[title="Print or PDF"]')]); await sheet.locator('main li').nth(4).waitFor(); assert(/10 min/.test(await sheet.locator('main li').first().innerText()) && await sheet.locator('h2').first().innerText() === 'Flex Offense', 'the list of blocks'); await ctx.close();
});
for (const [size, [w, h]] of Object.entries(SCREENS)) test(`everything on one screen, large to touch, nothing jumps, ${size}`, async () => {
  const { ctx, page } = await opened(size, { sessions: [{ ...FULL, plays: FULL.plays.map((p, i) => (i === 3 ? { ...p, note: 'A long note. '.repeat(20) } : p)) }] }); await start(page); let first = null; const areas = [];
  for (let i = 0; i < 5; i++) {
    if (![1, 4].includes(i)) await drawn(page); await page.waitForTimeout(150);
    const got = await page.evaluate(() => { const out = [], box = q => document.querySelector('#session-run ' + q).getBoundingClientRect(), inside = b => b.left >= -0.5 && b.top >= -0.5 && b.right <= innerWidth + 0.5 && b.bottom <= innerHeight + 0.5;
      for (const e of document.querySelectorAll('#session-run button')) { const b = e.getBoundingClientRect(); if (!b.width) continue; if (!inside(b)) out.push(`${e.className} is cut off`); if (Math.min(b.width, b.height) < 43.5) out.push(`${e.className} ${b.width}x${b.height}`); }
      const word = document.createRange(); word.selectNodeContents(document.querySelector('.sr-exit')); if (word.getBoundingClientRect().height > 30) out.push('Exit on two lines');
      { const h = [...document.querySelectorAll('.sr-head > *')].map(e => [e.className, e.getBoundingClientRect()]).filter(x => x[1].width); h.slice(1).forEach(([c, b], i) => { if (b.left < h[i][1].right - 0.5) out.push(`${c} over ${h[i][0]}`); }); }
      for (const q of ['.sr-back', '.sr-next']) if (box(q).height < 56 || box(q).width < 72) out.push(`${q} too small for a cold thumb: ${box(q).width}x${box(q).height}`);
      const parts = ['.sr-head', '.sr-stage', '.sr-text', '.sr-bar'].map(q => [q, box(q)]); parts.forEach(([a, x], i) => parts.slice(i + 1).forEach(([b, y]) => { if (x.left < y.right - 0.5 && y.left < x.right - 0.5 && x.top < y.bottom - 0.5 && y.top < x.bottom - 0.5) out.push(`${a} over ${b}`); }));
      const d = document.querySelector('.sr-stage svg, .sr-stage canvas')?.getBoundingClientRect(), s = box('.sr-stage'); if (d && (d.left < s.left - 0.5 || d.right > s.right + 0.5 || d.top < s.top - 0.5 || d.bottom > s.bottom + 0.5)) out.push('the drawing leaves its place');
      if (document.querySelector('#session-run').scrollHeight > innerHeight + 1) out.push('it scrolls'); return { out, area: d ? d.width * d.height / (innerWidth * innerHeight) : null, at: ['.sr-back', '.sr-next', '.sr-stage'].map(q => { const b = box(q); return [b.left, b.top, b.width, b.height].map(Math.round); }) }; });
    same(got.out, [], `block ${i + 1}`); if (got.area) areas.push(got.area); first ||= got.at; same(got.at, first, `block ${i + 1} stands elsewhere`); if (i < 4) await next(page);
  }
  assert(Math.min(...areas) > (h > w ? 0.3 : 0.27), `a small drawing: ${areas.map(a => a.toFixed(2))}`); same(page.wrong, [], 'errors'); await ctx.close();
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
