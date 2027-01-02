// An unfinished drawing is not lost: it is kept after every change, every tab has
// its own, it waits longer than a day, and a drawing that makes way for another
// play or another court can be brought back.
//
// The real page in Chromium and WebKit, Firebase replaced by a stub.
//
// Run: node tests/keep-drawings.mjs [part of a test name]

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


const DRAFT = 'courtdraw_board_draft';
const kept = page => page.evaluate(k => Object.keys(localStorage).filter(x => x.startsWith(k)).map(x => JSON.parse(localStorage.getItem(x))).map(d => d.phases.reduce((n, p) => n + p.objects.length, 0)).sort().join(), DRAFT);
const lines = page => page.evaluate(() => { saveCurrentPhase(); return state.phases.map(p => p.objects.length).join(); });
const where = page => page.evaluate(() => state.courtId);
const toast = page => page.evaluate(() => { const t = document.getElementById('toast'); return t.classList.contains('show') ? t.innerText : ''; });
const PRO = { ...READY, courtdraw_pro: '1' };
// Until the board is at rest: a slow machine may still be laying it out.
const settle = async page => {
  await page.waitForTimeout(700);
  for (let i = 0, last = ''; i < 20; i++) { const is = await now(page); if (is === last) return; last = is; await page.waitForTimeout(100); }
};
const differs = (a, b) => { const x = JSON.parse(a), y = JSON.parse(b); return Object.keys(x).filter(k => JSON.stringify(x[k]) !== JSON.stringify(y[k])).map(k => `${k} ${JSON.stringify(x[k])} became ${JSON.stringify(y[k])}`).join(', '); };
// The page is gone without a word to it, as when a phone stops it in the background.
const killed = page => page.evaluate(() => { for (const e of ['pagehide', 'beforeunload', 'visibilitychange']) window.addEventListener(e, x => x.stopImmediatePropagation(), true); }).then(() => page.close());
const again = async (ctx, address = '/app') => {
  const page = await ctx.newPage(); page.setDefaultTimeout(8000);
  await page.goto(BASE + address); await page.waitForFunction(() => document.querySelector('.player-token')); await settle(page); return page;
};

test('a drawing is kept after every change, not only on the way out', async () => {
  const { ctx, page } = await board();
  await arrow(page); await settle(page);
  assert(await kept(page) === '1', `after a line: ${await kept(page)}`);
  await page.evaluate(() => undo()); await settle(page);
  assert(await kept(page) === '', `after undo: ${await kept(page)}`);
  await page.evaluate(() => redo()); await settle(page);
  assert(await kept(page) === '1', `after redo: ${await kept(page)}`);
  await killed(page);
  const next = await again(ctx);
  assert(await lines(next) === '1', `it did not come back: ${await lines(next)}`);
  await killed(next);                                       // and that page is stopped too, before anything is changed
  const third = await again(ctx);
  assert(await lines(third) === '1', `gone the second time: ${await lines(third)}`);
  await ctx.close();
});

test('it is kept at once when the page goes to the background', async () => {
  const { ctx, page } = await board();
  await arrow(page);
  await page.evaluate(() => { Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true }); document.dispatchEvent(new Event('visibilitychange')); });
  assert(await kept(page) === '1', `in the background: ${await kept(page)}`);
  await ctx.close();
});

// For a moment the new court is there and the players of the old one still are.
test('leaving while the court changes keeps no board that nobody drew, and loses no drawing', async () => {
  const { ctx, page } = await board(); await pro(page);
  const inBetween = () => page.evaluate(() => { switchCourt(state.courtId === 'handball' ? 'basketball_half' : 'handball'); saveBoardDraft(); });
  await inBetween(); assert(await kept(page) === '', `an empty board: ${await kept(page)}`);
  await page.waitForFunction(() => boardIsUntouched());
  await arrow(page); await settle(page); assert(await kept(page) === '1', `after a line: ${await kept(page)}`);
  const key = await page.evaluate(() => Object.keys(localStorage).find(k => k.startsWith(BOARD_DRAFT_KEY))), before = await page.evaluate(k => JSON.parse(localStorage.getItem(k)), key);
  await inBetween(); const after = await page.evaluate(k => JSON.parse(localStorage.getItem(k)), key);
  assert(after.courtId === before.courtId && after.objects.length === 1, `the drawing went to the next court: ${before.courtId}, ${after.courtId}`);
  await ctx.close();
});
test('every tab keeps its own drawing', async () => {
  const { ctx, page } = await board();
  await arrow(page); await settle(page);
  const other = await again(ctx);
  assert(await lines(other) === '0', 'a second tab must not take the drawing of the first');
  await other.goto(BASE + '/privacy.html');                 // an untouched tab is left
  assert(await kept(other) === '1', `the untouched tab took it away: ${await kept(other)}`);
  const third = await again(ctx);
  await arrow(third); await arrow(third, [.3, .6], [.6, .7]); await settle(third);
  assert(await kept(third) === '1,2', `both must be kept: ${await kept(third)}`);
  await page.close({ runBeforeUnload: true }); await third.waitForTimeout(400);
  await third.close({ runBeforeUnload: true }); await other.waitForTimeout(400);
  assert(await kept(other) === '1,2', `after closing both: ${await kept(other)}`);
  const next = await again(ctx);
  assert(await lines(next) === '2', `the last one opens: ${await lines(next)}`);
  await next.waitForTimeout(2200);
  assert(/last drawing is still here/i.test(await toast(next)), `and the other is offered: ${await toast(next)}`);
  await ctx.close();
});

const old = (days, more = {}) => ({ ...READY, [DRAFT]: JSON.stringify({ v: 1, positions: 2, courtId: 'football_full', objects: [{ type: 'arrow', nx1: .1, ny1: .1, nx2: .4, ny2: .5, color: '#ef4444', w: 3 }], tokens: [{ team: 'blue', label: 'A', pct: [.3, .4] }], currentPhase: 0,
  phases: [{ objects: [{ type: 'arrow', nx1: .1, ny1: .1, nx2: .4, ny2: .5, color: '#ef4444', w: 3 }], tokens: [{ team: 'blue', label: 'A', pct: [.3, .4] }] }], ts: Date.now() - days * 864e5, ...more }) });
test('a drawing waits for weeks, not for a day', async () => {
  for (const [days, want] of [[2, '1'], [25, '1'], [40, '0']]) {
    const { ctx, page } = await board('computer', '/app', old(days));
    await settle(page);
    assert(await lines(page) === want, `${days} days old: ${await lines(page)}`);
    await ctx.close();
  }
});

test('an offer that nobody takes is not repeated for ever', async () => {
  const { ctx, page, go } = await board('computer', '/app?court=padel', { ...old(1), courtdraw_pro: '1' });
  const seen = [];
  for (let i = 0; i < 5; i++) { await page.waitForTimeout(500); seen.push(/last drawing/i.test(await toast(page))); await go('/app?court=padel'); }
  assert(seen.join() === 'true,true,true,false,false', seen.join());
  assert(await kept(page) === '1', 'the drawing itself stays');
  await ctx.close();
});

// What puts something else on the board. The drawing before it can be brought back.
const MINE = { ...PRO, cd_guest_note: '1', courtdraw_tactics_guest: JSON.stringify([{ id: 'p1', name: 'My <b>play</b>', courtId: 'padel', objects: [], tokens: [{ team: 'blue', label: '1', pct: [.2, .5] }], currentPhase: 0, ts: 1, positions: 2 }]) };
const REPLACE = {
  'a saved play': p => p.evaluate(() => loadTactic(0)),
  'a play of the library': p => p.evaluate(() => loadCommunityPlay(_libraryPlays().find(t => t.courtId === 'padel'))),
  'a play of the club': p => p.evaluate(() => loadClubTactic({ name: 'Club', courtId: 'padel', objects: [], tokens: [{ team: 'blue', label: '1', pct: [.2, .5] }] })),
  'another court': p => p.evaluate(() => switchCourt('padel', false)),
};
for (const size of ['computer', 'phone']) test(`${size}: a drawing that makes way can be brought back`, async () => {
  const wrong = [];
  for (const [what, act] of Object.entries(REPLACE)) for (const how of ['button', 'toast']) {
    const { ctx, page } = await board(size, '/app?court=football_full', MINE), broken = [], asked = [];
    page.on('pageerror', e => broken.push(e.message)); page.on('dialog', d => asked.push(d.message()));
    await pro(page); await arrow(page); await page.evaluate(() => addPhase()); await pull(page, await place(page, 'blue', 'GK'), [.2, .3]);
    const before = await now(page);                         // the line is on phase 1, a player moved on phase 2
    await act(page); await settle(page);
    const after = await now(page);
    if (await where(page) !== 'padel') wrong.push(`${what}: did not open`);
    if (!/not saved/i.test(await toast(page))) wrong.push(`${what}: says ${await toast(page)}`);
    if (how === 'toast') { await arrow(page, [.3, .3], [.5, .4]); await page.click('#toast-cta-btn'); } else await page.evaluate(() => undo());
    await settle(page);
    if (await now(page) !== before) wrong.push(`${what}, ${how}: not brought back`);
    if (await lines(page) !== '1,0') wrong.push(`${what}, ${how}: phases ${await lines(page)}`);
    if (how === 'button') { await page.evaluate(() => redo()); await settle(page); const is = await now(page); if (is !== after) wrong.push(`${what}: redo: ${differs(after, is)}`); }
    if (asked.length) wrong.push(`${what}: also asked ${asked}`);
    if (broken.length) wrong.push(`${what}: ${broken[0]}`);
    await ctx.close();
  }
  assert(!wrong.length, wrong.join('; '));
});

test('nothing is said when nothing is lost', async () => {
  const { ctx, page } = await board('computer', '/app?court=football_full', MINE); await pro(page);
  const quiet = async what => { await settle(page); assert(!/not saved/i.test(await toast(page)), `${what}: ${await toast(page)}`); };
  await page.evaluate(() => switchCourt('padel', false)); await quiet('an untouched board');
  await page.evaluate(() => loadCommunityPlay(_libraryPlays()[0])); await settle(page);
  await page.evaluate(() => loadTactic(0)); await quiet('a play of the library, only looked at');
  await page.evaluate(() => loadCommunityPlay(_libraryPlays()[1])); await quiet('a saved play, only looked at');
  await page.evaluate(() => switchCourt('football_full', false)); await settle(page);
  await arrow(page); await page.evaluate(() => saveTactic());
  await page.evaluate(() => loadTactic(0)); await quiet('a drawing that was just saved');
  await arrow(page); const drawn = await lines(page); await page.evaluate(() => loadTactic(0)); await settle(page);
  assert(/not saved/i.test(await toast(page)), `a saved play that was changed: ${drawn}, ${await toast(page)}, ${await page.evaluate(() => [...document.querySelectorAll('.modal-backdrop.open')].map(m => m.id).join())}`);
  await ctx.close();
});

test('a play that came back unchanged is still only looked at', async () => {
  const { ctx, page, go } = await board('computer', '/app?court=football_full', MINE);
  await page.evaluate(() => loadTactic(0)); await settle(page);
  await go('/app'); await settle(page);
  assert(await where(page) === 'padel', 'the play is not back');
  await page.evaluate(() => switchCourt('football_full', false)); await settle(page);
  assert(!/not saved/i.test(await toast(page)), await toast(page));
  await ctx.close();
});

test('a shared play survives a reload, with what the visitor drew on it, and stays the sender\'s', async () => {
  const play = Buffer.from(encodeURIComponent(JSON.stringify({ courtId: 'padel', positions: 2, objects: [], tokens: [{ team: 'blue', label: 'A1', pct: [.5, .5] }] }))).toString('base64');
  const { ctx, page } = await board('phone', '/app#s=' + play, ANSWERED);
  const reload = async () => { await page.reload(); await page.waitForFunction(() => document.querySelector('.player-token')); await settle(page); };
  const seen = () => page.evaluate(() => [state.courtId, state.tokenPositions.length, state.objects.length, document.body.classList.contains('share-view'), location.hash].join());
  await reload(); assert(await seen() === 'padel,1,0,true,', `only looked at: ${await seen()}`);
  await arrow(page, [.4, .7], [.6, .62]); await settle(page);
  await reload(); assert(await seen() === 'padel,1,1,true,', `drawn on: ${await seen()}`);
  assert(await kept(page) === '' && !await page.evaluate(() => localStorage.getItem('courtdraw_free_court')), 'it became the visitor\'s own');
  await page.goto(BASE + '/privacy.html'); await page.goto(BASE + '/app'); await page.waitForFunction(() => document.querySelector('.player-token')); await settle(page);
  assert(!(await seen()).includes('true'), `their own board is the shared one: ${await seen()}`);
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
