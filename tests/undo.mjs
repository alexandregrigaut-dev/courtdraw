// Undo and redo take back the last thing somebody did, whatever it was: a line,
// a player, the ball, a formation. Every phase has its own steps.
//
// The real page in Chromium and WebKit, Firebase replaced by a stub.
//
// Run: node tests/undo.mjs [part of a test name]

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
const LIBRARY = require(path.join(ROOT, 'tactics-library.js'));
// What the server sends: the plays of coaches.
const COACH = { id: 'coach-play', name: 'By a coach', authorName: 'coach_anna', sport: 'Table Tennis', courtId: 'table_tennis', objects: [], phases: [], currentPhase: 0, saveCount: 0,
  tokens: [{ team: 'blue', label: 'QB', pct: [0.4, 0.5] }, { team: 'ball', label: '', pct: [0.5, 0.5] }] };
const PLAYS = [COACH];

let browser;
const SIZES = { phone: { width: 390, height: 760 }, 'phone sideways': { width: 760, height: 390 }, computer: { width: 1280, height: 760 } };
const ANSWERED = { courtdraw_privacy_choice: JSON.stringify({ v: 1, choice: 'no', at: new Date().toISOString() }) };
async function open(address, size, storage = {}) {
  const phone = size !== 'computer', ctx = await browser.newContext({ viewport: SIZES[size], screen: SIZES[size], hasTouch: phone, isMobile: phone, serviceWorkers: 'block' });
  await ctx.addInitScript(s => { for (const [k, v] of Object.entries(s)) if (localStorage.getItem(k) === null) localStorage.setItem(k, v); }, { pwa_banner_dismissed: '1', ...storage });
  await ctx.route(u => u.origin !== BASE, r => r.abort());
  await ctx.route('https://www.gstatic.com/firebasejs/**', r => r.fulfill({ contentType: 'text/javascript', body: FIREBASE, headers: { 'access-control-allow-origin': '*' } }));
  await ctx.route(/\/(api|\.netlify\/functions)\//, r => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ plays: PLAYS, total: PLAYS.length }) }));
  const page = await ctx.newPage(); page.setDefaultTimeout(8000);
  const go = async to => {
    await page.goto(BASE + to);
    await page.waitForFunction(() => document.querySelector('.player-token'));
    await page.evaluate(() => { window.said = []; const t = showToast; showToast = (m, ...x) => { said.push(m); t(m, ...x); }; });
  };
  await go(address);
  return { ctx, page, go };
}
const READY = { ...ANSWERED, cd_welcomed: '1', courtdraw_free_court: 'football_full' };
// A place on the board, as a point of the screen: the board is turned on an upright phone.
const at = (page, x, y) => page.evaluate(([x, y]) => { const r = canvas.getBoundingClientRect(); return state.portraitRotated ? [r.x + r.width * (1 - y), r.y + r.height * x] : [r.x + r.width * x, r.y + r.height * y]; }, [x, y]);
async function pull(page, from, to, how = {}) {
  await page.mouse.move(...await at(page, ...from)); await page.mouse.down();
  await page.mouse.move(...await at(page, ...to), { steps: 6 });
  if (!how.hold) await page.mouse.up();
}
const now = page => page.evaluate(() => JSON.stringify({ court: state.courtId, phase: state.currentPhase, objects: state.objects, tokens: state.tokenPositions,
  shown: [...document.querySelectorAll('.player-token')].map(e => `${e.className}|${e.textContent.trim()}|${Math.round(parseFloat(e.style.left))},${Math.round(parseFloat(e.style.top))}`), phases: state.phases.length }));
const buttons = page => page.evaluate(() => [!document.getElementById('btn-undo').disabled, !document.getElementById('btn-redo').disabled].join());
const board = async (size = 'computer', address = '/app?court=football_full', storage = READY) => { const o = await open(address, size, storage); await o.page.waitForTimeout(500); o.page.on('dialog', d => d.accept()); return o; };
const place = (page, team, label) => page.evaluate(([t, l]) => state.tokenPositions.find(p => p.team === t && (l === undefined || p.label === l)).pct, [team, label]);
const pro = page => page.evaluate(() => { state.isPro = true; updatePhaseUI(); });
const arrow = async (page, from = [.44, .3], to = [.56, .36]) => { await page.evaluate(() => setTool('arrow')); await pull(page, from, to); };

const STEPS = {
  'a line': page => arrow(page, [.4, .7], [.6, .62]),
  'a player pulled': async page => pull(page, await place(page, 'blue', 'GK'), [.2, .3]),
  'the ball pulled': async page => pull(page, await place(page, 'ball'), [.6, .7]),
  'a player added': page => page.evaluate(() => addPlayer()),
  'a player removed': async page => { await page.mouse.move(...await at(page, ...await place(page, 'red', 'GK'))); await page.mouse.down(); await page.waitForTimeout(750); await page.mouse.up(); await page.click('.player-menu .remove'); },
  'a player renamed': async page => { await page.mouse.click(...await at(page, ...await place(page, 'blue', 'GK'))); await page.click('.player-menu .rename'); await page.keyboard.type('10'); await page.keyboard.press('Enter'); },
  'a formation': page => page.evaluate(() => applyFormation(window.__getFormations('football_full')[2].id)),
  'the players put back': async page => { await page.evaluate(() => confirmResetPositions()); },
  'a line moved': async page => { await page.evaluate(() => setTool('select')); await pull(page, [.5, .33], [.55, .75]); },
  'the end of a line pulled': async page => { await page.evaluate(() => { setTool('select'); state.selectedIdx = 0; redrawAll(); }); await pull(page, [.56, .36], [.7, .6]); },
  'a new colour': async page => { await page.evaluate(() => { setTool('select'); state.selectedIdx = 0; updateSelectBar(); document.querySelectorAll('.sel-color-dot')[2].dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); }); },
  'a line taken out': page => page.evaluate(() => { setTool('select'); state.selectedIdx = 0; deleteSelected(); }),
  'the eraser': async page => { await page.evaluate(() => setTool('eraser')); await pull(page, [.5, .2], [.5, .45]); },
};
for (const size of ['computer', 'phone']) test(`${size}: one step back and one step forward for everything on the board`, async () => {
  const wrong = [];
  for (const [what, act] of Object.entries(STEPS)) {
    const { ctx, page } = await board(size), broken = []; page.on('pageerror', e => broken.push(e.message));
    await arrow(page);                                     // the step before must stay
    if (what === 'the players put back') await pull(page, await place(page, 'blue', 'GK'), [.3, .2]);
    const before = await now(page);
    await act(page); await page.waitForTimeout(150);
    const after = await now(page);
    if (after === before) wrong.push(`${what}: did nothing`);
    await page.evaluate(() => undo()); if (await now(page) !== before) wrong.push(`${what}: not taken back`);
    await page.evaluate(() => redo()); if (await now(page) !== after) wrong.push(`${what}: not done again`);
    await page.evaluate(() => undo()); if (await now(page) !== before) wrong.push(`${what}: not taken back the second time`);
    if (broken.length) wrong.push(`${what}: ${broken[0]}`);
    await ctx.close();
  }
  assert(!wrong.length, wrong.join('; '));
});

test('clearing takes back every phase, with the steps of each', async () => {
  const { ctx, page } = await board(); await pro(page);
  await arrow(page); await page.evaluate(() => addPhase()); await arrow(page, [.4, .7], [.6, .7]);
  const before = await now(page);
  await page.evaluate(() => clearBoard()); await page.waitForTimeout(200);
  assert(await page.evaluate(() => state.phases.length === 1 && !state.objects.length), 'not cleared');
  await page.evaluate(() => undo());
  assert(await now(page) === before, 'the two phases are not back');
  await page.evaluate(() => undo()); assert(await page.evaluate(() => state.currentPhase === 1 && !state.objects.length), 'the step in phase 2 is gone');
  await page.evaluate(() => { redo(); redo(); }); assert(await page.evaluate(() => state.phases.length === 1 && !state.objects.length), 'not cleared again');
  await ctx.close();
});

test('every phase has its own steps', async () => {
  const { ctx, page } = await board(); await pro(page);
  await arrow(page); await arrow(page, [.4, .7], [.6, .7]);
  const first = await page.evaluate(() => JSON.stringify(state.objects));
  await page.evaluate(() => addPhase());
  assert(await buttons(page) === 'false,false', `in a new phase: ${await buttons(page)}`);
  await page.evaluate(() => { undo(); undo(); });
  assert(await page.evaluate(() => !state.objects.length), 'the drawings of phase 1 are in phase 2');
  await pull(page, await place(page, 'blue', 'GK'), [.2, .3]);
  const moved = String(await place(page, 'blue', 'GK'));
  await page.evaluate(() => prevPhase());
  assert(await page.evaluate(() => JSON.stringify(state.objects)) === first && await buttons(page) === 'true,false', `back in phase 1: ${await buttons(page)}`);
  await page.evaluate(() => undo()); assert(await page.evaluate(() => state.objects.length) === 1, 'phase 1');
  await page.evaluate(() => nextPhase()); assert(String(await place(page, 'blue', 'GK')) === moved, 'phase 2 changed');
  await page.evaluate(() => undo()); assert(String(await place(page, 'blue', 'GK')) !== moved, 'the player of phase 2 stays');
  await ctx.close();
});

test('another court or another play starts with one step: back to the drawing before it', async () => {
  const { ctx, page } = await board(); await pro(page);
  for (const go of [() => switchCourt('padel', false), () => openPlayById('football_give_and_go'), () => { state.savedTactics = [{ id: 1, name: 'x', courtId: 'padel', objects: [], tokens: state.tokenPositions }]; loadTactic(0); }]) {
    await arrow(page); assert((await buttons(page)).startsWith('true'), 'no step to begin with');
    const before = await now(page);
    await page.evaluate(`(${go})()`); await page.waitForTimeout(600);
    assert(await buttons(page) === 'true,false', `${go}: ${await buttons(page)}`);
    await page.evaluate(() => undo()); assert(await now(page) === before, `${go}: undo does not bring the drawing back`);
    await page.evaluate(() => { redo(); boardIsKept(); switchCourt('football_full', false); }); await page.waitForTimeout(600);
    assert(await buttons(page) === 'false,false', `${go}: a board that is saved leaves a step`);
  }
  await ctx.close();
});

test('the eraser on an empty place, and a player held but not moved, are no steps', async () => {
  const { ctx, page } = await board();
  await arrow(page); await arrow(page, [.4, .7], [.6, .7]); await page.evaluate(() => undo());
  assert(await buttons(page) === 'true,true', await buttons(page));
  await page.evaluate(() => setTool('eraser')); await pull(page, [.5, .9], [.55, .95]);
  assert(await buttons(page) === 'true,true', `after the eraser: ${await buttons(page)}`);
  await page.evaluate(() => setTool('arrow'));   // with Erase a tap removes the player: tests/easier-editing.mjs
  await page.mouse.click(...await at(page, ...await place(page, 'blue', 'GK'))); await page.keyboard.press('Escape');
  assert(await buttons(page) === 'true,true', `after a tap on a player: ${await buttons(page)}`);
  await page.evaluate(() => redo()); assert(await page.evaluate(() => state.objects.length) === 2, 'redo is gone');
  await ctx.close();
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
      try { await tried(t, engine, browser); console.log(`  ✓ [${engine}] ${t.name}`); passed++; }
      catch (e) { console.log(`  ✗ [${engine}] ${t.name}\n      ${String(e.message).split('\n')[0]}`); failed++; }
    }
  }));
  await browser.close();
}
srv.close();
console.log(`\n${passed}/${passed + failed} passed`);
process.exit(failed ? 1 : 0);
