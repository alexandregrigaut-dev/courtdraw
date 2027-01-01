// One own play with two steps moves for free: with and without an account, in full screen,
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
  await page.evaluate(() => { if (!window.events) { window.events = []; const g = gtag; gtag = (...a) => { if (a[0] === 'event') events.push([a[1], a[2]]); return g(...a); }; animSpeedMs = 300; } });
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
const moves = page => page.evaluate(() => !!animInterval);
const ran = page => page.waitForFunction(() => !animInterval);
const toast = page => page.evaluate(() => { const t = document.getElementById('toast'); return t.classList.contains('show') ? (t.querySelector('.upgrade-toast-msg') || t).textContent.trim() : ''; });
const wall = page => page.evaluate(() => { const w = document.getElementById('modal-paywall'); return w.classList.contains('open') ? [document.getElementById('paywall-hero-title').textContent, document.getElementById('paywall-reason').textContent, w.querySelector('.pw-free-box').hidden ? '' : document.getElementById('pw-free').textContent, events.filter(e => e[0] === 'paywall_shown').at(-1)?.[1].source] : document.querySelector('.modal-backdrop.open')?.id || null; });
const lock = page => page.evaluate(() => document.getElementById('btn-add-phase').textContent.includes('🔒'));
const steps = page => page.evaluate(() => state.phases.length);
const SAY = 'Step 2. Move your players, then press Play.', ALL = 'Your free play has two steps. With Pro all your plays move, in up to 5 steps.', SENT = "That's your play. Send it to your team.";
const THIRD = ['Step 3 comes with Pro', ALL, '', 'step_3'], second = name => [`${name} is your free moving play`, ALL, `Open ${name}`, 'second_moving_play'];
const shut = page => page.evaluate(() => closeModal('modal-paywall'));

// ── 1 and 3: the rule, and the way in ──
for (const [size, who] of [['iPhone', 0], ['iPad', 1], ['computer', 0], ['smallest phone', 1], ['iPhone on its side', 0]]) test(`${size}, ${who ? 'a free account' : 'a guest'}: step 2, move, Play, and it moves as often as they like`, async () => {
  const { ctx, page } = await open({ size, who: who ? somebody() : null }); same([await lock(page), await steps(page)], [false, 1], 'before'); await step(page); same([await toast(page), await steps(page), await lock(page), await wall(page)], [SAY, 2, true, null], 'step 2');
  await pull(page); const at = await page.locator('#btn-play-anim').boundingBox(), [w, h] = SCREENS[size]; assert(at && at.x >= 0 && at.x + at.width <= w && at.y + at.height <= h + 0.5 && at.height >= (size === 'computer' ? 30 : 39.5), `Play is not under the thumb: ${JSON.stringify(at)}`);
  for (let i = 0; i < 3; i++) { await press(page, '#btn-play-anim'); await page.waitForTimeout(60); assert(await moves(page), `run ${i + 1}: it does not move`); await ran(page); }
  await page.evaluate(() => loadPhase(0)); await pull(page, [40, 40]); await play(page); assert(await moves(page), 'changed it stands still'); await ran(page); same([await wall(page), page.wrong], [null, []], 'no Pro window'); await ctx.close();
});
test('Play with one step: step 2 and the same sentence, and before anybody has moved it is said again', async () => {
  const { ctx, page } = await open(); await play(page); await page.waitForTimeout(100); same([await toast(page), await steps(page), await page.evaluate(() => state.currentPhase), await wall(page)], [SAY, 2, 1, null], 'one step');
  await page.evaluate(() => { document.getElementById('toast').classList.remove('show'); loadPhase(0); }); await play(page); await page.waitForTimeout(100); same([await toast(page), await moves(page), await page.evaluate(() => state.currentPhase)], [SAY, false, 1], 'nobody has moved'); await ctx.close();
});
test('every speed, the loop and full screen, as with Pro', async () => {
  const { ctx, page } = await open({ size: 'computer' }); await step(page); await pull(page); assert(await page.locator('#anim-speed-select').isVisible() && await page.locator('#btn-loop').isVisible(), 'no speed'); await page.selectOption('#anim-speed-select', '1000'); await play(page); same([await moves(page), await page.evaluate(() => animSpeedMs)], [true, 1000], 'one second'); await play(page); same(await moves(page), false, 'stop');
  await page.evaluate(() => { animSpeedMs = 300; document.getElementById('toast').classList.remove('show'); enterPresentation(); }); await page.waitForTimeout(250); await press(page, '#pres-play-btn'); await page.waitForTimeout(60); assert(await moves(page), 'full screen'); await ran(page); same(await toast(page), '', 'nothing over the full screen'); await page.evaluate(() => exitPresentation()); await page.waitForTimeout(700); same(await toast(page), SENT, 'back from there'); await ctx.close();
});
test('saved it is changed as often as they like; deleted it makes room for another', async () => {
  for (const who of [null, somebody()]) { const { ctx, page } = await open({ who }); await step(page); await pull(page); await save(page, 'Give and go'); await play(page); assert(await moves(page), 'saved it stands still'); await ran(page); await pull(page, [-30, 30]); await page.evaluate(() => saveTactic(true)); await play(page); assert(await moves(page), 'updated it stands still'); await ran(page);
    await clear(page); same(await lock(page), true, 'another play'); await step(page); same(await wall(page), second('Give and go'), 'a second one'); await shut(page); await page.evaluate(() => { window.confirm = () => true; deleteTactic(0); }); same(await lock(page), false, 'after deleting it'); await step(page); await pull(page); await play(page); same([await moves(page), await wall(page)], [true, null], 'another one'); await ctx.close(); }
});
test('a ready-made play that is changed counts as his own, as it came it keeps its own rule', async () => {
  const { ctx, page } = await open(); await page.evaluate(() => loadCommunityPlay(_libraryPlays().find(t => t.id === 'basketball_pick_and_roll'))); await page.waitForTimeout(300); await play(page); await page.locator('#watch-window.open').waitFor(); await page.evaluate(() => closeWatch());
  await step(page); await pull(page); await play(page); same([await moves(page), await steps(page)], [true, 2], 'his own'); await ran(page); await save(page, 'My roll'); await page.evaluate(() => loadCommunityPlay(_libraryPlays().find(t => t.id === 'basketball_flex'))); await page.waitForTimeout(300); await step(page); same(await wall(page), second('My roll'), 'a second one'); await ctx.close();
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
    same(await toast(page), 'Link copied, paste it anywhere. Your play moves for everybody who opens it.', 'after the link'); const link = await page.evaluate(() => copied); await play(page); await ran(page); await page.waitForTimeout(100); assert(await toast(page) !== SENT, 'a second time'); await page.reload(); await page.waitForTimeout(600);
    const code = decodeURIComponent(new URL(link).searchParams.get('p')), his = JSON.parse(decodeURIComponent(Buffer.from(code, 'base64').toString())); same(his.phases.length, 2, 'two steps in the link'); await ctx.close();
    for (const size of ['iPhone', 'computer']) { const { ctx, page } = await open({ size, address: '/app#s=' + code, storage: { courtdraw_free_court: '' } }); assert(await page.evaluate(() => document.body.classList.contains('share-view')), 'not a shared play'); await press(page, '#btn-play-anim'); await page.waitForTimeout(60); assert(await moves(page), `${size}: the link stands still`); await ran(page); await page.waitForTimeout(80); assert(await toast(page) !== SENT, 'it is not his play'); assert(/draw your own/i.test(await page.textContent('#share-footer')), 'our line'); same(page.wrong, [], 'errors'); await ctx.close(); } }
});
test('a link with three steps, and of a second play, stays Pro', async () => {
  const { ctx, page } = await open({ plays: [inSteps(20, 'Old', 2), inSteps(21, 'New', 2), inSteps(22, 'Long', 3)] }); await load(page, 'Long'); await page.evaluate(() => shareLink()); same([await wall(page), await page.evaluate(() => window.copied)], [THIRD, undefined], 'three steps'); await shut(page); await load(page, 'Old'); await page.evaluate(() => shareLink()); same([await wall(page), await page.evaluate(() => window.copied)], [second('New'), undefined], 'the other one'); await shut(page); await load(page, 'New'); await page.evaluate(() => shareLink()); await page.waitForFunction(() => window.copied); await ctx.close();
});
test('a play from a link that is changed is his own: two steps move, three do not', async () => {
  for (const n of [2, 3]) { const p = inSteps(1, 'From a friend', n), code = Buffer.from(encodeURIComponent(JSON.stringify({ courtId: p.courtId, objects: [], tokens: p.tokens, positions: 2, phases: p.phases, currentPhase: 0 }))).toString('base64'), { ctx, page } = await open({ size: 'computer', address: '/app#s=' + code }); await play(page); assert(await moves(page), 'as it came'); await ran(page); await page.evaluate(() => loadPhase(0)); await pull(page, [0, 60]); await play(page); await page.waitForTimeout(60); same([await moves(page), await wall(page)], n === 2 ? [true, null] : [false, THIRD], `${n} steps, changed`); await ctx.close(); }
});

// ── 7: who had Pro before ──
test('after Pro: nothing is changed, the play saved last moves, longer ones are looked at step by step', async () => {
  const plays = [inSteps(20, 'First', 2), inSteps(21, 'Last', 2), inSteps(22, 'Long', 4)], who = somebody(...plays), before = JSON.stringify(accounts[who]), { ctx, page } = await open({ who, plays }); await load(page, 'Last'); await play(page); assert(await moves(page), 'the last one'); await ran(page);
  await load(page, 'First'); await play(page); await page.waitForTimeout(60); same([await moves(page), await wall(page)], [false, second('Last')], 'an older one'); await shut(page); await load(page, 'Long'); await play(page); await page.waitForTimeout(60); same([await moves(page), await wall(page)], [false, THIRD], 'a long one'); await shut(page); await page.evaluate(() => { nextPhase(); nextPhase(); nextPhase(); }); same([await page.evaluate(() => state.currentPhase), await steps(page)], [3, 4], 'step by step');
  same([JSON.stringify(accounts[who]) === before, await page.evaluate(() => state.savedTactics.map(t => [t.name, t.phases.length]))], [true, [['First', 2], ['Last', 2], ['Long', 4]]], 'the plays'); await load(page, 'First'); await page.evaluate(() => saveTactic(true)); same(await toast(page), '"First" is saved. It is your free moving play now, instead of "Last".', 'saved again'); await play(page); assert(await moves(page), 'now it is the last'); await ctx.close();
});

// ── 8: a training session ──
test('in a training session his free moving play moves, and in its link; the others stand still', async () => {
  const plays = [inSteps(20, 'Old', 2), inSteps(21, 'New', 2), inSteps(22, 'Long', 3)], { ctx, page } = await open({ plays }); await page.evaluate(() => withSessionScript(() => {})); await page.waitForFunction(() => window.sessionRun && window.sessionBuilder);
  const session = { id: 5, name: 'Tuesday', ts: 5, plays: ['20', '21', '22'].map(tacticId => ({ tacticId, duration: 5 })) }; await page.evaluate(s => sessionRun.start(s), session);
  for (const want of [false, true, false]) { await page.waitForTimeout(350); same(await page.locator('.sr-play').isVisible(), want, `it moves: ${want}`); await page.evaluate(() => document.querySelector('.sr-next').click()); } same(page.wrong, [], 'errors'); await ctx.close();
});

// ── 9: nothing new in the account ──
test('in the account a free play with two steps is a play like every other, and comes back on another device', async () => {
  const who = somebody(), { ctx, page } = await open({ who }); await save(page, 'One step'); await step(page); await pull(page); await save(page, 'Two steps'); await page.waitForTimeout(300); const docs = Object.values(accounts[who]); same(docs.map(d => Object.keys(d).sort()), [['data', 'id', 'ts'], ['data', 'id', 'ts']], 'the documents'); const [one, two] = docs.map(d => Object.keys(JSON.parse(d.data)).sort()); same(one, two, 'their fields'); await ctx.close();
  const again = await open({ who, size: 'iPad' }); await again.page.waitForFunction(() => state.savedTactics.length === 2); await load(again.page, 'Two steps'); await play(again.page); assert(await moves(again.page), 'on the other device'); await clear(again.page); await step(again.page); same(await wall(again.page), second('Two steps'), 'a second one there'); await again.ctx.close();
});

// ── 10: no drawing is lost ──
test('two tabs: both keep their drawing; the one that was saved moves, and the other can be saved too', async () => {
  const { ctx, page } = await open({ size: 'computer' }); await step(page); await pull(page); const other = await ctx.newPage(); other.setDefaultTimeout(8000); await ready(other); await step(other); await pull(other, [30, 60]); await play(other); assert(await moves(other), 'the second tab'); await ran(other); await save(page, 'Tab one'); const was = await other.evaluate(() => boardContent()); await play(other); await other.waitForTimeout(60); same([await wall(other), await other.evaluate(() => boardContent())], [second('Tab one'), was], 'its drawing stays'); await shut(other); await save(other, 'Tab two'); same([await toast(other), await other.evaluate(() => state.savedTactics.map(t => t.name))], ['"Tab two" is saved. It is your free moving play now, instead of "Tab one".', ['Tab one', 'Tab two']], 'saved'); await play(other); assert(await moves(other), 'saved it moves'); await ctx.close();
});
test('without a connection it is the same', async () => {
  const { ctx, page } = await open({ who: somebody() }); await page.evaluate(() => __net('off')); await ctx.setOffline(true); await step(page); await pull(page); await save(page, 'In the gym'); await play(page); assert(await moves(page), 'it stands still'); await ran(page); await clear(page); await step(page); same(await wall(page), second('In the gym'), 'a second one'); await ctx.close();
});
test('a guest who signs in keeps his play, and the one saved last moves', async () => {
  const who = somebody(inSteps(20, 'In the account', 2)), { ctx, page } = await open({ storage: { t_plan: 'free' } }); await step(page); await pull(page); await save(page, 'As a guest'); await page.evaluate(w => __signInAs(w), who); await page.waitForFunction(() => state.savedTactics.length === 2); await page.waitForTimeout(200); same(await page.evaluate(() => freeMovingPlay().name), 'As a guest', 'moves'); await load(page, 'In the account'); await play(page); await page.locator('#modal-paywall.open').waitFor(); same([await wall(page), await steps(page)], [second('As a guest'), 2], 'the other'); await ctx.close();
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
