// The line above the board when a renewal has failed: what it says, who sees it,
// what its two buttons do, and that it is never over the sport, Plays or a player.
// Where the note comes from (users/{uid}.paymentProblem): tests/dunning.mjs.
//
// Run: node tests/payment-line.mjs [part of a test name]      ENGINES=chromium,webkit
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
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
const tests = [], test = (name, fn) => tests.push({ name, fn });
function assert(cond, msg) { if (!cond) throw new Error(msg || 'assertion failed'); }
const same = (a, b, msg = '') => assert(JSON.stringify(a) === JSON.stringify(b), `${msg} got ${JSON.stringify(a)}, expected ${JSON.stringify(b)}`);

const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png' };
const srv = http.createServer((q, r) => {
  let p = decodeURIComponent(new URL(q.url, 'http://x').pathname); if (p === '/app') p = '/courtdraw-app.html';
  const f = path.join(ROOT, p);
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'text/plain' }); fs.createReadStream(f).pipe(r);
});
await new Promise(r => srv.listen(0, '127.0.0.1', r));
const BASE = `http://127.0.0.1:${srv.address().port}`;
// Signed in as `who`; the record of the account is whatever the test says it is.
const FIREBASE = `
const none = () => ({}), later = async () => ({ exists: () => false, data: none, docs: [], forEach() {}, empty: true });
const who = localStorage.getItem('test_who') || 'u1', user = who === 'none' ? null : { uid: who, email: 'coach@example.com', emailVerified: true, providerData: [], getIdToken: async () => 'token' };
export const initializeApp = none, getFirestore = none, collection = none, arrayUnion = none, onSnapshot = () => () => {};
export const doc = (db, ...at) => at.join('/');
export const getDoc = async at => { if (at !== 'users/' + who) return later(); const d = await (await fetch('/test-record')).json(); return { exists: () => true, data: () => d }; };
export const getAuth = () => ({ currentUser: user, authStateReady: async () => {} });
export const onAuthStateChanged = (a, cb) => { window.testAuth = cb; setTimeout(() => cb(user), 0); return () => {}; };
export const getDocs = later, setDoc = later, updateDoc = later, deleteDoc = later, signOut = later, signInWithPopup = later, setPersistence = later, updateProfile = later,
  createUserWithEmailAndPassword = later, signInWithEmailAndPassword = later, sendPasswordResetEmail = later;
export const getAdditionalUserInfo = none, browserLocalPersistence = {}, browserSessionPersistence = {};
export class GoogleAuthProvider { setCustomParameters() {} }
`;
const answered = JSON.stringify({ v: 1, choice: 'no', at: new Date().toISOString() });
const KNOWN = { cd_welcomed: '1', cd_board_hint: '1', cd_zoom_hint: '1', cd_players_hint: '1', cd_guest_note: '1', pwa_banner_dismissed: '1', cd_return_prompt_shown: '1', courtdraw_privacy_choice: answered,
  courtdraw_visits: JSON.stringify({ n: 3, seen: Date.now() }) };
const PHONE = [390, 844], SMALL = [320, 568], SIDE = [844, 390], TABLET = [820, 1180], COMPUTER = [1280, 800];
const DAY = 86400000, NOW = Date.parse('2027-01-06T10:00:00Z');
const note = (o = {}) => ({ sub: 'sub_1', since: '2027-01-05T08:00:00.000Z', nextTry: '2027-01-12T08:00:00.000Z', ...o });
const PRO = { plan: 'pro', username: 'c', paymentProblem: note() }, CLUB = { ...PRO, plan: 'club', clubId: 'club_u1' };

let browser, engine;
async function coach(record, { size = PHONE, storage = {}, at = '/app?court=tennis_singles', now = NOW } = {}) {
  const [width, height] = size, touch = width < 1000;
  const ctx = await browser.newContext({ viewport: { width, height }, screen: { width, height }, hasTouch: touch, isMobile: touch, serviceWorkers: 'block', locale: 'en-US' });
  const v = { ctx, record, asked: [] };
  await ctx.addInitScript(s => { for (const [k, x] of Object.entries(s)) if (localStorage.getItem(k) === null) localStorage.setItem(k, x); }, { ...KNOWN, ...storage });
  await ctx.route(u => u.origin !== BASE, r => r.abort());
  await ctx.route('https://www.gstatic.com/firebasejs/**', r => r.fulfill({ contentType: 'text/javascript', body: FIREBASE, headers: { 'access-control-allow-origin': '*' } }));
  await ctx.route(BASE + '/test-record', r => r.fulfill({ contentType: 'application/json', body: JSON.stringify(v.record) }));
  await ctx.route(/\/(api|\.netlify\/functions)\//, r => { const name = r.request().url().split(/api\/|functions\//)[1]; v.asked.push(name);
    return r.fulfill({ contentType: 'application/json', body: name === 'create-portal-session' ? JSON.stringify({ url: '/robots.txt' }) : '{"plays":[],"total":0}' }); });
  const page = v.page = await ctx.newPage(); page.setDefaultTimeout(8000); v.wrong = []; page.on('pageerror', e => v.wrong.push(e.message));
  v.open = async (now, to = at) => { await page.clock.setFixedTime(now); await page.goto(BASE + to, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => document.querySelector('.player-token') && window.__getFormations && (window.__planState || localStorage.getItem('test_who') === 'none')); await page.waitForTimeout(700); };
  await v.open(now); return v;
}
const line = page => page.evaluate(() => { const c = document.getElementById('mc-card'), t = document.getElementById('pay-text');
  return t && t.getClientRects().length && getComputedStyle(c).visibility === 'visible' ? t.textContent : null; });
const tool = page => page.evaluate(() => { const a = document.getElementById('mc-link'); return a.getClientRects().length > 0; });
const told = page => page.evaluate(() => dataLayer.filter(e => e[0] === 'event' && String(e[1]).startsWith('payment_line')).map(e => [e[1], e[2]]));
const button = (page, name) => page.locator('#mc-card').getByRole('button', { name, exact: true });

test('Pro: it says what happened, that Pro stays, and when the next try is', async () => {
  const v = await coach(PRO); same(await line(v.page), 'Your Pro payment did not go through. You keep Pro while we try again, next on 12 January.');
  assert(!await tool(v.page), 'the card for Match Chart is there as well'); same(v.wrong, []); await v.ctx.close();
});
test('Club: the same with Club, for the owner', async () => {
  const v = await coach(CLUB); same(await line(v.page), 'Your Club payment did not go through. You keep Club while we try again, next on 12 January.'); await v.ctx.close();
});
test('without a date it names none, also when the date is over', async () => {
  for (const nextTry of [null, '2027-01-06T09:00:00.000Z', 'nonsense']) {
    const v = await coach({ ...PRO, paymentProblem: note({ nextTry }) });
    same(await line(v.page), 'Your Pro payment did not go through. You keep Pro while we try again.', String(nextTry)); await v.ctx.close();
  }
});
test('who is not affected sees nothing', async () => {
  for (const [who, record, storage] of [['Pro, all paid', { ...PRO, paymentProblem: null }], ['Pro, never failed', { plan: 'pro', username: 'c' }], ['the plan is over', { ...PRO, plan: 'free' }],
    ["a coach in somebody's club", { ...PRO, plan: 'free', clubMember: true, clubId: 'club_x' }], ['not signed in', PRO, { test_who: 'none' }]]) {
    const v = await coach(record, { storage }); same(await line(v.page), null, who); assert(await tool(v.page), `${who}: the card for Match Chart is gone`); same(await told(v.page), [], who); await v.ctx.close();
  }
});
test('"Check my card" opens the billing page', async () => {
  const v = await coach(PRO); await button(v.page, 'Check my card').click(); await v.page.waitForURL(u => u.pathname === '/robots.txt');
  assert(v.asked.includes('create-portal-session')); await v.ctx.close();
});
test('it also does for a coach with Pro of their own in somebody\'s club', async () => {
  const v = await coach({ ...PRO, clubMember: true, clubId: 'club_x' }); await button(v.page, 'Check my card').click(); await v.page.waitForURL(u => u.pathname === '/robots.txt'); await v.ctx.close();
});
test('"Later": gone for three days, then back until it is paid', async () => {
  const v = await coach(PRO); await button(v.page, 'Later').click(); same(await line(v.page), null, 'at once'); assert(await tool(v.page), 'the strip goes back to the card of the sport');
  await v.open(NOW + 3 * DAY - 60000); same(await line(v.page), null, 'almost three days later');
  await v.open(NOW + 3 * DAY + 60000); assert(await line(v.page), 'after three days it must be back');
  v.record = { ...PRO, paymentProblem: null }; await v.open(NOW + 3 * DAY + 120000); same(await line(v.page), null, 'paid'); await v.ctx.close();
});
test('"Later" counts for this payment and this coach only', async () => {
  const v = await coach(PRO); await button(v.page, 'Later').click();
  v.record = { ...PRO, paymentProblem: note({ nextTry: '2027-01-14T08:00:00.000Z' }) }; await v.open(NOW + DAY); same(await line(v.page), null, 'the next try of the same payment');
  v.record = { ...PRO, paymentProblem: note({ since: '2027-01-07T08:00:00.000Z' }) }; await v.open(NOW + DAY); assert(await line(v.page), 'another payment');
  await button(v.page, 'Later').click(); await v.page.evaluate(() => localStorage.setItem('test_who', 'u2')); await v.open(NOW + DAY); assert(await line(v.page), 'another coach on this device'); await v.ctx.close();
});
test('it stays when the sport changes, and goes when they sign out', async () => {
  const v = await coach(PRO); await v.page.evaluate(() => switchCourt('handball')); await v.page.waitForTimeout(300); assert(await line(v.page), 'the sport changed');
  await v.page.evaluate(() => window.testAuth(null)); await v.page.waitForTimeout(300); same(await line(v.page), null, 'signed out'); await v.ctx.close();
});
test('the cookie question comes first, then the line', async () => {
  const v = await coach(PRO, { storage: { courtdraw_privacy_choice: '' } }); await v.page.waitForSelector('#pc-bar'); same(await line(v.page), null, 'both at once');
  await v.page.locator('#pc-bar button').first().click(); await v.page.waitForFunction(() => !document.getElementById('pc-bar')); await v.page.waitForTimeout(300); assert(await line(v.page), 'after the answer'); await v.ctx.close();
});
test('other notices leave it in its place', async () => {
  const v = await coach(PRO); await v.page.evaluate(() => { document.getElementById('export-share-banner').classList.add('show'); }); await v.page.waitForTimeout(300); assert(await line(v.page)); await v.ctx.close();
});
test('it is not on a play somebody else has shared', async () => {
  const v = await coach(PRO); await v.page.evaluate(() => { document.body.classList.add('share-view'); maybeShowToolCard(state.courtId); }); same(await line(v.page), null); await v.ctx.close();
});
test('it is over nothing: not the sport, not Plays, not a player', async () => {
  for (const size of [PHONE, SMALL, SIDE, TABLET, COMPUTER]) for (const bars of size === COMPUTER ? ['open'] : ['open', 'closed']) {
    const v = await coach(PRO, { size }); const { page } = v, where = `${size}, bars ${bars}:`;
    await page.evaluate(b => { if (b === 'closed') choosePhoneBars(false); }, bars); await page.waitForTimeout(500); assert(await line(page), `${where} no line`);
    const got = await page.evaluate(() => { const box = e => e.getBoundingClientRect(), c = box(document.getElementById('mc-card'));
      const chip = document.getElementById('court-name-chip'), edge = parseFloat(getComputedStyle(chip).borderBottomWidth);   // that much more than one sees takes a finger
      const over = e => { const r = box(e), b = { left: r.left, right: r.right, width: r.width, top: r.top, bottom: r.bottom - (e === chip ? edge : 0) }; return b.width && b.left < c.right - 1 && b.right > c.left + 1 && b.top < c.bottom - 1 && b.bottom > c.top + 1; };
      const free = id => { const e = document.getElementById(id), b = box(e); return e.contains(document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2)); };
      const small = [...document.querySelectorAll('#mc-card button')].filter(e => e.getClientRects().length).map(e => [e.textContent, box(e)]).filter(([, b]) => b.height < 44 || b.right > innerWidth || b.left < 0).map(([t]) => t);
      const t = document.getElementById('pay-text'), pts = document.getElementById('pt-top-hint');
      return { players: [...document.querySelectorAll('.player-token')].filter(over).length, sport: over(chip), plays: over(document.getElementById('btn-pro-library')),
        taps: document.body.classList.contains('toolbar-pinned') || innerWidth > 1000 ? [free('court-name-chip'), free('btn-pro-library')] : [true, true], small, cut: t.scrollWidth > t.clientWidth + 1,
        height: Math.round(c.height), board: Math.round(box(document.getElementById('board-area')).height) }; });
    const { height, board, ...rest } = got; same(rest, { players: 0, sport: false, plays: false, taps: [true, true], small: [], cut: false }, where);
    assert(height < 125, `${where} the line is ${height}px high`);
    await v.ctx.close();
  }
});
test('measured: shown once, tapped, paid once, and nothing about the coach', async () => {
  const v = await coach(PRO); await v.page.evaluate(() => switchCourt('handball')); await v.page.waitForTimeout(200);
  same(await told(v.page), [['payment_line_shown', { plan: 'pro' }]], 'shown'); await button(v.page, 'Later').click();
  same((await told(v.page)).slice(1), [['payment_line_tapped', { plan: 'pro', button: 'later' }]], 'later');
  await v.open(NOW + 4 * DAY); await v.page.evaluate(() => { openBillingPortal = () => {}; }); await button(v.page, 'Check my card').click(); same((await told(v.page)).slice(1), [['payment_line_tapped', { plan: 'pro', button: 'check' }]], 'check');
  v.record = { ...PRO, paymentProblem: null }; await v.open(NOW + 5 * DAY); same(await told(v.page), [['payment_line_paid', { plan: 'pro' }]], 'paid');
  await v.open(NOW + 5 * DAY); same(await told(v.page), [], 'paid is counted once'); await v.ctx.close();
});
test('a plan that ended, or another coach on this device, is not counted as paid', async () => {
  const v = await coach(PRO); await v.page.evaluate(() => localStorage.setItem('test_who', 'u2')); v.record = { plan: 'pro', username: 'd' }; await v.open(NOW); same(await told(v.page), [], 'another coach');
  await v.page.evaluate(() => localStorage.setItem('test_who', 'u1')); v.record = { ...PRO, plan: 'free', paymentProblem: null }; await v.open(NOW); same(await told(v.page), [], 'the plan ended'); await v.ctx.close();
});

const only = process.argv[2] || '', chosen = tests.filter(t => t.name.includes(only));
let failed = 0;
for (engine of (process.env.ENGINES || 'chromium,webkit').split(',')) {
  try { browser = await pw[engine].launch(); } catch (e) { if (process.env.CI) { failed++; console.log(`✗ ${engine} did not start: ${e.message.split('\n')[0]}`); } else console.log(`- ${engine} is not installed here`); continue; }
  const queue = [...chosen];
  await Promise.all([1, 2, 3].map(async () => { for (let t; (t = queue.shift());) {
    try { await t.fn(); console.log(`✓ ${engine}: ${t.name}`); } catch (e) { failed++; console.log(`✗ ${engine}: ${t.name}\n    ${String(e.message).split('\n').slice(0, 4).join('\n    ')}`); } } }));
  await browser.close();
}
srv.close();
console.log(failed ? `\n${failed} failed` : '\nall passed');
process.exit(failed ? 1 : 0);
