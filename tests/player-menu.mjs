// What a tap on a player does.
//
// It opens a small menu beside the player, Rename and Remove, and never the
// keyboard: only Rename does, with the field where the keyboard cannot cover it.
//
// Run: node tests/player-menu.mjs [part of a test name]      ENGINES=chromium,webkit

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
const PHONE = [390, 664], SIZES = [[360, 640], [390, 664], [750, 343], [820, 1106]];
const same = (a, b, msg = '') => assert(JSON.stringify(a) === JSON.stringify(b), `${msg} got ${JSON.stringify(a)}, expected ${JSON.stringify(b)}`);
const menu = page => page.locator('.player-menu'), field = page => page.locator('.token-text-input');
const press = (page, name) => menu(page).getByRole('menuitem', { name }).click();
const isUp = async page => [await menu(page).count(), await field(page).count(), await page.locator('.player-token.picked').count()].join();
const drawn = page => page.evaluate(() => state.objects.length);
const hold = async (page, [x, y]) => { await page.mouse.move(x, y); await page.mouse.down(); await page.waitForTimeout(750); await page.mouse.up(); };
// A keyboard that covers the lower part, as on an iPhone: the page keeps its size,
// and only what is seen of it gets smaller.
const keyboard = page => page.evaluate(() => { const v = new EventTarget(), h = innerHeight; Object.assign(v, { width: innerWidth, height: h, offsetLeft: 0, offsetTop: 0, scale: 1 }); Object.defineProperty(window, 'visualViewport', { configurable: true, value: v });
  window.__keys = up => { v.height = up ? Math.max(110, h - 300) : h; v.dispatchEvent(new Event('resize')); }; });
const seen = page => page.evaluate(() => { const b = document.querySelector('.token-text-input').getBoundingClientRect(), v = visualViewport; return b.top >= v.offsetTop && b.bottom <= v.offsetTop + v.height && b.left >= 0 && b.right <= innerWidth && document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2) === document.querySelector('.token-text-input'); });

// iOS offers the contacts of the phone for a field that looks like a person's name.
test('nothing about the field says that it wants the name of a person', async () => {
  const { ctx, page } = await open(PHONE); await set(page, THREE, 1);
  await tap(page, await middle(page, 1)); await press(page, 'Rename player B');
  const [tag, label, html, off] = await page.evaluate(() => { const e = document.activeElement; return [e.tagName, e.getAttribute('aria-label'), e.form.outerHTML, e.autocomplete]; });
  same([tag, label, off], ['INPUT', 'Text on player B', 'off']); assert(!/name/i.test(html), html);
  await ctx.close();
});

for (const size of [...SIZES, [1440, 900]]) test(`${size.join(' x ')}: a tap opens the menu and no text field; Remove removes, in every phase, and Undo brings the player back`, async () => {
  const { ctx, page } = await open(size); await set(page, THREE, 3); await page.evaluate(() => { __updatePro(true, false, null, '', false, ''); });
  await page.evaluate(() => { window.__fields = []; document.addEventListener('focusin', e => { if (e.target.matches('input, textarea, [contenteditable]')) __fields.push(e.target.className); }); });
  for (const [phase, tool] of [[0, 'arrow'], [1, 'select'], [2, 'text']]) {
    await page.evaluate(([i, t]) => { showPhase(i); setTool(t); }, [phase, tool]); await tap(page, await middle(page, 1)); same(await isUp(page), '1,0,1', tool);
    const r = await menu(page).evaluate(m => [...m.querySelectorAll('button')].map(b => { const q = b.getBoundingClientRect(); return [b.innerText.trim(), q.height >= 44, q.width >= 44, !!b.querySelector('svg')]; })); same(r, [['Rename', true, true, true], ['Remove', true, true, true]]);
    same(await page.evaluate(() => [document.querySelector('.picked').textContent, document.activeElement.className]), ['B', 'player-menu'], 'the ring, and no button chosen yet:'); await press(page, 'Remove player B'); same([await names(page), await isUp(page)], ['A,ball', '0,0,0'], `phase ${phase + 1}:`);
    await page.evaluate(() => undo()); same(await names(page), 'A,B,ball', 'Undo:');
  }
  same(await page.evaluate(() => __fields), [], 'the keyboard:'); same(await page.evaluate(() => { saveCurrentPhase(); return state.phases.map(p => p.tokens.length); }), [3, 3, 3]); same(page.wrong, []); await ctx.close();
});

for (const size of SIZES) test(`${size.join(' x ')}: for every player of all 38 courts the menu lies whole in the free part of the board, and not over the player`, async () => {
  const { ctx, page } = await open(size, { court: 'padel' }); await page.evaluate(() => { state.isPro = true; }); const wrong = [], ids = await page.evaluate(() => COURTS.map(c => c.id)); assert(ids.length >= 38, ids.length); let n = 0;
  for (const id of ids) {
    await page.evaluate(id => switchCourt(id, false), id); await page.waitForTimeout(330);
    const r = await page.evaluate(() => { const out = [], box = e => e.getBoundingClientRect(), shown = id => { const e = document.getElementById(id), b = box(e); return e.getClientRects().length && b.bottom > 0 && b.top < innerHeight ? b : null; };
      const h = shown('app-header'), low = ['phase-bar', 'toolbar'].map(shown).filter(Boolean).map(b => b.top), top = h ? h.bottom : 0, bottom = Math.min(innerHeight, ...low);
      for (const el of document.querySelectorAll('.player-token:not(.ball-token)')) { openPlayerMenu(+el.dataset.idx, el); const m = box(document.querySelector('.player-menu')), p = box(el);
        const inside = m.left >= 0 && m.right <= innerWidth && m.top >= top - .5 && m.bottom <= bottom + .5, over = m.left < p.right && m.right > p.left && m.top < p.bottom && m.bottom > p.top;
        const free = [...document.querySelectorAll('.player-menu button')].every(b => { const q = box(b); return b.contains(document.elementFromPoint(q.x + q.width / 2, q.y + q.height / 2)); });
        out.push(inside && !over && free ? '' : `${el.textContent}: ${JSON.stringify([m.x, m.y, m.width, m.height, p.x, p.y, top, bottom].map(Math.round))}`); }
      closePlayerMenu(); return out; });
    n += r.length; const bad = r.filter(Boolean); if (bad.length) wrong.push(`${id} ${bad[0]} (${bad.length})`);
  }
  assert(n > 400, `${n} players`); assert(!wrong.length, wrong.join('; ')); await ctx.close();
});

test('a tap beside it closes it and draws nothing, with every tool; a pull draws as always', async () => {
  for (const size of [PHONE, [1440, 900]]) {
    const { ctx, page } = await open(size), at = async () => { const b = await page.locator('#drawing-canvas').first().boundingBox(); return [b.x + b.width * .35, b.y + b.height * .5]; };
    for (const tool of ['arrow', 'circle', 'text', 'eraser', 'select', 'line']) {
      await set(page); await page.evaluate(t => { setTool(t); state.objects = [{ type: 'line', x1: 0, y1: 300, x2: 1000, y2: 300, color: '#ffffff', lineWidth: 3 }, { type: 'line', x1: 350, y1: 0, x2: 350, y2: 600, color: '#ffffff', lineWidth: 3 }, { type: 'line', x1: 500, y1: 0, x2: 500, y2: 600, color: '#ffffff', lineWidth: 3 }]; redrawAll(); }, tool);
      await (tool === 'eraser' ? hold : tap)(page, await middle(page, 1)); same(await isUp(page), '1,0,1', tool); await tap(page, await at()); same([await isUp(page), await drawn(page), await page.locator('#text-input-wrap.show').count(), await names(page)], ['0,0,0', 3, 0, 'A,B,ball'], `${size}, ${tool}:`);
    }
    await set(page); await page.evaluate(() => setTool('arrow')); await tap(page, await middle(page, 1)); const from = await at(); await pull(page, from, [70, 60]); same([await isUp(page), await drawn(page)], ['0,0,0', 1], `${size}, a pull:`);
    const o = await page.evaluate(() => { const o = state.objects[0], c = canvas.getBoundingClientRect(), p = o.points ? o.points[0] : [o.x1, o.y1]; return state.portraitRotated ? [c.right - p[1] / 600 * c.width, c.top + p[0] / 1000 * c.height] : [c.left + p[0] / 1000 * c.width, c.top + p[1] / 600 * c.height]; }); assert(Math.hypot(o[0] - from[0], o[1] - from[1]) < 3, `${size}: the arrow starts at ${o.map(Math.round)}, not ${from.map(Math.round)}`);
    same(page.wrong, []); await ctx.close();
  }
});

test('it also goes with a drag, a zoom, a turn of the phone, another phase, another court and Undo; another player takes it over', async () => {
  const { ctx, page } = await open(PHONE); await page.evaluate(() => { __updatePro(true, false, null, '', false, ''); }); const up = async i => { await tap(page, await middle(page, i)); same(await isUp(page), '1,0,1'); }, gone = async what => same(await isUp(page), '0,0,0', `${what}:`);
  await set(page, THREE, 2); await up(0); await tap(page, await middle(page, 1)); same([await isUp(page), await page.evaluate(() => document.querySelector('.picked').textContent)], ['1,0,1', 'B']);
  await pull(page, await middle(page, 1), [30, 30]); await gone('a drag'); await set(page, THREE, 2); await up(0); await pull(page, await middle(page, 1), [30, 30]); await gone('a drag of another'); await set(page, THREE, 2);
  await up(0); await page.evaluate(() => { state.zoom = 1.6; applyZoom(); }); await gone('a zoom'); await page.evaluate(() => resetZoom()); await up(1); await page.evaluate(() => nextPhase()); await gone('another phase'); await up(1); await tap(page, await middle(page, 2)); await gone('a tap on the ball');
  await up(1); await page.evaluate(() => undo()); await page.evaluate(() => { const b = boardNow(); state.tokenPositions[0].label = 'Z'; remember(b); }); await up(1); await page.evaluate(() => undo()); await gone('Undo');
  await up(0); await page.setViewportSize({ width: 664, height: 390 }); await page.waitForTimeout(400); await gone('a turn'); await up(0); await page.evaluate(() => switchCourt('padel', false)); await gone('another court'); await page.waitForTimeout(400); same(page.wrong, []); await ctx.close();
});

for (const size of SIZES) test(`${size.join(' x ')}: only Rename opens the field, and the keyboard never covers it, zoomed in or not`, async () => {
  const { ctx, page } = await open(size); await keyboard(page); const edge = [T('blue', 'A', .02, .5), T('red', 'B', .98, .98), T('red', 'C', .98, .02), T('blue', 'D', .5, .97), T('ball', '', .5, .5)];
  for (const zoom of [1, 2.2]) for (const i of [0, 1, 2, 3]) {
    await set(page, edge); await page.evaluate(([z, i]) => { state.zoom = 1; state.panX = state.panY = 0; syncCanvas(); if (z > 1) { state.zoom = z; applyZoom(); const b = document.querySelector(`.player-token[data-idx="${i}"]`).getBoundingClientRect(); state.panX += innerWidth * .35 - b.x - b.width / 2; state.panY += innerHeight * .36 - b.y; applyZoom(); } }, [zoom, i]); await page.waitForTimeout(250);
    await page.addStyleTag({ content: '#btn-reset-zoom { visibility: hidden; }' }); const at = await middle(page, i); await tap(page, at); same(await isUp(page), '1,0,1', `${i}, zoom ${zoom}`); const old = await page.evaluate(i => state.tokenPositions[i].label, i); await press(page, `Rename player ${old}`);
    assert(await field(page).evaluate(f => f === document.activeElement && f.selectionEnd - f.selectionStart === f.value.length), 'not ready to type'); same(await field(page).inputValue(), old); await page.evaluate(() => __keys(true)); assert(await seen(page), `${i}, zoom ${zoom}: behind the keyboard`); same(await isUp(page), '0,1,1');
    await page.keyboard.type('X' + i); await page.keyboard.press('Enter'); await page.evaluate(() => __keys(false)); same([await page.evaluate(i => state.tokenPositions[i].label, i), await isUp(page)], ['X' + i, '0,0,0']);
  }
  same(page.wrong, []); await ctx.close();
});

test('the name: Enter, the tick of the keyboard and a tap beside keep it, an empty one keeps the old, Escape leaves it', async () => {
  for (const size of [PHONE, [1440, 900]]) {
    const { ctx, page } = await open(size); await set(page); await page.evaluate(() => setTool('circle')); const rename = async (i, text) => { await tap(page, await middle(page, i)); await press(page, /Rename/); await field(page).fill(text); };
    await rename(0, 'GK'); await page.keyboard.press('Enter'); same(await names(page), 'GK,B,ball'); await rename(0, 'Leo'); await field(page).evaluate(f => f.blur()); same(await names(page), 'Leo,B,ball', 'the tick:');
    await rename(0, 'Max'); const [x, y] = await middle(page, 1); await tap(page, [x - 60, y + 50]); same([await names(page), await isUp(page), await drawn(page)], ['Max,B,ball', '0,0,0', 0], 'beside:'); await rename(0, '  '); await page.keyboard.press('Enter'); same(await names(page), 'Max,B,ball', 'empty:');
    await rename(0, 'No'); await page.keyboard.press('Escape'); same([await names(page), await isUp(page)], ['Max,B,ball', '0,0,0'], 'Escape:'); await page.evaluate(() => undo()); same(await names(page), 'Leo,B,ball', 'Undo:'); same(await field(page).count(), 0); same(page.wrong, []); await ctx.close();
  }
});

test('a long press opens the same menu and asks nothing; for the ball it holds Remove alone, and a tap on the ball opens nothing', async () => {
  const { ctx, page } = await open(PHONE); await set(page); let asked = 0; page.on('dialog', d => { asked++; d.dismiss(); });
  await hold(page, await middle(page, 0)); same(await isUp(page), '1,0,1'); same(await menu(page).locator('button').allInnerTexts(), ['Rename', 'Remove']); await press(page, 'Remove player A'); same(await names(page), 'B,ball');
  await tap(page, await middle(page, 1)); same(await isUp(page), '0,0,0', 'a tap on the ball:'); await hold(page, await middle(page, 1)); same(await menu(page).locator('button').allInnerTexts(), ['Remove']); await press(page, 'Remove the ball'); same(await names(page), 'B'); await page.evaluate(() => undo()); same(await names(page), 'B,ball'); same(asked, 0); await ctx.close();
});

test('in presentation mode too, and Escape closes the menu, not the presentation', async () => {
  const { ctx, page } = await open([1440, 900]); await set(page); await page.evaluate(() => { document.body.classList.add('presentation-mode'); syncCanvas(); }); await page.waitForTimeout(200);
  await tap(page, await middle(page, 1)); assert(await menu(page).isVisible(), 'not seen'); await page.keyboard.press('Escape'); same([await isUp(page), await page.evaluate(() => document.body.classList.contains('presentation-mode'))], ['0,0,0', true]);
  await tap(page, await middle(page, 1)); await press(page, /Rename/); await page.keyboard.press('Escape'); same([await isUp(page), await page.evaluate(() => document.body.classList.contains('presentation-mode'))], ['0,0,0', true], 'the field:'); await tap(page, await middle(page, 1)); await press(page, /Remove/); same(await names(page), 'A,ball'); await page.evaluate(() => undo()); same(await names(page), 'A,B,ball'); await ctx.close();
});

test('with the keyboard and for a screen reader', async () => {
  const { ctx, page } = await open([1440, 900]); await set(page, THREE, 2); await page.evaluate(() => { document.querySelector('.player-token').focus(); });
  same(await page.locator('#token-layer .player-token').evaluateAll(l => l.map(e => [e.getAttribute('role'), e.getAttribute('aria-label'), e.tabIndex])), [['button', 'Player A, Team A', 0], ['button', 'Player B, Team B', -1], ['button', 'Ball', -1]]);
  await page.keyboard.press('ArrowRight'); same(await page.evaluate(() => [document.activeElement.textContent, state.currentPhase]), ['B', 0]); await page.keyboard.press('Enter'); same(await page.evaluate(() => [document.querySelector('.player-menu').getAttribute('role'), document.querySelector('.player-menu').getAttribute('aria-label'), document.activeElement.innerText.trim()]), ['menu', 'Player B, Team B', 'Rename']);
  await page.keyboard.press('ArrowRight'); same(await page.evaluate(() => [document.activeElement.innerText.trim(), state.currentPhase]), ['Remove', 0]); await page.keyboard.press('Escape'); same(await page.evaluate(() => document.activeElement.textContent), 'B', 'back at the player:');
  await page.keyboard.press('Enter'); await page.keyboard.press('Enter'); await page.keyboard.type('Eva'); await page.keyboard.press('Enter'); same([await names(page), await page.evaluate(() => document.activeElement.getAttribute('aria-label'))], ['A,Eva,ball', 'Player Eva, Team B']);
  await page.keyboard.press('Enter'); await page.keyboard.press('Tab'); await page.keyboard.press('Enter'); same(await names(page), 'A,ball'); same(page.wrong, []); await ctx.close();
});

test('on a court that is not theirs there is no menu', async () => {
  const { ctx, page } = await open(PHONE, { court: 'football_full', storage: { courtdraw_free_court: 'padel' } }); await page.evaluate(() => { loadLibTactic({ courtId: 'football_full', objects: [], tokens: window.__getDefaultTokens('football_full'), name: 'x' }); }); assert(await page.evaluate(() => courtIsLocked()), 'not locked');
  await page.waitForTimeout(300); await tap(page, await middle(page, 3)); same(await menu(page).count(), 0); await ctx.close();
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
      try { await tried(t, engine, browser); console.log(`  ✓ [${engine}] ${t.name}`); passed++; }
      catch (e) { console.log(`  ✗ [${engine}] ${t.name}\n      ${String(e.message).split('\n')[0]}`); failed++; }
    }
  }));
  await browser.close();
}
srv.close();
console.log(`\n${passed}/${passed + failed} passed`);
process.exit(failed || !passed ? 1 : 0);
