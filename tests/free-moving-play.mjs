// One own play with two steps moves for free, once for each coach: with and without an account, in full screen,
// in a training session and for whoever opens its link. What Pro adds: a third step, a second
// own play that moves, and the play as a video. No drawing is ever lost because of this rule.
//
// The real app in Chromium and WebKit, Firebase replaced by a stub with accounts.
//
// Run: node tests/free-moving-play.mjs [part of a test name]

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


const SCREENS = { 'smallest phone': [320, 568], iPhone: [390, 664], iPad: [820, 1106], Duo: [951, 586], 'iPhone on its side': [750, 343], computer: [1366, 768] };
let browser, _n = 0;
const spot = x => [{ team: 'blue', label: '1', pct: [x, 0.5] }, { team: 'red', label: '2', pct: [0.5, 0.3] }];
const inSteps = (id, name, n, more) => { const phases = Array.from({ length: n }, (_, i) => ({ objects: [], tokens: spot(0.3 + 0.1 * i) })); return { id: String(id), name, courtId: 'basketball_half', tags: '', notes: '', positions: 2, ts: id, ...phases[0], phases, currentPhase: 0, ...more }; };
const KNOWN = { courtdraw_privacy_choice: JSON.stringify({ v: 1, choice: 'no', at: new Date().toISOString() }), cd_welcomed: '1', pwa_banner_dismissed: '1', cd_board_hint: '1', courtdraw_free_court: 'basketball_half' };
const somebody = (...plays) => { const who = 'coach' + ++_n; accounts[who] = Object.fromEntries(plays.map(p => [p.id, { id: p.id, ts: p.ts, data: JSON.stringify(p) }])); return who; };

// who: signed in, or a guest. plan: of the account.
async function open({ size = 'iPhone', who = null, plan = 'free', plays = [], storage = {}, address = '/app?court=basketball_half', still = false } = {}) {
  const [width, height] = SCREENS[size], touch = size !== 'computer', key = who || 'guest';
  const ctx = await browser.newContext({ viewport: { width, height }, hasTouch: touch, isMobile: touch, serviceWorkers: 'block', ...(still && { reducedMotion: 'reduce' }), ...(process.env.OUT && { deviceScaleFactor: 2 }) });
  await ctx.route(u => u.origin !== BASE, r => r.abort());
  await ctx.route('https://www.gstatic.com/firebasejs/**', r => r.fulfill({ contentType: 'text/javascript', body: FIREBASE, headers: { 'access-control-allow-origin': '*' } }));
  await ctx.route(/\/(api|\.netlify\/functions)\//, r => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ plays: [], total: 0 }) }));
  await ctx.addInitScript(s => { if (localStorage.getItem('t_seeded')) return; for (const k in s) localStorage.setItem(k, s[k]); localStorage.setItem('t_seeded', '1'); },
    { ...KNOWN, [`courtdraw_tactics_${key}`]: JSON.stringify(plays), ...(who && { t_user: who, t_plan: plan }), ...storage });
  await ctx.addInitScript(() => { Object.defineProperty(navigator, 'share', { value: undefined, configurable: true }); Object.defineProperty(navigator, 'clipboard', { value: { writeText: async t => { window.copied = t; } }, configurable: true }); });
  const page = await ctx.newPage(); page.setDefaultTimeout(8000); page.wrong = []; page.on('pageerror', e => page.wrong.push(e.message));
  await ready(page, address);
  return { ctx, page };
}
async function ready(page, address = '/app?court=basketball_half') {
  await page.goto(BASE + address); await page.waitForFunction(() => document.querySelector('.player-token') && window.__signInKnown && !planUnknown()); await page.waitForTimeout(300);
  await page.evaluate(() => { if (!window.events) { window.events = []; const g = gtag; gtag = (...a) => { if (a[0] === 'event') events.push([a[1], a[2]]); return g(...a); }; animSpeedMs = 300; window.began = 0; const start = startAnimation; startAnimation = () => { began++; start(); }; } });
}
const finger = page => page.viewportSize().width !== 1366;
const press = async (page, q) => { const e = typeof q === 'string' ? page.locator(q) : q; await e.waitFor(); await e[finger(page) ? 'tap' : 'click'](); };
const named = (page, name) => page.getByRole('button', { name, exact: true });
// The bars of a phone come with a tap at the lower edge, as a coach brings them.
async function bars(page) { await page.evaluate(() => { for (const c of ['pt-chrome-visible', 'ls-chrome-visible']) if (document.body.classList.contains(c.startsWith('pt') ? 'portrait-mode' : 'x')) document.body.classList.add(c); }); await page.waitForTimeout(350); }
const step = async page => { await page.locator('#btn-add-phase').evaluate(b => b.click()); await page.waitForTimeout(120); };
const play = page => page.locator('#btn-play-anim').evaluate(b => b.click());
// Pulls the first player to another place, with the mouse or a finger.
async function pull(page, by = [60, -50]) {
  const b = await page.locator('.player-token').first().boundingBox(), from = [b.x + b.width / 2, b.y + b.height / 2], to = [from[0] + by[0], from[1] + by[1]], n0 = await page.evaluate(() => JSON.stringify(state.tokenPositions));
  await page.mouse.move(...from); await page.mouse.down(); await page.mouse.move(from[0] + by[0] / 2, from[1] + by[1] / 2, { steps: 3 }); await page.mouse.move(...to, { steps: 3 }); await page.mouse.up(); await page.waitForTimeout(80);
  assert(await page.evaluate(was => JSON.stringify(state.tokenPositions) !== was, n0), 'the player did not move');
}
const save = async (page, name) => { await page.evaluate(n => { document.getElementById('tactic-name-input').value = n; saveTactic(); }, name); await page.waitForTimeout(60); };
const load = async (page, name) => { await page.evaluate(n => loadTactic(state.savedTactics.findIndex(t => t.name === n)), name); await page.waitForTimeout(700); };
const clear = page => page.evaluate(() => clearBoard());
// It moves, or it has moved since the last look: a run lasts 300 ms here, and a slow machine may look later.
const moves = page => page.evaluate(() => { const has = window.began > 0; window.began = 0; return !!animInterval || has; });
const ran = async page => { await page.waitForFunction(() => !animInterval); await page.evaluate(() => { window.began = 0; }); };
const toast = page => page.evaluate(() => { const t = document.getElementById('toast'); return t.classList.contains('show') ? (t.querySelector('.upgrade-toast-msg') || t).textContent.trim() : ''; });
const wall = page => page.evaluate(() => { const w = document.getElementById('modal-paywall'); return w.classList.contains('open') ? [document.getElementById('paywall-hero-title').textContent, document.getElementById('paywall-reason').textContent, w.querySelector('.pw-free-box').hidden ? '' : [...w.querySelector('.pw-free-box').children].filter(e => e.getClientRects().length).map(e => e.textContent).join(' '), events.filter(e => e[0] === 'paywall_shown').at(-1)?.[1].source] : document.querySelector('.modal-backdrop.open')?.id || null; });
const lock = page => page.evaluate(() => document.getElementById('btn-add-phase').textContent.includes('🔒'));
const steps = page => page.evaluate(() => state.phases.length);
const SAY = 'Now pull the players to where they finish, then press Play.', FIRST = 'Pull a player first, then press Play.', ALL = 'With Pro all your plays move, in up to 5 steps.', SENT = "That's your play. Send it to your team.";
const THIRD = ['Step 3 comes with Pro', `Your free play has two steps. ${ALL}`, '', 'step_3'], second = name => [`${name} is your free moving play`, ALL, `Or change your first play: that stays free. Open ${name}`, 'second_moving_play'], USED = ['You have used your free moving play', ALL, '', 'second_moving_play'];
const QUESTION = 'This is your free moving play. If you delete it, the next one needs Pro.', asks = page => page.evaluate(() => { const w = document.getElementById('modal-free-play'); return w.classList.contains('open') ? w.querySelector('p').textContent : null; });
// Deletes a play from the list. Says what was asked: our window, the short question of the browser, or nothing.
const remove = async (page, name, yes = 'Delete') => { await page.evaluate(n => { window.confirmed = null; window.confirm = q => { window.confirmed = q; return true; }; deleteTactic(state.savedTactics.findIndex(t => t.name === n)); }, name); await page.waitForTimeout(60); const q = await asks(page); if (q) await page.locator('#modal-free-play').getByRole('button', { name: yes, exact: true }).click(); return q || await page.evaluate(() => window.confirmed); };
const shut = page => page.evaluate(() => closeModal('modal-paywall'));

// ── 1 and 3: the rule, and the way in ──
for (const [size, who] of [['iPhone', 0], ['iPad', 1], ['computer', 0], ['smallest phone', 1], ['iPhone on its side', 0]]) test(`${size}, ${who ? 'a free account' : 'a guest'}: step 2, move, Play, and it moves as often as they like`, async () => {
  const { ctx, page } = await open({ size, who: who ? somebody() : null }); same([await lock(page), await steps(page)], [false, 1], 'before'); await step(page); same([await toast(page), await steps(page), await lock(page), await wall(page)], [SAY, 2, true, null], 'step 2');
  await pull(page); const at = await page.locator('#btn-play-anim').boundingBox(), [w, h] = SCREENS[size]; assert(at && at.x >= 0 && at.x + at.width <= w && at.y + at.height <= h + 0.5 && at.height >= (size === 'computer' ? 30 : 39.5), `Play is not under the thumb: ${JSON.stringify(at)}`);
  for (let i = 0; i < 3; i++) { await press(page, '#btn-play-anim'); await page.waitForTimeout(60); assert(await moves(page), `run ${i + 1}: it does not move`); await ran(page); }
  await page.evaluate(() => loadPhase(0)); await pull(page, [40, 40]); await play(page); assert(await moves(page), 'changed it stands still'); await ran(page); same([await wall(page), page.wrong], [null, []], 'no Pro window'); await ctx.close();
});
test('Play with one step: step 2 and the same sentence, and before anybody has moved it says what is missing', async () => {
  const { ctx, page } = await open(); await play(page); await page.waitForTimeout(100); same([await toast(page), await steps(page), await page.evaluate(() => state.currentPhase), await wall(page)], [SAY, 2, 1, null], 'one step');
  await page.evaluate(() => { document.getElementById('toast').classList.remove('show'); loadPhase(0); }); await play(page); await page.waitForTimeout(100); same([await toast(page), await moves(page), await page.evaluate(() => state.currentPhase)], [FIRST, false, 1], 'nobody has moved'); await ctx.close();
});
test('every speed, the loop and full screen, as with Pro', async () => {
  const { ctx, page } = await open({ size: 'computer' }); await step(page); await pull(page); assert(await page.locator('#anim-speed-select').isVisible() && await page.locator('#btn-loop').isVisible(), 'no speed'); await page.selectOption('#anim-speed-select', '1000'); await play(page); same([await moves(page), await page.evaluate(() => animSpeedMs)], [true, 1000], 'one second'); await play(page); same(await moves(page), false, 'stop');
  await page.evaluate(() => { animSpeedMs = 300; document.getElementById('toast').classList.remove('show'); enterPresentation(); }); await page.waitForTimeout(250); await press(page, '#pres-play-btn'); await page.waitForTimeout(60); assert(await moves(page), 'full screen'); await ran(page); same(await toast(page), '', 'nothing over the full screen'); await page.evaluate(() => exitPresentation()); await page.waitForTimeout(700); same(await toast(page), SENT, 'back from there'); await ctx.close();
});
test('trying is free: step 2, Play, clear and again, as often as they like; saved it is used', async () => {
  for (const who of [null, somebody()]) { const { ctx, page } = await open({ who }); for (let i = 0; i < 3; i++) { same(await lock(page), false, `try ${i + 1}`); await step(page); await pull(page); await play(page); assert(await moves(page), `try ${i + 1}: it stands still`); await ran(page); await clear(page); }
    await step(page); await pull(page); await save(page, 'Give and go'); same(await toast(page), '"Give and go" is saved. It is your free moving play.', 'saved'); await clear(page); same(await lock(page), true, 'now it is used'); await step(page); same([await wall(page), await steps(page)], [second('Give and go'), 1], 'a second one'); await shut(page); await save(page, 'One step'); same(await page.evaluate(() => state.savedTactics.length), 2, 'the new drawing is saved'); await ctx.close(); }
});
test('his free play stays free for ever: opened, changed completely, without step 2, shared', async () => {
  for (const who of [null, somebody()]) { const { ctx, page } = await open({ who }); await step(page); await pull(page); await save(page, 'Mine'); await clear(page); for (let i = 0; i < 3; i++) { await load(page, 'Mine'); await pull(page, [20 - 15 * i, 20]); await page.evaluate(() => saveTactic(true)); await play(page); assert(await moves(page), `change ${i + 1}`); await ran(page); }
    await page.evaluate(() => { state.phases = [state.phases[0]]; state.currentPhase = 0; showPhase(0); saveTactic(true); }); await page.waitForTimeout(80); same([await lock(page), await page.evaluate(() => state.savedTactics[0].phases.length)], [false, 1], 'without step 2'); await clear(page); await step(page); same(await wall(page), second('Mine'), 'another one, while his has one step'); await shut(page); await load(page, 'Mine'); await step(page); await pull(page); await page.evaluate(() => saveTactic(true)); await play(page); assert(await moves(page), 'step 2 again'); await ran(page);
    await page.evaluate(() => shareLink()); await page.waitForFunction(() => window.copied); await clear(page); await page.reload(); await page.waitForFunction(() => window.__signInKnown && !planUnknown() && document.querySelector('.player-token')); await page.waitForTimeout(300); same(await lock(page), true, 'after a reload'); await load(page, 'Mine'); await page.evaluate(() => { animSpeedMs = 300; }); await play(page); assert(await moves(page), 'after a reload it stands still'); await ctx.close(); }
});
test('deleting it asks first; then the next one needs Pro, and no other delete changes', async () => {
  for (const size of ['smallest phone', 'computer']) { const { ctx, page } = await open({ size, who: size === 'computer' ? somebody() : null }); await save(page, 'Flat'); await step(page); await pull(page); await save(page, 'Mine'); await page.evaluate(() => openModal('modal-library')); await page.evaluate(() => { deleteTactic(1); }); await page.waitForTimeout(300); same([await asks(page), await page.locator('#modal-free-play button').allTextContents()], [QUESTION, ['✕', 'Keep it', 'Delete']], 'the question');
    for (const name of ['Keep it', 'Delete']) { const b = await named(page.locator('#modal-free-play'), name).boundingBox(), [w, h] = SCREENS[size]; assert(b.height >= 43.5 && b.x >= 0 && b.x + b.width <= w && b.y + b.height <= h, `${name}: ${JSON.stringify(b)}`); } await page.keyboard.press('Escape'); await page.waitForTimeout(100); same([await asks(page), await page.evaluate(() => state.savedTactics.length)], [null, 2], 'Escape keeps it');
    await page.evaluate(() => closeModal('modal-library')); await remove(page, 'Mine', 'Keep it'); same(await page.evaluate(() => state.savedTactics.length), 2, 'kept'); await play(page); assert(await moves(page), 'kept it stands still'); await ran(page); same(await remove(page, 'Flat'), 'Delete this play? This cannot be undone.', 'another play'); same([await remove(page, 'Mine'), await page.evaluate(() => state.savedTactics.length)], [QUESTION, 0], 'deleted');
    await play(page); await page.waitForTimeout(60); same([await moves(page), await wall(page)], [false, USED], 'its drawing on the board'); await shut(page); await save(page, 'Again'); same([await toast(page), await steps(page)], ['"Again" is saved, with both steps. You have used your free moving play, this one moves with Pro.', 2], 'saved again'); await clear(page); await step(page); same([await wall(page), await steps(page)], [USED, 1], 'another one'); await page.reload(); await page.waitForFunction(() => window.__signInKnown && !planUnknown() && document.querySelector('.player-token')); await page.waitForTimeout(300); await clear(page); same(await lock(page), true, 'after a reload'); await ctx.close(); }
});
test('a share that was closed does not count, and nothing is saved', async () => {
  const { ctx, page } = await open(); await step(page); await pull(page); await page.evaluate(() => { navigator.clipboard.writeText = async () => { throw new Error('no'); }; Object.defineProperty(navigator, 'share', { value: async () => { throw Object.assign(new Error(), { name: 'AbortError' }); }, configurable: true }); shareLink(); }); await page.waitForTimeout(80); same(await page.evaluate(() => state.savedTactics.length), 0, 'saved'); await clear(page); same(await lock(page), false, 'used'); await ctx.close();
});
test('a ready-made play that is changed counts as his own, as it came it keeps its own rule', async () => {
  const { ctx, page } = await open(); await page.evaluate(() => loadCommunityPlay(_libraryPlays().find(t => t.id === 'basketball_pick_and_roll'))); await page.waitForTimeout(300); await play(page); await page.locator('#watch-window.open').waitFor(); await page.evaluate(() => closeWatch());
  await step(page); await pull(page); await play(page); same([await moves(page), await steps(page)], [true, 2], 'his own'); await ran(page); await save(page, 'My roll'); same(await toast(page), '"My roll" is saved. It is your free moving play.', 'saved'); await page.evaluate(() => loadCommunityPlay(_libraryPlays().find(t => t.id === 'basketball_flex'))); await page.waitForTimeout(300); await step(page); same(await wall(page), second('My roll'), 'a second one'); await ctx.close();
});

// ── 2 and 6: what stays Pro ──
for (const size of ['iPhone', 'iPad', 'computer']) test(`${size}: step 3 is Pro, and the play on the board stays as it is`, async () => {
  const { ctx, page } = await open({ size }); await step(page); await pull(page); const was = await page.evaluate(() => boardContent()); await step(page); same([await wall(page), await steps(page)], [THIRD, 2], 'step 3'); same(await page.evaluate(() => [...document.querySelectorAll('#modal-paywall .pw-cta-primary, #modal-paywall .pw-sec-row:first-of-type .pw-sec-btn, #modal-paywall .pw-sec-name')].filter(b => b.offsetParent).map(b => b.textContent.trim().split(/\s{2,}/)[0]).filter(t => /Trial|^Pro Yearly$|^Club/.test(t)).length >= 3), true, 'the plans'); await shut(page); same(await page.evaluate(() => boardContent()), was, 'the board'); await play(page); assert(await moves(page), 'it still moves'); await ctx.close();
});
test('a second play: the window says which one moves, and opens it; the drawing on the board is offered back', async () => {
  for (const size of ['smallest phone', 'computer']) { const { ctx, page } = await open({ size, plays: [inSteps(20, 'Horns <b>1</b>', 2)] }); await pull(page); for (const way of [step, play]) { await way(page); await page.waitForTimeout(80); same(await wall(page), second('Horns <b>1</b>'), 'the window'); if (way === step) await shut(page); }
    const b = await named(page, 'Open Horns <b>1</b>').boundingBox(); assert(b.height >= 43.5 && b.x >= 0 && b.x + b.width <= SCREENS[size][0], JSON.stringify(b)); await press(page, named(page, 'Open Horns <b>1</b>')); await page.waitForTimeout(700); same([await page.evaluate(() => state.openPlay?.name), await wall(page), await steps(page)], ['Horns <b>1</b>', null, 2], 'opened'); assert((await toast(page)).includes('What was on the board before is not saved.'), await toast(page)); await press(page, '#toast-cta-btn'); await page.waitForTimeout(300); same([await steps(page), await page.evaluate(() => state.openPlay)], [1, null], 'the drawing is back'); await ctx.close(); }
});
test('the video stays Pro', async () => {
  const { ctx, page } = await open(); await step(page); await pull(page); await page.evaluate(() => shareBoard()); same(await page.evaluate(() => [...document.querySelectorAll('#share-ways .pro-mark')].map(e => !!e.offsetParent)), [false, true], 'the marks'); await press(page, '#share-as-video'); await page.waitForTimeout(150); same([await wall(page), await page.textContent('#fp-title')], ['modal-feature-preview', 'Save Your Play as a Video'], 'clip'); await ctx.close();
});
test('Pro and Club: as today, in as many steps and plays as they like, and none of the new words', async () => {
  for (const plan of ['pro', 'club']) { const plays = [inSteps(20, 'One', 2), inSteps(21, 'Two', 2), inSteps(22, 'Five', 5)], { ctx, page } = await open({ who: somebody(...plays), plan, plays, size: 'iPad' }); for (const n of ['One', 'Two', 'Five']) { await load(page, n); await play(page); assert(await moves(page), `${plan}: ${n}`); await ran(page); same(await toast(page) === SENT, false, 'the line'); }
    await step(page); same([await steps(page), await wall(page), await lock(page), await page.evaluate(() => document.body.classList.contains('steps-stay'))], [6, null, false, false], plan); await ctx.close(); }
});

// ── 4 and 5: the moment after, and the link ──
test('after the first run one line with Share, once, and the link moves for whoever opens it', async () => {
  for (const who of [null, somebody()]) { const { ctx, page } = await open({ who }); await step(page); await pull(page); await play(page); await ran(page); await page.waitForTimeout(60); same(await toast(page), SENT, 'the line'); await press(page, '#toast-cta-btn'); await page.waitForFunction(() => window.copied); await page.waitForTimeout(80);
    same(await toast(page), COPIED + KEPT, 'after the link'); const link = await page.evaluate(() => copied); await play(page); await ran(page); await page.waitForTimeout(100); assert(await toast(page) !== SENT, 'a second time'); await page.reload(); await page.waitForTimeout(600);
    const code = decodeURIComponent(new URL(link).searchParams.get('p')), his = JSON.parse(decodeURIComponent(Buffer.from(code, 'base64').toString())); same(his.phases.length, 2, 'two steps in the link'); await ctx.close();
    for (const size of ['iPhone', 'computer']) { const { ctx, page } = await open({ size, address: '/app#s=' + code, storage: { courtdraw_free_court: '' } }); assert(await page.evaluate(() => document.body.classList.contains('share-view')), 'not a shared play'); await press(page, '#btn-play-anim'); await page.waitForTimeout(60); assert(await moves(page), `${size}: the link stands still`); await ran(page); await page.waitForTimeout(80); assert(await toast(page) !== SENT, 'it is not his play'); assert(/draw your own/i.test(await page.textContent('#share-footer')), 'our line'); same(page.wrong, [], 'errors'); await ctx.close(); } }
});
test('a link with three steps, and of a second play, stays Pro', async () => {
  const { ctx, page } = await open({ plays: [inSteps(20, 'Old', 2), inSteps(21, 'New', 2), inSteps(22, 'Long', 3)] }); await load(page, 'Long'); await page.evaluate(() => shareLink()); same([await wall(page), await page.evaluate(() => window.copied)], [THIRD, undefined], 'three steps'); await shut(page); await load(page, 'Old'); await page.evaluate(() => shareLink()); same([await wall(page), await page.evaluate(() => window.copied)], [second('New'), undefined], 'the other one'); await shut(page); await load(page, 'New'); await page.evaluate(() => shareLink()); await page.waitForFunction(() => window.copied); await ctx.close();
});
test('a play from a link that is changed is his own: two steps move, three do not', async () => {
  for (const n of [2, 3]) { const p = inSteps(1, 'From a friend', n), code = Buffer.from(encodeURIComponent(JSON.stringify({ courtId: p.courtId, objects: [], tokens: p.tokens, positions: 2, phases: p.phases, currentPhase: 0 }))).toString('base64'), { ctx, page } = await open({ size: 'computer', address: '/app#s=' + code }); await play(page); assert(await moves(page), 'as it came'); await ran(page); await page.evaluate(() => loadPhase(0)); await pull(page, [0, 60]); await play(page); await page.waitForTimeout(60); same([await moves(page), await wall(page)], n === 2 ? [true, null] : [false, THIRD], `${n} steps, changed`); await ctx.close(); }
});

test('a play from a friend, kept as it came, is not his free one', async () => {
  const p = inSteps(1, 'From a friend', 2), code = Buffer.from(encodeURIComponent(JSON.stringify({ courtId: p.courtId, objects: [], tokens: p.tokens, positions: 2, phases: p.phases, currentPhase: 0 }))).toString('base64'), { ctx, page } = await open({ size: 'computer', address: '/app#s=' + code }); await save(page, 'Friend'); await page.evaluate(() => shareLink()); await page.waitForFunction(() => window.copied); await ready(page); await clear(page); same(await lock(page), false, 'kept as it came'); await step(page); await pull(page); await save(page, 'Mine'); await clear(page); await step(page); same(await wall(page), second('Mine'), 'his own'); await ctx.close();
});

// ── After the first test on real phones: who only shares keeps his play ──
const SENT_NAME = 'My moving play', KEPT = 'Saved as My moving play. It is your free one: you can change it as often as you like.', COPIED = 'Link copied, paste it anywhere. ', OPEN_SENT = ['You have used your free moving play', ALL, 'Or change your first play: that stays free. Open My moving play', 'second_moving_play'], NEW_HERE = { cd_board_hint: '', courtdraw_free_court: '' };
const codeOf = (p, n = 0) => Buffer.from(encodeURIComponent(JSON.stringify({ courtId: p.courtId, objects: [], tokens: p.phases[n].tokens, positions: 2, phases: p.phases, currentPhase: n }))).toString('base64');
const send = async page => { await page.evaluate(() => { window.copied = null; shareLink(); }); await page.waitForFunction(() => window.copied); await page.waitForTimeout(80); };
const names = page => page.evaluate(() => state.savedTactics.map(t => t.name));
const again = async page => { await page.waitForTimeout(400); await page.reload(); await page.waitForFunction(() => window.__signInKnown && !planUnknown() && document.querySelector('.player-token')); await page.waitForTimeout(400); await page.evaluate(() => { window.events = []; const g = gtag; gtag = (...a) => { if (a[0] === 'event') events.push([a[1], a[2]]); return g(...a); }; animSpeedMs = 300; }); };
for (const who of [0, 1]) for (const [n, way] of [[0, 'another court'], [3, 'Clear']]) test(`the trap, ${who ? 'signed in' : 'signed out'}, ${n} plays saved: sent, ${way}, a reload, and the play is there and moves`, async () => {
  const plays = ['A', 'B', 'C'].slice(0, n).map((name, i) => inSteps(20 + i, name, 1)), { ctx, page } = await open({ who: who ? somebody(...plays) : null, plays }); await bars(page);
  await press(page, '#btn-add-phase'); await page.waitForTimeout(150); await pull(page); const was = await page.evaluate(() => boardContent()); await press(page, '#btn-share, [onclick="shareBoard()"]'); await press(page, '#share-as-link'); await page.waitForFunction(() => window.copied); await page.waitForTimeout(80);
  same([await toast(page), await names(page), await page.evaluate(() => state.openPlay?.name)], [COPIED + KEPT, [...plays.map(p => p.name), SENT_NAME], SENT_NAME], 'sent');
  if (way === 'Clear') { await page.evaluate(() => confirmClear()); await page.waitForTimeout(250); same(await page.evaluate(() => document.querySelector('.modal-backdrop.open')?.id), 'modal-confirm', 'it is saved: the short question'); await press(page, '#modal-confirm .btn-danger'); } else { await page.evaluate(() => switchCourt('basketball_full')); await page.waitForTimeout(500); }
  await again(page); await clear(page); await bars(page); same(await lock(page), true, 'it is used'); await press(page, '#btn-add-phase'); await page.waitForTimeout(250); same(await wall(page), OPEN_SENT, 'the window'); await press(page, named(page, 'Open My moving play')); await page.waitForTimeout(800);
  same([await steps(page), await wall(page), await page.evaluate(() => boardContent()) === was], [2, null, true], 'opened'); await page.evaluate(() => loadPhase(0)); await press(page, '#btn-play-anim'); await page.waitForTimeout(60); assert(await moves(page), 'it stands still'); await ran(page);
  await pull(page, [30, 30]); const now = await page.evaluate(() => boardContent()); await send(page); await again(page); same([(await names(page)).length, await page.evaluate(() => { const t = state.savedTactics.at(-1); return JSON.stringify([t.courtId, t.phases]); }) === now], [n + 1, true], 'the second send updates it'); same(page.wrong, [], 'errors'); await ctx.close();
});
test('sent and then signed in: the play comes along and moves; the title of the second link is not our name for it', async () => {
  const { ctx, page } = await open({ storage: { t_plan: 'free' } }); await step(page); await pull(page); await send(page); await pull(page, [20, 20]); await send(page); const code = decodeURIComponent(new URL(await page.evaluate(() => copied)).searchParams.get('p')); same(JSON.parse(decodeURIComponent(Buffer.from(code, 'base64').toString())).name, undefined, 'the title');
  await page.evaluate(w => __signInAs(w), somebody()); await page.waitForFunction(() => state.playsKey !== 'courtdraw_tactics_guest' && state.savedTactics.length === 1 && !planUnknown()); await page.waitForTimeout(300); await load(page, SENT_NAME); await page.evaluate(() => loadPhase(0)); await play(page); assert(await moves(page), 'signed in it stands still'); await ctx.close();
});
test('a play he saved under his own name is not written over by sending it; one with one step stays too', async () => {
  const { ctx, page } = await open(); await save(page, 'Flat'); await step(page); await pull(page); await send(page); same([await names(page), await page.evaluate(() => state.savedTactics[0].phases.length)], [['Flat', SENT_NAME], 1], 'the one with one step'); await ctx.close();
  { const { ctx, page } = await open(); await step(page); await pull(page); await save(page, 'Mine'); const was = await page.evaluate(() => JSON.stringify(state.savedTactics)); await pull(page, [20, 30]); await page.waitForTimeout(50); await send(page); same([await page.evaluate(() => JSON.stringify(state.savedTactics)) === was, await toast(page)], [true, COPIED + 'Your play moves for everybody who opens it.'], 'his own name'); await ctx.close(); }
});
test('the saves stay as they are: a sent play is one of the three, and the count never says 4 of 3', async () => {
  const { ctx, page } = await open({ plays: ['A', 'B', 'C'].map((name, i) => inSteps(20 + i, name, 1)) }); await step(page); await pull(page); await send(page); await page.evaluate(() => openSaveDialog()); same(await page.textContent('#save-quick-counter'), '3 / 3 free saves used', 'the count'); await page.evaluate(() => closeModal('modal-save-quick')); assert(!/4/.test(await page.evaluate(() => document.getElementById('save-counter')?.textContent || '')), 'the counter'); await save(page, 'D'); same([await wall(page), await names(page)], [null, ['A', 'B', 'C', 'D']], 'the name costs no save'); await save(page, 'E'); same([(await wall(page))[3], (await names(page)).length], ['save_cap', 4], 'another one'); await ctx.close();
});
// ── After the second test: the play that was only sent gets his name with Save ──
const saveWindow = (page, box = '#modal-save-quick') => page.evaluate(q => { const seen = e => e.getClientRects().length > 0, w = document.querySelector(q); return [[...w.querySelectorAll('.save-update, .save-new-pro, .save-update-box p')].filter(seen).map(e => e.textContent), [...w.querySelectorAll('.save-new-label')].filter(seen).map(e => e.textContent), document.activeElement.id]; }, box);
for (const [size, who] of [['smallest phone', 0], ['iPhone', 1], ['computer', 0]]) test(`${size}, ${who ? 'signed in' : 'a guest'}: sent, then Save: one field and Save Play, the same play gets his name and stays the free one`, async () => {
  const { ctx, page } = await open({ size, who: who ? somebody() : null }); await step(page); await pull(page); await send(page); const id = await page.evaluate(() => state.savedTactics[0].id); await pull(page, [20, 20]); const was = await page.evaluate(() => boardContent());
  await page.evaluate(() => openSaveDialog()); await page.waitForTimeout(250); same(await saveWindow(page), [[], ['Save Play'], 'tactic-name-quick'], 'the window'); if (process.env.OUT) await page.screenshot({ path: `${process.env.OUT}/name-it-${SCREENS[size][0]}.png` });
  await page.fill('#tactic-name-quick', 'Corner 1'); await press(page, '#modal-save-quick button:has(.save-new-label)'); await page.waitForTimeout(80); same([await toast(page), await names(page), await page.evaluate(() => [state.savedTactics[0].id, state.openPlay.name])], ['"Corner 1" is saved. It is your free moving play.', ['Corner 1'], [id, 'Corner 1']], 'saved');
  await again(page); same([await names(page), await page.evaluate(() => boardContent()) === was], [['Corner 1'], true], 'after a reload'); await page.evaluate(() => loadPhase(0)); await play(page); await page.waitForTimeout(60); assert(await moves(page), 'it stands still'); await ran(page);
  await page.evaluate(() => openSaveDialog()); await page.waitForTimeout(200); same((await saveWindow(page)).slice(0, 2), [['Update “Corner 1”', 'Or keep that one as it is and save a second play:', 'The new one moves with Pro.'], ['Save as new']], 'with his name as always'); await page.evaluate(() => closeModal('modal-save-quick'));
  await clear(page); await step(page); same(await wall(page), second('Corner 1'), 'the next one'); same(page.wrong, [], 'errors'); await ctx.close();
});
test('the name in the large window too; without a name it gets one from the sport and the day; with Pro everything is as before', async () => {
  { const { ctx, page } = await open(); await step(page); await pull(page); await send(page); await page.evaluate(() => openSaveDialogFull()); await page.waitForTimeout(250); same((await saveWindow(page, '#modal-library')).slice(0, 2), [[], ['Save Play']], 'the large window'); await page.fill('#tactic-name-input', 'Press'); await page.evaluate(() => saveTactic()); await page.waitForTimeout(80); same(await names(page), ['Press'], 'large'); await ctx.close(); }
  { const { ctx, page } = await open(); await step(page); await pull(page); await send(page); await page.evaluate(() => { openSaveDialog(); quickSaveTactic(); }); await page.waitForTimeout(80); const [name, more] = await names(page); assert(/^Basketball — \d+ [A-Z][a-z]+$/.test(name) && !more, `${name}, ${more}`); await ctx.close(); }
  { const plays = [{ ...inSteps(21, SENT_NAME, 2), free: { at: 5 } }], { ctx, page } = await open({ who: somebody(...plays), plan: 'pro', plays }); await load(page, SENT_NAME); await page.evaluate(() => openSaveDialog()); await page.waitForTimeout(200); same((await saveWindow(page)).slice(0, 2), [['Update “My moving play”', 'Or keep that one as it is and save a second play:'], ['Save as new']], 'Pro'); await ctx.close(); }
});
for (const way of ['another court', 'Clear']) test(`sent, then ${way} and a new drawing: Save keeps a second play, and the sent one keeps its name`, async () => {
  const { ctx, page } = await open(); await step(page); await pull(page); await send(page); if (way === 'Clear') await clear(page); else { await page.evaluate(() => switchCourt('basketball_full')); await page.waitForTimeout(500); } await pull(page, [30, 30]); await page.evaluate(() => openSaveDialog()); await page.waitForTimeout(200); same((await saveWindow(page))[1], ['Save Play'], 'the window'); await page.fill('#tactic-name-quick', 'Flat'); await page.evaluate(() => quickSaveTactic()); await page.waitForTimeout(80); same(await names(page), [SENT_NAME, 'Flat'], 'two plays'); await ctx.close();
});
test('no room on the device: it says so, and Clear asks the question of Delete', async () => {
  for (const yes of ['Keep it', 'Delete']) { const { ctx, page } = await open(); await step(page); await pull(page); await page.evaluate(() => { const set = Storage.prototype.setItem; Storage.prototype.setItem = function (k, v) { if (/^courtdraw_tactics_/.test(k)) throw new Error('full'); return set.call(this, k, v); }; }); await send(page); same([await toast(page), await names(page)], ['Link copied, paste it anywhere. Your play is not saved: this device has no room left. Keep it on the board.', []], 'what it says');
    await page.evaluate(() => confirmClear()); await page.waitForTimeout(250); same(await asks(page), QUESTION, 'the question'); await press(page, page.locator('#modal-free-play').getByRole('button', { name: yes, exact: true })); await page.waitForTimeout(100); same([await steps(page), await asks(page)], [yes === 'Delete' ? 1 : 2, null], yes);
    if (yes === 'Delete') { await step(page); same(await wall(page), USED, 'the next one'); await shut(page); await page.evaluate(() => undo()); } await page.evaluate(() => loadPhase(0)); await play(page); assert(await moves(page), 'it stands still'); await ran(page); await ctx.close(); }
  const { ctx, page } = await open(); await step(page); await pull(page); await page.evaluate(() => confirmClear()); same(await page.evaluate(() => document.querySelector('.modal-backdrop.open')?.id), 'modal-confirm', 'not sent and not saved it is not used: the short question'); await ctx.close();
});
test('Pro and Club: a sent play is not saved by itself', async () => {
  for (const plan of ['pro', 'club']) { const { ctx, page } = await open({ who: somebody(), plan }); await step(page); await pull(page); await send(page); same([await names(page), /My moving play/.test(await toast(page))], [[], false], plan); await ctx.close(); }
});
test('after "+ Step": pull the players; Play while nobody has moved says it, also with a line drawn', async () => {
  const { ctx, page } = await open(); await step(page); same(await toast(page), 'Now pull the players to where they finish, then press Play.', 'after + Step'); await play(page); await page.waitForTimeout(80); same([await toast(page), await moves(page)], [FIRST, false], 'nobody moved');
  await page.evaluate(() => { document.getElementById('toast').classList.remove('show'); state.objects.push({ type: 'arrow', nx1: .2, ny1: .2, nx2: .5, ny2: .5, color: '#fff', w: 3 }); redrawAll(); loadPhase(0); }); await play(page); await page.waitForTimeout(80); same([await toast(page), await moves(page), await page.evaluate(() => state.currentPhase)], [FIRST, false, 1], 'only a line');
  await pull(page); await play(page); await page.waitForTimeout(60); same([await moves(page), await toast(page)], [true, ''], 'moved'); await ran(page); await page.waitForTimeout(80); same(await toast(page), SENT, 'the line after it'); await ctx.close();
  const p = inSteps(1, 'Only lines', 2); p.phases[1] = { objects: [{ type: 'arrow', nx1: .2, ny1: .2, nx2: .5, ny2: .5, color: '#fff', w: 3 }], tokens: structuredClone(p.phases[0].tokens) }; { const { ctx, page } = await open({ still: true, address: '/app#s=' + codeOf(p) }); await play(page); await page.waitForTimeout(60); assert(await moves(page), 'the play of somebody else plays as it came'); await ctx.close(); }
});
for (const size of ['smallest phone', 'iPhone', 'iPhone on its side']) test(`${size}: "+ Step" is in sight from the first second, and the line that the play is his leads to it`, async () => {
  const { ctx, page } = await open({ size, storage: NEW_HERE }); await page.waitForFunction(() => !document.getElementById('board-strip').hidden); await page.waitForTimeout(300); const [w, h] = SCREENS[size], words = () => page.evaluate(() => [...document.getElementById('board-strip').children].map(e => e.textContent.trim()).join(' ').replace(/\s+/g, ' '));   // not innerText: where the line wraps WebKit leaves the space out
  const top = q => page.evaluate(q => { const e = document.querySelector(q), r = e.getBoundingClientRect(); return [[2, 2], [r.width - 2, r.height - 2], [r.width / 2, r.height / 2]].every(([x, y]) => e.contains(document.elementFromPoint(r.x + x, r.y + y))); }, q);
  assert(/^Pull a player( to move it\. Start beside one to draw|\. Draw beside one)\.$/.test(await words()), await words()); assert(await top('#btn-add-phase'), 'the first line lies over + Step'); const line = await page.locator('#board-strip .bs-words').boundingBox(), b = await page.locator('#btn-add-phase').boundingBox(); assert(line.x + line.width <= b.x + 0.5 && line.height <= 38.5 && b.x + b.width <= w && b.y + b.height <= h + 0.5, JSON.stringify([line, b]));
  await pull(page, [40, -40]); await page.waitForFunction(() => /Make it move/.test(document.getElementById('board-strip').innerText), null, { timeout: 4000 }); same(await page.locator('#board-strip > button').allTextContents(), ['+ Step', 'Share', 'Save'], 'the buttons'); assert(/^(Yours, free|Half and full court are yours, free)\. Make it move: \+ Step Share Save$/.test(await words()), await words());
  for (const name of ['+ Step', 'Share', 'Save']) { const r = await page.locator('#board-strip > button', { hasText: name }).boundingBox(); assert(r.x >= 0 && r.x + r.width <= w && r.height >= 35.5, `${name}: ${JSON.stringify(r)}`); } const said = await page.locator('#board-strip .bs-words').evaluate(e => [e.scrollWidth <= e.clientWidth + 1, e.offsetHeight]); assert(said[0] && said[1] <= 38, `the words: ${said}`);
  if (process.env.OUT) await page.screenshot({ path: `${process.env.OUT}/yours-${w}.png` }); await press(page, page.locator('#board-strip > button').first()); await page.waitForTimeout(150); same([await steps(page), await toast(page)], [2, SAY], 'it makes step 2'); await ctx.close();
});
test('the line without "+ Step" when the free play is used', async () => {
  const { ctx, page } = await open({ storage: { courtdraw_free_play_guest: JSON.stringify({ id: 'x', at: 5, gone: true }), ...NEW_HERE } }); await pull(page, [40, -40]); await page.waitForFunction(() => document.getElementById('board-strip').classList.contains('says')); same(await page.locator('#board-strip > button').allTextContents(), ['Share', 'Save'], 'the buttons'); await ctx.close();
});
test('a shared play invites who has his free play still; the others read what stands there today', async () => {
  const friend = codeOf(inSteps(1, 'From a friend', 2)), address = '/app#s=' + friend, foot = page => page.evaluate(() => [...document.querySelectorAll('#share-footer :is(a, button)')].filter(e => e.offsetParent || e.getBoundingClientRect().width).map(e => e.textContent.trim()));
  const INVITE = ['Make your own play move, free'], TODAY = ['Animate all your own plays with Pro', 'Draw your own →'];
  for (const size of Object.keys(SCREENS)) for (const who of size === 'iPhone' ? [0, 1] : [0]) { const { ctx, page } = await open({ size, address, still: true, who: who ? somebody() : null }); await page.waitForTimeout(200); same(await foot(page), INVITE, `${size}, ${who}`); const a = page.locator('#share-footer-cta'), r = await a.boundingBox(), [w, h] = SCREENS[size]; assert(r.x >= 0 && r.x + r.width <= w && r.y + r.height <= h && r.height >= 39.5, `${size}: ${JSON.stringify(r)}`); assert(await a.evaluate(e => e.scrollWidth <= e.clientWidth), 'cut off');
    const at = await page.locator('#btn-play-anim').boundingBox(); assert(at.x + at.width <= r.x + 0.5 || at.y + at.height <= r.y + 0.5, `${size}: it lies over Play`); if (process.env.OUT) await page.screenshot({ path: `${process.env.OUT}/invite-${w}-${who}.png` });
    if (/iPhone$/.test(size)) { await press(page, '#share-footer-cta'); await page.waitForFunction(() => !document.body.classList.contains('share-view') && document.querySelector('.player-token') && window.__signInKnown && !planUnknown()); await page.waitForTimeout(500); same([await page.evaluate(() => state.courtId), await steps(page), await lock(page)], ['basketball_half', 1, false], 'his board'); } await ctx.close(); }
  for (const [what, more, want] of [['used', { storage: { courtdraw_free_play_guest: JSON.stringify({ id: 'x', at: 5, gone: true }) } }, TODAY], ['Pro', { who: somebody(), plan: 'pro' }, []], ['used, with an account', { who: somebody(), plays: [inSteps(20, 'Mine', 2)] }, []]]) { const { ctx, page } = await open({ address, still: true, ...more }); await page.waitForTimeout(200); same(await foot(page), want, what); await ctx.close(); }
  { const { ctx, page } = await open({ address: '/app#s=' + codeOf(inSteps(1, 'One', 1)), still: true }); same(await foot(page), ['Draw your own →'], 'a play with one step'); await ctx.close(); }
  { const { ctx, page } = await open({ address, still: true, storage: { courtdraw_free_court: 'padel' } }); assert(/court=padel&/.test(await page.getAttribute('#share-footer-cta', 'href')), 'not to a court that is locked for him'); await ctx.close(); }
  { const { ctx, page } = await open({ address, still: true }); await pull(page); await send(page); await page.waitForTimeout(100); same([await foot(page), await names(page)], [TODAY, [SENT_NAME]], 'changed and sent it is used'); await ctx.close(); }
});
test('a shared play opens at step 1 and plays once by itself; with less motion it waits; who touches it first is not disturbed', async () => {
  const p = inSteps(1, 'From a friend', 2), address = '/app#s=' + codeOf(p, 1), at = page => page.evaluate(() => state.currentPhase), begins = (page, ms = 4000) => page.waitForFunction(() => !!animInterval, null, { timeout: ms }).then(() => true, () => false);
  for (const size of ['iPhone', 'computer']) { const { ctx, page } = await open({ size }); await page.goto(BASE + '/404-nothing-here'); await page.goto(BASE + address); page.wrong = []; await page.waitForFunction(() => document.querySelector('.player-token')); same(await at(page), 0, 'step 1'); same(await page.evaluate(() => JSON.stringify(state.tokenPositions)), JSON.stringify(p.phases[0].tokens), 'the players of step 1'); assert(await begins(page), `${size}: it does not play`); await page.evaluate(() => { animSpeedMs = 300; }); await ran(page); same(await at(page), 1, 'at the end'); assert(!await begins(page, 1500), 'it plays twice'); same([await wall(page), page.wrong], [null, []], size); await press(page, '#btn-play-anim'); assert(await begins(page, 500), 'again with Play'); await ctx.close(); }
  { const { ctx, page } = await open({ address, still: true }); assert(!await begins(page, 2500), 'less motion: it plays'); same([await at(page), await page.locator('#btn-play-anim').isVisible()], [0, true], 'less motion'); await ctx.close(); }
  { const { ctx, page } = await open({}); await page.goto(BASE + '/404-nothing-here'); await page.goto(BASE + address); page.wrong = []; await page.waitForFunction(() => document.querySelector('.player-token')); await page.locator('#board-area').dispatchEvent('pointerdown', { bubbles: true }); assert(!await begins(page, 2500), 'somebody is at work'); await ctx.close(); }
  { const { ctx, page } = await open({ address: '/app#s=' + codeOf(inSteps(1, 'One', 1)) }); assert(!await begins(page, 2000), 'one step'); await ctx.close(); }
});
test('My Saved Plays: "Moves, free" beside his free one, "Moves with Pro" beside the others with steps, nothing with Pro', async () => {
  const plays = [inSteps(20, 'Flat', 1), inSteps(21, 'Old', 2), inSteps(22, 'New', 2), inSteps(23, 'Long', 4)], marks = async page => { await page.evaluate(() => openLibrary()); await page.waitForTimeout(250); return page.evaluate(() => [...document.querySelectorAll('#library-body .tactic-row')].map(r => [r.querySelector('.tactic-name').textContent, r.querySelector('.moves-mark')?.textContent || ''])); };
  for (const size of ['smallest phone', 'computer']) { const { ctx, page } = await open({ size, plays }); same(await marks(page), [['Long', 'Moves with Pro'], ['New', 'Moves, free'], ['Old', 'Moves with Pro'], ['Flat', '']], size); same(await page.evaluate(() => { const b = document.querySelector('#modal-library .modal-sheet'); return b.scrollWidth <= b.clientWidth; }), true, 'it fits'); if (process.env.OUT) await page.screenshot({ path: `${process.env.OUT}/marks-${SCREENS[size][0]}.png` }); await ctx.close(); }
  const { ctx, page } = await open({ who: somebody(...plays), plan: 'pro', plays }); same((await marks(page)).filter(m => m[1]), [], 'Pro'); await ctx.close();
});
test('the list of plays for a training says the same beside his own plays, in the same words', async () => {
  const plays = [inSteps(20, 'Flat', 1), inSteps(21, 'Old', 2), inSteps(22, 'New', 2), inSteps(23, 'Long', 4)], marks = async page => { await page.evaluate(() => openSessionBuilder('plan', { fresh: true })); await page.waitForFunction(() => window.sessionBuilder && document.querySelector('#modal-session.open')); await page.waitForTimeout(400); if (finger(page)) await press(page, '.sb-more'); await page.waitForTimeout(200); await page.waitForFunction(() => document.querySelectorAll('.sb-play').length > 3); return page.evaluate(() => [...document.querySelectorAll('.sb-play')].filter(b => b.entry.key === 'tacticId').map(b => [b.querySelector('b').textContent, b.querySelector('small').firstChild.textContent, b.querySelector('small i')?.textContent || '', b.querySelector('small i')?.className || '', b.getAttribute('aria-label')])); };
  const want = [['Long', 'My play', 'Moves with Pro', 'pro', 'Add Long. Moves with Pro'], ['New', 'My play', 'Moves, free', '', 'Add New. Moves, free'], ['Old', 'My play', 'Moves with Pro', 'pro', 'Add Old. Moves with Pro'], ['Flat', 'My play', '', '', 'Add Flat']];
  for (const size of ['smallest phone', 'computer']) { const { ctx, page } = await open({ size, plays }); same(await marks(page), want, size); if (process.env.OUT) await page.screenshot({ path: `${process.env.OUT}/training-marks-${SCREENS[size][0]}.png` }); await ctx.close(); }
  const { ctx, page } = await open({ who: somebody(...plays), plan: 'pro', plays }); same((await marks(page)).map(m => m[2]), ['', '', '', ''], 'Pro'); await ctx.close();
});
test('"Save as new" for his moving play says that the new one moves with Pro', async () => {
  const note = page => page.evaluate(() => [...document.querySelectorAll('.save-new-pro')].map(e => e.hidden ? '' : e.textContent)), { ctx, page } = await open({ plays: [inSteps(20, 'Flat', 1), inSteps(21, 'Mine', 2)] }); await load(page, 'Mine'); await pull(page); await page.evaluate(() => openSaveDialog()); await page.waitForTimeout(200); same(await note(page), ['The new one moves with Pro.', 'The new one moves with Pro.'], 'his moving play'); assert(await page.locator('#modal-save-quick .save-new-pro').isVisible(), 'not to be seen'); if (process.env.OUT) await page.screenshot({ path: `${process.env.OUT}/save-new.png` }); await page.evaluate(() => closeModal('modal-save-quick'));
  await load(page, 'Flat'); await page.evaluate(() => openSaveDialog()); same(await note(page), ['', ''], 'a play with one step'); await page.evaluate(() => closeModal('modal-save-quick')); await clear(page); await page.evaluate(() => openSaveDialog()); same(await note(page), ['', ''], 'a new drawing'); await ctx.close();
  { const plays = [inSteps(21, 'Mine', 2)], { ctx, page } = await open({ who: somebody(...plays), plan: 'pro', plays }); await load(page, 'Mine'); await page.evaluate(() => openSaveDialog()); same(await note(page), ['', ''], 'Pro'); await ctx.close(); }
});

// ── 7: who had Pro before ──
test('what is said after saving stays long enough to be read, and then comes the note for a guest', async () => {
  for (const who of [null, somebody()]) { const { ctx, page } = await open({ who }); if (who) await save(page, 'Flat'); await page.waitForTimeout(who ? 1400 : 0); await step(page); await pull(page); await save(page, 'Mine'); const says = '"Mine" is saved. It is your free moving play.'; same(await toast(page), says, 'at once');
    await page.waitForTimeout(3000); same(await toast(page), says, 'after three seconds'); if (!who) { await page.waitForTimeout(4500); assert(/^Saved on this device/.test(await toast(page)), await toast(page)); } await ctx.close(); }
});
test('after Pro: nothing is changed, the play saved last moves, longer ones are looked at step by step', async () => {
  const plays = [inSteps(20, 'First', 2), inSteps(21, 'Last', 2), inSteps(22, 'Long', 4)], who = somebody(...plays), before = JSON.stringify(accounts[who]), { ctx, page } = await open({ who, plays }); await load(page, 'Last'); await play(page); assert(await moves(page), 'the last one'); await ran(page);
  await load(page, 'First'); await play(page); await page.waitForTimeout(60); same([await moves(page), await wall(page)], [false, second('Last')], 'an older one'); await shut(page); await load(page, 'Long'); await play(page); await page.waitForTimeout(60); same([await moves(page), await wall(page)], [false, THIRD], 'a long one'); await shut(page); await page.evaluate(() => { nextPhase(); nextPhase(); nextPhase(); }); same([await page.evaluate(() => state.currentPhase), await steps(page)], [3, 4], 'step by step');
  same([JSON.stringify(accounts[who]) === before, await page.evaluate(() => state.savedTactics.map(t => [t.name, t.phases.length]))], [true, [['First', 2], ['Last', 2], ['Long', 4]]], 'the plays'); await load(page, 'First'); await page.evaluate(() => saveTactic(true)); same(await toast(page), '"First" is saved, with both steps. "Last" is your free moving play, this one moves with Pro.', 'an older one saved again'); await play(page); await page.waitForTimeout(60); same([await moves(page), await wall(page)], [false, second('Last')], 'it does not take the place'); await shut(page);
  same(await remove(page, 'Last'), QUESTION, 'deleting the last one'); await load(page, 'First'); await play(page); await page.waitForTimeout(60); same([await moves(page), await wall(page)], [false, USED], 'after that'); await ctx.close();
});
test('free, then Pro, then free again: the one saved last with Pro, also on another device', async () => {
  const who = somebody(), { ctx, page } = await open({ who }), plan = async p => { await page.evaluate(x => localStorage.setItem('t_plan', x), p); await ready(page); }; await step(page); await pull(page); await save(page, 'Before'); await page.waitForTimeout(150); await plan('pro'); for (const name of ['One', 'Two', 'Three']) { await clear(page); await step(page); await pull(page); await save(page, name); } await step(page); await page.evaluate(() => saveTactic(true)); same(await remove(page, 'Two'), 'Delete this play? This cannot be undone.', 'with Pro the short question'); await page.waitForTimeout(300); await plan('free');
  const other = await open({ who, size: 'computer' }); await other.page.waitForFunction(() => state.savedTactics.length === 3); for (const [p, where] of [[page, 'here'], [other.page, 'there']]) { await load(p, 'Before'); await play(p); await p.waitForTimeout(60); same([await moves(p), await wall(p)], [false, second('One')], where); await shut(p); await load(p, 'One'); await play(p); assert(await moves(p), `${where}: the last one`); await ran(p); } await other.ctx.close(); await ctx.close();
});

// ── 8: a training session ──
test('in a training session his free moving play moves, and in its link; the others stand still', async () => {
  const plays = [inSteps(20, 'Old', 2), inSteps(21, 'New', 2), inSteps(22, 'Long', 3)], { ctx, page } = await open({ plays }); await page.evaluate(() => withSessionScript(() => {})); await page.waitForFunction(() => window.sessionRun && window.sessionBuilder);
  const session = { id: 5, name: 'Tuesday', ts: 5, plays: ['20', '21', '22'].map(tacticId => ({ tacticId, duration: 5 })) }; await page.evaluate(s => sessionRun.start(s), session);
  for (const want of [false, true, false]) { await page.waitForTimeout(350); same(await page.locator('.sr-play').isVisible(), want, `it moves: ${want}`); await page.evaluate(() => document.querySelector('.sr-next').click()); } same(page.wrong, [], 'errors'); await ctx.close();
});

// ── 9: nothing new in the account ──
test('in the account it is a play like every other, with the word which one is free inside, and another device knows it', async () => {
  const who = somebody(), { ctx, page } = await open({ who }); await save(page, 'One step'); await step(page); await pull(page); await save(page, 'Two steps'); await page.waitForTimeout(300); const docs = Object.values(accounts[who]); same(docs.map(d => Object.keys(d).sort()), [['data', 'id', 'ts'], ['data', 'id', 'ts']], 'the documents'); const [one, two] = docs.map(d => Object.keys(JSON.parse(d.data)).sort()); same(two.filter(k => !one.includes(k)), ['free'], 'their fields'); await ctx.close();
  const again = await open({ who, size: 'iPad' }); await again.page.waitForFunction(() => state.savedTactics.length === 2); await load(again.page, 'Two steps'); await play(again.page); assert(await moves(again.page), 'on the other device'); await clear(again.page); await step(again.page); same(await wall(again.page), second('Two steps'), 'a second one there'); await shut(again.page); await remove(again.page, 'Two steps'); await again.page.waitForTimeout(300); await again.ctx.close();
  const third = await open({ who, storage: { courtdraw_free_play_guest: JSON.stringify({ id: 'x', at: 5, of: 'somebody else' }) } }); same(await lock(third.page), false, 'what another coach used on this device'); await third.ctx.close();
});

// ── One word: step ──
test('the board says step everywhere, also for screen readers', async () => {
  for (const plan of ['free', 'pro']) { const plays = [inSteps(20, 'Three', 3)], { ctx, page } = await open({ size: 'computer', who: somebody(...plays), plan, plays }); await load(page, 'Three'); await page.evaluate(() => { toggleCumulative(); enterPresentation(); }); await page.waitForTimeout(150); const old = await page.evaluate(() => { const all = []; for (const e of document.querySelectorAll('body *:not(script):not(style)')) { for (const a of ['aria-label', 'title', 'alt', 'placeholder']) if (/phase/i.test(e.getAttribute(a) || '')) all.push(`${a}: ${e.getAttribute(a)}`); for (const n of e.childNodes) if (n.nodeType === 3 && /phase/i.test(n.data)) all.push(n.data.trim().slice(0, 80)); } return all; });
    same(old, [], plan); same(await page.evaluate(() => [document.getElementById('phase-label').textContent, document.querySelector('.phase-dot.active').getAttribute('aria-label'), document.getElementById('pres-phase-label').textContent, document.getElementById('btn-add-phase').textContent]), ['Step 1 / 3', 'Step 1', 'Step 1 / 3', plan === 'pro' ? '+ Step' : '+ Step 🔒'], 'the bar'); await ctx.close(); }
});

// ── 10: no drawing is lost ──
test('two tabs: both keep their drawing; the one that was saved first moves, and the other can be saved too', async () => {
  const { ctx, page } = await open({ size: 'computer' }); await step(page); await pull(page); const other = await ctx.newPage(); other.setDefaultTimeout(8000); await ready(other); await step(other); await pull(other, [30, 60]); await play(other); assert(await moves(other), 'the second tab'); await ran(other); await save(page, 'Tab one'); const was = await other.evaluate(() => boardContent()); await play(other); await other.waitForTimeout(60); same([await wall(other), await other.evaluate(() => boardContent())], [second('Tab one'), was], 'its drawing stays'); await shut(other); await save(other, 'Tab two'); same([await toast(other), await other.evaluate(() => state.savedTactics.map(t => t.name))], ['"Tab two" is saved, with both steps. "Tab one" is your free moving play, this one moves with Pro.', ['Tab one', 'Tab two']], 'saved'); same(await other.evaluate(() => state.savedTactics.map(t => t.phases.length)), [2, 2], 'with both steps'); await play(page); assert(await moves(page), 'the first one moves on'); await ctx.close();
});
test('without a connection it is the same', async () => {
  const { ctx, page } = await open({ who: somebody() }); await page.evaluate(() => __net('off')); await ctx.setOffline(true); await step(page); await pull(page); await save(page, 'In the gym'); await play(page); assert(await moves(page), 'it stands still'); await ran(page); await clear(page); await step(page); same(await wall(page), second('In the gym'), 'a second one'); await ctx.close();
});
test('a guest who signs in takes his free play along; the first one of the account stays the one', async () => {
  const signIn = async (page, who, n) => { await page.evaluate(w => __signInAs(w), who); await page.waitForFunction(k => state.playsKey !== 'courtdraw_tactics_guest' && state.savedTactics.length === k && !planUnknown(), n); await page.waitForTimeout(300); };
  { const { ctx, page } = await open({ storage: { t_plan: 'free' } }); await step(page); await pull(page); await save(page, 'As a guest'); await signIn(page, somebody(), 1); await play(page); assert(await moves(page), 'signed in it stands still'); await ran(page); await clear(page); await step(page); same(await wall(page), second('As a guest'), 'another one'); await shut(page); await page.evaluate(() => __signInAs(null)); await page.waitForTimeout(300); await clear(page); await step(page); same(await wall(page), USED, 'signed out again'); await ctx.close(); }
  { const { ctx, page } = await open({ storage: { t_plan: 'free' } }); await step(page); await pull(page); await save(page, 'Gone'); await remove(page, 'Gone'); await signIn(page, somebody(), 0); await clear(page); await step(page); same(await wall(page), USED, 'used as a guest'); await ctx.close(); }
  { const first = inSteps(20, 'In the account', 2, { free: { at: 20 } }), { ctx, page } = await open({ storage: { t_plan: 'free' } }); await step(page); await pull(page); await save(page, 'As a guest'); await signIn(page, somebody(first), 2); same(await page.evaluate(() => state.savedTactics.map(t => t.phases.length)), [2, 2], 'nothing is lost'); await load(page, 'In the account'); await play(page); assert(await moves(page), 'the first one'); await ran(page); await load(page, 'As a guest'); await play(page); await page.waitForTimeout(60); same(await wall(page), second('In the account'), 'the other'); await ctx.close(); }
});
test('undo, clearing the board, another court and a reload bring the two steps back, and they move', async () => {
  const { ctx, page } = await open({ storage: { courtdraw_free_court: 'basketball_half' } }); await step(page); const first = await page.evaluate(() => JSON.stringify(state.tokenPositions)); await pull(page); const was = await page.evaluate(() => boardContent()), again = async what => { same([await steps(page), await page.evaluate(() => boardContent()) === was], [2, true], what); await page.evaluate(() => loadPhase(0)); await play(page); assert(await moves(page), `${what}: it stands still`); await ran(page); await page.evaluate(() => loadPhase(1)); };
  await page.evaluate(() => undo()); same([await steps(page), await page.evaluate(() => JSON.stringify(state.tokenPositions))], [2, first], 'undo'); await page.evaluate(() => redo()); await again('redo'); await clear(page); same([await steps(page), await lock(page)], [1, false], 'cleared'); await page.evaluate(() => undo()); await again('clear and undo');
  await page.evaluate(() => switchCourt('basketball_full')); await page.waitForTimeout(500); same(await steps(page), 1, 'another court'); await press(page, '#toast-cta-btn'); await page.waitForTimeout(400); await again('another court and back'); await page.waitForTimeout(400); await page.reload(); await page.waitForFunction(() => window.__signInKnown && document.querySelector('.player-token')); await page.evaluate(() => { window.events = []; animSpeedMs = 300; });
  const offer = page.locator('#toast-cta-btn'); await page.waitForTimeout(900); if (await steps(page) === 1) await press(page, offer); await page.waitForTimeout(500); same(await steps(page), 2, 'after a reload'); await play(page); assert(await moves(page) || await page.evaluate(() => state.currentPhase) === 0, 'after a reload it stands still'); await ctx.close();
});
test('saved plays count, the free saves are as before, and a lesson of the tour does not', async () => {
  const { ctx, page } = await open({ plays: [inSteps(20, 'Tour', 2, { _tutorial: true })] }); same(await lock(page), false, 'the tour'); await step(page); await pull(page); for (const n of ['A', 'B', 'C']) await save(page, n); await save(page, 'D'); same([(await wall(page))[3], await page.evaluate(() => state.savedTactics.length), await steps(page)], ['save_cap', 4, 2], 'the fourth save'); await ctx.close();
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
