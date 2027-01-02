// A play goes from its page into a training, a running training goes on after the browser was
// closed, and an unfinished one keeps the name of its day. Nothing a coach has is replaced.
//
// The real app in Chromium and WebKit, Firebase replaced by a stub with accounts.
//
// Run: node tests/play-into-training.mjs [part of a test name]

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

const { PLAY_PAGES, addressOf } = require(path.join(ROOT, 'scripts/play-pages-data.js'));
const byId = id => LIBRARY.find(p => p.id === id);
const BREAK = 'handball_fast_break', HORNS = LIBRARY.find(p => /^basketball_horns/.test(p.id)).id;
const into = (...ids) => `/app?training=1&add=${ids.join(',')}`;
const blocks = page => page.locator('.sb-block .sb-name').evaluateAll(l => l.map(e => e.value ?? e.textContent));
const stored = (page, key = 'guest') => page.evaluate(k => localStorage.getItem('courtdraw_sessions_' + k), key);
const HANDS = session(31, 'Monday', [{ kind: 'warmup', name: 'Warm-up', duration: 10 }, { libraryId: 'handball_parallel_attack', duration: 15 }]);
const toast = page => page.evaluate(() => document.getElementById('toast').classList.contains('show') ? document.getElementById('toast').textContent.trim() : '');

// ── 1. From the address ──
test('a new coach gets a training with this play in it, in its sport, and nothing stands before it', async () => {
  for (const size of SIZES) { const { ctx, page } = await open({ size, storage: WELCOME, plays: [], address: into(BREAK) }); await building(page); await page.waitForTimeout(900);
    same([await blocks(page), await page.inputValue('.sb-sport'), await opened(page), await page.evaluate(() => location.pathname + location.search)], [[byId(BREAK).name], byId(BREAK).sport, ['modal-session'], '/app'], size);
    const b = await page.locator('.sb-block').boundingBox(); assert(b.y >= 0 && b.y + b.height <= SCREENS[size][1], `${size}: the block is not in sight`); same(page.wrong, [], 'errors');
    if (size === 'iPhone') { await ready(page, '/app'); await building(page); same(await blocks(page), [byId(BREAK).name], 'after a reload'); await press(page, '.sb-save'); await page.locator('#session-list-view').waitFor(); same(JSON.parse(await stored(page)).map(s => s.plays), [[{ libraryId: BREAK, duration: 10 }]], 'saved'); await closed(page); same(await page.evaluate(() => state.courtId), byId(BREAK).courtId, 'the court under it'); }
    await ctx.close(); }
});
test('it goes into the free training of the same sport, at its end, and what was there stays', async () => {
  for (const who of [null, somebody()]) { const { ctx, page } = await open({ who, sessions: [HANDS], address: into(BREAK) }); await building(page);
    same([await blocks(page), await page.inputValue('.sb-title')], [['Warm-up', byId('handball_parallel_attack').name, byId(BREAK).name], 'Monday'], 'the blocks'); await page.waitForFunction(() => document.getElementById('toast').classList.contains('show')); same(await toast(page), `“${byId(BREAK).name}” is in your training.`, 'said');
    same(JSON.parse(await stored(page, who || 'guest')).length, 1, 'how many'); await press(page, '.sb-save'); await page.locator('#session-list-view').waitFor(); const [s] = JSON.parse(await stored(page, who || 'guest')); same([s.id, s.name, s.plays.length], [31, 'Monday', 3], 'saved');
    await ready(page, into(BREAK)); await building(page); same((await blocks(page)).length, 3, 'twice'); await ctx.close(); }
});
test('it goes into the training that is not finished', async () => {
  const draft = { id: null, name: '', target: 60, plays: HANDS.plays }, { ctx, page } = await open({ storage: { courtdraw_session_draft_guest: JSON.stringify(draft) }, address: into(BREAK) }); await building(page); same((await blocks(page)).length, 3, 'the blocks'); same(JSON.parse(await page.evaluate(() => localStorage.getItem('courtdraw_session_draft_guest'))).plays.length, 3, 'kept'); await ctx.close();
  const o = await open(); await sessionsButton(o.page); await building(o.page); await o.page.fill('.sb-title', 'Friday U12'); await ready(o.page, into(BREAK)); await building(o.page); same([await o.page.inputValue('.sb-title'), await blocks(o.page)], ['Friday U12', [byId(BREAK).name]], 'only its name was there'); await o.ctx.close();
});
// The example, run to its end, open as a copy.
const copyOfExample = async page => { await press(page, named(page, 'Try an example')); await page.locator('#session-run.open').waitFor(); for (let i = 0; i < 5; i++) { const at = await page.textContent('.sr-at'); await press(page, '.sr-next'); if (i < 4) await page.waitForFunction(a => document.querySelector('.sr-at').textContent !== a, at); } await building(page); await page.locator('.sb-copy').waitFor(); };
test('it goes into the copy of the example: no block and no name is lost, and the example stays as it is', async () => {
  const FLEX = 'basketball_flex', example = page => page.evaluate(() => JSON.stringify(sessionExample().plays)), told = page => page.evaluate(() => ({ blocks: [...document.querySelectorAll('.sb-block')].map(b => [b.querySelector('.sb-name').value ?? b.querySelector('.sb-name').textContent, b.querySelector('.sb-min').value, b.querySelector('.sb-note')?.value || '']), name: document.querySelector('.sb-title').value, target: document.querySelector('.sb-target').value, copy: !document.querySelector('.sb-copy').hidden }));
  for (const size of ['iPhone', 'computer']) for (const changed of [false, true]) { const what = `${size}, ${changed ? 'changed' : 'as it came'}`, { ctx, page } = await open({ size }); await sessionsButton(page); await building(page); await page.fill('.sb-title', 'Friday U12'); await copyOfExample(page);
    const made = await example(page); if (changed) await page.locator('.sb-note').first().fill('With the ball'); const was = await told(page); same([was.blocks.length, was.name, was.copy], [4, 'Friday U12', !changed], `${what}: the copy`);
    if (!changed) { await ready(page, '/app?court=basketball_half'); await building(page); same(await told(page), was, `${what}: after a reload`); }
    await page.goto(BASE + addressOf(PLAY_PAGES.find(p => p.id === FLEX))); await press(page, 'main a[href*="training=1"]'); await page.waitForURL(/\/app/); await building(page); await page.waitForFunction(() => document.getElementById('toast').classList.contains('show'));
    same([await told(page), await toast(page)], [{ ...was, blocks: [...was.blocks, [byId(FLEX).name, '10', '']], copy: false }, `“${byId(FLEX).name}” is in your training.`], `${what}: the play came`);
    await page.evaluate(() => switchCourt('basketball_half')); same(await example(page), made, `${what}: the example`); await press(page, '.sb-save'); await page.locator('#session-list-view').waitFor(); same(JSON.parse(await stored(page)).map(s => [s.name, s.plays.length]), [['Friday U12', 5]], `${what}: saved`); same(page.wrong, [], 'errors'); await ctx.close(); }
  const { ctx, page } = await open(); await sessionsButton(page); await building(page); await copyOfExample(page); const was = await told(page); await ready(page, into(BREAK)); await building(page); await page.waitForFunction(() => document.getElementById('toast').classList.contains('show')); same([await told(page), await toast(page)], [was, `Save this training first. Then “${byId(BREAK).name}” can go into a new one.`], 'a play of another sport'); await ctx.close();
});
test('another sport or no room: the usual window about a second training, and nothing is changed', async () => {
  const full = session(32, 'Full', Array.from({ length: 20 }, () => HANDS.plays[1]));
  for (const [what, id, s] of [['another sport', HORNS, HANDS], ['no room', BREAK, full]]) { const { ctx, page } = await open({ sessions: [s], address: into(id) }); await page.waitForFunction(() => document.querySelector('.modal-backdrop.open')); await page.waitForTimeout(500);
    const was = await opened(page); await closed(page); await page.evaluate(() => showFeaturePreview('session')); same(was, await opened(page), what); same([JSON.parse(await stored(page)), await page.evaluate(() => localStorage.getItem('courtdraw_session_draft_guest'))], [[s], null], `${what}: what is kept`); same(page.wrong, [], 'errors'); await ctx.close(); }
});
test('with Pro it is a new training; one that is not finished stays and is opened', async () => {
  const who = somebody(HANDS); let o = await open({ who, plan: 'pro', sessions: [HANDS], address: into(BREAK) }); await building(o.page); same([await blocks(o.page), await o.page.inputValue('.sb-title')], [[byId(BREAK).name], ''], 'new'); await o.ctx.close();
  const him = somebody(HANDS); o = await open({ who: him, plan: 'pro', sessions: [HANDS], storage: { [`courtdraw_session_draft_${him}`]: JSON.stringify({ id: null, name: 'Half', target: 60, plays: HANDS.plays }) }, address: into(HORNS) }); await building(o.page);
  same([(await blocks(o.page)).length, await o.page.inputValue('.sb-title')], [2, 'Half'], 'the unfinished one'); await o.page.waitForFunction(() => document.getElementById('toast').classList.contains('show')); same(await toast(o.page), `Save this training first. Then “${byId(HORNS).name}” can go into a new one.`, 'said'); await o.ctx.close();
});
test('several plays go in together; one we do not have opens an empty training', async () => {
  let o = await open({ storage: WELCOME, address: into('volleyball_pass_set_hit', 'volleyball_quick_middle', 'nothing') }); await building(o.page); same(await blocks(o.page), ['volleyball_pass_set_hit', 'volleyball_quick_middle'].map(id => byId(id).name), 'two'); await o.ctx.close();
  o = await open({ storage: WELCOME, address: into('nothing') }); await building(o.page); same([await blocks(o.page), o.page.wrong], [[], []], 'none'); await o.ctx.close();
});

// ── 2. From the pages ──
test('every play has the line, once, with its own play', async () => {
  const found = LIBRARY.map(p => { const page = PLAY_PAGES.find(q => q.id === p.id); const html = fs.readFileSync(path.join(ROOT, addressOf(page), 'index.html'), 'utf8'); return [p.id, [...html.matchAll(/<a [^>]*href="\/app\?training=1&(?:amp;)?add=([^"&]+)"[^>]*>([\s\S]*?)<\/a>/g)].map(m => [m[1], m[2].replace(/<[^>]*>/g, '').trim()])]; });
  same(found.filter(([id, l]) => JSON.stringify(l) !== JSON.stringify([[id, 'Put this play into a training, free']])), [], 'pages');
});
test('the line opens the training from a free page, a Pro page and a page of rotations, is counted, and fits', async () => {
  for (const size of SIZES) for (const id of [BREAK, HORNS, 'volleyball_51_rotation']) { const { ctx, page } = await open({ size, storage: WELCOME }); await page.goto(BASE + addressOf(PLAY_PAGES.find(p => p.id === id))); const a = page.locator('main a[href*="training=1"]');
    await page.evaluate(() => { window.gtag = (...x) => { if (x[1] === 'button_use') sessionStorage.setItem('t_told', JSON.stringify(x)); }; }); await a.scrollIntoViewIfNeeded(); const b = await a.boundingBox(); assert(b.height >= 44 && b.x >= 0 && b.x + b.width <= SCREENS[size][0], `${size} ${id}: ${JSON.stringify(b)}`);
    await press(page, a); await page.waitForURL(/\/app/); await building(page); same([await blocks(page), JSON.parse(await page.evaluate(() => sessionStorage.getItem('t_told')))], [[byId(id).name], ['event', 'button_use', { button: 'play_to_training', play_id: id }]], `${size} ${id}`); await ctx.close(); }
});

// ── 3. One message at a time ──
test('no Match Day card on a visit that has the line about their training', async () => {
  const KEY = fs.readFileSync(path.join(ROOT, 'courtdraw-app.html'), 'utf8').match(/const VISIT_KEY = '([^']+)'/)[1];
  for (const mine of [false, true]) { const { ctx, page } = await open({ sessions: mine ? [session(51, 'Hoops', [{ libraryId: 'basketball_flex', duration: 10 }])] : [], storage: { [KEY]: JSON.stringify({ n: 4, seen: Date.now() - 864e5 }) }, address: '/app' }); if (mine) await waitLine(page); await page.waitForTimeout(1500); const card = () => page.locator('#mc-card.show').count();
    same(await card(), mine ? 0 : 1, `training ${mine}`); if (mine) { await press(page, page.locator('#board-strip > button').last()); await page.evaluate(() => switchCourt('football_half')); await page.waitForTimeout(600); same(await card(), 0, 'on another court'); await ready(page, '/app'); await page.waitForTimeout(1200); same(await card(), 0, 'after a reload'); } await ctx.close(); }
});

// ── 4. On court again ──
const THREE = session(41, 'Thursday practice', [{ kind: 'warmup', name: 'Warm-up', duration: 10 }, { libraryId: 'volleyball_pass_set_hit', duration: 15 }, { kind: 'game', name: 'Game', duration: 10 }]);
const run = (at, t = Date.now(), more) => JSON.stringify({ id: 41, ts: 41, at, spent: [600000, 60000], since: null, t, ...more });
test('a training that was running goes on from the line and from its button in the list', async () => {
  for (const size of SIZES) { const { ctx, page } = await open({ size, storage: WELCOME, sessions: [THREE], address: '/app' }); await waitLine(page); await page.evaluate(r => localStorage.setItem('courtdraw_session_run_guest', r), run(1)); await page.evaluate(() => sessionStorage.clear()); await ready(page, '/app'); await waitLine(page);
    const go = page.locator('#board-strip > button').first(); same(await go.textContent(), 'Go on at block 2 of 3', `${size}: the button`); const fits = await page.evaluate(() => { const s = document.getElementById('board-strip').getBoundingClientRect(); return [...document.querySelectorAll('#board-strip > *')].every(e => { const r = e.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && r.top >= s.top - 1 && r.bottom <= s.bottom + 1; }); }); assert(fits, `${size}: the line is cut`);
    await press(page, go); await page.locator('#session-run.open').waitFor(); await page.waitForFunction(() => document.querySelector('.sr-at').textContent.trim()); assert(/2/.test(await page.textContent('.sr-at')), `${size}: ${await page.textContent('.sr-at')}`);
    await press(page, '.sr-exit'); await sessionsButton(page); await page.locator('.sb-start').waitFor(); const start = page.locator('.sb-start'); same(await start.textContent(), '▶ Go on at block 2 of 3', `${size}: the list`); const b = await start.boundingBox(), inside = await start.evaluate(e => e.scrollWidth <= e.clientWidth); assert(b.x >= 0 && b.x + b.width <= SCREENS[size][0] && inside, `${size}: ${JSON.stringify(b)}`);
    await press(page, start); await page.locator('#session-run.open').waitFor(); assert(/2/.test(await page.textContent('.sr-at')), 'from the list'); same(page.wrong, [], 'errors'); await ctx.close(); }
});
test('it is an ordinary training again at its first block, after hours, after a change and at its end', async () => {
  for (const [what, r] of [['first block', run(0)], ['yesterday', run(1, Date.now() - 864e5)], ['changed since', run(1, Date.now(), { ts: 40 })]]) { const { ctx, page } = await open({ storage: { ...WELCOME, courtdraw_session_run_guest: r }, sessions: [THREE], address: '/app' }); await waitLine(page); same(await page.locator('#board-strip > button').first().textContent(), 'Open', what); await press(page, page.locator('#board-strip > button').first()); await page.locator('.sb-start').waitFor(); same(await page.locator('.sb-start').textContent(), '▶ Start', what); await ctx.close(); }
  const { ctx, page } = await open({ storage: { courtdraw_session_run_guest: run(2) }, sessions: [THREE] }); await sessionsButton(page); await press(page, '.sb-start'); await page.locator('#session-run.open').waitFor(); await press(page, '.sr-next'); await press(page, '.sr-next'); await sessionsButton(page); await page.locator('.sb-start').waitFor(); same(await page.locator('.sb-start').textContent(), '▶ Start', 'at its end'); await ctx.close();
});

// ── 5. The name of its day ──
test('an unfinished training keeps the name of the day it was begun', async () => {
  const day = d => new Date(d).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' }), { ctx, page } = await open(); await sessionsButton(page); await building(page); await add(page); const begun = await page.getAttribute('.sb-title', 'placeholder'); same(begun, day(Date.now()), 'today');
  await page.clock.setFixedTime(Date.now() + 3 * 864e5); await ready(page, '/app'); await building(page); same(await page.getAttribute('.sb-title', 'placeholder'), begun, 'three days later'); await press(page, '.sb-save'); await page.locator('#session-list-view').waitFor(); same(JSON.parse(await stored(page))[0].name, begun, 'saved'); same('day' in JSON.parse(await stored(page))[0], false, 'nothing more is kept'); await ctx.close();
});
test('nothing added, nothing kept: an empty new training leaves no draft', async () => {
  const { ctx, page } = await open(); await sessionsButton(page); await building(page); await add(page); await press(page, '.sb-out'); same(await page.evaluate(() => localStorage.getItem('courtdraw_session_draft_guest')), null, 'draft'); await ctx.close();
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
