// The board works without a connection after one visit, whatever address that
// visit had, an error page is never kept, the installed app opens the board, and
// the board starts in a browser that blocks storage.
//
// The real page and the real sw.js in Chromium and WebKit, Firebase replaced by a stub.
//
// Run: node tests/works-offline.mjs [part of a test name]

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
// What the server does for one visitor: nothing (offline), an error, or its job.
const mode = {}, asked = {}, signIn = {};   // signIn: the sign-in scripts of a visitor, when not the usual stub
const srv = http.createServer((q, r) => {
  const u = new URL(q.url, 'http://x'), who = /who=(\w+)/.exec(q.headers.cookie || '')?.[1];
  if (mode[who] === 'down') return q.socket.destroy();
  if (u.pathname === '/sign-in-stub.js') { r.writeHead(200, { 'content-type': 'text/javascript' }); return r.end(signIn[who] || FIREBASE); }
  (asked[who] ||= []).push(u.pathname);
  if (mode[who] === 'broken') { r.writeHead(503, { 'content-type': 'text/html' }); return r.end('<h1>Service unavailable</h1>'); }
  if (u.pathname === '/enter') { r.writeHead(200, { 'content-type': 'text/html', 'set-cookie': `who=${u.searchParams.get('who')}` }); return r.end('in'); }
  if (/^\/(api|\.netlify)\//.test(u.pathname)) { r.writeHead(200, { 'content-type': 'application/json' }); return r.end('{"plays":[],"total":0}'); }
  if (/^\/s(\/|$)/.test(u.pathname)) { r.writeHead(200, { 'content-type': 'text/html' }); return r.end(`<body>play ${q.url}</body>`); }
  if (/^\/match-chart\/?$/.test(u.pathname)) { r.writeHead(302, { location: `http://localhost:${srv.address().port}/elsewhere${u.search}` }); return r.end(); }
  if (u.pathname === '/elsewhere') { r.writeHead(200, { 'content-type': 'text/html' }); return r.end('<body>Match Chart</body>'); }
  if (u.pathname === '/moved') { r.writeHead(301, { location: '/privacy.html' }); return r.end(); }
  const f = path.join(ROOT, ({ '/': 'index.html', '/app': 'courtdraw-app.html', '/courtdraw-app': 'courtdraw-app.html' })[u.pathname] || decodeURIComponent(u.pathname).replace(/^(\/plays\/.*)\/$/, '$1/index.html'));
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end('Not found'); }
  r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'text/plain', 'cache-control': 'public,max-age=0,must-revalidate' });
  // A route does not reach what a service worker fetches in WebKit, so the
  // worker gets its sign-in scripts from here: the tests need no internet.
  if (u.pathname === '/sw.js') r.write("{ const go = self.fetch.bind(self); self.fetch = q => go(/gstatic\\.com\\/firebasejs/.test(q.url || q) ? '/sign-in-stub.js' : q); }\n");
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
let browser, visitors = 0;
const KNOWN = { courtdraw_privacy_choice: JSON.stringify({ v: 1, choice: 'no', at: new Date().toISOString() }), pwa_banner_dismissed: '1', cd_welcomed: '1', courtdraw_free_court: 'padel', cd_guest_note: '1' };
async function visitor(init) {
  const who = `v${++visitors}`, ctx = await browser.newContext({ viewport: { width: 390, height: 760 }, serviceWorkers: init ? 'block' : 'allow' });
  await ctx.addInitScript(init || (s => { for (const [k, v] of Object.entries(s)) if (localStorage.getItem(k) === null) localStorage.setItem(k, v); }), KNOWN);
  await ctx.route(u => u.origin !== BASE, r => mode[who] ? r.abort() : /gstatic\.com\/firebasejs/.test(r.request().url())
    ? r.fulfill({ contentType: 'text/javascript', body: signIn[who] || FIREBASE, headers: { 'access-control-allow-origin': '*' } }) : r.abort());
  const page = await ctx.newPage(); page.setDefaultTimeout(15000);
  const errors = []; page.on('pageerror', e => errors.push(e.message));
  if (!init) await page.goto(`${BASE}/enter?who=${who}`);
  return { ctx, page, errors, who, set: m => { mode[who] = m; }, asked: () => asked[who] || [] };
}
const works = page => page.waitForFunction(() => document.querySelector('.player-token') && document.querySelector('#court-svg').childElementCount);
const kept = page => page.evaluate(async () => {
  const out = [];
  for (const n of await caches.keys()) for (const q of await (await caches.open(n)).keys()) out.push(q.url.replace(location.origin, ''));
  return out;
});
// The page and every script of the board: a count alone is reached before the page, the largest of them.
const BOARD = ['/app', ...fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8').match(/BOARD_FILES = \[([\s\S]*?)\]/)[1].match(/\/[\w./-]+\.js/g)];
/** The board is kept: page and scripts. */
async function boardKept(page) {
  for (let i = 0; i < 80; i++) { const have = await kept(page); if (BOARD.every(f => have.includes(f))) return; await page.waitForTimeout(100); }
  throw new Error(`the board is not kept: ${await kept(page)}`);
}

for (const [what, address] of [['the board', '/app'], ['an advertisement', '/app?utm_source=facebook&fbclid=abc'], ['a link to a court', '/app?court=padel']]) {
  test(`one visit from ${what}, then no connection: every address of the board opens it`, async () => {
    const { ctx, page, set, errors } = await visitor();
    await page.goto(BASE + address); await works(page); await boardKept(page);
    set('down');
    for (const to of ['/app', '/courtdraw-app.html', '/courtdraw-app', '/app?utm_source=other', '/app?court=basketball_full']) {
      await page.goto(BASE + to); await works(page);
      const court = await page.evaluate(() => state.courtId);
      assert(court === (/basketball/.test(to) ? 'basketball_full' : 'padel'), `${to}: ${court}`);
    }
    await page.evaluate(() => openCommunityLibrary());
    await page.waitForFunction(() => document.querySelectorAll('#community-lib-grid [onclick], #community-lib-grid button').length > 3);
    assert(!errors.filter(e => !/import|load|fetch|module/i.test(e)).length, errors.join(' | '));
    await ctx.close();
  });
}

test('everything the board loads from this site is kept', async () => {
  const { ctx, page, asked } = await visitor();
  await page.goto(BASE + '/app'); await works(page); await boardKept(page); await page.waitForTimeout(500);
  const has = (await kept(page)).map(k => k.split('?')[0]);
  const missing = [...new Set(asked())].filter(p => !/^\/(enter|sw\.js|favicon|\.netlify|api)/.test(p) && !has.includes(p));
  assert(!missing.length, `not kept: ${missing}`);
  await ctx.close();
});

test('a play that moved once moves without a connection too, and with one its page is the newest', async () => {
  const { ctx, page, set, asked } = await visitor(); await page.goto(BASE + '/app'); await works(page); await boardKept(page);
  const steps = () => page.evaluate(async () => { try { const { moves, says } = stepsFrom(await _stepsPage(stepsOf('basketball_flex').href)); return [moves.beats.length > 1 && says.length > 1, typeof playMotion]; } catch (e) { return String(e); } });
  let got = String(await steps()); assert(got === 'true,function', got); await steps(); assert(asked().filter(p => p === '/plays/basketball/flex-offense/').length === 2, `asked: ${asked().filter(p => /plays/.test(p))}`); await page.waitForTimeout(300);
  set('down'); await page.goto(BASE + '/app'); await works(page); got = String(await steps()); assert(got === 'true,function', `offline: ${got}`); await ctx.close();
});

test('an error page is never kept, and does not take the place of the board', async () => {
  const { ctx, page, set } = await visitor();
  await page.goto(BASE + '/app'); await works(page); await boardKept(page);
  set('broken');
  await page.goto(BASE + '/app'); await works(page);              // the server is broken, the board works
  assert(/unavailable/i.test(await (await page.goto(BASE + '/terms.html')).text()), 'a page that is not kept shows what the server says');
  set('down');
  await page.goto(BASE + '/app'); await works(page);
  assert(!(await kept(page)).includes('/terms.html'), 'the error page is kept');
  set();
  await page.goto(BASE + '/no-such-page.html'); await page.goto(BASE + '/moved'); await page.waitForTimeout(300);
  const has = await kept(page);
  assert(!has.includes('/no-such-page.html') && !has.includes('/moved'), `kept: ${has}`);
  await ctx.close();
});

test('a signed-in coach has the saved plays and the plan without a connection', async () => {
  const { ctx, page, set, who } = await visitor();
  const play = { id: 1, name: 'Corner', courtId: 'padel', objects: [], tokens: [{ team: 'blue', label: 'A', pct: [.5, .5] }], phases: [], currentPhase: 0, positions: 2, ts: Date.now() };
  await page.evaluate(p => { localStorage.setItem('courtdraw_tactics_u1', JSON.stringify([p])); }, play);
  // Sign-in as it is on this device, where the account cannot be reached.
  const files = [...fs.readFileSync(path.join(ROOT, 'courtdraw-app.html'), 'utf8').matchAll(/"(https:\/\/www\.gstatic\.com\/firebasejs\/[^"]+)"/g)].map(m => m[1]);
  const sw = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8'), version = files[0].match(/firebasejs\/[^/]+\//)[0];
  assert(files.length === 3 && sw.includes(version), `sw.js keeps another version than the board loads: ${version}`);
  const stub = FIREBASE.replace('currentUser: null', "currentUser: { uid: 'u1', email: 'coach@example.com', getIdToken: async () => 'x' }")
    .replace('cb(null)', "cb({ uid: 'u1', email: 'coach@example.com', getIdToken: async () => 'x' })").replace("({ exists: () => false, data: none, docs: [], forEach() {}, empty: true })", "{ throw Object.assign(new Error('offline'), { code: 'unavailable' }); }");
  assert(/u1/.test(stub) && /unavailable/.test(stub), 'the stub is not signed in');
  signIn[who] = stub;
  await page.goto(BASE + '/app'); await works(page); await boardKept(page);
  for (let i = 0; i < 80 && (await kept(page)).filter(k => files.includes(k)).length < 3; i++) await page.waitForTimeout(100);
  await page.evaluate(() => localStorage.setItem('courtdraw_pro', '1'));   // as the account said the last time
  await ctx.unrouteAll();   // in WebKit a route comes before the service worker
  set('down');
  await page.goto(BASE + '/app'); await works(page);
  for (const f of files) {
    const [got, held, led] = await page.evaluate(async f => {
      const mine = t => /'u1'/.test(t) || String(t).slice(0, 60), read = p => p.then(r => r ? r.text() : 'nothing').then(mine, String);
      return [await read(fetch(f)), await read(caches.match(f)), !!navigator.serviceWorker.controller];
    }, f);
    assert(got === true, `${f} does not come from this device: ${got} | kept here: ${held} | service worker in charge: ${led}`);
  }
  await page.waitForFunction(() => window.__currentUser && state.savedTactics.length === 1);
  assert(await page.evaluate(() => state.isPro), 'the plan is gone');
  await ctx.close();
});

test('with a connection the board is the newest one', async () => {
  const { ctx, page, asked } = await visitor();
  await page.goto(BASE + '/app'); await works(page); await boardKept(page);
  const before = asked().filter(p => p === '/app' || p === '/src/sports-config.js').length;
  await page.goto(BASE + '/app'); await works(page);
  assert(asked().filter(p => p === '/app' || p === '/src/sports-config.js').length >= before + 2, 'it came from this device');
  await ctx.close();
});

test('a shared play at /s is never kept, so nobody sees another play in its place', async () => {
  const { ctx, page, set } = await visitor();
  await page.goto(BASE + '/app'); await works(page); await boardKept(page);
  const text = () => page.evaluate(() => document.body.textContent.trim());
  for (const at of ['/s?p=first', '/s/first', '/s/?p=first']) { await page.goto(BASE + at); assert(await text() === `play ${at}`, `${at}: ${await text()}`); }
  await page.waitForTimeout(300);
  assert(!(await kept(page)).some(k => /^\/s(\/|\?|$)/.test(k)), `kept: ${await kept(page)}`);
  set('broken'); await page.goto(BASE + '/s?p=second');
  assert(/Service unavailable/.test(await text()), `on a server error: ${await text()}`);
  set('down'); await page.goto(BASE + '/s?p=second').catch(() => {});
  assert(!/^play /.test(await text().catch(() => '')), 'offline: another play');
  await ctx.close();
});

test('the address of Match Chart leads there, also from a kept board, and never shows the board', async () => {
  const { ctx, page, set } = await visitor();
  await page.goto(BASE + '/app'); await works(page); await boardKept(page);
  for (const at of ['/match-chart', '/match-chart/', '/match-chart?utm_source=post&a=1']) {
    await page.goto(BASE + at); const to = new URL(page.url());
    assert(to.hostname === 'localhost' && to.pathname + to.search === '/elsewhere' + new URL(BASE + at).search, `${at}: ${page.url()}`);
  }
  await page.goto(BASE + '/privacy.html'); assert(!(await kept(page)).some(k => /match-chart|elsewhere/.test(k)), `kept: ${await kept(page)}`);
  set('down'); await page.goto(BASE + '/match-chart').catch(() => {});
  assert(!await page.locator('#court-svg').count(), 'offline: the board'); await ctx.close();
});

test('a visitor of the homepage does not load the board', async () => {
  const { ctx, page, asked } = await visitor();
  await page.goto(BASE + '/privacy.html'); await page.evaluate(() => navigator.serviceWorker.register('/sw.js').then(() => navigator.serviceWorker.ready)); await page.waitForTimeout(600);
  assert(!asked().includes('/app'), 'the board was loaded');
  await ctx.close();
});

test('the installed app opens the board', async () => {
  const m = JSON.parse(fs.readFileSync(path.join(ROOT, 'manifest.json'), 'utf8'));
  assert(m.start_url === '/app', `it opens ${m.start_url}`);
  assert(m.id === '/' && m.scope === '/', 'with another id, it would be a second app beside the installed one');
});

const denied = () => { for (const n of ['localStorage', 'sessionStorage']) Object.defineProperty(window, n, { configurable: true, get() { throw new DOMException('denied', 'SecurityError'); } }); };
test('a browser that blocks storage: the board starts, draws, and says what is not kept', async () => {
  const { ctx, page, errors } = await visitor(denied);
  await page.goto(BASE + '/app?court=padel'); await works(page);
  await page.waitForFunction(() => /blocks storage/i.test(document.getElementById('toast').innerText));
  const b = await page.locator('#court-container').boundingBox();
  await page.evaluate(() => { document.querySelectorAll('.modal-backdrop.open').forEach(m => closeModal(m.id)); setTool('arrow'); });
  await page.mouse.move(b.x + b.width * .3, b.y + b.height * .4); await page.mouse.down(); await page.mouse.move(b.x + b.width * .6, b.y + b.height * .6, { steps: 4 }); await page.mouse.up();
  assert(await page.evaluate(() => state.objects.length) === 1, 'nothing was drawn');
  await page.evaluate(() => { document.getElementById('tactic-name-input').value = 'mine'; saveTactic(); });
  assert(/not saved/i.test(await page.evaluate(() => document.getElementById('toast').innerText)), 'the play is called saved');
  assert(!errors.length, errors.join(' | '));
  for (const other of ['/login.html', '/success.html']) { await page.goto(BASE + other); await page.waitForTimeout(400); }
  assert(!errors.length, `sign-in and thank-you page: ${errors.join(' | ')}`);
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
