// A play in several steps that another coach sent by link plays for everybody who
// opens it, exactly as it came. Whatever becomes their own play stays Pro.
//
// Chromium and WebKit, the pages from this folder, Firebase replaced by a stub.
//
// Run: node tests/play-shared.mjs [part of a test name]

import { attempt } from './lib/why.mjs';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
function loadPlaywright() {
  for (const id of ['playwright', 'playwright-core', '/opt/node-tools/node_modules/playwright/index.js', '/opt/node22/lib/node_modules/playwright/index.js']) {
    try { return require(id); } catch { /* try next */ }
  }
  throw new Error('Playwright not found. Install it:  npm i -g playwright');
}
const pw = loadPlaywright();
const ROOT = process.env.ROOT || path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const tests = [];
const test = (name, fn) => tests.push({ name, fn });
function assert(cond, msg) { if (!cond) throw new Error(msg || 'assertion failed'); }

const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png' };
const srv = http.createServer(async (q, r) => {
  const u = new URL(q.url, 'http://x');
  const f = path.join(ROOT, u.pathname === '/app' ? 'courtdraw-app.html' : decodeURIComponent(u.pathname).replace(/\/$/, '/index.html'));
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
const same = (got, want, what) => assert(JSON.stringify(got) === JSON.stringify(want), `${what}: ${JSON.stringify(got)}`);

let browser;
const SCREENS = { 'smallest phone': [320, 568], iPhone: [390, 664], iPad: [820, 1180], computer: [1440, 900], 'phone on its side': [750, 343] };
async function open(size, address, { still = false, js = true, choice = 'no', storage = {}, theme = 'dark', plan = '', before } = {}) {
  const [width, height] = SCREENS[size], touch = size !== 'computer';
  const ctx = await browser.newContext({ viewport: { width, height }, hasTouch: touch, isMobile: touch, serviceWorkers: 'block', reducedMotion: still ? 'reduce' : 'no-preference', javaScriptEnabled: js });
  await ctx.addInitScript(s => { for (const [k, v] of Object.entries(s)) if (localStorage.getItem(k) === null) localStorage.setItem(k, v); },
    { courtdraw_privacy_choice: JSON.stringify({ v: 1, choice, at: new Date().toISOString() }), cd_welcomed: '1', pwa_banner_dismissed: '1', courtdraw_free_court: 'basketball_half', ...storage });
  await ctx.route(u => u.origin !== BASE, r => r.abort());
  await ctx.route('https://www.gstatic.com/firebasejs/**', r => r.fulfill({ contentType: 'text/javascript', body: FIREBASE, headers: { 'access-control-allow-origin': '*' } }));
  await ctx.route(/\/(api|\.netlify\/functions)\//, r => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ plays: [], total: 0 }) }));
  if (before) await before(ctx);
  const page = await ctx.newPage(); page.setDefaultTimeout(8000); page.wrong = []; page.on('pageerror', e => page.wrong.push(e.message));
  await page.goto(BASE + address);
  if (address.startsWith('/app')) { await page.waitForFunction(() => document.querySelector('.player-token')); await page.evaluate(([t, p]) => { document.documentElement.setAttribute('data-theme', t); if (p) state[p] = true; }, [theme, plan]); }
  return { ctx, page };
}
const events = (page, name) => page.evaluate(n => (window.dataLayer || []).map(a => [...a]).filter(a => a[0] === 'event' && a[1] === n).map(a => a[2]), name);
Object.assign(SCREENS, { 'small phone on its side': [568, 320], 'iPad on its side': [1180, 820], 'large phone': [440, 860] });
const bars = page => page.evaluate(() => { if (innerWidth <= 900 || document.body.classList.contains('portrait-mode')) document.body.classList.add('pt-chrome-visible', 'ls-chrome-visible'); }).then(() => page.waitForTimeout(350));
Object.assign(SCREENS, { '375': [375, 667], '430': [430, 740], Duo: [951, 586], 'Duo upright': [586, 951] });
const BARS = ['smallest phone', '375', 'iPhone', '430', 'phone on its side', 'Duo', 'iPad', 'iPad on its side', 'computer'];
const show = (page, all) => bars(page).then(() => page.evaluate(all => { const t = document.getElementById('toolbar'); if (t.classList.contains('tb-expanded') !== all) toggleToolbarExpanded(); t.scrollLeft = 0; }, all));
const steps = (page, n) => page.evaluate(n => { state.phases = Array.from({ length: n }, () => ({ objects: [], tokens: structuredClone(state.tokenPositions) })); state.currentPhase = 0; updatePhaseUI(); syncCanvas(); }, n);
const isOpen = (page, id) => page.evaluate(id => document.getElementById(id)?.classList.contains('open') || false, id);
const full = page => page.evaluate(() => document.body.classList.contains('presentation-mode'));


// ── The link ──
const LINE = [{ type: 'arrow', color: '#fbbf24', lineWidth: 4, points: [[340, 180], [500, 300]] }];
const link = (n, court = 'basketball_half') => '/app#s=' + Buffer.from(encodeURIComponent(JSON.stringify({ courtId: court, objects: LINE, currentPhase: 0,
  tokens: [{ team: 'blue', label: 'A', pct: [.3, .3] }, { team: 'red', label: 'B', pct: [.6, .3] }, { team: 'ball', label: '', pct: [.34, .3] }],
  ...(n > 1 ? { phases: Array.from({ length: n }, (_, i) => ({ objects: i ? [] : LINE, tokens: [{ team: 'blue', label: 'A', pct: [.3 + i * .1, .3] }, { team: 'red', label: 'B', pct: [.6, .3 + i * .1] }, { team: 'ball', label: '', pct: [.34 + i * .1, .3] }] })) } : {}) }))).toString('base64');
const runs = page => page.evaluate(() => !!animInterval);
const play = async page => { await page.evaluate(() => { stopAnimation(); if (state.phases) loadPhase(0); }); await page.click('#btn-play-anim'); await page.waitForTimeout(120); return runs(page); };
const asked = page => isOpen(page, 'modal-feature-preview');
const opens = (page, id = 'modal-feature-preview') => page.locator(`#${id}.open`).waitFor();   // the answer to a tap may come a moment later
const NEW = { courtdraw_free_court: 'tennis_singles' };
// Open for as long as the test needs them: a slow engine takes longer for its taps than a coach.
const keepBars = page => page.evaluate(() => document.body.classList.add('toolbar-pinned')).then(() => bars(page));

test('a shared play in steps plays for everybody, on any court, with and without an account', async () => {
  for (const size of ['iPhone', 'iPad', 'computer', 'phone on its side']) for (const plan of ['', 'isPro', 'isClub']) { const { ctx, page } = await open(size, link(3, 'football_full'), { plan, storage: NEW }); await keepBars(page);
    same([await play(page), await asked(page)], [true, false], `${size} ${plan}`); await page.waitForFunction(() => state.currentPhase === 2, null, { timeout: 7000 }); await page.waitForFunction(() => !animInterval); same(await page.evaluate(() => document.getElementById('btn-play-anim').textContent), '▶', 'after it'); assert(!page.wrong.length, page.wrong.join()); await ctx.close(); }
});
test('looking at every step first changes nothing, and it plays on the full screen too', async () => {
  const { ctx, page } = await open('iPhone', link(3), { storage: NEW }); await keepBars(page); for (const s of ['next', 'next', 'prev', 'prev']) await page.click('#btn-phase-' + s); same(await play(page), true, 'after the steps'); await page.evaluate(() => stopAnimation());
  await page.evaluate(() => { document.documentElement.requestFullscreen = document.documentElement.webkitRequestFullscreen = undefined; enterPresentation(); }); await page.click('#pres-play-btn'); await page.waitForTimeout(150); same([await runs(page), await full(page)], [true, true], 'on the full screen'); await ctx.close();
});
test('the play is still the sender\'s after a reload', async () => {
  const { ctx, page } = await open('computer', link(2), { storage: NEW }); await page.reload(); await page.waitForFunction(() => document.querySelector('.player-token') && state.phases?.length === 2); same(await play(page), true, 'reloaded'); await ctx.close();
});

// The bars of a shared play hide themselves a moment after the start. Not under a finger.
for (const [how, use] of [['a tap on the step', p => p.locator('#btn-phase-next').tap()], ['the three dots', p => p.evaluate(() => { document.body.classList.remove('pt-chrome-visible'); openBars(); })]])
  test(`the bars of a shared play stay for three seconds after ${how}`, async () => {
    for (const size of ['iPhone', 'iPad']) { const { ctx, page } = await open(size, link(3), { storage: NEW, before: c => c.clock.install() }); const there = () => page.evaluate(() => document.body.classList.contains('pt-chrome-visible'));
      await page.clock.pauseAt(Date.now() + 60000); await page.evaluate(() => { state.portraitRotated = false; syncCanvas(); });   // as at the start: 2.5 s from now
      await page.clock.runFor(2000); same(await there(), true, `${size}: open at the start`); await use(page); await page.clock.runFor(2500); same(await there(), true, `${size}: 2.5 s after it`);
      await page.clock.runFor(1000); same(await there(), false, `${size}: 3.5 s after it`); await ctx.close(); }
  });

// Every way to an own play. Each starts from the shared play, on their own court.
const WAYS = {
  'a player moved': p => p.evaluate(() => { state.tokenPositions[0].pct = [.2, .2]; renderTokensFromState(); saveCurrentPhase(); }),
  'a line drawn': async p => { await p.evaluate(() => setTool('arrow')); const b = await p.locator('#board-area canvas').first().boundingBox(); await p.mouse.move(b.x + b.width * .5, b.y + b.height * .6); await p.mouse.down(); await p.mouse.move(b.x + b.width * .6, b.y + b.height * .75, { steps: 5 }); await p.mouse.up(); },
  'a line removed': p => p.evaluate(() => { state.objects = []; redrawAll(); saveCurrentPhase(); }),
  'a change in another step': p => p.evaluate(() => { loadPhase(1); state.tokenPositions[1].pct = [.5, .7]; renderTokensFromState(); loadPhase(0); }),
  'a player renamed': p => p.evaluate(() => { state.tokenPositions[0].label = 'X'; renderTokensFromState(); saveCurrentPhase(); }),
  'a player put off': p => p.evaluate(() => { state.offPlayers.push(state.tokenPositions.shift()); renderTokensFromState(); saveCurrentPhase(); }),
  'a formation': p => p.evaluate(() => resetTokensToDefaults()),
  'Clear': p => p.evaluate(() => { state.objects = []; resetTokensToDefaults(); state.phases.forEach(x => { x.objects = []; }); }),
  'another court': p => p.evaluate(() => { state.courtId = 'whiteboard'; syncCanvas(); }),
  'their own play from My Plays': p => p.evaluate(() => { state.savedTactics = [{ id: 1, name: 'mine', courtId: 'basketball_half', objects: [], tokens: structuredClone(state.tokenPositions), phases: [{ objects: [], tokens: structuredClone(state.tokenPositions) }, { objects: [], tokens: structuredClone(state.tokenPositions) }] }]; loadTactic(0); }),
};
for (const [name, change] of Object.entries(WAYS)) test(`no free animation of an own play: ${name}`, async () => {
  for (const [plan, may] of [['', false], ['isPro', true]]) { const { ctx, page } = await open('computer', link(3), { plan }); same(await play(page), true, 'as it came'); await page.evaluate(() => { stopAnimation(); loadPhase(0); }); await change(page); await page.waitForTimeout(80);
    const n = await page.evaluate(() => state.phases.length); same(n > 1, !/formation|Clear/.test(name), 'the steps');   // these two begin an empty board
    await page.click('#btn-play-anim'); await page.waitForTimeout(120); same([await runs(page), await asked(page)], [may && n > 1, !may], `${plan || 'free'}: after the change`); await ctx.close(); }
});
test('their changes are still their own after a reload, and Undo gives the play of the sender back', async () => {
  const { ctx, page } = await open('computer', link(3)); await WAYS['a line drawn'](page); await page.waitForTimeout(450); assert(!await play(page), 'changed'); await page.evaluate(() => closeModal('modal-feature-preview')); await page.evaluate(() => undo()); same(await play(page), true, 'after Undo'); await page.evaluate(() => { stopAnimation(); loadPhase(0); redo(); }); await page.waitForTimeout(450);
  await page.reload(); await page.waitForFunction(() => document.querySelector('.player-token') && state.phases?.length === 3); await page.waitForTimeout(100); same([await play(page), await asked(page)], [false, true], 'after a reload'); await ctx.close();
});
test('adding a step, saving a video and sending an own play in steps stay Pro', async () => {
  for (const [f, id] of [['addPhase', 'modal-feature-preview'], ['exportClip', 'modal-feature-preview'], ['shareLink', 'modal-paywall']]) { const { ctx, page } = await open('computer', link(3)); await page.evaluate(f => window[f](), f); await page.waitForTimeout(150); same([await isOpen(page, id), await page.evaluate(() => state.phases.length)], [true, 3], f); await ctx.close(); }
});
test('an own board in steps plays for nobody without Pro, also when a link was open before', async () => {
  const { ctx, page } = await open('computer', '/app?court=basketball_half'); await steps(page, 3); await page.click('#btn-play-anim'); await opens(page); same(await runs(page), false, 'no link'); await ctx.close();
});
test('with one step the button asks as before', async () => {
  const { ctx, page } = await open('computer', link(1)); await page.click('#btn-play-anim'); await opens(page); same(await runs(page), false, 'one step'); assert(!await page.locator('#share-footer-pro').isVisible(), 'the line'); await ctx.close();
});

// ── The quiet line ──
test('under the play one line says that own moving plays are part of Pro', async () => {
  for (const size of ['smallest phone', '375', 'iPhone', '430', 'phone on its side', 'Duo', 'iPad', 'computer']) { const { ctx, page } = await open(size, link(3), { storage: NEW, choice: 'yes' }); const l = page.locator('#share-footer-pro');
    same(await l.innerText(), 'Animate your own plays with Pro', size); const b = await l.boundingBox(), c = await page.locator('#share-footer-cta').boundingBox(); assert(b.height >= 44 && b.x >= 0 && b.x + b.width <= c.x + .5 && c.x + c.width <= SCREENS[size][0] && b.y >= SCREENS[size][1] - 60, `${size}: ${JSON.stringify([b, c])}`);
    same(await l.evaluate(e => e.scrollWidth <= e.clientWidth && e.scrollHeight <= e.clientHeight), true, `${size}: cut`); await l.click(); await opens(page); await page.click('#modal-feature-preview .fp-cta'); await opens(page, 'modal-paywall'); same((await events(page, 'paywall_shown')).map(e => e.source), ['shared_play'], 'the source'); same(await page.textContent('#paywall-hero-title'), 'Animate Your Own Plays', 'the headline'); await ctx.close(); }
});
test('the line is not there for Pro and Club', async () => {
  for (const plan of ['isPro', 'isClub']) { const { ctx, page } = await open('computer', link(3), { plan }); await page.evaluate(() => markLocks()); assert(!await page.locator('#share-footer-pro').isVisible(), plan); await ctx.close(); }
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
      const error = await attempt(t, engine, browser);
      if (error) { console.log(`  ✗ [${engine}] ${t.name}\n      ${error}`); failed++; }
      else { console.log(`  ✓ [${engine}] ${t.name}`); passed++; }
    }
  }));
  await browser.close();
}
srv.close();
console.log(`\n${passed}/${passed + failed} passed`);
process.exit(failed ? 1 : 0);
