// The free court is the first one a visitor uses. Looking is free: the list of
// courts, the zoom, a ready-made play. The first change to the board decides, or
// the first save, share or picture that worked.
//
// Run: node tests/first-use.mjs [part of a test name]      ENGINES=chromium,webkit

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
const KNOWN = { cd_welcomed: '1', cd_board_hint: '1', cd_zoom_hint: '1', cd_players_hint: '1', pwa_banner_dismissed: '1', toolbar_pinned: '1', courtdraw_matchday_dismissed: '1', courtdraw_matchchart_dismissed: '1' };
const PHONE = [390, 844], DESK = [1440, 900], BOTH = [PHONE, DESK];
let browser, engine;
// `at` is what comes after /app. No free court yet, unless `storage` has one.
async function open([width, height], at = '?court=football_full', storage = {}) {
  const touch = width < 1000;
  const ctx = await browser.newContext({ viewport: { width, height }, screen: { width, height }, hasTouch: touch, isMobile: touch, serviceWorkers: 'block', acceptDownloads: true });
  await ctx.addInitScript(s => {
    for (const [k, v] of Object.entries(s)) if (v !== null && localStorage.getItem(k) === null) localStorage.setItem(k, v);
    window.copied = [];
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: async t => { copied.push(t); } }, configurable: true });
    Object.defineProperty(navigator, 'share', { value: undefined, configurable: true, writable: true });
  }, { courtdraw_privacy_choice: ANSWERED, ...KNOWN, ...storage });
  await ctx.route(u => u.origin !== BASE, r => r.abort());
  await ctx.route('https://www.gstatic.com/firebasejs/**', r => r.fulfill({ contentType: 'text/javascript', body: FIREBASE, headers: { 'access-control-allow-origin': '*' } }));
  await ctx.route(/\/(api|\.netlify\/functions)\//, r => r.fulfill({ contentType: 'application/json', body: '{"plays":[],"total":0}' }));
  const page = await ctx.newPage(); page.setDefaultTimeout(8000);
  page.wrong = []; page.on('pageerror', e => page.wrong.push(e.message));
  await page.goto(`${BASE}/courtdraw-app.html${at}`); await ready(page);
  return { ctx, page };
}
async function ready(page) {
  await page.waitForFunction(() => document.querySelector('.player-token') && window._showPtChrome && window.__getFormations);
  await page.evaluate(() => { window.said = []; for (const n of ['showToast', 'showUpgradeToast']) { const real = window[n]; window[n] = (m, ...x) => { said.push(m); real(m, ...x); }; } });
  await page.waitForTimeout(400);
}
const free = page => page.evaluate(() => localStorage.getItem('courtdraw_free_court') || null);
const is = async (page, want, what) => { const got = await free(page); assert(got === want, `${what}: the free court is ${got}, not ${want}`); };
const fine = page => assert(!page.wrong.length, page.wrong.join(' | '));
const middle = async loc => { const b = await loc.boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2]; };
const PLAYER = '.player-token:not(.ball-token)', BALL = '.ball-token';
// The first one that no message lies over.
const inReach = (page, what) => page.evaluate(w => [...document.querySelectorAll(w)].map(e => { const b = e.getBoundingClientRect(); return [e, b.x + b.width / 2, b.y + b.height / 2]; })
  .find(([e, x, y]) => document.elementFromPoint(x, y)?.closest('.player-token') === e).slice(1), what);
async function pull(page, what, by = [40, 30]) {
  const [x, y] = Array.isArray(what) ? what : await inReach(page, what);
  await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + by[0] / 2, y + by[1] / 2, { steps: 3 }); await page.mouse.move(x + by[0], y + by[1], { steps: 3 }); await page.mouse.up();
}
// A free place on the court, away from every player.
const emptyPlace = page => page.evaluate(() => {
  const c = document.getElementById('drawing-canvas').getBoundingClientRect(), t = [...document.querySelectorAll('.player-token')].map(e => e.getBoundingClientRect()).map(b => [b.x + b.width / 2, b.y + b.height / 2]);
  let best = null;
  for (let x = c.left + 50; x < c.right - 50; x += 8) for (let y = c.top + 50; y < c.bottom - 50; y += 8) {
    if (document.elementFromPoint(x, y)?.id !== 'drawing-canvas') continue;
    const d = Math.min(...t.map(p => Math.hypot(p[0] - x, p[1] - y))); if (!best || d > best[2]) best = [x, y, d];
  }
  return best.slice(0, 2);
});
const draw = async page => { await page.evaluate(() => setTool('arrow')); await pull(page, await emptyPlace(page), [22, 14]); };
const menu = async (page, item) => { const [x, y] = await middle(page.locator(PLAYER).first()); await page.mouse.click(x, y); await page.locator('.player-menu').waitFor(); if (item) await page.locator('.player-menu button', { hasText: item }).click(); };
const sheet = async page => { await page.evaluate(() => openPlayersSheet()); await page.waitForTimeout(150); };
const pick = async (page, id) => { await page.evaluate(i => { openCourtPicker(); [...document.querySelectorAll('.court-card')].find(c => c.querySelector('.court-card-name').textContent === COURTS.find(k => k.id === i).name).click(); }, id); await page.waitForTimeout(450); };
const save = async page => { await page.evaluate(() => openSaveDialog()); await page.locator('[onclick="quickSaveTactic()"]').click(); await page.waitForTimeout(100); };
const png = async page => { const d = page.waitForEvent('download'); await page.evaluate(() => { exportPNG(); }); await d; await page.waitForTimeout(50); };
// A play in steps asks first whether it goes as a link or as a video.
const share = async page => { await page.evaluate(() => { shareBoard(); if (document.getElementById('modal-share').classList.contains('open')) document.getElementById('share-as-link').click(); }); await page.waitForTimeout(150); };
const PLAY = { courtId: 'handball', name: 'A play', objects: [{ type: 'arrow', color: '#ffffff', lineWidth: 3, x1: 200, y1: 200, x2: 300, y2: 300 }], tokens: [{ team: 'blue', label: '1', pct: [0.3, 0.3] }, { team: 'red', label: '2', pct: [0.7, 0.6] }, { team: 'ball', label: '', pct: [0.5, 0.5] }] };
const load = async (page, play = PLAY) => { await page.evaluate(p => { document.querySelectorAll('.modal-backdrop.open').forEach(m => closeModal(m.id)); loadLibTactic(p); boardIsKept(); }, play); await page.waitForTimeout(200); };
const TENNIS = { ...PLAY, courtId: 'tennis_singles' };

const CHANGES = {
  'a player is moved': page => pull(page, PLAYER),
  'the ball is moved': page => pull(page, BALL),
  'a player is switched off in the panel': async page => { await sheet(page); await page.locator('#players-sheet [data-who]').first().click(); },
  'a quick choice in the panel': async page => { await sheet(page); await page.locator('#players-sheet button', { hasText: 'Only the ball' }).click(); },
  'a player is added': async page => { await sheet(page); await page.locator('#players-sheet [data-plus]').first().click(); },
  'Remove in the menu': page => menu(page, 'Remove'),
  'the eraser on a player': async page => { await page.evaluate(() => setTool('eraser')); const [x, y] = await middle(page.locator(PLAYER).first()); await page.mouse.click(x, y); },
  'Rename': async page => { await menu(page, 'Rename'); await page.locator('.token-text-input').fill('Leo'); await page.keyboard.press('Enter'); },
  'a formation': async page => { await page.evaluate(() => openFormationsPanel()); await page.locator('#formations-panel button.fp-chip').last().click(); },
};
const USES = {
  'a drawing': draw,
  'a word on the court': async page => { await page.evaluate(() => setTool('text')); const [x, y] = await emptyPlace(page); await page.mouse.click(x, y); await page.locator('#text-input-field').fill('Go'); await page.keyboard.press('Enter'); },
  'Save': save, 'Share': share, 'PNG': png,
};
for (const [name, act] of Object.entries({ ...CHANGES, ...USES })) test(`claims: ${name}`, async () => {
  for (const size of BOTH) {
    const { ctx, page } = await open(size); await is(page, null, 'before'); await act(page); await page.waitForTimeout(80); await is(page, 'football_full', size.join()); fine(page);
    assert(await page.evaluate(() => courtIsLocked('padel') && !courtIsLocked('football_half') && !courtIsLocked('whiteboard')), 'the locks do not fit'); await ctx.close();
  }
});

test('claims with a finger: a player, and a line', async () => {
  for (const act of [page => PLAYER, page => emptyPlace(page)]) {
    const { ctx, page } = await open(PHONE); const at = await act(page), [x, y] = Array.isArray(at) ? at : await middle(page.locator(at).first());
    const c = engine === 'chromium' ? await ctx.newCDPSession(page) : null; if (!c) { await ctx.close(); continue; }
    const send = (type, touchPoints) => c.send('Input.dispatchTouchEvent', { type, touchPoints });
    await send('touchStart', [{ x, y }]); for (let i = 1; i < 6; i++) await send('touchMove', [{ x: x + i * 6, y: y + i * 5 }]); await send('touchEnd', []);
    await page.waitForTimeout(80); await is(page, 'football_full', 'finger'); await ctx.close();
  }
});

test('looking claims nothing: the list, a search, another court, zoom, bars, the panel, a menu, a turn', async () => {
  for (const size of BOTH) {
    const { ctx, page } = await open(size); const none = what => is(page, null, `${what}, ${size}`);
    await page.evaluate(() => { openCourtPicker(); filterCourts('hand'); }); await none('the list'); await page.evaluate(() => closeModal('modal-court-picker'));
    await pick(page, 'handball'); await pick(page, 'basketball_half'); await pick(page, 'football_full'); await none('other courts');
    await page.evaluate(() => { state.zoom = 1.6; applyZoom(); resetZoom(); }); await none('zoom');
    await sheet(page); await page.locator('#players-sheet button', { hasText: 'Everyone' }).click(); await none('Everyone, when everyone is on'); await page.locator('.ps-done').click();
    await menu(page); await page.keyboard.press('Escape'); await none('the menu of a player');
    await menu(page, 'Rename'); await page.keyboard.press('Enter'); await none('Rename without a change');
    await menu(page, 'Rename'); await page.locator('.token-text-input').fill('X'); await page.keyboard.press('Escape'); await none('Rename that was left');
    await page.evaluate(() => { openFormationsPanel(); closeFormationsPanel(); openSaveDialog(); }); await none('the save window'); await page.evaluate(() => closeModal('modal-save-quick'));
    const [x, y] = await emptyPlace(page); await page.mouse.click(x, y); await none('a tap on the court');
    await page.setViewportSize({ width: size[1], height: size[0] }); await page.waitForTimeout(300); await none('a turn');
    assert(!(await page.evaluate(() => said.join('|'))).includes('yours, free'), 'it is said all the same'); fine(page); await ctx.close();
  }
});

test('two fingers that zoom claim nothing and move nobody, also with one of them on a player', async () => {
  const { ctx, page } = await open(PHONE), c = await ctx.newCDPSession(page); const send = (type, touchPoints) => c.send('Input.dispatchTouchEvent', { type, touchPoints });
  const [x, y] = await middle(page.locator(PLAYER).first()), at = () => page.evaluate(() => JSON.stringify(state.tokenPositions)), before = await at(), out = y > 422 ? -1 : 1;
  await send('touchStart', [{ x, y, id: 1 }]); await send('touchMove', [{ x: x + 4, y: y + 9, id: 1 }]);
  await send('touchStart', [{ x: x + 4, y: y + 9, id: 1 }, { x, y: y + 120 * out, id: 2 }]);
  for (let i = 1; i < 8; i++) await send('touchMove', [{ x: x + 4 + i, y: y + 9 - 5 * i * out, id: 1 }, { x, y: y + (120 + 12 * i) * out, id: 2 }]);
  await send('touchEnd', []); await page.waitForTimeout(700);
  assert(await page.evaluate(() => state.zoom) > 1.1, 'it did not zoom'); assert(await at() === before, 'the player was moved'); assert(!await page.locator('.player-menu').count(), 'a menu opened'); await is(page, null, 'after the zoom');
  await page.evaluate(() => resetZoom()); await pull(page, PLAYER); await is(page, 'football_full', 'moved after it'); await ctx.close();
}, 'chromium');

test('a ready-made play: looking at it claims nothing, changing or saving it claims its court', async () => {
  for (const size of BOTH) for (const act of [CHANGES['a player is moved'], save, share, draw]) {
    const { ctx, page } = await open(size, ''); await load(page); await page.evaluate(() => { toggleAnimation(); stopAnimation(); document.querySelectorAll('.modal-backdrop.open').forEach(m => closeModal(m.id)); }); await page.waitForTimeout(250); await is(page, null, 'only looked at');
    await act(page); await page.waitForTimeout(80); await is(page, 'handball', size.join()); await ctx.close();
  }
});

test('clearing a play that was opened to look at claims nothing', async () => {
  const { ctx, page } = await open(PHONE); await load(page); await page.evaluate(() => clearBoard()); await is(page, null, 'cleared'); await ctx.close();
});

test('a shared board is not the choice of who looks at it', async () => {
  const { ctx, page } = await open(PHONE); await share(page); const url = await page.evaluate(() => copied[0]); assert(url, 'no link'); await ctx.close();
  for (const size of BOTH) { const o = await open(size, '#s=' + decodeURIComponent(url.split('p=')[1])); assert(await o.page.evaluate(() => document.body.classList.contains('share-view')), 'not the shared view'); await pull(o.page, PLAYER); await is(o.page, null, size.join()); await o.ctx.close(); }
});

test('what failed, was closed, or belongs to a plan claims nothing', async () => {
  for (const size of BOTH) {
    const { ctx, page } = await open(size); const none = what => is(page, null, `${what}, ${size}`);
    for (const f of ['exportPDF', 'exportClip']) { await page.evaluate(n => window[n](), f); await page.waitForTimeout(100); await none(f); await page.evaluate(() => { closeModal('modal-paywall'); document.querySelectorAll('.modal-backdrop.open').forEach(m => m.classList.remove('open')); }); }
    await page.evaluate(() => enterPresentation()); await page.waitForTimeout(200); await none('the full screen: only looking'); await page.evaluate(() => exitPresentation()); await page.waitForTimeout(200);
    await page.evaluate(() => { navigator.share = () => Promise.reject(Object.assign(new Error('closed'), { name: 'AbortError' })); Object.defineProperty(screen, 'width', { value: 390 }); shareBoard(); }); await page.waitForTimeout(100); await none('a share sheet that was closed');
    await page.evaluate(() => { window.real = Storage.prototype.setItem; Storage.prototype.setItem = () => { throw new Error('full'); }; }); await save(page); assert(await page.evaluate(() => said.join('|').includes('is not saved')), 'it was saved'); await page.evaluate(() => { Storage.prototype.setItem = real; }); await none('a save that failed'); assert(await page.evaluate(() => !state.freeCourt), 'kept in the page');
    await page.evaluate(() => { HTMLCanvasElement.prototype.toBlob = function (f) { f(null); }; exportPNG().catch(() => {}); }); await page.waitForTimeout(400); await none('a picture that failed'); await ctx.close();
  }
});

test('Undo does not give the choice back', async () => {
  for (const size of BOTH) { const { ctx, page } = await open(size); await pull(page, PLAYER); await page.evaluate(() => undo()); await is(page, 'football_full', size.join()); assert(await page.evaluate(() => courtIsLocked('padel')), 'padel is open'); await ctx.close(); }
});

test('the first tennis board, before a sport is chosen: only a drawing, a save, a share or a picture claims it', async () => {
  for (const size of BOTH) {
    const { ctx, page } = await open(size, ''); await page.evaluate(() => closeModal('modal-court-picker')); await page.waitForTimeout(200);
    for (const [name, act] of Object.entries(CHANGES)) if (name !== 'a formation') { await act(page); await page.waitForTimeout(60); await page.evaluate(() => { closePlayersSheet(); closePlayerMenu(); setTool('arrow'); undo(); }); await page.waitForTimeout(60); await is(page, null, `${name}, ${size}`); }
    await pull(page, PLAYER); await page.waitForTimeout(500); await page.reload(); await ready(page); await page.evaluate(() => closeModal('modal-court-picker')); assert(await page.evaluate(() => !boardIsUntouched()), 'the board did not come back'); await pull(page, PLAYER); await is(page, null, 'after a reload');
    await pick(page, 'handball'); await is(page, null, 'handball is only picked'); await pull(page, PLAYER); await is(page, 'handball', 'handball is used'); fine(page); await ctx.close();
  }
  for (const [name, act] of Object.entries(USES)) { const { ctx, page } = await open(PHONE, ''); await page.evaluate(() => closeModal('modal-court-picker')); await page.waitForTimeout(200); await act(page); await page.waitForTimeout(80); await is(page, 'tennis_singles', name); await ctx.close(); }
});

test('tennis that was chosen is like every other court: from the list, by a link, by a play, also after a reload', async () => {
  for (const size of BOTH) for (const [how, at, go] of [['list', '', page => pick(page, 'tennis_singles')], ['link', '?court=tennis_singles'], ['play', '', page => load(page, TENNIS)],
    ['reload', '', async page => { await load(page, TENNIS); await page.waitForTimeout(500); await page.reload(); await ready(page); }]]) {
    const { ctx, page } = await open(size, at); await go?.(page); await page.evaluate(() => document.querySelectorAll('.modal-backdrop.open').forEach(m => closeModal(m.id))); await page.waitForTimeout(250); await is(page, null, how); await pull(page, PLAYER); await is(page, 'tennis_singles', `${how}, ${size}`); await ctx.close();
  }
});

test('a link to tennis is a choice, also when an older board of theirs comes back with it', async () => {
  const { ctx, page } = await open(PHONE, ''); await page.evaluate(() => closeModal('modal-court-picker')); await page.waitForTimeout(250); await pull(page, PLAYER); await page.waitForTimeout(500);
  await page.goto(`${BASE}/courtdraw-app.html?court=tennis_singles`); await ready(page); assert(await page.evaluate(() => !boardIsUntouched()), 'the board did not come back'); await is(page, null, 'before'); await pull(page, PLAYER); await is(page, 'tennis_singles', 'after'); await ctx.close();
});

test('half and full court stay one choice, and the Whiteboard costs nothing', async () => {
  const { ctx, page } = await open(PHONE, '?court=basketball_half'); await pull(page, PLAYER); await is(page, 'basketball_half', 'half'); await pick(page, 'basketball_full'); assert(await page.evaluate(() => state.courtId === 'basketball_full'), 'the full court is locked'); await pull(page, PLAYER); await is(page, 'basketball_half', 'full'); await ctx.close();
  const w = await open(PHONE); await pick(w.page, 'whiteboard'); await draw(w.page); await sheet(w.page); await w.page.locator('#players-sheet [data-plus]').first().click(); await save(w.page); await share(w.page); await is(w.page, null, 'the Whiteboard'); await w.ctx.close();
});

test('Pro and Club are never touched, not even while their plan is still loading', async () => {
  for (const plan of [{ isPro: true }, { isClub: true }]) { const { ctx, page } = await open(DESK); await page.evaluate(p => Object.assign(state, p), plan); await pull(page, PLAYER); await share(page); await png(page); await is(page, null, JSON.stringify(plan)); await ctx.close(); }
  for (const pro of [true, false]) {
    const { ctx, page } = await open(PHONE); await page.evaluate(() => { window.__currentUser = { uid: 'u1' }; window.__planState = null; }); await pull(page, PLAYER); await is(page, null, 'not known yet');
    await page.evaluate(() => switchCourt('padel')); await page.waitForTimeout(300); await page.evaluate(p => { state.isPro = p; window.__planState = { uid: 'u1', isPro: p }; }, pro); await page.waitForTimeout(1500); await is(page, pro ? null : 'football_full', `pro: ${pro}`); await ctx.close();
  }
});

test('who has a free court keeps it, and hears nothing again', async () => {
  for (const size of BOTH) { const { ctx, page } = await open(size, '?court=handball', { courtdraw_free_court: 'handball' }); await pull(page, PLAYER); await share(page); await page.waitForTimeout(1200); await is(page, 'handball', size.join()); assert(!/yours, free/i.test(await page.evaluate(() => said.join('|') + document.getElementById('board-strip').textContent)), 'said again'); await ctx.close(); }
});

test('it is said once, on its own court, and not over another message', async () => {
  const { ctx, page } = await open(PHONE, '?court=handball'), row = page.locator('#board-strip'); await page.evaluate(() => { window.times = 0; const s = sayInRow; sayInRow = (k, ...x) => { const r = s(k, ...x); if (k === 'yours' && r) times++; return r; }; });
  await pull(page, PLAYER); await page.waitForTimeout(1100); assert(/^Yours, free\./.test(await row.innerText()), await row.innerText()); await pull(page, BALL); await page.waitForTimeout(1200); assert(await page.evaluate(() => times) === 1, `said ${await page.evaluate(() => times)} times`); await ctx.close();
  const o = await open(PHONE, '?court=handball'); await share(o.page); await o.page.waitForTimeout(1200); assert(/Link copied/.test(await o.page.locator('#toast').innerText()) && !await o.page.locator('#board-strip').isVisible(), 'both at once'); await o.page.waitForFunction(() => document.getElementById('board-strip').textContent === 'This court is yours, free.', null, { timeout: 9000 }); await o.ctx.close();
});

test('the list says what is true', async () => {
  const { ctx, page } = await open(PHONE); await page.evaluate(() => openCourtPicker()); const text = await page.locator('#court-grid-container').innerText();
  assert(text.includes('The first court you use is yours, free. Basketball and football: half and full court.') && !text.includes('draw on is yours'), text.slice(0, 200)); await ctx.close();
});

test('the first words are away while the Players panel is open', async () => {
  for (const size of BOTH) {
    const { ctx, page } = await open(size, '?court=football_full', { cd_board_hint: null }), hint = size === PHONE ? page.locator('#board-strip') : page.locator('#board-hint'); await hint.waitFor({ state: 'visible' });
    await page.locator('#btn-players').click(); await page.waitForTimeout(250); assert(!await hint.isVisible(), 'over the open panel'); await page.locator('.ps-done').click(); await page.waitForTimeout(250); assert(await hint.isVisible(), 'not back, though nothing was done');
    await page.locator('#btn-players').click(); await page.locator('#players-sheet [data-who]').first().click(); await page.locator('.ps-done').click(); await page.waitForTimeout(250); assert(!await hint.isVisible(), 'back after a change'); await ctx.close();
  }
});

// ── A court that is not theirs: look, play, save as it is. Nothing changes it. ──
const OFF = [{ team: 'blue', label: '9', pct: [0.4, 0.8], own: true }];   // somebody they added, and put off
const FOREIGN = { ...PLAY, courtId: 'football_full', phases: [{ objects: PLAY.objects, tokens: PLAY.tokens, off: OFF }, { objects: [], tokens: PLAY.tokens, off: OFF }] };
const board = page => page.evaluate(() => { saveCurrentPhase(); return JSON.stringify([state.courtId, state.phases]); });
const wall = page => page.locator('#modal-paywall.open'), shut = page => page.evaluate(() => { document.querySelectorAll('.modal-backdrop.open').forEach(m => closeModal(m.id)); closePlayersSheet(); closeFormationsPanel(); });
const foreign = async size => { const o = await open(size, '?court=handball', { courtdraw_free_court: 'handball' }); await load(o.page, FOREIGN); await o.page.evaluate(() => { _updateFormationsButton(); }); return o; };
const TRIES = {
  'a player is moved': CHANGES['a player is moved'], 'a player is switched off': CHANGES['a player is switched off in the panel'], 'only the ball': CHANGES['a quick choice in the panel'], 'a player is added': CHANGES['a player is added'],
  'a drawing': draw, 'a formation': CHANGES['a formation'],
  'an added player is deleted': async page => { await sheet(page); await page.locator('#players-sheet [data-gone]').first().click(); },
  'Reset players': async page => { page.once('dialog', d => d.accept()); await page.evaluate(() => confirmResetPositions()); },
  'a word': async page => { await page.evaluate(() => setTool('text')); await page.mouse.click(...await emptyPlace(page)); },
};
test('on a court that is not theirs every change asks for Pro, and the play stays as it is', async () => {
  for (const size of BOTH) {
    const { ctx, page } = await foreign(size), before = await board(page);
    for (const [name, act] of Object.entries(TRIES)) { await act(page); await page.waitForTimeout(350); assert(await board(page) === before, `${name} changed it, ${size}`); assert(await wall(page).count(), `${name}: no word about Pro, ${size}`); await shut(page); await page.waitForTimeout(250); }
    for (const keys of ['Control+z', 'Control+Shift+Z', 'Control+y', 'Delete', 'Backspace', 'e', '3']) { await page.keyboard.press(keys); assert(await board(page) === before, `${keys} changed it`); }
    await is(page, 'handball', 'the free court'); fine(page); await ctx.close();
  }
});

test('it can be saved as it is, and exported', async () => {
  for (const size of BOTH) {
    const { ctx, page } = await foreign(size); for (const name of ['a formation', 'Reset players']) { await TRIES[name](page); await page.waitForTimeout(300); await shut(page); await page.waitForTimeout(250); }
    await save(page); const kept = await page.evaluate(() => state.savedTactics.map(x => ({ courtId: x.courtId, objects: x.objects, tokens: x.tokens, phases: x.phases })));
    assert(JSON.stringify(kept) === JSON.stringify([{ courtId: 'football_full', objects: FOREIGN.objects, tokens: FOREIGN.tokens, phases: FOREIGN.phases }]), JSON.stringify(kept).slice(0, 300)); await png(page); await is(page, 'handball', size.join()); await ctx.close();
  }
});

test('a drawing chosen on their own court does not stay chosen on the next board', async () => {
  for (const size of BOTH) {
    const { ctx, page } = await open(size, '?court=handball', { courtdraw_free_court: 'handball' }); await draw(page); await page.evaluate(() => { setTool('select'); state.selectedIdx = 0; updateSelectBar(); }); assert(await page.locator('#select-action-bar').isVisible(), 'nothing is chosen');
    await load(page, FOREIGN); const before = await board(page); assert(!await page.locator('#select-action-bar').isVisible(), `the bar is still there, ${size}`);
    await page.evaluate(() => { deleteSelected(); document.querySelector('.sel-color-dot').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); }); assert(await board(page) === before, 'the play was changed'); await ctx.close();
  }
});

test('a word begun on their own court does not land on the next board', async () => {
  for (const size of BOTH) {
    const { ctx, page } = await open(size, '?court=handball', { courtdraw_free_court: 'handball' }); await page.evaluate(() => setTool('text')); await page.mouse.click(...await emptyPlace(page)); await page.locator('#text-input-field').fill('Go');
    await load(page, FOREIGN); const before = await board(page); await page.evaluate(() => document.getElementById('text-input-wrap')._commit?.()); assert(await board(page) === before, `it did, ${size}`); await ctx.close();
  }
});

test('Undo there brings their own board back whole, and Redo the play unchanged', async () => {
  const { ctx, page } = await open(PHONE, '?court=handball', { courtdraw_free_court: 'handball' }); await draw(page); const own = await board(page);
  await page.evaluate(p => { const step = drawingAtRisk(); loadLibTactic(p); boardIsKept(); offerBack(step, 'It is on the board.'); }, FOREIGN); await page.waitForTimeout(200); const play = await board(page);
  await page.evaluate(() => undo()); await page.waitForTimeout(200); assert(await board(page) === own, 'their board is not back'); await page.evaluate(() => redo()); await page.waitForTimeout(200); assert(await board(page) === play, 'the play is another one'); assert(!await wall(page).count(), 'asked for Pro'); await ctx.close();
});

test('steps from before they had a free court do not change that board any more', async () => {
  const { ctx, page } = await open(PHONE, ''); await page.evaluate(() => closeModal('modal-court-picker')); await page.waitForTimeout(250); await pull(page, PLAYER);
  await pick(page, 'handball'); await pull(page, PLAYER); await page.evaluate(() => { while (state.courtId === 'handball' && nextStep('undo')) undo(); }); await page.waitForTimeout(250);
  assert(await page.evaluate(() => state.courtId === 'tennis_singles' && courtIsLocked()), 'not on the board from before'); const before = await board(page); await page.evaluate(() => undo()); await page.waitForTimeout(250); assert(await board(page) === before, 'Undo changed it'); assert(await wall(page).count(), 'no word about Pro'); await ctx.close();
});

test('Clear there leads home, and leaves nothing behind', async () => {
  for (const size of BOTH) { const { ctx, page } = await foreign(size); await page.evaluate(() => clearBoard()); await page.waitForTimeout(500); assert(await page.evaluate(() => state.courtId === 'handball' && boardIsUntouched() && !nextStep('undo')), 'not home on an empty board'); await is(page, 'handball', size.join()); await ctx.close(); }
});

test('Formations and Reset work as before: on their own court, and with Pro', async () => {
  for (const pro of [false, true]) {
    const o = pro ? await foreign(PHONE) : await open(PHONE, '?court=football_full', { courtdraw_free_court: 'football_half' }), { page } = o; if (pro) await page.evaluate(() => { state.isPro = true; });
    const a = await board(page); await CHANGES['a formation'](page); const b = await board(page); assert(a !== b, 'no formation'); page.once('dialog', d => d.accept()); await page.evaluate(() => confirmResetPositions()); assert(await board(page) !== b, 'no reset'); assert(!await wall(page).count(), 'asked for Pro'); await o.ctx.close();
  }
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
