// A training session by link: the coach sends it, somebody without an account reads and runs it.
// Everything of it is in the link, behind the #, which no browser sends to a server.
//
// The real app and the real pages of the plays in Chromium and WebKit, Firebase replaced by a stub.
//
// Run: node tests/session-share.mjs [part of a test name]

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

test('the coach sends the link, somebody without an account reads and runs the session', async () => {
  const { link, asked } = await linkOf(); assert(/^\/app#session=[\w-]+$/.test(link), link); assert(link.length < 2500, `${link.length} characters`); assert(!asked.some(a => /functions|api/.test(a) && /shar|sess/.test(a)), 'a server heard of it');
  const { ctx, page } = await visit('iPhone', link); same(await cover(page), { name: 'Tuesday U14', sum: '5 blocks · 30 min', blocks: [['Flex Offense', '10 min', 'Slowly first'], ['Water break', '2 min', ''], ['Give and move', '', ''], ['Thumbs up', '8 min', ''], ['First to 7', '10 min', 'Losers fetch the balls']] }, 'cover');
  await go(page); const seen = []; for (let i = 0; i < 5; i++) { seen.push((await says(page)).name); if (i < 4) await next(page); } same(seen, ['Flex Offense', 'Water break', 'Give and move', 'Thumbs up', 'First to 7'], 'blocks'); same(page.wrong, [], 'errors'); await ctx.close();
});
test('what moves: free plays and own plays in steps, a play of Pro is a drawing, with Pro it moves', async () => {
  const { link } = await linkOf([{ ...FULL, plays: [FULL.plays[0], { libraryId: 'basketball_pick_and_roll', duration: 5 }, FULL.plays[2]] }]), moves = page => page.locator('.sr-play').isVisible();
  const { ctx, page } = await visit('iPhone', link); await go(page); await page.locator('.sr-stage canvas').waitFor(); await page.waitForTimeout(300); assert(!await moves(page), 'a play of Pro moves'); await next(page); await page.locator('.sr-stage svg [data-t]').first().waitFor(); await page.waitForFunction(() => /Pause/.test(document.querySelector('.sr-play').textContent)); await next(page); await page.locator('.sr-stage canvas').waitFor(); await page.waitForFunction(() => /Pause/.test(document.querySelector('.sr-play').textContent)); assert(await moves(page), 'the steps stand'); await ctx.close();
  const pro = await visit('iPhone', link, { plan: 'isPro' }); await go(pro.page); await pro.page.locator('.sr-stage svg [data-t]').first().waitFor(); await pro.ctx.close();
});
test('nothing goes into the link that the assistant does not see', async () => {
  const plays = [{ ...own(11, 'Thumbs up', 'basketball_half'), notes: 'Private note', tags: 'secret-tag', shareId: 'club-7' }, steps];
  const { link } = await linkOf([FULL], { storage: { courtdraw_tactics_guest: JSON.stringify(plays) } }); const { ctx, page } = await visit('iPhone', link);
  const all = await page.evaluate(async () => JSON.stringify(window.sharedSessionData)); assert(/Slowly first/.test(all) && !/Private note|secret-tag|club-7|tacticId/.test(all), all.slice(0, 300)); await ctx.close();
});
test('the address does not keep the session, a reload does, and the board is there when it is closed', async () => {
  const { link } = await linkOf(), { ctx, page } = await visit('iPhone', link, { storage: { courtdraw_tactics_guest: JSON.stringify(PLAYS) } }); assert(!page.url().includes('session='), page.url());
  await page.reload(); await page.locator('#session-cover.open').waitFor(); same((await cover(page)).name, 'Tuesday U14', 'after a reload'); await go(page); await next(page); await press(page, '.sr-exit'); await page.waitForFunction(() => !document.querySelector('#session-run.open')); assert(await page.locator('#session-cover.open').count(), 'the list is gone');
  await go(page); same((await says(page)).at, '2 of 5', 'goes on where it was'); await press(page, '.sr-exit'); await page.waitForFunction(() => !document.querySelector('#session-run.open'));
  await press(page, '.sc-close'); await page.waitForFunction(() => !document.querySelector('#session-cover.open')); same(await page.evaluate(() => [JSON.parse(localStorage.courtdraw_tactics_guest).length, JSON.parse(localStorage.courtdraw_sessions_guest).length]), [2, 0], 'what is kept here'); await page.reload(); await started(page); await page.waitForTimeout(400); assert(!await page.locator('#session-cover.open').count(), 'it comes back'); await ctx.close();
});
test('a link that is opened where the board is open already shows its session', async () => {
  const { link } = await linkOf(), { ctx, page } = await open('computer', NOBODY); await page.evaluate(h => { location.hash = h; }, link.slice(link.indexOf('#'))); await page.locator('#session-cover.open').waitFor(); same((await cover(page)).name, 'Tuesday U14', 'name'); assert(!page.url().includes('session='), page.url()); await ctx.close();
});
test('on a phone the link goes to the share sheet with the tap, and closing the sheet says nothing', async () => {
  const { ctx, page } = await opened('iPhone'); await page.evaluate(() => { Object.defineProperty(screen, 'width', { value: 390 }); window.inTap = false; navigator.share = d => { window.sent = [d, navigator.userActivation?.isActive, window.inTap]; return window.no ? Promise.reject(new DOMException('', 'AbortError')) : Promise.resolve(); }; document.addEventListener('click', () => { window.inTap = true; setTimeout(() => { window.inTap = false; }); }, true); });
  await list(page); await page.waitForTimeout(300); const b = page.locator('[title="Share by link"]').first(); await press(page, b); await page.waitForFunction(() => window.sent); const [d, , inTap] = await page.evaluate(() => window.sent); assert(/#session=/.test(d.url) && /Tuesday U14/.test(d.title) && inTap, JSON.stringify([d, inTap]));
  await page.evaluate(() => { window.no = true; window.sent = null; document.querySelector('#toast').textContent = ''; }); await press(page, b); await page.waitForFunction(() => window.sent); await page.waitForTimeout(100); same(await page.locator('#toast').textContent(), '', 'toast'); await ctx.close();
});
test('a session that does not fit into a link says so and offers the PDF, and none is sent', async () => {
  const long = i => ({ ...steps, id: 100 + i, name: `Long ${i}`, phases: Array.from({ length: 5 }, (_, k) => ({ objects: Array.from({ length: 30 }, (_, j) => ({ type: 'arrow', color: '#fbbf24', lineWidth: 4, points: [[(i * 97 + j * 31.7 + k * 13) % 999, (j * 57.3 + i * 11) % 599], [(j * 71.9 + k * 29) % 999, (i * 43 + j * 17.1) % 599]] })), tokens: steps.phases[0].tokens })) }), plays = Array.from({ length: 12 }, (_, i) => long(i));
  const { link, said } = await linkOf([{ ...FULL, plays: plays.map(p => ({ tacticId: p.id, duration: 5 })) }], { storage: { courtdraw_tactics_guest: JSON.stringify(plays) } }); same(link, '', 'link'); assert(/too long for a link/.test(said) && /print/i.test(said), said);
});
test('a normal session with own plays of whole teams fits', async () => {
  const team = i => ({ ...own(200 + i, `Team play ${i}`, 'football_full'), tokens: Array.from({ length: 22 }, (_, k) => ({ team: k < 11 ? 'blue' : 'red', label: String(k + 1), pct: [0.1 + ((k * 7 + i * 3) % 40) / 50.3, 0.1 + ((k * 11 + i) % 30) / 37.7] })), objects: Array.from({ length: 6 }, (_, k) => ({ type: 'arrow', color: '#fbbf24', lineWidth: 4, points: [[101.37 + k * 90.7, 80.113 + i * 20.9], [203.77 + k * 81.3, 300.91]] })) }), plays = [1, 2, 3, 4].map(team);
  const { link } = await linkOf([{ ...FULL, plays: [...FULL.plays.slice(0, 2), ...plays.map(p => ({ tacticId: p.id, duration: 10, note: 'Two touches, then faster. Change sides after five minutes.' }))] }], { storage: { courtdraw_tactics_guest: JSON.stringify(plays) } }); assert(link.length > 100 && link.length < 8000, `${link.length} characters`); const { ctx, page } = await visit('iPhone', link); same((await cover(page)).blocks.length, 6, 'blocks'); await ctx.close();
});
test('a link that was cut off, or holds something else, says so and leaves the board', async () => {
  const { link } = await linkOf();
  for (const bad of [link.slice(0, 200), '/app#session=', '/app#session=zzz', linkWith('{"plays":3}'), linkWith({ name: 'x', plays: [] }), linkWith('null')]) { const { ctx, page } = await open('iPhone', { ...NOBODY, address: bad }); await page.waitForFunction(() => /link/i.test(document.querySelector('#toast')?.textContent || '')); assert(!await page.locator('#session-cover.open').count(), 'opened'); same(page.wrong, [], 'errors'); await ctx.close(); }
});
test('a link with strange contents runs nothing and breaks nothing', async () => {
  const evil = '<img src=x onerror="window.hurt=1">', play = { name: evil, courtId: 'nowhere', tokens: [{ team: 'blue', label: evil, pct: [0.5, 0.5] }, { team: 'blue', pct: 'x' }, null], objects: [null, { type: 'arrow' }, { type: 'text', text: evil, x: 1, y: 1, color: evil }], phases: 'no' };
  const { ctx, page } = await visit('iPhone', linkWith({ name: evil, id: evil, target: evil, plays: [{ kind: evil, name: evil, duration: evil, note: evil }, { play, duration: 1e9, note: { a: 1 } }, { libraryId: 'nothing' }, null, 7, { play: { ...play, phases: [{ tokens: [{ team: 'red', label: 'A', pct: [0.2, 0.2] }] }, null] } }] }));
  await go(page); for (let i = 0; i < 6 && await page.locator('#session-run.open').count(); i++) { await page.waitForTimeout(200); await next(page); } assert(!await page.evaluate(() => window.hurt), 'it ran'); same(page.wrong, [], 'errors'); await ctx.close();
});
test('an old browser sends a link all the same, and says so when it cannot open one', async () => {
  const old = c => c.addInitScript(() => { delete window.CompressionStream; delete window.DecompressionStream; });
  const { link } = await linkOf([FULL], { before: old }); const { ctx, page } = await visit('iPhone', link, { before: old }); same((await cover(page)).blocks.length, 5, 'blocks'); await ctx.close();
  const packed = (await linkOf()).link, v = await open('iPhone', { ...NOBODY, address: packed, before: old }); await v.page.waitForFunction(() => /update/i.test(document.querySelector('#toast')?.textContent || '')); await v.ctx.close();
});
test('sending is for Pro and Club, as building is', async () => {
  const { ctx, page } = await opened('iPhone', { plan: '' }); await page.evaluate(() => { openSessionBuilder(); }); await page.waitForTimeout(300); assert(!await page.locator('[title="Share by link"]:visible').count(), 'a link without Pro'); await ctx.close();
});
for (const size of Object.keys(SCREENS)) test(`the session that came by link is easy to read, ${size}`, async () => {
  const many = { ...FULL, plays: Array.from({ length: 18 }, (_, i) => ({ kind: 'own', name: i ? `Block ${i + 1}` : 'A block with quite a long name that does not fit on one line', duration: 5, note: i % 3 ? '' : 'Two touches, then faster, and change sides after the water.' })) }, link = linkWith(many), { ctx, page } = await visit(size, link, { storage: { courtdraw_privacy_choice: '', cd_welcomed: '', cd_board_hint: '' } });
  const [w, h] = SCREENS[size]; await page.waitForTimeout(400); const b = await page.evaluate(() => { const r = q => { const b = document.querySelector(q).getBoundingClientRect(); return [b.left, b.top, b.right, b.bottom].map(Math.round); }, list = document.querySelector('.sc-list'), at = q => { const [a, b, c, d] = r(q); return document.elementFromPoint((a + c) / 2, (b + d) / 2)?.closest(q) ? '' : `${q} is covered`; }; return { start: r('.sc-start'), close: r('.sc-close'), list: r('.sc-list'), wide: document.querySelector('#session-cover').scrollWidth, scrolls: list.scrollHeight > list.clientHeight, covered: [at('.sc-start'), at('.sc-close')].join('') }; });
  for (const q of ['start', 'close']) { const [x1, y1, x2, y2] = b[q]; assert(x1 >= 0 && y1 >= 0 && x2 <= w && y2 <= h && x2 - x1 >= 44 && y2 - y1 >= 44, `${q}: ${b[q]}`); } assert(b.start[3] - b.start[1] >= 56, `start: ${b.start}`); same(b.covered, '', 'covered'); assert(b.wide <= w && b.list[3] - b.list[1] >= (h < 400 ? 90 : 170) && (b.scrolls || h > 1000), JSON.stringify(b));
  await go(page); await ctx.close();
});
for (const size of ['smallest phone', 'iPhone', 'iPad']) test(`the buttons of a session in the list are all there, ${size}`, async () => {
  const { ctx, page } = await opened(size); await list(page); const b = await page.evaluate(() => [...document.querySelectorAll('.session-row button')].map(b => { const r = b.getBoundingClientRect(); return [b.title, r.left, r.top, r.right, r.bottom]; })); same(b.map(x => x[0]), ['Start session', 'Share by link', 'Print or PDF', 'Edit session', 'Delete session'], 'buttons');
  for (const x of b) assert(Math.abs(x[2] - b[0][2]) < 1, `${x[0]} on another line: ${JSON.stringify(b)}`); const cut = await page.locator('.sb-start').first().evaluate(e => [e.scrollWidth - e.clientWidth, e.getClientRects().length]); same(cut, [0, 1], 'the word Start');
  b.forEach((x, i) => { assert(x[1] >= 0 && x[3] <= SCREENS[size][0] && x[3] - x[1] >= 44 && x[4] - x[2] >= 44, `${x}`); b.slice(i + 1).forEach(y => assert(!(x[1] < y[3] && y[1] < x[3] && x[2] < y[4] && y[2] < x[4]), `${x[0]} over ${y[0]}`)); }); await ctx.close();
});
test('the print is the whole session in order, with a picture for every play', async () => {
  const { ctx, page } = await opened('computer'); await list(page); const [sheet] = await Promise.all([ctx.waitForEvent('page'), page.click('[title="Print or PDF"]')]); await sheet.locator('main li').first().waitFor(); const all = await sheet.locator('main').innerText(); for (const t of ['Tuesday U14', '30 min', 'Flex Offense', '10 min', 'Slowly first', 'Water break', '2 min', 'First to 7', 'Losers fetch the balls']) assert(all.includes(t), `${t}: ${all}`);
  same(await sheet.evaluate(() => [...document.querySelectorAll('main li')].map(li => [li.querySelector('h2, strong').textContent, li.querySelectorAll('svg').length])), [['Flex Offense', 1], ['Water break', 0], ['Give and move', 1], ['Thumbs up', 1], ['First to 7', 0]], 'blocks'); await ctx.close();
});

test('the privacy page says what a link contains', () => {
  const page = fs.readFileSync(path.join(ROOT, 'privacy.html'), 'utf8'); assert(page.includes('<li><strong>Shared boards and training sessions</strong>: a board or a session you share by link is contained in the link itself. Anyone who has the link can see it.</li>'), 'the sentence'); assert(page.includes('Last updated: January 2027'), 'the date');
  assert(page.includes('CourtDraw also stores what it needs to work in your browser: your sign-in, your plays and unfinished drawing, the last training session a coach sent you by link, your settings, and which notices you have closed.'), 'what the browser keeps');
});

// ── "From your coach": the last session that came by link is found again under Sessions ──
const received = page => page.evaluate(() => { const r = document.querySelector('#session-list-body .from-coach'), t = q => r?.querySelector(q)?.textContent.trim() || ''; return r ? [t('.fc-from'), t('.session-row-name'), t('.session-row-meta'), [...r.querySelectorAll('button')].map(b => b.getAttribute('aria-label') || b.textContent.trim()).join()] : null; });
const sessions = async page => { await page.evaluate(() => openSessionBuilder()); await page.waitForFunction(() => document.querySelector('.modal-backdrop.open')); await page.waitForTimeout(150); return page.evaluate(() => document.querySelector('.modal-backdrop.open').id); };
const closed = async page => { await press(page, '.sc-close'); await page.waitForFunction(() => !document.querySelector('#session-cover.open')); };
const KEPT = 'courtdraw_coach_session';
test('without Pro: the session is found again under Sessions, opens as from the link, and goes on where it was', async () => {
  const { link } = await linkOf();
  for (const size of ['smallest phone', 'iPhone', 'iPad', 'computer', 'iPhone on its side', 'smallest phone on its side']) {
    const { ctx, page } = await visit(size, link); await go(page); await next(page); await press(page, '.sr-exit'); await page.waitForFunction(() => !document.querySelector('#session-run.open')); await closed(page);
    assert(/under Sessions/.test(await page.locator('#toast').textContent()), 'nobody says where it is'); await again(page); same(await sessions(page), 'modal-session', size);
    same(await received(page), ['From your coach', 'Tuesday U14', '5 blocks · 30 min', 'Open the session,Remove from this device'], size);
    const fits = await page.evaluate(() => [...document.querySelectorAll('.from-coach button, #session-list-view .btn-accent')].map(b => { const r = b.getBoundingClientRect(); return r.height >= 44 && r.width >= 44 && r.left >= 0 && r.right <= innerWidth && r.bottom <= innerHeight && b.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)); })); assert(fits.length === 3 && fits.every(Boolean), `${size}: ${fits}`); assert(await page.evaluate(() => document.querySelector('.from-coach').getBoundingClientRect().bottom < document.querySelector('#session-list-view .btn-accent').getBoundingClientRect().top) && await page.locator('#session-list-view .pro-mark').isVisible(), `${size}: the session of the coach is not first`);
    await press(page, '.fc-open'); await page.locator('#session-cover.open').waitFor(); same((await cover(page)).blocks.length, 5, 'blocks'); await go(page); same((await says(page)).at, '2 of 5', 'where it was'); same(page.wrong, [], 'errors'); await ctx.close();
  }
});
test('it is kept on this device only: one entry in the browser, and no server hears of it', async () => {
  const { link } = await linkOf(), { ctx, page } = await visit('iPhone', link, { before: c => c.addInitScript(() => { window.sent = []; addEventListener('load', () => { const s = window.sendToAccount; window.sendToAccount = (...x) => { sent.push(x); return s?.(...x); }; }); }) });
  const asked = page.asked.length; await closed(page); await page.evaluate(() => { window.__currentUser = { uid: 'assistant' }; }); await sessions(page); await press(page, '.fc-open'); await page.locator('#session-cover.open').waitFor();
  same(page.asked.slice(asked).filter(a => /api|functions/.test(a)), [], 'asked'); same(await page.evaluate(() => sent), [], 'sent'); same(await page.evaluate(() => Object.keys(localStorage).filter(k => /Tuesday U14|#session=/.test(localStorage[k]))), [KEPT], 'where'); same(await page.evaluate(() => state.savedSessions.length), 0, 'among their own'); await ctx.close();
});
test('a new link takes its place, a broken one does not', async () => {
  const { link } = await linkOf(), two = (await linkOf([{ ...FULL, id: 10, name: 'Thursday' }])).link, { ctx, page } = await visit('iPhone', link); await closed(page);
  await page.goto('about:blank'); await again(page, two); await page.locator('#session-cover.open').waitFor(); await closed(page); await page.goto('about:blank'); await again(page, link.slice(0, 80)); await page.waitForFunction(() => /did not open/.test(document.getElementById('toast').textContent));
  await sessions(page); same((await received(page))[1], 'Thursday', 'the last'); same(await page.locator('.from-coach').count(), 1, 'one only'); await ctx.close();
});
test('it can be removed there; without Pro the window about Sessions comes back then', async () => {
  const { link } = await linkOf(), { ctx, page } = await visit('iPhone', link); await closed(page); await sessions(page);
  page.once('dialog', d => d.dismiss()); await press(page, '.fc-remove'); assert(await received(page), 'removed all the same'); page.once('dialog', d => d.accept()); await press(page, '.fc-remove'); await page.waitForFunction(() => !document.querySelector('.modal-backdrop.open'));
  same(await page.evaluate(k => localStorage.getItem(k), KEPT), null, 'in the browser'); same(await sessions(page), 'modal-feature-preview', 'then'); await ctx.close();
});
test('without Pro nothing else opens: no own sessions of before, no building, and planning asks for Pro as today', async () => {
  const { link } = await linkOf(), { ctx, page } = await visit('iPhone', link, { sessions: [OLD], storage: { courtdraw_tactics_guest: JSON.stringify(PLAYS), courtdraw_session_draft_guest: JSON.stringify({ id: null, name: 'Half done', target: 60, plays: [{ kind: 'game', name: 'Game', duration: 5 }] }) } }); await closed(page);
  same(await sessions(page), 'modal-session', 'the window'); same(await page.locator('#session-list-body .session-row').count(), 1, 'rows'); assert(!await page.locator('#session-build-view').isVisible(), 'the builder is open'); assert(!/Monday|Half done/.test(await page.locator('#modal-session').textContent()), 'an own session');
  await press(page, '#session-list-view .btn-accent'); await page.locator('#modal-feature-preview.open').waitFor(); assert(!await page.locator('#modal-session.open').count(), 'both windows'); await page.evaluate(() => closeModal('modal-feature-preview'));
  await page.evaluate(() => document.getElementById('library-to-session').onclick()); await page.locator('#modal-feature-preview.open').waitFor(); await ctx.close();
  const none = await open('iPhone', { ...NOBODY }); same(await sessions(none.page), 'modal-feature-preview', 'without a session of a coach'); await none.ctx.close();
});
test('with Pro and Club it stands above the own ones, and their own link is not "from your coach"', async () => {
  const { link } = await linkOf();
  for (const plan of ['isPro', 'isClub']) { const { ctx, page } = await visit('iPhone', link, { plan, sessions: [OLD], storage: { courtdraw_tactics_guest: JSON.stringify(PLAYS) } }); await closed(page); await list(page); same(await page.locator('#session-list-body .session-row-name').allTextContents(), ['Tuesday U14', 'Monday'], plan); assert(!await page.locator('#session-list-view .pro-mark').isVisible(), 'the Pro mark'); assert(await page.evaluate(() => document.querySelector('#session-list-view .btn-accent').getBoundingClientRect().top < document.querySelector('.from-coach').getBoundingClientRect().top), 'New Session is not on top');
    page.once('dialog', d => d.accept()); await press(page, '.fc-remove'); same(await page.locator('#session-list-body .session-row-name').allTextContents(), ['Monday'], 'removed'); await ctx.close(); }
  const { ctx, page } = await visit('iPhone', link, { plan: 'isPro', sessions: [FULL], storage: { courtdraw_tactics_guest: JSON.stringify([...PLAYS, steps]) } }); await closed(page); await list(page); same(await page.locator('#session-list-body .session-row-name').allTextContents(), ['Tuesday U14'], 'their own'); assert(!await received(page), 'their own is from a coach'); await ctx.close();
});
test('something strange in its place, a name with code in it, and a browser that keeps nothing', async () => {
  for (const v of ['{', '[]', '{"link":"javascript:alert(1)","name":"x"}', '{"link":5}']) { const { ctx, page } = await open('iPhone', { ...NOBODY, storage: { ...NOBODY.storage, [KEPT]: v } }); same(await sessions(page), 'modal-feature-preview', v); same(page.wrong, [], v); await ctx.close(); }
  const { link } = await linkOf([{ ...FULL, name: '<img src=x onerror=boom()>' }]); const { ctx, page } = await visit('iPhone', link); await closed(page); await sessions(page); same((await received(page))[1], '<img src=x onerror=boom()>', 'the name'); same(await page.locator('#session-list-body img').count(), 0, 'an image'); same(page.wrong, [], 'errors'); await ctx.close();
  const full = await visit('iPhone', link, { before: c => c.addInitScript(k => { const set = Storage.prototype.setItem; Storage.prototype.setItem = function (n, v) { if (n === k) throw new Error('full'); return set.call(this, n, v); }; }, KEPT) }); await closed(full.page); assert(!/under Sessions/.test(await full.page.locator('#toast').textContent()), 'it promises what it did not keep'); same(full.page.wrong, [], 'errors'); await full.ctx.close();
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
