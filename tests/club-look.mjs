// A club's name, logo and team colors in the app: who the server gives them
// to, and that they are still there after a reload.
//
// The server half runs the function against stubs; the app half drives the
// real page in Chromium with Firebase stubbed and answers from that function.
//
// Run: node tests/club-look.mjs

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
function loadChromium() {
  for (const id of ['playwright', 'playwright-core',
                    '/opt/node-tools/node_modules/playwright/index.js',
                    '/opt/node22/lib/node_modules/playwright/index.js']) {
    try { return require(id).chromium; } catch { /* try next */ }
  }
  throw new Error('Playwright not found. Install it:  npm i -g playwright');
}
const chromium = loadChromium();
const ROOT = process.env.ROOT || path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const tests = [];
const test = (name, fn) => tests.push({ name, fn });
function assert(cond, msg) { if (!cond) throw new Error(msg || 'assertion failed'); }
const same = (a, b, msg) => assert(JSON.stringify(a) === JSON.stringify(b), `${msg || ''} got ${JSON.stringify(a)}, expected ${JSON.stringify(b)}`);

// ── The database, as the server sees it ──────────────────────────────────────
let docs, down;
const RED = '#aa1122', NAVY = '#112244', LOGO = 'https://img.test/logo.png';
function world() {
  down = false;
  docs = {
    'users/owner':  { plan: 'club', clubId: 'club_owner', email: 'owner@example.com' },
    'users/coach':  { plan: 'free', clubId: 'club_owner', clubMember: true, email: 'coach@example.com' },
    'users/pro':    { plan: 'pro', email: 'pro@example.com' },
    'users/left':   { plan: 'free', clubId: 'club_owner', clubMember: true },
    'users/both':   { plan: 'club', clubId: 'club_both', memberOfClubId: 'club_owner' },
    'clubs/club_owner': { ownerId: 'owner', clubName: 'Riverside', clubCode: 'SECRET', logoUrl: LOGO, teamColorA: NAVY, teamColorB: RED },
    'clubs/club_both':  { ownerId: 'both', teamColorA: '#00ff00' },
    'clubs/club_owner/members/coach': { joinedAt: '2026-01-01' },
    'clubs/club_owner/members/both':  { joinedAt: '2026-01-01' },
  };
}
const ref = (p) => ({
  async get() { if (down) throw new Error('database is down'); return { exists: !!docs[p], data: () => docs[p] }; },
  collection: (c) => ({ doc: (id) => ref(`${p}/${c}/${id}`), orderBy: (field) => ({ get: async () => { const at = `${p}/${c}/`;
    return { docs: Object.keys(docs).filter(k => k.startsWith(at)).map(k => ({ id: k.slice(at.length), data: () => docs[k] })).sort((x, y) => x.data()[field].localeCompare(y.data()[field])) }; } }) }),
});
const Module = require('module'), realLoad = Module._load;
Module._load = function (request) {
  if (request === 'firebase-admin') return {
    apps: [{}], initializeApp() {}, credential: { cert: () => ({}) },
    auth: () => ({ async verifyIdToken(t) { if (!t.startsWith('token-')) throw new Error('bad token'); return { uid: t.slice(6) }; } }),
    firestore: () => ({ collection: (c) => ({ doc: (id) => ref(`${c}/${id}`) }) }),
  };
  return realLoad.apply(this, arguments);
};
const { handler } = require(path.join(ROOT, 'netlify/functions/get-club-look.js'));
const call = async (uid, extra = {}) => {
  const r = await handler({ httpMethod: 'GET', headers: uid ? { authorization: 'Bearer token-' + uid } : {}, ...extra });
  return { status: r.statusCode, headers: r.headers, body: r.statusCode === 200 ? JSON.parse(r.body) : r.body };
};

test('the owner and a coach on the member list get the name, logo and colors, and only those', async () => {
  world();
  for (const uid of ['owner', 'coach']) {
    const r = await call(uid);
    same([r.status, r.body], [200, { clubName: 'Riverside', logoUrl: LOGO, teamColorA: NAVY, teamColorB: RED }], uid);
    assert(/no-store/.test(r.headers['Cache-Control']), 'the answer must not be cached for someone else');
  }
});

test('nobody else does', async () => {
  world();
  same((await call(null)).status, 401, 'signed out');
  same((await call(null, { headers: { authorization: 'Bearer nonsense' } })).status, 401, 'bad token');
  same((await call('pro')).status, 403, 'an account with no club');
  same((await call('unknown')).status, 403, 'no account record');
  same((await call('left')).status, 403, 'an account that is not on the member list');
  same((await call('owner', { httpMethod: 'POST' })).status, 405, 'POST');
});

test('the club is the one on record, whatever the request asks for', async () => {
  world();
  const r = await call('both', { queryStringParameters: { clubId: 'club_owner' }, body: '{"clubId":"club_owner"}' });
  same(r.body, { clubName: '', logoUrl: null, teamColorA: '#00ff00', teamColorB: null }, 'an owner who also coaches elsewhere');
  docs['users/coach'].clubId = 'club_owner/members';
  same((await call('coach')).status, 403, 'an id that is not one');
});

test('the list of coaches: in the order they joined, with their own email, for the owner and for a coach', async () => {
  world(); const list = require(path.join(ROOT, 'netlify/functions/get-club-members.js')).handler;
  docs['users/late'] = { email: 'late@example.com', displayName: 'Late' }; docs['clubs/club_owner/members/late'] = { joinedAt: '2026-03-01' };
  docs['clubs/club_owner/members/both'] = { joinedAt: '2026-02-01', email: 'kept@example.com' }; docs['clubs/club_owner/members/owner'] = { joinedAt: '2025-12-01' };
  const ask = async uid => { const r = await list({ httpMethod: 'GET', headers: { authorization: 'Bearer token-' + uid } }); return r.statusCode === 200 ? JSON.parse(r.body).members.map(m => [m.uid, m.email, m.name, m.role]) : r.statusCode; };
  const coaches = [['coach', 'coach@example.com', '', 'coach'], ['both', 'kept@example.com', '', 'coach'], ['late', 'late@example.com', 'Late', 'coach']];
  same(await ask('owner'), coaches, 'owner'); same(await ask('coach'), [['owner', 'owner@example.com', '', 'admin'], ...coaches], 'coach'); same(await ask('pro'), 403);
});

test('a value that is not a color is left out, and a failure says so', async () => {
  world();
  docs['clubs/club_owner'].teamColorA = 'red;}'; docs['clubs/club_owner'].teamColorB = 7;
  const { body } = await call('owner');
  same([body.teamColorA, body.teamColorB], [null, null]);
  down = true; const err = console.error; console.error = () => {};
  same((await call('owner')).status, 500); console.error = err;
});

// ── The app ──────────────────────────────────────────────────────────────────
const MIME = { '.html':'text/html', '.js':'text/javascript', '.css':'text/css', '.json':'application/json', '.svg':'image/svg+xml', '.png':'image/png' };
const srv = http.createServer((q, r) => {
  const f = path.join(ROOT, decodeURIComponent(q.url.split('?')[0]));
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'text/plain' });
  fs.createReadStream(f).pipe(r);
});
await new Promise(r => srv.listen(0, '127.0.0.1', r));
const BASE = `http://127.0.0.1:${srv.address().port}`;
const browser = await chromium.launch();

const AUTH = `
let cb; const make = (uid) => uid ? { uid, email: uid + '@example.com', getIdToken: async () => 'token-' + uid } : null;
const auth = { currentUser: make(localStorage.getItem('test_uid')), authStateReady: async () => {} };
window.__signIn = (uid) => { uid ? localStorage.setItem('test_uid', uid) : localStorage.removeItem('test_uid'); auth.currentUser = make(uid); return cb(auth.currentUser); };
export const getAuth = () => auth;
export const onAuthStateChanged = (a, f) => { cb = f; setTimeout(() => f(auth.currentUser), 0); return () => {}; };
export const signInWithPopup = async () => {}, getAdditionalUserInfo = () => ({}), signOut = async () => {}, setPersistence = async () => {};
export function GoogleAuthProvider() {}
export const browserLocalPersistence = {}, browserSessionPersistence = {};
export const createUserWithEmailAndPassword = async () => {}, signInWithEmailAndPassword = async () => {}, sendPasswordResetEmail = async () => {};`;
// Only the account's own record can be read from the browser.
const FS = `
export const getFirestore = () => ({}), collection = () => ({}), arrayUnion = () => ({});
export const doc = (db, ...p) => p.join('/');
export async function getDoc(p) {
  const uid = localStorage.getItem('test_uid');
  if (p !== 'users/' + uid) throw Object.assign(new Error('permission-denied'), { code: 'permission-denied' });
  const d = await (await fetch('/test-doc?p=' + p)).json();
  return { exists: () => !!d, data: () => d };
}
export const getDocs = async () => ({ forEach() {}, docs: [], empty: true }), setDoc = async () => {}, deleteDoc = async () => {};`;

let lookDelay, lookDown, lookCalls;
async function open(uid, storage = {}) {
  lookDelay = 0; lookDown = false; lookCalls = 0;
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 760 }, serviceWorkers: 'block' });
  const js = (r, body) => r.fulfill({ contentType: 'text/javascript', body });
  await ctx.route(u => u.origin !== BASE, r => r.abort());
  await ctx.route('**://www.gstatic.com/firebasejs/**', r => { const u = r.request().url(); js(r, u.includes('auth') ? AUTH : u.includes('firestore') ? FS : 'export const initializeApp = () => ({});'); });
  await ctx.route(/\/(api|\.netlify\/functions)\//, r => r.fulfill({ contentType: 'application/json', body: '{"tactics":[],"plays":[],"members":[]}' }));
  await ctx.route(/\/test-doc/, r => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ username: 'x', ...docs[new URL(r.request().url()).searchParams.get('p')] }) }));
  await ctx.route('**/.netlify/functions/get-club-look', async r => {
    lookCalls++;
    if (lookDelay) await new Promise(k => setTimeout(k, lookDelay));
    if (lookDown) return r.abort();
    const a = await handler({ httpMethod: 'GET', headers: { authorization: r.request().headers().authorization } });
    await r.fulfill({ status: a.statusCode, headers: a.headers || {}, body: a.body }).catch(() => {});
  });
  const page = await ctx.newPage();
  await page.goto(BASE + '/package.json');
  await page.evaluate((s) => { for (const [k, v] of Object.entries(s)) localStorage.setItem(k, v); }, { cd_welcomed: '1', courtdraw_free_court: 'padel', ...(uid && { test_uid: uid }), ...storage });
  await page.goto(BASE + '/courtdraw-app.html');
  await page.waitForTimeout(700);
  return { ctx, page };
}
const rgb = (h) => `rgb(${[1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)).join(', ')})`;
const BLUE = '#60a5fa', DEFAULT_RED = '#dc2626';
// What is on the board, not only what the page remembers.
const board = (page) => page.evaluate(() => ['blue', 'red'].map(t => getComputedStyle(document.querySelector('.player-token.team-' + t)).backgroundColor));
const shows = async (page, a, b, msg) => { await page.waitForTimeout(150); same(await board(page), [rgb(a), rgb(b)], msg); };

test('owner and coach see the club colors and logo, also after a reload', async () => {
  for (const uid of ['owner', 'coach']) {
    world();
    const { ctx, page } = await open(uid);
    for (const when of ['first load', 'reload']) {
      await shows(page, NAVY, RED, `${uid}, ${when}`);
      const s = await page.evaluate(() => [state.clubName, state.clubLogoUrl, document.getElementById('color-team-a').value, document.getElementById('club-header-logo').style.display]);
      same(s, ['Riverside', LOGO, NAVY, 'block'], `${uid}, ${when}`);
      await page.reload(); await page.waitForTimeout(700);
    }
    // Changed in the dashboard since.
    docs['clubs/club_owner'].teamColorA = '#334455';
    await page.reload(); await page.waitForTimeout(700);
    await shows(page, '#334455', RED, `${uid}, after the club changed it`);
    await ctx.close();
  }
});

test('a slow answer does not hold up the plan, and the last colors show meanwhile', async () => {
  world();
  const { ctx, page } = await open('coach');
  lookDelay = 3000;
  await page.reload(); await page.waitForTimeout(700);
  assert(await page.evaluate(() => state.isClub), 'Club features waited for the colors');
  await shows(page, NAVY, RED, 'while waiting');
  lookDelay = 0; lookDown = true;
  await page.reload(); await page.waitForTimeout(700);
  await shows(page, NAVY, RED, 'with the server out of reach');
  await ctx.close();
});

test('a color picked while the answer is on its way is not undone by it', async () => {
  world();
  const { ctx, page } = await open('pro');
  docs['users/pro'] = docs['users/coach']; docs['clubs/club_owner/members/pro'] = {};
  lookDelay = 900;
  await page.reload(); await page.waitForTimeout(500);
  await page.evaluate(() => setTeamColor('blue', '#ffcc00'));
  await page.waitForTimeout(1000);
  await shows(page, '#ffcc00', DEFAULT_RED, 'after the answer');
  await ctx.close();
});

test('colors picked on this device survive a reload when there is no club color', async () => {
  world(); docs['clubs/club_owner'].teamColorA = null;
  for (const [uid, b] of [['pro', DEFAULT_RED], [null, DEFAULT_RED], ['coach', RED]]) {
    const { ctx, page } = await open(uid);
    await page.evaluate(() => setTeamColor('blue', '#00aa55'));
    await page.reload(); await page.waitForTimeout(700);
    await shows(page, '#00aa55', b, String(uid));
    await ctx.close();
  }
});

test('the club look goes when the account signs out, changes or leaves the club', async () => {
  world();
  const { ctx, page } = await open('coach');
  const kept = () => page.evaluate(() => localStorage.getItem('courtdraw_club_look'));
  assert(await kept(), 'nothing was kept to begin with');
  await page.evaluate(() => window.__signIn(null)); await page.waitForTimeout(300);
  await shows(page, BLUE, DEFAULT_RED, 'signed out'); assert(!(await kept()), 'kept after signing out');
  await page.evaluate(() => window.__signIn('coach')); await page.waitForTimeout(400);
  await shows(page, NAVY, RED, 'signed in again');
  await page.evaluate(() => window.__signIn('pro')); await page.waitForTimeout(400);
  await shows(page, BLUE, DEFAULT_RED, 'another account');
  await page.evaluate(() => window.__signIn('coach')); await page.waitForTimeout(400);
  docs['users/coach'] = { plan: 'free' }; delete docs['clubs/club_owner/members/coach'];
  await page.reload(); await page.waitForTimeout(700);
  await shows(page, BLUE, DEFAULT_RED, 'after leaving'); assert(!(await kept()), 'kept after leaving');
  await ctx.close();
});

// `plan` holds back what the server says about the account. `kept` is the account
// Firebase kept in this browser, in the form it keeps it.
async function again(plan, { kept = 'coach', storage = {} } = {}) {
  world(); const { ctx, page } = await open('coach');
  await page.evaluate(([k, s]) => { if (k) localStorage.setItem('firebase:authUser:x:[DEFAULT]', JSON.stringify({ uid: k })); for (const n in s) localStorage.setItem(n, s[n]); }, [kept, storage]);
  await ctx.route(/\/test-doc/, async r => { await new Promise(k => setTimeout(k, 1500)); await r.fulfill({ contentType: 'application/json', body: JSON.stringify(plan) }).catch(() => {}); });
  // Every color the players had, from the first one drawn.
  await page.addInitScript(() => { window.had = new Set(); const look = () => { const t = document.querySelector('.player-token.team-blue'); if (t) had.add(getComputedStyle(t).backgroundColor); requestAnimationFrame(look); }; requestAnimationFrame(look); });
  await page.reload(); await page.waitForSelector('.player-token'); await page.waitForTimeout(200);
  const now = () => page.evaluate(() => ({ label: document.getElementById('pro-badge').textContent, logo: document.getElementById('club-header-logo').style.display === 'block', club: state.isClub, locked: document.getElementById('btn-present').classList.contains('pro-lock') }));
  return { ctx, page, now, had: () => page.evaluate(() => [...had]) };
}
test('the next visit starts with the label, logo and colors of the club, and nothing changes when the plan arrives', async () => {
  const { ctx, page, now, had } = await again({ plan: 'free', clubId: 'club_owner', clubMember: true, username: 'x' });
  same(await now(), { label: 'CLUB ✦', logo: true, club: false, locked: true }, 'before the plan is known'); same(await had(), [rgb(NAVY)], 'the colors so far');
  await page.waitForFunction(() => state.isClub); await page.waitForTimeout(200);
  same(await now(), { label: 'CLUB ✦', logo: true, club: true, locked: false }, 'after'); same(await had(), [rgb(NAVY)], 'all colors'); await ctx.close();
});
test('the early label opens nothing, and goes when the club is gone', async () => {
  const { ctx, page, now } = await again({ plan: 'free', username: 'x' }, { storage: { courtdraw_pro: '0' } });
  same(await now(), { label: 'CLUB ✦', logo: true, club: false, locked: true }, 'before'); assert(!await page.evaluate(() => state.isPro), 'paid features');
  await page.waitForFunction(() => window.__planState); await page.waitForTimeout(200); same(await now(), { label: 'Upgrade ✦', logo: false, club: false, locked: true }, 'after'); await shows(page, BLUE, DEFAULT_RED, 'after'); await ctx.close();
});
test('a logo the club has removed since goes when the server answers, also in "My club"', async () => {
  for (const uid of ['owner', 'coach']) {
    world(); const { ctx, page } = await open(uid);
    await page.evaluate(k => localStorage.setItem('firebase:authUser:x:[DEFAULT]', JSON.stringify({ uid: k })), uid); docs['clubs/club_owner'].logoUrl = null; lookDelay = 1200;
    await ctx.route('**/get-club-members', async r => { await new Promise(k => setTimeout(k, 1200)); await r.fulfill({ contentType: 'application/json', body: JSON.stringify({ members: [], clubName: 'Riverside', logoUrl: null }) }).catch(() => {}); });
    const now = () => page.evaluate(() => [document.getElementById('club-header-logo').style.display === 'block', document.getElementById('logo-svg').style.display !== 'none', state.clubLogoUrl]);
    await page.reload(); await page.waitForTimeout(500); same((await now()).slice(0, 2), [true, false], `${uid}, the kept logo`);
    await page.waitForTimeout(1300); same(await now(), [false, true, null], `${uid}, after the answer`); same(await page.evaluate(() => document.getElementById('my-club-logo').style.display === 'inline'), false, `${uid}, My club`);
    lookDelay = 0; await page.reload(); await page.waitForTimeout(700); same(await now(), [false, true, null], `${uid}, the next visit`); await ctx.close();
  }
});
test('an owner whose logo is only on the account keeps it', async () => {
  world(); docs['clubs/club_owner'].logoUrl = null; docs['users/owner'].clubLogoUrl = LOGO; const { ctx, page } = await open('owner'); same(await page.evaluate(() => state.clubLogoUrl), LOGO); await ctx.close();
});
test('the look of one account is never shown to another, or to nobody', async () => {
  for (const kept of ['pro', null]) { const { ctx, page, now } = await again({ plan: 'pro', username: 'x' }, { kept }); const n = await now(); assert(n.label !== 'CLUB ✦' && !n.logo, `${kept}: ${JSON.stringify(n)}`); await shows(page, BLUE, DEFAULT_RED, String(kept)); await ctx.close(); }
});

test('an account without a club never asks', async () => {
  world();
  for (const uid of ['pro', null]) { const { ctx } = await open(uid); same(lookCalls, 0, String(uid)); await ctx.close(); }
});

let failed = 0;
for (const { name, fn } of tests) {
  try { await fn(); console.log(`  ✓ ${name}`); }
  catch (e) { failed++; console.log(`  ✗ ${name}\n      ${e.message}`); }
}
await browser.close(); srv.close();
console.log(`\n${tests.length - failed}/${tests.length} passed`);
process.exit(failed ? 1 : 0);
