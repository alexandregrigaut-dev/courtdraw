// The shapes of a court: a link opens one (/app?court=futsal&formation=3-1), and they are
// found on a phone: after Players in the bar, and at the top of the window of Players.
//
// Run: node tests/formations.mjs [part of a test name]      ENGINES=chromium,webkit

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
const KNOWN = { courtdraw_privacy_choice: JSON.stringify({ v: 1, choice: 'no', at: new Date().toISOString() }), cd_welcomed: '1', cd_board_hint: '1', cd_zoom_hint: '1', cd_players_hint: '1', pwa_banner_dismissed: '1', toolbar_pinned: '1', courtdraw_matchday_dismissed: '1', courtdraw_matchchart_dismissed: '1' };
const same = (got, want, what) => assert(JSON.stringify(got) === JSON.stringify(want), `${what}: ${JSON.stringify(got)}, not ${JSON.stringify(want)}`);
const { FORMATIONS, getDefaultTokens } = await import('data:text/javascript;base64,' + fs.readFileSync(path.join(ROOT, 'src/sports-config.js')).toString('base64'));
const PHONE = [390, 844], DESK = [1440, 900];
let browser;
async function visitor([width, height] = PHONE, storage = {}) {
  const touch = width < 1000, ctx = await browser.newContext({ viewport: { width, height }, hasTouch: touch, isMobile: touch, serviceWorkers: 'block' });
  await ctx.addInitScript(s => { for (const [k, v] of Object.entries(s)) if (localStorage.getItem(k) === null) localStorage.setItem(k, v); }, { ...KNOWN, ...storage });
  await ctx.route(u => u.origin !== BASE, r => r.abort());
  await ctx.route('https://www.gstatic.com/firebasejs/**', r => r.fulfill({ contentType: 'text/javascript', body: FIREBASE, headers: { 'access-control-allow-origin': '*' } }));
  await ctx.route(/\/(api|\.netlify\/functions)\//, r => r.fulfill({ contentType: 'application/json', body: '{"plays":[],"total":0}' }));
  ctx.wrong = []; return ctx;
}
async function ready(page) { await page.waitForFunction(() => document.querySelector('.player-token') && window._showPtChrome && window.__getFormations); await page.waitForTimeout(350); }
async function at(ctx, query) {
  const page = await ctx.newPage(); page.setDefaultTimeout(8000); page.on('pageerror', e => ctx.wrong.push(e.message));
  await page.goto(`${BASE}/courtdraw-app.html${query}`); await ready(page); return page;
}
const done = async ctx => { assert(!ctx.wrong.length, ctx.wrong.join(' | ')); await ctx.close(); };
const board = page => page.evaluate(() => ({ court: state.courtId, lines: state.objects.length, places: state.tokenPositions.filter(t => t.team !== 'ball').map(t => `${t.team} ${t.label} ${t.pct.map(n => n.toFixed(4))}`).sort(), balls: state.tokenPositions.filter(t => t.team === 'ball').length, shape: _activeFormationId, free: localStorage.getItem('courtdraw_free_court') || null, steps: !document.getElementById('btn-undo')?.disabled }));
const places = tokens => tokens.filter(t => t.team !== 'ball').map(t => `${t.team} ${t.label} ${t.pct.map(n => n.toFixed(4))}`).sort();
const shapeOf = (court, id) => places(FORMATIONS[court].find(f => f.id === id).tokens);
const drafts = page => page.evaluate(() => Object.keys(localStorage).filter(k => k.startsWith(BOARD_DRAFT_KEY)).map(k => JSON.parse(localStorage.getItem(k))).map(d => `${d.courtId} ${d.objects.length}`));
// A line as somebody draws it, and the time it takes to keep it.
const draw = async page => { await page.evaluate(() => { const b = boardNow(); state.objects.push({ type: 'arrow', color: '#ffffff', lineWidth: 3, x1: 400, y1: 200, x2: 480, y2: 240 }); redrawAll(); remember(b); }); await page.waitForTimeout(450); };
const pull = async page => { const [x, y] = await page.locator('.player-token:not(.ball-token)').first().evaluate(e => { const b = e.getBoundingClientRect(); return [b.x + b.width / 2, b.y + b.height / 2]; }); await page.evaluate(() => setTool('select')); await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + 15, y + 30, { steps: 4 }); await page.mouse.move(x + 20, y + 45, { steps: 3 }); await page.mouse.up(); await page.waitForTimeout(450); };

// ── The link ──
test('the link opens every shape of every court that has shapes', async () => {
  const ctx = await visitor();
  await Promise.all(Object.entries(FORMATIONS).map(async ([court, all]) => {
    const page = await ctx.newPage(); page.on('pageerror', e => ctx.wrong.push(e.message)); page.setDefaultTimeout(20000);
    for (const f of court === 'futsal' ? all : [all[0], all.at(-1)]) {
      await page.goto(`${BASE}/courtdraw-app.html?court=${court}&formation=${f.id}`); await ready(page); const b = await board(page);
      same([b.court, b.shape, b.places], [court, f.id, shapeOf(court, f.id)], `${court}, ${f.id}`); assert(b.balls <= 1 && await page.locator('.player-token').count() === b.places.length + b.balls, `${court}, ${f.id}: pieces`);
    }
    await page.close();
  }));
  await done(ctx);
});
test('an unknown name, a court without shapes and a name alone open the court as usual', async () => {
  const ctx = await visitor();
  for (const [query, court] of [['?court=futsal&formation=9-9', 'futsal'], ['?court=futsal&formation=__proto__', 'futsal'], ['?court=futsal&formation=', 'futsal'], ['?court=padel&formation=3-1', 'padel']]) {
    const page = await at(ctx, query), b = await board(page); same([b.court, b.shape, b.places], [court, null, places(getDefaultTokens(court))], query); await page.close();
  }
  const page = await at(ctx, '?formation=3-1'); same((await board(page)).shape, null, 'without a court'); await done(ctx);
});
test('looking costs nothing and leaves nothing behind; the first use makes it the free court', async () => {
  for (const size of [PHONE, DESK]) {
    const ctx = await visitor(size); let page = await at(ctx, '?court=futsal&formation=3-1'), b = await board(page); same([b.free, b.steps, await drafts(page)], [null, false, []], 'after looking');
    await page.close({ runBeforeUnload: false }); page = await at(ctx, '?court=futsal&formation=2-2'); b = await board(page);
    same([b.shape, await page.locator('#upgrade-toast.show, .upgrade-toast.show').count(), await drafts(page)], ['2-2', 0, []], 'the next link');
    await pull(page); b = await board(page); same([b.free, b.shape], ['futsal', null], 'after a player moved'); assert(JSON.stringify(b.places) !== JSON.stringify(shapeOf('futsal', '2-2')), 'nobody moved');
    await page.evaluate(() => undo()); same((await board(page)).places, shapeOf('futsal', '2-2'), 'Undo'); await done(ctx);
  }
});
test('after a reload the drawing comes back, not the shape', async () => {
  const ctx = await visitor(), page = await at(ctx, '?court=futsal&formation=4-0&utm_source=page'); await draw(page); same(new URL(page.url()).search, '?court=futsal&utm_source=page', 'the address');
  await page.reload(); await ready(page); const b = await board(page); same([b.court, b.lines, b.places], ['futsal', 1, shapeOf('futsal', '4-0')], 'the drawing'); await done(ctx);
});
test('a drawing that waits is not replaced: the shape is there, and the drawing is offered', async () => {
  for (const other of ['futsal', 'handball']) {
    const ctx = await visitor(); let page = await at(ctx, `?court=${other}`); await draw(page); await page.close({ runBeforeUnload: true }); await new Promise(r => setTimeout(r, 300));
    page = await at(ctx, '?court=futsal&formation=3-1'); let b = await board(page); same([b.court, b.lines, b.shape, b.places], ['futsal', 0, '3-1', shapeOf('futsal', '3-1')], `a drawing on ${other}: the shape`);
    same(await drafts(page), [`${other} 1`], `${other}: what is kept`); const offer = page.locator('#toast.show button', { hasText: 'Restore your last drawing' }); await offer.click(); await page.waitForTimeout(500);
    b = await board(page); same([b.court, b.lines], [other, 1], `${other}: after the tap`); same(new URL(page.url()).searchParams.get('formation'), null, 'the address'); await done(ctx);
  }
  // Who does not want it now finds it the next time, as always.
  const ctx = await visitor(); let page = await at(ctx, '?court=futsal'); await draw(page); await page.close({ runBeforeUnload: true }); await new Promise(r => setTimeout(r, 300)); page = await at(ctx, '?court=futsal&formation=3-1'); await page.close({ runBeforeUnload: true });
  await new Promise(r => setTimeout(r, 300)); page = await at(ctx, '?court=futsal'); same((await board(page)).lines, 1, 'the next visit'); await done(ctx);
});
test('on a court that is not theirs the shape is shown, and Pro is offered at the first change', async () => {
  const ctx = await visitor(PHONE, { courtdraw_free_court: 'handball' }), page = await at(ctx, '?court=futsal&formation=3-1'); same((await board(page)).places, shapeOf('futsal', '3-1'), 'the shape'); same(await page.locator('#modal-paywall.open').count(), 0, 'the prices, at once');
  await draw(page).catch(() => {}); await page.evaluate(() => applyFormation('2-2')); await page.waitForTimeout(200); same([await page.locator('#modal-paywall.open').count(), (await board(page)).free], [1, 'handball'], 'after a change'); await done(ctx);
});
test('a play in the link comes before the shape', async () => {
  const ctx = await visitor(), page = await at(ctx, '?court=futsal&formation=4-0&play=futsal_diamond'); await page.waitForTimeout(600); const b = await board(page); assert(b.lines > 0 && b.shape === null, JSON.stringify(b)); await done(ctx);
});

// ── Finding them ──
const SIZES = [[320, 568], [360, 640], PHONE, [750, 343], [820, 1180], [1180, 820], DESK];
test('Formations stands directly after Players, in sight without moving the bar', async () => {
  for (const size of SIZES) {
    const ctx = await visitor(size), page = await at(ctx, '?court=futsal'), b = await page.locator('#btn-formations').boundingBox(), scrolled = await page.evaluate(() => [document.getElementById('toolbar').scrollLeft, document.getElementById('btn-formations').previousElementSibling.id]);
    same(scrolled, [0, 'btn-players'], `${size}`); assert(b.x > 0 && b.x + b.width <= size[0] && b.height >= 44 && b.width >= 44, `${size}: ${JSON.stringify(b)}`);
    const edge = id => page.locator(id).evaluate(e => { const b = e.getBoundingClientRect(); return [b.left, b.right]; }), save = (await edge('#btn-save'))[0];
    for (const tool of ['arrow', ...(size[0] < 360 ? [] : ['eraser'])]) assert((await edge(`[data-tool="${tool}"]`))[1] <= save || size[0] > 900, `${size}: Save lies over ${tool}`);
    await page.click('#btn-formations'); const chips = page.locator('#formations-panel.open .fp-chip'); same(await chips.count(), 5, `${size}: shapes`); await chips.last().click(); same((await board(page)).shape, '1-3', `${size}`);
    await page.evaluate(() => switchCourt('tennis_singles')); await page.waitForTimeout(400); assert(!await page.locator('#btn-formations').isVisible(), 'on a tennis court'); await done(ctx);
  }
});
test('on a phone everything for a first drawing is in sight: Select, Players, Arrow, Erase, Save and Share', async () => {
  for (const width of [360, 375, 390, 412, 430]) for (const court of ['futsal', 'volleyball', 'football_full', 'basketball_half', 'tennis_singles']) {
    const ctx = await visitor([width, 640]), page = await at(ctx, `?court=${court}`), got = await page.evaluate(() => ['[data-tool="select"]', '#btn-players', '[data-tool="arrow"]', '[data-tool="eraser"]', '#btn-save', '#btn-share'].filter(q => { const e = document.querySelector('#toolbar ' + q), b = e.getBoundingClientRect(); return !(b.width >= 40 && b.left >= 0 && b.right <= innerWidth && [b.left + 2, b.right - 2].every(x => e.contains(document.elementFromPoint(x, b.top + b.height / 2)))); }));
    same(got, [], `${width}, ${court}: covered or cut`);
    const order = await page.evaluate(() => ['eraser', 'dashed-arrow'].map(t => document.querySelector(`#toolbar [data-tool="${t}"]`).getBoundingClientRect().left)); same(order[0] < order[1], width < 412, `${width}: Erase before Dash`); await done(ctx);
  }
});
test('the window of Players begins with the shapes of this court', async () => {
  for (const size of SIZES) {
    const ctx = await visitor(size), page = await at(ctx, '?court=futsal'); await page.evaluate(() => openPlayersSheet()); await page.waitForTimeout(250);
    const row = page.locator('#ps-body > :first-child'), chips = row.locator('button'), on = () => chips.evaluateAll(l => l.filter(b => b.getAttribute('aria-pressed') === 'true').map(b => b.textContent));
    same([await row.getAttribute('aria-label'), await chips.allTextContents(), await on()], ['Formations', ['3-1', '4-0', '2-2', '1-2-1', '1-3'], []], `${size}`);
    for (const c of await chips.all()) { const b = await c.boundingBox(); assert(b.x >= 0 && b.x + b.width <= size[0] && b.y + b.height <= size[1] && b.height >= 34, `${size}: ${JSON.stringify(b)}`); }
    await chips.first().click(); await page.waitForTimeout(150); let b = await board(page); same([b.places, await on(), b.free], [shapeOf('futsal', '3-1'), ['3-1'], 'futsal'], `${size}: after the tap`); assert(await page.evaluate(() => playersSheetOpen()), 'the window is gone');
    await pull(page); same(await on(), [], `${size}: after a player moved`); await page.evaluate(() => undo()); await page.waitForTimeout(100); same(await on(), ['3-1'], `${size}: Undo`);
    await page.evaluate(() => { closePlayersSheet(); switchCourt('padel'); }); await page.waitForTimeout(400); await page.evaluate(() => openPlayersSheet()); same(await page.locator('#ps-body [data-shape]').count(), 0, 'on a court without shapes'); await done(ctx);
  }
});
test('who is off the court stays off in another shape', async () => {
  const ctx = await visitor(), page = await at(ctx, '?court=futsal'); await page.evaluate(() => openPlayersSheet()); await page.locator('#ps-body [data-choice="blue"]').click(); await page.locator('#ps-body [data-shape="4-0"]').click(); await page.waitForTimeout(100);
  const b = await board(page); same(b.places, shapeOf('futsal', '4-0').filter(p => p.startsWith('blue')), 'only one team'); await done(ctx);
});
test('Players and Formations are not open at the same time', async () => {
  const ctx = await visitor(DESK), page = await at(ctx, '?court=futsal'); const open = () => page.evaluate(() => [playersSheetOpen(), _formationsPanelOpen]);
  await page.evaluate(() => openPlayersSheet()); await page.evaluate(() => openFormationsPanel()); same(await open(), [false, true], 'Formations'); await page.evaluate(() => openPlayersSheet()); same(await open(), [true, false], 'Players'); await done(ctx);
});

const only = process.argv[2];
let passed = 0, failed = 0;
for (const engine of (process.env.ENGINES || 'chromium,webkit').split(',')) {
  browser = await pw[engine].launch();
  for (const t of tests.filter(t => !only || t.name.includes(only))) {
    try { await tried(t, engine, browser); passed++; console.log(`✓ ${engine}: ${t.name}`); } catch (e) { failed++; console.log(`✗ ${engine}: ${t.name}\n    ${e.message.split('\n').slice(0, 3).join(' ')}`); for (const c of browser.contexts()) await c.close(); }
  }
  await browser.close();
}
srv.close();
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
