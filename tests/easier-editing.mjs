// Moving the ball and removing a player, without looking for the right tool.
//
// Pulling the ball moves the ball with every tool, also with a finger that lands a
// little beside it. A player goes with the bin next to the name, or with a tap
// while Erase is on, and Undo brings it back.
//
// Run: node tests/easier-editing.mjs [part of a test name]      ENGINES=chromium,webkit

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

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
const srv = http.createServer((q, r) => {
  const f = path.join(ROOT, decodeURIComponent(q.url.split('?')[0]));
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'text/plain' });
  fs.createReadStream(f).pipe(r);
});
await new Promise(r => srv.listen(0, '127.0.0.1', r));
const BASE = `http://127.0.0.1:${srv.address().port}`;

// The code that opens and hides the bars, and the install banner, live in the
// script that loads Firebase, so that has to load.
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
const ANSWERED = JSON.stringify({ v: 1, choice: 'no', at: new Date().toISOString() });
const KNOWN = { cd_welcomed: '1', cd_board_hint: '1', cd_zoom_hint: '1', pwa_banner_dismissed: '1', toolbar_pinned: '1', courtdraw_matchday_dismissed: '1', courtdraw_matchchart_dismissed: '1' };
let browser, engine;
async function open([width, height], { court = 'tennis_singles', storage = {}, hash = '', touch = width < 1400 } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height }, screen: { width, height }, hasTouch: touch, isMobile: touch, serviceWorkers: 'block' });
  await ctx.addInitScript((s) => { for (const [k, v] of Object.entries(s)) if (v !== null && localStorage.getItem(k) === null) localStorage.setItem(k, v); },
    { courtdraw_privacy_choice: ANSWERED, courtdraw_free_court: court, ...KNOWN, ...storage });
  await ctx.route(u => u.origin !== BASE, r => r.abort());
  await ctx.route('https://www.gstatic.com/firebasejs/**', r => r.fulfill({ contentType: 'text/javascript', body: FIREBASE, headers: { 'access-control-allow-origin': '*' } }));
  await ctx.route(/\/(api|\.netlify\/functions)\//, r => r.fulfill({ contentType: 'application/json', body: '{"plays":[],"total":0}' }));
  const page = await ctx.newPage(); page.setDefaultTimeout(8000);
  page.wrong = []; page.on('pageerror', e => page.wrong.push(e.message));
  await page.goto(`${BASE}/courtdraw-app.html${hash ? '' : `?court=${court}`}${hash}`);
  await page.waitForFunction(() => document.querySelector('.player-token') && window._showPtChrome);
  await page.waitForTimeout(400);
  return { ctx, page };
}

const T = (team, label, x, y) => ({ team, label, pct: [x, y] });
const THREE = [T('blue', 'A', .3, .3), T('red', 'B', .7, .7), T('ball', '', .5, .5)];
const set = (page, tokens = THREE, phases = 1) => page.evaluate(([tokens, phases]) => {
  state.objects = []; state.tokenPositions = structuredClone(tokens); state.phases = Array.from({ length: phases }, () => ({ objects: [], tokens: structuredClone(tokens) })); state.currentPhase = 0;
  forgetSteps(); syncCanvas(); renderTokensFromState(); updatePhaseUI(); }, [tokens, phases]);
const middle = (page, i) => page.evaluate(i => { const b = document.querySelector(`.player-token[data-idx="${i}"]`).getBoundingClientRect(); return [b.x + b.width / 2, b.y + b.height / 2]; }, i);
const pull = async (page, [x, y], [dx, dy]) => { await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + dx / 2, y + dy / 2, { steps: 3 }); await page.mouse.move(x + dx, y + dy, { steps: 3 }); await page.mouse.up(); };
const names = page => page.evaluate(() => state.tokenPositions.map(t => t.label || 'ball').join());
const tap = (page, [x, y]) => page.mouse.click(x, y);
const bin = page => page.locator('.token-rename button');

for (const size of [[390, 844], [951, 586], [820, 1180], [1440, 900]]) test(`${size.join(' x ')}: pulling the ball moves the ball with every tool, and an arrow can start beside it`, async () => {
  const { ctx, page } = await open(size);
  const tools = await page.evaluate(() => [...document.querySelectorAll('.tb-btn[data-tool]')].map(b => b.dataset.tool)); assert(tools.length >= 8, tools.join());
  const reach = size[0] < 1400 ? 17 : 11;   // px beside its middle: a finger, a mouse
  for (const tool of new Set(tools)) for (const beside of [0, reach]) {
    await set(page); await page.evaluate(t => setTool(t), tool);
    const [x, y] = await middle(page, 2); await pull(page, [x + beside, y], [30, 40]);
    const [now, drawn, others] = [await middle(page, 2), await page.evaluate(() => state.objects.length), await page.evaluate(() => state.tokenPositions.slice(0, 2).map(t => t.pct.join()).join(' '))];
    assert(Math.hypot(now[0] - x - 30, now[1] - y - 40) < 4, `${tool}, ${beside} px beside: the ball is at ${now.map(Math.round)}, not ${Math.round(x + 30)},${Math.round(y + 40)}`);
    assert(!drawn, `${tool}: something was drawn`); assert(others === '0.3,0.3 0.7,0.7', `${tool}: ${others}`);
  }
  await set(page); await page.evaluate(() => setTool('arrow')); const [x, y] = await middle(page, 2);
  await pull(page, [x + 24, y], [60, 60]); assert(await page.evaluate(() => state.objects.length) === 1, 'no arrow beside the ball'); assert(await page.evaluate(() => state.tokenPositions[2].pct.join()) === '0.5,0.5', 'the ball moved with the arrow');
  await ctx.close();
});

test('a ball that touches a player: a finger on the ball takes the ball, one on the player the player', async () => {
  for (const size of [[390, 844], [951, 586]]) {
    const { ctx, page } = await open(size); await page.evaluate(() => setTool('arrow'));
    await set(page); const near = await page.evaluate(() => { const r = canvas.getBoundingClientRect(), k = state.portraitRotated ? r.height : r.width; return .3 + 18 / k; });
    const close = [THREE[0], THREE[1], T('ball', '', near, .3)];
    await set(page, close); let from = await middle(page, 2); await pull(page, from, [50, 50]); assert((await page.evaluate(() => state.tokenPositions.map(t => t.pct[0].toFixed(3)).join())).startsWith('0.300,0.700') && Math.hypot(...(await middle(page, 2)).map((v, i) => v - from[i] - 50)) < 4, `${size}: not the ball`);
    await set(page, close); from = await middle(page, 0); await pull(page, from, [50, 50]); assert(Math.hypot(...(await middle(page, 0)).map((v, i) => v - from[i] - 50)) < 4, `${size}: not the player`);
    await ctx.close();
  }
});

test('a player is moved by a pull with every tool, as before', async () => {
  const { ctx, page } = await open([951, 586]);
  for (const tool of ['select', 'arrow', 'eraser']) { await set(page); await page.evaluate(t => setTool(t), tool); const from = await middle(page, 0); await pull(page, from, [40, 40]); assert(Math.hypot(...(await middle(page, 0)).map((v, i) => v - from[i] - 40)) < 4 && await names(page) === 'A,B,ball', tool); }
  await ctx.close();
});

for (const size of [[382, 678], [951, 586], [1440, 900]]) test(`${size.join(' x ')}: a bin next to the name removes the player, and Undo brings it back in every phase`, async () => {
  const { ctx, page } = await open(size); await set(page, THREE, 3); await page.evaluate(() => { __updatePro(true, false, null, '', false, ''); setTool('arrow'); });
  for (const phase of [0, 1, 2]) {
    await page.evaluate(i => showPhase(i), phase); await tap(page, await middle(page, 1));
    const b = await bin(page).boundingBox(), f = await page.locator('.token-rename-input').boundingBox();
    assert(b && b.width >= 44 && b.height >= 44, `bin: ${JSON.stringify(b)}`); assert(b.x >= f.x + f.width && b.x - f.x - f.width < 12 && b.x + b.width <= size[0] && b.y + b.height <= size[1], `not next to the name: ${JSON.stringify([f, b])}`);
    assert(/Remove player B/.test(await bin(page).getAttribute('aria-label')), 'no name for a screen reader');
    await bin(page).click(); assert(await names(page) === 'A,ball', `phase ${phase + 1}: ${await names(page)}`); assert(!await page.locator('.token-rename').count(), 'the field stayed');
    await page.evaluate(() => undo()); assert(await names(page) === 'A,B,ball', `phase ${phase + 1}, Undo: ${await names(page)}`);
    await page.evaluate(() => redo()); assert(await names(page) === 'A,ball', 'Redo'); await page.evaluate(() => undo());
  }
  assert(await page.evaluate(() => { saveCurrentPhase(); return state.phases.map(p => p.tokens.length).join(); }) === '3,3,3', 'not back in every phase'); await ctx.close();
});

test('the field near the right and the lower edge stays on the screen with its bin', async () => {
  const { ctx, page } = await open([382, 678]); await set(page, [T('blue', 'A', .98, .02), T('red', 'B', .98, .98), T('red', 'C', .02, .5)]);
  for (const i of [0, 1, 2]) { await tap(page, await middle(page, i)); const b = await page.locator('.token-rename').boundingBox(); assert(b.x >= 0 && b.x + b.width <= 382 && b.y >= 0 && b.y + b.height <= 678, `${i}: ${JSON.stringify(b)}`); await page.keyboard.press('Escape'); assert(!await page.locator('.token-rename').count(), 'Escape'); }
  await ctx.close();
});

test('the name: a new one counts, an empty one keeps the old, and with the keyboard the bin works too', async () => {
  const { ctx, page } = await open([1440, 900]); await set(page); const field = page.locator('.token-rename-input');
  await tap(page, await middle(page, 0)); await field.fill('GK'); await page.keyboard.press('Enter'); assert(await names(page) === 'GK,B,ball', await names(page));
  await tap(page, await middle(page, 0)); await field.fill('  '); await page.keyboard.press('Enter'); assert(await names(page) === 'GK,B,ball', `empty: ${await names(page)}`);
  await tap(page, await middle(page, 0)); await field.fill('X'); await page.mouse.click(720, 780); assert(await names(page) === 'X,B,ball' && !await page.locator('.token-rename').count(), `beside it: ${await names(page)}`);
  await tap(page, await middle(page, 0)); await field.fill('ZZ'); await bin(page).focus(); assert(await page.locator('.token-rename').count() === 1, 'gone on the way to the bin'); await page.keyboard.press('Enter'); assert(await names(page) === 'B,ball', `keyboard: ${await names(page)}`);
  await page.evaluate(() => undo()); assert(await names(page) === 'X,B,ball', `the old name comes back: ${await names(page)}`); await ctx.close();
});

test('Erase removes a tapped player, not the ball, and Undo brings it back in every phase', async () => {
  for (const size of [[390, 844], [951, 586]]) {
    const { ctx, page } = await open(size); await set(page, THREE, 2); await page.evaluate(() => { __updatePro(true, false, null, '', false, ''); setTool('eraser'); });
    for (const phase of [0, 1]) {
      await page.evaluate(i => showPhase(i), phase); await tap(page, await middle(page, 0)); assert(await names(page) === 'B,ball', `${size}: ${await names(page)}`); assert(!await page.locator('.token-rename').count(), 'the name field as well');
      await page.evaluate(() => undo()); assert(await names(page) === 'A,B,ball', `Undo: ${await names(page)}`);
    }
    await tap(page, await middle(page, 2)); assert(await names(page) === 'A,B,ball', 'the ball went');
    await ctx.close();
  }
});

test('the long press still asks and removes', async () => {
  const { ctx, page } = await open([390, 844]); await set(page); let asked = ''; page.on('dialog', d => { asked = d.message(); d.accept(); });
  const [x, y] = await middle(page, 0); await page.mouse.move(x, y); await page.mouse.down(); await page.waitForTimeout(800); await page.mouse.up(); assert(/Remove player A/.test(asked) && await names(page) === 'B,ball', `${asked} ${await names(page)}`); await ctx.close();
});

test('on a court that is not theirs nothing is removed', async () => {
  const { ctx, page } = await open([390, 844], { court: 'football_full', storage: { courtdraw_free_court: 'padel' } }); if (await page.evaluate(() => courtIsLocked())) {
    await set(page); const at = await middle(page, 0); await page.evaluate(() => setTool('eraser')); await tap(page, at); assert(await names(page) === 'A,B,ball', await names(page)); }
  await ctx.close();
});

const only = process.argv[2]; let passed = 0, failed = 0;
for (engine of (process.env.ENGINES || 'chromium,webkit').split(',')) {
  const mine = tests.filter(t => (!t.only || t.only === engine) && (!only || t.name.includes(only)));
  if (!mine.length) continue;
  try { browser = await pw[engine].launch(); }
  catch (e) {
    if (process.env.CI || engine === 'chromium') throw e;
    console.log(`  – WebKit is not installed here: its ${mine.length} tests did NOT run`); continue;
  }
  const queue = [...mine];
  await Promise.all([1, 2, 3].map(async () => {
    for (let t; (t = queue.shift());) {
      try { await t.fn(); console.log(`  ✓ [${engine}] ${t.name}`); passed++; }
      catch (e) { console.log(`  ✗ [${engine}] ${t.name}\n      ${String(e.message).split('\n')[0]}`); failed++; }
    }
  }));
  await browser.close();
}
srv.close();
console.log(`\n${passed}/${passed + failed} passed`);
process.exit(failed || !passed ? 1 : 0);
