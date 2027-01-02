// The board is there before the files of the sign-in are: somebody who comes
// from an advertisement on a phone can draw at once, and nothing jumps.
//
// Run: node tests/fast-start.mjs [part of a test name]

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
const test = (name, fn) => tests.push({ name, fn });
function assert(cond, msg) { if (!cond) throw new Error(msg || 'assertion failed'); }

const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png' };
const srv = http.createServer((q, r) => {
  let p = decodeURIComponent(new URL(q.url, 'http://x').pathname); if (p === '/app') p = '/courtdraw-app.html'; if (p.endsWith('/')) p += 'index.html';
  const f = path.join(ROOT, p);
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'text/plain' }); fs.createReadStream(f).pipe(r);
});
await new Promise(r => srv.listen(0, '127.0.0.1', r));
const BASE = `http://127.0.0.1:${srv.address().port}`;

const AUTH = `
export const getAuth = () => ({ currentUser: null, authStateReady: async () => {} }), onAuthStateChanged = (a, f) => { setTimeout(() => f(globalThis.__user || null), 0); return () => {}; };
export const createUserWithEmailAndPassword = async () => {}, signInWithEmailAndPassword = async () => {}, signInWithPopup = async () => {}, getAdditionalUserInfo = () => ({}), signOut = async () => {};
export const setPersistence = async () => {}, sendPasswordResetEmail = async () => {}, updateProfile = async () => {}, browserLocalPersistence = {}, browserSessionPersistence = {};
export class GoogleAuthProvider { setCustomParameters() {} }`;
const STORE = `
export const getFirestore = () => ({}), collection = () => ({}), onSnapshot = () => () => {}, arrayUnion = () => ({}), doc = () => ({});
export const getDoc = async () => ({ exists: () => true, data: () => globalThis.__account || {} }), getDocs = async () => ({ forEach() {}, docs: [], empty: true }), setDoc = async () => {}, deleteDoc = async () => {};`;

// Four pages at a time: with all of them at once a small machine takes longer
// to open them than a test waits.
let free = 4; const waiting = [];
/** A browser for one test. done() closes what the test left open. */
function browserFor(b) {
  const mine = [];
  return {
    async newContext(options) {
      if (free) free--; else await new Promise(r => waiting.push(r));
      const ctx = await b.newContext(options); mine.push(ctx);
      ctx.on('close', () => { const next = waiting.shift(); if (next) next(); else free++; });
      return ctx;
    },
    done: () => Promise.all(mine.map(c => c.close())),
  };
}

/** The app on a phone. The sign-in files and the font wait until release(). */
async function open(b, address, { storage = {}, broken, first } = {}) {
  const ctx = await b.newContext({ viewport: { width: 390, height: 780 }, hasTouch: true, isMobile: true, serviceWorkers: 'block' }), errors = [];
  let release; const later = new Promise(r => { release = r; });
  await ctx.route(u => u.origin !== BASE, async r => {
    const u = r.request().url(), js = body => r.fulfill({ contentType: 'text/javascript', headers: { 'access-control-allow-origin': '*' }, body });
    if (/firebasejs/.test(u)) { await later; return js(u.includes('auth') ? AUTH : u.includes('firestore') ? STORE : 'export const initializeApp = () => ({});').catch(() => {}); }
    if (/fonts\./.test(u)) { await later; return r.fulfill({ contentType: 'text/css', body: '' }).catch(() => {}); }
    return r.abort();
  });
  await ctx.route(/\/(api|\.netlify\/functions)\//, r => r.fulfill({ contentType: 'application/json', body: '{"plays":[]}' }));
  if (first) await ctx.addInitScript(first);
  if (broken) await ctx.route(broken, r => r.abort());
  await ctx.addInitScript(s => {
    for (const k in s) if (localStorage.getItem(k) === null) localStorage.setItem(k, s[k]);
    // Where the court is, from the first moment it is drawn.
    window.__places = []; window.__names = [];
    const look = () => { const c = document.getElementById('court-svg'), t = document.getElementById('board-area'); if (c && c.children.length) { const b = c.getBoundingClientRect(), a = t.getBoundingClientRect(), at = [b.left, b.top, b.width, b.height, a.top, a.height].map(Math.round).join(); if (__places[__places.length - 1] !== at) __places.push(at); const n = document.getElementById('court-name-chip').textContent + document.querySelectorAll('.player-token').length; if (document.querySelector('.player-token') && __names[__names.length - 1] !== n) __names.push(n); } requestAnimationFrame(look); };
    requestAnimationFrame(look);
  }, { pwa_banner_dismissed: '1', courtdraw_privacy_choice: JSON.stringify({ v: 1, choice: 'no', at: new Date().toISOString() }), ...storage });
  const p = await ctx.newPage(); p.setDefaultTimeout(8000); p.on('pageerror', e => errors.push(e.message));
  await p.goto(BASE + address, { waitUntil: 'commit' });
  return { ctx, p, release, errors };
}
const players = p => p.waitForFunction(() => document.querySelectorAll('.player-token').length > 2);
async function drag(p) {
  const place = () => p.evaluate(() => { const b = document.querySelector('.player-token').getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2]; });
  const [x, y] = await place(); await p.mouse.move(x, y); await p.mouse.down(); await p.mouse.move(x + 20, y + 30, { steps: 4 }); await p.mouse.up();
  const [x2, y2] = await place(); assert(Math.abs(x2 - x - 20) < 6 && Math.abs(y2 - y - 30) < 6, `the player went from ${x},${y} to ${x2},${y2}`);
}

test('the players can be moved while the sign-in and the font are still on their way', async b => {
  const { ctx, p, release, errors } = await open(b, '/app?court=basketball_half'); await players(p);
  assert(/Basketball/.test(await p.textContent('#court-name-chip')), 'another court'); await drag(p);
  assert(await p.evaluate(() => typeof window.__signOut) === 'undefined', 'this test does not hold the sign-in back');
  release(); await p.waitForFunction(() => typeof window.__signOut === 'function'); await p.waitForTimeout(400);
  await drag(p); assert(!errors.length, errors.join()); await ctx.close();
});

test('the court is drawn once, in its place, and stays there', async b => {
  // On a later visit a card stands above the courts of the racket sports.
  for (const [address, storage] of [['/app?court=basketball_half', {}], ['/app?court=football_full', {}], ['/app?court=padel', { cd_welcomed: '1' }]]) {
    const { ctx, p, release } = await open(b, address, { storage }); await players(p); release(); await p.waitForLoadState('load'); await p.waitForTimeout(500);
    const places = await p.evaluate(() => window.__places); assert(places.length === 1, `${address}: ${places.join(' then ')}`); await ctx.close();
  }
});

test('before the court is known, no other court is named', async b => {
  const page = fs.readFileSync(path.join(ROOT, 'courtdraw-app.html'), 'utf8');
  assert(/<button id="court-name-chip"[^>]*>&nbsp;</.test(page), page.match(/<button id="court-name-chip".*/)[0]);
});

test('a play from an ad page opens without waiting for the sign-in', async b => {
  const { ctx, p, errors } = await open(b, '/app?play=basketball_give_and_go');
  await p.waitForFunction(() => typeof state !== 'undefined' && state.courtId === 'basketball_half' && state.objects.length > 0); await drag(p);
  const names = await p.evaluate(() => window.__names); assert(names.length === 1 && /Basketball/.test(names[0]), `first another court: ${names.join(' then ')}`);
  assert(!errors.length, errors.join()); await ctx.close();
});

test('an unfinished drawing is back before somebody can start another one', async b => {
  const first = await open(b, '/app?court=padel'); await players(first.p); await drag(first.p);
  const kept = await first.p.evaluate(() => { saveBoardDraft(); return JSON.stringify({ ...localStorage }); }); await first.ctx.close();
  const { ctx, p } = await open(b, '/app?court=padel', { storage: JSON.parse(kept) });
  await p.waitForFunction(() => document.getElementById('toast')?.classList.contains('show')); assert(await p.evaluate(() => !boardIsUntouched()), 'it is not back'); await ctx.close();
});

test('a drawing and a play that come back are there together with the players, not a moment into the next line', async b => {
  const line = { type: 'arrow', x1: 100, y1: 100, x2: 200, y2: 200, color: '#fff', width: 3 };
  const first = await open(b, '/app?court=padel'); await players(first.p);
  const kept = await first.p.evaluate(l => { state.objects.push(l); saveBoardDraft(); return JSON.stringify({ ...localStorage }); }, line);
  const tokens = await first.p.evaluate(() => state.tokenPositions); await first.ctx.close(); assert(tokens.length > 3, 'no players to queue');
  const queued = JSON.stringify({ id: 'x1', name: 'Queued', courtId: 'padel', objects: [line], tokens });
  for (const [address, storage] of [['/app?court=padel', JSON.parse(kept)], ['/app?court=padel&loadplay=1', {}]]) {
    const ctx = await b.newContext({ viewport: { width: 390, height: 780 }, serviceWorkers: 'block' });
    await ctx.route(u => u.origin !== BASE, r => r.abort()); await ctx.route(/\/(api|\.netlify\/functions)\//, r => r.fulfill({ contentType: 'application/json', body: '{"plays":[]}' }));
    await ctx.addInitScript(([s, q]) => {
      for (const k in s) localStorage.setItem(k, s[k]); if (q) sessionStorage.setItem('courtdraw_queued_play', q);
      let n = 0, from; const look = () => { n++; if (!window.__seen && document.querySelector('.player-token')) { window.__seen = performance.now(); from = n; } if (window.__seen && !window.__back && state.objects.length) { window.__back = performance.now(); window.__frames = n - from; } requestAnimationFrame(look); }; requestAnimationFrame(look);
    }, [{ pwa_banner_dismissed: '1', cd_welcomed: '1', ...storage }, address.includes('loadplay') && queued]);
    const p = await ctx.newPage(); await p.goto(BASE + address); await p.waitForFunction(() => window.__back, null, { timeout: 6000 });
    const [gap, frames] = await p.evaluate(() => [__back - __seen, __frames]);
    // On a slow machine one single picture can take longer than that.
    assert(gap < 200 || frames <= 2, `${address}: ${Math.round(gap)} ms and ${frames} pictures after the players`); await ctx.close();
  }
});

// The welcome comes 600 ms after the players. Here later, so that a slow
// machine is as quick as a person.
const LATER = () => { const wait = window.setTimeout; window.setTimeout = (f, ms, ...x) => wait(f, ms === 600 ? 2000 : ms, ...x); };
const opened = p => p.evaluate(() => [...document.querySelectorAll('.modal-backdrop.open, #community-library-modal.open')].map(e => e.id).join());
const line = async p => { const b = await p.locator('#drawing-canvas').boundingBox(); await p.mouse.move(b.x + 40, b.y + b.height * .45); await p.mouse.down(); await p.mouse.move(b.x + 90, b.y + b.height * .5, { steps: 3 }); };

const COACH = JSON.stringify({ id: 'link-1', name: 'Tuesday U14', link: '#session=x', blocks: 1, min: 10 });
test('whoever has begun is not interrupted by the welcome; whoever has not, gets it', async b => {
  const NEW = { courtdraw_free_court: '' }, asked = { courtdraw_privacy_choice: '' };
  const ways = {
    'a player moved': [drag, ''], 'a line started': [line, ''], 'a tool chosen': [p => p.click('[data-tool="dashed-arrow"]'), ''],
    'a button pressed': [p => p.click('#btn-theme'), ''], 'a key pressed': [p => p.keyboard.press('l'), ''],
    // A screen reader presses without a pointer, and an address can open a window by itself.
    'a button pressed without a pointer': [p => p.evaluate(() => document.getElementById('btn-theme').click()), ''],
    'Sessions opened, with the training of their coach': [p => p.evaluate(() => document.getElementById('btn-sessions').click()), 'modal-session', { courtdraw_coach_session: COACH }],
    'a window that opened by itself': [p => p.evaluate(() => showFeaturePreview('clip')), 'modal-feature-preview'],
    'such a window, closed again at once': [async p => { await p.evaluate(() => showFeaturePreview('clip')); await p.keyboard.press('Escape'); }, ''],
    'nothing': [() => {}, 'modal-welcome'], 'only the cookie question answered': [p => p.click('#pc-bar button >> nth=0'), 'modal-welcome', asked],
  };
  await Promise.all(Object.entries(ways).map(async ([name, [act, over, more]]) => {
    const { ctx, p, release } = await open(b, '/app', { storage: { ...NEW, ...more }, first: LATER }); release(); await players(p);
    assert(!await opened(p), `${name}: too early`); await act(p); await p.waitForTimeout(2600);
    const now = await opened(p); assert(now === over, `${name}: open is "${now}"`); await ctx.close();
  }));
});

test('nor by the list of sports, when a button was pressed before the players were there', async b => {
  for (const begun of [true, false]) {
    const { ctx, p, release } = await open(b, '/app', { storage: { cd_welcomed: '1' }, first: () => { const wait = window.setTimeout; window.setTimeout = (f, ms, ...x) => wait(f, ms === 80 ? 1500 : ms, ...x); } });
    release(); await p.waitForFunction(() => document.getElementById('court-svg')?.children.length); if (begun) await p.click('[data-tool="dashed-arrow"]');
    await players(p); await p.waitForTimeout(400); const now = await opened(p); assert(now === (begun ? '' : 'modal-court-picker'), `begun ${begun}: open is "${now}"`); await ctx.close();
  }
});

test('the link to the library opens it together with the players, and no welcome on top', async b => {
  const { ctx, p } = await open(b, '/app?community=1'); await players(p);
  await p.waitForFunction(() => document.getElementById('community-library-modal').classList.contains('open'), null, { timeout: 1000 });
  await p.waitForTimeout(1000); assert(await opened(p) === 'community-library-modal', await opened(p)); await ctx.close();
});

test('a note of the account waits until the line is finished', async b => {
  const trial = () => { window.__user = { uid: 'u1', email: 'a@example.com', metadata: {}, getIdToken: async () => 't' }; window.__account = { plan: 'pro', username: 'c', isTrialing: true, trialEndsAt: new Date(Date.now() + 864e5).toISOString() }; };
  const planner = () => { window.__user = { uid: 'u1', email: 'a@example.com', metadata: {}, getIdToken: async () => 't' }; window.__account = { plan: 'pro', username: 'c' }; window.keptSession = Promise.resolve('u1'); };   // signed in on this device before
  for (const [first, note, address] of [[trial, '#trial-banner.show', ''], [planner, '#modal-session.open', '&sessions=1']]) {
    const { ctx, p, release } = await open(b, '/app?court=padel' + address, { first }); await players(p); await line(p);
    release(); await p.waitForFunction(() => window.__planState); await p.waitForTimeout(300);
    assert(!await p.locator(note).count(), `${note} in the middle of the line`); await p.mouse.up();
    await p.waitForSelector(note, { state: 'attached', timeout: 2000 }); assert(await p.evaluate(() => state.objects.length) === 1, `${note}: the line is not there`); await ctx.close();
  }
});

test('the banner for a second visit does not come over a board in use, and is kept for the next visit', async b => {
  const soon = () => { const wait = window.setTimeout; window.setTimeout = (f, ms, ...x) => wait(f, ms === 5000 ? 2000 : ms, ...x); };
  for (const begun of [true, false]) {
    const { ctx, p, release } = await open(b, '/app?court=padel', { storage: { cd_visit_count: '1', cd_welcomed: '1' }, first: soon }); release(); await players(p);
    if (begun) await drag(p); await p.waitForTimeout(2500);
    const [shown, spent] = await p.evaluate(() => [document.getElementById('return-visitor-banner').classList.contains('visible'), !!localStorage.getItem('cd_return_prompt_shown')]);
    assert(shown === !begun && spent === !begun, `begun ${begun}: shown ${shown}, used up ${spent}`); await ctx.close();
  }
});

test('without the file of the courts the app still starts', async b => {
  const { ctx, p, release } = await open(b, '/app?court=padel', { broken: '**/src/sports-config.js' }); release();
  await p.waitForFunction(() => document.getElementById('court-svg')?.children.length && /Padel/.test(document.getElementById('court-name-chip').textContent)); await ctx.close();
});

test('the pages our ads lead to do not change their font while somebody reads', () => {
  for (const f of ['index.html', 'basketball-tactics-board/index.html', 'football-tactics-board/index.html', 'pe-teachers/index.html', 'courtdraw-app.html']) {
    const page = fs.readFileSync(path.join(ROOT, f), 'utf8').replace(/<noscript>.*?<\/noscript>/g, ''), fonts = page.match(/<link[^>]*fonts\.(googleapis\.com|bunny\.net)\/css[^>]*>/g);
    assert(fonts.length === 1 && /rel="preload"/.test(fonts[0]) && /display=optional/.test(fonts[0]), `${f}: ${fonts}`);
  }
});

const only = process.argv[2];
let bad = 0, ran = 0;
const run = tests.filter(t => !only || t.name.includes(only));
const say = (ok, name, e) => { ran++; if (!ok) bad++; console.log(`${ok ? '  ✓' : '  ✗'} ${name}${ok ? '' : '\n      ' + e.message.split('\n')[0]}`); };
for (const engine of (process.env.ENGINES || 'chromium,webkit').split(',')) {
  let b;
  try { b = await pw[engine].launch(); } catch (e) { if (process.env.CI) say(0, engine, e); else console.log(`  – ${engine} is not here`); continue; }
  await Promise.all(run.map(async t => { const own = browserFor(b); try { await tried({ name: t.name, fn: async () => { await own.done(); await t.fn(own); } }, engine, b); say(1, `${engine}: ${t.name}`); } catch (e) { say(0, `${engine}: ${t.name}`, e); } finally { await own.done(); } }));
  await b.close();
}
srv.close();
console.log(`\n${ran - bad}/${ran} passed`);
process.exit(bad ? 1 : 0);
