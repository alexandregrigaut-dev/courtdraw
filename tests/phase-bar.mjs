// The phase controls and presentation mode on a phone.
//
// The real page in Chromium and WebKit, Firebase replaced by a stub.
//
// Run: node tests/phase-bar.mjs [part of a test name]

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
const srv = http.createServer(async (q, r) => {
  const u = new URL(q.url, 'http://x');
  const f = path.join(ROOT, ({ '/app': 'courtdraw-app.html', '/community': 'community.html' })[u.pathname] || decodeURIComponent(u.pathname));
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

let browser;
const SIZES = { 'narrowest phone': { width: 320, height: 640 }, phone: { width: 390, height: 760 }, 'small phone': { width: 360, height: 640 }, 'phone sideways': { width: 760, height: 390 }, 'small phone sideways': { width: 640, height: 360 }, tablet: { width: 768, height: 1024 }, computer: { width: 1280, height: 760 } };
const STORED = { courtdraw_privacy_choice: JSON.stringify({ v: 1, choice: 'no', at: new Date().toISOString() }), cd_welcomed: '1', courtdraw_free_court: 'football_full' };
const PEN = { type: 'arrow', color: '#ef4444', lineWidth: 3, x1: 100, y1: 100, x2: 400, y2: 100 };
async function open(size, { plan = 'pro', court = 'football_full', phases = 0, storage = {}, ...how } = {}) {
  const phone = size !== 'computer', ctx = await browser.newContext({ viewport: SIZES[size], screen: SIZES[size], hasTouch: phone, isMobile: phone, serviceWorkers: 'block', ...how });
  await ctx.addInitScript(s => { for (const [k, v] of Object.entries(s)) if (localStorage.getItem(k) === null) localStorage.setItem(k, v); }, { ...STORED, ...storage });
  await ctx.route(u => u.origin !== BASE, r => r.abort());
  await ctx.route('https://www.gstatic.com/firebasejs/**', r => r.fulfill({ contentType: 'text/javascript', body: FIREBASE, headers: { 'access-control-allow-origin': '*' } }));
  await ctx.route(/\/(api|\.netlify\/functions)\//, r => r.fulfill({ contentType: 'application/json', body: '{"plays":[],"total":0}' }));
  const page = await ctx.newPage(); page.setDefaultTimeout(8000);
  page.wrong = []; page.on('pageerror', e => page.wrong.push(e.message));
  await page.goto(`${BASE}/app?court=${court}`);
  await page.waitForFunction(() => document.querySelector('.player-token') && window.__signInWithGoogleInline);
  await page.waitForTimeout(400);
  await page.evaluate(p => { window.said = []; const t = showToast; showToast = (m, ...x) => { said.push(m); t(m, ...x); }; __updatePro(p !== 'free', p === 'club', p === 'club' ? 'c1' : null, p === 'club' ? 'TC Example' : '', p === 'club', ''); }, plan);
  // Player A goes from the left to the right, one step for every phase; every phase has a line of its own.
  if (phases) await page.evaluate(([n, pen]) => {
    const phase = i => ({ objects: [{ ...pen, y1: 100 + i * 40, y2: 100 + i * 40 }], tokens: [
      { team: 'blue', label: 'A', pct: [.2 + .6 * i / (n - 1), .5] }, { team: 'red', label: 'X', pct: [.5, .2] }, { team: 'ball', label: '', pct: [.2 + .6 * i / (n - 1), .6] }] });
    state.phases = Array.from({ length: n }, (_, i) => phase(i)); state.currentPhase = 0;
    state.objects = structuredClone(state.phases[0].objects); state.tokenPositions = structuredClone(state.phases[0].tokens);
    redrawAll(); renderTokensFromState(); updatePhaseUI();
  }, [phases, PEN]);
  return { ctx, page };
}


// What a finger finds: the controls that are whole on the screen, at least 40 px high, with nothing on top.
const reach = (page, list) => page.evaluate(list => Object.fromEntries(list.map(sel => { const e = document.querySelector(sel), b = e?.getBoundingClientRect(); if (!b?.width) return [sel, 'not there'];
  const top = [[.5, .5], [.1, .5], [.9, .5]].map(([x, y]) => document.elementFromPoint(b.x + b.width * x, b.y + b.height * y)).find(t => !e.contains(t));
  return [sel, b.left < 0 || b.right > innerWidth || b.top < 0 || b.bottom > innerHeight ? `outside: ${b.left}-${b.right}, ${b.top}-${b.bottom}` : b.height < 39.5 ? `${b.height} px high` : top !== undefined ? `under ${top?.id || top?.className || top}` : 'ok']; })), list);
const fine = (got, where) => { for (const [k, v] of Object.entries(got)) assert(v === 'ok', `${where}: ${k} ${v}`); };
// The bars slide in when they open, on a busy machine later than expected. One that never arrives is still found.
const atRest = page => page.waitForFunction(() => { const y = document.getElementById('btn-phase-prev').getBoundingClientRect().bottom, same = y === window.lastY; window.lastY = y; return same && y <= innerHeight; }, null, { timeout: 4000, polling: 100 }).catch(() => {});
const ALWAYS = ['#btn-phase-prev', '#btn-phase-next', '#btn-play-anim', '#btn-add-phase'], MORE = ['#anim-speed-select', '#btn-cumulative', '#btn-loop'];

for (const size of ['small phone', 'phone', 'small phone sideways', 'phone sideways', 'tablet']) test(`${size}: every phase control can be reached, with 2 to 10 phases`, async () => {
  for (const n of [2, 7, 10]) {
    const { ctx, page } = await open(size, { phases: n }); await page.waitForTimeout(500); const where = `${n} phases`;
    assert(await page.locator('#toolbar-pin-btn').isVisible(), 'Hide is not there'); await page.evaluate(() => { loadPhase(1); }); await page.waitForTimeout(100); await atRest(page);
    fine(await reach(page, [...ALWAYS, '#btn-phase-more', '#toolbar-pin-btn']), where);
    assert((await page.locator('#phase-label').innerText()).replace(/\s|phase/gi, '') === `2/${n}`, await page.locator('#phase-label').innerText());
    assert((await reach(page, MORE))['#btn-loop'] === 'not there', 'the menu is open'); await page.click('#btn-phase-more'); fine(await reach(page, MORE), `${where}, menu`);
    assert(await page.getAttribute('#btn-phase-more', 'aria-expanded') === 'true', 'the menu does not say it is open');
    await page.selectOption('#anim-speed-select', '1000'); await page.click('#btn-loop'); await page.click('#btn-cumulative');
    assert(await page.evaluate(() => animSpeedMs === 1000 && state.loopAnimation && state.cumulativePhases), 'the menu does nothing');
    fine(await reach(page, ALWAYS), `${where}, menu open`); await page.click('#btn-play-anim'); await page.waitForTimeout(80);
    assert((await reach(page, MORE))['#btn-loop'] === 'not there', 'the menu stays over the play'); assert(await page.evaluate(() => !!animInterval), 'it does not play'); assert(!page.wrong.length, page.wrong.join()); await ctx.close();
  }
});

test('the narrowest phone still shows which phase it is, with the wider letters of another device', async () => {
  const { page } = await open('narrowest phone', { phases: 10 });
  for (const wider of [0, 1]) {
    const bad = await page.evaluate(w => {
      const bar = document.getElementById('phase-bar'); for (const e of [bar, ...bar.querySelectorAll('button')]) e.style.letterSpacing = `${w}px`;
      const at = [...bar.children].filter(e => e.offsetWidth && !e.matches('#phase-options')).map(e => [e.id, e.getBoundingClientRect()]), label = document.getElementById('phase-label');
      return [at[0][1].left < 0 && 'the back arrow is cut', label.scrollWidth > label.clientWidth && 'the number is cut', !label.offsetWidth && 'no number', at.some(([, r], i) => i && r.left < at[i - 1][1].right) && 'two lie over each other',
        at.at(-1)[1].right > document.getElementById('toolbar-pin-btn').getBoundingClientRect().left && '+ Phase is under Hide'].filter(Boolean).join();
    }, wider);
    assert(!bad, `${wider} px wider: ${bad}`);
  }
});
test('one phase needs no menu, and a free coach has none', async () => {
  for (const how of [{ phases: 0 }, { phases: 3, plan: 'free' }]) { const { ctx, page } = await open('phone', how); const got = await reach(page, [...ALWAYS, '#btn-phase-more']); assert(got['#btn-phase-more'] === 'not there', JSON.stringify(got)); delete got['#btn-phase-more']; fine(got, JSON.stringify(how)); await ctx.close(); }
});

test('a finger outside closes the menu, and does not draw', async () => {
  const { ctx, page } = await open('phone', { phases: 3 }); await page.click('#btn-phase-more'); const b = await page.locator('#board-area').boundingBox(); const n = await page.evaluate(() => state.objects.length);
  await page.mouse.move(195, b.y + 240); await page.mouse.down(); await page.mouse.move(230, b.y + 300, { steps: 3 }); await page.mouse.up();
  assert((await reach(page, MORE))['#btn-loop'] === 'not there', 'still open'); assert(await page.evaluate(() => state.objects.length) === n, 'it drew'); await ctx.close();
});

test('on a computer all controls stand in the bar', async () => {
  const { ctx, page } = await open('computer', { phases: 10 }); const got = await page.evaluate(l => l.map(s => { const b = document.querySelector(s).getBoundingClientRect(); return b.width > 0 && b.left >= 0 && b.right <= innerWidth && b.height >= 30; }), [...ALWAYS, ...MORE]);
  assert(got.every(Boolean), got.join()); assert(!await page.locator('#btn-phase-more').isVisible(), 'a menu too'); await ctx.close();
});

// ── Presentation mode ────────────────────────────────────────────────────────
for (const size of ['small phone', 'phone', 'phone sideways', 'computer']) test(`${size}: presenting shows the board, the name, Exit and the phases, and nothing else`, async () => {
  const { ctx, page } = await open(size, { phases: 5, plan: 'club' });
  await page.evaluate(() => { for (const id of ['pwa-banner', 'trial-banner', 'mc-card', 'return-visitor-banner', 'export-share-banner', 'session-nav-bar', 'formations-panel']) { const e = document.getElementById(id); e.classList.add('ready', 'visible', 'show', 'open'); e.style.display = 'flex'; } enterPresentation(); showToast('A word', 60000); showUpgradeToast('More', 'Yes', () => {}, 60000); });
  await page.waitForTimeout(700);
  const others = await page.evaluate(() => { const found = new Set(); for (let x = 2; x < innerWidth; x += 12) for (let y = 2; y < innerHeight; y += 12) for (const e of document.elementsFromPoint(x, y)) if (!e.closest('#board-area, #presentation-overlay') && !e.matches('html, body')) found.add(e.id || e.className || e.tagName); for (const e of document.querySelectorAll('body > *')) if (getComputedStyle(e).display !== 'none' && e.getBoundingClientRect().height && !e.matches('#board-area, #presentation-overlay')) found.add(e.id || e.className || e.tagName); return [...found]; });
  assert(!others.length, others.join());
  fine(await reach(page, ['.pres-exit', '#pres-prev', '#pres-play-btn', '#pres-next']), size); assert(/TC Example/.test(await page.locator('#pres-top-bar').innerText()), 'no name'); assert(/3|1/.test(await page.locator('#pres-phase-label').innerText()), 'no phase');
  const cut = await page.evaluate(() => { const c = document.getElementById('board-area').getBoundingClientRect(), t = document.getElementById('pres-top-bar').getBoundingClientRect().bottom, b = document.getElementById('pres-bottom-bar').getBoundingClientRect().top; return [t - c.top, c.bottom - b].map(Math.round); });
  assert(cut.every(d => d <= 1), `the bars cover ${cut} px of the board`);
  await page.click('.pres-exit'); await page.waitForTimeout(500); assert(await page.locator('#toolbar').isVisible() && await page.locator('#phase-bar').isVisible(), 'the bars do not come back'); await ctx.close();
});

test('presenting a play with one phase shows no phase controls', async () => {
  const { ctx, page } = await open('phone', { plan: 'club' }); await page.evaluate(() => enterPresentation()); await page.waitForTimeout(300); assert(!await page.locator('#pres-play-btn').isVisible(), 'Play is there'); assert(await page.locator('.pres-exit').isVisible(), 'no Exit'); await ctx.close();
});

let passed = 0, failed = 0;
const wanted = tests.filter(t => t.name.toLowerCase().includes((process.argv[2] || '').toLowerCase()));
for (const engine of ['chromium', 'webkit']) {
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
      try { await t.fn(); console.log(`  ✓ [${engine}] ${t.name}`); passed++; }
      catch (e) { console.log(`  ✗ [${engine}] ${t.name}\n      ${String(e.message).split('\n')[0]}`); failed++; }
    }
  }));
  await browser.close();
}
srv.close();
console.log(`\n${passed}/${passed + failed} passed`);
process.exit(failed ? 1 : 0);
