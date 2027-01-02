// A new coach finds the training session, and finds it again at the next visit: the ways in,
// the court and the line at the start, what moves, the messages over a window, the words,
// and the end for who got one by link.
//
// The real app in Chromium and WebKit, Firebase replaced by a stub with accounts.
//
// Run: node tests/find-session.mjs [part of a test name]

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { attempt } from './lib/why.mjs';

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
const test = (name, fn) => tests.push({ name, fn });
function assert(cond, msg) { if (!cond) throw new Error(msg || 'assertion failed'); }
const same = (got, want, what) => assert(JSON.stringify(got) === JSON.stringify(want), `${what}: ${JSON.stringify(got)}, not ${JSON.stringify(want)}`);

const MIME = { '.html':'text/html', '.js':'text/javascript', '.css':'text/css', '.json':'application/json', '.svg':'image/svg+xml', '.png':'image/png' };
const accounts = {};   // account → { id: document }
const srv = http.createServer(async (q, r) => {
  const u = new URL(q.url, 'http://x'), [, t, who, id] = u.pathname.split('/').map(decodeURIComponent);
  if (t === 't') {
    const docs = accounts[who] ??= {};
    let body = ''; for await (const c of q) body += c;
    if (q.method === 'PUT') docs[id] = JSON.parse(body);
    if (q.method === 'DELETE') delete docs[id];
    r.writeHead(200, { 'content-type': 'application/json' });
    return r.end(JSON.stringify(docs));
  }
  const f = path.join(ROOT, u.pathname === '/app' ? 'courtdraw-app.html' : decodeURIComponent(u.pathname).replace(/\/$/, '/index.html'));
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'text/plain' });
  fs.createReadStream(f).pipe(r);
});
await new Promise(r => srv.listen(0, '127.0.0.1', r));
const BASE = `http://127.0.0.1:${srv.address().port}`;

// t_user: who is signed in. t_plan: their plan. t_net: 'off' (no network),
// 'broken' (every read and write fails), 'empty' (a read finds nothing).
const FIREBASE = `
const none = () => ({}), at = (...a) => ({ path: a.filter(x => typeof x === 'string').join('/') }), ls = localStorage;
const user = () => { const u = ls.getItem('t_user'); return u ? { uid: u, email: u + '@example.test', getIdToken: async () => 'x' } : null; };
const net = () => ls.getItem('t_net') || '', waiting = window.__waiting = window.__waiting || [];
window.__net = how => { how ? ls.setItem('t_net', how) : ls.removeItem('t_net'); if (!how) { waiting.splice(0).forEach(f => f()); window.dispatchEvent(new Event('online')); } };
const ready = async () => { if (net() === 'broken') throw new Error('unavailable'); if (net() === 'off') await new Promise(r => waiting.push(r)); };
const url = d => '/t/' + d.path.split('/')[1] + '/' + encodeURIComponent(d.path.split('/').pop());
const told = window.__told = window.__told || [];
window.__signInAs = u => { u ? ls.setItem('t_user', u) : ls.removeItem('t_user'); told.forEach(f => f(user())); };
export const initializeApp = none, getFirestore = none, doc = at, collection = at, arrayUnion = (...a) => a;
export const getAuth = () => ({ get currentUser() { return user(); }, authStateReady: async () => {} });
export const onAuthStateChanged = (a, f) => { told.push(f); setTimeout(() => f(user()), 0); return () => {}; };
export const getDoc = async d => { if (net() === 'broken' || net() === 'off' || ls.getItem('t_noplan')) throw new Error('unavailable'); return { exists: () => true, data: () => ({ plan: ls.getItem('t_plan') || 'pro', username: 'coach_x' }) }; };
export const getDocs = async d => {
  if (net() === 'broken') throw new Error('unavailable');
  const all = net() ? {} : await (await fetch('/t/' + d.path.split('/')[1])).json();
  if (window.__hold) await new Promise(r => { window.__go = r; });
  const docs = Object.keys(all).map(id => ({ id, data: () => all[id] }));
  return { docs, empty: !docs.length, metadata: { fromCache: net() === 'off' }, forEach: f => docs.forEach(f) };
};
export const setDoc = async (d, v) => { if (!d.path.startsWith('userPlays/')) return; await ready(); await fetch(url(d), { method: 'PUT', body: JSON.stringify(v) }); };
export const deleteDoc = async d => { await ready(); await fetch(url(d), { method: 'DELETE' }); };
export const signOut = async () => window.__signInAs(null);
const later = async () => ({});
export const signInWithPopup = later, setPersistence = later, updateProfile = later,
  createUserWithEmailAndPassword = later, signInWithEmailAndPassword = later, sendPasswordResetEmail = later;
export const getAdditionalUserInfo = none, browserLocalPersistence = {}, browserSessionPersistence = {};
export class GoogleAuthProvider { setCustomParameters() {} }
`;


const LIBRARY = require(path.join(ROOT, 'tactics-library.js'));
const SCREENS = { 'smallest phone': [320, 568], iPhone: [390, 664], iPad: [820, 1106], Duo: [951, 586], 'iPhone on its side': [750, 343], computer: [1366, 768] };
let browser, _n = 0;
const arrow = { type: 'arrow', color: '#fbbf24', lineWidth: 4, points: [[300, 300], [500, 200]] };
const spot = x => [{ team: 'blue', label: '1', pct: [x, 0.5] }, { team: 'red', label: '2', pct: [0.5, 0.4] }];
const play = (id, name, more) => ({ id, name, courtId: 'basketball_half', tags: '', notes: '', positions: 2, ts: id, objects: [arrow], tokens: spot(0.3), ...more });
const PLAYS = [play(11, 'Thumbs up'), play(13, 'Give and move', { phases: [0.3, 0.6, 0.45].map(x => ({ objects: [], tokens: spot(x) })) })];
const session = (id, name, plays = [{ kind: 'warmup', name: 'Warm-up', duration: 10 }]) => ({ id, name, ts: id, plays });
const MIX = session(9, 'Tuesday', [{ libraryId: 'basketball_pick_and_roll', duration: 10 }, { libraryId: 'basketball_flex', duration: 10 }, { tacticId: 13, duration: 5 }, { tacticId: 11, duration: 5 }]);
const KNOWN = { courtdraw_privacy_choice: JSON.stringify({ v: 1, choice: 'no', at: new Date().toISOString() }), cd_welcomed: '1', pwa_banner_dismissed: '1', cd_board_hint: '1', courtdraw_free_court: 'basketball_half' };
const inAccount = s => ({ id: 'session-' + s.id, ts: s.ts, data: 'session-' + JSON.stringify(s) });
const somebody = (...sessions) => { const who = 'coach' + ++_n; accounts[who] = Object.fromEntries(sessions.map(s => ['session-' + s.id, inAccount(s)])); return who; };
const sent = who => Object.keys(accounts[who]).filter(k => k.startsWith('session-')).sort();

// who: signed in, or a guest. plan: of the account.
async function open({ size = 'iPhone', who = null, plan = 'free', sessions = [], plays = PLAYS, storage = {}, address = '/app?court=basketball_half', theme = 'dark' } = {}) {
  const [width, height] = SCREENS[size], touch = size !== 'computer', key = who || 'guest';
  const ctx = await browser.newContext({ viewport: { width, height }, hasTouch: touch, isMobile: touch, serviceWorkers: 'block' });
  await ctx.route(u => u.origin !== BASE, r => r.abort());
  await ctx.route('https://www.gstatic.com/firebasejs/**', r => r.fulfill({ contentType: 'text/javascript', body: FIREBASE, headers: { 'access-control-allow-origin': '*' } }));
  await ctx.route(/\/(api|\.netlify\/functions)\//, r => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ plays: [], total: 0 }) }));
  await ctx.addInitScript(s => { if (localStorage.getItem('t_seeded')) return; for (const k in s) localStorage.setItem(k, s[k]); localStorage.setItem('t_seeded', '1'); },
    { ...KNOWN, courtdraw_theme: theme, [`courtdraw_tactics_${key}`]: JSON.stringify(plays), ...(sessions.length && { [`courtdraw_sessions_${key}`]: JSON.stringify(sessions) }), ...(who && { t_user: who, t_plan: plan }), ...storage });
  const page = await ctx.newPage(); page.setDefaultTimeout(10000); page.wrong = []; page.on('pageerror', e => page.wrong.push(e.message));
  await ready(page, address);
  return { ctx, page };
}
async function ready(page, address = '/app?court=basketball_half') {
  await page.goto(BASE + address); await page.waitForFunction(() => document.querySelector('.player-token') && window.__signInKnown); await page.waitForTimeout(250);
  await page.evaluate(() => { if (!window.events) { window.events = []; const g = gtag; gtag = (...a) => { if (a[0] === 'event') events.push([a[1], a[2]]); return g(...a); }; } });
}
const press = (page, q) => (typeof q === 'string' ? page.locator(q) : q)[page.viewportSize().width === 1366 ? 'click' : 'tap']();
const named = (page, name) => page.getByRole('button', { name });
const sessionsButton = async page => { await page.evaluate(() => document.getElementById('btn-sessions').click()); };
const building = page => page.locator('#modal-session.open.building').waitFor();
const names = page => page.evaluate(() => state.savedSessions.map(s => s.name));
const count = (page, name) => page.evaluate(n => events.filter(e => e[0] === n).map(e => e[1]), name);
const add = async (page, kind = 'warmup') => { if (await page.locator('.sb-more').isVisible()) await press(page, '.sb-more'); await press(page, `[data-kind="${kind}"]`); if (await page.locator('.sb-done').isVisible()) await press(page, '.sb-done'); };
const make = async (page, name) => { await sessionsButton(page); await building(page); await add(page); await page.fill('.sb-title', name); await press(page, '.sb-save'); await page.locator('#session-list-view').waitFor(); };
const LINE = 'You have your free training. With Pro you plan the whole season. €0 today.';
const clean = s => s.replace(/\s+/g, ' ').trim();
const closed = page => page.evaluate(() => document.querySelectorAll('.modal-backdrop.open').forEach(m => closeModal(m.id)));

const WELCOME = { cd_welcomed: '', courtdraw_free_court: '', cd_board_hint: '' };   // never here before
const VOLLEY = session(21, 'Serve and receive', [{ kind: 'warmup', name: 'Warm-up', duration: 10 }, { libraryId: 'volleyball_pass_set_hit', duration: 15 }]);
const opened = page => page.evaluate(() => [...document.querySelectorAll('.modal-backdrop.open, #community-library-modal.open, #watch-window.open')].map(m => m.id));
const line = page => page.evaluate(() => { const s = document.getElementById('board-strip'); return s.hidden ? '' : s.innerText.replace(/\s+/g, ' ').trim(); });
const waitLine = page => page.waitForFunction(() => { const s = document.getElementById('board-strip'); return !s.hidden && /^Your training/.test(s.innerText.trim()); });
const SIZES = ['smallest phone', 'iPhone', 'iPad', 'Duo', 'iPhone on its side', 'computer'];

// ── 1. Find it ──
test('the window Plays says at its top that a training can be made of them, and opens it on the sport of the list', async () => {
  for (const size of SIZES) for (const plan of ['guest', 'free', 'pro']) {
    const { ctx, page } = await open({ size, ...(plan !== 'guest' && { who: somebody(), plan }) }); await page.evaluate(() => openCommunityLibrary());
    await page.evaluate(() => { commLibState.sport = 'Volleyball'; renderCommunityGrid(); });
    const row = page.locator('#plays-to-session'); same(clean(await row.locator('> span').innerText()), `Plan a training with these plays.${plan === 'pro' ? '' : ' One is free.'}`, `${size} ${plan}`);
    const b = await row.locator('button').boundingBox(), r = await row.boundingBox(), [w, h] = SCREENS[size], first = await page.locator('.comm-card').first().boundingBox(); assert(b.height >= 44 && b.x >= 0 && b.x + b.width <= w && r.y + r.height <= first.y && first.y < h - 30, `${size} ${plan}: ${JSON.stringify([b, first])}`);
    await press(page, row.locator('button')); await building(page); same([await opened(page), await page.inputValue('.sb-sport')], [['modal-session'], 'Volleyball'], `${size} ${plan}`); same(page.wrong, [], 'errors'); await ctx.close();
  }
});
test('Training stands right after Plays, is seen without scrolling and covers nothing, on every size, with and without "New"', async () => {
  Object.assign(SCREENS, { 'small phone': [360, 640], 'large phone': [430, 932], 'small one on its side': [568, 320], 'iPad on its side': [1180, 820] });
  for (const size of [...SIZES, 'small phone', 'large phone', 'small one on its side', 'iPad on its side']) for (const plan of ['free', 'pro']) for (const news of [true, false]) {
    const { ctx, page } = await open({ size, who: somebody(), plan, address: '/app?court=basketball_half', storage: news ? {} : { cd_community_opened: '1', cd_sessions_opened: '1' } });
    const got = await page.evaluate(() => { const box = id => document.getElementById(id).getBoundingClientRect(), p = box('btn-pro-library'), s = box('btn-sessions'), c = box('court-name-chip'), h = box('app-header'), all = [...document.querySelectorAll('#app-header button, #court-name-chip')].filter(b => b.getClientRects().length).map(b => b.getBoundingClientRect());
      const hit = [s.left + 4, (s.left + s.right) / 2, s.right - 4].every(x => document.getElementById('btn-sessions').contains(document.elementFromPoint(x, s.top + s.height / 2)));
      return { next: s.left - p.right, same: Math.abs(s.top - p.top) < 1, in: s.right <= innerWidth && s.bottom <= h.bottom, hit, chip: c.width, out: all.filter(r => r.right > innerWidth + 0.5).length, high: getComputedStyle(document.getElementById('btn-sessions'), '::before').inset, says: document.getElementById('btn-sessions').getAttribute('aria-label') || document.getElementById('btn-sessions').innerText.trim(), word: document.getElementById('btn-sessions').innerText.trim().replace(/\s+/g, ' ') }; });
    assert(got.next >= 0 && got.next <= 9 && got.same && got.in && got.hit && got.chip >= 54 && !got.out && (size === 'small one on its side' ? /📅/ : /Training$/).test(got.word) && got.says.startsWith('Training'), `${size} ${plan} ${news}: ${JSON.stringify(got)}`); await ctx.close();
  }
});
test('the card about the sessions on the homepage leads to the planner, and from there to a training', async () => {
  for (const size of ['iPhone', 'computer']) { const { ctx, page } = await open({ size }); await page.goto(BASE + '/index.html'); const card = page.locator('.thing', { hasText: 'Plan a Training Session' }); await card.scrollIntoViewIfNeeded(); same(await card.locator('a').getAttribute('href'), '/training-session-planner/', 'the address');
    const b = await card.boundingBox(); await card.locator('img').click({ position: { x: 30, y: 40 }, trial: false, force: true }); await page.waitForURL(/\/training-session-planner\//); await page.locator('main .btn').first().click(); await page.waitForURL(/\/app/); await page.locator('#modal-session.open.building').waitFor(); assert(b.width > 200, 'the card'); await ctx.close(); }
});

// ── 2. Find it again ──
test('who has a training sees no first window: the court of its sport, and one line that opens it', async () => {
  for (const size of SIZES) for (const plan of ['guest', 'free', 'pro', 'not finished']) {
    const o = plan === 'not finished' ? { storage: { ...WELCOME, courtdraw_session_draft_guest: JSON.stringify({ id: null, name: '', target: 60, plays: VOLLEY.plays }) } } : { storage: WELCOME, sessions: [session(20, 'Older', [{ libraryId: 'football_give_and_go', duration: 10 }]), VOLLEY], ...(plan !== 'guest' && { who: somebody(), plan }) };
    const { ctx, page } = await open({ size, ...o, address: '/app' }); await waitLine(page); await page.waitForTimeout(700);
    same([await opened(page), await page.evaluate(() => state.courtId)], [[], 'volleyball'], `${size} ${plan}`); const open1 = plan === 'not finished' ? 'Your training is not finished yet. Open ✕' : 'Your training: Serve and receive Open ✕'; same(await line(page), open1, `${size} ${plan}`);
    const fits = await page.evaluate(() => { const s = document.getElementById('board-strip').getBoundingClientRect(), b = [...document.querySelectorAll('#board-strip > *')].map(e => e.getBoundingClientRect()); return b.every(r => r.left >= 0 && r.right <= innerWidth && r.top >= s.top - 1 && r.bottom <= s.bottom + 1); }); assert(fits, `${size}: the line is cut`);
    await press(page, page.locator('#board-strip > button').first()); await page.locator('#modal-session.open').waitFor(); if (plan === 'not finished') same(await page.locator('.sb-block').count(), 2, 'its blocks'); else same(await page.locator('.session-row-name').first().textContent(), 'Serve and receive', 'the list');
    await closed(page); await page.waitForTimeout(900); same(await line(page), '', 'after it was opened'); same(page.wrong, [], 'errors'); await ctx.close();
  }
});
test('the line goes with ✕ and with the first touch of the court, and comes back at the next visit', async () => {
  for (const way of ['x', 'touch']) { const { ctx, page } = await open({ storage: WELCOME, sessions: [VOLLEY], address: '/app' }); await waitLine(page);
    if (way === 'x') { same(await page.locator('#board-strip > button').last().getAttribute('aria-label'), 'Close', 'its name'); await press(page, page.locator('#board-strip > button').last()); } else { const b = await page.locator('#board-area').boundingBox(); await page.touchscreen.tap(b.x + b.width / 2, b.y + 12); }
    await page.waitForTimeout(700); assert(!/Your training/.test(await line(page)), `${way}: still there`); await ready(page, '/app'); await page.waitForTimeout(1200); assert(!/Your training/.test(await line(page)), `${way}: back after a reload`); same(await opened(page), [], `${way}: windows`);
    await page.evaluate(() => sessionStorage.clear()); await ready(page, '/app'); await waitLine(page); await ctx.close(); }
});
test('the line comes without an answer about the account too', async () => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 664 }, hasTouch: true, serviceWorkers: 'block' }); await ctx.route(u => u.origin !== BASE, r => r.abort());
  await ctx.addInitScript(s => { for (const k in s) localStorage.setItem(k, s[k]); }, { ...KNOWN, courtdraw_sessions_guest: JSON.stringify([VOLLEY]) });
  const page = await ctx.newPage(); await page.goto(BASE + '/app'); await waitLine(page); await press(page, page.locator('#board-strip > button').first()); await page.locator('.session-row').waitFor(); await ctx.close();
});
test('a long name fits, and a name with code in it is only words', async () => {
  for (const size of ['smallest phone', 'iPhone']) { const { ctx, page } = await open({ size, storage: WELCOME, sessions: [{ ...VOLLEY, name: 'Preparation for the tournament of the <b id="x">U14</b> team' }], address: '/app' }); await waitLine(page); same(await page.locator('#x').count(), 0, 'code'); const h = await page.evaluate(() => document.querySelector('.bs-words').offsetHeight); assert(h <= 38, `${size}: ${h}`); await ctx.close(); }
});
test('a link, a drawing, a chosen court and their free court come before the court of the training', async () => {
  for (const [what, o, court] of [['?court=', { address: '/app?court=padel' }, 'padel'], ['their free court', { storage: { ...WELCOME, courtdraw_free_court: 'handball' } }, 'handball'], ['a play', { address: '/app?play=rugby_loop_x' }, null]]) {
    const { ctx, page } = await open({ storage: WELCOME, sessions: [VOLLEY], address: '/app', ...o }); if (court) same(await page.evaluate(() => state.courtId), court, what); else { await page.waitForTimeout(1200); assert(!/Your training/.test(await line(page)), what); } await ctx.close(); }
  const { ctx, page } = await open({ storage: WELCOME, address: '/app' }); await page.waitForTimeout(900); same(await opened(page), ['modal-welcome'], 'who has none is welcomed as before'); await ctx.close();
});
test('a reload in the middle of building leads back to the window, with every block', async () => {
  for (const what of ['new', 'changed', 'not changed', 'empty']) for (const plan of ['guest', 'pro']) {
    const { ctx, page } = await open({ storage: { courtdraw_free_court: '' }, sessions: what === 'new' || what === 'empty' ? [] : [VOLLEY], ...(plan === 'pro' && { who: somebody(), plan }), address: '/app' });
    await page.evaluate(() => openSessionBuilder('plan')); await page.locator('#modal-session.open').waitFor(); if (/change/.test(what)) await press(page, '[title="Edit training"]'); else if (await page.locator('#modal-session.building').count() === 0) await press(page, named(page, 'New training')); await building(page);
    if (what === 'new' || what === 'changed') await add(page, 'game'); const n = await page.locator('.sb-block').count(); await ready(page, '/app'); await building(page); same([await page.locator('.sb-block').count(), await opened(page)], [n, ['modal-session']], `${what} ${plan}`);
    await closed(page); await ready(page, '/app'); await page.waitForTimeout(700); assert(!(await opened(page)).includes('modal-session'), `${what} ${plan}: it was closed`); same(page.wrong, [], 'errors'); await ctx.close();
  }
});

// ── 3. What moves ──
test('the list of the builder says what moves: free, with Pro, and nothing for who has Pro', async () => {
  for (const size of ['iPhone', 'iPad', 'computer']) for (const plan of ['guest', 'free', 'pro', 'club']) { const { ctx, page } = await open({ size, ...(plan !== 'guest' && { who: somebody(), plan }), address: '/app?court=basketball_half' }); await page.evaluate(() => openSessionBuilder('plan')); await page.locator('#modal-session.open').waitFor();   // its script is loaded first
    if (!await page.locator('#modal-session.building').count()) await press(page, named(page, 'New training')); await building(page); if (await page.locator('.sb-more').isVisible()) await press(page, '.sb-more');
    const got = await page.evaluate(() => [...document.querySelectorAll('.sb-play')].map(b => [b.entry.key, b.entry.t.id, b.querySelector('small i')?.textContent || '', b.getAttribute('aria-label')]));
    // His own say what My Saved Plays says beside them.
    const own = await page.evaluate(() => { renderLibrary(); const rows = [...document.querySelectorAll('#library-body .tactic-row')]; return Object.fromEntries([...state.savedTactics].reverse().map((t, i) => [t.id, rows[i].querySelector('.moves-mark')?.textContent || ''])); }); assert(Object.values(own).length && (/pro|club/.test(plan) || Object.values(own).some(Boolean)), 'no play of his own with steps');
    for (const [key, id, says, name] of got) { const should = /pro|club/.test(plan) ? '' : key === 'tacticId' ? own[id] : await page.evaluate(id => (!stepsOf(id).inApp ? '' : stepsOf(id).free ? 'Moves, free' : 'Moves with Pro'), id); same(says, should, `${size} ${plan} ${id}`); assert(!says || name.endsWith(says), name); }
    if (!/pro|club/.test(plan)) { same(got.filter(g => g[0] === 'libraryId' && g[2] === 'Moves, free').map(g => g[1]).sort(), ['basketball_give_and_go', 'basketball_pick_and_roll'], 'the free ones'); assert(got.some(g => g[2] === 'Moves with Pro'), 'none of Pro'); } const wide = await page.evaluate(() => [...document.querySelectorAll('.sb-play')].filter(b => b.scrollWidth > b.clientWidth + 1).length); same(wide, 0, 'too wide'); await ctx.close(); }
});

// ── 4. Messages over a window ──
test('"saved", "deleted" and "link copied" are read over the open window, and said inside it', async () => {
  for (const size of SIZES) { const { ctx, page } = await open({ size }); page.on('dialog', d => d.accept()); await page.evaluate(() => { navigator.share = undefined; navigator.clipboard.writeText = async () => {}; });
    const said = async words => { await page.waitForFunction(w => document.getElementById('toast-say').textContent.includes(w), words); const r = await page.evaluate(() => { const t = document.getElementById('toast'), b = t.getBoundingClientRect(), z = Number(getComputedStyle(t).zIndex), over = [...document.querySelectorAll(WINDOWS)].filter(isOpen).every(w => z > (Number(getComputedStyle(w).zIndex) || 0)); return { over, in: b.left >= 0 && b.right <= innerWidth && b.top >= 0 && b.bottom <= innerHeight, show: t.classList.contains('show'), inside: !!document.getElementById('toast-say').closest('#modal-session.open'), once: t.getAttribute('aria-live') }; }); same(r, { over: true, in: true, show: true, inside: true, once: 'off' }, `${size}: ${words}`); };
    await make(page, 'Monday'); await said('"Monday" saved!'); await page.waitForFunction(() => window.sessionShare); await page.waitForTimeout(300); await press(page, '[title="Share by link"]'); await said('Link copied'); await press(page, '[title="Delete training"]'); await said('Training deleted.');
    await closed(page); await page.evaluate(() => showToast('On the board')); same(await page.evaluate(() => [document.getElementById('toast').getAttribute('aria-live'), document.getElementById('toast-say').textContent]), ['polite', ''], 'without a window'); await ctx.close(); }
});

// ── 5. Words ──
test('the words of the free training are true for a guest, with an account and with Pro', async () => {
  for (const [plan, first, kept] of [['guest', 'Your first training is free, no account needed.', 1], ['free', 'Your first training is free.', 1], ['pro', '', 0]]) { const { ctx, page } = await open(plan === 'guest' ? {} : { who: somebody(), plan });
    await page.evaluate(() => openSessionBuilder('plan')); if (plan === 'pro') await press(page, named(page, 'New training')); await building(page); const p = page.locator('.sb-none p'); same(await p.count() ? await p.textContent() : '', first, plan); await add(page); await press(page, '.sb-save'); await page.locator('.session-row').waitFor();
    same(await page.locator('.session-free').allTextContents(), kept ? ['Your free training. Change it as often as you like. It is kept on this device.'] : [], `${plan}: the list`); await ctx.close(); }
});

// ── 6. The end for who got one by link ──
const linkOf = async s => { const { ctx, page } = await open({ sessions: [s] }); await page.evaluate(() => openSessionBuilder()); await page.waitForFunction(() => window.sessionShare && document.querySelector('[title="Share by link"]')); await page.evaluate(() => { navigator.share = undefined; navigator.clipboard.writeText = async t => { window.__link = t; }; }); await page.waitForTimeout(300); await page.locator('[title="Share by link"]').click(); await page.waitForFunction(() => window.__link); const l = await page.evaluate(() => window.__link); await ctx.close(); return new URL(l).hash; };
const toEnd = async page => { await page.locator('.sc-start').click(); await page.locator('#session-run.open').waitFor(); for (let i = 0; i < 6 && !await page.locator('.sr-done').count(); i++) { await page.locator('.sr-next').click(); await page.waitForTimeout(150); } };
test('who got a training can make one of their own at its end, empty and in the same sport', async () => {
  const hash = await linkOf(VOLLEY);
  for (const size of SIZES) for (const plan of ['guest', 'pro']) { const ctx0 = await open({ size, storage: WELCOME, address: '/app' + hash, ...(plan === 'pro' && { who: somebody(session(5, 'Mine')), plan }) }), { ctx, page } = ctx0; await page.locator('#session-cover.open').waitFor(); await toEnd(page);
    const b = page.locator('.sr-bar.makes .sr-next'), c = page.locator('.sr-close'); same(await c.textContent(), 'Close', 'the quiet one'); same(await b.locator('span').textContent(), plan === 'pro' ? 'Make your own training' : 'Make your own training, free', `${size} ${plan}`); const r = await b.boundingBox(), [w, h] = SCREENS[size]; assert(r.height >= 44 && r.x >= 0 && r.x + r.width <= w && r.y >= 0 && r.y + r.height <= h, `${size}: ${JSON.stringify(r)}`);
    const q = await c.boundingBox(), back = await page.locator('.sr-back').boundingBox(); assert(q.height >= 44 && q.x >= 0 && q.y + q.height <= h && q.width * q.height < r.width * r.height && back.height >= 44 && await page.evaluate(() => [...document.querySelectorAll('.sr-bar button')].every(e => e.scrollWidth <= e.clientWidth && e.scrollHeight <= e.clientHeight + 1)), `${size}: Close ${JSON.stringify([q, back, r])}`); same(await b.evaluate(e => getComputedStyle(e).backgroundColor), 'rgb(255, 255, 255)', 'white');
    await press(page, b); await building(page); await page.waitForTimeout(400); same([await page.locator('.sb-block').count(), await page.inputValue('.sb-sport'), await page.locator('#session-run.open, #session-cover.open').count(), await opened(page), await page.evaluate(() => state.courtId)], [0, 'Volleyball', 0, ['modal-session'], 'volleyball'], `${size} ${plan}: after it`); same(page.wrong, [], 'errors'); await ctx.close(); }
});
test('Close at that end goes back to the training, Back to its last block, and the next start has its usual buttons', async () => {
  const { ctx, page } = await open({ storage: WELCOME, address: '/app' + await linkOf(VOLLEY) }); await page.locator('#session-cover.open').waitFor(); await toEnd(page); await press(page, '.sr-back'); await page.waitForTimeout(150); same([await page.locator('.sr-bar.makes').count(), await page.textContent('.sr-next span')], [0, 'Finish'], 'back'); await press(page, '.sr-next'); await page.waitForTimeout(150);
  await press(page, '.sr-close'); await page.waitForTimeout(400); same([await page.locator('#session-run.open').count(), await page.locator('#session-cover.open').count(), await opened(page)], [0, 1, []], 'closed'); await page.locator('.sc-start').click(); await page.locator('#session-run.open').waitFor(); same([await page.locator('.sr-close').isVisible(), await page.textContent('.sr-next span')], [false, 'Next'], 'again'); same(page.wrong, [], 'errors'); await ctx.close();
});
test('closing leads to the court of that sport; who has a free training already is not promised another', async () => {
  const hash = await linkOf(VOLLEY);
  { const { ctx, page } = await open({ storage: WELCOME, address: '/app' + hash }); await page.locator('.sc-close').click(); await page.waitForFunction(() => state.courtId === 'volleyball'); await page.waitForTimeout(900); same(await opened(page), [], 'windows'); await ctx.close(); }
  { const { ctx, page } = await open({ storage: { ...WELCOME, courtdraw_free_court: 'padel' }, address: '/app' + hash }); await page.locator('.sc-close').click(); await page.waitForTimeout(600); same(await page.evaluate(() => state.courtId), 'padel', 'their own court stays'); await ctx.close(); }
  { const { ctx, page } = await open({ sessions: [session(7, 'Mine')], address: '/app' + hash }); await page.locator('#session-cover.open').waitFor(); await toEnd(page); same(await page.locator('.sr-bar.makes').count(), 0, 'a second one'); await ctx.close(); }
  { const { ctx, page } = await open({ sessions: [VOLLEY] }); await page.evaluate(() => openSessionBuilder()); await page.waitForFunction(() => window.sessionRun); await page.locator('.sb-start').click(); await page.locator('#session-run.open').waitFor(); for (let i = 0; i < 2; i++) { await page.locator('.sr-next').click(); await page.waitForTimeout(150); } same(await page.locator('.sr-bar.makes').count(), 0, 'the coach himself'); await ctx.close(); }
});

// ── 7. Nothing was drawn: nothing comes back ──
test('a training by link, closed, nothing drawn: the next visit does not say that a board is back', async () => {
  const hash = await linkOf(VOLLEY);
  for (const wait of [0, 900]) { const { ctx, page } = await open({ storage: WELCOME, address: '/app' + hash }); await page.locator('.sc-close').click(); if (wait) await page.waitForTimeout(wait); await page.goto('about:blank');
    await page.goto(BASE + '/app'); await page.waitForFunction(() => document.querySelector('.player-token')); await page.waitForTimeout(900); same([await page.evaluate(() => /is back/.test(document.getElementById('toast').textContent)), await page.evaluate(() => Object.keys(localStorage).filter(k => k.startsWith(BOARD_DRAFT_KEY)).length), await page.evaluate(() => boardIsUntouched())], [false, 0, true], `after ${wait}`); await ctx.close(); }
  // The court of the last training at the start, and nothing drawn on it.
  const { ctx, page } = await open({ sessions: [VOLLEY], storage: WELCOME, address: '/app' }); same(await page.evaluate(() => state.courtId), 'volleyball', 'its court'); for (let i = 0; i < 2; i++) { await page.goto('about:blank'); await page.goto(BASE + '/app'); await page.waitForFunction(() => document.querySelector('.player-token')); await page.waitForTimeout(600); same(await page.evaluate(() => [/is back/.test(document.getElementById('toast').textContent), Object.keys(localStorage).filter(k => k.startsWith(BOARD_DRAFT_KEY)).length]), [false, 0], `visit ${i + 2}`); } await ctx.close();
});
test('a link that did not open says so, also when a drawing comes back', async () => {
  const hash = await linkOf(VOLLEY), { ctx, page } = await open({ storage: { ...WELCOME, courtdraw_free_court: 'basketball_half' } });
  await page.evaluate(() => { switchCourt('basketball_half'); }); await page.waitForTimeout(500); await page.evaluate(() => { state.objects.push({ type: 'arrow', x1: .3, y1: .3, x2: .6, y2: .6, color: '#fff', width: 3 }); saveCurrentPhase(); saveBoardDraft(); }); await page.goto('about:blank');
  await page.goto(BASE + '/app' + hash.slice(0, 80)); await page.waitForFunction(() => state.objects.length === 1); await page.waitForTimeout(900); same(await page.evaluate(() => [document.getElementById('toast').classList.contains('show'), /did not open/.test(document.getElementById('toast').textContent)]), [true, true], await page.textContent('#toast')); await ctx.close();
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
