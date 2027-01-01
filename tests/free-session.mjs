// One training session is free: a coach without Pro builds it, changes it, starts it, prints
// it and sends it, with and without an account. What Pro adds: a second one, every play
// moving in it, own plays in steps, and the same sessions on every device.
//
// The real app in Chromium and WebKit, Firebase replaced by a stub with accounts.
//
// Run: node tests/free-session.mjs [part of a test name]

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

// ── The first one ──
test('without Pro and without an account, both ways in open an empty session', async () => {
  for (const way of ['btn-sessions', 'library-to-session']) for (const size of ['iPhone', 'computer']) {
    const { ctx, page } = await open({ size }); await page.evaluate(w => document.getElementById(w).click(), way); await building(page);
    same([await page.locator('.sb-block').count(), await page.locator('#modal-feature-preview.open, #modal-paywall.open').count(), await page.locator('#library-to-session .pro-mark').count()], [0, 0, 0], `${size}, ${way}`); same(page.wrong, [], 'errors'); await ctx.close();
  }
});
test('the link ?sessions=1 opens them for everybody, and no other window before or above', async () => {
  const first = { cd_welcomed: '', courtdraw_free_court: '' };   // never here before: the welcome window would come
  for (const [what, o] of Object.entries({ 'never here before': { storage: first }, 'on the computer': { storage: first, size: 'computer' }, guest: {}, 'who has one': { sessions: [session(1, 'Monday')] }, 'signed in, free': { who: somebody() }, 'the plan cannot be read': { who: somebody(), storage: { t_net: 'broken' } }, 'with Pro': { who: somebody(session(2, 'Tuesday')), plan: 'pro' } })) {
    const { ctx, page } = await open({ ...o, address: '/courtdraw-app.html?sessions=1' }); await page.locator('#modal-session.open').waitFor(); await page.waitForTimeout(900);
    same(await page.evaluate(() => [...document.querySelectorAll('.modal-backdrop.open, .modal.open, #modal-welcome.open')].map(m => m.id)), ['modal-session'], `${what}: windows`); same(await page.locator('#modal-session.building').count(), o.sessions || o.plan ? 0 : 1, `${what}: a new one`);
    same(new URL(page.url()).search, '', `${what}: the address`); same(page.wrong, [], `${what}: errors`); await closed(page); await page.waitForTimeout(300); same(await page.locator('.modal-backdrop.open').count(), 0, `${what}: after it`); await ctx.close();
  }
});
test('the link ?sessions=1 works without an answer about the account', async () => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 664 }, serviceWorkers: 'block' }); await ctx.route(u => u.origin !== BASE, r => r.abort());
  await ctx.addInitScript(s => { for (const k in s) localStorage.setItem(k, s[k]); }, KNOWN);
  const page = await ctx.newPage(); await page.goto(BASE + '/app?sessions=1'); await page.locator('#modal-session.open.building').waitFor({ timeout: 8000 }); await ctx.close();
});
test('it is saved on this device, and is there at the next visit', async () => {
  const { ctx, page } = await open(); await make(page, 'Monday U12'); same(await names(page), ['Monday U12'], 'now'); await ready(page); same(await names(page), ['Monday U12'], 'the next visit');
  await sessionsButton(page); await page.locator('.session-row').waitFor(); same(await page.locator('.session-row-name').allTextContents(), ['Monday U12'], 'the list'); same(page.wrong, [], 'errors'); await ctx.close();
});
test('it can be changed, as often as they like', async () => {
  const { ctx, page } = await open({ sessions: [session(1, 'Monday')] });
  for (const name of ['Tuesday', 'Wednesday', 'Thursday']) { await sessionsButton(page); await press(page, '[title="Edit training"]'); await building(page); await add(page, 'game'); await page.fill('.sb-title', name); await press(page, '.sb-save'); await page.locator('#session-list-view').waitFor(); same(await names(page), [name], 'changed'); await closed(page); }
  same(await page.evaluate(() => state.savedSessions[0].plays.length), 4, 'blocks'); same(await page.locator('#modal-paywall.open').count(), 0, 'asked to pay'); await ctx.close();
});
test('after it was deleted there is room for another one', async () => {
  const { ctx, page } = await open({ sessions: [session(1, 'Monday')] }); page.on('dialog', d => d.accept()); await sessionsButton(page); await press(page, '[title="Delete training"]'); same(await names(page), [], 'gone');
  await press(page, named(page, 'New training')); await building(page); await add(page); await press(page, '.sb-save'); await page.locator('#session-list-view').waitFor(); same((await names(page)).length, 1, 'the new one'); await ctx.close();
});

// ── The second one ──
test('a second one: the preview window with the line, one button, and behind it the prices with the same line', async () => {
  for (const size of Object.keys(SCREENS)) for (const theme of ['dark', 'light']) {
    const { ctx, page } = await open({ size, theme, sessions: [session(1, 'Monday')] }); await sessionsButton(page); await page.locator('.session-row').waitFor(); assert(await page.locator('#session-list-view .pro-mark').isVisible(), 'the button does not say Pro');
    await press(page, named(page, /New training/)); await page.locator('#modal-feature-preview.open').waitFor(); await page.waitForFunction(() => document.querySelector('#fp-play svg')); await page.waitForTimeout(300);
    assert(clean(await page.textContent('#fp-desc')).startsWith('You have your free training. With Pro you plan the whole season'), 'the line'); same(await page.locator('#modal-feature-preview button:visible:not(.fp-play):not(.modal-close)').allInnerTexts(), ['See pricing →'], `${size}: buttons`);
    same(await page.evaluate(() => { const b = document.querySelector('#fp-cta').getBoundingClientRect(), f = document.querySelector('.fp-body'); return [b.bottom <= innerHeight && b.height >= 43.5, f.scrollHeight <= f.clientHeight + 1]; }), [true, true], `${size}: it fits`);
    await press(page, '#fp-cta'); await page.locator('#modal-paywall.open').waitFor(); same(clean(await page.innerText('#paywall-reason')), LINE, 'the prices'); same((await count(page, 'paywall_shown')).map(e => e.source), ['feature:session'], 'source'); same(await names(page), ['Monday'], 'the first one'); same(page.wrong, [], 'errors'); await ctx.close();
  }
});
test('a second one that was begun in time is not saved without Pro, and not lost either', async () => {
  const draft = { id: null, name: 'Friday', target: 60, plays: [{ kind: 'game', name: 'Game', duration: 15 }] };
  const { ctx, page } = await open({ sessions: [session(1, 'Monday')], storage: { courtdraw_session_draft_guest: JSON.stringify(draft) } }); await sessionsButton(page); await building(page); await press(page, '.sb-save'); await page.locator('#modal-paywall.open').waitFor();
  same([clean(await page.innerText('#paywall-reason')), (await count(page, 'paywall_shown')).map(e => e.source), await names(page)], [LINE, ['session_second'], ['Monday']], 'asked'); await press(page, '#modal-paywall .modal-close'); await building(page); same(await page.inputValue('.sb-title'), 'Friday', 'it is still there');
  await page.evaluate(() => { state.isPro = true; }); await press(page, '.sb-save'); await page.locator('#session-list-view').waitFor(); same(await names(page), ['Monday', 'Friday'], 'with Pro'); await ctx.close();
});
test('somebody whose Pro ended reads, starts and changes every session they have', async () => {
  const many = [session(1, 'Monday'), session(2, 'Tuesday'), session(3, 'Friday')]; const { ctx, page } = await open({ who: somebody(...many) }); await sessionsButton(page); await page.locator('.session-row').first().waitFor();
  same(await page.locator('.session-row-name').allTextContents(), ['Friday', 'Tuesday', 'Monday'], 'the list'); await press(page, page.locator('[title="Edit training"]').nth(1)); await building(page); await add(page, 'game'); await press(page, '.sb-save'); await page.locator('#session-list-view').waitFor(); same(await names(page), ['Monday', 'Tuesday', 'Friday'], 'after a change');
  await press(page, page.locator('[title="Start training"]').first()); await page.locator('#session-run.open').waitFor(); same(page.wrong, [], 'errors'); await ctx.close();
});
test('nobody is refused while it is not known whether they have Pro', async () => {
  const who = somebody(session(1, 'Monday')); const { ctx, page } = await open({ who, storage: { t_noplan: '1' } }); await sessionsButton(page); await page.locator('.session-row').waitFor(); await press(page, named(page, /New training/)); await building(page); await add(page); await press(page, '.sb-save'); await page.locator('#session-list-view').waitFor(); same((await names(page)).length, 2, 'saved'); await ctx.close();
});
test('with Pro and Club all is as before: the list first, no Pro mark, as many as they like', async () => {
  for (const plan of ['pro', 'club']) { const { ctx, page } = await open({ who: somebody(session(1, 'Monday')), plan }); await sessionsButton(page); await page.locator('.session-row').waitFor(); same(await page.locator('#session-list-view .pro-mark:visible').count(), 0, 'Pro mark'); await press(page, named(page, 'New training')); await building(page); same(await page.locator('.sb-try').count(), 0, 'the example'); await add(page); await press(page, '.sb-save'); await page.locator('#session-list-view').waitFor(); same((await names(page)).length, 2, plan);
    same([(await count(page, 'session_made')).length, (await count(page, 'paywall_shown')).length], [0, 0], 'counted'); await ctx.close(); }
  const { ctx, page } = await open({ who: somebody(), plan: 'pro' }); await sessionsButton(page); await page.locator('#modal-session.open .empty-state').waitFor(); await ctx.close();
});

// ── The example ──
test('"Try an example" stands in the empty session, leads back to it, and is gone once there is a block', async () => {
  for (const size of Object.keys(SCREENS)) { const { ctx, page } = await open({ size }); await sessionsButton(page); await building(page); const b = named(page, 'Try an example');
    await b.scrollIntoViewIfNeeded(); const r = await b.boundingBox(); assert(r && r.height >= 43.5 && r.x >= 0 && r.x + r.width <= SCREENS[size][0], `${size}: ${JSON.stringify(r)}`); await press(page, b); await page.locator('#session-run.open').waitFor(); for (let i = 0; i < 4; i++) await press(page, '.sr-next');
    same((await page.innerText('.sr-next')).trim(), 'Make your own training, free', 'button'); await press(page, '.sr-next'); await building(page); same([await page.locator('.sb-block').count(), await page.locator('#modal-paywall.open, #modal-feature-preview.open, #session-run.open').count()], [0, 0], `${size}: an empty session`);
    await add(page); same(await page.locator('.sb-try').count(), 0, 'with a block'); same([await names(page), (await count(page, 'button_use')).map(e => e.button).filter(b => b !== 'sessions'), (await count(page, 'session_started')).length], [[], ['session_example'], 0], 'nothing is kept'); same(page.wrong, [], 'errors'); await ctx.close(); }
});

// ── On court, as a link, on paper ──
const block = page => page.evaluate(() => ({ name: document.querySelector('.sr-name').textContent, pro: !document.querySelector('.sr-pro').hidden, button: getComputedStyle(document.querySelector('.sr-play')).visibility === 'visible' && getComputedStyle(document.querySelector('.sr-play')).display !== 'none' }));
const run = async page => { const out = []; for (let i = 0; i < 4; i++) { await page.waitForFunction(() => document.querySelector('.sr-stage svg, .sr-stage canvas')); await page.waitForTimeout(700); const b = await block(page); out.push([b.name, b.button, b.pro]); if (i < 3) await press(page, '.sr-next'); } return out; };
const lib = id => LIBRARY.find(p => p.id === id).name;
test('on court: the two free plays of a sport move, the others and own plays in steps stand as drawings', async () => {
  const { ctx, page } = await open({ sessions: [MIX] }); await sessionsButton(page); await press(page, '[title="Start training"]'); await page.locator('#session-run.open').waitFor();
  same(await run(page), [[lib('basketball_pick_and_roll'), true, false], [lib('basketball_flex'), false, true], ['Give and move', false, true], ['Thumbs up', false, false]], 'without Pro'); same(page.wrong, [], 'errors'); await ctx.close();
  const p = await open({ who: somebody(MIX), plan: 'pro' }); await sessionsButton(p.page); await press(p.page, '[title="Start training"]'); await p.page.locator('#session-run.open').waitFor();
  same(await run(p.page), [[lib('basketball_pick_and_roll'), true, false], [lib('basketball_flex'), true, false], ['Give and move', true, false], ['Thumbs up', false, false]], 'with Pro'); await p.ctx.close();
});
test('the clock runs on court without Pro', async () => {
  const { ctx, page } = await open({ sessions: [session(1, 'Monday')] }); await sessionsButton(page); await press(page, '[title="Start training"]'); await page.locator('#session-run.open').waitFor(); const a = await page.textContent('.sr-clock'); await page.waitForFunction(x => document.querySelector('.sr-clock').textContent !== x, a); await ctx.close();
});
const linkFrom = async page => { await page.evaluate(() => { navigator.share = undefined; navigator.clipboard.writeText = async t => { window.copied = t; }; }); await sessionsButton(page); await press(page, '[title="Share by link"]'); await page.waitForFunction(() => window.copied); return (await page.evaluate(() => window.copied)).replace(BASE, ''); };
test('the link: an own play in steps goes out with its first step only, with Pro it moves', async () => {
  for (const plan of ['free', 'pro']) { const o = await open({ who: somebody(MIX), plan }); const link = await linkFrom(o.page); await o.ctx.close(); const { ctx, page } = await open({ plays: [], address: link }); await page.locator('#session-cover.open').waitFor();
    same(await page.evaluate(() => sharedSessionData.plays.filter(p => p.play).map(p => [p.play.name, p.play.phases?.length || 1])), [['Give and move', plan === 'pro' ? 3 : 1], ['Thumbs up', 1]], plan); same(page.wrong, [], 'errors'); await ctx.close(); }
});
test('the print carries the mark of the free picture, with Pro it does not', async () => {
  for (const plan of ['free', 'pro']) { const { ctx, page } = await open({ size: 'computer', who: somebody(MIX), plan }); await sessionsButton(page); await page.evaluate(() => { window.marked = 0; const f = CanvasRenderingContext2D.prototype.fillText; CanvasRenderingContext2D.prototype.fillText = function (t, ...a) { if (t === 'courtdraw.app') marked++; return f.call(this, t, ...a); }; });
    const [paper] = await Promise.all([ctx.waitForEvent('page'), press(page, '[title="Print or PDF"]')]); await paper.waitForSelector('figure img'); const pictures = await paper.locator('figure img').count(); same([pictures, await page.evaluate(() => marked)], [6, plan === 'free' ? 6 : 0], plan); await ctx.close(); }
});

// ── The account ──
test('signing in takes the session of the guest along, and one that is not finished', async () => {
  const who = somebody(), draft = { id: null, name: 'Friday', target: 60, plays: [{ kind: 'game', name: 'Game', duration: 15 }] }; const { ctx, page } = await open({ sessions: [MIX], storage: { t_plan: 'free', courtdraw_session_draft_guest: JSON.stringify(draft) } });
  await page.evaluate(w => __signInAs(w), who); await page.waitForFunction(() => window.__planState); await page.waitForTimeout(400); same(await names(page), ['Tuesday'], 'signed in'); await ready(page); same(await names(page), ['Tuesday'], 'the next visit'); same(await page.evaluate(() => [localStorage.courtdraw_sessions_guest || '', localStorage.courtdraw_session_draft_guest || '']), ['', ''], 'left behind');
  same(await page.evaluate(() => state.savedSessions[0].plays.filter(p => p.tacticId).map(p => blockPlay(p)?.name)), ['Give and move', 'Thumbs up'], 'its plays'); await sessionsButton(page); await building(page); same(await page.inputValue('.sb-title'), 'Friday', 'not finished'); await ctx.close();
});
test('signing in where there are sessions already keeps both', async () => {
  const { ctx, page } = await open({ sessions: [session(7, 'Guest')], storage: { t_plan: 'free' } }); await page.evaluate(w => __signInAs(w), somebody(session(1, 'Monday'))); await page.waitForFunction(() => state.savedSessions.length === 2); same((await names(page)).sort(), ['Guest', 'Monday'], 'both'); await ctx.close();
});
test('without Pro a session stays on the device, and goes to the account when Pro begins', async () => {
  const who = somebody(), { ctx, page } = await open({ who }); await make(page, 'Monday'); await page.waitForTimeout(300); same(sent(who), [], 'after saving'); await ready(page); await page.waitForTimeout(300); same([sent(who), await names(page)], [[], ['Monday']], 'the next visit');
  await page.evaluate(() => localStorage.setItem('t_plan', 'pro')); await ready(page); for (let i = 0; i < 40 && !sent(who).length; i++) await page.waitForTimeout(100); same([sent(who).length, await names(page)], [1, ['Monday']], 'with Pro'); await ctx.close();
});
test('somebody whose Pro ended deletes a session in the account too', async () => {
  const who = somebody(session(1, 'Monday'), session(2, 'Tuesday')), { ctx, page } = await open({ who }); page.on('dialog', d => d.accept()); await sessionsButton(page); await press(page, page.locator('[title="Delete training"]').first()); await page.waitForTimeout(400); same(sent(who), ['session-1'], 'in the account'); await ready(page); same(await names(page), ['Monday'], 'the next visit'); await ctx.close();
});

// ── What is counted ──
test('a session made and started without Pro is counted once each, without its name', async () => {
  const { ctx, page } = await open(); await make(page, 'Secret name'); same(await count(page, 'session_made'), [{ event_category: 'engagement', blocks: 1, minutes: 10 }], 'made'); await press(page, '[title="Start training"]'); await page.locator('#session-run.open').waitFor(); same(await count(page, 'session_started'), [{ event_category: 'engagement', blocks: 1, minutes: 10 }], 'started');
  await press(page, '.sr-exit'); await sessionsButton(page); await press(page, '[title="Edit training"]'); await building(page); await add(page, 'game'); await press(page, '.sb-save'); await page.locator('#session-list-view').waitFor(); same((await count(page, 'session_made')).length, 1, 'a change is not a new one'); assert(!JSON.stringify(await page.evaluate(() => events)).includes('Secret'), 'the name'); await ctx.close();
});
test('the session of the coach stays first, and an own one can be made beside it', async () => {
  const o = await open({ who: somebody(MIX), plan: 'pro' }); const link = await linkFrom(o.page); await o.ctx.close(); const { ctx, page } = await open({ plays: [], address: link }); await page.locator('#session-cover.open').waitFor(); await press(page, '.sc-close'); await sessionsButton(page); await page.locator('.from-coach').waitFor();
  same(await page.locator('#session-list-view .pro-mark:visible').count(), 0, 'it says Pro'); assert(await page.evaluate(() => document.querySelector('.from-coach').getBoundingClientRect().top < document.querySelector('#session-list-view .btn-accent').getBoundingClientRect().top), 'the order'); await press(page, named(page, 'New training')); await building(page); await add(page); await press(page, '.sb-save'); await page.locator('#session-list-view').waitFor(); same([(await names(page)).length, await page.locator('.session-row').count()], [1, 2], 'both'); same(page.wrong, [], 'errors'); await ctx.close();
});

// ── What we say ──
test('no page says that sessions are for Pro only, and every list of the free plan has the one', () => {
  const files = (dir = '.') => fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true }).flatMap(f => (/^(node_modules|tests|netlify|match-day|\.)/.test(f.name) ? [] : f.isDirectory() ? files(path.join(dir, f.name)) : /\.(html|txt)$/.test(f.name) ? [path.join(dir, f.name)] : []));
  const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8'), wrong = [], without = [];
  for (const f of files()) {
    const s = read(f).replace(/<!--[\s\S]*?-->/g, '');
    for (const m of s.matchAll(/(training )?sessions? (are|is) (a |part of )?(a )?Pro\b|Sessions: plan it, start it|Plan training sessions and/gi)) wrong.push(`${f}: ${m[0]}`);
    for (const m of s.matchAll(/<li>3 saved plays<\/li>\s*<li>([^<]*)|3 saved plays(?:,| and) ([^.]{0,20})|three saved tactics, ([^.]{0,24})/g)) if (!/^(1|one) (training )?session/.test(m[1] || m[2] || m[3] || '')) without.push(`${f}: ${m[0]}`);
  }
  same(wrong, [], 'Pro only'); same(without, [], 'without the free session');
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
